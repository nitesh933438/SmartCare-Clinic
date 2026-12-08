import React, { useMemo, useState } from 'react';
import { useData } from '../../context/DataContext';
import { useAuth } from '../../context/AuthContext';
import {
  CLINIC_TODAY,
  CLINIC_YESTERDAY,
  CLINIC_MONTH_PREFIX,
  computeIncomeSummary,
  computeExpenseSummary,
  computeSupplierPayablesPaise,
  formatPaiseINR,
} from '../../lib/financeMath';
import { ArrowUpRight, ArrowDownRight, Calendar } from 'lucide-react';

type DatePreset = 'today' | 'month' | 'custom' | 'all';

function computeComparisonLabel(currentPaise: number, previousPaise: number): {
  text: string;
  direction: 'up' | 'down' | 'flat';
} {
  if (previousPaise <= 0) {
    if (currentPaise <= 0) return { text: 'No activity yesterday (06 Mar)', direction: 'flat' };
    return { text: 'Prior day (06 Mar) baseline ₹0.00', direction: 'flat' };
  }
  const diff = currentPaise - previousPaise;
  const pct = (diff / previousPaise) * 100;
  const sign = pct > 0 ? '+' : '';
  return {
    text: `${sign}${pct.toFixed(1)}% vs 06 Mar (${formatPaiseINR(previousPaise)})`,
    direction: diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat',
  };
}

