/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Consultation,
  DiagnosticOrder,
  DiagnosticOrderPriority,
  DiagnosticOrderedTestLine,
  DiagnosticParameterConfig,
  DiagnosticResultEntry,
  DiagnosticResultRecord,
  DiagnosticResultRevision,
  DiagnosticSample,
  DiagnosticSampleStatus,
  DiagnosticSampleType,
  DiagnosticTestCatalogItem,
  DiagnosticTestPackage,
  Invoice,
  LabAbnormalFlag,
  LabProcessingStatus,
  Patient,
  StaffMember,
  StaffRole,
} from '../types/clinic';
import {
  canStaffAccessBranch,
  DEFAULT_BRANCH_ID,
  resolveRecordBranchId,
} from './branchIsolation';
import { fromPaise, isCancelledInvoice, toPaise } from './financeMath';

export interface LabActorContext {
  uid: string;
  name: string;
  role?: StaffRole;
  status?: string;
  department?: string;
  labAuthorized?: boolean;
  branchId?: string;
  branchIds?: string[];
}

export const DIAGNOSTIC_SAMPLE_TYPES: DiagnosticSampleType[] = [
  'Blood',
  'Urine',
  'Swab',
  'Stool',
  'Sputum',
  'Imaging / Non-Specimen',
  'Other',
];

/**
 * 1. Role & Laboratory Authorization Guards
 */
export function isActiveStaffActor(actor?: LabActorContext | null): boolean {
  if (!actor || !actor.role) return false;
  return !actor.status || actor.status === 'active';
}

export function canActorCreateClinicalDiagnosticOrder(actor?: LabActorContext | null): {
  allowed: boolean;
  reason?: string;
} {
  if (!isActiveStaffActor(actor) || !actor) {
    return { allowed: false, reason: 'Active authenticated staff session is required.' };
  }
  if (actor.role !== 'Doctor') {
    return {
      allowed: false,
      reason:
        'Only an active Doctor can create doctor-approved diagnostic test orders. Receptionists and lab staff cannot independently issue clinical orders.',
    };
  }
  return { allowed: true };
}

export function canActorCancelDiagnosticOrder(actor?: LabActorContext | null): {
  allowed: boolean;
  reason?: string;
} {
  if (!isActiveStaffActor(actor) || !actor) {
    return { allowed: false, reason: 'Active authenticated staff session is required.' };
  }
  if (actor.role !== 'Doctor' && actor.role !== 'Admin') {
    return {
      allowed: false,
      reason: 'Only an authorized Doctor or Clinic Admin can cancel diagnostic test orders.',
    };
  }
  return { allowed: true };
}

export function canActorCollectSample(actor?: LabActorContext | null): {
  allowed: boolean;
  reason?: string;
} {
  if (!isActiveStaffActor(actor) || !actor) {
    return { allowed: false, reason: 'Active authenticated staff session is required.' };
  }
  if (
    actor.role === 'Admin' ||
    actor.role === 'Doctor' ||
    actor.role === 'Receptionist' ||
    actor.role === 'Pharmacist' ||
    actor.labAuthorized === true
  ) {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason: 'Accountant role is not permitted to perform sample collection.',
  };
}

export function canActorProcessLabResults(actor?: LabActorContext | null): {
  allowed: boolean;
  reason?: string;
} {
  if (!isActiveStaffActor(actor) || !actor) {
    return { allowed: false, reason: 'Active authenticated staff session is required.' };
  }
  if (
    actor.role === 'Admin' ||
    actor.role === 'Pharmacist' ||
    actor.labAuthorized === true ||
    actor.department === 'Diagnostics & Lab'
  ) {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason:
      'Only Admin or lab-authorized personnel (Lab Specialist / Pharmacist) can process laboratory specimens and enter results.',
  };
}

