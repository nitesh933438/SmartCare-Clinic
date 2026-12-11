import React, { useState, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  ClinicalGovernancePolicyRecord,
  ClinicalGovernancePolicyCategory,
  ClinicalGovernancePolicyStatus,
  GovernanceCommitteeRecord,
  CommitteeMeetingRecord,
  InternalComplianceReviewRecord,
  InternalComplianceOutcome,
  InternalComplianceApprovalStatus,
  StaffPolicyAcknowledgementRecord,
  GovernanceActionRecord,
  StaffRole,
} from '../types/clinic';
import {
  isPolicyReviewDueOrOverdue,
  isActionOverdue,
} from '../lib/clinicalGovernance';
import {
  ShieldCheck,
  FileText,
  Users,
  CheckSquare,
  AlertTriangle,
  Download,
  Plus,
  Search,
  Filter,
  Clock,
  CheckCircle,
  XCircle,
  Archive,
  Eye,
  Edit,
  Send,
  Building,
  Bell,
  Check,
  Calendar,
  AlertCircle,
  History,
} from 'lucide-react';

type ActiveTab = 'overview' | 'policies' | 'committees' | 'compliance' | 'acknowledgements' | 'actions';

export const ClinicalGovernancePage: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    clinicalGovernancePolicies,
    governanceCommittees,
    committeeMeetings,
    internalComplianceReviews,
    staffPolicyAcknowledgements,
    governanceActions,
    createClinicalGovernancePolicy,
    updateClinicalGovernancePolicy,
    approveOrRejectClinicalGovernancePolicy,
    createGovernanceCommittee,
    createCommitteeMeeting,
    createInternalComplianceReview,
    updateInternalComplianceReview,
    acknowledgeStaffPolicy,
    dispatchStaffPolicyAcknowledgementReminders,
    createGovernanceAction,
    updateGovernanceActionProgress,
    verifyAndCloseGovernanceAction,
    exportClinicalGovernancePoliciesCsv,
    exportInternalComplianceReviewsCsv,
    exportGovernanceActionsCsv,
    staff,
    branches,
  } = useData();

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [branchFilter, setBranchFilter] = useState<string>('all');

  // Modals
  const [showCreatePolicyModal, setShowCreatePolicyModal] = useState(false);
  const [selectedPolicy, setSelectedPolicy] = useState<ClinicalGovernancePolicyRecord | null>(null);
  const [showPolicyDetailModal, setShowPolicyDetailModal] = useState(false);
  const [showEditPolicyModal, setShowEditPolicyModal] = useState(false);
  const [showApproveModal, setShowApproveModal] = useState(false);
  const [approveDecision, setApproveDecision] = useState<'Approve' | 'Reject' | 'Archive'>('Approve');
  const [approveReason, setApproveReason] = useState('');

  // Committee modals
  const [showCreateCommitteeModal, setShowCreateCommitteeModal] = useState(false);
  const [showRecordMeetingModal, setShowRecordMeetingModal] = useState(false);
  const [selectedCommitteeId, setSelectedCommitteeId] = useState('');

  // Compliance modal
  const [showCreateComplianceModal, setShowCreateComplianceModal] = useState(false);
  const [selectedReview, setSelectedReview] = useState<InternalComplianceReviewRecord | null>(null);
  const [showReviewDetailModal, setShowReviewDetailModal] = useState(false);

  // Action modal
  const [showCreateActionModal, setShowCreateActionModal] = useState(false);
  const [selectedAction, setSelectedAction] = useState<GovernanceActionRecord | null>(null);
  const [actionProgressText, setActionProgressText] = useState('');
  const [actionEvidenceRef, setActionEvidenceRef] = useState('');
  const [showActionProgressModal, setShowActionProgressModal] = useState(false);

  // Feedback/toast
  const [notificationMsg, setNotificationMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setNotificationMsg({ type, text });
    setTimeout(() => setNotificationMsg(null), 4000);
  };

  // KPI Calculations
  const stats = useMemo(() => {
    const published = clinicalGovernancePolicies.filter((p) => p.status === 'Published').length;
    const pendingReview = clinicalGovernancePolicies.filter((p) => p.status === 'Submitted for Review').length;
    const dueOrOverdue = clinicalGovernancePolicies.filter((p) => {
      const state = isPolicyReviewDueOrOverdue(p.reviewDate);
      return state === 'overdue' || state === 'due_soon';
    }).length;

    const openActions = governanceActions.filter((a) => a.status !== 'Verified & Closed').length;
    const overdueActions = governanceActions.filter((a) => isActionOverdue(a.dueDate, a.status)).length;
    const satisfactoryReviews = internalComplianceReviews.filter((r) => r.outcome === 'Satisfactory').length;

    return {
      published,
      pendingReview,
      dueOrOverdue,
      openActions,
      overdueActions,
      satisfactoryReviews,
      totalCommittees: governanceCommittees.length,
      totalMeetings: committeeMeetings.length,
      totalReviews: internalComplianceReviews.length,
    };
  }, [clinicalGovernancePolicies, governanceActions, internalComplianceReviews, governanceCommittees, committeeMeetings]);

  // Filtered Policies
  const filteredPolicies = useMemo(() => {
    return clinicalGovernancePolicies.filter((p) => {
      const matchesSearch =
        p.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.policyCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.purpose.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCategory = categoryFilter === 'all' || p.category === categoryFilter;
      const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
      const matchesBranch = branchFilter === 'all' || p.branchId === branchFilter || p.applicableBranches.includes('all') || p.applicableBranches.includes(branchFilter);
      return matchesSearch && matchesCategory && matchesStatus && matchesBranch;
    });
  }, [clinicalGovernancePolicies, searchTerm, categoryFilter, statusFilter, branchFilter]);

  // Form State for Policy Creation
  const [policyForm, setPolicyForm] = useState({
    title: '',
    category: 'Clinical Practice' as ClinicalGovernancePolicyCategory,
    purpose: '',
    scope: '',
    department: 'General Internal Medicine',
    applicableBranches: ['all'],
    content: '',
    effectiveDate: new Date().toISOString().split('T')[0],
    reviewDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
  });

  // Form State for Committee
  const [committeeForm, setCommitteeForm] = useState({
    name: '',
    purpose: '',
    chairpersonUid: staff[0]?.uid || staff[0]?.id || '',
    meetingSchedule: 'Monthly on first Tuesday',
    branchId: 'branch-main',
  });

  // Form State for Meeting
  const [meetingForm, setMeetingForm] = useState({
    committeeId: '',
    meetingDate: new Date().toISOString().split('T')[0],
    agendaTopic: '',
    agendaDesc: '',
    decisionTopic: '',
    decisionSummary: '',
    minutes: '',
  });

  // Form State for Compliance Review
  const [complianceForm, setComplianceForm] = useState({
    scope: '',
    linkedPolicyId: '',
    branchId: 'branch-main',
    department: 'Clinical Operations',
    findings: '',
    evidenceReferences: '',
    outcome: 'Satisfactory' as InternalComplianceOutcome,
    check1: 'Clinical documentation complete according to standard protocol',
    check2: 'Staff informed and compliant with procedure',
  });

  // Form State for Governance Action
  const [actionForm, setActionForm] = useState({
    title: '',
    description: '',
    category: 'Patient Safety',
    priority: 'Medium' as 'Low' | 'Medium' | 'High' | 'Urgent',
    dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    assignedStaffUid: staff[0]?.uid || staff[0]?.id || '',
    branchId: 'branch-main',
  });

  const handleCreatePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createClinicalGovernancePolicy(policyForm);
      showToast('Medical policy draft created successfully.');
      setShowCreatePolicyModal(false);
      setPolicyForm({
        title: '',
        category: 'Clinical Practice',
        purpose: '',
        scope: '',
        department: 'General Internal Medicine',
        applicableBranches: ['all'],
        content: '',
        effectiveDate: new Date().toISOString().split('T')[0],
        reviewDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      });
    } catch (err: any) {
      showToast(err.message || 'Failed to create policy', 'error');
    }
  };

  const handleApproveOrReject = async () => {
    if (!selectedPolicy) return;
    try {
      await approveOrRejectClinicalGovernancePolicy({
        policyId: selectedPolicy.id,
        decision: approveDecision,
        reason: approveReason,
      });
      showToast(`Policy ${selectedPolicy.policyCode} marked as ${approveDecision}.`);
      setShowApproveModal(false);
      setSelectedPolicy(null);
      setApproveReason('');
    } catch (err: any) {
      showToast(err.message || 'Decision failed', 'error');
    }
  };

  const handleCreateCommittee = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const chair = staff.find((s) => (s.uid || s.id) === committeeForm.chairpersonUid);
      await createGovernanceCommittee({
        name: committeeForm.name,
        purpose: committeeForm.purpose,
        chairpersonUid: committeeForm.chairpersonUid,
        chairpersonName: chair?.name || 'Chairperson',
        members: staff.slice(0, 3).map((s) => ({ uid: s.uid || s.id, name: s.name, role: s.role as StaffRole })),
        meetingSchedule: committeeForm.meetingSchedule,
        branchId: committeeForm.branchId,
      });
      showToast('Governance committee registered successfully.');
      setShowCreateCommitteeModal(false);
    } catch (err: any) {
      showToast(err.message || 'Failed to create committee', 'error');
    }
  };

  const handleRecordMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const com = governanceCommittees.find((c) => c.id === meetingForm.committeeId);
      await createCommitteeMeeting({
        committeeId: meetingForm.committeeId,
        committeeName: com?.name || 'Governance Committee',
        meetingDate: meetingForm.meetingDate,
        agendaItems: [
          { id: `ag-${Date.now()}`, topic: meetingForm.agendaTopic || 'Routine review', description: meetingForm.agendaDesc || 'General review' },
        ],
        decisions: [
          {
            id: `dec-${Date.now()}`,
            topic: meetingForm.decisionTopic || 'Standard Review',
            decisionSummary: meetingForm.decisionSummary || 'Minutes approved',
            authoredByUid: currentUser?.uid || currentUser?.id || '',
            authoredByName: currentUser?.name || 'Staff',
            timestamp: new Date().toISOString(),
          },
        ],
        minutes: meetingForm.minutes,
      });
      showToast('Committee meeting minutes recorded.');
      setShowRecordMeetingModal(false);
    } catch (err: any) {
      showToast(err.message || 'Failed to record meeting', 'error');
    }
  };

  const handleCreateComplianceReview = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const pol = clinicalGovernancePolicies.find((p) => p.id === complianceForm.linkedPolicyId);
      await createInternalComplianceReview({
        scope: complianceForm.scope,
        linkedPolicyId: complianceForm.linkedPolicyId || undefined,
        linkedPolicyTitle: pol?.title,
        branchId: complianceForm.branchId,
        department: complianceForm.department,
        checklist: [
          { id: 'chk-1', item: complianceForm.check1, compliant: true },
          { id: 'chk-2', item: complianceForm.check2, compliant: complianceForm.outcome === 'Satisfactory' },
        ],
        findings: complianceForm.findings,
        evidenceReferences: complianceForm.evidenceReferences,
        outcome: complianceForm.outcome,
        approvalStatus: 'Submitted',
      });
      showToast('Compliance review recorded.');
      setShowCreateComplianceModal(false);
    } catch (err: any) {
      showToast(err.message || 'Failed to create review', 'error');
    }
  };

  const handleCreateAction = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const assigned = staff.find((s) => (s.uid || s.id) === actionForm.assignedStaffUid);
      await createGovernanceAction({
        title: actionForm.title,
        description: actionForm.description,
        category: actionForm.category,
        priority: actionForm.priority,
        dueDate: actionForm.dueDate,
        assignedStaffUid: actionForm.assignedStaffUid,
        assignedStaffName: assigned?.name || 'Staff Member',
        assignedStaffRole: (assigned?.role as StaffRole) || 'Doctor',
        branchId: actionForm.branchId,
      });
      showToast('Governance action assigned.');
      setShowCreateActionModal(false);
    } catch (err: any) {
      showToast(err.message || 'Failed to assign action', 'error');
    }
  };

  const handleAddActionProgress = async () => {
    if (!selectedAction || !actionProgressText.trim()) return;
    try {
      await updateGovernanceActionProgress({
        actionId: selectedAction.id,
        updateText: actionProgressText,
        evidenceReferences: actionEvidenceRef || undefined,
        status: 'Evidence Submitted',
      });
      showToast('Action progress update recorded.');
      setShowActionProgressModal(false);
      setActionProgressText('');
      setActionEvidenceRef('');
      setSelectedAction(null);
    } catch (err: any) {
      showToast(err.message || 'Failed to add progress', 'error');
    }
  };

  const handleVerifyAction = async (actionId: string) => {
    try {
      await verifyAndCloseGovernanceAction({ actionId });
      showToast('Governance action verified and closed.');
    } catch (err: any) {
      showToast(err.message || 'Verification failed', 'error');
    }
  };

  const handleAcknowledgePolicy = async (policyId: string) => {
    try {
      await acknowledgeStaffPolicy(policyId);
      showToast('Policy acknowledged successfully.');
    } catch (err: any) {
      showToast(err.message || 'Failed to acknowledge', 'error');
    }
  };

  const handleDispatchReminders = async (policyId: string) => {
    try {
      const dispatched = await dispatchStaffPolicyAcknowledgementReminders(policyId);
      showToast(`Dispatched ${dispatched} policy acknowledgement reminder(s).`);
    } catch (err: any) {
      showToast(err.message || 'Failed to dispatch reminders', 'error');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 p-4 md:p-6 transition-colors">
      {/* Toast Notification */}
      {notificationMsg && (
        <div
          className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg border text-sm font-medium ${
            notificationMsg.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/80 dark:text-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/80 dark:text-rose-200 dark:border-rose-800'
          }`}
        >
          {notificationMsg.type === 'success' ? <CheckCircle className="w-5 h-5 text-emerald-600" /> : <AlertTriangle className="w-5 h-5 text-rose-600" />}
          <span>{notificationMsg.text}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-teal-600/10 dark:bg-teal-500/20 text-teal-600 dark:text-teal-400">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Clinical Governance & Medical Policy</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Medical policy oversight, committee decisions, internal compliance checks & continuous governance
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => exportClinicalGovernancePoliciesCsv()}
            className="flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <Download className="w-4 h-4 text-slate-500" />
            Policies CSV
          </button>
          <button
            onClick={() => exportInternalComplianceReviewsCsv()}
            className="flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <Download className="w-4 h-4 text-slate-500" />
            Compliance CSV
          </button>
          <button
            onClick={() => exportGovernanceActionsCsv()}
            className="flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <Download className="w-4 h-4 text-slate-500" />
            Actions CSV
          </button>
          {['Admin', 'Doctor'].includes(currentUser?.role || '') && (
            <button
              onClick={() => setShowCreatePolicyModal(true)}
              className="flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              New Medical Policy
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 mt-6 gap-2 overflow-x-auto pb-1">
        {[
          { id: 'overview', label: 'Dashboard Overview', icon: Building },
          { id: 'policies', label: `Medical Policies (${clinicalGovernancePolicies.length})`, icon: FileText },
          { id: 'committees', label: `Committees & Meetings (${governanceCommittees.length})`, icon: Users },
          { id: 'compliance', label: `Compliance Reviews (${internalComplianceReviews.length})`, icon: CheckSquare },
          { id: 'acknowledgements', label: `Staff Acknowledgements (${staffPolicyAcknowledgements.length})`, icon: Bell },
          { id: 'actions', label: `Governance Actions (${governanceActions.length})`, icon: AlertCircle },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as ActiveTab)}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-t-lg transition whitespace-nowrap border-b-2 ${
                isActive
                  ? 'border-teal-600 text-teal-600 dark:text-teal-400 dark:border-teal-400 bg-white dark:bg-slate-800 shadow-sm'
                  : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="py-6 space-y-6">
          {/* Key Metric Cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Published Policies</span>
              <div className="text-2xl font-bold text-teal-600 dark:text-teal-400 mt-1">{stats.published}</div>
              <div className="text-xs text-slate-500 mt-1">Active across branches</div>
            </div>
            <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Awaiting Approval</span>
              <div className="text-2xl font-bold text-amber-500 mt-1">{stats.pendingReview}</div>
              <div className="text-xs text-slate-500 mt-1">Submitted for clinical sign-off</div>
            </div>
            <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Review Due/Overdue</span>
              <div className="text-2xl font-bold text-rose-500 mt-1">{stats.dueOrOverdue}</div>
              <div className="text-xs text-slate-500 mt-1">Due within 30 days or passed</div>
            </div>
            <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Open Actions</span>
              <div className="text-2xl font-bold text-indigo-500 mt-1">{stats.openActions}</div>
              <div className="text-xs text-slate-500 mt-1">{stats.overdueActions} overdue</div>
            </div>
            <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Committees Active</span>
              <div className="text-2xl font-bold text-slate-700 dark:text-slate-200 mt-1">{stats.totalCommittees}</div>
              <div className="text-xs text-slate-500 mt-1">{stats.totalMeetings} meetings logged</div>
            </div>
            <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Satisfactory Audits</span>
              <div className="text-2xl font-bold text-emerald-500 mt-1">{stats.satisfactoryReviews}</div>
              <div className="text-xs text-slate-500 mt-1">Out of {stats.totalReviews} reviews</div>
            </div>
          </div>

          {/* Branch-wise Summaries */}
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm">
            <h2 className="text-base font-bold mb-3 flex items-center gap-2">
              <Building className="w-5 h-5 text-teal-600" />
              Branch Governance Breakdown
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {branches.map((b) => {
                const branchPolicies = clinicalGovernancePolicies.filter(
                  (p) => p.branchId === b.id || p.applicableBranches.includes('all') || p.applicableBranches.includes(b.id)
                );
                const branchReviews = internalComplianceReviews.filter((r) => r.branchId === b.id);
                const branchActions = governanceActions.filter((a) => a.branchId === b.id && a.status !== 'Verified & Closed');
                return (
                  <div key={b.id} className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="font-semibold text-sm text-slate-800 dark:text-slate-200">{b.name}</div>
                    <div className="text-xs text-slate-400">{b.address || 'Clinic Branch'}</div>
                    <div className="mt-3 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800 pt-2">
                      <span>Policies: <strong>{branchPolicies.length}</strong></span>
                      <span>Compliance Reviews: <strong>{branchReviews.length}</strong></span>
                      <span>Open Actions: <strong className={branchActions.length > 0 ? 'text-amber-600' : ''}>{branchActions.length}</strong></span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent Policy Review Alerts */}
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm">
            <h2 className="text-base font-bold mb-3 flex items-center gap-2 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-5 h-5" />
              Policies Due or Overdue for Review
            </h2>
            {clinicalGovernancePolicies.filter((p) => isPolicyReviewDueOrOverdue(p.reviewDate) !== 'current').length === 0 ? (
              <p className="text-sm text-slate-500 py-2">All published medical policies are within current review periods.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {clinicalGovernancePolicies
                  .filter((p) => isPolicyReviewDueOrOverdue(p.reviewDate) !== 'current')
                  .map((pol) => {
                    const status = isPolicyReviewDueOrOverdue(pol.reviewDate);
                    return (
                      <div key={pol.id} className="py-3 flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-sm flex items-center gap-2">
                            <span>{pol.policyCode}</span>
                            <span>•</span>
                            <span>{pol.title}</span>
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            Owner: {pol.policyOwnerName} • Review Date: {pol.reviewDate} • Category: {pol.category}
                          </div>
                        </div>
                        <span
                          className={`text-xs px-2.5 py-1 rounded-full font-semibold ${
                            status === 'overdue'
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                        >
                          {status === 'overdue' ? 'Overdue' : 'Due Soon'}
                        </span>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: POLICIES */}
      {activeTab === 'policies' && (
        <div className="py-6 space-y-4">
          {/* Filter Bar */}
          <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col md:flex-row gap-3 items-center justify-between">
            <div className="relative w-full md:w-80">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search policies by title or code..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              >
                <option value="all">All Categories</option>
                <option value="Clinical Practice">Clinical Practice</option>
                <option value="Patient Safety">Patient Safety</option>
                <option value="Medication Management">Medication Management</option>
                <option value="Infection Prevention">Infection Prevention</option>
                <option value="Laboratory and Diagnostics">Laboratory & Diagnostics</option>
                <option value="Medical Documentation">Medical Documentation</option>
                <option value="Patient Privacy">Patient Privacy</option>
                <option value="Emergency Response">Emergency Response</option>
                <option value="Staff Responsibilities & Operations">Staff Responsibilities</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              >
                <option value="all">All Statuses</option>
                <option value="Draft">Draft</option>
                <option value="Submitted for Review">Submitted for Review</option>
                <option value="Published">Published</option>
                <option value="Rejected">Rejected</option>
                <option value="Archived">Archived</option>
              </select>

              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              >
                <option value="all">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Policies Table */}
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Policy Code</th>
                    <th className="py-3 px-4">Title & Scope</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Status & Ver.</th>
                    <th className="py-3 px-4">Dates</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredPolicies.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-8 text-slate-500">
                        No medical policies found matching criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredPolicies.map((pol) => {
                      const reviewState = isPolicyReviewDueOrOverdue(pol.reviewDate);
                      return (
                        <tr key={pol.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40 transition">
                          <td className="py-3 px-4 font-mono font-semibold text-teal-600 dark:text-teal-400">
                            {pol.policyCode}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">{pol.title}</div>
                            <div className="text-xs text-slate-500 line-clamp-1">{pol.purpose}</div>
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-medium">
                              {pol.category}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded-full font-semibold ${
                                  pol.status === 'Published'
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                    : pol.status === 'Submitted for Review'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                    : pol.status === 'Rejected'
                                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                }`}
                              >
                                {pol.status}
                              </span>
                              <span className="text-slate-400 font-mono">v{pol.version}</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-500">
                            <div>Effective: {pol.effectiveDate}</div>
                            <div className={reviewState === 'overdue' ? 'text-rose-600 font-medium' : ''}>
                              Review: {pol.reviewDate}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => {
                                  setSelectedPolicy(pol);
                                  setShowPolicyDetailModal(true);
                                }}
                                className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400"
                                title="View Details"
                              >
                                <Eye className="w-4 h-4" />
                              </button>

                              {['Admin', 'Doctor'].includes(currentUser?.role || '') && pol.status !== 'Archived' && (
                                <button
                                  onClick={() => {
                                    setSelectedPolicy(pol);
                                    setShowEditPolicyModal(true);
                                  }}
                                  className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400"
                                  title="Edit Policy"
                                >
                                  <Edit className="w-4 h-4" />
                                </button>
                              )}

                              {['Admin', 'Doctor'].includes(currentUser?.role || '') && pol.status === 'Submitted for Review' && (
                                <button
                                  onClick={() => {
                                    setSelectedPolicy(pol);
                                    setApproveDecision('Approve');
                                    setShowApproveModal(true);
                                  }}
                                  className="px-2 py-1 text-xs font-semibold rounded bg-teal-600 text-white hover:bg-teal-700"
                                >
                                  Review
                                </button>
                              )}

                              {pol.status === 'Published' && (
                                <button
                                  onClick={() => handleAcknowledgePolicy(pol.id)}
                                  className="px-2 py-1 text-xs font-medium rounded border border-emerald-600 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950"
                                >
                                  Acknowledge
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: COMMITTEES & MEETINGS */}
      {activeTab === 'committees' && (
        <div className="py-6 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Clinical Governance Committees</h2>
            {['Admin'].includes(currentUser?.role || '') && (
              <button
                onClick={() => setShowCreateCommitteeModal(true)}
                className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Register Committee
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {governanceCommittees.map((com) => (
              <div key={com.id} className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-xs font-mono text-teal-600 dark:text-teal-400">{com.committeeCode}</span>
                    <h3 className="font-bold text-base">{com.name}</h3>
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${com.active ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-slate-100 text-slate-600'}`}>
                    {com.active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <p className="text-xs text-slate-500">{com.purpose}</p>

                <div className="text-xs border-t border-slate-100 dark:border-slate-800 pt-2 space-y-1">
                  <div><strong>Chairperson:</strong> {com.chairpersonName}</div>
                  <div><strong>Schedule:</strong> {com.meetingSchedule}</div>
                  <div><strong>Members:</strong> {com.members.map((m) => `${m.name} (${m.role})`).join(', ')}</div>
                </div>

                <div className="pt-2 flex justify-end">
                  {['Admin', 'Doctor'].includes(currentUser?.role || '') && (
                    <button
                      onClick={() => {
                        setSelectedCommitteeId(com.id);
                        setMeetingForm((prev) => ({ ...prev, committeeId: com.id }));
                        setShowRecordMeetingModal(true);
                      }}
                      className="px-3 py-1.5 text-xs font-semibold rounded bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-slate-800 dark:text-slate-200"
                    >
                      Record Meeting Minutes
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Committee Meeting Records */}
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm">
            <h3 className="text-base font-bold mb-4 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-teal-600" />
              Recorded Meeting Minutes & Decisions
            </h3>
            {committeeMeetings.length === 0 ? (
              <p className="text-sm text-slate-500">No meeting minutes recorded yet.</p>
            ) : (
              <div className="space-y-4">
                {committeeMeetings.map((m) => (
                  <div key={m.id} className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm">{m.committeeName}</span>
                      <span className="text-xs text-slate-500">{m.meetingDate}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300"><strong>Minutes:</strong> {m.minutes}</p>
                    {m.decisions && m.decisions.length > 0 && (
                      <div className="text-xs border-t border-slate-200 dark:border-slate-800 pt-2">
                        <strong className="text-emerald-600 dark:text-emerald-400">Decisions:</strong>
                        <ul className="list-disc list-inside mt-1 space-y-1">
                          {m.decisions.map((d) => (
                            <li key={d.id}><strong>{d.topic}:</strong> {d.decisionSummary} (Authored by {d.authoredByName})</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: COMPLIANCE REVIEWS */}
      {activeTab === 'compliance' && (
        <div className="py-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Internal Medical Compliance Reviews</h2>
            {['Admin', 'Doctor', 'Pharmacist'].includes(currentUser?.role || '') && (
              <button
                onClick={() => setShowCreateComplianceModal(true)}
                className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm"
              >
                <Plus className="w-4 h-4" />
                New Compliance Review
              </button>
            )}
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Review Code</th>
                    <th className="py-3 px-4">Scope & Department</th>
                    <th className="py-3 px-4">Reviewer</th>
                    <th className="py-3 px-4">Outcome</th>
                    <th className="py-3 px-4">Approval</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {internalComplianceReviews.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-8 text-slate-500">
                        No internal compliance reviews recorded.
                      </td>
                    </tr>
                  ) : (
                    internalComplianceReviews.map((rev) => (
                      <tr key={rev.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40 transition">
                        <td className="py-3 px-4 font-mono font-semibold text-teal-600">{rev.reviewCode}</td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{rev.scope}</div>
                          <div className="text-xs text-slate-500">{rev.department} • Linked: {rev.linkedPolicyTitle || 'N/A'}</div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-500">
                          {rev.reviewerName} ({rev.reviewerRole})
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <span
                            className={`px-2 py-0.5 rounded font-semibold ${
                              rev.outcome === 'Satisfactory'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            }`}
                          >
                            {rev.outcome}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <span className="font-medium text-slate-600 dark:text-slate-300">{rev.approvalStatus}</span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => {
                              setSelectedReview(rev);
                              setShowReviewDetailModal(true);
                            }}
                            className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400"
                            title="View Checklist & Findings"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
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

      {/* TAB 5: STAFF ACKNOWLEDGEMENTS */}
      {activeTab === 'acknowledgements' && (
        <div className="py-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Policy Acknowledgements Tracking</h2>
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Policy</th>
                    <th className="py-3 px-4">Staff Member</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Reminders</th>
                    <th className="py-3 px-4">Acknowledged Date</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {staffPolicyAcknowledgements.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-8 text-slate-500">
                        No policy acknowledgement records generated yet.
                      </td>
                    </tr>
                  ) : (
                    staffPolicyAcknowledgements.map((ack) => (
                      <tr key={ack.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40 transition">
                        <td className="py-3 px-4 font-medium text-xs">
                          <span className="font-mono text-teal-600">{ack.policyCode}</span>: {ack.policyTitle}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          {ack.staffName} ({ack.staffRole})
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <span
                            className={`px-2 py-0.5 rounded-full font-semibold ${
                              ack.status === 'Acknowledged'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            }`}
                          >
                            {ack.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-500">
                          {ack.reminderCount} sent
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-500">
                          {ack.acknowledgedAt || 'Pending'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {ack.status === 'Pending' && (
                            <button
                              onClick={() => handleDispatchReminders(ack.policyId)}
                              className="px-2 py-1 text-xs rounded border border-amber-500 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950"
                            >
                              Send Reminder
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
        </div>
      )}

      {/* TAB 6: GOVERNANCE ACTIONS */}
      {activeTab === 'actions' && (
        <div className="py-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Governance Action Tracking & Closure</h2>
            {['Admin', 'Doctor'].includes(currentUser?.role || '') && (
              <button
                onClick={() => setShowCreateActionModal(true)}
                className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Assign Action
              </button>
            )}
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Action Code</th>
                    <th className="py-3 px-4">Title & Description</th>
                    <th className="py-3 px-4">Priority & Due Date</th>
                    <th className="py-3 px-4">Assigned To</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {governanceActions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-8 text-slate-500">
                        No governance actions recorded.
                      </td>
                    </tr>
                  ) : (
                    governanceActions.map((act) => {
                      const isOverdue = isActionOverdue(act.dueDate, act.status);
                      return (
                        <tr key={act.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40 transition">
                          <td className="py-3 px-4 font-mono font-semibold text-teal-600">{act.actionCode}</td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">{act.title}</div>
                            <div className="text-xs text-slate-500">{act.description}</div>
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <span className="font-semibold text-amber-600">{act.priority}</span>
                            <div className={isOverdue ? 'text-rose-600 font-semibold' : 'text-slate-500'}>
                              Due: {act.dueDate}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-500">
                            {act.assignedStaffName} ({act.assignedStaffRole})
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <span
                              className={`px-2 py-0.5 rounded-full font-semibold ${
                                act.status === 'Verified & Closed'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                  : isOverdue
                                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                              }`}
                            >
                              {act.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {act.status !== 'Verified & Closed' && (
                                <button
                                  onClick={() => {
                                    setSelectedAction(act);
                                    setShowActionProgressModal(true);
                                  }}
                                  className="px-2 py-1 text-xs font-medium rounded bg-slate-100 dark:bg-slate-700 hover:bg-slate-200"
                                >
                                  Update Progress
                                </button>
                              )}

                              {['Admin', 'Doctor'].includes(currentUser?.role || '') && act.status !== 'Verified & Closed' && (
                                <button
                                  onClick={() => handleVerifyAction(act.id)}
                                  className="px-2 py-1 text-xs font-semibold rounded bg-teal-600 text-white hover:bg-teal-700"
                                >
                                  Verify & Close
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CREATE POLICY */}
      {showCreatePolicyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-800 rounded-xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-lg">New Medical Policy</h3>
              <button onClick={() => setShowCreatePolicyModal(false)} className="text-slate-400 hover:text-slate-600">
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreatePolicy} className="space-y-3 text-sm">
              <div>
                <label className="block font-medium mb-1">Policy Title</label>
                <input
                  type="text"
                  required
                  value={policyForm.title}
                  onChange={(e) => setPolicyForm({ ...policyForm, title: e.target.value })}
                  placeholder="e.g., Safe Clinical Specimen Handling & Labeling"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Category</label>
                  <select
                    value={policyForm.category}
                    onChange={(e) => setPolicyForm({ ...policyForm, category: e.target.value as ClinicalGovernancePolicyCategory })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  >
                    <option value="Clinical Practice">Clinical Practice</option>
                    <option value="Patient Safety">Patient Safety</option>
                    <option value="Medication Management">Medication Management</option>
                    <option value="Infection Prevention">Infection Prevention</option>
                    <option value="Laboratory and Diagnostics">Laboratory & Diagnostics</option>
                    <option value="Medical Documentation">Medical Documentation</option>
                    <option value="Patient Privacy">Patient Privacy</option>
                    <option value="Emergency Response">Emergency Response</option>
                    <option value="Staff Responsibilities & Operations">Staff Responsibilities</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Department</label>
                  <input
                    type="text"
                    required
                    value={policyForm.department}
                    onChange={(e) => setPolicyForm({ ...policyForm, department: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium mb-1">Purpose & Objective</label>
                <textarea
                  required
                  rows={2}
                  value={policyForm.purpose}
                  onChange={(e) => setPolicyForm({ ...policyForm, purpose: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">Scope</label>
                <textarea
                  required
                  rows={2}
                  value={policyForm.scope}
                  onChange={(e) => setPolicyForm({ ...policyForm, scope: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">Policy Content / Protocol Details</label>
                <textarea
                  required
                  rows={4}
                  value={policyForm.content}
                  onChange={(e) => setPolicyForm({ ...policyForm, content: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Effective Date</label>
                  <input
                    type="date"
                    required
                    value={policyForm.effectiveDate}
                    onChange={(e) => setPolicyForm({ ...policyForm, effectiveDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Next Review Date</label>
                  <input
                    type="date"
                    required
                    value={policyForm.reviewDate}
                    onChange={(e) => setPolicyForm({ ...policyForm, reviewDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
              </div>

              <div className="pt-4 flex justify-end gap-2 border-t">
                <button
                  type="button"
                  onClick={() => setShowCreatePolicyModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold hover:bg-teal-700"
                >
                  Create Draft Policy
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: VIEW POLICY DETAILS & VERSION HISTORY */}
      {showPolicyDetailModal && selectedPolicy && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-800 rounded-xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <span className="text-xs font-mono text-teal-600 font-semibold">{selectedPolicy.policyCode} (v{selectedPolicy.version})</span>
                <h3 className="font-bold text-lg">{selectedPolicy.title}</h3>
              </div>
              <button onClick={() => setShowPolicyDetailModal(false)} className="text-slate-400 hover:text-slate-600">
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2 text-xs text-slate-500 bg-slate-50 dark:bg-slate-900 p-3 rounded-lg">
                <div><strong>Category:</strong> {selectedPolicy.category}</div>
                <div><strong>Status:</strong> {selectedPolicy.status}</div>
                <div><strong>Author:</strong> {selectedPolicy.authorName}</div>
                <div><strong>Approver:</strong> {selectedPolicy.approverName || 'Pending'}</div>
                <div><strong>Effective:</strong> {selectedPolicy.effectiveDate}</div>
                <div><strong>Review:</strong> {selectedPolicy.reviewDate}</div>
              </div>

              <div>
                <h4 className="font-semibold text-xs text-slate-400 uppercase">Purpose & Scope</h4>
                <p className="mt-1 text-slate-700 dark:text-slate-300">{selectedPolicy.purpose}</p>
                <p className="mt-1 text-xs text-slate-500"><strong>Scope:</strong> {selectedPolicy.scope}</p>
              </div>

              <div>
                <h4 className="font-semibold text-xs text-slate-400 uppercase">Policy Text</h4>
                <pre className="mt-1 p-3 rounded-lg bg-slate-50 dark:bg-slate-900 font-mono text-xs whitespace-pre-wrap">
                  {selectedPolicy.content}
                </pre>
              </div>

              {selectedPolicy.versionHistory && selectedPolicy.versionHistory.length > 0 && (
                <div>
                  <h4 className="font-semibold text-xs text-slate-400 uppercase mb-2 flex items-center gap-1">
                    <History className="w-4 h-4" /> Version History
                  </h4>
                  <div className="space-y-1.5 text-xs">
                    {selectedPolicy.versionHistory.map((v) => (
                      <div key={v.version} className="p-2 rounded bg-slate-50 dark:bg-slate-900 flex justify-between items-center">
                        <div>
                          <strong>Version {v.version}</strong> ({v.status}) • {v.changeNote || 'Updated'}
                        </div>
                        <div className="text-slate-400">
                          {v.updatedByName} • {v.updatedAt.split('T')[0]}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="pt-4 flex justify-end">
              <button
                onClick={() => setShowPolicyDetailModal(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-700 text-sm font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: APPROVE / REJECT POLICY */}
      {showApproveModal && selectedPolicy && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-800 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-bold text-lg">Policy Decision: {selectedPolicy.policyCode}</h3>
            <p className="text-xs text-slate-500">Reviewing: {selectedPolicy.title}</p>

            {selectedPolicy.authorUid === (currentUser?.uid || currentUser?.id) && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/80 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                <strong>Separation of Duties Notice:</strong> As the policy author, you cannot approve your own policy unless performing an executive admin override.
              </div>
            )}

            <div className="space-y-3 text-sm">
              <div>
                <label className="block font-medium mb-1">Decision</label>
                <select
                  value={approveDecision}
                  onChange={(e) => setApproveDecision(e.target.value as 'Approve' | 'Reject' | 'Archive')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                >
                  <option value="Approve">Approve & Publish</option>
                  <option value="Reject">Reject (Send back for revision)</option>
                  <option value="Archive">Archive</option>
                </select>
              </div>

              {approveDecision !== 'Approve' && (
                <div>
                  <label className="block font-medium mb-1">Reason / Notes</label>
                  <textarea
                    rows={2}
                    value={approveReason}
                    onChange={(e) => setApproveReason(e.target.value)}
                    placeholder="Provide justification..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
              )}
            </div>

            <div className="pt-4 flex justify-end gap-2 border-t">
              <button
                onClick={() => setShowApproveModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm"
              >
                Cancel
              </button>
              <button
                onClick={handleApproveOrReject}
                className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold text-sm hover:bg-teal-700"
              >
                Confirm Decision
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ASSIGN GOVERNANCE ACTION */}
      {showCreateActionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-800 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-bold text-lg">Assign Governance Action</h3>
            <form onSubmit={handleCreateAction} className="space-y-3 text-sm">
              <div>
                <label className="block font-medium mb-1">Action Title</label>
                <input
                  type="text"
                  required
                  value={actionForm.title}
                  onChange={(e) => setActionForm({ ...actionForm, title: e.target.value })}
                  placeholder="e.g., Update crash-cart expiry inspection checklist"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">Description & Expected Evidence</label>
                <textarea
                  required
                  rows={2}
                  value={actionForm.description}
                  onChange={(e) => setActionForm({ ...actionForm, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Priority</label>
                  <select
                    value={actionForm.priority}
                    onChange={(e) => setActionForm({ ...actionForm, priority: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Due Date</label>
                  <input
                    type="date"
                    required
                    value={actionForm.dueDate}
                    onChange={(e) => setActionForm({ ...actionForm, dueDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium mb-1">Assign To Staff Member</label>
                <select
                  value={actionForm.assignedStaffUid}
                  onChange={(e) => setActionForm({ ...actionForm, assignedStaffUid: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                >
                  {staff.map((s) => (
                    <option key={s.id} value={s.uid || s.id}>
                      {s.name} ({s.role} - {s.department})
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-4 flex justify-end gap-2 border-t">
                <button
                  type="button"
                  onClick={() => setShowCreateActionModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold hover:bg-teal-700"
                >
                  Assign Action
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: UPDATE ACTION PROGRESS */}
      {showActionProgressModal && selectedAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-800 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-bold text-lg">Action Progress: {selectedAction.actionCode}</h3>
            <p className="text-xs text-slate-500">{selectedAction.title}</p>

            <div className="space-y-3 text-sm">
              <div>
                <label className="block font-medium mb-1">Progress Update Note</label>
                <textarea
                  required
                  rows={3}
                  value={actionProgressText}
                  onChange={(e) => setActionProgressText(e.target.value)}
                  placeholder="Detail remediation progress and actions completed..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">Evidence Reference (Optional)</label>
                <input
                  type="text"
                  value={actionEvidenceRef}
                  onChange={(e) => setActionEvidenceRef(e.target.value)}
                  placeholder="e.g., Audit checklist scan #CK-2026-10"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>
            </div>

            <div className="pt-4 flex justify-end gap-2 border-t">
              <button
                onClick={() => setShowActionProgressModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm"
              >
                Cancel
              </button>
              <button
                onClick={handleAddActionProgress}
                className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold text-sm hover:bg-teal-700"
              >
                Submit Update
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: REGISTER COMMITTEE */}
      {showCreateCommitteeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-800 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-bold text-lg">Register Governance Committee</h3>
            <form onSubmit={handleCreateCommittee} className="space-y-3 text-sm">
              <div>
                <label className="block font-medium mb-1">Committee Name</label>
                <input
                  type="text"
                  required
                  value={committeeForm.name}
                  onChange={(e) => setCommitteeForm({ ...committeeForm, name: e.target.value })}
                  placeholder="e.g., Pharmacy & Therapeutics Committee"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Charter & Purpose</label>
                <textarea
                  required
                  rows={2}
                  value={committeeForm.purpose}
                  onChange={(e) => setCommitteeForm({ ...committeeForm, purpose: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Chairperson</label>
                <select
                  value={committeeForm.chairpersonUid}
                  onChange={(e) => setCommitteeForm({ ...committeeForm, chairpersonUid: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                >
                  {staff.map((s) => (
                    <option key={s.id} value={s.uid || s.id}>{s.name} ({s.role})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Meeting Schedule</label>
                <input
                  type="text"
                  required
                  value={committeeForm.meetingSchedule}
                  onChange={(e) => setCommitteeForm({ ...committeeForm, meetingSchedule: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>
              <div className="pt-4 flex justify-end gap-2 border-t">
                <button
                  type="button"
                  onClick={() => setShowCreateCommitteeModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold hover:bg-teal-700"
                >
                  Register
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RECORD MEETING */}
      {showRecordMeetingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-800 rounded-xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="font-bold text-lg">Record Committee Meeting</h3>
            <form onSubmit={handleRecordMeeting} className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Committee</label>
                  <select
                    value={meetingForm.committeeId}
                    onChange={(e) => setMeetingForm({ ...meetingForm, committeeId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  >
                    {governanceCommittees.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Meeting Date</label>
                  <input
                    type="date"
                    required
                    value={meetingForm.meetingDate}
                    onChange={(e) => setMeetingForm({ ...meetingForm, meetingDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Key Agenda Topic</label>
                <input
                  type="text"
                  required
                  value={meetingForm.agendaTopic}
                  onChange={(e) => setMeetingForm({ ...meetingForm, agendaTopic: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Primary Committee Decision</label>
                <textarea
                  rows={2}
                  required
                  value={meetingForm.decisionSummary}
                  onChange={(e) => setMeetingForm({ ...meetingForm, decisionSummary: e.target.value })}
                  placeholder="Record actionable decision or policy approval decision..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Meeting Minutes Summary</label>
                <textarea
                  rows={3}
                  required
                  value={meetingForm.minutes}
                  onChange={(e) => setMeetingForm({ ...meetingForm, minutes: e.target.value })}
                  placeholder="Attendees present, quorum, items discussed..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>
              <div className="pt-4 flex justify-end gap-2 border-t">
                <button
                  type="button"
                  onClick={() => setShowRecordMeetingModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold hover:bg-teal-700"
                >
                  Save Minutes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE COMPLIANCE REVIEW */}
      {showCreateComplianceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-800 rounded-xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="font-bold text-lg">New Internal Compliance Review</h3>
            <form onSubmit={handleCreateComplianceReview} className="space-y-3 text-sm">
              <div>
                <label className="block font-medium mb-1">Audit Scope / Review Target</label>
                <input
                  type="text"
                  required
                  value={complianceForm.scope}
                  onChange={(e) => setComplianceForm({ ...complianceForm, scope: e.target.value })}
                  placeholder="e.g., Crash Cart & Emergency Drug Storage Audit"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Department</label>
                  <input
                    type="text"
                    required
                    value={complianceForm.department}
                    onChange={(e) => setComplianceForm({ ...complianceForm, department: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Linked Policy</label>
                  <select
                    value={complianceForm.linkedPolicyId}
                    onChange={(e) => setComplianceForm({ ...complianceForm, linkedPolicyId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  >
                    <option value="">None / General</option>
                    {clinicalGovernancePolicies.map((p) => (
                      <option key={p.id} value={p.id}>{p.policyCode}: {p.title}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Audit Findings</label>
                <textarea
                  rows={2}
                  required
                  value={complianceForm.findings}
                  onChange={(e) => setComplianceForm({ ...complianceForm, findings: e.target.value })}
                  placeholder="Observation results and deviations identified..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Compliance Outcome</label>
                <select
                  value={complianceForm.outcome}
                  onChange={(e) => setComplianceForm({ ...complianceForm, outcome: e.target.value as InternalComplianceOutcome })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                >
                  <option value="Satisfactory">Satisfactory</option>
                  <option value="Needs Improvement">Needs Improvement</option>
                  <option value="Non-Compliant">Non-Compliant</option>
                  <option value="Pending CAPA">Pending CAPA</option>
                </select>
              </div>
              <div className="pt-4 flex justify-end gap-2 border-t">
                <button
                  type="button"
                  onClick={() => setShowCreateComplianceModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold hover:bg-teal-700"
                >
                  Record Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
