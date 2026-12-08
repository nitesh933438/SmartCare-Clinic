/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Consultation,
  CriticalAlertHistoryEvent,
  CriticalBasis,
  CriticalEscalationPolicy,
  CriticalResultAlert,
  DiagnosticOrder,
  DiagnosticOrderPriority,
  DiagnosticOrderedTestLine,
  DiagnosticParameterConfig,
  DiagnosticQcAuditEntry,
  DiagnosticQcConfig,
  DiagnosticQcRecord,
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
  QcReviewStatus,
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

export function assertNotModifyingOwnLabPermissions(
  actorUid: string | undefined,
  targetUid: string | undefined,
  targetEmail?: string,
  actorEmail?: string
): void {
  if (actorUid && targetUid && actorUid === targetUid) {
    throw new Error(
      'Security guard: laboratory and clinical staff cannot modify their own permissions or lab authorization.'
    );
  }
  if (
    actorEmail &&
    targetEmail &&
    actorEmail.trim().toLowerCase() === targetEmail.trim().toLowerCase()
  ) {
    throw new Error(
      'Security guard: laboratory and clinical staff cannot modify their own permissions or lab authorization.'
    );
  }
}

export function canActorConfigureLabQc(actor?: LabActorContext | null): {
  allowed: boolean;
  reason?: string;
} {
  if (!isActiveStaffActor(actor) || !actor) {
    return { allowed: false, reason: 'Active authenticated staff session is required.' };
  }
  if (
    actor.role === 'Admin' ||
    actor.role === 'Doctor' ||
    actor.labAuthorized === true
  ) {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason:
      'Only an authorized Laboratory Administrator, Doctor, or Admin can configure QC limits and procedures.',
  };
}

export function canActorRecordLabQc(actor?: LabActorContext | null): {
  allowed: boolean;
  reason?: string;
} {
  return canActorProcessLabResults(actor);
}

export function canActorReviewLabQc(
  actor?: LabActorContext | null,
  record?: Pick<DiagnosticQcRecord, 'recordedByUid' | 'reviewStatus'> | null
): { allowed: boolean; reason?: string } {
  if (!isActiveStaffActor(actor) || !actor) {
    return { allowed: false, reason: 'Active authenticated staff session is required.' };
  }
  const authorizedRole =
    actor.role === 'Admin' ||
    actor.role === 'Doctor' ||
    actor.labAuthorized === true;
  if (!authorizedRole) {
    return {
      allowed: false,
      reason: 'Only Admin, Doctor, or lab-authorized personnel can review QC runs.',
    };
  }
  if (
    record &&
    record.recordedByUid === actor.uid &&
    actor.role !== 'Admin' &&
    actor.role !== 'Doctor'
  ) {
    return {
      allowed: false,
      reason:
        'Segregation of duties: the technician who recorded a QC run cannot self-review or self-clear it; supervisor/Doctor/Admin review is required.',
    };
  }
  return { allowed: true };
}

export function canActorFlagCriticalResult(actor?: LabActorContext | null): {
  allowed: boolean;
  reason?: string;
} {
  if (!isActiveStaffActor(actor) || !actor) {
    return { allowed: false, reason: 'Active authenticated staff session is required.' };
  }
  if (actor.role === 'Doctor' || actor.role === 'Admin') {
    return { allowed: true };
  }
  return canActorProcessLabResults(actor);
}

export function canActorAcknowledgeCriticalResult(
  actor?: LabActorContext | null,
  alert?: Pick<CriticalResultAlert, 'orderingBranchId' | 'performingBranchId'> | null
): { allowed: boolean; reason?: string } {
  if (!isActiveStaffActor(actor) || !actor) {
    return { allowed: false, reason: 'Active authenticated staff session is required.' };
  }
  if (actor.role !== 'Doctor') {
    return {
      allowed: false,
      reason:
        'Only an active responsible Doctor can record clinical acknowledgement of a critical laboratory result.',
    };
  }
  if (
    alert &&
    !canStaffAccessBranch(actor, resolveRecordBranchId(alert.orderingBranchId)) &&
    !canStaffAccessBranch(actor, resolveRecordBranchId(alert.performingBranchId))
  ) {
    return {
      allowed: false,
      reason: `Doctor ${actor.name} does not have branch access for critical alert (${alert.orderingBranchId} / ${alert.performingBranchId}).`,
    };
  }
  return { allowed: true };
}

