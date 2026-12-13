import React, { useEffect, useMemo, useState } from 'react';
import {
  Consultation,
  DiagnosticOrder,
  DiagnosticResultRecord,
  DischargeSummaryRecord,
  FollowUpRecommendation,
  ImagingOrder,
  ImagingReportRecord,
  PrescriptionRecord,
} from '../../types/clinic';
import {
  buildApprovedRxSnapshot,
  buildDefaultDischargeDraftValues,
  buildDischargeSummaryInvestigationItems,
} from '../../lib/visitClosure';
import {
  X,
  FileSignature,
  CheckCircle2,
  Edit3,
  Printer,
  History,
  AlertCircle,
  Loader2,
} from 'lucide-react';

interface DischargeSummaryModalProps {
  consultation: Consultation;
  branchName: string;
  existingSummary: DischargeSummaryRecord | null;
  prescriptions: PrescriptionRecord[];
  diagnosticOrders: DiagnosticOrder[];
  diagnosticResults: DiagnosticResultRecord[];
  imagingOrders: ImagingOrder[];
  imagingReports: ImagingReportRecord[];
  followUps: FollowUpRecommendation[];
  isDoctor: boolean;
  onClose: () => void;
  onSaveDraft: (params: {
    consultationId: string;
    approvedDiagnosis: string;
    treatmentSummary: string;
    followUpInstructions: string;
    recommendedFollowUpDate?: string;
    followUpDepartment?: string;
    patientFacingNotes: string;
  }) => Promise<DischargeSummaryRecord>;
  onApprove: (summaryId: string) => Promise<DischargeSummaryRecord>;
  onAmend: (params: {
    summaryId: string;
    amendmentReason: string;
    approvedDiagnosis: string;
    treatmentSummary: string;
    followUpInstructions: string;
    patientFacingNotes: string;
    recommendedFollowUpDate?: string;
    followUpDepartment?: string;
  }) => Promise<DischargeSummaryRecord>;
}

