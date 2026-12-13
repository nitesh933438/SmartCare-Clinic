import {
  DocumentAccessClassification,
  DocumentAuditAction,
  DocumentCategory,
  DocumentStorageRuntimeStatus,
  Patient,
  PatientDocumentAuditEvent,
  PatientDocumentRecord,
  StaffRole,
} from '../types/clinic';
import { validateR2PresignEndpointUrl } from './envConfig';

export const INSURANCE_DOCUMENT_CATEGORIES: DocumentCategory[] = [
  'Insurance Policy Document',
  'Insurance Member Card',
  'Pre-Authorization Document',
  'Insurance Claim Form',
  'Supporting Invoice / Clinical Report',
  'Insurer Query Document',
  'Insurance Settlement Confirmation',
];

export const INSURANCE_PATIENT_UPLOADABLE_CATEGORIES: DocumentCategory[] = [
  'Insurance Policy Document',
  'Insurance Member Card',
  'Insurer Query Document',
];

export const DOCUMENT_CATEGORIES: DocumentCategory[] = [
  'Laboratory Report',
  'Diagnostic Report',
  'Referral Document',
  'Previous Prescription',
  'Medical History Document',
  'Consent Form',
  'Medical Certificate',
  'Other Authorized Clinical Document',
  ...INSURANCE_DOCUMENT_CATEGORIES,
];

export const RECEPTIONIST_ALLOWED_DOC_CATEGORIES: DocumentCategory[] = [
  'Consent Form',
  'Referral Document',
  'Previous Prescription',
  'Other Authorized Clinical Document',
  'Insurance Policy Document',
  'Insurance Member Card',
  'Pre-Authorization Document',
  'Insurance Claim Form',
  'Insurer Query Document',
];

export const ACCOUNTANT_ALLOWED_DOC_CATEGORIES: DocumentCategory[] = [
  'Insurance Policy Document',
  'Pre-Authorization Document',
  'Insurance Claim Form',
  'Supporting Invoice / Clinical Report',
  'Insurer Query Document',
  'Insurance Settlement Confirmation',
];

export const CLINICAL_RESTRICTED_DOC_CATEGORIES: DocumentCategory[] = [
  'Laboratory Report',
  'Diagnostic Report',
  'Medical History Document',
];

export const DOCUMENT_ACCESS_CLASSIFICATIONS: DocumentAccessClassification[] = [
  'Clinical Staff Only',
  'Doctor & Admin Only',
  'Reception Administrative',
  'Patient Portal Approved',
];

export const MAX_DOCUMENT_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_DOCUMENT_EXTENSIONS = ['pdf', 'png', 'jpg', 'jpeg', 'webp'] as const;

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export const EXTENSION_TO_ALLOWED_MIMES: Record<string, string[]> = {
  pdf: ['application/pdf'],
  png: ['image/png'],
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  webp: ['image/webp'],
};

export const BLOCKED_EXECUTABLE_EXTENSIONS = new Set([
  'exe',
  'bat',
  'cmd',
  'com',
  'msi',
  'dll',
  'so',
  'dylib',
  'sh',
  'bash',
  'zsh',
  'ps1',
  'vbs',
  'vbe',
  'js',
  'mjs',
  'cjs',
  'ts',
  'tsx',
  'jsx',
  'py',
  'rb',
  'php',
  'pl',
  'jar',
  'war',
  'app',
  'scr',
  'pif',
  'hta',
  'html',
  'htm',
  'svg',
  'xhtml',
  'apk',
  'dmg',
  'iso',
]);

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function extractFileExtension(filename: string): string {
  const clean = filename.trim().split(/[\\/]/).pop() || '';
  const idx = clean.lastIndexOf('.');
  if (idx <= 0 || idx === clean.length - 1) return '';
  return clean.slice(idx + 1).toLowerCase();
}

