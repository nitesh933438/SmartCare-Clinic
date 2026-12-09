import {
  AccountStatus,
  ClinicBranch,
  ClinicalSafetyCategory,
  ClinicalSafetyObservationRecord,
  DoctorRiskAssessmentEntry,
  DoctorRiskCategory,
  Patient,
  PatientPortalSafetyNotice,
  SafetyEscalationEntry,
  SafetyFlagLifecycleStatus,
  SafetyLinkedRecordType,
  SafetyObservationSource,
  SafetyStatusHistoryEntry,
  StaffMember,
  StaffRole,
} from '../types/clinic';
import { canStaffAccessBranch as canAccessBranch, resolveRecordBranchId } from './branchIsolation';

export interface ClinicalSafetyActor {
  uid: string;
  name: string;
  role?: StaffRole;
  status?: AccountStatus;
  branchId?: string;
  branchIds?: string[];
}

export const DEFAULT_CLINICAL_SAFETY_CATEGORIES: ClinicalSafetyCategory[] = [
  'Allergy Safety Concern',
  'Medication Safety Concern',
  'Abnormal Observation Requiring Review',
  'Follow-Up Concern',
  'Clinical Documentation Concern',
  'Other Clinical Safety Concern',
];

export const SAFETY_OBSERVATION_SOURCES: SafetyObservationSource[] = [
  'Clinical Examination',
  'Consultation Review',
  'Prescription / Pharmacy Check',
  'Vitals Observation',
  'Laboratory Report',
  'Radiology Report',
  'Allergy / ADR Record',
  'Chronic Care Monitoring',
  'Follow-Up / Patient Contact',
  'Care Plan Review',
];

export const DOCTOR_RISK_CATEGORIES: DoctorRiskCategory[] = [
  'Low',
  'Moderate',
  'High',
  'Urgent Review',
];

export const SAFETY_LINKED_RECORD_TYPES: Array<{
  id: SafetyLinkedRecordType;
  label: string;
}> = [
  { id: 'consultation', label: 'Clinical Consultation' },
  { id: 'prescription', label: 'Prescription' },
  { id: 'laboratory', label: 'Laboratory Report' },
  { id: 'radiology', label: 'Radiology Report' },
  { id: 'vitals', label: 'Vitals Observation' },
  { id: 'allergy', label: 'Patient Allergy Record' },
  { id: 'adr', label: 'Adverse Drug Reaction (ADR)' },
  { id: 'chronic_condition', label: 'Chronic Condition Registry' },
  { id: 'care_plan', label: 'Clinical Care Plan' },
  { id: 'appointment', label: 'Appointment' },
  { id: 'follow_up', label: 'Follow-Up Record' },
];

export const SAFETY_LIFECYCLE_TRANSITIONS: Record<
  SafetyFlagLifecycleStatus,
  SafetyFlagLifecycleStatus[]
> = {
  Reported: ['Pending Review', 'Under Clinical Review', 'Action Required', 'Monitoring', 'Resolved'],
  'Pending Review': ['Under Clinical Review', 'Action Required', 'Monitoring', 'Resolved'],
  'Under Clinical Review': ['Pending Review', 'Action Required', 'Monitoring', 'Resolved'],
  'Action Required': ['Under Clinical Review', 'Monitoring', 'Resolved'],
  Monitoring: ['Under Clinical Review', 'Action Required', 'Resolved'],
  Resolved: ['Closed', 'Reopened'],
  Closed: ['Reopened'],
  Reopened: ['Pending Review', 'Under Clinical Review', 'Action Required', 'Monitoring', 'Resolved'],
};

const OPEN_SAFETY_STATUSES = new Set<SafetyFlagLifecycleStatus>([
  'Reported',
  'Pending Review',
  'Under Clinical Review',
  'Action Required',
  'Monitoring',
  'Reopened',
]);

export function isSafetyCaseOpen(status: SafetyFlagLifecycleStatus): boolean {
  return OPEN_SAFETY_STATUSES.has(status);
}

export function formatSafetyObservationNumber(
  existingCount: number,
  referenceYear: string = new Date().getFullYear().toString()
): string {
  const seq = Math.max(1, existingCount + 1);
  return `SAF-${referenceYear}-${String(seq).padStart(4, '0')}`;
}

export function canViewClinicalSafetyModule(actor?: ClinicalSafetyActor | null): boolean {
  if (!actor || !actor.role) return false;
  if (actor.status && actor.status !== 'active') return false;
  return (
    actor.role === 'Admin' ||
    actor.role === 'Doctor' ||
    actor.role === 'Receptionist' ||
    actor.role === 'Pharmacist'
  );
}

