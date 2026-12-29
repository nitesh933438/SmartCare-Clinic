/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Appointment,
  BillingRefund,
  BranchStockTransfer,
  ClinicBranch,
  DispensingRecord,
  DoctorSetting,
  Expense,
  Invoice,
  Medicine,
  MedicineBatch,
  Patient,
  PatientVisit,
  PaymentRecord,
  StaffLeaveRequest,
  StaffMember,
  StaffRole,
  StockMovementRecord,
  UserProfile,
} from '../types/clinic';
import { daysBetweenIso } from './analyticsEngine';
import { toPaise } from './financeMath';
import { parseTimeToMinutes } from './patientPortal';
import type { FefoSelectionResult } from './pharmacyIntegrity';

export const DEFAULT_BRANCH_ID = 'branch-main';

export function resolveRecordBranchId(recordBranchId?: string | null): string {
  const clean = typeof recordBranchId === 'string' ? recordBranchId.trim() : '';
  return clean || DEFAULT_BRANCH_ID;
}

/**
 * 1. Branch Authorization Checks
 */
export function canStaffAccessBranch(
  staff:
    | Pick<StaffMember, 'role' | 'branchId' | 'branchIds'>
    | Pick<UserProfile, 'role' | 'branchId' | 'branchIds'>
    | { role?: StaffRole; branchId?: string; branchIds?: string[] }
    | undefined
    | null,
  targetBranchId: string
): boolean {
  if (!staff) return false;
  if (staff.role === 'Admin') return true;

  const currentBranch = 'branchId' in staff ? staff.branchId : undefined;
  const currentBranches = 'branchIds' in staff ? staff.branchIds : undefined;

  if (currentBranch && currentBranch === targetBranchId) return true;
  if (Array.isArray(currentBranches) && currentBranches.includes(targetBranchId)) return true;

  // Backward-compatible fallback: unassigned legacy staff access only primary branch
  if (!currentBranch && (!currentBranches || currentBranches.length === 0)) {
    return targetBranchId === DEFAULT_BRANCH_ID;
  }

  return false;
}

/**
 * Maximum values allowed in a single Firestore `in` query clause.
 */
export const FIRESTORE_BRANCH_IN_QUERY_LIMIT = 30;

/**
 * Canonical map of all 61 Firestore collections whose staff read/list rules
 * require canStaffAccessBranch(...), mapped to the exact field checked in
 * firestore.rules. Kept in sync with firestore.rules and tested by unit tests.
 */
export const BRANCH_SCOPED_COLLECTION_FIELD_MAP: Readonly<Record<string, string>> = Object.freeze({
  adverseDrugReactions: 'branchId',
  appointments: 'branchId',
  cashRegisterSessions: 'branchId',
  clinicalHandovers: 'branchId',
  clinicalQaCases: 'branchId',
  clinicalReferrals: 'referringBranchId',
  clinicalSafetyObservations: 'branchId',
  consultations: 'branchId',
  crmEngagementTasks: 'branchId',
  diagnosticOrders: 'orderingBranchId',
  diagnosticSamples: 'branchId',
  dischargeSummaries: 'branchId',
  dispensings: 'branchId',
  emergencyCartInspections: 'branchId',
  emergencyCarts: 'branchId',
  emergencyEvents: 'branchId',
  emergencyReplenishments: 'branchId',
  expenses: 'branchId',
  externalMedicalRecords: 'branchId',
  financialAdjustments: 'branchId',
  financialAssistanceApplications: 'branchId',
  followUpRecalls: 'branchId',
  followUps: 'branchId',
  invoices: 'branchId',
  legalDocuments: 'branchId',
  legalRenewalTasks: 'branchId',
  medicalCertificates: 'branchId',
  medicalElectricalAssets: 'branchId',
  medicalElectricalInspections: 'branchId',
  medicalGasCylinders: 'branchId',
  medicalGasInspections: 'branchId',
  medicalGasRefills: 'branchId',
  medicineBatches: 'branchId',
  medicines: 'branchId',
  patientAllergies: 'branchId',
  patientDocuments: 'branchId',
  patientInsuranceProfiles: 'branchId',
  patientSafetyAlerts: 'branchId',
  patientSafetyIncidents: 'branchId',
  patients: 'branchId',
  paymentReconciliations: 'branchId',
  payments: 'branchId',
  payrollRuns: 'branchId',
  prescriptions: 'branchId',
  procurementRequests: 'branchId',
  purchaseInvoices: 'branchId',
  purchaseReceipts: 'branchId',
  purchases: 'branchId',
  staff: 'branchId',
  stockMovements: 'branchId',
  supplierPayments: 'branchId',
  telemedicineConsents: 'branchId',
  telemedicineSessions: 'branchId',
  vaccinationRecords: 'branchId',
  visitClosures: 'branchId',
  visits: 'branchId',
  waterQualityTests: 'branchId',
  waterSanitationInspections: 'branchId',
  waterSources: 'branchId',
  workflowTasks: 'branchId',
  workplaceSafetyInspections: 'branchId',
});

