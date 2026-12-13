import {
  BackupCategory,
  BackupFileFormat,
  BackupRecord,
  StaffRole,
} from '../types/clinic';

export const BACKUP_SCHEMA_VERSION = 'smartcare-backup-v2';
export const SUPPORTED_BACKUP_SCHEMA_VERSIONS = [
  'smartcare-backup-v2',
  'smartcare-backup-v1',
] as const;
export const BACKUP_APP_VERSION = 'SmartCare Clinic OPD v31.0 (Spark Free Tier)';

export type BackupDomainGroup =
  | 'Clinical & Continuity'
  | 'Pharmacy & Procurement'
  | 'Finance & Payroll'
  | 'Staff Operations'
  | 'Consent, Documents & Audit'
  | 'Clinic Settings';

export const ALL_BACKUP_CATEGORIES: Array<{
  id: BackupCategory;
  label: string;
  description: string;
  firestoreCollections: string[];
  domain: BackupDomainGroup;
}> = [
  // Clinical & Continuity
  {
    id: 'patients',
    label: 'Patients Directory',
    description: 'Registered & archived patient demographic profiles',
    firestoreCollections: ['patients'],
    domain: 'Clinical & Continuity',
  },
  {
    id: 'visits',
    label: 'Patient Visits (Root & Subcollections)',
    description: 'Clinical encounter visits including patients/{id}/visits subcollections',
    firestoreCollections: ['visits', 'patients/{patientId}/visits'],
    domain: 'Clinical & Continuity',
  },
  {
    id: 'appointments',
    label: 'Appointments',
    description: 'OPD bookings, tokens, sources, and cancellation statuses',
    firestoreCollections: ['appointments'],
    domain: 'Clinical & Continuity',
  },
  {
    id: 'queueRecords',
    label: 'Queue & Slot Schedules',
    description: 'Zero-PII appointmentSlots, queueCounters, and doctorDaySchedules',
    firestoreCollections: ['appointmentSlots', 'queueCounters', 'doctorDaySchedules'],
    domain: 'Clinical & Continuity',
  },
  {
    id: 'consultations',
    label: 'Consultations & Revisions',
    description: 'Vitals, diagnosis, clinical notes, and immutable revision history',
    firestoreCollections: ['consultations'],
    domain: 'Clinical & Continuity',
  },
  {
    id: 'prescriptions',
    label: 'Prescriptions',
    description: 'Digital Rx medication orders and Doctor approval state',
    firestoreCollections: ['prescriptions'],
    domain: 'Clinical & Continuity',
  },
  {
    id: 'followUps',
    label: 'Follow-Up Care Plan',
    description: 'Doctor-recommended follow-up dates and appointment linkage',
    firestoreCollections: ['followUps'],
    domain: 'Clinical & Continuity',
  },
  {
    id: 'followUpRecalls',
    label: 'Follow-Up Recall History',
    description: 'Outreach and recall attempt logs for pending/overdue follow-ups',
    firestoreCollections: ['followUpRecalls'],
    domain: 'Clinical & Continuity',
  },

  // Pharmacy & Procurement
  {
    id: 'medicines',
    label: 'Medicines Catalogue',
    description: 'Drug master list, categories, and pricing',
    firestoreCollections: ['medicines'],
    domain: 'Pharmacy & Procurement',
  },
  {
    id: 'medicineBatches',
    label: 'Medicine Batches & Recalls',
    description: 'Lot-level stock, expiry dates, and recall blocks',
    firestoreCollections: ['medicineBatches'],
    domain: 'Pharmacy & Procurement',
  },
  {
    id: 'stockMovements',
    label: 'Stock Movements Ledger',
    description: 'Dispense, GRN, adjustment, and return stock ledger',
    firestoreCollections: ['stockMovements'],
    domain: 'Pharmacy & Procurement',
  },
  {
    id: 'dispensings',
    label: 'Pharmacy Dispensings',
    description: 'Prescription & direct sale dispensing transactions',
    firestoreCollections: ['dispensings'],
    domain: 'Pharmacy & Procurement',
  },
  {
    id: 'suppliers',
    label: 'Suppliers Directory',
    description: 'Distributor contacts, GSTIN, and payment terms',
    firestoreCollections: ['suppliers'],
    domain: 'Pharmacy & Procurement',
  },
  {
    id: 'purchases',
    label: 'Purchase Orders',
    description: 'Approved and draft supplier purchase orders',
    firestoreCollections: ['purchases'],
    domain: 'Pharmacy & Procurement',
  },
  {
    id: 'purchaseReceipts',
    label: 'Goods Received Notes (GRN)',
    description: 'Batch receiving receipts linked to purchase orders',
    firestoreCollections: ['purchaseReceipts'],
    domain: 'Pharmacy & Procurement',
  },
  {
    id: 'purchaseInvoices',
    label: 'Purchase Invoices',
    description: 'Supplier payable bills and reconciliation metadata',
    firestoreCollections: ['purchaseInvoices'],
    domain: 'Pharmacy & Procurement',
  },
  {
    id: 'supplierPayments',
    label: 'Supplier Payments',
    description: 'Vendor payment disbursements',
    firestoreCollections: ['supplierPayments'],
    domain: 'Pharmacy & Procurement',
  },
  {
    id: 'purchaseReturns',
    label: 'Purchase Returns',
    description: 'Supplier debit notes and expired/damaged returns',
    firestoreCollections: ['purchaseReturns'],
    domain: 'Pharmacy & Procurement',
  },

  // Finance & Payroll
  {
    id: 'invoices',
    label: 'Patient Invoices',
    description: 'Consultation & pharmacy tax invoices and line items',
    firestoreCollections: ['invoices'],
    domain: 'Finance & Payroll',
  },
  {
    id: 'payments',
    label: 'Payments Ledger',
    description: 'Recorded cash, UPI, card, and bank transfer receipts',
    firestoreCollections: ['payments'],
    domain: 'Finance & Payroll',
  },
  {
    id: 'refunds',
    label: 'Billing Refunds & Credit Notes',
    description: 'Verified refund payouts and reversal adjustments',
    firestoreCollections: ['refunds'],
    domain: 'Finance & Payroll',
  },
  {
    id: 'expenses',
    label: 'Clinic Expenses',
    description: 'Operating overhead and facility expenses',
    firestoreCollections: ['expenses'],
    domain: 'Finance & Payroll',
  },
  {
    id: 'expenseApprovals',
    label: 'Expense Approvals Trail',
    description: 'Immutable expense approval & rejection decisions',
    firestoreCollections: ['expenseApprovals'],
    domain: 'Finance & Payroll',
  },
  {
    id: 'salaryPayments',
    label: 'Payroll & Salary Ledger',
    description: 'Confidential staff salary payment disbursements',
    firestoreCollections: ['salaryPayments'],
    domain: 'Finance & Payroll',
  },

  // Staff Operations
  {
    id: 'staff',
    label: 'Staff Directory & Governance',
    description: 'Permanent staff directory, non-secret user roles, invitations & role permissions',
    firestoreCollections: ['staff', 'users', 'staffInvitations', 'rolePermissions'],
    domain: 'Staff Operations',
  },
  {
    id: 'dutySchedules',
    label: 'Staff Duty Schedules',
    description: 'Daily/weekly shift assignments and break windows',
    firestoreCollections: ['dutySchedules'],
    domain: 'Staff Operations',
  },
  {
    id: 'staffAttendance',
    label: 'Staff Attendance Logs',
    description: 'Check-in, check-out, and authorized corrections',
    firestoreCollections: ['staffAttendance'],
    domain: 'Staff Operations',
  },
  {
    id: 'staffLeaves',
    label: 'Staff Leave Records',
    description: 'Leave requests and Admin approval history',
    firestoreCollections: ['staffLeaves'],
    domain: 'Staff Operations',
  },

  // Consent, Documents & Audit
  {
    id: 'notifications',
    label: 'In-App Notifications',
    description: 'Role- and UID-scoped clinical/operational alerts',
    firestoreCollections: ['notifications'],
    domain: 'Consent, Documents & Audit',
  },
  {
    id: 'patientCommunicationPreferences',
    label: 'Communication Preferences',
    description: 'Patient-controlled reminder & notification toggles',
    firestoreCollections: ['patientCommunicationPreferences'],
    domain: 'Consent, Documents & Audit',
  },
  {
    id: 'patientConsents',
    label: 'Patient Consents',
    description: 'Active/withdrawn communication consent records',
    firestoreCollections: ['patientConsents'],
    domain: 'Consent, Documents & Audit',
  },
  {
    id: 'patientConsentHistory',
    label: 'Consent Audit History',
    description: 'Immutable grant & withdrawal consent log',
    firestoreCollections: ['patientConsentHistory'],
    domain: 'Consent, Documents & Audit',
  },
  {
    id: 'communicationHistory',
    label: 'Communication History',
    description: 'Notification delivery & suppression compliance records',
    firestoreCollections: ['communicationHistory'],
    domain: 'Consent, Documents & Audit',
  },
  {
    id: 'patientDocuments',
    label: 'Patient Document Metadata',
    description: 'Attachment metadata, SHA-256 hashes & R2 object keys (no raw files)',
    firestoreCollections: ['patientDocuments'],
    domain: 'Consent, Documents & Audit',
  },
  {
    id: 'patientDocumentEvents',
    label: 'Document Access Audit Events',
    description: 'Immutable document upload, approval, download & deletion events',
    firestoreCollections: ['patientDocumentEvents'],
    domain: 'Consent, Documents & Audit',
  },
  {
    id: 'auditLogs',
    label: 'Audit, Report & Backup History',
    description: 'Immutable auditLogs, reportExports, and backupHistory metadata',
    firestoreCollections: ['auditLogs', 'reportExports', 'backupHistory'],
    domain: 'Consent, Documents & Audit',
  },

  // Clinic Settings
  {
    id: 'settings',
    label: 'Clinic Settings & User Preferences',
    description: 'Facility profile, doctors, departments & clinic/admin preferences',
    firestoreCollections: ['clinicSettings', 'userPreferences/{adminUid}'],
    domain: 'Clinic Settings',
  },
];

