import {
  ClinicAssetRecord,
  ClinicAssetMaintenanceSchedule,
  ClinicAssetRepairRecord,
  StaffRole,
  StaffMember,
} from '../types/clinic';
import { canStaffAccessBranch, resolveRecordBranchId } from './branchIsolation';
import { toPaise } from './financeMath';

export interface AssetActorContext {
  uid: string;
  name: string;
  role: StaffRole;
  status?: StaffMember['status'] | 'active' | 'pending' | 'suspended' | 'rejected';
  branchId?: string;
  branchIds?: string[];
}

export function sanitizeAssetId(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (cleaned || `ast_${Date.now()}`).slice(0, 120);
}

export function assertActiveAssetActor(actor?: AssetActorContext | null): void {
  if (!actor || !actor.uid) {
    throw new Error('Authentication required for clinic asset management.');
  }
  if (actor.status && actor.status !== 'active') {
    throw new Error('Access denied: only active clinic staff accounts may manage assets.');
  }
}

export function canRoleManageAssets(role?: StaffRole | null): boolean {
  return role === 'Admin' || role === 'Doctor';
}

export function assertStaffCanManageAssets(actor: AssetActorContext, recordBranchId?: string): string {
  assertActiveAssetActor(actor);
  if (!canRoleManageAssets(actor.role)) {
    throw new Error('Access denied: only Admin or authorized supervisory staff can create or modify asset records.');
  }
  const branchId = resolveRecordBranchId(recordBranchId || actor.branchId);
  if (!canStaffAccessBranch(actor, branchId)) {
    throw new Error(`Branch isolation denied: staff member ${actor.name} is not authorized for branch ${branchId}.`);
  }
  return branchId;
}

export function createClinicAsset(params: {
  actor: AssetActorContext;
  assetCode: string;
  name: string;
  category: ClinicAssetRecord['category'];
  manufacturer: string;
  model: string;
  serialNumber?: string;
  branchId: string;
  department: string;
  purchaseDate: string;
  purchaseCost: number; // in INR
  supplierName?: string;
  warrantyStartDate: string;
  warrantyEndDate: string;
  warrantyProvider?: string;
  requiresCalibration: boolean;
  notes?: string;
  existingAssets?: ClinicAssetRecord[];
  nowIso?: string;
}): ClinicAssetRecord {
  const { actor, assetCode, name, category, manufacturer, model, branchId, department, purchaseDate, purchaseCost, warrantyStartDate, warrantyEndDate, requiresCalibration } = params;
  const verifiedBranchId = assertStaffCanManageAssets(actor, branchId);

  const cleanCode = (assetCode || '').trim();
  const cleanName = (name || '').trim();
  if (!cleanCode || !cleanName) {
    throw new Error('Asset code and asset name are required.');
  }

  // Duplicate asset code check
  if (params.existingAssets && params.existingAssets.some((a) => a.assetCode.toLowerCase() === cleanCode.toLowerCase())) {
    throw new Error(`Asset with code ${cleanCode} already exists.`);
  }

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    id: sanitizeAssetId(`ast_${cleanCode}_${Date.now()}`),
    assetCode: cleanCode.slice(0, 64),
    name: cleanName.slice(0, 128),
    category,
    manufacturer: manufacturer.trim().slice(0, 128),
    model: model.trim().slice(0, 128),
    ...(params.serialNumber ? { serialNumber: params.serialNumber.trim().slice(0, 64) } : {}),
    branchId: verifiedBranchId,
    department: department.trim().slice(0, 64),
    purchaseDate,
    purchaseCostPaise: Math.max(0, toPaise(purchaseCost)),
    ...(params.supplierName ? { supplierName: params.supplierName.trim().slice(0, 128) } : {}),
    warrantyStartDate,
    warrantyEndDate,
    ...(params.warrantyProvider ? { warrantyProvider: params.warrantyProvider.trim().slice(0, 128) } : {}),
    operationalStatus: 'Active',
    requiresCalibration: Boolean(requiresCalibration),
    calibrationResult: requiresCalibration ? 'Pending' : undefined,
    ...(params.notes ? { notes: params.notes.trim().slice(0, 500) } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function recordAssetCalibration(params: {
  actor: AssetActorContext;
  asset: ClinicAssetRecord;
  calibrationDate: string;
  nextDueDate: string;
  result: 'Passed' | 'Failed';
  verifierName: string;
  nowIso?: string;
}): ClinicAssetRecord {
  const { actor, asset, calibrationDate, nextDueDate, result, verifierName } = params;
  assertActiveAssetActor(actor);
  if (actor.role !== 'Admin' && actor.role !== 'Doctor') {
    throw new Error('Access denied: only authorized supervisory personnel may verify asset calibration.');
  }
  const branchId = resolveRecordBranchId(asset.branchId);
  if (!canStaffAccessBranch(actor, branchId)) {
    throw new Error(`Branch isolation denied for calibrating asset in branch ${branchId}.`);
  }

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...asset,
    lastCalibrationDate: calibrationDate,
    nextCalibrationDueDate: nextDueDate,
    calibrationResult: result,
    calibrationVerifierName: verifierName.trim().slice(0, 128),
    operationalStatus: result === 'Passed' ? 'Active' : 'Out of Service',
    updatedAt: nowIso,
  };
}

export function transitionAssetStatus(params: {
  actor: AssetActorContext;
  asset: ClinicAssetRecord;
  newStatus: ClinicAssetRecord['operationalStatus'];
  reason?: string;
  nowIso?: string;
}): ClinicAssetRecord {
  const { actor, asset, newStatus, reason } = params;
  assertStaffCanManageAssets(actor, asset.branchId);

  if ((newStatus === 'Retired' || newStatus === 'Disposed') && actor.role !== 'Admin') {
    throw new Error('Access denied: only Admin staff can approve retirement or disposal of clinic assets.');
  }
  if ((newStatus === 'Retired' || newStatus === 'Disposed') && (!reason || reason.trim().length < 5)) {
    throw new Error('Retiring or disposing an asset requires a detailed confirmation reason (min 5 characters).');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...asset,
    operationalStatus: newStatus,
    ...(reason ? { notes: `[Status -> ${newStatus}]: ${reason.trim().slice(0, 400)}`.slice(0, 500) } : {}),
    updatedAt: nowIso,
  };
}