export function canReportSafetyObservation(
  actor?: ClinicalSafetyActor | null,
  branchId?: string
): boolean {
  if (!canViewClinicalSafetyModule(actor)) return false;
  if (branchId && !canAccessBranch(actor, branchId)) return false;
  return true;
}

export function canPerformDoctorSafetyAssessment(
  actor?: ClinicalSafetyActor | null,
  branchId?: string
): boolean {
  if (!actor || actor.role !== 'Doctor') return false;
  if (actor.status && actor.status !== 'active') return false;
  if (branchId && !canAccessBranch(actor, branchId)) return false;
  return true;
}

export function canAssignOrEscalateSafetyCase(
  actor?: ClinicalSafetyActor | null,
  branchId?: string
): boolean {
  if (!actor || (actor.role !== 'Admin' && actor.role !== 'Doctor')) return false;
  if (actor.status && actor.status !== 'active') return false;
  if (branchId && !canAccessBranch(actor, branchId)) return false;
  return true;
}

export function canTransitionSafetyLifecycle(
  actor: ClinicalSafetyActor | null | undefined,
  currentStatus: SafetyFlagLifecycleStatus,
  nextStatus: SafetyFlagLifecycleStatus,
  branchId: string
): boolean {
  if (!actor || !actor.role) return false;
  if (actor.status && actor.status !== 'active') return false;
  if (!canAccessBranch(actor, branchId)) return false;
  const allowedNext = SAFETY_LIFECYCLE_TRANSITIONS[currentStatus] || [];
  if (!allowedNext.includes(nextStatus)) return false;

  if (actor.role === 'Doctor') return true;

  // Admin may oversee operational closure of already-resolved cases or reopen closed cases with mandatory reason,
  // but cannot evaluate/confirm clinical risk or mark clinical resolution without a Doctor.
  if (actor.role === 'Admin') {
    if (currentStatus === 'Resolved' && nextStatus === 'Closed') return true;
    if ((currentStatus === 'Resolved' || currentStatus === 'Closed') && nextStatus === 'Reopened') {
      return true;
    }
    return false;
  }

  return false;
}

export function assertClinicalSafetyActorBranchAccess(
  actor: ClinicalSafetyActor,
  branchId: string,
  actionLabel: string
): void {
  if (!canViewClinicalSafetyModule(actor)) {
    throw new Error(`Role "${actor.role || 'Unknown'}" is not authorized to ${actionLabel}.`);
  }
  if (!canAccessBranch(actor, branchId)) {
    throw new Error(
      `Branch isolation policy blocks ${actionLabel} for branch "${branchId}".`
    );
  }
}

export function isValidIsoDate(value?: string): boolean {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value.trim()));
}

