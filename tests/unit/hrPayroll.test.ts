import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_PAYROLL_POLICY,
  assertZeroPiiLeakInHrNotes,
  buildEmploymentProfileUpdate,
  canActorAccessPayslip,
  canModifyCompensationStructure,
  canViewHrDashboard,
  canViewStaffCompensation,
  cancelPayrollRunDomain,
  computeHrPayrollDashboardMetrics,
  computeStaffPeriodAttendance,
  createOrReviseCompensationStructure,
  createPayrollCorrectionDomain,
  createPayrollPeriodDomain,
  filterPayslipsForActor,
  generateEmployeePayslipDomain,
  generatePayrollRunForEmployee,
  projectEmploymentProfileForActor,
  recalculateDraftPayrollRun,
  recordPayrollPaymentDomain,
  reviewOrApprovePayrollRun,
  submitPayrollRunForReview,
  validatePayrollPolicyInput,
} from '../../src/lib/hrPayroll';
import { DEFAULT_ROLE_PERMISSIONS } from '../../src/lib/permissions';
import { buildHrPayrollNotification } from '../../src/lib/notifications';
import { verifyDownloadedBytesIntegrity } from '../../src/lib/patientDocuments';
import {
  AuthUser,
  PayrollPolicyConfig,
  SalaryPayment,
  StaffAttendanceRecord,
  StaffDutySchedule,
  StaffLeaveRequest,
  StaffMember,
} from '../../src/types/clinic';

const ADMIN_USER: AuthUser = {
  id: 'uid-admin-test',
  uid: 'uid-admin-test',
  staffId: 'stf-admin-test',
  email: 'admin.test@smartcare.example',
  name: 'Kavita Operations (Fictional)',
  role: 'Admin',
  department: 'Administration',
  status: 'active',
  clinicId: 'smartcare-clinic-eabc0',
  branchId: 'branch-main',
  branchIds: ['branch-main', 'branch-west'],
};

