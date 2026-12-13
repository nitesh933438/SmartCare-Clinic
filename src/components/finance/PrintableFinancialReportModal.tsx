import React, { useEffect } from 'react';
import { Printer, Download, X } from 'lucide-react';

export interface PrintableReportData {
  id: string;
  title: string;
  subtitle: string;
  dateRangeLabel: string;
  headers: string[];
  rows: string[][];
  summaryPairs: Array<{ label: string; value: string }>;
}

interface PrintableFinancialReportModalProps {
  report: PrintableReportData | null;
  isOpen: boolean;
  onClose: () => void;
  onExportCSV: () => void;
}

export const PrintableFinancialReportModal: React.FC<PrintableFinancialReportModalProps> = ({
  report,
  isOpen,
  onClose,
  onExportCSV,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !report) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={report.title}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden my-8 print:my-0 print:border-0 print:shadow-none print:rounded-none"
      >
        {/* Toolbar (hidden on print) */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/60 print:hidden">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Printable Report Preview · {report.title}
            </h3>
            <p className="text-[11px] text-slate-500">
              Management Summary — Not an Audited Statutory Financial Statement
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onExportCSV}
              className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-1.5 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close financial report preview"
              className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="p-6 sm:p-8 space-y-6 bg-white text-slate-900">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <div className="text-lg font-bold text-slate-900">SmartCare Clinic &amp; Pharmacy</div>
              <div className="text-xs text-slate-500 mt-0.5">
                MG Road, Pune · GSTIN: 27AABCS1429B1Z2 · DL: MH-PUN-2024-8812
              </div>
            </div>
            <div className="sm:text-right">
              <div className="text-sm font-bold text-slate-900">{report.title}</div>
              <div className="text-xs text-slate-500 font-mono mt-0.5">
                Period: {report.dateRangeLabel}
              </div>
            </div>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
            <strong>Management Summary — Not an Audited Statutory Financial Statement.</strong>{' '}
            {report.subtitle}
          </div>

          {/* Summary Strip */}
          {report.summaryPairs.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {report.summaryPairs.map((pair) => (
                <div key={pair.label} className="p-3 border border-slate-200 rounded-lg">
                  <div className="text-[11px] text-slate-500">{pair.label}</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {pair.value}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Data Table */}
          <div className="border border-slate-200 rounded-lg overflow-x-auto print:overflow-visible">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-semibold">
                  {report.headers.map((h) => (
                    <th key={h} className="py-2.5 px-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {report.rows.length === 0 ? (
                  <tr>
                    <td colSpan={report.headers.length} className="py-6 text-center text-slate-500">
                      No rows found for this report period.
                    </td>
                  </tr>
                ) : (
                  report.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className={`py-2 px-3 ${
                            cell.startsWith('₹') || cell.startsWith('-₹')
                              ? 'font-mono tabular-nums font-medium'
                              : ''
                          }`}
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-3 border-t border-slate-200">
            <span>Generated by SmartCare Clinic Financial Module</span>
            <span className="font-mono">
              Disclaimer: Internal Clinic Management Summary Only
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