export function sanitizeDocumentFilename(rawName: string): string {
  const leaf = rawName.trim().split(/[\\/]/).pop() || '';
  const noNulls = leaf.replace(/\0/g, '').replace(/\.\.+/g, '.');
  const ext = extractFileExtension(noNulls);
  const stemRaw = ext ? noNulls.slice(0, -(ext.length + 1)) : noNulls;
  const safeStem = stemRaw
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 72);
  const finalStem = safeStem || 'clinical_document';
  return ext ? `${finalStem}.${ext}` : finalStem;
}

export function buildSafeStorageObjectKey(params: {
  clinicId?: string;
  patientId: string;
  documentId: string;
  sanitizedFilename: string;
}): string {
  const safeClinic = (params.clinicId || 'smartcare-clinic-eabc0').replace(/[^a-zA-Z0-9_-]/g, '');
  const safePatient = params.patientId.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeDocId = params.documentId.replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanLeaf = sanitizeDocumentFilename(params.sanitizedFilename);
  if (!safePatient || !safeDocId) {
    throw new Error('Cannot construct private storage key without valid patient and document IDs.');
  }
  const key = `clinics/${safeClinic}/patients/${safePatient}/documents/${safeDocId}_${cleanLeaf}`;
  if (key.includes('..') || key.startsWith('/')) {
    throw new Error('Unsafe storage object key rejected.');
  }
  return key;
}

export function normalizeAccessClassificationForUpload(params: {
  role: StaffRole | 'Patient';
  requestedClassification: DocumentAccessClassification;
  requestPatientApproved: boolean;
  category?: DocumentCategory;
}): {
  accessClassification: DocumentAccessClassification;
  patientApproved: boolean;
} {
  if (params.role === 'Patient') {
    return {
      accessClassification: 'Patient Portal Approved',
      patientApproved: true,
    };
  }
  if (params.role === 'Doctor') {
    const approved = Boolean(params.requestPatientApproved);
    return {
      accessClassification: approved
        ? 'Patient Portal Approved'
        : params.requestedClassification === 'Patient Portal Approved'
        ? 'Clinical Staff Only'
        : params.requestedClassification,
      patientApproved: approved,
    };
  }
  if (params.role === 'Receptionist') {
    const allowPatientPortalInsurance =
      params.category &&
      INSURANCE_PATIENT_UPLOADABLE_CATEGORIES.includes(params.category) &&
      params.requestPatientApproved;
    return {
      accessClassification: allowPatientPortalInsurance
        ? 'Patient Portal Approved'
        : 'Reception Administrative',
      patientApproved: Boolean(allowPatientPortalInsurance),
    };
  }
  if (params.role === 'Accountant') {
    return {
      accessClassification: 'Reception Administrative',
      patientApproved: false,
    };
  }
  // Admin can upload internal/clinical/insurance metadata but cannot self-release medical records for patient portal
  const allowAdminInsuranceShare =
    params.category &&
    INSURANCE_DOCUMENT_CATEGORIES.includes(params.category) &&
    params.requestPatientApproved;
  return {
    accessClassification: allowAdminInsuranceShare
      ? 'Patient Portal Approved'
      : params.requestedClassification === 'Patient Portal Approved'
      ? 'Clinical Staff Only'
      : params.requestedClassification,
    patientApproved: Boolean(allowAdminInsuranceShare),
  };
}

