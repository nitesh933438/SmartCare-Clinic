/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AppNotification,
  AppraisalCategoryEvaluation,
  AppraisalCycleRecord,
  AppraisalCycleStatus,
  AppraisalEvaluationCategory,
  AppraisalHistoryEntry,
  AppraisalRecordStatus,
  AppraisalVersionSnapshot,
  DevelopmentGoalMilestone,
  DevelopmentGoalStatus,
  QualitativePerformanceDescriptor,
  RolePermissionsMatrix,
  StaffAppraisalRecord,
  StaffAttendanceRecord,
  StaffCompetencyRecord,
  StaffDevelopmentGoalRecord,
  StaffLeaveRequest,
  StaffMember,
  StaffPerformanceDashboardSummary,
  StaffReadOnlyReferenceSnapshot,
  StaffRecognitionSupportRecord,
  StaffRecognitionSupportType,
  StaffRole,
  StaffTrainingAssignmentRecord,
} from '../types/clinic';
import { canStaffAccessBranch, DEFAULT_BRANCH_ID, resolveRecordBranchId } from './branchIsolation';
import { createStaffPerformanceNotification, shouldSuppressDuplicateNotification } from './notifications';
import { buildReportCsvContent } from './reportExporter';
import { SECRET_PATTERNS } from './securityOperations';

const PERFORMANCE_PII_PATTERNS: RegExp[] = [
  /\bpatient\s+(?:id|name|phone|contact|aadhaar|ssn)\s*[:=]?\s*\w+/i,
  /\bpatient\s*[:#-]\s*\w+/i,
  /\bmrn\s*[:#-]?\s*\d+/i,
  /\baadhaar\b/i,
  /\bpan\s*card\b/i,
  /\bssn\b/i,
  /\bsc-\d{4}-\d{3,}/i,
  /\bchief\s*complaint\s*:/i,
  /\bdiagnosis\s*:\s*[a-z]/i,
  /\bprescription\s*#\s*\d+/i,
  /\bphone\s*[:#-]?\s*\d{7,}/i,
  // Match TitleCase patient full names while permitting operational phrases like "patient queue updates"
  /\b[Pp]atient\s+(?!(?:Safety|Privacy|Care|Communication|Rights|Consent|Education|Satisfaction|Experience|Portal|Dignity|Advocacy|Journey|Feedback|Relations|Records|Management)\b)[A-Z][a-z]{2,}\s+[A-Z][a-z]{2,}\b/,
];

export interface StaffPerformanceActorContext {
  uid: string;
  name: string;
  role: StaffRole | 'Patient';
  status?: string;
  branchId?: string;
  branchIds?: string[];
  department?: string;
}

export const STAFF_PERFORMANCE_DISCLOSURES = {
  factualVsOpinionNotice:
    'Facts vs. Reviewer Observations: Attendance, leave, training completion, and competency records shown here are read-only operational references. Reviewer observations reflect managerial context and qualitative feedback.',
  nonClinicalOutcomeNotice:
    'Clinical & Ethical Boundary: Patient clinical outcomes, diagnoses, and prescribing choices are strictly excluded from staff appraisal scoring. This module never calculates automated medical competence scores or punitive staff rankings.',
  nonDisciplinaryNotice:
    'Supportive Coaching Separation: Recognition notes, coaching plans, and improvement support plans are strictly non-monetary and separate from legal or formal disciplinary HR proceedings.',
  developmentGoalNotice:
    'Professional Development Boundary: Development goals track internal growth objectives and link to existing clinic training courses; they do not issue statutory credentials or regulatory licenses.',
  confidentialNotesNotice:
    'Confidentiality Guard: Confidential reviewer notes are access-restricted to authorized administrators/reviewers and are excluded from employee views and CSV exports.',
} as const;

export const APPRAISAL_EVALUATION_CATEGORIES: AppraisalEvaluationCategory[] = [
  'Professional Conduct & Teamwork',
  'Communication & Patient Service',
  'Punctuality & Attendance Summaries',
  'Assigned Operational Responsibilities',
  'Training & Verified Competency Progress',
  'Documentation & Workflow Compliance',
  'Individual Development Objectives',
];

export const QUALITATIVE_PERFORMANCE_DESCRIPTORS: QualitativePerformanceDescriptor[] = [
  'Exceeds Expectations',
  'Meets Expectations',
  'Developing',
  'Needs Support',
];

const CLINICAL_OUTCOME_RANKING_BLOCK_PATTERNS: RegExp[] = [
  /\bpatient\s+outcome\s+score\b/i,
  /\bmortality\s+rate\b/i,
  /\breadmission\s+penalty\b/i,
  /\bprescrib(?:ing|ed)\s+(?:quota|revenue|target)\b/i,
  /\bclinical\s+rank(?:ing)?\s+#?\d+/i,
  /\bai\s+(?:auto[-\s]?grade|score|rating)\b/i,
];

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function makeCode(prefix: string): string {
  const year = new Date().getUTCFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${year}-${rand}`;
}

export function assertNoPatientPiiOrClinicalDataInPerformanceText(
  text: string | undefined,
  fieldLabel = 'Performance Text'
): string {
  const clean = String(text || '').replace(/[\r\n]+/g, ' ').trim();
  if (!clean) return '';
  if (PERFORMANCE_PII_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Privacy safeguard: "${fieldLabel}" must not contain patient identifiers or clinical PII.`
    );
  }
  if (CLINICAL_OUTCOME_RANKING_BLOCK_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Fairness safeguard: "${fieldLabel}" must not use patient outcomes, prescribing quotas, or automated clinical rankings.`
    );
  }
  if (SECRET_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Security safeguard: "${fieldLabel}" must not contain passwords, API tokens, or secret keys.`
    );
  }
  return clean;
}

export function sanitizePerformanceListInput(
  items: string[] | undefined,
  fieldLabel: string
): string[] {
  if (!items || !Array.isArray(items)) return [];
  return items
    .map((item) => assertNoPatientPiiOrClinicalDataInPerformanceText(item, fieldLabel))
    .filter(Boolean);
}

export function assertStaffPerformanceActor(actor: StaffPerformanceActorContext): void {
  if (!actor || !actor.uid) {
    throw new Error('Authentication required for Staff Performance module.');
  }
  if (actor.role === 'Patient') {
    throw new Error('Access denied: Patient Portal accounts cannot access staff performance records.');
  }
  if (actor.status && actor.status !== 'active') {
    throw new Error('Access denied: Inactive or suspended accounts cannot access staff performance records.');
  }
}

export function canAdministerAppraisalCycles(actor: StaffPerformanceActorContext): boolean {
  if (!actor || actor.role === 'Patient' || (actor.status && actor.status !== 'active')) {
    return false;
  }
  return actor.role === 'Admin';
}

export function canManageOrReviewDepartmentAppraisals(
  actor: StaffPerformanceActorContext,
  branchId: string,
  department?: string,
  rolePermissions?: RolePermissionsMatrix
): boolean {
  if (!actor || actor.role === 'Patient' || (actor.status && actor.status !== 'active')) {
    return false;
  }
  if (actor.role === 'Admin') return true;
  if (rolePermissions) {
    const modPerms = rolePermissions[actor.role]?.staffPerformance;
    if (!modPerms || (!modPerms.edit && !modPerms.approve && !modPerms.manage)) {
      return false;
    }
  }
  const normalizedBranch = resolveRecordBranchId(branchId);
  if (
    !canStaffAccessBranch(
      { role: actor.role as StaffRole, branchId: actor.branchId, branchIds: actor.branchIds },
      normalizedBranch
    )
  ) {
    return false;
  }
  if (actor.role === 'Doctor') {
    if (!department) return true;
    const deptLower = department.toLowerCase();
    return !deptLower.includes('finance') && !deptLower.includes('accounts');
  }
  // Receptionist, Pharmacist, Accountant require explicit .manage permission for peer review
  if (rolePermissions) {
    return Boolean(rolePermissions[actor.role]?.staffPerformance?.manage);
  }
  return false;
}

