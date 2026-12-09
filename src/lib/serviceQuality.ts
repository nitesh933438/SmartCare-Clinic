/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Appointment,
  ClinicBranch,
  ComplaintCategoryConfig,
  ComplaintEscalationPolicy,
  ComplaintHistoryEntry,
  ComplaintInternalNote,
  ComplaintPatientVisibleResponse,
  ComplaintPriority,
  ComplaintRelatedServiceType,
  ComplaintStatus,
  FeedbackConfig,
  FeedbackExperienceAspect,
  Invoice,
  Patient,
  PatientComplaintPortalView,
  PatientComplaintRecord,
  PatientFeedbackRecord,
  StaffMember,
  StaffRole,
} from '../types/clinic';
import { canStaffAccessBranch, DEFAULT_BRANCH_ID, resolveRecordBranchId } from './branchIsolation';

export interface ServiceQualityActor {
  uid: string;
  name: string;
  role: StaffRole;
  status: string;
  branchId?: string;
  branchIds?: string[];
}

function isActiveStaff(actor: ServiceQualityActor | null | undefined): actor is ServiceQualityActor {
  return Boolean(actor && actor.uid && actor.status === 'active');
}

export function canConfigureQualityGovernance(actor: ServiceQualityActor | null | undefined): boolean {
  return isActiveStaff(actor) && actor.role === 'Admin';
}

export function canManageComplaints(actor: ServiceQualityActor | null | undefined): boolean {
  return (
    isActiveStaff(actor) &&
    (actor.role === 'Admin' ||
      actor.role === 'Doctor' ||
      actor.role === 'Receptionist' ||
      actor.role === 'Pharmacist')
  );
}

export function canViewQualityDashboard(actor: ServiceQualityActor | null | undefined): boolean {
  return isActiveStaff(actor);
}

export function canAssignComplaint(actor: ServiceQualityActor | null | undefined): boolean {
  return (
    isActiveStaff(actor) &&
    (actor.role === 'Admin' || actor.role === 'Doctor' || actor.role === 'Receptionist')
  );
}

export function canViewComplaintDetail(
  actor: ServiceQualityActor | null | undefined,
  complaint: PatientComplaintRecord
): boolean {
  if (!isActiveStaff(actor)) return false;
  if (actor.role === 'Admin') return true;
  if (!canStaffAccessBranch(actor, resolveRecordBranchId(complaint.branchId))) return false;
  // Accountants only view Billing/Payment service complaints; non-clinical privacy is preserved
  if (actor.role === 'Accountant') {
    return complaint.relatedServiceType === 'Billing';
  }
  return true;
}

// ---------------------------------------------------------------------------
// 1. DEFAULT GOVERNANCE CONFIGS & VALIDATION CONSTANTS
// ---------------------------------------------------------------------------

export const DEFAULT_FEEDBACK_CONFIG: FeedbackConfig = {
  id: 'default',
  ratingScaleMin: 1,
  ratingScaleMax: 5,
  allowOptionalComments: true,
  maxCommentLength: 1000,
  throttleWindowMinutes: 15,
  maxSubmissionsPerWindow: 5,
  retentionPolicyDays: 1825, // 5 years retention policy
  updatedAt: '2026-01-01T00:00:00.000Z',
};

