import {
  AuthUser,
  BillingRefund,
  CashRegisterSession,
  CashSessionDepositEntry,
  CashSessionHandoverEntry,
  CashVarianceType,
  Expense,
  FinancialAdjustmentActionType,
  FinancialAdjustmentRecord,
  FinancialAdjustmentTargetType,
  FinancialOperationsReportSummary,
  Invoice,
  MonthlyFinancialTrendPoint,
  PaymentMode,
  PaymentReconciliationMethod,
  PaymentReconciliationRecord,
  PaymentRecord,
  PurchaseInvoice,
  PurchaseOrder,
  PurchaseReturn,
  ReceivableFollowUpChannel,
  ReceivableFollowUpRecord,
  ReceivableInvoiceSummary,
  ReconciliationExceptionEntry,
  ReconciliationExceptionType,
  SalaryPayment,
  StaffMember,
  StaffRole,
  Supplier,
  SupplierPayableSummary,
  SupplierPayment,
} from '../types/clinic';
import {
  DEFAULT_BRANCH_ID,
  canStaffAccessBranch,
  resolveRecordBranchId,
} from './branchIsolation';
import {
  getInvoicePaidPaise,
  isCancelledInvoice,
  isDateInRange,
  isSuccessfulPayment,
  sumPaise,
  toPaise,
} from './financeMath';

export const DEFAULT_SIGNIFICANT_VARIANCE_THRESHOLD_PAISE = 5000; // INR 50.00
export const RECONCILIATION_METHODS: PaymentReconciliationMethod[] = [
  'Cash',
  'UPI',
  'Card',
  'Bank Transfer',
  'Other',
];

const CLINICAL_PII_TERMS = [
  /\bdiagnosis\b/i,
  /\bsymptoms?\b/i,
  /\ballerg(?:y|ies)\b/i,
  /\bclinical\s*notes?\b/i,
  /\bprescription\s*details?\b/i,
  /\bchief\s*complaints?\b/i,
];

export function assertZeroClinicalPiiInFinanceNotes(text: string | undefined, fieldLabel: string): void {
  if (!text) return;
  for (const rx of CLINICAL_PII_TERMS) {
    if (rx.test(text)) {
      throw new Error(
        `${fieldLabel} must not contain clinical or diagnostic patient details.`
      );
    }
  }
}

function getActorIdentity(actor: AuthUser | null | undefined): {
  uid: string;
  name: string;
  role: StaffRole;
} {
  if (!actor || !actor.role) {
    throw new Error('Authenticated staff session is required for financial operations.');
  }
  return {
    uid: actor.uid || actor.id,
    name: actor.name,
    role: actor.role,
  };
}

function assertBranchPermission(actor: AuthUser | null | undefined, branchId: string): string {
  const resolved = resolveRecordBranchId(branchId);
  if (actor && !canStaffAccessBranch(actor, resolved)) {
    throw new Error(`Access denied: staff member is not authorized for branch ${resolved}.`);
  }
  return resolved;
}

function sanitizeDeterministicKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .slice(0, 72);
}

export function buildNextFinanceCode(
  prefix: 'CSH' | 'REC' | 'RFU' | 'ADJ',
  existingCodes: Array<string | undefined>,
  yearStr?: string
): string {
  const year = yearStr || new Date().toISOString().slice(0, 4);
  const rx = new RegExp(`^${prefix}-${year}-(\\d+)$`);
  let maxSeq = 0;
  for (const code of existingCodes) {
    if (!code) continue;
    const match = code.match(rx);
    if (match) {
      const seq = Number(match[1]);
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  return `${prefix}-${year}-${String(maxSeq + 1).padStart(4, '0')}`;
}

export function normalizeReconciliationMethod(
  mode: string | undefined
): PaymentReconciliationMethod {
  switch (mode) {
    case 'Cash':
      return 'Cash';
    case 'UPI':
      return 'UPI';
    case 'Card':
      return 'Card';
    case 'Bank Transfer':
      return 'Bank Transfer';
    default:
      return 'Other';
  }
}

export function isAccountantOrAdminRole(role: StaffRole | undefined): boolean {
  return role === 'Admin' || role === 'Accountant';
}

export function assertCashSessionMutable(session: CashRegisterSession): void {
  if (session.immutableClosed || session.status !== 'Open') {
    throw new Error(
      `Cash session ${session.sessionCode} is ${session.status} and locked against edits.`
    );
  }
}

export function assertCashierRoleAllowed(role: StaffRole | undefined): void {
  if (
    role !== 'Admin' &&
    role !== 'Accountant' &&
    role !== 'Receptionist' &&
    role !== 'Pharmacist'
  ) {
    throw new Error(`Role ${role || 'Unknown'} is not permitted to operate a cash register.`);
  }
}

export function computeCashSessionFlowsPaise(params: {
  session: Pick<
    CashRegisterSession,
    | 'id'
    | 'branchId'
    | 'sessionDate'
    | 'openedAt'
    | 'closedAt'
    | 'openingBalancePaise'
    | 'deposits'
  >;
  invoices: Invoice[];
  payments: PaymentRecord[];
  refunds: BillingRefund[];
  expenses: Expense[];
}): {
  cashReceiptsPaise: number;
  cashRefundsPaise: number;
  authorizedCashExpensesPaise: number;
  bankDepositsPaise: number;
  expectedClosingPaise: number;
} {
  const { session, invoices, payments, refunds, expenses } = params;
  const branch = resolveRecordBranchId(session.branchId);
  const cancelledInvoiceIds = new Set(
    invoices.filter((inv) => isCancelledInvoice(inv)).map((inv) => inv.id)
  );

  const seenPayIds = new Set<string>();
  let cashReceiptsPaise = 0;
  for (const pay of payments) {
    if (seenPayIds.has(pay.id)) continue;
    seenPayIds.add(pay.id);
    if (!isSuccessfulPayment(pay)) continue;
    if (cancelledInvoiceIds.has(pay.invoiceId)) continue;
    if (pay.paymentMode !== 'Cash') continue;
    if (resolveRecordBranchId(pay.branchId) !== branch) continue;

    const matchesSessionExplicitly = Boolean(pay.cashSessionId && pay.cashSessionId === session.id);
    const matchesDifferentSession = Boolean(pay.cashSessionId && pay.cashSessionId !== session.id);
    if (matchesDifferentSession) continue;

    const pDate = (pay.date || pay.timestamp || '').slice(0, 10);
    if (matchesSessionExplicitly || pDate === session.sessionDate) {
      cashReceiptsPaise += toPaise(pay.amount);
    }
  }

  let cashRefundsPaise = 0;
  for (const ref of refunds) {
    if (ref.status !== 'Approved') continue;
    if (ref.refundMode !== 'Cash') continue;
    if (resolveRecordBranchId(ref.branchId) !== branch) continue;
    if (ref.date.slice(0, 10) === session.sessionDate) {
      cashRefundsPaise += toPaise(ref.amount);
    }
  }

  let authorizedCashExpensesPaise = 0;
  for (const exp of expenses) {
    if ((exp.status || 'Approved') !== 'Approved') continue;
    if (exp.paymentMode !== 'Cash') continue;
    if (resolveRecordBranchId(exp.branchId) !== branch) continue;
    if (exp.date.slice(0, 10) === session.sessionDate) {
      authorizedCashExpensesPaise += toPaise(exp.amount);
    }
  }

  const bankDepositsPaise = (session.deposits || []).reduce(
    (sum, dep) => sum + Math.max(0, Math.round(dep.amountPaise)),
    0
  );

  const opening = Math.max(0, Math.round(session.openingBalancePaise));
  const expectedClosingPaise =
    opening +
    cashReceiptsPaise -
    cashRefundsPaise -
    authorizedCashExpensesPaise -
    bankDepositsPaise;

  return {
    cashReceiptsPaise,
    cashRefundsPaise,
    authorizedCashExpensesPaise,
    bankDepositsPaise,
    expectedClosingPaise,
  };
}

export function openCashRegisterSession(params: {
  actor: AuthUser;
  branchId: string;
  registerName: string;
  sessionDate: string;
  openingBalancePaise: number;
  authorizedCashierUids?: string[];
  varianceThresholdPaise?: number;
  existingSessions: CashRegisterSession[];
  idempotencyKey?: string;
}): CashRegisterSession {
  const actor = getActorIdentity(params.actor);
  assertCashierRoleAllowed(actor.role);
  const branchId = assertBranchPermission(params.actor, params.branchId);
  const registerName = params.registerName.trim();
  if (registerName.length < 2) {
    throw new Error('Cash register counter name must be at least 2 characters.');
  }
  const sessionDate = params.sessionDate.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sessionDate)) {
    throw new Error('Valid session date (YYYY-MM-DD) is required.');
  }
  const openingBalancePaise = Math.round(params.openingBalancePaise);
  if (!Number.isFinite(openingBalancePaise) || openingBalancePaise < 0) {
    throw new Error('Opening cash balance cannot be negative.');
  }

  if (params.idempotencyKey) {
    const duplicateByKey = params.existingSessions.find(
      (s) => s.idempotencyKey === params.idempotencyKey
    );
    if (duplicateByKey) {
      return duplicateByKey;
    }
  }

  const alreadyOpenCounter = params.existingSessions.find(
    (s) =>
      resolveRecordBranchId(s.branchId) === branchId &&
      s.registerName.toLowerCase() === registerName.toLowerCase() &&
      s.status !== 'Closed'
  );
  if (alreadyOpenCounter) {
    throw new Error(
      `Register "${registerName}" in branch ${branchId} already has an active session (${alreadyOpenCounter.sessionCode}).`
    );
  }

  const threshold = Math.max(
    0,
    Math.round(params.varianceThresholdPaise ?? DEFAULT_SIGNIFICANT_VARIANCE_THRESHOLD_PAISE)
  );
  const now = new Date().toISOString();
  const sessionCode = buildNextFinanceCode(
    'CSH',
    params.existingSessions.map((s) => s.sessionCode),
    sessionDate.slice(0, 4)
  );
  const id = params.idempotencyKey
    ? `csh_${sanitizeDeterministicKey(params.idempotencyKey)}`
    : `csh_${sessionCode.toLowerCase()}_${Date.now().toString(36)}`;

  const authorizedCashierUids = Array.from(
    new Set([actor.uid, ...(params.authorizedCashierUids || []).filter(Boolean)])
  );

  return {
    id,
    sessionCode,
    branchId,
    registerName,
    sessionDate,
    status: 'Open',
    immutableClosed: false,
    openedByUid: actor.uid,
    openedByName: actor.name,
    openedByRole: actor.role,
    openedAt: now,
    activeCashierUid: actor.uid,
    activeCashierName: actor.name,
    authorizedCashierUids,
    openingBalancePaise,
    cashReceiptsPaise: 0,
    cashRefundsPaise: 0,
    authorizedCashExpensesPaise: 0,
    bankDepositsPaise: 0,
    expectedClosingPaise: openingBalancePaise,
    varianceThresholdPaise: threshold,
    varianceReviewStatus: 'Not Required',
    handovers: [],
    deposits: [],
    neverSilentlyAdjustedNotice: true,
    idempotencyKey: params.idempotencyKey,
    createdAt: now,
    updatedAt: now,
  };
}

