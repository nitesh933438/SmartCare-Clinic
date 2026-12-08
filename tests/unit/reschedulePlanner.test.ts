import { describe, expect, it } from 'vitest';
import {
  buildAppointmentSlotId,
  buildQueueCounterId,
  getAppointmentCoveredSlots,
  isAppointmentTimeOverlapping,
  planAppointmentReschedule,
} from '../../src/lib/patientPortal';

describe('Pure Appointment Queue & Reschedule Planner (Non-Emulator Unit Tests)', () => {
  const baseApt = {
    id: 'apt-100',
    tokenNumber: 4,
    doctorId: 'doc-1',
    doctorName: 'Dr. Rajesh Sharma',
    department: 'General Internal Medicine',
    date: '2026-12-10',
    time: '10:00 AM',
    status: 'Scheduled' as const,
    durationMinutes: 15,
  };

  it('preserves token when rescheduling time only for the same doctor and same date', () => {
    const plan = planAppointmentReschedule({
      currentAppointment: baseApt,
      targetDoctorName: 'Dr. Rajesh Sharma',
      targetDoctorId: 'doc-1',
      targetDepartment: 'General Internal Medicine',
      oldStableDoctorKey: 'doc-1',
      targetStableDoctorKey: 'doc-1',
      newDate: '2026-12-10',
      newTime: '11:30 AM',
      destinationCounterNextSequence: 8,
      rescheduleKey: 'rkey-1',
    });

    expect(plan.isAlreadyApplied).toBe(false);
    expect(plan.isDoctorChanged).toBe(false);
    expect(plan.isDateChanged).toBe(false);
    expect(plan.requiresNewToken).toBe(false);
    expect(plan.assignedToken).toBe(4);
    expect(plan.nextDestinationCounterSequence).toBeNull();
    expect(plan.slotsToRelease[0].slotId).toBe(
      buildAppointmentSlotId('Dr. Rajesh Sharma', '2026-12-10', '10:00 AM')
    );
    expect(plan.newSlots[0].slotId).toBe(
      buildAppointmentSlotId('Dr. Rajesh Sharma', '2026-12-10', '11:30 AM')
    );
  });

  it('allocates a new destination counter token for same doctor on a different date', () => {
    const plan = planAppointmentReschedule({
      currentAppointment: baseApt,
      targetDoctorName: 'Dr. Rajesh Sharma',
      targetDoctorId: 'doc-1',
      targetDepartment: 'General Internal Medicine',
      oldStableDoctorKey: 'doc-1',
      targetStableDoctorKey: 'doc-1',
      newDate: '2026-12-11',
      newTime: '10:00 AM',
      destinationCounterNextSequence: 3,
      rescheduleKey: 'rkey-2',
    });

    expect(plan.isDoctorChanged).toBe(false);
    expect(plan.isDateChanged).toBe(true);
    expect(plan.requiresNewToken).toBe(true);
    expect(plan.assignedToken).toBe(3);
    expect(plan.nextDestinationCounterSequence).toBe(4);
    expect(plan.destinationCounterId).toBe(buildQueueCounterId('doc-1', '2026-12-11'));
  });

  it('allocates a new destination doctor token on same-date doctor transfer', () => {
    const plan = planAppointmentReschedule({
      currentAppointment: baseApt,
      targetDoctorName: 'Dr. Priya Nair',
      targetDoctorId: 'doc-2',
      targetDepartment: 'Pediatrics',
      oldStableDoctorKey: 'doc-1',
      targetStableDoctorKey: 'doc-2',
      newDate: '2026-12-10',
      newTime: '10:00 AM',
      destinationCounterNextSequence: 6,
      rescheduleKey: 'rkey-3',
    });

    expect(plan.isDoctorChanged).toBe(true);
    expect(plan.isDateChanged).toBe(false);
    expect(plan.requiresNewToken).toBe(true);
    expect(plan.assignedToken).toBe(6);
    expect(plan.nextDestinationCounterSequence).toBe(7);
    expect(plan.destDepartment).toBe('Pediatrics');
    expect(plan.destinationCounterId).toBe(buildQueueCounterId('doc-2', '2026-12-10'));
  });

  it('allocates a new token when both doctor and date change', () => {
    const plan = planAppointmentReschedule({
      currentAppointment: baseApt,
      targetDoctorName: 'Dr. Priya Nair',
      targetDoctorId: 'doc-2',
      targetDepartment: 'Pediatrics',
      oldStableDoctorKey: 'doc-1',
      targetStableDoctorKey: 'doc-2',
      newDate: '2026-12-12',
      newTime: '02:30 PM',
      existingMaxTokenOnDestination: 2,
      rescheduleKey: 'rkey-4',
    });

    expect(plan.isDoctorChanged).toBe(true);
    expect(plan.isDateChanged).toBe(true);
    expect(plan.requiresNewToken).toBe(true);
    expect(plan.assignedToken).toBe(3);
    expect(plan.nextDestinationCounterSequence).toBe(4);
    expect(plan.destinationCounterId).toBe(buildQueueCounterId('doc-2', '2026-12-12'));
  });

  it('treats both explicit key and already-applied state retries as idempotent no-ops', () => {
    const committed = {
      ...baseApt,
      doctorId: 'doc-2',
      doctorName: 'Dr. Priya Nair',
      department: 'Pediatrics',
      date: '2026-12-10',
      time: '10:00 AM',
      tokenNumber: 6,
      rescheduleKey: 'rkey-3',
    };

    const withKey = planAppointmentReschedule({
      currentAppointment: committed,
      targetDoctorName: 'Dr. Priya Nair',
      targetDoctorId: 'doc-2',
      oldStableDoctorKey: 'doc-2',
      targetStableDoctorKey: 'doc-2',
      newDate: '2026-12-10',
      newTime: '10:00 AM',
      destinationCounterNextSequence: 7,
      rescheduleKey: 'rkey-3',
    });
    expect(withKey.isAlreadyApplied).toBe(true);
    expect(withKey.requiresNewToken).toBe(false);
    expect(withKey.assignedToken).toBe(6);
    expect(withKey.nextDestinationCounterSequence).toBeNull();

    const withoutKey = planAppointmentReschedule({
      currentAppointment: { ...committed, rescheduleKey: undefined },
      targetDoctorName: 'Dr. Priya Nair',
      targetDoctorId: 'doc-2',
      oldStableDoctorKey: 'doc-2',
      targetStableDoctorKey: 'doc-2',
      newDate: '2026-12-10',
      newTime: '10:00 AM',
      destinationCounterNextSequence: 7,
    });
    expect(withoutKey.isAlreadyApplied).toBe(true);
    expect(withoutKey.requiresNewToken).toBe(false);
    expect(withoutKey.assignedToken).toBe(6);
  });

  it('rejects terminal appointments and detects duration overlaps', () => {
    expect(() =>
      planAppointmentReschedule({
        currentAppointment: { ...baseApt, status: 'Completed' },
        oldStableDoctorKey: 'doc-1',
        targetStableDoctorKey: 'doc-1',
        newDate: '2026-12-11',
        newTime: '10:00 AM',
      })
    ).toThrow();

    expect(() =>
      planAppointmentReschedule({
        currentAppointment: { ...baseApt, status: 'Cancelled' },
        oldStableDoctorKey: 'doc-1',
        targetStableDoctorKey: 'doc-1',
        newDate: '2026-12-11',
        newTime: '10:00 AM',
      })
    ).toThrow();

    expect(isAppointmentTimeOverlapping('10:00 AM', 30, '10:15 AM', 30)).toBe(true);
    expect(isAppointmentTimeOverlapping('10:00 AM', 30, '10:30 AM', 30)).toBe(false);
    expect(getAppointmentCoveredSlots('Dr. Rajesh Sharma', '2026-12-10', '10:00 AM', 30, 15)).toHaveLength(2);
  });
});
