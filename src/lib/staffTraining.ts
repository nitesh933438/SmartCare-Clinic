/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ClinicBranch,
  CompetencyResult,
  InternalCertificateStatus,
  InternalTrainingCertificateRecord,
  StaffRole,
  StaffTrainingAssignmentRecord,
  StaffTrainingAssignmentStatus,
  StaffTrainingCategory,
  StaffTrainingRecord,
  StaffTrainingStatus,
  StaffCompetencyRecord,
  StaffCompetencyHistoryEntry,
} from '../types/clinic';
import { canStaffAccessBranch, DEFAULT_BRANCH_ID, resolveRecordBranchId } from './branchIsolation';
import { CLINICAL_PII_PATTERNS, SECRET_PATTERNS } from './securityOperations';

export interface StaffTrainingActorContext {
  uid: string;
  name: string;
  role: StaffRole | 'Patient';
  status?: string;
  branchId?: string;
  branchIds?: string[];
  department?: string;
}

export const STAFF_TRAINING_DISCLOSURES = {
  internalCertificateNotice:
    'Internal Training Certificate Notice: Certificates issued by SmartCare Clinic reflect internal verification of completed staff training modules and clinic competency assessments. They do NOT constitute statutory professional licensure, university degrees, or external regulatory certifications.',
  competencyAssessmentNotice:
    'Human Competency Assessment Guard: Clinical competence decisions and competency sign-offs must be executed by authorized human assessors (Admin or senior Clinical/Department leads). Automated AI algorithms or document-viewing telemetry are strictly prohibited from autonomously determining clinical competence.',
  policyAcknowledgementSeparationNotice:
    'Policy Acknowledgment vs Training Completion: Reading or digitally acknowledging a published clinic policy version is recorded separately from verified training completion or competency assessment results.',
} as const;

export const STAFF_TRAINING_CATEGORIES: StaffTrainingCategory[] = [
  'Patient Safety',
  'Infection Prevention',
  'Emergency Preparedness',
  'Medication Safety',
  'Clinical Documentation',
  'Patient Privacy & Data Protection',
  'Laboratory Safety',
  'Radiology Safety',
  'Pharmacy Operations',
  'Reception & Patient Communication',
  'Equipment Handling',
  'Fire Safety & Biomedical Waste',
];

export const STAFF_TRAINING_STATUSES: StaffTrainingStatus[] = [
  'Draft',
  'Scheduled',
  'Assigned',
  'In Progress',
  'Completed',
  'Overdue',
  'Cancelled',
];

