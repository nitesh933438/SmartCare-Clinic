/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AccountStatus,
  AppNotification,
  ConsentPurpose,
  EducationContentCategory,
  EducationContentStatus,
  EducationContentType,
  EducationReviewDueState,
  Patient,
  PatientCommunicationPreferences,
  PatientConsentRecord,
  PatientEducationAnalyticsSummary,
  PatientEducationAuditEntry,
  PatientEducationBookmarkRecord,
  PatientEducationFeedbackRecord,
  PatientEducationPortalResourceView,
  PatientEducationResourceRecord,
  PatientEducationShareContext,
  PatientEducationShareRecord,
  PatientEducationVersionSnapshot,
  PreventiveCareParticipationRecord,
  PreventiveCareProgrammeRecord,
  PreventiveCareReminderRecord,
  PreventiveReminderDeliveryStatus,
  PreventiveProgrammeCategory,
  PreventiveProgrammeStatus,
  RolePermissionsMatrix,
  StaffRole,
} from '../types/clinic';
import { canStaffAccessBranch } from './branchIsolation';
import {
  containsClinicalPhiInAnnouncement,
  evaluatePatientCommunicationEligibility,
} from './communicationConsent';
import { calculateDaysUntilDate } from './legalDocuments';
import { createSafeNotification, sanitizeNotificationText } from './notifications';
import { DEFAULT_ROLE_PERMISSIONS, hasModulePermission } from './permissions';
import { buildReportCsvContent } from './reportExporter';

export const EDUCATION_CONTENT_TYPES: EducationContentType[] = [
  'Article',
  'Preventive Guide',
  'Wellness Information',
  'FAQ',
  'Patient-Friendly Instruction',
];

export const EDUCATION_CONTENT_CATEGORIES: Array<{
  id: EducationContentCategory;
  labelEn: string;
  labelHi: string;
  descriptionEn: string;
}> = [
  {
    id: 'Preventive Health',
    labelEn: 'Preventive Health',
    labelHi: 'निवारक स्वास्थ्य (Preventive Health)',
    descriptionEn: 'General screening awareness and routine wellness habits.',
  },
  {
    id: 'Nutrition & Lifestyle',
    labelEn: 'Nutrition & Lifestyle',
    labelHi: 'पोषण एवं जीवनशैली',
    descriptionEn: 'Balanced eating, hydration, and daily activity guidance.',
  },
  {
    id: 'Hygiene & Infection Prevention',
    labelEn: 'Hygiene & Infection Prevention',
    labelHi: 'स्वच्छता एवं संक्रमण रोकथाम',
    descriptionEn: 'Hand hygiene, clean surroundings, and seasonal safety steps.',
  },
  {
    id: 'Appointment & Procedure Preparation',
    labelEn: 'Appointment & Procedure Preparation',
    labelHi: 'अपॉइंटमेंट एवं जांच की तैयारी',
    descriptionEn: 'General clinic visit checklists and preparation tips.',
  },
  {
    id: 'Chronic Care Awareness',
    labelEn: 'Chronic Care Awareness',
    labelHi: 'दीर्घकालिक देखभाल जागरूकता',
    descriptionEn: 'Educational living guides for ongoing doctor-supervised care.',
  },
  {
    id: 'Vaccination Awareness',
    labelEn: 'Vaccination Awareness',
    labelHi: 'टीकाकरण जागरूकता',
    descriptionEn: 'General immunization awareness and visit preparation.',
  },
  {
    id: 'Mental Wellbeing & Sleep',
    labelEn: 'Mental Wellbeing & Sleep',
    labelHi: 'मानसिक स्वास्थ्य एवं नींद',
    descriptionEn: 'Stress hygiene, sleep routine, and clinic support pathways.',
  },
  {
    id: 'Medicine Safety Education',
    labelEn: 'Medicine Safety Education',
    labelHi: 'दवा सुरक्षा शिक्षा',
    descriptionEn: 'Safe storage, label reading, and general adherence habits.',
  },
  {
    id: 'Maternal & Child Wellness',
    labelEn: 'Maternal & Child Wellness',
    labelHi: 'मातृ एवं शिशु स्वास्थ्य',
    descriptionEn: 'Family preventive checkup and nutrition awareness.',
  },
  {
    id: 'Emergency & First-Aid Awareness',
    labelEn: 'Emergency & First-Aid Awareness',
    labelHi: 'आपातकालीन एवं प्राथमिक सहायता जागरूकता',
    descriptionEn: 'When to seek urgent medical care and basic safety awareness.',
  },
];

export const PREVENTIVE_PROGRAMME_CATEGORIES: PreventiveProgrammeCategory[] = [
  'General Preventive Awareness',
  'Vaccination Awareness',
  'Health Screening Awareness',
  'Lifestyle & Nutrition',
  'Seasonal Wellness',
  'Hygiene & Sanitation',
  'Medicine Safety Awareness',
];

export const GENERAL_RECEPTION_SHARE_CATEGORIES: EducationContentCategory[] = [
  'Preventive Health',
  'Nutrition & Lifestyle',
  'Hygiene & Infection Prevention',
  'Appointment & Procedure Preparation',
  'Mental Wellbeing & Sleep',
  'Maternal & Child Wellness',
  'Emergency & First-Aid Awareness',
];

export const PATIENT_EDUCATION_DISCLOSURES = {
  noAiClinicalDecisionNotice:
    'Patient education guides provide general health awareness only. SmartCare never publishes unreviewed AI-generated medical advice and never uses analytics or AI to diagnose, prescribe, or make individual treatment decisions.',
  clinicalReviewNotice:
    'All patient education guides require documented Doctor review and clinical approval before publication to the Patient Portal.',
  voluntaryParticipationNotice:
    'Preventive care awareness programmes are strictly voluntary. Patients may opt in or withdraw at any time without affecting clinical care.',
  noAutoSchedulingNotice:
    'Preventive awareness campaigns never automatically evaluate clinical eligibility or book appointments/vaccinations. Patients may manually navigate to Appointments or Follow-ups if desired.',
  nonDiagnosticReminderNotice:
    'General preventive awareness notice — separate from individual clinical treatment instructions.',
};

export const EDUCATION_REVIEW_DUE_SOON_DAYS = 30;

export interface PatientEducationActor {
  uid: string;
  name: string;
  role?: StaffRole;
  status?: AccountStatus | string;
  branchId?: string;
  branchIds?: string[];
  isPatientSession?: boolean;
  patientDocId?: string;
  patientCode?: string;
}

const RESTRICTED_PHI_SHARE_PATTERNS: RegExp[] = [
  /\bdiagnosis\b/i,
  /\bprescription\b/i,
  /\bdosage\b/i,
  /\bhba1c\b/i,
  /\btelmisartan\b/i,
  /\bmetformin\b/i,
  /\binsulin\b/i,
  /\btablet\b/i,
  /\bcapsule\b/i,
  /\b\d+\s?(mg|mcg|ml|iu)\b/i,
  /\bclinical\s*notes?\b/i,
  /\bconfidential\b/i,
  /\bpatient\s*chart\b/i,
  /\bicd[- ]?10\b/i,
];

function sanitizeText(raw: string | undefined, maxLen = 4000): string {
  const clean = String(raw || '').trim();
  return clean.length > maxLen ? clean.slice(0, maxLen) : clean;
}

function sanitizeSingleLine(raw: string | undefined, maxLen = 200): string {
  return sanitizeText(String(raw || '').replace(/[\r\n]+/g, ' '), maxLen);
}

export function normalizeEducationTopics(topics: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of topics) {
    const clean = sanitizeSingleLine(raw, 40);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 16) break;
  }
  return out;
}

export function assertSafePatientEducationMessage(text: string): string {
  const clean = sanitizeSingleLine(text, 240);
  if (!clean) return '';
  if (
    containsClinicalPhiInAnnouncement(clean) ||
    RESTRICTED_PHI_SHARE_PATTERNS.some((rx) => rx.test(clean))
  ) {
    throw new Error(
      'Patient-facing education notes and reminders must not disclose diagnosis, prescription dosages, or confidential consultation details.'
    );
  }
  return clean;
}

// ==========================================
// RBAC & Permission Helpers
// ==========================================

function checkModulePerm(
  actor: PatientEducationActor | null | undefined,
  action: 'view' | 'create' | 'edit' | 'approve' | 'cancel' | 'export' | 'manage',
  rolePermissions?: RolePermissionsMatrix
): boolean {
  if (!actor || actor.isPatientSession || !actor.role) return false;
  if (actor.status && actor.status !== 'active') return false;
  if (actor.role === 'Accountant') return false;
  const matrix = rolePermissions || DEFAULT_ROLE_PERMISSIONS;
  return hasModulePermission(matrix, actor.role, 'patientEducation', action);
}

export function canAccessPatientEducationModule(
  actor?: PatientEducationActor | null,
  rolePermissions?: RolePermissionsMatrix
): boolean {
  return checkModulePerm(actor, 'view', rolePermissions);
}

