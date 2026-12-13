import React, { useEffect, useState } from 'react';
import { ImagingOrder, ImagingReportRecord } from '../../types/clinic';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { isSafeLogoUrl } from '../../lib/clinicFormatting';
import { canViewImagingClinicalDetails, IMAGING_STORAGE_LIMITATIONS_NOTE } from '../../lib/radiology';
import { formatBytesCompact } from '../../lib/patientDocuments';
import {
  X,
  Printer,
  ShieldCheck,
  AlertTriangle,
  Scan,
  History,
  Paperclip,
  Download,
  FileCheck2,
  Loader2,
} from 'lucide-react';

interface ImagingReportPrintModalProps {
  report: ImagingReportRecord | null;
  order?: ImagingOrder | null;
  isOpen: boolean;
  onClose: () => void;
  isPatientView?: boolean;
}

export const ImagingReportPrintModal: React.FC<ImagingReportPrintModalProps> = ({
  report,
  order,
  isOpen,
  onClose,
  isPatientView = false,
}) => {
  const { currentUser, isPatientSession } = useAuth();
  const {
    clinicSettings,
    branches,
    downloadPatientDocument,
    recordDocumentViewEvent,
    formatDateTime,
    formatDate,
  } = useData();

  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadNotice, setDownloadNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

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

  const effectivePatientView = isPatientView || isPatientSession;
  const isVerified = report.verificationStatus === 'Verified';
  const isReleased = isVerified && report.releasedToPatient === true;

  const canSeeInternalNotes =
    !effectivePatientView &&
    canViewImagingClinicalDetails(
      currentUser
        ? {
            uid: currentUser.uid || currentUser.id,
            name: currentUser.name,
            role: currentUser.role,
            status: currentUser.status,
            branchId: currentUser.branchId,
            branchIds: currentUser.branchIds,
            labAuthorized: currentUser.labAuthorized,
          }
        : null
    );

  const performingBranch = branches.find((b) => b.id === report.performingBranchId);
  const orderingBranch = branches.find((b) => b.id === report.orderingBranchId);

  const visibleAttachments = effectivePatientView
    ? (report.attachments || []).filter((att) => att.patientApproved)
    : report.attachments || [];

  const statusBadgeText = isReleased
    ? report.isAmended
      ? 'VERIFIED & RELEASED (AMENDED)'
      : 'VERIFIED & RELEASED'
    : isVerified
    ? report.isAmended
      ? 'DOCTOR VERIFIED (AMENDED)'
      : 'DOCTOR VERIFIED'
    : 'DRAFT — UNVERIFIED';

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadAttachment = async (documentId: string) => {
    setDownloadNotice(null);
    setDownloadingId(documentId);
    try {
      await recordDocumentViewEvent(documentId);
      const res = await downloadPatientDocument(documentId);
      const copyBytes = new Uint8Array(res.bytes.byteLength);
      copyBytes.set(res.bytes);
      const blob = new Blob([copyBytes], { type: res.mimeType });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = res.filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setDownloadNotice({
        type: 'ok',
        text: `Verified SHA-256 checksum & downloaded "${res.filename}".`,
      });
    } catch (err: any) {
      setDownloadNotice({
        type: 'err',
        text: err?.message || 'Unable to download imaging attachment.',
      });
    } finally {
      setDownloadingId(null);
    }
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
        aria-label="Radiology and Imaging Report"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden my-6 print:shadow-none print:m-0 print:max-w-none print:border-0 print:rounded-none"
      >
        {/* Top Action Bar (hidden on print) */}
        <div className="p-4 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Scan className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Radiology &amp; Imaging Report (A4 Printable)
            </span>
            <span className="text-slate-400">·</span>
            <span
              className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                isVerified
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
              }`}
            >
              {statusBadgeText}
            </span>
            {(report.revisionNumber || 1) > 1 && (
              <>
                <span className="text-slate-400">·</span>
                <span className="font-mono text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                  Revision #{report.revisionNumber}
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
              aria-label="Close imaging report modal"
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
                  {report.isAmended
                    ? `DOCTOR VERIFIED AMENDED IMAGING REPORT (REV #${report.revisionNumber})`
                    : 'DOCTOR VERIFIED RADIOLOGY & IMAGING REPORT'}
                </span>
              </div>
              <div className="font-mono text-[11px]">
                Verified by {report.verifiedByName || 'Attending Physician'} ·{' '}
                {report.verifiedAt ? formatDateTime(report.verifiedAt) : 'Timestamp on file'}
                {report.releasedAt ? ` · Released ${formatDateTime(report.releasedAt)}` : ''}
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">DRAFT IMAGING REPORT — PENDING VERIFICATION</div>
                <p className="text-[11px] mt-0.5">
                  This imaging report is an unverified draft authored by {report.authoredByName}.
                  Draft reports are never released to the Patient Portal until explicitly verified by an authorized physician.
                </p>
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
                  <Scan className="w-6 h-6 text-teal-400" />
                </div>
              )}
              <div>
                <h1 className="text-lg font-bold tracking-tight text-slate-900">
                  {clinicSettings.clinicName} — Radiology &amp; Imaging
                </h1>
                <p className="text-xs text-slate-600">
                  {performingBranch?.name || clinicSettings.tagline}
                  {report.assignedFacility ? ` · ${report.assignedFacility}` : ''}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {performingBranch?.address || clinicSettings.address} · Tel:{' '}
                  {performingBranch?.phone || clinicSettings.phone}
                </p>
              </div>
            </div>

            <div className="text-right text-xs text-slate-700 space-y-0.5 font-mono">
              <div className="font-bold text-slate-900">Report: {report.reportNumber}</div>
              <div>Order: {report.orderNumber}</div>
              <div>Modality: {report.modality}</div>
              <div>Consultation: {report.consultationId}</div>
              <div>Updated: {formatDate(report.updatedAt)}</div>
            </div>
          </div>

          {/* Patient & Study Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl border border-slate-300 bg-slate-50 text-xs">
            <div className="space-y-1">
              <div>
                <strong className="text-slate-700">Patient Name:</strong>{' '}
                <span className="font-bold text-slate-900">{report.patientName}</span>
              </div>
              <div>
                <strong className="text-slate-700">Patient Code:</strong>{' '}
                <span className="font-mono">{report.patientCode || report.patientId}</span>
              </div>
              <div>
                <strong className="text-slate-700">Ordering Physician:</strong>{' '}
                <span className="font-semibold">
                  {order?.doctorName || report.doctorName || 'Attending Physician'}
                </span>
              </div>
              <div>
                <strong className="text-slate-700">Imaging Study:</strong>{' '}
                <span className="font-semibold">{report.studySummary}</span>
              </div>
              <div>
                <strong className="text-slate-700">Body Region:</strong>{' '}
                <span>{report.bodyRegion}</span>
              </div>
            </div>

            <div className="space-y-1">
              <div>
                <strong className="text-slate-700">Ordering Branch:</strong>{' '}
                <span>{orderingBranch?.name || report.orderingBranchId}</span>
              </div>
              <div>
                <strong className="text-slate-700">Performing Branch:</strong>{' '}
                <span>{performingBranch?.name || report.performingBranchId}</span>
              </div>
              <div>
                <strong className="text-slate-700">Report Authored:</strong>{' '}
                <span>
                  {report.authoredByName} ·{' '}
                  <span className="font-mono">{formatDateTime(report.authoredAt)}</span>
                </span>
              </div>
              {order?.clinicalIndication && !effectivePatientView && (
                <div>
                  <strong className="text-slate-700">Clinical Indication:</strong>{' '}
                  <span>{order.clinicalIndication}</span>
                </div>
              )}
              <div>
                <strong className="text-slate-700">Revision Status:</strong>{' '}
                <span className="font-mono">
                  Rev #{report.revisionNumber || 1} · {report.verificationStatus}
                </span>
              </div>
            </div>
          </div>

          {/* Clinical Findings & Impression */}
          <div className="space-y-3">
            <div className="p-4 rounded-xl border border-slate-300 bg-white space-y-1.5 text-xs">
              <div className="font-bold uppercase tracking-wider text-[11px] text-slate-700">
                Imaging Findings
              </div>
              <p className="text-slate-900 whitespace-pre-wrap leading-relaxed">
                {report.findings}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-slate-300 bg-slate-50 space-y-1.5 text-xs">
              <div className="font-bold uppercase tracking-wider text-[11px] text-slate-700">
                Clinical Impression
              </div>
              <p className="font-semibold text-slate-900 whitespace-pre-wrap leading-relaxed">
                {report.impression}
              </p>
            </div>
          </div>

          {/* Internal Technologist Notes (Staff Only - Never Exposed to Patients) */}
          {canSeeInternalNotes && report.internalTechnologistNotes && (
            <div className="p-3 rounded-lg border border-slate-300 bg-slate-100 text-xs print:hidden">
              <div className="font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                Internal Technologist Notes (Staff-Only · Hidden from Patient Portal &amp; Print)
              </div>
              <p className="text-slate-700">{report.internalTechnologistNotes}</p>
            </div>
          )}

          {/* Attached Imaging Documents (Approved Only in Patient View) */}
          {visibleAttachments.length > 0 && (
            <div className="p-4 rounded-xl border border-slate-300 bg-slate-50 text-xs space-y-2.5 print:hidden">
              <div className="font-bold text-slate-800 flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5 text-teal-700" />
                <span>
                  {effectivePatientView
                    ? `Approved Report Attachments (${visibleAttachments.length})`
                    : `Imaging Report Attachments (${visibleAttachments.length})`}
                </span>
              </div>

              {downloadNotice && (
                <div
                  className={`p-2.5 rounded-lg border text-[11px] ${
                    downloadNotice.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {downloadNotice.text}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {visibleAttachments.map((att) => (
                  <div
                    key={att.documentId}
                    className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{att.originalFilename}</div>
                      <div className="text-[10px] text-slate-500 font-mono flex items-center gap-1.5">
                        <span>{formatBytesCompact(att.fileSizeBytes)}</span>
                        <span>·</span>
                        <FileCheck2 className="w-3 h-3 text-teal-600 shrink-0" />
                        <span>SHA-256: {att.sha256Checksum.slice(0, 12)}…</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={downloadingId === att.documentId}
                      onClick={() => handleDownloadAttachment(att.documentId)}
                      className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {downloadingId === att.documentId ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Download className="w-3 h-3" />
                      )}
                      <span>Download</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Revision / Amendment History (Hidden in Patient View or shown cleanly only if needed — keep clinical audit details staff-focused) */}
          {!effectivePatientView && (report.revisionHistory?.length || 0) > 0 && (
            <div className="p-3 rounded-lg border border-indigo-200 bg-indigo-50/40 text-xs space-y-1.5">
              <div className="font-bold text-indigo-900 flex items-center gap-1.5 text-[11px]">
                <History className="w-3.5 h-3.5" />
                <span>Revision &amp; Amendment History ({report.revisionHistory.length})</span>
              </div>
              {report.originalVerifiedAt && (
                <div className="text-[11px] text-slate-600 font-mono">
                  Original verification: {report.originalVerifiedByName || 'Attending Physician'} ·{' '}
                  {formatDateTime(report.originalVerifiedAt)}
                </div>
              )}
              {report.revisionHistory.map((rev, idx) => (
                <div key={`${rev.revisionNumber}-${idx}`} className="text-[11px] text-slate-700">
                  Prior Rev #{rev.revisionNumber} amended by {rev.amendedByName} on{' '}
                  <span className="font-mono">{formatDateTime(rev.amendedAt)}</span> · Reason:{' '}
                  <strong>{rev.reason}</strong>
                  {rev.reviewerName ? ` · Reviewer: ${rev.reviewerName}` : ''}
                </div>
              ))}
            </div>
          )}

          {/* Honest Disclaimer & Verification Sign-off Footer */}
          <div className="pt-8 flex flex-wrap items-end justify-between gap-4 border-t border-slate-300">
            <div className="text-[11px] text-slate-500 max-w-lg space-y-1">
              <p>
                Findings and impressions on this report were manually authored by an authorized
                clinical or imaging professional. No automated diagnoses are generated.{' '}
                {IMAGING_STORAGE_LIMITATIONS_NOTE}
              </p>
              <p className="font-mono text-slate-600">
                {clinicSettings.clinicName} · {clinicSettings.timezone}
              </p>
            </div>

            <div className="text-center min-w-[200px] space-y-1">
              <div className="h-10 flex items-center justify-center font-serif italic font-bold text-slate-900 text-sm">
                {isVerified ? report.verifiedByName || 'Verified Physician' : 'Pending Verification'}
              </div>
              <div className="border-t border-slate-900 pt-1 text-xs font-bold text-slate-900">
                {isVerified ? report.verifiedByName || 'Verifying Doctor' : 'Awaiting Doctor Sign-off'}
              </div>
              <div className="text-[10px] text-slate-600 font-mono">
                {isVerified && report.verifiedAt
                  ? `Verified: ${formatDateTime(report.verifiedAt)}`
                  : 'Preliminary Draft Report'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
