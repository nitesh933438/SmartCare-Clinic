import React, { useMemo, useState } from 'react';
import { Appointment, ClinicBranch, Patient, ReceptionDashboardMetrics } from '../../types/clinic';
import { searchPatientsByAuthorizedIdentifiers } from '../../lib/receptionQueue';
import { canStaffAccessBranch, resolveRecordBranchId } from '../../lib/branchIsolation';
import {
  CalendarClock,
  CheckCircle2,
  Eye,
  Monitor,
  Play,
  Search,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { ReceptionActor } from '../../lib/receptionQueue';

interface ReceptionDeskSectionProps {
  actor: ReceptionActor | null;
  todayIso: string;
  selectedBranchFilter: string;
  branches: ClinicBranch[];
  appointments: Appointment[];
  patients: Patient[];
  metrics: ReceptionDashboardMetrics;
  canManageQueue: boolean;
  canCreateWalkIn: boolean;
  busyAppointmentId: string | null;
  onQuickCheckIn: (apt: Appointment) => Promise<void>;
  onOpenWalkIn: (patientId?: string) => void;
  onCallNext: () => void;
  onOpenWaitingDisplay: () => void;
  onConfirmPortalBooking?: (apt: Appointment, decision: 'Confirmed' | 'Declined') => Promise<void>;
  onReviewReschedule?: (apt: Appointment, decision: 'Approved' | 'Declined') => Promise<void>;
  onApproveCancellation?: (apt: Appointment) => Promise<void>;
  onViewJourney?: (apt: Appointment) => void;
}

export const ReceptionDeskSection: React.FC<ReceptionDeskSectionProps> = ({
  actor,
  todayIso,
  selectedBranchFilter,
  branches,
  appointments,
  patients,
  metrics,
  canManageQueue,
  canCreateWalkIn,
  busyAppointmentId,
  onQuickCheckIn,
  onOpenWalkIn,
  onCallNext,
  onOpenWaitingDisplay,
  onConfirmPortalBooking,
  onReviewReschedule,
  onApproveCancellation,
  onViewJourney,
}) => {
  const [lookupQuery, setLookupQuery] = useState('');

  const portalTriageItems = useMemo(() => {
    const visible = appointments.filter((apt) => {
      const branchId = resolveRecordBranchId(apt.branchId);
      if (selectedBranchFilter !== 'all' && branchId !== selectedBranchFilter) return false;
      if (!canStaffAccessBranch(actor, branchId)) return false;
      return apt.status !== 'Cancelled' && apt.status !== 'Completed';
    });

    const pendingConfirmations = visible.filter(
      (a) =>
        a.bookingSource === 'Patient Portal' &&
        a.status === 'Scheduled' &&
        (a.confirmationStatus === 'Pending Clinic Confirmation' || (!a.confirmationStatus && !a.confirmedAt))
    );
    const pendingReschedules = visible.filter(
      (a) => a.rescheduleRequest?.status === 'Pending Clinic Approval'
    );
    const pendingCancellations = visible.filter((a) => Boolean(a.cancellationRequested));
    return { pendingConfirmations, pendingReschedules, pendingCancellations };
  }, [appointments, selectedBranchFilter, actor]);

  const lookupResults = useMemo(() => {
    const q = lookupQuery.trim();
    if (q.length < 2) return { appointments: [] as Appointment[], patients: [] as Patient[] };

    const matchedPatients = searchPatientsByAuthorizedIdentifiers(patients, q).slice(0, 6);
    const matchedPatientIds = new Set(matchedPatients.map((p) => p.id));
    const lowerQ = q.toLowerCase();

    const matchedAppointments = appointments
      .filter((apt) => {
        if (apt.date !== todayIso) return false;
        const branchId = resolveRecordBranchId(apt.branchId);
        if (selectedBranchFilter !== 'all' && branchId !== selectedBranchFilter) return false;
        if (!canStaffAccessBranch(actor, branchId)) return false;

        return (
          matchedPatientIds.has(apt.patientId) ||
          apt.patientName.toLowerCase().includes(lowerQ) ||
          apt.patientPhone.toLowerCase().includes(lowerQ) ||
          `#${apt.tokenNumber}` === lowerQ ||
          String(apt.tokenNumber) === lowerQ
        );
      })
      .sort((a, b) => a.tokenNumber - b.tokenNumber)
      .slice(0, 6);

    const activePatientIdsToday = new Set(
      appointments
        .filter(
          (a) =>
            a.date === todayIso &&
            ['Scheduled', 'Checked In', 'Waiting', 'Paused', 'Called', 'In Consultation'].includes(a.status)
        )
        .map((a) => a.patientId)
    );

    const walkInEligiblePatients = matchedPatients.filter(
      (p) => p.status !== 'Archived' && !activePatientIdsToday.has(p.id)
    );

    return {
      appointments: matchedAppointments,
      patients: walkInEligiblePatients,
    };
  }, [lookupQuery, patients, appointments, todayIso, selectedBranchFilter, actor]);

  const metricItems = [
    { label: 'Expected Today', value: metrics.expectedCount, tone: 'text-slate-900 dark:text-white' },
    { label: 'Checked In', value: metrics.arrivedCount, tone: 'text-teal-700 dark:text-teal-400' },
    { label: 'Waiting', value: metrics.waitingCount, tone: 'text-amber-700 dark:text-amber-400' },
    { label: 'Paused', value: metrics.pausedCount || 0, tone: 'text-orange-700 dark:text-orange-400' },
    { label: 'Called', value: metrics.calledCount, tone: 'text-indigo-700 dark:text-indigo-400' },
    { label: 'In Consult', value: metrics.inConsultationCount, tone: 'text-blue-700 dark:text-blue-400' },
    { label: 'Walk-ins', value: metrics.walkInCount, tone: 'text-cyan-700 dark:text-cyan-400' },
    { label: 'No Show', value: metrics.noShowCount, tone: 'text-rose-700 dark:text-rose-400' },
    { label: 'Completed', value: metrics.completedCount, tone: 'text-emerald-700 dark:text-emerald-400' },
    { label: 'Avg Wait', value: `${metrics.averageWaitMinutes}m`, tone: 'text-slate-900 dark:text-white' },
  ];

  const hasPortalTriage =
    portalTriageItems.pendingConfirmations.length > 0 ||
    portalTriageItems.pendingReschedules.length > 0 ||
    portalTriageItems.pendingCancellations.length > 0;

  return (
    <div className="space-y-4">
      {/* Zero-PII Aggregate Reception Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2.5">
        {metricItems.map((item) => (
          <div
            key={item.label}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2.5"
          >
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              {item.label}
            </div>
            <div className={`text-lg font-bold tabular-nums mt-0.5 ${item.tone}`}>
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {/* Digital Front Desk: Pending Patient Portal Confirmations, Reschedules & Cancellations */}
      {hasPortalTriage && canManageQueue && (
        <div className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 rounded-xl p-3.5 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Digital Front Desk: Pending Patient Portal Requests</span>
            </div>
            <span className="text-[11px] text-slate-500 font-mono">
              {portalTriageItems.pendingConfirmations.length} bookings · {portalTriageItems.pendingReschedules.length} reschedules · {portalTriageItems.pendingCancellations.length} cancellations
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            {portalTriageItems.pendingConfirmations.map((apt) => (
              <div
                key={`conf-${apt.id}`}
                className="px-3 py-2 bg-amber-50/40 dark:bg-amber-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Booking Confirmation: #{apt.tokenNumber} · {apt.patientName}
                  </span>
                  <span className="text-slate-500 ml-2">
                    {apt.doctorName} · {apt.date} {apt.time}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {onConfirmPortalBooking && (
                    <>
                      <button
                        type="button"
                        disabled={busyAppointmentId === apt.id}
                        onClick={() => onConfirmPortalBooking(apt, 'Confirmed')}
                        className="px-2.5 py-1 rounded-md bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Confirm Booking
                      </button>
                      <button
                        type="button"
                        disabled={busyAppointmentId === apt.id}
                        onClick={() => onConfirmPortalBooking(apt, 'Declined')}
                        className="px-2.5 py-1 rounded-md border border-rose-300 text-rose-700 hover:bg-rose-50 font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Decline
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}

            {portalTriageItems.pendingReschedules.map((apt) => (
              <div
                key={`resch-${apt.id}`}
                className="px-3 py-2 bg-blue-50/40 dark:bg-blue-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Reschedule Request: #{apt.tokenNumber} · {apt.patientName}
                  </span>
                  <span className="text-slate-500 ml-2">
                    {apt.date} {apt.time} → {apt.rescheduleRequest?.requestedDate} {apt.rescheduleRequest?.requestedTime}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {onReviewReschedule && (
                    <>
                      <button
                        type="button"
                        disabled={busyAppointmentId === apt.id}
                        onClick={() => onReviewReschedule(apt, 'Approved')}
                        className="px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Approve Slot
                      </button>
                      <button
                        type="button"
                        disabled={busyAppointmentId === apt.id}
                        onClick={() => onReviewReschedule(apt, 'Declined')}
                        className="px-2.5 py-1 rounded-md border border-slate-300 text-slate-700 dark:text-slate-300 hover:bg-slate-100 font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Decline
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}

            {portalTriageItems.pendingCancellations.map((apt) => (
              <div
                key={`cancel-${apt.id}`}
                className="px-3 py-2 bg-rose-50/40 dark:bg-rose-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Cancellation Requested: #{apt.tokenNumber} · {apt.patientName}
                  </span>
                  <span className="text-slate-500 ml-2">
                    {apt.doctorName} · {apt.date} {apt.time}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {onApproveCancellation && (
                    <button
                      type="button"
                      disabled={busyAppointmentId === apt.id}
                      onClick={() => onApproveCancellation(apt)}
                      className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Approve Cancellation</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Reception Desk Lookup & Primary Actions */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              aria-label="Reception arrival check-in search"
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              placeholder="Reception Check-in: Search patient by ID (SC-...), phone, name, or token #..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:border-teal-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!canCreateWalkIn}
              onClick={() => onOpenWalkIn()}
              className="px-3 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add Walk-in</span>
            </button>

            <button
              type="button"
              disabled={!canManageQueue || metrics.waitingCount === 0}
              onClick={onCallNext}
              className="px-3 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Call Next Token</span>
            </button>

            <button
              type="button"
              onClick={onOpenWaitingDisplay}
              className="px-3 py-2 text-xs font-semibold rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Monitor className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>Waiting Display</span>
            </button>
          </div>
        </div>

        {/* Instant Check-In / Walk-In Search Results */}
        {lookupQuery.trim().length >= 2 && (
          <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
            {lookupResults.appointments.length === 0 && lookupResults.patients.length === 0 ? (
              <div className="flex items-center justify-between text-xs text-slate-500 px-1 py-1">
                <span>No matching today appointments or registered patients found for &ldquo;{lookupQuery.trim()}&rdquo;.</span>
                {canCreateWalkIn && (
                  <button
                    type="button"
                    onClick={() => onOpenWalkIn()}
                    className="text-teal-600 dark:text-teal-400 font-semibold hover:underline cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Register Walk-in / New Patient →
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                {lookupResults.appointments.map((apt) => {
                  const branchObj = branches.find(
                    (b) => b.id === resolveRecordBranchId(apt.branchId)
                  );
                  const isScheduled = apt.status === 'Scheduled';
                  const isBusy = busyAppointmentId === apt.id;
                  return (
                    <div
                      key={apt.id}
                      className="px-3 py-2 bg-slate-50/60 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-teal-700 dark:text-teal-400 tabular-nums">
                            #{apt.tokenNumber}
                          </span>
                          <span>·</span>
                          <span>{apt.patientName}</span>
                          <span className="text-slate-400 font-mono">{apt.patientPhone}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {apt.doctorName} · {apt.time} · {branchObj?.code || 'MAIN'} · Status: {apt.status}
                          {apt.arrivalStatus ? ` (${apt.arrivalStatus})` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {onViewJourney && (
                          <button
                            type="button"
                            onClick={() => onViewJourney(apt)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Eye className="w-3.5 h-3.5 text-teal-600" />
                            <span>Journey</span>
                          </button>
                        )}
                        {isScheduled ? (
                          <button
                            type="button"
                            disabled={!canManageQueue || isBusy}
                            onClick={() => onQuickCheckIn(apt)}
                            className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>{isBusy ? 'Checking In...' : 'Confirm Check-In'}</span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 px-2 py-1 rounded bg-emerald-50 dark:bg-emerald-950/50">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{apt.status}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}

                {lookupResults.patients.map((pat) => (
                  <div
                    key={pat.id}
                    className="px-3 py-2 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-slate-400" />
                        <span>{pat.name}</span>
                        <span className="font-mono text-slate-500">{pat.patientId}</span>
                        <span className="text-slate-400 font-mono">· {pat.phone}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Existing Patient Record · No active appointment scheduled today
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!canCreateWalkIn}
                      onClick={() => onOpenWalkIn(pat.id)}
                      className="px-3 py-1.5 rounded-lg border border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/40 hover:bg-teal-100 text-teal-800 dark:text-teal-300 font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Reuse Profile · Walk-in</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
