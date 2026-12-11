/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import {
  StaffSchedulingActorContext,
  WORKFORCE_SCHEDULING_DISCLOSURES,
  computeShiftDurationHours,
  getShiftAbsoluteInterval,
  assertStaffSchedulingViewAccess,
  canManageWorkforceSchedules,
  canInitiateShiftSwap,
  hasVerifiedCredentialForTypes,
  validateStaffAssignmentEligibility,
  createWorkforceShift,
  assignStaffToWorkforceShift,
  removeStaffFromWorkforceShift,
  reassignStaffOnWorkforceShift,
  createRecurringWorkforceShifts,
  copyPreviousWorkforceSchedule,
  reviewWorkforceShiftApproval,
  publishWorkforceRoster,
  amendPublishedWorkforceShift,
  createShiftSwapRequest,
  respondToShiftSwapCounterpart,
  reviewShiftSwapRequest,
  configureWorkforceCoverageTarget,
  computeStaffAvailabilityForDate,
  computeWorkforceAnalyticsSummary,
  buildWorkforceSchedulingAlerts,
} from '../../src/lib/staffScheduling';
import { createStaffSchedulingNotification } from '../../src/lib/notifications';
import { DEFAULT_ROLE_PERMISSIONS } from '../../src/lib/permissions';
import { canStaffAccessBranch } from '../../src/lib/branchIsolation';
import {
  ClinicHolidayClosure,
  StaffAttendanceRecord,
  StaffCredentialRecord,
  StaffDutySchedule,
  StaffLeaveRequest,
  StaffMember,
} from '../../src/types/clinic';

