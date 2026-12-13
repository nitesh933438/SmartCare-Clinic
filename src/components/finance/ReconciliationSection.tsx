import React, { useMemo, useState } from 'react';
import { useData } from '../../context/DataContext';
import { useAuth } from '../../context/AuthContext';
import {
  buildReconciliationRows,
  formatPaiseINR,
  ReconciliationItem,
  CLINIC_TODAY,
} from '../../lib/financeMath';
import { VerificationStatus } from '../../types/clinic';
import { CheckCircle2, AlertTriangle, ShieldAlert, X } from 'lucide-react';

export const ReconciliationSection: React.FC = () => {
  const {
    payments,
    refunds,
    expenses,
    supplierPayments,
    salaryPayments,
    updateReconciliationVerification,
  } = useData();
  const { currentUser } = useAuth();

  const canVerify = currentUser?.role === 'Admin' || currentUser?.role === 'Accountant';

  const [startDate, setStartDate] = useState('2026-03-01');
  const [endDate, setEndDate] = useState(CLINIC_TODAY);
  const [methodFilter, setMethodFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [verifyModalItem, setVerifyModalItem] = useState<ReconciliationItem | null>(null);
  const [bankRefInput, setBankRefInput] = useState('');
  const [verifyStatusChoice, setVerifyStatusChoice] = useState<VerificationStatus>('Verified');
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const allRows = useMemo(
    () =>
      buildReconciliationRows(
        payments,
        refunds,
        expenses,
        supplierPayments,
        canVerify ? salaryPayments : [],
        startDate || undefined,
        endDate || undefined
      ),
    [payments, refunds, expenses, supplierPayments, salaryPayments, canVerify, startDate, endDate]
  );

  const filteredRows = useMemo(() => {
    return allRows.filter((r) => {
      if (methodFilter !== 'all' && r.paymentMethod !== methodFilter) return false;
      if (sourceFilter !== 'all' && r.sourceType !== sourceFilter) return false;
      if (statusFilter === 'unreconciled') {
        if (r.verificationStatus === 'Verified') return false;
      } else if (statusFilter !== 'all' && r.verificationStatus !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [allRows, methodFilter, sourceFilter, statusFilter]);

  const totals = useMemo(() => {
    let inflowPaise = 0;
    let outflowPaise = 0;
    let recordedCount = 0;
    let disputedCount = 0;
    for (const r of filteredRows) {
      if (r.direction === 'Inflow') inflowPaise += r.amountPaise;
      else outflowPaise += r.amountPaise;
      if (r.verificationStatus === 'Recorded') recordedCount++;
      if (r.verificationStatus === 'Disputed') disputedCount++;
    }
    return {
      inflowPaise,
      outflowPaise,
      netPaise: inflowPaise - outflowPaise,
      recordedCount,
      disputedCount,
    };
  }, [filteredRows]);

  const handleOpenVerify = (item: ReconciliationItem, targetStatus: VerificationStatus) => {
    setVerifyModalItem(item);
    setVerifyStatusChoice(targetStatus);
    setBankRefInput('');
    setVerifyError(null);
  };

  const handleConfirmVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyModalItem || isSubmitting) return;
    setVerifyError(null);
    setIsSubmitting(true);
    try {
      await updateReconciliationVerification(
        verifyModalItem.sourceType,
        verifyModalItem.sourceId,
        verifyStatusChoice,
        currentUser?.name || 'Accountant',
        bankRefInput.trim() || undefined
      );
      setVerifyModalItem(null);
    } catch (err: unknown) {
      setVerifyError(err instanceof Error ? err.message : 'Verification update failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Explicit Manual Verification Disclaimer */}
      <div className="p-3.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
        <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-slate-900 dark:text-white">
            Manual Statement Reconciliation (No Live Bank API Sync):
          </span>{' '}
          Entries start as <span className="font-mono font-semibold">Recorded</span> when posted at
          the counter. Accountants and Admins mark entries as{' '}
          <span className="font-mono font-semibold">Verified</span> after checking physical cash
          scrolls, POS batch settlements, or bank statements, or flag mismatches as{' '}
          <span className="font-mono font-semibold">Disputed</span>.
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 font-medium">Total Inflows (Filtered)</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            {formatPaiseINR(totals.inflowPaise)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Patient cash, UPI, card &amp; NEFT</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 font-medium">Total Outflows (Filtered)</div>
          <div className="text-xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400 mt-1">
            {formatPaiseINR(totals.outflowPaise)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Refunds, OPEX, suppliers{canVerify ? ' & payroll' : ''}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 font-medium">Net Settlement Position</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {formatPaiseINR(totals.netPaise)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">{filteredRows.length} ledger rows</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 font-medium">Unreconciled / Disputed</div>
          <div className="text-xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
            {totals.recordedCount} Recorded · {totals.disputedCount} Disputed
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Awaiting bank/scroll audit</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter reconciliation payment method"
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5"
          >
            <option value="all">All Payment Modes</option>
            <option value="Cash">Cash</option>
            <option value="UPI">UPI</option>
            <option value="Card">Card</option>
            <option value="Bank Transfer">Bank Transfer</option>
            <option value="Cheque">Cheque</option>
          </select>

          <select
            aria-label="Filter reconciliation source type"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5"
          >
            <option value="all">All Sources</option>
            <option value="Patient Payment">Patient Payment</option>
            <option value="Patient Refund">Patient Refund</option>
            <option value="Supplier Payment">Supplier Payment</option>
            <option value="Operating Expense">Operating Expense</option>
            {canVerify && <option value="Staff Salary">Staff Salary</option>}
          </select>

          <select
            aria-label="Filter verification status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5"
          >
            <option value="all">All Verification States</option>
            <option value="unreconciled">Unreconciled Only</option>
            <option value="Recorded">Recorded</option>
            <option value="Verified">Verified</option>
            <option value="Disputed">Disputed</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            type="date"
            aria-label="Reconciliation start date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            aria-label="Reconciliation end date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                <th className="py-3 px-4 font-mono">Reference &amp; Date</th>
                <th className="py-3 px-4">Source Type</th>
                <th className="py-3 px-4">Party / Payee</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4 text-right font-mono">Amount (₹)</th>
                <th className="py-3 px-4">Verification</th>
                {canVerify && <th className="py-3 px-4 text-right">Audit Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={canVerify ? 7 : 6} className="py-8 text-center text-slate-500">
                    No reconciliation transactions match the active filters.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono whitespace-nowrap">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        {row.refNumber}
                      </div>
                      <div className="text-[11px] text-slate-400">{row.date}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-700 dark:text-slate-300">
                      {row.sourceType}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                      {row.partyName}
                    </td>
                    <td className="py-3 px-4 font-mono whitespace-nowrap text-slate-600 dark:text-slate-300">
                      {row.paymentMethod}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                        row.direction === 'Inflow'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {row.direction === 'Inflow' ? '+' : '-'}
                      {formatPaiseINR(row.amountPaise)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-mono border ${
                          row.verificationStatus === 'Verified'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : row.verificationStatus === 'Disputed'
                            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                            : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                        }`}
                      >
                        {row.verificationStatus}
                      </span>
                      {row.verifiedBy && (
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          By {row.verifiedBy}
                        </div>
                      )}
                    </td>
                    {canVerify && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {row.verificationStatus !== 'Verified' && (
                            <button
                              type="button"
                              onClick={() => handleOpenVerify(row, 'Verified')}
                              className="px-2 py-1 text-[11px] font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Verify</span>
                            </button>
                          )}
                          {row.verificationStatus !== 'Disputed' && (
                            <button
                              type="button"
                              onClick={() => handleOpenVerify(row, 'Disputed')}
                              className="px-2 py-1 text-[11px] font-medium bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 rounded inline-flex items-center gap-1 cursor-pointer"
                            >
                              <AlertTriangle className="w-3 h-3" />
                              <span>Dispute</span>
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Verification Confirmation Modal */}
      {verifyModalItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Mark {verifyStatusChoice} · {verifyModalItem.refNumber}
              </h3>
              <button
                type="button"
                onClick={() => setVerifyModalItem(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {verifyError && (
              <div className="mb-3 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                {verifyError}
              </div>
            )}

            <form onSubmit={handleConfirmVerify} className="space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <div className="font-semibold text-slate-900 dark:text-white">
                  {verifyModalItem.partyName}
                </div>
                <div className="text-slate-500 mt-0.5">
                  {verifyModalItem.sourceType} · {verifyModalItem.paymentMethod} ·{' '}
                  <span className="font-mono font-bold">
                    {formatPaiseINR(verifyModalItem.amountPaise)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  Bank Statement / Cash Scroll Ref (Optional)
                </label>
                <input
                  type="text"
                  value={bankRefInput}
                  onChange={(e) => setBankRefInput(e.target.value)}
                  placeholder="e.g., HDFC-STMT-0307-A2 or CASH-SCROLL-0307"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setVerifyModalItem(null)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={`px-4 py-2 text-white font-semibold rounded-lg cursor-pointer disabled:opacity-50 ${
                    verifyStatusChoice === 'Verified'
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : 'bg-rose-600 hover:bg-rose-500'
                  }`}
                >
                  {isSubmitting ? 'Updating...' : `Confirm ${verifyStatusChoice}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
