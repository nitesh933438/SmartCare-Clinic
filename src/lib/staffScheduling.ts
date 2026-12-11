/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AppNotification,
  BranchOperatingHoursConfig,
  ClinicHolidayClosure,
  ShiftSwapHistoryEntry,
  ShiftSwapRequestRecord,
  ShiftSwapRequestType,
  StaffAttendanceRecord,
  StaffCredentialRecord,
  StaffCredentialType,
  StaffDutySchedule,
  StaffLeaveRequest,
  StaffMember,
  StaffRole,
  WorkforceAnalyticsSummary,
  WorkforceCoverageDepartment,
  WorkforceCoverageGapIndicator,
  WorkforceCoverageRequirement,
  WorkforceRosterSnapshotShift,
  WorkforceRosterVersionRecord,
  WorkforceShiftAmendmentEntry,
  WorkforceShiftAssignment,
  WorkforceShiftCategory,
  WorkforceShiftRecord,
} from '../types/clinic';
import { canStaffAccessBranch, DEFAULT_BRANCH_ID, resolveRecordBranchId } from './branchIsolation';
import { getBranchHolidayClosureForDate, getEffectiveBranchOperatingHours } from './clinicCalendar';
import { createStaffSchedulingNotification, shouldSuppressDuplicateNotification } from './notifications';
import { SECRET_PATTERNS } from './securityOperations';
import { CREDENTIAL_PII_PATTERNS, computeCredentialExpiryStatus } from './staffCredentials';

export interface StaffSchedulingActorContext {
  uid: string;
  name: string;
  role: StaffRole | 'Patient';
  status?: string;
  branchId?: string;
  branchIds?: string[];
  department?: string;
}

export const WORKFORCE_SCHEDULING_DISCLOSURES = {
  clinicDefinedTargetsNotice:
    'Clinic-Defined Targets Notice: Staffing coverage targets configured here represent internal clinic operational planning benchmarks set by Administrators. They do NOT represent or replace statutory or regulatory staffing ratios.',
  scheduledVsAttendanceNotice:
    'Scheduled vs. Attendance Separation: Scheduled roster hours represent planned duty allocations only. Actual worked hours, late arrivals, and payroll timekeeping are governed separately by Staff Attendance and HR Payroll.',
  credentialEligibilityNotice:
    'Credential Verification Safeguard: Only active, non-expired credentials with status "Verified" satisfy role or shift qualification checks. Draft, Submitted, Under Verification, Rejected, Expired, or Suspended credentials are never treated as valid.',
  schedulingNotificationNotice:
    'Scheduling Notification Notice: Alerts for shift assignments, roster publication, swap updates, and unfilled shifts are dispatched on authorized user actions. Automated background scheduling requires an external cron or Cloud Function.',
} as const;

export const WORKFORCE_SHIFT_CATEGORIES: WorkforceShiftCategory[] = [
  'Morning',
  'Afternoon',
  'Evening',
  'Night',
  'Flexible',
  'Custom',
];

export const SHIFT_CATEGORY_DEFAULTS: Record<
  WorkforceShiftCategory,
  { startTime: string; endTime: string; label: string }
> = {
  Morning: { startTime: '08:00', endTime: '14:00', label: 'Morning (08:00 – 14:00)' },
  Afternoon: { startTime: '13:00', endTime: '19:00', label: 'Afternoon (13:00 – 19:00)' },
  Evening: { startTime: '16:00', endTime: '22:00', label: 'Evening (16:00 – 22:00)' },
  Night: { startTime: '22:00', endTime: '06:00', label: 'Night Overnight (22:00 – 06:00 +1d)' },
  Flexible: { startTime: '09:00', endTime: '17:00', label: 'Flexible Day (09:00 – 17:00)' },
  Custom: { startTime: '09:00', endTime: '17:00', label: 'Custom Shift' },
};

