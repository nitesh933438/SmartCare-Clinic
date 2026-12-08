import {
  Appointment,
  ClinicalReferralRecord,
  Consultation,
  Patient,
  ReferralDocumentAttachment,
  ReferralOutcomeRecord,
  ReferralPriority,
  ReferralStatus,
  ReferralWorkflowEvent,
  SpecialistDirectoryEntry,
  StaffRole,
} from '../types/clinic';
import { DEFAULT_BRANCH_ID, resolveRecordBranchId } from './branchIsolation';

export interface ReferralActor {
  uid: string;
  name: string;
  role: StaffRole;
  status: string;
  branchId?: string;
  branchIds?: string[];
}

export const REFERRAL_STATUS_STAGES: ReferralStatus[] = [
  'Draft',
  'Approved',
  'Sent',
  'Accepted',
  'Appointment Scheduled',
  'In Progress',
  'Completed',
  'Declined',
  'Cancelled',
];

export const REFERRAL_PRIORITIES: ReferralPriority[] = [
  'Routine',
  'Urgent',
  'Emergency',
];

function isActiveStaff(actor: ReferralActor | null | undefined): actor is ReferralActor {
  return Boolean(actor && actor.uid && actor.status === 'active');
}

export function isReferralDoctor(actor: ReferralActor | null | undefined): boolean {
  return isActiveStaff(actor) && actor.role === 'Doctor';
}

export function canManageSpecialistDirectory(actor: ReferralActor | null | undefined): boolean {
  return isActiveStaff(actor) && actor.role === 'Admin';
}

export function canScheduleReferralAppointment(actor: ReferralActor | null | undefined): boolean {
  return (
    isActiveStaff(actor) &&
    (actor.role === 'Admin' ||
      actor.role === 'Doctor' ||
      actor.role === 'Receptionist')
  );
}

export function canRecordReferralOutcome(actor: ReferralActor | null | undefined): boolean {
  return isActiveStaff(actor) && actor.role === 'Doctor';
}

export function canViewReferralClinicalDetails(actor: ReferralActor | null | undefined): boolean {
  if (!isActiveStaff(actor)) return false;
  // Accountants cannot access unnecessary clinical details
  if (actor.role === 'Accountant') return false;
  return true;
}

export function canAccessReferralBranch(
  actor: ReferralActor | null | undefined,
  branchId: string
): boolean {
  if (!isActiveStaff(actor)) return false;
  if (actor.role === 'Admin') return true;
  const resolved = resolveRecordBranchId(branchId);
  if (actor.branchIds && actor.branchIds.length > 0) {
    return actor.branchIds.includes(resolved);
  }
  if (actor.branchId) {
    return resolveRecordBranchId(actor.branchId) === resolved;
  }
  return true;
}

// ---------------------------------------------------------------------------
// 1. SPECIALIST DIRECTORY VALIDATION & MANAGEMENT (ADMIN ONLY)
// ---------------------------------------------------------------------------

