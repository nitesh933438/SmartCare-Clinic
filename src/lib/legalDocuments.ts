import {
  ClinicBranch,
  LegalDocumentAccessAuditEntry,
  LegalDocumentCategoryConfig,
  LegalDocumentDashboardMetrics,
  LegalDocumentRecord,
  LegalDocumentStatus,
  LegalDocumentVisibilityScope,
  LegalRenewalStatus,
  LegalRenewalTaskRecord,
  LegalRequirementReviewFrequency,
  LegalRequirementTrackingStatus,
  LegalStorageModeUsed,
  LegalVerificationOutcome,
  RegulatoryRequirementChecklistRecord,
  StaffMember,
  StaffRole,
} from '../types/clinic';
import {
  ALLOWED_DOCUMENT_EXTENSIONS,
  ALLOWED_DOCUMENT_MIME_TYPES,
  BLOCKED_EXECUTABLE_EXTENSIONS,
  EXTENSION_TO_ALLOWED_MIMES,
  MAX_DOCUMENT_FILE_SIZE_BYTES,
  computeBinarySha256Hex,
  extractFileExtension,
  getDocumentStorageRuntimeStatus,
  sanitizeDocumentFilename,
  verifyDownloadedBytesIntegrity,
} from './patientDocuments';
import { canStaffAccessBranch } from './branchIsolation';

export const DEFAULT_LEGAL_REMINDER_INTERVALS_DAYS = [90, 60, 30, 7] as const;

export const LEGAL_DOCUMENT_VISIBILITY_SCOPES: LegalDocumentVisibilityScope[] = [
  'All Staff',
  'Admin & Clinical',
  'Pharmacy & Admin',
  'Finance & Insurance',
  'Administrative & Front Desk',
  'Admin Only',
];

export const LEGAL_DOCUMENT_STATUSES: LegalDocumentStatus[] = [
  'Draft',
  'Pending Verification',
  'Active',
  'Expiring Soon',
  'Expired',
  'Suspended',
  'Revoked',
  'Archived',
];

export const LEGAL_RENEWAL_STATUSES: LegalRenewalStatus[] = [
  'Pending',
  'In Progress',
  'Submitted Externally',
  'Completed',
  'Overdue',
  'Cancelled',
];

export const LEGAL_REQUIREMENT_FREQUENCIES: LegalRequirementReviewFrequency[] = [
  'Monthly',
  'Quarterly',
  'Semi-Annual',
  'Annual',
  'As Configured',
];

export const LEGAL_REQUIREMENT_STATUSES: LegalRequirementTrackingStatus[] = [
  'Not Started',
  'Pending Document',
  'Linked Document Active',
  'Needs Review',
  'Not Applicable',
];

export const LEGAL_NON_COMPLIANCE_DISCLAIMER =
  'Operational tracking only: uploaded, verified, or active records in this register do not by themselves certify statutory or regulatory compliance. Verify applicable requirements with qualified legal or regulatory advisors.';

export const LEGAL_NO_AUTO_GOV_SUBMISSION_NOTICE =
  'Manual external filing required: SmartCare never auto-renews licenses or submits applications to government authorities or portals.';

export const LEGAL_STATE_DISTINCTION_NOTE =
  'Uploaded != Verified != Active != Compliant. Every uploaded file remains Unverified until an authorized Admin inspects and records verification.';

const SENSITIVE_PII_TERMS = [
  /\bpatient\s*name\b/i,
  /\bdiagnosis\b/i,
  /\bchief\s*complaint\b/i,
  /\bmrn\b/i,
  /\baadhaar\b/i,
  /\bpan\s*card\b/i,
  /\bssn\b/i,
];

export function hasPotentialPatientPii(text: string | undefined): boolean {
  if (!text) return false;
  return SENSITIVE_PII_TERMS.some((rx) => rx.test(text));
}

export function sanitizeLegalOperationalText(text: string | undefined, maxLen = 500): string {
  const clean = String(text || '').replace(/[\r\n]+/g, ' ').trim();
  if (!clean) return '';
  return clean.length > maxLen ? clean.slice(0, maxLen) : clean;
}

// ==========================================
// RBAC & Role Access Helpers
// ==========================================

export function canRoleConfigureLegalCategories(role: StaffRole | undefined): boolean {
  return role === 'Admin';
}

export function canRoleManageRequirements(role: StaffRole | undefined): boolean {
  return role === 'Admin';
}

export function canRoleVerifyLegalDocuments(role: StaffRole | undefined): boolean {
  return role === 'Admin';
}

export function canRoleCreateOrUploadLegalDocuments(role: StaffRole | undefined): boolean {
  return role === 'Admin' || role === 'Doctor' || role === 'Pharmacist' || role === 'Receptionist' || role === 'Accountant';
}

export function canRoleManageRenewalTasks(role: StaffRole | undefined): boolean {
  return role === 'Admin';
}

export function canRoleViewLegalExpenses(role: StaffRole | undefined): boolean {
  return role === 'Admin' || role === 'Accountant';
}

export function canRoleViewLegalAuditHistory(role: StaffRole | undefined): boolean {
  return role === 'Admin';
}

export function canRoleViewVisibilityScope(
  role: StaffRole | undefined,
  scope: LegalDocumentVisibilityScope
): boolean {
  if (!role) return false;
  if (role === 'Admin') return true;
  switch (scope) {
    case 'All Staff':
      return true;
    case 'Admin & Clinical':
      return role === 'Doctor';
    case 'Pharmacy & Admin':
      return role === 'Pharmacist';
    case 'Finance & Insurance':
      return role === 'Accountant';
    case 'Administrative & Front Desk':
      return role === 'Receptionist' || role === 'Accountant';
    case 'Admin Only':
    default:
      return false;
  }
}

export function canStaffViewLegalDocument(
  actor: { uid: string; role: StaffRole; branchId?: string; branchIds?: string[] },
  doc: LegalDocumentRecord
): boolean {
  if (!canStaffAccessBranch(actor, doc.branchId)) {
    return false;
  }
  if (actor.role === 'Admin') return true;
  if (doc.responsibleStaffUid && doc.responsibleStaffUid === actor.uid) {
    return true;
  }
  return canRoleViewVisibilityScope(actor.role, doc.visibilityScope);
}

export function canStaffUpdateRenewalTask(
  actor: { uid: string; role: StaffRole; branchId?: string; branchIds?: string[] },
  task: LegalRenewalTaskRecord
): boolean {
  if (!canStaffAccessBranch(actor, task.branchId)) return false;
  if (actor.role === 'Admin') return true;
  return task.assignedToUid === actor.uid;
}

// ==========================================
// Private Storage & Validation Helpers (Reusing patientDocuments primitives)
// ==========================================

export function isPrivateLegalStorageKeyValid(key: string | undefined): boolean {
  if (!key) return false;
  const trimmed = key.trim();
  if (!trimmed) return false;
  if (/^https?:\/\//i.test(trimmed)) return false;
  if (/^data:/i.test(trimmed)) return false;
  if (/^blob:/i.test(trimmed)) return false;
  if (trimmed.includes('..') || trimmed.includes('?') || trimmed.includes('#')) return false;
  return trimmed.startsWith('clinics/') || trimmed.startsWith('private/');
}

export function buildSafeLegalDocumentStorageKey(params: {
  clinicId?: string;
  branchId: string;
  documentId: string;
  filename: string;
}): string {
  const safeClinic = (params.clinicId || 'smartcare').replace(/[^a-zA-Z0-9_-]/g, '');
  const safeBranch = params.branchId.replace(/[^a-zA-Z0-9_-]/g, '') || 'branch-main';
  const safeDocId = params.documentId.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeName = sanitizeDocumentFilename(params.filename);
  return `clinics/${safeClinic}/legal-documents/${safeBranch}/${safeDocId}/${safeName}`;
}

export function validateLegalDocumentUploadFile(params: {
  filename: string;
  mimeType: string;
  sizeBytes: number;
  bytes?: Uint8Array;
}): { ok: boolean; error?: string; sanitizedFilename?: string; extension?: string } {
  const cleanName = sanitizeDocumentFilename(params.filename);
  const ext = extractFileExtension(cleanName);
  if (!ext || BLOCKED_EXECUTABLE_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: `Blocked or invalid file extension (${ext || 'none'}). Upload PDF or image scans only.`,
    };
  }
  if (!(ALLOWED_DOCUMENT_EXTENSIONS as readonly string[]).includes(ext)) {
    return {
      ok: false,
      error: `Unsupported file type ".${ext}". Allowed: pdf, png, jpg, jpeg, webp.`,
    };
  }
  const normalizedMime = params.mimeType.trim().toLowerCase();
  if (!(ALLOWED_DOCUMENT_MIME_TYPES as readonly string[]).includes(normalizedMime)) {
    return {
      ok: false,
      error: `Unsupported MIME type "${params.mimeType}".`,
    };
  }
  const allowedMimesForExt = EXTENSION_TO_ALLOWED_MIMES[ext];
  if (!allowedMimesForExt || !allowedMimesForExt.includes(normalizedMime)) {
    return {
      ok: false,
      error: `File extension ".${ext}" does not match MIME type "${params.mimeType}".`,
    };
  }
  if (!Number.isFinite(params.sizeBytes) || params.sizeBytes <= 0) {
    return { ok: false, error: 'Uploaded document file cannot be empty.' };
  }
  if (params.sizeBytes > MAX_DOCUMENT_FILE_SIZE_BYTES) {
    return { ok: false, error: 'Document exceeds the 10 MB maximum file size limit.' };
  }
  if (params.bytes && params.bytes.length !== params.sizeBytes) {
    return { ok: false, error: 'Uploaded byte length mismatch detected.' };
  }
  return { ok: true, sanitizedFilename: cleanName, extension: ext };
}

