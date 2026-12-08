import {
  BatchDeductionAllocation,
  BillingRefund,
  ClinicSettings,
  Consultation,
  DispensingRecord,
  Invoice,
  InvoiceItem,
  Medicine,
  MedicineBatch,
  MedicineReturnCondition,
  MedicineReturnItem,
  Patient,
  PrescriptionItem,
  PrescriptionRecord,
  RxDispensingStatus,
  StaffRole,
} from '../types/clinic';
import { daysBetweenIso } from './analyticsEngine';
import { toPaise } from './financeMath';

export function buildDeterministicPharmacyDocId(
  idempotencyKey: string | undefined,
  prefix: 'disp' | 'inv' | 'pay' | 'ref' | 'bat' | 'mov' | 'diagord' | 'labsmp'
): string {
  const clean = (idempotencyKey || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (clean) {
    const base = clean.startsWith(`${prefix}-`) || clean.startsWith(`${prefix}_`) ? clean : `${prefix}-${clean}`;
    return base.slice(0, 120);
  }
  const entropy = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${entropy}`;
}

export function getPrescribedQuantity(item: Pick<PrescriptionItem, 'quantity'>): number {
  const raw = Number(item.quantity);
  if (Number.isFinite(raw) && raw > 0) {
    return Math.floor(raw);
  }
  return 1;
}

export function matchMedicineForPrescriptionItem(
  item: Pick<PrescriptionItem, 'medicineId' | 'medicineName'>,
  medicines: Medicine[]
): Medicine | undefined {
  if (item.medicineId) {
    const byId = medicines.find((m) => m.id === item.medicineId);
    if (byId) return byId;
  }
  const target = item.medicineName.trim().toLowerCase();
  if (!target) return undefined;
  return (
    medicines.find((m) => m.name.trim().toLowerCase() === target) ||
    medicines.find(
      (m) =>
        m.name.trim().toLowerCase().includes(target) ||
        target.includes(m.name.trim().toLowerCase()) ||
        m.genericName.trim().toLowerCase().includes(target)
    )
  );
}

export interface FefoSelectionResult {
  allocations: BatchDeductionAllocation[];
  updatedBatches: MedicineBatch[];
  createdFallbackBatch?: MedicineBatch;
  nextMedicineStock: number;
  primaryBatchId: string;
  primaryBatchNumber: string;
  primaryExpiryDate: string;
}

/**
 * Selects inventory batches using strict FEFO (First Expired, First Out) ordering.
 * Excludes expired batches (`expiryDate < todayIso`) and depleted lots (`stock <= 0`).
 * Never allows negative stock on any batch or medicine.
 */
export function selectFefoBatchAllocations(params: {
  medicine: Medicine;
  batchesForMedicine: MedicineBatch[];
  requestedQty: number;
  todayIso: string;
}): FefoSelectionResult {
  const { medicine, batchesForMedicine, requestedQty, todayIso } = params;

  if (!Number.isFinite(requestedQty) || requestedQty <= 0 || Math.floor(requestedQty) !== requestedQty) {
    throw new Error(`Invalid dispensing quantity (${requestedQty}) for ${medicine.name}.`);
  }

  let workingBatches = batchesForMedicine.map((b) => ({ ...b }));
  let createdFallbackBatch: MedicineBatch | undefined;

  if (workingBatches.length === 0 && medicine.stock > 0) {
    // Legacy SKU created before batch-lot documents existed: hydrate canonical initial batch
    if (daysBetweenIso(todayIso, medicine.expiryDate) < 0) {
      throw new Error(
        `Cannot dispense expired batch for ${medicine.name} (Batch ${medicine.batchNumber}, Expired ${medicine.expiryDate}).`
      );
    }
    const fallback: MedicineBatch = {
      id: `bat-${medicine.id}-primary`,
      medicineId: medicine.id,
      medicineName: medicine.name,
      batchNumber: medicine.batchNumber,
      expiryDate: medicine.expiryDate,
      mrp: medicine.mrp,
      sellingPrice: medicine.sellingPrice,
      purchasePrice: medicine.purchasePrice,
      stock: medicine.stock,
      unit: medicine.unit,
      rackLocation: medicine.rackLocation,
      receivedDate: todayIso,
    };
    workingBatches = [fallback];
    createdFallbackBatch = fallback;
  }

  const unexpiredEligible = workingBatches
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

  const expiredStock = workingBatches
    .filter((b) => b.stock > 0 && daysBetweenIso(todayIso, b.expiryDate) < 0)
    .reduce((sum, b) => sum + b.stock, 0);

  const availableUnexpired = unexpiredEligible.reduce((sum, b) => sum + b.stock, 0);

  if (availableUnexpired < requestedQty) {
    if (availableUnexpired === 0 && expiredStock > 0) {
      const expiredLots = workingBatches
        .filter((b) => b.stock > 0 && daysBetweenIso(todayIso, b.expiryDate) < 0)
        .map((b) => `${b.batchNumber} (${b.expiryDate})`)
        .join(', ');
      throw new Error(
        `Cannot dispense expired batch for ${medicine.name}: available batches [${expiredLots}] are expired.`
      );
    }
    throw new Error(
      `Insufficient unexpired stock for ${medicine.name}: requested ${requestedQty}, available ${availableUnexpired}.`
    );
  }

  let remainingToDeduct = requestedQty;
  const allocations: BatchDeductionAllocation[] = [];
  const updatedBatchMap = new Map<string, MedicineBatch>();

  for (const batch of unexpiredEligible) {
    if (remainingToDeduct <= 0) break;
    const deduct = Math.min(batch.stock, remainingToDeduct);
    if (deduct <= 0) continue;

    const nextBatchStock = batch.stock - deduct;
    if (nextBatchStock < 0) {
      throw new Error(`Negative batch stock prevented for ${medicine.name} (${batch.batchNumber}).`);
    }

    remainingToDeduct -= deduct;
    allocations.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      expiryDate: batch.expiryDate,
      quantity: deduct,
    });
    const updated = { ...batch, stock: nextBatchStock };
    updatedBatchMap.set(updated.id, updated);
    if (createdFallbackBatch && updated.id === createdFallbackBatch.id) {
      createdFallbackBatch = updated;
    }
  }

  if (remainingToDeduct > 0) {
    throw new Error(`Failed to allocate requested stock (${requestedQty}) for ${medicine.name}.`);
  }

  const finalAllBatches = workingBatches.map((b) => updatedBatchMap.get(b.id) || b);
  const totalRemainingAll = finalAllBatches.reduce((sum, b) => sum + Math.max(0, b.stock), 0);
  const nextActiveBatch =
    finalAllBatches
      .filter((b) => b.stock > 0 && daysBetweenIso(todayIso, b.expiryDate) >= 0)
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))[0] ||
    unexpiredEligible[0];

  return {
    allocations,
    updatedBatches: Array.from(updatedBatchMap.values()),
    createdFallbackBatch,
    nextMedicineStock: totalRemainingAll,
    primaryBatchId: allocations[0]?.batchId || nextActiveBatch.id,
    primaryBatchNumber: allocations[0]?.batchNumber || nextActiveBatch.batchNumber,
    primaryExpiryDate: allocations[0]?.expiryDate || nextActiveBatch.expiryDate,
  };
}

export interface RxDispenseRequestLine {
  prescriptionItemIndex: number;
  medicineId: string;
  quantity: number;
}

export interface RxDispenseValidationResult {
  nextDispensedQtyByItem: Record<string, number>;
  nextDispensingStatus: RxDispensingStatus;
  validatedLines: Array<{
    prescriptionItemIndex: number;
    prescribedQty: number;
    alreadyDispensedQty: number;
    dispenseQty: number;
    remainingAfterQty: number;
    medicineId: string;
  }>;
}

export function computeRxDispensingStatus(
  items: PrescriptionItem[],
  dispensedQtyByItem: Record<string, number>
): RxDispensingStatus {
  if (!items || items.length === 0) return 'Pending';
  let anyDispensed = false;
  let allFulfilled = true;

  for (let i = 0; i < items.length; i += 1) {
    const prescribed = getPrescribedQuantity(items[i]);
    const dispensed = Math.max(0, Number(dispensedQtyByItem[String(i)] || 0));
    if (dispensed > 0) anyDispensed = true;
    if (dispensed < prescribed) allFulfilled = false;
  }

  if (!anyDispensed) return 'Pending';
  return allFulfilled ? 'Fully Dispensed' : 'Partially Dispensed';
}

export function validatePrescriptionDispensing(params: {
  prescription: PrescriptionRecord | Consultation | undefined;
  patient: Patient | undefined;
  lines: RxDispenseRequestLine[];
}): RxDispenseValidationResult {
  const { prescription, patient, lines } = params;

  if (!prescription) {
    throw new Error('Referenced prescription order was not found.');
  }
  if (prescription.prescriptionStatus !== 'Approved') {
    throw new Error(
      'Prescription cannot be dispensed: only Doctor-Approved prescriptions can be dispensed.'
    );
  }
  if (!patient) {
    throw new Error('Referenced patient record does not exist.');
  }
  if (patient.status === 'Archived') {
    throw new Error(
      `Cannot dispense prescription for Archived patient ${patient.name} (${patient.patientId}). Reactivate the patient profile first.`
    );
  }
  const rxMatchesPatient =
    prescription.patientId === patient.id || prescription.patientId === patient.patientId;
  if (!rxMatchesPatient) {
    throw new Error(
      `Prescription ${prescription.id} does not belong to patient ${patient.name} (${patient.patientId}).`
    );
  }

  const rxItems =
    'items' in prescription ? prescription.items : prescription.prescriptions;

  if (!Array.isArray(lines) || lines.length === 0) {
    throw new Error('Select at least one prescribed item with quantity > 0 to dispense.');
  }

  const nextDispensedQtyByItem: Record<string, number> = {
    ...(prescription.dispensedQtyByItem || {}),
  };

  const validatedLines: RxDispenseValidationResult['validatedLines'] = [];
  const seenItemIdx = new Set<number>();

  for (const line of lines) {
    if (seenItemIdx.has(line.prescriptionItemIndex)) {
      throw new Error('Duplicate prescription line item in dispense request.');
    }
    seenItemIdx.add(line.prescriptionItemIndex);

    const rxItem = rxItems[line.prescriptionItemIndex];
    if (!rxItem) {
      throw new Error(`Prescription item #${line.prescriptionItemIndex + 1} does not exist.`);
    }
    if (!Number.isFinite(line.quantity) || line.quantity <= 0 || Math.floor(line.quantity) !== line.quantity) {
      throw new Error(`Dispense quantity for ${rxItem.medicineName} must be a positive whole number.`);
    }

    const key = String(line.prescriptionItemIndex);
    const prescribedQty = getPrescribedQuantity(rxItem);
    const alreadyDispensedQty = Math.max(0, Number(nextDispensedQtyByItem[key] || 0));
    const remainingBefore = prescribedQty - alreadyDispensedQty;

    if (remainingBefore <= 0) {
      throw new Error(
        `${rxItem.medicineName} has already been fully dispensed (${alreadyDispensedQty}/${prescribedQty}).`
      );
    }
    if (line.quantity > remainingBefore) {
      throw new Error(
        `Cannot dispense ${line.quantity} unit(s) of ${rxItem.medicineName}: only ${remainingBefore} of ${prescribedQty} prescribed unit(s) remain.`
      );
    }

    const updatedDispensed = alreadyDispensedQty + line.quantity;
    nextDispensedQtyByItem[key] = updatedDispensed;

    validatedLines.push({
      prescriptionItemIndex: line.prescriptionItemIndex,
      prescribedQty,
      alreadyDispensedQty,
      dispenseQty: line.quantity,
      remainingAfterQty: prescribedQty - updatedDispensed,
      medicineId: line.medicineId,
    });
  }

  const nextDispensingStatus = computeRxDispensingStatus(rxItems, nextDispensedQtyByItem);

  return {
    nextDispensedQtyByItem,
    nextDispensingStatus,
    validatedLines,
  };
}

