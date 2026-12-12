/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AppNotification,
  OccupationalDocumentVerificationStatus,
  OccupationalFitnessStatus,
  OccupationalHealthAssessmentStatus,
  OccupationalHealthAssessmentType,
  OccupationalHealthConfidentialRecord,
  OccupationalHealthHistoryEntry,
  OccupationalHealthRecord,
  OccupationalWorkRestrictionType,
  RolePermissionsMatrix,
  SafetyInspectionAreaType,
  SafetyInspectionChecklistItem,
  SafetyInspectionHistoryEntry,
  SafetyInspectionRiskLevel,
  SafetyInspectionStatus,
  ShiftSwapRequestRecord,
  StaffAttendanceRecord,
  StaffDutySchedule,
  StaffLeaveRequest,
  StaffMember,
  StaffRole,
  StaffWellnessDashboardSummary,
  StaffWellnessParticipationRecord,
  StaffWellnessProgramRecord,
  StaffWellnessSupportRequestRecord,
  StaffWorkloadAwarenessSummary,
  StaffWorkloadWarningItem,
  WellnessEnergyBand,
  WellnessProgramCategory,
  WellnessProgramStatus,
  WellnessSupportHistoryEntry,
  WellnessSupportRequestCategory,
  WellnessSupportRequestStatus,
  WellnessWorkloadFeel,
  WorkforceShiftRecord,
  WorkloadFatiguePolicyConfig,
  WorkplaceExposureCategory,
  WorkplaceExposureFollowUpStatus,
  WorkplaceExposureHistoryEntry,
  WorkplaceExposureIncidentRecord,
  WorkplaceSafetyInspectionRecord,
} from '../types/clinic';
import { canStaffAccessBranch, DEFAULT_BRANCH_ID, resolveRecordBranchId } from './branchIsolation';
import { createStaffWellnessNotification, shouldSuppressDuplicateNotification } from './notifications';
import { buildReportCsvContent } from './reportExporter';
import { SECRET_PATTERNS } from './securityOperations';
import { addDaysToIsoDate, computeShiftDurationHours, getShiftAbsoluteInterval } from './staffScheduling';

export interface StaffWellnessActorContext {
  uid: string;
  name: string;
  role: StaffRole | 'Patient';
  status?: string;
  branchId?: string;
  branchIds?: string[];
  department?: string;
  occupationalHealthAuthorized?: boolean;
  safetyOfficerAuthorized?: boolean;
}

export const STAFF_WELLNESS_DISCLOSURES = {
  voluntaryParticipationNotice:
    'Voluntary Programme Notice: Participation in clinic wellness programmes and optional wellbeing check-ins is strictly voluntary. Declining or withdrawing never triggers attendance penalties, appraisal deductions, or punitive action.',
  nonSurveillanceNotice:
    'Non-Surveillance Safeguard: Wellness resources and support requests exist strictly for employee support. SmartCare does not track private lifestyle telemetry or perform automated psychological scoring.',
  occupationalHealthPrivacyNotice:
    'Occupational Health Privacy Guard: Administrative fitness-for-duty and restriction statuses are strictly isolated from confidential occupational health clinical notes. Admin/HR and ordinary managers never receive confidential medical details.',
  humanMedicalApprovalNotice:
    'Human Professional Decision Notice: Fitness-for-duty evaluations, work restrictions, and post-exposure reviews may only be entered and approved by an authorized qualified Occupational Health Professional. Software timers or workload alerts never auto-approve fitness.',
  exposureProtocolNotice:
    'Clinic Protocol Instruction: Follow the clinic approved emergency, post-exposure prophylaxis (PEP), and occupational health protocols immediately. This software workflow never issues automated clinical diagnoses or treatment advice.',
  nonCertificationInspectionNotice:
    'Operational Inspection Notice: Completing a workplace safety inspection checklist records internal clinic observations and corrective follow-ups only; it does NOT claim statutory audit certification or government compliance.',
  workloadOperationalNotice:
    'Operational Awareness Notice: Shift-rest and workload indicators summarize scheduled roster hours from existing Scheduling & Attendance data (read-only). They are operational advisories, NOT medical diagnoses or automatic roster mutations.',
} as const;

export const WELLNESS_PROGRAM_CATEGORIES: WellnessProgramCategory[] = [
  'Voluntary Programme',
  'General Wellbeing Resource',
  'Ergonomics & Rest Guide',
  'Peer Support Session',
  'Wellness Announcement',
];

export const OCCUPATIONAL_ASSESSMENT_TYPES: OccupationalHealthAssessmentType[] = [
  'Post-Exposure Review',
  'Fitness-for-Duty Administrative Status',
  'Immunization / Screening Status',
  'Work Restriction Review',
  'Scheduled Follow-Up',
];

export const OCCUPATIONAL_FITNESS_STATUSES: OccupationalFitnessStatus[] = [
  'Not Assessed',
  'Pending OH Review',
  'Fit for Duty',
  'Fit with Temporary Restriction',
  'Temporarily Restricted',
];

export const OCCUPATIONAL_RESTRICTION_TYPES: OccupationalWorkRestrictionType[] = [
  'None',
  'Temporary Light Duty',
  'Avoid Heavy Lifting',
  'No Sterile / Sharps Duty Pending Review',
  'Modified Shift Pattern',
  'Other Authorized Restriction',
];

export const WORKPLACE_EXPOSURE_CATEGORIES: WorkplaceExposureCategory[] = [
  'Needlestick / Sharps Exposure',
  'Blood / Body-Fluid Exposure',
  'Chemical Exposure',
  'Workplace Injury',
  'Infection-Control Exposure',
  'Equipment-Related Safety Incident',
  'Other Workplace Hazard',
];

export const SAFETY_INSPECTION_AREA_TYPES: SafetyInspectionAreaType[] = [
  'Clinical Work Areas',
  'Pharmacy',
  'Laboratory',
  'Radiology',
  'Reception & Waiting Areas',
  'Storage & Utility Areas',
  'Staff Facilities',
];

export const WELLNESS_SUPPORT_CATEGORIES: WellnessSupportRequestCategory[] = [
  'Fatigue / Workload Concern',
  'Schedule & Rest Support',
  'Workplace Ergonomics',
  'Workplace Safety Hazard',
  'Wellbeing Support Request',
  'Confidential OH Callback Request',
];

export const DEFAULT_INSPECTION_CHECKLIST_TEMPLATES: Record<
  SafetyInspectionAreaType,
  Array<{ itemTitle: string; category: string }>
> = {
  'Clinical Work Areas': [
    { itemTitle: 'Sharps containers <3/4 full, mounted & puncture-proof', category: 'Sharps & Biohazard' },
    { itemTitle: 'Spill kit and eyewash station unobstructed and stocked', category: 'Exposure Readiness' },
    { itemTitle: 'PPE gloves, masks, and gowns accessible at point of care', category: 'PPE Availability' },
    { itemTitle: 'Walkways and clinical egress clear of trip/cord hazards', category: 'Physical Safety' },
  ],
  Pharmacy: [
    { itemTitle: 'Cytotoxic / hazardous medication handling PPE available', category: 'Chemical & Handling' },
    { itemTitle: 'Step stools, shelving stability & heavy-box lifting clearance', category: 'Ergonomics' },
    { itemTitle: 'Cold-chain & dispensary electrical outlets unobstructed', category: 'Electrical Safety' },
  ],
  Laboratory: [
    { itemTitle: 'Biosafety cabinet / fume hood airflow indicator within range', category: 'Containment' },
    { itemTitle: 'Chemical SDS binder accessible and reagents properly labeled', category: 'Chemical Safety' },
    { itemTitle: 'Centrifuge interlocks and sharps disposal bins verified', category: 'Equipment & Sharps' },
  ],
  Radiology: [
    { itemTitle: 'Lead aprons / thyroid shields inspected for integrity', category: 'Radiation Shielding' },
    { itemTitle: 'Warning signage & door interlock operational check', category: 'Access & Signage' },
    { itemTitle: 'Patient transfer & ergonomic lift aids clear', category: 'Ergonomics' },
  ],
  'Reception & Waiting Areas': [
    { itemTitle: 'Desk ergonomics, glare control & seating posture checked', category: 'Ergonomics' },
    { itemTitle: 'Emergency exit routes & panic/escalation bell accessible', category: 'Egress & Security' },
    { itemTitle: 'Flooring dry with anti-slip mats at entrance', category: 'Slip & Fall Prevention' },
  ],
  'Storage & Utility Areas': [
    { itemTitle: 'Chemical/disinfectant containers upright with secondary containment', category: 'Chemical Storage' },
    { itemTitle: 'Fire extinguisher clearance (1m) & heavy items stored waist-low', category: 'Fire & Lifting' },
    { itemTitle: 'Biomedical waste temporary holding area locked and ventilated', category: 'Waste Segregation' },
  ],
  'Staff Facilities': [
    { itemTitle: 'Safe drinking water, rest seating & break space clean', category: 'Staff Welfare' },
    { itemTitle: 'Handwashing sink, soap & clean towel supply verified', category: 'Hygiene' },
    { itemTitle: 'Lighting, ventilation and emergency contact notice posted', category: 'Environment' },
  ],
};

export const DEFAULT_WORKLOAD_FATIGUE_POLICY: WorkloadFatiguePolicyConfig = {
  id: 'default-workload-policy',
  maxConsecutiveShiftDays: 5,
  minRestHoursBetweenShifts: 10,
  maxWeeklyScheduledHours: 48,
  maxOvernightShiftsPerWeek: 3,
  operationalAwarenessNotice: STAFF_WELLNESS_DISCLOSURES.workloadOperationalNotice,
  updatedByUid: 'user-admin',
  updatedByName: 'Clinic Admin',
  updatedAt: '2026-03-01T09:00:00.000Z',
};