export function validateSpecialistDirectoryInput(params: {
  actor: ReferralActor;
  input: Omit<SpecialistDirectoryEntry, 'id' | 'createdAt' | 'updatedAt'>;
  existingSpecialists: SpecialistDirectoryEntry[];
  editingId?: string;
}): SpecialistDirectoryEntry {
  const { actor, input, existingSpecialists, editingId } = params;

  if (!canManageSpecialistDirectory(actor)) {
    throw new Error('Only authorized clinic administrators can manage the specialist directory.');
  }

  const name = input.name.trim();
  const department = input.department.trim();
  const designation = input.designation.trim();

  if (!name || name.length < 2 || name.length > 100) {
    throw new Error('Specialist name must be 2–100 characters.');
  }
  if (!department || department.length < 2 || department.length > 80) {
    throw new Error('Specialist clinical department is required (2–80 characters).');
  }
  if (!designation || designation.length < 2 || designation.length > 80) {
    throw new Error('Professional designation is required (2–80 characters).');
  }
  if (!Array.isArray(input.workingDays) || input.workingDays.length === 0) {
    throw new Error('At least one available consultation working day must be specified.');
  }
  if (!input.workingHours || input.workingHours.trim().length < 3) {
    throw new Error('Working hours schedule is required (e.g., 09:00 - 14:00).');
  }

  const branchId = resolveRecordBranchId(input.branchId || DEFAULT_BRANCH_ID);
  const nowIso = new Date().toISOString();
  const existing = editingId ? existingSpecialists.find((s) => s.id === editingId) : undefined;

  return {
    ...input,
    id: editingId || `spec-dir-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    department,
    designation,
    qualification: input.qualification?.trim() || undefined,
    branchId,
    branchIds: input.branchIds && input.branchIds.length > 0 ? input.branchIds : [branchId],
    workingDays: input.workingDays,
    workingHours: input.workingHours.trim(),
    slotDurationMinutes: Math.max(10, Math.min(120, Math.round(input.slotDurationMinutes || 30))),
    active: Boolean(input.active),
    acceptingReferrals: Boolean(input.acceptingReferrals),
    contactPhone: input.contactPhone?.trim() || undefined,
    contactEmail: input.contactEmail?.trim() || undefined,
    notes: input.notes?.trim() || undefined,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// 2. REFERRAL CREATION & VALIDATION (DOCTOR ONLY, DUPLICATE PREVENTION)
// ---------------------------------------------------------------------------

export function buildClinicalReferralRecord(params: {
  actor: ReferralActor;
  referralNumber: string;
  patient: Patient;
  consultation: Consultation;
  destinationType: 'Internal Specialist' | 'External Specialist' | 'Department' | 'External Facility';
  destinationSpecialistId?: string;
  destinationSpecialistName?: string;
  destinationDepartment: string;
  destinationBranchId?: string;
  destinationFacilityName?: string;
  referralDate: string;
  priority: ReferralPriority;
  clinicalReason: string;
  requestedService: string;
  followUpInstructions?: string;
  initialStatus?: 'Draft' | 'Approved';
  existingReferrals: ClinicalReferralRecord[];
  idempotencyKey?: string;
  allowDuplicateRepeatReferral?: boolean;
}): { referral: ClinicalReferralRecord; wasIdempotentHit: boolean } {
  const {
    actor,
    referralNumber,
    patient,
    consultation,
    destinationType,
    destinationSpecialistId,
    destinationSpecialistName,
    destinationDepartment,
    destinationBranchId,
    destinationFacilityName,
    referralDate,
    priority,
    clinicalReason,
    requestedService,
    followUpInstructions,
    initialStatus = 'Approved',
    existingReferrals,
    idempotencyKey,
    allowDuplicateRepeatReferral = false,
  } = params;

  if (!isReferralDoctor(actor)) {
    throw new Error('Only an active Doctor can create clinical specialist referrals.');
  }
  if (patient.status === 'Archived') {
    throw new Error(`Cannot create a referral for archived patient ${patient.name}.`);
  }
  if (consultation.patientId !== patient.id) {
    throw new Error('Consultation record does not match the selected patient.');
  }

  if (idempotencyKey) {
    const existing = existingReferrals.find((r) => r.idempotencyKey === idempotencyKey);
    if (existing) {
      return { referral: existing, wasIdempotentHit: true };
    }
  }

  const cleanReason = clinicalReason.trim();
  if (cleanReason.length < 5) {
    throw new Error('Clinical referral reason (at least 5 characters) is required.');
  }

  const cleanRequestedService = requestedService.trim();
  if (cleanRequestedService.length < 3) {
    throw new Error('Requested evaluation or specialist service (at least 3 characters) is required.');
  }

  const cleanDept = destinationDepartment.trim();
  if (!cleanDept) {
    throw new Error('Destination clinical department is required.');
  }

  if (destinationType === 'Internal Specialist' && !destinationSpecialistName?.trim()) {
    throw new Error('Destination specialist must be selected for Internal Specialist referral.');
  }

  if (destinationType === 'External Facility' && !destinationFacilityName?.trim()) {
    throw new Error('External hospital/facility name is required for External Facility referral.');
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(referralDate)) {
    throw new Error('Referral date must be in YYYY-MM-DD format.');
  }

  // Duplicate submission prevention
  if (!allowDuplicateRepeatReferral) {
    const duplicate = existingReferrals.find((r) => {
      if (r.status === 'Cancelled' || r.status === 'Declined') return false;
      if (r.patientId !== patient.id || r.consultationId !== consultation.id) return false;
      const sameDept = r.destinationDepartment.toLowerCase() === cleanDept.toLowerCase();
      const sameService = r.requestedService.toLowerCase() === cleanRequestedService.toLowerCase();
      return sameDept && sameService;
    });
    if (duplicate) {
      throw new Error(
        `Duplicate referral prevented: ${duplicate.referralNumber} already requests ${cleanDept} (${cleanRequestedService}) for this consultation.`
      );
    }
  }

  const refBranch = resolveRecordBranchId(consultation.branchId || actor.branchId || DEFAULT_BRANCH_ID);
  const nowIso = new Date().toISOString();
  const referralId = idempotencyKey
    ? `ref_${idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)}`
    : `ref-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const status: ReferralStatus = initialStatus;
  const initialEvent: ReferralWorkflowEvent = {
    timestamp: nowIso,
    status,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    notes: `Referral created (${status}) for ${cleanDept} - Priority: ${priority}`,
  };

  const referral: ClinicalReferralRecord = {
    id: referralId,
    referralNumber,
    patientId: patient.id,
    patientCode: patient.patientId,
    patientName: patient.name,
    patientPhone: patient.phone,
    consultationId: consultation.id,
    referringDoctorId: actor.uid,
    referringDoctorName: actor.name,
    referringBranchId: refBranch,
    destinationType,
    destinationSpecialistId: destinationSpecialistId?.trim() || undefined,
    destinationSpecialistName: destinationSpecialistName?.trim() || undefined,
    destinationDepartment: cleanDept,
    destinationBranchId: destinationBranchId ? resolveRecordBranchId(destinationBranchId) : undefined,
    destinationFacilityName: destinationFacilityName?.trim() || undefined,
    referralDate,
    priority,
    clinicalReason: cleanReason,
    requestedService: cleanRequestedService,
    followUpInstructions: followUpInstructions?.trim() || undefined,
    status,
    workflowHistory: [initialEvent],
    attachments: [],
    releasedToPatient: status === 'Approved',
    releasedAt: status === 'Approved' ? nowIso : undefined,
    releasedByUid: status === 'Approved' ? actor.uid : undefined,
    releasedByName: status === 'Approved' ? actor.name : undefined,
    idempotencyKey,
    createdAt: nowIso,
    createdByUid: actor.uid,
    createdByName: actor.name,
    updatedAt: nowIso,
  };

  return { referral, wasIdempotentHit: false };
}

