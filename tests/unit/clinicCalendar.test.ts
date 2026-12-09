import { describe, it, expect } from 'vitest';
import {
  validateOperatingIntervals,
  getWeekdayFromDate,
  getEffectiveBranchOperatingHours,
  getBranchHolidayClosureForDate,
  isBranchOpenOnDateAndTime,
  validateAppointmentCalendarEligibility,
  detectAffectedAppointmentsOnScheduleChange,
  aggregateCalendarOperationalMetrics,
  DEFAULT_WEEKLY_HOURS,
  INITIAL_BRANCH_OPERATING_CONFIGS,
  INITIAL_CLINIC_HOLIDAYS,
} from '../../src/lib/clinicCalendar';
import {
  ClinicBranch,
  DoctorSetting,
  ClinicHolidayClosure,
  BranchOperatingHoursConfig,
  Appointment,
  StaffLeaveRequest,
} from '../../src/types/clinic';

describe('Phase 53 Clinic Operating Hours, Holidays & Scheduling Calendar', () => {
  const mockBranches: ClinicBranch[] = [
    {
      id: 'branch-main',
      code: 'MAIN',
      name: 'Main City Clinic',
      address: '123 Health Ave',
      phone: '555-0100',
      email: 'main@clinic.com',
      openingHours: '09:00',
      closingHours: '20:00',
      timezone: 'Asia/Kolkata',
      active: true,
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'branch-east',
      code: 'EAST',
      name: 'Eastside Branch',
      address: '456 East Blvd',
      phone: '555-0200',
      email: 'east@clinic.com',
      openingHours: '09:00',
      closingHours: '17:00',
      timezone: 'Asia/Kolkata',
      active: true,
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const mockDoctor: DoctorSetting = {
    id: 'doc-1',
    staffId: 'user-02',
    branchId: 'branch-main',
    name: 'Dr. Rajesh Sharma',
    qualification: 'MBBS, MD',
    registrationNumber: 'MCI-12345',
    specialization: 'Internal Medicine',
    department: 'General Internal Medicine',
    consultationFee: 500,
    workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    workingHours: '09:00 - 17:00',
    slotDurationMinutes: 15,
    maxDailyCapacity: 30,
    active: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  it('1. Validates daily operating intervals and detects overlapping or inverted intervals', () => {
    // Valid multiple intervals in one day
    const validIntervals = [
      { start: '09:00', end: '13:00' },
      { start: '16:00', end: '20:00' },
    ];
    expect(validateOperatingIntervals(validIntervals).valid).toBe(true);

    // Inverted interval (start >= end)
    const invertedIntervals = [{ start: '14:00', end: '11:00' }];
    const resInverted = validateOperatingIntervals(invertedIntervals);
    expect(resInverted.valid).toBe(false);
    expect(resInverted.reason).toContain('must precede end time');

    // Overlapping intervals
    const overlapping = [
      { start: '09:00', end: '13:00' },
      { start: '12:30', end: '17:00' },
    ];
    const resOverlapping = validateOperatingIntervals(overlapping);
    expect(resOverlapping.valid).toBe(false);
    expect(resOverlapping.reason).toContain('intervals overlap');
  });

  it('2. Correctly determines weekday and respects weekly closed days and multiple daily shifts', () => {
    // 2026-03-01 was a Sunday
    expect(getWeekdayFromDate('2026-03-01')).toBe('Sunday');
    // 2026-03-02 was a Monday
    expect(getWeekdayFromDate('2026-03-02')).toBe('Monday');

    // Sunday check on default config -> closed
    const sundayCheck = isBranchOpenOnDateAndTime({
      branchId: 'branch-main',
      date: '2026-03-01',
      time: '10:00 AM',
      configs: INITIAL_BRANCH_OPERATING_CONFIGS,
      holidays: [],
      fallbackBranch: mockBranches[0],
    });
    expect(sundayCheck.isOpen).toBe(false);
    expect(sundayCheck.reason).toContain('weekly closed day');

    // Monday morning check (10:00 AM) -> open
    const mondayMorning = isBranchOpenOnDateAndTime({
      branchId: 'branch-main',
      date: '2026-03-02',
      time: '10:00 AM',
      configs: INITIAL_BRANCH_OPERATING_CONFIGS,
      holidays: [],
      fallbackBranch: mockBranches[0],
    });
    expect(mondayMorning.isOpen).toBe(true);

    // Monday afternoon inter-shift break (14:30 / 2:30 PM) -> closed
    const mondayBreak = isBranchOpenOnDateAndTime({
      branchId: 'branch-main',
      date: '2026-03-02',
      time: '02:30 PM',
      configs: INITIAL_BRANCH_OPERATING_CONFIGS,
      holidays: [],
      fallbackBranch: mockBranches[0],
    });
    expect(mondayBreak.isOpen).toBe(false);
    expect(mondayBreak.reason).toContain('outside branch operating intervals');

    // Monday evening shift (18:00 / 6:00 PM) -> open
    const mondayEvening = isBranchOpenOnDateAndTime({
      branchId: 'branch-main',
      date: '2026-03-02',
      time: '06:00 PM',
      configs: INITIAL_BRANCH_OPERATING_CONFIGS,
      holidays: [],
      fallbackBranch: mockBranches[0],
    });
    expect(mondayEvening.isOpen).toBe(true);
  });

  it('3. Handles holidays, branch-specific closures, emergency closures and half-days', () => {
    const holidays: ClinicHolidayClosure[] = [
      {
        id: 'hol-1',
        name: 'Republic Day',
        closureType: 'Public Holiday',
        date: '2026-01-26',
        branchScopeIds: [], // All branches
        reason: 'National Holiday',
        createdByUid: 'admin-1',
        createdByName: 'Admin',
        createdAt: '2026-01-01T00:00:00.000Z',
        active: true,
      },
      {
        id: 'hol-2',
        name: 'Emergency Pipe Repair',
        closureType: 'Emergency Closure',
        date: '2026-04-10',
        branchScopeIds: ['branch-east'], // East branch only
        reason: 'Plumbing leak',
        createdByUid: 'admin-1',
        createdByName: 'Admin',
        createdAt: '2026-04-09T00:00:00.000Z',
        active: true,
      },
      {
        id: 'hol-3',
        name: 'Festival Half-Day',
        closureType: 'Half-Day Closure',
        date: '2026-05-15',
        halfDayInterval: { start: '09:00', end: '13:00' },
        branchScopeIds: ['branch-main'],
        reason: 'Staff Celebration',
        createdByUid: 'admin-1',
        createdByName: 'Admin',
        createdAt: '2026-05-01T00:00:00.000Z',
        active: true,
      },
    ];

    // Public holiday applies to all branches
    const pubHolMain = isBranchOpenOnDateAndTime({
      branchId: 'branch-main',
      date: '2026-01-26',
      time: '10:00 AM',
      configs: INITIAL_BRANCH_OPERATING_CONFIGS,
      holidays,
    });
    expect(pubHolMain.isOpen).toBe(false);
    expect(pubHolMain.reason).toContain('Republic Day');

    // Emergency closure applies only to branch-east
    const emEast = isBranchOpenOnDateAndTime({
      branchId: 'branch-east',
      date: '2026-04-10',
      time: '10:00 AM',
      configs: INITIAL_BRANCH_OPERATING_CONFIGS,
      holidays,
    });
    expect(emEast.isOpen).toBe(false);
    expect(emEast.reason).toContain('Emergency Pipe Repair');

    const emMain = isBranchOpenOnDateAndTime({
      branchId: 'branch-main',
      date: '2026-04-10',
      time: '10:00 AM',
      configs: INITIAL_BRANCH_OPERATING_CONFIGS,
      holidays,
    });
    // branch-main is unaffected by branch-east's emergency closure
    expect(emMain.isOpen).toBe(true);

    // Half-day closure: morning is open, afternoon is closed
    const halfDayMorning = isBranchOpenOnDateAndTime({
      branchId: 'branch-main',
      date: '2026-05-15',
      time: '10:30 AM',
      configs: INITIAL_BRANCH_OPERATING_CONFIGS,
      holidays,
    });
    expect(halfDayMorning.isOpen).toBe(true);

    const halfDayEvening = isBranchOpenOnDateAndTime({
      branchId: 'branch-main',
      date: '2026-05-15',
      time: '05:00 PM',
      configs: INITIAL_BRANCH_OPERATING_CONFIGS,
      holidays,
    });
    expect(halfDayEvening.isOpen).toBe(false);
  });

  it('4. Validates appointment scheduling with doctor leave and working days', () => {
    const leaveRequests: StaffLeaveRequest[] = [
      {
        id: 'leave-1',
        staffId: 'user-02',
        staffName: 'Dr. Rajesh Sharma',
        role: 'Doctor',
        leaveType: 'Casual',
        startDate: '2026-06-10',
        endDate: '2026-06-12',
        reason: 'Personal',
        status: 'Approved',
        appliedAt: '2026-06-01T00:00:00.000Z',
      },
    ];

    // Attempt booking during doctor's approved leave
    const leaveCheck = validateAppointmentCalendarEligibility({
      branch: mockBranches[0],
      doctor: mockDoctor,
      date: '2026-06-11',
      time: '10:00 AM',
      configs: INITIAL_BRANCH_OPERATING_CONFIGS,
      holidays: [],
      approvedLeaves: leaveRequests,
    });
    expect(leaveCheck.eligible).toBe(false);
    expect(leaveCheck.reason).toContain('approved leave');

    // Attempt booking on doctor non-working day
    const doctorLimitedDays: DoctorSetting = {
      ...mockDoctor,
      workingDays: ['Mon', 'Wed', 'Fri'],
    };
    // 2026-06-02 is a Tuesday
    const nonWorkingDayCheck = validateAppointmentCalendarEligibility({
      branch: mockBranches[0],
      doctor: doctorLimitedDays,
      date: '2026-06-02',
      time: '10:00 AM',
      configs: INITIAL_BRANCH_OPERATING_CONFIGS,
      holidays: [],
      approvedLeaves: [],
    });
    expect(nonWorkingDayCheck.eligible).toBe(false);
    expect(nonWorkingDayCheck.reason).toContain('not scheduled to work');
  });

  it('5. Detects affected future bookings when operating hours change without silently modifying them', () => {
    const mockAppointments: Appointment[] = [
      {
        id: 'apt-f1',
        tokenNumber: 1,
        patientId: 'p-1',
        patientName: 'Test Patient',
        patientPhone: '555-1234',
        doctorId: 'doc-1',
        doctorName: 'Dr. Rajesh Sharma',
        department: 'General Internal Medicine',
        date: '2026-07-06', // Monday
        time: '07:00 PM', // 19:00 (evening)
        type: 'Consultation',
        status: 'Scheduled',
        symptoms: 'Fever',
        fee: 500,
        branchId: 'branch-main',
      },
      {
        id: 'apt-f2',
        tokenNumber: 2,
        patientId: 'p-2',
        patientName: 'Test Patient 2',
        patientPhone: '555-5678',
        doctorId: 'doc-1',
        doctorName: 'Dr. Rajesh Sharma',
        department: 'General Internal Medicine',
        date: '2026-07-06',
        time: '10:00 AM',
        type: 'Consultation',
        status: 'Scheduled',
        symptoms: 'Checkup',
        fee: 500,
        branchId: 'branch-main',
      },
    ];

    // Propose changing branch-main Monday hours to morning only (09:00 - 13:00)
    const newConfigs: BranchOperatingHoursConfig[] = [
      {
        id: 'cfg-new',
        branchId: 'branch-main',
        timezone: 'Asia/Kolkata',
        weeklyHours: [
          {
            dayOfWeek: 'Monday',
            isOpen: true,
            intervals: [{ start: '09:00', end: '13:00' }], // Closed in evening
          },
        ],
        active: true,
        updatedAt: '2026-07-01T00:00:00.000Z',
      },
    ];

    const conflictResult = detectAffectedAppointmentsOnScheduleChange({
      appointments: mockAppointments,
      branchId: 'branch-main',
      newConfigs,
      holidays: [],
      referenceDate: '2026-07-01',
    });

    expect(conflictResult.count).toBe(1);
    expect(conflictResult.affectedAppointments[0].id).toBe('apt-f1');
    expect(conflictResult.affectedAppointments[0].time).toBe('07:00 PM');
  });

  it('6. Aggregates calendar operational metrics across branches with zero PII', () => {
    const summary = aggregateCalendarOperationalMetrics({
      startDate: '2026-03-01',
      endDate: '2026-03-07',
      branches: mockBranches,
      configs: INITIAL_BRANCH_OPERATING_CONFIGS,
      holidays: INITIAL_CLINIC_HOLIDAYS,
      appointments: [],
    });

    expect(summary.openDaysCount).toBeGreaterThan(0);
    expect(summary.closedDaysCount).toBeGreaterThan(0); // Sundays are closed
    expect(summary.byBranch.length).toBe(2);
    expect(JSON.stringify(summary)).not.toContain('Patient');
  });
});
