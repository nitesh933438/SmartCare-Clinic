import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import {
  LegalDocumentRecord,
  LegalDocumentStatus,
  LegalDocumentVisibilityScope,
  LegalRenewalStatus,
  LegalRenewalTaskRecord,
  LegalRequirementReviewFrequency,
  LegalRequirementTrackingStatus,
  LegalVerificationOutcome,
} from '../types/clinic';
import {
  DEFAULT_LEGAL_REMINDER_INTERVALS_DAYS,
  LEGAL_DOCUMENT_STATUSES,
  LEGAL_DOCUMENT_VISIBILITY_SCOPES,
  LEGAL_NO_AUTO_GOV_SUBMISSION_NOTICE,
  LEGAL_NON_COMPLIANCE_DISCLAIMER,
  LEGAL_RENEWAL_STATUSES,
  LEGAL_REQUIREMENT_FREQUENCIES,
  LEGAL_REQUIREMENT_STATUSES,
  LEGAL_STATE_DISTINCTION_NOTE,
  calculateDaysUntilDate,
  canRoleConfigureLegalCategories,
  canRoleCreateOrUploadLegalDocuments,
  canRoleManageRenewalTasks,
  canRoleManageRequirements,
  canRoleVerifyLegalDocuments,
  canRoleViewLegalAuditHistory,
  canRoleViewLegalExpenses,
  canStaffUpdateRenewalTask,
  computeEffectiveLegalDocumentStatus,
  getLegalStorageSecurityStatement,
  scanLegalDocumentAlertCandidates,
} from '../lib/legalDocuments';
import {
  AlertTriangle,
  BellRing,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileCheck2,
  FilePlus2,
  FolderCog,
  History,
  IndianRupee,
  Info,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';

type LegalTab = 'overview' | 'register' | 'renewals' | 'requirements' | 'categories';

function formatRupeesFromPaise(paise?: number): string {
  if (!Number.isFinite(paise) || paise === undefined) return '₹0.00';
  return `₹${(paise / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function getStatusBadgeClass(status: LegalDocumentStatus | LegalRenewalStatus | LegalRequirementTrackingStatus): string {
  switch (status) {
    case 'Active':
    case 'Completed':
    case 'Linked Document Active':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
    case 'Expiring Soon':
    case 'Pending Verification':
    case 'Submitted Externally':
    case 'Needs Review':
    case 'In Progress':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
    case 'Expired':
    case 'Overdue':
    case 'Revoked':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800';
    case 'Suspended':
    case 'Cancelled':
    case 'Not Applicable':
      return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
    default:
      return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800';
  }
}

export const LegalDocumentsPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { language } = useLanguage();
  const isHi = language === 'hi';

  const {
    branches,
    activeBranchId,
    staff,
    clinicAssets,
    serviceVendors,
    expenses,
    isSyncing,
    canPerform,
    legalDocumentCategories,
    legalDocuments,
    legalRenewalTasks,
    regulatoryRequirements,
    saveLegalDocumentCategory,
    createLegalDocumentWithUpload,
    uploadOrReplaceLegalDocumentFile,
    downloadLegalDocumentFile,
    verifyOrRejectLegalDocument,
    transitionLegalDocumentStatus,
    createLegalRenewalTask,
    updateLegalRenewalProgress,
    issueRenewedLegalDocumentVersion,
    saveRegulatoryRequirement,
    runLegalDocumentAlertScan,
    getLegalDocumentDashboardMetrics,
  } = useData();

  const role = currentUser?.role;
  const uid = currentUser?.uid || currentUser?.id || '';
  const storageStatement = useMemo(() => getLegalStorageSecurityStatement(), []);

  const [activeTab, setActiveTab] = useState<LegalTab>('overview');
  const [branchFilter, setBranchFilter] = useState<string>(activeBranchId || 'all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [verifiedFilter, setVerifiedFilter] = useState<'all' | 'verified' | 'unverified'>('all');

  const [busyAction, setBusyAction] = useState<boolean>(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    kind: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Selected document detail/history modal
  const [inspectingDoc, setInspectingDoc] = useState<LegalDocumentRecord | null>(null);

  // Create / Register Document Modal
  const [isCreateDocOpen, setIsCreateDocOpen] = useState(false);
  const [docFormBranchId, setDocFormBranchId] = useState<string>(
    activeBranchId && activeBranchId !== 'all' ? activeBranchId : branches[0]?.id || 'branch-main'
  );
  const [docFormCategoryId, setDocFormCategoryId] = useState<string>(
    legalDocumentCategories[0]?.id || 'lgcat_0001'
  );
  const [docFormDept, setDocFormDept] = useState<string>('Administration');
  const [docFormTitle, setDocFormTitle] = useState<string>('');
  const [docFormAuthority, setDocFormAuthority] = useState<string>('');
  const [docFormRefNum, setDocFormRefNum] = useState<string>('');
  const [docFormIssueDate, setDocFormIssueDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [docFormHasExpiry, setDocFormHasExpiry] = useState<boolean>(true);
  const [docFormExpiryDate, setDocFormExpiryDate] = useState<string>('');
  const [docFormRemindersCsv, setDocFormRemindersCsv] = useState<string>('90, 60, 30, 7');
  const [docFormRespStaffId, setDocFormRespStaffId] = useState<string>(uid);
  const [docFormVisibility, setDocFormVisibility] = useState<LegalDocumentVisibilityScope>('All Staff');
  const [docFormSaveDraft, setDocFormSaveDraft] = useState<boolean>(false);
  const [docFormFile, setDocFormFile] = useState<File | null>(null);
  const [docFormLinkedAssetId, setDocFormLinkedAssetId] = useState<string>('');
  const [docFormLinkedVendorId, setDocFormLinkedVendorId] = useState<string>('');
  const [docFormLinkedWasteRef, setDocFormLinkedWasteRef] = useState<string>('');
  const [docFormLinkedExpenseId, setDocFormLinkedExpenseId] = useState<string>('');
  const [docFormNotes, setDocFormNotes] = useState<string>('');

  // Upload / Replace File Modal
  const [reuploadDoc, setReuploadDoc] = useState<LegalDocumentRecord | null>(null);
  const [reuploadFile, setReuploadFile] = useState<File | null>(null);
  const [reuploadNote, setReuploadNote] = useState<string>('');

  // Admin Verification Modal
  const [verifyingDoc, setVerifyingDoc] = useState<LegalDocumentRecord | null>(null);
  const [verifyOutcome, setVerifyOutcome] = useState<LegalVerificationOutcome>('Verified');
  const [verifyRemarks, setVerifyRemarks] = useState<string>('');

  // Issue Renewed Document Version Modal
  const [renewSourceDoc, setRenewSourceDoc] = useState<LegalDocumentRecord | null>(null);
  const [renewLinkedTaskId, setRenewLinkedTaskId] = useState<string>('');
  const [renewNewRefNum, setRenewNewRefNum] = useState<string>('');
  const [renewIssueDate, setRenewIssueDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [renewHasExpiry, setRenewHasExpiry] = useState<boolean>(true);
  const [renewExpiryDate, setRenewExpiryDate] = useState<string>('');
  const [renewFile, setRenewFile] = useState<File | null>(null);
  const [renewExpenseRupees, setRenewExpenseRupees] = useState<string>('');
  const [renewNotes, setRenewNotes] = useState<string>('');

  // Create Renewal Task Modal (Admin)
  const [isCreateRenewalOpen, setIsCreateRenewalOpen] = useState(false);
  const [renewalDocId, setRenewalDocId] = useState<string>('');
  const [renewalAssigneeId, setRenewalAssigneeId] = useState<string>('');
  const [renewalReminderDays, setRenewalReminderDays] = useState<string>('30');
  const [renewalDueDate, setRenewalDueDate] = useState<string>('');
  const [renewalExpenseInputRupees, setRenewalExpenseInputRupees] = useState<string>('');
  const [renewalRemarks, setRenewalRemarks] = useState<string>('');

  // Update Renewal Progress Modal
  const [editingRenewal, setEditingRenewal] = useState<LegalRenewalTaskRecord | null>(null);
  const [renewalNextStatus, setRenewalNextStatus] =
    useState<Exclude<LegalRenewalStatus, 'Completed'>>('In Progress');
  const [renewalSubmissionDate, setRenewalSubmissionDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [renewalExternalRef, setRenewalExternalRef] = useState<string>('');
  const [renewalProgressExpenseRupees, setRenewalProgressExpenseRupees] = useState<string>('');
  const [renewalProgressRemarks, setRenewalProgressRemarks] = useState<string>('');

  // Requirement Checklist Modal (Admin)
  const [isReqModalOpen, setIsReqModalOpen] = useState(false);
  const [editingReqId, setEditingReqId] = useState<string | undefined>(undefined);
  const [reqBranchId, setReqBranchId] = useState<string>(branches[0]?.id || 'branch-main');
  const [reqCategoryId, setReqCategoryId] = useState<string>(
    legalDocumentCategories[0]?.id || 'lgcat_0001'
  );
  const [reqDocType, setReqDocType] = useState<string>('');
  const [reqApplicable, setReqApplicable] = useState<boolean>(true);
  const [reqFrequency, setReqFrequency] = useState<LegalRequirementReviewFrequency>('Annual');
  const [reqOwnerId, setReqOwnerId] = useState<string>(uid);
  const [reqStatus, setReqStatus] = useState<LegalRequirementTrackingStatus>('Pending Document');
  const [reqLinkedDocId, setReqLinkedDocId] = useState<string>('');
  const [reqExtRef, setReqExtRef] = useState<string>('');
  const [reqExtNotes, setReqExtNotes] = useState<string>('');

  // Category Config Modal (Admin)
  const [isCatModalOpen, setIsCatModalOpen] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | undefined>(undefined);
  const [catName, setCatName] = useState<string>('');
  const [catDesc, setCatDesc] = useState<string>('');
  const [catScope, setCatScope] = useState<LegalDocumentVisibilityScope>('All Staff');
  const [catReqExpiry, setCatReqExpiry] = useState<boolean>(true);
  const [catIntervalsCsv, setCatIntervalsCsv] = useState<string>('90, 60, 30, 7');
  const [catClinicApplicable, setCatClinicApplicable] = useState<boolean>(true);
  const [catActive, setCatActive] = useState<boolean>(true);
  const [catNote, setCatNote] = useState<string>('');

  const metrics = useMemo(
    () =>
      getLegalDocumentDashboardMetrics({
        branchScope: branchFilter,
      }),
    [getLegalDocumentDashboardMetrics, branchFilter]
  );

  const alertCandidates = useMemo(
    () =>
      scanLegalDocumentAlertCandidates({
        documents: legalDocuments.filter((d) =>
          branchFilter === 'all' ? true : d.branchId === branchFilter
        ),
        renewals: legalRenewalTasks.filter((r) =>
          branchFilter === 'all' ? true : r.branchId === branchFilter
        ),
      }),
    [legalDocuments, legalRenewalTasks, branchFilter]
  );

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return legalDocuments
      .filter((doc) => {
        if (branchFilter !== 'all' && doc.branchId !== branchFilter) return false;
        if (categoryFilter !== 'all' && doc.categoryId !== categoryFilter) return false;
        const effStatus = computeEffectiveLegalDocumentStatus(doc);
        if (statusFilter !== 'all' && effStatus !== statusFilter) return false;
        if (verifiedFilter === 'verified' && !doc.verified) return false;
        if (verifiedFilter === 'unverified' && doc.verified) return false;
        if (q) {
          const blob = `${doc.documentCode} ${doc.title} ${doc.issuingAuthority} ${doc.referenceNumber} ${doc.categoryName}`.toLowerCase();
          if (!blob.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [legalDocuments, branchFilter, categoryFilter, statusFilter, verifiedFilter, searchQuery]);

  const filteredRenewals = useMemo(() => {
    return legalRenewalTasks
      .filter((r) => (branchFilter === 'all' ? true : r.branchId === branchFilter))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [legalRenewalTasks, branchFilter]);

  const filteredRequirements = useMemo(() => {
    return regulatoryRequirements.filter((q) =>
      branchFilter === 'all' ? true : q.branchId === branchFilter
    );
  }, [regulatoryRequirements, branchFilter]);

  if (!canPerform('legalDocuments', 'view')) {
    return (
      <div className="max-w-lg mx-auto mt-12 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-xl p-8 text-center space-y-3">
        <ShieldAlert className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          {isHi ? 'पहुंच प्रतिबंधित' : 'Access Restricted'}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {isHi
            ? `आपकी भूमिका (${role}) को कानूनी दस्तावेज़ और लाइसेंस मॉड्यूल देखने की अनुमति नहीं है।`
            : `Your role (${role}) does not have permission to view Clinic Legal Documents & Licenses.`}
        </p>
      </div>
    );
  }

  const branchNameById = (bId: string) =>
    branches.find((b) => b.id === bId)?.name || bId;

  const parseCsvIntervals = (csv: string): number[] =>
    csv
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0 && n <= 365);

  const handleDownloadFile = async (doc: LegalDocumentRecord) => {
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const res = await downloadLegalDocumentFile(doc.id);
      const blob = new Blob([res.bytes.buffer as ArrayBuffer], { type: res.mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.sanitizedFilename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setFeedbackBanner({
        kind: 'success',
        text: isHi
          ? `${doc.documentCode} (${res.sanitizedFilename}) डाउनलोड हुआ · SHA-256 सत्यापित: ${res.sha256Verified ? 'हां' : 'नहीं'}`
          : `Downloaded ${res.sanitizedFilename} from private storage (${doc.documentCode}). SHA-256 integrity verified: ${res.sha256Verified ? 'Yes' : 'Not recorded'}.`,
      });
    } catch (err) {
      setFeedbackBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Download failed.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateDocumentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const created = await createLegalDocumentWithUpload({
        branchId: docFormBranchId,
        department: docFormDept,
        categoryId: docFormCategoryId,
        title: docFormTitle,
        issuingAuthority: docFormAuthority,
        referenceNumber: docFormRefNum,
        issueDate: docFormIssueDate,
        hasExpiry: docFormHasExpiry,
        expiryDate: docFormHasExpiry ? docFormExpiryDate : undefined,
        reminderIntervalsDays: parseCsvIntervals(docFormRemindersCsv),
        responsibleStaffId: docFormRespStaffId,
        visibilityScope: docFormVisibility,
        saveAsDraft: docFormSaveDraft,
        file: docFormFile || undefined,
        linkedAssetId: docFormLinkedAssetId || undefined,
        linkedVendorId: docFormLinkedVendorId || undefined,
        linkedWasteAgreementRef: docFormLinkedWasteRef || undefined,
        linkedExpenseId: docFormLinkedExpenseId || undefined,
        notes: docFormNotes || undefined,
      });
      setIsCreateDocOpen(false);
      setDocFormTitle('');
      setDocFormAuthority('');
      setDocFormRefNum('');
      setDocFormFile(null);
      setDocFormNotes('');
      setFeedbackBanner({
        kind: 'success',
        text: isHi
          ? `दस्तावेज़ ${created.documentCode} (${created.status}) पंजीकृत हुआ। एडमिन सत्यापन लंबित है।`
          : `Registered ${created.documentCode} (${created.status}). Uploaded files remain Unverified until Admin verification.`,
      });
    } catch (err) {
      setFeedbackBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to register legal document.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleReuploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reuploadDoc || !reuploadFile) return;
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const updated = await uploadOrReplaceLegalDocumentFile({
        documentId: reuploadDoc.id,
        file: reuploadFile,
        submitForVerification: true,
        changeNote: reuploadNote || 'Uploaded updated document scan.',
      });
      setReuploadDoc(null);
      setReuploadFile(null);
      setReuploadNote('');
      setFeedbackBanner({
        kind: 'success',
        text: `Updated file attached to ${updated.documentCode} (v${updated.versionNumber}). Status reset to Pending Verification.`,
      });
    } catch (err) {
      setFeedbackBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to upload updated file.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyingDoc) return;
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const updated = await verifyOrRejectLegalDocument({
        documentId: verifyingDoc.id,
        outcome: verifyOutcome,
        remarks: verifyRemarks,
      });
      setVerifyingDoc(null);
      setVerifyRemarks('');
      setFeedbackBanner({
        kind: 'success',
        text: `Admin verification "${verifyOutcome}" recorded on ${updated.documentCode} -> Status: ${updated.status}.`,
      });
    } catch (err) {
      setFeedbackBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Verification failed.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleIssueRenewedSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renewSourceDoc || !renewFile) {
      setFeedbackBanner({
        kind: 'error',
        text: 'Select a valid PDF or image scan for the renewed license/document.',
      });
      return;
    }
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const expenseNum = Number(renewExpenseRupees);
      const expensePaise =
        renewExpenseRupees.trim() && Number.isFinite(expenseNum) && expenseNum >= 0
          ? Math.round(expenseNum * 100)
          : undefined;
      const { preservedPrevious, renewedNew } = await issueRenewedLegalDocumentVersion({
        previousDocumentId: renewSourceDoc.id,
        linkedRenewalTaskId: renewLinkedTaskId || undefined,
        newReferenceNumber: renewNewRefNum,
        newIssueDate: renewIssueDate,
        hasExpiry: renewHasExpiry,
        newExpiryDate: renewHasExpiry ? renewExpiryDate : undefined,
        responsibleStaffId: renewSourceDoc.responsibleStaffUid || uid,
        file: renewFile,
        renewalExpensePaise: expensePaise,
        notes: renewNotes || undefined,
      });
      setRenewSourceDoc(null);
      setRenewLinkedTaskId('');
      setRenewNewRefNum('');
      setRenewFile(null);
      setRenewExpenseRupees('');
      setRenewNotes('');
      setFeedbackBanner({
        kind: 'success',
        text: `Issued renewed version ${renewedNew.documentCode} (v${renewedNew.versionNumber}, Pending Verification). Original ${preservedPrevious.documentCode} (${preservedPrevious.status}) preserved intact.`,
      });
    } catch (err) {
      setFeedbackBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to issue renewed version.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateRenewalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const expenseNum = Number(renewalExpenseInputRupees);
      const expensePaise =
        renewalExpenseInputRupees.trim() && Number.isFinite(expenseNum) && expenseNum >= 0
          ? Math.round(expenseNum * 100)
          : undefined;
      const created = await createLegalRenewalTask({
        documentId: renewalDocId,
        assignedStaffId: renewalAssigneeId || uid,
        reminderDaysBefore: Number(renewalReminderDays) || 30,
        dueDate: renewalDueDate || undefined,
        renewalExpensePaise: expensePaise,
        remarks: renewalRemarks || undefined,
      });
      setIsCreateRenewalOpen(false);
      setRenewalRemarks('');
      setRenewalExpenseInputRupees('');
      setFeedbackBanner({
        kind: 'success',
        text: `Renewal workflow ${created.renewalCode} assigned to ${created.assignedToName} (due ${created.dueDate}).`,
      });
    } catch (err) {
      setFeedbackBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to create renewal task.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleUpdateRenewalProgressSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRenewal) return;
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const expenseNum = Number(renewalProgressExpenseRupees);
      const expensePaise =
        renewalProgressExpenseRupees.trim() && Number.isFinite(expenseNum) && expenseNum >= 0
          ? Math.round(expenseNum * 100)
          : undefined;
      const updated = await updateLegalRenewalProgress({
        renewalTaskId: editingRenewal.id,
        nextStatus: renewalNextStatus,
        submissionDate: renewalNextStatus === 'Submitted Externally' ? renewalSubmissionDate : undefined,
        externalSubmissionRef:
          renewalNextStatus === 'Submitted Externally' ? renewalExternalRef : undefined,
        renewalExpensePaise: expensePaise,
        remarks: renewalProgressRemarks,
      });
      setEditingRenewal(null);
      setRenewalProgressRemarks('');
      setFeedbackBanner({
        kind: 'success',
        text: `Updated renewal task ${updated.renewalCode} -> ${updated.status}.`,
      });
    } catch (err) {
      setFeedbackBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to update renewal task.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveRequirementSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const saved = await saveRegulatoryRequirement({
        editingRequirementId: editingReqId,
        branchId: reqBranchId,
        categoryId: reqCategoryId,
        requiredDocumentType: reqDocType,
        applicable: reqApplicable,
        reviewFrequency: reqFrequency,
        ownerStaffId: reqOwnerId,
        internalStatus: reqStatus,
        linkedDocumentIds: reqLinkedDocId ? [reqLinkedDocId] : [],
        externalReviewReference: reqExtRef || undefined,
        externalReviewNotes: reqExtNotes || undefined,
      });
      setIsReqModalOpen(false);
      setEditingReqId(undefined);
      setReqDocType('');
      setReqExtRef('');
      setReqExtNotes('');
      setFeedbackBanner({
        kind: 'success',
        text: `Saved checklist entry ${saved.requirementCode} (${saved.internalStatus}).`,
      });
    } catch (err) {
      setFeedbackBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to save requirement checklist.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveCategorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const saved = await saveLegalDocumentCategory({
        editingCategoryId: editingCatId,
        name: catName,
        description: catDesc,
        defaultVisibilityScope: catScope,
        requiresExpiryDefault: catReqExpiry,
        defaultReminderIntervalsDays: parseCsvIntervals(catIntervalsCsv),
        clinicApplicable: catClinicApplicable,
        applicableBranches: 'ALL',
        active: catActive,
        configurationNote: catNote || undefined,
      });
      setIsCatModalOpen(false);
      setEditingCatId(undefined);
      setFeedbackBanner({
        kind: 'success',
        text: `Saved legal category ${saved.categoryCode} (${saved.name}).`,
      });
    } catch (err) {
      setFeedbackBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to save category configuration.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-slate-900 dark:bg-teal-600 text-white flex items-center justify-center shrink-0">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                {isHi
                  ? 'क्लिनिक कानूनी दस्तावेज़, लाइसेंस एवं नवीनीकरण ट्रैकिंग'
                  : 'Clinic Legal Documents, Licenses & Renewal Tracking'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isHi
                  ? 'निजी दस्तावेज़ रजिस्टर · एडमिन सत्यापन · नवीनीकरण कार्यप्रवाह · कोई स्वचालित सरकारी सबमिशन नहीं'
                  : 'Private document register · Admin verification gate · Version-preserving renewals · Manual external filing'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            aria-label="Filter by branch"
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <option value="all">{isHi ? 'सभी शाखाएं' : 'All Accessible Branches'}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={busyAction}
            onClick={async () => {
              setBusyAction(true);
              try {
                const count = await runLegalDocumentAlertScan();
                setFeedbackBanner({
                  kind: 'info',
                  text:
                    count > 0
                      ? `Alert scan completed: checked ${count} expiry/verification/overdue conditions (deduped role & branch notifications).`
                      : 'Alert scan completed: no pending expiry or overdue alerts found.',
                });
              } finally {
                setBusyAction(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <BellRing className="w-3.5 h-3.5 text-teal-600" />
            {isHi ? 'रिमाइंडर स्कैन' : 'Scan Expiry Alerts'}
          </button>

          {canRoleCreateOrUploadLegalDocuments(role) && (
            <button
              type="button"
              onClick={() => setIsCreateDocOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-teal-500 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              {isHi ? 'दस्तावेज़ जोड़ें' : 'Register Document'}
            </button>
          )}
        </div>
      </div>

      {/* Explicit Governance & Storage Safeguards Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
        <div className="flex flex-wrap items-center gap-2 text-slate-800 dark:text-slate-100 font-semibold">
          <Info className="w-4 h-4 text-teal-600 shrink-0" />
          <span>{LEGAL_STATE_DISTINCTION_NOTE}</span>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <p>{LEGAL_NON_COMPLIANCE_DISCLAIMER}</p>
          <p>
            {LEGAL_NO_AUTO_GOV_SUBMISSION_NOTICE} ({storageStatement.encryptionClaim})
          </p>
        </div>
      </div>

      {feedbackBanner && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs ${
            feedbackBanner.kind === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300'
              : feedbackBanner.kind === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
              : 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-900 text-sky-700 dark:text-sky-300'
          }`}
        >
          <span>{feedbackBanner.text}</span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {isSyncing && (
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
          <span>Syncing legal registers and renewal records...</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        {(
          [
            { id: 'overview', label: isHi ? 'डैशबोर्ड एवं अलर्ट्स' : 'Overview & Alerts', icon: Scale },
            { id: 'register', label: isHi ? 'दस्तावेज़ रजिस्टर' : `Document Register (${legalDocuments.length})`, icon: FileCheck2 },
            { id: 'renewals', label: isHi ? 'नवीनीकरण कार्यप्रवाह' : `Renewals & Reminders (${legalRenewalTasks.length})`, icon: RefreshCw },
            { id: 'requirements', label: isHi ? 'अनिवार्य चेकलिस्ट' : `Requirement Checklists (${regulatoryRequirements.length})`, icon: ClipboardCheck },
            { id: 'categories', label: isHi ? 'श्रेणियाँ एवं सेटिंग्स' : `Categories & Storage (${legalDocumentCategories.length})`, icon: FolderCog },
          ] as Array<{ id: LegalTab; label: string; icon: React.ElementType }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-slate-900 dark:bg-teal-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & ALERTS */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Active &amp; Admin-Verified</span>
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {metrics.activeVerifiedCount}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {metrics.totalDocumentsCount} total visible records
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Pending Verification</span>
                <Clock className="w-4 h-4 text-amber-600" />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {metrics.pendingVerificationCount}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {metrics.uploadedUnverifiedCount} uploaded unverified · {metrics.rejectedOrNeedsCorrectionCount} needs action
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Expiring Soon</span>
                <AlertTriangle className="w-4 h-4 text-amber-600" />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                {metrics.expiringSoonCount}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Inside configured reminder windows
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Expired / Overdue</span>
                <ShieldAlert className="w-4 h-4 text-rose-600" />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
                {metrics.expiredCount} / {metrics.overdueRenewalsCount}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Expired records preserved · Overdue renewals
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {canRoleViewLegalExpenses(role) ? 'Renewal Fees Recorded' : 'Checklist Linked Active'}
                </span>
                {canRoleViewLegalExpenses(role) ? (
                  <IndianRupee className="w-4 h-4 text-teal-600" />
                ) : (
                  <ClipboardCheck className="w-4 h-4 text-teal-600" />
                )}
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {canRoleViewLegalExpenses(role)
                  ? formatRupeesFromPaise(metrics.totalRenewalExpensePaise)
                  : `${metrics.requirementsLinkedActiveCount}/${metrics.applicableRequirementsCount}`}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {metrics.completedRenewalsCount} completed renewals · {metrics.requirementsPendingCount} open checklist items
              </p>
            </div>
          </div>

          {/* Alerts Queue */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Operational Alerts &amp; Upcoming Expiry Watchlist ({alertCandidates.length})
              </h2>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Branch &amp; role scoped · Zero-PII summaries
              </span>
            </div>
            {alertCandidates.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                No urgent verification, expiry, or overdue renewal alerts in this branch scope.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {alertCandidates.map((item) => (
                  <div
                    key={item.dedupKey}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {item.referenceCode}
                      </span>{' '}
                      <span className="text-slate-700 dark:text-slate-300">{item.title}</span>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {branchNameById(item.branchId)} · {item.categoryName}
                        {item.intervalDaysMatched
                          ? ` · Matched ${item.intervalDaysMatched}d reminder window`
                          : ''}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-semibold w-fit ${
                        item.kind === 'expired' || item.kind === 'renewal_overdue'
                          ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
                          : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
                      }`}
                    >
                      {item.kind === 'expired'
                        ? 'Expired (Preserve & Renew Manually)'
                        : item.kind === 'renewal_overdue'
                        ? 'Overdue Renewal Task'
                        : item.kind === 'expiring_soon'
                        ? 'Expiring Soon'
                        : item.kind === 'verification_pending'
                        ? 'Pending Admin Verification'
                        : 'Correction / Rejection Follow-Up'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Branch & Category Tables */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Branch Operational Summary
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-[11px] uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2 pr-3">Branch</th>
                      <th className="py-2 px-2 text-right">Active Verified</th>
                      <th className="py-2 px-2 text-right">Expiring</th>
                      <th className="py-2 px-2 text-right">Expired</th>
                      <th className="py-2 px-2 text-right">Overdue Ren.</th>
                      <th className="py-2 pl-2 text-right">Checklist %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                    {metrics.branchSummary.map((b) => (
                      <tr key={b.branchId}>
                        <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white">
                          {b.branchName}
                        </td>
                        <td className="py-2.5 px-2 text-right text-emerald-700 dark:text-emerald-400">
                          {b.activeVerified}
                        </td>
                        <td className="py-2.5 px-2 text-right text-amber-600 dark:text-amber-400">
                          {b.expiringSoon}
                        </td>
                        <td className="py-2.5 px-2 text-right text-rose-600 dark:text-rose-400">
                          {b.expired}
                        </td>
                        <td className="py-2.5 px-2 text-right">{b.overdueRenewals}</td>
                        <td className="py-2.5 pl-2 text-right">{b.requirementsProgressPct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Documents by Category
              </h2>
              {metrics.categoryBreakdown.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                  No documents visible for the selected branch/role.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="text-[11px] uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="py-2 pr-3">Category</th>
                        <th className="py-2 px-2 text-right">Total</th>
                        <th className="py-2 px-2 text-right">Verified Active</th>
                        <th className="py-2 px-2 text-right">Pending</th>
                        <th className="py-2 pl-2 text-right">Expired</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                      {metrics.categoryBreakdown.map((cat) => (
                        <tr key={cat.categoryId}>
                          <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white">
                            {cat.categoryName}
                          </td>
                          <td className="py-2.5 px-2 text-right">{cat.total}</td>
                          <td className="py-2.5 px-2 text-right text-emerald-700 dark:text-emerald-400">
                            {cat.activeVerified}
                          </td>
                          <td className="py-2.5 px-2 text-right text-amber-600 dark:text-amber-400">
                            {cat.pendingVerification}
                          </td>
                          <td className="py-2.5 pl-2 text-right text-rose-600 dark:text-rose-400">
                            {cat.expired}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DOCUMENT REGISTER */}
      {activeTab === 'register' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap gap-3 items-center">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search document code, title, authority, or ref number..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="all">All Categories</option>
              {legalDocumentCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="all">All Statuses</option>
              {LEGAL_DOCUMENT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              value={verifiedFilter}
              onChange={(e) =>
                setVerifiedFilter(e.target.value as 'all' | 'verified' | 'unverified')
              }
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="all">All Verification States</option>
              <option value="verified">Admin Verified Only</option>
              <option value="unverified">Unverified / Pending Only</option>
            </select>
          </div>

          {filteredDocuments.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
              <Scale className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                No legal documents match these filters
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Records are filtered by your assigned role visibility scope and authorized branches.
              </p>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
              {filteredDocuments.map((doc) => {
                const effStatus = computeEffectiveLegalDocumentStatus(doc);
                const daysLeft = doc.hasExpiry ? calculateDaysUntilDate(doc.expiryDate) : null;
                return (
                  <div
                    key={doc.id}
                    className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                          {doc.documentCode}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${getStatusBadgeClass(
                            effStatus
                          )}`}
                        >
                          {effStatus}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-medium ${
                            doc.verified
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                              : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {doc.verified ? 'Admin Verified' : 'Unverified Upload'}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          v{doc.versionNumber} · Scope: {doc.visibilityScope}
                        </span>
                      </div>

                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {doc.title}
                      </h3>

                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {branchNameById(doc.branchId)} · {doc.categoryName} · Authority:{' '}
                        {doc.issuingAuthority} · Ref: {doc.referenceNumber} · Owner:{' '}
                        {doc.responsibleStaffName}
                      </p>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        Issued {doc.issueDate}
                        {doc.hasExpiry && doc.expiryDate
                          ? ` · Expires ${doc.expiryDate} (${
                              daysLeft !== null
                                ? daysLeft < 0
                                  ? `${Math.abs(daysLeft)}d overdue`
                                  : `${daysLeft}d remaining`
                                : ''
                            })`
                          : ' · No expiry configured'}
                        {doc.previousDocumentCode ? ` · Replaces ${doc.previousDocumentCode}` : ''}
                        {doc.renewedByDocumentCode ? ` · Superseded by ${doc.renewedByDocumentCode}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {doc.uploadedFileAttached && (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleDownloadFile(doc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setReuploadDoc(doc);
                          setReuploadFile(null);
                          setReuploadNote('');
                        }}
                        disabled={doc.status === 'Revoked' || doc.status === 'Archived'}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Upload Scan
                      </button>

                      {canRoleVerifyLegalDocuments(role) &&
                        doc.uploadedFileAttached &&
                        doc.status !== 'Revoked' &&
                        doc.status !== 'Archived' && (
                          <button
                            type="button"
                            onClick={() => {
                              setVerifyingDoc(doc);
                              setVerifyOutcome('Verified');
                              setVerifyRemarks('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-500 cursor-pointer"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Verify / Review
                          </button>
                        )}

                      {!doc.renewedByDocumentId &&
                        doc.status !== 'Revoked' &&
                        doc.status !== 'Archived' && (
                          <button
                            type="button"
                            onClick={() => {
                              setRenewSourceDoc(doc);
                              setRenewLinkedTaskId('');
                              setRenewNewRefNum('');
                              setRenewHasExpiry(doc.hasExpiry);
                              setRenewExpiryDate('');
                              setRenewFile(null);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-teal-300 dark:border-teal-700 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Issue Renewed Version
                          </button>
                        )}

                      <button
                        type="button"
                        onClick={() => setInspectingDoc(doc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5" />
                        History
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: RENEWALS & REMINDERS */}
      {activeTab === 'renewals' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <p className="font-semibold text-slate-900 dark:text-white">
                Manual Renewal Workflow &amp; Interval Reminders (Default: 90 / 60 / 30 / 7 days)
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {LEGAL_NO_AUTO_GOV_SUBMISSION_NOTICE} Issuing a renewed certificate creates a linked successor record while leaving expired records intact.
              </p>
            </div>
            {canRoleManageRenewalTasks(role) && (
              <button
                type="button"
                onClick={() => {
                  setRenewalDocId(legalDocuments[0]?.id || '');
                  setRenewalAssigneeId(staff[0]?.id || uid);
                  setIsCreateRenewalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Assign Renewal Task
              </button>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
            {filteredRenewals.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No renewal tasks tracked in this branch scope.
              </p>
            ) : (
              filteredRenewals.map((task) => {
                const canUpdate = canStaffUpdateRenewalTask(
                  {
                    uid,
                    role: role || 'Receptionist',
                    branchId: currentUser?.branchId,
                    branchIds: currentUser?.branchIds,
                  },
                  task
                );
                const sourceDoc = legalDocuments.find((d) => d.id === task.documentId);
                return (
                  <div
                    key={task.id}
                    className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                          {task.renewalCode}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${getStatusBadgeClass(
                            task.status
                          )}`}
                        >
                          {task.status}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          Doc: {task.documentCode} · Due: {task.dueDate}
                          {task.currentExpiryDate ? ` · Doc Expiry: ${task.currentExpiryDate}` : ''}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {task.documentTitle}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {branchNameById(task.branchId)} · Assigned: {task.assignedToName} (
                        {task.assignedToRole})
                        {task.externalSubmissionRef
                          ? ` · External Portal Ref: ${task.externalSubmissionRef}`
                          : ''}
                        {canRoleViewLegalExpenses(role) && task.renewalExpensePaise !== undefined
                          ? ` · Recorded Fee: ${formatRupeesFromPaise(task.renewalExpensePaise)}`
                          : ''}
                      </p>
                      {task.outcomeSummary && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          {task.outcomeSummary}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {canUpdate &&
                        task.status !== 'Completed' &&
                        task.status !== 'Cancelled' && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRenewal(task);
                              setRenewalNextStatus(
                                task.status === 'Pending' ? 'In Progress' : 'Submitted Externally'
                              );
                              setRenewalExternalRef(task.externalSubmissionRef || '');
                              setRenewalProgressExpenseRupees(
                                task.renewalExpensePaise !== undefined
                                  ? String(task.renewalExpensePaise / 100)
                                  : ''
                              );
                              setRenewalProgressRemarks('');
                            }}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Update Progress
                          </button>
                        )}
                      {sourceDoc &&
                        !sourceDoc.renewedByDocumentId &&
                        task.status !== 'Completed' &&
                        task.status !== 'Cancelled' && (
                          <button
                            type="button"
                            onClick={() => {
                              setRenewSourceDoc(sourceDoc);
                              setRenewLinkedTaskId(task.id);
                              setRenewNewRefNum('');
                              setRenewHasExpiry(sourceDoc.hasExpiry);
                              setRenewExpiryDate('');
                              setRenewFile(null);
                              setRenewExpenseRupees(
                                task.renewalExpensePaise !== undefined
                                  ? String(task.renewalExpensePaise / 100)
                                  : ''
                              );
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-500 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Issue Renewed Document
                          </button>
                        )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 4: REGULATORY REQUIREMENT CHECKLISTS */}
      {activeTab === 'requirements' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <p className="font-semibold text-slate-900 dark:text-white">
                Configurable Branch &amp; Category Requirement Checklists
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {LEGAL_NON_COMPLIANCE_DISCLAIMER} Configure clinic-applicable document expectations without hardcoded statutory fees or deadlines.
              </p>
            </div>
            {canRoleManageRequirements(role) && (
              <button
                type="button"
                onClick={() => {
                  setEditingReqId(undefined);
                  setReqBranchId(branches[0]?.id || 'branch-main');
                  setReqCategoryId(legalDocumentCategories[0]?.id || 'lgcat_0001');
                  setReqDocType('');
                  setReqApplicable(true);
                  setReqFrequency('Annual');
                  setReqOwnerId(uid);
                  setReqStatus('Pending Document');
                  setReqLinkedDocId('');
                  setReqExtRef('');
                  setReqExtNotes('');
                  setIsReqModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Requirement Item
              </button>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[11px] uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                <tr>
                  <th className="py-3 px-4">Code &amp; Document Type</th>
                  <th className="py-3 px-3">Branch &amp; Category</th>
                  <th className="py-3 px-3">Applicability</th>
                  <th className="py-3 px-3">Review Freq</th>
                  <th className="py-3 px-3">Owner</th>
                  <th className="py-3 px-3">Tracking Status</th>
                  <th className="py-3 px-3">External Review Notes</th>
                  {canRoleManageRequirements(role) && <th className="py-3 px-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRequirements.map((req) => (
                  <tr key={req.id}>
                    <td className="py-3 px-4">
                      <span className="font-mono font-semibold text-slate-900 dark:text-white block">
                        {req.requirementCode}
                      </span>
                      <span className="text-slate-700 dark:text-slate-300">
                        {req.requiredDocumentType}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                      <div>{branchNameById(req.branchId)}</div>
                      <div className="text-[11px] text-slate-400">{req.categoryName}</div>
                    </td>
                    <td className="py-3 px-3">
                      {req.applicable ? 'Applicable' : 'Not Applicable'}
                    </td>
                    <td className="py-3 px-3">{req.reviewFrequency}</td>
                    <td className="py-3 px-3">{req.ownerName}</td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${getStatusBadgeClass(
                          req.internalStatus
                        )}`}
                      >
                        {req.internalStatus}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-[11px] text-slate-500 dark:text-slate-400 max-w-xs">
                      {req.externalReviewReference ? `Ref: ${req.externalReviewReference} · ` : ''}
                      {req.externalReviewNotes || '—'}
                    </td>
                    {canRoleManageRequirements(role) && (
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingReqId(req.id);
                            setReqBranchId(req.branchId);
                            setReqCategoryId(req.categoryId);
                            setReqDocType(req.requiredDocumentType);
                            setReqApplicable(req.applicable);
                            setReqFrequency(req.reviewFrequency);
                            setReqOwnerId(req.ownerUid);
                            setReqStatus(req.internalStatus);
                            setReqLinkedDocId(req.linkedDocumentIds[0] || '');
                            setReqExtRef(req.externalReviewReference || '');
                            setReqExtNotes(req.externalReviewNotes || '');
                            setIsReqModalOpen(true);
                          }}
                          className="text-teal-600 dark:text-teal-400 font-semibold hover:underline cursor-pointer"
                        >
                          Configure
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: CATEGORIES & STORAGE */}
      {activeTab === 'categories' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                <Lock className="w-4 h-4 text-teal-600" />
                <span>Private Storage &amp; Integrity Status: {storageStatement.storageMode}</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {storageStatement.integrityCheck} {storageStatement.encryptionClaim}
              </p>
            </div>
            {canRoleConfigureLegalCategories(role) && (
              <button
                type="button"
                onClick={() => {
                  setEditingCatId(undefined);
                  setCatName('');
                  setCatDesc('');
                  setCatScope('All Staff');
                  setCatReqExpiry(true);
                  setCatIntervalsCsv('90, 60, 30, 7');
                  setCatClinicApplicable(true);
                  setCatActive(true);
                  setCatNote('');
                  setIsCatModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Document Category
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {legalDocumentCategories.map((cat) => (
              <div
                key={cat.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-[11px] text-slate-400">
                      {cat.categoryCode}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {cat.name}
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${
                        cat.active && cat.clinicApplicable
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                          : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {!cat.clinicApplicable
                        ? 'Not Applicable'
                        : cat.active
                        ? 'Active'
                        : 'Inactive'}
                    </span>
                    {canRoleConfigureLegalCategories(role) && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCatId(cat.id);
                          setCatName(cat.name);
                          setCatDesc(cat.description);
                          setCatScope(cat.defaultVisibilityScope);
                          setCatReqExpiry(cat.requiresExpiryDefault);
                          setCatIntervalsCsv(cat.defaultReminderIntervalsDays.join(', '));
                          setCatClinicApplicable(cat.clinicApplicable);
                          setCatActive(cat.active);
                          setCatNote(cat.configurationNote || '');
                          setIsCatModalOpen(true);
                        }}
                        className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{cat.description}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  Scope: {cat.defaultVisibilityScope} · Expiry:{' '}
                  {cat.requiresExpiryDefault ? 'Tracked' : 'Optional'} · Reminders:{' '}
                  {cat.defaultReminderIntervalsDays.join('d, ')}d
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODAL: REGISTER / UPLOAD DOCUMENT */}
      {isCreateDocOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateDocumentSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl p-6 space-y-4 my-8"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Register Clinic Legal Document or License
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Uploaded records remain Unverified until reviewed by an authorized clinic Admin.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateDocOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Branch *
                </label>
                <select
                  value={docFormBranchId}
                  onChange={(e) => setDocFormBranchId(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Document Category *
                </label>
                <select
                  value={docFormCategoryId}
                  onChange={(e) => {
                    const nextCatId = e.target.value;
                    setDocFormCategoryId(nextCatId);
                    const cat = legalDocumentCategories.find((c) => c.id === nextCatId);
                    if (cat) {
                      setDocFormVisibility(cat.defaultVisibilityScope);
                      setDocFormHasExpiry(cat.requiresExpiryDefault);
                      setDocFormRemindersCsv(cat.defaultReminderIntervalsDays.join(', '));
                    }
                  }}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {legalDocumentCategories
                    .filter((c) => c.active && c.clinicApplicable)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Document Title *
                </label>
                <input
                  type="text"
                  required
                  value={docFormTitle}
                  onChange={(e) => setDocFormTitle(e.target.value)}
                  placeholder="e.g. Outpatient Clinic Registration Certificate"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Issuing Authority *
                </label>
                <input
                  type="text"
                  required
                  value={docFormAuthority}
                  onChange={(e) => setDocFormAuthority(e.target.value)}
                  placeholder="e.g. State Health Directorate"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  License / Reference Number *
                </label>
                <input
                  type="text"
                  required
                  value={docFormRefNum}
                  onChange={(e) => setDocFormRefNum(e.target.value)}
                  placeholder="e.g. HEA-2026-9910"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Department
                </label>
                <input
                  type="text"
                  value={docFormDept}
                  onChange={(e) => setDocFormDept(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Visibility Scope
                </label>
                <select
                  value={docFormVisibility}
                  onChange={(e) =>
                    setDocFormVisibility(e.target.value as LegalDocumentVisibilityScope)
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {LEGAL_DOCUMENT_VISIBILITY_SCOPES.map((sc) => (
                    <option key={sc} value={sc}>
                      {sc}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Issue Date *
                </label>
                <input
                  type="date"
                  required
                  value={docFormIssueDate}
                  onChange={(e) => setDocFormIssueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  <input
                    type="checkbox"
                    checked={docFormHasExpiry}
                    onChange={(e) => setDocFormHasExpiry(e.target.checked)}
                  />
                  Tracks Expiry Date
                </label>
                {docFormHasExpiry && (
                  <input
                    type="date"
                    required
                    value={docFormExpiryDate}
                    onChange={(e) => setDocFormExpiryDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Responsible Owner
                </label>
                <select
                  value={docFormRespStaffId}
                  onChange={(e) => setDocFormRespStaffId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.role})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Reminder Intervals (Days Before Expiry)
                </label>
                <input
                  type="text"
                  value={docFormRemindersCsv}
                  onChange={(e) => setDocFormRemindersCsv(e.target.value)}
                  placeholder="90, 60, 30, 7"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Link Equipment / Asset (Optional)
                </label>
                <select
                  value={docFormLinkedAssetId}
                  onChange={(e) => setDocFormLinkedAssetId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="">None</option>
                  {clinicAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.assetCode} · {a.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Link Service Vendor / Expense (Optional)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={docFormLinkedVendorId}
                    onChange={(e) => setDocFormLinkedVendorId(e.target.value)}
                    className="w-full px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="">Vendor: None</option>
                    {serviceVendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={docFormLinkedExpenseId}
                    onChange={(e) => setDocFormLinkedExpenseId(e.target.value)}
                    className="w-full px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="">Expense: None</option>
                    {expenses.slice(0, 30).map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Private Document Scan (PDF / PNG / JPG / WEBP, max 10MB)
                </label>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => setDocFormFile(e.target.files?.[0] || null)}
                  className="w-full px-3 py-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200"
                />
                <label className="mt-2 inline-flex items-center gap-2 text-[11px] text-slate-500">
                  <input
                    type="checkbox"
                    checked={docFormSaveDraft}
                    onChange={(e) => setDocFormSaveDraft(e.target.checked)}
                  />
                  Save as Draft without immediate verification submission
                </label>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Operational Notes (No Patient PII)
                </label>
                <textarea
                  rows={2}
                  value={docFormNotes}
                  onChange={(e) => setDocFormNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsCreateDocOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {busyAction ? 'Saving...' : 'Register Document'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: UPLOAD / REPLACE FILE */}
      {reuploadDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleReuploadSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Upload Updated Scan · {reuploadDoc.documentCode}
              </h2>
              <button
                type="button"
                onClick={() => setReuploadDoc(null)}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Uploading a new file increments the document version and resets Admin verification status to Unverified / Pending Verification.
            </p>
            <input
              type="file"
              required
              accept=".pdf,.png,.jpg,.jpeg,.webp"
              onChange={(e) => setReuploadFile(e.target.files?.[0] || null)}
              className="w-full text-xs border border-dashed border-slate-300 dark:border-slate-700 rounded-lg p-3"
            />
            <input
              type="text"
              value={reuploadNote}
              onChange={(e) => setReuploadNote(e.target.value)}
              placeholder="Reason for replacement / correction note..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReuploadDoc(null)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction || !reuploadFile}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Upload &amp; Submit for Verification
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ADMIN DOCUMENT VERIFICATION */}
      {verifyingDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleVerifySubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Admin Verification · {verifyingDoc.documentCode}
              </h2>
              <button
                type="button"
                onClick={() => setVerifyingDoc(null)}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {verifyingDoc.title} (File: {verifyingDoc.sanitizedFilename || 'None'})
            </p>
            <div className="space-y-2 text-xs">
              <label className="block font-semibold">Verification Outcome *</label>
              <select
                value={verifyOutcome}
                onChange={(e) => setVerifyOutcome(e.target.value as LegalVerificationOutcome)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="Verified">Verified (Activate / Track Expiry)</option>
                <option value="Needs Correction">Needs Correction (Return to Draft)</option>
                <option value="Rejected">Rejected (Return to Draft)</option>
              </select>
              <label className="block font-semibold mt-2">Verification Remarks *</label>
              <textarea
                required
                minLength={4}
                rows={3}
                value={verifyRemarks}
                onChange={(e) => setVerifyRemarks(e.target.value)}
                placeholder="Document stamp, signature, issuing authority, and reference verification notes..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVerifyingDoc(null)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Record Verification
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ISSUE RENEWED VERSION (PRESERVES EXPIRED RECORD) */}
      {renewSourceDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleIssueRenewedSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4 my-8"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Issue Renewed Document Version · From {renewSourceDoc.documentCode}
              </h2>
              <button
                type="button"
                onClick={() => setRenewSourceDoc(null)}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
              Historical preservation: issuing a renewal creates a new version (v
              {renewSourceDoc.versionNumber + 1}) in Pending Verification status while keeping{' '}
              <strong>{renewSourceDoc.documentCode}</strong> ({renewSourceDoc.status}) and its SHA-256 audit history intact.
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">New Reference / Certificate Number *</label>
                <input
                  type="text"
                  required
                  value={renewNewRefNum}
                  onChange={(e) => setRenewNewRefNum(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">New Issue Date *</label>
                <input
                  type="date"
                  required
                  value={renewIssueDate}
                  onChange={(e) => setRenewIssueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="flex items-center gap-2 font-semibold mb-1">
                  <input
                    type="checkbox"
                    checked={renewHasExpiry}
                    onChange={(e) => setRenewHasExpiry(e.target.checked)}
                  />
                  New Expiry Date
                </label>
                {renewHasExpiry && (
                  <input
                    type="date"
                    required
                    value={renewExpiryDate}
                    onChange={(e) => setRenewExpiryDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                )}
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Renewed Document File Scan *</label>
                <input
                  type="file"
                  required
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => setRenewFile(e.target.files?.[0] || null)}
                  className="w-full p-2.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700"
                />
              </div>
              {canRoleViewLegalExpenses(role) && (
                <div>
                  <label className="block font-semibold mb-1">Renewal Fee Recorded (₹ Optional)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={renewExpenseRupees}
                    onChange={(e) => setRenewExpenseRupees(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              )}
              <div>
                <label className="block font-semibold mb-1">Notes</label>
                <input
                  type="text"
                  value={renewNotes}
                  onChange={(e) => setRenewNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenewSourceDoc(null)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Issue Renewed Version
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: CREATE RENEWAL TASK (ADMIN) */}
      {isCreateRenewalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateRenewalSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Assign Manual Renewal Task
              </h2>
              <button
                type="button"
                onClick={() => setIsCreateRenewalOpen(false)}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Target Document *</label>
                <select
                  required
                  value={renewalDocId}
                  onChange={(e) => setRenewalDocId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {legalDocuments
                    .filter((d) => d.status !== 'Revoked' && d.status !== 'Archived')
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.documentCode} · {d.title}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Assigned Staff *</label>
                <select
                  required
                  value={renewalAssigneeId}
                  onChange={(e) => setRenewalAssigneeId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.role})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Lead Reminder Days</label>
                  <input
                    type="number"
                    min="1"
                    max="365"
                    value={renewalReminderDays}
                    onChange={(e) => setRenewalReminderDays(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Target Due Date</label>
                  <input
                    type="date"
                    value={renewalDueDate}
                    onChange={(e) => setRenewalDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Estimated Renewal Fee (₹ Optional)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={renewalExpenseInputRupees}
                  onChange={(e) => setRenewalExpenseInputRupees(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Instructions</label>
                <textarea
                  rows={2}
                  value={renewalRemarks}
                  onChange={(e) => setRenewalRemarks(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsCreateRenewalOpen(false)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Create Renewal Task
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: UPDATE RENEWAL TASK PROGRESS */}
      {editingRenewal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleUpdateRenewalProgressSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Update Renewal Task · {editingRenewal.renewalCode}
              </h2>
              <button
                type="button"
                onClick={() => setEditingRenewal(null)}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Status *</label>
                <select
                  value={renewalNextStatus}
                  onChange={(e) =>
                    setRenewalNextStatus(
                      e.target.value as Exclude<LegalRenewalStatus, 'Completed'>
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {LEGAL_RENEWAL_STATUSES.filter(
                    (st) =>
                      st !== 'Completed' && (st !== 'Cancelled' || role === 'Admin')
                  ).map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              {renewalNextStatus === 'Submitted Externally' && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold mb-1">External Filing Date *</label>
                    <input
                      type="date"
                      required
                      value={renewalSubmissionDate}
                      onChange={(e) => setRenewalSubmissionDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">External Portal Ref # *</label>
                    <input
                      type="text"
                      required
                      value={renewalExternalRef}
                      onChange={(e) => setRenewalExternalRef(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>
              )}
              <div>
                <label className="block font-semibold mb-1">Renewal Fee Recorded (₹ Optional)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={renewalProgressExpenseRupees}
                  onChange={(e) => setRenewalProgressExpenseRupees(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Progress Remarks *</label>
                <textarea
                  required
                  minLength={3}
                  rows={2}
                  value={renewalProgressRemarks}
                  onChange={(e) => setRenewalProgressRemarks(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingRenewal(null)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Save Update
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: REQUIREMENT CHECKLIST ENTRY (ADMIN) */}
      {isReqModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveRequirementSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingReqId ? 'Edit Requirement Checklist Entry' : 'Add Requirement Checklist Entry'}
              </h2>
              <button
                type="button"
                onClick={() => setIsReqModalOpen(false)}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Branch *</label>
                <select
                  value={reqBranchId}
                  onChange={(e) => setReqBranchId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Category *</label>
                <select
                  value={reqCategoryId}
                  onChange={(e) => setReqCategoryId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {legalDocumentCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Required Document Type *</label>
                <input
                  type="text"
                  required
                  value={reqDocType}
                  onChange={(e) => setReqDocType(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Review Frequency</label>
                <select
                  value={reqFrequency}
                  onChange={(e) =>
                    setReqFrequency(e.target.value as LegalRequirementReviewFrequency)
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {LEGAL_REQUIREMENT_FREQUENCIES.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Responsible Owner</label>
                <select
                  value={reqOwnerId}
                  onChange={(e) => setReqOwnerId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.role})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="flex items-center gap-2 font-semibold mb-1">
                  <input
                    type="checkbox"
                    checked={reqApplicable}
                    onChange={(e) => setReqApplicable(e.target.checked)}
                  />
                  Applicable to this Branch
                </label>
                <select
                  value={reqStatus}
                  disabled={!reqApplicable}
                  onChange={(e) =>
                    setReqStatus(e.target.value as LegalRequirementTrackingStatus)
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {LEGAL_REQUIREMENT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Link Register Document</label>
                <select
                  value={reqLinkedDocId}
                  onChange={(e) => setReqLinkedDocId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="">None</option>
                  {legalDocuments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.documentCode} · {d.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">External Review Reference</label>
                <input
                  type="text"
                  value={reqExtRef}
                  onChange={(e) => setReqExtRef(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">External Review Notes</label>
                <input
                  type="text"
                  value={reqExtNotes}
                  onChange={(e) => setReqExtNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsReqModalOpen(false)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Save Checklist Item
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: CATEGORY CONFIG (ADMIN) */}
      {isCatModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCategorySubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingCatId ? 'Edit Legal Category' : 'Add Legal Document Category'}
              </h2>
              <button
                type="button"
                onClick={() => setIsCatModalOpen(false)}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Category Name *</label>
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Description *</label>
                <textarea
                  required
                  rows={2}
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Default Role Visibility Scope</label>
                <select
                  value={catScope}
                  onChange={(e) => setCatScope(e.target.value as LegalDocumentVisibilityScope)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {LEGAL_DOCUMENT_VISIBILITY_SCOPES.map((sc) => (
                    <option key={sc} value={sc}>
                      {sc}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Default Reminder Intervals (days)</label>
                <input
                  type="text"
                  value={catIntervalsCsv}
                  onChange={(e) => setCatIntervalsCsv(e.target.value)}
                  placeholder={DEFAULT_LEGAL_REMINDER_INTERVALS_DAYS.join(', ')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={catReqExpiry}
                    onChange={(e) => setCatReqExpiry(e.target.checked)}
                  />
                  Tracks Expiry
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={catClinicApplicable}
                    onChange={(e) => setCatClinicApplicable(e.target.checked)}
                  />
                  Applicable to Clinic
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={catActive}
                    onChange={(e) => setCatActive(e.target.checked)}
                  />
                  Active
                </label>
              </div>
              <div>
                <label className="block font-semibold mb-1">Configuration Note</label>
                <input
                  type="text"
                  value={catNote}
                  onChange={(e) => setCatNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsCatModalOpen(false)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Save Category
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: DOCUMENT HISTORY, VERSIONS & AUDIT LOG */}
      {inspectingDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl p-6 space-y-5 my-8">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                    {inspectingDoc.documentCode}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${getStatusBadgeClass(
                      computeEffectiveLegalDocumentStatus(inspectingDoc)
                    )}`}
                  >
                    {computeEffectiveLegalDocumentStatus(inspectingDoc)}
                  </span>
                </div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                  {inspectingDoc.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectingDoc(null)}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-slate-950 rounded-xl p-3 border border-slate-200 dark:border-slate-800">
              <div>
                <span className="text-slate-500">Storage Key:</span>
                <p className="font-mono text-[11px] break-all text-slate-800 dark:text-slate-200">
                  {inspectingDoc.storageObjectKey || 'No file attached'}
                </p>
              </div>
              <div>
                <span className="text-slate-500">SHA-256 Checksum:</span>
                <p className="font-mono text-[11px] break-all text-slate-800 dark:text-slate-200">
                  {inspectingDoc.sha256Checksum || '—'}
                </p>
              </div>
            </div>

            {role === 'Admin' &&
              inspectingDoc.status !== 'Revoked' &&
              inspectingDoc.status !== 'Archived' && (
                <div className="flex flex-wrap gap-2">
                  {inspectingDoc.status === 'Active' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await transitionLegalDocumentStatus({
                          documentId: inspectingDoc.id,
                          targetStatus: 'Suspended',
                          reason: 'Suspended by Admin for administrative review.',
                        });
                        setInspectingDoc(null);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-amber-300 text-amber-700 text-xs font-semibold cursor-pointer"
                    >
                      Suspend Record
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await transitionLegalDocumentStatus({
                        documentId: inspectingDoc.id,
                        targetStatus: 'Archived',
                        reason: 'Archived by Admin (historical record retained).',
                      });
                      setInspectingDoc(null);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Archive Record
                  </button>
                </div>
              )}

            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Verification History ({inspectingDoc.verificationHistory.length})
              </h3>
              {inspectingDoc.verificationHistory.length === 0 ? (
                <p className="text-xs text-slate-500">No Admin verification recorded yet.</p>
              ) : (
                <div className="space-y-1.5 text-xs">
                  {inspectingDoc.verificationHistory.map((v) => (
                    <div
                      key={v.id}
                      className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {v.outcome} · v{v.documentVersionNumber} · by {v.verifiedByName} (
                        {v.verifiedAt.slice(0, 10)})
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">{v.remarks}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Version History ({inspectingDoc.versions.length})
              </h3>
              <div className="space-y-1.5 text-xs">
                {inspectingDoc.versions.map((ver) => (
                  <div
                    key={ver.versionNumber}
                    className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex justify-between gap-2"
                  >
                    <div>
                      <span className="font-semibold">v{ver.versionNumber}</span> · {ver.status} ·{' '}
                      {ver.sanitizedFilename || 'Metadata only'}
                      <div className="text-[11px] text-slate-500">{ver.changeNote}</div>
                    </div>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {ver.savedAt.slice(0, 10)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {canRoleViewLegalAuditHistory(role) && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Access &amp; Audit Trail ({inspectingDoc.auditHistory.length})
                </h3>
                <div className="max-h-40 overflow-y-auto space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                  {inspectingDoc.auditHistory.map((a) => (
                    <div
                      key={a.id}
                      className="py-1 border-b border-slate-100 dark:border-slate-800 flex justify-between gap-2"
                    >
                      <span>
                        <strong>{a.action}</strong> by {a.actorName} ({a.actorRole}): {a.remarks}
                      </span>
                      <span className="text-slate-400 tabular-nums shrink-0">
                        {a.timestamp.slice(0, 16).replace('T', ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