export const ALL_BACKUP_CATEGORY_IDS: BackupCategory[] = ALL_BACKUP_CATEGORIES.map((c) => c.id);

export const IMMUTABLE_BACKUP_CATEGORIES = new Set<BackupCategory>([
  'auditLogs',
  'patientDocumentEvents',
  'patientConsentHistory',
  'communicationHistory',
  'expenseApprovals',
]);

export const CLINICAL_PROTECTED_CATEGORIES = new Set<BackupCategory>([
  'patients',
  'visits',
  'consultations',
  'prescriptions',
  'appointments',
  'followUps',
  'followUpRecalls',
  'patientDocuments',
  'patientConsents',
  'patientCommunicationPreferences',
]);

export const FINANCIAL_AND_INVENTORY_PROTECTED_CATEGORIES = new Set<BackupCategory>([
  'medicines',
  'medicineBatches',
  'stockMovements',
  'dispensings',
  'invoices',
  'payments',
  'refunds',
  'suppliers',
  'purchases',
  'purchaseReceipts',
  'purchaseInvoices',
  'supplierPayments',
  'purchaseReturns',
  'expenses',
  'salaryPayments',
]);

export const SAFE_METADATA_UPDATABLE_CATEGORIES = new Set<BackupCategory>(['settings']);

const FORBIDDEN_BACKUP_KEYS = new Set([
  'password',
  'passwordhash',
  'salt',
  'passcode',
  'token',
  'idtoken',
  'accesstoken',
  'refreshtoken',
  'sessiontoken',
  'secret',
  'apikey',
  'apikeys',
  'privatekey',
  'serviceaccount',
  'credential',
  'credentials',
  'pin',
  'cvv',
  'cardnumber',
  'upipin',
  'r2secret',
  'r2accesskey',
  'authorization',
  'cookie',
  'cookies',
]);

const FORBIDDEN_KEY_PATTERNS = [
  /password/i,
  /secret/i,
  /private_?key/i,
  /access_?token/i,
  /refresh_?token/i,
  /id_?token/i,
  /bearer/i,
  /credential/i,
];

export const DEFAULT_KNOWN_OMISSIONS: string[] = [
  'Binary attachment files stored externally in Cloudflare R2 or Demo Session Memory are NOT embedded inside this Firestore JSON/CSV backup; only patientDocuments metadata, SHA-256 checksums, and storageObjectKeys are included.',
  'Firebase Authentication passwords, API keys, OAuth tokens, and private credentials are stripped and never exported or restored.',
  'Other users’ personal /userPreferences/{uid} documents are owner-scoped in Firestore Rules (list forbidden); clinic-wide default preferences and active Admin preferences are exported.',
  'This export is UNENCRYPTED plaintext structured JSON/CSV protected by a cryptographic SHA-256 tamper-detection checksum. Store downloaded files in encrypted offline storage.',
];

export function sanitizeBackupValue(input: unknown): unknown {
  if (input === null || input === undefined) return input;
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeBackupValue(item));
  }
  if (typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      const lower = key.toLowerCase();
      if (
        FORBIDDEN_BACKUP_KEYS.has(lower) ||
        FORBIDDEN_KEY_PATTERNS.some((rx) => rx.test(key))
      ) {
        continue;
      }
      out[key] = sanitizeBackupValue(val);
    }
    return out;
  }
  return input;
}

