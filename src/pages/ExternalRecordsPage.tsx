import React, { useState, useMemo } from 'react';
import {
  FolderInput,
  Search,
  Filter,
  Plus,
  FileText,
  CheckCircle,
  AlertCircle,
  Clock,
  XCircle,
  Download,
  Eye,
  ShieldCheck,
  Building,
  Calendar,
  User,
  Hash,
  Stethoscope,
  Pill,
  ArrowRight,
  ExternalLink,
  HelpCircle,
  Copy,
  Check,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  ExternalMedicalRecord,
  ExternalRecordCategory,
  ExternalRecordFacilityType,
  ExternalRecordConsentMethod,
  ExternalRecordImportStatus,
  ReconciledMedication,
  ReconciledFinding,
} from '../types/clinic';
import {
  PERMITTED_EXTERNAL_RECORD_MIME_TYPES,
  validateExternalRecordFile,
  detectDuplicateExternalRecord,
} from '../lib/externalRecords';
import { computeBinarySha256Hex } from '../lib/patientDocuments';
import { formatClinicDate, formatClinicDateTime } from '../lib/clinicFormatting';

export const ExternalRecordsPage: React.FC = () => {
  const {
    externalMedicalRecords,
    patients,
    branches,
    clinicSettings,
    intakeExternalRecord,
    claimExternalRecordReview,
    acceptExternalRecord,
    rejectExternalRecord,
    requestExternalRecordClarification,
    downloadExternalRecordDocument,
  } = useData();

  const { currentUser } = useAuth();
  const { t } = useLanguage();

  const isDoctor = currentUser?.role === 'Doctor';
  const isAdmin = currentUser?.role === 'Admin';
  const canIntake = isAdmin || isDoctor || currentUser?.role === 'Receptionist';

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedBranch, setSelectedBranch] = useState<string>('all');

  // Modals state
  const [isIntakeModalOpen, setIsIntakeModalOpen] = useState(false);
  const [selectedRecordForReview, setSelectedRecordForReview] = useState<ExternalMedicalRecord | null>(null);
  const [selectedRecordForDetails, setSelectedRecordForDetails] = useState<ExternalMedicalRecord | null>(null);

  // Status & Feedback messages
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDownloading, setIsDownloading] = useState<string | null>(null);
  const [copiedHash, setCopiedHash] = useState<string | null>(null);

  // Intake Form State
  const [intakePatientId, setIntakePatientId] = useState('');
  const [intakeCategory, setIntakeCategory] = useState<ExternalRecordCategory>('Discharge Summary');
  const [intakeSourceOrg, setIntakeSourceOrg] = useState('');
  const [intakeFacilityType, setIntakeFacilityType] = useState<ExternalRecordFacilityType>('Hospital');
  const [intakeDocDate, setIntakeDocDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [intakeConsentMethod, setIntakeConsentMethod] = useState<ExternalRecordConsentMethod>('In-Person Physical Form');
  const [intakeNotes, setIntakeNotes] = useState('');
  const [intakeFile, setIntakeFile] = useState<File | null>(null);
  const [intakeFileSha256, setIntakeFileSha256] = useState<string>('');
  const [intakeFileError, setIntakeFileError] = useState<string | null>(null);
  const [intakeDuplicateWarning, setIntakeDuplicateWarning] = useState<string | null>(null);

  // Doctor Review Form State
  const [reviewSummary, setReviewSummary] = useState('');
  const [reviewInterpretation, setReviewInterpretation] = useState('');
  const [reviewDiagnoses, setReviewDiagnoses] = useState<string[]>([]);
  const [newDiagnosisInput, setNewDiagnosisInput] = useState('');
  const [reconciledMeds, setReconciledMeds] = useState<ReconciledMedication[]>([]);
  const [reconciledFindings, setReconciledFindings] = useState<ReconciledFinding[]>([]);
  const [releaseToPortal, setReleaseToPortal] = useState(true);
  const [rejectionReasonInput, setRejectionReasonInput] = useState('');
  const [clarificationInput, setClarificationInput] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [showClarifyBox, setShowClarifyBox] = useState(false);

  // New med input
  const [newMedName, setNewMedName] = useState('');
  const [newMedDosage, setNewMedDosage] = useState('');
  const [newMedFrequency, setNewMedFrequency] = useState('');
  const [newMedAction, setNewMedAction] = useState<ReconciledMedication['status']>('Continue');
  const [newMedNotes, setNewMedNotes] = useState('');

  // New finding input
  const [newFindingCategory, setNewFindingCategory] = useState<ReconciledFinding['category']>('Diagnosis');
  const [newFindingDesc, setNewFindingDesc] = useState('');
  const [newFindingSignificance, setNewFindingSignificance] = useState<ReconciledFinding['significance']>('Relevant');

  // Filtered records
  const filteredRecords = useMemo(() => {
    return externalMedicalRecords.filter((rec) => {
      if (selectedStatus !== 'all' && rec.status !== selectedStatus) return false;
      if (selectedCategory !== 'all' && rec.category !== selectedCategory) return false;
      if (selectedBranch !== 'all' && rec.branchId !== selectedBranch) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = rec.patientName.toLowerCase().includes(q);
        const matchCode = rec.patientCode.toLowerCase().includes(q);
        const matchRef = rec.recordReference.toLowerCase().includes(q);
        const matchOrg = rec.sourceOrganization.toLowerCase().includes(q);
        if (!matchName && !matchCode && !matchRef && !matchOrg) return false;
      }
      return true;
    });
  }, [externalMedicalRecords, selectedStatus, selectedCategory, selectedBranch, searchQuery]);

  // Statistics
  const stats = useMemo(() => {
    return {
      total: externalMedicalRecords.length,
      received: externalMedicalRecords.filter((r) => r.status === 'Received' || r.status === 'Pending Review').length,
      underReview: externalMedicalRecords.filter((r) => r.status === 'Under Doctor Review').length,
      accepted: externalMedicalRecords.filter((r) => r.status === 'Accepted').length,
      rejected: externalMedicalRecords.filter((r) => r.status === 'Rejected').length,
    };
  }, [externalMedicalRecords]);

  // Handle file selection in intake form
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setIntakeFileError(null);
    setIntakeDuplicateWarning(null);
    setIntakeFileSha256('');

    const file = e.target.files?.[0];
    if (!file) {
      setIntakeFile(null);
      return;
    }

    const validation = validateExternalRecordFile(file);
    if (!validation.valid) {
      setIntakeFileError(validation.error || 'Invalid file format.');
      setIntakeFile(null);
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const hash = await computeBinarySha256Hex(new Uint8Array(buffer));
      setIntakeFile(file);
      setIntakeFileSha256(hash);

      // Check duplicates
      if (intakePatientId) {
        const dupCheck = detectDuplicateExternalRecord(externalMedicalRecords, {
          patientId: intakePatientId,
          fileSha256: hash,
          documentDate: intakeDocDate,
          sourceOrganization: intakeSourceOrg,
          category: intakeCategory,
        });
        if (dupCheck.isDuplicate) {
          setIntakeDuplicateWarning(dupCheck.message || 'Duplicate document detected.');
        }
      }
    } catch (err: any) {
      setIntakeFileError(`Failed to process document: ${err?.message || 'Unknown error'}`);
      setIntakeFile(null);
    }
  };

  // Submit Intake Form
  const handleSubmitIntake = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!intakePatientId) {
      setFeedbackMsg({ type: 'error', text: 'Please select a patient.' });
      return;
    }
    if (!intakeSourceOrg.trim()) {
      setFeedbackMsg({ type: 'error', text: 'Please enter the source organization.' });
      return;
    }
    if (!intakeFile || !intakeFileSha256) {
      setFeedbackMsg({ type: 'error', text: 'Please attach a valid document file.' });
      return;
    }

    setIsSubmitting(true);
    setFeedbackMsg(null);
    try {
      const buffer = await intakeFile.arrayBuffer();
      const record = await intakeExternalRecord({
        patientId: intakePatientId,
        category: intakeCategory,
        sourceOrganization: intakeSourceOrg.trim(),
        facilityType: intakeFacilityType,
        documentDate: intakeDocDate,
        consentMethod: intakeConsentMethod,
        intakeNotes: intakeNotes.trim() || undefined,
        file: {
          name: intakeFile.name,
          type: intakeFile.type,
          size: intakeFile.size,
          data: new Uint8Array(buffer),
        },
      });

      setFeedbackMsg({
        type: 'success',
        text: `External record registered successfully under reference ${record.recordReference}.`,
      });
      setIsIntakeModalOpen(false);
      resetIntakeForm();
    } catch (err: any) {
      setFeedbackMsg({
        type: 'error',
        text: err?.message || 'Failed to register external record.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetIntakeForm = () => {
    setIntakePatientId('');
    setIntakeCategory('Discharge Summary');
    setIntakeSourceOrg('');
    setIntakeFacilityType('Hospital');
    setIntakeDocDate(new Date().toISOString().split('T')[0]);
    setIntakeConsentMethod('In-Person Physical Form');
    setIntakeNotes('');
    setIntakeFile(null);
    setIntakeFileSha256('');
    setIntakeFileError(null);
    setIntakeDuplicateWarning(null);
  };

  // Open Doctor Review Modal
  const handleOpenReview = (record: ExternalMedicalRecord) => {
    setSelectedRecordForReview(record);
    setShowRejectBox(false);
    setShowClarifyBox(false);
    setRejectionReasonInput('');
    setClarificationInput('');

    if (record.reconciliation) {
      setReviewSummary(record.reconciliation.summary);
      setReviewInterpretation(record.reconciliation.clinicalInterpretation);
      setReviewDiagnoses(record.reconciliation.reconciledDiagnoses || []);
      setReconciledMeds(record.reconciliation.reconciledMedications || []);
      setReconciledFindings(record.reconciliation.findings || []);
      setReleaseToPortal(record.reconciliation.releaseToPatientPortal);
    } else {
      setReviewSummary(`Clinical review of external ${record.category.toLowerCase()} from ${record.sourceOrganization}.`);
      setReviewInterpretation('');
      setReviewDiagnoses([]);
      setReconciledMeds([]);
      setReconciledFindings([]);
      setReleaseToPortal(true);
    }
  };

  // Doctor: Claim for review
  const handleClaimReview = async (recordId: string) => {
    setIsSubmitting(true);
    try {
      const updated = await claimExternalRecordReview(recordId);
      setSelectedRecordForReview(updated);
      setFeedbackMsg({
        type: 'success',
        text: `Record ${updated.recordReference} claimed for clinical review.`,
      });
    } catch (err: any) {
      setFeedbackMsg({ type: 'error', text: err?.message || 'Failed to claim record.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Doctor: Accept & Reconcile
  const handleAcceptReview = async () => {
    if (!selectedRecordForReview) return;
    if (!reviewSummary.trim()) {
      setFeedbackMsg({ type: 'error', text: 'Reconciliation summary is required.' });
      return;
    }
    if (!reviewInterpretation.trim() || reviewInterpretation.trim().length < 10) {
      setFeedbackMsg({
        type: 'error',
        text: 'Clinical interpretation must be at least 10 characters long.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const updated = await acceptExternalRecord({
        recordId: selectedRecordForReview.id,
        summary: reviewSummary.trim(),
        clinicalInterpretation: reviewInterpretation.trim(),
        reconciledDiagnoses: reviewDiagnoses,
        reconciledMedications: reconciledMeds,
        findings: reconciledFindings,
        releaseToPatientPortal: releaseToPortal,
      });

      setFeedbackMsg({
        type: 'success',
        text: `External record ${updated.recordReference} reconciled and integrated into patient medical timeline.`,
      });
      setSelectedRecordForReview(null);
    } catch (err: any) {
      setFeedbackMsg({ type: 'error', text: err?.message || 'Failed to accept record.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Doctor: Reject
  const handleRejectRecord = async () => {
    if (!selectedRecordForReview) return;
    if (!rejectionReasonInput.trim() || rejectionReasonInput.trim().length < 5) {
      setFeedbackMsg({
        type: 'error',
        text: 'Rejection reason must be at least 5 characters.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const updated = await rejectExternalRecord({
        recordId: selectedRecordForReview.id,
        rejectionReason: rejectionReasonInput.trim(),
      });
      setFeedbackMsg({
        type: 'success',
        text: `External record ${updated.recordReference} marked as rejected.`,
      });
      setSelectedRecordForReview(null);
    } catch (err: any) {
      setFeedbackMsg({ type: 'error', text: err?.message || 'Failed to reject record.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Doctor: Request Clarification
  const handleRequestClarification = async () => {
    if (!selectedRecordForReview) return;
    if (!clarificationInput.trim() || clarificationInput.trim().length < 5) {
      setFeedbackMsg({
        type: 'error',
        text: 'Clarification question must be at least 5 characters.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const updated = await requestExternalRecordClarification({
        recordId: selectedRecordForReview.id,
        clarificationMessage: clarificationInput.trim(),
      });
      setFeedbackMsg({
        type: 'success',
        text: `Clarification request sent for record ${updated.recordReference}.`,
      });
      setSelectedRecordForReview(null);
    } catch (err: any) {
      setFeedbackMsg({ type: 'error', text: err?.message || 'Failed to request clarification.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Download document
  const handleDownload = async (record: ExternalMedicalRecord) => {
    setIsDownloading(record.id);
    try {
      const result = await downloadExternalRecordDocument(record.id);
      const blob = new Blob([new Uint8Array(result.bytes)], { type: result.mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = result.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setFeedbackMsg({
        type: 'success',
        text: `Downloaded ${result.filename} with verified SHA-256 integrity (${result.sha256.substring(0, 10)}...).`,
      });
    } catch (err: any) {
      setFeedbackMsg({
        type: 'error',
        text: err?.message || 'Failed to download external document.',
      });
    } finally {
      setIsDownloading(null);
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedHash(id);
    setTimeout(() => setCopiedHash(null), 2500);
  };

  const getStatusBadge = (status: ExternalRecordImportStatus) => {
    switch (status) {
      case 'Accepted':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
            <CheckCircle className="w-3.5 h-3.5" /> Reconciled & Accepted
          </span>
        );
      case 'Under Doctor Review':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800 animate-pulse">
            <Stethoscope className="w-3.5 h-3.5" /> Under Doctor Review
          </span>
        );
      case 'Received':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800">
            <Clock className="w-3.5 h-3.5" /> Received
          </span>
        );
      case 'Pending Review':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800">
            <HelpCircle className="w-3.5 h-3.5" /> Clarification Pending
          </span>
        );
      case 'Rejected':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800">
            <XCircle className="w-3.5 h-3.5" /> Rejected
          </span>
        );
      case 'Superseded':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
            <RefreshCw className="w-3.5 h-3.5" /> Superseded
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 rounded-lg">
              <FolderInput className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                External Records & Medical History Import
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Intake external medical records, verify cryptographic integrity, and clinically reconcile diagnoses & medications into the patient timeline.
              </p>
            </div>
          </div>
        </div>
        {canIntake && (
          <button
            onClick={() => setIsIntakeModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium shadow-sm transition-colors text-sm"
          >
            <Plus className="w-4 h-4" /> Intake External Record
          </button>
        )}
      </div>

      {/* Feedback Alert */}
      {feedbackMsg && (
        <div
          className={`p-4 rounded-lg flex items-center justify-between text-sm ${
            feedbackMsg.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackMsg.type === 'success' ? (
              <CheckCircle className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
            )}
            <span>{feedbackMsg.text}</span>
          </div>
          <button
            onClick={() => setFeedbackMsg(null)}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Records</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{stats.total}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider">Pending / Received</div>
          <div className="mt-1 text-2xl font-bold text-amber-700 dark:text-amber-300">{stats.received}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider">Under Doctor Review</div>
          <div className="mt-1 text-2xl font-bold text-blue-700 dark:text-blue-300">{stats.underReview}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">Reconciled & Accepted</div>
          <div className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-300">{stats.accepted}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider">Rejected</div>
          <div className="mt-1 text-2xl font-bold text-rose-700 dark:text-rose-300">{stats.rejected}</div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              placeholder="Search by patient name, code, reference, or hospital..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="flex gap-2 flex-wrap">
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">All Statuses</option>
              <option value="Received">Received</option>
              <option value="Under Doctor Review">Under Doctor Review</option>
              <option value="Accepted">Accepted / Reconciled</option>
              <option value="Pending Review">Clarification Pending</option>
              <option value="Rejected">Rejected</option>
              <option value="Superseded">Superseded</option>
            </select>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">All Categories</option>
              <option value="Discharge Summary">Discharge Summary</option>
              <option value="Hospital IPD/OPD Record">Hospital IPD/OPD Record</option>
              <option value="External Lab Report">External Lab Report</option>
              <option value="External Radiology/Imaging">External Radiology/Imaging</option>
              <option value="Prescription / Medication History">Prescription / Medication History</option>
              <option value="Immunization Record">Immunization Record</option>
              <option value="Surgical / Operative Note">Surgical / Operative Note</option>
              <option value="Other">Other</option>
            </select>
            {branches && branches.length > 1 && (
              <select
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                className="px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="all">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      </div>

      {/* Records Table */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Reference / Category</th>
                <th className="px-4 py-3">Patient</th>
                <th className="px-4 py-3">Source Facility</th>
                <th className="px-4 py-3">Doc Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">File & Integrity</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-500 dark:text-slate-400">
                    <FolderInput className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                    <p className="font-medium text-slate-700 dark:text-slate-300">No external records found</p>
                    <p className="text-xs text-slate-400 dark:text-slate-500">
                      {searchQuery || selectedStatus !== 'all'
                        ? 'Try adjusting your search or filters.'
                        : 'Register an external record to get started.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredRecords.map((record) => (
                  <tr key={record.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-indigo-700 dark:text-indigo-400">{record.recordReference}</div>
                      <div className="text-xs font-medium text-slate-600 dark:text-slate-400">{record.category}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900 dark:text-white">{record.patientName}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">{record.patientCode}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800 dark:text-slate-200">{record.sourceOrganization}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{record.facilityType}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                      {formatClinicDate(record.documentDate, { timezone: clinicSettings.timezone })}
                    </td>
                    <td className="px-4 py-3">{getStatusBadge(record.status)}</td>
                    <td className="px-4 py-3">
                      <div className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate max-w-[180px]">
                        {record.fileName}
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500 font-mono">
                        <ShieldCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>{record.fileSha256.substring(0, 10)}...</span>
                        <button
                          onClick={() => copyToClipboard(record.fileSha256, record.id)}
                          className="hover:text-slate-600 dark:hover:text-slate-300"
                          title="Copy full SHA-256 hash"
                        >
                          {copiedHash === record.id ? (
                            <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => handleDownload(record)}
                          disabled={isDownloading === record.id}
                          className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded disabled:opacity-50"
                          title="Download & verify SHA-256 integrity"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setSelectedRecordForDetails(record)}
                          className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded"
                          title="View audit trail & record details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {isDoctor && (
                          <button
                            onClick={() => handleOpenReview(record)}
                            className="px-2.5 py-1 text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-md transition-colors"
                          >
                            {record.status === 'Accepted' ? 'View Reconciliation' : 'Doctor Review'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Intake Modal */}
      {isIntakeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full p-6 shadow-xl border border-slate-200 dark:border-slate-700 my-8 space-y-4">
            <div className="flex items-center justify-between border-b pb-3 border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-2">
                <FolderInput className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Intake External Medical Record</h2>
              </div>
              <button
                onClick={() => setIsIntakeModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitIntake} className="space-y-4 text-sm">
              {/* Patient Selector */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Select Patient <span className="text-rose-500">*</span>
                </label>
                <select
                  value={intakePatientId}
                  onChange={(e) => {
                    setIntakePatientId(e.target.value);
                    if (intakeFileSha256) {
                      const dupCheck = detectDuplicateExternalRecord(externalMedicalRecords, {
                        patientId: e.target.value,
                        fileSha256: intakeFileSha256,
                        documentDate: intakeDocDate,
                        sourceOrganization: intakeSourceOrg,
                        category: intakeCategory,
                      });
                      setIntakeDuplicateWarning(dupCheck.isDuplicate ? dupCheck.message || 'Duplicate detected.' : null);
                    }
                  }}
                  required
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value="">-- Choose patient --</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.patientId}) — Phone: {p.phone}
                    </option>
                  ))}
                </select>
              </div>

              {/* Category & Facility Type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Document Category <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={intakeCategory}
                    onChange={(e) => setIntakeCategory(e.target.value as ExternalRecordCategory)}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="Discharge Summary">Discharge Summary</option>
                    <option value="Hospital IPD/OPD Record">Hospital IPD/OPD Record</option>
                    <option value="External Lab Report">External Lab Report</option>
                    <option value="External Radiology/Imaging">External Radiology/Imaging</option>
                    <option value="Prescription / Medication History">Prescription / Medication History</option>
                    <option value="Immunization Record">Immunization Record</option>
                    <option value="Surgical / Operative Note">Surgical / Operative Note</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Facility Type <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={intakeFacilityType}
                    onChange={(e) => setIntakeFacilityType(e.target.value as ExternalRecordFacilityType)}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="Hospital">Hospital</option>
                    <option value="Diagnostic Centre / Lab">Diagnostic Centre / Lab</option>
                    <option value="Specialty Clinic">Specialty Clinic</option>
                    <option value="Primary Care Centre">Primary Care Centre</option>
                    <option value="Patient Provided">Patient Provided</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              {/* Source Org & Document Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Source Organization <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Ruby Hall Clinic, Pune"
                    value={intakeSourceOrg}
                    onChange={(e) => setIntakeSourceOrg(e.target.value)}
                    required
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Document Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={intakeDocDate}
                    onChange={(e) => setIntakeDocDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Consent Method */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Documented Consent / Authorization Method <span className="text-rose-500">*</span>
                </label>
                <select
                  value={intakeConsentMethod}
                  onChange={(e) => setIntakeConsentMethod(e.target.value as ExternalRecordConsentMethod)}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value="In-Person Physical Form">In-Person Physical Form</option>
                  <option value="Verbal Consent at Reception">Verbal Consent at Reception</option>
                  <option value="Patient Portal Direct Upload">Patient Portal Direct Upload</option>
                  <option value="Legal Representative Authorization">Legal Representative Authorization</option>
                  <option value="Institutional Transfer Referral">Institutional Transfer Referral</option>
                </select>
              </div>

              {/* Intake Notes */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Intake Notes / Clinical Context (Optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Patient brought printed copy from previous hospitalization..."
                  value={intakeNotes}
                  onChange={(e) => setIntakeNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* File Attachment */}
              <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-4 text-center hover:border-indigo-400 transition-colors">
                <input
                  type="file"
                  id="external-doc-file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <label htmlFor="external-doc-file" className="cursor-pointer block">
                  <FileText className="w-8 h-8 text-indigo-500 dark:text-indigo-400 mx-auto mb-2" />
                  <span className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline">
                    {intakeFile ? intakeFile.name : 'Click to select document file'}
                  </span>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Allowed formats: PDF, PNG, JPG, WEBP (Max 15MB). Scripts/executables are strictly blocked.
                  </p>
                </label>

                {intakeFile && (
                  <div className="mt-3 p-2 bg-slate-50 dark:bg-slate-800 rounded-lg text-xs text-left font-mono text-slate-600 dark:text-slate-300">
                    <div>Size: {(intakeFile.size / 1024).toFixed(1)} KB</div>
                    <div>MIME: {intakeFile.type || 'application/octet-stream'}</div>
                    {intakeFileSha256 && (
                      <div className="text-emerald-700 dark:text-emerald-400 truncate">
                        SHA-256: {intakeFileSha256}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {intakeFileError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 rounded-lg text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  <span>{intakeFileError}</span>
                </div>
              )}

              {intakeDuplicateWarning && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 rounded-lg text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>{intakeDuplicateWarning}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setIsIntakeModalOpen(false)}
                  className="px-4 py-2 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !!intakeFileError || !intakeFile}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50"
                >
                  {isSubmitting ? 'Registering...' : 'Complete Intake'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Doctor Review & Reconciliation Modal */}
      {selectedRecordForReview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-3xl w-full p-6 shadow-xl border border-slate-200 dark:border-slate-700 my-8 space-y-5">
            <div className="flex items-center justify-between border-b pb-3 border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-2">
                <Stethoscope className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Doctor Clinical Reconciliation & Timeline Integration
                </h2>
              </div>
              <button
                onClick={() => setSelectedRecordForReview(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            {/* Document Header Summary */}
            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-900 dark:text-white text-sm">{selectedRecordForReview.recordReference}</span>
                  <span className="text-slate-500 dark:text-slate-400 ml-2">({selectedRecordForReview.category})</span>
                </div>
                <div>{getStatusBadge(selectedRecordForReview.status)}</div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-slate-600 dark:text-slate-300">
                <div>
                  <span className="text-slate-400 dark:text-slate-500">Patient:</span> {selectedRecordForReview.patientName} ({selectedRecordForReview.patientCode})
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500">Source:</span> {selectedRecordForReview.sourceOrganization}
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500">Doc Date:</span> {selectedRecordForReview.documentDate}
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500">Uploaded:</span> {formatClinicDate(selectedRecordForReview.uploadDate, { timezone: clinicSettings.timezone })}
                </div>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-slate-200/80 dark:border-slate-700 flex-wrap gap-2">
                <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 break-all">
                  SHA-256: {selectedRecordForReview.fileSha256}
                </div>
                <button
                  type="button"
                  onClick={() => handleDownload(selectedRecordForReview)}
                  className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline font-semibold"
                >
                  <Download className="w-3.5 h-3.5" /> Download File
                </button>
              </div>
            </div>

            {/* Doctor Review Actions if not yet claimed */}
            {selectedRecordForReview.status === 'Received' && (
              <div className="p-3 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-xl flex items-center justify-between gap-2 text-xs text-blue-900 dark:text-blue-200">
                <span>This external record is currently in intake status. Claim it to begin clinical reconciliation.</span>
                <button
                  onClick={() => handleClaimReview(selectedRecordForReview.id)}
                  disabled={isSubmitting}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold disabled:opacity-50"
                >
                  Claim for Review
                </button>
              </div>
            )}

            {/* Main Reconciliation Form */}
            <div className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Reconciliation Summary (Patient Timeline Heading) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Hospital discharge summary reviewed. Acute gastroenteritis resolved without organ involvement."
                  value={reviewSummary}
                  onChange={(e) => setReviewSummary(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Clinical Interpretation & Physician Findings <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  placeholder="Detailed clinical evaluation, comparisons with prior encounters, and reconciliation reasoning (min 10 characters)..."
                  value={reviewInterpretation}
                  onChange={(e) => setReviewInterpretation(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Reconciled Diagnoses Tagging */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Reconciled Diagnoses (Tags)
                </label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    placeholder="e.g. Acute Gastroenteritis, Essential Hypertension..."
                    value={newDiagnosisInput}
                    onChange={(e) => setNewDiagnosisInput(e.target.value)}
                    className="flex-1 px-3 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg text-xs"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (newDiagnosisInput.trim()) {
                          setReviewDiagnoses([...reviewDiagnoses, newDiagnosisInput.trim()]);
                          setNewDiagnosisInput('');
                        }
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (newDiagnosisInput.trim()) {
                        setReviewDiagnoses([...reviewDiagnoses, newDiagnosisInput.trim()]);
                        setNewDiagnosisInput('');
                      }
                    }}
                    className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold rounded-lg"
                  >
                    Add Tag
                  </button>
                </div>
                {reviewDiagnoses.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {reviewDiagnoses.map((diag, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-medium"
                      >
                        {diag}
                        <button
                          type="button"
                          onClick={() => setReviewDiagnoses(reviewDiagnoses.filter((_, i) => i !== idx))}
                          className="hover:text-rose-600 dark:hover:text-rose-400 text-xs ml-0.5"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Medication Reconciliation Table */}
              <div className="border border-slate-200 dark:border-slate-700 rounded-xl p-3 bg-slate-50 dark:bg-slate-800/70 space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                    <Pill className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" /> Reconciled Medications
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Track external medications and clinical decisions
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                  <input
                    type="text"
                    placeholder="Medicine Name"
                    value={newMedName}
                    onChange={(e) => setNewMedName(e.target.value)}
                    className="px-2 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    placeholder="Dosage (e.g. 500mg)"
                    value={newMedDosage}
                    onChange={(e) => setNewMedDosage(e.target.value)}
                    className="px-2 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                  <select
                    value={newMedAction}
                    onChange={(e) => setNewMedAction(e.target.value as ReconciledMedication['status'])}
                    className="px-2 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    <option value="Continue">Continue</option>
                    <option value="Discontinue">Discontinue</option>
                    <option value="Modify">Modify</option>
                    <option value="Noted Only">Noted Only</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Clinical Note"
                    value={newMedNotes}
                    onChange={(e) => setNewMedNotes(e.target.value)}
                    className="px-2 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (newMedName.trim()) {
                        setReconciledMeds([
                          ...reconciledMeds,
                          {
                            medicineName: newMedName.trim(),
                            dosage: newMedDosage.trim() || undefined,
                            status: newMedAction,
                            clinicalNotes: newMedNotes.trim() || undefined,
                          },
                        ]);
                        setNewMedName('');
                        setNewMedDosage('');
                        setNewMedNotes('');
                      }
                    }}
                    className="px-2 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded font-medium"
                  >
                    Add Med
                  </button>
                </div>

                {reconciledMeds.length > 0 && (
                  <div className="space-y-1 mt-2">
                    {reconciledMeds.map((med, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between bg-white dark:bg-slate-900 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 text-xs"
                      >
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">{med.medicineName}</span>
                          {med.dosage && <span className="text-slate-500 dark:text-slate-400">({med.dosage})</span>}
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              med.status === 'Continue'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : med.status === 'Discontinue'
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                : med.status === 'Modify'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {med.status}
                          </span>
                          {med.clinicalNotes && (
                            <span className="text-slate-500 dark:text-slate-400 italic">— {med.clinicalNotes}</span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setReconciledMeds(reconciledMeds.filter((_, i) => i !== idx))}
                          className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Release Toggle */}
              <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/70 rounded-xl border border-slate-200 dark:border-slate-700">
                <div>
                  <div className="font-semibold text-slate-800 dark:text-slate-200 text-xs">Release Reconciliation to Patient Portal</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Allows patient to view doctor's verification summary and verified external document.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={releaseToPortal}
                  onChange={(e) => setReleaseToPortal(e.target.checked)}
                  className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500"
                />
              </div>

              {/* Rejection Drawer */}
              {showRejectBox && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-xl space-y-2">
                  <label className="block text-xs font-bold text-rose-900 dark:text-rose-200">
                    Rejection Reason & Clinical Justification (min 5 chars) <span className="text-rose-600 dark:text-rose-400">*</span>
                  </label>
                  <textarea
                    rows={2}
                    placeholder="e.g. Illegible document scan; diagnostic report was cropped or missing clinician signature."
                    value={rejectionReasonInput}
                    onChange={(e) => setRejectionReasonInput(e.target.value)}
                    className="w-full px-3 py-1.5 border border-rose-300 dark:border-rose-700 rounded-lg text-xs focus:ring-2 focus:ring-rose-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowRejectBox(false)}
                      className="px-3 py-1 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleRejectRecord}
                      disabled={isSubmitting || rejectionReasonInput.trim().length < 5}
                      className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded text-xs font-semibold disabled:opacity-50"
                    >
                      Confirm Rejection
                    </button>
                  </div>
                </div>
              )}

              {/* Clarification Drawer */}
              {showClarifyBox && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl space-y-2">
                  <label className="block text-xs font-bold text-amber-900 dark:text-amber-200">
                    Clarification Request to Patient (min 5 chars) <span className="text-amber-600 dark:text-amber-400">*</span>
                  </label>
                  <textarea
                    rows={2}
                    placeholder="e.g. Please provide page 2 of the discharge summary containing medication advice."
                    value={clarificationInput}
                    onChange={(e) => setClarificationInput(e.target.value)}
                    className="w-full px-3 py-1.5 border border-amber-300 dark:border-amber-700 rounded-lg text-xs focus:ring-2 focus:ring-amber-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowClarifyBox(false)}
                      className="px-3 py-1 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleRequestClarification}
                      disabled={isSubmitting || clarificationInput.trim().length < 5}
                      className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded text-xs font-semibold disabled:opacity-50"
                    >
                      Send Clarification Request
                    </button>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-700 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  {!showRejectBox && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowRejectBox(true);
                        setShowClarifyBox(false);
                      }}
                      className="px-3 py-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg font-medium text-xs transition-colors"
                    >
                      Reject Record
                    </button>
                  )}
                  {!showClarifyBox && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowClarifyBox(true);
                        setShowRejectBox(false);
                      }}
                      className="px-3 py-1.5 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg font-medium text-xs transition-colors"
                    >
                      Request Clarification
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedRecordForReview(null)}
                    className="px-4 py-2 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg font-medium text-xs transition-colors"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={handleAcceptReview}
                    disabled={isSubmitting || !reviewSummary.trim() || reviewInterpretation.trim().length < 10}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold text-xs transition-colors disabled:opacity-50 shadow-sm"
                  >
                    {isSubmitting ? 'Accepting...' : 'Accept & Reconcile into Timeline'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Details & Audit Trail Modal */}
      {selectedRecordForDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full p-6 shadow-xl border border-slate-200 dark:border-slate-700 my-8 space-y-4">
            <div className="flex items-center justify-between border-b pb-3 border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  External Record Details & Integrity Trail
                </h2>
              </div>
              <button
                onClick={() => setSelectedRecordForDetails(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-slate-800/70 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300">
                <div>
                  <span className="text-slate-400 dark:text-slate-500">Reference:</span>{' '}
                  <span className="font-bold text-slate-800 dark:text-white">{selectedRecordForDetails.recordReference}</span>
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500">Status:</span> {getStatusBadge(selectedRecordForDetails.status)}
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500">Patient:</span> {selectedRecordForDetails.patientName} ({selectedRecordForDetails.patientCode})
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500">Category:</span> {selectedRecordForDetails.category}
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500">Source:</span> {selectedRecordForDetails.sourceOrganization} ({selectedRecordForDetails.facilityType})
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500">Document Date:</span> {selectedRecordForDetails.documentDate}
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500">Consent Method:</span> {selectedRecordForDetails.consentMethod}
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500">Storage Object:</span>{' '}
                  <span className="font-mono text-[10px] text-slate-600 dark:text-slate-400 truncate block">
                    {selectedRecordForDetails.storageObjectKey}
                  </span>
                </div>
              </div>

              {/* SHA-256 Checksum */}
              <div className="p-3 bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 rounded-xl space-y-1">
                <div className="text-xs font-semibold text-indigo-900 dark:text-indigo-200 flex items-center justify-between">
                  <span>Cryptographic SHA-256 Checksum</span>
                  <button
                    onClick={() => copyToClipboard(selectedRecordForDetails.fileSha256, 'detail-hash')}
                    className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 font-mono"
                  >
                    {copiedHash === 'detail-hash' ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    Copy Hash
                  </button>
                </div>
                <div className="font-mono text-xs text-indigo-950 dark:text-indigo-300 break-all select-all">
                  {selectedRecordForDetails.fileSha256}
                </div>
              </div>

              {/* Rejection / Clarification notes if present */}
              {selectedRecordForDetails.rejectionReason && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl text-xs text-rose-900 dark:text-rose-200">
                  <div className="font-bold mb-1">Rejection Reason:</div>
                  <div>{selectedRecordForDetails.rejectionReason}</div>
                </div>
              )}

              {selectedRecordForDetails.clarificationRequest && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl text-xs text-amber-900 dark:text-amber-200">
                  <div className="font-bold mb-1">Clarification Requested:</div>
                  <div>{selectedRecordForDetails.clarificationRequest}</div>
                </div>
              )}

              {/* Reconciliation Details if Accepted */}
              {selectedRecordForDetails.reconciliation && (
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs text-emerald-950 dark:text-emerald-200 space-y-2">
                  <div className="font-bold text-emerald-900 dark:text-emerald-300">
                    Clinical Reconciliation (Dr. {selectedRecordForDetails.reconciliation.reviewedByDoctorName})
                  </div>
                  <div>
                    <span className="font-semibold">Summary:</span> {selectedRecordForDetails.reconciliation.summary}
                  </div>
                  <div>
                    <span className="font-semibold">Interpretation:</span> {selectedRecordForDetails.reconciliation.clinicalInterpretation}
                  </div>
                  {selectedRecordForDetails.reconciliation.reconciledDiagnoses?.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      <span className="font-semibold mr-1">Diagnoses:</span>
                      {selectedRecordForDetails.reconciliation.reconciledDiagnoses.map((d, i) => (
                        <span key={i} className="px-1.5 py-0.5 bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 rounded text-[10px] font-bold">
                          {d}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Immutable Audit History */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                  Lifecycle Audit History
                </div>
                <div className="border border-slate-200 dark:border-slate-700 rounded-xl p-3 bg-slate-50 dark:bg-slate-800/70 space-y-2 max-h-48 overflow-y-auto">
                  {selectedRecordForDetails.history.map((entry) => (
                    <div key={entry.id} className="text-xs border-b border-slate-200/60 dark:border-slate-700 pb-2 last:border-0 last:pb-0">
                      <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                        <span className="font-semibold text-slate-800 dark:text-white">{entry.action}</span>
                        <span className="text-[11px] text-slate-400 dark:text-slate-500 font-mono">
                          {formatClinicDateTime(entry.performedAt, { timezone: clinicSettings.timezone })}
                        </span>
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 text-[11px]">
                        By: {entry.performedByName} ({entry.performedByRole})
                      </div>
                      {entry.notes && <div className="text-slate-700 dark:text-slate-300 mt-0.5">{entry.notes}</div>}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => handleDownload(selectedRecordForDetails)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-lg text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" /> Download Original Document
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedRecordForDetails(null)}
                  className="px-4 py-2 bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 dark:hover:bg-slate-600 text-white rounded-lg font-medium text-xs"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
