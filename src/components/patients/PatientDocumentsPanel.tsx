import React, { useMemo, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import {
  DocumentAccessClassification,
  DocumentCategory,
  DocumentRecordStatus,
  Patient,
  PatientDocumentRecord,
} from '../../types/clinic';
import {
  canRoleApproveDocumentForPatient,
  canRoleArchiveOrRestoreDocument,
  canRoleOpenPatientDocuments,
  canRoleSoftDeleteDocument,
  DOCUMENT_ACCESS_CLASSIFICATIONS,
  DOCUMENT_CATEGORIES,
  formatBytesCompact,
  RECEPTIONIST_ALLOWED_DOC_CATEGORIES,
  validateDocumentUploadCandidate,
} from '../../lib/patientDocuments';
import {
  Archive,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  FileText,
  History,
  Lock,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  AlertTriangle,
  Loader2,
  X,
} from 'lucide-react';

interface PatientDocumentsPanelProps {
  patient?: Patient | null;
  consultationId?: string;
  compact?: boolean;
}

export const PatientDocumentsPanel: React.FC<PatientDocumentsPanelProps> = ({
  patient,
  consultationId,
  compact = false,
}) => {
  const { currentUser } = useAuth();
  const {
    patients,
    patientDocuments,
    patientDocumentEvents,
    documentStorageStatus,
    uploadPatientDocument,
    downloadPatientDocument,
    setPatientDocumentApproval,
    archivePatientDocument,
    restorePatientDocument,
    softDeletePatientDocument,
    recordDocumentViewEvent,
    formatDateTime,
  } = useData();

  const role = currentUser?.role;
  const canOpen = canRoleOpenPatientDocuments(role);
  const canApprovePortal = canRoleApproveDocumentForPatient(role);
  const canSoftDelete = canRoleSoftDeleteDocument(role);

  const activePatients = useMemo(
    () => patients.filter((p) => p.status !== 'Archived'),
    [patients]
  );

  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    patient?.id || activePatients[0]?.id || ''
  );
  const targetPatient = useMemo(() => {
    if (patient) return patient;
    return patients.find((p) => p.id === selectedPatientId) || null;
  }, [patient, patients, selectedPatientId]);

  const allowedUploadCategories = useMemo(
    () =>
      role === 'Receptionist' ? RECEPTIONIST_ALLOWED_DOC_CATEGORIES : DOCUMENT_CATEGORIES,
    [role]
  );

  const [showUploadForm, setShowUploadForm] = useState(false);
  const [uploadCategory, setUploadCategory] = useState<DocumentCategory>(
    allowedUploadCategories[0] || 'Consent Form'
  );
  const [uploadAccessClass, setUploadAccessClass] =
    useState<DocumentAccessClassification>(
      role === 'Receptionist' ? 'Reception Administrative' : 'Clinical Staff Only'
    );
  const [uploadApprovePortal, setUploadApprovePortal] = useState(false);
  const [uploadNotes, setUploadNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const uploadIdemKeyRef = useRef<string>(
    `doc_up_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );

  const [statusFilter, setStatusFilter] = useState<'Active' | 'Archived' | 'Deleted' | 'All'>(
    'Active'
  );
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [inspectedDoc, setInspectedDoc] = useState<PatientDocumentRecord | null>(null);
  const [actionPrompt, setActionPrompt] = useState<{
    mode: 'archive' | 'restore' | 'delete';
    doc: PatientDocumentRecord;
  } | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [showAuditLog, setShowAuditLog] = useState(false);

  const filteredDocs = useMemo(() => {
    return patientDocuments.filter((doc) => {
      if (patient && doc.patientId !== patient.id && doc.patientCode !== patient.patientId) {
        return false;
      }
      if (!patient && selectedPatientId && selectedPatientId !== 'ALL') {
        if (doc.patientId !== selectedPatientId) return false;
      }
      if (statusFilter !== 'All' && doc.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && doc.category !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${doc.originalFilename} ${doc.patientName} ${doc.patientCode || ''} ${doc.category} ${doc.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [patientDocuments, patient, selectedPatientId, statusFilter, categoryFilter, searchQuery]);

  const filteredEvents = useMemo(() => {
    return patientDocumentEvents.filter((ev) => {
      if (patient) {
        return ev.patientId === patient.id || ev.patientCode === patient.patientId;
      }
      if (selectedPatientId && selectedPatientId !== 'ALL') {
        return ev.patientId === selectedPatientId;
      }
      return true;
    });
  }, [patientDocumentEvents, patient, selectedPatientId]);

  const precheckResult = useMemo(() => {
    if (!selectedFile) return null;
    return validateDocumentUploadCandidate({
      filename: selectedFile.name,
      mimeType: selectedFile.type,
      sizeBytes: selectedFile.size,
      category: uploadCategory,
      accessClassification:
        role === 'Receptionist' ? 'Reception Administrative' : uploadAccessClass,
      actorRole: role,
      patient: targetPatient,
    });
  }, [selectedFile, uploadCategory, uploadAccessClass, role, targetPatient]);

  if (!canOpen) {
    return (
      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300">
        <Lock className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold text-slate-900 dark:text-white">
            Restricted Medical Attachments
          </p>
          <p className="mt-0.5">
            Clinical document records are not accessible to {role || 'this'} accounts.
          </p>
        </div>
      </div>
    );
  }

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading || !selectedFile || !targetPatient) return;
    setNotice(null);
    setUploading(true);
    try {
      const effectiveClass: DocumentAccessClassification =
        role === 'Receptionist'
          ? 'Reception Administrative'
          : role === 'Doctor' && uploadApprovePortal
          ? 'Patient Portal Approved'
          : uploadAccessClass;

      const res = await uploadPatientDocument({
        patientId: targetPatient.id,
        consultationId,
        category: uploadCategory,
        accessClassification: effectiveClass,
        patientApproved: role === 'Doctor' ? uploadApprovePortal : false,
        file: selectedFile,
        notes: uploadNotes,
        idempotencyKey: uploadIdemKeyRef.current,
      });

      uploadIdemKeyRef.current = `doc_up_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      setSelectedFile(null);
      setUploadNotes('');
      setUploadApprovePortal(false);
      setShowUploadForm(false);
      setNotice({
        type: 'ok',
        text: res.deduplicated
          ? `Document "${res.document.sanitizedFilename}" was already recorded (idempotent retry prevented duplicate).`
          : `Uploaded "${res.document.sanitizedFilename}" (${formatBytesCompact(res.document.fileSizeBytes)}) · SHA-256: ${res.document.sha256Checksum.slice(0, 12)}…`,
      });
    } catch (err: any) {
      setNotice({
        type: 'err',
        text: err?.message || 'Document upload failed. No partial metadata saved.',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (doc: PatientDocumentRecord) => {
    setNotice(null);
    setBusyDocId(doc.id);
    try {
      const res = await downloadPatientDocument(doc.id);
      const bufferSlice = res.bytes.buffer.slice(
        res.bytes.byteOffset,
        res.bytes.byteOffset + res.bytes.byteLength
      ) as ArrayBuffer;
      const blob = new Blob([bufferSlice], { type: res.mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setNotice({
        type: 'ok',
        text: `Downloaded "${res.filename}" with verified SHA-256 integrity checksum.`,
      });
    } catch (err: any) {
      setNotice({
        type: 'err',
        text: err?.message || 'Unable to authorize or verify document download.',
      });
    } finally {
      setBusyDocId(null);
    }
  };

  const handleToggleApproval = async (doc: PatientDocumentRecord) => {
    setNotice(null);
    setBusyDocId(doc.id);
    try {
      const updated = await setPatientDocumentApproval({
        documentId: doc.id,
        approved: !doc.patientApproved,
      });
      setNotice({
        type: 'ok',
        text: updated.patientApproved
          ? `Doctor approved "${updated.sanitizedFilename}" for Patient Portal visibility.`
          : `Revoked Patient Portal visibility for "${updated.sanitizedFilename}".`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to update approval status.' });
    } finally {
      setBusyDocId(null);
    }
  };

  const handleExecuteReasonAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionPrompt) return;
    setNotice(null);
    setBusyDocId(actionPrompt.doc.id);
    try {
      if (actionPrompt.mode === 'archive') {
        await archivePatientDocument({
          documentId: actionPrompt.doc.id,
          reason: actionReason,
        });
        setNotice({
          type: 'ok',
          text: `Archived "${actionPrompt.doc.sanitizedFilename}". History and storage reference preserved.`,
        });
      } else if (actionPrompt.mode === 'restore') {
        await restorePatientDocument({
          documentId: actionPrompt.doc.id,
          reason: actionReason,
        });
        setNotice({
          type: 'ok',
          text: `Restored "${actionPrompt.doc.sanitizedFilename}" to Active status (Doctor approval required before Patient Portal release).`,
        });
      } else {
        await softDeletePatientDocument({
          documentId: actionPrompt.doc.id,
          reason: actionReason,
        });
        setNotice({
          type: 'ok',
          text: `Marked "${actionPrompt.doc.sanitizedFilename}" as Deleted (immutable audit trail preserved).`,
        });
      }
      setActionPrompt(null);
      setActionReason('');
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Action failed.' });
    } finally {
      setBusyDocId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Storage Architecture & Integrity Honesty Banner */}
      <div
        className={`p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
          documentStorageStatus.mode === 'live_unconfigured'
            ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
            : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
        }`}
      >
        <div className="space-y-0.5">
          <div className="font-semibold flex items-center gap-1.5">
            {documentStorageStatus.mode === 'live_unconfigured' ? (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            )}
            <span>{documentStorageStatus.providerLabel}</span>
          </div>
          <p className="text-[11px] opacity-85">
            {documentStorageStatus.integrityMechanism}. {documentStorageStatus.encryptionAtRestClaim}.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {(role === 'Admin' || role === 'Doctor') && (
            <button
              type="button"
              onClick={() => setShowAuditLog((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span>Audit Log ({filteredEvents.length})</span>
            </button>
          )}
          <button
            type="button"
            disabled={targetPatient?.status === 'Archived'}
            onClick={() => setShowUploadForm((v) => !v)}
            className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{showUploadForm ? 'Close Upload' : 'Upload Document'}</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Upload Form */}
      {showUploadForm && (
        <form
          onSubmit={handleUploadSubmit}
          className="p-4 rounded-xl border border-teal-200 dark:border-teal-800 bg-white dark:bg-slate-900 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-900 dark:text-white">
              Upload Patient Attachment (PDF, PNG, JPG, WEBP · Max 10 MB)
            </span>
            <span className="text-[11px] font-mono text-slate-500">
              Role: {role}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {!patient && (
              <div>
                <label className="block font-semibold mb-1">Patient *</label>
                <select
                  value={selectedPatientId === 'ALL' ? activePatients[0]?.id || '' : selectedPatientId}
                  onChange={(e) => setSelectedPatientId(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {activePatients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.patientId})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block font-semibold mb-1">Category *</label>
              <select
                value={uploadCategory}
                onChange={(e) => setUploadCategory(e.target.value as DocumentCategory)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {allowedUploadCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1">Access Classification *</label>
              {role === 'Receptionist' ? (
                <div className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                  Reception Administrative (Scoped)
                </div>
              ) : (
                <select
                  value={uploadAccessClass}
                  onChange={(e) =>
                    setUploadAccessClass(e.target.value as DocumentAccessClassification)
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {DOCUMENT_ACCESS_CLASSIFICATIONS.filter(
                    (c) => role === 'Doctor' || c !== 'Patient Portal Approved'
                  ).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Select File *</label>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  setSelectedFile(file);
                  uploadIdemKeyRef.current = `doc_up_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
                }}
                className="w-full text-xs text-slate-700 dark:text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-100 dark:file:bg-slate-800 file:text-xs file:font-semibold"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Clinical / Intake Notes</label>
              <input
                type="text"
                maxLength={280}
                value={uploadNotes}
                onChange={(e) => setUploadNotes(e.target.value)}
                placeholder="Optional summary or lab reference..."
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
          </div>

          {selectedFile && precheckResult && (
            <div
              className={`p-2.5 rounded-lg border text-[11px] flex items-center justify-between ${
                precheckResult.valid
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
              }`}
            >
              <span>
                {precheckResult.valid
                  ? `Validated: ${precheckResult.sanitizedFilename} (${selectedFile.type} · ${formatBytesCompact(selectedFile.size)})`
                  : precheckResult.error}
              </span>
            </div>
          )}

          {canApprovePortal ? (
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={uploadApprovePortal}
                onChange={(e) => setUploadApprovePortal(e.target.checked)}
                className="rounded border-slate-300 text-teal-600"
              />
              <span>
                Approve immediately for Patient Portal visibility (Doctor authorization)
              </span>
            </label>
          ) : (
            <div className="text-[11px] text-slate-500">
              Note: Uploaded files remain internal until an active Doctor approves Patient Portal visibility.
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowUploadForm(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading || !selectedFile || !precheckResult?.valid || !targetPatient}
              className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {uploading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{uploading ? 'Uploading & Hashing...' : 'Verify & Upload'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {!patient && (
          <select
            aria-label="Filter documents by patient"
            value={selectedPatientId}
            onChange={(e) => setSelectedPatientId(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="ALL">All Patients</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.patientId})
              </option>
            ))}
          </select>
        )}

        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search filename, category, notes..."
          className="flex-1 min-w-44 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        />

        <select
          aria-label="Filter documents by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="all">All Permitted Categories</option>
          {allowedUploadCategories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        {(role === 'Admin' || role === 'Doctor') && (
          <select
            aria-label="Filter documents by status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'Active' | 'Archived' | 'Deleted' | 'All')
            }
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="Active">Active</option>
            <option value="Archived">Archived</option>
            {role === 'Admin' && <option value="Deleted">Deleted (Audit Metadata)</option>}
            <option value="All">All Visible</option>
          </select>
        )}
      </div>

      {/* Document Reason Modal Inline Prompt */}
      {actionPrompt && (
        <form
          onSubmit={handleExecuteReasonAction}
          className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 space-y-2 text-xs"
        >
          <div className="font-bold text-slate-900 dark:text-white">
            {actionPrompt.mode === 'archive'
              ? `Archive "${actionPrompt.doc.sanitizedFilename}"`
              : actionPrompt.mode === 'restore'
              ? `Restore "${actionPrompt.doc.sanitizedFilename}" to Active`
              : `Mark "${actionPrompt.doc.sanitizedFilename}" as Deleted (Audit Metadata Preserved)`}
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              required
              minLength={actionPrompt.mode === 'delete' ? 5 : 3}
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              placeholder="Enter mandatory audit reason..."
              className="flex-1 min-w-56 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <button
              type="button"
              onClick={() => {
                setActionPrompt(null);
                setActionReason('');
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyDocId === actionPrompt.doc.id}
              className={`px-3 py-1.5 rounded-lg text-white font-semibold cursor-pointer ${
                actionPrompt.mode === 'delete'
                  ? 'bg-rose-600 hover:bg-rose-500'
                  : 'bg-slate-900 dark:bg-teal-600 hover:opacity-90'
              }`}
            >
              Confirm
            </button>
          </div>
        </form>
      )}

      {/* Documents List */}
      <div className="space-y-2.5">
        {filteredDocs.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/30 text-xs text-slate-500">
            <FileText className="w-7 h-7 text-slate-400 mx-auto mb-2" />
            No patient documents match the current filters and role access scope.
          </div>
        ) : (
          filteredDocs.map((doc) => {
            const isBusy = busyDocId === doc.id;
            const isDeleted = doc.status === 'Deleted';
            return (
              <div
                key={doc.id}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col gap-2.5 text-xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <FileCheck2 className="w-4 h-4 text-teal-600 shrink-0" />
                      <span className="font-bold text-slate-900 dark:text-white truncate">
                        {doc.originalFilename}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                        {doc.category}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          doc.status === 'Active'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                            : doc.status === 'Archived'
                            ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                            : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                        }`}
                      >
                        {doc.status}
                      </span>
                      {doc.patientApproved && doc.status === 'Active' && (
                        <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300 text-[11px] font-semibold inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Portal Visible
                        </span>
                      )}
                    </div>

                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono tabular-nums">
                      {!patient && (
                        <span className="font-sans font-semibold text-slate-700 dark:text-slate-300">
                          {doc.patientName} ({doc.patientCode || doc.patientId})
                        </span>
                      )}
                      <span>{formatBytesCompact(doc.fileSizeBytes)}</span>
                      <span>{doc.mimeType}</span>
                      <span>Uploaded: {formatDateTime(doc.uploadedAt)}</span>
                      <span>By {doc.uploadedByName} ({doc.uploadedByRole})</span>
                    </div>

                    {!compact && doc.notes && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        {doc.notes}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setInspectedDoc((cur) => (cur?.id === doc.id ? null : doc));
                        recordDocumentViewEvent(doc.id);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Details</span>
                    </button>

                    {!isDeleted && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDownload(doc)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 hover:opacity-90 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>Download</span>
                      </button>
                    )}

                    {canApprovePortal && doc.status === 'Active' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleApproval(doc)}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                          doc.patientApproved
                            ? 'border-amber-300 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                            : 'border-teal-300 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30'
                        }`}
                      >
                        {doc.patientApproved ? 'Revoke Portal' : 'Approve Portal'}
                      </button>
                    )}

                    {canRoleArchiveOrRestoreDocument(role, doc) && doc.status === 'Active' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setActionReason('');
                          setActionPrompt({ mode: 'archive', doc });
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>Archive</span>
                      </button>
                    )}

                    {canRoleArchiveOrRestoreDocument(role, doc) && doc.status === 'Archived' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setActionReason('');
                          setActionPrompt({ mode: 'restore', doc });
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-emerald-300 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restore</span>
                      </button>
                    )}

                    {canSoftDelete && !isDeleted && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setActionReason('');
                          setActionPrompt({ mode: 'delete', doc });
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Soft Delete</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Expanded Metadata Details */}
                {inspectedDoc?.id === doc.id && (
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] space-y-1 font-mono break-all">
                    <div>
                      <span className="text-slate-400">Document ID:</span> {doc.id} ·{' '}
                      <span className="text-slate-400">Classification:</span>{' '}
                      {doc.accessClassification}
                    </div>
                    <div>
                      <span className="text-slate-400">Private Object Key:</span>{' '}
                      {doc.storageObjectKey}
                    </div>
                    <div>
                      <span className="text-slate-400">SHA-256 Checksum:</span> {doc.sha256Checksum}
                    </div>
                    {doc.archiveReason && (
                      <div className="text-amber-700 dark:text-amber-300">
                        Archive Reason ({doc.archivedByName}): {doc.archiveReason}
                      </div>
                    )}
                    {doc.deletionReason && (
                      <div className="text-rose-700 dark:text-rose-300">
                        Soft-Delete Reason ({doc.deletedByName}): {doc.deletionReason}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Document Access & Lifecycle Audit Log (Admin & Doctor Only) */}
      {showAuditLog && (role === 'Admin' || role === 'Doctor') && (
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-teal-600" />
              <span>Immutable Document Access &amp; Lifecycle Audit Log</span>
            </h4>
            <span className="text-[11px] text-slate-500">
              {filteredEvents.length} events
            </span>
          </div>

          <div className="max-h-60 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
            {filteredEvents.slice(0, 50).map((ev) => (
              <div key={ev.id} className="py-2 flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                    {ev.action} ·{' '}
                    <span
                      className={
                        ev.outcome === 'Success'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }
                    >
                      {ev.outcome}
                    </span>{' '}
                    · {ev.actorName} ({ev.actorRole})
                  </div>
                  <div className="text-[11px] text-slate-500">{ev.details}</div>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                  {formatDateTime(ev.timestamp)}
                </span>
              </div>
            ))}
            {filteredEvents.length === 0 && (
              <p className="py-4 text-center text-slate-500">
                No document audit events recorded yet.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
