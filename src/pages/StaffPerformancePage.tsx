/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import {
  AppraisalCategoryEvaluation,
  AppraisalCycleStatus,
  AppraisalEvaluationCategory,
  AppraisalRecordStatus,
  DevelopmentGoalStatus,
  QualitativePerformanceDescriptor,
  StaffAppraisalRecord,
  StaffDevelopmentGoalRecord,
  StaffRecognitionSupportRecord,
  StaffRecognitionSupportType,
  StaffRole,
  WorkflowTaskPriority,
} from '../types/clinic';
import {
  APPRAISAL_EVALUATION_CATEGORIES,
  QUALITATIVE_PERFORMANCE_DESCRIPTORS,
  STAFF_PERFORMANCE_DISCLOSURES,
  canAdministerAppraisalCycles,
  canManageOrReviewDepartmentAppraisals,
  canReadConfidentialReviewerNotes,
} from '../lib/staffPerformance';
import { resolveRecordBranchId } from '../lib/branchIsolation';
import { triggerCsvDownload } from '../lib/reportExporter';
import {
  AlertTriangle,
  Award,
  BellRing,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  FileCheck2,
  History,
  Info,
  ListChecks,
  Lock,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Target,
  UserCheck,
  Users,
  X,
} from 'lucide-react';

type PerformanceTab = 'overview' | 'appraisals' | 'cycles' | 'goals' | 'recognition';

const STATUS_BADGE_MAP: Record<AppraisalRecordStatus, string> = {
  Draft: 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  'Self-Assessment':
    'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
  'Manager Review':
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  'Revision Requested':
    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
  Approved:
    'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800',
  Closed:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
};

const GOAL_STATUS_MAP: Record<DevelopmentGoalStatus, string> = {
  'Not Started': 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  'In Progress': 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  Postponed: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  Cancelled: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
};