export function canViewAppraisalRecord(
  actor: StaffPerformanceActorContext,
  appraisal: Pick<StaffAppraisalRecord, 'staffUid' | 'reviewerUid' | 'branchId' | 'department' | 'status'>,
  rolePermissions?: RolePermissionsMatrix
): boolean {
  if (!actor || actor.role === 'Patient' || (actor.status && actor.status !== 'active')) {
    return false;
  }
  if (actor.role === 'Admin') return true;
  if (appraisal.staffUid === actor.uid) {
    return true;
  }
  if (appraisal.reviewerUid === actor.uid) {
    const normalizedBranch = resolveRecordBranchId(appraisal.branchId);
    if (
      !canStaffAccessBranch(
        { role: actor.role as StaffRole, branchId: actor.branchId, branchIds: actor.branchIds },
        normalizedBranch
      )
    ) {
      return false;
    }
    if (rolePermissions) {
      const modPerms = rolePermissions[actor.role]?.staffPerformance;
      return Boolean(modPerms?.view && (modPerms.edit || modPerms.approve || modPerms.manage));
    }
    return actor.role === 'Doctor';
  }
  return false;
}

export function canReadConfidentialReviewerNotes(
  actor: StaffPerformanceActorContext,
  record: { staffUid: string; reviewerUid?: string; authorUid?: string; branchId: string },
  rolePermissions?: RolePermissionsMatrix
): boolean {
  if (!actor || actor.role === 'Patient' || (actor.status && actor.status !== 'active')) {
    return false;
  }
  // Appraised staff member must NEVER read confidential reviewer notes on their own record
  if (actor.uid === record.staffUid) return false;
  if (actor.role === 'Admin') return true;
  const reviewerMatch = record.reviewerUid === actor.uid || record.authorUid === actor.uid;
  if (!reviewerMatch) return false;
  const normalizedBranch = resolveRecordBranchId(record.branchId);
  if (
    !canStaffAccessBranch(
      { role: actor.role as StaffRole, branchId: actor.branchId, branchIds: actor.branchIds },
      normalizedBranch
    )
  ) {
    return false;
  }
  if (rolePermissions) {
    const modPerms = rolePermissions[actor.role]?.staffPerformance;
    return Boolean(modPerms?.edit || modPerms?.approve || modPerms?.manage);
  }
  return actor.role === 'Doctor';
}

export function redactAppraisalForViewer(
  actor: StaffPerformanceActorContext,
  appraisal: StaffAppraisalRecord,
  rolePermissions?: RolePermissionsMatrix
): StaffAppraisalRecord {
  if (canReadConfidentialReviewerNotes(actor, appraisal, rolePermissions)) {
    return appraisal;
  }
  return {
    ...appraisal,
    confidentialReviewerNotes: undefined,
    confidentialNoteUpdatedByUid: undefined,
    confidentialNoteUpdatedAt: undefined,
  };
}

export function redactRecognitionSupportForViewer(
  actor: StaffPerformanceActorContext,
  record: StaffRecognitionSupportRecord,
  rolePermissions?: RolePermissionsMatrix
): StaffRecognitionSupportRecord {
  if (canReadConfidentialReviewerNotes(actor, record, rolePermissions)) {
    return record;
  }
  return {
    ...record,
    confidentialReviewerNotes: undefined,
  };
}

export function buildStaffReadOnlyReferenceSummary(params: {
  staffId: string;
  staffUid?: string;
  attendanceRecords: StaffAttendanceRecord[];
  leaveRequests: StaffLeaveRequest[];
  trainingAssignments: StaffTrainingAssignmentRecord[];
  competencyRecords: StaffCompetencyRecord[];
}): StaffReadOnlyReferenceSnapshot {
  const targetUid = params.staffUid || params.staffId;
  const att = params.attendanceRecords.filter((a) => a.staffId === params.staffId);
  const leaves = params.leaveRequests.filter(
    (l) => l.staffId === params.staffId && l.status === 'Approved'
  );
  const trainings = params.trainingAssignments.filter(
    (t) => t.staffUid === targetUid || t.staffUid === params.staffId
  );
  const comps = params.competencyRecords.filter(
    (c) => c.staffUid === targetUid || c.staffUid === params.staffId
  );

  return {
    capturedAt: new Date().toISOString(),
    attendanceRecordedDays: att.length,
    presentDays: att.filter((a) => a.status === 'Present').length,
    lateDays: att.filter((a) => a.status === 'Late').length,
    halfDays: att.filter((a) => a.status === 'Half Day').length,
    absentDays: att.filter((a) => a.status === 'Absent').length,
    approvedLeaveDays: leaves.reduce((acc, l) => acc + (l.daysCount || 1), 0),
    trainingAssignedCount: trainings.length,
    trainingCompletedCount: trainings.filter((t) => t.status === 'Completed').length,
    trainingOverdueCount: trainings.filter((t) => t.status === 'Overdue').length,
    competencyAssessedCount: comps.length,
    competentCount: comps.filter((c) => c.result === 'Competent').length,
    reassessmentPendingCount: comps.filter(
      (c) => c.result === 'Reassessment Pending' || c.result === 'Further Training Required'
    ).length,
    referenceBoundaryNotice: STAFF_PERFORMANCE_DISCLOSURES.factualVsOpinionNotice,
  };
}

function buildDefaultCategoryEvaluations(
  categories: AppraisalEvaluationCategory[],
  refs: StaffReadOnlyReferenceSnapshot
): AppraisalCategoryEvaluation[] {
  return categories.map((category) => {
    let recordedFactsSummary = 'Operational reference recorded separately from reviewer opinion.';
    if (category === 'Punctuality & Attendance Summaries') {
      recordedFactsSummary = `Recorded attendance logs: ${refs.attendanceRecordedDays} days (${refs.presentDays} Present, ${refs.lateDays} Late, ${refs.absentDays} Absent, ${refs.approvedLeaveDays} Approved Leave days).`;
    } else if (category === 'Training & Verified Competency Progress') {
      recordedFactsSummary = `Training progress: ${refs.trainingCompletedCount}/${refs.trainingAssignedCount} completed (${refs.trainingOverdueCount} overdue); Verified competencies: ${refs.competentCount}/${refs.competencyAssessedCount} Competent.`;
    }
    return {
      category,
      recordedFactsSummary,
      reviewerObservations: '',
      staffSelfNotes: '',
      evidenceRefs: [],
    };
  });
}

// ---------------------------------------------------------------------------
// 1. APPRAISAL CYCLES
// ---------------------------------------------------------------------------

export function createAppraisalCycle(params: {
  title: string;
  periodLabel: string;
  startDate: string;
  dueDate: string;
  endDate: string;
  branchScopeIds?: string[];
  applicableRoles?: StaffRole[];
  evaluationCategories?: AppraisalEvaluationCategory[];
  initialStatus?: 'Draft' | 'Open';
  notes?: string;
  existingCycles: AppraisalCycleRecord[];
  actor: StaffPerformanceActorContext;
}): AppraisalCycleRecord {
  assertStaffPerformanceActor(params.actor);
  if (!canAdministerAppraisalCycles(params.actor)) {
    throw new Error('Only Administrators may create or configure appraisal cycles.');
  }

  const title = assertNoPatientPiiOrClinicalDataInPerformanceText(params.title, 'Cycle Title');
  const periodLabel = assertNoPatientPiiOrClinicalDataInPerformanceText(params.periodLabel, 'Period Label');
  const notes = assertNoPatientPiiOrClinicalDataInPerformanceText(params.notes, 'Cycle Notes');

  if (!title || title.length < 3) {
    throw new Error('Cycle title must be at least 3 characters.');
  }
  if (!periodLabel) {
    throw new Error('Period label is required (e.g., H2 2026).');
  }
  if (params.startDate > params.dueDate || params.dueDate > params.endDate) {
    throw new Error('Cycle dates must follow startDate <= dueDate <= endDate.');
  }

  const branchScopeIds = (params.branchScopeIds || []).filter(Boolean);
  const duplicate = params.existingCycles.find((c) => {
    if (c.status === 'Archived') return false;
    const samePeriodOrTitle =
      c.periodLabel.trim().toLowerCase() === periodLabel.toLowerCase() ||
      c.title.trim().toLowerCase() === title.toLowerCase();
    if (!samePeriodOrTitle) return false;
    if (c.branchScopeIds.length === 0 || branchScopeIds.length === 0) return true;
    return c.branchScopeIds.some((b) => branchScopeIds.includes(b));
  });

  if (duplicate) {
    throw new Error(
      `Duplicate appraisal cycle blocked: "${duplicate.cycleCode}" (${duplicate.periodLabel}) already covers this period and branch scope.`
    );
  }

  const now = new Date().toISOString();
  return {
    id: makeId('cyc'),
    cycleCode: makeCode('CYC'),
    title,
    periodLabel,
    startDate: params.startDate,
    dueDate: params.dueDate,
    endDate: params.endDate,
    branchScopeIds,
    applicableRoles:
      params.applicableRoles && params.applicableRoles.length > 0
        ? params.applicableRoles
        : ['Doctor', 'Pharmacist', 'Receptionist', 'Accountant'],
    evaluationCategories:
      params.evaluationCategories && params.evaluationCategories.length > 0
        ? params.evaluationCategories
        : [...APPRAISAL_EVALUATION_CATEGORIES],
    status: params.initialStatus || 'Open',
    notes: notes || undefined,
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: now,
    updatedAt: now,
  };
}