export function recordCashSessionDeposit(params: {
  actor: AuthUser;
  session: CashRegisterSession;
  amountPaise: number;
  depositRef: string;
  bankAccountLabel: string;
  notes?: string;
  invoices: Invoice[];
  payments: PaymentRecord[];
  refunds: BillingRefund[];
  expenses: Expense[];
  idempotencyKey?: string;
}): CashRegisterSession {
  const actor = getActorIdentity(params.actor);
  assertCashierRoleAllowed(actor.role);
  assertBranchPermission(params.actor, params.session.branchId);
  assertCashSessionMutable(params.session);
  assertZeroClinicalPiiInFinanceNotes(params.notes, 'Deposit notes');

  if (
    !isAccountantOrAdminRole(actor.role) &&
    params.session.activeCashierUid !== actor.uid &&
    !params.session.authorizedCashierUids.includes(actor.uid)
  ) {
    throw new Error('Only the active/authorized cashier or Accountant/Admin can log a deposit.');
  }

  const amountPaise = Math.round(params.amountPaise);
  if (!Number.isFinite(amountPaise) || amountPaise <= 0) {
    throw new Error('Deposit amount must be greater than zero.');
  }
  if (!params.depositRef.trim()) {
    throw new Error('Bank deposit reference or slip number is required.');
  }
  if (!params.bankAccountLabel.trim()) {
    throw new Error('Bank account label is required.');
  }

  if (
    params.idempotencyKey &&
    params.session.deposits.some((d) => d.idempotencyKey === params.idempotencyKey)
  ) {
    return params.session;
  }

  const now = new Date().toISOString();
  const entry: CashSessionDepositEntry = {
    id: `dep_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    amountPaise,
    depositRef: params.depositRef.trim(),
    bankAccountLabel: params.bankAccountLabel.trim(),
    depositedAt: now,
    recordedByUid: actor.uid,
    recordedByName: actor.name,
    notes: params.notes?.trim() || undefined,
    idempotencyKey: params.idempotencyKey,
  };

  const nextDeposits = [...(params.session.deposits || []), entry];
  const flows = computeCashSessionFlowsPaise({
    session: { ...params.session, deposits: nextDeposits },
    invoices: params.invoices,
    payments: params.payments,
    refunds: params.refunds,
    expenses: params.expenses,
  });

  return {
    ...params.session,
    deposits: nextDeposits,
    ...flows,
    updatedAt: now,
  };
}

export function handoverCashRegisterSession(params: {
  actor: AuthUser;
  session: CashRegisterSession;
  incomingCashier: Pick<StaffMember, 'id' | 'uid' | 'name' | 'role' | 'employmentStatus' | 'status' | 'branchId' | 'branchIds'>;
  countedCashAtHandoverPaise: number;
  notes?: string;
  invoices: Invoice[];
  payments: PaymentRecord[];
  refunds: BillingRefund[];
  expenses: Expense[];
}): CashRegisterSession {
  const actor = getActorIdentity(params.actor);
  assertCashierRoleAllowed(actor.role);
  assertBranchPermission(params.actor, params.session.branchId);
  assertCashSessionMutable(params.session);
  assertZeroClinicalPiiInFinanceNotes(params.notes, 'Handover notes');

  if (
    !isAccountantOrAdminRole(actor.role) &&
    params.session.activeCashierUid !== actor.uid
  ) {
    throw new Error('Only the active cashier or Accountant/Admin can perform drawer handover.');
  }

  const incomingUid = params.incomingCashier.uid || params.incomingCashier.id;
  if (!incomingUid || incomingUid === params.session.activeCashierUid) {
    throw new Error('Incoming cashier must be a different authorized staff member.');
  }
  if (params.incomingCashier.employmentStatus !== 'Active' || params.incomingCashier.status === 'Inactive') {
    throw new Error('Incoming cashier must have Active employment status.');
  }
  assertCashierRoleAllowed(params.incomingCashier.role);
  const incomingBranches = params.incomingCashier.branchIds?.length
    ? params.incomingCashier.branchIds
    : params.incomingCashier.branchId
      ? [params.incomingCashier.branchId]
      : [DEFAULT_BRANCH_ID];
  if (
    params.incomingCashier.role !== 'Admin' &&
    !incomingBranches.includes(resolveRecordBranchId(params.session.branchId))
  ) {
    throw new Error('Incoming cashier is not assigned to this branch.');
  }

  const counted = Math.round(params.countedCashAtHandoverPaise);
  if (!Number.isFinite(counted) || counted < 0) {
    throw new Error('Counted cash at handover cannot be negative.');
  }

  const flows = computeCashSessionFlowsPaise({
    session: params.session,
    invoices: params.invoices,
    payments: params.payments,
    refunds: params.refunds,
    expenses: params.expenses,
  });

  const now = new Date().toISOString();
  const handoverEntry: CashSessionHandoverEntry = {
    id: `hnd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    fromCashierUid: params.session.activeCashierUid,
    fromCashierName: params.session.activeCashierName,
    toCashierUid: incomingUid,
    toCashierName: params.incomingCashier.name,
    handedOverAt: now,
    expectedCashAtHandoverPaise: flows.expectedClosingPaise,
    countedCashAtHandoverPaise: counted,
    varianceAtHandoverPaise: counted - flows.expectedClosingPaise,
    notes: params.notes?.trim() || undefined,
  };

  return {
    ...params.session,
    ...flows,
    activeCashierUid: incomingUid,
    activeCashierName: params.incomingCashier.name,
    authorizedCashierUids: Array.from(
      new Set([...(params.session.authorizedCashierUids || []), incomingUid])
    ),
    handovers: [...(params.session.handovers || []), handoverEntry],
    updatedAt: now,
  };
}

