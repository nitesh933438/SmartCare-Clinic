import React, { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { Invoice, PaymentMode, PaymentSupportType } from '../types/clinic';
import {
  toPaise,
  fromPaise,
  sumPaise,
  getInvoicePaidPaise,
  formatPaiseINR,
  isCancelledInvoice,
} from '../lib/financeMath';
import {
  calculateInvoiceSubsidyAdjustment,
  formatPaise,
  getInvoiceFinancialBreakdownPaise,
  toPaise as faToPaise,
} from '../lib/financialAssistance';
import { resolveRecordBranchId } from '../lib/branchIsolation';
import { NewBillingModal } from '../components/billing/NewBillingModal';
import { InvoiceModal } from '../components/billing/InvoiceModal';
import {
  Receipt,
  Plus,
  Search,
  Eye,
  CreditCard,
  CheckCircle2,
  X,
  RotateCcw,
  AlertCircle,
  XCircle,
  BadgeIndianRupee,
  CalendarClock,
  ShieldCheck,
} from 'lucide-react';

interface BillingPageProps {
  initialOpenNewModal?: boolean;
}

export const BillingPage: React.FC<BillingPageProps> = ({ initialOpenNewModal = false }) => {
  const { t } = useLanguage();
  const {
    invoices,
    payments,
    refunds,
    branches,
    visitClosures,
    patients,
    financialAssistanceApplications,
    paymentSupportRecords,
    insuranceClaims,
    recordInvoicePayment,
    createBillingRefund,
    reviewBillingRefund,
    cancelInvoice,
    resolveVisitBillingDiscrepancy,
    applyAssistanceSubsidyToInvoice,
    createPaymentSupportPlan,
    canPerform,
    getClinicToday,
  } = useData();
  const { currentUser } = useAuth();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [isNewModalOpen, setIsNewModalOpen] = useState(initialOpenNewModal);
  const [viewInvoice, setViewInvoice] = useState<Invoice | null>(null);

  // Collect Payment Modal state
  const [collectTarget, setCollectTarget] = useState<Invoice | null>(null);
  const [collectAmount, setCollectAmount] = useState<number>(0);
  const [collectMode, setCollectMode] = useState<Exclude<PaymentMode, 'Pending'>>('UPI');
  const [collectRef, setCollectRef] = useState('');
  const [collectNotes, setCollectNotes] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);

  // Refund Modal state
  const [refundTarget, setRefundTarget] = useState<Invoice | null>(null);
  const [refundAmount, setRefundAmount] = useState<number>(0);
  const [refundMode, setRefundMode] = useState<Exclude<PaymentMode, 'Pending'>>('UPI');
  const [refundReason, setRefundReason] = useState('');
  const [approveNow, setApproveNow] = useState(true);

  // Cancel Invoice Modal state
  const [cancelTarget, setCancelTarget] = useState<Invoice | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelSubmitting, setCancelSubmitting] = useState(false);

  // Phase 90 Quick Subsidy & Payment Plan Modal state
  const [subsidyTarget, setSubsidyTarget] = useState<Invoice | null>(null);
  const [subsidyAppId, setSubsidyAppId] = useState('');
  const [subsidyLineIndices, setSubsidyLineIndices] = useState<number[]>([]);
  const [subsidyAmountRupees, setSubsidyAmountRupees] = useState('');
  const [subsidyBusy, setSubsidyBusy] = useState(false);

  const [planTarget, setPlanTarget] = useState<Invoice | null>(null);
  const [planType, setPlanType] = useState<PaymentSupportType>('Partial Payment Plan');
  const [planDownPayment, setPlanDownPayment] = useState('0');
  const [planInstallments, setPlanInstallments] = useState(3);
  const [planFrequency, setPlanFrequency] = useState<'Weekly' | 'Bi-weekly' | 'Monthly'>('Monthly');
  const [planExtendedDueDate, setPlanExtendedDueDate] = useState('');
  const [planReason, setPlanReason] = useState('');
  const [planBusy, setPlanBusy] = useState(false);

  const canApproveRefunds =
    currentUser?.role === 'Admin' || currentUser?.role === 'Accountant';
  const canApplySubsidy = canPerform('financialAssistance', 'approve');
  const canRequestPaymentPlan = canPerform('financialAssistance', 'create');
  const canViewInsurance =
    currentUser?.role !== 'Pharmacist' && canPerform('insuranceClaims', 'view');

  // Visit Billing Reconciliation (Accountant / Admin)
  const [resolvingClosureId, setResolvingClosureId] = useState<string | null>(null);
  const [discrepancyNotesMap, setDiscrepancyNotesMap] = useState<Record<string, string>>({});
  const [reconciliationFeedback, setReconciliationFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const visibleVisitClosures = canApproveRefunds
    ? visitClosures.filter(
        (vc) =>
          selectedBranchFilter === 'all' ||
          resolveRecordBranchId(vc.branchId) === selectedBranchFilter
      )
    : [];
  const flaggedVisitClosures = visibleVisitClosures.filter(
    (vc) => vc.billingSummary.hasDiscrepancy
  );

  const handleResolveVisitDiscrepancy = async (closureId: string) => {
    const notes = (discrepancyNotesMap[closureId] || '').trim();
    setReconciliationFeedback(null);
    if (notes.length < 5) {
      setReconciliationFeedback({
        type: 'error',
        message: 'Enter at least 5 characters of reconciliation resolution notes.',
      });
      return;
    }
    setResolvingClosureId(closureId);
    try {
      await resolveVisitBillingDiscrepancy({
        closureId,
        resolutionNotes: notes,
      });
      setDiscrepancyNotesMap((prev) => {
        const next = { ...prev };
        delete next[closureId];
        return next;
      });
      setReconciliationFeedback({
        type: 'success',
        message: 'Visit billing discrepancy resolved and recorded.',
      });
    } catch (err: unknown) {
      setReconciliationFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to resolve billing discrepancy.',
      });
    } finally {
      setResolvingClosureId(null);
    }
  };

  // Filter invoices
  const filteredInvoices = invoices.filter((inv) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      inv.invoiceNumber.toLowerCase().includes(q) ||
      inv.patientName.toLowerCase().includes(q) ||
      inv.patientPhone.includes(q);

    const matchesBranch =
      selectedBranchFilter === 'all' ||
      resolveRecordBranchId(inv.branchId) === selectedBranchFilter;
    const matchesType = selectedType === 'all' || inv.type === selectedType;
    const matchesStatus = selectedStatus === 'all' || inv.paymentStatus === selectedStatus;

    return matchesSearch && matchesBranch && matchesType && matchesStatus;
  });

  // Integer-paise KPIs (exclude cancelled invoices from gross billed & outstanding receivables)
  const activeInvoices = invoices.filter((i) => !isCancelledInvoice(i));
  const totalBilledPaise = sumPaise(activeInvoices.map((i) => i.grandTotal));
  const totalCollectedPaise = activeInvoices.reduce(
    (sum, inv) => sum + getInvoicePaidPaise(inv, payments),
    0
  );
  const pendingReceivablePaise = Math.max(0, totalBilledPaise - totalCollectedPaise);
  const approvedRefundsPaise = sumPaise(
    refunds.filter((r) => r.status === 'Approved').map((r) => r.amount)
  );
  const pendingRefundRequests = refunds.filter((r) => r.status === 'Pending');

  const openCollectModal = (inv: Invoice) => {
    const paidP = getInvoicePaidPaise(inv, payments);
    const dueP = Math.max(0, toPaise(inv.grandTotal) - paidP);
    setCollectTarget(inv);
    setCollectAmount(fromPaise(dueP));
    setCollectMode('UPI');
    setCollectRef('');
    setCollectNotes('');
    setModalError(null);
  };

  const handleCollectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectTarget) return;
    setModalError(null);
    try {
      await recordInvoicePayment(
        collectTarget.id,
        collectAmount,
        collectMode,
        collectRef,
        currentUser?.name || 'Clinic Staff',
        collectNotes
      );
      setCollectTarget(null);
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Unable to record payment');
    }
  };

  const openRefundModal = (inv: Invoice) => {
    const paidP = getInvoicePaidPaise(inv, payments);
    const alreadyRefP = toPaise(inv.refundedAmount || 0);
    const maxRefP = Math.max(0, paidP - alreadyRefP);
    setRefundTarget(inv);
    setRefundAmount(fromPaise(Math.min(maxRefP, paidP)));
    setRefundMode(inv.paymentMode === 'Pending' ? 'UPI' : inv.paymentMode);
    setRefundReason('');
    setApproveNow(canApproveRefunds);
    setModalError(null);
  };

  const handleRefundSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTarget) return;
    setModalError(null);
    if (!refundReason.trim()) {
      setModalError('Please enter a refund / credit note reason.');
      return;
    }
    try {
      await createBillingRefund(
        {
          invoiceId: refundTarget.id,
          invoiceNumber: refundTarget.invoiceNumber,
          patientId: refundTarget.patientId,
          patientName: refundTarget.patientName,
          amount: refundAmount,
          refundMode,
          reason: refundReason.trim(),
          createdBy: currentUser?.name || 'Clinic Staff',
        },
        canApproveRefunds && approveNow
      );
      setRefundTarget(null);
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Unable to process refund');
    }
  };

  const handleCancelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget || cancelSubmitting) return;
    setModalError(null);
    if (!cancelReason.trim()) {
      setModalError('Please enter a cancellation reason for audit records.');
      return;
    }
    setCancelSubmitting(true);
    try {
      await cancelInvoice(cancelTarget.id, cancelReason.trim());
      setCancelTarget(null);
      setCancelReason('');
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Unable to cancel invoice');
    } finally {
      setCancelSubmitting(false);
    }
  };

  const openSubsidyModal = (inv: Invoice) => {
    const eligibleApps = financialAssistanceApplications.filter(
      (a) =>
        a.patientId === inv.patientId &&
        (a.status === 'Approved' || a.status === 'Partially Approved') &&
        a.remainingApprovedAmountPaise > 0
    );
    setSubsidyTarget(inv);
    setSubsidyAppId(eligibleApps[0]?.id || '');
    setSubsidyLineIndices([]);
    setSubsidyAmountRupees('');
    setModalError(null);
  };

  const selectedSubsidyApp = subsidyAppId
    ? financialAssistanceApplications.find((a) => a.id === subsidyAppId) || null
    : null;

  const subsidyPreview =
    subsidyTarget && selectedSubsidyApp
      ? calculateInvoiceSubsidyAdjustment(
          subsidyTarget,
          selectedSubsidyApp,
          subsidyAmountRupees.trim() ? faToPaise(subsidyAmountRupees) : undefined,
          subsidyLineIndices.length > 0 ? subsidyLineIndices : undefined,
          getClinicToday()
        )
      : null;

  const handleApplySubsidySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subsidyTarget || !selectedSubsidyApp || subsidyBusy) return;
    setModalError(null);
    setSubsidyBusy(true);
    try {
      await applyAssistanceSubsidyToInvoice(
        subsidyTarget.id,
        selectedSubsidyApp.id,
        subsidyAmountRupees.trim() ? faToPaise(subsidyAmountRupees) : undefined,
        subsidyLineIndices.length > 0 ? subsidyLineIndices : undefined
      );
      setSubsidyTarget(null);
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Unable to apply financial assistance subsidy.');
    } finally {
      setSubsidyBusy(false);
    }
  };

  const openPayPlanModal = (inv: Invoice) => {
    setPlanTarget(inv);
    setPlanType('Partial Payment Plan');
    setPlanDownPayment('0');
    setPlanInstallments(3);
    setPlanFrequency('Monthly');
    setPlanExtendedDueDate('');
    setPlanReason('');
    setModalError(null);
  };

  const handlePayPlanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planTarget || planBusy) return;
    setModalError(null);
    setPlanBusy(true);
    try {
      const breakdown = getInvoiceFinancialBreakdownPaise(planTarget);
      const pat = patients.find((p) => p.id === planTarget.patientId);
      await createPaymentSupportPlan({
        patientId: planTarget.patientId,
        patientUid: pat?.portalUid,
        patientCode: pat?.patientId || planTarget.patientId,
        patientName: planTarget.patientName,
        branchId: resolveRecordBranchId(planTarget.branchId),
        invoiceId: planTarget.id,
        invoiceNumber: planTarget.invoiceNumber,
        supportType: planType,
        reason: planReason.trim(),
        originalInvoiceAmountPaise: breakdown.grossTotalPaise,
        subsidizedPayablePaise: breakdown.balanceDuePaise,
        downPaymentPaise: faToPaise(planDownPayment),
        originalDueDate: planTarget.date,
        extendedDueDate: planExtendedDueDate || undefined,
        numberOfInstallments: planType === 'Partial Payment Plan' ? planInstallments : undefined,
        frequency: planType === 'Partial Payment Plan' ? planFrequency : undefined,
      });
      setPlanTarget(null);
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Unable to create payment support plan.');
    } finally {
      setPlanBusy(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.billing.title}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.billing.subtitle} · Partial Payments, Service Income & Credit Notes
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsNewModalOpen(true)}
          className="px-4 py-2 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-2 shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{t.billing.createInvoice}</span>
        </button>
      </div>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">Gross Billings ({activeInvoices.length})</span>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {formatPaiseINR(totalBilledPaise)}
          </div>
          <span className="text-[11px] text-slate-400 mt-0.5 block">
            Includes OPD, Pharmacy & Procedures
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">Cash Collected (Gross)</span>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            {formatPaiseINR(totalCollectedPaise)}
          </div>
          <span className="text-[11px] text-teal-600 dark:text-teal-400 mt-0.5 block">
            {payments.length} receipt entries recorded
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">Patient Balance Due</span>
          <div className="text-xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
            {formatPaiseINR(pendingReceivablePaise)}
          </div>
          <span className="text-[11px] text-slate-400 mt-0.5 block">
            Unpaid & partial invoice receivables
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">Approved Refunds</span>
          <div className="text-xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400 mt-1">
            {formatPaiseINR(approvedRefundsPaise)}
          </div>
          <span className="text-[11px] text-slate-400 mt-0.5 block">
            {pendingRefundRequests.length} pending review
          </span>
        </div>
      </div>

      {/* Pending Refunds Review Strip (when pending refunds exist) */}
      {pendingRefundRequests.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/70 rounded-xl p-4 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
              <RotateCcw className="w-4 h-4 text-amber-600" />
              <span>Pending Refund & Credit Note Approvals ({pendingRefundRequests.length})</span>
            </div>
            {!canApproveRefunds && (
              <span className="text-[11px] text-slate-500">
                Requires Admin or Accountant approval
              </span>
            )}
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {pendingRefundRequests.map((ref) => (
              <div
                key={ref.id}
                className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {ref.refundNumber}
                  </span>{' '}
                  · <span className="font-medium">{ref.patientName}</span> ({ref.invoiceNumber}) —{' '}
                  <span className="text-slate-500">{ref.reason}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono font-bold tabular-nums text-rose-600 dark:text-rose-400">
                    ₹{ref.amount.toFixed(2)} ({ref.refundMode})
                  </span>
                  {canApproveRefunds && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          reviewBillingRefund(
                            ref.id,
                            'Approved',
                            currentUser?.name || 'Admin'
                          )
                        }
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          reviewBillingRefund(
                            ref.id,
                            'Rejected',
                            currentUser?.name || 'Admin'
                          )
                        }
                        className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3 h-3" />
                        <span>Reject</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Visit Billing Reconciliation & Flagged Discrepancies (Accountant / Admin only; zero clinical diagnosis/notes) */}
      {canApproveRefunds && visibleVisitClosures.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Receipt className="w-4 h-4 text-teal-600" />
                <span>Visit Billing Reconciliation</span>
                {flaggedVisitClosures.length > 0 && (
                  <span className="px-2 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 rounded">
                    {flaggedVisitClosures.length} Discrepancy Flagged
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Closed visit invoice reconciliation ledger. Clinical notes remain restricted to doctors.
              </p>
            </div>
          </div>

          {reconciliationFeedback && (
            <div
              className={`p-2.5 rounded-lg text-xs border flex items-center gap-1.5 ${
                reconciliationFeedback.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
              }`}
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{reconciliationFeedback.message}</span>
            </div>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {visibleVisitClosures.map((vc) => {
              const bs = vc.billingSummary;
              const isFlagged = bs.hasDiscrepancy;
              const isResolved = bs.reconciliationStatus === 'Discrepancy Resolved';
              return (
                <div key={vc.id} className="py-3 space-y-2 text-xs">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {vc.closureReference}
                      </span>{' '}
                      · <span className="font-medium">{vc.patientName}</span> ({vc.patientCode || vc.patientId}) ·{' '}
                      <span className="text-slate-500">{vc.visitDate}</span>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Invoices: {bs.linkedInvoiceIds.length} · Gross {formatPaiseINR(bs.grossBilledPaise)} ·
                        Net Collected {formatPaiseINR(bs.netCollectedPaise)} · Outstanding{' '}
                        <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {formatPaiseINR(bs.outstandingBalancePaise)}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          isFlagged
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : isResolved
                            ? 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                            : bs.reconciliationStatus === 'Settled'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {bs.reconciliationStatus}
                      </span>
                    </div>
                  </div>

                  {bs.duplicateInvoiceWarnings.length > 0 && (
                    <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded px-2.5 py-1.5">
                      Duplicate Invoice Warning: {bs.duplicateInvoiceWarnings.join('; ')}
                    </div>
                  )}

                  {bs.discrepancyNotes && (
                    <div className="text-[11px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 rounded px-2.5 py-1.5">
                      Discrepancy: {bs.discrepancyNotes}
                    </div>
                  )}

                  {bs.resolutionNotes && (
                    <div className="text-[11px] text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/60 rounded px-2.5 py-1.5">
                      Finance Resolution ({bs.resolvedByName || 'Finance'}): {bs.resolutionNotes}
                    </div>
                  )}

                  {isFlagged && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="text"
                        value={discrepancyNotesMap[vc.id] || ''}
                        onChange={(e) =>
                          setDiscrepancyNotesMap((prev) => ({
                            ...prev,
                            [vc.id]: e.target.value,
                          }))
                        }
                        placeholder="Enter Accountant/Admin discrepancy resolution notes (min 5 chars)..."
                        className="flex-1 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                      <button
                        type="button"
                        disabled={resolvingClosureId === vc.id}
                        onClick={() => handleResolveVisitDiscrepancy(vc.id)}
                        className="px-3 py-1.5 bg-teal-600 hover:bg-teal-500 disabled:opacity-60 text-white font-semibold rounded-lg text-xs shrink-0 cursor-pointer"
                      >
                        {resolvingClosureId === vc.id ? 'Resolving...' : 'Resolve Discrepancy'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Search and Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by invoice number, patient name or mobile..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto">
          <select
            aria-label="Filter by branch"
            value={selectedBranchFilter}
            onChange={(e) => setSelectedBranchFilter(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-hidden cursor-pointer"
          >
            <option value="all">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by transaction type"
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-hidden cursor-pointer"
          >
            <option value="all">All Profiles</option>
            <option value="both">Unified (OPD + Meds)</option>
            <option value="medicine_only">Pharmacy Only</option>
            <option value="consultation_only">Consultation Only</option>
            <option value="diagnostic_only">Diagnostic Tests (Lab)</option>
            <option value="imaging_only">Radiology &amp; Imaging</option>
            <option value="consultation_plus_imaging">Consultation + Imaging</option>
            <option value="procedure_service">Procedures / Labs</option>
            <option value="vaccination_service">Vaccination / Immunization</option>
            <option value="other_income">Other Income</option>
          </select>

          <select
            aria-label="Filter by status"
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-hidden cursor-pointer"
          >
            <option value="all">All Payment Status</option>
            <option value="Paid">Paid</option>
            <option value="Partial">Partial</option>
            <option value="Pending">Pending</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {/* Invoices Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/75 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-semibold">
                <th className="py-3 px-4 font-semibold">{t.billing.invoiceNumber}</th>
                <th className="py-3 px-4 font-semibold">{t.common.date}</th>
                <th className="py-3 px-4 font-semibold">Patient</th>
                <th className="py-3 px-4 font-semibold">Type</th>
                <th className="py-3 px-4 font-semibold">{t.common.status}</th>
                <th className="py-3 px-4 font-semibold text-right">Billed / Paid</th>
                <th className="py-3 px-4 font-semibold text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredInvoices.map((inv) => {
                const cancelled = isCancelledInvoice(inv);
                const paidPaise = getInvoicePaidPaise(inv, payments);
                const breakdown = getInvoiceFinancialBreakdownPaise(inv);
                const grandPaise = toPaise(inv.grandTotal);
                const duePaise = cancelled ? 0 : Math.max(0, grandPaise - paidPaise);
                const refundedPaise = toPaise(inv.refundedAmount || 0);
                const canRefund = !cancelled && paidPaise - refundedPaise > 0;
                const canCancel =
                  canApproveRefunds && !cancelled && paidPaise - refundedPaise === 0;
                const activeSupport = paymentSupportRecords.find(
                  (p) =>
                    p.id === inv.paymentSupportId ||
                    (p.invoiceId === inv.id && (p.status === 'Active' || p.status === 'Requested'))
                );
                const eligiblePatientApps =
                  canApplySubsidy && !cancelled && duePaise > 0 && !inv.financialAssistanceApplicationId
                    ? financialAssistanceApplications.filter(
                        (a) =>
                          a.patientId === inv.patientId &&
                          (a.status === 'Approved' || a.status === 'Partially Approved') &&
                          a.remainingApprovedAmountPaise > 0
                      )
                    : [];
                const linkedInsClaims = canViewInsurance
                  ? insuranceClaims.filter((c) => c.invoiceId === inv.id)
                  : [];

                const typeLabel =
                  inv.type === 'both'
                    ? 'Unified (OPD + Meds)'
                    : inv.type === 'consultation_only'
                    ? 'Consultation'
                    : inv.type === 'diagnostic_only'
                    ? 'Diagnostic Tests'
                    : inv.type === 'imaging_only'
                    ? 'Radiology & Imaging'
                    : inv.type === 'consultation_plus_imaging'
                    ? 'Consultation + Imaging'
                    : inv.type === 'vaccination_service'
                    ? 'Vaccination / Immunization'
                    : inv.type === 'procedure_service' || inv.type === 'other_income'
                    ? inv.serviceCategory || 'Procedures / Service'
                    : 'Pharmacy Only';

                return (
                  <tr
                    key={inv.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      <div>{inv.invoiceNumber}</div>
                      <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700">
                        {branches.find((b) => b.id === resolveRecordBranchId(inv.branchId))?.code || 'MAIN'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                      {inv.date} {inv.time}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {inv.patientName}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {inv.patientPhone}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-600 dark:text-slate-400">
                      <div>{typeLabel}</div>
                      <div className="text-[11px] text-slate-400">{inv.paymentMode}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex flex-col items-start gap-1">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium font-mono ${
                            cancelled
                              ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                              : inv.paymentStatus === 'Paid'
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                : inv.paymentStatus === 'Partial'
                                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                                  : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                          }`}
                        >
                          {cancelled ? 'Cancelled' : inv.paymentStatus}
                        </span>
                        {breakdown.subsidyPaise > 0 && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                            Subsidy -{formatPaise(breakdown.subsidyPaise)}
                          </span>
                        )}
                        {(activeSupport || inv.hasActivePaymentSupport) && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                            {activeSupport ? `${activeSupport.supportCode} (${activeSupport.status})` : 'Pay Plan Active'}
                          </span>
                        )}
                        {linkedInsClaims.map((claim) => (
                          <span
                            key={claim.id}
                            title={`Insurer Approved: ${formatPaise(claim.approvedAmountPaise)} · Settled: ${formatPaise(claim.settledAmountPaise)}`}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800"
                          >
                            <ShieldCheck className="w-2.5 h-2.5 shrink-0" />
                            <span>
                              {claim.claimNumber} · {claim.claimType} ({claim.status})
                            </span>
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      {breakdown.subsidyPaise > 0 && (
                        <div className="text-[10px] text-slate-400 line-through">
                          Gross {formatPaise(breakdown.grossTotalPaise)}
                        </div>
                      )}
                      <div className="font-bold text-slate-900 dark:text-white">
                        ₹{inv.grandTotal.toFixed(2)}
                      </div>
                      {duePaise > 0 && (
                        <div className="text-[11px] text-amber-600 dark:text-amber-400">
                          Paid ₹{fromPaise(paidPaise).toFixed(2)} · Due ₹{fromPaise(duePaise).toFixed(2)}
                        </div>
                      )}
                      {refundedPaise > 0 && (
                        <div className="text-[11px] text-rose-600 dark:text-rose-400">
                          Refunded -₹{fromPaise(refundedPaise).toFixed(2)}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {duePaise > 0 && (
                          <button
                            type="button"
                            onClick={() => openCollectModal(inv)}
                            className="px-2 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 rounded border border-emerald-200 dark:border-emerald-800 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CreditCard className="w-3 h-3" />
                            <span>Collect</span>
                          </button>
                        )}
                        {eligiblePatientApps.length > 0 && (
                          <button
                            type="button"
                            onClick={() => openSubsidyModal(inv)}
                            className="px-2 py-1 text-[11px] font-medium text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 rounded border border-teal-200 dark:border-teal-800 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <BadgeIndianRupee className="w-3 h-3" />
                            <span>Subsidy</span>
                          </button>
                        )}
                        {canRequestPaymentPlan && !cancelled && duePaise > 0 && !activeSupport && !inv.hasActivePaymentSupport && (
                          <button
                            type="button"
                            onClick={() => openPayPlanModal(inv)}
                            className="px-2 py-1 text-[11px] font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 rounded border border-blue-200 dark:border-blue-800 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CalendarClock className="w-3 h-3" />
                            <span>Pay Plan</span>
                          </button>
                        )}
                        {canRefund && (
                          <button
                            type="button"
                            onClick={() => openRefundModal(inv)}
                            className="px-2 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 rounded border border-rose-200 dark:border-rose-800 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Refund</span>
                          </button>
                        )}
                        {canCancel && (
                          <button
                            type="button"
                            onClick={() => {
                              setCancelTarget(inv);
                              setCancelReason('');
                              setModalError(null);
                            }}
                            className="px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <XCircle className="w-3 h-3" />
                            <span>Cancel</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setViewInvoice(inv)}
                          className="px-2.5 py-1 text-xs font-medium text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded border border-teal-200/80 dark:border-teal-800/80 inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{t.common.view}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {filteredInvoices.length === 0 && (
          <div className="py-12 px-4 text-center">
            <Receipt className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
            <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              No invoices match your search
            </h4>
            <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
              Create a new invoice for consultation fees, pharmacy dispenses, or procedures.
            </p>
            <button
              type="button"
              onClick={() => setIsNewModalOpen(true)}
              className="mt-4 px-3 py-1.5 text-xs bg-slate-900 dark:bg-teal-600 text-white rounded-lg font-medium inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.billing.createInvoice}</span>
            </button>
          </div>
        )}
      </div>

      {/* Collect Payment Modal */}
      {collectTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Collect Payment · {collectTarget.invoiceNumber}
                </h3>
                <p className="text-[11px] text-slate-500">{collectTarget.patientName}</p>
              </div>
              <button
                type="button"
                onClick={() => setCollectTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalError && (
              <div className="mb-3 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleCollectSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Amount Received (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={collectAmount}
                  onChange={(e) => setCollectAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Payment Mode</label>
                  <select
                    value={collectMode}
                    onChange={(e) =>
                      setCollectMode(e.target.value as Exclude<PaymentMode, 'Pending'>)
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="UPI">UPI / QR</option>
                    <option value="Cash">Cash</option>
                    <option value="Card">Card / POS</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Transaction Ref</label>
                  <input
                    type="text"
                    value={collectRef}
                    onChange={(e) => setCollectRef(e.target.value)}
                    placeholder="UPI/NEFT Ref #"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Remarks</label>
                <input
                  type="text"
                  value={collectNotes}
                  onChange={(e) => setCollectNotes(e.target.value)}
                  placeholder="Optional receipt notes"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCollectTarget(null)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-lg"
                >
                  Record Receipt
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Issue Refund / Credit Note Modal */}
      {refundTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Refund / Credit Note · {refundTarget.invoiceNumber}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Original invoice remains immutable; refund adjusts net collection.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalError && (
              <div className="mb-3 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleRefundSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Refund Amount (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={refundAmount}
                    onChange={(e) => setRefundAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Refund Channel</label>
                  <select
                    value={refundMode}
                    onChange={(e) =>
                      setRefundMode(e.target.value as Exclude<PaymentMode, 'Pending'>)
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Card">Card Reversal</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Reason for Credit Note *</label>
                <input
                  type="text"
                  required
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="e.g. Returned unopened medicine strip"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              {canApproveRefunds && (
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={approveNow}
                    onChange={(e) => setApproveNow(e.target.checked)}
                    className="rounded border-slate-300 text-teal-600"
                  />
                  <span>Approve immediately & deduct from net income</span>
                </label>
              )}
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setRefundTarget(null)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-semibold rounded-lg"
                >
                  Submit Credit Note
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Unpaid Invoice Modal (Admin / Accountant) */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Cancel Invoice · {cancelTarget.invoiceNumber}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Marks invoice Cancelled and restores billed pharmacy stock.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalError && (
              <div className="mb-3 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleCancelSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Cancellation Reason *</label>
                <input
                  type="text"
                  required
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="e.g. Duplicate billing entry prior to collection"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Keep Invoice
                </button>
                <button
                  type="submit"
                  disabled={cancelSubmitting}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-semibold rounded-lg"
                >
                  {cancelSubmitting ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Apply Financial Assistance Subsidy Modal */}
      {subsidyTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <BadgeIndianRupee className="w-4 h-4 text-teal-600" />
                  <span>{t.financialAssistance.applySubsidyBtn} · {subsidyTarget.invoiceNumber}</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  {subsidyTarget.patientName} · Gross ₹{subsidyTarget.grandTotal.toFixed(2)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubsidyTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalError && (
              <div className="mb-3 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleApplySubsidySubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Approved Assistance Application *</label>
                <select
                  value={subsidyAppId}
                  onChange={(e) => setSubsidyAppId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {financialAssistanceApplications
                    .filter(
                      (a) =>
                        a.patientId === subsidyTarget.patientId &&
                        (a.status === 'Approved' || a.status === 'Partially Approved') &&
                        a.remainingApprovedAmountPaise > 0
                    )
                    .map((app) => (
                      <option key={app.id} value={app.id}>
                        {app.applicationNumber} · {app.programName} (Avail {formatPaise(app.remainingApprovedAmountPaise)})
                      </option>
                    ))}
                </select>
              </div>

              {subsidyTarget.items.length > 0 && (
                <div>
                  <label className="block font-semibold mb-1">
                    Eligible Line Items (optional — leave unchecked for entire invoice)
                  </label>
                  <div className="max-h-28 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-lg p-2 space-y-1 bg-slate-50 dark:bg-slate-800/40">
                    {subsidyTarget.items.map((item, idx) => (
                      <label key={idx} className="flex items-center justify-between gap-2 cursor-pointer">
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={subsidyLineIndices.includes(idx)}
                            onChange={(e) =>
                              setSubsidyLineIndices((prev) =>
                                e.target.checked ? [...prev, idx] : prev.filter((i) => i !== idx)
                              )
                            }
                          />
                          <span>{item.medicineName}</span>
                        </span>
                        <span className="font-mono">₹{item.total.toFixed(2)}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold mb-1">
                  Override Subsidy Amount (₹, optional)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={subsidyAmountRupees}
                  onChange={(e) => setSubsidyAmountRupees(e.target.value)}
                  placeholder="Leave blank to apply maximum eligible subsidy"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>

              {subsidyPreview && (
                <div
                  className={`p-3 rounded-lg border space-y-1 ${
                    subsidyPreview.valid
                      ? 'bg-teal-50/70 dark:bg-teal-950/30 border-teal-200 dark:border-teal-800'
                      : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {subsidyPreview.valid ? (
                    <>
                      <div className="flex justify-between">
                        <span>{t.financialAssistance.originalGrossTotal}:</span>
                        <span className="font-mono">{formatPaise(subsidyPreview.grossTotalPaise)}</span>
                      </div>
                      <div className="flex justify-between font-semibold text-teal-700 dark:text-teal-300">
                        <span>{t.financialAssistance.approvedSubsidy}:</span>
                        <span className="font-mono">-{formatPaise(subsidyPreview.subsidyPaise)}</span>
                      </div>
                      <div className="flex justify-between font-bold border-t border-teal-200 dark:border-teal-800 pt-1">
                        <span>{t.financialAssistance.netPatientPayable}:</span>
                        <span className="font-mono">{formatPaise(subsidyPreview.netPatientPayablePaise)}</span>
                      </div>
                    </>
                  ) : (
                    <span>{subsidyPreview.message}</span>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSubsidyTarget(null)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={subsidyBusy || !subsidyPreview?.valid}
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-500 disabled:opacity-60 text-white font-semibold rounded-lg"
                >
                  {subsidyBusy ? 'Applying...' : 'Confirm Subsidy'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Create Payment Support Plan Modal */}
      {planTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-blue-600" />
                  <span>{t.financialAssistance.newPaymentSupportBtn} · {planTarget.invoiceNumber}</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  {planTarget.patientName} · Outstanding {formatPaise(getInvoiceFinancialBreakdownPaise(planTarget).balanceDuePaise)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlanTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalError && (
              <div className="mb-3 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handlePayPlanSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Support Type *</label>
                <select
                  value={planType}
                  onChange={(e) => setPlanType(e.target.value as PaymentSupportType)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="Partial Payment Plan">Partial Payment Plan</option>
                  <option value="Payment Deferral">Payment Deferral</option>
                  <option value="Due Date Extension">Due Date Extension</option>
                </select>
              </div>

              {planType === 'Partial Payment Plan' ? (
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-semibold mb-1">Down Pay (₹)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={planDownPayment}
                      onChange={(e) => setPlanDownPayment(e.target.value)}
                      className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Installments</label>
                    <input
                      type="number"
                      min="2"
                      max="12"
                      value={planInstallments}
                      onChange={(e) => setPlanInstallments(Number(e.target.value))}
                      className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Frequency</label>
                    <select
                      value={planFrequency}
                      onChange={(e) =>
                        setPlanFrequency(e.target.value as 'Weekly' | 'Bi-weekly' | 'Monthly')
                      }
                      className="w-full px-2 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      <option value="Weekly">Weekly</option>
                      <option value="Bi-weekly">Bi-weekly</option>
                      <option value="Monthly">Monthly</option>
                    </select>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block font-semibold mb-1">Extended Due Date *</label>
                  <input
                    type="date"
                    required
                    value={planExtendedDueDate}
                    onChange={(e) => setPlanExtendedDueDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold mb-1">Reason *</label>
                <textarea
                  rows={2}
                  required
                  value={planReason}
                  onChange={(e) => setPlanReason(e.target.value)}
                  placeholder="Describe patient hardship or scheduling need (min 5 chars)..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <p className="text-[11px] text-slate-500">
                {t.financialAssistance.separationNotice}
              </p>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setPlanTarget(null)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={planBusy}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-semibold rounded-lg"
                >
                  {planBusy ? 'Submitting...' : 'Submit Plan Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Invoice Form Modal */}
      <NewBillingModal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        onInvoiceCreated={(newInv) => {
          setViewInvoice(newInv);
        }}
      />

      {/* View & Print Tax Invoice Modal */}
      <InvoiceModal
        invoice={viewInvoice}
        isOpen={!!viewInvoice}
        onClose={() => setViewInvoice(null)}
      />
    </div>
  );
};
