/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Appointment,
  AppointmentStatus,
  AppNotification,
  BranchOperatingHoursConfig,
  CheckInValidationResult,
  ClinicBranch,
  ClinicHolidayClosure,
  ClinicResource,
  DoctorSetting,
  Patient,
  PatientArrivalStatus,
  QueueCorrectionAuditEntry,
  ReceptionDashboardMetrics,
  ResourceBooking,
  ResourceMaintenanceRecord,
  RolePermissionsMatrix,
  RoomAssignmentValidationResult,
  StaffDutySchedule,
  StaffLeaveRequest,
  StaffRole,
  WaitingRoomAnnouncement,
  WaitingRoomDisplayConfig,
  WaitingRoomDisplayMode,
  WaitingRoomDisplayToken,
} from '../types/clinic';
import { daysBetweenIso } from './analyticsEngine';
import {
  canDoctorServeBranch,
  canStaffAccessBranch,
  DEFAULT_BRANCH_ID,
  resolveRecordBranchId,
} from './branchIsolation';
import {
  getEffectiveBranchOperatingHours,
  isBranchOpenOnDateAndTime,
  validateAppointmentCalendarEligibility,
} from './clinicCalendar';
import { bookClinicResource, ResourceActor } from './clinicResources';
import { createSafeNotification } from './notifications';
import {
  formatMinutesTo12h,
  isAppointmentTimeOverlapping,
  normalizeAppointmentTime,
  parseTimeToMinutes,
} from './patientPortal';
import { DEFAULT_ROLE_PERMISSIONS, hasModulePermission } from './permissions';
import { isDoctorAvailableForAppointment } from './staffOperations';

export interface ReceptionActor {
  uid: string;
  name: string;
  role: StaffRole;
  branchId?: string;
  branchIds?: string[];
}

export interface WaitingRoomDisplayProjection {
  id: string;
  branchId: string;
  branchName: string;
  date: string;
  generatedAt: string;
  displayMode: WaitingRoomDisplayMode;
  nowServingTokens: WaitingRoomDisplayToken[];
  calledTokens: WaitingRoomDisplayToken[];
  waitingTokens: WaitingRoomDisplayToken[];
  pausedTokens: WaitingRoomDisplayToken[];
  tokens: WaitingRoomDisplayToken[];
  announcements: WaitingRoomAnnouncement[];
}

export const INITIAL_CONSULTATION_ROOMS: ClinicResource[] = [
  {
    id: 'room-101',
    name: 'Consultation Room 101',
    type: 'Consultation Room',
    branchId: 'branch-main',
    departmentName: 'General Internal Medicine',
    status: 'Available',
    operationalHours: '08:00 AM - 08:00 PM',
    capacity: 1,
    maintenanceStatus: 'Operational',
    active: true,
    updatedAt: '2026-03-01T00:00:00.000Z',
  },
  {
    id: 'room-102',
    name: 'Room 102',
    type: 'Consultation Room',
    branchId: 'branch-main',
    departmentName: 'General Internal Medicine',
    status: 'Available',
    operationalHours: '08:00 AM - 08:00 PM',
    capacity: 1,
    maintenanceStatus: 'Operational',
    active: true,
    updatedAt: '2026-03-01T00:00:00.000Z',
  },
  {
    id: 'room-104',
    name: 'Room 104',
    type: 'Consultation Room',
    branchId: 'branch-main',
    departmentName: 'Pediatrics & Neonatology',
    status: 'Available',
    operationalHours: '09:00 AM - 06:00 PM',
    capacity: 1,
    maintenanceStatus: 'Operational',
    active: true,
    updatedAt: '2026-03-01T00:00:00.000Z',
  },
  {
    id: 'room-north-201',
    name: 'North OPD Room 201',
    type: 'Consultation Room',
    branchId: 'branch-north',
    departmentName: 'General Internal Medicine',
    status: 'Available',
    operationalHours: '09:00 AM - 06:00 PM',
    capacity: 1,
    maintenanceStatus: 'Operational',
    active: true,
    updatedAt: '2026-03-01T00:00:00.000Z',
  },
];

export const ACTIVE_CHECKED_IN_STATUSES: ReadonlyArray<AppointmentStatus> = [
  'Checked In',
  'Waiting',
  'Paused',
  'Called',
  'In Consultation',
];

export const TERMINAL_APPOINTMENT_STATUSES: ReadonlyArray<AppointmentStatus> = [
  'Completed',
  'Cancelled',
];

export const ALLOWED_QUEUE_TRANSITIONS: Record<AppointmentStatus, ReadonlyArray<AppointmentStatus>> = {
  Scheduled: ['Checked In', 'Waiting', 'Called', 'In Consultation', 'No Show', 'Cancelled'],
  'Checked In': ['Waiting', 'Paused', 'Called', 'In Consultation', 'No Show', 'Cancelled'],
  Waiting: ['Checked In', 'Paused', 'Called', 'In Consultation', 'No Show', 'Cancelled'],
  Paused: ['Waiting', 'Called', 'In Consultation', 'No Show', 'Cancelled'],
  Called: ['Waiting', 'Paused', 'Called', 'In Consultation', 'No Show', 'Cancelled'],
  'In Consultation': ['Completed', 'Waiting', 'Paused', 'Cancelled'],
  Completed: [],
  Cancelled: [],
  'No Show': ['Waiting'],
};

/**
 * Checks whether the staff actor is permitted to operate the Reception / Queue Desk.
 */
export function canActorManageReceptionQueue(
  actor: ReceptionActor | null | undefined,
  action: 'view' | 'create' | 'edit' | 'cancel' = 'edit',
  roleMatrix: RolePermissionsMatrix = DEFAULT_ROLE_PERMISSIONS
): boolean {
  if (!actor || !actor.role) return false;
  if (actor.role === 'Admin') return true;
  if (actor.role === 'Accountant' || actor.role === 'Pharmacist') return false;
  return hasModulePermission(roleMatrix, actor.role, 'appointments', action);
}

/**
 * Converts a UTC ISO timestamp to a YYYY-MM-DD date string and minutes-since-midnight
 * in the configured branch IANA timezone (host-timezone independent).
 */
export function getBranchLocalDateAndMinutes(
  utcIso: string,
  timezone: string = 'Asia/Kolkata'
): { date: string; minutes: number } | null {
  const dt = new Date(utcIso);
  if (Number.isNaN(dt.getTime())) return null;

  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    const parts = formatter.formatToParts(dt);
    const map: Record<string, string> = {};
    for (const p of parts) {
      map[p.type] = p.value;
    }
    const hour = Number(map.hour) % 24;
    const minute = Number(map.minute);
    const date = `${map.year}-${map.month}-${map.day}`;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(hour) || Number.isNaN(minute)) {
      return null;
    }
    return { date, minutes: hour * 60 + minute };
  } catch {
    // Fallback to UTC if timezone identifier is invalid
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    return {
      date: `${y}-${m}-${d}`,
      minutes: dt.getUTCHours() * 60 + dt.getUTCMinutes(),
    };
  }
}