export type StaffBranchQueryScope =
  | { mode: 'all'; branchIds: string[] }
  | { mode: 'scoped'; branchIds: string[] }
  | { mode: 'none'; branchIds: string[] };

export function isValidFirestoreBranchId(branchId: unknown): branchId is string {
  if (typeof branchId !== 'string') return false;
  const trimmed = branchId.trim();
  if (!trimmed || trimmed.length > 64) return false;
  return trimmed.toLowerCase() !== 'all';
}

export function isBranchScopedCollection(collectionName: string): boolean {
  return Object.prototype.hasOwnProperty.call(BRANCH_SCOPED_COLLECTION_FIELD_MAP, collectionName);
}

export function getBranchFieldForCollection(collectionName: string): string | null {
  return isBranchScopedCollection(collectionName)
    ? BRANCH_SCOPED_COLLECTION_FIELD_MAP[collectionName]
    : null;
}

/**
 * Resolves the exact Firestore query scope for an authenticated staff user.
 * - Admin: global access (`mode: 'all'`).
 * - Non-admin: union of valid non-'all' `branchId` + `branchIds`.
 * - Non-admin with zero valid branches: fail closed (`mode: 'none'`).
 */
export function resolveStaffAuthorizedBranchIds(
  staff:
    | Pick<StaffMember, 'role' | 'branchId' | 'branchIds'>
    | Pick<UserProfile, 'role' | 'branchId' | 'branchIds'>
    | { role?: StaffRole | string; branchId?: string | null; branchIds?: string[] | null }
    | undefined
    | null
): StaffBranchQueryScope {
  if (!staff) {
    return { mode: 'none', branchIds: [] };
  }
  if (staff.role === 'Admin') {
    return { mode: 'all', branchIds: [] };
  }

  const authorized = new Set<string>();
  if (isValidFirestoreBranchId(staff.branchId)) {
    authorized.add(staff.branchId.trim());
  }
  if (Array.isArray(staff.branchIds)) {
    for (const rawId of staff.branchIds) {
      if (isValidFirestoreBranchId(rawId)) {
        authorized.add(rawId.trim());
      }
    }
  }

  const branchIds = Array.from(authorized);
  if (branchIds.length === 0) {
    return { mode: 'none', branchIds: [] };
  }
  return { mode: 'scoped', branchIds };
}

export type BranchQueryBatch =
  | { kind: 'unrestricted' }
  | { kind: 'eq'; field: string; value: string }
  | { kind: 'in'; field: string; values: string[] };

/**
 * Plans Firestore query batches for a branch-scoped collection.
 * Returns `null` when the caller must fail closed without issuing any query.
 * Optional `requestedBranchId` narrows the query ONLY if authorized by `scope`.
 */
export function planBranchScopedFirestoreBatches(
  collectionName: string,
  scope: StaffBranchQueryScope | null | undefined,
  requestedBranchId?: string | null
): BranchQueryBatch[] | null {
  const field = getBranchFieldForCollection(collectionName);
  if (!field) {
    return [{ kind: 'unrestricted' }];
  }
  if (!scope || scope.mode === 'none') {
    return null;
  }

  const hasValidRequested = isValidFirestoreBranchId(requestedBranchId);
  const requested = hasValidRequested ? requestedBranchId.trim() : null;

  if (scope.mode === 'all') {
    if (requested) {
      return [{ kind: 'eq', field, value: requested }];
    }
    return [{ kind: 'unrestricted' }];
  }

  // Non-admin scoped staff
  if (requested) {
    if (!scope.branchIds.includes(requested)) {
      return null;
    }
    return [{ kind: 'eq', field, value: requested }];
  }

  if (scope.branchIds.length === 0) {
    return null;
  }
  if (scope.branchIds.length === 1) {
    return [{ kind: 'eq', field, value: scope.branchIds[0] }];
  }

  const batches: BranchQueryBatch[] = [];
  for (let i = 0; i < scope.branchIds.length; i += FIRESTORE_BRANCH_IN_QUERY_LIMIT) {
    const chunk = scope.branchIds.slice(i, i + FIRESTORE_BRANCH_IN_QUERY_LIMIT);
    if (chunk.length === 1) {
      batches.push({ kind: 'eq', field, value: chunk[0] });
    } else if (chunk.length > 1) {
      batches.push({ kind: 'in', field, values: chunk });
    }
  }
  return batches.length > 0 ? batches : null;
}