describe('Phase 86: Clinic Staff Scheduling, Workforce Planning & Duty Roster Optimization', () => {
  const adminActor: StaffSchedulingActorContext = {
    uid: 'user-admin',
    name: 'Clinic Admin',
    role: 'Admin',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main', 'branch-west'],
    department: 'Administration',
  };

  const doctorMainActor: StaffSchedulingActorContext = {
    uid: 'user-doc-1',
    name: 'Dr. Kavita Rao',
    role: 'Doctor',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    department: 'General Internal Medicine',
  };

  const pharmacistMainActor: StaffSchedulingActorContext = {
    uid: 'user-pharm-1',
    name: 'Priya Nair',
    role: 'Pharmacist',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    department: 'Pharmacy',
  };

  const receptionistMainActor: StaffSchedulingActorContext = {
    uid: 'user-rec-1',
    name: 'Anita Desk',
    role: 'Receptionist',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    department: 'Front Desk',
  };

  const accountantActor: StaffSchedulingActorContext = {
    uid: 'user-acc-1',
    name: 'Neha Finance',
    role: 'Accountant',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    department: 'Accounts',
  };

  const patientActor: StaffSchedulingActorContext = {
    uid: 'user-pat-1',
    name: 'Patient Account',
    role: 'Patient',
    status: 'active',
  };

  const doc1: StaffMember = {
    id: 'stf-doc-1',
    employeeId: 'EMP-101',
    uid: 'user-doc-1',
    name: 'Dr. Kavita Rao',
    role: 'Doctor',
    designation: 'Consultant Physician',
    department: 'General Internal Medicine',
    phone: '9800000101',
    email: 'kavita@smartcare.clinic',
    shift: 'Morning (8 AM - 2 PM)',
    status: 'On Duty',
    employmentStatus: 'Active',
    joiningDate: '2022-01-01',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const doc2WestOnly: StaffMember = {
    id: 'stf-doc-2',
    employeeId: 'EMP-102',
    uid: 'user-doc-2',
    name: 'Dr. Vikram Mehta',
    role: 'Doctor',
    designation: 'Specialist Physician',
    department: 'General Internal Medicine',
    phone: '9800000102',
    email: 'vikram@smartcare.clinic',
    shift: 'Evening (2 PM - 8 PM)',
    status: 'On Duty',
    employmentStatus: 'Active',
    joiningDate: '2022-01-01',
    branchId: 'branch-west',
    branchIds: ['branch-west'],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const doc3Main: StaffMember = {
    id: 'stf-doc-3',
    employeeId: 'EMP-103',
    uid: 'user-doc-3',
    name: 'Dr. Arjun Verma',
    role: 'Doctor',
    designation: 'Physician',
    department: 'General Internal Medicine',
    phone: '9800000103',
    email: 'arjun@smartcare.clinic',
    shift: 'Evening (2 PM - 8 PM)',
    status: 'On Duty',
    employmentStatus: 'Active',
    joiningDate: '2022-01-01',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const pharm1: StaffMember = {
    id: 'stf-pharm-1',
    employeeId: 'EMP-104',
    uid: 'user-pharm-1',
    name: 'Priya Nair',
    role: 'Pharmacist',
    designation: 'Lead Pharmacist',
    department: 'Pharmacy',
    phone: '9800000104',
    email: 'priya@smartcare.clinic',
    shift: 'Full Day',
    status: 'On Duty',
    employmentStatus: 'Active',
    joiningDate: '2022-01-01',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const rec1: StaffMember = {
    id: 'stf-rec-1',
    employeeId: 'EMP-105',
    uid: 'user-rec-1',
    name: 'Anita Desk',
    role: 'Receptionist',
    designation: 'Front Desk Coordinator',
    department: 'Front Desk',
    phone: '9800000105',
    email: 'anita@smartcare.clinic',
    shift: 'Morning (8 AM - 2 PM)',
    status: 'On Duty',
    employmentStatus: 'Active',
    joiningDate: '2022-01-01',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const credentials: StaffCredentialRecord[] = [
    {
      id: 'crd-doc1-valid',
      credentialCode: 'CRD-101',
      staffUid: 'user-doc-1',
      staffName: 'Dr. Kavita Rao',
      staffRole: 'Doctor',
      department: 'General Internal Medicine',
      branchId: 'branch-main',
      credentialType: 'Professional Registration',
      title: 'Medical Council Registration',
      issuingAuthority: 'State Medical Council',
      registrationOrCertificateNumber: 'SMC-11122',
      issueDate: '2020-01-01',
      expiryDate: '2028-12-31',
      isPermanent: false,
      isConfidentialAttachment: true,
      verificationStatus: 'Verified',
      history: [],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'crd-doc3-submitted-only',
      credentialCode: 'CRD-103',
      staffUid: 'user-doc-3',
      staffName: 'Dr. Arjun Verma',
      staffRole: 'Doctor',
      department: 'General Internal Medicine',
      branchId: 'branch-main',
      credentialType: 'Professional Registration',
      title: 'Medical Council Registration',
      issuingAuthority: 'State Medical Council',
      registrationOrCertificateNumber: 'SMC-33344',
      issueDate: '2022-01-01',
      expiryDate: '2028-12-31',
      isPermanent: false,
      isConfidentialAttachment: true,
      verificationStatus: 'Submitted',
      history: [],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'crd-pharm1-expired',
      credentialCode: 'CRD-104',
      staffUid: 'user-pharm-1',
      staffName: 'Priya Nair',
      staffRole: 'Pharmacist',
      department: 'Pharmacy',
      branchId: 'branch-main',
      credentialType: 'Practice License',
      title: 'Pharmacy Practice License',
      issuingAuthority: 'State Pharmacy Council',
      registrationOrCertificateNumber: 'SPC-44455',
      issueDate: '2020-01-01',
      expiryDate: '2026-06-01',
      isPermanent: false,
      isConfidentialAttachment: true,
      verificationStatus: 'Verified',
      history: [],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  it('1. creates configurable shifts with PII/secret safeguards', () => {
    const shift = createWorkforceShift({
      title: 'OPD Morning Consultation',
      shiftCategory: 'Morning',
      branchId: 'branch-main',
      department: 'General Internal Medicine',
      date: '2026-12-15',
      startTime: '08:00',
      endTime: '14:00',
      requiredStaffCount: 2,
      requiredCredentialTypes: ['Professional Registration'],
      initialStatus: 'Approved',
      actor: adminActor,
    });

    expect(shift.shiftCode).toMatch(/^SHF-/);
    expect(shift.isOvernight).toBe(false);
    expect(shift.approvalStatus).toBe('Approved');
    expect(shift.assignmentLockVersion).toBe(1);

    expect(() =>
      createWorkforceShift({
        title: 'Patient John Doe 9876543210 Shift',
        shiftCategory: 'Custom',
        branchId: 'branch-main',
        department: 'General Internal Medicine',
        date: '2026-12-15',
        startTime: '09:00',
        endTime: '12:00',
        requiredStaffCount: 1,
        actor: adminActor,
      })
    ).toThrowError(/Privacy safeguard/);
  });

  it('2. calculates overnight shifts accurately across midnight onto date + 1', () => {
    const dur = computeShiftDurationHours('22:00', '06:00');
    expect(dur.isOvernight).toBe(true);
    expect(dur.durationHours).toBe(8);

    const interval = getShiftAbsoluteInterval('2026-12-15', '22:00', '06:00');
    expect(interval.isOvernight).toBe(true);
    expect(interval.coveredDates).toEqual(['2026-12-15', '2026-12-16']);

    const nightShift = createWorkforceShift({
      title: 'Night Triage Shift',
      shiftCategory: 'Night',
      branchId: 'branch-main',
      department: 'General Internal Medicine',
      date: '2026-12-15',
      startTime: '22:00',
      endTime: '06:00',
      requiredStaffCount: 1,
      initialStatus: 'Approved',
      actor: adminActor,
    });
    expect(nightShift.isOvernight).toBe(true);

    const assignedNight = assignStaffToWorkforceShift({
      shift: nightShift,
      staffMember: doc1,
      existingWorkforceShifts: [nightShift],
      staffCredentials: credentials,
      actor: adminActor,
    });

    // Morning shift on 2026-12-16 (05:00-09:00) overlaps with 22:00-06:00 +1d
    const nextDayEarlyShift = createWorkforceShift({
      title: 'Early Morning Follow-Up',
      shiftCategory: 'Custom',
      branchId: 'branch-main',
      department: 'General Internal Medicine',
      date: '2026-12-16',
      startTime: '05:00',
      endTime: '09:00',
      requiredStaffCount: 1,
      initialStatus: 'Approved',
      actor: adminActor,
    });

    expect(() =>
      assignStaffToWorkforceShift({
        shift: nextDayEarlyShift,
        staffMember: doc1,
        existingWorkforceShifts: [assignedNight, nextDayEarlyShift],
        staffCredentials: credentials,
        actor: adminActor,
      })
    ).toThrowError(/Overlapping shift conflict/);
  });

  it('3. detects overlapping shifts across WorkforceShifts and legacy StaffDutySchedules', () => {
    const s1 = createWorkforceShift({
      title: 'Morning Shift',
      shiftCategory: 'Morning',
      branchId: 'branch-main',
      department: 'General Internal Medicine',
      date: '2026-12-17',
      startTime: '08:00',
      endTime: '14:00',
      requiredStaffCount: 1,
      initialStatus: 'Approved',
      actor: adminActor,
    });
    const assignedS1 = assignStaffToWorkforceShift({
      shift: s1,
      staffMember: doc1,
      existingWorkforceShifts: [s1],
      actor: adminActor,
    });

    const overlappingS2 = createWorkforceShift({
      title: 'Afternoon Overlap Shift',
      shiftCategory: 'Afternoon',
      branchId: 'branch-main',
      department: 'General Internal Medicine',
      date: '2026-12-17',
      startTime: '13:00',
      endTime: '19:00',
      requiredStaffCount: 1,
      initialStatus: 'Approved',
      actor: adminActor,
    });

    expect(() =>
      assignStaffToWorkforceShift({
        shift: overlappingS2,
        staffMember: doc1,
        existingWorkforceShifts: [assignedS1, overlappingS2],
        actor: adminActor,
      })
    ).toThrowError(/Overlapping shift conflict/);

    const legacyDuty: StaffDutySchedule[] = [
      {
        id: 'leg-1',
        staffId: doc1.id,
        staffName: doc1.name,
        staffRole: 'Doctor',
        date: '2026-12-18',
        startTime: '10:00',
        endTime: '15:00',
        shiftType: 'Morning',
        status: 'Scheduled',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ];
    const s3 = createWorkforceShift({
      title: 'Mid-day Consultation',
      shiftCategory: 'Custom',
      branchId: 'branch-main',
      department: 'General Internal Medicine',
      date: '2026-12-18',
      startTime: '12:00',
      endTime: '16:00',
      requiredStaffCount: 1,
      actor: adminActor,
    });

    expect(() =>
      assignStaffToWorkforceShift({
        shift: s3,
        staffMember: doc1,
        existingWorkforceShifts: [s3],
        existingDutySchedules: legacyDuty,
        actor: adminActor,
      })
    ).toThrowError(/Duty roster overlap/);
  });

  it('4 & 5. computes staff availability and blocks assignment on approved leave or holiday closures without mutating leave/attendance', () => {
    const leaveRequests: StaffLeaveRequest[] = [
      {
        id: 'lv-1',
        staffId: doc1.id,
        staffName: doc1.name,
        staffRole: 'Doctor',
        leaveType: 'Casual',
        startDate: '2026-12-20',
        endDate: '2026-12-20',
        reason: 'Personal leave',
        status: 'Approved',
        appliedAt: '2026-12-05T00:00:00.000Z',
        reviewedAt: '2026-12-06T00:00:00.000Z',
      },
    ];
    const attendanceRecords: StaffAttendanceRecord[] = [
      {
        id: 'att-1',
        staffId: rec1.id,
        staffName: rec1.name,
        staffRole: 'Receptionist',
        date: '2026-12-20',
        status: 'Absent',
        createdAt: '2026-12-20T09:00:00.000Z',
        updatedAt: '2026-12-20T09:00:00.000Z',
      },
    ];
    const holidays: ClinicHolidayClosure[] = [
      {
        id: 'hol-1',
        name: 'Clinic Maintenance Closure',
        closureType: 'Clinic Holiday',
        date: '2026-12-25',
        branchScopeIds: ['branch-main'],
        reason: 'Scheduled facility maintenance closure',
        createdByUid: 'user-admin',
        createdByName: 'Clinic Admin',
        createdAt: '2026-12-01T00:00:00.000Z',
        active: true,
      },
    ];

    const availability = computeStaffAvailabilityForDate({
      staff: [doc1, pharm1, rec1],
      shifts: [],
      leaveRequests,
      attendanceRecords,
      date: '2026-12-20',
      branchId: 'branch-main',
    });

    expect(availability.find((a) => a.staffId === doc1.id)?.status).toBe('On Approved Leave');
    expect(availability.find((a) => a.staffId === rec1.id)?.status).toBe('Absent / Attendance Flagged');
    expect(availability.find((a) => a.staffId === pharm1.id)?.status).toBe('Available');

    // Overnight shift starting 2026-12-19 spills onto 2026-12-20 (when doc1 has Approved Leave)
    const overnightBeforeLeave = createWorkforceShift({
      title: 'Overnight Prior to Leave',
      shiftCategory: 'Night',
      branchId: 'branch-main',
      department: 'General Internal Medicine',
      date: '2026-12-19',
      startTime: '22:00',
      endTime: '06:00',
      requiredStaffCount: 1,
      actor: adminActor,
    });
    expect(() =>
      assignStaffToWorkforceShift({
        shift: overnightBeforeLeave,
        staffMember: doc1,
        existingWorkforceShifts: [],
        leaveRequests,
        actor: adminActor,
      })
    ).toThrowError(/Leave conflict/);

    // Ensure leave & attendance objects were never mutated
    expect(leaveRequests[0].status).toBe('Approved');
    expect(attendanceRecords[0].status).toBe('Absent');

    // Holiday closure blocks assignment unless allowHolidayOverride is true
    const holidayShift = createWorkforceShift({
      title: 'Holiday Shift',
      shiftCategory: 'Morning',
      branchId: 'branch-main',
      department: 'General Internal Medicine',
      date: '2026-12-25',
      startTime: '09:00',
      endTime: '13:00',
      requiredStaffCount: 1,
      actor: adminActor,
    });
    expect(() =>
      assignStaffToWorkforceShift({
        shift: holidayShift,
        staffMember: doc1,
        existingWorkforceShifts: [],
        holidays,
        actor: adminActor,
      })
    ).toThrowError(/Holiday conflict/);
  });

  it('6. enforces verified non-expired credentials strictly (blocks Submitted/Draft/Expired/Suspended)', () => {
    // doc1 has Verified non-expired Professional Registration -> passes
    const validCheck = hasVerifiedCredentialForTypes({
      staffUid: doc1.uid!,
      requiredCredentialTypes: ['Professional Registration'],
      staffCredentials: credentials,
      asOfDate: '2026-12-15',
    });
    expect(validCheck.valid).toBe(true);

    // doc3 only has 'Submitted' -> rejected
    const submittedCheck = hasVerifiedCredentialForTypes({
      staffUid: doc3Main.uid!,
      requiredCredentialTypes: ['Professional Registration'],
      staffCredentials: credentials,
      asOfDate: '2026-12-15',
    });
    expect(submittedCheck.valid).toBe(false);

    // pharm1 has Verified credential whose expiryDate (2026-06-01) is before 2026-12-15 -> rejected
    const expiredCheck = hasVerifiedCredentialForTypes({
      staffUid: pharm1.uid!,
      requiredCredentialTypes: ['Practice License'],
      staffCredentials: credentials,
      asOfDate: '2026-12-15',
    });
    expect(expiredCheck.valid).toBe(false);

    const regShift = createWorkforceShift({
      title: 'Licensed OPD Shift',
      shiftCategory: 'Morning',
      branchId: 'branch-main',
      department: 'General Internal Medicine',
      date: '2026-12-15',
      startTime: '08:00',
      endTime: '14:00',
      requiredStaffCount: 1,
      requiredCredentialTypes: ['Professional Registration'],
      actor: adminActor,
    });

    expect(() =>
      assignStaffToWorkforceShift({
        shift: regShift,
        staffMember: doc3Main,
        existingWorkforceShifts: [],
        staffCredentials: credentials,
        actor: adminActor,
      })
    ).toThrowError(/Credential eligibility failed/);
  });

  it('7. enforces branch and department eligibility on shift assignment', () => {
    const mainDoctorShift = createWorkforceShift({
      title: 'Main Branch Medicine Shift',
      shiftCategory: 'Morning',
      branchId: 'branch-main',
      department: 'General Internal Medicine',
      date: '2026-12-15',
      startTime: '08:00',
      endTime: '14:00',
      requiredStaffCount: 1,
      actor: adminActor,
    });

    // doc2WestOnly is only assigned to branch-west
    expect(() =>
      assignStaffToWorkforceShift({
        shift: mainDoctorShift,
        staffMember: doc2WestOnly,
        existingWorkforceShifts: [],
        actor: adminActor,
      })
    ).toThrowError(/Branch isolation error/);

    // pharm1 cannot be assigned to General Internal Medicine
    expect(() =>
      assignStaffToWorkforceShift({
        shift: mainDoctorShift,
        staffMember: pharm1,
        existingWorkforceShifts: [],
        actor: adminActor,
      })
    ).toThrowError(/not department-eligible/);
  });

  it('8. handles assignment removal (mandatory reason), reassignment, recurring generation (holiday skip) & schedule copy', () => {
    const baseShift = createWorkforceShift({
      title: 'OPD Morning',
      shiftCategory: 'Morning',
      branchId: 'branch-main',
      department: 'General Internal Medicine',
      date: '2026-12-14',
      startTime: '08:00',
      endTime: '14:00',
      requiredStaffCount: 1,
      initialStatus: 'Approved',
      actor: adminActor,
    });

    const assigned = assignStaffToWorkforceShift({
      shift: baseShift,
      staffMember: doc1,
      existingWorkforceShifts: [baseShift],
      staffCredentials: credentials,
      actor: adminActor,
    });

    expect(() =>
      removeStaffFromWorkforceShift({
        shift: assigned,
        staffUid: doc1.uid!,
        reason: '',
        actor: adminActor,
      })
    ).toThrowError(/mandatory/i);

    const reassigned = reassignStaffOnWorkforceShift({
      shift: assigned,
      fromStaffUid: doc1.uid!,
      toStaffMember: doc3Main,
      reason: 'Clinical conference reassignment',
      existingWorkforceShifts: [assigned],
      actor: adminActor,
    });
    const activeAfterReassign = reassigned.assignments.filter((a) => a.status === 'Assigned');
    expect(activeAfterReassign).toHaveLength(1);
    expect(activeAfterReassign[0].staffUid).toBe(doc3Main.uid);

    // Recurring skips holidays
    const holidays: ClinicHolidayClosure[] = [
      {
        id: 'hol-rec',
        name: 'Festival Holiday',
        closureType: 'Public Holiday',
        date: '2026-12-22',
        branchScopeIds: ['branch-main'],
        reason: 'Regional public holiday',
        createdByUid: 'user-admin',
        createdByName: 'Clinic Admin',
        createdAt: '2026-12-01T00:00:00.000Z',
        active: true,
      },
    ];
    const recurring = createRecurringWorkforceShifts({
      title: 'Daily OPD',
      shiftCategory: 'Morning',
      branchId: 'branch-main',
      department: 'General Internal Medicine',
      startDate: '2026-12-21',
      occurrences: 3,
      intervalDays: 1,
      startTime: '08:00',
      endTime: '14:00',
      requiredStaffCount: 1,
      skipClinicHolidays: true,
      holidays,
      actor: adminActor,
    });
    expect(recurring.createdShifts).toHaveLength(2);
    expect(recurring.skippedDates).toHaveLength(1);
    expect(recurring.skippedDates[0].date).toBe('2026-12-22');

    // Copy schedule shifts dates forward cleanly
    const copied = copyPreviousWorkforceSchedule({
      sourceShifts: [assigned],
      sourceStartDate: '2026-12-14',
      sourceEndDate: '2026-12-14',
      targetStartDate: '2026-12-21',
      preserveStaffAssignments: true,
      staffList: [doc1, doc3Main],
      existingWorkforceShifts: [assigned],
      staffCredentials: credentials,
      actor: adminActor,
    });
    expect(copied.copiedShifts).toHaveLength(1);
    expect(copied.copiedShifts[0].date).toBe('2026-12-21');
    expect(copied.copiedShifts[0].assignments[0].staffUid).toBe(doc1.uid);
  });

  it('9. manages Shift Swap and Replacement Requests with counterpart & manager approvals', () => {
    const s1 = assignStaffToWorkforceShift({
      shift: createWorkforceShift({
        title: 'Doc1 Morning',
        shiftCategory: 'Morning',
        branchId: 'branch-main',
        department: 'General Internal Medicine',
        date: '2026-12-28',
        startTime: '08:00',
        endTime: '14:00',
        requiredStaffCount: 1,
        actor: adminActor,
      }),
      staffMember: doc1,
      existingWorkforceShifts: [],
      actor: adminActor,
    });

    const s2 = assignStaffToWorkforceShift({
      shift: createWorkforceShift({
        title: 'Doc3 Evening',
        shiftCategory: 'Evening',
        branchId: 'branch-main',
        department: 'General Internal Medicine',
        date: '2026-12-29',
        startTime: '16:00',
        endTime: '22:00',
        requiredStaffCount: 1,
        actor: adminActor,
      }),
      staffMember: doc3Main,
      existingWorkforceShifts: [s1],
      actor: adminActor,
    });

    const swap = createShiftSwapRequest({
      requestType: 'Shift Swap',
      sourceShift: s1,
      targetShift: s2,
      requester: doc1,
      targetStaff: doc3Main,
      reason: 'Mutual schedule adjustment for CME workshop',
      actor: doctorMainActor,
    });
    expect(swap.status).toBe('Pending Counterpart');

    const accepted = respondToShiftSwapCounterpart({
      swap,
      accepted: true,
      notes: 'Agreed to swap dates',
      actor: { ...doctorMainActor, uid: doc3Main.uid!, name: doc3Main.name },
    });
    expect(accepted.status).toBe('Pending Manager Approval');

    const resolved = reviewShiftSwapRequest({
      swap: accepted,
      approved: true,
      sourceShift: s1,
      targetShift: s2,
      staffList: [doc1, doc3Main],
      existingWorkforceShifts: [s1, s2],
      actor: adminActor,
    });

    expect(resolved.updatedSwap.status).toBe('Approved');
    expect(
      resolved.updatedSourceShift?.assignments.find((a) => a.status === 'Assigned')?.staffUid
    ).toBe(doc3Main.uid);
    expect(
      resolved.updatedTargetShift?.assignments.find((a) => a.status === 'Assigned')?.staffUid
    ).toBe(doc1.uid);
    expect(resolved.updatedSwap.history.length).toBeGreaterThanOrEqual(3);
  });

  it('10. prevents concurrent double-assignment via optimistic assignmentLockVersion check', () => {
    const shift = createWorkforceShift({
      title: 'Concurrent Test Shift',
      shiftCategory: 'Morning',
      branchId: 'branch-main',
      department: 'General Internal Medicine',
      date: '2026-12-23',
      startTime: '08:00',
      endTime: '14:00',
      requiredStaffCount: 2,
      actor: adminActor,
    });

    const staleVersion = shift.assignmentLockVersion; // v1
    const afterFirstAssign = assignStaffToWorkforceShift({
      shift,
      staffMember: doc1,
      expectedLockVersion: staleVersion,
      existingWorkforceShifts: [shift],
      actor: adminActor,
    });
    expect(afterFirstAssign.assignmentLockVersion).toBe(2);

    // Second manager submits using stale v1 -> must fail
    expect(() =>
      assignStaffToWorkforceShift({
        shift: afterFirstAssign,
        staffMember: doc3Main,
        expectedLockVersion: staleVersion,
        existingWorkforceShifts: [afterFirstAssign],
        actor: adminActor,
      })
    ).toThrowError(/Concurrent modification conflict/);
  });

  it('11 & 12. enforces roster publication approvals, immutable roster snapshots, and blocks unauthorized modifications', () => {
    const draftShift = createWorkforceShift({
      title: 'Draft Morning',
      shiftCategory: 'Morning',
      branchId: 'branch-main',
      department: 'General Internal Medicine',
      date: '2026-12-26',
      startTime: '08:00',
      endTime: '14:00',
      requiredStaffCount: 1,
      initialStatus: 'Draft',
      actor: adminActor,
    });

    expect(() =>
      publishWorkforceRoster({
        branchId: 'branch-main',
        periodStart: '2026-12-26',
        periodEnd: '2026-12-26',
        shifts: [draftShift],
        existingRosters: [],
        autoApproveDrafts: false,
        actor: adminActor,
      })
    ).toThrowError(/not yet approved/);

    const approvedShift = reviewWorkforceShiftApproval({
      shift: draftShift,
      approved: true,
      actor: adminActor,
    });
    const assigned = assignStaffToWorkforceShift({
      shift: approvedShift,
      staffMember: doc1,
      existingWorkforceShifts: [approvedShift],
      actor: adminActor,
    });

    const pub = publishWorkforceRoster({
      branchId: 'branch-main',
      periodStart: '2026-12-26',
      periodEnd: '2026-12-26',
      shifts: [assigned],
      existingRosters: [],
      notes: 'Week 52 roster',
      actor: adminActor,
    });

    expect(pub.roster.immutable).toBe(true);
    expect(pub.roster.versionNumber).toBe(1);
    expect(pub.roster.shiftsSnapshot[0].assignedStaffUids).toEqual([doc1.uid]);
    const publishedShift = pub.publishedShifts[0];

    // Receptionist cannot amend published roster
    expect(() =>
      amendPublishedWorkforceShift({
        shift: publishedShift,
        endTime: '15:00',
        reason: 'Trying unauthorized edit',
        actor: receptionistMainActor,
      })
    ).toThrowError(/Unauthorized modification blocked/);

    // Admin amends published shift with formal reason -> immutable snapshot v1 remains intact
    const amended = amendPublishedWorkforceShift({
      shift: publishedShift,
      endTime: '15:00',
      reason: 'Extended OPD coverage for high seasonal demand',
      actor: adminActor,
    });
    expect(amended.rosterVersion).toBe(2);
    expect(pub.roster.shiftsSnapshot[0].endTime).toBe('14:00');
  });

  it('13. computes clinic-defined coverage gaps and analytics strictly distinct from attendance and statutory ratios', () => {
    const covTarget = configureWorkforceCoverageTarget({
      branchId: 'branch-main',
      department: 'General Internal Medicine',
      indicatorGroup: 'Doctor Availability',
      targetMinStaffPerShift: 1,
      targetDailyStaffCount: 2,
      actor: adminActor,
    });
    expect(covTarget.targetBasis).toBe('Clinic-Defined Operational Target');
    expect(WORKFORCE_SCHEDULING_DISCLOSURES.clinicDefinedTargetsNotice).toContain(
      'do NOT represent or replace statutory'
    );

    // Create 9 x 6h shifts = 54 scheduled hours for doc1 (triggers non-punitive >48h notice)
    const manyShifts = Array.from({ length: 9 }, (_, i) => {
      const day = String(10 + i).padStart(2, '0');
      const s = createWorkforceShift({
        title: `Day ${day} OPD`,
        shiftCategory: 'Morning',
        branchId: 'branch-main',
        department: 'General Internal Medicine',
        date: `2026-12-${day}`,
        startTime: '08:00',
        endTime: '14:00',
        requiredStaffCount: 2,
        actor: adminActor,
      });
      return assignStaffToWorkforceShift({
        shift: s,
        staffMember: doc1,
        existingWorkforceShifts: [],
        actor: adminActor,
      });
    });

    const summary = computeWorkforceAnalyticsSummary({
      shifts: manyShifts,
      coverageRequirements: [covTarget],
      swapRequests: [],
      leaveRequests: [],
      attendanceRecords: [],
      periodStart: '2026-12-10',
      periodEnd: '2026-12-20',
      branchId: 'branch-main',
    });

    expect(summary.totalShifts).toBe(9);
    expect(summary.unfilledShiftsCount).toBe(9); // 1 filled out of 2 required per shift
    expect(summary.scheduledStaffHours).toBe(54);
    expect(summary.recordedAttendanceDaysCount).toBe(0); // Never treats scheduled hours as attendance
    expect(summary.overtimeIndicatorStaffCount).toBe(1);
    expect(summary.departmentCoverage[0].targetBasis).toBe('Clinic-Defined Operational Target');
    expect(summary.departmentCoverage[0].status).toBe('Critical Gap'); // 9/18 = 50% < 60%
  });

  it('14. generates deduplicated scheduling notifications without background cron claims', () => {
    const unfilledShift = createWorkforceShift({
      title: 'Unfilled Pharmacy Evening',
      shiftCategory: 'Evening',
      branchId: 'branch-main',
      department: 'Pharmacy',
      date: '2026-12-12',
      startTime: '16:00',
      endTime: '22:00',
      requiredStaffCount: 1,
      actor: adminActor,
    });

    const firstPass = buildWorkforceSchedulingAlerts({
      shifts: [unfilledShift],
      existingNotifications: [],
      todayIso: '2026-12-11',
      actorUid: 'user-admin',
    });
    expect(firstPass).toHaveLength(1);
    expect(firstPass[0].type).toBe('unfilled_shift_alert');

    // Second pass with existingNotifications -> suppressed via deduplication
    const secondPass = buildWorkforceSchedulingAlerts({
      shifts: [unfilledShift],
      existingNotifications: firstPass,
      todayIso: '2026-12-11',
      actorUid: 'user-admin',
    });
    expect(secondPass).toHaveLength(0);

    const directNotif = createStaffSchedulingNotification({
      type: 'shift_assigned',
      recordId: unfilledShift.id,
      referenceCode: unfilledShift.shiftCode,
      branchId: 'branch-main',
      department: 'Pharmacy',
      recipientUid: pharm1.uid,
      details: 'Evening Pharmacy Shift',
    });
    expect(directNotif.category).toBe('staff_scheduling');
    expect(directNotif.actionModule).toBe('staffScheduling');
  });

  it('15. enforces strict RBAC and branch isolation across Admin, Doctor, Pharmacist, Receptionist, Accountant, and Patient', () => {
    expect(DEFAULT_ROLE_PERMISSIONS.Admin.staffScheduling.approve).toBe(true);
    expect(DEFAULT_ROLE_PERMISSIONS.Doctor.staffScheduling.view).toBe(true);
    expect(DEFAULT_ROLE_PERMISSIONS.Pharmacist.staffScheduling.view).toBe(true);
    expect(DEFAULT_ROLE_PERMISSIONS.Receptionist.staffScheduling.create).toBe(true);
    expect(DEFAULT_ROLE_PERMISSIONS.Receptionist.staffScheduling.approve).toBe(false);
    expect(
      Object.values(DEFAULT_ROLE_PERMISSIONS.Accountant.staffScheduling).every((v) => v === false)
    ).toBe(true);

    expect(() => assertStaffSchedulingViewAccess(patientActor)).toThrowError(/Patient Portal/);
    expect(canInitiateShiftSwap(receptionistMainActor)).toBe(true);
    expect(canInitiateShiftSwap(accountantActor)).toBe(false);
    expect(canManageWorkforceSchedules(receptionistMainActor, 'branch-main', 'Front Desk')).toBe(false);
    expect(canManageWorkforceSchedules(pharmacistMainActor, 'branch-main', 'Pharmacy')).toBe(true);
    expect(canManageWorkforceSchedules(pharmacistMainActor, 'branch-main', 'General Internal Medicine')).toBe(false);
    expect(canManageWorkforceSchedules(doctorMainActor, 'branch-west', 'General Internal Medicine')).toBe(false);
    expect(canStaffAccessBranch(doc1, 'branch-west')).toBe(false);
    expect(
      canStaffAccessBranch(
        { role: 'Admin', branchId: adminActor.branchId, branchIds: adminActor.branchIds },
        'branch-west'
      )
    ).toBe(true);
  });
});