export function canAuthorEducationDraft(
  actor?: PatientEducationActor | null,
  category?: EducationContentCategory,
  existing?: PatientEducationResourceRecord,
  rolePermissions?: RolePermissionsMatrix
): boolean {
  if (!actor || actor.isPatientSession) return false;
  const action = existing ? 'edit' : 'create';
  if (!checkModulePerm(actor, action, rolePermissions)) return false;
  if (existing && existing.branchId !== 'all' && !canStaffAccessBranch(actor, existing.branchId)) {
    return false;
  }
  if (actor.role === 'Doctor' || actor.role === 'Admin') return true;
  if (actor.role === 'Pharmacist') {
    const targetCategory = existing ? existing.category : category;
    if (targetCategory !== 'Medicine Safety Education') return false;
    if (existing && existing.authorUid !== actor.uid) return false;
    return true;
  }
  return false;
}

/**
 * Strictly requires active Doctor role for medical/clinical content approval.
 */
export function canDoctorApproveEducation(
  actor?: PatientEducationActor | null,
  rolePermissions?: RolePermissionsMatrix
): boolean {
  if (!actor || actor.isPatientSession || actor.role !== 'Doctor') return false;
  return checkModulePerm(actor, 'approve', rolePermissions);
}

export function canPublishOrArchiveEducation(
  actor?: PatientEducationActor | null,
  rolePermissions?: RolePermissionsMatrix
): boolean {
  if (!actor || actor.isPatientSession) return false;
  if (actor.role !== 'Doctor' && actor.role !== 'Admin') return false;
  return (
    checkModulePerm(actor, 'approve', rolePermissions) ||
    checkModulePerm(actor, 'manage', rolePermissions) ||
    checkModulePerm(actor, 'cancel', rolePermissions)
  );
}

export function canShareEducationResource(
  actor?: PatientEducationActor | null,
  resource?: PatientEducationResourceRecord | null,
  rolePermissions?: RolePermissionsMatrix
): boolean {
  if (!actor || actor.isPatientSession || !actor.role) return false;
  if (!checkModulePerm(actor, 'create', rolePermissions)) return false;
  if (resource) {
    if (resource.status !== 'Published' || !resource.doctorApproved) return false;
    if (resource.branchId !== 'all' && !canStaffAccessBranch(actor, resource.branchId)) {
      return false;
    }
  }
  if (actor.role === 'Doctor' || actor.role === 'Admin') return true;
  if (actor.role === 'Pharmacist') {
    return resource ? resource.category === 'Medicine Safety Education' : true;
  }
  if (actor.role === 'Receptionist') {
    return resource ? GENERAL_RECEPTION_SHARE_CATEGORIES.includes(resource.category) : true;
  }
  return false;
}

export function canManagePreventiveProgrammes(
  actor?: PatientEducationActor | null,
  rolePermissions?: RolePermissionsMatrix
): boolean {
  if (!actor || actor.isPatientSession) return false;
  if (actor.role !== 'Doctor' && actor.role !== 'Admin') return false;
  return (
    checkModulePerm(actor, 'manage', rolePermissions) ||
    checkModulePerm(actor, 'create', rolePermissions)
  );
}

export function canExportEducationAnalytics(
  actor?: PatientEducationActor | null,
  rolePermissions?: RolePermissionsMatrix
): boolean {
  if (!actor || actor.isPatientSession) return false;
  if (actor.role !== 'Doctor' && actor.role !== 'Admin') return false;
  return checkModulePerm(actor, 'export', rolePermissions);
}

export function canStaffViewEducationResource(
  actor: PatientEducationActor | null | undefined,
  resource: PatientEducationResourceRecord,
  rolePermissions?: RolePermissionsMatrix
): boolean {
  if (!canAccessPatientEducationModule(actor, rolePermissions) || !actor) return false;
  if (resource.branchId !== 'all' && !canStaffAccessBranch(actor, resource.branchId)) {
    return false;
  }
  if (actor.role === 'Admin' || actor.role === 'Doctor') return true;
  if (actor.role === 'Pharmacist') {
    if (resource.authorUid === actor.uid && resource.category === 'Medicine Safety Education') {
      return true;
    }
    return resource.status === 'Published' && resource.doctorApproved;
  }
  if (actor.role === 'Receptionist') {
    return resource.status === 'Published' && resource.doctorApproved;
  }
  return false;
}

