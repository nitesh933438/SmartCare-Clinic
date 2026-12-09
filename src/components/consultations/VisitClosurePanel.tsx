import React, { useMemo, useRef, useState } from 'react';
import {
  Consultation,
  DischargeSummaryRecord,
  StaffRole,
  VisitClosureRecord,
} from '../../types/clinic';
import { VisitClosureReadinessReport } from '../../lib/visitClosure';
import { formatPaiseINR } from '../../lib/financeMath';
import {
  CheckCircle2,
  AlertTriangle,
  Lock,
  FileSignature,
  Receipt,
  FlaskConical,
  Pill,
  CalendarCheck2,
  ShieldCheck,
  Loader2,
  AlertCircle,
} from 'lucide-react';

interface VisitClosurePanelProps {
  consultation: Consultation;
  readiness: VisitClosureReadinessReport | null;
  existingClosure: VisitClosureRecord | null;
  existingSummary: DischargeSummaryRecord | null;
  actorRole?: StaffRole;
  isDoctor: boolean;
  onCloseVisit: (params: {
    consultationId: string;
    pendingNonCriticalJustification?: string;
    idempotencyKey?: string;
  }) => Promise<VisitClosureRecord>;
  onResolveBillingDiscrepancy: (params: {
    closureId: string;
    resolutionNotes: string;
  }) => Promise<VisitClosureRecord>;
  onOpenDischargeSummary: () => void;
}

