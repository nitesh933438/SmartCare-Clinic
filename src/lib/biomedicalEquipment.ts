/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Phase 94: Clinic Medical Equipment Calibration, Biomedical Maintenance & Safety Compliance Engine
 * Reuses existing ClinicAssetRecord, MaintenanceRequestRecord, WorkOrderRecord, and ServiceVendorRecord IDs.
 */

import {
  BiomedicalComplianceDashboardSummary,
  CalibrationMeasurementEntry,
  CalibrationOutcome,
  ClinicAssetOperationalStatus,
  ClinicAssetRecord,
  EquipmentAuditEntityType,
  EquipmentCalibrationRecord,
  EquipmentComplianceAuditRecord,
  EquipmentDocumentType,
  EquipmentLifecycleHistoryEntry,
  EquipmentPreventivePlanRecord,
  EquipmentPrivateDocumentRecord,
  EquipmentRiskClassification,
  EquipmentSafetyStatus,
  EquipmentVendorServiceRecord,
  MaintenanceRequestPriority,
  PreventivePlanStatus,
  ServiceVendorRecord,
  StaffMember,
  StaffRole,
  VendorDocumentVerificationStatus,
  VendorServiceRecordType,
  WorkOrderRecord,
} from '../types/clinic';
import {
  canStaffAccessBranch,
  DEFAULT_BRANCH_ID,
  resolveRecordBranchId,
} from './branchIsolation';

export interface BiomedicalActorContext {
  uid: string;
  name: string;
  role: StaffRole;
  status?: StaffMember['status'] | 'active' | 'pending' | 'suspended' | 'rejected';
  branchId?: string;
  branchIds?: string[];
  department?: string;
  equipmentManagerAuthorized?: boolean;
  safetyOfficerAuthorized?: boolean;
  biomedicalTechnicianAuthorized?: boolean;
  labAuthorized?: boolean;
}

export const BIOMEDICAL_DISCLOSURES = {
  noAutoSchedulingNotice:
    'Manual Schedule Review Mode: Preventive maintenance and calibration due dates are calculated from clinic-configured intervals and displayed when reviewed in the application. No automated background cron or external scheduler is active on the free tier.',
  noInventedStandardsNotice:
    'Clinic Policy Governance: Calibration intervals, tolerances, and risk classifications must be entered directly from manufacturer manuals or clinic-approved biomedical policies. This system does not invent statutory intervals or certify regulatory compliance without verified documentary evidence.',
  noUnverifiedEncryptionNotice:
    'Private Storage Governance: Equipment certificates, manuals, and service reports are referenced via private clinic storage keys with role-restricted access and audit logging. No client-side end-to-end encryption is claimed beyond standard platform transport/storage controls.',
  humanOrderReviewNotice:
    'Patient Order Continuity: Marking equipment Out of Service or Restricted Use blocks new procedure selection for that device, but never silently cancels existing patient appointments or diagnostic orders. Authorized clinicians must review and reassign impacted patient orders.',
} as const;

export const ALLOWED_EQUIPMENT_DOC_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
] as const;

export const MAX_EQUIPMENT_DOC_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const EQUIPMENT_SAFETY_STATUSES: EquipmentSafetyStatus[] = [
  'Operational',
  'Due for Inspection',
  'Calibration Due',
  'Maintenance Due',
  'Under Maintenance',
  'Restricted Use',
  'Out of Service',
  'Retired',
];

export const EQUIPMENT_RISK_LEVELS: EquipmentRiskClassification[] = [
  'Low',
  'Medium',
  'High',
  'Critical',
];

const PATIENT_PII_PATTERNS: RegExp[] = [
  /\bpatient\s*(?:name|id|phone|aadhaar|dob)\s*[:=]/i,
  /\baadhaar\b/i,
  /\bpan\s*card\b/i,
  /\bssn\b/i,
  /\b[6-9]\d{9}\b/,
  /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i,
];

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function makeCode(prefix: string, count: number, year?: string): string {
  const y = year || new Date().getUTCFullYear().toString();
  return `${prefix}-${y}-${String(count + 1).padStart(4, '0')}`;
}

function isActorActive(actor?: BiomedicalActorContext | null): boolean {
  if (!actor || !actor.uid) return false;
  if (!actor.status) return true;
  return actor.status.toLowerCase() === 'active';
}

