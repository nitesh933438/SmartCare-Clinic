import {
  BackupCategory,
  BackupFileFormat,
  BackupRecord,
  StaffRole,
} from '../types/clinic';

export const BACKUP_SCHEMA_VERSION = 'smartcare-backup-v1';

export const ALL_BACKUP_CATEGORIES: Array<{
  id: BackupCategory;
  label: string;
  description: string;
}> = [
  { id: 'patients', label: 'Patients', description: 'Registered patient profiles' },
  { id: 'visits', label: 'Visits & Clinical Notes', description: 'Patient encounter summaries' },
  { id: 'appointments', label: 'Appointments', description: 'OPD tokens and schedules' },
  { id: 'consultations', label: 'Consultations', description: 'Vitals and diagnosis records' },
  { id: 'prescriptions', label: 'Prescriptions', description: 'Digital Rx medication orders' },
  { id: 'medicines', label: 'Medicines Catalogue', description: 'Drug catalogue & pricing' },
  { id: 'medicineBatches', label: 'Medicine Batches', description: 'Lot-level pharmacy batches' },
  { id: 'stockMovements', label: 'Stock Movements', description: 'Dispense & adjustment logs' },
  { id: 'invoices', label: 'Invoices', description: 'Consultation & pharmacy tax bills' },
  { id: 'payments', label: 'Payments', description: 'Collected payment receipts' },
  { id: 'refunds', label: 'Refunds', description: 'Approved credit notes & refunds' },
  { id: 'suppliers', label: 'Suppliers', description: 'Distributor profiles' },
  { id: 'purchases', label: 'Purchases & GRN', description: 'POs, receipts, purchase invoices & returns' },
  { id: 'expenses', label: 'Expenses & Approvals', description: 'Clinic expenses & approval trail' },
  { id: 'staff', label: 'Staff Records', description: 'Directory profiles (passwords/tokens excluded)' },
  { id: 'auditLogs', label: 'Audit Logs', description: 'Sanitized compliance activity trail' },
  { id: 'settings', label: 'Clinic Settings', description: 'Facility profile, doctors & departments' },
];

const FORBIDDEN_BACKUP_KEYS = new Set([
  'password',
  'passcode',
  'token',
  'idtoken',
  'accesstoken',
  'refreshtoken',
  'secret',
  'apikey',
  'privatekey',
  'serviceaccount',
  'credential',
  'credentials',
  'pin',
  'cvv',
  'cardnumber',
  'upipin',
]);

export function sanitizeBackupValue(input: unknown): unknown {
  if (input === null || input === undefined) return input;
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeBackupValue(item));
  }
  if (typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      if (FORBIDDEN_BACKUP_KEYS.has(key.toLowerCase())) {
        continue;
      }
      out[key] = sanitizeBackupValue(val);
    }
    return out;
  }
  return input;
}

export async function computeSha256Hex(payload: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(payload);
    const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback hash in environments without Web Crypto subtle
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export interface BackupBundlePayload {
  schemaVersion: string;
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
  records: Partial<Record<BackupCategory, unknown[]>>;
}

export function assertBackupExportAuthorized(role: StaffRole | undefined): void {
  if (role !== 'Admin') {
    throw new Error('Access denied: only an active Clinic Admin can export or inspect clinic backups.');
  }
}

export async function buildSanitizedBackupBundle(params: {
  clinicId: string;
  timezone: string;
  actorName: string;
  actorUid: string;
  actorRole: StaffRole;
  categories: BackupCategory[];
  datasets: Partial<Record<BackupCategory, unknown[]>>;
}): Promise<{
  bundle: BackupBundlePayload;
  jsonString: string;
  totalRecords: number;
}> {
  assertBackupExportAuthorized(params.actorRole);

  if (params.categories.length === 0) {
    throw new Error('Select at least one data category to export.');
  }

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
    schemaVersion: BACKUP_SCHEMA_VERSION,
    clinicId: params.clinicId,
    categories: params.categories,
    records: sanitizedRecords,
  });

  const checksumSha256 = await computeSha256Hex(canonicalBody);

  const bundle: BackupBundlePayload = {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    clinicId: params.clinicId,
    exportedAt: new Date().toISOString(),
    timezone: params.timezone,
    initiatedBy: {
      name: params.actorName,
      uid: params.actorUid,
      role: params.actorRole,
    },
    categories: params.categories,
    recordCounts,
    checksumSha256,
    records: sanitizedRecords,
  };

  return {
    bundle,
    jsonString: JSON.stringify(bundle, null, 2),
    totalRecords,
  };
}

