/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  ComplaintCategoryConfig,
  ComplaintEscalationPolicy,
  ComplaintPriority,
  ComplaintStatus,
  FeedbackExperienceAspect,
  PatientComplaintRecord,
  PatientFeedbackRecord,
  StaffRole,
} from '../types/clinic';
import {
  FEEDBACK_ASPECT_LABELS,
  ServiceQualityActor,
  VALID_COMPLAINT_TRANSITIONS,
  canAssignComplaint,
  canConfigureQualityGovernance,
  canManageComplaints,
  computeServiceQualityMetrics,
  filterComplaintsForStaff,
} from '../lib/serviceQuality';
import { canStaffAccessBranch, resolveRecordBranchId } from '../lib/branchIsolation';
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Clock,
  HeartHandshake,
  Lock,
  MessageSquare,
  Plus,
  RotateCcw,
  Settings,
  ShieldAlert,
  Star,
  UserCheck,
  X,
} from 'lucide-react';
import {
  SatisfactionSurveysPanel,
  ExperienceFollowUpPanel,
} from '../components/engagement/SatisfactionOutreachPanels';

type QualitySubTab =
  | 'dashboard'
  | 'complaints'
  | 'feedback'
  | 'surveys'
  | 'followups'
  | 'governance';

const PRIORITY_COLORS: Record<ComplaintPriority, string> = {
  Low: 'text-slate-600 dark:text-slate-400',
  Medium: 'text-sky-700 dark:text-sky-400',
  High: 'text-amber-700 dark:text-amber-400',
  Urgent: 'text-rose-700 dark:text-rose-400 font-semibold',
};

const STATUS_DOT_COLORS: Record<ComplaintStatus, string> = {
  Submitted: 'bg-sky-500',
  Acknowledged: 'bg-blue-500',
  'Under Review': 'bg-indigo-500',
  'Additional Information Required': 'bg-purple-500',
  Assigned: 'bg-teal-500',
  'In Progress': 'bg-amber-500',
  'Waiting for Patient': 'bg-orange-500',
  'Resolution Proposed': 'bg-cyan-600',
  Resolved: 'bg-emerald-500',
  Closed: 'bg-slate-400',
  Reopened: 'bg-rose-500',
};

