import React from 'react';
import {
  DiagnosticResultRecord,
  ImagingReportRecord,
  PatientPortalVisitSummaryView,
} from '../../types/clinic';
import { formatPaiseINR } from '../../lib/financeMath';
import {
  FileSignature,
  CheckCircle2,
  FlaskConical,
  Scan,
  CalendarCheck2,
  Printer,
  Clock,
} from 'lucide-react';

interface PatientVisitSummarySectionProps {
  summaries: PatientPortalVisitSummaryView[];
  formatDate: (d: string) => string;
  onSelectLabReport: (res: DiagnosticResultRecord) => void;
  onSelectImagingReport: (rep: ImagingReportRecord) => void;
}

export const PatientVisitSummarySection: React.FC<PatientVisitSummarySectionProps> = ({
  summaries,
  formatDate,
  onSelectLabReport,
  onSelectImagingReport,
}) => {
  const signedSummaries = summaries.filter((s) => Boolean(s.dischargeSummary));

  if (signedSummaries.length === 0 && summaries.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4">
      {signedSummaries.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FileSignature className="w-4 h-4 text-teal-600" />
                <span>Doctor-Signed Discharge &amp; Visit Summaries ({signedSummaries.length})</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Only doctor-approved visit summaries and verified released test reports appear here. Drafts and internal staff notes are never shared.
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer print:hidden"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Summary</span>
            </button>
          </div>

          <div className="space-y-4">
            {signedSummaries.map((item) => {
              const ds = item.dischargeSummary!;
              return (
                <div
                  key={ds.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 space-y-3 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-2.5">
                    <div>
                      <div className="font-mono text-[11px] text-teal-700 dark:text-teal-400 font-semibold">
                        {ds.summaryReference} · Visit {formatDate(item.visitDate)}
                        {ds.versionNumber > 1 ? ` · Amended v${ds.versionNumber}` : ''}
                      </div>
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                        {ds.approvedDiagnosis}
                      </h3>
                      <div className="text-[11px] text-slate-500">
                        Signed by {ds.approvedByDoctorName || ds.doctorName}
                        {ds.approvedAtUtc ? ` · ${ds.approvedAtUtc.slice(0, 10)}` : ''}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0">
                      <CheckCircle2 className="w-3 h-3" />
                      Doctor Approved
                    </span>
                  </div>

                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-400 mb-0.5">
                      Treatment &amp; Care Plan Summary
                    </div>
                    <p className="text-slate-700 dark:text-slate-300">{ds.treatmentSummary}</p>
                  </div>

                  {ds.patientFacingNotes && (
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                      <div className="text-[10px] font-bold uppercase text-slate-400 mb-0.5">
                        Patient Care Guidance
                      </div>
                      <p className="text-slate-700 dark:text-slate-300">{ds.patientFacingNotes}</p>
                    </div>
                  )}

                  {item.approvedPrescriptions.length > 0 && (
                    <div>
                      <div className="text-[10px] font-bold uppercase text-slate-400 mb-1">
                        Approved Medications · Pharmacy Status: {item.dispensingStatus}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {item.approvedPrescriptions.map((rx, idx) => (
                          <div
                            key={idx}
                            className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px]"
                          >
                            <strong>{rx.medicineName}</strong> ({rx.dosage}) · {rx.frequency} ·{' '}
                            {rx.duration}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {(item.verifiedLabReports.length > 0 ||
                    item.verifiedImagingReports.length > 0 ||
                    item.pendingInvestigationsNotice.length > 0) && (
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        Investigations &amp; Reports
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {item.verifiedLabReports.map((lab) => (
                          <button
                            key={lab.id}
                            type="button"
                            onClick={() => onSelectLabReport(lab)}
                            className="px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <FlaskConical className="w-3 h-3 text-emerald-600" />
                            <span>View Lab Report {lab.reportNumber}</span>
                          </button>
                        ))}
                        {item.verifiedImagingReports.map((img) => (
                          <button
                            key={img.id}
                            type="button"
                            onClick={() => onSelectImagingReport(img)}
                            className="px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Scan className="w-3 h-3 text-emerald-600" />
                            <span>View Imaging {img.reportNumber}</span>
                          </button>
                        ))}
                        {item.pendingInvestigationsNotice.map((notice, idx) => (
                          <span
                            key={idx}
                            className="px-2.5 py-1 rounded bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-[11px] flex items-center gap-1"
                          >
                            <Clock className="w-3 h-3" />
                            <span>{notice}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-700 text-[11px]">
                    <div className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <CalendarCheck2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      <span>
                        {ds.followUpInstructions || 'Follow standard OPD advice'}
                        {ds.recommendedFollowUpDate
                          ? ` · Target: ${formatDate(ds.recommendedFollowUpDate)}`
                          : ''}
                      </span>
                    </div>
                    {item.grossBilledPaise > 0 && (
                      <div className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        Billed {formatPaiseINR(item.grossBilledPaise)} · Paid{' '}
                        {formatPaiseINR(item.netPaidPaise)}
                        {item.outstandingBalancePaise > 0
                          ? ` · Due ${formatPaiseINR(item.outstandingBalancePaise)}`
                          : ' · Settled'}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