export function convertDatasetsToCsv(
  categories: BackupCategory[],
  datasets: Partial<Record<BackupCategory, unknown[]>>
): { csvString: string; totalRecords: number } {
  const escapeCell = (val: unknown) => {
    if (val === null || val === undefined) return '""';
    const raw = typeof val === 'object' ? JSON.stringify(val) : String(val);
    return `"${raw.replace(/"/g, '""')}"`;
  };

  const lines: string[] = [];
  let totalRecords = 0;

  for (const cat of categories) {
    const rawList = (datasets[cat] || []).map((r) => sanitizeBackupValue(r) as Record<string, unknown>);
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

export interface RestoreValidationReport {
  valid: boolean;
  checksumMatched: boolean;
  schemaVersion: string;
  categoriesFound: BackupCategory[];
  totalRecordsInFile: number;
  newNonDuplicateCount: number;
  duplicateIdsCount: number;
  categorySummary: Array<{
    category: BackupCategory;
    incomingCount: number;
    duplicateCount: number;
    newCount: number;
  }>;
  errors: string[];
  parsedBundle?: BackupBundlePayload;
}

export async function validateRestoreBackupJson(
  rawJsonText: string,
  existingIdsByCategory: Partial<Record<BackupCategory, Set<string>>>
): Promise<RestoreValidationReport> {
  const errors: string[] = [];
  let parsed: any;
  try {
    parsed = JSON.parse(rawJsonText);
  } catch {
    return {
      valid: false,
      checksumMatched: false,
      schemaVersion: 'unknown',
      categoriesFound: [],
      totalRecordsInFile: 0,
      newNonDuplicateCount: 0,
      duplicateIdsCount: 0,
      categorySummary: [],
      errors: ['Invalid JSON syntax. Please select a valid SmartCare backup JSON file.'],
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    errors.push('Backup payload must be a JSON object.');
  }
  if (parsed?.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    errors.push(`Unsupported or missing schemaVersion (expected '${BACKUP_SCHEMA_VERSION}').`);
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
    const canonicalBody = JSON.stringify({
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

  const categorySummary: RestoreValidationReport['categorySummary'] = [];
  let totalRecordsInFile = 0;
  let duplicateIdsCount = 0;
  let newNonDuplicateCount = 0;

  for (const cat of categoriesFound) {
    const arr = Array.isArray(parsed.records?.[cat]) ? parsed.records[cat] : [];
    const existingSet = existingIdsByCategory[cat] || new Set<string>();
    let dup = 0;
    let added = 0;
    for (const item of arr) {
      if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id.trim()) {
        errors.push(`Category '${cat}' contains a record missing a valid string 'id'.`);
        continue;
      }
      if (existingSet.has(item.id)) {
        dup += 1;
      } else {
        added += 1;
      }
    }
    totalRecordsInFile += arr.length;
    duplicateIdsCount += dup;
    newNonDuplicateCount += added;
    categorySummary.push({
      category: cat,
      incomingCount: arr.length,
      duplicateCount: dup,
      newCount: added,
    });
  }

  return {
    valid: errors.length === 0 && checksumMatched,
    checksumMatched,
    schemaVersion: String(parsed?.schemaVersion || 'unknown'),
    categoriesFound,
    totalRecordsInFile,
    newNonDuplicateCount,
    duplicateIdsCount,
    categorySummary,
    errors,
    parsedBundle: errors.length === 0 ? (parsed as BackupBundlePayload) : undefined,
  };
}

export function createBackupHistoryEntry(params: {
  categories: BackupCategory[];
  format: BackupFileFormat;
  initiatedByName: string;
  initiatedByUid: string;
  status: BackupRecord['status'];
  fileReference: string;
  verificationStatus: BackupRecord['verificationStatus'];
  checksumSha256: string;
  totalRecords: number;
  notes?: string;
}): BackupRecord {
  const now = new Date().toISOString();
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return {
    id: `bkp-${Date.now()}-${suffix}`,
    backupId: `BKP-${now.slice(0, 10).replace(/-/g, '')}-${suffix}`,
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
    ...(params.notes ? { notes: params.notes } : {}),
  };
}