export function transitionAppraisalCycleStatus(params: {
  cycle: AppraisalCycleRecord;
  nextStatus: AppraisalCycleStatus;
  actor: StaffPerformanceActorContext;
}): AppraisalCycleRecord {
  assertStaffPerformanceActor(params.actor);
  if (!canAdministerAppraisalCycles(params.actor)) {
    throw new Error('Only Administrators may change appraisal cycle status.');
  }
  if (params.cycle.status === 'Archived') {
    throw new Error('Archived appraisal cycles cannot be modified.');
  }
  const now = new Date().toISOString();
  return {
    ...params.cycle,
    status: params.nextStatus,
    closedAt: params.nextStatus === 'Closed' ? now : params.cycle.closedAt,
    closedByUid: params.nextStatus === 'Closed' ? params.actor.uid : params.cycle.closedByUid,
    closedByName: params.nextStatus === 'Closed' ? params.actor.name : params.cycle.closedByName,
    updatedAt: now,
  };
}

// ---------------------------------------------------------------------------
// 2. APPRAISAL ASSIGNMENT, SELF-ASSESSMENT, REVIEW, APPROVAL & CORRECTION
// ---------------------------------------------------------------------------

export function createAndAssignStaffAppraisal(params: {
  cycle: AppraisalCycleRecord;
  staffMember: StaffMember;
  reviewerMember: Pick<StaffMember, 'id' | 'uid' | 'name' | 'role' | 'department' | 'branchId' | 'branchIds'>;
  dueDate?: string;
  initialStatus?: 'Draft' | 'Self-Assessment';
  existingAppraisals: StaffAppraisalRecord[];
  attendanceRecords: StaffAttendanceRecord[];
  leaveRequests: StaffLeaveRequest[];
  trainingAssignments: StaffTrainingAssignmentRecord[];
  competencyRecords: StaffCompetencyRecord[];
  actor: StaffPerformanceActorContext;
  rolePermissions?: RolePermissionsMatrix;
}): StaffAppraisalRecord {
  assertStaffPerformanceActor(params.actor);
  if (params.cycle.status === 'Closed' || params.cycle.status === 'Archived') {
    throw new Error(`Cannot assign appraisals to a ${params.cycle.status.toLowerCase()} cycle.`);
  }

  const branchId = resolveRecordBranchId(params.staffMember.branchId || DEFAULT_BRANCH_ID);
  if (
    !canManageOrReviewDepartmentAppraisals(
      params.actor,
      branchId,
      params.staffMember.department,
      params.rolePermissions
    )
  ) {
    throw new Error(
      `Authorization error: ${params.actor.role} cannot assign appraisals for ${params.staffMember.department} in ${branchId}.`
    );
  }

  const staffUid = params.staffMember.uid || params.staffMember.id;
  const reviewerUid = params.reviewerMember.uid || params.reviewerMember.id;
  if (staffUid === reviewerUid) {
    throw new Error('Separation of duties error: A staff member cannot be assigned as their own reviewer.');
  }

  if (
    params.cycle.branchScopeIds.length > 0 &&
    !params.cycle.branchScopeIds.includes(branchId)
  ) {
    throw new Error(`Cycle "${params.cycle.cycleCode}" does not cover branch ${branchId}.`);
  }

  if (
    params.reviewerMember.role !== 'Admin' &&
    !canStaffAccessBranch(params.reviewerMember, branchId)
  ) {
    throw new Error(
      `Branch isolation error: Assigned reviewer ${params.reviewerMember.name} lacks access to branch ${branchId}.`
    );
  }

  const duplicate = params.existingAppraisals.find(
    (a) => a.cycleId === params.cycle.id && a.staffUid === staffUid
  );
  if (duplicate) {
    throw new Error(
      `Duplicate appraisal prevented: ${params.staffMember.name} already has appraisal ${duplicate.appraisalCode} in cycle ${params.cycle.cycleCode}.`
    );
  }

  const refs = buildStaffReadOnlyReferenceSummary({
    staffId: params.staffMember.id,
    staffUid,
    attendanceRecords: params.attendanceRecords,
    leaveRequests: params.leaveRequests,
    trainingAssignments: params.trainingAssignments,
    competencyRecords: params.competencyRecords,
  });

  const now = new Date().toISOString();
  const initialStatus = params.initialStatus || 'Self-Assessment';
  const entry: AppraisalHistoryEntry = {
    id: makeId('aph'),
    timestamp: now,
    action: 'Appraisal Assigned',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    newStatus: initialStatus,
    revisionNumber: 1,
    details: `Assigned to ${params.staffMember.name} (${params.staffMember.role}) with reviewer ${params.reviewerMember.name}.`,
  };

  return {
    id: makeId('apr'),
    appraisalCode: makeCode('APR'),
    cycleId: params.cycle.id,
    cycleCode: params.cycle.cycleCode,
    cycleTitle: params.cycle.title,
    periodLabel: params.cycle.periodLabel,
    staffId: params.staffMember.id,
    staffUid,
    staffName: params.staffMember.name,
    staffRole: params.staffMember.role,
    department: params.staffMember.department,
    branchId,
    reviewerUid,
    reviewerName: params.reviewerMember.name,
    reviewerRole: params.reviewerMember.role,
    status: initialStatus,
    revisionNumber: 1,
    lockVersion: 1,
    dueDate: params.dueDate || params.cycle.dueDate,
    readOnlyReferences: refs,
    categoryEvaluations: buildDefaultCategoryEvaluations(params.cycle.evaluationCategories, refs),
    strengths: '',
    improvementAreas: '',
    managerFeedback: '',
    evidenceReferences: [],
    acknowledgedByStaff: false,
    disputeStatus: 'None',
    versionHistory: [],
    history: [entry],
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: now,
    updatedAt: now,
  };
}

