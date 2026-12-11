import {
  ClinicalKnowledgeDocument,
  KnowledgeAuditAction,
  KnowledgeAuditEntry,
  KnowledgeBaseDashboardSummary,
  KnowledgeDocumentAttachment,
  KnowledgeDocumentStatus,
  KnowledgeDocumentType,
  KnowledgeDocumentVersion,
  KnowledgeReviewDecision,
  KnowledgeReviewDueState,
  KnowledgeReviewRecord,
  KnowledgeVisibilityScope,
  StaffRole,
} from '../types/clinic';
import { canStaffAccessBranch } from './branchIsolation';
import {
  ALLOWED_DOCUMENT_EXTENSIONS,
  ALLOWED_DOCUMENT_MIME_TYPES,
  BLOCKED_EXECUTABLE_EXTENSIONS,
  EXTENSION_TO_ALLOWED_MIMES,
  MAX_DOCUMENT_FILE_SIZE_BYTES,
  extractFileExtension,
  getDocumentStorageRuntimeStatus,
  sanitizeDocumentFilename,
} from './patientDocuments';
import { calculateDaysUntilDate } from './legalDocuments';

export const KNOWLEDGE_DOCUMENT_TYPES: KnowledgeDocumentType[] = [
  'Clinical Protocol',
  'Standard Operating Procedure',
];

export const KNOWLEDGE_DOCUMENT_STATUSES: KnowledgeDocumentStatus[] = [
  'Draft',
  'Under Review',
  'Approved',
  'Published',
  'Archived',
  'Rejected',
];

export const KNOWLEDGE_VISIBILITY_SCOPES: KnowledgeVisibilityScope[] = [
  'All Clinic Staff',
  'Clinical Staff Only',
  'Doctor & Admin Only',
  'Pharmacy & Admin',
  'Front Desk & Admin',
];

export const KNOWLEDGE_DEPARTMENTS: string[] = [
  'General Internal Medicine',
  'OPD Consultation',
  'Pharmacy',
  'Laboratory',
  'Radiology',
  'Nursing & Triage',
  'Infection Control',
  'Emergency & Safety',
  'Reception & Front Desk',
  'Clinic Administration',
];

export const KNOWLEDGE_CATEGORIES: string[] = [
  'Clinical Triage & Escalation',
  'Acute & Chronic Care Reference',
  'Medication Safety & Dispensing',
  'Specimen & Diagnostic Handling',
  'Infection Prevention & Sterilization',
  'Emergency Response & Resuscitation',
  'Patient Intake & Front Desk',
  'Documentation & Governance',
];

export const CLINICAL_KB_SAFETY_DISCLAIMER =
  'Reference material only — does not substitute for qualified professional clinical judgment. SmartCare does not generate diagnoses, prescriptions, or autonomous treatment decisions, and never automatically applies protocols to patient records.';

export const REVIEW_DUE_SOON_WINDOW_DAYS = 30;

export interface KnowledgeBaseActor {
  uid: string;
  name: string;
  role: StaffRole;
  branchId?: string;
  branchIds?: string[];
  isPatientSession?: boolean;
}

function sanitizeText(raw: string | undefined, maxLen = 2000): string {
  const clean = String(raw || '').trim();
  return clean.length > maxLen ? clean.slice(0, maxLen) : clean;
}

function sanitizeSingleLine(raw: string | undefined, maxLen = 200): string {
  return sanitizeText(String(raw || '').replace(/[\r\n]+/g, ' '), maxLen);
}

export function normalizeKnowledgeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of tags) {
    const clean = sanitizeSingleLine(t, 40);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 20) break;
  }
  return out;
}

// ==========================================
// RBAC, Patient Blocking & Visibility Isolation
// ==========================================

export function canActorAccessKnowledgeBase(actor?: KnowledgeBaseActor | null): boolean {
  if (!actor || actor.isPatientSession) return false;
  return (
    actor.role === 'Admin' ||
    actor.role === 'Doctor' ||
    actor.role === 'Pharmacist' ||
    actor.role === 'Receptionist'
  );
}

export function canActorCreateOrEditKnowledgeDraft(
  actor?: KnowledgeBaseActor | null,
  existingDoc?: ClinicalKnowledgeDocument
): boolean {
  if (!canActorAccessKnowledgeBase(actor) || !actor) return false;
  if (actor.role === 'Receptionist' || actor.role === 'Accountant') return false;
  if (existingDoc) {
    if (
      existingDoc.branchId !== 'all' &&
      !canStaffAccessBranch(actor, existingDoc.branchId)
    ) {
      return false;
    }
    if (actor.role === 'Pharmacist' && existingDoc.ownerUid !== actor.uid) {
      return false;
    }
  }
  return actor.role === 'Admin' || actor.role === 'Doctor' || actor.role === 'Pharmacist';
}

export function canActorApproveOrRejectKnowledgeDoc(actor?: KnowledgeBaseActor | null): boolean {
  if (!canActorAccessKnowledgeBase(actor) || !actor) return false;
  return actor.role === 'Admin' || actor.role === 'Doctor';
}

export function canActorPublishKnowledgeDoc(actor?: KnowledgeBaseActor | null): boolean {
  if (!canActorAccessKnowledgeBase(actor) || !actor) return false;
  return actor.role === 'Admin' || actor.role === 'Doctor';
}

export function canActorArchiveKnowledgeDoc(actor?: KnowledgeBaseActor | null): boolean {
  if (!canActorAccessKnowledgeBase(actor) || !actor) return false;
  return actor.role === 'Admin' || actor.role === 'Doctor';
}

export function canActorAssignKnowledgeReviewer(actor?: KnowledgeBaseActor | null): boolean {
  if (!canActorAccessKnowledgeBase(actor) || !actor) return false;
  return actor.role === 'Admin' || actor.role === 'Doctor';
}

