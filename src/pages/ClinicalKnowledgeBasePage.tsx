import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import {
  CLINICAL_KB_SAFETY_DISCLAIMER,
  KNOWLEDGE_CATEGORIES,
  KNOWLEDGE_DEPARTMENTS,
  KNOWLEDGE_DOCUMENT_STATUSES,
  KNOWLEDGE_DOCUMENT_TYPES,
  KNOWLEDGE_VISIBILITY_SCOPES,
  KnowledgeBaseActor,
  canActorAccessKnowledgeBase,
  canActorApproveOrRejectKnowledgeDoc,
  canActorArchiveKnowledgeDoc,
  canActorAssignKnowledgeReviewer,
  canActorCreateOrEditKnowledgeDraft,
  canActorPublishKnowledgeDoc,
  getActivePublishedGuidance,
  getKnowledgeReviewDueState,
  resolveRelatedKnowledgeDocuments,
  searchAndFilterKnowledgeDocs,
} from '../lib/clinicalKnowledgeBase';
import { getTodayInTimezone } from '../lib/clinicFormatting';
import {
  ClinicalKnowledgeDocument,
  KnowledgeDocumentStatus,
  KnowledgeDocumentType,
  KnowledgeVisibilityScope,
} from '../types/clinic';
import {
  AlertTriangle,
  Archive,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FilePlus2,
  FileText,
  GitBranch,
  History,
  Link2,
  Lock,
  Paperclip,
  Plus,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Upload,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';

type KbTab = 'overview' | 'directory' | 'reviewQueue' | 'overdue';

const STATUS_BADGE_MAP: Record<KnowledgeDocumentStatus, string> = {
  Published:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
  Approved:
    'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800',
  'Under Review':
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
  Draft:
    'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  Rejected:
    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
  Archived:
    'bg-zinc-100 text-zinc-600 border-zinc-300 dark:bg-zinc-900 dark:text-zinc-400 dark:border-zinc-700',
};

function addDaysYmd(baseYmd: string, days: number): string {
  const d = new Date(`${baseYmd}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return baseYmd;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const ClinicalKnowledgeBasePage: React.FC = () => {
  const { currentUser, isPatientSession } = useAuth();
  const {
    clinicalKnowledgeDocs,
    knowledgeBaseSummary,
    knowledgeStorageStatus,
    clinicSettings,
    branches,
    staff,
    createKnowledgeDraft,
    updateKnowledgeDraft,
    submitKnowledgeForReview,
    assignKnowledgeDocReviewer,
    reviewKnowledgeDoc,
    publishKnowledgeDoc,
    archiveKnowledgeDoc,
    startKnowledgeNewVersion,
    attachKnowledgeFile,
    downloadKnowledgeFile,
  } = useData();
  const { t } = useLanguage();

  const kb = t.knowledgeBase;
  const todayYmd = getTodayInTimezone(clinicSettings.timezone);

  const actor: KnowledgeBaseActor | null = useMemo(() => {
    if (!currentUser || isPatientSession) return null;
    return {
      uid: currentUser.uid || currentUser.id,
      name: currentUser.name,
      role: currentUser.role,
      branchId: currentUser.branchId,
      branchIds: currentUser.branchIds,
      isPatientSession,
    };
  }, [currentUser, isPatientSession]);

  const authorized = canActorAccessKnowledgeBase(actor);

  const [activeTab, setActiveTab] = useState<KbTab>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<KnowledgeDocumentType | 'ALL'>('ALL');
  const [filterStatus, setFilterStatus] = useState<KnowledgeDocumentStatus | 'ALL' | 'OVERDUE'>('ALL');
  const [filterDepartment, setFilterDepartment] = useState<string>('ALL');
  const [filterBranch, setFilterBranch] = useState<string>('ALL');
  const [activeGuidanceOnly, setActiveGuidanceOnly] = useState(false);

  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [viewedVersionNumber, setViewedVersionNumber] = useState<number | null>(null);

  const [feedbackNotice, setFeedbackNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Create / Edit Draft Modal state
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formType, setFormType] = useState<KnowledgeDocumentType>('Clinical Protocol');
  const [formDepartment, setFormDepartment] = useState(KNOWLEDGE_DEPARTMENTS[0]);
  const [formCategory, setFormCategory] = useState(KNOWLEDGE_CATEGORIES[0]);
  const [formTagsInput, setFormTagsInput] = useState('');
  const [formVisibility, setFormVisibility] = useState<KnowledgeVisibilityScope>('Clinical Staff Only');
  const [formBranchId, setFormBranchId] = useState<string>('all');
  const [formEffectiveDate, setFormEffectiveDate] = useState(todayYmd);
  const [formReviewDueDate, setFormReviewDueDate] = useState(addDaysYmd(todayYmd, 365));
  const [formReviewerUid, setFormReviewerUid] = useState('');
  const [formRelatedIds, setFormRelatedIds] = useState<string[]>([]);
  const [formSummary, setFormSummary] = useState('');
  const [formInstructions, setFormInstructions] = useState('');
  const [formChangeNote, setFormChangeNote] = useState('');
  const [isSavingDraft, setIsSavingDraft] = useState(false);

  // Detail Workflow Inline Inputs
  const [reviewCommentInput, setReviewCommentInput] = useState('');
  const [submissionNoteInput, setSubmissionNoteInput] = useState('');
  const [publishNoteInput, setPublishNoteInput] = useState('');
  const [publishEffectiveInput, setPublishEffectiveInput] = useState('');
  const [publishReviewDueInput, setPublishReviewDueInput] = useState('');
  const [newVersionRationale, setNewVersionRationale] = useState('');
  const [archiveReasonInput, setArchiveReasonInput] = useState('');
  const [reviewerPickUid, setReviewerPickUid] = useState('');
  const [attachmentNoteInput, setAttachmentNoteInput] = useState('');
  const [isWorkflowBusy, setIsWorkflowBusy] = useState(false);

  const authorizedBranches = useMemo(() => {
    if (!actor) return [];
    if (actor.role === 'Admin') return branches;
    const allowedIds = new Set<string>([
      ...(actor.branchId ? [actor.branchId] : []),
      ...(actor.branchIds || []),
    ]);
    return branches.filter((b) => allowedIds.has(b.id));
  }, [actor, branches]);

  const reviewerCandidates = useMemo(
    () =>
      staff.filter(
        (s) =>
          s.employmentStatus !== 'Inactive' &&
          (s.role === 'Admin' || s.role === 'Doctor')
      ),
    [staff]
  );

  const filteredDirectoryDocs = useMemo(
    () =>
      searchAndFilterKnowledgeDocs({
        docs: clinicalKnowledgeDocs,
        actor,
        query: searchQuery,
        documentType: filterType,
        status: filterStatus,
        department: filterDepartment,
        branchId: filterBranch,
        activeGuidanceOnly,
        referenceDateYmd: todayYmd,
      }),
    [
      clinicalKnowledgeDocs,
      actor,
      searchQuery,
      filterType,
      filterStatus,
      filterDepartment,
      filterBranch,
      activeGuidanceOnly,
      todayYmd,
    ]
  );

  const activeGuidanceDocs = useMemo(
    () => getActivePublishedGuidance(clinicalKnowledgeDocs, actor),
    [clinicalKnowledgeDocs, actor]
  );

  const reviewQueueDocs = useMemo(
    () =>
      clinicalKnowledgeDocs.filter(
        (d) => d.status === 'Under Review' || d.status === 'Approved'
      ),
    [clinicalKnowledgeDocs]
  );

  const overdueAndDueSoonDocs = useMemo(
    () =>
      clinicalKnowledgeDocs
        .filter((d) => d.status === 'Published')
        .map((d) => ({
          doc: d,
          due: getKnowledgeReviewDueState(d, todayYmd),
        }))
        .filter((item) => item.due.isOverdue || item.due.isDueSoon)
        .sort((a, b) => (a.due.daysUntilDue ?? 9999) - (b.due.daysUntilDue ?? 9999)),
    [clinicalKnowledgeDocs, todayYmd]
  );

  const selectedDoc = useMemo(
    () => clinicalKnowledgeDocs.find((d) => d.id === selectedDocId) || null,
    [clinicalKnowledgeDocs, selectedDocId]
  );

  const displayedVersion = useMemo(() => {
    if (!selectedDoc) return null;
    const targetV = viewedVersionNumber ?? selectedDoc.versionNumber;
    return (
      selectedDoc.versions.find((v) => v.versionNumber === targetV) ||
      selectedDoc.versions[selectedDoc.versions.length - 1] ||
      null
    );
  }, [selectedDoc, viewedVersionNumber]);

  const relatedDocsForSelected = useMemo(() => {
    if (!selectedDoc) return [];
    return resolveRelatedKnowledgeDocuments(selectedDoc, clinicalKnowledgeDocs, actor);
  }, [selectedDoc, clinicalKnowledgeDocs, actor]);

  if (!authorized || !actor) {
    return (
      <div className="max-w-lg mx-auto mt-12 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-xl p-8 text-center space-y-3">
        <ShieldAlert className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Clinical Knowledge Base Access Restricted
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Clinical protocols and standard operating procedures are accessible strictly to authorized clinic staff. Patient and financial accounting sessions do not have access.
        </p>
      </div>
    );
  }

  const canCreate = canActorCreateOrEditKnowledgeDraft(actor);
  const canApproveReject = canActorApproveOrRejectKnowledgeDoc(actor);
  const canPublish = canActorPublishKnowledgeDoc(actor);
  const canArchive = canActorArchiveKnowledgeDoc(actor);
  const canAssignReviewer = canActorAssignKnowledgeReviewer(actor);

  const openCreateModal = () => {
    setEditingDocId(null);
    setFormTitle('');
    setFormType('Clinical Protocol');
    setFormDepartment(KNOWLEDGE_DEPARTMENTS[0]);
    setFormCategory(KNOWLEDGE_CATEGORIES[0]);
    setFormTagsInput('');
    setFormVisibility(actor.role === 'Pharmacist' ? 'Pharmacy & Admin' : 'Clinical Staff Only');
    setFormBranchId(
      actor.role === 'Pharmacist'
        ? actor.branchId || authorizedBranches[0]?.id || 'branch-main'
        : 'all'
    );
    setFormEffectiveDate(todayYmd);
    setFormReviewDueDate(addDaysYmd(todayYmd, 365));
    setFormReviewerUid(reviewerCandidates[0]?.uid || '');
    setFormRelatedIds([]);
    setFormSummary('');
    setFormInstructions('');
    setFormChangeNote('');
    setIsEditorOpen(true);
  };

  const openEditModal = (doc: ClinicalKnowledgeDocument) => {
    setEditingDocId(doc.id);
    setFormTitle(doc.title);
    setFormType(doc.documentType);
    setFormDepartment(doc.department);
    setFormCategory(doc.category);
    setFormTagsInput(doc.tags.join(', '));
    setFormVisibility(doc.visibilityScope);
    setFormBranchId(doc.branchId);
    setFormEffectiveDate(doc.effectiveDate);
    setFormReviewDueDate(doc.reviewDueDate);
    setFormReviewerUid(doc.assignedReviewerUid || '');
    setFormRelatedIds(doc.relatedDocumentIds || []);
    setFormSummary(doc.summary);
    setFormInstructions(doc.instructions);
    setFormChangeNote('');
    setIsEditorOpen(true);
  };

  const openDocumentDetail = (doc: ClinicalKnowledgeDocument) => {
    setSelectedDocId(doc.id);
    setViewedVersionNumber(doc.versionNumber);
    setReviewCommentInput('');
    setSubmissionNoteInput('');
    setPublishNoteInput('');
    setPublishEffectiveInput(doc.effectiveDate);
    setPublishReviewDueInput(doc.reviewDueDate);
    setNewVersionRationale('');
    setArchiveReasonInput('');
    setReviewerPickUid(doc.assignedReviewerUid || reviewerCandidates[0]?.uid || '');
    setAttachmentNoteInput('');
  };

  const handleSaveDraftSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingDraft(true);
    setFeedbackNotice(null);
    try {
      const parsedTags = formTagsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      if (editingDocId) {
        const updated = await updateKnowledgeDraft({
          documentId: editingDocId,
          title: formTitle,
          documentType: formType,
          department: formDepartment,
          category: formCategory,
          tags: parsedTags,
          summary: formSummary,
          instructions: formInstructions,
          visibilityScope: formVisibility,
          effectiveDate: formEffectiveDate,
          reviewDueDate: formReviewDueDate,
          relatedDocumentIds: formRelatedIds,
          changeNote: formChangeNote || undefined,
        });
        setIsEditorOpen(false);
        openDocumentDetail(updated);
        setFeedbackNotice({
          type: 'success',
          message: `Updated Draft ${updated.documentCode} (v${updated.versionNumber}).`,
        });
      } else {
        const created = await createKnowledgeDraft({
          title: formTitle,
          documentType: formType,
          department: formDepartment,
          category: formCategory,
          tags: parsedTags,
          summary: formSummary,
          instructions: formInstructions,
          branchId: formBranchId,
          visibilityScope: formVisibility,
          effectiveDate: formEffectiveDate,
          reviewDueDate: formReviewDueDate,
          assignedReviewerUid: formReviewerUid || undefined,
          relatedDocumentIds: formRelatedIds,
        });
        setIsEditorOpen(false);
        openDocumentDetail(created);
        setFeedbackNotice({
          type: 'success',
          message: `Created Draft ${created.documentCode} (${created.documentType}).`,
        });
      }
    } catch (err: unknown) {
      setFeedbackNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to save protocol/SOP draft.',
      });
    } finally {
      setIsSavingDraft(false);
    }
  };

  const runWorkflowAction = async (fn: () => Promise<void>, successMessage: string) => {
    setIsWorkflowBusy(true);
    setFeedbackNotice(null);
    try {
      await fn();
      setFeedbackNotice({ type: 'success', message: successMessage });
    } catch (err: unknown) {
      setFeedbackNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Action failed.',
      });
    } finally {
      setIsWorkflowBusy(false);
    }
  };

  const handleFileAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedDoc) return;
    await runWorkflowAction(async () => {
      const updated = await attachKnowledgeFile({
        documentId: selectedDoc.id,
        file,
        notes: attachmentNoteInput || undefined,
      });
      setAttachmentNoteInput('');
      setViewedVersionNumber(updated.versionNumber);
    }, `Attached private reference file "${file.name}".`);
  };

  const handleAttachmentDownload = async (attachmentId: string) => {
    if (!selectedDoc) return;
    await runWorkflowAction(async () => {
      const res = await downloadKnowledgeFile({
        documentId: selectedDoc.id,
        attachmentId,
      });
      const blob = new Blob([new Uint8Array(res.bytes)], {
        type: res.mimeType || 'application/octet-stream',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = res.sanitizedFilename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 'Attachment integrity verified via SHA-256 and downloaded.');
  };

  const formatBranchLabel = (branchId: string) => {
    if (branchId === 'all') return 'All Branches (Clinic-Wide)';
    const matched = branches.find((b) => b.id === branchId);
    return matched ? `${matched.code} · ${matched.name}` : branchId;
  };

  const renderDueBadge = (doc: ClinicalKnowledgeDocument) => {
    const due = getKnowledgeReviewDueState(doc, todayYmd);
    if (doc.status !== 'Published') {
      return (
        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {doc.reviewDueDate}
        </span>
      );
    }
    if (due.isOverdue) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-medium bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800 font-mono tabular-nums">
          <AlertTriangle className="w-3 h-3" />
          Overdue ({Math.abs(due.daysUntilDue || 0)}d) · {doc.reviewDueDate}
        </span>
      );
    }
    if (due.isDueSoon) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-medium bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800 font-mono tabular-nums">
          <Clock className="w-3 h-3" />
          Due in {due.daysUntilDue}d · {doc.reviewDueDate}
        </span>
      );
    }
    return (
      <span className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
        Current · {doc.reviewDueDate}
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <BookOpenCheck className="w-5 h-5 text-teal-600 dark:text-teal-400" />
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              {kb.title}
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-3xl">
            {kb.subtitle}
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
          >
            <FilePlus2 className="w-4 h-4" />
            {kb.newDocumentBtn}
          </button>
        )}
      </div>

      {/* Clinical Safety & Non-Autonomous Boundary Notice */}
      <div className="p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-amber-950 dark:text-amber-200">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <span>{CLINICAL_KB_SAFETY_DISCLAIMER}</span>
        </div>
        <span className="text-[11px] font-mono text-amber-800 dark:text-amber-300 shrink-0">
          {knowledgeStorageStatus.mode === 'demo_memory'
            ? 'Private Demo Store'
            : knowledgeStorageStatus.mode === 'live_r2_presigned'
            ? 'R2 Private Signed Store'
            : 'Metadata Store (R2 Unconfigured)'}
        </span>
      </div>

      {feedbackNotice && (
        <div
          className={`p-3 rounded-xl border flex items-center justify-between text-xs ${
            feedbackNotice.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{feedbackNotice.message}</span>
          <button
            type="button"
            onClick={() => setFeedbackNotice(null)}
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 dark:border-slate-800 pb-2">
        {(
          [
            { id: 'overview', label: kb.overviewTab },
            { id: 'directory', label: `${kb.directoryTab} (${clinicalKnowledgeDocs.length})` },
            { id: 'reviewQueue', label: `${kb.reviewQueueTab} (${reviewQueueDocs.length})` },
            { id: 'overdue', label: `${kb.overdueTab} (${overdueAndDueSoonDocs.length})` },
          ] as { id: KbTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-slate-900 text-white dark:bg-teal-600 dark:text-white'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              {
                label: 'Published Active',
                value: knowledgeBaseSummary.publishedCount,
                sub: `${knowledgeBaseSummary.protocolsPublishedCount} Protocols · ${knowledgeBaseSummary.sopsPublishedCount} SOPs`,
                tone: 'text-emerald-700 dark:text-emerald-400',
              },
              {
                label: 'Under Review',
                value: knowledgeBaseSummary.underReviewCount,
                sub: 'Awaiting Doctor/Admin',
                tone: 'text-amber-700 dark:text-amber-400',
              },
              {
                label: 'Approved (Unpublished)',
                value: knowledgeBaseSummary.approvedPendingPublishCount,
                sub: 'Ready for release',
                tone: 'text-sky-700 dark:text-sky-400',
              },
              {
                label: 'Working Drafts',
                value: knowledgeBaseSummary.draftCount,
                sub: 'Not active guidance',
                tone: 'text-slate-800 dark:text-slate-200',
              },
              {
                label: 'Overdue Reviews',
                value: knowledgeBaseSummary.overdueReviewCount,
                sub: 'Past review due date',
                tone:
                  knowledgeBaseSummary.overdueReviewCount > 0
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-slate-600 dark:text-slate-400',
              },
              {
                label: 'Due Within 30 Days',
                value: knowledgeBaseSummary.dueSoonReviewCount,
                sub: 'Upcoming renewals',
                tone: 'text-amber-700 dark:text-amber-400',
              },
            ].map((card) => (
              <div
                key={card.label}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5"
              >
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {card.label}
                </div>
                <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${card.tone}`}>
                  {card.value}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                  {card.sub}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Active Published Guidance */}
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Active Published Reference Guidance ({activeGuidanceDocs.length})
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Only Verified & Published documents appear here. Drafts, Rejected, and Archived files are excluded.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveGuidanceOnly(true);
                    setActiveTab('directory');
                  }}
                  className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  Open Directory
                </button>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {activeGuidanceDocs.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No Published protocols or SOPs match your branch and role visibility scope.
                  </div>
                ) : (
                  activeGuidanceDocs.map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => openDocumentDetail(doc)}
                      className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                            {doc.documentCode}
                          </span>
                          <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {doc.title}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {doc.documentType} · {doc.department} · v{doc.versionNumber} · {doc.visibilityScope}
                        </div>
                      </div>
                      <div className="shrink-0">{renderDueBadge(doc)}</div>
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* Department Breakdown & Private Storage Policy */}
            <div className="space-y-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Department Organization
                </h2>
                {knowledgeBaseSummary.departmentBreakdown.length === 0 ? (
                  <p className="text-xs text-slate-500">No active documents available.</p>
                ) : (
                  <div className="space-y-2">
                    {knowledgeBaseSummary.departmentBreakdown.map((item) => (
                      <button
                        key={item.department}
                        type="button"
                        onClick={() => {
                          setFilterDepartment(item.department);
                          setActiveTab('directory');
                        }}
                        className="w-full flex items-center justify-between text-xs py-1.5 px-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                      >
                        <span className="text-slate-700 dark:text-slate-300 truncate">
                          {item.department}
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                          {item.count}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <Lock className="w-4 h-4 text-teal-600" />
                  Private Attachment Governance
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  {knowledgeStorageStatus.honestLimitationNotice}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DIRECTORY */}
      {activeTab === 'directory' && (
        <div className="space-y-4">
          {/* Filter Controls */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <div className="lg:col-span-2 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={kb.searchPlaceholder}
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value as KnowledgeDocumentType | 'ALL')}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
              >
                <option value="ALL">All Document Types</option>
                {KNOWLEDGE_DOCUMENT_TYPES.map((tp) => (
                  <option key={tp} value={tp}>
                    {tp}
                  </option>
                ))}
              </select>

              <select
                value={filterStatus}
                onChange={(e) =>
                  setFilterStatus(e.target.value as KnowledgeDocumentStatus | 'ALL' | 'OVERDUE')
                }
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
              >
                <option value="ALL">All Lifecycle Statuses</option>
                {KNOWLEDGE_DOCUMENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
                <option value="OVERDUE">Published · Overdue Review</option>
              </select>

              <select
                value={filterDepartment}
                onChange={(e) => setFilterDepartment(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
              >
                <option value="ALL">All Departments</option>
                {KNOWLEDGE_DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={filterBranch}
                  onChange={(e) => setFilterBranch(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                >
                  <option value="ALL">All Authorized Branches</option>
                  {authorizedBranches.map((br) => (
                    <option key={br.id} value={br.id}>
                      {br.code} · {br.name}
                    </option>
                  ))}
                </select>

                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeGuidanceOnly}
                    onChange={(e) => setActiveGuidanceOnly(e.target.checked)}
                    className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                  />
                  {kb.publishedGuidanceOnly}
                </label>
              </div>

              {(searchQuery ||
                filterType !== 'ALL' ||
                filterStatus !== 'ALL' ||
                filterDepartment !== 'ALL' ||
                filterBranch !== 'ALL' ||
                activeGuidanceOnly) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setFilterType('ALL');
                    setFilterStatus('ALL');
                    setFilterDepartment('ALL');
                    setFilterBranch('ALL');
                    setActiveGuidanceOnly(false);
                  }}
                  className="text-xs text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>

          {/* Directory Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-3.5">Code / Document</th>
                    <th className="py-2.5 px-3.5">Department & Category</th>
                    <th className="py-2.5 px-3.5">Version</th>
                    <th className="py-2.5 px-3.5">Status</th>
                    <th className="py-2.5 px-3.5">Review Schedule</th>
                    <th className="py-2.5 px-3.5">Owner / Scope</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {filteredDirectoryDocs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        No protocols or SOPs match your current filters.
                      </td>
                    </tr>
                  ) : (
                    filteredDirectoryDocs.map((doc) => (
                      <tr
                        key={doc.id}
                        onClick={() => openDocumentDetail(doc)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-3.5 max-w-sm">
                          <div className="font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                            {doc.documentCode} · {doc.documentType}
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                            {doc.title}
                          </div>
                          {doc.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {doc.tags.slice(0, 4).map((tg) => (
                                <span
                                  key={tg}
                                  className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] text-slate-600 dark:text-slate-400"
                                >
                                  #{tg}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3.5">
                          <div className="font-medium text-slate-800 dark:text-slate-200">
                            {doc.department}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {doc.category}
                          </div>
                        </td>
                        <td className="py-3 px-3.5 font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                          v{doc.versionNumber}
                        </td>
                        <td className="py-3 px-3.5">
                          <span
                            className={`inline-block px-2 py-0.5 rounded border text-[11px] font-medium ${STATUS_BADGE_MAP[doc.status]}`}
                          >
                            {doc.status}
                          </span>
                        </td>
                        <td className="py-3 px-3.5">{renderDueBadge(doc)}</td>
                        <td className="py-3 px-3.5">
                          <div className="text-slate-800 dark:text-slate-200">{doc.ownerName}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {doc.branchId === 'all' ? 'All Branches' : doc.branchId} · {doc.visibilityScope}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: REVIEW & APPROVAL QUEUE */}
      {activeTab === 'reviewQueue' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {kb.reviewQueueTab} ({reviewQueueDocs.length})
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Only authorized Doctor and Admin roles can approve, reject, or publish verified versions.
            </p>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {reviewQueueDocs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No documents currently pending review or publication.
              </div>
            ) : (
              reviewQueueDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                        {doc.documentCode}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded border text-[11px] font-medium ${STATUS_BADGE_MAP[doc.status]}`}
                      >
                        {doc.status}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        v{doc.versionNumber}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                      {doc.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Owner: {doc.ownerName} ({doc.ownerRole}) · Reviewer:{' '}
                      {doc.assignedReviewerName || 'Unassigned'} · {doc.department}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openDocumentDetail(doc)}
                    className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    Inspect & Review
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: DUE & OVERDUE REVIEWS */}
      {activeTab === 'overdue' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {kb.overdueTab} ({overdueAndDueSoonDocs.length})
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Calculated directly against stored review-due dates ({todayYmd}). Start a new draft revision to renew without overwriting published history.
            </p>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {overdueAndDueSoonDocs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                All published protocols and SOPs are within their current review window.
              </div>
            ) : (
              overdueAndDueSoonDocs.map(({ doc, due }) => (
                <div
                  key={doc.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                        {doc.documentCode}
                      </span>
                      {due.isOverdue ? (
                        <span className="px-2 py-0.5 rounded border text-[11px] font-medium bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800">
                          Review Overdue ({Math.abs(due.daysUntilDue || 0)} days past due)
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded border text-[11px] font-medium bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800">
                          Review Due Soon ({due.daysUntilDue} days remaining)
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                      {doc.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Effective: {doc.effectiveDate} · Review Due: {doc.reviewDueDate} · Owner: {doc.ownerName}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openDocumentDetail(doc)}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer shrink-0"
                  >
                    Open for Renewal
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* CREATE / EDIT DRAFT MODAL */}
      {isEditorOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {editingDocId ? 'Edit Knowledge Base Draft' : 'Create Clinical Protocol / SOP Draft'}
              </h2>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDraftSubmit} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Document Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="e.g., Pediatric Fever Triage & Red-Flag Escalation Protocol"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Document Type *
                  </label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as KnowledgeDocumentType)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    {KNOWLEDGE_DOCUMENT_TYPES.map((tp) => (
                      <option key={tp} value={tp}>
                        {tp}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Visibility Scope *
                  </label>
                  <select
                    value={formVisibility}
                    onChange={(e) => setFormVisibility(e.target.value as KnowledgeVisibilityScope)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    {KNOWLEDGE_VISIBILITY_SCOPES.map((vs) => (
                      <option key={vs} value={vs}>
                        {vs}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Department *
                  </label>
                  <select
                    value={formDepartment}
                    onChange={(e) => setFormDepartment(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    {KNOWLEDGE_DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Category *
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    {KNOWLEDGE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                {!editingDocId && (
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Branch Scope *
                    </label>
                    <select
                      value={formBranchId}
                      onChange={(e) => setFormBranchId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    >
                      {actor.role !== 'Pharmacist' && (
                        <option value="all">All Clinic Branches (Clinic-Wide)</option>
                      )}
                      {authorizedBranches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code} · {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {!editingDocId && (
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Assigned Clinical Reviewer
                    </label>
                    <select
                      value={formReviewerUid}
                      onChange={(e) => setFormReviewerUid(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    >
                      <option value="">Assign later</option>
                      {reviewerCandidates.map((r) => (
                        <option key={r.uid || r.id} value={r.uid || r.id}>
                          {r.name} ({r.role})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {kb.effectiveDate} *
                  </label>
                  <input
                    type="date"
                    required
                    value={formEffectiveDate}
                    onChange={(e) => setFormEffectiveDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {kb.reviewDueDate} *
                  </label>
                  <input
                    type="date"
                    required
                    value={formReviewDueDate}
                    onChange={(e) => setFormReviewDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Searchable Tags (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={formTagsInput}
                    onChange={(e) => setFormTagsInput(e.target.value)}
                    placeholder="triage, fever, emergency, opd"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Summary *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={formSummary}
                    onChange={(e) => setFormSummary(e.target.value)}
                    placeholder="Concise scope & clinical/operational intent (reference only)..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Step-by-Step Instructions *
                  </label>
                  <textarea
                    rows={6}
                    required
                    value={formInstructions}
                    onChange={(e) => setFormInstructions(e.target.value)}
                    placeholder="1. Step one...\n2. Escalation rule..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                  />
                </div>

                {editingDocId && (
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Revision Change Note
                    </label>
                    <input
                      type="text"
                      value={formChangeNote}
                      onChange={(e) => setFormChangeNote(e.target.value)}
                      placeholder="Summarize what changed in this draft..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                )}

                {clinicalKnowledgeDocs.filter(
                  (d) => d.id !== editingDocId && d.status !== 'Archived' && d.status !== 'Rejected'
                ).length > 0 && (
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Related Protocols / SOPs
                    </label>
                    <div className="max-h-28 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg p-2 space-y-1">
                      {clinicalKnowledgeDocs
                        .filter(
                          (d) =>
                            d.id !== editingDocId &&
                            d.status !== 'Archived' &&
                            d.status !== 'Rejected'
                        )
                        .map((cand) => (
                          <label
                            key={cand.id}
                            className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={formRelatedIds.includes(cand.id)}
                              onChange={(e) => {
                                setFormRelatedIds((prev) =>
                                  e.target.checked
                                    ? [...prev, cand.id]
                                    : prev.filter((id) => id !== cand.id)
                                );
                              }}
                              className="rounded border-slate-300 text-teal-600"
                            />
                            <span className="font-mono text-[11px]">{cand.documentCode}</span>
                            <span className="truncate">{cand.title}</span>
                          </label>
                        ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsEditorOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingDraft}
                  className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {isSavingDraft ? 'Saving...' : editingDocId ? 'Save Draft Updates' : 'Save New Draft'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DOCUMENT DETAIL & WORKFLOW MODAL */}
      {selectedDoc && displayedVersion && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-4xl max-h-[92vh] overflow-y-auto shadow-2xl">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-teal-700 dark:text-teal-400">
                    {selectedDoc.documentCode}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${STATUS_BADGE_MAP[selectedDoc.status]}`}
                  >
                    {selectedDoc.status}
                  </span>
                  <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
                    Current: v{selectedDoc.versionNumber}
                  </span>
                  {renderDueBadge(selectedDoc)}
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-1.5">
                  {displayedVersion.title}
                </h2>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {displayedVersion.documentType} · {displayedVersion.department} ·{' '}
                  {displayedVersion.category} · {formatBranchLabel(selectedDoc.branchId)} ·{' '}
                  {selectedDoc.visibilityScope}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDocId(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5 text-xs">
              {/* Active vs Non-Active Guidance Notice */}
              {selectedDoc.status !== 'Published' && (
                <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    Status is <strong>{selectedDoc.status}</strong> — this document is{' '}
                    <strong>not active clinic guidance</strong> until approved and formally published.
                  </span>
                </div>
              )}

              {displayedVersion.versionNumber !== selectedDoc.versionNumber && (
                <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-sky-900 dark:text-sky-200 flex items-center justify-between">
                  <span>
                    Viewing historical snapshot <strong>v{displayedVersion.versionNumber}</strong> (read-only).
                  </span>
                  <button
                    type="button"
                    onClick={() => setViewedVersionNumber(selectedDoc.versionNumber)}
                    className="font-semibold underline cursor-pointer"
                  >
                    Return to Current v{selectedDoc.versionNumber}
                  </button>
                </div>
              )}

              {/* Clinical Safety Boundary Banner */}
              <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800 text-amber-950 dark:text-amber-200 text-[11px]">
                {CLINICAL_KB_SAFETY_DISCLAIMER}
              </div>

              {/* Metadata Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
                <div>
                  <div className="text-[10px] uppercase text-slate-500">Document Owner</div>
                  <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                    {selectedDoc.ownerName}
                  </div>
                  <div className="text-[11px] text-slate-500">{selectedDoc.ownerRole}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-500">Assigned Reviewer</div>
                  <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                    {selectedDoc.assignedReviewerName || 'Not assigned'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {selectedDoc.assignedReviewerRole || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-500">{kb.effectiveDate}</div>
                  <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
                    {displayedVersion.effectiveDate}
                  </div>
                  {displayedVersion.approvedByName && (
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                      Approved: {displayedVersion.approvedByName}
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-500">{kb.reviewDueDate}</div>
                  <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
                    {displayedVersion.reviewDueDate}
                  </div>
                  {displayedVersion.publishedByName && (
                    <div className="text-[11px] text-sky-700 dark:text-sky-400">
                      Published: {displayedVersion.publishedByName}
                    </div>
                  )}
                </div>
              </div>

              {/* Document Content */}
              <div className="space-y-3">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                    Clinical / Operational Summary
                  </h3>
                  <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
                    {displayedVersion.summary}
                  </p>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                    Step-by-Step Instructions
                  </h3>
                  <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                    {displayedVersion.instructions}
                  </pre>
                </div>

                {displayedVersion.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {displayedVersion.tags.map((tg) => (
                      <span
                        key={tg}
                        className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-600 dark:text-slate-300"
                      >
                        #{tg}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Version History Selector */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <GitBranch className="w-3.5 h-3.5 text-teal-600" />
                    {kb.versionHistory} ({selectedDoc.versions.length})
                  </h3>
                </div>
                <div className="flex flex-wrap gap-2">
                  {selectedDoc.versions.map((ver) => (
                    <button
                      key={ver.versionNumber}
                      type="button"
                      onClick={() => setViewedVersionNumber(ver.versionNumber)}
                      className={`px-3 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        displayedVersion.versionNumber === ver.versionNumber
                          ? 'bg-teal-600 text-white border-teal-600'
                          : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-teal-500'
                      }`}
                    >
                      <div className="font-mono font-bold text-[11px]">
                        v{ver.versionNumber} · {ver.status}
                      </div>
                      <div className="text-[10px] opacity-85 truncate max-w-44">
                        {ver.changeNote}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Related Protocols & SOPs */}
              {relatedDocsForSelected.length > 0 && (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-teal-600" />
                    {kb.relatedDocs}
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {relatedDocsForSelected.map((rel) => (
                      <button
                        key={rel.id}
                        type="button"
                        onClick={() => openDocumentDetail(rel)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-teal-500 text-xs text-slate-800 dark:text-slate-200 flex items-center gap-2 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-teal-600" />
                        <span className="font-mono font-semibold">{rel.documentCode}</span>
                        <span>{rel.title}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Private Reference Attachments */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-teal-600" />
                    {kb.attachments} ({selectedDoc.attachments.length})
                  </h3>

                  {canActorCreateOrEditKnowledgeDraft(actor, selectedDoc) &&
                    (selectedDoc.status === 'Draft' || selectedDoc.status === 'Rejected') && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={attachmentNoteInput}
                          onChange={(e) => setAttachmentNoteInput(e.target.value)}
                          placeholder="Optional file note..."
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                        />
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          Attach PDF / Image
                          <input
                            type="file"
                            accept=".pdf,.png,.jpg,.jpeg,.webp"
                            onChange={handleFileAttach}
                            className="hidden"
                          />
                        </label>
                      </div>
                    )}
                </div>

                {selectedDoc.attachments.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No private reference files attached. Only Draft or Rejected versions accept new attachments to preserve approved records.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedDoc.attachments.map((att) => (
                      <div
                        key={att.id}
                        className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white truncate">
                            {att.sanitizedFilename}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono truncate">
                            Key: {att.storageObjectKey} · {(att.sizeBytes / 1024).toFixed(1)} KB ·{' '}
                            {att.storageModeUsed} · SHA-256: {att.sha256Checksum.slice(0, 14)}...
                          </div>
                        </div>
                        {att.storageModeUsed === 'metadata_only' ? (
                          <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium shrink-0">
                            Metadata & Checksum Verified (R2 Unconfigured)
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleAttachmentDownload(att.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer shrink-0"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Verified Download
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Governance Workflow Actions */}
              {selectedDoc.status !== 'Archived' && (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4 bg-slate-50/70 dark:bg-slate-950/40">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                    Lifecycle & Governance Controls
                  </h3>

                  {/* Draft / Rejected Editing & Submission */}
                  {canActorCreateOrEditKnowledgeDraft(actor, selectedDoc) &&
                    (selectedDoc.status === 'Draft' || selectedDoc.status === 'Rejected') && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(selectedDoc)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit Draft v{selectedDoc.versionNumber}
                        </button>

                        <input
                          type="text"
                          value={submissionNoteInput}
                          onChange={(e) => setSubmissionNoteInput(e.target.value)}
                          placeholder="Optional submission note..."
                          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs flex-1 min-w-44"
                        />

                        <button
                          type="button"
                          disabled={isWorkflowBusy}
                          onClick={() =>
                            void runWorkflowAction(async () => {
                              await submitKnowledgeForReview({
                                documentId: selectedDoc.id,
                                assignedReviewerUid: reviewerPickUid || undefined,
                                submissionNote: submissionNoteInput || undefined,
                              });
                              setSubmissionNoteInput('');
                            }, `${selectedDoc.documentCode} submitted for review.`)
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {kb.submitReview}
                        </button>
                      </div>
                    )}

                  {/* Assign Reviewer (Admin / Doctor) */}
                  {canAssignReviewer && (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={reviewerPickUid}
                        onChange={(e) => setReviewerPickUid(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      >
                        <option value="">Select Doctor / Admin reviewer...</option>
                        {reviewerCandidates.map((r) => (
                          <option key={r.uid || r.id} value={r.uid || r.id}>
                            {r.name} ({r.role})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!reviewerPickUid || isWorkflowBusy}
                        onClick={() =>
                          void runWorkflowAction(async () => {
                            await assignKnowledgeDocReviewer({
                              documentId: selectedDoc.id,
                              reviewerUid: reviewerPickUid,
                            });
                          }, 'Reviewer assignment saved.')
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Assign Reviewer
                      </button>
                    </div>
                  )}

                  {/* Review Decisions (Doctor / Admin when Under Review) */}
                  {canApproveReject && selectedDoc.status === 'Under Review' && (
                    <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <input
                        type="text"
                        value={reviewCommentInput}
                        onChange={(e) => setReviewCommentInput(e.target.value)}
                        placeholder="Mandatory review comments / clinical governance verification note (min 4 chars)..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={isWorkflowBusy}
                          onClick={() =>
                            void runWorkflowAction(async () => {
                              await reviewKnowledgeDoc({
                                documentId: selectedDoc.id,
                                decision: 'Approved',
                                comments: reviewCommentInput,
                              });
                              setReviewCommentInput('');
                            }, `${selectedDoc.documentCode} approved.`)
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {kb.approveDoc}
                        </button>
                        <button
                          type="button"
                          disabled={isWorkflowBusy}
                          onClick={() =>
                            void runWorkflowAction(async () => {
                              await reviewKnowledgeDoc({
                                documentId: selectedDoc.id,
                                decision: 'Changes Requested',
                                comments: reviewCommentInput,
                              });
                              setReviewCommentInput('');
                            }, `Returned ${selectedDoc.documentCode} to Draft for changes.`)
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {kb.requestChanges}
                        </button>
                        <button
                          type="button"
                          disabled={isWorkflowBusy}
                          onClick={() =>
                            void runWorkflowAction(async () => {
                              await reviewKnowledgeDoc({
                                documentId: selectedDoc.id,
                                decision: 'Rejected',
                                comments: reviewCommentInput,
                              });
                              setReviewCommentInput('');
                            }, `Rejected ${selectedDoc.documentCode}.`)
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          {kb.rejectDoc}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Publish (Doctor / Admin when Approved) */}
                  {canPublish && selectedDoc.status === 'Approved' && (
                    <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="date"
                          value={publishEffectiveInput}
                          onChange={(e) => setPublishEffectiveInput(e.target.value)}
                          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                        />
                        <input
                          type="date"
                          value={publishReviewDueInput}
                          onChange={(e) => setPublishReviewDueInput(e.target.value)}
                          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                        />
                        <input
                          type="text"
                          value={publishNoteInput}
                          onChange={(e) => setPublishNoteInput(e.target.value)}
                          placeholder="Optional publication note..."
                          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={isWorkflowBusy}
                        onClick={() =>
                          void runWorkflowAction(async () => {
                            await publishKnowledgeDoc({
                              documentId: selectedDoc.id,
                              effectiveDate: publishEffectiveInput || undefined,
                              reviewDueDate: publishReviewDueInput || undefined,
                              publishNote: publishNoteInput || undefined,
                            });
                            setPublishNoteInput('');
                          }, `Published ${selectedDoc.documentCode} v${selectedDoc.versionNumber} as active reference guidance.`)
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        {kb.publishDoc}
                      </button>
                    </div>
                  )}

                  {/* Start New Version Without Overwriting History */}
                  {canActorCreateOrEditKnowledgeDraft(actor, selectedDoc) &&
                    (selectedDoc.status === 'Published' ||
                      selectedDoc.status === 'Approved' ||
                      selectedDoc.status === 'Rejected') && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                        <input
                          type="text"
                          value={newVersionRationale}
                          onChange={(e) => setNewVersionRationale(e.target.value)}
                          placeholder="Revision rationale for v(n+1) (min 4 chars)..."
                          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 flex-1 min-w-48"
                        />
                        <button
                          type="button"
                          disabled={isWorkflowBusy}
                          onClick={() =>
                            void runWorkflowAction(async () => {
                              const updated = await startKnowledgeNewVersion({
                                documentId: selectedDoc.id,
                                changeNote: newVersionRationale,
                              });
                              setNewVersionRationale('');
                              setViewedVersionNumber(updated.versionNumber);
                            }, `Created Draft v${selectedDoc.versionNumber + 1} preserving previous version history.`)
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-teal-600 text-teal-700 dark:text-teal-300 font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          {kb.newVersionDraft}
                        </button>
                      </div>
                    )}

                  {/* Archive Obsolete Document */}
                  {canArchive && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <input
                        type="text"
                        value={archiveReasonInput}
                        onChange={(e) => setArchiveReasonInput(e.target.value)}
                        placeholder="Mandatory archive reason (min 4 chars)..."
                        className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 flex-1 min-w-48"
                      />
                      <button
                        type="button"
                        disabled={isWorkflowBusy}
                        onClick={() =>
                          void runWorkflowAction(async () => {
                            await archiveKnowledgeDoc({
                              documentId: selectedDoc.id,
                              archiveReason: archiveReasonInput,
                            });
                            setArchiveReasonInput('');
                          }, `Archived ${selectedDoc.documentCode}.`)
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        {kb.archiveDoc}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Review Log & Append-Only Audit Trail */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                    Review History ({selectedDoc.reviews.length})
                  </h3>
                  {selectedDoc.reviews.length === 0 ? (
                    <p className="text-xs text-slate-500">No formal review decisions recorded yet.</p>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {selectedDoc.reviews.map((rev) => (
                        <div
                          key={rev.id}
                          className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                        >
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              v{rev.versionNumber} · {rev.decision}
                            </span>
                            <span className="font-mono text-slate-500">
                              {rev.reviewedAt.slice(0, 10)}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-700 dark:text-slate-300 mt-1">
                            {rev.comments}
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            {rev.reviewerName} ({rev.reviewerRole})
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-teal-600" />
                    {kb.auditTrail} ({selectedDoc.auditHistory.length})
                  </h3>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {selectedDoc.auditHistory.map((aud) => (
                      <div
                        key={aud.id}
                        className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                            {aud.action} · v{aud.versionNumber}
                          </span>
                          <span className="font-mono text-slate-500">
                            {aud.timestamp.slice(0, 16).replace('T', ' ')}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-700 dark:text-slate-300 mt-0.5">
                          {aud.details}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {aud.actorName} ({aud.actorRole})
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
