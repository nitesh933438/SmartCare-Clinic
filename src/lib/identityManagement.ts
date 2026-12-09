import {
  Patient,
  PatientVerificationStatus,
  PatientVerificationMethod,
  PatientVerificationHistoryEntry,
  PatientGuardianRecord,
  PossibleDuplicateRecord,
  PatientProfileCorrectionRequest,
  PatientIdentityManagementMetrics,
  StaffRole,
  StaffMember,
} from '../types/clinic';
import { canStaffAccessBranch, resolveRecordBranchId } from './branchIsolation';
import { sanitizeNotificationText, createSafeNotification } from './notifications';
import { isRecordOwnedByPatient } from './patientPortal';

export interface IdentityActorContext {
  uid: string;
  name: string;
  role: StaffRole;
  status?: StaffMember['status'] | 'active' | 'pending' | 'suspended' | 'rejected';
  branchId?: string;
  branchIds?: string[];
}

export function sanitizeIdentityId(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (cleaned || `id_${Date.now()}`).slice(0, 120);
}

export function normalizePhoneNumber(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  // If Indian country code 91 prefix, keep last 10 digits for normalization
  if (digits.length > 10 && digits.startsWith('91')) {
    return digits.slice(-10);
  }
  return digits.slice(-10);
}

export function isValidPhoneNumber(raw: string): boolean {
  const norm = normalizePhoneNumber(raw);
  return norm.length === 10 && /^[6-9]\d{9}$/.test(norm);
}

export function isValidEmailAddress(raw: string): boolean {
  const email = (raw || '').trim().toLowerCase();
  if (!email || email.length > 254) return false;
  return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email);
}

export function canRoleVerifyPatients(role?: StaffRole | null): boolean {
  return role === 'Admin' || role === 'Doctor' || role === 'Receptionist';
}

export function canRoleReviewDuplicatesAndCorrections(role?: StaffRole | null): boolean {
  return role === 'Admin' || role === 'Receptionist';
}

export function assertStaffCanManageIdentity(actor?: IdentityActorContext | null, recordBranchId?: string | null): string {
  if (!actor || !actor.uid) {
    throw new Error('Authentication required for patient identity management.');
  }
  if (actor.status && actor.status !== 'active') {
    throw new Error('Access denied: only active staff accounts may perform identity operations.');
  }
  if (!canRoleVerifyPatients(actor.role)) {
    throw new Error('Access denied: insufficient permissions to manage patient verification and identity.');
  }
  const branchId = resolveRecordBranchId(recordBranchId);
  if (!canStaffAccessBranch(actor, branchId)) {
    throw new Error(`Branch isolation denied: staff member ${actor.name} (${actor.role}) is not authorized for branch ${branchId}.`);
  }
  return branchId;
}

export function detectPossibleDuplicates(params: {
  newPatient: Pick<Patient, 'id' | 'patientId' | 'name' | 'phone' | 'branchId'>;
  existingPatients: Patient[];
}): PossibleDuplicateRecord[] {
  const { newPatient, existingPatients } = params;
  const newNormPhone = normalizePhoneNumber(newPatient.phone);
  const duplicates: PossibleDuplicateRecord[] = [];

  for (const existing of existingPatients) {
    if (existing.id === newPatient.id) continue;
    const existingNormPhone = normalizePhoneNumber(existing.phone);
    const branchId = resolveRecordBranchId(existing.branchId || newPatient.branchId);

    let matchReason: PossibleDuplicateRecord['matchReason'] | null = null;
    let score = 0;

    if (newPatient.patientId && existing.patientId && newPatient.patientId === existing.patientId) {
      matchReason = 'Exact Patient ID Match';
      score = 100;
    } else if (newNormPhone && existingNormPhone && newNormPhone === existingNormPhone) {
      matchReason = 'Exact Normalized Phone Match';
      score = 95;
    } else {
      const nameMatch =
        newPatient.name.trim().toLowerCase() === existing.name.trim().toLowerCase();
      if (nameMatch && newNormPhone && existingNormPhone && newNormPhone.slice(-4) === existingNormPhone.slice(-4)) {
        matchReason = 'Fuzzy Name and Phone Match';
        score = 80;
      }
    }

    if (matchReason) {
      duplicates.push({
        id: sanitizeIdentityId(`dup_${newPatient.id}_${existing.id}`),
        primaryPatientId: newPatient.id,
        primaryPatientCode: newPatient.patientId || 'NEW',
        primaryPatientName: newPatient.name,
        matchingPatientId: existing.id,
        matchingPatientCode: existing.patientId || 'EXT',
        matchingPatientName: existing.name,
        matchReason,
        similarityScore: score,
        reviewStatus: 'Pending Review',
        branchId,
        createdAt: new Date().toISOString(),
      });
    }
  }

  return duplicates;
}

