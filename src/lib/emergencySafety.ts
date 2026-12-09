/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  BranchEmergencyProfile,
  ClinicAssetRecord,
  ClinicBranch,
  EmergencyAssemblyPoint,
  EmergencyAuditHistoryEntry,
  EmergencyDrillRecord,
  EmergencyDrillType,
  EmergencyEquipmentMaintenanceStatus,
  EmergencyEquipmentRecord,
  EmergencyEquipmentStatus,
  EmergencyEquipmentType,
  EmergencyEvacuationRoute,
  EmergencyExitPoint,
  EmergencyIncidentCategory,
  EmergencyIncidentRecord,
  EmergencyIncidentSeverity,
  EmergencyIncidentStatus,
  EmergencyPreparednessContact,
  EmergencyResponseProcedure,
  EmergencySafetyDashboardMetrics,
  FireSafetyChecklistItem,
  FireSafetyInspectionMode,
  FireSafetyInspectionRecord,
  FireSafetyInspectionStatus,
  MaintenanceRequestRecord,
  SafetyCorrectiveActionRecord,
  SafetyCorrectiveActionSourceType,
  SafetyCorrectiveActionStatus,
  StaffMember,
  StaffRole,
  StaffSafetyTrainingCategory,
  StaffSafetyTrainingRecord,
} from '../types/clinic';
import { canStaffAccessBranch } from './branchIsolation';
import { createMaintenanceRequest, MaintenanceActorContext } from './maintenanceWorkOrders';

export interface EmergencyActorContext {
  uid: string;
  name: string;
  role: StaffRole;
  status?: StaffMember['status'] | 'active' | 'pending' | 'suspended' | 'rejected';
  branchId?: string;
  branchIds?: string[];
}

export const EMERGENCY_EQUIPMENT_TYPES: EmergencyEquipmentType[] = [
  'Fire Extinguisher',
  'Fire Alarm Panel',
  'Smoke / Heat Detector',
  'Emergency Lighting',
  'First-Aid Kit',
  'Fire Blanket / Hydrant',
  'Exit Signage',
  'Other Safety Equipment',
];

export const EMERGENCY_INCIDENT_CATEGORIES: EmergencyIncidentCategory[] = [
  'Fire / Smoke',
  'Evacuation',
  'Critical Equipment Failure',
  'Power / Utility Failure',
  'Medical Gas / Oxygen Alert',
  'Facility Hazard',
  'Other Clinic Emergency',
];

export const EMERGENCY_INCIDENT_SEVERITIES: EmergencyIncidentSeverity[] = [
  'Low',
  'Medium',
  'High',
  'Critical',
];

export const EMERGENCY_DRILL_TYPES: EmergencyDrillType[] = [
  'Fire Evacuation',
  'Smoke & Extinguisher Response',
  'Power Failure Contingency',
  'Emergency Triage & Exit',
  'Other Safety Drill',
];

export const STAFF_SAFETY_TRAINING_CATEGORIES: StaffSafetyTrainingCategory[] = [
  'Fire Safety & Extinguisher Use',
  'Evacuation & Assembly Procedures',
  'Emergency Equipment Familiarization',
  'Power / Oxygen Contingency',
  'General Emergency Preparedness',
];

export const DEFAULT_INFORMATIONAL_DISCLAIMER =
  'Internal operational preparedness guidance only. This software does NOT auto-dial emergency services, activate alarms, or constitute official statutory/fire-safety certification.';

const PRIVATE_DOC_KEY_PREFIXES = ['private/', 'clinic-docs/', 'maintenance-docs/', 'safety-docs/', 'doc_'];
const UNSAFE_PATIENT_PII_PATTERNS: RegExp[] = [
  /\bPAT-\d{3,}\b/i,
  /\bpat[-_]\d+\b/i,
  /\bMRN[-:\s]*\d{3,}\b/i,
  /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/, // Aadhaar-like 12-digit identifier
  /\bdiagnosis\b[:\s]/i,
  /\bprescription\b[:\s]/i,
  /\bpatient\s+name\b[:\s]/i,
];

export function sanitizeEmergencyId(raw: string): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (cleaned || `ems_${Date.now()}`).slice(0, 120);
}

export function assertActiveEmergencyActor(actor?: EmergencyActorContext | null): void {
  if (!actor || !actor.uid) {
    throw new Error('Authentication required for clinic fire safety and emergency preparedness operations.');
  }
  if (actor.status && actor.status !== 'active' && actor.status !== 'On Duty') {
    throw new Error('Access denied: only active clinic staff accounts may perform fire safety and emergency actions.');
  }
}

export function assertStaffCanAccessEmergencyBranch(
  actor: EmergencyActorContext,
  branchId: string
): string {
  const cleanBranch = (branchId || '').trim();
  if (!cleanBranch) {
    throw new Error('Branch ID is required for emergency safety records.');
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
      `Branch isolation denied: staff member (${actor.role}) cannot access emergency safety data for branch "${cleanBranch}".`
    );
  }
  return cleanBranch;
}

