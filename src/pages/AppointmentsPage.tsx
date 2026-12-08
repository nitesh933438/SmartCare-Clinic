import React, { useState, useRef } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { Appointment, AppointmentType, AppointmentStatus, Patient } from '../types/clinic';
import { AddPatientModal } from '../components/patients/AddPatientModal';
import { FollowUpCareTab } from '../components/appointments/FollowUpCareTab';
import { canRoleAccessFollowUpModule } from '../lib/followUpCare';
import { canDoctorServeBranch, resolveRecordBranchId } from '../lib/branchIsolation';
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
} from 'lucide-react';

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
    bookAppointment,
    updateAppointmentStatus,
    rescheduleAppointment,
    formatDate,
    formatTime,
    formatCurrency,
    getClinicToday,
  } = useData();

  const activeBranches = branches.filter((b) => b.active);
  const activeDoctors = doctors.filter((d) => d.active);
  const defaultDoc = activeDoctors[0] || doctors[0];

  const [activeTab, setActiveTab] = useState<
    'queue' | 'calendar' | 'availability' | 'followups' | 'recalls'
  >('queue');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDoctor, setSelectedDoctor] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>('all');
  const [isBookModalOpen, setIsBookModalOpen] = useState(false);
  const [isNewPatientModalOpen, setIsNewPatientModalOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const isSubmittingRef = useRef(false);
  const isActionSubmittingRef = useRef(false);
  const appointmentIdempotencyKeyRef = useRef<string>(
    `apt_idem_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
  );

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

  // Filters
  const filteredAppointments = appointments.filter((apt) => {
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
      selectedBranchFilter === 'all' ||
      resolveRecordBranchId(apt.branchId) === selectedBranchFilter;

    return matchesSearch && matchesDoctor && matchesStatus && matchesBranch;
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

  const handleQueueStatusChange = async (apt: Appointment, nextStatus: AppointmentStatus) => {
    if (isActionSubmittingRef.current || actionBusyId) return;
    isActionSubmittingRef.current = true;
    setActionError(null);
    setActionBusyId(apt.id);
    try {
      await updateAppointmentStatus(apt.id, nextStatus);
      if (nextStatus === 'Completed' && onStartConsultation) {
        onStartConsultation(apt);
      }
    } catch (err: any) {
      setActionError(err?.message || 'Failed to update appointment status.');
    } finally {
      isActionSubmittingRef.current = false;
      setActionBusyId(null);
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

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsNewPatientModalOpen(true)}
            className="px-3 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <UserPlus className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>Register Patient</span>
          </button>
          <button
            onClick={handleOpenBookModal}
            className="px-4 py-2 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.dashboard.bookAppointment}</span>
          </button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/70 rounded-xl max-w-3xl">
        <button
          onClick={() => setActiveTab('queue')}
          className={`flex-1 min-w-[140px] py-2 px-3 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === 'queue'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          <ListOrdered className="w-3.5 h-3.5" />
          <span>Live Queue Dashboard</span>
        </button>
        <button
          onClick={() => setActiveTab('calendar')}
          className={`flex-1 min-w-[140px] py-2 px-3 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === 'calendar'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5" />
          <span>Calendar & Schedule</span>
        </button>
        <button
          onClick={() => setActiveTab('availability')}
          className={`flex-1 min-w-[125px] py-2 px-3 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === 'availability'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          <Stethoscope className="w-3.5 h-3.5" />
          <span>Doctor Rosters</span>
        </button>
        {canAccessFollowUps && (
          <>
            <button
              onClick={() => setActiveTab('followups')}
              className={`flex-1 min-w-[120px] py-2 px-3 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'followups'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <CalendarCheck2 className="w-3.5 h-3.5" />
              <span>Follow-ups</span>
            </button>
            <button
              onClick={() => setActiveTab('recalls')}
              className={`flex-1 min-w-[120px] py-2 px-3 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'recalls'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Patient Recall</span>
            </button>
          </>
        )}
      </div>

      {/* Tab Content: Follow-ups / Recalls / Availability / Calendar / Queue */}
      {activeTab === 'followups' || activeTab === 'recalls' ? (
        <FollowUpCareTab mode={activeTab} />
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
        const [calY, calM] = todayStr.split('-').map(Number);
        const yearNum = calY || 2026;
        const monthNum = calM || 1;
        const monthLabel = new Intl.DateTimeFormat('en-US', {
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC',
        }).format(new Date(Date.UTC(yearNum, monthNum - 1, 1)));
        const firstWeekday = new Date(Date.UTC(yearNum, monthNum - 1, 1)).getUTCDay();
        const daysInMonth = new Date(Date.UTC(yearNum, monthNum, 0)).getUTCDate();
        const prefix = `${String(yearNum).padStart(4, '0')}-${String(monthNum).padStart(2, '0')}`;
        return (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Clinic Appointment Calendar ({monthLabel})
            </h3>
            <span className="text-xs font-mono text-teal-600 dark:text-teal-400">
              {clinicSettings.timezone}
            </span>
          </div>
          <div className="grid grid-cols-7 gap-2 text-center text-xs">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="font-bold text-slate-400 py-2">{d}</div>
            ))}
            {Array.from({ length: firstWeekday }).map((_, i) => (
              <div key={`pad-${i}`} className="p-3 rounded-lg min-h-20" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const dayNum = i + 1;
              const dateKey = `${prefix}-${String(dayNum).padStart(2, '0')}`;
              const isToday = dateKey === todayStr;
              const bookedCount = appointments.filter(
                (a) => a.date === dateKey && a.status !== 'Cancelled'
              ).length;
              return (
                <div
                  key={dateKey}
                  className={`p-3 rounded-lg border text-left min-h-20 flex flex-col justify-between ${
                    isToday
                      ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/40 text-teal-900 dark:text-teal-200 font-semibold'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span className="font-mono text-xs">{dayNum}</span>
                  {bookedCount > 0 && (
                    <span
                      className={`text-[10px] ${
                        isToday
                          ? 'font-bold text-teal-600 dark:text-teal-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {bookedCount} Booked
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        );
      })() : (
        <>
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
                placeholder="Search by patient name, doctor, phone, or token #..."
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
                aria-label="Filter by appointment status"
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-hidden cursor-pointer"
              >
                <option value="all">All Statuses</option>
                <option value="Scheduled">Scheduled</option>
                <option value="In Consultation">In Consultation</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </div>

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
                    <th className="py-3 px-4 font-semibold">Patient Name</th>
                    <th className="py-3 px-4 font-semibold">Doctor & Speciality</th>
                    <th className="py-3 px-4 font-semibold">Date & Slot Time</th>
                    <th className="py-3 px-4 font-semibold">Type</th>
                    <th className="py-3 px-4 font-semibold">Symptoms / Complaints</th>
                    <th className="py-3 px-4 font-semibold">{t.common.status}</th>
                    <th className="py-3 px-4 font-semibold text-right">{t.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredAppointments.map((apt) => (
                    <tr
                      key={apt.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="font-mono font-bold text-xs px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white">
                          #{apt.tokenNumber}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {apt.patientName}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          {apt.patientPhone}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="text-slate-800 dark:text-slate-200 font-medium">
                          {apt.doctorName}
                        </div>
                        <div className="text-[10px] text-slate-400 flex items-center gap-1.5">
                          <span>{apt.department}</span>
                          <span className="font-mono px-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {branches.find((b) => b.id === resolveRecordBranchId(apt.branchId))?.code || 'MAIN'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        <div>{formatTime(apt.time)}</div>
                        <div className="text-[10px] text-slate-400">
                          {formatDate(apt.date)}
                          {apt.rescheduledAt ? ' · Rescheduled' : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {apt.type}
                      </td>
                      <td className="py-3 px-4 text-slate-500 max-w-xs truncate">
                        {apt.symptoms}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                            apt.status === 'Completed'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200'
                              : apt.status === 'In Consultation'
                                ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 animate-pulse'
                                : apt.status === 'Cancelled'
                                  ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200'
                                  : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200'
                          }`}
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
                                disabled={actionBusyId === apt.id}
                                onClick={() => handleQueueStatusChange(apt, 'In Consultation')}
                                className="px-2 py-1 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 rounded border border-blue-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <Play className="w-3 h-3" />
                                <span>Call In</span>
                              </button>
                              <button
                                type="button"
                                disabled={actionBusyId === apt.id}
                                onClick={() => openRescheduleModal(apt)}
                                className="px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <CalendarClock className="w-3 h-3" />
                                <span>Reschedule</span>
                              </button>
                              <button
                                type="button"
                                disabled={actionBusyId === apt.id}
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
                          {apt.status === 'In Consultation' && (
                            <>
                              <button
                                type="button"
                                disabled={actionBusyId === apt.id}
                                onClick={() => handleQueueStatusChange(apt, 'Completed')}
                                className="px-2 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 rounded border border-emerald-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Complete & Prescribe</span>
                              </button>
                              <button
                                type="button"
                                disabled={actionBusyId === apt.id}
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
                        </div>
                      </td>
                    </tr>
                  ))}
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
                  Book a new appointment slot for today or subsequent clinical days.
                </p>
              </div>
            )}
          </div>
        </>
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

      {/* Register New Patient Modal */}
      <AddPatientModal
        isOpen={isNewPatientModalOpen}
        onClose={() => setIsNewPatientModalOpen(false)}
        onCreated={(newPat) => {
          setSelectedPatientId(newPat.id);
          setIsBookModalOpen(true);
        }}
      />
    </div>
  );
};