export function validateDirectPharmacySalePolicy(params: {
  items: Array<{ medicine: Medicine; quantity: number; prescriptionItemIndex?: number }>;
  linkedPrescription?: PrescriptionRecord | Consultation;
  patient?: Patient;
  clinicSettings: Pick<ClinicSettings, 'rxRequiredDirectSalePolicy'>;
  actorRole?: StaffRole | string;
  overrideReason?: string;
}): { dispenseMode: DispensingRecord['dispenseMode'] } {
  const { items, linkedPrescription, patient, clinicSettings, actorRole, overrideReason } = params;

  const hasRxRequiredMed = items.some((entry) => entry.medicine.prescriptionRequired);
  if (!hasRxRequiredMed) {
    return { dispenseMode: 'direct_otc' };
  }

  if (linkedPrescription) {
    if (linkedPrescription.prescriptionStatus !== 'Approved') {
      throw new Error(
        'Linked prescription is not Doctor-Approved. Draft or unverified prescriptions cannot authorize Rx medicines.'
      );
    }
    if (patient && linkedPrescription.patientId !== patient.id && linkedPrescription.patientId !== patient.patientId) {
      throw new Error('Linked prescription belongs to a different patient.');
    }
    return { dispenseMode: 'prescription' };
  }

  const policy = clinicSettings.rxRequiredDirectSalePolicy || 'require_approved_rx';
  const rxMedNames = items
    .filter((entry) => entry.medicine.prescriptionRequired)
    .map((entry) => entry.medicine.name)
    .join(', ');

  if (policy === 'allow_pharmacist_override') {
    if (actorRole !== 'Pharmacist' && actorRole !== 'Admin') {
      throw new Error(
        `Prescription-required medicine (${rxMedNames}) cannot be sold directly by role '${actorRole || 'Unknown'}' without a Doctor-Approved prescription.`
      );
    }
    if (!overrideReason || overrideReason.trim().length < 5) {
      throw new Error(
        `Clinic policy requires a documented clinical/emergency override reason (min 5 characters) when dispensing Rx-required medicine (${rxMedNames}) without a linked prescription.`
      );
    }
    return { dispenseMode: 'direct_rx_override' };
  }

  throw new Error(
    `Cannot sell prescription-required medicine (${rxMedNames}) without an Approved doctor prescription.`
  );
}

