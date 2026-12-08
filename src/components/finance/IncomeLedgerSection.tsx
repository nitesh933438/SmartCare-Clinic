import React, { useMemo, useState } from 'react';
import { useData } from '../../context/DataContext';
import { useAuth } from '../../context/AuthContext';
import { computeIncomeSummary, formatPaiseINR, CLINIC_TODAY } from '../../lib/financeMath';
import { Download, Search, Info } from 'lucide-react';

type IncomeFocusFilter = 'all' | 'pharmacy' | 'consultation' | 'services';

export const IncomeLedgerSection: React.FC = () => {
  const { invoices, payments, refunds } = useData();
  const { currentUser } = useAuth();

  const defaultFocus: IncomeFocusFilter =
    currentUser?.role === 'Pharmacist'
      ? 'pharmacy'
      : currentUser?.role === 'Doctor'
      ? 'consultation'
      : 'all';

  const [focus, setFocus] = useState<IncomeFocusFilter>(defaultFocus);
  const [searchQuery, setSearchQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<string>('all');
  const [startDate, setStartDate] = useState('2026-03-01');
  const [endDate, setEndDate] = useState(CLINIC_TODAY);

  const summary = useMemo(
    () =>
      computeIncomeSummary(
        invoices,
        payments,
        refunds,
        startDate || undefined,
        endDate || undefined
      ),
    [invoices, payments, refunds, startDate, endDate]
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return summary.rows.filter((r) => {
      if (modeFilter !== 'all' && r.paymentMode !== modeFilter) return false;
      if (focus === 'pharmacy' && !r.categoryLabel.includes('Medicine') && !r.categoryLabel.includes('Pharmacy')) {
        return false;
      }
      if (focus === 'consultation' && !r.categoryLabel.includes('Consultation')) {
        return false;
      }
      if (
        focus === 'services' &&
        (r.categoryLabel === 'Medicine Sales' || r.categoryLabel === 'Consultation Fees')
      ) {
        return false;
      }
      if (
        q &&
        !r.invoiceNumber.toLowerCase().includes(q) &&
        !r.paymentId.toLowerCase().includes(q) &&
        !r.patientName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [summary.rows, focus, modeFilter, searchQuery]);

  const unpaidInvoices = useMemo(
    () => invoices.filter((i) => i.paymentStatus === 'Pending'),
    [invoices]
  );

  const handleExportCSV = () => {
    const headers = [
      'Receipt ID',
      'Date',
      'Invoice #',
      'Patient',
      'Income Category',
      'Payment Mode',
      'Invoice Total (INR)',
      'Received (INR)',
      'Approved Refund (INR)',
      'Net Received (INR)',
      'Status',
    ];
    const rows = filteredRows.map((r) => [
      r.paymentId,
      r.date,
      r.invoiceNumber,
      `"${r.patientName.replace(/"/g, '""')}"`,
      `"${r.categoryLabel}"`,
      r.paymentMode,
      (r.invoiceTotalPaise / 100).toFixed(2),
      (r.receivedPaise / 100).toFixed(2),
      (r.refundedPaise / 100).toFixed(2),
      (r.netPaise / 100).toFixed(2),
      r.invoiceStatus,
    ]);
    const csv =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csv));
    link.setAttribute('download', `SmartCare_Unified_Income_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-5">
      {/* Integrity Rule Notice */}
      <div className="p-3.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
        <Info className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-slate-900 dark:text-white">
            Cash-Collection Integrity Policy:
          </span>{' '}
          Income ledger counts only verified/received{' '}
          <span className="font-mono">PaymentRecord</span> receipts and deducts approved credit
          notes. Unpaid <span className="font-mono">Pending</span> invoices (
          {unpaidInvoices.length} currently pending) contribute ₹0.00 to received income and remain
          tracked under Patient Receivables.
        </div>
      </div>

      {/* 5 Income Categories + Totals */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 font-medium">Net Received Income</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            {formatPaiseINR(summary.breakdown.netCollectedPaise)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Gross {formatPaiseINR(summary.breakdown.grossCollectedPaise)} · Refunds -
            {formatPaiseINR(summary.breakdown.approvedRefundsPaise)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 font-medium">Consultation Fees</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {formatPaiseINR(summary.breakdown.consultationPaise)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">OPD doctor fee share</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 font-medium">Medicine Sales</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {formatPaiseINR(summary.breakdown.pharmacyPaise)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Pharmacy &amp; POS receipts</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 font-medium">
            Procedures, Diagnostics &amp; Other
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {formatPaiseINR(
              summary.breakdown.proceduresPaise +
                summary.breakdown.diagnosticsPaise +
                summary.breakdown.otherIncomePaise
            )}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Proc {formatPaiseINR(summary.breakdown.proceduresPaise)} · Diag{' '}
            {formatPaiseINR(summary.breakdown.diagnosticsPaise)}
          </div>
        </div>
      </div>

      {/* Filters & Stream Selector */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(
              [
                { id: 'all', label: 'Unified Streams' },
                { id: 'pharmacy', label: 'Medicine Sales' },
                { id: 'consultation', label: 'Consultations' },
                { id: 'services', label: 'Procedures & Other' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFocus(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                  focus === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search receipt, invoice or patient..."
              className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg w-56"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by payment mode"
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5"
          >
            <option value="all">All Modes</option>
            <option value="UPI">UPI</option>
            <option value="Cash">Cash</option>
            <option value="Card">Card</option>
            <option value="Bank Transfer">Bank Transfer</option>
          </select>

          <input
            type="date"
            aria-label="Income start date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5"
          />
          <input
            type="date"
            aria-label="Income end date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5"
          />

          <button
            type="button"
            onClick={handleExportCSV}
            className="px-3.5 py-1.5 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Unified Income Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                <th className="py-3 px-4 font-mono">Receipt &amp; Date</th>
                <th className="py-3 px-4">Invoice &amp; Patient</th>
                <th className="py-3 px-4">Income Category</th>
                <th className="py-3 px-4">Mode</th>
                <th className="py-3 px-4 text-right font-mono">Received (₹)</th>
                <th className="py-3 px-4 text-right font-mono">Refunded (₹)</th>
                <th className="py-3 px-4 text-right font-mono">Net (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    No received payment entries match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => (
                  <tr key={row.paymentId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono whitespace-nowrap">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        {row.paymentId}
                      </div>
                      <div className="text-[11px] text-slate-400">{row.date}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {row.patientName}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {row.invoiceNumber} · {row.invoiceStatus}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                      {row.categoryLabel}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {row.paymentMode}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                      {formatPaiseINR(row.receivedPaise)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400 whitespace-nowrap">
                      {row.refundedPaise > 0 ? `-${formatPaiseINR(row.refundedPaise)}` : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                      {formatPaiseINR(row.netPaise)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
