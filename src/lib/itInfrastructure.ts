import {
  ClinicAssetRecord,
  ItAssetCondition,
  ItDeviceAssignmentRecord,
  ItDeviceCategory,
  ItGovernancePolicyConfig,
  ItInfrastructureDashboardSummary,
  ItReminderDispatchLog,
  ItSupportStatusHistoryEntry,
  ItSupportTicketCategory,
  ItSupportTicketPriority,
  ItSupportTicketRecord,
  ItSupportTicketStatus,
  ItSupportWorkNote,
  SoftwareLicenseRecord,
  SoftwareLicenseRenewalStatus,
  SoftwareLicenseType,
  StaffMember,
  StaffRole,
} from '../types/clinic';
import { sanitizeAssetId } from './assetManagement';
import { canStaffAccessBranch, resolveRecordBranchId } from './branchIsolation';
import { toPaise } from './financeMath';
const getClinicToday = () => new Date().toISOString().split('T')[0];

export interface ItActorContext {
  uid: string;
  name: string;
  role: StaffRole;
  status?: StaffMember['status'] | 'active' | 'pending' | 'suspended' | 'rejected';
  branchId?: string;
  branchIds?: string[];
  itAuthorized?: boolean;
}

export const IT_DEVICE_CATEGORIES: ItDeviceCategory[] = [
  'Desktop / Laptop',
  'Printer / Scanner',
  'Network Equipment',
  'Power Backup / UPS',
  'CCTV & Access Control',
  'Tablet & Mobile',
  'Other IT Equipment',
];

export const IT_ASSET_CONDITIONS: ItAssetCondition[] = [
  'Excellent',
  'Good',
  'Fair',
  'Needs Attention',
  'Damaged',
];

export const SOFTWARE_LICENSE_TYPES: SoftwareLicenseType[] = [
  'Subscription',
  'Perpetual',
  'Device-Locked',
  'Concurrent Seat',
  'Cloud SaaS',
  'Antivirus / Security',
  'OS / Productivity',
];

export const IT_SUPPORT_CATEGORIES: ItSupportTicketCategory[] = [
  'Hardware & Workstation',
  'Printer & Peripheral',
  'Network & Wi-Fi',
  'Power & UPS',
  'CCTV & Access Control',
  'Software & License',
  'Clinic Terminal Access',
  'Other IT Issue',
];

export const IT_SUPPORT_PRIORITIES: ItSupportTicketPriority[] = [
  'Low',
  'Medium',
  'High',
  'Critical',
];

export const IT_SUPPORT_STATUSES: ItSupportTicketStatus[] = [
  'Open',
  'Assigned',
  'In Progress',
  'Waiting',
  'Resolved',
  'Closed',
];

export const DEFAULT_IT_REMINDER_INTERVALS_DAYS = [60, 30, 14, 7] as const;

export const IT_NO_AUTO_EXTERNAL_NOTIFICATION_NOTICE =
  'Internal clinic alerts only: SmartCare generates deduplicated in-app notifications and never transmits external emails or SMS without an explicitly configured integration.';

const CLINICAL_PII_PATTERNS: RegExp[] = [
  /\bpatient\s*(?:id|name|phone|record|visit)?\b/i,
  /\bdiagnosis\b/i,
  /\bchief\s*complaint\b/i,
  /\bmrn\b/i,
  /\bprescription\b/i,
  /\baadhaar\b/i,
  /\bpan\s*card\b/i,
  /\bssn\b/i,
  /\bsc-\d{4}-\d{3,}/i,
];

const SECRET_LIKE_FIELD_PATTERNS: RegExp[] = [
  /\bpassword\b/i,
  /\bsecret[_\s-]*key\b/i,
  /\bprivate[_\s-]*key\b/i,
  /\bbearer\s+[a-z0-9._-]{12,}/i,
  /\bAIza[0-9A-Za-z_-]{20,}/,
  /\bsk-[0-9A-Za-z]{16,}/,
];

export function assertActiveItActor(actor?: ItActorContext | null): void {
  if (!actor || !actor.uid) {
    throw new Error('Authentication required for Clinic IT Infrastructure operations.');
  }
  if (actor.status && actor.status !== 'active') {
    throw new Error('Access denied: only active clinic staff accounts may perform IT operations.');
  }
}

export function canRoleManageItOperations(actor?: ItActorContext | null): boolean {
  if (!actor) return false;
  if (actor.status && actor.status !== 'active') return false;
  return actor.role === 'Admin' || Boolean(actor.itAuthorized);
}

export function canRoleAdministerItGovernance(actor?: ItActorContext | null): boolean {
  if (!actor) return false;
  if (actor.status && actor.status !== 'active') return false;
  return actor.role === 'Admin';
}

export function assertItOperationsAccess(
  actor: ItActorContext,
  targetBranchId?: string
): string {
  assertActiveItActor(actor);
  if (!canRoleManageItOperations(actor)) {
    throw new Error(
      'Access denied: only Admin or Admin-authorized IT staff may manage IT assets, assignments, or license inventory.'
    );
  }
  const branchId = resolveRecordBranchId(targetBranchId || actor.branchId);
  if (!canStaffAccessBranch(actor, branchId)) {
    throw new Error(
      `Branch isolation denied: ${actor.name} cannot access IT resources in branch "${branchId}".`
    );
  }
  return branchId;
}

export function assertAdminItGovernanceAccess(
  actor: ItActorContext,
  targetBranchId?: string
): string {
  assertActiveItActor(actor);
  if (!canRoleAdministerItGovernance(actor)) {
    throw new Error(
      'Access denied: only an active Clinic Admin may verify software licenses, configure IT policies, acknowledge expiry alerts, or retire assets.'
    );
  }
  const branchId = resolveRecordBranchId(targetBranchId || actor.branchId);
  if (!canStaffAccessBranch(actor, branchId)) {
    throw new Error(
      `Branch isolation denied: ${actor.name} cannot administer IT governance for branch "${branchId}".`
    );
  }
  return branchId;
}

export function assertNoClinicalPiiInItText(
  text: string | undefined,
  fieldLabel = 'Field'
): string {
  const clean = String(text || '').replace(/[\r\n]+/g, ' ').trim();
  if (!clean) return '';
  if (CLINICAL_PII_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Privacy safeguard: "${fieldLabel}" must not contain patient identifiers or clinical health details.`
    );
  }
  if (SECRET_LIKE_FIELD_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Security safeguard: "${fieldLabel}" must not store raw passwords, API keys, or credentials.`
    );
  }
  return clean;
}

export function isItClinicAsset(asset: ClinicAssetRecord): boolean {
  return Boolean(asset.isItAsset || asset.category === 'IT & Computing' || asset.itDeviceCategory);
}

/**
 * Masks any user-supplied license key/serial so plaintext keys are NEVER stored
 * or displayed directly inside ordinary Firestore documents.
 */
export function maskLicenseKey(rawKey: string): string {
  const cleaned = String(rawKey || '').trim().replace(/\s+/g, '');
  if (!cleaned) {
    throw new Error('License key or vendor entitlement reference is required.');
  }
  if (cleaned.length <= 4) {
    return `****-${cleaned.toUpperCase()}`;
  }
  const tail = cleaned.slice(-4).toUpperCase();
  const hasDashes = cleaned.includes('-');
  if (hasDashes) {
    const parts = cleaned.split('-').filter(Boolean);
    if (parts.length >= 2) {
      const maskedParts = parts.slice(0, -1).map((p) => '*'.repeat(Math.max(4, p.length)));
      const last = parts[parts.length - 1];
      const lastMasked =
        last.length > 4
          ? `${'*'.repeat(last.length - 4)}${last.slice(-4).toUpperCase()}`
          : last.toUpperCase();
      return [...maskedParts, lastMasked].join('-');
    }
  }
  return `****-****-****-${tail}`;
}

/**
 * Computes a deterministic SHA-256 fingerprint using Web Crypto when available,
 * with a synchronous fallback hash for non-async/test contexts when needed.
 */
export async function computeLicenseKeyFingerprintSha256(rawKey: string): Promise<string> {
  const normalized = String(rawKey || '').trim();
  if (!normalized) return '';
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    const bytes = new TextEncoder().encode(`smartcare-it-lic:${normalized}`);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic 64-hex fallback ONLY when Web Crypto subtle is unavailable
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
  }
  return (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).repeat(4);
}

