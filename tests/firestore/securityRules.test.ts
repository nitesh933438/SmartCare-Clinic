import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, limit, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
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

  describe('F. Phase 29: Communication Preferences, Consent & Communication History', () => {
    it('allows verified patients to update own preferences while keeping accountSecurity locked true and blocking cross-patient access', async () => {
      const pat1 = patient1Ctx();
      const pat2 = patient2Ctx();

      await assertSucceeds(
        setDoc(doc(pat1, 'patientCommunicationPreferences', TEST_USERS.patient1.uid), {
          patientUid: TEST_USERS.patient1.uid,
          patientDocId: TEST_USERS.patient1.patientDocId,
          patientCode: TEST_USERS.patient1.patientCode,
          appointmentReminders: true,
          followUpReminders: false,
          prescriptionReady: true,
          billingAndPayment: true,
          generalAnnouncements: false,
          accountSecurity: true,
          updatedAt: '2026-03-20T10:00:00Z',
          updatedByUid: TEST_USERS.patient1.uid,
          updatedByRole: 'Patient',
        })
      );

      // Cannot disable essential accountSecurity
      await assertFails(
        updateDoc(doc(pat1, 'patientCommunicationPreferences', TEST_USERS.patient1.uid), {
          accountSecurity: false,
        })
      );

      // Cross-patient read/write denied
      await assertFails(
        getDoc(doc(pat2, 'patientCommunicationPreferences', TEST_USERS.patient1.uid))
      );
    });

    it('blocks staff from granting consent on behalf of patients and enforces append-only consent history', async () => {
      const pat1 = patient1Ctx();
      const recep = staffCtx();

      const consentId = `consent_${TEST_USERS.patient1.uid}_general_clinic_announcements`;
      const histId = `chist_${consentId}_1`;

      // Staff attempting to silently grant consent fails
      await assertFails(
        setDoc(doc(recep, 'patientConsents', consentId), {
          id: consentId,
          patientUid: TEST_USERS.patient1.uid,
          patientDocId: TEST_USERS.patient1.patientDocId,
          patientName: TEST_USERS.patient1.name,
          purpose: 'general_clinic_announcements',
          channel: 'In-Person Desk',
          status: 'Granted',
          grantedAt: '2026-03-20T10:00:00Z',
          updatedAt: '2026-03-20T10:00:00Z',
          responsibleUid: TEST_USERS.receptionist.uid,
          responsibleName: 'Amit Verma',
          responsibleActorType: 'Staff',
          responsibleRole: 'Receptionist',
        })
      );

      // Verified patient granting own consent succeeds
      await assertSucceeds(
        setDoc(doc(pat1, 'patientConsents', consentId), {
          id: consentId,
          patientUid: TEST_USERS.patient1.uid,
          patientDocId: TEST_USERS.patient1.patientDocId,
          patientName: TEST_USERS.patient1.name,
          purpose: 'general_clinic_announcements',
          channel: 'In-App Portal',
          status: 'Granted',
          grantedAt: '2026-03-20T10:00:00Z',
          updatedAt: '2026-03-20T10:00:00Z',
          responsibleUid: TEST_USERS.patient1.uid,
          responsibleName: TEST_USERS.patient1.name,
          responsibleActorType: 'Patient',
        })
      );

      await assertSucceeds(
        setDoc(doc(pat1, 'patientConsentHistory', histId), {
          id: histId,
          consentId,
          patientUid: TEST_USERS.patient1.uid,
          patientDocId: TEST_USERS.patient1.patientDocId,
          patientName: TEST_USERS.patient1.name,
          purpose: 'general_clinic_announcements',
          channel: 'In-App Portal',
          action: 'Granted',
          previousStatus: 'Not Recorded',
          newStatus: 'Granted',
          timestamp: '2026-03-20T10:00:00Z',
          responsibleUid: TEST_USERS.patient1.uid,
          responsibleName: TEST_USERS.patient1.name,
          responsibleActorType: 'Patient',
        })
      );

      // Consent history cannot be modified (append-only)
      await assertFails(
        updateDoc(doc(pat1, 'patientConsentHistory', histId), { action: 'Withdrawn' })
      );

      // Receptionist CAN record patient-requested withdrawal
      await assertSucceeds(
        updateDoc(doc(recep, 'patientConsents', consentId), {
          status: 'Withdrawn',
          withdrawnAt: '2026-03-21T09:00:00Z',
          updatedAt: '2026-03-21T09:00:00Z',
          responsibleUid: TEST_USERS.receptionist.uid,
          responsibleName: 'Amit Verma',
          responsibleActorType: 'Staff',
          responsibleRole: 'Receptionist',
        })
      );
    });
  });

  describe('G. Phase 30: Patient Documents & Audit Events', () => {
    const doctorCtx = () =>
      asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.doctor.uid, {
          email: TEST_USERS.doctor.email,
          email_verified: true,
        })
      );
    const adminCtx = () =>
      asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.admin.uid, {
          email: TEST_USERS.admin.email,
          email_verified: true,
        })
      );
    const pharmacistCtx = () =>
      asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.pharmacist.uid, {
          email: TEST_USERS.pharmacist.email,
          email_verified: true,
        })
      );
    const accountantCtx = () =>
      asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.accountant.uid, {
          email: TEST_USERS.accountant.email,
          email_verified: true,
        })
      );

    it('enforces upload role scopes, denies Pharmacist/Accountant, and locks immutable storage fields', async () => {
      const doctor = doctorCtx();
      const recep = staffCtx();
      const pharma = pharmacistCtx();
      const acct = accountantCtx();

      const labDocId = 'doc-lab-1';
      const validSha = 'a'.repeat(64);
      const baseLabDoc = {
        id: labDocId,
        patientId: TEST_USERS.patient1.patientDocId,
        patientCode: TEST_USERS.patient1.patientCode,
        patientName: TEST_USERS.patient1.name,
        category: 'Laboratory Report',
        originalFilename: 'CBC_Panel.pdf',
        sanitizedFilename: 'CBC_Panel.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 4096,
        uploadedAt: '2026-03-22T10:00:00Z',
        uploadedByUid: TEST_USERS.doctor.uid,
        uploadedByName: TEST_USERS.doctor.name,
        uploadedByRole: 'Doctor',
        storageProvider: 'cloudflare_r2_presigned',
        storageObjectKey: 'clinics/smartcare/patients/pat-1/documents/doc-lab-1_CBC_Panel.pdf',
        sha256Checksum: validSha,
        accessClassification: 'Clinical Staff Only',
        status: 'Active',
        patientApproved: false,
        updatedAt: '2026-03-22T10:00:00Z',
      };

      // Doctor creates clinical lab report
      await assertSucceeds(setDoc(doc(doctor, 'patientDocuments', labDocId), baseLabDoc));

      // Pharmacist & Accountant denied read and create
      await assertFails(getDoc(doc(pharma, 'patientDocuments', labDocId)));
      await assertFails(getDoc(doc(acct, 'patientDocuments', labDocId)));
      await assertFails(
        setDoc(doc(pharma, 'patientDocuments', 'doc-pharma-bad'), {
          ...baseLabDoc,
          id: 'doc-pharma-bad',
          uploadedByUid: TEST_USERS.pharmacist.uid,
        })
      );

      // Receptionist denied reading Clinical Staff Only lab report & denied uploading Laboratory Report
      await assertFails(getDoc(doc(recep, 'patientDocuments', labDocId)));
      await assertFails(
        setDoc(doc(recep, 'patientDocuments', 'doc-recep-bad-lab'), {
          ...baseLabDoc,
          id: 'doc-recep-bad-lab',
          uploadedByUid: TEST_USERS.receptionist.uid,
          uploadedByRole: 'Receptionist',
          accessClassification: 'Reception Administrative',
        })
      );

      // Receptionist succeeds uploading Reception Administrative Consent Form (unapproved)
      await assertSucceeds(
        setDoc(doc(recep, 'patientDocuments', 'doc-consent-1'), {
          ...baseLabDoc,
          id: 'doc-consent-1',
          category: 'Consent Form',
          originalFilename: 'Consent_Form.pdf',
          sanitizedFilename: 'Consent_Form.pdf',
          uploadedByUid: TEST_USERS.receptionist.uid,
          uploadedByName: 'Anita Desk',
          uploadedByRole: 'Receptionist',
          storageObjectKey: 'clinics/smartcare/patients/pat-1/documents/doc-consent-1_Consent_Form.pdf',
          accessClassification: 'Reception Administrative',
          patientApproved: false,
        })
      );
      await assertSucceeds(getDoc(doc(recep, 'patientDocuments', 'doc-consent-1')));

      // Immutable storageObjectKey & sha256Checksum cannot be tampered by Doctor
      await assertFails(
        updateDoc(doc(doctor, 'patientDocuments', labDocId), {
          sha256Checksum: 'b'.repeat(64),
        })
      );
    });

    it('isolates Patient Portal visibility behind Doctor approval, revokes on archive, and preserves Admin soft-delete governance', async () => {
      const doctor = doctorCtx();
      const admin = adminCtx();
      const pat1 = patient1Ctx();
      const pat2 = patient2Ctx();

      const docId = 'doc-portal-flow';
      await assertSucceeds(
        setDoc(doc(doctor, 'patientDocuments', docId), {
          id: docId,
          patientId: TEST_USERS.patient1.patientDocId,
          patientCode: TEST_USERS.patient1.patientCode,
          patientName: TEST_USERS.patient1.name,
          category: 'Diagnostic Report',
          originalFilename: 'ECG_Trace.pdf',
          sanitizedFilename: 'ECG_Trace.pdf',
          mimeType: 'application/pdf',
          fileSizeBytes: 8192,
          uploadedAt: '2026-03-22T11:00:00Z',
          uploadedByUid: TEST_USERS.doctor.uid,
          uploadedByName: TEST_USERS.doctor.name,
          uploadedByRole: 'Doctor',
          storageProvider: 'cloudflare_r2_presigned',
          storageObjectKey: 'clinics/smartcare/patients/pat-1/documents/doc-portal-flow_ECG_Trace.pdf',
          sha256Checksum: 'd'.repeat(64),
          accessClassification: 'Clinical Staff Only',
          status: 'Active',
          patientApproved: false,
          updatedAt: '2026-03-22T11:00:00Z',
        })
      );

      // Patient 1 cannot read unapproved document
      await assertFails(getDoc(doc(pat1, 'patientDocuments', docId)));

      // Admin cannot forge Patient Portal approval
      await assertFails(
        updateDoc(doc(admin, 'patientDocuments', docId), {
          accessClassification: 'Patient Portal Approved',
          patientApproved: true,
        })
      );

      // Doctor approves document for Patient Portal -> Patient 1 CAN read; Patient 2 STILL denied
      await assertSucceeds(
        updateDoc(doc(doctor, 'patientDocuments', docId), {
          accessClassification: 'Patient Portal Approved',
          patientApproved: true,
          patientApprovedAt: '2026-03-22T11:05:00Z',
          patientApprovedByUid: TEST_USERS.doctor.uid,
          patientApprovedByName: TEST_USERS.doctor.name,
          updatedAt: '2026-03-22T11:05:00Z',
        })
      );
      await assertSucceeds(getDoc(doc(pat1, 'patientDocuments', docId)));
      await assertFails(getDoc(doc(pat2, 'patientDocuments', docId)));

      // Doctor archives document -> Portal access immediately revoked
      await assertSucceeds(
        updateDoc(doc(doctor, 'patientDocuments', docId), {
          status: 'Archived',
          patientApproved: false,
          archivedAt: '2026-03-22T11:10:00Z',
          archivedByUid: TEST_USERS.doctor.uid,
          archivedByName: TEST_USERS.doctor.name,
          archiveReason: 'Superseded by updated ECG report',
          updatedAt: '2026-03-22T11:10:00Z',
        })
      );
      await assertFails(getDoc(doc(pat1, 'patientDocuments', docId)));

      // Admin soft-deletes archived doc with mandatory reason; afterwards immutable
      await assertSucceeds(
        updateDoc(doc(admin, 'patientDocuments', docId), {
          status: 'Deleted',
          patientApproved: false,
          deletedAt: '2026-03-22T12:00:00Z',
          deletedByUid: TEST_USERS.admin.uid,
          deletedByName: 'Dr. Admin',
          deletionReason: 'Duplicate upload removed per audit request',
          updatedAt: '2026-03-22T12:00:00Z',
        })
      );
      await assertFails(getDoc(doc(doctor, 'patientDocuments', docId)));
      await assertFails(
        updateDoc(doc(admin, 'patientDocuments', docId), {
          status: 'Active',
        })
      );

      // Document audit events: Doctor/Admin read, Patient can only log own read/download event, update/delete blocked
      const evId = 'docev-pat1-1';
      await assertSucceeds(
        setDoc(doc(pat1, 'patientDocumentEvents', evId), {
          id: evId,
          documentId: docId,
          patientId: TEST_USERS.patient1.patientDocId,
          patientCode: TEST_USERS.patient1.patientCode,
          patientName: TEST_USERS.patient1.name,
          action: 'download_authorized',
          actorUid: TEST_USERS.patient1.uid,
          actorName: TEST_USERS.patient1.name,
          actorRole: 'Patient',
          timestamp: '2026-03-22T11:06:00Z',
          outcome: 'Success',
          sha256Verified: true,
          details: 'Verified download in Patient Portal',
        })
      );
      await assertSucceeds(getDoc(doc(doctor, 'patientDocumentEvents', evId)));
      await assertFails(getDoc(doc(staffCtx(), 'patientDocumentEvents', evId)));
      await assertFails(
        updateDoc(doc(admin, 'patientDocumentEvents', evId), {
          outcome: 'Denied',
        })
      );
    });
  });

  describe('H. Phase 31: Admin-Only Backup History & Recovery Verification Governance', () => {
    const adminCtx = () =>
      asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.admin.uid, {
          email: TEST_USERS.admin.email,
          email_verified: true,
        })
      );
    const doctorCtx = () =>
      asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.doctor.uid, {
          email: TEST_USERS.doctor.email,
          email_verified: true,
        })
      );
    const recepCtx = () =>
      asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.receptionist.uid, {
          email: TEST_USERS.receptionist.email,
          email_verified: true,
        })
      );
    const pharmaCtx = () =>
      asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.pharmacist.uid, {
          email: TEST_USERS.pharmacist.email,
          email_verified: true,
        })
      );
    const acctCtx = () =>
      asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.accountant.uid, {
          email: TEST_USERS.accountant.email,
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

    it('allows Admin to append 37-category backup & Recovery Verified entries while denying all other roles and preventing updates/deletes', async () => {
      const admin = adminCtx();
      const doctor = doctorCtx();
      const recep = recepCtx();
      const pharma = pharmaCtx();
      const acct = acctCtx();
      const pat1 = patient1Ctx();

      const allCategories = [
        'patients', 'visits', 'appointments', 'queueRecords', 'consultations',
        'prescriptions', 'medicines', 'medicineBatches', 'stockMovements',
        'dispensings', 'invoices', 'payments', 'refunds', 'suppliers',
        'purchases', 'purchaseReceipts', 'purchaseInvoices', 'supplierPayments',
        'purchaseReturns', 'expenses', 'expenseApprovals', 'salaryPayments',
        'staff', 'dutySchedules', 'staffAttendance', 'staffLeaves',
        'followUps', 'followUpRecalls', 'notifications',
        'patientCommunicationPreferences', 'patientConsents',
        'patientConsentHistory', 'communicationHistory', 'patientDocuments',
        'patientDocumentEvents', 'auditLogs', 'settings',
      ];

      const validEntry = {
        id: 'bkp-31-full',
        backupId: 'BKP-20260322-9001',
        exportDate: '2026-03-22T12:00:00Z',
        categories: allCategories,
        format: 'JSON',
        initiatedByName: 'Dr. Admin',
        initiatedByUid: TEST_USERS.admin.uid,
        status: 'Recovery Verified',
        fileReference: 'smartcare-backup-2026-03-22-json.json',
        verificationStatus: 'Verified Checksum',
        checksumSha256: 'e'.repeat(64),
        totalRecords: 120,
      };

      // Admin can create and read backupHistory including 37 categories & Recovery Verified status
      await assertSucceeds(setDoc(doc(admin, 'backupHistory', 'bkp-31-full'), validEntry));
      await assertSucceeds(getDoc(doc(admin, 'backupHistory', 'bkp-31-full')));

      // Non-Admin roles are strictly denied reading or creating backupHistory
      await assertFails(getDoc(doc(doctor, 'backupHistory', 'bkp-31-full')));
      await assertFails(getDoc(doc(recep, 'backupHistory', 'bkp-31-full')));
      await assertFails(getDoc(doc(pharma, 'backupHistory', 'bkp-31-full')));
      await assertFails(getDoc(doc(acct, 'backupHistory', 'bkp-31-full')));
      await assertFails(getDoc(doc(pat1, 'backupHistory', 'bkp-31-full')));

      await assertFails(
        setDoc(doc(doctor, 'backupHistory', 'bkp-doc-try'), {
          ...validEntry,
          id: 'bkp-doc-try',
          initiatedByUid: TEST_USERS.doctor.uid,
        })
      );

      // Admin cannot forge another UID or mutate existing append-only backupHistory
      await assertFails(
        setDoc(doc(admin, 'backupHistory', 'bkp-forged-uid'), {
          ...validEntry,
          id: 'bkp-forged-uid',
          initiatedByUid: TEST_USERS.doctor.uid,
        })
      );
      await assertFails(
        updateDoc(doc(admin, 'backupHistory', 'bkp-31-full'), {
          status: 'Completed',
        })
      );
    });
  });

  describe('I. Phase 34: Laboratory & Diagnostic Test Management Security Rules', () => {
    const adminCtx = () =>
      asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.admin.uid, {
          email: TEST_USERS.admin.email,
          email_verified: true,
        })
      );
    const doctorCtx = () =>
      asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.doctor.uid, {
          email: TEST_USERS.doctor.email,
          email_verified: true,
        })
      );
    const recepCtx = () =>
      asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.receptionist.uid, {
          email: TEST_USERS.receptionist.email,
          email_verified: true,
        })
      );
    const pharmaCtx = () =>
      asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.pharmacist.uid, {
          email: TEST_USERS.pharmacist.email,
          email_verified: true,
        })
      );
    const acctCtx = () =>
      asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.accountant.uid, {
          email: TEST_USERS.accountant.email,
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

    it('blocks self-signup labAuthorized escalation and enforces Doctor-only clinical diagnostic ordering', async () => {
      const doctor = doctorCtx();
      const recep = recepCtx();
      const pharma = pharmaCtx();
      const pat1 = patient1Ctx();

      // Self-signup cannot grant labAuthorized: true
      const pendingUid = 'pending-self-lab-esc';
      const pendingCtx = asModularFirestore(
        testEnv.authenticatedContext(pendingUid, {
          email: 'pendinglab@smartcare.test',
          email_verified: true,
        })
      );
      await assertFails(
        setDoc(doc(pendingCtx, 'users', pendingUid), {
          uid: pendingUid,
          name: 'Sneaky User',
          email: 'pendinglab@smartcare.test',
          role: 'Receptionist',
          status: 'pending',
          labAuthorized: true,
        })
      );

      // Seed consultation under security rules disabled
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = asModularFirestore(ctx);
        await setDoc(doc(db, 'consultations', 'cons-34-1'), {
          id: 'cons-34-1',
          patientId: TEST_USERS.patient1.patientDocId,
          patientName: TEST_USERS.patient1.name,
          doctorId: TEST_DOCTORS.sharma.id,
          doctorName: TEST_DOCTORS.sharma.name,
          date: '2026-06-15',
          diagnosis: 'Fever workup',
          prescriptionStatus: 'Approved',
        });
      });

      const baseOrder = {
        id: 'diagord-34-1',
        orderNumber: 'LAB-2026-0001',
        patientId: TEST_USERS.patient1.patientDocId,
        patientCode: TEST_USERS.patient1.patientCode,
        patientName: TEST_USERS.patient1.name,
        consultationId: 'cons-34-1',
        doctorName: TEST_USERS.doctor.name,
        orderingBranchId: 'branch-main',
        performingBranchId: 'branch-main',
        tests: [
          {
            testId: 'test-cbc',
            testCode: 'CBC01',
            testName: 'Complete Blood Count',
            category: 'Hematology',
            sampleType: 'Blood',
            unitPrice: 450,
            taxPercent: 0,
          },
        ],
        clinicalReason: 'Persistent fever investigation',
        priority: 'Routine',
        status: 'Sample Pending',
        billingStatus: 'Unbilled',
        createdAt: '2026-06-15T10:00:00Z',
        createdByUid: TEST_USERS.doctor.uid,
        createdByName: TEST_USERS.doctor.name,
        updatedAt: '2026-06-15T10:00:00Z',
      };

      // Receptionist, Pharmacist (lab), and Patient CANNOT issue clinical diagnostic orders
      await assertFails(
        setDoc(doc(recep, 'diagnosticOrders', 'diagord-recep-try'), {
          ...baseOrder,
          id: 'diagord-recep-try',
          createdByUid: TEST_USERS.receptionist.uid,
          createdByName: 'Anita Desk',
        })
      );
      await assertFails(
        setDoc(doc(pharma, 'diagnosticOrders', 'diagord-pharma-try'), {
          ...baseOrder,
          id: 'diagord-pharma-try',
          createdByUid: TEST_USERS.pharmacist.uid,
          createdByName: 'Vikram Pharma',
        })
      );
      await assertFails(
        setDoc(doc(pat1, 'diagnosticOrders', 'diagord-pat-try'), {
          ...baseOrder,
          id: 'diagord-pat-try',
          createdByUid: TEST_USERS.patient1.uid,
        })
      );

      // Active Doctor CAN create clinical order
      await assertSucceeds(setDoc(doc(doctor, 'diagnosticOrders', 'diagord-34-1'), baseOrder));
    });

    it('enforces lab processing isolation, blocks lab self-verification, hides unreleased reports from patients, and blocks Accountant access', async () => {
      const admin = adminCtx();
      const doctor = doctorCtx();
      const recep = recepCtx();
      const pharma = pharmaCtx();
      const acct = acctCtx();
      const pat1 = patient1Ctx();
      const pat2 = patient2Ctx();

      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = asModularFirestore(ctx);
        await setDoc(doc(db, 'diagnosticOrders', 'diagord-34-2'), {
          id: 'diagord-34-2',
          orderNumber: 'LAB-2026-0002',
          patientId: TEST_USERS.patient1.patientDocId,
          patientCode: TEST_USERS.patient1.patientCode,
          patientName: TEST_USERS.patient1.name,
          consultationId: 'cons-34-2',
          doctorName: TEST_USERS.doctor.name,
          orderingBranchId: 'branch-main',
          performingBranchId: 'branch-main',
          tests: [
            {
              testId: 'test-cbc',
              testCode: 'CBC01',
              testName: 'Complete Blood Count',
              category: 'Hematology',
              sampleType: 'Blood',
              unitPrice: 450,
              taxPercent: 0,
            },
          ],
          clinicalReason: 'Post-viral CBC follow-up',
          priority: 'Urgent',
          status: 'Sample Pending',
          billingStatus: 'Unbilled',
          createdAt: '2026-06-15T10:00:00Z',
          createdByUid: TEST_USERS.doctor.uid,
          createdByName: TEST_USERS.doctor.name,
          updatedAt: '2026-06-15T10:00:00Z',
        });
      });

      const sampleDoc = {
        id: 'labsmp-34-2',
        sampleId: 'SMP-26-0002',
        barcodeValue: 'SC-LAB-20260002-0002',
        orderId: 'diagord-34-2',
        orderNumber: 'LAB-2026-0002',
        patientId: TEST_USERS.patient1.patientDocId,
        patientCode: TEST_USERS.patient1.patientCode,
        patientName: TEST_USERS.patient1.name,
        branchId: 'branch-main',
        sampleType: 'Blood',
        collectionStatus: 'Collected',
        collectedAt: '2026-06-15T10:15:00Z',
        collectedByUid: TEST_USERS.receptionist.uid,
        collectedByName: 'Anita Desk',
        trackingHistory: [
          {
            timestamp: '2026-06-15T10:15:00Z',
            status: 'Collected',
            actorUid: TEST_USERS.receptionist.uid,
            actorName: 'Anita Desk',
            notes: 'Collected in EDTA tube',
          },
        ],
        createdAt: '2026-06-15T10:15:00Z',
        updatedAt: '2026-06-15T10:15:00Z',
      };

      // Accountant denied sample access; Receptionist can collect sample
      await assertFails(setDoc(doc(acct, 'diagnosticSamples', 'labsmp-acct-try'), { ...sampleDoc, id: 'labsmp-acct-try' }));
      await assertSucceeds(setDoc(doc(recep, 'diagnosticSamples', 'labsmp-34-2'), sampleDoc));

      const baseResult = {
        id: 'labres-34-2',
        reportNumber: 'RPT-LAB-2026-0002',
        orderId: 'diagord-34-2',
        orderNumber: 'LAB-2026-0002',
        sampleId: 'labsmp-34-2',
        patientId: TEST_USERS.patient1.patientDocId,
        patientCode: TEST_USERS.patient1.patientCode,
        patientName: TEST_USERS.patient1.name,
        consultationId: 'cons-34-2',
        doctorName: TEST_USERS.doctor.name,
        orderingBranchId: 'branch-main',
        performingBranchId: 'branch-main',
        processingStatus: 'Completed',
        assignedLabStaffUid: TEST_USERS.pharmacist.uid,
        assignedLabStaffName: 'Vikram Pharma',
        enteredByUid: TEST_USERS.pharmacist.uid,
        enteredByName: 'Vikram Pharma',
        enteredAt: '2026-06-15T11:00:00Z',
        entries: [
          {
            testId: 'test-cbc',
            testCode: 'CBC01',
            testName: 'Complete Blood Count',
            parameterId: 'param_hb',
            parameterName: 'Hemoglobin',
            value: '13.4',
            numericValue: 13.4,
            unit: 'g/dL',
            referenceRangeConfigured: false,
            abnormalFlag: 'Unspecified',
          },
        ],
        internalLabNotes: 'Internal QC ok',
        reportSummaryNotes: 'CBC completed',
        processingHistory: [
          {
            timestamp: '2026-06-15T11:00:00Z',
            status: 'Completed',
            actorUid: TEST_USERS.pharmacist.uid,
            actorName: 'Vikram Pharma',
          },
        ],
        verificationStatus: 'Unverified',
        releasedToPatient: false,
        revisionNumber: 1,
        revisionHistory: [],
        createdAt: '2026-06-15T11:00:00Z',
        updatedAt: '2026-06-15T11:00:00Z',
      };

      // Lab staff CANNOT create pre-verified or patient-released result
      await assertFails(
        setDoc(doc(pharma, 'diagnosticResults', 'labres-self-verify'), {
          ...baseResult,
          id: 'labres-self-verify',
          verificationStatus: 'Verified',
          releasedToPatient: true,
        })
      );

      // Lab staff CAN create Unverified result
      await assertSucceeds(setDoc(doc(pharma, 'diagnosticResults', 'labres-34-2'), baseResult));

      // Lab staff CANNOT self-approve existing Unverified result
      await assertFails(
        updateDoc(doc(pharma, 'diagnosticResults', 'labres-34-2'), {
          verificationStatus: 'Verified',
          releasedToPatient: true,
        })
      );

      // Accountant & non-lab Receptionist CANNOT read clinical lab results
      await assertFails(getDoc(doc(acct, 'diagnosticResults', 'labres-34-2')));
      await assertFails(getDoc(doc(recep, 'diagnosticResults', 'labres-34-2')));

      // Patient CANNOT read Unverified / unreleased result
      await assertFails(getDoc(doc(pat1, 'diagnosticResults', 'labres-34-2')));

      // Admin CANNOT impersonate Doctor verification
      await assertFails(
        updateDoc(doc(admin, 'diagnosticResults', 'labres-34-2'), {
          verificationStatus: 'Verified',
          verifiedByUid: TEST_USERS.admin.uid,
          verifiedByName: 'Dr. Admin',
          verifiedAt: '2026-06-15T11:30:00Z',
          updatedAt: '2026-06-15T11:30:00Z',
        })
      );

      // Doctor CAN verify & release to Patient Portal
      await assertSucceeds(
        updateDoc(doc(doctor, 'diagnosticResults', 'labres-34-2'), {
          verificationStatus: 'Verified',
          verifiedByUid: TEST_USERS.doctor.uid,
          verifiedByName: TEST_USERS.doctor.name,
          verifiedAt: '2026-06-15T11:30:00Z',
          releasedToPatient: true,
          releasedAt: '2026-06-15T11:30:00Z',
          releasedByUid: TEST_USERS.doctor.uid,
          releasedByName: TEST_USERS.doctor.name,
          updatedAt: '2026-06-15T11:30:00Z',
        })
      );

      // Patient 1 CAN now read & list own released verified report; Patient 2 strictly denied
      await assertSucceeds(getDoc(doc(pat1, 'diagnosticResults', 'labres-34-2')));
      await assertSucceeds(
        getDocs(
          query(
            collection(pat1, 'diagnosticResults'),
            where('patientId', '==', TEST_USERS.patient1.patientDocId),
            where('processingStatus', '==', 'Completed'),
            where('verificationStatus', '==', 'Verified'),
            where('releasedToPatient', '==', true),
            limit(100)
          )
        )
      );
      await assertFails(getDoc(doc(pat2, 'diagnosticResults', 'labres-34-2')));

      // Lab staff CANNOT modify Verified result
      await assertFails(
        updateDoc(doc(pharma, 'diagnosticResults', 'labres-34-2'), {
          reportSummaryNotes: 'Tampered post-verification',
        })
      );

      // Doctor CAN perform revision-preserving amendment
      await assertSucceeds(
        updateDoc(doc(doctor, 'diagnosticResults', 'labres-34-2'), {
          reportSummaryNotes: 'Amended after manual smear review',
          revisionNumber: 2,
          revisionHistory: [
            {
              revisionNumber: 1,
              revisedAt: '2026-06-15T12:00:00Z',
              revisedByUid: TEST_USERS.doctor.uid,
              revisedByName: TEST_USERS.doctor.name,
              reason: 'Manual slide confirmation',
              previousEntries: baseResult.entries,
              previousVerificationStatus: 'Verified',
            },
          ],
          updatedAt: '2026-06-15T12:00:00Z',
        })
      );
    });
  });
});