export const FinancialDashboardSection: React.FC = () => {
  const {
    invoices,
    payments,
    refunds,
    expenses,
    salaryPayments,
    supplierPayments,
    suppliers,
    purchaseInvoices,
    medicines,
  } = useData();
  const { currentUser } = useAuth();

  const [preset, setPreset] = useState<DatePreset>('month');
  const [customStart, setCustomStart] = useState('2026-03-01');
  const [customEnd, setCustomEnd] = useState(CLINIC_TODAY);

  const canViewPayroll =
    currentUser?.role === 'Admin' || currentUser?.role === 'Accountant';
  const visibleSalaries = canViewPayroll ? salaryPayments : [];

  const { startDate, endDate, periodLabel } = useMemo(() => {
    if (preset === 'today') {
      return {
        startDate: CLINIC_TODAY,
        endDate: CLINIC_TODAY,
        periodLabel: `Today (${CLINIC_TODAY})`,
      };
    }
    if (preset === 'month') {
      return {
        startDate: `${CLINIC_MONTH_PREFIX}-01`,
        endDate: `${CLINIC_MONTH_PREFIX}-31`,
        periodLabel: 'March 2026 (MTD)',
      };
    }
    if (preset === 'custom') {
      return {
        startDate: customStart || undefined,
        endDate: customEnd || undefined,
        periodLabel: `${customStart || 'Start'} to ${customEnd || 'End'}`,
      };
    }
    return {
      startDate: undefined,
      endDate: undefined,
      periodLabel: 'All Recorded Periods',
    };
  }, [preset, customStart, customEnd]);

  // Fixed Today & Yesterday summaries for reliable comparison
  const todayIncome = useMemo(
    () => computeIncomeSummary(invoices, payments, refunds, CLINIC_TODAY, CLINIC_TODAY),
    [invoices, payments, refunds]
  );
  const yesterdayIncome = useMemo(
    () => computeIncomeSummary(invoices, payments, refunds, CLINIC_YESTERDAY, CLINIC_YESTERDAY),
    [invoices, payments, refunds]
  );
  const todayExpense = useMemo(
    () =>
      computeExpenseSummary(
        expenses,
        visibleSalaries,
        supplierPayments,
        CLINIC_TODAY,
        CLINIC_TODAY
      ),
    [expenses, visibleSalaries, supplierPayments]
  );
  const yesterdayExpense = useMemo(
    () =>
      computeExpenseSummary(
        expenses,
        visibleSalaries,
        supplierPayments,
        CLINIC_YESTERDAY,
        CLINIC_YESTERDAY
      ),
    [expenses, visibleSalaries, supplierPayments]
  );

  // Month MTD summaries
  const monthIncome = useMemo(
    () =>
      computeIncomeSummary(
        invoices,
        payments,
        refunds,
        `${CLINIC_MONTH_PREFIX}-01`,
        `${CLINIC_MONTH_PREFIX}-31`
      ),
    [invoices, payments, refunds]
  );
  const monthExpense = useMemo(
    () =>
      computeExpenseSummary(
        expenses,
        visibleSalaries,
        supplierPayments,
        `${CLINIC_MONTH_PREFIX}-01`,
        `${CLINIC_MONTH_PREFIX}-31`
      ),
    [expenses, visibleSalaries, supplierPayments]
  );

  // Filtered period summary for breakdown widgets
  const filteredIncome = useMemo(
    () => computeIncomeSummary(invoices, payments, refunds, startDate, endDate),
    [invoices, payments, refunds, startDate, endDate]
  );
  const filteredExpense = useMemo(
    () =>
      computeExpenseSummary(expenses, visibleSalaries, supplierPayments, startDate, endDate),
    [expenses, visibleSalaries, supplierPayments, startDate, endDate]
  );

  // Cumulative balances across all invoices & suppliers
  const allTimeIncome = useMemo(
    () => computeIncomeSummary(invoices, payments, refunds),
    [invoices, payments, refunds]
  );
  const supplierOutstandingPaise = useMemo(
    () => computeSupplierPayablesPaise(suppliers, purchaseInvoices),
    [suppliers, purchaseInvoices]
  );

  const todayNetBalancePaise =
    todayIncome.breakdown.netCollectedPaise - todayExpense.totalOperatingExpensePaise;
  const incomeComparison = computeComparisonLabel(
    todayIncome.breakdown.netCollectedPaise,
    yesterdayIncome.breakdown.netCollectedPaise
  );
  const expenseComparison = computeComparisonLabel(
    todayExpense.totalOperatingExpensePaise,
    yesterdayExpense.totalOperatingExpensePaise
  );

  const otherServicePaise =
    filteredIncome.breakdown.proceduresPaise +
    filteredIncome.breakdown.diagnosticsPaise +
    filteredIncome.breakdown.otherIncomePaise;

  const totalBreakdownPaise = Math.max(
    1,
    filteredIncome.breakdown.pharmacyPaise +
      filteredIncome.breakdown.consultationPaise +
      otherServicePaise
  );

  const paymentModes = [
    { key: 'UPI', label: 'UPI / QR', color: 'bg-teal-600' },
    { key: 'Cash', label: 'Cash Drawer', color: 'bg-emerald-600' },
    { key: 'Card', label: 'Card / POS', color: 'bg-blue-600' },
    { key: 'Bank Transfer', label: 'Bank Transfer (NEFT)', color: 'bg-slate-700 dark:bg-slate-400' },
  ];
  const totalMethodCollectionsPaise = Math.max(
    1,
    paymentModes.reduce(
      (sum, m) => sum + (filteredIncome.paymentMethodBreakdownPaise[m.key] || 0),
      0
    )
  );

  return (
    <div className="space-y-6">
      {/* Date Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <Calendar className="w-4 h-4 text-teal-600 shrink-0" />
          <span className="font-semibold">Analysis Window:</span>
          <span className="font-mono text-slate-900 dark:text-white">{periodLabel}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(
              [
                { id: 'today', label: 'Today (07 Mar)' },
                { id: 'month', label: 'This Month' },
                { id: 'custom', label: 'Custom Range' },
                { id: 'all', label: 'All Time' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setPreset(btn.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  preset === btn.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                aria-label="Dashboard start date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                aria-label="Dashboard end date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5"
              />
            </div>
          )}
        </div>
      </div>

      {/* Primary Daily & Monthly KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 font-medium">Today&apos;s Net Income</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            {formatPaiseINR(todayIncome.breakdown.netCollectedPaise)}
          </div>
          <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {incomeComparison.direction === 'up' && <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600" />}
            {incomeComparison.direction === 'down' && <ArrowDownRight className="w-3.5 h-3.5 text-rose-600" />}
            <span>{incomeComparison.text}</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 font-medium">Today&apos;s Approved Expenses</div>
          <div className="text-xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400 mt-1">
            {formatPaiseINR(todayExpense.totalOperatingExpensePaise)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {expenseComparison.text}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 font-medium">Today&apos;s Net Balance</div>
          <div
            className={`text-xl font-bold font-mono tabular-nums mt-1 ${
              todayNetBalancePaise >= 0
                ? 'text-slate-900 dark:text-white'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatPaiseINR(todayNetBalancePaise)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Received minus approved OPEX ({CLINIC_TODAY})
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 font-medium">Monthly Net Income (Mar 2026)</div>
          <div className="text-xl font-bold font-mono tabular-nums text-teal-600 dark:text-teal-400 mt-1">
            {formatPaiseINR(monthIncome.breakdown.netCollectedPaise)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Monthly expenses: {formatPaiseINR(monthExpense.totalOperatingExpensePaise)}
          </div>
        </div>
      </div>

      {/* Receivables, Payables & Period Revenue Mix */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 font-medium">Patient Balances Due</div>
          <div className="text-lg font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
            {formatPaiseINR(allTimeIncome.breakdown.patientOutstandingPaise)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Unpaid &amp; partial invoices</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 font-medium">Supplier Payables Due</div>
          <div className="text-lg font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400 mt-1">
            {formatPaiseINR(supplierOutstandingPaise)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Active vendor credit dues</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 font-medium">Pharmacy Sales (Period)</div>
          <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {formatPaiseINR(filteredIncome.breakdown.pharmacyPaise)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Net after approved refunds</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 font-medium">Consultation Income</div>
          <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {formatPaiseINR(filteredIncome.breakdown.consultationPaise)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Doctor OPD fees received</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 font-medium">Other Service Income</div>
          <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {formatPaiseINR(otherServicePaise)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Procedures, ECG &amp; diagnostics</div>
        </div>
      </div>

      {/* Visual Breakdowns: Revenue Streams & Payment Methods */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Payment Method Breakdown */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Payment Method Collection Breakdown
              </h3>
              <p className="text-[11px] text-slate-500">
                Actual gross receipts collected across active period ({periodLabel})
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
              {formatPaiseINR(filteredIncome.breakdown.grossCollectedPaise)}
            </span>
          </div>

          <div className="space-y-3">
            {paymentModes.map((mode) => {
              const amtPaise = filteredIncome.paymentMethodBreakdownPaise[mode.key] || 0;
              const pct = ((amtPaise / totalMethodCollectionsPaise) * 100).toFixed(1);
              return (
                <div key={mode.key} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {mode.label}
                    </span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-white font-semibold">
                      {formatPaiseINR(amtPaise)}{' '}
                      <span className="text-slate-400 font-normal">({pct}%)</span>
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${mode.color}`}
                      style={{ width: `${Math.min(100, Number(pct))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Income Stream Mix & Expense Outflow Summary */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Period Revenue Mix &amp; Operating Cost Ratio
              </h3>
              <p className="text-[11px] text-slate-500">
                Only paid receipts and approved operating expenses included
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-teal-600 dark:text-teal-400 tabular-nums">
              Net {formatPaiseINR(filteredIncome.breakdown.netCollectedPaise)}
            </span>
          </div>

          <div className="space-y-3 text-xs">
            {[
              {
                label: 'Pharmacy Medicine Sales',
                paise: filteredIncome.breakdown.pharmacyPaise,
                bar: 'bg-emerald-600',
              },
              {
                label: 'Doctor OPD Consultations',
                paise: filteredIncome.breakdown.consultationPaise,
                bar: 'bg-blue-600',
              },
              {
                label: 'Procedures, Labs & Other Income',
                paise: otherServicePaise,
                bar: 'bg-teal-600',
              },
            ].map((stream) => {
              const pct = ((stream.paise / totalBreakdownPaise) * 100).toFixed(1);
              return (
                <div key={stream.label} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {stream.label}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      {formatPaiseINR(stream.paise)}{' '}
                      <span className="text-slate-400 font-normal">({pct}%)</span>
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${stream.bar}`}
                      style={{ width: `${Math.min(100, Number(pct))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-2 text-xs">
            <div>
              <span className="text-slate-400 block">Approved OPEX</span>
              <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                {formatPaiseINR(filteredExpense.approvedOpexPaise)}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Supplier Settlements</span>
              <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                {formatPaiseINR(filteredExpense.supplierPaymentsPaise)}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">
                {canViewPayroll ? 'Paid Payroll' : 'Approved Refunds'}
              </span>
              <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                {canViewPayroll
                  ? formatPaiseINR(filteredExpense.paidSalaryPaise)
                  : formatPaiseINR(filteredIncome.breakdown.approvedRefundsPaise)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Clinical Performance & Dispense Volume Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
            Top Dispensed Formulations (Catalogue Benchmark)
          </h3>
          <div className="space-y-3 text-xs">
            {medicines.slice(0, 5).map((med, idx) => {
              const volume = 140 - idx * 22;
              const pct = (volume / 140) * 100;
              return (
                <div key={med.id} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {idx + 1}. {med.name}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {volume} units · ₹{(volume * med.sellingPrice).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-teal-600 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
            Specialist OPD Throughput
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            <div className="py-3 flex items-center justify-between">
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">Dr. Rajesh Sharma</div>
                <div className="text-[11px] text-slate-500">
                  Chief Doctor · General Internal Medicine
                </div>
              </div>
              <div className="text-right font-mono tabular-nums">
                <span className="font-bold text-slate-900 dark:text-white block">
                  246 Consultations
                </span>
                <span className="text-[11px] text-teal-600 dark:text-teal-400">
                  Avg OPD time: 13.5 mins
                </span>
              </div>
            </div>

            <div className="py-3 flex items-center justify-between">
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">
                  Dr. Sneha Kulkarni
                </div>
                <div className="text-[11px] text-slate-500">
                  Consultant Doctor · Pediatrics &amp; Neonatology
                </div>
              </div>
              <div className="text-right font-mono tabular-nums">
                <span className="font-bold text-slate-900 dark:text-white block">
                  162 Consultations
                </span>
                <span className="text-[11px] text-teal-600 dark:text-teal-400">
                  Avg OPD time: 16.0 mins
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