export function updatePatientVerificationStatus(params: {
  actor: IdentityActorContext;
  patient: Patient;
  currentVerificationStatus?: PatientVerificationStatus;
  newStatus: PatientVerificationStatus;
  method?: PatientVerificationMethod;
  notes?: string;
  existingHistory?: PatientVerificationHistoryEntry[];
  nowIso?: string;
}): {
  verificationStatus: PatientVerificationStatus;
  verificationHistory: PatientVerificationHistoryEntry[];
} {
  const { actor, patient, currentVerificationStatus = 'Not Verified', newStatus, method, notes } = params;
  assertStaffCanManageIdentity(actor, patient.branchId);

  const nowIso = params.nowIso || new Date().toISOString();
  const historyEntry: PatientVerificationHistoryEntry = {
    id: sanitizeIdentityId(`vhist_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`),
    previousStatus: currentVerificationStatus,
    newStatus,
    ...(method ? { method } : {}),
    verifiedByUid: actor.uid,
    verifiedByName: actor.name,
    verifiedByRole: actor.role,
    timestampUtc: nowIso,
    ...(notes ? { notes: notes.trim().slice(0, 400) } : {}),
  };

  const history = [...(params.existingHistory || []), historyEntry];
  return {
    verificationStatus: newStatus,
    verificationHistory: history,
  };
}

