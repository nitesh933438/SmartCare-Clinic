import {
  ClinicBranch,
  Patient,
  PatientSafetyAlert,
  PatientSafetyAlertAcknowledgement,
  PatientSafetyAlertAuditEntry,
  PatientSafetyAlertCategory,
  PatientSafetyAlertDashboardSummary,
  PatientSafetyAlertReviewDecision,
  PatientSafetyAlertSeverity,
  PatientSafetyAlertSource,
  PatientSafetyAlertStatus,
  PatientSafetyAlertVersionEntry,
  StaffMember,
  StaffRole,
} from '../types/clinic';
import { canStaffAccessBranch } from './branchIsolation';

export interface SafetyAlertActorContext {
  uid: string;
  name: string;
  role: StaffRole | 'Patient';
  branchId?: string;
  branchIds?: string[];
  status?: string;
  isPatientSession?: boolean;
  patientRecordId?: string;
}

export const PSA_CATEGORIES: PatientSafetyAlertCategory[] = [
  'Known allergies',
  'Adverse drug reactions',
  'Medication safety warnings',
  'Critical clinical history',
  'Infection prevention precautions',
  'Fall and mobility risks',
  'Relevant procedure-related precautions',
  'Other doctor-verified safety concerns',
];

export const PSA_SEVERITIES: PatientSafetyAlertSeverity[] = [
  'Low',
  'Moderate',
  'High',
  'Critical / STAT',
];

export const PSA_STATUSES: PatientSafetyAlertStatus[] = [
  'Draft',
  'Submitted for Verification',
  'Verified',
  'Active',
  'Review Required',
  'Resolved',
  'Archived',
  'Rejected',
];

export const PSA_SOURCES: PatientSafetyAlertSource[] = [
  'Doctor Verified',
  'Clinical Encounter',
  'Diagnostic / Lab Finding',
  'Pharmacy Clinical Review',
  'Patient Reported & Clinically Validated',
  'External Medical Record',
];

export const PHARMACIST_ALLOWED_CATEGORIES: ReadonlySet<PatientSafetyAlertCategory> = new Set([
  'Known allergies',
  'Adverse drug reactions',
  'Medication safety warnings',
]);

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function formatAlertReference(existingCount: number, year?: string): string {
  const safeYear = year || new Date().getFullYear().toString();
  const num = (existingCount + 1).toString().padStart(4, '0');
  return `PSA-${safeYear}-${num}`;
}

// ============================================================================
// 1. Role-Based Access Control & Branch Permissions
// ============================================================================

export function canActorAccessAlertsModule(
  actor: SafetyAlertActorContext | null | undefined
): boolean {
  if (!actor || !actor.uid || !actor.role) return false;
  if (actor.isPatientSession || actor.role === 'Patient') return false;
  if (actor.role === 'Accountant') return false; // Strictly blocked
  return (
    actor.role === 'Admin' ||
    actor.role === 'Doctor' ||
    actor.role === 'Pharmacist' ||
    actor.role === 'Receptionist'
  );
}

export function canActorCreateAlert(
  actor: SafetyAlertActorContext | null | undefined,
  category: PatientSafetyAlertCategory
): { allowed: boolean; reason?: string } {
  if (!actor) return { allowed: false, reason: 'Authentication required.' };
  if (actor.isPatientSession || actor.role === 'Patient') {
    return { allowed: false, reason: 'Patient sessions cannot author clinical safety alerts.' };
  }
  if (actor.role === 'Accountant') {
    return { allowed: false, reason: 'Accountants have no access to clinical safety alert creation.' };
  }
  if (actor.role === 'Receptionist') {
    return { allowed: false, reason: 'Receptionists are restricted from authoring clinical alerts.' };
  }
  if (actor.role === 'Pharmacist') {
    if (!PHARMACIST_ALLOWED_CATEGORIES.has(category)) {
      return {
        allowed: false,
        reason: `Pharmacists may only create medication-related safety alerts (${Array.from(PHARMACIST_ALLOWED_CATEGORIES).join(', ')}).`,
      };
    }
    return { allowed: true };
  }
  if (actor.role === 'Doctor' || actor.role === 'Admin') {
    return { allowed: true };
  }
  return { allowed: false, reason: 'Unauthorized role.' };
}

export function canActorVerifyAlert(
  actor: SafetyAlertActorContext | null | undefined,
  alert: PatientSafetyAlert
): { allowed: boolean; reason?: string } {
  if (!actor) return { allowed: false, reason: 'Authentication required.' };
  if (actor.role !== 'Doctor' && actor.role !== 'Admin') {
    return {
      allowed: false,
      reason: 'Only authorized medical doctors or clinical admins can verify clinical safety alerts.',
    };
  }
  if (alert.status === 'Verified' || alert.status === 'Active') {
    return { allowed: false, reason: 'This safety alert is already verified.' };
  }
  if (alert.status === 'Resolved' || alert.status === 'Archived' || alert.status === 'Rejected') {
    return {
      allowed: false,
      reason: `Cannot verify an alert in ${alert.status} state.`,
    };
  }
  return { allowed: true };
}

