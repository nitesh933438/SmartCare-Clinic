/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  CertificateTemplateConfig,
  CertificateType,
  CertificateVerificationView,
  MedicalCertificateRecord,
  MedicalCertificateStatus,
} from '../types/clinic';
import {
  CERTIFICATE_TYPES,
  canConfigureCertificateTemplates,
  canDoctorApproveOrIssueCertificate,
} from '../lib/medicalCertificates';
import { CertificatePrintModal } from '../components/certificates/CertificatePrintModal';
import {
  Award,
  CheckCircle2,
  Clock,
  Download,
  FileCheck,
  FileText,
  Filter,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
  AlertTriangle,
  Lock,
  Printer,
  Eye,
  RotateCcw,
} from 'lucide-react';

type CertificatesSubTab = 'issuance' | 'verify' | 'templates';

export const MedicalCertificatesPage: React.FC = () => {
  const { currentUser, firebaseUser } = useAuth();
  const {
    branches,
    patients,
    consultations,
    doctors,
    certificateTemplates,
    medicalCertificates,
    saveCertificateTemplate,
    createCertificateDraft,
    updateCertificateDraft,
    approveCertificate,
    issueCertificate,
    replaceIssuedCertificate,
    revokeIssuedCertificate,
    verifyCertificateReference,
    formatDate,
    formatDateTime,
    isOffline,
    isDemoMode,
  } = useData();

  const isLiveOffline = !isDemoMode && isOffline;
  const staffActor = useMemo(() => {
    if (!currentUser) return null;
    const matchingDoc = doctors.find(
      (d) =>
        d.name.toLowerCase() === currentUser.name.toLowerCase() ||
        (currentUser.staffId && d.staffId === currentUser.staffId)
    );
    return {
      uid: firebaseUser?.uid || currentUser.uid || currentUser.id,
      name: currentUser.name,
      role: currentUser.role,
      status: currentUser.status || 'active',
      branchId: currentUser.branchId,
      branchIds: currentUser.branchIds,
      qualification: matchingDoc?.qualification,
      registrationNumber: matchingDoc?.registrationNumber,
    };
  }, [currentUser, firebaseUser?.uid, doctors]);

  const canManageTemplates = canConfigureCertificateTemplates(staffActor);
  const canDoctorIssue = canDoctorApproveOrIssueCertificate(staffActor);
  const isReceptionist = currentUser?.role === 'Receptionist';

  const [subTab, setSubTab] = useState<CertificatesSubTab>('issuance');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modals & Action States
  const [printTargetCert, setPrintTargetCert] = useState<MedicalCertificateRecord | null>(null);
  const [isPrepareDraftOpen, setIsPrepareDraftOpen] = useState(false);
  const [editTargetCert, setEditTargetCert] = useState<MedicalCertificateRecord | null>(null);
  const [replaceTargetCert, setReplaceTargetCert] = useState<MedicalCertificateRecord | null>(null);
  const [revokeTargetCert, setRevokeTargetCert] = useState<MedicalCertificateRecord | null>(null);
  const [templateEditTarget, setTemplateEditTarget] = useState<CertificateTemplateConfig | null>(
    null
  );

  // Prepare Draft Form State
  const [draftPatientId, setDraftPatientId] = useState<string>('');
  const [draftConsultationId, setDraftConsultationId] = useState<string>('');
  const [draftType, setDraftType] = useState<CertificateType>('Medical Certificate');
  const [draftCustomTitle, setDraftCustomTitle] = useState<string>('');
  const [draftIssueDate, setDraftIssueDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [draftValidFrom, setDraftValidFrom] = useState<string>('');
  const [draftValidUntil, setDraftValidUntil] = useState<string>('');
  const [draftLeaveFrom, setDraftLeaveFrom] = useState<string>('');
  const [draftLeaveTo, setDraftLeaveTo] = useState<string>('');
  const [draftStatements, setDraftStatements] = useState<string>('');
  const [draftRestrictions, setDraftRestrictions] = useState<string>('');
  const [draftActionBusy, setDraftActionBusy] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Replace Form State
  const [replaceReason, setReplaceReason] = useState<string>('');
  const [replaceStatements, setReplaceStatements] = useState<string>('');
  const [replaceBusy, setReplaceBusy] = useState(false);
  const [replaceError, setReplaceError] = useState<string | null>(null);

  // Revoke Form State
  const [revokeReason, setRevokeReason] = useState<string>('');
  const [revokeBusy, setRevokeBusy] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  // Verification Search Tab State
  const [verifyRefInput, setVerifyRefInput] = useState<string>('');
  const [verifyCodeInput, setVerifyCodeInput] = useState<string>('');
  const [verificationResult, setVerificationResult] = useState<CertificateVerificationView | null>(
    null
  );
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // Template Form State
  const [tplType, setTplType] = useState<CertificateType>('Medical Certificate');
  const [tplTitle, setTplTitle] = useState<string>('');
  const [tplDescription, setTplDescription] = useState<string>('');
  const [tplGuidance, setTplGuidance] = useState<string>('');
  const [tplRequiresLeave, setTplRequiresLeave] = useState<boolean>(false);
  const [tplBusy, setTplBusy] = useState(false);
  const [tplError, setTplError] = useState<string | null>(null);

  // Filtered certificates list
  const filteredCertificates = useMemo(() => {
    return medicalCertificates.filter((cert) => {
      if (statusFilter !== 'all' && cert.status !== statusFilter) return false;
      if (typeFilter !== 'all' && cert.certificateType !== typeFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesRef = cert.certificateReference.toLowerCase().includes(q);
        const matchesPatient = cert.patientName.toLowerCase().includes(q) || cert.patientCode.toLowerCase().includes(q);
        const matchesDoctor = cert.doctorName.toLowerCase().includes(q);
        if (!matchesRef && !matchesPatient && !matchesDoctor) return false;
      }
      return true;
    });
  }, [medicalCertificates, statusFilter, typeFilter, searchQuery]);

  const selectedDraftPatient = useMemo(
    () => patients.find((p) => p.id === draftPatientId || p.patientId === draftPatientId),
    [patients, draftPatientId]
  );

  const patientConsultations = useMemo(() => {
    if (!selectedDraftPatient) return [];
    return consultations.filter(
      (c) => c.patientId === selectedDraftPatient.id || c.patientId === selectedDraftPatient.patientId
    );
  }, [consultations, selectedDraftPatient]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-teal-600 dark:text-teal-400 uppercase tracking-wider">
            <Award className="w-4 h-4" />
            <span>Phase 43 · Clinical Document Issuance &amp; Verification</span>
          </div>
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">
            Medical Certificates &amp; Clinical Document Governance
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Doctor-authorized clinical certificates, tamper-evident private PDF issuance, SHA-256 verification, and zero-PII validation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canDoctorIssue && (
            <button
              type="button"
              onClick={() => {
                setDraftError(null);
                setDraftStatements('');
                setDraftCustomTitle('');
                setIsPrepareDraftOpen(true);
              }}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Prepare Certificate Draft</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      {actionFeedback && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            actionFeedback.type === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
              : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          <span>{actionFeedback.text}</span>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="font-semibold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button
          type="button"
          onClick={() => setSubTab('issuance')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
            subTab === 'issuance'
              ? 'bg-teal-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Certificates &amp; Issuance ({medicalCertificates.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('verify')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
            subTab === 'verify'
              ? 'bg-teal-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Verify Certificate Reference</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('templates')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
            subTab === 'templates'
              ? 'bg-teal-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <FileCheck className="w-4 h-4" />
          <span>Certificate Templates ({certificateTemplates.length})</span>
        </button>
      </div>

      {/* TAB 1: CERTIFICATES & ISSUANCE */}
      {subTab === 'issuance' && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative min-w-[240px] flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by reference, patient name, or doctor..."
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter certificates by status"
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              >
                <option value="all">All Statuses</option>
                <option value="Draft">Draft</option>
                <option value="Pending Doctor Approval">Pending Approval</option>
                <option value="Approved">Approved</option>
                <option value="Issued">Issued</option>
                <option value="Revoked">Revoked</option>
              </select>

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                aria-label="Filter certificates by type"
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              >
                <option value="all">All Certificate Types</option>
                {CERTIFICATE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="text-xs text-slate-500 font-mono">
              Showing {filteredCertificates.length} of {medicalCertificates.length} records
            </div>
          </div>

          {/* Certificates Table / Cards */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                    <th className="py-3 px-4 font-bold">Certificate Ref &amp; Type</th>
                    <th className="py-3 px-4 font-bold">Patient</th>
                    <th className="py-3 px-4 font-bold">Doctor &amp; Branch</th>
                    <th className="py-3 px-4 font-bold">Status &amp; Dates</th>
                    <th className="py-3 px-4 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredCertificates.map((cert) => {
                    const isIssued = cert.status === 'Issued';
                    const isRevoked = cert.status === 'Revoked';
                    const isPending = cert.status === 'Pending Doctor Approval' || cert.status === 'Draft';

                    return (
                      <tr key={cert.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-teal-600 dark:text-teal-400">
                            {cert.certificateReference}
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                            {cert.customDocumentTitle || cert.certificateType}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            Verification Code: {cert.verificationCode} · v{cert.versionNumber || 1}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900 dark:text-white">{cert.patientName}</div>
                          <div className="text-[11px] text-slate-500 font-mono">{cert.patientCode}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-800 dark:text-slate-200">{cert.doctorName}</div>
                          <div className="text-[11px] text-slate-500 truncate max-w-[200px]">{cert.branchName}</div>
                        </td>
                        <td className="py-3 px-4 space-y-1">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold border ${
                              isIssued
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                : isRevoked
                                ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                                : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                            }`}
                          >
                            {cert.status}
                          </span>
                          <div className="text-[11px] text-slate-500 font-mono">
                            Issue Date: {cert.issueDate}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setPrintTargetCert(cert)}
                            className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer inline-flex items-center gap-1"
                            title="View / Print A4 Preview"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Preview</span>
                          </button>

                          {canDoctorIssue && isPending && (
                            <button
                              type="button"
                              disabled={draftActionBusy}
                              onClick={async () => {
                                setDraftActionBusy(true);
                                setActionFeedback(null);
                                try {
                                  if (cert.status === 'Draft') {
                                    await approveCertificate(cert.id);
                                  }
                                  await issueCertificate({ certificateId: cert.id, approveAndIssue: true });
                                  setActionFeedback({
                                    type: 'success',
                                    text: `Certificate ${cert.certificateReference} approved and issued.`,
                                  });
                                } catch (err: any) {
                                  setActionFeedback({
                                    type: 'error',
                                    text: err?.message || 'Failed to issue certificate.',
                                  });
                                } finally {
                                  setDraftActionBusy(false);
                                }
                              }}
                              className="px-2.5 py-1 rounded bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer inline-flex items-center gap-1"
                            >
                              <span>Approve &amp; Issue</span>
                            </button>
                          )}

                          {canDoctorIssue && isIssued && !cert.supersededByCertificateId && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setReplaceError(null);
                                  setReplaceReason('');
                                  setReplaceStatements(cert.clinicalStatements);
                                  setReplaceTargetCert(cert);
                                }}
                                className="px-2.5 py-1 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-semibold cursor-pointer"
                              >
                                Replace
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRevokeReason('');
                                  setRevokeTargetCert(cert);
                                }}
                                className="px-2.5 py-1 rounded bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-semibold cursor-pointer"
                              >
                                Revoke
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {filteredCertificates.length === 0 && (
              <div className="p-12 text-center text-xs text-slate-500">
                No medical certificates match the selected filters.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: VERIFY CERTIFICATE REFERENCE */}
      {subTab === 'verify' && (
        <div className="max-w-xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
          <div className="text-center space-y-1">
            <ShieldCheck className="w-10 h-10 text-teal-600 mx-auto" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Official Certificate Verification Portal
            </h2>
            <p className="text-xs text-slate-500">
              Enter the Certificate Reference (e.g. CERT-2026-101K7P2) and 6-character Verification Code to verify authenticity. Minimum-necessary non-PII verification response.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1 uppercase">
                Certificate Reference Number
              </label>
              <input
                type="text"
                value={verifyRefInput}
                onChange={(e) => setVerifyRefInput(e.target.value)}
                placeholder="CERT-2026-XXXX"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono uppercase text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1 uppercase">
                Verification Code (6 Chars)
              </label>
              <input
                type="text"
                maxLength={6}
                value={verifyCodeInput}
                onChange={(e) => setVerifyCodeInput(e.target.value.toUpperCase())}
                placeholder="K7P2M9"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono uppercase tracking-widest text-slate-900 dark:text-white"
              />
            </div>

            {verifyError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs">
                {verifyError}
              </div>
            )}

            <button
              type="button"
              disabled={verifyBusy}
              onClick={async () => {
                setVerifyError(null);
                setVerificationResult(null);
                setVerifyBusy(true);
                try {
                  const res = await verifyCertificateReference({
                    certificateReference: verifyRefInput,
                    verificationCode: verifyCodeInput,
                  });
                  setVerificationResult(res);
                } catch (err: any) {
                  setVerifyError(err?.message || 'Verification failed.');
                } finally {
                  setVerifyBusy(false);
                }
              }}
              className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shadow-sm"
            >
              {verifyBusy && <RefreshCw className="w-4 h-4 animate-spin" />}
              <span>Verify Certificate Authenticity</span>
            </button>
          </div>

          {verificationResult && (
            <div className="p-5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Verification Successful</span>
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    verificationResult.validityStatus === 'Valid'
                      ? 'bg-emerald-200 text-emerald-900'
                      : verificationResult.validityStatus === 'Revoked'
                      ? 'bg-rose-200 text-rose-900'
                      : 'bg-amber-200 text-amber-900'
                  }`}
                >
                  {verificationResult.validityStatus}
                </span>
              </div>

              <div className="space-y-1 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                <div>Reference: {verificationResult.certificateReference}</div>
                <div>Type: {verificationResult.certificateType}</div>
                <div>Clinic: {verificationResult.clinicName} · {verificationResult.branchName}</div>
                <div>Issue Date: {verificationResult.issueDate}</div>
                {verificationResult.validUntil && <div>Valid Until: {verificationResult.validUntil}</div>}
                {verificationResult.revokedAt && <div>Revoked At: {verificationResult.revokedAt}</div>}
                {verificationResult.supersededByReference && (
                  <div>Superseded By: {verificationResult.supersededByReference}</div>
                )}
              </div>

              <div className="text-[10px] text-slate-500 italic pt-1 border-t border-emerald-200 dark:border-emerald-900">
                Privacy Notice: Patient name, diagnosis, and medical history are strictly withheld from unauthenticated reference lookups.
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CERTIFICATE TEMPLATES */}
      {subTab === 'templates' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Configurable Certificate Templates ({certificateTemplates.length})
              </h2>
              <p className="text-xs text-slate-500">
                Administrator-managed templates establishing default structures for medical and leave certificates. Prohibits auto-generated fitness claims.
              </p>
            </div>
            {canManageTemplates && (
              <button
                type="button"
                onClick={() => {
                  setTplError(null);
                  setTplTitle('');
                  setTplDescription('');
                  setTplGuidance('');
                  setTemplateEditTarget({
                    id: '',
                    certificateType: 'Medical Certificate',
                    title: '',
                    description: '',
                    defaultValidityRequired: false,
                    requiresLeaveDates: false,
                    requiresConsultation: true,
                    guidanceNotes: '',
                    active: true,
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString(),
                  });
                }}
                className="px-3 py-1.5 bg-slate-900 dark:bg-teal-600 text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                Create Template
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {certificateTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 font-semibold text-[10px]">
                      {tpl.certificateType}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        tpl.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {tpl.active ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">{tpl.title}</h3>
                  <p className="text-slate-600 dark:text-slate-400">{tpl.description}</p>

                  <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-800/60 text-[11px] text-slate-500 space-y-1">
                    <div>
                      <strong>Requires Consultation:</strong> {tpl.requiresConsultation ? 'Yes' : 'No'}
                    </div>
                    <div>
                      <strong>Requires Leave Dates:</strong> {tpl.requiresLeaveDates ? 'Yes' : 'No'}
                    </div>
                    {tpl.guidanceNotes && (
                      <div className="pt-1 text-slate-600 dark:text-slate-300">
                        <strong>Guidance:</strong> {tpl.guidanceNotes}
                      </div>
                    )}
                  </div>
                </div>

                {canManageTemplates && (
                  <button
                    type="button"
                    onClick={() => {
                      setTplError(null);
                      setTplType(tpl.certificateType);
                      setTplTitle(tpl.title);
                      setTplDescription(tpl.description);
                      setTplGuidance(tpl.guidanceNotes);
                      setTplRequiresLeave(tpl.requiresLeaveDates);
                      setTemplateEditTarget(tpl);
                    }}
                    className="w-full py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
                  >
                    Edit Template
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PRINT / PREVIEW MODAL */}
      <CertificatePrintModal
        certificate={printTargetCert}
        isOpen={Boolean(printTargetCert)}
        onClose={() => setPrintTargetCert(null)}
      />

      {/* PREPARE CERTIFICATE DRAFT MODAL */}
      {isPrepareDraftOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden my-6">
            <div className="p-4 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-teal-600" />
                <span>Prepare Clinical Certificate Draft</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsPrepareDraftOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-700 dark:text-slate-400 rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setDraftError(null);
                setDraftActionBusy(true);
                try {
                  await createCertificateDraft({
                    patientId: draftPatientId,
                    consultationId: draftConsultationId,
                    certificateType: draftType,
                    customDocumentTitle: draftCustomTitle,
                    issueDate: draftIssueDate,
                    validFrom: draftValidFrom || undefined,
                    validUntil: draftValidUntil || undefined,
                    leaveFromDate: draftLeaveFrom || undefined,
                    leaveToDate: draftLeaveTo || undefined,
                    clinicalStatements: draftStatements,
                    restrictionsOrNotes: draftRestrictions || undefined,
                    initialStatus: 'Pending Doctor Approval',
                  });
                  setIsPrepareDraftOpen(false);
                } catch (err: any) {
                  setDraftError(err?.message || 'Failed to prepare certificate draft.');
                } finally {
                  setDraftActionBusy(false);
                }
              }}
              className="p-6 space-y-4 text-xs"
            >
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Select Patient *
                </label>
                <select
                  required
                  value={draftPatientId}
                  onChange={(e) => {
                    setDraftPatientId(e.target.value);
                    setDraftConsultationId('');
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="">-- Choose Patient --</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.patientId})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Linked Clinical Consultation *
                </label>
                <select
                  required
                  value={draftConsultationId}
                  onChange={(e) => setDraftConsultationId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="">-- Choose Consultation --</option>
                  {patientConsultations.map((c) => (
                    <option key={c.id} value={c.id}>
                      Visit {c.date} · Dr. {c.doctorName} · {c.diagnosis || 'Consultation'}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Certificate Type *
                  </label>
                  <select
                    value={draftType}
                    onChange={(e) => setDraftType(e.target.value as CertificateType)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {CERTIFICATE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Custom Title (Optional)
                  </label>
                  <input
                    type="text"
                    value={draftCustomTitle}
                    onChange={(e) => setDraftCustomTitle(e.target.value)}
                    placeholder="e.g. Special Fit for Duty Certificate"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Issue Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={draftIssueDate}
                    onChange={(e) => setDraftIssueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Valid From
                  </label>
                  <input
                    type="date"
                    value={draftValidFrom}
                    onChange={(e) => setDraftValidFrom(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Valid Until
                  </label>
                  <input
                    type="date"
                    value={draftValidUntil}
                    onChange={(e) => setDraftValidUntil(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              {draftType === 'Sick Leave Certificate' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200">
                  <div>
                    <label className="block font-semibold text-amber-900 dark:text-amber-200 mb-1">
                      Leave Start Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={draftLeaveFrom}
                      onChange={(e) => setDraftLeaveFrom(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-amber-900 dark:text-amber-200 mb-1">
                      Leave End Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={draftLeaveTo}
                      onChange={(e) => setDraftLeaveTo(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Doctor-Authored Clinical Statement * (Min 15 chars)
                </label>
                <textarea
                  required
                  rows={4}
                  value={draftStatements}
                  onChange={(e) => setDraftStatements(e.target.value)}
                  placeholder="Enter objective clinical findings, diagnosis summary, and recommended rest or care..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Restrictions or Special Notes (Optional)
                </label>
                <input
                  type="text"
                  value={draftRestrictions}
                  onChange={(e) => setDraftRestrictions(e.target.value)}
                  placeholder="e.g. Light duties recommended for 3 days"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              {draftError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                  {draftError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setIsPrepareDraftOpen(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={draftActionBusy}
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white font-bold rounded-xl cursor-pointer flex items-center gap-2 disabled:opacity-50"
                >
                  {draftActionBusy && <RefreshCw className="w-4 h-4 animate-spin" />}
                  <span>Save &amp; Issue Certificate</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REPLACE CERTIFICATE MODAL */}
      {replaceTargetCert && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden my-6">
            <div className="p-4 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Issue Replacement for {replaceTargetCert.certificateReference}
              </h3>
              <button onClick={() => setReplaceTargetCert(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setReplaceBusy(true);
                setReplaceError(null);
                try {
                  await replaceIssuedCertificate({
                    originalCertificateId: replaceTargetCert.id,
                    replacementReason: replaceReason,
                    clinicalStatements: replaceStatements,
                  });
                  setActionFeedback({
                    type: 'success',
                    text: `Replacement issued for ${replaceTargetCert.certificateReference}.`,
                  });
                  setReplaceTargetCert(null);
                } catch (err: any) {
                  setReplaceError(err?.message || 'Failed to issue replacement certificate.');
                } finally {
                  setReplaceBusy(false);
                }
              }}
              className="p-6 space-y-4 text-xs"
            >
              {replaceError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300">
                  {replaceError}
                </div>
              )}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Replacement Reason * (Min 5 chars)
                </label>
                <input
                  type="text"
                  required
                  value={replaceReason}
                  onChange={(e) => setReplaceReason(e.target.value)}
                  placeholder="e.g. Corrected validity dates per patient request"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Updated Clinical Statement *
                </label>
                <textarea
                  required
                  rows={4}
                  value={replaceStatements}
                  onChange={(e) => setReplaceStatements(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReplaceTargetCert(null)}
                  className="px-4 py-2 bg-slate-100 rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={replaceBusy}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl cursor-pointer flex items-center gap-2"
                >
                  {replaceBusy && <RefreshCw className="w-4 h-4 animate-spin" />}
                  <span>Issue Version #{((replaceTargetCert.versionNumber || 1) + 1)} Replacement</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REVOKE CERTIFICATE MODAL */}
      {revokeTargetCert && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden my-6">
            <div className="p-4 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <h3 className="font-bold text-sm text-rose-700">
                Revoke Certificate {revokeTargetCert.certificateReference}
              </h3>
              <button onClick={() => setRevokeTargetCert(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setRevokeBusy(true);
                setRevokeError(null);
                try {
                  await revokeIssuedCertificate({
                    certificateId: revokeTargetCert.id,
                    revocationReason: revokeReason,
                  });
                  setActionFeedback({
                    type: 'success',
                    text: `Certificate ${revokeTargetCert.certificateReference} revoked.`,
                  });
                  setRevokeTargetCert(null);
                } catch (err: any) {
                  setRevokeError(err?.message || 'Failed to revoke certificate.');
                } finally {
                  setRevokeBusy(false);
                }
              }}
              className="p-6 space-y-4 text-xs"
            >
              {revokeError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300">
                  {revokeError}
                </div>
              )}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Revocation Reason * (Min 5 chars)
                </label>
                <textarea
                  required
                  rows={3}
                  value={revokeReason}
                  onChange={(e) => setRevokeReason(e.target.value)}
                  placeholder="State reason for revoking this clinical certificate..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRevokeTargetCert(null)}
                  className="px-4 py-2 bg-slate-100 rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={revokeBusy}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl cursor-pointer flex items-center gap-2"
                >
                  {revokeBusy && <RefreshCw className="w-4 h-4 animate-spin" />}
                  <span>Confirm Revocation</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT / CREATE TEMPLATE MODAL */}
      {templateEditTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden my-6">
            <div className="p-4 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                {templateEditTarget.id ? 'Edit Certificate Template' : 'Create Certificate Template'}
              </h3>
              <button onClick={() => setTemplateEditTarget(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setTplError(null);
                setTplBusy(true);
                try {
                  await saveCertificateTemplate({
                    ...(templateEditTarget.id ? { id: templateEditTarget.id } : {}),
                    certificateType: tplType,
                    title: tplTitle,
                    description: tplDescription,
                    guidanceNotes: tplGuidance,
                    requiresLeaveDates: tplRequiresLeave,
                    active: templateEditTarget.active,
                  });
                  setTemplateEditTarget(null);
                } catch (err: any) {
                  setTplError(err?.message || 'Failed to save certificate template.');
                } finally {
                  setTplBusy(false);
                }
              }}
              className="p-6 space-y-4 text-xs"
            >
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Certificate Type *
                </label>
                <select
                  value={tplType}
                  onChange={(e) => setTplType(e.target.value as CertificateType)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {CERTIFICATE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Template Title * (3-100 chars)
                </label>
                <input
                  type="text"
                  required
                  value={tplTitle}
                  onChange={(e) => setTplTitle(e.target.value)}
                  placeholder="e.g. Standard Medical Sick Leave Template"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Description * (5-300 chars)
                </label>
                <textarea
                  required
                  rows={2}
                  value={tplDescription}
                  onChange={(e) => setTplDescription(e.target.value)}
                  placeholder="Brief administrative description of this template..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Clinical Guidance Notes (Optional)
                </label>
                <input
                  type="text"
                  value={tplGuidance}
                  onChange={(e) => setTplGuidance(e.target.value)}
                  placeholder="Guidance for attending physicians..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="tplRequiresLeave"
                  checked={tplRequiresLeave}
                  onChange={(e) => setTplRequiresLeave(e.target.checked)}
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <label htmlFor="tplRequiresLeave" className="font-semibold text-slate-700 dark:text-slate-300">
                  Requires configured sick leave start/end dates
                </label>
              </div>

              {tplError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800">
                  {tplError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTemplateEditTarget(null)}
                  className="px-4 py-2 bg-slate-100 rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={tplBusy}
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white font-bold rounded-xl cursor-pointer flex items-center gap-2"
                >
                  {tplBusy && <RefreshCw className="w-4 h-4 animate-spin" />}
                  <span>Save Template</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