export function validateAndCreateSafetyObservation(params: {
  id?: string;
  existingObservations: ClinicalSafetyObservationRecord[];
  patient: Patient;
  branchId?: string;
  category: ClinicalSafetyCategory;
  customCategoryLabel?: string;
  description: string;
  sourceOfInformation: SafetyObservationSource;
  linkedRecordType?: SafetyLinkedRecordType;
  linkedRecordId?: string;
  linkedRecordReference?: string;
  assignedDoctor?: StaffMember;
  dueReviewAt?: string;
  actor: ClinicalSafetyActor;
  nowIso?: string;
  todayIso?: string;
}): ClinicalSafetyObservationRecord {
  const { patient, actor } = params;
  if (!patient || !patient.id) {
    throw new Error('A permanent patient record is required to log a clinical safety observation.');
  }
  if (patient.status === 'Archived') {
    throw new Error('Cannot create a new safety observation for an archived patient profile.');
  }

  const branchId = resolveRecordBranchId(params.branchId || patient.branchId);
  assertClinicalSafetyActorBranchAccess(actor, branchId, 'report a clinical safety observation');

  const description = String(params.description || '').trim();
  if (description.length < 5) {
    throw new Error('Safety observation description must be at least 5 characters.');
  }
  if (description.length > 2000) {
    throw new Error('Safety observation description cannot exceed 2000 characters.');
  }

  if (!DEFAULT_CLINICAL_SAFETY_CATEGORIES.includes(params.category)) {
    throw new Error(`Unsupported clinical safety category: ${params.category}`);
  }
  if (!SAFETY_OBSERVATION_SOURCES.includes(params.sourceOfInformation)) {
    throw new Error(`Unsupported observation source: ${params.sourceOfInformation}`);
  }

  const customLabel = params.customCategoryLabel?.trim();
  if (params.category === 'Other Clinical Safety Concern' && customLabel && customLabel.length < 3) {
    throw new Error('Custom concern label must be at least 3 characters.');
  }

  if (params.dueReviewAt && !isValidIsoDate(params.dueReviewAt)) {
    throw new Error('Due review date must follow YYYY-MM-DD format.');
  }

  let assignedDoctorUid: string | undefined;
  let assignedDoctorName: string | undefined;
  let assignedAt: string | undefined;
  const nowIso = params.nowIso || new Date().toISOString();

  if (params.assignedDoctor) {
    if (
      params.assignedDoctor.role !== 'Doctor' ||
      params.assignedDoctor.employmentStatus !== 'Active' ||
      params.assignedDoctor.status === 'Inactive'
    ) {
      throw new Error('Safety reviews can only be assigned to an active Doctor.');
    }
    if (!canAccessBranch(params.assignedDoctor, branchId)) {
      throw new Error(
        `Doctor "${params.assignedDoctor.name}" does not have branch access for "${branchId}".`
      );
    }
    assignedDoctorUid = params.assignedDoctor.uid || params.assignedDoctor.id;
    assignedDoctorName = params.assignedDoctor.name;
    assignedAt = nowIso;
  }

  const year = (params.todayIso || nowIso.slice(0, 10)).slice(0, 4);
  const id =
    params.id || `saf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const safetyReference = formatSafetyObservationNumber(params.existingObservations.length, year);

  const initialHistory: SafetyStatusHistoryEntry[] = [
    {
      id: `safh-${Date.now()}-1`,
      action: 'Observation Reported',
      newStatus: 'Pending Review',
      performedByUid: actor.uid,
      performedByName: actor.name,
      performedByRole: actor.role!,
      performedAt: nowIso,
      notes: `Concern reported via ${params.sourceOfInformation}. Unverified staff observation awaiting Doctor evaluation.`,
    },
  ];

  if (assignedDoctorUid && assignedDoctorName) {
    initialHistory.push({
      id: `safh-${Date.now()}-2`,
      action: 'Assigned to Doctor',
      previousStatus: 'Pending Review',
      newStatus: 'Pending Review',
      performedByUid: actor.uid,
      performedByName: actor.name,
      performedByRole: actor.role!,
      performedAt: nowIso,
      notes: `Assigned for clinical review to Dr. ${assignedDoctorName}.`,
    });
  }

  return {
    id,
    safetyReference,
    patientId: patient.id,
    patientCode: patient.patientId,
    patientName: patient.name,
    branchId,
    category: params.category,
    ...(customLabel ? { customCategoryLabel: customLabel } : {}),
    description,
    sourceOfInformation: params.sourceOfInformation,
    ...(params.linkedRecordType ? { linkedRecordType: params.linkedRecordType } : {}),
    ...(params.linkedRecordId ? { linkedRecordId: params.linkedRecordId.trim() } : {}),
    ...(params.linkedRecordReference
      ? { linkedRecordReference: params.linkedRecordReference.trim() }
      : {}),
    // Always begins as unconfirmed staff concern with zero automatic risk classification
    status: 'Pending Review',
    concernOnly: true,
    doctorConfirmed: false,
    reportedByUid: actor.uid,
    reportedByName: actor.name,
    reportedByRole: actor.role!,
    reportedAt: nowIso,
    ...(assignedDoctorUid ? { assignedDoctorUid } : {}),
    ...(assignedDoctorName ? { assignedDoctorName } : {}),
    ...(assignedAt ? { assignedAt } : {}),
    ...(params.dueReviewAt ? { dueReviewAt: params.dueReviewAt } : {}),
    assessmentHistory: [],
    escalationHistory: [],
    escalated: false,
    reopenCount: 0,
    patientInstructionsApproved: false,
    releasedToPatient: false,
    statusHistory: initialHistory,
    createdAt: nowIso,
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };
}

export function assignSafetyConcernToDoctor(params: {
  observation: ClinicalSafetyObservationRecord;
  targetDoctor: StaffMember;
  dueReviewAt?: string;
  actor: ClinicalSafetyActor;
  notes?: string;
  nowIso?: string;
}): ClinicalSafetyObservationRecord {
  const { observation, targetDoctor, actor } = params;
  if (!canAssignOrEscalateSafetyCase(actor, observation.branchId)) {
    throw new Error('Only an active Admin or Doctor with branch access can assign safety reviews.');
  }
  if (
    targetDoctor.role !== 'Doctor' ||
    targetDoctor.employmentStatus !== 'Active' ||
    targetDoctor.status === 'Inactive'
  ) {
    throw new Error('Target clinician must be an active Doctor.');
  }
  if (!canAccessBranch(targetDoctor, observation.branchId)) {
    throw new Error(
      `Dr. ${targetDoctor.name} is not assigned to branch "${observation.branchId}".`
    );
  }
  if (params.dueReviewAt && !isValidIsoDate(params.dueReviewAt)) {
    throw new Error('Due review date must follow YYYY-MM-DD format.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nextStatus: SafetyFlagLifecycleStatus =
    observation.status === 'Reported' ? 'Pending Review' : observation.status;

  const entry: SafetyStatusHistoryEntry = {
    id: `safh-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    action: 'Assigned to Doctor',
    previousStatus: observation.status,
    newStatus: nextStatus,
    performedByUid: actor.uid,
    performedByName: actor.name,
    performedByRole: actor.role!,
    performedAt: nowIso,
    notes:
      params.notes?.trim() ||
      `Assigned to Dr. ${targetDoctor.name}${params.dueReviewAt ? ` (Review due ${params.dueReviewAt})` : ''}.`,
  };

  return {
    ...observation,
    status: nextStatus,
    assignedDoctorUid: targetDoctor.uid || targetDoctor.id,
    assignedDoctorName: targetDoctor.name,
    assignedAt: nowIso,
    ...(params.dueReviewAt ? { dueReviewAt: params.dueReviewAt } : {}),
    statusHistory: [...observation.statusHistory, entry],
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };
}

