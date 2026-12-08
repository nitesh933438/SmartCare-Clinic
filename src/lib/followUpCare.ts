import {
  AppNotification,
  Consultation,
  FollowUpRecallAttempt,
  FollowUpRecommendation,
  FollowUpStatus,
  Patient,
  RecallMethod,
  RecallOutcome,
  StaffRole,
} from '../types/clinic';
import { createSafeNotification } from './notifications';
import { isRecordOwnedByPatient, isValidClinicDateString } from './patientPortal';

export interface FollowUpActor {
  uid: string;
  name: string;
  role: StaffRole;
  doctorId?: string;
}

export type FollowUpBucket =
  | 'overdue'
  | 'due_today'
  | 'upcoming'
  | 'scheduled'
  | 'completed'
  | 'cancelled';

export interface FollowUpDashboardSummary {
  dueToday: number;
  upcoming: number;
  overdue: number;
  scheduled: number;
  completed: number;
  cancelled: number;
  total: number;
}

export interface FollowUpFilterOptions {
  date?: string;
  doctorName?: string;
  department?: string;
  status?: FollowUpStatus | 'all';
  search?: string;
}

export interface RecallQueueEntry {
  followUp: FollowUpRecommendation;
  effectiveStatus: FollowUpStatus;
  daysOverdue: number;
  recallCount: number;
  lastAttempt?: FollowUpRecallAttempt;
}

export interface PatientPortalFollowUpView {
  id: string;
  patientId: string;
  patientCode?: string;
  consultationId: string;
  doctorId?: string;
  doctorName: string;
  department: string;
  recommendedDate: string;
  reason: string;
  status: FollowUpStatus;
  doctorApproved: true;
  scheduledAppointmentId?: string;
  scheduledDate?: string;
  scheduledTime?: string;
  createdAt: string;
  updatedAt: string;
}

export const FOLLOW_UP_ACCESS_ROLES: StaffRole[] = ['Admin', 'Doctor', 'Receptionist'];
export const FOLLOW_UP_CLINICAL_ROLES: StaffRole[] = ['Admin', 'Doctor'];
export const FOLLOW_UP_RECALL_ROLES: StaffRole[] = ['Admin', 'Doctor', 'Receptionist'];

export const RECALL_METHODS: RecallMethod[] = ['Phone', 'In-Person', 'Portal Notice', 'Other'];
export const RECALL_OUTCOMES: RecallOutcome[] = [
  'Reached - Confirmed',
  'Reached - Reschedule Requested',
  'No Answer',
  'Callback Requested',
  'Declined Follow-up',
  'Contact Number Issue',
];

export function canRoleAccessFollowUpModule(role?: StaffRole | null): boolean {
  if (!role) return false;
  return FOLLOW_UP_ACCESS_ROLES.includes(role);
}

export function canRoleCreateOrApproveFollowUp(role?: StaffRole | null): boolean {
  if (!role) return false;
  return role === 'Doctor' || role === 'Admin';
}

export function canRoleViewClinicalFollowUpReason(role?: StaffRole | null): boolean {
  if (!role) return false;
  return FOLLOW_UP_CLINICAL_ROLES.includes(role);
}

export function canRoleRecordRecallAttempt(role?: StaffRole | null): boolean {
  if (!role) return false;
  return FOLLOW_UP_RECALL_ROLES.includes(role);
}

export function canRoleScheduleFromFollowUp(role?: StaffRole | null): boolean {
  if (!role) return false;
  return FOLLOW_UP_ACCESS_ROLES.includes(role);
}

export function sanitizeFollowUpDocKey(raw: string, prefix: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!cleaned) {
    return `${prefix}-${Date.now()}`;
  }
  const withPrefix = cleaned.startsWith(prefix) ? cleaned : `${prefix}-${cleaned}`;
  return withPrefix.slice(0, 120);
}

/**
 * Deterministic ID builder preventing duplicate follow-ups for repeated submissions
 * with the same consultation + recommendedDate or explicit idempotency key.
 */
export function buildFollowUpId(params: {
  consultationId: string;
  recommendedDate: string;
  idempotencyKey?: string;
}): string {
  if (params.idempotencyKey && params.idempotencyKey.trim()) {
    return sanitizeFollowUpDocKey(params.idempotencyKey, 'fu');
  }
  const base = `${params.consultationId.trim()}_${params.recommendedDate.trim()}`;
  return sanitizeFollowUpDocKey(base, 'fu');
}

