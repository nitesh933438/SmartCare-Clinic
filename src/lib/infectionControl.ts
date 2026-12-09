/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  CleaningAreaType,
  CleaningCategory,
  CleaningFrequency,
  CleaningScheduleRecord,
  CleaningTaskRecord,
  CleaningTaskStatus,
  ClinicAssetRecord,
  ClinicBranch,
  EquipmentDisinfectionMethod,
  EquipmentDisinfectionRecord,
  HandHygieneObservationCategory,
  HandHygieneObservationRecord,
  HandHygieneOutcome,
  HandHygieneShift,
  InfectionControlAuditRecord,
  InfectionControlDashboardMetrics,
  InfectionControlIncidentRecord,
  InfectionControlPolicyRecord,
  IpcAuditChecklistCategory,
  IpcAuditChecklistItem,
  IpcAuditHistoryEntry,
  IpcAuditMode,
  IpcAuditStatus,
  IpcCorrectiveActionRecord,
  IpcCorrectiveActionSourceType,
  IpcCorrectiveActionStatus,
  IpcIncidentCategory,
  IpcIncidentSeverity,
  IpcIncidentStatus,
  IpcPolicyCategory,
  IpcPolicyStatus,
  IpcPolicyVersionSnapshot,
  IpcTrainingCategory,
  MaintenanceRequestRecord,
  StaffIpcTrainingRecord,
  StaffMember,
  StaffRole,
} from '../types/clinic';
import { canStaffAccessBranch } from './branchIsolation';
import { createMaintenanceRequest, MaintenanceActorContext } from './maintenanceWorkOrders';

export interface IpcActorContext {
  uid: string;
  name: string;
  role: StaffRole;
  status?: StaffMember['status'] | 'active' | 'pending' | 'suspended' | 'rejected';
  branchId?: string;
  branchIds?: string[];
}

export const IPC_POLICY_CATEGORIES: IpcPolicyCategory[] = [
  'Hand Hygiene',
  'Environmental Cleaning',
  'Equipment Disinfection',
  'Protective Equipment',
  'General Infection Control',
];

export const HAND_HYGIENE_CATEGORIES: HandHygieneObservationCategory[] = [
  'Before Patient Contact',
  'Before Clean / Aseptic Procedure',
  'After Body Fluid Exposure Risk',
  'After Patient Contact',
  'After Touching Surroundings',
  'PPE / Gloving Protocol',
  'Other IPC Observation',
];

export const HAND_HYGIENE_SHIFTS: HandHygieneShift[] = [
  'Morning',
  'Afternoon',
  'Evening',
  'Night',
];

export const CLEANING_AREA_TYPES: CleaningAreaType[] = [
  'Consultation Room',
  'Procedure Area',
  'Waiting Area',
  'Pharmacy Area',
  'Laboratory Area',
  'Shared Equipment',
  'Washroom / Utility',
  'General Facility',
];

export const CLEANING_CATEGORIES: CleaningCategory[] = [
  'Routine Surface Cleaning',
  'Terminal Disinfection',
  'Spill Containment',
  'Pharmacy Counter & Cold-Chain Cleaning',
  'Laboratory Bench Disinfection',
  'High-Touch Point Sanitization',
];

export const CLEANING_FREQUENCIES: CleaningFrequency[] = [
  'Daily',
  'Weekly',
  'Monthly',
  'Custom',
];

export const EQUIPMENT_DISINFECTION_METHODS: EquipmentDisinfectionMethod[] = [
  'Alcohol Wipe / Spray',
  'Chemical Disinfectant Soak',
  'Autoclave Cycle (Internal Log)',
  'UV-C Surface Sanitization',
  'Manufacturer-Recommended Wipe',
  'Other Internal Method',
];

export const IPC_INCIDENT_CATEGORIES: IpcIncidentCategory[] = [
  'Needle-Stick / Sharps Exposure',
  'Splash / Mucous Membrane Exposure',
  'Contaminated Equipment Breach',
  'Spill / Biohazard Exposure',
  'Sterilization / Disinfection Breach',
  'Environmental Hygiene Breach',
  'Other Infection Control Incident',
];

export const IPC_INCIDENT_SEVERITIES: IpcIncidentSeverity[] = [
  'Low',
  'Medium',
  'High',
  'Critical',
];

export const IPC_TRAINING_CATEGORIES: IpcTrainingCategory[] = [
  'Hand Hygiene & Five Moments',
  'PPE Donning & Doffing',
  'Environmental Cleaning & Disinfection',
  'Spill & Exposure Response',
  'Instrument & Equipment Reprocessing',
  'General Infection Prevention',
];

export const IPC_AUDIT_CHECKLIST_CATEGORIES: IpcAuditChecklistCategory[] = [
  'Hand Hygiene',
  'Environmental Cleaning',
  'Equipment Disinfection',
  'Waste Segregation',
  'PPE & Supply Readiness',
];

export const DEFAULT_IPC_NON_CERTIFICATION_DISCLAIMER =
  'Internal operational infection prevention & control tracking only. Policy configuration, internal scores, and checklists do NOT constitute regulatory certification or legal compliance.';

export const DEFAULT_STERILITY_DISCLAIMER =
  'Internal cleaning/disinfection log only. Logging a cycle does NOT automatically certify equipment as sterile or clinically safe without authorized human verification.';

const PRIVATE_DOC_KEY_PREFIXES = ['private/', 'clinic-docs/', 'maintenance-docs/', 'ipc-docs/', 'doc_'];

const UNSAFE_PATIENT_PII_PATTERNS: RegExp[] = [
  /\bPAT-\d{3,}\b/i,
  /\bpat[-_]\d+\b/i,
  /\bSC-\d{4}-\d+\b/i,
  /\bMRN[-:\s]*\d{3,}\b/i,
  /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/,
  /\bdiagnosis\b[:\s]/i,
  /\bprescription\b[:\s]/i,
  /\bpatient\s+name\b[:\s]/i,
];

export function sanitizeIpcId(raw: string): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (cleaned || `ipc_${Date.now()}`).slice(0, 120);
}

export function assertActiveIpcActor(actor?: IpcActorContext | null): void {
  if (!actor || !actor.uid) {
    throw new Error('Authentication required for Infection Prevention & Control operations.');
  }
  if (actor.status && actor.status !== 'active' && actor.status !== 'On Duty') {
    throw new Error('Access denied: only active clinic staff accounts may perform infection control actions.');
  }
}

export function assertStaffCanAccessIpcBranch(
  actor: IpcActorContext,
  branchId: string
): string {
  const cleanBranch = (branchId || '').trim();
  if (!cleanBranch) {
    throw new Error('Branch ID is required for infection control records.');
  }
  if (
    !canStaffAccessBranch(
      {
        role: actor.role,
        branchId: actor.branchId,
        branchIds: actor.branchIds,
      },
      cleanBranch
    )
  ) {
    throw new Error(
      `Branch isolation denied: staff member (${actor.role}) cannot access infection control records for branch "${cleanBranch}".`
    );
  }
  return cleanBranch;
}

export function assertZeroPatientPii(text: string | undefined, fieldLabel: string): void {
  if (!text) return;
  for (const rx of UNSAFE_PATIENT_PII_PATTERNS) {
    if (rx.test(text)) {
      throw new Error(
        `Privacy guard rejected "${fieldLabel}": infection prevention and control observations/dashboards must NOT contain patient identifiers or clinical diagnoses.`
      );
    }
  }
}

export function validateIpcStorageKeys(keys?: string[]): string[] {
  if (!keys || keys.length === 0) return [];
  if (keys.length > 10) {
    throw new Error('Maximum 10 private evidence attachment keys are permitted per record.');
  }
  return keys.map((raw) => {
    const k = (raw || '').trim();
    if (!k) {
      throw new Error('Document storage key cannot be empty.');
    }
    if (/^(https?:|data:|javascript:|blob:)/i.test(k)) {
      throw new Error(
        `Insecure attachment rejected ("${k.slice(0, 32)}..."): public or inline URLs are prohibited. Use private clinic storage keys only.`
      );
    }
    if (k.includes('..') || !PRIVATE_DOC_KEY_PREFIXES.some((prefix) => k.startsWith(prefix))) {
      throw new Error(
        `Invalid private document storage key "${k}". Keys must originate from clinic private storage without path traversal.`
      );
    }
    return k.slice(0, 256);
  });
}

export function assertNonNegativeIntegerPaise(value: number | undefined, label: string): number {
  if (value === undefined) return 0;
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value) || value < 0) {
    throw new Error(`Invalid monetary value for ${label}: must be a non-negative integer in paise.`);
  }
  return value;
}

