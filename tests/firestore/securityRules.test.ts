import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import {
  buildAppointmentSlotId,
  buildDoctorDayScheduleId,
  buildQueueCounterId,
} from '../../src/lib/patientPortal';
import {
  asModularFirestore,
  createClinicTestEnvironment,
  seedClinicIdentities,
  TEST_DOCTORS,
  TEST_USERS,
} from './emulatorHelpers';

const DATE_A = '2026-12-15';
const TIME_1000 = '10:00 AM';
const TIME_1015 = '10:15 AM';
const TIME_1100 = '11:00 AM';

describe('Firestore Security Rules Suite (Emulator)', () => {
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

  const staffCtx = () =>
    asModularFirestore(
      testEnv.authenticatedContext(TEST_USERS.receptionist.uid, {
        email: TEST_USERS.receptionist.email,
        email_verified: true,
      })
    );

  const patient1Ctx = () =>
    asModularFirestore(
      testEnv.authenticatedContext(TEST_USERS.patient1.uid, {
        email: TEST_USERS.patient1.email,
        email_verified: true,
      })
    );

  const patient2Ctx = () =>
    asModularFirestore(
      testEnv.authenticatedContext(TEST_USERS.patient2.uid, {
        email: TEST_USERS.patient2.email,
        email_verified: true,
      })
    );

  const unauthCtx = () => asModularFirestore(testEnv.unauthenticatedContext());

  async function seedScheduledAppointment(params: {
    appointmentId: string;
    patientDocId?: string;
    patientUid?: string;
    doctorId?: string;
    doctorName?: string;
    date?: string;
    time?: string;
    tokenNumber?: number;
    status?: 'Scheduled' | 'In Consultation' | 'Completed' | 'Cancelled';
    startMinutes?: number;
    endMinutes?: number;
  }) {
    const doctorId = params.doctorId ?? TEST_DOCTORS.sharma.id;
    const doctorName = params.doctorName ?? TEST_DOCTORS.sharma.name;
    const date = params.date ?? DATE_A;
    const time = params.time ?? TIME_1000;
    const tokenNumber = params.tokenNumber ?? 1;
    const status = params.status ?? 'Scheduled';
    const startMinutes = params.startMinutes ?? 600;
    const endMinutes = params.endMinutes ?? 615;
    const slotId = buildAppointmentSlotId(doctorName, date, time);
    const counterId = buildQueueCounterId(doctorId, date);
    const scheduleId = buildDoctorDayScheduleId(doctorId, date);

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = asModularFirestore(ctx);
      await setDoc(doc(db, 'appointments', params.appointmentId), {
        id: params.appointmentId,
        tokenNumber,
        patientId: params.patientDocId ?? TEST_USERS.patient1.patientDocId,
        patientName: TEST_USERS.patient1.name,
        patientPhone: TEST_USERS.patient1.phone,
        ...(params.patientUid ? { patientUid: params.patientUid } : {}),
        doctorId,
        doctorName,
        department: TEST_DOCTORS.sharma.department,
        date,
        time,
        type: 'Consultation',
        status,
        symptoms: 'Fever',
        fee: 500,
        bookingSource: params.patientUid ? 'Patient Portal' : 'Reception',
        durationMinutes: endMinutes - startMinutes,
      });

      if (status === 'Scheduled' || status === 'In Consultation') {
        await setDoc(doc(db, 'appointmentSlots', slotId), {
          id: slotId,
          doctorId,
          doctorName,
          date,
          time,
          status: 'Booked',
          appointmentId: params.appointmentId,
          updatedAt: '2026-12-15T08:00:00Z',
        });
        await setDoc(doc(db, 'doctorDaySchedules', scheduleId), {
          id: scheduleId,
          doctorId,
          doctorName,
          date,
          bookedIntervals: [
            {
              appointmentId: params.appointmentId,
              startMinutes,
              endMinutes,
              time,
              status: 'Booked',
            },
          ],
          lastAppointmentId: params.appointmentId,
          updatedAt: '2026-12-15T08:00:00Z',
        });
      }

      await setDoc(doc(db, 'queueCounters', counterId), {
        id: counterId,
        doctorId,
        doctorName,
        date,
        nextSequence: tokenNumber + 1,
        lastAppointmentId: params.appointmentId,
        updatedAt: '2026-12-15T08:00:00Z',
      });
    });
  }

  describe('A. Appointment Access', () => {
    it('denies unauthenticated users from reading or creating appointments', async () => {
      await seedScheduledAppointment({
        appointmentId: 'apt-seed-1',
        patientUid: TEST_USERS.patient1.uid,
      });

      const unauth = unauthCtx();
      await assertFails(getDoc(doc(unauth, 'appointments', 'apt-seed-1')));

      const slotId = buildAppointmentSlotId(TEST_DOCTORS.sharma.name, DATE_A, TIME_1100);
      await assertFails(
        setDoc(doc(unauth, 'appointments', 'apt-unauth'), {
          id: 'apt-unauth',
          tokenNumber: 1,
          patientId: TEST_USERS.patient1.patientDocId,
          patientName: TEST_USERS.patient1.name,
          doctorName: TEST_DOCTORS.sharma.name,
          date: DATE_A,
          time: TIME_1100,
          status: 'Scheduled',
        })
      );
      await assertFails(
        setDoc(doc(unauth, 'appointmentSlots', slotId), {
          id: slotId,
          doctorName: TEST_DOCTORS.sharma.name,
          date: DATE_A,
          time: TIME_1100,
          status: 'Booked',
          appointmentId: 'apt-unauth',
        })
      );
    });

    it('allows authorized staff to read and atomically create and update appointments', async () => {
      const staff = staffCtx();
      const aptId = 'apt-staff-1';
      const slotId = buildAppointmentSlotId(TEST_DOCTORS.sharma.name, DATE_A, TIME_1000);
      const counterId = buildQueueCounterId(TEST_DOCTORS.sharma.id, DATE_A);
      const scheduleId = buildDoctorDayScheduleId(TEST_DOCTORS.sharma.id, DATE_A);

      const batch = writeBatch(staff);
      batch.set(doc(staff, 'appointmentSlots', slotId), {
        id: slotId,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        date: DATE_A,
        time: TIME_1000,
        status: 'Booked',
        appointmentId: aptId,
        updatedAt: '2026-12-15T09:00:00Z',
      });
      batch.set(doc(staff, 'queueCounters', counterId), {
        id: counterId,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        date: DATE_A,
        nextSequence: 2,
        lastAppointmentId: aptId,
        updatedAt: '2026-12-15T09:00:00Z',
      });
      batch.set(doc(staff, 'doctorDaySchedules', scheduleId), {
        id: scheduleId,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        date: DATE_A,
        bookedIntervals: [
          {
            appointmentId: aptId,
            startMinutes: 600,
            endMinutes: 615,
            time: TIME_1000,
            status: 'Booked',
          },
        ],
        lastAppointmentId: aptId,
        updatedAt: '2026-12-15T09:00:00Z',
      });
      batch.set(doc(staff, 'appointments', aptId), {
        id: aptId,
        tokenNumber: 1,
        patientId: TEST_USERS.patient1.patientDocId,
        patientName: TEST_USERS.patient1.name,
        patientPhone: TEST_USERS.patient1.phone,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        department: TEST_DOCTORS.sharma.department,
        date: DATE_A,
        time: TIME_1000,
        status: 'Scheduled',
      });

      await assertSucceeds(batch.commit());
      await assertSucceeds(getDoc(doc(staff, 'appointments', aptId)));
      await assertSucceeds(
        updateDoc(doc(staff, 'appointments', aptId), { status: 'In Consultation' })
      );
    });

    it('prevents a patient from reading or modifying another patient appointment', async () => {
      await seedScheduledAppointment({
        appointmentId: 'apt-pat1-owned',
        patientDocId: TEST_USERS.patient1.patientDocId,
        patientUid: TEST_USERS.patient1.uid,
      });

      const pat2 = patient2Ctx();
      await assertFails(getDoc(doc(pat2, 'appointments', 'apt-pat1-owned')));
      await assertFails(
        updateDoc(doc(pat2, 'appointments', 'apt-pat1-owned'), {
          cancellationRequested: true,
          cancellationReason: 'Trying to cancel another patient',
          cancellationRequestedAt: '2026-12-15T09:30:00Z',
        })
      );
    });

    it('prevents a patient from assigning an unauthorized token or spoofed bookingSource', async () => {
      const pat1 = patient1Ctx();
      const aptId = 'apt-pat1-forged';
      const slotId = buildAppointmentSlotId(TEST_DOCTORS.sharma.name, DATE_A, TIME_1000);
      const counterId = buildQueueCounterId(TEST_DOCTORS.sharma.id, DATE_A);
      const scheduleId = buildDoctorDayScheduleId(TEST_DOCTORS.sharma.id, DATE_A);

      // Patient tries to claim tokenNumber 99 while counter nextSequence is 2
      const badTokenBatch = writeBatch(pat1);
      badTokenBatch.set(doc(pat1, 'appointmentSlots', slotId), {
        id: slotId,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        date: DATE_A,
        time: TIME_1000,
        status: 'Booked',
        bookedByUid: TEST_USERS.patient1.uid,
        appointmentId: aptId,
        updatedAt: '2026-12-15T09:00:00Z',
      });
      badTokenBatch.set(doc(pat1, 'queueCounters', counterId), {
        id: counterId,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        date: DATE_A,
        nextSequence: 2,
        lastAppointmentId: aptId,
        updatedAt: '2026-12-15T09:00:00Z',
      });
      badTokenBatch.set(doc(pat1, 'doctorDaySchedules', scheduleId), {
        id: scheduleId,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        date: DATE_A,
        bookedIntervals: [
          {
            appointmentId: aptId,
            startMinutes: 600,
            endMinutes: 615,
            time: TIME_1000,
            status: 'Booked',
          },
        ],
        lastAppointmentId: aptId,
        updatedAt: '2026-12-15T09:00:00Z',
      });
      badTokenBatch.set(doc(pat1, 'appointments', aptId), {
        id: aptId,
        tokenNumber: 99,
        patientId: TEST_USERS.patient1.patientDocId,
        patientName: TEST_USERS.patient1.name,
        patientUid: TEST_USERS.patient1.uid,
        bookingSource: 'Patient Portal',
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        date: DATE_A,
        time: TIME_1000,
        status: 'Scheduled',
      });
      await assertFails(badTokenBatch.commit());

      // Valid atomic patient booking succeeds
      const validBatch = writeBatch(pat1);
      validBatch.set(doc(pat1, 'appointmentSlots', slotId), {
        id: slotId,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        date: DATE_A,
        time: TIME_1000,
        status: 'Booked',
        bookedByUid: TEST_USERS.patient1.uid,
        appointmentId: aptId,
        updatedAt: '2026-12-15T09:00:00Z',
      });
      validBatch.set(doc(pat1, 'queueCounters', counterId), {
        id: counterId,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        date: DATE_A,
        nextSequence: 2,
        lastAppointmentId: aptId,
        updatedAt: '2026-12-15T09:00:00Z',
      });
      validBatch.set(doc(pat1, 'doctorDaySchedules', scheduleId), {
        id: scheduleId,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        date: DATE_A,
        bookedIntervals: [
          {
            appointmentId: aptId,
            startMinutes: 600,
            endMinutes: 615,
            time: TIME_1000,
            status: 'Booked',
          },
        ],
        lastAppointmentId: aptId,
        updatedAt: '2026-12-15T09:00:00Z',
      });
      validBatch.set(doc(pat1, 'appointments', aptId), {
        id: aptId,
        tokenNumber: 1,
        patientId: TEST_USERS.patient1.patientDocId,
        patientName: TEST_USERS.patient1.name,
        patientUid: TEST_USERS.patient1.uid,
        bookingSource: 'Patient Portal',
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        date: DATE_A,
        time: TIME_1000,
        status: 'Scheduled',
        cancellationRequested: false,
      });
      await assertSucceeds(validBatch.commit());
    });
  });

  describe('B. Appointment Slot Protection', () => {
    it('prevents hijacking another appointment booked slot', async () => {
      await seedScheduledAppointment({
        appointmentId: 'apt-owner',
        patientUid: TEST_USERS.patient1.uid,
      });

      const slotId = buildAppointmentSlotId(TEST_DOCTORS.sharma.name, DATE_A, TIME_1000);
      const staff = staffCtx();
      const pat2 = patient2Ctx();

      await assertFails(
        updateDoc(doc(pat2, 'appointmentSlots', slotId), {
          status: 'Booked',
          bookedByUid: TEST_USERS.patient2.uid,
          appointmentId: 'apt-hijack',
        })
      );

      await assertFails(
        updateDoc(doc(staff, 'appointmentSlots', slotId), {
          status: 'Booked',
          appointmentId: 'apt-hijack',
        })
      );
    });

    it('prevents releasing another appointment slot standalone without cancelling the appointment atomically', async () => {
      await seedScheduledAppointment({
        appointmentId: 'apt-active-1',
        patientUid: TEST_USERS.patient1.uid,
      });

      const slotId = buildAppointmentSlotId(TEST_DOCTORS.sharma.name, DATE_A, TIME_1000);
      const staff = staffCtx();
      const pat1 = patient1Ctx();

      // Patient cannot release a slot directly
      await assertFails(
        updateDoc(doc(pat1, 'appointmentSlots', slotId), {
          status: 'Cancelled',
          appointmentId: '',
        })
      );

      // Staff cannot mark slot Cancelled while owning appointment stays Scheduled
      await assertFails(
        updateDoc(doc(staff, 'appointmentSlots', slotId), {
          status: 'Cancelled',
          appointmentId: '',
        })
      );

      // Atomic batch cancelling owning appointment AND releasing slot succeeds
      const atomicCancel = writeBatch(staff);
      atomicCancel.update(doc(staff, 'appointments', 'apt-active-1'), {
        status: 'Cancelled',
      });
      atomicCancel.update(doc(staff, 'appointmentSlots', slotId), {
        status: 'Cancelled',
        appointmentId: '',
        updatedAt: '2026-12-15T09:15:00Z',
      });
      await assertSucceeds(atomicCancel.commit());
    });
  });

  describe('C. Queue Counter Protection', () => {
    it('blocks unauthorized counter increments, decrements, resets, and token mismatches', async () => {
      await seedScheduledAppointment({
        appointmentId: 'apt-q-1',
        tokenNumber: 1,
      });

      const counterId = buildQueueCounterId(TEST_DOCTORS.sharma.id, DATE_A);
      const staff = staffCtx();
      const pat1 = patient1Ctx();

      // Unbound patient increment without creating a valid matching appointment fails
      await assertFails(
        updateDoc(doc(pat1, 'queueCounters', counterId), {
          nextSequence: 3,
          lastAppointmentId: 'apt-nonexistent',
          updatedAt: '2026-12-15T09:10:00Z',
        })
      );

      // Decrement / reset fails even for staff
      await assertFails(
        updateDoc(doc(staff, 'queueCounters', counterId), {
          nextSequence: 1,
          lastAppointmentId: 'apt-q-1',
        })
      );

      // Skipping sequence (+2) fails
      await assertFails(
        updateDoc(doc(staff, 'queueCounters', counterId), {
          nextSequence: 4,
          lastAppointmentId: 'apt-q-1',
        })
      );
    });

    it('prevents manipulating another doctor queue and enforces counter update on same-date doctor transfer', async () => {
      await seedScheduledAppointment({
        appointmentId: 'apt-doc1-1',
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        tokenNumber: 1,
      });

      const staff = staffCtx();
      const sharmaCounterId = buildQueueCounterId(TEST_DOCTORS.sharma.id, DATE_A);
      const nairCounterId = buildQueueCounterId(TEST_DOCTORS.nair.id, DATE_A);
      const nairSlotId = buildAppointmentSlotId(TEST_DOCTORS.nair.name, DATE_A, TIME_1100);

      // Cannot create Dr. Nair's counter pointing to Dr. Sharma's appointment
      await assertFails(
        setDoc(doc(staff, 'queueCounters', nairCounterId), {
          id: nairCounterId,
          doctorId: TEST_DOCTORS.nair.id,
          doctorName: TEST_DOCTORS.nair.name,
          date: DATE_A,
          nextSequence: 2,
          lastAppointmentId: 'apt-doc1-1',
          updatedAt: '2026-12-15T09:15:00Z',
        })
      );

      // Same-date doctor transfer WITHOUT incrementing Dr. Nair's counter fails
      const badTransfer = writeBatch(staff);
      badTransfer.set(doc(staff, 'appointmentSlots', nairSlotId), {
        id: nairSlotId,
        doctorId: TEST_DOCTORS.nair.id,
        doctorName: TEST_DOCTORS.nair.name,
        date: DATE_A,
        time: TIME_1100,
        status: 'Booked',
        appointmentId: 'apt-doc1-1',
        updatedAt: '2026-12-15T09:20:00Z',
      });
      badTransfer.update(doc(staff, 'appointments', 'apt-doc1-1'), {
        doctorId: TEST_DOCTORS.nair.id,
        doctorName: TEST_DOCTORS.nair.name,
        time: TIME_1100,
      });
      await assertFails(badTransfer.commit());

      // Same-date doctor transfer WITH atomic destination queueCounter allocation succeeds
      const goodTransfer = writeBatch(staff);
      goodTransfer.set(doc(staff, 'appointmentSlots', nairSlotId), {
        id: nairSlotId,
        doctorId: TEST_DOCTORS.nair.id,
        doctorName: TEST_DOCTORS.nair.name,
        date: DATE_A,
        time: TIME_1100,
        status: 'Booked',
        appointmentId: 'apt-doc1-1',
        updatedAt: '2026-12-15T09:25:00Z',
      });
      goodTransfer.set(doc(staff, 'queueCounters', nairCounterId), {
        id: nairCounterId,
        doctorId: TEST_DOCTORS.nair.id,
        doctorName: TEST_DOCTORS.nair.name,
        date: DATE_A,
        nextSequence: 2,
        lastAppointmentId: 'apt-doc1-1',
        updatedAt: '2026-12-15T09:25:00Z',
      });
      goodTransfer.update(doc(staff, 'appointments', 'apt-doc1-1'), {
        doctorId: TEST_DOCTORS.nair.id,
        doctorName: TEST_DOCTORS.nair.name,
        time: TIME_1100,
        tokenNumber: 1,
      });
      await assertSucceeds(goodTransfer.commit());

      // Old Dr. Sharma counter remained at nextSequence: 2 (never decremented)
      const oldCounterSnap = await getDoc(doc(staff, 'queueCounters', sharmaCounterId));
      expect(oldCounterSnap.data()?.nextSequence).toBe(2);
    });
  });

  describe('D. Doctor-Day Schedule Protection', () => {
    it('rejects invalid interval boundaries and unauthorized patient modifications', async () => {
      const staff = staffCtx();
      const pat1 = patient1Ctx();
      const scheduleId = buildDoctorDayScheduleId(TEST_DOCTORS.sharma.id, DATE_A);

      // Invalid interval: endMinutes <= startMinutes
      await assertFails(
        setDoc(doc(staff, 'doctorDaySchedules', scheduleId), {
          id: scheduleId,
          doctorId: TEST_DOCTORS.sharma.id,
          doctorName: TEST_DOCTORS.sharma.name,
          date: DATE_A,
          bookedIntervals: [
            {
              appointmentId: 'apt-bad-iv',
              startMinutes: 600,
              endMinutes: 600,
              time: TIME_1000,
              status: 'Booked',
            },
          ],
          updatedAt: '2026-12-15T09:00:00Z',
        })
      );

      // Seed valid 30-min interval [600..630] (10:00 AM - 10:30 AM)
      await seedScheduledAppointment({
        appointmentId: 'apt-existing-30m',
        startMinutes: 600,
        endMinutes: 630,
      });

      // Patient cannot update schedule without creating a valid appointment or altering existing intervals
      await assertFails(
        updateDoc(doc(pat1, 'doctorDaySchedules', scheduleId), {
          bookedIntervals: [
            {
              appointmentId: 'apt-hijacked',
              startMinutes: 700,
              endMinutes: 715,
              time: '11:40 AM',
              status: 'Booked',
            },
          ],
          lastAppointmentId: 'apt-hijacked',
          updatedAt: '2026-12-15T09:10:00Z',
        })
      );
    });

    it('documents Spark Rules behavior for direct overlapping interval insertion vs exact slot collision', async () => {
      // Seed 10:00 AM (30 mins: 600..630)
      await seedScheduledAppointment({
        appointmentId: 'apt-30m-base',
        startMinutes: 600,
        endMinutes: 630,
        tokenNumber: 1,
      });

      const staff = staffCtx();
      const scheduleId = buildDoctorDayScheduleId(TEST_DOCTORS.sharma.id, DATE_A);

      // 1. Exact start-time collision (10:00 AM) bypassing UI IS rejected by appointmentSlots lock rules
      const sameSlotId = buildAppointmentSlotId(TEST_DOCTORS.sharma.name, DATE_A, TIME_1000);
      const exactCollisionBatch = writeBatch(staff);
      exactCollisionBatch.set(doc(staff, 'appointmentSlots', sameSlotId), {
        id: sameSlotId,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        date: DATE_A,
        time: TIME_1000,
        status: 'Booked',
        appointmentId: 'apt-exact-dupe',
        updatedAt: '2026-12-15T09:10:00Z',
      });
      exactCollisionBatch.set(doc(staff, 'appointments', 'apt-exact-dupe'), {
        id: 'apt-exact-dupe',
        tokenNumber: 2,
        patientId: TEST_USERS.patient2.patientDocId,
        patientName: TEST_USERS.patient2.name,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        date: DATE_A,
        time: TIME_1000,
        status: 'Scheduled',
      });
      await assertFails(exactCollisionBatch.commit());

      // 2. Arbitrary overlapping interval (10:15 AM [615..645] overlapping 10:00-10:30 [600..630])
      // bypassing the client transaction IS PERMITTED by Spark Rules alone because CEL cannot
      // iterate across arbitrary bookedIntervals elements.
      const subSlotId = buildAppointmentSlotId(TEST_DOCTORS.sharma.name, DATE_A, TIME_1015);
      const directOverlapBypassBatch = writeBatch(staff);
      directOverlapBypassBatch.set(doc(staff, 'appointmentSlots', subSlotId), {
        id: subSlotId,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        date: DATE_A,
        time: TIME_1015,
        status: 'Booked',
        appointmentId: 'apt-subslot-overlap',
        updatedAt: '2026-12-15T09:12:00Z',
      });
      directOverlapBypassBatch.update(doc(staff, 'doctorDaySchedules', scheduleId), {
        bookedIntervals: [
          {
            appointmentId: 'apt-30m-base',
            startMinutes: 600,
            endMinutes: 630,
            time: TIME_1000,
            status: 'Booked',
          },
          {
            appointmentId: 'apt-subslot-overlap',
            startMinutes: 615,
            endMinutes: 645,
            time: TIME_1015,
            status: 'Booked',
          },
        ],
        lastAppointmentId: 'apt-subslot-overlap',
        updatedAt: '2026-12-15T09:12:00Z',
      });
      directOverlapBypassBatch.set(doc(staff, 'appointments', 'apt-subslot-overlap'), {
        id: 'apt-subslot-overlap',
        tokenNumber: 2,
        patientId: TEST_USERS.patient2.patientDocId,
        patientName: TEST_USERS.patient2.name,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        date: DATE_A,
        time: TIME_1015,
        status: 'Scheduled',
      });
      await assertSucceeds(directOverlapBypassBatch.commit());
    });
  });

  describe('E. Appointment State Protection', () => {
    it('prevents reopening Completed or Cancelled appointments and rejects invalid status transitions', async () => {
      await seedScheduledAppointment({
        appointmentId: 'apt-completed',
        status: 'Completed',
        tokenNumber: 1,
      });
      await seedScheduledAppointment({
        appointmentId: 'apt-cancelled',
        status: 'Cancelled',
        tokenNumber: 2,
        time: TIME_1100,
      });
      await seedScheduledAppointment({
        appointmentId: 'apt-sched',
        status: 'Scheduled',
        patientUid: TEST_USERS.patient1.uid,
        tokenNumber: 3,
        time: '12:00 PM',
      });

      const staff = staffCtx();
      const pat1 = patient1Ctx();

      await assertFails(
        updateDoc(doc(staff, 'appointments', 'apt-completed'), { status: 'Scheduled' })
      );
      await assertFails(
        updateDoc(doc(staff, 'appointments', 'apt-completed'), { status: 'In Consultation' })
      );
      await assertFails(
        updateDoc(doc(staff, 'appointments', 'apt-cancelled'), { status: 'Scheduled' })
      );
      await assertFails(
        updateDoc(doc(staff, 'appointments', 'apt-sched'), { status: 'InvalidStatus' })
      );
      // Patient cannot directly mark their appointment Cancelled (must request cancellation)
      await assertFails(
        updateDoc(doc(pat1, 'appointments', 'apt-sched'), { status: 'Cancelled' })
      );
    });
  });
});