export function buildRecallAttemptId(params: {
  followUpId: string;
  attemptDate: string;
  idempotencyKey?: string;
}): string {
  if (params.idempotencyKey && params.idempotencyKey.trim()) {
    return sanitizeFollowUpDocKey(params.idempotencyKey, 'recall');
  }
  return `recall-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function addDaysToClinicDate(baseDateIso: string, days: number): string {
  if (!isValidClinicDateString(baseDateIso) || !Number.isFinite(days)) {
    return '';
  }
  const [y, m, d] = baseDateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + Math.trunc(days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function diffClinicDatesInDays(earlierIso: string, laterIso: string): number {
  if (!isValidClinicDateString(earlierIso) || !isValidClinicDateString(laterIso)) {
    return 0;
  }
  const [y1, m1, d1] = earlierIso.split('-').map(Number);
  const [y2, m2, d2] = laterIso.split('-').map(Number);
  const utc1 = Date.UTC(y1, m1 - 1, d1);
  const utc2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utc2 - utc1) / (1000 * 60 * 60 * 24));
}

/**
 * Never alters historical records; dynamically computes 'Overdue' when
 * a Pending follow-up's doctor-recommended date is before todayIso.
 */
export function getEffectiveFollowUpStatus(
  followUp: Pick<FollowUpRecommendation, 'status' | 'recommendedDate'>,
  todayIso: string
): FollowUpStatus {
  if (followUp.status === 'Pending' && isValidClinicDateString(todayIso)) {
    if (followUp.recommendedDate < todayIso) {
      return 'Overdue';
    }
  }
  return followUp.status;
}

export function classifyFollowUpBucket(
  followUp: Pick<FollowUpRecommendation, 'status' | 'recommendedDate'>,
  todayIso: string
): FollowUpBucket {
  const effective = getEffectiveFollowUpStatus(followUp, todayIso);
  if (effective === 'Completed') return 'completed';
  if (effective === 'Cancelled') return 'cancelled';
  if (effective === 'Scheduled') return 'scheduled';
  if (effective === 'Overdue') return 'overdue';
  if (followUp.recommendedDate === todayIso) return 'due_today';
  return 'upcoming';
}

export function computeFollowUpDashboardSummary(
  followUps: FollowUpRecommendation[],
  todayIso: string
): FollowUpDashboardSummary {
  const summary: FollowUpDashboardSummary = {
    dueToday: 0,
    upcoming: 0,
    overdue: 0,
    scheduled: 0,
    completed: 0,
    cancelled: 0,
    total: followUps.length,
  };
  for (const item of followUps) {
    const bucket = classifyFollowUpBucket(item, todayIso);
    if (bucket === 'due_today') summary.dueToday += 1;
    else if (bucket === 'upcoming') summary.upcoming += 1;
    else if (bucket === 'overdue') summary.overdue += 1;
    else if (bucket === 'scheduled') summary.scheduled += 1;
    else if (bucket === 'completed') summary.completed += 1;
    else if (bucket === 'cancelled') summary.cancelled += 1;
  }
  return summary;
}

export function validateAndPrepareFollowUp(params: {
  actor: FollowUpActor;
  patient?: Patient | null;
  consultation?: Consultation | null;
  department: string;
  recommendedDate: string;
  reason: string;
  doctorApproved?: boolean;
  idempotencyKey?: string;
  nowIso?: string;
}): FollowUpRecommendation {
  const { actor, patient, consultation, department, recommendedDate, reason, idempotencyKey } =
    params;

  if (!canRoleCreateOrApproveFollowUp(actor.role)) {
    throw new Error(
      'Access denied: only Doctors or Clinic Admins can create follow-up recommendations.'
    );
  }

  if (!patient) {
    throw new Error('Cannot create follow-up: linked patient record does not exist.');
  }
  if (patient.status === 'Archived') {
    throw new Error(
      `Cannot create follow-up: patient ${patient.name} is archived.`
    );
  }

  if (!consultation) {
    throw new Error('Cannot create follow-up: linked consultation record does not exist.');
  }
  if (!isRecordOwnedByPatient(consultation.patientId, patient.id, patient.patientId)) {
    throw new Error(
      'Follow-up integrity error: consultation does not belong to the selected patient.'
    );
  }

  if (actor.role === 'Doctor') {
    const actorMatchesDoc =
      (actor.uid && consultation.createdByUid === actor.uid) ||
      (actor.doctorId && consultation.doctorId === actor.doctorId) ||
      actor.name.trim().toLowerCase() === consultation.doctorName.trim().toLowerCase();
    if (!actorMatchesDoc) {
      throw new Error(
        `Access denied: Dr. ${actor.name} can only create follow-ups for their own consultations.`
      );
    }
  }

  const trimmedDate = recommendedDate.trim();
  if (!isValidClinicDateString(trimmedDate)) {
    throw new Error('Please enter a valid doctor-recommended follow-up date (YYYY-MM-DD).');
  }
  if (isValidClinicDateString(consultation.date) && trimmedDate < consultation.date) {
    throw new Error(
      `Recommended follow-up date (${trimmedDate}) cannot precede the consultation date (${consultation.date}).`
    );
  }

  const trimmedReason = reason.trim();
  if (trimmedReason.length < 3 || trimmedReason.length > 280) {
    throw new Error(
      'Doctor-entered follow-up reason must be between 3 and 280 characters.'
    );
  }

  const trimmedDept = department.trim();
  if (!trimmedDept) {
    throw new Error('Department is required for follow-up routing.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const isApprovedConsultation =
    params.doctorApproved !== undefined
      ? Boolean(params.doctorApproved)
      : consultation.prescriptionStatus === 'Approved' || actor.role === 'Doctor';

  const id = buildFollowUpId({
    consultationId: consultation.id,
    recommendedDate: trimmedDate,
    idempotencyKey,
  });

  return {
    id,
    patientId: patient.id,
    patientCode: patient.patientId,
    patientName: patient.name,
    patientPhone: patient.phone,
    consultationId: consultation.id,
    ...(consultation.appointmentId ? { appointmentId: consultation.appointmentId } : {}),
    ...(consultation.doctorId ? { doctorId: consultation.doctorId } : {}),
    doctorName: consultation.doctorName,
    department: trimmedDept,
    recommendedDate: trimmedDate,
    reason: trimmedReason,
    status: 'Pending',
    doctorApproved: isApprovedConsultation,
    createdAt: nowIso,
    createdByUid: actor.uid,
    createdByName: actor.name,
    updatedAt: nowIso,
    updatedByUid: actor.uid,
    updatedByName: actor.name,
    ...(idempotencyKey ? { idempotencyKey: idempotencyKey.trim().slice(0, 128) } : {}),
  };
}

export function assertCanTransitionFollowUpStatus(params: {
  followUp: FollowUpRecommendation;
  nextStatus: FollowUpStatus;
  actorRole: StaffRole;
  scheduledAppointmentId?: string;
}): void {
  const { followUp, nextStatus, actorRole, scheduledAppointmentId } = params;

  if (!canRoleAccessFollowUpModule(actorRole)) {
    throw new Error('Access denied: unauthorized role cannot update follow-up status.');
  }

  if (followUp.status === 'Completed') {
    throw new Error(
      'Completed follow-up clinical history is immutable and cannot be modified or overwritten.'
    );
  }

  if (followUp.status === 'Cancelled' && nextStatus !== 'Cancelled') {
    throw new Error('Cancelled follow-ups cannot be reopened into active clinical history.');
  }

  if (nextStatus === 'Overdue') {
    throw new Error('Overdue status is derived automatically from the recommended date.');
  }

  if (nextStatus === 'Scheduled') {
    if (!scheduledAppointmentId || !scheduledAppointmentId.trim()) {
      throw new Error('Scheduling a follow-up requires a linked appointment ID.');
    }
  }

  if (nextStatus === 'Completed' && !canRoleCreateOrApproveFollowUp(actorRole)) {
    throw new Error('Only a Doctor or Clinic Admin can mark a follow-up clinically completed.');
  }
}

export function sanitizeFollowUpReasonForRole(
  reason: string,
  role?: StaffRole | null
): string {
  if (canRoleViewClinicalFollowUpReason(role)) {
    return reason;
  }
  return 'Clinical indication restricted (Doctor / Admin view only)';
}

export function filterFollowUps(
  followUps: FollowUpRecommendation[],
  filters: FollowUpFilterOptions,
  todayIso: string,
  viewerRole?: StaffRole | null
): FollowUpRecommendation[] {
  const q = (filters.search || '').trim().toLowerCase();
  const showClinicalReason = canRoleViewClinicalFollowUpReason(viewerRole);

  return followUps
    .filter((item) => {
      const effectiveStatus = getEffectiveFollowUpStatus(item, todayIso);
      if (filters.date && item.recommendedDate !== filters.date) {
        return false;
      }
      if (
        filters.doctorName &&
        filters.doctorName !== 'all' &&
        item.doctorName !== filters.doctorName
      ) {
        return false;
      }
      if (
        filters.department &&
        filters.department !== 'all' &&
        item.department !== filters.department
      ) {
        return false;
      }
      if (filters.status && filters.status !== 'all') {
        if (effectiveStatus !== filters.status) {
          return false;
        }
      }
      if (q) {
        const haystacks = [
          item.patientName,
          item.patientCode || '',
          item.patientId,
          item.doctorName,
          item.department,
          showClinicalReason ? item.reason : '',
        ];
        if (!haystacks.some((h) => h.toLowerCase().includes(q))) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => a.recommendedDate.localeCompare(b.recommendedDate));
}

export function paginateFollowUps<T>(
  items: T[],
  page: number,
  pageSize: number
): { items: T[]; totalPages: number; currentPage: number } {
  const safeSize = Math.max(1, Math.trunc(pageSize));
  const totalPages = Math.max(1, Math.ceil(items.length / safeSize));
  const currentPage = Math.min(totalPages, Math.max(1, Math.trunc(page)));
  const start = (currentPage - 1) * safeSize;
  return {
    items: items.slice(start, start + safeSize),
    totalPages,
    currentPage,
  };
}

const NON_COMPLIANCE_LABEL_REGEX = /\b(non[-\s]?compliant|noncompliant|defaulter|uncooperative|irresponsible)\b/i;

export function containsProhibitedComplianceLabel(text?: string): boolean {
  if (!text) return false;
  return NON_COMPLIANCE_LABEL_REGEX.test(text);
}

export function validateAndBuildRecallAttempt(params: {
  actor: FollowUpActor;
  followUp?: FollowUpRecommendation | null;
  attemptDate: string;
  method: RecallMethod;
  outcome: RecallOutcome;
  internalNotes?: string;
  idempotencyKey?: string;
  nowIso?: string;
}): FollowUpRecallAttempt {
  const { actor, followUp, attemptDate, method, outcome, internalNotes, idempotencyKey } =
    params;

  if (!canRoleRecordRecallAttempt(actor.role)) {
    throw new Error(
      'Access denied: unauthorized role cannot record patient recall attempts.'
    );
  }
  if (!followUp) {
    throw new Error('Cannot record recall: linked follow-up record was not found.');
  }
  if (followUp.status === 'Completed' || followUp.status === 'Cancelled') {
    throw new Error(
      `Cannot record recall: follow-up is already ${followUp.status}.`
    );
  }
  if (!isValidClinicDateString(attemptDate)) {
    throw new Error('Recall attempt date must be a valid YYYY-MM-DD date.');
  }
  if (!RECALL_METHODS.includes(method)) {
    throw new Error('Invalid recall contact method.');
  }
  if (!RECALL_OUTCOMES.includes(outcome)) {
    throw new Error('Invalid recall outcome.');
  }
  const cleanNotes = (internalNotes || '').trim();
  if (cleanNotes.length > 400) {
    throw new Error('Internal recall notes cannot exceed 400 characters.');
  }
  if (containsProhibitedComplianceLabel(cleanNotes)) {
    throw new Error(
      'Recall notes must use neutral operational wording and must not label patients as medically non-compliant.'
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const id = buildRecallAttemptId({
    followUpId: followUp.id,
    attemptDate,
    idempotencyKey,
  });

  return {
    id,
    followUpId: followUp.id,
    patientId: followUp.patientId,
    ...(followUp.patientCode ? { patientCode: followUp.patientCode } : {}),
    patientName: followUp.patientName,
    doctorName: followUp.doctorName,
    department: followUp.department,
    attemptDate,
    attemptTimestamp: nowIso,
    method,
    outcome,
    staffUid: actor.uid,
    staffName: actor.name,
    staffRole: actor.role,
    ...(cleanNotes ? { internalNotes: cleanNotes } : {}),
    createdAt: nowIso,
    ...(idempotencyKey ? { idempotencyKey: idempotencyKey.trim().slice(0, 128) } : {}),
  };
}

export function buildRecallQueue(
  followUps: FollowUpRecommendation[],
  recalls: FollowUpRecallAttempt[],
  todayIso: string,
  searchQuery: string = ''
): RecallQueueEntry[] {
  const recallsByFollowUp = new Map<string, FollowUpRecallAttempt[]>();
  for (const rec of recalls) {
    const list = recallsByFollowUp.get(rec.followUpId) || [];
    list.push(rec);
    recallsByFollowUp.set(rec.followUpId, list);
  }

  const q = searchQuery.trim().toLowerCase();

  return followUps
    .map((fu) => {
      const effectiveStatus = getEffectiveFollowUpStatus(fu, todayIso);
      const daysOverdue =
        effectiveStatus === 'Overdue'
          ? Math.max(0, diffClinicDatesInDays(fu.recommendedDate, todayIso))
          : 0;
      const attempts = (recallsByFollowUp.get(fu.id) || []).slice().sort((a, b) =>
        b.attemptTimestamp.localeCompare(a.attemptTimestamp)
      );
      return {
        followUp: fu,
        effectiveStatus,
        daysOverdue,
        recallCount: attempts.length,
        lastAttempt: attempts[0],
      };
    })
    .filter((entry) => {
      // Unbooked active follow-ups (Overdue or Pending) need recall outreach
      if (entry.effectiveStatus !== 'Overdue' && entry.effectiveStatus !== 'Pending') {
        return false;
      }
      if (!q) return true;
      return (
        entry.followUp.patientName.toLowerCase().includes(q) ||
        (entry.followUp.patientCode || '').toLowerCase().includes(q) ||
        entry.followUp.doctorName.toLowerCase().includes(q) ||
        entry.followUp.department.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (b.daysOverdue !== a.daysOverdue) return b.daysOverdue - a.daysOverdue;
      return a.followUp.recommendedDate.localeCompare(b.followUp.recommendedDate);
    });
}

/**
 * Patient Portal projection: returns strictly doctor-approved follow-ups
 * belonging to the verified linked patient, excluding all staff/recall internals.
 */
export function getPatientVisibleFollowUps(
  followUps: FollowUpRecommendation[],
  linkedPatientDocId: string | undefined,
  linkedPatientCode: string | undefined,
  todayIso: string
): PatientPortalFollowUpView[] {
  if (!linkedPatientDocId) return [];
  return followUps
    .filter(
      (fu) =>
        fu.doctorApproved === true &&
        isRecordOwnedByPatient(fu.patientId, linkedPatientDocId, linkedPatientCode)
    )
    .map((fu) => ({
      id: fu.id,
      patientId: fu.patientId,
      patientCode: fu.patientCode,
      consultationId: fu.consultationId,
      doctorId: fu.doctorId,
      doctorName: fu.doctorName,
      department: fu.department,
      recommendedDate: fu.recommendedDate,
      reason: fu.reason,
      status: getEffectiveFollowUpStatus(fu, todayIso),
      doctorApproved: true as const,
      scheduledAppointmentId: fu.scheduledAppointmentId,
      scheduledDate: fu.scheduledDate,
      scheduledTime: fu.scheduledTime,
      createdAt: fu.createdAt,
      updatedAt: fu.updatedAt,
    }))
    .sort((a, b) => a.recommendedDate.localeCompare(b.recommendedDate));
}

export function buildFollowUpReminderNotification(params: {
  followUp: FollowUpRecommendation;
  recipientUid?: string;
  eventKind: 'created' | 'scheduled' | 'due_or_overdue';
  createdByUid?: string;
}): AppNotification {
  const { followUp, recipientUid, eventKind, createdByUid } = params;
  const titleMap: Record<typeof eventKind, string> = {
    created: 'Follow-up Review Recommended',
    scheduled: 'Follow-up Appointment Scheduled',
    due_or_overdue: 'Follow-up Review Due Reminder',
  };
  const messageMap: Record<typeof eventKind, string> = {
    created: `Follow-up review with ${followUp.doctorName} (${followUp.department}) recommended for ${followUp.recommendedDate}.`,
    scheduled: `Follow-up appointment confirmed with ${followUp.doctorName} for ${followUp.scheduledDate || followUp.recommendedDate}${followUp.scheduledTime ? ` at ${followUp.scheduledTime}` : ''}.`,
    due_or_overdue: `Follow-up check-in with ${followUp.doctorName} (${followUp.department}) recommended date: ${followUp.recommendedDate}.`,
  };

  return createSafeNotification({
    recipientUid,
    recipientRoles: recipientUid ? undefined : ['Admin', 'Doctor', 'Receptionist'],
    title: titleMap[eventKind],
    message: messageMap[eventKind],
    type: 'follow_up_reminder',
    category: 'appointments',
    relatedRecordId: followUp.id,
    actionModule: 'appointments',
    createdByUid,
    priority: eventKind === 'due_or_overdue' ? 'high' : 'normal',
  });
}