export function canActorVerifyDiagnosticResult(
  actor: LabActorContext | null | undefined,
  result: Pick<DiagnosticResultRecord, 'enteredByUid' | 'assignedLabStaffUid' | 'processingStatus'>
): { allowed: boolean; reason?: string } {
  if (!isActiveStaffActor(actor) || !actor) {
    return { allowed: false, reason: 'Active authenticated staff session is required.' };
  }
  if (actor.role !== 'Doctor') {
    return {
      allowed: false,
      reason:
        'Only a licensed Doctor can verify and approve laboratory results for clinical release. Lab staff cannot verify results.',
    };
  }
  if (result.enteredByUid && result.enteredByUid === actor.uid && actor.role !== 'Doctor') {
    return {
      allowed: false,
      reason: 'Laboratory staff cannot self-approve their own entered results.',
    };
  }
  if (result.processingStatus !== 'Completed') {
    return {
      allowed: false,
      reason: 'Only laboratory results in Completed status can be verified by a Doctor.',
    };
  }
  return { allowed: true };
}

export function canActorViewInternalLabNotes(actor?: LabActorContext | null): boolean {
  if (!isActiveStaffActor(actor) || !actor) return false;
  if (actor.role === 'Admin' || actor.role === 'Doctor' || actor.role === 'Pharmacist') {
    return true;
  }
  return Boolean(actor.labAuthorized);
}

export function redactDiagnosticResultForRole(
  result: DiagnosticResultRecord,
  actor?: LabActorContext | null
): DiagnosticResultRecord | null {
  if (!actor || !actor.role) return null;
  if (actor.role === 'Accountant') {
    // Accountants only interact with billing invoices, never clinical lab data
    return null;
  }
  if (actor.role === 'Receptionist' && !actor.labAuthorized) {
    return {
      ...result,
      entries: [],
      internalLabNotes: undefined,
      reportSummaryNotes: undefined,
      revisionHistory: [],
    };
  }
  if (!canActorViewInternalLabNotes(actor)) {
    return {
      ...result,
      internalLabNotes: undefined,
    };
  }
  return result;
}

/**
 * 2. Test Catalogue & Reference Range Validation (No Invented Ranges)
 */
