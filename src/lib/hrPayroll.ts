import {
  AuthUser,
  CompensationComponentCategory,
  CompensationComponentItem,
  EmployeePayslipRecord,
  EmploymentCategory,
  HrDepartmentPayrollSummary,
  HrPayrollDashboardSummary,
  LeaveType,
  PayrollApprovalHistoryEntry,
  PayrollAttendanceSummary,
  PayrollCorrectionRecord,
  PayrollCorrectionType,
  PayrollLineBreakdownItem,
  PayrollPeriodRecord,
  PayrollPolicyConfig,
  PayrollRunRecord,
  SalaryPayment,
  StaffAttendanceRecord,
  StaffCompensationStructure,
  StaffDutySchedule,
  StaffLeaveRequest,
  StaffMember,
  StaffRole,
} from '../types/clinic';
import {
  DEFAULT_BRANCH_ID,
  canStaffAccessBranch,
  resolveRecordBranchId,
} from './branchIsolation';
import { fromPaise, isDateInRange, toPaise } from './financeMath';
import {
  buildDemoSamplePdfBytes,
  computeBinarySha256Hex,
  sanitizeDocumentFilename,
} from './patientDocuments';
import { buildDeterministicPharmacyDocId } from './pharmacyIntegrity';

export const EMPLOYMENT_CATEGORIES: EmploymentCategory[] = [
  'Full-Time',
  'Part-Time',
  'Visiting Consultant',
  'Contract',
  'Trainee / Intern',
];

export const EMPLOYMENT_SUB_STATUSES: Array<
  NonNullable<StaffMember['employmentSubStatus']>
> = ['Confirmed', 'Probation', 'Notice Period', 'Separated'];

export const COMPENSATION_CATEGORIES: CompensationComponentCategory[] = [
  'Basic',
  'Allowance',
  'Incentive',
  'Bonus',
  'Deduction',
  'Other Authorized',
];

export const DEFAULT_PAYROLL_POLICY: PayrollPolicyConfig = {
  id: 'policy-default',
  branchId: DEFAULT_BRANCH_ID,
  standardWorkingDaysPerMonth: 26,
  halfDayWeight: 0.5,
  paidLeaveTypes: ['Casual', 'Sick', 'Earned', 'Emergency', 'Maternity/Paternity'],
  unpaidLeaveTypes: ['Unpaid'],
  deductUnverifiedAttendance: false,
  updatedByUid: 'system',
  updatedByName: 'System Default Policy',
  updatedAt: '2026-03-01T00:00:00.000Z',
};

const CLINICAL_PII_TERMS = [
  /\bdiagnosis\b/i,
  /\bsymptoms?\b/i,
  /\ballerg(?:y|ies)\b/i,
  /\bclinical\s*notes?\b/i,
  /\bprescription\s*details?\b/i,
  /\bchief\s*complaints?\b/i,
];

export function assertZeroPiiLeakInHrNotes(
  text: string | undefined,
  fieldLabel: string
): void {
  if (!text) return;
  for (const rx of CLINICAL_PII_TERMS) {
    if (rx.test(text)) {
      throw new Error(
        `${fieldLabel} must not include patient clinical or diagnostic information.`
      );
    }
  }
}

function getActorIdentity(actor: AuthUser | null | undefined): {
  uid: string;
  name: string;
  role: StaffRole;
  email: string;
} {
  if (!actor || !actor.role) {
    throw new Error('Authenticated staff session is required for HR and payroll actions.');
  }
  return {
    uid: actor.uid || actor.id,
    name: actor.name,
    role: actor.role,
    email: (actor.email || '').trim().toLowerCase(),
  };
}

function sanitizeDeterministicKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .slice(0, 72);
}

export function canViewStaffCompensation(
  actor: AuthUser | { role?: StaffRole } | null | undefined
): boolean {
  return Boolean(actor && (actor.role === 'Admin' || actor.role === 'Accountant'));
}

export function canModifyCompensationStructure(
  actor: AuthUser | { role?: StaffRole } | null | undefined
): boolean {
  return Boolean(actor && actor.role === 'Admin');
}

export function canViewHrDashboard(
  actor: AuthUser | { role?: StaffRole } | null | undefined
): boolean {
  return Boolean(actor && (actor.role === 'Admin' || actor.role === 'Accountant'));
}

export function isStaffSelfMatch(
  staff: Pick<StaffMember, 'id' | 'uid' | 'email'>,
  actor: AuthUser | null | undefined
): boolean {
  if (!actor) return false;
  const actorUid = actor.uid || actor.id;
  if (staff.uid && actorUid && staff.uid === actorUid) return true;
  if (actor.staffId && staff.id === actor.staffId) return true;
  if (
    staff.email &&
    actor.email &&
    staff.email.trim().toLowerCase() === actor.email.trim().toLowerCase()
  ) {
    return true;
  }
  return false;
}

