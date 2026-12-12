/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  BarChart3,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Download,
  HeartHandshake,
  Lock,
  MessageSquareHeart,
  PauseCircle,
  PlayCircle,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Star,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  ComplaintPriority,
  FeedbackFollowUpStatus,
  LoyaltyEarningRule,
  LoyaltyEligibleActivityCategory,
  LoyaltyProgrammeLifecycleStatus,
  OutreachProgrammeStatus,
  OutreachProgrammeType,
  OutreachRegistrationStatus,
  SurveyCategory,
  SurveyQuestionDefinition,
  SurveyTemplateRecord,
} from '../../types/clinic';
import {
  DEFAULT_GOVERNED_LOYALTY_RULES,
  MIN_ANALYTICS_GROUP_SIZE,
  SATISFACTION_OUTREACH_DISCLOSURES,
  SURVEY_CATEGORY_LABELS,
} from '../../lib/patientSatisfactionOutreach';

interface PanelCommonProps {
  selectedBranch?: string;
}

const RestrictedAccessNotice: React.FC<{ title: string; description: string }> = ({
  title,
  description,
}) => (
  <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-6 text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-100">
    <div className="flex items-start gap-3">
      <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
      <div>
        <h3 className="text-base font-semibold">{title}</h3>
        <p className="mt-1 text-sm text-amber-800 dark:text-amber-200/90">{description}</p>
      </div>
    </div>
  </div>
);

