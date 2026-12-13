import {
  EmergencyCartRecord,
  EmergencyCartTemplateItem,
  EmergencyCartInspectionRecord,
  EmergencyReplenishmentRequestRecord,
  EmergencyCartSealEventRecord,
  EmergencyComplianceAuditRecord,
  StaffRole,
  StaffMember,
} from '../types/clinic';
import { canStaffAccessBranch, DEFAULT_BRANCH_ID, resolveRecordBranchId } from './branchIsolation';

export interface EmergencyActorContext {
  uid: string;
  name: string;
  role: StaffRole;
  status?: StaffMember['status'] | 'active' | 'pending' | 'suspended' | 'rejected';
  branchId?: string;
  branchIds?: string[];
  department?: string;
  pharmacistAuthorized?: boolean;
  emergencyAuthorized?: boolean;
  safetyOfficerAuthorized?: boolean;
  adminAuthorized?: boolean;
}

export const EMERGENCY_DISCLOSURES = {
  manualInventoryLinkageNotice:
    'Inventory Linkage Policy: Emergency crash cart item availability and medicine quantities reference existing pharmacy inventory and equipment records. No duplicate stock or independent inventory ledger is maintained.',
  humanApprovalNotice:
    'Human Governance Mandate: All replenishment requests require human verification by authorized pharmacists or clinicians. No automated purchasing or emergency drug dispensing is performed by system logic.',
  noInventedProtocolsNotice:
    'Clinical Protocol Compliance: Crash cart checklist items and statutory thresholds must be configured in accordance with hospital-approved emergency medical standards. The system does not invent clinical resuscitation algorithms or drug dosages.',
  zeroPiiCsvNotice:
    'Privacy Protection: Compliance reports and CSV exports contain equipment and cart operational readiness metrics only. No patient PII or clinical encounter records are included.',
};

export function isActorActive(actor?: EmergencyActorContext | null): boolean {
  if (!actor) return false;
  if (actor.role === 'Admin') return true;
  if (actor.status && actor.status !== 'active') return false;
  return true;
}

export function canActorAccessCartBranch(actor?: EmergencyActorContext | null, branchId?: string): boolean {
  if (!actor) return false;
  if (actor.role === 'Admin') return true;
  const targetBranch = branchId || DEFAULT_BRANCH_ID;
  return canStaffAccessBranch(actor, targetBranch);
}

export function assertNoPatientPiiInEmergencyText(text: string, fieldLabel: string): string {
  if (!text) return '';
  const piiRegex = /\b(patient|pt|mrn|ssn|admit|diagnosis|dr\.\s+[a-z]+)\b/i;
  if (piiRegex.test(text)) {
    throw new Error(`Privacy Protection: Prohibited PII or clinical encounter terms detected in ${fieldLabel}.`);
  }
  return text.trim();
}

export function evaluateInspectionItems(items: Array<{
  itemId: string;
  itemName: string;
  itemType: any;
  requiredQuantity: number;
  availableQuantity: number;
  condition: string;
}>): {
  overallResult: 'Passed' | 'Failed' | 'Pending Review';
  shortagesCount: number;
  expiredOrDamagedCount: number;
} {
  let shortagesCount = 0;
  let expiredOrDamagedCount = 0;
  let failed = false;

  for (const it of items) {
    if (it.availableQuantity < it.requiredQuantity) {
      shortagesCount++;
      failed = true;
    }
    if (it.condition === 'Expired' || it.condition === 'Damaged' || it.condition === 'Recalled') {
      expiredOrDamagedCount++;
      failed = true;
    }
  }

  const overallResult = failed ? 'Failed' : 'Passed';
  return { overallResult, shortagesCount, expiredOrDamagedCount };
}

