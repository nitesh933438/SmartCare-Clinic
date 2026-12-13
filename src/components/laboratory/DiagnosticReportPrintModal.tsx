import React, { useEffect } from 'react';
import { DiagnosticOrder, DiagnosticResultRecord } from '../../types/clinic';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { isSafeLogoUrl } from '../../lib/clinicFormatting';
import { canActorViewInternalLabNotes } from '../../lib/laboratory';
import { X, Printer, ShieldCheck, AlertTriangle, FlaskConical, History } from 'lucide-react';

interface DiagnosticReportPrintModalProps {
  result: DiagnosticResultRecord | null;
  order?: DiagnosticOrder | null;
  isOpen: boolean;
  onClose: () => void;
  hideInternalNotes?: boolean;
}

export const DiagnosticReportPrintModal: React.FC<DiagnosticReportPrintModalProps> = ({
  result,
  order,
  isOpen,
  onClose,
  hideInternalNotes = false,
}) => {
  const { currentUser, isPatientSession } = useAuth();
  const { clinicSettings, branches, diagnosticSamples, formatDateTime, formatDate } = useData();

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

  if (!isOpen || !result) return null;

  const isVerified =
    result.verificationStatus === 'Verified' && result.processingStatus === 'Completed';
  const isAmendedPending = result.verificationStatus === 'Amended';
  const isDraftProcessing =
    result.processingStatus !== 'Completed' && !isVerified && !isAmendedPending;

  const statusBadgeText = isVerified
    ? result.isAmended
      ? 'DOCTOR VERIFIED (AMENDED)'
      : 'DOCTOR VERIFIED'
    : isAmendedPending
    ? 'AMENDED — PENDING RE-VERIFICATION'
    : isDraftProcessing
    ? `DRAFT (${result.processingStatus.toUpperCase()})`
    : 'UNVERIFIED — PRELIMINARY';

  const canSeeInternalNotes =
    !hideInternalNotes &&
    !isPatientSession &&
    canActorViewInternalLabNotes(
      currentUser
        ? {
            uid: currentUser.uid || currentUser.id,
            name: currentUser.name,
            role: currentUser.role,
            status: currentUser.status,
            department: currentUser.department,
            labAuthorized: currentUser.labAuthorized,
          }
        : null
    );

  const canSeeClinicalCriticalStatus = !hideInternalNotes && !isPatientSession;

  const linkedSample = diagnosticSamples.find(
    (s) => s.id === result.sampleId || s.sampleId === result.sampleId
  );
  const performingBranch = branches.find((b) => b.id === result.performingBranchId);
  const orderingBranch = branches.find((b) => b.id === result.orderingBranchId);

  const handlePrint = () => {
    window.print();
  };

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
        aria-label="Diagnostic Laboratory Report"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden my-6 print:shadow-none print:m-0 print:max-w-none print:border-0 print:rounded-none"
      >
        {/* Top Action Bar (hidden on print) */}
        <div className="p-4 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <FlaskConical className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Diagnostic Laboratory Report (A4 Printable)
            </span>
            <span className="text-slate-400">·</span>
            <span
              className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                isVerified
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  : isAmendedPending
                  ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                  : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
              }`}
            >
              {statusBadgeText}
            </span>
            {(result.revisionNumber || 1) > 1 && (
              <>
                <span className="text-slate-400">·</span>
                <span className="font-mono text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                  Revision #{result.revisionNumber}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-1.5 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              <span>Print / Export PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 rounded-md cursor-pointer"
              aria-label="Close report modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable A4 Sheet */}
        <div className="p-6 sm:p-10 space-y-5 bg-white text-slate-900 font-sans print:p-5 print:space-y-4">
          {/* Verification Status Banner */}
          {isVerified ? (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  {result.isAmended
                    ? `DOCTOR VERIFIED AMENDED REPORT (REV #${result.revisionNumber})`
                    : 'DOCTOR VERIFIED LABORATORY REPORT'}
                </span>
              </div>
              <div className="font-mono text-[11px]">
                Verified by {result.verifiedByName || 'Attending Physician'} ·{' '}
                {result.verifiedAt ? formatDateTime(result.verifiedAt) : 'Timestamp on file'}
              </div>
            </div>
          ) : isAmendedPending ? (
            <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-300 text-indigo-900 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">
                  AMENDED REPORT (REV #{result.revisionNumber}) — AWAITING RE-VERIFICATION
                </div>
                <p className="text-[11px] mt-0.5">
                  This verified report was amended by {result.amendedByName || 'a clinician'} and is
                  currently withheld from the Patient Portal until explicit re-verification.
                </p>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">
                  {isDraftProcessing
                    ? `DRAFT LABORATORY REPORT — STATUS: ${result.processingStatus.toUpperCase()}`
                    : 'UNVERIFIED — PENDING DOCTOR VERIFICATION'}
                </div>
                <p className="text-[11px] mt-0.5">
                  This laboratory report is preliminary ({result.processingStatus}) and has not been
                  verified by an authorized physician. It is withheld from the Patient Portal until
                  doctor sign-off.
                </p>
              </div>
            </div>
          )}

          {/* Critical Result Acknowledgement Status (Authorized Clinical Staff Only — Never Exposed to Patients) */}
          {canSeeClinicalCriticalStatus && result.isCritical && (
            <div
              className={`p-3 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
                result.criticalAckStatus === 'Acknowledged'
                  ? 'bg-slate-50 border-rose-300 text-slate-900'
                  : 'bg-rose-50 border-rose-400 text-rose-900'
              }`}
            >
              <div>
                <div className="font-bold uppercase tracking-wider text-[11px] text-rose-800">
                  Critical Result Alert · {result.criticalBasis || 'Clinical Review'}
                </div>
                <div className="text-[11px] mt-0.5">
                  Flagged by {result.criticalFlaggedByName || 'Laboratory Staff'}
                  {result.criticalFlaggedAt ? ` on ${formatDateTime(result.criticalFlaggedAt)}` : ''}
                </div>
              </div>
              <div className="text-right font-mono text-[11px]">
                <div className="font-bold">
                  Ack Status: {result.criticalAckStatus || 'Pending Acknowledgement'}
                </div>
                {result.criticalAcknowledgedAt && (
                  <div>
                    Ack by {result.criticalAcknowledgedByName} ·{' '}
                    {formatDateTime(result.criticalAcknowledgedAt)}
                  </div>
                )}
                {result.criticalEscalatedAt && !result.criticalAcknowledgedAt && (
                  <div>Escalated: {formatDateTime(result.criticalEscalatedAt)}</div>
                )}
              </div>
            </div>
          )}

          {/* Clinic Letterhead */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
            <div className="flex items-center gap-3">
              {clinicSettings.logoUrl && isSafeLogoUrl(clinicSettings.logoUrl) ? (
                <img
                  src={clinicSettings.logoUrl}
                  alt={clinicSettings.clinicName}
                  decoding="async"
                  className="w-12 h-12 rounded-xl object-contain border border-slate-200 bg-white p-1"
                />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                  <FlaskConical className="w-6 h-6 text-teal-400" />
                </div>
              )}
              <div>
                <h1 className="text-lg font-bold tracking-tight text-slate-900">
                  {clinicSettings.clinicName} — Diagnostic Laboratory
                </h1>
                <p className="text-xs text-slate-600">
                  {performingBranch?.name || clinicSettings.tagline}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {performingBranch?.address || clinicSettings.address} · Tel:{' '}
                  {performingBranch?.phone || clinicSettings.phone}
                </p>
              </div>
            </div>

            <div className="text-right text-xs text-slate-700 space-y-0.5 font-mono">
              <div className="font-bold text-slate-900">Report: {result.reportNumber}</div>
              <div>Order: {result.orderNumber}</div>
              <div>Sample ID: {linkedSample?.sampleId || result.sampleId}</div>
              <div>Barcode: {linkedSample?.barcodeValue || result.sampleId}</div>
              <div>Updated: {formatDate(result.updatedAt)}</div>
            </div>
          </div>

          {/* Patient & Order Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl border border-slate-300 bg-slate-50 text-xs">
            <div className="space-y-1">
              <div>
                <strong className="text-slate-700">Patient Name:</strong>{' '}
                <span className="font-bold text-slate-900">{result.patientName}</span>
              </div>
              <div>
                <strong className="text-slate-700">Patient Code:</strong>{' '}
                <span className="font-mono">{result.patientCode || result.patientId}</span>
              </div>
              <div>
                <strong className="text-slate-700">Ordering Physician:</strong>{' '}
                <span className="font-semibold">
                  {order?.doctorName || result.doctorName || 'Authorized Physician'}
                </span>
              </div>
              <div>
                <strong className="text-slate-700">Sample Collected At:</strong>{' '}
                <span className="font-mono">
                  {linkedSample?.collectedAt ? formatDateTime(linkedSample.collectedAt) : 'On record'}
                </span>
              </div>
              {order?.clinicalReason && (
                <div>
                  <strong className="text-slate-700">Clinical Indication:</strong>{' '}
                  <span>{order.clinicalReason}</span>
                </div>
              )}
            </div>
            <div className="space-y-1">
              <div>
                <strong className="text-slate-700">Ordering Branch:</strong>{' '}
                <span>{orderingBranch?.name || result.orderingBranchId}</span>
              </div>
              <div>
                <strong className="text-slate-700">Performing Lab Branch:</strong>{' '}
                <span>{performingBranch?.name || result.performingBranchId}</span>
              </div>
              <div>
                <strong className="text-slate-700">Processed By:</strong>{' '}
                <span>{result.assignedLabStaffName || result.enteredByName || 'Laboratory Bench'}</span>
              </div>
              <div>
                <strong className="text-slate-700">Result Entered At:</strong>{' '}
                <span className="font-mono">
                  {result.enteredAt ? formatDateTime(result.enteredAt) : 'Pending'}
                </span>
              </div>
              <div>
                <strong className="text-slate-700">Report Status:</strong>{' '}
                <span className="font-mono">
                  Rev #{result.revisionNumber || 1} · {result.verificationStatus} ({result.processingStatus})
                </span>
              </div>
            </div>
          </div>

          {/* Measured Parameters Table */}
          <div className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Measured Laboratory Parameters
            </h2>
            {result.entries.length > 0 ? (
              <div className="border border-slate-300 rounded-lg overflow-x-auto print:overflow-visible">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-300 text-slate-700">
                      <th className="py-2 px-3 font-bold">#</th>
                      <th className="py-2 px-3 font-bold">Test &amp; Parameter</th>
                      <th className="py-2 px-3 font-bold">Measured Value</th>
                      <th className="py-2 px-3 font-bold">Unit</th>
                      <th className="py-2 px-3 font-bold">Configured Reference Range</th>
                      <th className="py-2 px-3 font-bold">Numeric Flag</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {result.entries.map((entry, idx) => {
                      const hasConfiguredRange = entry.referenceRangeConfigured === true;
                      let refDisplay = 'Reference range not configured';
                      if (hasConfiguredRange) {
                        if (entry.configuredRefText) {
                          refDisplay = entry.configuredRefText;
                        } else if (
                          entry.configuredRefMin !== undefined &&
                          entry.configuredRefMax !== undefined
                        ) {
                          refDisplay = `${entry.configuredRefMin} – ${entry.configuredRefMax}`;
                        } else if (entry.configuredRefMin !== undefined) {
                          refDisplay = `>= ${entry.configuredRefMin}`;
                        } else if (entry.configuredRefMax !== undefined) {
                          refDisplay = `<= ${entry.configuredRefMax}`;
                        }
                      }

                      const flagClass =
                        entry.abnormalFlag === 'High' || entry.abnormalFlag === 'Low'
                          ? 'text-rose-700 font-bold'
                          : entry.abnormalFlag === 'Normal'
                          ? 'text-emerald-700 font-semibold'
                          : 'text-slate-500';

                      return (
                        <tr key={`${entry.testId}-${entry.parameterId}-${idx}`}>
                          <td className="py-2 px-3 font-mono tabular-nums text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-3">
                            <div className="font-semibold text-slate-900">{entry.parameterName}</div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {entry.testCode} · {entry.testName}
                            </div>
                          </td>
                          <td className="py-2 px-3 font-mono tabular-nums font-bold text-slate-900">
                            {entry.value || '—'}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-600">
                            {entry.unit || '—'}
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-700">
                            {refDisplay}
                          </td>
                          <td className={`py-2 px-3 font-mono text-[11px] ${flagClass}`}>
                            {hasConfiguredRange ? entry.abnormalFlag : 'Unspecified'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-4 rounded-lg border border-slate-200 text-xs text-slate-500 text-center">
                No numeric or text measurements have been recorded for this report.
              </div>
            )}
          </div>

          {/* Factual Bench / Report Notes */}
          {result.reportSummaryNotes && (
            <div className="p-3 rounded-lg border border-slate-300 bg-slate-50 text-xs">
              <div className="font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                Report Remarks
              </div>
              <p className="text-slate-800">{result.reportSummaryNotes}</p>
            </div>
          )}

          {/* Internal Staff-Only Notes (Strictly withheld from Patient Portal & unprivileged roles) */}
          {canSeeInternalNotes && result.internalLabNotes && (
            <div className="p-3 rounded-lg border border-slate-300 bg-slate-100 text-xs print:hidden">
              <div className="font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                Internal Laboratory Notes (Staff-Only · Hidden from Patient Portal &amp; Print)
              </div>
              <p className="text-slate-700">{result.internalLabNotes}</p>
            </div>
          )}

          {/* Revision / Amendment Audit Trail */}
          {(result.revisionHistory?.length || 0) > 0 && (
            <div className="p-3 rounded-lg border border-indigo-200 bg-indigo-50/40 text-xs space-y-1.5">
              <div className="font-bold text-indigo-900 flex items-center gap-1.5 text-[11px]">
                <History className="w-3.5 h-3.5" />
                <span>Amendment History ({result.revisionHistory.length})</span>
              </div>
              {result.originalVerifiedAt && (
                <div className="text-[11px] text-slate-600 font-mono">
                  Original verification: {result.originalVerifiedByName || 'Attending Physician'} ·{' '}
                  {formatDateTime(result.originalVerifiedAt)}
                </div>
              )}
              {result.revisionHistory.map((rev, idx) => (
                <div key={`${rev.revisionNumber}-${idx}`} className="text-[11px] text-slate-700">
                  Prior Rev #{rev.revisionNumber} archived by {rev.revisedByName} on{' '}
                  <span className="font-mono">{formatDateTime(rev.revisedAt)}</span> · Reason:{' '}
                  <strong>{rev.reason}</strong>
                  {rev.reviewerName ? ` · Reviewed by ${rev.reviewerName}` : ''}
                </div>
              ))}
            </div>
          )}

          {/* Disclaimer & Doctor Verification Footer */}
          <div className="pt-8 flex flex-wrap items-end justify-between gap-4 border-t border-slate-300">
            <div className="text-[11px] text-slate-500 max-w-md space-y-1">
              <p>
                Laboratory measurements reflect specimen values tested at the performing clinic
                branch. Reference ranges are displayed only when configured by clinic clinical
                leadership; please consult your attending physician for clinical correlation.
              </p>
              <p className="font-mono text-slate-600">
                {clinicSettings.clinicName} · {clinicSettings.timezone}
              </p>
            </div>

            <div className="text-center min-w-[200px] space-y-1">
              <div className="h-10 flex items-center justify-center font-serif italic font-bold text-slate-900 text-sm">
                {isVerified ? result.verifiedByName || 'Verified Physician' : 'Pending Verification'}
              </div>
              <div className="border-t border-slate-900 pt-1 text-xs font-bold text-slate-900">
                {isVerified ? result.verifiedByName || 'Verifying Doctor' : 'Awaiting Doctor Sign-off'}
              </div>
              <div className="text-[10px] text-slate-600 font-mono">
                {isVerified && result.verifiedAt
                  ? `Verified: ${formatDateTime(result.verifiedAt)}`
                  : 'Preliminary Lab Output'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