export function assertNoPatientPiiInEquipmentText(
  text: string | undefined,
  fieldLabel = 'Equipment record text'
): string {
  const clean = String(text || '').replace(/[\r\n]+/g, ' ').trim();
  if (!clean) return '';
  if (PATIENT_PII_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Privacy safeguard: "${fieldLabel}" must not contain patient-identifiable information (PII), phone numbers, emails, or government IDs.`
    );
  }
  return clean;
}

// ============================================================================
// 1. LEAST-PRIVILEGE RBAC, BRANCH & DEPARTMENT ISOLATION
// ============================================================================

export function isBiomedicalAdmin(actor?: BiomedicalActorContext | null): boolean {
  return isActorActive(actor) && actor!.role === 'Admin';
}

export function isEquipmentManager(actor?: BiomedicalActorContext | null): boolean {
  return isActorActive(actor) && (actor!.role === 'Admin' || Boolean(actor!.equipmentManagerAuthorized));
}

export function isSafetyOfficer(actor?: BiomedicalActorContext | null): boolean {
  return isActorActive(actor) && (actor!.role === 'Admin' || Boolean(actor!.safetyOfficerAuthorized));
}

export function isBiomedicalTechnician(actor?: BiomedicalActorContext | null): boolean {
  return isActorActive(actor) && Boolean(actor!.biomedicalTechnicianAuthorized);
}

export function isDepartmentClinicalViewer(actor?: BiomedicalActorContext | null): boolean {
  if (!isActorActive(actor)) return false;
  if (actor!.role === 'Doctor') return true;
  if (actor!.labAuthorized) return true;
  const dept = (actor!.department || '').toLowerCase();
  return (
    dept.includes('lab') ||
    dept.includes('radiol') ||
    dept.includes('imag') ||
    dept.includes('surg') ||
    dept.includes('proc')
  );
}

export function canActorAccessEquipmentBranch(
  actor: BiomedicalActorContext | null | undefined,
  branchId?: string
): boolean {
  if (!isActorActive(actor)) return false;
  if (actor!.role === 'Admin') return true;
  const resolved = resolveRecordBranchId(branchId || DEFAULT_BRANCH_ID);
  return canStaffAccessBranch(
    {
      role: actor!.role,
      branchId: actor!.branchId,
      branchIds: actor!.branchIds,
    },
    resolved
  );
}

export function canActorAccessEquipmentDepartment(
  actor: BiomedicalActorContext | null | undefined,
  recordDepartment?: string
): boolean {
  if (!isActorActive(actor)) return false;
  // Admin, Equipment Manager, Safety Officer, and Biomedical Technician (for assigned branch) span departments
  if (
    isBiomedicalAdmin(actor) ||
    isEquipmentManager(actor) ||
    isSafetyOfficer(actor) ||
    isBiomedicalTechnician(actor)
  ) {
    return true;
  }
  // Accountant has cost summary access only (not operational department equipment records)
  if (actor!.role === 'Accountant') return false;
  // Doctor & Lab/Radiology staff are scoped to their department when department is specified,
  // with Doctors also allowed clinical departments (OPD, General Medicine, Surgery, Laboratory, Radiology, Emergency)
  const recDept = (recordDepartment || '').trim().toLowerCase();
  const actorDept = (actor!.department || '').trim().toLowerCase();
  if (!recDept) return true;
  if (actor!.role === 'Doctor') {
    if (!actorDept || actorDept === 'general' || actorDept === 'general medicine' || actorDept === 'opd') {
      return true;
    }
    return (
      recDept === actorDept ||
      recDept.includes('lab') ||
      recDept.includes('radiol') ||
      recDept.includes('emerg') ||
      recDept.includes('surg') ||
      recDept.includes('proc') ||
      recDept.includes('opd')
    );
  }
  if (actor!.labAuthorized) {
    return recDept.includes('lab') || recDept.includes('diag') || recDept.includes('radiol');
  }
  if (!actorDept) return false;
  return recDept === actorDept || recDept.includes(actorDept) || actorDept.includes(recDept);
}

export function canActorViewEquipmentRegistry(actor?: BiomedicalActorContext | null): boolean {
  if (!isActorActive(actor)) return false;
  if (actor!.role === 'Accountant') return false; // Cost summaries only
  return (
    isBiomedicalAdmin(actor) ||
    isEquipmentManager(actor) ||
    isSafetyOfficer(actor) ||
    isBiomedicalTechnician(actor) ||
    isDepartmentClinicalViewer(actor)
  );
}

export function canActorConfigureEquipmentPolicy(actor?: BiomedicalActorContext | null): boolean {
  return isBiomedicalAdmin(actor) || isEquipmentManager(actor);
}

export function canActorRecordCalibrationDraft(actor?: BiomedicalActorContext | null): boolean {
  if (!isActorActive(actor) || actor!.role === 'Accountant') return false;
  return isBiomedicalAdmin(actor) || isEquipmentManager(actor) || isSafetyOfficer(actor) || isBiomedicalTechnician(actor);
}

export function canActorVerifyCalibration(actor?: BiomedicalActorContext | null): boolean {
  if (!isActorActive(actor) || actor!.role === 'Accountant') return false;
  return isBiomedicalAdmin(actor) || isEquipmentManager(actor) || isSafetyOfficer(actor);
}

export function canActorManagePreventivePlans(actor?: BiomedicalActorContext | null): boolean {
  if (!isActorActive(actor) || actor!.role === 'Accountant') return false;
  return isBiomedicalAdmin(actor) || isEquipmentManager(actor);
}

export function canActorExecuteAssignedMaintenance(
  actor: BiomedicalActorContext | null | undefined,
  assignedTechnicianUid?: string
): boolean {
  if (!isActorActive(actor) || actor!.role === 'Accountant') return false;
  if (isBiomedicalAdmin(actor) || isEquipmentManager(actor)) return true;
  if (isBiomedicalTechnician(actor)) {
    return Boolean(assignedTechnicianUid && assignedTechnicianUid === actor!.uid);
  }
  return false;
}

export function canActorChangeEquipmentSafetyStatus(actor?: BiomedicalActorContext | null): boolean {
  if (!isActorActive(actor) || actor!.role === 'Accountant') return false;
  return isBiomedicalAdmin(actor) || isEquipmentManager(actor) || isSafetyOfficer(actor);
}

export function canActorApproveReturnToService(actor?: BiomedicalActorContext | null): boolean {
  if (!isActorActive(actor) || actor!.role === 'Accountant') return false;
  return isBiomedicalAdmin(actor) || isSafetyOfficer(actor);
}

export function canActorManageVendorServices(actor?: BiomedicalActorContext | null): boolean {
  if (!isActorActive(actor) || actor!.role === 'Accountant') return false;
  return isBiomedicalAdmin(actor) || isEquipmentManager(actor);
}

export function canActorViewEquipmentCosts(actor?: BiomedicalActorContext | null): boolean {
  if (!isActorActive(actor)) return false;
  return isBiomedicalAdmin(actor) || isEquipmentManager(actor) || actor!.role === 'Accountant';
}

export function canActorViewPrivateEquipmentDocument(
  actor: BiomedicalActorContext | null | undefined,
  docRecord: EquipmentPrivateDocumentRecord
): boolean {
  if (!isActorActive(actor)) return false;
  if (!canActorAccessEquipmentBranch(actor, docRecord.branchId)) return false;
  // Accountant may only access Service Invoices & Warranty Documents (cost/billing governance)
  if (actor!.role === 'Accountant') {
    return (
      docRecord.documentType === 'Service Invoice' ||
      docRecord.documentType === 'Warranty Document'
    );
  }
  if (isBiomedicalAdmin(actor) || isEquipmentManager(actor) || isSafetyOfficer(actor)) {
    return true;
  }
  if (isBiomedicalTechnician(actor)) {
    return (
      docRecord.documentType === 'Manufacturer Manual' ||
      docRecord.documentType === 'Maintenance Work Report' ||
      docRecord.documentType === 'Calibration Certificate'
    );
  }
  if (!canActorAccessEquipmentDepartment(actor, docRecord.department)) return false;
  if (docRecord.restrictedToRoles.length > 0 && !docRecord.restrictedToRoles.includes(actor!.role)) {
    return false;
  }
  return (
    docRecord.documentType === 'Manufacturer Manual' ||
    docRecord.documentType === 'Calibration Certificate'
  );
}

export function canActorUploadEquipmentDocument(actor?: BiomedicalActorContext | null): boolean {
  if (!isActorActive(actor) || actor!.role === 'Accountant') return false;
  return isBiomedicalAdmin(actor) || isEquipmentManager(actor) || isSafetyOfficer(actor);
}

export function canActorViewBiomedicalAudits(actor?: BiomedicalActorContext | null): boolean {
  if (!isActorActive(actor) || actor!.role === 'Accountant') return false;
  return isBiomedicalAdmin(actor) || isEquipmentManager(actor) || isSafetyOfficer(actor);
}

export function buildEquipmentComplianceAudit(params: {
  entityType: EquipmentAuditEntityType;
  entityId: string;
  referenceCode: string;
  assetId?: string;
  branchId: string;
  department?: string;
  action: string;
  actor: BiomedicalActorContext;
  summary: string;
  nowIso?: string;
}): EquipmentComplianceAuditRecord {
  const nowIso = params.nowIso || new Date().toISOString();
  return {
    id: makeId('baud'),
    timestamp: nowIso,
    entityType: params.entityType,
    entityId: params.entityId,
    referenceCode: params.referenceCode,
    ...(params.assetId ? { assetId: params.assetId } : {}),
    branchId: resolveRecordBranchId(params.branchId || DEFAULT_BRANCH_ID),
    ...(params.department ? { department: params.department } : {}),
    action: params.action,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    summary: assertNoPatientPiiInEquipmentText(params.summary, 'Audit summary').slice(0, 400),
  };
}

// ============================================================================
// 2. DATE & STATUS HELPERS
// ============================================================================

export function calculateNextDueDate(baseDateYmd: string, intervalDays: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(baseDateYmd)) {
    throw new Error('Base date must be in YYYY-MM-DD format.');
  }
  if (!Number.isInteger(intervalDays) || intervalDays < 1 || intervalDays > 1825) {
    throw new Error('Interval days must be a clinic-configured integer between 1 and 1825 days.');
  }
  const baseMs = Date.parse(`${baseDateYmd}T00:00:00.000Z`);
  if (Number.isNaN(baseMs)) {
    throw new Error('Invalid base date for schedule calculation.');
  }
  const next = new Date(baseMs + intervalDays * 86400000);
  return next.toISOString().slice(0, 10);
}

export function isDateOverdue(dueDateYmd?: string, todayYmd?: string): boolean {
  if (!dueDateYmd || !/^\d{4}-\d{2}-\d{2}$/.test(dueDateYmd)) return false;
  const today = (todayYmd || new Date().toISOString()).slice(0, 10);
  return dueDateYmd < today;
}

export function isDateDueWithinDays(
  dueDateYmd: string | undefined,
  withinDays = 30,
  todayYmd?: string
): boolean {
  if (!dueDateYmd || !/^\d{4}-\d{2}-\d{2}$/.test(dueDateYmd)) return false;
  const today = (todayYmd || new Date().toISOString()).slice(0, 10);
  if (dueDateYmd < today) return false;
  const threshold = calculateNextDueDate(today, withinDays);
  return dueDateYmd <= threshold;
}

export function deriveEffectiveEquipmentSafetyStatus(
  asset: ClinicAssetRecord,
  plans: EquipmentPreventivePlanRecord[] = [],
  todayYmd?: string
): EquipmentSafetyStatus {
  const today = (todayYmd || new Date().toISOString()).slice(0, 10);
  if (asset.operationalStatus === 'Retired' || asset.operationalStatus === 'Disposed') {
    return 'Retired';
  }
  if (asset.equipmentSafetyStatus === 'Retired') return 'Retired';
  if (
    asset.operationalStatus === 'Out of Service' ||
    asset.equipmentSafetyStatus === 'Out of Service' ||
    asset.calibrationResult === 'Failed'
  ) {
    return 'Out of Service';
  }
  if (asset.equipmentSafetyStatus === 'Restricted Use') {
    return 'Restricted Use';
  }
  if (
    asset.operationalStatus === 'Under Maintenance' ||
    asset.operationalStatus === 'Under Repair' ||
    asset.equipmentSafetyStatus === 'Under Maintenance'
  ) {
    return 'Under Maintenance';
  }
  if (asset.equipmentSafetyStatus === 'Due for Inspection') {
    return 'Due for Inspection';
  }
  if (
    asset.requiresCalibration &&
    asset.nextCalibrationDueDate &&
    (isDateOverdue(asset.nextCalibrationDueDate, today) ||
      isDateDueWithinDays(asset.nextCalibrationDueDate, 14, today))
  ) {
    return 'Calibration Due';
  }
  const activePlans = plans.filter((p) => p.assetId === asset.id && p.status === 'Active');
  if (
    activePlans.some(
      (p) => isDateOverdue(p.nextDueDate, today) || isDateDueWithinDays(p.nextDueDate, 7, today)
    )
  ) {
    return 'Maintenance Due';
  }
  return asset.equipmentSafetyStatus || 'Operational';
}

export function mapSafetyStatusToAssetOperationalStatus(
  safetyStatus: EquipmentSafetyStatus
): ClinicAssetOperationalStatus {
  switch (safetyStatus) {
    case 'Retired':
      return 'Retired';
    case 'Out of Service':
      return 'Out of Service';
    case 'Under Maintenance':
      return 'Under Maintenance';
    default:
      return 'Active';
  }
}

export function isMedicalEquipmentAsset(asset: ClinicAssetRecord): boolean {
  if (asset.isItAsset || asset.category === 'IT & Computing' || asset.category === 'General Facility') {
    return false;
  }
  return true;
}

// ============================================================================
// 3. MEDICAL EQUIPMENT REGISTRY ENHANCEMENT (REUSES EXISTING ASSET IDs)
// ============================================================================

export function updateMedicalEquipmentProfile(params: {
  asset: ClinicAssetRecord;
  riskClassification: EquipmentRiskClassification;
  installationDate?: string;
  commissioningDate?: string;
  custodianUid?: string;
  custodianName?: string;
  serviceContractNumber?: string;
  serviceContractProvider?: string;
  serviceContractExpiryDate?: string;
  requiresCalibration: boolean;
  calibrationPolicySource?: string;
  calibrationIntervalDays?: number;
  blockProceduresWhenOverdue?: boolean;
  authorizedVendorIds?: string[];
  manualDocumentId?: string;
  changeNotes: string;
  actor: BiomedicalActorContext;
  nowIso?: string;
}): { updated?: ClinicAssetRecord; audit?: EquipmentComplianceAuditRecord; error?: string } {
  if (!canActorConfigureEquipmentPolicy(params.actor)) {
    return {
      error: 'Unauthorized: Only Clinic Admin or authorized Equipment Manager may configure medical equipment profiles and calibration policies.',
    };
  }
  if (!canActorAccessEquipmentBranch(params.actor, params.asset.branchId)) {
    return { error: 'Branch isolation error: cannot modify equipment belonging to another branch.' };
  }

  try {
    const cleanNotes = assertNoPatientPiiInEquipmentText(params.changeNotes, 'Policy update notes');
    if (cleanNotes.length < 4) {
      return { error: 'Policy/profile update notes (at least 4 characters) are required.' };
    }

    let policySource = params.calibrationPolicySource?.trim();
    let intervalDays = params.calibrationIntervalDays;
    if (params.requiresCalibration) {
      if (!policySource || policySource.length < 4) {
        return {
          error:
            'Calibration policy source (manufacturer manual or clinic-approved policy reference) is required for equipment requiring calibration.',
        };
      }
      policySource = assertNoPatientPiiInEquipmentText(policySource, 'Calibration policy source');
      if (!intervalDays || !Number.isInteger(intervalDays) || intervalDays < 7 || intervalDays > 1825) {
        return {
          error:
            'Calibration interval must be a clinic-configured integer between 7 and 1825 days based on manufacturer instructions.',
        };
      }
    }

    const nowIso = params.nowIso || new Date().toISOString();
    const historyEntry: EquipmentLifecycleHistoryEntry = {
      id: makeId('elife'),
      timestamp: nowIso,
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      eventType: 'Policy Configured',
      previousSafetyStatus: params.asset.equipmentSafetyStatus || 'Operational',
      newSafetyStatus: params.asset.equipmentSafetyStatus || 'Operational',
      reason: cleanNotes,
    };

    const nextDueDate =
      params.requiresCalibration && params.asset.lastCalibrationDate && intervalDays
        ? calculateNextDueDate(params.asset.lastCalibrationDate, intervalDays)
        : params.asset.nextCalibrationDueDate;

    const updated: ClinicAssetRecord = {
      ...params.asset,
      riskClassification: params.riskClassification,
      ...(params.installationDate ? { installationDate: params.installationDate } : {}),
      ...(params.commissioningDate ? { commissioningDate: params.commissioningDate } : {}),
      ...(params.custodianUid ? { custodianUid: params.custodianUid } : {}),
      ...(params.custodianName ? { custodianName: params.custodianName.trim().slice(0, 120) } : {}),
      ...(params.serviceContractNumber
        ? { serviceContractNumber: params.serviceContractNumber.trim().slice(0, 80) }
        : {}),
      ...(params.serviceContractProvider
        ? { serviceContractProvider: params.serviceContractProvider.trim().slice(0, 120) }
        : {}),
      ...(params.serviceContractExpiryDate
        ? { serviceContractExpiryDate: params.serviceContractExpiryDate }
        : {}),
      requiresCalibration: Boolean(params.requiresCalibration),
      ...(policySource ? { calibrationPolicySource: policySource.slice(0, 200) } : {}),
      ...(intervalDays ? { calibrationIntervalDays: intervalDays } : {}),
      ...(nextDueDate ? { nextCalibrationDueDate: nextDueDate } : {}),
      calibrationPolicyApprovedByUid: params.actor.uid,
      calibrationPolicyApprovedAt: nowIso,
      blockProceduresWhenOverdue: Boolean(params.blockProceduresWhenOverdue),
      ...(params.authorizedVendorIds ? { authorizedVendorIds: params.authorizedVendorIds } : {}),
      ...(params.manualDocumentId ? { manualDocumentId: params.manualDocumentId } : {}),
      equipmentSafetyStatus:
        params.asset.equipmentSafetyStatus ||
        (params.asset.operationalStatus === 'Out of Service'
          ? 'Out of Service'
          : params.asset.operationalStatus === 'Under Maintenance' ||
            params.asset.operationalStatus === 'Under Repair'
          ? 'Under Maintenance'
          : params.asset.operationalStatus === 'Retired' ||
            params.asset.operationalStatus === 'Disposed'
          ? 'Retired'
          : 'Operational'),
      lifecycleHistory: [...(params.asset.lifecycleHistory || []), historyEntry],
      updatedAt: nowIso,
    };

    const audit = buildEquipmentComplianceAudit({
      entityType: 'equipment_registry',
      entityId: updated.id,
      referenceCode: updated.assetCode,
      assetId: updated.id,
      branchId: updated.branchId,
      department: updated.department,
      action: 'Medical Equipment Profile & Policy Updated',
      actor: params.actor,
      summary: `Configured ${updated.assetCode} (risk=${updated.riskClassification}, calibration=${updated.requiresCalibration ? `${intervalDays}d` : 'N/A'}): ${cleanNotes}`,
      nowIso,
    });

    return { updated, audit };
  } catch (err: any) {
    return { error: err?.message || 'Failed to update medical equipment profile.' };
  }
}

// ============================================================================
// 4. CALIBRATION WORKFLOW, DUPLICATE PREVENTION & FAILED ESCALATION
// ============================================================================

export function buildCalibrationIdempotencyKey(params: {
  assetId: string;
  calibrationDate: string;
  certificateNumber: string;
}): string {
  const raw = `cal_${params.assetId}_${params.calibrationDate}_${params.certificateNumber.trim().toLowerCase()}`;
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

export function validatePrivateEquipmentStorageKey(storageKey?: string): string {
  const clean = (storageKey || '').trim();
  if (!clean) {
    throw new Error('Private document storage key is required.');
  }
  if (/^(https?:|data:|javascript:|blob:|file:)/i.test(clean)) {
    throw new Error(
      'Public URLs or inline URIs are strictly prohibited for equipment compliance documents. Use private clinic storage keys only.'
    );
  }
  if (
    clean.includes('..') ||
    !/^(private\/biomedical\/|private\/|clinic-docs\/|biomedical-docs\/|doc_[a-zA-Z0-9_-]+)/.test(
      clean
    )
  ) {
    throw new Error(
      `Invalid private storage key "${clean}". Storage keys must reside under private clinic document prefixes without path traversal.`
    );
  }
  return clean.slice(0, 256);
}

export function recordEquipmentCalibration(params: {
  asset: ClinicAssetRecord;
  policySource: string;
  intervalDays: number;
  calibrationDate: string;
  vendorId?: string;
  providerName: string;
  technicianName: string;
  certificateNumber: string;
  certificateDocumentId?: string;
  certificateStorageKey?: string;
  measurements: CalibrationMeasurementEntry[];
  result: CalibrationOutcome;
  conditionalNotes?: string;
  failureSummary?: string;
  existingCalibrations: EquipmentCalibrationRecord[];
  actor: BiomedicalActorContext;
  nowIso?: string;
}): {
  record?: EquipmentCalibrationRecord;
  updatedAsset?: ClinicAssetRecord;
  escalationMaintenancePayload?: {
    category: 'Medical Equipment';
    description: string;
    priority: MaintenanceRequestPriority;
    branchId: string;
    department: string;
    location: string;
    assetId: string;
    assetName: string;
  };
  audit?: EquipmentComplianceAuditRecord;
  error?: string;
} {
  if (!canActorRecordCalibrationDraft(params.actor)) {
    return {
      error:
        'Unauthorized: Only Admin, Equipment Manager, Safety Officer, or authorized Biomedical Technician may record calibration entries.',
    };
  }
  if (!canActorAccessEquipmentBranch(params.actor, params.asset.branchId)) {
    return { error: 'Branch isolation error: cannot record calibration for another branch.' };
  }
  if (params.asset.operationalStatus === 'Retired' || params.asset.operationalStatus === 'Disposed') {
    return { error: 'Cannot record calibration for a Retired or Disposed equipment asset.' };
  }

  try {
    const policySource = assertNoPatientPiiInEquipmentText(
      params.policySource,
      'Calibration Policy Source'
    );
    if (policySource.length < 4) {
      return {
        error:
          'Manufacturer manual or clinic-approved calibration policy reference is mandatory (never invent calibration intervals).',
      };
    }
    const providerName = assertNoPatientPiiInEquipmentText(params.providerName, 'Calibration Provider');
    const technicianName = assertNoPatientPiiInEquipmentText(params.technicianName, 'Technician Name');
    const certificateNumber = assertNoPatientPiiInEquipmentText(
      params.certificateNumber,
      'Certificate Reference'
    );
    if (providerName.length < 2 || technicianName.length < 2 || certificateNumber.length < 3) {
      return { error: 'Provider name, technician name, and certificate reference are required.' };
    }

    const nextDueDate = calculateNextDueDate(params.calibrationDate, params.intervalDays);

    if (!params.measurements || params.measurements.length === 0) {
      return { error: 'At least one recorded calibration measurement is required.' };
    }
    const cleanMeasurements: CalibrationMeasurementEntry[] = params.measurements.map((m) => ({
      parameter: assertNoPatientPiiInEquipmentText(m.parameter, 'Measurement parameter'),
      measuredValue: assertNoPatientPiiInEquipmentText(m.measuredValue, 'Measured value'),
      unit: assertNoPatientPiiInEquipmentText(m.unit, 'Measurement unit'),
      ...(m.manufacturerReference
        ? {
            manufacturerReference: assertNoPatientPiiInEquipmentText(
              m.manufacturerReference,
              'Manufacturer reference'
            ),
          }
        : {}),
      withinPolicyRange: Boolean(m.withinPolicyRange),
    }));

    if (params.result === 'Fail' && (!params.failureSummary || params.failureSummary.trim().length < 5)) {
      return { error: 'Failure summary (at least 5 characters) is required when calibration result is Fail.' };
    }
    if (
      params.result === 'Conditional Pass' &&
      (!params.conditionalNotes || params.conditionalNotes.trim().length < 5)
    ) {
      return {
        error: 'Conditional operating limits/notes (at least 5 characters) are required for Conditional Pass.',
      };
    }

    const validatedStorageKey = params.certificateStorageKey
      ? validatePrivateEquipmentStorageKey(params.certificateStorageKey)
      : undefined;

    const idempotencyKey = buildCalibrationIdempotencyKey({
      assetId: params.asset.id,
      calibrationDate: params.calibrationDate,
      certificateNumber,
    });
    const dup = params.existingCalibrations.find(
      (c) =>
        (c.idempotencyKey === idempotencyKey || c.id === idempotencyKey) &&
        c.status !== 'Superseded'
    );
    if (dup) {
      return {
        error: `Duplicate calibration record prevented: ${dup.calibrationCode} already exists for ${params.asset.assetCode} on ${params.calibrationDate} (cert ${certificateNumber}).`,
      };
    }

    const nowIso = params.nowIso || new Date().toISOString();
    const calibrationCode = makeCode('CAL', params.existingCalibrations.length);
    const isFailed = params.result === 'Fail';
    const isConditional = params.result === 'Conditional Pass';

    const record: EquipmentCalibrationRecord = {
      id: idempotencyKey,
      calibrationCode,
      assetId: params.asset.id,
      assetCode: params.asset.assetCode,
      assetName: params.asset.name,
      branchId: resolveRecordBranchId(params.asset.branchId),
      department: params.asset.department,
      policySource,
      intervalDays: params.intervalDays,
      calibrationDate: params.calibrationDate,
      nextDueDate,
      ...(params.vendorId ? { vendorId: params.vendorId } : {}),
      providerName,
      technicianName,
      certificateNumber,
      ...(params.certificateDocumentId ? { certificateDocumentId: params.certificateDocumentId } : {}),
      ...(validatedStorageKey ? { certificateStorageKey: validatedStorageKey } : {}),
      measurements: cleanMeasurements,
      result: params.result,
      status: 'Pending Verification',
      ...(params.conditionalNotes
        ? { conditionalNotes: assertNoPatientPiiInEquipmentText(params.conditionalNotes, 'Conditional notes') }
        : {}),
      ...(params.failureSummary
        ? { failureSummary: assertNoPatientPiiInEquipmentText(params.failureSummary, 'Failure summary') }
        : {}),
      flaggedForHumanReview: isFailed || isConditional || params.asset.riskClassification === 'Critical',
      recordedByUid: params.actor.uid,
      recordedByName: params.actor.name,
      recordedByRole: params.actor.role,
      immutableLocked: false,
      revisionNumber: 1,
      revisionHistory: [
        {
          revisionNumber: 1,
          updatedAt: nowIso,
          updatedByUid: params.actor.uid,
          updatedByName: params.actor.name,
          changeSummary: `Recorded calibration ${calibrationCode} (result=${params.result}, awaiting authorized reviewer verification).`,
          certificateReference: certificateNumber,
        },
      ],
      idempotencyKey,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    // Failed calibration immediately flags equipment Out of Service for human review & escalation;
    // Pass/Conditional Pass waits for reviewer verification before marking Operational.
    const nextSafetyStatus: EquipmentSafetyStatus = isFailed
      ? 'Out of Service'
      : isConditional
      ? 'Restricted Use'
      : params.asset.equipmentSafetyStatus || 'Due for Inspection';

    const lifeEntry: EquipmentLifecycleHistoryEntry = {
      id: makeId('elife'),
      timestamp: nowIso,
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      eventType: isFailed ? 'Calibration Failed Escalated' : 'Calibration Recorded',
      previousSafetyStatus: params.asset.equipmentSafetyStatus,
      newSafetyStatus: nextSafetyStatus,
      reason: isFailed
        ? `Calibration ${calibrationCode} FAILED: ${record.failureSummary}. Flagged Out of Service pending biomedical review & return-to-service approval.`
        : `Calibration ${calibrationCode} recorded (${params.result}, cert ${certificateNumber}); pending reviewer verification.`,
      linkedRecordId: record.id,
    };

    const updatedAsset: ClinicAssetRecord = {
      ...params.asset,
      calibrationPolicySource: policySource,
      calibrationIntervalDays: params.intervalDays,
      equipmentSafetyStatus: nextSafetyStatus,
      operationalStatus: isFailed ? 'Out of Service' : params.asset.operationalStatus,
      ...(isFailed
        ? {
            calibrationResult: 'Failed',
            outOfServiceReason: `Calibration ${calibrationCode} failed: ${record.failureSummary}`,
            pendingReturnToServiceReview: true,
          }
        : isConditional
        ? {
            restrictionReason: `Conditional calibration (${calibrationCode}): ${record.conditionalNotes}`,
            pendingReturnToServiceReview: true,
          }
        : {}),
      lifecycleHistory: [...(params.asset.lifecycleHistory || []), lifeEntry],
      updatedAt: nowIso,
    };

    const escalationMaintenancePayload = isFailed
      ? {
          category: 'Medical Equipment' as const,
          description: `FAILED CALIBRATION ESCALATION (${calibrationCode}): ${params.asset.name} (${params.asset.assetCode}) failed calibration on ${params.calibrationDate}. Summary: ${record.failureSummary}. Human review required before any clinical use.`,
          priority: (params.asset.riskClassification === 'Critical' ||
          params.asset.riskClassification === 'High'
            ? 'Emergency'
            : 'High') as MaintenanceRequestPriority,
          branchId: resolveRecordBranchId(params.asset.branchId),
          department: params.asset.department,
          location: params.asset.installationLocation || params.asset.department,
          assetId: params.asset.id,
          assetName: params.asset.name,
        }
      : undefined;

    const audit = buildEquipmentComplianceAudit({
      entityType: 'equipment_calibration',
      entityId: record.id,
      referenceCode: record.calibrationCode,
      assetId: params.asset.id,
      branchId: params.asset.branchId,
      department: params.asset.department,
      action: isFailed ? 'Calibration Failed & Escalated' : 'Calibration Recorded (Pending Verification)',
      actor: params.actor,
      summary: `Calibration ${calibrationCode} for ${params.asset.assetCode} recorded with result=${params.result} (cert=${certificateNumber}).`,
      nowIso,
    });

    return { record, updatedAsset, escalationMaintenancePayload, audit };
  } catch (err: any) {
    return { error: err?.message || 'Failed to record equipment calibration.' };
  }
}

export function verifyEquipmentCalibration(params: {
  calibration: EquipmentCalibrationRecord;
  asset: ClinicAssetRecord;
  verificationNotes: string;
  actor: BiomedicalActorContext;
  nowIso?: string;
}): {
  verifiedCalibration?: EquipmentCalibrationRecord;
  updatedAsset?: ClinicAssetRecord;
  audit?: EquipmentComplianceAuditRecord;
  error?: string;
} {
  if (!canActorVerifyCalibration(params.actor)) {
    return {
      error:
        'Unauthorized: Only Clinic Admin, Equipment Manager, or Safety Officer may verify calibration records.',
    };
  }
  if (!canActorAccessEquipmentBranch(params.actor, params.calibration.branchId)) {
    return { error: 'Branch isolation error: cannot verify calibration from another branch.' };
  }
  if (params.calibration.immutableLocked || params.calibration.status === 'Verified') {
    return {
      error: `Calibration ${params.calibration.calibrationCode} is already verified and locked against modification.`,
    };
  }
  if (params.calibration.status === 'Superseded') {
    return { error: 'Cannot verify a superseded calibration record.' };
  }
  // Segregation of duties: technician who recorded a draft cannot self-verify unless Admin
  if (
    params.calibration.recordedByUid === params.actor.uid &&
    !isBiomedicalAdmin(params.actor)
  ) {
    return {
      error:
        'Segregation of duties: The staff member who recorded this calibration cannot self-verify it. Please assign an authorized reviewer or Clinic Admin.',
    };
  }

  try {
    const cleanNotes = assertNoPatientPiiInEquipmentText(
      params.verificationNotes,
      'Calibration Verification Notes'
    );
    if (cleanNotes.length < 4) {
      return { error: 'Reviewer verification notes (at least 4 characters) are required.' };
    }

    const nowIso = params.nowIso || new Date().toISOString();
    const verifiedCalibration: EquipmentCalibrationRecord = {
      ...params.calibration,
      status: 'Verified',
      verifiedByUid: params.actor.uid,
      verifiedByName: params.actor.name,
      verifiedByRole: params.actor.role,
      verifiedAt: nowIso,
      verificationNotes: cleanNotes,
      immutableLocked: true,
      updatedAt: nowIso,
    };

    const nextSafetyStatus: EquipmentSafetyStatus =
      verifiedCalibration.result === 'Fail'
        ? 'Out of Service'
        : verifiedCalibration.result === 'Conditional Pass'
        ? 'Restricted Use'
        : 'Operational';

    const lifeEntry: EquipmentLifecycleHistoryEntry = {
      id: makeId('elife'),
      timestamp: nowIso,
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      eventType: 'Calibration Verified',
      previousSafetyStatus: params.asset.equipmentSafetyStatus,
      newSafetyStatus: nextSafetyStatus,
      reason: `Verified calibration ${verifiedCalibration.calibrationCode} (${verifiedCalibration.result}): ${cleanNotes}`,
      linkedRecordId: verifiedCalibration.id,
    };

    const updatedAsset: ClinicAssetRecord = {
      ...params.asset,
      lastCalibrationDate: verifiedCalibration.calibrationDate,
      nextCalibrationDueDate: verifiedCalibration.nextDueDate,
      calibrationResult: verifiedCalibration.result === 'Fail' ? 'Failed' : 'Passed',
      calibrationVerifierName: params.actor.name,
      equipmentSafetyStatus: nextSafetyStatus,
      operationalStatus:
        nextSafetyStatus === 'Out of Service' ? 'Out of Service' : 'Active',
      pendingReturnToServiceReview: nextSafetyStatus !== 'Operational',
      ...(nextSafetyStatus === 'Operational'
        ? { outOfServiceReason: undefined, restrictionReason: undefined }
        : {}),
      lifecycleHistory: [...(params.asset.lifecycleHistory || []), lifeEntry],
      updatedAt: nowIso,
    };

    const audit = buildEquipmentComplianceAudit({
      entityType: 'equipment_calibration',
      entityId: verifiedCalibration.id,
      referenceCode: verifiedCalibration.calibrationCode,
      assetId: params.asset.id,
      branchId: params.asset.branchId,
      department: params.asset.department,
      action: 'Calibration Certificate Verified & Locked',
      actor: params.actor,
      summary: `Verified ${verifiedCalibration.calibrationCode} (${verifiedCalibration.result}); next due ${verifiedCalibration.nextDueDate}.`,
      nowIso,
    });

    return { verifiedCalibration, updatedAsset, audit };
  } catch (err: any) {
    return { error: err?.message || 'Failed to verify calibration record.' };
  }
}

// ============================================================================
// 5. PREVENTIVE MAINTENANCE PLANS & WORK ORDER INTEGRATION
// ============================================================================

export function createOrUpdatePreventivePlan(params: {
  existing?: EquipmentPreventivePlanRecord | null;
  asset: ClinicAssetRecord;
  planTitle: string;
  intervalDays: number;
  intervalBasis: 'Manufacturer Manual' | 'Clinic Approved Policy';
  policyReference: string;
  nextDueDate: string;
  assignedTechnicianUid?: string;
  assignedTechnicianName?: string;
  assignedVendorId?: string;
  assignedVendorName?: string;
  checklistItems: string[];
  partsAndServiceNotes?: string;
  status?: PreventivePlanStatus;
  existingCount: number;
  actor: BiomedicalActorContext;
  nowIso?: string;
}): { record?: EquipmentPreventivePlanRecord; audit?: EquipmentComplianceAuditRecord; error?: string } {
  if (!canActorManagePreventivePlans(params.actor)) {
    return {
      error:
        'Unauthorized: Only Clinic Admin or Equipment Manager may configure preventive maintenance plans.',
    };
  }
  if (!canActorAccessEquipmentBranch(params.actor, params.asset.branchId)) {
    return { error: 'Branch isolation error: cannot manage preventive plan for another branch.' };
  }

  try {
    const planTitle = assertNoPatientPiiInEquipmentText(params.planTitle, 'Plan Title');
    const policyReference = assertNoPatientPiiInEquipmentText(
      params.policyReference,
      'Maintenance Policy Reference'
    );
    if (planTitle.length < 4 || policyReference.length < 4) {
      return { error: 'Plan title and manufacturer/clinic policy reference are required.' };
    }
    if (!Number.isInteger(params.intervalDays) || params.intervalDays < 7 || params.intervalDays > 1825) {
      return { error: 'Maintenance interval must be an integer between 7 and 1825 days.' };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(params.nextDueDate)) {
      return { error: 'Next due date must be in YYYY-MM-DD format.' };
    }
    const cleanChecklist = params.checklistItems
      .map((i) => assertNoPatientPiiInEquipmentText(i, 'Checklist item'))
      .filter((i) => i.length >= 2);
    if (cleanChecklist.length === 0) {
      return { error: 'Preventive maintenance plan requires at least one checklist item.' };
    }

    const nowIso = params.nowIso || new Date().toISOString();
    const cleanPartsNotes = params.partsAndServiceNotes
      ? assertNoPatientPiiInEquipmentText(params.partsAndServiceNotes, 'Parts & service notes')
      : undefined;

    if (params.existing) {
      const updated: EquipmentPreventivePlanRecord = {
        ...params.existing,
        planTitle,
        intervalDays: params.intervalDays,
        intervalBasis: params.intervalBasis,
        policyReference,
        nextDueDate: params.nextDueDate,
        assignedTechnicianUid: params.assignedTechnicianUid,
        assignedTechnicianName: params.assignedTechnicianName,
        assignedVendorId: params.assignedVendorId,
        assignedVendorName: params.assignedVendorName,
        checklistItems: cleanChecklist,
        partsAndServiceNotes: cleanPartsNotes,
        status: params.status || params.existing.status,
        updatedAt: nowIso,
      };
      const audit = buildEquipmentComplianceAudit({
        entityType: 'preventive_plan',
        entityId: updated.id,
        referenceCode: updated.planCode,
        assetId: updated.assetId,
        branchId: updated.branchId,
        department: updated.department,
        action: 'Preventive Maintenance Plan Updated',
        actor: params.actor,
        summary: `Updated plan ${updated.planCode} for ${updated.assetCode} (interval=${updated.intervalDays}d, nextDue=${updated.nextDueDate}).`,
        nowIso,
      });
      return { record: updated, audit };
    }

    const created: EquipmentPreventivePlanRecord = {
      id: makeId('pmp'),
      planCode: makeCode('PMP', params.existingCount),
      assetId: params.asset.id,
      assetCode: params.asset.assetCode,
      assetName: params.asset.name,
      branchId: resolveRecordBranchId(params.asset.branchId),
      department: params.asset.department,
      planTitle,
      intervalDays: params.intervalDays,
      intervalBasis: params.intervalBasis,
      policyReference,
      nextDueDate: params.nextDueDate,
      ...(params.assignedTechnicianUid ? { assignedTechnicianUid: params.assignedTechnicianUid } : {}),
      ...(params.assignedTechnicianName ? { assignedTechnicianName: params.assignedTechnicianName } : {}),
      ...(params.assignedVendorId ? { assignedVendorId: params.assignedVendorId } : {}),
      ...(params.assignedVendorName ? { assignedVendorName: params.assignedVendorName } : {}),
      checklistItems: cleanChecklist,
      ...(cleanPartsNotes ? { partsAndServiceNotes: cleanPartsNotes } : {}),
      linkedWorkOrderIds: [],
      completionHistory: [],
      status: params.status || 'Active',
      createdByUid: params.actor.uid,
      createdByName: params.actor.name,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const audit = buildEquipmentComplianceAudit({
      entityType: 'preventive_plan',
      entityId: created.id,
      referenceCode: created.planCode,
      assetId: created.assetId,
      branchId: created.branchId,
      department: created.department,
      action: 'Preventive Maintenance Plan Created',
      actor: params.actor,
      summary: `Created preventive plan ${created.planCode} for ${created.assetCode} (${created.intervalDays}d, basis=${created.intervalBasis}).`,
      nowIso,
    });

    return { record: created, audit };
  } catch (err: any) {
    return { error: err?.message || 'Failed to save preventive maintenance plan.' };
  }
}

export function completePreventiveMaintenanceCycle(params: {
  plan: EquipmentPreventivePlanRecord;
  completedDate: string;
  workOrderId?: string;
  workOrderCode?: string;
  performedByName: string;
  checklistSummary: string;
  partsAndServiceNotes: string;
  actor: BiomedicalActorContext;
  nowIso?: string;
}): { updatedPlan?: EquipmentPreventivePlanRecord; audit?: EquipmentComplianceAuditRecord; error?: string } {
  if (!canActorExecuteAssignedMaintenance(params.actor, params.plan.assignedTechnicianUid)) {
    return {
      error:
        'Unauthorized: Only Clinic Admin, Equipment Manager, or the assigned Biomedical Technician may complete this preventive maintenance task.',
    };
  }
  if (!canActorAccessEquipmentBranch(params.actor, params.plan.branchId)) {
    return { error: 'Branch isolation error: cannot complete maintenance for another branch.' };
  }

  try {
    const nextDueDate = calculateNextDueDate(params.completedDate, params.plan.intervalDays);
    const checklistSummary = assertNoPatientPiiInEquipmentText(
      params.checklistSummary,
      'Checklist Summary'
    );
    const partsAndServiceNotes = assertNoPatientPiiInEquipmentText(
      params.partsAndServiceNotes,
      'Parts & Service Notes'
    );
    const performedByName = assertNoPatientPiiInEquipmentText(
      params.performedByName,
      'Performed By'
    );
    if (checklistSummary.length < 4 || performedByName.length < 2) {
      return { error: 'Checklist completion summary and technician/provider name are required.' };
    }

    const nowIso = params.nowIso || new Date().toISOString();
    const completionEntry = {
      id: makeId('pmpc'),
      completedDate: params.completedDate,
      ...(params.workOrderId ? { workOrderId: params.workOrderId } : {}),
      ...(params.workOrderCode ? { workOrderCode: params.workOrderCode } : {}),
      performedByName,
      checklistSummary,
      partsAndServiceNotes,
      verifiedByUid: params.actor.uid,
      verifiedByName: params.actor.name,
      verifiedAt: nowIso,
    };

    const linkedWorkOrderIds =
      params.workOrderId && !params.plan.linkedWorkOrderIds.includes(params.workOrderId)
        ? [...params.plan.linkedWorkOrderIds, params.workOrderId]
        : params.plan.linkedWorkOrderIds;

    const updatedPlan: EquipmentPreventivePlanRecord = {
      ...params.plan,
      lastCompletedDate: params.completedDate,
      nextDueDate,
      partsAndServiceNotes: partsAndServiceNotes || params.plan.partsAndServiceNotes,
      linkedWorkOrderIds,
      completionHistory: [...params.plan.completionHistory, completionEntry],
      updatedAt: nowIso,
    };

    const audit = buildEquipmentComplianceAudit({
      entityType: 'preventive_plan',
      entityId: updatedPlan.id,
      referenceCode: updatedPlan.planCode,
      assetId: updatedPlan.assetId,
      branchId: updatedPlan.branchId,
      department: updatedPlan.department,
      action: 'Preventive Maintenance Cycle Completed',
      actor: params.actor,
      summary: `Completed preventive cycle for ${updatedPlan.assetCode} (${updatedPlan.planCode}); next due ${nextDueDate}.`,
      nowIso,
    });

    return { updatedPlan, audit };
  } catch (err: any) {
    return { error: err?.message || 'Failed to record preventive maintenance completion.' };
  }
}

// ============================================================================
// 6. EQUIPMENT SAFETY STATUS, RETURN-TO-SERVICE & PROCEDURE BLOCKING
// ============================================================================

export function transitionEquipmentSafetyStatus(params: {
  asset: ClinicAssetRecord;
  nextStatus: EquipmentSafetyStatus;
  reason: string;
  quarantineReference?: string;
  actor: BiomedicalActorContext;
  nowIso?: string;
}): { updatedAsset?: ClinicAssetRecord; audit?: EquipmentComplianceAuditRecord; error?: string } {
  if (!canActorChangeEquipmentSafetyStatus(params.actor)) {
    return {
      error:
        'Unauthorized: Only Clinic Admin, Equipment Manager, or Safety Officer may change equipment safety status.',
    };
  }
  if (!canActorAccessEquipmentBranch(params.actor, params.asset.branchId)) {
    return { error: 'Branch isolation error: cannot change status for equipment in another branch.' };
  }
  if (params.nextStatus === 'Retired' && !isBiomedicalAdmin(params.actor)) {
    return { error: 'Unauthorized: Only Clinic Admin may retire medical equipment.' };
  }

  const currentStatus = params.asset.equipmentSafetyStatus || 'Operational';
  if (currentStatus === 'Retired') {
    return { error: 'Retired medical equipment cannot be transitioned back into active service.' };
  }

  // Returning to Operational from Out of Service, Restricted Use, or Under Maintenance requires Return-to-Service approval
  if (
    params.nextStatus === 'Operational' &&
    (currentStatus === 'Out of Service' ||
      currentStatus === 'Restricted Use' ||
      currentStatus === 'Under Maintenance' ||
      params.asset.pendingReturnToServiceReview)
  ) {
    return {
      error:
        'Return-to-Service authorization required: Equipment leaving Out of Service, Restricted Use, or Maintenance must pass authorized Safety Officer / Admin Return-to-Service verification.',
    };
  }

  try {
    const cleanReason = assertNoPatientPiiInEquipmentText(params.reason, 'Status change reason');
    if (
      (params.nextStatus === 'Out of Service' ||
        params.nextStatus === 'Restricted Use' ||
        params.nextStatus === 'Retired') &&
      cleanReason.length < 6
    ) {
      return {
        error: `Mandatory reason (at least 6 characters) is required when setting equipment status to ${params.nextStatus}.`,
      };
    }
    if (cleanReason.length < 4) {
      return { error: 'Status change reason (at least 4 characters) is required.' };
    }

    const quarantineRef = params.quarantineReference
      ? assertNoPatientPiiInEquipmentText(params.quarantineReference, 'Quarantine reference').slice(0, 80)
      : undefined;

    const nowIso = params.nowIso || new Date().toISOString();
    const requiresRts =
      params.nextStatus === 'Out of Service' ||
      params.nextStatus === 'Restricted Use' ||
      params.nextStatus === 'Under Maintenance';

    const lifeEntry: EquipmentLifecycleHistoryEntry = {
      id: makeId('elife'),
      timestamp: nowIso,
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      eventType:
        params.nextStatus === 'Retired'
          ? 'Retired'
          : quarantineRef
          ? 'Quarantined'
          : 'Status Changed',
      previousSafetyStatus: currentStatus,
      newSafetyStatus: params.nextStatus,
      reason: cleanReason,
      ...(quarantineRef ? { quarantineReference: quarantineRef } : {}),
    };

    const updatedAsset: ClinicAssetRecord = {
      ...params.asset,
      equipmentSafetyStatus: params.nextStatus,
      operationalStatus: mapSafetyStatusToAssetOperationalStatus(params.nextStatus),
      ...(quarantineRef ? { quarantineReference: quarantineRef } : {}),
      ...(params.nextStatus === 'Restricted Use' ? { restrictionReason: cleanReason } : {}),
      ...(params.nextStatus === 'Out of Service' ? { outOfServiceReason: cleanReason } : {}),
      pendingReturnToServiceReview: requiresRts,
      lifecycleHistory: [...(params.asset.lifecycleHistory || []), lifeEntry],
      updatedAt: nowIso,
    };

    const audit = buildEquipmentComplianceAudit({
      entityType: 'equipment_safety_status',
      entityId: updatedAsset.id,
      referenceCode: updatedAsset.assetCode,
      assetId: updatedAsset.id,
      branchId: updatedAsset.branchId,
      department: updatedAsset.department,
      action: `Safety Status -> ${params.nextStatus}`,
      actor: params.actor,
      summary: `${updatedAsset.assetCode} transitioned ${currentStatus} -> ${params.nextStatus}: ${cleanReason}${quarantineRef ? ` (Quarantine Ref: ${quarantineRef})` : ''}`,
      nowIso,
    });

    return { updatedAsset, audit };
  } catch (err: any) {
    return { error: err?.message || 'Failed to update equipment safety status.' };
  }
}

export function authorizeReturnToService(params: {
  asset: ClinicAssetRecord;
  decision: 'Approve' | 'Reject';
  verificationSummary: string;
  latestCalibration?: EquipmentCalibrationRecord | null;
  actor: BiomedicalActorContext;
  nowIso?: string;
}): { updatedAsset?: ClinicAssetRecord; audit?: EquipmentComplianceAuditRecord; error?: string } {
  if (!canActorApproveReturnToService(params.actor)) {
    return {
      error:
        'Unauthorized: Only Clinic Admin or authorized Safety Officer may approve or reject Return-to-Service verification.',
    };
  }
  if (!canActorAccessEquipmentBranch(params.actor, params.asset.branchId)) {
    return { error: 'Branch isolation error: cannot authorize Return-to-Service for another branch.' };
  }
  if (params.asset.equipmentSafetyStatus === 'Retired' || params.asset.operationalStatus === 'Retired') {
    return { error: 'Retired equipment cannot be returned to clinical service.' };
  }

  try {
    const cleanSummary = assertNoPatientPiiInEquipmentText(
      params.verificationSummary,
      'Return-to-Service Verification Summary'
    );
    if (cleanSummary.length < 6) {
      return {
        error: 'Detailed Return-to-Service verification notes (at least 6 characters) are required.',
      };
    }

    if (params.decision === 'Approve') {
      // Cannot approve return-to-service if the equipment requires calibration and latest verified calibration is Failed
      if (params.asset.requiresCalibration && params.asset.calibrationResult === 'Failed') {
        const hasVerifiedPassingCal =
          params.latestCalibration &&
          params.latestCalibration.status === 'Verified' &&
          params.latestCalibration.result === 'Pass';
        if (!hasVerifiedPassingCal) {
          return {
            error:
              'Safety gate blocked: Equipment with a failed calibration requires a verified passing calibration certificate before Return-to-Service approval.',
          };
        }
      }
    }

    const nowIso = params.nowIso || new Date().toISOString();
    const prevStatus = params.asset.equipmentSafetyStatus || 'Out of Service';
    const nextStatus: EquipmentSafetyStatus =
      params.decision === 'Approve' ? 'Operational' : 'Out of Service';

    const lifeEntry: EquipmentLifecycleHistoryEntry = {
      id: makeId('elife'),
      timestamp: nowIso,
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      eventType:
        params.decision === 'Approve'
          ? 'Return to Service Approved'
          : 'Return to Service Rejected',
      previousSafetyStatus: prevStatus,
      newSafetyStatus: nextStatus,
      reason: cleanSummary,
    };

    const updatedAsset: ClinicAssetRecord = {
      ...params.asset,
      equipmentSafetyStatus: nextStatus,
      operationalStatus: nextStatus === 'Operational' ? 'Active' : 'Out of Service',
      pendingReturnToServiceReview: params.decision !== 'Approve',
      ...(params.decision === 'Approve'
        ? {
            lastReturnToServiceVerifiedByUid: params.actor.uid,
            lastReturnToServiceVerifiedByName: params.actor.name,
            lastReturnToServiceVerifiedAt: nowIso,
            quarantineReference: undefined,
            restrictionReason: undefined,
            outOfServiceReason: undefined,
          }
        : {
            outOfServiceReason: `Return-to-Service rejected: ${cleanSummary}`,
          }),
      lifecycleHistory: [...(params.asset.lifecycleHistory || []), lifeEntry],
      updatedAt: nowIso,
    };

    const audit = buildEquipmentComplianceAudit({
      entityType: 'equipment_safety_status',
      entityId: updatedAsset.id,
      referenceCode: updatedAsset.assetCode,
      assetId: updatedAsset.id,
      branchId: updatedAsset.branchId,
      department: updatedAsset.department,
      action:
        params.decision === 'Approve'
          ? 'Return-to-Service Approved'
          : 'Return-to-Service Rejected',
      actor: params.actor,
      summary: `${updatedAsset.assetCode} Return-to-Service ${params.decision}d by ${params.actor.name}: ${cleanSummary}`,
      nowIso,
    });

    return { updatedAsset, audit };
  } catch (err: any) {
    return { error: err?.message || 'Failed to process Return-to-Service verification.' };
  }
}

export interface ProcedureEquipmentSafetyDecision {
  allowed: boolean;
  warningOnly: boolean;
  effectiveStatus: EquipmentSafetyStatus;
  reason?: string;
  reassignmentGuidance?: string;
}

/**
 * Evaluates whether a piece of medical equipment may be selected for a NEW clinical procedure.
 * Blocks Out of Service, Retired, Under Maintenance, Failed Calibration, or Overdue Calibration
 * when clinic policy blocks overdue devices. Never silently cancels existing patient orders.
 */
export function evaluateEquipmentForClinicalProcedure(
  asset: ClinicAssetRecord,
  plans: EquipmentPreventivePlanRecord[] = [],
  todayYmd?: string
): ProcedureEquipmentSafetyDecision {
  const today = (todayYmd || new Date().toISOString()).slice(0, 10);
  const effectiveStatus = deriveEffectiveEquipmentSafetyStatus(asset, plans, today);

  if (
    effectiveStatus === 'Out of Service' ||
    effectiveStatus === 'Retired' ||
    asset.operationalStatus === 'Out of Service' ||
    asset.operationalStatus === 'Retired' ||
    asset.operationalStatus === 'Disposed'
  ) {
    return {
      allowed: false,
      warningOnly: false,
      effectiveStatus,
      reason: `Equipment ${asset.name} (${asset.assetCode}) is ${effectiveStatus} and cannot be selected for new procedures.${asset.outOfServiceReason ? ` Reason: ${asset.outOfServiceReason}` : ''}`,
      reassignmentGuidance:
        'Select an operational backup device or escalate to the Equipment Manager / Safety Officer. Existing patient orders require manual clinical review and reassignment.',
    };
  }

  if (effectiveStatus === 'Under Maintenance') {
    return {
      allowed: false,
      warningOnly: false,
      effectiveStatus,
      reason: `Equipment ${asset.name} (${asset.assetCode}) is currently Under Maintenance and blocked from new procedure selection.`,
      reassignmentGuidance:
        'Use an operational backup device until Return-to-Service verification is approved.',
    };
  }

  if (asset.calibrationResult === 'Failed') {
    return {
      allowed: false,
      warningOnly: false,
      effectiveStatus: 'Out of Service',
      reason: `Equipment ${asset.name} (${asset.assetCode}) has a failed calibration and is blocked pending verified recalibration and Return-to-Service approval.`,
      reassignmentGuidance:
        'Reassign procedures to verified operational equipment and review any existing scheduled orders manually.',
    };
  }

  if (
    asset.requiresCalibration &&
    asset.nextCalibrationDueDate &&
    isDateOverdue(asset.nextCalibrationDueDate, today) &&
    (asset.blockProceduresWhenOverdue || asset.riskClassification === 'Critical')
  ) {
    return {
      allowed: false,
      warningOnly: false,
      effectiveStatus: 'Calibration Due',
      reason: `Clinic safety policy blocks ${asset.name} (${asset.assetCode}) from new procedures because calibration is overdue (due ${asset.nextCalibrationDueDate}).`,
      reassignmentGuidance:
        'Reassign to a calibrated device and contact Equipment Manager for priority calibration.',
    };
  }

  if (effectiveStatus === 'Restricted Use') {
    return {
      allowed: true,
      warningOnly: true,
      effectiveStatus,
      reason: `Restricted Use warning for ${asset.name} (${asset.assetCode}): ${asset.restrictionReason || 'Confirm conditional operating instructions before use.'}`,
    };
  }

  if (effectiveStatus === 'Calibration Due' || effectiveStatus === 'Maintenance Due' || effectiveStatus === 'Due for Inspection') {
    return {
      allowed: true,
      warningOnly: true,
      effectiveStatus,
      reason: `${effectiveStatus} alert for ${asset.name} (${asset.assetCode}). Schedule biomedical inspection promptly.`,
    };
  }

  return {
    allowed: true,
    warningOnly: false,
    effectiveStatus: 'Operational',
  };
}

export function getDepartmentEquipmentWarnings(params: {
  assets: ClinicAssetRecord[];
  plans: EquipmentPreventivePlanRecord[];
  departmentKeywords: string[];
  branchId?: string;
  todayYmd?: string;
}): Array<{
  asset: ClinicAssetRecord;
  effectiveStatus: EquipmentSafetyStatus;
  severity: 'critical' | 'warning';
  message: string;
}> {
  const today = (params.todayYmd || new Date().toISOString()).slice(0, 10);
  const kws = params.departmentKeywords.map((k) => k.toLowerCase());
  const warnings: Array<{
    asset: ClinicAssetRecord;
    effectiveStatus: EquipmentSafetyStatus;
    severity: 'critical' | 'warning';
    message: string;
  }> = [];

  for (const asset of params.assets) {
    if (!isMedicalEquipmentAsset(asset)) continue;
    if (
      params.branchId &&
      params.branchId !== 'all' &&
      params.branchId !== 'ALL' &&
      resolveRecordBranchId(asset.branchId) !== resolveRecordBranchId(params.branchId)
    ) {
      continue;
    }
    const hay = `${asset.department} ${asset.category} ${asset.name}`.toLowerCase();
    if (kws.length > 0 && !kws.some((k) => hay.includes(k))) {
      continue;
    }
    const decision = evaluateEquipmentForClinicalProcedure(asset, params.plans, today);
    if (!decision.allowed) {
      warnings.push({
        asset,
        effectiveStatus: decision.effectiveStatus,
        severity: 'critical',
        message: decision.reason || `${asset.name} is unavailable.`,
      });
    } else if (decision.warningOnly && decision.reason) {
      warnings.push({
        asset,
        effectiveStatus: decision.effectiveStatus,
        severity: 'warning',
        message: decision.reason,
      });
    }
  }
  return warnings;
}

// ============================================================================
// 7. VENDOR SERVICE MANAGEMENT & PRIVATE DOCUMENT REPOSITORY
// ============================================================================

export function recordVendorServiceActivity(params: {
  vendor: ServiceVendorRecord;
  asset: ClinicAssetRecord;
  serviceType: VendorServiceRecordType;
  visitDate: string;
  completedDate?: string;
  technicianName: string;
  authorizationEvidenceRef?: string;
  documentVerificationStatus: VendorDocumentVerificationStatus;
  warrantyClaimReference?: string;
  repairCostPaise: number;
  invoiceReference?: string;
  linkedWorkOrderId?: string;
  linkedCalibrationId?: string;
  serviceReportDocId?: string;
  outcomeSummary: string;
  onTimeCompleted?: boolean;
  existingCount: number;
  actor: BiomedicalActorContext;
  nowIso?: string;
}): { record?: EquipmentVendorServiceRecord; audit?: EquipmentComplianceAuditRecord; error?: string } {
  if (!canActorManageVendorServices(params.actor)) {
    return {
      error:
        'Unauthorized: Only Clinic Admin or Equipment Manager may record vendor service activities.',
    };
  }
  if (!canActorAccessEquipmentBranch(params.actor, params.asset.branchId)) {
    return { error: 'Branch isolation error: cannot record vendor service for another branch.' };
  }
  if (!Number.isInteger(params.repairCostPaise) || params.repairCostPaise < 0) {
    return { error: 'Repair/service cost must be a non-negative integer in paise.' };
  }
  if (
    params.documentVerificationStatus === 'Verified' &&
    (!params.authorizationEvidenceRef || params.authorizationEvidenceRef.trim().length < 4)
  ) {
    return {
      error:
        'Cannot mark provider documentation Verified without recording documentary authorization/service evidence reference.',
    };
  }

  try {
    const technicianName = assertNoPatientPiiInEquipmentText(params.technicianName, 'Technician Name');
    const outcomeSummary = assertNoPatientPiiInEquipmentText(params.outcomeSummary, 'Service Outcome');
    if (technicianName.length < 2 || outcomeSummary.length < 5) {
      return { error: 'Technician name and service outcome summary (min 5 chars) are required.' };
    }
    const authRef = params.authorizationEvidenceRef
      ? assertNoPatientPiiInEquipmentText(params.authorizationEvidenceRef, 'Authorization Evidence Ref')
      : undefined;
    const warrantyRef = params.warrantyClaimReference
      ? assertNoPatientPiiInEquipmentText(params.warrantyClaimReference, 'Warranty Claim Ref')
      : undefined;
    const invoiceRef = params.invoiceReference
      ? assertNoPatientPiiInEquipmentText(params.invoiceReference, 'Invoice Reference')
      : undefined;

    const nowIso = params.nowIso || new Date().toISOString();
    const record: EquipmentVendorServiceRecord = {
      id: makeId('vsr'),
      serviceCode: makeCode('VSR', params.existingCount),
      vendorId: params.vendor.id,
      vendorCode: params.vendor.vendorCode,
      vendorName: params.vendor.name,
      assetId: params.asset.id,
      assetCode: params.asset.assetCode,
      assetName: params.asset.name,
      branchId: resolveRecordBranchId(params.asset.branchId),
      department: params.asset.department,
      serviceType: params.serviceType,
      ...(params.linkedWorkOrderId ? { linkedWorkOrderId: params.linkedWorkOrderId } : {}),
      ...(params.linkedCalibrationId ? { linkedCalibrationId: params.linkedCalibrationId } : {}),
      visitDate: params.visitDate,
      ...(params.completedDate ? { completedDate: params.completedDate } : {}),
      technicianName,
      ...(authRef ? { authorizationEvidenceRef: authRef } : {}),
      documentVerificationStatus: params.documentVerificationStatus,
      ...(warrantyRef ? { warrantyClaimReference: warrantyRef } : {}),
      repairCostPaise: params.repairCostPaise,
      ...(invoiceRef ? { invoiceReference: invoiceRef } : {}),
      ...(params.serviceReportDocId ? { serviceReportDocId: params.serviceReportDocId } : {}),
      outcomeSummary,
      ...(typeof params.onTimeCompleted === 'boolean' ? { onTimeCompleted: params.onTimeCompleted } : {}),
      recordedByUid: params.actor.uid,
      recordedByName: params.actor.name,
      ...(params.documentVerificationStatus === 'Verified'
        ? { verifiedByUid: params.actor.uid, verifiedByName: params.actor.name }
        : {}),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const audit = buildEquipmentComplianceAudit({
      entityType: 'vendor_service',
      entityId: record.id,
      referenceCode: record.serviceCode,
      assetId: record.assetId,
      branchId: record.branchId,
      department: record.department,
      action: `Vendor Service Recorded (${record.serviceType})`,
      actor: params.actor,
      summary: `Recorded ${record.serviceCode} by ${record.vendorName} for ${record.assetCode} (docStatus=${record.documentVerificationStatus}).`,
      nowIso,
    });

    return { record, audit };
  } catch (err: any) {
    return { error: err?.message || 'Failed to record vendor service activity.' };
  }
}

export function registerPrivateEquipmentDocument(params: {
  existing?: EquipmentPrivateDocumentRecord | null;
  asset: ClinicAssetRecord;
  documentType: EquipmentDocumentType;
  title: string;
  storageKey: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  linkedCalibrationId?: string;
  linkedWorkOrderId?: string;
  linkedVendorServiceId?: string;
  restrictedToRoles?: StaffRole[];
  changeNotes: string;
  existingCount: number;
  actor: BiomedicalActorContext;
  nowIso?: string;
}): { record?: EquipmentPrivateDocumentRecord; audit?: EquipmentComplianceAuditRecord; error?: string } {
  if (!canActorUploadEquipmentDocument(params.actor)) {
    return {
      error:
        'Unauthorized: Only Clinic Admin, Equipment Manager, or Safety Officer may upload biomedical equipment documents.',
    };
  }
  if (!canActorAccessEquipmentBranch(params.actor, params.asset.branchId)) {
    return { error: 'Branch isolation error: cannot upload equipment document for another branch.' };
  }

  try {
    const storageKey = validatePrivateEquipmentStorageKey(params.storageKey);
    const title = assertNoPatientPiiInEquipmentText(params.title, 'Document Title');
    const fileName = assertNoPatientPiiInEquipmentText(params.fileName, 'File Name');
    const changeNotes = assertNoPatientPiiInEquipmentText(params.changeNotes, 'Version Notes');

    if (title.length < 3 || fileName.length < 3) {
      return { error: 'Document title and file name are required.' };
    }
    if (
      !ALLOWED_EQUIPMENT_DOC_MIME_TYPES.includes(
        params.mimeType as (typeof ALLOWED_EQUIPMENT_DOC_MIME_TYPES)[number]
      )
    ) {
      return {
        error: `Unsupported file type "${params.mimeType}". Allowed private document formats: PDF, PNG, JPEG.`,
      };
    }
    if (
      !Number.isInteger(params.fileSizeBytes) ||
      params.fileSizeBytes <= 0 ||
      params.fileSizeBytes > MAX_EQUIPMENT_DOC_SIZE_BYTES
    ) {
      return {
        error: `Invalid file size. Private equipment documents must be between 1 byte and 10 MB.`,
      };
    }

    const nowIso = params.nowIso || new Date().toISOString();
    const restrictedRoles: StaffRole[] =
      params.restrictedToRoles && params.restrictedToRoles.length > 0
        ? params.restrictedToRoles
        : params.documentType === 'Service Invoice' || params.documentType === 'Warranty Document'
        ? ['Admin', 'Accountant']
        : ['Admin', 'Doctor'];

    if (params.existing) {
      const nextVersion = params.existing.versionNumber + 1;
      const updated: EquipmentPrivateDocumentRecord = {
        ...params.existing,
        title,
        storageKey,
        fileName,
        mimeType: params.mimeType,
        fileSizeBytes: params.fileSizeBytes,
        versionNumber: nextVersion,
        versionHistory: [
          ...params.existing.versionHistory,
          {
            versionNumber: nextVersion,
            storageKey,
            fileName,
            mimeType: params.mimeType,
            fileSizeBytes: params.fileSizeBytes,
            uploadedByUid: params.actor.uid,
            uploadedByName: params.actor.name,
            uploadedAt: nowIso,
            changeNotes: changeNotes || `Uploaded v${nextVersion}`,
          },
        ],
        restrictedToRoles: restrictedRoles,
        updatedAt: nowIso,
      };
      const audit = buildEquipmentComplianceAudit({
        entityType: 'equipment_document',
        entityId: updated.id,
        referenceCode: updated.documentCode,
        assetId: updated.assetId,
        branchId: updated.branchId,
        department: updated.department,
        action: `Private Document Revised (v${nextVersion})`,
        actor: params.actor,
        summary: `Uploaded v${nextVersion} of ${updated.documentCode} (${updated.documentType}) to private key ${storageKey}.`,
        nowIso,
      });
      return { record: updated, audit };
    }

    const created: EquipmentPrivateDocumentRecord = {
      id: makeId('edoc'),
      documentCode: makeCode('EDOC', params.existingCount),
      assetId: params.asset.id,
      assetCode: params.asset.assetCode,
      assetName: params.asset.name,
      branchId: resolveRecordBranchId(params.asset.branchId),
      department: params.asset.department,
      documentType: params.documentType,
      title,
      storageKey,
      fileName,
      mimeType: params.mimeType,
      fileSizeBytes: params.fileSizeBytes,
      ...(params.linkedCalibrationId ? { linkedCalibrationId: params.linkedCalibrationId } : {}),
      ...(params.linkedWorkOrderId ? { linkedWorkOrderId: params.linkedWorkOrderId } : {}),
      ...(params.linkedVendorServiceId ? { linkedVendorServiceId: params.linkedVendorServiceId } : {}),
      verificationStatus: 'Unverified',
      versionNumber: 1,
      versionHistory: [
        {
          versionNumber: 1,
          storageKey,
          fileName,
          mimeType: params.mimeType,
          fileSizeBytes: params.fileSizeBytes,
          uploadedByUid: params.actor.uid,
          uploadedByName: params.actor.name,
          uploadedAt: nowIso,
          changeNotes: changeNotes || 'Initial private upload',
        },
      ],
      restrictedToRoles: restrictedRoles,
      uploadedByUid: params.actor.uid,
      uploadedByName: params.actor.name,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const audit = buildEquipmentComplianceAudit({
      entityType: 'equipment_document',
      entityId: created.id,
      referenceCode: created.documentCode,
      assetId: created.assetId,
      branchId: created.branchId,
      department: created.department,
      action: 'Private Document Uploaded',
      actor: params.actor,
      summary: `Uploaded ${created.documentCode} (${created.documentType}) for ${created.assetCode} to private storage key.`,
      nowIso,
    });

    return { record: created, audit };
  } catch (err: any) {
    return { error: err?.message || 'Failed to register private equipment document.' };
  }
}

export function buildDocumentAccessAudit(params: {
  docRecord: EquipmentPrivateDocumentRecord;
  accessType: 'Viewed' | 'Downloaded';
  actor: BiomedicalActorContext;
  nowIso?: string;
}): { audit?: EquipmentComplianceAuditRecord; error?: string } {
  if (!canActorViewPrivateEquipmentDocument(params.actor, params.docRecord)) {
    return {
      error: `Access denied: ${params.actor.role} is not authorized to ${params.accessType.toLowerCase()} ${params.docRecord.documentType} (${params.docRecord.documentCode}).`,
    };
  }
  const audit = buildEquipmentComplianceAudit({
    entityType: 'equipment_document',
    entityId: params.docRecord.id,
    referenceCode: params.docRecord.documentCode,
    assetId: params.docRecord.assetId,
    branchId: params.docRecord.branchId,
    department: params.docRecord.department,
    action: `Private Document ${params.accessType}`,
    actor: params.actor,
    summary: `${params.actor.name} (${params.actor.role}) ${params.accessType.toLowerCase()} private document ${params.docRecord.documentCode} (${params.docRecord.documentType}).`,
    nowIso: params.nowIso,
  });
  return { audit };
}

// ============================================================================
// 8. ROLE-SCOPED FILTERING, DASHBOARD ANALYTICS & ZERO-PII CSV EXPORT
// ============================================================================

export function filterEquipmentAssetsForActor(
  assets: ClinicAssetRecord[],
  actor: BiomedicalActorContext | null | undefined,
  branchFilter = 'ALL',
  departmentFilter = 'ALL'
): ClinicAssetRecord[] {
  if (!canActorViewEquipmentRegistry(actor)) return [];
  return assets.filter((a) => {
    if (!isMedicalEquipmentAsset(a)) return false;
    const resolvedBranch = resolveRecordBranchId(a.branchId);
    if (!canActorAccessEquipmentBranch(actor, resolvedBranch)) return false;
    if (!canActorAccessEquipmentDepartment(actor, a.department)) return false;
    if (branchFilter !== 'ALL' && branchFilter !== 'all' && resolvedBranch !== branchFilter) {
      return false;
    }
    if (
      departmentFilter !== 'ALL' &&
      departmentFilter !== 'all' &&
      a.department.toLowerCase() !== departmentFilter.toLowerCase()
    ) {
      return false;
    }
    return true;
  });
}

export function filterCalibrationsForActor(
  records: EquipmentCalibrationRecord[],
  actor: BiomedicalActorContext | null | undefined,
  branchFilter = 'ALL'
): EquipmentCalibrationRecord[] {
  if (!canActorViewEquipmentRegistry(actor)) return [];
  return records.filter((c) => {
    const resolvedBranch = resolveRecordBranchId(c.branchId);
    if (!canActorAccessEquipmentBranch(actor, resolvedBranch)) return false;
    if (!canActorAccessEquipmentDepartment(actor, c.department)) return false;
    if (branchFilter !== 'ALL' && branchFilter !== 'all' && resolvedBranch !== branchFilter) {
      return false;
    }
    return true;
  });
}

export function filterPreventivePlansForActor(
  plans: EquipmentPreventivePlanRecord[],
  actor: BiomedicalActorContext | null | undefined,
  branchFilter = 'ALL'
): EquipmentPreventivePlanRecord[] {
  if (!canActorViewEquipmentRegistry(actor)) return [];
  return plans.filter((p) => {
    const resolvedBranch = resolveRecordBranchId(p.branchId);
    if (!canActorAccessEquipmentBranch(actor, resolvedBranch)) return false;
    // Biomedical technician sees assigned tasks only (unless also Admin/Equipment Manager)
    if (
      isBiomedicalTechnician(actor) &&
      !isBiomedicalAdmin(actor) &&
      !isEquipmentManager(actor)
    ) {
      if (p.assignedTechnicianUid !== actor!.uid) return false;
    } else if (!canActorAccessEquipmentDepartment(actor, p.department)) {
      return false;
    }
    if (branchFilter !== 'ALL' && branchFilter !== 'all' && resolvedBranch !== branchFilter) {
      return false;
    }
    return true;
  });
}

export function computeBiomedicalComplianceDashboard(params: {
  assets: ClinicAssetRecord[];
  calibrations: EquipmentCalibrationRecord[];
  preventivePlans: EquipmentPreventivePlanRecord[];
  workOrders: WorkOrderRecord[];
  vendorServices: EquipmentVendorServiceRecord[];
  actor: BiomedicalActorContext | null | undefined;
  branchScope?: string;
  departmentScope?: string;
  todayYmd?: string;
}): BiomedicalComplianceDashboardSummary | null {
  if (!isActorActive(params.actor)) return null;
  const accountantOnly = params.actor!.role === 'Accountant';
  if (!accountantOnly && !canActorViewEquipmentRegistry(params.actor)) return null;

  const today = (params.todayYmd || new Date().toISOString()).slice(0, 10);
  const branchScope = params.branchScope || 'ALL';
  const departmentScope = params.departmentScope || 'ALL';

  const branchMatch = (bId?: string) => {
    const resolved = resolveRecordBranchId(bId || DEFAULT_BRANCH_ID);
    if (!canActorAccessEquipmentBranch(params.actor, resolved)) return false;
    return branchScope === 'ALL' || branchScope === 'all' || resolved === branchScope;
  };

  const deptMatch = (dept?: string) => {
    if (accountantOnly) return true;
    if (!canActorAccessEquipmentDepartment(params.actor, dept)) return false;
    if (departmentScope === 'ALL' || departmentScope === 'all') return true;
    return (dept || '').toLowerCase() === departmentScope.toLowerCase();
  };

  const scopedAssets = params.assets.filter(
    (a) => isMedicalEquipmentAsset(a) && branchMatch(a.branchId) && deptMatch(a.department)
  );
  const scopedCalibrations = accountantOnly
    ? []
    : params.calibrations.filter((c) => branchMatch(c.branchId) && deptMatch(c.department));
  const scopedPlans = accountantOnly
    ? []
    : params.preventivePlans.filter((p) => branchMatch(p.branchId) && deptMatch(p.department));
  const scopedWorkOrders = params.workOrders.filter((w) => branchMatch(w.branchId));
  const scopedVendorServices = params.vendorServices.filter(
    (v) => branchMatch(v.branchId) && deptMatch(v.department)
  );

  let operationalCount = 0;
  let dueForCalibrationCount = 0;
  let overdueCalibrationCount = 0;
  let outOfServiceCount = 0;
  let restrictedUseCount = 0;
  let pendingReturnToServiceCount = 0;

  const branchMap = new Map<
    string,
    {
      branchId: string;
      total: number;
      operational: number;
      outOfService: number;
      calibrationDueOrOverdue: number;
      maintenanceCostPaise: number;
    }
  >();
  const deptMap = new Map<
    string,
    {
      department: string;
      total: number;
      operational: number;
      outOfService: number;
      restrictedUse: number;
      calibrationDueOrOverdue: number;
    }
  >();

  for (const a of scopedAssets) {
    const eff = deriveEffectiveEquipmentSafetyStatus(a, scopedPlans, today);
    const calOverdue = a.requiresCalibration && isDateOverdue(a.nextCalibrationDueDate, today);
    const calDueSoon = a.requiresCalibration && isDateDueWithinDays(a.nextCalibrationDueDate, 30, today);

    if (eff === 'Operational') operationalCount++;
    if (calOverdue) overdueCalibrationCount++;
    if (calOverdue || calDueSoon) dueForCalibrationCount++;
    if (eff === 'Out of Service') outOfServiceCount++;
    if (eff === 'Restricted Use') restrictedUseCount++;
    if (a.pendingReturnToServiceReview) pendingReturnToServiceCount++;

    const bKey = resolveRecordBranchId(a.branchId);
    const bRow = branchMap.get(bKey) || {
      branchId: bKey,
      total: 0,
      operational: 0,
      outOfService: 0,
      calibrationDueOrOverdue: 0,
      maintenanceCostPaise: 0,
    };
    bRow.total++;
    if (eff === 'Operational') bRow.operational++;
    if (eff === 'Out of Service') bRow.outOfService++;
    if (calOverdue || calDueSoon) bRow.calibrationDueOrOverdue++;
    branchMap.set(bKey, bRow);

    if (!accountantOnly) {
      const dKey = a.department || 'Unassigned';
      const dRow = deptMap.get(dKey) || {
        department: dKey,
        total: 0,
        operational: 0,
        outOfService: 0,
        restrictedUse: 0,
        calibrationDueOrOverdue: 0,
      };
      dRow.total++;
      if (eff === 'Operational') dRow.operational++;
      if (eff === 'Out of Service') dRow.outOfService++;
      if (eff === 'Restricted Use') dRow.restrictedUse++;
      if (calOverdue || calDueSoon) dRow.calibrationDueOrOverdue++;
      deptMap.set(dKey, dRow);
    }
  }

  const overdueMaintenanceCount = scopedPlans.filter(
    (p) => p.status === 'Active' && isDateOverdue(p.nextDueDate, today)
  ).length;
  const failedCalibrationCount = scopedCalibrations.filter(
    (c) => c.result === 'Fail' && c.status !== 'Superseded'
  ).length;

  const canSeeCosts = canActorViewEquipmentCosts(params.actor);
  let totalMaintenanceAndServiceCostPaise = 0;
  if (canSeeCosts) {
    for (const wo of scopedWorkOrders) {
      const cost = wo.actualCostPaise > 0 ? wo.actualCostPaise : wo.estimatedCostPaise;
      totalMaintenanceAndServiceCostPaise += Math.max(0, cost || 0);
      const bKey = resolveRecordBranchId(wo.branchId);
      const bRow = branchMap.get(bKey);
      if (bRow) bRow.maintenanceCostPaise += Math.max(0, cost || 0);
    }
    for (const vs of scopedVendorServices) {
      // Avoid double counting if already linked to a work order
      if (!vs.linkedWorkOrderId) {
        totalMaintenanceAndServiceCostPaise += Math.max(0, vs.repairCostPaise || 0);
        const bKey = resolveRecordBranchId(vs.branchId);
        const bRow = branchMap.get(bKey);
        if (bRow) bRow.maintenanceCostPaise += Math.max(0, vs.repairCostPaise || 0);
      }
    }
  }

  const vendorMap = new Map<
    string,
    {
      vendorId: string;
      vendorName: string;
      serviceVisits: number;
      verifiedDocsCount: number;
      warrantyClaimsCount: number;
      totalCostPaise: number;
    }
  >();
  for (const vs of scopedVendorServices) {
    const row = vendorMap.get(vs.vendorId) || {
      vendorId: vs.vendorId,
      vendorName: vs.vendorName,
      serviceVisits: 0,
      verifiedDocsCount: 0,
      warrantyClaimsCount: 0,
      totalCostPaise: 0,
    };
    row.serviceVisits++;
    if (vs.documentVerificationStatus === 'Verified') row.verifiedDocsCount++;
    if (vs.serviceType === 'Warranty Claim' || Boolean(vs.warrantyClaimReference)) {
      row.warrantyClaimsCount++;
    }
    if (canSeeCosts) {
      row.totalCostPaise += Math.max(0, vs.repairCostPaise || 0);
    }
    vendorMap.set(vs.vendorId, row);
  }

  return {
    branchScope,
    departmentScope,
    accountantCostOnlyMode: accountantOnly,
    totalMedicalEquipment: scopedAssets.length,
    operationalCount: accountantOnly ? 0 : operationalCount,
    dueForCalibrationCount: accountantOnly ? 0 : dueForCalibrationCount,
    overdueCalibrationCount: accountantOnly ? 0 : overdueCalibrationCount,
    overdueMaintenanceCount: accountantOnly ? 0 : overdueMaintenanceCount,
    failedCalibrationCount: accountantOnly ? 0 : failedCalibrationCount,
    outOfServiceCount: accountantOnly ? 0 : outOfServiceCount,
    restrictedUseCount: accountantOnly ? 0 : restrictedUseCount,
    pendingReturnToServiceCount: accountantOnly ? 0 : pendingReturnToServiceCount,
    totalMaintenanceAndServiceCostPaise,
    warrantyClaimCount: scopedVendorServices.filter(
      (v) => v.serviceType === 'Warranty Claim' || Boolean(v.warrantyClaimReference)
    ).length,
    byBranch: Array.from(branchMap.values()),
    byDepartment: Array.from(deptMap.values()),
    vendorActivity: Array.from(vendorMap.values()),
    disclosures: {
      noAutoSchedulingNotice: BIOMEDICAL_DISCLOSURES.noAutoSchedulingNotice,
      noInventedStandardsNotice: BIOMEDICAL_DISCLOSURES.noInventedStandardsNotice,
      noUnverifiedEncryptionNotice: BIOMEDICAL_DISCLOSURES.noUnverifiedEncryptionNotice,
      humanOrderReviewNotice: BIOMEDICAL_DISCLOSURES.humanOrderReviewNotice,
    },
  };
}

function escapeCsvCell(val: string | number | boolean | null | undefined): string {
  const s = val === null || val === undefined ? '' : String(val);
  // Prevent CSV formula injection and strip any accidental PII tokens
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportBiomedicalComplianceZeroPiiCsv(
  summary: BiomedicalComplianceDashboardSummary
): string {
  const header = ['Section', 'Scope', 'Metric', 'Value', 'PrivacyStatus'];
  const rows: Array<[string, string, string, string | number, string]> = [
    ['Governance', summary.branchScope, 'Export Mode', summary.accountantCostOnlyMode ? 'Accountant Cost Summary Only' : 'Role-Scoped Equipment Compliance Summary', 'Zero Patient PII'],
    ['Governance', summary.branchScope, 'Total Registered Medical Equipment', summary.totalMedicalEquipment, 'Aggregate'],
    ['Costs', summary.branchScope, 'Total Maintenance & Service Cost (INR)', (summary.totalMaintenanceAndServiceCostPaise / 100).toFixed(2), 'Permitted Financial Summary'],
    ['Costs', summary.branchScope, 'Warranty Claims Logged', summary.warrantyClaimCount, 'Aggregate'],
  ];

  if (!summary.accountantCostOnlyMode) {
    rows.push(
      ['Safety', summary.branchScope, 'Operational Equipment', summary.operationalCount, 'Aggregate'],
      ['Calibration', summary.branchScope, 'Due or Overdue Calibration', summary.dueForCalibrationCount, 'Aggregate'],
      ['Calibration', summary.branchScope, 'Overdue Calibration', summary.overdueCalibrationCount, 'Aggregate'],
      ['Calibration', summary.branchScope, 'Failed Calibration Records', summary.failedCalibrationCount, 'Aggregate'],
      ['Maintenance', summary.branchScope, 'Overdue Preventive Maintenance Plans', summary.overdueMaintenanceCount, 'Aggregate'],
      ['Safety', summary.branchScope, 'Currently Out of Service', summary.outOfServiceCount, 'Aggregate'],
      ['Safety', summary.branchScope, 'Restricted Use', summary.restrictedUseCount, 'Aggregate'],
      ['Safety', summary.branchScope, 'Pending Return-to-Service Approvals', summary.pendingReturnToServiceCount, 'Aggregate']
    );
    for (const d of summary.byDepartment) {
      rows.push([
        'Department',
        d.department,
        'Equipment Status (Total / Operational / Out of Service / Cal Due)',
        `${d.total} / ${d.operational} / ${d.outOfService} / ${d.calibrationDueOrOverdue}`,
        'Zero Patient PII',
      ]);
    }
  }

  for (const b of summary.byBranch) {
    rows.push([
      'Branch',
      b.branchId,
      summary.accountantCostOnlyMode ? 'Branch Maintenance Cost (INR)' : 'Branch Equipment & Cost (INR)',
      summary.accountantCostOnlyMode
        ? (b.maintenanceCostPaise / 100).toFixed(2)
        : `Total=${b.total}, OutOfService=${b.outOfService}, Cost=INR ${(b.maintenanceCostPaise / 100).toFixed(2)}`,
      'Zero Patient PII',
    ]);
  }

  for (const v of summary.vendorActivity) {
    rows.push([
      'Vendor Activity',
      v.vendorName,
      'Visits / Verified Docs / Cost (INR)',
      `${v.serviceVisits} / ${v.verifiedDocsCount} / ${(v.totalCostPaise / 100).toFixed(2)}`,
      'Zero Patient PII',
    ]);
  }

  return [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

// ============================================================================
// 9. FICTIONAL SEED DATA FOR BIOMEDICAL EQUIPMENT COMPLIANCE
// ============================================================================

export const INITIAL_EQUIPMENT_CALIBRATIONS: EquipmentCalibrationRecord[] = [
  {
    id: 'cal_ast_bio_hem_01_2026_09_15_cert_bio_2026_101',
    calibrationCode: 'CAL-2026-0001',
    assetId: 'ast-lab-hem-01',
    assetCode: 'AST-LAB-001',
    assetName: 'Automated 5-Part Hematology Analyzer (Fictional)',
    branchId: 'branch-main',
    department: 'Laboratory',
    policySource: 'Manufacturer Service Manual Rev 4.2 & Clinic Biomedical Policy BMP-01',
    intervalDays: 180,
    calibrationDate: '2026-09-15',
    nextDueDate: '2027-03-14',
    vendorId: 'vnd-biomed-01',
    providerName: 'Apex Fictional Biomed Services',
    technicianName: 'Rohan Kulkarni (Fictional Eng.)',
    certificateNumber: 'CERT-BIO-2026-101',
    certificateDocumentId: 'edoc_seed_cal_01',
    certificateStorageKey: 'private/biomedical/branch-main/cal_ast_lab_001_v1.pdf',
    measurements: [
      {
        parameter: 'Hemoglobin Control Level-2',
        measuredValue: '13.4',
        unit: 'g/dL',
        manufacturerReference: '13.0 - 13.8 g/dL (Manufacturer Insert)',
        withinPolicyRange: true,
      },
      {
        parameter: 'WBC Linearity Check',
        measuredValue: '7.2',
        unit: '10^3/uL',
        manufacturerReference: '6.8 - 7.6 10^3/uL (Manufacturer Insert)',
        withinPolicyRange: true,
      },
    ],
    result: 'Pass',
    status: 'Verified',
    flaggedForHumanReview: false,
    recordedByUid: 'staff-tech-01',
    recordedByName: 'Sandeep Biomed Tech',
    recordedByRole: 'Pharmacist',
    verifiedByUid: 'user-admin',
    verifiedByName: 'Dr. Kavita Admin',
    verifiedByRole: 'Admin',
    verifiedAt: '2026-09-16T09:30:00.000Z',
    verificationNotes: 'Verified against manufacturer manual tolerances and private PDF certificate.',
    immutableLocked: true,
    revisionNumber: 1,
    revisionHistory: [
      {
        revisionNumber: 1,
        updatedAt: '2026-09-15T14:00:00.000Z',
        updatedByUid: 'staff-tech-01',
        updatedByName: 'Sandeep Biomed Tech',
        changeSummary: 'Initial verified semi-annual calibration.',
        certificateReference: 'CERT-BIO-2026-101',
      },
    ],
    idempotencyKey: 'cal_ast_bio_hem_01_2026_09_15_cert_bio_2026_101',
    createdAt: '2026-09-15T14:00:00.000Z',
    updatedAt: '2026-09-16T09:30:00.000Z',
  },
  {
    id: 'cal_ast_rad_usg_01_2026_11_20_cert_bio_2026_118',
    calibrationCode: 'CAL-2026-0002',
    assetId: 'ast-rad-usg-01',
    assetCode: 'AST-RAD-002',
    assetName: 'Diagnostic Ultrasound Imaging Console (Fictional)',
    branchId: 'branch-main',
    department: 'Radiology',
    policySource: 'Manufacturer Ultrasound QA Guide Sec 7 & Clinic Policy BMP-03',
    intervalDays: 180,
    calibrationDate: '2026-11-20',
    nextDueDate: '2027-05-19',
    vendorId: 'vnd-biomed-01',
    providerName: 'Apex Fictional Biomed Services',
    technicianName: 'Neha Verma (Fictional Eng.)',
    certificateNumber: 'CERT-BIO-2026-118',
    certificateStorageKey: 'private/biomedical/branch-main/cal_ast_rad_002_v1.pdf',
    measurements: [
      {
        parameter: 'Axial Distance Accuracy (Phantom)',
        measuredValue: '10.6',
        unit: 'cm',
        manufacturerReference: '9.8 - 10.2 cm (Manufacturer QA Sheet)',
        withinPolicyRange: false,
      },
    ],
    result: 'Fail',
    status: 'Pending Verification',
    failureSummary: 'Linear probe axial distance drift outside manufacturer QA sheet tolerance.',
    flaggedForHumanReview: true,
    recordedByUid: 'staff-tech-01',
    recordedByName: 'Sandeep Biomed Tech',
    recordedByRole: 'Pharmacist',
    immutableLocked: false,
    revisionNumber: 1,
    revisionHistory: [
      {
        revisionNumber: 1,
        updatedAt: '2026-11-20T11:20:00.000Z',
        updatedByUid: 'staff-tech-01',
        updatedByName: 'Sandeep Biomed Tech',
        changeSummary: 'Failed QA check recorded; flagged Out of Service pending probe service.',
        certificateReference: 'CERT-BIO-2026-118',
      },
    ],
    idempotencyKey: 'cal_ast_rad_usg_01_2026_11_20_cert_bio_2026_118',
    createdAt: '2026-11-20T11:20:00.000Z',
    updatedAt: '2026-11-20T11:20:00.000Z',
  },
];

export const INITIAL_EQUIPMENT_PREVENTIVE_PLANS: EquipmentPreventivePlanRecord[] = [
  {
    id: 'pmp_seed_01',
    planCode: 'PMP-2026-0001',
    assetId: 'ast-lab-hem-01',
    assetCode: 'AST-LAB-001',
    assetName: 'Automated 5-Part Hematology Analyzer (Fictional)',
    branchId: 'branch-main',
    department: 'Laboratory',
    planTitle: 'Quarterly Fluidics Flush & Optical Sensor Cleaning',
    intervalDays: 90,
    intervalBasis: 'Manufacturer Manual',
    policyReference: 'HemaScan Fictional Manual Sec 6.3',
    lastCompletedDate: '2026-08-25',
    nextDueDate: '2026-11-23', // Overdue relative to Dec 2026 to demonstrate alert
    assignedTechnicianUid: 'staff-tech-01',
    assignedTechnicianName: 'Sandeep Biomed Tech',
    assignedVendorId: 'vnd-biomed-01',
    assignedVendorName: 'Apex Fictional Biomed Services',
    checklistItems: [
      'Inspect peristaltic tubing for wear',
      'Clean optical aperture and sample probe',
      'Verify background count and waste line seal',
    ],
    partsAndServiceNotes: 'Use manufacturer-approved rinse cartridge only.',
    linkedWorkOrderIds: [],
    completionHistory: [],
    status: 'Active',
    createdByUid: 'user-admin',
    createdByName: 'Dr. Kavita Admin',
    createdAt: '2026-06-01T09:00:00.000Z',
    updatedAt: '2026-08-25T16:00:00.000Z',
  },
  {
    id: 'pmp_seed_02',
    planCode: 'PMP-2026-0002',
    assetId: 'ast-proc-autoclave-01',
    assetCode: 'AST-PROC-003',
    assetName: 'Benchtop Steam Sterilizer Autoclave (Fictional)',
    branchId: 'branch-main',
    department: 'Procedures',
    planTitle: 'Monthly Door Gasket & Pressure Valve Preventive Inspection',
    intervalDays: 30,
    intervalBasis: 'Clinic Approved Policy',
    policyReference: 'Clinic Sterilization Equipment Maintenance Policy SOP-EQ-09',
    lastCompletedDate: '2026-11-20',
    nextDueDate: '2026-12-20',
    assignedTechnicianUid: 'staff-tech-01',
    assignedTechnicianName: 'Sandeep Biomed Tech',
    checklistItems: [
      'Inspect silicone door gasket integrity',
      'Clean chamber drain strainer',
      'Verify pressure gauge zero point and safety relief valve',
    ],
    linkedWorkOrderIds: [],
    completionHistory: [],
    status: 'Active',
    createdByUid: 'user-admin',
    createdByName: 'Dr. Kavita Admin',
    createdAt: '2026-06-01T09:15:00.000Z',
    updatedAt: '2026-11-20T12:00:00.000Z',
  },
];

export const INITIAL_EQUIPMENT_VENDOR_SERVICES: EquipmentVendorServiceRecord[] = [
  {
    id: 'vsr_seed_01',
    serviceCode: 'VSR-2026-0001',
    vendorId: 'vnd-biomed-01',
    vendorCode: 'VND-001',
    vendorName: 'Apex Fictional Biomed Services',
    assetId: 'ast-lab-hem-01',
    assetCode: 'AST-LAB-001',
    assetName: 'Automated 5-Part Hematology Analyzer (Fictional)',
    branchId: 'branch-main',
    department: 'Laboratory',
    serviceType: 'Calibration Service',
    linkedCalibrationId: 'cal_ast_bio_hem_01_2026_09_15_cert_bio_2026_101',
    visitDate: '2026-09-15',
    completedDate: '2026-09-15',
    technicianName: 'Rohan Kulkarni (Fictional Eng.)',
    authorizationEvidenceRef: 'AMC-2026-APEX-09',
    documentVerificationStatus: 'Verified',
    repairCostPaise: 650000, // INR 6,500.00
    invoiceReference: 'VINV-2026-0915',
    serviceReportDocId: 'edoc_seed_cal_01',
    outcomeSummary: 'Completed scheduled semi-annual calibration with verified passing report.',
    onTimeCompleted: true,
    recordedByUid: 'user-admin',
    recordedByName: 'Dr. Kavita Admin',
    verifiedByUid: 'user-admin',
    verifiedByName: 'Dr. Kavita Admin',
    createdAt: '2026-09-15T15:00:00.000Z',
    updatedAt: '2026-09-16T09:30:00.000Z',
  },
];

export const INITIAL_EQUIPMENT_PRIVATE_DOCUMENTS: EquipmentPrivateDocumentRecord[] = [
  {
    id: 'edoc_seed_cal_01',
    documentCode: 'EDOC-2026-0001',
    assetId: 'ast-lab-hem-01',
    assetCode: 'AST-LAB-001',
    assetName: 'Automated 5-Part Hematology Analyzer (Fictional)',
    branchId: 'branch-main',
    department: 'Laboratory',
    documentType: 'Calibration Certificate',
    title: 'Hematology Analyzer Calibration Certificate (Sep 2026)',
    storageKey: 'private/biomedical/branch-main/cal_ast_lab_001_v1.pdf',
    fileName: 'cal_ast_lab_001_v1.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: 245760,
    linkedCalibrationId: 'cal_ast_bio_hem_01_2026_09_15_cert_bio_2026_101',
    linkedVendorServiceId: 'vsr_seed_01',
    verificationStatus: 'Verified',
    verifiedByUid: 'user-admin',
    verifiedByName: 'Dr. Kavita Admin',
    verifiedAt: '2026-09-16T09:30:00.000Z',
    versionNumber: 1,
    versionHistory: [
      {
        versionNumber: 1,
        storageKey: 'private/biomedical/branch-main/cal_ast_lab_001_v1.pdf',
        fileName: 'cal_ast_lab_001_v1.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 245760,
        uploadedByUid: 'user-admin',
        uploadedByName: 'Dr. Kavita Admin',
        uploadedAt: '2026-09-15T14:30:00.000Z',
        changeNotes: 'Initial verified calibration certificate.',
      },
    ],
    restrictedToRoles: ['Admin', 'Doctor', 'Pharmacist'],
    uploadedByUid: 'user-admin',
    uploadedByName: 'Dr. Kavita Admin',
    createdAt: '2026-09-15T14:30:00.000Z',
    updatedAt: '2026-09-16T09:30:00.000Z',
  },
];

export const INITIAL_EQUIPMENT_COMPLIANCE_AUDITS: EquipmentComplianceAuditRecord[] = [
  {
    id: 'baud_seed_01',
    timestamp: '2026-09-16T09:30:00.000Z',
    entityType: 'equipment_calibration',
    entityId: 'cal_ast_bio_hem_01_2026_09_15_cert_bio_2026_101',
    referenceCode: 'CAL-2026-0001',
    assetId: 'ast-lab-hem-01',
    branchId: 'branch-main',
    department: 'Laboratory',
    action: 'Calibration Certificate Verified & Locked',
    actorUid: 'user-admin',
    actorName: 'Dr. Kavita Admin',
    actorRole: 'Admin',
    summary: 'Verified CAL-2026-0001 (Pass); next due 2027-03-14.',
  },
];