export function registerEmergencyCartRecord(params: {
  actor: EmergencyActorContext;
  existingCarts: EmergencyCartRecord[];
  cartCode: string;
  cartName: string;
  cartType: string;
  branchId: string;
  department: string;
  physicalLocation: string;
  assignedStaffUid?: string;
  assignedStaffName?: string;
  notes?: string;
}): { cart: EmergencyCartRecord; audit: EmergencyComplianceAuditRecord } {
  if (!isActorActive(params.actor)) throw new Error('Inactive staff cannot register emergency carts.');
  if (params.actor.role === 'Patient' || params.actor.role === 'Receptionist') {
    throw new Error('Unauthorized role for emergency cart registration.');
  }
  const resolvedBranch = resolveRecordBranchId(params.branchId);
  if (!canActorAccessCartBranch(params.actor, resolvedBranch)) {
    throw new Error('Not authorized for branch access.');
  }

  const codeTrim = params.cartCode.trim().toUpperCase();
  if (params.existingCarts.some((c) => c.cartCode.toUpperCase() === codeTrim)) {
    throw new Error(`Crash cart code "${codeTrim}" already exists.`);
  }

  const cleanName = assertNoPatientPiiInEmergencyText(params.cartName, 'Cart Name');
  const cleanLoc = assertNoPatientPiiInEmergencyText(params.physicalLocation, 'Physical Location');

  const nowIso = new Date().toISOString();
  const cartId = `cart_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const cart: EmergencyCartRecord = {
    id: cartId,
    cartCode: codeTrim,
    cartName: cleanName,
    cartType: params.cartType,
    branchId: resolvedBranch,
    department: params.department.trim(),
    physicalLocation: cleanLoc,
    assignedStaffUid: params.assignedStaffUid,
    assignedStaffName: params.assignedStaffName,
    status: 'Active',
    sealBrokenRequiresInspection: true,
    notes: params.notes ? assertNoPatientPiiInEmergencyText(params.notes, 'Notes') : undefined,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const audit: EmergencyComplianceAuditRecord = {
    id: `eaud_${Date.now()}`,
    auditReference: `EAUD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    cartId: cart.id,
    cartCode: cart.cartCode,
    branchId: resolvedBranch,
    action: 'CART_REGISTERED',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    details: `Registered emergency crash cart ${cart.cartCode} at ${resolvedBranch}.`,
    timestamp: nowIso,
    createdAt: nowIso,
  };

  return { cart, audit };
}

export function upsertApprovedSupplyTemplateItem(params: {
  actor: EmergencyActorContext;
  existingTemplates: EmergencyCartTemplateItem[];
  cartType: string;
  itemType: string;
  itemName: string;
  itemCode: string;
  requiredQuantity: number;
  unit: string;
  criticalLevel: string;
  medicineId?: string;
  maxExpiryDaysWarning?: number;
}): EmergencyCartTemplateItem {
  if (!isActorActive(params.actor) || (params.actor.role !== 'Admin' && params.actor.role !== 'Doctor')) {
    throw new Error('Only Admin or Doctor can configure emergency supply templates.');
  }

  const cleanName = assertNoPatientPiiInEmergencyText(params.itemName, 'Item Name');
  const nowIso = new Date().toISOString();
  const tplId = `tpl_${Date.now()}`;

  const item: EmergencyCartTemplateItem = {
    id: tplId,
    cartType: params.cartType,
    itemType: params.itemType,
    itemName: cleanName,
    itemCode: params.itemCode.trim().toUpperCase(),
    requiredQuantity: Math.max(1, Number(params.requiredQuantity)),
    unit: params.unit,
    criticalLevel: params.criticalLevel,
    medicineId: params.medicineId,
    maxExpiryDaysWarning: params.maxExpiryDaysWarning ? Number(params.maxExpiryDaysWarning) : undefined,
    updatedAt: nowIso,
  };

  return item;
}