export function closeCashRegisterSession(params: {
  actor: AuthUser;
  session: CashRegisterSession;
  countedClosingPaise: number;
  varianceExplanation?: string;
  invoices: Invoice[];
  payments: PaymentRecord[];
  refunds: BillingRefund[];
  expenses: Expense[];
}): CashRegisterSession {
  const actor = getActorIdentity(params.actor);
  assertCashierRoleAllowed(actor.role);
  assertBranchPermission(params.actor, params.session.branchId);
  assertCashSessionMutable(params.session);
  assertZeroClinicalPiiInFinanceNotes(params.varianceExplanation, 'Variance explanation');

  if (
    !isAccountantOrAdminRole(actor.role) &&
    params.session.activeCashierUid !== actor.uid &&
    !params.session.authorizedCashierUids.includes(actor.uid)
  ) {
    throw new Error('Only an authorized cashier or Accountant/Admin can close this session.');
  }

  const countedClosingPaise = Math.round(params.countedClosingPaise);
  if (!Number.isFinite(countedClosingPaise) || countedClosingPaise < 0) {
    throw new Error('Physically counted closing cash cannot be negative.');
  }

  const flows = computeCashSessionFlowsPaise({
    session: params.session,
    invoices: params.invoices,
    payments: params.payments,
    refunds: params.refunds,
    expenses: params.expenses,
  });

  // Positive => Surplus, Negative => Shortage, 0 => Matched. Never force zero.
  const variancePaise = countedClosingPaise - flows.expectedClosingPaise;
  const varianceType: CashVarianceType =
    variancePaise === 0 ? 'Matched' : variancePaise > 0 ? 'Surplus' : 'Shortage';

  const explanation = params.varianceExplanation?.trim() || '';
  if (variancePaise !== 0 && explanation.length < 5) {
    throw new Error(
      'Variance explanation (at least 5 characters) is mandatory whenever counted cash differs from expected closing balance.'
    );
  }

  const isSignificantVariance =
    Math.abs(variancePaise) > Math.max(0, params.session.varianceThresholdPaise);
  const now = new Date().toISOString();

  return {
    ...params.session,
    ...flows,
    countedClosingPaise,
    variancePaise,
    varianceType,
    isSignificantVariance,
    varianceExplanation: explanation || undefined,
    status: isSignificantVariance ? 'Pending Review' : 'Closed',
    immutableClosed: !isSignificantVariance,
    varianceReviewStatus: isSignificantVariance ? 'Pending Review' : 'Not Required',
    closedByUid: actor.uid,
    closedByName: actor.name,
    closedAt: now,
    neverSilentlyAdjustedNotice: true,
    updatedAt: now,
  };
}

export function reviewClosedCashVariance(params: {
  actor: AuthUser;
  session: CashRegisterSession;
  decision: 'Reviewed - Approved' | 'Reviewed - Flagged';
  reviewNotes: string;
}): CashRegisterSession {
  const actor = getActorIdentity(params.actor);
  if (!isAccountantOrAdminRole(actor.role)) {
    throw new Error('Only Accountant or Admin can review significant cash variances.');
  }
  assertBranchPermission(params.actor, params.session.branchId);

  if (params.session.status !== 'Pending Review') {
    throw new Error(
      `Session ${params.session.sessionCode} is in status "${params.session.status}" and is not awaiting variance review.`
    );
  }

  if (params.session.closedByUid && params.session.closedByUid === actor.uid) {
    throw new Error(
      'Separation of duties violation: the staff member who closed the register cannot review their own significant variance.'
    );
  }

  const notes = params.reviewNotes.trim();
  if (notes.length < 5) {
    throw new Error('Variance review notes (at least 5 characters) are required.');
  }
  assertZeroClinicalPiiInFinanceNotes(notes, 'Variance review notes');

  const now = new Date().toISOString();
  // Preserve original expectedClosingPaise, countedClosingPaise, and variancePaise verbatim.
  return {
    ...params.session,
    status: 'Closed',
    immutableClosed: true,
    varianceReviewStatus: params.decision,
    varianceReviewedByUid: actor.uid,
    varianceReviewedByName: actor.name,
    varianceReviewedAt: now,
    varianceReviewNotes: notes,
    neverSilentlyAdjustedNotice: true,
    updatedAt: now,
  };
}

export function buildSystemMethodLedgerPaise(params: {
  branchId: string;
  periodStart: string;
  periodEnd: string;
  paymentMethod: PaymentReconciliationMethod;
  invoices: Invoice[];
  payments: PaymentRecord[];
  refunds: BillingRefund[];
}): {
  matchedPayments: PaymentRecord[];
  systemRecordedCount: number;
  systemGrossPaise: number;
  systemRefundsPaise: number;
  systemNetPaise: number;
  suspectedDuplicatePaymentIds: string[];
  disputedPaymentIds: string[];
} {
  const branch = resolveRecordBranchId(params.branchId);
  const cancelledInvoiceIds = new Set(
    params.invoices.filter((inv) => isCancelledInvoice(inv)).map((inv) => inv.id)
  );

  const seenIds = new Set<string>();
  const matchedPayments: PaymentRecord[] = [];
  const fingerprintCounts = new Map<string, string[]>();
  const disputedPaymentIds: string[] = [];

  for (const pay of params.payments) {
    if (seenIds.has(pay.id)) continue;
    seenIds.add(pay.id);
    if (!isSuccessfulPayment(pay)) continue;
    if (cancelledInvoiceIds.has(pay.invoiceId)) continue;
    if (resolveRecordBranchId(pay.branchId) !== branch) continue;
    if (normalizeReconciliationMethod(pay.paymentMode) !== params.paymentMethod) continue;

    const pDate = (pay.date || pay.timestamp || '').slice(0, 10);
    if (!isDateInRange(pDate, params.periodStart, params.periodEnd)) continue;

    matchedPayments.push(pay);
    if (pay.verificationStatus === 'Disputed') {
      disputedPaymentIds.push(pay.id);
    }

    const fp = `${pay.invoiceId}__${toPaise(pay.amount)}__${pay.paymentMode}__${pDate}__${(pay.transactionRef || '').trim().toLowerCase()}`;
    const bucket = fingerprintCounts.get(fp) || [];
    bucket.push(pay.id);
    fingerprintCounts.set(fp, bucket);
  }

  const suspectedDuplicatePaymentIds: string[] = [];
  fingerprintCounts.forEach((ids) => {
    if (ids.length > 1) {
      suspectedDuplicatePaymentIds.push(...ids);
    }
  });

  const systemGrossPaise = matchedPayments.reduce((sum, p) => sum + toPaise(p.amount), 0);
  const systemRefundsPaise = params.refunds
    .filter(
      (r) =>
        r.status === 'Approved' &&
        resolveRecordBranchId(r.branchId) === branch &&
        normalizeReconciliationMethod(r.refundMode) === params.paymentMethod &&
        isDateInRange(r.date, params.periodStart, params.periodEnd)
    )
    .reduce((sum, r) => sum + toPaise(r.amount), 0);

  return {
    matchedPayments,
    systemRecordedCount: matchedPayments.length,
    systemGrossPaise,
    systemRefundsPaise,
    systemNetPaise: systemGrossPaise - systemRefundsPaise,
    suspectedDuplicatePaymentIds,
    disputedPaymentIds,
  };
}