export async function computeSha256Hex(payload: string): Promise<string> {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const encoded = new TextEncoder().encode(payload);
    const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  throw new Error(
    'Cryptographic SHA-256 (Web Crypto Subtle) is required for backup integrity verification.'
  );
}

export interface BackupPaginationTelemetry {
  mode: 'firestore_cursor_paginated' | 'demo_session_memory';
  pageSize: number;
  maxPagesPerCollection: number;
  truncatedCollections: string[];
}

export interface BackupManifest {
  backupId: string;
  createdAt: string;
  schemaVersion: string;
  appVersion: string;
  clinicId: string;
  timezone: string;
  format: BackupFileFormat;
  collectionsIncluded: string[];
  categoriesIncluded: BackupCategory[];
  recordCounts: Partial<Record<BackupCategory, number>>;
  totalRecords: number;
  checksumAlgorithm: 'SHA-256';
  checksumSha256: string;
  encryptionImplemented: false;
  encryptionNote: string;
  backupStatus: 'Completed' | 'Completed With Warnings';
  pagination: BackupPaginationTelemetry;
  knownOmissions: string[];
  warnings: string[];
}

export interface BackupBundlePayload {
  backupId?: string;
  schemaVersion: string;
  appVersion?: string;
  clinicId: string;
  exportedAt: string;
  timezone: string;
  initiatedBy: {
    name: string;
    uid: string;
    role: StaffRole;
  };
  categories: BackupCategory[];
  recordCounts: Partial<Record<BackupCategory, number>>;
  checksumSha256: string;
  manifest?: BackupManifest;
  records: Partial<Record<BackupCategory, unknown[]>>;
}

export function assertBackupExportAuthorized(role: StaffRole | 'Patient' | undefined): void {
  if (role !== 'Admin') {
    throw new Error(
      'Access denied: only an active Clinic Admin can export, verify, or restore clinic backups.'
    );
  }
}

export function getCollectionsIncludedForCategories(categories: BackupCategory[]): string[] {
  const out = new Set<string>();
  for (const cat of categories) {
    const meta = ALL_BACKUP_CATEGORIES.find((c) => c.id === cat);
    if (meta) {
      meta.firestoreCollections.forEach((col) => out.add(col));
    } else {
      out.add(cat);
    }
  }
  return Array.from(out);
}

export async function buildSanitizedBackupBundle(params: {
  backupId?: string;
  clinicId: string;
  timezone: string;
  actorName: string;
  actorUid: string;
  actorRole: StaffRole;
  categories: BackupCategory[];
  datasets: Partial<Record<BackupCategory, unknown[]>>;
  pagination?: BackupPaginationTelemetry;
  extraWarnings?: string[];
  extraOmissions?: string[];
}): Promise<{
  bundle: BackupBundlePayload;
  manifest: BackupManifest;
  jsonString: string;
  totalRecords: number;
}> {
  assertBackupExportAuthorized(params.actorRole);

  if (params.categories.length === 0) {
    throw new Error('Select at least one data category to export.');
  }

  const now = new Date();
  const createdAt = now.toISOString();
  const suffix = Math.floor(1000 + Math.random() * 9000);
  const backupId =
    params.backupId || `BKP-${createdAt.slice(0, 10).replace(/-/g, '')}-${suffix}`;

  const sanitizedRecords: Partial<Record<BackupCategory, unknown[]>> = {};
  const recordCounts: Partial<Record<BackupCategory, number>> = {};
  let totalRecords = 0;

  for (const cat of params.categories) {
    const rawList = params.datasets[cat] || [];
    const safeList = rawList.map((row) => sanitizeBackupValue(row));
    sanitizedRecords[cat] = safeList;
    recordCounts[cat] = safeList.length;
    totalRecords += safeList.length;
  }

  const canonicalBody = JSON.stringify({
    backupId,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    clinicId: params.clinicId,
    categories: params.categories,
    records: sanitizedRecords,
  });

  const checksumSha256 = await computeSha256Hex(canonicalBody);

  const pagination: BackupPaginationTelemetry = params.pagination || {
    mode: 'demo_session_memory',
    pageSize: 200,
    maxPagesPerCollection: 20,
    truncatedCollections: [],
  };

  const warnings: string[] = [...(params.extraWarnings || [])];
  if (pagination.truncatedCollections.length > 0) {
    warnings.push(
      `Bounded read cap (${pagination.pageSize * pagination.maxPagesPerCollection} docs/collection) reached on: ${pagination.truncatedCollections.join(', ')}.`
    );
  }
  const hasDocMeta =
    params.categories.includes('patientDocuments') &&
    (recordCounts.patientDocuments || 0) > 0;
  if (hasDocMeta) {
    warnings.push(
      'Patient document metadata (SHA-256 + R2 object keys) was exported; external R2 binary files must be backed up separately at bucket level.'
    );
  }

  const omissions = Array.from(
    new Set([...DEFAULT_KNOWN_OMISSIONS, ...(params.extraOmissions || [])])
  );

  const collectionsIncluded = getCollectionsIncludedForCategories(params.categories);
  const manifest: BackupManifest = {
    backupId,
    createdAt,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appVersion: BACKUP_APP_VERSION,
    clinicId: params.clinicId,
    timezone: params.timezone,
    format: 'JSON',
    collectionsIncluded,
    categoriesIncluded: params.categories,
    recordCounts,
    totalRecords,
    checksumAlgorithm: 'SHA-256',
    checksumSha256,
    encryptionImplemented: false,
    encryptionNote:
      'NOT ENCRYPTED: SHA-256 verifies file integrity and detects tampering only; it does not encrypt backup contents.',
    backupStatus: warnings.length > 0 ? 'Completed With Warnings' : 'Completed',
    pagination,
    knownOmissions: omissions,
    warnings,
  };

  const bundle: BackupBundlePayload = {
    backupId,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appVersion: BACKUP_APP_VERSION,
    clinicId: params.clinicId,
    exportedAt: createdAt,
    timezone: params.timezone,
    initiatedBy: {
      name: params.actorName,
      uid: params.actorUid,
      role: params.actorRole,
    },
    categories: params.categories,
    recordCounts,
    checksumSha256,
    manifest,
    records: sanitizedRecords,
  };

  return {
    bundle,
    manifest,
    jsonString: JSON.stringify(bundle, null, 2),
    totalRecords,
  };
}

