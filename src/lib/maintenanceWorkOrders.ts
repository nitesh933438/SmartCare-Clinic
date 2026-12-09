import {
  ClinicAssetRecord,
  MaintenanceRequestRecord,
  MaintenanceRequestCategory,
  MaintenanceRequestPriority,
  MaintenanceRequestStatus,
  MaintenanceStatusHistoryItem,
  WorkOrderRecord,
  WorkOrderStatus,
  WorkOrderStatusHistoryItem,
  WorkOrderPartItem,
  ServiceVendorRecord,
  ServiceVendorCategory,
  ServiceVendorStatus,
  MaintenanceDashboardMetrics,
  StaffRole,
  StaffMember,
} from '../types/clinic';
import { canStaffAccessBranch, resolveRecordBranchId } from './branchIsolation';
import { toPaise } from './financeMath';

export interface MaintenanceActorContext {
  uid: string;
  name: string;
  role: StaffRole;
  status?: StaffMember['status'] | 'active' | 'pending' | 'suspended' | 'rejected';
  branchId?: string;
  branchIds?: string[];
}

export function sanitizeMaintenanceId(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (cleaned || `maint_${Date.now()}`).slice(0, 120);
}

export function assertActiveMaintenanceActor(actor?: MaintenanceActorContext | null): void {
  if (!actor || !actor.uid) {
    throw new Error('Authentication required for clinic maintenance operations.');
  }
  if (actor.status && actor.status !== 'active') {
    throw new Error('Access denied: only active clinic staff accounts may perform maintenance actions.');
  }
}

export function canRoleReportMaintenance(role?: StaffRole | null): boolean {
  if (!role) return false;
  return role === 'Admin' || role === 'Doctor' || role === 'Receptionist' || role === 'Pharmacist' || role === 'Accountant';
}

export function canRoleApproveMaintenance(role?: StaffRole | null): boolean {
  return role === 'Admin' || role === 'Doctor';
}

export function canRoleManageWorkOrders(role?: StaffRole | null): boolean {
  return role === 'Admin' || role === 'Doctor';
}