/**
 * Projects a software license strictly according to the caller's role & branch.
 * - Unauthorized non-Admin/non-IT staff receive redacted placeholder fields only.
 * - Authorized IT staff see masked key but NOT Admin-only key fingerprint or vault pointer.
 * - Admin sees masked key, SHA-256 fingerprint (for verification), and vault pointer.
 */
export function projectSoftwareLicenseForActor(
  license: SoftwareLicenseRecord,
  actor?: ItActorContext | null
): SoftwareLicenseRecord {
  if (!actor || (actor.status && actor.status !== 'active')) {
    return {
      ...license,
      maskedLicenseKey: '[RESTRICTED]',
      keyFingerprintSha256: undefined,
      vaultStorageReference: undefined,
      notes: undefined,
    };
  }
  if (!canStaffAccessBranch(actor, license.branchId)) {
    return {
      ...license,
      maskedLicenseKey: '[RESTRICTED]',
      keyFingerprintSha256: undefined,
      vaultStorageReference: undefined,
      notes: undefined,
    };
  }
  if (actor.role === 'Admin') {
    return license;
  }
  if (actor.itAuthorized) {
    return {
      ...license,
      keyFingerprintSha256: undefined,
      vaultStorageReference: undefined,
    };
  }
  return {
    ...license,
    maskedLicenseKey: '[RESTRICTED]',
    keyFingerprintSha256: undefined,
    vaultStorageReference: undefined,
    notes: undefined,
  };
}

export function filterVisibleSoftwareLicenses(
  licenses: SoftwareLicenseRecord[],
  actor?: ItActorContext | null
): SoftwareLicenseRecord[] {
  if (!actor || (actor.status && actor.status !== 'active')) return [];
  if (!canRoleManageItOperations(actor)) {
    return [];
  }
  return licenses
    .filter((lic) => canStaffAccessBranch(actor, lic.branchId))
    .map((lic) => projectSoftwareLicenseForActor(lic, actor));
}