export function convertDatasetsToCsv(
  categories: BackupCategory[],
  datasets: Partial<Record<BackupCategory, unknown[]>>,
  metaHeader?: {
    backupId?: string;
    exportedAt?: string;
    schemaVersion?: string;
  }
): { csvString: string; totalRecords: number } {
  const escapeCell = (val: unknown) => {
    if (val === null || val === undefined) return '""';
    const raw = typeof val === 'object' ? JSON.stringify(val) : String(val);
    return `"${raw.replace(/"/g, '""')}"`;
  };

  const lines: string[] = [];
  if (metaHeader?.backupId) {
    lines.push(
      `# SMARTCARE CLINIC BACKUP EXPORT | ID=${metaHeader.backupId} | SCHEMA=${metaHeader.schemaVersion || BACKUP_SCHEMA_VERSION} | EXPORTED_AT=${metaHeader.exportedAt || new Date().toISOString()} | ENCRYPTION=NONE (SHA-256 CHECKSUM ONLY)`
    );
  }
  let totalRecords = 0;

  for (const cat of categories) {
    const rawList = (datasets[cat] || []).map(
      (r) => sanitizeBackupValue(r) as Record<string, unknown>
    );
    lines.push(`# CATEGORY: ${cat} (${rawList.length} records)`);
    if (rawList.length === 0) {
      lines.push('id,status');
      lines.push('');
      continue;
    }

    const keys = Array.from(
      rawList.reduce((set, row) => {
        Object.keys(row || {}).forEach((k) => set.add(k));
        return set;
      }, new Set<string>())
    );

    lines.push(keys.map(escapeCell).join(','));
    for (const row of rawList) {
      lines.push(keys.map((k) => escapeCell(row?.[k])).join(','));
      totalRecords += 1;
    }
    lines.push('');
  }

  return { csvString: lines.join('\n'), totalRecords };
}

export type RestoreRecordDisposition = 'create' | 'update' | 'skip_protected';

export interface RestoreExistingIndex {
  existingIdsByCategory: Partial<Record<BackupCategory, Set<string>>>;
  existingTimestampsByCategory?: Partial<Record<BackupCategory, Record<string, string>>>;
  existingPatients?: Array<{ id: string; patientId: string }>;
  existingMedicineIds?: Set<string>;
  existingInvoiceIds?: Set<string>;
  existingSupplierIds?: Set<string>;
  existingPurchaseOrderIds?: Set<string>;
  existingFollowUpIds?: Set<string>;
  existingDocumentIds?: Set<string>;
  existingStaffIds?: Set<string>;
}

export interface RestoreCategoryPlanSummary {
  category: BackupCategory;
  incomingCount: number;
  createCount: number;
  updateCount: number;
  skipCount: number;
  // Legacy alias preserved for compatibility with existing tests/callers
  duplicateCount: number;
  newCount: number;
  protectionPolicy: string;
}

export interface RestoreExecutionPlan {
  creationsByCategory: Partial<Record<BackupCategory, Record<string, unknown>[]>>;
  safeUpdatesByCategory: Partial<Record<BackupCategory, Record<string, unknown>[]>>;
  skippedCountByCategory: Partial<Record<BackupCategory, number>>;
}

export interface RestoreValidationReport {
  valid: boolean;
  checksumMatched: boolean;
  schemaVersion: string;
  backupId?: string;
  encryptionStatus: string;
  categoriesFound: BackupCategory[];
  totalRecordsInFile: number;
  newNonDuplicateCount: number;
  createCount: number;
  updateCount: number;
  skipCount: number;
  duplicateIdsCount: number;
  categorySummary: RestoreCategoryPlanSummary[];
  warnings: string[];
  knownOmissions: string[];
  errors: string[];
  parsedBundle?: BackupBundlePayload;
  plan?: RestoreExecutionPlan;
}

function getRecordDeterministicId(cat: BackupCategory, item: Record<string, unknown>): string {
  if (typeof item.id === 'string' && item.id.trim()) return item.id.trim();
  if (cat === 'patientCommunicationPreferences' && typeof item.patientUid === 'string' && item.patientUid.trim()) {
    return item.patientUid.trim();
  }
  if (typeof item.uid === 'string' && item.uid.trim()) return item.uid.trim();
  if (typeof item.role === 'string' && item.role.trim()) return item.role.trim();
  return '';
}