const StatusBanner: React.FC<{
  successMsg: string | null;
  errorMsg: string | null;
  onDismiss: () => void;
}> = ({ successMsg, errorMsg, onDismiss }) => {
  if (!successMsg && !errorMsg) return null;
  return (
    <div
      className={`mb-4 flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
        errorMsg
          ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200'
          : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200'
      }`}
    >
      <div className="flex items-center gap-2">
        {errorMsg ? (
          <AlertCircle className="h-4 w-4 shrink-0" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0" />
        )}
        <span>{errorMsg || successMsg}</span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="rounded p-1 hover:bg-black/5 dark:hover:bg-white/10"
        aria-label="Dismiss notice"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
};

// ============================================================================
// 1. SATISFACTION SURVEY TEMPLATES & IMMUTABLE RESPONSES PANEL
// ============================================================================

export const SatisfactionSurveysPanel: React.FC<PanelCommonProps> = ({ selectedBranch = 'all' }) => {
  const { currentUser } = useAuth();
  const { language, t } = useLanguage();
  const {
    branches,
    surveyTemplates,
    surveyResponses,
    saveSurveyTemplateAction,
    transitionSurveyTemplateStatusAction,
    createFeedbackFollowUpAction,
  } = useData();

  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<SurveyTemplateRecord | null>(null);

  const [category, setCategory] = useState<SurveyCategory>('consultation_experience');
  const [titleEn, setTitleEn] = useState('');
  const [titleHi, setTitleHi] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [descriptionHi, setDescriptionHi] = useState('');
  const [consentEn, setConsentEn] = useState(
    'Your participation is voluntary and separate from clinical care reminders.'
  );
  const [consentHi, setConsentHi] = useState(
    'आपकी भागीदारी स्वैच्छिक है और क्लिनिकल देखभाल अनुस्मारकों से अलग है।'
  );
  const [branchScope, setBranchScope] = useState<string>('all');
  const [allowAnonymous, setAllowAnonymous] = useState(true);
  const [publishDate, setPublishDate] = useState(new Date().toISOString().slice(0, 10));
  const [expiryDate, setExpiryDate] = useState(
    new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10)
  );
  const [questionEn, setQuestionEn] = useState('How clear and courteous was the clinic service?');
  const [questionHi, setQuestionHi] = useState('क्लिनिक सेवा कितनी स्पष्ट और विनम्र थी?');
  const [changeNotes, setChangeNotes] = useState('Initial versioned bilingual survey template');
  const [busy, setBusy] = useState(false);

  const role = currentUser?.role;
  const canManageTemplates =
    role === 'Admin' || role === 'Receptionist' || Boolean(currentUser?.crmAuthorized);

  if (role === 'Accountant') {
    return (
      <RestrictedAccessNotice
        title={t.patientSatisfactionOutreach.accountantRestrictedTitle}
        description={t.patientSatisfactionOutreach.accountantRestrictedDesc}
      />
    );
  }

  const scopedTemplates = useMemo(
    () =>
      selectedBranch === 'all'
        ? surveyTemplates
        : surveyTemplates.filter((x) => x.branchScope === 'all' || x.branchScope === selectedBranch),
    [surveyTemplates, selectedBranch]
  );

  const scopedResponses = useMemo(
    () =>
      selectedBranch === 'all'
        ? surveyResponses
        : surveyResponses.filter((r) => r.branchId === selectedBranch),
    [surveyResponses, selectedBranch]
  );

  const openCreateModal = () => {
    setEditingTemplate(null);
    setCategory('consultation_experience');
    setTitleEn('');
    setTitleHi('');
    setDescriptionEn('');
    setDescriptionHi('');
    setBranchScope(selectedBranch === 'all' ? 'all' : selectedBranch);
    setAllowAnonymous(true);
    setChangeNotes('Initial bilingual survey version');
    setShowModal(true);
  };

  const openEditModal = (tmpl: SurveyTemplateRecord) => {
    setEditingTemplate(tmpl);
    setCategory(tmpl.category);
    setTitleEn(tmpl.titleEn);
    setTitleHi(tmpl.titleHi);
    setDescriptionEn(tmpl.descriptionEn);
    setDescriptionHi(tmpl.descriptionHi);
    setConsentEn(tmpl.consentExplanationEn);
    setConsentHi(tmpl.consentExplanationHi);
    setBranchScope(tmpl.branchScope);
    setAllowAnonymous(tmpl.allowAnonymous);
    setPublishDate(tmpl.publishDate);
    setExpiryDate(tmpl.expiryDate);
    setQuestionEn(tmpl.questions[0]?.promptEn || '');
    setQuestionHi(tmpl.questions[0]?.promptHi || '');
    setChangeNotes('');
    setShowModal(true);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const questions: SurveyQuestionDefinition[] = editingTemplate?.questions?.length
        ? editingTemplate.questions.map((q, idx) =>
            idx === 0 ? { ...q, promptEn: questionEn, promptHi: questionHi } : q
          )
        : [
            {
              id: `q_${Date.now()}_1`,
              promptEn: questionEn,
              promptHi: questionHi,
              type: 'rating_1_5',
              required: true,
            },
          ];

      const saved = await saveSurveyTemplateAction({
        existingId: editingTemplate?.id,
        category,
        titleEn,
        titleHi,
        descriptionEn: descriptionEn || titleEn,
        descriptionHi: descriptionHi || titleHi,
        consentExplanationEn: consentEn,
        consentExplanationHi: consentHi,
        branchScope,
        allowAnonymous,
        requireExplicitConsent: true,
        publishDate,
        expiryDate,
        status: editingTemplate?.status || 'Draft',
        questions,
        changeNotes: changeNotes || 'Template revision',
      });
      setSuccessMsg(`Saved survey template ${saved.templateCode} (v${saved.version}).`);
      setShowModal(false);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not save survey template.');
    } finally {
      setBusy(false);
    }
  };

  const handleTransition = async (templateId: string, nextStatus: 'Draft' | 'Published' | 'Archived') => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const updated = await transitionSurveyTemplateStatusAction({ templateId, nextStatus });
      setSuccessMsg(`Template ${updated.templateCode} is now ${updated.status}.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update template status.');
    }
  };

  const handleLogFollowUp = async (resp: (typeof scopedResponses)[number]) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const created = await createFeedbackFollowUpAction({
        sourceType: 'survey_response',
        sourceRecordId: resp.id,
        sourceReferenceCode: resp.responseCode,
        branchId: resp.branchId,
        department: resp.department,
        category: resp.category,
        patientId: resp.anonymous ? undefined : resp.patientId,
        patientUid: resp.anonymous ? undefined : resp.patientUid,
        patientCode: resp.anonymous ? undefined : resp.patientCode,
        anonymous: resp.anonymous,
        overallRating: resp.overallRating,
        initialNotes: `Initiated service recovery review from survey response ${resp.responseCode} (${resp.overallRating}/5).`,
      });
      setSuccessMsg(`Opened service recovery follow-up ${created.followUpCode}.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not initiate follow-up.');
    }
  };

  return (
    <div className="space-y-6">
      <StatusBanner
        successMsg={successMsg}
        errorMsg={errorMsg}
        onDismiss={() => {
          setSuccessMsg(null);
          setErrorMsg(null);
        }}
      />

      <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-4 text-sm text-teal-900 dark:border-teal-800/50 dark:bg-teal-950/30 dark:text-teal-100">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
          <div className="space-y-1">
            <p className="font-medium">{t.patientSatisfactionOutreach.anonymousNotice}</p>
            <p className="text-xs opacity-90">{t.patientSatisfactionOutreach.phiWarning}</p>
          </div>
        </div>
      </div>

      {/* Survey Templates */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {t.patientSatisfactionOutreach.surveysTab} ({scopedTemplates.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Bilingual (EN/HI), versioned, consent-aware templates with publish and expiry windows.
            </p>
          </div>
          {canManageTemplates && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A2540] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#13385c] dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              <Plus className="h-4 w-4" />
              {t.patientSatisfactionOutreach.newSurveyBtn}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {scopedTemplates.map((tmpl) => (
            <div
              key={tmpl.id}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-900/40"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400">
                    {tmpl.templateCode} · v{tmpl.version}
                  </span>
                  <h4 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                    {language === 'hi' ? tmpl.titleHi : tmpl.titleEn}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {SURVEY_CATEGORY_LABELS[tmpl.category]?.[language] || tmpl.category}
                  </p>
                </div>
                <span
                  className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                    tmpl.status === 'Published'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                      : tmpl.status === 'Archived'
                      ? 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                  }`}
                >
                  {tmpl.status}
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                {language === 'hi' ? tmpl.descriptionHi : tmpl.descriptionEn}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Window: {tmpl.publishDate} → {tmpl.expiryDate}
                </span>
                <span>· {tmpl.questions.length} Qs</span>
                {tmpl.allowAnonymous && (
                  <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                    Anonymous Allowed
                  </span>
                )}
              </div>
              {canManageTemplates && (
                <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-200 pt-3 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => openEditModal(tmpl)}
                    className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    Revise Version
                  </button>
                  {tmpl.status !== 'Published' && (
                    <button
                      type="button"
                      onClick={() => handleTransition(tmpl.id, 'Published')}
                      className="rounded bg-teal-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-teal-700"
                    >
                      Publish
                    </button>
                  )}
                  {tmpl.status !== 'Archived' && (
                    <button
                      type="button"
                      onClick={() => handleTransition(tmpl.id, 'Archived')}
                      className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300"
                    >
                      Archive
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Immutable Survey Responses */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Immutable Survey Responses ({scopedResponses.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Original patient responses are locked against silent edits or deletion. Anonymous entries redact patient identity.
            </p>
          </div>
        </div>

        {scopedResponses.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
            {t.patientSatisfactionOutreach.noRecordsFound}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  <th className="py-2 pr-3">Ref</th>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3">Identity</th>
                  <th className="py-2 pr-3">Rating</th>
                  <th className="py-2 pr-3">Comment</th>
                  <th className="py-2 pr-3">Submitted</th>
                  <th className="py-2 text-right">Recovery</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                {scopedResponses.map((resp) => (
                  <tr key={resp.id} className="text-slate-800 dark:text-slate-200">
                    <td className="py-2.5 pr-3 font-mono text-xs font-semibold">{resp.responseCode}</td>
                    <td className="py-2.5 pr-3 text-xs">
                      {SURVEY_CATEGORY_LABELS[resp.category]?.[language] || resp.category}
                    </td>
                    <td className="py-2.5 pr-3 text-xs">
                      {resp.anonymous ? (
                        <span className="inline-flex items-center gap-1 rounded bg-slate-200 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                          <Lock className="h-3 w-3" /> Anonymous
                        </span>
                      ) : (
                        <span className="font-mono">{resp.patientCode || resp.patientId}</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                        <Star className="h-3.5 w-3.5 fill-current" /> {resp.overallRating}/5
                      </span>
                    </td>
                    <td className="max-w-xs truncate py-2.5 pr-3 text-xs text-slate-600 dark:text-slate-300">
                      {resp.optionalComment || '—'}
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-slate-500">
                      {resp.submittedAt.slice(0, 10)}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleLogFollowUp(resp)}
                        className="rounded border border-teal-600 px-2.5 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50 dark:border-teal-500 dark:text-teal-300 dark:hover:bg-teal-950/40"
                      >
                        {t.patientSatisfactionOutreach.newFollowUpBtn}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Survey Template Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                {editingTemplate
                  ? `Revise ${editingTemplate.templateCode} (v${editingTemplate.version + 1})`
                  : t.patientSatisfactionOutreach.newSurveyBtn}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveTemplate} className="space-y-3 text-sm">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as SurveyCategory)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                  >
                    {Object.entries(SURVEY_CATEGORY_LABELS).map(([key, labels]) => (
                      <option key={key} value={key}>
                        {labels[language]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Branch Scope
                  </label>
                  <select
                    value={branchScope}
                    onChange={(e) => setBranchScope(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="all">All Clinic Branches</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Title (English) *
                  </label>
                  <input
                    required
                    value={titleEn}
                    onChange={(e) => setTitleEn(e.target.value)}
                    placeholder="e.g. Outpatient Consultation Experience"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Title (Hindi) *
                  </label>
                  <input
                    required
                    value={titleHi}
                    onChange={(e) => setTitleHi(e.target.value)}
                    placeholder="उदा. परामर्श अनुभव सर्वेक्षण"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Primary Question (English) *
                  </label>
                  <input
                    required
                    value={questionEn}
                    onChange={(e) => setQuestionEn(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Primary Question (Hindi) *
                  </label>
                  <input
                    required
                    value={questionHi}
                    onChange={(e) => setQuestionHi(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Publish Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={publishDate}
                    onChange={(e) => setPublishDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Expiry Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={allowAnonymous}
                  onChange={(e) => setAllowAnonymous(e.target.checked)}
                />
                Allow optional anonymous patient submissions
              </label>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Version Change Notes *
                </label>
                <input
                  required
                  value={changeNotes}
                  onChange={(e) => setChangeNotes(e.target.value)}
                  placeholder="Describe what changed in this version"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 dark:border-slate-600 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-[#0A2540] px-4 py-2 text-sm font-medium text-white hover:bg-[#13385c] disabled:opacity-50 dark:bg-teal-600"
                >
                  {busy ? 'Saving...' : 'Save Template'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 2. PATIENT EXPERIENCE FOLLOW-UP & COMPLAINT ESCALATION PANEL
// ============================================================================

export const ExperienceFollowUpPanel: React.FC<PanelCommonProps> = ({ selectedBranch = 'all' }) => {
  const { currentUser } = useAuth();
  const { t } = useLanguage();
  const {
    staff,
    complaintCategories,
    feedbackFollowUps,
    updateFeedbackFollowUpAction,
    escalateFeedbackFollowUpToComplaintAction,
  } = useData();

  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeFollowUpId, setActiveFollowUpId] = useState<string | null>(null);
  const [nextStatus, setNextStatus] = useState<FeedbackFollowUpStatus>('Follow-up Assigned');
  const [assignedStaffId, setAssignedStaffId] = useState('');
  const [actionNotes, setActionNotes] = useState('');
  const [resolutionSummary, setResolutionSummary] = useState('');
  const [escalatingId, setEscalatingId] = useState<string | null>(null);
  const [escalateCatId, setEscalateCatId] = useState(complaintCategories[0]?.id || '');
  const [escalatePriority, setEscalatePriority] = useState<ComplaintPriority>('High');
  const [escalateDesc, setEscalateDesc] = useState('');

  if (currentUser?.role === 'Accountant') {
    return (
      <RestrictedAccessNotice
        title={t.patientSatisfactionOutreach.accountantRestrictedTitle}
        description={t.patientSatisfactionOutreach.accountantRestrictedDesc}
      />
    );
  }

  const scopedFollowUps = useMemo(
    () =>
      selectedBranch === 'all'
        ? feedbackFollowUps
        : feedbackFollowUps.filter((f) => f.branchId === selectedBranch),
    [feedbackFollowUps, selectedBranch]
  );

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFollowUpId) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const assigned = staff.find((s) => s.id === assignedStaffId || s.uid === assignedStaffId);
      const updated = await updateFeedbackFollowUpAction({
        followUpId: activeFollowUpId,
        nextStatus,
        notes: actionNotes,
        assignedToUid: assigned?.uid || assigned?.id,
        assignedToName: assigned?.name,
        assignedToRole: assigned?.role,
        resolutionSummary: nextStatus === 'Resolved' ? resolutionSummary : undefined,
      });
      setSuccessMsg(`Updated ${updated.followUpCode} → ${updated.status}.`);
      setActiveFollowUpId(null);
      setActionNotes('');
      setResolutionSummary('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update follow-up.');
    }
  };

  const handleEscalate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!escalatingId) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await escalateFeedbackFollowUpToComplaintAction({
        followUpId: escalatingId,
        categoryId: escalateCatId || complaintCategories[0]?.id || 'cat-service',
        priority: escalatePriority,
        description: escalateDesc,
        notes: `Escalated to Complaint Management (${resPlaceholder(escalatePriority)}).`,
      });
      setSuccessMsg(
        `Escalated ${res.followUp.followUpCode} to Complaint ${res.complaint.complaintNumber} without altering original feedback.`
      );
      setEscalatingId(null);
      setEscalateDesc('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to escalate follow-up to complaint.');
    }
  };

  return (
    <div className="space-y-4">
      <StatusBanner
        successMsg={successMsg}
        errorMsg={errorMsg}
        onDismiss={() => {
          setSuccessMsg(null);
          setErrorMsg(null);
        }}
      />

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="mb-4">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            {t.patientSatisfactionOutreach.followUpsTab} ({scopedFollowUps.length})
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Service recovery workflow with append-only resolution history. Original patient feedback is never silently modified or deleted.
          </p>
        </div>

        {scopedFollowUps.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
            {t.patientSatisfactionOutreach.noRecordsFound}
          </p>
        ) : (
          <div className="space-y-3">
            {scopedFollowUps.map((fup) => (
              <div
                key={fup.id}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-900/40"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400">
                        {fup.followUpCode}
                      </span>
                      <span className="text-xs text-slate-500">
                        Source: {fup.sourceReferenceCode} ({fup.overallRating}/5)
                      </span>
                      <span className="rounded bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                        {fup.status}
                      </span>
                      {fup.escalatedComplaintNumber && (
                        <span className="rounded bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                          Complaint: {fup.escalatedComplaintNumber}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      Contact Consent Check:{' '}
                      <strong>
                        {fup.anonymous
                          ? 'Anonymous (Identity Redacted — No Direct Outreach)'
                          : fup.patientContactAllowed
                          ? 'Direct Follow-Up Permitted'
                          : 'Restricted by Patient Communication Preferences'}
                      </strong>
                    </p>
                    {fup.assignedToName && (
                      <p className="text-xs text-slate-500">
                        Assigned to: {fup.assignedToName} ({fup.assignedToRole})
                      </p>
                    )}
                    {fup.patientAcknowledgedAt && (
                      <p className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        Patient acknowledged on {fup.patientAcknowledgedAt.slice(0, 10)}: {fup.patientAcknowledgementNote}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveFollowUpId(fup.id);
                        setNextStatus(fup.status === 'Under Review' ? 'Follow-up Assigned' : 'Resolved');
                      }}
                      className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200"
                    >
                      Update / Resolve
                    </button>
                    {!fup.anonymous && !fup.escalatedComplaintId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEscalatingId(fup.id);
                          setEscalateDesc(
                            `Escalated from patient experience follow-up ${fup.followUpCode} (${fup.sourceReferenceCode}).`
                          );
                        }}
                        className="rounded border border-rose-300 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-700 dark:text-rose-300"
                      >
                        {t.patientSatisfactionOutreach.escalateComplaintBtn}
                      </button>
                    )}
                  </div>
                </div>
                {fup.history.length > 0 && (
                  <div className="mt-3 border-t border-slate-200 pt-2 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    Latest entry: <strong>{fup.history[fup.history.length - 1].action}</strong> by{' '}
                    {fup.history[fup.history.length - 1].actorName} —{' '}
                    {fup.history[fup.history.length - 1].notes}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Update Modal */}
      {activeFollowUpId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <h3 className="mb-3 text-base font-semibold text-slate-900 dark:text-white">
              Update Experience Follow-Up
            </h3>
            <form onSubmit={handleUpdate} className="space-y-3 text-sm">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Next Status
                </label>
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as FeedbackFollowUpStatus)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                >
                  <option value="Under Review">Under Review</option>
                  <option value="Follow-up Assigned">Follow-up Assigned</option>
                  <option value="In Recovery">In Recovery</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Assign Staff (Optional)
                </label>
                <select
                  value={assignedStaffId}
                  onChange={(e) => setAssignedStaffId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                >
                  <option value="">Unchanged</option>
                  {staff
                    .filter((s) => s.role !== 'Accountant')
                    .map((s) => (
                      <option key={s.id} value={s.uid || s.id}>
                        {s.name} ({s.role})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Append-Only History Notes *
                </label>
                <textarea
                  required
                  rows={2}
                  value={actionNotes}
                  onChange={(e) => setActionNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                />
              </div>
              {nextStatus === 'Resolved' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Resolution Summary *
                  </label>
                  <textarea
                    required
                    rows={2}
                    value={resolutionSummary}
                    onChange={(e) => setResolutionSummary(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveFollowUpId(null)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-600 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0A2540] px-4 py-1.5 text-sm font-medium text-white dark:bg-teal-600"
                >
                  Save Update
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Escalate to Complaint Modal */}
      {escalatingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <h3 className="mb-3 text-base font-semibold text-rose-700 dark:text-rose-400">
              {t.patientSatisfactionOutreach.escalateComplaintBtn}
            </h3>
            <form onSubmit={handleEscalate} className="space-y-3 text-sm">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Complaint Category
                </label>
                <select
                  value={escalateCatId}
                  onChange={(e) => setEscalateCatId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                >
                  {complaintCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Priority
                </label>
                <select
                  value={escalatePriority}
                  onChange={(e) => setEscalatePriority(e.target.value as ComplaintPriority)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                >
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Urgent">Urgent</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Escalation Summary *
                </label>
                <textarea
                  required
                  rows={3}
                  value={escalateDesc}
                  onChange={(e) => setEscalateDesc(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEscalatingId(null)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-600 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-rose-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-rose-700"
                >
                  Confirm Escalation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

function resPlaceholder(priority: ComplaintPriority): string {
  return `priority=${priority}`;
}

// ============================================================================
// 3. GOVERNED NON-CASH LOYALTY PANEL
// ============================================================================

export const GovernedLoyaltyPanel: React.FC<PanelCommonProps> = () => {
  const { currentUser } = useAuth();
  const { language, t } = useLanguage();
  const {
    patients,
    governedLoyaltyConfig,
    loyaltyLedger,
    updateGovernedLoyaltyPolicyAction,
    awardGovernedLoyaltyPointsAction,
    adjustGovernedLoyaltyPointsAction,
  } = useData();

  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [policyStatusReason, setPolicyStatusReason] = useState('');
  const [awardPatientId, setAwardPatientId] = useState('');
  const [awardActivity, setAwardActivity] = useState<
    Exclude<LoyaltyEligibleActivityCategory, 'admin_manual_correction'>
  >('health_education_attendance');
  const [awardRefId, setAwardRefId] = useState('');
  const [awardExplanation, setAwardExplanation] = useState('');

  const [adjPatientId, setAdjPatientId] = useState('');
  const [adjDelta, setAdjDelta] = useState<number>(10);
  const [adjReason, setAdjReason] = useState('');

  const isAdmin = currentUser?.role === 'Admin';
  const canAward =
    isAdmin || currentUser?.role === 'Receptionist' || Boolean(currentUser?.crmAuthorized);
  const lifecycle = governedLoyaltyConfig.lifecycleStatus || (governedLoyaltyConfig.enabled ? 'Active' : 'Paused');
  const rules: LoyaltyEarningRule[] =
    governedLoyaltyConfig.eligibleActivities && governedLoyaltyConfig.eligibleActivities.length > 0
      ? governedLoyaltyConfig.eligibleActivities
      : DEFAULT_GOVERNED_LOYALTY_RULES;

  const handleLifecycleChange = async (nextStatus: LoyaltyProgrammeLifecycleStatus) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await updateGovernedLoyaltyPolicyAction({
        programName: governedLoyaltyConfig.programName,
        lifecycleStatus: nextStatus,
        expiryDays: governedLoyaltyConfig.expiryDays,
        eligibleActivities: rules,
        termsAndConditions: governedLoyaltyConfig.termsAndConditions,
        nonCashOnly: true,
        nonTransferable: true,
        pausedOrClosedReason:
          nextStatus === 'Active' ? undefined : policyStatusReason || `Admin governance status changed to ${nextStatus}`,
      });
      setSuccessMsg(`Loyalty programme status updated to ${nextStatus}.`);
      setPolicyStatusReason('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update loyalty policy.');
    }
  };

  const handleAward = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const entry = await awardGovernedLoyaltyPointsAction({
        patientId: awardPatientId,
        activityCategory: awardActivity,
        referenceId: awardRefId,
        explanation: awardExplanation,
      });
      setSuccessMsg(`Awarded +${entry.pointsDelta} non-cash points (${entry.entryCode}).`);
      setAwardRefId('');
      setAwardExplanation('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to award non-cash points.');
    }
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const entry = await adjustGovernedLoyaltyPointsAction({
        patientId: adjPatientId,
        pointsDelta: Number(adjDelta),
        reason: adjReason,
      });
      setSuccessMsg(`Recorded Admin adjustment (${entry.entryCode}): ${entry.pointsDelta} pts.`);
      setAdjReason('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to record manual adjustment.');
    }
  };

  return (
    <div className="space-y-6">
      <StatusBanner
        successMsg={successMsg}
        errorMsg={errorMsg}
        onDismiss={() => {
          setSuccessMsg(null);
          setErrorMsg(null);
        }}
      />

      <div className="rounded-xl border border-indigo-200 bg-indigo-50/80 p-4 text-sm text-indigo-950 dark:border-indigo-800/60 dark:bg-indigo-950/30 dark:text-indigo-100">
        <div className="flex items-start gap-2.5">
          <Award className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-400" />
          <div>
            <p className="font-semibold">{governedLoyaltyConfig.programName}</p>
            <p className="mt-1 text-xs">{t.patientSatisfactionOutreach.nonCashBanner}</p>
          </div>
        </div>
      </div>

      {/* Policy Governance Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Programme Governance Status:{' '}
              <span
                className={
                  lifecycle === 'Active'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : lifecycle === 'Paused'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-rose-600 dark:text-rose-400'
                }
              >
                {lifecycle}
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Expiry Policy: {governedLoyaltyConfig.expiryDays} days · Strictly Non-Cash &amp; Non-Transferable · Zero Financial Liability
            </p>
          </div>
          {isAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={policyStatusReason}
                onChange={(e) => setPolicyStatusReason(e.target.value)}
                placeholder="Governance reason (required for Pause/Close)"
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-600 dark:bg-slate-900 dark:text-white"
              />
              {lifecycle !== 'Active' && (
                <button
                  type="button"
                  onClick={() => handleLifecycleChange('Active')}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  <PlayCircle className="h-3.5 w-3.5" />
                  {t.patientSatisfactionOutreach.resumeLoyaltyBtn}
                </button>
              )}
              {lifecycle === 'Active' && (
                <button
                  type="button"
                  onClick={() => handleLifecycleChange('Paused')}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
                >
                  <PauseCircle className="h-3.5 w-3.5" />
                  {t.patientSatisfactionOutreach.pauseLoyaltyBtn}
                </button>
              )}
              {lifecycle !== 'Closed' && (
                <button
                  type="button"
                  onClick={() => handleLifecycleChange('Closed')}
                  className="rounded-lg border border-rose-400 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:text-rose-300"
                >
                  {t.patientSatisfactionOutreach.closeLoyaltyBtn}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Eligible Non-Clinical Rules */}
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {rules.map((rule) => (
            <div
              key={rule.id}
              className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-900/40"
            >
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  {language === 'hi' ? rule.labelHi : rule.labelEn}
                </p>
                <p className="text-[11px] text-slate-500">
                  Non-Clinical Verified · Cap: {rule.maxAwardsPerMonth}/month
                </p>
              </div>
              <span className="rounded bg-teal-100 px-2 py-0.5 text-xs font-bold text-teal-800 dark:bg-teal-900/40 dark:text-teal-300">
                +{rule.pointsAwarded} pts
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Award & Admin Adjustment Forms */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {canAward && (
          <form
            onSubmit={handleAward}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800"
          >
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
              Award Non-Clinical Appreciation Points
            </h4>
            <select
              required
              value={awardPatientId}
              onChange={(e) => setAwardPatientId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-white"
            >
              <option value="">Select Patient...</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.patientId})
                </option>
              ))}
            </select>
            <select
              value={awardActivity}
              onChange={(e) =>
                setAwardActivity(
                  e.target.value as Exclude<LoyaltyEligibleActivityCategory, 'admin_manual_correction'>
                )
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-white"
            >
              {rules
                .filter((r) => r.activityCategory !== 'admin_manual_correction')
                .map((r) => (
                  <option key={r.id} value={r.activityCategory}>
                    {language === 'hi' ? r.labelHi : r.labelEn} (+{r.pointsAwarded} pts)
                  </option>
                ))}
            </select>
            <input
              required
              value={awardRefId}
              onChange={(e) => setAwardRefId(e.target.value)}
              placeholder="Unique Activity Reference ID (prevents duplicates)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-white"
            />
            <input
              required
              value={awardExplanation}
              onChange={(e) => setAwardExplanation(e.target.value)}
              placeholder="Transparent non-clinical explanation"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#0A2540] px-4 py-2 text-sm font-medium text-white hover:bg-[#13385c] dark:bg-teal-600"
            >
              Issue Non-Cash Points
            </button>
          </form>
        )}

        {isAdmin && (
          <form
            onSubmit={handleAdjust}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800"
          >
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
              Admin Manual Ledger Correction (Append-Only)
            </h4>
            <select
              required
              value={adjPatientId}
              onChange={(e) => setAdjPatientId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-white"
            >
              <option value="">Select Patient...</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.patientId})
                </option>
              ))}
            </select>
            <input
              type="number"
              required
              value={adjDelta}
              onChange={(e) => setAdjDelta(Number(e.target.value))}
              placeholder="Points delta (positive or negative integer)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-white"
            />
            <input
              required
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              placeholder="Authorized governance correction reason"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Append Adjustment Entry
            </button>
          </form>
        )}
      </div>

      {/* Recent Ledger Entries */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h4 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
          Append-Only Non-Cash Loyalty Ledger ({loyaltyLedger.length})
        </h4>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 uppercase text-slate-500 dark:border-slate-700">
                <th className="py-2 pr-3">Code</th>
                <th className="py-2 pr-3">Patient</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">Delta</th>
                <th className="py-2 pr-3">Balance</th>
                <th className="py-2 pr-3">Reason</th>
                <th className="py-2">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
              {loyaltyLedger.slice(0, 20).map((entry) => (
                <tr key={entry.id} className="text-slate-700 dark:text-slate-200">
                  <td className="py-2 pr-3 font-mono font-semibold">{entry.entryCode}</td>
                  <td className="py-2 pr-3">{entry.patientName}</td>
                  <td className="py-2 pr-3">{entry.type}</td>
                  <td
                    className={`py-2 pr-3 font-semibold ${
                      entry.pointsDelta >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {entry.pointsDelta >= 0 ? `+${entry.pointsDelta}` : entry.pointsDelta}
                  </td>
                  <td className="py-2 pr-3 font-semibold">{entry.balanceAfter}</td>
                  <td className="max-w-xs truncate py-2 pr-3">{entry.reason}</td>
                  <td className="py-2 text-slate-500">{entry.createdAt.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 4. COMMUNITY OUTREACH PROGRAMMES & CONSENT-GATED REGISTRATIONS PANEL
// ============================================================================

export const CommunityOutreachPanel: React.FC<PanelCommonProps> = ({ selectedBranch = 'all' }) => {
  const { currentUser } = useAuth();
  const { language, t } = useLanguage();
  const {
    branches,
    patientEducationResources,
    outreachProgrammes,
    outreachRegistrations,
    saveOutreachProgrammeAction,
    transitionOutreachProgrammeStatusAction,
    updateOutreachRegistrationStatusAction,
  } = useData();

  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);

  const [titleEn, setTitleEn] = useState('');
  const [titleHi, setTitleHi] = useState('');
  const [descEn, setDescEn] = useState('');
  const [descHi, setDescHi] = useState('');
  const [progType, setProgType] = useState<OutreachProgrammeType>('Health Education Workshop');
  const [branchId, setBranchId] = useState(branches[0]?.id || 'branch-main');
  const [department, setDepartment] = useState('Community Health & General Medicine');
  const [eventDate, setEventDate] = useState(
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  );
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('12:00');
  const [venue, setVenue] = useState('Main Clinic Seminar Hall');
  const [capacity, setCapacity] = useState(40);
  const [linkedResourceIds, setLinkedResourceIds] = useState<string[]>([]);

  const role = currentUser?.role;
  if (role === 'Accountant' || (role === 'Pharmacist' && !currentUser?.crmAuthorized)) {
    return (
      <RestrictedAccessNotice
        title={t.patientSatisfactionOutreach.accountantRestrictedTitle}
        description={t.patientSatisfactionOutreach.accountantRestrictedDesc}
      />
    );
  }

  const canManage =
    role === 'Admin' || role === 'Doctor' || role === 'Receptionist' || Boolean(currentUser?.crmAuthorized);

  const scopedProgrammes = useMemo(
    () =>
      selectedBranch === 'all'
        ? outreachProgrammes
        : outreachProgrammes.filter((p) => p.branchId === selectedBranch),
    [outreachProgrammes, selectedBranch]
  );

  const scopedRegistrations = useMemo(
    () =>
      selectedBranch === 'all'
        ? outreachRegistrations
        : outreachRegistrations.filter((r) => r.branchId === selectedBranch),
    [outreachRegistrations, selectedBranch]
  );

  const handleSaveProgramme = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const saved = await saveOutreachProgrammeAction({
        titleEn,
        titleHi,
        descriptionEn: descEn || titleEn,
        descriptionHi: descHi || titleHi,
        programmeType: progType,
        branchId,
        department,
        eventDate,
        startTime,
        endTime,
        venue,
        capacity: Number(capacity),
        assignedStaff: currentUser
          ? [
              {
                staffUid: currentUser.uid || currentUser.id,
                staffName: currentUser.name,
                role: currentUser.role,
                assignmentRole: 'Programme Coordinator',
              },
            ]
          : [],
        linkedEducationResourceIds: linkedResourceIds,
        status: 'Draft',
      });
      setSuccessMsg(`Created outreach programme ${saved.programmeCode}.`);
      setShowCreateModal(false);
      setTitleEn('');
      setTitleHi('');
      setDescEn('');
      setDescHi('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save community outreach programme.');
    }
  };

  const handleStatusChange = async (
    programmeId: string,
    nextStatus: OutreachProgrammeStatus
  ) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const updated = await transitionOutreachProgrammeStatusAction({
        programmeId,
        nextStatus,
        completionReviewNotes:
          nextStatus === 'Completed'
            ? 'Outreach session completed, attendance reconciled, and educational resources shared.'
            : undefined,
      });
      setSuccessMsg(`Programme ${updated.programmeCode} updated to ${updated.status}.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update programme status.');
    }
  };

  const handleAttendance = async (regId: string, nextStatus: OutreachRegistrationStatus) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const updated = await updateOutreachRegistrationStatusAction({
        registrationId: regId,
        nextStatus,
      });
      setSuccessMsg(`Registration ${updated.registrationCode} marked ${updated.status}.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update registration status.');
    }
  };

  return (
    <div className="space-y-6">
      <StatusBanner
        successMsg={successMsg}
        errorMsg={errorMsg}
        onDismiss={() => {
          setSuccessMsg(null);
          setErrorMsg(null);
        }}
      />

      <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 text-sm text-sky-900 dark:border-sky-800/50 dark:bg-sky-950/30 dark:text-sky-100">
        <div className="flex items-start gap-2.5">
          <HeartHandshake className="mt-0.5 h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" />
          <p className="text-xs leading-relaxed">
            {t.patientSatisfactionOutreach.consentSeparationBanner}
          </p>
        </div>
      </div>

      {/* Outreach Programmes */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {t.patientSatisfactionOutreach.outreachTab} ({scopedProgrammes.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Consent-based community health workshops linked to approved patient education resources. Patients are never auto-registered.
            </p>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A2540] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#13385c] dark:bg-teal-600"
            >
              <Plus className="h-4 w-4" />
              {t.patientSatisfactionOutreach.newProgrammeBtn}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {scopedProgrammes.map((prog) => {
            const regs = scopedRegistrations.filter((r) => r.programmeId === prog.id);
            const activeRegCount = regs.filter(
              (r) => r.status === 'Registered' || r.status === 'Attended'
            ).length;
            return (
              <div
                key={prog.id}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-900/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400">
                      {prog.programmeCode} · {prog.programmeType}
                    </span>
                    <h4 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                      {language === 'hi' ? prog.titleHi : prog.titleEn}
                    </h4>
                  </div>
                  <span className="rounded bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                    {prog.status}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {language === 'hi' ? prog.descriptionHi : prog.descriptionEn}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" /> {prog.eventDate} ({prog.startTime}–{prog.endTime})
                  </span>
                  <span>Venue: {prog.venue}</span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" /> {activeRegCount}/{prog.capacity}
                  </span>
                </div>
                {prog.linkedEducationResourceIds.length > 0 && (
                  <p className="mt-1.5 text-[11px] text-teal-700 dark:text-teal-400">
                    Linked Education Guides: {prog.linkedEducationResourceIds.length}
                  </p>
                )}
                {canManage && (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-200 pt-3 dark:border-slate-700">
                    {prog.status === 'Draft' && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(prog.id, 'Published')}
                        className="rounded bg-teal-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-teal-700"
                      >
                        Publish for Opt-In
                      </button>
                    )}
                    {prog.status === 'Published' && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(prog.id, 'Completed')}
                        className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                      >
                        Mark Completed
                      </button>
                    )}
                    {prog.status !== 'Completed' && prog.status !== 'Cancelled' && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(prog.id, 'Cancelled')}
                        className="rounded border border-rose-300 px-2.5 py-1 text-xs font-medium text-rose-700 dark:border-rose-700 dark:text-rose-300"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Consent-Gated Registrations */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h4 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
          Consent-Confirmed Event Registrations ({scopedRegistrations.length})
        </h4>
        {scopedRegistrations.length === 0 ? (
          <p className="py-4 text-center text-sm text-slate-500">
            {t.patientSatisfactionOutreach.noRecordsFound}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 uppercase text-slate-500 dark:border-slate-700">
                  <th className="py-2 pr-3">Reg Code</th>
                  <th className="py-2 pr-3">Event</th>
                  <th className="py-2 pr-3">Participant</th>
                  <th className="py-2 pr-3">Consent</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Post-Event Feedback</th>
                  <th className="py-2 text-right">Attendance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                {scopedRegistrations.map((reg) => (
                  <tr key={reg.id} className="text-slate-700 dark:text-slate-200">
                    <td className="py-2 pr-3 font-mono font-semibold">{reg.registrationCode}</td>
                    <td className="py-2 pr-3">{reg.programmeTitleEn}</td>
                    <td className="py-2 pr-3">
                      {reg.patientName} ({reg.patientCode || reg.patientId})
                    </td>
                    <td className="py-2 pr-3 text-emerald-700 dark:text-emerald-400">
                      Confirmed ({reg.consentSource})
                    </td>
                    <td className="py-2 pr-3 font-medium">{reg.status}</td>
                    <td className="py-2 pr-3">
                      {reg.postEventFeedback
                        ? `${reg.postEventFeedback.rating}/5 ${reg.postEventFeedback.comment || ''}`
                        : '—'}
                    </td>
                    <td className="py-2 text-right">
                      {reg.status === 'Registered' && canManage && (
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleAttendance(reg.id, 'Attended')}
                            className="rounded bg-emerald-600 px-2 py-0.5 text-[11px] text-white"
                          >
                            Attended
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAttendance(reg.id, 'No-Show')}
                            className="rounded border border-slate-300 px-2 py-0.5 text-[11px] dark:border-slate-600"
                          >
                            No-Show
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Programme Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                {t.patientSatisfactionOutreach.newProgrammeBtn}
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveProgramme} className="space-y-3 text-sm">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Title (English) *</label>
                  <input
                    required
                    value={titleEn}
                    onChange={(e) => setTitleEn(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Title (Hindi) *</label>
                  <input
                    required
                    value={titleHi}
                    onChange={(e) => setTitleHi(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Programme Type</label>
                  <select
                    value={progType}
                    onChange={(e) => setProgType(e.target.value as OutreachProgrammeType)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="Community Awareness Programme">Community Awareness Programme</option>
                    <option value="Health Education Workshop">Health Education Workshop</option>
                    <option value="Preventive Screening Camp (Non-Promotional)">
                      Preventive Screening Camp (Non-Promotional)
                    </option>
                    <option value="Outreach Campaign">Outreach Campaign</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Branch</label>
                  <select
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">Event Date *</label>
                  <input
                    type="date"
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Start Time</label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">End Time</label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Venue *</label>
                  <input
                    required
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Capacity *</label>
                  <input
                    type="number"
                    min={1}
                    max={2000}
                    required
                    value={capacity}
                    onChange={(e) => setCapacity(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>
              {patientEducationResources.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Link Patient Education Resource (Optional)
                  </label>
                  <select
                    value={linkedResourceIds[0] || ''}
                    onChange={(e) =>
                      setLinkedResourceIds(e.target.value ? [e.target.value] : [])
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="">None</option>
                    {patientEducationResources
                      .filter((r) => r.status === 'Published')
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.titleEn}
                        </option>
                      ))}
                  </select>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm dark:border-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0A2540] px-4 py-2 text-sm font-medium text-white dark:bg-teal-600"
                >
                  Create Draft Event
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 5. PRIVACY-SAFE AGGREGATE ANALYTICS & ZERO-PII EXPORT PANEL
// ============================================================================

export const SatisfactionOutreachAnalyticsPanel: React.FC<PanelCommonProps> = ({
  selectedBranch = 'all',
}) => {
  const { currentUser } = useAuth();
  const { t } = useLanguage();
  const {
    satisfactionOutreachAnalytics,
    engagementAudits,
    exportSatisfactionOutreachZeroPiiCsvReport,
  } = useData();
  const [exportMsg, setExportMsg] = useState<string | null>(null);
  const [exportErr, setExportErr] = useState<string | null>(null);

  if (currentUser?.role === 'Accountant' || !satisfactionOutreachAnalytics) {
    return (
      <RestrictedAccessNotice
        title={t.patientSatisfactionOutreach.accountantRestrictedTitle}
        description={t.patientSatisfactionOutreach.accountantRestrictedDesc}
      />
    );
  }

  const handleDownloadCsv = async () => {
    setExportMsg(null);
    setExportErr(null);
    try {
      const csv = await exportSatisfactionOutreachZeroPiiCsvReport(selectedBranch);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute(
        'download',
        `smartcare-satisfaction-outreach-zero-pii-${new Date().toISOString().slice(0, 10)}.csv`
      );
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setExportMsg('Downloaded Zero-PII privacy-guarded aggregate analytics CSV.');
    } catch (err: any) {
      setExportErr(err?.message || 'Failed to export aggregate CSV.');
    }
  };

  const a = satisfactionOutreachAnalytics;

  return (
    <div className="space-y-6">
      <StatusBanner
        successMsg={exportMsg}
        errorMsg={exportErr}
        onDismiss={() => {
          setExportMsg(null);
          setExportErr(null);
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/50">
        <div className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
          <div>
            <p className="font-semibold">{t.patientSatisfactionOutreach.groupSuppressionNotice}</p>
            <p className="mt-0.5 opacity-85">{SATISFACTION_OUTREACH_DISCLOSURES.privacyThresholdNotice}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleDownloadCsv}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A2540] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#13385c] dark:bg-teal-600"
        >
          <Download className="h-4 w-4" />
          {t.patientSatisfactionOutreach.exportCsvBtn}
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
          <p className="text-xs text-slate-500">Survey Responses</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            {a.totalSurveyResponses}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Avg:{' '}
            {a.overallSuppressedForPrivacy
              ? `Suppressed (<${MIN_ANALYTICS_GROUP_SIZE})`
              : a.overallAverageRating ?? 'N/A'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
          <p className="text-xs text-slate-500">Follow-Up Resolution</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            {a.serviceRecovery.totalFollowUps > 0
              ? `${Math.round((a.serviceRecovery.resolvedCount / a.serviceRecovery.totalFollowUps) * 100)}%`
              : 'N/A'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {a.serviceRecovery.resolvedCount}/{a.serviceRecovery.totalFollowUps} resolved ·{' '}
            {a.serviceRecovery.escalatedToComplaintsCount} escalated
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
          <p className="text-xs text-slate-500">Non-Cash Loyalty</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            {a.loyalty.totalEarnedPoints} pts
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {a.loyalty.activeMemberCount} active members · Status: {a.loyalty.lifecycleStatus}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
          <p className="text-xs text-slate-500">Community Outreach</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            {a.outreach.totalRegistrations > 0
              ? `${Math.round((a.outreach.totalAttended / a.outreach.totalRegistrations) * 100)}% attendance`
              : 'N/A'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {a.outreach.totalAttended}/{a.outreach.totalRegistrations} attended ·{' '}
            {a.consent.communityOutreachGrantedCount} opted-in
          </p>
        </div>
      </div>

      {/* Category Breakdown with Privacy Suppression */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="mb-3 flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-teal-600" />
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
            Satisfaction by Service Category (Privacy Threshold ≥ {a.minGroupSizeThreshold})
          </h4>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {a.byCategory.map((slice) => (
            <div
              key={slice.key}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-900/40"
            >
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {slice.label}
              </p>
              <p className="mt-1 text-xs text-slate-500">Responses: {slice.responseCount}</p>
              <p className="mt-1 text-sm font-bold text-teal-700 dark:text-teal-400">
                {slice.suppressedForPrivacy
                  ? `Suppressed (<${a.minGroupSizeThreshold} responses)`
                  : slice.averageRating !== null
                  ? `${slice.averageRating} / 5`
                  : 'No data'}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Engagement Audit Trail */}
      {engagementAudits.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <div className="mb-3 flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-slate-500" />
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
              Append-Only Engagement Audit Trail ({engagementAudits.length})
            </h4>
          </div>
          <div className="space-y-2 text-xs">
            {engagementAudits.slice(0, 12).map((aud) => (
              <div
                key={aud.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-100 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-900/40"
              >
                <div>
                  <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                    {aud.referenceCode}
                  </span>{' '}
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {aud.action}
                  </span>{' '}
                  <span className="text-slate-500">— {aud.summary}</span>
                </div>
                <span className="text-[11px] text-slate-400">
                  {aud.actorName} ({aud.actorRole}) · {aud.timestamp.slice(0, 16).replace('T', ' ')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
