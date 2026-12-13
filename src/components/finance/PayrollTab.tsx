import React, { useState } from 'react';
import { useData } from '../../context/DataContext';
import { useAuth } from '../../context/AuthContext';
import { SalaryPayment } from '../../types/clinic';
import { toPaise, fromPaise, sumPaise, formatPaiseINR } from '../../lib/financeMath';
import {
  ShieldAlert,
  Plus,
  X,
  Users,
  Banknote,
  CheckCircle2,
  Clock,
  Lock,
} from 'lucide-react';

export const PayrollTab: React.FC = () => {
  const { salaryPayments, staff, addSalaryPayment } = useData();
  const { currentUser } = useAuth();

  const isAuthorizedForPayroll =
    currentUser?.role === 'Admin' || currentUser?.role === 'Accountant';

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedStaffId, setSelectedStaffId] = useState(staff[0]?.id || 'st-1');
  const [salaryPeriod, setSalaryPeriod] = useState('March 2026');
  const [grossAmount, setGrossAmount] = useState<number>(35000);
  const [deductions, setDeductions] = useState<number>(0);
  const [paymentDate, setPaymentDate] = useState('2026-03-07');
  const [paymentMethod, setPaymentMethod] =
    useState<SalaryPayment['paymentMethod']>('Bank Transfer');
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<SalaryPayment['paymentStatus']>('Paid');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Strict privacy wall for non-Admin/Accountant roles
  if (!isAuthorizedForPayroll) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center shadow-xs">
        <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 flex items-center justify-center mx-auto mb-3">
          <Lock className="w-6 h-6" />
        </div>
        <h3 className="text-base font-bold text-slate-900 dark:text-white">
          Staff Payroll & Compensation Restricted
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-1.5">
          Individual staff salary disbursements and payroll ledgers are strictly restricted to
          <span className="font-semibold text-slate-700 dark:text-slate-200"> Admin </span>
          and
          <span className="font-semibold text-slate-700 dark:text-slate-200"> Accountant </span>
          roles. Your current role ({currentUser?.role || 'Staff'}) does not have authorization to
          view or record payroll data.
        </p>
      </div>
    );
  }

  const paidRows = salaryPayments.filter((s) => s.paymentStatus === 'Paid');
  const totalGrossPaise = sumPaise(paidRows.map((s) => s.grossAmount));
  const totalDeductionsPaise = sumPaise(paidRows.map((s) => s.deductions));
  const totalNetPaise = sumPaise(paidRows.map((s) => s.netAmount));

  const previewNetPaise = Math.max(0, toPaise(grossAmount) - toPaise(deductions));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError(null);

    const chosenStaff = staff.find((s) => s.id === selectedStaffId);
    if (!chosenStaff) {
      setFormError('Please select a staff member.');
      return;
    }
    if (toPaise(grossAmount) <= 0) {
      setFormError('Gross salary amount must be greater than zero.');
      return;
    }
    if (toPaise(deductions) < 0 || toPaise(deductions) > toPaise(grossAmount)) {
      setFormError('Deductions cannot be negative or exceed gross salary.');
      return;
    }

    setIsSubmitting(true);
    try {
      await addSalaryPayment({
        staffId: chosenStaff.id,
        staffName: chosenStaff.name,
        staffRole: String(chosenStaff.role),
        salaryPeriod: salaryPeriod.trim() || 'March 2026',
        grossAmount: fromPaise(toPaise(grossAmount)),
        deductions: fromPaise(toPaise(deductions)),
        paymentDate,
        paymentMethod,
        paymentRef: paymentRef.trim() || `SAL-NEFT-${Date.now().toString().slice(-5)}`,
        paymentStatus,
        recordedBy: currentUser?.name || 'Accountant',
        notes: notes.trim() || undefined,
      });

      setIsModalOpen(false);
      setPaymentRef('');
      setNotes('');
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to save salary payment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Privacy Notice Banner */}
      <div className="p-3.5 rounded-xl bg-slate-900 dark:bg-slate-800/80 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs">
          <ShieldAlert className="w-4 h-4 text-teal-400 shrink-0" />
          <span>
            Confidential Payroll Ledger · Visible exclusively to Admin & Accountant terminals
          </span>
        </div>
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="px-3.5 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Record Salary Payment</span>
        </button>
      </div>

      {/* Payroll KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">Total Gross Payroll (Paid)</span>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {formatPaiseINR(totalGrossPaise)}
          </div>
          <span className="text-[11px] text-slate-400 mt-0.5 block">
            {paidRows.length} salary disbursements processed
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">Payroll Deductions / TDS</span>
          <div className="text-xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
            {formatPaiseINR(totalDeductionsPaise)}
          </div>
          <span className="text-[11px] text-slate-400 mt-0.5 block">
            Leave adjustments & statutory deductions
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">Net Salary Disbursed</span>
          <div className="text-xl font-bold font-mono tabular-nums text-teal-600 dark:text-teal-400 mt-1">
            {formatPaiseINR(totalNetPaise)}
          </div>
          <span className="text-[11px] text-slate-400 mt-0.5 block">
            Synced with clinic Cash Flow summary
          </span>
        </div>
      </div>

      {/* Salary Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/75 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                <th className="py-3 px-4 font-mono">Payment ID</th>
                <th className="py-3 px-4">Staff Member</th>
                <th className="py-3 px-4">Salary Period</th>
                <th className="py-3 px-4 font-mono">Pay Date</th>
                <th className="py-3 px-4 text-right font-mono">Gross (₹)</th>
                <th className="py-3 px-4 text-right font-mono">Deductions (₹)</th>
                <th className="py-3 px-4 text-right font-mono">Net Paid (₹)</th>
                <th className="py-3 px-4">Method & Ref</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {salaryPayments.map((sal) => (
                <tr key={sal.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                  <td className="py-3 px-4 font-mono font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {sal.paymentId}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {sal.staffName}
                    </div>
                    <div className="text-[11px] text-slate-400">{sal.staffRole}</div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-slate-700 dark:text-slate-300">
                    {sal.salaryPeriod}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                    {sal.paymentDate}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    ₹{sal.grossAmount.toFixed(2)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400 whitespace-nowrap">
                    -₹{sal.deductions.toFixed(2)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                    ₹{sal.netAmount.toFixed(2)}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="text-slate-700 dark:text-slate-300">{sal.paymentMethod}</div>
                    <div className="text-[11px] font-mono text-slate-400">{sal.paymentRef}</div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-medium border ${
                        sal.paymentStatus === 'Paid'
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                      }`}
                    >
                      {sal.paymentStatus === 'Paid' ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <Clock className="w-3 h-3" />
                      )}
                      <span>{sal.paymentStatus}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Salary Payment Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <div className="flex items-center gap-2">
                <Banknote className="w-4 h-4 text-teal-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Record Staff Salary Payment
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="mb-3 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Staff Member *</label>
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-slate-400 shrink-0" />
                  <select
                    value={selectedStaffId}
                    onChange={(e) => setSelectedStaffId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.role})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Salary Period *</label>
                  <input
                    type="text"
                    required
                    value={salaryPeriod}
                    onChange={(e) => setSalaryPeriod(e.target.value)}
                    placeholder="March 2026"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Payment Date *</label>
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Gross Salary (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={grossAmount}
                    onChange={(e) => setGrossAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Deductions (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={deductions}
                    onChange={(e) => setDeductions(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex justify-between font-mono font-bold text-slate-900 dark:text-white">
                <span>Computed Net Pay:</span>
                <span className="text-teal-600 dark:text-teal-400 tabular-nums">
                  {formatPaiseINR(previewNetPaise)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Payment Method</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) =>
                      setPaymentMethod(e.target.value as SalaryPayment['paymentMethod'])
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Cheque">Cheque</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Status</label>
                  <select
                    value={paymentStatus}
                    onChange={(e) =>
                      setPaymentStatus(e.target.value as SalaryPayment['paymentStatus'])
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="Paid">Paid</option>
                    <option value="Pending">Pending</option>
                    <option value="On Hold">On Hold</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Transaction / UTR Reference</label>
                <input
                  type="text"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder="NEFT-SAL-..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional payroll notes"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-slate-900 dark:bg-teal-600 text-white font-semibold rounded-lg disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Save Salary Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