export function getLegalStorageSecurityStatement(isDemoSession = true): {
  storageMode: LegalStorageModeUsed;
  isProductionPrivateObjectStorage: boolean;
  encryptionClaim: string;
  integrityCheck: string;
} {
  const status = getDocumentStorageRuntimeStatus(isDemoSession);
  const isProdR2 = status.mode === 'live_r2_presigned';
  return {
    storageMode: isProdR2 ? 'r2_presigned_private' : 'demo_memory_only',
    isProductionPrivateObjectStorage: isProdR2,
    encryptionClaim: isProdR2
      ? 'Server-side encryption at rest depends on the private R2 bucket configuration; browser code computes SHA-256 checksums without claiming client-side key encryption.'
      : status.mode === 'live_unconfigured'
      ? 'Live private R2 endpoint (VITE_R2_PRESIGN_ENDPOINT) is not configured; browser code does not store blobs in Firestore or claim client-side encryption.'
      : 'Demo memory storage active (no browser-side encryption applied); SHA-256 file integrity checksums are verified locally and no raw document blobs are stored in Firestore.',
    integrityCheck: 'SHA-256 checksum recorded at upload and re-verified on download.',
  };
}

export async function computeLegalDocumentSha256(bytes: Uint8Array): Promise<string> {
  return computeBinarySha256Hex(bytes);
}

export async function verifyLegalDocumentDownloadedBytes(
  bytes: Uint8Array,
  expectedSha256: string
): Promise<{ valid: boolean; actualSha256: string }> {
  return verifyDownloadedBytesIntegrity(bytes, expectedSha256);
}

// ==========================================
// Code & Reminder Date Helpers
// ==========================================

