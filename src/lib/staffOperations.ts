/**
 * SmartCare Clinic — Staff Operations, Duty Scheduling, Attendance & Leave Management Engine (Phase 27)
 */

import {
  StaffDutySchedule,
  StaffAttendanceRecord,
  StaffLeaveRequest,
  StaffRole,
  StaffMember,
  Doctor,
  ShiftType,
} from '../types/clinic';

/** Converts "HH:mm" to minutes from midnight */
export function timeStringToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map((x) => parseInt(x, 10));
  return (h || 0) * 60 + (m || 0);
}

/** Formats minutes from midnight to "HH:mm" */
export function minutesToTimeString(minutes: number): string {
  const clamped = Math.max(0, Math.min(1439, minutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Validates whether a proposed shift overlaps with any existing scheduled shift
 * for the same staff member on the same date.
 */
export function validateShiftOverlap(params: {
  existingSchedules: StaffDutySchedule[];
  staffId: string;
  date: string;
  startTime: string;
  endTime: string;
  excludeScheduleId?: string;
}): { hasConflict: boolean; conflictingSchedule?: StaffDutySchedule; valid: boolean; error?: string } {
  const { existingSchedules, staffId, date, startTime, endTime, excludeScheduleId } = params;

  const newStart = timeStringToMinutes(startTime);
  const newEnd = timeStringToMinutes(endTime);

  if (newEnd <= newStart) {
    throw new Error('Shift end time must be after start time.');
  }

  const sameDaySchedules = existingSchedules.filter(
    (s) =>
      s.staffId === staffId &&
      s.date === date &&
      s.status !== 'Cancelled' &&
      s.id !== excludeScheduleId
  );

  for (const schedule of sameDaySchedules) {
    const existingStart = timeStringToMinutes(schedule.startTime);
    const existingEnd = timeStringToMinutes(schedule.endTime);

    // Two intervals [A_start, A_end] and [B_start, B_end] overlap if max(A_start, B_start) < min(A_end, B_end)
    const overlapStart = Math.max(newStart, existingStart);
    const overlapEnd = Math.min(newEnd, existingEnd);

    if (overlapStart < overlapEnd) {
      return {
        hasConflict: true,
        conflictingSchedule: schedule,
        valid: false,
        error: `Conflicting shift already scheduled from ${schedule.startTime} to ${schedule.endTime} (${schedule.shift || schedule.shiftType || 'Shift'}).`,
      };
    }
  }

  return { hasConflict: false, valid: true };
}

/**
 * Records staff check-in with duplicate prevention and late arrival calculation.
 */
export function processStaffCheckIn(params: {
  staffId: string;
  staffName: string;
  staffRole: StaffRole;
  date: string; // YYYY-MM-DD
  checkInTime: string; // HH:mm
  scheduleForToday?: StaffDutySchedule;
  existingRecordToday?: StaffAttendanceRecord;
}): StaffAttendanceRecord {
  const {
    staffId,
    staffName,
    staffRole,
    date,
    checkInTime,
    scheduleForToday,
    existingRecordToday,
  } = params;

  if (existingRecordToday && existingRecordToday.checkInTime) {
    throw new Error(
      `Duplicate check-in prevented: ${staffName} has already checked in today at ${existingRecordToday.checkInTime}.`
    );
  }

  const checkInMin = timeStringToMinutes(checkInTime);
  let isLate = false;
  let lateMinutes = 0;

  if (scheduleForToday) {
    const scheduledStartMin = timeStringToMinutes(scheduleForToday.startTime);
    // Grace period of 15 minutes before marking late
    if (checkInMin > scheduledStartMin + 15) {
      isLate = true;
      lateMinutes = checkInMin - scheduledStartMin;
    }
  }

  const nowIso = new Date().toISOString();
  const id = existingRecordToday?.id || `att-${staffId}-${date}`;

  return {
    id,
    staffId,
    staffName,
    staffRole,
    role: staffRole,
    date,
    checkInTime,
    status: isLate ? 'Late' : 'Present',
    shift: scheduleForToday?.shift || scheduleForToday?.shiftType,
    isLate,
    lateMinutes: isLate ? lateMinutes : undefined,
    createdAt: existingRecordToday?.createdAt || nowIso,
    updatedAt: nowIso,
  };
}

/**
 * Records staff check-out with prior check-in requirement and early departure calculation.
 */
export function processStaffCheckOut(params: {
  record: StaffAttendanceRecord;
  checkOutTime: string; // HH:mm
  scheduleForToday?: StaffDutySchedule;
}): StaffAttendanceRecord {
  const { record, checkOutTime, scheduleForToday } = params;

  if (!record || !record.checkInTime) {
    throw new Error('Cannot check out without an active check-in record.');
  }

  if (record.checkOutTime) {
    throw new Error(`Staff member has already checked out today at ${record.checkOutTime}.`);
  }

  const checkInMin = timeStringToMinutes(record.checkInTime);
  const checkOutMin = timeStringToMinutes(checkOutTime);

  if (checkOutMin <= checkInMin) {
    throw new Error('Check-out time must be after check-in time.');
  }

  let isEarlyDeparture = false;
  let earlyDepartureMinutes = 0;

  if (scheduleForToday) {
    const scheduledEndMin = timeStringToMinutes(scheduleForToday.endTime);
    // Departure > 15 minutes before scheduled end is flagged as early departure
    if (checkOutMin < scheduledEndMin - 15) {
      isEarlyDeparture = true;
      earlyDepartureMinutes = scheduledEndMin - checkOutMin;
    }
  }

  const nowIso = new Date().toISOString();

  return {
    ...record,
    checkOutTime,
    isEarlyDeparture,
    earlyDepartureMinutes: isEarlyDeparture ? earlyDepartureMinutes : undefined,
    updatedAt: nowIso,
  };
}

/**
 * Authorizes manual attendance correction by authorized roles with mandatory justification.
 */
export function applyAttendanceCorrection(params: {
  record: StaffAttendanceRecord;
  newCheckIn?: string;
  newCheckOut?: string;
  newStatus?: StaffAttendanceRecord['status'];
  reason: string;
  actor: { uid: string; name: string; role: StaffRole };
}): StaffAttendanceRecord {
  const { record, newCheckIn, newCheckOut, newStatus, reason, actor } = params;

  if (actor.role !== 'Admin') {
    throw new Error('Permission denied: only an Administrator can manually correct attendance records.');
  }

  const trimmedReason = reason.trim();
  if (trimmedReason.length < 4) {
    throw new Error('A detailed justification (minimum 4 characters) is required for attendance correction.');
  }

  const effectiveCheckIn = newCheckIn ?? record.checkInTime;
  const effectiveCheckOut = newCheckOut ?? record.checkOutTime;

  if (
    effectiveCheckIn &&
    effectiveCheckOut &&
    effectiveCheckIn.includes(':') &&
    effectiveCheckOut.includes(':') &&
    !effectiveCheckIn.includes('T') &&
    !effectiveCheckOut.includes('T') &&
    timeStringToMinutes(effectiveCheckOut) <= timeStringToMinutes(effectiveCheckIn)
  ) {
    throw new Error('Corrected check-out time must be after check-in time.');
  }

  const nowIso = new Date().toISOString();
  const correctionEntry = {
    correctedBy: actor.uid,
    correctedByName: actor.name,
    correctedAt: nowIso,
    reason: trimmedReason,
    previousCheckIn: record.checkInTime,
    previousCheckOut: record.checkOutTime,
  };

  return {
    ...record,
    status: newStatus ?? record.status,
    checkInTime: effectiveCheckIn,
    checkOutTime: effectiveCheckOut,
    manualCorrection: correctionEntry,
    corrections: [...(record.corrections || []), correctionEntry],
    updatedAt: nowIso,
  };
}

/**
 * Validates leave request constraints and checks for overlapping existing leaves.
 */
export function validateStaffLeaveRequest(params: {
  staffId: string;
  startDate: string;
  endDate: string;
  existingLeaves: StaffLeaveRequest[];
  excludeLeaveId?: string;
}): { valid: boolean; error?: string } {
  const { staffId, startDate, endDate, existingLeaves, excludeLeaveId } = params;

  if (!startDate || !endDate) {
    return { valid: false, error: 'Start date and end date are required.' };
  }

  if (endDate < startDate) {
    return { valid: false, error: 'Leave end date cannot be earlier than start date.' };
  }

  const activeLeaves = existingLeaves.filter(
    (l) =>
      l.staffId === staffId &&
      (l.status === 'Approved' || l.status === 'Pending') &&
      l.id !== excludeLeaveId
  );

  for (const leave of activeLeaves) {
    // Check date interval overlap
    if (startDate <= leave.endDate && endDate >= leave.startDate) {
      return {
        valid: false,
        error: `Conflicting leave request already exists from ${leave.startDate} to ${leave.endDate} (${leave.status}).`,
      };
    }
  }

  return { valid: true };
}

/**
 * Checks if a doctor is available for an appointment on a given date and time,
 * considering approved leave and scheduled working shifts.
 */
export function isDoctorAvailableForAppointment(params: {
  doctorName: string;
  doctorId?: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  doctorSchedules: StaffDutySchedule[];
  approvedLeaves: StaffLeaveRequest[];
  clinicDoctors: Doctor[];
}): { available: boolean; reason?: string } {
  const { doctorName, doctorId, date, time, doctorSchedules, approvedLeaves, clinicDoctors } =
    params;

  // 1. Check if doctor is on approved leave on that date
  const doctorLeaves = approvedLeaves.filter(
    (l) =>
      l.status === 'Approved' &&
      (l.staffName.toLowerCase() === doctorName.toLowerCase() ||
        (doctorId && l.staffId === doctorId)) &&
      date >= l.startDate &&
      date <= l.endDate
  );

  if (doctorLeaves.length > 0) {
    return {
      available: false,
      reason: `Dr. ${doctorName} is on approved leave (${doctorLeaves[0].leaveType}) on ${date}.`,
    };
  }

  // 2. Check duty schedules for specific date
  const dateSchedules = doctorSchedules.filter(
    (s) =>
      s.date === date &&
      s.status !== 'Cancelled' &&
      (s.staffName.toLowerCase() === doctorName.toLowerCase() ||
        (doctorId && s.staffId === doctorId))
  );

  const apptMin = timeStringToMinutes(time);

  if (dateSchedules.length > 0) {
    const isWithinAnySchedule = dateSchedules.some((sched) => {
      const sStart = timeStringToMinutes(sched.startTime);
      const sEnd = timeStringToMinutes(sched.endTime);
      return apptMin >= sStart && apptMin < sEnd;
    });

    if (!isWithinAnySchedule) {
      return {
        available: false,
        reason: `Appointment time ${time} is outside Dr. ${doctorName}'s scheduled duty hours on ${date}.`,
      };
    }
    return { available: true };
  }

  // 3. Fallback to general doctor roster
  const matchedDoctor = clinicDoctors.find(
    (d) =>
      d.name.toLowerCase() === doctorName.toLowerCase() || (doctorId && d.id === doctorId)
  );

  if (matchedDoctor && !matchedDoctor.active) {
    return {
      available: false,
      reason: `Dr. ${doctorName} is currently marked inactive on the clinic specialist roster.`,
    };
  }

  return { available: true };
}

/**
 * Summarizes daily clinic operations and staff metrics.
 */
export function getStaffDashboardMetrics(params: {
  staff: StaffMember[];
  dutySchedules: StaffDutySchedule[];
  attendanceRecords: StaffAttendanceRecord[];
  leaveRequests: StaffLeaveRequest[];
  todayIso: string;
}) {
  const { staff, dutySchedules, attendanceRecords, leaveRequests, todayIso } = params;

  const activeStaff = staff.filter((s) => s.employmentStatus === 'Active');
  const todaySchedules = dutySchedules.filter((s) => s.date === todayIso && s.status !== 'Cancelled');
  const todayAttendance = attendanceRecords.filter((a) => a.date === todayIso);

  const presentCount = todayAttendance.filter((a) => a.checkInTime).length;
  const lateCount = todayAttendance.filter((a) => a.isLate).length;

  const onLeaveStaffIds = new Set(
    leaveRequests
      .filter((l) => l.status === 'Approved' && todayIso >= l.startDate && todayIso <= l.endDate)
      .map((l) => l.staffId)
  );

  const pendingLeavesCount = leaveRequests.filter((l) => l.status === 'Pending').length;

  return {
    totalActiveStaff: activeStaff.length,
    scheduledTodayCount: todaySchedules.length,
    presentCount,
    lateCount,
    onLeaveCount: onLeaveStaffIds.size,
    pendingLeavesCount,
  };
}