export function submitStaffSelfAssessment(params: {
  appraisal: StaffAppraisalRecord;
  selfAssessmentStrengths: string;
  selfAssessmentChallenges: string;
  selfAssessmentSummary: string;
  categorySelfNotes?: Partial<Record<AppraisalEvaluationCategory, string>>;
  evidenceReferences?: string[];
  submitToManagerReview?: boolean;
  expectedLockVersion?: number;
  actor: StaffPerformanceActorContext;
}): StaffAppraisalRecord {
  assertStaffPerformanceActor(params.actor);
  if (params.appraisal.staffUid !== params.actor.uid) {
    throw new Error('Only the appraised staff member may submit their self-assessment.');
  }
  if (
    params.appraisal.status !== 'Draft' &&
    params.appraisal.status !== 'Self-Assessment' &&
    params.appraisal.status !== 'Revision Requested'
  ) {
    throw new Error(
      `Self-assessment cannot be edited while appraisal is in status "${params.appraisal.status}".`
    );
  }
  if (
    typeof params.expectedLockVersion === 'number' &&
    params.expectedLockVersion !== params.appraisal.lockVersion
  ) {
    throw new Error('Concurrent modification conflict: please reload appraisal before saving.');
  }

  const strengths = assertNoPatientPiiOrClinicalDataInPerformanceText(
    params.selfAssessmentStrengths,
    'Self-Assessment Strengths'
  );
  const challenges = assertNoPatientPiiOrClinicalDataInPerformanceText(
    params.selfAssessmentChallenges,
    'Self-Assessment Challenges'
  );
  const summary = assertNoPatientPiiOrClinicalDataInPerformanceText(
    params.selfAssessmentSummary,
    'Self-Assessment Summary'
  );
  if (!summary || summary.length < 5) {
    throw new Error('Self-assessment summary must be at least 5 characters.');
  }

  const evidenceReferences = sanitizePerformanceListInput(
    params.evidenceReferences ?? params.appraisal.evidenceReferences,
    'Evidence References'
  );

  const updatedCategories = params.appraisal.categoryEvaluations.map((cat) => {
    const incomingNote = params.categorySelfNotes?.[cat.category];
    if (incomingNote === undefined) return cat;
    return {
      ...cat,
      staffSelfNotes: assertNoPatientPiiOrClinicalDataInPerformanceText(
        incomingNote,
        `${cat.category} Self Notes`
      ),
    };
  });

  const submitNow = params.submitToManagerReview !== false;
  const nextStatus: AppraisalRecordStatus = submitNow ? 'Manager Review' : 'Self-Assessment';
  const now = new Date().toISOString();

  const historyEntry: AppraisalHistoryEntry = {
    id: makeId('aph'),
    timestamp: now,
    action: submitNow ? 'Self-Assessment Submitted for Manager Review' : 'Self-Assessment Draft Saved',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    previousStatus: params.appraisal.status,
    newStatus: nextStatus,
    revisionNumber: params.appraisal.revisionNumber,
    details: submitNow
      ? 'Staff member submitted self-assessment and operational evidence references.'
      : 'Staff member saved self-assessment draft.',
  };

  return {
    ...params.appraisal,
    status: nextStatus,
    selfAssessmentStrengths: strengths,
    selfAssessmentChallenges: challenges,
    selfAssessmentSummary: summary,
    selfAssessmentSubmittedAt: submitNow ? now : params.appraisal.selfAssessmentSubmittedAt,
    submittedForReviewAt: submitNow ? now : params.appraisal.submittedForReviewAt,
    categoryEvaluations: updatedCategories,
    evidenceReferences,
    lockVersion: params.appraisal.lockVersion + 1,
    history: [...params.appraisal.history, historyEntry],
    updatedAt: now,
  };
}

export function submitReviewerAssessment(params: {
  appraisal: StaffAppraisalRecord;
  categoryEvaluations: AppraisalCategoryEvaluation[];
  strengths: string;
  improvementAreas: string;
  managerFeedback: string;
  evidenceReferences?: string[];
  confidentialReviewerNotes?: string;
  expectedLockVersion?: number;
  actor: StaffPerformanceActorContext;
  rolePermissions?: RolePermissionsMatrix;
}): StaffAppraisalRecord {
  assertStaffPerformanceActor(params.actor);
  if (params.appraisal.staffUid === params.actor.uid) {
    throw new Error('Separation of duties error: Staff members cannot review their own appraisal.');
  }
  if (
    params.appraisal.status === 'Approved' ||
    params.appraisal.status === 'Closed'
  ) {
    throw new Error(
      `Immutable state error: Cannot edit a ${params.appraisal.status} appraisal. Issue a formal versioned correction instead.`
    );
  }
  const isAssignedReviewer = params.appraisal.reviewerUid === params.actor.uid;
  const isAdmin = params.actor.role === 'Admin';
  if (
    !isAdmin &&
    !(
      isAssignedReviewer &&
      canManageOrReviewDepartmentAppraisals(
        params.actor,
        params.appraisal.branchId,
        params.appraisal.department,
        params.rolePermissions
      )
    )
  ) {
    throw new Error('Authorization error: Only the branch-authorized assigned reviewer or Admin may submit manager review.');
  }
  if (
    typeof params.expectedLockVersion === 'number' &&
    params.expectedLockVersion !== params.appraisal.lockVersion
  ) {
    throw new Error('Concurrent modification conflict: appraisal was updated elsewhere.');
  }

  const strengths = assertNoPatientPiiOrClinicalDataInPerformanceText(params.strengths, 'Strengths');
  const improvementAreas = assertNoPatientPiiOrClinicalDataInPerformanceText(
    params.improvementAreas,
    'Improvement Areas'
  );
  const managerFeedback = assertNoPatientPiiOrClinicalDataInPerformanceText(
    params.managerFeedback,
    'Manager Feedback'
  );
  if (!strengths || !managerFeedback) {
    throw new Error('Strengths and Manager Feedback are required.');
  }

  const sanitizedEvidence = sanitizePerformanceListInput(
    params.evidenceReferences ?? params.appraisal.evidenceReferences,
    'Evidence References'
  );

  const sanitizedCategories = params.categoryEvaluations.map((cat) => ({
    ...cat,
    recordedFactsSummary: assertNoPatientPiiOrClinicalDataInPerformanceText(
      cat.recordedFactsSummary,
      `${cat.category} Recorded Facts`
    ),
    reviewerObservations: assertNoPatientPiiOrClinicalDataInPerformanceText(
      cat.reviewerObservations,
      `${cat.category} Reviewer Observations`
    ),
    evidenceRefs: sanitizePerformanceListInput(cat.evidenceRefs, `${cat.category} Evidence`),
  }));

  const confidentialNotes =
    params.confidentialReviewerNotes !== undefined
      ? assertNoPatientPiiOrClinicalDataInPerformanceText(
          params.confidentialReviewerNotes,
          'Confidential Reviewer Notes'
        )
      : params.appraisal.confidentialReviewerNotes;

  const now = new Date().toISOString();
  const historyEntry: AppraisalHistoryEntry = {
    id: makeId('aph'),
    timestamp: now,
    action: 'Manager Review Saved',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    previousStatus: params.appraisal.status,
    newStatus: 'Manager Review',
    revisionNumber: params.appraisal.revisionNumber,
    details: 'Reviewer documented contextual observations, strengths, and development feedback.',
  };

  return {
    ...params.appraisal,
    status: 'Manager Review',
    categoryEvaluations: sanitizedCategories,
    strengths,
    improvementAreas,
    managerFeedback,
    evidenceReferences: sanitizedEvidence,
    confidentialReviewerNotes: confidentialNotes,
    confidentialNoteUpdatedByUid:
      params.confidentialReviewerNotes !== undefined
        ? params.actor.uid
        : params.appraisal.confidentialNoteUpdatedByUid,
    confidentialNoteUpdatedAt:
      params.confidentialReviewerNotes !== undefined
        ? now
        : params.appraisal.confidentialNoteUpdatedAt,
    lockVersion: params.appraisal.lockVersion + 1,
    history: [...params.appraisal.history, historyEntry],
    updatedAt: now,
  };
}

export function requestAppraisalRevision(params: {
  appraisal: StaffAppraisalRecord;
  reason: string;
  actor: StaffPerformanceActorContext;
  rolePermissions?: RolePermissionsMatrix;
}): StaffAppraisalRecord {
  assertStaffPerformanceActor(params.actor);
  if (params.appraisal.staffUid === params.actor.uid) {
    throw new Error('Staff members cannot request revisions as a reviewer on their own appraisal.');
  }
  if (params.appraisal.status === 'Closed' || params.appraisal.status === 'Approved') {
    throw new Error('Cannot request routine revision on an Approved or Closed appraisal.');
  }
  const canReview =
    params.actor.role === 'Admin' ||
    (params.appraisal.reviewerUid === params.actor.uid &&
      canManageOrReviewDepartmentAppraisals(
        params.actor,
        params.appraisal.branchId,
        params.appraisal.department,
        params.rolePermissions
      ));
  if (!canReview) {
    throw new Error('Only an authorized Admin or assigned reviewer may request appraisal revisions.');
  }

  const reason = assertNoPatientPiiOrClinicalDataInPerformanceText(params.reason, 'Revision Reason');
  if (!reason || reason.length < 5) {
    throw new Error('A clear revision reason (minimum 5 characters) is mandatory.');
  }

  const now = new Date().toISOString();
  const entry: AppraisalHistoryEntry = {
    id: makeId('aph'),
    timestamp: now,
    action: 'Revision Requested',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    previousStatus: params.appraisal.status,
    newStatus: 'Revision Requested',
    revisionNumber: params.appraisal.revisionNumber,
    details: reason,
  };

  return {
    ...params.appraisal,
    status: 'Revision Requested',
    revisionReason: reason,
    lockVersion: params.appraisal.lockVersion + 1,
    history: [...params.appraisal.history, entry],
    updatedAt: now,
  };
}

