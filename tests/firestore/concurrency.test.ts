import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc } from 'firebase/firestore';
import {
  buildAppointmentSlotId,
  buildDoctorDayScheduleId,
  buildQueueCounterId,
} from '../../src/lib/patientPortal';
import type {
  Appointment,
  AppointmentSlotRecord,
  DoctorDayScheduleRecord,
  QueueCounterRecord,
} from '../../src/types/clinic';
import {
  asModularFirestore,
  createClinicTestEnvironment,
  seedClinicIdentities,
  TEST_DOCTORS,
  TEST_USERS,
} from './emulatorHelpers';
import {
  txBookAppointment,
  txCancelAppointment,
  txRescheduleAppointment,
} from './appointmentTxService';

const TEST_DATE = '2026-12-20';

describe('Firestore Transaction & Concurrency Suite (Emulator)', () => {
  let testEnv: RulesTestEnvironment;

  beforeAll(async () => {
    testEnv = await createClinicTestEnvironment();
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await seedClinicIdentities(testEnv);
  });

  afterAll(async () => {
    if (testEnv) {
      await testEnv.cleanup();
    }
  });

  const staffDbA = () =>
    asModularFirestore(
      testEnv.authenticatedContext(TEST_USERS.receptionist.uid, {
        email: TEST_USERS.receptionist.email,
        email_verified: true,
      })
    );

  const staffDbB = () =>
    asModularFirestore(
      testEnv.authenticatedContext(TEST_USERS.admin.uid, {
        email: TEST_USERS.admin.email,
        email_verified: true,
      })
    );

  it('allows only one winner when two clients book the exact same doctor and time simultaneously', async () => {
    const dbA = staffDbA();
    const dbB = staffDbB();

    const results = await Promise.allSettled([
      txBookAppointment(dbA, {
        id: 'apt-race-1',
        patientId: TEST_USERS.patient1.patientDocId,
        patientName: TEST_USERS.patient1.name,
        patientPhone: TEST_USERS.patient1.phone,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        department: TEST_DOCTORS.sharma.department,
        date: TEST_DATE,
        time: '10:00 AM',
        durationMinutes: 15,
      }),
      txBookAppointment(dbB, {
        id: 'apt-race-2',
        patientId: TEST_USERS.patient2.patientDocId,
        patientName: TEST_USERS.patient2.name,
        patientPhone: TEST_USERS.patient2.phone,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        department: TEST_DOCTORS.sharma.department,
        date: TEST_DATE,
        time: '10:00 AM',
        durationMinutes: 15,
      }),
    ]);

    const fulfilled = results.filter(
      (r): r is PromiseFulfilledResult<Appointment> => r.status === 'fulfilled'
    );
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const winner = fulfilled[0].value;
    const loserId = winner.id === 'apt-race-1' ? 'apt-race-2' : 'apt-race-1';

    const slotId = buildAppointmentSlotId(TEST_DOCTORS.sharma.name, TEST_DATE, '10:00 AM');
    const counterId = buildQueueCounterId(TEST_DOCTORS.sharma.id, TEST_DATE);
    const scheduleId = buildDoctorDayScheduleId(TEST_DOCTORS.sharma.id, TEST_DATE);

    const [slotSnap, counterSnap, scheduleSnap, loserSnap] = await Promise.all([
      getDoc(doc(dbA, 'appointmentSlots', slotId)),
      getDoc(doc(dbA, 'queueCounters', counterId)),
      getDoc(doc(dbA, 'doctorDaySchedules', scheduleId)),
      getDoc(doc(dbA, 'appointments', loserId)),
    ]);

    expect((slotSnap.data() as AppointmentSlotRecord).status).toBe('Booked');
    expect((slotSnap.data() as AppointmentSlotRecord).appointmentId).toBe(winner.id);
    expect((counterSnap.data() as QueueCounterRecord).nextSequence).toBe(2);
    expect((scheduleSnap.data() as DoctorDayScheduleRecord).bookedIntervals).toHaveLength(1);
    expect(loserSnap.exists()).toBe(false);
  });

  it('rejects one booking when two clients concurrently book overlapping durations (10:00-10:30 vs 10:15-10:45)', async () => {
    const dbA = staffDbA();
    const dbB = staffDbB();

    const results = await Promise.allSettled([
      txBookAppointment(dbA, {
        id: 'apt-ov-1',
        patientId: TEST_USERS.patient1.patientDocId,
        patientName: TEST_USERS.patient1.name,
        patientPhone: TEST_USERS.patient1.phone,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        department: TEST_DOCTORS.sharma.department,
        date: TEST_DATE,
        time: '10:00 AM',
        durationMinutes: 30,
      }),
      txBookAppointment(dbB, {
        id: 'apt-ov-2',
        patientId: TEST_USERS.patient2.patientDocId,
        patientName: TEST_USERS.patient2.name,
        patientPhone: TEST_USERS.patient2.phone,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        department: TEST_DOCTORS.sharma.department,
        date: TEST_DATE,
        time: '10:15 AM',
        durationMinutes: 30,
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const scheduleId = buildDoctorDayScheduleId(TEST_DOCTORS.sharma.id, TEST_DATE);
    const counterId = buildQueueCounterId(TEST_DOCTORS.sharma.id, TEST_DATE);
    const [scheduleSnap, counterSnap] = await Promise.all([
      getDoc(doc(dbA, 'doctorDaySchedules', scheduleId)),
      getDoc(doc(dbA, 'queueCounters', counterId)),
    ]);

    expect((scheduleSnap.data() as DoctorDayScheduleRecord).bookedIntervals).toHaveLength(1);
    expect((counterSnap.data() as QueueCounterRecord).nextSequence).toBe(2);
  });

  it('allocates unique sequential tokens without duplicates under concurrent same-doctor/day queue bookings', async () => {
    const dbA = staffDbA();
    const dbB = staffDbB();

    const [apt1, apt2] = await Promise.all([
      txBookAppointment(dbA, {
        id: 'apt-seq-1',
        patientId: TEST_USERS.patient1.patientDocId,
        patientName: TEST_USERS.patient1.name,
        patientPhone: TEST_USERS.patient1.phone,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        department: TEST_DOCTORS.sharma.department,
        date: TEST_DATE,
        time: '09:00 AM',
        durationMinutes: 15,
      }),
      txBookAppointment(dbB, {
        id: 'apt-seq-2',
        patientId: TEST_USERS.patient2.patientDocId,
        patientName: TEST_USERS.patient2.name,
        patientPhone: TEST_USERS.patient2.phone,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        department: TEST_DOCTORS.sharma.department,
        date: TEST_DATE,
        time: '11:00 AM',
        durationMinutes: 15,
      }),
    ]);

    const tokens = [apt1.tokenNumber, apt2.tokenNumber].sort((a, b) => a - b);
    expect(tokens).toEqual([1, 2]);

    const counterId = buildQueueCounterId(TEST_DOCTORS.sharma.id, TEST_DATE);
    const scheduleId = buildDoctorDayScheduleId(TEST_DOCTORS.sharma.id, TEST_DATE);
    const [counterSnap, scheduleSnap] = await Promise.all([
      getDoc(doc(dbA, 'queueCounters', counterId)),
      getDoc(doc(dbA, 'doctorDaySchedules', scheduleId)),
    ]);

    expect((counterSnap.data() as QueueCounterRecord).nextSequence).toBe(3);
    expect((scheduleSnap.data() as DoctorDayScheduleRecord).bookedIntervals).toHaveLength(2);
  });

  it('returns the exact existing appointment without double-incrementing when the same idempotencyKey is submitted repeatedly', async () => {
    const db = staffDbA();
    const idemKey = 'idem_booking_repeat_001';

    const baseParams = {
      patientId: TEST_USERS.patient1.patientDocId,
      patientName: TEST_USERS.patient1.name,
      patientPhone: TEST_USERS.patient1.phone,
      doctorId: TEST_DOCTORS.sharma.id,
      doctorName: TEST_DOCTORS.sharma.name,
      department: TEST_DOCTORS.sharma.department,
      date: TEST_DATE,
      time: '09:30 AM',
      durationMinutes: 15,
      idempotencyKey: idemKey,
    };

    const [first, second] = await Promise.all([
      txBookAppointment(db, baseParams),
      txBookAppointment(db, baseParams),
    ]);
    const third = await txBookAppointment(db, baseParams);

    expect(second.id).toBe(first.id);
    expect(third.id).toBe(first.id);
    expect(first.tokenNumber).toBe(1);
    expect(second.tokenNumber).toBe(1);
    expect(third.tokenNumber).toBe(1);

    const counterId = buildQueueCounterId(TEST_DOCTORS.sharma.id, TEST_DATE);
    const scheduleId = buildDoctorDayScheduleId(TEST_DOCTORS.sharma.id, TEST_DATE);
    const [counterSnap, scheduleSnap] = await Promise.all([
      getDoc(doc(db, 'queueCounters', counterId)),
      getDoc(doc(db, 'doctorDaySchedules', scheduleId)),
    ]);

    expect((counterSnap.data() as QueueCounterRecord).nextSequence).toBe(2);
    expect((scheduleSnap.data() as DoctorDayScheduleRecord).bookedIntervals).toHaveLength(1);
  });

  it('serializes rescheduling racing with another client booking the destination slot cleanly', async () => {
    const dbA = staffDbA();
    const dbB = staffDbB();

    const original = await txBookAppointment(dbA, {
      id: 'apt-move-1',
      patientId: TEST_USERS.patient1.patientDocId,
      patientName: TEST_USERS.patient1.name,
      patientPhone: TEST_USERS.patient1.phone,
      doctorId: TEST_DOCTORS.sharma.id,
      doctorName: TEST_DOCTORS.sharma.name,
      department: TEST_DOCTORS.sharma.department,
      date: TEST_DATE,
      time: '10:00 AM',
      durationMinutes: 15,
    });

    const race = await Promise.allSettled([
      txRescheduleAppointment(dbA, {
        appointmentId: original.id,
        newDate: TEST_DATE,
        newTime: '11:00 AM',
        rescheduleKey: 'resched-race-key-1',
      }),
      txBookAppointment(dbB, {
        id: 'apt-competing-dest',
        patientId: TEST_USERS.patient2.patientDocId,
        patientName: TEST_USERS.patient2.name,
        patientPhone: TEST_USERS.patient2.phone,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        department: TEST_DOCTORS.sharma.department,
        date: TEST_DATE,
        time: '11:00 AM',
        durationMinutes: 15,
      }),
    ]);

    const fulfilled = race.filter((r) => r.status === 'fulfilled');
    const rejected = race.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const slot1000Id = buildAppointmentSlotId(TEST_DOCTORS.sharma.name, TEST_DATE, '10:00 AM');
    const slot1100Id = buildAppointmentSlotId(TEST_DOCTORS.sharma.name, TEST_DATE, '11:00 AM');
    const scheduleId = buildDoctorDayScheduleId(TEST_DOCTORS.sharma.id, TEST_DATE);

    const [aptMoveSnap, slot1000Snap, slot1100Snap, scheduleSnap] = await Promise.all([
      getDoc(doc(dbA, 'appointments', original.id)),
      getDoc(doc(dbA, 'appointmentSlots', slot1000Id)),
      getDoc(doc(dbA, 'appointmentSlots', slot1100Id)),
      getDoc(doc(dbA, 'doctorDaySchedules', scheduleId)),
    ]);

    const scheduleData = scheduleSnap.data() as DoctorDayScheduleRecord;
    const slot1100 = slot1100Snap.data() as AppointmentSlotRecord;
    const slot1000 = slot1000Snap.data() as AppointmentSlotRecord;

    if (aptMoveSnap.data()?.time === '11:00 AM') {
      // Reschedule won destination 11:00 AM and preserved Token #1
      expect(aptMoveSnap.data()?.tokenNumber).toBe(1);
      expect(slot1000.status).toBe('Cancelled');
      expect(slot1100.status).toBe('Booked');
      expect(slot1100.appointmentId).toBe(original.id);
      expect(scheduleData.bookedIntervals).toHaveLength(1);
    } else {
      // Competing booking won 11:00 AM; original remained safely at 10:00 AM
      expect(aptMoveSnap.data()?.time).toBe('10:00 AM');
      expect(slot1000.status).toBe('Booked');
      expect(slot1000.appointmentId).toBe(original.id);
      expect(slot1100.status).toBe('Booked');
      expect(slot1100.appointmentId).toBe('apt-competing-dest');
      expect(scheduleData.bookedIntervals).toHaveLength(2);
    }
  });

  it('maintains slot, schedule, and appointment consistency when cancellation races with a new booking', async () => {
    const dbA = staffDbA();
    const dbB = staffDbB();

    const initial = await txBookAppointment(dbA, {
      id: 'apt-cancel-race',
      patientId: TEST_USERS.patient1.patientDocId,
      patientName: TEST_USERS.patient1.name,
      patientPhone: TEST_USERS.patient1.phone,
      doctorId: TEST_DOCTORS.sharma.id,
      doctorName: TEST_DOCTORS.sharma.name,
      department: TEST_DOCTORS.sharma.department,
      date: TEST_DATE,
      time: '04:00 PM',
      durationMinutes: 15,
    });

    const [cancelResult, bookResult] = await Promise.allSettled([
      txCancelAppointment(dbA, initial.id, 15),
      txBookAppointment(dbB, {
        id: 'apt-rebook-after-cancel',
        patientId: TEST_USERS.patient2.patientDocId,
        patientName: TEST_USERS.patient2.name,
        patientPhone: TEST_USERS.patient2.phone,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        department: TEST_DOCTORS.sharma.department,
        date: TEST_DATE,
        time: '04:00 PM',
        durationMinutes: 15,
      }),
    ]);

    expect(cancelResult.status).toBe('fulfilled');

    const slotId = buildAppointmentSlotId(TEST_DOCTORS.sharma.name, TEST_DATE, '04:00 PM');
    const scheduleId = buildDoctorDayScheduleId(TEST_DOCTORS.sharma.id, TEST_DATE);
    const counterId = buildQueueCounterId(TEST_DOCTORS.sharma.id, TEST_DATE);

    const [cancelledSnap, slotSnap, scheduleSnap, counterSnap] = await Promise.all([
      getDoc(doc(dbA, 'appointments', initial.id)),
      getDoc(doc(dbA, 'appointmentSlots', slotId)),
      getDoc(doc(dbA, 'doctorDaySchedules', scheduleId)),
      getDoc(doc(dbA, 'queueCounters', counterId)),
    ]);

    expect(cancelledSnap.data()?.status).toBe('Cancelled');

    if (bookResult.status === 'fulfilled') {
      // Cancellation committed first -> new booking validly reclaimed 04:00 PM with Token #2
      expect(bookResult.value.tokenNumber).toBe(2);
      expect((slotSnap.data() as AppointmentSlotRecord).status).toBe('Booked');
      expect((slotSnap.data() as AppointmentSlotRecord).appointmentId).toBe(
        'apt-rebook-after-cancel'
      );
      expect((scheduleSnap.data() as DoctorDayScheduleRecord).bookedIntervals).toHaveLength(1);
      expect((counterSnap.data() as QueueCounterRecord).nextSequence).toBe(3);
    } else {
      // Booking attempted while slot was still active -> rejected cleanly and slot is Cancelled
      expect((slotSnap.data() as AppointmentSlotRecord).status).toBe('Cancelled');
      expect((slotSnap.data() as AppointmentSlotRecord).appointmentId).toBe('');
      expect((scheduleSnap.data() as DoctorDayScheduleRecord).bookedIntervals).toHaveLength(0);
      expect((counterSnap.data() as QueueCounterRecord).nextSequence).toBe(2);
    }
  });
});