export function assertValidYyyyMmDd(dateStr: string, label: string): string {
  const clean = (dateStr || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    throw new Error(`Invalid date for ${label}: expected YYYY-MM-DD.`);
  }
  const parsed = new Date(`${clean}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== clean) {
    throw new Error(`Calendar date "${clean}" is invalid for ${label}.`);
  }
  return clean;
}

export function assertValidHhMm(timeStr: string, label: string): string {
  const clean = (timeStr || '').trim();
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(clean)) {
    throw new Error(`Invalid time for ${label}: expected 24-hour HH:mm format.`);
  }
  return clean;
}

export function addDaysToYyyyMmDd(dateStr: string, days: number): string {
  const valid = assertValidYyyyMmDd(dateStr, 'date calculation');
  const d = new Date(`${valid}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isPharmacyScopedIpcTarget(params: {
  areaType?: CleaningAreaType;
  department?: string;
  areaOrLocation?: string;
  assetCategory?: string;
}): boolean {
  if (params.areaType === 'Pharmacy Area') return true;
  const hay = `${params.department || ''} ${params.areaOrLocation || ''} ${params.assetCategory || ''}`.toLowerCase();
  return hay.includes('pharmacy') || hay.includes('dispens') || hay.includes('cold chain') || hay.includes('vaccine fridge');
}

// ============================================================================
// Role Permission Helpers
// ============================================================================

export function canRoleConfigureIpcPolicies(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRolePublishIpcPolicies(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRoleViewUnpublishedPolicies(role?: StaffRole | null): boolean {
  return role === 'Admin' || role === 'Doctor';
}

export function canRoleLogHandHygieneObservation(
  actor?: IpcActorContext | null,
  params?: { department?: string; areaOrLocation?: string }
): boolean {
  if (!actor) return false;
  if (actor.role === 'Admin' || actor.role === 'Doctor') return true;
  if (
    actor.role === 'Pharmacist' &&
    isPharmacyScopedIpcTarget({
      department: params?.department,
      areaOrLocation: params?.areaOrLocation,
    })
  ) {
    return true;
  }
  return false;
}

export function canRoleConfigureCleaningSchedules(
  actor?: IpcActorContext | null,
  areaType?: CleaningAreaType
): boolean {
  if (!actor) return false;
  if (actor.role === 'Admin') return true;
  if (actor.role === 'Pharmacist' && areaType === 'Pharmacy Area') return true;
  return false;
}

export function canRoleVerifyCleaningTask(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRoleLogEquipmentDisinfection(
  actor?: IpcActorContext | null,
  asset?: Pick<ClinicAssetRecord, 'department' | 'name'> | null
): boolean {
  if (!actor) return false;
  if (actor.role === 'Admin' || actor.role === 'Doctor') return true;
  if (
    actor.role === 'Pharmacist' &&
    isPharmacyScopedIpcTarget({ department: asset?.department, areaOrLocation: asset?.name })
  ) {
    return true;
  }
  return false;
}

export function canRoleVerifyEquipmentDisinfection(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRoleReportIpcIncident(
  actor?: IpcActorContext | null,
  category?: IpcIncidentCategory,
  department?: string,
  roomOrArea?: string
): boolean {
  if (!actor) return false;
  if (actor.role === 'Admin' || actor.role === 'Doctor') return true;
  if (actor.role === 'Receptionist') {
    // Receptionist can report facility cleaning issues and non-clinical IPC incidents
    return (
      !category ||
      category === 'Environmental Hygiene Breach' ||
      category === 'Spill / Biohazard Exposure' ||
      category === 'Other Infection Control Incident'
    );
  }
  if (actor.role === 'Pharmacist') {
    return isPharmacyScopedIpcTarget({ department, areaOrLocation: roomOrArea });
  }
  return false;
}

export function canRoleReviewIpcIncident(role?: StaffRole | null): boolean {
  return role === 'Admin' || role === 'Doctor';
}

export function canRoleCloseIpcIncident(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRoleViewRestrictedIncidentDetails(role?: StaffRole | null): boolean {
  return role === 'Admin' || role === 'Doctor';
}

export function canRoleManageIpcAudits(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRoleConductIpcAudit(
  actor?: IpcActorContext | null,
  audit?: Pick<InfectionControlAuditRecord, 'auditorUid'> | null
): boolean {
  if (!actor) return false;
  if (actor.role === 'Admin') return true;
  if (actor.role === 'Doctor' && (!audit || audit.auditorUid === actor.uid)) return true;
  return false;
}

export function canRoleVerifyIpcAudit(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRoleManageIpcCorrectiveActions(role?: StaffRole | null): boolean {
  return role === 'Admin' || role === 'Doctor';
}

export function canRoleVerifyIpcCorrectiveAction(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRoleManageStaffIpcTraining(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRoleAcknowledgeIpcTraining(
  actor?: IpcActorContext | null,
  record?: Pick<StaffIpcTrainingRecord, 'staffUid'> | null
): boolean {
  if (!actor) return false;
  if (actor.role === 'Admin') return true;
  if (actor.role === 'Accountant') return false;
  return Boolean(record && record.staffUid === actor.uid);
}

export function canRoleViewIpcExpenses(role?: StaffRole | null): boolean {
  return role === 'Admin' || role === 'Accountant';
}

// ============================================================================
// Sequential Code Generators
// ============================================================================

function generateSequentialCode(
  prefix: string,
  existingCodes: Array<string | undefined>,
  year?: number
): string {
  const yr = year || new Date().getFullYear();
  const fullPrefix = `${prefix}-${yr}-`;
  let max = 0;
  for (const code of existingCodes) {
    if (code && code.startsWith(fullPrefix)) {
      const n = parseInt(code.slice(fullPrefix.length), 10);
      if (!Number.isNaN(n) && n > max) max = n;
    }
  }
  return `${fullPrefix}${String(max + 1).padStart(4, '0')}`;
}

function buildIpcHistoryEntry(params: {
  stage: string;
  status: string;
  actor: IpcActorContext;
  timestamp: string;
  referenceId?: string;
  note?: string;
}): IpcAuditHistoryEntry {
  return {
    id: sanitizeIpcId(`ich_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
    stage: params.stage,
    status: params.status,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    timestamp: params.timestamp,
    ...(params.referenceId ? { referenceId: params.referenceId } : {}),
    ...(params.note ? { note: params.note.trim().slice(0, 500) } : {}),
  };
}

// ============================================================================
// 1. Infection Prevention Policies
// ============================================================================

export function createIpcPolicy(params: {
  actor: IpcActorContext;
  branchId: string;
  title: string;
  category: IpcPolicyCategory;
  instructions: string;
  effectiveDate: string;
  reviewDate: string;
  disclaimer?: string;
  existingPolicies?: InfectionControlPolicyRecord[];
  nowIso?: string;
}): InfectionControlPolicyRecord {
  assertActiveIpcActor(params.actor);
  if (!canRoleConfigureIpcPolicies(params.actor.role)) {
    throw new Error(`Permission denied: role "${params.actor.role}" cannot create infection prevention policies.`);
  }
  const branchId = assertStaffCanAccessIpcBranch(params.actor, params.branchId);
  const title = (params.title || '').trim();
  const instructions = (params.instructions || '').trim();
  if (title.length < 4) {
    throw new Error('Policy title must be at least 4 characters.');
  }
  if (instructions.length < 10) {
    throw new Error('Policy instructions must be at least 10 characters.');
  }
  assertZeroPatientPii(title, 'Policy Title');
  assertZeroPatientPii(instructions, 'Policy Instructions');

  const effectiveDate = assertValidYyyyMmDd(params.effectiveDate, 'policy effective date');
  const reviewDate = assertValidYyyyMmDd(params.reviewDate, 'policy review date');
  if (reviewDate < effectiveDate) {
    throw new Error('Policy review date cannot be earlier than the effective date.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const policyCode = generateSequentialCode(
    'ICP',
    (params.existingPolicies || []).map((p) => p.policyCode)
  );
  const id = sanitizeIpcId(`icpol_${branchId}_${policyCode}`);

  const initialSnapshot: IpcPolicyVersionSnapshot = {
    versionNumber: 1,
    title: title.slice(0, 160),
    category: params.category,
    instructions: instructions.slice(0, 3000),
    effectiveDate,
    reviewDate,
    status: 'Pending Approval',
    updatedAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
    changeSummary: 'Initial policy configuration created awaiting Admin approval & publication.',
  };

  return {
    id,
    policyCode,
    branchId,
    title: initialSnapshot.title,
    category: params.category,
    instructions: initialSnapshot.instructions,
    effectiveDate,
    reviewDate,
    status: 'Pending Approval',
    active: false,
    versionNumber: 1,
    versionHistory: [initialSnapshot],
    regulatoryNonCertificationNotice: true,
    internalComplianceDisclaimer:
      (params.disclaimer || '').trim().slice(0, 500) || DEFAULT_IPC_NON_CERTIFICATION_DISCLAIMER,
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function updateIpcPolicyVersion(params: {
  actor: IpcActorContext;
  policy: InfectionControlPolicyRecord;
  title?: string;
  category?: IpcPolicyCategory;
  instructions?: string;
  effectiveDate?: string;
  reviewDate?: string;
  changeSummary: string;
  nowIso?: string;
}): InfectionControlPolicyRecord {
  assertActiveIpcActor(params.actor);
  if (!canRoleConfigureIpcPolicies(params.actor.role)) {
    throw new Error(`Permission denied: role "${params.actor.role}" cannot revise infection prevention policies.`);
  }
  assertStaffCanAccessIpcBranch(params.actor, params.policy.branchId);

  const changeSummary = (params.changeSummary || '').trim();
  if (changeSummary.length < 4) {
    throw new Error('A version change summary (minimum 4 characters) is required when updating a policy.');
  }

  const nextTitle = (params.title ?? params.policy.title).trim();
  const nextInstructions = (params.instructions ?? params.policy.instructions).trim();
  if (nextTitle.length < 4 || nextInstructions.length < 10) {
    throw new Error('Updated policy title and instructions cannot be shortened below minimum requirements.');
  }
  assertZeroPatientPii(nextTitle, 'Policy Title');
  assertZeroPatientPii(nextInstructions, 'Policy Instructions');

  const effectiveDate = assertValidYyyyMmDd(
    params.effectiveDate ?? params.policy.effectiveDate,
    'policy effective date'
  );
  const reviewDate = assertValidYyyyMmDd(
    params.reviewDate ?? params.policy.reviewDate,
    'policy review date'
  );
  if (reviewDate < effectiveDate) {
    throw new Error('Policy review date cannot precede the effective date.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nextVersion = params.policy.versionNumber + 1;
  const nextCategory = params.category ?? params.policy.category;

  const snapshot: IpcPolicyVersionSnapshot = {
    versionNumber: nextVersion,
    title: nextTitle.slice(0, 160),
    category: nextCategory,
    instructions: nextInstructions.slice(0, 3000),
    effectiveDate,
    reviewDate,
    status: 'Pending Approval',
    updatedAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
    changeSummary: changeSummary.slice(0, 400),
  };

  return {
    ...params.policy,
    title: snapshot.title,
    category: nextCategory,
    instructions: snapshot.instructions,
    effectiveDate,
    reviewDate,
    status: 'Pending Approval',
    active: false,
    versionNumber: nextVersion,
    versionHistory: [...params.policy.versionHistory, snapshot],
    updatedAt: nowIso,
  };
}

export function approveAndPublishIpcPolicy(params: {
  actor: IpcActorContext;
  policy: InfectionControlPolicyRecord;
  nowIso?: string;
}): InfectionControlPolicyRecord {
  assertActiveIpcActor(params.actor);
  if (!canRolePublishIpcPolicies(params.actor.role)) {
    throw new Error(
      `Permission denied: only authorized Admin users may approve and publish infection prevention policies (attempted by ${params.actor.role}).`
    );
  }
  assertStaffCanAccessIpcBranch(params.actor, params.policy.branchId);
  const nowIso = params.nowIso || new Date().toISOString();

  const updatedHistory = params.policy.versionHistory.map((v, idx) =>
    idx === params.policy.versionHistory.length - 1
      ? { ...v, status: 'Published' as IpcPolicyStatus, updatedAt: nowIso }
      : v
  );

  return {
    ...params.policy,
    status: 'Published',
    active: true,
    approvedByUid: params.actor.uid,
    approvedByName: params.actor.name,
    approvedAt: nowIso,
    publishedAt: nowIso,
    versionHistory: updatedHistory,
    updatedAt: nowIso,
  };
}

export function setIpcPolicyActiveStatus(params: {
  actor: IpcActorContext;
  policy: InfectionControlPolicyRecord;
  active: boolean;
  nowIso?: string;
}): InfectionControlPolicyRecord {
  assertActiveIpcActor(params.actor);
  if (!canRolePublishIpcPolicies(params.actor.role)) {
    throw new Error(`Permission denied: role "${params.actor.role}" cannot activate/deactivate IPC policies.`);
  }
  assertStaffCanAccessIpcBranch(params.actor, params.policy.branchId);
  if (params.active && !params.policy.approvedAt) {
    throw new Error('Policy must be approved and published by an Admin before activation.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...params.policy,
    active: params.active,
    status: params.active ? 'Published' : 'Inactive',
    updatedAt: nowIso,
  };
}

// ============================================================================
// 2. Hand Hygiene Monitoring
// ============================================================================

export function recordHandHygieneObservation(params: {
  actor: IpcActorContext;
  branchId: string;
  department: string;
  areaOrLocation: string;
  observationDate: string;
  observationTime: string;
  shift: HandHygieneShift;
  observationCategory: HandHygieneObservationCategory;
  outcome: HandHygieneOutcome;
  responsibleStaff?: Pick<StaffMember, 'id' | 'uid' | 'name' | 'role'> | null;
  observationNotes?: string;
  correctiveGuidance?: string;
  existingObservations?: HandHygieneObservationRecord[];
  idempotencyKey?: string;
  nowIso?: string;
}): HandHygieneObservationRecord {
  assertActiveIpcActor(params.actor);
  const branchId = assertStaffCanAccessIpcBranch(params.actor, params.branchId);
  if (
    !canRoleLogHandHygieneObservation(params.actor, {
      department: params.department,
      areaOrLocation: params.areaOrLocation,
    })
  ) {
    throw new Error(
      `Permission denied: role "${params.actor.role}" is not authorized to log hand hygiene observations for "${params.department}".`
    );
  }

  if (params.idempotencyKey && params.existingObservations) {
    const dup = params.existingObservations.find(
      (o) => o.idempotencyKey === params.idempotencyKey
    );
    if (dup) return dup;
  }

  const department = (params.department || '').trim();
  const areaOrLocation = (params.areaOrLocation || '').trim();
  if (department.length < 2 || areaOrLocation.length < 2) {
    throw new Error('Department and area/location are required for hand hygiene observations.');
  }

  assertZeroPatientPii(department, 'Department');
  assertZeroPatientPii(areaOrLocation, 'Area / Location');
  assertZeroPatientPii(params.observationNotes, 'Observation Notes');
  assertZeroPatientPii(params.correctiveGuidance, 'Corrective Guidance');

  const observationDate = assertValidYyyyMmDd(params.observationDate, 'observation date');
  const observationTime = assertValidHhMm(params.observationTime, 'observation time');
  const nowIso = params.nowIso || new Date().toISOString();

  const observationCode = generateSequentialCode(
    'HHOBS',
    (params.existingObservations || []).map((o) => o.observationCode)
  );
  const id = params.idempotencyKey
    ? sanitizeIpcId(`hhobs_${params.idempotencyKey}`)
    : sanitizeIpcId(`hhobs_${branchId}_${observationCode}`);

  const cleanGuidance = (params.correctiveGuidance || '').trim();

  return {
    id,
    observationCode,
    branchId,
    department: department.slice(0, 80),
    areaOrLocation: areaOrLocation.slice(0, 120),
    observationDate,
    observationTime,
    shift: params.shift,
    observationCategory: params.observationCategory,
    ...(params.responsibleStaff
      ? {
          responsibleStaffUid: params.responsibleStaff.uid || params.responsibleStaff.id,
          responsibleStaffName: params.responsibleStaff.name,
          responsibleStaffRole: params.responsibleStaff.role,
        }
      : {}),
    outcome: params.outcome,
    ...(params.observationNotes?.trim()
      ? { observationNotes: params.observationNotes.trim().slice(0, 600) }
      : {}),
    ...(cleanGuidance
      ? {
          correctiveGuidance: cleanGuidance.slice(0, 600),
          guidanceRecordedByUid: params.actor.uid,
          guidanceRecordedByName: params.actor.name,
          guidanceRecordedAt: nowIso,
        }
      : {}),
    observedByUid: params.actor.uid,
    observedByName: params.actor.name,
    observedByRole: params.actor.role,
    zeroPatientPiiNotice: true,
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey.trim().slice(0, 128) } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function addHandHygieneCorrectiveGuidance(params: {
  actor: IpcActorContext;
  observation: HandHygieneObservationRecord;
  correctiveGuidance: string;
  nowIso?: string;
}): HandHygieneObservationRecord {
  assertActiveIpcActor(params.actor);
  assertStaffCanAccessIpcBranch(params.actor, params.observation.branchId);
  if (params.actor.role !== 'Admin' && params.actor.role !== 'Doctor') {
    throw new Error(
      `Permission denied: role "${params.actor.role}" cannot record supervisory hand hygiene corrective guidance.`
    );
  }
  const cleanGuidance = (params.correctiveGuidance || '').trim();
  if (cleanGuidance.length < 4) {
    throw new Error('Corrective guidance must be at least 4 characters.');
  }
  assertZeroPatientPii(cleanGuidance, 'Corrective Guidance');
  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...params.observation,
    correctiveGuidance: cleanGuidance.slice(0, 600),
    guidanceRecordedByUid: params.actor.uid,
    guidanceRecordedByName: params.actor.name,
    guidanceRecordedAt: nowIso,
    updatedAt: nowIso,
  };
}

// ============================================================================
// 3. Cleaning & Disinfection Schedules & Tasks
// ============================================================================

export function createCleaningSchedule(params: {
  actor: IpcActorContext;
  branchId: string;
  department: string;
  areaType: CleaningAreaType;
  areaOrEquipmentName: string;
  cleaningCategory: CleaningCategory;
  frequency: CleaningFrequency;
  customIntervalDays?: number;
  assignedStaff: Pick<StaffMember, 'id' | 'uid' | 'name' | 'role' | 'status' | 'branchId' | 'branchIds'>;
  nextDueDate: string;
  instructions: string;
  existingSchedules?: CleaningScheduleRecord[];
  nowIso?: string;
}): CleaningScheduleRecord {
  assertActiveIpcActor(params.actor);
  const branchId = assertStaffCanAccessIpcBranch(params.actor, params.branchId);
  if (!canRoleConfigureCleaningSchedules(params.actor, params.areaType)) {
    throw new Error(
      `Permission denied: role "${params.actor.role}" cannot configure cleaning schedules for "${params.areaType}".`
    );
  }

  const assignedUid = params.assignedStaff.uid || params.assignedStaff.id;
  if (!assignedUid) {
    throw new Error('Assigned staff member is required for cleaning schedules.');
  }
  if (
    params.assignedStaff.status &&
    String(params.assignedStaff.status) !== 'active' &&
    params.assignedStaff.status !== 'On Duty'
  ) {
    throw new Error(`Assigned staff member "${params.assignedStaff.name}" is inactive.`);
  }
  if (
    !canStaffAccessBranch(
      {
        role: params.assignedStaff.role,
        branchId: params.assignedStaff.branchId,
        branchIds: params.assignedStaff.branchIds,
      },
      branchId
    )
  ) {
    throw new Error(
      `Assigned staff "${params.assignedStaff.name}" is not authorized for branch "${branchId}".`
    );
  }
  if (params.assignedStaff.role === 'Accountant') {
    throw new Error('Accountant role cannot be assigned clinical/facility cleaning execution tasks.');
  }

  if (params.frequency === 'Custom') {
    if (
      typeof params.customIntervalDays !== 'number' ||
      !Number.isInteger(params.customIntervalDays) ||
      params.customIntervalDays < 1 ||
      params.customIntervalDays > 365
    ) {
      throw new Error('Custom cleaning frequency requires a positive integer interval (1 to 365 days).');
    }
  }

  const department = (params.department || '').trim();
  const areaOrEquipmentName = (params.areaOrEquipmentName || '').trim();
  const instructions = (params.instructions || '').trim();
  if (department.length < 2 || areaOrEquipmentName.length < 2 || instructions.length < 5) {
    throw new Error('Department, area/equipment name, and cleaning instructions are required.');
  }
  assertZeroPatientPii(areaOrEquipmentName, 'Area / Equipment Name');
  assertZeroPatientPii(instructions, 'Cleaning Instructions');

  const nextDueDate = assertValidYyyyMmDd(params.nextDueDate, 'next due date');
  const nowIso = params.nowIso || new Date().toISOString();
  const scheduleCode = generateSequentialCode(
    'CLSCH',
    (params.existingSchedules || []).map((s) => s.scheduleCode)
  );
  const id = sanitizeIpcId(`clsch_${branchId}_${scheduleCode}`);

  return {
    id,
    scheduleCode,
    branchId,
    department: department.slice(0, 80),
    areaType: params.areaType,
    areaOrEquipmentName: areaOrEquipmentName.slice(0, 140),
    cleaningCategory: params.cleaningCategory,
    frequency: params.frequency,
    ...(params.frequency === 'Custom' ? { customIntervalDays: params.customIntervalDays } : {}),
    assignedStaffUid: assignedUid,
    assignedStaffName: params.assignedStaff.name,
    assignedStaffRole: params.assignedStaff.role,
    nextDueDate,
    instructions: instructions.slice(0, 800),
    active: true,
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function computeNextCleaningDueDate(
  currentDueDate: string,
  frequency: CleaningFrequency,
  customIntervalDays?: number
): string {
  switch (frequency) {
    case 'Daily':
      return addDaysToYyyyMmDd(currentDueDate, 1);
    case 'Weekly':
      return addDaysToYyyyMmDd(currentDueDate, 7);
    case 'Monthly':
      return addDaysToYyyyMmDd(currentDueDate, 30);
    case 'Custom':
      return addDaysToYyyyMmDd(currentDueDate, Math.max(1, customIntervalDays || 1));
  }
}

export function generateCleaningTaskFromSchedule(params: {
  actor: IpcActorContext;
  schedule: CleaningScheduleRecord;
  dueDate?: string;
  existingTasks?: CleaningTaskRecord[];
  idempotencyKey?: string;
  nowIso?: string;
}): CleaningTaskRecord {
  assertActiveIpcActor(params.actor);
  assertStaffCanAccessIpcBranch(params.actor, params.schedule.branchId);
  if (!params.schedule.active) {
    throw new Error(`Cleaning schedule ${params.schedule.scheduleCode} is inactive.`);
  }

  const canGenerate =
    params.actor.role === 'Admin' ||
    params.actor.role === 'Doctor' ||
    (params.actor.role === 'Pharmacist' && params.schedule.areaType === 'Pharmacy Area');
  if (!canGenerate) {
    throw new Error(
      `Permission denied: role "${params.actor.role}" cannot generate cleaning tasks for ${params.schedule.areaType}.`
    );
  }

  if (params.idempotencyKey && params.existingTasks) {
    const dup = params.existingTasks.find((t) => t.idempotencyKey === params.idempotencyKey);
    if (dup) return dup;
  }

  const dueDate = assertValidYyyyMmDd(
    params.dueDate || params.schedule.nextDueDate,
    'cleaning task due date'
  );

  // Prevent duplicate active task for same schedule + dueDate
  const duplicateTask = (params.existingTasks || []).find(
    (t) =>
      t.scheduleId === params.schedule.id &&
      t.dueDate === dueDate &&
      (t.status === 'Due' || t.status === 'Completed')
  );
  if (duplicateTask) {
    throw new Error(
      `Cleaning task ${duplicateTask.taskCode} already exists for schedule ${params.schedule.scheduleCode} on ${dueDate}.`
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const taskCode = generateSequentialCode(
    'CLTSK',
    (params.existingTasks || []).map((t) => t.taskCode)
  );
  const id = params.idempotencyKey
    ? sanitizeIpcId(`cltsk_${params.idempotencyKey}`)
    : sanitizeIpcId(`cltsk_${params.schedule.branchId}_${taskCode}`);

  return {
    id,
    taskCode,
    scheduleId: params.schedule.id,
    scheduleCode: params.schedule.scheduleCode,
    branchId: params.schedule.branchId,
    department: params.schedule.department,
    areaType: params.schedule.areaType,
    areaOrEquipmentName: params.schedule.areaOrEquipmentName,
    cleaningCategory: params.schedule.cleaningCategory,
    dueDate,
    status: 'Due',
    assignedStaffUid: params.schedule.assignedStaffUid,
    assignedStaffName: params.schedule.assignedStaffName,
    assignedStaffRole: params.schedule.assignedStaffRole,
    verified: false,
    immutableVerifiedSnapshot: false,
    history: [
      buildIpcHistoryEntry({
        stage: 'Cleaning Task Generated',
        status: 'Due',
        actor: params.actor,
        timestamp: nowIso,
        referenceId: params.schedule.scheduleCode,
        note: `Scheduled ${params.schedule.cleaningCategory} for ${params.schedule.areaOrEquipmentName}.`,
      }),
    ],
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey.trim().slice(0, 128) } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function completeCleaningTask(params: {
  actor: IpcActorContext;
  task: CleaningTaskRecord;
  completionNotes?: string;
  completionDate?: string; // YYYY-MM-DD, defaults to today UTC
  nowIso?: string;
}): CleaningTaskRecord {
  assertActiveIpcActor(params.actor);
  assertStaffCanAccessIpcBranch(params.actor, params.task.branchId);
  if (params.task.verified || params.task.immutableVerifiedSnapshot) {
    throw new Error(`Cleaning task ${params.task.taskCode} is verified and immutable.`);
  }
  if (params.task.status === 'Completed') {
    throw new Error(`Cleaning task ${params.task.taskCode} is already completed.`);
  }
  if (params.actor.role === 'Accountant') {
    throw new Error('Permission denied: Accountant role cannot complete operational cleaning tasks.');
  }

  const isAssigned = params.task.assignedStaffUid === params.actor.uid;
  const isPharmacyAreaPharmacist =
    params.actor.role === 'Pharmacist' && params.task.areaType === 'Pharmacy Area';
  if (
    params.actor.role !== 'Admin' &&
    params.actor.role !== 'Doctor' &&
    !isAssigned &&
    !isPharmacyAreaPharmacist
  ) {
    throw new Error(
      `Permission denied: only assigned staff, Admin, Doctor, or area-authorized Pharmacist may complete task ${params.task.taskCode}.`
    );
  }

  assertZeroPatientPii(params.completionNotes, 'Completion Notes');
  const nowIso = params.nowIso || new Date().toISOString();
  const completionDate = params.completionDate
    ? assertValidYyyyMmDd(params.completionDate, 'completion date')
    : nowIso.slice(0, 10);

  const isDelayed = completionDate > params.task.dueDate;
  const nextStatus: CleaningTaskStatus = isDelayed ? 'Delayed' : 'Completed';

  return {
    ...params.task,
    status: nextStatus,
    completedByUid: params.actor.uid,
    completedByName: params.actor.name,
    completedAt: nowIso,
    ...(params.completionNotes?.trim()
      ? { completionNotes: params.completionNotes.trim().slice(0, 600) }
      : {}),
    history: [
      ...params.task.history,
      buildIpcHistoryEntry({
        stage: isDelayed ? 'Completed Late (Delayed)' : 'Cleaning Task Completed',
        status: nextStatus,
        actor: params.actor,
        timestamp: nowIso,
        note: params.completionNotes?.trim() || `Completed on ${completionDate}.`,
      }),
    ],
    updatedAt: nowIso,
  };
}

export function flagCleaningTaskMissedOrIncomplete(params: {
  actor: IpcActorContext;
  task: CleaningTaskRecord;
  status: 'Missed' | 'Incomplete' | 'Delayed';
  reason: string;
  nowIso?: string;
}): CleaningTaskRecord {
  assertActiveIpcActor(params.actor);
  assertStaffCanAccessIpcBranch(params.actor, params.task.branchId);
  if (params.task.verified || params.task.immutableVerifiedSnapshot) {
    throw new Error(`Cleaning task ${params.task.taskCode} is already verified and immutable.`);
  }
  if (
    params.actor.role !== 'Admin' &&
    params.actor.role !== 'Doctor' &&
    params.task.assignedStaffUid !== params.actor.uid &&
    !(params.actor.role === 'Pharmacist' && params.task.areaType === 'Pharmacy Area')
  ) {
    throw new Error(`Permission denied: cannot flag status on cleaning task ${params.task.taskCode}.`);
  }

  const reason = (params.reason || '').trim();
  if (reason.length < 5) {
    throw new Error('A reason (minimum 5 characters) is required when marking a cleaning task Missed, Incomplete, or Delayed.');
  }
  assertZeroPatientPii(reason, 'Delay / Miss Reason');
  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...params.task,
    status: params.status,
    delayOrMissReason: reason.slice(0, 500),
    history: [
      ...params.task.history,
      buildIpcHistoryEntry({
        stage: `Task Flagged ${params.status}`,
        status: params.status,
        actor: params.actor,
        timestamp: nowIso,
        note: reason,
      }),
    ],
    updatedAt: nowIso,
  };
}

export function verifyCleaningTask(params: {
  actor: IpcActorContext;
  task: CleaningTaskRecord;
  verificationNotes?: string;
  nowIso?: string;
}): CleaningTaskRecord {
  assertActiveIpcActor(params.actor);
  if (!canRoleVerifyCleaningTask(params.actor.role)) {
    throw new Error(
      `Permission denied: only authorized Admin users may verify cleaning tasks (attempted by ${params.actor.role}).`
    );
  }
  assertStaffCanAccessIpcBranch(params.actor, params.task.branchId);
  if (params.task.verified || params.task.immutableVerifiedSnapshot) {
    throw new Error(`Cleaning task ${params.task.taskCode} is already verified.`);
  }
  if (params.task.status !== 'Completed' && params.task.status !== 'Delayed') {
    throw new Error(
      `Cannot verify cleaning task ${params.task.taskCode}: current status is "${params.task.status}". Only Completed or Delayed-completed tasks can be verified.`
    );
  }

  assertZeroPatientPii(params.verificationNotes, 'Verification Notes');
  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...params.task,
    verified: true,
    verifiedByUid: params.actor.uid,
    verifiedByName: params.actor.name,
    verifiedByRole: params.actor.role,
    verifiedAt: nowIso,
    ...(params.verificationNotes?.trim()
      ? { verificationNotes: params.verificationNotes.trim().slice(0, 500) }
      : {}),
    immutableVerifiedSnapshot: true,
    history: [
      ...params.task.history,
      buildIpcHistoryEntry({
        stage: 'Cleaning Verified & Locked',
        status: params.task.status,
        actor: params.actor,
        timestamp: nowIso,
        note: params.verificationNotes?.trim() || 'Supervisor verified cleaning execution.',
      }),
    ],
    updatedAt: nowIso,
  };
}

export function isCleaningTaskOverdue(
  task: Pick<CleaningTaskRecord, 'dueDate' | 'status'>,
  referenceDate: string = new Date().toISOString().slice(0, 10)
): boolean {
  if (task.status === 'Missed' || task.status === 'Incomplete') return true;
  if (task.status === 'Due' && task.dueDate < referenceDate) return true;
  return false;
}

// ============================================================================
// 4. Equipment Disinfection Tracking (Phase 59 + Phase 60 Integration)
// ============================================================================

export function recordEquipmentDisinfection(params: {
  actor: IpcActorContext;
  asset: ClinicAssetRecord;
  disinfectionMethod: EquipmentDisinfectionMethod;
  activityDate: string;
  activityTime: string;
  conditionObserved: 'Normal' | 'Defect / Contamination Concern';
  defectNotes?: string;
  disinfectionSupplyCostPaise?: number;
  existingDisinfections?: EquipmentDisinfectionRecord[];
  existingMaintenanceRequests?: MaintenanceRequestRecord[];
  idempotencyKey?: string;
  nowIso?: string;
}): {
  disinfectionRecord: EquipmentDisinfectionRecord;
  maintenanceRequest?: MaintenanceRequestRecord;
} {
  assertActiveIpcActor(params.actor);
  assertStaffCanAccessIpcBranch(params.actor, params.asset.branchId);
  if (!canRoleLogEquipmentDisinfection(params.actor, params.asset)) {
    throw new Error(
      `Permission denied: role "${params.actor.role}" is not authorized to log disinfection for equipment "${params.asset.name}".`
    );
  }
  if (params.asset.operationalStatus === 'Retired' || params.asset.operationalStatus === 'Disposed') {
    throw new Error(
      `Cannot log operational disinfection on ${params.asset.operationalStatus} asset ${params.asset.assetCode}.`
    );
  }

  if (params.idempotencyKey && params.existingDisinfections) {
    const dup = params.existingDisinfections.find(
      (d) => d.idempotencyKey === params.idempotencyKey
    );
    if (dup) {
      const linkedMr = dup.linkedMaintenanceRequestId
        ? (params.existingMaintenanceRequests || []).find(
            (r) => r.id === dup.linkedMaintenanceRequestId
          )
        : undefined;
      return { disinfectionRecord: dup, ...(linkedMr ? { maintenanceRequest: linkedMr } : {}) };
    }
  }

  const activityDate = assertValidYyyyMmDd(params.activityDate, 'disinfection date');
  const activityTime = assertValidHhMm(params.activityTime, 'disinfection time');
  const costPaise = assertNonNegativeIntegerPaise(
    params.disinfectionSupplyCostPaise,
    'disinfection supply cost'
  );

  const cleanDefectNotes = (params.defectNotes || '').trim();
  if (params.conditionObserved === 'Defect / Contamination Concern' && cleanDefectNotes.length < 5) {
    throw new Error(
      'Defect / contamination concern description (minimum 5 characters) is required when reporting an equipment defect.'
    );
  }
  assertZeroPatientPii(cleanDefectNotes, 'Equipment Defect Notes');

  const nowIso = params.nowIso || new Date().toISOString();
  const disinfectionCode = generateSequentialCode(
    'EQDIS',
    (params.existingDisinfections || []).map((d) => d.disinfectionCode)
  );
  const id = params.idempotencyKey
    ? sanitizeIpcId(`eqdis_${params.idempotencyKey}`)
    : sanitizeIpcId(`eqdis_${params.asset.branchId}_${disinfectionCode}`);

  let maintenanceRequest: MaintenanceRequestRecord | undefined;
  if (params.conditionObserved === 'Defect / Contamination Concern') {
    const maintActor: MaintenanceActorContext = {
      uid: params.actor.uid,
      name: params.actor.name,
      role: params.actor.role,
      status: params.actor.status,
      branchId: params.actor.branchId,
      branchIds: params.actor.branchIds,
    };
    // Reuse existing open request if already open for this asset
    const openExisting = (params.existingMaintenanceRequests || []).find(
      (r) =>
        r.branchId === params.asset.branchId &&
        r.assetId === params.asset.id &&
        ['Submitted', 'Under Review', 'Approved', 'Assigned', 'In Progress', 'On Hold'].includes(
          r.status
        )
    );
    maintenanceRequest =
      openExisting ||
      createMaintenanceRequest({
        actor: maintActor,
        category: 'Medical Equipment',
        description: `[IPC Disinfection Defect ${disinfectionCode}] ${cleanDefectNotes}`,
        priority: 'High',
        branchId: params.asset.branchId,
        department: params.asset.department,
        location: `${params.asset.department} (${params.asset.assetCode})`,
        asset: params.asset,
        existingRequests: params.existingMaintenanceRequests,
        idempotencyKey: params.idempotencyKey ? `mr_${params.idempotencyKey}` : undefined,
        nowIso,
      });
  }

  const disinfectionRecord: EquipmentDisinfectionRecord = {
    id,
    disinfectionCode,
    branchId: params.asset.branchId,
    department: params.asset.department,
    assetId: params.asset.id,
    assetCode: params.asset.assetCode,
    assetName: params.asset.name,
    assetCategory: params.asset.category,
    disinfectionMethod: params.disinfectionMethod,
    activityDate,
    activityTime,
    performedByUid: params.actor.uid,
    performedByName: params.actor.name,
    performedByRole: params.actor.role,
    conditionObserved: params.conditionObserved,
    ...(cleanDefectNotes ? { defectNotes: cleanDefectNotes.slice(0, 600) } : {}),
    ...(maintenanceRequest
      ? {
          linkedMaintenanceRequestId: maintenanceRequest.id,
          linkedMaintenanceRequestCode: maintenanceRequest.requestCode,
        }
      : {}),
    verified: false,
    automaticallyCertifiedSafe: false,
    sterilityClaimDisclaimer: DEFAULT_STERILITY_DISCLAIMER,
    ...(costPaise > 0 ? { disinfectionSupplyCostPaise: costPaise } : {}),
    history: [
      buildIpcHistoryEntry({
        stage:
          params.conditionObserved === 'Defect / Contamination Concern'
            ? 'Disinfection Logged + Defect Maintenance Triggered'
            : 'Equipment Disinfection Logged',
        status: params.conditionObserved,
        actor: params.actor,
        timestamp: nowIso,
        referenceId: maintenanceRequest?.requestCode || params.asset.assetCode,
        note:
          cleanDefectNotes ||
          `Logged ${params.disinfectionMethod}; requires authorized verification (does not auto-certify sterility).`,
      }),
    ],
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey.trim().slice(0, 128) } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return { disinfectionRecord, maintenanceRequest };
}

export function verifyEquipmentDisinfection(params: {
  actor: IpcActorContext;
  record: EquipmentDisinfectionRecord;
  verificationNotes?: string;
  nowIso?: string;
}): EquipmentDisinfectionRecord {
  assertActiveIpcActor(params.actor);
  if (!canRoleVerifyEquipmentDisinfection(params.actor.role)) {
    throw new Error(
      `Permission denied: only authorized Admin users may verify equipment disinfection logs (attempted by ${params.actor.role}).`
    );
  }
  assertStaffCanAccessIpcBranch(params.actor, params.record.branchId);
  if (params.record.verified) {
    throw new Error(`Equipment disinfection record ${params.record.disinfectionCode} is already verified.`);
  }
  if (params.record.conditionObserved === 'Defect / Contamination Concern') {
    throw new Error(
      `Cannot verify equipment disinfection ${params.record.disinfectionCode}: a defect/contamination concern (${params.record.linkedMaintenanceRequestCode || 'maintenance pending'}) was reported.`
    );
  }

  assertZeroPatientPii(params.verificationNotes, 'Verification Notes');
  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...params.record,
    verified: true,
    verifiedByUid: params.actor.uid,
    verifiedByName: params.actor.name,
    verifiedAt: nowIso,
    ...(params.verificationNotes?.trim()
      ? { verificationNotes: params.verificationNotes.trim().slice(0, 500) }
      : {}),
    automaticallyCertifiedSafe: false, // Never auto-certifies clinical sterility
    history: [
      ...params.record.history,
      buildIpcHistoryEntry({
        stage: 'Disinfection Log Verified',
        status: 'Verified',
        actor: params.actor,
        timestamp: nowIso,
        note: params.verificationNotes?.trim() || 'Supervisor verified disinfection log.',
      }),
    ],
    updatedAt: nowIso,
  };
}

// ============================================================================
// 5. Infection Control Incidents
// ============================================================================

const VALID_IPC_INCIDENT_TRANSITIONS: Record<IpcIncidentStatus, IpcIncidentStatus[]> = {
  Reported: ['Under Review', 'Action Required', 'Resolved'],
  'Under Review': ['Action Required', 'Resolved'],
  'Action Required': ['Under Review', 'Resolved'],
  Resolved: ['Action Required', 'Closed'],
  Closed: [],
};

export function reportIpcIncident(params: {
  actor: IpcActorContext;
  branchId: string;
  department: string;
  roomOrArea: string;
  category: IpcIncidentCategory;
  severity: IpcIncidentSeverity;
  incidentDate: string;
  incidentTime: string;
  title: string;
  description: string;
  immediateAction: string;
  restrictedSensitiveSummary?: string;
  linkedEquipmentAssetId?: string;
  ipcExpensePaise?: number;
  existingIncidents?: InfectionControlIncidentRecord[];
  idempotencyKey?: string;
  nowIso?: string;
}): InfectionControlIncidentRecord {
  assertActiveIpcActor(params.actor);
  const branchId = assertStaffCanAccessIpcBranch(params.actor, params.branchId);
  if (!canRoleReportIpcIncident(params.actor, params.category, params.department, params.roomOrArea)) {
    throw new Error(
      `Permission denied: role "${params.actor.role}" is not authorized to report "${params.category}" in "${params.department}".`
    );
  }

  if (params.idempotencyKey && params.existingIncidents) {
    const dup = params.existingIncidents.find((i) => i.idempotencyKey === params.idempotencyKey);
    if (dup) return dup;
  }

  const department = (params.department || '').trim();
  const roomOrArea = (params.roomOrArea || '').trim();
  const title = (params.title || '').trim();
  const description = (params.description || '').trim();
  const immediateAction = (params.immediateAction || '').trim();
  if (department.length < 2 || roomOrArea.length < 2) {
    throw new Error('Department and room/area are required for IPC incidents.');
  }
  if (title.length < 4 || description.length < 5 || immediateAction.length < 4) {
    throw new Error('Title, description, and immediate action are required for IPC incidents.');
  }

  // Enforce zero patient PII on general fields
  assertZeroPatientPii(title, 'Incident Title');
  assertZeroPatientPii(description, 'Incident Description');
  assertZeroPatientPii(immediateAction, 'Immediate Action');

  const restrictedSummary = (params.restrictedSensitiveSummary || '').trim();
  if (restrictedSummary && !canRoleViewRestrictedIncidentDetails(params.actor.role)) {
    throw new Error(
      `Permission denied: role "${params.actor.role}" cannot attach restricted sensitive clinical incident notes.`
    );
  }

  const incidentDate = assertValidYyyyMmDd(params.incidentDate, 'incident date');
  const incidentTime = assertValidHhMm(params.incidentTime, 'incident time');
  const expensePaise = assertNonNegativeIntegerPaise(params.ipcExpensePaise, 'IPC incident expense');

  const nowIso = params.nowIso || new Date().toISOString();
  const incidentCode = generateSequentialCode(
    'ICINC',
    (params.existingIncidents || []).map((i) => i.incidentCode)
  );
  const id = params.idempotencyKey
    ? sanitizeIpcId(`icinc_${params.idempotencyKey}`)
    : sanitizeIpcId(`icinc_${branchId}_${incidentCode}`);

  return {
    id,
    incidentCode,
    branchId,
    department: department.slice(0, 80),
    roomOrArea: roomOrArea.slice(0, 120),
    category: params.category,
    severity: params.severity,
    incidentDate,
    incidentTime,
    occurredAtIso: `${incidentDate}T${incidentTime}:00`,
    title: title.slice(0, 160),
    description: description.slice(0, 1200),
    immediateAction: immediateAction.slice(0, 600),
    ...(restrictedSummary ? { restrictedSensitiveSummary: restrictedSummary.slice(0, 1000) } : {}),
    reportedByUid: params.actor.uid,
    reportedByName: params.actor.name,
    reportedByRole: params.actor.role,
    reportedAt: nowIso,
    status: 'Reported',
    ...(params.linkedEquipmentAssetId
      ? { linkedEquipmentAssetId: params.linkedEquipmentAssetId }
      : {}),
    linkedCorrectiveActionIds: [],
    ...(expensePaise > 0 ? { ipcExpensePaise: expensePaise } : {}),
    noAiDiagnosisNotice: true,
    zeroPatientPiiNotice: true,
    history: [
      buildIpcHistoryEntry({
        stage: 'IPC Incident Reported',
        status: 'Reported',
        actor: params.actor,
        timestamp: nowIso,
        referenceId: incidentCode,
        note: immediateAction,
      }),
    ],
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey.trim().slice(0, 128) } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function transitionIpcIncidentStatus(params: {
  actor: IpcActorContext;
  incident: InfectionControlIncidentRecord;
  newStatus: IpcIncidentStatus;
  reviewer?: Pick<StaffMember, 'id' | 'uid' | 'name' | 'role'> | null;
  followUpNotes?: string;
  resolutionNotes?: string;
  ipcExpensePaise?: number;
  nowIso?: string;
}): InfectionControlIncidentRecord {
  assertActiveIpcActor(params.actor);
  assertStaffCanAccessIpcBranch(params.actor, params.incident.branchId);
  if (params.incident.status === 'Closed') {
    throw new Error(`IPC incident ${params.incident.incidentCode} is already closed and immutable.`);
  }

  const allowed = VALID_IPC_INCIDENT_TRANSITIONS[params.incident.status] || [];
  if (!allowed.includes(params.newStatus)) {
    throw new Error(
      `Invalid IPC incident transition from "${params.incident.status}" to "${params.newStatus}".`
    );
  }

  if (params.newStatus === 'Closed') {
    if (!canRoleCloseIpcIncident(params.actor.role)) {
      throw new Error(
        `Permission denied: only authorized Admin users may close IPC incidents (attempted by ${params.actor.role}).`
      );
    }
  } else if (!canRoleReviewIpcIncident(params.actor.role)) {
    throw new Error(
      `Permission denied: role "${params.actor.role}" cannot transition IPC incident status.`
    );
  }

  assertZeroPatientPii(params.followUpNotes, 'Follow-up Notes');
  assertZeroPatientPii(params.resolutionNotes, 'Resolution Notes');

  if (params.newStatus === 'Resolved' && !(params.resolutionNotes || '').trim()) {
    throw new Error('Resolution notes are required when marking an IPC incident as Resolved.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const expensePaise =
    params.ipcExpensePaise !== undefined
      ? assertNonNegativeIntegerPaise(params.ipcExpensePaise, 'IPC incident expense')
      : params.incident.ipcExpensePaise;

  return {
    ...params.incident,
    status: params.newStatus,
    ...(params.reviewer
      ? {
          assignedReviewerUid: params.reviewer.uid || params.reviewer.id,
          assignedReviewerName: params.reviewer.name,
          assignedReviewerRole: params.reviewer.role,
        }
      : {}),
    ...(params.followUpNotes?.trim()
      ? { followUpNotes: params.followUpNotes.trim().slice(0, 800) }
      : {}),
    ...(params.newStatus === 'Resolved'
      ? {
          resolutionNotes: (params.resolutionNotes || '').trim().slice(0, 800),
          resolvedByUid: params.actor.uid,
          resolvedByName: params.actor.name,
          resolvedAt: nowIso,
        }
      : {}),
    ...(params.newStatus === 'Closed'
      ? {
          closedByUid: params.actor.uid,
          closedByName: params.actor.name,
          closedByRole: params.actor.role,
          closedAt: nowIso,
        }
      : {}),
    ...(expensePaise !== undefined && expensePaise > 0 ? { ipcExpensePaise: expensePaise } : {}),
    history: [
      ...params.incident.history,
      buildIpcHistoryEntry({
        stage: `Status -> ${params.newStatus}`,
        status: params.newStatus,
        actor: params.actor,
        timestamp: nowIso,
        note: params.resolutionNotes?.trim() || params.followUpNotes?.trim(),
      }),
    ],
    updatedAt: nowIso,
  };
}

export function sanitizeIpcIncidentForViewer(
  incident: InfectionControlIncidentRecord,
  viewerRole?: StaffRole | null
): InfectionControlIncidentRecord {
  if (canRoleViewRestrictedIncidentDetails(viewerRole)) {
    return incident;
  }
  if (!incident.restrictedSensitiveSummary) return incident;
  const { restrictedSensitiveSummary: _removed, ...rest } = incident;
  return rest;
}

// ============================================================================
// 6. Corrective Actions & Staff IPC Training
// ============================================================================

export function createIpcCorrectiveAction(params: {
  actor: IpcActorContext;
  branchId: string;
  department: string;
  sourceType: IpcCorrectiveActionSourceType;
  sourceId: string;
  sourceCode: string;
  title: string;
  description: string;
  priority: IpcIncidentSeverity;
  assignedTo: Pick<StaffMember, 'id' | 'uid' | 'name' | 'role' | 'status' | 'branchId' | 'branchIds'>;
  targetDate: string;
  actionExpensePaise?: number;
  existingActions?: IpcCorrectiveActionRecord[];
  idempotencyKey?: string;
  nowIso?: string;
}): IpcCorrectiveActionRecord {
  assertActiveIpcActor(params.actor);
  if (!canRoleManageIpcCorrectiveActions(params.actor.role)) {
    throw new Error(
      `Permission denied: role "${params.actor.role}" cannot create IPC corrective actions.`
    );
  }
  const branchId = assertStaffCanAccessIpcBranch(params.actor, params.branchId);

  if (params.idempotencyKey && params.existingActions) {
    const dup = params.existingActions.find((a) => a.idempotencyKey === params.idempotencyKey);
    if (dup) return dup;
  }

  const assignedUid = params.assignedTo.uid || params.assignedTo.id;
  if (!assignedUid) {
    throw new Error('Assignee is required for corrective actions.');
  }
  if (
    params.assignedTo.status &&
    String(params.assignedTo.status) !== 'active' &&
    params.assignedTo.status !== 'On Duty'
  ) {
    throw new Error(`Assigned staff "${params.assignedTo.name}" is inactive.`);
  }
  if (params.assignedTo.role === 'Accountant') {
    throw new Error('Accountant role cannot be assigned clinical/IPC corrective execution actions.');
  }
  if (
    !canStaffAccessBranch(
      {
        role: params.assignedTo.role,
        branchId: params.assignedTo.branchId,
        branchIds: params.assignedTo.branchIds,
      },
      branchId
    )
  ) {
    throw new Error(`Assignee "${params.assignedTo.name}" cannot access branch "${branchId}".`);
  }

  const title = (params.title || '').trim();
  const description = (params.description || '').trim();
  if (title.length < 4 || description.length < 5) {
    throw new Error('Corrective action title and description are required.');
  }
  assertZeroPatientPii(title, 'Corrective Action Title');
  assertZeroPatientPii(description, 'Corrective Action Description');

  const targetDate = assertValidYyyyMmDd(params.targetDate, 'corrective action target date');
  const expensePaise = assertNonNegativeIntegerPaise(
    params.actionExpensePaise,
    'corrective action expense'
  );
  const nowIso = params.nowIso || new Date().toISOString();
  const actionCode = generateSequentialCode(
    'ICAP',
    (params.existingActions || []).map((a) => a.actionCode)
  );
  const id = params.idempotencyKey
    ? sanitizeIpcId(`icap_${params.idempotencyKey}`)
    : sanitizeIpcId(`icap_${branchId}_${actionCode}`);

  return {
    id,
    actionCode,
    branchId,
    department: (params.department || 'General Clinic').trim().slice(0, 80),
    sourceType: params.sourceType,
    sourceId: params.sourceId,
    sourceCode: params.sourceCode,
    title: title.slice(0, 160),
    description: description.slice(0, 1000),
    priority: params.priority,
    assignedToUid: assignedUid,
    assignedToName: params.assignedTo.name,
    assignedToRole: params.assignedTo.role,
    targetDate,
    status: 'Pending',
    immutableClosed: false,
    ...(expensePaise > 0 ? { actionExpensePaise: expensePaise } : {}),
    history: [
      buildIpcHistoryEntry({
        stage: 'Corrective Action Assigned',
        status: 'Pending',
        actor: params.actor,
        timestamp: nowIso,
        referenceId: params.sourceCode,
        note: `Assigned to ${params.assignedTo.name} due ${targetDate}.`,
      }),
    ],
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey.trim().slice(0, 128) } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function updateIpcCorrectiveActionStatus(params: {
  actor: IpcActorContext;
  action: IpcCorrectiveActionRecord;
  newStatus: IpcCorrectiveActionStatus;
  notes?: string;
  evidenceStorageKeys?: string[];
  actionExpensePaise?: number;
  nowIso?: string;
}): IpcCorrectiveActionRecord {
  assertActiveIpcActor(params.actor);
  assertStaffCanAccessIpcBranch(params.actor, params.action.branchId);
  if (params.action.immutableClosed || params.action.status === 'Verified') {
    throw new Error(`Corrective action ${params.action.actionCode} is verified/closed and immutable.`);
  }

  const validTransitions: Record<IpcCorrectiveActionStatus, IpcCorrectiveActionStatus[]> = {
    Pending: ['In Progress', 'Completed'],
    'In Progress': ['Completed'],
    Completed: ['In Progress', 'Verified'],
    Verified: [],
  };
  const allowed = validTransitions[params.action.status] || [];
  if (!allowed.includes(params.newStatus)) {
    throw new Error(
      `Invalid corrective action status transition from "${params.action.status}" to "${params.newStatus}".`
    );
  }

  if (params.newStatus === 'Verified') {
    if (!canRoleVerifyIpcCorrectiveAction(params.actor.role)) {
      throw new Error(
        `Permission denied: only authorized Admin users may verify/close corrective actions (attempted by ${params.actor.role}).`
      );
    }
  } else {
    const isAssignee = params.action.assignedToUid === params.actor.uid;
    if (params.actor.role !== 'Admin' && params.actor.role !== 'Doctor' && !isAssignee) {
      throw new Error(
        `Permission denied: only assigned staff, Admin, or Doctor may update corrective action ${params.action.actionCode}.`
      );
    }
  }

  assertZeroPatientPii(params.notes, 'Corrective Action Notes');
  const validatedKeys = validateIpcStorageKeys(params.evidenceStorageKeys);
  const nowIso = params.nowIso || new Date().toISOString();
  const expensePaise =
    params.actionExpensePaise !== undefined
      ? assertNonNegativeIntegerPaise(params.actionExpensePaise, 'corrective action expense')
      : params.action.actionExpensePaise;

  return {
    ...params.action,
    status: params.newStatus,
    ...(params.newStatus === 'In Progress' && params.notes?.trim()
      ? { progressNotes: params.notes.trim().slice(0, 600) }
      : {}),
    ...(params.newStatus === 'Completed'
      ? {
          completionSummary: (params.notes || 'Completed').trim().slice(0, 600),
          completedByUid: params.actor.uid,
          completedByName: params.actor.name,
          completedAt: nowIso,
        }
      : {}),
    ...(validatedKeys.length > 0
      ? {
          evidenceStorageKeys: Array.from(
            new Set([...(params.action.evidenceStorageKeys || []), ...validatedKeys])
          ),
        }
      : {}),
    ...(params.newStatus === 'Verified'
      ? {
          verifiedByUid: params.actor.uid,
          verifiedByName: params.actor.name,
          verifiedByRole: params.actor.role,
          verifiedAt: nowIso,
          verificationNotes: (params.notes || 'Verified & closed.').trim().slice(0, 500),
          immutableClosed: true,
        }
      : {}),
    ...(expensePaise !== undefined && expensePaise > 0 ? { actionExpensePaise: expensePaise } : {}),
    history: [
      ...params.action.history,
      buildIpcHistoryEntry({
        stage: `Status -> ${params.newStatus}`,
        status: params.newStatus,
        actor: params.actor,
        timestamp: nowIso,
        note: params.notes?.trim(),
      }),
    ],
    updatedAt: nowIso,
  };
}

export function recordStaffIpcTraining(params: {
  actor: IpcActorContext;
  branchId: string;
  staffMember: Pick<StaffMember, 'id' | 'uid' | 'name' | 'role' | 'status' | 'department' | 'branchId' | 'branchIds'>;
  topicTitle: string;
  trainingCategory: IpcTrainingCategory;
  sessionDate: string;
  refresherCycleDays: number;
  trainerName: string;
  deliveryMode: StaffIpcTrainingRecord['deliveryMode'];
  completed: boolean;
  notes?: string;
  trainingExpensePaise?: number;
  existingRecords?: StaffIpcTrainingRecord[];
  nowIso?: string;
}): StaffIpcTrainingRecord {
  assertActiveIpcActor(params.actor);
  if (!canRoleManageStaffIpcTraining(params.actor.role)) {
    throw new Error(
      `Permission denied: role "${params.actor.role}" cannot record staff IPC training.`
    );
  }
  const branchId = assertStaffCanAccessIpcBranch(params.actor, params.branchId);
  const staffUid = params.staffMember.uid || params.staffMember.id;
  if (!staffUid) {
    throw new Error('Staff member identifier is required.');
  }
  if (
    !canStaffAccessBranch(
      {
        role: params.staffMember.role,
        branchId: params.staffMember.branchId,
        branchIds: params.staffMember.branchIds,
      },
      branchId
    )
  ) {
    throw new Error(`Staff member "${params.staffMember.name}" does not belong to branch "${branchId}".`);
  }

  const topicTitle = (params.topicTitle || '').trim();
  const trainerName = (params.trainerName || '').trim();
  if (topicTitle.length < 4 || trainerName.length < 2) {
    throw new Error('Topic title and trainer name are required for IPC training records.');
  }
  assertZeroPatientPii(topicTitle, 'Training Topic');
  assertZeroPatientPii(params.notes, 'Training Notes');

  const sessionDate = assertValidYyyyMmDd(params.sessionDate, 'training session date');
  if (
    typeof params.refresherCycleDays !== 'number' ||
    !Number.isInteger(params.refresherCycleDays) ||
    params.refresherCycleDays < 7 ||
    params.refresherCycleDays > 1095
  ) {
    throw new Error('Refresher cycle must be an integer between 7 and 1095 days.');
  }

  const nextRefresherDueDate = addDaysToYyyyMmDd(sessionDate, params.refresherCycleDays);
  const expensePaise = assertNonNegativeIntegerPaise(
    params.trainingExpensePaise,
    'IPC training expense'
  );

  const nowIso = params.nowIso || new Date().toISOString();
  const trainingCode = generateSequentialCode(
    'ICTRN',
    (params.existingRecords || []).map((t) => t.trainingCode)
  );
  const id = sanitizeIpcId(`ictrn_${branchId}_${trainingCode}`);

  return {
    id,
    trainingCode,
    branchId,
    staffUid,
    staffName: params.staffMember.name,
    staffRole: params.staffMember.role,
    department: params.staffMember.department || 'General OPD',
    topicTitle: topicTitle.slice(0, 160),
    trainingCategory: params.trainingCategory,
    sessionDate,
    refresherCycleDays: params.refresherCycleDays,
    nextRefresherDueDate,
    trainerName: trainerName.slice(0, 128),
    deliveryMode: params.deliveryMode,
    completed: params.completed,
    acknowledgedByStaff: false,
    ...(params.notes?.trim() ? { notes: params.notes.trim().slice(0, 600) } : {}),
    ...(expensePaise > 0 ? { trainingExpensePaise: expensePaise } : {}),
    nonCertifyingInternalRecordNotice: true,
    recordedByUid: params.actor.uid,
    recordedByName: params.actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function acknowledgeStaffIpcTraining(params: {
  actor: IpcActorContext;
  record: StaffIpcTrainingRecord;
  nowIso?: string;
}): StaffIpcTrainingRecord {
  assertActiveIpcActor(params.actor);
  assertStaffCanAccessIpcBranch(params.actor, params.record.branchId);
  if (!canRoleAcknowledgeIpcTraining(params.actor, params.record)) {
    throw new Error(
      `Permission denied: "${params.actor.name}" cannot acknowledge another staff member's IPC training record.`
    );
  }
  if (!params.record.completed) {
    throw new Error('Cannot acknowledge an incomplete IPC training session.');
  }
  if (params.record.acknowledgedByStaff) {
    return params.record;
  }
  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...params.record,
    acknowledgedByStaff: true,
    acknowledgedAt: nowIso,
    updatedAt: nowIso,
  };
}

export function isTrainingRefresherDueOrOverdue(
  record: Pick<StaffIpcTrainingRecord, 'nextRefresherDueDate'>,
  referenceDate: string = new Date().toISOString().slice(0, 10)
): boolean {
  return record.nextRefresherDueDate <= referenceDate;
}

// ============================================================================
// 7. Infection Control Audit
// ============================================================================

export function createIpcAudit(params: {
  actor: IpcActorContext;
  branchId: string;
  department: string;
  title: string;
  auditMode: IpcAuditMode;
  scheduledDate: string;
  auditor: Pick<StaffMember, 'id' | 'uid' | 'name' | 'role' | 'status' | 'branchId' | 'branchIds'>;
  checklistItems: Array<{
    id?: string;
    category: IpcAuditChecklistCategory;
    label: string;
    required: boolean;
  }>;
  disclaimer?: string;
  existingAudits?: InfectionControlAuditRecord[];
  idempotencyKey?: string;
  nowIso?: string;
}): InfectionControlAuditRecord {
  assertActiveIpcActor(params.actor);
  if (!canRoleManageIpcAudits(params.actor.role)) {
    throw new Error(
      `Permission denied: role "${params.actor.role}" cannot create IPC audit schedules.`
    );
  }
  const branchId = assertStaffCanAccessIpcBranch(params.actor, params.branchId);

  if (params.idempotencyKey && params.existingAudits) {
    const dup = params.existingAudits.find((a) => a.idempotencyKey === params.idempotencyKey);
    if (dup) return dup;
  }

  const auditorUid = params.auditor.uid || params.auditor.id;
  if (!auditorUid || (params.auditor.role !== 'Admin' && params.auditor.role !== 'Doctor')) {
    throw new Error('IPC audit lead must be an active Admin or Doctor.');
  }
  if (
    !canStaffAccessBranch(
      {
        role: params.auditor.role,
        branchId: params.auditor.branchId,
        branchIds: params.auditor.branchIds,
      },
      branchId
    )
  ) {
    throw new Error(`Auditor "${params.auditor.name}" cannot access branch "${branchId}".`);
  }

  const title = (params.title || '').trim();
  const department = (params.department || '').trim();
  if (title.length < 4 || department.length < 2) {
    throw new Error('Audit title and department are required.');
  }
  assertZeroPatientPii(title, 'Audit Title');

  if (!params.checklistItems || params.checklistItems.length === 0) {
    throw new Error('At least one IPC audit checklist item is required.');
  }

  const scheduledDate = assertValidYyyyMmDd(params.scheduledDate, 'audit scheduled date');
  const nowIso = params.nowIso || new Date().toISOString();
  const auditCode = generateSequentialCode(
    'ICAUD',
    (params.existingAudits || []).map((a) => a.auditCode)
  );
  const id = params.idempotencyKey
    ? sanitizeIpcId(`icaud_${params.idempotencyKey}`)
    : sanitizeIpcId(`icaud_${branchId}_${auditCode}`);

  const checklistItems: IpcAuditChecklistItem[] = params.checklistItems.map((item, idx) => ({
    id: sanitizeIpcId(item.id || `chk_${idx + 1}`),
    category: item.category,
    label: item.label.trim().slice(0, 200),
    required: item.required,
    result: 'Pending',
  }));

  return {
    id,
    auditCode,
    branchId,
    department: department.slice(0, 80),
    title: title.slice(0, 160),
    auditMode: params.auditMode,
    scheduledDate,
    status: 'Scheduled',
    checklistItems,
    auditorUid,
    auditorName: params.auditor.name,
    auditorRole: params.auditor.role,
    verified: false,
    linkedCorrectiveActionIds: [],
    immutableSnapshot: false,
    nonCertifyingScoreNotice: true,
    internalComplianceDisclaimer:
      (params.disclaimer || '').trim().slice(0, 500) || DEFAULT_IPC_NON_CERTIFICATION_DISCLAIMER,
    history: [
      buildIpcHistoryEntry({
        stage: `${params.auditMode} IPC Audit Created`,
        status: 'Scheduled',
        actor: params.actor,
        timestamp: nowIso,
        referenceId: auditCode,
      }),
    ],
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey.trim().slice(0, 128) } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function submitIpcAuditFindings(params: {
  actor: IpcActorContext;
  audit: InfectionControlAuditRecord;
  checklistItems: IpcAuditChecklistItem[];
  observations: string;
  findingsSummary: string;
  evidenceStorageKeys?: string[];
  auditExpensePaise?: number;
  completedDate?: string;
  nowIso?: string;
}): InfectionControlAuditRecord {
  assertActiveIpcActor(params.actor);
  assertStaffCanAccessIpcBranch(params.actor, params.audit.branchId);
  if (!canRoleConductIpcAudit(params.actor, params.audit)) {
    throw new Error(
      `Permission denied: role "${params.actor.role}" cannot submit findings for audit ${params.audit.auditCode}.`
    );
  }
  if (
    params.audit.immutableSnapshot ||
    params.audit.status === 'Verified' ||
    params.audit.status === 'Cancelled'
  ) {
    throw new Error(`Audit ${params.audit.auditCode} is ${params.audit.status} and cannot be modified.`);
  }

  for (const item of params.checklistItems) {
    if (item.required && item.result === 'Pending') {
      throw new Error(`Required audit checklist item "${item.label}" must be evaluated (Pass/Fail/N/A).`);
    }
    assertZeroPatientPii(item.observation, `Checklist observation (${item.label})`);
  }

  const observations = (params.observations || '').trim();
  const findingsSummary = (params.findingsSummary || '').trim();
  if (observations.length < 4 || findingsSummary.length < 4) {
    throw new Error('Audit observations and findings summary are required.');
  }
  assertZeroPatientPii(observations, 'Audit Observations');
  assertZeroPatientPii(findingsSummary, 'Audit Findings Summary');

  const validatedKeys = validateIpcStorageKeys(params.evidenceStorageKeys);
  const expensePaise =
    params.auditExpensePaise !== undefined
      ? assertNonNegativeIntegerPaise(params.auditExpensePaise, 'audit expense')
      : params.audit.auditExpensePaise;

  const nowIso = params.nowIso || new Date().toISOString();
  const completedDate = params.completedDate
    ? assertValidYyyyMmDd(params.completedDate, 'audit completion date')
    : nowIso.slice(0, 10);

  return {
    ...params.audit,
    status: 'Completed',
    completedDate,
    checklistItems: params.checklistItems,
    observations: observations.slice(0, 1200),
    findingsSummary: findingsSummary.slice(0, 1000),
    ...(validatedKeys.length > 0
      ? {
          evidenceStorageKeys: Array.from(
            new Set([...(params.audit.evidenceStorageKeys || []), ...validatedKeys])
          ),
        }
      : {}),
    ...(expensePaise !== undefined && expensePaise > 0 ? { auditExpensePaise: expensePaise } : {}),
    history: [
      ...params.audit.history,
      buildIpcHistoryEntry({
        stage: 'Audit Findings Submitted',
        status: 'Completed',
        actor: params.actor,
        timestamp: nowIso,
        note: findingsSummary,
      }),
    ],
    updatedAt: nowIso,
  };
}

export function verifyIpcAuditSnapshot(params: {
  actor: IpcActorContext;
  audit: InfectionControlAuditRecord;
  verificationNotes?: string;
  nowIso?: string;
}): InfectionControlAuditRecord {
  assertActiveIpcActor(params.actor);
  if (!canRoleVerifyIpcAudit(params.actor.role)) {
    throw new Error(
      `Permission denied: only authorized Admin users may verify IPC audits (attempted by ${params.actor.role}).`
    );
  }
  assertStaffCanAccessIpcBranch(params.actor, params.audit.branchId);
  if (params.audit.immutableSnapshot || params.audit.verified) {
    throw new Error(`Audit ${params.audit.auditCode} is already verified and immutable.`);
  }
  if (params.audit.status !== 'Completed') {
    throw new Error(`Only Completed IPC audits can be verified (current status: "${params.audit.status}").`);
  }
  assertZeroPatientPii(params.verificationNotes, 'Verification Notes');
  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...params.audit,
    status: 'Verified',
    verified: true,
    verifiedByUid: params.actor.uid,
    verifiedByName: params.actor.name,
    verifiedAt: nowIso,
    ...(params.verificationNotes?.trim()
      ? { verificationNotes: params.verificationNotes.trim().slice(0, 500) }
      : {}),
    immutableSnapshot: true,
    nonCertifyingScoreNotice: true,
    history: [
      ...params.audit.history,
      buildIpcHistoryEntry({
        stage: 'Audit Snapshot Verified & Locked',
        status: 'Verified',
        actor: params.actor,
        timestamp: nowIso,
        note: params.verificationNotes?.trim() || 'Admin verified internal IPC audit snapshot.',
      }),
    ],
    updatedAt: nowIso,
  };
}

export function cancelIpcAudit(params: {
  actor: IpcActorContext;
  audit: InfectionControlAuditRecord;
  reason: string;
  nowIso?: string;
}): InfectionControlAuditRecord {
  assertActiveIpcActor(params.actor);
  if (!canRoleManageIpcAudits(params.actor.role)) {
    throw new Error(`Permission denied: role "${params.actor.role}" cannot cancel IPC audits.`);
  }
  assertStaffCanAccessIpcBranch(params.actor, params.audit.branchId);
  if (params.audit.immutableSnapshot || params.audit.status === 'Verified' || params.audit.status === 'Completed') {
    throw new Error(`Cannot cancel audit ${params.audit.auditCode} after completion/verification.`);
  }
  const reason = (params.reason || '').trim();
  if (reason.length < 4) {
    throw new Error('Cancellation reason is required.');
  }
  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...params.audit,
    status: 'Cancelled',
    history: [
      ...params.audit.history,
      buildIpcHistoryEntry({
        stage: 'Audit Cancelled',
        status: 'Cancelled',
        actor: params.actor,
        timestamp: nowIso,
        note: reason,
      }),
    ],
    updatedAt: nowIso,
  };
}

export function computeAuditChecklistScore(audit: Pick<InfectionControlAuditRecord, 'checklistItems'>): {
  passedCount: number;
  failedCount: number;
  applicableCount: number;
  passRatePct: number;
} {
  let passedCount = 0;
  let failedCount = 0;
  let applicableCount = 0;
  for (const item of audit.checklistItems) {
    if (item.result === 'Pass') {
      passedCount += 1;
      applicableCount += 1;
    } else if (item.result === 'Fail') {
      failedCount += 1;
      applicableCount += 1;
    }
  }
  const passRatePct =
    applicableCount > 0 ? Math.round((passedCount / applicableCount) * 100) : 0;
  return { passedCount, failedCount, applicableCount, passRatePct };
}

// ============================================================================
// 8. Dashboard & Reports Aggregation (Zero Patient PII)
// ============================================================================

export function computeInfectionControlDashboardMetrics(params: {
  branchScope: string;
  branches: ClinicBranch[];
  handHygieneObservations: HandHygieneObservationRecord[];
  cleaningTasks: CleaningTaskRecord[];
  equipmentDisinfections: EquipmentDisinfectionRecord[];
  incidents: InfectionControlIncidentRecord[];
  correctiveActions: IpcCorrectiveActionRecord[];
  trainingRecords: StaffIpcTrainingRecord[];
  audits: InfectionControlAuditRecord[];
  referenceDate?: string;
}): InfectionControlDashboardMetrics {
  const refDate = params.referenceDate || new Date().toISOString().slice(0, 10);
  const scope = params.branchScope || 'ALL';
  const matchBranch = <T extends { branchId: string }>(arr: T[]): T[] =>
    scope === 'ALL' ? arr : arr.filter((x) => x.branchId === scope);

  const hh = matchBranch(params.handHygieneObservations);
  const tasks = matchBranch(params.cleaningTasks);
  const eqDis = matchBranch(params.equipmentDisinfections);
  const incs = matchBranch(params.incidents);
  const caps = matchBranch(params.correctiveActions);
  const trns = matchBranch(params.trainingRecords);
  const auds = matchBranch(params.audits);

  const handHygieneCompliantCount = hh.filter((o) => o.outcome === 'Compliant').length;
  const handHygieneNonCompliantCount = hh.filter((o) => o.outcome === 'Non-Compliant').length;
  const handHygieneNotObservedCount = hh.filter((o) => o.outcome === 'Not Observed').length;
  const hhEvalDenominator = handHygieneCompliantCount + handHygieneNonCompliantCount;
  const handHygieneComplianceRatePct =
    hhEvalDenominator > 0 ? Math.round((handHygieneCompliantCount / hhEvalDenominator) * 100) : 0;

  const cleaningDueCount = tasks.filter((t) => t.status === 'Due').length;
  const cleaningCompletedCount = tasks.filter(
    (t) => t.status === 'Completed' || t.status === 'Delayed'
  ).length;
  const cleaningMissedOrDelayedCount = tasks.filter(
    (t) => t.status === 'Missed' || t.status === 'Delayed' || t.status === 'Incomplete'
  ).length;
  const cleaningOverdueCount = tasks.filter((t) => isCleaningTaskOverdue(t, refDate)).length;
  const cleaningVerifiedCount = tasks.filter((t) => t.verified).length;

  const equipmentDisinfectionVerifiedCount = eqDis.filter((e) => e.verified).length;
  const equipmentDisinfectionDefectCount = eqDis.filter(
    (e) => e.conditionObserved === 'Defect / Contamination Concern'
  ).length;

  const openIncidents = incs.filter((i) => i.status !== 'Closed' && i.status !== 'Resolved');
  const criticalOrHighOpenIncidentsCount = openIncidents.filter(
    (i) => i.severity === 'High' || i.severity === 'Critical'
  ).length;

  const pendingCorrectiveActions = caps.filter((c) => c.status !== 'Verified');
  const overdueCorrectiveActionsCount = pendingCorrectiveActions.filter(
    (c) => c.targetDate < refDate && c.status !== 'Completed'
  ).length;
  const verifiedCorrectiveActionsCount = caps.filter((c) => c.status === 'Verified').length;

  const completedTrainingCount = trns.filter((t) => t.completed).length;
  const acknowledgedTrainingCount = trns.filter((t) => t.acknowledgedByStaff).length;
  const overdueRefresherTrainingCount = trns.filter((t) =>
    isTrainingRefresherDueOrOverdue(t, refDate)
  ).length;

  const auditsScheduledCount = auds.filter(
    (a) => a.status === 'Scheduled' || a.status === 'In Progress'
  ).length;
  const completedAudits = auds.filter(
    (a) => a.status === 'Completed' || a.status === 'Verified'
  );
  const auditsFailedItemsCount = completedAudits.reduce(
    (sum, a) => sum + computeAuditChecklistScore(a).failedCount,
    0
  );

  // Branch-wise compliance trends (non-certifying operational metrics)
  const scopedBranches =
    scope === 'ALL'
      ? params.branches
      : params.branches.filter((b) => b.id === scope);

  const branchTrends = scopedBranches.map((branch) => {
    const bHh = params.handHygieneObservations.filter((o) => o.branchId === branch.id);
    const bHhComp = bHh.filter((o) => o.outcome === 'Compliant').length;
    const bHhNonComp = bHh.filter((o) => o.outcome === 'Non-Compliant').length;
    const hhDen = bHhComp + bHhNonComp;
    const handHygieneRatePct = hhDen > 0 ? Math.round((bHhComp / hhDen) * 100) : 0;

    const bTasks = params.cleaningTasks.filter((t) => t.branchId === branch.id);
    const bTasksDone = bTasks.filter((t) => t.status === 'Completed' || t.status === 'Delayed').length;
    const cleaningCompletionRatePct =
      bTasks.length > 0 ? Math.round((bTasksDone / bTasks.length) * 100) : 0;

    const bAuds = params.audits.filter(
      (a) => a.branchId === branch.id && (a.status === 'Completed' || a.status === 'Verified')
    );
    let passedSum = 0;
    let totalApp = 0;
    for (const a of bAuds) {
      const sc = computeAuditChecklistScore(a);
      passedSum += sc.passedCount;
      totalApp += sc.applicableCount;
    }
    const auditPassRatePct = totalApp > 0 ? Math.round((passedSum / totalApp) * 100) : 0;

    const openInc = params.incidents.filter(
      (i) => i.branchId === branch.id && i.status !== 'Closed' && i.status !== 'Resolved'
    ).length;

    return {
      branchId: branch.id,
      branchName: branch.name,
      handHygieneRatePct,
      cleaningCompletionRatePct,
      auditPassRatePct,
      openIncidentsCount: openInc,
    };
  });

  // Integer paise sum across IPC operational activities
  const totalIpcExpensePaise =
    eqDis.reduce((sum, e) => sum + (e.disinfectionSupplyCostPaise || 0), 0) +
    incs.reduce((sum, i) => sum + (i.ipcExpensePaise || 0), 0) +
    caps.reduce((sum, c) => sum + (c.actionExpensePaise || 0), 0) +
    trns.reduce((sum, t) => sum + (t.trainingExpensePaise || 0), 0) +
    auds.reduce((sum, a) => sum + (a.auditExpensePaise || 0), 0);

  return {
    branchScope: scope,
    cleaningDueCount,
    cleaningCompletedCount,
    cleaningMissedOrDelayedCount,
    cleaningOverdueCount,
    cleaningVerifiedCount,
    handHygieneTotalCount: hh.length,
    handHygieneCompliantCount,
    handHygieneNonCompliantCount,
    handHygieneNotObservedCount,
    handHygieneComplianceRatePct,
    equipmentDisinfectionTotalCount: eqDis.length,
    equipmentDisinfectionVerifiedCount,
    equipmentDisinfectionDefectCount,
    openIncidentsCount: openIncidents.length,
    criticalOrHighOpenIncidentsCount,
    totalIncidentsCount: incs.length,
    pendingCorrectiveActionsCount: pendingCorrectiveActions.length,
    overdueCorrectiveActionsCount,
    verifiedCorrectiveActionsCount,
    totalTrainingRecordsCount: trns.length,
    completedTrainingCount,
    acknowledgedTrainingCount,
    overdueRefresherTrainingCount,
    auditsScheduledCount,
    auditsCompletedOrVerifiedCount: completedAudits.length,
    auditsFailedItemsCount,
    branchTrends,
    totalIpcExpensePaise,
  };
}