export function approveAndCloseAppraisal(params: {
  appraisal: StaffAppraisalRecord;
  closeImmediately?: boolean;
  approvalNote?: string;
  expectedLockVersion?: number;
  actor: StaffPerformanceActorContext;
  rolePermissions?: RolePermissionsMatrix;
}): StaffAppraisalRecord {
  assertStaffPerformanceActor(params.actor);
  if (params.appraisal.status === 'Closed') {
    throw new Error('Appraisal is already Closed and immutable.');
  }
  if (params.appraisal.status !== 'Manager Review' && params.appraisal.status !== 'Approved') {
    throw new Error(
      `Appraisal must complete Manager Review before final approval (current status: ${params.appraisal.status}).`
    );
  }
  if (params.appraisal.staffUid === params.actor.uid) {
    throw new Error('Separation of duties error: Staff members cannot approve their own appraisal.');
  }
  if (params.appraisal.reviewerUid === params.actor.uid) {
    throw new Error(
      'Separation of duties error: Final approver must be a different authorized official from the primary reviewer.'
    );
  }
  if (params.actor.role !== 'Admin') {
    const canApproveDept = canManageOrReviewDepartmentAppraisals(
      params.actor,
      params.appraisal.branchId,
      params.appraisal.department,
      params.rolePermissions
    );
    const hasApprovePerm = Boolean(
      params.rolePermissions?.[params.actor.role as StaffRole]?.staffPerformance?.approve
    );
    if (!canApproveDept || !hasApprovePerm) {
      throw new Error('Only an authorized Admin or designated second approver may finalize this appraisal.');
    }
  }
  if (
    typeof params.expectedLockVersion === 'number' &&
    params.expectedLockVersion !== params.appraisal.lockVersion
  ) {
    throw new Error('Concurrent modification conflict: appraisal was updated before approval.');
  }
  if (!params.appraisal.managerFeedback.trim()) {
    throw new Error('Manager feedback must be recorded before approving this appraisal.');
  }

  const note = assertNoPatientPiiOrClinicalDataInPerformanceText(params.approvalNote, 'Approval Note');
  const nextStatus: AppraisalRecordStatus = params.closeImmediately === false ? 'Approved' : 'Closed';
  const now = new Date().toISOString();

  const snapshot: AppraisalVersionSnapshot = {
    versionNumber: params.appraisal.revisionNumber,
    capturedAt: now,
    capturedByUid: params.actor.uid,
    capturedByName: params.actor.name,
    capturedByRole: params.actor.role as StaffRole,
    reason: note || `Finalized at revision v${params.appraisal.revisionNumber}`,
    statusAtCapture: nextStatus,
    categoryEvaluations: JSON.parse(JSON.stringify(params.appraisal.categoryEvaluations)),
    strengths: params.appraisal.strengths,
    improvementAreas: params.appraisal.improvementAreas,
    managerFeedback: params.appraisal.managerFeedback,
    staffComments: params.appraisal.staffComments,
    evidenceReferences: [...params.appraisal.evidenceReferences],
  };

  const entry: AppraisalHistoryEntry = {
    id: makeId('aph'),
    timestamp: now,
    action: nextStatus === 'Closed' ? 'Appraisal Approved & Closed (Immutable)' : 'Appraisal Approved',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    previousStatus: params.appraisal.status,
    newStatus: nextStatus,
    revisionNumber: params.appraisal.revisionNumber,
    details: note || 'Final separation-of-duties approval recorded and immutable snapshot captured.',
  };

  return {
    ...params.appraisal,
    status: nextStatus,
    approvedByUid: params.appraisal.approvedByUid || params.actor.uid,
    approvedByName: params.appraisal.approvedByName || params.actor.name,
    approvedAt: params.appraisal.approvedAt || now,
    closedByUid: nextStatus === 'Closed' ? params.actor.uid : params.appraisal.closedByUid,
    closedByName: nextStatus === 'Closed' ? params.actor.name : params.appraisal.closedByName,
    closedAt: nextStatus === 'Closed' ? now : params.appraisal.closedAt,
    immutableSnapshot: snapshot,
    versionHistory: [...params.appraisal.versionHistory, snapshot],
    lockVersion: params.appraisal.lockVersion + 1,
    history: [...params.appraisal.history, entry],
    updatedAt: now,
  };
}

export function issueAuthorizedAppraisalCorrection(params: {
  appraisal: StaffAppraisalRecord;
  correctionReason: string;
  actor: StaffPerformanceActorContext;
}): StaffAppraisalRecord {
  assertStaffPerformanceActor(params.actor);
  if (params.actor.role !== 'Admin') {
    throw new Error('Only an Administrator may authorize a formal new revision for a closed appraisal.');
  }
  if (params.appraisal.staffUid === params.actor.uid) {
    throw new Error('Separation of duties error: Administrators cannot issue corrections on their own appraisal.');
  }
  if (params.appraisal.status !== 'Closed' && params.appraisal.status !== 'Approved') {
    throw new Error('Authorized post-closure revisions apply only to Approved or Closed appraisals.');
  }

  const reason = assertNoPatientPiiOrClinicalDataInPerformanceText(
    params.correctionReason,
    'Correction Reason'
  );
  if (!reason || reason.length < 5) {
    throw new Error('A formal correction reason (minimum 5 characters) is mandatory.');
  }

  const now = new Date().toISOString();
  const nextRevision = params.appraisal.revisionNumber + 1;
  const entry: AppraisalHistoryEntry = {
    id: makeId('aph'),
    timestamp: now,
    action: `Authorized Revision v${nextRevision} Opened`,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: 'Admin',
    previousStatus: params.appraisal.status,
    newStatus: 'Manager Review',
    revisionNumber: nextRevision,
    details: `Prior snapshots preserved unchanged. Correction reason: ${reason}`,
  };

  return {
    ...params.appraisal,
    status: 'Manager Review',
    revisionNumber: nextRevision,
    revisionReason: reason,
    acknowledgedByStaff: false,
    acknowledgedAt: undefined,
    lockVersion: params.appraisal.lockVersion + 1,
    history: [...params.appraisal.history, entry],
    updatedAt: now,
  };
}

export function acknowledgeCompletedAppraisal(params: {
  appraisal: StaffAppraisalRecord;
  staffComments?: string;
  actor: StaffPerformanceActorContext;
}): StaffAppraisalRecord {
  assertStaffPerformanceActor(params.actor);
  if (params.appraisal.staffUid !== params.actor.uid) {
    throw new Error('Only the appraised staff member may acknowledge their completed appraisal.');
  }
  if (params.appraisal.status !== 'Approved' && params.appraisal.status !== 'Closed') {
    throw new Error('Appraisal must be Approved or Closed before staff acknowledgement.');
  }

  const comments = assertNoPatientPiiOrClinicalDataInPerformanceText(
    params.staffComments,
    'Staff Comments'
  );
  const now = new Date().toISOString();
  const entry: AppraisalHistoryEntry = {
    id: makeId('aph'),
    timestamp: now,
    action: 'Staff Acknowledged Appraisal',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    previousStatus: params.appraisal.status,
    newStatus: params.appraisal.status,
    revisionNumber: params.appraisal.revisionNumber,
    details: comments ? `Staff acknowledged with response: ${comments}` : 'Staff acknowledged completed appraisal.',
  };

  return {
    ...params.appraisal,
    staffComments: comments || params.appraisal.staffComments,
    acknowledgedByStaff: true,
    acknowledgedAt: now,
    lockVersion: params.appraisal.lockVersion + 1,
    history: [...params.appraisal.history, entry],
    updatedAt: now,
  };
}