export function buildNextHrCode(
  prefix: 'CMP' | 'PRD' | 'PAYRUN' | 'PRC' | 'PSL',
  existingCodes: Array<string | undefined>,
  yearOrPeriod?: string
): string {
  if (prefix === 'PRD') {
    const periodTag = yearOrPeriod || new Date().toISOString().slice(0, 7);
    const base = `PRD-${periodTag}`;
    if (!existingCodes.includes(base)) return base;
    let seq = 2;
    while (existingCodes.includes(`${base}-${seq}`)) {
      seq += 1;
    }
    return `${base}-${seq}`;
  }

  const year = yearOrPeriod || new Date().toISOString().slice(0, 4);
  const rx = new RegExp(`^${prefix}-${year}-(\\d+)$`);
  let maxSeq = 0;
  for (const code of existingCodes) {
    if (!code) continue;
    const match = code.match(rx);
    if (match) {
      const seq = Number(match[1]);
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  return `${prefix}-${year}-${String(maxSeq + 1).padStart(4, '0')}`;
}

export function resolvePayrollPolicyForBranch(
  policies: PayrollPolicyConfig[],
  branchId: string
): PayrollPolicyConfig {
  const cleanBranch = resolveRecordBranchId(branchId);
  const exact = policies.find((p) => p.branchId === cleanBranch);
  if (exact) return exact;
  const fallback = policies.find((p) => p.branchId === DEFAULT_BRANCH_ID);
  if (fallback) return fallback;
  return { ...DEFAULT_PAYROLL_POLICY, branchId: cleanBranch };
}

export function validatePayrollPolicyInput(params: {
  actor: AuthUser | null | undefined;
  branchId: string;
  standardWorkingDaysPerMonth: number;
  halfDayWeight: number;
  paidLeaveTypes: LeaveType[];
  unpaidLeaveTypes: LeaveType[];
  existingPolicy?: PayrollPolicyConfig;
  nowIso?: string;
}): PayrollPolicyConfig {
  const actorInfo = getActorIdentity(params.actor);
  if (actorInfo.role !== 'Admin') {
    throw new Error('Only Clinic Administrators can modify branch payroll policies.');
  }
  const branchId = resolveRecordBranchId(params.branchId);
  if (
    !Number.isFinite(params.standardWorkingDaysPerMonth) ||
    params.standardWorkingDaysPerMonth < 1 ||
    params.standardWorkingDaysPerMonth > 31
  ) {
    throw new Error('Standard working days per month must be between 1 and 31.');
  }
  if (
    !Number.isFinite(params.halfDayWeight) ||
    params.halfDayWeight <= 0 ||
    params.halfDayWeight >= 1
  ) {
    throw new Error('Half-day weight must be strictly between 0 and 1 (e.g. 0.5).');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    id: params.existingPolicy?.id || `policy-${branchId}`,
    branchId,
    standardWorkingDaysPerMonth: Math.round(params.standardWorkingDaysPerMonth),
    halfDayWeight: Number(params.halfDayWeight.toFixed(2)),
    paidLeaveTypes: Array.from(new Set(params.paidLeaveTypes)),
    unpaidLeaveTypes: Array.from(new Set(params.unpaidLeaveTypes)),
    deductUnverifiedAttendance: false,
    updatedByUid: actorInfo.uid,
    updatedByName: actorInfo.name,
    updatedAt: nowIso,
  };
}

export function projectEmploymentProfileForActor(params: {
  staffList: StaffMember[];
  compensationStructures: StaffCompensationStructure[];
  actor: AuthUser | null | undefined;
  branchId?: string;
}): Array<{
  staff: StaffMember;
  activeCompensation: StaffCompensationStructure | null;
  revisionCount: number;
}> {
  const { staffList, compensationStructures, actor, branchId } = params;
  if (!actor) return [];

  const isHrPrivileged = canViewStaffCompensation(actor);

  const visibleStaff = staffList.filter((s) => {
    const staffBranch = resolveRecordBranchId(s.branchId);
    if (isHrPrivileged) {
      if (!canStaffAccessBranch(actor, staffBranch)) return false;
      if (branchId && branchId !== 'all' && staffBranch !== branchId) return false;
      return true;
    }
    return isStaffSelfMatch(s, actor);
  });

  return visibleStaff.map((staff) => {
    const staffStructures = compensationStructures
      .filter((c) => c.staffId === staff.id)
      .sort((a, b) => b.versionNumber - a.versionNumber);
    const activeCompensation =
      staffStructures.find((c) => c.status === 'Active') || null;
    return {
      staff,
      activeCompensation,
      revisionCount: staffStructures.length,
    };
  });
}

export function buildEmploymentProfileUpdate(params: {
  actor: AuthUser | null | undefined;
  staff: StaffMember;
  employmentCategory: EmploymentCategory;
  employmentSubStatus?: StaffMember['employmentSubStatus'];
  workScheduleType?: string;
  reportingManagerUid?: string;
  reportingManagerName?: string;
  designation?: string;
  department?: string;
  branchId?: string;
  employmentStatus?: StaffMember['employmentStatus'];
  nowIso?: string;
}): StaffMember {
  const actorInfo = getActorIdentity(params.actor);
  if (actorInfo.role !== 'Admin') {
    throw new Error('Only Clinic Administrators can modify staff employment profiles.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const nextBranch = params.branchId
    ? resolveRecordBranchId(params.branchId)
    : resolveRecordBranchId(params.staff.branchId);

  return {
    ...params.staff,
    employmentCategory: params.employmentCategory,
    employmentSubStatus: params.employmentSubStatus ?? params.staff.employmentSubStatus,
    workScheduleType:
      params.workScheduleType !== undefined
        ? params.workScheduleType.trim()
        : params.staff.workScheduleType,
    reportingManagerUid:
      params.reportingManagerUid !== undefined
        ? params.reportingManagerUid.trim() || undefined
        : params.staff.reportingManagerUid,
    reportingManagerName:
      params.reportingManagerName !== undefined
        ? params.reportingManagerName.trim() || undefined
        : params.staff.reportingManagerName,
    designation: params.designation?.trim() || params.staff.designation,
    department: params.department?.trim() || params.staff.department,
    branchId: nextBranch,
    employmentStatus: params.employmentStatus ?? params.staff.employmentStatus,
    updatedAt: nowIso,
  };
}

export function createOrReviseCompensationStructure(params: {
  actor: AuthUser | null | undefined;
  staff: StaffMember;
  employmentCategory: EmploymentCategory;
  effectiveFrom: string;
  components: Array<{
    id?: string;
    label: string;
    category: CompensationComponentCategory;
    amountPaise: number;
    notes?: string;
  }>;
  revisionReason: string;
  existingStructures: StaffCompensationStructure[];
  idempotencyKey?: string;
  nowIso?: string;
}): {
  newStructure: StaffCompensationStructure;
  supersededStructure?: StaffCompensationStructure;
  idempotentHit?: StaffCompensationStructure;
} {
  const actorInfo = getActorIdentity(params.actor);
  if (actorInfo.role !== 'Admin') {
    throw new Error(
      'Permission denied: only Clinic Administrators can create or revise staff compensation structures.'
    );
  }

  if (params.idempotencyKey) {
    const hit = params.existingStructures.find(
      (s) => s.idempotencyKey && s.idempotencyKey === params.idempotencyKey
    );
    if (hit) {
      return { newStructure: hit, idempotentHit: hit };
    }
  }

  const branchId = resolveRecordBranchId(params.staff.branchId);
  if (!canStaffAccessBranch(params.actor, branchId)) {
    throw new Error(`Access denied: actor is not authorized for branch ${branchId}.`);
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(params.effectiveFrom)) {
    throw new Error('Valid effective-from date (YYYY-MM-DD) is required.');
  }

  const cleanReason = params.revisionReason.trim();
  if (cleanReason.length < 4) {
    throw new Error('Revision reason (minimum 4 characters) is required.');
  }
  assertZeroPiiLeakInHrNotes(cleanReason, 'Compensation revision reason');

  if (!Array.isArray(params.components) || params.components.length === 0) {
    throw new Error('At least one compensation component is required.');
  }

  const sanitizedComponents: CompensationComponentItem[] = params.components.map(
    (c, idx) => {
      const label = (c.label || '').trim();
      if (!label) {
        throw new Error(`Compensation component #${idx + 1} requires a label.`);
      }
      assertZeroPiiLeakInHrNotes(label, 'Component label');
      assertZeroPiiLeakInHrNotes(c.notes, 'Component notes');
      const amt = Math.round(Number(c.amountPaise));
      if (!Number.isFinite(amt) || amt < 0) {
        throw new Error(
          `Compensation component "${label}" must have a valid non-negative integer paise amount.`
        );
      }
      return {
        id: c.id?.trim() || `cmp-item-${idx + 1}`,
        label,
        category: c.category,
        amountPaise: amt,
        ...(c.notes?.trim() ? { notes: c.notes.trim() } : {}),
      };
    }
  );

  let basicPaise = 0;
  let allowancesPaise = 0;
  let incentivesPaise = 0;
  let bonusesPaise = 0;
  let otherEarningsPaise = 0;
  let authorizedDeductionsPaise = 0;

  for (const item of sanitizedComponents) {
    switch (item.category) {
      case 'Basic':
        basicPaise += item.amountPaise;
        break;
      case 'Allowance':
        allowancesPaise += item.amountPaise;
        break;
      case 'Incentive':
        incentivesPaise += item.amountPaise;
        break;
      case 'Bonus':
        bonusesPaise += item.amountPaise;
        break;
      case 'Other Authorized':
        otherEarningsPaise += item.amountPaise;
        break;
      case 'Deduction':
        authorizedDeductionsPaise += item.amountPaise;
        break;
    }
  }

  const grossMonthlyPaise =
    basicPaise +
    allowancesPaise +
    incentivesPaise +
    bonusesPaise +
    otherEarningsPaise;

  if (grossMonthlyPaise <= 0) {
    throw new Error('Total monthly gross compensation must be greater than zero.');
  }

  const netMonthlyEstimatePaise = Math.max(
    0,
    grossMonthlyPaise - authorizedDeductionsPaise
  );

  const staffHistory = params.existingStructures.filter(
    (s) => s.staffId === params.staff.id
  );
  const currentActive = staffHistory.find((s) => s.status === 'Active');
  const maxVersion = staffHistory.reduce(
    (max, s) => Math.max(max, s.versionNumber || 0),
    0
  );
  const nextVersion = maxVersion + 1;
  const nowIso = params.nowIso || new Date().toISOString();
  const structureCode = buildNextHrCode(
    'CMP',
    params.existingStructures.map((s) => s.structureCode),
    params.effectiveFrom.slice(0, 4)
  );
  const structureId = params.idempotencyKey
    ? `cmp-${sanitizeDeterministicKey(params.idempotencyKey)}`
    : `cmp-${params.staff.id}-v${nextVersion}-${Date.now().toString(36)}`;

  const newStructure: StaffCompensationStructure = {
    id: structureId,
    structureCode,
    staffId: params.staff.id,
    employeeId: params.staff.employeeId,
    staffName: params.staff.name,
    branchId,
    department: params.staff.department,
    employmentCategory: params.employmentCategory,
    effectiveFrom: params.effectiveFrom,
    versionNumber: nextVersion,
    status: 'Active',
    components: sanitizedComponents,
    basicPaise,
    allowancesPaise,
    incentivesPaise,
    bonusesPaise,
    otherEarningsPaise,
    grossMonthlyPaise,
    authorizedDeductionsPaise,
    netMonthlyEstimatePaise,
    revisionReason: cleanReason,
    ...(currentActive ? { supersedesStructureId: currentActive.id } : {}),
    createdByUid: actorInfo.uid,
    createdByName: actorInfo.name,
    createdAt: nowIso,
    updatedAt: nowIso,
    noStatutoryTaxClaimNotice: true,
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
  };

  const supersededStructure: StaffCompensationStructure | undefined = currentActive
    ? {
        ...currentActive,
        status: 'Superseded',
        supersededAt: nowIso,
        updatedAt: nowIso,
      }
    : undefined;

  return { newStructure, supersededStructure };
}

function enumerateDatesInRange(startDate: string, endDate: string): string[] {
  const result: string[] = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    return result;
  }
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  let cur = Date.UTC(sy, sm - 1, sd);
  const end = Date.UTC(ey, em - 1, ed);
  let guard = 0;
  while (cur <= end && guard < 62) {
    result.push(new Date(cur).toISOString().slice(0, 10));
    cur += 86400000;
    guard += 1;
  }
  return result;
}

function matchesStaffOperationRecord(
  rec: { staffId?: string; staffName?: string },
  staff: Pick<StaffMember, 'id' | 'uid' | 'name'>
): boolean {
  if (rec.staffId && (rec.staffId === staff.id || (staff.uid && rec.staffId === staff.uid))) {
    return true;
  }
  if (
    rec.staffName &&
    staff.name &&
    rec.staffName.trim().toLowerCase() === staff.name.trim().toLowerCase()
  ) {
    return true;
  }
  return false;
}

export function computeStaffPeriodAttendance(params: {
  staff: Pick<StaffMember, 'id' | 'uid' | 'name'>;
  periodStart: string;
  periodEnd: string;
  dutySchedules: StaffDutySchedule[];
  attendanceRecords: StaffAttendanceRecord[];
  leaveRequests: StaffLeaveRequest[];
  policy: PayrollPolicyConfig;
  referenceTodayIso?: string;
}): PayrollAttendanceSummary {
  const {
    staff,
    periodStart,
    periodEnd,
    dutySchedules,
    attendanceRecords,
    leaveRequests,
    policy,
    referenceTodayIso,
  } = params;

  const calendarDates = enumerateDatesInRange(periodStart, periodEnd);
  const standardWorkingDays = Math.max(1, policy.standardWorkingDaysPerMonth);

  const staffSchedules = dutySchedules.filter(
    (s) =>
      s.status !== 'Cancelled' &&
      matchesStaffOperationRecord(s, staff) &&
      isDateInRange(s.date, periodStart, periodEnd)
  );
  const staffAttendance = attendanceRecords.filter(
    (a) =>
      matchesStaffOperationRecord(a, staff) &&
      isDateInRange(a.date, periodStart, periodEnd)
  );
  const staffApprovedLeaves = leaveRequests.filter(
    (l) =>
      l.status === 'Approved' &&
      matchesStaffOperationRecord(l, staff) &&
      l.startDate <= periodEnd &&
      l.endDate >= periodStart
  );

  const schedulesByDate = new Map<string, StaffDutySchedule[]>();
  for (const s of staffSchedules) {
    const arr = schedulesByDate.get(s.date) || [];
    arr.push(s);
    schedulesByDate.set(s.date, arr);
  }

  const attendanceByDate = new Map<string, StaffAttendanceRecord[]>();
  for (const a of staffAttendance) {
    const arr = attendanceByDate.get(a.date) || [];
    arr.push(a);
    attendanceByDate.set(a.date, arr);
  }

  let presentDays = 0;
  let lateDays = 0;
  let halfDays = 0;
  let paidLeaveDays = 0;
  let unpaidLeaveDays = 0;
  let absentDays = 0;
  let missingAttendanceDays = 0;
  let conflictingAttendanceDays = 0;
  let unverifiedAttendanceDays = 0;
  const exceptionFlags: string[] = [];

  for (const dateStr of calendarDates) {
    const dayAtts = attendanceByDate.get(dateStr) || [];
    const daySchedules = schedulesByDate.get(dateStr) || [];
    const dayLeave = staffApprovedLeaves.find(
      (l) => dateStr >= l.startDate && dateStr <= l.endDate
    );

    if (dayAtts.length > 1) {
      conflictingAttendanceDays += 1;
      exceptionFlags.push(`Duplicate attendance entries on ${dateStr}`);
    }

    const att = dayAtts[0];

    if (
      att &&
      dayLeave &&
      (att.status === 'Present' || att.status === 'Late' || att.status === 'Half Day')
    ) {
      conflictingAttendanceDays += 1;
      exceptionFlags.push(
        `Conflict on ${dateStr}: attendance (${att.status}) overlaps approved ${dayLeave.leaveType} leave`
      );
    }

    if (att) {
      const isMarkedUnverified =
        (att.status === 'Present' || att.status === 'Late') &&
        (!att.checkInTime || !att.checkOutTime);
      const notesFlagged = Boolean(
        att.notes && /\bunverified\b/i.test(att.notes)
      );

      if (isMarkedUnverified || notesFlagged) {
        unverifiedAttendanceDays += 1;
        exceptionFlags.push(
          `Unverified/incomplete attendance on ${dateStr} (pay not auto-deducted)`
        );
      }

      if (att.status === 'Present') {
        presentDays += 1;
      } else if (att.status === 'Late') {
        lateDays += 1;
      } else if (att.status === 'Half Day') {
        halfDays += 1;
      } else if (att.status === 'Absent') {
        absentDays += 1;
      } else if (att.status === 'On Leave') {
        if (dayLeave && policy.unpaidLeaveTypes.includes(dayLeave.leaveType)) {
          unpaidLeaveDays += 1;
        } else {
          paidLeaveDays += 1;
        }
      }
      continue;
    }

    if (dayLeave) {
      if (policy.unpaidLeaveTypes.includes(dayLeave.leaveType)) {
        unpaidLeaveDays += 1;
      } else {
        paidLeaveDays += 1;
      }
      continue;
    }

    if (daySchedules.length > 0) {
      const checkCutoff = referenceTodayIso || periodEnd;
      if (dateStr <= checkCutoff) {
        missingAttendanceDays += 1;
        exceptionFlags.push(`Missing attendance for scheduled shift on ${dateStr}`);
      }
    }
  }

  let payableDays = 0;
  if (staffAttendance.length > 0 || staffSchedules.length > 0) {
    const workedDays =
      presentDays + lateDays + halfDays * policy.halfDayWeight;
    payableDays = Math.min(
      standardWorkingDays,
      Math.max(0, Number((workedDays + paidLeaveDays).toFixed(2)))
    );
  } else {
    exceptionFlags.push(
      'No attendance or duty schedule entries found for period; defaulted to standard working days less unpaid leave'
    );
    payableDays = Math.max(0, standardWorkingDays - unpaidLeaveDays);
  }

  return {
    totalCalendarDays: calendarDates.length,
    standardWorkingDays,
    presentDays,
    lateDays,
    halfDays,
    paidLeaveDays,
    unpaidLeaveDays,
    absentDays,
    missingAttendanceDays,
    conflictingAttendanceDays,
    unverifiedAttendanceDays,
    payableDays,
    exceptionFlags,
    originalAttendanceModified: false,
  };
}

export function createPayrollPeriodDomain(params: {
  actor: AuthUser | null | undefined;
  branchId: string;
  salaryPeriod: string; // YYYY-MM
  periodLabel: string;
  startDate: string;
  endDate: string;
  policy: PayrollPolicyConfig;
  existingPeriods: PayrollPeriodRecord[];
  idempotencyKey?: string;
  nowIso?: string;
}): { period: PayrollPeriodRecord; idempotentHit?: PayrollPeriodRecord } {
  const actorInfo = getActorIdentity(params.actor);
  if (!canViewStaffCompensation(params.actor)) {
    throw new Error('Permission denied: only Admin or Accountant can open payroll periods.');
  }

  if (params.idempotencyKey) {
    const hit = params.existingPeriods.find(
      (p) => p.idempotencyKey && p.idempotencyKey === params.idempotencyKey
    );
    if (hit) return { period: hit, idempotentHit: hit };
  }

  const branchId = resolveRecordBranchId(params.branchId);
  if (!canStaffAccessBranch(params.actor, branchId)) {
    throw new Error(`Access denied: actor is not authorized for branch ${branchId}.`);
  }

  if (!/^\d{4}-\d{2}$/.test(params.salaryPeriod)) {
    throw new Error('Salary period must be in YYYY-MM format.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(params.startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(params.endDate)) {
    throw new Error('Valid period start and end dates (YYYY-MM-DD) are required.');
  }
  if (params.endDate < params.startDate) {
    throw new Error('Payroll period end date cannot precede start date.');
  }

  const duplicate = params.existingPeriods.find(
    (p) =>
      resolveRecordBranchId(p.branchId) === branchId &&
      p.salaryPeriod === params.salaryPeriod &&
      p.status !== 'Closed'
  );
  if (duplicate) {
    throw new Error(
      `An active payroll period (${duplicate.periodCode}) already exists for ${params.salaryPeriod} in branch ${branchId}.`
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const periodCode = buildNextHrCode(
    'PRD',
    params.existingPeriods.map((p) => p.periodCode),
    params.salaryPeriod
  );
  const id = params.idempotencyKey
    ? `prd-${sanitizeDeterministicKey(params.idempotencyKey)}`
    : `prd-${branchId}-${params.salaryPeriod}-${Date.now().toString(36)}`;

  const period: PayrollPeriodRecord = {
    id,
    periodCode,
    branchId,
    periodLabel: params.periodLabel.trim() || params.salaryPeriod,
    salaryPeriod: params.salaryPeriod,
    startDate: params.startDate,
    endDate: params.endDate,
    policyId: params.policy.id,
    standardWorkingDays: params.policy.standardWorkingDaysPerMonth,
    status: 'Open',
    createdByUid: actorInfo.uid,
    createdByName: actorInfo.name,
    createdAt: nowIso,
    updatedAt: nowIso,
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
  };

  return { period };
}

function buildPayrollCalculationFromStructure(params: {
  structure: StaffCompensationStructure;
  attendanceSummary: PayrollAttendanceSummary;
  manualAdjustmentDeltaPaise?: number;
}): {
  earningsBreakdown: PayrollLineBreakdownItem[];
  deductionsBreakdown: PayrollLineBreakdownItem[];
  baseEarningsPaise: number;
  proRatedEarningsPaise: number;
  bonusAndIncentivePaise: number;
  grossEarningsPaise: number;
  authorizedDeductionsPaise: number;
  unpaidLeaveDeductionPaise: number;
  manualAdjustmentDeltaPaise: number;
  totalDeductionsPaise: number;
  netPayablePaise: number;
} {
  const { structure, attendanceSummary } = params;
  const manualDelta = Math.round(Number(params.manualAdjustmentDeltaPaise || 0));

  const fixedComponents = structure.components.filter(
    (c) =>
      c.category === 'Basic' ||
      c.category === 'Allowance' ||
      c.category === 'Other Authorized'
  );
  const variableComponents = structure.components.filter(
    (c) => c.category === 'Incentive' || c.category === 'Bonus'
  );
  const deductionComponents = structure.components.filter(
    (c) => c.category === 'Deduction'
  );

  const baseEarningsPaise = fixedComponents.reduce((sum, c) => sum + c.amountPaise, 0);
  const ratio =
    attendanceSummary.standardWorkingDays > 0
      ? Math.min(1, attendanceSummary.payableDays / attendanceSummary.standardWorkingDays)
      : 1;

  const earningsBreakdown: PayrollLineBreakdownItem[] = [];
  let proRatedEarningsPaise = 0;

  for (const item of fixedComponents) {
    const proRatedItem = Math.round(item.amountPaise * ratio);
    proRatedEarningsPaise += proRatedItem;
    earningsBreakdown.push({
      label: item.label,
      category: item.category,
      amountPaise: proRatedItem,
    });
  }

  let bonusAndIncentivePaise = 0;
  for (const item of variableComponents) {
    bonusAndIncentivePaise += item.amountPaise;
    earningsBreakdown.push({
      label: item.label,
      category: item.category,
      amountPaise: item.amountPaise,
    });
  }

  if (manualDelta > 0) {
    earningsBreakdown.push({
      label: 'Authorized Payroll Credit',
      category: 'Other Authorized',
      amountPaise: manualDelta,
    });
  }

  const deductionsBreakdown: PayrollLineBreakdownItem[] = deductionComponents.map((d) => ({
    label: d.label,
    category: 'Deduction',
    amountPaise: d.amountPaise,
  }));

  let authorizedDeductionsPaise = deductionComponents.reduce(
    (sum, d) => sum + d.amountPaise,
    0
  );
  if (manualDelta < 0) {
    const absDebit = Math.abs(manualDelta);
    authorizedDeductionsPaise += absDebit;
    deductionsBreakdown.push({
      label: 'Authorized Payroll Deduction Adjustment',
      category: 'Deduction',
      amountPaise: absDebit,
    });
  }

  const unpaidLeaveDaysEffective = Math.min(
    attendanceSummary.standardWorkingDays,
    attendanceSummary.unpaidLeaveDays
  );
  const unpaidLeaveDeductionPaise =
    attendanceSummary.standardWorkingDays > 0
      ? Math.round(
          (baseEarningsPaise * unpaidLeaveDaysEffective) /
            attendanceSummary.standardWorkingDays
        )
      : 0;

  const grossEarningsPaise =
    proRatedEarningsPaise + bonusAndIncentivePaise + Math.max(0, manualDelta);
  const totalDeductionsPaise = authorizedDeductionsPaise;
  const netPayablePaise = Math.max(0, grossEarningsPaise - totalDeductionsPaise);

  return {
    earningsBreakdown,
    deductionsBreakdown,
    baseEarningsPaise,
    proRatedEarningsPaise,
    bonusAndIncentivePaise,
    grossEarningsPaise,
    authorizedDeductionsPaise,
    unpaidLeaveDeductionPaise,
    manualAdjustmentDeltaPaise: manualDelta,
    totalDeductionsPaise,
    netPayablePaise,
  };
}

export function generatePayrollRunForEmployee(params: {
  actor: AuthUser | null | undefined;
  period: PayrollPeriodRecord;
  staff: StaffMember;
  compensationStructures: StaffCompensationStructure[];
  dutySchedules: StaffDutySchedule[];
  attendanceRecords: StaffAttendanceRecord[];
  leaveRequests: StaffLeaveRequest[];
  policy: PayrollPolicyConfig;
  existingRuns: PayrollRunRecord[];
  manualAdjustmentDeltaPaise?: number;
  referenceTodayIso?: string;
  idempotencyKey?: string;
  nowIso?: string;
}): { run: PayrollRunRecord; idempotentHit?: PayrollRunRecord } {
  const actorInfo = getActorIdentity(params.actor);
  if (!canViewStaffCompensation(params.actor)) {
    throw new Error('Permission denied: only Admin or Accountant can generate payroll runs.');
  }

  if (params.idempotencyKey) {
    const hit = params.existingRuns.find(
      (r) => r.idempotencyKey && r.idempotencyKey === params.idempotencyKey
    );
    if (hit) return { run: hit, idempotentHit: hit };
  }

  const branchId = resolveRecordBranchId(params.period.branchId);
  if (!canStaffAccessBranch(params.actor, branchId)) {
    throw new Error(`Access denied: actor is not authorized for branch ${branchId}.`);
  }
  if (resolveRecordBranchId(params.staff.branchId) !== branchId) {
    throw new Error(
      `Staff member ${params.staff.name} does not belong to payroll period branch ${branchId}.`
    );
  }
  if (params.period.status === 'Closed') {
    throw new Error(`Payroll period ${params.period.periodCode} is closed.`);
  }
  if (params.staff.employmentStatus !== 'Active') {
    throw new Error(
      `Cannot generate payroll run for ${params.staff.name}: employment status is "${params.staff.employmentStatus}".`
    );
  }

  const duplicateRun = params.existingRuns.find(
    (r) =>
      r.staffId === params.staff.id &&
      r.periodId === params.period.id &&
      r.status !== 'Cancelled'
  );
  if (duplicateRun) {
    throw new Error(
      `Duplicate payroll run prevented: ${params.staff.name} already has active run ${duplicateRun.payrollRunCode} for ${params.period.periodCode}.`
    );
  }

  const activeStructure = params.compensationStructures
    .filter((c) => c.staffId === params.staff.id && c.status === 'Active')
    .sort((a, b) => b.versionNumber - a.versionNumber)[0];

  if (!activeStructure) {
    throw new Error(
      `No Active compensation structure configured for ${params.staff.name} (${params.staff.employeeId}).`
    );
  }

  const attendanceSummary = computeStaffPeriodAttendance({
    staff: params.staff,
    periodStart: params.period.startDate,
    periodEnd: params.period.endDate,
    dutySchedules: params.dutySchedules,
    attendanceRecords: params.attendanceRecords,
    leaveRequests: params.leaveRequests,
    policy: params.policy,
    referenceTodayIso: params.referenceTodayIso,
  });

  const calc = buildPayrollCalculationFromStructure({
    structure: activeStructure,
    attendanceSummary,
    manualAdjustmentDeltaPaise: params.manualAdjustmentDeltaPaise,
  });

  const nowIso = params.nowIso || new Date().toISOString();
  const payrollRunCode = buildNextHrCode(
    'PAYRUN',
    params.existingRuns.map((r) => r.payrollRunCode),
    params.period.salaryPeriod.slice(0, 4)
  );
  const runId = params.idempotencyKey
    ? `payrun-${sanitizeDeterministicKey(params.idempotencyKey)}`
    : `payrun-${params.period.salaryPeriod}-${params.staff.id}-${Date.now().toString(36)}`;

  const historyEntry: PayrollApprovalHistoryEntry = {
    id: `pah-${runId}-1`,
    timestamp: nowIso,
    actorUid: actorInfo.uid,
    actorName: actorInfo.name,
    actorRole: actorInfo.role,
    action: 'Created',
    remarks: `Draft payroll run generated from ${activeStructure.structureCode} (v${activeStructure.versionNumber}) with ${attendanceSummary.payableDays}/${attendanceSummary.standardWorkingDays} payable days.`,
    nextStatus: 'Draft',
  };

  const run: PayrollRunRecord = {
    id: runId,
    payrollRunCode,
    periodId: params.period.id,
    periodCode: params.period.periodCode,
    salaryPeriod: params.period.salaryPeriod,
    branchId,
    staffId: params.staff.id,
    ...(params.staff.uid ? { staffUid: params.staff.uid } : {}),
    employeeId: params.staff.employeeId,
    staffName: params.staff.name,
    staffRole: params.staff.role,
    department: params.staff.department,
    designation: params.staff.designation,
    employmentCategory:
      params.staff.employmentCategory || activeStructure.employmentCategory,
    compensationStructureId: activeStructure.id,
    compensationVersion: activeStructure.versionNumber,
    attendanceSummary,
    ...calc,
    paidAmountPaise: 0,
    remainingPayablePaise: calc.netPayablePaise,
    status: 'Draft',
    immutableApproved: false,
    preparedByUid: actorInfo.uid,
    preparedByName: actorInfo.name,
    approvalHistory: [historyEntry],
    linkedSalaryPaymentIds: [],
    noStatutoryTaxClaimNotice: true,
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return { run };
}

export function recalculateDraftPayrollRun(params: {
  actor: AuthUser | null | undefined;
  run: PayrollRunRecord;
  period: PayrollPeriodRecord;
  staff: StaffMember;
  compensationStructures: StaffCompensationStructure[];
  dutySchedules: StaffDutySchedule[];
  attendanceRecords: StaffAttendanceRecord[];
  leaveRequests: StaffLeaveRequest[];
  policy: PayrollPolicyConfig;
  manualAdjustmentDeltaPaise?: number;
  referenceTodayIso?: string;
  nowIso?: string;
}): PayrollRunRecord {
  const actorInfo = getActorIdentity(params.actor);
  if (!canViewStaffCompensation(params.actor)) {
    throw new Error('Permission denied: only Admin or Accountant can recalculate payroll runs.');
  }
  const { run } = params;
  if (
    run.immutableApproved ||
    run.status === 'Approved' ||
    run.status === 'Paid' ||
    run.status === 'Cancelled'
  ) {
    throw new Error(
      `Payroll run ${run.payrollRunCode} is ${run.status} and frozen; original approved calculations cannot be modified.`
    );
  }
  if (!canStaffAccessBranch(params.actor, resolveRecordBranchId(run.branchId))) {
    throw new Error(`Access denied: actor is not authorized for branch ${run.branchId}.`);
  }

  const activeStructure = params.compensationStructures
    .filter((c) => c.staffId === params.staff.id && c.status === 'Active')
    .sort((a, b) => b.versionNumber - a.versionNumber)[0];
  if (!activeStructure) {
    throw new Error(`No Active compensation structure found for ${params.staff.name}.`);
  }

  const attendanceSummary = computeStaffPeriodAttendance({
    staff: params.staff,
    periodStart: params.period.startDate,
    periodEnd: params.period.endDate,
    dutySchedules: params.dutySchedules,
    attendanceRecords: params.attendanceRecords,
    leaveRequests: params.leaveRequests,
    policy: params.policy,
    referenceTodayIso: params.referenceTodayIso,
  });

  const calc = buildPayrollCalculationFromStructure({
    structure: activeStructure,
    attendanceSummary,
    manualAdjustmentDeltaPaise:
      params.manualAdjustmentDeltaPaise !== undefined
        ? params.manualAdjustmentDeltaPaise
        : run.manualAdjustmentDeltaPaise,
  });

  const nowIso = params.nowIso || new Date().toISOString();
  const historyEntry: PayrollApprovalHistoryEntry = {
    id: `pah-${run.id}-${run.approvalHistory.length + 1}`,
    timestamp: nowIso,
    actorUid: actorInfo.uid,
    actorName: actorInfo.name,
    actorRole: actorInfo.role,
    action: 'Recalculated',
    remarks: `Draft recalculated (${attendanceSummary.payableDays}/${attendanceSummary.standardWorkingDays} payable days).`,
    previousStatus: run.status,
    nextStatus: 'Draft',
  };

  return {
    ...run,
    compensationStructureId: activeStructure.id,
    compensationVersion: activeStructure.versionNumber,
    attendanceSummary,
    ...calc,
    paidAmountPaise: 0,
    remainingPayablePaise: calc.netPayablePaise,
    status: 'Draft',
    approvalHistory: [...run.approvalHistory, historyEntry],
    updatedAt: nowIso,
  };
}

export function submitPayrollRunForReview(params: {
  actor: AuthUser | null | undefined;
  run: PayrollRunRecord;
  remarks?: string;
  nowIso?: string;
}): PayrollRunRecord {
  const actorInfo = getActorIdentity(params.actor);
  if (!canViewStaffCompensation(params.actor)) {
    throw new Error('Permission denied: only Admin or Accountant can submit payroll runs.');
  }
  const { run } = params;
  if (!canStaffAccessBranch(params.actor, resolveRecordBranchId(run.branchId))) {
    throw new Error(`Access denied: actor is not authorized for branch ${run.branchId}.`);
  }
  if (run.immutableApproved || run.status !== 'Draft') {
    throw new Error(
      `Only Draft payroll runs can be submitted for review (current status: ${run.status}).`
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const remarks = params.remarks?.trim() || 'Submitted for independent payroll verification and approval.';
  assertZeroPiiLeakInHrNotes(remarks, 'Submission remarks');

  const historyEntry: PayrollApprovalHistoryEntry = {
    id: `pah-${run.id}-${run.approvalHistory.length + 1}`,
    timestamp: nowIso,
    actorUid: actorInfo.uid,
    actorName: actorInfo.name,
    actorRole: actorInfo.role,
    action: 'Submitted for Review',
    remarks,
    previousStatus: run.status,
    nextStatus: 'Under Review',
  };

  return {
    ...run,
    status: 'Under Review',
    submittedByUid: actorInfo.uid,
    submittedByName: actorInfo.name,
    submittedAt: nowIso,
    approvalHistory: [...run.approvalHistory, historyEntry],
    updatedAt: nowIso,
  };
}

export function reviewOrApprovePayrollRun(params: {
  actor: AuthUser | null | undefined;
  run: PayrollRunRecord;
  decision: 'Approve' | 'Return';
  remarks: string;
  nowIso?: string;
}): PayrollRunRecord {
  const actorInfo = getActorIdentity(params.actor);
  if (!canViewStaffCompensation(params.actor)) {
    throw new Error('Permission denied: only Admin or Accountant can review payroll runs.');
  }

  const { run, decision } = params;
  if (!canStaffAccessBranch(params.actor, resolveRecordBranchId(run.branchId))) {
    throw new Error(`Access denied: actor is not authorized for branch ${run.branchId}.`);
  }

  if (run.immutableApproved || run.status === 'Approved' || run.status === 'Paid') {
    throw new Error(`Payroll run ${run.payrollRunCode} is already ${run.status} and locked.`);
  }
  if (run.status === 'Cancelled') {
    throw new Error(`Cancelled payroll run ${run.payrollRunCode} cannot be reviewed.`);
  }

  const cleanRemarks = params.remarks.trim();
  if (cleanRemarks.length < 4) {
    throw new Error('Review remarks (minimum 4 characters) are required.');
  }
  assertZeroPiiLeakInHrNotes(cleanRemarks, 'Review remarks');

  // Separation of duties: an employee may never review or approve their own payroll run
  if (run.staffUid && actorInfo.uid === run.staffUid) {
    throw new Error(
      'Separation of duties violation: employees cannot review or approve their own salary payroll run.'
    );
  }
  if (params.actor?.staffId && params.actor.staffId === run.staffId) {
    throw new Error(
      'Separation of duties violation: employees cannot review or approve their own salary payroll run.'
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();

  if (decision === 'Return') {
    if (run.status !== 'Under Review') {
      throw new Error('Only payroll runs Under Review can be returned for revision.');
    }
    const historyEntry: PayrollApprovalHistoryEntry = {
      id: `pah-${run.id}-${run.approvalHistory.length + 1}`,
      timestamp: nowIso,
      actorUid: actorInfo.uid,
      actorName: actorInfo.name,
      actorRole: actorInfo.role,
      action: 'Returned for Revision',
      remarks: cleanRemarks,
      previousStatus: run.status,
      nextStatus: 'Draft',
    };
    return {
      ...run,
      status: 'Draft',
      approvalHistory: [...run.approvalHistory, historyEntry],
      updatedAt: nowIso,
    };
  }

  // Approve branch
  if (run.status !== 'Under Review') {
    throw new Error(
      `Payroll run ${run.payrollRunCode} must be Submitted for Review before approval.`
    );
  }
  if (run.submittedByUid && actorInfo.uid === run.submittedByUid) {
    throw new Error(
      'Separation of duties violation: the payroll approver cannot be the same user who submitted the run.'
    );
  }

  const historyEntry: PayrollApprovalHistoryEntry = {
    id: `pah-${run.id}-${run.approvalHistory.length + 1}`,
    timestamp: nowIso,
    actorUid: actorInfo.uid,
    actorName: actorInfo.name,
    actorRole: actorInfo.role,
    action: 'Approved',
    remarks: cleanRemarks,
    previousStatus: run.status,
    nextStatus: 'Approved',
  };

  return {
    ...run,
    status: 'Approved',
    immutableApproved: true,
    approvedByUid: actorInfo.uid,
    approvedByName: actorInfo.name,
    approvedAt: nowIso,
    approvalRemarks: cleanRemarks,
    paidAmountPaise: 0,
    remainingPayablePaise: run.netPayablePaise,
    approvalHistory: [...run.approvalHistory, historyEntry],
    updatedAt: nowIso,
  };
}

export function cancelPayrollRunDomain(params: {
  actor: AuthUser | null | undefined;
  run: PayrollRunRecord;
  reason: string;
  nowIso?: string;
}): PayrollRunRecord {
  const actorInfo = getActorIdentity(params.actor);
  if (!canViewStaffCompensation(params.actor)) {
    throw new Error('Permission denied: only Admin or Accountant can cancel payroll runs.');
  }
  const { run } = params;
  if (!canStaffAccessBranch(params.actor, resolveRecordBranchId(run.branchId))) {
    throw new Error(`Access denied: actor is not authorized for branch ${run.branchId}.`);
  }
  if (run.immutableApproved || run.status === 'Approved' || run.status === 'Paid') {
    throw new Error(
      `Approved or Paid payroll run ${run.payrollRunCode} cannot be cancelled; record an append-only correction instead.`
    );
  }
  if (run.status === 'Cancelled') {
    throw new Error(`Payroll run ${run.payrollRunCode} is already cancelled.`);
  }
  const cleanReason = params.reason.trim();
  if (cleanReason.length < 4) {
    throw new Error('Cancellation reason (minimum 4 characters) is required.');
  }
  assertZeroPiiLeakInHrNotes(cleanReason, 'Cancellation reason');

  const nowIso = params.nowIso || new Date().toISOString();
  const historyEntry: PayrollApprovalHistoryEntry = {
    id: `pah-${run.id}-${run.approvalHistory.length + 1}`,
    timestamp: nowIso,
    actorUid: actorInfo.uid,
    actorName: actorInfo.name,
    actorRole: actorInfo.role,
    action: 'Cancelled',
    remarks: cleanReason,
    previousStatus: run.status,
    nextStatus: 'Cancelled',
  };

  return {
    ...run,
    status: 'Cancelled',
    cancelledByUid: actorInfo.uid,
    cancelledByName: actorInfo.name,
    cancelledAt: nowIso,
    cancellationReason: cleanReason,
    approvalHistory: [...run.approvalHistory, historyEntry],
    updatedAt: nowIso,
  };
}

export function createPayrollCorrectionDomain(params: {
  actor: AuthUser | null | undefined;
  run: PayrollRunRecord;
  correctionType: PayrollCorrectionType;
  deltaPaise: number;
  reason: string;
  requestedByUid?: string;
  requestedByName?: string;
  existingCorrections: PayrollCorrectionRecord[];
  idempotencyKey?: string;
  nowIso?: string;
}): {
  correction: PayrollCorrectionRecord;
  updatedRun: PayrollRunRecord;
  idempotentHit?: PayrollCorrectionRecord;
} {
  const actorInfo = getActorIdentity(params.actor);
  if (!canViewStaffCompensation(params.actor)) {
    throw new Error('Permission denied: only Admin or Accountant can record payroll corrections.');
  }

  if (params.idempotencyKey) {
    const hit = params.existingCorrections.find(
      (c) => c.idempotencyKey && c.idempotencyKey === params.idempotencyKey
    );
    if (hit) {
      return { correction: hit, updatedRun: params.run, idempotentHit: hit };
    }
  }

  const { run } = params;
  if (!canStaffAccessBranch(params.actor, resolveRecordBranchId(run.branchId))) {
    throw new Error(`Access denied: actor is not authorized for branch ${run.branchId}.`);
  }

  if (!run.immutableApproved || (run.status !== 'Approved' && run.status !== 'Paid')) {
    throw new Error(
      `Append-only corrections apply only to frozen Approved or Paid payroll runs (current status: ${run.status}).`
    );
  }

  if (
    (run.staffUid && actorInfo.uid === run.staffUid) ||
    (params.actor?.staffId && params.actor.staffId === run.staffId)
  ) {
    throw new Error(
      'Separation of duties violation: employees cannot authorize corrections on their own payroll run.'
    );
  }

  const reqUid = params.requestedByUid?.trim() || run.preparedByUid;
  const reqName = params.requestedByName?.trim() || run.preparedByName;
  if (reqUid === actorInfo.uid) {
    throw new Error(
      'Separation of duties violation: correction approver cannot be the same user as requester.'
    );
  }

  const cleanReason = params.reason.trim();
  if (cleanReason.length < 10) {
    throw new Error('Detailed correction reason (minimum 10 characters) is required.');
  }
  assertZeroPiiLeakInHrNotes(cleanReason, 'Payroll correction reason');

  const delta = Math.round(Number(params.deltaPaise));
  if (!Number.isFinite(delta)) {
    throw new Error('Correction delta must be a finite integer paise amount.');
  }
  if (params.correctionType !== 'Attendance Re-sync Note' && delta === 0) {
    throw new Error('Monetary payroll correction delta cannot be zero.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const correctionCode = buildNextHrCode(
    'PRC',
    params.existingCorrections.map((c) => c.correctionCode),
    nowIso.slice(0, 4)
  );
  const correctionId = params.idempotencyKey
    ? `prc-${sanitizeDeterministicKey(params.idempotencyKey)}`
    : `prc-${run.id}-${Date.now().toString(36)}`;

  const correction: PayrollCorrectionRecord = {
    id: correctionId,
    correctionCode,
    payrollRunId: run.id,
    payrollRunCode: run.payrollRunCode,
    periodId: run.periodId,
    branchId: resolveRecordBranchId(run.branchId),
    staffId: run.staffId,
    employeeId: run.employeeId,
    staffName: run.staffName,
    correctionType: params.correctionType,
    deltaPaise: delta,
    reason: cleanReason,
    preservesApprovedSnapshotNotice: true,
    requestedByUid: reqUid,
    requestedByName: reqName,
    approvedByUid: actorInfo.uid,
    approvedByName: actorInfo.name,
    createdAt: nowIso,
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
  };

  // Preserve original frozen approved monetary totals untouched; record audit event in history
  const historyEntry: PayrollApprovalHistoryEntry = {
    id: `pah-${run.id}-${run.approvalHistory.length + 1}`,
    timestamp: nowIso,
    actorUid: actorInfo.uid,
    actorName: actorInfo.name,
    actorRole: actorInfo.role,
    action: 'Correction Added',
    remarks: `[${correctionCode}] ${params.correctionType} (${fromPaise(delta).toFixed(2)} INR): ${cleanReason}`,
    previousStatus: run.status,
    nextStatus: run.status,
  };

  const updatedRun: PayrollRunRecord = {
    ...run,
    approvalHistory: [...run.approvalHistory, historyEntry],
    updatedAt: nowIso,
  };

  return { correction, updatedRun };
}

export function buildPayslipDocumentBytes(payslip: {
  payslipCode: string;
  payrollRunCode: string;
  salaryPeriod: string;
  employeeId: string;
  staffName: string;
  grossEarningsPaise: number;
  totalDeductionsPaise: number;
  netPayablePaise: number;
  paidAmountPaise: number;
}): Uint8Array {
  const summaryLabel = [
    `SmartCare Clinic Private Payslip ${payslip.payslipCode}`,
    `Run:${payslip.payrollRunCode}`,
    `Period:${payslip.salaryPeriod}`,
    `Emp:${payslip.employeeId}`,
    `Name:${payslip.staffName}`,
    `Gross:${payslip.grossEarningsPaise}p`,
    `Ded:${payslip.totalDeductionsPaise}p`,
    `Net:${payslip.netPayablePaise}p`,
    `Paid:${payslip.paidAmountPaise}p`,
    `UnsignedSystemRecord`,
  ].join(' | ');
  return buildDemoSamplePdfBytes(summaryLabel);
}

export async function generateEmployeePayslipDomain(params: {
  actor: AuthUser | null | undefined;
  run: PayrollRunRecord;
  staff?: StaffMember;
  existingPayslips: EmployeePayslipRecord[];
  storageProvider?: 'cloudflare_r2_presigned' | 'demo_memory_only';
  idempotencyKey?: string;
  nowIso?: string;
}): Promise<{
  payslip: EmployeePayslipRecord;
  updatedRun: PayrollRunRecord;
  pdfBytes: Uint8Array;
  idempotentHit?: EmployeePayslipRecord;
}> {
  const actorInfo = getActorIdentity(params.actor);
  if (!canViewStaffCompensation(params.actor)) {
    throw new Error('Permission denied: only Admin or Accountant can generate payslips.');
  }

  if (params.idempotencyKey) {
    const hit = params.existingPayslips.find(
      (p) => p.idempotencyKey && p.idempotencyKey === params.idempotencyKey
    );
    if (hit) {
      return {
        payslip: hit,
        updatedRun: params.run,
        pdfBytes: buildPayslipDocumentBytes(hit),
        idempotentHit: hit,
      };
    }
  }

  const { run, staff } = params;
  const branchId = resolveRecordBranchId(run.branchId);
  if (!canStaffAccessBranch(params.actor, branchId)) {
    throw new Error(`Access denied: actor is not authorized for branch ${branchId}.`);
  }

  if (run.status !== 'Approved' && run.status !== 'Paid') {
    throw new Error(
      `Payslips can only be generated for Approved or Paid payroll runs (current status: ${run.status}).`
    );
  }

  const existingForRun = params.existingPayslips.find(
    (p) => p.payrollRunId === run.id
  );
  if (existingForRun) {
    throw new Error(
      `A private payslip (${existingForRun.payslipCode}) has already been generated for ${run.payrollRunCode}.`
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const payslipCode = buildNextHrCode(
    'PSL',
    params.existingPayslips.map((p) => p.payslipCode),
    nowIso.slice(0, 4)
  );
  const payslipId = params.idempotencyKey
    ? `psl-${sanitizeDeterministicKey(params.idempotencyKey)}`
    : `psl-${run.salaryPeriod}-${run.staffId}-${Date.now().toString(36)}`;

  const employeeUid = run.staffUid || staff?.uid || '';
  const paymentStatus: EmployeePayslipRecord['paymentStatus'] =
    run.paidAmountPaise >= run.netPayablePaise && run.netPayablePaise > 0
      ? 'Paid'
      : run.paidAmountPaise > 0
        ? 'Partially Paid'
        : 'Unpaid';

  const safeClinic = 'smartcare-clinic-eabc0';
  const safeStaff = run.staffId.replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanFilename = sanitizeDocumentFilename(
    `payslip_${run.salaryPeriod}_${run.employeeId}.pdf`
  );
  const storageObjectKey = `clinics/${safeClinic}/hr/payslips/${safeStaff}/${payslipId}_${cleanFilename}`;

  const pdfBytes = buildPayslipDocumentBytes({
    payslipCode,
    payrollRunCode: run.payrollRunCode,
    salaryPeriod: run.salaryPeriod,
    employeeId: run.employeeId,
    staffName: run.staffName,
    grossEarningsPaise: run.grossEarningsPaise,
    totalDeductionsPaise: run.totalDeductionsPaise,
    netPayablePaise: run.netPayablePaise,
    paidAmountPaise: run.paidAmountPaise,
  });
  const sha256Checksum = await computeBinarySha256Hex(pdfBytes);

  const payslip: EmployeePayslipRecord = {
    id: payslipId,
    payslipCode,
    payrollRunId: run.id,
    payrollRunCode: run.payrollRunCode,
    periodId: run.periodId,
    salaryPeriod: run.salaryPeriod,
    branchId,
    staffId: run.staffId,
    employeeUid,
    employeeId: run.employeeId,
    staffName: run.staffName,
    department: run.department,
    designation: run.designation,
    earningsBreakdown: [...run.earningsBreakdown],
    deductionsBreakdown: [...run.deductionsBreakdown],
    grossEarningsPaise: run.grossEarningsPaise,
    totalDeductionsPaise: run.totalDeductionsPaise,
    netPayablePaise: run.netPayablePaise,
    paidAmountPaise: run.paidAmountPaise,
    paymentStatus,
    storageObjectKey,
    storageProvider: params.storageProvider || 'demo_memory_only',
    sha256Checksum,
    digitalSignatureClaimed: false,
    generatedByUid: actorInfo.uid,
    generatedByName: actorInfo.name,
    generatedAt: nowIso,
    updatedAt: nowIso,
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
  };

  const updatedRun: PayrollRunRecord = {
    ...run,
    payslipId: payslip.id,
    updatedAt: nowIso,
  };

  return { payslip, updatedRun, pdfBytes };
}

export function canActorAccessPayslip(
  actor: AuthUser | null | undefined,
  payslip: Pick<EmployeePayslipRecord, 'branchId' | 'employeeUid' | 'staffId'>
): boolean {
  if (!actor || !actor.role) return false;
  if (actor.role === 'Admin' || actor.role === 'Accountant') {
    return canStaffAccessBranch(actor, resolveRecordBranchId(payslip.branchId));
  }
  const actorUid = actor.uid || actor.id;
  if (payslip.employeeUid && actorUid && payslip.employeeUid === actorUid) {
    return true;
  }
  return false;
}

export function filterPayslipsForActor(
  payslips: EmployeePayslipRecord[],
  actor: AuthUser | null | undefined,
  branchId?: string
): EmployeePayslipRecord[] {
  if (!actor) return [];
  return payslips.filter((p) => {
    if (!canActorAccessPayslip(actor, p)) return false;
    if (
      canViewStaffCompensation(actor) &&
      branchId &&
      branchId !== 'all' &&
      resolveRecordBranchId(p.branchId) !== branchId
    ) {
      return false;
    }
    return true;
  });
}

export function recordPayrollPaymentDomain(params: {
  actor: AuthUser | null | undefined;
  run: PayrollRunRecord;
  amountPaise: number;
  paymentDate: string;
  paymentMethod: SalaryPayment['paymentMethod'];
  paymentRef: string;
  notes?: string;
  existingSalaryPayments: SalaryPayment[];
  payslip?: EmployeePayslipRecord;
  idempotencyKey?: string;
  nowIso?: string;
}): {
  salaryPayment: SalaryPayment;
  updatedRun: PayrollRunRecord;
  updatedPayslip?: EmployeePayslipRecord;
  idempotentHit?: SalaryPayment;
} {
  const actorInfo = getActorIdentity(params.actor);
  if (!canViewStaffCompensation(params.actor)) {
    throw new Error('Permission denied: only Admin or Accountant can record salary payments.');
  }

  if (params.idempotencyKey) {
    const idemHit = params.existingSalaryPayments.find(
      (sp) => sp.idempotencyKey && sp.idempotencyKey === params.idempotencyKey
    );
    if (idemHit) {
      return {
        salaryPayment: idemHit,
        updatedRun: params.run,
        updatedPayslip: params.payslip,
        idempotentHit: idemHit,
      };
    }
  }

  const { run } = params;
  const branchId = resolveRecordBranchId(run.branchId);
  if (!canStaffAccessBranch(params.actor, branchId)) {
    throw new Error(`Access denied: actor is not authorized for branch ${branchId}.`);
  }

  if (!run.immutableApproved || run.status !== 'Approved') {
    if (run.status === 'Paid' || run.remainingPayablePaise <= 0) {
      throw new Error(`Payroll run ${run.payrollRunCode} has already been paid in full.`);
    }
    throw new Error(
      `Only Approved payroll runs can be paid (current status: ${run.status}).`
    );
  }

  const payPaise = Math.round(Number(params.amountPaise));
  if (!Number.isFinite(payPaise) || payPaise <= 0) {
    throw new Error('Salary payment amount must be greater than zero.');
  }

  if (payPaise > run.remainingPayablePaise) {
    throw new Error(
      `Overpayment prevented: entered ${fromPaise(payPaise).toFixed(2)} INR exceeds remaining payable ${fromPaise(run.remainingPayablePaise).toFixed(2)} INR.`
    );
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(params.paymentDate)) {
    throw new Error('Valid payment date (YYYY-MM-DD) is required.');
  }

  const cleanRef = params.paymentRef.trim();
  if (cleanRef.length < 3) {
    throw new Error('Manual payment confirmation reference (minimum 3 characters) is required.');
  }
  assertZeroPiiLeakInHrNotes(params.notes, 'Salary payment notes');

  const duplicatePayment = params.existingSalaryPayments.find((sp) => {
    const existingPaise =
      typeof sp.amountPaise === 'number' ? sp.amountPaise : toPaise(sp.netAmount);
    return (
      sp.paymentStatus === 'Paid' &&
      (sp.payrollRunId === run.id || sp.staffId === run.staffId) &&
      sp.salaryPeriod === run.salaryPeriod &&
      sp.paymentDate === params.paymentDate &&
      sp.paymentRef.trim().toLowerCase() === cleanRef.toLowerCase() &&
      existingPaise === payPaise
    );
  });
  if (duplicatePayment) {
    throw new Error(
      `Duplicate salary payment prevented: matching reference ${cleanRef} on ${params.paymentDate} already recorded (${duplicatePayment.paymentId}).`
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nextPaidPaise = run.paidAmountPaise + payPaise;
  const nextRemainingPaise = Math.max(0, run.netPayablePaise - nextPaidPaise);
  const nextRunStatus = nextRemainingPaise === 0 ? 'Paid' : 'Approved';

  const id = params.idempotencyKey
    ? buildDeterministicPharmacyDocId(params.idempotencyKey, 'pay').replace(
        /^pay-/,
        'sal-'
      )
    : `sal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const existingNum = params.existingSalaryPayments.length + 1;
  const paymentCode = `SAL-${run.salaryPeriod.replace('-', '')}-${String(existingNum).padStart(3, '0')}`;

  const salaryPayment: SalaryPayment = {
    id,
    paymentId: paymentCode,
    staffId: run.staffId,
    staffName: run.staffName,
    staffRole: run.staffRole,
    salaryPeriod: run.salaryPeriod,
    grossAmount: fromPaise(run.grossEarningsPaise),
    deductions: fromPaise(run.totalDeductionsPaise),
    netAmount: fromPaise(payPaise),
    paymentDate: params.paymentDate,
    paymentMethod: params.paymentMethod,
    paymentRef: cleanRef,
    paymentStatus: 'Paid',
    recordedBy: actorInfo.name,
    notes:
      params.notes?.trim() ||
      `Manual salary payout confirmation for ${run.payrollRunCode}`,
    verificationStatus: 'Recorded',
    createdAt: nowIso,
    branchId,
    payrollRunId: run.id,
    payrollRunCode: run.payrollRunCode,
    ...(run.payslipId ? { payslipId: run.payslipId } : {}),
    amountPaise: payPaise,
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
  };

  const historyEntry: PayrollApprovalHistoryEntry = {
    id: `pah-${run.id}-${run.approvalHistory.length + 1}`,
    timestamp: nowIso,
    actorUid: actorInfo.uid,
    actorName: actorInfo.name,
    actorRole: actorInfo.role,
    action: 'Payment Recorded',
    remarks: `Manual payout ${paymentCode} (${params.paymentMethod} Ref: ${cleanRef}) of ${fromPaise(payPaise).toFixed(2)} INR recorded. Remaining: ${fromPaise(nextRemainingPaise).toFixed(2)} INR.`,
    previousStatus: run.status,
    nextStatus: nextRunStatus,
  };

  const updatedRun: PayrollRunRecord = {
    ...run,
    paidAmountPaise: nextPaidPaise,
    remainingPayablePaise: nextRemainingPaise,
    status: nextRunStatus,
    linkedSalaryPaymentIds: Array.from(
      new Set([...(run.linkedSalaryPaymentIds || []), salaryPayment.id])
    ),
    approvalHistory: [...run.approvalHistory, historyEntry],
    updatedAt: nowIso,
  };

  const updatedPayslip: EmployeePayslipRecord | undefined = params.payslip
    ? {
        ...params.payslip,
        paidAmountPaise: nextPaidPaise,
        paymentStatus: nextRemainingPaise === 0 ? 'Paid' : 'Partially Paid',
        updatedAt: nowIso,
      }
    : undefined;

  return { salaryPayment, updatedRun, updatedPayslip };
}

export function computeHrPayrollDashboardMetrics(params: {
  actor?: AuthUser | null;
  branchId?: string;
  staff: StaffMember[];
  compensationStructures: StaffCompensationStructure[];
  payrollPeriods: PayrollPeriodRecord[];
  payrollRuns: PayrollRunRecord[];
  leaveRequests: StaffLeaveRequest[];
}): HrPayrollDashboardSummary {
  if (params.actor && !canViewHrDashboard(params.actor)) {
    throw new Error(
      'Permission denied: HR and payroll reports are restricted to Admin and Accountant roles.'
    );
  }

  const branchScope =
    !params.branchId || params.branchId === 'all'
      ? 'all'
      : resolveRecordBranchId(params.branchId);

  const inScope = (recBranchId?: string): boolean => {
    const resolved = resolveRecordBranchId(recBranchId);
    if (params.actor && !canStaffAccessBranch(params.actor, resolved)) return false;
    if (branchScope !== 'all' && resolved !== branchScope) return false;
    return true;
  };

  const scopedStaff = params.staff.filter((s) => inScope(s.branchId));
  const activeStaff = scopedStaff.filter((s) => s.employmentStatus === 'Active');
  const scopedStaffIdSet = new Set(scopedStaff.map((s) => s.id));

  const scopedPeriods = params.payrollPeriods.filter((p) => inScope(p.branchId));
  const scopedRuns = params.payrollRuns.filter(
    (r) => inScope(r.branchId) && r.status !== 'Cancelled'
  );
  const scopedStructures = params.compensationStructures.filter((c) =>
    inScope(c.branchId)
  );
  const scopedLeaves = params.leaveRequests.filter(
    (l) => scopedStaffIdSet.has(l.staffId) || branchScope === 'all'
  );

  let pendingApprovalCount = 0;
  let pendingApprovalPaise = 0;
  let approvedUnpaidCount = 0;
  let approvedUnpaidPaise = 0;
  let paidPayrollCount = 0;
  let paidPayrollPaise = 0;
  let attendanceExceptionCount = 0;

  const deptMap = new Map<
    string,
    {
      department: string;
      staffIds: Set<string>;
      grossEarningsPaise: number;
      netPayablePaise: number;
      paidAmountPaise: number;
    }
  >();

  for (const run of scopedRuns) {
    if (run.status === 'Draft' || run.status === 'Under Review') {
      pendingApprovalCount += 1;
      pendingApprovalPaise += run.netPayablePaise;
    } else if (run.status === 'Approved') {
      if (run.remainingPayablePaise > 0) {
        approvedUnpaidCount += 1;
        approvedUnpaidPaise += run.remainingPayablePaise;
      }
      if (run.paidAmountPaise > 0) {
        paidPayrollPaise += run.paidAmountPaise;
      }
    } else if (run.status === 'Paid') {
      paidPayrollCount += 1;
      paidPayrollPaise += run.paidAmountPaise;
    }

    attendanceExceptionCount +=
      (run.attendanceSummary.missingAttendanceDays || 0) +
      (run.attendanceSummary.conflictingAttendanceDays || 0) +
      (run.attendanceSummary.unverifiedAttendanceDays || 0);

    const deptKey = run.department || 'General';
    const entry = deptMap.get(deptKey) || {
      department: deptKey,
      staffIds: new Set<string>(),
      grossEarningsPaise: 0,
      netPayablePaise: 0,
      paidAmountPaise: 0,
    };
    entry.staffIds.add(run.staffId);
    entry.grossEarningsPaise += run.grossEarningsPaise;
    entry.netPayablePaise += run.netPayablePaise;
    entry.paidAmountPaise += run.paidAmountPaise;
    deptMap.set(deptKey, entry);
  }

  const departmentExpenditure: HrDepartmentPayrollSummary[] = Array.from(
    deptMap.values()
  )
    .map((d) => ({
      department: d.department,
      staffCount: d.staffIds.size,
      grossEarningsPaise: d.grossEarningsPaise,
      netPayablePaise: d.netPayablePaise,
      paidAmountPaise: d.paidAmountPaise,
    }))
    .sort((a, b) => b.netPayablePaise - a.netPayablePaise);

  const pendingLeaves = scopedLeaves.filter((l) => l.status === 'Pending').length;
  const approvedPaidLeaves = scopedLeaves.filter(
    (l) => l.status === 'Approved' && l.leaveType !== 'Unpaid'
  ).length;
  const approvedUnpaidLeaves = scopedLeaves.filter(
    (l) => l.status === 'Approved' && l.leaveType === 'Unpaid'
  ).length;

  return {
    branchScope,
    activeStaffCount: activeStaff.length,
    payrollPeriodsCount: scopedPeriods.length,
    pendingApprovalCount,
    pendingApprovalPaise,
    approvedUnpaidCount,
    approvedUnpaidPaise,
    paidPayrollCount,
    paidPayrollPaise,
    attendanceExceptionCount,
    leaveSummary: {
      pendingCount: pendingLeaves,
      approvedPaidCount: approvedPaidLeaves,
      approvedUnpaidCount: approvedUnpaidLeaves,
    },
    departmentExpenditure,
    compensationRevisionsCount: scopedStructures.length,
  };
}
