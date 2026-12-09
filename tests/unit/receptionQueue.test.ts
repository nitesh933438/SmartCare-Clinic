/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  assignConsultationRoom,
  buildCheckedInAppointmentPayload,
  buildPrivacySafeWaitingRoomDisplay,
  buildReceptionQueueNotification,
  canActorManageReceptionQueue,
  classifyArrivalTiming,
  computeReceptionDashboardMetrics,
  findExistingPatientForWalkIn,
  findNextAvailableWalkInSlot,
  getOrderedQueueForBranch,
  hasActiveDoctorConsultationConflict,
  INITIAL_CONSULTATION_ROOMS,
  ReceptionActor,
  searchPatientsByAuthorizedIdentifiers,
  selectNextPatientToCall,
  transitionQueueStatus,
  validateAppointmentCheckIn,
  validateRoomAssignment,
  validateWalkInEligibility,
} from '../../src/lib/receptionQueue';
import { INITIAL_BRANCH_OPERATING_CONFIGS, INITIAL_CLINIC_HOLIDAYS } from '../../src/lib/clinicCalendar';
import { shouldSuppressDuplicateNotification } from '../../src/lib/notifications';
import {
  Appointment,
  ClinicBranch,
  ClinicResource,
  DoctorSetting,
  Patient,
  ResourceBooking,
  StaffDutySchedule,
  StaffLeaveRequest,
} from '../../src/types/clinic';

