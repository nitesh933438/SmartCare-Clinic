import {
  ClinicAssetRecord,
  ClinicBranch,
  Expense,
  Medicine,
  MedicineBatch,
  POStatus,
  ProcurementApprovalHistoryEntry,
  ProcurementApprovalPolicyConfig,
  ProcurementBudgetConfig,
  ProcurementCategory,
  ProcurementDashboardMetrics,
  ProcurementPriority,
  ProcurementQuotationRecord,
  ProcurementQuotationVersion,
  ProcurementRequestItem,
  ProcurementRequestRecord,
  ProcurementRequestStatus,
  PurchaseInvoice,
  PurchaseOrder,
  PurchaseReceipt,
  PurchaseReturn,
  ReceiptItem,
  ReorderSuggestionItem,
  StaffRole,
  Supplier,
  SupplierPayment,
  SupplierPerformanceSummary,
  VendorObservationOutcome,
  VendorObservationType,
  VendorPerformanceObservationRecord,
  BudgetUtilizationSummary,
} from '../types/clinic';
import {
  DEFAULT_BRANCH_ID,
  canStaffAccessBranch,
  resolveRecordBranchId,
} from './branchIsolation';
import { fromPaise, toPaise } from './financeMath';
import { daysBetweenIso } from './analyticsEngine';
import { sanitizeDocumentFilename } from './patientDocuments';

export interface ProcurementActorContext {
  uid: string;
  name: string;
  role: StaffRole;
  branchId?: string;
  branchIds?: string[];
}

export const PROCUREMENT_CATEGORIES: readonly ProcurementCategory[] = [
  'Medicines',
  'Medical Supplies',
  'Medical Equipment',
  'General Clinic Consumables',
] as const;

export const PROCUREMENT_PRIORITIES: readonly ProcurementPriority[] = [
  'Low',
  'Normal',
  'High',
  'Urgent',
] as const;

export const PROCUREMENT_REQUEST_STATUSES: readonly ProcurementRequestStatus[] = [
  'Draft',
  'Submitted',
  'Under Review',
  'Approved',
  'Rejected',
  'Ordered',
  'Partially Received',
  'Completed',
  'Cancelled',
] as const;

export const VENDOR_OBSERVATION_TYPES: readonly VendorObservationType[] = [
  'Delivery Timing',
  'Quantity Accuracy',
  'Quality / Packaging',
  'Documentation',
  'Pricing Adherence',
] as const;

const PATIENT_PII_PATTERNS: RegExp[] = [
  /\bpatient\s*id\b/i,
  /\bpatient\s*name\b/i,
  /\bpatient\s*phone\b/i,
  /\bmrn\b\s*[:#]/i,
  /\buhid\b\s*[:#]/i,
  /\bSC-20\d{2}-\d+\b/i,
  /\bdiagnosis\b\s*[:=]/i,
  /\baadhaar\b/i,
];

export function assertZeroPatientPiiInProcurementText(
  text: string | undefined,
  fieldLabel: string
): void {
  if (!text) return;
  for (const rx of PATIENT_PII_PATTERNS) {
    if (rx.test(text)) {
      throw new Error(
        `Privacy guard: ${fieldLabel} must not contain patient identifiers or clinical diagnosis details.`
      );
    }
  }
}

export function assertNonNegativeIntegerPaise(value: number, fieldLabel: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(
      `Financial integrity guard: ${fieldLabel} must be a non-negative integer paise amount.`
    );
  }
  return value;
}

export function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const parsed = Date.parse(`${dateStr}T00:00:00Z`);
  return Number.isFinite(parsed);
}

export function canActorAccessProcurementBranch(
  actor: ProcurementActorContext,
  branchId: string
): boolean {
  return canStaffAccessBranch(
    {
      role: actor.role,
      branchId: actor.branchId,
      branchIds: actor.branchIds,
    },
    branchId
  );
}

export function isProcurementRequestCategoryAllowedForRole(
  role: StaffRole,
  category: ProcurementCategory
): boolean {
  if (role === 'Admin') return true;
  if (role === 'Pharmacist') {
    return (
      category === 'Medicines' ||
      category === 'Medical Supplies' ||
      category === 'General Clinic Consumables'
    );
  }
  if (role === 'Doctor') {
    return category === 'Medical Supplies' || category === 'Medical Equipment';
  }
  if (role === 'Receptionist') {
    return category === 'General Clinic Consumables';
  }
  if (role === 'Accountant') {
    return (
      category === 'General Clinic Consumables' ||
      category === 'Medical Equipment' ||
      category === 'Medical Supplies'
    );
  }
  return false;
}

export function canActorManageProcurementBudgetsOrPolicies(role: StaffRole): boolean {
  return role === 'Admin' || role === 'Accountant';
}

export function canActorConvertApprovedRequestToPo(role: StaffRole): boolean {
  return role === 'Admin' || role === 'Pharmacist' || role === 'Accountant';
}