export function recordEmergencyCartInspection(params: {
  actor: EmergencyActorContext;
  cart: EmergencyCartRecord;
  existingInspections: EmergencyCartInspectionRecord[];
  inspectionType: 'Scheduled' | 'Ad-Hoc' | 'Post-Seal-Break' | 'Pre-Shift';
  items: Array<{
    itemId: string;
    itemName: string;
    itemType: any;
    requiredQuantity: number;
    availableQuantity: number;
    batchNumber?: string;
    expiryDate?: string;
    condition: string;
    notes?: string;
  }>;
  findingsSummary: string;
  supportingDocReference?: string;
}): { inspection: EmergencyCartInspectionRecord; audit: EmergencyComplianceAuditRecord } {
  if (!isActorActive(params.actor)) throw new Error('Inactive staff cannot record inspections.');
  if (params.actor.role === 'Patient' || params.actor.role === 'Accountant') {
    throw new Error('Unauthorized role for emergency inspections.');
  }
  if (!canActorAccessCartBranch(params.actor, params.cart.branchId)) {
    throw new Error('Not authorized for branch access.');
  }

  const evalResult = evaluateInspectionItems(params.items);
  const nowIso = new Date().toISOString();
  const todayYmd = nowIso.slice(0, 10);
  const inspId = `insp_${Date.now()}`;
  const inspectionCode = `INSP-${new Date().getFullYear()}-${String(params.existingInspections.length + 1).padStart(4, '0')}`;

  const inspection: EmergencyCartInspectionRecord = {
    id: inspId,
    inspectionCode,
    cartId: params.cart.id,
    cartCode: params.cart.cartCode,
    branchId: params.cart.branchId,
    department: params.cart.department,
    inspectionType: params.inspectionType,
    inspectorUid: params.actor.uid,
    inspectorName: params.actor.name,
    inspectionDate: todayYmd,
    items: params.items,
    status: 'Pending Review',
    approvalStatus: 'Pending Review',
    findingsSummary: assertNoPatientPiiInEmergencyText(params.findingsSummary, 'Findings Summary'),
    supportingDocReference: params.supportingDocReference,
    expiredOrDamagedCount: evalResult.expiredOrDamagedCount,
    shortagesCount: evalResult.shortagesCount,
    inspectionResult: evalResult.overallResult,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const audit: EmergencyComplianceAuditRecord = {
    id: `eaud_${Date.now()}`,
    auditReference: `EAUD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    cartId: params.cart.id,
    cartCode: params.cart.cartCode,
    branchId: params.cart.branchId,
    action: 'CART_INSPECTION_RECORDED',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    details: `Recorded inspection ${inspectionCode} for crash cart ${params.cart.cartCode} (${evalResult.overallResult}).`,
    timestamp: nowIso,
    createdAt: nowIso,
  };

  return { inspection, audit };
}

export function approveEmergencyCartInspection(params: {
  actor: EmergencyActorContext;
  inspection: EmergencyCartInspectionRecord;
  decision: 'Approved' | 'Rejected';
  approvalNotes?: string;
}): { approvedInspection: EmergencyCartInspectionRecord; updatedCartStatus: EmergencyCartRecord['status']; audit: EmergencyComplianceAuditRecord } {
  if (!isActorActive(params.actor)) throw new Error('Inactive staff cannot approve inspections.');
  if (params.actor.role !== 'Admin' && params.actor.role !== 'Doctor' && !params.actor.safetyOfficerAuthorized) {
    throw new Error('Only Admin, Doctor, or Safety Officer can approve or reject crash cart inspections.');
  }
  if (params.inspection.approvalStatus !== 'Pending Review') {
    throw new Error(`Inspection ${params.inspection.inspectionCode} has already been ${params.inspection.approvalStatus.toLowerCase()}.`);
  }

  const nowIso = new Date().toISOString();
  const todayYmd = nowIso.slice(0, 10);
  const nextMonth = new Date(Date.now() + 30 * 24 * 3600000).toISOString().slice(0, 10);

  const approvedInspection: EmergencyCartInspectionRecord = {
    ...params.inspection,
    status: params.decision === 'Approved' ? 'Approved' : 'Rejected',
    approvalStatus: params.decision,
    approverUid: params.actor.uid,
    approvedByUid: params.actor.uid,
    approverName: params.actor.name,
    approvedAt: nowIso,
    approvalNotes: params.approvalNotes ? assertNoPatientPiiInEmergencyText(params.approvalNotes, 'Approval Notes') : undefined,
    updatedAt: nowIso,
  };

  const nextCartStatus: EmergencyCartRecord['status'] =
    params.decision === 'Approved'
      ? params.inspection.inspectionResult === 'Passed'
        ? 'Active'
        : 'Replenishment Required'
      : 'Replenishment Required';

  const audit: EmergencyComplianceAuditRecord = {
    id: `eaud_${Date.now()}`,
    auditReference: `EAUD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    cartId: params.inspection.cartId,
    cartCode: params.inspection.cartCode,
    branchId: params.inspection.branchId,
    action: params.decision === 'Approved' ? 'CART_INSPECTION_APPROVED' : 'CART_INSPECTION_REJECTED',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    details: `Inspection ${params.inspection.inspectionCode} was ${params.decision} by ${params.actor.name}.`,
    timestamp: nowIso,
    createdAt: nowIso,
  };

  return { approvedInspection, updatedCartStatus: nextCartStatus, audit };
}

export function createEmergencyReplenishmentRequest(params: {
  actor: EmergencyActorContext;
  cart: EmergencyCartRecord;
  existingRequests: EmergencyReplenishmentRequestRecord[];
  itemType: string;
  itemId: string;
  itemName: string;
  requestedQuantity: number;
  unit: string;
  reason: string;
  linkedMedicineId?: string;
  linkedPurchaseOrderId?: string;
  linkedEquipmentId?: string;
  linkedMaintenanceRequestId?: string;
}): { request: EmergencyReplenishmentRequestRecord; audit: EmergencyComplianceAuditRecord } {
  if (!isActorActive(params.actor)) throw new Error('Inactive staff cannot request replenishments.');
  if (params.actor.role === 'Patient' || params.actor.role === 'Receptionist') {
    throw new Error('Unauthorized role for replenishment requests.');
  }

  const activeExisting = params.existingRequests.some(
    (r) => r.cartId === params.cart.id && r.itemId === params.itemId && r.status !== 'Fulfilled' && r.status !== 'Rejected'
  );
  if (activeExisting) {
    throw new Error(`An active replenishment request already exists for item "${params.itemName}" on cart ${params.cart.cartCode}.`);
  }

  const nowIso = new Date().toISOString();
  const reqId = `rep_${Date.now()}`;
  const replenishmentCode = `REP-${new Date().getFullYear()}-${String(params.existingRequests.length + 1).padStart(4, '0')}`;

  const request: EmergencyReplenishmentRequestRecord = {
    id: reqId,
    replenishmentCode,
    cartId: params.cart.id,
    cartCode: params.cart.cartCode,
    branchId: params.cart.branchId,
    department: params.cart.department,
    itemType: params.itemType,
    itemId: params.itemId,
    itemName: params.itemName,
    requestedQuantity: Math.max(1, Number(params.requestedQuantity)),
    unit: params.unit,
    reason: assertNoPatientPiiInEmergencyText(params.reason, 'Replenishment Reason'),
    status: 'Requested',
    requestedByUid: params.actor.uid,
    requestedByName: params.actor.name,
    requestedAt: nowIso,
    linkedMedicineId: params.linkedMedicineId,
    linkedPurchaseOrderId: params.linkedPurchaseOrderId,
    linkedEquipmentId: params.linkedEquipmentId,
    linkedMaintenanceRequestId: params.linkedMaintenanceRequestId,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const audit: EmergencyComplianceAuditRecord = {
    id: `eaud_${Date.now()}`,
    auditReference: `EAUD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    cartId: params.cart.id,
    cartCode: params.cart.cartCode,
    branchId: params.cart.branchId,
    action: 'REPLENISHMENT_REQUESTED',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    details: `Requested replenishment ${replenishmentCode} for cart ${params.cart.cartCode} (${params.itemName}).`,
    timestamp: nowIso,
    createdAt: nowIso,
  };

  return { request, audit };
}

export function approveEmergencyReplenishmentRequest(params: {
  actor: EmergencyActorContext;
  request: EmergencyReplenishmentRequestRecord;
  approvalNotes?: string;
}): { approvedRequest: EmergencyReplenishmentRequestRecord; audit: EmergencyComplianceAuditRecord } {
  if (!isActorActive(params.actor)) throw new Error('Inactive staff cannot approve replenishments.');
  if (params.actor.role !== 'Admin' && params.actor.role !== 'Pharmacist' && !params.actor.pharmacistAuthorized) {
    throw new Error('Only Admin or Pharmacist can approve crash cart replenishment requests.');
  }
  if (params.request.status !== 'Requested') {
    throw new Error(`Replenishment request ${params.request.replenishmentCode} is already ${params.request.status}.`);
  }

  const nowIso = new Date().toISOString();
  const approvedRequest: EmergencyReplenishmentRequestRecord = {
    ...params.request,
    status: 'Approved',
    approvedByUid: params.actor.uid,
    approvedByName: params.actor.name,
    approvedAt: nowIso,
    approvalNotes: params.approvalNotes ? assertNoPatientPiiInEmergencyText(params.approvalNotes, 'Approval Notes') : undefined,
    updatedAt: nowIso,
  };

  const audit: EmergencyComplianceAuditRecord = {
    id: `eaud_${Date.now()}`,
    auditReference: `EAUD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    cartId: params.request.cartId,
    cartCode: params.request.cartCode,
    branchId: params.request.branchId,
    action: 'REPLENISHMENT_APPROVED',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    details: `Approved replenishment ${params.request.replenishmentCode} for cart ${params.request.cartCode}.`,
    timestamp: nowIso,
    createdAt: nowIso,
  };

  return { approvedRequest, audit };
}

export function rejectEmergencyReplenishmentRequest(params: {
  actor: EmergencyActorContext;
  request: EmergencyReplenishmentRequestRecord;
  rejectionReason: string;
}): { rejectedRequest: EmergencyReplenishmentRequestRecord; audit: EmergencyComplianceAuditRecord } {
  if (!isActorActive(params.actor)) throw new Error('Inactive staff cannot reject replenishments.');
  if (params.actor.role !== 'Admin' && params.actor.role !== 'Pharmacist' && !params.actor.pharmacistAuthorized) {
    throw new Error('Only Admin or Pharmacist can reject crash cart replenishment requests.');
  }
  if (params.request.status !== 'Requested') {
    throw new Error(`Replenishment request ${params.request.replenishmentCode} is already ${params.request.status}.`);
  }

  const cleanReason = assertNoPatientPiiInEmergencyText(params.rejectionReason, 'Rejection Reason');
  const nowIso = new Date().toISOString();
  const rejectedRequest: EmergencyReplenishmentRequestRecord = {
    ...params.request,
    status: 'Rejected',
    rejectedByUid: params.actor.uid,
    rejectedByName: params.actor.name,
    rejectedAt: nowIso,
    rejectionReason: cleanReason,
    updatedAt: nowIso,
  };

  const audit: EmergencyComplianceAuditRecord = {
    id: `eaud_${Date.now()}`,
    auditReference: `EAUD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    cartId: params.request.cartId,
    cartCode: params.request.cartCode,
    branchId: params.request.branchId,
    action: 'REPLENISHMENT_REJECTED',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    details: `Rejected replenishment ${params.request.replenishmentCode}: ${cleanReason}`,
    timestamp: nowIso,
    createdAt: nowIso,
  };

  return { rejectedRequest, audit };
}

export function fulfillEmergencyReplenishmentRequest(params: {
  actor: EmergencyActorContext;
  request: EmergencyReplenishmentRequestRecord;
  fulfillmentNotes?: string;
}): { fulfilledRequest: EmergencyReplenishmentRequestRecord; audit: EmergencyComplianceAuditRecord } {
  if (!isActorActive(params.actor)) throw new Error('Inactive staff cannot fulfill replenishments.');
  if (params.actor.role !== 'Admin' && params.actor.role !== 'Pharmacist' && !params.actor.pharmacistAuthorized) {
    throw new Error('Only Admin or Pharmacist can fulfill crash cart replenishment requests.');
  }
  if (params.request.status !== 'Approved') {
    throw new Error(`Replenishment request ${params.request.replenishmentCode} must be Approved before fulfillment.`);
  }

  const nowIso = new Date().toISOString();
  const fulfilledRequest: EmergencyReplenishmentRequestRecord = {
    ...params.request,
    status: 'Fulfilled',
    fulfilledByUid: params.actor.uid,
    fulfilledByName: params.actor.name,
    fulfilledAt: nowIso,
    fulfillmentNotes: params.fulfillmentNotes ? assertNoPatientPiiInEmergencyText(params.fulfillmentNotes, 'Fulfillment Notes') : undefined,
    updatedAt: nowIso,
  };

  const audit: EmergencyComplianceAuditRecord = {
    id: `eaud_${Date.now()}`,
    auditReference: `EAUD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    cartId: params.request.cartId,
    cartCode: params.request.cartCode,
    branchId: params.request.branchId,
    action: 'REPLENISHMENT_FULFILLED',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    details: `Fulfilled replenishment ${params.request.replenishmentCode} for cart ${params.request.cartCode}.`,
    timestamp: nowIso,
    createdAt: nowIso,
  };

  return { fulfilledRequest, audit };
}

export function sealEmergencyCart(params: {
  actor: EmergencyActorContext;
  cart: EmergencyCartRecord;
  latestApprovedInspection?: EmergencyCartInspectionRecord | null;
  sealNumber: string;
  existingSealEvents: EmergencyCartSealEventRecord[];
}): { sealedCart: EmergencyCartRecord; sealEvent: EmergencyCartSealEventRecord; audit: EmergencyComplianceAuditRecord } {
  if (!isActorActive(params.actor)) throw new Error('Inactive staff cannot seal carts.');
  if (params.actor.role === 'Patient' || params.actor.role === 'Receptionist') {
    throw new Error('Unauthorized role for sealing emergency carts.');
  }
  if (params.cart.status === 'Out of Service' || params.cart.status === 'Retired') {
    throw new Error(`Cannot seal a cart that is currently ${params.cart.status}.`);
  }
  if (!params.latestApprovedInspection || params.latestApprovedInspection.approvalStatus !== 'Approved') {
    throw new Error('Crash cart requires a valid approved inspection before sealing.');
  }
  if (params.latestApprovedInspection.inspectionResult !== 'Passed' || params.latestApprovedInspection.shortagesCount > 0) {
    throw new Error('Cannot seal cart with active shortages or failed inspection items.');
  }

  const cleanSeal = params.sealNumber.trim().toUpperCase();
  const nowIso = new Date().toISOString();
  const sealEvId = `seal_ev_${Date.now()}`;
  const eventCode = `SEAL-EV-${new Date().getFullYear()}-${String(params.existingSealEvents.length + 1).padStart(4, '0')}`;

  const sealedCart: EmergencyCartRecord = {
    ...params.cart,
    status: 'Sealed',
    sealNumber: cleanSeal,
    sealedAt: nowIso,
    sealedByUid: params.actor.uid,
    sealedByName: params.actor.name,
    sealBrokenRequiresInspection: false,
    updatedAt: nowIso,
  };

  const sealEvent: EmergencyCartSealEventRecord = {
    id: sealEvId,
    eventCode,
    cartId: params.cart.id,
    cartCode: params.cart.cartCode,
    branchId: params.cart.branchId,
    eventType: 'Seal Applied',
    sealNumber: cleanSeal,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    reason: 'Cart verified and sealed ready for emergency use.',
    timestamp: nowIso,
    createdAt: nowIso,
  };

  const audit: EmergencyComplianceAuditRecord = {
    id: `eaud_${Date.now()}`,
    auditReference: `EAUD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    cartId: params.cart.id,
    cartCode: params.cart.cartCode,
    branchId: params.cart.branchId,
    action: 'CART_SEALED',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    details: `Applied seal ${cleanSeal} to crash cart ${params.cart.cartCode}.`,
    timestamp: nowIso,
    createdAt: nowIso,
  };

  return { sealedCart, sealEvent, audit };
}

export function breakEmergencyCartSeal(params: {
  actor: EmergencyActorContext;
  cart: EmergencyCartRecord;
  breakReason: string;
  existingSealEvents: EmergencyCartSealEventRecord[];
}): { brokenCart: EmergencyCartRecord; breakEvent: EmergencyCartSealEventRecord; audit: EmergencyComplianceAuditRecord } {
  if (!isActorActive(params.actor)) throw new Error('Inactive staff cannot break cart seals.');
  if (params.actor.role === 'Patient') throw new Error('Patients cannot break emergency cart seals.');

  const cleanReason = assertNoPatientPiiInEmergencyText(params.breakReason, 'Seal Break Reason');
  const nowIso = new Date().toISOString();
  const sealEvId = `seal_ev_${Date.now()}`;
  const eventCode = `SEAL-EV-${new Date().getFullYear()}-${String(params.existingSealEvents.length + 1).padStart(4, '0')}`;

  const brokenCart: EmergencyCartRecord = {
    ...params.cart,
    status: 'Replenishment Required',
    sealNumber: undefined,
    sealBrokenRequiresInspection: true,
    notes: `Seal broken by ${params.actor.name}: ${cleanReason}`,
    updatedAt: nowIso,
  };

  const breakEvent: EmergencyCartSealEventRecord = {
    id: sealEvId,
    eventCode,
    cartId: params.cart.id,
    cartCode: params.cart.cartCode,
    branchId: params.cart.branchId,
    eventType: 'Seal Broken',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    reason: cleanReason,
    timestamp: nowIso,
    createdAt: nowIso,
  };

  const audit: EmergencyComplianceAuditRecord = {
    id: `eaud_${Date.now()}`,
    auditReference: `EAUD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    cartId: params.cart.id,
    cartCode: params.cart.cartCode,
    branchId: params.cart.branchId,
    action: 'CART_SEAL_BROKEN',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    details: `Security seal broken on crash cart ${params.cart.cartCode}: ${cleanReason}`,
    timestamp: nowIso,
    createdAt: nowIso,
  };

  return { brokenCart, breakEvent, audit };
}

export function setCartOutOfService(params: {
  actor: EmergencyActorContext;
  cart: EmergencyCartRecord;
  reason: string;
}): { updatedCart: EmergencyCartRecord; audit: EmergencyComplianceAuditRecord } {
  if (!isActorActive(params.actor)) throw new Error('Inactive staff cannot update cart status.');
  if (params.actor.role !== 'Admin' && params.actor.role !== 'Doctor' && !params.actor.safetyOfficerAuthorized) {
    throw new Error('Only Admin, Doctor, or Safety Officer can place crash carts out of service.');
  }

  const cleanReason = assertNoPatientPiiInEmergencyText(params.reason, 'Out of Service Reason');
  const nowIso = new Date().toISOString();

  const updatedCart: EmergencyCartRecord = {
    ...params.cart,
    status: 'Out of Service',
    outOfServiceReason: cleanReason,
    sealNumber: undefined,
    updatedAt: nowIso,
  };

  const audit: EmergencyComplianceAuditRecord = {
    id: `eaud_${Date.now()}`,
    auditReference: `EAUD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    cartId: params.cart.id,
    cartCode: params.cart.cartCode,
    branchId: params.cart.branchId,
    action: 'CART_OUT_OF_SERVICE',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    details: `Placed crash cart ${params.cart.cartCode} Out of Service: ${cleanReason}`,
    timestamp: nowIso,
    createdAt: nowIso,
  };

  return { updatedCart, audit };
}

export function returnCartToService(params: {
  actor: EmergencyActorContext;
  cart: EmergencyCartRecord;
  latestApprovedInspection?: EmergencyCartInspectionRecord | null;
}): { updatedCart: EmergencyCartRecord; audit: EmergencyComplianceAuditRecord } {
  if (!isActorActive(params.actor)) throw new Error('Inactive staff cannot return carts to service.');
  if (params.actor.role !== 'Admin' && params.actor.role !== 'Doctor' && !params.actor.safetyOfficerAuthorized) {
    throw new Error('Only Admin, Doctor, or Safety Officer can return crash carts to service.');
  }
  if (!params.latestApprovedInspection || params.latestApprovedInspection.approvalStatus !== 'Approved') {
    throw new Error('Cart requires an approved passing inspection before returning to service.');
  }
  if (params.latestApprovedInspection.inspectionResult !== 'Passed') {
    throw new Error('Cannot return cart to service with failed inspection items.');
  }

  const nowIso = new Date().toISOString();
  const updatedCart: EmergencyCartRecord = {
    ...params.cart,
    status: 'Active',
    outOfServiceReason: undefined,
    sealBrokenRequiresInspection: false,
    updatedAt: nowIso,
  };

  const audit: EmergencyComplianceAuditRecord = {
    id: `eaud_${Date.now()}`,
    auditReference: `EAUD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    cartId: params.cart.id,
    cartCode: params.cart.cartCode,
    branchId: params.cart.branchId,
    action: 'CART_RETURNED_TO_SERVICE',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    details: `Returned crash cart ${params.cart.cartCode} to active service.`,
    timestamp: nowIso,
    createdAt: nowIso,
  };

  return { updatedCart, audit };
}

export function retireEmergencyCart(params: {
  actor: EmergencyActorContext;
  cart: EmergencyCartRecord;
  reason: string;
}): { updatedCart: EmergencyCartRecord; audit: EmergencyComplianceAuditRecord } {
  if (!isActorActive(params.actor) || params.actor.role !== 'Admin') {
    throw new Error('Only Admin can retire emergency crash carts.');
  }

  const cleanReason = assertNoPatientPiiInEmergencyText(params.reason, 'Retirement Reason');
  const nowIso = new Date().toISOString();

  const updatedCart: EmergencyCartRecord = {
    ...params.cart,
    status: 'Retired',
    notes: `Retired by ${params.actor.name}: ${cleanReason}`,
    sealNumber: undefined,
    updatedAt: nowIso,
  };

  const audit: EmergencyComplianceAuditRecord = {
    id: `eaud_${Date.now()}`,
    auditReference: `EAUD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    cartId: params.cart.id,
    cartCode: params.cart.cartCode,
    branchId: params.cart.branchId,
    action: 'CART_RETIRED',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    details: `Retired crash cart ${params.cart.cartCode}: ${cleanReason}`,
    timestamp: nowIso,
    createdAt: nowIso,
  };

  return { updatedCart, audit };
}

export function isCartReadyForEmergencyUse(cart: EmergencyCartRecord, latestInspection?: EmergencyCartInspectionRecord | null): boolean {
  if (cart.status !== 'Sealed' && cart.status !== 'Active') return false;
  if (cart.sealBrokenRequiresInspection) return false;
  if (latestInspection && latestInspection.approvalStatus !== 'Approved') return false;
  return true;
}

export function computeEmergencyCartDashboardSummary(
  carts: EmergencyCartRecord[],
  inspections: EmergencyCartInspectionRecord[],
  replenishments: EmergencyReplenishmentRequestRecord[],
  sealEvents: EmergencyCartSealEventRecord[]
) {
  const totalCarts = carts.length;
  const activeCount = carts.filter((c) => c.status === 'Active' || c.status === 'Sealed').length;
  const sealedCount = carts.filter((c) => c.status === 'Sealed').length;
  const replenishmentRequiredCount = carts.filter((c) => c.status === 'Replenishment Required').length;
  const outOfServiceCount = carts.filter((c) => c.status === 'Out of Service').length;
  const pendingReplenishmentsCount = replenishments.filter((r) => r.status === 'Requested' || r.status === 'Approved').length;
  const brokenSealsCount = carts.filter((c) => c.sealBrokenRequiresInspection).length;

  return {
    totalCarts,
    activeCount,
    sealedCount,
    replenishmentRequiredCount,
    outOfServiceCount,
    pendingReplenishmentsCount,
    brokenSealsCount,
  };
}

export function exportEmergencyComplianceCsv(
  carts: EmergencyCartRecord[],
  inspections: EmergencyCartInspectionRecord[],
  replenishments: EmergencyReplenishmentRequestRecord[]
): string {
  const headers = [
    'CartCode',
    'CartName',
    'CartType',
    'BranchId',
    'Department',
    'Status',
    'SealNumber',
    'LastInspectionDate',
    'NextInspectionDueDate',
    'TotalInspections',
    'ActiveShortages',
    'PendingReplenishments',
  ];

  const rows = carts.map((c) => {
    const cartInsps = inspections.filter((i) => i.cartId === c.id);
    const latestInsp = cartInsps[0];
    const pendingReps = replenishments.filter((r) => r.cartId === c.id && r.status !== 'Fulfilled' && r.status !== 'Rejected').length;
    return [
      c.cartCode,
      `"${(c.cartName || '').replace(/"/g, '""')}"`,
      c.cartType,
      c.branchId,
      `"${(c.department || '').replace(/"/g, '""')}"`,
      c.status,
      c.sealNumber || 'UNSEALED',
      c.lastInspectionDate || 'None',
      c.nextInspectionDueDate || 'N/A',
      cartInsps.length,
      latestInsp ? latestInsp.shortagesCount : 0,
      pendingReps,
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

export function canActorViewCarts(actor?: EmergencyActorContext | null): boolean {
  if (!actor || !isActorActive(actor)) return false;
  return actor.role !== 'Patient';
}

export function canActorManageCarts(actor?: EmergencyActorContext | null): boolean {
  if (!actor || !isActorActive(actor)) return false;
  return ['Admin', 'Doctor', 'Pharmacist'].includes(actor.role);
}

export function canActorInspectCarts(actor?: EmergencyActorContext | null): boolean {
  if (!actor || !isActorActive(actor)) return false;
  return ['Admin', 'Doctor', 'Pharmacist'].includes(actor.role);
}

export function canActorApproveInspections(actor?: EmergencyActorContext | null): boolean {
  if (!actor || !isActorActive(actor)) return false;
  return ['Admin', 'Doctor'].includes(actor.role);
}

export function canActorManageReplenishments(actor?: EmergencyActorContext | null): boolean {
  if (!actor || !isActorActive(actor)) return false;
  return ['Admin', 'Doctor', 'Pharmacist'].includes(actor.role);
}

export function canActorSealCarts(actor?: EmergencyActorContext | null): boolean {
  if (!actor || !isActorActive(actor)) return false;
  return actor.role !== 'Patient' && actor.role !== 'Receptionist' && actor.role !== 'Accountant';
}