export function generateLegalCategoryCode(existing: LegalDocumentCategoryConfig[]): string {
  let maxNum = 0;
  for (const item of existing) {
    const match = /LGCAT-(\d+)/i.exec(item.categoryCode || '');
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `LGCAT-${String(maxNum + 1).padStart(4, '0')}`;
}

export function generateLegalDocumentCode(
  existing: LegalDocumentRecord[],
  dateIso = new Date().toISOString()
): string {
  const year = dateIso.slice(0, 4) || String(new Date().getUTCFullYear());
  let maxNum = 0;
  for (const doc of existing) {
    const match = new RegExp(`LDOC-${year}-(\\d+)`, 'i').exec(doc.documentCode || '');
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `LDOC-${year}-${String(maxNum + 1).padStart(4, '0')}`;
}

export function generateLegalRenewalCode(
  existing: LegalRenewalTaskRecord[],
  dateIso = new Date().toISOString()
): string {
  const year = dateIso.slice(0, 4) || String(new Date().getUTCFullYear());
  let maxNum = 0;
  for (const r of existing) {
    const match = new RegExp(`LREN-${year}-(\\d+)`, 'i').exec(r.renewalCode || '');
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `LREN-${year}-${String(maxNum + 1).padStart(4, '0')}`;
}

export function generateRequirementCode(
  existing: RegulatoryRequirementChecklistRecord[],
  dateIso = new Date().toISOString()
): string {
  const year = dateIso.slice(0, 4) || String(new Date().getUTCFullYear());
  let maxNum = 0;
  for (const item of existing) {
    const match = new RegExp(`LREQ-${year}-(\\d+)`, 'i').exec(item.requirementCode || '');
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `LREQ-${year}-${String(maxNum + 1).padStart(4, '0')}`;
}

export function normalizeReminderIntervals(intervals?: number[]): number[] {
  const raw = Array.isArray(intervals) && intervals.length > 0
    ? intervals
    : [...DEFAULT_LEGAL_REMINDER_INTERVALS_DAYS];
  const valid = raw
    .map((n) => Math.round(Number(n)))
    .filter((n) => Number.isFinite(n) && n > 0 && n <= 365);
  return Array.from(new Set(valid.length > 0 ? valid : [...DEFAULT_LEGAL_REMINDER_INTERVALS_DAYS])).sort(
    (a, b) => b - a
  );
}

export function parseIsoDateOnlyUtcMs(dateYmd: string | undefined): number | null {
  if (!dateYmd || !/^\d{4}-\d{2}-\d{2}$/.test(dateYmd)) return null;
  const ms = Date.parse(`${dateYmd}T00:00:00.000Z`);
  return Number.isFinite(ms) ? ms : null;
}

export function calculateDaysUntilDate(
  targetYmd: string | undefined,
  referenceDateYmd: string = new Date().toISOString().slice(0, 10)
): number | null {
  const targetMs = parseIsoDateOnlyUtcMs(targetYmd);
  const refMs = parseIsoDateOnlyUtcMs(referenceDateYmd);
  if (targetMs === null || refMs === null) return null;
  return Math.round((targetMs - refMs) / (24 * 60 * 60 * 1000));
}

export function subtractDaysFromYmd(targetYmd: string, days: number): string {
  const targetMs = parseIsoDateOnlyUtcMs(targetYmd);
  if (targetMs === null) return targetYmd;
  const d = new Date(targetMs - Math.max(0, days) * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export function computeEffectiveLegalDocumentStatus(
  doc: LegalDocumentRecord,
  referenceDateYmd: string = new Date().toISOString().slice(0, 10)
): LegalDocumentStatus {
  if (
    doc.status === 'Draft' ||
    doc.status === 'Pending Verification' ||
    doc.status === 'Suspended' ||
    doc.status === 'Revoked' ||
    doc.status === 'Archived'
  ) {
    return doc.status;
  }
  if (!doc.verified) {
    return 'Pending Verification';
  }
  if (!doc.hasExpiry || !doc.expiryDate) {
    return 'Active';
  }
  const daysLeft = calculateDaysUntilDate(doc.expiryDate, referenceDateYmd);
  if (daysLeft === null) return doc.status;
  if (daysLeft < 0) return 'Expired';
  const maxReminderWindow = Math.max(
    30,
    ...(doc.reminderIntervalsDays?.length ? doc.reminderIntervalsDays : [90])
  );
  if (daysLeft <= maxReminderWindow) return 'Expiring Soon';
  return 'Active';
}

export function isLegalRenewalOverdue(
  task: LegalRenewalTaskRecord,
  referenceDateYmd: string = new Date().toISOString().slice(0, 10)
): boolean {
  if (task.status === 'Completed' || task.status === 'Cancelled') return false;
  if (task.status === 'Overdue') return true;
  const daysLeft = calculateDaysUntilDate(task.dueDate, referenceDateYmd);
  return daysLeft !== null && daysLeft < 0;
}

// ==========================================
// Domain Mutations & Business Invariants
// ==========================================

export function createOrUpdateLegalCategoryConfig(params: {
  actor: { uid: string; name: string; role: StaffRole };
  existingCategories: LegalDocumentCategoryConfig[];
  editingCategoryId?: string;
  name: string;
  description: string;
  defaultVisibilityScope: LegalDocumentVisibilityScope;
  requiresExpiryDefault: boolean;
  defaultReminderIntervalsDays?: number[];
  clinicApplicable: boolean;
  applicableBranches: 'ALL' | string[];
  active: boolean;
  configurationNote?: string;
  nowIso?: string;
}): LegalDocumentCategoryConfig {
  if (!canRoleConfigureLegalCategories(params.actor.role)) {
    throw new Error('Unauthorized: only clinic Admin can configure legal document categories.');
  }
  const cleanName = sanitizeLegalOperationalText(params.name, 100);
  const cleanDesc = sanitizeLegalOperationalText(params.description, 320);
  if (!cleanName || cleanName.length < 3) {
    throw new Error('Category name must be at least 3 characters.');
  }
  if (!cleanDesc || cleanDesc.length < 5) {
    throw new Error('Category description must be at least 5 characters.');
  }
  if (hasPotentialPatientPii(cleanName) || hasPotentialPatientPii(cleanDesc)) {
    throw new Error('Zero-PII policy: patient clinical identifiers are prohibited in legal category configurations.');
  }

  const duplicate = params.existingCategories.find(
    (c) =>
      c.id !== params.editingCategoryId &&
      c.name.trim().toLowerCase() === cleanName.toLowerCase()
  );
  if (duplicate) {
    throw new Error(`A category named "${cleanName}" already exists (${duplicate.categoryCode}).`);
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const normalizedIntervals = normalizeReminderIntervals(params.defaultReminderIntervalsDays);
  const existing = params.editingCategoryId
    ? params.existingCategories.find((c) => c.id === params.editingCategoryId)
    : undefined;

  if (params.editingCategoryId && !existing) {
    throw new Error('Selected legal category was not found.');
  }

  if (existing) {
    return {
      ...existing,
      name: cleanName,
      description: cleanDesc,
      defaultVisibilityScope: params.defaultVisibilityScope,
      requiresExpiryDefault: params.requiresExpiryDefault,
      defaultReminderIntervalsDays: normalizedIntervals,
      clinicApplicable: params.clinicApplicable,
      applicableBranches:
        params.applicableBranches === 'ALL'
          ? 'ALL'
          : Array.from(new Set(params.applicableBranches.filter(Boolean))),
      active: params.active,
      configurationNote: sanitizeLegalOperationalText(params.configurationNote, 240) || undefined,
      nonComplianceClaimNotice: true,
      updatedByUid: params.actor.uid,
      updatedByName: params.actor.name,
      updatedAt: nowIso,
    };
  }

  const categoryCode = generateLegalCategoryCode(params.existingCategories);
  return {
    id: `lgcat_${categoryCode.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
    categoryCode,
    name: cleanName,
    description: cleanDesc,
    defaultVisibilityScope: params.defaultVisibilityScope,
    requiresExpiryDefault: params.requiresExpiryDefault,
    defaultReminderIntervalsDays: normalizedIntervals,
    clinicApplicable: params.clinicApplicable,
    applicableBranches:
      params.applicableBranches === 'ALL'
        ? 'ALL'
        : Array.from(new Set(params.applicableBranches.filter(Boolean))),
    active: params.active,
    configurationNote: sanitizeLegalOperationalText(params.configurationNote, 240) || undefined,
    nonComplianceClaimNotice: true,
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function createLegalDocumentRecord(params: {
  actor: { uid: string; name: string; role: StaffRole; branchId?: string; branchIds?: string[] };
  existingDocuments: LegalDocumentRecord[];
  categories: LegalDocumentCategoryConfig[];
  branchId: string;
  department: string;
  categoryId: string;
  title: string;
  issuingAuthority: string;
  referenceNumber: string;
  issueDate: string;
  hasExpiry: boolean;
  expiryDate?: string;
  reminderIntervalsDays?: number[];
  responsibleStaff: Pick<StaffMember, 'uid' | 'id' | 'name' | 'role'>;
  visibilityScope?: LegalDocumentVisibilityScope;
  saveAsDraft?: boolean;
  fileAttachment?: {
    storageObjectKey: string;
    sanitizedFilename: string;
    mimeType: string;
    sizeBytes: number;
    sha256Checksum: string;
    storageModeUsed: LegalStorageModeUsed;
  };
  linkedAssetId?: string;
  linkedAssetCode?: string;
  linkedVendorId?: string;
  linkedVendorCode?: string;
  linkedWasteAgreementRef?: string;
  linkedFireSafetyInspectionId?: string;
  linkedExpenseId?: string;
  notes?: string;
  idempotencyKey?: string;
  previousDocument?: LegalDocumentRecord;
  nowIso?: string;
}): LegalDocumentRecord {
  if (!canRoleCreateOrUploadLegalDocuments(params.actor.role)) {
    throw new Error('Unauthorized role for creating legal document records.');
  }
  if (!canStaffAccessBranch(params.actor, params.branchId)) {
    throw new Error(`Branch isolation violation: actor cannot create legal documents in branch ${params.branchId}.`);
  }

  if (params.idempotencyKey) {
    const existingByIdemp = params.existingDocuments.find(
      (d) => d.idempotencyKey === params.idempotencyKey
    );
    if (existingByIdemp) {
      throw new Error(`Duplicate submission prevented (idempotency key already used by ${existingByIdemp.documentCode}).`);
    }
  }

  const category = params.categories.find((c) => c.id === params.categoryId);
  if (!category || !category.active || !category.clinicApplicable) {
    throw new Error('Selected document category is missing, inactive, or marked not applicable for this clinic.');
  }
  if (
    category.applicableBranches !== 'ALL' &&
    !category.applicableBranches.includes(params.branchId)
  ) {
    throw new Error(`Category "${category.name}" is not configured for branch ${params.branchId}.`);
  }

  const cleanTitle = sanitizeLegalOperationalText(params.title, 160);
  const cleanAuthority = sanitizeLegalOperationalText(params.issuingAuthority, 140);
  const cleanRef = sanitizeLegalOperationalText(params.referenceNumber, 80);
  const cleanDept = sanitizeLegalOperationalText(params.department, 80) || 'Administration';
  const cleanNotes = sanitizeLegalOperationalText(params.notes, 500);

  if (!cleanTitle || !cleanAuthority || !cleanRef) {
    throw new Error('Document title, issuing authority, and reference number are required.');
  }
  if (
    hasPotentialPatientPii(cleanTitle) ||
    hasPotentialPatientPii(cleanAuthority) ||
    hasPotentialPatientPii(cleanNotes)
  ) {
    throw new Error('Zero-PII policy: patient clinical identifiers are prohibited in legal document records.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(params.issueDate)) {
    throw new Error('Issue date must use YYYY-MM-DD format.');
  }
  if (params.hasExpiry) {
    if (!params.expiryDate || !/^\d{4}-\d{2}-\d{2}$/.test(params.expiryDate)) {
      throw new Error('Expiry date (YYYY-MM-DD) is required when expiry tracking is enabled.');
    }
    if (params.expiryDate < params.issueDate) {
      throw new Error('Expiry date cannot precede issue date.');
    }
  }

  if (!params.previousDocument) {
    const dupRef = params.existingDocuments.find(
      (d) =>
        d.branchId === params.branchId &&
        d.categoryId === params.categoryId &&
        d.referenceNumber.trim().toLowerCase() === cleanRef.toLowerCase() &&
        d.status !== 'Archived' &&
        d.status !== 'Revoked' &&
        d.status !== 'Expired'
    );
    if (dupRef) {
      throw new Error(
        `Duplicate document registration blocked: reference "${cleanRef}" already exists on active/pending record ${dupRef.documentCode}.`
      );
    }
  }

  if (params.fileAttachment) {
    if (!isPrivateLegalStorageKeyValid(params.fileAttachment.storageObjectKey)) {
      throw new Error('Security violation: document file must use a private internal storage object key (no public URLs or data URIs).');
    }
    const validation = validateLegalDocumentUploadFile({
      filename: params.fileAttachment.sanitizedFilename,
      mimeType: params.fileAttachment.mimeType,
      sizeBytes: params.fileAttachment.sizeBytes,
    });
    if (!validation.ok) {
      throw new Error(validation.error || 'Invalid legal document file attachment.');
    }
    if (!/^[a-f0-9]{64}$/i.test(params.fileAttachment.sha256Checksum)) {
      throw new Error('SHA-256 checksum is required for uploaded document files.');
    }
  } else if (!params.saveAsDraft) {
    throw new Error('Attach a validated PDF/image file or save the record as Draft.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const documentCode = generateLegalDocumentCode(params.existingDocuments, nowIso);
  const id = `ldoc_${params.branchId.replace(/[^a-zA-Z0-9]/g, '_')}_${documentCode.replace(/[^a-zA-Z0-9]/g, '_')}`;
  const versionNumber = params.previousDocument ? params.previousDocument.versionNumber + 1 : 1;
  const initialStatus: LegalDocumentStatus = params.saveAsDraft ? 'Draft' : 'Pending Verification';
  const visibilityScope = params.visibilityScope || category.defaultVisibilityScope;
  const reminderIntervals = normalizeReminderIntervals(
    params.reminderIntervalsDays || category.defaultReminderIntervalsDays
  );

  const auditEntry: LegalDocumentAccessAuditEntry = {
    id: `ldaud_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    action: params.previousDocument ? 'RenewedVersionIssued' : params.fileAttachment ? 'FileUploaded' : 'Created',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    timestamp: nowIso,
    remarks: params.previousDocument
      ? `Issued renewed version ${versionNumber} succeeding ${params.previousDocument.documentCode}. Awaiting Admin verification.`
      : params.fileAttachment
      ? `Document registered (${initialStatus}) with SHA-256 verified file ${params.fileAttachment.sanitizedFilename}.`
      : 'Draft legal document metadata created without file attachment.',
  };

  return {
    id,
    documentCode,
    branchId: params.branchId,
    department: cleanDept,
    categoryId: category.id,
    categoryName: category.name,
    title: cleanTitle,
    issuingAuthority: cleanAuthority,
    referenceNumber: cleanRef,
    issueDate: params.issueDate,
    hasExpiry: params.hasExpiry,
    ...(params.hasExpiry && params.expiryDate ? { expiryDate: params.expiryDate } : {}),
    reminderIntervalsDays: reminderIntervals,
    responsibleStaffUid: params.responsibleStaff.uid || params.responsibleStaff.id,
    responsibleStaffName: params.responsibleStaff.name,
    responsibleStaffRole: params.responsibleStaff.role,
    visibilityScope,
    status: initialStatus,
    uploadedFileAttached: Boolean(params.fileAttachment),
    verified: false, // Uploaded NEVER equals Verified
    ...(params.fileAttachment
      ? {
          storageObjectKey: params.fileAttachment.storageObjectKey,
          sanitizedFilename: params.fileAttachment.sanitizedFilename,
          mimeType: params.fileAttachment.mimeType,
          sizeBytes: params.fileAttachment.sizeBytes,
          sha256Checksum: params.fileAttachment.sha256Checksum,
          storageModeUsed: params.fileAttachment.storageModeUsed,
        }
      : {}),
    versionNumber,
    ...(params.previousDocument
      ? {
          previousDocumentId: params.previousDocument.id,
          previousDocumentCode: params.previousDocument.documentCode,
        }
      : {}),
    ...(params.linkedAssetId ? { linkedAssetId: params.linkedAssetId } : {}),
    ...(params.linkedAssetCode ? { linkedAssetCode: params.linkedAssetCode } : {}),
    ...(params.linkedVendorId ? { linkedVendorId: params.linkedVendorId } : {}),
    ...(params.linkedVendorCode ? { linkedVendorCode: params.linkedVendorCode } : {}),
    ...(params.linkedWasteAgreementRef ? { linkedWasteAgreementRef: params.linkedWasteAgreementRef } : {}),
    ...(params.linkedFireSafetyInspectionId
      ? { linkedFireSafetyInspectionId: params.linkedFireSafetyInspectionId }
      : {}),
    ...(params.linkedExpenseId ? { linkedExpenseId: params.linkedExpenseId } : {}),
    remindersSentDays: [],
    ...(cleanNotes ? { notes: cleanNotes } : {}),
    versions: [
      {
        versionNumber,
        title: cleanTitle,
        referenceNumber: cleanRef,
        issuingAuthority: cleanAuthority,
        issueDate: params.issueDate,
        hasExpiry: params.hasExpiry,
        ...(params.hasExpiry && params.expiryDate ? { expiryDate: params.expiryDate } : {}),
        status: initialStatus,
        verified: false,
        ...(params.fileAttachment
          ? {
              storageObjectKey: params.fileAttachment.storageObjectKey,
              sanitizedFilename: params.fileAttachment.sanitizedFilename,
              sha256Checksum: params.fileAttachment.sha256Checksum,
            }
          : {}),
        savedAt: nowIso,
        savedByUid: params.actor.uid,
        savedByName: params.actor.name,
        changeNote: params.previousDocument
          ? `New version issued from ${params.previousDocument.documentCode}.`
          : 'Initial registration.',
      },
    ],
    verificationHistory: [],
    auditHistory: [auditEntry],
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
    nonLegalComplianceNotice: true,
    noAutoGovernmentSubmission: true,
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function attachOrUpdateDocumentFile(params: {
  actor: { uid: string; name: string; role: StaffRole; branchId?: string; branchIds?: string[] };
  doc: LegalDocumentRecord;
  fileAttachment: {
    storageObjectKey: string;
    sanitizedFilename: string;
    mimeType: string;
    sizeBytes: number;
    sha256Checksum: string;
    storageModeUsed: LegalStorageModeUsed;
  };
  submitForVerification?: boolean;
  changeNote?: string;
  nowIso?: string;
}): LegalDocumentRecord {
  if (!canRoleCreateOrUploadLegalDocuments(params.actor.role)) {
    throw new Error('Unauthorized to attach legal document files.');
  }
  if (!canStaffViewLegalDocument(params.actor, params.doc)) {
    throw new Error('Unauthorized branch or scope access for this legal document.');
  }
  if (params.doc.status === 'Revoked' || params.doc.status === 'Archived') {
    throw new Error(`Cannot modify file on ${params.doc.status} document.`);
  }
  if (!isPrivateLegalStorageKeyValid(params.fileAttachment.storageObjectKey)) {
    throw new Error('Invalid private storage key rejected.');
  }
  const validation = validateLegalDocumentUploadFile({
    filename: params.fileAttachment.sanitizedFilename,
    mimeType: params.fileAttachment.mimeType,
    sizeBytes: params.fileAttachment.sizeBytes,
  });
  if (!validation.ok) {
    throw new Error(validation.error || 'Invalid legal file attachment.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nextStatus: LegalDocumentStatus = params.submitForVerification === false && params.doc.status === 'Draft'
    ? 'Draft'
    : 'Pending Verification';
  const nextVersion = params.doc.versionNumber + 1;

  return {
    ...params.doc,
    uploadedFileAttached: true,
    verified: false, // Re-uploading resets verification until Admin re-verifies
    status: nextStatus,
    storageObjectKey: params.fileAttachment.storageObjectKey,
    sanitizedFilename: params.fileAttachment.sanitizedFilename,
    mimeType: params.fileAttachment.mimeType,
    sizeBytes: params.fileAttachment.sizeBytes,
    sha256Checksum: params.fileAttachment.sha256Checksum,
    storageModeUsed: params.fileAttachment.storageModeUsed,
    versionNumber: nextVersion,
    versions: [
      ...params.doc.versions,
      {
        versionNumber: nextVersion,
        title: params.doc.title,
        referenceNumber: params.doc.referenceNumber,
        issuingAuthority: params.doc.issuingAuthority,
        issueDate: params.doc.issueDate,
        hasExpiry: params.doc.hasExpiry,
        ...(params.doc.expiryDate ? { expiryDate: params.doc.expiryDate } : {}),
        status: nextStatus,
        verified: false,
        storageObjectKey: params.fileAttachment.storageObjectKey,
        sanitizedFilename: params.fileAttachment.sanitizedFilename,
        sha256Checksum: params.fileAttachment.sha256Checksum,
        savedAt: nowIso,
        savedByUid: params.actor.uid,
        savedByName: params.actor.name,
        changeNote: sanitizeLegalOperationalText(params.changeNote, 200) || 'Updated document file scan.',
      },
    ],
    auditHistory: [
      ...params.doc.auditHistory,
      {
        id: `ldaud_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        action: 'FileUploaded',
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        actorRole: params.actor.role,
        timestamp: nowIso,
        remarks: `Uploaded file ${params.fileAttachment.sanitizedFilename}; status set to ${nextStatus} (unverified).`,
      },
    ],
    updatedAt: nowIso,
  };
}

export function verifyOrRejectLegalDocument(params: {
  actor: { uid: string; name: string; role: StaffRole; branchId?: string; branchIds?: string[] };
  doc: LegalDocumentRecord;
  outcome: LegalVerificationOutcome;
  remarks: string;
  referenceDateYmd?: string;
  nowIso?: string;
}): LegalDocumentRecord {
  if (!canRoleVerifyLegalDocuments(params.actor.role)) {
    throw new Error('Unauthorized: only clinic Admin can verify, reject, or request corrections on legal documents.');
  }
  if (!canStaffAccessBranch(params.actor, params.doc.branchId)) {
    throw new Error(`Branch isolation violation for document ${params.doc.documentCode}.`);
  }
  if (!params.doc.uploadedFileAttached) {
    throw new Error('Cannot verify a legal document without an attached file in private storage.');
  }
  const cleanRemarks = sanitizeLegalOperationalText(params.remarks, 400);
  if (!cleanRemarks || cleanRemarks.length < 4) {
    throw new Error('Verification remarks (minimum 4 characters) are required for audit traceability.');
  }
  if (params.doc.status === 'Archived' || params.doc.status === 'Revoked') {
    throw new Error(`Cannot verify a document in terminal status "${params.doc.status}".`);
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const refDate = params.referenceDateYmd || nowIso.slice(0, 10);

  let nextStatus: LegalDocumentStatus = params.doc.status;
  let isVerified = false;

  if (params.outcome === 'Verified') {
    isVerified = true;
    nextStatus = computeEffectiveLegalDocumentStatus(
      { ...params.doc, verified: true, status: 'Active' },
      refDate
    );
  } else {
    isVerified = false;
    nextStatus = 'Draft';
  }

  const verificationEntry = {
    id: `ldver_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    outcome: params.outcome,
    verifiedByUid: params.actor.uid,
    verifiedByName: params.actor.name,
    verifiedByRole: params.actor.role,
    verifiedAt: nowIso,
    remarks: cleanRemarks,
    documentVersionNumber: params.doc.versionNumber,
  };

  return {
    ...params.doc,
    verified: isVerified,
    latestVerificationOutcome: params.outcome,
    verifiedByUid: params.actor.uid,
    verifiedByName: params.actor.name,
    verifiedByRole: params.actor.role,
    verifiedAt: nowIso,
    verificationNotes: cleanRemarks,
    status: nextStatus,
    verificationHistory: [...params.doc.verificationHistory, verificationEntry],
    auditHistory: [
      ...params.doc.auditHistory,
      {
        id: `ldaud_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        action: 'VerificationRecorded',
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        actorRole: params.actor.role,
        timestamp: nowIso,
        remarks: `Admin verification outcome: ${params.outcome} -> status ${nextStatus}. Note: ${cleanRemarks}`,
      },
    ],
    updatedAt: nowIso,
  };
}

export function transitionLegalDocumentLifecycleStatus(params: {
  actor: { uid: string; name: string; role: StaffRole; branchId?: string; branchIds?: string[] };
  doc: LegalDocumentRecord;
  targetStatus: Extract<LegalDocumentStatus, 'Pending Verification' | 'Suspended' | 'Revoked' | 'Archived'>;
  reason: string;
  nowIso?: string;
}): LegalDocumentRecord {
  if (params.targetStatus !== 'Pending Verification' && params.actor.role !== 'Admin') {
    throw new Error('Unauthorized: only Admin can suspend, revoke, or archive legal documents.');
  }
  if (!canStaffViewLegalDocument(params.actor, params.doc)) {
    throw new Error('Unauthorized access to legal document.');
  }
  if (params.targetStatus === 'Pending Verification' && !params.doc.uploadedFileAttached) {
    throw new Error('Attach a validated document file before submitting for Admin verification.');
  }
  if (params.doc.status === 'Revoked' && params.targetStatus !== 'Archived') {
    throw new Error('Revoked documents can only be archived.');
  }
  const cleanReason = sanitizeLegalOperationalText(params.reason, 320);
  if (!cleanReason || cleanReason.length < 4) {
    throw new Error('Reason (minimum 4 characters) is required for status transitions.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nextVerified =
    params.targetStatus === 'Suspended' ||
    params.targetStatus === 'Revoked' ||
    params.targetStatus === 'Pending Verification'
      ? false
      : params.doc.verified;

  return {
    ...params.doc,
    status: params.targetStatus,
    verified: nextVerified,
    auditHistory: [
      ...params.doc.auditHistory,
      {
        id: `ldaud_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        action: 'StatusUpdated',
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        actorRole: params.actor.role,
        timestamp: nowIso,
        remarks: `Status changed ${params.doc.status} -> ${params.targetStatus}: ${cleanReason}`,
      },
    ],
    updatedAt: nowIso,
  };
}

export function appendLegalDocumentAccessAudit(params: {
  doc: LegalDocumentRecord;
  action: LegalDocumentAccessAuditEntry['action'];
  actor: { uid: string; name: string; role: StaffRole };
  remarks: string;
  nowIso?: string;
}): LegalDocumentRecord {
  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...params.doc,
    auditHistory: [
      ...params.doc.auditHistory,
      {
        id: `ldaud_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        action: params.action,
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        actorRole: params.actor.role,
        timestamp: nowIso,
        remarks: sanitizeLegalOperationalText(params.remarks, 320),
      },
    ],
    updatedAt: nowIso,
  };
}

// ==========================================
// Renewal Tasks & Version-Preserving Renewal Issuance
// ==========================================

export function createLegalRenewalTask(params: {
  actor: { uid: string; name: string; role: StaffRole; branchId?: string; branchIds?: string[] };
  doc: LegalDocumentRecord;
  existingRenewals: LegalRenewalTaskRecord[];
  assignedTo: Pick<StaffMember, 'uid' | 'id' | 'name' | 'role'>;
  reminderDaysBefore?: number;
  dueDate?: string;
  renewalExpensePaise?: number;
  linkedExpenseId?: string;
  remarks?: string;
  idempotencyKey?: string;
  nowIso?: string;
}): LegalRenewalTaskRecord {
  if (!canRoleManageRenewalTasks(params.actor.role)) {
    throw new Error('Unauthorized: only Admin can initiate and assign renewal workflows.');
  }
  if (!canStaffAccessBranch(params.actor, params.doc.branchId)) {
    throw new Error('Branch isolation violation for renewal workflow.');
  }
  if (params.doc.status === 'Revoked' || params.doc.status === 'Archived') {
    throw new Error(`Cannot create renewal task for ${params.doc.status} document.`);
  }
  if (params.idempotencyKey) {
    const dup = params.existingRenewals.find((r) => r.idempotencyKey === params.idempotencyKey);
    if (dup) {
      throw new Error(`Duplicate renewal task blocked (already recorded as ${dup.renewalCode}).`);
    }
  }
  const activeExisting = params.existingRenewals.find(
    (r) =>
      r.documentId === params.doc.id &&
      (r.status === 'Pending' || r.status === 'In Progress' || r.status === 'Submitted Externally' || r.status === 'Overdue')
  );
  if (activeExisting) {
    throw new Error(
      `An open renewal task (${activeExisting.renewalCode}) already exists for ${params.doc.documentCode}.`
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const triggerWindowDays = normalizeReminderIntervals(params.doc.reminderIntervalsDays);
  const reminderDays = params.reminderDaysBefore && params.reminderDaysBefore > 0
    ? Math.round(params.reminderDaysBefore)
    : triggerWindowDays[triggerWindowDays.length - 1] || 30;
  const computedDueDate =
    params.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(params.dueDate)
      ? params.dueDate
      : params.doc.expiryDate
      ? subtractDaysFromYmd(params.doc.expiryDate, reminderDays)
      : nowIso.slice(0, 10);

  if (
    params.renewalExpensePaise !== undefined &&
    (!Number.isInteger(params.renewalExpensePaise) || params.renewalExpensePaise < 0)
  ) {
    throw new Error('Renewal expense must be a non-negative integer in paise.');
  }

  const renewalCode = generateLegalRenewalCode(params.existingRenewals, nowIso);
  const id = `lren_${params.doc.branchId.replace(/[^a-zA-Z0-9]/g, '_')}_${renewalCode.replace(/[^a-zA-Z0-9]/g, '_')}`;

  return {
    id,
    renewalCode,
    documentId: params.doc.id,
    documentCode: params.doc.documentCode,
    documentTitle: params.doc.title,
    branchId: params.doc.branchId,
    categoryId: params.doc.categoryId,
    categoryName: params.doc.categoryName,
    ...(params.doc.expiryDate ? { currentExpiryDate: params.doc.expiryDate } : {}),
    reminderDaysBefore: reminderDays,
    triggerWindowDays,
    dueDate: computedDueDate,
    assignedToUid: params.assignedTo.uid || params.assignedTo.id,
    assignedToName: params.assignedTo.name,
    assignedToRole: params.assignedTo.role,
    status: 'Pending',
    ...(params.renewalExpensePaise !== undefined ? { renewalExpensePaise: params.renewalExpensePaise } : {}),
    ...(params.linkedExpenseId ? { linkedExpenseId: params.linkedExpenseId } : {}),
    noAutoGovSubmissionNotice: true,
    history: [
      {
        id: `lrh_${Date.now()}`,
        status: 'Pending',
        updatedByUid: params.actor.uid,
        updatedByName: params.actor.name,
        updatedByRole: params.actor.role,
        timestamp: nowIso,
        remarks:
          sanitizeLegalOperationalText(params.remarks, 260) ||
          `Renewal workflow created for ${params.doc.documentCode} (manual external submission required).`,
      },
    ],
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function updateLegalRenewalTaskProgress(params: {
  actor: { uid: string; name: string; role: StaffRole; branchId?: string; branchIds?: string[] };
  task: LegalRenewalTaskRecord;
  nextStatus: Exclude<LegalRenewalStatus, 'Completed'>;
  submissionDate?: string;
  externalSubmissionRef?: string;
  renewalExpensePaise?: number;
  linkedExpenseId?: string;
  outcomeSummary?: string;
  remarks: string;
  nowIso?: string;
}): LegalRenewalTaskRecord {
  if (!canStaffUpdateRenewalTask(params.actor, params.task)) {
    throw new Error('Unauthorized: only Admin or assigned renewal owner can update this renewal task.');
  }
  if (params.task.status === 'Completed' || params.task.status === 'Cancelled') {
    throw new Error(`Renewal task ${params.task.renewalCode} is already ${params.task.status}.`);
  }
  if (params.nextStatus === 'Cancelled' && params.actor.role !== 'Admin') {
    throw new Error('Only Admin can cancel a renewal task.');
  }
  if (params.nextStatus === 'Submitted Externally') {
    if (!params.submissionDate || !/^\d{4}-\d{2}-\d{2}$/.test(params.submissionDate)) {
      throw new Error('Submission date (YYYY-MM-DD) is required when marking Submitted Externally.');
    }
    if (!sanitizeLegalOperationalText(params.externalSubmissionRef, 80)) {
      throw new Error('External submission / portal reference number is required.');
    }
  }
  if (
    params.renewalExpensePaise !== undefined &&
    (!Number.isInteger(params.renewalExpensePaise) || params.renewalExpensePaise < 0)
  ) {
    throw new Error('Renewal expense must be a non-negative integer in paise.');
  }

  const cleanRemarks = sanitizeLegalOperationalText(params.remarks, 320);
  if (!cleanRemarks || cleanRemarks.length < 3) {
    throw new Error('Progress update remarks are required.');
  }
  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...params.task,
    status: params.nextStatus,
    ...(params.submissionDate ? { submissionDate: params.submissionDate } : {}),
    ...(params.externalSubmissionRef
      ? { externalSubmissionRef: sanitizeLegalOperationalText(params.externalSubmissionRef, 80) }
      : {}),
    ...(params.renewalExpensePaise !== undefined
      ? { renewalExpensePaise: params.renewalExpensePaise }
      : {}),
    ...(params.linkedExpenseId ? { linkedExpenseId: params.linkedExpenseId } : {}),
    ...(params.outcomeSummary
      ? { outcomeSummary: sanitizeLegalOperationalText(params.outcomeSummary, 300) }
      : {}),
    history: [
      ...params.task.history,
      {
        id: `lrh_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        status: params.nextStatus,
        updatedByUid: params.actor.uid,
        updatedByName: params.actor.name,
        updatedByRole: params.actor.role,
        timestamp: nowIso,
        remarks: cleanRemarks,
      },
    ],
    updatedAt: nowIso,
  };
}

/**
 * Issues a brand-new renewed LegalDocumentRecord version while strictly preserving
 * the previous/expired record (status, dates, file hash, verification history remain intact).
 */
export function issueRenewedLegalDocumentVersion(params: {
  actor: { uid: string; name: string; role: StaffRole; branchId?: string; branchIds?: string[] };
  previousDocument: LegalDocumentRecord;
  existingDocuments: LegalDocumentRecord[];
  categories: LegalDocumentCategoryConfig[];
  newReferenceNumber: string;
  newIssueDate: string;
  newExpiryDate?: string;
  hasExpiry: boolean;
  issuingAuthority?: string;
  responsibleStaff: Pick<StaffMember, 'uid' | 'id' | 'name' | 'role'>;
  fileAttachment: {
    storageObjectKey: string;
    sanitizedFilename: string;
    mimeType: string;
    sizeBytes: number;
    sha256Checksum: string;
    storageModeUsed: LegalStorageModeUsed;
  };
  linkedRenewalTask?: LegalRenewalTaskRecord;
  renewalExpensePaise?: number;
  linkedExpenseId?: string;
  notes?: string;
  nowIso?: string;
}): {
  preservedPreviousDocument: LegalDocumentRecord;
  renewedNewDocument: LegalDocumentRecord;
  completedRenewalTask?: LegalRenewalTaskRecord;
} {
  if (!canRoleCreateOrUploadLegalDocuments(params.actor.role)) {
    throw new Error('Unauthorized to issue a renewed legal document version.');
  }
  if (!canStaffAccessBranch(params.actor, params.previousDocument.branchId)) {
    throw new Error('Branch isolation violation while issuing renewed document version.');
  }
  if (params.previousDocument.renewedByDocumentId) {
    throw new Error(
      `Document ${params.previousDocument.documentCode} already has successor version ${params.previousDocument.renewedByDocumentCode}.`
    );
  }
  if (params.previousDocument.status === 'Revoked' || params.previousDocument.status === 'Archived') {
    throw new Error(`Cannot issue renewal from ${params.previousDocument.status} document.`);
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const renewedNewDocument = createLegalDocumentRecord({
    actor: params.actor,
    existingDocuments: params.existingDocuments,
    categories: params.categories,
    branchId: params.previousDocument.branchId,
    department: params.previousDocument.department,
    categoryId: params.previousDocument.categoryId,
    title: params.previousDocument.title,
    issuingAuthority: params.issuingAuthority || params.previousDocument.issuingAuthority,
    referenceNumber: params.newReferenceNumber,
    issueDate: params.newIssueDate,
    hasExpiry: params.hasExpiry,
    expiryDate: params.newExpiryDate,
    reminderIntervalsDays: params.previousDocument.reminderIntervalsDays,
    responsibleStaff: params.responsibleStaff,
    visibilityScope: params.previousDocument.visibilityScope,
    saveAsDraft: false,
    fileAttachment: params.fileAttachment,
    linkedAssetId: params.previousDocument.linkedAssetId,
    linkedAssetCode: params.previousDocument.linkedAssetCode,
    linkedVendorId: params.previousDocument.linkedVendorId,
    linkedVendorCode: params.previousDocument.linkedVendorCode,
    linkedWasteAgreementRef: params.previousDocument.linkedWasteAgreementRef,
    linkedFireSafetyInspectionId: params.previousDocument.linkedFireSafetyInspectionId,
    linkedExpenseId: params.linkedExpenseId || params.linkedRenewalTask?.linkedExpenseId,
    notes: params.notes,
    previousDocument: params.previousDocument,
    nowIso,
  });

  // Preserve status, dates, file metadata, and verification history on previous/expired document untouched!
  const preservedPreviousDocument: LegalDocumentRecord = {
    ...params.previousDocument,
    renewedByDocumentId: renewedNewDocument.id,
    renewedByDocumentCode: renewedNewDocument.documentCode,
    auditHistory: [
      ...params.previousDocument.auditHistory,
      {
        id: `ldaud_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        action: 'RenewedVersionIssued',
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        actorRole: params.actor.role,
        timestamp: nowIso,
        remarks: `Superseded by new version ${renewedNewDocument.documentCode} (v${renewedNewDocument.versionNumber}); historical ${params.previousDocument.status} record preserved intact.`,
      },
    ],
    updatedAt: nowIso,
  };

  let completedRenewalTask: LegalRenewalTaskRecord | undefined;
  if (params.linkedRenewalTask) {
    if (
      params.renewalExpensePaise !== undefined &&
      (!Number.isInteger(params.renewalExpensePaise) || params.renewalExpensePaise < 0)
    ) {
      throw new Error('Renewal expense must be a non-negative integer in paise.');
    }
    completedRenewalTask = {
      ...params.linkedRenewalTask,
      status: 'Completed',
      ...(params.renewalExpensePaise !== undefined
        ? { renewalExpensePaise: params.renewalExpensePaise }
        : {}),
      ...(params.linkedExpenseId ? { linkedExpenseId: params.linkedExpenseId } : {}),
      outcomeSummary: `Renewed document version ${renewedNewDocument.documentCode} uploaded and queued for Admin verification.`,
      renewedDocumentId: renewedNewDocument.id,
      renewedDocumentCode: renewedNewDocument.documentCode,
      history: [
        ...params.linkedRenewalTask.history,
        {
          id: `lrh_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          status: 'Completed',
          updatedByUid: params.actor.uid,
          updatedByName: params.actor.name,
          updatedByRole: params.actor.role,
          timestamp: nowIso,
          remarks: `Linked renewed document ${renewedNewDocument.documentCode} (v${renewedNewDocument.versionNumber}).`,
        },
      ],
      updatedAt: nowIso,
    };
  }

  return {
    preservedPreviousDocument,
    renewedNewDocument,
    completedRenewalTask,
  };
}

// ==========================================
// Regulatory Requirement Checklists
// ==========================================

export function createOrUpdateRegulatoryRequirement(params: {
  actor: { uid: string; name: string; role: StaffRole; branchId?: string; branchIds?: string[] };
  existingRequirements: RegulatoryRequirementChecklistRecord[];
  categories: LegalDocumentCategoryConfig[];
  editingRequirementId?: string;
  branchId: string;
  categoryId: string;
  requiredDocumentType: string;
  applicable: boolean;
  reviewFrequency: LegalRequirementReviewFrequency;
  owner: Pick<StaffMember, 'uid' | 'id' | 'name' | 'role'>;
  internalStatus: LegalRequirementTrackingStatus;
  linkedDocumentIds?: string[];
  externalReviewReference?: string;
  externalReviewNotes?: string;
  nowIso?: string;
}): RegulatoryRequirementChecklistRecord {
  if (!canRoleManageRequirements(params.actor.role)) {
    throw new Error('Unauthorized: only Admin can configure regulatory requirement checklist entries.');
  }
  if (!canStaffAccessBranch(params.actor, params.branchId)) {
    throw new Error(`Branch isolation violation for requirement checklist in ${params.branchId}.`);
  }
  const category = params.categories.find((c) => c.id === params.categoryId);
  if (!category) {
    throw new Error('Selected legal category does not exist.');
  }
  const cleanDocType = sanitizeLegalOperationalText(params.requiredDocumentType, 160);
  if (!cleanDocType || cleanDocType.length < 3) {
    throw new Error('Required document type label must be at least 3 characters.');
  }
  if (
    hasPotentialPatientPii(cleanDocType) ||
    hasPotentialPatientPii(params.externalReviewNotes)
  ) {
    throw new Error('Zero-PII policy: patient identifiers are prohibited in regulatory requirement checklists.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const existing = params.editingRequirementId
    ? params.existingRequirements.find((r) => r.id === params.editingRequirementId)
    : undefined;
  if (params.editingRequirementId && !existing) {
    throw new Error('Requirement checklist entry not found.');
  }

  const normalizedStatus: LegalRequirementTrackingStatus = !params.applicable
    ? 'Not Applicable'
    : params.internalStatus === 'Not Applicable'
    ? 'Not Started'
    : params.internalStatus;

  const cleanExternalRef = sanitizeLegalOperationalText(params.externalReviewReference, 80);
  const cleanExternalNotes = sanitizeLegalOperationalText(params.externalReviewNotes, 360);
  const linkedIds = Array.from(new Set((params.linkedDocumentIds || []).filter(Boolean)));

  if (existing) {
    return {
      ...existing,
      branchId: params.branchId,
      categoryId: category.id,
      categoryName: category.name,
      requiredDocumentType: cleanDocType,
      applicable: params.applicable,
      reviewFrequency: params.reviewFrequency,
      ownerUid: params.owner.uid || params.owner.id,
      ownerName: params.owner.name,
      ownerRole: params.owner.role,
      internalStatus: normalizedStatus,
      linkedDocumentIds: linkedIds,
      ...(cleanExternalRef ? { externalReviewReference: cleanExternalRef } : {}),
      ...(cleanExternalNotes ? { externalReviewNotes: cleanExternalNotes } : {}),
      ...(cleanExternalRef || cleanExternalNotes
        ? {
            lastReviewedAt: nowIso,
            lastReviewedByUid: params.actor.uid,
            lastReviewedByName: params.actor.name,
          }
        : {}),
      nonComplianceClaimDisclaimer: true,
      auditHistory: [
        ...existing.auditHistory,
        {
          id: `lreqa_${Date.now()}`,
          actorUid: params.actor.uid,
          actorName: params.actor.name,
          actorRole: params.actor.role,
          timestamp: nowIso,
          summary: `Updated checklist tracking (${normalizedStatus}, applicable=${params.applicable}).`,
        },
      ],
      updatedAt: nowIso,
    };
  }

  const requirementCode = generateRequirementCode(params.existingRequirements, nowIso);
  return {
    id: `lreq_${params.branchId.replace(/[^a-zA-Z0-9]/g, '_')}_${requirementCode.replace(/[^a-zA-Z0-9]/g, '_')}`,
    requirementCode,
    branchId: params.branchId,
    categoryId: category.id,
    categoryName: category.name,
    requiredDocumentType: cleanDocType,
    applicable: params.applicable,
    reviewFrequency: params.reviewFrequency,
    ownerUid: params.owner.uid || params.owner.id,
    ownerName: params.owner.name,
    ownerRole: params.owner.role,
    internalStatus: normalizedStatus,
    linkedDocumentIds: linkedIds,
    ...(cleanExternalRef ? { externalReviewReference: cleanExternalRef } : {}),
    ...(cleanExternalNotes ? { externalReviewNotes: cleanExternalNotes } : {}),
    ...(cleanExternalRef || cleanExternalNotes
      ? {
          lastReviewedAt: nowIso,
          lastReviewedByUid: params.actor.uid,
          lastReviewedByName: params.actor.name,
        }
      : {}),
    nonComplianceClaimDisclaimer: true,
    auditHistory: [
      {
        id: `lreqa_${Date.now()}`,
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        actorRole: params.actor.role,
        timestamp: nowIso,
        summary: `Requirement checklist created (${normalizedStatus}). Operational tracking only.`,
      },
    ],
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

// ==========================================
// Expiry & Overdue Notification Alert Scanning
// ==========================================

export interface LegalAlertCandidate {
  kind:
    | 'expiring_soon'
    | 'expired'
    | 'renewal_overdue'
    | 'verification_pending'
    | 'rejected_or_correction';
  recordId: string;
  referenceCode: string;
  title: string;
  branchId: string;
  categoryName: string;
  responsibleStaffUid?: string;
  intervalDaysMatched?: number;
  dedupKey: string;
}

export function scanLegalDocumentAlertCandidates(params: {
  documents: LegalDocumentRecord[];
  renewals: LegalRenewalTaskRecord[];
  referenceDateYmd?: string;
}): LegalAlertCandidate[] {
  const refDate = params.referenceDateYmd || new Date().toISOString().slice(0, 10);
  const candidates: LegalAlertCandidate[] = [];

  for (const doc of params.documents) {
    if (doc.status === 'Archived' || doc.status === 'Revoked') continue;
    const effStatus = computeEffectiveLegalDocumentStatus(doc, refDate);

    if (effStatus === 'Pending Verification' && doc.uploadedFileAttached) {
      candidates.push({
        kind: 'verification_pending',
        recordId: doc.id,
        referenceCode: doc.documentCode,
        title: doc.title,
        branchId: doc.branchId,
        categoryName: doc.categoryName,
        responsibleStaffUid: doc.responsibleStaffUid,
        dedupKey: `legal_doc_verification_pending__${doc.id}__v${doc.versionNumber}`,
      });
    }

    if (
      (doc.latestVerificationOutcome === 'Rejected' ||
        doc.latestVerificationOutcome === 'Needs Correction') &&
      !doc.verified
    ) {
      candidates.push({
        kind: 'rejected_or_correction',
        recordId: doc.id,
        referenceCode: doc.documentCode,
        title: doc.title,
        branchId: doc.branchId,
        categoryName: doc.categoryName,
        responsibleStaffUid: doc.responsibleStaffUid,
        dedupKey: `legal_doc_${doc.latestVerificationOutcome === 'Rejected' ? 'rejected' : 'needs_correction'}__${doc.id}__v${doc.versionNumber}`,
      });
    }

    if (doc.hasExpiry && doc.expiryDate && doc.verified) {
      const daysLeft = calculateDaysUntilDate(doc.expiryDate, refDate);
      if (daysLeft !== null && daysLeft < 0) {
        candidates.push({
          kind: 'expired',
          recordId: doc.id,
          referenceCode: doc.documentCode,
          title: doc.title,
          branchId: doc.branchId,
          categoryName: doc.categoryName,
          responsibleStaffUid: doc.responsibleStaffUid,
          dedupKey: `legal_doc_expired__${doc.id}__${doc.expiryDate}`,
        });
      } else if (daysLeft !== null && daysLeft >= 0) {
        const intervals = normalizeReminderIntervals(doc.reminderIntervalsDays);
        const matched = intervals
          .slice()
          .sort((a, b) => a - b)
          .find((threshold) => daysLeft <= threshold);
        if (matched !== undefined) {
          candidates.push({
            kind: 'expiring_soon',
            recordId: doc.id,
            referenceCode: doc.documentCode,
            title: doc.title,
            branchId: doc.branchId,
            categoryName: doc.categoryName,
            responsibleStaffUid: doc.responsibleStaffUid,
            intervalDaysMatched: matched,
            dedupKey: `legal_doc_expiring_soon__${doc.id}__${matched}d`,
          });
        }
      }
    }
  }

  for (const task of params.renewals) {
    if (isLegalRenewalOverdue(task, refDate)) {
      candidates.push({
        kind: 'renewal_overdue',
        recordId: task.id,
        referenceCode: task.renewalCode,
        title: task.documentTitle,
        branchId: task.branchId,
        categoryName: task.categoryName,
        responsibleStaffUid: task.assignedToUid,
        dedupKey: `legal_renewal_overdue__${task.id}__${task.dueDate}`,
      });
    }
  }

  return candidates;
}

// ==========================================
// Dashboard & Analytics Aggregation
// ==========================================

export function buildLegalDocumentDashboardMetrics(params: {
  branchScope: string;
  branches: ClinicBranch[];
  documents: LegalDocumentRecord[];
  renewals: LegalRenewalTaskRecord[];
  requirements: RegulatoryRequirementChecklistRecord[];
  viewerRole?: StaffRole;
  referenceDateYmd?: string;
}): LegalDocumentDashboardMetrics {
  const refDate = params.referenceDateYmd || new Date().toISOString().slice(0, 10);
  const scopeFilter = (bId: string) =>
    params.branchScope === 'all' ? true : bId === params.branchScope;

  const docs = params.documents.filter((d) => scopeFilter(d.branchId));
  const rens = params.renewals.filter((r) => scopeFilter(r.branchId));
  const reqs = params.requirements.filter((q) => scopeFilter(q.branchId));

  let activeVerifiedCount = 0;
  let pendingVerificationCount = 0;
  let uploadedUnverifiedCount = 0;
  let expiringSoonCount = 0;
  let expiredCount = 0;
  let rejectedOrNeedsCorrectionCount = 0;
  let suspendedOrRevokedCount = 0;

  const catMap = new Map<
    string,
    {
      categoryId: string;
      categoryName: string;
      total: number;
      activeVerified: number;
      expiringSoon: number;
      expired: number;
      pendingVerification: number;
    }
  >();

  for (const d of docs) {
    const eff = computeEffectiveLegalDocumentStatus(d, refDate);
    if (eff === 'Active' && d.verified) activeVerifiedCount += 1;
    if (eff === 'Pending Verification') pendingVerificationCount += 1;
    if (d.uploadedFileAttached && !d.verified) uploadedUnverifiedCount += 1;
    if (eff === 'Expiring Soon') expiringSoonCount += 1;
    if (eff === 'Expired') expiredCount += 1;
    if (
      !d.verified &&
      (d.latestVerificationOutcome === 'Rejected' ||
        d.latestVerificationOutcome === 'Needs Correction')
    ) {
      rejectedOrNeedsCorrectionCount += 1;
    }
    if (eff === 'Suspended' || eff === 'Revoked') suspendedOrRevokedCount += 1;

    const bucket = catMap.get(d.categoryId) || {
      categoryId: d.categoryId,
      categoryName: d.categoryName,
      total: 0,
      activeVerified: 0,
      expiringSoon: 0,
      expired: 0,
      pendingVerification: 0,
    };
    bucket.total += 1;
    if (eff === 'Active' && d.verified) bucket.activeVerified += 1;
    if (eff === 'Expiring Soon') bucket.expiringSoon += 1;
    if (eff === 'Expired') bucket.expired += 1;
    if (eff === 'Pending Verification') bucket.pendingVerification += 1;
    catMap.set(d.categoryId, bucket);
  }

  let overdueRenewalsCount = 0;
  let openRenewalsCount = 0;
  let completedRenewalsCount = 0;
  let totalRenewalExpensePaise = 0;

  const monthMap = new Map<
    string,
    { month: string; completedCount: number; overdueCount: number; expensePaise: number }
  >();

  for (const r of rens) {
    const overdue = isLegalRenewalOverdue(r, refDate);
    if (overdue) overdueRenewalsCount += 1;
    if (r.status === 'Completed') completedRenewalsCount += 1;
    else if (r.status !== 'Cancelled') openRenewalsCount += 1;

    const expPaise = canRoleViewLegalExpenses(params.viewerRole)
      ? r.renewalExpensePaise || 0
      : 0;
    totalRenewalExpensePaise += expPaise;

    const monthKey = (r.dueDate || r.updatedAt || refDate).slice(0, 7);
    const mBucket = monthMap.get(monthKey) || {
      month: monthKey,
      completedCount: 0,
      overdueCount: 0,
      expensePaise: 0,
    };
    if (r.status === 'Completed') mBucket.completedCount += 1;
    if (overdue) mBucket.overdueCount += 1;
    mBucket.expensePaise += expPaise;
    monthMap.set(monthKey, mBucket);
  }

  const applicableReqs = reqs.filter((q) => q.applicable);
  const requirementsLinkedActiveCount = applicableReqs.filter(
    (q) => q.internalStatus === 'Linked Document Active'
  ).length;
  const requirementsPendingCount = applicableReqs.filter(
    (q) => q.internalStatus !== 'Linked Document Active'
  ).length;

  const targetBranches =
    params.branchScope === 'all'
      ? params.branches
      : params.branches.filter((b) => b.id === params.branchScope);

  const branchSummary = targetBranches.map((b) => {
    const bDocs = docs.filter((d) => d.branchId === b.id);
    const bRens = rens.filter((r) => r.branchId === b.id);
    const bReqs = reqs.filter((q) => q.branchId === b.id && q.applicable);
    const bLinkedActive = bReqs.filter((q) => q.internalStatus === 'Linked Document Active').length;
    return {
      branchId: b.id,
      branchName: b.name,
      activeVerified: bDocs.filter(
        (d) => computeEffectiveLegalDocumentStatus(d, refDate) === 'Active' && d.verified
      ).length,
      expiringSoon: bDocs.filter(
        (d) => computeEffectiveLegalDocumentStatus(d, refDate) === 'Expiring Soon'
      ).length,
      expired: bDocs.filter(
        (d) => computeEffectiveLegalDocumentStatus(d, refDate) === 'Expired'
      ).length,
      pendingVerification: bDocs.filter(
        (d) => computeEffectiveLegalDocumentStatus(d, refDate) === 'Pending Verification'
      ).length,
      overdueRenewals: bRens.filter((r) => isLegalRenewalOverdue(r, refDate)).length,
      requirementsProgressPct:
        bReqs.length === 0 ? 0 : Math.round((bLinkedActive / bReqs.length) * 100),
    };
  });

  return {
    branchScope: params.branchScope,
    totalDocumentsCount: docs.length,
    activeVerifiedCount,
    pendingVerificationCount,
    uploadedUnverifiedCount,
    expiringSoonCount,
    expiredCount,
    rejectedOrNeedsCorrectionCount,
    suspendedOrRevokedCount,
    overdueRenewalsCount,
    openRenewalsCount,
    completedRenewalsCount,
    totalRequirementsCount: reqs.length,
    applicableRequirementsCount: applicableReqs.length,
    requirementsLinkedActiveCount,
    requirementsPendingCount,
    totalRenewalExpensePaise,
    categoryBreakdown: Array.from(catMap.values()).sort((a, b) => b.total - a.total),
    branchSummary,
    renewalTrends: Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
  };
}