export function submitAppraisalDispute(params: {
  appraisal: StaffAppraisalRecord;
  disputeReason: string;
  actor: StaffPerformanceActorContext;
}): StaffAppraisalRecord {
  assertStaffPerformanceActor(params.actor);
  if (params.appraisal.staffUid !== params.actor.uid) {
    throw new Error('Only the appraised staff member may file a correction or dispute request.');
  }
  if (params.appraisal.status !== 'Approved' && params.appraisal.status !== 'Closed') {
    throw new Error('Correction/dispute requests apply after manager review approval or closure.');
  }

  const reason = assertNoPatientPiiOrClinicalDataInPerformanceText(
    params.disputeReason,
    'Dispute / Correction Reason'
  );
  if (!reason || reason.length < 5) {
    throw new Error('Please explain the factual discrepancy or context requiring review.');
  }

  const now = new Date().toISOString();
  const entry: AppraisalHistoryEntry = {
    id: makeId('aph'),
    timestamp: now,
    action: 'Fair Review / Dispute Submitted',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    previousStatus: params.appraisal.status,
    newStatus: params.appraisal.status,
    revisionNumber: params.appraisal.revisionNumber,
    details: reason,
  };

  return {
    ...params.appraisal,
    disputeStatus: 'Submitted',
    disputeReason: reason,
    disputeSubmittedAt: now,
    lockVersion: params.appraisal.lockVersion + 1,
    history: [...params.appraisal.history, entry],
    updatedAt: now,
  };
}

export function resolveAppraisalDispute(params: {
  appraisal: StaffAppraisalRecord;
  outcome: 'Resolved - Revision Issued' | 'Resolved - Upheld';
  resolutionNotes: string;
  actor: StaffPerformanceActorContext;
}): StaffAppraisalRecord {
  assertStaffPerformanceActor(params.actor);
  if (params.actor.role !== 'Admin') {
    throw new Error('Only an Administrator may formally adjudicate an appraisal dispute.');
  }
  if (params.appraisal.staffUid === params.actor.uid) {
    throw new Error('Administrators cannot resolve disputes on their own appraisal.');
  }
  const notes = assertNoPatientPiiOrClinicalDataInPerformanceText(
    params.resolutionNotes,
    'Dispute Resolution Notes'
  );
  if (!notes || notes.length < 5) {
    throw new Error('Dispute resolution notes are mandatory.');
  }

  const now = new Date().toISOString();
  const withResolution: StaffAppraisalRecord = {
    ...params.appraisal,
    disputeStatus: params.outcome,
    disputeResolutionNotes: notes,
    disputeResolvedAt: now,
    disputeResolvedByName: params.actor.name,
  };

  if (params.outcome === 'Resolved - Revision Issued') {
    return issueAuthorizedAppraisalCorrection({
      appraisal: withResolution,
      correctionReason: `Dispute upheld in favor of revision: ${notes}`,
      actor: params.actor,
    });
  }

  const entry: AppraisalHistoryEntry = {
    id: makeId('aph'),
    timestamp: now,
    action: 'Dispute Reviewed & Upheld',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: 'Admin',
    previousStatus: params.appraisal.status,
    newStatus: params.appraisal.status,
    revisionNumber: params.appraisal.revisionNumber,
    details: notes,
  };

  return {
    ...withResolution,
    lockVersion: params.appraisal.lockVersion + 1,
    history: [...params.appraisal.history, entry],
    updatedAt: now,
  };
}

// ---------------------------------------------------------------------------
// 3. INDIVIDUAL DEVELOPMENT GOALS & PLANS
// ---------------------------------------------------------------------------

export function createStaffDevelopmentGoal(params: {
  staffMember: StaffMember;
  managerMember: Pick<StaffMember, 'id' | 'uid' | 'name'>;
  appraisal?: Pick<StaffAppraisalRecord, 'id' | 'appraisalCode'>;
  title: string;
  description: string;
  targetDate: string;
  milestones?: Array<{ title: string; targetDate: string }>;
  linkedTrainingIds?: string[];
  linkedCompetencyIds?: string[];
  reviewMeetingDate?: string;
  actor: StaffPerformanceActorContext;
  rolePermissions?: RolePermissionsMatrix;
}): StaffDevelopmentGoalRecord {
  assertStaffPerformanceActor(params.actor);
  const staffUid = params.staffMember.uid || params.staffMember.id;
  const branchId = resolveRecordBranchId(params.staffMember.branchId || DEFAULT_BRANCH_ID);
  const isOwner = staffUid === params.actor.uid;

  if (
    !isOwner &&
    !canManageOrReviewDepartmentAppraisals(
      params.actor,
      branchId,
      params.staffMember.department,
      params.rolePermissions
    )
  ) {
    throw new Error('Not authorized to create development goals for this staff member.');
  }

  const title = assertNoPatientPiiOrClinicalDataInPerformanceText(params.title, 'Goal Title');
  const description = assertNoPatientPiiOrClinicalDataInPerformanceText(
    params.description,
    'Goal Description'
  );
  if (!title || title.length < 3) {
    throw new Error('Development goal title must be at least 3 characters.');
  }

  const milestones: DevelopmentGoalMilestone[] = (params.milestones || []).map((m) => ({
    id: makeId('mls'),
    title: assertNoPatientPiiOrClinicalDataInPerformanceText(m.title, 'Milestone Title'),
    targetDate: m.targetDate || params.targetDate,
    completed: false,
  }));

  const now = new Date().toISOString();
  return {
    id: makeId('gol'),
    goalCode: makeCode('GOL'),
    staffId: params.staffMember.id,
    staffUid,
    staffName: params.staffMember.name,
    staffRole: params.staffMember.role,
    department: params.staffMember.department,
    branchId,
    managerUid: params.managerMember.uid || params.managerMember.id,
    managerName: params.managerMember.name,
    appraisalId: params.appraisal?.id,
    appraisalCode: params.appraisal?.appraisalCode,
    title,
    description,
    targetDate: params.targetDate,
    status: 'Not Started',
    progressPercent: 0,
    milestones,
    linkedTrainingIds: params.linkedTrainingIds || [],
    linkedCompetencyIds: params.linkedCompetencyIds || [],
    reviewMeetingDate: params.reviewMeetingDate,
    linkedTaskIds: [],
    history: [
      {
        id: makeId('ghs'),
        timestamp: now,
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        actorRole: params.actor.role as StaffRole,
        previousStatus: 'Not Started',
        newStatus: 'Not Started',
        progressPercent: 0,
        note: 'Development goal created with measurable milestones.',
      },
    ],
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: now,
    updatedAt: now,
  };
}

export function updateDevelopmentGoalProgress(params: {
  goal: StaffDevelopmentGoalRecord;
  nextStatus: DevelopmentGoalStatus;
  progressPercent: number;
  note: string;
  reason?: string;
  completedMilestoneId?: string;
  reviewMeetingDate?: string;
  reviewMeetingNotes?: string;
  actor: StaffPerformanceActorContext;
  rolePermissions?: RolePermissionsMatrix;
}): StaffDevelopmentGoalRecord {
  assertStaffPerformanceActor(params.actor);
  const isOwner = params.goal.staffUid === params.actor.uid;
  const isManager = params.goal.managerUid === params.actor.uid;
  const isAdmin = params.actor.role === 'Admin';
  if (
    !isOwner &&
    !isAdmin &&
    !(
      isManager &&
      canManageOrReviewDepartmentAppraisals(
        params.actor,
        params.goal.branchId,
        params.goal.department,
        params.rolePermissions
      )
    )
  ) {
    throw new Error('Not authorized to update this development goal.');
  }

  const note = assertNoPatientPiiOrClinicalDataInPerformanceText(params.note, 'Progress Note');
  const reason = assertNoPatientPiiOrClinicalDataInPerformanceText(params.reason, 'Status Reason');
  const meetingNotes = assertNoPatientPiiOrClinicalDataInPerformanceText(
    params.reviewMeetingNotes,
    'Review Meeting Notes'
  );

  if ((params.nextStatus === 'Postponed' || params.nextStatus === 'Cancelled') && (!reason || reason.length < 4)) {
    throw new Error(`A clear reason is mandatory when marking a goal as ${params.nextStatus}.`);
  }

  const boundedProgress =
    params.nextStatus === 'Completed'
      ? 100
      : Math.max(0, Math.min(100, Math.round(params.progressPercent)));
  const now = new Date().toISOString();

  const updatedMilestones = params.goal.milestones.map((m) =>
    m.id === params.completedMilestoneId ? { ...m, completed: true, completedAt: now } : m
  );

  return {
    ...params.goal,
    status: params.nextStatus,
    progressPercent: boundedProgress,
    milestones: updatedMilestones,
    statusChangeReason: reason || params.goal.statusChangeReason,
    reviewMeetingDate: params.reviewMeetingDate || params.goal.reviewMeetingDate,
    reviewMeetingNotes: meetingNotes || params.goal.reviewMeetingNotes,
    history: [
      ...params.goal.history,
      {
        id: makeId('ghs'),
        timestamp: now,
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        actorRole: params.actor.role as StaffRole,
        previousStatus: params.goal.status,
        newStatus: params.nextStatus,
        progressPercent: boundedProgress,
        note: note || `Updated progress to ${boundedProgress}%.`,
        reason: reason || undefined,
        reviewMeetingDate: params.reviewMeetingDate,
      },
    ],
    updatedAt: now,
  };
}