/**
 * Cross-branch clinical access rule for Doctors
 */
export function canDoctorAccessPatientCrossBranch(
  doctor:
    | Pick<StaffMember, 'role' | 'branchId' | 'branchIds'>
    | { role?: StaffRole; branchId?: string; branchIds?: string[] }
    | undefined
    | null,
  targetBranchId: string,
  isClinicalConsultation: boolean = true
): { allowed: boolean; reason: string } {
  if (!doctor) {
    return { allowed: false, reason: 'Unauthenticated or missing physician profile.' };
  }

  if (doctor.role === 'Admin') {
    return { allowed: true, reason: 'Clinic Admin has system-wide clinical supervision authority.' };
  }

  if (doctor.role !== 'Doctor') {
    return {
      allowed: false,
      reason: 'Only licensed Medical Practitioners may request cross-branch clinical history.',
    };
  }

  if (canStaffAccessBranch(doctor, targetBranchId)) {
    return { allowed: true, reason: 'Physician is assigned to this branch.' };
  }

  if (isClinicalConsultation) {
    return {
      allowed: true,
      reason: 'Cross-branch clinical access authorized for attending physician in outpatient consultation.',
    };
  }

  return {
    allowed: false,
    reason: 'Physician is not assigned to this branch and no active clinical encounter exists.',
  };
}

/**
 * Filter patient visits based on staff branch assignment and cross-branch permissions.
 */
export function filterPatientVisitsForStaff<T extends PatientVisit>(
  visits: T[],
  staff: { role?: StaffRole; branchId?: string; branchIds?: string[] } | undefined | null,
  activeBranchId: string,
  allowCrossBranchClinicalView: boolean = false
): T[] {
  if (!staff) return [];
  if (staff.role === 'Admin') return visits;

  return visits.filter((v) => {
    const visitBranch = resolveRecordBranchId(v.branchId);
    if (visitBranch === activeBranchId && canStaffAccessBranch(staff, visitBranch)) return true;
    if (canStaffAccessBranch(staff, visitBranch)) return true;
    if (staff.role === 'Doctor' && allowCrossBranchClinicalView) return true;
    return false;
  });
}

/**
 * 2. Appointment Branch Isolation & Doctor Availability
 */
export function canDoctorServeBranch(
  doctor: DoctorSetting,
  targetBranchId: string
): boolean {
  if (doctor.branchId && doctor.branchId === targetBranchId) return true;
  if (Array.isArray(doctor.branchIds) && doctor.branchIds.includes(targetBranchId)) return true;
  if (!doctor.branchId && (!doctor.branchIds || doctor.branchIds.length === 0)) {
    return targetBranchId === DEFAULT_BRANCH_ID;
  }
  return false;
}

function getWeekdayShort(dateIso: string): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  if (!y || !m || !d) return '';
  const dt = new Date(Date.UTC(y, m - 1, d));
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return days[dt.getUTCDay()] || '';
}

export function validateAppointmentBranch(params: {
  branch: ClinicBranch;
  doctor: DoctorSetting;
  date: string;
  time: string;
  approvedLeaves?: StaffLeaveRequest[];
}): { valid: boolean; reason?: string } {
  const { branch, doctor, date, time, approvedLeaves = [] } = params;

  if (!branch.active) {
    return { valid: false, reason: `Clinic branch ${branch.name} (${branch.code}) is currently inactive.` };
  }

  if (!doctor.active) {
    return { valid: false, reason: `Doctor ${doctor.name} is currently inactive.` };
  }

  if (!canDoctorServeBranch(doctor, branch.id)) {
    return {
      valid: false,
      reason: `Dr. ${doctor.name} is not assigned to practice at branch ${branch.name}.`,
    };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { valid: false, reason: `Invalid appointment date format: ${date}. Expected YYYY-MM-DD.` };
  }

  const slotMinutes = parseTimeToMinutes(time);
  if (slotMinutes === null) {
    return { valid: false, reason: `Invalid appointment time format: ${time}. Expected hh:mm AM/PM.` };
  }

  // Validate branch opening/closing hours when both parse cleanly
  const openMins = parseTimeToMinutes(branch.openingHours || '');
  const closeMins = parseTimeToMinutes(branch.closingHours || '');
  if (openMins !== null && closeMins !== null && closeMins > openMins) {
    if (slotMinutes < openMins || slotMinutes >= closeMins) {
      return {
        valid: false,
        reason: `Selected time (${time}) is outside ${branch.name} operating hours (${branch.openingHours} - ${branch.closingHours}).`,
      };
    }
  }

  // Validate doctor's working day
  const weekday = getWeekdayShort(date);
  if (
    weekday &&
    Array.isArray(doctor.workingDays) &&
    doctor.workingDays.length > 0 &&
    !doctor.workingDays.some((wd) => wd.toLowerCase().startsWith(weekday.toLowerCase()))
  ) {
    return {
      valid: false,
      reason: `Dr. ${doctor.name} is not scheduled on ${weekday} (${date}).`,
    };
  }

  // Check approved leaves overlapping this date
  const conflictingLeave = approvedLeaves.find(
    (lv) =>
      lv.status === 'Approved' &&
      (lv.staffId === doctor.staffId ||
        lv.staffId === doctor.id ||
        lv.staffName.trim().toLowerCase() === doctor.name.trim().toLowerCase()) &&
      date >= lv.startDate &&
      date <= lv.endDate
  );
  if (conflictingLeave) {
    return {
      valid: false,
      reason: `Dr. ${doctor.name} has approved leave (${conflictingLeave.startDate} to ${conflictingLeave.endDate}).`,
    };
  }

  return { valid: true };
}