// ---------------------------------------------------------------------------
// 3. REFERRAL STATUS TRANSITIONS & WORKFLOW LIFECYCLE
// ---------------------------------------------------------------------------

const ALLOWED_REFERRAL_TRANSITIONS: Record<ReferralStatus, ReferralStatus[]> = {
  Draft: ['Approved', 'Cancelled'],
  Approved: ['Sent', 'Accepted', 'Declined', 'Cancelled'],
  Sent: ['Accepted', 'Declined', 'Cancelled'],
  Accepted: ['Appointment Scheduled', 'In Progress', 'Declined', 'Cancelled'],
  'Appointment Scheduled': ['In Progress', 'Accepted', 'Completed', 'Cancelled'],
  'In Progress': ['Completed', 'Cancelled'],
  Completed: [],
  Declined: ['Cancelled'],
  Cancelled: [],
};

export function transitionReferralStatus(params: {
  actor: ReferralActor;
  referral: ClinicalReferralRecord;
  nextStatus: ReferralStatus;
  reason?: string;
  notes?: string;
}): ClinicalReferralRecord {
  const { actor, referral, nextStatus, reason, notes } = params;

  if (!isActiveStaff(actor)) {
    throw new Error('Active clinic staff authorization required.');
  }

  const allowed = ALLOWED_REFERRAL_TRANSITIONS[referral.status] || [];
  if (!allowed.includes(nextStatus)) {
    throw new Error(
      `Invalid clinical referral transition from "${referral.status}" to "${nextStatus}".`
    );
  }

  // Doctor-only transitions
  if (
    (nextStatus === 'Approved' || nextStatus === 'In Progress' || nextStatus === 'Completed') &&
    actor.role !== 'Doctor' &&
    actor.role !== 'Admin'
  ) {
    throw new Error(`Only an active Doctor or Clinic Admin can move a referral to "${nextStatus}".`);
  }

  // Mandatory reasons for Cancellation and Decline
  if (nextStatus === 'Cancelled' || nextStatus === 'Declined') {
    const cleanReason = (reason || notes || '').trim();
    if (cleanReason.length < 5) {
      throw new Error(`A documented reason (at least 5 characters) is required when marking a referral as ${nextStatus}.`);
    }
  }

  const nowIso = new Date().toISOString();
  const event: ReferralWorkflowEvent = {
    timestamp: nowIso,
    status: nextStatus,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    reason: reason?.trim() || undefined,
    notes: notes?.trim() || (reason ? `${nextStatus}: ${reason.trim()}` : `Status transitioned to ${nextStatus}`),
  };

  const updatedReleasedToPatient =
    nextStatus === 'Approved' || referral.releasedToPatient;

  return {
    ...referral,
    status: nextStatus,
    cancellationReason: nextStatus === 'Cancelled' ? reason?.trim() || referral.cancellationReason : referral.cancellationReason,
    declineReason: nextStatus === 'Declined' ? reason?.trim() || referral.declineReason : referral.declineReason,
    releasedToPatient: updatedReleasedToPatient,
    releasedAt: !referral.releasedToPatient && updatedReleasedToPatient ? nowIso : referral.releasedAt,
    releasedByUid: !referral.releasedToPatient && updatedReleasedToPatient ? actor.uid : referral.releasedByUid,
    releasedByName: !referral.releasedToPatient && updatedReleasedToPatient ? actor.name : referral.releasedByName,
    workflowHistory: [...referral.workflowHistory, event],
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// 4. ATTACHING RELEVANT CLINICAL DOCUMENTS
// ---------------------------------------------------------------------------

export function attachDocumentToReferral(params: {
  actor: ReferralActor;
  referral: ClinicalReferralRecord;
  document: {
    id: string;
    patientId: string;
    originalFilename: string;
    category: string;
    mimeType: string;
    fileSizeBytes: number;
    patientApproved?: boolean;
  };
}): ClinicalReferralRecord {
  const { actor, referral, document } = params;

  if (!isActiveStaff(actor) || actor.role === 'Accountant') {
    throw new Error('Authorized clinical staff required to attach documents to a referral.');
  }

  if (document.patientId !== referral.patientId) {
    throw new Error('Cannot attach a document that belongs to a different patient.');
  }

  const existing = referral.attachments || [];
  if (existing.some((a) => a.documentId === document.id)) {
    return referral;
  }

  const attachment: ReferralDocumentAttachment = {
    documentId: document.id,
    title: document.originalFilename,
    category: document.category,
    mimeType: document.mimeType,
    fileSizeBytes: document.fileSizeBytes,
    patientApproved: Boolean(document.patientApproved),
    attachedAt: new Date().toISOString(),
    attachedByName: actor.name,
  };

  const nowIso = new Date().toISOString();
  return {
    ...referral,
    attachments: [...existing, attachment],
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// 5. APPOINTMENT INTEGRATION & SCHEDULE LINKING
// ---------------------------------------------------------------------------

export function linkAppointmentToReferral(params: {
  actor: ReferralActor;
  referral: ClinicalReferralRecord;
  appointment: Appointment;
}): ClinicalReferralRecord {
  const { actor, referral, appointment } = params;

  if (!canScheduleReferralAppointment(actor)) {
    throw new Error('Authorized staff authorization required to schedule referral appointment.');
  }
  if (referral.status === 'Cancelled' || referral.status === 'Declined') {
    throw new Error(`Cannot schedule appointment for a ${referral.status.toLowerCase()} referral.`);
  }
  if (appointment.patientId !== referral.patientId) {
    throw new Error('Appointment does not match the referred patient.');
  }

  const nowIso = new Date().toISOString();
  const event: ReferralWorkflowEvent = {
    timestamp: nowIso,
    status: 'Appointment Scheduled',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    notes: `Scheduled appointment #${appointment.tokenNumber} on ${appointment.date} at ${appointment.time}`,
  };

  return {
    ...referral,
    status: 'Appointment Scheduled',
    appointmentId: appointment.id,
    appointmentNumber: `#${appointment.tokenNumber}`,
    appointmentDate: appointment.date,
    appointmentTime: appointment.time,
    workflowHistory: [...referral.workflowHistory, event],
    updatedAt: nowIso,
  };
}

export function unlinkOrRevertAppointmentOnReferral(params: {
  actor: ReferralActor;
  referral: ClinicalReferralRecord;
  reason: string;
}): ClinicalReferralRecord {
  const { actor, referral, reason } = params;

  if (!canScheduleReferralAppointment(actor)) {
    throw new Error('Authorized staff authorization required to update referral appointment.');
  }

  const nowIso = new Date().toISOString();
  const event: ReferralWorkflowEvent = {
    timestamp: nowIso,
    status: 'Accepted',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    notes: `Linked appointment released: ${reason.trim()}`,
  };

  return {
    ...referral,
    status: 'Accepted',
    appointmentId: undefined,
    appointmentNumber: undefined,
    appointmentDate: undefined,
    appointmentTime: undefined,
    workflowHistory: [...referral.workflowHistory, event],
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// 6. RECORDING SPECIALIST RESPONSE & REFERRAL OUTCOME
// ---------------------------------------------------------------------------

export function recordReferralOutcome(params: {
  actor: ReferralActor;
  referral: ClinicalReferralRecord;
  outcome: {
    specialistResponse: string;
    assessmentSummary: string;
    recommendations: string;
    followUpPlan: string;
    completionNotes?: string;
  };
}): ClinicalReferralRecord {
  const { actor, referral, outcome } = params;

  if (!canRecordReferralOutcome(actor)) {
    throw new Error('Only an active Doctor can record specialist referral outcome findings.');
  }
  if (referral.status === 'Cancelled' || referral.status === 'Declined') {
    throw new Error(`Cannot record outcome for a ${referral.status.toLowerCase()} referral.`);
  }

  const specialistResponse = outcome.specialistResponse.trim();
  const assessmentSummary = outcome.assessmentSummary.trim();
  const recommendations = outcome.recommendations.trim();
  const followUpPlan = outcome.followUpPlan.trim();

  if (specialistResponse.length < 3) {
    throw new Error('Specialist response notes must be provided.');
  }
  if (assessmentSummary.length < 3) {
    throw new Error('Specialist assessment summary is required.');
  }
  if (recommendations.length < 3) {
    throw new Error('Clinical recommendations must be provided.');
  }
  if (followUpPlan.length < 3) {
    throw new Error('Follow-up care plan is required.');
  }

  const nowIso = new Date().toISOString();
  const outcomeRecord: ReferralOutcomeRecord = {
    recordedAt: nowIso,
    recordedByUid: actor.uid,
    recordedByName: actor.name,
    specialistResponse,
    assessmentSummary,
    recommendations,
    followUpPlan,
    completionNotes: outcome.completionNotes?.trim() || undefined,
  };

  const event: ReferralWorkflowEvent = {
    timestamp: nowIso,
    status: 'Completed',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    notes: `Specialist outcome recorded by ${actor.name} (Completed)`,
  };

  return {
    ...referral,
    status: 'Completed',
    outcome: outcomeRecord,
    workflowHistory: [...referral.workflowHistory, event],
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// 7. PATIENT PORTAL ISOLATION & REDACTION
// ---------------------------------------------------------------------------

export function filterReferralsForPatient(
  referrals: ClinicalReferralRecord[],
  patientId: string | undefined
): ClinicalReferralRecord[] {
  if (!patientId) return [];
  return referrals
    .filter(
      (r) =>
        r.patientId === patientId &&
        r.releasedToPatient === true &&
        r.status !== 'Draft'
    )
    .map((r) => ({
      ...r,
      // Filter attached documents to only patient approved files
      attachments: (r.attachments || []).filter((a) => a.patientApproved),
    }));
}

export function redactReferralForRole(
  referral: ClinicalReferralRecord,
  actor: ReferralActor | null | undefined
): ClinicalReferralRecord | null {
  if (!isActiveStaff(actor)) return null;
  if (!canViewReferralClinicalDetails(actor)) {
    // Accountant sees administrative routing metadata only, no clinical details
    return {
      ...referral,
      clinicalReason: '[Restricted clinical details]',
      requestedService: '[Restricted service]',
      followUpInstructions: undefined,
      outcome: undefined,
      attachments: [],
    };
  }
  return referral;
}
