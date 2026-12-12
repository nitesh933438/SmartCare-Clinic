/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import {
  EducationContentCategory,
  EducationContentStatus,
  EducationContentType,
  PatientEducationResourceRecord,
  PreventiveCareProgrammeRecord,
  PreventiveProgrammeCategory,
} from '../types/clinic';
import {
  canAccessPatientEducationModule,
  canAuthorEducationDraft,
  canDoctorApproveEducation,
  canExportEducationAnalytics,
  canManagePreventiveProgrammes,
  canPublishOrArchiveEducation,
  canShareEducationResource,
  EDUCATION_CONTENT_CATEGORIES,
  EDUCATION_CONTENT_TYPES,
  getEducationReviewDueState,
  PATIENT_EDUCATION_DISCLOSURES,
  PatientEducationActor,
  PREVENTIVE_PROGRAMME_CATEGORIES,
  resolveLocalizedEducationFields,
} from '../lib/patientEducation';
import {
  evaluatePatientCommunicationEligibility,
  normalizePatientCommunicationPreferences,
} from '../lib/communicationConsent';
import { triggerCsvDownload } from '../lib/reportExporter';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  Globe,
  History,
  Info,
  Loader2,
  Lock,
  MessageSquare,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';

type EducationPageTab =
  | 'overview'
  | 'library'
  | 'programmes'
  | 'sharing'
  | 'feedback';