export const DEFAULT_COMPLAINT_CATEGORIES: ComplaintCategoryConfig[] = [
  {
    id: 'ccat-waiting-time',
    name: 'Waiting Time & Queue Delay',
    description: 'Concerns regarding OPD waiting times, token delays, or consultation schedule.',
    defaultPriority: 'Medium',
    active: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'ccat-reception',
    name: 'Reception & Front-Desk Service',
    description: 'Feedback or complaints related to registration desk, communication, or scheduling.',
    defaultPriority: 'Medium',
    active: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'ccat-pharmacy',
    name: 'Pharmacy & Dispensing Service',
    description: 'Concerns regarding medicine counter wait time, packaging, or stock availability.',
    defaultPriority: 'High',
    active: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'ccat-billing',
    name: 'Billing & Receipt Clarification',
    description: 'Questions or disputes on invoice line items, payment receipts, or refund timelines.',
    defaultPriority: 'High',
    active: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'ccat-facility',
    name: 'Facility Cleanliness & Environment',
    description: 'Concerns about waiting area hygiene, seating, accessibility, or clinic amenities.',
    defaultPriority: 'Low',
    active: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

export const DEFAULT_ESCALATION_POLICIES: ComplaintEscalationPolicy[] = [
  {
    id: 'cexc-low',
    priority: 'Low',
    slaResponseHours: 48,
    slaResolutionHours: 120,
    autoEscalateToRole: 'Receptionist',
    active: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'cexc-medium',
    priority: 'Medium',
    slaResponseHours: 24,
    slaResolutionHours: 72,
    autoEscalateToRole: 'Receptionist',
    active: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'cexc-high',
    priority: 'High',
    slaResponseHours: 8,
    slaResolutionHours: 24,
    autoEscalateToRole: 'Admin',
    active: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'cexc-urgent',
    priority: 'Urgent',
    slaResponseHours: 2,
    slaResolutionHours: 8,
    autoEscalateToRole: 'Admin',
    active: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

export const FEEDBACK_ASPECT_LABELS: Record<FeedbackExperienceAspect, string> = {
  appointment_experience: 'Appointment Experience',
  waiting_time: 'Waiting Time',
  reception_service: 'Reception & Admin Service',
  pharmacy_service: 'Pharmacy Service',
  overall_experience: 'Overall Clinic Experience',
};

// ---------------------------------------------------------------------------
// 2. INPUT VALIDATION, THROTTLING & GOVERNANCE CONFIG
// ---------------------------------------------------------------------------

export function checkSubmissionThrottle(params: {
  existingTimestamps: string[];
  nowIso: string;
  windowMinutes: number;
  maxSubmissions: number;
}): void {
  const { existingTimestamps, nowIso, windowMinutes, maxSubmissions } = params;
  const nowMs = Date.parse(nowIso) || Date.now();
  const windowMs = Math.max(1, windowMinutes) * 60 * 1000;
  const recentCount = existingTimestamps.filter((ts) => {
    const ms = Date.parse(ts);
    return !isNaN(ms) && nowMs - ms >= 0 && nowMs - ms <= windowMs;
  }).length;

  if (recentCount >= maxSubmissions) {
    throw new Error(
      `Submission Limit Reached: Maximum ${maxSubmissions} submissions allowed per ${windowMinutes} minutes. Please try again later.`
    );
  }
}

export function validateFeedbackConfigInput(
  input: Partial<FeedbackConfig>,
  actor: ServiceQualityActor,
  nowIso?: string
): FeedbackConfig {
  if (!canConfigureQualityGovernance(actor)) {
    throw new Error('Unauthorized: Only an active Clinic Admin may configure feedback settings.');
  }
  const ratingScaleMin = Math.round(Number(input.ratingScaleMin ?? 1));
  const ratingScaleMax = Math.round(Number(input.ratingScaleMax ?? 5));
  if (!Number.isInteger(ratingScaleMin) || !Number.isInteger(ratingScaleMax) || ratingScaleMin < 1 || ratingScaleMax <= ratingScaleMin || ratingScaleMax > 10) {
    throw new Error('Rating scale must use integer bounds between 1 and 10 (e.g., 1 to 5 or 1 to 10).');
  }
  const maxCommentLength = Math.round(Number(input.maxCommentLength ?? 1000));
  if (maxCommentLength < 50 || maxCommentLength > 2000) {
    throw new Error('Max comment length must be between 50 and 2000 characters.');
  }
  const throttleWindowMinutes = Math.round(Number(input.throttleWindowMinutes ?? 15));
  const maxSubmissionsPerWindow = Math.round(Number(input.maxSubmissionsPerWindow ?? 5));
  const retentionPolicyDays = Math.round(Number(input.retentionPolicyDays ?? 1825));
  if (throttleWindowMinutes < 1 || maxSubmissionsPerWindow < 1 || retentionPolicyDays < 30) {
    throw new Error('Throttle window (>= 1m), submission cap (>= 1), and retention (>= 30d) must be positive.');
  }

  return {
    id: 'default',
    ratingScaleMin,
    ratingScaleMax,
    allowOptionalComments: input.allowOptionalComments ?? true,
    maxCommentLength,
    throttleWindowMinutes,
    maxSubmissionsPerWindow,
    retentionPolicyDays,
    updatedAt: nowIso || new Date().toISOString(),
    updatedByUid: actor.uid,
    updatedByName: actor.name,
  };
}

export function validateComplaintCategoryInput(
  input: Partial<ComplaintCategoryConfig>,
  actor: ServiceQualityActor,
  nowIso?: string
): ComplaintCategoryConfig {
  if (!canConfigureQualityGovernance(actor)) {
    throw new Error('Unauthorized: Only an active Clinic Admin may configure complaint categories.');
  }
  const name = (input.name || '').trim();
  if (name.length < 3 || name.length > 100) {
    throw new Error('Category name must be between 3 and 100 characters.');
  }
  const description = (input.description || '').trim();
  if (description.length < 5 || description.length > 300) {
    throw new Error('Category description must be between 5 and 300 characters.');
  }
  const defaultPriority: ComplaintPriority = input.defaultPriority || 'Medium';
  return {
    id: input.id?.trim() || `ccat-${Date.now()}`,
    name,
    description,
    defaultPriority,
    active: input.active ?? true,
    updatedAt: nowIso || new Date().toISOString(),
    updatedByUid: actor.uid,
    updatedByName: actor.name,
  };
}

export function validateEscalationPolicyInput(
  input: Partial<ComplaintEscalationPolicy>,
  actor: ServiceQualityActor,
  nowIso?: string
): ComplaintEscalationPolicy {
  if (!canConfigureQualityGovernance(actor)) {
    throw new Error('Unauthorized: Only an active Clinic Admin may configure escalation policies.');
  }
  const slaResponseHours = Number(input.slaResponseHours ?? 24);
  const slaResolutionHours = Number(input.slaResolutionHours ?? 72);
  if (isNaN(slaResponseHours) || slaResponseHours < 1 || isNaN(slaResolutionHours) || slaResolutionHours < slaResponseHours) {
    throw new Error('Escalation policy requires positive response hours and resolution hours >= response hours.');
  }
  return {
    id: input.id?.trim() || `cexc-${(input.priority || 'Medium').toLowerCase()}`,
    priority: input.priority || 'Medium',
    slaResponseHours,
    slaResolutionHours,
    autoEscalateToRole: input.autoEscalateToRole || 'Admin',
    active: input.active ?? true,
    updatedAt: nowIso || new Date().toISOString(),
    updatedByUid: actor.uid,
    updatedByName: actor.name,
  };
}

// ---------------------------------------------------------------------------
// 3. PATIENT FEEDBACK SUBMISSION & CORRECTION WORKFLOW
// ---------------------------------------------------------------------------

export function buildPatientFeedbackRecord(params: {
  feedbackNumber: string;
  patient: Patient;
  patientUid: string;
  branchId: string;
  appointment?: Appointment | null;
  invoice?: Invoice | null;
  aspectRatings: Partial<Record<FeedbackExperienceAspect, number>>;
  overallRating?: number;
  comments?: string;
  config: FeedbackConfig;
  existingFeedback: PatientFeedbackRecord[];
  idempotencyKey?: string;
  nowIso?: string;
}): { record: PatientFeedbackRecord; wasIdempotentHit: boolean; isCorrectionResubmission: boolean } {
  const {
    feedbackNumber,
    patient,
    patientUid,
    branchId,
    appointment,
    invoice,
    aspectRatings,
    comments,
    config,
    existingFeedback,
    idempotencyKey,
  } = params;

  if (!patientUid || !patient.id) {
    throw new Error('Authentication Required: Only authenticated patients may submit service feedback.');
  }
  if (patient.status === 'Archived') {
    throw new Error('Archived patient profiles cannot submit new service feedback.');
  }
  if (appointment && appointment.patientId !== patient.id) {
    throw new Error('Ownership Violation: Selected appointment does not belong to this patient.');
  }
  if (invoice && invoice.patientId && invoice.patientId !== patient.id) {
    throw new Error('Ownership Violation: Selected invoice does not belong to this patient.');
  }

  const nowIso = params.nowIso || new Date().toISOString();

  if (idempotencyKey) {
    const hit = existingFeedback.find((f) => f.idempotencyKey === idempotencyKey);
    if (hit) {
      return { record: hit, wasIdempotentHit: true, isCorrectionResubmission: false };
    }
  }

  // Throttle submissions per authenticated patient
  const patientTimestamps = existingFeedback
    .filter((f) => f.patientUid === patientUid || f.patientId === patient.id)
    .map((f) => f.createdAt);
  checkSubmissionThrottle({
    existingTimestamps: patientTimestamps,
    nowIso,
    windowMinutes: config.throttleWindowMinutes,
    maxSubmissions: config.maxSubmissionsPerWindow,
  });

  // Validate ratings against configured scale
  const cleanedAspects: Partial<Record<FeedbackExperienceAspect, number>> = {};
  for (const [k, rawVal] of Object.entries(aspectRatings) as Array<[FeedbackExperienceAspect, number | undefined]>) {
    if (rawVal === undefined || rawVal === null) continue;
    const val = Number(rawVal);
    if (!Number.isInteger(val) || val < config.ratingScaleMin || val > config.ratingScaleMax) {
      throw new Error(
        `Rating for ${FEEDBACK_ASPECT_LABELS[k] || k} must be an integer between ${config.ratingScaleMin} and ${config.ratingScaleMax}.`
      );
    }
    cleanedAspects[k] = val;
  }

  const derivedOverall =
    params.overallRating !== undefined
      ? Number(params.overallRating)
      : cleanedAspects.overall_experience ??
        (Object.values(cleanedAspects).length > 0
          ? Math.round(
              Object.values(cleanedAspects).reduce((sum, v) => sum + (v || 0), 0) /
                Object.values(cleanedAspects).length
            )
          : NaN);

  if (
    isNaN(derivedOverall) ||
    derivedOverall < config.ratingScaleMin ||
    derivedOverall > config.ratingScaleMax
  ) {
    throw new Error(
      `Overall rating is required between ${config.ratingScaleMin} and ${config.ratingScaleMax}.`
    );
  }
  cleanedAspects.overall_experience = cleanedAspects.overall_experience ?? Math.round(derivedOverall);

  const cleanComment = (comments || '').trim();
  if (cleanComment.length > 0 && !config.allowOptionalComments) {
    throw new Error('Optional written comments are currently disabled by clinic configuration.');
  }
  if (cleanComment.length > config.maxCommentLength) {
    throw new Error(
      `Feedback comments cannot exceed ${config.maxCommentLength} characters.`
    );
  }

  // Duplicate check per appointment unless admin explicitly enabled correction workflow
  let existingEditableCorrection: PatientFeedbackRecord | undefined;
  if (appointment?.id) {
    const duplicate = existingFeedback.find(
      (f) => f.patientId === patient.id && f.appointmentId === appointment.id && f.status !== 'Archived'
    );
    if (duplicate) {
      if (!duplicate.correctionEnabled) {
        throw new Error(
          `Duplicate Feedback Blocked: Feedback (${duplicate.feedbackNumber}) has already been submitted for this appointment. Contact clinic administration if a correction is needed.`
        );
      }
      existingEditableCorrection = duplicate;
    }
  }

  const resolvedBranch = resolveRecordBranchId(appointment?.branchId || invoice?.branchId || branchId || DEFAULT_BRANCH_ID);
  const submissionDate = nowIso.slice(0, 10);

  if (existingEditableCorrection) {
    const updatedRecord: PatientFeedbackRecord = {
      ...existingEditableCorrection,
      ratingScaleMax: config.ratingScaleMax,
      overallRating: Math.round(derivedOverall),
      aspectRatings: cleanedAspects,
      ...(cleanComment ? { comments: cleanComment } : { comments: undefined }),
      submissionDate,
      status: 'Submitted',
      correctionEnabled: false,
      updatedAt: nowIso,
    };
    return { record: updatedRecord, wasIdempotentHit: false, isCorrectionResubmission: true };
  }

  const recordId = idempotencyKey
    ? `fb_${idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)}`
    : `fb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const record: PatientFeedbackRecord = {
    id: recordId,
    feedbackNumber,
    patientId: patient.id,
    patientUid,
    patientCode: patient.patientId,
    branchId: resolvedBranch,
    ...(appointment?.id ? { appointmentId: appointment.id } : {}),
    ...(invoice?.id ? { invoiceId: invoice.id } : {}),
    ratingScaleMax: config.ratingScaleMax,
    overallRating: Math.round(derivedOverall),
    aspectRatings: cleanedAspects,
    ...(cleanComment ? { comments: cleanComment } : {}),
    submissionDate,
    status: 'Submitted',
    ...(idempotencyKey ? { idempotencyKey } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return { record, wasIdempotentHit: false, isCorrectionResubmission: false };
}

export function enableFeedbackCorrectionHelper(params: {
  feedback: PatientFeedbackRecord;
  adminActor: ServiceQualityActor;
  reason: string;
  nowIso?: string;
}): PatientFeedbackRecord {
  const { feedback, adminActor, reason } = params;
  if (!canConfigureQualityGovernance(adminActor)) {
    throw new Error('Unauthorized: Only an active Clinic Admin may enable feedback correction.');
  }
  const cleanReason = reason.trim();
  if (cleanReason.length < 5) {
    throw new Error('Correction authorization reason must be at least 5 characters.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...feedback,
    status: 'Correction Enabled',
    correctionEnabled: true,
    correctionEnabledByUid: adminActor.uid,
    correctionEnabledByName: adminActor.name,
    correctionEnabledReason: cleanReason,
    correctionEnabledAt: nowIso,
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// 4. COMPLAINT SUBMISSION, LIFECYCLE TRANSITIONS & PRIVACY ISOLATION
// ---------------------------------------------------------------------------

export const VALID_COMPLAINT_TRANSITIONS: Record<ComplaintStatus, ComplaintStatus[]> = {
  Submitted: ['Under Review', 'Assigned', 'In Progress', 'Waiting for Patient', 'Resolved', 'Closed'],
  'Under Review': ['Assigned', 'In Progress', 'Waiting for Patient', 'Resolved', 'Closed'],
  Assigned: ['Under Review', 'In Progress', 'Waiting for Patient', 'Resolved', 'Closed'],
  'In Progress': ['Assigned', 'Waiting for Patient', 'Resolved', 'Closed'],
  'Waiting for Patient': ['Under Review', 'In Progress', 'Resolved', 'Closed'],
  Resolved: ['Closed', 'Reopened'],
  Closed: ['Reopened'],
  Reopened: ['Under Review', 'Assigned', 'In Progress', 'Waiting for Patient', 'Resolved'],
};

function addHoursIso(baseIso: string, hours: number): string {
  const ms = (Date.parse(baseIso) || Date.now()) + hours * 3600 * 1000;
  return new Date(ms).toISOString();
}

function addDaysIsoStr(baseIso: string, days: number): string {
  const ms = (Date.parse(baseIso) || Date.now()) + days * 24 * 3600 * 1000;
  return new Date(ms).toISOString().slice(0, 10);
}

export function buildPatientComplaintRecord(params: {
  complaintNumber: string;
  patient: Patient;
  patientUid: string;
  branchId: string;
  category: ComplaintCategoryConfig;
  description: string;
  priority?: ComplaintPriority;
  relatedServiceType?: ComplaintRelatedServiceType;
  relatedAppointmentId?: string;
  relatedReferenceId?: string;
  policies?: ComplaintEscalationPolicy[];
  config?: FeedbackConfig;
  existingComplaints: PatientComplaintRecord[];
  idempotencyKey?: string;
  nowIso?: string;
}): { record: PatientComplaintRecord; wasIdempotentHit: boolean } {
  const {
    complaintNumber,
    patient,
    patientUid,
    branchId,
    category,
    description,
    relatedServiceType,
    relatedAppointmentId,
    relatedReferenceId,
    policies = DEFAULT_ESCALATION_POLICIES,
    config = DEFAULT_FEEDBACK_CONFIG,
    existingComplaints,
    idempotencyKey,
  } = params;

  if (!patientUid || !patient.id) {
    throw new Error('Authentication Required: Only authenticated patients may file complaints.');
  }
  if (patient.status === 'Archived') {
    throw new Error('Archived patient profiles cannot file new complaints.');
  }
  if (!category.active) {
    throw new Error(`Complaint category "${category.name}" is inactive.`);
  }

  const cleanDesc = description.trim();
  if (cleanDesc.length < 10 || cleanDesc.length > 1500) {
    throw new Error('Complaint description must be between 10 and 1500 characters.');
  }

  const nowIso = params.nowIso || new Date().toISOString();

  if (idempotencyKey) {
    const hit = existingComplaints.find((c) => c.idempotencyKey === idempotencyKey);
    if (hit) {
      return { record: hit, wasIdempotentHit: true };
    }
  }

  const patientTimestamps = existingComplaints
    .filter((c) => c.patientUid === patientUid || c.patientId === patient.id)
    .map((c) => c.createdAt);
  checkSubmissionThrottle({
    existingTimestamps: patientTimestamps,
    nowIso,
    windowMinutes: config.throttleWindowMinutes,
    maxSubmissions: config.maxSubmissionsPerWindow,
  });

  const resolvedPriority = params.priority || category.defaultPriority || 'Medium';
  const matchedPolicy = policies.find((p) => p.active && p.priority === resolvedPriority);
  const slaDueAt = matchedPolicy
    ? addHoursIso(nowIso, matchedPolicy.slaResolutionHours)
    : addHoursIso(nowIso, 72);
  const retentionUntil = addDaysIsoStr(nowIso, config.retentionPolicyDays);

  const recordId = idempotencyKey
    ? `cmp_${idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)}`
    : `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const initialHistory: ComplaintHistoryEntry = {
    id: `cmph-${Date.now()}`,
    timestamp: nowIso,
    newStatus: 'Submitted',
    actorUid: patientUid,
    actorName: patient.name,
    actorRole: 'Patient',
    action: 'Submitted',
    summary: `Complaint submitted under category "${category.name}" (${resolvedPriority} priority).`,
  };

  const record: PatientComplaintRecord = {
    id: recordId,
    complaintNumber,
    patientId: patient.id,
    patientUid,
    patientCode: patient.patientId,
    branchId: resolveRecordBranchId(branchId || DEFAULT_BRANCH_ID),
    categoryId: category.id,
    categoryName: category.name,
    description: cleanDesc,
    relatedServiceType: relatedServiceType || 'General',
    ...(relatedAppointmentId ? { relatedAppointmentId } : {}),
    ...(relatedReferenceId?.trim() ? { relatedReferenceId: relatedReferenceId.trim() } : {}),
    submissionDate: nowIso.slice(0, 10),
    priority: resolvedPriority,
    status: 'Submitted',
    slaDueAt,
    reopenCount: 0,
    retentionUntil,
    internalNotes: [],
    patientResponses: [],
    statusHistory: [initialHistory],
    ...(idempotencyKey ? { idempotencyKey } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return { record, wasIdempotentHit: false };
}

export function assignComplaintHelper(params: {
  complaint: PatientComplaintRecord;
  staffActor: ServiceQualityActor;
  assignee: StaffMember;
  note?: string;
  nowIso?: string;
}): PatientComplaintRecord {
  const { complaint, staffActor, assignee, note } = params;
  if (!canAssignComplaint(staffActor)) {
    throw new Error('Unauthorized: Staff role lacks permission to assign complaints.');
  }
  if (!canStaffAccessBranch(staffActor, resolveRecordBranchId(complaint.branchId))) {
    throw new Error('Branch Access Denied: Cannot assign complaints from another clinic branch.');
  }
  if (assignee.employmentStatus !== 'Active') {
    throw new Error(`Cannot assign complaint to inactive staff member ${assignee.name}.`);
  }
  const assigneeBranchActor: ServiceQualityActor = {
    uid: assignee.uid || assignee.id,
    name: assignee.name,
    role: assignee.role,
    status: 'active',
    branchId: assignee.branchId,
    branchIds: assignee.branchIds,
  };
  if (
    assignee.role !== 'Admin' &&
    !canStaffAccessBranch(assigneeBranchActor, resolveRecordBranchId(complaint.branchId))
  ) {
    throw new Error(
      `Branch Mismatch: ${assignee.name} does not have branch access for ${complaint.branchId}.`
    );
  }
  if (complaint.status === 'Closed' || complaint.status === 'Resolved') {
    throw new Error(`Cannot reassign a ${complaint.status} complaint without reopening it first.`);
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nextStatus: ComplaintStatus =
    complaint.status === 'Submitted' || complaint.status === 'Under Review' || complaint.status === 'Reopened'
      ? 'Assigned'
      : complaint.status;

  const historyEntry: ComplaintHistoryEntry = {
    id: `cmph-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    timestamp: nowIso,
    previousStatus: complaint.status,
    newStatus: nextStatus,
    actorUid: staffActor.uid,
    actorName: staffActor.name,
    actorRole: staffActor.role,
    action: 'Assigned',
    summary: `Assigned to ${assignee.name} (${assignee.role})${note?.trim() ? ` — ${note.trim()}` : ''}`,
    assignedToUid: assignee.uid || assignee.id,
    assignedToName: assignee.name,
  };

  return {
    ...complaint,
    status: nextStatus,
    assignedToUid: assignee.uid || assignee.id,
    assignedToName: assignee.name,
    assignedToRole: assignee.role,
    assignedAt: nowIso,
    statusHistory: [...complaint.statusHistory, historyEntry],
    updatedAt: nowIso,
  };
}

export function addComplaintInternalNoteHelper(params: {
  complaint: PatientComplaintRecord;
  staffActor: ServiceQualityActor;
  note: string;
  nowIso?: string;
}): PatientComplaintRecord {
  const { complaint, staffActor, note } = params;
  if (!canManageComplaints(staffActor)) {
    throw new Error('Unauthorized: Staff lacks permission to add internal complaint notes.');
  }
  if (!canStaffAccessBranch(staffActor, resolveRecordBranchId(complaint.branchId))) {
    throw new Error('Branch Access Denied: Cannot annotate complaints from another branch.');
  }
  const cleanNote = note.trim();
  if (cleanNote.length < 3 || cleanNote.length > 1000) {
    throw new Error('Internal note must be between 3 and 1000 characters.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const newNote: ComplaintInternalNote = {
    id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    createdAt: nowIso,
    authorUid: staffActor.uid,
    authorName: staffActor.name,
    authorRole: staffActor.role,
    note: cleanNote,
  };

  return {
    ...complaint,
    internalNotes: [...complaint.internalNotes, newNote],
    updatedAt: nowIso,
  };
}

export function transitionComplaintStatusHelper(params: {
  complaint: PatientComplaintRecord;
  staffActor: ServiceQualityActor;
  nextStatus: Exclude<ComplaintStatus, 'Submitted' | 'Reopened'>;
  patientVisibleMessage?: string;
  resolutionSummary?: string;
  nowIso?: string;
}): PatientComplaintRecord {
  const { complaint, staffActor, nextStatus, patientVisibleMessage, resolutionSummary } = params;
  if (!canManageComplaints(staffActor)) {
    throw new Error('Unauthorized: Staff role cannot update complaint workflow status.');
  }
  if (!canStaffAccessBranch(staffActor, resolveRecordBranchId(complaint.branchId))) {
    throw new Error('Branch Access Denied: Cannot update complaints from another branch.');
  }

  const allowedNext = VALID_COMPLAINT_TRANSITIONS[complaint.status] || [];
  if (nextStatus !== complaint.status && !allowedNext.includes(nextStatus)) {
    throw new Error(
      `Invalid Status Transition: Cannot move complaint from "${complaint.status}" to "${nextStatus}".`
    );
  }

  const cleanVisible = (patientVisibleMessage || '').trim();
  if (nextStatus === 'Waiting for Patient' && cleanVisible.length < 5) {
    throw new Error('A clear patient-visible question (>= 5 chars) is required when requesting clarification.');
  }

  const cleanResolution = (resolutionSummary || '').trim();
  if (nextStatus === 'Resolved' && cleanResolution.length < 5) {
    throw new Error('A documented resolution summary (>= 5 chars) is required to resolve a complaint.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const updatedResponses = [...complaint.patientResponses];

  if (cleanVisible.length > 0) {
    const responseKind: ComplaintPatientVisibleResponse['kind'] =
      nextStatus === 'Waiting for Patient'
        ? 'clarification_request'
        : nextStatus === 'Resolved'
        ? 'resolution'
        : 'response';
    updatedResponses.push({
      id: `resp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      createdAt: nowIso,
      authorType: 'Staff',
      authorDisplayName: staffActor.role === 'Admin' ? 'Clinic Quality Team' : `${staffActor.role} Desk`,
      message: cleanVisible,
      kind: responseKind,
    });
  } else if (nextStatus === 'Resolved' && cleanResolution) {
    updatedResponses.push({
      id: `resp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      createdAt: nowIso,
      authorType: 'Staff',
      authorDisplayName: 'Clinic Quality Team',
      message: cleanResolution,
      kind: 'resolution',
    });
  }

  const historyEntry: ComplaintHistoryEntry = {
    id: `cmph-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    timestamp: nowIso,
    previousStatus: complaint.status,
    newStatus: nextStatus,
    actorUid: staffActor.uid,
    actorName: staffActor.name,
    actorRole: staffActor.role,
    action: nextStatus === 'Waiting for Patient' ? 'Clarification Requested' : nextStatus,
    summary:
      nextStatus === 'Resolved'
        ? `Resolved: ${cleanResolution}`
        : nextStatus === 'Waiting for Patient'
        ? `Clarification requested from patient.`
        : `Status updated from ${complaint.status} to ${nextStatus}.`,
  };

  return {
    ...complaint,
    status: nextStatus,
    ...(nextStatus === 'Resolved'
      ? {
          resolutionSummary: cleanResolution,
          resolvedAt: nowIso,
          resolvedByUid: staffActor.uid,
          resolvedByName: staffActor.name,
        }
      : {}),
    ...(nextStatus === 'Closed' ? { closedAt: nowIso } : {}),
    patientResponses: updatedResponses,
    statusHistory: [...complaint.statusHistory, historyEntry],
    updatedAt: nowIso,
  };
}

export function submitPatientClarificationHelper(params: {
  complaint: PatientComplaintRecord;
  patientUid: string;
  patientDocId: string;
  patientName: string;
  message: string;
  nowIso?: string;
}): PatientComplaintRecord {
  const { complaint, patientUid, patientDocId, patientName, message } = params;
  if (complaint.patientUid !== patientUid && complaint.patientId !== patientDocId) {
    throw new Error('Ownership Violation: Cannot respond to another patient’s complaint.');
  }
  if (complaint.status === 'Closed' || complaint.status === 'Resolved') {
    throw new Error(
      `Cannot submit clarification on a ${complaint.status} complaint. Request reopening with a reason if unresolved.`
    );
  }
  const cleanMsg = message.trim();
  if (cleanMsg.length < 3 || cleanMsg.length > 1000) {
    throw new Error('Clarification reply must be between 3 and 1000 characters.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nextStatus: ComplaintStatus =
    complaint.status === 'Waiting for Patient' ? 'Under Review' : complaint.status;

  const updatedResponses: ComplaintPatientVisibleResponse[] = [
    ...complaint.patientResponses,
    {
      id: `resp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      createdAt: nowIso,
      authorType: 'Patient',
      authorDisplayName: patientName || 'Patient',
      message: cleanMsg,
      kind: 'clarification_reply',
    },
  ];

  const historyEntry: ComplaintHistoryEntry = {
    id: `cmph-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    timestamp: nowIso,
    previousStatus: complaint.status,
    newStatus: nextStatus,
    actorUid: patientUid,
    actorName: patientName || 'Patient',
    actorRole: 'Patient',
    action: 'Patient Clarification Provided',
    summary: 'Patient supplied requested clarification details.',
  };

  return {
    ...complaint,
    status: nextStatus,
    patientResponses: updatedResponses,
    statusHistory: [...complaint.statusHistory, historyEntry],
    updatedAt: nowIso,
  };
}

export function escalateComplaintHelper(params: {
  complaint: PatientComplaintRecord;
  staffActor: ServiceQualityActor;
  reason: string;
  targetPriority?: ComplaintPriority;
  nowIso?: string;
}): PatientComplaintRecord {
  const { complaint, staffActor, reason } = params;
  if (!canManageComplaints(staffActor)) {
    throw new Error('Unauthorized: Staff role cannot escalate complaints.');
  }
  if (!canStaffAccessBranch(staffActor, resolveRecordBranchId(complaint.branchId))) {
    throw new Error('Branch Access Denied: Cannot escalate complaints from another branch.');
  }
  if (complaint.status === 'Closed') {
    throw new Error('Cannot escalate a Closed complaint; reopen with reason first.');
  }
  const cleanReason = reason.trim();
  if (cleanReason.length < 5) {
    throw new Error('Escalation reason must be at least 5 characters.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const elevatedPriority: ComplaintPriority =
    params.targetPriority ||
    (complaint.priority === 'Low' || complaint.priority === 'Medium' ? 'High' : 'Urgent');

  const historyEntry: ComplaintHistoryEntry = {
    id: `cmph-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    timestamp: nowIso,
    previousStatus: complaint.status,
    newStatus: complaint.status,
    actorUid: staffActor.uid,
    actorName: staffActor.name,
    actorRole: staffActor.role,
    action: 'Escalated',
    summary: `Escalated to ${elevatedPriority} priority: ${cleanReason}`,
    escalated: true,
  };

  return {
    ...complaint,
    priority: elevatedPriority,
    escalated: true,
    escalatedAt: nowIso,
    escalatedReason: cleanReason,
    escalatedByUid: staffActor.uid,
    statusHistory: [...complaint.statusHistory, historyEntry],
    updatedAt: nowIso,
  };
}

export function reopenComplaintHelper(params: {
  complaint: PatientComplaintRecord;
  actorType: 'Staff' | 'Patient';
  actorUid: string;
  actorName: string;
  actorRole: StaffRole | 'Patient';
  staffActor?: ServiceQualityActor | null;
  patientDocId?: string;
  reason: string;
  nowIso?: string;
}): PatientComplaintRecord {
  const { complaint, actorType, actorUid, actorName, actorRole, staffActor, patientDocId, reason } =
    params;

  if (actorType === 'Patient') {
    if (complaint.patientUid !== actorUid && complaint.patientId !== patientDocId) {
      throw new Error('Ownership Violation: Cannot reopen another patient’s complaint.');
    }
  } else {
    if (!canManageComplaints(staffActor)) {
      throw new Error('Unauthorized: Staff role lacks permission to reopen complaints.');
    }
    if (!canStaffAccessBranch(staffActor, resolveRecordBranchId(complaint.branchId))) {
      throw new Error('Branch Access Denied: Cannot reopen complaints from another branch.');
    }
  }

  if (complaint.status !== 'Resolved' && complaint.status !== 'Closed') {
    throw new Error(`Only Resolved or Closed complaints can be reopened (current: ${complaint.status}).`);
  }
  const cleanReason = reason.trim();
  if (cleanReason.length < 5) {
    throw new Error('A documented reason (>= 5 characters) is required to reopen a complaint.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const updatedResponses: ComplaintPatientVisibleResponse[] = [
    ...complaint.patientResponses,
    {
      id: `resp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      createdAt: nowIso,
      authorType: actorType,
      authorDisplayName: actorType === 'Patient' ? actorName : 'Clinic Quality Team',
      message: `Reopen requested: ${cleanReason}`,
      kind: 'reopen_reason',
    },
  ];

  const historyEntry: ComplaintHistoryEntry = {
    id: `cmph-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    timestamp: nowIso,
    previousStatus: complaint.status,
    newStatus: 'Reopened',
    actorUid,
    actorName,
    actorRole,
    action: 'Reopened',
    summary: `Reopened (${actorType}): ${cleanReason}`,
  };

  return {
    ...complaint,
    status: 'Reopened',
    reopenCount: (complaint.reopenCount || 0) + 1,
    patientResponses: updatedResponses,
    statusHistory: [...complaint.statusHistory, historyEntry],
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// 5. PORTAL ISOLATION & INTERNAL-NOTE REDACTION
// ---------------------------------------------------------------------------

export function filterFeedbackForPatient(
  feedbackList: PatientFeedbackRecord[],
  patientUid?: string,
  linkedPatientDocId?: string
): PatientFeedbackRecord[] {
  if (!patientUid && !linkedPatientDocId) return [];
  return feedbackList
    .filter(
      (f) =>
        (patientUid && f.patientUid === patientUid) ||
        (linkedPatientDocId && f.patientId === linkedPatientDocId)
    )
    .map((f) => ({
      ...f,
      idempotencyKey: undefined,
    }));
}

export function sanitizeComplaintForPatient(
  complaint: PatientComplaintRecord
): PatientComplaintPortalView {
  const {
    internalNotes: _internalNotes,
    assignedToUid: _assignedToUid,
    escalatedByUid: _escalatedByUid,
    resolvedByUid: _resolvedByUid,
    idempotencyKey: _idempotencyKey,
    ...safeFields
  } = complaint;
  return {
    ...safeFields,
    // Also remove internal staff actor UIDs from statusHistory shown in portal
    statusHistory: (complaint.statusHistory || []).map((entry) => ({
      ...entry,
      actorUid: entry.actorRole === 'Patient' ? entry.actorUid : 'clinic-staff',
      actorName: entry.actorRole === 'Patient' ? entry.actorName : 'Clinic Quality Team',
      assignedToUid: undefined,
      assignedToName: undefined,
    })),
  };
}

export function filterComplaintsForPatient(
  complaints: PatientComplaintRecord[],
  patientUid?: string,
  linkedPatientDocId?: string
): PatientComplaintPortalView[] {
  if (!patientUid && !linkedPatientDocId) return [];
  return complaints
    .filter(
      (c) =>
        (patientUid && c.patientUid === patientUid) ||
        (linkedPatientDocId && c.patientId === linkedPatientDocId)
    )
    .map(sanitizeComplaintForPatient);
}

export function filterComplaintsForStaff(
  complaints: PatientComplaintRecord[],
  actor: ServiceQualityActor | null | undefined,
  branchFilterId?: string
): PatientComplaintRecord[] {
  if (!isActiveStaff(actor)) return [];
  return complaints.filter((c) => {
    if (!canViewComplaintDetail(actor, c)) return false;
    if (branchFilterId && branchFilterId !== 'all') {
      return resolveRecordBranchId(c.branchId) === resolveRecordBranchId(branchFilterId);
    }
    return true;
  });
}

// ---------------------------------------------------------------------------
// 6. AGGREGATED SERVICE QUALITY DASHBOARD METRICS (ZERO PII / NO STAFF RANKING)
// ---------------------------------------------------------------------------

export interface ServiceQualityBranchSummary {
  branchId: string;
  branchName: string;
  feedbackCount: number;
  averageRating: number | null;
  complaintCount: number;
  openComplaints: number;
  overdueComplaints: number;
  averageResolutionHours: number | null;
}

export interface ServiceQualityMetricsSummary {
  feedbackVolume: number;
  ratedCount: number;
  averageRating: number | null;
  ratingScaleMax: number;
  aspectAverages: Record<FeedbackExperienceAspect, number | null>;
  complaintVolume: number;
  openComplaints: number;
  overdueComplaints: number;
  escalatedComplaints: number;
  resolvedOrClosedCount: number;
  averageResolutionHours: number | null;
  categoryDistribution: Array<{ categoryId: string; categoryName: string; count: number }>;
  branchBreakdown: ServiceQualityBranchSummary[];
}

export function computeServiceQualityMetrics(params: {
  feedbackList: PatientFeedbackRecord[];
  complaints: PatientComplaintRecord[];
  branches: ClinicBranch[];
  actor: ServiceQualityActor | null | undefined;
  branchFilterId?: string;
  nowIso?: string;
  ratingScaleMax?: number;
}): ServiceQualityMetricsSummary {
  const {
    feedbackList,
    complaints,
    branches,
    actor,
    branchFilterId = 'all',
    nowIso = new Date().toISOString(),
    ratingScaleMax = 5,
  } = params;

  const branchAccessible = (branchId: string): boolean => {
    const resolved = resolveRecordBranchId(branchId);
    if (!canStaffAccessBranch(actor, resolved)) return false;
    if (branchFilterId !== 'all' && resolveRecordBranchId(branchFilterId) !== resolved) {
      return false;
    }
    return true;
  };

  const scopedFeedback = feedbackList.filter(
    (f) => f.status !== 'Archived' && branchAccessible(f.branchId)
  );
  const scopedComplaints = complaints.filter((c) => branchAccessible(c.branchId));

  const ratedFeedback = scopedFeedback.filter((f) => Number.isFinite(f.overallRating));
  const averageRating =
    ratedFeedback.length > 0
      ? Number(
          (
            ratedFeedback.reduce((sum, f) => sum + f.overallRating, 0) / ratedFeedback.length
          ).toFixed(2)
        )
      : null;

  const aspects: FeedbackExperienceAspect[] = [
    'appointment_experience',
    'waiting_time',
    'reception_service',
    'pharmacy_service',
    'overall_experience',
  ];
  const aspectAverages = {} as Record<FeedbackExperienceAspect, number | null>;
  for (const aspect of aspects) {
    const values = scopedFeedback
      .map((f) => f.aspectRatings?.[aspect])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    aspectAverages[aspect] =
      values.length > 0
        ? Number((values.reduce((s, v) => s + v, 0) / values.length).toFixed(2))
        : null;
  }

  const nowMs = Date.parse(nowIso) || Date.now();
  const isOpen = (s: ComplaintStatus) => s !== 'Resolved' && s !== 'Closed';

  const openComplaintsList = scopedComplaints.filter((c) => isOpen(c.status));
  const overdueComplaintsList = openComplaintsList.filter((c) => {
    if (!c.slaDueAt) return false;
    const dueMs = Date.parse(c.slaDueAt);
    return !isNaN(dueMs) && nowMs > dueMs;
  });

  const resolutionHoursList = scopedComplaints
    .filter((c) => c.resolvedAt && c.createdAt)
    .map((c) => {
      const start = Date.parse(c.createdAt);
      const end = Date.parse(c.resolvedAt || '');
      if (isNaN(start) || isNaN(end) || end < start) return null;
      return (end - start) / 3600000;
    })
    .filter((h): h is number => h !== null);

  const averageResolutionHours =
    resolutionHoursList.length > 0
      ? Number(
          (
            resolutionHoursList.reduce((sum, h) => sum + h, 0) / resolutionHoursList.length
          ).toFixed(1)
        )
      : null;

  // Category distribution
  const catMap = new Map<string, { categoryId: string; categoryName: string; count: number }>();
  for (const c of scopedComplaints) {
    const prev = catMap.get(c.categoryId);
    if (prev) {
      prev.count += 1;
    } else {
      catMap.set(c.categoryId, {
        categoryId: c.categoryId,
        categoryName: c.categoryName,
        count: 1,
      });
    }
  }

  // Branch breakdown (aggregate only, zero PII, zero staff ranking)
  const allowedBranches = branches.filter((b) => branchAccessible(b.id));
  const branchBreakdown: ServiceQualityBranchSummary[] = allowedBranches.map((b) => {
    const bFeedback = scopedFeedback.filter(
      (f) => resolveRecordBranchId(f.branchId) === resolveRecordBranchId(b.id)
    );
    const bComplaints = scopedComplaints.filter(
      (c) => resolveRecordBranchId(c.branchId) === resolveRecordBranchId(b.id)
    );
    const bOpen = bComplaints.filter((c) => isOpen(c.status));
    const bOverdue = bOpen.filter((c) => {
      if (!c.slaDueAt) return false;
      const dueMs = Date.parse(c.slaDueAt);
      return !isNaN(dueMs) && nowMs > dueMs;
    });
    const bResHours = bComplaints
      .filter((c) => c.resolvedAt && c.createdAt)
      .map((c) => {
        const s = Date.parse(c.createdAt);
        const e = Date.parse(c.resolvedAt || '');
        return !isNaN(s) && !isNaN(e) && e >= s ? (e - s) / 3600000 : null;
      })
      .filter((h): h is number => h !== null);

    return {
      branchId: b.id,
      branchName: b.name,
      feedbackCount: bFeedback.length,
      averageRating:
        bFeedback.length > 0
          ? Number(
              (
                bFeedback.reduce((sum, f) => sum + f.overallRating, 0) / bFeedback.length
              ).toFixed(2)
            )
          : null,
      complaintCount: bComplaints.length,
      openComplaints: bOpen.length,
      overdueComplaints: bOverdue.length,
      averageResolutionHours:
        bResHours.length > 0
          ? Number((bResHours.reduce((sum, h) => sum + h, 0) / bResHours.length).toFixed(1))
          : null,
    };
  });

  return {
    feedbackVolume: scopedFeedback.length,
    ratedCount: ratedFeedback.length,
    averageRating,
    ratingScaleMax,
    aspectAverages,
    complaintVolume: scopedComplaints.length,
    openComplaints: openComplaintsList.length,
    overdueComplaints: overdueComplaintsList.length,
    escalatedComplaints: scopedComplaints.filter((c) => c.escalated).length,
    resolvedOrClosedCount: scopedComplaints.filter(
      (c) => c.status === 'Resolved' || c.status === 'Closed'
    ).length,
    averageResolutionHours,
    categoryDistribution: Array.from(catMap.values()).sort((a, b) => b.count - a.count),
    branchBreakdown,
  };
}