export const ServiceQualityPage: React.FC = () => {
  const { currentUser, firebaseUser } = useAuth();
  const {
    branches,
    staff,
    feedbackConfig,
    complaintCategories,
    complaintEscalationPolicies,
    patientFeedback,
    patientComplaints,
    saveFeedbackConfig,
    saveComplaintCategory,
    saveComplaintEscalationPolicy,
    enableFeedbackCorrection,
    markFeedbackReviewed,
    assignPatientComplaint,
    addComplaintInternalNote,
    transitionComplaintStatus,
    escalatePatientComplaint,
    reopenPatientComplaint,
    formatDate,
    formatDateTime,
    isOffline,
    isDemoMode,
  } = useData();

  const isLiveOffline = !isDemoMode && isOffline;

  const qualityActor: ServiceQualityActor | null = useMemo(() => {
    if (!currentUser) return null;
    return {
      uid: firebaseUser?.uid || currentUser.uid || currentUser.id,
      name: currentUser.name,
      role: currentUser.role,
      status: currentUser.status || 'active',
      branchId: currentUser.branchId,
      branchIds: currentUser.branchIds,
    };
  }, [currentUser, firebaseUser?.uid]);

  const isGovernanceAdmin = canConfigureQualityGovernance(qualityActor);
  const canOperateComplaints = canManageComplaints(qualityActor);
  const canAssign = canAssignComplaint(qualityActor);

  const accessibleBranches = useMemo(
    () =>
      branches.filter((b) =>
        canStaffAccessBranch(qualityActor, resolveRecordBranchId(b.id))
      ),
    [branches, qualityActor]
  );

  const [subTab, setSubTab] = useState<QualitySubTab>('dashboard');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [complaintStatusFilter, setComplaintStatusFilter] = useState<string>('open');
  const [complaintPriorityFilter, setComplaintPriorityFilter] = useState<string>('all');
  const [complaintSearch, setComplaintSearch] = useState<string>('');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Complaint detail drawer/modal state
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(null);
  const [assignStaffId, setAssignStaffId] = useState<string>('');
  const [assignNote, setAssignNote] = useState<string>('');
  const [internalNoteText, setInternalNoteText] = useState<string>('');
  const [nextStatusChoice, setNextStatusChoice] = useState<
    Exclude<ComplaintStatus, 'Submitted' | 'Reopened'>
  >('Under Review');
  const [visibleReplyText, setVisibleReplyText] = useState<string>('');
  const [resolutionText, setResolutionText] = useState<string>('');
  const [escalateReason, setEscalateReason] = useState<string>('');
  const [escalatePriority, setEscalatePriority] = useState<ComplaintPriority>('High');
  const [reopenReason, setReopenReason] = useState<string>('');
  const [drawerBusy, setDrawerBusy] = useState<boolean>(false);

  // Feedback correction modal state
  const [correctionTarget, setCorrectionTarget] = useState<PatientFeedbackRecord | null>(null);
  const [correctionReason, setCorrectionReason] = useState<string>('');
  const [feedbackBusyId, setFeedbackBusyId] = useState<string | null>(null);

  // Governance config draft state
  const [cfgScaleMin, setCfgScaleMin] = useState<number>(feedbackConfig.ratingScaleMin);
  const [cfgScaleMax, setCfgScaleMax] = useState<number>(feedbackConfig.ratingScaleMax);
  const [cfgAllowComments, setCfgAllowComments] = useState<boolean>(
    feedbackConfig.allowOptionalComments
  );
  const [cfgMaxLen, setCfgMaxLen] = useState<number>(feedbackConfig.maxCommentLength);
  const [cfgThrottleWin, setCfgThrottleWin] = useState<number>(
    feedbackConfig.throttleWindowMinutes
  );
  const [cfgThrottleMax, setCfgThrottleMax] = useState<number>(
    feedbackConfig.maxSubmissionsPerWindow
  );
  const [cfgRetentionDays, setCfgRetentionDays] = useState<number>(
    feedbackConfig.retentionPolicyDays
  );
  const [cfgSaving, setCfgSaving] = useState<boolean>(false);

  // Category form state
  const [catName, setCatName] = useState<string>('');
  const [catDesc, setCatDesc] = useState<string>('');
  const [catPriority, setCatPriority] = useState<ComplaintPriority>('Medium');
  const [catSaving, setCatSaving] = useState<boolean>(false);

  // Escalation policy edit state
  const [policySavingId, setPolicySavingId] = useState<string | null>(null);
  const [policyEdits, setPolicyEdits] = useState<
    Record<
      string,
      { slaResponseHours: number; slaResolutionHours: number; autoEscalateToRole: StaffRole }
    >
  >({});

  const metrics = useMemo(
    () =>
      computeServiceQualityMetrics({
        feedbackList: patientFeedback,
        complaints: patientComplaints,
        branches,
        actor: qualityActor,
        branchFilterId: branchFilter,
        ratingScaleMax: feedbackConfig.ratingScaleMax,
      }),
    [patientFeedback, patientComplaints, branches, qualityActor, branchFilter, feedbackConfig.ratingScaleMax]
  );

  const scopedStaffComplaints = useMemo(() => {
    const base = filterComplaintsForStaff(patientComplaints, qualityActor, branchFilter);
    return base.filter((c) => {
      if (complaintStatusFilter === 'open') {
        if (c.status === 'Resolved' || c.status === 'Closed') return false;
      } else if (complaintStatusFilter !== 'all' && c.status !== complaintStatusFilter) {
        return false;
      }
      if (complaintPriorityFilter !== 'all' && c.priority !== complaintPriorityFilter) {
        return false;
      }
      if (complaintSearch.trim()) {
        const q = complaintSearch.trim().toLowerCase();
        return (
          c.complaintNumber.toLowerCase().includes(q) ||
          c.categoryName.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    patientComplaints,
    qualityActor,
    branchFilter,
    complaintStatusFilter,
    complaintPriorityFilter,
    complaintSearch,
  ]);

  const scopedFeedback = useMemo(
    () =>
      patientFeedback.filter((f) => {
        const resolved = resolveRecordBranchId(f.branchId);
        if (!canStaffAccessBranch(qualityActor, resolved)) return false;
        if (branchFilter !== 'all' && resolveRecordBranchId(branchFilter) !== resolved) {
          return false;
        }
        return true;
      }),
    [patientFeedback, qualityActor, branchFilter]
  );

  const selectedComplaint: PatientComplaintRecord | null = useMemo(
    () =>
      selectedComplaintId
        ? patientComplaints.find((c) => c.id === selectedComplaintId) || null
        : null,
    [selectedComplaintId, patientComplaints]
  );

  const assignableBranchStaff = useMemo(() => {
    if (!selectedComplaint) return [];
    const targetBranch = resolveRecordBranchId(selectedComplaint.branchId);
    return staff.filter(
      (s) =>
        s.employmentStatus === 'Active' &&
        (s.role === 'Admin' ||
          canStaffAccessBranch(
            {
              role: s.role,
              branchId: s.branchId,
              branchIds: s.branchIds,
            },
            targetBranch
          ))
    );
  }, [selectedComplaint, staff]);

  const getBranchName = (bId: string) =>
    branches.find((b) => resolveRecordBranchId(b.id) === resolveRecordBranchId(bId))?.name ||
    bId;

  const isOverdue = (c: PatientComplaintRecord) => {
    if (c.status === 'Resolved' || c.status === 'Closed' || !c.slaDueAt) return false;
    const ms = Date.parse(c.slaDueAt);
    return !isNaN(ms) && Date.now() > ms;
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Award className="w-5 h-5 text-teal-600 shrink-0" />
            <span>Patient Feedback & Service Quality</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Branch-scoped service feedback analytics, complaint resolution tracking, and SLA governance.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Filter by clinic branch"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            {accessibleBranches.length > 1 && <option value="all">All Accessible Branches</option>}
            {accessibleBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Global Notice */}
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
            className="p-0.5 hover:opacity-75 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
        {(
          [
            { id: 'dashboard', label: 'Quality Dashboard', icon: BarChart3 },
            {
              id: 'complaints',
              label: `Complaints (${scopedStaffComplaints.length})`,
              icon: MessageSquare,
            },
            {
              id: 'feedback',
              label: `Feedback (${scopedFeedback.length})`,
              icon: Star,
            },
            ...(currentUser?.role !== 'Accountant'
              ? [
                  {
                    id: 'surveys' as const,
                    label: 'Satisfaction Surveys',
                    icon: ClipboardList,
                  },
                  {
                    id: 'followups' as const,
                    label: 'Experience Follow-Up',
                    icon: HeartHandshake,
                  },
                ]
              : []),
            ...(isGovernanceAdmin
              ? [{ id: 'governance' as const, label: 'Categories & SLA Policy', icon: Settings }]
              : []),
          ] as Array<{ id: QualitySubTab; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'border-teal-600 text-teal-700 dark:text-teal-400 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* SUB-TAB 1: QUALITY DASHBOARD (ZERO PII, NO STAFF RANKING, EXPLICIT N/A) */}
      {subTab === 'dashboard' && (
        <div className="space-y-5">
          {/* 5 KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                Feedback Volume
              </div>
              <div className="mt-1.5 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {metrics.feedbackVolume}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                {metrics.ratedCount} rated submissions
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                Average Experience
              </div>
              <div className="mt-1.5 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {metrics.averageRating !== null
                  ? `${metrics.averageRating} / ${metrics.ratingScaleMax}`
                  : 'N/A'}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {metrics.averageRating !== null ? 'Aggregate patient score' : 'No ratings available'}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                Open Complaints
              </div>
              <div className="mt-1.5 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {metrics.openComplaints}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                {metrics.complaintVolume} total · {metrics.resolvedOrClosedCount} closed/resolved
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                Overdue SLA
              </div>
              <div
                className={`mt-1.5 text-2xl font-semibold tabular-nums ${
                  metrics.overdueComplaints > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {metrics.overdueComplaints}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                {metrics.escalatedComplaints} escalated cases
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                Mean Resolution Time
              </div>
              <div className="mt-1.5 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {metrics.averageResolutionHours !== null
                  ? `${metrics.averageResolutionHours}h`
                  : 'N/A'}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {metrics.averageResolutionHours !== null
                  ? 'Across resolved complaints'
                  : 'No resolved timestamps yet'}
              </div>
            </div>
          </div>

          {/* Aspect Breakdown & Category Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Aspect Ratings */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Experience Ratings by Service Area
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Aggregate clinic service metrics only; no patient PII or individual staff ranking.
                </p>
              </div>
              <div className="space-y-3">
                {(Object.keys(FEEDBACK_ASPECT_LABELS) as FeedbackExperienceAspect[]).map(
                  (aspect) => {
                    const avg = metrics.aspectAverages[aspect];
                    const pct =
                      avg !== null ? Math.min(100, (avg / metrics.ratingScaleMax) * 100) : 0;
                    return (
                      <div key={aspect} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-700 dark:text-slate-200 font-medium">
                            {FEEDBACK_ASPECT_LABELS[aspect]}
                          </span>
                          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {avg !== null ? `${avg} / ${metrics.ratingScaleMax}` : 'N/A'}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-teal-600 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  }
                )}
              </div>
            </div>

            {/* Complaint Category Distribution */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Complaints by Category
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Volume breakdown across active clinic complaint categories.
                </p>
              </div>

              {metrics.categoryDistribution.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  No complaints recorded in this branch scope.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {metrics.categoryDistribution.map((item) => {
                    const pct =
                      metrics.complaintVolume > 0
                        ? Math.round((item.count / metrics.complaintVolume) * 100)
                        : 0;
                    return (
                      <div
                        key={item.categoryId}
                        className="py-2.5 flex items-center justify-between text-xs"
                      >
                        <span className="text-slate-700 dark:text-slate-200 font-medium">
                          {item.categoryName}
                        </span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {item.count} ({pct}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Branch Breakdown Table (Zero PII) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Branch-Wise Service Quality Summary
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 bg-slate-50 dark:bg-slate-950/50">
                    <th className="py-2.5 px-4 font-semibold">Branch</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Feedback</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Avg Rating</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Complaints</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Open</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Overdue SLA</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Avg Resolution</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {metrics.branchBreakdown.map((b) => (
                    <tr key={b.branchId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                        {b.branchName}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {b.feedbackCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {b.averageRating !== null
                          ? `${b.averageRating} / ${metrics.ratingScaleMax}`
                          : 'N/A'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {b.complaintCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {b.openComplaints}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums ${
                          b.overdueComplaints > 0 ? 'text-rose-600 font-semibold' : ''
                        }`}
                      >
                        {b.overdueComplaints}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {b.averageResolutionHours !== null
                          ? `${b.averageResolutionHours}h`
                          : 'N/A'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: COMPLAINTS WORKFLOW */}
      {subTab === 'complaints' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={complaintSearch}
              onChange={(e) => setComplaintSearch(e.target.value)}
              placeholder="Search complaint #, category, description..."
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs w-64"
            />
            <select
              value={complaintStatusFilter}
              onChange={(e) => setComplaintStatusFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
            >
              <option value="open">Open & Active Cases</option>
              <option value="all">All Statuses</option>
              <option value="Submitted">Submitted</option>
              <option value="Under Review">Under Review</option>
              <option value="Assigned">Assigned</option>
              <option value="In Progress">In Progress</option>
              <option value="Waiting for Patient">Waiting for Patient</option>
              <option value="Resolved">Resolved</option>
              <option value="Closed">Closed</option>
              <option value="Reopened">Reopened</option>
            </select>
            <select
              value={complaintPriorityFilter}
              onChange={(e) => setComplaintPriorityFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
            >
              <option value="all">All Priorities</option>
              <option value="Urgent">Urgent</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>

          {currentUser?.role === 'Accountant' && (
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
              <Lock className="w-4 h-4 text-slate-500 shrink-0" />
              <span>
                Accountant view is scoped strictly to Billing &amp; Receipt complaints in read-only mode. Internal notes and non-billing clinical issues are hidden.
              </span>
            </div>
          )}

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {scopedStaffComplaints.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                No complaints match the current filter criteria.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {scopedStaffComplaints.map((c) => {
                  const overdue = isOverdue(c);
                  return (
                    <div
                      key={c.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              STATUS_DOT_COLORS[c.status] || 'bg-slate-400'
                            }`}
                          />
                          <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                            {c.complaintNumber}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {c.categoryName}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className={PRIORITY_COLORS[c.priority]}>{c.priority}</span>
                          {c.escalated && (
                            <span className="text-rose-600 dark:text-rose-400 font-semibold">
                              · Escalated
                            </span>
                          )}
                          {overdue && (
                            <span className="text-rose-600 dark:text-rose-400 font-semibold">
                              · SLA Overdue
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                          {c.description}
                        </p>
                        <div className="text-[11px] text-slate-500 font-mono flex flex-wrap items-center gap-3 tabular-nums">
                          <span>Status: {c.status}</span>
                          <span>Branch: {getBranchName(c.branchId)}</span>
                          <span>Submitted: {formatDate(c.submissionDate)}</span>
                          {c.assignedToName && <span>Assigned: {c.assignedToName}</span>}
                          {c.slaDueAt && <span>SLA Due: {formatDateTime(c.slaDueAt)}</span>}
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedComplaintId(c.id);
                            setAssignStaffId(c.assignedToUid || assignableBranchStaff[0]?.id || '');
                            setNextStatusChoice(
                              c.status === 'Submitted' || c.status === 'Reopened'
                                ? 'Under Review'
                                : (c.status as Exclude<ComplaintStatus, 'Submitted' | 'Reopened'>)
                            );
                          }}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-teal-600 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          Manage Case
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: PATIENT FEEDBACK */}
      {subTab === 'feedback' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {scopedFeedback.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              No patient feedback records in the selected branch scope.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {scopedFeedback.map((fb) => (
                <div
                  key={fb.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                >
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                        {fb.feedbackNumber}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                        {fb.overallRating} / {fb.ratingScaleMax} overall
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-600 dark:text-slate-300">
                        {getBranchName(fb.branchId)}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 font-mono tabular-nums">
                        Status: {fb.status}
                      </span>
                      {fb.correctionEnabled && (
                        <span className="text-amber-700 dark:text-amber-300 font-semibold">
                          · Correction Enabled by Admin
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 tabular-nums">
                      {(Object.keys(FEEDBACK_ASPECT_LABELS) as FeedbackExperienceAspect[]).map(
                        (asp) => {
                          const val = fb.aspectRatings[asp];
                          if (val === undefined) return null;
                          return (
                            <span key={asp}>
                              {FEEDBACK_ASPECT_LABELS[asp]}:{' '}
                              <strong className="text-slate-700 dark:text-slate-300">
                                {val}/{fb.ratingScaleMax}
                              </strong>
                            </span>
                          );
                        }
                      )}
                    </div>

                    {fb.comments && (
                      <p className="text-xs text-slate-700 dark:text-slate-300">
                        &ldquo;{fb.comments}&rdquo;
                      </p>
                    )}

                    <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                      Date: {formatDate(fb.submissionDate)}
                      {fb.patientCode ? ` · Patient Ref: ${fb.patientCode}` : ''}
                      {fb.appointmentId ? ` · Appt Ref: ${fb.appointmentId}` : ''}
                      {fb.invoiceId ? ` · Invoice Ref: ${fb.invoiceId}` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {canOperateComplaints && fb.status === 'Submitted' && (
                      <button
                        type="button"
                        disabled={isLiveOffline || feedbackBusyId === fb.id}
                        onClick={async () => {
                          setFeedbackBusyId(fb.id);
                          try {
                            await markFeedbackReviewed(fb.id);
                            setNotice({
                              type: 'ok',
                              text: `Feedback ${fb.feedbackNumber} marked as Reviewed.`,
                            });
                          } catch (err: any) {
                            setNotice({ type: 'err', text: err?.message || 'Action failed.' });
                          } finally {
                            setFeedbackBusyId(null);
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-teal-600 text-xs font-medium cursor-pointer disabled:opacity-50"
                      >
                        Mark Reviewed
                      </button>
                    )}
                    {isGovernanceAdmin && !fb.correctionEnabled && (
                      <button
                        type="button"
                        disabled={isLiveOffline}
                        onClick={() => {
                          setCorrectionTarget(fb);
                          setCorrectionReason('');
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-xs font-medium cursor-pointer"
                      >
                        Enable Correction
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 4: ADMIN GOVERNANCE & SLA POLICIES */}
      {subTab === 'governance' && isGovernanceAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Feedback Scale & Throttling Configuration */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setCfgSaving(true);
              setNotice(null);
              try {
                await saveFeedbackConfig({
                  ratingScaleMin: cfgScaleMin,
                  ratingScaleMax: cfgScaleMax,
                  allowOptionalComments: cfgAllowComments,
                  maxCommentLength: cfgMaxLen,
                  throttleWindowMinutes: cfgThrottleWin,
                  maxSubmissionsPerWindow: cfgThrottleMax,
                  retentionPolicyDays: cfgRetentionDays,
                });
                setNotice({ type: 'ok', text: 'Feedback & retention configuration saved.' });
              } catch (err: any) {
                setNotice({ type: 'err', text: err?.message || 'Unable to save configuration.' });
              } finally {
                setCfgSaving(false);
              }
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs"
          >
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Feedback Scale, Throttling &amp; Retention Policy
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Controls rating scale boundaries, comment limits, spam throttling, and data retention window.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Rating Min</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={cfgScaleMin}
                  onChange={(e) => setCfgScaleMin(Number(e.target.value))}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Rating Max (2–10)</label>
                <input
                  type="number"
                  min={2}
                  max={10}
                  value={cfgScaleMax}
                  onChange={(e) => setCfgScaleMax(Number(e.target.value))}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Max Comment Length</label>
                <input
                  type="number"
                  min={50}
                  max={2000}
                  value={cfgMaxLen}
                  onChange={(e) => setCfgMaxLen(Number(e.target.value))}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Retention Window (Days)</label>
                <input
                  type="number"
                  min={30}
                  max={3650}
                  value={cfgRetentionDays}
                  onChange={(e) => setCfgRetentionDays(Number(e.target.value))}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Throttle Window (Min)</label>
                <input
                  type="number"
                  min={1}
                  max={1440}
                  value={cfgThrottleWin}
                  onChange={(e) => setCfgThrottleWin(Number(e.target.value))}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Max Submissions / Window</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={cfgThrottleMax}
                  onChange={(e) => setCfgThrottleMax(Number(e.target.value))}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono tabular-nums"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={cfgAllowComments}
                onChange={(e) => setCfgAllowComments(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Allow optional written feedback comments from patients</span>
            </label>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={isLiveOffline || cfgSaving}
                className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {cfgSaving ? 'Saving...' : 'Save Configuration'}
              </button>
            </div>
          </form>

          {/* Complaint Categories Management */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Complaint Categories ({complaintCategories.length})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure categories available to patients in the Patient Portal.
              </p>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
              {complaintCategories.map((cat) => (
                <div
                  key={cat.id}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 dark:text-white flex items-center gap-2">
                      <span>{cat.name}</span>
                      <span className="text-[11px] font-mono text-slate-500">
                        · {cat.defaultPriority}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">{cat.description}</div>
                  </div>
                  <button
                    type="button"
                    disabled={isLiveOffline}
                    onClick={async () => {
                      try {
                        await saveComplaintCategory({ ...cat, active: !cat.active });
                        setNotice({
                          type: 'ok',
                          text: `Category "${cat.name}" ${!cat.active ? 'activated' : 'deactivated'}.`,
                        });
                      } catch (err: any) {
                        setNotice({ type: 'err', text: err?.message || 'Action failed.' });
                      }
                    }}
                    className={`px-2.5 py-1 rounded border text-[11px] font-medium cursor-pointer shrink-0 ${
                      cat.active
                        ? 'border-emerald-300 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-300 text-slate-500'
                    }`}
                  >
                    {cat.active ? 'Active' : 'Inactive'}
                  </button>
                </div>
              ))}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setCatSaving(true);
                setNotice(null);
                try {
                  await saveComplaintCategory({
                    name: catName,
                    description: catDesc,
                    defaultPriority: catPriority,
                    active: true,
                  });
                  setCatName('');
                  setCatDesc('');
                  setNotice({ type: 'ok', text: 'New complaint category added.' });
                } catch (err: any) {
                  setNotice({ type: 'err', text: err?.message || 'Unable to add category.' });
                } finally {
                  setCatSaving(false);
                }
              }}
              className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
            >
              <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-teal-600" />
                <span>Add Complaint Category</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Category Name"
                  required
                  className="sm:col-span-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <select
                  value={catPriority}
                  onChange={(e) => setCatPriority(e.target.value as ComplaintPriority)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Urgent">Urgent</option>
                </select>
              </div>
              <input
                type="text"
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                placeholder="Category guidance description"
                required
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isLiveOffline || catSaving}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {catSaving ? 'Adding...' : 'Add Category'}
                </button>
              </div>
            </form>
          </div>

          {/* SLA Escalation Policies */}
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Complaint SLA &amp; Escalation Policies
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Defines response and resolution targets per priority tier without automated staff penalties.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {complaintEscalationPolicies.map((pol) => {
                const draft = policyEdits[pol.id] || {
                  slaResponseHours: pol.slaResponseHours,
                  slaResolutionHours: pol.slaResolutionHours,
                  autoEscalateToRole: pol.autoEscalateToRole,
                };
                return (
                  <div
                    key={pol.id}
                    className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2.5"
                  >
                    <div className={`font-semibold ${PRIORITY_COLORS[pol.priority]}`}>
                      {pol.priority} Priority
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        Response Target (hrs)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={draft.slaResponseHours}
                        onChange={(e) =>
                          setPolicyEdits((prev) => ({
                            ...prev,
                            [pol.id]: { ...draft, slaResponseHours: Number(e.target.value) },
                          }))
                        }
                        className="w-full px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        Resolution Target (hrs)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={draft.slaResolutionHours}
                        onChange={(e) =>
                          setPolicyEdits((prev) => ({
                            ...prev,
                            [pol.id]: { ...draft, slaResolutionHours: Number(e.target.value) },
                          }))
                        }
                        className="w-full px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        Escalate Target Role
                      </label>
                      <select
                        value={draft.autoEscalateToRole}
                        onChange={(e) =>
                          setPolicyEdits((prev) => ({
                            ...prev,
                            [pol.id]: {
                              ...draft,
                              autoEscalateToRole: e.target.value as StaffRole,
                            },
                          }))
                        }
                        className="w-full px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      >
                        <option value="Admin">Admin</option>
                        <option value="Doctor">Doctor</option>
                        <option value="Receptionist">Receptionist</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      disabled={isLiveOffline || policySavingId === pol.id}
                      onClick={async () => {
                        setPolicySavingId(pol.id);
                        try {
                          await saveComplaintEscalationPolicy({
                            ...pol,
                            ...draft,
                          });
                          setNotice({
                            type: 'ok',
                            text: `Saved escalation SLA for ${pol.priority} priority.`,
                          });
                        } catch (err: any) {
                          setNotice({
                            type: 'err',
                            text: err?.message || 'Unable to update SLA policy.',
                          });
                        } finally {
                          setPolicySavingId(null);
                        }
                      }}
                      className="w-full py-1.5 rounded bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {policySavingId === pol.id ? 'Saving...' : 'Update SLA'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 5: PHASE 93 SATISFACTION SURVEYS */}
      {subTab === 'surveys' && (
        <SatisfactionSurveysPanel selectedBranch={branchFilter} />
      )}

      {/* SUB-TAB 6: PHASE 93 PATIENT EXPERIENCE FOLLOW-UP */}
      {subTab === 'followups' && (
        <ExperienceFollowUpPanel selectedBranch={branchFilter} />
      )}

      {/* COMPLAINT CASE MANAGEMENT MODAL */}
      {selectedComplaint && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden text-xs shadow-2xl">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="font-mono tabular-nums">
                    {selectedComplaint.complaintNumber}
                  </span>
                  <span>· {selectedComplaint.categoryName}</span>
                </h3>
                <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap gap-3 font-mono tabular-nums">
                  <span>Status: {selectedComplaint.status}</span>
                  <span>Priority: {selectedComplaint.priority}</span>
                  <span>Branch: {getBranchName(selectedComplaint.branchId)}</span>
                  {selectedComplaint.slaDueAt && (
                    <span>SLA Due: {formatDateTime(selectedComplaint.slaDueAt)}</span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedComplaintId(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Patient Complaint Description */}
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 space-y-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Complaint Details ({selectedComplaint.relatedServiceType || 'General'})
                </div>
                <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                  {selectedComplaint.description}
                </p>
              </div>

              {/* Staff-Only Internal Notes */}
              {currentUser?.role !== 'Accountant' && (
                <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Internal Staff Notes ({selectedComplaint.internalNotes.length})</span>
                    </div>
                    <span className="text-[11px] text-amber-800 dark:text-amber-300">
                      Private to clinic staff — never visible in Patient Portal
                    </span>
                  </div>

                  {selectedComplaint.internalNotes.length > 0 && (
                    <div className="space-y-2">
                      {selectedComplaint.internalNotes.map((n) => (
                        <div
                          key={n.id}
                          className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-200/70 dark:border-amber-900/40"
                        >
                          <div className="flex justify-between text-[11px] text-slate-500 mb-0.5">
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {n.authorName} ({n.authorRole})
                            </span>
                            <span className="font-mono tabular-nums">
                              {formatDateTime(n.createdAt)}
                            </span>
                          </div>
                          <p className="text-slate-700 dark:text-slate-300">{n.note}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {canOperateComplaints && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={internalNoteText}
                        onChange={(e) => setInternalNoteText(e.target.value)}
                        placeholder="Add staff-only internal investigation note..."
                        className="flex-1 px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900"
                      />
                      <button
                        type="button"
                        disabled={isLiveOffline || drawerBusy || internalNoteText.trim().length < 3}
                        onClick={async () => {
                          setDrawerBusy(true);
                          try {
                            await addComplaintInternalNote({
                              complaintId: selectedComplaint.id,
                              note: internalNoteText,
                            });
                            setInternalNoteText('');
                            setNotice({ type: 'ok', text: 'Internal staff note recorded.' });
                          } catch (err: any) {
                            setNotice({ type: 'err', text: err?.message || 'Unable to add note.' });
                          } finally {
                            setDrawerBusy(false);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Add Note
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Patient-Visible Communication Timeline */}
              <div className="space-y-2">
                <div className="font-semibold text-slate-900 dark:text-white">
                  Patient-Visible Responses &amp; Clarification Thread (
                  {selectedComplaint.patientResponses.length})
                </div>
                {selectedComplaint.patientResponses.length === 0 ? (
                  <div className="text-slate-500 italic">No patient-visible messages yet.</div>
                ) : (
                  <div className="space-y-2">
                    {selectedComplaint.patientResponses.map((r) => (
                      <div
                        key={r.id}
                        className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
                      >
                        <div className="flex justify-between text-[11px] text-slate-500 mb-0.5">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {r.authorDisplayName} ({r.kind.replace(/_/g, ' ')})
                          </span>
                          <span className="font-mono tabular-nums">
                            {formatDateTime(r.createdAt)}
                          </span>
                        </div>
                        <p className="text-slate-700 dark:text-slate-300">{r.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Staff Action Controls */}
              {canOperateComplaints && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                  {/* Assignment */}
                  {canAssign &&
                    selectedComplaint.status !== 'Resolved' &&
                    selectedComplaint.status !== 'Closed' && (
                      <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                        <div className="font-semibold flex items-center gap-1.5">
                          <UserCheck className="w-3.5 h-3.5 text-teal-600" />
                          <span>Assign Complaint Owner</span>
                        </div>
                        <select
                          value={assignStaffId}
                          onChange={(e) => setAssignStaffId(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        >
                          <option value="">Select active branch staff...</option>
                          {assignableBranchStaff.map((s) => (
                            <option key={s.id} value={s.uid || s.id}>
                              {s.name} ({s.role})
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={assignNote}
                          onChange={(e) => setAssignNote(e.target.value)}
                          placeholder="Assignment handoff note (optional)"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        />
                        <button
                          type="button"
                          disabled={isLiveOffline || drawerBusy || !assignStaffId}
                          onClick={async () => {
                            setDrawerBusy(true);
                            try {
                              await assignPatientComplaint({
                                complaintId: selectedComplaint.id,
                                assigneeStaffId: assignStaffId,
                                note: assignNote,
                              });
                              setAssignNote('');
                              setNotice({ type: 'ok', text: 'Complaint assigned successfully.' });
                            } catch (err: any) {
                              setNotice({ type: 'err', text: err?.message || 'Assignment failed.' });
                            } finally {
                              setDrawerBusy(false);
                            }
                          }}
                          className="w-full py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Assign Staff Member
                        </button>
                      </div>
                    )}

                  {/* Workflow Transition / Resolution */}
                  {selectedComplaint.status !== 'Closed' && (
                    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="font-semibold flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" />
                        <span>Update Status &amp; Response</span>
                      </div>
                      <select
                        value={nextStatusChoice}
                        onChange={(e) =>
                          setNextStatusChoice(
                            e.target.value as Exclude<ComplaintStatus, 'Submitted' | 'Reopened'>
                          )
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      >
                        {(VALID_COMPLAINT_TRANSITIONS[selectedComplaint.status] || [])
                          .filter((st): st is Exclude<ComplaintStatus, 'Submitted' | 'Reopened'> =>
                            st !== 'Reopened' && st !== 'Submitted'
                          )
                          .map((st) => (
                            <option key={st} value={st}>
                              Move to: {st}
                            </option>
                          ))}
                      </select>

                      {nextStatusChoice === 'Resolved' ? (
                        <input
                          type="text"
                          value={resolutionText}
                          onChange={(e) => setResolutionText(e.target.value)}
                          placeholder="Documented resolution summary (visible to patient)..."
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        />
                      ) : (
                        <input
                          type="text"
                          value={visibleReplyText}
                          onChange={(e) => setVisibleReplyText(e.target.value)}
                          placeholder={
                            nextStatusChoice === 'Waiting for Patient'
                              ? 'Clarification question for patient (required)...'
                              : 'Optional patient-visible status update...'
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        />
                      )}

                      <button
                        type="button"
                        disabled={isLiveOffline || drawerBusy}
                        onClick={async () => {
                          setDrawerBusy(true);
                          try {
                            await transitionComplaintStatus({
                              complaintId: selectedComplaint.id,
                              nextStatus: nextStatusChoice,
                              patientVisibleMessage: visibleReplyText,
                              resolutionSummary: resolutionText,
                            });
                            setVisibleReplyText('');
                            setResolutionText('');
                            setNotice({
                              type: 'ok',
                              text: `Complaint moved to ${nextStatusChoice}.`,
                            });
                          } catch (err: any) {
                            setNotice({
                              type: 'err',
                              text: err?.message || 'Status transition blocked.',
                            });
                          } finally {
                            setDrawerBusy(false);
                          }
                        }}
                        className="w-full py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Apply Status Update
                      </button>
                    </div>
                  )}

                  {/* Escalation */}
                  {selectedComplaint.status !== 'Closed' && (
                    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="font-semibold flex items-center gap-1.5 text-rose-700 dark:text-rose-400">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Escalate Priority</span>
                      </div>
                      <select
                        value={escalatePriority}
                        onChange={(e) => setEscalatePriority(e.target.value as ComplaintPriority)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      >
                        <option value="High">High</option>
                        <option value="Urgent">Urgent</option>
                      </select>
                      <input
                        type="text"
                        value={escalateReason}
                        onChange={(e) => setEscalateReason(e.target.value)}
                        placeholder="Escalation justification (>= 5 chars)..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                      <button
                        type="button"
                        disabled={isLiveOffline || drawerBusy || escalateReason.trim().length < 5}
                        onClick={async () => {
                          setDrawerBusy(true);
                          try {
                            await escalatePatientComplaint({
                              complaintId: selectedComplaint.id,
                              reason: escalateReason,
                              targetPriority: escalatePriority,
                            });
                            setEscalateReason('');
                            setNotice({ type: 'ok', text: 'Complaint escalated.' });
                          } catch (err: any) {
                            setNotice({ type: 'err', text: err?.message || 'Escalation failed.' });
                          } finally {
                            setDrawerBusy(false);
                          }
                        }}
                        className="w-full py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Escalate Complaint
                      </button>
                    </div>
                  )}

                  {/* Reopen Resolved/Closed Complaint */}
                  {(selectedComplaint.status === 'Resolved' ||
                    selectedComplaint.status === 'Closed') && (
                    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="font-semibold flex items-center gap-1.5">
                        <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                        <span>Reopen Complaint</span>
                      </div>
                      <input
                        type="text"
                        value={reopenReason}
                        onChange={(e) => setReopenReason(e.target.value)}
                        placeholder="Mandatory reason for reopening..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                      <button
                        type="button"
                        disabled={isLiveOffline || drawerBusy || reopenReason.trim().length < 5}
                        onClick={async () => {
                          setDrawerBusy(true);
                          try {
                            await reopenPatientComplaint({
                              complaintId: selectedComplaint.id,
                              reason: reopenReason,
                            });
                            setReopenReason('');
                            setNotice({ type: 'ok', text: 'Complaint reopened.' });
                          } catch (err: any) {
                            setNotice({ type: 'err', text: err?.message || 'Unable to reopen.' });
                          } finally {
                            setDrawerBusy(false);
                          }
                        }}
                        className="w-full py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Reopen Case
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Audit Status History */}
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span>Full Audit Status History ({selectedComplaint.statusHistory.length})</span>
                </div>
                <div className="space-y-1.5">
                  {selectedComplaint.statusHistory.map((h) => (
                    <div
                      key={h.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 py-1.5 border-b border-slate-100 dark:border-slate-800/70 text-[11px]"
                    >
                      <div>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {h.action}
                        </span>{' '}
                        <span className="text-slate-500">
                          — {h.summary} (by {h.actorName}, {h.actorRole})
                        </span>
                      </div>
                      <span className="font-mono tabular-nums text-slate-400 shrink-0">
                        {formatDateTime(h.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ADMIN FEEDBACK CORRECTION MODAL */}
      {correctionTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-4 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-amber-600" />
                <span>Enable Feedback Correction</span>
              </h3>
              <button
                type="button"
                onClick={() => setCorrectionTarget(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              Allowing correction on <strong>{correctionTarget.feedbackNumber}</strong> lets the
              patient submit a single replacement rating for their linked appointment.
            </p>
            <input
              type="text"
              value={correctionReason}
              onChange={(e) => setCorrectionReason(e.target.value)}
              placeholder="Documented correction authorization reason..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCorrectionTarget(null)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isLiveOffline || correctionReason.trim().length < 5}
                onClick={async () => {
                  try {
                    await enableFeedbackCorrection({
                      feedbackId: correctionTarget.id,
                      reason: correctionReason,
                    });
                    setNotice({
                      type: 'ok',
                      text: `Correction enabled for ${correctionTarget.feedbackNumber}.`,
                    });
                    setCorrectionTarget(null);
                  } catch (err: any) {
                    setNotice({ type: 'err', text: err?.message || 'Unable to enable correction.' });
                  }
                }}
                className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                Authorize Correction
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
