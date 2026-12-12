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
  CrmEngagementTask,
  FeedbackConfig,
  FeedbackConsentSnapshot,
  FeedbackExperienceAspect,
  FeedbackSubmissionType,
  GrievanceResolutionVersion,
  GrievanceSensitivityLevel,
  GrievanceSubmissionChannel,
  Invoice,
  Patient,
  PatientCommunicationPreferences,
  PatientComplaintPortalView,
  PatientComplaintRecord,
  PatientConsentRecord,
  PatientFeedbackRecord,
  StaffMember,
  StaffRole,
} from '../types/clinic';
import { canStaffAccessBranch, DEFAULT_BRANCH_ID, resolveRecordBranchId } from './branchIsolation';
import { evaluatePatientCommunicationEligibility } from './communicationConsent';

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

export function isComplaintConfidential(complaint: Pick<PatientComplaintRecord, 'confidential' | 'sensitivityLevel'>): boolean {
  return Boolean(
    complaint.confidential ||
      (complaint.sensitivityLevel && complaint.sensitivityLevel !== 'Standard')
  );
}

export function canViewComplaintDetail(
  actor: ServiceQualityActor | null | undefined,
  complaint: PatientComplaintRecord
): boolean {
  if (!isActiveStaff(actor)) return false;
  if (actor.role === 'Admin') return true;
  if (!canStaffAccessBranch(actor, resolveRecordBranchId(complaint.branchId))) return false;

  const confidential = isComplaintConfidential(complaint);
  if (actor.role === 'Accountant') {
    if (confidential) return false;
    return (
      complaint.relatedServiceType === 'Billing' &&
      (!complaint.assignedToUid || complaint.assignedToUid === actor.uid)
    );
  }

  if (confidential) {
    if (complaint.assignedToUid && complaint.assignedToUid === actor.uid) {
      return true;
    }
    if (actor.role === 'Doctor') {
      if (complaint.sensitivityLevel === 'Staff-Related') return false;
      return (
        complaint.sensitivityLevel === 'Clinical' ||
        complaint.sensitivityLevel === 'Privacy' ||
        complaint.relatedServiceType === 'Consultation' ||
        complaint.relatedServiceType === 'Laboratory' ||
        complaint.relatedServiceType === 'Radiology'
      );
    }
    return false;
  }

  if (actor.role === 'Pharmacist') {
    return (
      complaint.relatedServiceType === 'Pharmacy' ||
      complaint.assignedToUid === actor.uid ||
      !complaint.relatedServiceType ||
      complaint.relatedServiceType === 'General'
    );
  }

  if (actor.role === 'Doctor') {
    return complaint.relatedServiceType !== 'Billing' || complaint.assignedToUid === actor.uid;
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
  allowAnonymousFeedback: true,
  maxCommentLength: 1000,
  throttleWindowMinutes: 15,
  maxSubmissionsPerWindow: 5,
  retentionPolicyDays: 1825, // 5 years retention policy
  updatedAt: '2026-01-01T00:00:00.000Z',
};

export const DEFAULT_COMPLAINT_CATEGORIES: ComplaintCategoryConfig[] = [
  {
    id: 'ccat-waiting-time',
    name: 'Appointment and Waiting Time',
    description: 'Concerns regarding OPD waiting times, token delays, or consultation scheduling.',
    defaultPriority: 'Medium',
    active: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'ccat-reception',
    name: 'Reception and Administrative Services',
    description: 'Feedback or complaints related to registration desk, communication, or scheduling.',
    defaultPriority: 'Medium',
    active: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'ccat-pharmacy',
    name: 'Pharmacy Services',
    description: 'Concerns regarding medicine counter wait time, packaging, or dispensing service.',
    defaultPriority: 'High',
    active: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'ccat-billing',
    name: 'Billing and Payments',
    description: 'Questions or disputes on invoice line items, payment receipts, or refund timelines.',
    defaultPriority: 'High',
    active: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'ccat-facility',
    name: 'Accessibility and Facilities',
    description: 'Concerns about waiting area hygiene, seating, wheelchair access, or clinic amenities.',
    defaultPriority: 'Low',
    active: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'ccat-consultation',
    name: 'Consultation Experience',
    description: 'Concerns regarding consultation communication, care clarity, or clinical visit interaction.',
    defaultPriority: 'High',
    active: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'ccat-lab-radiology',
    name: 'Laboratory and Radiology Services',
    description: 'Concerns regarding sample collection wait times, scan scheduling, or report turnaround.',
    defaultPriority: 'High',
    active: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'ccat-privacy',
    name: 'Privacy and Confidentiality',
    description: 'Confidential concerns regarding patient privacy, record handling, or consultation discretion.',
    defaultPriority: 'Urgent',
    active: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'ccat-other',
    name: 'Other Service Concerns',
    description: 'General service concerns or administrative feedback not covered above.',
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

export const ALL_FEEDBACK_ASPECTS: FeedbackExperienceAspect[] = [
  'appointment_experience',
  'waiting_time',
  'reception_service',
  'doctor_consultation_experience',
  'pharmacy_service',
  'laboratory_radiology_experience',
  'overall_experience',
];

export const FEEDBACK_ASPECT_LABELS: Record<FeedbackExperienceAspect, string> = {
  appointment_experience: 'Appointment & Visit Experience',
  waiting_time: 'Waiting Time Experience',
  reception_service: 'Reception & Front-Desk Experience',
  doctor_consultation_experience: 'Doctor Consultation Experience',
  pharmacy_service: 'Pharmacy Service Experience',
  laboratory_radiology_experience: 'Lab & Radiology Service Experience',
  overall_experience: 'Overall Clinic Satisfaction',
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
    allowAnonymousFeedback: input.allowAnonymousFeedback ?? true,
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
  department?: string;
  relatedServiceArea?: string;
  feedbackType?: FeedbackSubmissionType;
  anonymous?: boolean;
  feedbackRequestId?: string;
  linkedComplaintId?: string;
  consentSnapshot?: FeedbackConsentSnapshot;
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
    department,
    relatedServiceArea,
    feedbackType = 'post_visit',
    anonymous = false,
    feedbackRequestId,
    linkedComplaintId,
    consentSnapshot,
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
  if (anonymous && config.allowAnonymousFeedback === false) {
    throw new Error('Anonymous feedback submissions are currently disabled by clinic governance.');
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
              (Object.values(cleanedAspects) as (number | undefined)[]).reduce((sum: number, v) => sum + (v || 0), 0) /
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

  const cleanRequestId = feedbackRequestId?.trim() || undefined;
  const cleanLinkedComplaintId = linkedComplaintId?.trim() || undefined;

  // Prevent duplicate submission for the same feedback request
  if (cleanRequestId) {
    const requestDup = existingFeedback.find(
      (f) => f.feedbackRequestId === cleanRequestId && f.status !== 'Archived'
    );
    if (requestDup && !requestDup.correctionEnabled) {
      throw new Error(
        `Duplicate Feedback Blocked: Feedback (${requestDup.feedbackNumber}) has already been submitted for request ${cleanRequestId}.`
      );
    }
  }

  // Prevent duplicate post-resolution feedback for the same grievance
  if (cleanLinkedComplaintId) {
    const cmpDup = existingFeedback.find(
      (f) =>
        f.linkedComplaintId === cleanLinkedComplaintId &&
        (f.patientId === patient.id || f.patientUid === patientUid) &&
        f.status !== 'Archived'
    );
    if (cmpDup && !cmpDup.correctionEnabled) {
      throw new Error(
        `Duplicate Feedback Blocked: Resolution feedback (${cmpDup.feedbackNumber}) was already submitted for this grievance.`
      );
    }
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
  const resolvedDepartment = department?.trim() || appointment?.department || undefined;
  const submissionDate = nowIso.slice(0, 10);

  if (existingEditableCorrection) {
    const updatedRecord: PatientFeedbackRecord = {
      ...existingEditableCorrection,
      ratingScaleMax: config.ratingScaleMax,
      overallRating: Math.round(derivedOverall),
      aspectRatings: cleanedAspects,
      ...(cleanComment ? { comments: cleanComment } : { comments: undefined }),
      ...(resolvedDepartment ? { department: resolvedDepartment } : {}),
      ...(relatedServiceArea ? { relatedServiceArea } : {}),
      anonymous,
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
    ...(resolvedDepartment ? { department: resolvedDepartment } : {}),
    ...(relatedServiceArea ? { relatedServiceArea } : {}),
    feedbackType,
    anonymous,
    ...(cleanRequestId ? { feedbackRequestId: cleanRequestId } : {}),
    ...(cleanLinkedComplaintId ? { linkedComplaintId: cleanLinkedComplaintId } : {}),
    ...(appointment?.id ? { appointmentId: appointment.id } : {}),
    ...(invoice?.id ? { invoiceId: invoice.id } : {}),
    ratingScaleMax: config.ratingScaleMax,
    overallRating: Math.round(derivedOverall),
    aspectRatings: cleanedAspects,
    ...(cleanComment ? { comments: cleanComment } : {}),
    ...(consentSnapshot ? { consentSnapshot: { ...consentSnapshot, recordedAt: consentSnapshot.recordedAt || nowIso } } : {}),
    submissionDate,
    status: 'Submitted',
    ...(idempotencyKey ? { idempotencyKey } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return { record, wasIdempotentHit: false, isCorrectionResubmission: false };
}

export function redactFeedbackForStaff(feedback: PatientFeedbackRecord): PatientFeedbackRecord {
  if (!feedback.anonymous) return feedback;
  return {
    ...feedback,
    patientId: 'ANONYMOUS',
    patientUid: 'anonymous',
    patientCode: 'Anonymous',
  };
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
  Submitted: [
    'Acknowledged',
    'Under Review',
    'Additional Information Required',
    'Assigned',
    'In Progress',
    'Waiting for Patient',
    'Resolution Proposed',
    'Resolved',
    'Closed',
  ],
  Acknowledged: [
    'Under Review',
    'Additional Information Required',
    'Assigned',
    'In Progress',
    'Waiting for Patient',
    'Resolution Proposed',
    'Resolved',
    'Closed',
  ],
  'Under Review': [
    'Acknowledged',
    'Additional Information Required',
    'Assigned',
    'In Progress',
    'Waiting for Patient',
    'Resolution Proposed',
    'Resolved',
    'Closed',
  ],
  'Additional Information Required': [
    'Under Review',
    'In Progress',
    'Resolution Proposed',
    'Resolved',
    'Closed',
  ],
  Assigned: [
    'Acknowledged',
    'Under Review',
    'Additional Information Required',
    'In Progress',
    'Waiting for Patient',
    'Resolution Proposed',
    'Resolved',
    'Closed',
  ],
  'In Progress': [
    'Assigned',
    'Additional Information Required',
    'Waiting for Patient',
    'Resolution Proposed',
    'Resolved',
    'Closed',
  ],
  'Waiting for Patient': [
    'Under Review',
    'In Progress',
    'Resolution Proposed',
    'Resolved',
    'Closed',
  ],
  'Resolution Proposed': [
    'Under Review',
    'In Progress',
    'Additional Information Required',
    'Waiting for Patient',
    'Resolved',
    'Closed',
  ],
  Resolved: ['Closed', 'Reopened'],
  Closed: ['Reopened'],
  Reopened: [
    'Acknowledged',
    'Under Review',
    'Additional Information Required',
    'Assigned',
    'In Progress',
    'Waiting for Patient',
    'Resolution Proposed',
    'Resolved',
  ],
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
  department?: string;
  category: ComplaintCategoryConfig;
  description: string;
  priority?: ComplaintPriority;
  relatedServiceType?: ComplaintRelatedServiceType;
  relatedAppointmentId?: string;
  relatedReferenceId?: string;
  confidential?: boolean;
  sensitivityLevel?: GrievanceSensitivityLevel;
  submissionChannel?: GrievanceSubmissionChannel;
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
    department,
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
  const acknowledgementDueAt = matchedPolicy
    ? addHoursIso(nowIso, matchedPolicy.slaResponseHours)
    : addHoursIso(nowIso, 24);
  const slaDueAt = matchedPolicy
    ? addHoursIso(nowIso, matchedPolicy.slaResolutionHours)
    : addHoursIso(nowIso, 72);
  const retentionUntil = addDaysIsoStr(nowIso, config.retentionPolicyDays);

  const sensitivityLevel: GrievanceSensitivityLevel =
    params.sensitivityLevel ||
    (category.id === 'ccat-privacy' ? 'Privacy' : 'Standard');
  const confidential = Boolean(params.confidential || sensitivityLevel !== 'Standard');
  const submissionChannel: GrievanceSubmissionChannel = params.submissionChannel || 'Patient Portal';
  const resolvedServiceType: ComplaintRelatedServiceType = relatedServiceType || 'General';
  const resolvedDept = department?.trim() || undefined;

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
    ...(resolvedDept ? { department: resolvedDept } : {}),
    categoryId: category.id,
    categoryName: category.name,
    description: cleanDesc,
    relatedServiceType: resolvedServiceType,
    ...(relatedAppointmentId ? { relatedAppointmentId } : {}),
    ...(relatedReferenceId?.trim() ? { relatedReferenceId: relatedReferenceId.trim() } : {}),
    submissionDate: nowIso.slice(0, 10),
    submissionChannel,
    submittedByRole: 'Patient',
    submittedByUid: patientUid,
    submittedByName: patient.name,
    confidential,
    sensitivityLevel,
    priority: resolvedPriority,
    status: 'Submitted',
    acknowledgementDueAt,
    slaDueAt,
    originalSubmissionSnapshot: {
      description: cleanDesc,
      categoryId: category.id,
      categoryName: category.name,
      relatedServiceType: resolvedServiceType,
      ...(resolvedDept ? { department: resolvedDept } : {}),
      submissionChannel,
      confidential,
      sensitivityLevel,
      capturedAt: nowIso,
    },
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

export function buildStaffLoggedGrievanceRecord(params: {
  complaintNumber: string;
  staffActor: ServiceQualityActor;
  patient: Patient;
  branchId: string;
  department?: string;
  category: ComplaintCategoryConfig;
  description: string;
  priority?: ComplaintPriority;
  relatedServiceType?: ComplaintRelatedServiceType;
  relatedAppointmentId?: string;
  relatedReferenceId?: string;
  submissionChannel: Exclude<GrievanceSubmissionChannel, 'Patient Portal'>;
  confidential?: boolean;
  sensitivityLevel?: GrievanceSensitivityLevel;
  policies?: ComplaintEscalationPolicy[];
  config?: FeedbackConfig;
  existingComplaints: PatientComplaintRecord[];
  idempotencyKey?: string;
  nowIso?: string;
}): { record: PatientComplaintRecord; wasIdempotentHit: boolean } {
  const {
    complaintNumber,
    staffActor,
    patient,
    branchId,
    department,
    category,
    description,
    relatedServiceType,
    relatedAppointmentId,
    relatedReferenceId,
    submissionChannel,
    policies = DEFAULT_ESCALATION_POLICIES,
    config = DEFAULT_FEEDBACK_CONFIG,
    existingComplaints,
    idempotencyKey,
  } = params;

  if (!canManageComplaints(staffActor)) {
    throw new Error('Unauthorized: Staff role lacks permission to log patient grievances.');
  }
  const resolvedBranch = resolveRecordBranchId(branchId || DEFAULT_BRANCH_ID);
  if (!canStaffAccessBranch(staffActor, resolvedBranch)) {
    throw new Error('Branch Access Denied: Cannot log grievances for another clinic branch.');
  }
  if (!patient.id || patient.status === 'Archived') {
    throw new Error('A valid active patient profile is required to log a service grievance.');
  }
  if (!category.active) {
    throw new Error(`Grievance category "${category.name}" is inactive.`);
  }
  const cleanDesc = description.trim();
  if (cleanDesc.length < 10 || cleanDesc.length > 1500) {
    throw new Error('Grievance description must be between 10 and 1500 characters.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  if (idempotencyKey) {
    const hit = existingComplaints.find((c) => c.idempotencyKey === idempotencyKey);
    if (hit) return { record: hit, wasIdempotentHit: true };
  }

  const resolvedPriority = params.priority || category.defaultPriority || 'Medium';
  const matchedPolicy = policies.find((p) => p.active && p.priority === resolvedPriority);
  const acknowledgementDueAt = matchedPolicy
    ? addHoursIso(nowIso, matchedPolicy.slaResponseHours)
    : addHoursIso(nowIso, 24);
  const slaDueAt = matchedPolicy
    ? addHoursIso(nowIso, matchedPolicy.slaResolutionHours)
    : addHoursIso(nowIso, 72);
  const retentionUntil = addDaysIsoStr(nowIso, config.retentionPolicyDays);

  const sensitivityLevel: GrievanceSensitivityLevel =
    params.sensitivityLevel ||
    (category.id === 'ccat-privacy' ? 'Privacy' : 'Standard');
  const confidential = Boolean(params.confidential || sensitivityLevel !== 'Standard');
  const resolvedServiceType: ComplaintRelatedServiceType = relatedServiceType || 'General';
  const resolvedDept = department?.trim() || undefined;
  const patientUid = patient.portalUid || `offline-${patient.id}`;

  const recordId = idempotencyKey
    ? `cmp_${idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)}`
    : `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const initialHistory: ComplaintHistoryEntry = {
    id: `cmph-${Date.now()}`,
    timestamp: nowIso,
    newStatus: 'Submitted',
    actorUid: staffActor.uid,
    actorName: staffActor.name,
    actorRole: staffActor.role,
    action: `Logged via ${submissionChannel}`,
    summary: `Grievance registered via ${submissionChannel} under "${category.name}" (${resolvedPriority} priority).`,
  };

  const record: PatientComplaintRecord = {
    id: recordId,
    complaintNumber,
    patientId: patient.id,
    patientUid,
    patientCode: patient.patientId,
    branchId: resolvedBranch,
    ...(resolvedDept ? { department: resolvedDept } : {}),
    categoryId: category.id,
    categoryName: category.name,
    description: cleanDesc,
    relatedServiceType: resolvedServiceType,
    ...(relatedAppointmentId ? { relatedAppointmentId } : {}),
    ...(relatedReferenceId?.trim() ? { relatedReferenceId: relatedReferenceId.trim() } : {}),
    submissionDate: nowIso.slice(0, 10),
    submissionChannel,
    submittedByRole: staffActor.role,
    submittedByUid: staffActor.uid,
    submittedByName: staffActor.name,
    confidential,
    sensitivityLevel,
    priority: resolvedPriority,
    status: 'Submitted',
    acknowledgementDueAt,
    slaDueAt,
    originalSubmissionSnapshot: {
      description: cleanDesc,
      categoryId: category.id,
      categoryName: category.name,
      relatedServiceType: resolvedServiceType,
      ...(resolvedDept ? { department: resolvedDept } : {}),
      submissionChannel,
      confidential,
      sensitivityLevel,
      capturedAt: nowIso,
    },
    reopenCount: 0,
    retentionUntil,
    internalNotes: [],
    patientResponses: [
      {
        id: `resp-ack-init-${Date.now()}`,
        createdAt: nowIso,
        authorType: 'Staff',
        authorDisplayName: 'Clinic Quality Team',
        message: `Your service grievance (${complaintNumber}) was registered via ${submissionChannel} for review.`,
        kind: 'response',
      },
    ],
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
    complaint.status === 'Submitted' ||
    complaint.status === 'Acknowledged' ||
    complaint.status === 'Under Review' ||
    complaint.status === 'Reopened'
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
  if (!canManageComplaints(staffActor) || !canViewComplaintDetail(staffActor, complaint)) {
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
  if (!canManageComplaints(staffActor) || !canViewComplaintDetail(staffActor, complaint)) {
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
  if (
    (nextStatus === 'Waiting for Patient' || nextStatus === 'Additional Information Required') &&
    cleanVisible.length < 5
  ) {
    throw new Error('A clear patient-visible question (>= 5 chars) is required when requesting clarification.');
  }

  const cleanResolution = (resolutionSummary || '').trim();
  if (nextStatus === 'Resolved' && cleanResolution.length < 5) {
    throw new Error('A documented resolution summary (>= 5 chars) is required to resolve a complaint.');
  }
  if (nextStatus === 'Resolution Proposed' && cleanResolution.length < 5 && cleanVisible.length < 5) {
    throw new Error('A proposed resolution summary (>= 5 chars) is required.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const updatedResponses = [...complaint.patientResponses];

  if (cleanVisible.length > 0) {
    const responseKind: ComplaintPatientVisibleResponse['kind'] =
      nextStatus === 'Waiting for Patient' || nextStatus === 'Additional Information Required'
        ? 'clarification_request'
        : nextStatus === 'Resolved' || nextStatus === 'Resolution Proposed'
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
    action:
      nextStatus === 'Waiting for Patient' || nextStatus === 'Additional Information Required'
        ? 'Clarification Requested'
        : nextStatus,
    summary:
      nextStatus === 'Resolved'
        ? `Resolved: ${cleanResolution}`
        : nextStatus === 'Resolution Proposed'
        ? `Resolution Proposed: ${cleanResolution || cleanVisible}`
        : nextStatus === 'Waiting for Patient' || nextStatus === 'Additional Information Required'
        ? `Clarification requested from patient.`
        : `Status updated from ${complaint.status} to ${nextStatus}.`,
  };

  const versionBase = complaint.currentResolutionVersion || (complaint.resolutionVersions?.length || 0);
  const nextResolutionVersions =
    nextStatus === 'Resolved' || nextStatus === 'Resolution Proposed'
      ? [
          ...(complaint.resolutionVersions || []),
          {
            version: versionBase + 1,
            status: nextStatus === 'Resolved' ? ('Finalized' as const) : ('Proposed' as const),
            summary: cleanResolution || cleanVisible,
            ...(complaint.correctiveActionNotes
              ? { correctiveActionsSummary: complaint.correctiveActionNotes }
              : {}),
            authoredByUid: staffActor.uid,
            authoredByName: staffActor.name,
            authoredByRole: staffActor.role,
            createdAt: nowIso,
          },
        ]
      : complaint.resolutionVersions;

  return {
    ...complaint,
    status: nextStatus,
    ...(nextStatus === 'Acknowledged' && !complaint.acknowledgedAt
      ? {
          acknowledgedAt: nowIso,
          acknowledgedByUid: staffActor.uid,
          acknowledgedByName: staffActor.name,
        }
      : {}),
    ...(nextStatus === 'Resolution Proposed'
      ? {
          proposedResolutionSummary: cleanResolution || cleanVisible,
          proposedAt: nowIso,
          proposedByUid: staffActor.uid,
          proposedByName: staffActor.name,
          currentResolutionVersion: versionBase + 1,
          resolutionVersions: nextResolutionVersions,
        }
      : {}),
    ...(nextStatus === 'Resolved'
      ? {
          resolutionSummary: cleanResolution,
          resolvedAt: nowIso,
          resolvedByUid: staffActor.uid,
          resolvedByName: staffActor.name,
          currentResolutionVersion: versionBase + 1,
          resolutionVersions: nextResolutionVersions,
        }
      : {}),
    ...(nextStatus === 'Closed' ? { closedAt: nowIso } : {}),
    patientResponses: updatedResponses,
    statusHistory: [...complaint.statusHistory, historyEntry],
    updatedAt: nowIso,
  };
}

export function acknowledgeGrievanceHelper(params: {
  complaint: PatientComplaintRecord;
  staffActor: ServiceQualityActor;
  patientVisibleMessage?: string;
  nowIso?: string;
}): PatientComplaintRecord {
  const { complaint, staffActor, patientVisibleMessage } = params;
  if (!canManageComplaints(staffActor) || !canViewComplaintDetail(staffActor, complaint)) {
    throw new Error('Unauthorized: Staff role cannot acknowledge this grievance.');
  }
  if (!canStaffAccessBranch(staffActor, resolveRecordBranchId(complaint.branchId))) {
    throw new Error('Branch Access Denied: Cannot acknowledge grievances from another branch.');
  }
  if (complaint.status === 'Closed' || complaint.status === 'Resolved') {
    throw new Error(`Grievance ${complaint.complaintNumber} is already ${complaint.status}.`);
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const ackMsg =
    patientVisibleMessage?.trim() ||
    `Your service grievance ${complaint.complaintNumber} has been formally acknowledged and is being reviewed.`;
  const nextStatus: ComplaintStatus =
    complaint.status === 'Submitted' || complaint.status === 'Reopened'
      ? 'Acknowledged'
      : complaint.status;

  const historyEntry: ComplaintHistoryEntry = {
    id: `cmph-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    timestamp: nowIso,
    previousStatus: complaint.status,
    newStatus: nextStatus,
    actorUid: staffActor.uid,
    actorName: staffActor.name,
    actorRole: staffActor.role,
    action: 'Acknowledged',
    summary: `Grievance formally acknowledged by ${staffActor.name} (${staffActor.role}).`,
  };

  return {
    ...complaint,
    status: nextStatus,
    acknowledgedAt: complaint.acknowledgedAt || nowIso,
    acknowledgedByUid: complaint.acknowledgedByUid || staffActor.uid,
    acknowledgedByName: complaint.acknowledgedByName || staffActor.name,
    patientResponses: [
      ...complaint.patientResponses,
      {
        id: `resp-ack-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        createdAt: nowIso,
        authorType: 'Staff',
        authorDisplayName: 'Clinic Quality Team',
        message: ackMsg,
        kind: 'response',
      },
    ],
    statusHistory: [...complaint.statusHistory, historyEntry],
    updatedAt: nowIso,
  };
}

export function proposeOrAmendGrievanceResolutionHelper(params: {
  complaint: PatientComplaintRecord;
  staffActor: ServiceQualityActor;
  mode: 'Proposed' | 'Finalized' | 'Amended';
  summary: string;
  correctiveActionsSummary?: string;
  nowIso?: string;
}): PatientComplaintRecord {
  const { complaint, staffActor, mode, summary, correctiveActionsSummary } = params;
  if (!canManageComplaints(staffActor) || !canViewComplaintDetail(staffActor, complaint)) {
    throw new Error('Unauthorized: Staff role cannot record grievance resolution updates.');
  }
  if (!canStaffAccessBranch(staffActor, resolveRecordBranchId(complaint.branchId))) {
    throw new Error('Branch Access Denied: Cannot update grievances from another branch.');
  }
  const cleanSummary = summary.trim();
  if (cleanSummary.length < 5 || cleanSummary.length > 2000) {
    throw new Error('Resolution summary must be between 5 and 2000 characters.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const prevVersions = complaint.resolutionVersions || [];
  const nextVersionNumber = (complaint.currentResolutionVersion || prevVersions.length) + 1;
  const cleanCapa = correctiveActionsSummary?.trim() || complaint.correctiveActionNotes;

  const newVersion: GrievanceResolutionVersion = {
    version: nextVersionNumber,
    status: mode,
    summary: cleanSummary,
    ...(cleanCapa ? { correctiveActionsSummary: cleanCapa } : {}),
    authoredByUid: staffActor.uid,
    authoredByName: staffActor.name,
    authoredByRole: staffActor.role,
    createdAt: nowIso,
  };

  let nextStatus: ComplaintStatus = complaint.status;
  if (mode === 'Proposed') {
    if (complaint.status === 'Closed' || complaint.status === 'Resolved') {
      throw new Error(`Cannot propose a new resolution on a ${complaint.status} grievance without reopening.`);
    }
    nextStatus = 'Resolution Proposed';
  } else if (mode === 'Finalized') {
    if (complaint.status === 'Closed') {
      throw new Error('Cannot finalize a Closed grievance; reopen first.');
    }
    nextStatus = 'Resolved';
  } else if (mode === 'Amended') {
    // Amending preserves history and keeps Resolved/Resolution Proposed status
    if (complaint.status === 'Closed') {
      throw new Error('Reopen a Closed grievance before issuing an amended resolution.');
    }
  }

  const historyEntry: ComplaintHistoryEntry = {
    id: `cmph-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    timestamp: nowIso,
    previousStatus: complaint.status,
    newStatus: nextStatus,
    actorUid: staffActor.uid,
    actorName: staffActor.name,
    actorRole: staffActor.role,
    action: `Resolution ${mode} (v${nextVersionNumber})`,
    summary: `Resolution v${nextVersionNumber} (${mode}): ${cleanSummary.slice(0, 120)}`,
  };

  return {
    ...complaint,
    status: nextStatus,
    ...(mode === 'Proposed'
      ? {
          proposedResolutionSummary: cleanSummary,
          proposedAt: nowIso,
          proposedByUid: staffActor.uid,
          proposedByName: staffActor.name,
        }
      : {}),
    ...(mode === 'Finalized'
      ? {
          resolutionSummary: cleanSummary,
          resolvedAt: nowIso,
          resolvedByUid: staffActor.uid,
          resolvedByName: staffActor.name,
        }
      : {}),
    ...(mode === 'Amended'
      ? complaint.status === 'Resolved'
        ? { resolutionSummary: cleanSummary }
        : { proposedResolutionSummary: cleanSummary }
      : {}),
    ...(cleanCapa ? { correctiveActionNotes: cleanCapa } : {}),
    currentResolutionVersion: nextVersionNumber,
    resolutionVersions: [...prevVersions, newVersion],
    patientResponses: [
      ...complaint.patientResponses,
      {
        id: `resp-res-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        createdAt: nowIso,
        authorType: 'Staff',
        authorDisplayName: 'Clinic Quality Team',
        message: `[Resolution v${nextVersionNumber} — ${mode}] ${cleanSummary}`,
        kind: 'resolution',
      },
    ],
    statusHistory: [...complaint.statusHistory, historyEntry],
    updatedAt: nowIso,
  };
}

export function updateGrievanceCorrectiveActionsHelper(params: {
  complaint: PatientComplaintRecord;
  staffActor: ServiceQualityActor;
  correctiveActionNotes: string;
  linkedCapaRef?: string;
  nowIso?: string;
}): PatientComplaintRecord {
  const { complaint, staffActor, correctiveActionNotes, linkedCapaRef } = params;
  if (!canManageComplaints(staffActor) || !canViewComplaintDetail(staffActor, complaint)) {
    throw new Error('Unauthorized: Staff role cannot update corrective action notes.');
  }
  const cleanNotes = correctiveActionNotes.trim();
  if (cleanNotes.length < 5 || cleanNotes.length > 1500) {
    throw new Error('Corrective action notes must be between 5 and 1500 characters.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const cleanCapa = linkedCapaRef?.trim() || complaint.linkedCapaRef;
  const historyEntry: ComplaintHistoryEntry = {
    id: `cmph-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    timestamp: nowIso,
    previousStatus: complaint.status,
    newStatus: complaint.status,
    actorUid: staffActor.uid,
    actorName: staffActor.name,
    actorRole: staffActor.role,
    action: 'Corrective Action Updated',
    summary: `Corrective actions logged${cleanCapa ? ` (CAPA Ref: ${cleanCapa})` : ''}.`,
  };

  return {
    ...complaint,
    correctiveActionNotes: cleanNotes,
    ...(cleanCapa ? { linkedCapaRef: cleanCapa } : {}),
    statusHistory: [...complaint.statusHistory, historyEntry],
    updatedAt: nowIso,
  };
}

export function buildGrievanceRecoveryCrmTask(params: {
  complaint: PatientComplaintRecord;
  patient: Patient;
  staffActor: ServiceQualityActor;
  assignee: StaffMember;
  dueDate: string;
  preferences?: PatientCommunicationPreferences | null;
  consents?: PatientConsentRecord[];
  taskCode: string;
  nowIso?: string;
}): { task: CrmEngagementTask; updatedComplaint: PatientComplaintRecord } {
  const {
    complaint,
    patient,
    staffActor,
    assignee,
    dueDate,
    preferences,
    consents,
    taskCode,
  } = params;
  if (!canManageComplaints(staffActor) || !canViewComplaintDetail(staffActor, complaint)) {
    throw new Error('Unauthorized: Staff cannot create service recovery tasks for this grievance.');
  }
  if (!canStaffAccessBranch(staffActor, resolveRecordBranchId(complaint.branchId))) {
    throw new Error('Branch Access Denied: Cannot schedule service recovery across branches.');
  }
  if (assignee.employmentStatus !== 'Active') {
    throw new Error(`Assignee ${assignee.name} is inactive.`);
  }
  // Consent-gated service follow-up check (never unsolicited marketing)
  if (preferences || (consents && consents.length > 0)) {
    const eligibility = evaluatePatientCommunicationEligibility({
      patientUid: complaint.patientUid,
      type: 'complaint_resolved',
      preferences,
      consents,
    });
    if (!eligibility.allowed) {
      throw new Error(
        `Consent Required: Patient has opted out or lacks active consent for follow-up outreach (${eligibility.deliveryStatus}).`
      );
    }
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const taskId = `crm-rec-${complaint.id}-${Date.now()}`;
  const task: CrmEngagementTask = {
    id: taskId,
    taskCode,
    patientId: patient.id,
    patientName: patient.name,
    patientCode: patient.patientId,
    branchId: resolveRecordBranchId(complaint.branchId),
    category: 'Feedback Follow-Up',
    priority: complaint.priority,
    dueDate,
    assignedStaffUid: assignee.uid || assignee.id,
    assignedStaffName: assignee.name,
    assignedStaffRole: assignee.role,
    status: 'Pending',
    outcome: 'Pending Contact',
    contactAttempts: [],
    linkedComplaintId: complaint.id,
    isNonMarketingServiceRecovery: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const historyEntry: ComplaintHistoryEntry = {
    id: `cmph-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    timestamp: nowIso,
    previousStatus: complaint.status,
    newStatus: complaint.status,
    actorUid: staffActor.uid,
    actorName: staffActor.name,
    actorRole: staffActor.role,
    action: 'Service Recovery Task Linked',
    summary: `Non-marketing CRM Feedback Follow-Up task ${taskCode} assigned to ${assignee.name}.`,
  };

  const updatedComplaint: PatientComplaintRecord = {
    ...complaint,
    linkedRecoveryTaskId: task.id,
    statusHistory: [...complaint.statusHistory, historyEntry],
    updatedAt: nowIso,
  };

  return { task, updatedComplaint };
}

export function linkPostResolutionSatisfactionHelper(params: {
  complaint: PatientComplaintRecord;
  feedback: PatientFeedbackRecord;
  nowIso?: string;
}): PatientComplaintRecord {
  const { complaint, feedback } = params;
  if (complaint.status !== 'Resolved' && complaint.status !== 'Closed') {
    throw new Error('Post-resolution satisfaction feedback can only be linked to Resolved or Closed grievances.');
  }
  if (complaint.patientId !== feedback.patientId && complaint.patientUid !== feedback.patientUid) {
    throw new Error('Ownership Violation: Feedback does not match grievance patient.');
  }
  if (complaint.postResolutionFeedbackId) {
    throw new Error('Resolution satisfaction rating has already been recorded for this grievance.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...complaint,
    postResolutionFeedbackId: feedback.id,
    postResolutionSatisfactionRating: feedback.overallRating,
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
    complaint.status === 'Waiting for Patient' ||
    complaint.status === 'Additional Information Required'
      ? 'Under Review'
      : complaint.status;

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
    proposedByUid: _proposedByUid,
    acknowledgedByUid: _acknowledgedByUid,
    submittedByUid: _submittedByUid,
    linkedRecoveryTaskId: _linkedRecoveryTaskId,
    linkedCapaRef: _linkedCapaRef,
    correctiveActionNotes: _correctiveActionNotes,
    reminderLastSentAt: _reminderLastSentAt,
    idempotencyKey: _idempotencyKey,
    ...safeFields
  } = complaint;
  const confidential = isComplaintConfidential(complaint);
  return {
    ...safeFields,
    ...(confidential && complaint.assignedToName
      ? { assignedToName: 'Confidential Review Desk' }
      : {}),
    ...(complaint.resolutionVersions
      ? {
          resolutionVersions: complaint.resolutionVersions.map((ver) => ({
            ...ver,
            authoredByUid: 'clinic-staff',
            authoredByName: 'Clinic Quality Team',
            correctiveActionsSummary: undefined,
          })),
        }
      : {}),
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

export function findOverdueGrievances(params: {
  complaints: PatientComplaintRecord[];
  actor: ServiceQualityActor | null | undefined;
  branchFilterId?: string;
  nowIso?: string;
}): PatientComplaintRecord[] {
  const nowMs = Date.parse(params.nowIso || new Date().toISOString()) || Date.now();
  return filterComplaintsForStaff(params.complaints, params.actor, params.branchFilterId).filter(
    (c) => {
      if (c.status === 'Resolved' || c.status === 'Closed') return false;
      const slaDueMs = c.slaDueAt ? Date.parse(c.slaDueAt) : NaN;
      const ackDueMs =
        !c.acknowledgedAt && c.acknowledgementDueAt ? Date.parse(c.acknowledgementDueAt) : NaN;
      return (
        (!isNaN(slaDueMs) && nowMs > slaDueMs) ||
        (!isNaN(ackDueMs) && nowMs > ackDueMs)
      );
    }
  );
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
  reopenedComplaints: number;
  averageResolutionHours: number | null;
  postResolutionSatisfactionAvg: number | null;
}

export interface ResolutionTimeTrendBucket {
  period: string; // YYYY-MM
  resolvedCount: number;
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
  reopenedComplaints: number;
  resolvedOrClosedCount: number;
  averageResolutionHours: number | null;
  postResolutionSatisfactionAvg: number | null;
  acknowledgedRatePercentage: number | null;
  categoryDistribution: Array<{ categoryId: string; categoryName: string; count: number }>;
  resolutionTimeTrends: ResolutionTimeTrendBucket[];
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

  const aspectAverages = {} as Record<FeedbackExperienceAspect, number | null>;
  for (const aspect of ALL_FEEDBACK_ASPECTS) {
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

  const postSatRatings = scopedComplaints
    .map((c) => c.postResolutionSatisfactionRating)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const postResolutionSatisfactionAvg =
    postSatRatings.length > 0
      ? Number(
          (postSatRatings.reduce((sum, v) => sum + v, 0) / postSatRatings.length).toFixed(2)
        )
      : null;

  const acknowledgedCount = scopedComplaints.filter(
    (c) => Boolean(c.acknowledgedAt) || c.status !== 'Submitted'
  ).length;
  const acknowledgedRatePercentage =
    scopedComplaints.length > 0
      ? Number(((acknowledgedCount / scopedComplaints.length) * 100).toFixed(1))
      : null;

  // Resolution time trends grouped by month YYYY-MM
  const trendBuckets = new Map<string, number[]>();
  for (const c of scopedComplaints) {
    if (!c.resolvedAt || !c.createdAt) continue;
    const start = Date.parse(c.createdAt);
    const end = Date.parse(c.resolvedAt);
    if (isNaN(start) || isNaN(end) || end < start) continue;
    const period = c.resolvedAt.slice(0, 7);
    const list = trendBuckets.get(period) || [];
    list.push((end - start) / 3600000);
    trendBuckets.set(period, list);
  }
  const resolutionTimeTrends: ResolutionTimeTrendBucket[] = Array.from(trendBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, hours]) => ({
      period,
      resolvedCount: hours.length,
      averageResolutionHours:
        hours.length > 0
          ? Number((hours.reduce((s, h) => s + h, 0) / hours.length).toFixed(1))
          : null,
    }));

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

    const bPostSat = bComplaints
      .map((c) => c.postResolutionSatisfactionRating)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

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
      reopenedComplaints: bComplaints.filter((c) => (c.reopenCount || 0) > 0).length,
      averageResolutionHours:
        bResHours.length > 0
          ? Number((bResHours.reduce((sum, h) => sum + h, 0) / bResHours.length).toFixed(1))
          : null,
      postResolutionSatisfactionAvg:
        bPostSat.length > 0
          ? Number((bPostSat.reduce((sum, v) => sum + v, 0) / bPostSat.length).toFixed(2))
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
    reopenedComplaints: scopedComplaints.filter((c) => (c.reopenCount || 0) > 0).length,
    resolvedOrClosedCount: scopedComplaints.filter(
      (c) => c.status === 'Resolved' || c.status === 'Closed'
    ).length,
    averageResolutionHours,
    postResolutionSatisfactionAvg,
    acknowledgedRatePercentage,
    categoryDistribution: Array.from(catMap.values()).sort((a, b) => b.count - a.count),
    resolutionTimeTrends,
    branchBreakdown,
  };
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '').replace(/\r?\n/g, ' ');
  if (/[",]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportServiceFeedbackCsv(params: {
  feedbackList: PatientFeedbackRecord[];
  branches: ClinicBranch[];
  actor: ServiceQualityActor | null | undefined;
  branchFilterId?: string;
}): string {
  const { feedbackList, branches, actor, branchFilterId = 'all' } = params;
  if (!canViewQualityDashboard(actor)) {
    throw new Error('Unauthorized: Staff role cannot export service quality metrics.');
  }
  const branchName = (id: string) =>
    branches.find((b) => resolveRecordBranchId(b.id) === resolveRecordBranchId(id))?.name ||
    resolveRecordBranchId(id);

  const scoped = feedbackList.filter((f) => {
    const resolved = resolveRecordBranchId(f.branchId);
    if (!canStaffAccessBranch(actor, resolved)) return false;
    if (branchFilterId !== 'all' && resolveRecordBranchId(branchFilterId) !== resolved) {
      return false;
    }
    return true;
  });

  const headers = [
    'FeedbackNumber',
    'SubmissionDate',
    'Branch',
    'Department',
    'FeedbackType',
    'Anonymous',
    'RatingScaleMax',
    'OverallRating',
    'AppointmentRating',
    'WaitingTimeRating',
    'ReceptionRating',
    'DoctorConsultationRating',
    'PharmacyRating',
    'LabRadiologyRating',
    'Status',
  ];

  const rows = scoped.map((f) => [
    f.feedbackNumber,
    f.submissionDate,
    branchName(f.branchId),
    f.department || '',
    f.feedbackType || 'post_visit',
    f.anonymous ? 'Yes' : 'No',
    f.ratingScaleMax,
    f.overallRating,
    f.aspectRatings.appointment_experience ?? '',
    f.aspectRatings.waiting_time ?? '',
    f.aspectRatings.reception_service ?? '',
    f.aspectRatings.doctor_consultation_experience ?? '',
    f.aspectRatings.pharmacy_service ?? '',
    f.aspectRatings.laboratory_radiology_experience ?? '',
    f.status,
  ]);

  return [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))].join(
    '\n'
  );
}

export function exportGrievanceSummaryCsv(params: {
  complaints: PatientComplaintRecord[];
  branches: ClinicBranch[];
  actor: ServiceQualityActor | null | undefined;
  branchFilterId?: string;
}): string {
  const { complaints, branches, actor, branchFilterId = 'all' } = params;
  if (!canViewQualityDashboard(actor)) {
    throw new Error('Unauthorized: Staff role cannot export grievance summary.');
  }
  const branchName = (id: string) =>
    branches.find((b) => resolveRecordBranchId(b.id) === resolveRecordBranchId(id))?.name ||
    resolveRecordBranchId(id);

  const scoped = filterComplaintsForStaff(complaints, actor, branchFilterId);

  const headers = [
    'GrievanceNumber',
    'SubmissionDate',
    'Branch',
    'Department',
    'Category',
    'ServiceType',
    'SubmissionChannel',
    'Priority',
    'Status',
    'Confidential',
    'Escalated',
    'ReopenCount',
    'AcknowledgedAt',
    'SlaDueAt',
    'ResolvedAt',
    'PostResolutionSatisfactionRating',
  ];

  const rows = scoped.map((c) => [
    c.complaintNumber,
    c.submissionDate,
    branchName(c.branchId),
    c.department || '',
    c.categoryName,
    c.relatedServiceType || 'General',
    c.submissionChannel || 'Patient Portal',
    c.priority,
    c.status,
    isComplaintConfidential(c) ? 'Yes' : 'No',
    c.escalated ? 'Yes' : 'No',
    c.reopenCount || 0,
    c.acknowledgedAt || '',
    c.slaDueAt || '',
    c.resolvedAt || '',
    c.postResolutionSatisfactionRating ?? '',
  ]);

  return [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))].join(
    '\n'
  );
}
