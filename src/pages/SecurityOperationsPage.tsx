import React, { useState, useMemo } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  ShieldAlert as ShieldWarn,
  AlertTriangle,
  Lock,
  UserCheck,
  Search,
  Plus,
  RefreshCw,
  CheckCircle,
  Clock,
  Eye,
  FileText,
  Activity,
  Users,
  Settings,
  HelpCircle,
  ChevronRight,
  Filter,
  Check,
  XCircle,
  AlertOctagon,
  LogOut,
  UserX,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  SecurityEventRecord,
  SecurityIncidentRecord,
  StaffAccessReviewCycleRecord,
  SuspiciousActivityDetection,
  SecurityIncidentCategory,
  SecurityIncidentSeverity,
  SecurityIncidentStatus,
  StaffAccessReviewStatus,
  StaffRole,
} from '../types/clinic';
import {
  SECURITY_OPERATIONS_DISCLOSURE,
  assertAdminSecurityAccess,
  createSecurityIncident,
  transitionSecurityIncidentStatus,
  addSecurityIncidentInvestigationNote,
  createStaffAccessReviewCycle,
  recordStaffAccessReviewDecision,
  finalizeStaffAccessReviewCycle,
  computeSecurityDashboardSummary,
} from '../lib/securityOperations';

export const SecurityOperationsPage: React.FC = () => {
  const {
    securityEvents,
    suspiciousDetections,
    securityIncidents,
    staffAccessReviews,
    staff,
    branches,
    clinicSettings,
    formatDateTime,
    logSecurityEvent,
    createNewSecurityIncident,
    updateSecurityIncidentStatus,
    addSecurityIncidentNote,
    initStaffAccessReview,
    updateStaffAccessReviewItem,
    finalizeAccessReviewCycle,
  } = useData();

  const { currentUser, logout } = useAuth();
  const { t } = useLanguage();

  const isAdmin = currentUser?.role === 'Admin';
  const actorContext = {
    uid: currentUser?.id || 'staff-unknown',
    name: currentUser?.name || 'Staff Member',
    role: currentUser?.role || 'Receptionist',
    status: currentUser?.status || 'active',
    branchId: currentUser?.branchId || 'branch-main',
  };

  // Active Tab
  const [activeTab, setActiveTab] = useState<'dashboard' | 'events' | 'detections' | 'incidents' | 'reviews' | 'account'>('dashboard');

  // Branch filter
  const [branchScope, setBranchScope] = useState<string>('all');

  // Feedback & Message state
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Search & Filter for events
  const [eventSearch, setEventSearch] = useState('');
  const [eventSeverityFilter, setEventSeverityFilter] = useState<string>('all');

  // Incidents modal/drawer state
  const [isNewIncidentOpen, setIsNewIncidentOpen] = useState(false);
  const [selectedIncident, setSelectedIncident] = useState<SecurityIncidentRecord | null>(null);
  const [newIncTitle, setNewIncTitle] = useState('');
  const [newIncCategory, setNewIncCategory] = useState<SecurityIncidentCategory>('Unauthorized Access Attempt');
  const [newIncSeverity, setNewIncSeverity] = useState<SecurityIncidentSeverity>('medium');
  const [newIncDesc, setNewIncDesc] = useState('');
  const [newIncBranch, setNewIncBranch] = useState(currentUser?.branchId || 'branch-main');

  // Incident detail state
  const [incidentStatusNote, setIncidentStatusNote] = useState('');
  const [targetIncidentStatus, setTargetIncidentStatus] = useState<SecurityIncidentStatus>('Investigating');
  const [investigationNoteInput, setInvestigationNoteInput] = useState('');

  // Access review state
  const [isNewReviewOpen, setIsNewReviewOpen] = useState(false);
  const [newReviewPeriod, setNewReviewPeriod] = useState('Q2-2026');
  const [selectedReviewCycle, setSelectedReviewCycle] = useState<StaffAccessReviewCycleRecord | null>(null);

  // Dashboard Summary calculation
  const dashboardSummary = useMemo(() => {
    return computeSecurityDashboardSummary(
      branchScope,
      securityEvents,
      suspiciousDetections,
      securityIncidents,
      staffAccessReviews
    );
  }, [branchScope, securityEvents, suspiciousDetections, securityIncidents, staffAccessReviews]);

  // Filtered security events
  const filteredEvents = useMemo(() => {
    return securityEvents.filter((ev: SecurityEventRecord) => {
      if (branchScope !== 'all' && ev.branchId && ev.branchId !== branchScope) return false;
      if (eventSeverityFilter !== 'all' && ev.severity !== eventSeverityFilter) return false;
      if (eventSearch.trim()) {
        const q = eventSearch.toLowerCase();
        const matchDesc = ev.safeDescription.toLowerCase().includes(q);
        const matchCode = ev.eventCode.toLowerCase().includes(q);
        const matchActor = ev.actorName.toLowerCase().includes(q);
        const matchMod = ev.sourceModule.toLowerCase().includes(q);
        if (!matchDesc && !matchCode && !matchActor && !matchMod) return false;
      }
      return true;
    });
  }, [securityEvents, branchScope, eventSeverityFilter, eventSearch]);

  // Create Incident Submit
  const handleCreateIncidentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      setFeedbackMsg({ type: 'error', text: 'Access denied: only Admin users can create security incidents.' });
      return;
    }
    if (!newIncTitle.trim() || !newIncDesc.trim()) {
      setFeedbackMsg({ type: 'error', text: 'Incident title and description are required.' });
      return;
    }

    setIsSubmitting(true);
    setFeedbackMsg(null);
    try {
      await createNewSecurityIncident({
        title: newIncTitle.trim(),
        category: newIncCategory,
        severity: newIncSeverity,
        branchId: newIncBranch,
        description: newIncDesc.trim(),
      }, actorContext);

      setFeedbackMsg({ type: 'success', text: 'Security incident created successfully and logged in audit history.' });
      setIsNewIncidentOpen(false);
      setNewIncTitle('');
      setNewIncDesc('');
    } catch (err: any) {
      setFeedbackMsg({ type: 'error', text: err?.message || 'Failed to create security incident.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Status transition handler
  const handleTransitionStatus = async (incidentId: string) => {
    if (!isAdmin) return;
    setIsSubmitting(true);
    try {
      const updated = await updateSecurityIncidentStatus(
        incidentId,
        targetIncidentStatus,
        actorContext,
        incidentStatusNote.trim() || undefined
      );
      setSelectedIncident(updated);
      setIncidentStatusNote('');
      setFeedbackMsg({ type: 'success', text: `Incident status updated to ${targetIncidentStatus}.` });
    } catch (err: any) {
      setFeedbackMsg({ type: 'error', text: err?.message || 'Failed to update incident status.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Add investigation note
  const handleAddInvestigationNote = async (incidentId: string) => {
    if (!isAdmin) return;
    if (!investigationNoteInput.trim()) return;

    setIsSubmitting(true);
    try {
      const updated = await addSecurityIncidentNote(
        incidentId,
        actorContext,
        investigationNoteInput.trim()
      );
      setSelectedIncident(updated);
      setInvestigationNoteInput('');
      setFeedbackMsg({ type: 'success', text: 'Confidential investigation note added successfully.' });
    } catch (err: any) {
      setFeedbackMsg({ type: 'error', text: err?.message || 'Failed to add note.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Create Access Review Cycle
  const handleCreateAccessReview = async () => {
    if (!isAdmin) {
      setFeedbackMsg({ type: 'error', text: 'Access denied: Admin authorization required.' });
      return;
    }
    setIsSubmitting(true);
    try {
      const cycle = await initStaffAccessReview(staff, branchScope, newReviewPeriod, actorContext);
      setSelectedReviewCycle(cycle);
      setIsNewReviewOpen(false);
      setFeedbackMsg({ type: 'success', text: `Staff access review cycle (${newReviewPeriod}) initiated successfully.` });
    } catch (err: any) {
      setFeedbackMsg({ type: 'error', text: err?.message || 'Failed to initialize review cycle.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Update Access Review Item Decision
  const handleReviewDecision = async (cycleId: string, staffUid: string, decision: StaffAccessReviewStatus, notes?: string) => {
    if (!isAdmin) return;
    try {
      const updated = await updateStaffAccessReviewItem(
        cycleId,
        staffUid,
        decision,
        actorContext,
        notes
      );
      setSelectedReviewCycle(updated);
      setFeedbackMsg({ type: 'success', text: `Access decision updated for staff member.` });
    } catch (err: any) {
      setFeedbackMsg({ type: 'error', text: err?.message || 'Failed to update review decision.' });
    }
  };

  const getSeverityBadge = (sev: string) => {
    switch (sev) {
      case 'critical':
        return <span className="px-2 py-0.5 text-[11px] font-bold bg-rose-100 text-rose-800 rounded-full border border-rose-200">Critical</span>;
      case 'high':
        return <span className="px-2 py-0.5 text-[11px] font-bold bg-orange-100 text-orange-800 rounded-full border border-orange-200">High</span>;
      case 'medium':
        return <span className="px-2 py-0.5 text-[11px] font-bold bg-amber-100 text-amber-800 rounded-full border border-amber-200">Medium</span>;
      case 'low':
        return <span className="px-2 py-0.5 text-[11px] font-bold bg-blue-100 text-blue-800 rounded-full border border-blue-200">Low</span>;
      default:
        return <span className="px-2 py-0.5 text-[11px] font-bold bg-slate-100 text-slate-700 rounded-full border border-slate-200">Info</span>;
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-rose-50 text-rose-700 rounded-xl border border-rose-200 shadow-sm">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Security Operations & Incident Management
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Real-time security event monitoring, suspicious activity detection, incident triage, and periodic access reviews.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {branches && branches.length > 1 && (
            <select
              value={branchScope}
              onChange={(e) => setBranchScope(e.target.value)}
              className="px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg text-sm bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500"
            >
              <option value="all">All Branches (Clinic-wide)</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}

          {isAdmin && activeTab === 'incidents' && (
            <button
              onClick={() => setIsNewIncidentOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-medium text-sm transition-colors shadow-sm"
            >
              <Plus className="w-4 h-4" /> Log Security Incident
            </button>
          )}

          {isAdmin && activeTab === 'reviews' && (
            <button
              onClick={() => setIsNewReviewOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium text-sm transition-colors shadow-sm"
            >
              <UserCheck className="w-4 h-4" /> Initiate Access Review Cycle
            </button>
          )}
        </div>
      </div>

      {/* Feedback alert */}
      {feedbackMsg && (
        <div
          className={`p-4 rounded-xl flex items-center justify-between text-sm shadow-sm ${
            feedbackMsg.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900'
              : 'bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackMsg.type === 'success' ? <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" /> : <XCircle className="w-5 h-5 text-rose-600 shrink-0" />}
            <span>{feedbackMsg.text}</span>
          </div>
          <button onClick={() => setFeedbackMsg(null)} className="text-xs font-bold underline opacity-80 hover:opacity-100">
            Dismiss
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
        <button
          onClick={() => setActiveTab('dashboard')}
          className={`px-4 py-3 font-semibold text-sm border-b-2 whitespace-nowrap transition-colors flex items-center gap-2 ${
            activeTab === 'dashboard'
              ? 'border-rose-600 text-rose-600 dark:text-rose-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
          }`}
        >
          <Activity className="w-4 h-4" /> Security Dashboard
        </button>
        <button
          onClick={() => setActiveTab('events')}
          className={`px-4 py-3 font-semibold text-sm border-b-2 whitespace-nowrap transition-colors flex items-center gap-2 ${
            activeTab === 'events'
              ? 'border-rose-600 text-rose-600 dark:text-rose-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
          }`}
        >
          <FileText className="w-4 h-4" /> Security Event Stream ({securityEvents.length})
        </button>
        <button
          onClick={() => setActiveTab('detections')}
          className={`px-4 py-3 font-semibold text-sm border-b-2 whitespace-nowrap transition-colors flex items-center gap-2 ${
            activeTab === 'detections'
              ? 'border-rose-600 text-rose-600 dark:text-rose-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
          }`}
        >
          <AlertTriangle className="w-4 h-4" /> Suspicious Detections ({suspiciousDetections.length})
        </button>
        <button
          onClick={() => setActiveTab('incidents')}
          className={`px-4 py-3 font-semibold text-sm border-b-2 whitespace-nowrap transition-colors flex items-center gap-2 ${
            activeTab === 'incidents'
              ? 'border-rose-600 text-rose-600 dark:text-rose-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
          }`}
        >
          <AlertOctagon className="w-4 h-4" /> Incident Management ({securityIncidents.length})
        </button>
        <button
          onClick={() => setActiveTab('reviews')}
          className={`px-4 py-3 font-semibold text-sm border-b-2 whitespace-nowrap transition-colors flex items-center gap-2 ${
            activeTab === 'reviews'
              ? 'border-rose-600 text-rose-600 dark:text-rose-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
          }`}
        >
          <UserCheck className="w-4 h-4" /> Staff Access Reviews ({staffAccessReviews.length})
        </button>
        <button
          onClick={() => setActiveTab('account')}
          className={`px-4 py-3 font-semibold text-sm border-b-2 whitespace-nowrap transition-colors flex items-center gap-2 ${
            activeTab === 'account'
              ? 'border-rose-600 text-rose-600 dark:text-rose-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
          }`}
        >
          <Lock className="w-4 h-4" /> Account & Session Security
        </button>
      </div>

      {/* Tab 1: Dashboard */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          {/* Summary Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total Security Events</div>
              <div className="text-3xl font-bold text-slate-900 dark:text-white">{dashboardSummary.totalEventsCount}</div>
              <div className="text-xs text-slate-500">Filtered by branch scope</div>
            </div>
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
              <div className="text-xs font-semibold text-rose-600 uppercase tracking-wider">Open Incidents</div>
              <div className="text-3xl font-bold text-rose-600">{dashboardSummary.openIncidentsCount}</div>
              <div className="text-xs text-slate-500">Requires triage & containment</div>
            </div>
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
              <div className="text-xs font-semibold text-amber-600 uppercase tracking-wider">Active Detections</div>
              <div className="text-3xl font-bold text-amber-600">{dashboardSummary.activeSuspiciousDetectionsCount}</div>
              <div className="text-xs text-slate-500">Threshold rule violations</div>
            </div>
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
              <div className="text-xs font-semibold text-indigo-600 uppercase tracking-wider">Pending Access Reviews</div>
              <div className="text-3xl font-bold text-indigo-600">{dashboardSummary.pendingAccessReviewsCount}</div>
              <div className="text-xs text-slate-500">Periodic privilege verification</div>
            </div>
          </div>

          {/* Security Severity breakdown & Disclosure banner */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Activity className="w-5 h-5 text-rose-600" /> Events by Severity & Recent Denials
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl text-center">
                  <div className="text-xs text-slate-500 uppercase">Info</div>
                  <div className="text-xl font-bold text-slate-800 dark:text-slate-200">{dashboardSummary.eventsBySeverity.info}</div>
                </div>
                <div className="p-3 bg-blue-50 dark:bg-blue-950/40 rounded-xl text-center">
                  <div className="text-xs text-blue-600 uppercase">Low</div>
                  <div className="text-xl font-bold text-blue-700">{dashboardSummary.eventsBySeverity.low}</div>
                </div>
                <div className="p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl text-center">
                  <div className="text-xs text-amber-600 uppercase">Medium</div>
                  <div className="text-xl font-bold text-amber-700">{dashboardSummary.eventsBySeverity.medium}</div>
                </div>
                <div className="p-3 bg-orange-50 dark:bg-orange-950/40 rounded-xl text-center">
                  <div className="text-xs text-orange-600 uppercase">High</div>
                  <div className="text-xl font-bold text-orange-700">{dashboardSummary.eventsBySeverity.high}</div>
                </div>
                <div className="p-3 bg-rose-50 dark:bg-rose-950/40 rounded-xl text-center">
                  <div className="text-xs text-rose-600 uppercase">Critical</div>
                  <div className="text-xl font-bold text-rose-700">{dashboardSummary.eventsBySeverity.critical}</div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-xl">
                  <span className="text-slate-600 dark:text-slate-300">Failed / Denied Actions</span>
                  <span className="font-bold text-rose-600">{dashboardSummary.recentFailedOrDeniedCount}</span>
                </div>
                <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-xl">
                  <span className="text-slate-600 dark:text-slate-300">Permission / Role Changes</span>
                  <span className="font-bold text-indigo-600">{dashboardSummary.recentPermissionChangesCount}</span>
                </div>
              </div>
            </div>

            {/* Architecture Disclosure */}
            <div className="bg-slate-900 text-slate-200 p-6 rounded-2xl border border-slate-800 shadow-sm space-y-4">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" /> Trust & Visibility Notice
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                {SECURITY_OPERATIONS_DISCLOSURE.clientVisibilityBoundary}
              </p>
              <div className="text-xs text-slate-300 leading-relaxed pt-2 border-t border-slate-800">
                {SECURITY_OPERATIONS_DISCLOSURE.immutabilityGuarantee}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Security Event Stream */}
      {activeTab === 'events' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row gap-3 items-center justify-between">
            <div className="relative flex-1 w-full sm:w-auto">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                placeholder="Search event description, actor, or code..."
                value={eventSearch}
                onChange={(e) => setEventSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 border border-slate-200 dark:border-slate-700 rounded-lg text-sm bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>
            <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
              <select
                value={eventSeverityFilter}
                onChange={(e) => setEventSeverityFilter(e.target.value)}
                className="px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg text-sm bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none"
              >
                <option value="all">All Severities</option>
                <option value="info">Info</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Event Code & Type</th>
                    <th className="px-4 py-3">Severity</th>
                    <th className="px-4 py-3">Actor / Module</th>
                    <th className="px-4 py-3">Safe Description</th>
                    <th className="px-4 py-3">Outcome</th>
                    <th className="px-4 py-3 text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredEvents.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                        No security events match the current filter criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredEvents.map((ev: SecurityEventRecord) => (
                      <tr key={ev.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="px-4 py-3 font-mono">
                          <div className="font-bold text-rose-700 dark:text-rose-400">{ev.eventCode}</div>
                          <div className="text-xs text-slate-500">{ev.eventType}</div>
                        </td>
                        <td className="px-4 py-3">{getSeverityBadge(ev.severity)}</td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900 dark:text-white">{ev.actorName}</div>
                          <div className="text-xs text-slate-500">Module: {ev.sourceModule}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300 max-w-xs truncate" title={ev.safeDescription}>
                          {ev.safeDescription}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                              ev.outcome === 'Success'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                                : ev.outcome === 'Denied' || ev.outcome === 'Failed'
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                            }`}
                          >
                            {ev.outcome}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right text-xs text-slate-500">
                          {formatDateTime(ev.timestamp)}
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

      {/* Tab 3: Suspicious Activity Detections */}
      {activeTab === 'detections' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 font-bold text-sm text-slate-800 dark:text-slate-200">
              Active Suspicious Activity Rule Detections ({suspiciousDetections.length})
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {suspiciousDetections.length === 0 ? (
                <div className="p-8 text-center text-slate-500 text-sm">
                  No suspicious thresholds violated currently. System activity normal.
                </div>
              ) : (
                suspiciousDetections.map((det: SuspiciousActivityDetection) => (
                  <div key={det.id} className="p-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-xs text-rose-600">{det.detectionCode}</span>
                        {getSeverityBadge(det.severity)}
                        <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {det.status}
                        </span>
                      </div>
                      <div className="font-semibold text-slate-900 dark:text-white text-sm">{det.ruleName}</div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">{det.reason}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs text-slate-400 font-mono">
                        {formatDateTime(det.triggeredAt)}
                      </span>
                      {isAdmin && (
                        <button
                          onClick={() => {
                            setNewIncTitle(`Incident from Detection: ${det.ruleName}`);
                            setNewIncDesc(det.reason);
                            setNewIncSeverity(det.severity === 'info' ? 'low' : det.severity);
                            setIsNewIncidentOpen(true);
                          }}
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-medium"
                        >
                          Escalate to Incident
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Security Incidents */}
      {activeTab === 'incidents' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Incident List */}
            <div className="md:col-span-1 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 font-bold text-sm">
                Security Incidents ({securityIncidents.length})
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 overflow-y-auto max-h-[600px]">
                {securityIncidents.length === 0 ? (
                  <div className="p-6 text-center text-slate-500 text-xs">No incidents recorded.</div>
                ) : (
                  securityIncidents.map((inc: SecurityIncidentRecord) => (
                    <button
                      type="button"
                      key={inc.id}
                      onClick={() => setSelectedIncident(inc)}
                      className={`w-full text-left p-4 cursor-pointer transition-colors space-y-1.5 ${
                        selectedIncident?.id === inc.id
                          ? 'bg-rose-50/80 dark:bg-rose-950/40 border-l-4 border-rose-600'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="font-bold text-rose-700 dark:text-rose-400">{inc.incidentCode}</span>
                        <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                          inc.status === 'Resolved' || inc.status === 'Closed'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                        }`}>
                          {inc.status}
                        </span>
                      </div>
                      <div className="font-semibold text-slate-900 dark:text-white text-sm truncate">{inc.title}</div>
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>{inc.category}</span>
                        {getSeverityBadge(inc.severity)}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* Incident Detail / Triage Workspace */}
            <div className="md:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-6">
              {!selectedIncident ? (
                <div className="py-20 text-center text-slate-400">
                  <AlertOctagon className="w-12 h-12 mx-auto text-slate-300 mb-3" />
                  <p className="font-medium text-slate-700 dark:text-slate-300">Select an incident to view investigation details & triage</p>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="flex items-center justify-between border-b pb-4 border-slate-200 dark:border-slate-800">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-rose-600">{selectedIncident.incidentCode}</span>
                        {getSeverityBadge(selectedIncident.severity)}
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200">
                          Status: {selectedIncident.status}
                        </span>
                      </div>
                      <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-1">{selectedIncident.title}</h2>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                    <div><span className="text-slate-400">Category:</span> {selectedIncident.category}</div>
                    <div><span className="text-slate-400">Reported By:</span> {selectedIncident.reportedByName}</div>
                    <div><span className="text-slate-400">Assigned Owner:</span> {selectedIncident.assignedOwnerName}</div>
                    <div><span className="text-slate-400">Created At:</span> {formatDateTime(selectedIncident.createdAt)}</div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">Description</div>
                    <p className="text-sm text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-lg">
                      {selectedIncident.description}
                    </p>
                  </div>

                  {/* Status Transition Control */}
                  {isAdmin && (
                    <div className="p-4 bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900 rounded-xl space-y-3">
                      <div className="text-xs font-bold text-rose-900 dark:text-rose-300 uppercase">Update Incident Status & Containment</div>
                      <div className="flex flex-col sm:flex-row gap-3">
                        <select
                          value={targetIncidentStatus}
                          onChange={(e) => setTargetIncidentStatus(e.target.value as SecurityIncidentStatus)}
                          className="px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg text-sm bg-white dark:bg-slate-800"
                        >
                          <option value="Open">Open</option>
                          <option value="Investigating">Investigating</option>
                          <option value="Contained">Contained</option>
                          <option value="Resolved">Resolved</option>
                          <option value="Closed">Closed</option>
                        </select>
                        <input
                          type="text"
                          placeholder="Optional status note / action summary..."
                          value={incidentStatusNote}
                          onChange={(e) => setIncidentStatusNote(e.target.value)}
                          className="flex-1 px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg text-sm bg-white dark:bg-slate-800"
                        />
                        <button
                          onClick={() => handleTransitionStatus(selectedIncident.id)}
                          disabled={isSubmitting}
                          className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-sm font-semibold"
                        >
                          Update Status
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Investigation Notes (Admin only) */}
                  <div className="space-y-3">
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">Confidential Investigation Notes</div>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {selectedIncident.investigationNotes.length === 0 ? (
                        <div className="text-xs text-slate-400 italic">No internal notes added yet.</div>
                      ) : (
                        selectedIncident.investigationNotes.map((note) => (
                          <div key={note.id} className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl text-xs space-y-1">
                            <div className="flex items-center justify-between text-slate-500">
                              <span className="font-semibold text-slate-800 dark:text-slate-200">{note.authorName}</span>
                              <span className="font-mono">{formatDateTime(note.createdAt)}</span>
                            </div>
                            <p className="text-slate-700 dark:text-slate-300">{note.note}</p>
                          </div>
                        ))
                      )}
                    </div>

                    {isAdmin && (
                      <div className="flex gap-2 pt-2">
                        <input
                          type="text"
                          placeholder="Add internal investigation note..."
                          value={investigationNoteInput}
                          onChange={(e) => setInvestigationNoteInput(e.target.value)}
                          className="flex-1 px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg text-sm bg-white dark:bg-slate-800"
                        />
                        <button
                          onClick={() => handleAddInvestigationNote(selectedIncident.id)}
                          disabled={isSubmitting || !investigationNoteInput.trim()}
                          className="px-4 py-2 bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 text-white rounded-lg text-sm font-semibold"
                        >
                          Add Note
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: Staff Access Reviews */}
      {activeTab === 'reviews' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 font-bold text-sm">
                Access Review Cycles ({staffAccessReviews.length})
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 overflow-y-auto max-h-[500px]">
                {staffAccessReviews.length === 0 ? (
                  <div className="p-6 text-center text-slate-500 text-xs">No review cycles initiated.</div>
                ) : (
                  staffAccessReviews.map((cycle: StaffAccessReviewCycleRecord) => (
                    <button
                      type="button"
                      key={cycle.id}
                      onClick={() => setSelectedReviewCycle(cycle)}
                      className={`w-full text-left p-4 cursor-pointer transition-colors space-y-1.5 ${
                        selectedReviewCycle?.id === cycle.id
                          ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-l-4 border-indigo-600'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="font-bold text-indigo-700 dark:text-indigo-400">{cycle.cycleCode}</span>
                        <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                          cycle.status === 'Completed' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {cycle.status}
                        </span>
                      </div>
                      <div className="font-semibold text-slate-900 dark:text-white text-sm">{cycle.title}</div>
                      <div className="text-xs text-slate-500">
                        Staff Reviewed: {cycle.reviewedCount} / {cycle.totalStaffCount}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="md:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-6">
              {!selectedReviewCycle ? (
                <div className="py-20 text-center text-slate-400">
                  <UserCheck className="w-12 h-12 mx-auto text-slate-300 mb-3" />
                  <p className="font-medium text-slate-700 dark:text-slate-300">Select an access review cycle to verify staff privileges</p>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="flex items-center justify-between border-b pb-4 border-slate-200 dark:border-slate-800">
                    <div>
                      <h2 className="text-xl font-bold text-slate-900 dark:text-white">{selectedReviewCycle.title}</h2>
                      <p className="text-xs text-slate-500">Period: {selectedReviewCycle.period} · Branch Scope: {selectedReviewCycle.branchId}</p>
                    </div>
                    {isAdmin && selectedReviewCycle.status !== 'Completed' && (
                      <button
                        onClick={() => {
                          const finalized = finalizeAccessReviewCycle(selectedReviewCycle, actorContext);
                          setSelectedReviewCycle(finalized);
                          setFeedbackMsg({ type: 'success', text: 'Access review cycle finalized and locked.' });
                        }}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold"
                      >
                        Finalize Review Cycle
                      </button>
                    )}
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 uppercase">
                        <tr>
                          <th className="px-3 py-2">Staff Member</th>
                          <th className="px-3 py-2">Role & Branch</th>
                          <th className="px-3 py-2">Access Decision</th>
                          <th className="px-3 py-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                        {selectedReviewCycle.items.map((item) => (
                          <tr key={item.staffId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <td className="px-3 py-2.5">
                              <div className="font-semibold text-slate-900 dark:text-white">{item.staffName}</div>
                              <div className="text-slate-500">{item.email}</div>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="font-bold text-indigo-600">{item.role}</div>
                              <div className="text-slate-500 font-mono">Branch: {item.branchId}</div>
                            </td>
                            <td className="px-3 py-2.5">
                              <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                item.reviewDecision === 'Confirmed'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                                  : item.reviewDecision === 'Change Required'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                                  : 'bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                              }`}>
                                {item.reviewDecision}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              {isAdmin && selectedReviewCycle.status !== 'Completed' && (
                                <select
                                  value={item.reviewDecision}
                                  onChange={(e) => handleReviewDecision(selectedReviewCycle.id, item.staffUid, e.target.value as StaffAccessReviewStatus)}
                                  className="px-2 py-1 border border-slate-200 dark:border-slate-700 rounded text-xs bg-white dark:bg-slate-800"
                                >
                                  <option value="Confirmed">Confirmed</option>
                                  <option value="Change Required">Change Required</option>
                                  <option value="Suspended / Pending Admin Action">Suspended / Pending Action</option>
                                </select>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 6: Account & Session Security */}
      {activeTab === 'account' && (
        <div className="max-w-2xl bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div className="flex items-center gap-3 border-b pb-4 border-slate-200 dark:border-slate-800">
            <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 rounded-xl">
              <Lock className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Active Session & Account Security</h2>
              <p className="text-xs text-slate-500">Manage local sign-out and verify current authentication session boundaries.</p>
            </div>
          </div>

          <div className="space-y-4 text-sm">
            <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Logged-in User:</span>
                <span className="font-semibold text-slate-900 dark:text-white">{currentUser?.name || 'Staff User'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Assigned Role:</span>
                <span className="font-bold text-indigo-600">{currentUser?.role || 'Staff'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Branch Context:</span>
                <span className="font-mono text-slate-800 dark:text-slate-200">{currentUser?.branchId || 'main'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Session Status:</span>
                <span className="font-bold text-emerald-600">Active & Authenticated</span>
              </div>
            </div>

            <div className="p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl text-xs text-amber-900 dark:text-amber-300 space-y-1">
              <div className="font-bold">Security Notice:</div>
              <div>{SECURITY_OPERATIONS_DISCLOSURE.sessionNotice}</div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end">
              <button
                onClick={() => logout()}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-medium text-sm transition-colors shadow-sm"
              >
                <LogOut className="w-4 h-4" /> Secure Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Incident Modal */}
      {isNewIncidentOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b pb-3 border-slate-200 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Log Security Incident</h2>
              <button onClick={() => setIsNewIncidentOpen(false)} className="text-slate-400 hover:text-slate-600 text-lg font-bold">✕</button>
            </div>
            <form onSubmit={handleCreateIncidentSubmit} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Incident Title *</label>
                <input
                  type="text"
                  placeholder="e.g. Unauthorized permission escalation attempt"
                  value={newIncTitle}
                  onChange={(e) => setNewIncTitle(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Category *</label>
                  <select
                    value={newIncCategory}
                    onChange={(e) => setNewIncCategory(e.target.value as SecurityIncidentCategory)}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                  >
                    <option value="Unauthorized Access Attempt">Unauthorized Access Attempt</option>
                    <option value="Credential / Authentication Abuse">Credential / Authentication Abuse</option>
                    <option value="Privilege Escalation">Privilege Escalation</option>
                    <option value="Data Privacy / PII Concern">Data Privacy / PII Concern</option>
                    <option value="Malware / System Tampering">Malware / System Tampering</option>
                    <option value="Policy Violation">Policy Violation</option>
                    <option value="Other Incident">Other Incident</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Severity *</label>
                  <select
                    value={newIncSeverity}
                    onChange={(e) => setNewIncSeverity(e.target.value as SecurityIncidentSeverity)}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Branch Scope</label>
                <select
                  value={newIncBranch}
                  onChange={(e) => setNewIncBranch(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Detailed Description *</label>
                <textarea
                  rows={3}
                  placeholder="Describe incident observation (no PII or raw secrets)..."
                  value={newIncDesc}
                  onChange={(e) => setNewIncDesc(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setIsNewIncidentOpen(false)} className="px-4 py-2 text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg">Cancel</button>
                <button type="submit" disabled={isSubmitting} className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold">Log Incident</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Review Cycle Modal */}
      {isNewReviewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b pb-3 border-slate-200 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Initiate Periodic Access Review</h2>
              <button onClick={() => setIsNewReviewOpen(false)} className="text-slate-400 hover:text-slate-600 text-lg font-bold">✕</button>
            </div>
            <div className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Review Period Code</label>
                <input
                  type="text"
                  value={newReviewPeriod}
                  onChange={(e) => setNewReviewPeriod(e.target.value)}
                  placeholder="e.g. Q2-2026"
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                />
              </div>
              <p className="text-xs text-slate-500">
                Snapshots active staff accounts under branch scope "{branchScope}" for privilege verification.
              </p>
              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button onClick={() => setIsNewReviewOpen(false)} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
                <button onClick={handleCreateAccessReview} disabled={isSubmitting} className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold">Start Review Cycle</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