export function createPaymentReconciliation(params: {
  actor: AuthUser;
  branchId: string;
  reconciliationDate: string;
  periodStart: string;
  periodEnd: string;
  paymentMethod: PaymentReconciliationMethod;
  enteredSettlementPaise: number;
  settlementReference?: string;
  reconciliationNotes: string;
  invoices: Invoice[];
  payments: PaymentRecord[];
  refunds: BillingRefund[];
  existingReconciliations: PaymentReconciliationRecord[];
  extraExceptions?: Array<{
    exceptionType: ReconciliationExceptionType;
    paymentId?: string;
    invoiceId?: string;
    invoiceNumber?: string;
    expectedPaise: number;
    observedPaise: number;
    referenceText?: string;
    notes: string;
  }>;
  idempotencyKey?: string;
}): PaymentReconciliationRecord {
  const actor = getActorIdentity(params.actor);
  if (!isAccountantOrAdminRole(actor.role)) {
    throw new Error('Only Accountant or Admin can create payment settlement reconciliations.');
  }
  const branchId = assertBranchPermission(params.actor, params.branchId);
  assertZeroClinicalPiiInFinanceNotes(params.reconciliationNotes, 'Reconciliation notes');

  if (params.periodStart > params.periodEnd) {
    throw new Error('Reconciliation period start date cannot be after end date.');
  }

  const enteredSettlementPaise = Math.round(params.enteredSettlementPaise);
  if (!Number.isFinite(enteredSettlementPaise) || enteredSettlementPaise < 0) {
    throw new Error('Manually entered settlement total cannot be negative.');
  }

  if (params.idempotencyKey) {
    const dup = params.existingReconciliations.find(
      (r) => r.idempotencyKey === params.idempotencyKey
    );
    if (dup) return dup;
  }

  const ledger = buildSystemMethodLedgerPaise({
    branchId,
    periodStart: params.periodStart,
    periodEnd: params.periodEnd,
    paymentMethod: params.paymentMethod,
    invoices: params.invoices,
    payments: params.payments,
    refunds: params.refunds,
  });

  const discrepancyPaise = enteredSettlementPaise - ledger.systemNetPaise;
  const now = new Date().toISOString();

  const exceptions: ReconciliationExceptionEntry[] = [];
  for (const dupId of ledger.suspectedDuplicatePaymentIds) {
    const pay = ledger.matchedPayments.find((p) => p.id === dupId);
    exceptions.push({
      id: `exc_dup_${dupId}`,
      exceptionType: 'Duplicate',
      paymentId: dupId,
      invoiceId: pay?.invoiceId,
      invoiceNumber: pay?.invoiceNumber,
      expectedPaise: pay ? toPaise(pay.amount) : 0,
      observedPaise: pay ? toPaise(pay.amount) : 0,
      referenceText: pay?.transactionRef || pay?.paymentId,
      notes: 'Potential duplicate system payment detected for identical invoice/amount/date/ref.',
      resolutionStatus: 'Open',
      flaggedByUid: actor.uid,
      flaggedByName: actor.name,
      flaggedAt: now,
    });
  }
  for (const dispId of ledger.disputedPaymentIds) {
    const pay = ledger.matchedPayments.find((p) => p.id === dispId);
    exceptions.push({
      id: `exc_disp_${dispId}`,
      exceptionType: 'Disputed',
      paymentId: dispId,
      invoiceId: pay?.invoiceId,
      invoiceNumber: pay?.invoiceNumber,
      expectedPaise: pay ? toPaise(pay.amount) : 0,
      observedPaise: 0,
      referenceText: pay?.transactionRef || pay?.paymentId,
      notes: 'System payment currently marked Disputed pending settlement check.',
      resolutionStatus: 'Open',
      flaggedByUid: actor.uid,
      flaggedByName: actor.name,
      flaggedAt: now,
    });
  }

  for (const custom of params.extraExceptions || []) {
    assertZeroClinicalPiiInFinanceNotes(custom.notes, 'Exception notes');
    exceptions.push({
      id: `exc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      exceptionType: custom.exceptionType,
      paymentId: custom.paymentId,
      invoiceId: custom.invoiceId,
      invoiceNumber: custom.invoiceNumber,
      expectedPaise: Math.round(custom.expectedPaise),
      observedPaise: Math.round(custom.observedPaise),
      referenceText: custom.referenceText?.trim() || undefined,
      notes: custom.notes.trim(),
      resolutionStatus: 'Open',
      flaggedByUid: actor.uid,
      flaggedByName: actor.name,
      flaggedAt: now,
    });
  }

  if (discrepancyPaise !== 0 && exceptions.length === 0) {
    exceptions.push({
      id: `exc_mismatch_${Date.now().toString(36)}`,
      exceptionType: 'Amount Mismatch',
      expectedPaise: ledger.systemNetPaise,
      observedPaise: enteredSettlementPaise,
      referenceText: params.settlementReference?.trim() || undefined,
      notes: 'Entered manual settlement total differs from net recorded system ledger.',
      resolutionStatus: 'Open',
      flaggedByUid: actor.uid,
      flaggedByName: actor.name,
      flaggedAt: now,
    });
  }

  const flaggedPaymentIds = Array.from(
    new Set([
      ...ledger.suspectedDuplicatePaymentIds,
      ...ledger.disputedPaymentIds,
      ...exceptions.map((e) => e.paymentId).filter((v): v is string => Boolean(v)),
    ])
  );

  const reconciliationCode = buildNextFinanceCode(
    'REC',
    params.existingReconciliations.map((r) => r.reconciliationCode),
    params.reconciliationDate.slice(0, 4)
  );

  const id = params.idempotencyKey
    ? `rec_${sanitizeDeterministicKey(params.idempotencyKey)}`
    : `rec_${reconciliationCode.toLowerCase()}_${Date.now().toString(36)}`;

  return {
    id,
    reconciliationCode,
    branchId,
    reconciliationDate: params.reconciliationDate.slice(0, 10),
    periodStart: params.periodStart.slice(0, 10),
    periodEnd: params.periodEnd.slice(0, 10),
    paymentMethod: params.paymentMethod,
    status: exceptions.length > 0 ? 'Exceptions Flagged' : 'In Review',
    immutableFinalized: false,
    manualEntryOnlyNotice: true,
    systemRecordedCount: ledger.systemRecordedCount,
    systemGrossPaise: ledger.systemGrossPaise,
    systemRefundsPaise: ledger.systemRefundsPaise,
    systemNetPaise: ledger.systemNetPaise,
    enteredSettlementPaise,
    discrepancyPaise,
    settlementReference: params.settlementReference?.trim() || undefined,
    reconciliationNotes: params.reconciliationNotes.trim(),
    flaggedPaymentIds,
    exceptions,
    createdByUid: actor.uid,
    createdByName: actor.name,
    createdAt: now,
    updatedAt: now,
    idempotencyKey: params.idempotencyKey,
  };
}

export function resolveReconciliationException(params: {
  actor: AuthUser;
  record: PaymentReconciliationRecord;
  exceptionId: string;
  resolutionStatus: 'Resolved' | 'Escalated';
  resolutionNotes: string;
}): PaymentReconciliationRecord {
  const actor = getActorIdentity(params.actor);
  if (!isAccountantOrAdminRole(actor.role)) {
    throw new Error('Only Accountant or Admin can resolve reconciliation exceptions.');
  }
  assertBranchPermission(params.actor, params.record.branchId);
  if (params.record.immutableFinalized || params.record.status === 'Finalized') {
    throw new Error(`Reconciliation ${params.record.reconciliationCode} is finalized and immutable.`);
  }
  const cleanNotes = params.resolutionNotes.trim();
  if (cleanNotes.length < 5) {
    throw new Error('Resolution notes (at least 5 characters) are required.');
  }
  assertZeroClinicalPiiInFinanceNotes(cleanNotes, 'Resolution notes');

  const now = new Date().toISOString();
  let found = false;
  const nextExceptions = params.record.exceptions.map((exc) => {
    if (exc.id !== params.exceptionId) return exc;
    found = true;
    return {
      ...exc,
      resolutionStatus: params.resolutionStatus,
      resolutionNotes: cleanNotes,
      resolvedByUid: actor.uid,
      resolvedByName: actor.name,
      resolvedAt: now,
    };
  });

  if (!found) {
    throw new Error(`Exception ${params.exceptionId} was not found.`);
  }

  const hasOpen = nextExceptions.some((e) => e.resolutionStatus === 'Open');

  return {
    ...params.record,
    exceptions: nextExceptions,
    status: hasOpen ? 'Exceptions Flagged' : 'In Review',
    updatedAt: now,
  };
}

export function finalizePaymentReconciliation(params: {
  actor: AuthUser;
  record: PaymentReconciliationRecord;
  finalNotes?: string;
}): PaymentReconciliationRecord {
  const actor = getActorIdentity(params.actor);
  if (!isAccountantOrAdminRole(actor.role)) {
    throw new Error('Only Accountant or Admin can finalize payment reconciliations.');
  }
  assertBranchPermission(params.actor, params.record.branchId);
  if (params.record.immutableFinalized || params.record.status === 'Finalized') {
    throw new Error(`Reconciliation ${params.record.reconciliationCode} is already finalized.`);
  }

  const openExceptions = params.record.exceptions.filter((e) => e.resolutionStatus === 'Open');
  if (openExceptions.length > 0) {
    throw new Error(
      `Cannot finalize ${params.record.reconciliationCode}: ${openExceptions.length} open exception(s) must be resolved or escalated first.`
    );
  }
  assertZeroClinicalPiiInFinanceNotes(params.finalNotes, 'Final reconciliation notes');

  const now = new Date().toISOString();
  const mergedNotes = params.finalNotes?.trim()
    ? `${params.record.reconciliationNotes}${params.record.reconciliationNotes ? ' | ' : ''}${params.finalNotes.trim()}`
    : params.record.reconciliationNotes;

  return {
    ...params.record,
    status: 'Finalized',
    immutableFinalized: true,
    reconciliationNotes: mergedNotes,
    finalizedByUid: actor.uid,
    finalizedByName: actor.name,
    finalizedAt: now,
    updatedAt: now,
  };
}

export function computeBranchReceivables(params: {
  invoices: Invoice[];
  payments: PaymentRecord[];
  followUps: ReceivableFollowUpRecord[];
  branchId?: string | 'ALL';
  startDate?: string;
  endDate?: string;
}): ReceivableInvoiceSummary[] {
  const results: ReceivableInvoiceSummary[] = [];

  for (const inv of params.invoices) {
    if (isCancelledInvoice(inv)) continue;
    const branchId = resolveRecordBranchId(inv.branchId);
    if (params.branchId && params.branchId !== 'ALL' && branchId !== params.branchId) continue;
    if ((params.startDate || params.endDate) && !isDateInRange(inv.date, params.startDate, params.endDate)) {
      continue;
    }

    const grandTotalPaise = toPaise(inv.grandTotal);
    const paidPaise = getInvoicePaidPaise(inv, params.payments);
    const outstandingPaise = Math.max(0, grandTotalPaise - paidPaise);
    if (outstandingPaise <= 0) continue;

    const invFollowUps = params.followUps.filter((f) => f.invoiceId === inv.id);
    const lastFollowUp = invFollowUps
      .slice()
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))[0];

    results.push({
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      branchId,
      patientId: inv.patientId,
      // Minimize unnecessary patient PII in financial views
      maskedPatientLabel: inv.patientId.startsWith('SC-')
        ? inv.patientId
        : `Account ${inv.patientId.slice(0, 10)}`,
      date: inv.date,
      paymentStatus: paidPaise > 0 ? 'Partial' : 'Pending',
      grandTotalPaise,
      paidPaise,
      outstandingPaise,
      followUpCount: invFollowUps.length,
      lastFollowUpAt: lastFollowUp?.recordedAt,
    });
  }

  return results.sort((a, b) => b.date.localeCompare(a.date));
}

export function validateNoDuplicateInvoicePayment(params: {
  invoice: Invoice;
  existingPayments: PaymentRecord[];
  amount: number;
  paymentMode: Exclude<PaymentMode, 'Pending'>;
  transactionRef?: string;
  date: string;
  idempotencyKey?: string;
}): { remainingBeforePaise: number; paymentPaise: number } {
  if (isCancelledInvoice(params.invoice)) {
    throw new Error(`Cannot collect payment against cancelled invoice ${params.invoice.invoiceNumber}.`);
  }

  if (
    params.idempotencyKey &&
    params.existingPayments.some((p) => p.idempotencyKey === params.idempotencyKey)
  ) {
    throw new Error('Duplicate payment submission blocked by idempotency key.');
  }

  const paymentPaise = toPaise(params.amount);
  if (paymentPaise <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }

  const cleanRef = params.transactionRef?.trim().toLowerCase();
  if (cleanRef) {
    const refDup = params.existingPayments.find(
      (p) =>
        isSuccessfulPayment(p) &&
        p.invoiceId === params.invoice.id &&
        (p.transactionRef || '').trim().toLowerCase() === cleanRef
    );
    if (refDup) {
      throw new Error(
        `Duplicate transaction reference "${params.transactionRef}" already recorded on ${params.invoice.invoiceNumber}.`
      );
    }
  }

  const paidPaise = getInvoicePaidPaise(params.invoice, params.existingPayments);
  const grandTotalPaise = toPaise(params.invoice.grandTotal);
  const remainingBeforePaise = Math.max(0, grandTotalPaise - paidPaise);
  if (remainingBeforePaise <= 0) {
    throw new Error(`Invoice ${params.invoice.invoiceNumber} is already fully paid.`);
  }
  if (paymentPaise > remainingBeforePaise) {
    throw new Error(
      `Payment exceeds outstanding invoice balance (${remainingBeforePaise / 100} INR remaining).`
    );
  }

  return { remainingBeforePaise, paymentPaise };
}

export function createReceivableFollowUp(params: {
  actor: AuthUser;
  invoice: Invoice;
  payments: PaymentRecord[];
  channel: ReceivableFollowUpChannel;
  outcome: string;
  promisedPayDate?: string;
  notes: string;
  existingFollowUps: ReceivableFollowUpRecord[];
  idempotencyKey?: string;
}): ReceivableFollowUpRecord {
  const actor = getActorIdentity(params.actor);
  if (
    actor.role !== 'Admin' &&
    actor.role !== 'Accountant' &&
    actor.role !== 'Receptionist'
  ) {
    throw new Error('Only Receptionist, Accountant, or Admin can log receivable follow-ups.');
  }

  const branchId = assertBranchPermission(params.actor, resolveRecordBranchId(params.invoice.branchId));
  if (isCancelledInvoice(params.invoice)) {
    throw new Error('Cannot record follow-up for a cancelled invoice.');
  }

  if (params.idempotencyKey) {
    const dup = params.existingFollowUps.find((f) => f.idempotencyKey === params.idempotencyKey);
    if (dup) return dup;
  }

  const outstandingPaise = Math.max(
    0,
    toPaise(params.invoice.grandTotal) - getInvoicePaidPaise(params.invoice, params.payments)
  );
  if (outstandingPaise <= 0) {
    throw new Error(`Invoice ${params.invoice.invoiceNumber} has no remaining balance.`);
  }

  const cleanOutcome = params.outcome.trim();
  const cleanNotes = params.notes.trim();
  if (cleanOutcome.length < 3 || cleanNotes.length < 3) {
    throw new Error('Follow-up outcome and notes are required.');
  }
  assertZeroClinicalPiiInFinanceNotes(cleanOutcome, 'Follow-up outcome');
  assertZeroClinicalPiiInFinanceNotes(cleanNotes, 'Follow-up notes');

  const now = new Date().toISOString();
  const followUpCode = buildNextFinanceCode(
    'RFU',
    params.existingFollowUps.map((f) => f.followUpCode),
    now.slice(0, 4)
  );

  return {
    id: params.idempotencyKey
      ? `rfu_${sanitizeDeterministicKey(params.idempotencyKey)}`
      : `rfu_${followUpCode.toLowerCase()}_${Date.now().toString(36)}`,
    followUpCode,
    branchId,
    invoiceId: params.invoice.id,
    invoiceNumber: params.invoice.invoiceNumber,
    patientId: params.invoice.patientId,
    outstandingAtFollowUpPaise: outstandingPaise,
    channel: params.channel,
    outcome: cleanOutcome,
    promisedPayDate: params.promisedPayDate?.slice(0, 10) || undefined,
    notes: cleanNotes,
    recordedByUid: actor.uid,
    recordedByName: actor.name,
    recordedByRole: actor.role,
    recordedAt: now,
    idempotencyKey: params.idempotencyKey,
  };
}

export function computeBranchSupplierPayables(params: {
  suppliers: Supplier[];
  purchases: PurchaseOrder[];
  purchaseInvoices: PurchaseInvoice[];
  purchaseReturns: PurchaseReturn[];
  supplierPayments: SupplierPayment[];
  expenses: Expense[];
  branchId?: string | 'ALL';
}): SupplierPayableSummary[] {
  const summaries: SupplierPayableSummary[] = [];

  for (const supplier of params.suppliers) {
    const supplierBranch = resolveRecordBranchId((supplier as { branchId?: string }).branchId);
    if (params.branchId && params.branchId !== 'ALL' && supplierBranch !== params.branchId) {
      continue;
    }

    const supPurchases = params.purchases.filter(
      (p) =>
        p.supplierId === supplier.id &&
        p.status !== 'Cancelled' &&
        (!params.branchId ||
          params.branchId === 'ALL' ||
          resolveRecordBranchId(p.branchId) === params.branchId)
    );
    const supInvoices = params.purchaseInvoices.filter((pi) => pi.supplierId === supplier.id);
    const supReturns = params.purchaseReturns.filter(
      (pr) => pr.supplierId === supplier.id && pr.status === 'Approved'
    );
    const supPayments = params.supplierPayments.filter(
      (sp) =>
        sp.supplierId === supplier.id &&
        (!params.branchId ||
          params.branchId === 'ALL' ||
          resolveRecordBranchId(sp.branchId || supplierBranch) === params.branchId)
    );
    const supProcurementExpenses = params.expenses.filter((e) => {
      if ((e.status || 'Approved') !== 'Approved') return false;
      if (
        params.branchId &&
        params.branchId !== 'ALL' &&
        resolveRecordBranchId(e.branchId) !== params.branchId
      ) {
        return false;
      }
      const ext = e as Expense & { linkedSupplierId?: string };
      return ext.linkedSupplierId === supplier.id || e.vendorPayee === supplier.name;
    });

    const totalPurchasesPaise = supPurchases.reduce(
      (sum, p) => sum + (typeof p.totalPaise === 'number' ? p.totalPaise : toPaise(p.totalAmount)),
      0
    );
    const totalInvoicedPaise = sumPaise(supInvoices.map((pi) => pi.grandTotal));
    const approvedReturnsCreditPaise = sumPaise(supReturns.map((pr) => pr.creditAmount));
    const totalPaidPaise = sumPaise(supPayments.map((sp) => sp.amount));
    const procurementExpensesPaise = sumPaise(supProcurementExpenses.map((e) => e.amount));

    // Use supported invoice outstanding if purchaseInvoices exist; else derive from supported purchases/balanceDue
    const openInvoicesOutstandingPaise = sumPaise(
      supInvoices.map((pi) => Math.max(0, pi.outstandingAmount))
    );
    const supportedBasePayable =
      supInvoices.length > 0
        ? Math.max(0, openInvoicesOutstandingPaise - approvedReturnsCreditPaise)
        : Math.max(
            0,
            toPaise(supplier.balanceDue) > 0
              ? toPaise(supplier.balanceDue)
              : totalPurchasesPaise - approvedReturnsCreditPaise - totalPaidPaise
          );

    summaries.push({
      supplierId: supplier.id,
      supplierName: supplier.name,
      branchId: supplierBranch,
      totalPurchasesPaise,
      totalInvoicedPaise,
      approvedReturnsCreditPaise,
      totalPaidPaise,
      procurementExpensesPaise,
      outstandingPayablePaise: supportedBasePayable,
      openInvoicesCount: supInvoices.filter((pi) => toPaise(pi.outstandingAmount) > 0).length,
      unverifiedPaymentsCount: supPayments.filter(
        (sp) => !sp.verificationStatus || sp.verificationStatus === 'Recorded'
      ).length,
    });
  }

  return summaries.sort((a, b) => b.outstandingPayablePaise - a.outstandingPayablePaise);
}

export function validateNoDuplicateSupplierPayment(params: {
  supplierId: string;
  amount: number;
  paymentMethod: SupplierPayment['paymentMethod'];
  paymentRef?: string;
  date: string;
  existingSupplierPayments: SupplierPayment[];
  purchaseInvoice?: PurchaseInvoice;
  idempotencyKey?: string;
}): { paymentPaise: number } {
  const paymentPaise = toPaise(params.amount);
  if (paymentPaise <= 0) {
    throw new Error('Supplier payment amount must be greater than zero.');
  }

  if (
    params.idempotencyKey &&
    params.existingSupplierPayments.some((sp) => sp.idempotencyKey === params.idempotencyKey)
  ) {
    throw new Error('Duplicate supplier payment submission blocked by idempotency key.');
  }

  const cleanRef = params.paymentRef?.trim().toLowerCase();
  if (cleanRef) {
    const dupRef = params.existingSupplierPayments.find(
      (sp) =>
        sp.supplierId === params.supplierId &&
        (sp.paymentRef || '').trim().toLowerCase() === cleanRef &&
        toPaise(sp.amount) === paymentPaise &&
        sp.date.slice(0, 10) === params.date.slice(0, 10)
    );
    if (dupRef) {
      throw new Error(
        `Duplicate supplier payment reference "${params.paymentRef}" already recorded on ${params.date}.`
      );
    }
  }

  if (params.purchaseInvoice) {
    const invOutstandingPaise = toPaise(params.purchaseInvoice.outstandingAmount);
    if (invOutstandingPaise <= 0) {
      throw new Error(`Purchase invoice ${params.purchaseInvoice.invoiceNumber} is already settled.`);
    }
    if (paymentPaise > invOutstandingPaise) {
      throw new Error(
        `Payment exceeds purchase invoice ${params.purchaseInvoice.invoiceNumber} outstanding balance.`
      );
    }
  }

  return { paymentPaise };
}

export function createFinancialAdjustment(params: {
  actor: AuthUser;
  branchId: string;
  targetType: FinancialAdjustmentTargetType;
  targetId: string;
  targetReference: string;
  actionType: FinancialAdjustmentActionType;
  amountDeltaPaise: number;
  reason: string;
  supportingReference?: string;
  requestedByUid?: string;
  requestedByName?: string;
  requestedByRole?: StaffRole;
  existingAdjustments: FinancialAdjustmentRecord[];
  idempotencyKey?: string;
}): FinancialAdjustmentRecord {
  const actor = getActorIdentity(params.actor);
  if (!isAccountantOrAdminRole(actor.role)) {
    throw new Error('Only Accountant or Admin can authorize append-only financial adjustments.');
  }
  const branchId = assertBranchPermission(params.actor, params.branchId);

  if (params.idempotencyKey) {
    const dup = params.existingAdjustments.find(
      (a) => a.idempotencyKey === params.idempotencyKey
    );
    if (dup) return dup;
  }

  const reason = params.reason.trim();
  if (reason.length < 10) {
    throw new Error(
      'Authorized financial adjustment reason must be at least 10 characters.'
    );
  }
  assertZeroClinicalPiiInFinanceNotes(reason, 'Adjustment reason');

  if (!params.targetId.trim() || !params.targetReference.trim()) {
    throw new Error('Target financial record ID and reference are required.');
  }

  const deltaPaise = Math.round(params.amountDeltaPaise);
  if (!Number.isFinite(deltaPaise)) {
    throw new Error('Invalid integer paise delta amount.');
  }
  if (
    params.actionType !== 'Variance Clearance Note' &&
    deltaPaise === 0
  ) {
    throw new Error('Adjustment delta amount cannot be zero for monetary correction entries.');
  }

  const requesterUid = params.requestedByUid || actor.uid;
  const requesterName = params.requestedByName || actor.name;
  const requesterRole = params.requestedByRole || actor.role;

  // Enforce separation of duties when another requester submitted the adjustment request
  if (params.requestedByUid && params.requestedByUid === actor.uid && requesterRole !== 'Admin') {
    throw new Error(
      'Separation of duties: non-Admin staff cannot approve their own adjustment request.'
    );
  }

  const now = new Date().toISOString();
  const adjustmentCode = buildNextFinanceCode(
    'ADJ',
    params.existingAdjustments.map((a) => a.adjustmentCode),
    now.slice(0, 4)
  );

  return {
    id: params.idempotencyKey
      ? `adj_${sanitizeDeterministicKey(params.idempotencyKey)}`
      : `adj_${adjustmentCode.toLowerCase()}_${Date.now().toString(36)}`,
    adjustmentCode,
    branchId,
    targetType: params.targetType,
    targetId: params.targetId.trim(),
    targetReference: params.targetReference.trim(),
    actionType: params.actionType,
    amountDeltaPaise: deltaPaise,
    reason,
    supportingReference: params.supportingReference?.trim() || undefined,
    preservesOriginalRecordNotice: true,
    requestedByUid: requesterUid,
    requestedByName: requesterName,
    requestedByRole: requesterRole,
    approvedByUid: actor.uid,
    approvedByName: actor.name,
    approvedByRole: actor.role,
    createdAt: now,
    idempotencyKey: params.idempotencyKey,
  };
}

export function computeFinancialOperationsReport(params: {
  branchId?: string | 'ALL';
  startDate?: string;
  endDate?: string;
  invoices: Invoice[];
  payments: PaymentRecord[];
  refunds: BillingRefund[];
  expenses: Expense[];
  salaryPayments: SalaryPayment[];
  suppliers: Supplier[];
  purchases: PurchaseOrder[];
  purchaseInvoices: PurchaseInvoice[];
  purchaseReturns: PurchaseReturn[];
  supplierPayments: SupplierPayment[];
  procurementOrders?: PurchaseOrder[];
  cashSessions: CashRegisterSession[];
}): FinancialOperationsReportSummary {
  const branchScope = params.branchId && params.branchId !== 'ALL' ? params.branchId : 'ALL';
  const matchesBranch = (recBranchId?: string) =>
    branchScope === 'ALL' || resolveRecordBranchId(recBranchId) === branchScope;
  const matchesDate = (dateStr?: string) =>
    !params.startDate && !params.endDate
      ? true
      : isDateInRange(dateStr, params.startDate, params.endDate);

  const cancelledIds = new Set(
    params.invoices.filter((i) => isCancelledInvoice(i)).map((i) => i.id)
  );

  const collectionsByMethodPaise: Record<PaymentReconciliationMethod, number> = {
    Cash: 0,
    UPI: 0,
    Card: 0,
    'Bank Transfer': 0,
    Other: 0,
  };

  const monthMap = new Map<string, MonthlyFinancialTrendPoint>();
  const ensureMonth = (monthKey: string): MonthlyFinancialTrendPoint => {
    const existing = monthMap.get(monthKey);
    if (existing) return existing;
    const created: MonthlyFinancialTrendPoint = {
      monthKey,
      grossCollectionsPaise: 0,
      approvedRefundsPaise: 0,
      netCollectionsPaise: 0,
      approvedExpensesPaise: 0,
      netCashVariancePaise: 0,
    };
    monthMap.set(monthKey, created);
    return created;
  };

  let grossCollectionsPaise = 0;
  const seenPayIds = new Set<string>();
  for (const pay of params.payments) {
    if (seenPayIds.has(pay.id)) continue;
    seenPayIds.add(pay.id);
    if (!isSuccessfulPayment(pay)) continue;
    if (cancelledIds.has(pay.invoiceId)) continue;
    if (!matchesBranch(pay.branchId)) continue;
    const pDate = (pay.date || pay.timestamp || '').slice(0, 10);
    if (!matchesDate(pDate)) continue;

    const amt = toPaise(pay.amount);
    const method = normalizeReconciliationMethod(pay.paymentMode);
    collectionsByMethodPaise[method] += amt;
    grossCollectionsPaise += amt;

    if (/^\d{4}-\d{2}/.test(pDate)) {
      const m = ensureMonth(pDate.slice(0, 7));
      m.grossCollectionsPaise += amt;
      m.netCollectionsPaise += amt;
    }
  }

  let approvedRefundsPaise = 0;
  for (const ref of params.refunds) {
    if (ref.status !== 'Approved') continue;
    if (!matchesBranch(ref.branchId)) continue;
    if (!matchesDate(ref.date)) continue;
    const amt = toPaise(ref.amount);
    approvedRefundsPaise += amt;
    if (/^\d{4}-\d{2}/.test(ref.date)) {
      const m = ensureMonth(ref.date.slice(0, 7));
      m.approvedRefundsPaise += amt;
      m.netCollectionsPaise -= amt;
    }
  }

  let totalDiscountsPaise = 0;
  for (const inv of params.invoices) {
    if (isCancelledInvoice(inv)) continue;
    if (!matchesBranch(inv.branchId)) continue;
    if (!matchesDate(inv.date)) continue;
    totalDiscountsPaise += toPaise(inv.discountAmount ?? 0);
  }

  let dailyCashSurplusPaise = 0;
  let dailyCashShortagePaise = 0;
  let netCashVariancePaise = 0;
  let openCashSessionsCount = 0;
  let pendingVarianceReviewCount = 0;

  for (const sess of params.cashSessions) {
    if (!matchesBranch(sess.branchId)) continue;
    if (!matchesDate(sess.sessionDate)) continue;
    if (sess.status === 'Open') openCashSessionsCount += 1;
    if (sess.status === 'Pending Review') pendingVarianceReviewCount += 1;

    if (typeof sess.variancePaise === 'number') {
      netCashVariancePaise += sess.variancePaise;
      if (sess.variancePaise > 0) dailyCashSurplusPaise += sess.variancePaise;
      else if (sess.variancePaise < 0) dailyCashShortagePaise += Math.abs(sess.variancePaise);

      if (/^\d{4}-\d{2}/.test(sess.sessionDate)) {
        const m = ensureMonth(sess.sessionDate.slice(0, 7));
        m.netCashVariancePaise += sess.variancePaise;
      }
    }
  }

  const receivables = computeBranchReceivables({
    invoices: params.invoices,
    payments: params.payments,
    followUps: [],
    branchId: branchScope,
    startDate: params.startDate,
    endDate: params.endDate,
  });
  const outstandingReceivablesPaise = receivables.reduce(
    (sum, r) => sum + r.outstandingPaise,
    0
  );

  const payables = computeBranchSupplierPayables({
    suppliers: params.suppliers,
    purchases: params.purchases,
    purchaseInvoices: params.purchaseInvoices,
    purchaseReturns: params.purchaseReturns,
    supplierPayments: params.supplierPayments,
    expenses: params.expenses,
    branchId: branchScope,
  });
  const supplierPayablesPaise = payables.reduce(
    (sum, s) => sum + s.outstandingPayablePaise,
    0
  );

  const supplierPaymentsMadePaise = params.supplierPayments
    .filter((sp) => matchesBranch(sp.branchId) && matchesDate(sp.date))
    .reduce((sum, sp) => sum + toPaise(sp.amount), 0);

  const approvedPurchaseReturnsPaise = params.purchaseReturns
    .filter((pr) => pr.status === 'Approved' && matchesDate(pr.date))
    .reduce((sum, pr) => sum + toPaise(pr.creditAmount), 0);

  let approvedExpensesPaise = 0;
  for (const exp of params.expenses) {
    if ((exp.status || 'Approved') !== 'Approved') continue;
    if (!matchesBranch(exp.branchId)) continue;
    if (!matchesDate(exp.date)) continue;
    const amt = toPaise(exp.amount);
    approvedExpensesPaise += amt;
    if (/^\d{4}-\d{2}/.test(exp.date)) {
      const m = ensureMonth(exp.date.slice(0, 7));
      m.approvedExpensesPaise += amt;
    }
  }

  const paidPayrollPaise = params.salaryPayments
    .filter(
      (sal) =>
        sal.paymentStatus === 'Paid' &&
        matchesBranch((sal as { branchId?: string }).branchId) &&
        matchesDate(sal.paymentDate)
    )
    .reduce((sum, sal) => sum + toPaise(sal.netAmount), 0);

  const procurementPoCommittedPaise = (params.procurementOrders || params.purchases)
    .filter(
      (po) =>
        po.status !== 'Cancelled' &&
        matchesBranch(po.branchId) &&
        matchesDate(po.date)
    )
    .reduce(
      (sum, po) => sum + (typeof po.totalPaise === 'number' ? po.totalPaise : toPaise(po.totalAmount)),
      0
    );

  const monthlyTrends = Array.from(monthMap.values()).sort((a, b) =>
    a.monthKey.localeCompare(b.monthKey)
  );

  return {
    branchScope,
    startDate: params.startDate,
    endDate: params.endDate,
    collectionsByMethodPaise,
    grossCollectionsPaise,
    approvedRefundsPaise,
    totalDiscountsPaise,
    netCollectionsPaise: grossCollectionsPaise - approvedRefundsPaise,
    dailyCashSurplusPaise,
    dailyCashShortagePaise,
    netCashVariancePaise,
    openCashSessionsCount,
    pendingVarianceReviewCount,
    outstandingReceivablesPaise,
    openReceivableInvoicesCount: receivables.length,
    supplierPayablesPaise,
    supplierPaymentsMadePaise,
    approvedPurchaseReturnsPaise,
    approvedExpensesPaise,
    paidPayrollPaise,
    procurementPoCommittedPaise,
    monthlyTrends,
    isProfitStatement: false,
  };
}

export function buildDoctorConsultationBillingSummary(params: {
  doctorName?: string;
  branchId?: string | 'ALL';
  startDate?: string;
  endDate?: string;
  invoices: Invoice[];
}): {
  consultationInvoicesCount: number;
  billedConsultationPaise: number;
  paidConsultationPaise: number;
  pendingConsultationPaise: number;
} {
  let count = 0;
  let billed = 0;
  let paid = 0;
  let pending = 0;

  for (const inv of params.invoices) {
    if (isCancelledInvoice(inv)) continue;
    if (
      params.branchId &&
      params.branchId !== 'ALL' &&
      resolveRecordBranchId(inv.branchId) !== params.branchId
    ) {
      continue;
    }
    if ((params.startDate || params.endDate) && !isDateInRange(inv.date, params.startDate, params.endDate)) {
      continue;
    }
    const feePaise = toPaise(inv.consultationFee);
    if (feePaise <= 0) continue;
    if (params.doctorName && inv.doctorName && inv.doctorName !== params.doctorName) {
      continue;
    }
    count += 1;
    billed += feePaise;
    if (inv.paymentStatus === 'Paid') paid += feePaise;
    else if (inv.paymentStatus === 'Partial') {
      const ratio = toPaise(inv.grandTotal) > 0 ? toPaise(inv.paidAmount) / toPaise(inv.grandTotal) : 0;
      const p = Math.round(feePaise * Math.min(1, Math.max(0, ratio)));
      paid += p;
      pending += feePaise - p;
    } else {
      pending += feePaise;
    }
  }

  return {
    consultationInvoicesCount: count,
    billedConsultationPaise: billed,
    paidConsultationPaise: paid,
    pendingConsultationPaise: pending,
  };
}

export function buildPharmacistBillingSummary(params: {
  branchId?: string | 'ALL';
  startDate?: string;
  endDate?: string;
  invoices: Invoice[];
  payments: PaymentRecord[];
}): {
  pharmacyInvoicesCount: number;
  pharmacyCollectedPaise: number;
  pharmacyPendingPaise: number;
} {
  const pharmacyTypes = new Set<Invoice['type']>(['medicine_only', 'both']);
  const pharmacyInvoiceIds = new Set<string>();
  let pharmacyInvoicesCount = 0;
  let pharmacyPendingPaise = 0;

  for (const inv of params.invoices) {
    if (isCancelledInvoice(inv)) continue;
    if (!pharmacyTypes.has(inv.type) && inv.items.length === 0) continue;
    if (
      params.branchId &&
      params.branchId !== 'ALL' &&
      resolveRecordBranchId(inv.branchId) !== params.branchId
    ) {
      continue;
    }
    if ((params.startDate || params.endDate) && !isDateInRange(inv.date, params.startDate, params.endDate)) {
      continue;
    }
    pharmacyInvoicesCount += 1;
    pharmacyInvoiceIds.add(inv.id);
    const total = toPaise(inv.grandTotal);
    const paid = getInvoicePaidPaise(inv, params.payments);
    pharmacyPendingPaise += Math.max(0, total - paid);
  }

  let pharmacyCollectedPaise = 0;
  for (const pay of params.payments) {
    if (!isSuccessfulPayment(pay)) continue;
    if (!pharmacyInvoiceIds.has(pay.invoiceId)) continue;
    if (
      params.branchId &&
      params.branchId !== 'ALL' &&
      resolveRecordBranchId(pay.branchId) !== params.branchId
    ) {
      continue;
    }
    const pDate = (pay.date || pay.timestamp || '').slice(0, 10);
    if ((params.startDate || params.endDate) && !isDateInRange(pDate, params.startDate, params.endDate)) {
      continue;
    }
    pharmacyCollectedPaise += toPaise(pay.amount);
  }

  return {
    pharmacyInvoicesCount,
    pharmacyCollectedPaise,
    pharmacyPendingPaise,
  };
}