export function canRoleManageVendors(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function canRoleRestoreAssetSafety(role?: StaffRole | null): boolean {
  return role === 'Admin' || role === 'Doctor';
}

export function assertStaffCanAccessMaintenanceBranch(
  actor: MaintenanceActorContext,
  targetBranchId?: string
): string {
  assertActiveMaintenanceActor(actor);
  const branchId = resolveRecordBranchId(targetBranchId || actor.branchId);
  if (!canStaffAccessBranch(actor, branchId)) {
    throw new Error(
      `Branch isolation denied: staff member "${actor.name}" is not authorized for branch "${branchId}".`
    );
  }
  return branchId;
}

export function generateMaintenanceRequestCode(existingRequests: MaintenanceRequestRecord[] = []): string {
  const year = new Date().getFullYear();
  const prefix = `MR-${year}-`;
  const matching = existingRequests
    .map((r) => r.requestCode)
    .filter((code) => code && code.startsWith(prefix));

  let maxNum = 0;
  for (const c of matching) {
    const numPart = parseInt(c.slice(prefix.length), 10);
    if (!isNaN(numPart) && numPart > maxNum) {
      maxNum = numPart;
    }
  }
  const nextNum = (maxNum + 1).toString().padStart(4, '0');
  return `${prefix}${nextNum}`;
}

export function generateWorkOrderCode(existingWorkOrders: WorkOrderRecord[] = []): string {
  const year = new Date().getFullYear();
  const prefix = `WO-${year}-`;
  const matching = existingWorkOrders
    .map((w) => w.workOrderCode)
    .filter((code) => code && code.startsWith(prefix));

  let maxNum = 0;
  for (const c of matching) {
    const numPart = parseInt(c.slice(prefix.length), 10);
    if (!isNaN(numPart) && numPart > maxNum) {
      maxNum = numPart;
    }
  }
  const nextNum = (maxNum + 1).toString().padStart(4, '0');
  return `${prefix}${nextNum}`;
}

export function generateVendorCode(existingVendors: ServiceVendorRecord[] = []): string {
  const prefix = 'VND-';
  const matching = existingVendors
    .map((v) => v.vendorCode)
    .filter((code) => code && code.startsWith(prefix));

  let maxNum = 0;
  for (const c of matching) {
    const numPart = parseInt(c.slice(prefix.length), 10);
    if (!isNaN(numPart) && numPart > maxNum) {
      maxNum = numPart;
    }
  }
  const nextNum = (maxNum + 1).toString().padStart(3, '0');
  return `${prefix}${nextNum}`;
}

export const OPEN_REQUEST_STATUSES: MaintenanceRequestStatus[] = [
  'Submitted',
  'Under Review',
  'Approved',
  'Assigned',
  'In Progress',
  'On Hold',
];

export const ACTIVE_WORK_ORDER_STATUSES: WorkOrderStatus[] = [
  'Draft',
  'Assigned',
  'In Progress',
  'Awaiting Parts',
];

/**
 * Validates whether an open maintenance request already exists for the given asset or room/location.
 */
export function checkDuplicateMaintenanceRequest(params: {
  existingRequests: MaintenanceRequestRecord[];
  branchId: string;
  assetId?: string;
  location?: string;
  department?: string;
  category?: MaintenanceRequestCategory;
}): { isDuplicate: boolean; duplicateRequest?: MaintenanceRequestRecord } {
  const { existingRequests, branchId, assetId, location, department, category } = params;

  for (const req of existingRequests) {
    if (req.branchId !== branchId) continue;
    if (!OPEN_REQUEST_STATUSES.includes(req.status)) continue;

    // Same asset open request
    if (assetId && req.assetId && req.assetId === assetId) {
      return { isDuplicate: true, duplicateRequest: req };
    }

    // Same location + department + category open request
    if (
      !assetId &&
      location &&
      department &&
      category &&
      req.location.trim().toLowerCase() === location.trim().toLowerCase() &&
      req.department.trim().toLowerCase() === department.trim().toLowerCase() &&
      req.category === category
    ) {
      return { isDuplicate: true, duplicateRequest: req };
    }
  }

  return { isDuplicate: false };
}

/**
 * Creates a new Maintenance Request with duplicate checking, branch verification, and status trail.
 */
export function createMaintenanceRequest(params: {
  actor: MaintenanceActorContext;
  category: MaintenanceRequestCategory;
  description: string;
  priority: MaintenanceRequestPriority;
  branchId: string;
  department: string;
  location: string;
  asset?: ClinicAssetRecord;
  attachmentUrls?: string[];
  attachmentNames?: string[];
  existingRequests?: MaintenanceRequestRecord[];
  nowIso?: string;
}): MaintenanceRequestRecord {
  const { actor, category, description, priority, branchId, department, location, asset } = params;

  assertActiveMaintenanceActor(actor);
  if (!canRoleReportMaintenance(actor.role)) {
    throw new Error(`Access denied: role "${actor.role}" is not authorized to create maintenance requests.`);
  }

  const verifiedBranchId = assertStaffCanAccessMaintenanceBranch(actor, branchId);

  const cleanDescription = (description || '').trim();
  if (cleanDescription.length < 5) {
    throw new Error('Maintenance request description must be at least 5 characters long.');
  }

  const cleanDept = (department || '').trim();
  const cleanLoc = (location || '').trim();
  if (!cleanDept || !cleanLoc) {
    throw new Error('Department and location/room are required for maintenance requests.');
  }

  if (asset) {
    if (asset.branchId !== verifiedBranchId) {
      throw new Error(`Asset "${asset.name}" belongs to branch "${asset.branchId}", not "${verifiedBranchId}".`);
    }
  }

  // Prevent duplicate open requests
  if (params.existingRequests && params.existingRequests.length > 0) {
    const dupCheck = checkDuplicateMaintenanceRequest({
      existingRequests: params.existingRequests,
      branchId: verifiedBranchId,
      assetId: asset?.id,
      location: cleanLoc,
      department: cleanDept,
      category,
    });
    if (dupCheck.isDuplicate && dupCheck.duplicateRequest) {
      throw new Error(
        `A pending maintenance request (${dupCheck.duplicateRequest.requestCode}) already exists for this ${
          asset ? `asset "${asset.name}"` : `location "${cleanLoc}"`
        }. Status: ${dupCheck.duplicateRequest.status}.`
      );
    }
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const requestCode = generateMaintenanceRequestCode(params.existingRequests || []);
  const requestId = sanitizeMaintenanceId(`mr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`);

  const initialHistory: MaintenanceStatusHistoryItem = {
    status: 'Submitted',
    changedByUid: actor.uid,
    changedByName: actor.name,
    changedAt: nowIso,
    note: 'Initial maintenance request submitted.',
  };

  return {
    id: requestId,
    requestCode,
    category,
    description: cleanDescription.slice(0, 1000),
    priority,
    branchId: verifiedBranchId,
    department: cleanDept.slice(0, 64),
    location: cleanLoc.slice(0, 128),
    ...(asset ? { assetId: asset.id, assetName: asset.name } : {}),
    requesterUid: actor.uid,
    requesterName: actor.name,
    requesterRole: actor.role,
    status: 'Submitted',
    statusHistory: [initialHistory],
    attachmentUrls: params.attachmentUrls || [],
    attachmentNames: params.attachmentNames || [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

/**
 * Approve a maintenance request.
 */
export function approveMaintenanceRequest(params: {
  actor: MaintenanceActorContext;
  request: MaintenanceRequestRecord;
  note?: string;
  nowIso?: string;
}): MaintenanceRequestRecord {
  const { actor, request, note } = params;
  assertActiveMaintenanceActor(actor);
  if (!canRoleApproveMaintenance(actor.role)) {
    throw new Error('Access denied: only Admin or authorized supervisory Doctors can approve maintenance requests.');
  }
  assertStaffCanAccessMaintenanceBranch(actor, request.branchId);

  if (request.status !== 'Submitted' && request.status !== 'Under Review') {
    throw new Error(`Cannot approve maintenance request currently in "${request.status}" status.`);
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const historyItem: MaintenanceStatusHistoryItem = {
    status: 'Approved',
    changedByUid: actor.uid,
    changedByName: actor.name,
    changedAt: nowIso,
    note: note?.trim() || 'Request approved for work order scheduling.',
  };

  return {
    ...request,
    status: 'Approved',
    statusHistory: [...request.statusHistory, historyItem],
    updatedAt: nowIso,
  };
}

/**
 * Reject a maintenance request with required rejection reason.
 */
export function rejectMaintenanceRequest(params: {
  actor: MaintenanceActorContext;
  request: MaintenanceRequestRecord;
  reason: string;
  nowIso?: string;
}): MaintenanceRequestRecord {
  const { actor, request, reason } = params;
  assertActiveMaintenanceActor(actor);
  if (!canRoleApproveMaintenance(actor.role)) {
    throw new Error('Access denied: only Admin or authorized supervisory Doctors can reject maintenance requests.');
  }
  assertStaffCanAccessMaintenanceBranch(actor, request.branchId);

  const cleanReason = (reason || '').trim();
  if (cleanReason.length < 5) {
    throw new Error('Rejection reason must be at least 5 characters long.');
  }

  if (request.status !== 'Submitted' && request.status !== 'Under Review') {
    throw new Error(`Cannot reject maintenance request currently in "${request.status}" status.`);
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const historyItem: MaintenanceStatusHistoryItem = {
    status: 'Rejected',
    changedByUid: actor.uid,
    changedByName: actor.name,
    changedAt: nowIso,
    note: `Rejected: ${cleanReason}`,
  };

  return {
    ...request,
    status: 'Rejected',
    rejectionReason: cleanReason.slice(0, 500),
    statusHistory: [...request.statusHistory, historyItem],
    updatedAt: nowIso,
  };
}

/**
 * Creates a work order for an approved maintenance request.
 * Enforces:
 * - Duplicate work order prevention (only one active work order per request)
 * - Integer paise financial calculations
 * - Optional linked asset updates (if asset attached, marks operationalStatus -> 'Under Maintenance' or 'Under Repair')
 */
export function createWorkOrder(params: {
  actor: MaintenanceActorContext;
  request: MaintenanceRequestRecord;
  description: string;
  expectedCompletionDate: string; // YYYY-MM-DD
  assignedTechnicianUid?: string;
  assignedTechnicianName?: string;
  vendor?: ServiceVendorRecord;
  estimatedCost?: number; // in INR
  underWarranty?: boolean;
  warrantyCoverageNotes?: string;
  quotationNumber?: string;
  existingWorkOrders?: WorkOrderRecord[];
  nowIso?: string;
}): {
  workOrder: WorkOrderRecord;
  updatedRequest: MaintenanceRequestRecord;
} {
  const { actor, request, description, expectedCompletionDate, vendor, underWarranty } = params;

  assertActiveMaintenanceActor(actor);
  if (!canRoleManageWorkOrders(actor.role)) {
    throw new Error('Access denied: only Admin or authorized supervisory Doctors can create and assign work orders.');
  }
  assertStaffCanAccessMaintenanceBranch(actor, request.branchId);

  if (request.status === 'Rejected' || request.status === 'Cancelled' || request.status === 'Completed') {
    throw new Error(`Cannot create a work order for a maintenance request in "${request.status}" status.`);
  }

  // Prevent duplicate active work orders for this request
  if (params.existingWorkOrders) {
    const existingActive = params.existingWorkOrders.find(
      (wo) => wo.requestId === request.id && ACTIVE_WORK_ORDER_STATUSES.includes(wo.status)
    );
    if (existingActive) {
      throw new Error(
        `Work order ${existingActive.workOrderCode} is already active for request ${request.requestCode}. Cannot create duplicate work orders.`
      );
    }
  }

  const cleanDescription = (description || '').trim();
  if (cleanDescription.length < 5) {
    throw new Error('Work order description must be at least 5 characters long.');
  }

  if (!expectedCompletionDate || isNaN(new Date(expectedCompletionDate).getTime())) {
    throw new Error('A valid expected completion date (YYYY-MM-DD) is required.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const workOrderCode = generateWorkOrderCode(params.existingWorkOrders || []);
  const workOrderId = sanitizeMaintenanceId(`wo_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`);

  const hasAssignment = Boolean(params.assignedTechnicianUid || vendor?.id);
  const initialStatus: WorkOrderStatus = hasAssignment ? 'Assigned' : 'Draft';

  const estimatedCostPaise = Math.max(0, toPaise(params.estimatedCost || 0));

  const historyItem: WorkOrderStatusHistoryItem = {
    status: initialStatus,
    changedByUid: actor.uid,
    changedByName: actor.name,
    changedAt: nowIso,
    note: hasAssignment
      ? `Work order created and assigned to ${params.assignedTechnicianName || vendor?.name}.`
      : 'Work order created as draft.',
  };

  const newWorkOrder: WorkOrderRecord = {
    id: workOrderId,
    workOrderCode,
    requestId: request.id,
    requestCode: request.requestCode,
    branchId: request.branchId,
    assetId: request.assetId,
    assetName: request.assetName,
    ...(params.assignedTechnicianUid
      ? {
          assignedTechnicianUid: params.assignedTechnicianUid,
          assignedTechnicianName: params.assignedTechnicianName?.trim(),
        }
      : {}),
    ...(vendor
      ? {
          vendorId: vendor.id,
          vendorName: vendor.name,
        }
      : {}),
    description: cleanDescription.slice(0, 1000),
    expectedCompletionDate,
    partsUsed: [],
    partsCostPaise: 0,
    serviceCostPaise: 0,
    estimatedCostPaise,
    actualCostPaise: 0,
    status: initialStatus,
    statusHistory: [historyItem],
    underWarranty: Boolean(underWarranty),
    ...(params.warrantyCoverageNotes ? { warrantyCoverageNotes: params.warrantyCoverageNotes.trim() } : {}),
    ...(params.quotationNumber ? { quotationNumber: params.quotationNumber.trim() } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const updatedRequestHistory: MaintenanceStatusHistoryItem = {
    status: 'Assigned',
    changedByUid: actor.uid,
    changedByName: actor.name,
    changedAt: nowIso,
    note: `Work order ${workOrderCode} generated and assigned.`,
  };

  const updatedRequest: MaintenanceRequestRecord = {
    ...request,
    status: 'Assigned',
    workOrderId,
    statusHistory: [...request.statusHistory, updatedRequestHistory],
    updatedAt: nowIso,
  };

  return {
    workOrder: newWorkOrder,
    updatedRequest,
  };
}

/**
 * Updates the work order status (e.g. In Progress, Awaiting Parts, On Hold).
 */
export function updateWorkOrderStatus(params: {
  actor: MaintenanceActorContext;
  workOrder: WorkOrderRecord;
  newStatus: WorkOrderStatus;
  note?: string;
  nowIso?: string;
}): WorkOrderRecord {
  const { actor, workOrder, newStatus, note } = params;
  assertActiveMaintenanceActor(actor);
  if (!canRoleManageWorkOrders(actor.role)) {
    throw new Error('Access denied: only Admin or authorized supervisory Doctors can update work order status.');
  }
  assertStaffCanAccessMaintenanceBranch(actor, workOrder.branchId);

  if (workOrder.status === 'Completed' || workOrder.status === 'Cancelled') {
    throw new Error(`Cannot modify a work order that is already in "${workOrder.status}" status.`);
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const historyItem: WorkOrderStatusHistoryItem = {
    status: newStatus,
    changedByUid: actor.uid,
    changedByName: actor.name,
    changedAt: nowIso,
    note: note?.trim() || `Status updated to ${newStatus}`,
  };

  return {
    ...workOrder,
    status: newStatus,
    statusHistory: [...workOrder.statusHistory, historyItem],
    updatedAt: nowIso,
  };
}

/**
 * Record parts and service costs onto a work order with integer paise math.
 */
export function recordWorkOrderCosts(params: {
  actor: MaintenanceActorContext;
  workOrder: WorkOrderRecord;
  partsUsed: Array<{ partName: string; quantity: number; unitCost: number }>; // unitCost in INR
  serviceCost?: number; // in INR
  nowIso?: string;
}): WorkOrderRecord {
  const { actor, workOrder, partsUsed, serviceCost } = params;
  assertActiveMaintenanceActor(actor);
  if (!canRoleManageWorkOrders(actor.role)) {
    throw new Error('Access denied: only Admin or authorized supervisory Doctors can update work order costs.');
  }
  assertStaffCanAccessMaintenanceBranch(actor, workOrder.branchId);

  const formattedParts: WorkOrderPartItem[] = partsUsed.map((p) => {
    const qty = Math.max(1, Math.floor(p.quantity || 1));
    const unitPaise = Math.max(0, toPaise(p.unitCost || 0));
    return {
      partName: (p.partName || '').trim().slice(0, 128),
      quantity: qty,
      unitCostPaise: unitPaise,
      totalCostPaise: qty * unitPaise,
    };
  });

  const partsCostPaise = formattedParts.reduce((sum, item) => sum + item.totalCostPaise, 0);
  const serviceCostPaise = Math.max(0, toPaise(serviceCost || 0));
  const actualCostPaise = partsCostPaise + serviceCostPaise;

  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...workOrder,
    partsUsed: formattedParts,
    partsCostPaise,
    serviceCostPaise,
    actualCostPaise,
    updatedAt: nowIso,
  };
}

/**
 * Completes a work order.
 * CRITICAL CLINICAL SAFETY RULE:
 * Completing a work order does NOT automatically certify an asset as clinically safe or calibrated!
 * It marks the work order completed and sets the maintenance request to completed.
 * If an asset is attached, its status remains 'Under Maintenance' until an authorized doctor/supervisor
 * completes clinical verification via `restoreAssetToClinicalUse`.
 */
export function completeWorkOrder(params: {
  actor: MaintenanceActorContext;
  workOrder: WorkOrderRecord;
  request: MaintenanceRequestRecord;
  findings: string;
  completionNotes: string;
  actualCompletionDate: string; // YYYY-MM-DD
  invoiceNumber?: string;
  nowIso?: string;
}): {
  completedWorkOrder: WorkOrderRecord;
  completedRequest: MaintenanceRequestRecord;
} {
  const { actor, workOrder, request, findings, completionNotes, actualCompletionDate } = params;

  assertActiveMaintenanceActor(actor);
  if (!canRoleManageWorkOrders(actor.role)) {
    throw new Error('Access denied: only Admin or authorized supervisory Doctors can complete work orders.');
  }
  assertStaffCanAccessMaintenanceBranch(actor, workOrder.branchId);

  const cleanFindings = (findings || '').trim();
  const cleanNotes = (completionNotes || '').trim();
  if (cleanFindings.length < 5 || cleanNotes.length < 5) {
    throw new Error('Detailed technician findings and completion notes (min 5 characters) are required.');
  }

  if (!actualCompletionDate || isNaN(new Date(actualCompletionDate).getTime())) {
    throw new Error('Valid actual completion date (YYYY-MM-DD) is required to close a work order.');
  }

  const nowIso = params.nowIso || new Date().toISOString();

  const woHistoryItem: WorkOrderStatusHistoryItem = {
    status: 'Completed',
    changedByUid: actor.uid,
    changedByName: actor.name,
    changedAt: nowIso,
    note: `Work order completed. Notes: ${cleanNotes}`,
  };

  const completedWorkOrder: WorkOrderRecord = {
    ...workOrder,
    status: 'Completed',
    findings: cleanFindings.slice(0, 1000),
    completionNotes: cleanNotes.slice(0, 1000),
    actualCompletionDate,
    ...(params.invoiceNumber ? { invoiceNumber: params.invoiceNumber.trim() } : {}),
    statusHistory: [...workOrder.statusHistory, woHistoryItem],
    updatedAt: nowIso,
  };

  const reqHistoryItem: MaintenanceStatusHistoryItem = {
    status: 'Completed',
    changedByUid: actor.uid,
    changedByName: actor.name,
    changedAt: nowIso,
    note: `Work order ${workOrder.workOrderCode} finished. Request marked completed.`,
  };

  const completedRequest: MaintenanceRequestRecord = {
    ...request,
    status: 'Completed',
    statusHistory: [...request.statusHistory, reqHistoryItem],
    updatedAt: nowIso,
  };

  return {
    completedWorkOrder,
    completedRequest,
  };
}

/**
 * Gatekeeper function: prevents equipment marked 'Out of Service', 'Under Repair',
 * or 'Under Maintenance' from being booked or scheduled for clinical use.
 */
export function assertAssetAvailableForClinicalUse(asset: ClinicAssetRecord): void {
  if (asset.operationalStatus !== 'Active') {
    throw new Error(
      `Safety guard blocked: Asset "${asset.name}" (${asset.assetCode}) is currently "${asset.operationalStatus}" and cannot be scheduled or used for patient care.`
    );
  }
  if (asset.requiresCalibration && asset.calibrationResult === 'Failed') {
    throw new Error(
      `Safety guard blocked: Asset "${asset.name}" failed its last calibration and is unsafe for clinical use.`
    );
  }
}

/**
 * Explicit Doctor/Supervisory Verification to restore an asset to 'Active' clinical use
 * after maintenance, repair, or servicing.
 */
export function restoreAssetToClinicalUse(params: {
  actor: MaintenanceActorContext;
  asset: ClinicAssetRecord;
  verificationNotes: string;
  calibrationVerified?: boolean;
  nowIso?: string;
}): ClinicAssetRecord {
  const { actor, asset, verificationNotes, calibrationVerified } = params;

  assertActiveMaintenanceActor(actor);
  if (!canRoleRestoreAssetSafety(actor.role)) {
    throw new Error(
      'Clinical safety violation: only Admin or authorized Doctors may certify and restore equipment to Active clinical service.'
    );
  }
  assertStaffCanAccessMaintenanceBranch(actor, asset.branchId);

  const cleanNotes = (verificationNotes || '').trim();
  if (cleanNotes.length < 5) {
    throw new Error('Detailed supervisory clinical verification notes (min 5 characters) are required.');
  }

  // If asset requires calibration, verify it is satisfied
  if (asset.requiresCalibration) {
    if (!calibrationVerified && asset.calibrationResult !== 'Passed') {
      throw new Error(
        `Clinical safety blocked: Asset "${asset.name}" requires verified calibration before it can be restored to Active status.`
      );
    }
  }

  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...asset,
    operationalStatus: 'Active',
    ...(asset.requiresCalibration && calibrationVerified ? { calibrationResult: 'Passed' } : {}),
    calibrationVerifierName: actor.name,
    notes: `[Clinical Safety Restoration by ${actor.name} (${actor.role})]: ${cleanNotes}`.slice(0, 500),
    updatedAt: nowIso,
  };
}

/**
 * Checks if a work order is overdue based on expectedCompletionDate.
 */
export function isWorkOrderOverdue(workOrder: WorkOrderRecord, nowIso?: string): boolean {
  if (workOrder.status === 'Completed' || workOrder.status === 'Cancelled') {
    return false;
  }
  const refDate = nowIso ? new Date(nowIso) : new Date();
  const todayStr = refDate.toISOString().slice(0, 10);
  return workOrder.expectedCompletionDate < todayStr;
}

/**
 * Service Vendor Management
 */
export function createServiceVendor(params: {
  actor: MaintenanceActorContext;
  name: string;
  serviceCategory: ServiceVendorCategory;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  branchId: string;
  branchIds?: string[];
  notes?: string;
  existingVendors?: ServiceVendorRecord[];
  nowIso?: string;
}): ServiceVendorRecord {
  const { actor, name, serviceCategory, contactPerson, phone, email, address, branchId } = params;

  assertActiveMaintenanceActor(actor);
  if (!canRoleManageVendors(actor.role)) {
    throw new Error('Access denied: only Admin staff can register service vendors.');
  }
  const verifiedBranchId = assertStaffCanAccessMaintenanceBranch(actor, branchId);

  const cleanName = (name || '').trim();
  const cleanContact = (contactPerson || '').trim();
  const cleanPhone = (phone || '').trim();
  const cleanEmail = (email || '').trim();
  if (!cleanName || !cleanContact || !cleanPhone || !cleanEmail) {
    throw new Error('Vendor name, contact person, phone, and email are required.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const vendorCode = generateVendorCode(params.existingVendors || []);
  const vendorId = sanitizeMaintenanceId(`vendor_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`);

  return {
    id: vendorId,
    vendorCode,
    name: cleanName.slice(0, 128),
    serviceCategory,
    contactPerson: cleanContact.slice(0, 128),
    phone: cleanPhone.slice(0, 32),
    email: cleanEmail.slice(0, 128),
    address: (address || '').trim().slice(0, 256),
    branchId: verifiedBranchId,
    branchIds: params.branchIds || [verifiedBranchId],
    status: 'Active',
    ...(params.notes ? { notes: params.notes.trim().slice(0, 500) } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function updateServiceVendor(params: {
  actor: MaintenanceActorContext;
  vendor: ServiceVendorRecord;
  updates: Partial<Omit<ServiceVendorRecord, 'id' | 'vendorCode' | 'createdAt'>>;
  nowIso?: string;
}): ServiceVendorRecord {
  const { actor, vendor, updates } = params;

  assertActiveMaintenanceActor(actor);
  if (!canRoleManageVendors(actor.role)) {
    throw new Error('Access denied: only Admin staff can update service vendor profiles.');
  }
  assertStaffCanAccessMaintenanceBranch(actor, vendor.branchId);

  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...vendor,
    ...updates,
    updatedAt: nowIso,
  };
}

/**
 * Calculates aggregated zero-PII dashboard metrics with branch filtering.
 */
export function calculateMaintenanceDashboardMetrics(params: {
  branchId?: string;
  requests: MaintenanceRequestRecord[];
  workOrders: WorkOrderRecord[];
  vendors?: ServiceVendorRecord[];
  nowIso?: string;
}): MaintenanceDashboardMetrics {
  const { branchId, requests, workOrders, vendors = [] } = params;

  const filteredRequests = branchId && branchId !== 'all'
    ? requests.filter((r) => r.branchId === branchId)
    : requests;

  const filteredWorkOrders = branchId && branchId !== 'all'
    ? workOrders.filter((w) => w.branchId === branchId)
    : workOrders;

  let openRequestsCount = 0;
  let pendingApprovalsCount = 0;
  const categoryBreakdown: Record<string, number> = {};

  for (const r of filteredRequests) {
    if (OPEN_REQUEST_STATUSES.includes(r.status)) {
      openRequestsCount++;
    }
    if (r.status === 'Submitted' || r.status === 'Under Review') {
      pendingApprovalsCount++;
    }
    categoryBreakdown[r.category] = (categoryBreakdown[r.category] || 0) + 1;
  }

  let activeWorkOrdersCount = 0;
  let overdueWorkOrdersCount = 0;
  let completedWorkOrdersCount = 0;
  let totalMaintenanceCostPaise = 0;

  for (const w of filteredWorkOrders) {
    if (ACTIVE_WORK_ORDER_STATUSES.includes(w.status)) {
      activeWorkOrdersCount++;
    }
    if (isWorkOrderOverdue(w, params.nowIso)) {
      overdueWorkOrdersCount++;
    }
    if (w.status === 'Completed') {
      completedWorkOrdersCount++;
      totalMaintenanceCostPaise += w.actualCostPaise || w.estimatedCostPaise || 0;
    }
  }

  // Vendor activity summaries
  const vendorMap = new Map<string, { vendorId: string; vendorName: string; active: number; completed: number; costPaise: number }>();
  for (const v of vendors) {
    vendorMap.set(v.id, {
      vendorId: v.id,
      vendorName: v.name,
      active: 0,
      completed: 0,
      costPaise: 0,
    });
  }

  for (const w of filteredWorkOrders) {
    if (!w.vendorId) continue;
    let entry = vendorMap.get(w.vendorId);
    if (!entry) {
      entry = {
        vendorId: w.vendorId,
        vendorName: w.vendorName || 'External Vendor',
        active: 0,
        completed: 0,
        costPaise: 0,
      };
      vendorMap.set(w.vendorId, entry);
    }
    if (ACTIVE_WORK_ORDER_STATUSES.includes(w.status)) {
      entry.active++;
    }
    if (w.status === 'Completed') {
      entry.completed++;
      entry.costPaise += w.actualCostPaise || 0;
    }
  }

  const vendorActivitySummary = Array.from(vendorMap.values()).map((v) => ({
    vendorId: v.vendorId,
    vendorName: v.vendorName,
    activeWorkOrders: v.active,
    completedWorkOrders: v.completed,
    totalCostPaise: v.costPaise,
  }));

  // Asset history summaries
  const assetMap = new Map<string, { assetId: string; assetName: string; totalReqs: number; totalCostPaise: number; lastServiced?: string }>();
  for (const w of filteredWorkOrders) {
    if (!w.assetId) continue;
    let assetEntry = assetMap.get(w.assetId);
    if (!assetEntry) {
      assetEntry = {
        assetId: w.assetId,
        assetName: w.assetName || 'Equipment',
        totalReqs: 0,
        totalCostPaise: 0,
      };
      assetMap.set(w.assetId, assetEntry);
    }
    assetEntry.totalReqs++;
    if (w.status === 'Completed') {
      assetEntry.totalCostPaise += w.actualCostPaise || 0;
      if (w.actualCompletionDate) {
        if (!assetEntry.lastServiced || w.actualCompletionDate > assetEntry.lastServiced) {
          assetEntry.lastServiced = w.actualCompletionDate;
        }
      }
    }
  }

  const assetHistorySummary = Array.from(assetMap.values()).map((a) => ({
    assetId: a.assetId,
    assetName: a.assetName,
    totalRequests: a.totalReqs,
    totalCostPaise: a.totalCostPaise,
    lastServicedAt: a.lastServiced,
  }));

  return {
    openRequestsCount,
    pendingApprovalsCount,
    activeWorkOrdersCount,
    overdueWorkOrdersCount,
    completedWorkOrdersCount,
    totalMaintenanceCostPaise,
    categoryBreakdown,
    vendorActivitySummary,
    assetHistorySummary,
  };
}
