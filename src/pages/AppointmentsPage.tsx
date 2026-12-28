import React, { useState, useRef } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { Appointment, AppointmentType, AppointmentStatus, Patient } from '../types/clinic';
import { AddPatientModal } from '../components/patients/AddPatientModal';
import { FollowUpCareTab } from '../components/appointments/FollowUpCareTab';
import { ReceptionDeskSection } from '../components/appointments/ReceptionDeskSection';
import { WalkInModal } from '../components/appointments/WalkInModal';
import {
  QueueReasonActionMode,
  QueueReasonModal,
  RoomAssignmentModal,
  WaitingRoomDisplayModal,
} from '../components/appointments/QueueControlModals';
import {
  PatientJourneyTimelineModal,
  VisitCoordinationAndInstructionsSection,
} from '../components/appointments/PatientJourneyPanel';
import { canRoleAccessFollowUpModule } from '../lib/followUpCare';
import {
  canDoctorServeBranch,
  canStaffAccessBranch,
  resolveRecordBranchId,
} from '../lib/branchIsolation';
import {
  canActorManageReceptionQueue,
  ReceptionActor,
  selectNextPatientToCall,
} from '../lib/receptionQueue';
import {
  Calendar,
  Plus,
  Search,
  CheckCircle2,
  Stethoscope,
  X,
  AlertCircle,
  Play,
  UserPlus,
  CalendarDays,
  ListOrdered,
  Loader2,
  CalendarClock,
  XCircle,
  CalendarCheck2,
  PhoneCall,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Building2,
  CalendarRange,
  Clock,
  DoorOpen,
  UserCheck,
  RotateCcw,
  UserX,
  Volume2,
  PauseCircle,
  Route,
  SlidersHorizontal,
} from 'lucide-react';
import {
  INITIAL_BRANCH_OPERATING_CONFIGS,
  INITIAL_CLINIC_HOLIDAYS,
  getEffectiveBranchOperatingHours,
  getBranchHolidayClosureForDate,
  isBranchOpenOnDateAndTime,
  detectAffectedAppointmentsOnScheduleChange,
  aggregateCalendarOperationalMetrics,
  getWeekdayFromDate,
} from '../lib/clinicCalendar';
import { BranchOperatingHoursConfig, ClinicHolidayClosure } from '../types/clinic';

interface AppointmentsPageProps {
  onStartConsultation?: (appointment: Appointment) => void;
}

