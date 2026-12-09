import {
  Appointment,
  BranchOperatingHoursConfig,
  ClinicBranch,
  ClinicClosureType,
  ClinicDayOfWeek,
  ClinicHolidayClosure,
  DailyOperatingInterval,
  DoctorSetting,
  StaffDutySchedule,
  StaffLeaveRequest,
  WeekdayOperatingHours,
  CalendarOperationalSummary,
} from '../types/clinic';
import { parseTimeToMinutes, formatMinutesTo12h } from './patientPortal';
import { canDoctorServeBranch, resolveRecordBranchId } from './branchIsolation';
import { timeStringToMinutes } from './staffOperations';

export const DAYS_OF_WEEK_ORDERED: ClinicDayOfWeek[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

/**
 * Validates a list of daily operating intervals.
 * - Start must be valid time.
 * - End must be valid time.
 * - Start must precede end.
 * - Intervals within the same day must not overlap.
 */
export function validateOperatingIntervals(intervals: DailyOperatingInterval[]): {
  valid: boolean;
  reason?: string;
} {
  if (!Array.isArray(intervals)) {
    return { valid: false, reason: 'Intervals must be an array.' };
  }
  if (intervals.length === 0) {
    return { valid: true };
  }

  const parsedIntervals: Array<{ startMins: number; endMins: number; original: DailyOperatingInterval }> = [];

  for (const iv of intervals) {
    const sMins = parseTimeToMinutes(iv.start);
    const eMins = parseTimeToMinutes(iv.end);
    if (sMins === null || eMins === null) {
      return { valid: false, reason: `Invalid time format in interval ${iv.start} - ${iv.end}.` };
    }
    if (sMins >= eMins) {
      return {
        valid: false,
        reason: `Interval start time (${iv.start}) must precede end time (${iv.end}).`,
      };
    }
    parsedIntervals.push({ startMins: sMins, endMins: eMins, original: iv });
  }

  // Sort by startMins and check for overlap
  parsedIntervals.sort((a, b) => a.startMins - b.startMins);

  for (let i = 0; i < parsedIntervals.length - 1; i++) {
    const curr = parsedIntervals[i];
    const next = parsedIntervals[i + 1];
    if (curr.endMins > next.startMins) {
      return {
        valid: false,
        reason: `Operating intervals overlap: (${curr.original.start} - ${curr.original.end}) overlaps with (${next.original.start} - ${next.original.end}).`,
      };
    }
  }

  return { valid: true };
}

/**
 * Returns the day of the week from an ISO date string (YYYY-MM-DD).
 */
export function getWeekdayFromDate(dateIso: string): ClinicDayOfWeek {
  const [y, m, d] = dateIso.split('-').map(Number);
  if (!y || !m || !d) return 'Monday';
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayIdx = dt.getUTCDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const dayMap: Record<number, ClinicDayOfWeek> = {
    0: 'Sunday',
    1: 'Monday',
    2: 'Tuesday',
    3: 'Wednesday',
    4: 'Thursday',
    5: 'Friday',
    6: 'Saturday',
  };
  return dayMap[dayIdx] || 'Monday';
}

/**
 * Checks if a given date string is in the range [startDate, endDate].
 */
export function isDateInRange(dateIso: string, startDate?: string, endDate?: string): boolean {
  if (startDate && dateIso < startDate) return false;
  if (endDate && dateIso > endDate) return false;
  return true;
}

/**
 * Default standard weekly operating schedule.
 * Mon-Fri: Morning (09:00-13:00) & Evening (16:00-20:00)
 * Saturday: Morning (09:00-14:00)
 * Sunday: Closed
 */
export const DEFAULT_WEEKLY_HOURS: WeekdayOperatingHours[] = [
  {
    dayOfWeek: 'Monday',
    isOpen: true,
    intervals: [
      { start: '09:00', end: '13:00' },
      { start: '16:00', end: '20:00' },
    ],
  },
  {
    dayOfWeek: 'Tuesday',
    isOpen: true,
    intervals: [
      { start: '09:00', end: '13:00' },
      { start: '16:00', end: '20:00' },
    ],
  },
  {
    dayOfWeek: 'Wednesday',
    isOpen: true,
    intervals: [
      { start: '09:00', end: '13:00' },
      { start: '16:00', end: '20:00' },
    ],
  },
  {
    dayOfWeek: 'Thursday',
    isOpen: true,
    intervals: [
      { start: '09:00', end: '13:00' },
      { start: '16:00', end: '20:00' },
    ],
  },
  {
    dayOfWeek: 'Friday',
    isOpen: true,
    intervals: [
      { start: '09:00', end: '13:00' },
      { start: '16:00', end: '20:00' },
    ],
  },
  {
    dayOfWeek: 'Saturday',
    isOpen: true,
    intervals: [{ start: '09:00', end: '14:00' }],
  },
  {
    dayOfWeek: 'Sunday',
    isOpen: false,
    intervals: [],
  },
];

export const INITIAL_BRANCH_OPERATING_CONFIGS: BranchOperatingHoursConfig[] = [
  {
    id: 'hours-cfg-branch-main',
    branchId: 'branch-main',
    timezone: 'Asia/Kolkata',
    weeklyHours: DEFAULT_WEEKLY_HOURS,
    active: true,
    updatedAt: '2026-03-01T00:00:00.000Z',
    updatedByName: 'System Admin',
  },
  {
    id: 'hours-cfg-branch-east',
    branchId: 'branch-east',
    timezone: 'Asia/Kolkata',
    weeklyHours: DEFAULT_WEEKLY_HOURS,
    active: true,
    updatedAt: '2026-03-01T00:00:00.000Z',
    updatedByName: 'System Admin',
  },
];

export const INITIAL_CLINIC_HOLIDAYS: ClinicHolidayClosure[] = [
  {
    id: 'hol-2026-001',
    name: 'Republic Day',
    closureType: 'Public Holiday',
    date: '2026-01-26',
    branchScopeIds: [], // All branches
    reason: 'National Gazetted Holiday',
    createdByUid: 'user-01',
    createdByName: 'Dr. Rajesh Sharma',
    createdAt: '2026-01-01T00:00:00.000Z',
    active: true,
  },
  {
    id: 'hol-2026-002',
    name: 'Independence Day',
    closureType: 'Public Holiday',
    date: '2026-08-15',
    branchScopeIds: [],
    reason: 'National Gazetted Holiday',
    createdByUid: 'user-01',
    createdByName: 'Dr. Rajesh Sharma',
    createdAt: '2026-01-01T00:00:00.000Z',
    active: true,
  },
  {
    id: 'hol-2026-003',
    name: 'Clinic Annual Maintenance & Staff Retreat',
    closureType: 'Clinic Holiday',
    date: '2026-10-10',
    branchScopeIds: ['branch-main'],
    reason: 'Annual Facility Upgrades & Staff Development',
    createdByUid: 'user-01',
    createdByName: 'Dr. Rajesh Sharma',
    createdAt: '2026-02-01T00:00:00.000Z',
    active: true,
  },
];

/**
 * Gets effective operating hours intervals for a branch on a specific date.
 */
export function getEffectiveBranchOperatingHours(params: {
  branchId: string;
  date: string; // YYYY-MM-DD
  configs: BranchOperatingHoursConfig[];
  fallbackBranch?: ClinicBranch;
}): {
  isOpen: boolean;
  intervals: DailyOperatingInterval[];
  isOverride: boolean;
  reason?: string;
} {
  const { branchId, date, configs, fallbackBranch } = params;
  const config = configs.find((c) => c.branchId === branchId && c.active);

  if (config) {
    // 1. Check if temporary override applies
    if (config.temporaryOverrides && config.temporaryOverrides.length > 0) {
      const matchOverride = config.temporaryOverrides.find(
        (ov) => isDateInRange(date, ov.startDate, ov.endDate)
      );
      if (matchOverride) {
        if (matchOverride.isClosed) {
          return {
            isOpen: false,
            intervals: [],
            isOverride: true,
            reason: `Temporary closure: ${matchOverride.reason}`,
          };
        }
        return {
          isOpen: matchOverride.intervals.length > 0,
          intervals: matchOverride.intervals,
          isOverride: true,
          reason: `Special hours: ${matchOverride.reason}`,
        };
      }
    }

    // 2. Check weekly hours
    const weekday = getWeekdayFromDate(date);
    const dayConfig = config.weeklyHours.find((w) => w.dayOfWeek === weekday);
    if (dayConfig) {
      return {
        isOpen: dayConfig.isOpen,
        intervals: dayConfig.isOpen ? dayConfig.intervals : [],
        isOverride: false,
        reason: dayConfig.isOpen ? undefined : `${weekday} is a scheduled weekly closed day.`,
      };
    }
  }

  // Fallback to legacy branch openingHours/closingHours if configured
  if (fallbackBranch && fallbackBranch.openingHours && fallbackBranch.closingHours) {
    const weekday = getWeekdayFromDate(date);
    const isSunday = weekday === 'Sunday';
    if (isSunday) {
      return { isOpen: false, intervals: [], isOverride: false, reason: 'Sunday closed' };
    }
    return {
      isOpen: true,
      intervals: [{ start: fallbackBranch.openingHours, end: fallbackBranch.closingHours }],
      isOverride: false,
    };
  }

  return { isOpen: true, intervals: [{ start: '09:00', end: '17:00' }], isOverride: false };
}

/**
 * Finds any active clinic holiday or closure record applying to a branch on a date.
 */
export function getBranchHolidayClosureForDate(params: {
  branchId: string;
  date: string;
  holidays: ClinicHolidayClosure[];
}): ClinicHolidayClosure | null {
  const { branchId, date, holidays } = params;
  const match = holidays.find((h) => {
    if (!h.active) return false;
    // Check branch scope
    if (h.branchScopeIds && h.branchScopeIds.length > 0 && !h.branchScopeIds.includes(branchId)) {
      return false;
    }
    // Check date or date range
    return isDateInRange(date, h.date, h.endDate || h.date);
  });
  return match || null;
}

/**
 * Checks whether a branch is open on a specific date and time, taking into account
 * public holidays, clinic closures, half-day closures, special opening days, and operating intervals.
 */
export function isBranchOpenOnDateAndTime(params: {
  branchId: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm or hh:mm AM/PM
  configs: BranchOperatingHoursConfig[];
  holidays: ClinicHolidayClosure[];
  fallbackBranch?: ClinicBranch;
}): {
  isOpen: boolean;
  reason?: string;
  closure?: ClinicHolidayClosure;
  intervals?: DailyOperatingInterval[];
} {
  const { branchId, date, time, configs, holidays, fallbackBranch } = params;

  if (fallbackBranch && !fallbackBranch.active) {
    return { isOpen: false, reason: `Clinic branch ${fallbackBranch.name} is inactive.` };
  }

  const timeMins = parseTimeToMinutes(time);
  if (timeMins === null) {
    return { isOpen: false, reason: `Invalid time format: "${time}".` };
  }

  // 1. Check Holiday / Closure Calendar
  const closure = getBranchHolidayClosureForDate({ branchId, date, holidays });
  if (closure) {
    if (closure.closureType === 'Special Opening Day') {
      if (closure.halfDayInterval) {
        const sMins = parseTimeToMinutes(closure.halfDayInterval.start) ?? 0;
        const eMins = parseTimeToMinutes(closure.halfDayInterval.end) ?? 1440;
        if (timeMins >= sMins && timeMins < eMins) {
          return { isOpen: true, closure, intervals: [closure.halfDayInterval] };
        }
        return {
          isOpen: false,
          reason: `Special opening hours on ${date} are ${closure.halfDayInterval.start} - ${closure.halfDayInterval.end}.`,
          closure,
        };
      }
      return { isOpen: true, closure };
    }

    if (closure.closureType === 'Half-Day Closure') {
      if (closure.halfDayInterval) {
        const sMins = parseTimeToMinutes(closure.halfDayInterval.start) ?? 0;
        const eMins = parseTimeToMinutes(closure.halfDayInterval.end) ?? 720;
        if (timeMins >= sMins && timeMins < eMins) {
          return { isOpen: true, closure, intervals: [closure.halfDayInterval] };
        }
        return {
          isOpen: false,
          reason: `Clinic closed for half-day (${closure.name}). Operating window: ${closure.halfDayInterval.start} - ${closure.halfDayInterval.end}.`,
          closure,
        };
      }
      // If half-day closure has no explicit interval, default to morning only (09:00 - 13:00)
      if (timeMins >= 540 && timeMins < 780) {
        return { isOpen: true, closure };
      }
      return {
        isOpen: false,
        reason: `Clinic is closed for half-day on ${date} (${closure.name}).`,
        closure,
      };
    }

    // Full day closure (Public Holiday, Clinic Holiday, Emergency Closure)
    return {
      isOpen: false,
      reason: `Clinic is closed on ${date} for ${closure.name} (${closure.closureType}): ${closure.reason}.`,
      closure,
    };
  }

  // 2. Check Branch Effective Operating Hours
  const effective = getEffectiveBranchOperatingHours({ branchId, date, configs, fallbackBranch });
  if (!effective.isOpen) {
    return {
      isOpen: false,
      reason: effective.reason || `Clinic branch is closed on ${date}.`,
    };
  }

  // 3. Check if requested time falls within any daily operating interval
  const isWithinInterval = effective.intervals.some((iv) => {
    const sMins = parseTimeToMinutes(iv.start);
    const eMins = parseTimeToMinutes(iv.end);
    if (sMins === null || eMins === null) return false;
    return timeMins >= sMins && timeMins < eMins;
  });

  if (!isWithinInterval) {
    const intervalStr = effective.intervals.map((iv) => `${iv.start} - ${iv.end}`).join(', ');
    return {
      isOpen: false,
      reason: `Selected time (${time}) is outside branch operating intervals (${intervalStr}).`,
      intervals: effective.intervals,
    };
  }

  return { isOpen: true, intervals: effective.intervals };
}

/**
 * Validates appointment scheduling against calendar rules:
 * - Branch operating hours & intervals
 * - Holiday & closure calendar
 * - Doctor branch assignment & working days
 * - Doctor leave & duty schedules
 */
export function validateAppointmentCalendarEligibility(params: {
  branch: ClinicBranch;
  doctor: DoctorSetting;
  date: string;
  time: string;
  configs?: BranchOperatingHoursConfig[];
  holidays?: ClinicHolidayClosure[];
  doctorSchedules?: StaffDutySchedule[];
  approvedLeaves?: StaffLeaveRequest[];
}): { eligible: boolean; reason?: string } {
  const {
    branch,
    doctor,
    date,
    time,
    configs = INITIAL_BRANCH_OPERATING_CONFIGS,
    holidays = INITIAL_CLINIC_HOLIDAYS,
    doctorSchedules = [],
    approvedLeaves = [],
  } = params;

  // 1. Branch status & opening hours check
  const branchCheck = isBranchOpenOnDateAndTime({
    branchId: branch.id,
    date,
    time,
    configs,
    holidays,
    fallbackBranch: branch,
  });

  if (!branchCheck.isOpen) {
    return { eligible: false, reason: branchCheck.reason };
  }

  // 2. Doctor active and branch assignment
  if (!doctor.active) {
    return { eligible: false, reason: `Dr. ${doctor.name} is currently inactive.` };
  }
  if (!canDoctorServeBranch(doctor, branch.id)) {
    return {
      eligible: false,
      reason: `Dr. ${doctor.name} is not assigned to practice at branch ${branch.name}.`,
    };
  }

  // 3. Approved leave check
  const isOnLeave = approvedLeaves.some(
    (l) =>
      l.status === 'Approved' &&
      (l.staffName.toLowerCase() === doctor.name.toLowerCase() ||
        (doctor.staffId && l.staffId === doctor.staffId)) &&
      date >= l.startDate &&
      date <= l.endDate
  );
  if (isOnLeave) {
    return {
      eligible: false,
      reason: `Dr. ${doctor.name} is on approved leave on ${date}.`,
    };
  }

  // 4. Doctor duty schedules or roster
  const apptMin = parseTimeToMinutes(time) ?? timeStringToMinutes(time);
  const dateSchedules = doctorSchedules.filter(
    (s) =>
      s.date === date &&
      s.status !== 'Cancelled' &&
      (s.staffName.toLowerCase() === doctor.name.toLowerCase() ||
        (doctor.staffId && s.staffId === doctor.staffId))
  );

  if (dateSchedules.length > 0) {
    const isWithinDuty = dateSchedules.some((s) => {
      const sStart = timeStringToMinutes(s.startTime);
      const sEnd = timeStringToMinutes(s.endTime);
      return apptMin >= sStart && apptMin < sEnd;
    });
    if (!isWithinDuty) {
      return {
        eligible: false,
        reason: `Appointment time (${time}) is outside Dr. ${doctor.name}'s scheduled duty hours on ${date}.`,
      };
    }
  } else if (doctor.workingDays && doctor.workingDays.length > 0) {
    const weekday = getWeekdayFromDate(date);
    const isWorkingDay = doctor.workingDays.some(
      (wd) => wd.toLowerCase().startsWith(weekday.slice(0, 3).toLowerCase())
    );
    if (!isWorkingDay) {
      return {
        eligible: false,
        reason: `Dr. ${doctor.name} is not scheduled to work on ${weekday} (${date}).`,
      };
    }
  }

  return { eligible: true };
}

/**
 * Detects future scheduled appointments that would be affected by a proposed change
 * to branch operating hours or holiday closures.
 * Never silently cancels or moves appointments.
 */
export function detectAffectedAppointmentsOnScheduleChange(params: {
  appointments: Appointment[];
  branchId: string;
  newConfigs: BranchOperatingHoursConfig[];
  holidays: ClinicHolidayClosure[];
  referenceDate?: string;
  fallbackBranch?: ClinicBranch;
}): {
  affectedAppointments: Appointment[];
  count: number;
} {
  const {
    appointments,
    branchId,
    newConfigs,
    holidays,
    referenceDate = new Date().toISOString().slice(0, 10),
    fallbackBranch,
  } = params;

  const futureActive = appointments.filter((a) => {
    if (a.status === 'Cancelled' || a.status === 'Completed') return false;
    if (a.date < referenceDate) return false;
    const bId = resolveRecordBranchId(a.branchId);
    return bId === branchId;
  });

  const affected: Appointment[] = [];

  for (const apt of futureActive) {
    const check = isBranchOpenOnDateAndTime({
      branchId,
      date: apt.date,
      time: apt.time,
      configs: newConfigs,
      holidays,
      fallbackBranch,
    });
    if (!check.isOpen) {
      affected.push(apt);
    }
  }

  return {
    affectedAppointments: affected,
    count: affected.length,
  };
}

/**
 * Aggregates calendar operational summary metrics for a given date range across branches.
 * Complies strictly with zero-PII requirements.
 */
export function aggregateCalendarOperationalMetrics(params: {
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  branches: ClinicBranch[];
  configs: BranchOperatingHoursConfig[];
  holidays: ClinicHolidayClosure[];
  appointments: Appointment[];
}): CalendarOperationalSummary {
  const { startDate, endDate, branches, configs, holidays, appointments } = params;

  let openDaysCount = 0;
  let closedDaysCount = 0;
  let upcomingHolidaysCount = 0;
  let availableCapacityCount = 0;
  let fullyBookedDaysCount = 0;
  let scheduleConflictsCount = 0;

  // Count upcoming holidays in date range
  const holidaysInRange = holidays.filter(
    (h) => h.active && isDateInRange(h.date, startDate, endDate)
  );
  upcomingHolidaysCount = holidaysInRange.length;

  const branchSummaries = new Map<
    string,
    { branchId: string; branchName: string; openDays: number; closedDays: number; upcomingHolidays: number }
  >();

  for (const b of branches) {
    branchSummaries.set(b.id, {
      branchId: b.id,
      branchName: b.name,
      openDays: 0,
      closedDays: 0,
      upcomingHolidays: holidaysInRange.filter(
        (h) => !h.branchScopeIds || h.branchScopeIds.length === 0 || h.branchScopeIds.includes(b.id)
      ).length,
    });
  }

  // Iterate dates between startDate and endDate
  const [sY, sM, sD] = startDate.split('-').map(Number);
  const [eY, eM, eD] = endDate.split('-').map(Number);
  const currDt = new Date(Date.UTC(sY, sM - 1, sD));
  const endDt = new Date(Date.UTC(eY, eM - 1, eD));

  const activeBranches = branches.filter((b) => b.active);

  while (currDt <= endDt) {
    const yStr = currDt.getUTCFullYear();
    const mStr = String(currDt.getUTCMonth() + 1).padStart(2, '0');
    const dStr = String(currDt.getUTCDate()).padStart(2, '0');
    const dateKey = `${yStr}-${mStr}-${dStr}`;

    for (const b of activeBranches) {
      const bSummary = branchSummaries.get(b.id);
      const closure = getBranchHolidayClosureForDate({ branchId: b.id, date: dateKey, holidays });
      const effectiveHours = getEffectiveBranchOperatingHours({
        branchId: b.id,
        date: dateKey,
        configs,
        fallbackBranch: b,
      });

      const isOpen = !closure || closure.closureType === 'Special Opening Day' || (closure.closureType === 'Half-Day Closure' && effectiveHours.isOpen);

      if (isOpen && effectiveHours.isOpen) {
        openDaysCount += 1;
        if (bSummary) bSummary.openDays += 1;

        // Estimate daily capacity from intervals (assuming 15-min slots per interval)
        let dayMinutes = 0;
        for (const iv of effectiveHours.intervals) {
          const s = parseTimeToMinutes(iv.start) || 0;
          const e = parseTimeToMinutes(iv.end) || 0;
          if (e > s) dayMinutes += (e - s);
        }
        const capacityForDay = Math.floor(dayMinutes / 15);
        availableCapacityCount += capacityForDay;

        // Check if day is fully booked
        const bookedForBranchDay = appointments.filter(
          (a) =>
            resolveRecordBranchId(a.branchId) === b.id &&
            a.date === dateKey &&
            a.status !== 'Cancelled'
        ).length;

        if (capacityForDay > 0 && bookedForBranchDay >= capacityForDay) {
          fullyBookedDaysCount += 1;
        }
      } else {
        closedDaysCount += 1;
        if (bSummary) bSummary.closedDays += 1;
      }
    }

    currDt.setUTCDate(currDt.getUTCDate() + 1);
  }

  // Check schedule conflicts: appointments booked outside operating hours or on closures
  for (const apt of appointments) {
    if (apt.status === 'Cancelled' || !isDateInRange(apt.date, startDate, endDate)) continue;
    const bId = resolveRecordBranchId(apt.branchId);
    const branch = branches.find((b) => b.id === bId);
    const check = isBranchOpenOnDateAndTime({
      branchId: bId,
      date: apt.date,
      time: apt.time,
      configs,
      holidays,
      fallbackBranch: branch,
    });
    if (!check.isOpen) {
      scheduleConflictsCount += 1;
    }
  }

  return {
    openDaysCount,
    closedDaysCount,
    upcomingHolidaysCount,
    availableCapacityCount,
    fullyBookedDaysCount,
    scheduleConflictsCount,
    byBranch: Array.from(branchSummaries.values()),
  };
}
