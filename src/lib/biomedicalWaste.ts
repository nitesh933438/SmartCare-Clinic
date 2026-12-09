/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  StaffMember,
  StaffRole,
  WasteAgencyVendor,
  WasteCategoryConfig,
  WasteCategoryType,
  WasteChecklistItemConfig,
  WasteCollectionRecord,
  WasteCollectionStatus,
  WasteComplianceChecklistRecord,
  WasteComplianceExceptionRecord,
  WasteCustodyHistoryEntry,
  WasteDashboardMetrics,
  WasteDisposalRecord,
  WasteExceptionSeverity,
  WasteExceptionStatus,
  WasteExceptionType,
  WasteHandoverRecord,
  WasteQuantityUnit,
  WasteStorageLocation,
  WasteStorageMovementEntry,
} from '../types/clinic';
import { canStaffAccessBranch, resolveRecordBranchId } from './branchIsolation';

export interface WasteActorContext {
  uid: string;
  name: string;
  role: StaffRole;
  status?: StaffMember['status'] | 'active' | 'pending' | 'suspended' | 'rejected';
  branchId?: string;
  branchIds?: string[];
}

export const WASTE_CATEGORY_TYPES: WasteCategoryType[] = [
  'General Non-Hazardous Waste',
  'Biomedical Infectious Waste',
  'Sharps Waste',
  'Contaminated Recyclable Waste',
  'Pharmaceutical Waste',
  'Other Configured Clinic Waste',
];

export const VALID_WASTE_UNITS: WasteQuantityUnit[] = [
  'kg',
  'g',
  'liters',
  'containers',
  'bags',
  'boxes',
];

export const WASTE_EXCEPTION_TYPES: WasteExceptionType[] = [
  'Missing Document',
  'Segregation Mistake',
  'Delayed Collection',
  'Overdue Temporary Storage',
  'Quantity Discrepancy',
  'Safety Hazard',
  'Other Exception',
];

export const WASTE_EXCEPTION_SEVERITIES: WasteExceptionSeverity[] = [
  'Low',
  'Medium',
  'High',
  'Critical',
];

export function sanitizeWasteId(raw: string): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (cleaned || `waste_${Date.now()}`).slice(0, 120);
}

export function assertActiveWasteActor(actor?: WasteActorContext | null): void {
  if (!actor || !actor.uid) {
    throw new Error('Authentication required for biomedical waste management operations.');
  }
  if (actor.status && actor.status !== 'active' && actor.status !== 'On Duty') {
    throw new Error('Access denied: only active clinic staff accounts may perform waste management actions.');
  }
}