export function filterEducationResourcesForStaff(
  resources: PatientEducationResourceRecord[],
  actor?: PatientEducationActor | null,
  rolePermissions?: RolePermissionsMatrix
): PatientEducationResourceRecord[] {
  if (!canAccessPatientEducationModule(actor, rolePermissions)) return [];
  return resources
    .filter((r) => canStaffViewEducationResource(actor, r, rolePermissions))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

// ==========================================
// Patient Portal Published-Only Projection
// ==========================================

/**
 * Patients strictly view Published & Doctor-Approved education guides.
 * Drafts, Under Review, Approved-but-unpublished, Archived items, and internal review notes
 * are completely excluded.
 */
export function filterPublishedEducationForPatient(
  resources: PatientEducationResourceRecord[],
  patientBranchId?: string
): PatientEducationPortalResourceView[] {
  return resources
    .filter(
      (r) =>
        r.status === 'Published' &&
        r.doctorApproved === true &&
        Boolean(r.approvedByDoctorUid) &&
        (r.branchId === 'all' || !patientBranchId || r.branchId === patientBranchId)
    )
    .map((r) => ({
      id: r.id,
      resourceCode: r.resourceCode,
      contentType: r.contentType,
      category: r.category,
      topics: [...r.topics],
      titleEn: r.titleEn,
      titleHi: r.titleHi,
      summaryEn: r.summaryEn,
      summaryHi: r.summaryHi,
      contentEn: r.contentEn,
      contentHi: r.contentHi,
      ...(r.ageGroupGuidance ? { ageGroupGuidance: r.ageGroupGuidance } : {}),
      branchId: r.branchId,
      versionNumber: r.versionNumber,
      effectiveDate: r.effectiveDate,
      reviewDueDate: r.reviewDueDate,
      ...(r.approvedByDoctorName ? { approvedByDoctorName: r.approvedByDoctorName } : {}),
      ...(r.publishedAt ? { publishedAt: r.publishedAt } : {}),
      nonClinicalDisclaimer: r.nonClinicalDisclaimer,
    }))
    .sort((a, b) => (b.publishedAt || b.effectiveDate).localeCompare(a.publishedAt || a.effectiveDate));
}

export function resolveLocalizedEducationFields(
  item: Pick<
    PatientEducationPortalResourceView,
    'titleEn' | 'titleHi' | 'summaryEn' | 'summaryHi' | 'contentEn' | 'contentHi'
  >,
  language: 'en' | 'hi'
): { title: string; summary: string; content: string; usedLanguage: 'en' | 'hi' } {
  if (language === 'hi' && item.titleHi.trim() && item.contentHi.trim()) {
    return {
      title: item.titleHi,
      summary: item.summaryHi.trim() || item.summaryEn,
      content: item.contentHi,
      usedLanguage: 'hi',
    };
  }
  return {
    title: item.titleEn,
    summary: item.summaryEn,
    content: item.contentEn,
    usedLanguage: 'en',
  };
}

// ==========================================
// Review Lifecycle, Codes & Versioning
// ==========================================

export function getEducationReviewDueState(
  reviewDueDate: string,
  referenceDate = new Date().toISOString().slice(0, 10)
): { state: EducationReviewDueState; daysRemaining: number } {
  const days: number = Number(calculateDaysUntilDate(reviewDueDate, referenceDate) ?? 0);
  if (days < 0) return { state: 'Overdue', daysRemaining: days };
  if (days <= EDUCATION_REVIEW_DUE_SOON_DAYS) return { state: 'Due Soon', daysRemaining: days };
  return { state: 'Current', daysRemaining: days };
}

export function generateEducationResourceCode(
  existing: PatientEducationResourceRecord[],
  dateIso = new Date().toISOString()
): string {
  const year = dateIso.slice(0, 4) || String(new Date().getUTCFullYear());
  let maxNum = 0;
  const rx = new RegExp(`EDU-${year}-(\\d+)`, 'i');
  for (const r of existing) {
    const m = rx.exec(r.resourceCode || '');
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `EDU-${year}-${String(maxNum + 1).padStart(4, '0')}`;
}

export function generateEducationShareCode(
  existing: PatientEducationShareRecord[],
  dateIso = new Date().toISOString()
): string {
  const year = dateIso.slice(0, 4) || String(new Date().getUTCFullYear());
  let maxNum = 0;
  const rx = new RegExp(`EDS-${year}-(\\d+)`, 'i');
  for (const s of existing) {
    const m = rx.exec(s.shareCode || '');
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `EDS-${year}-${String(maxNum + 1).padStart(4, '0')}`;
}

export function generatePreventiveProgrammeCode(
  existing: PreventiveCareProgrammeRecord[],
  dateIso = new Date().toISOString()
): string {
  const year = dateIso.slice(0, 4) || String(new Date().getUTCFullYear());
  let maxNum = 0;
  const rx = new RegExp(`PRV-${year}-(\\d+)`, 'i');
  for (const p of existing) {
    const m = rx.exec(p.programCode || '');
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `PRV-${year}-${String(maxNum + 1).padStart(4, '0')}`;
}

export function generatePreventiveReminderCode(
  existing: PreventiveCareReminderRecord[],
  dateIso = new Date().toISOString()
): string {
  const year = dateIso.slice(0, 4) || String(new Date().getUTCFullYear());
  let maxNum = 0;
  const rx = new RegExp(`PRM-${year}-(\\d+)`, 'i');
  for (const r of existing) {
    const m = rx.exec(r.reminderCode || '');
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `PRM-${year}-${String(maxNum + 1).padStart(4, '0')}`;
}

function makeEduAuditEntry(params: {
  action: PatientEducationAuditEntry['action'];
  actor: PatientEducationActor;
  versionNumber: number;
  details: string;
  timestamp: string;
  reason?: string;
}): PatientEducationAuditEntry {
  return {
    id: `eduaud_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    timestamp: params.timestamp,
    action: params.action,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role || 'Admin',
    versionNumber: params.versionNumber,
    details: sanitizeSingleLine(params.details, 300),
    ...(params.reason ? { reason: sanitizeSingleLine(params.reason, 200) } : {}),
  };
}

function buildVersionSnapshot(params: {
  versionNumber: number;
  titleEn: string;
  titleHi: string;
  summaryEn: string;
  summaryHi: string;
  contentEn: string;
  contentHi: string;
  category: EducationContentCategory;
  contentType: EducationContentType;
  topics: string[];
  status: EducationContentStatus;
  effectiveDate: string;
  reviewDueDate: string;
  savedAt: string;
  actor: PatientEducationActor;
  changeNote: string;
  approvedByDoctorUid?: string;
  approvedByDoctorName?: string;
  approvedAt?: string;
  publishedByUid?: string;
  publishedByName?: string;
  publishedAt?: string;
}): PatientEducationVersionSnapshot {
  return {
    versionNumber: params.versionNumber,
    titleEn: params.titleEn,
    titleHi: params.titleHi,
    summaryEn: params.summaryEn,
    summaryHi: params.summaryHi,
    contentEn: params.contentEn,
    contentHi: params.contentHi,
    category: params.category,
    contentType: params.contentType,
    topics: [...params.topics],
    status: params.status,
    effectiveDate: params.effectiveDate,
    reviewDueDate: params.reviewDueDate,
    savedAt: params.savedAt,
    savedByUid: params.actor.uid,
    savedByName: params.actor.name,
    savedByRole: params.actor.role || 'Doctor',
    changeNote: sanitizeSingleLine(params.changeNote, 240),
    ...(params.approvedByDoctorUid ? { approvedByDoctorUid: params.approvedByDoctorUid } : {}),
    ...(params.approvedByDoctorName ? { approvedByDoctorName: params.approvedByDoctorName } : {}),
    ...(params.approvedAt ? { approvedAt: params.approvedAt } : {}),
    ...(params.publishedByUid ? { publishedByUid: params.publishedByUid } : {}),
    ...(params.publishedByName ? { publishedByName: params.publishedByName } : {}),
    ...(params.publishedAt ? { publishedAt: params.publishedAt } : {}),
  };
}

function validateEducationDates(effectiveDate: string, reviewDueDate: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) {
    throw new Error('Effective date must use YYYY-MM-DD format.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(reviewDueDate)) {
    throw new Error('Review-due date must use YYYY-MM-DD format.');
  }
  if (reviewDueDate < effectiveDate) {
    throw new Error('Review-due date cannot precede effective date.');
  }
}

export function createEducationDraft(params: {
  actor: PatientEducationActor;
  existingResources: PatientEducationResourceRecord[];
  contentType: EducationContentType;
  category: EducationContentCategory;
  topics: string[];
  titleEn: string;
  titleHi: string;
  summaryEn: string;
  summaryHi: string;
  contentEn: string;
  contentHi: string;
  ageGroupGuidance?: string;
  branchId: string;
  effectiveDate: string;
  reviewDueDate: string;
  nowIso?: string;
  rolePermissions?: RolePermissionsMatrix;
}): PatientEducationResourceRecord {
  if (!canAuthorEducationDraft(params.actor, params.category, undefined, params.rolePermissions)) {
    throw new Error('Access denied: role cannot author drafts in this education category.');
  }
  const titleEn = sanitizeSingleLine(params.titleEn, 180);
  const titleHi = sanitizeSingleLine(params.titleHi, 180);
  const summaryEn = sanitizeText(params.summaryEn, 500);
  const summaryHi = sanitizeText(params.summaryHi, 500);
  const contentEn = sanitizeText(params.contentEn, 10000);
  const contentHi = sanitizeText(params.contentHi, 10000);
  if (!titleEn || !summaryEn || !contentEn) {
    throw new Error('English title, summary, and content are required.');
  }
  if (!titleHi || !summaryHi || !contentHi) {
    throw new Error('Hindi title, summary, and content are required for bilingual accessibility.');
  }
  validateEducationDates(params.effectiveDate, params.reviewDueDate);

  const nowIso = params.nowIso || new Date().toISOString();
  const resourceCode = generateEducationResourceCode(params.existingResources, nowIso);
  const id = `edu_${resourceCode.toLowerCase().replace(/[^a-z0-9_]+/g, '_')}`;
  const topics = normalizeEducationTopics(params.topics);
  const snapshot = buildVersionSnapshot({
    versionNumber: 1,
    titleEn,
    titleHi,
    summaryEn,
    summaryHi,
    contentEn,
    contentHi,
    category: params.category,
    contentType: params.contentType,
    topics,
    status: 'Draft',
    effectiveDate: params.effectiveDate,
    reviewDueDate: params.reviewDueDate,
    savedAt: nowIso,
    actor: params.actor,
    changeNote: 'Initial bilingual draft created.',
  });

  return {
    id,
    resourceCode,
    contentType: params.contentType,
    category: params.category,
    topics,
    titleEn,
    titleHi,
    summaryEn,
    summaryHi,
    contentEn,
    contentHi,
    ...(params.ageGroupGuidance?.trim()
      ? { ageGroupGuidance: sanitizeSingleLine(params.ageGroupGuidance, 80) }
      : {}),
    branchId: params.branchId || 'all',
    status: 'Draft',
    versionNumber: 1,
    versions: [snapshot],
    effectiveDate: params.effectiveDate,
    reviewDueDate: params.reviewDueDate,
    authorUid: params.actor.uid,
    authorName: params.actor.name,
    authorRole: params.actor.role || 'Doctor',
    doctorApproved: false,
    aiContentReviewedNotice: PATIENT_EDUCATION_DISCLOSURES.noAiClinicalDecisionNotice,
    nonClinicalDisclaimer: PATIENT_EDUCATION_DISCLOSURES.clinicalReviewNotice,
    lockVersion: 1,
    auditHistory: [
      makeEduAuditEntry({
        action: 'Created Draft',
        actor: params.actor,
        versionNumber: 1,
        details: `Created bilingual v1 draft (${params.category}).`,
        timestamp: nowIso,
      }),
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function editEducationDraft(params: {
  actor: PatientEducationActor;
  existing: PatientEducationResourceRecord;
  titleEn: string;
  titleHi: string;
  summaryEn: string;
  summaryHi: string;
  contentEn: string;
  contentHi: string;
  category: EducationContentCategory;
  contentType: EducationContentType;
  topics: string[];
  ageGroupGuidance?: string;
  effectiveDate: string;
  reviewDueDate: string;
  changeNote?: string;
  nowIso?: string;
  rolePermissions?: RolePermissionsMatrix;
}): PatientEducationResourceRecord {
  if (
    params.existing.status === 'Published' ||
    params.existing.status === 'Approved' ||
    params.existing.status === 'Archived'
  ) {
    throw new Error(
      'Approved, published, or archived education guides cannot be edited in place. Start a new version for clinical review.'
    );
  }
  if (!canAuthorEducationDraft(params.actor, params.category, params.existing, params.rolePermissions)) {
    throw new Error('Access denied: role cannot edit this education draft.');
  }
  const titleEn = sanitizeSingleLine(params.titleEn, 180);
  const titleHi = sanitizeSingleLine(params.titleHi, 180);
  const summaryEn = sanitizeText(params.summaryEn, 500);
  const summaryHi = sanitizeText(params.summaryHi, 500);
  const contentEn = sanitizeText(params.contentEn, 10000);
  const contentHi = sanitizeText(params.contentHi, 10000);
  if (!titleEn || !summaryEn || !contentEn || !titleHi || !summaryHi || !contentHi) {
    throw new Error('Bilingual EN and HI titles, summaries, and contents are required.');
  }
  validateEducationDates(params.effectiveDate, params.reviewDueDate);

  const nowIso = params.nowIso || new Date().toISOString();
  const topics = normalizeEducationTopics(params.topics);
  const nextSnapshot = buildVersionSnapshot({
    versionNumber: params.existing.versionNumber,
    titleEn,
    titleHi,
    summaryEn,
    summaryHi,
    contentEn,
    contentHi,
    category: params.category,
    contentType: params.contentType,
    topics,
    status: 'Draft',
    effectiveDate: params.effectiveDate,
    reviewDueDate: params.reviewDueDate,
    savedAt: nowIso,
    actor: params.actor,
    changeNote: params.changeNote || 'Updated draft text prior to clinical approval.',
  });

  const updatedVersions = params.existing.versions.map((v) =>
    v.versionNumber === params.existing.versionNumber ? nextSnapshot : v
  );

  return {
    ...params.existing,
    contentType: params.contentType,
    category: params.category,
    topics,
    titleEn,
    titleHi,
    summaryEn,
    summaryHi,
    contentEn,
    contentHi,
    ageGroupGuidance: params.ageGroupGuidance?.trim()
      ? sanitizeSingleLine(params.ageGroupGuidance, 80)
      : undefined,
    effectiveDate: params.effectiveDate,
    reviewDueDate: params.reviewDueDate,
    status: 'Draft',
    doctorApproved: false,
    versions: updatedVersions,
    lockVersion: params.existing.lockVersion + 1,
    auditHistory: [
      ...params.existing.auditHistory,
      makeEduAuditEntry({
        action: 'Edited Draft',
        actor: params.actor,
        versionNumber: params.existing.versionNumber,
        details: sanitizeSingleLine(params.changeNote || 'Draft revised before approval.', 200),
        timestamp: nowIso,
      }),
    ],
    updatedAt: nowIso,
  };
}

export function submitEducationForReview(params: {
  actor: PatientEducationActor;
  existing: PatientEducationResourceRecord;
  reviewerUid?: string;
  reviewerName?: string;
  nowIso?: string;
  rolePermissions?: RolePermissionsMatrix;
}): PatientEducationResourceRecord {
  if (params.existing.status !== 'Draft') {
    throw new Error('Only Draft guides can be submitted for Doctor review.');
  }
  if (!canAuthorEducationDraft(params.actor, params.existing.category, params.existing, params.rolePermissions)) {
    throw new Error('Access denied: role cannot submit this education guide for review.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const updatedVersions = params.existing.versions.map((v) =>
    v.versionNumber === params.existing.versionNumber
      ? { ...v, status: 'Under Review' as const, savedAt: nowIso }
      : v
  );
  return {
    ...params.existing,
    status: 'Under Review',
    doctorApproved: false,
    ...(params.reviewerUid ? { assignedReviewerUid: params.reviewerUid } : {}),
    ...(params.reviewerName ? { assignedReviewerName: params.reviewerName } : {}),
    versions: updatedVersions,
    lockVersion: params.existing.lockVersion + 1,
    auditHistory: [
      ...params.existing.auditHistory,
      makeEduAuditEntry({
        action: 'Submitted for Review',
        actor: params.actor,
        versionNumber: params.existing.versionNumber,
        details: params.reviewerName
          ? `Submitted v${params.existing.versionNumber} for Doctor review (${params.reviewerName}).`
          : `Submitted v${params.existing.versionNumber} for Doctor review.`,
        timestamp: nowIso,
      }),
    ],
    updatedAt: nowIso,
  };
}

export function doctorApproveEducation(params: {
  actor: PatientEducationActor;
  existing: PatientEducationResourceRecord;
  reviewNotes?: string;
  publishImmediately?: boolean;
  nowIso?: string;
  rolePermissions?: RolePermissionsMatrix;
}): PatientEducationResourceRecord {
  if (!canDoctorApproveEducation(params.actor, params.rolePermissions)) {
    throw new Error('Clinical governance rule: only an active Doctor can approve medical education content.');
  }
  if (params.existing.status !== 'Under Review' && params.existing.status !== 'Draft') {
    throw new Error('Only Draft or Under Review guides can be clinically approved.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const nextStatus: EducationContentStatus = params.publishImmediately ? 'Published' : 'Approved';
  const cleanNotes = sanitizeSingleLine(params.reviewNotes || 'Clinically reviewed and approved.', 240);

  const updatedVersions = params.existing.versions.map((v) =>
    v.versionNumber === params.existing.versionNumber
      ? {
          ...v,
          status: nextStatus,
          approvedByDoctorUid: params.actor.uid,
          approvedByDoctorName: params.actor.name,
          approvedAt: nowIso,
          ...(params.publishImmediately
            ? {
                publishedByUid: params.actor.uid,
                publishedByName: params.actor.name,
                publishedAt: nowIso,
              }
            : {}),
        }
      : v
  );

  const auditEntries: PatientEducationAuditEntry[] = [
    makeEduAuditEntry({
      action: 'Doctor Approved',
      actor: params.actor,
      versionNumber: params.existing.versionNumber,
      details: cleanNotes,
      timestamp: nowIso,
    }),
  ];

  if (params.publishImmediately) {
    auditEntries.push(
      makeEduAuditEntry({
        action: 'Published',
        actor: params.actor,
        versionNumber: params.existing.versionNumber,
        details: `Published bilingual v${params.existing.versionNumber} after Doctor approval.`,
        timestamp: nowIso,
      })
    );
  }

  return {
    ...params.existing,
    status: nextStatus,
    doctorApproved: true,
    approvedByDoctorUid: params.actor.uid,
    approvedByDoctorName: params.actor.name,
    approvedAt: nowIso,
    reviewNotes: cleanNotes,
    ...(params.publishImmediately
      ? {
          publishedByUid: params.actor.uid,
          publishedByName: params.actor.name,
          publishedAt: nowIso,
        }
      : {}),
    versions: updatedVersions,
    lockVersion: params.existing.lockVersion + 1,
    auditHistory: [...params.existing.auditHistory, ...auditEntries],
    updatedAt: nowIso,
  };
}

export function requestEducationRevision(params: {
  actor: PatientEducationActor;
  existing: PatientEducationResourceRecord;
  reviewNotes: string;
  nowIso?: string;
  rolePermissions?: RolePermissionsMatrix;
}): PatientEducationResourceRecord {
  if (!canDoctorApproveEducation(params.actor, params.rolePermissions)) {
    throw new Error('Only an active Doctor can return clinical education content for revision.');
  }
  const reason = sanitizeSingleLine(params.reviewNotes, 240);
  if (!reason) {
    throw new Error('Please specify clinical revision feedback before returning to Draft.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const updatedVersions = params.existing.versions.map((v) =>
    v.versionNumber === params.existing.versionNumber ? { ...v, status: 'Draft' as const } : v
  );
  return {
    ...params.existing,
    status: 'Draft',
    doctorApproved: false,
    reviewNotes: reason,
    versions: updatedVersions,
    lockVersion: params.existing.lockVersion + 1,
    auditHistory: [
      ...params.existing.auditHistory,
      makeEduAuditEntry({
        action: 'Revision Requested',
        actor: params.actor,
        versionNumber: params.existing.versionNumber,
        details: 'Returned to Draft for clinical/language revision.',
        reason,
        timestamp: nowIso,
      }),
    ],
    updatedAt: nowIso,
  };
}

export function publishEducation(params: {
  actor: PatientEducationActor;
  existing: PatientEducationResourceRecord;
  nowIso?: string;
  rolePermissions?: RolePermissionsMatrix;
}): PatientEducationResourceRecord {
  if (!canPublishOrArchiveEducation(params.actor, params.rolePermissions)) {
    throw new Error('Access denied: only Doctor or Admin can publish approved guides.');
  }
  if (!params.existing.doctorApproved || !params.existing.approvedByDoctorUid || params.existing.status !== 'Approved') {
    throw new Error('Mandatory clinical rule: content must be Doctor-Approved before publication.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const updatedVersions = params.existing.versions.map((v) =>
    v.versionNumber === params.existing.versionNumber
      ? {
          ...v,
          status: 'Published' as const,
          publishedByUid: params.actor.uid,
          publishedByName: params.actor.name,
          publishedAt: nowIso,
        }
      : v
  );
  return {
    ...params.existing,
    status: 'Published',
    publishedByUid: params.actor.uid,
    publishedByName: params.actor.name,
    publishedAt: nowIso,
    versions: updatedVersions,
    lockVersion: params.existing.lockVersion + 1,
    auditHistory: [
      ...params.existing.auditHistory,
      makeEduAuditEntry({
        action: 'Published',
        actor: params.actor,
        versionNumber: params.existing.versionNumber,
        details: `Published v${params.existing.versionNumber} to Patient Portal.`,
        timestamp: nowIso,
      }),
    ],
    updatedAt: nowIso,
  };
}

export function archiveOrWithdrawEducation(params: {
  actor: PatientEducationActor;
  existing: PatientEducationResourceRecord;
  reason: string;
  isWithdrawal?: boolean;
  nowIso?: string;
  rolePermissions?: RolePermissionsMatrix;
}): PatientEducationResourceRecord {
  if (!canPublishOrArchiveEducation(params.actor, params.rolePermissions)) {
    throw new Error('Access denied: only authorized Doctor or Admin can archive or withdraw content.');
  }
  const cleanReason = sanitizeSingleLine(params.reason, 240);
  if (!cleanReason) {
    throw new Error('Archive or withdrawal reason is required for audit trail.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const updatedVersions = params.existing.versions.map((v) =>
    v.versionNumber === params.existing.versionNumber ? { ...v, status: 'Archived' as const } : v
  );
  return {
    ...params.existing,
    status: 'Archived',
    archivedByUid: params.actor.uid,
    archivedByName: params.actor.name,
    archivedAt: nowIso,
    archiveReason: cleanReason,
    versions: updatedVersions,
    lockVersion: params.existing.lockVersion + 1,
    auditHistory: [
      ...params.existing.auditHistory,
      makeEduAuditEntry({
        action: params.isWithdrawal ? 'Withdrawn' : 'Archived',
        actor: params.actor,
        versionNumber: params.existing.versionNumber,
        details: params.isWithdrawal ? 'Withdrawn from Patient Portal.' : 'Archived resource.',
        reason: cleanReason,
        timestamp: nowIso,
      }),
    ],
    updatedAt: nowIso,
  };
}

export function startEducationNewVersion(params: {
  actor: PatientEducationActor;
  existing: PatientEducationResourceRecord;
  changeNote: string;
  effectiveDate?: string;
  reviewDueDate?: string;
  nowIso?: string;
  rolePermissions?: RolePermissionsMatrix;
}): PatientEducationResourceRecord {
  if (!canAuthorEducationDraft(params.actor, params.existing.category, { ...params.existing, status: 'Draft' }, params.rolePermissions)) {
    throw new Error('Access denied: role cannot start a new version for this guide.');
  }
  const cleanChangeNote = sanitizeSingleLine(params.changeNote, 240);
  if (!cleanChangeNote) {
    throw new Error('Please enter a change note explaining this new version.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const nextVersion = params.existing.versionNumber + 1;
  const effDate = params.effectiveDate || nowIso.slice(0, 10);
  const revDate = params.reviewDueDate || params.existing.reviewDueDate;
  validateEducationDates(effDate, revDate);

  const nextSnapshot = buildVersionSnapshot({
    versionNumber: nextVersion,
    titleEn: params.existing.titleEn,
    titleHi: params.existing.titleHi,
    summaryEn: params.existing.summaryEn,
    summaryHi: params.existing.summaryHi,
    contentEn: params.existing.contentEn,
    contentHi: params.existing.contentHi,
    category: params.existing.category,
    contentType: params.existing.contentType,
    topics: params.existing.topics,
    status: 'Draft',
    effectiveDate: effDate,
    reviewDueDate: revDate,
    savedAt: nowIso,
    actor: params.actor,
    changeNote: cleanChangeNote,
  });

  return {
    ...params.existing,
    status: 'Draft',
    versionNumber: nextVersion,
    versions: [...params.existing.versions, nextSnapshot],
    effectiveDate: effDate,
    reviewDueDate: revDate,
    doctorApproved: false,
    approvedByDoctorUid: undefined,
    approvedByDoctorName: undefined,
    approvedAt: undefined,
    publishedByUid: undefined,
    publishedByName: undefined,
    publishedAt: undefined,
    archivedByUid: undefined,
    archivedByName: undefined,
    archivedAt: undefined,
    archiveReason: undefined,
    lockVersion: params.existing.lockVersion + 1,
    auditHistory: [
      ...params.existing.auditHistory,
      makeEduAuditEntry({
        action: 'Started New Version',
        actor: params.actor,
        versionNumber: nextVersion,
        details: `Started v${nextVersion} draft: ${cleanChangeNote}`,
        timestamp: nowIso,
      }),
    ],
    updatedAt: nowIso,
  };
}

// ==========================================
// Patient Education Sharing & Revocation
// ==========================================

export function shareEducationWithPatient(params: {
  actor: PatientEducationActor;
  resource: PatientEducationResourceRecord;
  patient: Pick<Patient, 'id' | 'patientId' | 'name' | 'portalUid' | 'branchId'>;
  context: PatientEducationShareContext;
  consultationId?: string;
  followUpId?: string;
  programmeId?: string;
  patientSafeNote?: string;
  existingShares: PatientEducationShareRecord[];
  consents?: PatientConsentRecord[];
  preferences?: PatientCommunicationPreferences | null;
  nowIso?: string;
  rolePermissions?: RolePermissionsMatrix;
}): {
  share: PatientEducationShareRecord;
  notification?: AppNotification;
} {
  if (!canShareEducationResource(params.actor, params.resource, params.rolePermissions)) {
    throw new Error(
      'Access denied or invalid resource: only published Doctor-approved materials authorized for your role may be shared.'
    );
  }
  const contextId = params.consultationId || params.followUpId || params.programmeId || '';
  const duplicate = params.existingShares.find(
    (s) =>
      s.status !== 'Revoked' &&
      s.resourceId === params.resource.id &&
      (s.patientId === params.patient.id ||
        (params.patient.patientId && s.patientCode === params.patient.patientId)) &&
      s.sharedFromContext === params.context &&
      ((s.consultationId || s.followUpId || s.programmeId || '') === contextId)
  );
  if (duplicate) {
    throw new Error(
      `This educational guide (${params.resource.resourceCode}) is already actively shared for this patient in this ${params.context} context.`
    );
  }

  const cleanNote = params.patientSafeNote
    ? assertSafePatientEducationMessage(params.patientSafeNote)
    : undefined;
  const nowIso = params.nowIso || new Date().toISOString();
  const shareCode = generateEducationShareCode(params.existingShares, nowIso);
  const safeSuffix = `${params.patient.id}_${params.resource.id}_${params.context}_${Date.now()}`
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 72);
  const shareId = `edushare_${safeSuffix}`;

  const consentCheck = params.patient.portalUid
    ? evaluatePatientCommunicationEligibility({
        type: 'education_resource_shared',
        preferences: params.preferences,
        consents: params.consents,
        patientUid: params.patient.portalUid,
      })
    : { allowed: true };

  const share: PatientEducationShareRecord = {
    id: shareId,
    shareCode,
    resourceId: params.resource.id,
    resourceCode: params.resource.resourceCode,
    resourceCategory: params.resource.category,
    resourceTitleEn: params.resource.titleEn,
    resourceTitleHi: params.resource.titleHi,
    resourceVersion: params.resource.versionNumber,
    patientId: params.patient.id,
    ...(params.patient.patientId ? { patientCode: params.patient.patientId } : {}),
    ...(params.patient.portalUid ? { patientUid: params.patient.portalUid } : {}),
    patientName: params.patient.name,
    branchId: params.patient.branchId || (params.resource.branchId !== 'all' ? params.resource.branchId : 'branch-main'),
    sharedFromContext: params.context,
    ...(params.consultationId ? { consultationId: params.consultationId } : {}),
    ...(params.followUpId ? { followUpId: params.followUpId } : {}),
    ...(params.programmeId ? { programmeId: params.programmeId } : {}),
    ...(cleanNote ? { patientSafeNote: cleanNote } : {}),
    sharedByUid: params.actor.uid,
    sharedByName: params.actor.name,
    sharedByRole: params.actor.role || 'Doctor',
    sharedAt: nowIso,
    status: 'Active',
    consentChecked: true,
    nonDiagnosticNotice: PATIENT_EDUCATION_DISCLOSURES.nonDiagnosticReminderNotice,
    history: [
      {
        id: `shist_${Date.now()}`,
        timestamp: nowIso,
        action: 'Shared',
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        actorRole: params.actor.role || 'Doctor',
        details: `Shared ${params.resource.resourceCode} (${params.context}).`,
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  let notification: AppNotification | undefined;
  if (params.patient.portalUid && consentCheck.allowed) {
    notification = createSafeNotification({
      recipientUid: params.patient.portalUid,
      recipientPatientId: params.patient.patientId || params.patient.id,
      recipientRoles: [],
      title: `Health Guide Shared: ${sanitizeSingleLine(params.resource.titleEn, 80)}`,
      message: sanitizeNotificationText(
        `Your care team shared a general educational guide (${params.resource.resourceCode}). Open Health Education & Guides in your Patient Portal to view it.`,
        210
      ),
      type: 'education_resource_shared',
      category: 'patient_education',
      relatedRecordId: share.id,
      actionModule: 'patientEducation',
      createdByUid: params.actor.uid,
      dedupKey: `education_share__${params.patient.portalUid}__${params.resource.id}__${nowIso.slice(0, 10)}`,
    });
  }

  return { share, notification };
}

export function acknowledgeEducationShare(params: {
  share: PatientEducationShareRecord;
  patientUid: string;
  patientDocId?: string;
  patientCode?: string;
  actorName: string;
  nowIso?: string;
}): PatientEducationShareRecord {
  if (params.share.status === 'Revoked') {
    throw new Error('Revoked educational links cannot be acknowledged.');
  }
  const matchesUid = params.share.patientUid && params.share.patientUid === params.patientUid;
  const matchesDoc = params.patientDocId && params.share.patientId === params.patientDocId;
  const matchesCode = params.patientCode && params.share.patientCode === params.patientCode;
  if (!matchesUid && !matchesDoc && !matchesCode) {
    throw new Error('Access denied: patients can only acknowledge guides shared with their own account.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  if (params.share.status === 'Acknowledged') return params.share;
  return {
    ...params.share,
    status: 'Acknowledged',
    acknowledgedAt: nowIso,
    acknowledgedByUid: params.patientUid,
    history: [
      ...params.share.history,
      {
        id: `shist_${Date.now()}`,
        timestamp: nowIso,
        action: 'Acknowledged',
        actorUid: params.patientUid,
        actorName: params.actorName,
        actorRole: 'Patient',
        details: 'Patient acknowledged educational guide.',
      },
    ],
    updatedAt: nowIso,
  };
}

export function revokeEducationShare(params: {
  actor: PatientEducationActor;
  share: PatientEducationShareRecord;
  reason: string;
  nowIso?: string;
  rolePermissions?: RolePermissionsMatrix;
}): PatientEducationShareRecord {
  if (!canAccessPatientEducationModule(params.actor, params.rolePermissions)) {
    throw new Error('Access denied: cannot revoke shared patient education link.');
  }
  if (
    params.actor.role !== 'Doctor' &&
    params.actor.role !== 'Admin' &&
    params.share.sharedByUid !== params.actor.uid
  ) {
    throw new Error('Only Doctor, Admin, or the original sharer can revoke this shared link.');
  }
  const cleanReason = sanitizeSingleLine(params.reason, 220);
  if (!cleanReason) {
    throw new Error('Revocation reason is required for audit trail.');
  }
  if (params.share.status === 'Revoked') return params.share;
  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...params.share,
    status: 'Revoked',
    revokedAt: nowIso,
    revokedByUid: params.actor.uid,
    revokedByName: params.actor.name,
    revokeReason: cleanReason,
    history: [
      ...params.share.history,
      {
        id: `shist_${Date.now()}`,
        timestamp: nowIso,
        action: 'Revoked',
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        actorRole: params.actor.role || 'Admin',
        details: 'Revoked active patient education share.',
        reason: cleanReason,
      },
    ],
    updatedAt: nowIso,
  };
}

// ==========================================
// Patient Bookmarks & Non-Clinical Feedback
// ==========================================

export function buildEducationBookmarkId(patientUid: string, resourceId: string): string {
  const cleanUid = patientUid.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const cleanRes = resourceId.replace(/[^a-zA-Z0-9_-]+/g, '_');
  return `edubmk_${cleanUid}_${cleanRes}`.slice(0, 120);
}

export function upsertEducationBookmarkOrView(params: {
  existing?: PatientEducationBookmarkRecord | null;
  patientUid: string;
  patientId: string;
  patientCode?: string;
  resource: Pick<PatientEducationResourceRecord, 'id' | 'resourceCode'>;
  toggleBookmark?: boolean;
  incrementView?: boolean;
  nowIso?: string;
}): PatientEducationBookmarkRecord {
  if (!params.patientUid || !params.patientId) {
    throw new Error('Verified patient session required to save bookmarks.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const id = buildEducationBookmarkId(params.patientUid, params.resource.id);
  const prevBookmarked = params.existing?.bookmarked ?? false;
  const prevViews = params.existing?.viewCount ?? 0;

  return {
    id,
    patientUid: params.patientUid,
    patientId: params.patientId,
    ...(params.patientCode ? { patientCode: params.patientCode } : {}),
    resourceId: params.resource.id,
    resourceCode: params.resource.resourceCode,
    bookmarked: params.toggleBookmark ? !prevBookmarked : prevBookmarked,
    viewCount: params.incrementView ? prevViews + 1 : prevViews,
    lastViewedAt: params.incrementView ? nowIso : params.existing?.lastViewedAt || nowIso,
    updatedAt: nowIso,
  };
}

export function submitPatientEducationFeedback(params: {
  patientUid: string;
  patientId: string;
  patientCode?: string;
  resource: Pick<PatientEducationPortalResourceView, 'id' | 'resourceCode' | 'branchId'>;
  helpful: boolean;
  languageUnderstandable: boolean;
  accessible: boolean;
  acknowledged: boolean;
  suggestions?: string;
  preferredLanguage?: 'en' | 'hi';
  nowIso?: string;
}): PatientEducationFeedbackRecord {
  if (!params.patientUid || !params.patientId) {
    throw new Error('Verified patient session required to submit feedback.');
  }
  const cleanSuggestions = params.suggestions
    ? sanitizeSingleLine(params.suggestions, 300)
    : undefined;
  const nowIso = params.nowIso || new Date().toISOString();
  const cleanUid = params.patientUid.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const cleanRes = params.resource.id.replace(/[^a-zA-Z0-9_-]+/g, '_');
  return {
    id: `edufb_${cleanUid}_${cleanRes}`.slice(0, 120),
    patientUid: params.patientUid,
    patientId: params.patientId,
    ...(params.patientCode ? { patientCode: params.patientCode } : {}),
    resourceId: params.resource.id,
    resourceCode: params.resource.resourceCode,
    branchId: params.resource.branchId || 'all',
    helpful: Boolean(params.helpful),
    languageUnderstandable: Boolean(params.languageUnderstandable),
    accessible: Boolean(params.accessible),
    acknowledged: Boolean(params.acknowledged),
    ...(cleanSuggestions ? { suggestions: cleanSuggestions } : {}),
    preferredLanguage: params.preferredLanguage || 'en',
    submittedAt: nowIso,
    updatedAt: nowIso,
  };
}

// ==========================================
// Preventive Care Programmes & Voluntary Opt-In
// ==========================================

export function createPreventiveProgramme(params: {
  actor: PatientEducationActor;
  existingProgrammes: PreventiveCareProgrammeRecord[];
  titleEn: string;
  titleHi: string;
  category: PreventiveProgrammeCategory;
  descriptionEn: string;
  descriptionHi: string;
  eligibilitySummary: string;
  ageGroupGuidance?: string;
  startDate: string;
  endDate: string;
  branchId: string;
  linkedResourceIds: string[];
  linkedFollowUpGuidance?: string;
  nowIso?: string;
  rolePermissions?: RolePermissionsMatrix;
}): PreventiveCareProgrammeRecord {
  if (!canManagePreventiveProgrammes(params.actor, params.rolePermissions)) {
    throw new Error('Access denied: only Doctor or Admin can create preventive care programmes.');
  }
  validateEducationDates(params.startDate, params.endDate);
  const titleEn = sanitizeSingleLine(params.titleEn, 180);
  const titleHi = sanitizeSingleLine(params.titleHi, 180);
  const descriptionEn = sanitizeText(params.descriptionEn, 2000);
  const descriptionHi = sanitizeText(params.descriptionHi, 2000);
  const eligibilitySummary = sanitizeSingleLine(params.eligibilitySummary, 400);
  if (!titleEn || !titleHi || !descriptionEn || !descriptionHi || !eligibilitySummary) {
    throw new Error('Bilingual titles, descriptions, and general eligibility summary are required.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const programCode = generatePreventiveProgrammeCode(params.existingProgrammes, nowIso);
  const isDoctor = params.actor.role === 'Doctor';

  return {
    id: `prv_${programCode.toLowerCase().replace(/[^a-z0-9_]+/g, '_')}`,
    programCode,
    titleEn,
    titleHi,
    category: params.category,
    descriptionEn,
    descriptionHi,
    eligibilitySummary,
    ...(params.ageGroupGuidance?.trim()
      ? { ageGroupGuidance: sanitizeSingleLine(params.ageGroupGuidance, 80) }
      : {}),
    startDate: params.startDate,
    endDate: params.endDate,
    branchId: params.branchId || 'all',
    status: isDoctor ? 'Approved' : 'Draft',
    linkedResourceIds: Array.from(new Set(params.linkedResourceIds)),
    ...(params.linkedFollowUpGuidance?.trim()
      ? { linkedFollowUpGuidance: sanitizeSingleLine(params.linkedFollowUpGuidance, 220) }
      : {}),
    ...(isDoctor
      ? {
          approvedByDoctorUid: params.actor.uid,
          approvedByDoctorName: params.actor.name,
          approvedAt: nowIso,
        }
      : {}),
    voluntaryNotice: PATIENT_EDUCATION_DISCLOSURES.voluntaryParticipationNotice,
    noAutoClinicalScheduleNotice: PATIENT_EDUCATION_DISCLOSURES.noAutoSchedulingNotice,
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdByRole: params.actor.role || 'Admin',
    lockVersion: 1,
    auditHistory: [
      {
        id: `paud_${Date.now()}`,
        timestamp: nowIso,
        action: isDoctor ? 'Created & Clinically Approved' : 'Created Programme Draft',
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        actorRole: params.actor.role || 'Admin',
        details: `Created preventive care programme ${programCode}.`,
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function transitionPreventiveProgrammeStatus(params: {
  actor: PatientEducationActor;
  existing: PreventiveCareProgrammeRecord;
  nextStatus: PreventiveProgrammeStatus;
  reason?: string;
  nowIso?: string;
  rolePermissions?: RolePermissionsMatrix;
}): PreventiveCareProgrammeRecord {
  if (!canManagePreventiveProgrammes(params.actor, params.rolePermissions)) {
    throw new Error('Access denied: only Doctor or Admin can update programme status.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  if (params.nextStatus === 'Approved' && params.actor.role !== 'Doctor') {
    throw new Error('Only an active Doctor can approve preventive care campaign eligibility text.');
  }
  if (params.nextStatus === 'Active' && !params.existing.approvedByDoctorUid) {
    throw new Error('Preventive programmes require Doctor clinical approval before activation.');
  }
  return {
    ...params.existing,
    status: params.nextStatus,
    ...(params.nextStatus === 'Approved'
      ? {
          approvedByDoctorUid: params.actor.uid,
          approvedByDoctorName: params.actor.name,
          approvedAt: nowIso,
        }
      : {}),
    lockVersion: params.existing.lockVersion + 1,
    auditHistory: [
      ...params.existing.auditHistory,
      {
        id: `paud_${Date.now()}`,
        timestamp: nowIso,
        action: `Status -> ${params.nextStatus}`,
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        actorRole: params.actor.role || 'Admin',
        details: `Updated preventive care programme ${params.existing.programCode} to ${params.nextStatus}.`,
        ...(params.reason ? { reason: sanitizeSingleLine(params.reason, 200) } : {}),
      },
    ],
    updatedAt: nowIso,
  };
}

export function setPatientProgrammeParticipation(params: {
  programme: PreventiveCareProgrammeRecord;
  patientUid: string;
  patientId: string;
  patientCode?: string;
  action: 'Participating' | 'Withdrawn';
  withdrawReason?: string;
  existing?: PreventiveCareParticipationRecord | null;
  nowIso?: string;
}): PreventiveCareParticipationRecord {
  if (!params.patientUid || !params.patientId) {
    throw new Error('Verified patient session required for voluntary preventive participation.');
  }
  if (params.action === 'Participating' && params.programme.status !== 'Active') {
    throw new Error('Patients may only opt in to Active preventive awareness programmes.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const cleanProg = params.programme.id.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const cleanUid = params.patientUid.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const id = `pcp_${cleanProg}_${cleanUid}`.slice(0, 120);

  return {
    id,
    programmeId: params.programme.id,
    programCode: params.programme.programCode,
    patientUid: params.patientUid,
    patientId: params.patientId,
    ...(params.patientCode ? { patientCode: params.patientCode } : {}),
    branchId: params.programme.branchId || 'all',
    status: params.action,
    optedInAt:
      params.action === 'Participating'
        ? nowIso
        : params.existing?.optedInAt || nowIso,
    ...(params.action === 'Withdrawn'
      ? {
          withdrawnAt: nowIso,
          ...(params.withdrawReason?.trim()
            ? { withdrawReason: sanitizeSingleLine(params.withdrawReason, 200) }
            : {}),
        }
      : {}),
    ...(params.existing?.doctorClinicalEligibilityConfirmed !== undefined
      ? {
          doctorClinicalEligibilityConfirmed:
            params.existing.doctorClinicalEligibilityConfirmed,
        }
      : {}),
    updatedAt: nowIso,
  };
}

export function buildManualPreventiveNavigationTarget(
  programme: Pick<PreventiveCareProgrammeRecord, 'category'>
): { module: 'appointments' | 'vaccinations'; labelEn: string; labelHi: string } {
  if (programme.category === 'Vaccination Awareness') {
    return {
      module: 'vaccinations',
      labelEn: 'Open Vaccination Records (Manual Booking)',
      labelHi: 'टीकाकरण अनुभाग खोलें (स्वयं चुनें)',
    };
  }
  return {
    module: 'appointments',
    labelEn: 'Book Appointment Manually',
    labelHi: 'स्वयं अपॉइंटमेंट बुक करें',
  };
}

// ==========================================
// Consent-Aware & Deduplicated Preventive Reminders
// ==========================================

export function createConsentAwarePreventiveReminder(params: {
  actor: PatientEducationActor;
  patient: Pick<Patient, 'id' | 'patientId' | 'name' | 'portalUid' | 'branchId'>;
  approvedByDoctorUid: string;
  approvedByDoctorName: string;
  title: string;
  message: string;
  programme?: PreventiveCareProgrammeRecord | null;
  resource?: PatientEducationResourceRecord | null;
  followUpId?: string;
  scheduledDate: string;
  existingReminders: PreventiveCareReminderRecord[];
  consents?: PatientConsentRecord[];
  preferences?: PatientCommunicationPreferences | null;
  nowIso?: string;
  rolePermissions?: RolePermissionsMatrix;
}): {
  reminder: PreventiveCareReminderRecord;
  notification?: AppNotification;
} {
  if (!canAccessPatientEducationModule(params.actor, params.rolePermissions)) {
    throw new Error('Access denied: role cannot send preventive care reminders.');
  }
  if (!params.approvedByDoctorUid || !params.approvedByDoctorName) {
    throw new Error('Preventive awareness reminders require Doctor approval attribution.');
  }
  if (params.resource && (params.resource.status !== 'Published' || !params.resource.doctorApproved)) {
    throw new Error('Only Doctor-approved Published resources can be linked to reminders.');
  }
  if (params.programme && params.programme.status !== 'Active') {
    throw new Error('Preventive care programme must be Active before sending reminders.');
  }
  if (!params.patient.portalUid) {
    throw new Error('Patient does not have an active verified Patient Portal account for in-app reminders.');
  }

  const cleanTitle = assertSafePatientEducationMessage(params.title);
  const cleanMessage = assertSafePatientEducationMessage(params.message);
  if (!cleanTitle || !cleanMessage) {
    throw new Error('Reminder title and patient-safe educational message are required.');
  }

  const targetRef = params.programme?.id || params.resource?.id || params.followUpId || 'general';
  const dedupKey = `prevrem__${params.patient.portalUid}__${targetRef}__${params.scheduledDate}`;
  if (params.existingReminders.some((r) => r.dedupKey === dedupKey)) {
    throw new Error('A preventive awareness reminder has already been logged for this patient and date.');
  }

  const eligibility = evaluatePatientCommunicationEligibility({
    type: 'preventive_care_reminder',
    preferences: params.preferences,
    consents: params.consents,
    patientUid: params.patient.portalUid,
  });

  const nowIso = params.nowIso || new Date().toISOString();
  const reminderCode = generatePreventiveReminderCode(params.existingReminders, nowIso);
  const id = `prm_${reminderCode.toLowerCase().replace(/[^a-z0-9_]+/g, '_')}`;

  let notification: AppNotification | undefined;
  if (eligibility.allowed) {
    notification = createSafeNotification({
      recipientUid: params.patient.portalUid,
      recipientPatientId: params.patient.patientId || params.patient.id,
      recipientRoles: [],
      title: cleanTitle,
      message: sanitizeNotificationText(
        `${cleanMessage} (${PATIENT_EDUCATION_DISCLOSURES.nonDiagnosticReminderNotice})`,
        220
      ),
      type: 'preventive_care_reminder',
      category: 'patient_education',
      relatedRecordId: id,
      actionModule: 'patientEducation',
      createdByUid: params.actor.uid,
      dedupKey,
    });
  }

  const reminder: PreventiveCareReminderRecord = {
    id,
    reminderCode,
    dedupKey,
    patientUid: params.patient.portalUid,
    patientId: params.patient.id,
    ...(params.patient.patientId ? { patientCode: params.patient.patientId } : {}),
    branchId: params.patient.branchId || 'branch-main',
    ...(params.programme ? { programmeId: params.programme.id, programCode: params.programme.programCode } : {}),
    ...(params.resource ? { resourceId: params.resource.id, resourceCode: params.resource.resourceCode } : {}),
    ...(params.followUpId ? { followUpId: params.followUpId } : {}),
    title: cleanTitle,
    message: cleanMessage,
    channel: 'In-App Portal',
    consentPurpose: (eligibility.consentPurpose || 'general_clinic_announcements') as ConsentPurpose,
    consentStatusAtSend: eligibility.consentStatusAtTime,
    preferenceAllowed: eligibility.allowed,
    deliveryStatus: eligibility.deliveryStatus as PreventiveReminderDeliveryStatus,
    educationalNotice: PATIENT_EDUCATION_DISCLOSURES.nonDiagnosticReminderNotice,
    approvedByDoctorUid: params.approvedByDoctorUid,
    approvedByDoctorName: params.approvedByDoctorName,
    ...(notification ? { notificationId: notification.id } : {}),
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdByRole: params.actor.role || 'Doctor',
    scheduledDate: params.scheduledDate,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return { reminder, notification };
}

// ==========================================
// Privacy-Safe Aggregate Analytics & CSV
// ==========================================

export function computePatientEducationAnalytics(params: {
  resources: PatientEducationResourceRecord[];
  bookmarks: PatientEducationBookmarkRecord[];
  shares: PatientEducationShareRecord[];
  feedback: PatientEducationFeedbackRecord[];
  programmes: PreventiveCareProgrammeRecord[];
  participations: PreventiveCareParticipationRecord[];
  reminders: PreventiveCareReminderRecord[];
  branchFilter?: string;
  referenceDate?: string;
}): PatientEducationAnalyticsSummary {
  const refDate = params.referenceDate || new Date().toISOString().slice(0, 10);
  const matchesBranch = (branchId?: string) =>
    !params.branchFilter ||
    params.branchFilter === 'all' ||
    !branchId ||
    branchId === 'all' ||
    branchId === params.branchFilter;

  const scopedRes = params.resources.filter((r) => matchesBranch(r.branchId));
  const resIds = new Set(scopedRes.map((r) => r.id));
  const scopedBookmarks = params.bookmarks.filter((b) => resIds.has(b.resourceId));
  const scopedShares = params.shares.filter((s) => matchesBranch(s.branchId));
  const scopedFeedback = params.feedback.filter((f) => matchesBranch(f.branchId));
  const scopedProgs = params.programmes.filter((p) => matchesBranch(p.branchId));
  const progIds = new Set(scopedProgs.map((p) => p.id));
  const scopedParticipations = params.participations.filter((p) => progIds.has(p.programmeId));
  const scopedReminders = params.reminders.filter((r) => matchesBranch(r.branchId));

  let overdueReviewCount = 0;
  let dueSoonReviewCount = 0;
  for (const r of scopedRes) {
    if (r.status === 'Archived') continue;
    const due = getEducationReviewDueState(r.reviewDueDate, refDate);
    if (due.state === 'Overdue') overdueReviewCount++;
    else if (due.state === 'Due Soon') dueSoonReviewCount++;
  }

  const fbTotal = scopedFeedback.length;
  const helpfulCount = scopedFeedback.filter((f) => f.helpful).length;
  const understandCount = scopedFeedback.filter((f) => f.languageUnderstandable).length;
  const accessibleCount = scopedFeedback.filter((f) => f.accessible).length;

  const categoryMap = new Map<
    EducationContentCategory,
    { publishedCount: number; sharesCount: number; bookmarksCount: number }
  >();
  for (const c of EDUCATION_CONTENT_CATEGORIES) {
    categoryMap.set(c.id, { publishedCount: 0, sharesCount: 0, bookmarksCount: 0 });
  }
  const resourceStatMap = new Map<
    string,
    {
      resourceId: string;
      resourceCode: string;
      titleEn: string;
      category: EducationContentCategory;
      viewCount: number;
      bookmarkCount: number;
      shareCount: number;
    }
  >();

  for (const r of scopedRes) {
    if (r.status === 'Published') {
      const cEntry = categoryMap.get(r.category);
      if (cEntry) cEntry.publishedCount += 1;
    }
    resourceStatMap.set(r.id, {
      resourceId: r.id,
      resourceCode: r.resourceCode,
      titleEn: r.titleEn,
      category: r.category,
      viewCount: 0,
      bookmarkCount: 0,
      shareCount: 0,
    });
  }

  for (const b of scopedBookmarks) {
    const stat = resourceStatMap.get(b.resourceId);
    if (stat) {
      stat.viewCount += b.viewCount;
      if (b.bookmarked) {
        stat.bookmarkCount += 1;
        const cEntry = categoryMap.get(stat.category);
        if (cEntry) cEntry.bookmarksCount += 1;
      }
    }
  }

  for (const s of scopedShares) {
    if (s.status === 'Revoked') continue;
    const stat = resourceStatMap.get(s.resourceId);
    if (stat) {
      stat.shareCount += 1;
    }
    const cEntry = categoryMap.get(s.resourceCategory);
    if (cEntry) cEntry.sharesCount += 1;
  }

  return {
    totalResources: scopedRes.length,
    publishedResources: scopedRes.filter((r) => r.status === 'Published').length,
    underReviewResources: scopedRes.filter((r) => r.status === 'Under Review').length,
    draftResources: scopedRes.filter((r) => r.status === 'Draft').length,
    archivedResources: scopedRes.filter((r) => r.status === 'Archived').length,
    overdueReviewCount,
    dueSoonReviewCount,
    totalViewsCount: scopedBookmarks.reduce((acc, b) => acc + b.viewCount, 0),
    totalBookmarksCount: scopedBookmarks.filter((b) => b.bookmarked).length,
    totalSharesCount: scopedShares.length,
    activeSharesCount: scopedShares.filter((s) => s.status === 'Active').length,
    acknowledgedSharesCount: scopedShares.filter((s) => s.status === 'Acknowledged').length,
    revokedSharesCount: scopedShares.filter((s) => s.status === 'Revoked').length,
    totalFeedbackCount: fbTotal,
    helpfulRatePercent: fbTotal > 0 ? Math.round((helpfulCount / fbTotal) * 100) : null,
    understandableRatePercent: fbTotal > 0 ? Math.round((understandCount / fbTotal) * 100) : null,
    accessibleRatePercent: fbTotal > 0 ? Math.round((accessibleCount / fbTotal) * 100) : null,
    activeProgrammesCount: scopedProgs.filter((p) => p.status === 'Active').length,
    totalParticipatingCount: scopedParticipations.filter((p) => p.status === 'Participating').length,
    totalRemindersCreatedCount: scopedReminders.filter(
      (r) => r.deliveryStatus === 'In-App Created' || r.deliveryStatus === 'Read by Recipient'
    ).length,
    suppressedRemindersCount: scopedReminders.filter((r) =>
      r.deliveryStatus.startsWith('Suppressed')
    ).length,
    categoryBreakdown: Array.from(categoryMap.entries())
      .map(([category, vals]) => ({ category, ...vals }))
      .filter((c) => c.publishedCount > 0 || c.sharesCount > 0 || c.bookmarksCount > 0),
    topResources: Array.from(resourceStatMap.values())
      .sort((a, b) => b.shareCount + b.bookmarkCount + b.viewCount - (a.shareCount + a.bookmarkCount + a.viewCount))
      .slice(0, 8),
  };
}

export function buildPatientEducationCsvContent(params: {
  clinicName: string;
  generatedBy: string;
  branchLabel: string;
  analytics: PatientEducationAnalyticsSummary;
  nowIso?: string;
}): string {
  const rows: string[][] = [
    ['Overview', 'Published Guides', String(params.analytics.publishedResources)],
    ['Overview', 'Under Clinical Review', String(params.analytics.underReviewResources)],
    ['Overview', 'Overdue Content Reviews', String(params.analytics.overdueReviewCount)],
    ['Overview', 'Patient Views (Aggregate)', String(params.analytics.totalViewsCount)],
    ['Overview', 'Patient Bookmarks (Aggregate)', String(params.analytics.totalBookmarksCount)],
    ['Overview', 'Active Staff Shares', String(params.analytics.activeSharesCount)],
    ['Overview', 'Acknowledged Shares', String(params.analytics.acknowledgedSharesCount)],
    ['Overview', 'Revoked Shares', String(params.analytics.revokedSharesCount)],
    ['Overview', 'Active Preventive Programmes', String(params.analytics.activeProgrammesCount)],
    ['Overview', 'Voluntary Participants (Count)', String(params.analytics.totalParticipatingCount)],
    ['Overview', 'Reminders Sent (In-App)', String(params.analytics.totalRemindersCreatedCount)],
    ['Overview', 'Reminders Suppressed (Consent/Pref)', String(params.analytics.suppressedRemindersCount)],
    ...params.analytics.categoryBreakdown.map((c) => [
      `Category: ${c.category}`,
      `Published: ${c.publishedCount} | Shares: ${c.sharesCount}`,
      `Bookmarks: ${c.bookmarksCount}`,
    ]),
  ];

  return buildReportCsvContent({
    clinicName: params.clinicName,
    reportId: 'EDU-ANALYTICS',
    reportTitle: `Patient Education & Preventive Care Aggregate Summary (${params.branchLabel})`,
    dateRangeLabel: (params.nowIso || new Date().toISOString()).slice(0, 10),
    generatedAt: params.nowIso || new Date().toISOString(),
    generatedBy: params.generatedBy,
    headers: ['Section', 'Metric', 'Aggregate Value'],
    rows,
  });
}
