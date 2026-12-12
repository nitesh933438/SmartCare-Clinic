import React, { useMemo, useState } from 'react';
import {
  Landmark,
  Banknote,
  ArrowRightLeft,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Plus,
  Download,
  FileSpreadsheet,
  Truck,
  Receipt,
  ShieldCheck,
  History,
  Info,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  CashRegisterSession,
  FinancialAdjustmentActionType,
  FinancialAdjustmentTargetType,
  PaymentMode,
  PaymentReconciliationMethod,
  PaymentReconciliationRecord,
  ReceivableFollowUpChannel,
  ReconciliationExceptionType,
  SupplierPayment,
} from '../types/clinic';
import {
  RECONCILIATION_METHODS,
  buildDoctorConsultationBillingSummary,
  buildPharmacistBillingSummary,
  buildSystemMethodLedgerPaise,
} from '../lib/financialOperations';
import { formatPaiseINR, fromPaise, toPaise } from '../lib/financeMath';
import { canStaffAccessBranch } from '../lib/branchIsolation';
import { INSURANCE_ACCOUNTING_SEPARATION_NOTICE } from '../lib/insuranceClaims';

type FinOpsTab =
  | 'cash'
  | 'reconciliation'
  | 'receivables'
  | 'payables'
  | 'reports'
  | 'adjustments';