export function canRoleConfigureEmergencyProfiles(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRoleManageEmergencyEquipment(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRoleScheduleFireInspection(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRoleConductFireInspection(
  actor?: EmergencyActorContext | null,
  inspection?: Pick<FireSafetyInspectionRecord, 'responsibleStaffUid'> | null
): boolean {
  if (!actor) return false;
  if (actor.role === 'Admin') return true;
  if (actor.role === 'Doctor' && inspection?.responsibleStaffUid === actor.uid) {
    return true;
  }
  return false;
}

export function canRoleVerifyFireInspection(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function isPharmacyScopedIncident(params: {
  department?: string;
  roomOrLocation?: string;
  title?: string;
}): boolean {
  const combined = `${params.department || ''} ${params.roomOrLocation || ''} ${params.title || ''}`.toLowerCase();
  return /\b(pharmac|dispens|medicine\s*store|drug\s*store|cold\s*chain)\b/.test(combined);
}

export function canRoleReportEmergencyIncident(
  role?: StaffRole | null,
  params?: { department?: string; roomOrLocation?: string; title?: string }
): boolean {
  if (!role) return false;
  if (role === 'Admin' || role === 'Doctor' || role === 'Receptionist') return true;
  if (role === 'Pharmacist') {
    if (!params) return true;
    return isPharmacyScopedIncident(params);
  }
  return false; // Accountant is read-only for operational incident reporting
}

export function canRoleRespondToIncident(
  actor?: EmergencyActorContext | null,
  incident?: Pick<EmergencyIncidentRecord, 'assignedResponderUid'> | null
): boolean {
  if (!actor) return false;
  if (actor.role === 'Admin' || actor.role === 'Doctor') return true;
  if (incident?.assignedResponderUid && incident.assignedResponderUid === actor.uid && actor.role !== 'Accountant') {
    return true;
  }
  return false;
}

export function canRoleManageIncidentLifecycle(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRoleCloseIncident(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRoleManageDrills(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRoleManageStaffTraining(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRoleAcknowledgeTraining(
  actor?: EmergencyActorContext | null,
  training?: Pick<StaffSafetyTrainingRecord, 'staffUid'> | null
): boolean {
  if (!actor || !training) return false;
  if (actor.role === 'Admin') return true;
  return actor.role !== 'Accountant' && training.staffUid === actor.uid;
}

export function canRoleManageCorrectiveActions(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRoleUpdateCorrectiveActionProgress(
  actor?: EmergencyActorContext | null,
  action?: Pick<SafetyCorrectiveActionRecord, 'assignedToUid'> | null
): boolean {
  if (!actor) return false;
  if (actor.role === 'Admin') return true;
  return Boolean(action && action.assignedToUid === actor.uid && actor.role !== 'Accountant');
}

export function canRoleVerifyCorrectiveAction(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRoleViewSafetyExpenses(role?: StaffRole | null): boolean {
  return role === 'Admin' || role === 'Accountant';
}

export function assertValidDateString(dateStr: string, fieldName: string): string {
  const clean = (dateStr || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    throw new Error(`${fieldName} must use YYYY-MM-DD format.`);
  }
  const parsed = Date.parse(`${clean}T00:00:00Z`);
  if (Number.isNaN(parsed)) {
    throw new Error(`${fieldName} is not a valid calendar date.`);
  }
  return clean;
}

export function assertValidIntegerPaise(amountPaise: number, fieldName: string): number {
  if (typeof amountPaise !== 'number' || !Number.isFinite(amountPaise) || !Number.isInteger(amountPaise) || amountPaise < 0) {
    throw new Error(`${fieldName} must be a non-negative integer in paise.`);
  }
  return amountPaise;
}

export function validateSecureSafetyAttachmentKeys(keys?: string[]): string[] {
  if (!keys || keys.length === 0) return [];
  const cleaned: string[] = [];
  for (const raw of keys) {
    const key = (raw || '').trim();
    if (!key) continue;
    if (/^(https?:|data:|javascript:)/i.test(key)) {
      throw new Error('Public or inline document URLs are not permitted. Use private document storage keys only.');
    }
    const allowed = PRIVATE_DOC_KEY_PREFIXES.some((prefix) => key.startsWith(prefix));
    if (!allowed) {
      throw new Error(`Invalid private storage key "${key}". Must start with private/, clinic-docs/, maintenance-docs/, safety-docs/, or doc_.`);
    }
    cleaned.push(key);
  }
  return Array.from(new Set(cleaned));
}

export function assertNoUnnecessaryPatientPii(value: string | undefined, fieldName: string): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  for (const rx of UNSAFE_PATIENT_PII_PATTERNS) {
    if (rx.test(trimmed)) {
      throw new Error(
        `Privacy guard: ${fieldName} must not contain patient identifiers, Aadhaar/MRN numbers, or clinical diagnoses.`
      );
    }
  }
  return trimmed;
}

export function addDaysToDate(dateStr: string, days: number): string {
  const valid = assertValidDateString(dateStr, 'Base date');
  const d = new Date(`${valid}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + Math.max(1, Math.round(days)));
  return d.toISOString().slice(0, 10);
}

export function generateEmergencyCode(
  prefix: 'EPP' | 'FSEQ' | 'FSIN' | 'EINC' | 'EDRL' | 'ESTRN' | 'SCAP',
  existingCodes: string[],
  nowIso?: string
): string {
  const year = (nowIso || new Date().toISOString()).slice(0, 4);
  const fullPrefix = `${prefix}-${year}-`;
  let maxSeq = 0;
  for (const code of existingCodes) {
    if (code && code.startsWith(fullPrefix)) {
      const suffix = Number.parseInt(code.slice(fullPrefix.length), 10);
      if (Number.isFinite(suffix) && suffix > maxSeq) {
        maxSeq = suffix;
      }
    }
  }
  return `${fullPrefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

function buildAuditEntry(params: {
  idPrefix: string;
  stage: string;
  status: string;
  actor: EmergencyActorContext;
  timestamp: string;
  referenceId?: string;
  note?: string;
}): EmergencyAuditHistoryEntry {
  return {
    id: `${params.idPrefix}_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    stage: params.stage,
    status: params.status,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    timestamp: params.timestamp,
    ...(params.referenceId ? { referenceId: params.referenceId } : {}),
    ...(params.note ? { note: params.note } : {}),
  };
}

// ============================================================================
// 1. EMERGENCY PREPAREDNESS CONFIGURATION
// ============================================================================

export function upsertBranchEmergencyProfile(params: {
  actor: EmergencyActorContext;
  branch: Pick<ClinicBranch, 'id' | 'name'>;
  existingProfile?: BranchEmergencyProfile;
  existingProfiles?: BranchEmergencyProfile[];
  emergencyContacts: EmergencyPreparednessContact[];
  escalationNotes?: string;
  procedures: EmergencyResponseProcedure[];
  assemblyPoints: EmergencyAssemblyPoint[];
  evacuationRoutes: EmergencyEvacuationRoute[];
  emergencyExits: EmergencyExitPoint[];
  internalComplianceDisclaimer?: string;
  nowIso?: string;
}): BranchEmergencyProfile {
  assertActiveEmergencyActor(params.actor);
  if (!canRoleConfigureEmergencyProfiles(params.actor.role)) {
    throw new Error(`Permission denied: role "${params.actor.role}" cannot configure branch emergency preparedness profiles.`);
  }
  const verifiedBranchId = assertStaffCanAccessEmergencyBranch(params.actor, params.branch.id);

  if (!params.emergencyContacts || params.emergencyContacts.length === 0) {
    throw new Error('At least one emergency contact must be configured for the branch profile.');
  }
  for (const contact of params.emergencyContacts) {
    if (!contact.name.trim() || !contact.phone.trim() || !contact.roleTitle.trim()) {
      throw new Error('Each emergency contact requires role title, name, and phone number.');
    }
  }

  const now = params.nowIso || new Date().toISOString();
  const cleanNotes = assertNoUnnecessaryPatientPii(params.escalationNotes, 'Escalation notes');

  const id = params.existingProfile?.id || sanitizeEmergencyId(`epp_${verifiedBranchId}`);
  const profileCode =
    params.existingProfile?.profileCode ||
    generateEmergencyCode(
      'EPP',
      (params.existingProfiles || []).map((p) => p.profileCode),
      now
    );

  return {
    id,
    profileCode,
    branchId: verifiedBranchId,
    branchName: params.branch.name.trim() || verifiedBranchId,
    emergencyContacts: params.emergencyContacts.map((c) => ({ ...c })),
    ...(cleanNotes ? { escalationNotes: cleanNotes } : {}),
    procedures: params.procedures.map((p) => ({ ...p, steps: [...p.steps] })),
    assemblyPoints: params.assemblyPoints.map((a) => ({ ...a })),
    evacuationRoutes: params.evacuationRoutes.map((r) => ({ ...r })),
    emergencyExits: params.emergencyExits.map((e) => ({ ...e })),
    informationalOnlyNotice: true,
    internalComplianceDisclaimer:
      (params.internalComplianceDisclaimer || '').trim() || DEFAULT_INFORMATIONAL_DISCLAIMER,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
    createdAt: params.existingProfile?.createdAt || now,
    updatedAt: now,
  };
}

// ============================================================================
// 2. EMERGENCY EQUIPMENT REGISTER & ASSET / MAINTENANCE INTEGRATION
// ============================================================================

export function computeEffectiveEquipmentStatus(
  equipment: EmergencyEquipmentRecord,
  todayDate?: string
): EmergencyEquipmentStatus {
  if (
    equipment.status === 'Out of Service' ||
    equipment.status === 'Maintenance Requested' ||
    equipment.status === 'Deficiency Reported'
  ) {
    return equipment.status;
  }
  if (!equipment.verifiedSafeAfterMaintenance || equipment.maintenanceStatus === 'Pending Verification') {
    return 'Inspection Due';
  }
  const today = todayDate || new Date().toISOString().slice(0, 10);
  if (equipment.nextInspectionDate < today) {
    return 'Overdue';
  }
  const soonDate = addDaysToDate(today, 14);
  if (equipment.nextInspectionDate <= soonDate) {
    return 'Inspection Due';
  }
  return 'Operational';
}

export function registerEmergencyEquipment(params: {
  actor: EmergencyActorContext;
  branchId: string;
  department: string;
  location: string;
  name: string;
  equipmentType: EmergencyEquipmentType;
  serialNumber?: string;
  capacityOrSpec?: string;
  linkedAsset?: ClinicAssetRecord;
  lastInspectionDate?: string;
  nextInspectionDate: string;
  inspectionIntervalDays: number;
  notes?: string;
  existingEquipment?: EmergencyEquipmentRecord[];
  nowIso?: string;
}): EmergencyEquipmentRecord {
  assertActiveEmergencyActor(params.actor);
  if (!canRoleManageEmergencyEquipment(params.actor.role)) {
    throw new Error(`Permission denied: role "${params.actor.role}" cannot manage emergency equipment register.`);
  }
  const verifiedBranchId = assertStaffCanAccessEmergencyBranch(params.actor, params.branchId);

  const cleanName = (params.name || '').trim();
  const cleanDept = (params.department || '').trim();
  const cleanLoc = (params.location || '').trim();
  if (!cleanName || !cleanDept || !cleanLoc) {
    throw new Error('Equipment name, department, and location are required.');
  }
  if (params.linkedAsset && params.linkedAsset.branchId !== verifiedBranchId) {
    throw new Error(
      `Asset "${params.linkedAsset.name}" belongs to branch "${params.linkedAsset.branchId}", not "${verifiedBranchId}".`
    );
  }
  if (params.inspectionIntervalDays <= 0 || !Number.isFinite(params.inspectionIntervalDays)) {
    throw new Error('Inspection interval days must be a positive number.');
  }

  const nextDate = assertValidDateString(params.nextInspectionDate, 'Next inspection date');
  const lastDate = params.lastInspectionDate
    ? assertValidDateString(params.lastInspectionDate, 'Last inspection date')
    : undefined;
  const now = params.nowIso || new Date().toISOString();
  const cleanNotes = assertNoUnnecessaryPatientPii(params.notes, 'Equipment notes');

  const equipmentCode = generateEmergencyCode(
    'FSEQ',
    (params.existingEquipment || []).map((e) => e.equipmentCode),
    now
  );
  const id = sanitizeEmergencyId(`fseq_${verifiedBranchId}_${equipmentCode.toLowerCase()}`);
  const today = now.slice(0, 10);

  const initialStatus: EmergencyEquipmentStatus = nextDate < today ? 'Overdue' : 'Operational';

  return {
    id,
    equipmentCode,
    branchId: verifiedBranchId,
    department: cleanDept,
    location: cleanLoc,
    name: cleanName,
    equipmentType: params.equipmentType,
    ...(params.serialNumber?.trim() ? { serialNumber: params.serialNumber.trim() } : {}),
    ...(params.capacityOrSpec?.trim() ? { capacityOrSpec: params.capacityOrSpec.trim() } : {}),
    ...(params.linkedAsset ? { linkedAssetId: params.linkedAsset.id, linkedAssetCode: params.linkedAsset.assetCode } : {}),
    maintenanceStatus: 'Normal',
    status: initialStatus,
    ...(lastDate ? { lastInspectionDate: lastDate } : {}),
    nextInspectionDate: nextDate,
    inspectionIntervalDays: Math.round(params.inspectionIntervalDays),
    verifiedSafeAfterMaintenance: true,
    verifiedByUid: params.actor.uid,
    verifiedByName: params.actor.name,
    verifiedAt: now,
    inspectionHistory: [],
    ...(cleanNotes ? { notes: cleanNotes } : {}),
    createdAt: now,
    updatedAt: now,
  };
}

export function flagEquipmentDeficiencyWithMaintenance(params: {
  actor: EmergencyActorContext;
  equipment: EmergencyEquipmentRecord;
  deficiencyDescription: string;
  priority?: MaintenanceRequestRecord['priority'];
  linkedAsset?: ClinicAssetRecord;
  existingMaintenanceRequests?: MaintenanceRequestRecord[];
  idempotencyKey?: string;
  nowIso?: string;
}): {
  updatedEquipment: EmergencyEquipmentRecord;
  maintenanceRequest: MaintenanceRequestRecord;
} {
  assertActiveEmergencyActor(params.actor);
  assertStaffCanAccessEmergencyBranch(params.actor, params.equipment.branchId);
  if (params.actor.role === 'Accountant') {
    throw new Error('Permission denied: Accountant role cannot report equipment deficiencies or maintenance.');
  }

  const now = params.nowIso || new Date().toISOString();
  const cleanDesc = assertNoUnnecessaryPatientPii(params.deficiencyDescription, 'Deficiency description') || '';
  if (cleanDesc.length < 5) {
    throw new Error('Equipment deficiency description must be at least 5 characters.');
  }

  const maintActor: MaintenanceActorContext = {
    uid: params.actor.uid,
    name: params.actor.name,
    role: params.actor.role,
    status: params.actor.status,
    branchId: params.actor.branchId,
    branchIds: params.actor.branchIds,
  };

  const maintenanceRequest = createMaintenanceRequest({
    actor: maintActor,
    category: 'Safety & Security',
    description: `[Fire Safety Equipment ${params.equipment.equipmentCode} · ${params.equipment.name}] ${cleanDesc}`,
    priority: params.priority || 'High',
    branchId: params.equipment.branchId,
    department: params.equipment.department,
    location: params.equipment.location,
    asset: params.linkedAsset,
    existingRequests: params.existingMaintenanceRequests,
    idempotencyKey: params.idempotencyKey || `eq_def_${params.equipment.id}_${now.slice(0, 10)}`,
    nowIso: now,
  });

  const updatedEquipment: EmergencyEquipmentRecord = {
    ...params.equipment,
    status: 'Maintenance Requested',
    maintenanceStatus: 'Maintenance Required',
    activeMaintenanceRequestId: maintenanceRequest.id,
    activeMaintenanceRequestCode: maintenanceRequest.requestCode,
    verifiedSafeAfterMaintenance: false, // Never auto-certify safe when deficiency reported
    inspectionHistory: [
      ...params.equipment.inspectionHistory,
      {
        id: `eqlog_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        inspectionDate: now.slice(0, 10),
        result: 'Failed',
        inspectorUid: params.actor.uid,
        inspectorName: params.actor.name,
        notes: `Deficiency raised -> Maintenance Request ${maintenanceRequest.requestCode}: ${cleanDesc}`,
      },
    ],
    updatedAt: now,
  };

  return { updatedEquipment, maintenanceRequest };
}

/**
 * Transitions safety equipment after linked maintenance work concludes.
 * Crucially sets verifiedSafeAfterMaintenance = false and maintenanceStatus = 'Pending Verification'
 * so equipment is NEVER automatically certified safe after maintenance.
 */
export function markEquipmentMaintenanceCompletedPendingVerification(params: {
  actor: EmergencyActorContext;
  equipment: EmergencyEquipmentRecord;
  maintenanceNote?: string;
  nowIso?: string;
}): EmergencyEquipmentRecord {
  assertActiveEmergencyActor(params.actor);
  assertStaffCanAccessEmergencyBranch(params.actor, params.equipment.branchId);
  if (params.actor.role === 'Accountant') {
    throw new Error('Permission denied: Accountant role cannot update safety equipment status.');
  }
  const now = params.nowIso || new Date().toISOString();
  const cleanNote = assertNoUnnecessaryPatientPii(params.maintenanceNote, 'Maintenance completion note');

  return {
    ...params.equipment,
    status: 'Inspection Due',
    maintenanceStatus: 'Pending Verification',
    verifiedSafeAfterMaintenance: false, // Explicit guard: never auto-certified safe
    inspectionHistory: [
      ...params.equipment.inspectionHistory,
      {
        id: `eqlog_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        inspectionDate: now.slice(0, 10),
        result: 'Observation',
        inspectorUid: params.actor.uid,
        inspectorName: params.actor.name,
        notes: cleanNote || 'Maintenance work finished; awaiting authorized safety verification before marking Operational.',
      },
    ],
    updatedAt: now,
  };
}

export function verifyEmergencyEquipmentSafe(params: {
  actor: EmergencyActorContext;
  equipment: EmergencyEquipmentRecord;
  nextInspectionDate?: string;
  verificationNotes?: string;
  nowIso?: string;
}): EmergencyEquipmentRecord {
  assertActiveEmergencyActor(params.actor);
  assertStaffCanAccessEmergencyBranch(params.actor, params.equipment.branchId);
  if (!canRoleVerifyFireInspection(params.actor.role)) {
    throw new Error(`Permission denied: role "${params.actor.role}" is not authorized to certify emergency equipment as verified safe.`);
  }
  const now = params.nowIso || new Date().toISOString();
  const today = now.slice(0, 10);
  const nextDate = params.nextInspectionDate
    ? assertValidDateString(params.nextInspectionDate, 'Next inspection date')
    : addDaysToDate(today, params.equipment.inspectionIntervalDays || 30);
  const cleanNote = assertNoUnnecessaryPatientPii(params.verificationNotes, 'Verification notes');

  return {
    ...params.equipment,
    status: 'Operational',
    maintenanceStatus: 'Normal',
    lastInspectionDate: today,
    nextInspectionDate: nextDate,
    activeMaintenanceRequestId: undefined,
    activeMaintenanceRequestCode: undefined,
    verifiedSafeAfterMaintenance: true,
    verifiedByUid: params.actor.uid,
    verifiedByName: params.actor.name,
    verifiedAt: now,
    inspectionHistory: [
      ...params.equipment.inspectionHistory,
      {
        id: `eqlog_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        inspectionDate: today,
        result: 'Passed',
        inspectorUid: params.actor.uid,
        inspectorName: params.actor.name,
        verifiedByUid: params.actor.uid,
        verifiedByName: params.actor.name,
        notes: cleanNote || 'Authorized post-maintenance verification passed.',
      },
    ],
    updatedAt: now,
  };
}

// ============================================================================
// 3. FIRE SAFETY INSPECTIONS
// ============================================================================

export function createFireSafetyInspection(params: {
  actor: EmergencyActorContext;
  branchId: string;
  department: string;
  title: string;
  inspectionMode: FireSafetyInspectionMode;
  scheduledDate: string;
  checklistItems: Array<{ label: string; required?: boolean }>;
  responsibleStaffUid: string;
  responsibleStaffName: string;
  responsibleStaffRole: StaffRole;
  equipmentIdsInspected?: string[];
  existingInspections?: FireSafetyInspectionRecord[];
  idempotencyKey?: string;
  nowIso?: string;
}): FireSafetyInspectionRecord {
  assertActiveEmergencyActor(params.actor);
  if (!canRoleScheduleFireInspection(params.actor.role)) {
    throw new Error(`Permission denied: role "${params.actor.role}" cannot schedule fire safety inspections.`);
  }
  const verifiedBranchId = assertStaffCanAccessEmergencyBranch(params.actor, params.branchId);

  if (params.idempotencyKey && params.existingInspections) {
    const existing = params.existingInspections.find((i) => i.idempotencyKey === params.idempotencyKey);
    if (existing) return existing;
  }

  const cleanTitle = assertNoUnnecessaryPatientPii(params.title, 'Inspection title') || '';
  const cleanDept = (params.department || '').trim();
  if (cleanTitle.length < 4 || !cleanDept) {
    throw new Error('Inspection title (min 4 characters) and department are required.');
  }
  if (!params.checklistItems || params.checklistItems.length === 0) {
    throw new Error('Fire safety inspection requires at least one checklist item.');
  }
  const scheduledDate = assertValidDateString(params.scheduledDate, 'Scheduled inspection date');
  const now = params.nowIso || new Date().toISOString();

  const inspectionCode = generateEmergencyCode(
    'FSIN',
    (params.existingInspections || []).map((i) => i.inspectionCode),
    now
  );
  const id = sanitizeEmergencyId(`fsin_${verifiedBranchId}_${inspectionCode.toLowerCase()}`);

  const initialStatus: FireSafetyInspectionStatus =
    params.inspectionMode === 'Ad-Hoc' ? 'In Progress' : 'Scheduled';

  return {
    id,
    inspectionCode,
    branchId: verifiedBranchId,
    department: cleanDept,
    title: cleanTitle,
    inspectionMode: params.inspectionMode,
    scheduledDate,
    status: initialStatus,
    checklistItems: params.checklistItems.map((item, idx) => ({
      id: `fschk_${idx + 1}`,
      label: assertNoUnnecessaryPatientPii(item.label, 'Checklist item label') || item.label.trim(),
      required: item.required !== false,
      result: 'Pending',
    })),
    equipmentIdsInspected: Array.from(new Set((params.equipmentIdsInspected || []).filter(Boolean))),
    responsibleStaffUid: params.responsibleStaffUid.trim(),
    responsibleStaffName: params.responsibleStaffName.trim(),
    responsibleStaffRole: params.responsibleStaffRole,
    verifiedPassed: false,
    linkedMaintenanceRequestIds: [],
    linkedCorrectiveActionIds: [],
    immutableSnapshot: false,
    internalOperationalOnlyNotice: true,
    history: [
      buildAuditEntry({
        idPrefix: 'fsh',
        stage: params.inspectionMode === 'Ad-Hoc' ? 'Ad-Hoc Inspection Started' : 'Inspection Scheduled',
        status: initialStatus,
        actor: params.actor,
        timestamp: now,
        referenceId: inspectionCode,
        note: `${cleanTitle} scheduled for ${scheduledDate} (${cleanDept}).`,
      }),
    ],
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
    createdAt: now,
    updatedAt: now,
  };
}

function assertInspectionMutable(inspection: FireSafetyInspectionRecord): void {
  if (
    inspection.immutableSnapshot ||
    inspection.status === 'Failed' ||
    inspection.status === 'Cancelled' ||
    (inspection.status === 'Completed' && inspection.verifiedPassed)
  ) {
    throw new Error(
      `Inspection ${inspection.inspectionCode} is finalized (${inspection.status}) and immutable. Create a new inspection if a re-audit is needed.`
    );
  }
}

export function startFireSafetyInspection(params: {
  actor: EmergencyActorContext;
  inspection: FireSafetyInspectionRecord;
  nowIso?: string;
}): FireSafetyInspectionRecord {
  assertActiveEmergencyActor(params.actor);
  assertStaffCanAccessEmergencyBranch(params.actor, params.inspection.branchId);
  if (!canRoleConductFireInspection(params.actor, params.inspection)) {
    throw new Error(`Permission denied: role "${params.actor.role}" is not authorized to start this inspection.`);
  }
  assertInspectionMutable(params.inspection);
  if (params.inspection.status !== 'Scheduled') {
    throw new Error(`Only Scheduled inspections can be started (current status: ${params.inspection.status}).`);
  }
  const now = params.nowIso || new Date().toISOString();
  return {
    ...params.inspection,
    status: 'In Progress',
    history: [
      ...params.inspection.history,
      buildAuditEntry({
        idPrefix: 'fsh',
        stage: 'Inspection In Progress',
        status: 'In Progress',
        actor: params.actor,
        timestamp: now,
        note: 'Field walkthrough started.',
      }),
    ],
    updatedAt: now,
  };
}

export function submitFireSafetyInspectionFindings(params: {
  actor: EmergencyActorContext;
  inspection: FireSafetyInspectionRecord;
  checklistItems: FireSafetyChecklistItem[];
  observations?: string;
  deficienciesSummary?: string;
  outcome: 'Awaiting Verification' | 'Failed';
  nowIso?: string;
}): FireSafetyInspectionRecord {
  assertActiveEmergencyActor(params.actor);
  assertStaffCanAccessEmergencyBranch(params.actor, params.inspection.branchId);
  if (!canRoleConductFireInspection(params.actor, params.inspection)) {
    throw new Error(`Permission denied: role "${params.actor.role}" cannot record fire safety inspection findings.`);
  }
  assertInspectionMutable(params.inspection);

  if (!params.checklistItems || params.checklistItems.length === 0) {
    throw new Error('Checklist items are required to submit inspection findings.');
  }

  for (const item of params.checklistItems) {
    if (item.required && item.result === 'Pending') {
      throw new Error(`Required checklist item "${item.label}" must be marked Pass, Fail, or N/A before submission.`);
    }
  }

  const hasChecklistFailures = params.checklistItems.some((c) => c.result === 'Fail');
  const cleanObs = assertNoUnnecessaryPatientPii(params.observations, 'Observations');
  const cleanDef = assertNoUnnecessaryPatientPii(params.deficienciesSummary, 'Deficiencies summary');

  if (params.outcome === 'Failed' || hasChecklistFailures) {
    if (!cleanDef || cleanDef.length < 4) {
      throw new Error('Deficiencies summary is required when an inspection has failed items.');
    }
  }

  const now = params.nowIso || new Date().toISOString();
  const nextStatus: FireSafetyInspectionStatus =
    params.outcome === 'Failed' || hasChecklistFailures ? 'Failed' : 'Completed';
  const isFailed = nextStatus === 'Failed';

  return {
    ...params.inspection,
    status: nextStatus,
    completedDate: now.slice(0, 10),
    checklistItems: params.checklistItems.map((c) => ({ ...c })),
    ...(cleanObs ? { observations: cleanObs } : {}),
    ...(cleanDef ? { deficienciesSummary: cleanDef } : {}),
    conductedByUid: params.actor.uid,
    conductedByName: params.actor.name,
    conductedAt: now,
    // Crucial guard: Completed findings do NOT auto-pass without authorized verification
    verifiedPassed: false,
    immutableSnapshot: isFailed,
    history: [
      ...params.inspection.history,
      buildAuditEntry({
        idPrefix: 'fsh',
        stage: isFailed ? 'Inspection Failed' : 'Findings Submitted (Verification Pending)',
        status: nextStatus,
        actor: params.actor,
        timestamp: now,
        note: isFailed
          ? `Inspection failed: ${cleanDef}`
          : 'Checklist submitted; awaiting authorized verification before marking passed.',
      }),
    ],
    updatedAt: now,
  };
}

export function verifyAndPassFireSafetyInspection(params: {
  actor: EmergencyActorContext;
  inspection: FireSafetyInspectionRecord;
  equipmentList?: EmergencyEquipmentRecord[];
  verificationNotes?: string;
  nowIso?: string;
}): {
  verifiedInspection: FireSafetyInspectionRecord;
  updatedEquipmentList: EmergencyEquipmentRecord[];
} {
  assertActiveEmergencyActor(params.actor);
  assertStaffCanAccessEmergencyBranch(params.actor, params.inspection.branchId);
  if (!canRoleVerifyFireInspection(params.actor.role)) {
    throw new Error(`Permission denied: role "${params.actor.role}" is not authorized to verify and pass fire safety inspections.`);
  }
  if (params.inspection.status !== 'Completed') {
    throw new Error(
      `Only Completed inspections without failed items can be verified as passed (current status: ${params.inspection.status}).`
    );
  }
  if (params.inspection.verifiedPassed) {
    throw new Error(`Inspection ${params.inspection.inspectionCode} is already verified as passed.`);
  }
  if (params.inspection.checklistItems.some((c) => c.result === 'Fail')) {
    throw new Error('Cannot verify an inspection as passed while checklist items are marked Fail.');
  }

  const now = params.nowIso || new Date().toISOString();
  const today = now.slice(0, 10);
  const cleanNote = assertNoUnnecessaryPatientPii(params.verificationNotes, 'Verification notes');

  const verifiedInspection: FireSafetyInspectionRecord = {
    ...params.inspection,
    verifiedPassed: true,
    verifiedByUid: params.actor.uid,
    verifiedByName: params.actor.name,
    verifiedByRole: params.actor.role,
    verifiedAt: now,
    immutableSnapshot: true,
    history: [
      ...params.inspection.history,
      buildAuditEntry({
        idPrefix: 'fsh',
        stage: 'Authorized Verification Passed',
        status: 'Completed',
        actor: params.actor,
        timestamp: now,
        note: cleanNote || 'Inspection verified as passed by authorized clinic Admin.',
      }),
    ],
    updatedAt: now,
  };

  const updatedEquipmentList: EmergencyEquipmentRecord[] = [];
  if (params.equipmentList && params.inspection.equipmentIdsInspected.length > 0) {
    for (const eq of params.equipmentList) {
      if (!params.inspection.equipmentIdsInspected.includes(eq.id)) continue;
      // Do NOT auto-certify equipment currently under maintenance
      if (eq.maintenanceStatus === 'Maintenance Required' || eq.maintenanceStatus === 'Under Maintenance') {
        continue;
      }
      updatedEquipmentList.push({
        ...eq,
        lastInspectionDate: today,
        nextInspectionDate: addDaysToDate(today, eq.inspectionIntervalDays || 30),
        status: 'Operational',
        maintenanceStatus: 'Normal',
        verifiedSafeAfterMaintenance: true,
        verifiedByUid: params.actor.uid,
        verifiedByName: params.actor.name,
        verifiedAt: now,
        inspectionHistory: [
          ...eq.inspectionHistory,
          {
            id: `eqlog_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            inspectionId: verifiedInspection.id,
            inspectionCode: verifiedInspection.inspectionCode,
            inspectionDate: today,
            result: 'Passed',
            inspectorUid: params.inspection.conductedByUid || params.actor.uid,
            inspectorName: params.inspection.conductedByName || params.actor.name,
            verifiedByUid: params.actor.uid,
            verifiedByName: params.actor.name,
            notes: `Verified in inspection ${verifiedInspection.inspectionCode}.`,
          },
        ],
        updatedAt: now,
      });
    }
  }

  return { verifiedInspection, updatedEquipmentList };
}

export function cancelFireSafetyInspection(params: {
  actor: EmergencyActorContext;
  inspection: FireSafetyInspectionRecord;
  reason: string;
  nowIso?: string;
}): FireSafetyInspectionRecord {
  assertActiveEmergencyActor(params.actor);
  assertStaffCanAccessEmergencyBranch(params.actor, params.inspection.branchId);
  if (!canRoleScheduleFireInspection(params.actor.role)) {
    throw new Error(`Permission denied: role "${params.actor.role}" cannot cancel fire safety inspections.`);
  }
  assertInspectionMutable(params.inspection);
  const cleanReason = assertNoUnnecessaryPatientPii(params.reason, 'Cancellation reason') || '';
  if (cleanReason.length < 4) {
    throw new Error('Cancellation reason is required (min 4 characters).');
  }
  const now = params.nowIso || new Date().toISOString();
  return {
    ...params.inspection,
    status: 'Cancelled',
    cancellationReason: cleanReason,
    immutableSnapshot: true,
    history: [
      ...params.inspection.history,
      buildAuditEntry({
        idPrefix: 'fsh',
        stage: 'Inspection Cancelled',
        status: 'Cancelled',
        actor: params.actor,
        timestamp: now,
        note: cleanReason,
      }),
    ],
    updatedAt: now,
  };
}

// ============================================================================
// 4. EMERGENCY INCIDENT REPORTING, DUPLICATE GUARD & ESCALATION WORKFLOW
// ============================================================================

export function checkDuplicateEmergencyIncident(params: {
  existingIncidents: EmergencyIncidentRecord[];
  branchId: string;
  department: string;
  roomOrLocation: string;
  category: EmergencyIncidentCategory;
  incidentDate: string;
  title: string;
}): { isDuplicate: boolean; duplicateIncident?: EmergencyIncidentRecord } {
  const normDept = params.department.trim().toLowerCase();
  const normLoc = params.roomOrLocation.trim().toLowerCase();
  const normTitle = params.title.trim().toLowerCase();

  for (const inc of params.existingIncidents) {
    if (inc.status === 'Closed') continue;
    if (
      inc.branchId === params.branchId &&
      inc.department.trim().toLowerCase() === normDept &&
      inc.roomOrLocation.trim().toLowerCase() === normLoc &&
      inc.category === params.category &&
      inc.incidentDate === params.incidentDate
    ) {
      return { isDuplicate: true, duplicateIncident: inc };
    }
    if (
      inc.branchId === params.branchId &&
      inc.category === params.category &&
      inc.incidentDate === params.incidentDate &&
      inc.title.trim().toLowerCase() === normTitle
    ) {
      return { isDuplicate: true, duplicateIncident: inc };
    }
  }
  return { isDuplicate: false };
}

export function reportEmergencyIncident(params: {
  actor: EmergencyActorContext;
  branchId: string;
  department: string;
  roomOrLocation: string;
  category: EmergencyIncidentCategory;
  incidentDate: string;
  incidentTime: string;
  severity: EmergencyIncidentSeverity;
  title: string;
  description: string;
  immediateResponse: string;
  peopleInvolvedOperationalSummary?: string;
  linkedEquipmentId?: string;
  attachmentStorageKeys?: string[];
  safetyCostPaise?: number;
  existingIncidents?: EmergencyIncidentRecord[];
  allowMultipleInSameRoom?: boolean;
  idempotencyKey?: string;
  nowIso?: string;
}): EmergencyIncidentRecord {
  assertActiveEmergencyActor(params.actor);
  const verifiedBranchId = assertStaffCanAccessEmergencyBranch(params.actor, params.branchId);

  if (
    !canRoleReportEmergencyIncident(params.actor.role, {
      department: params.department,
      roomOrLocation: params.roomOrLocation,
      title: params.title,
    })
  ) {
    if (params.actor.role === 'Pharmacist') {
      throw new Error(
        'Role scope denied: Pharmacist accounts may report pharmacy, dispensary, or medicine-store related safety incidents only.'
      );
    }
    throw new Error(`Permission denied: role "${params.actor.role}" is not authorized to report emergency incidents.`);
  }

  if (params.idempotencyKey && params.existingIncidents) {
    const existing = params.existingIncidents.find((i) => i.idempotencyKey === params.idempotencyKey);
    if (existing) return existing;
  }

  const cleanDept = (params.department || '').trim();
  const cleanLoc = (params.roomOrLocation || '').trim();
  const cleanTitle = assertNoUnnecessaryPatientPii(params.title, 'Incident title') || '';
  const cleanDesc = assertNoUnnecessaryPatientPii(params.description, 'Incident description') || '';
  const cleanImm = assertNoUnnecessaryPatientPii(params.immediateResponse, 'Immediate response') || '';
  const cleanPeople = assertNoUnnecessaryPatientPii(
    params.peopleInvolvedOperationalSummary,
    'Operational people involved summary'
  );

  if (!cleanDept || !cleanLoc || cleanTitle.length < 4 || cleanDesc.length < 5 || cleanImm.length < 4) {
    throw new Error('Department, room/location, title, description, and immediate response are required.');
  }

  const incidentDate = assertValidDateString(params.incidentDate, 'Incident date');
  const cleanTime = (params.incidentTime || '').trim();
  if (!/^\d{2}:\d{2}$/.test(cleanTime)) {
    throw new Error('Incident time must use HH:mm format.');
  }

  if (!params.allowMultipleInSameRoom && params.existingIncidents && params.existingIncidents.length > 0) {
    const dup = checkDuplicateEmergencyIncident({
      existingIncidents: params.existingIncidents,
      branchId: verifiedBranchId,
      department: cleanDept,
      roomOrLocation: cleanLoc,
      category: params.category,
      incidentDate,
      title: cleanTitle,
    });
    if (dup.isDuplicate && dup.duplicateIncident) {
      throw new Error(
        `Duplicate incident prevented: open incident ${dup.duplicateIncident.incidentCode} (${dup.duplicateIncident.status}) already exists for ${cleanDept} / ${cleanLoc} on ${incidentDate}.`
      );
    }
  }

  const validatedKeys = validateSecureSafetyAttachmentKeys(params.attachmentStorageKeys);
  const costPaise =
    params.safetyCostPaise !== undefined
      ? assertValidIntegerPaise(params.safetyCostPaise, 'Incident safety cost')
      : undefined;

  const now = params.nowIso || new Date().toISOString();
  const incidentCode = generateEmergencyCode(
    'EINC',
    (params.existingIncidents || []).map((i) => i.incidentCode),
    now
  );
  const id = sanitizeEmergencyId(`einc_${verifiedBranchId}_${incidentCode.toLowerCase()}`);

  const initialEscalationLevel: 1 | 2 | 3 =
    params.severity === 'Critical' ? 2 : 1;

  return {
    id,
    incidentCode,
    branchId: verifiedBranchId,
    department: cleanDept,
    roomOrLocation: cleanLoc,
    category: params.category,
    incidentDate,
    incidentTime: cleanTime,
    occurredAtIso: `${incidentDate}T${cleanTime}:00.000Z`,
    severity: params.severity,
    title: cleanTitle,
    description: cleanDesc,
    immediateResponse: cleanImm,
    ...(cleanPeople ? { peopleInvolvedOperationalSummary: cleanPeople } : {}),
    reportedByUid: params.actor.uid,
    reportedByName: params.actor.name,
    reportedByRole: params.actor.role,
    reportedAt: now,
    status: 'Reported',
    escalationLevel: initialEscalationLevel,
    responseActions: [
      {
        id: `era_${Date.now()}_1`,
        actionTaken: cleanImm,
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        actorRole: params.actor.role,
        timestamp: now,
        notes: 'Initial immediate response logged at reporting time.',
      },
    ],
    ...(params.linkedEquipmentId ? { linkedEquipmentId: params.linkedEquipmentId } : {}),
    linkedCorrectiveActionIds: [],
    ...(validatedKeys.length > 0 ? { attachmentStorageKeys: validatedKeys } : {}),
    ...(costPaise !== undefined ? { safetyCostPaise: costPaise } : {}),
    informationalNoAutoDispatchNotice: true,
    history: [
      buildAuditEntry({
        idPrefix: 'eih',
        stage: 'Incident Reported',
        status: 'Reported',
        actor: params.actor,
        timestamp: now,
        referenceId: incidentCode,
        note: `[${params.severity}] ${params.category} at ${cleanDept} / ${cleanLoc}: ${cleanTitle}`,
      }),
    ],
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
    createdAt: now,
    updatedAt: now,
  };
}

function assertIncidentMutable(incident: EmergencyIncidentRecord): void {
  if (incident.status === 'Closed') {
    throw new Error(`Incident ${incident.incidentCode} is Closed and immutable.`);
  }
}

export function transitionEmergencyIncident(params: {
  actor: EmergencyActorContext;
  incident: EmergencyIncidentRecord;
  nextStatus: EmergencyIncidentStatus;
  assignedResponderUid?: string;
  assignedResponderName?: string;
  assignedResponderRole?: StaffRole;
  escalationLevel?: 1 | 2 | 3;
  escalationContactNotifiedName?: string;
  responseActionTaken?: string;
  resolutionNotes?: string;
  safetyCostPaise?: number;
  nowIso?: string;
}): EmergencyIncidentRecord {
  assertActiveEmergencyActor(params.actor);
  assertStaffCanAccessEmergencyBranch(params.actor, params.incident.branchId);
  assertIncidentMutable(params.incident);

  const now = params.nowIso || new Date().toISOString();
  const current = params.incident.status;
  const target = params.nextStatus;

  const allowedTransitions: Record<EmergencyIncidentStatus, EmergencyIncidentStatus[]> = {
    Reported: ['Under Review', 'Response Active'],
    'Under Review': ['Response Active', 'Resolved'],
    'Response Active': ['Resolved'],
    Resolved: ['Closed', 'Response Active'],
    Closed: [],
  };

  if (target !== current && !allowedTransitions[current].includes(target)) {
    throw new Error(`Invalid incident lifecycle transition from "${current}" to "${target}".`);
  }

  if (target === 'Closed' && !canRoleCloseIncident(params.actor.role)) {
    throw new Error(`Permission denied: role "${params.actor.role}" is not authorized to close emergency incidents.`);
  }
  if (target === 'Resolved' && !canRoleManageIncidentLifecycle(params.actor.role)) {
    throw new Error(`Permission denied: role "${params.actor.role}" is not authorized to mark emergency incidents Resolved.`);
  }
  if ((target === 'Under Review' || target === 'Response Active') && !canRoleRespondToIncident(params.actor, params.incident)) {
    throw new Error(`Permission denied: role "${params.actor.role}" cannot manage incident response.`);
  }

  const cleanAction = assertNoUnnecessaryPatientPii(params.responseActionTaken, 'Response action');
  const cleanResolution = assertNoUnnecessaryPatientPii(params.resolutionNotes, 'Resolution notes');
  if (target === 'Resolved' && (!cleanResolution || cleanResolution.length < 5)) {
    throw new Error('Resolution notes (min 5 characters) are required to resolve an emergency incident.');
  }
  const costPaise =
    params.safetyCostPaise !== undefined
      ? assertValidIntegerPaise(params.safetyCostPaise, 'Incident safety cost')
      : params.incident.safetyCostPaise;

  const updatedResponseActions = [...params.incident.responseActions];
  if (cleanAction) {
    updatedResponseActions.push({
      id: `era_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      actionTaken: cleanAction,
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      timestamp: now,
    });
  }

  const nextEscalationLevel = params.escalationLevel || params.incident.escalationLevel;
  const escalated =
    params.escalationLevel !== undefined && params.escalationLevel > params.incident.escalationLevel;

  return {
    ...params.incident,
    status: target,
    ...(params.assignedResponderUid
      ? {
          assignedResponderUid: params.assignedResponderUid,
          assignedResponderName: params.assignedResponderName || params.assignedResponderUid,
          assignedResponderRole: params.assignedResponderRole || 'Admin',
          assignedAt: params.incident.assignedAt || now,
        }
      : {}),
    escalationLevel: nextEscalationLevel,
    ...(params.escalationContactNotifiedName?.trim()
      ? {
          escalationContactNotifiedName: params.escalationContactNotifiedName.trim(),
          escalatedAt: now,
        }
      : escalated
      ? { escalatedAt: now }
      : {}),
    ...(target === 'Response Active' && !params.incident.acknowledgedAt
      ? {
          acknowledgedByUid: params.actor.uid,
          acknowledgedByName: params.actor.name,
          acknowledgedAt: now,
        }
      : {}),
    responseActions: updatedResponseActions,
    ...(cleanResolution ? { resolutionNotes: cleanResolution } : {}),
    ...(target === 'Resolved'
      ? {
          resolvedByUid: params.actor.uid,
          resolvedByName: params.actor.name,
          resolvedAt: now,
        }
      : {}),
    ...(target === 'Closed'
      ? {
          closedByUid: params.actor.uid,
          closedByName: params.actor.name,
          closedByRole: params.actor.role,
          closedAt: now,
        }
      : {}),
    ...(costPaise !== undefined ? { safetyCostPaise: costPaise } : {}),
    history: [
      ...params.incident.history,
      buildAuditEntry({
        idPrefix: 'eih',
        stage: escalated ? `Escalated (Level ${nextEscalationLevel}) · ${target}` : `Status -> ${target}`,
        status: target,
        actor: params.actor,
        timestamp: now,
        note: cleanResolution || cleanAction || `Transitioned incident from ${current} to ${target}.`,
      }),
    ],
    updatedAt: now,
  };
}

// ============================================================================
// 5. EMERGENCY DRILLS & STAFF TRAINING RECORDS
// ============================================================================

export function scheduleEmergencyDrill(params: {
  actor: EmergencyActorContext;
  branchId: string;
  department: string;
  drillType: EmergencyDrillType;
  scenarioTitle: string;
  scenarioDescription: string;
  scheduledDate: string;
  scheduledTime: string;
  leadCoordinatorUid: string;
  leadCoordinatorName: string;
  participatingStaffUids: string[];
  participatingStaffNames: string[];
  assemblyPointUsed?: string;
  previousDrill?: EmergencyDrillRecord;
  existingDrills?: EmergencyDrillRecord[];
  idempotencyKey?: string;
  nowIso?: string;
}): EmergencyDrillRecord {
  assertActiveEmergencyActor(params.actor);
  if (!canRoleManageDrills(params.actor.role)) {
    throw new Error(`Permission denied: role "${params.actor.role}" cannot schedule emergency drills.`);
  }
  const verifiedBranchId = assertStaffCanAccessEmergencyBranch(params.actor, params.branchId);

  if (params.idempotencyKey && params.existingDrills) {
    const existing = params.existingDrills.find((d) => d.idempotencyKey === params.idempotencyKey);
    if (existing) return existing;
  }

  const cleanTitle = assertNoUnnecessaryPatientPii(params.scenarioTitle, 'Drill scenario title') || '';
  const cleanDesc = assertNoUnnecessaryPatientPii(params.scenarioDescription, 'Drill scenario description') || '';
  const cleanDept = (params.department || '').trim();
  if (cleanTitle.length < 4 || cleanDesc.length < 5 || !cleanDept) {
    throw new Error('Drill department, scenario title, and description are required.');
  }
  const scheduledDate = assertValidDateString(params.scheduledDate, 'Drill scheduled date');
  const cleanTime = (params.scheduledTime || '').trim();
  if (!/^\d{2}:\d{2}$/.test(cleanTime)) {
    throw new Error('Drill time must use HH:mm format.');
  }
  if (params.previousDrill && params.previousDrill.branchId !== verifiedBranchId) {
    throw new Error('Previous comparison drill must belong to the same clinic branch.');
  }

  const now = params.nowIso || new Date().toISOString();
  const drillCode = generateEmergencyCode(
    'EDRL',
    (params.existingDrills || []).map((d) => d.drillCode),
    now
  );
  const id = sanitizeEmergencyId(`edrl_${verifiedBranchId}_${drillCode.toLowerCase()}`);

  return {
    id,
    drillCode,
    branchId: verifiedBranchId,
    department: cleanDept,
    drillType: params.drillType,
    scenarioTitle: cleanTitle,
    scenarioDescription: cleanDesc,
    scheduledDate,
    scheduledTime: cleanTime,
    status: 'Scheduled',
    leadCoordinatorUid: params.leadCoordinatorUid.trim(),
    leadCoordinatorName: params.leadCoordinatorName.trim(),
    participatingStaffUids: Array.from(new Set(params.participatingStaffUids.filter(Boolean))),
    participatingStaffNames: Array.from(new Set(params.participatingStaffNames.filter(Boolean))),
    ...(params.assemblyPointUsed?.trim() ? { assemblyPointUsed: params.assemblyPointUsed.trim() } : {}),
    ...(params.previousDrill
      ? { previousDrillId: params.previousDrill.id, previousDrillCode: params.previousDrill.drillCode }
      : {}),
    linkedCorrectiveActionIds: [],
    internalTrainingOnlyNotice: true,
    history: [
      buildAuditEntry({
        idPrefix: 'edrh',
        stage: 'Drill Scheduled',
        status: 'Scheduled',
        actor: params.actor,
        timestamp: now,
        referenceId: drillCode,
        note: `${params.drillType} drill scheduled for ${scheduledDate} ${cleanTime}.`,
      }),
    ],
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
    createdAt: now,
    updatedAt: now,
  };
}

export function completeEmergencyDrill(params: {
  actor: EmergencyActorContext;
  drill: EmergencyDrillRecord;
  evacuationDurationMinutes?: number;
  observations: string;
  findingsSummary: string;
  improvementNotes?: string;
  participatingStaffUids?: string[];
  participatingStaffNames?: string[];
  previousDrill?: EmergencyDrillRecord;
  nowIso?: string;
}): EmergencyDrillRecord {
  assertActiveEmergencyActor(params.actor);
  assertStaffCanAccessEmergencyBranch(params.actor, params.drill.branchId);
  if (!canRoleManageDrills(params.actor.role)) {
    throw new Error(`Permission denied: role "${params.actor.role}" cannot finalize emergency drill results.`);
  }
  if (params.drill.status === 'Completed' || params.drill.status === 'Cancelled') {
    throw new Error(`Drill ${params.drill.drillCode} is already ${params.drill.status}.`);
  }

  const cleanObs = assertNoUnnecessaryPatientPii(params.observations, 'Drill observations') || '';
  const cleanFindings = assertNoUnnecessaryPatientPii(params.findingsSummary, 'Drill findings summary') || '';
  const cleanImprovements = assertNoUnnecessaryPatientPii(params.improvementNotes, 'Drill improvement notes');
  if (cleanObs.length < 4 || cleanFindings.length < 4) {
    throw new Error('Drill observations and findings summary are required upon completion.');
  }

  let comparisonNotes = params.drill.comparisonNotes;
  const baseline = params.previousDrill;
  if (
    baseline &&
    baseline.evacuationDurationMinutes !== undefined &&
    params.evacuationDurationMinutes !== undefined
  ) {
    const delta = params.evacuationDurationMinutes - baseline.evacuationDurationMinutes;
    const trend =
      delta < 0
        ? `${Math.abs(delta)} min faster than ${baseline.drillCode}`
        : delta > 0
        ? `${delta} min slower than ${baseline.drillCode}`
        : `Same evacuation duration as ${baseline.drillCode}`;
    comparisonNotes = `Compared with ${baseline.drillCode} (${baseline.scheduledDate}, ${baseline.evacuationDurationMinutes} min): ${trend}.`;
  } else if (baseline) {
    comparisonNotes = `Compared with prior drill ${baseline.drillCode} (${baseline.scheduledDate}).`;
  }

  const now = params.nowIso || new Date().toISOString();

  return {
    ...params.drill,
    status: 'Completed',
    completedAt: now,
    ...(params.evacuationDurationMinutes !== undefined
      ? { evacuationDurationMinutes: Math.max(0, Math.round(params.evacuationDurationMinutes)) }
      : {}),
    observations: cleanObs,
    findingsSummary: cleanFindings,
    ...(cleanImprovements ? { improvementNotes: cleanImprovements } : {}),
    ...(params.participatingStaffUids ? { participatingStaffUids: Array.from(new Set(params.participatingStaffUids)) } : {}),
    ...(params.participatingStaffNames ? { participatingStaffNames: Array.from(new Set(params.participatingStaffNames)) } : {}),
    ...(baseline ? { previousDrillId: baseline.id, previousDrillCode: baseline.drillCode } : {}),
    ...(comparisonNotes ? { comparisonNotes } : {}),
    history: [
      ...params.drill.history,
      buildAuditEntry({
        idPrefix: 'edrh',
        stage: 'Drill Completed',
        status: 'Completed',
        actor: params.actor,
        timestamp: now,
        note: `${cleanFindings}${comparisonNotes ? ` | ${comparisonNotes}` : ''}`,
      }),
    ],
    updatedAt: now,
  };
}

export function recordStaffSafetyTraining(params: {
  actor: EmergencyActorContext;
  branchId: string;
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  department: string;
  topicTitle: string;
  trainingCategory: StaffSafetyTrainingCategory;
  sessionDate: string;
  trainerName: string;
  deliveryMode: StaffSafetyTrainingRecord['deliveryMode'];
  completed?: boolean;
  notes?: string;
  linkedDrillId?: string;
  safetyExpensePaise?: number;
  existingRecords?: StaffSafetyTrainingRecord[];
  nowIso?: string;
}): StaffSafetyTrainingRecord {
  assertActiveEmergencyActor(params.actor);
  if (!canRoleManageStaffTraining(params.actor.role)) {
    throw new Error(`Permission denied: role "${params.actor.role}" cannot record staff emergency safety training.`);
  }
  const verifiedBranchId = assertStaffCanAccessEmergencyBranch(params.actor, params.branchId);

  const cleanTopic = assertNoUnnecessaryPatientPii(params.topicTitle, 'Training topic') || '';
  const cleanTrainer = (params.trainerName || '').trim();
  const cleanDept = (params.department || '').trim();
  if (cleanTopic.length < 4 || !cleanTrainer || !cleanDept || !params.staffUid.trim()) {
    throw new Error('Staff member, department, training topic, and trainer name are required.');
  }
  const sessionDate = assertValidDateString(params.sessionDate, 'Training session date');
  const expensePaise =
    params.safetyExpensePaise !== undefined
      ? assertValidIntegerPaise(params.safetyExpensePaise, 'Training expense')
      : undefined;
  const cleanNotes = assertNoUnnecessaryPatientPii(params.notes, 'Training notes');

  const now = params.nowIso || new Date().toISOString();
  const trainingCode = generateEmergencyCode(
    'ESTRN',
    (params.existingRecords || []).map((r) => r.trainingCode),
    now
  );
  const id = sanitizeEmergencyId(`estrn_${verifiedBranchId}_${trainingCode.toLowerCase()}`);

  return {
    id,
    trainingCode,
    branchId: verifiedBranchId,
    staffUid: params.staffUid.trim(),
    staffName: params.staffName.trim(),
    staffRole: params.staffRole,
    department: cleanDept,
    topicTitle: cleanTopic,
    trainingCategory: params.trainingCategory,
    sessionDate,
    trainerName: cleanTrainer,
    deliveryMode: params.deliveryMode,
    completed: params.completed !== false,
    acknowledgedByStaff: false,
    ...(cleanNotes ? { notes: cleanNotes } : {}),
    ...(params.linkedDrillId ? { linkedDrillId: params.linkedDrillId } : {}),
    ...(expensePaise !== undefined ? { safetyExpensePaise: expensePaise } : {}),
    internalTrainingOnlyNotice: true,
    recordedByUid: params.actor.uid,
    recordedByName: params.actor.name,
    createdAt: now,
    updatedAt: now,
  };
}

export function acknowledgeStaffSafetyTraining(params: {
  actor: EmergencyActorContext;
  record: StaffSafetyTrainingRecord;
  nowIso?: string;
}): StaffSafetyTrainingRecord {
  assertActiveEmergencyActor(params.actor);
  assertStaffCanAccessEmergencyBranch(params.actor, params.record.branchId);
  if (!canRoleAcknowledgeTraining(params.actor, params.record)) {
    throw new Error('Permission denied: only the assigned staff member or clinic Admin can acknowledge this training record.');
  }
  if (params.record.acknowledgedByStaff) {
    return params.record;
  }
  const now = params.nowIso || new Date().toISOString();
  return {
    ...params.record,
    acknowledgedByStaff: true,
    acknowledgedAt: now,
    updatedAt: now,
  };
}

// ============================================================================
// 6. CORRECTIVE ACTION MANAGEMENT & VERIFICATION
// ============================================================================

export function createCorrectiveAction(params: {
  actor: EmergencyActorContext;
  branchId: string;
  department: string;
  sourceType: SafetyCorrectiveActionSourceType;
  sourceId: string;
  sourceCode: string;
  title: string;
  description: string;
  priority: EmergencyIncidentSeverity;
  assignedToUid: string;
  assignedToName: string;
  assignedToRole: StaffRole;
  targetDate: string;
  existingActions?: SafetyCorrectiveActionRecord[];
  idempotencyKey?: string;
  nowIso?: string;
}): SafetyCorrectiveActionRecord {
  assertActiveEmergencyActor(params.actor);
  if (!canRoleManageCorrectiveActions(params.actor.role)) {
    throw new Error(`Permission denied: role "${params.actor.role}" cannot assign safety corrective actions.`);
  }
  const verifiedBranchId = assertStaffCanAccessEmergencyBranch(params.actor, params.branchId);

  if (params.idempotencyKey && params.existingActions) {
    const existing = params.existingActions.find((a) => a.idempotencyKey === params.idempotencyKey);
    if (existing) return existing;
  }

  const cleanTitle = assertNoUnnecessaryPatientPii(params.title, 'Corrective action title') || '';
  const cleanDesc = assertNoUnnecessaryPatientPii(params.description, 'Corrective action description') || '';
  const cleanDept = (params.department || '').trim();
  if (cleanTitle.length < 4 || cleanDesc.length < 5 || !cleanDept || !params.assignedToUid.trim()) {
    throw new Error('Corrective action requires title, description, department, and assigned staff member.');
  }
  const targetDate = assertValidDateString(params.targetDate, 'Target completion date');
  const now = params.nowIso || new Date().toISOString();

  const actionCode = generateEmergencyCode(
    'SCAP',
    (params.existingActions || []).map((a) => a.actionCode),
    now
  );
  const id = sanitizeEmergencyId(`scap_${verifiedBranchId}_${actionCode.toLowerCase()}`);

  return {
    id,
    actionCode,
    branchId: verifiedBranchId,
    department: cleanDept,
    sourceType: params.sourceType,
    sourceId: params.sourceId.trim(),
    sourceCode: params.sourceCode.trim(),
    title: cleanTitle,
    description: cleanDesc,
    priority: params.priority,
    assignedToUid: params.assignedToUid.trim(),
    assignedToName: params.assignedToName.trim(),
    assignedToRole: params.assignedToRole,
    targetDate,
    status: 'Pending',
    immutableClosed: false,
    history: [
      buildAuditEntry({
        idPrefix: 'scah',
        stage: 'Corrective Action Assigned',
        status: 'Pending',
        actor: params.actor,
        timestamp: now,
        referenceId: params.sourceCode,
        note: `Assigned to ${params.assignedToName} (due ${targetDate}) from ${params.sourceType} ${params.sourceCode}.`,
      }),
    ],
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
    createdAt: now,
    updatedAt: now,
  };
}

export function updateCorrectiveActionStatus(params: {
  actor: EmergencyActorContext;
  action: SafetyCorrectiveActionRecord;
  nextStatus: SafetyCorrectiveActionStatus;
  progressNotes?: string;
  completionSummary?: string;
  evidenceStorageKeys?: string[];
  verificationNotes?: string;
  nowIso?: string;
}): SafetyCorrectiveActionRecord {
  assertActiveEmergencyActor(params.actor);
  assertStaffCanAccessEmergencyBranch(params.actor, params.action.branchId);

  if (params.action.immutableClosed || params.action.status === 'Verified') {
    throw new Error(`Corrective action ${params.action.actionCode} is already Verified and immutable.`);
  }

  const current = params.action.status;
  const target = params.nextStatus;
  const allowed: Record<SafetyCorrectiveActionStatus, SafetyCorrectiveActionStatus[]> = {
    Pending: ['In Progress', 'Completed'],
    'In Progress': ['Completed'],
    Completed: ['Verified', 'In Progress'],
    Verified: [],
  };

  if (target !== current && !allowed[current].includes(target)) {
    throw new Error(`Invalid corrective action status transition from "${current}" to "${target}".`);
  }

  if (target === 'Verified') {
    if (!canRoleVerifyCorrectiveAction(params.actor.role)) {
      throw new Error(`Permission denied: role "${params.actor.role}" is not authorized to verify and close corrective actions.`);
    }
    if (current !== 'Completed') {
      throw new Error('Corrective action must be Completed before authorized verification.');
    }
  } else if (!canRoleUpdateCorrectiveActionProgress(params.actor, params.action)) {
    throw new Error(`Permission denied: role "${params.actor.role}" is not authorized to update this corrective action.`);
  }

  const cleanProgress = assertNoUnnecessaryPatientPii(params.progressNotes, 'Progress notes');
  const cleanCompletion = assertNoUnnecessaryPatientPii(params.completionSummary, 'Completion summary');
  const cleanVerification = assertNoUnnecessaryPatientPii(params.verificationNotes, 'Verification notes');
  const validatedEvidence = validateSecureSafetyAttachmentKeys(
    params.evidenceStorageKeys ?? params.action.evidenceStorageKeys
  );

  if (target === 'Completed' && (!cleanCompletion || cleanCompletion.length < 4)) {
    throw new Error('Completion summary is required when marking a corrective action Completed.');
  }

  const now = params.nowIso || new Date().toISOString();

  return {
    ...params.action,
    status: target,
    ...(cleanProgress ? { progressNotes: cleanProgress } : {}),
    ...(cleanCompletion ? { completionSummary: cleanCompletion } : {}),
    ...(validatedEvidence.length > 0 ? { evidenceStorageKeys: validatedEvidence } : {}),
    ...(target === 'Completed'
      ? {
          completedByUid: params.actor.uid,
          completedByName: params.actor.name,
          completedAt: now,
        }
      : {}),
    ...(target === 'Verified'
      ? {
          verifiedByUid: params.actor.uid,
          verifiedByName: params.actor.name,
          verifiedByRole: params.actor.role,
          verifiedAt: now,
          ...(cleanVerification ? { verificationNotes: cleanVerification } : {}),
          immutableClosed: true,
        }
      : {}),
    history: [
      ...params.action.history,
      buildAuditEntry({
        idPrefix: 'scah',
        stage: target === 'Verified' ? 'Verified & Closed' : `Status -> ${target}`,
        status: target,
        actor: params.actor,
        timestamp: now,
        note: cleanVerification || cleanCompletion || cleanProgress || `Transitioned from ${current} to ${target}.`,
      }),
    ],
    updatedAt: now,
  };
}

// ============================================================================
// 7. ZERO-PII BRANCH-FILTERED DASHBOARD & METRICS AGGREGATION
// ============================================================================

export function computeEmergencySafetyDashboardMetrics(params: {
  branchId?: string;
  inspections: FireSafetyInspectionRecord[];
  equipment: EmergencyEquipmentRecord[];
  incidents: EmergencyIncidentRecord[];
  drills: EmergencyDrillRecord[];
  trainingRecords: StaffSafetyTrainingRecord[];
  correctiveActions: SafetyCorrectiveActionRecord[];
  todayDate?: string;
}): EmergencySafetyDashboardMetrics {
  const scope = params.branchId && params.branchId !== 'all' ? params.branchId : 'all';
  const today = params.todayDate || new Date().toISOString().slice(0, 10);

  const inScope = <T extends { branchId: string }>(items: T[]): T[] =>
    scope === 'all' ? items : items.filter((item) => item.branchId === scope);

  const scopedInspections = inScope(params.inspections);
  const scopedEquipment = inScope(params.equipment);
  const scopedIncidents = inScope(params.incidents);
  const scopedDrills = inScope(params.drills);
  const scopedTraining = inScope(params.trainingRecords);
  const scopedActions = inScope(params.correctiveActions);

  const upcomingInspectionsCount = scopedInspections.filter(
    (i) => (i.status === 'Scheduled' || i.status === 'In Progress') && i.scheduledDate >= today
  ).length;
  const overdueInspectionsCount = scopedInspections.filter(
    (i) => (i.status === 'Scheduled' || i.status === 'In Progress') && i.scheduledDate < today
  ).length;
  const completedInspectionsCount = scopedInspections.filter(
    (i) => i.status === 'Completed' && i.verifiedPassed
  ).length;
  const failedInspectionsCount = scopedInspections.filter((i) => i.status === 'Failed').length;

  let equipmentOverdueCount = 0;
  let equipmentAttentionCount = 0;
  for (const eq of scopedEquipment) {
    const eff = computeEffectiveEquipmentStatus(eq, today);
    if (eff === 'Overdue') equipmentOverdueCount += 1;
    if (eff !== 'Operational') equipmentAttentionCount += 1;
  }

  const openIncidents = scopedIncidents.filter((inc) => inc.status !== 'Closed' && inc.status !== 'Resolved');
  const criticalOrHighOpenIncidentsCount = openIncidents.filter(
    (inc) => inc.severity === 'Critical' || inc.severity === 'High'
  ).length;

  const pendingCorrectiveActionsCount = scopedActions.filter((a) => a.status !== 'Verified').length;
  const overdueCorrectiveActionsCount = scopedActions.filter(
    (a) => a.status !== 'Verified' && a.targetDate < today
  ).length;
  const verifiedCorrectiveActionsCount = scopedActions.filter((a) => a.status === 'Verified').length;

  const scheduledDrillsCount = scopedDrills.filter(
    (d) => d.status === 'Scheduled' || d.status === 'In Progress'
  ).length;
  const completedDrills = scopedDrills.filter((d) => d.status === 'Completed');
  const drillParticipationCount = completedDrills.reduce(
    (sum, d) => sum + (d.participatingStaffUids?.length || 0),
    0
  );

  const totalTrainingRecordsCount = scopedTraining.length;
  const acknowledgedTrainingCount = scopedTraining.filter((t) => t.acknowledgedByStaff).length;
  const trainingAcknowledgementRatePct =
    totalTrainingRecordsCount > 0
      ? Math.round((acknowledgedTrainingCount / totalTrainingRecordsCount) * 100)
      : 0;

  let ackSumMin = 0;
  let ackCount = 0;
  let resSumMin = 0;
  let resCount = 0;
  for (const inc of scopedIncidents) {
    const reportedMs = Date.parse(inc.reportedAt || inc.occurredAtIso);
    if (Number.isFinite(reportedMs)) {
      if (inc.acknowledgedAt) {
        const ackMs = Date.parse(inc.acknowledgedAt);
        if (Number.isFinite(ackMs) && ackMs >= reportedMs) {
          ackSumMin += (ackMs - reportedMs) / 60000;
          ackCount += 1;
        }
      }
      if (inc.resolvedAt) {
        const resMs = Date.parse(inc.resolvedAt);
        if (Number.isFinite(resMs) && resMs >= reportedMs) {
          resSumMin += (resMs - reportedMs) / 60000;
          resCount += 1;
        }
      }
    }
  }

  const categoryCounts = new Map<EmergencyIncidentCategory, number>();
  for (const cat of EMERGENCY_INCIDENT_CATEGORIES) categoryCounts.set(cat, 0);
  const severityCounts = new Map<EmergencyIncidentSeverity, number>();
  for (const sev of EMERGENCY_INCIDENT_SEVERITIES) severityCounts.set(sev, 0);

  let totalSafetyExpensePaise = 0;
  for (const inc of scopedIncidents) {
    categoryCounts.set(inc.category, (categoryCounts.get(inc.category) || 0) + 1);
    severityCounts.set(inc.severity, (severityCounts.get(inc.severity) || 0) + 1);
    if (typeof inc.safetyCostPaise === 'number' && Number.isInteger(inc.safetyCostPaise)) {
      totalSafetyExpensePaise += inc.safetyCostPaise;
    }
  }
  for (const tr of scopedTraining) {
    if (typeof tr.safetyExpensePaise === 'number' && Number.isInteger(tr.safetyExpensePaise)) {
      totalSafetyExpensePaise += tr.safetyExpensePaise;
    }
  }

  return {
    branchScope: scope,
    upcomingInspectionsCount,
    overdueInspectionsCount,
    completedInspectionsCount,
    failedInspectionsCount,
    equipmentTotalCount: scopedEquipment.length,
    equipmentAttentionCount,
    equipmentOverdueCount,
    openIncidentsCount: openIncidents.length,
    criticalOrHighOpenIncidentsCount,
    totalIncidentsCount: scopedIncidents.length,
    pendingCorrectiveActionsCount,
    overdueCorrectiveActionsCount,
    verifiedCorrectiveActionsCount,
    scheduledDrillsCount,
    completedDrillsCount: completedDrills.length,
    drillParticipationCount,
    totalTrainingRecordsCount,
    acknowledgedTrainingCount,
    trainingAcknowledgementRatePct,
    averageIncidentAckMinutes: ackCount > 0 ? Math.round(ackSumMin / ackCount) : null,
    averageIncidentResolutionMinutes: resCount > 0 ? Math.round(resSumMin / resCount) : null,
    incidentsByCategory: Array.from(categoryCounts.entries())
      .map(([category, count]) => ({ category, count }))
      .filter((x) => x.count > 0),
    incidentsBySeverity: Array.from(severityCounts.entries()).map(([severity, count]) => ({
      severity,
      count,
    })),
    totalSafetyExpensePaise,
  };
}