export function canActorAcknowledgeAlert(
  actor: SafetyAlertActorContext | null | undefined,
  alert: PatientSafetyAlert
): { allowed: boolean; reason?: string } {
  if (!actor || !actor.uid) return { allowed: false, reason: 'Authentication required.' };
  if (actor.isPatientSession || actor.role === 'Patient') {
    return { allowed: false, reason: 'Patient portal users cannot record clinical acknowledgements.' };
  }
  if (actor.role === 'Accountant') {
    return { allowed: false, reason: 'Accountants cannot view or acknowledge clinical alerts.' };
  }
  if (alert.status !== 'Active' && alert.status !== 'Verified' && alert.status !== 'Review Required') {
    return {
      allowed: false,
      reason: `Only active, verified, or review-required alerts may be acknowledged (current: ${alert.status}).`,
    };
  }
  if (actor.role === 'Receptionist') {
    // Receptionists may only acknowledge non-clinical operational precautions (e.g. Fall and mobility risks)
    if (alert.category !== 'Fall and mobility risks') {
      return {
        allowed: false,
        reason: 'Receptionists may only acknowledge non-clinical mobility and physical assistance precautions.',
      };
    }
  }
  return { allowed: true };
}

export function canActorAmendAlert(
  actor: SafetyAlertActorContext | null | undefined,
  alert: PatientSafetyAlert
): { allowed: boolean; reason?: string } {
  if (!actor) return { allowed: false, reason: 'Authentication required.' };
  if (actor.role === 'Doctor' || actor.role === 'Admin') {
    return { allowed: true };
  }
  if (actor.role === 'Pharmacist' && PHARMACIST_ALLOWED_CATEGORIES.has(alert.category)) {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason: 'Only attending doctors, pharmacists (for medication alerts), or admins may amend safety alerts.',
  };
}

export function canActorResolveOrArchive(
  actor: SafetyAlertActorContext | null | undefined
): { allowed: boolean; reason?: string } {
  if (!actor) return { allowed: false, reason: 'Authentication required.' };
  if (actor.role === 'Doctor' || actor.role === 'Admin') {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason: 'Only medical doctors or clinic administrators are authorized to resolve or archive safety alerts.',
  };
}

export function canStaffAccessAlertBranch(
  actor: SafetyAlertActorContext | null | undefined,
  alert: PatientSafetyAlert
): boolean {
  if (!actor) return false;
  if (actor.role === 'Admin') return true;
  if (alert.branchVisibility === 'All Branches') return true;
  return canStaffAccessBranch(
    { role: actor.role as StaffRole, branchId: actor.branchId, branchIds: actor.branchIds },
    alert.branchId
  );
}

// ============================================================================
// 2. Data Sanitation & Patient Masking
// ============================================================================

export function sanitizeAlertForViewer(
  alert: PatientSafetyAlert,
  actor: SafetyAlertActorContext | null | undefined
): PatientSafetyAlert {
  if (!actor) return alert;

  // Receptionist view masking: conceal sensitive clinical rationale & details
  if (actor.role === 'Receptionist') {
    const isOperationalOnly = alert.category === 'Fall and mobility risks';
    return {
      ...alert,
      clinicalRationale: undefined,
      supportingReference: undefined,
      description: isOperationalOnly
        ? alert.description
        : '[Clinical details restricted to clinical staff. Verify with attending clinician.]',
    };
  }

  return alert;
}

export function filterAlertsForActor(
  alerts: PatientSafetyAlert[],
  actor: SafetyAlertActorContext | null | undefined
): PatientSafetyAlert[] {
  if (!actor || !canActorAccessAlertsModule(actor)) return [];

  return alerts
    .filter((a) => a.isCurrentVersion)
    .filter((a) => canStaffAccessAlertBranch(actor, a))
    .map((a) => sanitizeAlertForViewer(a, actor));
}

export function filterAlertsForPatientPortal(
  alerts: PatientSafetyAlert[],
  patientId: string
): PatientSafetyAlert[] {
  return alerts
    .filter((a) => a.isCurrentVersion)
    .filter((a) => a.patientId === patientId)
    .filter((a) => a.patientPortalApproved === true)
    .filter((a) => a.status === 'Active' || a.status === 'Verified')
    .map((a) => ({
      ...a,
      clinicalRationale: undefined,
      supportingReference: undefined,
      auditHistory: [],
      acknowledgements: [],
      versionHistory: [],
      description: a.patientFacingSummary || a.title,
    }));
}

// ============================================================================
// 3. Safety Alert Lifecycle Operations
// ============================================================================

export function calculateDefaultReviewDueDate(
  severity: PatientSafetyAlertSeverity,
  fromDateIso?: string
): string {
  const base = fromDateIso ? new Date(fromDateIso) : new Date();
  let daysToAdd = 180; // 6 months default for Moderate
  if (severity === 'Critical / STAT') {
    daysToAdd = 30; // 1 month
  } else if (severity === 'High') {
    daysToAdd = 90; // 3 months
  } else if (severity === 'Low') {
    daysToAdd = 365; // 1 year
  }
  const target = new Date(base.getTime() + daysToAdd * 24 * 60 * 60 * 1000);
  return target.toISOString().slice(0, 10);
}