export const AppointmentsPage: React.FC<AppointmentsPageProps> = ({
  onStartConsultation,
}) => {
  const { t } = useLanguage();
  const { currentUser } = useAuth();
  const canAccessFollowUps = canRoleAccessFollowUpModule(currentUser?.role);
  const {
    appointments,
    patients,
    doctors,
    branches,
    activeBranchId,
    clinicSettings,
    automationSettings,
    departments,
    consultationRooms,
    resourceBookings,
    rolePermissions,
    bookAppointment,
    updateAppointmentStatus,
    rescheduleAppointment,
    checkInAppointment,
    transitionQueueEntry,
    callNextQueuePatient,
    assignRoomToAppointment,
    getWaitingRoomDisplay,
    getReceptionMetrics,
    patientVisitInstructions,
    getWaitingRoomDisplayConfigForBranch,
    updateWaitingRoomPrivacyConfig,
    saveWaitingRoomAnnouncement,
    createPatientInstructionDraft,
    approvePublishPatientInstruction,
    archivePatientInstructionRecord,
    confirmPortalAppointmentBooking,
    reviewPortalRescheduleRequest,
    getPatientJourneyTimeline,
    getVisitCoordinationSummary,
    formatDate,
    formatTime,
    formatCurrency,
    getClinicToday,
  } = useData();

  const receptionActor: ReceptionActor | null = currentUser
    ? {
        uid: currentUser.uid || currentUser.staffId || currentUser.name,
        name: currentUser.name,
        role: currentUser.role,
        branchId: currentUser.branchId,
        branchIds: currentUser.branchIds,
      }
    : null;
  const canManageReceptionQueue = canActorManageReceptionQueue(
    receptionActor,
    'edit',
    rolePermissions
  );
  const canCreateWalkIn = canActorManageReceptionQueue(
    receptionActor,
    'create',
    rolePermissions
  );

  const activeBranches = branches.filter((b) => b.active);
  const activeDoctors = doctors.filter((d) => d.active);
  const defaultDoc = activeDoctors[0] || doctors[0];

  const [activeTab, setActiveTab] = useState<
    'queue' | 'journey' | 'calendar' | 'availability' | 'followups' | 'recalls'
  >('queue');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDoctor, setSelectedDoctor] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>('all');
  const [isBookModalOpen, setIsBookModalOpen] = useState(false);
  const [isNewPatientModalOpen, setIsNewPatientModalOpen] = useState(false);
  const [newPatientIntent, setNewPatientIntent] = useState<'book' | 'walkin'>('book');
  const [isWalkInModalOpen, setIsWalkInModalOpen] = useState(false);
  const [walkInInitialPatientId, setWalkInInitialPatientId] = useState<string | undefined>(undefined);
  const [isWaitingDisplayOpen, setIsWaitingDisplayOpen] = useState(false);
  const [waitingDisplayBranchId, setWaitingDisplayBranchId] = useState<string>(activeBranchId || 'branch-main');
  const [roomAssignTarget, setRoomAssignTarget] = useState<Appointment | null>(null);
  const [journeyAppointmentId, setJourneyAppointmentId] = useState<string | null>(null);
  const [reasonModalTarget, setReasonModalTarget] = useState<{
    appointment: Appointment;
    mode: QueueReasonActionMode;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const isSubmittingRef = useRef(false);
  const isActionSubmittingRef = useRef(false);
  const appointmentIdempotencyKeyRef = useRef<string>(
    `apt_idem_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
  );

  // Phase 53 Calendar State
  const [calendarViewMode, setCalendarViewMode] = useState<'month' | 'week' | 'day'>('month');
  const [calendarSelectedDate, setCalendarSelectedDate] = useState<string>(getClinicToday());
  const [calendarDeptFilter, setCalendarDeptFilter] = useState<string>('all');
  const [branchOperatingConfigs] = useState<BranchOperatingHoursConfig[]>(INITIAL_BRANCH_OPERATING_CONFIGS);
  const [clinicHolidays] = useState<ClinicHolidayClosure[]>(INITIAL_CLINIC_HOLIDAYS);

  // Phase 53 Schedule Impact Analyzer Modal State
  const [isImpactModalOpen, setIsImpactModalOpen] = useState(false);
  const [impactBranchId, setImpactBranchId] = useState(activeBranchId || 'branch-main');
  const [impactReason, setImpactReason] = useState('Deep Sanitization & Equipment Upgrade');
  const [impactStartDate, setImpactStartDate] = useState(getClinicToday());
  const [impactEndDate, setImpactEndDate] = useState(getClinicToday());
  const [impactIsClosed, setImpactIsClosed] = useState(true);

  // Reschedule modal state
  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(null);
  const [rescheduleBranchId, setRescheduleBranchId] = useState('');
  const [rescheduleDoctorName, setRescheduleDoctorName] = useState('');
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);
  const [isRescheduling, setIsRescheduling] = useState(false);
  const isRescheduleSubmittingRef = useRef(false);
  const rescheduleIdempotencyKeyRef = useRef<string>(
    `apt_resched_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
  );

  // Cancel confirmation modal state
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const isCancelSubmittingRef = useRef(false);

  // New appointment form state
  const [bookingBranchId, setBookingBranchId] = useState(activeBranchId);
  const [selectedPatientId, setSelectedPatientId] = useState(patients[0]?.id || '');
  const [doctorName, setDoctorName] = useState(defaultDoc?.name || 'Dr. Rajesh Sharma');
  const [department, setDepartment] = useState(
    defaultDoc?.department || 'General Internal Medicine'
  );
  const [date, setDate] = useState(getClinicToday());
  const [time, setTime] = useState('11:30 AM');
  const [type, setType] = useState<AppointmentType>('Consultation');
  const [symptoms, setSymptoms] = useState('');
  const [fee, setFee] = useState<number>(
    defaultDoc?.consultationFee ?? clinicSettings.defaultConsultationFee
  );

  const bookingBranchDoctors = (activeDoctors.length > 0 ? activeDoctors : doctors).filter((d) =>
    canDoctorServeBranch(d, bookingBranchId)
  );
  const rescheduleBranchDoctors = (activeDoctors.length > 0 ? activeDoctors : doctors).filter((d) =>
    canDoctorServeBranch(d, rescheduleBranchId || activeBranchId)
  );

  // Filters (respecting branch authorization & queue status)
  const filteredAppointments = appointments
    .filter((apt) => {
      const aptBranch = resolveRecordBranchId(apt.branchId);
      if (!canStaffAccessBranch(receptionActor, aptBranch)) return false;

      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        apt.patientName.toLowerCase().includes(q) ||
        apt.doctorName.toLowerCase().includes(q) ||
        apt.tokenNumber.toString().includes(q) ||
        apt.patientPhone.includes(q);

      const matchesDoctor = selectedDoctor === 'all' || apt.doctorName === selectedDoctor;
      const matchesStatus = selectedStatus === 'all' || apt.status === selectedStatus;
      const matchesBranch =
        selectedBranchFilter === 'all' || aptBranch === selectedBranchFilter;

      return matchesSearch && matchesDoctor && matchesStatus && matchesBranch;
    })
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || a.tokenNumber - b.tokenNumber);

  const effectiveMetricsBranchId =
    selectedBranchFilter !== 'all'
      ? selectedBranchFilter
      : currentUser?.role === 'Admin'
      ? 'all'
      : activeBranchId;
  const receptionMetrics = getReceptionMetrics({
    branchId: effectiveMetricsBranchId,
    date: getClinicToday(),
  });
  const waitingDisplayProjection = getWaitingRoomDisplay({
    branchId: waitingDisplayBranchId || activeBranchId,
    date: getClinicToday(),
  });

  const handleOpenBookModal = () => {
    setFormError(null);
    setBookingBranchId(activeBranchId);
    const docsForBranch = (activeDoctors.length > 0 ? activeDoctors : doctors).filter((d) =>
      canDoctorServeBranch(d, activeBranchId)
    );
    if (docsForBranch.length > 0) {
      setDoctorName(docsForBranch[0].name);
      setDepartment(docsForBranch[0].department);
      setFee(docsForBranch[0].consultationFee);
    }
    setDate(getClinicToday());
    setIsBookModalOpen(true);
  };

  const handleBookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current || isSaving) return;
    isSubmittingRef.current = true;
    setFormError(null);

    const pat = patients.find((p) => p.id === selectedPatientId);
    if (!pat) {
      setFormError('Please select a valid registered patient.');
      isSubmittingRef.current = false;
      return;
    }

    const chosenDoctor = doctors.find((d) => d.name === doctorName);
    setIsSaving(true);
    try {
      await bookAppointment({
        patientId: pat.id,
        patientName: pat.name,
        patientPhone: pat.phone,
        doctorId: chosenDoctor?.id,
        doctorName,
        department,
        date,
        time,
        type,
        symptoms: symptoms.trim() || 'General OPD follow-up',
        fee,
        durationMinutes:
          chosenDoctor?.slotDurationMinutes || clinicSettings.defaultSlotDurationMinutes || 15,
        idempotencyKey: appointmentIdempotencyKeyRef.current,
        branchId: bookingBranchId,
      });

      appointmentIdempotencyKeyRef.current = `apt_idem_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      setIsBookModalOpen(false);
      setSymptoms('');
    } catch (err: any) {
      setFormError(err?.message || 'Error booking appointment slot');
    } finally {
      isSubmittingRef.current = false;
      setIsSaving(false);
    }
  };

  const handleQuickCheckIn = async (apt: Appointment) => {
    if (isActionSubmittingRef.current || actionBusyId) return;
    isActionSubmittingRef.current = true;
    setActionError(null);
    setActionNotice(null);
    setActionBusyId(apt.id);
    try {
      const updated = await checkInAppointment({
        appointmentId: apt.id,
        expectedBranchId: resolveRecordBranchId(apt.branchId),
        enterWaitingQueue: true,
      });
      setActionNotice(
        `Token #${updated.tokenNumber} (${updated.patientName}) checked in · ${updated.arrivalStatus || 'On Time'} · Status: ${updated.status}`
      );
    } catch (err: any) {
      setActionError(err?.message || 'Unable to check in patient.');
    } finally {
      isActionSubmittingRef.current = false;
      setActionBusyId(null);
    }
  };

  const handleCallNextHeader = async () => {
    if (isActionSubmittingRef.current || actionBusyId) return;
    isActionSubmittingRef.current = true;
    setActionError(null);
    setActionNotice(null);
    setActionBusyId('call-next-header');
    try {
      const targetBranchId =
        selectedBranchFilter !== 'all' ? selectedBranchFilter : activeBranchId;
      const called = await callNextQueuePatient({
        branchId: targetBranchId,
        date: getClinicToday(),
        doctorName: selectedDoctor !== 'all' ? selectedDoctor : undefined,
      });
      setActionNotice(
        `Called Token #${called.tokenNumber} (${called.doctorName})${called.assignedRoomNumber ? ` to ${called.assignedRoomNumber}` : ''}.`
      );
    } catch (err: any) {
      setActionError(err?.message || 'No eligible waiting token found to call.');
    } finally {
      isActionSubmittingRef.current = false;
      setActionBusyId(null);
    }
  };

  const handleCallSpecificAppointment = async (apt: Appointment) => {
    if (isActionSubmittingRef.current || actionBusyId) return;
    const branchId = resolveRecordBranchId(apt.branchId);
    try {
      const check = selectNextPatientToCall({
        appointments,
        branchId,
        date: apt.date,
        doctorName: apt.doctorName,
        targetAppointmentId: apt.id,
      });
      if (check.wasOutOfOrder) {
        setReasonModalTarget({ appointment: apt, mode: 'call_skip' });
        return;
      }
      isActionSubmittingRef.current = true;
      setActionError(null);
      setActionNotice(null);
      setActionBusyId(apt.id);
      const called = await callNextQueuePatient({
        branchId,
        date: apt.date,
        doctorName: apt.doctorName,
        targetAppointmentId: apt.id,
      });
      setActionNotice(`Called Token #${called.tokenNumber} to ${called.assignedRoomNumber || 'consultation queue'}.`);
    } catch (err: any) {
      if (String(err?.message || '').toLowerCase().includes('skip reason')) {
        setReasonModalTarget({ appointment: apt, mode: 'call_skip' });
      } else {
        setActionError(err?.message || 'Failed to call waiting patient.');
      }
    } finally {
      isActionSubmittingRef.current = false;
      setActionBusyId(null);
    }
  };

  const handleQueueStatusChange = async (
    apt: Appointment,
    nextStatus: AppointmentStatus,
    options?: { reason?: string; isManualAdjustment?: boolean }
  ) => {
    if (isActionSubmittingRef.current || actionBusyId) return;
    isActionSubmittingRef.current = true;
    setActionError(null);
    setActionNotice(null);
    setActionBusyId(apt.id);
    try {
      const updated = await transitionQueueEntry({
        appointmentId: apt.id,
        nextStatus,
        reason: options?.reason,
        isManualAdjustment: options?.isManualAdjustment,
      });
      setActionNotice(
        `Token #${updated.tokenNumber} updated to ${updated.status}.`
      );
      if (nextStatus === 'Completed' && onStartConsultation) {
        onStartConsultation(updated);
      }
    } catch (err: any) {
      setActionError(err?.message || 'Failed to update queue status.');
    } finally {
      isActionSubmittingRef.current = false;
      setActionBusyId(null);
    }
  };

  const handleQueueReasonSubmit = async (reason: string) => {
    if (!reasonModalTarget) return;
    const { appointment, mode } = reasonModalTarget;
    if (mode === 'call_skip') {
      const called = await callNextQueuePatient({
        branchId: resolveRecordBranchId(appointment.branchId),
        date: appointment.date,
        doctorName: appointment.doctorName,
        targetAppointmentId: appointment.id,
        skipReason: reason,
      });
      setActionNotice(`Called Token #${called.tokenNumber} (${reason}).`);
      return;
    }
    if (mode === 'temp_unavailable') {
      await transitionQueueEntry({
        appointmentId: appointment.id,
        nextStatus: 'Waiting',
        reason,
      });
      setActionNotice(`Token #${appointment.tokenNumber} returned to Waiting (${reason}).`);
      return;
    }
    if (mode === 'no_show') {
      await transitionQueueEntry({
        appointmentId: appointment.id,
        nextStatus: 'No Show',
        reason,
      });
      setActionNotice(`Token #${appointment.tokenNumber} marked No Show.`);
      return;
    }
    if (mode === 'pause_queue') {
      await transitionQueueEntry({
        appointmentId: appointment.id,
        nextStatus: 'Paused',
        reason,
      });
      setActionNotice(`Token #${appointment.tokenNumber} paused in queue (${reason}).`);
      return;
    }
    if (mode === 'manual_reinstate' || mode === 'manual_pause_consult') {
      await transitionQueueEntry({
        appointmentId: appointment.id,
        nextStatus: 'Waiting',
        reason,
        isManualAdjustment: true,
      });
      setActionNotice(`Token #${appointment.tokenNumber} adjusted to Waiting (${reason}).`);
      return;
    }
    if (mode === 'manual_correction') {
      const targetStatus: AppointmentStatus =
        appointment.status === 'No Show' || appointment.status === 'Paused'
          ? 'Waiting'
          : appointment.status;
      await transitionQueueEntry({
        appointmentId: appointment.id,
        nextStatus: targetStatus,
        reason,
        isManualAdjustment: true,
      });
      setActionNotice(`Manual queue adjustment recorded for Token #${appointment.tokenNumber} (${reason}).`);
    }
  };

  const openRescheduleModal = (apt: Appointment) => {
    setRescheduleTarget(apt);
    setRescheduleBranchId(resolveRecordBranchId(apt.branchId));
    setRescheduleDoctorName(apt.doctorName);
    setRescheduleDate(apt.date);
    setRescheduleTime(apt.time);
    setRescheduleReason('');
    setRescheduleError(null);
    rescheduleIdempotencyKeyRef.current = `apt_resched_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget || isRescheduleSubmittingRef.current || isRescheduling) return;
    isRescheduleSubmittingRef.current = true;
    setRescheduleError(null);
    setIsRescheduling(true);
    try {
      const chosenDoctor = doctors.find((d) => d.name === rescheduleDoctorName);
      await rescheduleAppointment(
        rescheduleTarget.id,
        rescheduleDate,
        rescheduleTime,
        rescheduleReason,
        rescheduleDoctorName,
        chosenDoctor?.id,
        rescheduleIdempotencyKeyRef.current,
        rescheduleBranchId || resolveRecordBranchId(rescheduleTarget.branchId)
      );
      rescheduleIdempotencyKeyRef.current = `apt_resched_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      setRescheduleTarget(null);
      setRescheduleReason('');
    } catch (err: any) {
      setRescheduleError(err?.message || 'Unable to reschedule appointment.');
    } finally {
      isRescheduleSubmittingRef.current = false;
      setIsRescheduling(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget || isCancelSubmittingRef.current || isCancelling) return;
    isCancelSubmittingRef.current = true;
    setCancelError(null);
    setIsCancelling(true);
    try {
      await updateAppointmentStatus(cancelTarget.id, 'Cancelled');
      setCancelTarget(null);
    } catch (err: any) {
      setCancelError(err?.message || 'Unable to cancel appointment.');
    } finally {
      isCancelSubmittingRef.current = false;
      setIsCancelling(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header and Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.nav.appointments} & Queue Management
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Live OPD tokens, specialist schedules, and walk-in triage · Date: {formatDate(getClinicToday())} ({clinicSettings.timezone})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setNewPatientIntent('book');
              setIsNewPatientModalOpen(true);
            }}
            className="min-h-[38px] px-3 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <UserPlus className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span>Register Patient</span>
          </button>
          <button
            type="button"
            onClick={handleOpenBookModal}
            className="min-h-[38px] px-4 py-2 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>{t.dashboard.bookAppointment}</span>
          </button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/70 rounded-xl overflow-x-auto md:flex-wrap max-w-5xl">
        <button
          type="button"
          onClick={() => setActiveTab('queue')}
          className={`min-h-[38px] py-2 px-3 text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'queue'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <ListOrdered className="w-3.5 h-3.5 shrink-0" />
          <span>Live Queue Dashboard</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('journey')}
          className={`min-h-[38px] py-2 px-3 text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'journey'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Route className="w-3.5 h-3.5 shrink-0" />
          <span>{t.patientJourney?.tabTitle || 'Journey & Instructions'}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('calendar')}
          className={`min-h-[38px] py-2 px-3 text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'calendar'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5 shrink-0" />
          <span>Calendar & Schedule</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('availability')}
          className={`min-h-[38px] py-2 px-3 text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'availability'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Stethoscope className="w-3.5 h-3.5 shrink-0" />
          <span>Doctor Rosters</span>
        </button>
        {canAccessFollowUps && (
          <>
            <button
              type="button"
              onClick={() => setActiveTab('followups')}
              className={`min-h-[38px] py-2 px-3 text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'followups'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CalendarCheck2 className="w-3.5 h-3.5 shrink-0" />
              <span>Follow-ups</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('recalls')}
              className={`min-h-[38px] py-2 px-3 text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'recalls'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <PhoneCall className="w-3.5 h-3.5 shrink-0" />
              <span>Patient Recall</span>
            </button>
          </>
        )}
      </div>

      {/* Tab Content: Follow-ups / Recalls / Journey / Availability / Calendar / Queue */}
      {activeTab === 'followups' || activeTab === 'recalls' ? (
        <FollowUpCareTab mode={activeTab} />
      ) : activeTab === 'journey' && currentUser ? (
        <VisitCoordinationAndInstructionsSection
          viewerRole={currentUser.role}
          branches={branches.filter((b) => canStaffAccessBranch(receptionActor, b.id))}
          doctors={doctors}
          selectedBranchFilter={selectedBranchFilter}
          coordinationSummary={getVisitCoordinationSummary({
            branchScope: selectedBranchFilter !== 'all' ? selectedBranchFilter : undefined,
            date: getClinicToday(),
          })}
          instructions={patientVisitInstructions}
          onViewTimeline={(appointmentId) => setJourneyAppointmentId(appointmentId)}
          onCreateInstructionDraft={createPatientInstructionDraft}
          onApprovePublishInstruction={approvePublishPatientInstruction}
          onArchiveInstruction={archivePatientInstructionRecord}
        />
      ) : activeTab === 'availability' ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Specialist Doctor Availability &amp; Shift Rosters ({clinicSettings.timezone})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {doctors.map((docItem) => (
              <div
                key={docItem.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white text-sm">
                    {docItem.name}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                      docItem.active
                        ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {docItem.active ? 'Active / On Roster' : 'Inactive'}
                  </span>
                </div>
                <p className="text-slate-500">
                  {docItem.department}
                  {docItem.roomNumber ? ` · ${docItem.roomNumber}` : ''}
                  {docItem.qualification ? ` · ${docItem.qualification}` : ''}
                </p>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 space-y-1">
                  <div>
                    Working Days: {docItem.workingDays.join(', ')} ({docItem.workingHours})
                  </div>
                  <div>
                    Slot Duration: {docItem.slotDurationMinutes} mins · Max Daily Capacity: {docItem.maxDailyCapacity} patients · Fee: {formatCurrency(docItem.consultationFee)}
                  </div>
                  {docItem.breakTime && <div>Break: {docItem.breakTime}</div>}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : activeTab === 'calendar' ? (() => {
        const todayStr = getClinicToday();
        const baseDate = calendarSelectedDate || todayStr;
        const [calY, calM, calD] = baseDate.split('-').map(Number);
        const yearNum = calY || 2026;
        const monthNum = calM || 1;
        const dayNumSelected = calD || 1;

        // Month metadata
        const monthLabel = new Intl.DateTimeFormat('en-US', {
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC',
        }).format(new Date(Date.UTC(yearNum, monthNum - 1, 1)));
        const firstWeekday = new Date(Date.UTC(yearNum, monthNum - 1, 1)).getUTCDay();
        const daysInMonth = new Date(Date.UTC(yearNum, monthNum, 0)).getUTCDate();
        const monthPrefix = `${String(yearNum).padStart(4, '0')}-${String(monthNum).padStart(2, '0')}`;
        const monthStartDate = `${monthPrefix}-01`;
        const monthEndDate = `${monthPrefix}-${String(daysInMonth).padStart(2, '0')}`;

        // Compute metrics for month
        const metrics = aggregateCalendarOperationalMetrics({
          startDate: monthStartDate,
          endDate: monthEndDate,
          branches: selectedBranchFilter === 'all' ? activeBranches : activeBranches.filter((b) => b.id === selectedBranchFilter),
          configs: branchOperatingConfigs,
          holidays: clinicHolidays,
          appointments,
        });

        // Filtered appointments
        const calendarFilteredAppointments = appointments.filter((a) => {
          if (a.status === 'Cancelled') return false;
          if (selectedBranchFilter !== 'all' && resolveRecordBranchId(a.branchId) !== selectedBranchFilter) return false;
          if (selectedDoctor !== 'all' && a.doctorName !== selectedDoctor) return false;
          if (calendarDeptFilter !== 'all' && a.department !== calendarDeptFilter) return false;
          return true;
        });

        // Date navigation helpers
        const handlePrev = () => {
          const dt = new Date(Date.UTC(yearNum, monthNum - 1, dayNumSelected));
          if (calendarViewMode === 'month') {
            dt.setUTCMonth(dt.getUTCMonth() - 1);
          } else if (calendarViewMode === 'week') {
            dt.setUTCDate(dt.getUTCDate() - 7);
          } else {
            dt.setUTCDate(dt.getUTCDate() - 1);
          }
          const y = dt.getUTCFullYear();
          const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
          const d = String(dt.getUTCDate()).padStart(2, '0');
          setCalendarSelectedDate(`${y}-${m}-${d}`);
        };

        const handleNext = () => {
          const dt = new Date(Date.UTC(yearNum, monthNum - 1, dayNumSelected));
          if (calendarViewMode === 'month') {
            dt.setUTCMonth(dt.getUTCMonth() + 1);
          } else if (calendarViewMode === 'week') {
            dt.setUTCDate(dt.getUTCDate() + 7);
          } else {
            dt.setUTCDate(dt.getUTCDate() + 1);
          }
          const y = dt.getUTCFullYear();
          const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
          const d = String(dt.getUTCDate()).padStart(2, '0');
          setCalendarSelectedDate(`${y}-${m}-${d}`);
        };

        const handleToday = () => {
          setCalendarSelectedDate(todayStr);
        };

        // Week calculation
        const dtCurrent = new Date(Date.UTC(yearNum, monthNum - 1, dayNumSelected));
        const dayOfWeekIndex = dtCurrent.getUTCDay(); // 0 = Sun
        // Start week on Monday
        const diffToMonday = (dayOfWeekIndex + 6) % 7;
        const mondayDt = new Date(dtCurrent);
        mondayDt.setUTCDate(dtCurrent.getUTCDate() - diffToMonday);

        const weekDays = Array.from({ length: 7 }).map((_, i) => {
          const d = new Date(mondayDt);
          d.setUTCDate(mondayDt.getUTCDate() + i);
          const y = d.getUTCFullYear();
          const m = String(d.getUTCMonth() + 1).padStart(2, '0');
          const day = String(d.getUTCDate()).padStart(2, '0');
          return `${y}-${m}-${day}`;
        });

        const activeTargetBranchId = selectedBranchFilter === 'all' ? (activeBranchId || 'branch-main') : selectedBranchFilter;
        const currentBranchObj = branches.find((b) => b.id === activeTargetBranchId) || branches[0];

        return (
          <div className="space-y-4">
            {/* 1. Operational Calendar Summary Metrics (Phase 53 Dashboard) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-xs">
                <div className="text-[11px] font-semibold text-slate-500 uppercase">Open Days</div>
                <div className="text-xl font-bold text-teal-600 dark:text-teal-400 mt-1">
                  {metrics.openDaysCount}
                </div>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-xs">
                <div className="text-[11px] font-semibold text-slate-500 uppercase">Closed Days</div>
                <div className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-1">
                  {metrics.closedDaysCount}
                </div>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-xs">
                <div className="text-[11px] font-semibold text-slate-500 uppercase">Upcoming Holidays</div>
                <div className="text-xl font-bold text-purple-600 dark:text-purple-400 mt-1">
                  {metrics.upcomingHolidaysCount}
                </div>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-xs">
                <div className="text-[11px] font-semibold text-slate-500 uppercase">Slot Capacity</div>
                <div className="text-xl font-bold text-blue-600 dark:text-blue-400 mt-1">
                  {metrics.availableCapacityCount}
                </div>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-xs">
                <div className="text-[11px] font-semibold text-slate-500 uppercase">Fully Booked Days</div>
                <div className="text-xl font-bold text-slate-800 dark:text-slate-200 mt-1">
                  {metrics.fullyBookedDaysCount}
                </div>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-xs">
                <div className="text-[11px] font-semibold text-slate-500 uppercase">Schedule Conflicts</div>
                <div className="text-xl font-bold text-rose-600 dark:text-rose-400 mt-1">
                  {metrics.scheduleConflictsCount}
                </div>
              </div>
            </div>

            {/* 2. Calendar Header Controls & Filters */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs space-y-3">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5 border border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => setCalendarViewMode('month')}
                      className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        calendarViewMode === 'month'
                          ? 'bg-white dark:bg-slate-900 text-teal-600 dark:text-teal-400 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      Month
                    </button>
                    <button
                      type="button"
                      onClick={() => setCalendarViewMode('week')}
                      className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        calendarViewMode === 'week'
                          ? 'bg-white dark:bg-slate-900 text-teal-600 dark:text-teal-400 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      Week
                    </button>
                    <button
                      type="button"
                      onClick={() => setCalendarViewMode('day')}
                      className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        calendarViewMode === 'day'
                          ? 'bg-white dark:bg-slate-900 text-teal-600 dark:text-teal-400 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      Day
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handlePrev}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                      title="Previous"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleToday}
                      className="px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={handleNext}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                      title="Next"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 dark:text-white ml-2">
                    {calendarViewMode === 'month'
                      ? monthLabel
                      : calendarViewMode === 'week'
                      ? `Week of ${weekDays[0]} — ${weekDays[6]}`
                      : `${getWeekdayFromDate(baseDate)}, ${baseDate}`}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter by branch"
                    value={selectedBranchFilter}
                    onChange={(e) => setSelectedBranchFilter(e.target.value)}
                    className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-hidden cursor-pointer"
                  >
                    <option value="all">All Branches</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} · {b.name}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by doctor"
                    value={selectedDoctor}
                    onChange={(e) => setSelectedDoctor(e.target.value)}
                    className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-hidden cursor-pointer"
                  >
                    <option value="all">All Doctors</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by department"
                    value={calendarDeptFilter}
                    onChange={(e) => setCalendarDeptFilter(e.target.value)}
                    className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-hidden cursor-pointer"
                  >
                    <option value="all">All Departments</option>
                    {departments.map((dept) => (
                      <option key={dept.id} value={dept.name}>
                        {dept.name}
                      </option>
                    ))}
                  </select>

                  {(currentUser?.role === 'Admin' || currentUser?.role === 'Doctor') && (
                    <button
                      type="button"
                      onClick={() => setIsImpactModalOpen(true)}
                      className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 flex items-center gap-1.5 cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Impact Analyzer</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 border-t border-slate-100 dark:border-slate-800 pt-2.5">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-teal-500" />
                  <span>Open Operating Shift</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  <span>Weekly Closed Day</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-purple-500" />
                  <span>Holiday / Special Closure</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-blue-500" />
                  <span>Half-Day / Special Hours</span>
                </span>
                <span className="ml-auto font-mono text-slate-400">
                  Timezone: {currentBranchObj?.timezone || clinicSettings.timezone}
                </span>
              </div>
            </div>

            {/* 3. View Renderers */}
            {calendarViewMode === 'month' && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs space-y-2">
                <div className="grid grid-cols-7 gap-2 text-center text-xs font-bold text-slate-400 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <div>Sun</div>
                  <div>Mon</div>
                  <div>Tue</div>
                  <div>Wed</div>
                  <div>Thu</div>
                  <div>Fri</div>
                  <div>Sat</div>
                </div>

                <div className="grid grid-cols-7 gap-2">
                  {Array.from({ length: firstWeekday }).map((_, i) => (
                    <div key={`pad-${i}`} className="p-2 min-h-[92px] rounded-lg bg-slate-50/50 dark:bg-slate-800/20" />
                  ))}

                  {Array.from({ length: daysInMonth }).map((_, i) => {
                    const dNum = i + 1;
                    const dateKey = `${monthPrefix}-${String(dNum).padStart(2, '0')}`;
                    const isToday = dateKey === todayStr;
                    const isSelected = dateKey === baseDate;

                    const holidayClosure = getBranchHolidayClosureForDate({
                      branchId: activeTargetBranchId,
                      date: dateKey,
                      holidays: clinicHolidays,
                    });

                    const effHours = getEffectiveBranchOperatingHours({
                      branchId: activeTargetBranchId,
                      date: dateKey,
                      configs: branchOperatingConfigs,
                      fallbackBranch: currentBranchObj,
                    });

                    const dayApts = calendarFilteredAppointments.filter((a) => a.date === dateKey);
                    const bookedCount = dayApts.length;

                    return (
                      <button
                        type="button"
                        key={dateKey}
                        onClick={() => {
                          setCalendarSelectedDate(dateKey);
                          setCalendarViewMode('day');
                        }}
                        aria-label={`${dateKey}${bookedCount > 0 ? `, ${bookedCount} booked` : ''}`}
                        className={`w-full p-2.5 rounded-lg border text-left min-h-[96px] flex flex-col justify-between transition-all cursor-pointer hover:border-teal-400 ${
                          isSelected
                            ? 'border-teal-500 ring-2 ring-teal-500/20 bg-teal-50/30 dark:bg-teal-950/20'
                            : isToday
                            ? 'border-teal-400 bg-teal-50/20 dark:bg-teal-950/10'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                        }`}
                      >
                        <div className="w-full flex items-center justify-between">
                          <span
                            className={`font-mono text-xs font-bold ${
                              isToday
                                ? 'text-teal-600 dark:text-teal-400'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {dNum}
                          </span>
                          {bookedCount > 0 && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full font-bold bg-teal-100 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300">
                              {bookedCount} booked
                            </span>
                          )}
                        </div>

                        <div className="w-full space-y-1 mt-1">
                          {holidayClosure && (
                            <div
                              className={`text-[9px] px-1.5 py-0.5 rounded font-semibold truncate ${
                                holidayClosure.closureType === 'Special Opening Day'
                                  ? 'bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                                  : holidayClosure.closureType === 'Half-Day Closure'
                                  ? 'bg-purple-100 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300'
                                  : 'bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                              }`}
                              title={`${holidayClosure.name} (${holidayClosure.closureType})`}
                            >
                              {holidayClosure.name}
                            </div>
                          )}

                          {!holidayClosure && !effHours.isOpen && (
                            <div className="text-[9px] px-1.5 py-0.5 rounded font-medium bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300">
                              Closed
                            </div>
                          )}

                          {!holidayClosure && effHours.isOpen && effHours.isOverride && (
                            <div className="text-[9px] px-1.5 py-0.5 rounded font-medium bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300">
                              Special Hours
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {calendarViewMode === 'week' && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
                <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
                  {weekDays.map((dateKey) => {
                    const isToday = dateKey === todayStr;
                    const isSelected = dateKey === baseDate;
                    const weekday = getWeekdayFromDate(dateKey);

                    const holidayClosure = getBranchHolidayClosureForDate({
                      branchId: activeTargetBranchId,
                      date: dateKey,
                      holidays: clinicHolidays,
                    });

                    const effHours = getEffectiveBranchOperatingHours({
                      branchId: activeTargetBranchId,
                      date: dateKey,
                      configs: branchOperatingConfigs,
                      fallbackBranch: currentBranchObj,
                    });

                    const dayApts = calendarFilteredAppointments.filter((a) => a.date === dateKey);

                    return (
                      <div
                        key={dateKey}
                        className={`rounded-xl border p-3 flex flex-col justify-between min-h-[320px] ${
                          isSelected
                            ? 'border-teal-500 bg-teal-50/20 dark:bg-teal-950/10'
                            : isToday
                            ? 'border-teal-400 bg-slate-50/50 dark:bg-slate-800/30'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                        }`}
                      >
                        <div className="border-b border-slate-100 dark:border-slate-800 pb-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                              {weekday.slice(0, 3)}
                            </span>
                            <span className="font-mono text-xs font-bold text-slate-500">
                              {dateKey.slice(5)}
                            </span>
                          </div>

                          <div className="mt-1">
                            {holidayClosure ? (
                              <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 block truncate">
                                {holidayClosure.name}
                              </span>
                            ) : !effHours.isOpen ? (
                              <span className="text-[10px] px-1.5 py-0.5 rounded font-medium bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 block">
                                Closed
                              </span>
                            ) : (
                              <span className="text-[9px] text-slate-500 font-mono block">
                                {effHours.intervals.map((iv) => `${iv.start}-${iv.end}`).join(', ')}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex-1 py-2 space-y-1.5 overflow-y-auto max-h-[220px]">
                          {dayApts.length === 0 ? (
                            <div className="text-[11px] text-slate-400 italic text-center py-6">
                              No bookings
                            </div>
                          ) : (
                            dayApts.map((apt) => (
                              <div
                                key={apt.id}
                                className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-0.5"
                              >
                                <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-200">
                                  <span>#{apt.tokenNumber} · {apt.time}</span>
                                  <span className="text-[10px] text-teal-600 dark:text-teal-400">
                                    {apt.status}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                                  {apt.patientName}
                                </div>
                                <div className="text-[10px] text-slate-400 truncate">
                                  {apt.doctorName}
                                </div>
                              </div>
                            ))
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setCalendarSelectedDate(dateKey);
                            setCalendarViewMode('day');
                          }}
                          className="w-full text-center text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:underline pt-2 border-t border-slate-100 dark:border-slate-800 cursor-pointer"
                        >
                          View Day Timeline →
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {calendarViewMode === 'day' && (() => {
              const dateKey = baseDate;
              const weekday = getWeekdayFromDate(dateKey);
              const holidayClosure = getBranchHolidayClosureForDate({
                branchId: activeTargetBranchId,
                date: dateKey,
                holidays: clinicHolidays,
              });

              const effHours = getEffectiveBranchOperatingHours({
                branchId: activeTargetBranchId,
                date: dateKey,
                configs: branchOperatingConfigs,
                fallbackBranch: currentBranchObj,
              });

              const dayApts = calendarFilteredAppointments.filter((a) => a.date === dateKey);

              return (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-4">
                  <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div>
                      <h4 className="text-base font-bold text-slate-900 dark:text-white">
                        {weekday}, {formatDate(dateKey)}
                      </h4>
                      <div className="text-xs text-slate-500 font-mono mt-0.5">
                        Branch: {currentBranchObj?.name} ({currentBranchObj?.code}) · Timezone: {currentBranchObj?.timezone}
                      </div>
                    </div>

                    <div>
                      {holidayClosure ? (
                        <div className="px-3 py-1 rounded-lg font-semibold text-xs bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                          {holidayClosure.name} ({holidayClosure.closureType})
                        </div>
                      ) : !effHours.isOpen ? (
                        <div className="px-3 py-1 rounded-lg font-semibold text-xs bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                          Weekly Closed Day
                        </div>
                      ) : (
                        <div className="px-3 py-1 rounded-lg font-semibold text-xs bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Operating Shifts: {effHours.intervals.map((iv) => `${iv.start} - ${iv.end}`).join(', ')}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {dayApts.length === 0 ? (
                    <div className="p-8 text-center text-slate-400 italic bg-slate-50 dark:bg-slate-800/30 rounded-xl">
                      No appointments scheduled for this date matching the current filters.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {dayApts.map((apt) => (
                        <div
                          key={apt.id}
                          className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-1.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-xs text-slate-900 dark:text-white">
                              Token #{apt.tokenNumber} · {apt.time}
                            </span>
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                                apt.status === 'Completed'
                                  ? 'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300'
                                  : apt.status === 'In Consultation'
                                  ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                                  : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {apt.status}
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                            {apt.patientName}
                          </div>
                          <div className="text-xs text-slate-500">
                            Dr. {apt.doctorName} · {apt.department}
                          </div>
                          {apt.symptoms && (
                            <div className="text-[11px] text-slate-400 italic truncate">
                              "{apt.symptoms}"
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        );
      })() : (
        <div className="space-y-4">
          {/* Phase 54 & 75 Reception Metrics, Digital Front Desk Triage & Quick Check-In */}
          <ReceptionDeskSection
            actor={receptionActor}
            todayIso={getClinicToday()}
            selectedBranchFilter={selectedBranchFilter}
            branches={branches}
            appointments={appointments}
            patients={patients}
            metrics={receptionMetrics}
            canManageQueue={canManageReceptionQueue}
            canCreateWalkIn={canCreateWalkIn}
            busyAppointmentId={actionBusyId}
            onQuickCheckIn={handleQuickCheckIn}
            onOpenWalkIn={(preselectedId) => {
              setWalkInInitialPatientId(preselectedId);
              setIsWalkInModalOpen(true);
            }}
            onCallNext={handleCallNextHeader}
            onOpenWaitingDisplay={() => {
              setWaitingDisplayBranchId(
                selectedBranchFilter !== 'all' ? selectedBranchFilter : activeBranchId
              );
              setIsWaitingDisplayOpen(true);
            }}
            onConfirmPortalBooking={async (apt, decision) => {
              setActionError(null);
              setActionBusyId(apt.id);
              try {
                await confirmPortalAppointmentBooking({ appointmentId: apt.id, decision });
                setActionNotice(
                  `Portal booking #${apt.tokenNumber} (${apt.patientName}) ${decision.toLowerCase()}.`
                );
              } catch (err: any) {
                setActionError(err?.message || 'Unable to update portal booking confirmation.');
              } finally {
                setActionBusyId(null);
              }
            }}
            onReviewReschedule={async (apt, decision) => {
              setActionError(null);
              setActionBusyId(apt.id);
              try {
                await reviewPortalRescheduleRequest({ appointmentId: apt.id, decision });
                setActionNotice(
                  `Reschedule request for Token #${apt.tokenNumber} ${decision.toLowerCase()}.`
                );
              } catch (err: any) {
                setActionError(err?.message || 'Unable to review reschedule request.');
              } finally {
                setActionBusyId(null);
              }
            }}
            onApproveCancellation={async (apt) => {
              setActionError(null);
              setActionBusyId(apt.id);
              try {
                await updateAppointmentStatus(apt.id, 'Cancelled');
                setActionNotice(
                  `Cancellation approved for Token #${apt.tokenNumber} (${apt.patientName}).`
                );
              } catch (err: any) {
                setActionError(err?.message || 'Unable to approve cancellation.');
              } finally {
                setActionBusyId(null);
              }
            }}
            onViewJourney={(apt) => setJourneyAppointmentId(apt.id)}
          />

          {/* Filter and Search Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Search className="w-4 h-4" />
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter queue table by patient name, doctor, phone, or token #..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto">
              <select
                aria-label="Filter by branch"
                value={selectedBranchFilter}
                onChange={(e) => setSelectedBranchFilter(e.target.value)}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-hidden cursor-pointer"
              >
                <option value="all">All Accessible Branches</option>
                {branches
                  .filter((b) => canStaffAccessBranch(receptionActor, b.id))
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} · {b.name}
                    </option>
                  ))}
              </select>

              <select
                aria-label="Filter by doctor"
                value={selectedDoctor}
                onChange={(e) => setSelectedDoctor(e.target.value)}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-hidden cursor-pointer"
              >
                <option value="all">All Doctors</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by appointment status"
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-hidden cursor-pointer"
              >
                <option value="all">All Statuses</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Checked In">Checked In</option>
                <option value="Waiting">Waiting</option>
                <option value="Paused">Paused</option>
                <option value="Called">Called</option>
                <option value="In Consultation">In Consultation</option>
                <option value="Completed">Completed</option>
                <option value="No Show">No Show</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          {actionNotice && (
            <div className="p-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 flex items-center justify-between gap-2 text-xs text-teal-800 dark:text-teal-300">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{actionNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setActionNotice(null)}
                className="p-0.5 text-teal-600 hover:text-teal-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {actionError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{actionError}</span>
              </div>
              <button
                type="button"
                onClick={() => setActionError(null)}
                className="p-0.5 text-rose-500 hover:text-rose-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Appointments Queue Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50/75 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-semibold">
                    <th className="py-3 px-4 font-semibold">Token #</th>
                    <th className="py-3 px-4 font-semibold">Patient</th>
                    <th className="py-3 px-4 font-semibold">Doctor &amp; Branch</th>
                    <th className="py-3 px-4 font-semibold">Slot &amp; Room</th>
                    <th className="py-3 px-4 font-semibold">Symptoms / Notes</th>
                    <th className="py-3 px-4 font-semibold">{t.common.status}</th>
                    <th className="py-3 px-4 font-semibold text-right">{t.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredAppointments.map((apt) => {
                    const aptBranchId = resolveRecordBranchId(apt.branchId);
                    const branchAuthorized =
                      canManageReceptionQueue && canStaffAccessBranch(receptionActor, aptBranchId);
                    const branchCode =
                      branches.find((b) => b.id === aptBranchId)?.code || 'MAIN';
                    const isBusy = actionBusyId === apt.id;

                    const statusBadgeTone =
                      apt.status === 'Completed'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                        : apt.status === 'In Consultation'
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                        : apt.status === 'Called'
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                        : apt.status === 'Waiting' || apt.status === 'Checked In'
                        ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800'
                        : apt.status === 'Paused'
                        ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                        : apt.status === 'Cancelled' || apt.status === 'No Show'
                        ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                        : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800';

                    return (
                      <tr
                        key={apt.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="font-mono font-bold text-xs px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white tabular-nums">
                            #{apt.tokenNumber}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {apt.patientName}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            {apt.patientPhone}
                            {apt.isWalkIn || apt.bookingSource === 'Walk-in' ? ' · Walk-in' : ` · ${apt.type}`}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="text-slate-800 dark:text-slate-200 font-medium">
                            {apt.doctorName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {apt.department} · {branchCode}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          <div>{formatTime(apt.time)} · {formatDate(apt.date)}</div>
                          <div className="text-[11px] text-slate-500">
                            {apt.assignedRoomNumber || 'Room unassigned'}
                            {apt.arrivalStatus ? ` · ${apt.arrivalStatus}` : ''}
                            {apt.rescheduledAt ? ' · Rescheduled' : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-500 max-w-xs">
                          <div className="truncate">{apt.symptoms}</div>
                          {apt.bookingSource === 'Patient Portal' &&
                            apt.confirmationStatus === 'Pending Clinic Confirmation' && (
                              <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                                Pending Portal Confirmation
                              </span>
                            )}
                          {apt.rescheduleRequest?.status === 'Pending Clinic Approval' && (
                            <span className="inline-block mt-0.5 ml-1 px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 text-[10px] font-semibold">
                              Reschedule Requested ({apt.rescheduleRequest.requestedDate})
                            </span>
                          )}
                          {apt.queueAdjustmentReason && (
                            <div className="text-[11px] text-amber-700 dark:text-amber-400 truncate mt-0.5">
                              Note: {apt.queueAdjustmentReason}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-medium border ${statusBadgeTone}`}
                          >
                            {apt.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {apt.status === 'Scheduled' && (
                              <>
                                <button
                                  type="button"
                                  disabled={!branchAuthorized || isBusy}
                                  onClick={() => handleQuickCheckIn(apt)}
                                  className="px-2 py-1 text-xs font-medium text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/50 hover:bg-teal-100 rounded border border-teal-200 dark:border-teal-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <UserCheck className="w-3 h-3" />
                                  <span>Check In</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={!branchAuthorized || isBusy}
                                  onClick={() => openRescheduleModal(apt)}
                                  className="px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <CalendarClock className="w-3 h-3" />
                                  <span>Reschedule</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={!branchAuthorized || isBusy}
                                  onClick={() =>
                                    setReasonModalTarget({ appointment: apt, mode: 'no_show' })
                                  }
                                  className="px-2 py-1 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 rounded border border-rose-200 dark:border-rose-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <UserX className="w-3 h-3" />
                                  <span>No Show</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={!branchAuthorized || isBusy}
                                  onClick={() => {
                                    setCancelError(null);
                                    setCancelTarget(apt);
                                  }}
                                  className="px-2 py-1 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 rounded border border-rose-200 dark:border-rose-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <XCircle className="w-3 h-3" />
                                  <span>Cancel</span>
                                </button>
                              </>
                            )}

                            {(apt.status === 'Checked In' || apt.status === 'Waiting') && (
                              <>
                                <button
                                  type="button"
                                  disabled={!branchAuthorized || isBusy}
                                  onClick={() => handleCallSpecificAppointment(apt)}
                                  className="px-2 py-1 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 rounded border border-indigo-200 dark:border-indigo-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <Volume2 className="w-3 h-3" />
                                  <span>Call</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={!branchAuthorized || isBusy}
                                  onClick={() => setRoomAssignTarget(apt)}
                                  className="px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 rounded border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <DoorOpen className="w-3 h-3" />
                                  <span>Room</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={!branchAuthorized || isBusy}
                                  onClick={() => handleQueueStatusChange(apt, 'In Consultation')}
                                  className="px-2 py-1 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 rounded border border-blue-200 dark:border-blue-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <Play className="w-3 h-3" />
                                  <span>Consult</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={!branchAuthorized || isBusy}
                                  onClick={() =>
                                    setReasonModalTarget({ appointment: apt, mode: 'pause_queue' })
                                  }
                                  className="px-2 py-1 text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 rounded border border-amber-200 dark:border-amber-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <PauseCircle className="w-3 h-3" />
                                  <span>Pause</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={!branchAuthorized || isBusy}
                                  onClick={() =>
                                    setReasonModalTarget({ appointment: apt, mode: 'no_show' })
                                  }
                                  className="px-2 py-1 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 rounded border border-rose-200 dark:border-rose-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <UserX className="w-3 h-3" />
                                  <span>No Show</span>
                                </button>
                              </>
                            )}

                            {apt.status === 'Paused' && (
                              <>
                                <button
                                  type="button"
                                  disabled={!branchAuthorized || isBusy}
                                  onClick={() =>
                                    handleQueueStatusChange(apt, 'Waiting', {
                                      reason: 'Resumed waiting progression',
                                    })
                                  }
                                  className="px-2 py-1 text-xs font-medium text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/50 hover:bg-teal-100 rounded border border-teal-200 dark:border-teal-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <Play className="w-3 h-3" />
                                  <span>Resume</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={!branchAuthorized || isBusy}
                                  onClick={() =>
                                    setReasonModalTarget({ appointment: apt, mode: 'no_show' })
                                  }
                                  className="px-2 py-1 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 rounded border border-rose-200 dark:border-rose-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <UserX className="w-3 h-3" />
                                  <span>No Show</span>
                                </button>
                              </>
                            )}

                            {apt.status === 'Called' && (
                              <>
                                <button
                                  type="button"
                                  disabled={!branchAuthorized || isBusy}
                                  onClick={() => handleQueueStatusChange(apt, 'Called', { reason: 'Recalled at reception' })}
                                  className="px-2 py-1 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 rounded border border-indigo-200 dark:border-indigo-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <Volume2 className="w-3 h-3" />
                                  <span>Recall</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={!branchAuthorized || isBusy}
                                  onClick={() => setRoomAssignTarget(apt)}
                                  className="px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 rounded border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <DoorOpen className="w-3 h-3" />
                                  <span>Room</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={!branchAuthorized || isBusy}
                                  onClick={() => handleQueueStatusChange(apt, 'In Consultation')}
                                  className="px-2 py-1 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 rounded border border-blue-200 dark:border-blue-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <Play className="w-3 h-3" />
                                  <span>Start Consult</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={!branchAuthorized || isBusy}
                                  onClick={() =>
                                    setReasonModalTarget({
                                      appointment: apt,
                                      mode: 'temp_unavailable',
                                    })
                                  }
                                  className="px-2 py-1 text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 rounded border border-amber-200 dark:border-amber-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Wait</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={!branchAuthorized || isBusy}
                                  onClick={() =>
                                    setReasonModalTarget({ appointment: apt, mode: 'no_show' })
                                  }
                                  className="px-2 py-1 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 rounded border border-rose-200 dark:border-rose-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <UserX className="w-3 h-3" />
                                  <span>No Show</span>
                                </button>
                              </>
                            )}

                            {apt.status === 'In Consultation' && (
                              <>
                                <button
                                  type="button"
                                  disabled={!branchAuthorized || isBusy}
                                  onClick={() => handleQueueStatusChange(apt, 'Completed')}
                                  className="px-2 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 rounded border border-emerald-200 dark:border-emerald-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Complete &amp; Prescribe</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={!branchAuthorized || isBusy}
                                  onClick={() => setRoomAssignTarget(apt)}
                                  className="px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 rounded border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <DoorOpen className="w-3 h-3" />
                                  <span>Room</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={!branchAuthorized || isBusy}
                                  onClick={() =>
                                    setReasonModalTarget({
                                      appointment: apt,
                                      mode: 'manual_pause_consult',
                                    })
                                  }
                                  className="px-2 py-1 text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 rounded border border-amber-200 dark:border-amber-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Pause</span>
                                </button>
                              </>
                            )}

                            {apt.status === 'No Show' && (
                              <button
                                type="button"
                                disabled={!branchAuthorized || isBusy}
                                onClick={() =>
                                  setReasonModalTarget({
                                    appointment: apt,
                                    mode: 'manual_reinstate',
                                  })
                                }
                                className="px-2 py-1 text-xs font-medium text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/50 hover:bg-teal-100 rounded border border-teal-200 dark:border-teal-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Reinstate</span>
                              </button>
                            )}

                            {apt.status === 'Completed' && (
                              <span className="text-[11px] text-slate-400 font-mono">
                                Finished ({formatCurrency(apt.fee)})
                              </span>
                            )}
                            {apt.status === 'Cancelled' && (
                              <span className="text-[11px] text-slate-400 font-mono">
                                Slot Released
                              </span>
                            )}

                            {branchAuthorized &&
                              ['Scheduled', 'Checked In', 'Waiting', 'Paused', 'Called'].includes(
                                apt.status
                              ) && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    setReasonModalTarget({
                                      appointment: apt,
                                      mode: 'manual_correction',
                                    })
                                  }
                                  className="px-2 py-1 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 rounded border border-indigo-200 dark:border-indigo-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  title="Manual Queue Adjustment"
                                >
                                  <SlidersHorizontal className="w-3 h-3" />
                                  <span>Adjust</span>
                                </button>
                              )}

                            <button
                              type="button"
                              onClick={() => setJourneyAppointmentId(apt.id)}
                              className="px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Route className="w-3 h-3 text-teal-600" />
                              <span>Journey</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {filteredAppointments.length === 0 && (
              <div className="py-12 px-4 text-center">
                <Calendar className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  No appointments match criteria
                </h4>
                <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                  Book an appointment or register a walk-in patient for today or upcoming clinical days.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Book Appointment Modal */}
      {isBookModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Book Patient Appointment & Generate Token
                </h3>
                <p className="text-xs text-slate-500">Phase 4 Atomic Token Queue Allocation</p>
              </div>
              <button
                onClick={() => setIsBookModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleBookSubmit} className="space-y-4 text-xs">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Select Registered Patient *
                </label>
                <select
                  aria-label="Select registered patient"
                  value={selectedPatientId}
                  onChange={(e) => setSelectedPatientId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.patientId}) · {p.phone}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Clinic Branch *
                </label>
                <select
                  aria-label="Select clinic branch"
                  value={bookingBranchId}
                  onChange={(e) => {
                    const nextBid = e.target.value;
                    setBookingBranchId(nextBid);
                    const docsForBranch = (activeDoctors.length > 0 ? activeDoctors : doctors).filter((d) =>
                      canDoctorServeBranch(d, nextBid)
                    );
                    if (docsForBranch.length > 0 && !docsForBranch.some((d) => d.name === doctorName)) {
                      setDoctorName(docsForBranch[0].name);
                      setDepartment(docsForBranch[0].department);
                      setFee(docsForBranch[0].consultationFee);
                    }
                  }}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  {(activeBranches.length > 0 ? activeBranches : branches).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} · {b.name} ({b.openingHours} - {b.closingHours})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Attending Doctor (Assigned to Branch)
                </label>
                <select
                  value={doctorName}
                  onChange={(e) => {
                    const chosen = doctors.find((d) => d.name === e.target.value);
                    setDoctorName(e.target.value);
                    if (chosen) {
                      setDepartment(chosen.department);
                      setFee(chosen.consultationFee);
                    } else {
                      setFee(clinicSettings.defaultConsultationFee);
                    }
                  }}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  {bookingBranchDoctors.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name} ({d.specialization} · {d.slotDurationMinutes}m slot)
                    </option>
                  ))}
                  {bookingBranchDoctors.length === 0 && (
                    <option value="" disabled>
                      No active doctors assigned to this branch
                    </option>
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Appointment Date
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Slot Time
                  </label>
                  <input
                    type="text"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    placeholder="11:30 AM"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Primary Symptoms / Reason for Visit
                </label>
                <input
                  type="text"
                  value={symptoms}
                  onChange={(e) => setSymptoms(e.target.value)}
                  placeholder="e.g. Fever, chronic joint pain, routine diabetes check"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsBookModalOpen(false)}
                  className="px-4 py-2 font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 font-semibold text-white bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 rounded-lg shadow-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSaving && <Loader2 className="w-4 h-4 animate-spin text-teal-300" />}
                  <span>{isSaving ? 'Booking Slot...' : 'Confirm Slot & Generate Token'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reschedule Appointment Modal */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Reschedule Appointment
                </h3>
                <p className="text-xs text-slate-500">
                  Token #{rescheduleTarget.tokenNumber} · {rescheduleTarget.patientName} with {rescheduleTarget.doctorName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !isRescheduling && setRescheduleTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRescheduleSubmit} className="space-y-4 text-xs">
              {rescheduleError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{rescheduleError}</span>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Destination Clinic Branch
                </label>
                <select
                  aria-label="Destination Branch for Reschedule"
                  value={rescheduleBranchId}
                  onChange={(e) => {
                    const nextBid = e.target.value;
                    setRescheduleBranchId(nextBid);
                    const docsForBranch = (activeDoctors.length > 0 ? activeDoctors : doctors).filter((d) =>
                      canDoctorServeBranch(d, nextBid)
                    );
                    if (docsForBranch.length > 0 && !docsForBranch.some((d) => d.name === rescheduleDoctorName)) {
                      setRescheduleDoctorName(docsForBranch[0].name);
                    }
                    rescheduleIdempotencyKeyRef.current = `apt_resched_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
                  }}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  {(activeBranches.length > 0 ? activeBranches : branches).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} · {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Attending Doctor
                </label>
                <select
                  aria-label="Attending Doctor for Reschedule"
                  value={rescheduleDoctorName}
                  onChange={(e) => {
                    setRescheduleDoctorName(e.target.value);
                    rescheduleIdempotencyKeyRef.current = `apt_resched_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
                  }}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  {rescheduleBranchDoctors.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name} ({d.specialization} · {d.slotDurationMinutes}m slot)
                    </option>
                  ))}
                  {rescheduleTarget &&
                    !rescheduleBranchDoctors.some(
                      (d) => d.name === rescheduleTarget.doctorName
                    ) && (
                      <option value={rescheduleTarget.doctorName}>
                        {rescheduleTarget.doctorName}
                      </option>
                    )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    New Date
                  </label>
                  <input
                    type="date"
                    value={rescheduleDate}
                    onChange={(e) => {
                      setRescheduleDate(e.target.value);
                      rescheduleIdempotencyKeyRef.current = `apt_resched_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
                    }}
                    required
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    New Slot Time
                  </label>
                  <input
                    type="text"
                    value={rescheduleTime}
                    onChange={(e) => {
                      setRescheduleTime(e.target.value);
                      rescheduleIdempotencyKeyRef.current = `apt_resched_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
                    }}
                    placeholder="12:00 PM"
                    required
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300">
                {rescheduleDoctorName.trim().toLowerCase() ===
                  rescheduleTarget.doctorName.trim().toLowerCase() &&
                rescheduleDate === rescheduleTarget.date ? (
                  <span>
                    Same doctor &amp; date: existing{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">
                      Token #{rescheduleTarget.tokenNumber}
                    </strong>{' '}
                    will be preserved.
                  </span>
                ) : (
                  <span>
                    Queue transfer: a new token will be allocated from{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {rescheduleDoctorName || rescheduleTarget.doctorName}
                    </strong>
                    &apos;s queue for <span className="font-mono">{rescheduleDate}</span>.
                  </span>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Reason for Rescheduling (Optional)
                </label>
                <input
                  type="text"
                  value={rescheduleReason}
                  onChange={(e) => setRescheduleReason(e.target.value)}
                  placeholder="e.g. Patient requested afternoon slot"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  disabled={isRescheduling}
                  onClick={() => setRescheduleTarget(null)}
                  className="px-4 py-2 font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Keep Current Slot
                </button>
                <button
                  type="submit"
                  disabled={isRescheduling}
                  className="px-5 py-2 font-semibold text-white bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 rounded-lg shadow-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isRescheduling && <Loader2 className="w-4 h-4 animate-spin text-teal-300" />}
                  <span>{isRescheduling ? 'Rescheduling...' : 'Confirm Reschedule'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Appointment Confirmation Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Cancel Appointment &amp; Release Slot
              </h3>
              <button
                type="button"
                onClick={() => !isCancelling && setCancelTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {cancelError && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{cancelError}</span>
              </div>
            )}

            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Cancel Token <strong>#{cancelTarget.tokenNumber}</strong> for{' '}
              <strong>{cancelTarget.patientName}</strong> with{' '}
              <strong>{cancelTarget.doctorName}</strong> on {formatDate(cancelTarget.date)} at{' '}
              {formatTime(cancelTarget.time)}? The reserved slot will be released for other patients while preserving the historical token record.
            </p>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={isCancelling}
                onClick={() => setCancelTarget(null)}
                className="px-4 py-2 font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Keep Appointment
              </button>
              <button
                type="button"
                disabled={isCancelling}
                onClick={handleConfirmCancel}
                className="px-4 py-2 font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                {isCancelling && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isCancelling ? 'Cancelling...' : 'Confirm Cancellation'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Schedule Impact Analyzer Modal (Phase 53) */}
      {isImpactModalOpen && (() => {
        const proposedOverride = {
          startDate: impactStartDate,
          endDate: impactEndDate,
          isClosed: impactIsClosed,
          intervals: impactIsClosed ? [] : [{ start: '09:00', end: '13:00' }],
          reason: impactReason,
        };
        const simulatedConfigs = branchOperatingConfigs.map((cfg) => {
          if (cfg.branchId === impactBranchId) {
            return {
              ...cfg,
              temporaryOverrides: [...(cfg.temporaryOverrides || []), proposedOverride],
            };
          }
          return cfg;
        });

        const impactResult = detectAffectedAppointmentsOnScheduleChange({
          appointments,
          branchId: impactBranchId,
          newConfigs: simulatedConfigs,
          holidays: clinicHolidays,
          referenceDate: impactStartDate,
        });

        const targetBranch = branches.find((b) => b.id === impactBranchId);

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl p-6 space-y-4 text-xs max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400">
                    <CalendarRange className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Schedule Change Impact Analyzer
                    </h3>
                    <p className="text-xs text-slate-500">
                      Phase 53 · Non-Destructive Conflict Detection &amp; Audit Trail
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsImpactModalOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Simulation Configuration Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Target Branch
                  </label>
                  <select
                    aria-label="Target Branch for Impact Simulation"
                    value={impactBranchId}
                    onChange={(e) => setImpactBranchId(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} · {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Closure Type / Proposed Action
                  </label>
                  <select
                    aria-label="Closure Type / Proposed Action"
                    value={impactIsClosed ? 'closed' : 'reduced'}
                    onChange={(e) => setImpactIsClosed(e.target.value === 'closed')}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  >
                    <option value="closed">Temporary Full Closure (All Day)</option>
                    <option value="reduced">Reduced Hours (Morning Shift Only: 09:00 - 13:00)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={impactStartDate}
                    onChange={(e) => {
                      setImpactStartDate(e.target.value);
                      if (e.target.value > impactEndDate) {
                        setImpactEndDate(e.target.value);
                      }
                    }}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={impactEndDate}
                    onChange={(e) => setImpactEndDate(e.target.value)}
                    min={impactStartDate}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Official Reason / Clinical Operational Justification
                  </label>
                  <input
                    type="text"
                    value={impactReason}
                    onChange={(e) => setImpactReason(e.target.value)}
                    placeholder="e.g. Deep Sanitization, Infrastructure Maintenance, Staff Conference"
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Impact Detection Result Banner */}
              <div
                className={`p-3 rounded-xl border flex items-start gap-3 ${
                  impactResult.count > 0
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                }`}
              >
                {impactResult.count > 0 ? (
                  <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600 mt-0.5" />
                )}
                <div className="space-y-1">
                  <div className="font-bold text-sm">
                    {impactResult.count > 0
                      ? `${impactResult.count} Scheduled Appointment(s) Impacted`
                      : 'Zero Schedule Conflicts Detected'}
                  </div>
                  <p className="text-xs leading-relaxed opacity-90">
                    {impactResult.count > 0
                      ? 'Non-Destructive Safety Rule: The clinic operating engine will never automatically cancel or reschedule appointments without clinician review. Please coordinate with affected patients below.'
                      : `The proposed schedule window (${impactStartDate} to ${impactEndDate}) has no conflicting appointments booked at ${targetBranch?.name || 'the branch'}.`}
                  </p>
                </div>
              </div>

              {/* Affected Appointments List */}
              {impactResult.count > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <span>Affected Patient Appointments ({impactResult.count})</span>
                    <span className="text-[11px] text-slate-400 font-normal">
                      Click Reschedule to transfer slot safely
                    </span>
                  </div>

                  <div className="max-h-48 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
                    {impactResult.affectedAppointments.map((apt) => (
                      <div
                        key={apt.id}
                        className="p-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      >
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                            <span>#{apt.tokenNumber} · {apt.patientName}</span>
                            <span className="font-mono text-[11px] text-slate-500">
                              ({apt.patientPhone})
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                            <span>{apt.doctorName}</span>
                            <span>•</span>
                            <span className="font-mono">{apt.date} at {apt.time}</span>
                            <span>•</span>
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300">
                              Conflict: Outside Hours
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setIsImpactModalOpen(false);
                            openRescheduleModal(apt);
                          }}
                          className="px-2.5 py-1 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <CalendarClock className="w-3.5 h-3.5 text-teal-600" />
                          <span>Reschedule</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Audit Trail Note */}
              <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800/60 text-[11px] text-slate-600 dark:text-slate-400 space-y-1">
                <div className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5" />
                  <span>Audit Trail Specification</span>
                </div>
                <div>
                  Any applied override will log: Staff UID &apos;{currentUser?.uid || 'staff-admin'}&apos;, Branch &apos;{targetBranch?.code || 'MAIN'}&apos;, Dates {impactStartDate} to {impactEndDate}, Reason &apos;{impactReason}&apos;, Affected Count: {impactResult.count}.
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsImpactModalOpen(false)}
                  className="px-4 py-2 font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  Close Analyzer
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Register New Patient Modal (Reused for both Scheduled Bookings and Walk-ins) */}
      <AddPatientModal
        isOpen={isNewPatientModalOpen}
        onClose={() => setIsNewPatientModalOpen(false)}
        onCreated={(newPat) => {
          if (newPatientIntent === 'walkin') {
            setWalkInInitialPatientId(newPat.id);
            setIsWalkInModalOpen(true);
          } else {
            setSelectedPatientId(newPat.id);
            setIsBookModalOpen(true);
          }
        }}
        onSelectExisting={(existingPat) => {
          if (newPatientIntent === 'walkin') {
            setWalkInInitialPatientId(existingPat.id);
            setIsWalkInModalOpen(true);
          } else {
            setSelectedPatientId(existingPat.id);
            setIsBookModalOpen(true);
          }
        }}
      />

      {/* Walk-In Registration Modal (Phase 54) */}
      <WalkInModal
        isOpen={isWalkInModalOpen}
        initialPatientId={walkInInitialPatientId}
        onClose={() => {
          setIsWalkInModalOpen(false);
          setWalkInInitialPatientId(undefined);
        }}
        onOpenNewPatientModal={() => {
          setNewPatientIntent('walkin');
          setIsNewPatientModalOpen(true);
        }}
        onSuccess={(created) => {
          setActionNotice(
            `Walk-in Token #${created.tokenNumber} issued for ${created.patientName} (${created.doctorName}) · Status: ${created.status}.`
          );
        }}
      />

      {/* Consultation Room Assignment Modal (Phase 54) */}
      <RoomAssignmentModal
        appointment={roomAssignTarget}
        actor={receptionActor}
        rooms={consultationRooms}
        allAppointments={appointments}
        resourceBookings={resourceBookings}
        branches={branches}
        defaultTimezone={clinicSettings.timezone}
        onClose={() => setRoomAssignTarget(null)}
        onAssign={async (appointmentId, roomId) => {
          const updated = await assignRoomToAppointment({ appointmentId, roomId });
          setActionNotice(
            `Assigned ${updated.assignedRoomNumber || 'consultation room'} to Token #${updated.tokenNumber}.`
          );
        }}
      />

      {/* Queue Adjustment / No-Show / Temp-Unavailable Reason Modal (Phase 54) */}
      <QueueReasonModal
        target={reasonModalTarget}
        onClose={() => setReasonModalTarget(null)}
        onSubmit={handleQueueReasonSubmit}
      />

      {/* Zero-PII Waiting Room Display Modal (Phase 54 & 75) */}
      <WaitingRoomDisplayModal
        isOpen={isWaitingDisplayOpen}
        projection={waitingDisplayProjection}
        branches={branches.filter((b) => canStaffAccessBranch(receptionActor, b.id))}
        selectedBranchId={waitingDisplayBranchId}
        onBranchChange={(nextBid) => setWaitingDisplayBranchId(nextBid)}
        onClose={() => setIsWaitingDisplayOpen(false)}
        autoRefreshSeconds={automationSettings.waitingDisplayRefreshSeconds}
        canConfigureDisplay={currentUser?.role === 'Admin'}
        displayConfig={getWaitingRoomDisplayConfigForBranch(waitingDisplayBranchId)}
        onToggleDisplayMode={async (nextMode) => {
          await updateWaitingRoomPrivacyConfig({
            branchId: waitingDisplayBranchId || activeBranchId,
            displayMode: nextMode,
          });
          setActionNotice(`Waiting room display privacy mode updated to ${nextMode}.`);
        }}
        onSaveAnnouncement={async ({ title, message, active }) => {
          await saveWaitingRoomAnnouncement({
            branchId: waitingDisplayBranchId || activeBranchId,
            title,
            message,
            active,
          });
          setActionNotice('Clinic waiting room announcement updated.');
        }}
      />

      {/* Unified Patient Journey Timeline Modal (Phase 75) */}
      <PatientJourneyTimelineModal
        timeline={journeyAppointmentId ? getPatientJourneyTimeline(journeyAppointmentId) : null}
        onClose={() => setJourneyAppointmentId(null)}
      />
    </div>
  );
};