export function evaluateReturnItemResaleEligibility(params: {
  condition: MedicineReturnCondition;
  expiryDate?: string;
  todayIso: string;
  clinicSettings?: Pick<ClinicSettings, 'allowMedicineReturnRestock'>;
}): boolean {
  const { condition, expiryDate, todayIso, clinicSettings } = params;
  if (clinicSettings?.allowMedicineReturnRestock === false) {
    return false;
  }
  if (condition !== 'Unopened / Resaleable') {
    return false;
  }
  if (expiryDate && daysBetweenIso(todayIso, expiryDate) < 0) {
    return false;
  }
  return true;
}

export interface MedicineReturnValidationResult {
  normalizedReturnItems: MedicineReturnItem[];
  nextReturnedQtyByItem: Record<string, number>;
  maxAllowedRefundPaiseForItems: number;
}

export function validateMedicineReturnAndReversal(params: {
  invoice: Invoice;
  existingRefundsForInvoice: BillingRefund[];
  requestedReturnItems: Array<{
    invoiceItemIndex: number;
    quantity: number;
    condition: MedicineReturnCondition;
  }>;
  requestedRefundAmount: number;
  paidPaise: number;
  todayIso: string;
  clinicSettings?: Pick<ClinicSettings, 'allowMedicineReturnRestock'>;
}): MedicineReturnValidationResult {
  const {
    invoice,
    existingRefundsForInvoice,
    requestedReturnItems,
    requestedRefundAmount,
    paidPaise,
    todayIso,
    clinicSettings,
  } = params;

  if (invoice.status === 'Cancelled' || invoice.paymentStatus === 'Cancelled') {
    throw new Error('Cannot return medicines or issue a refund on a cancelled invoice.');
  }

  const alreadyRefundedPaise = toPaise(invoice.refundedAmount || 0);
  const pendingRefundPaise = existingRefundsForInvoice
    .filter((r) => r.status === 'Pending')
    .reduce((sum, r) => sum + toPaise(r.amount), 0);
  const maxRemainingMoneyPaise = Math.max(0, paidPaise - alreadyRefundedPaise - pendingRefundPaise);
  const reqAmountPaise = toPaise(requestedRefundAmount);

  if (reqAmountPaise <= 0) {
    throw new Error('Refund amount must be greater than ₹0.00.');
  }
  if (reqAmountPaise > maxRemainingMoneyPaise) {
    throw new Error(
      `Refund amount exceeds remaining refundable collected balance (Max: ₹${(maxRemainingMoneyPaise / 100).toFixed(2)}).`
    );
  }

  // Compute already-returned quantities across invoice.returnedQtyByItem and non-rejected pending refunds
  const baseReturnedByItem: Record<string, number> = {
    ...(invoice.returnedQtyByItem || {}),
  };
  for (const r of existingRefundsForInvoice) {
    if (r.status === 'Pending' && Array.isArray(r.returnItems)) {
      for (const ri of r.returnItems) {
        const k = String(ri.invoiceItemIndex);
        baseReturnedByItem[k] = (baseReturnedByItem[k] || 0) + ri.quantity;
      }
    }
  }

  const nextReturnedQtyByItem: Record<string, number> = { ...baseReturnedByItem };
  const normalizedReturnItems: MedicineReturnItem[] = [];
  const seenIdx = new Set<number>();
  let maxAllowedRefundPaiseForItems = 0;

  for (const reqItem of requestedReturnItems) {
    if (seenIdx.has(reqItem.invoiceItemIndex)) {
      throw new Error('Duplicate invoice item index in medicine return request.');
    }
    seenIdx.add(reqItem.invoiceItemIndex);

    const invItem: InvoiceItem | undefined = invoice.items[reqItem.invoiceItemIndex];
    if (!invItem) {
      throw new Error(`Invoice item #${reqItem.invoiceItemIndex + 1} not found on ${invoice.invoiceNumber}.`);
    }
    if (
      !Number.isFinite(reqItem.quantity) ||
      reqItem.quantity <= 0 ||
      Math.floor(reqItem.quantity) !== reqItem.quantity
    ) {
      throw new Error(`Return quantity for ${invItem.medicineName} must be a positive whole number.`);
    }

    const key = String(reqItem.invoiceItemIndex);
    const alreadyReturned = Math.max(0, Number(baseReturnedByItem[key] || 0));
    const maxReturnableQty = Math.max(0, invItem.quantity - alreadyReturned);

    if (reqItem.quantity > maxReturnableQty) {
      throw new Error(
        `Cannot return ${reqItem.quantity} unit(s) of ${invItem.medicineName}: only ${maxReturnableQty} of ${invItem.quantity} billed unit(s) remain returnable.`
      );
    }

    const unitGrossPaise = Math.round(
      toPaise(invItem.unitPrice) * (1 + (invItem.taxPercent || 0) / 100)
    );
    const itemMaxRefundPaise = unitGrossPaise * reqItem.quantity;
    maxAllowedRefundPaiseForItems += itemMaxRefundPaise;

    const restockEligible = evaluateReturnItemResaleEligibility({
      condition: reqItem.condition,
      expiryDate: invItem.expiryDate,
      todayIso,
      clinicSettings,
    });

    nextReturnedQtyByItem[key] = alreadyReturned + reqItem.quantity;

    normalizedReturnItems.push({
      invoiceItemIndex: reqItem.invoiceItemIndex,
      medicineId: invItem.medicineId,
      medicineName: invItem.medicineName,
      batchId: invItem.batchId || `bat-${invItem.medicineId}-primary`,
      batchNumber: invItem.batch,
      ...(invItem.expiryDate ? { expiryDate: invItem.expiryDate } : {}),
      quantity: reqItem.quantity,
      condition: reqItem.condition,
      restockEligible,
      unitRefundAmount: unitGrossPaise / 100,
      totalRefundAmount: itemMaxRefundPaise / 100,
    });
  }

  return {
    normalizedReturnItems,
    nextReturnedQtyByItem,
    maxAllowedRefundPaiseForItems,
  };
}