export function normalizeParameterConfig(
  raw: DiagnosticParameterConfig,
  actor?: LabActorContext | null,
  nowIso: string = new Date().toISOString()
): DiagnosticParameterConfig {
  const cleanName = (raw.name || '').trim();
  if (!cleanName) {
    throw new Error('Every diagnostic test parameter must have a valid name.');
  }

  if (!raw.referenceRangeConfigured) {
    return {
      parameterId: raw.parameterId || `param_${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      name: cleanName,
      unit: raw.unit?.trim() || undefined,
      referenceRangeConfigured: false,
    };
  }

  const hasMin = raw.refMin !== undefined && raw.refMin !== null && Number.isFinite(Number(raw.refMin));
  const hasMax = raw.refMax !== undefined && raw.refMax !== null && Number.isFinite(Number(raw.refMax));
  const cleanText = raw.refText?.trim() || undefined;

  if (!hasMin && !hasMax && !cleanText) {
    throw new Error(
      `Parameter "${cleanName}" is marked as having a configured reference range, so you must enter refMin, refMax, or reference text explicitly.`
    );
  }

  const minVal = hasMin ? Number(raw.refMin) : undefined;
  const maxVal = hasMax ? Number(raw.refMax) : undefined;
  if (minVal !== undefined && maxVal !== undefined && minVal > maxVal) {
    throw new Error(
      `Invalid configured reference range for "${cleanName}": minimum (${minVal}) cannot exceed maximum (${maxVal}).`
    );
  }

  return {
    parameterId: raw.parameterId || `param_${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
    name: cleanName,
    unit: raw.unit?.trim() || undefined,
    referenceRangeConfigured: true,
    ...(minVal !== undefined ? { refMin: minVal } : {}),
    ...(maxVal !== undefined ? { refMax: maxVal } : {}),
    ...(cleanText ? { refText: cleanText } : {}),
    configuredByUid: raw.configuredByUid || actor?.uid,
    configuredByName: raw.configuredByName || actor?.name,
    configuredAt: raw.configuredAt || nowIso,
  };
}

export function validateDiagnosticTestInput(
  input: Omit<DiagnosticTestCatalogItem, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
  existingTests: DiagnosticTestCatalogItem[],
  actor?: LabActorContext | null
): DiagnosticTestCatalogItem {
  const code = (input.testCode || '').trim().toUpperCase();
  const name = (input.name || '').trim();
  const category = (input.category || '').trim();

  if (!code || code.length < 2) {
    throw new Error('Test code is required (minimum 2 characters).');
  }
  if (!name || name.length < 2) {
    throw new Error('Test name is required.');
  }
  if (!category) {
    throw new Error('Test category is required.');
  }
  if (!DIAGNOSTIC_SAMPLE_TYPES.includes(input.sampleType)) {
    throw new Error(`Unsupported sample type "${input.sampleType}".`);
  }

  const dup = existingTests.find(
    (t) => t.id !== input.id && t.testCode.trim().toUpperCase() === code
  );
  if (dup) {
    throw new Error(`Diagnostic test code "${code}" is already registered (${dup.name}).`);
  }

  if (!Number.isFinite(input.price) || input.price < 0) {
    throw new Error('Test price must be zero or a positive INR amount.');
  }
  if (!Number.isFinite(input.taxPercent) || input.taxPercent < 0 || input.taxPercent > 28) {
    throw new Error('Applicable tax percentage must be between 0% and 28%.');
  }
  if (!Number.isFinite(input.turnaroundHours) || input.turnaroundHours <= 0) {
    throw new Error('Standard turnaround time (hours) must be greater than zero.');
  }

  const branchIds = Array.from(
    new Set((input.branchIds || [DEFAULT_BRANCH_ID]).map((b) => b.trim()).filter(Boolean))
  );
  if (branchIds.length === 0) {
    throw new Error('At least one clinic branch must be enabled for this test.');
  }

  const nowIso = new Date().toISOString();
  const normalizedParams = (input.parameters || []).map((p) =>
    normalizeParameterConfig(p, actor, nowIso)
  );

  return {
    id: input.id || `labtest_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    testCode: code,
    name,
    category,
    description: (input.description || '').trim(),
    sampleType: input.sampleType,
    preparationInstructions:
      (input.preparationInstructions || '').trim() || 'Follow standard clinic sample guidelines.',
    turnaroundHours: Number(input.turnaroundHours),
    price: fromPaise(toPaise(input.price)),
    taxPercent: Number(input.taxPercent),
    active: Boolean(input.active),
    branchIds,
    parameters: normalizedParams,
    createdAt: existingTests.find((t) => t.id === input.id)?.createdAt || nowIso,
    updatedAt: nowIso,
    updatedByName: actor?.name || input.updatedByName,
  };
}

/**
 * 3. Doctor Test Orders (Multi-Branch & Consultation Linked)
 */
export function buildDiagnosticOrderRecord(params: {
  actor: LabActorContext;
  patient: Patient;
  consultation: Consultation;
  testsCatalog: DiagnosticTestCatalogItem[];
  packagesCatalog: DiagnosticTestPackage[];
  selectedTestIds: string[];
  selectedPackageIds?: string[];
  clinicalReason: string;
  priority: DiagnosticOrderPriority;
  orderingBranchId: string;
  performingBranchId: string;
  crossBranchAuthorized?: boolean;
  crossBranchAuthorizedByUid?: string;
  crossBranchAuthorizedByName?: string;
  orderNumber: string;
  id?: string;
  idempotencyKey?: string;
}): DiagnosticOrder {
  const authCheck = canActorCreateClinicalDiagnosticOrder(params.actor);
  if (!authCheck.allowed) {
    throw new Error(authCheck.reason || 'Unauthorized to issue diagnostic orders.');
  }
  if (!params.patient || params.patient.status === 'Archived') {
    throw new Error('Cannot issue diagnostic orders for an archived or missing patient.');
  }
  if (!params.consultation || params.consultation.patientId !== params.patient.id) {
    throw new Error('Diagnostic order must reference a valid consultation for the selected patient.');
  }

  const orderingBranchId = resolveRecordBranchId(params.orderingBranchId);
  const performingBranchId = resolveRecordBranchId(params.performingBranchId);

  if (!canStaffAccessBranch(params.actor, orderingBranchId)) {
    throw new Error(
      `Doctor ${params.actor.name} is not assigned to ordering branch (${orderingBranchId}).`
    );
  }

  const isCrossBranch = orderingBranchId !== performingBranchId;
  if (isCrossBranch && !params.crossBranchAuthorized) {
    throw new Error(
      `Cross-branch laboratory routing (${orderingBranchId} -> ${performingBranchId}) requires explicit cross-branch authorization.`
    );
  }

  const reason = (params.clinicalReason || '').trim();
  if (reason.length < 3) {
    throw new Error('Clinical reason / indication (minimum 3 characters) is required.');
  }

  const orderedLines: DiagnosticOrderedTestLine[] = [];
  const seenTestIds = new Set<string>();
  const resolvedPkgIds: string[] = [];

  for (const pkgId of params.selectedPackageIds || []) {
    const pkg = params.packagesCatalog.find((p) => p.id === pkgId);
    if (!pkg || !pkg.active) {
      throw new Error(`Diagnostic package "${pkgId}" is inactive or not found.`);
    }
    if (!pkg.branchIds.includes(performingBranchId)) {
      throw new Error(
        `Diagnostic package "${pkg.name}" is not available at performing branch (${performingBranchId}).`
      );
    }
    resolvedPkgIds.push(pkg.id);

    const pkgTests = pkg.testIds
      .map((tid) => params.testsCatalog.find((t) => t.id === tid))
      .filter((t): t is DiagnosticTestCatalogItem => Boolean(t && t.active));

    if (pkgTests.length === 0) {
      throw new Error(`Diagnostic package "${pkg.name}" contains no active tests.`);
    }

    // Distribute package fee proportionally or on first test line cleanly using integer paise
    const pkgPaise = toPaise(pkg.packagePrice);
    const perTestPaise = Math.floor(pkgPaise / pkgTests.length);
    const remainderPaise = pkgPaise - perTestPaise * pkgTests.length;

    pkgTests.forEach((t, idx) => {
      if (seenTestIds.has(t.id)) return;
      seenTestIds.add(t.id);
      orderedLines.push({
        testId: t.id,
        testCode: t.testCode,
        testName: t.name,
        category: t.category,
        sampleType: t.sampleType,
        packageId: pkg.id,
        packageName: pkg.name,
        unitPrice: fromPaise(perTestPaise + (idx === 0 ? remainderPaise : 0)),
        taxPercent: pkg.taxPercent,
      });
    });
  }

  for (const testId of params.selectedTestIds || []) {
    if (seenTestIds.has(testId)) continue;
    const test = params.testsCatalog.find((t) => t.id === testId);
    if (!test || !test.active) {
      throw new Error(`Diagnostic test "${testId}" is inactive or does not exist.`);
    }
    if (!test.branchIds.includes(performingBranchId)) {
      throw new Error(
        `Test "${test.name}" (${test.testCode}) is not available at performing branch (${performingBranchId}).`
      );
    }
    seenTestIds.add(test.id);
    orderedLines.push({
      testId: test.id,
      testCode: test.testCode,
      testName: test.name,
      category: test.category,
      sampleType: test.sampleType,
      unitPrice: test.price,
      taxPercent: test.taxPercent,
    });
  }

  if (orderedLines.length === 0) {
    throw new Error('Select at least one active diagnostic test or package.');
  }

  const nowIso = new Date().toISOString();
  return {
    id: params.id || `diagord_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    orderNumber: params.orderNumber,
    patientId: params.patient.id,
    patientCode: params.patient.patientId,
    patientName: params.patient.name,
    patientPhone: params.patient.phone,
    consultationId: params.consultation.id,
    doctorId: params.consultation.doctorId,
    doctorName: params.actor.name || params.consultation.doctorName,
    orderingBranchId,
    performingBranchId,
    ...(isCrossBranch
      ? {
          crossBranchAuthorized: true,
          crossBranchAuthorizedByUid: params.crossBranchAuthorizedByUid || params.actor.uid,
          crossBranchAuthorizedByName: params.crossBranchAuthorizedByName || params.actor.name,
        }
      : {}),
    tests: orderedLines,
    ...(resolvedPkgIds.length > 0 ? { packageIds: resolvedPkgIds } : {}),
    clinicalReason: reason,
    priority: params.priority,
    status: 'Sample Pending',
    billingStatus: 'Unbilled',
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
    createdAt: nowIso,
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    updatedAt: nowIso,
  };
}

/**
 * 4. Sample Collection & Duplicate Prevention
 */
export function generateSampleBarcode(sampleId: string, orderNumber: string): string {
  const cleanOrder = orderNumber.replace(/[^A-Z0-9]/gi, '').slice(-8).toUpperCase();
  const cleanSample = sampleId.replace(/[^A-Z0-9]/gi, '').slice(-6).toUpperCase();
  return `SC-LAB-${cleanOrder}-${cleanSample}`;
}

export function buildSampleCollectionRecord(params: {
  actor: LabActorContext;
  order: DiagnosticOrder;
  sampleType: DiagnosticSampleType;
  existingSamples: DiagnosticSample[];
  sampleCode: string;
  collectionStatus?: DiagnosticSampleStatus;
  notes?: string;
  id?: string;
  idempotencyKey?: string;
}): DiagnosticSample {
  const auth = canActorCollectSample(params.actor);
  if (!auth.allowed) {
    throw new Error(auth.reason || 'Unauthorized to collect laboratory samples.');
  }
  if (params.order.status === 'Cancelled') {
    throw new Error(`Order ${params.order.orderNumber} is Cancelled and cannot accept sample collection.`);
  }
  const sampleBranch = resolveRecordBranchId(params.order.performingBranchId);
  if (!canStaffAccessBranch(params.actor, sampleBranch)) {
    throw new Error(
      `Staff member ${params.actor.name} is not authorized to access branch (${sampleBranch}) for sample collection.`
    );
  }

  // Prevent duplicate collection for same order + sampleType unless prior sample was Rejected/Recollection Required
  const activeExisting = params.existingSamples.find(
    (s) =>
      s.orderId === params.order.id &&
      s.sampleType === params.sampleType &&
      (s.collectionStatus === 'Pending Collection' || s.collectionStatus === 'Collected')
  );
  if (activeExisting) {
    throw new Error(
      `Duplicate sample collection blocked: Sample ${activeExisting.sampleId} (${params.sampleType}) is already "${activeExisting.collectionStatus}" for order ${params.order.orderNumber}.`
    );
  }

  const nowIso = new Date().toISOString();
  const status: DiagnosticSampleStatus = params.collectionStatus || 'Collected';
  const sampleId = params.sampleCode;
  const barcodeValue = generateSampleBarcode(sampleId, params.order.orderNumber);

  return {
    id: params.id || `labsmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    sampleId,
    barcodeValue,
    orderId: params.order.id,
    orderNumber: params.order.orderNumber,
    patientId: params.order.patientId,
    patientCode: params.order.patientCode,
    patientName: params.order.patientName,
    branchId: sampleBranch,
    sampleType: params.sampleType,
    collectionStatus: status,
    ...(status === 'Collected'
      ? {
          collectedAt: nowIso,
          collectedByUid: params.actor.uid,
          collectedByName: params.actor.name,
        }
      : {}),
    trackingHistory: [
      {
        timestamp: nowIso,
        status,
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        notes: params.notes?.trim() || `Sample ${status.toLowerCase()}`,
      },
    ],
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

/**
 * 5. Lab Result Entry & Strictly Configured Reference Ranges
 */
export function computeAbnormalFlag(
  rawValue: string,
  paramConfig?: Pick<DiagnosticParameterConfig, 'referenceRangeConfigured' | 'refMin' | 'refMax'>
): { abnormalFlag: LabAbnormalFlag; numericValue?: number } {
  const num = rawValue.trim() !== '' ? Number(rawValue.trim()) : NaN;
  const numericValue = Number.isFinite(num) ? num : undefined;

  if (!paramConfig || !paramConfig.referenceRangeConfigured) {
    return { abnormalFlag: 'Unspecified', numericValue };
  }
  if (numericValue === undefined) {
    return { abnormalFlag: 'Unspecified' };
  }
  if (paramConfig.refMin !== undefined && numericValue < paramConfig.refMin) {
    return { abnormalFlag: 'Low', numericValue };
  }
  if (paramConfig.refMax !== undefined && numericValue > paramConfig.refMax) {
    return { abnormalFlag: 'High', numericValue };
  }
  if (paramConfig.refMin !== undefined || paramConfig.refMax !== undefined) {
    return { abnormalFlag: 'Normal', numericValue };
  }
  return { abnormalFlag: 'Unspecified', numericValue };
}

export function buildDiagnosticResultEntries(
  rawEntries: Array<{
    testId: string;
    testCode: string;
    testName: string;
    parameterId: string;
    parameterName: string;
    value: string;
    unit?: string;
  }>,
  testsCatalog: DiagnosticTestCatalogItem[]
): DiagnosticResultEntry[] {
  return rawEntries.map((raw) => {
    const test = testsCatalog.find((t) => t.id === raw.testId);
    const paramConfig = test?.parameters.find((p) => p.parameterId === raw.parameterId);
    const computed = computeAbnormalFlag(raw.value, paramConfig);
    const configured = Boolean(paramConfig?.referenceRangeConfigured);

    return {
      testId: raw.testId,
      testCode: raw.testCode,
      testName: raw.testName,
      parameterId: raw.parameterId,
      parameterName: raw.parameterName,
      value: String(raw.value ?? '').trim(),
      ...(computed.numericValue !== undefined ? { numericValue: computed.numericValue } : {}),
      ...(paramConfig?.unit || raw.unit ? { unit: paramConfig?.unit || raw.unit } : {}),
      referenceRangeConfigured: configured,
      ...(configured && paramConfig?.refMin !== undefined
        ? { configuredRefMin: paramConfig.refMin }
        : {}),
      ...(configured && paramConfig?.refMax !== undefined
        ? { configuredRefMax: paramConfig.refMax }
        : {}),
      ...(configured && paramConfig?.refText
        ? { configuredRefText: paramConfig.refText }
        : {}),
      abnormalFlag: computed.abnormalFlag,
    };
  });
}

export function buildOrUpdateDiagnosticResultRecord(params: {
  actor: LabActorContext;
  order: DiagnosticOrder;
  sample: DiagnosticSample;
  testsCatalog: DiagnosticTestCatalogItem[];
  existingResult?: DiagnosticResultRecord | null;
  processingStatus: LabProcessingStatus;
  rawEntries: Array<{
    testId: string;
    testCode: string;
    testName: string;
    parameterId: string;
    parameterName: string;
    value: string;
    unit?: string;
  }>;
  internalLabNotes?: string;
  reportSummaryNotes?: string;
  reportNumber: string;
  id?: string;
}): DiagnosticResultRecord {
  const procAuth = canActorProcessLabResults(params.actor);
  if (!procAuth.allowed) {
    throw new Error(procAuth.reason || 'Unauthorized to process laboratory results.');
  }
  if (params.order.status === 'Cancelled') {
    throw new Error('Cannot process laboratory results for a cancelled diagnostic order.');
  }
  if (params.sample.collectionStatus !== 'Collected') {
    throw new Error(
      `Sample ${params.sample.sampleId} must be in "Collected" status before entering lab results (current: ${params.sample.collectionStatus}).`
    );
  }
  const performingBranchId = resolveRecordBranchId(params.order.performingBranchId);
  if (!canStaffAccessBranch(params.actor, performingBranchId)) {
    throw new Error(
      `Lab staff ${params.actor.name} is not assigned to performing branch (${performingBranchId}).`
    );
  }
  if (
    params.order.orderingBranchId !== performingBranchId &&
    !params.order.crossBranchAuthorized
  ) {
    throw new Error(
      'Cross-branch laboratory processing requires explicit cross-branch authorization on the order.'
    );
  }

  if (
    params.existingResult &&
    params.existingResult.verificationStatus === 'Verified'
  ) {
    throw new Error(
      'Verified diagnostic results are locked. A licensed Doctor must create a documented revision to amend verified results.'
    );
  }

  const nowIso = new Date().toISOString();
  const entries = buildDiagnosticResultEntries(params.rawEntries, params.testsCatalog);
  if (params.processingStatus === 'Completed' && entries.length === 0) {
    throw new Error('At least one measured parameter entry is required to mark processing Completed.');
  }

  const prev = params.existingResult;
  const history = [
    ...(prev?.processingHistory || []),
    {
      timestamp: nowIso,
      status: params.processingStatus,
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      notes: `Lab status updated to ${params.processingStatus}`,
    },
  ];

  return {
    id: prev?.id || params.id || `labres_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    reportNumber: prev?.reportNumber || params.reportNumber,
    orderId: params.order.id,
    orderNumber: params.order.orderNumber,
    sampleId: params.sample.id,
    patientId: params.order.patientId,
    patientCode: params.order.patientCode,
    patientName: params.order.patientName,
    consultationId: params.order.consultationId,
    doctorId: params.order.doctorId,
    doctorName: params.order.doctorName,
    orderingBranchId: resolveRecordBranchId(params.order.orderingBranchId),
    performingBranchId,
    ...(params.order.crossBranchAuthorized
      ? {
          crossBranchAuthorized: true,
          crossBranchAuthorizedByName: params.order.crossBranchAuthorizedByName,
        }
      : {}),
    processingStatus: params.processingStatus,
    assignedLabStaffUid: prev?.assignedLabStaffUid || params.actor.uid,
    assignedLabStaffName: prev?.assignedLabStaffName || params.actor.name,
    enteredByUid: params.actor.uid,
    enteredByName: params.actor.name,
    enteredAt: nowIso,
    entries,
    ...(params.internalLabNotes?.trim() ? { internalLabNotes: params.internalLabNotes.trim() } : {}),
    ...(params.reportSummaryNotes?.trim()
      ? { reportSummaryNotes: params.reportSummaryNotes.trim() }
      : {}),
    processingHistory: history,
    verificationStatus: 'Unverified',
    releasedToPatient: false,
    revisionNumber: prev?.revisionNumber || 1,
    revisionHistory: prev?.revisionHistory || [],
    createdAt: prev?.createdAt || nowIso,
    updatedAt: nowIso,
  };
}

/**
 * 6. Doctor Verification & Revision-Preserving Amendments
 */
export function verifyDiagnosticResultByDoctor(params: {
  actor: LabActorContext;
  result: DiagnosticResultRecord;
  releaseToPatient?: boolean;
}): DiagnosticResultRecord {
  const auth = canActorVerifyDiagnosticResult(params.actor, params.result);
  if (!auth.allowed) {
    throw new Error(auth.reason || 'Unauthorized to verify laboratory results.');
  }

  const nowIso = new Date().toISOString();
  const shouldRelease = Boolean(params.releaseToPatient);

  return {
    ...params.result,
    verificationStatus: 'Verified',
    verifiedByUid: params.actor.uid,
    verifiedByName: params.actor.name,
    verifiedAt: nowIso,
    releasedToPatient: shouldRelease,
    ...(shouldRelease
      ? {
          releasedAt: nowIso,
          releasedByUid: params.actor.uid,
          releasedByName: params.actor.name,
        }
      : {}),
    updatedAt: nowIso,
  };
}

export function amendVerifiedDiagnosticResult(params: {
  actor: LabActorContext;
  result: DiagnosticResultRecord;
  testsCatalog: DiagnosticTestCatalogItem[];
  updatedEntries: Array<{
    testId: string;
    testCode: string;
    testName: string;
    parameterId: string;
    parameterName: string;
    value: string;
    unit?: string;
  }>;
  reason: string;
  reportSummaryNotes?: string;
  reverifyImmediately?: boolean;
}): DiagnosticResultRecord {
  if (!isActiveStaffActor(params.actor) || params.actor.role !== 'Doctor') {
    throw new Error('Only an authorized Doctor can amend verified diagnostic results.');
  }
  const cleanReason = (params.reason || '').trim();
  if (cleanReason.length < 5) {
    throw new Error('Amendment reason (minimum 5 characters) is mandatory for clinical audit history.');
  }

  const nowIso = new Date().toISOString();
  const snapshot: DiagnosticResultRevision = {
    revisionNumber: params.result.revisionNumber || 1,
    revisedAt: nowIso,
    revisedByUid: params.actor.uid,
    revisedByName: params.actor.name,
    reason: cleanReason,
    previousEntries: params.result.entries,
    previousVerificationStatus: params.result.verificationStatus,
    previousVerifiedByName: params.result.verifiedByName,
    previousVerifiedAt: params.result.verifiedAt,
  };

  const nextEntries = buildDiagnosticResultEntries(params.updatedEntries, params.testsCatalog);
  const reverify = Boolean(params.reverifyImmediately);

  return {
    ...params.result,
    entries: nextEntries,
    ...(params.reportSummaryNotes !== undefined
      ? { reportSummaryNotes: params.reportSummaryNotes.trim() || undefined }
      : {}),
    verificationStatus: reverify ? 'Verified' : 'Unverified',
    verifiedByUid: reverify ? params.actor.uid : undefined,
    verifiedByName: reverify ? params.actor.name : undefined,
    verifiedAt: reverify ? nowIso : undefined,
    releasedToPatient: reverify ? params.result.releasedToPatient : false,
    revisionNumber: (params.result.revisionNumber || 1) + 1,
    revisionHistory: [...(params.result.revisionHistory || []), snapshot],
    updatedAt: nowIso,
  };
}

/**
 * 7. Patient Portal Release Filter (Strictly Verified & Released, No Internal Lab Notes)
 */
export function sanitizeDiagnosticResultForPatient(
  result: DiagnosticResultRecord
): DiagnosticResultRecord {
  return {
    ...result,
    internalLabNotes: undefined,
    assignedLabStaffUid: undefined,
    enteredByUid: undefined,
  };
}

export function filterReleasedLabResultsForPatient(
  results: DiagnosticResultRecord[],
  patientDocId: string,
  patientCode?: string
): DiagnosticResultRecord[] {
  if (!patientDocId) return [];
  return results
    .filter((r) => {
      const ownsRecord =
        r.patientId === patientDocId || (patientCode ? r.patientCode === patientCode : false);
      return (
        ownsRecord &&
        r.processingStatus === 'Completed' &&
        r.verificationStatus === 'Verified' &&
        r.releasedToPatient === true
      );
    })
    .map(sanitizeDiagnosticResultForPatient)
    .sort((a, b) => (b.verifiedAt || b.updatedAt).localeCompare(a.verifiedAt || a.updatedAt));
}

/**
 * 8. Billing Integration & Anti-Double-Billing Validation (Integer Paise)
 */
export function computeDiagnosticOrderTotalsPaise(order: DiagnosticOrder): {
  subtotalPaise: number;
  taxPaise: number;
  grandTotalPaise: number;
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
  description: string;
} {
  let subtotalPaise = 0;
  let taxPaise = 0;

  for (const line of order.tests) {
    const linePaise = toPaise(line.unitPrice);
    const lineTaxPaise = Math.round((linePaise * (line.taxPercent || 0)) / 100);
    subtotalPaise += linePaise;
    taxPaise += lineTaxPaise;
  }

  const grandTotalPaise = subtotalPaise + taxPaise;
  const testSummary = order.tests.map((t) => `${t.testCode} (${t.testName})`).join(', ');
  const description = `Diagnostic Order ${order.orderNumber}: ${testSummary}`.slice(0, 220);

  return {
    subtotalPaise,
    taxPaise,
    grandTotalPaise,
    subtotal: fromPaise(subtotalPaise),
    taxAmount: fromPaise(taxPaise),
    grandTotal: fromPaise(grandTotalPaise),
    description,
  };
}

export function validateDiagnosticOrderForBilling(params: {
  order: DiagnosticOrder;
  existingInvoices: Invoice[];
  billingBranchId: string;
  allowCrossBranch?: boolean;
}): { valid: boolean; reason?: string } {
  const { order, existingInvoices, billingBranchId, allowCrossBranch = false } = params;

  if (order.status === 'Cancelled') {
    return { valid: false, reason: `Diagnostic order ${order.orderNumber} is Cancelled.` };
  }

  const duplicateInvoice = existingInvoices.find(
    (inv) =>
      !isCancelledInvoice(inv) &&
      (inv.diagnosticOrderId === order.id ||
        (order.billedInvoiceId && inv.id === order.billedInvoiceId))
  );
  if (duplicateInvoice) {
    return {
      valid: false,
      reason: `Duplicate billing blocked: Diagnostic order ${order.orderNumber} is already billed under invoice ${duplicateInvoice.invoiceNumber}.`,
    };
  }

  if (order.billingStatus === 'Billed' && order.billedInvoiceId) {
    return {
      valid: false,
      reason: `Diagnostic order ${order.orderNumber} is already marked Billed (${order.billedInvoiceNumber || order.billedInvoiceId}).`,
    };
  }

  const cleanBillingBranch = resolveRecordBranchId(billingBranchId);
  const performingBranch = resolveRecordBranchId(order.performingBranchId);
  const orderingBranch = resolveRecordBranchId(order.orderingBranchId);
  if (
    cleanBillingBranch !== performingBranch &&
    cleanBillingBranch !== orderingBranch &&
    !allowCrossBranch
  ) {
    return {
      valid: false,
      reason: `Branch billing mismatch: order ${order.orderNumber} belongs to branch ${performingBranch}, not ${cleanBillingBranch}. Admin override required for cross-branch billing.`,
    };
  }

  return { valid: true };
}
