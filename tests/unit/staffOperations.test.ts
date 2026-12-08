import { describe, it, expect } from 'vitest';
import {
  validateShiftOverlap,
  processStaffCheckIn,
  processStaffCheckOut,
  applyAttendanceCorrection,
  validateStaffLeaveRequest,
  isDoctorAvailableForAppointment,
  getStaffDashboardMetrics,
} from '../../src/lib/staffOperations';
import {
  StaffDutySchedule,
  StaffAttendanceRecord,
  StaffLeaveRequest,
  StaffMember,
  Doctor,
  StaffRole,
} from '../../src/types/clinic';

describe('Phase 27 — Staff Attendance, Duty Scheduling & Clinic Operations Unit Tests', () => {
  const today = '2026-06-01';

  it('prevents overlapping shift duty schedules for the same staff member', () => {
    const existingSchedules: StaffDutySchedule[] = [
      {
        id: 'sched-1',
        staffId: 'st-1',
        staffName: 'Dr. Rajesh Sharma',
        staffRole: 'Doctor',
        date: today,
        shift: 'Morning (8 AM - 2 PM)',
        startTime: '08:00',
        endTime: '14:00',
        status: 'Scheduled',
        createdBy: 'Admin',
        createdAt: today,
      },
    ];

    // Attempt to schedule an overlapping shift 12:00 - 16:00
    const overlapResult = validateShiftOverlap({
      existingSchedules,
      staffId: 'st-1',
      date: today,
      startTime: '12:00',
      endTime: '16:00',
    });

    expect(overlapResult.hasConflict).toBe(true);
    expect(overlapResult.conflictingSchedule?.id).toBe('sched-1');

    // Non-overlapping evening shift 14:00 - 20:00
    const nonOverlapResult = validateShiftOverlap({
      existingSchedules,
      staffId: 'st-1',
      date: today,
      startTime: '14:00',
      endTime: '20:00',
    });

    expect(nonOverlapResult.hasConflict).toBe(false);
  });

  it('prevents duplicate check-in on the same day', () => {
    const existingRecord: StaffAttendanceRecord = {
      id: 'att-1',
      staffId: 'st-1',
      staffName: 'Dr. Rajesh Sharma',
      staffRole: 'Doctor',
      date: today,
      checkInTime: '08:05',
      status: 'Present',
      createdAt: today,
      updatedAt: today,
    };

    expect(() =>
      processStaffCheckIn({
        staffId: 'st-1',
        staffName: 'Dr. Rajesh Sharma',
        staffRole: 'Doctor',
        date: today,
        checkInTime: '08:10',
        existingRecordToday: existingRecord,
      })
    ).toThrowError(/Duplicate check-in prevented/i);
  });

  it('rejects check-out without prior check-in', () => {
    const uninitializedRecord = undefined as unknown as StaffAttendanceRecord;

    expect(() =>
      processStaffCheckOut({
        record: uninitializedRecord,
        checkOutTime: '14:00',
      })
    ).toThrowError(/Cannot check out without an active check-in record/i);
  });

  it('calculates late arrival when checking in past shift start grace period', () => {
    const schedule: StaffDutySchedule = {
      id: 'sched-1',
      staffId: 'st-3',
      staffName: 'Priya Nair',
      staffRole: 'Pharmacist',
      date: today,
      shift: 'Morning (8 AM - 2 PM)',
      startTime: '08:00',
      endTime: '14:00',
      status: 'Scheduled',
      createdBy: 'Admin',
      createdAt: today,
    };

    const record = processStaffCheckIn({
      staffId: 'st-3',
      staffName: 'Priya Nair',
      staffRole: 'Pharmacist',
      date: today,
      checkInTime: '08:30', // 30 mins after 08:00
      scheduleForToday: schedule,
    });

    expect(record.status).toBe('Late');
    expect(record.isLate).toBe(true);
    expect(record.lateMinutes).toBe(30);
  });

  it('enforces authorized role and mandatory justification for attendance correction', () => {
    const attendance: StaffAttendanceRecord = {
      id: 'att-1',
      staffId: 'st-4',
      staffName: 'Amit Verma',
      staffRole: 'Receptionist',
      date: today,
      checkInTime: '09:00',
      status: 'Present',
      createdAt: today,
      updatedAt: today,
    };

    const receptionistActor = { uid: 'u-4', name: 'Amit Verma', role: 'Receptionist' as StaffRole };

    // Non-admin cannot correct
    expect(() =>
      applyAttendanceCorrection({
        record: attendance,
        newCheckIn: '08:00',
        reason: 'Forgot to swipe card',
        actor: receptionistActor,
      })
    ).toThrowError(/only an Administrator can manually correct/i);

    const adminActor = { uid: 'u-admin', name: 'Admin User', role: 'Admin' as StaffRole };

    // Short reason rejected
    expect(() =>
      applyAttendanceCorrection({
        record: attendance,
        newCheckIn: '08:00',
        reason: 'ok',
        actor: adminActor,
      })
    ).toThrowError(/detailed justification/i);

    // Valid admin correction
    const corrected = applyAttendanceCorrection({
      record: attendance,
      newCheckIn: '08:00',
      reason: 'Biometric device network failure at front gate',
      actor: adminActor,
    });

    expect(corrected.checkInTime).toBe('08:00');
    expect(corrected.manualCorrection?.correctedByName).toBe('Admin User');
    expect(corrected.manualCorrection?.previousCheckIn).toBe('09:00');
  });

  it('validates leave request date consistency and prevents overlapping leaves', () => {
    const existingLeaves: StaffLeaveRequest[] = [
      {
        id: 'l-1',
        staffId: 'st-2',
        staffName: 'Dr. Sneha Kulkarni',
        staffRole: 'Doctor',
        leaveType: 'Casual',
        startDate: '2026-06-10',
        endDate: '2026-06-12',
        daysCount: 3,
        reason: 'Family event',
        status: 'Approved',
        appliedAt: '2026-06-01',
      },
    ];

    // Overlapping leave 2026-06-11 to 2026-06-15
    const overlapRes = validateStaffLeaveRequest({
      staffId: 'st-2',
      startDate: '2026-06-11',
      endDate: '2026-06-15',
      existingLeaves,
    });
    expect(overlapRes.valid).toBe(false);
    expect(overlapRes.error).toMatch(/Conflicting leave request/i);

    // Reversed dates
    const invalidDates = validateStaffLeaveRequest({
      staffId: 'st-2',
      startDate: '2026-06-20',
      endDate: '2026-06-15',
      existingLeaves,
    });
    expect(invalidDates.valid).toBe(false);
  });

  it('blocks appointment availability when doctor is on approved leave', () => {
    const approvedLeaves: StaffLeaveRequest[] = [
      {
        id: 'l-1',
        staffId: 'st-2',
        staffName: 'Dr. Sneha Kulkarni',
        staffRole: 'Doctor',
        leaveType: 'Casual',
        startDate: '2026-06-10',
        endDate: '2026-06-12',
        daysCount: 3,
        reason: 'Conference',
        status: 'Approved',
        appliedAt: '2026-06-01',
      },
    ];

    const availability = isDoctorAvailableForAppointment({
      doctorName: 'Dr. Sneha Kulkarni',
      doctorId: 'st-2',
      date: '2026-06-11',
      time: '10:00',
      doctorSchedules: [],
      approvedLeaves,
      clinicDoctors: [],
    });

    expect(availability.available).toBe(false);
    expect(availability.reason).toMatch(/approved leave/i);
  });

  it('computes staff dashboard operations metrics correctly', () => {
    const staff: StaffMember[] = [
      {
        id: 'st-1',
        employeeId: 'SC-1',
        name: 'Dr. Sharma',
        role: 'Doctor',
        designation: 'Physician',
        department: 'General',
        phone: '123',
        email: 'doc@clinic.com',
        shift: 'Morning (8 AM - 2 PM)',
        status: 'On Duty',
        employmentStatus: 'Active',
        joiningDate: '2022-01-01',
        createdAt: '2022-01-01',
        updatedAt: '2022-01-01',
      },
      {
        id: 'st-2',
        employeeId: 'SC-2',
        name: 'Priya',
        role: 'Pharmacist',
        designation: 'Pharmacist',
        department: 'Pharmacy',
        phone: '456',
        email: 'priya@clinic.com',
        shift: 'Morning (8 AM - 2 PM)',
        status: 'On Duty',
        employmentStatus: 'Active',
        joiningDate: '2022-01-01',
        createdAt: '2022-01-01',
        updatedAt: '2022-01-01',
      },
    ];

    const schedules: StaffDutySchedule[] = [
      {
        id: 'sch-1',
        staffId: 'st-1',
        staffName: 'Dr. Sharma',
        staffRole: 'Doctor',
        date: today,
        shift: 'Morning (8 AM - 2 PM)',
        startTime: '08:00',
        endTime: '14:00',
        status: 'Scheduled',
        createdBy: 'Admin',
        createdAt: today,
      },
    ];

    const attendance: StaffAttendanceRecord[] = [
      {
        id: 'att-1',
        staffId: 'st-1',
        staffName: 'Dr. Sharma',
        staffRole: 'Doctor',
        date: today,
        checkInTime: '08:25',
        status: 'Late',
        isLate: true,
        lateMinutes: 25,
        createdAt: today,
        updatedAt: today,
      },
    ];

    const leaves: StaffLeaveRequest[] = [
      {
        id: 'l-1',
        staffId: 'st-2',
        staffName: 'Priya',
        staffRole: 'Pharmacist',
        leaveType: 'Sick',
        startDate: today,
        endDate: today,
        daysCount: 1,
        reason: 'Flu',
        status: 'Approved',
        appliedAt: today,
      },
    ];

    const metrics = getStaffDashboardMetrics({
      staff,
      dutySchedules: schedules,
      attendanceRecords: attendance,
      leaveRequests: leaves,
      todayIso: today,
    });

    expect(metrics.totalActiveStaff).toBe(2);
    expect(metrics.scheduledTodayCount).toBe(1);
    expect(metrics.presentCount).toBe(1);
    expect(metrics.lateCount).toBe(1);
    expect(metrics.onLeaveCount).toBe(1);
  });
});
