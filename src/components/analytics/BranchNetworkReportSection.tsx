import React, { useState } from 'react';
import { useData } from '../../context/DataContext';
import { useAuth } from '../../context/AuthContext';
import { formatPaiseINR, fromPaise } from '../../lib/financeMath';
import { buildReportCsvContent, triggerCsvDownload } from '../../lib/reportExporter';
import { Building2, Download, Info, Lock, CheckCircle2, AlertTriangle } from 'lucide-react';

export const BranchNetworkReportSection: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    branches,
    clinicSettings,
    getBranchOperationalReport,
    recordReportExportAudit,
    canPerform,
    formatDateTime,
  } = useData();

  const [selectedBranchId, setSelectedBranchId] = useState<string>('all');
  const [exportStatus, setExportStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const canViewFinance =
    currentUser?.role === 'Admin' || currentUser?.role === 'Accountant';
  const canExport = canPerform('reports', 'export');

  const { summaries, consolidated } = getBranchOperationalReport(selectedBranchId);

  const handleExportCsv = async () => {
    setExportStatus(null);
    const headers = canViewFinance
      ? [
          'Branch ID',
          'Branch Name',
          'Visits',
          'Appointments',
          'Dispensings',
          'Stock Units',
          'Stock Cost Value (INR)',
          'Active Invoices',
          'Invoiced Billed Total (INR)',
          'Cash Collected Gross (INR)',
          'Approved Refunds (INR)',
          'Net Collected Revenue (INR)',
          'Outstanding Receivables (INR)',
          'Approved Operating Expenses (INR)',
        ]
      : [
          'Branch ID',
          'Branch Name',
          'Visits',
          'Appointments',
          'Dispensings',
          'Stock Units',
        ];

    const rowsToExport = [...summaries, ...(selectedBranchId === 'all' ? [consolidated] : [])];
    const rows = rowsToExport.map((row) =>
      canViewFinance
        ? [
            row.branchId,
            row.branchName,
            String(row.visitsCount),
            String(row.appointmentsCount),
            String(row.dispensingsCount),
            String(row.stockUnits),
            fromPaise(row.stockValuePaise).toFixed(2),
            String(row.invoicesCount),
            fromPaise(row.invoicedPaise).toFixed(2),
            fromPaise(row.collectedPaise).toFixed(2),
            fromPaise(row.refundedPaise).toFixed(2),
            fromPaise(row.netRevenuePaise).toFixed(2),
            fromPaise(row.outstandingPaise).toFixed(2),
            fromPaise(row.expensesPaise).toFixed(2),
          ]
        : [
            row.branchId,
            row.branchName,
            String(row.visitsCount),
            String(row.appointmentsCount),
            String(row.dispensingsCount),
            String(row.stockUnits),
          ]
    );

    try {
      await recordReportExportAudit({
        reportId: 'financial_summary',
        reportTitle: `Branch Network ${canViewFinance ? 'Financial & Operational' : 'Operational'} Report`,
        format: 'CSV',
        dateRangeLabel: selectedBranchId === 'all' ? 'All Branches (Consolidated)' : selectedBranchId,
        rowCount: rows.length,
      });

      const csvContent = buildReportCsvContent({
        clinicName: clinicSettings.clinicName || 'SmartCare Clinic',
        reportId: 'financial_summary',
        reportTitle: `Branch Network Summary (${selectedBranchId === 'all' ? 'Consolidated' : selectedBranchId})`,
        dateRangeLabel: 'Live Recorded Clinic Dataset',
        generatedAt: formatDateTime(new Date().toISOString()),
        generatedBy: `${currentUser?.name || 'Staff'} (${currentUser?.role || 'Staff'})`,
        headers,
        rows,
      });

      triggerCsvDownload(`SmartCare_Branch_Network_${selectedBranchId}_${Date.now()}.csv`, csvContent);
      setExportStatus({
        type: 'success',
        text: 'Branch network report exported as CSV and logged to audit trail.',
      });
    } catch (err: unknown) {
      setExportStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to export branch report.',
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Controls & Accounting Basis Note */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Multi-Branch Operational &amp; Financial Consolidation
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Exact integer-paise aggregation across branches. Invoiced (accrual billings) and Cash Collected (receipts) are tracked strictly separately.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Select branch scope"
            value={selectedBranchId}
            onChange={(e) => setSelectedBranchId(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <option value="all">All Branches (Consolidated Network)</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code}){!b.active ? ' [Inactive]' : ''}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
              canExport
                ? 'bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700'
            }`}
          >
            {!canExport && <Lock className="w-3.5 h-3.5" />}
            <Download className="w-3.5 h-3.5" />
            <span>Export Branch CSV</span>
          </button>
        </div>
      </div>

      {exportStatus && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
            exportStatus.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
          }`}
        >
          {exportStatus.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{exportStatus.text}</span>
        </div>
      )}

      {/* Consolidated Totals Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">
            {selectedBranchId === 'all' ? 'Network Clinical Volume' : 'Branch Clinical Volume'}
          </span>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {selectedBranchId === 'all'
              ? consolidated.visitsCount
              : summaries[0]?.visitsCount ?? 0}{' '}
            Visits
          </div>
          <span className="text-[11px] text-slate-400 mt-0.5 block">
            {selectedBranchId === 'all'
              ? consolidated.appointmentsCount
              : summaries[0]?.appointmentsCount ?? 0}{' '}
            Appointments ·{' '}
            {selectedBranchId === 'all'
              ? consolidated.dispensingsCount
              : summaries[0]?.dispensingsCount ?? 0}{' '}
            Dispensings
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">Branch Stock Units</span>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {(selectedBranchId === 'all'
              ? consolidated.stockUnits
              : summaries[0]?.stockUnits ?? 0
            ).toLocaleString()}{' '}
            Units
          </div>
          <span className="text-[11px] text-slate-400 mt-0.5 block">
            {canViewFinance
              ? `Cost Value: ${formatPaiseINR(
                  selectedBranchId === 'all'
                    ? consolidated.stockValuePaise
                    : summaries[0]?.stockValuePaise ?? 0
                )}`
              : 'Live branch-allocated lot inventory'}
          </span>
        </div>

        {canViewFinance ? (
          <>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
              <span className="text-xs text-slate-500 font-medium">
                Invoiced Total vs Cash Collected
              </span>
              <div className="text-xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
                {formatPaiseINR(
                  selectedBranchId === 'all'
                    ? consolidated.collectedPaise
                    : summaries[0]?.collectedPaise ?? 0
                )}
              </div>
              <span className="text-[11px] text-slate-400 mt-0.5 block">
                Billed:{' '}
                {formatPaiseINR(
                  selectedBranchId === 'all'
                    ? consolidated.invoicedPaise
                    : summaries[0]?.invoicedPaise ?? 0
                )}{' '}
                · Due:{' '}
                {formatPaiseINR(
                  selectedBranchId === 'all'
                    ? consolidated.outstandingPaise
                    : summaries[0]?.outstandingPaise ?? 0
                )}
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
              <span className="text-xs text-slate-500 font-medium">
                Net Collected Revenue vs Opex
              </span>
              <div className="text-xl font-bold font-mono tabular-nums text-teal-600 dark:text-teal-400 mt-1">
                {formatPaiseINR(
                  selectedBranchId === 'all'
                    ? consolidated.netRevenuePaise
                    : summaries[0]?.netRevenuePaise ?? 0
                )}
              </div>
              <span className="text-[11px] text-slate-400 mt-0.5 block">
                Approved Opex:{' '}
                {formatPaiseINR(
                  selectedBranchId === 'all'
                    ? consolidated.expensesPaise
                    : summaries[0]?.expensesPaise ?? 0
                )}{' '}
                · Refunds:{' '}
                {formatPaiseINR(
                  selectedBranchId === 'all'
                    ? consolidated.refundedPaise
                    : summaries[0]?.refundedPaise ?? 0
                )}
              </span>
            </div>
          </>
        ) : (
          <div className="sm:col-span-2 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center gap-2 text-xs text-slate-500">
            <Lock className="w-4 h-4 shrink-0 text-slate-400" />
            <span>
              Financial totals (Invoiced, Cash Collected, Refunds, and Approved Expenses) are restricted to Admin and Accountant roles.
            </span>
          </div>
        )}
      </div>

      {/* Per-Branch Breakdown Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Branch-by-Branch Performance Breakdown ({summaries.length})
          </h3>
          <span className="text-[11px] text-slate-400 flex items-center gap-1">
            <Info className="w-3.5 h-3.5 text-teal-600" />
            Cancelled invoices, failed payments &amp; unapproved expenses/refunds excluded
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                <th className="py-2.5 px-4">Branch</th>
                <th className="py-2.5 px-3 text-right font-mono">Visits</th>
                <th className="py-2.5 px-3 text-right font-mono">Appts</th>
                <th className="py-2.5 px-3 text-right font-mono">Dispenses</th>
                <th className="py-2.5 px-3 text-right font-mono">Stock Units</th>
                {canViewFinance && (
                  <>
                    <th className="py-2.5 px-3 text-right font-mono">Invoiced</th>
                    <th className="py-2.5 px-3 text-right font-mono">Collected</th>
                    <th className="py-2.5 px-3 text-right font-mono">Refunds</th>
                    <th className="py-2.5 px-3 text-right font-mono">Net Revenue</th>
                    <th className="py-2.5 px-3 text-right font-mono">Receivables</th>
                    <th className="py-2.5 px-4 text-right font-mono">Approved Opex</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {summaries.map((row) => {
                const branchObj = branches.find((b) => b.id === row.branchId);
                return (
                  <tr key={row.branchId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <span>{row.branchName}</span>
                        {branchObj && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            {branchObj.code}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">{row.branchId}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{row.visitsCount}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{row.appointmentsCount}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{row.dispensingsCount}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{row.stockUnits}</td>
                    {canViewFinance && (
                      <>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {formatPaiseINR(row.invoicedPaise)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold">
                          {formatPaiseINR(row.collectedPaise)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400">
                          {formatPaiseINR(row.refundedPaise)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-teal-700 dark:text-teal-300 font-bold">
                          {formatPaiseINR(row.netRevenuePaise)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                          {formatPaiseINR(row.outstandingPaise)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {formatPaiseINR(row.expensesPaise)}
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}

              {selectedBranchId === 'all' && summaries.length > 0 && (
                <tr className="bg-slate-50 dark:bg-slate-800/70 font-bold text-slate-900 dark:text-white border-t-2 border-slate-200 dark:border-slate-700">
                  <td className="py-3 px-4 whitespace-nowrap">{consolidated.branchName}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{consolidated.visitsCount}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{consolidated.appointmentsCount}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{consolidated.dispensingsCount}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{consolidated.stockUnits}</td>
                  {canViewFinance && (
                    <>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {formatPaiseINR(consolidated.invoicedPaise)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatPaiseINR(consolidated.collectedPaise)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400">
                        {formatPaiseINR(consolidated.refundedPaise)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-teal-700 dark:text-teal-300">
                        {formatPaiseINR(consolidated.netRevenuePaise)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                        {formatPaiseINR(consolidated.outstandingPaise)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatPaiseINR(consolidated.expensesPaise)}
                      </td>
                    </>
                  )}
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