export function validateDocumentUploadCandidate(params: {
  filename: string;
  mimeType: string;
  sizeBytes: number;
  category: DocumentCategory;
  accessClassification: DocumentAccessClassification;
  actorRole?: (StaffRole | 'Patient') | null;
  patient?: Patient | null;
}): { valid: boolean; error?: string; sanitizedFilename: string; extension: string } {
  const { filename, mimeType, sizeBytes, category, accessClassification, actorRole, patient } = params;

  if (!actorRole || !canRoleUploadAnyDocument(actorRole)) {
    return {
      valid: false,
      error: `Access denied: role "${actorRole || 'Unknown'}" is not authorized to upload patient documents.`,
      sanitizedFilename: '',
      extension: '',
    };
  }

  if (!patient || !patient.id) {
    return {
      valid: false,
      error: 'A registered clinic patient must be selected before uploading a document.',
      sanitizedFilename: '',
      extension: '',
    };
  }

  if (patient.status === 'Archived') {
    return {
      valid: false,
      error: 'Cannot upload new documents to an archived patient profile. Reactivate the patient first.',
      sanitizedFilename: '',
      extension: '',
    };
  }

  if (!DOCUMENT_CATEGORIES.includes(category)) {
    return {
      valid: false,
      error: `Unsupported document category: "${category}".`,
      sanitizedFilename: '',
      extension: '',
    };
  }

  if (actorRole === 'Patient') {
    if (!INSURANCE_PATIENT_UPLOADABLE_CATEGORIES.includes(category)) {
      return {
        valid: false,
        error: `Access denied: Patients may only upload permitted insurance categories (${INSURANCE_PATIENT_UPLOADABLE_CATEGORIES.join(', ')}).`,
        sanitizedFilename: '',
        extension: '',
      };
    }
  }

  if (actorRole === 'Accountant') {
    if (!ACCOUNTANT_ALLOWED_DOC_CATEGORIES.includes(category)) {
      return {
        valid: false,
        error: `Access denied: Accountants may only upload permitted insurance & settlement categories.`,
        sanitizedFilename: '',
        extension: '',
      };
    }
  }

  if (actorRole === 'Receptionist') {
    if (!RECEPTIONIST_ALLOWED_DOC_CATEGORIES.includes(category)) {
      return {
        valid: false,
        error: `Access denied: Receptionists cannot upload "${category}". Only front-desk categories (${RECEPTIONIST_ALLOWED_DOC_CATEGORIES.join(', ')}) are permitted.`,
        sanitizedFilename: '',
        extension: '',
      };
    }
    const isInsuranceCategory = INSURANCE_DOCUMENT_CATEGORIES.includes(category);
    if (
      accessClassification !== 'Reception Administrative' &&
      !(isInsuranceCategory && accessClassification === 'Patient Portal Approved')
    ) {
      return {
        valid: false,
        error: 'Receptionist uploads must use the "Reception Administrative" access classification.',
        sanitizedFilename: '',
        extension: '',
      };
    }
  }

  const trimmedName = (filename || '').trim();
  if (!trimmedName || trimmedName.includes('\0') || trimmedName.includes('..')) {
    return {
      valid: false,
      error: 'Invalid or unsafe filename provided.',
      sanitizedFilename: '',
      extension: '',
    };
  }

  const leaf = trimmedName.split(/[\\/]/).pop() || '';
  const segments = leaf.split('.');
  if (segments.length < 2) {
    return {
      valid: false,
      error: 'File must include a valid clinical extension (.pdf, .png, .jpg, .jpeg, .webp).',
      sanitizedFilename: '',
      extension: '',
    };
  }

  for (let i = 1; i < segments.length; i += 1) {
    const seg = segments[i].toLowerCase();
    if (BLOCKED_EXECUTABLE_EXTENSIONS.has(seg)) {
      return {
        valid: false,
        error: `Security block: executable or active script file type (.${seg}) is strictly prohibited.`,
        sanitizedFilename: '',
        extension: seg,
      };
    }
  }

  const ext = extractFileExtension(leaf);
  if (!ALLOWED_DOCUMENT_EXTENSIONS.includes(ext as (typeof ALLOWED_DOCUMENT_EXTENSIONS)[number])) {
    return {
      valid: false,
      error: `Unsupported file format (.${ext || 'unknown'}). Allowed formats: PDF, PNG, JPG, JPEG, WEBP.`,
      sanitizedFilename: '',
      extension: ext,
    };
  }

  const normalizedMime = (mimeType || '').trim().toLowerCase();
  if (!ALLOWED_DOCUMENT_MIME_TYPES.includes(normalizedMime as (typeof ALLOWED_DOCUMENT_MIME_TYPES)[number])) {
    return {
      valid: false,
      error: `Unsupported MIME type "${mimeType || 'empty'}". Allowed MIME types: application/pdf, image/png, image/jpeg, image/webp.`,
      sanitizedFilename: '',
      extension: ext,
    };
  }

  const allowedMimesForExt = EXTENSION_TO_ALLOWED_MIMES[ext] || [];
  if (!allowedMimesForExt.includes(normalizedMime)) {
    return {
      valid: false,
      error: `MIME type "${normalizedMime}" does not match file extension ".${ext}". Upload rejected for safety.`,
      sanitizedFilename: '',
      extension: ext,
    };
  }

  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return {
      valid: false,
      error: 'Cannot upload an empty file (0 bytes).',
      sanitizedFilename: '',
      extension: ext,
    };
  }

  if (sizeBytes > MAX_DOCUMENT_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: `File size (${formatBytesCompact(sizeBytes)}) exceeds maximum allowed limit of ${formatBytesCompact(MAX_DOCUMENT_FILE_SIZE_BYTES)}.`,
      sanitizedFilename: '',
      extension: ext,
    };
  }

  return {
    valid: true,
    sanitizedFilename: sanitizeDocumentFilename(leaf),
    extension: ext,
  };
}