export function recordDoctorRiskAssessment(params: {
  observation: ClinicalSafetyObservationRecord;
  riskCategory: DoctorRiskCategory;
  clinicalAssessment: string;
  assessmentReason: string;
  requiredReviewAction: string;
  urgentClinicalGuidanceNotice?: string;
  reviewDate: string;
  nextReviewDate?: string;
  nextStatus?: 'Under Clinical Review' | 'Action Required' | 'Monitoring' | 'Resolved';
  resolutionSummary?: string;
  actor: ClinicalSafetyActor;
  nowIso?: string;
}): ClinicalSafetyObservationRecord {
  const { observation, actor } = params;
  if (!canPerformDoctorSafetyAssessment(actor, observation.branchId)) {
    throw new Error(
      'Only an active Doctor assigned to this branch may confirm clinical risk or record a risk assessment.'
    );
  }
  if (!DOCTOR_RISK_CATEGORIES.includes(params.riskCategory)) {
    throw new Error(`Invalid doctor risk category: ${params.riskCategory}`);
  }
  const clinicalAssessment = String(params.clinicalAssessment || '').trim();
  const assessmentReason = String(params.assessmentReason || '').trim();
  const requiredReviewAction = String(params.requiredReviewAction || '').trim();

  if (clinicalAssessment.length < 5) {
    throw new Error('Clinical assessment narrative must be at least 5 characters.');
  }
  if (assessmentReason.length < 5) {
    throw new Error('Clinical assessment reason must be at least 5 characters.');
  }
  if (requiredReviewAction.length < 3) {
    throw new Error('Required review action must be documented.');
  }
  if (!isValidIsoDate(params.reviewDate)) {
    throw new Error('Review date must follow YYYY-MM-DD format.');
  }
  if (params.nextReviewDate) {
    if (!isValidIsoDate(params.nextReviewDate)) {
      throw new Error('Next review date must follow YYYY-MM-DD format.');
    }
    if (params.nextReviewDate < params.reviewDate) {
      throw new Error('Next review date cannot be earlier than the clinical review date.');
    }
  }

  const targetStatus: SafetyFlagLifecycleStatus =
    params.nextStatus ||
    (params.riskCategory === 'High' || params.riskCategory === 'Urgent Review'
      ? 'Action Required'
      : 'Monitoring');

  if (!canTransitionSafetyLifecycle(actor, observation.status, targetStatus, observation.branchId)) {
    throw new Error(
      `Cannot transition safety record from "${observation.status}" to "${targetStatus}" during assessment.`
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const urgentGuidance = params.urgentClinicalGuidanceNotice?.trim();

  const newAssessment: DoctorRiskAssessmentEntry = {
    id: `safassess-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    riskCategory: params.riskCategory,
    clinicalAssessment,
    assessmentReason,
    requiredReviewAction,
    ...(urgentGuidance ? { urgentClinicalGuidanceNotice: urgentGuidance } : {}),
    reviewDate: params.reviewDate,
    ...(params.nextReviewDate ? { nextReviewDate: params.nextReviewDate } : {}),
    assessedByDoctorUid: actor.uid,
    assessedByDoctorName: actor.name,
    assessedAt: nowIso,
  };

  const historyEntry: SafetyStatusHistoryEntry = {
    id: `safh-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    action: targetStatus === 'Resolved' ? 'Resolved' : 'Doctor Risk Assessment',
    previousStatus: observation.status,
    newStatus: targetStatus,
    performedByUid: actor.uid,
    performedByName: actor.name,
    performedByRole: 'Doctor',
    performedAt: nowIso,
    reason: assessmentReason,
    notes: `Doctor assessed risk category: ${params.riskCategory}. Action: ${requiredReviewAction}`,
  };

  return {
    ...observation,
    status: targetStatus,
    concernOnly: false,
    doctorConfirmed: true,
    assignedDoctorUid: observation.assignedDoctorUid || actor.uid,
    assignedDoctorName: observation.assignedDoctorName || actor.name,
    assignedAt: observation.assignedAt || nowIso,
    dueReviewAt: params.nextReviewDate || observation.dueReviewAt,
    doctorAssessment: newAssessment,
    assessmentHistory: [...observation.assessmentHistory, newAssessment],
    ...(targetStatus === 'Resolved'
      ? {
          resolvedAt: nowIso,
          resolvedByUid: actor.uid,
          resolvedByName: actor.name,
          resolutionSummary: params.resolutionSummary?.trim() || clinicalAssessment,
        }
      : {}),
    statusHistory: [...observation.statusHistory, historyEntry],
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };
}

export function transitionSafetyObservationStatus(params: {
  observation: ClinicalSafetyObservationRecord;
  nextStatus: SafetyFlagLifecycleStatus;
  actor: ClinicalSafetyActor;
  reason?: string;
  actionTakenSummary?: string;
  resolutionSummary?: string;
  dueReviewAt?: string;
  nowIso?: string;
}): ClinicalSafetyObservationRecord {
  const { observation, nextStatus, actor } = params;
  if (!canTransitionSafetyLifecycle(actor, observation.status, nextStatus, observation.branchId)) {
    throw new Error(
      `Role "${actor.role || 'Unknown'}" cannot transition safety case from "${observation.status}" to "${nextStatus}".`
    );
  }

  if (nextStatus === 'Reopened') {
    return reopenSafetyObservation({
      observation,
      actor,
      reason: params.reason || '',
      dueReviewAt: params.dueReviewAt,
      nowIso: params.nowIso,
    });
  }

  if (nextStatus === 'Resolved' && !observation.doctorConfirmed) {
    throw new Error('A Doctor risk assessment/review must be recorded before resolving a safety case.');
  }

  if (nextStatus === 'Closed' && observation.status !== 'Resolved') {
    throw new Error('Safety case must be Resolved before it can be Closed.');
  }

  if (params.dueReviewAt && !isValidIsoDate(params.dueReviewAt)) {
    throw new Error('Due review date must follow YYYY-MM-DD format.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const reason = params.reason?.trim();
  const actionTaken = params.actionTakenSummary?.trim();
  const resolutionSummary = params.resolutionSummary?.trim();

  if (nextStatus === 'Resolved' && (!resolutionSummary || resolutionSummary.length < 5)) {
    throw new Error('Resolution summary (at least 5 characters) is required when resolving a safety case.');
  }

  const actionLabel: SafetyStatusHistoryEntry['action'] =
    nextStatus === 'Resolved'
      ? 'Resolved'
      : nextStatus === 'Closed'
        ? 'Closed'
        : 'Status Transition';

  const historyEntry: SafetyStatusHistoryEntry = {
    id: `safh-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    action: actionLabel,
    previousStatus: observation.status,
    newStatus: nextStatus,
    performedByUid: actor.uid,
    performedByName: actor.name,
    performedByRole: actor.role!,
    performedAt: nowIso,
    ...(reason ? { reason } : {}),
    notes: resolutionSummary || actionTaken || `Transitioned to ${nextStatus}.`,
  };

  return {
    ...observation,
    status: nextStatus,
    ...(params.dueReviewAt ? { dueReviewAt: params.dueReviewAt } : {}),
    ...(actionTaken ? { actionTakenSummary: actionTaken } : {}),
    ...(nextStatus === 'Resolved'
      ? {
          resolutionSummary,
          resolvedAt: nowIso,
          resolvedByUid: actor.uid,
          resolvedByName: actor.name,
        }
      : {}),
    ...(nextStatus === 'Closed' ? { closedAt: nowIso } : {}),
    statusHistory: [...observation.statusHistory, historyEntry],
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };
}

export function reopenSafetyObservation(params: {
  observation: ClinicalSafetyObservationRecord;
  actor: ClinicalSafetyActor;
  reason: string;
  dueReviewAt?: string;
  nowIso?: string;
}): ClinicalSafetyObservationRecord {
  const { observation, actor } = params;
  if (!canTransitionSafetyLifecycle(actor, observation.status, 'Reopened', observation.branchId)) {
    throw new Error(
      `Cannot reopen safety case "${observation.safetyReference}" from status "${observation.status}".`
    );
  }
  const reason = String(params.reason || '').trim();
  if (reason.length < 5) {
    throw new Error('A documented reason (at least 5 characters) is mandatory to reopen a safety case.');
  }
  if (params.dueReviewAt && !isValidIsoDate(params.dueReviewAt)) {
    throw new Error('Due review date must follow YYYY-MM-DD format.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const entry: SafetyStatusHistoryEntry = {
    id: `safh-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    action: 'Reopened',
    previousStatus: observation.status,
    newStatus: 'Reopened',
    performedByUid: actor.uid,
    performedByName: actor.name,
    performedByRole: actor.role!,
    performedAt: nowIso,
    reason,
    notes: `Case reopened: ${reason}`,
  };

  return {
    ...observation,
    status: 'Reopened',
    reopenCount: (observation.reopenCount || 0) + 1,
    lastReopenReason: reason,
    ...(params.dueReviewAt ? { dueReviewAt: params.dueReviewAt } : {}),
    statusHistory: [...observation.statusHistory, entry],
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };
}

export function isSafetyReviewOverdue(
  observation: ClinicalSafetyObservationRecord,
  todayIso: string
): boolean {
  if (!isSafetyCaseOpen(observation.status)) return false;
  if (!observation.dueReviewAt || !isValidIsoDate(observation.dueReviewAt)) return false;
  return observation.dueReviewAt < todayIso;
}

export function escalateSafetyObservation(params: {
  observation: ClinicalSafetyObservationRecord;
  targetDoctor: StaffMember;
  reason: string;
  actor: ClinicalSafetyActor;
  todayIso?: string;
  nowIso?: string;
}): ClinicalSafetyObservationRecord {
  const { observation, targetDoctor, actor } = params;
  if (!canAssignOrEscalateSafetyCase(actor, observation.branchId)) {
    throw new Error('Only an active Admin or Doctor with branch access can escalate a safety review.');
  }
  if (!isSafetyCaseOpen(observation.status)) {
    throw new Error('Resolved or closed safety cases must be reopened before escalation.');
  }
  if (
    targetDoctor.role !== 'Doctor' ||
    targetDoctor.employmentStatus !== 'Active' ||
    targetDoctor.status === 'Inactive'
  ) {
    throw new Error('Safety escalations must target an active Doctor.');
  }
  if (!canAccessBranch(targetDoctor, observation.branchId)) {
    throw new Error(
      `Dr. ${targetDoctor.name} does not have branch access for "${observation.branchId}".`
    );
  }
  const reason = String(params.reason || '').trim();
  if (reason.length < 5) {
    throw new Error('Escalation reason must be at least 5 characters.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const todayIso = params.todayIso || nowIso.slice(0, 10);
  const overdueDetected = isSafetyReviewOverdue(observation, todayIso);
  const resolvedDoctorUid = targetDoctor.uid || targetDoctor.id;

  const escalation: SafetyEscalationEntry = {
    id: `safesc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    escalatedAt: nowIso,
    escalatedByUid: actor.uid,
    escalatedByName: actor.name,
    escalatedByRole: actor.role!,
    targetDoctorUid: resolvedDoctorUid,
    targetDoctorName: targetDoctor.name,
    reason,
    overdueDetected,
  };

  const historyEntry: SafetyStatusHistoryEntry = {
    id: `safh-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    action: 'Escalated',
    previousStatus: observation.status,
    newStatus: observation.status,
    performedByUid: actor.uid,
    performedByName: actor.name,
    performedByRole: actor.role!,
    performedAt: nowIso,
    reason,
    notes: `Escalated to Dr. ${targetDoctor.name}${overdueDetected ? ' (overdue review flagged)' : ''}.`,
  };

  return {
    ...observation,
    assignedDoctorUid: resolvedDoctorUid,
    assignedDoctorName: targetDoctor.name,
    assignedAt: observation.assignedAt || nowIso,
    escalated: true,
    escalationHistory: [...observation.escalationHistory, escalation],
    statusHistory: [...observation.statusHistory, historyEntry],
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };
}

export function acknowledgeSafetyObservation(params: {
  observation: ClinicalSafetyObservationRecord;
  actor: ClinicalSafetyActor;
  acknowledgementNotes?: string;
  actionTaken?: string;
  nowIso?: string;
}): ClinicalSafetyObservationRecord {
  const { observation, actor } = params;
  if (!canPerformDoctorSafetyAssessment(actor, observation.branchId)) {
    throw new Error('Only an active Doctor with branch access can acknowledge a clinical safety alert.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const ackNotes = params.acknowledgementNotes?.trim() || 'Acknowledged by reviewing Doctor.';
  const actionTaken = params.actionTaken?.trim();

  const updatedEscalations = observation.escalationHistory.map((esc, idx) =>
    idx === observation.escalationHistory.length - 1 && !esc.acknowledgedAt
      ? {
          ...esc,
          acknowledgedAt: nowIso,
          acknowledgedByUid: actor.uid,
          acknowledgedByName: actor.name,
          acknowledgementNotes: ackNotes,
          ...(actionTaken ? { actionTaken } : {}),
        }
      : esc
  );

  const historyEntry: SafetyStatusHistoryEntry = {
    id: `safh-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    action: 'Acknowledged',
    previousStatus: observation.status,
    newStatus: observation.status,
    performedByUid: actor.uid,
    performedByName: actor.name,
    performedByRole: 'Doctor',
    performedAt: nowIso,
    notes: actionTaken ? `${ackNotes} Action: ${actionTaken}` : ackNotes,
  };

  return {
    ...observation,
    acknowledgedAt: nowIso,
    acknowledgedByUid: actor.uid,
    acknowledgedByName: actor.name,
    ...(actionTaken ? { actionTakenSummary: actionTaken } : {}),
    escalationHistory: updatedEscalations,
    statusHistory: [...observation.statusHistory, historyEntry],
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };
}

export function releaseSafetyInstructionsToPatient(params: {
  observation: ClinicalSafetyObservationRecord;
  patientInstructionsText: string;
  actor: ClinicalSafetyActor;
  nowIso?: string;
}): ClinicalSafetyObservationRecord {
  const { observation, actor } = params;
  if (!canPerformDoctorSafetyAssessment(actor, observation.branchId)) {
    throw new Error(
      'Only an active Doctor may approve and publish patient-facing safety instructions.'
    );
  }
  if (!observation.doctorConfirmed || !observation.doctorAssessment) {
    throw new Error(
      'Internal observations cannot be published to the Patient Portal until confirmed by a Doctor assessment.'
    );
  }
  const instructions = String(params.patientInstructionsText || '').trim();
  if (instructions.length < 5) {
    throw new Error('Patient-facing instructions must be at least 5 characters.');
  }
  if (instructions.length > 2000) {
    throw new Error('Patient-facing instructions cannot exceed 2000 characters.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const historyEntry: SafetyStatusHistoryEntry = {
    id: `safh-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    action: 'Patient Instructions Released',
    previousStatus: observation.status,
    newStatus: observation.status,
    performedByUid: actor.uid,
    performedByName: actor.name,
    performedByRole: 'Doctor',
    performedAt: nowIso,
    notes: 'Doctor-approved patient-facing safety guidance released to Patient Portal.',
  };

  return {
    ...observation,
    patientInstructionsApproved: true,
    releasedToPatient: true,
    patientInstructionsText: instructions,
    patientInstructionsReleasedAt: nowIso,
    patientInstructionsReleasedByUid: actor.uid,
    patientInstructionsReleasedByName: actor.name,
    statusHistory: [...observation.statusHistory, historyEntry],
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };
}

/**
 * Strictly redacts internal clinical observations, staff reporter UIDs, unconfirmed concerns,
 * doctor internal reasoning, risk classification labels, and escalation audit logs before exposure
 * to the Patient Portal.
 */
export function sanitizeSafetyRecordForPatientPortal(
  observation: ClinicalSafetyObservationRecord
): PatientPortalSafetyNotice | null {
  if (
    !observation ||
    observation.concernOnly ||
    !observation.doctorConfirmed ||
    !observation.patientInstructionsApproved ||
    !observation.releasedToPatient
  ) {
    return null;
  }

  const instructions = String(observation.patientInstructionsText || '').trim();
  if (!instructions) return null;

  const doctorName =
    observation.patientInstructionsReleasedByName ||
    observation.doctorAssessment?.assessedByDoctorName ||
    observation.assignedDoctorName ||
    'Attending Doctor';

  return {
    id: observation.id,
    safetyReference: observation.safetyReference,
    patientId: observation.patientId,
    patientCode: observation.patientCode,
    branchId: observation.branchId,
    doctorName,
    patientInstructionsText: instructions,
    releasedAt: observation.patientInstructionsReleasedAt || observation.updatedAt,
    ...(observation.doctorAssessment?.nextReviewDate
      ? { nextReviewDate: observation.doctorAssessment.nextReviewDate }
      : {}),
    status:
      observation.status === 'Resolved' || observation.status === 'Closed'
        ? 'Completed'
        : 'Active Guidance',
  };
}

export interface ClinicalSafetyOperationalSummary {
  authorized: boolean;
  totalRecords: number;
  totalOpen: number;
  pendingClinicalReview: number;
  overdueSafetyReviews: number;
  actionRequiredCount: number;
  monitoringCount: number;
  escalatedUnacknowledged: number;
  resolvedOrClosedCount: number;
  branchBreakdown: Array<{
    branchId: string;
    branchName: string;
    openCount: number;
    pendingReviewCount: number;
    overdueCount: number;
  }>;
}

/**
 * Aggregated branch-scoped operational safety summary with zero patient PII
 * and zero ranking of doctors or staff.
 */
export function aggregateClinicalSafetyOperationalSummary(params: {
  observations: ClinicalSafetyObservationRecord[];
  branches: ClinicBranch[];
  actor?: ClinicalSafetyActor | null;
  todayIso: string;
  selectedBranchId?: string;
}): ClinicalSafetyOperationalSummary {
  const { observations, branches, actor, todayIso, selectedBranchId } = params;
  if (!canViewClinicalSafetyModule(actor)) {
    return {
      authorized: false,
      totalRecords: 0,
      totalOpen: 0,
      pendingClinicalReview: 0,
      overdueSafetyReviews: 0,
      actionRequiredCount: 0,
      monitoringCount: 0,
      escalatedUnacknowledged: 0,
      resolvedOrClosedCount: 0,
      branchBreakdown: [],
    };
  }

  const branchScoped = observations.filter((obs) => {
    if (!canAccessBranch(actor, obs.branchId)) return false;
    if (selectedBranchId && selectedBranchId !== 'all' && obs.branchId !== selectedBranchId) {
      return false;
    }
    return true;
  });

  let totalOpen = 0;
  let pendingClinicalReview = 0;
  let overdueSafetyReviews = 0;
  let actionRequiredCount = 0;
  let monitoringCount = 0;
  let escalatedUnacknowledged = 0;
  let resolvedOrClosedCount = 0;

  const byBranch = new Map<
    string,
    { openCount: number; pendingReviewCount: number; overdueCount: number }
  >();

  for (const obs of branchScoped) {
    const entry = byBranch.get(obs.branchId) || {
      openCount: 0,
      pendingReviewCount: 0,
      overdueCount: 0,
    };

    if (isSafetyCaseOpen(obs.status)) {
      totalOpen += 1;
      entry.openCount += 1;
      if (obs.status === 'Reported' || obs.status === 'Pending Review' || obs.status === 'Reopened') {
        pendingClinicalReview += 1;
        entry.pendingReviewCount += 1;
      }
      if (obs.status === 'Action Required') {
        actionRequiredCount += 1;
      }
      if (obs.status === 'Monitoring') {
        monitoringCount += 1;
      }
      if (isSafetyReviewOverdue(obs, todayIso)) {
        overdueSafetyReviews += 1;
        entry.overdueCount += 1;
      }
      if (obs.escalated && !obs.acknowledgedAt) {
        escalatedUnacknowledged += 1;
      }
    } else {
      resolvedOrClosedCount += 1;
    }

    byBranch.set(obs.branchId, entry);
  }

  const branchBreakdown = Array.from(byBranch.entries()).map(([branchId, counts]) => {
    const b = branches.find((item) => item.id === branchId);
    return {
      branchId,
      branchName: b ? b.name : branchId,
      openCount: counts.openCount,
      pendingReviewCount: counts.pendingReviewCount,
      overdueCount: counts.overdueCount,
    };
  });

  return {
    authorized: true,
    totalRecords: branchScoped.length,
    totalOpen,
    pendingClinicalReview,
    overdueSafetyReviews,
    actionRequiredCount,
    monitoringCount,
    escalatedUnacknowledged,
    resolvedOrClosedCount,
    branchBreakdown,
  };
}