export function generateItAssetCode(existingAssets: ClinicAssetRecord[] = []): string {
  const year = new Date().getFullYear();
  const prefix = `IT-${year}-`;
  let maxSeq = 0;
  for (const a of existingAssets) {
    if (a.assetCode?.startsWith(prefix)) {
      const n = parseInt(a.assetCode.slice(prefix.length), 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export function generateSoftwareLicenseCode(existing: SoftwareLicenseRecord[] = []): string {
  const year = new Date().getFullYear();
  const prefix = `LIC-${year}-`;
  let maxSeq = 0;
  for (const l of existing) {
    if (l.licenseCode?.startsWith(prefix)) {
      const n = parseInt(l.licenseCode.slice(prefix.length), 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export function generateItSupportTicketCode(existing: ItSupportTicketRecord[] = []): string {
  const year = new Date().getFullYear();
  const prefix = `ITS-${year}-`;
  let maxSeq = 0;
  for (const t of existing) {
    if (t.ticketCode?.startsWith(prefix)) {
      const n = parseInt(t.ticketCode.slice(prefix.length), 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export function generateItAssignmentCode(existing: ItDeviceAssignmentRecord[] = []): string {
  const year = new Date().getFullYear();
  const prefix = `ASN-${year}-`;
  let maxSeq = 0;
  for (const a of existing) {
    if (a.assignmentCode?.startsWith(prefix)) {
      const n = parseInt(a.assignmentCode.slice(prefix.length), 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

// ============================================================================
// 1. IT ASSET REGISTER (REUSES PHASE 59 ClinicAssetRecord)
// ============================================================================

export function registerItClinicAsset(params: {
  actor: ItActorContext;
  assetCode?: string;
  name: string;
  itDeviceCategory: ItDeviceCategory;
  manufacturer: string;
  model: string;
  serialNumber?: string;
  branchId: string;
  department: string;
  installationLocation?: string;
  purchaseDate: string;
  purchaseCostRupees: number;
  supplierName?: string;
  warrantyStartDate: string;
  warrantyEndDate: string;
  warrantyProvider?: string;
  assetCondition?: ItAssetCondition;
  notes?: string;
  existingAssets?: ClinicAssetRecord[];
  nowIso?: string;
}): ClinicAssetRecord {
  const verifiedBranchId = assertItOperationsAccess(params.actor, params.branchId);
  const existingAssets = params.existingAssets || [];

  const cleanCode = (params.assetCode || generateItAssetCode(existingAssets)).trim();
  const cleanName = assertNoClinicalPiiInItText(params.name, 'Asset Name');
  if (!cleanCode || !cleanName) {
    throw new Error('Asset code and asset name are required.');
  }
  const duplicateCode = existingAssets.some(
    (a) => a.assetCode.trim().toLowerCase() === cleanCode.toLowerCase()
  );
  if (duplicateCode) {
    throw new Error(`Duplicate IT asset blocked: asset code "${cleanCode}" already exists.`);
  }

  const cleanSerial = params.serialNumber?.trim();
  if (
    cleanSerial &&
    existingAssets.some(
      (a) => a.serialNumber && a.serialNumber.trim().toLowerCase() === cleanSerial.toLowerCase()
    )
  ) {
    throw new Error(`Duplicate IT asset blocked: serial number "${cleanSerial}" already exists.`);
  }

  if (!params.manufacturer.trim() || !params.model.trim()) {
    throw new Error('Manufacturer and model are required for IT asset registration.');
  }
  if (!params.department.trim()) {
    throw new Error('Department is required for IT asset registration.');
  }
  if (!params.purchaseDate || !params.warrantyStartDate || !params.warrantyEndDate) {
    throw new Error('Purchase date and warranty start/end dates are required.');
  }
  if (params.warrantyEndDate < params.warrantyStartDate) {
    throw new Error('Warranty end date cannot precede warranty start date.');
  }

  const cleanNotes = params.notes ? assertNoClinicalPiiInItText(params.notes, 'Asset Notes') : undefined;
  const cleanLocation = params.installationLocation
    ? assertNoClinicalPiiInItText(params.installationLocation, 'Installation Location')
    : undefined;

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    id: sanitizeAssetId(`ast_it_${cleanCode}_${Date.now()}`),
    assetCode: cleanCode.slice(0, 64),
    name: cleanName.slice(0, 128),
    category: 'IT & Computing',
    isItAsset: true,
    itDeviceCategory: params.itDeviceCategory,
    manufacturer: params.manufacturer.trim().slice(0, 128),
    model: params.model.trim().slice(0, 128),
    ...(cleanSerial ? { serialNumber: cleanSerial.slice(0, 64) } : {}),
    branchId: verifiedBranchId,
    department: params.department.trim().slice(0, 64),
    ...(cleanLocation ? { installationLocation: cleanLocation.slice(0, 160) } : {}),
    purchaseDate: params.purchaseDate,
    purchaseCostPaise: Math.max(0, toPaise(params.purchaseCostRupees)),
    ...(params.supplierName ? { supplierName: params.supplierName.trim().slice(0, 128) } : {}),
    warrantyStartDate: params.warrantyStartDate,
    warrantyEndDate: params.warrantyEndDate,
    ...(params.warrantyProvider
      ? { warrantyProvider: params.warrantyProvider.trim().slice(0, 128) }
      : {}),
    operationalStatus: 'Active',
    assetCondition: params.assetCondition || 'Good',
    requiresCalibration: false,
    warrantyRenewalHistory: [],
    ...(cleanNotes ? { notes: cleanNotes.slice(0, 500) } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function updateItClinicAsset(params: {
  actor: ItActorContext;
  existing: ClinicAssetRecord;
  updates: {
    name?: string;
    itDeviceCategory?: ItDeviceCategory;
    department?: string;
    installationLocation?: string;
    assetCondition?: ItAssetCondition;
    operationalStatus?: ClinicAssetRecord['operationalStatus'];
    warrantyProvider?: string;
    notes?: string;
    retirementReason?: string;
  };
  nowIso?: string;
}): ClinicAssetRecord {
  assertItOperationsAccess(params.actor, params.existing.branchId);
  if (!isItClinicAsset(params.existing)) {
    throw new Error('Selected clinic asset is not categorized as an IT asset.');
  }

  const nextStatus = params.updates.operationalStatus ?? params.existing.operationalStatus;
  if (
    (nextStatus === 'Retired' || nextStatus === 'Disposed') &&
    nextStatus !== params.existing.operationalStatus
  ) {
    if (params.actor.role !== 'Admin') {
      throw new Error('Access denied: only Admin can retire or dispose IT equipment.');
    }
    if (!params.updates.retirementReason || params.updates.retirementReason.trim().length < 5) {
      throw new Error('Retiring or disposing an IT asset requires an explicit reason.');
    }
  }

  const nextName = params.updates.name
    ? assertNoClinicalPiiInItText(params.updates.name, 'Asset Name').slice(0, 128)
    : params.existing.name;
  const nextLocation =
    params.updates.installationLocation !== undefined
      ? assertNoClinicalPiiInItText(params.updates.installationLocation, 'Installation Location').slice(0, 160)
      : params.existing.installationLocation;
  const nextNotes =
    params.updates.notes !== undefined
      ? assertNoClinicalPiiInItText(params.updates.notes, 'Asset Notes').slice(0, 500)
      : params.existing.notes;

  return {
    ...params.existing,
    isItAsset: true,
    category: 'IT & Computing',
    name: nextName,
    itDeviceCategory: params.updates.itDeviceCategory || params.existing.itDeviceCategory,
    department: params.updates.department?.trim().slice(0, 64) || params.existing.department,
    ...(nextLocation ? { installationLocation: nextLocation } : {}),
    assetCondition: params.updates.assetCondition || params.existing.assetCondition || 'Good',
    operationalStatus: nextStatus,
    ...(params.updates.warrantyProvider !== undefined
      ? { warrantyProvider: params.updates.warrantyProvider.trim().slice(0, 128) }
      : {}),
    ...(nextNotes ? { notes: nextNotes } : {}),
    updatedAt: params.nowIso || new Date().toISOString(),
  };
}

// ============================================================================
// 2. SOFTWARE & LICENSE REGISTER
// ============================================================================

export function evaluateDateExpiryState(
  expiryDate: string,
  todayStr: string,
  reminderIntervalsDays: number[] = [...DEFAULT_IT_REMINDER_INTERVALS_DAYS]
): {
  daysRemaining: number;
  isExpired: boolean;
  isExpiringSoon: boolean;
  matchedThresholdDays: number | null;
} {
  const expMs = new Date(`${expiryDate}T00:00:00Z`).getTime();
  const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();
  if (!Number.isFinite(expMs) || !Number.isFinite(todayMs)) {
    return { daysRemaining: 0, isExpired: false, isExpiringSoon: false, matchedThresholdDays: null };
  }
  const daysRemaining = Math.floor((expMs - todayMs) / 86400000);
  if (daysRemaining < 0) {
    return { daysRemaining, isExpired: true, isExpiringSoon: false, matchedThresholdDays: null };
  }
  const sortedAsc = [...reminderIntervalsDays].filter((d) => d > 0).sort((a, b) => a - b);
  const maxWindow = sortedAsc.length > 0 ? sortedAsc[sortedAsc.length - 1] : 60;
  const matched = sortedAsc.find((threshold) => daysRemaining <= threshold) ?? null;
  return {
    daysRemaining,
    isExpired: false,
    isExpiringSoon: daysRemaining <= maxWindow,
    matchedThresholdDays: matched,
  };
}

export function deriveLicenseRenewalStatus(
  license: Pick<SoftwareLicenseRecord, 'expiryDate' | 'renewalStatus'>,
  todayStr: string,
  reminderIntervalsDays: number[] = [...DEFAULT_IT_REMINDER_INTERVALS_DAYS]
): SoftwareLicenseRenewalStatus {
  if (license.renewalStatus === 'Cancelled') return 'Cancelled';
  const evalRes = evaluateDateExpiryState(license.expiryDate, todayStr, reminderIntervalsDays);
  if (evalRes.isExpired) return 'Expired';
  if (evalRes.isExpiringSoon) return 'Expiring Soon';
  return license.renewalStatus === 'Renewed' ? 'Renewed' : 'Active';
}

export function createSoftwareLicenseRecord(params: {
  actor: ItActorContext;
  licenseCode?: string;
  softwareName: string;
  vendorName: string;
  licenseType: SoftwareLicenseType;
  rawLicenseKey: string;
  keyFingerprintSha256?: string;
  vaultStorageReference?: string;
  permittedSeats: number;
  assignedAssets?: ClinicAssetRecord[];
  assignedDepartments: string[];
  branchId: string;
  startDate: string;
  expiryDate: string;
  renewalCostRupees: number;
  notes?: string;
  existingLicenses?: SoftwareLicenseRecord[];
  todayStr?: string;
  nowIso?: string;
  idempotencyKey?: string;
}): SoftwareLicenseRecord {
  const verifiedBranchId = assertItOperationsAccess(params.actor, params.branchId);
  const existingLicenses = params.existingLicenses || [];

  const cleanSoftware = assertNoClinicalPiiInItText(params.softwareName, 'Software Name');
  const cleanVendor = assertNoClinicalPiiInItText(params.vendorName, 'Vendor Name');
  if (!cleanSoftware || !cleanVendor) {
    throw new Error('Software name and vendor name are required.');
  }
  if (!Number.isInteger(params.permittedSeats) || params.permittedSeats < 1 || params.permittedSeats > 5000) {
    throw new Error('Permitted users/devices count must be a whole number between 1 and 5000.');
  }
  if (!params.startDate || !params.expiryDate) {
    throw new Error('License start and expiry dates are required.');
  }
  if (params.expiryDate < params.startDate) {
    throw new Error('License expiry date cannot precede purchase/start date.');
  }

  const assignedAssets = params.assignedAssets || [];
  for (const a of assignedAssets) {
    if (a.branchId !== verifiedBranchId) {
      throw new Error(`Branch mismatch: asset ${a.assetCode} belongs to branch ${a.branchId}, not ${verifiedBranchId}.`);
    }
  }
  if (assignedAssets.length > params.permittedSeats) {
    throw new Error(
      `Seat limit exceeded: ${assignedAssets.length} devices assigned exceeds permitted seats (${params.permittedSeats}).`
    );
  }

  const maskedKey = maskLicenseKey(params.rawLicenseKey);
  const vaultRef = params.vaultStorageReference
    ? assertNoClinicalPiiInItText(params.vaultStorageReference, 'Vault Storage Reference').slice(0, 160)
    : undefined;
  const cleanNotes = params.notes
    ? assertNoClinicalPiiInItText(params.notes, 'License Notes').slice(0, 500)
    : undefined;

  const cleanCode = (params.licenseCode || generateSoftwareLicenseCode(existingLicenses)).trim();
  if (existingLicenses.some((l) => l.licenseCode.toLowerCase() === cleanCode.toLowerCase())) {
    throw new Error(`Duplicate license blocked: license code "${cleanCode}" already exists.`);
  }
  if (
    params.idempotencyKey &&
    existingLicenses.some((l) => l.idempotencyKey === params.idempotencyKey)
  ) {
    throw new Error('Duplicate submission blocked for this software license entry.');
  }

  const today = params.todayStr || getClinicToday();
  const nowIso = params.nowIso || new Date().toISOString();
  const renewalStatus = deriveLicenseRenewalStatus(
    { expiryDate: params.expiryDate, renewalStatus: 'Active' },
    today
  );

  return {
    id: sanitizeAssetId(`lic_${cleanCode}_${Date.now()}`),
    licenseCode: cleanCode.slice(0, 64),
    softwareName: cleanSoftware.slice(0, 128),
    vendorName: cleanVendor.slice(0, 128),
    licenseType: params.licenseType,
    maskedLicenseKey: maskedKey,
    ...(params.keyFingerprintSha256 ? { keyFingerprintSha256: params.keyFingerprintSha256 } : {}),
    ...(vaultRef ? { vaultStorageReference: vaultRef } : {}),
    permittedSeats: params.permittedSeats,
    assignedAssetIds: assignedAssets.map((a) => a.id),
    assignedAssetCodes: assignedAssets.map((a) => a.assetCode),
    assignedDepartments: Array.from(
      new Set(params.assignedDepartments.map((d) => d.trim()).filter(Boolean))
    ).slice(0, 20),
    branchId: verifiedBranchId,
    startDate: params.startDate,
    expiryDate: params.expiryDate,
    renewalStatus,
    verificationStatus:
      params.actor.role === 'Admin' ? 'Verified' : 'Pending Admin Verification',
    ...(params.actor.role === 'Admin'
      ? {
          verifiedByUid: params.actor.uid,
          verifiedByName: params.actor.name,
          verifiedAt: nowIso,
        }
      : {}),
    renewalCostPaise: Math.max(0, toPaise(params.renewalCostRupees)),
    renewalHistory: [],
    acknowledgementHistory: [],
    ...(cleanNotes ? { notes: cleanNotes } : {}),
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
    updatedAt: nowIso,
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
  };
}

export function verifySoftwareLicenseByAdmin(params: {
  actor: ItActorContext;
  license: SoftwareLicenseRecord;
  outcome: 'Verified' | 'Needs Review';
  notes?: string;
  nowIso?: string;
}): SoftwareLicenseRecord {
  assertAdminItGovernanceAccess(params.actor, params.license.branchId);
  const nowIso = params.nowIso || new Date().toISOString();
  const cleanNote = params.notes
    ? assertNoClinicalPiiInItText(params.notes, 'Verification Note').slice(0, 400)
    : '';
  return {
    ...params.license,
    verificationStatus: params.outcome,
    verifiedByUid: params.actor.uid,
    verifiedByName: params.actor.name,
    verifiedAt: nowIso,
    acknowledgementHistory: cleanNote
      ? [
          ...(params.license.acknowledgementHistory || []),
          {
            id: `ack_${Date.now()}`,
            acknowledgedByUid: params.actor.uid,
            acknowledgedByName: params.actor.name,
            acknowledgedAt: nowIso,
            statusAtAck: `Verification:${params.outcome}`,
            notes: cleanNote,
          },
        ]
      : params.license.acknowledgementHistory || [],
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
    updatedAt: nowIso,
  };
}

export function renewSoftwareLicense(params: {
  actor: ItActorContext;
  license: SoftwareLicenseRecord;
  newExpiryDate: string;
  newPermittedSeats?: number;
  renewalCostRupees: number;
  vendorReferenceNumber?: string;
  notes?: string;
  todayStr?: string;
  nowIso?: string;
}): SoftwareLicenseRecord {
  assertAdminItGovernanceAccess(params.actor, params.license.branchId);
  if (!params.newExpiryDate || params.newExpiryDate <= params.license.expiryDate) {
    throw new Error('New license expiry date must be strictly after the current expiry date.');
  }
  const nextSeats = params.newPermittedSeats ?? params.license.permittedSeats;
  if (!Number.isInteger(nextSeats) || nextSeats < params.license.assignedAssetIds.length) {
    throw new Error(
      `Permitted seats (${nextSeats}) cannot be fewer than currently assigned devices (${params.license.assignedAssetIds.length}).`
    );
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const today = params.todayStr || getClinicToday();
  const costPaise = Math.max(0, toPaise(params.renewalCostRupees));

  const historyEntry = {
    id: `ren_lic_${Date.now()}`,
    previousExpiryDate: params.license.expiryDate,
    newExpiryDate: params.newExpiryDate,
    previousPermittedSeats: params.license.permittedSeats,
    newPermittedSeats: nextSeats,
    renewalCostPaise: costPaise,
    ...(params.vendorReferenceNumber
      ? { vendorReferenceNumber: params.vendorReferenceNumber.trim().slice(0, 80) }
      : {}),
    ...(params.notes
      ? { notes: assertNoClinicalPiiInItText(params.notes, 'Renewal Notes').slice(0, 400) }
      : {}),
    recordedByUid: params.actor.uid,
    recordedByName: params.actor.name,
    recordedAt: nowIso,
  };

  return {
    ...params.license,
    expiryDate: params.newExpiryDate,
    permittedSeats: nextSeats,
    renewalCostPaise: costPaise,
    renewalStatus: deriveLicenseRenewalStatus(
      { expiryDate: params.newExpiryDate, renewalStatus: 'Renewed' },
      today
    ),
    renewalHistory: [...(params.license.renewalHistory || []), historyEntry],
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
    updatedAt: nowIso,
  };
}

export function acknowledgeSoftwareLicenseAlert(params: {
  actor: ItActorContext;
  license: SoftwareLicenseRecord;
  notes: string;
  nowIso?: string;
}): SoftwareLicenseRecord {
  assertAdminItGovernanceAccess(params.actor, params.license.branchId);
  const cleanNote = assertNoClinicalPiiInItText(params.notes, 'Acknowledgement Note');
  if (cleanNote.length < 5) {
    throw new Error('Acknowledgement requires an explanatory note (minimum 5 characters).');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...params.license,
    acknowledgementHistory: [
      ...(params.license.acknowledgementHistory || []),
      {
        id: `ack_${Date.now()}`,
        acknowledgedByUid: params.actor.uid,
        acknowledgedByName: params.actor.name,
        acknowledgedAt: nowIso,
        statusAtAck: params.license.renewalStatus,
        notes: cleanNote.slice(0, 400),
      },
    ],
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
    updatedAt: nowIso,
  };
}

export function renewItAssetWarranty(params: {
  actor: ItActorContext;
  asset: ClinicAssetRecord;
  newWarrantyEndDate: string;
  providerName?: string;
  costRupees: number;
  notes?: string;
  nowIso?: string;
}): ClinicAssetRecord {
  assertAdminItGovernanceAccess(params.actor, params.asset.branchId);
  if (!isItClinicAsset(params.asset)) {
    throw new Error('Warranty renewal in IT module applies only to IT equipment assets.');
  }
  if (!params.newWarrantyEndDate || params.newWarrantyEndDate <= params.asset.warrantyEndDate) {
    throw new Error('New warranty end date must be after the existing warranty expiry date.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const costPaise = Math.max(0, toPaise(params.costRupees));
  const entry = {
    id: `wren_${Date.now()}`,
    previousWarrantyEndDate: params.asset.warrantyEndDate,
    newWarrantyEndDate: params.newWarrantyEndDate,
    providerName: (params.providerName || params.asset.warrantyProvider || params.asset.manufacturer)
      .trim()
      .slice(0, 128),
    costPaise,
    ...(params.notes
      ? { notes: assertNoClinicalPiiInItText(params.notes, 'Warranty Renewal Notes').slice(0, 400) }
      : {}),
    recordedByUid: params.actor.uid,
    recordedByName: params.actor.name,
    recordedAt: nowIso,
  };

  return {
    ...params.asset,
    warrantyEndDate: params.newWarrantyEndDate,
    warrantyProvider: entry.providerName,
    warrantyRenewalHistory: [...(params.asset.warrantyRenewalHistory || []), entry],
    updatedAt: nowIso,
  };
}

export function acknowledgeAssetWarrantyAlert(params: {
  actor: ItActorContext;
  asset: ClinicAssetRecord;
  notes: string;
  nowIso?: string;
}): ClinicAssetRecord {
  assertAdminItGovernanceAccess(params.actor, params.asset.branchId);
  const cleanNote = assertNoClinicalPiiInItText(params.notes, 'Warranty Acknowledgement');
  if (cleanNote.length < 5) {
    throw new Error('Warranty acknowledgement requires an explanatory note (minimum 5 characters).');
  }
  return {
    ...params.asset,
    warrantyAcknowledgedByUid: params.actor.uid,
    warrantyAcknowledgedByName: params.actor.name,
    warrantyAcknowledgedAt: params.nowIso || new Date().toISOString(),
    warrantyAcknowledgeNotes: cleanNote.slice(0, 400),
    updatedAt: params.nowIso || new Date().toISOString(),
  };
}

// ============================================================================
// 3. GOVERNANCE POLICY & DUPLICATE-SAFE REMINDERS
// ============================================================================

export function resolveItPolicyForBranch(
  policies: ItGovernancePolicyConfig[],
  branchId: string
): ItGovernancePolicyConfig {
  const existing = policies.find((p) => p.branchId === branchId);
  if (existing) return existing;
  return {
    id: `it_policy_${branchId}`,
    branchId,
    reminderIntervalsDays: [...DEFAULT_IT_REMINDER_INTERVALS_DAYS],
    defaultTicketSlaHours: 24,
    updatedByUid: 'system',
    updatedByName: 'Default Policy',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

export function saveItGovernancePolicy(params: {
  actor: ItActorContext;
  branchId: string;
  reminderIntervalsDays: number[];
  defaultTicketSlaHours: number;
  nowIso?: string;
}): ItGovernancePolicyConfig {
  const verifiedBranch = assertAdminItGovernanceAccess(params.actor, params.branchId);
  const cleanedIntervals = Array.from(
    new Set(
      params.reminderIntervalsDays
        .map((n) => Math.floor(Number(n)))
        .filter((n) => Number.isFinite(n) && n >= 1 && n <= 365)
    )
  ).sort((a, b) => b - a);
  if (cleanedIntervals.length === 0) {
    throw new Error('At least one valid reminder interval (1–365 days) is required.');
  }
  const slaHours = Math.floor(Number(params.defaultTicketSlaHours));
  if (!Number.isFinite(slaHours) || slaHours < 1 || slaHours > 720) {
    throw new Error('Default IT support SLA must be between 1 and 720 hours.');
  }
  return {
    id: `it_policy_${verifiedBranch}`,
    branchId: verifiedBranch,
    reminderIntervalsDays: cleanedIntervals,
    defaultTicketSlaHours: slaHours,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
    updatedAt: params.nowIso || new Date().toISOString(),
  };
}

export interface PendingItReminderCandidate {
  targetType: 'Warranty' | 'License';
  targetId: string;
  targetCode: string;
  targetName: string;
  branchId: string;
  expiryDate: string;
  daysRemaining: number;
  thresholdDays: number;
  isExpired: boolean;
  dedupKey: string;
}

export function computeDuplicateSafeItReminders(params: {
  assets: ClinicAssetRecord[];
  licenses: SoftwareLicenseRecord[];
  policies: ItGovernancePolicyConfig[];
  existingLogs: ItReminderDispatchLog[];
  branchFilter?: string;
  todayStr?: string;
}): PendingItReminderCandidate[] {
  const today = params.todayStr || getClinicToday();
  const sentKeys = new Set(params.existingLogs.map((l) => l.dedupKey));
  const candidates: PendingItReminderCandidate[] = [];

  for (const asset of params.assets) {
    if (!isItClinicAsset(asset)) continue;
    if (asset.operationalStatus === 'Retired' || asset.operationalStatus === 'Disposed') continue;
    if (params.branchFilter && params.branchFilter !== 'ALL' && asset.branchId !== params.branchFilter) {
      continue;
    }
    const policy = resolveItPolicyForBranch(params.policies, asset.branchId);
    const evalRes = evaluateDateExpiryState(
      asset.warrantyEndDate,
      today,
      policy.reminderIntervalsDays
    );
    if (!evalRes.isExpired && evalRes.matchedThresholdDays === null) continue;
    const threshold = evalRes.isExpired ? 0 : (evalRes.matchedThresholdDays as number);
    const dedupKey = evalRes.isExpired
      ? `it_warranty_expired__${asset.id}__${asset.warrantyEndDate}`
      : `it_warranty_expiring__${asset.id}__${threshold}d__${asset.warrantyEndDate}`;
    if (sentKeys.has(dedupKey)) continue;
    candidates.push({
      targetType: 'Warranty',
      targetId: asset.id,
      targetCode: asset.assetCode,
      targetName: asset.name,
      branchId: asset.branchId,
      expiryDate: asset.warrantyEndDate,
      daysRemaining: evalRes.daysRemaining,
      thresholdDays: threshold,
      isExpired: evalRes.isExpired,
      dedupKey,
    });
  }

  for (const lic of params.licenses) {
    if (lic.renewalStatus === 'Cancelled') continue;
    if (params.branchFilter && params.branchFilter !== 'ALL' && lic.branchId !== params.branchFilter) {
      continue;
    }
    const policy = resolveItPolicyForBranch(params.policies, lic.branchId);
    const evalRes = evaluateDateExpiryState(
      lic.expiryDate,
      today,
      policy.reminderIntervalsDays
    );
    if (!evalRes.isExpired && evalRes.matchedThresholdDays === null) continue;
    const threshold = evalRes.isExpired ? 0 : (evalRes.matchedThresholdDays as number);
    const dedupKey = evalRes.isExpired
      ? `it_license_expired__${lic.id}__${lic.expiryDate}`
      : `it_license_renewal__${lic.id}__${threshold}d__${lic.expiryDate}`;
    if (sentKeys.has(dedupKey)) continue;
    candidates.push({
      targetType: 'License',
      targetId: lic.id,
      targetCode: lic.licenseCode,
      targetName: lic.softwareName,
      branchId: lic.branchId,
      expiryDate: lic.expiryDate,
      daysRemaining: evalRes.daysRemaining,
      thresholdDays: threshold,
      isExpired: evalRes.isExpired,
      dedupKey,
    });
  }

  return candidates;
}

// ============================================================================
// 4. IT MAINTENANCE & SUPPORT REQUESTS
// ============================================================================

const ALLOWED_TICKET_TRANSITIONS: Record<ItSupportTicketStatus, ItSupportTicketStatus[]> = {
  Open: ['Assigned', 'In Progress', 'Waiting', 'Resolved'],
  Assigned: ['In Progress', 'Waiting', 'Resolved'],
  'In Progress': ['Waiting', 'Resolved', 'Assigned'],
  Waiting: ['In Progress', 'Resolved', 'Assigned'],
  Resolved: ['Closed', 'In Progress'],
  Closed: [],
};

export function createItSupportTicket(params: {
  actor: ItActorContext;
  category: ItSupportTicketCategory;
  priority: ItSupportTicketPriority;
  subject: string;
  description: string;
  branchId: string;
  department: string;
  linkedAsset?: ClinicAssetRecord | null;
  policies?: ItGovernancePolicyConfig[];
  existingTickets?: ItSupportTicketRecord[];
  idempotencyKey?: string;
  nowIso?: string;
}): ItSupportTicketRecord {
  assertActiveItActor(params.actor);
  const verifiedBranchId = resolveRecordBranchId(params.branchId || params.actor.branchId);
  if (!canStaffAccessBranch(params.actor, verifiedBranchId)) {
    throw new Error(
      `Branch isolation denied: ${params.actor.name} cannot submit IT tickets for branch "${verifiedBranchId}".`
    );
  }

  const cleanSubject = assertNoClinicalPiiInItText(params.subject, 'Ticket Subject');
  const cleanDescription = assertNoClinicalPiiInItText(params.description, 'Ticket Description');
  if (cleanSubject.length < 4) {
    throw new Error('Ticket subject must be at least 4 characters.');
  }
  if (cleanDescription.length < 10) {
    throw new Error('Ticket description must be at least 10 characters.');
  }

  if (params.linkedAsset) {
    if (params.linkedAsset.branchId !== verifiedBranchId) {
      throw new Error(
        `Branch mismatch: asset ${params.linkedAsset.assetCode} belongs to branch ${params.linkedAsset.branchId}.`
      );
    }
  }

  const existingTickets = params.existingTickets || [];
  if (
    params.idempotencyKey &&
    existingTickets.some((t) => t.idempotencyKey === params.idempotencyKey)
  ) {
    throw new Error('Duplicate support ticket submission blocked.');
  }

  const policy = resolveItPolicyForBranch(params.policies || [], verifiedBranchId);
  const nowIso = params.nowIso || new Date().toISOString();
  const baseMs = new Date(nowIso).getTime();
  const priorityFactor =
    params.priority === 'Critical'
      ? 4
      : params.priority === 'High'
        ? Math.min(12, policy.defaultTicketSlaHours)
        : policy.defaultTicketSlaHours;
  const slaDueAt = new Date(baseMs + priorityFactor * 3600000).toISOString();
  const ticketCode = generateItSupportTicketCode(existingTickets);

  return {
    id: sanitizeAssetId(`its_${ticketCode}_${Date.now()}`),
    ticketCode,
    category: params.category,
    priority: params.priority,
    subject: cleanSubject.slice(0, 140),
    description: cleanDescription.slice(0, 1000),
    branchId: verifiedBranchId,
    department: params.department.trim().slice(0, 64) || 'General',
    ...(params.linkedAsset
      ? {
          linkedAssetId: params.linkedAsset.id,
          linkedAssetCode: params.linkedAsset.assetCode,
          linkedAssetName: params.linkedAsset.name,
        }
      : {}),
    requesterUid: params.actor.uid,
    requesterName: params.actor.name,
    requesterRole: params.actor.role,
    status: 'Open',
    slaDueAt,
    statusHistory: [
      {
        id: `hist_${Date.now()}`,
        status: 'Open',
        changedByUid: params.actor.uid,
        changedByName: params.actor.name,
        changedByRole: params.actor.role,
        changedAt: nowIso,
        note: 'Support request submitted.',
      },
    ],
    internalWorkNotes: [],
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function assignItSupportTicket(params: {
  actor: ItActorContext;
  ticket: ItSupportTicketRecord;
  assignee: Pick<StaffMember, 'id' | 'uid' | 'name' | 'role' | 'itAuthorized' | 'employmentStatus' | 'branchId' | 'branchIds'>;
  note?: string;
  nowIso?: string;
}): ItSupportTicketRecord {
  assertItOperationsAccess(params.actor, params.ticket.branchId);
  if (params.ticket.status === 'Closed') {
    throw new Error('Closed IT support tickets cannot be reassigned.');
  }
  if (params.assignee.employmentStatus !== 'Active') {
    throw new Error('Cannot assign IT support ticket to an inactive staff account.');
  }
  if (params.assignee.role !== 'Admin' && !params.assignee.itAuthorized) {
    throw new Error('Assignee must be Admin or Admin-authorized IT staff.');
  }
  if (!canStaffAccessBranch(params.assignee, params.ticket.branchId)) {
    throw new Error(
      `Branch isolation: assignee ${params.assignee.name} does not belong to branch ${params.ticket.branchId}.`
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const cleanNote = params.note
    ? assertNoClinicalPiiInItText(params.note, 'Assignment Note').slice(0, 400)
    : `Assigned to ${params.assignee.name}.`;
  const nextStatus: ItSupportTicketStatus =
    params.ticket.status === 'Open' ? 'Assigned' : params.ticket.status;

  const historyEntry: ItSupportStatusHistoryEntry = {
    id: `hist_${Date.now()}`,
    status: nextStatus,
    changedByUid: params.actor.uid,
    changedByName: params.actor.name,
    changedByRole: params.actor.role,
    changedAt: nowIso,
    note: cleanNote,
  };

  return {
    ...params.ticket,
    assignedToUid: params.assignee.uid || params.assignee.id,
    assignedToName: params.assignee.name,
    status: nextStatus,
    statusHistory: [...params.ticket.statusHistory, historyEntry],
    updatedAt: nowIso,
  };
}

export function transitionItSupportTicket(params: {
  actor: ItActorContext;
  ticket: ItSupportTicketRecord;
  nextStatus: ItSupportTicketStatus;
  workNote?: string;
  resolutionDetails?: string;
  nowIso?: string;
}): ItSupportTicketRecord {
  assertItOperationsAccess(params.actor, params.ticket.branchId);
  if (params.ticket.status === 'Closed') {
    throw new Error('Closed IT support tickets are immutable and cannot be modified.');
  }
  const allowed = ALLOWED_TICKET_TRANSITIONS[params.ticket.status] || [];
  if (!allowed.includes(params.nextStatus)) {
    throw new Error(
      `Invalid IT support ticket transition: "${params.ticket.status}" -> "${params.nextStatus}".`
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const cleanWorkNote = params.workNote
    ? assertNoClinicalPiiInItText(params.workNote, 'Work Note').slice(0, 600)
    : '';
  const cleanResolution = params.resolutionDetails
    ? assertNoClinicalPiiInItText(params.resolutionDetails, 'Resolution Details').slice(0, 800)
    : '';

  if (params.nextStatus === 'Resolved' && cleanResolution.length < 5) {
    throw new Error('Resolving an IT support ticket requires resolution details (min 5 chars).');
  }

  const updatedWorkNotes: ItSupportWorkNote[] = cleanWorkNote
    ? [
        ...params.ticket.internalWorkNotes,
        {
          id: `wn_${Date.now()}`,
          authorUid: params.actor.uid,
          authorName: params.actor.name,
          authorRole: params.actor.role,
          createdAt: nowIso,
          note: cleanWorkNote,
        },
      ]
    : params.ticket.internalWorkNotes;

  const historyEntry: ItSupportStatusHistoryEntry = {
    id: `hist_${Date.now()}`,
    status: params.nextStatus,
    changedByUid: params.actor.uid,
    changedByName: params.actor.name,
    changedByRole: params.actor.role,
    changedAt: nowIso,
    note: cleanResolution || cleanWorkNote || `Transitioned to ${params.nextStatus}.`,
  };

  return {
    ...params.ticket,
    status: params.nextStatus,
    statusHistory: [...params.ticket.statusHistory, historyEntry],
    internalWorkNotes: updatedWorkNotes,
    ...(params.nextStatus === 'Resolved'
      ? {
          resolutionDetails: cleanResolution,
          resolvedByUid: params.actor.uid,
          resolvedByName: params.actor.name,
          resolvedAt: nowIso,
        }
      : {}),
    ...(params.nextStatus === 'Closed'
      ? {
          closedByUid: params.actor.uid,
          closedByName: params.actor.name,
          closedAt: nowIso,
        }
      : {}),
    updatedAt: nowIso,
  };
}

export function addItSupportWorkNote(params: {
  actor: ItActorContext;
  ticket: ItSupportTicketRecord;
  note: string;
  nowIso?: string;
}): ItSupportTicketRecord {
  assertItOperationsAccess(params.actor, params.ticket.branchId);
  if (params.ticket.status === 'Closed') {
    throw new Error('Cannot add internal work notes to a Closed support ticket.');
  }
  const cleanNote = assertNoClinicalPiiInItText(params.note, 'Work Note');
  if (cleanNote.length < 3) {
    throw new Error('Work note cannot be empty.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...params.ticket,
    internalWorkNotes: [
      ...params.ticket.internalWorkNotes,
      {
        id: `wn_${Date.now()}`,
        authorUid: params.actor.uid,
        authorName: params.actor.name,
        authorRole: params.actor.role,
        createdAt: nowIso,
        note: cleanNote.slice(0, 600),
      },
    ],
    updatedAt: nowIso,
  };
}

export function filterVisibleItSupportTickets(
  tickets: ItSupportTicketRecord[],
  actor?: ItActorContext | null
): ItSupportTicketRecord[] {
  if (!actor || (actor.status && actor.status !== 'active')) return [];
  if (canRoleManageItOperations(actor)) {
    return tickets.filter((t) => canStaffAccessBranch(actor, t.branchId));
  }
  // Standard staff see ONLY their own submitted support tickets, with internal IT notes stripped
  return tickets
    .filter((t) => t.requesterUid === actor.uid && canStaffAccessBranch(actor, t.branchId))
    .map((t) => ({
      ...t,
      internalWorkNotes: [],
    }));
}

// ============================================================================
// 5. DEVICE ASSIGNMENT, RETURN & TRANSFER
// ============================================================================

export function assignItDeviceToStaff(params: {
  actor: ItActorContext;
  asset: ClinicAssetRecord;
  targetStaff: Pick<StaffMember, 'id' | 'uid' | 'name' | 'department' | 'branchId' | 'branchIds' | 'employmentStatus'>;
  assignedDate: string;
  expectedReturnDate?: string;
  conditionAtIssue: ItAssetCondition;
  notes?: string;
  existingAssignments: ItDeviceAssignmentRecord[];
  idempotencyKey?: string;
  nowIso?: string;
}): {
  assignment: ItDeviceAssignmentRecord;
  updatedAsset: ClinicAssetRecord;
} {
  const verifiedBranchId = assertItOperationsAccess(params.actor, params.asset.branchId);
  if (!isItClinicAsset(params.asset)) {
    throw new Error('Only registered IT equipment assets can be assigned through Device Assignment.');
  }
  if (params.asset.operationalStatus !== 'Active') {
    throw new Error(
      `Device ${params.asset.assetCode} is currently "${params.asset.operationalStatus}" and cannot be assigned.`
    );
  }
  const activeConflict = params.existingAssignments.find(
    (a) => a.assetId === params.asset.id && a.status === 'Active'
  );
  if (activeConflict || params.asset.activeAssignmentId) {
    throw new Error(
      `Conflicting active assignment blocked: ${params.asset.assetCode} is already assigned (${activeConflict?.assignmentCode || params.asset.activeAssignmentId}).`
    );
  }
  if (params.targetStaff.employmentStatus !== 'Active') {
    throw new Error('Devices can only be assigned to active staff profiles.');
  }
  if (!canStaffAccessBranch(params.targetStaff, verifiedBranchId)) {
    throw new Error(
      `Branch isolation: ${params.targetStaff.name} is not assigned to branch ${verifiedBranchId}.`
    );
  }
  if (params.expectedReturnDate && params.expectedReturnDate < params.assignedDate) {
    throw new Error('Expected return date cannot precede assignment date.');
  }
  if (
    params.idempotencyKey &&
    params.existingAssignments.some((a) => a.idempotencyKey === params.idempotencyKey)
  ) {
    throw new Error('Duplicate device assignment submission blocked.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const assignmentCode = generateItAssignmentCode(params.existingAssignments);
  const cleanNotes = params.notes
    ? assertNoClinicalPiiInItText(params.notes, 'Assignment Notes').slice(0, 400)
    : undefined;

  const assignment: ItDeviceAssignmentRecord = {
    id: sanitizeAssetId(`asn_${assignmentCode}_${Date.now()}`),
    assignmentCode,
    assetId: params.asset.id,
    assetCode: params.asset.assetCode,
    assetName: params.asset.name,
    itDeviceCategory: params.asset.itDeviceCategory,
    branchId: verifiedBranchId,
    department: params.targetStaff.department || params.asset.department,
    assignedToStaffId: params.targetStaff.id,
    ...(params.targetStaff.uid ? { assignedToUid: params.targetStaff.uid } : {}),
    assignedToName: params.targetStaff.name,
    assignedDate: params.assignedDate,
    ...(params.expectedReturnDate ? { expectedReturnDate: params.expectedReturnDate } : {}),
    conditionAtIssue: params.conditionAtIssue,
    ...(cleanNotes ? { assignmentNotes: cleanNotes } : {}),
    status: 'Active',
    transferHistory: [],
    assignedByUid: params.actor.uid,
    assignedByName: params.actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
  };

  const updatedAsset: ClinicAssetRecord = {
    ...params.asset,
    assignedStaffUid: params.targetStaff.uid || params.targetStaff.id,
    assignedStaffName: params.targetStaff.name,
    activeAssignmentId: assignment.id,
    assetCondition: params.conditionAtIssue,
    updatedAt: nowIso,
  };

  return { assignment, updatedAsset };
}

export function returnItDeviceAssignment(params: {
  actor: ItActorContext;
  assignment: ItDeviceAssignmentRecord;
  asset: ClinicAssetRecord;
  returnedDate: string;
  conditionAtReturn: ItAssetCondition;
  returnNotes?: string;
  markUnderMaintenanceIfDamaged?: boolean;
  nowIso?: string;
}): {
  updatedAssignment: ItDeviceAssignmentRecord;
  updatedAsset: ClinicAssetRecord;
} {
  assertItOperationsAccess(params.actor, params.assignment.branchId);
  if (params.assignment.status !== 'Active') {
    throw new Error(`Assignment ${params.assignment.assignmentCode} is already ${params.assignment.status}.`);
  }
  if (params.returnedDate < params.assignment.assignedDate) {
    throw new Error('Return date cannot precede the original assignment date.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const cleanNotes = params.returnNotes
    ? assertNoClinicalPiiInItText(params.returnNotes, 'Return Notes').slice(0, 400)
    : undefined;

  const updatedAssignment: ItDeviceAssignmentRecord = {
    ...params.assignment,
    status: 'Returned',
    returnedDate: params.returnedDate,
    conditionAtReturn: params.conditionAtReturn,
    ...(cleanNotes ? { returnNotes: cleanNotes } : {}),
    returnReceivedByUid: params.actor.uid,
    returnReceivedByName: params.actor.name,
    updatedAt: nowIso,
  };

  const nextOperationalStatus =
    params.conditionAtReturn === 'Damaged' && params.markUnderMaintenanceIfDamaged
      ? 'Under Maintenance'
      : params.asset.operationalStatus;

  const updatedAsset: ClinicAssetRecord = {
    ...params.asset,
    assignedStaffUid: undefined,
    assignedStaffName: undefined,
    activeAssignmentId: undefined,
    assetCondition: params.conditionAtReturn,
    operationalStatus: nextOperationalStatus,
    updatedAt: nowIso,
  };

  return { updatedAssignment, updatedAsset };
}

export function transferItDeviceAssignment(params: {
  actor: ItActorContext;
  currentAssignment: ItDeviceAssignmentRecord;
  asset: ClinicAssetRecord;
  toStaff: Pick<StaffMember, 'id' | 'uid' | 'name' | 'department' | 'branchId' | 'branchIds' | 'employmentStatus'>;
  toBranchId: string;
  toDepartment: string;
  transferDate: string;
  expectedReturnDate?: string;
  reason: string;
  existingAssignments: ItDeviceAssignmentRecord[];
  nowIso?: string;
}): {
  closedAssignment: ItDeviceAssignmentRecord;
  newAssignment: ItDeviceAssignmentRecord;
  updatedAsset: ClinicAssetRecord;
} {
  assertItOperationsAccess(params.actor, params.currentAssignment.branchId);
  const destBranchId = assertItOperationsAccess(params.actor, params.toBranchId);

  if (params.currentAssignment.status !== 'Active') {
    throw new Error('Only an Active device assignment can be transferred.');
  }
  if (destBranchId !== params.currentAssignment.branchId && params.actor.role !== 'Admin') {
    throw new Error('Cross-branch device transfer requires Clinic Admin authorization.');
  }
  if (params.toStaff.employmentStatus !== 'Active') {
    throw new Error('Transfer target staff account must be active.');
  }
  if (!canStaffAccessBranch(params.toStaff, destBranchId)) {
    throw new Error(`Target staff ${params.toStaff.name} is not assigned to branch ${destBranchId}.`);
  }
  const cleanReason = assertNoClinicalPiiInItText(params.reason, 'Transfer Reason');
  if (cleanReason.length < 5) {
    throw new Error('Transfer reason must be at least 5 characters.');
  }
  if (
    params.toStaff.id === params.currentAssignment.assignedToStaffId &&
    destBranchId === params.currentAssignment.branchId
  ) {
    throw new Error('Transfer target must be a different staff member or clinic branch.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nextCode = generateItAssignmentCode(params.existingAssignments);
  const newId = sanitizeAssetId(`asn_${nextCode}_${Date.now()}`);

  const transferEntry = {
    id: `trf_${Date.now()}`,
    fromStaffUid: params.currentAssignment.assignedToUid,
    fromStaffName: params.currentAssignment.assignedToName,
    toStaffUid: params.toStaff.uid,
    toStaffName: params.toStaff.name,
    fromBranchId: params.currentAssignment.branchId,
    toBranchId: destBranchId,
    fromDepartment: params.currentAssignment.department,
    toDepartment: params.toDepartment.trim().slice(0, 64) || params.toStaff.department,
    reason: cleanReason.slice(0, 400),
    transferredByUid: params.actor.uid,
    transferredByName: params.actor.name,
    transferredAt: nowIso,
  };

  const combinedHistory = [...(params.currentAssignment.transferHistory || []), transferEntry];

  const closedAssignment: ItDeviceAssignmentRecord = {
    ...params.currentAssignment,
    status: 'Transferred',
    transferredToAssignmentId: newId,
    transferHistory: combinedHistory,
    updatedAt: nowIso,
  };

  const newAssignment: ItDeviceAssignmentRecord = {
    id: newId,
    assignmentCode: nextCode,
    assetId: params.asset.id,
    assetCode: params.asset.assetCode,
    assetName: params.asset.name,
    itDeviceCategory: params.asset.itDeviceCategory,
    branchId: destBranchId,
    department: transferEntry.toDepartment,
    assignedToStaffId: params.toStaff.id,
    ...(params.toStaff.uid ? { assignedToUid: params.toStaff.uid } : {}),
    assignedToName: params.toStaff.name,
    assignedDate: params.transferDate,
    ...(params.expectedReturnDate ? { expectedReturnDate: params.expectedReturnDate } : {}),
    conditionAtIssue: params.asset.assetCondition || params.currentAssignment.conditionAtIssue,
    assignmentNotes: `Transferred from ${params.currentAssignment.assignedToName}: ${cleanReason.slice(0, 200)}`,
    status: 'Active',
    previousAssignmentId: params.currentAssignment.id,
    transferHistory: combinedHistory,
    assignedByUid: params.actor.uid,
    assignedByName: params.actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const updatedAsset: ClinicAssetRecord = {
    ...params.asset,
    branchId: destBranchId,
    department: transferEntry.toDepartment,
    assignedStaffUid: params.toStaff.uid || params.toStaff.id,
    assignedStaffName: params.toStaff.name,
    activeAssignmentId: newId,
    updatedAt: nowIso,
  };

  return { closedAssignment, newAssignment, updatedAsset };
}

export function filterVisibleItAssignments(
  assignments: ItDeviceAssignmentRecord[],
  actor?: ItActorContext | null
): ItDeviceAssignmentRecord[] {
  if (!actor || (actor.status && actor.status !== 'active')) return [];
  if (canRoleManageItOperations(actor)) {
    return assignments.filter((a) => canStaffAccessBranch(actor, a.branchId));
  }
  return assignments.filter(
    (a) =>
      a.assignedToUid === actor.uid &&
      canStaffAccessBranch(actor, a.branchId)
  );
}

// ============================================================================
// 6. DASHBOARD & PRIVACY-SAFE AGGREGATE REPORTS
// ============================================================================

export function computeItInfrastructureDashboardSummary(
  paramsOrBranch:
    | string
    | undefined
    | {
        assets: ClinicAssetRecord[];
        assignments: ItDeviceAssignmentRecord[];
        tickets: ItSupportTicketRecord[];
        licenses: SoftwareLicenseRecord[];
        policies: ItGovernancePolicyConfig[];
        branchFilter?: string;
        todayStr?: string;
        nowIso?: string;
      },
  assetsPos?: ClinicAssetRecord[],
  licensesPos?: SoftwareLicenseRecord[],
  ticketsPos?: ItSupportTicketRecord[],
  assignmentsPos?: ItDeviceAssignmentRecord[],
  policiesPos?: ItGovernancePolicyConfig[]
): ItInfrastructureDashboardSummary {
  let assets: ClinicAssetRecord[] = [];
  let assignments: ItDeviceAssignmentRecord[] = [];
  let tickets: ItSupportTicketRecord[] = [];
  let licenses: SoftwareLicenseRecord[] = [];
  let policies: ItGovernancePolicyConfig[] = [];
  let scope = 'ALL';
  let todayStr: string | undefined;
  let nowIso: string | undefined;

  if (typeof paramsOrBranch === 'object' && paramsOrBranch !== null) {
    assets = paramsOrBranch.assets || [];
    assignments = paramsOrBranch.assignments || [];
    tickets = paramsOrBranch.tickets || [];
    licenses = paramsOrBranch.licenses || [];
    policies = paramsOrBranch.policies || [];
    scope = paramsOrBranch.branchFilter || 'ALL';
    todayStr = paramsOrBranch.todayStr;
    nowIso = paramsOrBranch.nowIso;
  } else {
    scope = (typeof paramsOrBranch === 'string' ? paramsOrBranch : '') || 'ALL';
    assets = assetsPos || [];
    licenses = licensesPos || [];
    tickets = ticketsPos || [];
    assignments = assignmentsPos || [];
    policies = policiesPos || [];
  }

  const today = todayStr || getClinicToday();
  const nowMs = new Date(nowIso || new Date().toISOString()).getTime();
  const matchBranch = (branchId: string) => scope === 'ALL' || branchId === scope;

  const itAssets = assets.filter((a) => isItClinicAsset(a) && matchBranch(a.branchId));
  const activeAssignmentAssetIds = new Set(
    assignments
      .filter((a) => a.status === 'Active' && matchBranch(a.branchId))
      .map((a) => a.assetId)
  );

  let assignedDevicesCount = 0;
  let availableDevicesCount = 0;
  let maintenanceOrOutOfServiceCount = 0;
  let upcomingWarrantyExpiriesCount = 0;
  let expiredWarrantyCount = 0;

  const branchCounts = new Map<string, number>();
  const categoryCounts = new Map<string, number>();

  for (const a of itAssets) {
    branchCounts.set(a.branchId, (branchCounts.get(a.branchId) || 0) + 1);
    const cat = a.itDeviceCategory || 'IT & Computing';
    categoryCounts.set(cat, (categoryCounts.get(cat) || 0) + 1);

    const isUnavailableStatus = a.operationalStatus !== 'Active';
    if (isUnavailableStatus) {
      maintenanceOrOutOfServiceCount += 1;
    } else if (activeAssignmentAssetIds.has(a.id) || a.activeAssignmentId || a.assignedStaffUid) {
      assignedDevicesCount += 1;
    } else {
      availableDevicesCount += 1;
    }

    if (a.operationalStatus !== 'Retired' && a.operationalStatus !== 'Disposed') {
      const policy = resolveItPolicyForBranch(policies, a.branchId);
      const warrantyEval = evaluateDateExpiryState(
        a.warrantyEndDate,
        today,
        policy.reminderIntervalsDays
      );
      if (warrantyEval.isExpired) expiredWarrantyCount += 1;
      else if (warrantyEval.isExpiringSoon) upcomingWarrantyExpiriesCount += 1;
    }
  }

  const scopedTickets = tickets.filter((t) => matchBranch(t.branchId));
  const byTicketStatus: Record<ItSupportTicketStatus, number> = {
    Open: 0,
    Assigned: 0,
    'In Progress': 0,
    Waiting: 0,
    Resolved: 0,
    Closed: 0,
  };
  let openTicketsCount = 0;
  let overdueTicketsCount = 0;
  for (const t of scopedTickets) {
    byTicketStatus[t.status] = (byTicketStatus[t.status] || 0) + 1;
    if (t.status !== 'Resolved' && t.status !== 'Closed') {
      openTicketsCount += 1;
      const slaMs = new Date(t.slaDueAt).getTime();
      if (Number.isFinite(slaMs) && nowMs > slaMs) {
        overdueTicketsCount += 1;
      }
    }
  }

  let upcomingLicenseRenewalsCount = 0;
  let expiredLicensesReviewCount = 0;
  for (const l of licenses) {
    if (!matchBranch(l.branchId) || l.renewalStatus === 'Cancelled') continue;
    const policy = resolveItPolicyForBranch(policies, l.branchId);
    const evalRes = evaluateDateExpiryState(l.expiryDate, today, policy.reminderIntervalsDays);
    if (evalRes.isExpired) expiredLicensesReviewCount += 1;
    else if (evalRes.isExpiringSoon) upcomingLicenseRenewalsCount += 1;
  }

  return {
    branchScope: scope,
    totalItAssets: itAssets.length,
    assignedDevicesCount,
    availableDevicesCount,
    maintenanceOrOutOfServiceCount,
    byBranch: Array.from(branchCounts.entries()).map(([branchId, count]) => ({ branchId, count })),
    byCategory: Array.from(categoryCounts.entries()).map(([category, count]) => ({ category, count })),
    openTicketsCount,
    overdueTicketsCount,
    byTicketStatus,
    upcomingWarrantyExpiriesCount,
    expiredWarrantyCount,
    upcomingLicenseRenewalsCount,
    expiredLicensesReviewCount,
    totalSoftwareLicenses: licenses.filter((l) => matchBranch(l.branchId)).length,
    openSupportTickets: openTicketsCount,
    activeDeviceAssignments: assignedDevicesCount,
  };
}

export function evaluateWarrantyStatus(
  asset: ClinicAssetRecord,
  daysBefore = 45
): 'Valid' | 'Expiring Soon' | 'Expired' {
  if (!asset.warrantyEndDate) return 'Valid';
  const today = getClinicToday();
  const evalRes = evaluateDateExpiryState(asset.warrantyEndDate, today, [daysBefore]);
  if (evalRes.isExpired) return 'Expired';
  if (evalRes.isExpiringSoon) return 'Expiring Soon';
  return 'Valid';
}

export function evaluateLicenseExpiry(
  license: SoftwareLicenseRecord,
  daysBefore = 30
): SoftwareLicenseRenewalStatus {
  const today = getClinicToday();
  const evalRes = evaluateDateExpiryState(license.expiryDate, today, [daysBefore]);
  if (evalRes.isExpired) return 'Expired';
  if (evalRes.isExpiringSoon) return 'Expiring Soon';
  return 'Active';
}

