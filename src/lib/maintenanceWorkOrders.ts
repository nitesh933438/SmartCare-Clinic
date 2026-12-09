/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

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
  // Admin, Doctor, Receptionist, and Pharmacist can create permitted maintenance requests.
  // Accountant views authorized maintenance expenses/cost summaries only.
  return role === 'Admin' || role === 'Doctor' || role === 'Receptionist' || role === 'Pharmacist';
}

export function canRoleViewMaintenanceCosts(role?: StaffRole | null): boolean {
  if (!role) return false;
  return role === 'Admin' || role === 'Accountant' || role === 'Doctor';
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

export function assertNonNegativeIntegerPaise(value: number, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value) || value < 0) {
    throw new Error(`Invalid monetary value for ${label}: must be a non-negative integer in paise.`);
  }
  return value;
}

/**
 * Validates that maintenance attachments reference only the clinic's private
 * document-storage abstraction keys (no raw public URLs or external links).
 */
export function validateSecureMaintenanceAttachments(storageKeys?: string[]): string[] {
  if (!storageKeys || storageKeys.length === 0) return [];
  if (storageKeys.length > 10) {
    throw new Error('A maximum of 10 secure document attachments is permitted per maintenance request.');
  }
  return storageKeys.map((raw) => {
    const key = (raw || '').trim();
    if (!key) {
      throw new Error('Attachment storage key cannot be empty.');
    }
    if (/^(https?:|data:|javascript:|blob:)/i.test(key)) {
      throw new Error(
        `Insecure attachment rejected ("${key.slice(0, 32)}..."): public or inline URLs are prohibited. Use private clinic document storage keys only.`
      );
    }
    if (key.includes('..') || !/^(private\/|clinic-docs\/|maintenance-docs\/|doc_[a-zA-Z0-9_-]+)/.test(key)) {
      throw new Error(
        `Invalid private document storage key "${key}". Attachments must originate from the clinic document storage abstraction without path traversal.`
      );
    }
    return key.slice(0, 256);
  });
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

const VALID_REQUEST_TRANSITIONS: Record<MaintenanceRequestStatus, MaintenanceRequestStatus[]> = {
  Submitted: ['Under Review', 'Approved', 'Rejected', 'Cancelled'],
  'Under Review': ['Approved', 'Rejected', 'On Hold', 'Cancelled'],
  Approved: ['Assigned', 'On Hold', 'Cancelled'],
  Rejected: [],
  Assigned: ['In Progress', 'On Hold', 'Cancelled'],
  'In Progress': ['On Hold', 'Completed', 'Cancelled'],
  'On Hold': ['Under Review', 'Approved', 'Assigned', 'In Progress', 'Cancelled'],
  Completed: [],
  Cancelled: [],
};

const VALID_WORK_ORDER_TRANSITIONS: Record<WorkOrderStatus, WorkOrderStatus[]> = {
  Draft: ['Assigned', 'In Progress', 'Cancelled'],
  Assigned: ['In Progress', 'Awaiting Parts', 'Completed', 'Cancelled'],
  'In Progress': ['Awaiting Parts', 'Completed', 'Cancelled'],
  'Awaiting Parts': ['In Progress', 'Completed', 'Cancelled'],
  Completed: [],
  Cancelled: [],
};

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
 * Creates a new Maintenance Request with idempotency retry protection,
 * duplicate checking, secure attachment validation, branch verification, and status trail.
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
  attachmentStorageKeys?: string[];
  attachmentUrls?: string[];
  attachmentNames?: string[];
  existingRequests?: MaintenanceRequestRecord[];
  idempotencyKey?: string;
  nowIso?: string;
}): MaintenanceRequestRecord {
  const { actor, category, description, priority, branchId, department, location, asset } = params;

  assertActiveMaintenanceActor(actor);
  if (!canRoleReportMaintenance(actor.role)) {
    throw new Error(`Access denied: role "${actor.role}" is not authorized to create maintenance requests.`);
  }

  const verifiedBranchId = assertStaffCanAccessMaintenanceBranch(actor, branchId);

  // Safe retry via idempotencyKey
  if (params.idempotencyKey && params.existingRequests) {
    const existingByKey = params.existingRequests.find(
      (r) => r.idempotencyKey === params.idempotencyKey
    );
    if (existingByKey) {
      return existingByKey;
    }
  }

  // Enforce Receptionist / Pharmacist scope policies
  if (actor.role === 'Receptionist' && category === 'Medical Equipment') {
    throw new Error(
      'Role policy: Receptionists may report facility, HVAC, electrical, plumbing, IT, or general issues. Clinical medical equipment faults must be reported by a Doctor, Pharmacist, or Admin.'
    );
  }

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

  // Validate private document storage keys (reject public URLs)
  const rawKeys = params.attachmentStorageKeys?.length
    ? params.attachmentStorageKeys
    : params.attachmentUrls;
  const validatedKeys = validateSecureMaintenanceAttachments(rawKeys);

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
  const requestId = params.idempotencyKey
    ? sanitizeMaintenanceId(`mr_${params.idempotencyKey}`)
    : sanitizeMaintenanceId(`mr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`);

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
    attachmentStorageKeys: validatedKeys,
    attachmentUrls: validatedKeys,
    attachmentNames: (params.attachmentNames || []).map((n) => n.trim().slice(0, 128)),
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey.trim().slice(0, 128) } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