const ACCOUNTANT_USER: AuthUser = {
  id: 'uid-acct-test',
  uid: 'uid-acct-test',
  staffId: 'stf-acct-test',
  email: 'accounts.test@smartcare.example',
  name: 'Rohan Ledger (Fictional)',
  role: 'Accountant',
  department: 'Accounts',
  status: 'active',
  clinicId: 'smartcare-clinic-eabc0',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const DOCTOR_USER: AuthUser = {
  id: 'uid-doc-test',
  uid: 'uid-doc-test',
  staffId: 'stf-doc-test',
  email: 'doctor.test@smartcare.example',
  name: 'Dr. Meera Iyer (Fictional)',
  role: 'Doctor',
  department: 'General Medicine',
  status: 'active',
  clinicId: 'smartcare-clinic-eabc0',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const RECEPTIONIST_USER: AuthUser = {
  id: 'uid-rec-test',
  uid: 'uid-rec-test',
  staffId: 'stf-rec-test',
  email: 'reception.test@smartcare.example',
  name: 'Sonal Desk (Fictional)',
  role: 'Receptionist',
  department: 'Front Desk',
  status: 'active',
  clinicId: 'smartcare-clinic-eabc0',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const SAMPLE_STAFF: StaffMember[] = [
  {
    id: 'stf-doc-test',
    employeeId: 'EMP-T01',
    uid: 'uid-doc-test',
    name: 'Dr. Meera Iyer (Fictional)',
    role: 'Doctor',
    designation: 'Consultant Physician',
    department: 'General Medicine',
    phone: '9000000101',
    email: 'doctor.test@smartcare.example',
    shift: 'Morning (8 AM - 2 PM)',
    status: 'On Duty',
    employmentStatus: 'Active',
    employmentCategory: 'Full-Time',
    employmentSubStatus: 'Confirmed',
    joiningDate: '2024-03-01',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    createdAt: '2024-03-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'stf-rec-test',
    employeeId: 'EMP-T02',
    uid: 'uid-rec-test',
    name: 'Sonal Desk (Fictional)',
    role: 'Receptionist',
    designation: 'Front Office Coordinator',
    department: 'Front Desk',
    phone: '9000000102',
    email: 'reception.test@smartcare.example',
    shift: 'Full Day',
    status: 'On Duty',
    employmentStatus: 'Active',
    employmentCategory: 'Full-Time',
    employmentSubStatus: 'Confirmed',
    joiningDate: '2025-01-15',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    createdAt: '2025-01-15T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'stf-acct-test',
    employeeId: 'EMP-T03',
    uid: 'uid-acct-test',
    name: 'Rohan Ledger (Fictional)',
    role: 'Accountant',
    designation: 'Payroll Accountant',
    department: 'Accounts',
    phone: '9000000103',
    email: 'accounts.test@smartcare.example',
    shift: 'Full Day',
    status: 'On Duty',
    employmentStatus: 'Active',
    employmentCategory: 'Full-Time',
    employmentSubStatus: 'Confirmed',
    joiningDate: '2024-06-01',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    createdAt: '2024-06-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'stf-west-test',
    employeeId: 'EMP-T04',
    uid: 'uid-west-test',
    name: 'Vikram West (Fictional)',
    role: 'Pharmacist',
    designation: 'Branch Pharmacist',
    department: 'Pharmacy',
    phone: '9000000104',
    email: 'west.test@smartcare.example',
    shift: 'Full Day',
    status: 'On Duty',
    employmentStatus: 'Active',
    employmentCategory: 'Contract',
    employmentSubStatus: 'Confirmed',
    joiningDate: '2025-02-01',
    branchId: 'branch-west',
    branchIds: ['branch-west'],
    createdAt: '2025-02-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const TEST_POLICY: PayrollPolicyConfig = {
  ...DEFAULT_PAYROLL_POLICY,
  id: 'policy-branch-main',
  branchId: 'branch-main',
  standardWorkingDaysPerMonth: 20,
  halfDayWeight: 0.5,
  unpaidLeaveTypes: ['Unpaid'],
};

describe('Phase 68: Clinic HR, Payroll & Staff Compensation Domain Engine', () => {
  it('1. Enforces Staff Employment Profile visibility & Admin-only mutations', () => {
    // Non-HR staff only see their own employment profile
    const doctorDirectory = projectEmploymentProfileForActor({
      staffList: SAMPLE_STAFF,
      compensationStructures: [],
      actor: DOCTOR_USER,
    });
    expect(doctorDirectory).toHaveLength(1);
    expect(doctorDirectory[0].staff.id).toBe('stf-doc-test');

    // Accountant sees only branch-main staff (branch-west excluded)
    const acctDirectory = projectEmploymentProfileForActor({
      staffList: SAMPLE_STAFF,
      compensationStructures: [],
      actor: ACCOUNTANT_USER,
    });
    expect(acctDirectory.map((d) => d.staff.id)).toEqual([
      'stf-doc-test',
      'stf-rec-test',
      'stf-acct-test',
    ]);

    // Accountant cannot mutate employment profiles
    expect(() =>
      buildEmploymentProfileUpdate({
        actor: ACCOUNTANT_USER,
        staff: SAMPLE_STAFF[0],
        employmentCategory: 'Visiting Consultant',
      })
    ).toThrow(/Clinic Administrators/i);

    // Admin can update employment profile cleanly without duplicating identity
    const updated = buildEmploymentProfileUpdate({
      actor: ADMIN_USER,
      staff: SAMPLE_STAFF[0],
      employmentCategory: 'Visiting Consultant',
      employmentSubStatus: 'Confirmed',
      workScheduleType: 'Mon/Wed/Fri OPD',
      reportingManagerUid: ADMIN_USER.uid,
      reportingManagerName: ADMIN_USER.name,
    });
    expect(updated.id).toBe(SAMPLE_STAFF[0].id);
    expect(updated.employeeId).toBe('EMP-T01');
    expect(updated.employmentCategory).toBe('Visiting Consultant');
    expect(updated.workScheduleType).toBe('Mon/Wed/Fri OPD');
  });

  it('2. Creates & supersedes Compensation Structures in integer paise (Admin-only, no tax claims)', () => {
    expect(canModifyCompensationStructure(ADMIN_USER)).toBe(true);
    expect(canModifyCompensationStructure(ACCOUNTANT_USER)).toBe(false);
    expect(canViewStaffCompensation(ACCOUNTANT_USER)).toBe(true);
    expect(canViewStaffCompensation(DOCTOR_USER)).toBe(false);

    // Accountant blocked from creating compensation structure
    expect(() =>
      createOrReviseCompensationStructure({
        actor: ACCOUNTANT_USER,
        staff: SAMPLE_STAFF[0],
        employmentCategory: 'Full-Time',
        effectiveFrom: '2026-12-01',
        components: [{ label: 'Basic', category: 'Basic', amountPaise: 5000000 }],
        revisionReason: 'Attempt by accountant',
        existingStructures: [],
      })
    ).toThrow(/Permission denied/i);

    // Admin creates v1
    const v1 = createOrReviseCompensationStructure({
      actor: ADMIN_USER,
      staff: SAMPLE_STAFF[0],
      employmentCategory: 'Full-Time',
      effectiveFrom: '2026-01-01',
      components: [
        { label: 'Basic Salary', category: 'Basic', amountPaise: 8000000 },
        { label: 'Medical Allowance', category: 'Allowance', amountPaise: 1500000 },
        { label: 'OPD Quality Bonus', category: 'Bonus', amountPaise: 500000 },
        { label: 'Cafeteria Deduction', category: 'Deduction', amountPaise: 200000 },
      ],
      revisionReason: 'Initial FY 2026 compensation band',
      existingStructures: [],
      idempotencyKey: 'cmp-doc-v1',
    });

    expect(v1.newStructure.versionNumber).toBe(1);
    expect(v1.newStructure.status).toBe('Active');
    expect(v1.newStructure.grossMonthlyPaise).toBe(10000000);
    expect(v1.newStructure.authorizedDeductionsPaise).toBe(200000);
    expect(v1.newStructure.netMonthlyEstimatePaise).toBe(9800000);
    expect(v1.newStructure.noStatutoryTaxClaimNotice).toBe(true);
    expect(v1.supersededStructure).toBeUndefined();

    // Admin revises to v2 -> atomically prepares v1 Superseded
    const v2 = createOrReviseCompensationStructure({
      actor: ADMIN_USER,
      staff: SAMPLE_STAFF[0],
      employmentCategory: 'Full-Time',
      effectiveFrom: '2026-12-01',
      components: [
        { label: 'Basic Salary', category: 'Basic', amountPaise: 9000000 },
        { label: 'Medical Allowance', category: 'Allowance', amountPaise: 1500000 },
        { label: 'Authorized Club Recovery', category: 'Deduction', amountPaise: 500000 },
      ],
      revisionReason: 'Annual increment revision',
      existingStructures: [v1.newStructure],
      idempotencyKey: 'cmp-doc-v2',
    });

    expect(v2.newStructure.versionNumber).toBe(2);
    expect(v2.newStructure.status).toBe('Active');
    expect(v2.newStructure.supersedesStructureId).toBe(v1.newStructure.id);
    expect(v2.supersededStructure?.id).toBe(v1.newStructure.id);
    expect(v2.supersededStructure?.status).toBe('Superseded');
  });

  it('3. Aggregates Attendance & Leave read-only without mutating originals or auto-deducting unverified logs', () => {
    const schedules: StaffDutySchedule[] = [
      {
        id: 'sch-1',
        staffId: 'stf-doc-test',
        staffName: 'Dr. Meera Iyer (Fictional)',
        staffRole: 'Doctor',
        date: '2026-12-01',
        shiftType: 'Morning (8 AM - 2 PM)',
        startTime: '09:00',
        endTime: '17:00',
        status: 'Scheduled',
        createdBy: 'Admin',
        createdAt: '2026-11-30T10:00:00.000Z',
      },
      {
        id: 'sch-2',
        staffId: 'stf-doc-test',
        staffName: 'Dr. Meera Iyer (Fictional)',
        staffRole: 'Doctor',
        date: '2026-12-05', // scheduled without attendance -> flagged as missing
        shiftType: 'Morning (8 AM - 2 PM)',
        startTime: '09:00',
        endTime: '17:00',
        status: 'Scheduled',
        createdBy: 'Admin',
        createdAt: '2026-11-30T10:00:00.000Z',
      },
    ];

    const attendance: StaffAttendanceRecord[] = [
      {
        id: 'att-1',
        staffId: 'stf-doc-test',
        staffName: 'Dr. Meera Iyer (Fictional)',
        date: '2026-12-01',
        checkInTime: '09:00',
        checkOutTime: '17:00',
        status: 'Present',
        createdAt: '2026-12-01T09:00:00.000Z',
        updatedAt: '2026-12-01T17:00:00.000Z',
      },
      {
        id: 'att-2',
        staffId: 'stf-doc-test',
        staffName: 'Dr. Meera Iyer (Fictional)',
        date: '2026-12-02',
        checkInTime: '09:05',
        // missing checkOutTime -> unverified, but still counts Present without auto-deduction
        status: 'Present',
        createdAt: '2026-12-02T09:05:00.000Z',
        updatedAt: '2026-12-02T09:05:00.000Z',
      },
      {
        id: 'att-3',
        staffId: 'stf-doc-test',
        staffName: 'Dr. Meera Iyer (Fictional)',
        date: '2026-12-03',
        checkInTime: '09:00',
        checkOutTime: '13:00',
        status: 'Half Day',
        createdAt: '2026-12-03T09:00:00.000Z',
        updatedAt: '2026-12-03T13:00:00.000Z',
      },
    ];

    const leaves: StaffLeaveRequest[] = [
      {
        id: 'lv-1',
        staffId: 'stf-doc-test',
        staffName: 'Dr. Meera Iyer (Fictional)',
        leaveType: 'Casual', // paid leave
        startDate: '2026-12-04',
        endDate: '2026-12-04',
        reason: 'Personal',
        status: 'Approved',
        appliedAt: '2026-11-28T10:00:00.000Z',
      },
      {
        id: 'lv-2',
        staffId: 'stf-doc-test',
        staffName: 'Dr. Meera Iyer (Fictional)',
        leaveType: 'Unpaid',
        startDate: '2026-12-06',
        endDate: '2026-12-06',
        reason: 'Extended leave',
        status: 'Approved',
        appliedAt: '2026-11-29T10:00:00.000Z',
      },
      {
        id: 'lv-conflict',
        staffId: 'stf-doc-test',
        staffName: 'Dr. Meera Iyer (Fictional)',
        leaveType: 'Sick',
        startDate: '2026-12-01', // overlaps att-1 Present -> flagged conflict
        endDate: '2026-12-01',
        reason: 'Overlap test',
        status: 'Approved',
        appliedAt: '2026-11-30T10:00:00.000Z',
      },
    ];

    const originalAttSnapshot = JSON.stringify(attendance);
    const summary = computeStaffPeriodAttendance({
      staff: SAMPLE_STAFF[0],
      periodStart: '2026-12-01',
      periodEnd: '2026-12-10',
      dutySchedules: schedules,
      attendanceRecords: attendance,
      leaveRequests: leaves,
      policy: TEST_POLICY,
      referenceTodayIso: '2026-12-10',
    });

    expect(JSON.stringify(attendance)).toBe(originalAttSnapshot);
    expect(summary.originalAttendanceModified).toBe(false);
    expect(summary.presentDays).toBe(2); // includes att-2 unverified (not auto-deducted)
    expect(summary.halfDays).toBe(1);
    expect(summary.paidLeaveDays).toBe(1);
    expect(summary.unpaidLeaveDays).toBe(1);
    expect(summary.missingAttendanceDays).toBe(1);
    expect(summary.conflictingAttendanceDays).toBe(1);
    expect(summary.unverifiedAttendanceDays).toBe(1);
    // 2 Present + 0.5 Half + 1 Paid Leave = 3.5 payable days
    expect(summary.payableDays).toBe(3.5);
  });

  it('4 & 5. Generates Draft payroll runs, blocks duplicates, allows Draft recalc, freezes Approved totals', () => {
    const { newStructure } = createOrReviseCompensationStructure({
      actor: ADMIN_USER,
      staff: SAMPLE_STAFF[1], // Sonal Receptionist
      employmentCategory: 'Full-Time',
      effectiveFrom: '2026-12-01',
      components: [
        { label: 'Basic Salary', category: 'Basic', amountPaise: 2000000 },
        { label: 'Allowance', category: 'Allowance', amountPaise: 1000000 },
        { label: 'Authorized Uniform Recovery', category: 'Deduction', amountPaise: 100000 },
      ],
      revisionReason: 'Initial setup',
      existingStructures: [],
    });

    const { period } = createPayrollPeriodDomain({
      actor: ACCOUNTANT_USER,
      branchId: 'branch-main',
      salaryPeriod: '2026-12',
      periodLabel: 'December 2026 Payroll',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      policy: TEST_POLICY,
      existingPeriods: [],
    });

    // Duplicate open period prevented
    expect(() =>
      createPayrollPeriodDomain({
        actor: ACCOUNTANT_USER,
        branchId: 'branch-main',
        salaryPeriod: '2026-12',
        periodLabel: 'Duplicate Dec 2026',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        policy: TEST_POLICY,
        existingPeriods: [period],
      })
    ).toThrow(/already exists/i);

    const { run } = generatePayrollRunForEmployee({
      actor: ACCOUNTANT_USER,
      period,
      staff: SAMPLE_STAFF[1],
      compensationStructures: [newStructure],
      dutySchedules: [],
      attendanceRecords: [],
      leaveRequests: [],
      policy: TEST_POLICY,
      existingRuns: [],
    });

    expect(run.status).toBe('Draft');
    expect(run.immutableApproved).toBe(false);
    expect(run.grossEarningsPaise).toBe(3000000);
    expect(run.totalDeductionsPaise).toBe(100000);
    expect(run.netPayablePaise).toBe(2900000);

    // Duplicate active run blocked
    expect(() =>
      generatePayrollRunForEmployee({
        actor: ACCOUNTANT_USER,
        period,
        staff: SAMPLE_STAFF[1],
        compensationStructures: [newStructure],
        dutySchedules: [],
        attendanceRecords: [],
        leaveRequests: [],
        policy: TEST_POLICY,
        existingRuns: [run],
      })
    ).toThrow(/Duplicate payroll run prevented/i);

    // Recalculate allowed in Draft with manual credit
    const recalced = recalculateDraftPayrollRun({
      actor: ACCOUNTANT_USER,
      run,
      period,
      staff: SAMPLE_STAFF[1],
      compensationStructures: [newStructure],
      dutySchedules: [],
      attendanceRecords: [],
      leaveRequests: [],
      policy: TEST_POLICY,
      manualAdjustmentDeltaPaise: 250000,
    });
    expect(recalced.grossEarningsPaise).toBe(3250000);
    expect(recalced.netPayablePaise).toBe(3150000);

    // Cancel check on another draft
    const cancelled = cancelPayrollRunDomain({
      actor: ACCOUNTANT_USER,
      run: recalced,
      reason: 'Testing pre-approval cancellation flow',
    });
    expect(cancelled.status).toBe('Cancelled');
  });

  it('6. Enforces separation of duties on review/approval & never auto-marks Paid on approval', () => {
    const { newStructure } = createOrReviseCompensationStructure({
      actor: ADMIN_USER,
      staff: SAMPLE_STAFF[2], // Accountant's own profile (Rohan)
      employmentCategory: 'Full-Time',
      effectiveFrom: '2026-12-01',
      components: [{ label: 'Basic', category: 'Basic', amountPaise: 5000000 }],
      revisionReason: 'Accountant compensation',
      existingStructures: [],
    });

    const { period } = createPayrollPeriodDomain({
      actor: ADMIN_USER,
      branchId: 'branch-main',
      salaryPeriod: '2026-12',
      periodLabel: 'Dec 2026',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      policy: TEST_POLICY,
      existingPeriods: [],
    });

    const { run } = generatePayrollRunForEmployee({
      actor: ACCOUNTANT_USER,
      period,
      staff: SAMPLE_STAFF[2], // Rohan's own payroll run
      compensationStructures: [newStructure],
      dutySchedules: [],
      attendanceRecords: [],
      leaveRequests: [],
      policy: TEST_POLICY,
      existingRuns: [],
    });

    // Submitted by Accountant (Rohan)
    const submitted = submitPayrollRunForReview({
      actor: ACCOUNTANT_USER,
      run,
      remarks: 'Submitting payroll run for review',
    });
    expect(submitted.status).toBe('Under Review');

    // Accountant CANNOT approve own payroll run OR own submission
    expect(() =>
      reviewOrApprovePayrollRun({
        actor: ACCOUNTANT_USER,
        run: submitted,
        decision: 'Approve',
        remarks: 'Self approval attempt',
      })
    ).toThrow(/Separation of duties/i);

    // Admin returns for revision first, then resubmits & approves independently
    const returned = reviewOrApprovePayrollRun({
      actor: ADMIN_USER,
      run: submitted,
      decision: 'Return',
      remarks: 'Returning to verify shift note',
    });
    expect(returned.status).toBe('Draft');

    const resubmitted = submitPayrollRunForReview({
      actor: ACCOUNTANT_USER,
      run: returned,
      remarks: 'Verified and resubmitted',
    });

    const approved = reviewOrApprovePayrollRun({
      actor: ADMIN_USER,
      run: resubmitted,
      decision: 'Approve',
      remarks: 'Verified by Admin independently',
    });

    // CRITICAL: Approval NEVER marks Paid!
    expect(approved.status).toBe('Approved');
    expect(approved.immutableApproved).toBe(true);
    expect(approved.paidAmountPaise).toBe(0);
    expect(approved.remainingPayablePaise).toBe(5000000);
    expect(approved.approvalHistory.length).toBeGreaterThanOrEqual(4);

    // Cannot recalculate once Approved
    expect(() =>
      recalculateDraftPayrollRun({
        actor: ADMIN_USER,
        run: approved,
        period,
        staff: SAMPLE_STAFF[2],
        compensationStructures: [newStructure],
        dutySchedules: [],
        attendanceRecords: [],
        leaveRequests: [],
        policy: TEST_POLICY,
      })
    ).toThrow(/frozen/i);
  });

  it('7. Logs append-only post-approval PayrollCorrectionRecord preserving frozen totals', () => {
    const { newStructure } = createOrReviseCompensationStructure({
      actor: ADMIN_USER,
      staff: SAMPLE_STAFF[1],
      employmentCategory: 'Full-Time',
      effectiveFrom: '2026-12-01',
      components: [{ label: 'Basic', category: 'Basic', amountPaise: 3000000 }],
      revisionReason: 'Initial band',
      existingStructures: [],
    });
    const { period } = createPayrollPeriodDomain({
      actor: ACCOUNTANT_USER,
      branchId: 'branch-main',
      salaryPeriod: '2026-12',
      periodLabel: 'Dec 2026',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      policy: TEST_POLICY,
      existingPeriods: [],
    });
    const { run } = generatePayrollRunForEmployee({
      actor: ACCOUNTANT_USER,
      period,
      staff: SAMPLE_STAFF[1],
      compensationStructures: [newStructure],
      dutySchedules: [],
      attendanceRecords: [],
      leaveRequests: [],
      policy: TEST_POLICY,
      existingRuns: [],
    });
    const submitted = submitPayrollRunForReview({ actor: ACCOUNTANT_USER, run });
    const approved = reviewOrApprovePayrollRun({
      actor: ADMIN_USER,
      run: submitted,
      decision: 'Approve',
      remarks: 'Approved Dec run',
    });

    // Cannot pass same requester as approver
    expect(() =>
      createPayrollCorrectionDomain({
        actor: ADMIN_USER,
        run: approved,
        correctionType: 'Adjustment Credit',
        deltaPaise: 150000,
        reason: 'Weekend shift overtime correction',
        requestedByUid: ADMIN_USER.uid,
        requestedByName: ADMIN_USER.name,
        existingCorrections: [],
      })
    ).toThrow(/Separation of duties/i);

    const { correction, updatedRun } = createPayrollCorrectionDomain({
      actor: ADMIN_USER,
      run: approved,
      correctionType: 'Adjustment Credit',
      deltaPaise: 150000,
      reason: 'Approved retroactive shift allowance adjustment',
      requestedByUid: ACCOUNTANT_USER.uid,
      requestedByName: ACCOUNTANT_USER.name,
      existingCorrections: [],
    });

    expect(correction.correctionCode).toMatch(/^PRC-2026-/);
    expect(correction.preservesApprovedSnapshotNotice).toBe(true);
    // Original approved run totals stay frozen!
    expect(updatedRun.netPayablePaise).toBe(3000000);
    expect(updatedRun.approvalHistory.some((h) => h.action === 'Correction Added')).toBe(true);
  });

  it('8 & 9. Generates SHA-256 private payslips & links manual SalaryPayment without overpayment/duplicates', async () => {
    const { newStructure } = createOrReviseCompensationStructure({
      actor: ADMIN_USER,
      staff: SAMPLE_STAFF[1],
      employmentCategory: 'Full-Time',
      effectiveFrom: '2026-12-01',
      components: [{ label: 'Basic', category: 'Basic', amountPaise: 3000000 }],
      revisionReason: 'Receptionist band',
      existingStructures: [],
    });
    const { period } = createPayrollPeriodDomain({
      actor: ACCOUNTANT_USER,
      branchId: 'branch-main',
      salaryPeriod: '2026-12',
      periodLabel: 'Dec 2026',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      policy: TEST_POLICY,
      existingPeriods: [],
    });
    const { run } = generatePayrollRunForEmployee({
      actor: ACCOUNTANT_USER,
      period,
      staff: SAMPLE_STAFF[1],
      compensationStructures: [newStructure],
      dutySchedules: [],
      attendanceRecords: [],
      leaveRequests: [],
      policy: TEST_POLICY,
      existingRuns: [],
    });
    const submitted = submitPayrollRunForReview({ actor: ACCOUNTANT_USER, run });
    const approved = reviewOrApprovePayrollRun({
      actor: ADMIN_USER,
      run: submitted,
      decision: 'Approve',
      remarks: 'Approved for payslip & payout',
    });

    const { payslip, updatedRun: runWithPayslip, pdfBytes } = await generateEmployeePayslipDomain({
      actor: ADMIN_USER,
      run: approved,
      staff: SAMPLE_STAFF[1],
      existingPayslips: [],
    });

    expect(payslip.payslipCode).toMatch(/^PSL-2026-/);
    expect(payslip.digitalSignatureClaimed).toBe(false);
    expect(payslip.sha256Checksum).toMatch(/^[a-f0-9]{64}$/);
    const verified = await verifyDownloadedBytesIntegrity(pdfBytes, payslip.sha256Checksum);
    expect(verified.valid).toBe(true);

    // Private payslip isolation: Receptionist sees own payslip, Doctor is denied!
    expect(canActorAccessPayslip(RECEPTIONIST_USER, payslip)).toBe(true);
    expect(canActorAccessPayslip(DOCTOR_USER, payslip)).toBe(false);
    expect(filterPayslipsForActor([payslip], DOCTOR_USER)).toHaveLength(0);
    expect(filterPayslipsForActor([payslip], RECEPTIONIST_USER)).toHaveLength(1);

    // Partial payment (10,000 INR)
    const pay1 = recordPayrollPaymentDomain({
      actor: ACCOUNTANT_USER,
      run: runWithPayslip,
      amountPaise: 1000000,
      paymentDate: '2026-12-10',
      paymentMethod: 'UPI',
      paymentRef: 'UPI-REF-1001',
      existingSalaryPayments: [],
      payslip,
    });
    expect(pay1.salaryPayment.amountPaise).toBe(1000000);
    expect(pay1.updatedRun.status).toBe('Approved');
    expect(pay1.updatedRun.remainingPayablePaise).toBe(2000000);
    expect(pay1.updatedPayslip?.paymentStatus).toBe('Partially Paid');

    // Duplicate payment prevented
    expect(() =>
      recordPayrollPaymentDomain({
        actor: ACCOUNTANT_USER,
        run: pay1.updatedRun,
        amountPaise: 1000000,
        paymentDate: '2026-12-10',
        paymentMethod: 'UPI',
        paymentRef: 'UPI-REF-1001',
        existingSalaryPayments: [pay1.salaryPayment],
        payslip: pay1.updatedPayslip,
      })
    ).toThrow(/Duplicate salary payment prevented/i);

    // Overpayment prevented
    expect(() =>
      recordPayrollPaymentDomain({
        actor: ACCOUNTANT_USER,
        run: pay1.updatedRun,
        amountPaise: 2500000,
        paymentDate: '2026-12-11',
        paymentMethod: 'Bank Transfer',
        paymentRef: 'NEFT-2002',
        existingSalaryPayments: [pay1.salaryPayment],
        payslip: pay1.updatedPayslip,
      })
    ).toThrow(/Overpayment prevented/i);

    // Final settlement payment (20,000 INR) -> Paid
    const pay2 = recordPayrollPaymentDomain({
      actor: ACCOUNTANT_USER,
      run: pay1.updatedRun,
      amountPaise: 2000000,
      paymentDate: '2026-12-11',
      paymentMethod: 'Bank Transfer',
      paymentRef: 'NEFT-2002',
      existingSalaryPayments: [pay1.salaryPayment],
      payslip: pay1.updatedPayslip,
    });
    expect(pay2.updatedRun.status).toBe('Paid');
    expect(pay2.updatedRun.remainingPayablePaise).toBe(0);
    expect(pay2.updatedPayslip?.paymentStatus).toBe('Paid');
  });

  it('10. Restricts HR Dashboard & Expenditure Metrics to Admin/Accountant & blocks clinical PII leakage', () => {
    expect(canViewHrDashboard(DOCTOR_USER)).toBe(false);
    expect(() =>
      computeHrPayrollDashboardMetrics({
        actor: DOCTOR_USER,
        branchId: 'branch-main',
        staff: SAMPLE_STAFF,
        compensationStructures: [],
        payrollPeriods: [],
        payrollRuns: [],
        leaveRequests: [],
      })
    ).toThrow(/Permission denied/i);

    const metrics = computeHrPayrollDashboardMetrics({
      actor: ACCOUNTANT_USER,
      branchId: 'branch-main',
      staff: SAMPLE_STAFF,
      compensationStructures: [],
      payrollPeriods: [],
      payrollRuns: [],
      leaveRequests: [],
    });
    expect(metrics.branchScope).toBe('branch-main');
    expect(metrics.activeStaffCount).toBe(3); // excludes branch-west

    // Clinical PII guard & Policy validation
    expect(() =>
      assertZeroPiiLeakInHrNotes('Patient diagnosis: diabetes prescribed metformin', 'Notes')
    ).toThrow(/patient clinical/i);

    const policy = validatePayrollPolicyInput({
      actor: ADMIN_USER,
      branchId: 'branch-main',
      standardWorkingDaysPerMonth: 26,
      halfDayWeight: 0.5,
      paidLeaveTypes: ['Casual', 'Sick', 'Earned'],
      unpaidLeaveTypes: ['Unpaid'],
    });
    expect(policy.deductUnverifiedAttendance).toBe(false);

    const notif = buildHrPayrollNotification({
      type: 'payslip_generated',
      recordId: 'psl-1',
      referenceCode: 'PSL-2026-0001',
      branchId: 'branch-main',
      recipientUid: 'uid-rec-test',
      recipientRoles: [],
    });
    expect(notif.actionModule).toBe('hrPayroll');
    expect(DEFAULT_ROLE_PERMISSIONS.Admin.hrPayroll.manage).toBe(true);
    expect(DEFAULT_ROLE_PERMISSIONS.Accountant.hrPayroll.approve).toBe(true);
    expect(DEFAULT_ROLE_PERMISSIONS.Doctor.hrPayroll.create).toBe(false);
  });

  it('11. Verifies local firestore.rules and firebase-blueprint.json contain all 6 Phase 68 HR collections', () => {
    const rootDir = path.resolve(__dirname, '../..');
    const rulesSrc = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
    const blueprintRaw = fs.readFileSync(path.join(rootDir, 'firebase-blueprint.json'), 'utf8');
    const blueprint = JSON.parse(blueprintRaw);

    for (const col of [
      'staffCompensationStructures',
      'payrollPolicies',
      'payrollPeriods',
      'payrollRuns',
      'payrollCorrections',
      'employeePayslips',
    ]) {
      expect(rulesSrc).toContain(`match /${col}/`);
      expect(blueprint.firestore[`/${col}/{${col === 'staffCompensationStructures' ? 'structureId' : col === 'payrollPolicies' ? 'policyId' : col === 'payrollPeriods' ? 'periodId' : col === 'payrollRuns' ? 'runId' : col === 'payrollCorrections' ? 'correctionId' : 'payslipId'}}`]).toBeDefined();
    }

    // Verify Admin-only compensation & private payslip isolation rules
    expect(rulesSrc).toContain('isAdmin()');
    expect(rulesSrc).toContain('existing().employeeUid == request.auth.uid');
    expect(rulesSrc).toContain('incoming().digitalSignatureClaimed == false');
    expect(rulesSrc).toContain("incoming().status == 'Approved'");
  });
});
