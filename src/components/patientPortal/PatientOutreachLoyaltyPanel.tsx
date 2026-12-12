/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  AlertCircle,
  Award,
  Calendar,
  CheckCircle2,
  HeartHandshake,
  Lock,
  MessageSquareHeart,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useLanguage } from '../../context/LanguageContext';
import { ConsentChannel, ConsentPurpose, SurveyQuestionAnswer } from '../../types/clinic';
import {
  DEFAULT_GOVERNED_LOYALTY_RULES,
  SURVEY_CATEGORY_LABELS,
} from '../../lib/patientSatisfactionOutreach';
import { getPatientConsentStatus } from '../../lib/communicationConsent';

export const PatientOutreachLoyaltyPanel: React.FC = () => {
  const { firebaseUser, patientAccount } = useAuth();
  const { language, t } = useLanguage();
  const {
    myPatientRecord,
    myPatientCommPreferences,
    patientConsents,
    availablePatientSurveys,
    surveyResponses,
    feedbackFollowUps,
    governedLoyaltyConfig,
    patientPortalLoyaltySummary,
    patientPortalLoyaltyLedger,
    outreachProgrammes,
    outreachRegistrations,
    submitPatientSurveyResponseAction,
    acknowledgeFeedbackFollowUpAction,
    registerPatientForOutreachAction,
    updateOutreachRegistrationStatusAction,
    submitOutreachPostEventFeedbackAction,
    recordPatientConsentChange,
    updatePatientCommunicationPreferences,
  } = useData();

  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Survey submission state
  const [activeSurveyId, setActiveSurveyId] = useState<string | null>(null);
  const [surveyRating, setSurveyRating] = useState<number>(5);
  const [surveyAnonymous, setSurveyAnonymous] = useState<boolean>(false);
  const [surveyConsentChecked, setSurveyConsentChecked] = useState<boolean>(false);
  const [surveyComment, setSurveyComment] = useState<string>('');
  const [submittingSurvey, setSubmittingSurvey] = useState(false);

  // Outreach registration & post-event feedback state
  const [consentByProgramme, setConsentByProgramme] = useState<Record<string, boolean>>({});
  const [postFeedbackRegId, setPostFeedbackRegId] = useState<string | null>(null);
  const [postRating, setPostRating] = useState<number>(5);
  const [postComment, setPostComment] = useState<string>('');

  const patientUid = firebaseUser?.uid || patientAccount?.uid || '';
  const activeSurvey = availablePatientSurveys.find((s) => s.id === activeSurveyId) || null;
  const loyaltyRules =
    governedLoyaltyConfig.eligibleActivities && governedLoyaltyConfig.eligibleActivities.length > 0
      ? governedLoyaltyConfig.eligibleActivities
      : DEFAULT_GOVERNED_LOYALTY_RULES;

  const handleSurveySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSurvey) return;
    setSubmittingSurvey(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const answers: SurveyQuestionAnswer[] = activeSurvey.questions.map((q) =>
        q.type === 'rating_1_5'
          ? { questionId: q.id, ratingValue: surveyRating }
          : q.type === 'yes_no'
          ? { questionId: q.id, booleanValue: true }
          : { questionId: q.id, textValue: surveyComment || 'No additional remarks' }
      );
      const saved = await submitPatientSurveyResponseAction({
        templateId: activeSurvey.id,
        anonymous: activeSurvey.allowAnonymous ? surveyAnonymous : false,
        consentConfirmed: surveyConsentChecked,
        languageUsed: language === 'hi' ? 'hi' : 'en',
        overallRating: surveyRating,
        answers,
        optionalComment: surveyComment.trim() || undefined,
      });
      setSuccessMsg(
        `Thank you! Survey response ${saved.responseCode} has been securely recorded.`
      );
      setActiveSurveyId(null);
      setSurveyComment('');
      setSurveyConsentChecked(false);
      setSurveyAnonymous(false);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to submit survey response.');
    } finally {
      setSubmittingSurvey(false);
    }
  };

  const handleRegisterOutreach = async (programmeId: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const reg = await registerPatientForOutreachAction({
        programmeId,
        consentConfirmedByPatient: Boolean(consentByProgramme[programmeId]),
        consentSource: 'Patient Portal',
      });
      setSuccessMsg(`Registration confirmed (${reg.registrationCode}).`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not register for outreach event.');
    }
  };

  const handleCancelRegistration = async (registrationId: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await updateOutreachRegistrationStatusAction({
        registrationId,
        nextStatus: 'Cancelled',
        cancellationReason: 'Cancelled by patient via Patient Portal',
      });
      setSuccessMsg('Outreach event registration cancelled.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not cancel registration.');
    }
  };

  const handlePostEventFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postFeedbackRegId) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await submitOutreachPostEventFeedbackAction({
        registrationId: postFeedbackRegId,
        rating: postRating,
        comment: postComment.trim() || undefined,
      });
      setSuccessMsg('Thank you for sharing your post-event feedback.');
      setPostFeedbackRegId(null);
      setPostComment('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to submit post-event feedback.');
    }
  };

  const handleToggleConsent = async (purpose: ConsentPurpose, nextAction: 'Granted' | 'Withdrawn') => {
    if (!myPatientRecord || !patientUid) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await recordPatientConsentChange({
        patientUid,
        patientDocId: myPatientRecord.id,
        patientCode: myPatientRecord.patientId,
        patientName: myPatientRecord.name,
        purpose,
        channel: myPatientCommPreferences?.outreachPreferredChannel || 'In-App Portal',
        action: nextAction,
        source: 'Patient Portal',
        withdrawalReason:
          nextAction === 'Withdrawn'
            ? 'Withdrawn by patient via Patient Portal (clinical reminders remain unaffected)'
            : undefined,
      });
      // Synchronize matching preference boolean without touching clinical reminders
      if (purpose === 'community_outreach_events') {
        await updatePatientCommunicationPreferences({
          communityOutreachUpdates: nextAction === 'Granted',
        });
      } else if (purpose === 'promotional_outreach') {
        await updatePatientCommunicationPreferences({
          promotionalOutreach: nextAction === 'Granted',
        });
      } else if (purpose === 'satisfaction_survey_invitations') {
        await updatePatientCommunicationPreferences({
          surveyInvitations: nextAction === 'Granted',
        });
      }
      setSuccessMsg(
        `Consent updated (${nextAction}). Essential clinical appointment, follow-up, and safety reminders are completely unaffected.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update consent preference.');
    }
  };

  const handleChannelChange = async (channel: ConsentChannel) => {
    setErrorMsg(null);
    try {
      await updatePatientCommunicationPreferences({ outreachPreferredChannel: channel });
      setSuccessMsg(`Preferred outreach channel updated to ${channel}.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update channel preference.');
    }
  };

  const outreachPurposeList: Array<{ purpose: ConsentPurpose; labelEn: string; labelHi: string }> = [
    {
      purpose: 'community_outreach_events',
      labelEn: 'Community Health Events & Workshops',
      labelHi: 'सामुदायिक स्वास्थ्य कार्यक्रम और कार्यशालाएं',
    },
    {
      purpose: 'satisfaction_survey_invitations',
      labelEn: 'Optional Patient Satisfaction Surveys',
      labelHi: 'वैकल्पिक रोगी संतुष्टि सर्वेक्षण निमंत्रण',
    },
    {
      purpose: 'promotional_outreach',
      labelEn: 'Optional Clinic Outreach & Wellness Updates',
      labelHi: 'वैकल्पिक क्लिनिक जागरूकता और वेलनेस अपडेट',
    },
  ];

  return (
    <div className="space-y-6">
      {(successMsg || errorMsg) && (
        <div
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
            errorMsg
              ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {errorMsg ? <AlertCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
            <span>{errorMsg || successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setSuccessMsg(null);
              setErrorMsg(null);
            }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 1. Available Voluntary Satisfaction Surveys */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="mb-3 flex items-center gap-2">
          <MessageSquareHeart className="h-5 w-5 text-teal-600" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            {t.patientSatisfactionOutreach.surveysTab}
          </h3>
        </div>
        <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
          {t.patientSatisfactionOutreach.phiWarning}
        </p>

        {availablePatientSurveys.length === 0 ? (
          <p className="text-sm text-slate-500">No active surveys available right now.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {availablePatientSurveys.map((srv) => (
              <div
                key={srv.id}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-900/40"
              >
                <span className="font-mono text-xs text-teal-700 dark:text-teal-400">
                  {srv.templateCode} · {SURVEY_CATEGORY_LABELS[srv.category]?.[language]}
                </span>
                <h4 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {language === 'hi' ? srv.titleHi : srv.titleEn}
                </h4>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  {language === 'hi' ? srv.descriptionHi : srv.descriptionEn}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSurveyId(srv.id);
                    setSurveyRating(5);
                    setSurveyConsentChecked(false);
                    setSurveyAnonymous(false);
                    setSurveyComment('');
                  }}
                  className="mt-3 rounded-lg bg-[#0A2540] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#13385c] dark:bg-teal-600"
                >
                  {t.patientSatisfactionOutreach.submitSurveyBtn}
                </button>
              </div>
            ))}
          </div>
        )}

        {surveyResponses.length > 0 && (
          <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-700">
            <h4 className="mb-2 text-xs font-semibold uppercase text-slate-500">
              My Submitted Surveys ({surveyResponses.length})
            </h4>
            <div className="space-y-1.5 text-xs">
              {surveyResponses.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between rounded bg-slate-50 px-3 py-2 dark:bg-slate-900/50"
                >
                  <span>
                    <strong className="font-mono">{r.responseCode}</strong> ·{' '}
                    {SURVEY_CATEGORY_LABELS[r.category]?.[language]} ({r.overallRating}/5)
                    {r.anonymous ? ' · Anonymous' : ''}
                  </span>
                  <span className="text-slate-500">{r.submittedAt.slice(0, 10)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 2. My Service Follow-Ups */}
      {feedbackFollowUps.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <h3 className="mb-3 text-base font-semibold text-slate-900 dark:text-white">
            Clinic Experience Follow-Ups ({feedbackFollowUps.length})
          </h3>
          <div className="space-y-3">
            {feedbackFollowUps.map((fup) => (
              <div
                key={fup.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-900/40"
              >
                <div>
                  <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                    {fup.followUpCode}
                  </span>{' '}
                  · Status: <strong>{fup.status}</strong>
                  {fup.resolutionSummary && (
                    <p className="mt-1 text-slate-600 dark:text-slate-300">
                      Resolution: {fup.resolutionSummary}
                    </p>
                  )}
                </div>
                {!fup.patientAcknowledgedAt && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await acknowledgeFeedbackFollowUpAction({
                          followUpId: fup.id,
                          acknowledgementNote: 'Acknowledged clinic service recovery update via Patient Portal.',
                        });
                        setSuccessMsg(`Acknowledged follow-up ${fup.followUpCode}.`);
                      } catch (err: any) {
                        setErrorMsg(err?.message || 'Could not record acknowledgement.');
                      }
                    }}
                    className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-700"
                  >
                    {t.patientSatisfactionOutreach.acknowledgeFollowUpBtn}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3. Non-Cash Loyalty Points Summary & Append-Only History */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {governedLoyaltyConfig.programName}
            </h3>
          </div>
          <span className="rounded bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300">
            Status: {governedLoyaltyConfig.lifecycleStatus || 'Active'} · Non-Cash Only
          </span>
        </div>

        <p className="mb-4 rounded-lg bg-indigo-50/70 p-3 text-xs text-indigo-900 dark:bg-indigo-950/30 dark:text-indigo-200">
          {t.patientSatisfactionOutreach.nonCashBanner}
        </p>

        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <p className="text-[11px] text-slate-500">Current Balance</p>
            <p className="text-xl font-bold text-indigo-700 dark:text-indigo-400">
              {patientPortalLoyaltySummary.currentBalance} pts
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <p className="text-[11px] text-slate-500">Total Earned</p>
            <p className="text-xl font-bold text-emerald-600">
              +{patientPortalLoyaltySummary.totalEarned}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <p className="text-[11px] text-slate-500">Redeemed</p>
            <p className="text-xl font-bold text-slate-700 dark:text-slate-200">
              {patientPortalLoyaltySummary.totalRedeemed}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <p className="text-[11px] text-slate-500">Expiry Policy</p>
            <p className="text-xl font-bold text-slate-700 dark:text-slate-200">
              {governedLoyaltyConfig.expiryDays}d
            </p>
          </div>
        </div>

        <div className="mb-4">
          <h4 className="mb-2 text-xs font-semibold uppercase text-slate-500">
            Eligible Non-Clinical Activities
          </h4>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {loyaltyRules
              .filter((r) => r.enabled)
              .map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900/40"
                >
                  <span>{language === 'hi' ? r.labelHi : r.labelEn}</span>
                  <span className="font-semibold text-teal-700 dark:text-teal-400">
                    +{r.pointsAwarded} pts
                  </span>
                </div>
              ))}
          </div>
        </div>

        <h4 className="mb-2 text-xs font-semibold uppercase text-slate-500">
          My Points History ({patientPortalLoyaltyLedger.length})
        </h4>
        {patientPortalLoyaltyLedger.length === 0 ? (
          <p className="text-xs text-slate-500">No loyalty points activity recorded yet.</p>
        ) : (
          <div className="space-y-1.5 text-xs">
            {patientPortalLoyaltyLedger.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded bg-slate-50 px-3 py-2 dark:bg-slate-900/50"
              >
                <div>
                  <span className="font-mono font-semibold">{entry.entryCode}</span> · {entry.reason}
                </div>
                <span className="font-semibold text-teal-700 dark:text-teal-400">
                  {entry.pointsDelta >= 0 ? `+${entry.pointsDelta}` : entry.pointsDelta} (Bal:{' '}
                  {entry.balanceAfter})
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. Community Outreach Events & My Participation */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="mb-3 flex items-center gap-2">
          <HeartHandshake className="h-5 w-5 text-sky-600" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            {t.patientSatisfactionOutreach.outreachTab}
          </h3>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {outreachProgrammes.map((prog) => {
            const existingReg = outreachRegistrations.find(
              (r) => r.programmeId === prog.id && r.status !== 'Cancelled'
            );
            return (
              <div
                key={prog.id}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-900/40"
              >
                <span className="font-mono text-xs text-teal-700 dark:text-teal-400">
                  {prog.programmeCode} · {prog.programmeType}
                </span>
                <h4 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {language === 'hi' ? prog.titleHi : prog.titleEn}
                </h4>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  {language === 'hi' ? prog.descriptionHi : prog.descriptionEn}
                </p>
                <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
                  <Calendar className="h-3.5 w-3.5" /> {prog.eventDate} ({prog.startTime}–
                  {prog.endTime}) · {prog.venue}
                </p>
                {existingReg ? (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 text-xs dark:border-slate-700">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      Registered ({existingReg.registrationCode} · {existingReg.status})
                    </span>
                    <div className="flex gap-2">
                      {!existingReg.postEventFeedback && (
                        <button
                          type="button"
                          onClick={() => {
                            setPostFeedbackRegId(existingReg.id);
                            setPostRating(5);
                            setPostComment('');
                          }}
                          className="rounded border border-teal-600 px-2.5 py-1 text-xs text-teal-700 dark:text-teal-300"
                        >
                          Event Feedback
                        </button>
                      )}
                      {existingReg.status === 'Registered' && (
                        <button
                          type="button"
                          onClick={() => handleCancelRegistration(existingReg.id)}
                          className="rounded border border-rose-300 px-2.5 py-1 text-xs text-rose-700 dark:text-rose-300"
                        >
                          {t.patientSatisfactionOutreach.cancelRegistrationBtn}
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 space-y-2 border-t border-slate-200 pt-2.5 dark:border-slate-700">
                    <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={Boolean(consentByProgramme[prog.id])}
                        onChange={(e) =>
                          setConsentByProgramme((prev) => ({
                            ...prev,
                            [prog.id]: e.target.checked,
                          }))
                        }
                        className="mt-0.5"
                      />
                      <span>
                        I explicitly consent to register for this voluntary community health event.
                      </span>
                    </label>
                    <button
                      type="button"
                      disabled={!consentByProgramme[prog.id]}
                      onClick={() => handleRegisterOutreach(prog.id)}
                      className="rounded-lg bg-[#0A2540] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#13385c] disabled:opacity-50 dark:bg-teal-600"
                    >
                      {t.patientSatisfactionOutreach.registerEventBtn}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Separate Unbundled Outreach & Promotional Consent Preferences */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="mb-3 flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-teal-600" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Outreach, Survey &amp; Promotional Consent Preferences
          </h3>
        </div>
        <p className="mb-4 rounded-lg bg-teal-50/70 p-3 text-xs text-teal-900 dark:bg-teal-950/30 dark:text-teal-100">
          {t.patientSatisfactionOutreach.consentSeparationBanner}
        </p>

        <div className="mb-4 flex flex-wrap items-center gap-3 text-xs">
          <span className="font-medium text-slate-700 dark:text-slate-300">
            Preferred Optional Outreach Channel:
          </span>
          {(['In-App Portal', 'Phone Outreach', 'In-Person Desk'] as ConsentChannel[]).map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => handleChannelChange(ch)}
              className={`rounded-lg border px-3 py-1.5 font-medium ${
                (myPatientCommPreferences?.outreachPreferredChannel || 'In-App Portal') === ch
                  ? 'border-teal-600 bg-teal-600 text-white'
                  : 'border-slate-300 text-slate-700 dark:border-slate-600 dark:text-slate-200'
              }`}
            >
              {ch}
            </button>
          ))}
        </div>

        <div className="space-y-2.5">
          {outreachPurposeList.map(({ purpose, labelEn, labelHi }) => {
            const status = getPatientConsentStatus(patientConsents, patientUid, purpose);
            const isGranted = status === 'Granted';
            return (
              <div
                key={purpose}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-900/40"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    {language === 'hi' ? labelHi : labelEn}
                  </p>
                  <p className="text-xs text-slate-500">Current Consent Status: {status}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={isGranted}
                    onClick={() => handleToggleConsent(purpose, 'Granted')}
                    className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40"
                  >
                    Opt In (Grant)
                  </button>
                  <button
                    type="button"
                    disabled={status === 'Withdrawn'}
                    onClick={() => handleToggleConsent(purpose, 'Withdrawn')}
                    className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-medium text-rose-700 disabled:opacity-40 dark:border-rose-700 dark:text-rose-300"
                  >
                    Withdraw Consent
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Survey Submission Modal */}
      {activeSurvey && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {language === 'hi' ? activeSurvey.titleHi : activeSurvey.titleEn}
              </h3>
              <button type="button" onClick={() => setActiveSurveyId(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSurveySubmit} className="space-y-4 text-sm">
              <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                {t.patientSatisfactionOutreach.phiWarning}
              </p>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Overall Rating (1–5) *
                </label>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setSurveyRating(n)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-sm font-semibold ${
                        surveyRating === n
                          ? 'border-amber-500 bg-amber-500 text-white'
                          : 'border-slate-300 text-slate-700 dark:border-slate-600 dark:text-slate-200'
                      }`}
                    >
                      <Star className="h-3.5 w-3.5 fill-current" /> {n}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Optional Experience Comment (No Medical Details / PHI)
                </label>
                <textarea
                  rows={3}
                  value={surveyComment}
                  onChange={(e) => setSurveyComment(e.target.value)}
                  placeholder="Share service experience feedback only..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                />
              </div>
              {activeSurvey.allowAnonymous && (
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={surveyAnonymous}
                    onChange={(e) => setSurveyAnonymous(e.target.checked)}
                  />
                  <Lock className="h-3.5 w-3.5 text-slate-500" />
                  Submit anonymously (hides my identity from clinic staff)
                </label>
              )}
              <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  required
                  checked={surveyConsentChecked}
                  onChange={(e) => setSurveyConsentChecked(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  {language === 'hi'
                    ? activeSurvey.consentExplanationHi
                    : activeSurvey.consentExplanationEn}
                </span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveSurveyId(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm dark:border-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingSurvey || !surveyConsentChecked}
                  className="rounded-lg bg-[#0A2540] px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-teal-600"
                >
                  {submittingSurvey ? 'Submitting...' : t.patientSatisfactionOutreach.submitSurveyBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Post-Event Feedback Modal */}
      {postFeedbackRegId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <h3 className="mb-3 text-base font-semibold text-slate-900 dark:text-white">
              Submit Post-Event Feedback
            </h3>
            <form onSubmit={handlePostEventFeedback} className="space-y-3 text-sm">
              <div>
                <label className="mb-1 block text-xs font-medium">Rating (1–5)</label>
                <select
                  value={postRating}
                  onChange={(e) => setPostRating(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} / 5
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Optional Comment (No PHI)</label>
                <textarea
                  rows={3}
                  value={postComment}
                  onChange={(e) => setPostComment(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPostFeedbackRegId(null)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-600 px-4 py-1.5 text-sm font-medium text-white"
                >
                  Submit Feedback
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
