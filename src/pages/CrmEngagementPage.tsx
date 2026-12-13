/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  CrmCampaignChannel,
  CrmCampaignStatus,
  CrmEngagementTask,
  CrmEngagementTaskCategory,
  CrmFollowUpOutcome,
  CrmMessageTemplate,
  CrmTemplateCategory,
  PatientRelationshipStatus,
} from '../types/clinic';
import { CRM_DISCLOSURES } from '../lib/crmEngagement';
import {
  SatisfactionSurveysPanel,
  ExperienceFollowUpPanel,
  GovernedLoyaltyPanel,
  CommunityOutreachPanel,
  SatisfactionOutreachAnalyticsPanel,
} from '../components/engagement/SatisfactionOutreachPanels';

export const CrmEngagementPage: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    branches,
    patients,
    patientFeedback,
    crmSegments,
    crmTemplates,
    crmCampaigns,
    crmEngagementTasks,
    loyaltyConfig,
    loyaltyLedger,
    getPatientCrmOverviews,
    getCrmDashboardSummary,
    saveCrmMessageTemplate,
    createCrmCampaignDraft,
    submitCrmCampaignForReview,
    approveCrmCampaignAction,
    cancelCrmCampaignAction,
    executeCrmCampaignAction,
    createCrmEngagementTaskAction,
    recordCrmContactAttemptAction,
    updateLoyaltyConfigAction,
    awardLoyaltyPointsForVisit,
    redeemLoyaltyPointsAction,
    adjustLoyaltyPointsManualAction,
  } = useData();

  const [activeTab, setActiveTab] = useState<
    | 'overview'
    | 'patients'
    | 'segments'
    | 'campaigns'
    | 'templates'
    | 'tasks'
    | 'loyalty'
    | 'feedback'
    | 'surveys'
    | 'followups'
    | 'outreach'
    | 'analytics'
  >('overview');
  const [selectedBranch, setSelectedBranch] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Notifications / Feedback & Busy state
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [busyCampaignId, setBusyCampaignId] = useState<string | null>(null);

  const isAdmin = currentUser?.role === 'Admin';
  const canOperateCrm =
    currentUser?.role === 'Admin' ||
    currentUser?.role === 'Receptionist' ||
    currentUser?.role === 'Doctor';

  // Modals state
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<CrmMessageTemplate | null>(null);
  const [tmplTitle, setTmplTitle] = useState('');
  const [tmplCategory, setTmplCategory] = useState<CrmTemplateCategory>('appointment_reminder');
  const [tmplLang, setTmplLang] = useState<'en' | 'hi'>('en');
  const [tmplSubject, setTmplSubject] = useState('');
  const [tmplBody, setTmplBody] = useState('');
  const [tmplChangeNotes, setTmplChangeNotes] = useState('');

  const [showCampaignModal, setShowCampaignModal] = useState(false);
  const [cmpName, setCmpName] = useState('');
  const [cmpPurpose, setCmpPurpose] = useState('');
  const [cmpSegmentId, setCmpSegmentId] = useState(crmSegments[0]?.id || '');
  const [cmpTemplateId, setCmpTemplateId] = useState(crmTemplates[0]?.id || '');
  const [cmpChannel, setCmpChannel] = useState<CrmCampaignChannel>('In-App Notification');

  const [showTaskModal, setShowTaskModal] = useState(false);
  const [taskPatientId, setTaskPatientId] = useState('');
  const [taskCategory, setTaskCategory] = useState<CrmEngagementTaskCategory>('General Outreach');
  const [taskPriority, setTaskPriority] = useState<'Low' | 'Medium' | 'High' | 'Urgent'>('Medium');
  const [taskDueDate, setTaskDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [taskLinkedFeedbackId, setTaskLinkedFeedbackId] = useState<string | undefined>(undefined);

  const [showContactModal, setShowContactModal] = useState(false);
  const [selectedTaskForContact, setSelectedTaskForContact] = useState<CrmEngagementTask | null>(null);
  const [contactChannel, setContactChannel] = useState<'Phone Call' | 'In-Person Desk' | 'In-App Portal Note'>('Phone Call');
  const [contactOutcome, setContactOutcome] = useState<CrmFollowUpOutcome>('Contacted - Confirmed');
  const [contactNotes, setContactNotes] = useState('');

  const [showLoyaltyConfigModal, setShowLoyaltyConfigModal] = useState(false);
  const [loyaltyProgName, setLoyaltyProgName] = useState(loyaltyConfig.programName);
  const [loyaltyPointsVisit, setLoyaltyPointsVisit] = useState(loyaltyConfig.pointsPerCompletedVisit);
  const [loyaltyMinRedeem, setLoyaltyMinRedeem] = useState(loyaltyConfig.minimumPointsToRedeem);
  const [loyaltyExpiryDays, setLoyaltyExpiryDays] = useState(loyaltyConfig.expiryDays);
  const [loyaltyTerms, setLoyaltyTerms] = useState(loyaltyConfig.termsAndConditions);
  const [loyaltyEnabled, setLoyaltyEnabled] = useState(loyaltyConfig.enabled);

  const [showLoyaltyActionModal, setShowLoyaltyActionModal] = useState(false);
  const [loyaltyActionType, setLoyaltyActionType] = useState<'award' | 'redeem' | 'adjust'>('award');
  const [loyaltyActionPatientId, setLoyaltyActionPatientId] = useState('');
  const [loyaltyActionPoints, setLoyaltyActionPoints] = useState(50);
  const [loyaltyActionReason, setLoyaltyActionReason] = useState('');

  // Computed data
  const patientOverviews = useMemo(() => {
    return getPatientCrmOverviews(selectedBranch);
  }, [getPatientCrmOverviews, selectedBranch]);

  const dashboardSummary = useMemo(() => {
    return getCrmDashboardSummary(selectedBranch);
  }, [getCrmDashboardSummary, selectedBranch]);

  const filteredPatients = useMemo(() => {
    if (!searchTerm.trim()) return patientOverviews;
    const term = searchTerm.toLowerCase();
    return patientOverviews.filter(
      (p) =>
        p.patientName.toLowerCase().includes(term) ||
        p.patientCode.toLowerCase().includes(term) ||
        p.phone.toLowerCase().includes(term) ||
        p.relationshipStatus.toLowerCase().includes(term)
    );
  }, [patientOverviews, searchTerm]);

  const filteredTasks = useMemo(() => {
    let list = crmEngagementTasks;
    if (selectedBranch !== 'all') {
      list = list.filter((t) => t.branchId === selectedBranch);
    }
    if (!searchTerm.trim()) return list;
    const term = searchTerm.toLowerCase();
    return list.filter(
      (t) =>
        t.patientName.toLowerCase().includes(term) ||
        t.patientCode.toLowerCase().includes(term) ||
        t.taskCode.toLowerCase().includes(term) ||
        t.category.toLowerCase().includes(term)
    );
  }, [crmEngagementTasks, selectedBranch, searchTerm]);

  const loyalPatientsCount = useMemo(
    () => patientOverviews.filter((p) => p.relationshipStatus === 'Loyal / Regular').length,
    [patientOverviews]
  );

  const consentWithdrawnCount = useMemo(
    () => patientOverviews.filter((p) => p.consentStatus === 'Withdrawn').length,
    [patientOverviews]
  );

  const overdueTasksCount = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return filteredTasks.filter(
      (t) => (t.status === 'Pending' || t.status === 'In Progress') && t.dueDate < today
    ).length;
  }, [filteredTasks]);

  const activeCampaignsCount = useMemo(
    () =>
      dashboardSummary.campaignsCount.pending +
      dashboardSummary.campaignsCount.approved +
      dashboardSummary.campaignsCount.completed,
    [dashboardSummary]
  );

  const unresolvedFeedbackQueue = useMemo(() => {
    return patientFeedback.filter((fb) => {
      const branchMatch = selectedBranch === 'all' || fb.branchId === selectedBranch;
      const needsRecovery =
        fb.overallRating <= 2 || fb.status === 'Submitted' || fb.status === 'Correction Enabled';
      return branchMatch && needsRecovery;
    });
  }, [patientFeedback, selectedBranch]);

  // Handlers
  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSubmitting(true);
    try {
      await saveCrmMessageTemplate({
        existingTemplateId: editingTemplate?.id,
        title: tmplTitle,
        category: tmplCategory,
        language: tmplLang,
        subjectTemplate: tmplSubject || undefined,
        bodyTemplate: tmplBody,
        changeNotes: tmplChangeNotes,
      });
      setSuccessMsg('Message template saved and versioned successfully.');
      setShowTemplateModal(false);
      setEditingTemplate(null);
      setTmplTitle('');
      setTmplSubject('');
      setTmplBody('');
      setTmplChangeNotes('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to save message template.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSubmitting(true);
    try {
      const segmentId = cmpSegmentId || crmSegments[0]?.id;
      const templateId = cmpTemplateId || crmTemplates[0]?.id;
      if (!segmentId || !templateId) {
        throw new Error('Please select both an audience segment and a message template.');
      }
      await createCrmCampaignDraft({
        name: cmpName,
        purpose: cmpPurpose,
        segmentId,
        templateId,
        channel: cmpChannel,
        branchScope: selectedBranch,
      });
      setSuccessMsg('Communication campaign draft created successfully.');
      setShowCampaignModal(false);
      setCmpName('');
      setCmpPurpose('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create campaign draft.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExecuteCampaign = async (campaignId: string) => {
    if (busyCampaignId) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyCampaignId(campaignId);
    try {
      const res = await executeCrmCampaignAction(campaignId);
      setSuccessMsg(
        `Campaign executed successfully. Created ${res.createdTasksCount} internal outreach tasks (zero external gateway dispatches).`
      );
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to execute campaign.');
    } finally {
      setBusyCampaignId(null);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSubmitting(true);
    try {
      const pat = patients.find((p) => p.id === taskPatientId);
      if (!pat) throw new Error('Patient not found.');
      await createCrmEngagementTaskAction({
        patientId: pat.id,
        branchId: pat.branchId || 'branch-main',
        category: taskCategory,
        priority: taskPriority,
        dueDate: taskDueDate,
        assignedStaffUid: currentUser?.uid || currentUser?.id || 'staff-1',
        assignedStaffName: currentUser?.name || 'Clinic Receptionist',
        assignedStaffRole: currentUser?.role || 'Receptionist',
        linkedFeedbackId: taskLinkedFeedbackId,
        idempotencyKey: taskLinkedFeedbackId ? `fb_recovery_${taskLinkedFeedbackId}` : undefined,
      });
      setSuccessMsg('Engagement task created successfully.');
      setShowTaskModal(false);
      setTaskPatientId('');
      setTaskLinkedFeedbackId(undefined);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create engagement task.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRecordContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTaskForContact || isSubmitting) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSubmitting(true);
    try {
      await recordCrmContactAttemptAction({
        taskId: selectedTaskForContact.id,
        channel: contactChannel,
        outcome: contactOutcome,
        notes: contactNotes,
      });
      setSuccessMsg('Contact attempt recorded successfully.');
      setShowContactModal(false);
      setSelectedTaskForContact(null);
      setContactNotes('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to record contact attempt.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveLoyaltyConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSubmitting(true);
    try {
      await updateLoyaltyConfigAction({
        enabled: loyaltyEnabled,
        programName: loyaltyProgName,
        pointsPerCompletedVisit: Number(loyaltyPointsVisit),
        pointsRedemptionRate: loyaltyConfig.pointsRedemptionRate,
        minimumPointsToRedeem: Number(loyaltyMinRedeem),
        expiryDays: Number(loyaltyExpiryDays),
        termsAndConditions: loyaltyTerms,
        updatedAt: new Date().toISOString(),
        updatedByUid: currentUser?.uid || currentUser?.id || 'admin',
        updatedByName: currentUser?.name || 'Admin',
      });
      setSuccessMsg('Loyalty programme configuration updated successfully.');
      setShowLoyaltyConfigModal(false);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update loyalty configuration.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExecuteLoyaltyAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSubmitting(true);
    try {
      const pat = patients.find((p) => p.id === loyaltyActionPatientId);
      if (!pat) throw new Error('Patient not found.');

      if (loyaltyActionType === 'award') {
        await awardLoyaltyPointsForVisit({
          patientId: pat.id,
          branchId: pat.branchId || 'branch-main',
          visitId: `manual_visit_${Date.now()}`,
        });
        setSuccessMsg(`Awarded attendance loyalty points to patient ${pat.name}.`);
      } else if (loyaltyActionType === 'redeem') {
        await redeemLoyaltyPointsAction({
          patientId: pat.id,
          branchId: pat.branchId || 'branch-main',
          pointsToRedeem: Number(loyaltyActionPoints),
        });
        setSuccessMsg(`Redeemed ${loyaltyActionPoints} loyalty points for patient ${pat.name}.`);
      } else if (loyaltyActionType === 'adjust') {
        await adjustLoyaltyPointsManualAction({
          patientId: pat.id,
          branchId: pat.branchId || 'branch-main',
          pointsDelta: Number(loyaltyActionPoints),
          reason: loyaltyActionReason,
        });
        setSuccessMsg(`Manually adjusted loyalty points for patient ${pat.name}.`);
      }
      setShowLoyaltyActionModal(false);
      setLoyaltyActionReason('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Loyalty ledger action failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const badgeColorForRelationship = (status: PatientRelationshipStatus) => {
    switch (status) {
      case 'Loyal / Regular':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800';
      case 'Active':
        return 'bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800';
      case 'New / Recent':
        return 'bg-teal-100 text-teal-800 border-teal-300 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800';
      case 'Dormant':
        return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800';
      case 'Consent Withdrawn / Opted Out':
        return 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700';
    }
  };

  const badgeColorForCampaignStatus = (status: CrmCampaignStatus) => {
    switch (status) {
      case 'Completed':
        return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300';
      case 'Approved':
        return 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300';
      case 'Pending Approval':
        return 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300';
      case 'Draft':
        return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
      case 'Cancelled':
        return 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300';
      default:
        return 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200';
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 rounded-md border border-indigo-200 dark:border-indigo-800">
              Clinic Engagement
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">SmartCare OPD CRM & Patient Loyalty</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">Patient CRM, Engagement & Loyalty</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Operational relationship tracking, consent-secured outreach campaigns, follow-up tasks, and non-clinical patient appreciation.
          </p>
        </div>

        {/* Branch Selector & Actions */}
        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          <div className="flex items-center gap-2">
            <label htmlFor="crm-branch-filter" className="text-xs font-semibold text-slate-700 dark:text-slate-300">Branch:</label>
            <select
              id="crm-branch-filter"
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">All Branches (Clinic-wide)</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          {canOperateCrm && (
            <button
              onClick={() => {
                setTaskLinkedFeedbackId(undefined);
                setShowTaskModal(true);
              }}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg shadow-sm transition flex items-center gap-2"
            >
              <span>+ New Engagement Task</span>
            </button>
          )}
        </div>
      </div>

      {/* Disclosures & Safeguards Notice */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/70 rounded-xl p-4 text-xs text-indigo-900 dark:text-indigo-200 space-y-1">
          <p className="font-bold">Internal Clinic Communication Mode (Spark Free Tier)</p>
          <p>{CRM_DISCLOSURES.noExternalGatewayNotice}</p>
        </div>
        <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 rounded-xl p-4 text-xs text-emerald-900 dark:text-emerald-200 space-y-1">
          <p className="font-bold">Ethical Clinical & Consent Safeguards</p>
          <p>{CRM_DISCLOSURES.antiClinicalMarketingNotice}</p>
        </div>
      </div>

      {/* Alerts */}
      {successMsg && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 px-4 py-3 rounded-lg text-sm flex items-center justify-between">
          <span>{successMsg}</span>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-700 dark:text-emerald-300 font-bold hover:text-emerald-900 dark:hover:text-white">×</button>
        </div>
      )}
      {errorMsg && (
        <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 px-4 py-3 rounded-lg text-sm flex items-center justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="text-rose-700 dark:text-rose-300 font-bold hover:text-rose-900 dark:hover:text-white">×</button>
        </div>
      )}

      {/* Tabs Navigation */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-t-xl px-4 pt-3 overflow-x-auto gap-2">
        {[
          { id: 'overview', label: 'Dashboard & Retention' },
          { id: 'patients', label: `Patient Directory (${patientOverviews.length})` },
          { id: 'segments', label: `Segments (${crmSegments.length})` },
          { id: 'campaigns', label: `Campaigns (${crmCampaigns.length})` },
          { id: 'templates', label: `Templates (${crmTemplates.length})` },
          { id: 'tasks', label: `Engagement Tasks (${filteredTasks.length})` },
          { id: 'loyalty', label: 'Loyalty Programme' },
          { id: 'feedback', label: `Feedback Recovery (${unresolvedFeedbackQueue.length})` },
          ...(currentUser?.role !== 'Accountant'
            ? [
                { id: 'surveys', label: 'Satisfaction Surveys' },
                { id: 'followups', label: 'Experience Follow-Up' },
                ...(currentUser?.role !== 'Pharmacist' || currentUser?.crmAuthorized
                  ? [
                      { id: 'outreach', label: 'Community Outreach' },
                      { id: 'analytics', label: 'Privacy-Safe Analytics' },
                    ]
                  : []),
              ]
            : []),
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition ${
              activeTab === tab.id
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/40 rounded-t-lg'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Contents */}
      <div className="bg-white dark:bg-slate-900 rounded-b-xl shadow-sm border border-t-0 border-slate-200 dark:border-slate-800 p-6">
        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Patients</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{dashboardSummary.totalPatientsCount}</p>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Active: {dashboardSummary.activePatientsCount} • Consent: {dashboardSummary.consentCoveragePercentage}%
                </p>
              </div>
              <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 rounded-xl p-4">
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">Loyal / Regular</p>
                <p className="text-2xl font-bold text-emerald-900 dark:text-emerald-200 mt-1">{loyalPatientsCount}</p>
                <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">Completed 5+ visits</p>
              </div>
              <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 rounded-xl p-4">
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 uppercase tracking-wider">Dormant Patients</p>
                <p className="text-2xl font-bold text-amber-900 dark:text-amber-200 mt-1">{dashboardSummary.dormantPatientsCount}</p>
                <p className="text-xs text-amber-700 dark:text-amber-400 mt-1">&gt;180 days without visit</p>
              </div>
              <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/70 rounded-xl p-4">
                <p className="text-xs font-semibold text-rose-700 dark:text-rose-400 uppercase tracking-wider">Consent Withdrawn</p>
                <p className="text-2xl font-bold text-rose-900 dark:text-rose-200 mt-1">{consentWithdrawnCount}</p>
                <p className="text-xs text-rose-700 dark:text-rose-400 mt-1">Excluded from outreach</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-5 space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center justify-between">
                  <span>Engagement & Retention Summary</span>
                  <span className="text-xs px-2 py-0.5 bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 rounded">
                    {dashboardSummary.openEngagementTasksCount} Open
                  </span>
                </h3>
                <div className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                  <div className="flex justify-between py-1 border-b border-slate-200 dark:border-slate-700">
                    <span>Open Engagement Tasks</span>
                    <span className="font-semibold">{dashboardSummary.openEngagementTasksCount}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200 dark:border-slate-700">
                    <span>Overdue Outreach Tasks</span>
                    <span className="font-semibold text-rose-600 dark:text-rose-400">{overdueTasksCount}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200 dark:border-slate-700">
                    <span>Pending Follow-Ups Due</span>
                    <span className="font-semibold">{dashboardSummary.pendingFollowUpsCount}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200 dark:border-slate-700">
                    <span>Feedback Recovery Queue</span>
                    <span className="font-semibold text-amber-700 dark:text-amber-400">{dashboardSummary.feedbackFollowUpPendingCount}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span>Campaigns (Approved / Executed)</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">{activeCampaignsCount}</span>
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-5 space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center justify-between">
                  <span>Loyalty Programme Liability</span>
                  <span className="text-xs px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 rounded">
                    {dashboardSummary.loyaltyOverview.programEnabled ? 'Active' : 'Disabled'}
                  </span>
                </h3>
                <div className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                  <div className="flex justify-between py-1 border-b border-slate-200 dark:border-slate-700">
                    <span>Active Loyalty Members</span>
                    <span className="font-semibold">{dashboardSummary.loyaltyOverview.totalActiveMembers}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200 dark:border-slate-700">
                    <span>Total Points Outstanding</span>
                    <span className="font-semibold text-indigo-700 dark:text-indigo-400">
                      {dashboardSummary.loyaltyOverview.totalPointsLiability} pts
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200 dark:border-slate-700">
                    <span>Total Earned / Redeemed</span>
                    <span className="font-semibold">
                      +{dashboardSummary.loyaltyOverview.totalPointsEarned} / -{dashboardSummary.loyaltyOverview.totalPointsRedeemed}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span>Points per Completed Visit</span>
                    <span className="font-semibold">{loyaltyConfig.pointsPerCompletedVisit} pts</span>
                  </div>
                </div>
                {isAdmin && (
                  <button
                    onClick={() => setShowLoyaltyConfigModal(true)}
                    className="w-full py-2 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold transition"
                  >
                    Configure Loyalty Settings
                  </button>
                )}
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-5 space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Quick Actions</h3>
                <div className="space-y-2">
                  {isAdmin && (
                    <button
                      onClick={() => {
                        setActiveTab('campaigns');
                        setShowCampaignModal(true);
                      }}
                      className="w-full text-left px-3 py-2 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-200 transition flex items-center justify-between"
                    >
                      <span>Create Campaign Draft</span>
                      <span>→</span>
                    </button>
                  )}
                  <button
                    onClick={() => setActiveTab('patients')}
                    className="w-full text-left px-3 py-2 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-200 transition flex items-center justify-between"
                  >
                    <span>View Patient Relationships</span>
                    <span>→</span>
                  </button>
                  <button
                    onClick={() => setActiveTab('feedback')}
                    className="w-full text-left px-3 py-2 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-200 transition flex items-center justify-between"
                  >
                    <span>Review Feedback Recovery Queue</span>
                    <span>→</span>
                  </button>
                  <button
                    onClick={() => setActiveTab('loyalty')}
                    className="w-full text-left px-3 py-2 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-200 transition flex items-center justify-between"
                  >
                    <span>Manage Loyalty Ledger</span>
                    <span>→</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: PATIENT DIRECTORY */}
        {activeTab === 'patients' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-center gap-3">
              <div className="w-full sm:w-72">
                <input
                  type="text"
                  placeholder="Search patient name, code, phone..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Showing {filteredPatients.length} patient CRM profiles (non-clinical metadata only)
              </p>
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-lg">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-700 text-xs">
                    <th className="p-3">Patient Name / Code</th>
                    <th className="p-3">Relationship Status</th>
                    <th className="p-3">Last Visit</th>
                    <th className="p-3">Upcoming Appt</th>
                    <th className="p-3">Consent</th>
                    <th className="p-3">Loyalty Balance</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700 text-slate-800 dark:text-slate-200">
                  {filteredPatients.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-slate-500 dark:text-slate-400">
                        No patient CRM records found matching filter.
                      </td>
                    </tr>
                  ) : (
                    filteredPatients.map((p) => (
                      <tr key={p.patientId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                        <td className="p-3">
                          <p className="font-semibold text-slate-900 dark:text-white">{p.patientName}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {p.patientCode} • {p.phone}
                          </p>
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-1 text-xs font-semibold rounded-full border ${badgeColorForRelationship(
                              p.relationshipStatus
                            )}`}
                          >
                            {p.relationshipStatus}
                          </span>
                        </td>
                        <td className="p-3 text-xs text-slate-600 dark:text-slate-400">
                          {p.lastVisitDate || 'No recent visit'}
                        </td>
                        <td className="p-3 text-xs">
                          {p.upcomingAppointmentRef ? (
                            <span className="text-indigo-600 dark:text-indigo-400 font-semibold">
                              {p.upcomingAppointmentRef.date} ({p.upcomingAppointmentRef.time})
                            </span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500">None scheduled</span>
                          )}
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 text-xs font-semibold rounded ${
                              p.consentStatus === 'Granted'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : p.consentStatus === 'Withdrawn'
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {p.consentStatus}
                          </span>
                        </td>
                        <td className="p-3 font-semibold text-indigo-700 dark:text-indigo-400">
                          {p.loyaltyPointsBalance} pts
                        </td>
                        <td className="p-3 text-right">
                          {canOperateCrm && (
                            <button
                              onClick={() => {
                                setTaskPatientId(p.patientId);
                                setTaskLinkedFeedbackId(undefined);
                                setShowTaskModal(true);
                              }}
                              className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold rounded border border-indigo-200 dark:border-indigo-800 transition"
                            >
                              + Follow-up Task
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: SEGMENTS */}
        {activeTab === 'segments' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Configured Patient Segments</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Rule-based engagement segments with active consent filtration (zero clinical diagnosis mapping).
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {crmSegments.map((seg) => (
                <div key={seg.id} className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-5 space-y-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400">{seg.segmentCode}</span>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{seg.name}</h4>
                    </div>
                    <span className="px-2 py-0.5 text-xs font-semibold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 rounded">
                      {seg.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{seg.description}</p>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                    <span>Matched Audience:</span>
                    <span className="font-bold text-slate-900 dark:text-white">{seg.computedAudienceCount || 0}</span>
                  </div>
                  <div className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                    <span>Consenting Eligible:</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">{seg.computedEligibleWithConsentCount || 0}</span>
                  </div>
                  {isAdmin && (
                    <button
                      onClick={() => {
                        setCmpSegmentId(seg.id);
                        setActiveTab('campaigns');
                        setShowCampaignModal(true);
                      }}
                      className="w-full mt-2 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg transition"
                    >
                      Create Campaign from Segment →
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: CAMPAIGNS */}
        {activeTab === 'campaigns' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center gap-3 flex-wrap">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Communication Campaigns</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Draft, submit for review, approve, and execute consent-secured operational campaigns.
                </p>
              </div>
              {isAdmin && (
                <button
                  onClick={() => {
                    if (!cmpSegmentId && crmSegments[0]) setCmpSegmentId(crmSegments[0].id);
                    if (!cmpTemplateId && crmTemplates[0]) setCmpTemplateId(crmTemplates[0].id);
                    setShowCampaignModal(true);
                  }}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg shadow-sm transition"
                >
                  + New Campaign Draft
                </button>
              )}
            </div>

            <div className="space-y-3">
              {crmCampaigns.length === 0 ? (
                <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  No communication campaigns created yet.
                </div>
              ) : crmCampaigns.map((cmp) => (
                <div key={cmp.id} className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400">{cmp.campaignCode}</span>
                      <span className={`px-2 py-0.5 text-xs font-semibold rounded ${badgeColorForCampaignStatus(cmp.status)}`}>
                        {cmp.status}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">{cmp.channel}</span>
                    </div>
                    <h4 className="text-base font-bold text-slate-900 dark:text-white">{cmp.name}</h4>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{cmp.purpose}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                      Segment: <span className="text-slate-800 dark:text-slate-200">{cmp.segmentName}</span> • Template: <span className="text-slate-800 dark:text-slate-200">{cmp.templateTitle}</span> • Eligible Target: <span className="text-slate-800 dark:text-slate-200">{cmp.eligibleConsentingAudienceCount} consenting</span> (of {cmp.targetAudienceCount})
                    </p>
                    {cmp.executionSummary && (
                      <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                        Executed: {cmp.executionSummary.tasksCreatedCount} internal outreach tasks created ({cmp.executionSummary.skippedDueToConsentCount} skipped due to consent).
                      </p>
                    )}
                  </div>

                  {isAdmin && (
                    <div className="flex items-center gap-2 w-full md:w-auto justify-end flex-wrap">
                      {cmp.status === 'Draft' && (
                        <button
                          disabled={busyCampaignId === cmp.id}
                          onClick={async () => {
                            setBusyCampaignId(cmp.id);
                            try {
                              await submitCrmCampaignForReview(cmp.id);
                              setSuccessMsg(`Campaign ${cmp.campaignCode} submitted for approval.`);
                            } catch (err: any) {
                              setErrorMsg(err.message);
                            } finally {
                              setBusyCampaignId(null);
                            }
                          }}
                          className="px-3 py-1.5 bg-amber-100 dark:bg-amber-950/60 hover:bg-amber-200 dark:hover:bg-amber-900/60 text-amber-900 dark:text-amber-300 text-xs font-semibold rounded transition disabled:opacity-50"
                        >
                          Submit for Approval
                        </button>
                      )}
                      {(cmp.status === 'Draft' || cmp.status === 'Pending Approval') && (
                        <button
                          disabled={busyCampaignId === cmp.id}
                          onClick={async () => {
                            setBusyCampaignId(cmp.id);
                            try {
                              await approveCrmCampaignAction({
                                campaignId: cmp.id,
                                approvalNotes: 'Approved by authorized Clinic Admin.',
                              });
                              setSuccessMsg(`Campaign ${cmp.campaignCode} approved.`);
                            } catch (err: any) {
                              setErrorMsg(err.message);
                            } finally {
                              setBusyCampaignId(null);
                            }
                          }}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded transition disabled:opacity-50"
                        >
                          Approve
                        </button>
                      )}
                      {cmp.status === 'Approved' && (
                        <button
                          disabled={busyCampaignId === cmp.id}
                          onClick={() => handleExecuteCampaign(cmp.id)}
                          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded transition shadow-sm disabled:opacity-50"
                        >
                          {busyCampaignId === cmp.id ? 'Executing...' : 'Execute Campaign'}
                        </button>
                      )}
                      {cmp.status !== 'Completed' && cmp.status !== 'Cancelled' && (
                        <button
                          disabled={busyCampaignId === cmp.id}
                          onClick={async () => {
                            setBusyCampaignId(cmp.id);
                            try {
                              await cancelCrmCampaignAction({
                                campaignId: cmp.id,
                                reason: 'Cancelled by administrator.',
                              });
                              setSuccessMsg(`Campaign ${cmp.campaignCode} cancelled.`);
                            } catch (err: any) {
                              setErrorMsg(err.message);
                            } finally {
                              setBusyCampaignId(null);
                            }
                          }}
                          className="px-3 py-1.5 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 text-xs font-semibold rounded border border-rose-200 dark:border-rose-800 transition disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 5: TEMPLATES */}
        {activeTab === 'templates' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center gap-3 flex-wrap">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Message Templates & Versioning</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Admin-governed bilingual templates (English & Hindi) with strict anti-clinical guarantees.
                </p>
              </div>
              {isAdmin && (
                <button
                  onClick={() => {
                    setEditingTemplate(null);
                    setTmplTitle('');
                    setTmplSubject('');
                    setTmplBody('');
                    setTmplChangeNotes('');
                    setShowTemplateModal(true);
                  }}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg shadow-sm transition"
                >
                  + New Message Template
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {crmTemplates.map((tmpl) => (
                <div key={tmpl.id} className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-5 space-y-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400">{tmpl.templateCode}</span>
                        <span className="px-2 py-0.5 text-xs font-semibold bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 rounded uppercase">
                          {tmpl.language}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">v{tmpl.version}</span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white mt-1">{tmpl.title}</h4>
                    </div>
                    {isAdmin && (
                      <button
                        onClick={() => {
                          setEditingTemplate(tmpl);
                          setTmplTitle(tmpl.title);
                          setTmplCategory(tmpl.category);
                          setTmplLang(tmpl.language);
                          setTmplSubject(tmpl.subjectTemplate || '');
                          setTmplBody(tmpl.bodyTemplate);
                          setTmplChangeNotes('Updated template wording');
                          setShowTemplateModal(true);
                        }}
                        className="px-2.5 py-1 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded border border-slate-300 dark:border-slate-700 transition"
                      >
                        Edit & Version
                      </button>
                    )}
                  </div>
                  {tmpl.subjectTemplate && (
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Subject: {tmpl.subjectTemplate}</p>
                  )}
                  <p className="text-xs text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-700 font-mono">
                    {tmpl.bodyTemplate}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Approved by: <span className="font-semibold text-slate-700 dark:text-slate-300">{tmpl.approvedByName}</span> ({tmpl.approvedAt?.slice(0, 10)}) • Versions: {tmpl.versionHistory.length}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 6: TASKS */}
        {activeTab === 'tasks' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-center gap-3">
              <div className="w-full sm:w-72">
                <input
                  type="text"
                  placeholder="Search outreach tasks..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              {canOperateCrm && (
                <button
                  onClick={() => {
                    setTaskLinkedFeedbackId(undefined);
                    setShowTaskModal(true);
                  }}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg shadow-sm transition"
                >
                  + New Engagement Task
                </button>
              )}
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-lg">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-700 text-xs">
                    <th className="p-3">Task Code / Category</th>
                    <th className="p-3">Patient</th>
                    <th className="p-3">Due Date</th>
                    <th className="p-3">Assigned Staff</th>
                    <th className="p-3">Status / Outcome</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700 text-slate-800 dark:text-slate-200">
                  {filteredTasks.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-slate-500 dark:text-slate-400">
                        No engagement tasks found.
                      </td>
                    </tr>
                  ) : (
                    filteredTasks.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                        <td className="p-3">
                          <p className="font-mono font-bold text-indigo-600 dark:text-indigo-400 text-xs">{t.taskCode}</p>
                          <p className="font-semibold text-slate-900 dark:text-white mt-0.5">{t.category}</p>
                        </td>
                        <td className="p-3">
                          <p className="font-semibold text-slate-900 dark:text-white">{t.patientName}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{t.patientCode}</p>
                        </td>
                        <td className="p-3 text-xs font-medium text-slate-700 dark:text-slate-300">
                          {t.dueDate}
                        </td>
                        <td className="p-3 text-xs text-slate-700 dark:text-slate-300">
                          {t.assignedStaffName} ({t.assignedStaffRole})
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-1 text-xs font-semibold rounded ${
                              t.status === 'Completed'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : t.status === 'In Progress'
                                ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            }`}
                          >
                            {t.status}
                          </span>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            {t.outcome} ({t.contactAttempts.length} attempts)
                          </p>
                        </td>
                        <td className="p-3 text-right">
                          {canOperateCrm && t.status !== 'Completed' && t.status !== 'Cancelled' && (
                            <button
                              onClick={() => {
                                setSelectedTaskForContact(t);
                                setShowContactModal(true);
                              }}
                              className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded transition shadow-sm"
                            >
                              Log Contact Attempt
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 7: LOYALTY */}
        {activeTab === 'loyalty' && (
          <div className="space-y-6">
            <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 text-xs font-bold rounded">
                    {loyaltyConfig.enabled ? 'Programme Active' : 'Programme Disabled'}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{loyaltyConfig.programName}</span>
                </div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-1">Patient Appreciation & Attendance Points</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  {loyaltyConfig.termsAndConditions}
                </p>
                <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium mt-1">
                  {CRM_DISCLOSURES.nonClinicalLoyaltyNotice}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {isAdmin && (
                  <button
                    onClick={() => setShowLoyaltyConfigModal(true)}
                    className="px-4 py-2 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-xs font-semibold rounded-lg transition"
                  >
                    Configure Programme
                  </button>
                )}
                {canOperateCrm && (
                  <button
                    onClick={() => setShowLoyaltyActionModal(true)}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm transition"
                  >
                    + Award / Redeem Points
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">Recent Loyalty Ledger Activity</h4>
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-lg">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-700 text-xs">
                      <th className="p-3">Entry Code / Type</th>
                      <th className="p-3">Patient</th>
                      <th className="p-3">Points Delta</th>
                      <th className="p-3">Balance After</th>
                      <th className="p-3">Reason</th>
                      <th className="p-3">Authorized By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-700 text-slate-800 dark:text-slate-200">
                    {loyaltyLedger.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-slate-500 dark:text-slate-400">
                          No loyalty ledger transactions recorded.
                        </td>
                      </tr>
                    ) : (
                      loyaltyLedger.map((entry) => (
                        <tr key={entry.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                          <td className="p-3">
                            <p className="font-mono font-bold text-indigo-600 dark:text-indigo-400 text-xs">{entry.entryCode}</p>
                            <span
                              className={`px-2 py-0.5 text-xs font-semibold rounded mt-0.5 inline-block ${
                                entry.type === 'Earned'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : entry.type === 'Redeemed'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                  : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                              }`}
                            >
                              {entry.type}
                            </span>
                          </td>
                          <td className="p-3 font-semibold text-slate-900 dark:text-white">{entry.patientName}</td>
                          <td className="p-3 font-bold">
                            <span className={entry.pointsDelta > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}>
                              {entry.pointsDelta > 0 ? `+${entry.pointsDelta}` : entry.pointsDelta}
                            </span>
                          </td>
                          <td className="p-3 font-semibold text-slate-900 dark:text-white">{entry.balanceAfter} pts</td>
                          <td className="p-3 text-xs text-slate-600 dark:text-slate-400">{entry.reason}</td>
                          <td className="p-3 text-xs text-slate-500 dark:text-slate-400">
                            {entry.authorizedByName} ({entry.authorizedByRole})
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Phase 93 Governed Non-Cash Loyalty Policy, Rules & Pause/Closure Controls */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-700">
              <GovernedLoyaltyPanel selectedBranch={selectedBranch} />
            </div>
          </div>
        )}

        {/* TAB 8: FEEDBACK RECOVERY */}
        {activeTab === 'feedback' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Service Recovery & Feedback Follow-up Queue</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Patients with low satisfaction ratings (≤2 stars) or pending review requiring prompt operational service recovery.
              </p>
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-lg">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-700 text-xs">
                    <th className="p-3">Rating / Date</th>
                    <th className="p-3">Patient</th>
                    <th className="p-3">Feedback Comments</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700 text-slate-800 dark:text-slate-200">
                  {unresolvedFeedbackQueue.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-slate-500 dark:text-slate-400">
                        No unresolved feedback or low ratings requiring recovery outreach.
                      </td>
                    </tr>
                  ) : (
                    unresolvedFeedbackQueue.map((fb) => {
                      const pat = patients.find(
                        (p) => p.id === fb.patientId || p.patientId === fb.patientCode
                      );
                      return (
                        <tr key={fb.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                          <td className="p-3">
                            <div className="flex items-center gap-1">
                              <span className="text-amber-500 font-bold">{'★'.repeat(fb.overallRating)}</span>
                              <span className="text-xs text-slate-500 dark:text-slate-400">({fb.overallRating}/{fb.ratingScaleMax || 5})</span>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              {fb.feedbackNumber} • {fb.submissionDate}
                            </p>
                          </td>
                          <td className="p-3 font-semibold text-slate-900 dark:text-white">
                            {pat?.name || fb.patientCode || 'Registered Patient'}
                          </td>
                          <td className="p-3 text-xs text-slate-700 dark:text-slate-300">{fb.comments || 'No comments provided.'}</td>
                          <td className="p-3">
                            <span className="px-2 py-0.5 text-xs font-semibold bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 rounded">
                              {fb.status}
                            </span>
                          </td>
                          <td className="p-3 text-right">
                            {canOperateCrm && (
                              <button
                                onClick={() => {
                                  if (pat) setTaskPatientId(pat.id);
                                  setTaskCategory('Feedback Follow-Up');
                                  setTaskLinkedFeedbackId(fb.id);
                                  setShowTaskModal(true);
                                }}
                                className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded transition shadow-sm"
                              >
                                + Recovery Task
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 9: SATISFACTION SURVEYS (PHASE 93) */}
        {activeTab === 'surveys' && (
          <SatisfactionSurveysPanel selectedBranch={selectedBranch} />
        )}

        {/* TAB 10: PATIENT EXPERIENCE FOLLOW-UP (PHASE 93) */}
        {activeTab === 'followups' && (
          <ExperienceFollowUpPanel selectedBranch={selectedBranch} />
        )}

        {/* TAB 11: COMMUNITY OUTREACH PROGRAMMES (PHASE 93) */}
        {activeTab === 'outreach' && (
          <CommunityOutreachPanel selectedBranch={selectedBranch} />
        )}

        {/* TAB 12: PRIVACY-SAFE ANALYTICS & ZERO-PII EXPORT (PHASE 93) */}
        {activeTab === 'analytics' && (
          <SatisfactionOutreachAnalyticsPanel selectedBranch={selectedBranch} />
        )}
      </div>

      {/* MODAL 1: MESSAGE TEMPLATE */}
      {showTemplateModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl max-w-lg w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              {editingTemplate ? 'Edit Message Template (Versioned)' : 'Create Message Template'}
            </h3>
            <form onSubmit={handleSaveTemplate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Template Title</label>
                <input
                  type="text"
                  required
                  value={tmplTitle}
                  onChange={(e) => setTmplTitle(e.target.value)}
                  placeholder="e.g. Appointment Reminder (English)"
                  className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Category</label>
                  <select
                    value={tmplCategory}
                    onChange={(e) => setTmplCategory(e.target.value as any)}
                    className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                  >
                    <option value="appointment_reminder">Appointment Reminder</option>
                    <option value="follow_up_reminder">Follow-Up Reminder</option>
                    <option value="feedback_request">Feedback Request</option>
                    <option value="clinic_announcement">Clinic Announcement</option>
                    <option value="loyalty_reward">Loyalty Reward Notice</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Language</label>
                  <select
                    value={tmplLang}
                    onChange={(e) => setTmplLang(e.target.value as any)}
                    className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                  >
                    <option value="en">English (en)</option>
                    <option value="hi">Hindi (hi)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Subject Template</label>
                <input
                  type="text"
                  value={tmplSubject}
                  onChange={(e) => setTmplSubject(e.target.value)}
                  placeholder="e.g. Appointment Reminder - SmartCare Clinic"
                  className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Body Template (use {'{{patientName}}'}, etc.)</label>
                <textarea
                  required
                  rows={4}
                  value={tmplBody}
                  onChange={(e) => setTmplBody(e.target.value)}
                  placeholder="Dear {{patientName}}, your appointment is on..."
                  className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Version Change Notes</label>
                <input
                  type="text"
                  required
                  value={tmplChangeNotes}
                  onChange={(e) => setTmplChangeNotes(e.target.value)}
                  placeholder="e.g. Updated wording for clarity"
                  className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowTemplateModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm transition disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Save Template'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: CAMPAIGN DRAFT */}
      {showCampaignModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl max-w-lg w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Create Campaign Draft</h3>
            <form onSubmit={handleCreateCampaign} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Campaign Name</label>
                <input
                  type="text"
                  required
                  value={cmpName}
                  onChange={(e) => setCmpName(e.target.value)}
                  placeholder="e.g. Monthly Routine Checkup Reminder"
                  className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Operational Purpose</label>
                <input
                  type="text"
                  required
                  value={cmpPurpose}
                  onChange={(e) => setCmpPurpose(e.target.value)}
                  placeholder="e.g. Remind patients due for routine health follow-ups"
                  className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Target Segment</label>
                  <select
                    value={cmpSegmentId}
                    onChange={(e) => setCmpSegmentId(e.target.value)}
                    className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                  >
                    {crmSegments.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Message Template</label>
                  <select
                    value={cmpTemplateId}
                    onChange={(e) => setCmpTemplateId(e.target.value)}
                    className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                  >
                    {crmTemplates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Channel</label>
                <select
                  value={cmpChannel}
                  onChange={(e) => setCmpChannel(e.target.value as any)}
                  className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                >
                  <option value="In-App Notification">In-App Notification (Spark Free Tier)</option>
                  <option value="Desk Follow-Up Task">Desk Follow-Up Task</option>
                </select>
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowCampaignModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm transition disabled:opacity-50"
                >
                  {isSubmitting ? 'Creating...' : 'Create Draft'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: ENGAGEMENT TASK */}
      {showTaskModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Create Engagement Follow-Up Task</h3>
            <form onSubmit={handleCreateTask} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Select Patient</label>
                <select
                  required
                  value={taskPatientId}
                  onChange={(e) => setTaskPatientId(e.target.value)}
                  className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                >
                  <option value="">-- Choose Patient --</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.patientId})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Task Category</label>
                  <select
                    value={taskCategory}
                    onChange={(e) => setTaskCategory(e.target.value as any)}
                    className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                  >
                    <option value="General Outreach">General Outreach</option>
                    <option value="Appointment Reminder">Appointment Reminder</option>
                    <option value="Care Follow-Up">Care Follow-Up</option>
                    <option value="Feedback Follow-Up">Feedback Follow-Up</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Priority</label>
                  <select
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(e.target.value as any)}
                    className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Due Date</label>
                <input
                  type="date"
                  required
                  value={taskDueDate}
                  onChange={(e) => setTaskDueDate(e.target.value)}
                  className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowTaskModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm transition disabled:opacity-50"
                >
                  {isSubmitting ? 'Creating...' : 'Create Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: CONTACT ATTEMPT */}
      {showContactModal && selectedTaskForContact && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Log Contact Attempt ({selectedTaskForContact.taskCode})
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Patient: <span className="font-semibold text-slate-900 dark:text-white">{selectedTaskForContact.patientName}</span>
            </p>
            <form onSubmit={handleRecordContact} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Channel</label>
                <select
                  value={contactChannel}
                  onChange={(e) => setContactChannel(e.target.value as any)}
                  className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                >
                  <option value="Phone Call">Phone Call</option>
                  <option value="In-Person Desk">In-Person Desk</option>
                  <option value="In-App Portal Note">In-App Portal Note</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Outcome</label>
                <select
                  value={contactOutcome}
                  onChange={(e) => setContactOutcome(e.target.value as any)}
                  className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                >
                  <option value="Contacted - Confirmed">Contacted - Confirmed</option>
                  <option value="Contacted - Rescheduled">Contacted - Rescheduled</option>
                  <option value="No Answer / Left Note">No Answer / Left Note</option>
                  <option value="Unreachable">Unreachable</option>
                  <option value="Patient Declined Outreach">Patient Declined Outreach</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Contact Notes (Required)</label>
                <textarea
                  required
                  rows={3}
                  value={contactNotes}
                  onChange={(e) => setContactNotes(e.target.value)}
                  placeholder="Summarize operational conversation..."
                  className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowContactModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm transition disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Record Attempt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: LOYALTY CONFIG */}
      {showLoyaltyConfigModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl max-w-lg w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Configure Loyalty Programme</h3>
            <form onSubmit={handleSaveLoyaltyConfig} className="space-y-4">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="loy-enabled"
                  checked={loyaltyEnabled}
                  onChange={(e) => setLoyaltyEnabled(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                />
                <label htmlFor="loy-enabled" className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Enable Loyalty & Patient Appreciation Programme
                </label>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Programme Name</label>
                <input
                  type="text"
                  required
                  value={loyaltyProgName}
                  onChange={(e) => setLoyaltyProgName(e.target.value)}
                  className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Points per Completed Visit</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={loyaltyPointsVisit}
                    onChange={(e) => setLoyaltyPointsVisit(Number(e.target.value))}
                    className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Min Points to Redeem</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={loyaltyMinRedeem}
                    onChange={(e) => setLoyaltyMinRedeem(Number(e.target.value))}
                    className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Expiry Days</label>
                <input
                  type="number"
                  min={30}
                  required
                  value={loyaltyExpiryDays}
                  onChange={(e) => setLoyaltyExpiryDays(Number(e.target.value))}
                  className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Terms & Conditions (Non-Clinical)</label>
                <textarea
                  required
                  rows={3}
                  value={loyaltyTerms}
                  onChange={(e) => setLoyaltyTerms(e.target.value)}
                  className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowLoyaltyConfigModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm transition disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Save Configuration'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 6: LOYALTY ACTION */}
      {showLoyaltyActionModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Loyalty Ledger Transaction</h3>
            <form onSubmit={handleExecuteLoyaltyAction} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Action Type</label>
                <select
                  value={loyaltyActionType}
                  onChange={(e) => setLoyaltyActionType(e.target.value as any)}
                  className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                >
                  <option value="award">Award Attendance Points</option>
                  <option value="redeem">Redeem Points</option>
                  {isAdmin && <option value="adjust">Manual Admin Adjustment</option>}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Patient</label>
                <select
                  required
                  value={loyaltyActionPatientId}
                  onChange={(e) => setLoyaltyActionPatientId(e.target.value)}
                  className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                >
                  <option value="">-- Choose Patient --</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.patientId})
                    </option>
                  ))}
                </select>
              </div>
              {loyaltyActionType !== 'award' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Points Delta</label>
                  <input
                    type="number"
                    required
                    value={loyaltyActionPoints}
                    onChange={(e) => setLoyaltyActionPoints(Number(e.target.value))}
                    className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                  />
                </div>
              )}
              {loyaltyActionType === 'adjust' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Justification Reason</label>
                  <input
                    type="text"
                    required
                    value={loyaltyActionReason}
                    onChange={(e) => setLoyaltyActionReason(e.target.value)}
                    placeholder="Reason for manual adjustment"
                    className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2"
                  />
                </div>
              )}
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowLoyaltyActionModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm transition disabled:opacity-50"
                >
                  {isSubmitting ? 'Processing...' : 'Confirm Transaction'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