const PATIENT_PII_PATTERNS: RegExp[] = [
  /\bpatient\s+(?:id|name|phone|contact|aadhaar|ssn)\s*[:=]?\s*\w+/i,
  /\bpatient\s*[:#-]\s*\w+/i,
  /\bmrn\s*[:#-]?\s*\d+/i,
  /\baadhaar\b/i,
  /\bpan\s*card\b/i,
  /\bssn\b/i,
  /\bsc-\d{4}-\d{3,}/i,
  /\bchief\s*complaint\s*:/i,
  /\b[Pp]atient\s+(?!(?:Safety|Privacy|Care|Communication|Rights|Consent|Education|Satisfaction|Experience|Portal|Dignity|Advocacy|Journey|Feedback|Relations|Records|Management|Area|Transfer|Waiting)\b)[A-Z][a-z]{2,}\s+[A-Z][a-z]{2,}\b/,
];

// Prevent unnecessary medical histories, diagnoses, and prescriptions inside general wellness / admin OH / inspection / notification texts
const UNNECESSARY_MEDICAL_HISTORY_PATTERNS: RegExp[] = [
  /\bdiagnosis\s*[:=]\s*[a-z]/i,
  /\bicd-?10\s*[:=]?\s*[a-z]\d+/i,
  /\bprescription\s*(?:#|rx|order)\s*[:=]?\s*\w+/i,
  /\bmedical\s+history\s*:\s*\w+/i,
  /\bprescribed\s+(?:amoxicillin|ibuprofen|metformin|atorvastatin|paracetamol|azithromycin|ciprofloxacin)\b/i,
  /\bblood\s+pressure\s*[:=]\s*\d{2,3}\/\d{2,3}/i,
];

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function makeCode(prefix: string): string {
  const year = new Date().getUTCFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${year}-${rand}`;
}

export function sanitizeWellnessText(
  text: string | undefined,
  fieldLabel = 'Wellness Field',
  options?: { allowProtocolText?: boolean; maxLen?: number }
): string {
  const maxLen = options?.maxLen ?? 1200;
  const clean = String(text || '').replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen);
  if (!clean) return '';
  if (PATIENT_PII_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Privacy safeguard: "${fieldLabel}" must not contain patient clinical PII or identifiers.`
    );
  }
  if (!options?.allowProtocolText && UNNECESSARY_MEDICAL_HISTORY_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Occupational health privacy safeguard: "${fieldLabel}" must not store unnecessary diagnoses, prescriptions, or detailed personal medical histories.`
    );
  }
  if (SECRET_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Security safeguard: "${fieldLabel}" must not contain raw passwords, API keys, or tokens.`
    );
  }
  return clean;
}

export function validatePrivateOhDocumentRef(ref: string | undefined): string | undefined {
  if (!ref) return undefined;
  const clean = ref.trim();
  if (!clean) return undefined;
  const lower = clean.toLowerCase();
  if (
    lower.startsWith('http://') ||
    lower.startsWith('https://') ||
    lower.startsWith('data:') ||
    lower.startsWith('javascript:') ||
    lower.startsWith('blob:')
  ) {
    throw new Error(
      'Security safeguard: Public or inline URLs are prohibited for occupational health documents. Use private clinic storage keys (e.g., private/occupational-health/...).'
    );
  }
  if (clean.includes('..') || clean.startsWith('/') || clean.length > 256) {
    throw new Error('Invalid private document storage reference (path traversal or length exceeded).');
  }
  if (
    !clean.startsWith('private/') &&
    !clean.startsWith('clinic-docs/') &&
    !clean.startsWith('doc_')
  ) {
    throw new Error(
      'Invalid attachment key: Occupational health documents must use clinic private storage keys (private/..., clinic-docs/..., or doc_...).'
    );
  }
  return clean;
}

// ============================================================================
// AUTHORIZATION & LEAST-PRIVILEGE GUARDS
// ============================================================================

export function assertStaffWellnessActor(actor?: StaffWellnessActorContext | null): void {
  if (!actor || !actor.uid) {
    throw new Error('Authentication required for Staff Wellness & Workplace Safety module.');
  }
  if (actor.role === 'Patient') {
    throw new Error('Access denied: Patient Portal accounts have zero access to staff wellness or safety records.');
  }
  if (actor.status && actor.status !== 'active') {
    throw new Error('Access denied: Inactive or suspended accounts cannot access staff wellness or safety workflows.');
  }
}

export function isOccupationalHealthProfessional(
  actor?: StaffWellnessActorContext | null,
  targetBranchId?: string
): boolean {
  if (!actor || !actor.uid || actor.role === 'Patient' || (actor.status && actor.status !== 'active')) {
    return false;
  }
  // Never grant OH clinical access to Admin/HR/Receptionist/Pharmacist/Accountant by default;
  // requires explicit occupationalHealthAuthorized capability flag and qualified clinical/OH role.
  if (!actor.occupationalHealthAuthorized) return false;
  if (actor.role !== 'Doctor' && actor.role !== 'Admin') {
    // Only qualified Doctors or explicitly authorized OH Admins hold clinical OH clearance;
    // Note: in SmartCare defaults, Clinic Admin does NOT have occupationalHealthAuthorized=true.
    return false;
  }
  if (
    targetBranchId &&
    actor.role !== 'Admin' &&
    !canStaffAccessBranch(
      { role: actor.role as StaffRole, branchId: actor.branchId, branchIds: actor.branchIds },
      resolveRecordBranchId(targetBranchId)
    )
  ) {
    return false;
  }
  return true;
}

export function isSafetyOfficer(
  actor?: StaffWellnessActorContext | null,
  targetBranchId?: string
): boolean {
  if (!actor || !actor.uid || actor.role === 'Patient' || (actor.status && actor.status !== 'active')) {
    return false;
  }
  const hasSafetyAuth = actor.role === 'Admin' || Boolean(actor.safetyOfficerAuthorized);
  if (!hasSafetyAuth) return false;
  if (
    targetBranchId &&
    actor.role !== 'Admin' &&
    !canStaffAccessBranch(
      { role: actor.role as StaffRole, branchId: actor.branchId, branchIds: actor.branchIds },
      resolveRecordBranchId(targetBranchId)
    )
  ) {
    return false;
  }
  return true;
}

export function canManageWellnessPrograms(
  actor?: StaffWellnessActorContext | null,
  rolePermissions?: RolePermissionsMatrix
): boolean {
  if (!actor || actor.role === 'Patient' || (actor.status && actor.status !== 'active')) return false;
  if (rolePermissions && !rolePermissions[actor.role as StaffRole]?.staffWellness?.create) {
    return false;
  }
  return actor.role === 'Admin' || Boolean(actor.occupationalHealthAuthorized) || Boolean(actor.safetyOfficerAuthorized);
}

export function canViewOccupationalHealthAdminRecord(
  actor: StaffWellnessActorContext | null | undefined,
  record: OccupationalHealthRecord
): boolean {
  if (!actor || !actor.uid || actor.role === 'Patient' || (actor.status && actor.status !== 'active')) {
    return false;
  }
  if (actor.uid === record.staffUid) return true;
  if (isOccupationalHealthProfessional(actor, record.branchId)) return true;
  // Admin/HR sees administrative fitness/restriction status ONLY (never confidential records)
  if (actor.role === 'Admin') return true;
  return false;
}

export function canViewConfidentialOccupationalHealth(
  actor: StaffWellnessActorContext | null | undefined,
  record: Pick<OccupationalHealthRecord, 'staffUid' | 'branchId' | 'assignedOhReviewerUid'>
): boolean {
  if (!actor || !actor.uid || actor.role === 'Patient' || (actor.status && actor.status !== 'active')) {
    return false;
  }
  // Strictly reserved for authorized Occupational Health Professionals within branch scope.
  // Admin/HR without explicit occupationalHealthAuthorized flag is strictly DENIED.
  return isOccupationalHealthProfessional(actor, record.branchId);
}

export function redactOccupationalHealthForViewer(params: {
  adminRecord: OccupationalHealthRecord;
  confidentialRecord?: OccupationalHealthConfidentialRecord | null;
  actor: StaffWellnessActorContext;
}): {
  adminRecord: OccupationalHealthRecord | null;
  confidentialRecord: OccupationalHealthConfidentialRecord | null;
} {
  if (!canViewOccupationalHealthAdminRecord(params.actor, params.adminRecord)) {
    return { adminRecord: null, confidentialRecord: null };
  }
  const canSeeConfidential = canViewConfidentialOccupationalHealth(params.actor, params.adminRecord);
  const adminClone: OccupationalHealthRecord = {
    ...params.adminRecord,
    // Hide private document storage key from Admin/HR unless they are OH-authorized or the record holder
    privateDocumentKey:
      canSeeConfidential || params.actor.uid === params.adminRecord.staffUid
        ? params.adminRecord.privateDocumentKey
        : undefined,
  };
  return {
    adminRecord: adminClone,
    confidentialRecord: canSeeConfidential && params.confidentialRecord
      ? { ...params.confidentialRecord }
      : null,
  };
}

// ============================================================================
// 1. VOLUNTARY WELLNESS PROGRAMMES & CHECK-INS
// ============================================================================