export function attachTaskToDevelopmentGoal(
  goal: StaffDevelopmentGoalRecord,
  taskId: string
): StaffDevelopmentGoalRecord {
  if (goal.linkedTaskIds.includes(taskId)) return goal;
  return {
    ...goal,
    linkedTaskIds: [...goal.linkedTaskIds, taskId],
    updatedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// 4. NON-MONETARY RECOGNITION & SUPPORTIVE COACHING PLANS
// ---------------------------------------------------------------------------

export function createStaffRecognitionSupportRecord(params: {
  recordType: StaffRecognitionSupportType;
  staffMember: StaffMember;
  title: string;
  summary: string;
  positiveContribution?: string;
  supportObjectives?: string[];
  reviewDate?: string;
  confidentialReviewerNotes?: string;
  actor: StaffPerformanceActorContext;
  rolePermissions?: RolePermissionsMatrix;
}): StaffRecognitionSupportRecord {
  assertStaffPerformanceActor(params.actor);
  const branchId = resolveRecordBranchId(params.staffMember.branchId || DEFAULT_BRANCH_ID);
  const staffUid = params.staffMember.uid || params.staffMember.id;
  if (staffUid === params.actor.uid) {
    throw new Error('Staff members cannot issue formal coaching or recognition records to themselves.');
  }
  if (
    !canManageOrReviewDepartmentAppraisals(
      params.actor,
      branchId,
      params.staffMember.department,
      params.rolePermissions
    )
  ) {
    throw new Error('Only authorized Admins or branch department managers may create recognition or coaching records.');
  }

  const title = assertNoPatientPiiOrClinicalDataInPerformanceText(params.title, 'Title');
  const summary = assertNoPatientPiiOrClinicalDataInPerformanceText(params.summary, 'Summary');
  const positiveContribution = assertNoPatientPiiOrClinicalDataInPerformanceText(
    params.positiveContribution,
    'Positive Contribution'
  );
  const confidentialNotes = assertNoPatientPiiOrClinicalDataInPerformanceText(
    params.confidentialReviewerNotes,
    'Confidential Notes'
  );
  const objectives = sanitizePerformanceListInput(params.supportObjectives, 'Support Objectives');

  if (!title || !summary) {
    throw new Error('Title and summary are required.');
  }
  if (
    (params.recordType === 'Coaching Plan' || params.recordType === 'Improvement Support Plan') &&
    (objectives.length === 0 || !params.reviewDate)
  ) {
    throw new Error('Coaching and improvement support plans require specific objectives and a review date.');
  }

  const now = new Date().toISOString();
  return {
    id: makeId('rec'),
    recordCode: makeCode(params.recordType === 'Recognition' ? 'REC' : 'COA'),
    recordType: params.recordType,
    staffId: params.staffMember.id,
    staffUid,
    staffName: params.staffMember.name,
    staffRole: params.staffMember.role,
    department: params.staffMember.department,
    branchId,
    authorUid: params.actor.uid,
    authorName: params.actor.name,
    authorRole: params.actor.role as StaffRole,
    title,
    summary,
    positiveContribution: positiveContribution || undefined,
    supportObjectives: objectives.length > 0 ? objectives : undefined,
    reviewDate: params.reviewDate,
    acknowledgedByStaff: false,
    confidentialReviewerNotes: confidentialNotes || undefined,
    status: 'Active',
    nonDisciplinaryNotice: STAFF_PERFORMANCE_DISCLOSURES.nonDisciplinaryNotice,
    history: [
      {
        id: makeId('rsh'),
        timestamp: now,
        action: `${params.recordType} Created`,
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        actorRole: params.actor.role as StaffRole,
        details: title,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

export function respondToRecognitionSupportRecord(params: {
  record: StaffRecognitionSupportRecord;
  staffResponse: string;
  acknowledge?: boolean;
  actor: StaffPerformanceActorContext;
}): StaffRecognitionSupportRecord {
  assertStaffPerformanceActor(params.actor);
  if (params.record.staffUid !== params.actor.uid) {
    throw new Error('Only the recipient staff member may acknowledge or respond to this record.');
  }
  const response = assertNoPatientPiiOrClinicalDataInPerformanceText(
    params.staffResponse,
    'Staff Response'
  );
  const now = new Date().toISOString();
  const ack = params.acknowledge !== false;

  return {
    ...params.record,
    staffResponse: response || params.record.staffResponse,
    acknowledgedByStaff: ack || params.record.acknowledgedByStaff,
    acknowledgedAt: ack ? now : params.record.acknowledgedAt,
    status: ack && params.record.status === 'Active' ? 'Acknowledged' : params.record.status,
    history: [
      ...params.record.history,
      {
        id: makeId('rsh'),
        timestamp: now,
        action: ack ? 'Staff Acknowledged & Responded' : 'Staff Response Added',
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        actorRole: params.actor.role as StaffRole,
        details: response || 'Acknowledged by staff member.',
      },
    ],
    updatedAt: now,
  };
}

// ---------------------------------------------------------------------------
// 5. DASHBOARDS, PRIVACY-FILTERED EXPORTS & NOTIFICATIONS
// ---------------------------------------------------------------------------

export function computeStaffPerformanceDashboardSummary(params: {
  cycles: AppraisalCycleRecord[];
  appraisals: StaffAppraisalRecord[];
  goals: StaffDevelopmentGoalRecord[];
  recognitionSupport: StaffRecognitionSupportRecord[];
  branchId?: string;
  todayIso?: string;
}): StaffPerformanceDashboardSummary {
  const today = params.todayIso || new Date().toISOString().split('T')[0];
  const branchFilter = params.branchId && params.branchId !== 'all' ? params.branchId : null;

  const appraisals = branchFilter
    ? params.appraisals.filter((a) => resolveRecordBranchId(a.branchId) === branchFilter)
    : params.appraisals;
  const goals = branchFilter
    ? params.goals.filter((g) => resolveRecordBranchId(g.branchId) === branchFilter)
    : params.goals;
  const recognitionSupport = branchFilter
    ? params.recognitionSupport.filter((r) => resolveRecordBranchId(r.branchId) === branchFilter)
    : params.recognitionSupport;

  const in14Days = new Date(`${today}T00:00:00Z`);
  in14Days.setUTCDate(in14Days.getUTCDate() + 14);
  const in14DaysIso = in14Days.toISOString().split('T')[0];

  const isDone = (s: AppraisalRecordStatus) => s === 'Approved' || s === 'Closed';
  const overdueAppraisalsCount = appraisals.filter(
    (a) => !isDone(a.status) && a.dueDate < today
  ).length;
  const upcomingDeadlinesCount = appraisals.filter(
    (a) => !isDone(a.status) && a.dueDate >= today && a.dueDate <= in14DaysIso
  ).length;

  const deptMap = new Map<
    string,
    { total: number; completed: number; pending: number; goalSum: number; goalCount: number }
  >();
  for (const a of appraisals) {
    const cur = deptMap.get(a.department) || {
      total: 0,
      completed: 0,
      pending: 0,
      goalSum: 0,
      goalCount: 0,
    };
    cur.total += 1;
    if (isDone(a.status)) cur.completed += 1;
    else cur.pending += 1;
    deptMap.set(a.department, cur);
  }
  for (const g of goals) {
    const cur = deptMap.get(g.department) || {
      total: 0,
      completed: 0,
      pending: 0,
      goalSum: 0,
      goalCount: 0,
    };
    cur.goalSum += g.progressPercent;
    cur.goalCount += 1;
    deptMap.set(g.department, cur);
  }

  const branchMap = new Map<
    string,
    { total: number; completed: number; pending: number; overdue: number }
  >();
  for (const a of appraisals) {
    const bId = resolveRecordBranchId(a.branchId);
    const cur = branchMap.get(bId) || { total: 0, completed: 0, pending: 0, overdue: 0 };
    cur.total += 1;
    if (isDone(a.status)) cur.completed += 1;
    else {
      cur.pending += 1;
      if (a.dueDate < today) cur.overdue += 1;
    }
    branchMap.set(bId, cur);
  }

  const avgGoalProgressPercent =
    goals.length > 0
      ? Math.round(goals.reduce((sum, g) => sum + g.progressPercent, 0) / goals.length)
      : 0;

  return {
    totalAppraisals: appraisals.length,
    draftCount: appraisals.filter((a) => a.status === 'Draft').length,
    pendingSelfAssessmentCount: appraisals.filter((a) => a.status === 'Self-Assessment').length,
    pendingManagerReviewCount: appraisals.filter((a) => a.status === 'Manager Review').length,
    revisionRequestedCount: appraisals.filter((a) => a.status === 'Revision Requested').length,
    approvedOrClosedCount: appraisals.filter((a) => isDone(a.status)).length,
    acknowledgedCount: appraisals.filter((a) => a.acknowledgedByStaff).length,
    overdueAppraisalsCount,
    upcomingDeadlinesCount,
    activeCyclesCount: params.cycles.filter((c) => c.status === 'Open').length,
    totalGoalsCount: goals.length,
    goalsInProgressCount: goals.filter((g) => g.status === 'In Progress').length,
    goalsCompletedCount: goals.filter((g) => g.status === 'Completed').length,
    avgGoalProgressPercent,
    recognitionCount: recognitionSupport.filter((r) => r.recordType === 'Recognition').length,
    coachingAndSupportCount: recognitionSupport.filter((r) => r.recordType !== 'Recognition').length,
    departmentTrends: Array.from(deptMap.entries()).map(([department, d]) => ({
      department,
      totalAppraisals: d.total,
      completedCount: d.completed,
      pendingCount: d.pending,
      avgGoalProgress: d.goalCount > 0 ? Math.round(d.goalSum / d.goalCount) : 0,
    })),
    branchTrends: Array.from(branchMap.entries()).map(([branchId, b]) => ({
      branchId,
      totalAppraisals: b.total,
      completedCount: b.completed,
      pendingCount: b.pending,
      overdueCount: b.overdue,
    })),
  };
}

export function exportStaffPerformanceCsv(params: {
  clinicName: string;
  actor: StaffPerformanceActorContext;
  rolePermissions: RolePermissionsMatrix;
  appraisals: StaffAppraisalRecord[];
  branchId?: string;
  periodLabel?: string;
}): string {
  assertStaffPerformanceActor(params.actor);
  if (
    params.actor.role !== 'Admin' &&
    !params.rolePermissions[params.actor.role as StaffRole]?.staffPerformance?.export
  ) {
    throw new Error('Permission denied: your role does not have export permission for Staff Performance.');
  }

  const branchFilter = params.branchId && params.branchId !== 'all' ? params.branchId : null;
  const scoped = params.appraisals.filter((a) => {
    const bId = resolveRecordBranchId(a.branchId);
    if (branchFilter && bId !== branchFilter) return false;
    if (
      params.actor.role !== 'Admin' &&
      !canStaffAccessBranch(
        { role: params.actor.role as StaffRole, branchId: params.actor.branchId, branchIds: params.actor.branchIds },
        bId
      )
    ) {
      return false;
    }
    return canViewAppraisalRecord(params.actor, a, params.rolePermissions);
  });

  // Strictly redact confidential notes and exclude any clinical/patient data
  const rows = scoped.map((a) => [
    a.appraisalCode,
    a.cycleCode,
    a.periodLabel,
    a.branchId,
    a.department,
    a.staffName,
    a.staffRole,
    a.reviewerName,
    a.status,
    `v${a.revisionNumber}`,
    a.dueDate,
    a.acknowledgedByStaff ? 'Yes' : 'No',
    a.disputeStatus,
    `${a.readOnlyReferences.trainingCompletedCount}/${a.readOnlyReferences.trainingAssignedCount}`,
    `${a.readOnlyReferences.competentCount}/${a.readOnlyReferences.competencyAssessedCount}`,
    `${a.readOnlyReferences.presentDays}P/${a.readOnlyReferences.lateDays}L/${a.readOnlyReferences.absentDays}A`,
  ]);

  return buildReportCsvContent({
    clinicName: params.clinicName,
    reportId: 'staff-performance-summary',
    reportTitle: 'Staff Performance & Appraisal Summary (Confidential Notes & Patient PII Excluded)',
    dateRangeLabel: params.periodLabel || 'All Cycles',
    generatedAt: new Date().toISOString(),
    generatedBy: `${params.actor.name} (${params.actor.role})`,
    headers: [
      'Appraisal Code',
      'Cycle Code',
      'Period',
      'Branch',
      'Department',
      'Staff Member',
      'Role',
      'Reviewer',
      'Status',
      'Revision',
      'Due Date',
      'Staff Acknowledged',
      'Dispute Status',
      'Training Completed',
      'Verified Competencies',
      'Attendance Ref Summary',
    ],
    rows,
  });
}

export function buildStaffPerformanceAlertNotifications(params: {
  appraisals: StaffAppraisalRecord[];
  goals: StaffDevelopmentGoalRecord[];
  existingNotifications: AppNotification[];
  todayIso?: string;
  actorUid?: string;
}): AppNotification[] {
  const today = params.todayIso || new Date().toISOString().split('T')[0];
  const created: AppNotification[] = [];

  for (const a of params.appraisals) {
    if (a.status === 'Self-Assessment' && a.dueDate <= today) {
      const notif = createStaffPerformanceNotification({
        type: 'appraisal_assigned',
        recordId: a.id,
        referenceCode: a.appraisalCode,
        branchId: a.branchId,
        department: a.department,
        recipientUid: a.staffUid,
        createdByUid: params.actorUid,
        tag: `overdue_${today}`,
        details: `Self-assessment due (${a.dueDate})`,
      });
      if (!shouldSuppressDuplicateNotification([...params.existingNotifications, ...created], notif, 1440)) {
        created.push(notif);
      }
    }
    if (a.status === 'Manager Review' && a.dueDate < today) {
      const notif = createStaffPerformanceNotification({
        type: 'appraisal_review_completed',
        recordId: a.id,
        referenceCode: a.appraisalCode,
        branchId: a.branchId,
        department: a.department,
        recipientUid: a.reviewerUid,
        createdByUid: params.actorUid,
        tag: `review_overdue_${today}`,
        details: `Pending manager review (due ${a.dueDate})`,
      });
      if (!shouldSuppressDuplicateNotification([...params.existingNotifications, ...created], notif, 1440)) {
        created.push(notif);
      }
    }
  }

  for (const g of params.goals) {
    if (
      (g.status === 'Not Started' || g.status === 'In Progress') &&
      g.reviewMeetingDate &&
      g.reviewMeetingDate <= today
    ) {
      const notif = createStaffPerformanceNotification({
        type: 'performance_goal_due',
        recordId: g.id,
        referenceCode: g.goalCode,
        branchId: g.branchId,
        department: g.department,
        recipientUid: g.staffUid,
        createdByUid: params.actorUid,
        tag: `goal_due_${today}`,
        details: g.title,
      });
      if (!shouldSuppressDuplicateNotification([...params.existingNotifications, ...created], notif, 1440)) {
        created.push(notif);
      }
    }
  }

  return created;
}
