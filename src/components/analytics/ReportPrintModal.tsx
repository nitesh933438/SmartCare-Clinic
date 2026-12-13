import React, { useEffect } from 'react';
import { Printer, Download, X, Info } from 'lucide-react';
import { BuiltReportResult } from '../../lib/analyticsEngine';
import { useData } from '../../context/DataContext';
import { useAuth } from '../../context/AuthContext';

interface ReportPrintModalProps {
  report: BuiltReportResult | null;
  isOpen: boolean;
  canExport: boolean;
  onClose: () => void;
  onExportCSV: () => void;
  onTriggerPrint: () => Promise<void> | void;
}

export const ReportPrintModal: React.FC<ReportPrintModalProps> = ({
  report,
  isOpen,
  canExport,
  onClose,
  onExportCSV,
  onTriggerPrint,
}) => {
  const { clinicSettings, formatDateTime } = useData();
  const { currentUser } = useAuth();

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

  const generatedAt = formatDateTime(new Date().toISOString());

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
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-5xl shadow-2xl overflow-hidden my-8 print:my-0 print:border-0 print:shadow-none print:rounded-none"
      >
        {/* Toolbar (hidden when printing) */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/60 print:hidden">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Print / PDF Preview · {report.title}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Management Summary — Not an Audited Statutory Financial Statement
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onExportCSV}
              className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => onTriggerPrint()}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                canExport
                  ? 'bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white'
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
              }`}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close print preview"
              className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Canvas */}
        <div className="p-6 sm:p-8 space-y-5 bg-white text-slate-900">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <div className="text-lg font-bold text-slate-900">
                {clinicSettings.clinicName || 'SmartCare Clinic'}
              </div>
              <div className="text-xs text-slate-600 mt-0.5">
                {clinicSettings.address} · Tel: {clinicSettings.phone}
              </div>
              <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                {clinicSettings.gstin ? `GSTIN: ${clinicSettings.gstin}` : 'OPD & Pharmacy'}
                {clinicSettings.registrationNumber
                  ? ` · Reg: ${clinicSettings.registrationNumber}`
                  : ''}
              </div>
            </div>
            <div className="sm:text-right">
              <div className="text-sm font-bold text-slate-900">{report.title}</div>
              <div className="text-xs text-slate-600 font-mono mt-0.5">
                Period: {report.dateRangeLabel}
              </div>
              <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                Generated: {generatedAt} · By: {currentUser?.name || 'Authorized Staff'} (
                {currentUser?.role || 'Staff'})
              </div>
            </div>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 flex items-start gap-2">
            <Info className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
            <div>
              <strong>Calculation Formula:</strong> {report.calculationFormula}{' '}
              <span className="text-slate-500">
                (Internal Clinic Management Summary — Not an Audited Statutory Financial Statement.)
              </span>
            </div>
          </div>

          {report.summaryCards.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {report.summaryCards.map((card) => (
                <div key={card.label} className="p-3 border border-slate-200 rounded-lg">
                  <div className="text-[11px] text-slate-500">{card.label}</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {card.value}
                  </div>
                  {card.hint && (
                    <div className="text-[10px] text-slate-400 mt-0.5">{card.hint}</div>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="border border-slate-200 rounded-lg overflow-x-auto print:overflow-visible">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-semibold">
                  {report.headers.map((h) => (
                    <th key={h} className="py-2.5 px-3 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {report.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={Math.max(1, report.headers.length)}
                      className="py-8 text-center text-slate-500"
                    >
                      Zero matching records found in this date window.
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
                              ? 'font-mono tabular-nums font-medium whitespace-nowrap'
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

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-500 pt-3 border-t border-slate-200">
            <span>
              Total Rows: {report.rows.length} · Privacy Policy: Patient contact PII masked in
              analytics exports
            </span>
            <span className="font-mono">
              SmartCare Clinic BI Engine · Free-Tier Local &amp; Firestore Verified
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