// Fictional test fixtures only
const BRANCH_MAIN: ClinicBranch = {
  id: 'branch-main',
  code: 'MAIN',
  name: 'SmartCare Central Clinic',
  address: '10 Test Avenue',
  phone: '+91 80000 00001',
  email: 'main@smartcare-test.local',
  timezone: 'Asia/Kolkata',
  openingHours: '08:00 AM',
  closingHours: '08:00 PM',
  active: true,
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const BRANCH_NORTH: ClinicBranch = {
  id: 'branch-north',
  code: 'NORTH',
  name: 'SmartCare North Extension',
  address: '22 North Test Road',
  phone: '+91 80000 00002',
  email: 'north@smartcare-test.local',
  timezone: 'Asia/Kolkata',
  openingHours: '09:00 AM',
  closingHours: '06:00 PM',
  active: true,
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const DOC_AARAV: DoctorSetting = {
  id: 'doc-test-01',
  name: 'Dr. Aarav Test',
  department: 'General Internal Medicine',
  specialization: 'Internal Medicine',
  qualification: 'MBBS, MD',
  registrationNumber: 'TEST-REG-101',
  consultationFee: 500,
  workingHours: '09:00 AM - 05:00 PM',
  workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  slotDurationMinutes: 15,
  maxDailyCapacity: 30,
  branchIds: ['branch-main', 'branch-north'],
  active: true,
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const DOC_NORTH_ONLY: DoctorSetting = {
  id: 'doc-test-02',
  name: 'Dr. Kavita North',
  department: 'Pediatrics',
  specialization: 'Pediatrics',
  qualification: 'MBBS, DCH',
  registrationNumber: 'TEST-REG-202',
  consultationFee: 600,
  workingHours: '09:00 AM - 05:00 PM',
  workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  slotDurationMinutes: 15,
  maxDailyCapacity: 25,
  branchIds: ['branch-north'],
  active: true,
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const PATIENT_1: Patient = {
  id: 'pat-test-1',
  patientId: 'SC-TEST-1001',
  name: 'Rohan Fictional',
  phone: '+91 90000 11111',
  age: 34,
  gender: 'Male',
  bloodGroup: 'O+',
  address: 'Test Lane 1',
  allergies: ['Penicillin'],
  chronicConditions: ['Asthma'],
  emergencyContact: { name: 'Meera Fictional', relationship: 'Spouse', phone: '+91 90000 11112' },
  registrationDate: '2026-01-10',
  lastVisit: '2026-02-01',
  status: 'Active',
};

const PATIENT_2: Patient = {
  id: 'pat-test-2',
  patientId: 'SC-TEST-1002',
  name: 'Neha Sample',
  phone: '+91 90000 22222',
  age: 29,
  gender: 'Female',
  bloodGroup: 'A+',
  address: 'Test Lane 2',
  allergies: [],
  chronicConditions: [],
  emergencyContact: { name: 'Arjun Sample', relationship: 'Brother', phone: '+91 90000 22223' },
  registrationDate: '2026-02-15',
  lastVisit: '2026-02-20',
  status: 'Active',
};

const RECEPTIONIST_MAIN: ReceptionActor = {
  uid: 'uid-rec-main',
  name: 'Ria Desk',
  role: 'Receptionist',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const RECEPTIONIST_GLOBAL: ReceptionActor = {
  uid: 'uid-rec-global',
  name: 'Kiran Coordinator',
  role: 'Receptionist',
  branchId: 'branch-main',
  branchIds: ['branch-main', 'branch-north'],
};

const ADMIN_ACTOR: ReceptionActor = {
  uid: 'uid-admin-1',
  name: 'Admin Lead',
  role: 'Admin',
  branchId: 'branch-main',
  branchIds: ['branch-main', 'branch-north'],
};

const ACCOUNTANT_ACTOR: ReceptionActor = {
  uid: 'uid-acc-1',
  name: 'Accounts Staff',
  role: 'Accountant',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

function makeAppointment(overrides: Partial<Appointment> = {}): Appointment {
  return {
    id: 'apt-test-1',
    tokenNumber: 1,
    patientId: PATIENT_1.id,
    patientName: PATIENT_1.name,
    patientPhone: PATIENT_1.phone,
    doctorId: DOC_AARAV.id,
    doctorName: DOC_AARAV.name,
    department: DOC_AARAV.department,
    date: '2026-12-14', // Monday
    time: '10:00 AM',
    type: 'Consultation',
    status: 'Scheduled',
    symptoms: 'High fever and cough since yesterday',
    fee: 500,
    durationMinutes: 15,
    branchId: 'branch-main',
    bookingSource: 'Reception',
    ...overrides,
  };
}

describe('Phase 54 — Reception, Check-in, Queue & Privacy-Safe Waiting Display', () => {
  it('1. validates arrival timing (Early, On Time, Late) accurately in branch timezone', () => {
    // 10:00 AM IST on 2026-12-14 === 04:30:00Z
    const early = classifyArrivalTiming({
      appointmentDate: '2026-12-14',
      appointmentTime: '10:00 AM',
      arrivalIso: '2026-12-14T04:15:00.000Z', // 09:45 AM IST (-15m)
      branchTimezone: 'Asia/Kolkata',
    });
    expect(early.arrivalStatus).toBe('Early');
    expect(early.minutesDifference).toBe(-15);

    const onTime = classifyArrivalTiming({
      appointmentDate: '2026-12-14',
      appointmentTime: '10:00 AM',
      arrivalIso: '2026-12-14T04:35:00.000Z', // 10:05 AM IST (+5m)
      branchTimezone: 'Asia/Kolkata',
    });
    expect(onTime.arrivalStatus).toBe('On Time');

    const late = classifyArrivalTiming({
      appointmentDate: '2026-12-14',
      appointmentTime: '10:00 AM',
      arrivalIso: '2026-12-14T05:00:00.000Z', // 10:30 AM IST (+30m)
      branchTimezone: 'Asia/Kolkata',
    });
    expect(late.arrivalStatus).toBe('Late');
    expect(late.minutesDifference).toBe(30);
  });

  it('2. performs appointment check-in and prevents duplicate check-in', () => {
    const scheduled = makeAppointment({ status: 'Scheduled' });
    const arrivalIso = '2026-12-14T04:20:00.000Z';

    const payload = buildCheckedInAppointmentPayload({
      appointment: scheduled,
      actor: RECEPTIONIST_MAIN,
      expectedBranchId: 'branch-main',
      arrivalIso,
      branchTimezone: 'Asia/Kolkata',
      enterWaitingQueue: true,
    });

    expect(payload.updatedAppointment.status).toBe('Waiting');
    expect(payload.updatedAppointment.checkedInAt).toBe(arrivalIso);
    expect(payload.updatedAppointment.checkedInByUid).toBe(RECEPTIONIST_MAIN.uid);
    expect(payload.updatedAppointment.checkedInByName).toBe(RECEPTIONIST_MAIN.name);
    expect(payload.updatedAppointment.arrivalStatus).toBe('Early');

    // Re-checking in the already checked-in appointment must be blocked cleanly
    const dupCheck = validateAppointmentCheckIn({
      appointment: payload.updatedAppointment,
      actor: RECEPTIONIST_MAIN,
      expectedBranchId: 'branch-main',
      arrivalIso,
    });
    expect(dupCheck.valid).toBe(false);
    expect(dupCheck.isDuplicate).toBe(true);
    expect(dupCheck.reason).toContain('Duplicate check-in prevented');
  });

  it('3. enforces walk-in branch operating hours, holidays, and slot suggestions', () => {
    // Public holiday (Republic Day 2026-01-26) must block walk-ins
    const holidayValidation = validateWalkInEligibility({
      actor: RECEPTIONIST_MAIN,
      patient: PATIENT_1,
      branch: BRANCH_MAIN,
      doctor: DOC_AARAV,
      date: '2026-01-26',
      time: '10:00 AM',
      existingAppointments: [],
      operatingConfigs: INITIAL_BRANCH_OPERATING_CONFIGS,
      holidays: INITIAL_CLINIC_HOLIDAYS,
      dutySchedules: [],
      approvedLeaves: [],
      allDoctors: [DOC_AARAV],
    });
    expect(holidayValidation.valid).toBe(false);
    expect(holidayValidation.reason).toContain('closed');

    // Open day (Monday 2026-12-14) with existing 10:00 AM appointment suggests next open slot (10:15 AM)
    const suggested = findNextAvailableWalkInSlot({
      branch: BRANCH_MAIN,
      doctor: DOC_AARAV,
      date: '2026-12-14',
      existingAppointments: [makeAppointment({ time: '10:00 AM', status: 'Waiting' })],
      operatingConfigs: INITIAL_BRANCH_OPERATING_CONFIGS,
      holidays: INITIAL_CLINIC_HOLIDAYS,
      nowIso: '2026-12-14T04:30:00.000Z', // 10:00 AM IST
    });
    expect(suggested).toBe('10:15 AM');

    const validWalkIn = validateWalkInEligibility({
      actor: RECEPTIONIST_MAIN,
      patient: PATIENT_1,
      branch: BRANCH_MAIN,
      doctor: DOC_AARAV,
      date: '2026-12-14',
      time: suggested || '10:15 AM',
      existingAppointments: [],
      operatingConfigs: INITIAL_BRANCH_OPERATING_CONFIGS,
      holidays: INITIAL_CLINIC_HOLIDAYS,
      dutySchedules: [],
      approvedLeaves: [],
      allDoctors: [DOC_AARAV],
    });
    expect(validWalkIn.valid).toBe(true);
  });

  it('4. searches existing permanent patient profiles and reuses them without duplicating records', () => {
    const byCode = searchPatientsByAuthorizedIdentifiers([PATIENT_1, PATIENT_2], 'SC-TEST-1002');
    expect(byCode.map((p) => p.id)).toEqual(['pat-test-2']);

    const byPhoneTail = searchPatientsByAuthorizedIdentifiers([PATIENT_1, PATIENT_2], '11111');
    expect(byPhoneTail.map((p) => p.id)).toEqual(['pat-test-1']);

    const reused = findExistingPatientForWalkIn([PATIENT_1, PATIENT_2], {
      phone: '9000011111',
    });
    expect(reused?.id).toBe('pat-test-1');
    expect(reused?.patientId).toBe('SC-TEST-1001');
  });

  it('5. preserves token numbers and enforces FIFO calling + documented skip reason', () => {
    const q1 = makeAppointment({ id: 'apt-1', tokenNumber: 1, status: 'Waiting', time: '09:30 AM' });
    const q2 = makeAppointment({ id: 'apt-2', tokenNumber: 2, patientId: PATIENT_2.id, patientName: PATIENT_2.name, status: 'Waiting', time: '09:45 AM' });

    const ordered = getOrderedQueueForBranch({
      appointments: [q2, q1],
      branchId: 'branch-main',
      date: '2026-12-14',
    });
    expect(ordered.map((a) => a.tokenNumber)).toEqual([1, 2]);

    // Default FIFO selects Token #1
    const nextFifo = selectNextPatientToCall({
      appointments: [q2, q1],
      branchId: 'branch-main',
      date: '2026-12-14',
    });
    expect(nextFifo.target.id).toBe('apt-1');
    expect(nextFifo.wasOutOfOrder).toBe(false);

    // Calling #2 ahead of #1 without skipReason must throw
    expect(() =>
      selectNextPatientToCall({
        appointments: [q2, q1],
        branchId: 'branch-main',
        date: '2026-12-14',
        targetAppointmentId: 'apt-2',
      })
    ).toThrow(/skip reason/i);

    // Providing skipReason succeeds and records skippedTokens
    const withReason = selectNextPatientToCall({
      appointments: [q2, q1],
      branchId: 'branch-main',
      date: '2026-12-14',
      targetAppointmentId: 'apt-2',
      skipReason: 'Urgent triage referral',
    });
    expect(withReason.wasOutOfOrder).toBe(true);
    expect(withReason.skippedTokens).toEqual([1]);
  });

  it('6. enforces queue lifecycle transitions, recalls, temp unavailability, and terminal locks', () => {
    const waiting = makeAppointment({ status: 'Waiting', tokenNumber: 7 });

    // Waiting -> Called
    const called = transitionQueueStatus({
      appointment: waiting,
      nextStatus: 'Called',
      actor: RECEPTIONIST_MAIN,
      roomId: 'room-101',
      roomNumber: 'Consultation Room 101',
    });
    expect(called.updatedAppointment.status).toBe('Called');
    expect(called.updatedAppointment.tokenNumber).toBe(7);
    expect(called.actionKind).toBe('called');

    // Recall: Called -> Called preserves token & sets actionKind recalled
    const recalled = transitionQueueStatus({
      appointment: called.updatedAppointment,
      nextStatus: 'Called',
      actor: RECEPTIONIST_MAIN,
      reason: 'Second waiting-room announcement',
    });
    expect(recalled.actionKind).toBe('recalled');
    expect(recalled.updatedAppointment.tokenNumber).toBe(7);

    // Temporarily unavailable: Called -> Waiting requires mandatory reason
    expect(() =>
      transitionQueueStatus({
        appointment: called.updatedAppointment,
        nextStatus: 'Waiting',
        actor: RECEPTIONIST_MAIN,
      })
    ).toThrow(/reason/i);

    const pausedWait = transitionQueueStatus({
      appointment: called.updatedAppointment,
      nextStatus: 'Waiting',
      actor: RECEPTIONIST_MAIN,
      reason: 'Patient stepped out for lab sample',
    });
    expect(pausedWait.updatedAppointment.status).toBe('Waiting');
    expect(pausedWait.updatedAppointment.tokenNumber).toBe(7);
    expect(pausedWait.updatedAppointment.queueAdjustmentReason).toBe(
      'Patient stepped out for lab sample'
    );

    // Complete terminal lock
    const inConsult = transitionQueueStatus({
      appointment: called.updatedAppointment,
      nextStatus: 'In Consultation',
      actor: RECEPTIONIST_MAIN,
    });
    const completed = transitionQueueStatus({
      appointment: inConsult.updatedAppointment,
      nextStatus: 'Completed',
      actor: RECEPTIONIST_MAIN,
    });
    expect(() =>
      transitionQueueStatus({
        appointment: completed.updatedAppointment,
        nextStatus: 'Waiting',
        actor: ADMIN_ACTOR,
        reason: 'Attempt reopen',
        isManualAdjustment: true,
      })
    ).toThrow(/terminal/i);
  });

  it('7. handles No Show restrictions and documented manual reinstatement', () => {
    const called = makeAppointment({ status: 'Called', tokenNumber: 4 });
    const noShow = transitionQueueStatus({
      appointment: called,
      nextStatus: 'No Show',
      actor: RECEPTIONIST_MAIN,
      reason: 'No response after 3 calls',
    });
    expect(noShow.updatedAppointment.status).toBe('No Show');
    expect(noShow.actionKind).toBe('no_show');
    expect(noShow.updatedAppointment.noShowRecordedByName).toBe(RECEPTIONIST_MAIN.name);

    // Cannot jump from No Show straight to In Consultation
    expect(() =>
      transitionQueueStatus({
        appointment: noShow.updatedAppointment,
        nextStatus: 'In Consultation',
        actor: RECEPTIONIST_MAIN,
      })
    ).toThrow(/Invalid queue status transition/);

    // Reinstatement to Waiting requires explicit manual adjustment + reason
    expect(() =>
      transitionQueueStatus({
        appointment: noShow.updatedAppointment,
        nextStatus: 'Waiting',
        actor: RECEPTIONIST_MAIN,
        reason: 'Late return',
        isManualAdjustment: false,
      })
    ).toThrow(/manual adjustment/i);

    const reinstated = transitionQueueStatus({
      appointment: noShow.updatedAppointment,
      nextStatus: 'Waiting',
      actor: RECEPTIONIST_MAIN,
      reason: 'Patient returned and approved at reception',
      isManualAdjustment: true,
    });
    expect(reinstated.updatedAppointment.status).toBe('Waiting');
    expect(reinstated.updatedAppointment.tokenNumber).toBe(4);
  });

  it('8. blocks room conflicts, cross-branch room assignments, and maintenance rooms while preserving doctor', () => {
    const room101 = INITIAL_CONSULTATION_ROOMS.find((r) => r.id === 'room-101')!;
    const roomNorth = INITIAL_CONSULTATION_ROOMS.find((r) => r.id === 'room-north-201')!;
    const maintRoom: ClinicResource = {
      ...room101,
      id: 'room-maint',
      name: 'Room 105 Maint',
      maintenanceStatus: 'Under Maintenance',
    };

    const activeApt = makeAppointment({
      id: 'apt-active',
      tokenNumber: 1,
      status: 'In Consultation',
      assignedRoomId: room101.id,
      assignedRoomNumber: room101.name,
    });
    const waitingApt = makeAppointment({
      id: 'apt-wait',
      tokenNumber: 2,
      status: 'Waiting',
      time: '10:00 AM',
    });

    // Occupied room conflict
    const conflictCheck = validateRoomAssignment({
      appointment: waitingApt,
      room: room101,
      allAppointments: [activeApt, waitingApt],
      existingResourceBookings: [],
      activeMaintenance: [],
      actor: RECEPTIONIST_MAIN,
    });
    expect(conflictCheck.valid).toBe(false);
    expect(conflictCheck.reason).toContain('occupied');

    // Cross-branch room rejection
    const crossBranchRoom = validateRoomAssignment({
      appointment: waitingApt,
      room: roomNorth,
      allAppointments: [waitingApt],
      existingResourceBookings: [],
      activeMaintenance: [],
      actor: RECEPTIONIST_GLOBAL,
    });
    expect(crossBranchRoom.valid).toBe(false);
    expect(crossBranchRoom.reason).toContain('belongs to branch branch-north');

    // Maintenance room rejection
    const maintCheck = validateRoomAssignment({
      appointment: waitingApt,
      room: maintRoom,
      allAppointments: [waitingApt],
      existingResourceBookings: [],
      activeMaintenance: [],
      actor: RECEPTIONIST_MAIN,
    });
    expect(maintCheck.valid).toBe(false);
    expect(maintCheck.reason).toContain('maintenance');

    // Successful assignment to free room preserves doctorName & tokenNumber
    const room102 = INITIAL_CONSULTATION_ROOMS.find((r) => r.id === 'room-102')!;
    const existingBookings: ResourceBooking[] = [];
    const assigned = assignConsultationRoom({
      appointment: waitingApt,
      room: room102,
      allAppointments: [activeApt, waitingApt],
      existingResourceBookings: existingBookings,
      activeMaintenance: [],
      actor: RECEPTIONIST_MAIN,
      branchTimezone: 'Asia/Kolkata',
    });
    expect(assigned.updatedAppointment.assignedRoomId).toBe('room-102');
    expect(assigned.updatedAppointment.assignedRoomNumber).toBe('Room 102');
    expect(assigned.updatedAppointment.doctorName).toBe(DOC_AARAV.name);
    expect(assigned.updatedAppointment.tokenNumber).toBe(2);
    expect(assigned.booking.sourceModule).toBe('appointment');
  });

  it('9. validates doctor branch assignment, approved leave, duty schedule, and active consultation overlap', () => {
    const leave: StaffLeaveRequest = {
      id: 'leave-1',
      staffId: DOC_AARAV.id,
      staffName: DOC_AARAV.name,
      role: 'Doctor',
      leaveType: 'Casual',
      startDate: '2026-12-14',
      endDate: '2026-12-14',
      daysCount: 1,
      reason: 'Personal',
      status: 'Approved',
      appliedAt: '2026-12-01T00:00:00.000Z',
    };

    const onLeaveRes = validateWalkInEligibility({
      actor: RECEPTIONIST_MAIN,
      patient: PATIENT_1,
      branch: BRANCH_MAIN,
      doctor: DOC_AARAV,
      date: '2026-12-14',
      time: '10:30 AM',
      existingAppointments: [],
      operatingConfigs: INITIAL_BRANCH_OPERATING_CONFIGS,
      holidays: INITIAL_CLINIC_HOLIDAYS,
      dutySchedules: [],
      approvedLeaves: [leave],
      allDoctors: [DOC_AARAV],
    });
    expect(onLeaveRes.valid).toBe(false);
    expect(onLeaveRes.reason).toContain('approved leave');

    // Doctor not assigned to branch-main
    const unassignedDocRes = validateWalkInEligibility({
      actor: RECEPTIONIST_MAIN,
      patient: PATIENT_1,
      branch: BRANCH_MAIN,
      doctor: DOC_NORTH_ONLY,
      date: '2026-12-14',
      time: '10:30 AM',
      existingAppointments: [],
      operatingConfigs: INITIAL_BRANCH_OPERATING_CONFIGS,
      holidays: INITIAL_CLINIC_HOLIDAYS,
      dutySchedules: [],
      approvedLeaves: [],
      allDoctors: [DOC_AARAV, DOC_NORTH_ONLY],
    });
    expect(unassignedDocRes.valid).toBe(false);
    expect(unassignedDocRes.reason).toContain('not assigned');

    // Doctor active duty window mismatch
    const duty: StaffDutySchedule[] = [
      {
        id: 'duty-1',
        staffId: DOC_AARAV.id,
        staffName: DOC_AARAV.name,
        role: 'Doctor',
        date: '2026-12-14',
        shiftType: 'Morning',
        startTime: '09:00',
        endTime: '12:00',
        status: 'Scheduled',
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ];
    const outsideDuty = validateWalkInEligibility({
      actor: RECEPTIONIST_MAIN,
      patient: PATIENT_1,
      branch: BRANCH_MAIN,
      doctor: DOC_AARAV,
      date: '2026-12-14',
      time: '04:00 PM',
      existingAppointments: [],
      operatingConfigs: INITIAL_BRANCH_OPERATING_CONFIGS,
      holidays: INITIAL_CLINIC_HOLIDAYS,
      dutySchedules: duty,
      approvedLeaves: [],
      allDoctors: [DOC_AARAV],
    });
    expect(outsideDuty.valid).toBe(false);

    // Concurrent doctor consultation detection
    const docBusy = hasActiveDoctorConsultationConflict({
      appointments: [makeAppointment({ id: 'a1', tokenNumber: 1, status: 'In Consultation' })],
      targetAppointment: makeAppointment({ id: 'a2', tokenNumber: 2, status: 'Called' }),
    });
    expect(docBusy.conflict).toBe(true);
    expect(docBusy.conflictingToken).toBe(1);
  });

  it('10. enforces branch isolation and role permissions on check-in and queue transitions', () => {
    expect(canActorManageReceptionQueue(RECEPTIONIST_MAIN, 'edit')).toBe(true);
    expect(canActorManageReceptionQueue(ACCOUNTANT_ACTOR, 'edit')).toBe(false);
    expect(canActorManageReceptionQueue(ACCOUNTANT_ACTOR, 'create')).toBe(false);

    const northApt = makeAppointment({ id: 'apt-north', branchId: 'branch-north' });
    const crossBranchCheck = validateAppointmentCheckIn({
      appointment: northApt,
      actor: RECEPTIONIST_MAIN,
    });
    expect(crossBranchCheck.valid).toBe(false);
    expect(crossBranchCheck.reason).toContain('not authorized');

    const accountantCheck = validateAppointmentCheckIn({
      appointment: makeAppointment(),
      actor: ACCOUNTANT_ACTOR,
    });
    expect(accountantCheck.valid).toBe(false);
    expect(accountantCheck.reason).toContain('Insufficient permissions');
  });

  it('11. generates zero-PII waiting room display projection excluding all patient & clinical fields', () => {
    const sensitiveApt1 = makeAppointment({
      id: 'apt-s1',
      tokenNumber: 12,
      status: 'Called',
      patientName: 'Secret Patient Name',
      patientPhone: '+91 99999 88888',
      symptoms: 'Severe acute chest infection',
      assignedRoomNumber: 'Room 102',
      calledAt: '2026-12-14T05:05:00.000Z',
    });
    const sensitiveApt2 = makeAppointment({
      id: 'apt-s2',
      tokenNumber: 13,
      status: 'Waiting',
      patientName: 'Another Private Name',
      patientPhone: '+91 77777 66666',
      symptoms: 'Migraine aura',
    });

    const display = buildPrivacySafeWaitingRoomDisplay({
      appointments: [sensitiveApt2, sensitiveApt1],
      branchId: 'branch-main',
      branchName: BRANCH_MAIN.name,
      date: '2026-12-14',
    });

    expect(display.tokens).toHaveLength(2);
    expect(display.calledTokens[0].tokenNumber).toBe(12);
    expect(display.calledTokens[0].displayStatus).toBe('Serving Now');
    expect(display.waitingTokens[0].tokenNumber).toBe(13);

    const serialized = JSON.stringify(display);
    expect(serialized).not.toContain('Secret Patient Name');
    expect(serialized).not.toContain('Another Private Name');
    expect(serialized).not.toContain('99999');
    expect(serialized).not.toContain('77777');
    expect(serialized).not.toContain('chest infection');
    expect(serialized).not.toContain('Migraine');
    expect(serialized).not.toContain('patientId');
    expect(serialized).not.toContain('patientName');
    expect(serialized).not.toContain('patientPhone');
    expect(serialized).not.toContain('symptoms');
  });

  it('12. builds privacy-safe, idempotent reception notifications without clinical details', () => {
    const apt = makeAppointment({
      id: 'apt-notif-1',
      tokenNumber: 9,
      assignedRoomNumber: 'Room 102',
      calledAt: '2026-12-14T05:10:00.000Z',
    });
    const notif = buildReceptionQueueNotification({
      type: 'queue_token_called',
      appointment: apt,
      branchCode: 'MAIN',
      createdByUid: RECEPTIONIST_MAIN.uid,
    });

    expect(notif.title).toContain('#9');
    expect(notif.message).toContain('Room 102');
    expect(notif.message).not.toContain(PATIENT_1.name);
    expect(notif.message).not.toContain(PATIENT_1.phone);
    expect(notif.message).not.toContain('fever');
    expect(notif.dedupKey).toContain('queue_token_called__apt-notif-1');

    // Duplicate notification within 60-minute window is suppressed (returns existing record)
    const suppressed = shouldSuppressDuplicateNotification([notif], notif, 60);
    expect(suppressed?.id).toBe(notif.id);

    // Distinct token event is not suppressed
    const otherNotif = buildReceptionQueueNotification({
      type: 'queue_token_called',
      appointment: { ...apt, id: 'apt-notif-2', tokenNumber: 10 },
      branchCode: 'MAIN',
      createdByUid: RECEPTIONIST_MAIN.uid,
    });
    expect(shouldSuppressDuplicateNotification([notif], otherNotif, 60)).toBeNull();
  });

  it('13. computes wait-time averages and reception dashboard summary metrics accurately', () => {
    const sampleApts: Appointment[] = [
      makeAppointment({
        id: 'm1',
        tokenNumber: 1,
        status: 'Completed',
        checkedInAt: '2026-12-14T04:00:00.000Z',
        calledAt: '2026-12-14T04:15:00.000Z', // 15m wait
      }),
      makeAppointment({
        id: 'm2',
        tokenNumber: 2,
        status: 'Called',
        isWalkIn: true,
        bookingSource: 'Walk-in',
        checkedInAt: '2026-12-14T04:10:00.000Z',
        calledAt: '2026-12-14T04:35:00.000Z', // 25m wait
      }),
      makeAppointment({
        id: 'm3',
        tokenNumber: 3,
        status: 'Waiting',
        checkedInAt: '2026-12-14T04:30:00.000Z', // wait till nowIso 04:50Z => 20m wait
      }),
      makeAppointment({
        id: 'm4',
        tokenNumber: 4,
        status: 'No Show',
      }),
      makeAppointment({
        id: 'm5',
        tokenNumber: 5,
        status: 'Cancelled',
      }),
      // Different branch must be excluded when filtering branch-main
      makeAppointment({
        id: 'm6',
        tokenNumber: 1,
        branchId: 'branch-north',
        status: 'In Consultation',
      }),
    ];

    const metrics = computeReceptionDashboardMetrics({
      appointments: sampleApts,
      branchId: 'branch-main',
      date: '2026-12-14',
      nowIso: '2026-12-14T04:50:00.000Z',
    });

    expect(metrics.expectedCount).toBe(4); // m1, m2, m3, m4 (excludes cancelled & north branch)
    expect(metrics.arrivedCount).toBe(3);
    expect(metrics.waitingCount).toBe(1);
    expect(metrics.calledCount).toBe(1);
    expect(metrics.walkInCount).toBe(1);
    expect(metrics.noShowCount).toBe(1);
    expect(metrics.completedCount).toBe(1);
    expect(metrics.averageWaitMinutes).toBe(20); // (15 + 25 + 20) / 3 = 20
  });

  it('14. prevents duplicate active walk-in bookings and allows idempotent same-appointment room updates', () => {
    const activeSameDay = makeAppointment({
      id: 'apt-existing-today',
      patientId: PATIENT_1.id,
      doctorId: DOC_AARAV.id,
      doctorName: DOC_AARAV.name,
      date: '2026-12-14',
      time: '10:00 AM',
      status: 'Waiting',
    });

    const dupWalkIn = validateWalkInEligibility({
      actor: RECEPTIONIST_MAIN,
      patient: PATIENT_1,
      branch: BRANCH_MAIN,
      doctor: DOC_AARAV,
      date: '2026-12-14',
      time: '11:00 AM',
      existingAppointments: [activeSameDay],
      operatingConfigs: INITIAL_BRANCH_OPERATING_CONFIGS,
      holidays: INITIAL_CLINIC_HOLIDAYS,
      dutySchedules: [],
      approvedLeaves: [],
      allDoctors: [DOC_AARAV],
    });
    expect(dupWalkIn.valid).toBe(false);
    expect(dupWalkIn.reason).toContain('already has active Token');

    // Updating/re-confirming the same room on the same appointment remains idempotent (cancels prior self booking cleanly)
    const room102 = INITIAL_CONSULTATION_ROOMS.find((r) => r.id === 'room-102')!;
    const firstAssign = assignConsultationRoom({
      appointment: activeSameDay,
      room: room102,
      allAppointments: [activeSameDay],
      existingResourceBookings: [],
      activeMaintenance: [],
      actor: RECEPTIONIST_MAIN,
      branchTimezone: 'Asia/Kolkata',
    });
    const secondAssign = assignConsultationRoom({
      appointment: firstAssign.updatedAppointment,
      room: room102,
      allAppointments: [firstAssign.updatedAppointment],
      existingResourceBookings: firstAssign.updatedBookings,
      activeMaintenance: [],
      actor: RECEPTIONIST_MAIN,
      branchTimezone: 'Asia/Kolkata',
    });
    expect(secondAssign.updatedAppointment.assignedRoomId).toBe('room-102');
    expect(secondAssign.updatedBookings.filter((b) => b.status === 'Booked')).toHaveLength(1);
  });
});