export const PatientEducationPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { t, language } = useLanguage();
  const {
    branches,
    patients,
    followUps,
    staff,
    patientConsents,
    patientCommPreferencesList,
    rolePermissions,
    activeBranchId,
    patientEducationResources,
    patientEducationShares,
    patientEducationBookmarks,
    patientEducationFeedback,
    preventiveCareProgrammes,
    preventiveCareParticipations,
    preventiveCareReminders,
    getClinicToday,
    formatDate,
    formatDateTime,
    createEducationResourceDraft,
    editEducationResourceDraft,
    submitEducationResourceForReview,
    approvePatientEducationResource,
    requestEducationResourceRevision,
    publishPatientEducationResource,
    archivePatientEducationResource,
    startEducationResourceNewVersion,
    shareEducationGuideWithPatient,
    revokePatientEducationShare,
    createPreventiveCareProgramme,
    transitionPreventiveCareProgrammeStatus,
    sendConsentAwarePreventiveReminder,
    dispatchEducationReviewDueNotifications,
    getPatientEducationAnalyticsSummary,
    exportPatientEducationAnalyticsCsv,
  } = useData();

  const todayIso = getClinicToday();

  const actor: PatientEducationActor | null = useMemo(() => {
    if (!currentUser) return null;
    return {
      uid: currentUser.uid || currentUser.id,
      name: currentUser.name,
      role: currentUser.role,
      status: currentUser.status,
      branchId: currentUser.branchId,
      branchIds: currentUser.branchIds,
    };
  }, [currentUser]);

  const hasAccess = canAccessPatientEducationModule(actor, rolePermissions);
  const isDoctor = canDoctorApproveEducation(actor, rolePermissions);
  const canPublishArchive = canPublishOrArchiveEducation(actor, rolePermissions);
  const canManageProgrammes = canManagePreventiveProgrammes(actor, rolePermissions);
  const canExportCsv = canExportEducationAnalytics(actor, rolePermissions);
  const canShareAny = canShareEducationResource(actor, null, rolePermissions);
  const canAuthorAny =
    canAuthorEducationDraft(actor, 'Preventive Health', undefined, rolePermissions) ||
    canAuthorEducationDraft(actor, 'Medicine Safety Education', undefined, rolePermissions);

  const [activeTab, setActiveTab] = useState<EducationPageTab>('overview');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [previewLang, setPreviewLang] = useState<'en' | 'hi'>(language === 'hi' ? 'hi' : 'en');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Content Library filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<EducationContentCategory | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<EducationContentStatus | 'all'>('all');
  const [dueOnlyFilter, setDueOnlyFilter] = useState<boolean>(false);

  // Reader / Version History / Audit Drawer
  const [inspectResource, setInspectResource] = useState<PatientEducationResourceRecord | null>(null);

  // Create / Edit Bilingual Resource Modal
  const [editorMode, setEditorMode] = useState<'create' | 'edit' | null>(null);
  const [editingTarget, setEditingTarget] = useState<PatientEducationResourceRecord | null>(null);
  const [formContentType, setFormContentType] = useState<EducationContentType>('Preventive Guide');
  const [formCategory, setFormCategory] = useState<EducationContentCategory>(
    currentUser?.role === 'Pharmacist' ? 'Medicine Safety Education' : 'Preventive Health'
  );
  const [formTopicsText, setFormTopicsText] = useState('');
  const [formTitleEn, setFormTitleEn] = useState('');
  const [formTitleHi, setFormTitleHi] = useState('');
  const [formSummaryEn, setFormSummaryEn] = useState('');
  const [formSummaryHi, setFormSummaryHi] = useState('');
  const [formContentEn, setFormContentEn] = useState('');
  const [formContentHi, setFormContentHi] = useState('');
  const [formAgeGuidance, setFormAgeGuidance] = useState('');
  const [formBranchId, setFormBranchId] = useState<string>('all');
  const [formEffectiveDate, setFormEffectiveDate] = useState(todayIso);
  const [formReviewDueDate, setFormReviewDueDate] = useState(() => {
    const d = new Date(`${todayIso}T00:00:00Z`);
    d.setUTCFullYear(d.getUTCFullYear() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [formChangeNote, setFormChangeNote] = useState('');

  // Governance Modals
  const [submitReviewTarget, setSubmitReviewTarget] = useState<PatientEducationResourceRecord | null>(null);
  const [reviewerUid, setReviewerUid] = useState<string>('');
  const [doctorReviewTarget, setDoctorReviewTarget] = useState<PatientEducationResourceRecord | null>(null);
  const [doctorReviewNotes, setDoctorReviewNotes] = useState<string>('');
  const [publishImmediatelyOnApprove, setPublishImmediatelyOnApprove] = useState<boolean>(true);
  const [archiveTarget, setArchiveTarget] = useState<PatientEducationResourceRecord | null>(null);
  const [archiveReason, setArchiveReason] = useState<string>('');
  const [archiveIsWithdrawal, setArchiveIsWithdrawal] = useState<boolean>(false);
  const [newVersionTarget, setNewVersionTarget] = useState<PatientEducationResourceRecord | null>(null);
  const [newVersionNote, setNewVersionNote] = useState<string>('');

  // Preventive Programme Create Modal
  const [isProgrammeModalOpen, setIsProgrammeModalOpen] = useState(false);
  const [progTitleEn, setProgTitleEn] = useState('');
  const [progTitleHi, setProgTitleHi] = useState('');
  const [progCategory, setProgCategory] = useState<PreventiveProgrammeCategory>(
    'General Preventive Awareness'
  );
  const [progDescEn, setProgDescEn] = useState('');
  const [progDescHi, setProgDescHi] = useState('');
  const [progEligibility, setProgEligibility] = useState('');
  const [progAgeGuidance, setProgAgeGuidance] = useState('');
  const [progStartDate, setProgStartDate] = useState(todayIso);
  const [progEndDate, setProgEndDate] = useState(() => {
    const d = new Date(`${todayIso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 90);
    return d.toISOString().slice(0, 10);
  });
  const [progBranchId, setProgBranchId] = useState<string>(activeBranchId || 'all');
  const [progLinkedResourceIds, setProgLinkedResourceIds] = useState<string[]>([]);
  const [progFollowUpGuidance, setProgFollowUpGuidance] = useState('');
  const [progTransitionModal, setProgTransitionModal] = useState<{
    prog: PreventiveCareProgrammeRecord;
    nextStatus: 'Archived' | 'Completed';
  } | null>(null);
  const [progTransitionReason, setProgTransitionReason] = useState('');

  // Sharing & Consent-Aware Reminder State
  const [sharePatientId, setSharePatientId] = useState<string>(patients[0]?.id || '');
  const [shareResourceId, setShareResourceId] = useState<string>('');
  const [shareContext, setShareContext] = useState<'PatientProfile' | 'Consultation' | 'FollowUp' | 'PreventiveProgramme'>('PatientProfile');
  const [shareFollowUpId, setShareFollowUpId] = useState<string>('');
  const [shareNote, setShareNote] = useState<string>('');
  const [shareSearch, setShareSearch] = useState('');
  const [revokeShareModal, setRevokeShareModal] = useState<string | null>(null);
  const [revokeShareReason, setRevokeShareReason] = useState('');

  const [remPatientId, setRemPatientId] = useState<string>(patients[0]?.id || '');
  const [remTitle, setRemTitle] = useState('');
  const [remMessage, setRemMessage] = useState('');
  const [remProgrammeId, setRemProgrammeId] = useState('');
  const [remResourceId, setRemResourceId] = useState('');
  const [remScheduledDate, setRemScheduledDate] = useState(todayIso);

  const analytics = useMemo(
    () => getPatientEducationAnalyticsSummary(branchFilter),
    [getPatientEducationAnalyticsSummary, branchFilter]
  );

  const activeDoctors = useMemo(
    () => staff.filter((s) => s.role === 'Doctor' && s.employmentStatus === 'Active'),
    [staff]
  );

  const filteredResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return patientEducationResources.filter((r) => {
      if (branchFilter !== 'all' && r.branchId !== 'all' && r.branchId !== branchFilter) {
        return false;
      }
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (dueOnlyFilter) {
        if (r.status === 'Archived') return false;
        const due = getEducationReviewDueState(r.reviewDueDate, todayIso);
        if (due.state === 'Current') return false;
      }
      if (!q) return true;
      return (
        r.resourceCode.toLowerCase().includes(q) ||
        r.titleEn.toLowerCase().includes(q) ||
        r.titleHi.toLowerCase().includes(q) ||
        r.summaryEn.toLowerCase().includes(q) ||
        r.topics.some((tp) => tp.toLowerCase().includes(q))
      );
    });
  }, [
    patientEducationResources,
    branchFilter,
    categoryFilter,
    statusFilter,
    dueOnlyFilter,
    searchQuery,
    todayIso,
  ]);

  const publishedShareableGuides = useMemo(
    () =>
      patientEducationResources.filter(
        (r) =>
          r.status === 'Published' &&
          r.doctorApproved &&
          canShareEducationResource(actor, r, rolePermissions)
      ),
    [patientEducationResources, actor, rolePermissions]
  );

  const filteredProgrammes = useMemo(
    () =>
      preventiveCareProgrammes.filter(
        (p) => branchFilter === 'all' || p.branchId === 'all' || p.branchId === branchFilter
      ),
    [preventiveCareProgrammes, branchFilter]
  );

  const filteredShares = useMemo(() => {
    const q = shareSearch.trim().toLowerCase();
    return patientEducationShares.filter((s) => {
      if (branchFilter !== 'all' && s.branchId !== 'all' && s.branchId !== branchFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.shareCode.toLowerCase().includes(q) ||
        s.resourceCode.toLowerCase().includes(q) ||
        s.resourceTitleEn.toLowerCase().includes(q) ||
        (s.patientName || '').toLowerCase().includes(q) ||
        (s.patientCode || '').toLowerCase().includes(q)
      );
    });
  }, [patientEducationShares, branchFilter, shareSearch]);

  // Live consent & preference check preview for selected reminder patient
  const selectedReminderPatient = useMemo(
    () => patients.find((p) => p.id === remPatientId) || null,
    [patients, remPatientId]
  );

  const reminderPatientConsentEvaluation = useMemo(() => {
    if (!selectedReminderPatient) return null;
    const rawPrefs = selectedReminderPatient.portalUid
      ? patientCommPreferencesList.find((p) => p.patientUid === selectedReminderPatient.portalUid) ||
        null
      : null;
    const normalized = normalizePatientCommunicationPreferences(
      rawPrefs,
      selectedReminderPatient.portalUid || selectedReminderPatient.id,
      selectedReminderPatient.id,
      selectedReminderPatient.patientId
    );
    return evaluatePatientCommunicationEligibility({
      type: 'preventive_care_reminder',
      patientUid: selectedReminderPatient.portalUid || selectedReminderPatient.id,
      preferences: normalized,
      consents: patientConsents,
    });
  }, [selectedReminderPatient, patientCommPreferencesList, patientConsents]);

  if (!hasAccess) {
    return (
      <div className="max-w-xl mx-auto mt-10 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 rounded-2xl p-8 text-center space-y-3">
        <ShieldAlert className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Patient Education Module Restricted
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Your role ({currentUser?.role}) does not have access to Patient Education &amp; Preventive
          Care management. Financial and accounting roles cannot access patient educational records
          or clinical communications.
        </p>
      </div>
    );
  }

  const openCreateDraftModal = () => {
    setEditorMode('create');
    setEditingTarget(null);
    setFormContentType('Preventive Guide');
    setFormCategory(
      currentUser?.role === 'Pharmacist' ? 'Medicine Safety Education' : 'Preventive Health'
    );
    setFormTopicsText('');
    setFormTitleEn('');
    setFormTitleHi('');
    setFormSummaryEn('');
    setFormSummaryHi('');
    setFormContentEn('');
    setFormContentHi('');
    setFormAgeGuidance('');
    setFormBranchId('all');
    setFormEffectiveDate(todayIso);
    const d = new Date(`${todayIso}T00:00:00Z`);
    d.setUTCFullYear(d.getUTCFullYear() + 1);
    setFormReviewDueDate(d.toISOString().slice(0, 10));
    setFormChangeNote('');
  };

  const openEditDraftModal = (res: PatientEducationResourceRecord) => {
    setEditorMode('edit');
    setEditingTarget(res);
    setFormContentType(res.contentType);
    setFormCategory(res.category);
    setFormTopicsText(res.topics.join(', '));
    setFormTitleEn(res.titleEn);
    setFormTitleHi(res.titleHi);
    setFormSummaryEn(res.summaryEn);
    setFormSummaryHi(res.summaryHi);
    setFormContentEn(res.contentEn);
    setFormContentHi(res.contentHi);
    setFormAgeGuidance(res.ageGroupGuidance || '');
    setFormBranchId(res.branchId);
    setFormEffectiveDate(res.effectiveDate);
    setFormReviewDueDate(res.reviewDueDate);
    setFormChangeNote('');
  };

  const handleSaveResourceDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice(null);
    const topics = formTopicsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      if (editorMode === 'create') {
        const created = await createEducationResourceDraft({
          contentType: formContentType,
          category: formCategory,
          topics,
          titleEn: formTitleEn,
          titleHi: formTitleHi,
          summaryEn: formSummaryEn,
          summaryHi: formSummaryHi,
          contentEn: formContentEn,
          contentHi: formContentHi,
          ageGroupGuidance: formAgeGuidance.trim() || undefined,
          branchId: formBranchId,
          effectiveDate: formEffectiveDate,
          reviewDueDate: formReviewDueDate,
        });
        setNotice({
          type: 'ok',
          text: `Created draft guide ${created.resourceCode} (${created.titleEn}). Submit for Doctor review before publishing.`,
        });
      } else if (editorMode === 'edit' && editingTarget) {
        const updated = await editEducationResourceDraft({
          resourceId: editingTarget.id,
          contentType: formContentType,
          category: formCategory,
          topics,
          titleEn: formTitleEn,
          titleHi: formTitleHi,
          summaryEn: formSummaryEn,
          summaryHi: formSummaryHi,
          contentEn: formContentEn,
          contentHi: formContentHi,
          ageGroupGuidance: formAgeGuidance.trim() || undefined,
          effectiveDate: formEffectiveDate,
          reviewDueDate: formReviewDueDate,
          changeNote: formChangeNote.trim() || undefined,
        });
        setNotice({
          type: 'ok',
          text: `Saved edits to ${updated.resourceCode} v${updated.versionNumber}.`,
        });
      }
      setEditorMode(null);
      setEditingTarget(null);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to save draft resource.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateProgramme = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const created = await createPreventiveCareProgramme({
        titleEn: progTitleEn,
        titleHi: progTitleHi,
        category: progCategory,
        descriptionEn: progDescEn,
        descriptionHi: progDescHi,
        eligibilitySummary: progEligibility,
        ageGroupGuidance: progAgeGuidance.trim() || undefined,
        startDate: progStartDate,
        endDate: progEndDate,
        branchId: progBranchId,
        linkedResourceIds: progLinkedResourceIds,
        linkedFollowUpGuidance: progFollowUpGuidance.trim() || undefined,
      });
      setIsProgrammeModalOpen(false);
      setProgTitleEn('');
      setProgTitleHi('');
      setProgDescEn('');
      setProgDescHi('');
      setProgEligibility('');
      setProgAgeGuidance('');
      setProgLinkedResourceIds([]);
      setProgFollowUpGuidance('');
      setNotice({
        type: 'ok',
        text: `Preventive awareness programme ${created.programCode} created in Draft status.`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to create preventive programme.' });
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = async () => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const csv = await exportPatientEducationAnalyticsCsv(branchFilter);
      triggerCsvDownload(csv, `smartcare-patient-education-analytics-${todayIso}.csv`);
      setNotice({
        type: 'ok',
        text: 'Anonymized aggregate Patient Education analytics CSV exported.',
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Export failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDispatchReviewReminders = async () => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const sent = await dispatchEducationReviewDueNotifications(todayIso);
      setNotice({
        type: 'ok',
        text:
          sent > 0
            ? `Dispatched ${sent} review due reminder notification(s) to Doctors and Admins.`
            : 'No new review-due reminders needed (up to date or already notified today).',
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to dispatch review alerts.' });
    } finally {
      setBusy(false);
    }
  };

  const statusTone = (status: EducationContentStatus): string => {
    if (status === 'Published') return 'text-emerald-700 dark:text-emerald-400';
    if (status === 'Approved') return 'text-teal-700 dark:text-teal-400';
    if (status === 'Under Review') return 'text-amber-700 dark:text-amber-400';
    if (status === 'Archived') return 'text-slate-500 dark:text-slate-400';
    return 'text-sky-700 dark:text-sky-400';
  };

  const tabs: Array<{ id: EducationPageTab; label: string }> = [
    { id: 'overview', label: t.patientEducation.overviewTab },
    { id: 'library', label: t.patientEducation.libraryTab },
    { id: 'programmes', label: t.patientEducation.programmesTab },
    { id: 'sharing', label: t.patientEducation.sharingRemindersTab },
    { id: 'feedback', label: t.patientEducation.feedbackTab },
  ];

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 max-w-3xl">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
            <h1 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
              {t.patientEducation.title}
            </h1>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {t.patientEducation.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Filter by branch"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
          >
            <option value="all">All Accessible Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} · {b.name}
              </option>
            ))}
          </select>

          <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setPreviewLang('en')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                previewLang === 'en'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setPreviewLang('hi')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                previewLang === 'hi'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              हिंदी
            </button>
          </div>

          {canAuthorAny && (
            <button
              type="button"
              onClick={openCreateDraftModal}
              className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{t.patientEducation.newGuideBtn}</span>
            </button>
          )}
        </div>
      </div>

      {/* Clinical Governance & Safety Boundary Disclosure */}
      <div className="p-3.5 rounded-xl bg-slate-100/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
        <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <p className="font-medium text-slate-900 dark:text-slate-100">
            Clinical Governance &amp; Privacy Boundary
          </p>
          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            {t.patientEducation.disclaimerBanner}
          </p>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Segmented Sub-Navigation */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-fit">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === tab.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs font-semibold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ================================================================ */}
      {/* TAB 1: OVERVIEW & ANALYTICS                                      */}
      {/* ================================================================ */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          {/* Review Due Alert Bar */}
          {(analytics.overdueReviewCount > 0 || analytics.dueSoonReviewCount > 0) && (
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 text-amber-900 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  <strong className="font-mono tabular-nums">{analytics.overdueReviewCount}</strong>{' '}
                  guide(s) overdue for periodic clinical review and{' '}
                  <strong className="font-mono tabular-nums">{analytics.dueSoonReviewCount}</strong>{' '}
                  due within 30 days.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDueOnlyFilter(true);
                    setActiveTab('library');
                  }}
                  className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 font-semibold hover:bg-amber-100/60 cursor-pointer whitespace-nowrap"
                >
                  Inspect Due Guides
                </button>
                {canPublishArchive && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDispatchReviewReminders}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>Send Review Alerts</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* KPI Metric Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Published Guides (Doctor-Approved)
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {analytics.publishedResources}
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                {analytics.underReviewResources} Under Review · {analytics.draftResources} Draft ·{' '}
                {analytics.archivedResources} Archived
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Patient Engagement (Aggregate)
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {analytics.totalViewsCount}
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                Portal Views · {analytics.totalBookmarksCount} Bookmarks ·{' '}
                {analytics.acknowledgedSharesCount}/{analytics.totalSharesCount} Shares Ack
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Preventive Campaigns (Voluntary)
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {analytics.activeProgrammesCount}
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                Active Programmes · {analytics.totalParticipatingCount} Voluntary Participants
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Consent-Aware Preventive Reminders
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {analytics.totalRemindersCreatedCount}
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                Delivered In-App · {analytics.suppressedRemindersCount} Suppressed by Consent/Pref
              </div>
            </div>
          </div>

          {/* Analytics Grid + Export */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Category Breakdown */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Category Distribution (Zero PII)
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Published guides, staff shares, and patient bookmarks per category
                  </p>
                </div>
                {canExportCsv && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleExportCsv}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-teal-600" />
                    <span>{t.patientEducation.exportCsvBtn}</span>
                  </button>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-[11px] text-slate-500 border-b border-slate-100 dark:border-slate-800">
                      <th className="py-2 pr-3 font-medium">Category</th>
                      <th className="py-2 px-2 font-medium text-right">Published</th>
                      <th className="py-2 px-2 font-medium text-right">Shares</th>
                      <th className="py-2 pl-2 font-medium text-right">Bookmarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {analytics.categoryBreakdown.map((row) => (
                      <tr key={row.category} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-2 pr-3 font-medium text-slate-800 dark:text-slate-200">
                          {row.category}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {row.publishedCount}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {row.sharesCount}
                        </td>
                        <td className="py-2 pl-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {row.bookmarksCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Top Viewed & Shared Resources */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="pb-2 border-b border-slate-100 dark:border-slate-800">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Most Read &amp; Shared Resources
                </h2>
                <p className="text-[11px] text-slate-500">
                  Aggregate readership metrics only — never tracks diagnostic inferences
                </p>
              </div>

              {analytics.topResources.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  No published education guides available yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {analytics.topResources.map((item) => (
                    <div
                      key={item.resourceId}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {item.titleEn}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          <span className="font-mono tabular-nums">{item.resourceCode}</span> ·{' '}
                          {item.category}
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300 shrink-0">
                        {item.viewCount} views · {item.bookmarkCount} saved · {item.shareCount} shared
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 2: CONTENT LIBRARY & CLINICAL REVIEW GOVERNANCE              */}
      {/* ================================================================ */}
      {activeTab === 'library' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <div className="relative md:col-span-2">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title (EN/HI), code (EDU-...), or topic..."
                className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as EducationContentCategory | 'all')}
              className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="all">All Categories</option>
              {EDUCATION_CONTENT_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.id}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as EducationContentStatus | 'all')}
                className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="all">All Statuses</option>
                <option value="Draft">Draft</option>
                <option value="Under Review">Under Review</option>
                <option value="Approved">Approved</option>
                <option value="Published">Published</option>
                <option value="Archived">Archived</option>
              </select>
              <button
                type="button"
                onClick={() => setDueOnlyFilter(!dueOnlyFilter)}
                className={`px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer whitespace-nowrap ${
                  dueOnlyFilter
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                Due / Overdue
              </button>
            </div>
          </div>

          {/* Resource Cards */}
          {filteredResources.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2 text-xs text-slate-500">
              <BookOpen className="w-7 h-7 text-slate-400 mx-auto" />
              <p className="font-semibold text-slate-700 dark:text-slate-300">
                No patient education resources match the active filters.
              </p>
              {canAuthorAny && (
                <button
                  type="button"
                  onClick={openCreateDraftModal}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer inline-flex items-center gap-1.5 mt-2"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Bilingual Draft</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredResources.map((res) => {
                const localized = resolveLocalizedEducationFields(res, previewLang);
                const due = getEducationReviewDueState(res.reviewDueDate, todayIso);
                const canEditThis =
                  res.status === 'Draft' &&
                  canAuthorEducationDraft(actor, res.category, res, rolePermissions);
                const canSubmitThis =
                  res.status === 'Draft' &&
                  canAuthorEducationDraft(actor, res.category, res, rolePermissions);
                const canReviewThis = res.status === 'Under Review' && isDoctor;
                const canPublishThis =
                  res.status === 'Approved' && res.doctorApproved && canPublishArchive;
                const canArchiveThis = res.status !== 'Archived' && canPublishArchive;
                const canStartNewVer =
                  (res.status === 'Published' || res.status === 'Archived') && canAuthorAny;

                return (
                  <div
                    key={res.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                          <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200">
                            {res.resourceCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">v{res.versionNumber}</span>
                          <span aria-hidden="true">·</span>
                          <span>{res.contentType}</span>
                          <span aria-hidden="true">·</span>
                          <span>{res.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className={`font-semibold ${statusTone(res.status)}`}>
                            {res.status}
                          </span>
                          {res.doctorApproved && res.approvedByDoctorName ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-teal-700 dark:text-teal-400 font-medium">
                                Clinical Approval: {res.approvedByDoctorName}
                              </span>
                            </>
                          ) : (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-700 dark:text-amber-400">
                                Pending Doctor Approval
                              </span>
                            </>
                          )}
                        </div>

                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {localized.title}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {localized.summary}
                        </p>

                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2 pt-0.5">
                          <span>
                            Topics: {res.topics.length > 0 ? res.topics.join(', ') : 'General'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            Effective: {formatDate(res.effectiveDate)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-mono tabular-nums ${
                              due.state === 'Overdue'
                                ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                : due.state === 'Due Soon'
                                ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                : ''
                            }`}
                          >
                            Review Due: {formatDate(res.reviewDueDate)} ({due.state})
                          </span>
                          {res.ageGroupGuidance && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Audience: {res.ageGroupGuidance}</span>
                            </>
                          )}
                        </div>

                        {res.reviewNotes && (
                          <div className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg px-2.5 py-1.5">
                            Internal Clinical Review Note: {res.reviewNotes}
                          </div>
                        )}
                        {res.status === 'Archived' && res.archiveReason && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5">
                            Archived Reason: {res.archiveReason}
                          </div>
                        )}
                      </div>

                      {/* Workflow Actions */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setInspectResource(res)}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Read &amp; History ({res.versions.length})</span>
                        </button>

                        {canEditThis && (
                          <button
                            type="button"
                            onClick={() => openEditDraftModal(res)}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit Draft</span>
                          </button>
                        )}

                        {canSubmitThis && (
                          <button
                            type="button"
                            onClick={() => {
                              setSubmitReviewTarget(res);
                              setReviewerUid(activeDoctors[0]?.uid || activeDoctors[0]?.id || '');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Submit for Doctor Review</span>
                          </button>
                        )}

                        {canReviewThis && (
                          <button
                            type="button"
                            onClick={() => {
                              setDoctorReviewTarget(res);
                              setDoctorReviewNotes('');
                              setPublishImmediatelyOnApprove(true);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <FileCheck2 className="w-3.5 h-3.5" />
                            <span>Clinical Review (Doctor)</span>
                          </button>
                        )}

                        {canPublishThis && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              setNotice(null);
                              try {
                                const pub = await publishPatientEducationResource(res.id);
                                setNotice({
                                  type: 'ok',
                                  text: `Published ${pub.resourceCode} v${pub.versionNumber} to Patient Portal.`,
                                });
                              } catch (err: any) {
                                setNotice({ type: 'err', text: err?.message || 'Publish failed.' });
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            Publish to Portal
                          </button>
                        )}

                        {canStartNewVer && (
                          <button
                            type="button"
                            onClick={() => {
                              setNewVersionTarget(res);
                              setNewVersionNote('');
                            }}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>New Version</span>
                          </button>
                        )}

                        {canArchiveThis && (
                          <button
                            type="button"
                            onClick={() => {
                              setArchiveTarget(res);
                              setArchiveReason('');
                              setArchiveIsWithdrawal(res.status === 'Published');
                            }}
                            className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Archive className="w-3.5 h-3.5" />
                            <span>{res.status === 'Published' ? 'Withdraw' : 'Archive'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 3: PREVENTIVE CARE PROGRAMMES                                */}
      {/* ================================================================ */}
      {activeTab === 'programmes' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2 text-slate-600 dark:text-slate-300 max-w-3xl">
              <Info className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
              <span>
                {PATIENT_EDUCATION_DISCLOSURES.voluntaryParticipationNotice}{' '}
                {PATIENT_EDUCATION_DISCLOSURES.noAutoSchedulingNotice}
              </span>
            </div>
            {canManageProgrammes && (
              <button
                type="button"
                onClick={() => setIsProgrammeModalOpen(true)}
                className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{t.patientEducation.newProgrammeBtn}</span>
              </button>
            )}
          </div>

          {filteredProgrammes.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
              No preventive care awareness programmes found for this branch scope.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredProgrammes.map((prog) => {
                const participants = preventiveCareParticipations.filter(
                  (p) => p.programmeId === prog.id && p.status === 'Participating'
                );
                const withdrawnCount = preventiveCareParticipations.filter(
                  (p) => p.programmeId === prog.id && p.status === 'Withdrawn'
                ).length;
                const linkedGuides = patientEducationResources.filter((r) =>
                  prog.linkedResourceIds.includes(r.id)
                );

                return (
                  <div
                    key={prog.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4 text-xs"
                  >
                    <div className="space-y-2">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                        <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200">
                          {prog.programCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{prog.category}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${
                            prog.status === 'Active'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : prog.status === 'Approved'
                              ? 'text-teal-700 dark:text-teal-400'
                              : prog.status === 'Draft'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {prog.status}
                        </span>
                      </div>

                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {previewLang === 'hi' && prog.titleHi.trim() ? prog.titleHi : prog.titleEn}
                      </h3>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                        {previewLang === 'hi' && prog.descriptionHi.trim()
                          ? prog.descriptionHi
                          : prog.descriptionEn}
                      </p>

                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1 text-[11px]">
                        <div>
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            General Audience Guidance:
                          </span>{' '}
                          {prog.eligibilitySummary}
                          {prog.ageGroupGuidance ? ` (${prog.ageGroupGuidance})` : ''}
                        </div>
                        {prog.linkedFollowUpGuidance && (
                          <div className="text-slate-500 dark:text-slate-400">
                            Clinic Guidance: {prog.linkedFollowUpGuidance}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 font-mono tabular-nums">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          {formatDate(prog.startDate)} – {formatDate(prog.endDate)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="flex items-center gap-1 text-teal-700 dark:text-teal-400 font-semibold">
                          <Users className="w-3.5 h-3.5" />
                          {participants.length} Opted-In ({withdrawnCount} Withdrawn)
                        </span>
                      </div>

                      {linkedGuides.length > 0 && (
                        <div className="text-[11px] text-slate-500">
                          Linked Guides: {linkedGuides.map((g) => `${g.resourceCode} (${g.titleEn})`).join(', ')}
                        </div>
                      )}
                    </div>

                    {canManageProgrammes && (
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-400">
                          {prog.approvedByDoctorName
                            ? `Doctor Approved: ${prog.approvedByDoctorName}`
                            : 'Awaiting Doctor Approval'}
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          {prog.status === 'Draft' && isDoctor && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setBusy(true);
                                setNotice(null);
                                try {
                                  await transitionPreventiveCareProgrammeStatus({
                                    programmeId: prog.id,
                                    nextStatus: 'Approved',
                                  });
                                  setNotice({
                                    type: 'ok',
                                    text: `Programme ${prog.programCode} clinically approved by Doctor.`,
                                  });
                                } catch (err: any) {
                                  setNotice({ type: 'err', text: err?.message || 'Approval failed.' });
                                } finally {
                                  setBusy(false);
                                }
                              }}
                              className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
                            >
                              Approve (Doctor)
                            </button>
                          )}

                          {prog.status === 'Approved' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setBusy(true);
                                setNotice(null);
                                try {
                                  await transitionPreventiveCareProgrammeStatus({
                                    programmeId: prog.id,
                                    nextStatus: 'Active',
                                  });
                                  setNotice({
                                    type: 'ok',
                                    text: `Programme ${prog.programCode} is now Active on Patient Portal.`,
                                  });
                                } catch (err: any) {
                                  setNotice({ type: 'err', text: err?.message || 'Activation failed.' });
                                } finally {
                                  setBusy(false);
                                }
                              }}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
                            >
                              Activate Campaign
                            </button>
                          )}

                          {prog.status === 'Active' && (
                            <button
                              type="button"
                              onClick={() => {
                                setProgTransitionModal({ prog, nextStatus: 'Completed' });
                                setProgTransitionReason('');
                              }}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium cursor-pointer whitespace-nowrap"
                            >
                              Mark Completed
                            </button>
                          )}

                          {prog.status !== 'Archived' && (
                            <button
                              type="button"
                              onClick={() => {
                                setProgTransitionModal({ prog, nextStatus: 'Archived' });
                                setProgTransitionReason('');
                              }}
                              className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-medium cursor-pointer whitespace-nowrap"
                            >
                              Archive
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 4: PATIENT SHARING & CONSENT-AWARE PREVENTIVE REMINDERS      */}
      {/* ================================================================ */}
      {activeTab === 'sharing' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Share Educational Guide Form */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5 text-xs">
              <div className="pb-2 border-b border-slate-100 dark:border-slate-800">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {t.patientEducation.shareGuideBtn}
                </h2>
                <p className="text-[11px] text-slate-500">
                  Only Doctor-approved published guides permitted for your role may be shared. Notes
                  must never contain diagnosis or prescription dosages.
                </p>
              </div>

              {canShareAny && publishedShareableGuides.length > 0 ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (busy) return;
                    const resId = shareResourceId || publishedShareableGuides[0]?.id;
                    if (!sharePatientId || !resId) return;
                    setBusy(true);
                    setNotice(null);
                    try {
                      const created = await shareEducationGuideWithPatient({
                        resourceId: resId,
                        patientId: sharePatientId,
                        context: shareContext,
                        followUpId: shareContext === 'FollowUp' && shareFollowUpId ? shareFollowUpId : undefined,
                        patientSafeNote: shareNote.trim() || undefined,
                      });
                      setShareNote('');
                      setNotice({
                        type: 'ok',
                        text: `Shared ${created.resourceCode} to ${created.patientName || created.patientCode} (${created.shareCode}).`,
                      });
                    } catch (err: any) {
                      setNotice({ type: 'err', text: err?.message || 'Unable to share guide.' });
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="space-y-3"
                >
                  <div>
                    <label className="block font-medium mb-1">Patient *</label>
                    <select
                      value={sharePatientId}
                      onChange={(e) => setSharePatientId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      {patients
                        .filter((p) => p.status !== 'Archived')
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.patientId} — {p.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium mb-1">Published Education Guide *</label>
                    <select
                      value={shareResourceId || publishedShareableGuides[0]?.id || ''}
                      onChange={(e) => setShareResourceId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      {publishedShareableGuides.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.resourceCode} — {g.titleEn} ({g.category})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-medium mb-1">Share Context *</label>
                      <select
                        value={shareContext}
                        onChange={(e) =>
                          setShareContext(
                            e.target.value as
                              | 'PatientProfile'
                              | 'Consultation'
                              | 'FollowUp'
                              | 'PreventiveProgramme'
                          )
                        }
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      >
                        <option value="PatientProfile">Patient Profile</option>
                        <option value="Consultation">Consultation</option>
                        <option value="FollowUp">Follow-up Care</option>
                        <option value="PreventiveProgramme">Preventive Programme</option>
                      </select>
                    </div>
                    {shareContext === 'FollowUp' && (
                      <div>
                        <label className="block font-medium mb-1">Linked Follow-Up</label>
                        <select
                          value={shareFollowUpId}
                          onChange={(e) => setShareFollowUpId(e.target.value)}
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                        >
                          <option value="">None</option>
                          {followUps
                            .filter((fu) => fu.patientId === sharePatientId)
                            .map((fu) => (
                              <option key={fu.id} value={fu.id}>
                                {fu.recommendedDate} · {fu.department}
                              </option>
                            ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block font-medium mb-1">
                      Patient-Safe Note (Non-Diagnostic Only)
                    </label>
                    <input
                      type="text"
                      maxLength={200}
                      value={shareNote}
                      onChange={(e) => setShareNote(e.target.value)}
                      placeholder="General reading guide for home reference"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Share Guide to Portal</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                  No published guides are eligible for sharing under your role.
                </div>
              )}
            </div>

            {/* Consent-Aware Preventive Reminder Composer */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5 text-xs">
              <div className="pb-2 border-b border-slate-100 dark:border-slate-800">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {t.patientEducation.sendReminderBtn}
                </h2>
                <p className="text-[11px] text-slate-500">
                  Respects patient communication preferences &amp; withdrawn consent. Deduplicated per
                  patient/topic/date. No external SMS/email claimed.
                </p>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (busy || !remPatientId) return;
                  setBusy(true);
                  setNotice(null);
                  try {
                    const rec = await sendConsentAwarePreventiveReminder({
                      patientId: remPatientId,
                      title: remTitle,
                      message: remMessage,
                      programmeId: remProgrammeId || undefined,
                      resourceId: remResourceId || undefined,
                      scheduledDate: remScheduledDate,
                    });
                    setRemTitle('');
                    setRemMessage('');
                    setNotice({
                      type: rec.deliveryStatus === 'In-App Created' ? 'ok' : 'err',
                      text:
                        rec.deliveryStatus === 'In-App Created'
                          ? `In-app preventive reminder ${rec.reminderCode} created for patient portal.`
                          : `Reminder ${rec.reminderCode} recorded as "${rec.deliveryStatus}" respecting patient privacy settings.`,
                    });
                  } catch (err: any) {
                    setNotice({
                      type: 'err',
                      text: err?.message || 'Unable to send preventive reminder.',
                    });
                  } finally {
                    setBusy(false);
                  }
                }}
                className="space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-medium mb-1">Target Patient *</label>
                    <select
                      value={remPatientId}
                      onChange={(e) => setRemPatientId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      {patients
                        .filter((p) => p.status !== 'Archived')
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.patientId} — {p.name}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Scheduled Date *</label>
                    <input
                      type="date"
                      required
                      value={remScheduledDate}
                      onChange={(e) => setRemScheduledDate(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                    />
                  </div>
                </div>

                {reminderPatientConsentEvaluation && (
                  <div
                    className={`p-2.5 rounded-lg border text-[11px] flex items-center justify-between gap-2 ${
                      reminderPatientConsentEvaluation.allowed
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                        : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                    }`}
                  >
                    <span>
                      Eligibility Check: Consent ({reminderPatientConsentEvaluation.consentStatusAtTime}) ·
                      Preference ({reminderPatientConsentEvaluation.allowed ? 'Enabled' : 'Disabled'})
                    </span>
                    <span className="font-semibold">
                      {reminderPatientConsentEvaluation.allowed ? 'Will Deliver In-App' : 'Will Suppress Safely'}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-medium mb-1">Linked Programme (Optional)</label>
                    <select
                      value={remProgrammeId}
                      onChange={(e) => setRemProgrammeId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      <option value="">None</option>
                      {preventiveCareProgrammes
                        .filter((p) => p.status === 'Active' || p.status === 'Approved')
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.programCode} — {p.titleEn}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Approved Guide Reference (Optional)</label>
                    <select
                      value={remResourceId}
                      onChange={(e) => setRemResourceId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      <option value="">None</option>
                      {patientEducationResources
                        .filter((r) => r.status === 'Published' && r.doctorApproved)
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.resourceCode} — {r.titleEn}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-medium mb-1">Reminder Title *</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={remTitle}
                    onChange={(e) => setRemTitle(e.target.value)}
                    placeholder="e.g., Monsoon Hygiene Awareness Reading Available"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-medium mb-1">
                    Non-Diagnostic Preventive Message *
                  </label>
                  <textarea
                    rows={2}
                    required
                    maxLength={240}
                    value={remMessage}
                    onChange={(e) => setRemMessage(e.target.value)}
                    placeholder="General clinic wellness guide ready in your portal — no diagnosis or dosage details"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>Evaluate Consent &amp; Send</span>
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Share Records Log */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Patient Guide Share History ({filteredShares.length})
              </h3>
              <div className="relative w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={shareSearch}
                  onChange={(e) => setShareSearch(e.target.value)}
                  placeholder="Search patient, guide, ref..."
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[11px] text-slate-500 border-b border-slate-100 dark:border-slate-800">
                    <th className="py-2 pr-3 font-medium">Share Ref</th>
                    <th className="py-2 px-2 font-medium">Patient</th>
                    <th className="py-2 px-2 font-medium">Guide</th>
                    <th className="py-2 px-2 font-medium">Context</th>
                    <th className="py-2 px-2 font-medium">Shared By</th>
                    <th className="py-2 px-2 font-medium">Status</th>
                    <th className="py-2 pl-2 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredShares.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-700 dark:text-slate-200">
                        {s.shareCode}
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {s.patientName || s.patientId}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">{s.patientCode}</div>
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {s.resourceTitleEn}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {s.resourceCode} · {s.resourceCategory}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-slate-600 dark:text-slate-300">
                        {s.sharedFromContext}
                      </td>
                      <td className="py-2.5 px-2 text-slate-600 dark:text-slate-300">
                        <div>{s.sharedByName}</div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {formatDateTime(s.sharedAt)}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 font-semibold">
                        <span
                          className={
                            s.status === 'Acknowledged'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : s.status === 'Revoked'
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-sky-700 dark:text-sky-400'
                          }
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="py-2.5 pl-2 text-right">
                        {s.status !== 'Revoked' &&
                          (isDoctor ||
                            actor?.role === 'Admin' ||
                            s.sharedByUid === actor?.uid) && (
                            <button
                              type="button"
                              onClick={() => {
                                setRevokeShareModal(s.id);
                                setRevokeShareReason('');
                              }}
                              className="px-2.5 py-1 rounded border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-medium cursor-pointer"
                            >
                              Revoke
                            </button>
                          )}
                      </td>
                    </tr>
                  ))}
                  {filteredShares.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        No education shares match your search.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Preventive Reminders Audit Log */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white pb-2 border-b border-slate-100 dark:border-slate-800">
              Consent-Aware Preventive Reminder Log ({preventiveCareReminders.length})
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {preventiveCareReminders.map((rem) => (
                <div
                  key={rem.id}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {rem.title}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      <span className="font-mono tabular-nums">{rem.reminderCode}</span> · Patient{' '}
                      <span className="font-mono">{rem.patientCode || rem.patientId}</span> · Consent{' '}
                      {rem.consentStatusAtSend} · Pref{' '}
                      {rem.preferenceAllowed ? 'Allowed' : 'Disabled'} ·{' '}
                      <span
                        className={
                          rem.deliveryStatus.startsWith('Suppressed')
                            ? 'text-amber-700 dark:text-amber-400 font-semibold'
                            : 'text-emerald-700 dark:text-emerald-400 font-semibold'
                        }
                      >
                        {rem.deliveryStatus}
                      </span>
                    </div>
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                    {formatDate(rem.scheduledDate)}
                  </div>
                </div>
              ))}
              {preventiveCareReminders.length === 0 && (
                <div className="py-6 text-center text-slate-500">
                  No preventive reminders recorded yet.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 5: NON-CLINICAL FEEDBACK & ACCESSIBILITY                     */}
      {/* ================================================================ */}
      {activeTab === 'feedback' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-[11px] text-slate-500">Found Guide Helpful</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {analytics.helpfulRatePercent !== null ? `${analytics.helpfulRatePercent}%` : 'N/A'}
              </div>
              <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                {analytics.totalFeedbackCount} patient response(s)
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-[11px] text-slate-500">Language Clear &amp; Understandable</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {analytics.understandableRatePercent !== null
                  ? `${analytics.understandableRatePercent}%`
                  : 'N/A'}
              </div>
              <div className="text-[11px] text-slate-400">EN / HI clarity check</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-[11px] text-slate-500">Format Accessible</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {analytics.accessibleRatePercent !== null
                  ? `${analytics.accessibleRatePercent}%`
                  : 'N/A'}
              </div>
              <div className="text-[11px] text-slate-400">Non-clinical accessibility only</div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
            <div className="pb-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-teal-600" />
                <span>Patient Readability &amp; Accessibility Suggestions ({patientEducationFeedback.length})</span>
              </h3>
              <span className="text-[11px] text-slate-500">
                No compliance scoring or knowledge grading
              </span>
            </div>

            {patientEducationFeedback.length === 0 ? (
              <div className="py-8 text-center text-slate-500">
                No readability feedback submitted yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {patientEducationFeedback.map((fb) => {
                  const res = patientEducationResources.find((r) => r.id === fb.resourceId);
                  return (
                    <div key={fb.id} className="py-3 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {res?.titleEn || fb.resourceCode}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-400">
                          {formatDateTime(fb.submittedAt)} · Language:{' '}
                          {(fb.preferredLanguage || 'en').toUpperCase()}
                        </div>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-2">
                        <span>Helpful: {fb.helpful ? 'Yes' : 'No'}</span>
                        <span aria-hidden="true">·</span>
                        <span>Clear: {fb.languageUnderstandable ? 'Yes' : 'No'}</span>
                        <span aria-hidden="true">·</span>
                        <span>Accessible: {fb.accessible ? 'Yes' : 'No'}</span>
                        <span aria-hidden="true">·</span>
                        <span>Acknowledged: {fb.acknowledged ? 'Yes' : 'No'}</span>
                      </div>
                      {fb.suggestions && (
                        <p className="text-slate-700 dark:text-slate-300 italic">
                          &ldquo;{fb.suggestions}&rdquo;
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL: CREATE / EDIT BILINGUAL DRAFT RESOURCE                    */}
      {/* ================================================================ */}
      {editorMode && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-xs">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {editorMode === 'create'
                    ? 'New Bilingual Patient Education Draft'
                    : `Edit Draft ${editingTarget?.resourceCode} (v${editingTarget?.versionNumber})`}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Requires Doctor clinical approval before publication to the Patient Portal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !busy && setEditorMode(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveResourceDraft} className="p-5 overflow-y-auto space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium mb-1">Content Type *</label>
                  <select
                    value={formContentType}
                    onChange={(e) => setFormContentType(e.target.value as EducationContentType)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {EDUCATION_CONTENT_TYPES.map((ct) => (
                      <option key={ct} value={ct}>
                        {ct}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Category *</label>
                  <select
                    value={formCategory}
                    disabled={currentUser?.role === 'Pharmacist'}
                    onChange={(e) => setFormCategory(e.target.value as EducationContentCategory)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-65"
                  >
                    {EDUCATION_CONTENT_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.id}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Branch Scope</label>
                  <select
                    value={formBranchId}
                    disabled={editorMode === 'edit'}
                    onChange={(e) => setFormBranchId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-65"
                  >
                    <option value="all">Clinic-Wide (All Branches)</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} · {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">English Title *</label>
                  <input
                    type="text"
                    required
                    value={formTitleEn}
                    onChange={(e) => setFormTitleEn(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Hindi Title (हिंदी शीर्षक)</label>
                  <input
                    type="text"
                    value={formTitleHi}
                    onChange={(e) => setFormTitleHi(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">English Summary *</label>
                  <textarea
                    rows={2}
                    required
                    value={formSummaryEn}
                    onChange={(e) => setFormSummaryEn(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Hindi Summary (सारांश)</label>
                  <textarea
                    rows={2}
                    value={formSummaryHi}
                    onChange={(e) => setFormSummaryHi(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Full Guide Content (English) *</label>
                  <textarea
                    rows={5}
                    required
                    value={formContentEn}
                    onChange={(e) => setFormContentEn(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Full Guide Content (Hindi)</label>
                  <textarea
                    rows={5}
                    value={formContentHi}
                    onChange={(e) => setFormContentHi(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium mb-1">Search Topics (Comma-separated)</label>
                  <input
                    type="text"
                    value={formTopicsText}
                    onChange={(e) => setFormTopicsText(e.target.value)}
                    placeholder="hydration, nutrition, sleep"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Effective Date *</label>
                  <input
                    type="date"
                    required
                    value={formEffectiveDate}
                    onChange={(e) => setFormEffectiveDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Review Due Date *</label>
                  <input
                    type="date"
                    required
                    value={formReviewDueDate}
                    onChange={(e) => setFormReviewDueDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">
                    General Audience Guidance (Display Only)
                  </label>
                  <input
                    type="text"
                    value={formAgeGuidance}
                    onChange={(e) => setFormAgeGuidance(e.target.value)}
                    placeholder="e.g., General adult patients & families"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                {editorMode === 'edit' && (
                  <div>
                    <label className="block font-medium mb-1">Revision Note</label>
                    <input
                      type="text"
                      value={formChangeNote}
                      onChange={(e) => setFormChangeNote(e.target.value)}
                      placeholder="Summary of draft updates"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditorMode(null)}
                  className="px-4 py-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editorMode === 'create' ? 'Save Draft' : 'Update Draft'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL: SUBMIT FOR DOCTOR REVIEW                                  */}
      {/* ================================================================ */}
      {submitReviewTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Submit for Clinical Review
              </h3>
              <button
                type="button"
                onClick={() => setSubmitReviewTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              Submit <strong>{submitReviewTarget.resourceCode}</strong> (
              {submitReviewTarget.titleEn}) to a qualified Doctor for clinical verification.
            </p>
            <div>
              <label className="block font-medium mb-1">Assign Reviewing Doctor</label>
              <select
                value={reviewerUid}
                onChange={(e) => setReviewerUid(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="">Any Available Clinic Doctor</option>
                {activeDoctors.map((doc) => (
                  <option key={doc.id} value={doc.uid || doc.id}>
                    {doc.name} · {doc.department}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSubmitReviewTarget(null)}
                className="px-3.5 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setNotice(null);
                  try {
                    const matched = activeDoctors.find(
                      (d) => (d.uid || d.id) === reviewerUid
                    );
                    await submitEducationResourceForReview({
                      resourceId: submitReviewTarget.id,
                      reviewerUid: reviewerUid || undefined,
                      reviewerName: matched?.name,
                    });
                    setSubmitReviewTarget(null);
                    setNotice({
                      type: 'ok',
                      text: `Submitted ${submitReviewTarget.resourceCode} for Doctor review.`,
                    });
                  } catch (err: any) {
                    setNotice({ type: 'err', text: err?.message || 'Submission failed.' });
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                Confirm Submit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL: DOCTOR CLINICAL REVIEW & APPROVAL                         */}
      {/* ================================================================ */}
      {doctorReviewTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Doctor Clinical Content Review
                </h3>
                <p className="text-[11px] text-slate-500">
                  {doctorReviewTarget.resourceCode} · v{doctorReviewTarget.versionNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDoctorReviewTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5 max-h-48 overflow-y-auto">
              <div className="font-bold text-slate-900 dark:text-white">
                {doctorReviewTarget.titleEn}
              </div>
              <p className="text-slate-600 dark:text-slate-300 whitespace-pre-line">
                {doctorReviewTarget.contentEn}
              </p>
            </div>

            <div>
              <label className="block font-medium mb-1">
                Internal Clinical Review Notes (Required to Request Revision)
              </label>
              <textarea
                rows={2}
                value={doctorReviewNotes}
                onChange={(e) => setDoctorReviewNotes(e.target.value)}
                placeholder="Document medical accuracy check or required corrections..."
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={publishImmediatelyOnApprove}
                onChange={(e) => setPublishImmediatelyOnApprove(e.target.checked)}
                className="rounded border-slate-300 text-teal-600"
              />
              <span>Publish directly to Patient Portal upon clinical approval</span>
            </label>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={busy || doctorReviewNotes.trim().length < 3}
                onClick={async () => {
                  setBusy(true);
                  setNotice(null);
                  try {
                    await requestEducationResourceRevision({
                      resourceId: doctorReviewTarget.id,
                      reviewNotes: doctorReviewNotes,
                    });
                    setDoctorReviewTarget(null);
                    setNotice({
                      type: 'ok',
                      text: `Returned ${doctorReviewTarget.resourceCode} to Draft for revision.`,
                    });
                  } catch (err: any) {
                    setNotice({ type: 'err', text: err?.message || 'Revision request failed.' });
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-3.5 py-2 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-amber-950/30 font-semibold cursor-pointer disabled:opacity-45"
              >
                Request Revision
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setNotice(null);
                  try {
                    const updated = await approvePatientEducationResource({
                      resourceId: doctorReviewTarget.id,
                      reviewNotes: doctorReviewNotes.trim() || undefined,
                      publishImmediately: publishImmediatelyOnApprove,
                    });
                    setDoctorReviewTarget(null);
                    setNotice({
                      type: 'ok',
                      text: `${updated.resourceCode} clinically approved (${updated.status}).`,
                    });
                  } catch (err: any) {
                    setNotice({ type: 'err', text: err?.message || 'Approval failed.' });
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {publishImmediatelyOnApprove ? 'Approve & Publish' : 'Approve Only'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL: ARCHIVE / WITHDRAW GUIDE                                  */}
      {/* ================================================================ */}
      {archiveTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-5 space-y-3.5 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {archiveIsWithdrawal ? 'Withdraw Published Guide' : 'Archive Guide'}
              </h3>
              <button
                type="button"
                onClick={() => setArchiveTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              Withdrawing/archiving <strong>{archiveTarget.resourceCode}</strong> immediately
              removes it from Patient Portal discovery while preserving audit history.
            </p>
            <input
              type="text"
              value={archiveReason}
              onChange={(e) => setArchiveReason(e.target.value)}
              placeholder="Mandatory clinical or operational reason..."
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setArchiveTarget(null)}
                className="px-3.5 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || archiveReason.trim().length < 3}
                onClick={async () => {
                  setBusy(true);
                  setNotice(null);
                  try {
                    await archivePatientEducationResource({
                      resourceId: archiveTarget.id,
                      reason: archiveReason,
                      isWithdrawal: archiveIsWithdrawal,
                    });
                    setArchiveTarget(null);
                    setNotice({
                      type: 'ok',
                      text: `${archiveTarget.resourceCode} archived and removed from portal.`,
                    });
                  } catch (err: any) {
                    setNotice({ type: 'err', text: err?.message || 'Archive failed.' });
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer disabled:opacity-45"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL: START NEW REVISION VERSION                                */}
      {/* ================================================================ */}
      {newVersionTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-5 space-y-3.5 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Start New Version (v{newVersionTarget.versionNumber + 1})
              </h3>
              <button
                type="button"
                onClick={() => setNewVersionTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              Creates a new Draft version for <strong>{newVersionTarget.resourceCode}</strong> while
              preserving prior snapshots in version history. Requires fresh Doctor approval before
              re-publication.
            </p>
            <input
              type="text"
              value={newVersionNote}
              onChange={(e) => setNewVersionNote(e.target.value)}
              placeholder="Mandatory change note for revision..."
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewVersionTarget(null)}
                className="px-3.5 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || newVersionNote.trim().length < 3}
                onClick={async () => {
                  setBusy(true);
                  setNotice(null);
                  try {
                    const updated = await startEducationResourceNewVersion({
                      resourceId: newVersionTarget.id,
                      changeNote: newVersionNote,
                    });
                    setNewVersionTarget(null);
                    setNotice({
                      type: 'ok',
                      text: `Started draft v${updated.versionNumber} for ${updated.resourceCode}.`,
                    });
                  } catch (err: any) {
                    setNotice({ type: 'err', text: err?.message || 'Unable to create version.' });
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-45"
              >
                Create Draft v{newVersionTarget.versionNumber + 1}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL: FULL BILINGUAL READER, VERSION HISTORY & AUDIT LOG        */}
      {/* ================================================================ */}
      {inspectResource && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-xs">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono tabular-nums text-teal-700 dark:text-teal-400">
                  {inspectResource.resourceCode} · v{inspectResource.versionNumber} ·{' '}
                  {inspectResource.status}
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {resolveLocalizedEducationFields(inspectResource, previewLang).title}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewLang(previewLang === 'en' ? 'hi' : 'en')}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>{previewLang === 'en' ? 'Switch to हिंदी' : 'Switch to English'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectResource(null)}
                  className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto space-y-5">
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                  Patient-Facing Content ({previewLang.toUpperCase()})
                </div>
                <p className="text-slate-600 dark:text-slate-300 font-medium">
                  {resolveLocalizedEducationFields(inspectResource, previewLang).summary}
                </p>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 whitespace-pre-line leading-relaxed text-slate-800 dark:text-slate-200">
                  {resolveLocalizedEducationFields(inspectResource, previewLang).content}
                </div>
                <div className="text-[11px] text-slate-500">
                  {inspectResource.nonClinicalDisclaimer}
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <History className="w-4 h-4 text-teal-600" />
                  <span>Version History ({inspectResource.versions.length})</span>
                </h4>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {inspectResource.versions.map((v) => (
                    <div key={v.versionNumber} className="py-2 space-y-0.5">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        v{v.versionNumber} · {v.status} · Saved by {v.savedByName} ({v.savedByRole})
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {v.changeNote} ·{' '}
                        <span className="font-mono tabular-nums">{formatDateTime(v.savedAt)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-teal-600" />
                  <span>Governance Audit History ({inspectResource.auditHistory.length})</span>
                </h4>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {inspectResource.auditHistory.map((a) => (
                    <div
                      key={a.id}
                      className="py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                    >
                      <div>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {a.action}
                        </span>{' '}
                        · {a.actorName} ({a.actorRole}) — {a.details}
                      </div>
                      <span className="font-mono tabular-nums text-slate-400">
                        {formatDateTime(a.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL: CREATE PREVENTIVE CARE PROGRAMME                          */}
      {/* ================================================================ */}
      {isProgrammeModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-xs">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  New Voluntary Preventive Care Programme
                </h3>
                <p className="text-[11px] text-slate-500">
                  Patients opt in voluntarily; no automated clinical eligibility or scheduling is
                  performed.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsProgrammeModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateProgramme} className="p-5 overflow-y-auto space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Programme Category *</label>
                  <select
                    value={progCategory}
                    onChange={(e) =>
                      setProgCategory(e.target.value as PreventiveProgrammeCategory)
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {PREVENTIVE_PROGRAMME_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Branch Scope</label>
                  <select
                    value={progBranchId}
                    onChange={(e) => setProgBranchId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="all">Clinic-Wide (All Branches)</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} · {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">English Title *</label>
                  <input
                    type="text"
                    required
                    value={progTitleEn}
                    onChange={(e) => setProgTitleEn(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Hindi Title (हिंदी शीर्षक)</label>
                  <input
                    type="text"
                    value={progTitleHi}
                    onChange={(e) => setProgTitleHi(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Description (English) *</label>
                  <textarea
                    rows={3}
                    required
                    value={progDescEn}
                    onChange={(e) => setProgDescEn(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Description (Hindi)</label>
                  <textarea
                    rows={3}
                    value={progDescHi}
                    onChange={(e) => setProgDescHi(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium mb-1">
                  Human-Written General Audience Guidance *
                </label>
                <input
                  type="text"
                  required
                  value={progEligibility}
                  onChange={(e) => setProgEligibility(e.target.value)}
                  placeholder="e.g., Open voluntarily to all clinic visitors interested in preventive wellness"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium mb-1">Audience Age Note</label>
                  <input
                    type="text"
                    value={progAgeGuidance}
                    onChange={(e) => setProgAgeGuidance(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Start Date *</label>
                  <input
                    type="date"
                    required
                    value={progStartDate}
                    onChange={(e) => setProgStartDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">End Date *</label>
                  <input
                    type="date"
                    required
                    value={progEndDate}
                    onChange={(e) => setProgEndDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium mb-1">
                  Linked Published Education Guides
                </label>
                <div className="max-h-28 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-lg p-2 space-y-1 bg-slate-50 dark:bg-slate-800/40">
                  {patientEducationResources
                    .filter((r) => r.status === 'Published' && r.doctorApproved)
                    .map((r) => (
                      <label key={r.id} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={progLinkedResourceIds.includes(r.id)}
                          onChange={(e) =>
                            setProgLinkedResourceIds((prev) =>
                              e.target.checked ? [...prev, r.id] : prev.filter((id) => id !== r.id)
                            )
                          }
                        />
                        <span>
                          <span className="font-mono">{r.resourceCode}</span> — {r.titleEn}
                        </span>
                      </label>
                    ))}
                </div>
              </div>

              <div>
                <label className="block font-medium mb-1">Follow-Up / Visit Guidance</label>
                <input
                  type="text"
                  value={progFollowUpGuidance}
                  onChange={(e) => setProgFollowUpGuidance(e.target.value)}
                  placeholder="Optional note on discussing preventive steps at next OPD visit"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsProgrammeModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Create Draft Programme
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL: PROGRAMME COMPLETE / ARCHIVE CONFIRMATION                 */}
      {/* ================================================================ */}
      {progTransitionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-5 space-y-3.5 text-xs">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {progTransitionModal.nextStatus === 'Archived'
                ? 'Archive Preventive Programme'
                : 'Mark Programme Completed'}
            </h3>
            <p className="text-slate-600 dark:text-slate-300">
              Update <strong>{progTransitionModal.prog.programCode}</strong> to{' '}
              {progTransitionModal.nextStatus}?
            </p>
            <input
              type="text"
              value={progTransitionReason}
              onChange={(e) => setProgTransitionReason(e.target.value)}
              placeholder={
                progTransitionModal.nextStatus === 'Archived'
                  ? 'Mandatory reason to archive...'
                  : 'Completion note (optional)'
              }
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setProgTransitionModal(null)}
                className="px-3.5 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  busy ||
                  (progTransitionModal.nextStatus === 'Archived' &&
                    progTransitionReason.trim().length < 3)
                }
                onClick={async () => {
                  setBusy(true);
                  setNotice(null);
                  try {
                    await transitionPreventiveCareProgrammeStatus({
                      programmeId: progTransitionModal.prog.id,
                      nextStatus: progTransitionModal.nextStatus,
                      reason: progTransitionReason.trim() || undefined,
                    });
                    setProgTransitionModal(null);
                    setNotice({
                      type: 'ok',
                      text: `Programme updated to ${progTransitionModal.nextStatus}.`,
                    });
                  } catch (err: any) {
                    setNotice({ type: 'err', text: err?.message || 'Update failed.' });
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-45"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL: REVOKE SHARE FROM LOG TABLE                               */}
      {/* ================================================================ */}
      {revokeShareModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-5 space-y-3.5 text-xs">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Revoke Shared Guide
            </h3>
            <p className="text-slate-600 dark:text-slate-300">
              Provide a clear audit reason to revoke this shared health guide link from the
              patient&apos;s portal.
            </p>
            <input
              type="text"
              value={revokeShareReason}
              onChange={(e) => setRevokeShareReason(e.target.value)}
              placeholder="Mandatory reason..."
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRevokeShareModal(null)}
                className="px-3.5 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || revokeShareReason.trim().length < 3}
                onClick={async () => {
                  setBusy(true);
                  setNotice(null);
                  try {
                    await revokePatientEducationShare({
                      shareId: revokeShareModal,
                      reason: revokeShareReason,
                    });
                    setRevokeShareModal(null);
                    setNotice({ type: 'ok', text: 'Shared guide access revoked.' });
                  } catch (err: any) {
                    setNotice({ type: 'err', text: err?.message || 'Revoke failed.' });
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer disabled:opacity-45"
              >
                Confirm Revoke
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