export const COMPETENCY_RESULTS: CompetencyResult[] = [
  'Not Assessed',
  'Competent',
  'Further Training Required',
  'Reassessment Pending',
];

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function makeCode(prefix: string): string {
  const year = new Date().getUTCFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${year}-${rand}`;
}

export const TRAINING_PII_PATTERNS: RegExp[] = [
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
  /\bpatient\s+(?!(?:safety|privacy|care|communication|rights|consent|education|satisfaction|experience|portal|dignity|advocacy|journey|feedback|relations|records|management)\b)[A-Z][a-z]+\s+[A-Z][a-z]+/i,
];

export function assertNoPiiOrSecretsInTrainingText(
  text: string | undefined,
  fieldLabel = 'Training Text'
): string {
  const clean = String(text || '').replace(/[\r\n]+/g, ' ').trim();
  if (!clean) return '';
  if (TRAINING_PII_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Privacy safeguard: "${fieldLabel}" must not contain patient identifiers or clinical PII.`
    );
  }
  if (SECRET_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Security safeguard: "${fieldLabel}" must not contain raw passwords, tokens, or private keys.`
    );
  }
  return clean;
}

export function assertStaffTrainingViewAccess(actor: StaffTrainingActorContext): void {
  if (!actor || !actor.uid) {
    throw new Error('Authentication required for Staff Training module.');
  }
  if (actor.role === 'Patient') {
    throw new Error('Access denied: Patient Portal accounts have zero access to internal staff training records.');
  }
  if (actor.status && actor.status !== 'active') {
    throw new Error('Access denied: inactive or suspended staff accounts cannot access training records.');
  }
}

export function canStaffManageTraining(actor: StaffTrainingActorContext): boolean {
  if (!actor || actor.role === 'Patient' || (actor.status && actor.status !== 'active')) {
    return false;
  }
  return actor.role === 'Admin' || actor.role === 'Doctor';
}

export function assertTrainingManagerAccess(
  actor: StaffTrainingActorContext,
  actionLabel = 'manage staff training records'
): void {
  assertStaffTrainingViewAccess(actor);
  if (!canStaffManageTraining(actor)) {
    throw new Error(`Access denied: Admin or Doctor role required to ${actionLabel}.`);
  }
}

export function canStaffViewTrainingBranch(
  actor: StaffTrainingActorContext,
  branchId: string
): boolean {
  if (!actor || actor.role === 'Patient' || (actor.status && actor.status !== 'active')) {
    return false;
  }
  if (actor.role === 'Admin') return true;
  if (branchId === 'all' || branchId === 'branch-main') return true;
  return canStaffAccessBranch(actor as any, resolveRecordBranchId(branchId));
}

export function createOrUpdateStaffTraining(params: {
  existing?: StaffTrainingRecord | null;
  title: string;
  description: string;
  category: StaffTrainingCategory;
  learningObjectives: string[];
  department: string;
  applicableBranches?: string[];
  trainerUid: string;
  trainerName: string;
  scheduledDate: string;
  completionDeadline: string;
  status?: StaffTrainingStatus;
  linkedPolicyId?: string;
  linkedPolicyCode?: string;
  linkedPolicyVersion?: number;
  approvedMaterialUrls?: string[];
  trainerFeedback?: string;
  branchId: string;
  actor: StaffTrainingActorContext;
  nowIso?: string;
}): StaffTrainingRecord {
  assertTrainingManagerAccess(params.actor, 'create or update staff training courses');

  const title = assertNoPiiOrSecretsInTrainingText(params.title, 'Training Title');
  if (title.length < 4) {
    throw new Error('Training title must be at least 4 characters.');
  }
  const description = assertNoPiiOrSecretsInTrainingText(params.description, 'Training Description');
  if (description.length < 5) {
    throw new Error('Training description must be at least 5 characters.');
  }

  const objectives = (params.learningObjectives || [])
    .map((o) => assertNoPiiOrSecretsInTrainingText(o, 'Learning Objective'))
    .filter(Boolean);

  const trainerFeedback = params.trainerFeedback
    ? assertNoPiiOrSecretsInTrainingText(params.trainerFeedback, 'Trainer Feedback')
    : undefined;

  const nowIso = params.nowIso || new Date().toISOString();
  const branchId = resolveRecordBranchId(params.branchId || params.actor.branchId || DEFAULT_BRANCH_ID);
  const applicableBranches = params.applicableBranches || [branchId];

  if (params.existing) {
    return {
      ...params.existing,
      title,
      description,
      category: params.category,
      learningObjectives: objectives.length > 0 ? objectives : params.existing.learningObjectives,
      department: params.department || params.existing.department,
      applicableBranches,
      trainerUid: params.trainerUid || params.existing.trainerUid,
      trainerName: params.trainerName || params.existing.trainerName,
      scheduledDate: params.scheduledDate || params.existing.scheduledDate,
      completionDeadline: params.completionDeadline || params.existing.completionDeadline,
      status: params.status || params.existing.status,
      linkedPolicyId: params.linkedPolicyId ?? params.existing.linkedPolicyId,
      linkedPolicyCode: params.linkedPolicyCode ?? params.existing.linkedPolicyCode,
      linkedPolicyVersion: params.linkedPolicyVersion ?? params.existing.linkedPolicyVersion,
      approvedMaterialUrls: params.approvedMaterialUrls || params.existing.approvedMaterialUrls,
      trainerFeedback: trainerFeedback ?? params.existing.trainerFeedback,
      branchId,
      updatedAt: nowIso,
    };
  }

  return {
    id: makeId('str'),
    trainingCode: makeCode('TRN'),
    title,
    description,
    category: params.category,
    learningObjectives: objectives.length > 0 ? objectives : ['1. Master clinical and operational procedures.'],
    department: params.department || 'Clinical Care',
    applicableBranches,
    trainerUid: params.trainerUid || params.actor.uid,
    trainerName: params.trainerName || params.actor.name,
    scheduledDate: params.scheduledDate || nowIso.slice(0, 10),
    completionDeadline: params.completionDeadline || nowIso.slice(0, 10),
    status: params.status || 'Scheduled',
    linkedPolicyId: params.linkedPolicyId,
    linkedPolicyCode: params.linkedPolicyCode,
    linkedPolicyVersion: params.linkedPolicyVersion,
    approvedMaterialUrls: params.approvedMaterialUrls || [],
    trainerFeedback,
    branchId,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function assignStaffTrainingRecord(params: {
  training: StaffTrainingRecord;
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  department: string;
  branchId?: string;
  completionDeadline?: string;
  actor: StaffTrainingActorContext;
  nowIso?: string;
}): StaffTrainingAssignmentRecord {
  assertTrainingManagerAccess(params.actor, 'assign training to staff');

  const nowIso = params.nowIso || new Date().toISOString();
  const branchId = resolveRecordBranchId(params.branchId || params.training.branchId);

  return {
    id: makeId('asg'),
    assignmentCode: makeCode('TRA-ASG'),
    trainingId: params.training.id,
    trainingCode: params.training.trainingCode,
    trainingTitle: params.training.title,
    staffUid: params.staffUid,
    staffName: params.staffName,
    staffRole: params.staffRole,
    department: params.department,
    branchId,
    assignedAt: nowIso,
    assignedByUid: params.actor.uid,
    assignedByName: params.actor.name,
    completionDeadline: params.completionDeadline || params.training.completionDeadline,
    status: 'Assigned',
    attendanceRecorded: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function assignStaffTrainingCourse(params: {
  course: StaffTrainingRecord;
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  branchId: string;
  department: string;
  completionDeadline?: string;
  policyAcknowledgementRequired?: boolean;
  actor: StaffTrainingActorContext;
}): StaffTrainingAssignmentRecord {
  const asg = assignStaffTrainingRecord({
    training: params.course,
    staffUid: params.staffUid,
    staffName: params.staffName,
    staffRole: params.staffRole,
    department: params.department,
    branchId: params.branchId,
    completionDeadline: params.completionDeadline,
    actor: params.actor,
  });
  return {
    ...asg,
    policyAcknowledgementRequired: params.policyAcknowledgementRequired ?? true,
    policyAcknowledged: false,
  } as any;
}

export function acknowledgeStaffTrainingPolicy(
  assignment: StaffTrainingAssignmentRecord,
  nowIso = new Date().toISOString()
): StaffTrainingAssignmentRecord {
  return {
    ...assignment,
    policyAcknowledged: true,
    policyAcknowledgedAt: nowIso,
    updatedAt: nowIso,
  } as any;
}

export function recordTrainingAttendanceAndCompletion(params: {
  assignment: StaffTrainingAssignmentRecord;
  attended: boolean;
  completed: boolean;
  completionScore?: number;
  trainerNotes?: string;
  actor: StaffTrainingActorContext;
  nowIso?: string;
}): StaffTrainingAssignmentRecord {
  assertTrainingManagerAccess(params.actor, 'record training attendance and completion');

  const nowIso = params.nowIso || new Date().toISOString();
  const notes = params.trainerNotes
    ? assertNoPiiOrSecretsInTrainingText(params.trainerNotes, 'Trainer Notes')
    : params.assignment.trainerNotes;

  let nextStatus: StaffTrainingAssignmentStatus = params.assignment.status;
  if (params.completed) {
    nextStatus = 'Completed';
  } else if (params.attended) {
    nextStatus = 'In Progress';
  }

  return {
    ...params.assignment,
    status: nextStatus,
    attendanceRecorded: true,
    attendedAt: params.attended ? params.assignment.attendedAt || nowIso : params.assignment.attendedAt,
    completedAt: params.completed ? nowIso : undefined,
    completionScore: params.completionScore !== undefined ? Math.max(0, Math.min(100, params.completionScore)) : params.assignment.completionScore,
    trainerNotes: notes,
    verifiedByUid: params.completed ? params.actor.uid : params.assignment.verifiedByUid,
    verifiedByName: params.completed ? params.actor.name : params.assignment.verifiedByName,
    updatedAt: nowIso,
  };
}

export function recordStaffCompetencyAssessment(params: {
  existing?: StaffCompetencyRecord | null;
  title: string;
  relatedJobRole: StaffRole;
  assessmentCriteria: string[];
  assessmentMethod: string;
  staffUid: string;
  staffName: string;
  department: string;
  branchId: string;
  result: CompetencyResult;
  evidenceReferences?: string;
  feedback: string;
  reassessmentDate?: string;
  actor: StaffTrainingActorContext;
  nowIso?: string;
}): StaffCompetencyRecord {
  assertStaffTrainingViewAccess(params.actor);
  if (params.actor.role !== 'Admin' && params.actor.role !== 'Doctor') {
    throw new Error('Competency assessment guard: decisions must be recorded by authorized human assessors (Admin or Doctor).');
  }

  const title = assertNoPiiOrSecretsInTrainingText(params.title, 'Competency Title');
  const feedback = assertNoPiiOrSecretsInTrainingText(params.feedback, 'Assessment Feedback');
  const criteria = (params.assessmentCriteria || [])
    .map((c) => assertNoPiiOrSecretsInTrainingText(c, 'Assessment Criterion'))
    .filter(Boolean);

  const nowIso = params.nowIso || new Date().toISOString();
  const branchId = resolveRecordBranchId(params.branchId || params.actor.branchId || DEFAULT_BRANCH_ID);

  const newHistoryEntry: StaffCompetencyHistoryEntry = {
    result: params.result,
    date: nowIso.slice(0, 10),
    assessorUid: params.actor.uid,
    assessorName: params.actor.name,
    feedback,
  };

  if (params.existing) {
    return {
      ...params.existing,
      title,
      relatedJobRole: params.relatedJobRole,
      assessmentCriteria: criteria.length > 0 ? criteria : params.existing.assessmentCriteria,
      assessmentMethod: params.assessmentMethod || params.existing.assessmentMethod,
      result: params.result,
      evidenceReferences: params.evidenceReferences ?? params.existing.evidenceReferences,
      feedback,
      reassessmentDate: params.reassessmentDate,
      history: [newHistoryEntry, ...params.existing.history],
      updatedAt: nowIso,
    };
  }

  return {
    id: makeId('cmp'),
    competencyCode: makeCode('CMP'),
    title,
    relatedJobRole: params.relatedJobRole,
    assessmentCriteria: criteria.length > 0 ? criteria : ['Core clinical competency verification'],
    assessmentMethod: params.assessmentMethod || 'Practical Observation & Written Assessment',
    staffUid: params.staffUid,
    staffName: params.staffName,
    department: params.department,
    branchId,
    assessorUid: params.actor.uid,
    assessorName: params.actor.name,
    assessorRole: params.actor.role as StaffRole,
    assessmentDate: nowIso.slice(0, 10),
    result: params.result,
    evidenceReferences: params.evidenceReferences || 'Internal Training Record #TRN',
    feedback,
    reassessmentDate: params.reassessmentDate,
    history: [newHistoryEntry],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function issueInternalTrainingCertificate(params: {
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  department: string;
  branchId?: string;
  training: StaffTrainingRecord;
  validityMonths?: number;
  actor: StaffTrainingActorContext;
  nowIso?: string;
}): InternalTrainingCertificateRecord {
  assertTrainingManagerAccess(params.actor, 'issue internal training certificates');

  const nowIso = params.nowIso || new Date().toISOString();
  const validityMonths = params.validityMonths || 12;
  const expiryDate = new Date(Date.now() + validityMonths * 30 * 86400000).toISOString().slice(0, 10);
  const branchId = resolveRecordBranchId(params.branchId || params.training.branchId);

  return {
    id: makeId('crt'),
    certificateCode: makeCode('CRT'),
    staffUid: params.staffUid,
    staffName: params.staffName,
    staffRole: params.staffRole,
    department: params.department,
    branchId,
    trainingId: params.training.id,
    trainingCode: params.training.trainingCode,
    trainingTitle: params.training.title,
    completionDate: nowIso.slice(0, 10),
    issuingAuthority: `SmartCare Clinic HR & Training (${params.actor.name})`,
    validityMonths,
    renewalDueDate: expiryDate,
    status: 'Active',
    certificateDisclaimer: STAFF_TRAINING_DISCLOSURES.internalCertificateNotice,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function computeStaffTrainingDashboardSummary(params: {
  branchScope: string;
  branches: ClinicBranch[];
  trainings: StaffTrainingRecord[];
  assignments: StaffTrainingAssignmentRecord[];
  competencies: StaffCompetencyRecord[];
  certificates: InternalTrainingCertificateRecord[];
  nowIso?: string;
}) {
  const nowIso = params.nowIso || new Date().toISOString();
  const branchScope = params.branchScope || 'all';

  const matchesScope = (bid: string) =>
    branchScope === 'all' || bid === 'all' || resolveRecordBranchId(bid) === branchScope;

  const scopedTrainings = params.trainings.filter((t) => matchesScope(t.branchId) || t.applicableBranches.includes('all') || t.applicableBranches.includes(branchScope));
  const scopedAssignments = params.assignments.filter((a) => matchesScope(a.branchId));
  const scopedCompetencies = params.competencies.filter((c) => matchesScope(c.branchId));
  const scopedCertificates = params.certificates.filter((crt) => {
    const matchingStaff = scopedAssignments.find((a) => a.staffUid === crt.staffUid);
    return matchingStaff ? matchesScope(matchingStaff.branchId) : true;
  });

  const totalAssigned = scopedAssignments.length;
  const completedAssignments = scopedAssignments.filter((a) => a.status === 'Completed').length;
  const overdueAssignments = scopedAssignments.filter(
    (a) => a.status !== 'Completed' && a.completionDeadline < nowIso.slice(0, 10)
  ).length;

  const competentCount = scopedCompetencies.filter((c) => c.result === 'Competent').length;
  const furtherTrainingRequiredCount = scopedCompetencies.filter(
    (c) => c.result === 'Further Training Required' || c.result === 'Reassessment Pending'
  ).length;

  const activeCertificatesCount = scopedCertificates.filter((crt) => crt.status === 'Active').length;
  const renewalsDueCount = scopedCertificates.filter(
    (crt) => crt.renewalDueDate && crt.renewalDueDate <= new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  ).length;

  const deptMap = new Map<string, { total: number; completed: number }>();
  scopedAssignments.forEach((a) => {
    const dept = a.department || 'General';
    const entry = deptMap.get(dept) || { total: 0, completed: 0 };
    entry.total += 1;
    if (a.status === 'Completed') entry.completed += 1;
    deptMap.set(dept, entry);
  });

  const departmentCompletionTrends = Array.from(deptMap.entries()).map(([department, stats]) => ({
    department,
    totalAssigned: stats.total,
    completedCount: stats.completed,
    completionPercentage: stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0,
  }));

  const branchIds =
    branchScope !== 'all'
      ? [branchScope]
      : params.branches.length > 0
        ? params.branches.map((b) => b.id)
        : [DEFAULT_BRANCH_ID];

  const branchSummaryRows = branchIds.map((bid) => {
    const branchAsgs = scopedAssignments.filter((a) => a.branchId === bid);
    const branchComps = scopedCompetencies.filter((c) => c.branchId === bid);
    const totalAsg = branchAsgs.length;
    const compAsg = branchAsgs.filter((a) => a.status === 'Completed').length;
    return {
      branchId: bid,
      totalTrainings: scopedTrainings.length,
      totalAssigned: totalAsg,
      completedCount: compAsg,
      competentStaffCount: branchComps.filter((c) => c.result === 'Competent').length,
      completionRate: totalAsg > 0 ? Math.round((compAsg / totalAsg) * 100) : 0,
    };
  });

  return {
    branchScope,
    totalTrainingsCount: scopedTrainings.length,
    scheduledTrainingsCount: scopedTrainings.filter((t) => t.status === 'Scheduled' || t.status === 'In Progress').length,
    totalAssignmentsCount: totalAssigned,
    completedAssignmentsCount: completedAssignments,
    overdueAssignmentsCount: overdueAssignments,
    totalCompetenciesAssessedCount: scopedCompetencies.length,
    competentCount,
    furtherTrainingRequiredCount,
    activeCertificatesCount,
    renewalsDueCount,
    departmentCompletionTrends,
    branchSummaryRows,
    disclosures: {
      internalCertificateNotice: STAFF_TRAINING_DISCLOSURES.internalCertificateNotice,
      competencyAssessmentNotice: STAFF_TRAINING_DISCLOSURES.competencyAssessmentNotice,
      policyAcknowledgementSeparationNotice: STAFF_TRAINING_DISCLOSURES.policyAcknowledgementSeparationNotice,
    },
  };
}

export type StaffTrainingDashboardSummary = ReturnType<typeof computeStaffTrainingDashboardSummary>;

