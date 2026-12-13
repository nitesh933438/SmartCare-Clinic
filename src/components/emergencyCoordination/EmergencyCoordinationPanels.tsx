import React, { useState, useMemo } from 'react';
import { useEmergencyCoordination } from '../../context/EmergencyCoordinationContext';
import { useData } from '../../context/DataContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  EmergencyResponseEventRecord,
  EmergencyResponseTeamMember,
  EmergencyResponseTimelineEntry,
  EmergencyPostIncidentReviewRecord,
  EmergencyEventCategory,
  EmergencyEventSeverity,
  EmergencyEscalationLevel,
  EmergencyTeamRole,
  EmergencyTeamMemberStatus,
  EmergencyTimelineEntryType,
  EmergencyReviewRecommendation,
} from '../../types/clinic';
import { EMERGENCY_COORDINATION_DISCLOSURES } from '../../lib/emergencyCoordination';
import {
  AlertOctagon,
  Flame,
  ShieldAlert,
  Users,
  Activity,
  CheckCircle2,
  Clock,
  ArrowRightLeft,
  FileText,
  AlertTriangle,
  AlertCircle,
  Download,
  PlusCircle,
  Stethoscope,
  Heart,
  Truck,
  Package,
  Check,
  Send,
  Eye,
  Lock,
} from 'lucide-react';