export function canRoleConfigureWasteCategories(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRoleConfigureStorageLocations(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRoleManageWasteAgencies(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRoleRecordWasteCollection(
  role?: StaffRole | null,
  categoryType?: WasteCategoryType | null
): boolean {
  if (!role) return false;
  if (role === 'Admin' || role === 'Doctor') return true;
  if (role === 'Receptionist') {
    return categoryType === 'General Non-Hazardous Waste';
  }
  if (role === 'Pharmacist') {
    return (
      categoryType === 'Pharmaceutical Waste' ||
      categoryType === 'General Non-Hazardous Waste'
    );
  }
  return false; // Accountant is read-only for operational waste collection
}

export function canRoleVerifyWasteCollection(role?: StaffRole | null): boolean {
  return role === 'Admin' || role === 'Doctor';
}

export function canRoleTransferToStorage(
  role?: StaffRole | null,
  categoryType?: WasteCategoryType | null
): boolean {
  if (role === 'Admin' || role === 'Doctor') return true;
  if (role === 'Pharmacist' && categoryType === 'Pharmaceutical Waste') return true;
  return false;
}

export function canRoleAdjustStorageQuantity(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRoleApproveHandover(role?: StaffRole | null): boolean {
  return role === 'Admin' || role === 'Doctor';
}

export function canRoleConfirmDisposal(role?: StaffRole | null): boolean {
  return role === 'Admin' || role === 'Doctor';
}

export function canRoleReportWasteException(role?: StaffRole | null): boolean {
  return (
    role === 'Admin' ||
    role === 'Doctor' ||
    role === 'Receptionist' ||
    role === 'Pharmacist'
  );
}

export function canRoleManageComplianceExceptions(role?: StaffRole | null): boolean {
  return role === 'Admin' || role === 'Doctor';
}

export function canRoleViewWasteExpenses(role?: StaffRole | null): boolean {
  return role === 'Admin' || role === 'Accountant';
}

export function assertStaffCanAccessWasteBranch(
  actor: WasteActorContext,
  targetBranchId?: string
): string {
  assertActiveWasteActor(actor);
  const branchId = resolveRecordBranchId(targetBranchId || actor.branchId);
  if (actor.role === 'Admin') return branchId;
  const staffRef = {
    role: actor.role,
    branchId: actor.branchId,
    branchIds: actor.branchIds,
  };
  if (!canStaffAccessBranch(staffRef, branchId)) {
    throw new Error(
      `Branch isolation violation: ${actor.role} "${actor.name}" is not authorized to access waste records in branch "${branchId}".`
    );
  }
  return branchId;
}

export function assertValidWasteQuantityAndUnit(
  quantity: number,
  unit: string
): { quantity: number; unit: WasteQuantityUnit } {
  if (typeof quantity !== 'number' || !Number.isFinite(quantity) || quantity <= 0) {
    throw new Error('Waste quantity must be a finite positive number greater than 0.');
  }
  if (quantity > 100000) {
    throw new Error('Waste quantity exceeds permitted single-record limit (100,000).');
  }
  if (!VALID_WASTE_UNITS.includes(unit as WasteQuantityUnit)) {
    throw new Error(
      `Invalid waste quantity unit "${unit}". Permitted units: ${VALID_WASTE_UNITS.join(', ')}.`
    );
  }
  const normalizedQty = Math.round(quantity * 1000) / 1000;
  return { quantity: normalizedQty, unit: unit as WasteQuantityUnit };
}

export function assertNonNegativeIntegerPaise(value: number, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value) || value < 0) {
    throw new Error(`Invalid monetary value for ${label}: must be a non-negative integer in paise.`);
  }
  return value;
}

export function assertValidIsoDate(dateStr: string, label: string): string {
  const clean = (dateStr || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    throw new Error(`Invalid date for ${label}: expected YYYY-MM-DD format.`);
  }
  const parsed = Date.parse(`${clean}T00:00:00Z`);
  if (Number.isNaN(parsed)) {
    throw new Error(`Invalid calendar date for ${label}: "${clean}".`);
  }
  return clean;
}

export function assertValidTime24(timeStr: string, label: string): string {
  const clean = (timeStr || '').trim();
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(clean)) {
    throw new Error(`Invalid time for ${label}: expected 24-hour HH:mm format.`);
  }
  return clean;
}

/**
 * Validates that manifest/receipt/evidence references use only the clinic's private
 * document-storage abstraction keys (no raw public URLs, data URIs, or path traversal).
 */
export function validateSecureWasteDocumentKeys(
  storageKeys?: string[],
  options?: { required?: boolean; label?: string }
): string[] {
  const label = options?.label || 'waste document';
  if (!storageKeys || storageKeys.length === 0) {
    if (options?.required) {
      throw new Error(`At least one private document storage reference is required for ${label}.`);
    }
    return [];
  }
  if (storageKeys.length > 10) {
    throw new Error(`A maximum of 10 private document references is permitted for ${label}.`);
  }
  return storageKeys.map((raw) => {
    const key = (raw || '').trim();
    if (!key) {
      throw new Error(`Document storage key for ${label} cannot be empty.`);
    }
    if (/^(https?:|data:|javascript:|blob:)/i.test(key)) {
      throw new Error(
        `Insecure document link rejected ("${key.slice(0, 32)}..."): public or inline URLs are prohibited. Use private clinic document storage keys only.`
      );
    }
    if (key.includes('..') || !/^(private\/|clinic-docs\/|waste-docs\/|doc_[a-zA-Z0-9_-]+)/.test(key)) {
      throw new Error(
        `Invalid private document storage key "${key}". References must use the clinic private document storage abstraction without path traversal.`
      );
    }
    return key.slice(0, 256);
  });
}

function buildCustodyEntry(params: {
  stage: string;
  status: string;
  actor: WasteActorContext;
  timestamp: string;
  note?: string;
  referenceId?: string;
}): WasteCustodyHistoryEntry {
  return {
    id: `wch_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    stage: params.stage,
    status: params.status,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    timestamp: params.timestamp,
    ...(params.note ? { note: params.note.trim().slice(0, 500) } : {}),
    ...(params.referenceId ? { referenceId: params.referenceId } : {}),
  };
}

export function generateNextWasteCode(
  prefix: 'WCAT' | 'WCOL' | 'WLOC' | 'WAG' | 'WHO' | 'WDSP' | 'WCHK' | 'WEX',
  existingCodes: string[],
  includeYear: boolean = true,
  nowIso: string = new Date().toISOString()
): string {
  const year = nowIso.slice(0, 4);
  const fullPrefix = includeYear ? `${prefix}-${year}-` : `${prefix}-`;
  let maxSeq = 0;
  for (const code of existingCodes) {
    if (code && code.startsWith(fullPrefix)) {
      const tail = Number.parseInt(code.slice(fullPrefix.length), 10);
      if (Number.isFinite(tail) && tail > maxSeq) maxSeq = tail;
    }
  }
  const padLen = includeYear ? 4 : 3;
  return `${fullPrefix}${String(maxSeq + 1).padStart(padLen, '0')}`;
}

// ============================================================================
// 1. BIOMEDICAL WASTE CATEGORY MANAGEMENT
// ============================================================================

export function createWasteCategoryConfig(params: {
  actor: WasteActorContext;
  name: string;
  categoryType: WasteCategoryType;
  description: string;
  segregationInstructions: string;
  containerLabel?: string;
  defaultUnit: WasteQuantityUnit;
  maxStorageHours: number;
  active?: boolean;
  existingCategories: WasteCategoryConfig[];
  nowIso?: string;
}): WasteCategoryConfig {
  assertActiveWasteActor(params.actor);
  if (!canRoleConfigureWasteCategories(params.actor.role)) {
    throw new Error('Permission denied: only authorized Admin users may create waste categories.');
  }
  const name = params.name.trim();
  const description = params.description.trim();
  const segregationInstructions = params.segregationInstructions.trim();
  if (name.length < 3 || name.length > 120) {
    throw new Error('Waste category name must be between 3 and 120 characters.');
  }
  if (description.length < 5 || description.length > 500) {
    throw new Error('Waste category description must be between 5 and 500 characters.');
  }
  if (segregationInstructions.length < 5 || segregationInstructions.length > 1000) {
    throw new Error('Segregation instructions must be between 5 and 1000 characters.');
  }
  if (!WASTE_CATEGORY_TYPES.includes(params.categoryType)) {
    throw new Error(`Invalid waste category type "${params.categoryType}".`);
  }
  if (!VALID_WASTE_UNITS.includes(params.defaultUnit)) {
    throw new Error(`Invalid default unit "${params.defaultUnit}".`);
  }
  if (
    typeof params.maxStorageHours !== 'number' ||
    !Number.isFinite(params.maxStorageHours) ||
    params.maxStorageHours < 1 ||
    params.maxStorageHours > 720
  ) {
    throw new Error('Maximum temporary storage alert threshold must be between 1 and 720 hours.');
  }
  const duplicateName = params.existingCategories.find(
    (c) => c.name.trim().toLowerCase() === name.toLowerCase()
  );
  if (duplicateName) {
    throw new Error(`A waste category named "${name}" already exists (${duplicateName.categoryCode}).`);
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const categoryCode = generateNextWasteCode(
    'WCAT',
    params.existingCategories.map((c) => c.categoryCode),
    false,
    nowIso
  );

  return {
    id: sanitizeWasteId(`wcat_${Date.now()}_${Math.floor(Math.random() * 10000)}`),
    categoryCode,
    name,
    categoryType: params.categoryType,
    description,
    segregationInstructions,
    ...(params.containerLabel?.trim()
      ? { containerLabel: params.containerLabel.trim().slice(0, 120) }
      : {}),
    defaultUnit: params.defaultUnit,
    maxStorageHours: Math.round(params.maxStorageHours),
    active: params.active ?? true,
    createdAt: nowIso,
    updatedAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
  };
}

export function updateWasteCategoryConfig(params: {
  actor: WasteActorContext;
  existing: WasteCategoryConfig;
  updates: Partial<
    Pick<
      WasteCategoryConfig,
      | 'name'
      | 'categoryType'
      | 'description'
      | 'segregationInstructions'
      | 'containerLabel'
      | 'defaultUnit'
      | 'maxStorageHours'
      | 'active'
    >
  >;
  nowIso?: string;
}): WasteCategoryConfig {
  assertActiveWasteActor(params.actor);
  if (!canRoleConfigureWasteCategories(params.actor.role)) {
    throw new Error('Permission denied: only authorized Admin users may update waste categories.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const name = params.updates.name !== undefined ? params.updates.name.trim() : params.existing.name;
  const description =
    params.updates.description !== undefined
      ? params.updates.description.trim()
      : params.existing.description;
  const segregationInstructions =
    params.updates.segregationInstructions !== undefined
      ? params.updates.segregationInstructions.trim()
      : params.existing.segregationInstructions;
  const categoryType = params.updates.categoryType ?? params.existing.categoryType;
  const defaultUnit = params.updates.defaultUnit ?? params.existing.defaultUnit;
  const maxStorageHours = params.updates.maxStorageHours ?? params.existing.maxStorageHours;

  if (name.length < 3 || name.length > 120) {
    throw new Error('Waste category name must be between 3 and 120 characters.');
  }
  if (description.length < 5 || description.length > 500) {
    throw new Error('Waste category description must be between 5 and 500 characters.');
  }
  if (segregationInstructions.length < 5 || segregationInstructions.length > 1000) {
    throw new Error('Segregation instructions must be between 5 and 1000 characters.');
  }
  if (!VALID_WASTE_UNITS.includes(defaultUnit)) {
    throw new Error(`Invalid default unit "${defaultUnit}".`);
  }
  if (!Number.isFinite(maxStorageHours) || maxStorageHours < 1 || maxStorageHours > 720) {
    throw new Error('Maximum temporary storage alert threshold must be between 1 and 720 hours.');
  }

  return {
    ...params.existing,
    name,
    categoryType,
    description,
    segregationInstructions,
    containerLabel:
      params.updates.containerLabel !== undefined
        ? params.updates.containerLabel.trim().slice(0, 120) || undefined
        : params.existing.containerLabel,
    defaultUnit,
    maxStorageHours: Math.round(maxStorageHours),
    active: params.updates.active !== undefined ? Boolean(params.updates.active) : params.existing.active,
    updatedAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
  };
}

// ============================================================================
// 2. WASTE COLLECTION RECORDS
// ============================================================================

export function createWasteCollectionRecord(params: {
  actor: WasteActorContext;
  branchId: string;
  department: string;
  room: string;
  collectionDate: string;
  collectionTime: string;
  category: WasteCategoryConfig;
  quantity: number;
  unit: WasteQuantityUnit;
  responsibleStaffUid?: string;
  responsibleStaffName?: string;
  responsibleStaffRole?: StaffRole;
  remarks?: string;
  idempotencyKey?: string;
  existingCollections: WasteCollectionRecord[];
  nowIso?: string;
}): WasteCollectionRecord {
  assertActiveWasteActor(params.actor);
  const branchId = assertStaffCanAccessWasteBranch(params.actor, params.branchId);

  if (!params.category || !params.category.active) {
    throw new Error('Selected waste category is inactive or unavailable.');
  }
  if (!canRoleRecordWasteCollection(params.actor.role, params.category.categoryType)) {
    throw new Error(
      `Permission denied: role "${params.actor.role}" is not permitted to record "${params.category.categoryType}" waste collections.`
    );
  }

  const department = params.department.trim();
  const room = params.room.trim();
  if (department.length < 2 || department.length > 80) {
    throw new Error('Department name must be between 2 and 80 characters.');
  }
  if (room.length < 1 || room.length > 80) {
    throw new Error('Room or generation area is required (1-80 characters).');
  }

  const collectionDate = assertValidIsoDate(params.collectionDate, 'collectionDate');
  const collectionTime = assertValidTime24(params.collectionTime, 'collectionTime');
  const { quantity, unit } = assertValidWasteQuantityAndUnit(params.quantity, params.unit);

  const idempotencyKey = params.idempotencyKey?.trim().slice(0, 128);
  if (idempotencyKey) {
    const idempotentMatch = params.existingCollections.find(
      (c) => c.idempotencyKey && c.idempotencyKey === idempotencyKey
    );
    if (idempotentMatch) {
      return idempotentMatch;
    }
  }

  // Duplicate submission guard for identical active collection entry
  const duplicateEntry = params.existingCollections.find(
    (c) =>
      c.branchId === branchId &&
      c.department.toLowerCase() === department.toLowerCase() &&
      c.room.toLowerCase() === room.toLowerCase() &&
      c.categoryId === params.category.id &&
      c.collectionDate === collectionDate &&
      c.collectionTime === collectionTime &&
      c.quantity === quantity &&
      c.unit === unit
  );
  if (duplicateEntry) {
    throw new Error(
      `Duplicate waste collection entry blocked: identical record ${duplicateEntry.collectionCode} already exists for ${room} on ${collectionDate} at ${collectionTime}.`
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const collectionCode = generateNextWasteCode(
    'WCOL',
    params.existingCollections.map((c) => c.collectionCode),
    true,
    nowIso
  );

  const respUid = (params.responsibleStaffUid || params.actor.uid).trim();
  const respName = (params.responsibleStaffName || params.actor.name).trim();
  const respRole = params.responsibleStaffRole || params.actor.role;

  return {
    id: sanitizeWasteId(`wcol_${Date.now()}_${Math.floor(Math.random() * 10000)}`),
    collectionCode,
    branchId,
    department,
    room,
    collectionDate,
    collectionTime,
    categoryId: params.category.id,
    categoryName: params.category.name,
    categoryType: params.category.categoryType,
    quantity,
    unit,
    responsibleStaffUid: respUid,
    responsibleStaffName: respName,
    responsibleStaffRole: respRole,
    ...(params.remarks?.trim() ? { remarks: params.remarks.trim().slice(0, 500) } : {}),
    status: 'Recorded',
    verified: false,
    ...(idempotencyKey ? { idempotencyKey } : {}),
    custodyHistory: [
      buildCustodyEntry({
        stage: 'Collection Recorded',
        status: 'Recorded',
        actor: params.actor,
        timestamp: nowIso,
        note: params.remarks?.trim() || `Collected ${quantity} ${unit} from ${department} (${room}).`,
      }),
    ],
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdByRole: params.actor.role,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function verifyWasteCollectionRecord(params: {
  actor: WasteActorContext;
  existing: WasteCollectionRecord;
  verificationNote?: string;
  nowIso?: string;
}): WasteCollectionRecord {
  assertActiveWasteActor(params.actor);
  assertStaffCanAccessWasteBranch(params.actor, params.existing.branchId);
  if (!canRoleVerifyWasteCollection(params.actor.role)) {
    throw new Error('Permission denied: only authorized Admin or Doctor roles may verify waste collections.');
  }
  if (params.existing.status !== 'Recorded') {
    throw new Error(
      `Collection ${params.existing.collectionCode} cannot be verified from status "${params.existing.status}".`
    );
  }
  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...params.existing,
    status: 'Verified',
    verified: true,
    verifiedByUid: params.actor.uid,
    verifiedByName: params.actor.name,
    verifiedAt: nowIso,
    custodyHistory: [
      ...params.existing.custodyHistory,
      buildCustodyEntry({
        stage: 'Collection Verified',
        status: 'Verified',
        actor: params.actor,
        timestamp: nowIso,
        note: params.verificationNote?.trim() || 'Segregation and recorded quantity verified.',
      }),
    ],
    updatedAt: nowIso,
  };
}

// ============================================================================
// 3. TEMPORARY STORAGE MANAGEMENT
// ============================================================================

export function createWasteStorageLocation(params: {
  actor: WasteActorContext;
  name: string;
  branchId: string;
  department: string;
  roomOrArea: string;
  maxHoldingHours: number;
  capacityDescription?: string;
  existingLocations: WasteStorageLocation[];
  nowIso?: string;
}): WasteStorageLocation {
  assertActiveWasteActor(params.actor);
  if (!canRoleConfigureStorageLocations(params.actor.role)) {
    throw new Error('Permission denied: only authorized Admin users may configure waste storage locations.');
  }
  const branchId = assertStaffCanAccessWasteBranch(params.actor, params.branchId);
  const name = params.name.trim();
  const department = params.department.trim();
  const roomOrArea = params.roomOrArea.trim();
  if (name.length < 3 || name.length > 120) {
    throw new Error('Storage location name must be between 3 and 120 characters.');
  }
  if (department.length < 2 || department.length > 80) {
    throw new Error('Storage location department must be between 2 and 80 characters.');
  }
  if (roomOrArea.length < 2 || roomOrArea.length > 120) {
    throw new Error('Storage room or area must be between 2 and 120 characters.');
  }
  if (!Number.isFinite(params.maxHoldingHours) || params.maxHoldingHours < 1 || params.maxHoldingHours > 720) {
    throw new Error('Maximum holding duration must be between 1 and 720 hours.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const locationCode = generateNextWasteCode(
    'WLOC',
    params.existingLocations.map((l) => l.locationCode),
    false,
    nowIso
  );

  return {
    id: sanitizeWasteId(`wloc_${Date.now()}_${Math.floor(Math.random() * 10000)}`),
    locationCode,
    name,
    branchId,
    department,
    roomOrArea,
    maxHoldingHours: Math.round(params.maxHoldingHours),
    ...(params.capacityDescription?.trim()
      ? { capacityDescription: params.capacityDescription.trim().slice(0, 256) }
      : {}),
    active: true,
    categoryStock: {},
    stockHistory: [],
    createdAt: nowIso,
    updatedAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
  };
}

export function transferCollectionToTemporaryStorage(params: {
  actor: WasteActorContext;
  collection: WasteCollectionRecord;
  storageLocation: WasteStorageLocation;
  note?: string;
  nowIso?: string;
}): {
  updatedCollection: WasteCollectionRecord;
  updatedStorageLocation: WasteStorageLocation;
} {
  assertActiveWasteActor(params.actor);
  assertStaffCanAccessWasteBranch(params.actor, params.collection.branchId);
  if (!canRoleTransferToStorage(params.actor.role, params.collection.categoryType)) {
    throw new Error(
      `Permission denied: role "${params.actor.role}" cannot transfer "${params.collection.categoryType}" waste into temporary storage.`
    );
  }
  if (!params.storageLocation.active) {
    throw new Error(`Storage location "${params.storageLocation.name}" is inactive.`);
  }
  if (params.storageLocation.branchId !== params.collection.branchId) {
    throw new Error(
      `Branch mismatch: collection ${params.collection.collectionCode} (${params.collection.branchId}) cannot be stored in "${params.storageLocation.name}" (${params.storageLocation.branchId}).`
    );
  }
  if (params.collection.status !== 'Recorded' && params.collection.status !== 'Verified') {
    throw new Error(
      `Collection ${params.collection.collectionCode} cannot be transferred to temporary storage from status "${params.collection.status}".`
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const existingStock = params.storageLocation.categoryStock[params.collection.categoryId];
  if (existingStock && existingStock.quantity > 0 && existingStock.unit !== params.collection.unit) {
    throw new Error(
      `Unit mismatch in temporary storage "${params.storageLocation.name}": existing stock uses "${existingStock.unit}" while collection uses "${params.collection.unit}".`
    );
  }

  const newQty = Math.round(((existingStock?.quantity || 0) + params.collection.quantity) * 1000) / 1000;
  const oldestEntryAt =
    existingStock && existingStock.quantity > 0 && existingStock.oldestEntryAt
      ? existingStock.oldestEntryAt
      : nowIso;

  const movement: WasteStorageMovementEntry = {
    id: `wsm_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    movementType: 'Entry',
    collectionId: params.collection.id,
    categoryId: params.collection.categoryId,
    categoryName: params.collection.categoryName,
    deltaQuantity: params.collection.quantity,
    resultingQuantity: newQty,
    unit: params.collection.unit,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    timestamp: nowIso,
    note:
      params.note?.trim() ||
      `Stored collection ${params.collection.collectionCode} in ${params.storageLocation.name} (NOT disposed).`,
  };

  // CRITICAL: Status transitions strictly to 'In Temporary Storage' — NEVER 'Disposal Confirmed'.
  const updatedCollection: WasteCollectionRecord = {
    ...params.collection,
    status: 'In Temporary Storage',
    storageLocationId: params.storageLocation.id,
    storageLocationName: params.storageLocation.name,
    storageEnteredAt: nowIso,
    storageEnteredByUid: params.actor.uid,
    storageEnteredByName: params.actor.name,
    custodyHistory: [
      ...params.collection.custodyHistory,
      buildCustodyEntry({
        stage: 'Temporary Storage Entry',
        status: 'In Temporary Storage',
        actor: params.actor,
        timestamp: nowIso,
        referenceId: params.storageLocation.id,
        note: movement.note,
      }),
    ],
    updatedAt: nowIso,
  };

  const updatedStorageLocation: WasteStorageLocation = {
    ...params.storageLocation,
    categoryStock: {
      ...params.storageLocation.categoryStock,
      [params.collection.categoryId]: {
        categoryId: params.collection.categoryId,
        categoryName: params.collection.categoryName,
        quantity: newQty,
        unit: params.collection.unit,
        oldestEntryAt,
        lastUpdatedAt: nowIso,
      },
    },
    stockHistory: [...params.storageLocation.stockHistory, movement],
    updatedAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
  };

  return { updatedCollection, updatedStorageLocation };
}

export function adjustTemporaryStorageQuantity(params: {
  actor: WasteActorContext;
  storageLocation: WasteStorageLocation;
  category: WasteCategoryConfig;
  deltaQuantity: number;
  unit: WasteQuantityUnit;
  reason: string;
  nowIso?: string;
}): WasteStorageLocation {
  assertActiveWasteActor(params.actor);
  if (!canRoleAdjustStorageQuantity(params.actor.role)) {
    throw new Error(
      'Permission denied: unauthorized storage quantity changes are blocked. Only Admin may record audited adjustments.'
    );
  }
  assertStaffCanAccessWasteBranch(params.actor, params.storageLocation.branchId);
  const reason = params.reason.trim();
  if (reason.length < 5) {
    throw new Error('A documented reason (at least 5 characters) is required for storage quantity adjustment.');
  }
  if (typeof params.deltaQuantity !== 'number' || !Number.isFinite(params.deltaQuantity) || params.deltaQuantity === 0) {
    throw new Error('Adjustment delta must be a non-zero finite number.');
  }
  if (!VALID_WASTE_UNITS.includes(params.unit)) {
    throw new Error(`Invalid waste unit "${params.unit}".`);
  }

  const current = params.storageLocation.categoryStock[params.category.id];
  const resulting = Math.round(((current?.quantity || 0) + params.deltaQuantity) * 1000) / 1000;
  if (resulting < 0) {
    throw new Error('Storage quantity cannot become negative after adjustment.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const movement: WasteStorageMovementEntry = {
    id: `wsm_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    movementType: 'Authorized Adjustment',
    categoryId: params.category.id,
    categoryName: params.category.name,
    deltaQuantity: Math.round(params.deltaQuantity * 1000) / 1000,
    resultingQuantity: resulting,
    unit: params.unit,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    timestamp: nowIso,
    note: reason.slice(0, 500),
  };

  return {
    ...params.storageLocation,
    categoryStock: {
      ...params.storageLocation.categoryStock,
      [params.category.id]: {
        categoryId: params.category.id,
        categoryName: params.category.name,
        quantity: resulting,
        unit: params.unit,
        oldestEntryAt: resulting > 0 ? current?.oldestEntryAt || nowIso : undefined,
        lastUpdatedAt: nowIso,
      },
    },
    stockHistory: [...params.storageLocation.stockHistory, movement],
    updatedAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
  };
}

export function computeStorageDurationHours(
  storageEnteredAtIso?: string,
  nowIso: string = new Date().toISOString()
): number {
  if (!storageEnteredAtIso) return 0;
  const startMs = Date.parse(storageEnteredAtIso);
  const nowMs = Date.parse(nowIso);
  if (Number.isNaN(startMs) || Number.isNaN(nowMs) || nowMs <= startMs) return 0;
  return Math.round(((nowMs - startMs) / (1000 * 60 * 60)) * 10) / 10;
}

export function isStoredCollectionOverdue(params: {
  collection: WasteCollectionRecord;
  storageLocation?: WasteStorageLocation;
  category?: WasteCategoryConfig;
  nowIso?: string;
}): boolean {
  if (
    params.collection.status !== 'In Temporary Storage' &&
    params.collection.status !== 'Pending Handover'
  ) {
    return false;
  }
  const enteredAt = params.collection.storageEnteredAt || params.collection.createdAt;
  const hours = computeStorageDurationHours(enteredAt, params.nowIso);
  const threshold = Math.min(
    params.storageLocation?.maxHoldingHours ?? 48,
    params.category?.maxStorageHours ?? 48
  );
  return hours > threshold;
}

// ============================================================================
// 4. AUTHORIZED WASTE AGENCIES & HANDOVER MANAGEMENT
// ============================================================================

export function createWasteAgencyVendor(params: {
  actor: WasteActorContext;
  name: string;
  authorizationReference: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  branchIds: string[];
  acceptedCategoryIds: string[];
  serviceFeePaisePerPickup: number;
  notes?: string;
  existingAgencies: WasteAgencyVendor[];
  nowIso?: string;
}): WasteAgencyVendor {
  assertActiveWasteActor(params.actor);
  if (!canRoleManageWasteAgencies(params.actor.role)) {
    throw new Error('Permission denied: only authorized Admin users may register waste collection agencies.');
  }
  const name = params.name.trim();
  const authorizationReference = params.authorizationReference.trim();
  const contactPerson = params.contactPerson.trim();
  const phone = params.phone.trim();
  const email = params.email.trim();
  const address = params.address.trim();

  if (name.length < 3 || name.length > 128) {
    throw new Error('Agency name must be between 3 and 128 characters.');
  }
  if (authorizationReference.length < 3 || authorizationReference.length > 100) {
    throw new Error('Authorization reference number is required (3-100 characters).');
  }
  if (contactPerson.length < 2 || phone.length < 6 || address.length < 5) {
    throw new Error('Complete agency contact person, phone, and address details are required.');
  }
  if (!params.branchIds || params.branchIds.length === 0) {
    throw new Error('At least one serviced branch must be assigned to the waste agency.');
  }
  if (!params.acceptedCategoryIds || params.acceptedCategoryIds.length === 0) {
    throw new Error('At least one accepted waste category must be selected for the agency.');
  }
  const feePaise = assertNonNegativeIntegerPaise(
    params.serviceFeePaisePerPickup,
    'serviceFeePaisePerPickup'
  );

  const nowIso = params.nowIso || new Date().toISOString();
  const agencyCode = generateNextWasteCode(
    'WAG',
    params.existingAgencies.map((a) => a.agencyCode),
    false,
    nowIso
  );

  return {
    id: sanitizeWasteId(`wag_${Date.now()}_${Math.floor(Math.random() * 10000)}`),
    agencyCode,
    name,
    authorizationReference,
    contactPerson,
    phone,
    email,
    address,
    branchIds: Array.from(new Set(params.branchIds.map((b) => b.trim()).filter(Boolean))),
    acceptedCategoryIds: Array.from(
      new Set(params.acceptedCategoryIds.map((c) => c.trim()).filter(Boolean))
    ),
    serviceFeePaisePerPickup: feePaise,
    active: true,
    ...(params.notes?.trim() ? { notes: params.notes.trim().slice(0, 500) } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
  };
}

export function updateWasteAgencyVendor(params: {
  actor: WasteActorContext;
  existing: WasteAgencyVendor;
  updates: Partial<
    Pick<
      WasteAgencyVendor,
      | 'name'
      | 'authorizationReference'
      | 'contactPerson'
      | 'phone'
      | 'email'
      | 'address'
      | 'branchIds'
      | 'acceptedCategoryIds'
      | 'serviceFeePaisePerPickup'
      | 'active'
      | 'notes'
    >
  >;
  nowIso?: string;
}): WasteAgencyVendor {
  assertActiveWasteActor(params.actor);
  if (!canRoleManageWasteAgencies(params.actor.role)) {
    throw new Error('Permission denied: only authorized Admin users may update waste collection agencies.');
  }
  if (params.updates.serviceFeePaisePerPickup !== undefined) {
    assertNonNegativeIntegerPaise(
      params.updates.serviceFeePaisePerPickup,
      'serviceFeePaisePerPickup'
    );
  }
  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...params.existing,
    ...params.updates,
    updatedAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
  };
}

export function assertWasteAgencyEligible(params: {
  agency: WasteAgencyVendor;
  branchId: string;
  categoryId: string;
}): void {
  if (!params.agency.active) {
    throw new Error(`Waste collection agency "${params.agency.name}" is inactive and cannot receive handovers.`);
  }
  const branchAllowed =
    params.agency.branchIds.includes('all') || params.agency.branchIds.includes(params.branchId);
  if (!branchAllowed) {
    throw new Error(
      `Waste collection agency "${params.agency.name}" is not authorized for branch "${params.branchId}".`
    );
  }
  if (!params.agency.acceptedCategoryIds.includes(params.categoryId)) {
    throw new Error(
      `Waste collection agency "${params.agency.name}" is not configured to accept this waste category.`
    );
  }
}

export function createWasteHandoverRecord(params: {
  actor: WasteActorContext;
  branchId: string;
  agency: WasteAgencyVendor;
  collections: WasteCollectionRecord[];
  storageLocations?: WasteStorageLocation[];
  handoverDate: string;
  handoverTime: string;
  receivingPersonName: string;
  manifestReferenceNumber: string;
  documentStorageKeys: string[];
  serviceChargePaise?: number;
  remarks?: string;
  idempotencyKey?: string;
  existingHandovers: WasteHandoverRecord[];
  nowIso?: string;
}): {
  handover: WasteHandoverRecord;
  updatedCollections: WasteCollectionRecord[];
  updatedStorageLocations: WasteStorageLocation[];
} {
  assertActiveWasteActor(params.actor);
  const branchId = assertStaffCanAccessWasteBranch(params.actor, params.branchId);
  if (!canRoleApproveHandover(params.actor.role)) {
    throw new Error('Permission denied: only authorized Admin or Doctor roles may approve waste handovers.');
  }

  const idempotencyKey = params.idempotencyKey?.trim().slice(0, 128);
  if (idempotencyKey) {
    const existingMatch = params.existingHandovers.find(
      (h) => h.idempotencyKey && h.idempotencyKey === idempotencyKey
    );
    if (existingMatch) {
      return {
        handover: existingMatch,
        updatedCollections: [],
        updatedStorageLocations: [],
      };
    }
  }

  if (!params.collections || params.collections.length === 0) {
    throw new Error('At least one eligible waste collection record is required to create a handover.');
  }

  const primary = params.collections[0];
  for (const col of params.collections) {
    if (col.branchId !== branchId) {
      throw new Error(`Collection ${col.collectionCode} belongs to branch "${col.branchId}", not "${branchId}".`);
    }
    if (col.categoryId !== primary.categoryId || col.unit !== primary.unit) {
      throw new Error(
        'All collections in a single waste handover must share the same waste category and measurement unit.'
      );
    }
    if (
      col.status !== 'Verified' &&
      col.status !== 'In Temporary Storage' &&
      col.status !== 'Pending Handover'
    ) {
      throw new Error(
        `Collection ${col.collectionCode} has status "${col.status}" and is not eligible for handover (must be Verified, In Temporary Storage, or Pending Handover).`
      );
    }
    if (col.handoverId) {
      throw new Error(
        `Collection ${col.collectionCode} is already linked to handover ${col.handoverCode || col.handoverId}.`
      );
    }
  }

  assertWasteAgencyEligible({
    agency: params.agency,
    branchId,
    categoryId: primary.categoryId,
  });

  const handoverDate = assertValidIsoDate(params.handoverDate, 'handoverDate');
  const handoverTime = assertValidTime24(params.handoverTime, 'handoverTime');
  const receivingPersonName = params.receivingPersonName.trim();
  const manifestReferenceNumber = params.manifestReferenceNumber.trim();
  if (receivingPersonName.length < 2 || receivingPersonName.length > 120) {
    throw new Error('Receiving person name is required (2-120 characters).');
  }
  if (manifestReferenceNumber.length < 3 || manifestReferenceNumber.length > 80) {
    throw new Error('Manifest / receipt reference number is required (3-80 characters).');
  }

  const documentStorageKeys = validateSecureWasteDocumentKeys(params.documentStorageKeys, {
    required: true,
    label: 'handover manifest/receipt',
  });

  const duplicateManifest = params.existingHandovers.find(
    (h) =>
      h.branchId === branchId &&
      h.agencyId === params.agency.id &&
      h.manifestReferenceNumber.toLowerCase() === manifestReferenceNumber.toLowerCase()
  );
  if (duplicateManifest) {
    throw new Error(
      `Duplicate handover blocked: manifest reference "${manifestReferenceNumber}" is already recorded under ${duplicateManifest.handoverCode}.`
    );
  }

  const serviceChargePaise = assertNonNegativeIntegerPaise(
    params.serviceChargePaise ?? params.agency.serviceFeePaisePerPickup ?? 0,
    'serviceChargePaise'
  );

  const totalQuantity =
    Math.round(params.collections.reduce((sum, col) => sum + col.quantity, 0) * 1000) / 1000;
  const nowIso = params.nowIso || new Date().toISOString();
  const handoverCode = generateNextWasteCode(
    'WHO',
    params.existingHandovers.map((h) => h.handoverCode),
    true,
    nowIso
  );
  const handoverId = sanitizeWasteId(`who_${Date.now()}_${Math.floor(Math.random() * 10000)}`);

  const firstStorageLoc = params.collections.find((c) => c.storageLocationId);
  const handover: WasteHandoverRecord = {
    id: handoverId,
    handoverCode,
    branchId,
    agencyId: params.agency.id,
    agencyName: params.agency.name,
    ...(firstStorageLoc?.storageLocationId
      ? {
          storageLocationId: firstStorageLoc.storageLocationId,
          storageLocationName: firstStorageLoc.storageLocationName,
        }
      : {}),
    collectionIds: params.collections.map((c) => c.id),
    categoryId: primary.categoryId,
    categoryName: primary.categoryName,
    quantity: totalQuantity,
    unit: primary.unit,
    handoverDate,
    handoverTime,
    receivingPersonName,
    manifestReferenceNumber,
    documentStorageKeys,
    serviceChargePaise,
    status: 'Handed Over',
    approvedByUid: params.actor.uid,
    approvedByName: params.actor.name,
    approvedByRole: params.actor.role,
    approvedAt: nowIso,
    ...(params.remarks?.trim() ? { remarks: params.remarks.trim().slice(0, 500) } : {}),
    ...(idempotencyKey ? { idempotencyKey } : {}),
    chainOfCustody: [
      buildCustodyEntry({
        stage: 'Handover Dispatched',
        status: 'Handed Over',
        actor: params.actor,
        timestamp: nowIso,
        referenceId: manifestReferenceNumber,
        note: `Handed over ${totalQuantity} ${primary.unit} to ${params.agency.name} (Receiver: ${receivingPersonName}, Manifest: ${manifestReferenceNumber}). Disposal confirmation remains pending.`,
      }),
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  // Update each linked collection record — strictly 'Handed Over', NEVER 'Disposal Confirmed'
  const updatedCollections: WasteCollectionRecord[] = params.collections.map((col) => ({
    ...col,
    status: 'Handed Over',
    handoverId,
    handoverCode,
    custodyHistory: [
      ...col.custodyHistory,
      buildCustodyEntry({
        stage: 'Handed Over to Authorized Agency',
        status: 'Handed Over',
        actor: params.actor,
        timestamp: nowIso,
        referenceId: handoverCode,
        note: `Transferred to ${params.agency.name} under manifest ${manifestReferenceNumber}.`,
      }),
    ],
    updatedAt: nowIso,
  }));

  // Deduct transferred quantities from any affected temporary storage locations
  const storageMap = new Map<string, WasteStorageLocation>();
  for (const loc of params.storageLocations || []) {
    storageMap.set(loc.id, loc);
  }
  const mutatedStorageIds = new Set<string>();
  for (const col of params.collections) {
    if (!col.storageLocationId) continue;
    const loc = storageMap.get(col.storageLocationId);
    if (!loc) continue;
    const stock = loc.categoryStock[col.categoryId];
    if (!stock) continue;
    const nextQty = Math.max(0, Math.round((stock.quantity - col.quantity) * 1000) / 1000);
    const movement: WasteStorageMovementEntry = {
      id: `wsm_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
      movementType: 'Handover Dispatch',
      collectionId: col.id,
      handoverId,
      categoryId: col.categoryId,
      categoryName: col.categoryName,
      deltaQuantity: -col.quantity,
      resultingQuantity: nextQty,
      unit: col.unit,
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      timestamp: nowIso,
      note: `Dispatched collection ${col.collectionCode} via handover ${handoverCode}.`,
    };
    storageMap.set(loc.id, {
      ...loc,
      categoryStock: {
        ...loc.categoryStock,
        [col.categoryId]: {
          ...stock,
          quantity: nextQty,
          oldestEntryAt: nextQty > 0 ? stock.oldestEntryAt : undefined,
          lastUpdatedAt: nowIso,
        },
      },
      stockHistory: [...loc.stockHistory, movement],
      updatedAt: nowIso,
      updatedByUid: params.actor.uid,
      updatedByName: params.actor.name,
    });
    mutatedStorageIds.add(loc.id);
  }

  const updatedStorageLocations = Array.from(mutatedStorageIds)
    .map((id) => storageMap.get(id))
    .filter((l): l is WasteStorageLocation => Boolean(l));

  return { handover, updatedCollections, updatedStorageLocations };
}

// ============================================================================
// 5. DISPOSAL TRACKING & VERIFIED CONFIRMATION
// ============================================================================

export function confirmWasteDisposal(params: {
  actor: WasteActorContext;
  handover: WasteHandoverRecord;
  linkedCollections: WasteCollectionRecord[];
  disposalDate: string;
  disposalMethodReference: string;
  certificateOrManifestRef: string;
  documentStorageKeys: string[];
  disposalFeePaise?: number;
  remarks?: string;
  idempotencyKey?: string;
  existingDisposals: WasteDisposalRecord[];
  nowIso?: string;
}): {
  disposal: WasteDisposalRecord;
  updatedHandover: WasteHandoverRecord;
  updatedCollections: WasteCollectionRecord[];
} {
  assertActiveWasteActor(params.actor);
  assertStaffCanAccessWasteBranch(params.actor, params.handover.branchId);
  if (!canRoleConfirmDisposal(params.actor.role)) {
    throw new Error(
      'Permission denied: only authorized Admin or Doctor roles may confirm final waste disposal.'
    );
  }

  const idempotencyKey = params.idempotencyKey?.trim().slice(0, 128);
  if (idempotencyKey) {
    const existingMatch = params.existingDisposals.find(
      (d) => d.idempotencyKey && d.idempotencyKey === idempotencyKey
    );
    if (existingMatch) {
      return {
        disposal: existingMatch,
        updatedHandover: params.handover,
        updatedCollections: [],
      };
    }
  }

  if (params.handover.status === 'Disposal Confirmed' || params.handover.disposalRecordId) {
    throw new Error(
      `Handover ${params.handover.handoverCode} already has a confirmed disposal record (${params.handover.disposalCode || params.handover.disposalRecordId}).`
    );
  }
  if (params.handover.status !== 'Handed Over') {
    throw new Error(
      `Disposal cannot be confirmed for handover ${params.handover.handoverCode} in status "${params.handover.status}". Waste must first be formally Handed Over.`
    );
  }

  const disposalDate = assertValidIsoDate(params.disposalDate, 'disposalDate');
  if (disposalDate < params.handover.handoverDate) {
    throw new Error(
      `Disposal date (${disposalDate}) cannot precede handover date (${params.handover.handoverDate}).`
    );
  }

  const disposalMethodReference = params.disposalMethodReference.trim();
  const certificateOrManifestRef = params.certificateOrManifestRef.trim();
  if (disposalMethodReference.length < 3 || disposalMethodReference.length > 200) {
    throw new Error('Disposal method/reference must be between 3 and 200 characters.');
  }
  if (certificateOrManifestRef.length < 3 || certificateOrManifestRef.length > 100) {
    throw new Error('Reliable disposal confirmation certificate/manifest reference is required.');
  }

  // Strictly require reliable private document storage reference — never fabricate confirmation!
  const documentStorageKeys = validateSecureWasteDocumentKeys(params.documentStorageKeys, {
    required: true,
    label: 'disposal confirmation documentation',
  });

  const disposalFeePaise = assertNonNegativeIntegerPaise(
    params.disposalFeePaise ?? 0,
    'disposalFeePaise'
  );

  const nowIso = params.nowIso || new Date().toISOString();
  const disposalCode = generateNextWasteCode(
    'WDSP',
    params.existingDisposals.map((d) => d.disposalCode),
    true,
    nowIso
  );
  const disposalId = sanitizeWasteId(`wdsp_${Date.now()}_${Math.floor(Math.random() * 10000)}`);

  const custodyNote = `Final disposal confirmed via ${disposalMethodReference} (Ref: ${certificateOrManifestRef}). Verified by ${params.actor.name}.`;

  const disposal: WasteDisposalRecord = {
    id: disposalId,
    disposalCode,
    branchId: params.handover.branchId,
    handoverId: params.handover.id,
    handoverCode: params.handover.handoverCode,
    collectionIds: [...params.handover.collectionIds],
    agencyId: params.handover.agencyId,
    agencyName: params.handover.agencyName,
    categoryId: params.handover.categoryId,
    categoryName: params.handover.categoryName,
    quantity: params.handover.quantity,
    unit: params.handover.unit,
    disposalDate,
    disposalMethodReference,
    certificateOrManifestRef,
    documentStorageKeys,
    disposalFeePaise,
    status: 'Disposal Confirmed',
    verifiedByUid: params.actor.uid,
    verifiedByName: params.actor.name,
    verifiedByRole: params.actor.role,
    verifiedAt: nowIso,
    ...(params.remarks?.trim() ? { remarks: params.remarks.trim().slice(0, 500) } : {}),
    ...(idempotencyKey ? { idempotencyKey } : {}),
    auditHistory: [
      buildCustodyEntry({
        stage: 'Disposal Confirmed',
        status: 'Disposal Confirmed',
        actor: params.actor,
        timestamp: nowIso,
        referenceId: certificateOrManifestRef,
        note: custodyNote,
      }),
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const updatedHandover: WasteHandoverRecord = {
    ...params.handover,
    status: 'Disposal Confirmed',
    disposalRecordId: disposalId,
    disposalCode,
    chainOfCustody: [
      ...params.handover.chainOfCustody,
      buildCustodyEntry({
        stage: 'Disposal Confirmed',
        status: 'Disposal Confirmed',
        actor: params.actor,
        timestamp: nowIso,
        referenceId: disposalCode,
        note: custodyNote,
      }),
    ],
    updatedAt: nowIso,
  };

  const linkedIdSet = new Set(params.handover.collectionIds);
  const updatedCollections: WasteCollectionRecord[] = params.linkedCollections
    .filter((c) => linkedIdSet.has(c.id))
    .map((col) => ({
      ...col,
      status: 'Disposal Confirmed',
      disposalId,
      disposalCode,
      custodyHistory: [
        ...col.custodyHistory,
        buildCustodyEntry({
          stage: 'Disposal Confirmed',
          status: 'Disposal Confirmed',
          actor: params.actor,
          timestamp: nowIso,
          referenceId: disposalCode,
          note: custodyNote,
        }),
      ],
      updatedAt: nowIso,
    }));

  return { disposal, updatedHandover, updatedCollections };
}

export function flagHandoverException(params: {
  actor: WasteActorContext;
  handover: WasteHandoverRecord;
  linkedCollections: WasteCollectionRecord[];
  reason: string;
  nowIso?: string;
}): {
  updatedHandover: WasteHandoverRecord;
  updatedCollections: WasteCollectionRecord[];
} {
  assertActiveWasteActor(params.actor);
  assertStaffCanAccessWasteBranch(params.actor, params.handover.branchId);
  if (!canRoleManageComplianceExceptions(params.actor.role)) {
    throw new Error('Permission denied: only Admin or Doctor may flag a handover exception.');
  }
  if (params.handover.status === 'Disposal Confirmed') {
    throw new Error('Cannot flag handover exception after disposal is already confirmed.');
  }
  const reason = params.reason.trim();
  if (reason.length < 5) {
    throw new Error('A documented exception reason (at least 5 characters) is required.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const updatedHandover: WasteHandoverRecord = {
    ...params.handover,
    status: 'Exception',
    chainOfCustody: [
      ...params.handover.chainOfCustody,
      buildCustodyEntry({
        stage: 'Handover Exception Flagged',
        status: 'Exception',
        actor: params.actor,
        timestamp: nowIso,
        note: reason,
      }),
    ],
    updatedAt: nowIso,
  };
  const linkedIdSet = new Set(params.handover.collectionIds);
  const updatedCollections = params.linkedCollections
    .filter((c) => linkedIdSet.has(c.id))
    .map((col) => ({
      ...col,
      status: 'Exception' as WasteCollectionStatus,
      custodyHistory: [
        ...col.custodyHistory,
        buildCustodyEntry({
          stage: 'Handover Exception Flagged',
          status: 'Exception',
          actor: params.actor,
          timestamp: nowIso,
          referenceId: params.handover.handoverCode,
          note: reason,
        }),
      ],
      updatedAt: nowIso,
    }));

  return { updatedHandover, updatedCollections };
}

// ============================================================================
// 6. COMPLIANCE CHECKLISTS & EXCEPTION / CORRECTIVE ACTION MANAGEMENT
// ============================================================================

export function createWasteComplianceChecklist(params: {
  actor: WasteActorContext;
  title: string;
  branchId: string;
  department: string;
  inspectionDate: string;
  items: WasteChecklistItemConfig[];
  completeNow?: boolean;
  existingChecklists: WasteComplianceChecklistRecord[];
  nowIso?: string;
}): WasteComplianceChecklistRecord {
  assertActiveWasteActor(params.actor);
  const branchId = assertStaffCanAccessWasteBranch(params.actor, params.branchId);
  if (!canRoleManageComplianceExceptions(params.actor.role)) {
    throw new Error('Permission denied: only Admin or Doctor may create internal waste checklists.');
  }
  const title = params.title.trim();
  const department = params.department.trim();
  if (title.length < 3 || title.length > 140) {
    throw new Error('Checklist title must be between 3 and 140 characters.');
  }
  if (!params.items || params.items.length === 0) {
    throw new Error('At least one checklist item is required.');
  }
  const inspectionDate = assertValidIsoDate(params.inspectionDate, 'inspectionDate');
  const completeNow = Boolean(params.completeNow);
  if (completeNow) {
    const uncheckedRequired = params.items.find((i) => i.required && !i.checked);
    if (uncheckedRequired) {
      throw new Error(
        `Cannot complete checklist snapshot: required item "${uncheckedRequired.label}" is unchecked.`
      );
    }
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const checklistCode = generateNextWasteCode(
    'WCHK',
    params.existingChecklists.map((c) => c.checklistCode),
    true,
    nowIso
  );

  return {
    id: sanitizeWasteId(`wchk_${Date.now()}_${Math.floor(Math.random() * 10000)}`),
    checklistCode,
    title,
    branchId,
    department: department || 'General Clinic',
    inspectionDate,
    items: params.items.map((item, idx) => ({
      id: item.id || `item_${idx + 1}`,
      label: item.label.trim().slice(0, 200),
      required: Boolean(item.required),
      checked: Boolean(item.checked),
      ...(item.notes?.trim() ? { notes: item.notes.trim().slice(0, 300) } : {}),
    })),
    status: completeNow ? 'Completed Snapshot' : 'Active Template',
    immutableSnapshot: completeNow,
    internalOperationalOnlyNotice: true,
    ...(completeNow
      ? {
          completedByUid: params.actor.uid,
          completedByName: params.actor.name,
          completedByRole: params.actor.role,
          completedAt: nowIso,
        }
      : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function assertChecklistMutable(existing: WasteComplianceChecklistRecord): void {
  if (existing.immutableSnapshot || existing.status === 'Completed Snapshot') {
    throw new Error(
      `Historical compliance checklist ${existing.checklistCode} is immutable and cannot be modified.`
    );
  }
}

export function reportWasteComplianceException(params: {
  actor: WasteActorContext;
  branchId: string;
  department: string;
  exceptionType: WasteExceptionType;
  severity: WasteExceptionSeverity;
  description: string;
  linkedCollectionId?: string;
  linkedHandoverId?: string;
  linkedStorageLocationId?: string;
  idempotencyKey?: string;
  existingExceptions: WasteComplianceExceptionRecord[];
  nowIso?: string;
}): WasteComplianceExceptionRecord {
  assertActiveWasteActor(params.actor);
  const branchId = assertStaffCanAccessWasteBranch(params.actor, params.branchId);
  if (!canRoleReportWasteException(params.actor.role)) {
    throw new Error(
      `Permission denied: role "${params.actor.role}" is not permitted to report waste compliance exceptions.`
    );
  }

  const idempotencyKey = params.idempotencyKey?.trim().slice(0, 128);
  if (idempotencyKey) {
    const existingMatch = params.existingExceptions.find(
      (e) => e.idempotencyKey && e.idempotencyKey === idempotencyKey
    );
    if (existingMatch) return existingMatch;
  }

  const department = params.department.trim();
  const description = params.description.trim();
  if (department.length < 2 || department.length > 80) {
    throw new Error('Department is required (2-80 characters).');
  }
  if (description.length < 10 || description.length > 1000) {
    throw new Error('Exception description must be between 10 and 1000 characters.');
  }
  if (!WASTE_EXCEPTION_TYPES.includes(params.exceptionType)) {
    throw new Error(`Invalid waste exception type "${params.exceptionType}".`);
  }
  if (!WASTE_EXCEPTION_SEVERITIES.includes(params.severity)) {
    throw new Error(`Invalid severity "${params.severity}".`);
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const exceptionCode = generateNextWasteCode(
    'WEX',
    params.existingExceptions.map((e) => e.exceptionCode),
    true,
    nowIso
  );

  return {
    id: sanitizeWasteId(`wex_${Date.now()}_${Math.floor(Math.random() * 10000)}`),
    exceptionCode,
    branchId,
    department,
    exceptionType: params.exceptionType,
    severity: params.severity,
    description,
    ...(params.linkedCollectionId ? { linkedCollectionId: params.linkedCollectionId } : {}),
    ...(params.linkedHandoverId ? { linkedHandoverId: params.linkedHandoverId } : {}),
    ...(params.linkedStorageLocationId
      ? { linkedStorageLocationId: params.linkedStorageLocationId }
      : {}),
    reportedByUid: params.actor.uid,
    reportedByName: params.actor.name,
    reportedByRole: params.actor.role,
    reportedAt: nowIso,
    status: 'Open',
    history: [
      buildCustodyEntry({
        stage: 'Exception Reported',
        status: 'Open',
        actor: params.actor,
        timestamp: nowIso,
        note: `[${params.severity}] ${params.exceptionType}: ${description}`,
      }),
    ],
    ...(idempotencyKey ? { idempotencyKey } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function assignWasteCorrectiveAction(params: {
  actor: WasteActorContext;
  existing: WasteComplianceExceptionRecord;
  assigneeUid: string;
  assigneeName: string;
  assigneeRole: StaffRole;
  correctiveActionPlan: string;
  targetResolutionDate: string;
  nowIso?: string;
}): WasteComplianceExceptionRecord {
  assertActiveWasteActor(params.actor);
  assertStaffCanAccessWasteBranch(params.actor, params.existing.branchId);
  if (!canRoleManageComplianceExceptions(params.actor.role)) {
    throw new Error('Permission denied: only Admin or Doctor may assign waste corrective actions.');
  }
  if (params.existing.status === 'Closed') {
    throw new Error(
      `Closed compliance exception ${params.existing.exceptionCode} is immutable and cannot be modified.`
    );
  }
  const plan = params.correctiveActionPlan.trim();
  if (plan.length < 5 || plan.length > 1000) {
    throw new Error('Corrective action plan must be between 5 and 1000 characters.');
  }
  const targetResolutionDate = assertValidIsoDate(
    params.targetResolutionDate,
    'targetResolutionDate'
  );
  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...params.existing,
    status: 'Corrective Action Assigned',
    assignedToUid: params.assigneeUid.trim(),
    assignedToName: params.assigneeName.trim(),
    assignedToRole: params.assigneeRole,
    correctiveActionPlan: plan,
    targetResolutionDate,
    history: [
      ...params.existing.history,
      buildCustodyEntry({
        stage: 'Corrective Action Assigned',
        status: 'Corrective Action Assigned',
        actor: params.actor,
        timestamp: nowIso,
        note: `Assigned to ${params.assigneeName} (${params.assigneeRole}), target ${targetResolutionDate}: ${plan}`,
      }),
    ],
    updatedAt: nowIso,
  };
}

export function resolveWasteComplianceException(params: {
  actor: WasteActorContext;
  existing: WasteComplianceExceptionRecord;
  resolutionNotes: string;
  resolutionEvidenceKeys?: string[];
  nowIso?: string;
}): WasteComplianceExceptionRecord {
  assertActiveWasteActor(params.actor);
  assertStaffCanAccessWasteBranch(params.actor, params.existing.branchId);
  const isAssignee =
    Boolean(params.existing.assignedToUid) && params.existing.assignedToUid === params.actor.uid;
  if (!canRoleManageComplianceExceptions(params.actor.role) && !isAssignee) {
    throw new Error(
      'Permission denied: only Admin, Doctor, or the assigned staff member may record corrective action resolution.'
    );
  }
  if (params.existing.status === 'Closed') {
    throw new Error(
      `Closed compliance exception ${params.existing.exceptionCode} is immutable and cannot be modified.`
    );
  }
  const resolutionNotes = params.resolutionNotes.trim();
  if (resolutionNotes.length < 5 || resolutionNotes.length > 1000) {
    throw new Error('Resolution notes must be between 5 and 1000 characters.');
  }
  const evidenceKeys = validateSecureWasteDocumentKeys(params.resolutionEvidenceKeys, {
    required: false,
    label: 'corrective action evidence',
  });
  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...params.existing,
    status: 'Resolved',
    resolutionNotes,
    resolutionEvidenceKeys: evidenceKeys,
    resolvedByUid: params.actor.uid,
    resolvedByName: params.actor.name,
    resolvedAt: nowIso,
    history: [
      ...params.existing.history,
      buildCustodyEntry({
        stage: 'Corrective Action Resolved',
        status: 'Resolved',
        actor: params.actor,
        timestamp: nowIso,
        note: resolutionNotes,
      }),
    ],
    updatedAt: nowIso,
  };
}

export function closeWasteComplianceException(params: {
  actor: WasteActorContext;
  existing: WasteComplianceExceptionRecord;
  closureNote?: string;
  nowIso?: string;
}): WasteComplianceExceptionRecord {
  assertActiveWasteActor(params.actor);
  assertStaffCanAccessWasteBranch(params.actor, params.existing.branchId);
  if (!canRoleManageComplianceExceptions(params.actor.role)) {
    throw new Error('Permission denied: only Admin or Doctor may verify and close compliance exceptions.');
  }
  if (params.existing.status === 'Closed') {
    throw new Error(`Compliance exception ${params.existing.exceptionCode} is already closed and immutable.`);
  }
  if (params.existing.status !== 'Resolved') {
    throw new Error(
      `Compliance exception ${params.existing.exceptionCode} must be Resolved before closing.`
    );
  }
  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...params.existing,
    status: 'Closed',
    closedByUid: params.actor.uid,
    closedByName: params.actor.name,
    closedAt: nowIso,
    history: [
      ...params.existing.history,
      buildCustodyEntry({
        stage: 'Exception Closed (Immutable)',
        status: 'Closed',
        actor: params.actor,
        timestamp: nowIso,
        note: params.closureNote?.trim() || 'Resolution verified and compliance record locked.',
      }),
    ],
    updatedAt: nowIso,
  };
}

// ============================================================================
// 7. ZERO-PII AGGREGATE DASHBOARD & AGENCY SUMMARY
// ============================================================================

export function buildZeroPiiAgencySummary(params: {
  agency: WasteAgencyVendor;
  handovers: WasteHandoverRecord[];
  disposals: WasteDisposalRecord[];
}) {
  const agencyHandovers = params.handovers.filter((h) => h.agencyId === params.agency.id);
  const agencyDisposals = params.disposals.filter((d) => d.agencyId === params.agency.id);
  const totalServiceChargesPaise =
    agencyHandovers.reduce((sum, h) => sum + (h.serviceChargePaise || 0), 0) +
    agencyDisposals.reduce((sum, d) => sum + (d.disposalFeePaise || 0), 0);

  return {
    agencyId: params.agency.id,
    agencyCode: params.agency.agencyCode,
    agencyName: params.agency.name,
    authorizationReference: params.agency.authorizationReference,
    active: params.agency.active,
    branchIds: [...params.agency.branchIds],
    totalHandoversCount: agencyHandovers.length,
    confirmedDisposalsCount: agencyDisposals.filter((d) => d.status === 'Disposal Confirmed').length,
    pendingDisposalCount: agencyHandovers.filter((h) => h.status === 'Handed Over').length,
    totalServiceChargesPaise,
  };
}

export function computeWasteDashboardMetrics(params: {
  categories: WasteCategoryConfig[];
  collections: WasteCollectionRecord[];
  storageLocations: WasteStorageLocation[];
  handovers: WasteHandoverRecord[];
  disposals: WasteDisposalRecord[];
  exceptions: WasteComplianceExceptionRecord[];
  branchFilter?: string;
  nowIso?: string;
}): WasteDashboardMetrics {
  const nowIso = params.nowIso || new Date().toISOString();
  const branchScope = params.branchFilter && params.branchFilter !== 'all' ? params.branchFilter : 'all';

  const matchesBranch = (branchId: string) => branchScope === 'all' || branchId === branchScope;

  const collections = params.collections.filter((c) => matchesBranch(c.branchId));
  const storageLocations = params.storageLocations.filter((l) => matchesBranch(l.branchId));
  const handovers = params.handovers.filter((h) => matchesBranch(h.branchId));
  const disposals = params.disposals.filter((d) => matchesBranch(d.branchId));
  const exceptions = params.exceptions.filter((e) => matchesBranch(e.branchId));

  const categoryMap = new Map(params.categories.map((c) => [c.id, c]));
  const storageMap = new Map(storageLocations.map((l) => [l.id, l]));

  // 1. Waste by category
  const byCategoryAcc = new Map<
    string,
    {
      categoryId: string;
      categoryName: string;
      categoryType: WasteCategoryType;
      totalQuantity: number;
      unit: WasteQuantityUnit;
      collectionsCount: number;
    }
  >();
  for (const col of collections) {
    const key = `${col.categoryId}__${col.unit}`;
    const existing = byCategoryAcc.get(key);
    if (existing) {
      existing.totalQuantity = Math.round((existing.totalQuantity + col.quantity) * 1000) / 1000;
      existing.collectionsCount += 1;
    } else {
      byCategoryAcc.set(key, {
        categoryId: col.categoryId,
        categoryName: col.categoryName,
        categoryType: col.categoryType,
        totalQuantity: col.quantity,
        unit: col.unit,
        collectionsCount: 1,
      });
    }
  }

  // 2. Department-wise collection summaries
  const deptAcc = new Map<
    string,
    { department: string; totalQuantity: number; collectionsCount: number; pendingHandoverCount: number }
  >();
  for (const col of collections) {
    const isPendingHandover =
      col.status === 'Recorded' ||
      col.status === 'Verified' ||
      col.status === 'In Temporary Storage' ||
      col.status === 'Pending Handover';
    const existing = deptAcc.get(col.department);
    if (existing) {
      existing.totalQuantity = Math.round((existing.totalQuantity + col.quantity) * 1000) / 1000;
      existing.collectionsCount += 1;
      if (isPendingHandover) existing.pendingHandoverCount += 1;
    } else {
      deptAcc.set(col.department, {
        department: col.department,
        totalQuantity: col.quantity,
        collectionsCount: 1,
        pendingHandoverCount: isPendingHandover ? 1 : 0,
      });
    }
  }

  // 3. Overdue temporary storage & storage summaries
  let overdueStorageAlertsCount = 0;
  const overdueByLocation = new Map<string, number>();
  for (const col of collections) {
    const loc = col.storageLocationId ? storageMap.get(col.storageLocationId) : undefined;
    const cat = categoryMap.get(col.categoryId);
    if (isStoredCollectionOverdue({ collection: col, storageLocation: loc, category: cat, nowIso })) {
      overdueStorageAlertsCount += 1;
      if (col.storageLocationId) {
        overdueByLocation.set(
          col.storageLocationId,
          (overdueByLocation.get(col.storageLocationId) || 0) + 1
        );
      }
    }
  }

  const temporaryStorageSummary = storageLocations.map((loc) => {
    const stockEntries = Object.values(loc.categoryStock || {});
    const totalStoredQuantity =
      Math.round(stockEntries.reduce((sum, s) => sum + (s.quantity || 0), 0) * 1000) / 1000;
    return {
      locationId: loc.id,
      locationName: loc.name,
      branchId: loc.branchId,
      totalStoredQuantity,
      categoryBreakdownCount: stockEntries.filter((s) => s.quantity > 0).length,
      overdueCollectionsCount: overdueByLocation.get(loc.id) || 0,
      maxHoldingHours: loc.maxHoldingHours,
    };
  });

  // 4. Monthly trends (YYYY-MM)
  const monthAcc = new Map<
    string,
    { month: string; totalQuantity: number; collectionsCount: number; confirmedDisposalsCount: number }
  >();
  for (const col of collections) {
    const month = col.collectionDate.slice(0, 7);
    const existing = monthAcc.get(month) || {
      month,
      totalQuantity: 0,
      collectionsCount: 0,
      confirmedDisposalsCount: 0,
    };
    existing.totalQuantity = Math.round((existing.totalQuantity + col.quantity) * 1000) / 1000;
    existing.collectionsCount += 1;
    monthAcc.set(month, existing);
  }
  for (const disp of disposals) {
    if (disp.status !== 'Disposal Confirmed') continue;
    const month = disp.disposalDate.slice(0, 7);
    const existing = monthAcc.get(month) || {
      month,
      totalQuantity: 0,
      collectionsCount: 0,
      confirmedDisposalsCount: 0,
    };
    existing.confirmedDisposalsCount += 1;
    monthAcc.set(month, existing);
  }

  const pendingHandoversCount = collections.filter(
    (c) =>
      c.status === 'Recorded' ||
      c.status === 'Verified' ||
      c.status === 'In Temporary Storage' ||
      c.status === 'Pending Handover'
  ).length;

  const handedOverAwaitingDisposalCount = handovers.filter(
    (h) => h.status === 'Handed Over'
  ).length;

  const disposalConfirmationsCount = disposals.filter(
    (d) => d.status === 'Disposal Confirmed'
  ).length;

  const openExceptionsCount = exceptions.filter(
    (e) => e.status !== 'Closed' && e.status !== 'Resolved'
  ).length;

  const openCorrectiveActionsCount = exceptions.filter(
    (e) => e.status === 'Corrective Action Assigned' || e.status === 'In Progress'
  ).length;

  const totalWasteServiceCostPaise =
    handovers.reduce((sum, h) => sum + (h.serviceChargePaise || 0), 0) +
    disposals.reduce((sum, d) => sum + (d.disposalFeePaise || 0), 0);

  return {
    branchScope,
    totalCollectionsCount: collections.length,
    wasteByCategory: Array.from(byCategoryAcc.values()).sort(
      (a, b) => b.totalQuantity - a.totalQuantity
    ),
    departmentSummary: Array.from(deptAcc.values()).sort(
      (a, b) => b.totalQuantity - a.totalQuantity
    ),
    pendingHandoversCount,
    handedOverAwaitingDisposalCount,
    temporaryStorageSummary,
    overdueStorageAlertsCount,
    disposalConfirmationsCount,
    openExceptionsCount,
    openCorrectiveActionsCount,
    totalWasteServiceCostPaise,
    monthlyTrends: Array.from(monthAcc.values()).sort((a, b) => a.month.localeCompare(b.month)),
  };
}