export const FinancialOperationsPage: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    branches,
    activeBranchId,
    staff,
    invoices,
    payments,
    refunds,
    expenses,
    purchaseInvoices,
    supplierPayments,
    auditLogs,
    cashRegisterSessions,
    paymentReconciliations,
    receivableFollowUps,
    financialAdjustments,
    insuranceClaims,
    insuranceSettlements,
    canPerform,
    openCashSession,
    depositCashSession,
    handoverCashSession,
    closeCashSession,
    reviewCashSessionVariance,
    createPaymentReconciliation,
    resolvePaymentReconciliationException,
    finalizePaymentReconciliation,
    collectReceivablePayment,
    recordReceivableFollowUp,
    recordSupplierReconciliationPayment,
    recordFinancialAdjustment,
    getFinancialOperationsReport,
    getBranchReceivablesSummary,
    getBranchSupplierPayablesSummary,
    getClinicToday,
  } = useData();

  const role = currentUser?.role;
  const isDoctor = role === 'Doctor';
  const isPharmacist = role === 'Pharmacist';
  const isReceptionist = role === 'Receptionist';
  const isAccountantOrAdmin = role === 'Admin' || role === 'Accountant';
  const canExport = canPerform('financialOperations', 'export');

  const accessibleBranches = useMemo(
    () =>
      branches.filter((b) =>
        currentUser
          ? canStaffAccessBranch(
              {
                role: currentUser.role,
                branchId: currentUser.branchId,
                branchIds: currentUser.branchIds,
              },
              b.id
            )
          : false
      ),
    [branches, currentUser]
  );

  const [selectedBranchId, setSelectedBranchId] = useState<string>(
    activeBranchId || accessibleBranches[0]?.id || 'branch-main'
  );
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [activeTab, setActiveTab] = useState<FinOpsTab>(isDoctor ? 'reports' : 'cash');

  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  // Modals / Inline Forms State
  const [showOpenCashModal, setShowOpenCashModal] = useState(false);
  const [openRegisterName, setOpenRegisterName] = useState('Main Reception Counter 1');
  const [openOpeningBalanceInr, setOpenOpeningBalanceInr] = useState('5000');
  const [openThresholdInr, setOpenThresholdInr] = useState('50');

  const [depositTarget, setDepositTarget] = useState<CashRegisterSession | null>(null);
  const [depositAmountInr, setDepositAmountInr] = useState('');
  const [depositRef, setDepositRef] = useState('');
  const [depositBankLabel, setDepositBankLabel] = useState('SmartCare Operating Account');
  const [depositNotes, setDepositNotes] = useState('');

  const [handoverTarget, setHandoverTarget] = useState<CashRegisterSession | null>(null);
  const [handoverIncomingStaffId, setHandoverIncomingStaffId] = useState('');
  const [handoverCountedInr, setHandoverCountedInr] = useState('');
  const [handoverNotes, setHandoverNotes] = useState('');

  const [closeTarget, setCloseTarget] = useState<CashRegisterSession | null>(null);
  const [closeCountedInr, setCloseCountedInr] = useState('');
  const [closeVarianceExplanation, setCloseVarianceExplanation] = useState('');

  const [reviewTarget, setReviewTarget] = useState<CashRegisterSession | null>(null);
  const [reviewDecision, setReviewDecision] = useState<'Reviewed - Approved' | 'Reviewed - Flagged'>(
    'Reviewed - Approved'
  );
  const [reviewNotes, setReviewNotes] = useState('');

  // Reconciliation state
  const today = getClinicToday();
  const [recPeriodStart, setRecPeriodStart] = useState(today);
  const [recPeriodEnd, setRecPeriodEnd] = useState(today);
  const [recMethod, setRecMethod] = useState<PaymentReconciliationMethod>('UPI');
  const [recEnteredSettlementInr, setRecEnteredSettlementInr] = useState('0');
  const [recSettlementRef, setRecSettlementRef] = useState('');
  const [recNotes, setRecNotes] = useState('');
  const [recExceptionType, setRecExceptionType] = useState<ReconciliationExceptionType | ''>('');
  const [recExceptionNotes, setRecExceptionNotes] = useState('');
  const [resolveTarget, setResolveTarget] = useState<{
    record: PaymentReconciliationRecord;
    exceptionId: string;
  } | null>(null);
  const [resolveStatus, setResolveStatus] = useState<'Resolved' | 'Escalated'>('Resolved');
  const [resolveNotes, setResolveNotes] = useState('');

  // Receivable collection & follow-up modals
  const [collectInvoiceId, setCollectInvoiceId] = useState<string | null>(null);
  const [collectAmountInr, setCollectAmountInr] = useState('');
  const [collectMode, setCollectMode] = useState<Exclude<PaymentMode, 'Pending'>>('Cash');
  const [collectRef, setCollectRef] = useState('');
  const [collectNotes, setCollectNotes] = useState('');

  const [followUpInvoiceId, setFollowUpInvoiceId] = useState<string | null>(null);
  const [followUpChannel, setFollowUpChannel] = useState<ReceivableFollowUpChannel>('Phone Call');
  const [followUpOutcome, setFollowUpOutcome] = useState('');
  const [followUpPromisedDate, setFollowUpPromisedDate] = useState('');
  const [followUpNotes, setFollowUpNotes] = useState('');

  // Supplier payment modal
  const [supplierPayId, setSupplierPayId] = useState<string | null>(null);
  const [supplierPayAmountInr, setSupplierPayAmountInr] = useState('');
  const [supplierPayMethod, setSupplierPayMethod] =
    useState<SupplierPayment['paymentMethod']>('Bank Transfer');
  const [supplierPayRef, setSupplierPayRef] = useState('');
  const [supplierRecRef, setSupplierRecRef] = useState('');
  const [supplierPayPinvId, setSupplierPayPinvId] = useState('');
  const [supplierPayNotes, setSupplierPayNotes] = useState('');

  // Adjustment modal
  const [adjTargetType, setAdjTargetType] = useState<FinancialAdjustmentTargetType>('Invoice');
  const [adjTargetId, setAdjTargetId] = useState('');
  const [adjTargetRef, setAdjTargetRef] = useState('');
  const [adjActionType, setAdjActionType] =
    useState<FinancialAdjustmentActionType>('Correction Entry');
  const [adjDeltaInr, setAdjDeltaInr] = useState('0');
  const [adjReason, setAdjReason] = useState('');
  const [adjSupportingRef, setAdjSupportingRef] = useState('');

  const effectiveBranch =
    selectedBranchId === 'ALL' && !isAccountantOrAdmin
      ? accessibleBranches[0]?.id || 'branch-main'
      : selectedBranchId;

  const reportSummary = useMemo(
    () =>
      getFinancialOperationsReport({
        branchId: effectiveBranch,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      }),
    [getFinancialOperationsReport, effectiveBranch, startDate, endDate]
  );

  const receivables = useMemo(
    () =>
      getBranchReceivablesSummary({
        branchId: effectiveBranch,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      }),
    [getBranchReceivablesSummary, effectiveBranch, startDate, endDate]
  );

  const supplierPayables = useMemo(
    () => getBranchSupplierPayablesSummary({ branchId: effectiveBranch }),
    [getBranchSupplierPayablesSummary, effectiveBranch]
  );

  const doctorSummary = useMemo(
    () =>
      isDoctor
        ? buildDoctorConsultationBillingSummary({
            doctorName: currentUser?.name,
            branchId: effectiveBranch,
            startDate: startDate || undefined,
            endDate: endDate || undefined,
            invoices,
          })
        : null,
    [isDoctor, currentUser?.name, effectiveBranch, startDate, endDate, invoices]
  );

  const pharmacistSummary = useMemo(
    () =>
      isPharmacist
        ? buildPharmacistBillingSummary({
            branchId: effectiveBranch,
            startDate: startDate || undefined,
            endDate: endDate || undefined,
            invoices,
            payments,
          })
        : null,
    [isPharmacist, effectiveBranch, startDate, endDate, invoices, payments]
  );

  const filteredCashSessions = useMemo(
    () =>
      cashRegisterSessions.filter((s) => {
        if (effectiveBranch !== 'ALL' && s.branchId !== effectiveBranch) return false;
        if (startDate && s.sessionDate < startDate) return false;
        if (endDate && s.sessionDate > endDate) return false;
        return true;
      }),
    [cashRegisterSessions, effectiveBranch, startDate, endDate]
  );

  const filteredReconciliations = useMemo(
    () =>
      paymentReconciliations.filter((r) => {
        if (effectiveBranch !== 'ALL' && r.branchId !== effectiveBranch) return false;
        if (startDate && r.reconciliationDate < startDate) return false;
        if (endDate && r.reconciliationDate > endDate) return false;
        return true;
      }),
    [paymentReconciliations, effectiveBranch, startDate, endDate]
  );

  const filteredAdjustments = useMemo(
    () =>
      financialAdjustments.filter((a) => {
        if (effectiveBranch !== 'ALL' && a.branchId !== effectiveBranch) return false;
        if (startDate && a.createdAt.slice(0, 10) < startDate) return false;
        if (endDate && a.createdAt.slice(0, 10) > endDate) return false;
        return true;
      }),
    [financialAdjustments, effectiveBranch, startDate, endDate]
  );

  const canViewInsuranceOps = isAccountantOrAdmin && canPerform('insuranceClaims', 'view');

  const filteredInsuranceSettlements = useMemo(
    () =>
      canViewInsuranceOps
        ? insuranceSettlements.filter((s) => {
            if (effectiveBranch !== 'ALL' && s.branchId !== effectiveBranch) return false;
            if (startDate && s.settlementDate < startDate) return false;
            if (endDate && s.settlementDate > endDate) return false;
            return true;
          })
        : [],
    [canViewInsuranceOps, insuranceSettlements, effectiveBranch, startDate, endDate]
  );

  const insuranceReconciliationTotals = useMemo(() => {
    if (!canViewInsuranceOps) {
      return {
        approvedAdmissiblePaise: 0,
        reconciledRemittancePaise: 0,
        pendingReceivablePaise: 0,
        openReceivableClaimsCount: 0,
      };
    }
    const scopedClaims = insuranceClaims.filter((c) => {
      if (effectiveBranch !== 'ALL' && c.branchId !== effectiveBranch) return false;
      const refDate = (c.submittedDate || c.createdAt).slice(0, 10);
      if (startDate && refDate < startDate) return false;
      if (endDate && refDate > endDate) return false;
      return true;
    });
    const approvedAdmissiblePaise = scopedClaims.reduce((sum, c) => sum + c.approvedAmountPaise, 0);
    const reconciledRemittancePaise = filteredInsuranceSettlements.reduce(
      (sum, s) => sum + s.settlementAmountPaise,
      0
    );
    const pendingClaims = scopedClaims.filter(
      (c) =>
        (c.status === 'Approved' || c.status === 'Partially Approved') &&
        c.approvedAmountPaise > c.settledAmountPaise
    );
    const pendingReceivablePaise = pendingClaims.reduce(
      (sum, c) => sum + Math.max(0, c.approvedAmountPaise - c.settledAmountPaise),
      0
    );
    return {
      approvedAdmissiblePaise,
      reconciledRemittancePaise,
      pendingReceivablePaise,
      openReceivableClaimsCount: pendingClaims.length,
    };
  }, [canViewInsuranceOps, insuranceClaims, filteredInsuranceSettlements, effectiveBranch, startDate, endDate]);

  const liveMethodPreview = useMemo(() => {
    const branchToCheck =
      effectiveBranch === 'ALL' ? accessibleBranches[0]?.id || 'branch-main' : effectiveBranch;
    return buildSystemMethodLedgerPaise({
      branchId: branchToCheck,
      periodStart: recPeriodStart || today,
      periodEnd: recPeriodEnd || today,
      paymentMethod: recMethod,
      invoices,
      payments,
      refunds,
    });
  }, [
    effectiveBranch,
    accessibleBranches,
    recPeriodStart,
    recPeriodEnd,
    recMethod,
    today,
    invoices,
    payments,
    refunds,
  ]);

  const financeAuditLogs = useMemo(
    () =>
      auditLogs
        .filter((l) => l.module === 'FinancialOperations' || l.module === 'Billing' || l.module === 'Accounts')
        .slice(0, 25),
    [auditLogs]
  );

  const runAction = async (fn: () => Promise<unknown>, successMessage: string) => {
    setErrorBanner(null);
    setSuccessBanner(null);
    setIsBusy(true);
    try {
      await fn();
      setSuccessBanner(successMessage);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Operation failed.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleExportReportCsv = () => {
    if (!canExport) {
      setErrorBanner('Access denied: export permission required.');
      return;
    }
    const lines = [
      ['Metric', 'Amount (INR)', 'Notes'],
      ['Branch Scope', reportSummary.branchScope, 'Management summary only (not statutory profit)'],
      ['Gross Collections', fromPaise(reportSummary.grossCollectionsPaise).toFixed(2), ''],
      ['Approved Refunds', fromPaise(reportSummary.approvedRefundsPaise).toFixed(2), ''],
      ['Net Collections', fromPaise(reportSummary.netCollectionsPaise).toFixed(2), 'Collections minus refunds'],
      ['Total Invoice Discounts', fromPaise(reportSummary.totalDiscountsPaise).toFixed(2), ''],
      ['Cash Collections', fromPaise(reportSummary.collectionsByMethodPaise.Cash).toFixed(2), ''],
      ['UPI Collections', fromPaise(reportSummary.collectionsByMethodPaise.UPI).toFixed(2), ''],
      ['Card Collections', fromPaise(reportSummary.collectionsByMethodPaise.Card).toFixed(2), ''],
      ['Bank Transfer Collections', fromPaise(reportSummary.collectionsByMethodPaise['Bank Transfer']).toFixed(2), ''],
      ['Daily Cash Surplus', fromPaise(reportSummary.dailyCashSurplusPaise).toFixed(2), ''],
      ['Daily Cash Shortage', fromPaise(reportSummary.dailyCashShortagePaise).toFixed(2), ''],
      ['Net Cash Variance', fromPaise(reportSummary.netCashVariancePaise).toFixed(2), ''],
      ['Outstanding Receivables', fromPaise(reportSummary.outstandingReceivablesPaise).toFixed(2), `${reportSummary.openReceivableInvoicesCount} open invoices`],
      ['Supplier Payables', fromPaise(reportSummary.supplierPayablesPaise).toFixed(2), ''],
      ['Approved Operating Expenses', fromPaise(reportSummary.approvedExpensesPaise).toFixed(2), ''],
      ['Paid Payroll', fromPaise(reportSummary.paidPayrollPaise).toFixed(2), ''],
      ['Procurement PO Committed', fromPaise(reportSummary.procurementPoCommittedPaise).toFixed(2), ''],
    ];
    const csv = lines
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smartcare-financial-operations-${effectiveBranch}-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isDoctor && doctorSummary) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Landmark className="w-5 h-5 text-teal-600" />
              Consultation Billing Summary
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Role-scoped consultation billing totals · Cash registers, payroll, and supplier payables are restricted to Finance & Admin
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={effectiveBranch}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200"
            >
              {accessibleBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500">Consultation Invoices</div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums font-mono mt-1">
              {doctorSummary.consultationInvoicesCount}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500">Billed Consultation Fees</div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums font-mono mt-1">
              {formatPaiseINR(doctorSummary.billedConsultationPaise)}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500">Paid Consultation Fees</div>
            <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums font-mono mt-1">
              {formatPaiseINR(doctorSummary.paidConsultationPaise)}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500">Pending Consultation Fees</div>
            <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums font-mono mt-1">
              {formatPaiseINR(doctorSummary.pendingConsultationPaise)}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const availableTabs: Array<{ id: FinOpsTab; label: string; icon: React.ElementType }> = [
    { id: 'cash', label: 'Cash Register & Closing', icon: Banknote },
    ...(isAccountantOrAdmin
      ? [{ id: 'reconciliation' as FinOpsTab, label: 'Payment Reconciliation', icon: ArrowRightLeft }]
      : []),
    ...(isAccountantOrAdmin || isReceptionist || isPharmacist
      ? [{ id: 'receivables' as FinOpsTab, label: isPharmacist ? 'Pharmacy Billing & Receivables' : 'Receivables & Collections', icon: Receipt }]
      : []),
    ...(isAccountantOrAdmin
      ? [
          { id: 'payables' as FinOpsTab, label: 'Payables & Suppliers', icon: Truck },
          { id: 'reports' as FinOpsTab, label: 'Financial Reports', icon: FileSpreadsheet },
          { id: 'adjustments' as FinOpsTab, label: 'Adjustments & Audit Trail', icon: History },
        ]
      : []),
  ];

  const eligibleHandoverStaff = staff.filter(
    (st) =>
      st.employmentStatus === 'Active' &&
      st.status !== 'Inactive' &&
      (st.role === 'Receptionist' ||
        st.role === 'Pharmacist' ||
        st.role === 'Accountant' ||
        st.role === 'Admin') &&
      (st.uid || st.id) !== handoverTarget?.activeCashierUid
  );

  return (
    <div className="space-y-6">
      {/* Header & Global Branch / Date Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Landmark className="w-5 h-5 text-teal-600" />
            Financial Operations, Cash Management & Daily Reconciliation
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Branch-isolated cash registers · Manual settlement checks · Exact integer-paise accounting
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Branch Filter"
            value={effectiveBranch}
            onChange={(e) => setSelectedBranchId(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200"
          >
            {isAccountantOrAdmin && <option value="ALL">All Authorized Branches</option>}
            {accessibleBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <input
            aria-label="Start Date"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200"
          />
          <input
            aria-label="End Date"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200"
          />
          {canExport && isAccountantOrAdmin && (
            <button
              type="button"
              onClick={handleExportReportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-medium hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          )}
        </div>
      </div>

      {/* Integrity Notice */}
      <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
        <Info className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
        <span>
          Settlement checks rely strictly on authorized manual entry (no live bank/UPI gateway feeds). Collections represent cash/digital receipts net of approved refunds — not statutory profit. Closed cash registers and finalized reconciliations remain immutable.
        </span>
      </div>

      {errorBanner && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-between text-xs text-rose-700 dark:text-rose-300">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {errorBanner}
          </span>
          <button type="button" onClick={() => setErrorBanner(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {successBanner && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-300">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {successBanner}
          </span>
          <button type="button" onClick={() => setSuccessBanner(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">
            {isPharmacist && pharmacistSummary ? 'Pharmacy Collections' : 'Net Collections'}
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums font-mono mt-1">
            {isPharmacist && pharmacistSummary
              ? formatPaiseINR(pharmacistSummary.pharmacyCollectedPaise)
              : formatPaiseINR(reportSummary.netCollectionsPaise)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {isPharmacist && pharmacistSummary
              ? `${pharmacistSummary.pharmacyInvoicesCount} pharmacy invoices`
              : `Gross ${formatPaiseINR(reportSummary.grossCollectionsPaise)} · Refunds ${formatPaiseINR(reportSummary.approvedRefundsPaise)}`}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Outstanding Receivables</div>
          <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums font-mono mt-1">
            {isPharmacist && pharmacistSummary
              ? formatPaiseINR(pharmacistSummary.pharmacyPendingPaise)
              : formatPaiseINR(reportSummary.outstandingReceivablesPaise)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {reportSummary.openReceivableInvoicesCount} open unpaid/partial invoices
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Cash Sessions & Variance</div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums font-mono mt-1">
            {formatPaiseINR(reportSummary.netCashVariancePaise)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {reportSummary.openCashSessionsCount} open · {reportSummary.pendingVarianceReviewCount} pending variance review
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">
            {isAccountantOrAdmin ? 'Supplier Payables' : 'Open Cash Registers'}
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums font-mono mt-1">
            {isAccountantOrAdmin
              ? formatPaiseINR(reportSummary.supplierPayablesPaise)
              : reportSummary.openCashSessionsCount}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {isAccountantOrAdmin
              ? `Paid ${formatPaiseINR(reportSummary.supplierPaymentsMadePaise)} · Approved OPEX ${formatPaiseINR(reportSummary.approvedExpensesPaise)}`
              : 'Active drawers in selected branch'}
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {availableTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-teal-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: CASH REGISTER & CLOSING */}
      {activeTab === 'cash' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Branch Cash Register Sessions
            </h2>
            {canPerform('financialOperations', 'create') && (
              <button
                type="button"
                onClick={() => setShowOpenCashModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Open Cash Session
              </button>
            )}
          </div>

          {filteredCashSessions.length === 0 ? (
            <div className="p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
              No cash register sessions found for the selected branch and dates.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCashSessions.map((sess) => {
                const branchLabel =
                  branches.find((b) => b.id === sess.branchId)?.name || sess.branchId;
                return (
                  <div
                    key={sess.id}
                    className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                          <span className="font-mono">{sess.sessionCode}</span>
                          <span>·</span>
                          <span>{sess.registerName}</span>
                          {sess.immutableClosed && (
                            <span title="Immutable Closed Session" className="inline-flex">
                              <Lock className="w-3.5 h-3.5 text-slate-400" />
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {branchLabel} · Date: {sess.sessionDate} · Active Cashier: {sess.activeCashierName} · Status:{' '}
                          <span
                            className={
                              sess.status === 'Open'
                                ? 'text-teal-600 font-semibold'
                                : sess.status === 'Pending Review'
                                  ? 'text-amber-600 font-semibold'
                                  : 'text-slate-600 dark:text-slate-300 font-semibold'
                            }
                          >
                            {sess.status}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {sess.status === 'Open' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setDepositTarget(sess);
                                setDepositAmountInr('');
                                setDepositRef('');
                              }}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              Record Deposit
                            </button>
                            {canPerform('financialOperations', 'edit') && (
                              <button
                                type="button"
                                onClick={() => {
                                  setHandoverTarget(sess);
                                  setHandoverCountedInr(
                                    fromPaise(sess.expectedClosingPaise).toFixed(2)
                                  );
                                }}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                Handover
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setCloseTarget(sess);
                                setCloseCountedInr(
                                  fromPaise(sess.expectedClosingPaise).toFixed(2)
                                );
                                setCloseVarianceExplanation('');
                              }}
                              className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-medium hover:opacity-90 cursor-pointer"
                            >
                              Count & Close
                            </button>
                          </>
                        )}
                        {sess.status === 'Pending Review' &&
                          isAccountantOrAdmin &&
                          canPerform('financialOperations', 'approve') && (
                            <button
                              type="button"
                              onClick={() => {
                                setReviewTarget(sess);
                                setReviewDecision('Reviewed - Approved');
                                setReviewNotes('');
                              }}
                              className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-xs font-medium hover:bg-amber-700 cursor-pointer"
                            >
                              Review Variance
                            </button>
                          )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <div>
                        <span className="text-slate-400 block">Opening Cash</span>
                        <span className="font-mono tabular-nums font-medium">
                          {formatPaiseINR(sess.openingBalancePaise)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Cash Receipts</span>
                        <span className="font-mono tabular-nums font-medium text-emerald-600 dark:text-emerald-400">
                          +{formatPaiseINR(sess.cashReceiptsPaise)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Cash Refunds</span>
                        <span className="font-mono tabular-nums font-medium text-rose-600 dark:text-rose-400">
                          -{formatPaiseINR(sess.cashRefundsPaise)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Cash Expenses</span>
                        <span className="font-mono tabular-nums font-medium text-rose-600 dark:text-rose-400">
                          -{formatPaiseINR(sess.authorizedCashExpensesPaise)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Bank Deposits</span>
                        <span className="font-mono tabular-nums font-medium">
                          -{formatPaiseINR(sess.bankDepositsPaise)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Expected Closing</span>
                        <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                          {formatPaiseINR(sess.expectedClosingPaise)}
                        </span>
                      </div>
                    </div>

                    {typeof sess.countedClosingPaise === 'number' && (
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs flex flex-wrap gap-4 text-slate-600 dark:text-slate-300">
                        <span>
                          Physical Count:{' '}
                          <strong className="font-mono tabular-nums">
                            {formatPaiseINR(sess.countedClosingPaise)}
                          </strong>
                        </span>
                        <span>
                          Variance:{' '}
                          <strong
                            className={`font-mono tabular-nums ${
                              (sess.variancePaise || 0) === 0
                                ? 'text-emerald-600'
                                : 'text-amber-600'
                            }`}
                          >
                            {formatPaiseINR(sess.variancePaise || 0)} ({sess.varianceType})
                          </strong>
                        </span>
                        <span>Review: {sess.varianceReviewStatus}</span>
                        {sess.varianceExplanation && (
                          <span className="text-slate-500">
                            Explanation: {sess.varianceExplanation}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PAYMENT RECONCILIATION */}
      {activeTab === 'reconciliation' && isAccountantOrAdmin && (
        <div className="space-y-6">
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Record Manual Settlement Reconciliation
                </h2>
                <p className="text-xs text-slate-500">
                  Compare system receipts by method against manually entered terminal/bank settlement totals.
                </p>
              </div>
              <div className="text-right text-xs">
                <span className="text-slate-400 block">System Net ({recMethod})</span>
                <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                  {formatPaiseINR(liveMethodPreview.systemNetPaise)} ({liveMethodPreview.systemRecordedCount} txns)
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
              <div>
                <label className="block text-slate-500 mb-1">Period Start</label>
                <input
                  type="date"
                  value={recPeriodStart}
                  onChange={(e) => setRecPeriodStart(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Period End</label>
                <input
                  type="date"
                  value={recPeriodEnd}
                  onChange={(e) => setRecPeriodEnd(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Payment Method</label>
                <select
                  value={recMethod}
                  onChange={(e) => setRecMethod(e.target.value as PaymentReconciliationMethod)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {RECONCILIATION_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Entered Settlement (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  value={recEnteredSettlementInr}
                  onChange={(e) => setRecEnteredSettlementInr(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Manual Settlement Ref</label>
                <input
                  type="text"
                  placeholder="Batch / Slip Ref"
                  value={recSettlementRef}
                  onChange={(e) => setRecSettlementRef(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Notes</label>
                <input
                  type="text"
                  placeholder="Reconciliation remarks"
                  value={recNotes}
                  onChange={(e) => setRecNotes(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <label className="block text-slate-500 mb-1">Optional Exception Flag</label>
                <select
                  value={recExceptionType}
                  onChange={(e) =>
                    setRecExceptionType(e.target.value as ReconciliationExceptionType | '')
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="">None (Auto-check duplicates & discrepancy)</option>
                  <option value="Unmatched">Unmatched Transaction</option>
                  <option value="Duplicate">Duplicate Entry</option>
                  <option value="Missing">Missing Settlement Item</option>
                  <option value="Disputed">Disputed Transaction</option>
                  <option value="Amount Mismatch">Amount Mismatch</option>
                </select>
              </div>
              <div className="sm:col-span-2 flex items-end gap-2">
                <input
                  type="text"
                  placeholder="Exception details (if flagging)"
                  value={recExceptionNotes}
                  onChange={(e) => setRecExceptionNotes(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void runAction(async () => {
                      const branchToSave =
                        effectiveBranch === 'ALL'
                          ? accessibleBranches[0]?.id || 'branch-main'
                          : effectiveBranch;
                      await createPaymentReconciliation({
                        branchId: branchToSave,
                        periodStart: recPeriodStart,
                        periodEnd: recPeriodEnd,
                        paymentMethod: recMethod,
                        enteredSettlementPaise: toPaise(Number(recEnteredSettlementInr)),
                        settlementReference: recSettlementRef,
                        reconciliationNotes: recNotes || `${recMethod} settlement check`,
                        extraExceptions:
                          recExceptionType && recExceptionNotes.trim()
                            ? [
                                {
                                  exceptionType: recExceptionType,
                                  expectedPaise: liveMethodPreview.systemNetPaise,
                                  observedPaise: toPaise(Number(recEnteredSettlementInr)),
                                  referenceText: recSettlementRef,
                                  notes: recExceptionNotes,
                                },
                              ]
                            : undefined,
                      });
                      setRecNotes('');
                      setRecExceptionType('');
                      setRecExceptionNotes('');
                    }, 'Payment reconciliation recorded.')
                  }
                  className="px-3.5 py-1.5 rounded-lg bg-teal-600 text-white font-semibold hover:bg-teal-700 cursor-pointer disabled:opacity-50"
                >
                  Create Reconciliation
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {filteredReconciliations.map((rec) => (
              <div
                key={rec.id}
                className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                      <span className="font-mono">{rec.reconciliationCode}</span>
                      <span>·</span>
                      <span>{rec.paymentMethod}</span>
                      {rec.immutableFinalized && <Lock className="w-3.5 h-3.5 text-slate-400" />}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {rec.branchId} · {rec.periodStart} to {rec.periodEnd} · Status: {rec.status}
                    </div>
                  </div>
                  {!rec.immutableFinalized && rec.status !== 'Finalized' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runAction(
                          () => finalizePaymentReconciliation({ reconciliationId: rec.id }),
                          `Finalized ${rec.reconciliationCode}.`
                        )
                      }
                      className="px-3 py-1 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-medium cursor-pointer"
                    >
                      Finalize & Lock
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <span className="text-slate-400 block">System Net ({rec.systemRecordedCount} txns)</span>
                    <span className="font-mono tabular-nums font-medium">
                      {formatPaiseINR(rec.systemNetPaise)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Entered Settlement</span>
                    <span className="font-mono tabular-nums font-medium">
                      {formatPaiseINR(rec.enteredSettlementPaise)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Discrepancy</span>
                    <span
                      className={`font-mono tabular-nums font-bold ${
                        rec.discrepancyPaise === 0 ? 'text-emerald-600' : 'text-amber-600'
                      }`}
                    >
                      {formatPaiseINR(rec.discrepancyPaise)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Reference</span>
                    <span>{rec.settlementReference || '—'}</span>
                  </div>
                </div>

                {rec.exceptions.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Exceptions ({rec.exceptions.length})
                    </div>
                    {rec.exceptions.map((exc) => (
                      <div
                        key={exc.id}
                        className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-amber-700 dark:text-amber-400">
                            {exc.exceptionType}
                          </span>
                          <span> · {exc.notes}</span>
                          <span className="text-slate-400 block">
                            Status: {exc.resolutionStatus}
                            {exc.resolutionNotes ? ` · ${exc.resolutionNotes}` : ''}
                          </span>
                        </div>
                        {exc.resolutionStatus === 'Open' && !rec.immutableFinalized && (
                          <button
                            type="button"
                            onClick={() => {
                              setResolveTarget({ record: rec, exceptionId: exc.id });
                              setResolveStatus('Resolved');
                              setResolveNotes('');
                            }}
                            className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer shrink-0"
                          >
                            Resolve
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {canViewInsuranceOps && (
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-teal-600" />
                    <span>Insurer &amp; TPA Settlement Reconciliation (Separated Ledger)</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {INSURANCE_ACCOUNTING_SEPARATION_NOTICE}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-500 block">Insurer Approved Admissible</span>
                  <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white text-sm">
                    {formatPaiseINR(insuranceReconciliationTotals.approvedAdmissiblePaise)}
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-500 block">Reconciled Bank Remittances</span>
                  <span className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                    {formatPaiseINR(insuranceReconciliationTotals.reconciledRemittancePaise)}
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-500 block">
                    Pending Insurer Receivable ({insuranceReconciliationTotals.openReceivableClaimsCount} claims)
                  </span>
                  <span className="font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400 text-sm">
                    {formatPaiseINR(insuranceReconciliationTotals.pendingReceivablePaise)}
                  </span>
                </div>
              </div>

              {filteredInsuranceSettlements.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No insurer/TPA bank settlements reconciled in this branch/date range. Manage claim settlements in Insurance &amp; TPA Claims.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <tr>
                        <th className="py-2 pr-3">Settlement ID</th>
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3">Claim / Provider</th>
                        <th className="py-2 px-3">Mode &amp; UTR Ref</th>
                        <th className="py-2 px-3 text-right">Settled</th>
                        <th className="py-2 px-3 text-right">TDS</th>
                        <th className="py-2 pl-3">Reconciled By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredInsuranceSettlements.map((s) => (
                        <tr key={s.id}>
                          <td className="py-2 pr-3 font-mono font-semibold">{s.settlementCode}</td>
                          <td className="py-2 px-3 font-mono">{s.settlementDate}</td>
                          <td className="py-2 px-3">
                            <span className="font-mono">{s.claimNumber}</span> · {s.providerName}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-600 dark:text-slate-300">
                            {s.settlementMode} ({s.settlementReference})
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                            {formatPaiseINR(s.settlementAmountPaise)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500">
                            {formatPaiseINR(s.tdsOrAdjustmentPaise || 0)}
                          </td>
                          <td className="py-2 pl-3 text-slate-500">{s.reconciledByName}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: RECEIVABLES & COLLECTIONS */}
      {activeTab === 'receivables' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Outstanding Invoices & Payment Follow-Ups ({receivables.length})
            </h2>
            <span className="text-xs text-slate-500">
              Patient clinical & contact details omitted from accounting view
            </span>
          </div>

          {receivables.length === 0 ? (
            <div className="p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
              No unpaid or partially paid invoices in this filter.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="p-3">Invoice</th>
                    <th className="p-3">Account Code</th>
                    <th className="p-3">Date</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Billed</th>
                    <th className="p-3 text-right">Paid</th>
                    <th className="p-3 text-right">Outstanding</th>
                    <th className="p-3">Follow-Ups</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {receivables.map((rec) => (
                    <tr key={rec.invoiceId}>
                      <td className="p-3 font-mono font-semibold">{rec.invoiceNumber}</td>
                      <td className="p-3 font-mono text-slate-500">{rec.maskedPatientLabel}</td>
                      <td className="p-3">{rec.date}</td>
                      <td className="p-3">{rec.paymentStatus}</td>
                      <td className="p-3 text-right font-mono tabular-nums">
                        {formatPaiseINR(rec.grandTotalPaise)}
                      </td>
                      <td className="p-3 text-right font-mono tabular-nums">
                        {formatPaiseINR(rec.paidPaise)}
                      </td>
                      <td className="p-3 text-right font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400">
                        {formatPaiseINR(rec.outstandingPaise)}
                      </td>
                      <td className="p-3 text-slate-500">{rec.followUpCount}</td>
                      <td className="p-3 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => {
                            setCollectInvoiceId(rec.invoiceId);
                            setCollectAmountInr(fromPaise(rec.outstandingPaise).toFixed(2));
                            setCollectRef('');
                            setCollectNotes('');
                          }}
                          className="px-2.5 py-1 rounded bg-teal-600 text-white font-medium cursor-pointer"
                        >
                          Collect
                        </button>
                        {(isAccountantOrAdmin || isReceptionist) && (
                          <button
                            type="button"
                            onClick={() => {
                              setFollowUpInvoiceId(rec.invoiceId);
                              setFollowUpOutcome('');
                              setFollowUpNotes('');
                            }}
                            className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 font-medium cursor-pointer"
                          >
                            Log Follow-Up
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {receivableFollowUps.length > 0 && (
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Recent Follow-Up Activity
              </div>
              {receivableFollowUps.slice(0, 10).map((fu) => (
                <div
                  key={fu.id}
                  className="text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5 last:border-b-0"
                >
                  <span>
                    <strong className="font-mono">{fu.followUpCode}</strong> · {fu.invoiceNumber} ·{' '}
                    {fu.channel} · {fu.outcome} ({fu.notes})
                  </span>
                  <span className="text-slate-400">{fu.recordedByName}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: PAYABLES & SUPPLIERS */}
      {activeTab === 'payables' && isAccountantOrAdmin && (
        <div className="space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Supplier Payables & Purchase Reconciliation
          </h2>
          {supplierPayables.length === 0 ? (
            <div className="p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
              No suppliers registered for this branch scope.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="p-3">Supplier</th>
                    <th className="p-3 text-right">PO / Billed</th>
                    <th className="p-3 text-right">Approved Returns</th>
                    <th className="p-3 text-right">Payments Made</th>
                    <th className="p-3 text-right">Outstanding Payable</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {supplierPayables.map((sp) => (
                    <tr key={sp.supplierId}>
                      <td className="p-3 font-semibold">{sp.supplierName}</td>
                      <td className="p-3 text-right font-mono tabular-nums">
                        {formatPaiseINR(sp.totalInvoicedPaise || sp.totalPurchasesPaise)}
                      </td>
                      <td className="p-3 text-right font-mono tabular-nums text-emerald-600">
                        {formatPaiseINR(sp.approvedReturnsCreditPaise)}
                      </td>
                      <td className="p-3 text-right font-mono tabular-nums">
                        {formatPaiseINR(sp.totalPaidPaise)}
                      </td>
                      <td className="p-3 text-right font-mono tabular-nums font-bold text-amber-600">
                        {formatPaiseINR(sp.outstandingPayablePaise)}
                      </td>
                      <td className="p-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSupplierPayId(sp.supplierId);
                            setSupplierPayAmountInr(
                              fromPaise(sp.outstandingPayablePaise).toFixed(2)
                            );
                            setSupplierPayRef('');
                            setSupplierRecRef('');
                            setSupplierPayPinvId('');
                            setSupplierPayNotes('');
                          }}
                          className="px-2.5 py-1 rounded bg-slate-900 dark:bg-teal-600 text-white font-medium cursor-pointer"
                        >
                          Record Payment
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: FINANCIAL REPORTS */}
      {activeTab === 'reports' && isAccountantOrAdmin && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Collections Breakdown by Method
              </h3>
              <div className="space-y-1.5 text-xs">
                {RECONCILIATION_METHODS.map((m) => (
                  <div key={m} className="flex justify-between">
                    <span className="text-slate-500">{m}</span>
                    <span className="font-mono tabular-nums font-medium">
                      {formatPaiseINR(reportSummary.collectionsByMethodPaise[m])}
                    </span>
                  </div>
                ))}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-between font-semibold">
                  <span>Net Collections (Gross − Refunds)</span>
                  <span className="font-mono tabular-nums">
                    {formatPaiseINR(reportSummary.netCollectionsPaise)}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Outflows, Payables & Procurement Summary
              </h3>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Approved Operating Expenses</span>
                  <span className="font-mono tabular-nums">
                    {formatPaiseINR(reportSummary.approvedExpensesPaise)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Paid Staff Payroll</span>
                  <span className="font-mono tabular-nums">
                    {formatPaiseINR(reportSummary.paidPayrollPaise)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Supplier Payments Made</span>
                  <span className="font-mono tabular-nums">
                    {formatPaiseINR(reportSummary.supplierPaymentsMadePaise)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Procurement PO Committed Spend</span>
                  <span className="font-mono tabular-nums">
                    {formatPaiseINR(reportSummary.procurementPoCommittedPaise)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Cash Surplus / Shortage (Gross)</span>
                  <span className="font-mono tabular-nums">
                    +{formatPaiseINR(reportSummary.dailyCashSurplusPaise)} / -
                    {formatPaiseINR(reportSummary.dailyCashShortagePaise)}
                  </span>
                </div>
                {canViewInsuranceOps && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Insurer Bank Remittances (Separated)</span>
                      <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatPaiseINR(insuranceReconciliationTotals.reconciledRemittancePaise)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Pending Insurer Receivables</span>
                      <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">
                        {formatPaiseINR(insuranceReconciliationTotals.pendingReceivablePaise)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Monthly Collections vs. Approved Expenses Trend
            </h3>
            {reportSummary.monthlyTrends.length === 0 ? (
              <p className="text-xs text-slate-500">No dated transactions in selected range.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <tr>
                      <th className="py-2 pr-4">Month</th>
                      <th className="py-2 px-4 text-right">Gross Collections</th>
                      <th className="py-2 px-4 text-right">Approved Refunds</th>
                      <th className="py-2 px-4 text-right">Net Collections</th>
                      <th className="py-2 px-4 text-right">Approved OPEX</th>
                      <th className="py-2 pl-4 text-right">Cash Variance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {reportSummary.monthlyTrends.map((pt) => (
                      <tr key={pt.monthKey}>
                        <td className="py-2 pr-4 font-mono">{pt.monthKey}</td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums">
                          {formatPaiseINR(pt.grossCollectionsPaise)}
                        </td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums text-rose-600">
                          {formatPaiseINR(pt.approvedRefundsPaise)}
                        </td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold">
                          {formatPaiseINR(pt.netCollectionsPaise)}
                        </td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums">
                          {formatPaiseINR(pt.approvedExpensesPaise)}
                        </td>
                        <td className="py-2 pl-4 text-right font-mono tabular-nums">
                          {formatPaiseINR(pt.netCashVariancePaise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: ADJUSTMENTS & AUDIT TRAIL */}
      {activeTab === 'adjustments' && isAccountantOrAdmin && (
        <div className="space-y-6">
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-600" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Append-Only Financial Adjustment / Reversal Entry
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
              <div>
                <label className="block text-slate-500 mb-1">Target Type</label>
                <select
                  value={adjTargetType}
                  onChange={(e) =>
                    setAdjTargetType(e.target.value as FinancialAdjustmentTargetType)
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="Invoice">Invoice</option>
                  <option value="Payment">Payment</option>
                  <option value="Refund">Refund</option>
                  <option value="Expense">Expense</option>
                  <option value="SupplierPayment">SupplierPayment</option>
                  <option value="CashSessionVariance">CashSessionVariance</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Action Type</label>
                <select
                  value={adjActionType}
                  onChange={(e) =>
                    setAdjActionType(e.target.value as FinancialAdjustmentActionType)
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="Correction Entry">Correction Entry</option>
                  <option value="Reversal Entry">Reversal Entry</option>
                  <option value="Write-Off Authorization">Write-Off Authorization</option>
                  <option value="Variance Clearance Note">Variance Clearance Note</option>
                  <option value="Settlement Adjustment">Settlement Adjustment</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Target Record ID</label>
                <input
                  type="text"
                  placeholder="e.g. inv-101"
                  value={adjTargetId}
                  onChange={(e) => setAdjTargetId(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Target Reference</label>
                <input
                  type="text"
                  placeholder="e.g. INV-2026-1001"
                  value={adjTargetRef}
                  onChange={(e) => setAdjTargetRef(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Delta Amount (₹, signed)</label>
                <input
                  type="number"
                  step="0.01"
                  value={adjDeltaInr}
                  onChange={(e) => setAdjDeltaInr(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 text-xs">
              <input
                type="text"
                placeholder="Authorized reason (minimum 10 characters)"
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                placeholder="Supporting reference (optional)"
                value={adjSupportingRef}
                onChange={(e) => setAdjSupportingRef(e.target.value)}
                className="w-52 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void runAction(async () => {
                    const branchToSave =
                      effectiveBranch === 'ALL'
                        ? accessibleBranches[0]?.id || 'branch-main'
                        : effectiveBranch;
                    await recordFinancialAdjustment({
                      branchId: branchToSave,
                      targetType: adjTargetType,
                      targetId: adjTargetId,
                      targetReference: adjTargetRef,
                      actionType: adjActionType,
                      amountDeltaPaise: toPaise(Number(adjDeltaInr)),
                      reason: adjReason,
                      supportingReference: adjSupportingRef,
                    });
                    setAdjTargetId('');
                    setAdjTargetRef('');
                    setAdjReason('');
                    setAdjSupportingRef('');
                  }, 'Append-only adjustment recorded.')
                }
                className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Record Adjustment
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Recorded Adjustments ({filteredAdjustments.length})
            </h3>
            {filteredAdjustments.length === 0 ? (
              <p className="text-xs text-slate-500">No financial adjustment entries recorded yet.</p>
            ) : (
              filteredAdjustments.map((adj) => (
                <div
                  key={adj.id}
                  className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div>
                    <span className="font-mono font-semibold">{adj.adjustmentCode}</span> ·{' '}
                    <span>{adj.actionType}</span> on{' '}
                    <span className="font-mono">{adj.targetReference}</span> ({adj.targetType})
                    <div className="text-slate-500 mt-0.5">
                      Reason: {adj.reason} · Approved by {adj.approvedByName}
                    </div>
                  </div>
                  <div className="font-mono tabular-nums font-bold">
                    {formatPaiseINR(adj.amountDeltaPaise)}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Recent Financial Audit Trail
            </h3>
            {financeAuditLogs.length === 0 ? (
              <p className="text-xs text-slate-500">No recent financial audit events.</p>
            ) : (
              financeAuditLogs.map((log) => (
                <div
                  key={log.id}
                  className="text-xs flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5 last:border-b-0"
                >
                  <span>
                    <strong className="font-mono">{log.action}</strong> · {log.details}
                  </span>
                  <span className="text-slate-400 shrink-0 ml-2">{log.userName}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* MODAL: OPEN CASH SESSION */}
      {showOpenCashModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Open Daily Cash Register</h3>
              <button type="button" onClick={() => setShowOpenCashModal(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-500 mb-1">Register Counter Name</label>
                <input
                  type="text"
                  value={openRegisterName}
                  onChange={(e) => setOpenRegisterName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Opening Cash Balance (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  value={openOpeningBalanceInr}
                  onChange={(e) => setOpenOpeningBalanceInr(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Significant Variance Threshold (₹)</label>
                <input
                  type="number"
                  step="1"
                  value={openThresholdInr}
                  onChange={(e) => setOpenThresholdInr(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowOpenCashModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void runAction(async () => {
                    const branchToOpen =
                      effectiveBranch === 'ALL'
                        ? accessibleBranches[0]?.id || 'branch-main'
                        : effectiveBranch;
                    await openCashSession({
                      branchId: branchToOpen,
                      registerName: openRegisterName,
                      openingBalancePaise: toPaise(Number(openOpeningBalanceInr)),
                      varianceThresholdPaise: toPaise(Number(openThresholdInr)),
                    });
                    setShowOpenCashModal(false);
                  }, 'Cash register session opened.')
                }
                className="px-4 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Open Session
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: RECORD DEPOSIT */}
      {depositTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Record Bank Deposit ({depositTarget.sessionCode})</h3>
              <button type="button" onClick={() => setDepositTarget(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <input
                type="number"
                step="0.01"
                placeholder="Amount (₹)"
                value={depositAmountInr}
                onChange={(e) => setDepositAmountInr(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
              <input
                type="text"
                placeholder="Deposit Slip / Reference"
                value={depositRef}
                onChange={(e) => setDepositRef(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                placeholder="Bank Account / Safe Label"
                value={depositBankLabel}
                onChange={(e) => setDepositBankLabel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                placeholder="Notes (optional)"
                value={depositNotes}
                onChange={(e) => setDepositNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDepositTarget(null)} className="px-3 py-1.5 rounded-lg border text-xs cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void runAction(async () => {
                    await depositCashSession({
                      sessionId: depositTarget.id,
                      amountPaise: toPaise(Number(depositAmountInr)),
                      depositRef,
                      bankAccountLabel: depositBankLabel,
                      notes: depositNotes,
                    });
                    setDepositTarget(null);
                  }, 'Cash deposit recorded.')
                }
                className="px-4 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Save Deposit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: HANDOVER */}
      {handoverTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Cashier Handover ({handoverTarget.sessionCode})</h3>
              <button type="button" onClick={() => setHandoverTarget(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <select
                value={handoverIncomingStaffId}
                onChange={(e) => setHandoverIncomingStaffId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Select incoming authorized cashier</option>
                {eligibleHandoverStaff.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} ({st.role})
                  </option>
                ))}
              </select>
              <input
                type="number"
                step="0.01"
                placeholder="Counted cash at handover (₹)"
                value={handoverCountedInr}
                onChange={(e) => setHandoverCountedInr(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
              <input
                type="text"
                placeholder="Handover notes (optional)"
                value={handoverNotes}
                onChange={(e) => setHandoverNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setHandoverTarget(null)} className="px-3 py-1.5 rounded-lg border text-xs cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void runAction(async () => {
                    await handoverCashSession({
                      sessionId: handoverTarget.id,
                      incomingCashierId: handoverIncomingStaffId,
                      countedCashAtHandoverPaise: toPaise(Number(handoverCountedInr)),
                      notes: handoverNotes,
                    });
                    setHandoverTarget(null);
                  }, 'Cash drawer handed over.')
                }
                className="px-4 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Confirm Handover
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CLOSE SESSION */}
      {closeTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Count & Close Register ({closeTarget.sessionCode})</h3>
              <button type="button" onClick={() => setCloseTarget(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 text-xs flex justify-between">
              <span>System Expected Closing Cash:</span>
              <strong className="font-mono tabular-nums">
                {formatPaiseINR(closeTarget.expectedClosingPaise)}
              </strong>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-500 mb-1">Physically Counted Cash (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  value={closeCountedInr}
                  onChange={(e) => setCloseCountedInr(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">
                  Variance Explanation (required if counted differs from expected)
                </label>
                <textarea
                  rows={2}
                  value={closeVarianceExplanation}
                  onChange={(e) => setCloseVarianceExplanation(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCloseTarget(null)} className="px-3 py-1.5 rounded-lg border text-xs cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void runAction(async () => {
                    await closeCashSession({
                      sessionId: closeTarget.id,
                      countedClosingPaise: toPaise(Number(closeCountedInr)),
                      varianceExplanation: closeVarianceExplanation,
                    });
                    setCloseTarget(null);
                  }, 'Cash register session closed.')
                }
                className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Close Register
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: VARIANCE REVIEW */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">
                Review Significant Variance ({reviewTarget.sessionCode})
              </h3>
              <button type="button" onClick={() => setReviewTarget(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-xs space-y-1">
              <div>
                Expected: <strong className="font-mono">{formatPaiseINR(reviewTarget.expectedClosingPaise)}</strong> · Counted:{' '}
                <strong className="font-mono">{formatPaiseINR(reviewTarget.countedClosingPaise || 0)}</strong>
              </div>
              <div>
                Variance: <strong className="font-mono">{formatPaiseINR(reviewTarget.variancePaise || 0)}</strong> (Preserved verbatim)
              </div>
            </div>
            <div className="space-y-3 text-xs">
              <select
                value={reviewDecision}
                onChange={(e) =>
                  setReviewDecision(
                    e.target.value as 'Reviewed - Approved' | 'Reviewed - Flagged'
                  )
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="Reviewed - Approved">Reviewed - Approved (Close & Lock)</option>
                <option value="Reviewed - Flagged">Reviewed - Flagged (Close & Lock with Flag)</option>
              </select>
              <textarea
                rows={3}
                placeholder="Accountant/Admin review notes (minimum 5 chars)"
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReviewTarget(null)} className="px-3 py-1.5 rounded-lg border text-xs cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void runAction(async () => {
                    await reviewCashSessionVariance({
                      sessionId: reviewTarget.id,
                      decision: reviewDecision,
                      reviewNotes,
                    });
                    setReviewTarget(null);
                  }, 'Cash variance review recorded and session locked.')
                }
                className="px-4 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold cursor-pointer"
              >
                Complete Review
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: RESOLVE EXCEPTION */}
      {resolveTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">
                Resolve Reconciliation Exception ({resolveTarget.record.reconciliationCode})
              </h3>
              <button type="button" onClick={() => setResolveTarget(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <select
                value={resolveStatus}
                onChange={(e) => setResolveStatus(e.target.value as 'Resolved' | 'Escalated')}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="Resolved">Resolved</option>
                <option value="Escalated">Escalated</option>
              </select>
              <textarea
                rows={3}
                placeholder="Resolution notes (minimum 5 chars)"
                value={resolveNotes}
                onChange={(e) => setResolveNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setResolveTarget(null)} className="px-3 py-1.5 rounded-lg border text-xs cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void runAction(async () => {
                    await resolvePaymentReconciliationException({
                      reconciliationId: resolveTarget.record.id,
                      exceptionId: resolveTarget.exceptionId,
                      resolutionStatus: resolveStatus,
                      resolutionNotes: resolveNotes,
                    });
                    setResolveTarget(null);
                  }, 'Exception updated.')
                }
                className="px-4 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Save Resolution
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: COLLECT RECEIVABLE */}
      {collectInvoiceId && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Collect Invoice Payment</h3>
              <button type="button" onClick={() => setCollectInvoiceId(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <input
                type="number"
                step="0.01"
                placeholder="Amount (₹)"
                value={collectAmountInr}
                onChange={(e) => setCollectAmountInr(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
              <select
                value={collectMode}
                onChange={(e) =>
                  setCollectMode(e.target.value as Exclude<PaymentMode, 'Pending'>)
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Card">Card</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
              <input
                type="text"
                placeholder="Transaction Reference (optional)"
                value={collectRef}
                onChange={(e) => setCollectRef(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                placeholder="Notes (optional)"
                value={collectNotes}
                onChange={(e) => setCollectNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCollectInvoiceId(null)} className="px-3 py-1.5 rounded-lg border text-xs cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void runAction(async () => {
                    await collectReceivablePayment({
                      invoiceId: collectInvoiceId,
                      amount: Number(collectAmountInr),
                      paymentMode: collectMode,
                      transactionRef: collectRef,
                      notes: collectNotes,
                    });
                    setCollectInvoiceId(null);
                  }, 'Invoice payment collected.')
                }
                className="px-4 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Record Payment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: FOLLOW-UP */}
      {followUpInvoiceId && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Record Payment Follow-Up</h3>
              <button type="button" onClick={() => setFollowUpInvoiceId(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <select
                value={followUpChannel}
                onChange={(e) =>
                  setFollowUpChannel(e.target.value as ReceivableFollowUpChannel)
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="Phone Call">Phone Call</option>
                <option value="SMS">SMS</option>
                <option value="In-Person Counter">In-Person Counter</option>
                <option value="Written Notice">Written Notice</option>
              </select>
              <input
                type="text"
                placeholder="Outcome (e.g. Promised payment by Friday)"
                value={followUpOutcome}
                onChange={(e) => setFollowUpOutcome(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="date"
                value={followUpPromisedDate}
                onChange={(e) => setFollowUpPromisedDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <textarea
                rows={2}
                placeholder="Follow-up notes (no clinical details)"
                value={followUpNotes}
                onChange={(e) => setFollowUpNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setFollowUpInvoiceId(null)} className="px-3 py-1.5 rounded-lg border text-xs cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void runAction(async () => {
                    await recordReceivableFollowUp({
                      invoiceId: followUpInvoiceId,
                      channel: followUpChannel,
                      outcome: followUpOutcome,
                      promisedPayDate: followUpPromisedDate,
                      notes: followUpNotes,
                    });
                    setFollowUpInvoiceId(null);
                  }, 'Receivable follow-up logged.')
                }
                className="px-4 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Save Follow-Up
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SUPPLIER PAYMENT */}
      {supplierPayId && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Record Supplier Payment & Reference</h3>
              <button type="button" onClick={() => setSupplierPayId(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <input
                type="number"
                step="0.01"
                placeholder="Payment Amount (₹)"
                value={supplierPayAmountInr}
                onChange={(e) => setSupplierPayAmountInr(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
              <select
                value={supplierPayMethod}
                onChange={(e) =>
                  setSupplierPayMethod(e.target.value as SupplierPayment['paymentMethod'])
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="UPI">UPI</option>
                <option value="Cheque">Cheque</option>
                <option value="Cash">Cash</option>
                <option value="Other">Other</option>
              </select>
              <select
                value={supplierPayPinvId}
                onChange={(e) => setSupplierPayPinvId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">General Supplier Account Payment</option>
                {purchaseInvoices
                  .filter((pi) => pi.supplierId === supplierPayId && pi.outstandingAmount > 0)
                  .map((pi) => (
                    <option key={pi.id} value={pi.id}>
                      {pi.invoiceNumber} (Due: ₹{pi.outstandingAmount.toFixed(2)})
                    </option>
                  ))}
              </select>
              <input
                type="text"
                placeholder="Payment Reference / UTR / Cheque No."
                value={supplierPayRef}
                onChange={(e) => setSupplierPayRef(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                placeholder="Reconciliation Reference (optional)"
                value={supplierRecRef}
                onChange={(e) => setSupplierRecRef(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                placeholder="Notes (optional)"
                value={supplierPayNotes}
                onChange={(e) => setSupplierPayNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSupplierPayId(null)} className="px-3 py-1.5 rounded-lg border text-xs cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void runAction(async () => {
                    await recordSupplierReconciliationPayment({
                      supplierId: supplierPayId,
                      branchId:
                        effectiveBranch === 'ALL' ? undefined : effectiveBranch,
                      purchaseInvoiceId: supplierPayPinvId || undefined,
                      amount: Number(supplierPayAmountInr),
                      paymentMethod: supplierPayMethod,
                      paymentRef: supplierPayRef,
                      reconciliationRef: supplierRecRef,
                      notes: supplierPayNotes,
                    });
                    setSupplierPayId(null);
                  }, 'Supplier payment recorded.')
                }
                className="px-4 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Save Supplier Payment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