export function canStaffViewKnowledgeDoc(
  actor: KnowledgeBaseActor | null | undefined,
  doc: ClinicalKnowledgeDocument
): boolean {
  if (!canActorAccessKnowledgeBase(actor) || !actor) return false;
  if (doc.branchId !== 'all' && !canStaffAccessBranch(actor, doc.branchId)) {
    return false;
  }
  if (actor.role === 'Admin') return true;

  if (actor.role === 'Receptionist') {
    // Receptionists only see Published front-desk / clinic-wide guidance
    if (doc.status !== 'Published') return false;
    return (
      doc.visibilityScope === 'All Clinic Staff' ||
      doc.visibilityScope === 'Front Desk & Admin'
    );
  }

  if (actor.role === 'Pharmacist') {
    if (doc.ownerUid === actor.uid) return true;
    return (
      doc.visibilityScope === 'All Clinic Staff' ||
      doc.visibilityScope === 'Clinical Staff Only' ||
      doc.visibilityScope === 'Pharmacy & Admin'
    );
  }

  if (actor.role === 'Doctor') {
    if (doc.ownerUid === actor.uid || doc.assignedReviewerUid === actor.uid) {
      return true;
    }
    return (
      doc.visibilityScope === 'All Clinic Staff' ||
      doc.visibilityScope === 'Clinical Staff Only' ||
      doc.visibilityScope === 'Doctor & Admin Only'
    );
  }

  return false;
}