export async function computeBinarySha256Hex(
  data: Uint8Array | ArrayBuffer
): Promise<string> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const bufferSlice = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;

  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bufferSlice);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  throw new Error(
    'Web Crypto SHA-256 subtle digest is required to compute medical file integrity checksums.'
  );
}

export async function verifyDownloadedBytesIntegrity(
  bytes: Uint8Array | ArrayBuffer,
  expectedSha256: string
): Promise<{ valid: boolean; actualSha256: string }> {
  const actualSha256 = await computeBinarySha256Hex(bytes);
  return {
    valid:
      Boolean(expectedSha256) &&
      actualSha256.toLowerCase() === expectedSha256.trim().toLowerCase(),
    actualSha256,
  };
}

export function findDuplicatePatientDocument(params: {
  existingDocuments: PatientDocumentRecord[];
  patientId: string;
  sha256Checksum: string;
  category: DocumentCategory;
  idempotencyKey?: string;
}): {
  type: 'none' | 'idempotent_retry' | 'duplicate_content';
  existing?: PatientDocumentRecord;
} {
  if (params.idempotencyKey) {
    const byIdem = params.existingDocuments.find(
      (d) => d.idempotencyKey && d.idempotencyKey === params.idempotencyKey
    );
    if (byIdem) {
      return { type: 'idempotent_retry', existing: byIdem };
    }
  }

  const byContent = params.existingDocuments.find(
    (d) =>
      d.patientId === params.patientId &&
      d.status === 'Active' &&
      d.category === params.category &&
      d.sha256Checksum.toLowerCase() === params.sha256Checksum.toLowerCase()
  );
  if (byContent) {
    return { type: 'duplicate_content', existing: byContent };
  }

  return { type: 'none' };
}

// --- Role-Based Access Control (Strict Least Privilege) ---

export function canRoleOpenPatientDocuments(role?: StaffRole | null): boolean {
  return role === 'Doctor' || role === 'Admin' || role === 'Receptionist';
}

export function canRoleUploadAnyDocument(role?: (StaffRole | 'Patient') | null): boolean {
  return (
    role === 'Doctor' ||
    role === 'Admin' ||
    role === 'Receptionist' ||
    role === 'Accountant' ||
    role === 'Patient'
  );
}

export function canRoleApproveDocumentForPatient(role?: StaffRole | null): boolean {
  // Only an active Doctor can approve clinical/medical documents for patient portal visibility
  return role === 'Doctor';
}

export function canRoleArchiveOrRestoreDocument(
  role: StaffRole | undefined | null,
  doc: PatientDocumentRecord
): boolean {
  if (!role) return false;
  if (doc.status === 'Deleted') return false;
  if (role === 'Doctor' || role === 'Admin') return true;
  return false;
}

