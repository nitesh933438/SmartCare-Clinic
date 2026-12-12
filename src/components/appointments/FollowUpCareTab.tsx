import React, { useMemo, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import {
  FollowUpRecommendation,
  FollowUpStatus,
  RecallMethod,
  RecallOutcome,
} from '../../types/clinic';
import {
  buildRecallQueue,
  canRoleAccessFollowUpModule,
  canRoleCreateOrApproveFollowUp,
  canRoleRecordRecallAttempt,
  canRoleScheduleFromFollowUp,
  canRoleViewClinicalFollowUpReason,
  computeFollowUpDashboardSummary,
  filterFollowUps,
  getEffectiveFollowUpStatus,
  paginateFollowUps,
  RECALL_METHODS,
  RECALL_OUTCOMES,
  sanitizeFollowUpReasonForRole,
} from '../../lib/followUpCare';
import { computeDoctorAvailableSlots } from '../../lib/patientPortal';
import { ShareEducationPanel } from '../education/ShareEducationPanel';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  PhoneCall,
  Plus,
  Search,
  ShieldAlert,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';

interface FollowUpCareTabProps {
  mode: 'followups' | 'recalls';
}

export const FollowUpCareTab: React.FC<FollowUpCareTabProps> = ({ mode }) => {
  const { currentUser } = useAuth();
  const {
    followUps,
    followUpRecalls,
    consultations,
    patients,
    doctors,
    departments,
    appointments,
    appointmentSlots,
    clinicSettings,
    createFollowUpRecommendation,
    scheduleAppointmentFromFollowUp,
    updateFollowUpStatus,
    recordFollowUpRecallAttempt,
    formatDate,
    formatDateTime,
    formatCurrency,
    getClinicToday,
  } = useData();

  const role = currentUser?.role;
  const hasModuleAccess = canRoleAccessFollowUpModule(role);
  const canCreateOrComplete = canRoleCreateOrApproveFollowUp(role);
  const canSchedule = canRoleScheduleFromFollowUp(role);
  const canRecordRecall = canRoleRecordRecallAttempt(role);
  const canSeeClinicalReason = canRoleViewClinicalFollowUpReason(role);

  const todayIso = getClinicToday();

  // Dashboard Filters & Pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<FollowUpStatus | 'all'>('all');
  const [doctorFilter, setDoctorFilter] = useState<string>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const pageSize = 8;

  // Recall Queue Search
  const [recallSearch, setRecallSearch] = useState('');
  const [expandedFollowUpId, setExpandedFollowUpId] = useState<string | null>(null);

  // Banner feedback
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Create Follow-up Modal (Doctor / Admin)
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedConsultationId, setSelectedConsultationId] = useState('');
  const [fuDepartment, setFuDepartment] = useState('');
  const [fuRecommendedDate, setFuRecommendedDate] = useState('');
  const [fuReason, setFuReason] = useState('');
  const [fuDoctorApproved, setFuDoctorApproved] = useState(true);
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const createIdempotencyRef = useRef<string>(
    `fu_idem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );

  // Schedule Appointment from Follow-up Modal
  const [scheduleTarget, setScheduleTarget] = useState<FollowUpRecommendation | null>(null);
  const [schedDoctorName, setSchedDoctorName] = useState('');
  const [schedDepartment, setSchedDepartment] = useState('');
  const [schedDate, setSchedDate] = useState('');
  const [schedTime, setSchedTime] = useState('');
  const [schedSymptoms, setSchedSymptoms] = useState('');
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [isScheduling, setIsScheduling] = useState(false);
  const schedIdempotencyRef = useRef<string>(
    `fu_sched_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );

  // Recall Attempt Modal
  const [recallTarget, setRecallTarget] = useState<FollowUpRecommendation | null>(null);
  const [recallDate, setRecallDate] = useState(todayIso);
  const [recallMethod, setRecallMethod] = useState<RecallMethod>('Phone');
  const [recallOutcome, setRecallOutcome] = useState<RecallOutcome>('Reached - Confirmed');
  const [recallNotes, setRecallNotes] = useState('');
  const [recallError, setRecallError] = useState<string | null>(null);
  const [isRecordingRecall, setIsRecordingRecall] = useState(false);
  const recallIdempotencyRef = useRef<string>(
    `fu_rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );

  // Cancel Follow-up Modal
  const [cancelTarget, setCancelTarget] = useState<FollowUpRecommendation | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  // Share Health Education Guide Modal (Phase 89)
  const [shareEducationTarget, setShareEducationTarget] =
    useState<FollowUpRecommendation | null>(null);

  const summary = useMemo(
    () => computeFollowUpDashboardSummary(followUps, todayIso),
    [followUps, todayIso]
  );

  const filteredFollowUps = useMemo(
    () =>
      filterFollowUps(
        followUps,
        {
          search: searchQuery,
          status: statusFilter,
          doctorName: doctorFilter,
          department: departmentFilter,
          date: dateFilter || undefined,
        },
        todayIso,
        role
      ),
    [followUps, searchQuery, statusFilter, doctorFilter, departmentFilter, dateFilter, todayIso, role]
  );

  const paginated = useMemo(
    () => paginateFollowUps(filteredFollowUps, page, pageSize),
    [filteredFollowUps, page]
  );

  const recallQueue = useMemo(
    () => buildRecallQueue(followUps, followUpRecalls, todayIso, recallSearch),
    [followUps, followUpRecalls, todayIso, recallSearch]
  );

  const activeDoctors = useMemo(() => doctors.filter((d) => d.active), [doctors]);

  const doctorScopedConsultations = useMemo(() => {
    if (role === 'Doctor' && currentUser) {
      return consultations.filter(
        (c) =>
          c.createdByUid === currentUser.id ||
          c.doctorName.trim().toLowerCase() === currentUser.name.trim().toLowerCase()
      );
    }
    return consultations;
  }, [consultations, role, currentUser]);

  const scheduleDoctorObj = useMemo(
    () =>
      activeDoctors.find((d) => d.name === schedDoctorName) ||
      doctors.find((d) => d.name === schedDoctorName) ||
      activeDoctors[0],
    [activeDoctors, doctors, schedDoctorName]
  );

  const scheduleSlots = useMemo(() => {
    if (!scheduleTarget || !schedDate) {
      return { slots: [], closedReason: undefined };
    }
    return computeDoctorAvailableSlots({
      doctor: scheduleDoctorObj,
      date: schedDate,
      clinicSettings,
      appointments,
      slotLocks: appointmentSlots,
    });
  }, [scheduleTarget, scheduleDoctorObj, schedDate, clinicSettings, appointments, appointmentSlots]);

  if (!hasModuleAccess) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 rounded-xl p-8 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-rose-500 mx-auto" />
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          Access Restricted — Continuity of Care
        </h3>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Clinical follow-up recommendations and patient recall queues are restricted to Doctors,
          Clinic Admins, and authorized Front Desk Receptionists.
        </p>
      </div>
    );
  }

  const openCreateModal = () => {
    setCreateError(null);
    const defaultCon = doctorScopedConsultations[0];
    setSelectedConsultationId(defaultCon?.id || '');
    const matchingDoc = doctors.find((d) => d.name === defaultCon?.doctorName);
    setFuDepartment(
      matchingDoc?.department || departments[0]?.name || 'General Internal Medicine'
    );
    setFuRecommendedDate('');
    setFuReason('');
    setFuDoctorApproved(true);
    createIdempotencyRef.current = `fu_idem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    setIsCreateOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreating) return;
    setCreateError(null);
    const con = doctorScopedConsultations.find((c) => c.id === selectedConsultationId);
    if (!con) {
      setCreateError('Please select a valid consultation encounter.');
      return;
    }
    setIsCreating(true);
    try {
      const created = await createFollowUpRecommendation({
        patientId: con.patientId,
        consultationId: con.id,
        department: fuDepartment,
        recommendedDate: fuRecommendedDate,
        reason: fuReason,
        doctorApproved: fuDoctorApproved,
        idempotencyKey: createIdempotencyRef.current,
      });
      setIsCreateOpen(false);
      setNotice({
        type: 'ok',
        text: `Follow-up recorded for ${created.patientName} on ${formatDate(created.recommendedDate)}.`,
      });
    } catch (err: any) {
      setCreateError(err?.message || 'Failed to record follow-up.');
    } finally {
      setIsCreating(false);
    }
  };

  const openScheduleModal = (fu: FollowUpRecommendation) => {
    setScheduleError(null);
    setScheduleTarget(fu);
    setSchedDoctorName(fu.doctorName);
    setSchedDepartment(fu.department);
    setSchedDate(fu.recommendedDate >= todayIso ? fu.recommendedDate : todayIso);
    setSchedTime('');
    setSchedSymptoms(canSeeClinicalReason ? `Follow-up: ${fu.reason}` : 'Follow-up consultation');
    schedIdempotencyRef.current = `fu_sched_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  };

  const handleScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleTarget || isScheduling) return;
    if (!schedTime) {
      setScheduleError('Please select an available appointment slot.');
      return;
    }
    setScheduleError(null);
    setIsScheduling(true);
    try {
      const res = await scheduleAppointmentFromFollowUp({
        followUpId: scheduleTarget.id,
        doctorName: schedDoctorName,
        department: schedDepartment,
        date: schedDate,
        time: schedTime,
        symptoms: schedSymptoms,
        fee: scheduleDoctorObj?.consultationFee,
        idempotencyKey: schedIdempotencyRef.current,
      });
      setScheduleTarget(null);
      setNotice({
        type: 'ok',
        text: `Scheduled Follow-up Token #${res.appointment.tokenNumber} for ${res.followUp.patientName} on ${formatDate(res.appointment.date)} (${res.appointment.time}).`,
      });
    } catch (err: any) {
      setScheduleError(err?.message || 'Unable to schedule follow-up appointment.');
    } finally {
      setIsScheduling(false);
    }
  };

  const openRecallModal = (fu: FollowUpRecommendation) => {
    setRecallError(null);
    setRecallTarget(fu);
    setRecallDate(todayIso);
    setRecallMethod('Phone');
    setRecallOutcome('Reached - Confirmed');
    setRecallNotes('');
    recallIdempotencyRef.current = `fu_rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  };

  const handleRecallSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recallTarget || isRecordingRecall) return;
    setRecallError(null);
    setIsRecordingRecall(true);
    try {
      const saved = await recordFollowUpRecallAttempt({
        followUpId: recallTarget.id,
        attemptDate: recallDate,
        method: recallMethod,
        outcome: recallOutcome,
        internalNotes: recallNotes,
        idempotencyKey: recallIdempotencyRef.current,
      });
      setRecallTarget(null);
      setNotice({
        type: 'ok',
        text: `Recall outreach logged for ${saved.patientName} (${saved.method}: ${saved.outcome}).`,
      });
    } catch (err: any) {
      setRecallError(err?.message || 'Failed to record recall attempt.');
    } finally {
      setIsRecordingRecall(false);
    }
  };

  const handleMarkCompleted = async (fu: FollowUpRecommendation) => {
    setNotice(null);
    setIsUpdatingStatus(true);
    try {
      await updateFollowUpStatus({ followUpId: fu.id, status: 'Completed' });
      setNotice({
        type: 'ok',
        text: `Follow-up for ${fu.patientName} marked clinically completed (historical record locked).`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to mark follow-up completed.' });
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setIsUpdatingStatus(true);
    try {
      await updateFollowUpStatus({
        followUpId: cancelTarget.id,
        status: 'Cancelled',
        cancellationReason: cancelReason,
      });
      setCancelTarget(null);
      setCancelReason('');
      setNotice({ type: 'ok', text: 'Follow-up recommendation cancelled.' });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to cancel follow-up.' });
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const getStatusBadgeClass = (status: FollowUpStatus) => {
    switch (status) {
      case 'Overdue':
        return 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300';
      case 'Scheduled':
        return 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300';
      case 'Completed':
        return 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300';
      case 'Cancelled':
        return 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400';
      default:
        return 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300';
    }
  };

  return (
    <div className="space-y-5">
      {notice && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {notice.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            {notice.text}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => {
            setDateFilter(todayIso);
            setStatusFilter('Pending');
            setPage(1);
          }}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 hover:border-teal-400 transition-colors cursor-pointer"
        >
          <div className="text-[11px] font-semibold text-slate-500 uppercase">Due Today</div>
          <div className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-1">
            {summary.dueToday}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">{formatDate(todayIso)}</div>
        </button>

        <button
          type="button"
          onClick={() => {
            setDateFilter('');
            setStatusFilter('Pending');
            setPage(1);
          }}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 hover:border-teal-400 transition-colors cursor-pointer"
        >
          <div className="text-[11px] font-semibold text-slate-500 uppercase">Upcoming</div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">
            {summary.upcoming}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Pending future review</div>
        </button>

        <button
          type="button"
          onClick={() => {
            setDateFilter('');
            setStatusFilter('Overdue');
            setPage(1);
          }}
          className="text-left bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/50 rounded-xl p-3.5 hover:border-rose-400 transition-colors cursor-pointer"
        >
          <div className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 uppercase">
            Overdue
          </div>
          <div className="text-2xl font-bold font-mono text-rose-600 dark:text-rose-400 mt-1">
            {summary.overdue}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Past recommended date</div>
        </button>

        <button
          type="button"
          onClick={() => {
            setDateFilter('');
            setStatusFilter('Scheduled');
            setPage(1);
          }}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 hover:border-teal-400 transition-colors cursor-pointer"
        >
          <div className="text-[11px] font-semibold text-slate-500 uppercase">Scheduled</div>
          <div className="text-2xl font-bold font-mono text-blue-600 dark:text-blue-400 mt-1">
            {summary.scheduled}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Linked to OPD slots</div>
        </button>

        <button
          type="button"
          onClick={() => {
            setDateFilter('');
            setStatusFilter('Completed');
            setPage(1);
          }}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 hover:border-teal-400 transition-colors cursor-pointer"
        >
          <div className="text-[11px] font-semibold text-slate-500 uppercase">
            Completed / Cancelled
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">
            {summary.completed}
            <span className="text-sm text-slate-400 font-normal"> / {summary.cancelled}</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Closed follow-up outcomes</div>
        </button>
      </div>

      {mode === 'followups' ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
          {/* Filters Toolbar */}
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Follow-up Recommendations &amp; Appointment Continuity ({filteredFollowUps.length})
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Doctor-entered follow-up dates &amp; indications ·{' '}
                  {canSeeClinicalReason
                    ? 'Clinical indication visible (Doctor / Admin)'
                    : 'Scheduling view (clinical notes restricted)'}
                </p>
              </div>
              {canCreateOrComplete && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>New Follow-up Recommendation</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search patient, ID, doctor..."
                  className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as FollowUpStatus | 'all');
                  setPage(1);
                }}
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="all">All Statuses</option>
                <option value="Pending">Pending</option>
                <option value="Overdue">Overdue</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>

              <select
                value={doctorFilter}
                onChange={(e) => {
                  setDoctorFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="all">All Doctors</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>

              <select
                value={departmentFilter}
                onChange={(e) => {
                  setDepartmentFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="all">All Departments</option>
                {departments.map((dep) => (
                  <option key={dep.id} value={dep.name}>
                    {dep.name}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => {
                    setDateFilter(e.target.value);
                    setPage(1);
                  }}
                  className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
                {dateFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setDateFilter('');
                      setPage(1);
                    }}
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-700 cursor-pointer"
                    title="Clear date filter"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Follow-up Table / Cards */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {paginated.items.map((fu) => {
              const effectiveStatus = getEffectiveFollowUpStatus(fu, todayIso);
              const patRecord = patients.find(
                (p) => p.id === fu.patientId || p.patientId === fu.patientCode
              );
              const attemptsForFu = followUpRecalls.filter((r) => r.followUpId === fu.id);

              return (
                <div
                  key={fu.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-slate-900 dark:text-white">
                        {fu.patientName}
                      </span>
                      <span className="font-mono text-[11px] text-teal-700 dark:text-teal-400">
                        {fu.patientCode || patRecord?.patientId || fu.patientId}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${getStatusBadgeClass(
                          effectiveStatus
                        )}`}
                      >
                        {effectiveStatus}
                      </span>
                      {fu.doctorApproved ? (
                        <span className="px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 text-[10px] font-semibold">
                          Portal Visible
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-[10px] font-semibold">
                          Internal Only
                        </span>
                      )}
                      {attemptsForFu.length > 0 && (
                        <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold">
                          {attemptsForFu.length} recall attempt(s)
                        </span>
                      )}
                    </div>

                    <div className="text-slate-600 dark:text-slate-300">
                      <span className="font-semibold">{fu.doctorName}</span> · {fu.department} ·
                      Recommended:{' '}
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {formatDate(fu.recommendedDate)}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {sanitizeFollowUpReasonForRole(fu.reason, role)}
                    </div>

                    {fu.scheduledAppointmentId && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-[11px] text-blue-800 dark:text-blue-200 font-medium">
                        <CalendarCheck2 className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Linked Appointment: {fu.scheduledDate ? formatDate(fu.scheduledDate) : ''}{' '}
                          {fu.scheduledTime || ''} (Ref {fu.scheduledAppointmentId})
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canSchedule &&
                      (effectiveStatus === 'Pending' || effectiveStatus === 'Overdue') && (
                        <button
                          type="button"
                          onClick={() => openScheduleModal(fu)}
                          className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Schedule Appointment</span>
                        </button>
                      )}

                    {canRecordRecall &&
                      (effectiveStatus === 'Pending' || effectiveStatus === 'Overdue') && (
                        <button
                          type="button"
                          onClick={() => openRecallModal(fu)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <PhoneCall className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                          <span>Log Recall</span>
                        </button>
                      )}

                    {canCreateOrComplete &&
                      (effectiveStatus === 'Pending' ||
                        effectiveStatus === 'Overdue' ||
                        effectiveStatus === 'Scheduled') && (
                        <button
                          type="button"
                          disabled={isUpdatingStatus}
                          onClick={() => handleMarkCompleted(fu)}
                          className="px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Mark Completed</span>
                        </button>
                      )}

                    <button
                      type="button"
                      onClick={() => setShareEducationTarget(fu)}
                      className="px-2.5 py-1.5 rounded-lg border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Share Guide</span>
                    </button>

                    {canSchedule &&
                      effectiveStatus !== 'Completed' &&
                      effectiveStatus !== 'Cancelled' && (
                        <button
                          type="button"
                          disabled={isUpdatingStatus}
                          onClick={() => {
                            setCancelTarget(fu);
                            setCancelReason('');
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Cancel</span>
                        </button>
                      )}
                  </div>
                </div>
              );
            })}

            {paginated.items.length === 0 && (
              <div className="p-10 text-center text-xs text-slate-500">
                No follow-up recommendations match the current filters.
              </div>
            )}
          </div>

          {/* Pagination Footer */}
          {paginated.totalPages > 1 && (
            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>
                Page {paginated.currentPage} of {paginated.totalPages} ({filteredFollowUps.length}{' '}
                record(s))
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={paginated.currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer flex items-center gap-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={paginated.currentPage >= paginated.totalPages}
                  onClick={() => setPage((p) => Math.min(paginated.totalPages, p + 1))}
                  className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer flex items-center gap-1"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* PATIENT RECALL QUEUE VIEW */
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Patient Recall &amp; Continuity Outreach Queue ({recallQueue.length})
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Unbooked doctor-recommended follow-ups sorted by overdue priority. Only neutral
                operational outreach outcomes are recorded.
              </p>
            </div>
            <div className="relative w-full sm:w-72 text-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={recallSearch}
                onChange={(e) => setRecallSearch(e.target.value)}
                placeholder="Search patient, code, doctor..."
                className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {recallQueue.map((entry) => {
              const fu = entry.followUp;
              const pat = patients.find(
                (p) => p.id === fu.patientId || p.patientId === fu.patientCode
              );
              const attempts = followUpRecalls
                .filter((r) => r.followUpId === fu.id)
                .slice()
                .sort((a, b) => b.attemptTimestamp.localeCompare(a.attemptTimestamp));
              const isExpanded = expandedFollowUpId === fu.id;

              return (
                <div key={fu.id} className="p-4 space-y-3 text-xs">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-white">
                          {fu.patientName}
                        </span>
                        <span className="font-mono text-[11px] text-teal-700 dark:text-teal-400">
                          {fu.patientCode || pat?.patientId}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${getStatusBadgeClass(
                            entry.effectiveStatus
                          )}`}
                        >
                          {entry.effectiveStatus === 'Overdue'
                            ? `Overdue by ${entry.daysOverdue} day(s)`
                            : 'Pending Follow-up'}
                        </span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">
                        Phone:{' '}
                        <span className="font-mono font-semibold">
                          {fu.patientPhone || pat?.phone || 'On file'}
                        </span>{' '}
                        · {fu.doctorName} ({fu.department}) · Recommended:{' '}
                        <span className="font-mono">{formatDate(fu.recommendedDate)}</span>
                      </div>
                      {entry.lastAttempt && (
                        <div className="text-[11px] text-indigo-700 dark:text-indigo-300">
                          Latest outreach ({formatDate(entry.lastAttempt.attemptDate)} via{' '}
                          {entry.lastAttempt.method}): <strong>{entry.lastAttempt.outcome}</strong>{' '}
                          by {entry.lastAttempt.staffName}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {attempts.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedFollowUpId((prev) => (prev === fu.id ? null : fu.id))
                          }
                          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                        >
                          {isExpanded
                            ? 'Hide Recall History'
                            : `Recall History (${attempts.length})`}
                        </button>
                      )}
                      {canRecordRecall && (
                        <button
                          type="button"
                          onClick={() => openRecallModal(fu)}
                          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <PhoneCall className="w-3.5 h-3.5" />
                          <span>Record Recall Attempt</span>
                        </button>
                      )}
                      {canSchedule && (
                        <button
                          type="button"
                          onClick={() => openScheduleModal(fu)}
                          className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Book Slot</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && attempts.length > 0 && (
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
                      <div className="text-[11px] font-bold uppercase text-slate-500">
                        Recorded Outreach Attempts
                      </div>
                      {attempts.map((att) => (
                        <div
                          key={att.id}
                          className="p-2.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {att.method} — {att.outcome}
                            </div>
                            {att.internalNotes && (
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {att.internalNotes}
                              </div>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono text-right">
                            <div>{formatDateTime(att.attemptTimestamp)}</div>
                            <div>
                              By {att.staffName} ({att.staffRole})
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {recallQueue.length === 0 && (
              <div className="p-10 text-center text-xs text-slate-500">
                <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto mb-1.5" />
                No unbooked overdue or pending follow-ups requiring recall outreach.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create Follow-up Recommendation Modal (Doctor / Admin Only) */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-xs">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Create Follow-up Recommendation
                </h3>
                <p className="text-[11px] text-slate-500">
                  Linked to an existing consultation · Doctor-entered date &amp; indication only
                </p>
              </div>
              <button
                type="button"
                onClick={() => !isCreating && setIsCreateOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-5 space-y-3.5">
              {createError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{createError}</span>
                </div>
              )}

              <div>
                <label className="block font-semibold mb-1">Consultation Encounter *</label>
                <select
                  value={selectedConsultationId}
                  onChange={(e) => setSelectedConsultationId(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {doctorScopedConsultations.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.patientName} — {c.date} ({c.doctorName}) · {c.diagnosis.slice(0, 45)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Department *</label>
                  <select
                    value={fuDepartment}
                    onChange={(e) => setFuDepartment(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {departments.map((dep) => (
                      <option key={dep.id} value={dep.name}>
                        {dep.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Recommended Follow-up Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={fuRecommendedDate}
                    onChange={(e) => setFuRecommendedDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  Doctor-Entered Follow-up Reason / Objective *
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={3}
                  maxLength={280}
                  value={fuReason}
                  onChange={(e) => setFuReason(e.target.value)}
                  placeholder="Enter exact clinical review reason (e.g. Repeat BP & fasting glucose review)"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <label className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fuDoctorApproved}
                  onChange={(e) => setFuDoctorApproved(e.target.checked)}
                />
                <span>
                  Doctor-approved &amp; visible to patient in Patient Portal
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="px-4 py-2 bg-slate-900 dark:bg-teal-600 text-white font-semibold rounded-lg cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isCreating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Follow-up</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Schedule Appointment from Follow-up Modal */}
      {scheduleTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-xs">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Schedule Follow-up Appointment
                </h3>
                <p className="text-[11px] text-slate-500">
                  {scheduleTarget.patientName} · Recommended:{' '}
                  {formatDate(scheduleTarget.recommendedDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !isScheduling && setScheduleTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleScheduleSubmit} className="p-5 space-y-3.5">
              {scheduleError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{scheduleError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Doctor *</label>
                  <select
                    value={schedDoctorName}
                    onChange={(e) => {
                      setSchedDoctorName(e.target.value);
                      const d = doctors.find((item) => item.name === e.target.value);
                      if (d) setSchedDepartment(d.department);
                      setSchedTime('');
                    }}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {activeDoctors.map((docItem) => (
                      <option key={docItem.id} value={docItem.name}>
                        {docItem.name} ({formatCurrency(docItem.consultationFee)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Appointment Date *</label>
                  <input
                    type="date"
                    min={todayIso}
                    value={schedDate}
                    onChange={(e) => {
                      setSchedDate(e.target.value);
                      setSchedTime('');
                    }}
                    required
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1.5">Available Time Slots *</label>
                {scheduleSlots.closedReason ? (
                  <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[11px]">
                    {scheduleSlots.closedReason}
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5 max-h-40 overflow-y-auto p-1">
                    {scheduleSlots.slots.map((slot) => (
                      <button
                        key={slot.slotId}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => setSchedTime(slot.time)}
                        className={`py-1.5 px-2 rounded-md border font-mono text-[11px] ${
                          !slot.available
                            ? 'bg-slate-100 dark:bg-slate-800/40 text-slate-400 line-through cursor-not-allowed'
                            : schedTime === slot.time
                            ? 'bg-teal-600 border-teal-600 text-white font-bold cursor-pointer'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-teal-500 cursor-pointer'
                        }`}
                      >
                        {slot.time}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold mb-1">Appointment Note</label>
                <input
                  type="text"
                  value={schedSymptoms}
                  onChange={(e) => setSchedSymptoms(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setScheduleTarget(null)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isScheduling || !schedTime || Boolean(scheduleSlots.closedReason)}
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white font-semibold rounded-lg cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isScheduling && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Confirm Follow-up Slot</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Recall Attempt Modal */}
      {recallTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-xs">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Record Patient Recall Attempt
                </h3>
                <p className="text-[11px] text-slate-500">
                  {recallTarget.patientName} · Recommended{' '}
                  {formatDate(recallTarget.recommendedDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !isRecordingRecall && setRecallTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRecallSubmit} className="p-5 space-y-3.5">
              {recallError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{recallError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Attempt Date *</label>
                  <input
                    type="date"
                    required
                    value={recallDate}
                    onChange={(e) => setRecallDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Contact Method *</label>
                  <select
                    value={recallMethod}
                    onChange={(e) => setRecallMethod(e.target.value as RecallMethod)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {RECALL_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Outreach Outcome *</label>
                <select
                  value={recallOutcome}
                  onChange={(e) => setRecallOutcome(e.target.value as RecallOutcome)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {RECALL_OUTCOMES.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  Operational Staff Notes (Internal Staff Only)
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={recallNotes}
                  onChange={(e) => setRecallNotes(e.target.value)}
                  placeholder="Neutral outreach note (e.g. Patient requested callback tomorrow morning)"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setRecallTarget(null)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRecordingRecall}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-lg cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isRecordingRecall && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Recall Log</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Follow-up Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-5 space-y-3.5 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Cancel Follow-up Recommendation
              </h3>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              Cancel recommended follow-up for <strong>{cancelTarget.patientName}</strong> (
              {formatDate(cancelTarget.recommendedDate)})?
            </p>
            <input
              type="text"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Cancellation reason (optional)"
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="px-3.5 py-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Keep
              </button>
              <button
                type="button"
                disabled={isUpdatingStatus}
                onClick={handleConfirmCancel}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold rounded-lg cursor-pointer disabled:opacity-50"
              >
                {isUpdatingStatus ? 'Cancelling...' : 'Confirm Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Share Patient Health Education Guide Modal */}
      {shareEducationTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Follow-Up Health Education Guide
              </h3>
              <button
                type="button"
                onClick={() => setShareEducationTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ShareEducationPanel
              patient={{
                id: shareEducationTarget.patientId,
                patientId: shareEducationTarget.patientCode || shareEducationTarget.patientId,
                name: shareEducationTarget.patientName,
                branchId: (shareEducationTarget as any).branchId || 'branch-main',
                status: 'Active',
              }}
              context="FollowUp"
              followUpId={shareEducationTarget.id}
              compact
            />
          </div>
        </div>
      )}
    </div>
  );
};