export function createPatientSafetyAlertRecord(params: {
  actor: SafetyAlertActorContext;
  patient: Pick<Patient, 'id' | 'patientId' | 'name' | 'age' | 'gender'>;
  category: PatientSafetyAlertCategory;
  title: string;
  description: string;
  clinicalRationale?: string;
  severity: PatientSafetyAlertSeverity;
  source: PatientSafetyAlertSource;
  supportingReference?: string;
  branchId: string;
  branchVisibility?: 'Single Branch' | 'All Branches';
  submitForVerification?: boolean;
  verifyImmediately?: boolean;
  verificationNotes?: string;
  assignedReviewerUid?: string;
  assignedReviewerName?: string;
  reviewDueDate?: string;
  patientPortalApproved?: boolean;
  patientFacingSummary?: string;
  existingAlertsCount: number;
  nowIso?: string;
}): { record?: PatientSafetyAlert; error?: string } {
  const { actor, patient, category, title, description, severity } = params;

  const authCheck = canActorCreateAlert(actor, category);
  if (!authCheck.allowed) {
    return { error: authCheck.reason };
  }

  if (!title || title.trim().length < 3) {
    return { error: 'Alert title must be at least 3 characters.' };
  }
  if (!description || description.trim().length < 5) {
    return { error: 'Clinical description must be at least 5 characters.' };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const year = nowIso.slice(0, 4);
  const alertReference = formatAlertReference(params.existingAlertsCount, year);

  let initialStatus: PatientSafetyAlertStatus = 'Draft';
  if (params.verifyImmediately) {
    if (actor.role !== 'Doctor' && actor.role !== 'Admin') {
      return { error: 'Only medical doctors or admins can immediately verify a safety alert.' };
    }
    initialStatus = 'Active';
  } else if (params.submitForVerification) {
    initialStatus = 'Submitted for Verification';
  }

  const dueDate =
    params.reviewDueDate || calculateDefaultReviewDueDate(severity, nowIso);

  const initialAudit: PatientSafetyAlertAuditEntry[] = [
    {
      id: makeId('psaaud'),
      action: 'Created',
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role as StaffRole,
      timestamp: nowIso,
      details: `Created ${severity} safety alert ${alertReference} (${category}): "${title.trim()}".`,
    },
  ];

  let verifiedAt: string | undefined;
  let verifiedByUid: string | undefined;
  let verifiedByName: string | undefined;
  let verifiedByRole: StaffRole | undefined;

  if (params.verifyImmediately) {
    verifiedAt = nowIso;
    verifiedByUid = actor.uid;
    verifiedByName = actor.name;
    verifiedByRole = actor.role as StaffRole;
    initialAudit.push({
      id: makeId('psaaud'),
      action: 'Verified',
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role as StaffRole,
      timestamp: nowIso,
      details: `Directly verified and activated alert ${alertReference}.`,
      reason: params.verificationNotes,
    });
  } else if (params.submitForVerification) {
    initialAudit.push({
      id: makeId('psaaud'),
      action: 'SubmittedForVerification',
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role as StaffRole,
      timestamp: nowIso,
      details: `Submitted alert ${alertReference} for doctor verification.`,
    });
  }

  const record: PatientSafetyAlert = {
    id: makeId('psa'),
    alertReference,
    patientId: patient.id,
    patientCode: patient.patientId,
    patientName: patient.name,
    patientAgeGender: patient.age && patient.gender ? `${patient.age}y / ${patient.gender}` : undefined,
    category,
    title: title.trim(),
    description: description.trim(),
    clinicalRationale: params.clinicalRationale?.trim() || undefined,
    severity,
    source: params.source,
    supportingReference: params.supportingReference?.trim() || undefined,
    branchId: params.branchId,
    branchVisibility: params.branchVisibility || 'All Branches',
    status: initialStatus,
    version: 1,
    isCurrentVersion: true,
    verifiedAt,
    verifiedByUid,
    verifiedByName,
    verifiedByRole,
    verificationNotes: params.verificationNotes?.trim() || undefined,
    assignedReviewerUid: params.assignedReviewerUid,
    assignedReviewerName: params.assignedReviewerName,
    reviewDueDate: dueDate,
    patientPortalApproved: Boolean(params.patientPortalApproved),
    patientFacingSummary: params.patientFacingSummary?.trim() || undefined,
    safetyNotice: true,
    noAutoFactNotice: true,
    acknowledgements: [],
    versionHistory: [],
    auditHistory: initialAudit,
    createdByUid: actor.uid,
    createdByName: actor.name,
    createdByRole: actor.role as StaffRole,
    createdAt: nowIso,
    updatedByUid: actor.uid,
    updatedByName: actor.name,
    updatedAt: nowIso,
  };

  return { record };
}

export function submitAlertForVerification(params: {
  alert: PatientSafetyAlert;
  actor: SafetyAlertActorContext;
  notes?: string;
  nowIso?: string;
}): { updated?: PatientSafetyAlert; error?: string } {
  const { alert, actor } = params;
  if (alert.status !== 'Draft') {
    return { error: `Only Draft alerts can be submitted for verification (current: ${alert.status}).` };
  }
  const nowIso = params.nowIso || new Date().toISOString();

  const updated: PatientSafetyAlert = {
    ...alert,
    status: 'Submitted for Verification',
    updatedByUid: actor.uid,
    updatedByName: actor.name,
    updatedAt: nowIso,
    auditHistory: [
      ...alert.auditHistory,
      {
        id: makeId('psaaud'),
        action: 'SubmittedForVerification',
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role as StaffRole,
        timestamp: nowIso,
        details: `Submitted alert ${alert.alertReference} for clinical verification.`,
        reason: params.notes,
      },
    ],
  };

  return { updated };
}

export function verifyPatientSafetyAlertRecord(params: {
  alert: PatientSafetyAlert;
  actor: SafetyAlertActorContext;
  verificationNotes?: string;
  nowIso?: string;
}): { updated?: PatientSafetyAlert; error?: string } {
  const { alert, actor } = params;
  const check = canActorVerifyAlert(actor, alert);
  if (!check.allowed) {
    return { error: check.reason };
  }

  const nowIso = params.nowIso || new Date().toISOString();

  const updated: PatientSafetyAlert = {
    ...alert,
    status: 'Active',
    verifiedAt: nowIso,
    verifiedByUid: actor.uid,
    verifiedByName: actor.name,
    verifiedByRole: actor.role as StaffRole,
    verificationNotes: params.verificationNotes?.trim() || alert.verificationNotes,
    updatedByUid: actor.uid,
    updatedByName: actor.name,
    updatedAt: nowIso,
    auditHistory: [
      ...alert.auditHistory,
      {
        id: makeId('psaaud'),
        action: 'Verified',
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role as StaffRole,
        timestamp: nowIso,
        details: `Verified and activated alert ${alert.alertReference}.`,
        reason: params.verificationNotes,
      },
    ],
  };

  return { updated };
}

export function rejectPatientSafetyAlertRecord(params: {
  alert: PatientSafetyAlert;
  actor: SafetyAlertActorContext;
  rejectionReason: string;
  nowIso?: string;
}): { updated?: PatientSafetyAlert; error?: string } {
  const { alert, actor } = params;
  if (actor.role !== 'Doctor' && actor.role !== 'Admin') {
    return { error: 'Only medical doctors or admins can reject clinical alerts.' };
  }
  if (!params.rejectionReason || params.rejectionReason.trim().length < 5) {
    return { error: 'Rejection reason is required (at least 5 characters).' };
  }
  if (alert.status === 'Resolved' || alert.status === 'Archived') {
    return { error: `Cannot reject an alert in ${alert.status} status.` };
  }

  const nowIso = params.nowIso || new Date().toISOString();

  const updated: PatientSafetyAlert = {
    ...alert,
    status: 'Rejected',
    rejectionReason: params.rejectionReason.trim(),
    rejectedAt: nowIso,
    rejectedByUid: actor.uid,
    rejectedByName: actor.name,
    updatedByUid: actor.uid,
    updatedByName: actor.name,
    updatedAt: nowIso,
    auditHistory: [
      ...alert.auditHistory,
      {
        id: makeId('psaaud'),
        action: 'Rejected',
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role as StaffRole,
        timestamp: nowIso,
        details: `Rejected alert ${alert.alertReference}. Reason: ${params.rejectionReason.trim()}`,
        reason: params.rejectionReason.trim(),
      },
    ],
  };

  return { updated };
}

// ============================================================================
// 4. Alert Acknowledgement & Deduplication
// ============================================================================

export function canStaffAcknowledgeAlert(
  alert: PatientSafetyAlert,
  staffUid: string,
  alertVersion: number,
  encounterReference?: string
): boolean {
  const safeEncounter = (encounterReference || '').trim();
  const existing = alert.acknowledgements.some(
    (ack) =>
      ack.staffUid === staffUid &&
      ack.alertVersion === alertVersion &&
      (ack.encounterReference || '').trim() === safeEncounter
  );
  return !existing;
}

export function acknowledgePatientSafetyAlert(params: {
  alert: PatientSafetyAlert;
  actor: SafetyAlertActorContext;
  encounterReference?: string;
  notes?: string;
  nowIso?: string;
}): { updated?: PatientSafetyAlert; alreadyAcknowledged?: boolean; acknowledgement?: PatientSafetyAlertAcknowledgement; error?: string } {
  const { alert, actor } = params;
  const authCheck = canActorAcknowledgeAlert(actor, alert);
  if (!authCheck.allowed) {
    return { error: authCheck.reason };
  }

  const safeEncounter = (params.encounterReference || '').trim() || undefined;

  // Check deduplication
  const existingAck = alert.acknowledgements.find(
    (ack) =>
      ack.staffUid === actor.uid &&
      ack.alertVersion === alert.version &&
      (ack.encounterReference || '').trim() === (safeEncounter || '')
  );

  if (existingAck) {
    return {
      updated: alert,
      alreadyAcknowledged: true,
      acknowledgement: existingAck,
    };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const newAck: PatientSafetyAlertAcknowledgement = {
    id: makeId('psaack'),
    alertId: alert.id,
    alertVersion: alert.version,
    staffUid: actor.uid,
    staffName: actor.name,
    staffRole: actor.role as StaffRole,
    acknowledgedAt: nowIso,
    encounterReference: safeEncounter,
    notes: params.notes?.trim() || undefined,
    disclaimer:
      'Acknowledged for clinical situational awareness. This acknowledgement does not constitute autonomous treatment determination.',
  };

  const updated: PatientSafetyAlert = {
    ...alert,
    acknowledgements: [...alert.acknowledgements, newAck],
    updatedByUid: actor.uid,
    updatedByName: actor.name,
    updatedAt: nowIso,
    auditHistory: [
      ...alert.auditHistory,
      {
        id: makeId('psaaud'),
        action: 'Acknowledged',
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role as StaffRole,
        timestamp: nowIso,
        details: `Acknowledged v${alert.version} alert ${alert.alertReference}${
          safeEncounter ? ` for encounter ${safeEncounter}` : ''
        }.`,
        reason: params.notes,
      },
    ],
  };

  return { updated, alreadyAcknowledged: false, acknowledgement: newAck };
}

// ============================================================================
// 5. Versioned Amendment Workflow
// ============================================================================

export function amendPatientSafetyAlertRecord(params: {
  alert: PatientSafetyAlert;
  actor: SafetyAlertActorContext;
  amendmentReason: string;
  changes: {
    title?: string;
    description?: string;
    category?: PatientSafetyAlertCategory;
    severity?: PatientSafetyAlertSeverity;
    clinicalRationale?: string;
    branchVisibility?: 'Single Branch' | 'All Branches';
    reviewDueDate?: string;
    patientPortalApproved?: boolean;
    patientFacingSummary?: string;
    assignedReviewerUid?: string;
    assignedReviewerName?: string;
    requireReverification?: boolean;
  };
  nowIso?: string;
}): { updated?: PatientSafetyAlert; error?: string } {
  const { alert, actor, amendmentReason, changes } = params;
  const authCheck = canActorAmendAlert(actor, alert);
  if (!authCheck.allowed) {
    return { error: authCheck.reason };
  }

  if (!amendmentReason || amendmentReason.trim().length < 5) {
    return { error: 'Amendment reason is required (at least 5 characters).' };
  }

  if (alert.status === 'Resolved' || alert.status === 'Archived' || alert.status === 'Rejected') {
    return { error: `Cannot amend a safety alert in ${alert.status} status.` };
  }

  const nowIso = params.nowIso || new Date().toISOString();

  // Snapshot the old version
  const versionSnapshot: PatientSafetyAlertVersionEntry = {
    version: alert.version,
    amendedAt: nowIso,
    amendedByUid: actor.uid,
    amendedByName: actor.name,
    amendedByRole: actor.role as StaffRole,
    amendmentReason: amendmentReason.trim(),
    snapshot: {
      title: alert.title,
      description: alert.description,
      category: alert.category,
      severity: alert.severity,
      clinicalRationale: alert.clinicalRationale,
      status: alert.status,
      reviewDueDate: alert.reviewDueDate,
    },
  };

  const nextVersion = alert.version + 1;
  const newSeverity = changes.severity || alert.severity;
  const materialChange =
    (changes.title !== undefined && changes.title.trim() !== alert.title) ||
    (changes.description !== undefined && changes.description.trim() !== alert.description) ||
    (changes.category !== undefined && changes.category !== alert.category) ||
    (changes.severity !== undefined && changes.severity !== alert.severity);

  // Pharmacists amending active/verified medication warnings or callers requesting re-verification
  // trigger re-verification so unverified material clinical edits are reviewed by a Doctor/Admin.
  const shouldTriggerReverification =
    Boolean(changes.requireReverification) ||
    (actor.role === 'Pharmacist' &&
      materialChange &&
      (alert.status === 'Active' || alert.status === 'Verified' || alert.status === 'Review Required'));

  const nextStatus: PatientSafetyAlertStatus = shouldTriggerReverification
    ? 'Submitted for Verification'
    : alert.status;

  const updated: PatientSafetyAlert = {
    ...alert,
    status: nextStatus,
    version: nextVersion,
    title: changes.title ? changes.title.trim() : alert.title,
    description: changes.description ? changes.description.trim() : alert.description,
    category: changes.category || alert.category,
    severity: newSeverity,
    clinicalRationale:
      changes.clinicalRationale !== undefined
        ? changes.clinicalRationale.trim() || undefined
        : alert.clinicalRationale,
    branchVisibility: changes.branchVisibility || alert.branchVisibility,
    reviewDueDate: changes.reviewDueDate || alert.reviewDueDate,
    assignedReviewerUid:
      changes.assignedReviewerUid !== undefined ? changes.assignedReviewerUid : alert.assignedReviewerUid,
    assignedReviewerName:
      changes.assignedReviewerName !== undefined ? changes.assignedReviewerName : alert.assignedReviewerName,
    patientPortalApproved:
      changes.patientPortalApproved !== undefined
        ? changes.patientPortalApproved
        : alert.patientPortalApproved,
    patientFacingSummary:
      changes.patientFacingSummary !== undefined
        ? changes.patientFacingSummary.trim() || undefined
        : alert.patientFacingSummary,
    amendmentReason: amendmentReason.trim(),
    versionHistory: [...alert.versionHistory, versionSnapshot],
    updatedByUid: actor.uid,
    updatedByName: actor.name,
    updatedAt: nowIso,
    auditHistory: [
      ...alert.auditHistory,
      {
        id: makeId('psaaud'),
        action: 'Amended',
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role as StaffRole,
        timestamp: nowIso,
        details: `Amended to v${nextVersion}${
          shouldTriggerReverification ? ' (re-verification required)' : ''
        }. Reason: ${amendmentReason.trim()}`,
        reason: amendmentReason.trim(),
      },
    ],
  };

  return { updated };
}

// ============================================================================
// 6. Resolution, Archival & Review Management
// ============================================================================

export function resolvePatientSafetyAlertRecord(params: {
  alert: PatientSafetyAlert;
  actor: SafetyAlertActorContext;
  resolutionReason: string;
  nowIso?: string;
}): { updated?: PatientSafetyAlert; error?: string } {
  const { alert, actor, resolutionReason } = params;
  const auth = canActorResolveOrArchive(actor);
  if (!auth.allowed) {
    return { error: auth.reason };
  }
  if (!resolutionReason || resolutionReason.trim().length < 5) {
    return { error: 'Resolution reason is mandatory (at least 5 characters).' };
  }

  const nowIso = params.nowIso || new Date().toISOString();

  const updated: PatientSafetyAlert = {
    ...alert,
    status: 'Resolved',
    resolutionReason: resolutionReason.trim(),
    resolvedAt: nowIso,
    resolvedByUid: actor.uid,
    resolvedByName: actor.name,
    updatedByUid: actor.uid,
    updatedByName: actor.name,
    updatedAt: nowIso,
    auditHistory: [
      ...alert.auditHistory,
      {
        id: makeId('psaaud'),
        action: 'Resolved',
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role as StaffRole,
        timestamp: nowIso,
        details: `Resolved safety alert ${alert.alertReference}. Reason: ${resolutionReason.trim()}`,
        reason: resolutionReason.trim(),
      },
    ],
  };

  return { updated };
}

export function archivePatientSafetyAlertRecord(params: {
  alert: PatientSafetyAlert;
  actor: SafetyAlertActorContext;
  archivalReason: string;
  nowIso?: string;
}): { updated?: PatientSafetyAlert; error?: string } {
  const { alert, actor, archivalReason } = params;
  const auth = canActorResolveOrArchive(actor);
  if (!auth.allowed) {
    return { error: auth.reason };
  }
  if (!archivalReason || archivalReason.trim().length < 5) {
    return { error: 'Archival reason is mandatory (at least 5 characters).' };
  }

  const nowIso = params.nowIso || new Date().toISOString();

  const updated: PatientSafetyAlert = {
    ...alert,
    status: 'Archived',
    archivalReason: archivalReason.trim(),
    archivedAt: nowIso,
    archivedByUid: actor.uid,
    archivedByName: actor.name,
    updatedByUid: actor.uid,
    updatedByName: actor.name,
    updatedAt: nowIso,
    auditHistory: [
      ...alert.auditHistory,
      {
        id: makeId('psaaud'),
        action: 'Archived',
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role as StaffRole,
        timestamp: nowIso,
        details: `Archived safety alert ${alert.alertReference}. Reason: ${archivalReason.trim()}`,
        reason: archivalReason.trim(),
      },
    ],
  };

  return { updated };
}

export function isAlertReviewOverdue(alert: PatientSafetyAlert, nowIso?: string): boolean {
  if (alert.status !== 'Active' && alert.status !== 'Verified' && alert.status !== 'Review Required') {
    return false;
  }
  if (!alert.reviewDueDate) return false;
  const today = (nowIso || new Date().toISOString()).slice(0, 10);
  return today > alert.reviewDueDate;
}

export function isAlertReviewDueSoon(
  alert: PatientSafetyAlert,
  nowIso?: string,
  daysThreshold = 14
): boolean {
  if (alert.status !== 'Active' && alert.status !== 'Verified') return false;
  if (!alert.reviewDueDate) return false;
  const now = nowIso ? new Date(nowIso) : new Date();
  const due = new Date(alert.reviewDueDate);
  const diffDays = Math.ceil((due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  return diffDays >= 0 && diffDays <= daysThreshold;
}

export function recordAlertPeriodicReview(params: {
  alert: PatientSafetyAlert;
  actor: SafetyAlertActorContext;
  decision: PatientSafetyAlertReviewDecision;
  comments: string;
  newReviewDueDate?: string;
  assignedReviewerUid?: string;
  assignedReviewerName?: string;
  nowIso?: string;
}): { updated?: PatientSafetyAlert; error?: string } {
  const { alert, actor, decision, comments } = params;
  if (actor.role !== 'Doctor' && actor.role !== 'Admin') {
    return { error: 'Only medical doctors or admins can record periodic clinical reviews.' };
  }
  if (!comments || comments.trim().length < 5) {
    return { error: 'Review comments must be at least 5 characters.' };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  let nextStatus: PatientSafetyAlertStatus = alert.status;

  if (decision === 'Resolved') {
    return resolvePatientSafetyAlertRecord({
      alert,
      actor,
      resolutionReason: comments,
      nowIso,
    });
  }

  if (decision === 'Archived') {
    return archivePatientSafetyAlertRecord({
      alert,
      actor,
      archivalReason: comments,
      nowIso,
    });
  }

  if (decision === 'Requires Re-Verification') {
    nextStatus = 'Submitted for Verification';
  } else if (alert.status === 'Review Required') {
    nextStatus = 'Active';
  }

  const newDueDate =
    params.newReviewDueDate || calculateDefaultReviewDueDate(alert.severity, nowIso);

  const updated: PatientSafetyAlert = {
    ...alert,
    status: nextStatus,
    lastReviewedAt: nowIso,
    lastReviewedByUid: actor.uid,
    lastReviewedByName: actor.name,
    reviewComments: comments.trim(),
    reviewDecision: decision,
    reviewDueDate: newDueDate,
    assignedReviewerUid:
      params.assignedReviewerUid !== undefined ? params.assignedReviewerUid : alert.assignedReviewerUid,
    assignedReviewerName:
      params.assignedReviewerName !== undefined ? params.assignedReviewerName : alert.assignedReviewerName,
    updatedByUid: actor.uid,
    updatedByName: actor.name,
    updatedAt: nowIso,
    auditHistory: [
      ...alert.auditHistory,
      {
        id: makeId('psaaud'),
        action: 'Reviewed',
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role as StaffRole,
        timestamp: nowIso,
        details: `Periodic review recorded (${decision}). Next review due: ${newDueDate}.`,
        reason: comments.trim(),
      },
    ],
  };

  return { updated };
}

// ============================================================================
// 7. Clinical Encounter Integration Helpers
// ============================================================================

export function getActiveAlertsForPatient(
  alerts: PatientSafetyAlert[],
  patientId: string,
  options?: {
    actor?: SafetyAlertActorContext;
    activeOnly?: boolean;
    criticalOnly?: boolean;
  }
): PatientSafetyAlert[] {
  return alerts
    .filter((a) => a.isCurrentVersion)
    .filter((a) => a.patientId === patientId)
    .filter((a) => {
      if (options?.activeOnly !== false) {
        return a.status === 'Active' || a.status === 'Verified' || a.status === 'Review Required';
      }
      return true;
    })
    .filter((a) => {
      if (options?.criticalOnly) {
        return a.severity === 'Critical / STAT' || a.severity === 'High';
      }
      return true;
    })
    .filter((a) => {
      if (options?.actor) {
        return canStaffAccessAlertBranch(options.actor, a);
      }
      return true;
    })
    .map((a) => (options?.actor ? sanitizeAlertForViewer(a, options.actor) : a));
}

export function getClinicalEncounterAlertSummary(params: {
  alerts: PatientSafetyAlert[];
  patientId: string;
  encounterReference?: string;
  actor?: SafetyAlertActorContext;
}): {
  alerts: PatientSafetyAlert[];
  totalActiveCount: number;
  criticalCount: number;
  unacknowledgedCount: number;
  hasUnacknowledgedCritical: boolean;
} {
  const patientAlerts = getActiveAlertsForPatient(params.alerts, params.patientId, {
    actor: params.actor,
    activeOnly: true,
  });

  const staffUid = params.actor?.uid;
  const safeEncounter = (params.encounterReference || '').trim();

  let unacknowledgedCount = 0;
  let hasUnacknowledgedCritical = false;

  for (const a of patientAlerts) {
    const isAcked = staffUid
      ? a.acknowledgements.some(
          (ack) =>
            ack.staffUid === staffUid &&
            ack.alertVersion === a.version &&
            (!safeEncounter || (ack.encounterReference || '').trim() === safeEncounter)
        )
      : false;

    if (!isAcked) {
      unacknowledgedCount++;
      if (a.severity === 'Critical / STAT' || a.severity === 'High') {
        hasUnacknowledgedCritical = true;
      }
    }
  }

  const criticalCount = patientAlerts.filter(
    (a) => a.severity === 'Critical / STAT' || a.severity === 'High'
  ).length;

  return {
    alerts: patientAlerts,
    totalActiveCount: patientAlerts.length,
    criticalCount,
    unacknowledgedCount,
    hasUnacknowledgedCritical,
  };
}

// ============================================================================
// 8. Dashboard Aggregates (Strict Non-PII Metrics)
// ============================================================================

export function buildPatientSafetyAlertDashboardSummary(params: {
  alerts: PatientSafetyAlert[];
  actor: SafetyAlertActorContext | null | undefined;
  branches: ClinicBranch[];
  nowIso?: string;
}): PatientSafetyAlertDashboardSummary {
  const { actor, branches } = params;
  if (!actor || !canActorAccessAlertsModule(actor)) {
    return {
      authorized: false,
      totalActive: 0,
      totalAwaitingVerification: 0,
      totalReviewRequired: 0,
      totalOverdueReview: 0,
      totalCritical: 0,
      recentlyAmendedCount: 0,
      totalResolved: 0,
      byCategory: [],
      bySeverity: [],
      byBranch: [],
      byStatus: [],
    };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const accessible = params.alerts
    .filter((a) => a.isCurrentVersion)
    .filter((a) => canStaffAccessAlertBranch(actor, a));

  let totalActive = 0;
  let totalAwaitingVerification = 0;
  let totalReviewRequired = 0;
  let totalOverdueReview = 0;
  let totalCritical = 0;
  let recentlyAmendedCount = 0;
  let totalResolved = 0;

  const categoryMap = new Map<PatientSafetyAlertCategory, { count: number; criticalCount: number }>();
  for (const cat of PSA_CATEGORIES) {
    categoryMap.set(cat, { count: 0, criticalCount: 0 });
  }

  const severityMap = new Map<PatientSafetyAlertSeverity, number>();
  for (const sev of PSA_SEVERITIES) {
    severityMap.set(sev, 0);
  }

  const statusMap = new Map<PatientSafetyAlertStatus, number>();
  for (const st of PSA_STATUSES) {
    statusMap.set(st, 0);
  }

  const branchStatsMap = new Map<string, { activeCount: number; pendingVerificationCount: number; overdueReviewCount: number }>();
  for (const b of branches) {
    branchStatsMap.set(b.id, { activeCount: 0, pendingVerificationCount: 0, overdueReviewCount: 0 });
  }

  for (const a of accessible) {
    const isAct = a.status === 'Active' || a.status === 'Verified';
    if (isAct) totalActive++;
    if (a.status === 'Submitted for Verification') totalAwaitingVerification++;
    if (a.status === 'Review Required') totalReviewRequired++;
    if (a.status === 'Resolved') totalResolved++;

    const isOverdue = isAlertReviewOverdue(a, nowIso);
    if (isOverdue) totalOverdueReview++;

    if (a.severity === 'Critical / STAT' && isAct) totalCritical++;
    if (a.versionHistory.length > 0) recentlyAmendedCount++;

    // Category
    const catEntry = categoryMap.get(a.category) || { count: 0, criticalCount: 0 };
    catEntry.count++;
    if (a.severity === 'Critical / STAT' || a.severity === 'High') {
      catEntry.criticalCount++;
    }
    categoryMap.set(a.category, catEntry);

    // Severity
    severityMap.set(a.severity, (severityMap.get(a.severity) || 0) + 1);

    // Status
    statusMap.set(a.status, (statusMap.get(a.status) || 0) + 1);

    // Branch
    const targetBranches = a.branchVisibility === 'All Branches' ? branches.map((b) => b.id) : [a.branchId];
    for (const bId of targetBranches) {
      const bEntry = branchStatsMap.get(bId) || { activeCount: 0, pendingVerificationCount: 0, overdueReviewCount: 0 };
      if (isAct) bEntry.activeCount++;
      if (a.status === 'Submitted for Verification') bEntry.pendingVerificationCount++;
      if (isOverdue) bEntry.overdueReviewCount++;
      branchStatsMap.set(bId, bEntry);
    }
  }

  return {
    authorized: true,
    totalActive,
    totalAwaitingVerification,
    totalReviewRequired,
    totalOverdueReview,
    totalCritical,
    recentlyAmendedCount,
    totalResolved,
    byCategory: Array.from(categoryMap.entries()).map(([category, stats]) => ({
      category,
      count: stats.count,
      criticalCount: stats.criticalCount,
    })),
    bySeverity: Array.from(severityMap.entries()).map(([severity, count]) => ({
      severity,
      count,
    })),
    byBranch: Array.from(branchStatsMap.entries()).map(([branchId, stats]) => ({
      branchId,
      branchName: branches.find((b) => b.id === branchId)?.name || branchId,
      activeCount: stats.activeCount,
      pendingVerificationCount: stats.pendingVerificationCount,
      overdueReviewCount: stats.overdueReviewCount,
    })),
    byStatus: Array.from(statusMap.entries()).map(([status, count]) => ({
      status,
      count,
    })),
  };
}

// ============================================================================
// 9. Governance CSV Export (Zero PII)
// ============================================================================

export function exportScrubbedPatientSafetyAlertsCsv(params: {
  alerts: PatientSafetyAlert[];
  branches: ClinicBranch[];
}): string {
  const headers = [
    'Alert Reference',
    'Category',
    'Severity',
    'Status',
    'Version',
    'Branch Code',
    'Branch Visibility',
    'Source',
    'Verified At',
    'Review Due Date',
    'Acknowledgements Count',
    'Amended Count',
    'Created Date',
  ];

  const escapeCsv = (val: string | number | undefined | null) => {
    if (val === undefined || val === null) return '""';
    const s = String(val).replace(/"/g, '""');
    return `"${s}"`;
  };

  const rows = params.alerts.map((a) => {
    const branch = params.branches.find((b) => b.id === a.branchId);
    return [
      escapeCsv(a.alertReference),
      escapeCsv(a.category),
      escapeCsv(a.severity),
      escapeCsv(a.status),
      escapeCsv(a.version),
      escapeCsv(branch?.code || a.branchId),
      escapeCsv(a.branchVisibility),
      escapeCsv(a.source),
      escapeCsv(a.verifiedAt ? a.verifiedAt.slice(0, 10) : 'Unverified'),
      escapeCsv(a.reviewDueDate || 'None'),
      escapeCsv(a.acknowledgements.length),
      escapeCsv(a.versionHistory.length),
      escapeCsv(a.createdAt.slice(0, 10)),
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}