export function canRoleSoftDeleteDocument(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRoleAccessDocument(
  role: StaffRole | undefined | null,
  doc: PatientDocumentRecord
): boolean {
  if (!role) return false;
  if (role === 'Pharmacist') {
    return false;
  }
  if (role === 'Accountant') {
    return (
      doc.status === 'Active' &&
      INSURANCE_DOCUMENT_CATEGORIES.includes(doc.category) &&
      ACCOUNTANT_ALLOWED_DOC_CATEGORIES.includes(doc.category)
    );
  }
  if (role === 'Admin') {
    return true;
  }
  if (role === 'Doctor') {
    return doc.status !== 'Deleted';
  }
  if (role === 'Receptionist') {
    return (
      doc.status === 'Active' &&
      (doc.accessClassification === 'Reception Administrative' ||
        (INSURANCE_DOCUMENT_CATEGORIES.includes(doc.category) &&
          doc.accessClassification === 'Patient Portal Approved')) &&
      RECEPTIONIST_ALLOWED_DOC_CATEGORIES.includes(doc.category)
    );
  }
  return doc.status !== 'Deleted';
}

export function canStaffAccessDocumentBranch(
  staff: { role?: StaffRole; branchId?: string; branchIds?: string[] } | undefined | null,
  doc: PatientDocumentRecord
): boolean {
  if (!staff) return false;
  if (staff.role === 'Admin') return true;
  if (!doc.branchId) return true; // Unscoped documents default to accessible
  const currentBranch = staff.branchId;
  const currentBranches = staff.branchIds;
  if (currentBranch && currentBranch === doc.branchId) return true;
  if (Array.isArray(currentBranches) && currentBranches.includes(doc.branchId)) return true;
  return false;
}

export function canStaffAccessPatientDocument(
  staff: { role?: StaffRole; branchId?: string; branchIds?: string[] } | undefined | null,
  doc: PatientDocumentRecord
): boolean {
  if (!staff?.role) return false;
  if (!canRoleAccessDocument(staff.role, doc)) return false;
  return canStaffAccessDocumentBranch(staff, doc);
}

export function canRoleDownloadDocument(
  role: StaffRole | undefined | null,
  doc: PatientDocumentRecord
): boolean {
  if (!canRoleAccessDocument(role, doc)) return false;
  if (doc.status === 'Deleted') return false;
  return true;
}

export function canStaffDownloadPatientDocument(
  staff: { role?: StaffRole; branchId?: string; branchIds?: string[] } | undefined | null,
  doc: PatientDocumentRecord
): boolean {
  if (!canStaffAccessPatientDocument(staff, doc)) return false;
  return canRoleDownloadDocument(staff?.role, doc);
}

export function canPatientViewDocument(params: {
  patientDocId?: string | null;
  patientCode?: string | null;
  doc: PatientDocumentRecord;
}): boolean {
  const { patientDocId, patientCode, doc } = params;
  if (!patientDocId) return false;
  if (doc.status !== 'Active') return false;
  if (!doc.patientApproved) return false;
  if (doc.accessClassification !== 'Patient Portal Approved') return false;
  return (
    doc.patientId === patientDocId ||
    Boolean(patientCode && doc.patientCode && doc.patientCode === patientCode)
  );
}

export function filterDocumentsForStaffRole(
  docs: PatientDocumentRecord[],
  role?: StaffRole | null,
  staffProfile?: { role?: StaffRole; branchId?: string; branchIds?: string[] } | null
): PatientDocumentRecord[] {
  return docs
    .filter((doc) =>
      staffProfile
        ? canStaffAccessPatientDocument(staffProfile, doc)
        : canRoleAccessDocument(role, doc)
    )
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

export function filterDocumentsForPatientPortal(params: {
  docs: PatientDocumentRecord[];
  patientDocId?: string | null;
  patientCode?: string | null;
}): PatientDocumentRecord[] {
  return params.docs
    .filter((doc) =>
      canPatientViewDocument({
        patientDocId: params.patientDocId,
        patientCode: params.patientCode,
        doc,
      })
    )
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

export function buildDocumentAuditEvent(params: {
  id: string;
  documentId: string;
  patientId: string;
  patientCode?: string;
  patientName?: string;
  action: DocumentAuditAction;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole | 'Patient';
  timestamp: string;
  outcome: 'Success' | 'Failure' | 'Denied';
  storageObjectKey?: string;
  sha256Verified?: boolean;
  details: string;
}): PatientDocumentAuditEvent {
  return {
    id: params.id,
    documentId: params.documentId,
    patientId: params.patientId,
    ...(params.patientCode ? { patientCode: params.patientCode } : {}),
    ...(params.patientName ? { patientName: params.patientName } : {}),
    action: params.action,
    actorUid: params.actorUid,
    actorName: params.actorName,
    actorRole: params.actorRole,
    timestamp: params.timestamp,
    outcome: params.outcome,
    ...(params.storageObjectKey ? { storageObjectKey: params.storageObjectKey } : {}),
    ...(params.sha256Verified !== undefined ? { sha256Verified: params.sha256Verified } : {}),
    details: params.details.slice(0, 400),
  };
}

// --- Private Storage Adapter Architecture ---

export interface PrivateStorageUploadInput {
  storageObjectKey: string;
  bytes: Uint8Array;
  mimeType: string;
  sha256Checksum: string;
  patientId: string;
  documentId: string;
}

export interface PrivateStorageUploadResult {
  storageObjectKey: string;
  etag?: string;
  bytesUploaded: number;
}

export interface PrivateStorageDownloadInput {
  storageObjectKey: string;
  documentId: string;
  patientId: string;
}

export interface PrivateDocumentStorageAdapter {
  readonly providerId: 'cloudflare_r2_presigned' | 'demo_memory_only';
  uploadObject: (input: PrivateStorageUploadInput) => Promise<PrivateStorageUploadResult>;
  downloadObject: (input: PrivateStorageDownloadInput) => Promise<Uint8Array>;
  deleteObject?: (input: PrivateStorageDownloadInput) => Promise<void>;
}

export function getConfiguredR2PresignEndpoint(): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const validation = validateR2PresignEndpointUrl(env?.VITE_R2_PRESIGN_ENDPOINT);
    return validation.valid ? validation.normalizedUrl : '';
  } catch {
    return '';
  }
}

export function assertSafePrivateSignedUrl(
  rawUrl: string | undefined,
  isPublicFlag: boolean | undefined,
  kind: 'upload' | 'download'
): string {
  if (!rawUrl || isPublicFlag) {
    throw new Error(`Storage signer returned invalid or non-private ${kind} URL.`);
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Storage signer returned malformed ${kind} URL.`);
  }
  if (parsed.username || parsed.password) {
    throw new Error(`Storage signer ${kind} URL must not embed credentials.`);
  }
  const isLocalHost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocalHost)) {
    throw new Error(`Storage signer ${kind} URL rejected: HTTPS is required.`);
  }
  if (/\.r2\.dev$/i.test(parsed.hostname) || /\/public\//i.test(parsed.pathname)) {
    throw new Error(`Storage signer returned non-private public ${kind} URL.`);
  }
  return rawUrl;
}

export function getDocumentStorageRuntimeStatus(
  isDemoSession: boolean,
  endpointOverride?: string
): DocumentStorageRuntimeStatus {
  if (isDemoSession) {
    return {
      mode: 'demo_memory',
      configured: true,
      providerLabel: 'Demo In-Memory Private Blob Store (Session Only)',
      endpointConfigured: false,
      integrityMechanism: 'Web Crypto SHA-256 checksum verification',
      encryptionAtRestClaim:
        'Not encrypted by browser code; SHA-256 integrity verification only (session-local demo store)',
      notes:
        'Demo Mode simulates private binary upload/download and SHA-256 verification locally without uploading files to external servers.',
    };
  }

  const endpoint = (endpointOverride ?? getConfiguredR2PresignEndpoint()).trim();
  if (endpoint) {
    const endpointCheck = validateR2PresignEndpointUrl(endpoint);
    if (!endpointCheck.valid) {
      return {
        mode: 'live_unconfigured',
        configured: false,
        providerLabel: 'Cloudflare R2 Presigned Worker (Invalid Endpoint Rejected)',
        endpointConfigured: false,
        integrityMechanism: 'Web Crypto SHA-256 checksum verification',
        encryptionAtRestClaim:
          'Invalid R2 signer endpoint rejected fail-closed; no live binary persistence active',
        notes: endpointCheck.error || 'Invalid VITE_R2_PRESIGN_ENDPOINT configuration.',
      };
    }
    return {
      mode: 'live_r2_presigned',
      configured: true,
      providerLabel: 'Cloudflare R2 Private Bucket (Worker Presigned Short-Lived URLs)',
      endpointConfigured: true,
      integrityMechanism: 'Web Crypto SHA-256 checksum verification',
      encryptionAtRestClaim:
        'Cloudflare R2 bucket transport via HTTPS TLS + server-side bucket encryption when provisioned; no browser-side AES key custody claimed',
      notes:
        'Binary attachments remain outside Firestore; access is mediated via short-lived worker-signed URLs.',
    };
  }

  return {
    mode: 'live_unconfigured',
    configured: false,
    providerLabel: 'Cloudflare R2 Presigned Worker (Not Configured)',
    endpointConfigured: false,
    integrityMechanism: 'Web Crypto SHA-256 checksum verification',
    encryptionAtRestClaim:
      'Live R2 object storage is NOT configured in this Spark-tier deployment; no live binary persistence or encryption claimed',
    notes:
      'Configure VITE_R2_PRESIGN_ENDPOINT pointing to a private Cloudflare Worker signer with R2 bucket bindings before live clinical attachment uploads.',
  };
}

export class CloudflareR2DocumentStorageAdapter implements PrivateDocumentStorageAdapter {
  readonly providerId = 'cloudflare_r2_presigned' as const;
  private readonly endpointUrl: string;
  private readonly getBearerToken: () => Promise<string | null>;
  private readonly fetchImpl: typeof fetch;

  constructor(params: {
    endpointUrl: string;
    getBearerToken: () => Promise<string | null>;
    fetchImpl?: typeof fetch;
  }) {
    this.endpointUrl = params.endpointUrl.trim().replace(/\/+$/, '');
    this.getBearerToken = params.getBearerToken;
    this.fetchImpl = params.fetchImpl || fetch;
  }

  private assertConfigured(): void {
    if (!this.endpointUrl) {
      throw new Error(
        'Cloudflare R2 storage signer endpoint is not configured (VITE_R2_PRESIGN_ENDPOINT). Live binary uploads are blocked fail-closed.'
      );
    }
    const validation = validateR2PresignEndpointUrl(this.endpointUrl);
    if (!validation.valid) {
      throw new Error('Insecure storage signer URL rejected. HTTPS is required.');
    }
  }

  async uploadObject(input: PrivateStorageUploadInput): Promise<PrivateStorageUploadResult> {
    this.assertConfigured();
    const token = await this.getBearerToken();
    if (!token) {
      throw new Error('Authenticated Firebase ID token required to request private R2 upload URL.');
    }

    const presignRes = await this.fetchImpl(`${this.endpointUrl}/presign-upload`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        storageObjectKey: input.storageObjectKey,
        mimeType: input.mimeType,
        sizeBytes: input.bytes.byteLength,
        sha256Checksum: input.sha256Checksum,
        patientId: input.patientId,
        documentId: input.documentId,
      }),
    });

    if (!presignRes.ok) {
      throw new Error(`Storage presign failed (${presignRes.status}). No document metadata saved.`);
    }
    const presignBody = (await presignRes.json()) as { uploadUrl?: string; public?: boolean };
    const safeUploadUrl = assertSafePrivateSignedUrl(
      presignBody.uploadUrl,
      presignBody.public,
      'upload'
    );

    const blobBuffer = input.bytes.buffer.slice(
      input.bytes.byteOffset,
      input.bytes.byteOffset + input.bytes.byteLength
    ) as ArrayBuffer;

    const putRes = await this.fetchImpl(safeUploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': input.mimeType,
      },
      body: blobBuffer,
    });
    if (!putRes.ok) {
      throw new Error(`Object storage upload failed (${putRes.status}). Firestore record aborted.`);
    }

    return {
      storageObjectKey: input.storageObjectKey,
      etag: putRes.headers.get('etag') || undefined,
      bytesUploaded: input.bytes.byteLength,
    };
  }

  async downloadObject(input: PrivateStorageDownloadInput): Promise<Uint8Array> {
    this.assertConfigured();
    const token = await this.getBearerToken();
    if (!token) {
      throw new Error('Authenticated Firebase ID token required for authorized document download.');
    }

    const presignRes = await this.fetchImpl(`${this.endpointUrl}/presign-download`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        storageObjectKey: input.storageObjectKey,
        documentId: input.documentId,
        patientId: input.patientId,
      }),
    });

    if (!presignRes.ok) {
      throw new Error(`Unable to obtain short-lived download authorization (${presignRes.status}).`);
    }
    const body = (await presignRes.json()) as { downloadUrl?: string; public?: boolean };
    const safeDownloadUrl = assertSafePrivateSignedUrl(body.downloadUrl, body.public, 'download');

    const fileRes = await this.fetchImpl(safeDownloadUrl, { method: 'GET' });
    if (fileRes.status === 401 || fileRes.status === 403 || fileRes.status === 410) {
      throw new Error(`Presigned download URL has expired or is unauthorized (${fileRes.status}).`);
    }
    if (!fileRes.ok) {
      throw new Error(`Secure file download failed (${fileRes.status}).`);
    }
    const buf = await fileRes.arrayBuffer();
    return new Uint8Array(buf);
  }

  async deleteObject(input: PrivateStorageDownloadInput): Promise<void> {
    this.assertConfigured();
    const token = await this.getBearerToken();
    if (!token) {
      throw new Error('Authenticated Firebase ID token required to delete private R2 object.');
    }

    const delRes = await this.fetchImpl(`${this.endpointUrl}/delete-object`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        storageObjectKey: input.storageObjectKey,
        documentId: input.documentId,
        patientId: input.patientId,
      }),
    });

    if (!delRes.ok) {
      throw new Error(`Private object deletion failed (${delRes.status}).`);
    }
  }
}

export class DemoMemoryDocumentStorageAdapter implements PrivateDocumentStorageAdapter {
  readonly providerId = 'demo_memory_only' as const;
  private readonly store = new Map<string, Uint8Array>();
  public simulateUploadFailureOnce = false;

  seedObject(storageObjectKey: string, bytes: Uint8Array): void {
    this.store.set(storageObjectKey, new Uint8Array(bytes));
  }

  hasObject(storageObjectKey: string): boolean {
    return this.store.has(storageObjectKey);
  }

  async uploadObject(input: PrivateStorageUploadInput): Promise<PrivateStorageUploadResult> {
    if (this.simulateUploadFailureOnce) {
      this.simulateUploadFailureOnce = false;
      throw new Error('Simulated storage upload failure before metadata commit.');
    }
    this.store.set(input.storageObjectKey, new Uint8Array(input.bytes));
    return {
      storageObjectKey: input.storageObjectKey,
      etag: `demo-sha-${input.sha256Checksum.slice(0, 12)}`,
      bytesUploaded: input.bytes.byteLength,
    };
  }

  async downloadObject(input: PrivateStorageDownloadInput): Promise<Uint8Array> {
    const found = this.store.get(input.storageObjectKey);
    if (!found) {
      throw new Error(
        `Private binary object "${input.storageObjectKey}" is not present in this browser session store.`
      );
    }
    return new Uint8Array(found);
  }

  async deleteObject(input: PrivateStorageDownloadInput): Promise<void> {
    this.store.delete(input.storageObjectKey);
  }
}

export function buildDemoSamplePdfBytes(label: string): Uint8Array {
  const safe = label.replace(/[^\x20-\x7E]/g, ' ');
  const content = `%PDF-1.4\n% SmartCare Clinic Demo Document\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\n% Label: ${safe}\n%%EOF\n`;
  return new TextEncoder().encode(content);
}