/**
 * 3. Branch-Specific Pharmacy Inventory & FEFO
 */
export function selectFefoBatchAllocationsForBranch(params: {
  medicine: Medicine;
  batches: MedicineBatch[];
  requestedQty: number;
  branchId: string;
  todayIso: string;
}): FefoSelectionResult {
  const { medicine, batches, requestedQty, branchId, todayIso } = params;

  if (!Number.isFinite(requestedQty) || requestedQty <= 0 || Math.floor(requestedQty) !== requestedQty) {
    throw new Error(`Invalid stock quantity (${requestedQty}) for ${medicine.name}.`);
  }

  const allMedBatches = batches.filter((b) => b.medicineId === medicine.id);
  const branchBatches = allMedBatches.filter(
    (b) => resolveRecordBranchId(b.branchId) === branchId
  );

  if (branchBatches.length === 0) {
    throw new Error(
      `No stock batches found for ${medicine.name} at branch (${branchId}). Cross-branch stock deduction is prohibited.`
    );
  }

  const unexpiredEligible = branchBatches
    .filter(
      (b) =>
        b.stock > 0 &&
        !b.recalled &&
        !b.quarantined &&
        daysBetweenIso(todayIso, b.expiryDate) >= 0
    )
    .sort((a, b) => {
      const expCmp = a.expiryDate.localeCompare(b.expiryDate);
      if (expCmp !== 0) return expCmp;
      const recCmp = (a.receivedDate || '').localeCompare(b.receivedDate || '');
      if (recCmp !== 0) return recCmp;
      return a.id.localeCompare(b.id);
    });

  const availableUnexpired = unexpiredEligible.reduce((sum, b) => sum + b.stock, 0);

  if (availableUnexpired < requestedQty) {
    const blockedCount = branchBatches.filter(
      (b) => b.stock > 0 && (b.recalled || b.quarantined || daysBetweenIso(todayIso, b.expiryDate) < 0)
    ).length;
    throw new Error(
      blockedCount > 0 && availableUnexpired === 0
        ? `No usable stock for ${medicine.name} at branch (${branchId}): remaining batches are expired, recalled, or quarantined.`
        : `Insufficient stock for ${medicine.name} at branch (${branchId}): requested ${requestedQty}, available ${availableUnexpired}.`
    );
  }

  let remaining = requestedQty;
  const allocations: Array<{
    batchId: string;
    batchNumber: string;
    expiryDate: string;
    quantity: number;
  }> = [];
  const updatedBatchMap = new Map<string, MedicineBatch>();

  for (const batch of unexpiredEligible) {
    if (remaining <= 0) break;
    const deduct = Math.min(batch.stock, remaining);
    if (deduct <= 0) continue;

    const nextStock = batch.stock - deduct;
    if (nextStock < 0) {
      throw new Error(`Negative batch stock prevented for ${medicine.name} (${batch.batchNumber}).`);
    }

    remaining -= deduct;
    allocations.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      expiryDate: batch.expiryDate,
      quantity: deduct,
    });
    updatedBatchMap.set(batch.id, {
      ...batch,
      branchId: resolveRecordBranchId(batch.branchId),
      stock: nextStock,
    });
  }

  if (remaining > 0) {
    throw new Error(`Failed to allocate requested stock (${requestedQty}) for ${medicine.name} at branch (${branchId}).`);
  }

  const finalMedBatches = allMedBatches.map((b) => updatedBatchMap.get(b.id) || b);
  const totalNetworkStock = finalMedBatches.reduce((sum, b) => sum + Math.max(0, b.stock), 0);
  const primary = allocations[0];

  return {
    allocations,
    updatedBatches: Array.from(updatedBatchMap.values()),
    nextMedicineStock: totalNetworkStock,
    primaryBatchId: primary.batchId,
    primaryBatchNumber: primary.batchNumber,
    primaryExpiryDate: primary.expiryDate,
  };
}