function extractRecordTimestamp(item: Record<string, unknown>): string {
  const candidates = [item.updatedAt, item.timestamp, item.createdAt, item.uploadedAt, item.date];
  for (const val of candidates) {
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return '';
}

function validateCategoryRecordShape(
  cat: BackupCategory,
  item: Record<string, unknown>
): string | null {
  if (cat === 'patients') {
    if (typeof item.name !== 'string' || !item.name.trim()) {
      return `Category 'patients' record '${item.id}' is missing required 'name'.`;
    }
    if (typeof item.patientId !== 'string' || !item.patientId.trim()) {
      return `Category 'patients' record '${item.id}' is missing required 'patientId'.`;
    }
  }
  if (cat === 'medicines') {
    if (typeof item.name !== 'string' || !item.name.trim()) {
      return `Category 'medicines' record '${item.id}' is missing required medicine 'name'.`;
    }
  }
  if (cat === 'invoices') {
    if (typeof item.invoiceNumber !== 'string' || typeof item.grandTotal !== 'number') {
      return `Category 'invoices' record '${item.id}' is missing 'invoiceNumber' or numeric 'grandTotal'.`;
    }
  }
  if (cat === 'payments' || cat === 'refunds') {
    if (typeof item.invoiceId !== 'string' || typeof item.amount !== 'number') {
      return `Category '${cat}' record '${item.id}' is missing 'invoiceId' or numeric 'amount'.`;
    }
  }
  if (cat === 'expenses') {
    if (typeof item.category !== 'string' || typeof item.amount !== 'number') {
      return `Category 'expenses' record '${item.id}' is missing 'category' or numeric 'amount'.`;
    }
  }
  if (cat === 'patientDocuments') {
    if (
      typeof item.storageObjectKey !== 'string' ||
      typeof item.sha256Checksum !== 'string' ||
      typeof item.patientId !== 'string'
    ) {
      return `Category 'patientDocuments' record '${item.id}' is missing metadata ('patientId', 'storageObjectKey', 'sha256Checksum').`;
    }
    if ('binaryContent' in item || 'base64Data' in item || 'fileData' in item) {
      return `Security rejection: 'patientDocuments' record '${item.id}' contains raw binary payload inside metadata export.`;
    }
  }
  return null;
}

function getCategoryProtectionPolicy(cat: BackupCategory): string {
  if (IMMUTABLE_BACKUP_CATEGORIES.has(cat)) {
    return 'Immutable audit trail — existing entries preserved, never overwritten';
  }
  if (CLINICAL_PROTECTED_CATEGORIES.has(cat)) {
    return 'Clinical safety lock — only missing IDs merged; existing clinical records preserved';
  }
  if (FINANCIAL_AND_INVENTORY_PROTECTED_CATEGORIES.has(cat)) {
    return 'Financial & stock lock — existing ledgers/batches preserved untouched';
  }
  if (SAFE_METADATA_UPDATABLE_CATEGORIES.has(cat)) {
    return 'Config merge — updates only when backup timestamp is strictly newer';
  }
  return 'Non-destructive — missing records created; existing skipped';
}

export async function validateRestoreBackupJson(
  rawJsonText: string,
  existingIdsOrIndex: Partial<Record<BackupCategory, Set<string>>> | RestoreExistingIndex,
  existingPatientsParam: Array<{ id: string; patientId: string }> = []
): Promise<RestoreValidationReport> {
  const index: RestoreExistingIndex =
    'existingIdsByCategory' in existingIdsOrIndex
      ? (existingIdsOrIndex as RestoreExistingIndex)
      : {
          existingIdsByCategory: existingIdsOrIndex as Partial<Record<BackupCategory, Set<string>>>,
          existingPatients: existingPatientsParam,
        };

  const existingIdsByCategory = index.existingIdsByCategory || {};
  const existingTimestampsByCategory = index.existingTimestampsByCategory || {};
  const existingPatients = index.existingPatients || existingPatientsParam || [];

  const errors: string[] = [];
  const warnings: string[] = [];

  let parsed: any;
  try {
    parsed = JSON.parse(rawJsonText);
  } catch {
    return {
      valid: false,
      checksumMatched: false,
      schemaVersion: 'unknown',
      encryptionStatus: 'Unencrypted JSON (invalid syntax)',
      categoriesFound: [],
      totalRecordsInFile: 0,
      newNonDuplicateCount: 0,
      createCount: 0,
      updateCount: 0,
      skipCount: 0,
      duplicateIdsCount: 0,
      categorySummary: [],
      warnings: [],
      knownOmissions: DEFAULT_KNOWN_OMISSIONS,
      errors: ['Invalid JSON syntax. Please select a valid SmartCare backup JSON file.'],
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    errors.push('Backup payload must be a JSON object.');
  }

  const schemaVersion = String(parsed?.schemaVersion || 'unknown');
  if (
    !SUPPORTED_BACKUP_SCHEMA_VERSIONS.includes(
      schemaVersion as (typeof SUPPORTED_BACKUP_SCHEMA_VERSIONS)[number]
    )
  ) {
    errors.push(
      `Unsupported or missing schemaVersion '${schemaVersion}' (expected '${BACKUP_SCHEMA_VERSION}' or 'smartcare-backup-v1').`
    );
  }

  if (!Array.isArray(parsed?.categories) || parsed.categories.length === 0) {
    errors.push('Backup file contains no declared categories.');
  }
  if (!parsed?.records || typeof parsed.records !== 'object') {
    errors.push('Backup file is missing the records map.');
  }

  const categoriesFound: BackupCategory[] = Array.isArray(parsed?.categories)
    ? parsed.categories.filter((c: unknown) =>
        ALL_BACKUP_CATEGORIES.some((known) => known.id === c)
      )
    : [];

  let checksumMatched = false;
  if (parsed?.checksumSha256 && parsed?.records && parsed?.categories) {
    const canonicalBody =
      schemaVersion === 'smartcare-backup-v1'
        ? JSON.stringify({
            schemaVersion: parsed.schemaVersion,
            clinicId: parsed.clinicId,
            categories: parsed.categories,
            records: parsed.records,
          })
        : JSON.stringify({
            backupId: parsed.backupId || parsed.manifest?.backupId,
            schemaVersion: parsed.schemaVersion,
            clinicId: parsed.clinicId,
            categories: parsed.categories,
            records: parsed.records,
          });
    const recomputed = await computeSha256Hex(canonicalBody);
    checksumMatched = recomputed === parsed.checksumSha256;
    if (!checksumMatched) {
      errors.push('SHA-256 checksum mismatch: backup file may have been altered or corrupted.');
    }
  } else {
    errors.push('Missing SHA-256 verification checksum.');
  }

  if (parsed?.manifest?.recordCounts) {
    for (const cat of categoriesFound) {
      const declaredCount = parsed.manifest.recordCounts[cat];
      const actualArr = Array.isArray(parsed.records?.[cat]) ? parsed.records[cat] : [];
      if (typeof declaredCount === 'number' && declaredCount !== actualArr.length) {
        errors.push(
          `Manifest count mismatch for '${cat}': manifest declares ${declaredCount}, records array has ${actualArr.length}.`
        );
      }
    }
  }

  // Build valid reference indexes combining existing clinic DB + incoming backup bundle
  const knownPatientRefs = new Set<string>();
  const existingPatientCodeToDocId = new Map<string, string>();
  for (const p of existingPatients) {
    if (p.id) knownPatientRefs.add(p.id);
    if (p.patientId) {
      knownPatientRefs.add(p.patientId);
      existingPatientCodeToDocId.set(p.patientId.trim().toUpperCase(), p.id);
    }
  }

  const incomingPatientsRaw = Array.isArray(parsed?.records?.patients)
    ? parsed.records.patients
    : [];
  const seenIncomingPatientCodes = new Map<string, string>();
  for (const rawPat of incomingPatientsRaw) {
    if (rawPat && typeof rawPat === 'object' && typeof rawPat.id === 'string') {
      if (rawPat.id) knownPatientRefs.add(rawPat.id);
      if (typeof rawPat.patientId === 'string' && rawPat.patientId.trim()) {
        const normCode = rawPat.patientId.trim().toUpperCase();
        knownPatientRefs.add(rawPat.patientId.trim());
        const existingDocForCode = existingPatientCodeToDocId.get(normCode);
        if (existingDocForCode && existingDocForCode !== rawPat.id) {
          errors.push(
            `Duplicate patientId '${rawPat.patientId}' on incoming patient '${rawPat.id}' conflicts with existing patient '${existingDocForCode}'.`
          );
        }
        const incomingDocForCode = seenIncomingPatientCodes.get(normCode);
        if (incomingDocForCode && incomingDocForCode !== rawPat.id) {
          errors.push(
            `Duplicate patientId '${rawPat.patientId}' appears on multiple incoming patient records ('${incomingDocForCode}' and '${rawPat.id}').`
          );
        } else {
          seenIncomingPatientCodes.set(normCode, rawPat.id);
        }
      }
    }
  }

  const collectRefIds = (
    initial: Set<string> | undefined,
    incomingArr: unknown[] | undefined
  ): Set<string> => {
    const out = new Set<string>(initial ? Array.from(initial) : []);
    if (Array.isArray(incomingArr)) {
      for (const row of incomingArr) {
        if (row && typeof row === 'object' && typeof (row as any).id === 'string') {
          out.add((row as any).id);
        }
      }
    }
    return out;
  };

  const knownMedicineIds = collectRefIds(
    index.existingMedicineIds || existingIdsByCategory.medicines,
    parsed?.records?.medicines
  );
  const knownInvoiceIds = collectRefIds(
    index.existingInvoiceIds || existingIdsByCategory.invoices,
    parsed?.records?.invoices
  );
  const knownFollowUpIds = collectRefIds(
    index.existingFollowUpIds || existingIdsByCategory.followUps,
    parsed?.records?.followUps
  );
  const knownDocumentIds = collectRefIds(
    index.existingDocumentIds || existingIdsByCategory.patientDocuments,
    parsed?.records?.patientDocuments
  );
  const knownStaffIds = collectRefIds(
    index.existingStaffIds || existingIdsByCategory.staff,
    parsed?.records?.staff
  );

  const categoriesRequiringPatientRef = new Set<BackupCategory>([
    'visits',
    'consultations',
    'prescriptions',
    'appointments',
    'invoices',
    'followUps',
    'patientDocuments',
  ]);
  const enforcePatientReferentialCheck =
    existingPatients.length > 0 || incomingPatientsRaw.length > 0;
  const enforceMedicineReferentialCheck = knownMedicineIds.size > 0;
  const enforceInvoiceReferentialCheck = knownInvoiceIds.size > 0;
  const enforceFollowUpReferentialCheck = knownFollowUpIds.size > 0;
  const enforceDocumentReferentialCheck = knownDocumentIds.size > 0;
  const enforceStaffReferentialCheck = knownStaffIds.size > 0;

  const categorySummary: RestoreCategoryPlanSummary[] = [];
  const plan: RestoreExecutionPlan = {
    creationsByCategory: {},
    safeUpdatesByCategory: {},
    skippedCountByCategory: {},
  };

  let totalRecordsInFile = 0;
  let createCount = 0;
  let updateCount = 0;
  let skipCount = 0;

  for (const cat of categoriesFound) {
    const arr = Array.isArray(parsed.records?.[cat]) ? parsed.records[cat] : [];
    const existingSet = existingIdsByCategory[cat] || new Set<string>();
    const existingTsMap = existingTimestampsByCategory[cat] || {};
    const seenIdsInCategory = new Set<string>();

    let catCreates = 0;
    let catUpdates = 0;
    let catSkips = 0;
    const catCreationsList: Record<string, unknown>[] = [];
    const catUpdatesList: Record<string, unknown>[] = [];

    for (const rawItem of arr) {
      if (!rawItem || typeof rawItem !== 'object') {
        errors.push(`Category '${cat}' contains a non-object record entry.`);
        continue;
      }
      const item = sanitizeBackupValue(rawItem) as Record<string, unknown>;
      const recordId = getRecordDeterministicId(cat, item);
      if (!recordId) {
        errors.push(`Category '${cat}' contains a record missing a valid string 'id'.`);
        continue;
      }
      if (!item.id) item.id = recordId;

      if (seenIdsInCategory.has(recordId)) {
        errors.push(
          `Category '${cat}' contains duplicate record id '${recordId}' inside backup bundle.`
        );
        continue;
      }
      seenIdsInCategory.add(recordId);

      const shapeErr = validateCategoryRecordShape(cat, item);
      if (shapeErr) {
        errors.push(shapeErr);
        continue;
      }

      // Referential checks across domains
      if (enforcePatientReferentialCheck && categoriesRequiringPatientRef.has(cat)) {
        const refPatId =
          typeof item.patientId === 'string' ? item.patientId.trim() : '';
        if (!refPatId || !knownPatientRefs.has(refPatId)) {
          errors.push(
            `Referential integrity error in '${cat}' record '${recordId}': missing or unknown patientId '${refPatId || 'empty'}'.`
          );
        }
      }

      if (
        (cat === 'payments' || cat === 'refunds') &&
        enforceInvoiceReferentialCheck
      ) {
        const refInvId = typeof item.invoiceId === 'string' ? item.invoiceId.trim() : '';
        if (!refInvId || !knownInvoiceIds.has(refInvId)) {
          errors.push(
            `Referential integrity error in '${cat}' record '${recordId}': unknown invoiceId '${refInvId || 'empty'}'.`
          );
        }
      }

      if (cat === 'medicineBatches' && enforceMedicineReferentialCheck) {
        const refMedId = typeof item.medicineId === 'string' ? item.medicineId.trim() : '';
        if (!refMedId || !knownMedicineIds.has(refMedId)) {
          errors.push(
            `Referential integrity error in 'medicineBatches' record '${recordId}': unknown medicineId '${refMedId || 'empty'}'.`
          );
        }
      }

      if (cat === 'followUpRecalls' && enforceFollowUpReferentialCheck) {
        const refFuId = typeof item.followUpId === 'string' ? item.followUpId.trim() : '';
        if (!refFuId || !knownFollowUpIds.has(refFuId)) {
          errors.push(
            `Referential integrity error in 'followUpRecalls' record '${recordId}': unknown followUpId '${refFuId || 'empty'}'.`
          );
        }
      }

      if (cat === 'patientDocumentEvents' && enforceDocumentReferentialCheck) {
        const refDocId = typeof item.documentId === 'string' ? item.documentId.trim() : '';
        if (!refDocId || !knownDocumentIds.has(refDocId)) {
          warnings.push(
            `Audit event '${recordId}' references documentId '${refDocId || 'empty'}' not present in current/incoming active document metadata.`
          );
        }
      }

      if (
        (cat === 'dutySchedules' || cat === 'staffAttendance' || cat === 'staffLeaves') &&
        enforceStaffReferentialCheck
      ) {
        const refStaffId = typeof item.staffId === 'string' ? item.staffId.trim() : '';
        if (refStaffId && !knownStaffIds.has(refStaffId)) {
          warnings.push(
            `Staff record link '${cat}/${recordId}' references staffId '${refStaffId}' missing from active staff directory.`
          );
        }
      }

      if (existingSet.has(recordId)) {
        if (SAFE_METADATA_UPDATABLE_CATEGORIES.has(cat)) {
          const existingTs = existingTsMap[recordId] || '';
          const incomingTs = extractRecordTimestamp(item);
          if (incomingTs && existingTs && incomingTs > existingTs) {
            catUpdates += 1;
            catUpdatesList.push(item);
          } else {
            catSkips += 1;
          }
        } else {
          // Immutable, clinical, financial, or equal/newer existing records are NEVER overwritten
          catSkips += 1;
        }
      } else {
        // Patient-authored collections, immutable audit logs, and protected user/RBAC documents cannot be forged on restore
        if (
          cat === 'patientCommunicationPreferences' ||
          cat === 'patientConsents' ||
          (cat === 'staff' && (item._sourceCollection === 'users' || item._sourceCollection === 'rolePermissions'))
        ) {
          catSkips += 1;
        } else {
          catCreates += 1;
          catCreationsList.push(item);
        }
      }
    }

    if (
      (cat === 'patientCommunicationPreferences' || cat === 'patientConsents') &&
      arr.length > 0
    ) {
      warnings.push(
        `Category '${cat}' contains patient-authored consent/preference docs protected by owner-only Firestore rules; preserved read-only during staff restore.`
      );
    }

    totalRecordsInFile += arr.length;
    createCount += catCreates;
    updateCount += catUpdates;
    skipCount += catSkips;

    plan.creationsByCategory[cat] = catCreationsList;
    plan.safeUpdatesByCategory[cat] = catUpdatesList;
    plan.skippedCountByCategory[cat] = catSkips;

    categorySummary.push({
      category: cat,
      incomingCount: arr.length,
      createCount: catCreates,
      updateCount: catUpdates,
      skipCount: catSkips,
      duplicateCount: catSkips,
      newCount: catCreates,
      protectionPolicy: getCategoryProtectionPolicy(cat),
    });
  }

  if (categoriesFound.includes('patientDocuments')) {
    warnings.push(
      'Restoring patientDocuments metadata does NOT restore binary files in Cloudflare R2 if the bucket files are missing.'
    );
  }

  const encryptionStatus =
    parsed?.manifest?.encryptionImplemented === true
      ? 'Unknown'
      : 'Unencrypted JSON (SHA-256 checksum integrity verified only)';

  const knownOmissions: string[] = Array.isArray(parsed?.manifest?.knownOmissions)
    ? parsed.manifest.knownOmissions
    : DEFAULT_KNOWN_OMISSIONS;

  const isValid = errors.length === 0 && checksumMatched;

  return {
    valid: isValid,
    checksumMatched,
    schemaVersion,
    backupId: parsed?.backupId || parsed?.manifest?.backupId,
    encryptionStatus,
    categoriesFound,
    totalRecordsInFile,
    newNonDuplicateCount: createCount,
    createCount,
    updateCount,
    skipCount,
    duplicateIdsCount: skipCount,
    categorySummary,
    warnings,
    knownOmissions,
    errors,
    parsedBundle: isValid ? (parsed as BackupBundlePayload) : undefined,
    plan: isValid ? plan : undefined,
  };
}

export interface RestoreExecutionProgress {
  stage: 'preparing' | 'writing_batches' | 'finalizing';
  completedBatches: number;
  totalBatches: number;
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
  errorCount: number;
}

export interface RestoreExecutionSummary {
  status: 'Completed' | 'Completed With Partial Errors';
  backupId: string;
  addedCount: number;
  updatedCount: number;
  skippedDuplicates: number;
  completedBatches: number;
  totalBatches: number;
  errors: string[];
  notes: string;
}

export function createBackupHistoryEntry(params: {
  backupId?: string;
  categories: BackupCategory[];
  format: BackupFileFormat;
  initiatedByName: string;
  initiatedByUid: string;
  status: BackupRecord['status'];
  fileReference: string;
  verificationStatus: BackupRecord['verificationStatus'];
  checksumSha256: string;
  totalRecords: number;
  schemaVersion?: string;
  encryptionStatus?: string;
  knownOmissions?: string[];
  warnings?: string[];
  notes?: string;
}): BackupRecord {
  const now = new Date().toISOString();
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return {
    id: `bkp-${Date.now()}-${suffix}`,
    backupId: params.backupId || `BKP-${now.slice(0, 10).replace(/-/g, '')}-${suffix}`,
    exportDate: now,
    categories: params.categories,
    format: params.format,
    initiatedByName: params.initiatedByName,
    initiatedByUid: params.initiatedByUid,
    status: params.status,
    fileReference: params.fileReference,
    verificationStatus: params.verificationStatus,
    checksumSha256: params.checksumSha256,
    totalRecords: params.totalRecords,
    schemaVersion: params.schemaVersion || BACKUP_SCHEMA_VERSION,
    encryptionStatus:
      params.encryptionStatus || 'Unencrypted (SHA-256 Integrity Verified Only)',
    ...(params.knownOmissions ? { knownOmissions: params.knownOmissions } : {}),
    ...(params.warnings ? { warnings: params.warnings } : {}),
    ...(params.notes ? { notes: params.notes } : {}),
  };
}

// ============================================================================
// SAFE RECOVERY VERIFICATION MODE (FICTIONAL TEST DATA ONLY — ZERO PROD WRITES)
// ============================================================================

export interface RecoveryVerificationCheckResult {
  name: string;
  passed: boolean;
  details: string;
}

export interface RecoveryVerificationReport {
  runId: string;
  executedAt: string;
  overallPassed: boolean;
  checks: RecoveryVerificationCheckResult[];
  syntheticBundleId: string;
  syntheticChecksumSha256: string;
  syntheticRecordCount: number;
  notes: string;
}

export async function runRecoveryVerificationSuite(): Promise<RecoveryVerificationReport> {
  const runId = `VER-${Date.now().toString(36).toUpperCase()}`;
  const executedAt = new Date().toISOString();
  const checks: RecoveryVerificationCheckResult[] = [];

  // Build clean fictional clinical, pharmacy, finance, document metadata & audit dataset
  const fictionalDatasets: Partial<Record<BackupCategory, unknown[]>> = {
    patients: [
      {
        id: 'ver-pat-1',
        patientId: 'SC-TEST-9001',
        name: 'Fictional Patient Alpha',
        age: 35,
        gender: 'Female',
        phone: '9000000001',
        status: 'Active',
        password: 'should-be-stripped-secret',
      },
      {
        id: 'ver-pat-2',
        patientId: 'SC-TEST-9002',
        name: 'Fictional Patient Beta',
        age: 42,
        gender: 'Male',
        phone: '9000000002',
        status: 'Active',
      },
    ],
    consultations: [
      {
        id: 'ver-con-1',
        patientId: 'ver-pat-1',
        patientName: 'Fictional Patient Alpha',
        doctorName: 'Dr. Test Physician',
        date: '2026-03-01',
        diagnosis: 'Test Viral Upper Respiratory Check',
        prescriptionStatus: 'Approved',
      },
    ],
    medicines: [
      {
        id: 'ver-med-1',
        name: 'Test Paracetamol 500mg',
        batchNumber: 'VER-B01',
        stock: 50,
      },
    ],
    medicineBatches: [
      {
        id: 'ver-bat-1',
        medicineId: 'ver-med-1',
        batchNumber: 'VER-B01',
        expiryDate: '2027-12-31',
        stock: 50,
      },
    ],
    invoices: [
      {
        id: 'ver-inv-1',
        invoiceNumber: 'INV-VER-9001',
        patientId: 'ver-pat-1',
        grandTotal: 500,
        paymentStatus: 'Paid',
      },
    ],
    payments: [
      {
        id: 'ver-pay-1',
        invoiceId: 'ver-inv-1',
        amount: 500,
        paymentMode: 'Cash',
        idToken: 'fake-token-must-strip',
      },
    ],
    patientDocuments: [
      {
        id: 'ver-doc-1',
        patientId: 'ver-pat-1',
        patientName: 'Fictional Patient Alpha',
        category: 'Laboratory Report',
        storageObjectKey: 'clinics/test/patients/ver-pat-1/documents/ver-doc-1_test.pdf',
        sha256Checksum: 'e'.repeat(64),
        accessClassification: 'Clinical Staff Only',
        status: 'Active',
        patientApproved: false,
      },
    ],
    auditLogs: [
      {
        id: 'ver-aud-1',
        timestamp: executedAt,
        action: 'VERIFICATION_SYNTHETIC_SEED',
        module: 'Settings',
        details: 'Synthetic audit log entry for verification only',
      },
    ],
    settings: [
      {
        id: 'clinicSettings-general',
        name: 'SmartCare Verification Sandbox Clinic',
        updatedAt: '2026-03-10T10:00:00Z',
      },
    ],
  };

  const categories: BackupCategory[] = [
    'patients',
    'consultations',
    'medicines',
    'medicineBatches',
    'invoices',
    'payments',
    'patientDocuments',
    'auditLogs',
    'settings',
  ];

  const { bundle, manifest, jsonString, totalRecords } = await buildSanitizedBackupBundle({
    clinicId: 'smartcare-verification-sandbox',
    timezone: 'Asia/Kolkata',
    actorName: 'Admin Recovery Verifier',
    actorUid: 'verifier-admin',
    actorRole: 'Admin',
    categories,
    datasets: fictionalDatasets,
  });

  // Check 1: Manifest completeness & honest unencrypted disclosure
  const manifestValid =
    Boolean(manifest.backupId) &&
    manifest.schemaVersion === BACKUP_SCHEMA_VERSION &&
    manifest.encryptionImplemented === false &&
    manifest.collectionsIncluded.includes('patientDocuments') &&
    manifest.knownOmissions.length >= 3;
  checks.push({
    name: 'Manifest Completeness & Encryption Honesty Check',
    passed: manifestValid,
    details: manifestValid
      ? `Manifest ${manifest.backupId} recorded ${manifest.totalRecords} fictional records across ${manifest.collectionsIncluded.length} collections (encryptionImplemented=false honestly declared).`
      : 'Manifest missing required fields or encryption disclosure.',
  });

  // Check 2: Secret & credential redaction
  const secretStripped =
    !jsonString.includes('should-be-stripped-secret') &&
    !jsonString.includes('fake-token-must-strip');
  checks.push({
    name: 'Credential & Secret Redaction Check',
    passed: secretStripped,
    details: secretStripped
      ? 'Injected test password and idToken fields were stripped before export.'
      : 'Sensitive test token leaked into export payload!',
  });

  // Check 3: Clean restore validation & preview accuracy against simulated partial DB
  const simulatedIndex: RestoreExistingIndex = {
    existingIdsByCategory: {
      patients: new Set(['ver-pat-1']),
      settings: new Set(['clinicSettings-general']),
      auditLogs: new Set(['ver-aud-1']),
    },
    existingTimestampsByCategory: {
      settings: {
        'clinicSettings-general': '2026-03-01T00:00:00Z',
      },
    },
    existingPatients: [{ id: 'ver-pat-1', patientId: 'SC-TEST-9001' }],
  };
  const validPreview = await validateRestoreBackupJson(jsonString, simulatedIndex);
  const previewOk =
    validPreview.valid &&
    validPreview.checksumMatched &&
    validPreview.createCount === 6 && // ver-pat-2, ver-con-1, ver-med-1, ver-bat-1, ver-inv-1, ver-doc-1 (ver-pay-1) -> wait: pat2(1),con1(2),med1(3),bat1(4),inv1(5),pay1(6),doc1(7) = 7 creates!
    validPreview.updateCount === 1 && // newer settings record
    validPreview.skipCount === 2; // ver-pat-1 & ver-aud-1 preserved
  const actualCreates = validPreview.createCount;
  checks.push({
    name: 'SHA-256 Validation & Partial Restore Preview Accuracy',
    passed:
      validPreview.valid &&
      validPreview.checksumMatched &&
      actualCreates === 7 &&
      validPreview.updateCount === 1 &&
      validPreview.skipCount === 2,
    details: `Checksum matched=${validPreview.checksumMatched}; preview computed ${actualCreates} creates, ${validPreview.updateCount} safe setting updates, ${validPreview.skipCount} protected/duplicate skips.`,
  });

  // Check 4: Corrupted / tampered backup rejection
  const tamperedJson = jsonString.replace('Fictional Patient Beta', 'Tampered Patient Beta');
  const tamperedReport = await validateRestoreBackupJson(tamperedJson, simulatedIndex);
  const tamperRejected = !tamperedReport.valid && !tamperedReport.checksumMatched;
  checks.push({
    name: 'Corrupted / Tampered Checksum Rejection',
    passed: tamperRejected,
    details: tamperRejected
      ? 'Single-character modification caused SHA-256 mismatch and rejected restore.'
      : 'Tampered JSON was erroneously accepted!',
  });

  // Check 5: Missing referential integrity detection
  const brokenRefDatasets = {
    ...fictionalDatasets,
    invoices: [
      {
        id: 'ver-inv-orphan',
        invoiceNumber: 'INV-ORPHAN',
        patientId: 'missing-pat-999',
        grandTotal: 200,
        paymentStatus: 'Pending',
      },
    ],
  };
  const brokenBundle = await buildSanitizedBackupBundle({
    clinicId: 'smartcare-verification-sandbox',
    timezone: 'Asia/Kolkata',
    actorName: 'Admin Recovery Verifier',
    actorUid: 'verifier-admin',
    actorRole: 'Admin',
    categories: ['patients', 'invoices'],
    datasets: brokenRefDatasets,
  });
  const refCheckReport = await validateRestoreBackupJson(brokenBundle.jsonString, {});
  const orphanCaught =
    !refCheckReport.valid &&
    refCheckReport.errors.some((e) => e.includes('Referential integrity error'));
  checks.push({
    name: 'Missing Patient Reference Detection',
    passed: orphanCaught,
    details: orphanCaught
      ? 'Orphan invoice referencing nonexistent patientId was caught and rejected.'
      : 'Orphan reference was not flagged.',
  });

  // Suppress unused variable lint if previewOk differed
  void previewOk;

  const overallPassed = checks.every((c) => c.passed);
  return {
    runId,
    executedAt,
    overallPassed,
    checks,
    syntheticBundleId: bundle.backupId || manifest.backupId,
    syntheticChecksumSha256: bundle.checksumSha256,
    syntheticRecordCount: totalRecords,
    notes:
      'Safe verification executed 100% in memory with fictional test records. Zero production Firestore collections were modified or deleted.',
  };
}