export function savePatientGuardianRecord(params: {
  actor: IdentityActorContext;
  patient: Patient;
  existingGuardian?: PatientGuardianRecord | null;
  guardianName: string;
  relationship: PatientGuardianRecord['relationship'];
  phone: string;
  email?: string;
  address?: string;
  isMinorOrDependent: boolean;
  relationshipVerificationStatus?: PatientGuardianRecord['relationshipVerificationStatus'];
  idDocumentType?: string;
  idDocumentNumberLast4?: string;
  nowIso?: string;
}): PatientGuardianRecord {
  const { actor, patient, existingGuardian } = params;
  assertStaffCanManageIdentity(actor, patient.branchId);

  const cleanPhone = normalizePhoneNumber(params.phone);
  if (!isValidPhoneNumber(cleanPhone)) {
    throw new Error('Please provide a valid 10-digit guardian mobile number.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const relStatus = params.relationshipVerificationStatus || 'Verified';

  return {
    id: existingGuardian?.id || sanitizeIdentityId(`guard_${patient.id}_${Date.now()}`),
    patientId: patient.id,
    guardianName: params.guardianName.trim().slice(0, 128),
    relationship: params.relationship,
    phone: cleanPhone,
    ...(params.email ? { email: params.email.trim().toLowerCase().slice(0, 128) } : {}),
    ...(params.address ? { address: params.address.trim().slice(0, 256) } : {}),
    isMinorOrDependent: Boolean(params.isMinorOrDependent),
    relationshipVerificationStatus: relStatus,
    verifiedByUid: relStatus === 'Verified' ? actor.uid : existingGuardian?.verifiedByUid,
    verifiedByName: relStatus === 'Verified' ? actor.name : existingGuardian?.verifiedByName,
    verifiedAtUtc: relStatus === 'Verified' ? nowIso : existingGuardian?.verifiedAtUtc,
    ...(params.idDocumentType ? { idDocumentType: params.idDocumentType.slice(0, 64) } : {}),
    ...(params.idDocumentNumberLast4 ? { idDocumentNumberLast4: params.idDocumentNumberLast4.slice(-4) } : {}),
    createdAt: existingGuardian?.createdAt || nowIso,
    updatedAt: nowIso,
  };
}

export function submitPatientProfileCorrectionRequest(params: {
  actor: IdentityActorContext | { uid: string; name: string; role: StaffRole | 'Patient'; branchId?: string };
  patient: Patient;
  fieldName: string;
  previousValueSummary: string;
  proposedValueSummary: string;
  correctionReason: string;
  nowIso?: string;
}): PatientProfileCorrectionRequest {
  const { actor, patient, fieldName, previousValueSummary, proposedValueSummary, correctionReason } = params;
  if (!actor || !actor.uid) {
    throw new Error('Authentication required to submit patient profile correction request.');
  }

  const cleanReason = (correctionReason || '').trim();
  if (cleanReason.length < 5) {
    throw new Error('Correction reason (at least 5 characters) is required.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const branchId = resolveRecordBranchId(patient.branchId);
  const role: StaffRole = actor.role === 'Patient' ? 'Receptionist' : (actor.role as StaffRole);

  return {
    id: sanitizeIdentityId(`corr_${patient.id}_${Date.now()}`),
    patientId: patient.id,
    patientCode: patient.patientId || 'SC-PAT',
    patientName: patient.name,
    fieldName: fieldName.trim().slice(0, 64),
    previousValueSummary: previousValueSummary.trim().slice(0, 256),
    proposedValueSummary: proposedValueSummary.trim().slice(0, 256),
    correctionReason: cleanReason.slice(0, 500),
    status: 'Pending Review',
    requestedByUid: actor.uid,
    requestedByName: actor.name,
    requestedByRole: role,
    requestedAtUtc: nowIso,
    branchId,
  };
}

export function reviewPatientProfileCorrectionRequest(params: {
  actor: IdentityActorContext;
  request: PatientProfileCorrectionRequest;
  decision: 'Approved' | 'Rejected';
  reviewNotes?: string;
  nowIso?: string;
}): PatientProfileCorrectionRequest {
  const { actor, request, decision, reviewNotes } = params;
  if (!actor || !actor.uid) {
    throw new Error('Authentication required for review.');
  }
  if (!canRoleReviewDuplicatesAndCorrections(actor.role)) {
    throw new Error('Access denied: only Admin or Receptionist staff can review correction requests.');
  }
  const branchId = resolveRecordBranchId(request.branchId);
  if (!canStaffAccessBranch(actor, branchId)) {
    throw new Error(`Branch isolation denied for reviewing corrections in branch ${branchId}.`);
  }

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...request,
    status: decision,
    reviewedByUid: actor.uid,
    reviewedByName: actor.name,
    reviewedByRole: actor.role,
    reviewedAtUtc: nowIso,
    ...(reviewNotes ? { reviewNotes: reviewNotes.trim().slice(0, 400) } : {}),
  };
}

export function computeIdentityManagementMetrics(params: {
  patients?: Patient[] | null;
  verificationStatuses?: Record<string, PatientVerificationStatus> | null;
  duplicates?: PossibleDuplicateRecord[] | null;
  corrections?: PatientProfileCorrectionRequest[] | null;
  guardians?: PatientGuardianRecord[] | null;
  todayIso: string;
  branchId?: string;
  branches?: Array<{ id: string; name: string }>;
  unavailableSources?: string[];
}): PatientIdentityManagementMetrics {
  const { patients, duplicates, corrections, guardians, todayIso, branchId, branches = [] } = params;
  const unavailableSources = new Set<string>(params.unavailableSources || []);
  if (!patients) unavailableSources.add('patients');
  if (!duplicates) unavailableSources.add('duplicates');
  if (!corrections) unavailableSources.add('corrections');
  if (!guardians) unavailableSources.add('guardians');

  const matchesBranch = (recBranch?: string | null) => {
    if (!branchId || branchId === 'all') return true;
    return resolveRecordBranchId(recBranch) === branchId;
  };

  const branchLabel =
    !branchId || branchId === 'all'
      ? 'All Branches'
      : branches.find((b) => b.id === branchId)?.name || branchId;

  const scopedPatients = (patients || []).filter((p) => matchesBranch(p.branchId));
  const totalRegisteredPatients = unavailableSources.has('patients') ? null : scopedPatients.length;

  const verifiedProfilesCount = unavailableSources.has('patients')
    ? null
    : scopedPatients.filter((p) => (p as unknown as { verificationStatus?: string }).verificationStatus === 'Verified').length;

  const profilesPendingVerificationCount = unavailableSources.has('patients')
    ? null
    : scopedPatients.filter(
        (p) =>
          !['Verified'].includes((p as unknown as { verificationStatus?: string }).verificationStatus || 'Not Verified')
      ).length;

  const duplicateReviewCasesCount = unavailableSources.has('duplicates')
    ? null
    : (duplicates || []).filter(
        (d) => matchesBranch(d.branchId) && d.reviewStatus === 'Pending Review'
      ).length;

  const pendingCorrectionRequestsCount = unavailableSources.has('corrections')
    ? null
    : (corrections || []).filter(
        (c) => matchesBranch(c.branchId) && c.status === 'Pending Review'
      ).length;

  const minorsWithGuardiansCount = unavailableSources.has('guardians')
    ? null
    : (guardians || []).filter((g) => g.isMinorOrDependent && g.relationshipVerificationStatus === 'Verified').length;

  return {
    branchScopeLabel: branchLabel,
    date: todayIso,
    totalRegisteredPatients,
    verifiedProfilesCount,
    profilesPendingVerificationCount,
    duplicateReviewCasesCount,
    pendingCorrectionRequestsCount,
    minorsWithGuardiansCount,
    unavailableSources: Array.from(unavailableSources),
  };
}

export function buildIdentityNotification(params: {
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  title: string;
  message: string;
  relatedRecordId?: string;
  createdByUid?: string;
}): ReturnType<typeof createSafeNotification> {
  const { recipientUid, recipientRoles, title, message, relatedRecordId, createdByUid } = params;
  return createSafeNotification({
    recipientUid,
    recipientRoles: recipientRoles || (recipientUid ? undefined : ['Admin', 'Receptionist']),
    title: sanitizeNotificationText(title),
    message: sanitizeNotificationText(message),
    type: 'patient_link_approved',
    category: 'patient_portal',
    relatedRecordId,
    actionModule: 'patients',
    createdByUid,
    priority: 'normal',
  });
}