/**
 * Controlled Branch-to-Branch Stock Transfer
 */
export function validateAndPlanStockTransfer(params: {
  transferNumber: string;
  sourceBranchId: string;
  sourceBranchName?: string;
  sourceBranchActive?: boolean;
  destinationBranchId: string;
  destinationBranchName?: string;
  destinationBranchActive?: boolean;
  medicine: Medicine;
  sourceBatch: MedicineBatch;
  existingDestBatch?: MedicineBatch;
  quantity: number;
  actorUid: string;
  actorName: string;
  todayIso: string;
  reason?: string;
  transferId?: string;
}): {
  transfer: BranchStockTransfer;
  updatedSourceBatch: MedicineBatch;
  updatedDestBatch: MedicineBatch;
  outwardMovement: StockMovementRecord;
  inwardMovement: StockMovementRecord;
} {
  const {
    transferNumber,
    sourceBranchId,
    sourceBranchName,
    sourceBranchActive = true,
    destinationBranchId,
    destinationBranchName,
    destinationBranchActive = true,
    medicine,
    sourceBatch,
    existingDestBatch,
    quantity,
    actorUid,
    actorName,
    todayIso,
    reason,
    transferId: providedTransferId,
  } = params;

  if (!sourceBranchActive) {
    throw new Error(`Source branch (${sourceBranchName || sourceBranchId}) is inactive.`);
  }

  if (!destinationBranchActive) {
    throw new Error(`Destination branch (${destinationBranchName || destinationBranchId}) is inactive.`);
  }

  if (sourceBranchId === destinationBranchId) {
    throw new Error('Stock transfer source and destination branches must be distinct.');
  }

  if (!Number.isFinite(quantity) || quantity <= 0 || Math.floor(quantity) !== quantity) {
    throw new Error(`Invalid transfer quantity (${quantity}). Must be a positive integer.`);
  }

  if (sourceBatch.medicineId !== medicine.id) {
    throw new Error(`Batch ${sourceBatch.batchNumber} does not belong to medicine ${medicine.name}.`);
  }

  if (resolveRecordBranchId(sourceBatch.branchId) !== sourceBranchId) {
    throw new Error(
      `Source batch ${sourceBatch.batchNumber} does not belong to source branch (${sourceBranchId}).`
    );
  }

  if (sourceBatch.recalled || sourceBatch.quarantined) {
    throw new Error(
      `Cannot transfer recalled or quarantined batch ${sourceBatch.batchNumber} as saleable stock.`
    );
  }

  if (daysBetweenIso(todayIso, sourceBatch.expiryDate) < 0) {
    throw new Error(
      `Cannot transfer expired batch ${sourceBatch.batchNumber} (Expired ${sourceBatch.expiryDate}) as saleable stock.`
    );
  }

  if (sourceBatch.stock < quantity) {
    throw new Error(
      `Insufficient stock in batch ${sourceBatch.batchNumber} at source branch: available ${sourceBatch.stock}, requested ${quantity}.`
    );
  }

  const nowIso = new Date().toISOString();
  const transferId =
    providedTransferId || `tr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const updatedSourceBatch: MedicineBatch = {
    ...sourceBatch,
    branchId: sourceBranchId,
    stock: sourceBatch.stock - quantity,
  };

  const destBatchId =
    existingDestBatch?.id ||
    `bat-${medicine.id}-${destinationBranchId}-${sourceBatch.batchNumber}`
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 120);

  const updatedDestBatch: MedicineBatch = existingDestBatch
    ? {
        ...existingDestBatch,
        branchId: destinationBranchId,
        stock: existingDestBatch.stock + quantity,
      }
    : {
        id: destBatchId,
        medicineId: medicine.id,
        medicineName: medicine.name,
        batchNumber: sourceBatch.batchNumber,
        expiryDate: sourceBatch.expiryDate,
        mrp: sourceBatch.mrp,
        sellingPrice: sourceBatch.sellingPrice,
        purchasePrice: sourceBatch.purchasePrice,
        stock: quantity,
        unit: sourceBatch.unit,
        rackLocation: sourceBatch.rackLocation || 'Transit Counter',
        receivedDate: todayIso,
        branchId: destinationBranchId,
      };

  const transfer: BranchStockTransfer = {
    id: transferId,
    transferNumber,
    sourceBranchId,
    sourceBranchName: sourceBranchName || sourceBranchId,
    destinationBranchId,
    destinationBranchName: destinationBranchName || destinationBranchId,
    medicineId: medicine.id,
    medicineName: medicine.name,
    batchId: sourceBatch.id,
    batchNumber: sourceBatch.batchNumber,
    expiryDate: sourceBatch.expiryDate,
    quantity,
    status: 'Completed',
    initiatedByUid: actorUid,
    initiatedByName: actorName,
    reason: reason || 'Inter-branch inventory rebalancing',
    createdAt: nowIso,
    completedAt: nowIso,
  };

  const outwardMovement: StockMovementRecord = {
    id: `mov-out-${transferId}`,
    medicineId: medicine.id,
    medicineName: medicine.name,
    batchId: sourceBatch.id,
    batchNumber: sourceBatch.batchNumber,
    expiryDate: sourceBatch.expiryDate,
    type: 'BRANCH_TRANSFER_OUT',
    movementType: 'BRANCH_TRANSFER_OUT',
    delta: -quantity,
    quantityDelta: -quantity,
    previousStock: sourceBatch.stock,
    newStock: sourceBatch.stock - quantity,
    referenceType: 'BranchTransfer',
    referenceId: transferNumber,
    reason: `Transfer outward to branch ${destinationBranchName || destinationBranchId}`,
    actorUid,
    performedByUid: actorUid,
    actorName,
    performedByName: actorName,
    createdAt: nowIso,
    branchId: sourceBranchId,
    targetBranchId: destinationBranchId,
    transferId,
  };

  const inwardMovement: StockMovementRecord = {
    id: `mov-in-${transferId}`,
    medicineId: medicine.id,
    medicineName: medicine.name,
    batchId: updatedDestBatch.id,
    batchNumber: sourceBatch.batchNumber,
    expiryDate: sourceBatch.expiryDate,
    type: 'BRANCH_TRANSFER_IN',
    movementType: 'BRANCH_TRANSFER_IN',
    delta: quantity,
    quantityDelta: quantity,
    previousStock: existingDestBatch ? existingDestBatch.stock : 0,
    newStock: (existingDestBatch ? existingDestBatch.stock : 0) + quantity,
    referenceType: 'BranchTransfer',
    referenceId: transferNumber,
    reason: `Transfer inward from branch ${sourceBranchName || sourceBranchId}`,
    actorUid,
    performedByUid: actorUid,
    actorName,
    performedByName: actorName,
    createdAt: nowIso,
    branchId: destinationBranchId,
    targetBranchId: sourceBranchId,
    transferId,
  };

  return {
    transfer,
    updatedSourceBatch,
    updatedDestBatch,
    outwardMovement,
    inwardMovement,
  };
}

/**
 * 4. Branch-Aware Billing Consistency
 */
export function validateBranchBillingConsistency(params: {
  invoiceBranchId: string;
  consultationBranchId?: string;
  dispensingBranchId?: string;
  allowCrossBranch?: boolean;
}): { valid: boolean; reason?: string } {
  const { invoiceBranchId, consultationBranchId, dispensingBranchId, allowCrossBranch } = params;

  if (consultationBranchId && consultationBranchId !== invoiceBranchId && !allowCrossBranch) {
    return {
      valid: false,
      reason: `Invoice branch (${invoiceBranchId}) conflicts with consultation encounter branch (${consultationBranchId}).`,
    };
  }

  if (dispensingBranchId && dispensingBranchId !== invoiceBranchId && !allowCrossBranch) {
    return {
      valid: false,
      reason: `Invoice branch (${invoiceBranchId}) conflicts with pharmacy dispensing branch (${dispensingBranchId}).`,
    };
  }

  return { valid: true };
}

/**
 * 5. Branch-Level & Consolidated Financial & Operational Reporting (Integer-Paise Math)
 */
export interface BranchFinancialSummary {
  branchId: string;
  branchName: string;
  invoicesCount: number;
  invoicedPaise: number;
  collectedPaise: number;
  refundedPaise: number;
  netRevenuePaise: number;
  expensesPaise: number;
  outstandingPaise: number;
}

export interface BranchOperationalSummary extends BranchFinancialSummary {
  visitsCount: number;
  appointmentsCount: number;
  dispensingsCount: number;
  stockUnits: number;
  stockValuePaise: number;
}

export function computeBranchFinancialReport(params: {
  branches: ClinicBranch[];
  invoices: Invoice[];
  payments: PaymentRecord[];
  refunds: BillingRefund[];
  expenses: Expense[];
  targetBranchId?: string;
}): {
  summaries: BranchFinancialSummary[];
  consolidated: BranchFinancialSummary;
} {
  const { branches, invoices, payments, refunds, expenses, targetBranchId } = params;
  const branchMap = new Map<string, BranchFinancialSummary>();

  branches.forEach((b) => {
    branchMap.set(b.id, {
      branchId: b.id,
      branchName: b.name,
      invoicesCount: 0,
      invoicedPaise: 0,
      collectedPaise: 0,
      refundedPaise: 0,
      netRevenuePaise: 0,
      expensesPaise: 0,
      outstandingPaise: 0,
    });
  });

  if (!branchMap.has(DEFAULT_BRANCH_ID)) {
    branchMap.set(DEFAULT_BRANCH_ID, {
      branchId: DEFAULT_BRANCH_ID,
      branchName: 'SmartCare Central Clinic',
      invoicesCount: 0,
      invoicedPaise: 0,
      collectedPaise: 0,
      refundedPaise: 0,
      netRevenuePaise: 0,
      expensesPaise: 0,
      outstandingPaise: 0,
    });
  }

  const getOrInit = (bid: string) => {
    let entry = branchMap.get(bid);
    if (!entry) {
      entry = {
        branchId: bid,
        branchName: bid,
        invoicesCount: 0,
        invoicedPaise: 0,
        collectedPaise: 0,
        refundedPaise: 0,
        netRevenuePaise: 0,
        expensesPaise: 0,
        outstandingPaise: 0,
      };
      branchMap.set(bid, entry);
    }
    return entry;
  };

  invoices.forEach((inv) => {
    if (inv.status === 'Cancelled') return;
    const summary = getOrInit(resolveRecordBranchId(inv.branchId));
    summary.invoicesCount += 1;
    summary.invoicedPaise += toPaise(inv.grandTotal);
  });

  payments.forEach((pay) => {
    if (pay.status === 'Failed' || pay.status === 'Reversed') return;
    const summary = getOrInit(resolveRecordBranchId(pay.branchId));
    summary.collectedPaise += toPaise(pay.amount);
  });

  refunds.forEach((ref) => {
    if (ref.status !== 'Approved') return;
    const summary = getOrInit(resolveRecordBranchId(ref.branchId));
    summary.refundedPaise += toPaise(ref.amount);
  });

  expenses.forEach((exp) => {
    if (exp.status !== 'Approved') return;
    const summary = getOrInit(resolveRecordBranchId(exp.branchId));
    summary.expensesPaise += toPaise(exp.amount);
  });

  branchMap.forEach((summary) => {
    summary.netRevenuePaise = Math.max(0, summary.collectedPaise - summary.refundedPaise);
    summary.outstandingPaise = Math.max(0, summary.invoicedPaise - summary.collectedPaise);
  });

  const consolidated: BranchFinancialSummary = {
    branchId: 'all',
    branchName: 'Consolidated Clinic Network',
    invoicesCount: 0,
    invoicedPaise: 0,
    collectedPaise: 0,
    refundedPaise: 0,
    netRevenuePaise: 0,
    expensesPaise: 0,
    outstandingPaise: 0,
  };

  branchMap.forEach((summary) => {
    consolidated.invoicesCount += summary.invoicesCount;
    consolidated.invoicedPaise += summary.invoicedPaise;
    consolidated.collectedPaise += summary.collectedPaise;
    consolidated.refundedPaise += summary.refundedPaise;
    consolidated.expensesPaise += summary.expensesPaise;
  });

  consolidated.netRevenuePaise = Math.max(0, consolidated.collectedPaise - consolidated.refundedPaise);
  consolidated.outstandingPaise = Math.max(0, consolidated.invoicedPaise - consolidated.collectedPaise);

  const summaries = Array.from(branchMap.values()).filter(
    (s) => !targetBranchId || targetBranchId === 'all' || s.branchId === targetBranchId
  );

  return { summaries, consolidated };
}

export function computeBranchOperationalMetrics(params: {
  branches: ClinicBranch[];
  visits: PatientVisit[];
  appointments: Appointment[];
  dispensings: DispensingRecord[];
  batches: MedicineBatch[];
  invoices: Invoice[];
  payments: PaymentRecord[];
  refunds: BillingRefund[];
  expenses: Expense[];
  targetBranchId?: string;
}): {
  summaries: BranchOperationalSummary[];
  consolidated: BranchOperationalSummary;
} {
  const fin = computeBranchFinancialReport({
    branches: params.branches,
    invoices: params.invoices,
    payments: params.payments,
    refunds: params.refunds,
    expenses: params.expenses,
    targetBranchId: 'all',
  });

  const map = new Map<string, BranchOperationalSummary>();
  fin.summaries.forEach((s) => {
    map.set(s.branchId, {
      ...s,
      visitsCount: 0,
      appointmentsCount: 0,
      dispensingsCount: 0,
      stockUnits: 0,
      stockValuePaise: 0,
    });
  });

  params.visits.forEach((v) => {
    const entry = map.get(resolveRecordBranchId(v.branchId));
    if (entry) entry.visitsCount += 1;
  });

  params.appointments.forEach((a) => {
    const entry = map.get(resolveRecordBranchId(a.branchId));
    if (entry) entry.appointmentsCount += 1;
  });

  params.dispensings.forEach((d) => {
    if (d.status === 'Reversed') return;
    const entry = map.get(resolveRecordBranchId(d.branchId));
    if (entry) entry.dispensingsCount += 1;
  });

  params.batches.forEach((b) => {
    if (b.stock <= 0) return;
    const entry = map.get(resolveRecordBranchId(b.branchId));
    if (entry) {
      entry.stockUnits += b.stock;
      entry.stockValuePaise += b.stock * toPaise(b.purchasePrice || b.sellingPrice || 0);
    }
  });

  const allSummaries = Array.from(map.values());
  const consolidated: BranchOperationalSummary = {
    ...fin.consolidated,
    visitsCount: allSummaries.reduce((sum, s) => sum + s.visitsCount, 0),
    appointmentsCount: allSummaries.reduce((sum, s) => sum + s.appointmentsCount, 0),
    dispensingsCount: allSummaries.reduce((sum, s) => sum + s.dispensingsCount, 0),
    stockUnits: allSummaries.reduce((sum, s) => sum + s.stockUnits, 0),
    stockValuePaise: allSummaries.reduce((sum, s) => sum + s.stockValuePaise, 0),
  };

  const filtered =
    !params.targetBranchId || params.targetBranchId === 'all'
      ? allSummaries
      : allSummaries.filter((s) => s.branchId === params.targetBranchId);

  return { summaries: filtered, consolidated };
}

/**
 * 6. Migration Preview & Compatibility Checker (Read-only inspection)
 */
export interface BranchMigrationPreview {
  inspectedAt: string;
  totalRecordsChecked: number;
  recordsWithBranchId: number;
  recordsMissingBranchId: number;
  breakdown: Record<
    string,
    { total: number; hasBranch: number; missingBranch: number; defaultBranchTarget: string }
  >;
  canSafelyMigrate: boolean;
  warnings: string[];
}

export function generateBranchMigrationPreview(params: {
  patients: Patient[];
  visits: PatientVisit[];
  appointments: Appointment[];
  batches: MedicineBatch[];
  dispensings?: DispensingRecord[];
  stockMovements?: StockMovementRecord[];
  invoices: Invoice[];
  payments: PaymentRecord[];
  refunds?: BillingRefund[];
  expenses: Expense[];
  defaultBranchId?: string;
}): BranchMigrationPreview {
  const defaultBranch = params.defaultBranchId || DEFAULT_BRANCH_ID;
  const breakdown: BranchMigrationPreview['breakdown'] = {};
  const warnings: string[] = [];

  const inspect = (name: string, records: Array<{ branchId?: string }>) => {
    let hasBranch = 0;
    let missingBranch = 0;
    records.forEach((r) => {
      if (r.branchId && r.branchId.trim()) hasBranch++;
      else missingBranch++;
    });
    breakdown[name] = {
      total: records.length,
      hasBranch,
      missingBranch,
      defaultBranchTarget: defaultBranch,
    };
  };

  inspect('visits', params.visits);
  inspect('appointments', params.appointments);
  inspect('medicineBatches', params.batches);
  if (params.dispensings) inspect('dispensings', params.dispensings);
  if (params.stockMovements) inspect('stockMovements', params.stockMovements);
  inspect('invoices', params.invoices);
  inspect('payments', params.payments);
  if (params.refunds) inspect('refunds', params.refunds);
  inspect('expenses', params.expenses);

  let totalChecked = 0;
  let totalHas = 0;
  let totalMissing = 0;

  Object.values(breakdown).forEach((b) => {
    totalChecked += b.total;
    totalHas += b.hasBranch;
    totalMissing += b.missingBranch;
  });

  if (totalMissing > 0) {
    warnings.push(
      `${totalMissing} historical record(s) lack explicit branchId and safely resolve to primary default branch (${defaultBranch}) in read queries without altering existing documents.`
    );
  }

  return {
    inspectedAt: new Date().toISOString(),
    totalRecordsChecked: totalChecked,
    recordsWithBranchId: totalHas,
    recordsMissingBranchId: totalMissing,
    breakdown,
    canSafelyMigrate: true,
    warnings,
  };
}