export function canActorEscalateCriticalAlert(actor?: LabActorContext | null): {
  allowed: boolean;
  reason?: string;
} {
  if (!isActiveStaffActor(actor) || !actor) {
    return { allowed: false, reason: 'Active authenticated staff session is required.' };
  }
  if (actor.role !== 'Doctor' && actor.role !== 'Admin') {
    return {
      allowed: false,
      reason: 'Only an authorized Doctor or Clinic Admin can escalate unacknowledged critical alerts.',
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
      criticalFlaggedByUid: undefined,
    };
  }
  if (!canActorViewInternalLabNotes(actor)) {
    return {
      ...result,
      internalLabNotes: undefined,
      criticalFlaggedByUid: undefined,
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

  let criticalRuleFields: Pick<
    DiagnosticParameterConfig,
    'criticalRuleConfigured' | 'criticalMin' | 'criticalMax' | 'criticalRuleDescription'
  > = { criticalRuleConfigured: false };

  if (raw.criticalRuleConfigured) {
    const hasCritMin =
      raw.criticalMin !== undefined &&
      raw.criticalMin !== null &&
      Number.isFinite(Number(raw.criticalMin));
    const hasCritMax =
      raw.criticalMax !== undefined &&
      raw.criticalMax !== null &&
      Number.isFinite(Number(raw.criticalMax));
    const critDesc = raw.criticalRuleDescription?.trim() || undefined;
    if (!hasCritMin && !hasCritMax && !critDesc) {
      throw new Error(
        `Parameter "${cleanName}" has critical rule enabled, so you must explicitly configure criticalMin, criticalMax, or rule description.`
      );
    }
    const cMin = hasCritMin ? Number(raw.criticalMin) : undefined;
    const cMax = hasCritMax ? Number(raw.criticalMax) : undefined;
    if (cMin !== undefined && cMax !== undefined && cMin >= cMax) {
      throw new Error(
        `Invalid configured critical thresholds for "${cleanName}": critical low (${cMin}) must be strictly below critical high (${cMax}).`
      );
    }
    criticalRuleFields = {
      criticalRuleConfigured: true,
      ...(cMin !== undefined ? { criticalMin: cMin } : {}),
      ...(cMax !== undefined ? { criticalMax: cMax } : {}),
      ...(critDesc ? { criticalRuleDescription: critDesc } : {}),
    };
  }

  if (!raw.referenceRangeConfigured) {
    return {
      parameterId: raw.parameterId || `param_${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      name: cleanName,
      unit: raw.unit?.trim() || undefined,
      referenceRangeConfigured: false,
      ...criticalRuleFields,
      ...(raw.criticalRuleConfigured
        ? {
            configuredByUid: raw.configuredByUid || actor?.uid,
            configuredByName: raw.configuredByName || actor?.name,
            configuredAt: raw.configuredAt || nowIso,
          }
        : {}),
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
    ...criticalRuleFields,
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
  sampleWindowHours?: number;
  expiresAt?: string;
  recollectionOfSampleId?: string;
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

  // Validate specimen type against configured tests on the diagnostic order
  const requiredSampleTypes = Array.from(new Set(params.order.tests.map((t) => t.sampleType)));
  if (requiredSampleTypes.length > 0 && !requiredSampleTypes.includes(params.sampleType)) {
    throw new Error(
      `Invalid sample type "${params.sampleType}" for order ${params.order.orderNumber}. Required specimen type(s): ${requiredSampleTypes.join(', ')}.`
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

  const now = new Date();
  const nowIso = now.toISOString();
  const status: DiagnosticSampleStatus = params.collectionStatus || 'Collected';
  const sampleId = params.sampleCode;
  const barcodeValue = generateSampleBarcode(sampleId, params.order.orderNumber);

  let computedExpiresAt = params.expiresAt;
  if (!computedExpiresAt && params.sampleWindowHours && params.sampleWindowHours > 0) {
    computedExpiresAt = new Date(
      now.getTime() + params.sampleWindowHours * 3600 * 1000
    ).toISOString();
  }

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
    ...(params.sampleWindowHours ? { sampleWindowHours: params.sampleWindowHours } : {}),
    ...(computedExpiresAt ? { expiresAt: computedExpiresAt } : {}),
    ...(params.recollectionOfSampleId
      ? { recollectionOfSampleId: params.recollectionOfSampleId }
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

export type SampleValidationFailureCode =
  | 'sample_missing'
  | 'order_cancelled'
  | 'sample_order_mismatch'
  | 'patient_order_mismatch'
  | 'invalid_sample_type'
  | 'sample_not_collected'
  | 'sample_rejected'
  | 'sample_expired'
  | 'duplicate_sample_processing'
  | 'branch_unauthorized';

export function validateSampleForOrderProcessing(params: {
  actor: LabActorContext;
  order: DiagnosticOrder;
  sample?: DiagnosticSample | null;
  existingResultsForOrder?: DiagnosticResultRecord[];
  nowIso?: string;
}): {
  valid: boolean;
  code?: SampleValidationFailureCode;
  requiresRecollection?: boolean;
  reason?: string;
} {
  const { actor, order, sample, existingResultsForOrder = [], nowIso = new Date().toISOString() } =
    params;

  if (!sample) {
    return {
      valid: false,
      code: 'sample_missing',
      requiresRecollection: true,
      reason: `No specimen record supplied for diagnostic order ${order.orderNumber}.`,
    };
  }
  if (order.status === 'Cancelled') {
    return {
      valid: false,
      code: 'order_cancelled',
      reason: `Cannot process laboratory results for cancelled diagnostic order ${order.orderNumber}.`,
    };
  }
  if (sample.orderId !== order.id) {
    return {
      valid: false,
      code: 'sample_order_mismatch',
      reason: `Sample mismatch blocked: specimen ${sample.sampleId} is linked to order ${sample.orderNumber} (${sample.orderId}), not ${order.orderNumber} (${order.id}).`,
    };
  }
  if (sample.patientId !== order.patientId) {
    return {
      valid: false,
      code: 'patient_order_mismatch',
      reason: `Patient identity mismatch blocked: specimen ${sample.sampleId} belongs to patient ${sample.patientName} (${sample.patientId}), not ${order.patientName} (${order.patientId}).`,
    };
  }

  const requiredTypes = Array.from(new Set(order.tests.map((t) => t.sampleType)));
  if (requiredTypes.length > 0 && !requiredTypes.includes(sample.sampleType)) {
    return {
      valid: false,
      code: 'invalid_sample_type',
      requiresRecollection: true,
      reason: `Invalid sample type "${sample.sampleType}" for order ${order.orderNumber}; configured tests require: ${requiredTypes.join(', ')}. Documented recollection is required.`,
    };
  }

  if (
    sample.collectionStatus === 'Rejected' ||
    sample.collectionStatus === 'Recollection Required'
  ) {
    return {
      valid: false,
      code: 'sample_rejected',
      requiresRecollection: true,
      reason: `Sample ${sample.sampleId} is marked "${sample.collectionStatus}"${sample.rejectionReason ? ` (${sample.rejectionReason})` : ''}. Documented recollection is required before testing.`,
    };
  }
  if (sample.collectionStatus !== 'Collected') {
    return {
      valid: false,
      code: 'sample_not_collected',
      reason: `Sample ${sample.sampleId} must be in "Collected" status before entering lab results (current: ${sample.collectionStatus}).`,
    };
  }

  if (sample.expiresAt && new Date(sample.expiresAt).getTime() < new Date(nowIso).getTime()) {
    return {
      valid: false,
      code: 'sample_expired',
      requiresRecollection: true,
      reason: `Sample ${sample.sampleId} expired at ${sample.expiresAt}. Documented specimen recollection is required before processing.`,
    };
  }

  const duplicateOtherSampleResult = existingResultsForOrder.find(
    (r) =>
      r.orderId === order.id &&
      r.sampleId !== sample.id &&
      r.processingStatus !== 'Rejected'
  );
  if (duplicateOtherSampleResult) {
    return {
      valid: false,
      code: 'duplicate_sample_processing',
      reason: `Duplicate sample processing blocked: order ${order.orderNumber} already has an active result (${duplicateOtherSampleResult.reportNumber}) linked to sample ${duplicateOtherSampleResult.sampleId}.`,
    };
  }

  const performingBranchId = resolveRecordBranchId(order.performingBranchId);
  if (!canStaffAccessBranch(actor, performingBranchId)) {
    return {
      valid: false,
      code: 'branch_unauthorized',
      reason: `Lab staff ${actor.name} is not assigned to performing branch (${performingBranchId}).`,
    };
  }

  return { valid: true };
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
  allResultsForOrder?: DiagnosticResultRecord[];
  qcRecords?: DiagnosticQcRecord[];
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
  nowIso?: string;
  id?: string;
}): DiagnosticResultRecord {
  const procAuth = canActorProcessLabResults(params.actor);
  if (!procAuth.allowed) {
    throw new Error(procAuth.reason || 'Unauthorized to process laboratory results.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const sampleCheck = validateSampleForOrderProcessing({
    actor: params.actor,
    order: params.order,
    sample: params.sample,
    existingResultsForOrder: params.allResultsForOrder,
    nowIso,
  });
  if (!sampleCheck.valid) {
    throw new Error(sampleCheck.reason || 'Sample verification failed before laboratory result processing.');
  }

  const performingBranchId = resolveRecordBranchId(params.order.performingBranchId);
  if (
    params.order.orderingBranchId !== performingBranchId &&
    !params.order.crossBranchAuthorized
  ) {
    throw new Error(
      'Cross-branch laboratory processing requires explicit cross-branch authorization on the order.'
    );
  }

  if (params.qcRecords && params.qcRecords.length > 0) {
    const qcSafety = checkActiveQcSafetyForOrder({
      order: params.order,
      qcRecords: params.qcRecords,
      performingBranchId,
    });
    if (qcSafety.blocked) {
      throw new Error(qcSafety.reason || 'Quality control hold blocks processing for this test.');
    }
  }

  if (
    params.existingResult &&
    (params.existingResult.verificationStatus === 'Verified' ||
      params.existingResult.verificationStatus === 'Amended')
  ) {
    throw new Error(
      'Verified diagnostic results are locked. A licensed Doctor must create a documented revision to amend verified results.'
    );
  }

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
    ...(prev?.isCritical
      ? {
          isCritical: prev.isCritical,
          criticalBasis: prev.criticalBasis,
          criticalFlaggedByUid: prev.criticalFlaggedByUid,
          criticalFlaggedByName: prev.criticalFlaggedByName,
          criticalFlaggedAt: prev.criticalFlaggedAt,
          criticalAlertId: prev.criticalAlertId,
          criticalAckStatus: prev.criticalAckStatus,
          criticalAcknowledgedByName: prev.criticalAcknowledgedByName,
          criticalAcknowledgedAt: prev.criticalAcknowledgedAt,
          criticalEscalatedAt: prev.criticalEscalatedAt,
        }
      : {}),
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
  const branchId = resolveRecordBranchId(params.result.performingBranchId);
  const ordBranchId = resolveRecordBranchId(params.result.orderingBranchId);
  if (
    !canStaffAccessBranch(params.actor, branchId) &&
    !canStaffAccessBranch(params.actor, ordBranchId)
  ) {
    throw new Error(
      `Doctor ${params.actor.name} does not have branch access to verify results for branch (${branchId}).`
    );
  }

  const nowIso = new Date().toISOString();
  const shouldRelease = Boolean(params.releaseToPatient);

  return {
    ...params.result,
    verificationStatus: 'Verified',
    verifiedByUid: params.actor.uid,
    verifiedByName: params.actor.name,
    verifiedAt: nowIso,
    originalVerifiedByName: params.result.originalVerifiedByName || params.actor.name,
    originalVerifiedAt: params.result.originalVerifiedAt || nowIso,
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
  if (
    !canStaffAccessBranch(params.actor, resolveRecordBranchId(params.result.performingBranchId)) &&
    !canStaffAccessBranch(params.actor, resolveRecordBranchId(params.result.orderingBranchId))
  ) {
    throw new Error(
      `Doctor ${params.actor.name} does not have branch access to amend results for branch (${params.result.performingBranchId}).`
    );
  }
  const cleanReason = (params.reason || '').trim();
  if (cleanReason.length < 5) {
    throw new Error('Amendment reason (minimum 5 characters) is mandatory for clinical audit history.');
  }

  const nowIso = new Date().toISOString();
  const reverify = Boolean(params.reverifyImmediately);

  const snapshot: DiagnosticResultRevision = {
    revisionNumber: params.result.revisionNumber || 1,
    revisedAt: nowIso,
    revisedByUid: params.actor.uid,
    revisedByName: params.actor.name,
    reviewerUid: reverify ? params.actor.uid : undefined,
    reviewerName: reverify ? params.actor.name : undefined,
    reviewedAt: reverify ? nowIso : undefined,
    reason: cleanReason,
    previousEntries: params.result.entries,
    previousReportSummaryNotes: params.result.reportSummaryNotes,
    previousVerificationStatus: params.result.verificationStatus,
    previousVerifiedByUid: params.result.verifiedByUid,
    previousVerifiedByName: params.result.verifiedByName,
    previousVerifiedAt: params.result.verifiedAt,
  };

  const nextEntries = buildDiagnosticResultEntries(params.updatedEntries, params.testsCatalog);
  const origVerifiedName =
    params.result.originalVerifiedByName || params.result.verifiedByName;
  const origVerifiedAt = params.result.originalVerifiedAt || params.result.verifiedAt;

  return {
    ...params.result,
    entries: nextEntries,
    ...(params.reportSummaryNotes !== undefined
      ? { reportSummaryNotes: params.reportSummaryNotes.trim() || undefined }
      : {}),
    verificationStatus: reverify ? 'Verified' : 'Amended',
    verifiedByUid: reverify ? params.actor.uid : undefined,
    verifiedByName: reverify ? params.actor.name : undefined,
    verifiedAt: reverify ? nowIso : undefined,
    originalVerifiedByName: origVerifiedName,
    originalVerifiedAt: origVerifiedAt,
    isAmended: true,
    amendedByUid: params.actor.uid,
    amendedByName: params.actor.name,
    amendedAt: nowIso,
    lastAmendmentReason: cleanReason,
    releasedToPatient: reverify ? params.result.releasedToPatient : false,
    revisionNumber: (params.result.revisionNumber || 1) + 1,
    revisionHistory: [...(params.result.revisionHistory || []), snapshot],
    updatedAt: nowIso,
  };
}

/**
 * 7. Patient Portal Release Filter (Strictly Verified & Released, No Internal Lab Notes or QC Data)
 */
export function sanitizeDiagnosticResultForPatient(
  result: DiagnosticResultRecord
): DiagnosticResultRecord {
  return {
    ...result,
    internalLabNotes: undefined,
    assignedLabStaffUid: undefined,
    enteredByUid: undefined,
    criticalFlaggedByUid: undefined,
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
 * 9. Phase 35: Laboratory Quality Control (Clinic-Configured Limits Only — Zero Invented Thresholds)
 */
export function normalizeQcConfigInput(
  input: Omit<
    DiagnosticQcConfig,
    'id' | 'configuredByUid' | 'configuredByName' | 'configuredByRole' | 'configuredAt' | 'updatedAt'
  > & { id?: string },
  actor: LabActorContext,
  nowIso: string = new Date().toISOString()
): DiagnosticQcConfig {
  const auth = canActorConfigureLabQc(actor);
  if (!auth.allowed) {
    throw new Error(auth.reason || 'Unauthorized to configure laboratory QC rules.');
  }

  const controlTestName = (input.controlTestName || '').trim();
  if (controlTestName.length < 2) {
    throw new Error('Control test name is required (minimum 2 characters).');
  }
  if (!input.diagnosticTestId || !input.diagnosticTestCode || !input.diagnosticTestName) {
    throw new Error('Associated diagnostic test is required for QC configuration.');
  }

  const branchIds = Array.from(
    new Set((input.branchIds || [DEFAULT_BRANCH_ID]).map((b) => b.trim()).filter(Boolean))
  );
  if (branchIds.length === 0) {
    throw new Error('At least one clinic branch must be assigned to the QC configuration.');
  }

  if (!input.qcLimitsConfigured) {
    return {
      id: input.id || `qc_cfg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      controlTestName,
      diagnosticTestId: input.diagnosticTestId,
      diagnosticTestCode: input.diagnosticTestCode,
      diagnosticTestName: input.diagnosticTestName,
      ...(input.unit?.trim() ? { unit: input.unit.trim() } : {}),
      qcLimitsConfigured: false,
      ...(input.procedureNotes?.trim() ? { procedureNotes: input.procedureNotes.trim() } : {}),
      active: Boolean(input.active),
      branchIds,
      configuredByUid: actor.uid,
      configuredByName: actor.name,
      configuredByRole: actor.role!,
      configuredAt: nowIso,
      updatedAt: nowIso,
    };
  }

  const hasMin =
    input.minLimit !== undefined && input.minLimit !== null && Number.isFinite(Number(input.minLimit));
  const hasMax =
    input.maxLimit !== undefined && input.maxLimit !== null && Number.isFinite(Number(input.maxLimit));
  const expectedText = input.expectedText?.trim() || undefined;

  if (!hasMin && !hasMax && !expectedText) {
    throw new Error(
      `QC configuration "${controlTestName}" has QC limits enabled, so clinic-defined minLimit, maxLimit, or expectedText must be entered explicitly.`
    );
  }

  const minVal = hasMin ? Number(input.minLimit) : undefined;
  const maxVal = hasMax ? Number(input.maxLimit) : undefined;
  if (minVal !== undefined && maxVal !== undefined && minVal > maxVal) {
    throw new Error(
      `Invalid QC limits for "${controlTestName}": minimum (${minVal}) cannot exceed maximum (${maxVal}).`
    );
  }

  return {
    id: input.id || `qc_cfg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    controlTestName,
    diagnosticTestId: input.diagnosticTestId,
    diagnosticTestCode: input.diagnosticTestCode,
    diagnosticTestName: input.diagnosticTestName,
    ...(input.unit?.trim() ? { unit: input.unit.trim() } : {}),
    qcLimitsConfigured: true,
    ...(minVal !== undefined ? { minLimit: minVal } : {}),
    ...(maxVal !== undefined ? { maxLimit: maxVal } : {}),
    ...(expectedText ? { expectedText } : {}),
    ...(input.procedureNotes?.trim() ? { procedureNotes: input.procedureNotes.trim() } : {}),
    active: Boolean(input.active),
    branchIds,
    configuredByUid: actor.uid,
    configuredByName: actor.name,
    configuredByRole: actor.role!,
    configuredAt: nowIso,
    updatedAt: nowIso,
  };
}

export function evaluateQcMeasurement(
  rawValue: string,
  config: Pick<DiagnosticQcConfig, 'qcLimitsConfigured' | 'minLimit' | 'maxLimit' | 'expectedText'>
): { suggestedStatus: QcReviewStatus; numericValue?: number } {
  const trimmed = String(rawValue ?? '').trim();
  const num = trimmed !== '' ? Number(trimmed) : NaN;
  const numericValue = Number.isFinite(num) ? num : undefined;

  if (!config.qcLimitsConfigured) {
    return { suggestedStatus: 'Pending Review', numericValue };
  }

  if (numericValue !== undefined && (config.minLimit !== undefined || config.maxLimit !== undefined)) {
    if (config.minLimit !== undefined && numericValue < config.minLimit) {
      return { suggestedStatus: 'Failed', numericValue };
    }
    if (config.maxLimit !== undefined && numericValue > config.maxLimit) {
      return { suggestedStatus: 'Failed', numericValue };
    }
    return { suggestedStatus: 'Passed', numericValue };
  }

  if (config.expectedText) {
    const matched = trimmed.toLowerCase() === config.expectedText.trim().toLowerCase();
    return { suggestedStatus: matched ? 'Passed' : 'Failed', numericValue };
  }

  return { suggestedStatus: 'Pending Review', numericValue };
}

export function buildDiagnosticQcRecord(params: {
  actor: LabActorContext;
  config: DiagnosticQcConfig;
  qcNumber: string;
  branchId: string;
  qcResult: string;
  unit?: string;
  timestamp?: string;
  manualStatus?: QcReviewStatus;
  failureReason?: string;
  correctiveAction?: string;
  blocksTestProcessing?: boolean;
  id?: string;
}): DiagnosticQcRecord {
  const auth = canActorRecordLabQc(params.actor);
  if (!auth.allowed) {
    throw new Error(auth.reason || 'Unauthorized to record QC measurements.');
  }
  const branchId = resolveRecordBranchId(params.branchId);
  if (!canStaffAccessBranch(params.actor, branchId)) {
    throw new Error(
      `Staff member ${params.actor.name} is not authorized to record QC for branch (${branchId}).`
    );
  }
  if (!params.config.branchIds.includes(branchId)) {
    throw new Error(
      `QC configuration "${params.config.controlTestName}" is not enabled for branch (${branchId}).`
    );
  }

  const cleanResult = String(params.qcResult ?? '').trim();
  if (!cleanResult) {
    throw new Error('QC result measurement is required.');
  }

  const evalRes = evaluateQcMeasurement(cleanResult, params.config);
  const reviewStatus: QcReviewStatus = params.manualStatus || evalRes.suggestedStatus;
  const cleanFailure = (params.failureReason || '').trim();
  const cleanCorrective = (params.correctiveAction || '').trim();

  if (
    (reviewStatus === 'Failed' || reviewStatus === 'Corrective Action Required') &&
    (!cleanFailure || !cleanCorrective)
  ) {
    throw new Error(
      'QC failure reason and documented corrective action are mandatory when a QC run fails or requires corrective action.'
    );
  }

  const nowIso = params.timestamp || new Date().toISOString();
  const auditEntry: DiagnosticQcAuditEntry = {
    timestamp: nowIso,
    action: 'QC_RECORDED',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role!,
    newStatus: reviewStatus,
    notes:
      reviewStatus === 'Failed' || reviewStatus === 'Corrective Action Required'
        ? `Failure: ${cleanFailure} | Corrective action: ${cleanCorrective}`
        : `QC recorded (${cleanResult}${params.unit || params.config.unit ? ` ${params.unit || params.config.unit}` : ''})`,
  };

  return {
    id: params.id || `labqc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    qcNumber: params.qcNumber,
    qcConfigId: params.config.id,
    controlTestName: params.config.controlTestName,
    diagnosticTestId: params.config.diagnosticTestId,
    diagnosticTestCode: params.config.diagnosticTestCode,
    diagnosticTestName: params.config.diagnosticTestName,
    branchId,
    qcResult: cleanResult,
    ...(evalRes.numericValue !== undefined ? { numericValue: evalRes.numericValue } : {}),
    ...(params.unit?.trim() || params.config.unit
      ? { unit: (params.unit || params.config.unit)?.trim() }
      : {}),
    timestamp: nowIso,
    recordedByUid: params.actor.uid,
    recordedByName: params.actor.name,
    reviewStatus,
    ...(cleanFailure ? { failureReason: cleanFailure } : {}),
    ...(cleanCorrective ? { correctiveAction: cleanCorrective } : {}),
    blocksTestProcessing:
      params.blocksTestProcessing ??
      (reviewStatus === 'Failed' || reviewStatus === 'Corrective Action Required'),
    qcHistory: [auditEntry],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function reviewDiagnosticQcRecord(params: {
  actor: LabActorContext;
  record: DiagnosticQcRecord;
  newStatus: QcReviewStatus;
  failureReason?: string;
  correctiveAction?: string;
  blocksTestProcessing?: boolean;
  notes?: string;
  nowIso?: string;
}): DiagnosticQcRecord {
  const auth = canActorReviewLabQc(params.actor, params.record);
  if (!auth.allowed) {
    throw new Error(auth.reason || 'Unauthorized to review QC record.');
  }
  const branchId = resolveRecordBranchId(params.record.branchId);
  if (!canStaffAccessBranch(params.actor, branchId)) {
    throw new Error(
      `Reviewer ${params.actor.name} does not have access to branch (${branchId}) QC records.`
    );
  }

  const nextFailure = (params.failureReason ?? params.record.failureReason ?? '').trim();
  const nextCorrective = (params.correctiveAction ?? params.record.correctiveAction ?? '').trim();

  if (
    (params.newStatus === 'Failed' || params.newStatus === 'Corrective Action Required') &&
    (!nextFailure || !nextCorrective)
  ) {
    throw new Error(
      'QC failure reason and corrective action are mandatory for Failed or Corrective Action Required QC status.'
    );
  }
  if (params.newStatus === 'Cleared' && params.record.reviewStatus === 'Failed' && !nextCorrective) {
    throw new Error('Documented corrective action is required before clearing a failed QC run.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nextHold =
    params.blocksTestProcessing !== undefined
      ? params.blocksTestProcessing
      : params.newStatus === 'Failed' || params.newStatus === 'Corrective Action Required';

  const auditEntry: DiagnosticQcAuditEntry = {
    timestamp: nowIso,
    action: 'QC_REVIEWED',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role!,
    previousStatus: params.record.reviewStatus,
    newStatus: params.newStatus,
    notes: params.notes?.trim() || nextCorrective || `QC status updated to ${params.newStatus}`,
  };

  return {
    ...params.record,
    reviewStatus: params.newStatus,
    reviewedByUid: params.actor.uid,
    reviewedByName: params.actor.name,
    reviewedAt: nowIso,
    ...(nextFailure ? { failureReason: nextFailure } : {}),
    ...(nextCorrective ? { correctiveAction: nextCorrective } : {}),
    blocksTestProcessing: nextHold,
    qcHistory: [...(params.record.qcHistory || []), auditEntry],
    updatedAt: nowIso,
  };
}

export function checkActiveQcSafetyForOrder(params: {
  order: DiagnosticOrder;
  qcRecords: DiagnosticQcRecord[];
  performingBranchId?: string;
}): {
  blocked: boolean;
  failingQcRecords: DiagnosticQcRecord[];
  reason?: string;
} {
  const branchId = resolveRecordBranchId(
    params.performingBranchId || params.order.performingBranchId
  );
  const orderTestIds = new Set(params.order.tests.map((t) => t.testId));

  // Evaluate latest QC state per qcConfigId on matching test & branch
  const latestByConfig = new Map<string, DiagnosticQcRecord>();
  const sorted = [...params.qcRecords].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  for (const rec of sorted) {
    if (rec.branchId !== branchId) continue;
    if (!orderTestIds.has(rec.diagnosticTestId)) continue;
    if (!latestByConfig.has(rec.qcConfigId)) {
      latestByConfig.set(rec.qcConfigId, rec);
    }
  }

  const failing = Array.from(latestByConfig.values()).filter(
    (rec) =>
      rec.blocksTestProcessing === true &&
      (rec.reviewStatus === 'Failed' || rec.reviewStatus === 'Corrective Action Required')
  );

  if (failing.length > 0) {
    const names = failing.map((f) => `${f.controlTestName} (${f.qcNumber})`).join(', ');
    return {
      blocked: true,
      failingQcRecords: failing,
      reason: `QC Safety Hold at branch ${branchId}: latest control run(s) failed/on-hold (${names}). Resolve and clear QC corrective action before processing results.`,
    };
  }
  return { blocked: false, failingQcRecords: [] };
}

/**
 * 10. Phase 35: Critical Result Workflow, Doctor Acknowledgement & Supervisor Escalation
 */
export function evaluateConfiguredCriticalRules(
  entries: DiagnosticResultEntry[],
  testsCatalog: DiagnosticTestCatalogItem[]
): {
  triggered: boolean;
  matchedParameters: string[];
  ruleSummary?: string;
} {
  const matched: string[] = [];
  for (const entry of entries) {
    if (entry.numericValue === undefined) continue;
    const test = testsCatalog.find((t) => t.id === entry.testId);
    const param = test?.parameters.find((p) => p.parameterId === entry.parameterId);
    if (!param || param.criticalRuleConfigured !== true) continue;

    if (param.criticalMin !== undefined && entry.numericValue <= param.criticalMin) {
      matched.push(`${entry.parameterName} <= ${param.criticalMin} ${entry.unit || ''}`.trim());
    } else if (param.criticalMax !== undefined && entry.numericValue >= param.criticalMax) {
      matched.push(`${entry.parameterName} >= ${param.criticalMax} ${entry.unit || ''}`.trim());
    }
  }
  return {
    triggered: matched.length > 0,
    matchedParameters: matched,
    ruleSummary: matched.length > 0 ? matched.join('; ') : undefined,
  };
}

export function buildCriticalResultAlert(params: {
  actor: LabActorContext;
  result: DiagnosticResultRecord;
  order: DiagnosticOrder;
  alertNumber: string;
  criticalBasis: CriticalBasis;
  clinicalJustification: string;
  configuredRuleSummary?: string;
  policy?: CriticalEscalationPolicy | null;
  nowIso?: string;
  id?: string;
}): CriticalResultAlert {
  const auth = canActorFlagCriticalResult(params.actor);
  if (!auth.allowed) {
    throw new Error(auth.reason || 'Unauthorized to raise critical result alerts.');
  }
  const branchId = resolveRecordBranchId(params.result.performingBranchId);
  const orderingBranchId = resolveRecordBranchId(params.result.orderingBranchId);
  if (
    !canStaffAccessBranch(params.actor, branchId) &&
    !canStaffAccessBranch(params.actor, orderingBranchId)
  ) {
    throw new Error(
      `Actor ${params.actor.name} lacks branch permission for order ${params.order.orderNumber}.`
    );
  }

  const justification = (params.clinicalJustification || '').trim();
  if (justification.length < 5) {
    throw new Error(
      'Documented professional assessment or configured rule basis (min 5 chars) is required to flag a critical result.'
    );
  }
  if (
    params.criticalBasis === 'Configured Clinical Rule' &&
    !(params.configuredRuleSummary || '').trim()
  ) {
    throw new Error(
      'Configured Clinical Rule basis requires an explicit clinic-configured rule match; critical thresholds cannot be inferred automatically.'
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const escalationDueAt =
    params.policy?.enabled && params.policy.escalationWindowMinutes > 0
      ? new Date(
          new Date(nowIso).getTime() + params.policy.escalationWindowMinutes * 60 * 1000
        ).toISOString()
      : undefined;

  const history: CriticalAlertHistoryEvent[] = [
    {
      timestamp: nowIso,
      event: 'Created',
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      notes: `${params.criticalBasis}: ${justification}`,
    },
    {
      timestamp: nowIso,
      event: 'Notified',
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      notes: `Attending physician ${params.order.doctorName} alerted via clinic notification queue.`,
    },
  ];

  return {
    id: params.id || `crit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    alertNumber: params.alertNumber,
    resultId: params.result.id,
    reportNumber: params.result.reportNumber,
    orderId: params.order.id,
    orderNumber: params.order.orderNumber,
    sampleId: params.result.sampleId,
    patientId: params.result.patientId,
    patientCode: params.result.patientCode,
    patientName: params.result.patientName,
    orderingBranchId,
    performingBranchId: branchId,
    doctorId: params.order.doctorId,
    doctorName: params.order.doctorName,
    criticalBasis: params.criticalBasis,
    ...(params.configuredRuleSummary?.trim()
      ? { configuredRuleSummary: params.configuredRuleSummary.trim() }
      : {}),
    clinicalJustification: justification,
    flaggedByUid: params.actor.uid,
    flaggedByName: params.actor.name,
    flaggedByRole: params.actor.role!,
    flaggedAt: nowIso,
    status: 'Pending Acknowledgement',
    ...(escalationDueAt ? { escalationDueAt } : {}),
    alertHistory: history,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function acknowledgeCriticalResultAlert(params: {
  actor: LabActorContext;
  alert: CriticalResultAlert;
  acknowledgementNotes?: string;
  nowIso?: string;
}): CriticalResultAlert {
  const auth = canActorAcknowledgeCriticalResult(params.actor, params.alert);
  if (!auth.allowed) {
    throw new Error(auth.reason || 'Unauthorized to acknowledge critical result.');
  }
  if (params.alert.status === 'Acknowledged') {
    throw new Error(`Critical alert ${params.alert.alertNumber} has already been acknowledged.`);
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const cleanNotes = (params.acknowledgementNotes || '').trim() || 'Doctor acknowledged critical laboratory notification.';

  const ackEvent: CriticalAlertHistoryEvent = {
    timestamp: nowIso,
    event: 'Acknowledged',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    notes: cleanNotes,
  };

  return {
    ...params.alert,
    status: 'Acknowledged',
    acknowledgedByUid: params.actor.uid,
    acknowledgedByName: params.actor.name,
    acknowledgedAt: nowIso,
    acknowledgementNotes: cleanNotes,
    alertHistory: [...(params.alert.alertHistory || []), ackEvent],
    updatedAt: nowIso,
  };
}

export function evaluateAndEscalateCriticalAlert(params: {
  actor: LabActorContext;
  alert: CriticalResultAlert;
  policy: CriticalEscalationPolicy;
  forceManualEscalation?: boolean;
  escalationReason?: string;
  nowIso?: string;
}): CriticalResultAlert {
  const auth = canActorEscalateCriticalAlert(params.actor);
  if (!auth.allowed) {
    throw new Error(auth.reason || 'Unauthorized to escalate critical alerts.');
  }
  if (params.alert.status !== 'Pending Acknowledgement') {
    throw new Error(
      `Critical alert ${params.alert.alertNumber} cannot be escalated from status "${params.alert.status}".`
    );
  }
  if (!params.policy.enabled || !params.policy.escalationSupervisorUid) {
    throw new Error(
      'Critical result escalation policy is not configured or disabled by clinic leadership.'
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  if (!params.forceManualEscalation) {
    const dueMs = params.alert.escalationDueAt
      ? new Date(params.alert.escalationDueAt).getTime()
      : new Date(params.alert.flaggedAt).getTime() +
        params.policy.escalationWindowMinutes * 60 * 1000;
    if (new Date(nowIso).getTime() < dueMs) {
      throw new Error(
        `Escalation window (${params.policy.escalationWindowMinutes} mins) has not elapsed yet for alert ${params.alert.alertNumber}.`
      );
    }
  }

  const reason =
    (params.escalationReason || '').trim() ||
    `Unacknowledged within configured ${params.policy.escalationWindowMinutes}-minute escalation window; escalated to ${params.policy.escalationSupervisorName}.`;

  const escEvent: CriticalAlertHistoryEvent = {
    timestamp: nowIso,
    event: 'Escalated',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    notes: reason,
  };

  return {
    ...params.alert,
    status: 'Escalated',
    escalatedAt: nowIso,
    escalatedToUid: params.policy.escalationSupervisorUid,
    escalatedToName: params.policy.escalationSupervisorName,
    escalationReason: reason,
    alertHistory: [...(params.alert.alertHistory || []), escEvent],
    updatedAt: nowIso,
  };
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