export function createWellnessProgram(params: {
  title: string;
  category: WellnessProgramCategory;
  description: string;
  resourceGuidance: string;
  internalKbDocRef?: string;
  branchScopeIds?: string[];
  department?: string;
  scheduleLabel?: string;
  initialStatus?: WellnessProgramStatus;
  actor: StaffWellnessActorContext;
  rolePermissions?: RolePermissionsMatrix;
  nowIso?: string;
}): StaffWellnessProgramRecord {
  assertStaffWellnessActor(params.actor);
  if (!canManageWellnessPrograms(params.actor, params.rolePermissions)) {
    throw new Error('Access denied: Only Admin, Safety Officers, or Occupational Health leads may publish wellness programmes.');
  }

  const title = sanitizeWellnessText(params.title, 'Programme Title', { maxLen: 160 });
  if (title.length < 4) throw new Error('Programme title must be at least 4 characters.');
  const description = sanitizeWellnessText(params.description, 'Programme Description', { maxLen: 800 });
  if (description.length < 8) throw new Error('Programme description must be at least 8 characters.');
  const resourceGuidance = sanitizeWellnessText(params.resourceGuidance, 'Resource Guidance', { maxLen: 1200 });

  const nowIso = params.nowIso || new Date().toISOString();
  const branchScopeIds = (params.branchScopeIds || [])
    .map((b) => b.trim())
    .filter(Boolean);

  return {
    id: makeId('wprg'),
    programCode: makeCode('WEL'),
    title,
    category: params.category,
    description,
    resourceGuidance: resourceGuidance || 'Voluntary clinic staff wellbeing resource.',
    internalKbDocRef: params.internalKbDocRef?.trim() || undefined,
    branchScopeIds,
    department: params.department ? sanitizeWellnessText(params.department, 'Department', { maxLen: 100 }) : undefined,
    scheduleLabel: params.scheduleLabel ? sanitizeWellnessText(params.scheduleLabel, 'Schedule Label', { maxLen: 100 }) : undefined,
    status: params.initialStatus || 'Active',
    voluntaryParticipationNotice: STAFF_WELLNESS_DISCLOSURES.voluntaryParticipationNotice,
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function participateOrWithdrawWellnessProgram(params: {
  program: StaffWellnessProgramRecord;
  existing?: StaffWellnessParticipationRecord;
  action: 'enroll' | 'decline' | 'withdraw';
  actor: StaffWellnessActorContext;
  nowIso?: string;
}): StaffWellnessParticipationRecord {
  assertStaffWellnessActor(params.actor);
  if (params.program.status !== 'Active') {
    throw new Error('Only active wellness programmes accept enrollment or withdrawal updates.');
  }
  const branchId = resolveRecordBranchId(params.actor.branchId || DEFAULT_BRANCH_ID);
  if (
    params.program.branchScopeIds.length > 0 &&
    params.actor.role !== 'Admin' &&
    !params.program.branchScopeIds.includes(branchId)
  ) {
    throw new Error('Branch isolation: This wellness programme is scoped to another clinic branch.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const deterministicId = `${params.program.id}__${params.actor.uid}`;

  return {
    id: params.existing?.id || deterministicId,
    programId: params.program.id,
    programCode: params.program.programCode,
    programTitle: params.program.title,
    staffUid: params.actor.uid,
    staffName: params.actor.name,
    staffRole: params.actor.role as StaffRole,
    branchId,
    department: params.actor.department || 'General',
    recordType: 'Program Enrollment',
    participating: params.action === 'enroll',
    declinedExplicitly: params.action === 'decline',
    withdrawnAt: params.action === 'withdraw' ? nowIso : undefined,
    createdAt: params.existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };
}

export function submitOptionalWellnessCheckIn(params: {
  energyBand: WellnessEnergyBand;
  workloadFeel: WellnessWorkloadFeel;
  restedBeforeShift: boolean;
  nonSensitiveNote?: string;
  checkedInDate?: string;
  actor: StaffWellnessActorContext;
  nowIso?: string;
}): StaffWellnessParticipationRecord {
  assertStaffWellnessActor(params.actor);
  const nowIso = params.nowIso || new Date().toISOString();
  const checkedInDate = params.checkedInDate || nowIso.slice(0, 10);
  const nonSensitiveNote = params.nonSensitiveNote
    ? sanitizeWellnessText(params.nonSensitiveNote, 'Check-In Note', { maxLen: 240 })
    : undefined;
  const branchId = resolveRecordBranchId(params.actor.branchId || DEFAULT_BRANCH_ID);

  return {
    id: `chk_${params.actor.uid}_${checkedInDate}`,
    programId: 'optional-checkin',
    programCode: 'CHK-VOLUNTARY',
    programTitle: 'Optional Daily Wellbeing Check-In',
    staffUid: params.actor.uid,
    staffName: params.actor.name,
    staffRole: params.actor.role as StaffRole,
    branchId,
    department: params.actor.department || 'General',
    recordType: 'Optional Check-In',
    participating: true,
    energyBand: params.energyBand,
    workloadFeel: params.workloadFeel,
    restedBeforeShift: params.restedBeforeShift,
    nonSensitiveNote,
    checkedInDate,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function computeAggregateWellnessStats(params: {
  programs: StaffWellnessProgramRecord[];
  participations: StaffWellnessParticipationRecord[];
  branchFilter?: string;
}): {
  activeProgramsCount: number;
  enrolledParticipantsCount: number;
  declinedOrWithdrawnCount: number;
  optionalCheckInsCount: number;
  restedPercentage: number | null;
  energyDistribution: Record<WellnessEnergyBand, number>;
} {
  const filteredParticipations = params.participations.filter(
    (p) => !params.branchFilter || params.branchFilter === 'all' || p.branchId === params.branchFilter
  );
  const activeProgramsCount = params.programs.filter(
    (p) =>
      p.status === 'Active' &&
      (!params.branchFilter ||
        params.branchFilter === 'all' ||
        p.branchScopeIds.length === 0 ||
        p.branchScopeIds.includes(params.branchFilter))
  ).length;

  const enrollments = filteredParticipations.filter((p) => p.recordType === 'Program Enrollment');
  const enrolledParticipantsCount = enrollments.filter((p) => p.participating).length;
  const declinedOrWithdrawnCount = enrollments.filter((p) => !p.participating).length;

  const checkIns = filteredParticipations.filter((p) => p.recordType === 'Optional Check-In');
  const restedCount = checkIns.filter((c) => c.restedBeforeShift === true).length;

  const energyDistribution: Record<WellnessEnergyBand, number> = {
    Energized: 0,
    Balanced: 0,
    Stretched: 0,
    'Need Break': 0,
  };
  for (const c of checkIns) {
    if (c.energyBand) {
      energyDistribution[c.energyBand] += 1;
    }
  }

  return {
    activeProgramsCount,
    enrolledParticipantsCount,
    declinedOrWithdrawnCount,
    optionalCheckInsCount: checkIns.length,
    restedPercentage: checkIns.length > 0 ? Math.round((restedCount / checkIns.length) * 100) : null,
    energyDistribution,
  };
}

// ============================================================================
// 2. OCCUPATIONAL HEALTH ADMINISTRATION & CONFIDENTIALITY SPLIT
// ============================================================================

export function createOccupationalHealthAdminRecord(params: {
  targetStaff: StaffMember;
  assessmentType: OccupationalHealthAssessmentType;
  exposureIncidentId?: string;
  exposureIncidentRef?: string;
  assignedOhReviewerUid?: string;
  assignedOhReviewerName?: string;
  followUpDueDate?: string;
  privateDocumentKey?: string;
  privateDocumentFileName?: string;
  nonMedicalSummary?: string;
  actor: StaffWellnessActorContext;
  nowIso?: string;
}): OccupationalHealthRecord {
  assertStaffWellnessActor(params.actor);
  const branchId = resolveRecordBranchId(params.targetStaff.branchId || params.actor.branchId || DEFAULT_BRANCH_ID);
  const isAuthorizedCreator =
    params.actor.role === 'Admin' || isOccupationalHealthProfessional(params.actor, branchId);
  if (!isAuthorizedCreator) {
    throw new Error(
      'Access denied: Only Clinic Admin/HR or an authorized Occupational Health Professional may create occupational health tracking records.'
    );
  }

  const targetUid = params.targetStaff.uid || params.targetStaff.id;
  if (targetUid === params.actor.uid && !isOccupationalHealthProfessional(params.actor)) {
    throw new Error('Cannot self-create administrative fitness approvals.');
  }

  const privateDocumentKey = validatePrivateOhDocumentRef(params.privateDocumentKey);
  const summary = sanitizeWellnessText(
    params.nonMedicalSummary || `Occupational health tracking initiated for ${params.assessmentType}.`,
    'Non-Medical Summary',
    { maxLen: 400 }
  );

  const nowIso = params.nowIso || new Date().toISOString();
  const initialStatus: OccupationalHealthAssessmentStatus = params.assignedOhReviewerUid
    ? 'Scheduled'
    : 'Pending Assignment';

  const historyEntry: OccupationalHealthHistoryEntry = {
    id: makeId('ohh'),
    timestamp: nowIso,
    action: 'Created Administrative OH Record',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    newStatus: initialStatus,
    nonMedicalSummary: summary,
  };

  return {
    id: makeId('ohr'),
    recordCode: makeCode('OHR'),
    staffId: params.targetStaff.id,
    staffUid: targetUid,
    staffName: params.targetStaff.name,
    staffRole: params.targetStaff.role,
    department: params.targetStaff.department,
    branchId,
    assessmentType: params.assessmentType,
    assessmentStatus: initialStatus,
    // Never automatically set fitness decisions on creation
    fitnessForDutyStatus: 'Pending OH Review',
    workRestrictionStatus: 'None',
    followUpDueDate: params.followUpDueDate || undefined,
    documentVerificationStatus: privateDocumentKey ? 'Pending Verification' : 'Unverified',
    privateDocumentKey,
    privateDocumentFileName: params.privateDocumentFileName
      ? sanitizeWellnessText(params.privateDocumentFileName, 'Document Filename', { maxLen: 120 })
      : undefined,
    exposureIncidentId: params.exposureIncidentId,
    exposureIncidentRef: params.exposureIncidentRef,
    assignedOhReviewerUid: params.assignedOhReviewerUid,
    assignedOhReviewerName: params.assignedOhReviewerName,
    humanApprovalNotice: STAFF_WELLNESS_DISCLOSURES.humanMedicalApprovalNotice,
    lockVersion: 1,
    history: [historyEntry],
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function recordOccupationalHealthClinicalAssessment(params: {
  adminRecord: OccupationalHealthRecord;
  existingConfidential?: OccupationalHealthConfidentialRecord | null;
  fitnessForDutyStatus: OccupationalFitnessStatus;
  workRestrictionStatus: OccupationalWorkRestrictionType;
  workRestrictionReviewDate?: string;
  followUpDueDate?: string;
  documentVerificationStatus: OccupationalDocumentVerificationStatus;
  assessmentStatus: OccupationalHealthAssessmentStatus;
  confidentialAssessmentSummary: string;
  restrictedProtocolGuidance: string;
  supportingDocumentRef?: string;
  supportingDocumentFileName?: string;
  approveDecision: boolean;
  expectedLockVersion?: number;
  actor: StaffWellnessActorContext;
  nowIso?: string;
}): {
  updatedAdminRecord: OccupationalHealthRecord;
  confidentialRecord: OccupationalHealthConfidentialRecord;
} {
  assertStaffWellnessActor(params.actor);
  if (!isOccupationalHealthProfessional(params.actor, params.adminRecord.branchId)) {
    throw new Error(
      'Access denied: Only an explicitly authorized qualified Occupational Health Professional may enter or approve occupational health assessments.'
    );
  }
  if (params.actor.uid === params.adminRecord.staffUid) {
    throw new Error(
      'Separation of duties: An Occupational Health Professional cannot assess or approve their own occupational health record.'
    );
  }
  if (
    typeof params.expectedLockVersion === 'number' &&
    params.adminRecord.lockVersion !== params.expectedLockVersion
  ) {
    throw new Error(
      `Concurrent modification conflict on ${params.adminRecord.recordCode}. Refresh before saving assessment.`
    );
  }
  if (params.fitnessForDutyStatus === 'Not Assessed' && params.approveDecision) {
    throw new Error('Cannot approve fitness-for-duty while fitness status is "Not Assessed".');
  }
  if (
    (params.workRestrictionStatus !== 'None' ||
      params.fitnessForDutyStatus === 'Fit with Temporary Restriction' ||
      params.fitnessForDutyStatus === 'Temporarily Restricted') &&
    !params.workRestrictionReviewDate
  ) {
    throw new Error('A formal review date is mandatory whenever work restrictions apply.');
  }

  const confidentialSummary = sanitizeWellnessText(
    params.confidentialAssessmentSummary,
    'Confidential OH Assessment Summary',
    { allowProtocolText: true, maxLen: 1500 }
  );
  if (confidentialSummary.length < 8) {
    throw new Error('Confidential occupational health summary must be at least 8 characters.');
  }
  const protocolGuidance = sanitizeWellnessText(
    params.restrictedProtocolGuidance,
    'Restricted Protocol Guidance',
    { allowProtocolText: true, maxLen: 1200 }
  );
  const validatedDocRef = validatePrivateOhDocumentRef(
    params.supportingDocumentRef || params.adminRecord.privateDocumentKey
  );

  const nowIso = params.nowIso || new Date().toISOString();
  const nextStatus: OccupationalHealthAssessmentStatus =
    params.approveDecision && params.assessmentStatus === 'In Review'
      ? 'Assessed'
      : params.assessmentStatus;

  const historyEntry: OccupationalHealthHistoryEntry = {
    id: makeId('ohh'),
    timestamp: nowIso,
    action: params.approveDecision
      ? 'OH Professional Approved Fitness Status'
      : 'OH Professional Updated Assessment',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    previousStatus: params.adminRecord.assessmentStatus,
    newStatus: nextStatus,
    nonMedicalSummary: `Administrative status updated to ${params.fitnessForDutyStatus} (Restriction: ${params.workRestrictionStatus}).`,
  };

  const updatedAdminRecord: OccupationalHealthRecord = {
    ...params.adminRecord,
    assessmentStatus: nextStatus,
    fitnessForDutyStatus: params.fitnessForDutyStatus,
    workRestrictionStatus: params.workRestrictionStatus,
    workRestrictionReviewDate: params.workRestrictionReviewDate || params.adminRecord.workRestrictionReviewDate,
    followUpDueDate: params.followUpDueDate || params.adminRecord.followUpDueDate,
    documentVerificationStatus: params.documentVerificationStatus,
    privateDocumentKey: validatedDocRef,
    privateDocumentFileName:
      params.supportingDocumentFileName || params.adminRecord.privateDocumentFileName,
    assignedOhReviewerUid: params.adminRecord.assignedOhReviewerUid || params.actor.uid,
    assignedOhReviewerName: params.adminRecord.assignedOhReviewerName || params.actor.name,
    approvedByOhUid: params.approveDecision ? params.actor.uid : params.adminRecord.approvedByOhUid,
    approvedByOhName: params.approveDecision ? params.actor.name : params.adminRecord.approvedByOhName,
    approvedAt: params.approveDecision ? nowIso : params.adminRecord.approvedAt,
    lockVersion: params.adminRecord.lockVersion + 1,
    history: [historyEntry, ...params.adminRecord.history],
    updatedAt: nowIso,
  };

  const confidentialRecord: OccupationalHealthConfidentialRecord = {
    id: params.adminRecord.id,
    ohRecordId: params.adminRecord.id,
    recordCode: params.adminRecord.recordCode,
    staffUid: params.adminRecord.staffUid,
    branchId: params.adminRecord.branchId,
    confidentialAssessmentSummary: confidentialSummary,
    restrictedProtocolGuidance:
      protocolGuidance || 'Follow clinic occupational health review schedule.',
    supportingDocumentRef: validatedDocRef,
    supportingDocumentFileName:
      params.supportingDocumentFileName ||
      params.existingConfidential?.supportingDocumentFileName ||
      params.adminRecord.privateDocumentFileName,
    enteredByOhUid: params.existingConfidential?.enteredByOhUid || params.actor.uid,
    enteredByOhName: params.existingConfidential?.enteredByOhName || params.actor.name,
    verifiedByOhUid: params.approveDecision ? params.actor.uid : params.existingConfidential?.verifiedByOhUid,
    verifiedByOhName: params.approveDecision ? params.actor.name : params.existingConfidential?.verifiedByOhName,
    verifiedAt: params.approveDecision ? nowIso : params.existingConfidential?.verifiedAt,
    updatedAt: nowIso,
  };

  return { updatedAdminRecord, confidentialRecord };
}

export function updateOccupationalHealthAdminAssignment(params: {
  adminRecord: OccupationalHealthRecord;
  assignedOhReviewerUid: string;
  assignedOhReviewerName: string;
  followUpDueDate?: string;
  actor: StaffWellnessActorContext;
  nowIso?: string;
}): OccupationalHealthRecord {
  assertStaffWellnessActor(params.actor);
  if (params.actor.role !== 'Admin' && !isOccupationalHealthProfessional(params.actor, params.adminRecord.branchId)) {
    throw new Error('Access denied: Only Admin or Occupational Health leads may assign OH reviewers.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const nextStatus: OccupationalHealthAssessmentStatus =
    params.adminRecord.assessmentStatus === 'Pending Assignment'
      ? 'Scheduled'
      : params.adminRecord.assessmentStatus;

  const historyEntry: OccupationalHealthHistoryEntry = {
    id: makeId('ohh'),
    timestamp: nowIso,
    action: 'Assigned OH Reviewer',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    previousStatus: params.adminRecord.assessmentStatus,
    newStatus: nextStatus,
    nonMedicalSummary: `Assigned OH reviewer ${params.assignedOhReviewerName}.`,
  };

  return {
    ...params.adminRecord,
    assignedOhReviewerUid: params.assignedOhReviewerUid,
    assignedOhReviewerName: params.assignedOhReviewerName,
    followUpDueDate: params.followUpDueDate || params.adminRecord.followUpDueDate,
    assessmentStatus: nextStatus,
    lockVersion: params.adminRecord.lockVersion + 1,
    history: [historyEntry, ...params.adminRecord.history],
    updatedAt: nowIso,
  };
}

// ============================================================================
// 3. WORKPLACE EXPOSURE & SAFETY INCIDENTS (INTEGRATED)
// ============================================================================

export function canViewWorkplaceExposureIncident(
  incident: WorkplaceExposureIncidentRecord,
  actor?: StaffWellnessActorContext | null
): boolean {
  if (!actor || !actor.uid || actor.role === 'Patient' || (actor.status && actor.status !== 'active')) {
    return false;
  }
  const branchId = resolveRecordBranchId(incident.branchId);
  if (actor.role !== 'Admin' && !canStaffAccessBranch({ role: actor.role as StaffRole, branchId: actor.branchId, branchIds: actor.branchIds }, branchId)) {
    return false;
  }
  if (
    actor.role === 'Admin' ||
    isSafetyOfficer(actor, branchId) ||
    isOccupationalHealthProfessional(actor, branchId) ||
    actor.role === 'Doctor'
  ) {
    return true;
  }
  // Staff (Receptionist, Pharmacist, Accountant) see own reported or assigned incidents only
  return (
    incident.reportedByUid === actor.uid ||
    incident.affectedStaffUid === actor.uid ||
    incident.assignedReviewerUid === actor.uid
  );
}

export function sanitizeExposureIncidentForViewer(
  incident: WorkplaceExposureIncidentRecord,
  actor?: StaffWellnessActorContext | null
): WorkplaceExposureIncidentRecord | null {
  if (!canViewWorkplaceExposureIncident(incident, actor)) return null;
  if (!incident.confidentialReport) return { ...incident };
  const canSeeReporter =
    actor?.uid === incident.reportedByUid ||
    isSafetyOfficer(actor, incident.branchId) ||
    isOccupationalHealthProfessional(actor, incident.branchId);
  if (canSeeReporter) return { ...incident };
  return {
    ...incident,
    reportedByUid: 'confidential',
    reportedByName: 'Confidential Reporter',
  };
}

export function reportWorkplaceExposureIncident(params: {
  category: WorkplaceExposureCategory;
  branchId: string;
  department: string;
  locationArea: string;
  incidentDate: string;
  incidentTime?: string;
  confidentialReport: boolean;
  affectedStaffUid?: string;
  affectedStaffName?: string;
  description: string;
  immediateEscalation: boolean;
  linkedSafetyIncidentId?: string;
  linkedSafetyIncidentRef?: string;
  linkedIpcIncidentId?: string;
  linkedMaintenanceRequestId?: string;
  actor: StaffWellnessActorContext;
  nowIso?: string;
}): WorkplaceExposureIncidentRecord {
  assertStaffWellnessActor(params.actor);
  const branchId = resolveRecordBranchId(params.branchId || params.actor.branchId || DEFAULT_BRANCH_ID);
  if (
    params.actor.role !== 'Admin' &&
    !canStaffAccessBranch(
      { role: params.actor.role as StaffRole, branchId: params.actor.branchId, branchIds: params.actor.branchIds },
      branchId
    )
  ) {
    throw new Error(`Branch isolation denied for branch "${branchId}".`);
  }

  const description = sanitizeWellnessText(params.description, 'Exposure Incident Description', { maxLen: 1500 });
  if (description.length < 10) {
    throw new Error('Exposure incident description must be at least 10 characters.');
  }
  const locationArea = sanitizeWellnessText(params.locationArea, 'Location Area', { maxLen: 120 });
  if (!locationArea) throw new Error('Location area is required.');
  const department = sanitizeWellnessText(params.department || params.actor.department || 'Clinical', 'Department', { maxLen: 100 });

  const nowIso = params.nowIso || new Date().toISOString();
  const isUrgentExposure =
    params.immediateEscalation ||
    params.category === 'Needlestick / Sharps Exposure' ||
    params.category === 'Blood / Body-Fluid Exposure';

  const followUpStatus: WorkplaceExposureFollowUpStatus = isUrgentExposure ? 'Escalated' : 'Reported';
  const historyEntry: WorkplaceExposureHistoryEntry = {
    id: makeId('exh'),
    timestamp: nowIso,
    action: isUrgentExposure ? 'Reported with Immediate Escalation' : 'Reported Workplace Exposure Incident',
    actorUid: params.actor.uid,
    actorName: params.confidentialReport ? 'Confidential Reporter' : params.actor.name,
    actorRole: params.actor.role as StaffRole,
    status: followUpStatus,
    notes: `${params.category} logged at ${locationArea}.`,
  };

  return {
    id: makeId('exp'),
    exposureCode: makeCode('EXP'),
    category: params.category,
    branchId,
    department,
    locationArea,
    incidentDate: params.incidentDate || nowIso.slice(0, 10),
    incidentTime: params.incidentTime?.trim() || undefined,
    confidentialReport: Boolean(params.confidentialReport),
    reportedByUid: params.actor.uid,
    reportedByName: params.actor.name,
    reportedByRole: params.actor.role as StaffRole,
    affectedStaffUid: params.affectedStaffUid,
    affectedStaffName: params.affectedStaffName,
    description,
    immediateEscalationStatus: isUrgentExposure ? 'Immediate Escalation Required' : 'Standard Review',
    followUpStatus,
    linkedSafetyIncidentId: params.linkedSafetyIncidentId,
    linkedSafetyIncidentRef: params.linkedSafetyIncidentRef,
    linkedIpcIncidentId: params.linkedIpcIncidentId,
    linkedMaintenanceRequestId: params.linkedMaintenanceRequestId,
    correctiveActionRefs: [],
    linkedTaskIds: [],
    protocolNotice: STAFF_WELLNESS_DISCLOSURES.exposureProtocolNotice,
    lockVersion: 1,
    history: [historyEntry],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function updateExposureIncidentWorkflow(params: {
  incident: WorkplaceExposureIncidentRecord;
  assignedReviewerUid?: string;
  assignedReviewerName?: string;
  assignedReviewerRole?: string;
  immediateEscalationStatus?: WorkplaceExposureIncidentRecord['immediateEscalationStatus'];
  followUpStatus: WorkplaceExposureFollowUpStatus;
  linkedSafetyIncidentId?: string;
  linkedSafetyIncidentRef?: string;
  linkedIpcIncidentId?: string;
  linkedMaintenanceRequestId?: string;
  linkedOhRecordId?: string;
  addCorrectiveActionRef?: string;
  addTaskId?: string;
  notes: string;
  actor: StaffWellnessActorContext;
  nowIso?: string;
}): WorkplaceExposureIncidentRecord {
  assertStaffWellnessActor(params.actor);
  if (
    !isSafetyOfficer(params.actor, params.incident.branchId) &&
    !isOccupationalHealthProfessional(params.actor, params.incident.branchId)
  ) {
    throw new Error('Access denied: Only an authorized Safety Officer, Occupational Health Professional, or Admin may manage exposure reviews and closure.');
  }
  if (params.incident.followUpStatus === 'Verified & Closed') {
    throw new Error('Closed exposure incidents are finalized and cannot be silently overwritten.');
  }

  const notes = sanitizeWellnessText(params.notes, 'Review / Closure Notes', { maxLen: 800 });
  if (notes.length < 5) {
    throw new Error('Review or verification notes (minimum 5 characters) are required.');
  }

  if (params.followUpStatus === 'Verified & Closed') {
    if (params.actor.uid === params.incident.reportedByUid && params.actor.role !== 'Admin') {
      throw new Error('Separation of duties: Reporter cannot independently verify closure of their own exposure incident.');
    }
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nextCapaRefs = params.addCorrectiveActionRef
    ? Array.from(new Set([...params.incident.correctiveActionRefs, params.addCorrectiveActionRef.trim()]))
    : params.incident.correctiveActionRefs;
  const nextTaskIds = params.addTaskId
    ? Array.from(new Set([...params.incident.linkedTaskIds, params.addTaskId.trim()]))
    : params.incident.linkedTaskIds;

  const historyEntry: WorkplaceExposureHistoryEntry = {
    id: makeId('exh'),
    timestamp: nowIso,
    action: params.followUpStatus === 'Verified & Closed' ? 'Verified & Closed Exposure Incident' : `Updated Follow-Up (${params.followUpStatus})`,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    status: params.followUpStatus,
    notes,
  };

  return {
    ...params.incident,
    assignedReviewerUid: params.assignedReviewerUid || params.incident.assignedReviewerUid,
    assignedReviewerName: params.assignedReviewerName || params.incident.assignedReviewerName,
    assignedReviewerRole: params.assignedReviewerRole || params.incident.assignedReviewerRole,
    immediateEscalationStatus: params.immediateEscalationStatus || params.incident.immediateEscalationStatus,
    followUpStatus: params.followUpStatus,
    linkedSafetyIncidentId: params.linkedSafetyIncidentId || params.incident.linkedSafetyIncidentId,
    linkedSafetyIncidentRef: params.linkedSafetyIncidentRef || params.incident.linkedSafetyIncidentRef,
    linkedIpcIncidentId: params.linkedIpcIncidentId || params.incident.linkedIpcIncidentId,
    linkedMaintenanceRequestId: params.linkedMaintenanceRequestId || params.incident.linkedMaintenanceRequestId,
    linkedOhRecordId: params.linkedOhRecordId || params.incident.linkedOhRecordId,
    correctiveActionRefs: nextCapaRefs,
    linkedTaskIds: nextTaskIds,
    closureVerifiedByUid: params.followUpStatus === 'Verified & Closed' ? params.actor.uid : undefined,
    closureVerifiedByName: params.followUpStatus === 'Verified & Closed' ? params.actor.name : undefined,
    closureVerifiedAt: params.followUpStatus === 'Verified & Closed' ? nowIso : undefined,
    closureVerificationNotes: params.followUpStatus === 'Verified & Closed' ? notes : undefined,
    lockVersion: params.incident.lockVersion + 1,
    history: [historyEntry, ...params.incident.history],
    updatedAt: nowIso,
  };
}

// ============================================================================
// 4. WORKPLACE SAFETY INSPECTIONS
// ============================================================================

export function scheduleWorkplaceSafetyInspection(params: {
  title: string;
  areaType: SafetyInspectionAreaType;
  branchId: string;
  department: string;
  scheduledDate: string;
  dueDate: string;
  inspectorUid: string;
  inspectorName: string;
  inspectorRole: string;
  customChecklistTitles?: string[];
  linkedIpcAuditId?: string;
  linkedMaintenanceRequestId?: string;
  actor: StaffWellnessActorContext;
  nowIso?: string;
}): WorkplaceSafetyInspectionRecord {
  assertStaffWellnessActor(params.actor);
  const branchId = resolveRecordBranchId(params.branchId || params.actor.branchId || DEFAULT_BRANCH_ID);
  if (!isSafetyOfficer(params.actor, branchId)) {
    throw new Error('Access denied: Only an authorized Safety Officer or Admin may schedule workplace safety inspections.');
  }

  const title = sanitizeWellnessText(params.title, 'Inspection Title', { maxLen: 160 });
  if (title.length < 4) throw new Error('Inspection title must be at least 4 characters.');
  const department = sanitizeWellnessText(params.department, 'Department', { maxLen: 100 });

  const baseTemplates = DEFAULT_INSPECTION_CHECKLIST_TEMPLATES[params.areaType] || [];
  const customItems = (params.customChecklistTitles || [])
    .map((t) => sanitizeWellnessText(t, 'Checklist Item', { maxLen: 180 }))
    .filter(Boolean)
    .map((itemTitle) => ({ itemTitle, category: 'Custom Clinic Check' }));

  const checklistItems: SafetyInspectionChecklistItem[] = [...baseTemplates, ...customItems].map((item, idx) => ({
    id: `chk_${idx + 1}_${Math.random().toString(36).slice(2, 6)}`,
    itemTitle: item.itemTitle,
    category: item.category,
    result: 'Pending',
    riskLevel: 'Low',
  }));

  const nowIso = params.nowIso || new Date().toISOString();
  const historyEntry: SafetyInspectionHistoryEntry = {
    id: makeId('inh'),
    timestamp: nowIso,
    action: 'Scheduled Safety Inspection',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    newStatus: 'Scheduled',
    details: `Scheduled ${params.areaType} inspection for ${params.scheduledDate} assigned to ${params.inspectorName}.`,
  };

  return {
    id: makeId('insp'),
    inspectionCode: makeCode('INSP'),
    title,
    areaType: params.areaType,
    branchId,
    department,
    scheduledDate: params.scheduledDate,
    dueDate: params.dueDate || params.scheduledDate,
    inspectorUid: params.inspectorUid,
    inspectorName: params.inspectorName,
    inspectorRole: params.inspectorRole,
    status: 'Scheduled',
    overallRiskLevel: 'Low',
    checklistItems,
    linkedIpcAuditId: params.linkedIpcAuditId,
    linkedMaintenanceRequestId: params.linkedMaintenanceRequestId,
    linkedTaskIds: [],
    nonCertificationNotice: STAFF_WELLNESS_DISCLOSURES.nonCertificationInspectionNotice,
    isFinalized: false,
    lockVersion: 1,
    history: [historyEntry],
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function recordSafetyInspectionFindings(params: {
  inspection: WorkplaceSafetyInspectionRecord;
  checklistItems: SafetyInspectionChecklistItem[];
  overallRiskLevel: SafetyInspectionRiskLevel;
  findingsSummary: string;
  correctiveActionOwnerUid?: string;
  correctiveActionOwnerName?: string;
  correctiveActionDueDate?: string;
  linkedMaintenanceRequestId?: string;
  linkedIpcAuditId?: string;
  linkedExposureIncidentId?: string;
  linkedSafetyIncidentId?: string;
  addTaskId?: string;
  actor: StaffWellnessActorContext;
  nowIso?: string;
}): WorkplaceSafetyInspectionRecord {
  assertStaffWellnessActor(params.actor);
  if (params.inspection.isFinalized || params.inspection.status === 'Verified & Closed') {
    throw new Error('Finalized safety inspections are immutable and cannot be modified.');
  }
  const canEdit =
    params.actor.uid === params.inspection.inspectorUid ||
    isSafetyOfficer(params.actor, params.inspection.branchId);
  if (!canEdit) {
    throw new Error('Access denied: Only the assigned inspector or an authorized branch Safety Officer/Admin may record findings.');
  }

  const findingsSummary = sanitizeWellnessText(params.findingsSummary, 'Findings Summary', { maxLen: 1500 });
  const hasActionItems = params.checklistItems.some(
    (c) => c.result === 'Attention Needed' || c.result === 'Hazard Flagged'
  );
  if (hasActionItems && !params.correctiveActionOwnerUid) {
    throw new Error('Corrective action owner assignment is required when hazards or attention items are flagged.');
  }

  const nextStatus: SafetyInspectionStatus = hasActionItems ? 'Corrective Action Pending' : 'Findings Recorded';
  const nowIso = params.nowIso || new Date().toISOString();
  const nextTasks = params.addTaskId
    ? Array.from(new Set([...params.inspection.linkedTaskIds, params.addTaskId]))
    : params.inspection.linkedTaskIds;

  const historyEntry: SafetyInspectionHistoryEntry = {
    id: makeId('inh'),
    timestamp: nowIso,
    action: 'Recorded Inspection Findings',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    previousStatus: params.inspection.status,
    newStatus: nextStatus,
    details: `Risk: ${params.overallRiskLevel}. ${findingsSummary || 'Checklist findings saved.'}`,
  };

  return {
    ...params.inspection,
    checklistItems: params.checklistItems.map((item) => ({
      ...item,
      findingNotes: item.findingNotes ? sanitizeWellnessText(item.findingNotes, 'Item Notes', { maxLen: 300 }) : undefined,
      correctiveActionAssigned: item.correctiveActionAssigned
        ? sanitizeWellnessText(item.correctiveActionAssigned, 'Corrective Action', { maxLen: 250 })
        : undefined,
    })),
    overallRiskLevel: params.overallRiskLevel,
    findingsSummary,
    correctiveActionOwnerUid: params.correctiveActionOwnerUid || params.inspection.correctiveActionOwnerUid,
    correctiveActionOwnerName: params.correctiveActionOwnerName || params.inspection.correctiveActionOwnerName,
    correctiveActionDueDate: params.correctiveActionDueDate || params.inspection.correctiveActionDueDate,
    linkedMaintenanceRequestId: params.linkedMaintenanceRequestId || params.inspection.linkedMaintenanceRequestId,
    linkedIpcAuditId: params.linkedIpcAuditId || params.inspection.linkedIpcAuditId,
    linkedExposureIncidentId: params.linkedExposureIncidentId || params.inspection.linkedExposureIncidentId,
    linkedSafetyIncidentId: params.linkedSafetyIncidentId || params.inspection.linkedSafetyIncidentId,
    linkedTaskIds: nextTasks,
    status: nextStatus,
    lockVersion: params.inspection.lockVersion + 1,
    history: [historyEntry, ...params.inspection.history],
    updatedAt: nowIso,
  };
}

export function verifyAndCloseSafetyInspection(params: {
  inspection: WorkplaceSafetyInspectionRecord;
  verificationNotes: string;
  actor: StaffWellnessActorContext;
  nowIso?: string;
}): WorkplaceSafetyInspectionRecord {
  assertStaffWellnessActor(params.actor);
  if (!isSafetyOfficer(params.actor, params.inspection.branchId)) {
    throw new Error('Access denied: Only a branch-authorized Safety Officer or Admin may verify and close inspections.');
  }
  if (params.inspection.isFinalized || params.inspection.status === 'Verified & Closed') {
    throw new Error('This inspection has already been verified and closed.');
  }
  if (params.actor.uid === params.inspection.inspectorUid && params.actor.role !== 'Admin') {
    throw new Error('Separation of duties: An inspector cannot self-verify corrective actions without Admin or independent Safety Officer sign-off.');
  }

  const verificationNotes = sanitizeWellnessText(params.verificationNotes, 'Verification Notes', { maxLen: 600 });
  if (verificationNotes.length < 5) {
    throw new Error('Verification notes (minimum 5 characters) are mandatory to close an inspection.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const verifiedItems = params.inspection.checklistItems.map((item) => ({
    ...item,
    verifiedAt: item.verifiedAt || nowIso,
  }));

  const historyEntry: SafetyInspectionHistoryEntry = {
    id: makeId('inh'),
    timestamp: nowIso,
    action: 'Verified Corrective Actions & Closed Inspection',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    previousStatus: params.inspection.status,
    newStatus: 'Verified & Closed',
    details: verificationNotes,
  };

  return {
    ...params.inspection,
    checklistItems: verifiedItems,
    status: 'Verified & Closed',
    verifiedByUid: params.actor.uid,
    verifiedByName: params.actor.name,
    verifiedAt: nowIso,
    isFinalized: true,
    lockVersion: params.inspection.lockVersion + 1,
    history: [historyEntry, ...params.inspection.history],
    updatedAt: nowIso,
  };
}

// ============================================================================
// 5. READ-ONLY WORKLOAD & FATIGUE AWARENESS ENGINE
// ============================================================================

export function updateWorkloadFatiguePolicy(params: {
  current: WorkloadFatiguePolicyConfig;
  maxConsecutiveShiftDays: number;
  minRestHoursBetweenShifts: number;
  maxWeeklyScheduledHours: number;
  maxOvernightShiftsPerWeek: number;
  actor: StaffWellnessActorContext;
  nowIso?: string;
}): WorkloadFatiguePolicyConfig {
  assertStaffWellnessActor(params.actor);
  if (params.actor.role !== 'Admin') {
    throw new Error('Access denied: Only Clinic Admin may configure clinic workload and rest policy thresholds.');
  }
  if (params.maxConsecutiveShiftDays < 1 || params.maxConsecutiveShiftDays > 14) {
    throw new Error('Consecutive shift days threshold must be between 1 and 14.');
  }
  if (params.minRestHoursBetweenShifts < 4 || params.minRestHoursBetweenShifts > 24) {
    throw new Error('Minimum rest interval must be between 4 and 24 hours.');
  }
  if (params.maxWeeklyScheduledHours < 16 || params.maxWeeklyScheduledHours > 84) {
    throw new Error('Maximum weekly scheduled hours must be between 16 and 84.');
  }
  if (params.maxOvernightShiftsPerWeek < 0 || params.maxOvernightShiftsPerWeek > 7) {
    throw new Error('Maximum overnight shifts per week must be between 0 and 7.');
  }

  return {
    ...params.current,
    maxConsecutiveShiftDays: Math.round(params.maxConsecutiveShiftDays),
    minRestHoursBetweenShifts: Math.round(params.minRestHoursBetweenShifts * 10) / 10,
    maxWeeklyScheduledHours: Math.round(params.maxWeeklyScheduledHours),
    maxOvernightShiftsPerWeek: Math.round(params.maxOvernightShiftsPerWeek),
    operationalAwarenessNotice: STAFF_WELLNESS_DISCLOSURES.workloadOperationalNotice,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
    updatedAt: params.nowIso || new Date().toISOString(),
  };
}

/**
 * Pure read-only derivation from existing Scheduling, Duty, Attendance & Leave data.
 * Never modifies rosters, shifts, leave records, or attendance logs.
 */
export function computeWorkloadFatigueAwareness(params: {
  staff: StaffMember[];
  workforceShifts: WorkforceShiftRecord[];
  dutySchedules?: StaffDutySchedule[];
  attendanceRecords?: StaffAttendanceRecord[];
  leaveRequests?: StaffLeaveRequest[];
  swapRequests?: ShiftSwapRequestRecord[];
  supportRequests?: StaffWellnessSupportRequestRecord[];
  policy?: WorkloadFatiguePolicyConfig;
  periodStart: string;
  periodEnd: string;
  branchFilter?: string;
}): StaffWorkloadAwarenessSummary {
  const policy = params.policy || DEFAULT_WORKLOAD_FATIGUE_POLICY;
  const activeStaff = params.staff.filter(
    (s) =>
      s.employmentStatus === 'Active' &&
      (!params.branchFilter ||
        params.branchFilter === 'all' ||
        resolveRecordBranchId(s.branchId) === params.branchFilter)
  );

  const shiftsInRange = params.workforceShifts.filter(
    (sh) =>
      sh.shiftStatus !== 'Cancelled' &&
      sh.date >= params.periodStart &&
      sh.date <= params.periodEnd &&
      (!params.branchFilter || params.branchFilter === 'all' || sh.branchId === params.branchFilter)
  );

  const approvedLeaves = (params.leaveRequests || []).filter((lv) => lv.status === 'Approved');
  const approvedSwaps = new Set(
    (params.swapRequests || [])
      .filter((sw) => sw.status === 'Approved')
      .map((sw) => sw.sourceShiftId)
  );

  const missingCoverageAlerts: StaffWorkloadAwarenessSummary['missingCoverageAlerts'] = [];
  let unfilledShiftsCount = 0;

  for (const sh of shiftsInRange) {
    const activeAssigned = sh.assignments.filter((a) => a.status === 'Assigned');
    if (activeAssigned.length < sh.requiredStaffCount) {
      unfilledShiftsCount += 1;
      missingCoverageAlerts.push({
        shiftId: sh.id,
        shiftCode: sh.shiftCode,
        branchId: sh.branchId,
        department: sh.department,
        date: sh.date,
        reason: `Unfilled staffing slot (${activeAssigned.length}/${sh.requiredStaffCount} assigned)`,
      });
    }
    for (const asg of activeAssigned) {
      const hasApprovedLeave = approvedLeaves.some(
        (lv) =>
          (lv.staffId === asg.staffId || lv.staffId === asg.staffUid) &&
          sh.date >= lv.startDate &&
          sh.date <= lv.endDate
      );
      if (hasApprovedLeave && !approvedSwaps.has(sh.id)) {
        missingCoverageAlerts.push({
          shiftId: sh.id,
          shiftCode: sh.shiftCode,
          branchId: sh.branchId,
          department: sh.department,
          date: sh.date,
          reason: `Assigned staff ${asg.staffName} has approved leave on ${sh.date} without an approved replacement swap`,
        });
      }
    }
  }

  const staffWarnings: StaffWorkloadWarningItem[] = activeStaff.map((member) => {
    const memberUid = member.uid || member.id;
    const branchId = resolveRecordBranchId(member.branchId);

    const memberShifts = shiftsInRange
      .filter((sh) =>
        sh.assignments.some((a) => a.status === 'Assigned' && (a.staffUid === memberUid || a.staffId === member.id))
      )
      .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));

    const dutyDays = (params.dutySchedules || [])
      .filter((d) => d.status !== 'Cancelled' && (d.staffId === member.id || d.staffId === memberUid))
      .map((d) => d.date)
      .filter((dt) => dt >= params.periodStart && dt <= params.periodEnd);

    const allDatesSet = new Set<string>([...memberShifts.map((s) => s.date), ...dutyDays]);
    const sortedDates = Array.from(allDatesSet).sort();

    let maxConsecutive = 0;
    let currentStreak = 0;
    for (let i = 0; i < sortedDates.length; i++) {
      if (i === 0) {
        currentStreak = 1;
      } else {
        const expectedNext = addDaysToIsoDate(sortedDates[i - 1], 1);
        currentStreak = sortedDates[i] === expectedNext ? currentStreak + 1 : 1;
      }
      if (currentStreak > maxConsecutive) maxConsecutive = currentStreak;
    }

    let weeklyHours = 0;
    let overnightShiftsCount = 0;
    let shortRestIntervalsCount = 0;
    let minObservedRestHours: number | undefined;

    const intervals: Array<{ startMin: number; endMin: number }> = [];
    for (const sh of memberShifts) {
      try {
        const dur = computeShiftDurationHours(sh.startTime, sh.endTime);
        weeklyHours += dur.durationHours;
        if (dur.isOvernight || sh.isOvernight) {
          overnightShiftsCount += 1;
        }
        const iv = getShiftAbsoluteInterval(sh.date, sh.startTime, sh.endTime);
        intervals.push({ startMin: iv.startEpochMinutes, endMin: iv.endEpochMinutes });
      } catch {
        // Ignore malformed legacy times in read-only computation
      }
    }

    intervals.sort((a, b) => a.startMin - b.startMin);
    for (let i = 1; i < intervals.length; i++) {
      const gapHours = Math.round(((intervals[i].startMin - intervals[i - 1].endMin) / 60) * 10) / 10;
      if (gapHours >= 0) {
        if (minObservedRestHours === undefined || gapHours < minObservedRestHours) {
          minObservedRestHours = gapHours;
        }
        if (gapHours < policy.minRestHoursBetweenShifts) {
          shortRestIntervalsCount += 1;
        }
      }
    }

    weeklyHours = Math.round(weeklyHours * 10) / 10;

    const hasLeaveConflictOrCoverageGap = memberShifts.some((sh) =>
      approvedLeaves.some(
        (lv) =>
          (lv.staffId === member.id || lv.staffId === memberUid) &&
          sh.date >= lv.startDate &&
          sh.date <= lv.endDate
      )
    );

    const warningReasons: string[] = [];
    if (maxConsecutive > policy.maxConsecutiveShiftDays) {
      warningReasons.push(`${maxConsecutive} consecutive scheduled days (policy max ${policy.maxConsecutiveShiftDays})`);
    }
    if (overnightShiftsCount > policy.maxOvernightShiftsPerWeek) {
      warningReasons.push(`${overnightShiftsCount} overnight shifts (policy max ${policy.maxOvernightShiftsPerWeek})`);
    }
    if (shortRestIntervalsCount > 0) {
      warningReasons.push(
        `${shortRestIntervalsCount} short rest interval(s) below ${policy.minRestHoursBetweenShifts}h (min ${minObservedRestHours ?? '?'}h)`
      );
    }
    if (weeklyHours > policy.maxWeeklyScheduledHours) {
      warningReasons.push(`${weeklyHours}h scheduled in period (policy threshold ${policy.maxWeeklyScheduledHours}h)`);
    }
    if (hasLeaveConflictOrCoverageGap) {
      warningReasons.push('Scheduled during approved leave period (replacement check needed)');
    }

    const severity: StaffWorkloadWarningItem['severity'] =
      warningReasons.length >= 2 || shortRestIntervalsCount > 0 || maxConsecutive >= policy.maxConsecutiveShiftDays + 2
        ? 'Elevated Workload'
        : warningReasons.length === 1
        ? 'Advisory'
        : 'Normal';

    return {
      staffUid: memberUid,
      staffId: member.id,
      staffName: member.name,
      staffRole: member.role,
      branchId,
      department: member.department,
      consecutiveScheduledDays: maxConsecutive,
      overnightShiftsCount,
      weeklyScheduledHours: weeklyHours,
      shortRestIntervalsCount,
      minObservedRestHours,
      hasLeaveConflictOrCoverageGap,
      warningReasons,
      severity,
    };
  });

  const openFatigueConcernRequestsCount = (params.supportRequests || []).filter(
    (r) =>
      r.status !== 'Closed' &&
      (r.category === 'Fatigue / Workload Concern' || r.category === 'Schedule & Rest Support') &&
      (!params.branchFilter || params.branchFilter === 'all' || r.branchId === params.branchFilter)
  ).length;

  return {
    periodStart: params.periodStart,
    periodEnd: params.periodEnd,
    policySnapshot: policy,
    operationalNotice: STAFF_WELLNESS_DISCLOSURES.workloadOperationalNotice,
    staffWarnings,
    unfilledShiftsCount,
    missingCoverageAlerts,
    openFatigueConcernRequestsCount,
  };
}

// ============================================================================
// 6. WELLNESS SUPPORT & FATIGUE CONCERN REQUESTS
// ============================================================================

export function canViewWellnessSupportRequest(
  request: StaffWellnessSupportRequestRecord,
  actor?: StaffWellnessActorContext | null
): boolean {
  if (!actor || !actor.uid || actor.role === 'Patient' || (actor.status && actor.status !== 'active')) {
    return false;
  }
  if (request.staffUid === actor.uid) return true;
  if (request.assignedReviewerUid && request.assignedReviewerUid === actor.uid) return true;

  // Confidential OH callback / private wellbeing requests strictly limited to OH professional + owner
  if (request.category === 'Confidential OH Callback Request') {
    return isOccupationalHealthProfessional(actor, request.branchId);
  }
  if (request.isConfidential) {
    return (
      isOccupationalHealthProfessional(actor, request.branchId) ||
      isSafetyOfficer(actor, request.branchId)
    );
  }
  return (
    actor.role === 'Admin' ||
    isSafetyOfficer(actor, request.branchId) ||
    isOccupationalHealthProfessional(actor, request.branchId)
  );
}

export function submitWellnessSupportRequest(params: {
  category: WellnessSupportRequestCategory;
  summary: string;
  isConfidential: boolean;
  preferredFollowUpChannel: StaffWellnessSupportRequestRecord['preferredFollowUpChannel'];
  actor: StaffWellnessActorContext;
  nowIso?: string;
}): StaffWellnessSupportRequestRecord {
  assertStaffWellnessActor(params.actor);
  const summary = sanitizeWellnessText(params.summary, 'Support Request Summary', { maxLen: 1000 });
  if (summary.length < 8) {
    throw new Error('Support request summary must be at least 8 characters.');
  }

  const branchId = resolveRecordBranchId(params.actor.branchId || DEFAULT_BRANCH_ID);
  const nowIso = params.nowIso || new Date().toISOString();
  const isConfidential =
    params.category === 'Confidential OH Callback Request' ? true : Boolean(params.isConfidential);

  const historyEntry: WellnessSupportHistoryEntry = {
    id: makeId('wsrh'),
    timestamp: nowIso,
    action: 'Submitted Staff Support Request',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    status: 'Submitted',
    summary: `Submitted ${params.category} (${isConfidential ? 'Confidential' : 'Operational'}).`,
  };

  return {
    id: makeId('wsr'),
    requestCode: makeCode('WSR'),
    category: params.category,
    staffUid: params.actor.uid,
    staffName: params.actor.name,
    staffRole: params.actor.role as StaffRole,
    branchId,
    department: params.actor.department || 'General',
    isConfidential,
    summary,
    preferredFollowUpChannel: params.preferredFollowUpChannel,
    status: 'Submitted',
    nonSurveillanceNotice: STAFF_WELLNESS_DISCLOSURES.nonSurveillanceNotice,
    history: [historyEntry],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function assignOrFollowUpSupportRequest(params: {
  request: StaffWellnessSupportRequestRecord;
  assignedReviewerUid: string;
  assignedReviewerName: string;
  assignedReviewerRole: string;
  status: 'Assigned' | 'In Follow-Up';
  followUpNotes: string;
  linkedTaskId?: string;
  actor: StaffWellnessActorContext;
  nowIso?: string;
}): StaffWellnessSupportRequestRecord {
  assertStaffWellnessActor(params.actor);
  const isAuthorized =
    isSafetyOfficer(params.actor, params.request.branchId) ||
    isOccupationalHealthProfessional(params.actor, params.request.branchId) ||
    params.actor.uid === params.request.assignedReviewerUid;

  if (!isAuthorized) {
    throw new Error('Access denied: Only authorized Safety Officers, Occupational Health leads, or Admin may assign support requests.');
  }
  if (params.request.category === 'Confidential OH Callback Request' && !isOccupationalHealthProfessional(params.actor, params.request.branchId)) {
    throw new Error('Access denied: Confidential OH callback requests require Occupational Health authorization.');
  }
  if (params.request.status === 'Closed') {
    throw new Error('Closed support requests cannot be edited.');
  }

  const followUpNotes = sanitizeWellnessText(params.followUpNotes, 'Follow-Up Notes', { maxLen: 800 });
  const nowIso = params.nowIso || new Date().toISOString();

  const historyEntry: WellnessSupportHistoryEntry = {
    id: makeId('wsrh'),
    timestamp: nowIso,
    action: `Updated Support Request (${params.status})`,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    status: params.status,
    summary: followUpNotes || `Assigned to ${params.assignedReviewerName}.`,
  };

  return {
    ...params.request,
    assignedReviewerUid: params.assignedReviewerUid,
    assignedReviewerName: params.assignedReviewerName,
    assignedReviewerRole: params.assignedReviewerRole,
    followUpNotes: followUpNotes || params.request.followUpNotes,
    linkedTaskId: params.linkedTaskId || params.request.linkedTaskId,
    status: params.status,
    history: [historyEntry, ...params.request.history],
    updatedAt: nowIso,
  };
}

export function acknowledgeOrCloseSupportRequest(params: {
  request: StaffWellnessSupportRequestRecord;
  action: 'acknowledge' | 'close';
  notes?: string;
  actor: StaffWellnessActorContext;
  nowIso?: string;
}): StaffWellnessSupportRequestRecord {
  assertStaffWellnessActor(params.actor);
  const nowIso = params.nowIso || new Date().toISOString();

  if (params.action === 'acknowledge') {
    if (params.actor.uid !== params.request.staffUid) {
      throw new Error('Only the requesting staff member may record private acknowledgement.');
    }
    const historyEntry: WellnessSupportHistoryEntry = {
      id: makeId('wsrh'),
      timestamp: nowIso,
      action: 'Staff Acknowledged Follow-Up',
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role as StaffRole,
      status: 'Acknowledged',
      summary: 'Staff confirmed support follow-up acknowledgement.',
    };
    return {
      ...params.request,
      status: 'Acknowledged',
      staffAcknowledgedAt: nowIso,
      history: [historyEntry, ...params.request.history],
      updatedAt: nowIso,
    };
  }

  const canClose =
    params.actor.uid === params.request.staffUid ||
    params.actor.uid === params.request.assignedReviewerUid ||
    isOccupationalHealthProfessional(params.actor, params.request.branchId) ||
    (params.request.category !== 'Confidential OH Callback Request' &&
      isSafetyOfficer(params.actor, params.request.branchId));
  if (!canClose) {
    throw new Error('Access denied: Not authorized to close this support request.');
  }
  const cleanNote = params.notes
    ? sanitizeWellnessText(params.notes, 'Closure Notes', { maxLen: 400 })
    : 'Support follow-up closed.';

  const historyEntry: WellnessSupportHistoryEntry = {
    id: makeId('wsrh'),
    timestamp: nowIso,
    action: 'Closed Support Request',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    status: 'Closed',
    summary: cleanNote,
  };

  return {
    ...params.request,
    status: 'Closed',
    closedByUid: params.actor.uid,
    closedByName: params.actor.name,
    closedAt: nowIso,
    history: [historyEntry, ...params.request.history],
    updatedAt: nowIso,
  };
}

// ============================================================================
// 7. PRIVACY-SAFE NOTIFICATIONS, CSV EXPORT & DASHBOARD SUMMARY
// ============================================================================

export function buildStaffWellnessAlertCandidates(params: {
  occupationalHealthRecords: OccupationalHealthRecord[];
  inspections: WorkplaceSafetyInspectionRecord[];
  exposureIncidents: WorkplaceExposureIncidentRecord[];
  existingNotifications: AppNotification[];
  todayIso: string;
  actorUid: string;
}): AppNotification[] {
  const created: AppNotification[] = [];
  const pushSafe = (notif: AppNotification) => {
    if (!shouldSuppressDuplicateNotification([...params.existingNotifications, ...created], notif)) {
      created.push(notif);
    }
  };

  // 1. Occupational Health restriction & follow-up reminders (zero health details in message)
  for (const oh of params.occupationalHealthRecords) {
    if (oh.assessmentStatus === 'Closed') continue;
    if (oh.workRestrictionReviewDate && oh.workRestrictionReviewDate <= addDaysToIsoDate(params.todayIso, 7)) {
      pushSafe(
        createStaffWellnessNotification({
          type: 'oh_restriction_review_due',
          recordId: oh.id,
          referenceCode: oh.recordCode,
          branchId: oh.branchId,
          department: oh.department,
          recipientUid: oh.assignedOhReviewerUid,
          recipientRoles: oh.assignedOhReviewerUid ? undefined : ['Doctor'],
          createdByUid: params.actorUid,
          tag: oh.workRestrictionReviewDate,
          details: `Review scheduled by ${oh.workRestrictionReviewDate}`,
        })
      );
    } else if (oh.followUpDueDate && oh.followUpDueDate <= addDaysToIsoDate(params.todayIso, 7)) {
      pushSafe(
        createStaffWellnessNotification({
          type: 'oh_followup_reminder',
          recordId: oh.id,
          referenceCode: oh.recordCode,
          branchId: oh.branchId,
          department: oh.department,
          recipientUid: oh.staffUid,
          createdByUid: params.actorUid,
          tag: oh.followUpDueDate,
          details: `Scheduled check-in date ${oh.followUpDueDate}`,
        })
      );
    }
  }

  // 2. Workplace safety inspection & corrective action reminders
  for (const insp of params.inspections) {
    if (insp.isFinalized || insp.status === 'Verified & Closed') continue;
    if (insp.status === 'Corrective Action Pending' && insp.correctiveActionDueDate && insp.correctiveActionDueDate <= addDaysToIsoDate(params.todayIso, 3)) {
      pushSafe(
        createStaffWellnessNotification({
          type: 'safety_corrective_action_due',
          recordId: insp.id,
          referenceCode: insp.inspectionCode,
          branchId: insp.branchId,
          department: insp.department,
          recipientUid: insp.correctiveActionOwnerUid,
          recipientRoles: insp.correctiveActionOwnerUid ? undefined : ['Admin'],
          createdByUid: params.actorUid,
          tag: insp.correctiveActionDueDate,
          details: `${insp.areaType} corrective verification due ${insp.correctiveActionDueDate}`,
        })
      );
    } else if (insp.dueDate <= addDaysToIsoDate(params.todayIso, 3)) {
      pushSafe(
        createStaffWellnessNotification({
          type: 'safety_inspection_assigned',
          recordId: insp.id,
          referenceCode: insp.inspectionCode,
          branchId: insp.branchId,
          department: insp.department,
          recipientUid: insp.inspectorUid,
          createdByUid: params.actorUid,
          tag: insp.dueDate,
          details: `${insp.areaType} inspection due ${insp.dueDate}`,
        })
      );
    }
  }

  // 3. Immediate escalation exposure incidents
  for (const exp of params.exposureIncidents) {
    if (
      exp.followUpStatus !== 'Verified & Closed' &&
      exp.immediateEscalationStatus === 'Immediate Escalation Required'
    ) {
      pushSafe(
        createStaffWellnessNotification({
          type: 'exposure_incident_escalated',
          recordId: exp.id,
          referenceCode: exp.exposureCode,
          branchId: exp.branchId,
          department: exp.department,
          recipientUid: exp.assignedReviewerUid,
          recipientRoles: exp.assignedReviewerUid ? undefined : ['Admin', 'Doctor'],
          createdByUid: params.actorUid,
          tag: 'escalated',
          details: `${exp.category} requires immediate safety & OH protocol follow-up`,
        })
      );
    }
  }

  return created;
}

/**
 * Exports strictly authorized, privacy-filtered operational safety & inspection records.
 * Confidential occupational health details, diagnoses, and voluntary check-in text are NEVER included.
 */
export function exportOperationalSafetyCsv(params: {
  inspections: WorkplaceSafetyInspectionRecord[];
  exposureIncidents: WorkplaceExposureIncidentRecord[];
  actor: StaffWellnessActorContext;
  rolePermissions?: RolePermissionsMatrix;
  clinicName?: string;
}): string {
  assertStaffWellnessActor(params.actor);
  if (params.rolePermissions) {
    const canExp = params.rolePermissions[params.actor.role as StaffRole]?.staffWellness?.export;
    if (!canExp) {
      throw new Error('Access denied: Role is not permitted to export operational workplace safety reports.');
    }
  } else if (
    params.actor.role !== 'Admin' &&
    !isSafetyOfficer(params.actor) &&
    params.actor.role !== 'Doctor'
  ) {
    throw new Error('Access denied: Only authorized safety leads, Doctors, or Admin may export operational safety CSV.');
  }

  const headers = [
    'RecordType',
    'Code',
    'BranchId',
    'Department',
    'AreaOrCategory',
    'Status',
    'RiskOrEscalation',
    'Date',
    'VerificationStatus',
  ];

  const rows: string[][] = [];

  for (const insp of params.inspections) {
    if (
      params.actor.role !== 'Admin' &&
      !canStaffAccessBranch(
        { role: params.actor.role as StaffRole, branchId: params.actor.branchId, branchIds: params.actor.branchIds },
        insp.branchId
      )
    ) {
      continue;
    }
    rows.push([
      'Safety Inspection',
      insp.inspectionCode,
      insp.branchId,
      insp.department,
      insp.areaType,
      insp.status,
      insp.overallRiskLevel,
      insp.scheduledDate,
      insp.isFinalized ? `Verified (${insp.verifiedAt || ''})` : 'Pending Verification',
    ]);
  }

  for (const exp of params.exposureIncidents) {
    const visible = sanitizeExposureIncidentForViewer(exp, params.actor);
    if (!visible) continue;
    rows.push([
      'Workplace Exposure Incident',
      visible.exposureCode,
      visible.branchId,
      visible.department,
      visible.category,
      visible.followUpStatus,
      visible.immediateEscalationStatus,
      visible.incidentDate,
      visible.closureVerifiedAt ? `Closed (${visible.closureVerifiedAt})` : 'Open / Follow-Up',
    ]);
  }

  return buildReportCsvContent({
    clinicName: params.clinicName || 'SmartCare Clinic',
    reportId: 'workplace-safety-operational',
    reportTitle: 'Workplace Safety & Exposure Operational Report (Confidential OH Excluded)',
    dateRangeLabel: 'Current Operational Scope',
    generatedAt: new Date().toISOString(),
    generatedBy: params.actor.name,
    headers,
    rows,
  });
}

export function buildStaffWellnessDashboardSummary(params: {
  programs: StaffWellnessProgramRecord[];
  participations: StaffWellnessParticipationRecord[];
  occupationalHealthRecords: OccupationalHealthRecord[];
  exposureIncidents: WorkplaceExposureIncidentRecord[];
  inspections: WorkplaceSafetyInspectionRecord[];
  supportRequests: StaffWellnessSupportRequestRecord[];
  workloadSummary: StaffWorkloadAwarenessSummary;
  todayIso: string;
}): StaffWellnessDashboardSummary {
  const agg = computeAggregateWellnessStats({
    programs: params.programs,
    participations: params.participations,
  });

  const branchIds = new Set<string>();
  params.exposureIncidents.forEach((e) => branchIds.add(e.branchId));
  params.inspections.forEach((i) => branchIds.add(i.branchId));
  params.supportRequests.forEach((s) => branchIds.add(s.branchId));
  params.workloadSummary.staffWarnings.forEach((w) => branchIds.add(w.branchId));

  const branchOperationalSummary = Array.from(branchIds).map((branchId) => ({
    branchId,
    openExposures: params.exposureIncidents.filter(
      (e) => e.branchId === branchId && e.followUpStatus !== 'Verified & Closed'
    ).length,
    pendingInspections: params.inspections.filter(
      (i) => i.branchId === branchId && !i.isFinalized
    ).length,
    workloadAdvisories: params.workloadSummary.staffWarnings.filter(
      (w) => w.branchId === branchId && w.severity !== 'Normal'
    ).length,
    openSupportRequests: params.supportRequests.filter(
      (s) => s.branchId === branchId && s.status !== 'Closed'
    ).length,
  }));

  const weekAhead = addDaysToIsoDate(params.todayIso, 7);

  return {
    activeProgramsCount: agg.activeProgramsCount,
    aggregateParticipantCount: agg.enrolledParticipantsCount,
    totalOptionalCheckInsCount: agg.optionalCheckInsCount,
    openExposureIncidentsCount: params.exposureIncidents.filter((e) => e.followUpStatus !== 'Verified & Closed').length,
    immediateEscalationIncidentsCount: params.exposureIncidents.filter(
      (e) => e.followUpStatus !== 'Verified & Closed' && e.immediateEscalationStatus !== 'Standard Review'
    ).length,
    scheduledInspectionsCount: params.inspections.filter((i) => !i.isFinalized).length,
    inspectionsPendingVerificationCount: params.inspections.filter(
      (i) => i.status === 'Findings Recorded' || i.status === 'Corrective Action Pending'
    ).length,
    highOrCriticalHazardCount: params.inspections.filter(
      (i) => !i.isFinalized && (i.overallRiskLevel === 'High' || i.overallRiskLevel === 'Critical')
    ).length,
    pendingOhReviewsCount: params.occupationalHealthRecords.filter(
      (oh) => oh.assessmentStatus !== 'Closed' && oh.assessmentStatus !== 'Assessed'
    ).length,
    upcomingRestrictionReviewsCount: params.occupationalHealthRecords.filter(
      (oh) =>
        oh.assessmentStatus !== 'Closed' &&
        Boolean(oh.workRestrictionReviewDate && oh.workRestrictionReviewDate <= weekAhead)
    ).length,
    staffWorkloadAdvisoryCount: params.workloadSummary.staffWarnings.filter((w) => w.severity !== 'Normal').length,
    missingCoverageAlertsCount: params.workloadSummary.missingCoverageAlerts.length,
    openSupportRequestsCount: params.supportRequests.filter((s) => s.status !== 'Closed').length,
    branchOperationalSummary,
  };
}