/**
 * Controlled status transition for maintenance requests with append-only history.
 */
export function transitionMaintenanceRequestStatus(params: {
  actor: MaintenanceActorContext;
  request: MaintenanceRequestRecord;
  newStatus: MaintenanceRequestStatus;
  note?: string;
  nowIso?: string;
}): MaintenanceRequestRecord {
  const { actor, request, newStatus, note } = params;
  assertActiveMaintenanceActor(actor);
  assertStaffCanAccessMaintenanceBranch(actor, request.branchId);

  const allowedTargets = VALID_REQUEST_TRANSITIONS[request.status] || [];
  if (!allowedTargets.includes(newStatus)) {
    throw new Error(
      `Invalid status transition: cannot move maintenance request ${request.requestCode} from "${request.status}" to "${newStatus}".`
    );
  }

  // Only Admin/Doctor may review, approve, reject, hold, assign, or complete.
  // Original requester may cancel their own Submitted request.
  const isSelfCancelSubmitted =
    newStatus === 'Cancelled' &&
    request.status === 'Submitted' &&
    request.requesterUid === actor.uid;

  if (!canRoleApproveMaintenance(actor.role) && !isSelfCancelSubmitted) {
    throw new Error(
      `Access denied: role "${actor.role}" is not authorized to change maintenance request status to "${newStatus}".`
    );
  }

  const cleanNote = (note || '').trim();
  if ((newStatus === 'Rejected' || newStatus === 'Cancelled') && cleanNote.length < 5) {
    throw new Error(`A reason (min 5 characters) is required to mark a request as ${newStatus}.`);
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const historyItem: MaintenanceStatusHistoryItem = {
    status: newStatus,
    changedByUid: actor.uid,
    changedByName: actor.name,
    changedAt: nowIso,
    note: cleanNote || `Status changed to ${newStatus}.`,
  };

  return {
    ...request,
    status: newStatus,
    ...(newStatus === 'Rejected' ? { rejectionReason: cleanNote.slice(0, 500) } : {}),
    ...(newStatus === 'Cancelled' ? { cancellationReason: cleanNote.slice(0, 500) } : {}),
    statusHistory: [...request.statusHistory, historyItem],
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
 * Validates that a service vendor is Active and associated with the work order branch.
 */
export function assertVendorEligibleForBranch(vendor: ServiceVendorRecord, branchId: string): void {
  if (vendor.status !== 'Active') {
    throw new Error(`Vendor "${vendor.name}" (${vendor.vendorCode}) is Inactive and cannot be assigned to a work order.`);
  }
  const allowedBranches = vendor.branchIds && vendor.branchIds.length > 0 ? vendor.branchIds : [vendor.branchId];
  if (!allowedBranches.includes('all') && !allowedBranches.includes(branchId)) {
    throw new Error(
      `Branch isolation denied: Vendor "${vendor.name}" is not authorized for branch "${branchId}".`
    );
  }
}

/**
 * Creates a work order from an approved maintenance request.
 * Enforces:
 * - Approved request prerequisite
 * - Idempotent retry via idempotencyKey
 * - Duplicate work order prevention unless explicitly Admin-authorized with audited reason
 * - Active & branch-eligible service vendor validation
 * - Integer paise financial calculations
 * - Linked Phase 59 asset status transition (Active -> Under Maintenance / Under Repair)
 *   while strictly preserving calibration and warranty history
 */
export function createWorkOrder(params: {
  actor: MaintenanceActorContext;
  request: MaintenanceRequestRecord;
  description: string;
  plannedStartDate?: string; // YYYY-MM-DD
  expectedCompletionDate: string; // YYYY-MM-DD
  assignedTechnicianUid?: string;
  assignedTechnicianName?: string;
  vendor?: ServiceVendorRecord;
  estimatedCost?: number; // in INR
  estimatedCostPaise?: number; // direct integer paise (optional alternative)
  underWarranty?: boolean;
  warrantyCoverageNotes?: string;
  quotationNumber?: string;
  linkedAsset?: ClinicAssetRecord;
  assetMaintenanceMode?: 'Under Maintenance' | 'Under Repair';
  existingWorkOrders?: WorkOrderRecord[];
  allowAuthorizedDuplicate?: boolean;
  duplicateAuthorizationReason?: string;
  idempotencyKey?: string;
  nowIso?: string;
}): {
  workOrder: WorkOrderRecord;
  updatedRequest: MaintenanceRequestRecord;
  updatedAsset?: ClinicAssetRecord;
  wasIdempotentHit: boolean;
} {
  const { actor, request, description, expectedCompletionDate, vendor, underWarranty } = params;

  assertActiveMaintenanceActor(actor);
  if (!canRoleManageWorkOrders(actor.role)) {
    throw new Error('Access denied: only Admin or authorized supervisory Doctors can create and assign work orders.');
  }
  assertStaffCanAccessMaintenanceBranch(actor, request.branchId);

  // Safe retry via idempotencyKey
  if (params.idempotencyKey && params.existingWorkOrders) {
    const existingByKey = params.existingWorkOrders.find(
      (wo) => wo.idempotencyKey === params.idempotencyKey
    );
    if (existingByKey) {
      return {
        workOrder: existingByKey,
        updatedRequest: request,
        updatedAsset: params.linkedAsset,
        wasIdempotentHit: true,
      };
    }
  }

  // Must come from an Approved request (or Assigned/In Progress ONLY when Admin explicitly authorizes duplicate)
  const isApprovedOrReopenable =
    request.status === 'Approved' ||
    request.status === 'On Hold' ||
    (params.allowAuthorizedDuplicate && (request.status === 'Assigned' || request.status === 'In Progress'));

  if (!isApprovedOrReopenable) {
    throw new Error(
      `Cannot create a work order for maintenance request ${request.requestCode} in "${request.status}" status. Request must be Approved first.`
    );
  }

  // Prevent duplicate active work orders for this request unless explicitly authorized by Admin
  let authorizedDuplicateReason: string | undefined;
  if (params.existingWorkOrders) {
    const existingActive = params.existingWorkOrders.find(
      (wo) => wo.requestId === request.id && ACTIVE_WORK_ORDER_STATUSES.includes(wo.status)
    );
    if (existingActive) {
      if (!params.allowAuthorizedDuplicate) {
        throw new Error(
          `Work order ${existingActive.workOrderCode} is already active for request ${request.requestCode}. Cannot create duplicate work orders without explicit Admin authorization.`
        );
      }
      if (actor.role !== 'Admin') {
        throw new Error(
          'Access denied: only Admin may explicitly authorize a duplicate work order for an already active request.'
        );
      }
      const cleanDupReason = (params.duplicateAuthorizationReason || '').trim();
      if (cleanDupReason.length < 10) {
        throw new Error(
          'Explicit duplicate work order authorization requires an audited reason of at least 10 characters.'
        );
      }
      authorizedDuplicateReason = cleanDupReason.slice(0, 500);
    }
  }

  if (vendor) {
    assertVendorEligibleForBranch(vendor, request.branchId);
  }

  const cleanDescription = (description || '').trim();
  if (cleanDescription.length < 5) {
    throw new Error('Work order description must be at least 5 characters long.');
  }

  if (!expectedCompletionDate || isNaN(new Date(expectedCompletionDate).getTime())) {
    throw new Error('A valid expected completion date (YYYY-MM-DD) is required.');
  }

  if (params.plannedStartDate && isNaN(new Date(params.plannedStartDate).getTime())) {
    throw new Error('Planned start date must be a valid date (YYYY-MM-DD).');
  }
  if (params.plannedStartDate && params.plannedStartDate > expectedCompletionDate) {
    throw new Error('Planned start date cannot be later than expected completion date.');
  }

  const estimatedCostPaise =
    params.estimatedCostPaise !== undefined
      ? assertNonNegativeIntegerPaise(params.estimatedCostPaise, 'estimatedCostPaise')
      : assertNonNegativeIntegerPaise(
          toPaise(params.estimatedCost ?? 0),
          'estimatedCost'
        );

  const nowIso = params.nowIso || new Date().toISOString();
  const workOrderCode = generateWorkOrderCode(params.existingWorkOrders || []);
  const workOrderId = params.idempotencyKey
    ? sanitizeMaintenanceId(`wo_${params.idempotencyKey}`)
    : sanitizeMaintenanceId(`wo_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`);

  const hasAssignment = Boolean(params.assignedTechnicianUid || vendor?.id);
  const initialStatus: WorkOrderStatus = hasAssignment ? 'Assigned' : 'Draft';

  const historyItem: WorkOrderStatusHistoryItem = {
    status: initialStatus,
    changedByUid: actor.uid,
    changedByName: actor.name,
    changedAt: nowIso,
    note: authorizedDuplicateReason
      ? `Authorized secondary work order created (Reason: ${authorizedDuplicateReason}).`
      : hasAssignment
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
    ...(params.plannedStartDate ? { plannedStartDate: params.plannedStartDate } : {}),
    expectedCompletionDate,
    partsUsed: [],
    partsCostPaise: 0,
    serviceCostPaise: 0,
    estimatedCostPaise,
    actualCostPaise: 0,
    status: initialStatus,
    statusHistory: [historyItem],
    underWarranty: Boolean(underWarranty),
    ...(params.warrantyCoverageNotes ? { warrantyCoverageNotes: params.warrantyCoverageNotes.trim().slice(0, 500) } : {}),
    ...(params.quotationNumber ? { quotationNumber: params.quotationNumber.trim().slice(0, 64) } : {}),
    ...(authorizedDuplicateReason ? { authorizedDuplicateReason } : {}),
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey.trim().slice(0, 128) } : {}),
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

  // Update linked asset status (preserving calibration and warranty history!)
  let updatedAsset: ClinicAssetRecord | undefined;
  if (params.linkedAsset && request.assetId && params.linkedAsset.id === request.assetId) {
    if (params.linkedAsset.branchId !== request.branchId) {
      throw new Error(
        `Asset branch mismatch: "${params.linkedAsset.name}" belongs to "${params.linkedAsset.branchId}".`
      );
    }
    const targetAssetStatus =
      params.assetMaintenanceMode ||
      (request.priority === 'Emergency' || request.priority === 'High' ? 'Under Repair' : 'Under Maintenance');
    updatedAsset = {
      ...params.linkedAsset,
      operationalStatus: targetAssetStatus,
      // Explicitly preserve calibration & warranty fields
      lastCalibrationDate: params.linkedAsset.lastCalibrationDate,
      nextCalibrationDueDate: params.linkedAsset.nextCalibrationDueDate,
      calibrationResult: params.linkedAsset.calibrationResult,
      warrantyStartDate: params.linkedAsset.warrantyStartDate,
      warrantyEndDate: params.linkedAsset.warrantyEndDate,
      warrantyProvider: params.linkedAsset.warrantyProvider,
      updatedAt: nowIso,
    };
  }

  return {
    workOrder: newWorkOrder,
    updatedRequest,
    updatedAsset,
    wasIdempotentHit: false,
  };
}

/**
 * Updates the work order status (e.g. In Progress, Awaiting Parts, Cancelled).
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

  const allowed = VALID_WORK_ORDER_TRANSITIONS[workOrder.status] || [];
  if (!allowed.includes(newStatus)) {
    throw new Error(
      `Invalid work order transition: cannot change ${workOrder.workOrderCode} from "${workOrder.status}" to "${newStatus}".`
    );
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
 * Updates service vendor visit, quotation, invoice, and warranty metadata on a work order.
 * Explicitly blocks patient fields to ensure vendors never receive patient records.
 */
export function updateWorkOrderServiceDetails(params: {
  actor: MaintenanceActorContext;
  workOrder: WorkOrderRecord;
  vendor?: ServiceVendorRecord;
  serviceVisitDate?: string;
  quotationNumber?: string;
  invoiceNumber?: string;
  underWarranty?: boolean;
  warrantyCoverageNotes?: string;
  nowIso?: string;
}): WorkOrderRecord {
  const { actor, workOrder, vendor } = params;
  assertActiveMaintenanceActor(actor);
  if (!canRoleManageWorkOrders(actor.role)) {
    throw new Error('Access denied: only Admin or authorized supervisory Doctors can update service visit details.');
  }
  assertStaffCanAccessMaintenanceBranch(actor, workOrder.branchId);

  if (vendor) {
    assertVendorEligibleForBranch(vendor, workOrder.branchId);
  }

  if (params.serviceVisitDate && isNaN(new Date(params.serviceVisitDate).getTime())) {
    throw new Error('Invalid service visit date format (expected YYYY-MM-DD).');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...workOrder,
    ...(vendor ? { vendorId: vendor.id, vendorName: vendor.name } : {}),
    ...(params.serviceVisitDate !== undefined ? { serviceVisitDate: params.serviceVisitDate || undefined } : {}),
    ...(params.quotationNumber !== undefined ? { quotationNumber: params.quotationNumber.trim().slice(0, 64) || undefined } : {}),
    ...(params.invoiceNumber !== undefined ? { invoiceNumber: params.invoiceNumber.trim().slice(0, 64) || undefined } : {}),
    ...(params.underWarranty !== undefined ? { underWarranty: Boolean(params.underWarranty) } : {}),
    ...(params.warrantyCoverageNotes !== undefined
      ? { warrantyCoverageNotes: params.warrantyCoverageNotes.trim().slice(0, 500) || undefined }
      : {}),
    updatedAt: nowIso,
  };
}

/**
 * Record parts and service costs onto a work order with strict integer paise validation.
 */
export function recordWorkOrderCosts(params: {
  actor: MaintenanceActorContext;
  workOrder: WorkOrderRecord;
  partsUsed: Array<{ partName: string; quantity: number; unitCost?: number; unitCostPaise?: number }>;
  serviceCost?: number; // in INR
  serviceCostPaise?: number; // direct integer paise
  nowIso?: string;
}): WorkOrderRecord {
  const { actor, workOrder, partsUsed, serviceCost } = params;
  assertActiveMaintenanceActor(actor);
  if (!canRoleManageWorkOrders(actor.role)) {
    throw new Error('Access denied: only Admin or authorized supervisory Doctors can update work order costs.');
  }
  assertStaffCanAccessMaintenanceBranch(actor, workOrder.branchId);

  if (workOrder.status === 'Cancelled') {
    throw new Error('Cannot record costs on a cancelled work order.');
  }

  const formattedParts: WorkOrderPartItem[] = partsUsed.map((p) => {
    const cleanPartName = (p.partName || '').trim();
    if (!cleanPartName) {
      throw new Error('Each part entry must include a valid part name.');
    }
    const qty = Number(p.quantity);
    if (!Number.isInteger(qty) || qty < 1) {
      throw new Error(`Invalid quantity for part "${cleanPartName}": must be a positive integer.`);
    }
    if (p.unitCost !== undefined && p.unitCost < 0) {
      throw new Error(`Invalid unit cost for part "${cleanPartName}": cannot be negative.`);
    }
    const unitPaise =
      p.unitCostPaise !== undefined
        ? assertNonNegativeIntegerPaise(p.unitCostPaise, `${cleanPartName} unitCostPaise`)
        : assertNonNegativeIntegerPaise(toPaise(p.unitCost ?? 0), `${cleanPartName} unitCost`);

    return {
      partName: cleanPartName.slice(0, 128),
      quantity: qty,
      unitCostPaise: unitPaise,
      totalCostPaise: assertNonNegativeIntegerPaise(qty * unitPaise, `${cleanPartName} totalCostPaise`),
    };
  });

  if (serviceCost !== undefined && serviceCost < 0) {
    throw new Error('Service charge cannot be negative.');
  }

  const partsCostPaise = assertNonNegativeIntegerPaise(
    formattedParts.reduce((sum, item) => sum + item.totalCostPaise, 0),
    'partsCostPaise'
  );
  const serviceCostPaise =
    params.serviceCostPaise !== undefined
      ? assertNonNegativeIntegerPaise(params.serviceCostPaise, 'serviceCostPaise')
      : assertNonNegativeIntegerPaise(toPaise(serviceCost ?? 0), 'serviceCost');

  const actualCostPaise = assertNonNegativeIntegerPaise(partsCostPaise + serviceCostPaise, 'actualCostPaise');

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
 * If an asset is attached, its status remains 'Under Maintenance' / 'Under Repair' until an
 * authorized doctor or admin performs clinical verification via `restoreAssetToClinicalUse`.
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

  if (workOrder.status === 'Completed' || workOrder.status === 'Cancelled') {
    throw new Error(`Work order ${workOrder.workOrderCode} is already "${workOrder.status}".`);
  }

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
    ...(params.invoiceNumber ? { invoiceNumber: params.invoiceNumber.trim().slice(0, 64) } : {}),
    statusHistory: [...workOrder.statusHistory, woHistoryItem],
    updatedAt: nowIso,
  };

  const reqHistoryItem: MaintenanceStatusHistoryItem = {
    status: 'Completed',
    changedByUid: actor.uid,
    changedByName: actor.name,
    changedAt: nowIso,
    note: `Work order ${workOrder.workOrderCode} finished. Request marked completed (linked asset still awaits clinical safety verification).`,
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
 * or 'Under Maintenance' (or failed calibration) from being booked or presented for clinical use.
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
 * Filters clinic assets to only those genuinely safe and available for clinical presentation.
 */
export function filterClinicallyAvailableAssets(assets: ClinicAssetRecord[]): ClinicAssetRecord[] {
  return assets.filter((asset) => {
    if (asset.operationalStatus !== 'Active') return false;
    if (asset.requiresCalibration && asset.calibrationResult === 'Failed') return false;
    return true;
  });
}

/**
 * Explicit Doctor/Admin Supervisory Verification to restore an asset to 'Active' clinical use
 * after maintenance, repair, or servicing. Preserves existing calibration & warranty history.
 */
export function restoreAssetToClinicalUse(params: {
  actor: MaintenanceActorContext;
  asset: ClinicAssetRecord;
  verificationNotes: string;
  calibrationVerified?: boolean;
  calibrationDate?: string;
  nextCalibrationDueDate?: string;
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

  if (asset.operationalStatus === 'Retired' || asset.operationalStatus === 'Disposed') {
    throw new Error(
      `Cannot restore "${asset.name}" because it is permanently "${asset.operationalStatus}".`
    );
  }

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
    ...(asset.requiresCalibration && calibrationVerified
      ? {
          calibrationResult: 'Passed',
          lastCalibrationDate: params.calibrationDate || asset.lastCalibrationDate || nowIso.slice(0, 10),
          nextCalibrationDueDate: params.nextCalibrationDueDate || asset.nextCalibrationDueDate,
        }
      : {}),
    // Preserve warranty fields intact
    warrantyStartDate: asset.warrantyStartDate,
    warrantyEndDate: asset.warrantyEndDate,
    warrantyProvider: asset.warrantyProvider,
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
 * Builds a vendor-safe work order dispatch summary containing ZERO patient information.
 */
export function buildVendorSafeWorkOrderSummary(workOrder: WorkOrderRecord): {
  workOrderCode: string;
  branchId: string;
  assetName?: string;
  description: string;
  plannedStartDate?: string;
  expectedCompletionDate: string;
  underWarranty: boolean;
  warrantyCoverageNotes?: string;
  quotationNumber?: string;
  status: WorkOrderStatus;
} {
  return {
    workOrderCode: workOrder.workOrderCode,
    branchId: workOrder.branchId,
    assetName: workOrder.assetName,
    description: workOrder.description,
    plannedStartDate: workOrder.plannedStartDate,
    expectedCompletionDate: workOrder.expectedCompletionDate,
    underWarranty: Boolean(workOrder.underWarranty),
    warrantyCoverageNotes: workOrder.warrantyCoverageNotes,
    quotationNumber: workOrder.quotationNumber,
    status: workOrder.status,
  };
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
    branchIds: params.branchIds && params.branchIds.length > 0 ? params.branchIds : [verifiedBranchId],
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

  // Vendor activity summaries (branch-scoped)
  const scopedVendors = branchId && branchId !== 'all'
    ? vendors.filter(
        (v) =>
          v.branchId === branchId ||
          v.branchId === 'all' ||
          (v.branchIds && (v.branchIds.includes(branchId) || v.branchIds.includes('all')))
      )
    : vendors;

  const vendorMap = new Map<string, { vendorId: string; vendorName: string; active: number; completed: number; costPaise: number }>();
  for (const v of scopedVendors) {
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
