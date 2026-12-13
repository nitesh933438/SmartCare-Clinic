/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { MedicalCertificateRecord } from '../../types/clinic';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { isSafeLogoUrl } from '../../lib/clinicFormatting';
import { CERTIFICATE_VISUAL_SIGN_OFF_LABEL } from '../../lib/medicalCertificates';
import { X, Printer, ShieldCheck, AlertTriangle, FileText, Download, Loader2 } from 'lucide-react';

interface CertificatePrintModalProps {
  certificate: MedicalCertificateRecord | null;
  isOpen: boolean;
  onClose: () => void;
}

export const CertificatePrintModal: React.FC<CertificatePrintModalProps> = ({
  certificate,
  isOpen,
  onClose,
}) => {
  const { isPatientSession } = useAuth();
  const { clinicSettings, branches, downloadCertificatePdf, formatDate, formatDateTime } = useData();

  const [downloadBusy, setDownloadBusy] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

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

  if (!isOpen || !certificate) return null;

  const performingBranch = branches.find((b) => b.id === certificate.branchId);
  const isIssued = certificate.status === 'Issued';
  const isRevoked = certificate.status === 'Revoked';

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    setDownloadError(null);
    setDownloadBusy(true);
    try {
      const result = await downloadCertificatePdf(certificate.id);
      const copyBytes = new Uint8Array(result.bytes.byteLength);
      copyBytes.set(result.bytes);
      const blob = new Blob([copyBytes], { type: result.mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = result.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setDownloadError(err?.message || 'Failed to download verified certificate PDF.');
    } finally {
      setDownloadBusy(false);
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
        aria-label="Medical Certificate and Document"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden my-6 print:shadow-none print:m-0 print:max-w-none print:border-0 print:rounded-none"
      >
        {/* Top Action Bar (hidden on print) */}
        <div className="p-4 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <FileText className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Medical Certificate &amp; Document (A4 Printable)
            </span>
            <span className="text-slate-400">·</span>
            <span
              className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                isIssued
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  : isRevoked
                  ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                  : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
              }`}
            >
              {certificate.status.toUpperCase()}
            </span>
            <span className="text-slate-400">·</span>
            <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              {certificate.certificateReference}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isIssued && (
              <button
                type="button"
                disabled={downloadBusy}
                onClick={() => void handleDownloadPdf()}
                className="px-3 py-1.5 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {downloadBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                <span>Download PDF</span>
              </button>
            )}
            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              <span>Print A4</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 rounded-md cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {downloadError && (
          <div role="alert" className="mx-6 mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between print:hidden">
            <span>{downloadError}</span>
            <button type="button" onClick={() => setDownloadError(null)} aria-label="Dismiss error" className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Printable A4 Sheet */}
        <div className="p-6 sm:p-10 space-y-5 bg-white text-slate-900 font-sans print:p-5 print:space-y-4">
          {/* Status Banner */}
          {isIssued ? (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>OFFICIAL ISSUED MEDICAL CERTIFICATE (VERIFIED)</span>
              </div>
              <div className="font-mono text-[11px]">
                Verification Code: <strong className="text-slate-900">{certificate.verificationCode}</strong> · Issued:{' '}
                {certificate.issuedAt ? formatDateTime(certificate.issuedAt) : certificate.issueDate}
              </div>
            </div>
          ) : isRevoked ? (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-300 text-rose-900 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold uppercase">CERTIFICATE REVOKED</div>
                <p className="text-[11px] mt-0.5">
                  Revoked by {certificate.revokedByName || 'Doctor'} on{' '}
                  {certificate.revokedAt ? formatDateTime(certificate.revokedAt) : 'on record'}. Reason:{' '}
                  <strong>{certificate.revocationReason || 'No reason specified'}</strong>
                </p>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold uppercase">DRAFT / PENDING APPROVAL (NOT OFFICIAL)</div>
                <p className="text-[11px] mt-0.5">
                  This certificate draft is awaiting final physician sign-off and issuance. It is withheld from official verification and external submission.
                </p>
              </div>
            </div>
          )}

          {/* Superseded Banner */}
          {certificate.supersededByReference && (
            <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs">
              <div className="font-bold">SUPERSEDED CERTIFICATE (VERSION #{certificate.versionNumber || 1})</div>
              <p className="text-[11px] mt-0.5">
                This certificate has been replaced by newer version <strong>{certificate.supersededByReference}</strong>.{' '}
                {certificate.replacementReason ? `Reason: ${certificate.replacementReason}` : ''}
              </p>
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
                  <FileText className="w-6 h-6 text-teal-400" />
                </div>
              )}
              <div>
                <h1 className="text-lg font-bold tracking-tight text-slate-900">
                  {certificate.clinicName || clinicSettings.clinicName}
                </h1>
                <p className="text-xs text-slate-600">
                  {performingBranch?.name || certificate.branchName}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {performingBranch?.address || clinicSettings.address} · Tel:{' '}
                  {performingBranch?.phone || clinicSettings.phone}
                </p>
              </div>
            </div>

            <div className="text-right text-xs text-slate-700 space-y-0.5 font-mono">
              <div className="font-bold text-slate-900 text-sm">Ref: {certificate.certificateReference}</div>
              <div>Verification Code: {certificate.verificationCode}</div>
              <div>Version: v{certificate.versionNumber || 1}</div>
              {certificate.supersedesReference && <div>Supersedes: {certificate.supersedesReference}</div>}
              <div>Issue Date: {certificate.issueDate}</div>
            </div>
          </div>

          {/* Title Banner */}
          <div className="text-center space-y-1 py-2">
            <h2 className="text-base font-extrabold uppercase tracking-wider text-slate-900">
              {certificate.customDocumentTitle || certificate.certificateType}
            </h2>
            <p className="text-xs text-slate-500 font-mono">
              Official Clinical Document issued under physician authorization.
            </p>
          </div>

          {/* Patient & Encounter Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl border border-slate-300 bg-slate-50 text-xs">
            <div className="space-y-1">
              <div>
                <strong className="text-slate-700">Patient Name:</strong>{' '}
                <span className="font-bold text-slate-900">{certificate.patientName}</span>
              </div>
              <div>
                <strong className="text-slate-700">Permanent Patient Code:</strong>{' '}
                <span className="font-mono">{certificate.patientCode}</span>
              </div>
              <div>
                <strong className="text-slate-700">Attending Physician:</strong>{' '}
                <span className="font-semibold">{certificate.doctorName}</span>
              </div>
              {certificate.doctorQualification && (
                <div>
                  <strong className="text-slate-700">Qualification:</strong> <span>{certificate.doctorQualification}</span>
                </div>
              )}
            </div>
            <div className="space-y-1">
              <div>
                <strong className="text-slate-700">Clinical Encounter Ref:</strong>{' '}
                <span className="font-mono">{certificate.consultationId}</span>
              </div>
              <div>
                <strong className="text-slate-700">Visit Date:</strong>{' '}
                <span className="font-mono">{certificate.visitDate}</span>
              </div>
              {certificate.validFrom && certificate.validUntil && (
                <div>
                  <strong className="text-slate-700">Validity Window:</strong>{' '}
                  <span className="font-mono">
                    {certificate.validFrom} to {certificate.validUntil}
                  </span>
                </div>
              )}
              {certificate.leaveFromDate && certificate.leaveToDate && (
                <div>
                  <strong className="text-slate-700">Recommended Leave:</strong>{' '}
                  <span className="font-mono font-bold text-teal-700">
                    {certificate.leaveFromDate} to {certificate.leaveToDate}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Clinical Statements Box */}
          <div className="p-4 rounded-xl border border-slate-300 bg-white space-y-2 text-xs">
            <div className="font-bold uppercase tracking-wider text-[10px] text-slate-500">
              Doctor-Authored Clinical Statement
            </div>
            <p className="text-slate-900 whitespace-pre-wrap leading-relaxed text-sm font-medium">
              {certificate.clinicalStatements}
            </p>
          </div>

          {/* Restrictions / Notes */}
          {certificate.restrictionsOrNotes && (
            <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs space-y-1">
              <div className="font-bold uppercase tracking-wider text-[10px] text-slate-500">
                Clinical Restrictions &amp; Recommendations
              </div>
              <p className="text-slate-800 whitespace-pre-wrap">{certificate.restrictionsOrNotes}</p>
            </div>
          )}

          {/* Sign-off & Disclaimer Footer */}
          <div className="pt-8 flex flex-wrap items-end justify-between gap-4 border-t border-slate-300">
            <div className="text-[11px] text-slate-500 max-w-md space-y-1 font-mono">
              <p>{CERTIFICATE_VISUAL_SIGN_OFF_LABEL}</p>
              <p>
                Verify online at SmartCare portal using Reference <strong>{certificate.certificateReference}</strong> and Code{' '}
                <strong>{certificate.verificationCode}</strong>.
              </p>
              <p>
                {certificate.clinicName} · {certificate.branchName}
              </p>
            </div>

            <div className="text-center min-w-[220px] space-y-1">
              <div className="h-10 flex items-center justify-center font-serif italic font-bold text-slate-900 text-sm">
                {certificate.doctorName}
              </div>
              <div className="border-t border-slate-900 pt-1 text-xs font-bold text-slate-900">
                {certificate.doctorName}
              </div>
              <div className="text-[10px] text-slate-600 font-mono">
                {certificate.doctorQualification || 'Authorized Physician'}
                {certificate.doctorRegistrationNumber ? ` · Reg: ${certificate.doctorRegistrationNumber}` : ''}
              </div>
              <div className="text-[10px] text-slate-500 font-mono">
                {certificate.issuedAt ? `Issued: ${formatDateTime(certificate.issuedAt)}` : `Created: ${formatDate(certificate.createdAt)}`}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