/**
 * Computes branch-local current date (YYYY-MM-DD) and formatted slot time string.
 */
export function getBranchLocalDateTimeStrings(
  utcIso: string = new Date().toISOString(),
  timezone: string = 'Asia/Kolkata'
): { date: string; time12h: string; minutes: number } {
  const local = getBranchLocalDateAndMinutes(utcIso, timezone);
  if (!local) {
    return { date: utcIso.slice(0, 10), time12h: '09:00 AM', minutes: 540 };
  }
  return {
    date: local.date,
    time12h: formatMinutesTo12h(local.minutes),
    minutes: local.minutes,
  };
}

/**
 * Searches existing permanent patient records using authorized identifiers
 * (Patient Code, mobile phone digits, or patient full name).
 * Never auto-creates new records.
 */
export function searchPatientsByAuthorizedIdentifiers(
  patients: Patient[],
  rawQuery: string,
  includeArchived: boolean = false
): Patient[] {
  const cleanQuery = rawQuery.trim().toLowerCase();
  const phoneDigitsQuery = cleanQuery.replace(/\D/g, '');
  const activePool = includeArchived
    ? patients
    : patients.filter((p) => p.status !== 'Archived');

  if (!cleanQuery) {
    return activePool.slice(0, 20);
  }

  const scored: Array<{ patient: Patient; score: number }> = [];
  for (const pat of activePool) {
    const code = (pat.patientId || '').toLowerCase();
    const name = (pat.name || '').toLowerCase();
    const phoneDigits = (pat.phone || '').replace(/\D/g, '');

    let score = 0;
    if (code === cleanQuery) score += 100;
    else if (code.includes(cleanQuery)) score += 60;

    if (phoneDigitsQuery.length >= 4) {
      if (phoneDigits === phoneDigitsQuery || phoneDigits.endsWith(phoneDigitsQuery)) {
        score += 90;
      } else if (phoneDigits.includes(phoneDigitsQuery)) {
        score += 55;
      }
    }

    if (name === cleanQuery) score += 85;
    else if (name.startsWith(cleanQuery)) score += 50;
    else if (name.includes(cleanQuery)) score += 30;

    if (score > 0) {
      scored.push({ patient: pat, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || a.patient.name.localeCompare(b.patient.name))
    .map((s) => s.patient);
}

/**
 * Finds an existing permanent patient record before creating a walk-in profile,
 * matching by clinic patient ID / code or normalized mobile digits.
 */
export function findExistingPatientForWalkIn(
  patients: Patient[],
  candidate: { id?: string; patientId?: string; phone?: string }
): Patient | null {
  const pool = patients.filter((p) => p.status !== 'Archived');
  if (candidate.id) {
    const byDocId = pool.find((p) => p.id === candidate.id);
    if (byDocId) return byDocId;
  }
  if (candidate.patientId) {
    const targetCode = candidate.patientId.trim().toLowerCase();
    const byCode = pool.find((p) => p.patientId.trim().toLowerCase() === targetCode);
    if (byCode) return byCode;
  }
  const cleanDigits = (candidate.phone || '').replace(/\D/g, '');
  if (cleanDigits.length >= 7) {
    const tail = cleanDigits.slice(-10);
    const byPhone = pool.find((p) => {
      const pDigits = (p.phone || '').replace(/\D/g, '');
      return pDigits === cleanDigits || (tail.length === 10 && pDigits.endsWith(tail));
    });
    if (byPhone) return byPhone;
  }
  return null;
}

/**
 * Classifies patient arrival relative to scheduled appointment time in branch timezone.
 */
export function classifyArrivalTiming(params: {
  appointmentDate: string;
  appointmentTime: string;
  arrivalIso: string;
  branchTimezone?: string;
  earlyThresholdMinutes?: number;
  lateGraceMinutes?: number;
}): {
  arrivalStatus: PatientArrivalStatus;
  minutesDifference: number;
} {
  const {
    appointmentDate,
    appointmentTime,
    arrivalIso,
    branchTimezone = 'Asia/Kolkata',
    earlyThresholdMinutes = 5,
    lateGraceMinutes = 15,
  } = params;

  const schedMins = parseTimeToMinutes(appointmentTime);
  const actual = getBranchLocalDateAndMinutes(arrivalIso, branchTimezone);
  if (schedMins === null || !actual) {
    return { arrivalStatus: 'On Time', minutesDifference: 0 };
  }

  const dayDiff = daysBetweenIso(appointmentDate, actual.date);
  const diffMinutes = dayDiff * 1440 + (actual.minutes - schedMins);

  if (diffMinutes < -earlyThresholdMinutes) {
    return { arrivalStatus: 'Early', minutesDifference: diffMinutes };
  }
  if (diffMinutes > lateGraceMinutes) {
    return { arrivalStatus: 'Late', minutesDifference: diffMinutes };
  }
  return { arrivalStatus: 'On Time', minutesDifference: diffMinutes };
}

/**
 * Validates check-in eligibility, branch isolation, and duplicate check-in prevention.
 */
export function validateAppointmentCheckIn(params: {
  appointment: Appointment;
  expectedBranchId?: string;
  actor: ReceptionActor | null | undefined;
  arrivalIso?: string;
  branchTimezone?: string;
  roleMatrix?: RolePermissionsMatrix;
}): CheckInValidationResult {
  const {
    appointment,
    expectedBranchId,
    actor,
    arrivalIso = new Date().toISOString(),
    branchTimezone = 'Asia/Kolkata',
    roleMatrix = DEFAULT_ROLE_PERMISSIONS,
  } = params;

  if (!canActorManageReceptionQueue(actor, 'edit', roleMatrix)) {
    return {
      valid: false,
      reason: 'Insufficient permissions to check in patients at reception.',
    };
  }

  const aptBranchId = resolveRecordBranchId(appointment.branchId);
  if (!canStaffAccessBranch(actor, aptBranchId)) {
    return {
      valid: false,
      reason: `Staff member is not authorized to check in patients for branch ${aptBranchId}.`,
    };
  }

  if (expectedBranchId && expectedBranchId !== 'all' && aptBranchId !== expectedBranchId) {
    return {
      valid: false,
      reason: `Appointment belongs to branch ${aptBranchId}, which does not match reception branch ${expectedBranchId}.`,
    };
  }

  if (appointment.status === 'Cancelled') {
    return {
      valid: false,
      reason: 'Cancelled appointments cannot be checked in.',
    };
  }

  if (appointment.status === 'Completed') {
    return {
      valid: false,
      reason: 'Completed appointments cannot be checked in again.',
    };
  }

  if (appointment.status === 'No Show') {
    return {
      valid: false,
      reason: 'Appointment is marked No Show. Re-queue via documented manual adjustment or book a walk-in.',
    };
  }

  if (ACTIVE_CHECKED_IN_STATUSES.includes(appointment.status) || Boolean(appointment.checkedInAt)) {
    return {
      valid: false,
      isDuplicate: true,
      reason: `Duplicate check-in prevented: Token #${appointment.tokenNumber} is already ${appointment.status}.`,
    };
  }

  const timing = classifyArrivalTiming({
    appointmentDate: appointment.date,
    appointmentTime: appointment.time,
    arrivalIso,
    branchTimezone,
  });

  return {
    valid: true,
    isDuplicate: false,
    arrivalStatus: timing.arrivalStatus,
    minutesDifference: timing.minutesDifference,
  };
}

/**
 * Builds the check-in state update payload for an existing Scheduled appointment.
 */
export function buildCheckedInAppointmentPayload(params: {
  appointment: Appointment;
  actor: ReceptionActor;
  expectedBranchId?: string;
  arrivalIso?: string;
  branchTimezone?: string;
  enterWaitingQueue?: boolean;
  roleMatrix?: RolePermissionsMatrix;
}): {
  updatedAppointment: Appointment;
  metadata: Partial<Appointment>;
  validation: CheckInValidationResult;
} {
  const arrivalIso = params.arrivalIso || new Date().toISOString();
  const validation = validateAppointmentCheckIn({
    appointment: params.appointment,
    expectedBranchId: params.expectedBranchId,
    actor: params.actor,
    arrivalIso,
    branchTimezone: params.branchTimezone,
    roleMatrix: params.roleMatrix,
  });

  if (!validation.valid) {
    throw new Error(validation.reason || 'Appointment check-in validation failed.');
  }

  const nextStatus: AppointmentStatus =
    params.enterWaitingQueue === false ? 'Checked In' : 'Waiting';

  const metadata: Partial<Appointment> = {
    checkedInAt: arrivalIso,
    checkedInByUid: params.actor.uid,
    checkedInByName: params.actor.name,
    arrivalStatus: validation.arrivalStatus || 'On Time',
    identityConfirmed: true,
    identityConfirmedAt: arrivalIso,
    identityConfirmedByName: params.actor.name,
    confirmationStatus: params.appointment.confirmationStatus || 'Confirmed',
    confirmedAt: params.appointment.confirmedAt || arrivalIso,
    confirmedByName: params.appointment.confirmedByName || params.actor.name,
  };

  return {
    updatedAppointment: {
      ...params.appointment,
      status: nextStatus,
      ...metadata,
    },
    metadata,
    validation,
  };
}

/**
 * Finds the next non-overlapping slot within branch operating hours for a walk-in patient.
 */
export function findNextAvailableWalkInSlot(params: {
  branch: ClinicBranch;
  doctor: DoctorSetting;
  date: string;
  existingAppointments: Appointment[];
  operatingConfigs: BranchOperatingHoursConfig[];
  holidays: ClinicHolidayClosure[];
  preferredTime?: string;
  nowIso?: string;
}): string | null {
  const {
    branch,
    doctor,
    date,
    existingAppointments,
    operatingConfigs,
    holidays,
    preferredTime,
    nowIso = new Date().toISOString(),
  } = params;

  const duration = Math.max(5, Number(doctor.slotDurationMinutes) || 15);

  if (preferredTime) {
    const normPref = normalizeAppointmentTime(preferredTime);
    if (normPref) {
      const openCheck = isBranchOpenOnDateAndTime({
        branchId: branch.id,
        date,
        time: normPref,
        configs: operatingConfigs,
        holidays,
        fallbackBranch: branch,
      });
      const hasOverlap = existingAppointments.some((a) => {
        if (a.date !== date || a.status === 'Cancelled' || a.status === 'No Show') return false;
        const sameDoc =
          a.doctorName === doctor.name || (doctor.id && a.doctorId === doctor.id);
        if (!sameDoc) return false;
        return isAppointmentTimeOverlapping(
          normPref,
          duration,
          a.time,
          Number(a.durationMinutes) || duration
        );
      });
      if (openCheck.isOpen && !hasOverlap) {
        return normPref;
      }
    }
  }

  const eff = getEffectiveBranchOperatingHours({
    branchId: branch.id,
    date,
    configs: operatingConfigs,
    fallbackBranch: branch,
  });

  const localNow = getBranchLocalDateAndMinutes(nowIso, branch.timezone);
  const earliestMin = localNow && localNow.date === date ? localNow.minutes : 0;

  const intervals = eff.intervals.length > 0
    ? eff.intervals
    : [{ start: branch.openingHours || '08:00 AM', end: branch.closingHours || '08:00 PM' }];

  for (const iv of intervals) {
    const sMin = parseTimeToMinutes(iv.start);
    const eMin = parseTimeToMinutes(iv.end);
    if (sMin === null || eMin === null || eMin <= sMin) continue;

    // Align scan in 5-minute increments starting at max(sMin, earliestMin rounded up)
    const startCursor = Math.max(sMin, Math.ceil(earliestMin / 5) * 5);
    for (let cursor = startCursor; cursor + duration <= eMin; cursor += duration) {
      const candidateTime = formatMinutesTo12h(cursor);
      const openCheck = isBranchOpenOnDateAndTime({
        branchId: branch.id,
        date,
        time: candidateTime,
        configs: operatingConfigs,
        holidays,
        fallbackBranch: branch,
      });
      if (!openCheck.isOpen) continue;

      const hasOverlap = existingAppointments.some((a) => {
        if (a.date !== date || a.status === 'Cancelled' || a.status === 'No Show') return false;
        const sameDoc =
          a.doctorName === doctor.name || (doctor.id && a.doctorId === doctor.id);
        if (!sameDoc) return false;
        return isAppointmentTimeOverlapping(
          candidateTime,
          duration,
          a.time,
          Number(a.durationMinutes) || duration
        );
      });
      if (!hasOverlap) {
        return candidateTime;
      }
    }
  }

  return null;
}

/**
 * Validates walk-in registration eligibility against branch operating hours, holidays,
 * doctor availability/leaves, branch permissions, and duplicate active queue checks.
 */
export function validateWalkInEligibility(params: {
  actor: ReceptionActor | null | undefined;
  patient: Patient | undefined | null;
  branch: ClinicBranch | undefined | null;
  doctor: DoctorSetting | undefined | null;
  date: string;
  time: string;
  existingAppointments: Appointment[];
  operatingConfigs: BranchOperatingHoursConfig[];
  holidays: ClinicHolidayClosure[];
  dutySchedules: StaffDutySchedule[];
  approvedLeaves: StaffLeaveRequest[];
  allDoctors: DoctorSetting[];
  roleMatrix?: RolePermissionsMatrix;
}): { valid: boolean; reason?: string; normalizedTime?: string } {
  const {
    actor,
    patient,
    branch,
    doctor,
    date,
    time,
    existingAppointments,
    operatingConfigs,
    holidays,
    dutySchedules,
    approvedLeaves,
    allDoctors,
    roleMatrix = DEFAULT_ROLE_PERMISSIONS,
  } = params;

  if (!canActorManageReceptionQueue(actor, 'create', roleMatrix)) {
    return {
      valid: false,
      reason: 'Insufficient permissions to register walk-in patients.',
    };
  }

  if (!patient) {
    return { valid: false, reason: 'Please select or register a permanent patient profile first.' };
  }
  if (patient.status === 'Archived') {
    return {
      valid: false,
      reason: `Patient profile ${patient.patientId} is archived and cannot be added to walk-in queue.`,
    };
  }

  if (!branch) {
    return { valid: false, reason: 'Valid clinic branch selection is required.' };
  }
  if (!branch.active) {
    return { valid: false, reason: `Branch ${branch.name} is currently inactive.` };
  }
  if (!canStaffAccessBranch(actor, branch.id)) {
    return {
      valid: false,
      reason: `Staff member is not authorized to add walk-in entries at branch ${branch.name}.`,
    };
  }

  if (!doctor) {
    return { valid: false, reason: 'Please select an eligible doctor for walk-in consultation.' };
  }
  if (!doctor.active) {
    return { valid: false, reason: `Dr. ${doctor.name} is currently inactive.` };
  }
  if (!canDoctorServeBranch(doctor, branch.id)) {
    return {
      valid: false,
      reason: `Dr. ${doctor.name} is not assigned to practice at branch ${branch.name}.`,
    };
  }

  const normalizedTime = normalizeAppointmentTime(time);
  if (!normalizedTime) {
    return { valid: false, reason: `Invalid walk-in time format: ${time}.` };
  }

  const calEligibility = validateAppointmentCalendarEligibility({
    branch,
    doctor,
    date,
    time: normalizedTime,
    configs: operatingConfigs,
    holidays,
    doctorSchedules: dutySchedules,
    approvedLeaves,
  });
  if (!calEligibility.eligible) {
    return {
      valid: false,
      reason: calEligibility.reason || 'Clinic or doctor is unavailable at the requested time.',
    };
  }

  const staffAvail = isDoctorAvailableForAppointment({
    doctorId: doctor.id,
    doctorName: doctor.name,
    date,
    time: normalizedTime,
    doctorSchedules: dutySchedules,
    approvedLeaves,
    clinicDoctors: allDoctors,
  });
  if (!staffAvail.available) {
    return {
      valid: false,
      reason: staffAvail.reason || 'Doctor schedule conflict or approved leave.',
    };
  }

  // Prevent duplicate active queue entry for the same patient with same doctor on the same day
  const duplicateActiveForPatient = existingAppointments.find(
    (a) =>
      a.patientId === patient.id &&
      a.date === date &&
      (a.doctorName === doctor.name || (doctor.id && a.doctorId === doctor.id)) &&
      ['Scheduled', 'Checked In', 'Waiting', 'Called', 'In Consultation'].includes(a.status)
  );
  if (duplicateActiveForPatient) {
    return {
      valid: false,
      reason: `${patient.name} already has active Token #${duplicateActiveForPatient.tokenNumber} (${duplicateActiveForPatient.status}) with ${doctor.name} today.`,
    };
  }

  const duration = Math.max(5, Number(doctor.slotDurationMinutes) || 15);
  const overlappingSlot = existingAppointments.find((a) => {
    if (a.date !== date || a.status === 'Cancelled' || a.status === 'No Show') return false;
    const sameDoc = a.doctorName === doctor.name || (doctor.id && a.doctorId === doctor.id);
    if (!sameDoc) return false;
    return isAppointmentTimeOverlapping(
      normalizedTime,
      duration,
      a.time,
      Number(a.durationMinutes) || duration
    );
  });
  if (overlappingSlot) {
    return {
      valid: false,
      reason: `Dr. ${doctor.name} already has Token #${overlappingSlot.tokenNumber} scheduled at ${overlappingSlot.time}. Pick an open walk-in slot.`,
    };
  }

  return { valid: true, normalizedTime };
}

/**
 * Transitions a queue item strictly following the Phase 54 state machine.
 * Never reorders or mutates tokenNumber.
 * Enforces mandatory reasons for manual adjustments, recalls, temporary unavailability, and reinstatements.
 */
export function transitionQueueStatus(params: {
  appointment: Appointment;
  nextStatus: AppointmentStatus;
  actor: ReceptionActor | null | undefined;
  reason?: string;
  isManualAdjustment?: boolean;
  roomId?: string;
  roomNumber?: string;
  nowIso?: string;
  roleMatrix?: RolePermissionsMatrix;
}): {
  updatedAppointment: Appointment;
  metadata: Partial<Appointment>;
  actionKind:
    | 'checked_in'
    | 'waiting'
    | 'paused'
    | 'resumed'
    | 'called'
    | 'recalled'
    | 'in_consultation'
    | 'completed'
    | 'no_show'
    | 'cancelled';
} {
  const {
    appointment,
    nextStatus,
    actor,
    reason,
    isManualAdjustment = false,
    roomId,
    roomNumber,
    nowIso = new Date().toISOString(),
    roleMatrix = DEFAULT_ROLE_PERMISSIONS,
  } = params;

  const permAction = nextStatus === 'Cancelled' ? 'cancel' : 'edit';
  if (!canActorManageReceptionQueue(actor, permAction, roleMatrix) || !actor) {
    throw new Error('Unauthorized role for updating clinic queue status.');
  }

  const aptBranchId = resolveRecordBranchId(appointment.branchId);
  if (!canStaffAccessBranch(actor, aptBranchId)) {
    throw new Error(`Unauthorized branch access for queue operations in ${aptBranchId}.`);
  }

  if (TERMINAL_APPOINTMENT_STATUSES.includes(appointment.status)) {
    throw new Error(`${appointment.status} appointments are terminal and cannot be modified.`);
  }

  const allowedTargets = ALLOWED_QUEUE_TRANSITIONS[appointment.status] || [];
  if (!allowedTargets.includes(nextStatus)) {
    throw new Error(
      `Invalid queue status transition from '${appointment.status}' to '${nextStatus}'.`
    );
  }

  if (appointment.status === 'No Show' && nextStatus === 'Waiting' && !isManualAdjustment) {
    throw new Error('Re-queuing a No Show appointment requires an explicit manual adjustment with reason.');
  }

  const cleanReason = (reason || '').trim();
  const isReturningToWaiting =
    (appointment.status === 'Called' && nextStatus === 'Waiting') ||
    (appointment.status === 'In Consultation' && nextStatus === 'Waiting') ||
    (appointment.status === 'No Show' && nextStatus === 'Waiting');
  const isPausing = nextStatus === 'Paused';
  const isResumingFromPause = appointment.status === 'Paused' && nextStatus !== 'Paused';
  const isRecall = appointment.status === 'Called' && nextStatus === 'Called';

  if (
    (isManualAdjustment || isReturningToWaiting || isPausing) &&
    cleanReason.length < 3
  ) {
    throw new Error(
      'A documented reason (at least 3 characters) is required for manual queue adjustments, pausing a queue entry, or marking a patient temporarily unavailable.'
    );
  }

  if (nextStatus === 'No Show' && appointment.status === 'In Consultation') {
    throw new Error('Cannot mark an ongoing consultation as No Show.');
  }

  const metadata: Partial<Appointment> = {};
  let actionKind:
    | 'checked_in'
    | 'waiting'
    | 'paused'
    | 'resumed'
    | 'called'
    | 'recalled'
    | 'in_consultation'
    | 'completed'
    | 'no_show'
    | 'cancelled' = 'waiting';

  if (nextStatus === 'Checked In') {
    actionKind = 'checked_in';
    if (!appointment.checkedInAt) {
      metadata.checkedInAt = nowIso;
      metadata.checkedInByUid = actor.uid;
      metadata.checkedInByName = actor.name;
    }
  } else if (nextStatus === 'Waiting') {
    actionKind = isResumingFromPause ? 'resumed' : 'waiting';
    if (!appointment.checkedInAt) {
      metadata.checkedInAt = nowIso;
      metadata.checkedInByUid = actor.uid;
      metadata.checkedInByName = actor.name;
    }
  } else if (nextStatus === 'Paused') {
    actionKind = 'paused';
    metadata.pausedAt = nowIso;
    metadata.pausedByUid = actor.uid;
    metadata.pausedByName = actor.name;
    metadata.pauseReason = cleanReason;
  } else if (nextStatus === 'Called') {
    actionKind = isResumingFromPause ? 'resumed' : isRecall ? 'recalled' : 'called';
    metadata.calledAt = nowIso;
    metadata.calledByUid = actor.uid;
    metadata.calledByName = actor.name;
    if (roomId) metadata.assignedRoomId = roomId;
    if (roomNumber) metadata.assignedRoomNumber = roomNumber;
  } else if (nextStatus === 'In Consultation') {
    actionKind = 'in_consultation';
    metadata.consultationStartedAt = appointment.consultationStartedAt || nowIso;
    if (!appointment.calledAt) {
      metadata.calledAt = nowIso;
      metadata.calledByUid = actor.uid;
      metadata.calledByName = actor.name;
    }
    if (!appointment.checkedInAt) {
      metadata.checkedInAt = nowIso;
      metadata.checkedInByUid = actor.uid;
      metadata.checkedInByName = actor.name;
    }
    if (roomId) metadata.assignedRoomId = roomId;
    if (roomNumber) metadata.assignedRoomNumber = roomNumber;
  } else if (nextStatus === 'Completed') {
    actionKind = 'completed';
    metadata.completedAt = appointment.completedAt || nowIso;
  } else if (nextStatus === 'No Show') {
    actionKind = 'no_show';
    metadata.noShowRecordedAt = nowIso;
    metadata.noShowRecordedByName = actor.name;
    if (cleanReason) {
      metadata.queueAdjustmentReason = cleanReason;
      metadata.queueAdjustedAt = nowIso;
      metadata.queueAdjustedByName = actor.name;
    }
  } else if (nextStatus === 'Cancelled') {
    actionKind = 'cancelled';
    if (cleanReason) {
      metadata.cancellationReason = cleanReason;
    }
  }

  if (isManualAdjustment || isReturningToWaiting || isPausing || isResumingFromPause || (isRecall && cleanReason)) {
    metadata.queueAdjustmentReason =
      cleanReason || (isResumingFromPause ? 'Resumed in queue' : 'Patient recalled at reception');
    metadata.queueAdjustedAt = nowIso;
    metadata.queueAdjustedByName = actor.name;
  }

  if (isManualAdjustment || isReturningToWaiting || isPausing || isResumingFromPause || nextStatus === 'No Show') {
    const auditEntry: QueueCorrectionAuditEntry = {
      id: `qaud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      previousStatus: appointment.status,
      nextStatus,
      reason: cleanReason || `${appointment.status} -> ${nextStatus}`,
      isManualAdjustment: Boolean(isManualAdjustment || isReturningToWaiting || isPausing),
      previousRoomNumber: appointment.assignedRoomNumber,
      nextRoomNumber: roomNumber || appointment.assignedRoomNumber,
    };
    metadata.queueAuditTrail = [...(appointment.queueAuditTrail || []), auditEntry].slice(-50);
  }

  // Strictly preserve tokenNumber
  const updatedAppointment: Appointment = {
    ...appointment,
    ...metadata,
    status: nextStatus,
    tokenNumber: appointment.tokenNumber,
  };

  return {
    updatedAppointment,
    metadata,
    actionKind,
  };
}

/**
 * Returns branch/date-scoped queue appointments sorted monotonically by tokenNumber
 * without mutating original token numbers.
 */
export function getOrderedQueueForBranch(params: {
  appointments: Appointment[];
  branchId?: string;
  date?: string;
  doctorName?: string;
  onlyActiveQueue?: boolean;
}): Appointment[] {
  const { appointments, branchId, date, doctorName, onlyActiveQueue = false } = params;
  return appointments
    .filter((a) => {
      if (branchId && branchId !== 'all' && resolveRecordBranchId(a.branchId) !== branchId) {
        return false;
      }
      if (date && a.date !== date) return false;
      if (doctorName && doctorName !== 'all' && a.doctorName !== doctorName) return false;
      if (onlyActiveQueue) {
        return ['Checked In', 'Waiting', 'Paused', 'Called', 'In Consultation'].includes(a.status);
      }
      return true;
    })
    .slice()
    .sort((a, b) => a.tokenNumber - b.tokenNumber);
}

/**
 * Selects the next patient in queue to call (FIFO by tokenNumber).
 * If calling a patient out-of-order while an earlier Checked In / Waiting patient is ahead,
 * requires a documented skipReason so token order is never silently bypassed.
 */
export function selectNextPatientToCall(params: {
  appointments: Appointment[];
  branchId: string;
  date: string;
  doctorName?: string;
  targetAppointmentId?: string;
  skipReason?: string;
}): {
  target: Appointment;
  wasOutOfOrder: boolean;
  skippedTokens: number[];
} {
  const orderedWaiting = getOrderedQueueForBranch({
    appointments: params.appointments,
    branchId: params.branchId,
    date: params.date,
    doctorName: params.doctorName,
  }).filter((a) => a.status === 'Waiting' || a.status === 'Checked In');

  if (orderedWaiting.length === 0) {
    throw new Error('No Checked In or Waiting patients currently in the queue to call.');
  }

  if (!params.targetAppointmentId) {
    return {
      target: orderedWaiting[0],
      wasOutOfOrder: false,
      skippedTokens: [],
    };
  }

  const chosen = orderedWaiting.find((a) => a.id === params.targetAppointmentId);
  if (!chosen) {
    throw new Error('Selected patient is not currently in Waiting or Checked In status.');
  }

  const ahead = orderedWaiting.filter((a) => a.tokenNumber < chosen.tokenNumber);
  if (ahead.length > 0 && (!params.skipReason || params.skipReason.trim().length < 3)) {
    throw new Error(
      `Manual skip reason is required when calling Token #${chosen.tokenNumber} ahead of waiting Token(s) ${ahead.map((x) => `#${x.tokenNumber}`).join(', ')}.`
    );
  }

  return {
    target: chosen,
    wasOutOfOrder: ahead.length > 0,
    skippedTokens: ahead.map((x) => x.tokenNumber),
  };
}

/**
 * Converts an appointment's date + local time + duration into UTC ISO timestamps
 * suitable for ClinicResource booking overlap checks.
 */
export function buildAppointmentUtcWindow(params: {
  date: string;
  time: string;
  durationMinutes?: number;
  branchTimezone?: string;
}): { startIso: string; endIso: string } {
  const mins = parseTimeToMinutes(params.time) ?? 540;
  const dur = Math.max(5, Number(params.durationMinutes) || 15);
  const [y, m, d] = params.date.split('-').map(Number);

  // Approximate UTC offset for branch timezone using Intl formatting at noon UTC
  let offsetMinutes = 0;
  if (params.branchTimezone) {
    const refNoonUtc = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    const localAtNoon = getBranchLocalDateAndMinutes(
      refNoonUtc.toISOString(),
      params.branchTimezone
    );
    if (localAtNoon) {
      const noonDateStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dayShift = daysBetweenIso(noonDateStr, localAtNoon.date);
      offsetMinutes = dayShift * 1440 + (localAtNoon.minutes - 720);
    }
  }

  const baseUtcMs = Date.UTC(y, m - 1, d, 0, 0, 0) + (mins - offsetMinutes) * 60_000;
  const startIso = new Date(baseUtcMs).toISOString();
  const endIso = new Date(baseUtcMs + dur * 60_000).toISOString();
  return { startIso, endIso };
}

/**
 * Validates assigning a ClinicResource consultation room to a queue appointment,
 * checking branch isolation, maintenance status, room conflicts, and active doctor overlap.
 * Never transfers clinical responsibility.
 */
export function validateRoomAssignment(params: {
  appointment: Appointment;
  room: ClinicResource | undefined | null;
  allAppointments: Appointment[];
  existingResourceBookings: ResourceBooking[];
  activeMaintenance: ResourceMaintenanceRecord[];
  actor: ReceptionActor | null | undefined;
  branchTimezone?: string;
  roleMatrix?: RolePermissionsMatrix;
}): RoomAssignmentValidationResult & {
  startDateTime?: string;
  endDateTime?: string;
} {
  const {
    appointment,
    room,
    allAppointments,
    existingResourceBookings,
    activeMaintenance,
    actor,
    branchTimezone = 'Asia/Kolkata',
    roleMatrix = DEFAULT_ROLE_PERMISSIONS,
  } = params;

  if (!canActorManageReceptionQueue(actor, 'edit', roleMatrix) || !actor) {
    return { valid: false, reason: 'Unauthorized role for room assignment.' };
  }

  const aptBranchId = resolveRecordBranchId(appointment.branchId);
  if (!canStaffAccessBranch(actor, aptBranchId)) {
    return {
      valid: false,
      reason: `Staff member cannot assign rooms in unauthorized branch ${aptBranchId}.`,
    };
  }

  if (TERMINAL_APPOINTMENT_STATUSES.includes(appointment.status) || appointment.status === 'No Show') {
    return {
      valid: false,
      reason: `Cannot assign a consultation room to a ${appointment.status} appointment.`,
    };
  }

  if (!room) {
    return { valid: false, reason: 'Selected consultation room does not exist.' };
  }

  if (room.branchId !== aptBranchId) {
    return {
      valid: false,
      reason: `Room "${room.name}" belongs to branch ${room.branchId}, not ${aptBranchId}.`,
    };
  }

  if (!room.active || room.status === 'Inactive') {
    return { valid: false, reason: `Room "${room.name}" is inactive.` };
  }

  if (room.maintenanceStatus === 'Under Maintenance' || room.status === 'Maintenance') {
    return {
      valid: false,
      reason: `Room "${room.name}" is currently under maintenance and cannot be assigned.`,
    };
  }

  // Check active appointment occupancy on the same room
  const occupyingApt = allAppointments.find(
    (a) =>
      a.id !== appointment.id &&
      a.date === appointment.date &&
      resolveRecordBranchId(a.branchId) === aptBranchId &&
      a.assignedRoomId === room.id &&
      (a.status === 'Called' || a.status === 'In Consultation')
  );
  if (occupyingApt) {
    return {
      valid: false,
      reason: `Room "${room.name}" is currently occupied by Token #${occupyingApt.tokenNumber} (${occupyingApt.status}).`,
    };
  }

  const { startIso, endIso } = buildAppointmentUtcWindow({
    date: appointment.date,
    time: appointment.time,
    durationMinutes: appointment.durationMinutes,
    branchTimezone,
  });

  // Check Phase 52 resource booking / maintenance schedule overlap
  const resourceActor: ResourceActor = {
    uid: actor.uid,
    name: actor.name,
    role: actor.role,
    branchId: actor.branchId ?? DEFAULT_BRANCH_ID,
    branchIds: actor.branchIds,
  };

  try {
    const filteredBookings = existingResourceBookings.filter(
      (b) => !(b.sourceModule === 'appointment' && b.sourceRecordId === appointment.id)
    );
    bookClinicResource({
      actor: resourceActor,
      resource: room,
      existingBookings: filteredBookings,
      activeMaintenance,
      startDateTime: startIso,
      endDateTime: endIso,
      sourceModule: 'appointment',
      sourceRecordId: appointment.id,
      sourceRecordReference: `Token #${appointment.tokenNumber}`,
    });
  } catch (err: any) {
    return {
      valid: false,
      reason: err?.message || `Room "${room.name}" has a scheduling conflict.`,
    };
  }

  return { valid: true, startDateTime: startIso, endDateTime: endIso };
}

/**
 * Checks whether the assigned doctor already has an active In Consultation encounter
 * on the same day at the clinic.
 */
export function hasActiveDoctorConsultationConflict(params: {
  appointments: Appointment[];
  targetAppointment: Appointment;
}): { conflict: boolean; conflictingToken?: number } {
  const { appointments, targetAppointment } = params;
  const activeOther = appointments.find(
    (a) =>
      a.id !== targetAppointment.id &&
      a.date === targetAppointment.date &&
      a.status === 'In Consultation' &&
      (a.doctorName === targetAppointment.doctorName ||
        (Boolean(targetAppointment.doctorId) && a.doctorId === targetAppointment.doctorId))
  );
  if (activeOther) {
    return { conflict: true, conflictingToken: activeOther.tokenNumber };
  }
  return { conflict: false };
}

/**
 * Assigns a validated consultation room to an appointment and creates a Phase 52 ResourceBooking.
 * Preserves the original responsible doctor and never alters tokenNumber.
 */
export function assignConsultationRoom(params: {
  appointment: Appointment;
  room: ClinicResource;
  allAppointments: Appointment[];
  existingResourceBookings: ResourceBooking[];
  activeMaintenance: ResourceMaintenanceRecord[];
  actor: ReceptionActor;
  branchTimezone?: string;
  nowIso?: string;
  roleMatrix?: RolePermissionsMatrix;
}): {
  updatedAppointment: Appointment;
  booking: ResourceBooking;
  updatedBookings: ResourceBooking[];
  updatedResources: ClinicResource[];
} {
  const nowIso = params.nowIso || new Date().toISOString();
  const validation = validateRoomAssignment({
    appointment: params.appointment,
    room: params.room,
    allAppointments: params.allAppointments,
    existingResourceBookings: params.existingResourceBookings,
    activeMaintenance: params.activeMaintenance,
    actor: params.actor,
    branchTimezone: params.branchTimezone,
    roleMatrix: params.roleMatrix,
  });

  if (!validation.valid || !validation.startDateTime || !validation.endDateTime) {
    throw new Error(validation.reason || 'Room assignment validation failed.');
  }

  const resourceActor: ResourceActor = {
    uid: params.actor.uid,
    name: params.actor.name,
    role: params.actor.role,
    branchId: params.actor.branchId ?? DEFAULT_BRANCH_ID,
    branchIds: params.actor.branchIds,
  };

  // Cancel any previous appointment room booking before attaching new room
  const cleanedBookings = params.existingResourceBookings.map((b) =>
    b.sourceModule === 'appointment' &&
    b.sourceRecordId === params.appointment.id &&
    b.status === 'Booked'
      ? { ...b, status: 'Cancelled' as const }
      : b
  );

  const bookingRes = bookClinicResource({
    actor: resourceActor,
    resource: params.room,
    existingBookings: cleanedBookings,
    activeMaintenance: params.activeMaintenance,
    startDateTime: validation.startDateTime,
    endDateTime: validation.endDateTime,
    sourceModule: 'appointment',
    sourceRecordId: params.appointment.id,
    sourceRecordReference: `Token #${params.appointment.tokenNumber}`,
    nowIso,
  });

  const updatedAppointment: Appointment = {
    ...params.appointment,
    assignedRoomId: params.room.id,
    assignedRoomNumber: params.room.name,
    tokenNumber: params.appointment.tokenNumber,
    doctorName: params.appointment.doctorName,
    doctorId: params.appointment.doctorId,
  };

  return {
    updatedAppointment,
    booking: bookingRes.booking,
    updatedBookings: bookingRes.updatedBookings,
    updatedResources: [],
  };
}

/**
 * Generates an irreversible privacy-safe masked display label (e.g. "R*** S***")
 * strictly used ONLY when Admin explicitly enables 'token_and_masked_name' display mode.
 * Never exposes full name, phone, email, ID, diagnosis, or prescription.
 */
export function maskPatientDisplayLabel(rawName: string): string {
  const parts = String(rawName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'P***';
  return parts
    .slice(0, 2)
    .map((word) => {
      const first = word.charAt(0).toUpperCase();
      return `${first}***`;
    })
    .join(' ');
}

/**
 * Generates a strictly Zero-PII Waiting Room Display projection (defaults to token_only).
 * NEVER exposes patientId, patientName, patientPhone, symptoms, diagnosis, or prescription details.
 */
export function buildPrivacySafeWaitingRoomDisplay(params: {
  appointments: Appointment[];
  branchId: string;
  branchName?: string;
  date: string;
  department?: string;
  nowIso?: string;
  config?: WaitingRoomDisplayConfig | null;
}): WaitingRoomDisplayProjection {
  const {
    appointments,
    branchId,
    branchName = branchId,
    date,
    department,
    nowIso = new Date().toISOString(),
    config,
  } = params;

  const displayMode: WaitingRoomDisplayMode =
    config?.displayMode === 'token_and_masked_name' ? 'token_and_masked_name' : 'token_only';
  const showDept = config?.showDepartment ?? true;
  const showRoom = config?.showRoomNumber ?? true;

  const activeItems = appointments
    .filter((a) => {
      if (branchId && branchId !== 'all' && resolveRecordBranchId(a.branchId) !== branchId) {
        return false;
      }
      if (date && a.date !== date) return false;
      if (department && department !== 'all' && a.department !== department) return false;
      return ['Checked In', 'Waiting', 'Paused', 'Called', 'In Consultation'].includes(a.status);
    })
    .slice()
    .sort((a, b) => a.tokenNumber - b.tokenNumber);

  // Determine the most recently called token per branch/department to label as "Serving Now"
  const calledItems = activeItems.filter((a) => a.status === 'Called');
  const latestCalledId =
    calledItems.length > 0
      ? calledItems
          .slice()
          .sort((a, b) => (b.calledAt || '').localeCompare(a.calledAt || '') || b.tokenNumber - a.tokenNumber)[0]
          .id
      : null;

  const tokens: WaitingRoomDisplayToken[] = activeItems.map((apt) => {
    let displayStatus: WaitingRoomDisplayToken['displayStatus'] = 'Waiting';
    if (apt.status === 'In Consultation') {
      displayStatus = 'In Consultation';
    } else if (apt.status === 'Called') {
      displayStatus = apt.id === latestCalledId ? 'Serving Now' : 'Called';
    } else if (apt.status === 'Paused') {
      displayStatus = 'Paused';
    } else {
      displayStatus = 'Waiting';
    }

    return {
      tokenNumber: Number(apt.tokenNumber),
      status: apt.status,
      department: showDept ? String(apt.department || 'General OPD') : 'OPD',
      ...(showRoom && apt.assignedRoomNumber ? { roomNumber: String(apt.assignedRoomNumber) } : {}),
      ...(apt.calledAt ? { calledAt: String(apt.calledAt) } : {}),
      displayStatus,
      ...(displayMode === 'token_and_masked_name'
        ? { maskedLabel: maskPatientDisplayLabel(apt.patientName) }
        : {}),
    };
  });

  const nowServingTokens = tokens.filter(
    (t) => t.displayStatus === 'Serving Now' || t.displayStatus === 'In Consultation'
  );
  const calledTokens = tokens.filter(
    (t) => t.displayStatus === 'Serving Now' || t.displayStatus === 'Called'
  );
  const waitingTokens = tokens.filter((t) => t.displayStatus === 'Waiting');
  const pausedTokens = tokens.filter((t) => t.displayStatus === 'Paused');

  const activeAnnouncements = (config?.announcements || []).filter(
    (ann) => ann.active && (!ann.branchId || ann.branchId === 'all' || ann.branchId === branchId)
  );

  return {
    id: `display_${branchId || DEFAULT_BRANCH_ID}`,
    branchId: branchId || DEFAULT_BRANCH_ID,
    branchName,
    date,
    generatedAt: nowIso,
    displayMode,
    nowServingTokens,
    calledTokens,
    waitingTokens,
    pausedTokens,
    tokens,
    announcements: activeAnnouncements,
  };
}

/**
 * Computes aggregate reception dashboard metrics for authorized branch(es).
 * Zero PII: returns counts and average wait minutes only.
 */
export function computeReceptionDashboardMetrics(params: {
  appointments: Appointment[];
  branchId?: string;
  date?: string;
  nowIso?: string;
}): ReceptionDashboardMetrics {
  const { appointments, branchId, date, nowIso = new Date().toISOString() } = params;
  const nowMs = Date.parse(nowIso) || Date.now();

  const scoped = appointments.filter((a) => {
    if (branchId && branchId !== 'all' && resolveRecordBranchId(a.branchId) !== branchId) {
      return false;
    }
    if (date && a.date !== date) return false;
    return true;
  });

  let expectedCount = 0;
  let arrivedCount = 0;
  let waitingCount = 0;
  let pausedCount = 0;
  let calledCount = 0;
  let inConsultationCount = 0;
  let walkInCount = 0;
  let noShowCount = 0;
  let completedCount = 0;

  let totalWaitMinutes = 0;
  let waitSampleCount = 0;

  for (const apt of scoped) {
    if (apt.status !== 'Cancelled') {
      expectedCount += 1;
    }
    if (
      apt.status !== 'Cancelled' &&
      (apt.isWalkIn || apt.bookingSource === 'Walk-in')
    ) {
      walkInCount += 1;
    }

    const hasArrived =
      Boolean(apt.checkedInAt) ||
      ['Checked In', 'Waiting', 'Paused', 'Called', 'In Consultation', 'Completed'].includes(apt.status);
    if (hasArrived) {
      arrivedCount += 1;
    }

    if (apt.status === 'Checked In' || apt.status === 'Waiting') {
      waitingCount += 1;
    } else if (apt.status === 'Paused') {
      pausedCount += 1;
    } else if (apt.status === 'Called') {
      calledCount += 1;
    } else if (apt.status === 'In Consultation') {
      inConsultationCount += 1;
    } else if (apt.status === 'No Show') {
      noShowCount += 1;
    } else if (apt.status === 'Completed') {
      completedCount += 1;
    }

    if (apt.checkedInAt && apt.status !== 'Cancelled') {
      const checkInMs = Date.parse(apt.checkedInAt);
      if (!Number.isNaN(checkInMs)) {
        const endMs = apt.calledAt ? Date.parse(apt.calledAt) : nowMs;
        if (!Number.isNaN(endMs) && endMs >= checkInMs) {
          const waitMins = (endMs - checkInMs) / 60_000;
          // Bound reasonable same-day wait calculation
          if (waitMins <= 720) {
            totalWaitMinutes += waitMins;
            waitSampleCount += 1;
          }
        }
      }
    }
  }

  const averageWaitMinutes =
    waitSampleCount > 0 ? Math.round((totalWaitMinutes / waitSampleCount) * 10) / 10 : 0;

  return {
    expectedCount,
    arrivedCount,
    waitingCount,
    pausedCount,
    calledCount,
    inConsultationCount,
    walkInCount,
    noShowCount,
    completedCount,
    averageWaitMinutes,
  };
}

/**
 * Builds a privacy-safe, duplicate-resistant internal staff notification
 * for reception check-in, walk-in, token calls, room assignments, queue holds, and no-shows.
 * Never exposes patient names, phones, symptoms, diagnosis, or clinical notes.
 */
export function buildReceptionQueueNotification(params: {
  type:
    | 'patient_checked_in'
    | 'patient_waiting'
    | 'patient_walk_in'
    | 'queue_token_called'
    | 'queue_token_paused'
    | 'queue_token_resumed'
    | 'room_assigned'
    | 'patient_no_show';
  appointment: Pick<
    Appointment,
    'id' | 'tokenNumber' | 'department' | 'branchId' | 'assignedRoomNumber' | 'date' | 'calledAt' | 'pausedAt'
  >;
  branchCode?: string;
  roomNumber?: string;
  createdByUid?: string;
}): AppNotification {
  const branchLabel = params.branchCode || resolveRecordBranchId(params.appointment.branchId);
  const room = params.roomNumber || params.appointment.assignedRoomNumber;
  const dept = params.appointment.department || 'General OPD';
  const token = params.appointment.tokenNumber;

  const copy: Record<typeof params.type, { title: string; message: string; priority: 'normal' | 'high' }> = {
    patient_checked_in: {
      title: `Token #${token} Checked In`,
      message: `Queue Token #${token} checked in at ${branchLabel} (${dept}).`,
      priority: 'normal',
    },
    patient_waiting: {
      title: `Token #${token} Waiting in Queue`,
      message: `Queue Token #${token} is now waiting at ${branchLabel} (${dept}).`,
      priority: 'normal',
    },
    patient_walk_in: {
      title: `Walk-in Token #${token} Issued`,
      message: `Walk-in Queue Token #${token} added to waiting room at ${branchLabel} (${dept}).`,
      priority: 'normal',
    },
    queue_token_called: {
      title: `Token #${token} Called`,
      message: room
        ? `Queue Token #${token} has been called to ${room} (${dept}, ${branchLabel}).`
        : `Queue Token #${token} has been called for consultation (${dept}, ${branchLabel}).`,
      priority: 'normal',
    },
    queue_token_paused: {
      title: `Token #${token} Temporarily Paused`,
      message: `Queue Token #${token} is temporarily paused at ${branchLabel} (${dept}).`,
      priority: 'normal',
    },
    queue_token_resumed: {
      title: `Token #${token} Resumed`,
      message: `Queue Token #${token} has resumed active queue progression at ${branchLabel} (${dept}).`,
      priority: 'normal',
    },
    room_assigned: {
      title: `Room Assigned for Token #${token}`,
      message: `Consultation room ${room || 'assigned'} linked to Token #${token} (${dept}, ${branchLabel}).`,
      priority: 'normal',
    },
    patient_no_show: {
      title: `Token #${token} Marked No-Show`,
      message: `Queue Token #${token} marked No Show at ${branchLabel} (${dept}).`,
      priority: 'normal',
    },
  };

  const info = copy[params.type];
  const dedupSuffix =
    params.type === 'room_assigned'
      ? room || 'room'
      : params.type === 'queue_token_called'
      ? params.appointment.calledAt || params.appointment.date
      : params.type === 'queue_token_paused'
      ? params.appointment.pausedAt || params.appointment.date
      : params.appointment.date;

  return createSafeNotification({
    recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
    title: info.title,
    message: info.message,
    type: params.type,
    category: 'appointments',
    relatedRecordId: params.appointment.id,
    actionModule: 'appointments',
    createdByUid: params.createdByUid,
    priority: info.priority,
    dedupKey: `${params.type}__${params.appointment.id}__${dedupSuffix}`.slice(0, 128),
  });
}