export function filterKnowledgeDocsForActor(
  docs: ClinicalKnowledgeDocument[],
  actor?: KnowledgeBaseActor | null
): ClinicalKnowledgeDocument[] {
  if (!canActorAccessKnowledgeBase(actor)) return [];
  return docs
    .filter((d) => canStaffViewKnowledgeDoc(actor, d))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function getActivePublishedGuidance(
  docs: ClinicalKnowledgeDocument[],
  actor?: KnowledgeBaseActor | null
): ClinicalKnowledgeDocument[] {
  return filterKnowledgeDocsForActor(docs, actor).filter(
    (d) => d.status === 'Published'
  );
}

// ==========================================
// Code Generation & Audit Trail Helpers
// ==========================================

export function generateKnowledgeDocumentCode(
  existingDocs: ClinicalKnowledgeDocument[],
  documentType: KnowledgeDocumentType,
  dateIso = new Date().toISOString()
): string {
  const year = dateIso.slice(0, 4) || String(new Date().getUTCFullYear());
  const typeTag = documentType === 'Clinical Protocol' ? 'PRO' : 'SOP';
  let maxNum = 0;
  const rx = new RegExp(`CKB-(?:PRO|SOP)-${year}-(\\d+)`, 'i');
  for (const d of existingDocs) {
    const match = rx.exec(d.documentCode || '');
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `CKB-${typeTag}-${year}-${String(maxNum + 1).padStart(4, '0')}`;
}

function makeAuditEntry(params: {
  action: KnowledgeAuditAction;
  actor: KnowledgeBaseActor;
  versionNumber: number;
  details: string;
  timestamp: string;
}): KnowledgeAuditEntry {
  return {
    id: `kaud_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    action: params.action,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    timestamp: params.timestamp,
    versionNumber: params.versionNumber,
    details: sanitizeSingleLine(params.details, 400),
  };
}

function buildVersionSnapshot(params: {
  versionNumber: number;
  title: string;
  documentType: KnowledgeDocumentType;
  department: string;
  category: string;
  tags: string[];
  summary: string;
  instructions: string;
  effectiveDate: string;
  reviewDueDate: string;
  status: KnowledgeDocumentStatus;
  actor: KnowledgeBaseActor;
  timestamp: string;
  changeNote: string;
  approvedByUid?: string;
  approvedByName?: string;
  approvedByRole?: StaffRole;
  approvedAt?: string;
  publishedByUid?: string;
  publishedByName?: string;
  publishedAt?: string;
  attachments?: KnowledgeDocumentAttachment[];
}): KnowledgeDocumentVersion {
  return {
    versionNumber: params.versionNumber,
    title: params.title,
    documentType: params.documentType,
    department: params.department,
    category: params.category,
    tags: [...params.tags],
    summary: params.summary,
    instructions: params.instructions,
    effectiveDate: params.effectiveDate,
    reviewDueDate: params.reviewDueDate,
    status: params.status,
    savedAt: params.timestamp,
    savedByUid: params.actor.uid,
    savedByName: params.actor.name,
    savedByRole: params.actor.role,
    changeNote: sanitizeSingleLine(params.changeNote, 240),
    ...(params.approvedByUid ? { approvedByUid: params.approvedByUid } : {}),
    ...(params.approvedByName ? { approvedByName: params.approvedByName } : {}),
    ...(params.approvedByRole ? { approvedByRole: params.approvedByRole } : {}),
    ...(params.approvedAt ? { approvedAt: params.approvedAt } : {}),
    ...(params.publishedByUid ? { publishedByUid: params.publishedByUid } : {}),
    ...(params.publishedByName ? { publishedByName: params.publishedByName } : {}),
    ...(params.publishedAt ? { publishedAt: params.publishedAt } : {}),
    ...(params.attachments?.length
      ? { attachmentIds: params.attachments.map((a) => a.id) }
      : {}),
  };
}

function validateDates(effectiveDate: string, reviewDueDate: string): void {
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

// ==========================================
// Lifecycle Mutations
// ==========================================

export function createKnowledgeDocumentDraft(params: {
  actor: KnowledgeBaseActor;
  existingDocs: ClinicalKnowledgeDocument[];
  title: string;
  documentType: KnowledgeDocumentType;
  department: string;
  category: string;
  tags: string[];
  summary: string;
  instructions: string;
  branchId: string;
  visibilityScope: KnowledgeVisibilityScope;
  effectiveDate: string;
  reviewDueDate: string;
  assignedReviewer?: { uid: string; name: string; role: StaffRole };
  relatedDocumentIds?: string[];
  nowIso?: string;
}): ClinicalKnowledgeDocument {
  if (!canActorCreateOrEditKnowledgeDraft(params.actor)) {
    throw new Error(
      `Unauthorized: role "${params.actor?.role || 'Unknown'}" cannot create clinical knowledge documents.`
    );
  }
  const branchId = (params.branchId || '').trim() || 'branch-main';
  if (branchId === 'all' && params.actor.role === 'Pharmacist') {
    throw new Error('Branch restriction: Pharmacists must assign a specific branch scope.');
  }
  if (branchId !== 'all' && !canStaffAccessBranch(params.actor, branchId)) {
    throw new Error(
      `Branch isolation violation: actor cannot create knowledge base entries in branch ${branchId}.`
    );
  }

  const title = sanitizeSingleLine(params.title, 200);
  const department = sanitizeSingleLine(params.department, 100);
  const category = sanitizeSingleLine(params.category, 100);
  const summary = sanitizeText(params.summary, 2000);
  const instructions = sanitizeText(params.instructions, 20000);
  const tags = normalizeKnowledgeTags(params.tags);

  if (title.length < 3) {
    throw new Error('Document title must be at least 3 characters.');
  }
  if (department.length < 2 || category.length < 2) {
    throw new Error('Department and category are required.');
  }
  if (summary.length < 5) {
    throw new Error('Document summary must be at least 5 characters.');
  }
  if (instructions.length < 10) {
    throw new Error('Protocol or SOP instructions must be at least 10 characters.');
  }
  validateDates(params.effectiveDate, params.reviewDueDate);

  const nowIso = params.nowIso || new Date().toISOString();
  const documentCode = generateKnowledgeDocumentCode(
    params.existingDocs,
    params.documentType,
    nowIso
  );
  const id = `ckb_${documentCode.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
  const relatedDocumentIds = Array.from(
    new Set((params.relatedDocumentIds || []).filter((rid) => rid && rid !== id))
  ).slice(0, 25);

  const initialVersion = buildVersionSnapshot({
    versionNumber: 1,
    title,
    documentType: params.documentType,
    department,
    category,
    tags,
    summary,
    instructions,
    effectiveDate: params.effectiveDate,
    reviewDueDate: params.reviewDueDate,
    status: 'Draft',
    actor: params.actor,
    timestamp: nowIso,
    changeNote: 'Initial draft created.',
  });

  const initialAudit = makeAuditEntry({
    action: 'Created',
    actor: params.actor,
    versionNumber: 1,
    details: `Draft ${documentCode} ("${title}") created for ${department}.`,
    timestamp: nowIso,
  });

  return {
    id,
    documentCode,
    title,
    documentType: params.documentType,
    department,
    category,
    tags,
    summary,
    instructions,
    branchId,
    visibilityScope: params.visibilityScope,
    status: 'Draft',
    versionNumber: 1,
    effectiveDate: params.effectiveDate,
    reviewDueDate: params.reviewDueDate,
    ownerUid: params.actor.uid,
    ownerName: params.actor.name,
    ownerRole: params.actor.role,
    ...(params.assignedReviewer
      ? {
          assignedReviewerUid: params.assignedReviewer.uid,
          assignedReviewerName: params.assignedReviewer.name,
          assignedReviewerRole: params.assignedReviewer.role,
        }
      : {}),
    relatedDocumentIds,
    attachments: [],
    versions: [initialVersion],
    reviews: [],
    auditHistory: [initialAudit],
    referenceOnlyDisclaimer: true,
    noAiClinicalDecisionNotice: true,
    noAutoApplyToPatientNotice: true,
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function editKnowledgeDocumentDraft(params: {
  actor: KnowledgeBaseActor;
  doc: ClinicalKnowledgeDocument;
  title?: string;
  documentType?: KnowledgeDocumentType;
  department?: string;
  category?: string;
  tags?: string[];
  summary?: string;
  instructions?: string;
  visibilityScope?: KnowledgeVisibilityScope;
  effectiveDate?: string;
  reviewDueDate?: string;
  relatedDocumentIds?: string[];
  changeNote?: string;
  nowIso?: string;
}): ClinicalKnowledgeDocument {
  if (!canActorCreateOrEditKnowledgeDraft(params.actor, params.doc)) {
    throw new Error('Unauthorized: cannot modify this knowledge base document.');
  }
  if (params.doc.status !== 'Draft' && params.doc.status !== 'Rejected') {
    throw new Error(
      `Immutable state: cannot edit content directly while document is "${params.doc.status}". Create a new draft revision instead.`
    );
  }

  const nextTitle = sanitizeSingleLine(params.title ?? params.doc.title, 200);
  const nextType = params.documentType ?? params.doc.documentType;
  const nextDept = sanitizeSingleLine(params.department ?? params.doc.department, 100);
  const nextCat = sanitizeSingleLine(params.category ?? params.doc.category, 100);
  const nextTags = params.tags ? normalizeKnowledgeTags(params.tags) : params.doc.tags;
  const nextSummary = sanitizeText(params.summary ?? params.doc.summary, 2000);
  const nextInstructions = sanitizeText(params.instructions ?? params.doc.instructions, 20000);
  const nextEffective = params.effectiveDate ?? params.doc.effectiveDate;
  const nextReviewDue = params.reviewDueDate ?? params.doc.reviewDueDate;
  const nextVisibility = params.visibilityScope ?? params.doc.visibilityScope;
  const nextRelated = params.relatedDocumentIds
    ? Array.from(new Set(params.relatedDocumentIds.filter((rid) => rid && rid !== params.doc.id))).slice(0, 25)
    : params.doc.relatedDocumentIds;

  if (nextTitle.length < 3 || nextSummary.length < 5 || nextInstructions.length < 10) {
    throw new Error('Title, summary, and instructions must meet minimum length requirements.');
  }
  validateDates(nextEffective, nextReviewDue);

  const nowIso = params.nowIso || new Date().toISOString();
  const note = sanitizeSingleLine(params.changeNote, 240) || 'Updated draft content.';

  // Update the current draft version slot while preserving all earlier versions untouched
  const updatedVersions = params.doc.versions.map((v) =>
    v.versionNumber === params.doc.versionNumber
      ? buildVersionSnapshot({
          versionNumber: params.doc.versionNumber,
          title: nextTitle,
          documentType: nextType,
          department: nextDept,
          category: nextCat,
          tags: nextTags,
          summary: nextSummary,
          instructions: nextInstructions,
          effectiveDate: nextEffective,
          reviewDueDate: nextReviewDue,
          status: 'Draft',
          actor: params.actor,
          timestamp: nowIso,
          changeNote: note,
          attachments: params.doc.attachments,
        })
      : v
  );

  return {
    ...params.doc,
    title: nextTitle,
    documentType: nextType,
    department: nextDept,
    category: nextCat,
    tags: nextTags,
    summary: nextSummary,
    instructions: nextInstructions,
    visibilityScope: nextVisibility,
    effectiveDate: nextEffective,
    reviewDueDate: nextReviewDue,
    relatedDocumentIds: nextRelated,
    status: 'Draft',
    rejectedReason: undefined,
    versions: updatedVersions,
    auditHistory: [
      ...params.doc.auditHistory,
      makeAuditEntry({
        action: 'DraftUpdated',
        actor: params.actor,
        versionNumber: params.doc.versionNumber,
        details: `Draft v${params.doc.versionNumber} updated: ${note}`,
        timestamp: nowIso,
      }),
    ],
    updatedAt: nowIso,
  };
}

export function startNewRevisionFromKnowledgeDoc(params: {
  actor: KnowledgeBaseActor;
  doc: ClinicalKnowledgeDocument;
  changeNote: string;
  nowIso?: string;
}): ClinicalKnowledgeDocument {
  if (!canActorCreateOrEditKnowledgeDraft(params.actor, params.doc)) {
    throw new Error('Unauthorized: cannot create a new revision of this document.');
  }
  if (params.doc.status === 'Archived') {
    throw new Error('Cannot create a new revision directly from an Archived document.');
  }
  if (params.doc.status === 'Draft' || params.doc.status === 'Under Review') {
    throw new Error(
      `Document already has active working version v${params.doc.versionNumber} in "${params.doc.status}" status.`
    );
  }
  const cleanNote = sanitizeSingleLine(params.changeNote, 240);
  if (cleanNote.length < 4) {
    throw new Error('A revision rationale (minimum 4 characters) is required when creating a new version.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nextVersionNumber = params.doc.versionNumber + 1;

  // Preserve all previous version snapshots strictly untouched and append new draft version
  const newVersionEntry = buildVersionSnapshot({
    versionNumber: nextVersionNumber,
    title: params.doc.title,
    documentType: params.doc.documentType,
    department: params.doc.department,
    category: params.doc.category,
    tags: params.doc.tags,
    summary: params.doc.summary,
    instructions: params.doc.instructions,
    effectiveDate: params.doc.effectiveDate,
    reviewDueDate: params.doc.reviewDueDate,
    status: 'Draft',
    actor: params.actor,
    timestamp: nowIso,
    changeNote: cleanNote,
    attachments: params.doc.attachments,
  });

  return {
    ...params.doc,
    status: 'Draft',
    versionNumber: nextVersionNumber,
    approvedByUid: undefined,
    approvedByName: undefined,
    approvedByRole: undefined,
    approvedAt: undefined,
    publishedByUid: undefined,
    publishedByName: undefined,
    publishedAt: undefined,
    rejectedReason: undefined,
    versions: [...params.doc.versions, newVersionEntry],
    auditHistory: [
      ...params.doc.auditHistory,
      makeAuditEntry({
        action: 'NewVersionDrafted',
        actor: params.actor,
        versionNumber: nextVersionNumber,
        details: `Created new Draft v${nextVersionNumber} preserving prior v${params.doc.versionNumber} history. Note: ${cleanNote}`,
        timestamp: nowIso,
      }),
    ],
    updatedAt: nowIso,
  };
}

export function assignKnowledgeReviewer(params: {
  actor: KnowledgeBaseActor;
  doc: ClinicalKnowledgeDocument;
  reviewer: { uid: string; name: string; role: StaffRole };
  nowIso?: string;
}): ClinicalKnowledgeDocument {
  if (!canActorAssignKnowledgeReviewer(params.actor)) {
    throw new Error('Unauthorized: only Admin or Doctor may assign document reviewers.');
  }
  if (!canStaffViewKnowledgeDoc(params.actor, params.doc)) {
    throw new Error('Branch or visibility access denied for reviewer assignment.');
  }
  if (params.reviewer.role !== 'Admin' && params.reviewer.role !== 'Doctor') {
    throw new Error('Assigned reviewer must hold Doctor or Admin clinical governance authorization.');
  }
  if (params.doc.status === 'Archived') {
    throw new Error('Cannot assign a reviewer to an Archived document.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...params.doc,
    assignedReviewerUid: params.reviewer.uid,
    assignedReviewerName: params.reviewer.name,
    assignedReviewerRole: params.reviewer.role,
    auditHistory: [
      ...params.doc.auditHistory,
      makeAuditEntry({
        action: 'ReviewerAssigned',
        actor: params.actor,
        versionNumber: params.doc.versionNumber,
        details: `Assigned reviewer ${params.reviewer.name} (${params.reviewer.role}).`,
        timestamp: nowIso,
      }),
    ],
    updatedAt: nowIso,
  };
}

export function submitKnowledgeDocForReview(params: {
  actor: KnowledgeBaseActor;
  doc: ClinicalKnowledgeDocument;
  reviewer?: { uid: string; name: string; role: StaffRole };
  submissionNote?: string;
  nowIso?: string;
}): ClinicalKnowledgeDocument {
  if (!canActorCreateOrEditKnowledgeDraft(params.actor, params.doc)) {
    throw new Error('Unauthorized: cannot submit this document for review.');
  }
  if (params.doc.status !== 'Draft' && params.doc.status !== 'Rejected') {
    throw new Error(
      `Only Draft or Rejected documents can be submitted for review (current status: ${params.doc.status}).`
    );
  }

  const reviewer = params.reviewer
    ? params.reviewer
    : params.doc.assignedReviewerUid && params.doc.assignedReviewerName && params.doc.assignedReviewerRole
    ? {
        uid: params.doc.assignedReviewerUid,
        name: params.doc.assignedReviewerName,
        role: params.doc.assignedReviewerRole,
      }
    : undefined;

  if (reviewer && reviewer.role !== 'Admin' && reviewer.role !== 'Doctor') {
    throw new Error('Assigned reviewer must be an authorized Admin or Doctor.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const note = sanitizeSingleLine(params.submissionNote, 240);
  const updatedVersions = params.doc.versions.map((v) =>
    v.versionNumber === params.doc.versionNumber ? { ...v, status: 'Under Review' as const } : v
  );

  return {
    ...params.doc,
    status: 'Under Review',
    ...(reviewer
      ? {
          assignedReviewerUid: reviewer.uid,
          assignedReviewerName: reviewer.name,
          assignedReviewerRole: reviewer.role,
        }
      : {}),
    versions: updatedVersions,
    auditHistory: [
      ...params.doc.auditHistory,
      makeAuditEntry({
        action: 'SubmittedForReview',
        actor: params.actor,
        versionNumber: params.doc.versionNumber,
        details: `Submitted v${params.doc.versionNumber} for clinical review${reviewer ? ` (Reviewer: ${reviewer.name})` : ''}${note ? `. Note: ${note}` : '.'}`,
        timestamp: nowIso,
      }),
    ],
    updatedAt: nowIso,
  };
}

export function reviewKnowledgeDocument(params: {
  actor: KnowledgeBaseActor;
  doc: ClinicalKnowledgeDocument;
  decision: KnowledgeReviewDecision;
  comments: string;
  nowIso?: string;
}): ClinicalKnowledgeDocument {
  if (!canActorApproveOrRejectKnowledgeDoc(params.actor)) {
    throw new Error('Unauthorized: only authorized Doctor or Admin roles may review, approve, or reject protocols.');
  }
  if (params.doc.branchId !== 'all' && !canStaffAccessBranch(params.actor, params.doc.branchId)) {
    throw new Error(`Branch isolation violation for ${params.doc.documentCode}.`);
  }
  if (params.doc.status !== 'Under Review') {
    throw new Error(`Document must be "Under Review" to record a review decision (current: ${params.doc.status}).`);
  }
  const cleanComments = sanitizeSingleLine(params.comments, 500);
  if (cleanComments.length < 4) {
    throw new Error('Review comments (minimum 4 characters) are required for audit traceability.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nextStatus: KnowledgeDocumentStatus =
    params.decision === 'Approved'
      ? 'Approved'
      : params.decision === 'Rejected'
      ? 'Rejected'
      : 'Draft';

  const reviewRecord: KnowledgeReviewRecord = {
    id: `krev_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    versionNumber: params.doc.versionNumber,
    reviewerUid: params.actor.uid,
    reviewerName: params.actor.name,
    reviewerRole: params.actor.role,
    decision: params.decision,
    comments: cleanComments,
    reviewedAt: nowIso,
  };

  const updatedVersions = params.doc.versions.map((v) =>
    v.versionNumber === params.doc.versionNumber
      ? {
          ...v,
          status: nextStatus,
          ...(params.decision === 'Approved'
            ? {
                approvedByUid: params.actor.uid,
                approvedByName: params.actor.name,
                approvedByRole: params.actor.role,
                approvedAt: nowIso,
              }
            : {}),
        }
      : v
  );

  const auditAction: KnowledgeAuditAction =
    params.decision === 'Approved'
      ? 'Approved'
      : params.decision === 'Rejected'
      ? 'Rejected'
      : 'ChangesRequested';

  return {
    ...params.doc,
    status: nextStatus,
    lastReviewedAt: nowIso,
    ...(params.decision === 'Approved'
      ? {
          approvedByUid: params.actor.uid,
          approvedByName: params.actor.name,
          approvedByRole: params.actor.role,
          approvedAt: nowIso,
          rejectedReason: undefined,
        }
      : params.decision === 'Rejected'
      ? {
          rejectedReason: cleanComments,
          approvedByUid: undefined,
          approvedByName: undefined,
          approvedByRole: undefined,
          approvedAt: undefined,
        }
      : {
          rejectedReason: undefined,
        }),
    versions: updatedVersions,
    reviews: [...params.doc.reviews, reviewRecord],
    auditHistory: [
      ...params.doc.auditHistory,
      makeAuditEntry({
        action: auditAction,
        actor: params.actor,
        versionNumber: params.doc.versionNumber,
        details: `Review decision for v${params.doc.versionNumber}: ${params.decision} — ${cleanComments}`,
        timestamp: nowIso,
      }),
    ],
    updatedAt: nowIso,
  };
}

export function publishKnowledgeDocument(params: {
  actor: KnowledgeBaseActor;
  doc: ClinicalKnowledgeDocument;
  effectiveDate?: string;
  reviewDueDate?: string;
  publishNote?: string;
  nowIso?: string;
}): ClinicalKnowledgeDocument {
  if (!canActorPublishKnowledgeDoc(params.actor)) {
    throw new Error('Unauthorized: only authorized Doctor or Admin roles may publish knowledge base documents.');
  }
  if (params.doc.branchId !== 'all' && !canStaffAccessBranch(params.actor, params.doc.branchId)) {
    throw new Error(`Branch isolation violation for publishing ${params.doc.documentCode}.`);
  }
  if (params.doc.status !== 'Approved') {
    throw new Error(
      `Only verified and Approved documents may be published (current status: ${params.doc.status}).`
    );
  }
  if (!params.doc.approvedByUid || !params.doc.approvedAt) {
    throw new Error('Approved reviewer signature metadata is missing; cannot publish.');
  }

  const nextEffective = params.effectiveDate ?? params.doc.effectiveDate;
  const nextReviewDue = params.reviewDueDate ?? params.doc.reviewDueDate;
  validateDates(nextEffective, nextReviewDue);

  const nowIso = params.nowIso || new Date().toISOString();
  const note = sanitizeSingleLine(params.publishNote, 240);

  const updatedVersions = params.doc.versions.map((v) =>
    v.versionNumber === params.doc.versionNumber
      ? {
          ...v,
          effectiveDate: nextEffective,
          reviewDueDate: nextReviewDue,
          status: 'Published' as const,
          publishedByUid: params.actor.uid,
          publishedByName: params.actor.name,
          publishedAt: nowIso,
        }
      : v
  );

  return {
    ...params.doc,
    status: 'Published',
    effectiveDate: nextEffective,
    reviewDueDate: nextReviewDue,
    publishedByUid: params.actor.uid,
    publishedByName: params.actor.name,
    publishedAt: nowIso,
    versions: updatedVersions,
    auditHistory: [
      ...params.doc.auditHistory,
      makeAuditEntry({
        action: 'Published',
        actor: params.actor,
        versionNumber: params.doc.versionNumber,
        details: `Published v${params.doc.versionNumber} effective ${nextEffective} (review due ${nextReviewDue})${note ? `. Note: ${note}` : '.'}`,
        timestamp: nowIso,
      }),
    ],
    updatedAt: nowIso,
  };
}

export function archiveKnowledgeDocument(params: {
  actor: KnowledgeBaseActor;
  doc: ClinicalKnowledgeDocument;
  archiveReason: string;
  nowIso?: string;
}): ClinicalKnowledgeDocument {
  if (!canActorArchiveKnowledgeDoc(params.actor)) {
    throw new Error('Unauthorized: only authorized Doctor or Admin roles may archive knowledge documents.');
  }
  if (params.doc.branchId !== 'all' && !canStaffAccessBranch(params.actor, params.doc.branchId)) {
    throw new Error(`Branch isolation violation for archiving ${params.doc.documentCode}.`);
  }
  if (params.doc.status === 'Archived') {
    throw new Error(`Document ${params.doc.documentCode} is already Archived.`);
  }
  const cleanReason = sanitizeSingleLine(params.archiveReason, 320);
  if (cleanReason.length < 4) {
    throw new Error('Archive reason (minimum 4 characters) is required for audit traceability.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const updatedVersions = params.doc.versions.map((v) =>
    v.versionNumber === params.doc.versionNumber ? { ...v, status: 'Archived' as const } : v
  );

  return {
    ...params.doc,
    status: 'Archived',
    archivedAt: nowIso,
    archivedByUid: params.actor.uid,
    archivedByName: params.actor.name,
    archiveReason: cleanReason,
    versions: updatedVersions,
    auditHistory: [
      ...params.doc.auditHistory,
      makeAuditEntry({
        action: 'Archived',
        actor: params.actor,
        versionNumber: params.doc.versionNumber,
        details: `Archived v${params.doc.versionNumber} (${params.doc.status} -> Archived): ${cleanReason}`,
        timestamp: nowIso,
      }),
    ],
    updatedAt: nowIso,
  };
}

// ==========================================
// Private Attachments & Storage Security
// ==========================================

export function isPrivateKnowledgeStorageKeyValid(key: string | undefined): boolean {
  if (!key) return false;
  const trimmed = key.trim();
  if (!trimmed) return false;
  if (/^https?:\/\//i.test(trimmed)) return false;
  if (/^data:/i.test(trimmed)) return false;
  if (/^blob:/i.test(trimmed)) return false;
  if (trimmed.includes('..') || trimmed.includes('?') || trimmed.includes('#')) return false;
  return trimmed.startsWith('clinics/') || trimmed.startsWith('private/');
}

export function buildSafeKnowledgeAttachmentKey(params: {
  clinicId?: string;
  branchId: string;
  documentId: string;
  versionNumber: number;
  filename: string;
}): string {
  const safeClinic = (params.clinicId || 'smartcare').replace(/[^a-zA-Z0-9_-]/g, '');
  const safeBranch = (params.branchId || 'all').replace(/[^a-zA-Z0-9_-]/g, '') || 'all';
  const safeDocId = params.documentId.replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanLeaf = sanitizeDocumentFilename(params.filename);
  if (!safeDocId) {
    throw new Error('Cannot construct private storage key without valid document ID.');
  }
  const key = `clinics/${safeClinic}/knowledge-base/${safeBranch}/${safeDocId}/v${params.versionNumber}_${cleanLeaf}`;
  if (!isPrivateKnowledgeStorageKeyValid(key)) {
    throw new Error('Rejected invalid private storage object key.');
  }
  return key;
}

export function validateKnowledgeAttachmentFile(params: {
  filename: string;
  mimeType: string;
  sizeBytes: number;
}): { ok: boolean; error?: string; sanitizedFilename?: string; extension?: string } {
  const leaf = (params.filename || '').trim().split(/[\\/]/).pop() || '';
  if (!leaf || leaf.includes('\0') || leaf.includes('..')) {
    return { ok: false, error: 'Invalid or unsafe attachment filename.' };
  }
  const segments = leaf.split('.');
  for (let i = 1; i < segments.length; i += 1) {
    if (BLOCKED_EXECUTABLE_EXTENSIONS.has(segments[i].toLowerCase())) {
      return {
        ok: false,
        error: `Security block: executable/script extension (.${segments[i].toLowerCase()}) is forbidden.`,
      };
    }
  }
  const cleanName = sanitizeDocumentFilename(leaf);
  const ext = extractFileExtension(cleanName);
  if (!(ALLOWED_DOCUMENT_EXTENSIONS as readonly string[]).includes(ext)) {
    return {
      ok: false,
      error: `Unsupported file format (.${ext || 'unknown'}). Allowed: PDF, PNG, JPG, JPEG, WEBP.`,
    };
  }
  const normalizedMime = (params.mimeType || '').trim().toLowerCase();
  if (!(ALLOWED_DOCUMENT_MIME_TYPES as readonly string[]).includes(normalizedMime)) {
    return { ok: false, error: `Unsupported MIME type "${params.mimeType}".` };
  }
  const expectedMimes = EXTENSION_TO_ALLOWED_MIMES[ext] || [];
  if (!expectedMimes.includes(normalizedMime)) {
    return {
      ok: false,
      error: `MIME type "${normalizedMime}" does not match extension ".${ext}".`,
    };
  }
  if (!Number.isFinite(params.sizeBytes) || params.sizeBytes <= 0) {
    return { ok: false, error: 'Attachment file cannot be empty.' };
  }
  if (params.sizeBytes > MAX_DOCUMENT_FILE_SIZE_BYTES) {
    return { ok: false, error: 'Attachment exceeds the 10 MB maximum file size limit.' };
  }
  return { ok: true, sanitizedFilename: cleanName, extension: ext };
}

export function attachReferenceFileToKnowledgeDoc(params: {
  actor: KnowledgeBaseActor;
  doc: ClinicalKnowledgeDocument;
  storageObjectKey: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  sha256Checksum: string;
  storageModeUsed: KnowledgeDocumentAttachment['storageModeUsed'];
  notes?: string;
  nowIso?: string;
}): ClinicalKnowledgeDocument {
  if (!canActorCreateOrEditKnowledgeDraft(params.actor, params.doc)) {
    throw new Error('Unauthorized: cannot attach reference files to this knowledge document.');
  }
  if (params.doc.status === 'Archived') {
    throw new Error('Cannot attach new files to an Archived document.');
  }
  if (params.doc.status === 'Approved' || params.doc.status === 'Published') {
    throw new Error(
      `Cannot attach files directly to a ${params.doc.status} version. Create a new Draft revision first.`
    );
  }
  if (!isPrivateKnowledgeStorageKeyValid(params.storageObjectKey)) {
    throw new Error('Security violation: attachment must use a private internal storage object key (no public URLs).');
  }
  const validation = validateKnowledgeAttachmentFile({
    filename: params.filename,
    mimeType: params.mimeType,
    sizeBytes: params.sizeBytes,
  });
  if (!validation.ok || !validation.sanitizedFilename) {
    throw new Error(validation.error || 'Invalid attachment file.');
  }
  if (!/^[a-f0-9]{64}$/i.test(params.sha256Checksum)) {
    throw new Error('Valid 64-character SHA-256 checksum is required for attachment integrity.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const attachment: KnowledgeDocumentAttachment = {
    id: `katt_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    storageObjectKey: params.storageObjectKey,
    sanitizedFilename: validation.sanitizedFilename,
    mimeType: params.mimeType.trim().toLowerCase(),
    sizeBytes: params.sizeBytes,
    sha256Checksum: params.sha256Checksum.toLowerCase(),
    storageModeUsed: params.storageModeUsed,
    uploadedByUid: params.actor.uid,
    uploadedByName: params.actor.name,
    uploadedByRole: params.actor.role,
    uploadedAt: nowIso,
    ...(params.notes ? { notes: sanitizeSingleLine(params.notes, 240) } : {}),
  };

  const nextAttachments = [...params.doc.attachments, attachment].slice(0, 25);
  const updatedVersions = params.doc.versions.map((v) =>
    v.versionNumber === params.doc.versionNumber
      ? { ...v, attachmentIds: nextAttachments.map((a) => a.id) }
      : v
  );

  return {
    ...params.doc,
    attachments: nextAttachments,
    versions: updatedVersions,
    auditHistory: [
      ...params.doc.auditHistory,
      makeAuditEntry({
        action: 'AttachmentAdded',
        actor: params.actor,
        versionNumber: params.doc.versionNumber,
        details: `Attached private reference file ${validation.sanitizedFilename} (${params.storageModeUsed}).`,
        timestamp: nowIso,
      }),
    ],
    updatedAt: nowIso,
  };
}

export function assertActorCanDownloadKnowledgeAttachment(
  actor: KnowledgeBaseActor | null | undefined,
  doc: ClinicalKnowledgeDocument,
  attachmentId: string
): KnowledgeDocumentAttachment {
  if (!canStaffViewKnowledgeDoc(actor, doc)) {
    throw new Error('Access denied: you are not authorized to download attachments for this knowledge document.');
  }
  const found = doc.attachments.find((a) => a.id === attachmentId);
  if (!found) {
    throw new Error('Requested attachment record was not found on this document.');
  }
  if (!isPrivateKnowledgeStorageKeyValid(found.storageObjectKey)) {
    throw new Error('Security block: attachment lacks a valid private storage key.');
  }
  return found;
}

export function getKnowledgeStorageRuntimeStatement(isDemoSession: boolean, endpointOverride?: string) {
  const status = getDocumentStorageRuntimeStatus(isDemoSession, endpointOverride);
  return {
    ...status,
    publicUrlsAllowed: false,
    supportsMetadataOnlyFallback: true,
    honestLimitationNotice:
      status.mode === 'live_unconfigured'
        ? 'Cloudflare R2 signer endpoint (VITE_R2_PRESIGN_ENDPOINT) is not configured in this deployment. Private metadata-only reference tracking is active; configure VITE_R2_PRESIGN_ENDPOINT to enable signed private R2 PDF/image uploads.'
        : status.mode === 'demo_memory'
        ? 'Demo Mode simulates private Cloudflare R2 storage using session-local memory and SHA-256 verification. No public URLs are exposed.'
        : 'Connected to private Cloudflare R2 presigned worker; binary objects remain out of Firestore and never use public URLs.',
  };
}

// ==========================================
// Review-Due, Overdue, Search & Dashboard Analytics
// ==========================================

export function getKnowledgeReviewDueState(
  doc: Pick<ClinicalKnowledgeDocument, 'status' | 'reviewDueDate'>,
  referenceDateYmd: string = new Date().toISOString().slice(0, 10)
): {
  state: KnowledgeReviewDueState;
  daysUntilDue: number | null;
  isOverdue: boolean;
  isDueSoon: boolean;
} {
  if (doc.status === 'Archived' || doc.status === 'Rejected') {
    return { state: 'Current', daysUntilDue: null, isOverdue: false, isDueSoon: false };
  }
  const days = calculateDaysUntilDate(doc.reviewDueDate, referenceDateYmd);
  if (days === null) {
    return { state: 'Current', daysUntilDue: null, isOverdue: false, isDueSoon: false };
  }
  if (days < 0) {
    return { state: 'Overdue', daysUntilDue: days, isOverdue: true, isDueSoon: false };
  }
  if (days <= REVIEW_DUE_SOON_WINDOW_DAYS) {
    return { state: 'Due Soon', daysUntilDue: days, isOverdue: false, isDueSoon: true };
  }
  return { state: 'Current', daysUntilDue: days, isOverdue: false, isDueSoon: false };
}

export function searchAndFilterKnowledgeDocs(params: {
  docs: ClinicalKnowledgeDocument[];
  actor?: KnowledgeBaseActor | null;
  query?: string;
  documentType?: KnowledgeDocumentType | 'ALL';
  status?: KnowledgeDocumentStatus | 'ALL' | 'OVERDUE';
  department?: string | 'ALL';
  category?: string | 'ALL';
  branchId?: string | 'ALL';
  activeGuidanceOnly?: boolean;
  referenceDateYmd?: string;
}): ClinicalKnowledgeDocument[] {
  const refDate = params.referenceDateYmd || new Date().toISOString().slice(0, 10);
  const accessible = params.activeGuidanceOnly
    ? getActivePublishedGuidance(params.docs, params.actor)
    : filterKnowledgeDocsForActor(params.docs, params.actor);

  const q = (params.query || '').trim().toLowerCase();

  return accessible.filter((doc) => {
    if (params.documentType && params.documentType !== 'ALL' && doc.documentType !== params.documentType) {
      return false;
    }
    if (params.department && params.department !== 'ALL' && doc.department !== params.department) {
      return false;
    }
    if (params.category && params.category !== 'ALL' && doc.category !== params.category) {
      return false;
    }
    if (params.branchId && params.branchId !== 'ALL') {
      if (doc.branchId !== 'all' && doc.branchId !== params.branchId) {
        return false;
      }
    }
    if (params.status && params.status !== 'ALL') {
      if (params.status === 'OVERDUE') {
        const due = getKnowledgeReviewDueState(doc, refDate);
        if (!due.isOverdue || doc.status !== 'Published') return false;
      } else if (doc.status !== params.status) {
        return false;
      }
    }
    if (q) {
      const haystacks = [
        doc.documentCode,
        doc.title,
        doc.category,
        doc.department,
        doc.summary,
        ...doc.tags,
      ];
      const matched = haystacks.some((h) => h.toLowerCase().includes(q));
      if (!matched) return false;
    }
    return true;
  });
}

export function resolveRelatedKnowledgeDocuments(
  doc: ClinicalKnowledgeDocument,
  allDocs: ClinicalKnowledgeDocument[],
  actor?: KnowledgeBaseActor | null
): ClinicalKnowledgeDocument[] {
  if (!doc.relatedDocumentIds?.length) return [];
  const accessible = filterKnowledgeDocsForActor(allDocs, actor);
  const byId = new Map(accessible.map((d) => [d.id, d]));
  return doc.relatedDocumentIds
    .map((rid) => byId.get(rid))
    .filter((item): item is ClinicalKnowledgeDocument => Boolean(item && item.status !== 'Archived' && item.status !== 'Rejected'));
}

export function buildKnowledgeBaseDashboardSummary(params: {
  docs: ClinicalKnowledgeDocument[];
  actor?: KnowledgeBaseActor | null;
  branchId?: string | 'ALL';
  referenceDateYmd?: string;
}): KnowledgeBaseDashboardSummary {
  const refDate = params.referenceDateYmd || new Date().toISOString().slice(0, 10);
  const scoped = searchAndFilterKnowledgeDocs({
    docs: params.docs,
    actor: params.actor,
    branchId: params.branchId || 'ALL',
    referenceDateYmd: refDate,
  });

  const deptCounts = new Map<string, number>();
  let publishedCount = 0;
  let protocolsPublishedCount = 0;
  let sopsPublishedCount = 0;
  let draftCount = 0;
  let underReviewCount = 0;
  let approvedPendingPublishCount = 0;
  let archivedCount = 0;
  let rejectedCount = 0;
  let overdueReviewCount = 0;
  let dueSoonReviewCount = 0;

  for (const doc of scoped) {
    if (doc.status === 'Published') {
      publishedCount += 1;
      if (doc.documentType === 'Clinical Protocol') protocolsPublishedCount += 1;
      else sopsPublishedCount += 1;
    } else if (doc.status === 'Draft') {
      draftCount += 1;
    } else if (doc.status === 'Under Review') {
      underReviewCount += 1;
    } else if (doc.status === 'Approved') {
      approvedPendingPublishCount += 1;
    } else if (doc.status === 'Archived') {
      archivedCount += 1;
    } else if (doc.status === 'Rejected') {
      rejectedCount += 1;
    }

    if (doc.status === 'Published') {
      const due = getKnowledgeReviewDueState(doc, refDate);
      if (due.isOverdue) overdueReviewCount += 1;
      else if (due.isDueSoon) dueSoonReviewCount += 1;
    }

    if (doc.status !== 'Archived' && doc.status !== 'Rejected') {
      deptCounts.set(doc.department, (deptCounts.get(doc.department) || 0) + 1);
    }
  }

  const departmentBreakdown = Array.from(deptCounts.entries())
    .map(([department, count]) => ({ department, count }))
    .sort((a, b) => b.count - a.count || a.department.localeCompare(b.department));

  return {
    totalAccessible: scoped.length,
    publishedCount,
    protocolsPublishedCount,
    sopsPublishedCount,
    draftCount,
    underReviewCount,
    approvedPendingPublishCount,
    archivedCount,
    rejectedCount,
    overdueReviewCount,
    dueSoonReviewCount,
    departmentBreakdown,
  };
}