function nextSequenceCode(prefix: string, existingCodes: string[], year: string): string {
  const rx = new RegExp(`^${prefix}-${year}-(\\d+)$`);
  let maxSeq = 0;
  for (const code of existingCodes) {
    const m = rx.exec(code.trim());
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `${prefix}-${year}-${String(maxSeq + 1).padStart(4, '0')}`;
}

export function generateNextProcurementRequestCode(
  existing: ProcurementRequestRecord[],
  dateIso: string
): string {
  const year = (dateIso || '2026-12-09').slice(0, 4);
  return nextSequenceCode(
    'PRQ',
    existing.map((r) => r.requestCode),
    year
  );
}

export function generateNextQuotationCode(
  existing: ProcurementQuotationRecord[],
  dateIso: string
): string {
  const year = (dateIso || '2026-12-09').slice(0, 4);
  return nextSequenceCode(
    'PQT',
    existing.map((q) => q.quotationCode),
    year
  );
}

export function generateNextBudgetCode(
  existing: ProcurementBudgetConfig[],
  dateIso: string
): string {
  const year = (dateIso || '2026-12-09').slice(0, 4);
  return nextSequenceCode(
    'PBUD',
    existing.map((b) => b.budgetCode),
    year
  );
}

export function generateNextVendorObservationCode(
  existing: VendorPerformanceObservationRecord[],
  dateIso: string
): string {
  const year = (dateIso || '2026-12-09').slice(0, 4);
  return nextSequenceCode(
    'VPO',
    existing.map((o) => o.observationCode),
    year
  );
}

export function buildSafeProcurementQuotationStorageKey(params: {
  clinicId?: string;
  branchId: string;
  quotationId: string;
  filename: string;
}): string {
  const safeClinic = (params.clinicId || 'smartcare-clinic-eabc0').replace(/[^a-zA-Z0-9_-]/g, '');
  const safeBranch = params.branchId.replace(/[^a-zA-Z0-9_-]/g, '') || DEFAULT_BRANCH_ID;
  const safeId = params.quotationId.replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanLeaf = sanitizeDocumentFilename(params.filename);
  if (!safeId) {
    throw new Error('Cannot build quotation storage key without valid quotation ID.');
  }
  const key = `clinics/${safeClinic}/procurement/${safeBranch}/${safeId}_${cleanLeaf}`;
  if (key.includes('..') || key.startsWith('/')) {
    throw new Error('Unsafe storage object key rejected.');
  }
  return key;
}

export function createProcurementRequestDomain(params: {
  actor: ProcurementActorContext;
  existingRequests: ProcurementRequestRecord[];
  branchId: string;
  department: string;
  category: ProcurementCategory;
  title: string;
  justification: string;
  requiredByDate: string;
  priority: ProcurementPriority;
  items: Array<{
    medicineId?: string;
    assetId?: string;
    itemName: string;
    unit: string;
    requestedQuantity: number;
    unitEstimatePaise: number;
    specifications?: string;
    notes?: string;
  }>;
  linkedAsset?: ClinicAssetRecord;
  linkedMaintenanceRequestId?: string;
  linkedWorkOrderId?: string;
  saveAsDraft?: boolean;
  todayIso: string;
  idempotencyKey?: string;
}): ProcurementRequestRecord {
  const { actor, existingRequests, branchId, department, category } = params;
  if (!canActorAccessProcurementBranch(actor, branchId)) {
    throw new Error(`Access denied: branch ${branchId} is outside your authorized scope.`);
  }
  if (!isProcurementRequestCategoryAllowedForRole(actor.role, category)) {
    throw new Error(
      `Role restriction: ${actor.role} is not permitted to create procurement requests in category '${category}'.`
    );
  }

  if (params.idempotencyKey) {
    const duplicate = existingRequests.find(
      (r) => r.idempotencyKey && r.idempotencyKey === params.idempotencyKey
    );
    if (duplicate) return duplicate;
  }

  const title = params.title.trim();
  const justification = params.justification.trim();
  const cleanDept = department.trim();
  if (title.length < 3) throw new Error('Request title must be at least 3 characters.');
  if (justification.length < 5) {
    throw new Error('Business justification must be at least 5 characters.');
  }
  if (!cleanDept) throw new Error('Requesting department is required.');
  if (!isValidIsoDate(params.requiredByDate)) {
    throw new Error('Required-by date must be a valid YYYY-MM-DD date.');
  }
  assertZeroPatientPiiInProcurementText(title, 'request title');
  assertZeroPatientPiiInProcurementText(justification, 'justification');

  if (!params.items || params.items.length === 0) {
    throw new Error('At least one procurement line item is required.');
  }

  const normalizedItems: ProcurementRequestItem[] = params.items.map((raw, idx) => {
    const itemName = raw.itemName.trim();
    const unit = raw.unit.trim();
    if (itemName.length < 2) throw new Error(`Item #${idx + 1} name is required.`);
    if (!unit) throw new Error(`Item #${idx + 1} unit is required.`);
    if (!Number.isFinite(raw.requestedQuantity) || raw.requestedQuantity <= 0) {
      throw new Error(`Item "${itemName}" quantity must be greater than zero.`);
    }
    const qty = Math.round(raw.requestedQuantity);
    const unitPaise = assertNonNegativeIntegerPaise(
      raw.unitEstimatePaise,
      `unitEstimatePaise for "${itemName}"`
    );
    assertZeroPatientPiiInProcurementText(itemName, `item #${idx + 1} name`);
    assertZeroPatientPiiInProcurementText(raw.specifications, `item #${idx + 1} specifications`);
    assertZeroPatientPiiInProcurementText(raw.notes, `item #${idx + 1} notes`);

    return {
      id: `pitem_${Date.now()}_${idx + 1}`,
      ...(raw.medicineId ? { medicineId: raw.medicineId } : {}),
      ...(raw.assetId ? { assetId: raw.assetId } : {}),
      itemName,
      category,
      unit,
      requestedQuantity: qty,
      orderedQuantity: 0,
      receivedQuantity: 0,
      unitEstimatePaise: unitPaise,
      lineEstimatePaise: qty * unitPaise,
      ...(raw.specifications?.trim() ? { specifications: raw.specifications.trim() } : {}),
      ...(raw.notes?.trim() ? { notes: raw.notes.trim() } : {}),
    };
  });

  const estimatedTotalPaise = normalizedItems.reduce((sum, it) => sum + it.lineEstimatePaise, 0);
  const requestCode = generateNextProcurementRequestCode(existingRequests, params.todayIso);
  const id = `prq_${branchId.replace(/[^a-zA-Z0-9_-]/g, '_')}_${requestCode.replace(/-/g, '_')}`;
  const nowIso = new Date().toISOString();
  const initialStatus: ProcurementRequestStatus = params.saveAsDraft ? 'Draft' : 'Submitted';

  const historyEntries: ProcurementApprovalHistoryEntry[] = [
    {
      id: `pah_${Date.now()}_1`,
      timestamp: nowIso,
      action: 'Created',
      newStatus: 'Draft',
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      remarks: `Created ${requestCode} in ${cleanDept} (${branchId}).`,
    },
  ];
  if (initialStatus === 'Submitted') {
    historyEntries.push({
      id: `pah_${Date.now()}_2`,
      timestamp: nowIso,
      action: 'Submitted',
      previousStatus: 'Draft',
      newStatus: 'Submitted',
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      remarks: `Submitted ${requestCode} for procurement review.`,
    });
  }

  return {
    id,
    requestCode,
    branchId,
    department: cleanDept,
    category,
    title,
    justification,
    requiredByDate: params.requiredByDate,
    priority: params.priority,
    status: initialStatus,
    requesterUid: actor.uid,
    requesterName: actor.name,
    requesterRole: actor.role,
    items: normalizedItems,
    estimatedTotalPaise,
    ...(params.linkedAsset ? { linkedAssetId: params.linkedAsset.id, linkedAssetCode: params.linkedAsset.assetCode } : {}),
    ...(params.linkedMaintenanceRequestId ? { linkedMaintenanceRequestId: params.linkedMaintenanceRequestId } : {}),
    ...(params.linkedWorkOrderId ? { linkedWorkOrderId: params.linkedWorkOrderId } : {}),
    approvalHistory: historyEntries,
    auditHistory: [
      {
        id: `paud_${Date.now()}_1`,
        timestamp: nowIso,
        action: initialStatus === 'Submitted' ? 'Request Created & Submitted' : 'Draft Created',
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        summary: `${actor.name} (${actor.role}) created ${requestCode} estimating ${fromPaise(estimatedTotalPaise).toFixed(2)} INR.`,
      },
    ],
    noAutoOrderNotice: true,
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function submitProcurementRequestDomain(params: {
  actor: ProcurementActorContext;
  request: ProcurementRequestRecord;
  remarks?: string;
}): ProcurementRequestRecord {
  const { actor, request } = params;
  if (!canActorAccessProcurementBranch(actor, request.branchId)) {
    throw new Error('Access denied: branch mismatch.');
  }
  if (actor.role !== 'Admin' && actor.uid !== request.requesterUid) {
    throw new Error('Only the original requester or Clinic Admin can submit this draft.');
  }
  if (request.status !== 'Draft') {
    throw new Error(`Only Draft requests can be submitted (current status: ${request.status}).`);
  }
  assertZeroPatientPiiInProcurementText(params.remarks, 'submission remarks');

  const nowIso = new Date().toISOString();
  return {
    ...request,
    status: 'Submitted',
    updatedAt: nowIso,
    approvalHistory: [
      ...request.approvalHistory,
      {
        id: `pah_${Date.now()}`,
        timestamp: nowIso,
        action: 'Submitted',
        previousStatus: 'Draft',
        newStatus: 'Submitted',
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        remarks: params.remarks?.trim() || 'Submitted for procurement approval.',
      },
    ],
    auditHistory: [
      ...request.auditHistory,
      {
        id: `paud_${Date.now()}`,
        timestamp: nowIso,
        action: 'Submitted',
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        summary: `${actor.name} submitted ${request.requestCode} for review.`,
      },
    ],
  };
}

export function amendProcurementRequestDomain(params: {
  actor: ProcurementActorContext;
  request: ProcurementRequestRecord;
  title?: string;
  justification?: string;
  requiredByDate?: string;
  priority?: ProcurementPriority;
  items?: Array<{
    medicineId?: string;
    assetId?: string;
    itemName: string;
    unit: string;
    requestedQuantity: number;
    unitEstimatePaise: number;
    specifications?: string;
    notes?: string;
  }>;
  changeNote: string;
}): ProcurementRequestRecord {
  const { actor, request } = params;
  if (!canActorAccessProcurementBranch(actor, request.branchId)) {
    throw new Error('Access denied: branch mismatch.');
  }
  if (actor.role !== 'Admin' && actor.uid !== request.requesterUid) {
    throw new Error('Only the original requester or Clinic Admin can amend this request.');
  }
  if (request.status !== 'Draft' && request.status !== 'Submitted') {
    throw new Error(
      `Cannot amend ${request.requestCode} after it has entered ${request.status}.`
    );
  }

  const changeNote = params.changeNote.trim();
  if (changeNote.length < 3) {
    throw new Error('Amendment change note is required.');
  }
  assertZeroPatientPiiInProcurementText(changeNote, 'amendment note');
  assertZeroPatientPiiInProcurementText(params.title, 'amended title');
  assertZeroPatientPiiInProcurementText(params.justification, 'amended justification');

  const nextTitle = params.title !== undefined ? params.title.trim() : request.title;
  const nextJust = params.justification !== undefined ? params.justification.trim() : request.justification;
  const nextDate = params.requiredByDate !== undefined ? params.requiredByDate : request.requiredByDate;
  if (nextTitle.length < 3) throw new Error('Title must be at least 3 characters.');
  if (nextJust.length < 5) throw new Error('Justification must be at least 5 characters.');
  if (!isValidIsoDate(nextDate)) throw new Error('Required-by date must be YYYY-MM-DD.');

  let nextItems = request.items;
  if (params.items && params.items.length > 0) {
    nextItems = params.items.map((raw, idx) => {
      const itemName = raw.itemName.trim();
      const unit = raw.unit.trim();
      if (itemName.length < 2 || !unit) {
        throw new Error(`Item #${idx + 1} requires valid name and unit.`);
      }
      if (!Number.isFinite(raw.requestedQuantity) || raw.requestedQuantity <= 0) {
        throw new Error(`Item "${itemName}" quantity must exceed 0.`);
      }
      const qty = Math.round(raw.requestedQuantity);
      const unitPaise = assertNonNegativeIntegerPaise(
        raw.unitEstimatePaise,
        `unitEstimatePaise for "${itemName}"`
      );
      return {
        id: `pitem_${Date.now()}_${idx + 1}`,
        ...(raw.medicineId ? { medicineId: raw.medicineId } : {}),
        ...(raw.assetId ? { assetId: raw.assetId } : {}),
        itemName,
        category: request.category,
        unit,
        requestedQuantity: qty,
        orderedQuantity: 0,
        receivedQuantity: 0,
        unitEstimatePaise: unitPaise,
        lineEstimatePaise: qty * unitPaise,
        ...(raw.specifications?.trim() ? { specifications: raw.specifications.trim() } : {}),
        ...(raw.notes?.trim() ? { notes: raw.notes.trim() } : {}),
      };
    });
  }

  const estimatedTotalPaise = nextItems.reduce((sum, it) => sum + it.lineEstimatePaise, 0);
  const nowIso = new Date().toISOString();

  return {
    ...request,
    title: nextTitle,
    justification: nextJust,
    requiredByDate: nextDate,
    priority: params.priority ?? request.priority,
    items: nextItems,
    estimatedTotalPaise,
    updatedAt: nowIso,
    approvalHistory: [
      ...request.approvalHistory,
      {
        id: `pah_${Date.now()}`,
        timestamp: nowIso,
        action: 'Updated',
        previousStatus: request.status,
        newStatus: request.status,
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        remarks: changeNote,
      },
    ],
    auditHistory: [
      ...request.auditHistory,
      {
        id: `paud_${Date.now()}`,
        timestamp: nowIso,
        action: 'Amended Request',
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        summary: `${actor.name} updated ${request.requestCode}: ${changeNote}`,
      },
    ],
  };
}

export function resolveApprovalPolicyForBranch(
  policies: ProcurementApprovalPolicyConfig[],
  branchId: string
): ProcurementApprovalPolicyConfig {
  const branchMatch = policies.find((p) => p.active && p.branchId === branchId);
  if (branchMatch) return branchMatch;
  const globalMatch = policies.find((p) => p.active && p.branchId === 'ALL');
  if (globalMatch) return globalMatch;
  return {
    id: 'pol_proc_fallback_default',
    branchId: 'ALL',
    requireSeparationOfDuties: true,
    standardApprovalLimitPaise: 5000000, // ₹50,000
    allowAccountantApproval: true,
    requireQuotationAbovePaise: 2500000, // ₹25,000
    active: true,
    updatedByUid: 'system',
    updatedByName: 'Clinic Policy Default',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

export function reviewOrApproveProcurementRequestDomain(params: {
  actor: ProcurementActorContext;
  request: ProcurementRequestRecord;
  policy: ProcurementApprovalPolicyConfig;
  decision: 'Moved to Review' | 'Approved' | 'Rejected' | 'Amendment Requested' | 'Cancelled';
  reasonOrRemarks: string;
}): ProcurementRequestRecord {
  const { actor, request, policy, decision } = params;
  if (!canActorAccessProcurementBranch(actor, request.branchId)) {
    throw new Error('Access denied: branch outside authorized scope.');
  }
  const reason = params.reasonOrRemarks.trim();
  assertZeroPatientPiiInProcurementText(reason, 'decision remarks');

  if (decision === 'Cancelled') {
    const canCancel =
      actor.role === 'Admin' ||
      (actor.uid === request.requesterUid &&
        (request.status === 'Draft' || request.status === 'Submitted'));
    if (!canCancel) {
      throw new Error(
        `Access denied: only Admin or original requester (before approval) can cancel ${request.requestCode}.`
      );
    }
    if (request.status === 'Completed' || request.status === 'Cancelled' || request.status === 'Ordered' || request.status === 'Partially Received') {
      throw new Error(`Cannot cancel procurement request in '${request.status}' state.`);
    }
    if (reason.length < 3) {
      throw new Error('A cancellation reason is required.');
    }
    const nowIso = new Date().toISOString();
    return {
      ...request,
      status: 'Cancelled',
      cancellationReason: reason,
      updatedAt: nowIso,
      approvalHistory: [
        ...request.approvalHistory,
        {
          id: `pah_${Date.now()}`,
          timestamp: nowIso,
          action: 'Cancelled',
          previousStatus: request.status,
          newStatus: 'Cancelled',
          actorUid: actor.uid,
          actorName: actor.name,
          actorRole: actor.role,
          reason,
        },
      ],
      auditHistory: [
        ...request.auditHistory,
        {
          id: `paud_${Date.now()}`,
          timestamp: nowIso,
          action: 'Cancelled',
          actorUid: actor.uid,
          actorName: actor.name,
          actorRole: actor.role,
          summary: `${actor.name} cancelled ${request.requestCode}: ${reason}`,
        },
      ],
    };
  }

  // Governance approval/review decisions strictly restricted to authorized roles
  const isAccountantEligible =
    actor.role === 'Accountant' &&
    policy.allowAccountantApproval &&
    request.estimatedTotalPaise <= policy.standardApprovalLimitPaise;
  const isAuthorizedApprover =
    actor.role === 'Admin' ||
    (decision === 'Moved to Review' || decision === 'Amendment Requested'
      ? actor.role === 'Accountant'
      : isAccountantEligible);

  if (!isAuthorizedApprover) {
    if (actor.role === 'Accountant' && request.estimatedTotalPaise > policy.standardApprovalLimitPaise) {
      throw new Error(
        `Approval authority limit exceeded: requests above ₹${fromPaise(policy.standardApprovalLimitPaise).toLocaleString('en-IN')} require Admin approval.`
      );
    }
    throw new Error(
      `Access denied: role (${actor.role}) is not authorized to ${decision.toLowerCase()} procurement requests.`
    );
  }

  // Strict Separation of Duties check
  if (policy.requireSeparationOfDuties && actor.uid === request.requesterUid) {
    throw new Error(
      `Separation of duties violation: ${actor.name} cannot review, approve, or reject their own procurement request (${request.requestCode}).`
    );
  }

  if (request.status !== 'Submitted' && request.status !== 'Under Review') {
    throw new Error(
      `Request ${request.requestCode} must be Submitted or Under Review before '${decision}' (current status: ${request.status}).`
    );
  }

  if ((decision === 'Rejected' || decision === 'Amendment Requested') && reason.length < 4) {
    throw new Error(`Please provide a clear reason for '${decision}'.`);
  }

  const nowIso = new Date().toISOString();
  let nextStatus: ProcurementRequestStatus = request.status;
  if (decision === 'Moved to Review') nextStatus = 'Under Review';
  if (decision === 'Approved') nextStatus = 'Approved';
  if (decision === 'Rejected') nextStatus = 'Rejected';
  if (decision === 'Amendment Requested') nextStatus = 'Draft';

  return {
    ...request,
    status: nextStatus,
    ...(decision === 'Rejected' ? { rejectionReason: reason } : {}),
    ...(decision === 'Amendment Requested' ? { amendmentRequestedNotes: reason } : {}),
    ...(decision === 'Approved'
      ? {
          approvedByUid: actor.uid,
          approvedByName: actor.name,
          approvedByRole: actor.role,
          approvedAt: nowIso,
        }
      : {}),
    updatedAt: nowIso,
    approvalHistory: [
      ...request.approvalHistory,
      {
        id: `pah_${Date.now()}`,
        timestamp: nowIso,
        action: decision,
        previousStatus: request.status,
        newStatus: nextStatus,
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        ...(decision === 'Rejected' || decision === 'Amendment Requested'
          ? { reason }
          : { remarks: reason || `${decision} by ${actor.name}` }),
      },
    ],
    auditHistory: [
      ...request.auditHistory,
      {
        id: `paud_${Date.now()}`,
        timestamp: nowIso,
        action: `Request ${decision}`,
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        summary: `${actor.name} (${actor.role}) marked ${request.requestCode} as ${nextStatus}${reason ? `: ${reason}` : '.'}`,
      },
    ],
  };
}

/**
 * Pure Reorder & Stock Planning Calculator.
 * - Aggregates usable stock from MedicineBatch excluding expired, recalled, and quarantined stock.
 * - Surfaces earliest FEFO usable expiry batch and expiring-soon usable units.
 * - Subtracts pending open Purchase Orders AND pending open Procurement Requests to avoid duplicate suggestions.
 * - Strictly informational only (never places orders automatically).
 */
export function computeReorderAndStockSuggestions(params: {
  medicines: Medicine[];
  batches: MedicineBatch[];
  purchases: PurchaseOrder[];
  procurementRequests: ProcurementRequestRecord[];
  branchId: string;
  todayIso: string;
  expiringSoonDays?: number;
}): ReorderSuggestionItem[] {
  const {
    medicines,
    batches,
    purchases,
    procurementRequests,
    branchId,
    todayIso,
    expiringSoonDays = 90,
  } = params;

  const targetBranch = resolveRecordBranchId(branchId);

  return medicines.map((med) => {
    const medBatchesInClinic = batches.filter((b) => b.medicineId === med.id);
    const medBatchesInBranch = medBatchesInClinic.filter(
      (b) => resolveRecordBranchId(b.branchId) === targetBranch
    );

    let currentUsableStock = 0;
    let excludedExpiredStock = 0;
    let excludedRecalledStock = 0;
    let excludedQuarantinedStock = 0;
    let expiringSoonUsableStock = 0;
    let soonestUsableExpiryDate: string | undefined;
    let soonestUsableBatchNumber: string | undefined;

    if (medBatchesInBranch.length > 0) {
      const sortedUsable: MedicineBatch[] = [];
      for (const b of medBatchesInBranch) {
        const qty = Math.max(0, Math.round(b.stock || 0));
        if (b.recalled) {
          excludedRecalledStock += qty;
          continue;
        }
        if (b.quarantined) {
          excludedQuarantinedStock += qty;
          continue;
        }
        const daysToExpiry = daysBetweenIso(todayIso, b.expiryDate);
        if (daysToExpiry < 0) {
          excludedExpiredStock += qty;
          continue;
        }
        currentUsableStock += qty;
        if (daysToExpiry <= expiringSoonDays && qty > 0) {
          expiringSoonUsableStock += qty;
        }
        if (qty > 0) {
          sortedUsable.push(b);
        }
      }
      sortedUsable.sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
      if (sortedUsable.length > 0) {
        soonestUsableExpiryDate = sortedUsable[0].expiryDate;
        soonestUsableBatchNumber = sortedUsable[0].batchNumber;
      }
    } else if (medBatchesInClinic.length === 0) {
      // Legacy fallback only when no batch rows exist anywhere for this medicine
      const days = med.expiryDate ? daysBetweenIso(todayIso, med.expiryDate) : 0;
      const fallbackQty = Math.max(0, Math.round(med.stock || 0));
      if (med.expiryDate && days < 0) {
        excludedExpiredStock = fallbackQty;
        currentUsableStock = 0;
      } else {
        currentUsableStock = fallbackQty;
        if (med.expiryDate && days <= expiringSoonDays) {
          expiringSoonUsableStock = fallbackQty;
        }
        soonestUsableExpiryDate = med.expiryDate || undefined;
        soonestUsableBatchNumber = med.batchNumber || undefined;
      }
    }

    // Pending open PO quantity
    const openPoStatuses: POStatus[] = ['Draft', 'Pending Approval', 'Approved', 'Partially Received'];
    let pendingOpenPoQty = 0;
    for (const po of purchases) {
      if (!openPoStatuses.includes(po.status)) continue;
      if (po.branchId && resolveRecordBranchId(po.branchId) !== targetBranch) continue;
      for (const item of po.items) {
        if (item.medicineId === med.id) {
          pendingOpenPoQty += Math.max(0, (item.quantity || 0) - (item.receivedQuantity || 0));
        }
      }
    }

    // Pending open Procurement Request quantity (exclude those already converted to PO to avoid double subtraction)
    const openReqStatuses: ProcurementRequestStatus[] = ['Submitted', 'Under Review', 'Approved'];
    let pendingProcurementRequestQty = 0;
    for (const req of procurementRequests) {
      if (resolveRecordBranchId(req.branchId) !== targetBranch) continue;
      if (!openReqStatuses.includes(req.status)) continue;
      if (req.linkedPurchaseOrderId) continue;
      for (const item of req.items) {
        if (item.medicineId === med.id) {
          pendingProcurementRequestQty += Math.max(
            0,
            (item.requestedQuantity || 0) - (item.receivedQuantity || 0)
          );
        }
      }
    }

    const reorderLevel = Math.max(0, Math.round(med.reorderLevel || 0));
    const effectiveProjectedStock =
      currentUsableStock + pendingOpenPoQty + pendingProcurementRequestQty;
    const suggestedReorderQty =
      effectiveProjectedStock <= reorderLevel
        ? Math.max(0, Math.max(reorderLevel * 2, reorderLevel + 10) - effectiveProjectedStock)
        : 0;

    const lastPurchasePricePaise = toPaise(med.purchasePrice || 0);
    return {
      medicineId: med.id,
      medicineName: med.name,
      genericName: med.genericName,
      category: med.category,
      branchId: targetBranch,
      unit: med.unit,
      currentUsableStock,
      excludedExpiredStock,
      excludedRecalledStock,
      excludedQuarantinedStock,
      expiringSoonUsableStock,
      soonestUsableExpiryDate,
      soonestUsableBatchNumber,
      reorderLevel,
      pendingOpenPoQty,
      pendingProcurementRequestQty,
      effectiveProjectedStock,
      suggestedReorderQty,
      lastPurchasePricePaise,
      estimatedReorderCostPaise: suggestedReorderQty * lastPurchasePricePaise,
      isInformationalOnly: true,
    };
  });
}

export function createOrReviseQuotationDomain(params: {
  actor: ProcurementActorContext;
  existingQuotations: ProcurementQuotationRecord[];
  request: ProcurementRequestRecord;
  supplier: Supplier;
  editingQuotationId?: string;
  itemSummary: string;
  quantity: number;
  unit: string;
  unitPricePaise: number;
  shippingPaise: number;
  estimatedDeliveryDays: number;
  quotedDeliveryDate?: string;
  validUntil: string;
  warrantyTerms?: string;
  paymentTerms?: string;
  otherTerms?: string;
  notes?: string;
  sourceAttachment?: {
    storageObjectKey: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
    sha256Checksum: string;
  };
  changeNote?: string;
  todayIso: string;
}): ProcurementQuotationRecord {
  const { actor, existingQuotations, request, supplier } = params;
  if (!canActorAccessProcurementBranch(actor, request.branchId)) {
    throw new Error('Access denied: request branch is outside your authorized scope.');
  }
  if (!supplier || !supplier.id) {
    throw new Error('A registered supplier from Suppliers module is required.');
  }
  if (supplier.status !== 'Active') {
    throw new Error(`Supplier "${supplier.name}" is inactive and cannot submit new quotations.`);
  }
  if (request.status === 'Cancelled' || request.status === 'Rejected' || request.status === 'Completed') {
    throw new Error(`Cannot record quotations for ${request.status} request ${request.requestCode}.`);
  }

  const qty = Math.round(params.quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new Error('Quotation quantity must be greater than zero.');
  }
  const unitPricePaise = assertNonNegativeIntegerPaise(params.unitPricePaise, 'unitPricePaise');
  const shippingPaise = assertNonNegativeIntegerPaise(params.shippingPaise, 'shippingPaise');
  if (!Number.isFinite(params.estimatedDeliveryDays) || params.estimatedDeliveryDays < 0) {
    throw new Error('Quoted delivery lead time (days) must be 0 or greater.');
  }
  if (!isValidIsoDate(params.validUntil)) {
    throw new Error('Quotation validity date (validUntil) must be YYYY-MM-DD.');
  }

  const itemSummary = params.itemSummary.trim();
  const unit = params.unit.trim();
  if (itemSummary.length < 2 || !unit) {
    throw new Error('Quotation item summary and unit are required.');
  }
  assertZeroPatientPiiInProcurementText(itemSummary, 'quotation item summary');
  assertZeroPatientPiiInProcurementText(params.warrantyTerms, 'warranty terms');
  assertZeroPatientPiiInProcurementText(params.paymentTerms, 'payment terms');
  assertZeroPatientPiiInProcurementText(params.otherTerms, 'other quotation terms');
  assertZeroPatientPiiInProcurementText(params.notes, 'quotation notes');

  const totalPricePaise = qty * unitPricePaise + shippingPaise;
  const nowIso = new Date().toISOString();

  if (params.editingQuotationId) {
    const existing = existingQuotations.find((q) => q.id === params.editingQuotationId);
    if (!existing) throw new Error('Quotation record not found.');
    if (existing.procurementRequestId !== request.id) {
      throw new Error('Quotation does not belong to the specified procurement request.');
    }
    const nextVersionNumber = existing.versionNumber + 1;
    const versionEntry: ProcurementQuotationVersion = {
      versionNumber: nextVersionNumber,
      unitPricePaise,
      shippingPaise,
      totalPricePaise,
      estimatedDeliveryDays: Math.round(params.estimatedDeliveryDays),
      ...(params.warrantyTerms?.trim() ? { warrantyTerms: params.warrantyTerms.trim() } : {}),
      ...(params.paymentTerms?.trim() ? { paymentTerms: params.paymentTerms.trim() } : {}),
      ...(params.otherTerms?.trim() ? { otherTerms: params.otherTerms.trim() } : {}),
      validUntil: params.validUntil,
      ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
      savedAt: nowIso,
      savedByUid: actor.uid,
      savedByName: actor.name,
      changeNote: params.changeNote?.trim() || `Revised quotation v${nextVersionNumber}`,
    };

    return {
      ...existing,
      itemSummary,
      quantity: qty,
      unit,
      unitPricePaise,
      shippingPaise,
      totalPricePaise,
      estimatedDeliveryDays: Math.round(params.estimatedDeliveryDays),
      ...(params.quotedDeliveryDate ? { quotedDeliveryDate: params.quotedDeliveryDate } : {}),
      validUntil: params.validUntil,
      ...(params.warrantyTerms?.trim() ? { warrantyTerms: params.warrantyTerms.trim() } : {}),
      ...(params.paymentTerms?.trim() ? { paymentTerms: params.paymentTerms.trim() } : {}),
      ...(params.otherTerms?.trim() ? { otherTerms: params.otherTerms.trim() } : {}),
      ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
      ...(params.sourceAttachment
        ? {
            sourceDocumentStorageKey: params.sourceAttachment.storageObjectKey,
            sourceDocumentFilename: params.sourceAttachment.filename,
            sourceDocumentMimeType: params.sourceAttachment.mimeType,
            sourceDocumentSizeBytes: params.sourceAttachment.sizeBytes,
            sourceDocumentSha256: params.sourceAttachment.sha256Checksum,
          }
        : {}),
      versionNumber: nextVersionNumber,
      versions: [...existing.versions, versionEntry],
      updatedAt: nowIso,
    };
  }

  const quotationCode = generateNextQuotationCode(existingQuotations, params.todayIso);
  const id = `pqt_${request.branchId.replace(/[^a-zA-Z0-9_-]/g, '_')}_${quotationCode.replace(/-/g, '_')}`;
  const v1: ProcurementQuotationVersion = {
    versionNumber: 1,
    unitPricePaise,
    shippingPaise,
    totalPricePaise,
    estimatedDeliveryDays: Math.round(params.estimatedDeliveryDays),
    ...(params.warrantyTerms?.trim() ? { warrantyTerms: params.warrantyTerms.trim() } : {}),
    ...(params.paymentTerms?.trim() ? { paymentTerms: params.paymentTerms.trim() } : {}),
    ...(params.otherTerms?.trim() ? { otherTerms: params.otherTerms.trim() } : {}),
    validUntil: params.validUntil,
    ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
    savedAt: nowIso,
    savedByUid: actor.uid,
    savedByName: actor.name,
    changeNote: params.changeNote?.trim() || 'Initial supplier quotation logged.',
  };

  return {
    id,
    quotationCode,
    branchId: request.branchId,
    procurementRequestId: request.id,
    procurementRequestCode: request.requestCode,
    supplierId: supplier.id,
    supplierName: supplier.name,
    itemSummary,
    quantity: qty,
    unit,
    unitPricePaise,
    shippingPaise,
    totalPricePaise,
    estimatedDeliveryDays: Math.round(params.estimatedDeliveryDays),
    ...(params.quotedDeliveryDate ? { quotedDeliveryDate: params.quotedDeliveryDate } : {}),
    validUntil: params.validUntil,
    ...(params.warrantyTerms?.trim() ? { warrantyTerms: params.warrantyTerms.trim() } : {}),
    ...(params.paymentTerms?.trim() ? { paymentTerms: params.paymentTerms.trim() } : {}),
    ...(params.otherTerms?.trim() ? { otherTerms: params.otherTerms.trim() } : {}),
    ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
    status: 'Active',
    ...(params.sourceAttachment
      ? {
          sourceDocumentStorageKey: params.sourceAttachment.storageObjectKey,
          sourceDocumentFilename: params.sourceAttachment.filename,
          sourceDocumentMimeType: params.sourceAttachment.mimeType,
          sourceDocumentSizeBytes: params.sourceAttachment.sizeBytes,
          sourceDocumentSha256: params.sourceAttachment.sha256Checksum,
        }
      : {}),
    versionNumber: 1,
    versions: [v1],
    noFabricatedTermsNotice: true,
    createdByUid: actor.uid,
    createdByName: actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function selectQuotationForRequestDomain(params: {
  actor: ProcurementActorContext;
  request: ProcurementRequestRecord;
  quotationsForRequest: ProcurementQuotationRecord[];
  selectedQuotationId: string;
}): {
  updatedRequest: ProcurementRequestRecord;
  updatedQuotations: ProcurementQuotationRecord[];
} {
  const { actor, request, quotationsForRequest, selectedQuotationId } = params;
  if (!canActorAccessProcurementBranch(actor, request.branchId)) {
    throw new Error('Access denied: branch mismatch.');
  }
  if (!['Admin', 'Accountant', 'Pharmacist'].includes(actor.role)) {
    throw new Error(`Role (${actor.role}) is not authorized to select winning vendor quotations.`);
  }
  const chosen = quotationsForRequest.find((q) => q.id === selectedQuotationId);
  if (!chosen || chosen.procurementRequestId !== request.id) {
    throw new Error('Selected quotation does not belong to this procurement request.');
  }
  if (chosen.status === 'Withdrawn' || chosen.status === 'Expired') {
    throw new Error(`Cannot select ${chosen.status} quotation ${chosen.quotationCode}.`);
  }

  const nowIso = new Date().toISOString();
  const updatedQuotations = quotationsForRequest.map((q) => {
    if (q.id === chosen.id) {
      return { ...q, status: 'Selected' as const, updatedAt: nowIso };
    }
    if (q.status === 'Selected') {
      return { ...q, status: 'Superseded' as const, updatedAt: nowIso };
    }
    return q;
  });

  const updatedRequest: ProcurementRequestRecord = {
    ...request,
    selectedQuotationId: chosen.id,
    selectedSupplierId: chosen.supplierId,
    selectedSupplierName: chosen.supplierName,
    updatedAt: nowIso,
    auditHistory: [
      ...request.auditHistory,
      {
        id: `paud_${Date.now()}`,
        timestamp: nowIso,
        action: 'Quotation Selected',
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        summary: `Selected quotation ${chosen.quotationCode} from ${chosen.supplierName} (₹${fromPaise(chosen.totalPricePaise).toLocaleString('en-IN')}).`,
      },
    ],
  };

  return { updatedRequest, updatedQuotations };
}

export interface QuotationComparisonRow {
  quotationId: string;
  quotationCode: string;
  supplierId: string;
  supplierName: string;
  unitPricePaise: number;
  shippingPaise: number;
  totalPricePaise: number;
  estimatedDeliveryDays: number;
  validUntil: string;
  warrantyTerms: string;
  paymentTerms: string;
  status: ProcurementQuotationRecord['status'];
  isLowestTotalPrice: boolean;
  isFastestQuotedDelivery: boolean;
}

export function compareSupplierQuotations(
  quotations: ProcurementQuotationRecord[],
  requestId: string
): QuotationComparisonRow[] {
  const relevant = quotations.filter(
    (q) => q.procurementRequestId === requestId && q.status !== 'Withdrawn'
  );
  if (relevant.length === 0) return [];
  const minTotal = Math.min(...relevant.map((q) => q.totalPricePaise));
  const minDays = Math.min(...relevant.map((q) => q.estimatedDeliveryDays));

  return [...relevant]
    .sort((a, b) => a.totalPricePaise - b.totalPricePaise || a.estimatedDeliveryDays - b.estimatedDeliveryDays)
    .map((q) => ({
      quotationId: q.id,
      quotationCode: q.quotationCode,
      supplierId: q.supplierId,
      supplierName: q.supplierName,
      unitPricePaise: q.unitPricePaise,
      shippingPaise: q.shippingPaise,
      totalPricePaise: q.totalPricePaise,
      estimatedDeliveryDays: q.estimatedDeliveryDays,
      validUntil: q.validUntil,
      warrantyTerms: q.warrantyTerms || 'Not specified in quote',
      paymentTerms: q.paymentTerms || 'Not specified in quote',
      status: q.status,
      isLowestTotalPrice: q.totalPricePaise === minTotal,
      isFastestQuotedDelivery: q.estimatedDeliveryDays === minDays,
    }));
}

export function convertApprovedRequestToPurchaseOrderDomain(params: {
  actor: ProcurementActorContext;
  request: ProcurementRequestRecord;
  supplier: Supplier;
  existingPurchases: PurchaseOrder[];
  selectedQuotation?: ProcurementQuotationRecord;
  expectedDeliveryDate: string;
  paymentStatus?: PurchaseOrder['paymentStatus'];
  notes?: string;
  todayIso: string;
  idempotencyKey?: string;
}): {
  purchaseOrder: PurchaseOrder;
  updatedRequest: ProcurementRequestRecord;
} {
  const { actor, request, supplier, existingPurchases, selectedQuotation } = params;
  if (!canActorAccessProcurementBranch(actor, request.branchId)) {
    throw new Error('Access denied: request branch is outside your authorized scope.');
  }
  if (!canActorConvertApprovedRequestToPo(actor.role)) {
    throw new Error(
      `Access denied: role (${actor.role}) is not authorized to convert procurement requests into purchase orders.`
    );
  }
  if (request.status !== 'Approved') {
    throw new Error(
      `Only Approved procurement requests can be converted to a Purchase Order (current status: ${request.status}).`
    );
  }
  if (request.linkedPurchaseOrderId) {
    throw new Error(
      `Duplicate PO prevention: ${request.requestCode} is already linked to ${request.linkedPurchaseOrderNumber || request.linkedPurchaseOrderId}.`
    );
  }
  if (!supplier || !supplier.id || supplier.status !== 'Active') {
    throw new Error('An active supplier must be selected to generate a Purchase Order.');
  }
  if (!isValidIsoDate(params.expectedDeliveryDate)) {
    throw new Error('Expected delivery date must be YYYY-MM-DD.');
  }
  assertZeroPatientPiiInProcurementText(params.notes, 'PO conversion notes');

  const poItems = request.items.map((it) => {
    const unitPricePaise =
      selectedQuotation && request.items.length === 1
        ? selectedQuotation.unitPricePaise
        : it.unitEstimatePaise;
    return {
      medicineId: it.medicineId || `proc-item-${it.id}`,
      medicineName: it.itemName,
      quantity: it.requestedQuantity,
      estimatedPrice: fromPaise(unitPricePaise),
      receivedQuantity: 0,
    };
  });

  const subtotalPaise = selectedQuotation
    ? selectedQuotation.totalPricePaise
    : request.items.reduce((sum, it) => sum + it.lineEstimatePaise, 0);
  const taxPaise = Math.round(subtotalPaise * 0.05);
  const totalPaise = subtotalPaise + taxPaise;

  const nextPoNum = 315 + existingPurchases.length;
  const orderNumber = `PO-${params.todayIso.slice(0, 4)}-0${nextPoNum}`;
  const poId = `po_${Date.now()}_${request.requestCode.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
  const nowIso = new Date().toISOString();

  const purchaseOrder: PurchaseOrder = {
    id: poId,
    orderNumber,
    supplierId: supplier.id,
    supplierName: supplier.name,
    date: params.todayIso,
    expectedDeliveryDate: params.expectedDeliveryDate,
    items: poItems,
    discount: 0,
    tax: fromPaise(taxPaise),
    totalAmount: fromPaise(totalPaise),
    itemsCount: poItems.length,
    paymentStatus: params.paymentStatus || 'Credit',
    status: 'Approved',
    createdBy: actor.name,
    branchId: request.branchId,
    department: request.department,
    procurementRequestId: request.id,
    procurementRequestCode: request.requestCode,
    ...(selectedQuotation ? { quotationId: selectedQuotation.id, quotationCode: selectedQuotation.quotationCode } : {}),
    ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
    subtotalPaise,
    taxPaise,
    discountPaise: 0,
    totalPaise,
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
  };

  const updatedRequest: ProcurementRequestRecord = {
    ...request,
    status: 'Ordered',
    selectedSupplierId: supplier.id,
    selectedSupplierName: supplier.name,
    ...(selectedQuotation ? { selectedQuotationId: selectedQuotation.id } : {}),
    linkedPurchaseOrderId: purchaseOrder.id,
    linkedPurchaseOrderNumber: purchaseOrder.orderNumber,
    items: request.items.map((it) => ({ ...it, orderedQuantity: it.requestedQuantity })),
    updatedAt: nowIso,
    approvalHistory: [
      ...request.approvalHistory,
      {
        id: `pah_${Date.now()}`,
        timestamp: nowIso,
        action: 'PO Converted',
        previousStatus: 'Approved',
        newStatus: 'Ordered',
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        ...(selectedQuotation ? { quotationId: selectedQuotation.id } : {}),
        poId: purchaseOrder.id,
        poNumber: purchaseOrder.orderNumber,
        remarks: `Converted to ${purchaseOrder.orderNumber} with supplier ${supplier.name}.`,
      },
    ],
    auditHistory: [
      ...request.auditHistory,
      {
        id: `paud_${Date.now()}`,
        timestamp: nowIso,
        action: 'Converted to Purchase Order',
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        summary: `${actor.name} generated ${purchaseOrder.orderNumber} for ${supplier.name} from approved request ${request.requestCode}.`,
      },
    ],
  };

  return { purchaseOrder, updatedRequest };
}

export function applyReceiptQuantitiesToPurchaseOrder(
  po: PurchaseOrder,
  receiptItems: ReceiptItem[]
): {
  updatedPo: PurchaseOrder;
  nextStatus: POStatus;
  totalOrderedQty: number;
  totalReceivedQty: number;
  remainingQty: number;
} {
  const updatedItems = po.items.map((it) => {
    const matched = receiptItems.filter((ri) => ri.medicineId === it.medicineId);
    const newlyReceived = matched.reduce((acc, m) => acc + Math.max(0, m.receivedQty || 0), 0);
    const nextReceived = Math.min(it.quantity, (it.receivedQuantity || 0) + newlyReceived);
    return {
      ...it,
      receivedQuantity: nextReceived,
    };
  });

  const totalOrderedQty = updatedItems.reduce((acc, it) => acc + Math.max(0, it.quantity || 0), 0);
  const totalReceivedQty = updatedItems.reduce((acc, it) => acc + Math.max(0, it.receivedQuantity || 0), 0);
  const remainingQty = Math.max(0, totalOrderedQty - totalReceivedQty);

  const nextStatus: POStatus =
    totalOrderedQty > 0 && remainingQty === 0
      ? 'Received'
      : totalReceivedQty > 0
      ? 'Partially Received'
      : po.status;

  return {
    updatedPo: {
      ...po,
      status: nextStatus,
      items: updatedItems,
    },
    nextStatus,
    totalOrderedQty,
    totalReceivedQty,
    remainingQty,
  };
}

export function syncProcurementRequestFromPurchaseReceiptDomain(params: {
  request: ProcurementRequestRecord;
  updatedPo: PurchaseOrder;
  receiptNumber: string;
  actor: ProcurementActorContext;
}): ProcurementRequestRecord {
  const { request, updatedPo, receiptNumber, actor } = params;
  const nowIso = new Date().toISOString();
  const nextStatus: ProcurementRequestStatus =
    updatedPo.status === 'Received'
      ? 'Completed'
      : updatedPo.status === 'Partially Received'
      ? 'Partially Received'
      : request.status;

  if (nextStatus === request.status && updatedPo.receiptRef === receiptNumber) {
    return request;
  }

  const nextItems = request.items.map((reqItem) => {
    const poItem = updatedPo.items.find(
      (pi) =>
        (reqItem.medicineId && pi.medicineId === reqItem.medicineId) ||
        pi.medicineName === reqItem.itemName
    );
    return poItem
      ? { ...reqItem, receivedQuantity: poItem.receivedQuantity }
      : reqItem;
  });

  const action: 'Partially Received' | 'Completed' =
    nextStatus === 'Completed' ? 'Completed' : 'Partially Received';

  return {
    ...request,
    status: nextStatus,
    items: nextItems,
    updatedAt: nowIso,
    approvalHistory: [
      ...request.approvalHistory,
      {
        id: `pah_${Date.now()}`,
        timestamp: nowIso,
        action,
        previousStatus: request.status,
        newStatus: nextStatus,
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        poId: updatedPo.id,
        poNumber: updatedPo.orderNumber,
        remarks: `GRN ${receiptNumber} recorded delivery against ${updatedPo.orderNumber}.`,
      },
    ],
    auditHistory: [
      ...request.auditHistory,
      {
        id: `paud_${Date.now()}`,
        timestamp: nowIso,
        action: `Delivery Sync (${nextStatus})`,
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        summary: `GRN ${receiptNumber} updated ${request.requestCode} to '${nextStatus}'.`,
      },
    ],
  };
}

export function saveProcurementBudgetConfigDomain(params: {
  actor: ProcurementActorContext;
  existingBudgets: ProcurementBudgetConfig[];
  editingBudgetId?: string;
  branchId: string;
  department: string;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  allocatedPaise: number;
  warningThresholdPct?: number;
  active: boolean;
  notes?: string;
  todayIso: string;
}): ProcurementBudgetConfig {
  const { actor, existingBudgets } = params;
  if (!canActorManageProcurementBudgetsOrPolicies(actor.role)) {
    throw new Error('Access denied: only Admin or Accountant can configure procurement budgets.');
  }
  if (!canActorAccessProcurementBranch(actor, params.branchId)) {
    throw new Error('Access denied: branch outside authorized scope.');
  }
  const allocatedPaise = assertNonNegativeIntegerPaise(params.allocatedPaise, 'allocatedPaise');
  if (allocatedPaise === 0) throw new Error('Allocated budget must exceed 0 paise.');
  if (!isValidIsoDate(params.periodStart) || !isValidIsoDate(params.periodEnd)) {
    throw new Error('Budget period start and end dates must be YYYY-MM-DD.');
  }
  if (params.periodEnd < params.periodStart) {
    throw new Error('Budget period end date cannot precede start date.');
  }
  const cleanDept = params.department.trim();
  const cleanPeriod = params.periodLabel.trim();
  if (!cleanDept || !cleanPeriod) {
    throw new Error('Department and period label are required.');
  }
  assertZeroPatientPiiInProcurementText(params.notes, 'budget notes');

  const threshold = Math.min(100, Math.max(10, Math.round(params.warningThresholdPct ?? 80)));
  const nowIso = new Date().toISOString();

  if (params.editingBudgetId) {
    const existing = existingBudgets.find((b) => b.id === params.editingBudgetId);
    if (!existing) throw new Error('Budget configuration not found.');
    return {
      ...existing,
      branchId: params.branchId,
      department: cleanDept,
      periodLabel: cleanPeriod,
      periodStart: params.periodStart,
      periodEnd: params.periodEnd,
      allocatedPaise,
      warningThresholdPct: threshold,
      active: params.active,
      ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
      updatedAt: nowIso,
    };
  }

  const budgetCode = generateNextBudgetCode(existingBudgets, params.todayIso);
  return {
    id: `pbud_${params.branchId.replace(/[^a-zA-Z0-9_-]/g, '_')}_${budgetCode.replace(/-/g, '_')}`,
    budgetCode,
    branchId: params.branchId,
    department: cleanDept,
    periodLabel: cleanPeriod,
    periodStart: params.periodStart,
    periodEnd: params.periodEnd,
    allocatedPaise,
    warningThresholdPct: threshold,
    active: params.active,
    ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
    createdByUid: actor.uid,
    createdByName: actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function summarizeProcurementBudgetsAndCosts(params: {
  budgets: ProcurementBudgetConfig[];
  requests: ProcurementRequestRecord[];
  purchases: PurchaseOrder[];
  expenses: Expense[];
  branchScope: string;
}): BudgetUtilizationSummary[] {
  const { budgets, requests, purchases, expenses, branchScope } = params;
  const scopedBudgets = budgets.filter(
    (b) => b.active && (branchScope === 'ALL' || b.branchId === branchScope)
  );
  if (scopedBudgets.length === 0) {
    return [];
  }

  return scopedBudgets.map((bud) => {
    const matchesDept = (dept?: string) =>
      bud.department.toLowerCase() === 'all' ||
      (dept || '').toLowerCase() === bud.department.toLowerCase();

    const committedRequestPaise = requests
      .filter(
        (r) =>
          r.branchId === bud.branchId &&
          matchesDept(r.department) &&
          (r.status === 'Submitted' || r.status === 'Under Review' || r.status === 'Approved') &&
          !r.linkedPurchaseOrderId &&
          r.requiredByDate >= bud.periodStart &&
          r.requiredByDate <= bud.periodEnd
      )
      .reduce((sum, r) => sum + (r.estimatedTotalPaise || 0), 0);

    const orderedPoPaise = purchases
      .filter(
        (po) =>
          resolveRecordBranchId(po.branchId) === bud.branchId &&
          matchesDept(po.department || 'Pharmacy') &&
          po.status !== 'Cancelled' &&
          po.date >= bud.periodStart &&
          po.date <= bud.periodEnd
      )
      .reduce((sum, po) => sum + (po.totalPaise ?? toPaise(po.totalAmount || 0)), 0);

    const actualExpensePaise = expenses
      .filter(
        (ex) =>
          (ex.status === 'Approved' || !ex.status) &&
          ex.date >= bud.periodStart &&
          ex.date <= bud.periodEnd &&
          (ex.category === 'Medical Supplies' ||
            ex.category === 'Medical Consumables' ||
            ex.category === 'Equipment' ||
            ex.category === 'Equipment Maintenance' ||
            ex.category === 'Maintenance' ||
            ex.category === 'Office Supplies') &&
          (!ex.branchId || resolveRecordBranchId(ex.branchId) === bud.branchId)
      )
      .reduce((sum, ex) => sum + toPaise(ex.amount || 0), 0);

    const totalCommitted = committedRequestPaise + Math.max(orderedPoPaise, actualExpensePaise);
    const remainingPaise = bud.allocatedPaise - totalCommitted;
    const utilizationPct =
      bud.allocatedPaise > 0
        ? Math.round((totalCommitted / bud.allocatedPaise) * 1000) / 10
        : null;

    return {
      budgetConfigured: true,
      budgetId: bud.id,
      budgetCode: bud.budgetCode,
      branchId: bud.branchId,
      department: bud.department,
      periodLabel: bud.periodLabel,
      allocatedPaise: bud.allocatedPaise,
      committedRequestPaise,
      orderedPoPaise,
      actualExpensePaise,
      remainingPaise,
      utilizationPct,
      thresholdExceeded: utilizationPct !== null && utilizationPct >= bud.warningThresholdPct,
    };
  });
}

export function recordVendorPerformanceObservationDomain(params: {
  actor: ProcurementActorContext;
  existingObservations: VendorPerformanceObservationRecord[];
  branchId: string;
  supplier: Supplier;
  relatedPurchaseOrder?: PurchaseOrder;
  relatedReceipt?: PurchaseReceipt;
  relatedReturn?: PurchaseReturn;
  observationType: VendorObservationType;
  outcome: VendorObservationOutcome;
  deliveredOnTime?: boolean;
  delayDays?: number;
  acceptedQty?: number;
  rejectedOrDamagedQty?: number;
  factualNotes: string;
  todayIso: string;
}): VendorPerformanceObservationRecord {
  const { actor, existingObservations, branchId, supplier } = params;
  if (!canActorAccessProcurementBranch(actor, branchId)) {
    throw new Error('Access denied: branch mismatch.');
  }
  if (!['Admin', 'Pharmacist', 'Accountant', 'Doctor'].includes(actor.role)) {
    throw new Error(`Role (${actor.role}) cannot record vendor performance observations.`);
  }
  if (!supplier || !supplier.id) {
    throw new Error('Registered supplier is required.');
  }
  const notes = params.factualNotes.trim();
  if (notes.length < 5) {
    throw new Error('Factual vendor observation note (at least 5 chars) is required.');
  }
  assertZeroPatientPiiInProcurementText(notes, 'vendor observation notes');

  const observationCode = generateNextVendorObservationCode(existingObservations, params.todayIso);
  const nowIso = new Date().toISOString();

  return {
    id: `vpo_${branchId.replace(/[^a-zA-Z0-9_-]/g, '_')}_${observationCode.replace(/-/g, '_')}`,
    observationCode,
    branchId,
    supplierId: supplier.id,
    supplierName: supplier.name,
    ...(params.relatedPurchaseOrder
      ? {
          relatedPurchaseOrderId: params.relatedPurchaseOrder.id,
          relatedPurchaseOrderNumber: params.relatedPurchaseOrder.orderNumber,
        }
      : {}),
    ...(params.relatedReceipt
      ? {
          relatedReceiptId: params.relatedReceipt.id,
          relatedReceiptNumber: params.relatedReceipt.receiptNumber,
        }
      : {}),
    ...(params.relatedReturn ? { relatedReturnId: params.relatedReturn.id } : {}),
    observationType: params.observationType,
    outcome: params.outcome,
    ...(params.deliveredOnTime !== undefined ? { deliveredOnTime: params.deliveredOnTime } : {}),
    ...(params.delayDays !== undefined ? { delayDays: Math.max(0, Math.round(params.delayDays)) } : {}),
    ...(params.acceptedQty !== undefined ? { acceptedQty: Math.max(0, Math.round(params.acceptedQty)) } : {}),
    ...(params.rejectedOrDamagedQty !== undefined
      ? { rejectedOrDamagedQty: Math.max(0, Math.round(params.rejectedOrDamagedQty)) }
      : {}),
    factualNotes: notes,
    recordedByUid: actor.uid,
    recordedByName: actor.name,
    recordedByRole: actor.role,
    recordedAt: nowIso,
  };
}

export function computeVendorPerformanceSummaries(params: {
  suppliers: Supplier[];
  purchases: PurchaseOrder[];
  receipts: PurchaseReceipt[];
  invoices: PurchaseInvoice[];
  payments: SupplierPayment[];
  returns: PurchaseReturn[];
  quotations: ProcurementQuotationRecord[];
  observations: VendorPerformanceObservationRecord[];
}): SupplierPerformanceSummary[] {
  const {
    suppliers,
    purchases,
    receipts,
    invoices,
    payments,
    returns,
    quotations,
    observations,
  } = params;

  return suppliers.map((sup) => {
    const supPos = purchases.filter((po) => po.supplierId === sup.id);
    const supReceipts = receipts.filter((rc) => rc.supplierId === sup.id);
    const supInvoices = invoices.filter((inv) => inv.supplierId === sup.id);
    const supPayments = payments.filter((pay) => pay.supplierId === sup.id);
    const supReturns = returns.filter((ret) => ret.supplierId === sup.id);
    const supQuotes = quotations.filter((q) => q.supplierId === sup.id);
    const supObs = observations.filter((o) => o.supplierId === sup.id);

    let onTimeDeliveries = 0;
    let lateDeliveries = 0;
    for (const rc of supReceipts) {
      const po = supPos.find((p) => p.id === rc.poId);
      if (po?.expectedDeliveryDate && rc.receivedDate) {
        if (rc.receivedDate <= po.expectedDeliveryDate) {
          onTimeDeliveries += 1;
        } else {
          lateDeliveries += 1;
        }
      }
    }
    const measuredDeliveries = onTimeDeliveries + lateDeliveries;
    const onTimeRatePct =
      measuredDeliveries > 0
        ? Math.round((onTimeDeliveries / measuredDeliveries) * 1000) / 10
        : null;

    const totalOrderedQty = supPos
      .filter((po) => po.status !== 'Cancelled')
      .reduce((sum, po) => sum + po.items.reduce((s, i) => s + (i.quantity || 0), 0), 0);
    const totalReceivedQty = supReceipts.reduce(
      (sum, rc) => sum + rc.items.reduce((s, i) => s + (i.receivedQty || 0), 0),
      0
    );
    const totalReturnedQty = supReturns
      .filter((r) => r.status !== 'Rejected')
      .reduce((sum, r) => sum + (r.returnQty || 0), 0);
    const returnRatePct =
      totalReceivedQty > 0
        ? Math.round((totalReturnedQty / totalReceivedQty) * 1000) / 10
        : null;

    const totalPoSpendPaise = supPos
      .filter((po) => po.status !== 'Cancelled')
      .reduce((sum, po) => sum + (po.totalPaise ?? toPaise(po.totalAmount || 0)), 0);
    const totalInvoicedPaise = supInvoices.reduce(
      (sum, inv) => sum + toPaise(inv.grandTotal || 0),
      0
    );
    const totalPaidPaise = supPayments.reduce((sum, pay) => sum + toPaise(pay.amount || 0), 0);

    return {
      supplierId: sup.id,
      supplierName: sup.name,
      status: sup.status,
      totalPurchaseOrders: supPos.length,
      openPurchaseOrders: supPos.filter(
        (po) =>
          po.status === 'Draft' ||
          po.status === 'Pending Approval' ||
          po.status === 'Approved' ||
          po.status === 'Partially Received'
      ).length,
      completedPurchaseOrders: supPos.filter((po) => po.status === 'Received').length,
      partialDeliveryOrders: supPos.filter((po) => po.status === 'Partially Received').length,
      totalReceipts: supReceipts.length,
      onTimeDeliveries,
      lateDeliveries,
      onTimeRatePct,
      totalOrderedQty,
      totalReceivedQty,
      totalReturnedQty,
      returnRatePct,
      totalPoSpendPaise,
      totalInvoicedPaise,
      totalPaidPaise,
      outstandingBalancePaise: toPaise(sup.balanceDue || 0),
      activeQuotationsCount: supQuotes.filter(
        (q) => q.status === 'Active' || q.status === 'Selected'
      ).length,
      documentedIssuesCount: supObs.filter((o) => o.outcome === 'Issue Logged').length,
      factualObservationsCount: supObs.length,
    };
  });
}

export function buildProcurementDashboardMetrics(params: {
  requests: ProcurementRequestRecord[];
  quotations: ProcurementQuotationRecord[];
  purchases: PurchaseOrder[];
  receipts: PurchaseReceipt[];
  expenses: Expense[];
  budgets: ProcurementBudgetConfig[];
  observations: VendorPerformanceObservationRecord[];
  reorderSuggestions: ReorderSuggestionItem[];
  branches: ClinicBranch[];
  branchScope: string;
  includeFinancials: boolean;
}): ProcurementDashboardMetrics {
  const {
    requests,
    quotations,
    purchases,
    receipts,
    expenses,
    budgets,
    observations,
    reorderSuggestions,
    branches,
    branchScope,
    includeFinancials,
  } = params;

  const scopedRequests = requests.filter(
    (r) => branchScope === 'ALL' || r.branchId === branchScope
  );
  const scopedPos = purchases.filter(
    (po) => branchScope === 'ALL' || resolveRecordBranchId(po.branchId) === branchScope
  );
  const scopedQuotes = quotations.filter(
    (q) => branchScope === 'ALL' || q.branchId === branchScope
  );
  const scopedObs = observations.filter(
    (o) => branchScope === 'ALL' || o.branchId === branchScope
  );

  const budgetSummaries = includeFinancials
    ? summarizeProcurementBudgetsAndCosts({
        budgets,
        requests,
        purchases,
        expenses,
        branchScope,
      })
    : [];

  const totalRequestedEstimatedPaise = includeFinancials
    ? scopedRequests
        .filter((r) => r.status !== 'Cancelled' && r.status !== 'Rejected')
        .reduce((sum, r) => sum + (r.estimatedTotalPaise || 0), 0)
    : 0;

  const openPoCommittedPaise = includeFinancials
    ? scopedPos
        .filter(
          (po) =>
            po.status === 'Draft' ||
            po.status === 'Pending Approval' ||
            po.status === 'Approved' ||
            po.status === 'Partially Received'
        )
        .reduce((sum, po) => sum + (po.totalPaise ?? toPaise(po.totalAmount || 0)), 0)
    : 0;

  const receivedGrnValuePaise = includeFinancials
    ? receipts
        .filter((rc) => {
          const po = purchases.find((p) => p.id === rc.poId);
          return branchScope === 'ALL' || !po?.branchId || resolveRecordBranchId(po.branchId) === branchScope;
        })
        .reduce(
          (sum, rc) =>
            sum +
            rc.items.reduce(
              (s, it) => s + Math.round((it.receivedQty || 0) * toPaise(it.purchaseRate || 0)),
              0
            ),
          0
        )
    : 0;

  const procurementLinkedExpensePaise = includeFinancials
    ? expenses
        .filter(
          (ex) =>
            (ex.status === 'Approved' || !ex.status) &&
            (ex.category === 'Medical Supplies' ||
              ex.category === 'Medical Consumables' ||
              ex.category === 'Equipment' ||
              ex.category === 'Equipment Maintenance' ||
              ex.category === 'Maintenance' ||
              ex.category === 'Office Supplies') &&
            (branchScope === 'ALL' || !ex.branchId || resolveRecordBranchId(ex.branchId) === branchScope)
        )
        .reduce((sum, ex) => sum + toPaise(ex.amount || 0), 0)
    : 0;

  const branchSummary = branches.map((br) => {
    const bReqs = requests.filter((r) => r.branchId === br.id);
    const bPos = purchases.filter((p) => resolveRecordBranchId(p.branchId) === br.id);
    return {
      branchId: br.id,
      branchName: br.name,
      pendingRequests: bReqs.filter((r) => r.status === 'Submitted' || r.status === 'Under Review').length,
      approvedAwaitingPo: bReqs.filter((r) => r.status === 'Approved' && !r.linkedPurchaseOrderId).length,
      openPoCount: bPos.filter(
        (p) => p.status !== 'Received' && p.status !== 'Cancelled'
      ).length,
      estimatedSpendPaise: includeFinancials
        ? bReqs
            .filter((r) => r.status !== 'Cancelled' && r.status !== 'Rejected')
            .reduce((s, r) => s + (r.estimatedTotalPaise || 0), 0)
        : 0,
    };
  });

  const lowStockItems = reorderSuggestions.filter((item) => item.suggestedReorderQty > 0);
  const lowStockWithZeroPendingPoCount = reorderSuggestions.filter(
    (item) => item.currentUsableStock <= item.reorderLevel && item.pendingOpenPoQty === 0
  ).length;

  return {
    branchScope,
    totalRequestsCount: scopedRequests.length,
    draftRequestsCount: scopedRequests.filter((r) => r.status === 'Draft').length,
    pendingApprovalCount: scopedRequests.filter(
      (r) => r.status === 'Submitted' || r.status === 'Under Review'
    ).length,
    approvedAwaitingOrderCount: scopedRequests.filter(
      (r) => r.status === 'Approved' && !r.linkedPurchaseOrderId
    ).length,
    orderedOrPartialCount: scopedRequests.filter(
      (r) => r.status === 'Ordered' || r.status === 'Partially Received'
    ).length,
    completedRequestsCount: scopedRequests.filter((r) => r.status === 'Completed').length,
    rejectedOrCancelledCount: scopedRequests.filter(
      (r) => r.status === 'Rejected' || r.status === 'Cancelled'
    ).length,
    totalRequestedEstimatedPaise,
    openPoCommittedPaise,
    receivedGrnValuePaise,
    procurementLinkedExpensePaise,
    reorderAlertCount: lowStockItems.length,
    lowStockWithZeroPendingPoCount,
    activeQuotationsCount: scopedQuotes.filter(
      (q) => q.status === 'Active' || q.status === 'Selected'
    ).length,
    budgetConfigured: budgetSummaries.length > 0,
    budgetsCount: budgetSummaries.length,
    budgetSummaries,
    vendorIssueCount: scopedObs.filter((o) => o.outcome === 'Issue Logged').length,
    partialDeliveryPoCount: scopedPos.filter((po) => po.status === 'Partially Received').length,
    branchSummary,
  };
}