export const StaffPerformancePage: React.FC = () => {
  const { currentUser } = useAuth();
  const { language } = useLanguage();
  const {
    branches,
    staff,
    staffTrainingRecords,
    staffCompetencyRecords,
    appraisalCycles,
    staffAppraisals,
    staffDevelopmentGoals,
    staffRecognitionSupport,
    rolePermissions,
    getClinicToday,
    canPerform,
    createAppraisalCycle,
    transitionAppraisalCycleStatus,
    createAndAssignStaffAppraisal,
    submitStaffSelfAssessment,
    submitReviewerAssessment,
    requestAppraisalRevision,
    approveAndCloseAppraisal,
    issueAuthorizedAppraisalCorrection,
    acknowledgeCompletedAppraisal,
    submitAppraisalDispute,
    resolveAppraisalDispute,
    createStaffDevelopmentGoal,
    updateDevelopmentGoalProgress,
    createPerformanceGoalFollowUpTask,
    createStaffRecognitionSupport,
    respondToStaffRecognitionSupport,
    logConfidentialAppraisalAccess,
    exportStaffPerformanceCsv,
    dispatchStaffPerformanceAlerts,
    getStaffPerformanceDashboardSummary,
  } = useData();

  const isHindi = language === 'hi';
  const todayIso = getClinicToday();

  const [activeTab, setActiveTab] = useState<PerformanceTab>('overview');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [cycleFilter, setCycleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [bannerMessage, setBannerMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Modals & Drawers
  const [selectedAppraisalId, setSelectedAppraisalId] = useState<string | null>(null);
  const [showCreateCycleModal, setShowCreateCycleModal] = useState(false);
  const [showAssignAppraisalModal, setShowAssignAppraisalModal] = useState(false);
  const [showCreateGoalModal, setShowCreateGoalModal] = useState(false);
  const [selectedGoalForUpdate, setSelectedGoalForUpdate] = useState<StaffDevelopmentGoalRecord | null>(null);
  const [selectedGoalForTask, setSelectedGoalForTask] = useState<StaffDevelopmentGoalRecord | null>(null);
  const [showCreateRecognitionModal, setShowCreateRecognitionModal] = useState(false);
  const [selectedRecognitionForRespond, setSelectedRecognitionForRespond] =
    useState<StaffRecognitionSupportRecord | null>(null);

  // Create Cycle form state
  const [cycleTitle, setCycleTitle] = useState('');
  const [cyclePeriod, setCyclePeriod] = useState('');
  const [cycleStart, setCycleStart] = useState(todayIso);
  const [cycleDue, setCycleDue] = useState(todayIso);
  const [cycleEnd, setCycleEnd] = useState(todayIso);
  const [cycleBranchScope, setCycleBranchScope] = useState<string>('all');
  const [cycleInitialStatus, setCycleInitialStatus] = useState<'Draft' | 'Open'>('Open');
  const [cycleNotes, setCycleNotes] = useState('');

  // Assign Appraisal form state
  const [assignCycleId, setAssignCycleId] = useState('');
  const [assignStaffId, setAssignStaffId] = useState('');
  const [assignReviewerId, setAssignReviewerId] = useState('');
  const [assignDueDate, setAssignDueDate] = useState('');

  // Appraisal Detail Workspace states
  const [selfSummary, setSelfSummary] = useState('');
  const [selfStrengths, setSelfStrengths] = useState('');
  const [selfChallenges, setSelfChallenges] = useState('');
  const [selfEvidenceInput, setSelfEvidenceInput] = useState('');
  const [revStrengths, setRevStrengths] = useState('');
  const [revImprovements, setRevImprovements] = useState('');
  const [revFeedback, setRevFeedback] = useState('');
  const [revConfidentialNotes, setRevConfidentialNotes] = useState('');
  const [revCategories, setRevCategories] = useState<AppraisalCategoryEvaluation[]>([]);
  const [revisionReasonInput, setRevisionReasonInput] = useState('');
  const [approvalNoteInput, setApprovalNoteInput] = useState('');
  const [correctionReasonInput, setCorrectionReasonInput] = useState('');
  const [staffAckComment, setStaffAckComment] = useState('');
  const [disputeReasonInput, setDisputeReasonInput] = useState('');
  const [disputeOutcome, setDisputeOutcome] = useState<'Resolved - Revision Issued' | 'Resolved - Upheld'>(
    'Resolved - Upheld'
  );
  const [disputeResolutionInput, setDisputeResolutionInput] = useState('');
  const [showConfidentialPanel, setShowConfidentialPanel] = useState(false);

  // Development Goal form state
  const [goalStaffId, setGoalStaffId] = useState('');
  const [goalTitle, setGoalTitle] = useState('');
  const [goalDesc, setGoalDesc] = useState('');
  const [goalTargetDate, setGoalTargetDate] = useState('');
  const [goalAppraisalId, setGoalAppraisalId] = useState('');
  const [goalReviewMeetingDate, setGoalReviewMeetingDate] = useState('');
  const [goalMilestoneText, setGoalMilestoneText] = useState('');
  const [goalLinkedTrainingId, setGoalLinkedTrainingId] = useState('');
  const [goalLinkedCompId, setGoalLinkedCompId] = useState('');

  // Goal Progress form state
  const [goalNextStatus, setGoalNextStatus] = useState<DevelopmentGoalStatus>('In Progress');
  const [goalProgressPercent, setGoalProgressPercent] = useState<number>(50);
  const [goalProgressNote, setGoalProgressNote] = useState('');
  const [goalStatusReason, setGoalStatusReason] = useState('');
  const [goalCompletedMilestoneId, setGoalCompletedMilestoneId] = useState('');
  const [goalMeetingNotesInput, setGoalMeetingNotesInput] = useState('');

  // Follow-up Task form state
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskPriority, setTaskPriority] = useState<WorkflowTaskPriority>('Medium');
  const [taskDueDate, setTaskDueDate] = useState(todayIso);

  // Recognition / Coaching form state
  const [recType, setRecType] = useState<StaffRecognitionSupportType>('Recognition');
  const [recStaffId, setRecStaffId] = useState('');
  const [recTitle, setRecTitle] = useState('');
  const [recSummary, setRecSummary] = useState('');
  const [recContribution, setRecContribution] = useState('');
  const [recObjectivesText, setRecObjectivesText] = useState('');
  const [recReviewDate, setRecReviewDate] = useState('');
  const [recConfidentialNotes, setRecConfidentialNotes] = useState('');
  const [recResponseInput, setRecResponseInput] = useState('');

  const actorCtx = useMemo(() => {
    if (!currentUser) return null;
    return {
      uid: currentUser.uid || currentUser.id,
      name: currentUser.name,
      role: currentUser.role,
      status: currentUser.status,
      branchId: currentUser.branchId,
      branchIds: currentUser.branchIds,
      department: currentUser.department,
    };
  }, [currentUser]);

  const isAdmin = useMemo(
    () => Boolean(actorCtx && canAdministerAppraisalCycles(actorCtx)),
    [actorCtx]
  );

  const canCreateOrAssign = canPerform('staffPerformance', 'create');
  const canEditReviews = canPerform('staffPerformance', 'edit');
  const canApproveAppraisals = canPerform('staffPerformance', 'approve');
  const canExportSummaries = canPerform('staffPerformance', 'export');

  const summary = useMemo(
    () => getStaffPerformanceDashboardSummary(branchFilter),
    [getStaffPerformanceDashboardSummary, branchFilter]
  );

  const filteredAppraisals = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return staffAppraisals.filter((a) => {
      if (branchFilter !== 'all' && resolveRecordBranchId(a.branchId) !== branchFilter) return false;
      if (cycleFilter !== 'all' && a.cycleId !== cycleFilter) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (q) {
        const hay = `${a.appraisalCode} ${a.staffName} ${a.department} ${a.periodLabel} ${a.reviewerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [staffAppraisals, branchFilter, cycleFilter, statusFilter, searchTerm]);

  const filteredGoals = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return staffDevelopmentGoals.filter((g) => {
      if (branchFilter !== 'all' && resolveRecordBranchId(g.branchId) !== branchFilter) return false;
      if (q) {
        const hay = `${g.goalCode} ${g.title} ${g.staffName} ${g.department}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [staffDevelopmentGoals, branchFilter, searchTerm]);

  const filteredRecognition = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return staffRecognitionSupport.filter((r) => {
      if (branchFilter !== 'all' && resolveRecordBranchId(r.branchId) !== branchFilter) return false;
      if (q) {
        const hay = `${r.recordCode} ${r.title} ${r.staffName} ${r.recordType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [staffRecognitionSupport, branchFilter, searchTerm]);

  const selectedAppraisal: StaffAppraisalRecord | null = useMemo(
    () => staffAppraisals.find((a) => a.id === selectedAppraisalId) || null,
    [staffAppraisals, selectedAppraisalId]
  );

  const openAppraisalWorkspace = (appraisal: StaffAppraisalRecord) => {
    setSelectedAppraisalId(appraisal.id);
    setSelfSummary(appraisal.selfAssessmentSummary || '');
    setSelfStrengths(appraisal.selfAssessmentStrengths || '');
    setSelfChallenges(appraisal.selfAssessmentChallenges || '');
    setSelfEvidenceInput(appraisal.evidenceReferences.join(', '));
    setRevStrengths(appraisal.strengths || '');
    setRevImprovements(appraisal.improvementAreas || '');
    setRevFeedback(appraisal.managerFeedback || '');
    setRevConfidentialNotes(appraisal.confidentialReviewerNotes || '');
    setRevCategories(appraisal.categoryEvaluations.map((c) => ({ ...c })));
    setRevisionReasonInput('');
    setApprovalNoteInput('');
    setCorrectionReasonInput('');
    setStaffAckComment(appraisal.staffComments || '');
    setDisputeReasonInput('');
    setDisputeResolutionInput('');
    setShowConfidentialPanel(false);
  };

  const handleActionFeedback = (type: 'success' | 'error', text: string) => {
    setBannerMessage({ type, text });
  };

  const handleExportCsv = async () => {
    try {
      const csv = await exportStaffPerformanceCsv({ branchId: branchFilter });
      const dateStamp = todayIso || new Date().toISOString().split('T')[0];
      triggerCsvDownload(csv, `smartcare-staff-performance-${branchFilter}-${dateStamp}.csv`);
      handleActionFeedback(
        'success',
        'Exported privacy-filtered Staff Performance CSV (confidential notes and patient PII excluded).'
      );
    } catch (err: any) {
      handleActionFeedback('error', err?.message || 'Unable to export CSV.');
    }
  };

  const handleDispatchAlerts = async () => {
    try {
      const count = await dispatchStaffPerformanceAlerts(todayIso);
      handleActionFeedback(
        'success',
        count > 0
          ? `Dispatched ${count} due appraisal / development goal review notification(s).`
          : 'No new overdue appraisal or development review alerts found today.'
      );
    } catch (err: any) {
      handleActionFeedback('error', err?.message || 'Unable to dispatch alerts.');
    }
  };

  const handleCreateCycle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await createAppraisalCycle({
        title: cycleTitle,
        periodLabel: cyclePeriod,
        startDate: cycleStart,
        dueDate: cycleDue,
        endDate: cycleEnd,
        branchScopeIds: cycleBranchScope === 'all' ? [] : [cycleBranchScope],
        initialStatus: cycleInitialStatus,
        notes: cycleNotes,
      });
      setShowCreateCycleModal(false);
      setCycleTitle('');
      setCyclePeriod('');
      setCycleNotes('');
      handleActionFeedback('success', `Appraisal cycle ${created.cycleCode} (${created.periodLabel}) created.`);
    } catch (err: any) {
      handleActionFeedback('error', err?.message || 'Failed to create appraisal cycle.');
    }
  };

  const handleAssignAppraisal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await createAndAssignStaffAppraisal({
        cycleId: assignCycleId,
        staffIdOrUid: assignStaffId,
        reviewerIdOrUid: assignReviewerId,
        dueDate: assignDueDate || undefined,
      });
      setShowAssignAppraisalModal(false);
      setAssignStaffId('');
      setAssignReviewerId('');
      setAssignDueDate('');
      handleActionFeedback(
        'success',
        `Assigned ${created.appraisalCode} to ${created.staffName} with reviewer ${created.reviewerName}.`
      );
    } catch (err: any) {
      handleActionFeedback('error', err?.message || 'Failed to assign appraisal.');
    }
  };

  const handleSaveSelfAssessment = async (submitToManagerReview: boolean) => {
    if (!selectedAppraisal) return;
    try {
      const evidenceList = selfEvidenceInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const updated = await submitStaffSelfAssessment({
        appraisalId: selectedAppraisal.id,
        selfAssessmentSummary: selfSummary,
        selfAssessmentStrengths: selfStrengths,
        selfAssessmentChallenges: selfChallenges,
        evidenceReferences: evidenceList,
        submitToManagerReview,
      });
      openAppraisalWorkspace(updated);
      handleActionFeedback(
        'success',
        submitToManagerReview
          ? `Self-assessment for ${updated.appraisalCode} submitted to ${updated.reviewerName}.`
          : `Self-assessment draft saved for ${updated.appraisalCode}.`
      );
    } catch (err: any) {
      handleActionFeedback('error', err?.message || 'Unable to save self-assessment.');
    }
  };

  const handleSaveManagerReview = async () => {
    if (!selectedAppraisal) return;
    try {
      const updated = await submitReviewerAssessment({
        appraisalId: selectedAppraisal.id,
        categoryEvaluations: revCategories,
        strengths: revStrengths,
        improvementAreas: revImprovements,
        managerFeedback: revFeedback,
        confidentialReviewerNotes: canReadConfidentialReviewerNotes(
          actorCtx!,
          selectedAppraisal,
          rolePermissions
        )
          ? revConfidentialNotes
          : undefined,
      });
      openAppraisalWorkspace(updated);
      handleActionFeedback('success', `Manager review saved for ${updated.appraisalCode}.`);
    } catch (err: any) {
      handleActionFeedback('error', err?.message || 'Unable to save reviewer assessment.');
    }
  };

  const handleRequestRevision = async () => {
    if (!selectedAppraisal) return;
    try {
      const updated = await requestAppraisalRevision({
        appraisalId: selectedAppraisal.id,
        reason: revisionReasonInput,
      });
      openAppraisalWorkspace(updated);
      handleActionFeedback('success', `Revision requested on ${updated.appraisalCode}.`);
    } catch (err: any) {
      handleActionFeedback('error', err?.message || 'Unable to request revision.');
    }
  };

  const handleApproveAndClose = async () => {
    if (!selectedAppraisal) return;
    try {
      const updated = await approveAndCloseAppraisal({
        appraisalId: selectedAppraisal.id,
        closeImmediately: true,
        approvalNote: approvalNoteInput,
      });
      openAppraisalWorkspace(updated);
      handleActionFeedback(
        'success',
        `Appraisal ${updated.appraisalCode} approved & closed (immutable snapshot v${updated.revisionNumber} saved).`
      );
    } catch (err: any) {
      handleActionFeedback('error', err?.message || 'Unable to approve appraisal.');
    }
  };

  const handleIssueCorrection = async () => {
    if (!selectedAppraisal) return;
    try {
      const updated = await issueAuthorizedAppraisalCorrection({
        appraisalId: selectedAppraisal.id,
        correctionReason: correctionReasonInput,
      });
      openAppraisalWorkspace(updated);
      handleActionFeedback(
        'success',
        `Authorized revision v${updated.revisionNumber} opened on ${updated.appraisalCode}; historical snapshot preserved.`
      );
    } catch (err: any) {
      handleActionFeedback('error', err?.message || 'Unable to issue authorized revision.');
    }
  };

  const handleAcknowledgeAppraisal = async () => {
    if (!selectedAppraisal) return;
    try {
      const updated = await acknowledgeCompletedAppraisal({
        appraisalId: selectedAppraisal.id,
        staffComments: staffAckComment,
      });
      openAppraisalWorkspace(updated);
      handleActionFeedback('success', `Appraisal ${updated.appraisalCode} acknowledged.`);
    } catch (err: any) {
      handleActionFeedback('error', err?.message || 'Unable to record acknowledgement.');
    }
  };

  const handleSubmitDispute = async () => {
    if (!selectedAppraisal) return;
    try {
      const updated = await submitAppraisalDispute({
        appraisalId: selectedAppraisal.id,
        disputeReason: disputeReasonInput,
      });
      openAppraisalWorkspace(updated);
      handleActionFeedback('success', `Correction/dispute request submitted on ${updated.appraisalCode}.`);
    } catch (err: any) {
      handleActionFeedback('error', err?.message || 'Unable to submit dispute.');
    }
  };

  const handleResolveDispute = async () => {
    if (!selectedAppraisal) return;
    try {
      const updated = await resolveAppraisalDispute({
        appraisalId: selectedAppraisal.id,
        outcome: disputeOutcome,
        resolutionNotes: disputeResolutionInput,
      });
      openAppraisalWorkspace(updated);
      handleActionFeedback('success', `Dispute resolved on ${updated.appraisalCode} (${disputeOutcome}).`);
    } catch (err: any) {
      handleActionFeedback('error', err?.message || 'Unable to resolve dispute.');
    }
  };

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const targetId = goalStaffId || currentUser?.staffId || currentUser?.uid || currentUser?.id || '';
      const milestones = goalMilestoneText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((title) => ({ title, targetDate: goalTargetDate }));
      const created = await createStaffDevelopmentGoal({
        staffIdOrUid: targetId,
        appraisalId: goalAppraisalId || undefined,
        title: goalTitle,
        description: goalDesc,
        targetDate: goalTargetDate,
        milestones,
        linkedTrainingIds: goalLinkedTrainingId ? [goalLinkedTrainingId] : [],
        linkedCompetencyIds: goalLinkedCompId ? [goalLinkedCompId] : [],
        reviewMeetingDate: goalReviewMeetingDate || undefined,
      });
      setShowCreateGoalModal(false);
      setGoalTitle('');
      setGoalDesc('');
      setGoalMilestoneText('');
      setGoalLinkedTrainingId('');
      setGoalLinkedCompId('');
      handleActionFeedback('success', `Development goal ${created.goalCode} created.`);
    } catch (err: any) {
      handleActionFeedback('error', err?.message || 'Unable to create development goal.');
    }
  };

  const handleUpdateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGoalForUpdate) return;
    try {
      await updateDevelopmentGoalProgress({
        goalId: selectedGoalForUpdate.id,
        nextStatus: goalNextStatus,
        progressPercent: goalProgressPercent,
        note: goalProgressNote,
        reason: goalStatusReason || undefined,
        completedMilestoneId: goalCompletedMilestoneId || undefined,
        reviewMeetingNotes: goalMeetingNotesInput || undefined,
      });
      setSelectedGoalForUpdate(null);
      setGoalProgressNote('');
      setGoalStatusReason('');
      setGoalCompletedMilestoneId('');
      setGoalMeetingNotesInput('');
      handleActionFeedback('success', `Updated development goal ${selectedGoalForUpdate.goalCode}.`);
    } catch (err: any) {
      handleActionFeedback('error', err?.message || 'Unable to update goal progress.');
    }
  };

  const handleCreateGoalTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGoalForTask) return;
    try {
      const res = await createPerformanceGoalFollowUpTask({
        goalId: selectedGoalForTask.id,
        title: taskTitle,
        description: taskDesc,
        priority: taskPriority,
        dueDate: taskDueDate,
      });
      setSelectedGoalForTask(null);
      setTaskTitle('');
      setTaskDesc('');
      handleActionFeedback(
        'success',
        `Linked follow-up task ${res.task.taskReference} to goal ${res.goal.goalCode}.`
      );
    } catch (err: any) {
      handleActionFeedback('error', err?.message || 'Unable to create follow-up task.');
    }
  };

  const handleCreateRecognition = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await createStaffRecognitionSupport({
        recordType: recType,
        staffIdOrUid: recStaffId,
        title: recTitle,
        summary: recSummary,
        positiveContribution: recContribution || undefined,
        supportObjectives: recObjectivesText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        reviewDate: recReviewDate || undefined,
        confidentialReviewerNotes: recConfidentialNotes || undefined,
      });
      setShowCreateRecognitionModal(false);
      setRecTitle('');
      setRecSummary('');
      setRecContribution('');
      setRecObjectivesText('');
      setRecConfidentialNotes('');
      handleActionFeedback('success', `Created ${created.recordType} ${created.recordCode}.`);
    } catch (err: any) {
      handleActionFeedback('error', err?.message || 'Unable to create recognition/coaching record.');
    }
  };

  const handleRespondRecognition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecognitionForRespond) return;
    try {
      await respondToStaffRecognitionSupport({
        recordId: selectedRecognitionForRespond.id,
        staffResponse: recResponseInput,
        acknowledge: true,
      });
      setSelectedRecognitionForRespond(null);
      setRecResponseInput('');
      handleActionFeedback('success', 'Response & acknowledgement recorded.');
    } catch (err: any) {
      handleActionFeedback('error', err?.message || 'Unable to submit response.');
    }
  };

  const eligibleStaffList = useMemo(() => {
    if (!currentUser || !actorCtx) return staff;
    if (isAdmin) return staff;
    return staff.filter((s) =>
      canManageOrReviewDepartmentAppraisals(
        actorCtx,
        resolveRecordBranchId(s.branchId),
        s.department,
        rolePermissions
      )
    );
  }, [staff, currentUser, actorCtx, isAdmin, rolePermissions]);

  const canRevealConfidentialOnSelected = useMemo(() => {
    if (!actorCtx || !selectedAppraisal) return false;
    return canReadConfidentialReviewerNotes(actorCtx, selectedAppraisal, rolePermissions);
  }, [actorCtx, selectedAppraisal, rolePermissions]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <Target className="w-6 h-6 text-teal-600 dark:text-teal-400" />
            {isHindi
              ? 'स्टाफ प्रदर्शन, मूल्यांकन एवं व्यावसायिक विकास'
              : 'Staff Performance, Appraisals & Development'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {isHindi
              ? 'भूमिका-संरक्षित वार्षिक/त्रैमासिक मूल्यांकन, स्व-मूल्यांकन, विकास लक्ष्य और गैर-दंडात्मक कोचिंग।'
              : 'Structured appraisal cycles, factual vs. reviewer observation separation, development goals, and supportive coaching.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            aria-label="Filter by Branch"
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
          >
            <option value="all">{isHindi ? 'सभी शाखाएं' : 'All Accessible Branches'}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          {canApproveAppraisals && (
            <button
              type="button"
              onClick={handleDispatchAlerts}
              className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <BellRing className="w-4 h-4 text-amber-600" />
              {isHindi ? 'अलर्ट भेजें' : 'Scan Due Alerts'}
            </button>
          )}

          {canExportSummaries && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-4 h-4 text-teal-600" />
              {isHindi ? 'CSV निर्यात' : 'Export Summary CSV'}
            </button>
          )}

          {canCreateOrAssign && (
            <button
              type="button"
              onClick={() => {
                setAssignCycleId(appraisalCycles.find((c) => c.status === 'Open')?.id || appraisalCycles[0]?.id || '');
                setShowAssignAppraisalModal(true);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg bg-teal-600 text-white hover:bg-teal-700"
            >
              <Plus className="w-4 h-4" />
              {isHindi ? 'मूल्यांकन असाइन करें' : 'Assign Appraisal'}
            </button>
          )}
        </div>
      </div>

      {/* Safeguard Disclosure Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-4 py-3 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
          <p className="font-medium text-slate-800 dark:text-slate-100">
            {STAFF_PERFORMANCE_DISCLOSURES.nonClinicalOutcomeNotice}
          </p>
          <p>{STAFF_PERFORMANCE_DISCLOSURES.factualVsOpinionNotice}</p>
        </div>
      </div>

      {bannerMessage && (
        <div
          role="alert"
          className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-sm ${
            bannerMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{bannerMessage.text}</span>
          <button type="button" onClick={() => setBannerMessage(null)} aria-label="Dismiss notification">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="border-b border-slate-200 dark:border-slate-800 flex flex-wrap gap-2">
        {(
          [
            { id: 'overview', label: isHindi ? 'सारांश एवं रुझान' : 'Overview & Trends', icon: Users },
            { id: 'appraisals', label: isHindi ? 'मूल्यांकन एवं समीक्षा' : 'Appraisals & Reviews', icon: ClipboardCheck },
            { id: 'cycles', label: isHindi ? 'मूल्यांकन चक्र' : 'Appraisal Cycles', icon: Calendar },
            { id: 'goals', label: isHindi ? 'विकास लक्ष्य' : 'Development Goals', icon: ListChecks },
            { id: 'recognition', label: isHindi ? 'प्रशंसा एवं कोचिंग' : 'Recognition & Coaching', icon: Award },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                active
                  ? 'border-teal-600 text-teal-700 dark:text-teal-400'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & TRENDS */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Cycles</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {summary.activeCyclesCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Self-Assessments Due</p>
              <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
                {summary.pendingSelfAssessmentCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Manager Reviews</p>
              <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
                {summary.pendingManagerReviewCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Approved & Closed</p>
              <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                {summary.approvedOrClosedCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Avg Goal Progress</p>
              <p className="text-2xl font-bold text-teal-600 dark:text-teal-400 mt-1 tabular-nums">
                {summary.avgGoalProgressPercent}%
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Overdue Deadlines</p>
              <p className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
                {summary.overdueAppraisalsCount}
              </p>
            </div>
          </div>

          {/* Department & Branch Aggregate Trends (No rankings) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
                Department Completion & Goal Progress
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Aggregate completion counts only — no automated clinical scoring or punitive ranking.
              </p>
              {summary.departmentTrends.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">No visible appraisal records in scope.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500">
                        <th className="py-2 pr-3">Department</th>
                        <th className="py-2 px-3 text-right">Total</th>
                        <th className="py-2 px-3 text-right">Completed</th>
                        <th className="py-2 px-3 text-right">Pending</th>
                        <th className="py-2 pl-3 text-right">Goal Avg</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {summary.departmentTrends.map((d) => (
                        <tr key={d.department}>
                          <td className="py-2.5 pr-3 font-medium text-slate-800 dark:text-slate-200">
                            {d.department}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums">{d.totalAppraisals}</td>
                          <td className="py-2.5 px-3 text-right text-emerald-600 dark:text-emerald-400 tabular-nums">
                            {d.completedCount}
                          </td>
                          <td className="py-2.5 px-3 text-right text-amber-600 dark:text-amber-400 tabular-nums">
                            {d.pendingCount}
                          </td>
                          <td className="py-2.5 pl-3 text-right tabular-nums">{d.avgGoalProgress}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
                Branch Appraisal Overview
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Branch-isolated operational progress across cycles and due dates.
              </p>
              {summary.branchTrends.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">No branch activity recorded.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500">
                        <th className="py-2 pr-3">Branch</th>
                        <th className="py-2 px-3 text-right">Total</th>
                        <th className="py-2 px-3 text-right">Completed</th>
                        <th className="py-2 px-3 text-right">Pending</th>
                        <th className="py-2 pl-3 text-right">Overdue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {summary.branchTrends.map((b) => {
                        const brName = branches.find((br) => br.id === b.branchId)?.name || b.branchId;
                        return (
                          <tr key={b.branchId}>
                            <td className="py-2.5 pr-3 font-medium text-slate-800 dark:text-slate-200">
                              {brName}
                            </td>
                            <td className="py-2.5 px-3 text-right tabular-nums">{b.totalAppraisals}</td>
                            <td className="py-2.5 px-3 text-right text-emerald-600 dark:text-emerald-400 tabular-nums">
                              {b.completedCount}
                            </td>
                            <td className="py-2.5 px-3 text-right text-amber-600 dark:text-amber-400 tabular-nums">
                              {b.pendingCount}
                            </td>
                            <td className="py-2.5 pl-3 text-right text-rose-600 dark:text-rose-400 tabular-nums">
                              {b.overdueCount}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: APPRAISALS & REVIEWS */}
      {activeTab === 'appraisals' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search appraisal code, staff, department, or reviewer..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>

            <select
              value={cycleFilter}
              onChange={(e) => setCycleFilter(e.target.value)}
              aria-label="Filter by Cycle"
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="all">All Cycles</option>
              {appraisalCycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.cycleCode} · {c.periodLabel}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by Status"
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="all">All Statuses</option>
              <option value="Draft">Draft</option>
              <option value="Self-Assessment">Self-Assessment</option>
              <option value="Manager Review">Manager Review</option>
              <option value="Revision Requested">Revision Requested</option>
              <option value="Approved">Approved</option>
              <option value="Closed">Closed</option>
            </select>
          </div>

          {filteredAppraisals.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-500">
              No accessible appraisal records match the selected filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {filteredAppraisals.map((a) => {
                const branchName = branches.find((b) => b.id === a.branchId)?.name || a.branchId;
                return (
                  <div
                    key={a.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-300">
                          {a.appraisalCode}
                        </span>
                        <span className={`px-2 py-0.5 text-xs font-medium rounded border ${STATUS_BADGE_MAP[a.status]}`}>
                          {a.status}
                        </span>
                        <span className="text-xs text-slate-500 tabular-nums">v{a.revisionNumber}</span>
                        {a.disputeStatus !== 'None' && (
                          <span className="px-2 py-0.5 text-xs font-medium rounded border bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300">
                            Dispute: {a.disputeStatus}
                          </span>
                        )}
                      </div>
                      <h3 className="font-semibold text-slate-900 dark:text-white">
                        {a.staffName}{' '}
                        <span className="text-sm font-normal text-slate-500">
                          · {a.staffRole} · {a.department}
                        </span>
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {a.cycleTitle} ({a.periodLabel}) · {branchName} · Reviewer: {a.reviewerName} · Due {a.dueDate}
                        {a.acknowledgedByStaff ? ' · Staff Acknowledged' : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openAppraisalWorkspace(a)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/30 text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-950/50"
                      >
                        <Eye className="w-4 h-4" />
                        Open Review
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: APPRAISAL CYCLES */}
      {activeTab === 'cycles' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Configurable review cycles with branch scope, evaluation categories, and duplicate-period prevention.
            </p>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowCreateCycleModal(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg bg-teal-600 text-white hover:bg-teal-700"
              >
                <Plus className="w-4 h-4" />
                New Appraisal Cycle
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {appraisalCycles.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs text-slate-500">{c.cycleCode}</span>
                    <h3 className="font-semibold text-slate-900 dark:text-white">{c.title}</h3>
                    <p className="text-xs text-slate-500">
                      Period: {c.periodLabel} · Start {c.startDate} · Due {c.dueDate} · End {c.endDate}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                    {c.status}
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Scope: {c.branchScopeIds.length === 0 ? 'All Branches' : c.branchScopeIds.join(', ')} · Roles:{' '}
                  {c.applicableRoles.join(', ')}
                </p>

                {isAdmin && c.status !== 'Archived' && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {c.status === 'Draft' && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await transitionAppraisalCycleStatus({ cycleId: c.id, nextStatus: 'Open' });
                            handleActionFeedback('success', `Cycle ${c.cycleCode} opened.`);
                          } catch (err: any) {
                            handleActionFeedback('error', err?.message || 'Action failed.');
                          }
                        }}
                        className="px-2.5 py-1 text-xs font-medium rounded bg-teal-600 text-white hover:bg-teal-700"
                      >
                        Open Cycle
                      </button>
                    )}
                    {c.status === 'Open' && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await transitionAppraisalCycleStatus({ cycleId: c.id, nextStatus: 'Closed' });
                            handleActionFeedback('success', `Cycle ${c.cycleCode} closed.`);
                          } catch (err: any) {
                            handleActionFeedback('error', err?.message || 'Action failed.');
                          }
                        }}
                        className="px-2.5 py-1 text-xs font-medium rounded border border-amber-300 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                      >
                        Close Cycle
                      </button>
                    )}
                    {c.status === 'Closed' && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await transitionAppraisalCycleStatus({ cycleId: c.id, nextStatus: 'Archived' });
                            handleActionFeedback('success', `Cycle ${c.cycleCode} archived.`);
                          } catch (err: any) {
                            handleActionFeedback('error', err?.message || 'Action failed.');
                          }
                        }}
                        className="px-2.5 py-1 text-xs font-medium rounded border border-slate-300 text-slate-700 dark:text-slate-300 hover:bg-slate-50"
                      >
                        Archive Cycle
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: DEVELOPMENT GOALS */}
      {activeTab === 'goals' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {STAFF_PERFORMANCE_DISCLOSURES.developmentGoalNotice}
            </p>
            <button
              type="button"
              onClick={() => {
                setGoalStaffId(currentUser?.staffId || currentUser?.uid || currentUser?.id || '');
                setGoalTargetDate(todayIso);
                setShowCreateGoalModal(true);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg bg-teal-600 text-white hover:bg-teal-700"
            >
              <Plus className="w-4 h-4" />
              New Development Goal
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {filteredGoals.map((g) => (
              <div
                key={g.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
              >
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-slate-500">{g.goalCode}</span>
                      <span className={`px-2 py-0.5 text-xs font-medium rounded border ${GOAL_STATUS_MAP[g.status]}`}>
                        {g.status}
                      </span>
                      <span className="text-xs font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                        {g.progressPercent}% Complete
                      </span>
                    </div>
                    <h3 className="font-semibold text-slate-900 dark:text-white mt-1">{g.title}</h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">{g.description}</p>
                    <p className="text-xs text-slate-500 mt-1">
                      Staff: {g.staffName} ({g.department}) · Target {g.targetDate}
                      {g.reviewMeetingDate ? ` · Review Meeting ${g.reviewMeetingDate}` : ''}
                      {g.linkedTaskIds.length > 0 ? ` · ${g.linkedTaskIds.length} Linked Task(s)` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedGoalForUpdate(g);
                        setGoalNextStatus(g.status);
                        setGoalProgressPercent(g.progressPercent);
                      }}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Update Progress
                    </button>
                    {canPerform('tasks', 'create') && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedGoalForTask(g);
                          setTaskTitle(`Goal Check-In: ${g.title}`);
                          setTaskDesc(`Follow-up action for development goal ${g.goalCode}`);
                          setTaskDueDate(g.reviewMeetingDate || g.targetDate || todayIso);
                        }}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30"
                      >
                        + Follow-Up Task
                      </button>
                    )}
                  </div>
                </div>

                {/* Progress bar */}
                <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-teal-600 transition-all"
                    style={{ width: `${Math.max(0, Math.min(100, g.progressPercent))}%` }}
                  />
                </div>

                {g.milestones.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                    {g.milestones.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center gap-2 text-xs px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70"
                      >
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 ${
                            m.completed ? 'text-emerald-600' : 'text-slate-300 dark:text-slate-600'
                          }`}
                        />
                        <span className={m.completed ? 'line-through text-slate-400' : 'text-slate-700 dark:text-slate-200'}>
                          {m.title} ({m.targetDate})
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {g.statusChangeReason && (
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    Status Reason: {g.statusChangeReason}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: RECOGNITION & COACHING */}
      {activeTab === 'recognition' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {STAFF_PERFORMANCE_DISCLOSURES.nonDisciplinaryNotice}
            </p>
            {canCreateOrAssign && (
              <button
                type="button"
                onClick={() => setShowCreateRecognitionModal(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg bg-teal-600 text-white hover:bg-teal-700"
              >
                <Plus className="w-4 h-4" />
                Issue Recognition / Coaching Plan
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4">
            {filteredRecognition.map((r) => (
              <div
                key={r.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-slate-500">{r.recordCode}</span>
                    <span className="px-2 py-0.5 text-xs font-medium rounded border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/30 text-teal-800 dark:text-teal-300">
                      {r.recordType}
                    </span>
                    <span className="text-xs text-slate-500">Status: {r.status}</span>
                  </div>
                  {(actorCtx?.uid === r.staffUid) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRecognitionForRespond(r);
                        setRecResponseInput(r.staffResponse || '');
                      }}
                      className="px-3 py-1 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {r.acknowledgedByStaff ? 'Update Response' : 'Acknowledge & Respond'}
                    </button>
                  )}
                </div>

                <h3 className="font-semibold text-slate-900 dark:text-white">
                  {r.title} <span className="text-sm font-normal text-slate-500">· {r.staffName}</span>
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300">{r.summary}</p>
                {r.supportObjectives && r.supportObjectives.length > 0 && (
                  <ul className="list-disc pl-5 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                    {r.supportObjectives.map((obj, idx) => (
                      <li key={idx}>{obj}</li>
                    ))}
                  </ul>
                )}
                {r.staffResponse && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-300">
                    Staff Response: {r.staffResponse}
                  </p>
                )}
                {r.confidentialReviewerNotes && (
                  <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                    Confidential Reviewer Note (Restricted): {r.confidentialReviewerNotes}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* APPRAISAL DETAIL WORKSPACE MODAL */}
      {/* ===================================================================== */}
      {selectedAppraisal && actorCtx && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-4xl max-h-[92vh] overflow-y-auto p-6 space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-500">
                    {selectedAppraisal.appraisalCode}
                  </span>
                  <span
                    className={`px-2 py-0.5 text-xs font-medium rounded border ${
                      STATUS_BADGE_MAP[selectedAppraisal.status]
                    }`}
                  >
                    {selectedAppraisal.status}
                  </span>
                  <span className="text-xs text-slate-500">Revision v{selectedAppraisal.revisionNumber}</span>
                </div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                  {selectedAppraisal.staffName} · {selectedAppraisal.cycleTitle}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Role: {selectedAppraisal.staffRole} · Department: {selectedAppraisal.department} · Reviewer:{' '}
                  {selectedAppraisal.reviewerName} · Due: {selectedAppraisal.dueDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAppraisalId(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Read-Only Recorded Operational Facts Card */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                <Info className="w-4 h-4 text-teal-600" />
                Read-Only Recorded Operational Facts (Separate from Reviewer Opinions)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-1">
                <div>
                  <span className="text-slate-500 block">Attendance Logs</span>
                  <span className="font-semibold tabular-nums">
                    {selectedAppraisal.readOnlyReferences.presentDays} Present /{' '}
                    {selectedAppraisal.readOnlyReferences.lateDays} Late /{' '}
                    {selectedAppraisal.readOnlyReferences.absentDays} Absent
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Approved Leave Days</span>
                  <span className="font-semibold tabular-nums">
                    {selectedAppraisal.readOnlyReferences.approvedLeaveDays} Day(s)
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Training Progress</span>
                  <span className="font-semibold tabular-nums">
                    {selectedAppraisal.readOnlyReferences.trainingCompletedCount}/
                    {selectedAppraisal.readOnlyReferences.trainingAssignedCount} Completed
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Verified Competencies</span>
                  <span className="font-semibold tabular-nums">
                    {selectedAppraisal.readOnlyReferences.competentCount}/
                    {selectedAppraisal.readOnlyReferences.competencyAssessedCount} Competent
                  </span>
                </div>
              </div>
            </div>

            {/* Staff Self-Assessment Section */}
            {actorCtx.uid === selectedAppraisal.staffUid &&
              (selectedAppraisal.status === 'Draft' ||
                selectedAppraisal.status === 'Self-Assessment' ||
                selectedAppraisal.status === 'Revision Requested') && (
                <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Staff Self-Assessment
                  </h3>
                  {selectedAppraisal.revisionReason && (
                    <p className="text-xs text-rose-700 dark:text-rose-300">
                      Revision Requested Reason: {selectedAppraisal.revisionReason}
                    </p>
                  )}
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Period Summary *
                    </label>
                    <textarea
                      rows={2}
                      value={selfSummary}
                      onChange={(e) => setSelfSummary(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Key Strengths & Contributions
                      </label>
                      <textarea
                        rows={2}
                        value={selfStrengths}
                        onChange={(e) => setSelfStrengths(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Operational Challenges & Support Needed
                      </label>
                      <textarea
                        rows={2}
                        value={selfChallenges}
                        onChange={(e) => setSelfChallenges(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Supporting Non-Clinical Evidence References (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={selfEvidenceInput}
                      onChange={(e) => setSelfEvidenceInput(e.target.value)}
                      placeholder="e.g. TRN-2026-01, SOP-LOG-14"
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleSaveSelfAssessment(false)}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      Save Draft
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveSelfAssessment(true)}
                      className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-teal-600 text-white hover:bg-teal-700"
                    >
                      Submit Self-Assessment to Reviewer
                    </button>
                  </div>
                </div>
              )}

            {/* Submitted Self-Assessment Read View */}
            {selectedAppraisal.selfAssessmentSummary && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-sm">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  Staff Self-Assessment Overview
                </h3>
                <p className="text-slate-700 dark:text-slate-300">{selectedAppraisal.selfAssessmentSummary}</p>
                {selectedAppraisal.selfAssessmentStrengths && (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    <strong>Strengths:</strong> {selectedAppraisal.selfAssessmentStrengths}
                  </p>
                )}
                {selectedAppraisal.selfAssessmentChallenges && (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    <strong>Challenges / Support Needed:</strong> {selectedAppraisal.selfAssessmentChallenges}
                  </p>
                )}
              </div>
            )}

            {/* Reviewer Qualitative Evaluation Section */}
            {actorCtx.uid !== selectedAppraisal.staffUid &&
              (isAdmin || selectedAppraisal.reviewerUid === actorCtx.uid) &&
              canEditReviews &&
              selectedAppraisal.status !== 'Approved' &&
              selectedAppraisal.status !== 'Closed' && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/30 dark:bg-amber-950/20 p-4 space-y-4">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Reviewer Qualitative Assessment (Qualitative Observations Only)
                  </h3>

                  <div className="space-y-3">
                    {revCategories.map((cat, idx) => (
                      <div
                        key={cat.category}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                            {cat.category}
                          </span>
                          <select
                            value={cat.qualitativeDescriptor || ''}
                            onChange={(e) => {
                              const next = [...revCategories];
                              next[idx] = {
                                ...cat,
                                qualitativeDescriptor: (e.target.value || undefined) as
                                  | QualitativePerformanceDescriptor
                                  | undefined,
                              };
                              setRevCategories(next);
                            }}
                            className="text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1"
                          >
                            <option value="">Select Qualitative Descriptor</option>
                            {QUALITATIVE_PERFORMANCE_DESCRIPTORS.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </select>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Recorded Fact Reference: {cat.recordedFactsSummary}
                        </p>
                        <input
                          type="text"
                          value={cat.reviewerObservations}
                          onChange={(e) => {
                            const next = [...revCategories];
                            next[idx] = { ...cat, reviewerObservations: e.target.value };
                            setRevCategories(next);
                          }}
                          placeholder="Reviewer contextual observation..."
                          className="w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium mb-1">Observed Strengths *</label>
                      <textarea
                        rows={2}
                        value={revStrengths}
                        onChange={(e) => setRevStrengths(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Development & Improvement Focus</label>
                      <textarea
                        rows={2}
                        value={revImprovements}
                        onChange={(e) => setRevImprovements(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Manager Feedback *</label>
                    <textarea
                      rows={2}
                      value={revFeedback}
                      onChange={(e) => setRevFeedback(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    />
                  </div>

                  {canRevealConfidentialOnSelected && (
                    <div>
                      <label className="block text-xs font-medium text-amber-800 dark:text-amber-300 mb-1">
                        Confidential Reviewer Notes (Strictly Restricted — Hidden from Staff & Exports)
                      </label>
                      <textarea
                        rows={2}
                        value={revConfidentialNotes}
                        onChange={(e) => setRevConfidentialNotes(e.target.value)}
                        className="w-full rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 px-3 py-2 text-sm"
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleSaveManagerReview}
                      className="px-4 py-2 text-xs font-medium rounded-lg bg-teal-600 text-white hover:bg-teal-700"
                    >
                      Save Reviewer Assessment
                    </button>
                    <div className="flex items-center gap-2 flex-1 min-w-56">
                      <input
                        type="text"
                        value={revisionReasonInput}
                        onChange={(e) => setRevisionReasonInput(e.target.value)}
                        placeholder="Mandatory reason to request revision..."
                        className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleRequestRevision}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-rose-300 text-rose-700 dark:text-rose-300 hover:bg-rose-50"
                      >
                        Request Revision
                      </button>
                    </div>
                  </div>
                </div>
              )}

            {/* Read-only Review Summary (for staff or finalized states) */}
            {(selectedAppraisal.status === 'Approved' ||
              selectedAppraisal.status === 'Closed' ||
              actorCtx.uid === selectedAppraisal.staffUid) &&
              selectedAppraisal.managerFeedback && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 text-sm">
                  <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <Lock className="w-4 h-4 text-emerald-600" />
                    Manager Feedback & Qualitative Summary
                  </h3>
                  <p className="text-slate-700 dark:text-slate-300">{selectedAppraisal.managerFeedback}</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="font-semibold text-slate-600 dark:text-slate-400">Strengths:</span>{' '}
                      {selectedAppraisal.strengths}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-600 dark:text-slate-400">Growth Focus:</span>{' '}
                      {selectedAppraisal.improvementAreas}
                    </div>
                  </div>
                </div>
              )}

            {/* Restricted Confidential Note Audit Toggle (Authorized Non-Subject Viewers Only) */}
            {canRevealConfidentialOnSelected && selectedAppraisal.confidentialReviewerNotes && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/20 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                    Confidential Reviewer Notes Present
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !showConfidentialPanel;
                      setShowConfidentialPanel(next);
                      if (next) {
                        void logConfidentialAppraisalAccess(selectedAppraisal.id, 'expanded_confidential_note');
                      }
                    }}
                    className="text-xs font-medium underline text-amber-800 dark:text-amber-300"
                  >
                    {showConfidentialPanel ? 'Hide Confidential Notes' : 'View Confidential Notes (Audited)'}
                  </button>
                </div>
                {showConfidentialPanel && (
                  <p className="text-xs text-slate-800 dark:text-slate-200">
                    {selectedAppraisal.confidentialReviewerNotes}
                  </p>
                )}
              </div>
            )}

            {/* Separation-of-Duties Final Approval */}
            {selectedAppraisal.status === 'Manager Review' &&
              canApproveAppraisals &&
              actorCtx.uid !== selectedAppraisal.staffUid &&
              actorCtx.uid !== selectedAppraisal.reviewerUid && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Separation-of-Duties Final Approval & Closure
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={approvalNoteInput}
                      onChange={(e) => setApprovalNoteInput(e.target.value)}
                      placeholder="Optional approval note..."
                      className="flex-1 min-w-56 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleApproveAndClose}
                      className="px-4 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                      Approve & Lock Immutable Snapshot
                    </button>
                  </div>
                </div>
              )}

            {/* Staff Acknowledgement & Fair Dispute Submission */}
            {(selectedAppraisal.status === 'Approved' || selectedAppraisal.status === 'Closed') &&
              actorCtx.uid === selectedAppraisal.staffUid && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-4">
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Staff Acknowledgement & Response
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={staffAckComment}
                        onChange={(e) => setStaffAckComment(e.target.value)}
                        placeholder="Optional response or context notes..."
                        className="flex-1 min-w-56 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleAcknowledgeAppraisal}
                        className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-teal-600 text-white hover:bg-teal-700"
                      >
                        {selectedAppraisal.acknowledgedByStaff ? 'Update Response' : 'Acknowledge Appraisal'}
                      </button>
                    </div>
                  </div>

                  {selectedAppraisal.disputeStatus === 'None' && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Request Correction or Fair-Review Appeal
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={disputeReasonInput}
                          onChange={(e) => setDisputeReasonInput(e.target.value)}
                          placeholder="Describe factual discrepancy or review appeal context..."
                          className="flex-1 min-w-56 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={handleSubmitDispute}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-amber-300 text-amber-800 dark:text-amber-300 hover:bg-amber-50"
                        >
                          Submit Correction / Dispute
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

            {/* Admin Post-Closure Correction & Dispute Adjudication */}
            {(selectedAppraisal.status === 'Approved' || selectedAppraisal.status === 'Closed') &&
              isAdmin &&
              actorCtx.uid !== selectedAppraisal.staffUid && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Administrator Revision & Dispute Controls
                  </h3>
                  {selectedAppraisal.disputeStatus === 'Submitted' && (
                    <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3 space-y-2">
                      <p className="text-xs text-amber-900 dark:text-amber-200">
                        <strong>Pending Staff Dispute:</strong> {selectedAppraisal.disputeReason}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <select
                          value={disputeOutcome}
                          onChange={(e) => setDisputeOutcome(e.target.value as any)}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                        >
                          <option value="Resolved - Upheld">Upheld (No Change)</option>
                          <option value="Resolved - Revision Issued">Issue Formal New Revision</option>
                        </select>
                        <input
                          type="text"
                          value={disputeResolutionInput}
                          onChange={(e) => setDisputeResolutionInput(e.target.value)}
                          placeholder="Formal adjudication rationale..."
                          className="flex-1 min-w-48 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={handleResolveDispute}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-teal-600"
                        >
                          Resolve Dispute
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={correctionReasonInput}
                      onChange={(e) => setCorrectionReasonInput(e.target.value)}
                      placeholder="Formal reason to open revision v{n+1} (prior snapshots stay locked)..."
                      className="flex-1 min-w-56 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleIssueCorrection}
                      className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Open Authorized Revision v{selectedAppraisal.revisionNumber + 1}
                    </button>
                  </div>
                </div>
              )}

            {/* Version History & Audit Trail */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
              <div>
                <h4 className="font-semibold text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  Immutable Version Snapshots ({selectedAppraisal.versionHistory.length})
                </h4>
                {selectedAppraisal.versionHistory.length === 0 ? (
                  <p className="text-slate-500">No finalized snapshot captured yet.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {selectedAppraisal.versionHistory.map((snap) => (
                      <li
                        key={snap.versionNumber}
                        className="rounded border border-slate-200 dark:border-slate-800 px-2.5 py-1.5"
                      >
                        <strong>v{snap.versionNumber}</strong> · {snap.statusAtCapture} · {snap.capturedByName} (
                        {snap.reason})
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h4 className="font-semibold text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  Workflow Trail ({selectedAppraisal.history.length})
                </h4>
                <ul className="space-y-1 max-h-36 overflow-y-auto">
                  {selectedAppraisal.history.map((h) => (
                    <li key={h.id} className="text-slate-600 dark:text-slate-400">
                      <span className="font-medium text-slate-800 dark:text-slate-200">{h.action}</span> ·{' '}
                      {h.actorName} — {h.details}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CREATE CYCLE MODAL */}
      {showCreateCycleModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateCycle}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Create Appraisal Cycle</h2>
              <button type="button" onClick={() => setShowCreateCycleModal(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Cycle Title *</label>
                <input
                  required
                  type="text"
                  value={cycleTitle}
                  onChange={(e) => setCycleTitle(e.target.value)}
                  placeholder="e.g. Q1 2027 Clinic Staff Appraisal"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Period Label *</label>
                  <input
                    required
                    type="text"
                    value={cyclePeriod}
                    onChange={(e) => setCyclePeriod(e.target.value)}
                    placeholder="e.g. Q1 2027"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Branch Scope</label>
                  <select
                    value={cycleBranchScope}
                    onChange={(e) => setCycleBranchScope(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="all">All Branches</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium mb-1">Start Date</label>
                  <input
                    required
                    type="date"
                    value={cycleStart}
                    onChange={(e) => setCycleStart(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Due Date</label>
                  <input
                    required
                    type="date"
                    value={cycleDue}
                    onChange={(e) => setCycleDue(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">End Date</label>
                  <input
                    required
                    type="date"
                    value={cycleEnd}
                    onChange={(e) => setCycleEnd(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Initial Status</label>
                <select
                  value={cycleInitialStatus}
                  onChange={(e) => setCycleInitialStatus(e.target.value as 'Draft' | 'Open')}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="Open">Open</option>
                  <option value="Draft">Draft</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateCycleModal(false)}
                className="px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-sm font-medium rounded-lg bg-teal-600 text-white">
                Create Cycle
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ASSIGN APPRAISAL MODAL */}
      {showAssignAppraisalModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleAssignAppraisal}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Assign Staff Appraisal</h2>
              <button type="button" onClick={() => setShowAssignAppraisalModal(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Appraisal Cycle *</label>
                <select
                  required
                  value={assignCycleId}
                  onChange={(e) => setAssignCycleId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="">Select Cycle</option>
                  {appraisalCycles
                    .filter((c) => c.status === 'Open' || c.status === 'Draft')
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.cycleCode} · {c.title}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Staff Member *</label>
                <select
                  required
                  value={assignStaffId}
                  onChange={(e) => setAssignStaffId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="">Select Staff Member</option>
                  {eligibleStaffList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.role} · {s.department})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Assigned Reviewer (Separate Person) *</label>
                <select
                  required
                  value={assignReviewerId}
                  onChange={(e) => setAssignReviewerId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="">Select Reviewer</option>
                  {staff
                    .filter((s) => s.role === 'Admin' || s.role === 'Doctor')
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.role})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Custom Due Date (Optional)</label>
                <input
                  type="date"
                  value={assignDueDate}
                  onChange={(e) => setAssignDueDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAssignAppraisalModal(false)}
                className="px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-sm font-medium rounded-lg bg-teal-600 text-white">
                Assign Appraisal
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE DEVELOPMENT GOAL MODAL */}
      {showCreateGoalModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateGoal}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Create Development Goal</h2>
              <button type="button" onClick={() => setShowCreateGoalModal(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3">
              {canCreateOrAssign && (
                <div>
                  <label className="block text-xs font-medium mb-1">Staff Member</label>
                  <select
                    value={goalStaffId}
                    onChange={(e) => setGoalStaffId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    {eligibleStaffList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.department})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium mb-1">Goal Title *</label>
                <input
                  required
                  type="text"
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Description *</label>
                <textarea
                  required
                  rows={2}
                  value={goalDesc}
                  onChange={(e) => setGoalDesc(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Target Date *</label>
                  <input
                    required
                    type="date"
                    value={goalTargetDate}
                    onChange={(e) => setGoalTargetDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Review Check-In Date</label>
                  <input
                    type="date"
                    value={goalReviewMeetingDate}
                    onChange={(e) => setGoalReviewMeetingDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Link Training Course (Optional)</label>
                  <select
                    value={goalLinkedTrainingId}
                    onChange={(e) => setGoalLinkedTrainingId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                  >
                    <option value="">None</option>
                    {staffTrainingRecords.map((tr) => (
                      <option key={tr.id} value={tr.id}>
                        {tr.trainingCode} · {tr.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Link Competency (Optional)</label>
                  <select
                    value={goalLinkedCompId}
                    onChange={(e) => setGoalLinkedCompId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                  >
                    <option value="">None</option>
                    {staffCompetencyRecords.map((cp) => (
                      <option key={cp.id} value={cp.id}>
                        {cp.competencyCode} · {cp.staffName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Milestones (One per line)</label>
                <textarea
                  rows={2}
                  value={goalMilestoneText}
                  onChange={(e) => setGoalMilestoneText(e.target.value)}
                  placeholder="Complete module check&#10;Review checklist with supervisor"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateGoalModal(false)}
                className="px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-sm font-medium rounded-lg bg-teal-600 text-white">
                Save Goal
              </button>
            </div>
          </form>
        </div>
      )}

      {/* UPDATE GOAL PROGRESS MODAL */}
      {selectedGoalForUpdate && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleUpdateGoal}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Update Goal ({selectedGoalForUpdate.goalCode})
              </h2>
              <button type="button" onClick={() => setSelectedGoalForUpdate(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Status</label>
                  <select
                    value={goalNextStatus}
                    onChange={(e) => setGoalNextStatus(e.target.value as DevelopmentGoalStatus)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="Not Started">Not Started</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                    <option value="Postponed">Postponed</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Progress %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={goalProgressPercent}
                    onChange={(e) => setGoalProgressPercent(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              {selectedGoalForUpdate.milestones.some((m) => !m.completed) && (
                <div>
                  <label className="block text-xs font-medium mb-1">Mark Milestone Completed</label>
                  <select
                    value={goalCompletedMilestoneId}
                    onChange={(e) => setGoalCompletedMilestoneId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="">None</option>
                    {selectedGoalForUpdate.milestones
                      .filter((m) => !m.completed)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.title}
                        </option>
                      ))}
                  </select>
                </div>
              )}
              {(goalNextStatus === 'Postponed' || goalNextStatus === 'Cancelled') && (
                <div>
                  <label className="block text-xs font-medium text-rose-700 dark:text-rose-300 mb-1">
                    Mandatory Reason ({goalNextStatus}) *
                  </label>
                  <input
                    required
                    type="text"
                    value={goalStatusReason}
                    onChange={(e) => setGoalStatusReason(e.target.value)}
                    className="w-full rounded-lg border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium mb-1">Progress Update Note *</label>
                <textarea
                  required
                  rows={2}
                  value={goalProgressNote}
                  onChange={(e) => setGoalProgressNote(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedGoalForUpdate(null)}
                className="px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-sm font-medium rounded-lg bg-teal-600 text-white">
                Save Update
              </button>
            </div>
          </form>
        </div>
      )}

      {/* LINK FOLLOW-UP TASK MODAL */}
      {selectedGoalForTask && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateGoalTask}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Create Follow-Up Task ({selectedGoalForTask.goalCode})
              </h2>
              <button type="button" onClick={() => setSelectedGoalForTask(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Task Title *</label>
                <input
                  required
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Description *</label>
                <textarea
                  required
                  rows={2}
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Priority</label>
                  <select
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(e.target.value as WorkflowTaskPriority)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Due Date *</label>
                  <input
                    required
                    type="date"
                    value={taskDueDate}
                    onChange={(e) => setTaskDueDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedGoalForTask(null)}
                className="px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-sm font-medium rounded-lg bg-teal-600 text-white">
                Create Workflow Task
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE RECOGNITION / COACHING MODAL */}
      {showCreateRecognitionModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateRecognition}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Issue Recognition or Supportive Coaching
              </h2>
              <button type="button" onClick={() => setShowCreateRecognitionModal(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Record Type</label>
                  <select
                    value={recType}
                    onChange={(e) => setRecType(e.target.value as StaffRecognitionSupportType)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="Recognition">Recognition (Non-Monetary)</option>
                    <option value="Coaching Plan">Coaching Plan</option>
                    <option value="Improvement Support Plan">Improvement Support Plan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Staff Member *</label>
                  <select
                    required
                    value={recStaffId}
                    onChange={(e) => setRecStaffId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="">Select Staff</option>
                    {eligibleStaffList
                      .filter((s) => (s.uid || s.id) !== actorCtx?.uid)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.department})
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Title *</label>
                <input
                  required
                  type="text"
                  value={recTitle}
                  onChange={(e) => setRecTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Summary *</label>
                <textarea
                  required
                  rows={2}
                  value={recSummary}
                  onChange={(e) => setRecSummary(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              {recType !== 'Recognition' && (
                <>
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Support Objectives (One per line) *
                    </label>
                    <textarea
                      required
                      rows={2}
                      value={recObjectivesText}
                      onChange={(e) => setRecObjectivesText(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Review Date *</label>
                    <input
                      required
                      type="date"
                      value={recReviewDate}
                      onChange={(e) => setRecReviewDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                    />
                  </div>
                </>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateRecognitionModal(false)}
                className="px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-sm font-medium rounded-lg bg-teal-600 text-white">
                Save Record
              </button>
            </div>
          </form>
        </div>
      )}

      {/* RESPOND TO RECOGNITION / COACHING MODAL */}
      {selectedRecognitionForRespond && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleRespondRecognition}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Acknowledge {selectedRecognitionForRespond.recordCode}
              </h2>
              <button type="button" onClick={() => setSelectedRecognitionForRespond(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Staff Response / Notes</label>
              <textarea
                rows={3}
                value={recResponseInput}
                onChange={(e) => setRecResponseInput(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedRecognitionForRespond(null)}
                className="px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-sm font-medium rounded-lg bg-teal-600 text-white">
                Acknowledge & Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