export const COVERAGE_INDICATOR_GROUPS: WorkforceCoverageDepartment[] = [
  'Doctor Availability',
  'Pharmacy Staffing',
  'Reception Coverage',
  'Laboratory Staffing',
  'Radiology Staffing',
  'Custom Department',
];

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function makeCode(prefix: string): string {
  const year = new Date().getUTCFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${year}-${rand}`;
}

export function assertNoPiiOrSecretsInScheduleText(
  text: string | undefined,
  fieldLabel = 'Schedule Field'
): string {
  const clean = String(text || '').replace(/[\r\n]+/g, ' ').trim();
  if (!clean) return '';
  if (CREDENTIAL_PII_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Privacy safeguard: "${fieldLabel}" must not contain patient clinical PII or identifiers.`
    );
  }
  if (SECRET_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Security safeguard: "${fieldLabel}" must not contain passwords, tokens, or private keys.`
    );
  }
  return clean;
}

/**
 * Formats an ISO timestamp or Date in a specific IANA timezone to YYYY-MM-DD.
 */
export function formatDateInTimezone(dateOrIso: Date | string, timezone = 'Asia/Kolkata'): string {
  const d = typeof dateOrIso === 'string' ? new Date(dateOrIso) : dateOrIso;
  if (isNaN(d.getTime())) {
    return typeof dateOrIso === 'string' && /^\d{4}-\d{2}-\d{2}/.test(dateOrIso)
      ? dateOrIso.slice(0, 10)
      : new Date().toISOString().slice(0, 10);
  }
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return formatter.format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

export function addDaysToIsoDate(dateIso: string, deltaDays: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  if (!y || !m || !d) {
    throw new Error(`Invalid ISO date format: "${dateIso}". Expected YYYY-MM-DD.`);
  }
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function parseTimeToMinutesStrict(timeStr: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(timeStr || '').trim());
  if (!match) {
    throw new Error(`Invalid time format "${timeStr}". Expected HH:mm (00:00 – 23:59).`);
  }
  return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
}

/**
 * Computes shift duration and detects overnight shifts where endTime <= startTime.
 */
export function computeShiftDurationHours(
  startTime: string,
  endTime: string
): { isOvernight: boolean; durationMinutes: number; durationHours: number } {
  const startMin = parseTimeToMinutesStrict(startTime);
  const endMin = parseTimeToMinutesStrict(endTime);
  if (startMin === endMin) {
    throw new Error('Shift start time and end time cannot be identical (zero-duration shift).');
  }
  const isOvernight = endMin < startMin;
  const durationMinutes = isOvernight ? 1440 - startMin + endMin : endMin - startMin;
  return {
    isOvernight,
    durationMinutes,
    durationHours: Math.round((durationMinutes / 60) * 100) / 100,
  };
}

/**
 * Converts a YYYY-MM-DD date + HH:mm time to absolute UTC epoch minutes for accurate overnight overlap checks.
 */
export function getShiftAbsoluteInterval(
  date: string,
  startTime: string,
  endTime: string
): {
  startEpochMinutes: number;
  endEpochMinutes: number;
  isOvernight: boolean;
  coveredDates: string[];
} {
  const [y, m, d] = date.split('-').map(Number);
  if (!y || !m || !d) {
    throw new Error(`Invalid date "${date}". Expected YYYY-MM-DD.`);
  }
  const startMin = parseTimeToMinutesStrict(startTime);
  const { isOvernight, durationMinutes } = computeShiftDurationHours(startTime, endTime);
  const dayMidnightMinutes = Math.floor(Date.UTC(y, m - 1, d) / 60000);
  const startEpochMinutes = dayMidnightMinutes + startMin;
  const endEpochMinutes = startEpochMinutes + durationMinutes;
  const coveredDates = isOvernight ? [date, addDaysToIsoDate(date, 1)] : [date];
  return { startEpochMinutes, endEpochMinutes, isOvernight, coveredDates };
}

export function assertStaffSchedulingViewAccess(actor: StaffSchedulingActorContext): void {
  if (!actor || !actor.uid) {
    throw new Error('Authentication required for Workforce Scheduling.');
  }
  if (actor.role === 'Patient') {
    throw new Error('Access denied: Patient Portal accounts have zero access to internal workforce schedules.');
  }
  if (actor.status && actor.status !== 'active') {
    throw new Error('Access denied: Inactive or suspended staff accounts cannot access workforce schedules.');
  }
}

export function canManageWorkforceSchedules(
  actor: StaffSchedulingActorContext,
  branchId?: string,
  department?: string
): boolean {
  if (!actor || actor.role === 'Patient' || (actor.status && actor.status !== 'active')) {
    return false;
  }
  if (actor.role === 'Admin') return true;
  if (
    branchId &&
    !canStaffAccessBranch(
      { role: actor.role as StaffRole, branchId: actor.branchId, branchIds: actor.branchIds },
      resolveRecordBranchId(branchId)
    )
  ) {
    return false;
  }
  if (actor.role === 'Doctor') {
    if (!department) return true;
    const deptLower = department.toLowerCase();
    return (
      !deptLower.includes('finance') &&
      !deptLower.includes('accounts') &&
      !deptLower.includes('pharmacy')
    );
  }
  if (actor.role === 'Pharmacist') {
    if (!department) return true;
    return department.toLowerCase().includes('pharm');
  }
  return false;
}

export function canInitiateShiftSwap(actor: StaffSchedulingActorContext): boolean {
  if (!actor || actor.role === 'Patient' || (actor.status && actor.status !== 'active')) {
    return false;
  }
  return (
    actor.role === 'Admin' ||
    actor.role === 'Doctor' ||
    actor.role === 'Pharmacist' ||
    actor.role === 'Receptionist'
  );
}

export function isStaffEligibleForDepartment(
  staffMember: StaffMember,
  targetDepartment: string
): { eligible: boolean; reason?: string } {
  const staffDept = (staffMember.department || '').trim().toLowerCase();
  const targetLower = (targetDepartment || '').trim().toLowerCase();
  if (!targetLower || targetLower === 'general' || targetLower === 'all') {
    return { eligible: true };
  }
  if (staffDept === targetLower) {
    return { eligible: true };
  }
  if (staffMember.role === 'Admin') {
    return { eligible: true };
  }

  // Role-compatible clinical/operational departments
  if (staffMember.role === 'Doctor') {
    const allowed = [
      'clinical',
      'opd',
      'general medicine',
      'pediatrics',
      'cardiology',
      'orthopedics',
      'consultation',
      'emergency',
      'telemedicine',
      'doctor',
      'medical',
    ];
    if (allowed.some((k) => targetLower.includes(k))) {
      return { eligible: true };
    }
  }
  if (staffMember.role === 'Pharmacist' && targetLower.includes('pharm')) {
    return { eligible: true };
  }
  if (
    staffMember.role === 'Receptionist' &&
    (targetLower.includes('reception') || targetLower.includes('front desk') || targetLower.includes('opd desk'))
  ) {
    return { eligible: true };
  }

  return {
    eligible: false,
    reason: `${staffMember.name} (${staffMember.role}, ${staffMember.department}) is not department-eligible for ${targetDepartment}.`,
  };
}

export function hasVerifiedCredentialForTypes(params: {
  staffUid: string;
  requiredCredentialTypes?: StaffCredentialType[];
  staffCredentials: StaffCredentialRecord[];
  asOfDate: string;
}): { valid: boolean; missingTypes: StaffCredentialType[]; reason?: string } {
  const required = params.requiredCredentialTypes || [];
  if (required.length === 0) {
    return { valid: true, missingTypes: [] };
  }

  const staffCreds = params.staffCredentials.filter((c) => c.staffUid === params.staffUid);
  const missingTypes: StaffCredentialType[] = [];

  for (const reqType of required) {
    const hasValid = staffCreds.some((cred) => {
      if (cred.credentialType !== reqType) return false;
      // Strict safeguard: Only Verified and non-expired credentials are valid
      if (cred.verificationStatus !== 'Verified') return false;
      const expiryState = computeCredentialExpiryStatus(cred, params.asOfDate);
      return expiryState !== 'Expired';
    });
    if (!hasValid) {
      missingTypes.push(reqType);
    }
  }

  if (missingTypes.length > 0) {
    return {
      valid: false,
      missingTypes,
      reason: `Credential eligibility failed: Active Verified non-expired credential(s) required for [${missingTypes.join(', ')}]. Unverified, pending, rejected, suspended, or expired credentials are never accepted.`,
    };
  }
  return { valid: true, missingTypes: [] };
}

export interface StaffAssignmentValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export function validateStaffAssignmentEligibility(params: {
  shift: WorkforceShiftRecord;
  staffMember: StaffMember;
  existingWorkforceShifts: WorkforceShiftRecord[];
  existingDutySchedules?: StaffDutySchedule[];
  leaveRequests?: StaffLeaveRequest[];
  attendanceRecords?: StaffAttendanceRecord[];
  holidays?: ClinicHolidayClosure[];
  operatingConfigs?: BranchOperatingHoursConfig[];
  staffCredentials?: StaffCredentialRecord[];
  ignoreShiftIds?: string[];
  enforceDepartmentEligibility?: boolean;
}): StaffAssignmentValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const {
    shift,
    staffMember,
    existingWorkforceShifts,
    existingDutySchedules = [],
    leaveRequests = [],
    attendanceRecords = [],
    holidays = [],
    operatingConfigs = [],
    staffCredentials = [],
    ignoreShiftIds = [],
    enforceDepartmentEligibility = true,
  } = params;

  const staffUid = staffMember.uid || staffMember.id;

  // 1. Employment status check
  if (staffMember.employmentStatus !== 'Active') {
    errors.push(
      `Staff member ${staffMember.name} is currently ${staffMember.employmentStatus} and cannot be scheduled.`
    );
  }

  // 2. Branch eligibility check
  const shiftBranch = resolveRecordBranchId(shift.branchId);
  if (!canStaffAccessBranch({ role: staffMember.role, branchId: staffMember.branchId, branchIds: staffMember.branchIds }, shiftBranch)) {
    errors.push(
      `Branch isolation error: ${staffMember.name} is not assigned to branch "${shiftBranch}".`
    );
  }

  // 3. Department eligibility check
  if (enforceDepartmentEligibility) {
    const deptCheck = isStaffEligibleForDepartment(staffMember, shift.department);
    if (!deptCheck.eligible && deptCheck.reason) {
      errors.push(deptCheck.reason);
    }
  }

  // 4. Interval & covered dates
  const targetInterval = getShiftAbsoluteInterval(shift.date, shift.startTime, shift.endTime);

  // 5. Leave conflict check across all covered dates (including overnight +1 day)
  const conflictingLeave = leaveRequests.find(
    (l) =>
      (l.staffId === staffMember.id || (staffMember.uid && l.staffId === staffMember.uid)) &&
      l.status === 'Approved' &&
      targetInterval.coveredDates.some((d) => d >= l.startDate && d <= l.endDate)
  );
  if (conflictingLeave) {
    errors.push(
      `Leave conflict: ${staffMember.name} has Approved ${conflictingLeave.leaveType} leave (${conflictingLeave.startDate} to ${conflictingLeave.endDate}).`
    );
  }

  // 6. Attendance absence visibility check (never modifies attendance records)
  const absenceRecord = attendanceRecords.find(
    (a) =>
      (a.staffId === staffMember.id || (staffMember.uid && a.staffId === staffMember.uid)) &&
      targetInterval.coveredDates.includes(a.date) &&
      (a.status === 'On Leave' || a.status === 'Absent')
  );
  if (absenceRecord) {
    errors.push(
      `Attendance conflict: ${staffMember.name} is recorded as "${absenceRecord.status}" on ${absenceRecord.date}.`
    );
  }

  // 7. Clinic Holiday / Closure calendar check
  for (const covDate of targetInterval.coveredDates) {
    const closure = getBranchHolidayClosureForDate({
      branchId: shiftBranch,
      date: covDate,
      holidays,
    });
    if (
      closure &&
      !shift.allowHolidayOverride &&
      (closure.closureType === 'Public Holiday' ||
        closure.closureType === 'Clinic Holiday' ||
        closure.closureType === 'Emergency Closure')
    ) {
      errors.push(
        `Holiday conflict: ${covDate} is marked "${closure.name}" (${closure.closureType}) for branch ${shiftBranch}.`
      );
    }
  }

  // 8. Operating hours visibility check (advisory warning)
  if (operatingConfigs.length > 0 && !shift.isOvernight) {
    const effHours = getEffectiveBranchOperatingHours({
      branchId: shiftBranch,
      date: shift.date,
      configs: operatingConfigs,
    });
    if (!effHours.isOpen) {
      warnings.push(
        `Operating hours notice: Branch ${shiftBranch} weekly schedule is normally closed on ${shift.date}.`
      );
    }
  }

  // 9. Overlapping WorkforceShifts check (including overnight shifts on previous or same date)
  for (const existing of existingWorkforceShifts) {
    if (
      existing.id === shift.id ||
      ignoreShiftIds.includes(existing.id) ||
      existing.shiftStatus === 'Cancelled'
    ) {
      continue;
    }
    const isAssigned = existing.assignments.some(
      (a) =>
        a.status === 'Assigned' &&
        (a.staffUid === staffUid || a.staffId === staffMember.id)
    );
    if (!isAssigned) continue;

    const exInterval = getShiftAbsoluteInterval(existing.date, existing.startTime, existing.endTime);
    const overlapStart = Math.max(targetInterval.startEpochMinutes, exInterval.startEpochMinutes);
    const overlapEnd = Math.min(targetInterval.endEpochMinutes, exInterval.endEpochMinutes);
    if (overlapStart < overlapEnd) {
      errors.push(
        `Overlapping shift conflict: ${staffMember.name} is already assigned to ${existing.shiftCode} (${existing.date} ${existing.startTime}–${existing.endTime}${existing.isOvernight ? ' +1d' : ''}).`
      );
    }
  }

  // 10. Overlapping legacy StaffDutySchedules check
  for (const legacy of existingDutySchedules) {
    if (legacy.status === 'Cancelled') continue;
    if (legacy.staffId !== staffMember.id && legacy.staffId !== staffUid) continue;
    const legInterval = getShiftAbsoluteInterval(legacy.date, legacy.startTime, legacy.endTime);
    const overlapStart = Math.max(targetInterval.startEpochMinutes, legInterval.startEpochMinutes);
    const overlapEnd = Math.min(targetInterval.endEpochMinutes, legInterval.endEpochMinutes);
    if (overlapStart < overlapEnd) {
      errors.push(
        `Duty roster overlap: ${staffMember.name} already has a legacy duty shift on ${legacy.date} (${legacy.startTime}–${legacy.endTime}).`
      );
    }
  }

  // 11. Verified credential eligibility check
  if (shift.requiredCredentialTypes && shift.requiredCredentialTypes.length > 0) {
    const credCheck = hasVerifiedCredentialForTypes({
      staffUid,
      requiredCredentialTypes: shift.requiredCredentialTypes,
      staffCredentials,
      asOfDate: shift.date,
    });
    if (!credCheck.valid && credCheck.reason) {
      errors.push(credCheck.reason);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export function createWorkforceShift(params: {
  title: string;
  shiftCategory: WorkforceShiftCategory;
  branchId?: string;
  department: string;
  timezone?: string;
  date: string;
  startTime: string;
  endTime: string;
  requiredStaffCount: number;
  requiredCredentialTypes?: StaffCredentialType[];
  allowHolidayOverride?: boolean;
  notes?: string;
  initialStatus?: 'Draft' | 'Pending Approval' | 'Approved';
  actor: StaffSchedulingActorContext;
  nowIso?: string;
}): WorkforceShiftRecord {
  assertStaffSchedulingViewAccess(params.actor);
  const branchId = resolveRecordBranchId(params.branchId || params.actor.branchId || DEFAULT_BRANCH_ID);
  if (!canManageWorkforceSchedules(params.actor, branchId, params.department)) {
    throw new Error(
      `Access denied: ${params.actor.role} role cannot create shifts for ${params.department} at branch ${branchId}.`
    );
  }

  const title = assertNoPiiOrSecretsInScheduleText(params.title, 'Shift Title');
  if (title.length < 3) {
    throw new Error('Shift title must be at least 3 characters.');
  }
  const department = assertNoPiiOrSecretsInScheduleText(params.department, 'Department');
  if (department.length < 2) {
    throw new Error('Department is required.');
  }
  const notes = params.notes ? assertNoPiiOrSecretsInScheduleText(params.notes, 'Shift Notes') : undefined;

  if (!Number.isInteger(params.requiredStaffCount) || params.requiredStaffCount < 1) {
    throw new Error('Required staff count must be at least 1.');
  }

  const { isOvernight } = computeShiftDurationHours(params.startTime, params.endTime);
  const timezone = (params.timezone || 'Asia/Kolkata').trim();
  const normalizedDate = formatDateInTimezone(`${params.date}T12:00:00Z`, timezone);

  const nowIso = params.nowIso || new Date().toISOString();
  const isApproved = params.initialStatus === 'Approved' && (params.actor.role === 'Admin' || params.actor.role === 'Doctor' || params.actor.role === 'Pharmacist');
  const shiftStatus = isApproved
    ? 'Approved'
    : params.initialStatus === 'Pending Approval'
    ? 'Pending Approval'
    : 'Draft';

  const historyEntry: WorkforceShiftAmendmentEntry = {
    id: makeId('amd'),
    timestamp: nowIso,
    rosterVersion: 1,
    action: `Created Shift (${shiftStatus})`,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    details: `${title} on ${normalizedDate} ${params.startTime}–${params.endTime}${isOvernight ? ' (Overnight)' : ''}`,
  };

  return {
    id: makeId('shf'),
    shiftCode: makeCode('SHF'),
    title,
    shiftCategory: params.shiftCategory,
    branchId,
    department,
    timezone,
    date: normalizedDate,
    startTime: params.startTime,
    endTime: params.endTime,
    isOvernight,
    requiredStaffCount: params.requiredStaffCount,
    requiredCredentialTypes: params.requiredCredentialTypes?.length
      ? Array.from(new Set(params.requiredCredentialTypes))
      : undefined,
    assignments: [],
    shiftStatus,
    approvalStatus: isApproved ? 'Approved' : 'Pending',
    approvedByUid: isApproved ? params.actor.uid : undefined,
    approvedByName: isApproved ? params.actor.name : undefined,
    approvedAt: isApproved ? nowIso : undefined,
    rosterVersion: 1,
    assignmentLockVersion: 1,
    allowHolidayOverride: Boolean(params.allowHolidayOverride),
    notes,
    amendmentHistory: [historyEntry],
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function assignStaffToWorkforceShift(params: {
  shift: WorkforceShiftRecord;
  staffMember: StaffMember;
  expectedLockVersion?: number;
  existingWorkforceShifts: WorkforceShiftRecord[];
  existingDutySchedules?: StaffDutySchedule[];
  leaveRequests?: StaffLeaveRequest[];
  attendanceRecords?: StaffAttendanceRecord[];
  holidays?: ClinicHolidayClosure[];
  operatingConfigs?: BranchOperatingHoursConfig[];
  staffCredentials?: StaffCredentialRecord[];
  actor: StaffSchedulingActorContext;
  nowIso?: string;
}): WorkforceShiftRecord {
  assertStaffSchedulingViewAccess(params.actor);
  if (!canManageWorkforceSchedules(params.actor, params.shift.branchId, params.shift.department)) {
    throw new Error('Access denied: You are not authorized to assign staff to this shift.');
  }
  if (params.shift.shiftStatus === 'Cancelled' || params.shift.shiftStatus === 'Completed') {
    throw new Error(`Cannot assign staff to a ${params.shift.shiftStatus} shift.`);
  }
  if (
    params.expectedLockVersion !== undefined &&
    params.shift.assignmentLockVersion !== params.expectedLockVersion
  ) {
    throw new Error(
      `Concurrent modification conflict: Shift ${params.shift.shiftCode} was modified by another manager (expected lock v${params.expectedLockVersion}, current v${params.shift.assignmentLockVersion}). Refresh before assigning.`
    );
  }

  const staffUid = params.staffMember.uid || params.staffMember.id;
  const activeAssignments = params.shift.assignments.filter((a) => a.status === 'Assigned');
  if (activeAssignments.some((a) => a.staffUid === staffUid || a.staffId === params.staffMember.id)) {
    throw new Error(`${params.staffMember.name} is already assigned to shift ${params.shift.shiftCode}.`);
  }
  if (activeAssignments.length >= params.shift.requiredStaffCount) {
    throw new Error(
      `Shift capacity reached: ${params.shift.shiftCode} already has ${activeAssignments.length}/${params.shift.requiredStaffCount} assigned staff.`
    );
  }

  const validation = validateStaffAssignmentEligibility({
    shift: params.shift,
    staffMember: params.staffMember,
    existingWorkforceShifts: params.existingWorkforceShifts,
    existingDutySchedules: params.existingDutySchedules,
    leaveRequests: params.leaveRequests,
    attendanceRecords: params.attendanceRecords,
    holidays: params.holidays,
    operatingConfigs: params.operatingConfigs,
    staffCredentials: params.staffCredentials,
  });

  if (!validation.valid) {
    throw new Error(validation.errors[0]);
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const assignment: WorkforceShiftAssignment = {
    id: makeId('asg'),
    staffId: params.staffMember.id,
    staffUid,
    staffName: params.staffMember.name,
    staffRole: params.staffMember.role,
    department: params.staffMember.department,
    status: 'Assigned',
    assignedAt: nowIso,
    assignedByUid: params.actor.uid,
    assignedByName: params.actor.name,
  };

  const historyEntry: WorkforceShiftAmendmentEntry = {
    id: makeId('amd'),
    timestamp: nowIso,
    rosterVersion: params.shift.rosterVersion,
    action: 'Staff Assigned',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    details: `Assigned ${params.staffMember.name} (${params.staffMember.role}) to ${params.shift.shiftCode}.`,
  };

  return {
    ...params.shift,
    assignments: [...params.shift.assignments, assignment],
    assignmentLockVersion: params.shift.assignmentLockVersion + 1,
    amendmentHistory: [historyEntry, ...params.shift.amendmentHistory],
    updatedAt: nowIso,
  };
}

export function removeStaffFromWorkforceShift(params: {
  shift: WorkforceShiftRecord;
  staffUid: string;
  reason: string;
  expectedLockVersion?: number;
  actor: StaffSchedulingActorContext;
  nowIso?: string;
}): WorkforceShiftRecord {
  assertStaffSchedulingViewAccess(params.actor);
  if (!canManageWorkforceSchedules(params.actor, params.shift.branchId, params.shift.department)) {
    throw new Error('Access denied: You are not authorized to modify shift assignments.');
  }
  if (
    params.expectedLockVersion !== undefined &&
    params.shift.assignmentLockVersion !== params.expectedLockVersion
  ) {
    throw new Error(
      `Concurrent modification conflict on ${params.shift.shiftCode}. Please reload shift state.`
    );
  }

  const cleanReason = assertNoPiiOrSecretsInScheduleText(params.reason, 'Removal Reason');
  if (cleanReason.length < 4) {
    throw new Error('A removal reason (minimum 4 characters) is mandatory.');
  }

  const target = params.shift.assignments.find(
    (a) => a.status === 'Assigned' && (a.staffUid === params.staffUid || a.staffId === params.staffUid)
  );
  if (!target) {
    throw new Error('Active staff assignment not found on this shift.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const updatedAssignments = params.shift.assignments.map((a) =>
    a.id === target.id
      ? {
          ...a,
          status: 'Removed' as const,
          removedAt: nowIso,
          removedByUid: params.actor.uid,
          removalReason: cleanReason,
        }
      : a
  );

  const historyEntry: WorkforceShiftAmendmentEntry = {
    id: makeId('amd'),
    timestamp: nowIso,
    rosterVersion: params.shift.rosterVersion,
    action: 'Staff Assignment Removed',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    reason: cleanReason,
    details: `Removed ${target.staffName} from ${params.shift.shiftCode}. Reason: ${cleanReason}`,
  };

  return {
    ...params.shift,
    assignments: updatedAssignments,
    assignmentLockVersion: params.shift.assignmentLockVersion + 1,
    amendmentHistory: [historyEntry, ...params.shift.amendmentHistory],
    updatedAt: nowIso,
  };
}

export function reassignStaffOnWorkforceShift(params: {
  shift: WorkforceShiftRecord;
  fromStaffUid: string;
  toStaffMember: StaffMember;
  reason: string;
  expectedLockVersion?: number;
  existingWorkforceShifts: WorkforceShiftRecord[];
  existingDutySchedules?: StaffDutySchedule[];
  leaveRequests?: StaffLeaveRequest[];
  attendanceRecords?: StaffAttendanceRecord[];
  holidays?: ClinicHolidayClosure[];
  operatingConfigs?: BranchOperatingHoursConfig[];
  staffCredentials?: StaffCredentialRecord[];
  actor: StaffSchedulingActorContext;
  nowIso?: string;
}): WorkforceShiftRecord {
  const afterRemove = removeStaffFromWorkforceShift({
    shift: params.shift,
    staffUid: params.fromStaffUid,
    reason: params.reason,
    expectedLockVersion: params.expectedLockVersion,
    actor: params.actor,
    nowIso: params.nowIso,
  });

  return assignStaffToWorkforceShift({
    shift: afterRemove,
    staffMember: params.toStaffMember,
    expectedLockVersion: afterRemove.assignmentLockVersion,
    existingWorkforceShifts: params.existingWorkforceShifts.map((s) =>
      s.id === afterRemove.id ? afterRemove : s
    ),
    existingDutySchedules: params.existingDutySchedules,
    leaveRequests: params.leaveRequests,
    attendanceRecords: params.attendanceRecords,
    holidays: params.holidays,
    operatingConfigs: params.operatingConfigs,
    staffCredentials: params.staffCredentials,
    actor: params.actor,
    nowIso: params.nowIso,
  });
}

export function createRecurringWorkforceShifts(params: {
  title: string;
  shiftCategory: WorkforceShiftCategory;
  branchId?: string;
  department: string;
  timezone?: string;
  startDate: string;
  occurrences: number;
  intervalDays?: number;
  startTime: string;
  endTime: string;
  requiredStaffCount: number;
  requiredCredentialTypes?: StaffCredentialType[];
  skipClinicHolidays?: boolean;
  holidays?: ClinicHolidayClosure[];
  notes?: string;
  actor: StaffSchedulingActorContext;
  nowIso?: string;
}): { createdShifts: WorkforceShiftRecord[]; skippedDates: Array<{ date: string; reason: string }> } {
  assertStaffSchedulingViewAccess(params.actor);
  if (params.occurrences < 1 || params.occurrences > 60) {
    throw new Error('Recurring shift count must be between 1 and 60.');
  }
  const step = Math.max(1, params.intervalDays || 1);
  const branchId = resolveRecordBranchId(params.branchId || params.actor.branchId || DEFAULT_BRANCH_ID);
  const createdShifts: WorkforceShiftRecord[] = [];
  const skippedDates: Array<{ date: string; reason: string }> = [];

  for (let i = 0; i < params.occurrences; i++) {
    const targetDate = addDaysToIsoDate(params.startDate, i * step);
    if (params.skipClinicHolidays && params.holidays?.length) {
      const closure = getBranchHolidayClosureForDate({
        branchId,
        date: targetDate,
        holidays: params.holidays,
      });
      if (closure) {
        skippedDates.push({ date: targetDate, reason: `${closure.name} (${closure.closureType})` });
        continue;
      }
    }

    const shift = createWorkforceShift({
      title: params.title,
      shiftCategory: params.shiftCategory,
      branchId,
      department: params.department,
      timezone: params.timezone,
      date: targetDate,
      startTime: params.startTime,
      endTime: params.endTime,
      requiredStaffCount: params.requiredStaffCount,
      requiredCredentialTypes: params.requiredCredentialTypes,
      notes: params.notes,
      initialStatus: 'Draft',
      actor: params.actor,
      nowIso: params.nowIso,
    });
    createdShifts.push(shift);
  }

  return { createdShifts, skippedDates };
}

export function copyPreviousWorkforceSchedule(params: {
  sourceShifts: WorkforceShiftRecord[];
  sourceStartDate: string;
  sourceEndDate: string;
  targetStartDate: string;
  preserveStaffAssignments?: boolean;
  staffList?: StaffMember[];
  existingWorkforceShifts: WorkforceShiftRecord[];
  existingDutySchedules?: StaffDutySchedule[];
  leaveRequests?: StaffLeaveRequest[];
  attendanceRecords?: StaffAttendanceRecord[];
  holidays?: ClinicHolidayClosure[];
  operatingConfigs?: BranchOperatingHoursConfig[];
  staffCredentials?: StaffCredentialRecord[];
  actor: StaffSchedulingActorContext;
  nowIso?: string;
}): { copiedShifts: WorkforceShiftRecord[]; skippedAssignments: string[] } {
  assertStaffSchedulingViewAccess(params.actor);
  const [sy, sm, sd] = params.sourceStartDate.split('-').map(Number);
  const [ty, tm, td] = params.targetStartDate.split('-').map(Number);
  const dayOffset = Math.round(
    (Date.UTC(ty, tm - 1, td) - Date.UTC(sy, sm - 1, sd)) / (1000 * 60 * 60 * 24)
  );

  const matchingSource = params.sourceShifts.filter(
    (s) =>
      s.shiftStatus !== 'Cancelled' &&
      s.date >= params.sourceStartDate &&
      s.date <= params.sourceEndDate
  );

  const copiedShifts: WorkforceShiftRecord[] = [];
  const skippedAssignments: string[] = [];
  let runningShifts = [...params.existingWorkforceShifts];

  for (const src of matchingSource) {
    const targetDate = addDaysToIsoDate(src.date, dayOffset);
    let newShift = createWorkforceShift({
      title: src.title,
      shiftCategory: src.shiftCategory,
      branchId: src.branchId,
      department: src.department,
      timezone: src.timezone,
      date: targetDate,
      startTime: src.startTime,
      endTime: src.endTime,
      requiredStaffCount: src.requiredStaffCount,
      requiredCredentialTypes: src.requiredCredentialTypes,
      allowHolidayOverride: src.allowHolidayOverride,
      notes: src.notes ? `${src.notes} (Copied from ${src.shiftCode})` : `Copied from ${src.shiftCode}`,
      initialStatus: 'Draft',
      actor: params.actor,
      nowIso: params.nowIso,
    });

    if (params.preserveStaffAssignments && params.staffList?.length) {
      const activeAssignees = src.assignments.filter((a) => a.status === 'Assigned');
      for (const asg of activeAssignees) {
        const staffMember = params.staffList.find(
          (st) => st.id === asg.staffId || st.uid === asg.staffUid
        );
        if (!staffMember) {
          skippedAssignments.push(`${src.shiftCode} -> ${asg.staffName}: staff profile unavailable.`);
          continue;
        }
        try {
          newShift = assignStaffToWorkforceShift({
            shift: newShift,
            staffMember,
            expectedLockVersion: newShift.assignmentLockVersion,
            existingWorkforceShifts: runningShifts,
            existingDutySchedules: params.existingDutySchedules,
            leaveRequests: params.leaveRequests,
            attendanceRecords: params.attendanceRecords,
            holidays: params.holidays,
            operatingConfigs: params.operatingConfigs,
            staffCredentials: params.staffCredentials,
            actor: params.actor,
            nowIso: params.nowIso,
          });
        } catch (err) {
          skippedAssignments.push(
            `${newShift.date} ${src.title} (${asg.staffName}): ${err instanceof Error ? err.message : 'Conflict'}`
          );
        }
      }
    }

    runningShifts.push(newShift);
    copiedShifts.push(newShift);
  }

  return { copiedShifts, skippedAssignments };
}

export function reviewWorkforceShiftApproval(params: {
  shift: WorkforceShiftRecord;
  approved: boolean;
  rejectionReason?: string;
  actor: StaffSchedulingActorContext;
  nowIso?: string;
}): WorkforceShiftRecord {
  assertStaffSchedulingViewAccess(params.actor);
  if (!canManageWorkforceSchedules(params.actor, params.shift.branchId, params.shift.department)) {
    throw new Error('Access denied: Only authorized managers can approve or reject shifts.');
  }
  const nowIso = params.nowIso || new Date().toISOString();

  if (params.approved) {
    const historyEntry: WorkforceShiftAmendmentEntry = {
      id: makeId('amd'),
      timestamp: nowIso,
      rosterVersion: params.shift.rosterVersion,
      action: 'Shift Approved',
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role as StaffRole,
      details: `Approved shift ${params.shift.shiftCode}.`,
    };
    return {
      ...params.shift,
      shiftStatus: params.shift.shiftStatus === 'Published' ? 'Published' : 'Approved',
      approvalStatus: 'Approved',
      approvedByUid: params.actor.uid,
      approvedByName: params.actor.name,
      approvedAt: nowIso,
      rejectionReason: undefined,
      amendmentHistory: [historyEntry, ...params.shift.amendmentHistory],
      updatedAt: nowIso,
    };
  } else {
    const reason = assertNoPiiOrSecretsInScheduleText(params.rejectionReason, 'Rejection Reason');
    if (reason.length < 4) {
      throw new Error('Rejection reason (minimum 4 characters) is required.');
    }
    const historyEntry: WorkforceShiftAmendmentEntry = {
      id: makeId('amd'),
      timestamp: nowIso,
      rosterVersion: params.shift.rosterVersion,
      action: 'Shift Approval Rejected',
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role as StaffRole,
      reason,
      details: `Rejected shift ${params.shift.shiftCode}: ${reason}`,
    };
    return {
      ...params.shift,
      shiftStatus: 'Draft',
      approvalStatus: 'Rejected',
      rejectionReason: reason,
      amendmentHistory: [historyEntry, ...params.shift.amendmentHistory],
      updatedAt: nowIso,
    };
  }
}

export function publishWorkforceRoster(params: {
  branchId: string;
  periodStart: string;
  periodEnd: string;
  shifts: WorkforceShiftRecord[];
  existingRosters: WorkforceRosterVersionRecord[];
  autoApproveDrafts?: boolean;
  notes?: string;
  actor: StaffSchedulingActorContext;
  nowIso?: string;
}): { roster: WorkforceRosterVersionRecord; publishedShifts: WorkforceShiftRecord[] } {
  assertStaffSchedulingViewAccess(params.actor);
  const branchId = resolveRecordBranchId(params.branchId);
  if (!canManageWorkforceSchedules(params.actor, branchId)) {
    throw new Error('Access denied: Only authorized workforce managers can publish duty rosters.');
  }
  if (params.periodEnd < params.periodStart) {
    throw new Error('Roster period end date cannot precede start date.');
  }

  const targetShifts = params.shifts.filter(
    (s) =>
      resolveRecordBranchId(s.branchId) === branchId &&
      s.date >= params.periodStart &&
      s.date <= params.periodEnd &&
      s.shiftStatus !== 'Cancelled'
  );

  if (targetShifts.length === 0) {
    throw new Error(`No active shifts found in branch "${branchId}" for ${params.periodStart} to ${params.periodEnd}.`);
  }

  if (!params.autoApproveDrafts) {
    const unapproved = targetShifts.filter((s) => s.approvalStatus !== 'Approved');
    if (unapproved.length > 0) {
      throw new Error(
        `Cannot publish roster: ${unapproved.length} shift(s) (${unapproved[0].shiftCode}) are not yet approved.`
      );
    }
  }

  const branchRosters = params.existingRosters.filter((r) => resolveRecordBranchId(r.branchId) === branchId);
  const nextVersion = branchRosters.reduce((max, r) => Math.max(max, r.versionNumber), 0) + 1;
  const nowIso = params.nowIso || new Date().toISOString();
  const rosterId = makeId('rst');
  const rosterCode = makeCode('RST');

  const publishedShifts: WorkforceShiftRecord[] = targetShifts.map((shift) => {
    const nextRosterVer = Math.max(shift.rosterVersion, nextVersion);
    const entry: WorkforceShiftAmendmentEntry = {
      id: makeId('amd'),
      timestamp: nowIso,
      rosterVersion: nextRosterVer,
      action: `Published in Roster ${rosterCode} (v${nextVersion})`,
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role as StaffRole,
      details: `Roster ${rosterCode} published for ${params.periodStart} – ${params.periodEnd}.`,
    };
    return {
      ...shift,
      approvalStatus: 'Approved',
      approvedByUid: shift.approvedByUid || params.actor.uid,
      approvedByName: shift.approvedByName || params.actor.name,
      approvedAt: shift.approvedAt || nowIso,
      shiftStatus: 'Published',
      rosterId,
      rosterVersion: nextRosterVer,
      amendmentHistory: [entry, ...shift.amendmentHistory],
      updatedAt: nowIso,
    };
  });

  const shiftsSnapshot: WorkforceRosterSnapshotShift[] = publishedShifts.map((s) => {
    const active = s.assignments.filter((a) => a.status === 'Assigned');
    return {
      shiftId: s.id,
      shiftCode: s.shiftCode,
      title: s.title,
      date: s.date,
      startTime: s.startTime,
      endTime: s.endTime,
      isOvernight: s.isOvernight,
      department: s.department,
      requiredStaffCount: s.requiredStaffCount,
      assignedStaffUids: active.map((a) => a.staffUid),
      assignedStaffNames: active.map((a) => a.staffName),
    };
  });

  const totalRequiredPositions = shiftsSnapshot.reduce((acc, s) => acc + s.requiredStaffCount, 0);
  const totalAssignedPositions = shiftsSnapshot.reduce((acc, s) => acc + s.assignedStaffUids.length, 0);

  const cleanNotes = params.notes
    ? assertNoPiiOrSecretsInScheduleText(params.notes, 'Roster Publication Notes')
    : undefined;

  const roster: WorkforceRosterVersionRecord = {
    id: rosterId,
    rosterCode,
    branchId,
    periodStart: params.periodStart,
    periodEnd: params.periodEnd,
    versionNumber: nextVersion,
    publishedByUid: params.actor.uid,
    publishedByName: params.actor.name,
    publishedAt: nowIso,
    notes: cleanNotes,
    shiftsSnapshot,
    totalShiftCount: shiftsSnapshot.length,
    totalAssignedPositions,
    totalRequiredPositions,
    immutable: true,
    createdAt: nowIso,
  };

  return { roster, publishedShifts };
}

export function amendPublishedWorkforceShift(params: {
  shift: WorkforceShiftRecord;
  title?: string;
  startTime?: string;
  endTime?: string;
  requiredStaffCount?: number;
  notes?: string;
  reason: string;
  expectedLockVersion?: number;
  actor: StaffSchedulingActorContext;
  nowIso?: string;
}): WorkforceShiftRecord {
  assertStaffSchedulingViewAccess(params.actor);
  // Published rosters cannot be modified by non-managers or Receptionists/Accountants
  if (
    params.shift.shiftStatus === 'Published' &&
    params.actor.role !== 'Admin' &&
    !canManageWorkforceSchedules(params.actor, params.shift.branchId, params.shift.department)
  ) {
    throw new Error('Unauthorized modification blocked: Only authorized workforce managers can amend published rosters.');
  }
  if (params.shift.shiftStatus === 'Published' && params.actor.role === 'Receptionist') {
    throw new Error('Unauthorized modification blocked: Receptionists cannot modify published rosters.');
  }
  if (!canManageWorkforceSchedules(params.actor, params.shift.branchId, params.shift.department)) {
    throw new Error('Access denied: You are not authorized to amend this shift.');
  }
  if (
    params.expectedLockVersion !== undefined &&
    params.shift.assignmentLockVersion !== params.expectedLockVersion
  ) {
    throw new Error('Concurrent modification conflict while amending published shift.');
  }

  const reason = assertNoPiiOrSecretsInScheduleText(params.reason, 'Amendment Reason');
  if (reason.length < 5) {
    throw new Error('A formal amendment reason (minimum 5 characters) is mandatory for published schedule changes.');
  }

  const nextStart = params.startTime || params.shift.startTime;
  const nextEnd = params.endTime || params.shift.endTime;
  const { isOvernight } = computeShiftDurationHours(nextStart, nextEnd);
  const nextRequired = params.requiredStaffCount ?? params.shift.requiredStaffCount;
  if (!Number.isInteger(nextRequired) || nextRequired < 1) {
    throw new Error('Required staff count must be at least 1.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nextVersion = params.shift.rosterVersion + 1;
  const nextTitle = params.title
    ? assertNoPiiOrSecretsInScheduleText(params.title, 'Shift Title')
    : params.shift.title;
  const nextNotes = params.notes !== undefined
    ? assertNoPiiOrSecretsInScheduleText(params.notes, 'Shift Notes')
    : params.shift.notes;

  const entry: WorkforceShiftAmendmentEntry = {
    id: makeId('amd'),
    timestamp: nowIso,
    rosterVersion: nextVersion,
    action: 'Schedule Amendment Recorded',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    reason,
    details: `Amended ${params.shift.shiftCode} (v${params.shift.rosterVersion} -> v${nextVersion}): ${nextStart}–${nextEnd}, Required=${nextRequired}. Reason: ${reason}`,
  };

  return {
    ...params.shift,
    title: nextTitle,
    startTime: nextStart,
    endTime: nextEnd,
    isOvernight,
    requiredStaffCount: nextRequired,
    notes: nextNotes,
    rosterVersion: nextVersion,
    assignmentLockVersion: params.shift.assignmentLockVersion + 1,
    amendmentHistory: [entry, ...params.shift.amendmentHistory],
    updatedAt: nowIso,
  };
}

export function createShiftSwapRequest(params: {
  requestType: ShiftSwapRequestType;
  sourceShift: WorkforceShiftRecord;
  targetShift?: WorkforceShiftRecord;
  requester: StaffMember;
  targetStaff: StaffMember;
  reason: string;
  actor: StaffSchedulingActorContext;
  nowIso?: string;
}): ShiftSwapRequestRecord {
  assertStaffSchedulingViewAccess(params.actor);
  if (!canInitiateShiftSwap(params.actor)) {
    throw new Error(`Access denied: ${params.actor.role} role cannot initiate shift swap requests.`);
  }

  const requesterUid = params.requester.uid || params.requester.id;
  const targetUid = params.targetStaff.uid || params.targetStaff.id;
  if (requesterUid === targetUid) {
    throw new Error('Cannot initiate a shift swap or replacement with yourself.');
  }
  if (
    params.actor.role !== 'Admin' &&
    params.actor.uid !== requesterUid &&
    !canManageWorkforceSchedules(params.actor, params.sourceShift.branchId, params.sourceShift.department)
  ) {
    throw new Error('Staff members may only submit swap requests for their own assigned shifts.');
  }

  const isAssignedToSource = params.sourceShift.assignments.some(
    (a) => a.status === 'Assigned' && (a.staffUid === requesterUid || a.staffId === params.requester.id)
  );
  if (!isAssignedToSource) {
    throw new Error(`${params.requester.name} is not currently assigned to shift ${params.sourceShift.shiftCode}.`);
  }

  if (params.requestType === 'Shift Swap') {
    if (!params.targetShift) {
      throw new Error('Target shift is required for a mutual Shift Swap request.');
    }
    const isAssignedToTarget = params.targetShift.assignments.some(
      (a) => a.status === 'Assigned' && (a.staffUid === targetUid || a.staffId === params.targetStaff.id)
    );
    if (!isAssignedToTarget) {
      throw new Error(`${params.targetStaff.name} is not assigned to target shift ${params.targetShift.shiftCode}.`);
    }
  }

  const cleanReason = assertNoPiiOrSecretsInScheduleText(params.reason, 'Swap Reason');
  if (cleanReason.length < 4) {
    throw new Error('Swap or replacement reason (minimum 4 characters) is required.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const initialStatus =
    params.actor.role === 'Admin' ? 'Pending Manager Approval' : 'Pending Counterpart';

  const historyEntry: ShiftSwapHistoryEntry = {
    id: makeId('swh'),
    timestamp: nowIso,
    action: `${params.requestType} Requested`,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    newStatus: initialStatus,
    notes: cleanReason,
  };

  return {
    id: makeId('swp'),
    swapCode: makeCode('SWP'),
    requestType: params.requestType,
    branchId: params.sourceShift.branchId,
    department: params.sourceShift.department,
    sourceShiftId: params.sourceShift.id,
    sourceShiftCode: params.sourceShift.shiftCode,
    sourceDate: params.sourceShift.date,
    sourceTimeWindow: `${params.sourceShift.startTime}–${params.sourceShift.endTime}`,
    requesterStaffId: params.requester.id,
    requesterUid,
    requesterName: params.requester.name,
    requesterRole: params.requester.role,
    targetShiftId: params.targetShift?.id,
    targetShiftCode: params.targetShift?.shiftCode,
    targetDate: params.targetShift?.date,
    targetTimeWindow: params.targetShift
      ? `${params.targetShift.startTime}–${params.targetShift.endTime}`
      : undefined,
    targetStaffId: params.targetStaff.id,
    targetUid,
    targetName: params.targetStaff.name,
    targetRole: params.targetStaff.role,
    reason: cleanReason,
    status: initialStatus,
    history: [historyEntry],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function respondToShiftSwapCounterpart(params: {
  swap: ShiftSwapRequestRecord;
  accepted: boolean;
  notes?: string;
  actor: StaffSchedulingActorContext;
  nowIso?: string;
}): ShiftSwapRequestRecord {
  assertStaffSchedulingViewAccess(params.actor);
  if (params.swap.status !== 'Pending Counterpart') {
    throw new Error(`Swap request ${params.swap.swapCode} is currently ${params.swap.status}.`);
  }
  if (params.actor.uid !== params.swap.targetUid && params.actor.role !== 'Admin') {
    throw new Error('Only the designated replacement/swap counterpart (or Admin) can respond.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const cleanNotes = params.notes
    ? assertNoPiiOrSecretsInScheduleText(params.notes, 'Counterpart Response Notes')
    : undefined;
  const newStatus = params.accepted ? 'Pending Manager Approval' : 'Rejected';

  const historyEntry: ShiftSwapHistoryEntry = {
    id: makeId('swh'),
    timestamp: nowIso,
    action: params.accepted ? 'Counterpart Accepted Swap' : 'Counterpart Declined Swap',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    previousStatus: params.swap.status,
    newStatus,
    notes: cleanNotes || (params.accepted ? 'Accepted swap request.' : 'Declined swap request.'),
  };

  return {
    ...params.swap,
    status: newStatus,
    counterpartAcceptedAt: params.accepted ? nowIso : undefined,
    rejectionReason: params.accepted ? undefined : cleanNotes || 'Declined by counterpart staff.',
    history: [historyEntry, ...params.swap.history],
    updatedAt: nowIso,
  };
}

export function reviewShiftSwapRequest(params: {
  swap: ShiftSwapRequestRecord;
  approved: boolean;
  rejectionReason?: string;
  sourceShift: WorkforceShiftRecord;
  targetShift?: WorkforceShiftRecord;
  staffList: StaffMember[];
  existingWorkforceShifts: WorkforceShiftRecord[];
  existingDutySchedules?: StaffDutySchedule[];
  leaveRequests?: StaffLeaveRequest[];
  attendanceRecords?: StaffAttendanceRecord[];
  holidays?: ClinicHolidayClosure[];
  operatingConfigs?: BranchOperatingHoursConfig[];
  staffCredentials?: StaffCredentialRecord[];
  expectedSourceLockVersion?: number;
  expectedTargetLockVersion?: number;
  actor: StaffSchedulingActorContext;
  nowIso?: string;
}): {
  updatedSwap: ShiftSwapRequestRecord;
  updatedSourceShift?: WorkforceShiftRecord;
  updatedTargetShift?: WorkforceShiftRecord;
} {
  assertStaffSchedulingViewAccess(params.actor);
  if (!canManageWorkforceSchedules(params.actor, params.swap.branchId, params.swap.department)) {
    throw new Error('Access denied: Only authorized workforce managers can approve or reject shift swaps.');
  }
  if (params.swap.status !== 'Pending Manager Approval' && params.swap.status !== 'Pending Counterpart') {
    throw new Error(`Swap request ${params.swap.swapCode} has already been resolved (${params.swap.status}).`);
  }

  const nowIso = params.nowIso || new Date().toISOString();

  if (!params.approved) {
    const reason = assertNoPiiOrSecretsInScheduleText(params.rejectionReason, 'Rejection Reason');
    if (reason.length < 4) {
      throw new Error('Rejection reason (minimum 4 characters) is mandatory.');
    }
    const historyEntry: ShiftSwapHistoryEntry = {
      id: makeId('swh'),
      timestamp: nowIso,
      action: 'Manager Rejected Shift Swap',
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role as StaffRole,
      previousStatus: params.swap.status,
      newStatus: 'Rejected',
      notes: reason,
    };
    return {
      updatedSwap: {
        ...params.swap,
        status: 'Rejected',
        reviewedByUid: params.actor.uid,
        reviewedByName: params.actor.name,
        reviewedAt: nowIso,
        rejectionReason: reason,
        history: [historyEntry, ...params.swap.history],
        updatedAt: nowIso,
      },
    };
  }

  // Concurrency checks before applying swap
  if (
    params.expectedSourceLockVersion !== undefined &&
    params.sourceShift.assignmentLockVersion !== params.expectedSourceLockVersion
  ) {
    throw new Error(
      `Transaction lock conflict on source shift ${params.sourceShift.shiftCode}. Reload shifts before confirming swap.`
    );
  }
  if (
    params.targetShift &&
    params.expectedTargetLockVersion !== undefined &&
    params.targetShift.assignmentLockVersion !== params.expectedTargetLockVersion
  ) {
    throw new Error(
      `Transaction lock conflict on target shift ${params.targetShift.shiftCode}. Reload shifts before confirming swap.`
    );
  }

  const requesterMember = params.staffList.find(
    (s) => s.id === params.swap.requesterStaffId || s.uid === params.swap.requesterUid
  );
  const targetMember = params.staffList.find(
    (s) => s.id === params.swap.targetStaffId || s.uid === params.swap.targetUid
  );
  if (!requesterMember || !targetMember) {
    throw new Error('Requester or target staff profile not found.');
  }

  const ignoreIds = params.targetShift
    ? [params.sourceShift.id, params.targetShift.id]
    : [params.sourceShift.id];

  // Validate target staff eligibility on sourceShift
  const targetValidation = validateStaffAssignmentEligibility({
    shift: params.sourceShift,
    staffMember: targetMember,
    existingWorkforceShifts: params.existingWorkforceShifts,
    existingDutySchedules: params.existingDutySchedules,
    leaveRequests: params.leaveRequests,
    attendanceRecords: params.attendanceRecords,
    holidays: params.holidays,
    operatingConfigs: params.operatingConfigs,
    staffCredentials: params.staffCredentials,
    ignoreShiftIds: ignoreIds,
  });
  if (!targetValidation.valid) {
    throw new Error(`Target staff ineligible for ${params.sourceShift.shiftCode}: ${targetValidation.errors[0]}`);
  }

  // Validate requester eligibility on targetShift if mutual Shift Swap
  if (params.swap.requestType === 'Shift Swap') {
    if (!params.targetShift) {
      throw new Error('Target shift missing for mutual Shift Swap confirmation.');
    }
    const requesterValidation = validateStaffAssignmentEligibility({
      shift: params.targetShift,
      staffMember: requesterMember,
      existingWorkforceShifts: params.existingWorkforceShifts,
      existingDutySchedules: params.existingDutySchedules,
      leaveRequests: params.leaveRequests,
      attendanceRecords: params.attendanceRecords,
      holidays: params.holidays,
      operatingConfigs: params.operatingConfigs,
      staffCredentials: params.staffCredentials,
      ignoreShiftIds: ignoreIds,
    });
    if (!requesterValidation.valid) {
      throw new Error(
        `Requester ineligible for ${params.targetShift.shiftCode}: ${requesterValidation.errors[0]}`
      );
    }
  }

  // Apply transaction-safe updates to sourceShift
  const updatedSourceShift = reassignStaffOnWorkforceShift({
    shift: params.sourceShift,
    fromStaffUid: params.swap.requesterUid,
    toStaffMember: targetMember,
    reason: `Approved ${params.swap.requestType} ${params.swap.swapCode}`,
    expectedLockVersion: params.sourceShift.assignmentLockVersion,
    existingWorkforceShifts: params.existingWorkforceShifts.filter(
      (s) => s.id !== params.targetShift?.id
    ),
    existingDutySchedules: params.existingDutySchedules,
    leaveRequests: params.leaveRequests,
    attendanceRecords: params.attendanceRecords,
    holidays: params.holidays,
    operatingConfigs: params.operatingConfigs,
    staffCredentials: params.staffCredentials,
    actor: params.actor,
    nowIso,
  });

  let updatedTargetShift: WorkforceShiftRecord | undefined;
  if (params.swap.requestType === 'Shift Swap' && params.targetShift) {
    updatedTargetShift = reassignStaffOnWorkforceShift({
      shift: params.targetShift,
      fromStaffUid: params.swap.targetUid,
      toStaffMember: requesterMember,
      reason: `Approved ${params.swap.requestType} ${params.swap.swapCode}`,
      expectedLockVersion: params.targetShift.assignmentLockVersion,
      existingWorkforceShifts: params.existingWorkforceShifts.map((s) =>
        s.id === updatedSourceShift.id ? updatedSourceShift : s
      ),
      existingDutySchedules: params.existingDutySchedules,
      leaveRequests: params.leaveRequests,
      attendanceRecords: params.attendanceRecords,
      holidays: params.holidays,
      operatingConfigs: params.operatingConfigs,
      staffCredentials: params.staffCredentials,
      actor: params.actor,
      nowIso,
    });
  }

  const historyEntry: ShiftSwapHistoryEntry = {
    id: makeId('swh'),
    timestamp: nowIso,
    action: 'Manager Approved & Confirmed Swap',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    previousStatus: params.swap.status,
    newStatus: 'Approved',
    notes: `Confirmed ${params.swap.requestType} between ${params.swap.requesterName} and ${params.swap.targetName}.`,
  };

  const updatedSwap: ShiftSwapRequestRecord = {
    ...params.swap,
    status: 'Approved',
    reviewedByUid: params.actor.uid,
    reviewedByName: params.actor.name,
    reviewedAt: nowIso,
    history: [historyEntry, ...params.swap.history],
    updatedAt: nowIso,
  };

  return {
    updatedSwap,
    updatedSourceShift,
    updatedTargetShift,
  };
}

export function configureWorkforceCoverageTarget(params: {
  existing?: WorkforceCoverageRequirement;
  branchId: string;
  department: string;
  indicatorGroup: WorkforceCoverageDepartment;
  targetMinStaffPerShift: number;
  targetDailyStaffCount: number;
  actor: StaffSchedulingActorContext;
  nowIso?: string;
}): WorkforceCoverageRequirement {
  assertStaffSchedulingViewAccess(params.actor);
  if (params.actor.role !== 'Admin') {
    throw new Error('Access denied: Only clinic Administrators can configure department staffing targets.');
  }
  if (params.targetMinStaffPerShift < 1 || params.targetDailyStaffCount < 1) {
    throw new Error('Clinic-defined staffing targets must be at least 1.');
  }

  const department = assertNoPiiOrSecretsInScheduleText(params.department, 'Department');
  const nowIso = params.nowIso || new Date().toISOString();

  return {
    id: params.existing?.id || makeId('cov'),
    branchId: resolveRecordBranchId(params.branchId),
    department,
    indicatorGroup: params.indicatorGroup,
    targetMinStaffPerShift: params.targetMinStaffPerShift,
    targetDailyStaffCount: params.targetDailyStaffCount,
    targetBasis: 'Clinic-Defined Operational Target',
    disclaimerNotice: WORKFORCE_SCHEDULING_DISCLOSURES.clinicDefinedTargetsNotice,
    active: true,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
    updatedAt: nowIso,
  };
}

export interface StaffAvailabilityItem {
  staffId: string;
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  department: string;
  branchId: string;
  status: 'Available' | 'Scheduled' | 'On Approved Leave' | 'Absent / Attendance Flagged' | 'Inactive';
  scheduledShiftsCount: number;
  attendanceStatus?: string;
  leaveInfo?: string;
}

export function computeStaffAvailabilityForDate(params: {
  staff: StaffMember[];
  shifts: WorkforceShiftRecord[];
  dutySchedules?: StaffDutySchedule[];
  leaveRequests?: StaffLeaveRequest[];
  attendanceRecords?: StaffAttendanceRecord[];
  date: string;
  branchId?: string;
}): StaffAvailabilityItem[] {
  const {
    staff,
    shifts,
    dutySchedules = [],
    leaveRequests = [],
    attendanceRecords = [],
    date,
    branchId,
  } = params;

  return staff
    .filter((m) => !branchId || branchId === 'all' || canStaffAccessBranch({ role: m.role, branchId: m.branchId, branchIds: m.branchIds }, branchId))
    .map((m) => {
      const uid = m.uid || m.id;
      const memberBranch = resolveRecordBranchId(m.branchId);
      if (m.employmentStatus !== 'Active') {
        return {
          staffId: m.id,
          staffUid: uid,
          staffName: m.name,
          staffRole: m.role,
          department: m.department,
          branchId: memberBranch,
          status: 'Inactive',
          scheduledShiftsCount: 0,
        };
      }

      const leave = leaveRequests.find(
        (l) =>
          (l.staffId === m.id || l.staffId === uid) &&
          l.status === 'Approved' &&
          date >= l.startDate &&
          date <= l.endDate
      );

      const att = attendanceRecords.find(
        (a) => (a.staffId === m.id || a.staffId === uid) && a.date === date
      );

      const activeDayShifts = shifts.filter(
        (s) =>
          s.shiftStatus !== 'Cancelled' &&
          s.date === date &&
          s.assignments.some((a) => a.status === 'Assigned' && (a.staffUid === uid || a.staffId === m.id))
      );
      const legacyCount = dutySchedules.filter(
        (d) =>
          d.status !== 'Cancelled' &&
          d.date === date &&
          (d.staffId === m.id || d.staffId === uid)
      ).length;
      const totalScheduled = activeDayShifts.length + legacyCount;

      let status: StaffAvailabilityItem['status'] = 'Available';
      if (leave) {
        status = 'On Approved Leave';
      } else if (att && (att.status === 'Absent' || att.status === 'On Leave')) {
        status = 'Absent / Attendance Flagged';
      } else if (totalScheduled > 0) {
        status = 'Scheduled';
      }

      return {
        staffId: m.id,
        staffUid: uid,
        staffName: m.name,
        staffRole: m.role,
        department: m.department,
        branchId: memberBranch,
        status,
        scheduledShiftsCount: totalScheduled,
        attendanceStatus: att?.status,
        leaveInfo: leave ? `${leave.leaveType} (${leave.startDate}–${leave.endDate})` : undefined,
      };
    });
}

export function computeWorkforceAnalyticsSummary(params: {
  shifts: WorkforceShiftRecord[];
  coverageRequirements: WorkforceCoverageRequirement[];
  swapRequests: ShiftSwapRequestRecord[];
  leaveRequests?: StaffLeaveRequest[];
  attendanceRecords?: StaffAttendanceRecord[];
  periodStart: string;
  periodEnd: string;
  branchId?: string;
}): WorkforceAnalyticsSummary {
  const {
    shifts,
    coverageRequirements,
    swapRequests,
    leaveRequests = [],
    attendanceRecords = [],
    periodStart,
    periodEnd,
    branchId,
  } = params;

  const filteredShifts = shifts.filter((s) => {
    if (s.shiftStatus === 'Cancelled') return false;
    if (s.date < periodStart || s.date > periodEnd) return false;
    if (branchId && branchId !== 'all' && resolveRecordBranchId(s.branchId) !== branchId) {
      return false;
    }
    return true;
  });

  let publishedShifts = 0;
  let unfilledShiftsCount = 0;
  let totalRequiredPositions = 0;
  let totalFilledPositions = 0;
  let scheduledStaffHours = 0;

  const hoursByStaff = new Map<string, { staffUid: string; staffName: string; hours: number }>();
  const branchBreakdown: WorkforceAnalyticsSummary['branchBreakdown'] = {};

  for (const s of filteredShifts) {
    const br = resolveRecordBranchId(s.branchId);
    if (!branchBreakdown[br]) {
      branchBreakdown[br] = {
        totalShifts: 0,
        unfilledShifts: 0,
        scheduledHours: 0,
        filledPositions: 0,
        requiredPositions: 0,
      };
    }

    const activeAssignees = s.assignments.filter((a) => a.status === 'Assigned');
    const filled = activeAssignees.length;
    const req = s.requiredStaffCount;
    const { durationHours } = computeShiftDurationHours(s.startTime, s.endTime);

    if (s.shiftStatus === 'Published') publishedShifts += 1;
    if (filled < req) {
      unfilledShiftsCount += 1;
      branchBreakdown[br].unfilledShifts += 1;
    }

    totalRequiredPositions += req;
    totalFilledPositions += filled;
    const shiftTotalStaffHours = Math.round(durationHours * filled * 100) / 100;
    scheduledStaffHours += shiftTotalStaffHours;

    branchBreakdown[br].totalShifts += 1;
    branchBreakdown[br].requiredPositions += req;
    branchBreakdown[br].filledPositions += filled;
    branchBreakdown[br].scheduledHours =
      Math.round((branchBreakdown[br].scheduledHours + shiftTotalStaffHours) * 100) / 100;

    for (const a of activeAssignees) {
      const existing = hoursByStaff.get(a.staffUid) || {
        staffUid: a.staffUid,
        staffName: a.staffName,
        hours: 0,
      };
      existing.hours = Math.round((existing.hours + durationHours) * 100) / 100;
      hoursByStaff.set(a.staffUid, existing);
    }
  }

  // Informational overtime indicator (> 48 scheduled hours in period), strictly non-punitive
  const overtimeStaffNotices = Array.from(hoursByStaff.values())
    .filter((entry) => entry.hours > 48)
    .map((e) => ({
      staffUid: e.staffUid,
      staffName: e.staffName,
      scheduledHours: e.hours,
    }));

  // Coverage Indicators per configured requirement
  const activeRequirements = coverageRequirements.filter(
    (c) => c.active && (!branchId || branchId === 'all' || resolveRecordBranchId(c.branchId) === branchId)
  );

  const departmentCoverage: WorkforceCoverageGapIndicator[] = activeRequirements.map((req) => {
    const reqBranch = resolveRecordBranchId(req.branchId);
    const matchingShifts = filteredShifts.filter(
      (s) =>
        resolveRecordBranchId(s.branchId) === reqBranch &&
        s.department.toLowerCase() === req.department.toLowerCase()
    );
    const requiredPositions = matchingShifts.reduce((sum, s) => sum + s.requiredStaffCount, 0);
    const filledPositions = matchingShifts.reduce(
      (sum, s) => sum + s.assignments.filter((a) => a.status === 'Assigned').length,
      0
    );
    const uniqueStaff = new Set<string>();
    for (const s of matchingShifts) {
      for (const a of s.assignments) {
        if (a.status === 'Assigned') uniqueStaff.add(a.staffUid);
      }
    }

    const unfilledPositions = Math.max(0, requiredPositions - filledPositions);
    const coveragePercent =
      requiredPositions > 0
        ? Math.round((filledPositions / requiredPositions) * 100)
        : uniqueStaff.size >= req.targetDailyStaffCount
        ? 100
        : 0;

    const status: WorkforceCoverageGapIndicator['status'] =
      coveragePercent >= 100
        ? 'Adequate'
        : coveragePercent >= 60
        ? 'Under-Target'
        : 'Critical Gap';

    return {
      branchId: reqBranch,
      department: req.department,
      indicatorGroup: req.indicatorGroup,
      targetMinStaffPerShift: req.targetMinStaffPerShift,
      targetDailyStaffCount: req.targetDailyStaffCount,
      scheduledStaffCount: uniqueStaff.size,
      requiredPositions,
      filledPositions,
      unfilledPositions,
      coveragePercent,
      status,
      targetBasis: 'Clinic-Defined Operational Target',
    };
  });

  const filteredSwaps = swapRequests.filter(
    (sw) => !branchId || branchId === 'all' || resolveRecordBranchId(sw.branchId) === branchId
  );

  const approvedLeavesInPeriod = leaveRequests.filter(
    (l) => l.status === 'Approved' && l.endDate >= periodStart && l.startDate <= periodEnd
  );

  const attendanceInPeriod = attendanceRecords.filter(
    (a) => a.date >= periodStart && a.date <= periodEnd
  );

  return {
    periodStart,
    periodEnd,
    totalShifts: filteredShifts.length,
    publishedShifts,
    unfilledShiftsCount,
    totalRequiredPositions,
    totalFilledPositions,
    scheduledStaffHours: Math.round(scheduledStaffHours * 100) / 100,
    recordedAttendanceDaysCount: attendanceInPeriod.length,
    overtimeIndicatorStaffCount: overtimeStaffNotices.length,
    overtimeStaffNotices,
    pendingSwapCount: filteredSwaps.filter(
      (sw) => sw.status === 'Pending Counterpart' || sw.status === 'Pending Manager Approval'
    ).length,
    approvedSwapCount: filteredSwaps.filter((sw) => sw.status === 'Approved').length,
    rejectedSwapCount: filteredSwaps.filter((sw) => sw.status === 'Rejected').length,
    absenceCoverageGapCount: approvedLeavesInPeriod.length,
    departmentCoverage,
    branchBreakdown,
  };
}

export function buildWorkforceSchedulingAlerts(params: {
  shifts: WorkforceShiftRecord[];
  existingNotifications: AppNotification[];
  todayIso: string;
  actorUid?: string;
}): AppNotification[] {
  const generated: AppNotification[] = [];
  const tomorrowIso = addDaysToIsoDate(params.todayIso, 1);

  for (const shift of params.shifts) {
    if (shift.shiftStatus === 'Cancelled' || shift.shiftStatus === 'Completed') continue;

    const activeAssignees = shift.assignments.filter((a) => a.status === 'Assigned');

    // 1. Unfilled shift alerts for upcoming or current shifts
    if (
      shift.date >= params.todayIso &&
      shift.date <= addDaysToIsoDate(params.todayIso, 3) &&
      activeAssignees.length < shift.requiredStaffCount
    ) {
      const candidate = createStaffSchedulingNotification({
        type: 'unfilled_shift_alert',
        recordId: shift.id,
        referenceCode: shift.shiftCode,
        branchId: shift.branchId,
        department: shift.department,
        recipientRoles: ['Admin'],
        createdByUid: params.actorUid,
        tag: `unfilled_${shift.date}`,
        details: `${shift.title} on ${shift.date} has ${activeAssignees.length}/${shift.requiredStaffCount} staff`,
      });
      if (!shouldSuppressDuplicateNotification([...params.existingNotifications, ...generated], candidate, 1440)) {
        generated.push(candidate);
      }
    }

    // 2. Upcoming shift reminder for tomorrow or today
    if (shift.date === params.todayIso || shift.date === tomorrowIso) {
      for (const asg of activeAssignees) {
        const candidate = createStaffSchedulingNotification({
          type: 'upcoming_shift_reminder',
          recordId: shift.id,
          referenceCode: shift.shiftCode,
          branchId: shift.branchId,
          department: shift.department,
          recipientUid: asg.staffUid,
          createdByUid: params.actorUid,
          tag: `upcoming_${shift.date}`,
          details: `${shift.title} on ${shift.date} (${shift.startTime}–${shift.endTime})`,
        });
        if (!shouldSuppressDuplicateNotification([...params.existingNotifications, ...generated], candidate, 1440)) {
          generated.push(candidate);
        }
      }
    }
  }

  return generated;
}