export const VisitClosurePanel: React.FC<VisitClosurePanelProps> = ({
  consultation,
  readiness,
  existingClosure,
  existingSummary,
  actorRole,
  isDoctor,
  onCloseVisit,
  onResolveBillingDiscrepancy,
  onOpenDischargeSummary,
}) => {
  const [justification, setJustification] = useState('');
  const [isClosing, setIsClosing] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);
  const [closeSuccess, setCloseSuccess] = useState<string | null>(null);

  const [resolutionNotes, setResolutionNotes] = useState('');
  const [isResolvingBilling, setIsResolvingBilling] = useState(false);
  const [billingError, setBillingError] = useState<string | null>(null);

  const closureIdemKeyRef = useRef<string>(
    `vc_${consultation.id}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
  );

  const isClosed = existingClosure?.status === 'Closed';
  const canReconcileBilling = actorRole === 'Accountant' || actorRole === 'Admin';

  const displayBilling = existingClosure?.billingSummary || readiness?.billingSummary;
  const displayDocs = existingClosure?.documentationCheck || readiness?.documentationCheck;
  const displayRx = existingClosure?.prescriptionSummary || readiness?.prescriptionSummary;
  const displayInv = existingClosure?.investigationSummary || readiness?.investigationSummary;
  const displayFu = existingClosure?.followUpSummary || readiness?.followUpSummary;

  const pendingItems = useMemo(() => {
    if (existingClosure?.status === 'Closed') return existingClosure.pendingNonCriticalItems;
    return readiness?.pendingNonCriticalItems || [];
  }, [existingClosure, readiness]);

  const handleCloseVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCloseError(null);
    setCloseSuccess(null);
    setIsClosing(true);
    try {
      const closed = await onCloseVisit({
        consultationId: consultation.id,
        pendingNonCriticalJustification: justification,
        idempotencyKey: closureIdemKeyRef.current,
      });
      setCloseSuccess(`Visit finalized (${closed.closureReference}).`);
      setJustification('');
    } catch (err: any) {
      setCloseError(err?.message || 'Unable to close visit.');
    } finally {
      setIsClosing(false);
    }
  };

  const handleResolveDiscrepancy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!existingClosure) return;
    setBillingError(null);
    setIsResolvingBilling(true);
    try {
      await onResolveBillingDiscrepancy({
        closureId: existingClosure.id,
        resolutionNotes,
      });
      setResolutionNotes('');
    } catch (err: any) {
      setBillingError(err?.message || 'Unable to resolve billing discrepancy.');
    } finally {
      setIsResolvingBilling(false);
    }
  };

  if (!readiness && !existingClosure) return null;

  return (
    <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Visit Closure, Discharge &amp; Reconciliation
            </h3>
            <p className="text-[11px] text-slate-500">
              {isClosed && existingClosure
                ? `Closed ${existingClosure.closureReference} by ${existingClosure.closedByName} (${existingClosure.closedAtUtc})`
                : 'Doctor-verified clinical closure separate from billing reconciliation'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`px-2 py-0.5 rounded text-[11px] font-semibold whitespace-nowrap shrink-0 ${
              isClosed
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
            }`}
          >
            {isClosed ? 'Visit Closed' : 'Open for Closure'}
          </span>
          <button
            type="button"
            onClick={onOpenDischargeSummary}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileSignature className="w-3.5 h-3.5 text-teal-600" />
            <span>
              {existingSummary
                ? `Discharge Summary (${existingSummary.status}${
                    existingSummary.versionNumber > 1 ? ` v${existingSummary.versionNumber}` : ''
                  })`
                : 'Author Discharge Summary'}
            </span>
          </button>
        </div>
      </div>

      {/* Consolidated Status Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Documentation & Rx */}
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" />
              Mandatory Documentation
            </span>
            <span
              className={`font-semibold text-[11px] ${
                displayDocs?.complete
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {displayDocs?.complete ? 'Complete' : 'Incomplete'}
            </span>
          </div>
          {!displayDocs?.complete && displayDocs?.missingFields.length ? (
            <div className="text-[11px] text-rose-700 dark:text-rose-300">
              Missing: {displayDocs.missingFields.join(', ')}
            </div>
          ) : (
            <div className="text-[11px] text-slate-600 dark:text-slate-400">
              Chief complaints, diagnosis, clinical notes &amp; attending physician verified.
            </div>
          )}

          {displayRx && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <span className="text-slate-600 dark:text-slate-300 flex items-center gap-1">
                <Pill className="w-3.5 h-3.5 text-slate-400" />
                Rx: {displayRx.prescriptionStatus} ({displayRx.prescriptionCount})
              </span>
              <span className="font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                Dispensing: {displayRx.dispensingStatus}
              </span>
            </div>
          )}
        </div>

        {/* Investigations & Follow-Up */}
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <FlaskConical className="w-3.5 h-3.5 text-blue-600" />
              Investigations Verification
            </span>
            <span className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
              Lab {displayInv?.verifiedLabCount ?? 0}/{displayInv?.labOrdersCount ?? 0} · Img{' '}
              {displayInv?.verifiedRadiologyCount ?? 0}/{displayInv?.radiologyOrdersCount ?? 0}
            </span>
          </div>
          {displayInv && displayInv.items.length > 0 ? (
            <div className="space-y-1 max-h-24 overflow-y-auto">
              {displayInv.items.map((item) => (
                <div
                  key={`${item.kind}-${item.orderId}`}
                  className="text-[11px] flex items-center justify-between gap-2"
                >
                  <span className="truncate text-slate-700 dark:text-slate-300">
                    [{item.kind === 'Laboratory' ? 'Lab' : 'Img'}] {item.orderNumber}
                  </span>
                  <span
                    className={`shrink-0 font-semibold ${
                      item.verificationStatus === 'Verified'
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : item.verificationStatus === 'Cancelled'
                          ? 'text-slate-400'
                          : 'text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {item.verificationStatus}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-[11px] text-slate-500">No Lab or Radiology orders linked.</div>
          )}

          {displayFu && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between text-[11px]">
              <span className="text-slate-600 dark:text-slate-300 flex items-center gap-1">
                <CalendarCheck2 className="w-3.5 h-3.5 text-teal-600" />
                Follow-up: {displayFu.statusSummary}
              </span>
              {displayFu.recommendedDate && (
                <span className="font-mono text-slate-500">{displayFu.recommendedDate}</span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Integer-Paise Billing Reconciliation Card */}
      {displayBilling && (
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Receipt className="w-4 h-4 text-teal-600" />
              Visit Billing Reconciliation
            </span>
            <span
              className={`px-2 py-0.5 rounded text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                displayBilling.hasDiscrepancy
                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                  : displayBilling.outstandingBalancePaise > 0
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
              }`}
            >
              {displayBilling.reconciliationStatus}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-800/50">
              <div className="text-slate-500">Consultation</div>
              <div className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                {formatPaiseINR(displayBilling.consultationPaise)}
              </div>
            </div>
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-800/50">
              <div className="text-slate-500">Medicines</div>
              <div className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                {formatPaiseINR(displayBilling.medicinePaise)}
              </div>
            </div>
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-800/50">
              <div className="text-slate-500">Lab &amp; Radiology</div>
              <div className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                {formatPaiseINR(displayBilling.laboratoryPaise + displayBilling.radiologyPaise)}
              </div>
            </div>
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-800/50">
              <div className="text-slate-500">Outstanding</div>
              <div
                className={`font-mono font-bold tabular-nums ${
                  displayBilling.outstandingBalancePaise > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {formatPaiseINR(displayBilling.outstandingBalancePaise)}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
            <span>
              Gross: <strong className="font-mono tabular-nums">{formatPaiseINR(displayBilling.grossBilledPaise)}</strong> ·
              Collected: <strong className="font-mono tabular-nums">{formatPaiseINR(displayBilling.paymentsReceivedPaise)}</strong> ·
              Refunded: <strong className="font-mono tabular-nums">{formatPaiseINR(displayBilling.approvedRefundsPaise)}</strong> ·
              Net: <strong className="font-mono tabular-nums">{formatPaiseINR(displayBilling.netCollectedPaise)}</strong>
            </span>
            {displayBilling.linkedInvoiceNumbers.length > 0 && (
              <span className="font-mono text-slate-500">
                Invoices: {displayBilling.linkedInvoiceNumbers.join(', ')}
              </span>
            )}
          </div>

          {displayBilling.discrepancyNotes && (
            <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-800 dark:text-rose-200">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Reconciliation Notice</span>
              </div>
              <p className="mt-0.5">{displayBilling.discrepancyNotes}</p>
              {displayBilling.resolvedByName && (
                <p className="mt-1 text-emerald-700 dark:text-emerald-300 font-medium">
                  Resolved by {displayBilling.resolvedByName} ({displayBilling.resolvedByRole}) at{' '}
                  {displayBilling.resolvedAtUtc}: {displayBilling.resolutionNotes}
                </p>
              )}
            </div>
          )}

          {existingClosure && displayBilling.hasDiscrepancy && canReconcileBilling && (
            <form onSubmit={handleResolveDiscrepancy} className="space-y-2 pt-1">
              {billingError && (
                <div className="text-rose-600 dark:text-rose-400 text-[11px]">{billingError}</div>
              )}
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="Accountant/Admin reconciliation resolution notes (min 5 chars)..."
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
                <button
                  type="submit"
                  disabled={isResolvingBilling || resolutionNotes.trim().length < 5}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {isResolvingBilling ? 'Saving...' : 'Resolve Discrepancy'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Pending Non-Critical Items & Doctor Closure Control */}
      {pendingItems.length > 0 && (
        <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/20 space-y-1.5">
          <div className="font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>Open Non-Critical Post-Visit Items ({pendingItems.length})</span>
          </div>
          <ul className="list-disc pl-5 text-[11px] text-amber-800 dark:text-amber-300 space-y-0.5">
            {pendingItems.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
          {isClosed && existingClosure?.pendingNonCriticalJustification && (
            <div className="text-[11px] text-slate-700 dark:text-slate-300 pt-1">
              <strong>Doctor Closure Justification:</strong>{' '}
              {existingClosure.pendingNonCriticalJustification}
            </div>
          )}
        </div>
      )}

      {!isClosed && readiness && (
        <div className="space-y-2.5">
          {readiness.blockingReasons.length > 0 && (
            <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-800 dark:text-rose-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>Closure Blocked:</strong> {readiness.blockingReasons.join(' ')}
              </div>
            </div>
          )}

          {closeError && (
            <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-800 dark:text-rose-200">
              {closeError}
            </div>
          )}
          {closeSuccess && (
            <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-[11px] text-emerald-800 dark:text-emerald-200">
              {closeSuccess}
            </div>
          )}

          {isDoctor ? (
            <form onSubmit={handleCloseVisit} className="space-y-2.5">
              {readiness.requiresJustification && (
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Doctor Justification to Close with Open Non-Critical Items *
                  </label>
                  <textarea
                    rows={2}
                    required
                    minLength={5}
                    value={justification}
                    onChange={(e) => setJustification(e.target.value)}
                    placeholder="Document why closing visit while pending non-critical orders/items remain open (pending orders stay active)..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">
                  Pending Lab/Imaging orders and scheduled appointments remain untouched unless separately cancelled.
                </span>
                <button
                  type="submit"
                  disabled={
                    isClosing ||
                    readiness.blockingReasons.length > 0 ||
                    (readiness.requiresJustification && justification.trim().length < 5)
                  }
                  className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {isClosing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Lock className="w-3.5 h-3.5" />
                  )}
                  <span>{isClosing ? 'Finalizing...' : 'Finalize & Close Visit'}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="text-[11px] text-slate-500 italic">
              Only an authorized Doctor can finalize visit closure.
            </div>
          )}
        </div>
      )}

      {isClosed && existingClosure && existingClosure.auditTrail.length > 0 && (
        <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 space-y-1 text-[11px]">
          <div className="font-semibold text-slate-700 dark:text-slate-200">
            Closure &amp; Reconciliation Audit Log
          </div>
          {existingClosure.auditTrail.map((entry) => (
            <div key={entry.id} className="text-slate-600 dark:text-slate-400">
              <span className="font-mono text-slate-500">{entry.timestampUtc}</span> ·{' '}
              <strong>{entry.action}</strong> by {entry.actorName} ({entry.actorRole})
              {entry.notes ? ` — ${entry.notes}` : ''}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