export const DischargeSummaryModal: React.FC<DischargeSummaryModalProps> = ({
  consultation,
  branchName,
  existingSummary,
  prescriptions,
  diagnosticOrders,
  diagnosticResults,
  imagingOrders,
  imagingReports,
  followUps,
  isDoctor,
  onClose,
  onSaveDraft,
  onApprove,
  onAmend,
}) => {
  const defaults = useMemo(
    () => buildDefaultDischargeDraftValues({ consultation, followUps }),
    [consultation, followUps]
  );

  const [approvedDiagnosis, setApprovedDiagnosis] = useState(
    existingSummary?.approvedDiagnosis ?? defaults.approvedDiagnosis
  );
  const [treatmentSummary, setTreatmentSummary] = useState(
    existingSummary?.treatmentSummary ?? defaults.treatmentSummary
  );
  const [followUpInstructions, setFollowUpInstructions] = useState(
    existingSummary?.followUpInstructions ?? defaults.followUpInstructions
  );
  const [recommendedFollowUpDate, setRecommendedFollowUpDate] = useState(
    existingSummary?.recommendedFollowUpDate ?? defaults.recommendedFollowUpDate
  );
  const [followUpDepartment, setFollowUpDepartment] = useState(
    existingSummary?.followUpDepartment ?? defaults.followUpDepartment
  );
  const [patientFacingNotes, setPatientFacingNotes] = useState(
    existingSummary?.patientFacingNotes ?? defaults.patientFacingNotes
  );

  const [isAmendingMode, setIsAmendingMode] = useState(false);
  const [amendmentReason, setAmendmentReason] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const approvedRxSnapshot = useMemo(
    () =>
      existingSummary?.approvedPrescriptions ||
      buildApprovedRxSnapshot(consultation, prescriptions),
    [existingSummary, consultation, prescriptions]
  );

  const investigationItems = useMemo(
    () =>
      existingSummary?.investigationSummaries ||
      buildDischargeSummaryInvestigationItems({
        consultationId: consultation.id,
        diagnosticOrders,
        diagnosticResults,
        imagingOrders,
        imagingReports,
      }),
    [
      existingSummary,
      consultation.id,
      diagnosticOrders,
      diagnosticResults,
      imagingOrders,
      imagingReports,
    ]
  );

  const isApproved = existingSummary?.status === 'Approved';
  const readOnlyFields = !isDoctor || (isApproved && !isAmendingMode);

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);
    setIsBusy(true);
    try {
      const saved = await onSaveDraft({
        consultationId: consultation.id,
        approvedDiagnosis,
        treatmentSummary,
        followUpInstructions,
        recommendedFollowUpDate: recommendedFollowUpDate || undefined,
        followUpDepartment: followUpDepartment || undefined,
        patientFacingNotes,
      });
      setStatusMessage(`Draft saved (${saved.summaryReference}).`);
    } catch (err: any) {
      setError(err?.message || 'Failed to save discharge summary draft.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSignAndApprove = async () => {
    setError(null);
    setStatusMessage(null);
    setIsBusy(true);
    try {
      const draft = await onSaveDraft({
        consultationId: consultation.id,
        approvedDiagnosis,
        treatmentSummary,
        followUpInstructions,
        recommendedFollowUpDate: recommendedFollowUpDate || undefined,
        followUpDepartment: followUpDepartment || undefined,
        patientFacingNotes,
      });
      const approved = await onApprove(draft.id);
      setStatusMessage(
        `Signed & Approved by ${approved.approvedByDoctorName} (${approved.approvedAtUtc}).`
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to sign and approve discharge summary.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleAmendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!existingSummary) return;
    setError(null);
    setStatusMessage(null);
    setIsBusy(true);
    try {
      const amended = await onAmend({
        summaryId: existingSummary.id,
        amendmentReason,
        approvedDiagnosis,
        treatmentSummary,
        followUpInstructions,
        patientFacingNotes,
        recommendedFollowUpDate: recommendedFollowUpDate || undefined,
        followUpDepartment: followUpDepartment || undefined,
      });
      setIsAmendingMode(false);
      setAmendmentReason('');
      setStatusMessage(
        `Amended to v${amended.versionNumber} by ${amended.lastAmendedByDoctorName}.`
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to amend discharge summary.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="OPD Discharge / Visit Summary"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-3xl shadow-2xl p-6 my-6 space-y-4 print:my-0 print:border-0 print:shadow-none print:rounded-none print:max-w-none print:bg-white"
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950 text-teal-600 flex items-center justify-center shrink-0">
              <FileSignature className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                OPD Discharge / Visit Summary
              </h3>
              <p className="text-xs text-slate-500">
                {consultation.patientName} · {consultation.date} ·{' '}
                {consultation.doctorName} · {branchName}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {existingSummary && (
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                  isApproved
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                }`}
              >
                {existingSummary.status} (v{existingSummary.versionNumber})
              </span>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer print:hidden"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer print:hidden"
              aria-label="Close summary modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="max-h-[72vh] overflow-y-auto space-y-4 text-xs pr-1">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {statusMessage && (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}

          {isApproved && existingSummary?.approvedByDoctorName && (
            <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 text-[11px] flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Doctor Signature:</strong> {existingSummary.approvedByDoctorName} · UTC{' '}
                <span className="font-mono">{existingSummary.approvedAtUtc}</span>
              </span>
              {isDoctor && !isAmendingMode && (
                <button
                  type="button"
                  onClick={() => setIsAmendingMode(true)}
                  className="px-2.5 py-1 rounded border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 font-semibold flex items-center gap-1 cursor-pointer print:hidden"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>Amend Signed Summary</span>
                </button>
              )}
            </div>
          )}

          <form
            onSubmit={isAmendingMode ? handleAmendSubmit : handleSaveDraft}
            className="space-y-3"
          >
            <div>
              <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-200">
                Doctor-Approved Diagnosis *
              </label>
              <input
                type="text"
                required
                readOnly={readOnlyFields}
                value={approvedDiagnosis}
                onChange={(e) => setApprovedDiagnosis(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-200">
                Treatment &amp; Clinical Course Summary *
              </label>
              <textarea
                rows={3}
                required
                readOnly={readOnlyFields}
                value={treatmentSummary}
                onChange={(e) => setTreatmentSummary(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            {/* Approved Rx Snapshot (read-only) */}
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 space-y-1.5">
              <div className="font-bold text-slate-700 dark:text-slate-200">
                Approved Prescriptions Snapshot ({approvedRxSnapshot.length})
              </div>
              {approvedRxSnapshot.length > 0 ? (
                <div className="space-y-1">
                  {approvedRxSnapshot.map((rx, idx) => (
                    <div key={idx} className="text-[11px] text-slate-700 dark:text-slate-300">
                      • <strong>{rx.medicineName}</strong> ({rx.dosage}) — {rx.frequency} ·{' '}
                      {rx.duration}
                      {rx.instructions ? ` · ${rx.instructions}` : ''}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[11px] text-slate-500">
                  No Doctor-approved prescriptions recorded for this summary.
                </div>
              )}
            </div>

            {/* Verified vs Pending Investigations */}
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 space-y-1.5">
              <div className="font-bold text-slate-700 dark:text-slate-200">
                Investigation Summary ({investigationItems.length})
              </div>
              {investigationItems.length > 0 ? (
                <div className="space-y-1.5">
                  {investigationItems.map((inv, idx) => (
                    <div
                      key={idx}
                      className="text-[11px] p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span>
                          [{inv.kind}] {inv.studyOrTestNames} ({inv.orderNumber})
                        </span>
                        <span
                          className={
                            inv.verificationLabel === 'Verified Result'
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-amber-700 dark:text-amber-300'
                          }
                        >
                          {inv.verificationLabel}
                        </span>
                      </div>
                      {inv.verifiedSummary && (
                        <div className="text-slate-600 dark:text-slate-300 mt-0.5">
                          {inv.verifiedSummary}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[11px] text-slate-500">
                  No diagnostic laboratory or radiology investigations linked.
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-200">
                  Follow-up Instructions
                </label>
                <input
                  type="text"
                  readOnly={readOnlyFields}
                  value={followUpInstructions}
                  onChange={(e) => setFollowUpInstructions(e.target.value)}
                  placeholder="Doctor-authored follow-up guidance"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-200">
                  Recommended Date
                </label>
                <input
                  type="date"
                  readOnly={readOnlyFields}
                  value={recommendedFollowUpDate}
                  onChange={(e) => setRecommendedFollowUpDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-200">
                Patient-Facing Discharge Notes
              </label>
              <textarea
                rows={2}
                readOnly={readOnlyFields}
                value={patientFacingNotes}
                onChange={(e) => setPatientFacingNotes(e.target.value)}
                placeholder="Clear care & warning signs guidance visible to patient once approved..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            {isAmendingMode && (
              <div>
                <label className="block font-semibold mb-1 text-indigo-700 dark:text-indigo-300">
                  Mandatory Amendment Reason (Preserves Signed History) *
                </label>
                <input
                  type="text"
                  required
                  minLength={5}
                  value={amendmentReason}
                  onChange={(e) => setAmendmentReason(e.target.value)}
                  placeholder="Reason for post-approval amendment..."
                  className="w-full px-3 py-2 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-indigo-50/40 dark:bg-indigo-950/20"
                />
              </div>
            )}

            {isDoctor && (
              <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 print:hidden">
                {!isApproved && (
                  <>
                    <button
                      type="submit"
                      disabled={isBusy}
                      className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {isBusy ? 'Saving...' : 'Save Draft'}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={handleSignAndApprove}
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>Sign &amp; Approve Summary</span>
                    </button>
                  </>
                )}

                {isAmendingMode && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAmendingMode(false);
                        setAmendmentReason('');
                      }}
                      className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      Cancel Amendment
                    </button>
                    <button
                      type="submit"
                      disabled={isBusy || amendmentReason.trim().length < 5}
                      className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {isBusy ? 'Amending...' : 'Save Versioned Amendment'}
                    </button>
                  </>
                )}
              </div>
            )}
          </form>

          {existingSummary && existingSummary.revisionHistory.length > 0 && (
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 space-y-2">
              <div className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-indigo-600" />
                Signed Revision History ({existingSummary.revisionHistory.length})
              </div>
              {existingSummary.revisionHistory.map((rev, idx) => (
                <div key={idx} className="text-[11px] text-slate-600 dark:text-slate-400">
                  <strong>v{rev.versionNumber}</strong> ({rev.editedAtUtc}) by {rev.editedByName} —{' '}
                  Reason: {rev.amendmentReason} (Prior Diagnosis: {rev.previousApprovedDiagnosis})
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