export const EmergencyCoordinationPanels: React.FC = () => {
  const { t } = useLanguage();
  const {
    emergencyEvents,
    emergencyTimelines,
    emergencyReviews,
    activeActor,
    dashboardMetrics,
    resourceReadiness,
    permissions,
    registerEmergencyEventAction,
    acknowledgeEmergencyEventAction,
    assignResponseTeamMemberAction,
    updateTeamMemberStatusAction,
    appendEmergencyTimelineEntryAction,
    escalateEmergencyEventAction,
    stabilizeEmergencyEventAction,
    transferEmergencyEventAction,
    closeEmergencyEventAction,
    createPostIncidentReviewAction,
    submitPostIncidentReviewAction,
    approvePostIncidentReviewAction,
    verifyAndClosePostIncidentReviewAction,
    updateReviewRecommendationStatusAction,
    exportEmergencyCoordinationZeroPiiCsvAction,
  } = useEmergencyCoordination();

  const { staff, activeBranchId, patients } = useData();

  const [activeTab, setActiveTab] = useState<'overview' | 'active_console' | 'directory' | 'resources' | 'reviews'>('overview');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [filterSeverity, setFilterSeverity] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [actionNotice, setActionNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Modal / Form States
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [regCategory, setRegCategory] = useState<EmergencyEventCategory>('Code Blue - Cardiac/Respiratory Arrest');
  const [regSeverity, setRegSeverity] = useState<EmergencyEventSeverity>('Critical');
  const [regDepartment, setRegDepartment] = useState('Emergency & Triage');
  const [regLocation, setRegLocation] = useState('');
  const [regSummary, setRegSummary] = useState('');
  const [regIsPatient, setRegIsPatient] = useState(true);
  const [regPatientId, setRegPatientId] = useState('');
  const [regLinkedCartCode, setRegLinkedCartCode] = useState('');

  // Active Console Action States
  const [newTimelineType, setNewTimelineType] = useState<EmergencyTimelineEntryType>('Clinical Action');
  const [newTimelineDesc, setNewTimelineDesc] = useState('');
  const [isCorrection, setIsCorrection] = useState(false);
  const [correctionRefId, setCorrectionRefId] = useState('');

  const [assignStaffUid, setAssignStaffUid] = useState('');
  const [assignRole, setAssignRole] = useState<EmergencyTeamRole>('Compressor / CPR');
  const [assignNotes, setAssignNotes] = useState('');

  const [escalateLevel, setEscalateLevel] = useState<EmergencyEscalationLevel>('Level 2 - Branch-wide Team');
  const [escalateReason, setEscalateReason] = useState('');

  const [stabilizeNotes, setStabilizeNotes] = useState('');
  const [transferDest, setTransferDest] = useState('');
  const [transferReqId, setTransferReqId] = useState('');
  const [transferNotes, setTransferNotes] = useState('');
  const [closeNotes, setCloseNotes] = useState('');

  // PIR Form State
  const [showPirModal, setShowPirModal] = useState(false);
  const [pirEventSummary, setPirEventSummary] = useState('');
  const [pirTimelineNotes, setPirTimelineNotes] = useState('');
  const [pirResourceNotes, setPirResourceNotes] = useState('');
  const [pirCommNotes, setPirCommNotes] = useState('');
  const [pirContributingFactors, setPirContributingFactors] = useState('');
  const [pirLessonsLearned, setPirLessonsLearned] = useState('');
  const [pirRecText, setPirRecText] = useState('');
  const [pirRecType, setPirRecType] = useState<EmergencyReviewRecommendation['actionType']>('Staff Training');
  const [pirRecOwnerUid, setPirRecOwnerUid] = useState('');
  const [pirRecDueDate, setPirRecDueDate] = useState('');

  // Selected event
  const selectedEvent = useMemo(() => {
    if (selectedEventId) {
      return emergencyEvents.find((e) => e.id === selectedEventId) || null;
    }
    // Default to the first active/reported event, or first event
    const active = emergencyEvents.find((e) => ['Reported', 'Acknowledged', 'Active'].includes(e.status));
    return active || emergencyEvents[0] || null;
  }, [selectedEventId, emergencyEvents]);

  // Timelines for selected event
  const eventTimelines = useMemo(() => {
    if (!selectedEvent) return [];
    return emergencyTimelines
      .filter((t) => t.eventId === selectedEvent.id)
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  }, [selectedEvent, emergencyTimelines]);

  // Reviews for selected event
  const eventReview = useMemo(() => {
    if (!selectedEvent) return null;
    return emergencyReviews.find((r) => r.eventId === selectedEvent.id) || null;
  }, [selectedEvent, emergencyReviews]);

  // Filtered Events Directory
  const filteredEvents = useMemo(() => {
    return emergencyEvents.filter((e) => {
      if (filterCategory !== 'ALL' && !e.category.includes(filterCategory)) return false;
      if (filterSeverity !== 'ALL' && e.severity !== filterSeverity) return false;
      if (filterStatus !== 'ALL' && e.status !== filterStatus) return false;
      if (searchTerm) {
        const match =
          e.eventCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
          e.location.toLowerCase().includes(searchTerm.toLowerCase()) ||
          e.department.toLowerCase().includes(searchTerm.toLowerCase()) ||
          e.summary.toLowerCase().includes(searchTerm.toLowerCase());
        if (!match) return false;
      }
      return true;
    });
  }, [emergencyEvents, filterCategory, filterSeverity, filterStatus, searchTerm]);

  // Handlers
  const handleRegisterEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionNotice(null);
    try {
      const selectedPatient = patients.find((p) => p.id === regPatientId);
      const res = await registerEmergencyEventAction({
        category: regCategory,
        severity: regSeverity,
        branchId: activeActor?.branchId || 'branch-main',
        department: regDepartment,
        location: regLocation,
        summary: regSummary,
        isPatientRelated: regIsPatient,
        patientId: regIsPatient && selectedPatient ? selectedPatient.id : undefined,
        patientName: regIsPatient && selectedPatient ? selectedPatient.name : undefined,
        patientPhone: regIsPatient && selectedPatient ? selectedPatient.phone : undefined,
        linkedCrashCartCode: regLinkedCartCode || undefined,
      });
      setSelectedEventId(res.id);
      setShowRegisterModal(false);
      setRegLocation('');
      setRegSummary('');
      setActionNotice({ type: 'success', message: `Emergency event ${res.eventCode} registered and alarm dispatched.` });
      setActiveTab('active_console');
    } catch (err: any) {
      setActionNotice({ type: 'error', message: err.message || 'Failed to register emergency event.' });
    }
  };

  const handleAcknowledge = async (eventId: string) => {
    setActionNotice(null);
    try {
      await acknowledgeEmergencyEventAction({
        eventId,
        acknowledgmentNotes: 'Physician / Team lead acknowledged alarm.',
      });
      setActionNotice({ type: 'success', message: 'Emergency event acknowledged.' });
    } catch (err: any) {
      setActionNotice({ type: 'error', message: err.message || 'Failed to acknowledge.' });
    }
  };

  const handleAddTimelineEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEvent) return;
    setActionNotice(null);
    try {
      await appendEmergencyTimelineEntryAction({
        eventId: selectedEvent.id,
        entryType: newTimelineType,
        description: newTimelineDesc,
        isCorrection,
        refEntryId: isCorrection ? correctionRefId : undefined,
      });
      setNewTimelineDesc('');
      setIsCorrection(false);
      setCorrectionRefId('');
      setActionNotice({ type: 'success', message: 'Timeline entry appended to permanent audit record.' });
    } catch (err: any) {
      setActionNotice({ type: 'error', message: err.message || 'Failed to append timeline entry.' });
    }
  };

  const handleAssignTeamMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEvent || !assignStaffUid) return;
    setActionNotice(null);
    try {
      const staffMember = staff.find((s) => s.id === assignStaffUid || s.uid === assignStaffUid);
      await assignResponseTeamMemberAction({
        eventId: selectedEvent.id,
        memberUid: assignStaffUid,
        memberName: staffMember?.name || 'Staff Member',
        memberRole: staffMember?.role || 'Nurse',
        assignedRole: assignRole,
        notes: assignNotes,
      });
      setAssignStaffUid('');
      setAssignNotes('');
      setActionNotice({ type: 'success', message: 'Team member assigned and role logged.' });
    } catch (err: any) {
      setActionNotice({ type: 'error', message: err.message || 'Failed to assign team member.' });
    }
  };

  const handleUpdateMemberStatus = async (memberUid: string, status: EmergencyTeamMemberStatus) => {
    if (!selectedEvent) return;
    setActionNotice(null);
    try {
      await updateTeamMemberStatusAction({
        eventId: selectedEvent.id,
        memberUid,
        newStatus: status,
      });
      setActionNotice({ type: 'success', message: `Team member status set to ${status}.` });
    } catch (err: any) {
      setActionNotice({ type: 'error', message: err.message || 'Failed to update status.' });
    }
  };

  const handleEscalate = async () => {
    if (!selectedEvent || !escalateReason) return;
    setActionNotice(null);
    try {
      await escalateEmergencyEventAction({
        eventId: selectedEvent.id,
        newLevel: escalateLevel,
        reason: escalateReason,
      });
      setEscalateReason('');
      setActionNotice({ type: 'success', message: `Emergency event escalated to ${escalateLevel}.` });
    } catch (err: any) {
      setActionNotice({ type: 'error', message: err.message || 'Failed to escalate.' });
    }
  };

  const handleStabilize = async () => {
    if (!selectedEvent) return;
    setActionNotice(null);
    try {
      await stabilizeEmergencyEventAction({
        eventId: selectedEvent.id,
        notes: stabilizeNotes || 'Clinical stabilization verified by team lead.',
      });
      setStabilizeNotes('');
      setActionNotice({ type: 'success', message: 'Emergency event marked as Stabilized.' });
    } catch (err: any) {
      setActionNotice({ type: 'error', message: err.message || 'Failed to mark stabilized.' });
    }
  };

  const handleTransfer = async () => {
    if (!selectedEvent || !transferDest) return;
    setActionNotice(null);
    try {
      await transferEmergencyEventAction({
        eventId: selectedEvent.id,
        destinationFacility: transferDest,
        linkedTransportRequestId: transferReqId || undefined,
        transferNotes,
      });
      setTransferDest('');
      setTransferNotes('');
      setTransferReqId('');
      setActionNotice({ type: 'success', message: 'Emergency event transferred to tertiary facility.' });
    } catch (err: any) {
      setActionNotice({ type: 'error', message: err.message || 'Failed to transfer.' });
    }
  };

  const handleCloseEvent = async () => {
    if (!selectedEvent || !closeNotes) return;
    setActionNotice(null);
    try {
      await closeEmergencyEventAction({
        eventId: selectedEvent.id,
        closureNotes: closeNotes,
      });
      setCloseNotes('');
      setActionNotice({ type: 'success', message: 'Emergency event closed.' });
    } catch (err: any) {
      setActionNotice({ type: 'error', message: err.message || 'Failed to close.' });
    }
  };

  const handleCreatePir = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEvent) return;
    setActionNotice(null);
    try {
      const owner = staff.find((s) => s.id === pirRecOwnerUid || s.uid === pirRecOwnerUid);
      const recs = pirRecText
        ? [
            {
              recommendation: pirRecText,
              actionType: pirRecType,
              assignedOwnerUid: pirRecOwnerUid || (activeActor?.uid ?? 'system-staff'),
              assignedOwnerName: owner?.name || activeActor?.name || 'Assigned Lead',
              dueDate: pirRecDueDate || new Date(Date.now() + 14 * 86400000).toISOString().substring(0, 10),
            },
          ]
        : [];

      await createPostIncidentReviewAction({
        eventId: selectedEvent.id,
        eventSummary: pirEventSummary || selectedEvent.summary,
        timelineReviewNotes: pirTimelineNotes || 'Timeline audited against telemetry/logs.',
        resourceAvailabilityNotes: pirResourceNotes || 'Crash cart and defibrillator available on scene.',
        communicationCoordinationNotes: pirCommNotes || 'Rapid response paging received promptly.',
        contributingOperationalFactors: pirContributingFactors || 'None identified.',
        lessonsLearned: pirLessonsLearned || 'Reinforce airway equipment check at pre-shift.',
        recommendations: recs,
      });
      setShowPirModal(false);
      setActionNotice({ type: 'success', message: 'Post-incident review draft created.' });
      setActiveTab('reviews');
    } catch (err: any) {
      setActionNotice({ type: 'error', message: err.message || 'Failed to create PIR.' });
    }
  };

  const handleExportCsv = async () => {
    try {
      const csv = await exportEmergencyCoordinationZeroPiiCsvAction();
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `emergency_coordination_report_${new Date().toISOString().substring(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setActionNotice({ type: 'success', message: 'Zero-PII compliance report exported.' });
    } catch (err: any) {
      setActionNotice({ type: 'error', message: 'Export failed: ' + err.message });
    }
  };

  if (!permissions.canView) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center max-w-2xl mx-auto my-12 shadow-sm">
        <Lock className="w-12 h-12 text-slate-400 mx-auto mb-4" />
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">Restricted Emergency Coordination</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
          Clinical emergency code events, team dispatch, and post-incident reviews are restricted to authorized clinical staff and administrators.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner & Header */}
      <div className="bg-gradient-to-r from-red-600 via-rose-600 to-amber-700 text-white rounded-2xl p-6 shadow-md">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Flame className="w-8 h-8 text-amber-200 animate-pulse" />
              <h1 className="text-2xl font-bold tracking-tight">Emergency Response Coordination & Code Events</h1>
            </div>
            <p className="text-rose-100 text-sm mt-1">
              Rapid clinical code response, multidisciplinary team mobilization, append-only timelines, and governance reviews.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {permissions.canRegister && (
              <button
                onClick={() => setShowRegisterModal(true)}
                className="bg-white text-red-700 hover:bg-red-50 font-semibold px-4 py-2.5 rounded-xl text-sm shadow-sm flex items-center gap-2 cursor-pointer transition"
              >
                <AlertOctagon className="w-4 h-4 text-red-600" />
                Trigger Code Alarm
              </button>
            )}
            {permissions.canExport && (
              <button
                onClick={handleExportCsv}
                className="bg-red-700/60 hover:bg-red-800 text-white border border-rose-300/40 px-3.5 py-2.5 rounded-xl text-sm flex items-center gap-2 cursor-pointer transition"
              >
                <Download className="w-4 h-4" />
                Zero-PII CSV
              </button>
            )}
          </div>
        </div>

        {/* Regulatory Governance Badge */}
        <div className="mt-4 pt-3 border-t border-rose-400/40 flex flex-wrap items-center gap-4 text-xs text-rose-100">
          <span className="flex items-center gap-1.5 font-medium">
            <ShieldAlert className="w-4 h-4 text-amber-300" />
            Human Clinician Mandate: AI does not diagnose patients or automate emergency severity
          </span>
          <span className="hidden md:inline">•</span>
          <span>Timeline Entries: Immutable & Append-Only with Correction Audits</span>
        </div>
      </div>

      {/* Action / Error Banner */}
      {actionNotice && (
        <div
          className={`p-4 rounded-xl text-sm flex items-center justify-between shadow-sm ${
            actionNotice.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800'
          }`}
        >
          <span>{actionNotice.message}</span>
          <button onClick={() => setActionNotice(null)} className="text-xs font-semibold underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Nav Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 gap-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('overview')}
          className={`pb-3 px-4 text-sm font-medium border-b-2 transition whitespace-nowrap cursor-pointer ${
            activeTab === 'overview'
              ? 'border-red-600 text-red-600 dark:text-red-400 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4" />
            Active Codes & Readiness ({dashboardMetrics.activeEvents})
          </div>
        </button>

        <button
          onClick={() => setActiveTab('active_console')}
          className={`pb-3 px-4 text-sm font-medium border-b-2 transition whitespace-nowrap cursor-pointer ${
            activeTab === 'active_console'
              ? 'border-red-600 text-red-600 dark:text-red-400 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          <div className="flex items-center gap-2">
            <Stethoscope className="w-4 h-4" />
            Response Console {selectedEvent ? `[${selectedEvent.eventCode}]` : ''}
          </div>
        </button>

        <button
          onClick={() => setActiveTab('directory')}
          className={`pb-3 px-4 text-sm font-medium border-b-2 transition whitespace-nowrap cursor-pointer ${
            activeTab === 'directory'
              ? 'border-red-600 text-red-600 dark:text-red-400 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4" />
            Events Directory ({emergencyEvents.length})
          </div>
        </button>

        <button
          onClick={() => setActiveTab('resources')}
          className={`pb-3 px-4 text-sm font-medium border-b-2 transition whitespace-nowrap cursor-pointer ${
            activeTab === 'resources'
              ? 'border-red-600 text-red-600 dark:text-red-400 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4" />
            Resource Readiness ({resourceReadiness.sealedReadyCartsCount} Carts Ready)
          </div>
        </button>

        <button
          onClick={() => setActiveTab('reviews')}
          className={`pb-3 px-4 text-sm font-medium border-b-2 transition whitespace-nowrap cursor-pointer ${
            activeTab === 'reviews'
              ? 'border-red-600 text-red-600 dark:text-red-400 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4" />
            Post-Incident Reviews ({emergencyReviews.length})
          </div>
        </button>
      </div>

      {/* TAB 1: OVERVIEW & ACTIVE CODES */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Key Metric Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Active Alarms</div>
              <div className="text-2xl font-black text-red-600 dark:text-red-400 mt-1">{dashboardMetrics.activeEvents}</div>
              <div className="text-xs text-slate-500 mt-1">{dashboardMetrics.awaitingAcknowledgment} awaiting acknowledgment</div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Code Blue (Arrest)</div>
              <div className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1">{dashboardMetrics.codeBlueCount}</div>
              <div className="text-xs text-slate-500 mt-1">{dashboardMetrics.criticalCount} Critical Severity</div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">ROSC / Stabilized</div>
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{dashboardMetrics.stabilizedEvents}</div>
              <div className="text-xs text-slate-500 mt-1">{dashboardMetrics.transferredEvents} transfers completed</div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">PIR Reviews Due</div>
              <div className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">{dashboardMetrics.pendingReviewsCount}</div>
              <div className="text-xs text-rose-500 font-medium mt-1">{dashboardMetrics.overdueRecommendationsCount} actions overdue</div>
            </div>
          </div>

          {/* Active Alarms List */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-4 flex items-center gap-2">
              <AlertOctagon className="w-5 h-5 text-red-600 animate-pulse" />
              Active Code Events Requiring Immediate Response
            </h2>

            {emergencyEvents.filter((e) => ['Reported', 'Acknowledged', 'Active'].includes(e.status)).length === 0 ? (
              <div className="text-center py-10 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">No active emergency alarms</p>
                <p className="text-xs text-slate-500 mt-1">All clinic branches operating in normal status.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {emergencyEvents
                  .filter((e) => ['Reported', 'Acknowledged', 'Active'].includes(e.status))
                  .map((evt) => (
                    <div
                      key={evt.id}
                      className="border border-red-200 dark:border-red-900/60 bg-red-50/40 dark:bg-red-950/20 rounded-xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold text-red-700 dark:text-red-400">{evt.eventCode}</span>
                          <span className="bg-red-600 text-white text-xs px-2 py-0.5 rounded-full font-semibold">{evt.category}</span>
                          <span className="bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 text-xs px-2 py-0.5 rounded-full font-medium">
                            {evt.escalationLevel}
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                          {evt.location} • {evt.department}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xl">{evt.summary}</p>
                        <div className="text-xs text-slate-400">
                          Reported by {evt.coordinatorName} ({evt.coordinatorRole}) at {new Date(evt.eventDateTime).toLocaleTimeString()}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {evt.status === 'Reported' && permissions.canAcknowledge && (
                          <button
                            onClick={() => handleAcknowledge(evt.id)}
                            className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
                          >
                            Acknowledge Alarm
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setSelectedEventId(evt.id);
                            setActiveTab('active_console');
                          }}
                          className="bg-red-600 hover:bg-red-700 text-white text-xs font-semibold px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer"
                        >
                          <Stethoscope className="w-3.5 h-3.5" />
                          Open Console
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ACTIVE RESPONSE CONSOLE */}
      {activeTab === 'active_console' && (
        <div className="space-y-6">
          {!selectedEvent ? (
            <div className="bg-white dark:bg-slate-900 p-8 rounded-2xl text-center border border-slate-200 dark:border-slate-800">
              <AlertCircle className="w-10 h-10 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-600">Select an emergency event to open the coordination console.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left 2 Cols: Event Banner + Timeline + Action Entry */}
              <div className="lg:col-span-2 space-y-6">
                {/* Event State Header */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-base font-bold text-red-700 dark:text-red-400">{selectedEvent.eventCode}</span>
                      <span className="bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 text-xs px-2 py-0.5 rounded-md font-semibold">
                        {selectedEvent.category}
                      </span>
                      <span className="bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300 text-xs px-2 py-0.5 rounded-md font-medium">
                        Status: {selectedEvent.status}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {selectedEvent.status === 'Reported' && permissions.canAcknowledge && (
                        <button
                          onClick={() => handleAcknowledge(selectedEvent.id)}
                          className="bg-amber-600 hover:bg-amber-700 text-white text-xs px-3 py-1.5 rounded-lg font-semibold cursor-pointer"
                        >
                          Acknowledge
                        </button>
                      )}
                      {['Reported', 'Acknowledged', 'Active'].includes(selectedEvent.status) && permissions.canCoordinate && (
                        <>
                          <button
                            onClick={handleStabilize}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Heart className="w-3.5 h-3.5" />
                            Confirm ROSC / Stabilized
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <span className="text-slate-400">Location:</span> <span className="font-semibold text-slate-700 dark:text-slate-200">{selectedEvent.location}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Department:</span> <span className="font-semibold text-slate-700 dark:text-slate-200">{selectedEvent.department}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Escalation:</span> <span className="font-semibold text-amber-600">{selectedEvent.escalationLevel}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Crash Cart:</span> <span className="font-semibold text-slate-700 dark:text-slate-200">{selectedEvent.linkedCrashCartCode || 'None linked'}</span>
                    </div>
                  </div>
                </div>

                {/* Append-Only Timeline Feed */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 flex items-center gap-2">
                      <Clock className="w-4 h-4 text-red-600" />
                      Append-Only Event Timeline ({eventTimelines.length} entries)
                    </h3>
                    <span className="text-xs text-slate-400">Auditable & Non-Editable</span>
                  </div>

                  <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800 max-h-96 overflow-y-auto pr-2">
                    {eventTimelines.map((tl) => (
                      <div key={tl.id} className="relative">
                        <div
                          className={`absolute -left-6 top-1 w-3.5 h-3.5 rounded-full border-2 bg-white dark:bg-slate-900 ${
                            tl.entryType === 'Reported' || tl.entryType === 'Escalation'
                              ? 'border-red-500'
                              : tl.entryType === 'Stabilization'
                              ? 'border-emerald-500'
                              : 'border-blue-500'
                          }`}
                        />
                        <div className="text-xs flex items-center gap-2">
                          <span className="font-semibold text-slate-700 dark:text-slate-200">{tl.entryType}</span>
                          <span className="text-slate-400">{new Date(tl.timestamp).toLocaleTimeString()}</span>
                          <span className="text-slate-500">by {tl.actorName} ({tl.actorRole})</span>
                        </div>
                        <p className={`text-xs mt-0.5 ${tl.isCorrection ? 'text-amber-700 dark:text-amber-400 font-medium' : 'text-slate-600 dark:text-slate-300'}`}>
                          {tl.description}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Add Timeline Entry Form */}
                  {permissions.canDocument && ['Reported', 'Acknowledged', 'Active', 'Stabilized'].includes(selectedEvent.status) && (
                    <form onSubmit={handleAddTimelineEntry} className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                      <div className="flex flex-wrap items-center gap-3">
                        <select
                          value={newTimelineType}
                          onChange={(e) => setNewTimelineType(e.target.value as EmergencyTimelineEntryType)}
                          className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                        >
                          <option value="Clinical Action">Clinical Action (CPR, IV, Drug)</option>
                          <option value="Cart / Equipment Deployed">Cart / Equipment Deployed</option>
                          <option value="Escalation">Escalation Decision</option>
                          <option value="Stabilization">Stabilization / ROSC Note</option>
                          <option value="Correction Note">Correction Note</option>
                        </select>

                        <label className="text-xs flex items-center gap-1.5 cursor-pointer text-slate-600 dark:text-slate-400">
                          <input
                            type="checkbox"
                            checked={isCorrection}
                            onChange={(e) => setIsCorrection(e.target.checked)}
                          />
                          Auditable Correction?
                        </label>

                        {isCorrection && (
                          <input
                            type="text"
                            placeholder="Ref Historical Entry ID"
                            value={correctionRefId}
                            onChange={(e) => setCorrectionRefId(e.target.value)}
                            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 flex-1"
                            required={isCorrection}
                          />
                        )}
                      </div>

                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="Document clinical action or scene observation (Zero patient PII)..."
                          value={newTimelineDesc}
                          onChange={(e) => setNewTimelineDesc(e.target.value)}
                          className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 flex-1"
                          required
                        />
                        <button
                          type="submit"
                          className="bg-red-600 hover:bg-red-700 text-white text-xs px-3.5 py-2 rounded-lg font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Append
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Escalation, Transfer & Closure Actions */}
                {permissions.canCoordinate && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Escalation Console */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm space-y-3">
                      <h4 className="text-xs font-bold uppercase text-slate-500 flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-amber-500" />
                        Escalate Response Level
                      </h4>
                      <select
                        value={escalateLevel}
                        onChange={(e) => setEscalateLevel(e.target.value as EmergencyEscalationLevel)}
                        className="text-xs w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                      >
                        <option value="Level 1 - Department Internal">Level 1 - Department Internal</option>
                        <option value="Level 2 - Branch-wide Team">Level 2 - Branch-wide Team</option>
                        <option value="Level 3 - Senior Clinical / External Support">Level 3 - Senior Clinical / External Support</option>
                      </select>
                      <input
                        type="text"
                        placeholder="Clinical rationale for escalation..."
                        value={escalateReason}
                        onChange={(e) => setEscalateReason(e.target.value)}
                        className="text-xs w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                      />
                      <button
                        onClick={handleEscalate}
                        disabled={!escalateReason}
                        className="w-full bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs py-2 rounded-lg font-semibold cursor-pointer"
                      >
                        Confirm Escalation Broadcast
                      </button>
                    </div>

                    {/* External Transfer / Closure */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm space-y-3">
                      <h4 className="text-xs font-bold uppercase text-slate-500 flex items-center gap-1.5">
                        <Truck className="w-4 h-4 text-blue-500" />
                        Emergency Hospital Transfer Handover
                      </h4>
                      <input
                        type="text"
                        placeholder="Destination tertiary center name..."
                        value={transferDest}
                        onChange={(e) => setTransferDest(e.target.value)}
                        className="text-xs w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                      />
                      <input
                        type="text"
                        placeholder="Transport request ID (optional)..."
                        value={transferReqId}
                        onChange={(e) => setTransferReqId(e.target.value)}
                        className="text-xs w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                      />
                      <button
                        onClick={handleTransfer}
                        disabled={!transferDest}
                        className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs py-2 rounded-lg font-semibold cursor-pointer"
                      >
                        Log Emergency Handover Transfer
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Right Col: Response Team Roster & Post-Incident Review Trigger */}
              <div className="space-y-6">
                {/* Team Roster */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 flex items-center gap-2">
                      <Users className="w-4 h-4 text-red-600" />
                      Response Team ({selectedEvent.responseTeam.length})
                    </h3>
                  </div>

                  <div className="space-y-2.5 max-h-64 overflow-y-auto">
                    {selectedEvent.responseTeam.map((mem) => (
                      <div
                        key={mem.id}
                        className="p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">{mem.staffName}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              mem.status === 'On Scene'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : mem.status === 'Pending'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {mem.status}
                          </span>
                        </div>
                        <div className="text-slate-500 flex justify-between">
                          <span>Role: {mem.assignedRole}</span>
                          <span>{mem.staffRole}</span>
                        </div>
                        {mem.status !== 'On Scene' && mem.status !== 'Stood Down' && permissions.canCoordinate && (
                          <div className="flex gap-2 pt-1">
                            <button
                              onClick={() => handleUpdateMemberStatus(mem.staffUid, 'On Scene')}
                              className="text-[11px] text-emerald-600 font-semibold hover:underline"
                            >
                              Mark On Scene
                            </button>
                            <button
                              onClick={() => handleUpdateMemberStatus(mem.staffUid, 'Stood Down')}
                              className="text-[11px] text-slate-500 font-medium hover:underline"
                            >
                              Stand Down
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Assign Member Form */}
                  {permissions.canCoordinate && ['Reported', 'Acknowledged', 'Active'].includes(selectedEvent.status) && (
                    <form onSubmit={handleAssignTeamMember} className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">Assign Staff Member</div>
                      <select
                        value={assignStaffUid}
                        onChange={(e) => setAssignStaffUid(e.target.value)}
                        className="text-xs w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                        required
                      >
                        <option value="">Select On-Duty Staff...</option>
                        {staff.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.role} - {s.department || 'General'})
                          </option>
                        ))}
                      </select>

                      <select
                        value={assignRole}
                        onChange={(e) => setAssignRole(e.target.value as EmergencyTeamRole)}
                        className="text-xs w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                      >
                        <option value="Team Lead">Team Lead</option>
                        <option value="Airway Specialist">Airway Specialist</option>
                        <option value="Compressor / CPR">Compressor / CPR</option>
                        <option value="Medication / IV Access">Medication / IV Access</option>
                        <option value="Scribe / Recorder">Scribe / Recorder</option>
                        <option value="Runner / Logistics">Runner / Logistics</option>
                        <option value="Support Staff">Support Staff</option>
                      </select>

                      <button
                        type="submit"
                        className="w-full bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 text-white text-xs py-2 rounded-lg font-semibold cursor-pointer"
                      >
                        Dispatch Member
                      </button>
                    </form>
                  )}
                </div>

                {/* Event Closure & Post-Incident Review CTA */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3">
                  <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    Clinical Closure & Review
                  </h3>

                  {selectedEvent.status !== 'Closed' ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        placeholder="Final clinical closure notes..."
                        value={closeNotes}
                        onChange={(e) => setCloseNotes(e.target.value)}
                        className="text-xs w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                      />
                      <button
                        onClick={handleCloseEvent}
                        disabled={!closeNotes}
                        className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs py-2 rounded-lg font-semibold cursor-pointer"
                      >
                        Formally Close Event
                      </button>
                    </div>
                  ) : (
                    <div className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                      Event Closed at {new Date(selectedEvent.closedAt || '').toLocaleString()} by {selectedEvent.closedByName}
                    </div>
                  )}

                  {permissions.canReview && (
                    <div className="pt-2">
                      {eventReview ? (
                        <button
                          onClick={() => setActiveTab('reviews')}
                          className="w-full bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs py-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View Review ({eventReview.reviewCode} - {eventReview.status})
                        </button>
                      ) : (
                        <button
                          onClick={() => setShowPirModal(true)}
                          className="w-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs py-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Initiate Post-Incident Review
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: EVENTS DIRECTORY */}
      {activeTab === 'directory' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">Historical & Active Emergency Events</h2>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                placeholder="Search code, location..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5"
              />

              <select
                value={filterSeverity}
                onChange={(e) => setFilterSeverity(e.target.value)}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5"
              >
                <option value="ALL">All Severities</option>
                <option value="Critical">Critical</option>
                <option value="Severe">Severe</option>
                <option value="Moderate">Moderate</option>
                <option value="Low">Low</option>
              </select>

              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5"
              >
                <option value="ALL">All Statuses</option>
                <option value="Reported">Reported</option>
                <option value="Acknowledged">Acknowledged</option>
                <option value="Active">Active</option>
                <option value="Stabilized">Stabilized</option>
                <option value="Transferred">Transferred</option>
                <option value="Closed">Closed</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2.5 px-3">Code</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Severity</th>
                  <th className="py-2.5 px-3">Location</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Team</th>
                  <th className="py-2.5 px-3">Date/Time</th>
                  <th className="py-2.5 px-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredEvents.map((evt) => (
                  <tr key={evt.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 px-3 font-mono font-bold text-red-700 dark:text-red-400">{evt.eventCode}</td>
                    <td className="py-2.5 px-3 font-medium text-slate-800 dark:text-slate-200">{evt.category}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold text-[10px] ${
                          evt.severity === 'Critical'
                            ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                            : evt.severity === 'Severe'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            : 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                        }`}
                      >
                        {evt.severity}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{evt.location} ({evt.department})</td>
                    <td className="py-2.5 px-3">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">{evt.status}</span>
                    </td>
                    <td className="py-2.5 px-3">{evt.responseTeam.length} staff</td>
                    <td className="py-2.5 px-3 text-slate-500">{new Date(evt.eventDateTime).toLocaleString()}</td>
                    <td className="py-2.5 px-3">
                      <button
                        onClick={() => {
                          setSelectedEventId(evt.id);
                          setActiveTab('active_console');
                        }}
                        className="text-xs text-red-600 hover:text-red-800 font-semibold cursor-pointer underline"
                      >
                        Open Console
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: RESOURCE READINESS */}
      {activeTab === 'resources' && (
        <div className="space-y-6">
          <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl p-4 text-xs text-amber-900 dark:text-amber-200">
            <span className="font-bold">Human Allocation Mandate:</span> {EMERGENCY_COORDINATION_DISCLOSURES.humanResourceAllocationNotice}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Crash Cart Readiness */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Package className="w-4 h-4 text-emerald-600" />
                Emergency Crash Cart Readiness (Phase 95 Integration)
              </h3>
              <p className="text-xs text-slate-500">Live verified readiness states of branch crash carts.</p>

              <div className="space-y-2">
                {resourceReadiness.readyCarts.map((cart) => (
                  <div
                    key={cart.id}
                    className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 text-xs flex items-center justify-between"
                  >
                    <div>
                      <div className="font-bold text-emerald-900 dark:text-emerald-200">{cart.cartCode} — {cart.cartName}</div>
                      <div className="text-slate-500">{cart.physicalLocation} • Seal: {cart.sealNumber || 'Verified'}</div>
                    </div>
                    <span className="bg-emerald-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                      Sealed & Ready
                    </span>
                  </div>
                ))}

                {resourceReadiness.deficientCarts.map((cart) => (
                  <div
                    key={cart.id}
                    className="p-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/20 text-xs flex items-center justify-between"
                  >
                    <div>
                      <div className="font-bold text-rose-900 dark:text-rose-200">{cart.cartCode} — {cart.cartName}</div>
                      <div className="text-slate-500">{cart.physicalLocation} • Status: {cart.status}</div>
                    </div>
                    <span className="bg-rose-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                      Replenishment Needed
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Available Staff Context */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" />
                On-Duty Staff Roster Availability (Read-Only)
              </h3>
              <p className="text-xs text-slate-500">Available responders in active branch for emergency deployment.</p>

              <div className="space-y-2 max-h-80 overflow-y-auto">
                {resourceReadiness.availableStaff.map((st) => (
                  <div
                    key={st.id}
                    className="p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs flex items-center justify-between"
                  >
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{st.name}</span>
                      <span className="text-slate-500 ml-2">({st.role})</span>
                    </div>
                    <span className="text-slate-400">{st.department || 'Clinical'}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: POST-INCIDENT REVIEWS */}
      {activeTab === 'reviews' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">Clinical Post-Incident Reviews (PIR)</h2>
                <p className="text-xs text-slate-500">Multidisciplinary event debriefing, contributing factors, and corrective recommendations.</p>
              </div>
            </div>

            {emergencyReviews.length === 0 ? (
              <div className="text-center py-10 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
                <FileText className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-sm text-slate-600 dark:text-slate-400">No post-incident reviews logged yet.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {emergencyReviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50/30 dark:bg-slate-800/20 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sm text-red-600 dark:text-red-400">{rev.reviewCode}</span>
                        <span className="text-xs text-slate-500 font-mono">Event: {rev.eventCode}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            rev.status === 'Approved' || rev.status === 'Closed'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                        >
                          {rev.status}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {rev.status === 'Draft' && permissions.canReview && (
                          <button
                            onClick={() => submitPostIncidentReviewAction({ reviewId: rev.id })}
                            className="bg-blue-600 hover:bg-blue-700 text-white text-xs px-3 py-1 rounded-lg font-semibold cursor-pointer"
                          >
                            Submit for Approval
                          </button>
                        )}
                        {rev.status === 'Submitted' && permissions.canReview && (
                          <button
                            onClick={() => approvePostIncidentReviewAction({ reviewId: rev.id })}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs px-3 py-1 rounded-lg font-semibold cursor-pointer"
                          >
                            Approve Review
                          </button>
                        )}
                        {rev.status === 'Approved' && permissions.canReview && (
                          <button
                            onClick={() =>
                              verifyAndClosePostIncidentReviewAction({
                                reviewId: rev.id,
                                closureNotes: 'Audit verified; recommendations closed.',
                              })
                            }
                            className="bg-slate-700 hover:bg-slate-800 text-white text-xs px-3 py-1 rounded-lg font-semibold cursor-pointer"
                          >
                            Verify & Close
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="text-xs text-slate-700 dark:text-slate-300 font-medium">
                      Summary: {rev.eventSummary}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-100 dark:border-slate-800">
                      <div>
                        <span className="text-slate-400 font-medium">Timeline Observations:</span>
                        <p className="text-slate-600 dark:text-slate-400 mt-0.5">{rev.timelineReviewNotes}</p>
                      </div>
                      <div>
                        <span className="text-slate-400 font-medium">Contributing Factors:</span>
                        <p className="text-slate-600 dark:text-slate-400 mt-0.5">{rev.contributingOperationalFactors}</p>
                      </div>
                      <div>
                        <span className="text-slate-400 font-medium">Lessons Learned:</span>
                        <p className="text-slate-600 dark:text-slate-400 mt-0.5">{rev.lessonsLearned}</p>
                      </div>
                      <div>
                        <span className="text-slate-400 font-medium">Lead Reviewer:</span>
                        <p className="text-slate-600 dark:text-slate-400 mt-0.5">{rev.leadReviewerName}</p>
                      </div>
                    </div>

                    {/* Recommendations */}
                    {rev.recommendations.length > 0 && (
                      <div className="space-y-1.5 pt-2">
                        <div className="text-xs font-bold text-slate-600 dark:text-slate-400">Corrective Action Recommendations:</div>
                        {rev.recommendations.map((rec) => (
                          <div
                            key={rec.id}
                            className="text-xs p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between"
                          >
                            <div>
                              <span className="font-semibold text-slate-800 dark:text-slate-200">[{rec.actionType}]</span> {rec.recommendation}
                              <div className="text-[11px] text-slate-400">
                                Owner: {rec.assignedOwnerName} • Due: {rec.dueDate}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                                  rec.status === 'Verified' || rec.status === 'Implemented'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {rec.status}
                              </span>
                              {rec.status !== 'Verified' && permissions.canReview && (
                                <button
                                  onClick={() =>
                                    updateReviewRecommendationStatusAction({
                                      reviewId: rev.id,
                                      recommendationId: rec.id,
                                      status: 'Verified',
                                      notes: 'Audited and verified in clinic SOP.',
                                    })
                                  }
                                  className="text-[11px] text-emerald-600 font-bold hover:underline"
                                >
                                  Mark Verified
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: TRIGGER CODE ALARM */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 max-w-lg w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-red-600 flex items-center gap-2">
                <AlertOctagon className="w-5 h-5 text-red-600" />
                Trigger Emergency Code Alarm
              </h3>
              <button onClick={() => setShowRegisterModal(false)} className="text-slate-400 hover:text-slate-600 text-sm">
                ✕
              </button>
            </div>

            <form onSubmit={handleRegisterEvent} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">Emergency Category *</label>
                <select
                  value={regCategory}
                  onChange={(e) => setRegCategory(e.target.value as EmergencyEventCategory)}
                  className="w-full mt-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                >
                  <option value="Code Blue - Cardiac/Respiratory Arrest">Code Blue - Cardiac/Respiratory Arrest</option>
                  <option value="Code Red - Fire/Smoke Threat">Code Red - Fire/Smoke Threat</option>
                  <option value="Code Black - Security/Violence">Code Black - Security/Violence</option>
                  <option value="Code Yellow - Facility/Hazard/Disaster">Code Yellow - Facility/Hazard/Disaster</option>
                  <option value="Code Orange - Mass Casualty/External">Code Orange - Mass Casualty/External</option>
                  <option value="Medical Emergency - Acute Patient">Medical Emergency - Acute Patient</option>
                  <option value="Rapid Response - Clinical Deterioration">Rapid Response - Clinical Deterioration</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300">Severity Level *</label>
                  <select
                    value={regSeverity}
                    onChange={(e) => setRegSeverity(e.target.value as EmergencyEventSeverity)}
                    className="w-full mt-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                  >
                    <option value="Critical">Critical (Immediate Threat)</option>
                    <option value="Severe">Severe (Urgent Escalation)</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300">Department *</label>
                  <input
                    type="text"
                    value={regDepartment}
                    onChange={(e) => setRegDepartment(e.target.value)}
                    className="w-full mt-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">Specific Location (Room/Bed/Bay) *</label>
                <input
                  type="text"
                  placeholder="e.g., Room 104, Resuscitation Bay 2, Waiting Hall"
                  value={regLocation}
                  onChange={(e) => setRegLocation(e.target.value)}
                  className="w-full mt-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                  required
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">Summary / Alarm Details *</label>
                <textarea
                  placeholder="Initial observations and reasons for code mobilization..."
                  value={regSummary}
                  onChange={(e) => setRegSummary(e.target.value)}
                  className="w-full mt-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 h-20"
                  required
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="regIsPatient"
                  checked={regIsPatient}
                  onChange={(e) => setRegIsPatient(e.target.checked)}
                />
                <label htmlFor="regIsPatient" className="font-semibold text-slate-700 dark:text-slate-300">
                  Link Existing Patient Record?
                </label>
              </div>

              {regIsPatient && (
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300">Patient Selection</label>
                  <select
                    value={regPatientId}
                    onChange={(e) => setRegPatientId(e.target.value)}
                    className="w-full mt-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                  >
                    <option value="">Select registered patient...</option>
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.patientId || p.id})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">Link Crash Cart Code (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. CART-ER-01"
                  value={regLinkedCartCode}
                  onChange={(e) => setRegLinkedCartCode(e.target.value)}
                  className="w-full mt-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-lg font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-bold"
                >
                  Broadcast Code Alarm
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: INITIATE POST-INCIDENT REVIEW */}
      {showPirModal && selectedEvent && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 max-w-lg w-full shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <FileText className="w-5 h-5 text-red-600" />
                Initiate Post-Incident Review ({selectedEvent.eventCode})
              </h3>
              <button onClick={() => setShowPirModal(false)} className="text-slate-400 hover:text-slate-600 text-sm">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreatePir} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">Event Debrief Summary *</label>
                <textarea
                  value={pirEventSummary}
                  onChange={(e) => setPirEventSummary(e.target.value)}
                  placeholder="Summary of response milestones, team arrival, interventions..."
                  className="w-full mt-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 h-16"
                  required
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">Timeline Review Notes</label>
                <textarea
                  value={pirTimelineNotes}
                  onChange={(e) => setPirTimelineNotes(e.target.value)}
                  placeholder="Audit of compression fractions, shock latency, medication timing..."
                  className="w-full mt-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 h-16"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">Resource Availability & Equipment</label>
                <input
                  type="text"
                  value={pirResourceNotes}
                  onChange={(e) => setPirResourceNotes(e.target.value)}
                  placeholder="Crash cart seal intact? Defibrillator battery ok? Suction working?"
                  className="w-full mt-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">Communication & Coordination</label>
                <input
                  type="text"
                  value={pirCommNotes}
                  onChange={(e) => setPirCommNotes(e.target.value)}
                  placeholder="Paging alert latency, team role clarity, handover quality..."
                  className="w-full mt-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">Contributing Operational Factors</label>
                <input
                  type="text"
                  value={pirContributingFactors}
                  onChange={(e) => setPirContributingFactors(e.target.value)}
                  placeholder="Crowding, lighting, transit route obstacles..."
                  className="w-full mt-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">Lessons Learned</label>
                <input
                  type="text"
                  value={pirLessonsLearned}
                  onChange={(e) => setPirLessonsLearned(e.target.value)}
                  placeholder="Key clinical or operational takeaway..."
                  className="w-full mt-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                />
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="font-bold text-slate-700 dark:text-slate-300">Action Recommendation</div>
                <input
                  type="text"
                  placeholder="Specific preventive recommendation..."
                  value={pirRecText}
                  onChange={(e) => setPirRecText(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={pirRecType}
                    onChange={(e) => setPirRecType(e.target.value as any)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                  >
                    <option value="Staff Training">Staff Training</option>
                    <option value="Policy Revision">Policy Revision</option>
                    <option value="Equipment / Cart Replenishment">Equipment / Cart Replenishment</option>
                    <option value="Facility Adjustment">Facility Adjustment</option>
                    <option value="Workflow Optimization">Workflow Optimization</option>
                  </select>
                  <input
                    type="date"
                    value={pirRecDueDate}
                    onChange={(e) => setPirRecDueDate(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPirModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-lg font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-bold"
                >
                  Create Review Draft
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
