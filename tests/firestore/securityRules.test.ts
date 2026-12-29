import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, limit, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import {
  buildAppointmentSlotId,
  buildDoctorDayScheduleId,
  buildQueueCounterId,
} from '../../src/lib/patientPortal';
import {
  asModularFirestore,
  assertDatabaseTargetsNamedId,
  ClinicTestEnvironment,
  createClinicTestEnvironment,
  getFirestoreDatabaseId,
  seedClinicIdentities,
  TEST_DATABASE_ID,
  TEST_DOCTORS,
  TEST_USERS,
} from './emulatorHelpers';

const DATE_A = '2026-12-15';
const TIME_1000 = '10:00 AM';
const TIME_1015 = '10:15 AM';
const TIME_1100 = '11:00 AM';

describe('Firestore Security Rules Suite (Emulator)', () => {
  let testEnv: ClinicTestEnvironment;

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
        branchId: 'branch-main',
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
        branchId: 'branch-main',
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
        branchId: 'branch-main',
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
        branchId: 'branch-main',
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
        branchId: 'branch-main',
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
          branchId: 'branch-main',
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
          branchId: 'branch-main',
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

  describe('J. Phase 35: Laboratory QC, Critical Result Safety & Permission Hardening', () => {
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

    it('blocks staff from modifying own labAuthorized field and blocks cross-order/rejected sample result writes', async () => {
      const admin = adminCtx();
      const pharma = pharmaCtx();
      const doctor = doctorCtx();

      // Even Admin cannot modify own labAuthorized field in /users/{uid}
      await assertFails(
        updateDoc(doc(admin, 'users', TEST_USERS.admin.uid), {
          labAuthorized: true,
        })
      );

      // Seed orders A & B plus a Collected sample for Order A and a Rejected sample for Order B
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = asModularFirestore(ctx);
        const makeOrder = (id: string, patId: string, patName: string) => ({
          id,
          orderNumber: `LAB-35-${id}`,
          patientId: patId,
          patientName: patName,
          consultationId: 'cons-35-sec',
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
          clinicalReason: 'CBC follow-up',
          priority: 'Urgent',
          status: 'Sample Collected',
          billingStatus: 'Unbilled',
          createdAt: '2026-06-20T09:00:00Z',
          createdByUid: TEST_USERS.doctor.uid,
          createdByName: TEST_USERS.doctor.name,
          updatedAt: '2026-06-20T09:00:00Z',
        });

        await setDoc(
          doc(db, 'diagnosticOrders', 'ord-35-sec-a'),
          makeOrder('ord-35-sec-a', TEST_USERS.patient1.patientDocId, TEST_USERS.patient1.name)
        );
        await setDoc(
          doc(db, 'diagnosticOrders', 'ord-35-sec-b'),
          makeOrder('ord-35-sec-b', TEST_USERS.patient2.patientDocId, TEST_USERS.patient2.name)
        );

        await setDoc(doc(db, 'diagnosticSamples', 'smp-35-sec-a'), {
          id: 'smp-35-sec-a',
          sampleId: 'SMP-35-A',
          barcodeValue: 'SC-LAB-35-A',
          orderId: 'ord-35-sec-a',
          orderNumber: 'LAB-35-ord-35-sec-a',
          patientId: TEST_USERS.patient1.patientDocId,
          patientName: TEST_USERS.patient1.name,
          branchId: 'branch-main',
          sampleType: 'Blood',
          collectionStatus: 'Collected',
          trackingHistory: [
            {
              timestamp: '2026-06-20T09:10:00Z',
              status: 'Collected',
              actorUid: TEST_USERS.pharmacist.uid,
              actorName: 'Vikram Pharma',
            },
          ],
          createdAt: '2026-06-20T09:10:00Z',
          updatedAt: '2026-06-20T09:10:00Z',
        });

        await setDoc(doc(db, 'diagnosticSamples', 'smp-35-sec-b-rej'), {
          id: 'smp-35-sec-b-rej',
          sampleId: 'SMP-35-B',
          barcodeValue: 'SC-LAB-35-B',
          orderId: 'ord-35-sec-b',
          orderNumber: 'LAB-35-ord-35-sec-b',
          patientId: TEST_USERS.patient2.patientDocId,
          patientName: TEST_USERS.patient2.name,
          branchId: 'branch-main',
          sampleType: 'Blood',
          collectionStatus: 'Rejected',
          trackingHistory: [
            {
              timestamp: '2026-06-20T09:10:00Z',
              status: 'Rejected',
              actorUid: TEST_USERS.pharmacist.uid,
              actorName: 'Vikram Pharma',
            },
          ],
          createdAt: '2026-06-20T09:10:00Z',
          updatedAt: '2026-06-20T09:10:00Z',
        });
      });

      const validResPayload = {
        id: 'labres-35-sec-1',
        reportNumber: 'RPT-35-SEC-1',
        orderId: 'ord-35-sec-a',
        orderNumber: 'LAB-35-ord-35-sec-a',
        sampleId: 'smp-35-sec-a',
        patientId: TEST_USERS.patient1.patientDocId,
        patientName: TEST_USERS.patient1.name,
        consultationId: 'cons-35-sec',
        doctorName: TEST_USERS.doctor.name,
        orderingBranchId: 'branch-main',
        performingBranchId: 'branch-main',
        processingStatus: 'Completed',
        enteredByUid: TEST_USERS.pharmacist.uid,
        enteredByName: 'Vikram Pharma',
        enteredAt: '2026-06-20T10:00:00Z',
        entries: [],
        processingHistory: [
          {
            timestamp: '2026-06-20T10:00:00Z',
            status: 'Completed',
            actorUid: TEST_USERS.pharmacist.uid,
            actorName: 'Vikram Pharma',
          },
        ],
        verificationStatus: 'Unverified',
        releasedToPatient: false,
        revisionNumber: 1,
        revisionHistory: [],
        createdAt: '2026-06-20T10:00:00Z',
        updatedAt: '2026-06-20T10:00:00Z',
      };

      // Mismatched sample -> order fails at Firestore rule level
      await assertFails(
        setDoc(doc(pharma, 'diagnosticResults', 'labres-35-mismatch'), {
          ...validResPayload,
          id: 'labres-35-mismatch',
          orderId: 'ord-35-sec-b',
          patientId: TEST_USERS.patient2.patientDocId,
          sampleId: 'smp-35-sec-a',
        })
      );

      // Rejected sample cannot accept new lab result
      await assertFails(
        setDoc(doc(pharma, 'diagnosticResults', 'labres-35-rejected'), {
          ...validResPayload,
          id: 'labres-35-rejected',
          orderId: 'ord-35-sec-b',
          patientId: TEST_USERS.patient2.patientDocId,
          sampleId: 'smp-35-sec-b-rej',
        })
      );

      // Matching order + active Collected sample succeeds
      await assertSucceeds(setDoc(doc(pharma, 'diagnosticResults', 'labres-35-sec-1'), validResPayload));
      expect(doctor).toBeTruthy();
    });

    it('enforces QC segregation of duties, Accountant/Patient isolation, and Doctor-only critical acknowledgement', async () => {
      const admin = adminCtx();
      const doctor = doctorCtx();
      const recep = recepCtx();
      const pharma = pharmaCtx();
      const acct = acctCtx();
      const pat1 = patient1Ctx();

      const qcCfg = {
        id: 'qccfg-35-1',
        controlTestName: 'Hematology Tri-Level QC',
        diagnosticTestId: 'test-cbc',
        diagnosticTestCode: 'CBC01',
        diagnosticTestName: 'Complete Blood Count',
        unit: 'g/dL',
        qcLimitsConfigured: true,
        minLimit: 11.5,
        maxLimit: 13.5,
        active: true,
        branchIds: ['branch-main'],
        configuredByUid: TEST_USERS.admin.uid,
        configuredByName: 'Dr. Admin',
        configuredByRole: 'Admin',
        configuredAt: '2026-06-20T08:00:00Z',
        updatedAt: '2026-06-20T08:00:00Z',
      };

      // Non-lab Receptionist & Accountant cannot write QC config
      await assertFails(setDoc(doc(recep, 'diagnosticQcConfigs', 'qccfg-35-1'), qcCfg));
      await assertFails(setDoc(doc(acct, 'diagnosticQcConfigs', 'qccfg-35-1'), qcCfg));
      await assertSucceeds(setDoc(doc(admin, 'diagnosticQcConfigs', 'qccfg-35-1'), qcCfg));

      const qcRecFailed = {
        id: 'qcrec-35-1',
        qcNumber: 'QC-35-100',
        qcConfigId: 'qccfg-35-1',
        controlTestName: 'Hematology Tri-Level QC',
        diagnosticTestId: 'test-cbc',
        diagnosticTestCode: 'CBC01',
        diagnosticTestName: 'Complete Blood Count',
        branchId: 'branch-main',
        qcResult: '15.0',
        numericValue: 15.0,
        unit: 'g/dL',
        timestamp: '2026-06-20T09:00:00Z',
        recordedByUid: TEST_USERS.pharmacist.uid,
        recordedByName: 'Vikram Pharma',
        reviewStatus: 'Failed',
        failureReason: 'Exceeded upper QC limit',
        correctiveAction: 'Analyzer recalibration triggered',
        blocksTestProcessing: true,
        qcHistory: [
          {
            timestamp: '2026-06-20T09:00:00Z',
            action: 'QC_RECORDED',
            actorUid: TEST_USERS.pharmacist.uid,
            actorName: 'Vikram Pharma',
            actorRole: 'Pharmacist',
            newStatus: 'Failed',
            notes: 'Out of limits',
          },
        ],
        createdAt: '2026-06-20T09:00:00Z',
        updatedAt: '2026-06-20T09:00:00Z',
      };

      await assertSucceeds(setDoc(doc(pharma, 'diagnosticQcRecords', 'qcrec-35-1'), qcRecFailed));

      // Patient & Accountant cannot read QC records
      await assertFails(getDoc(doc(pat1, 'diagnosticQcRecords', 'qcrec-35-1')));
      await assertFails(getDoc(doc(acct, 'diagnosticQcRecords', 'qcrec-35-1')));

      // Lab technician CANNOT self-clear their own failed QC record (segregation of duties)
      await assertFails(
        updateDoc(doc(pharma, 'diagnosticQcRecords', 'qcrec-35-1'), {
          reviewStatus: 'Cleared',
          blocksTestProcessing: false,
          qcHistory: [
            ...qcRecFailed.qcHistory,
            {
              timestamp: '2026-06-20T09:05:00Z',
              action: 'QC_REVIEWED',
              actorUid: TEST_USERS.pharmacist.uid,
              actorName: 'Vikram Pharma',
              actorRole: 'Pharmacist',
              previousStatus: 'Failed',
              newStatus: 'Cleared',
            },
          ],
          updatedAt: '2026-06-20T09:05:00Z',
        })
      );

      // Admin CAN clear QC record with append-only history
      await assertSucceeds(
        updateDoc(doc(admin, 'diagnosticQcRecords', 'qcrec-35-1'), {
          reviewStatus: 'Cleared',
          reviewedByUid: TEST_USERS.admin.uid,
          reviewedByName: 'Dr. Admin',
          reviewedAt: '2026-06-20T09:10:00Z',
          blocksTestProcessing: false,
          qcHistory: [
            ...qcRecFailed.qcHistory,
            {
              timestamp: '2026-06-20T09:10:00Z',
              action: 'QC_REVIEWED',
              actorUid: TEST_USERS.admin.uid,
              actorName: 'Dr. Admin',
              actorRole: 'Admin',
              previousStatus: 'Failed',
              newStatus: 'Cleared',
              notes: 'Supervisor verified repeat QC run',
            },
          ],
          updatedAt: '2026-06-20T09:10:00Z',
        })
      );

      // Seed linked diagnostic result for critical alert test
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = asModularFirestore(ctx);
        await setDoc(doc(db, 'diagnosticResults', 'labres-crit-35'), {
          id: 'labres-crit-35',
          reportNumber: 'RPT-CRIT-35',
          orderId: 'ord-crit-35',
          orderNumber: 'LAB-CRIT-35',
          sampleId: 'smp-crit-35',
          patientId: TEST_USERS.patient1.patientDocId,
          patientName: TEST_USERS.patient1.name,
          consultationId: 'cons-crit-35',
          doctorName: TEST_USERS.doctor.name,
          orderingBranchId: 'branch-main',
          performingBranchId: 'branch-main',
          processingStatus: 'Completed',
          entries: [],
          processingHistory: [
            {
              timestamp: '2026-06-20T09:30:00Z',
              status: 'Completed',
              actorUid: TEST_USERS.pharmacist.uid,
              actorName: 'Vikram Pharma',
            },
          ],
          verificationStatus: 'Unverified',
          releasedToPatient: false,
          revisionNumber: 1,
          revisionHistory: [],
          createdAt: '2026-06-20T09:30:00Z',
          updatedAt: '2026-06-20T09:30:00Z',
        });
      });

      const critAlert = {
        id: 'crit-35-sec',
        alertNumber: 'CRIT-SEC-01',
        resultId: 'labres-crit-35',
        reportNumber: 'RPT-CRIT-35',
        orderId: 'ord-crit-35',
        orderNumber: 'LAB-CRIT-35',
        sampleId: 'smp-crit-35',
        patientId: TEST_USERS.patient1.patientDocId,
        patientName: TEST_USERS.patient1.name,
        orderingBranchId: 'branch-main',
        performingBranchId: 'branch-main',
        doctorName: TEST_USERS.doctor.name,
        criticalBasis: 'Configured Clinical Rule',
        clinicalJustification: 'Configured Hemoglobin critical rule matched (6.4 g/dL)',
        flaggedByUid: TEST_USERS.pharmacist.uid,
        flaggedByName: 'Vikram Pharma',
        flaggedByRole: 'Pharmacist',
        flaggedAt: '2026-06-20T09:35:00Z',
        status: 'Pending Acknowledgement',
        alertHistory: [
          {
            timestamp: '2026-06-20T09:35:00Z',
            event: 'Created',
            actorUid: TEST_USERS.pharmacist.uid,
            actorName: 'Vikram Pharma',
            actorRole: 'Pharmacist',
            notes: 'Critical rule triggered',
          },
        ],
        createdAt: '2026-06-20T09:35:00Z',
        updatedAt: '2026-06-20T09:35:00Z',
      };

      await assertSucceeds(setDoc(doc(pharma, 'diagnosticCriticalAlerts', 'crit-35-sec'), critAlert));

      // Patient & Accountant cannot read critical alerts
      await assertFails(getDoc(doc(pat1, 'diagnosticCriticalAlerts', 'crit-35-sec')));
      await assertFails(getDoc(doc(acct, 'diagnosticCriticalAlerts', 'crit-35-sec')));

      // Admin CANNOT falsely mark Doctor acknowledgement
      await assertFails(
        updateDoc(doc(admin, 'diagnosticCriticalAlerts', 'crit-35-sec'), {
          status: 'Acknowledged',
          acknowledgedByUid: TEST_USERS.admin.uid,
          acknowledgedByName: 'Dr. Admin',
          acknowledgedAt: '2026-06-20T09:40:00Z',
          alertHistory: [
            ...critAlert.alertHistory,
            {
              timestamp: '2026-06-20T09:40:00Z',
              event: 'Acknowledged',
              actorUid: TEST_USERS.admin.uid,
              actorName: 'Dr. Admin',
              actorRole: 'Admin',
            },
          ],
          updatedAt: '2026-06-20T09:40:00Z',
        })
      );

      // Active Doctor CAN acknowledge critical alert with append-only history
      await assertSucceeds(
        updateDoc(doc(doctor, 'diagnosticCriticalAlerts', 'crit-35-sec'), {
          status: 'Acknowledged',
          acknowledgedByUid: TEST_USERS.doctor.uid,
          acknowledgedByName: TEST_USERS.doctor.name,
          acknowledgedAt: '2026-06-20T09:45:00Z',
          alertHistory: [
            ...critAlert.alertHistory,
            {
              timestamp: '2026-06-20T09:45:00Z',
              event: 'Acknowledged',
              actorUid: TEST_USERS.doctor.uid,
              actorName: TEST_USERS.doctor.name,
              actorRole: 'Doctor',
              notes: 'Doctor reviewed critical report.',
            },
          ],
          updatedAt: '2026-06-20T09:45:00Z',
        })
      );
    });
  });

  describe('K. Phase 36: Radiology & Imaging Security Rules', () => {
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

    it('restricts imagingTests catalogue mutations to Admin/Doctor/labAuthorized staff while allowing verified reads', async () => {
      const admin = adminCtx();
      const recep = recepCtx();
      const acct = acctCtx();
      const pat1 = patient1Ctx();

      const studyPayload = {
        id: 'img-test-xr1',
        testCode: 'XR-CHEST',
        name: 'X-Ray Chest PA',
        modality: 'X-Ray',
        bodyRegion: 'Chest',
        preparationInstructions: 'Remove metal jewelry',
        turnaroundHours: 4,
        price: 650,
        taxPercent: 5,
        branchIds: ['branch-main'],
        active: true,
        createdAt: '2026-06-25T09:00:00Z',
        updatedAt: '2026-06-25T09:00:00Z',
      };

      // Receptionist, Accountant, and Patient cannot create catalogue items
      await assertFails(setDoc(doc(recep, 'imagingTests', 'img-test-xr1'), studyPayload));
      await assertFails(setDoc(doc(acct, 'imagingTests', 'img-test-xr1'), studyPayload));
      await assertFails(setDoc(doc(pat1, 'imagingTests', 'img-test-xr1'), studyPayload));

      // Admin can create; active staff and verified patient can read
      await assertSucceeds(setDoc(doc(admin, 'imagingTests', 'img-test-xr1'), studyPayload));
      await assertSucceeds(getDoc(doc(recep, 'imagingTests', 'img-test-xr1')));
      await assertSucceeds(getDoc(doc(pat1, 'imagingTests', 'img-test-xr1')));
    });

    it('enforces Doctor-only imagingOrders creation, Doctor-only verification status sync, and blocks Accountant reads/writes', async () => {
      const admin = adminCtx();
      const doctor = doctorCtx();
      const recep = recepCtx();
      const acct = acctCtx();
      const pat1 = patient1Ctx();

      const validOrder = {
        id: 'img-ord-36-1',
        orderNumber: 'IMG-2026-0001',
        patientId: TEST_USERS.patient1.patientDocId,
        patientCode: TEST_USERS.patient1.patientCode,
        patientName: TEST_USERS.patient1.name,
        consultationId: 'cons-36-1',
        doctorId: TEST_USERS.doctor.uid,
        doctorName: TEST_USERS.doctor.name,
        orderingBranchId: 'branch-main',
        performingBranchId: 'branch-main',
        studies: [
          {
            testId: 'img-test-xr1',
            testCode: 'XR-CHEST',
            testName: 'X-Ray Chest PA',
            modality: 'X-Ray',
            bodyRegion: 'Chest',
            preparationInstructions: 'Remove metal jewelry',
            turnaroundHours: 4,
            unitPrice: 650,
            taxPercent: 5,
          },
        ],
        clinicalIndication: 'Persistent cough > 14 days',
        priority: 'Routine',
        status: 'Ordered',
        billingStatus: 'Unbilled',
        workflowHistory: [
          {
            timestamp: '2026-06-25T10:00:00Z',
            status: 'Ordered',
            actorUid: TEST_USERS.doctor.uid,
            actorName: TEST_USERS.doctor.name,
            actorRole: 'Doctor',
          },
        ],
        createdAt: '2026-06-25T10:00:00Z',
        createdByUid: TEST_USERS.doctor.uid,
        createdByName: TEST_USERS.doctor.name,
        updatedAt: '2026-06-25T10:00:00Z',
      };

      // Admin, Receptionist, Accountant, Patient cannot create imagingOrders
      await assertFails(
        setDoc(doc(admin, 'imagingOrders', 'img-ord-36-1'), {
          ...validOrder,
          createdByUid: TEST_USERS.admin.uid,
        })
      );
      await assertFails(
        setDoc(doc(recep, 'imagingOrders', 'img-ord-36-1'), {
          ...validOrder,
          createdByUid: TEST_USERS.receptionist.uid,
        })
      );
      await assertFails(setDoc(doc(acct, 'imagingOrders', 'img-ord-36-1'), validOrder));
      await assertFails(setDoc(doc(pat1, 'imagingOrders', 'img-ord-36-1'), validOrder));

      // Doctor creates valid imagingOrder
      await assertSucceeds(setDoc(doc(doctor, 'imagingOrders', 'img-ord-36-1'), validOrder));

      // Receptionist can advance check-in workflow status with workflowHistory growth
      await assertSucceeds(
        updateDoc(doc(recep, 'imagingOrders', 'img-ord-36-1'), {
          status: 'Patient Checked In',
          workflowHistory: [
            ...validOrder.workflowHistory,
            {
              timestamp: '2026-06-25T10:20:00Z',
              status: 'Patient Checked In',
              actorUid: TEST_USERS.receptionist.uid,
              actorName: 'Anita Desk',
              actorRole: 'Receptionist',
            },
          ],
          updatedAt: '2026-06-25T10:20:00Z',
        })
      );

      // Non-Doctor CANNOT advance order to Report Verified or Released to Patient
      await assertFails(
        updateDoc(doc(admin, 'imagingOrders', 'img-ord-36-1'), {
          status: 'Report Verified',
          workflowHistory: [
            ...validOrder.workflowHistory,
            {
              timestamp: '2026-06-25T10:25:00Z',
              status: 'Report Verified',
              actorUid: TEST_USERS.admin.uid,
              actorName: 'Dr. Admin',
              actorRole: 'Admin',
            },
          ],
          updatedAt: '2026-06-25T10:25:00Z',
        })
      );

      // Accountant can read single order for invoice reconciliation via getDoc, NOT list orders or mutate workflow
      await assertFails(
        updateDoc(doc(acct, 'imagingOrders', 'img-ord-36-1'), {
          status: 'Scheduled',
          workflowHistory: [
            ...validOrder.workflowHistory,
            {
              timestamp: '2026-06-25T10:30:00Z',
              status: 'Scheduled',
              actorUid: TEST_USERS.accountant.uid,
              actorName: 'Suresh Accounts',
              actorRole: 'Accountant',
            },
          ],
          updatedAt: '2026-06-25T10:30:00Z',
        })
      );
    });

    it('isolates imagingAppointments to patient-owned active appointments and blocks Accountant mutations', async () => {
      const doctor = doctorCtx();
      const recep = recepCtx();
      const acct = acctCtx();
      const pat1 = patient1Ctx();
      const pat2 = patient2Ctx();

      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = asModularFirestore(ctx);
        await setDoc(doc(db, 'imagingOrders', 'img-ord-apt'), {
          id: 'img-ord-apt',
          orderNumber: 'IMG-2026-0002',
          patientId: TEST_USERS.patient1.patientDocId,
          patientName: TEST_USERS.patient1.name,
          consultationId: 'cons-apt-1',
          doctorId: TEST_USERS.doctor.uid,
          doctorName: TEST_USERS.doctor.name,
          orderingBranchId: 'branch-main',
          performingBranchId: 'branch-main',
          studies: [
            {
              testId: 'img-test-xr1',
              testCode: 'XR-CHEST',
              testName: 'X-Ray Chest PA',
              modality: 'X-Ray',
            },
          ],
          clinicalIndication: 'Follow-up chest scan',
          priority: 'Routine',
          status: 'Ordered',
          billingStatus: 'Unbilled',
          workflowHistory: [
            {
              timestamp: '2026-06-25T09:00:00Z',
              status: 'Ordered',
              actorUid: TEST_USERS.doctor.uid,
              actorName: TEST_USERS.doctor.name,
              actorRole: 'Doctor',
            },
          ],
          createdAt: '2026-06-25T09:00:00Z',
          createdByUid: TEST_USERS.doctor.uid,
          createdByName: TEST_USERS.doctor.name,
          updatedAt: '2026-06-25T09:00:00Z',
        });
      });

      const aptDoc = {
        id: 'img-apt-36-1',
        appointmentNumber: 'IMG-APT-001',
        orderId: 'img-ord-apt',
        orderNumber: 'IMG-2026-0002',
        patientId: TEST_USERS.patient1.patientDocId,
        patientName: TEST_USERS.patient1.name,
        branchId: 'branch-main',
        modality: 'X-Ray',
        studySummary: 'XR-CHEST (X-Ray Chest PA)',
        scheduledDate: '2026-06-28',
        scheduledTime: '10:00 AM',
        durationMinutes: 20,
        preparationInstructions: 'Remove metallic jewelry.',
        status: 'Confirmed',
        createdByUid: TEST_USERS.receptionist.uid,
        createdByName: 'Anita Desk',
        createdAt: '2026-06-25T09:30:00Z',
        updatedAt: '2026-06-25T09:30:00Z',
      };

      // Accountant denied creating/reading imagingAppointments
      await assertFails(setDoc(doc(acct, 'imagingAppointments', 'img-apt-36-1'), aptDoc));

      // Receptionist creates appointment; patient1 reads own; patient2 denied
      await assertSucceeds(setDoc(doc(recep, 'imagingAppointments', 'img-apt-36-1'), aptDoc));
      await assertSucceeds(getDoc(doc(pat1, 'imagingAppointments', 'img-apt-36-1')));
      await assertFails(getDoc(doc(pat2, 'imagingAppointments', 'img-apt-36-1')));
      await assertFails(getDoc(doc(acct, 'imagingAppointments', 'img-apt-36-1')));

      // Doctor can reschedule
      await assertSucceeds(
        updateDoc(doc(doctor, 'imagingAppointments', 'img-apt-36-1'), {
          scheduledTime: '11:30 AM',
          status: 'Rescheduled',
          rescheduledFromDate: '2026-06-28',
          rescheduledFromTime: '10:00 AM',
          rescheduleReason: 'Scanner calibration slot',
          updatedAt: '2026-06-25T10:00:00Z',
        })
      );
    });

    it('enforces Doctor-only verification/release and revision-preserving amendment on imagingReports, plus strict Patient Portal isolation', async () => {
      const admin = adminCtx();
      const doctor = doctorCtx();
      const recep = recepCtx();
      const pharma = pharmaCtx();
      const acct = acctCtx();
      const pat1 = patient1Ctx();
      const pat2 = patient2Ctx();

      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = asModularFirestore(ctx);
        // Promote pharmacist to labAuthorized for imaging technician workflow
        await updateDoc(doc(db, 'users', TEST_USERS.pharmacist.uid), { labAuthorized: true });
        await setDoc(doc(db, 'imagingOrders', 'img-ord-rpt'), {
          id: 'img-ord-rpt',
          orderNumber: 'IMG-2026-0003',
          patientId: TEST_USERS.patient1.patientDocId,
          patientName: TEST_USERS.patient1.name,
          consultationId: 'cons-rpt-1',
          doctorId: TEST_USERS.doctor.uid,
          doctorName: TEST_USERS.doctor.name,
          orderingBranchId: 'branch-main',
          performingBranchId: 'branch-main',
          studies: [
            {
              testId: 'img-test-xr1',
              testCode: 'XR-CHEST',
              testName: 'X-Ray Chest PA',
              modality: 'X-Ray',
            },
          ],
          clinicalIndication: 'Fever & chest pain',
          priority: 'Urgent',
          status: 'Images Acquired',
          billingStatus: 'Unbilled',
          workflowHistory: [
            {
              timestamp: '2026-06-25T09:00:00Z',
              status: 'Ordered',
              actorUid: TEST_USERS.doctor.uid,
              actorName: TEST_USERS.doctor.name,
              actorRole: 'Doctor',
            },
          ],
          createdAt: '2026-06-25T09:00:00Z',
          createdByUid: TEST_USERS.doctor.uid,
          createdByName: TEST_USERS.doctor.name,
          updatedAt: '2026-06-25T09:00:00Z',
        });
      });

      const draftReport = {
        id: 'img-rpt-36-1',
        reportNumber: 'IMG-RPT-003',
        orderId: 'img-ord-rpt',
        orderNumber: 'IMG-2026-0003',
        patientId: TEST_USERS.patient1.patientDocId,
        patientName: TEST_USERS.patient1.name,
        consultationId: 'cons-rpt-1',
        doctorId: TEST_USERS.doctor.uid,
        doctorName: TEST_USERS.doctor.name,
        orderingBranchId: 'branch-main',
        performingBranchId: 'branch-main',
        modality: 'X-Ray',
        studySummary: 'XR-CHEST (X-Ray Chest PA)',
        findings: 'Clear lung fields, normal cardiac silhouette.',
        impression: 'No acute cardiopulmonary abnormality.',
        verificationStatus: 'Draft',
        releasedToPatient: false,
        authoredByUid: TEST_USERS.pharmacist.uid,
        authoredByName: 'Vikram Pharma',
        authoredByRole: 'Pharmacist',
        authoredAt: '2026-06-25T10:15:00Z',
        revisionNumber: 1,
        revisionHistory: [],
        attachments: [],
        createdAt: '2026-06-25T10:15:00Z',
        updatedAt: '2026-06-25T10:15:00Z',
      };

      // Self-release on create rejected
      await assertFails(
        setDoc(doc(pharma, 'imagingReports', 'img-rpt-36-1'), {
          ...draftReport,
          verificationStatus: 'Verified',
          releasedToPatient: true,
        })
      );

      // Valid Draft created by labAuthorized imaging staff
      await assertSucceeds(setDoc(doc(pharma, 'imagingReports', 'img-rpt-36-1'), draftReport));

      // Draft hidden from patient, receptionist, and accountant
      await assertFails(getDoc(doc(pat1, 'imagingReports', 'img-rpt-36-1')));
      await assertFails(getDoc(doc(recep, 'imagingReports', 'img-rpt-36-1')));
      await assertFails(getDoc(doc(acct, 'imagingReports', 'img-rpt-36-1')));

      // Admin & imaging tech CANNOT verify or release report
      await assertFails(
        updateDoc(doc(admin, 'imagingReports', 'img-rpt-36-1'), {
          verificationStatus: 'Verified',
          verifiedByUid: TEST_USERS.admin.uid,
          releasedToPatient: true,
          updatedAt: '2026-06-25T10:25:00Z',
        })
      );
      await assertFails(
        updateDoc(doc(pharma, 'imagingReports', 'img-rpt-36-1'), {
          verificationStatus: 'Verified',
          verifiedByUid: TEST_USERS.pharmacist.uid,
          releasedToPatient: true,
          updatedAt: '2026-06-25T10:26:00Z',
        })
      );

      // Doctor verifies and releases to Patient Portal
      await assertSucceeds(
        updateDoc(doc(doctor, 'imagingReports', 'img-rpt-36-1'), {
          verificationStatus: 'Verified',
          verifiedByUid: TEST_USERS.doctor.uid,
          verifiedByName: TEST_USERS.doctor.name,
          verifiedAt: '2026-06-25T10:30:00Z',
          releasedToPatient: true,
          releasedAt: '2026-06-25T10:30:00Z',
          releasedByUid: TEST_USERS.doctor.uid,
          releasedByName: TEST_USERS.doctor.name,
          updatedAt: '2026-06-25T10:30:00Z',
        })
      );

      // Patient 1 reads own verified & released report; Patient 2 denied
      await assertSucceeds(getDoc(doc(pat1, 'imagingReports', 'img-rpt-36-1')));
      await assertFails(getDoc(doc(pat2, 'imagingReports', 'img-rpt-36-1')));

      // Silent amendment without incrementing revisionHistory/revisionNumber denied even for Doctor
      await assertFails(
        updateDoc(doc(doctor, 'imagingReports', 'img-rpt-36-1'), {
          findings: 'Silently altered findings without revision snapshot',
          verifiedByUid: TEST_USERS.doctor.uid,
          updatedAt: '2026-06-25T10:40:00Z',
        })
      );

      // Doctor revision-preserving amendment succeeds
      await assertSucceeds(
        updateDoc(doc(doctor, 'imagingReports', 'img-rpt-36-1'), {
          findings: 'Subtle right basal linear atelectasis noted on review.',
          impression: 'Minimal right basal linear atelectasis.',
          isAmended: true,
          amendedByUid: TEST_USERS.doctor.uid,
          amendedByName: TEST_USERS.doctor.name,
          amendedAt: '2026-06-25T10:45:00Z',
          lastAmendmentReason: 'Additional review of right lower zone',
          revisionNumber: 2,
          revisionHistory: [
            {
              revisionNumber: 1,
              amendedAt: '2026-06-25T10:45:00Z',
              amendedByUid: TEST_USERS.doctor.uid,
              amendedByName: TEST_USERS.doctor.name,
              reason: 'Additional review of right lower zone',
              previousFindings: draftReport.findings,
              previousImpression: draftReport.impression,
              previousVerificationStatus: 'Verified',
            },
          ],
          verifiedByUid: TEST_USERS.doctor.uid,
          updatedAt: '2026-06-25T10:45:00Z',
        })
      );
    });

    it('SECTION L: Clinical Referral & Specialist Coordination Security Rules', async () => {
      const admin = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.admin.uid, {
          email: TEST_USERS.admin.email,
          email_verified: true,
        })
      );
      const doctor = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.doctor.uid, {
          email: TEST_USERS.doctor.email,
          email_verified: true,
        })
      );
      const recep = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.receptionist.uid, {
          email: TEST_USERS.receptionist.email,
          email_verified: true,
        })
      );
      const acct = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.accountant.uid, {
          email: TEST_USERS.accountant.email,
          email_verified: true,
        })
      );
      const pat1 = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.patient1.uid, {
          email: TEST_USERS.patient1.email,
          email_verified: true,
        })
      );
      const pat2 = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.patient2.uid, {
          email: TEST_USERS.patient2.email,
          email_verified: true,
        })
      );

      const specialistDoc = {
        id: 'spec-cardio-1',
        name: 'Dr. Vikram Malhotra',
        department: 'Cardiology',
        designation: 'Senior Interventional Cardiologist',
        qualification: 'DM Cardiology',
        branchId: 'branch-main',
        workingDays: ['Monday', 'Wednesday', 'Friday'],
        workingHours: '10:00 - 14:00',
        slotDurationMinutes: 30,
        active: true,
        acceptingReferrals: true,
        createdAt: '2026-12-08T10:00:00Z',
        updatedAt: '2026-12-08T10:00:00Z',
      };

      // Admin creates specialist directory entry; non-admin denied
      await assertFails(setDoc(doc(doctor, 'specialistDirectory', 'spec-cardio-1'), specialistDoc));
      await assertFails(setDoc(doc(recep, 'specialistDirectory', 'spec-cardio-1'), specialistDoc));
      await assertSucceeds(setDoc(doc(admin, 'specialistDirectory', 'spec-cardio-1'), specialistDoc));

      // Authenticated users can read specialist directory
      await assertSucceeds(getDoc(doc(doctor, 'specialistDirectory', 'spec-cardio-1')));
      await assertSucceeds(getDoc(doc(pat1, 'specialistDirectory', 'spec-cardio-1')));

      const referralDoc = {
        id: 'ref-38-001',
        referralNumber: 'REF-2026-0001',
        patientId: TEST_USERS.patient1.patientDocId,
        patientCode: TEST_USERS.patient1.patientCode,
        patientName: TEST_USERS.patient1.name,
        patientPhone: '9876543210',
        consultationId: 'cons-38-1',
        referringDoctorId: TEST_USERS.doctor.uid,
        referringDoctorName: TEST_USERS.doctor.name,
        referringBranchId: 'branch-main',
        destinationType: 'Internal Specialist',
        destinationSpecialistId: 'spec-cardio-1',
        destinationSpecialistName: 'Dr. Vikram Malhotra',
        destinationDepartment: 'Cardiology',
        referralDate: '2026-12-08',
        priority: 'Urgent',
        clinicalReason: 'Exertional angina evaluation',
        requestedService: '2D Echocardiogram and TMT',
        status: 'Draft',
        workflowHistory: [
          {
            timestamp: '2026-12-08T10:05:00Z',
            status: 'Draft',
            actorUid: TEST_USERS.doctor.uid,
            actorName: TEST_USERS.doctor.name,
            actorRole: 'Doctor',
            notes: 'Drafted referral',
          },
        ],
        attachments: [],
        releasedToPatient: false,
        createdByUid: TEST_USERS.doctor.uid,
        createdByName: TEST_USERS.doctor.name,
        createdAt: '2026-12-08T10:05:00Z',
        updatedAt: '2026-12-08T10:05:00Z',
      };

      // Only Doctor can create referral; Receptionist & Patient denied
      await assertFails(setDoc(doc(recep, 'clinicalReferrals', 'ref-38-001'), referralDoc));
      await assertFails(setDoc(doc(pat1, 'clinicalReferrals', 'ref-38-001'), referralDoc));
      await assertSucceeds(setDoc(doc(doctor, 'clinicalReferrals', 'ref-38-001'), referralDoc));

      // While Draft, patient cannot read
      await assertFails(getDoc(doc(pat1, 'clinicalReferrals', 'ref-38-001')));

      // Accountant denied reading clinical referrals
      await assertFails(getDoc(doc(acct, 'clinicalReferrals', 'ref-38-001')));

      // Doctor approves & releases referral to patient
      await assertSucceeds(
        updateDoc(doc(doctor, 'clinicalReferrals', 'ref-38-001'), {
          status: 'Approved',
          releasedToPatient: true,
          releasedAt: '2026-12-08T10:10:00Z',
          releasedByUid: TEST_USERS.doctor.uid,
          releasedByName: TEST_USERS.doctor.name,
          updatedAt: '2026-12-08T10:10:00Z',
        })
      );

      // Patient 1 can now read own released referral; Patient 2 denied
      await assertSucceeds(getDoc(doc(pat1, 'clinicalReferrals', 'ref-38-001')));
      await assertFails(getDoc(doc(pat2, 'clinicalReferrals', 'ref-38-001')));

      // Delete is denied for all
      await assertFails(deleteDoc(doc(admin, 'clinicalReferrals', 'ref-38-001')));
    });

    it('SECTION M: Vaccination & Immunization Security Rules (Phase 41)', async () => {
      const admin = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.admin.uid, {
          email: TEST_USERS.admin.email,
          email_verified: true,
        })
      );
      const doctor = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.doctor.uid, {
          email: TEST_USERS.doctor.email,
          email_verified: true,
        })
      );
      const recep = staffCtx();
      const pharm = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.pharmacist.uid, {
          email: TEST_USERS.pharmacist.email,
          email_verified: true,
        })
      );
      const acct = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.accountant.uid, {
          email: TEST_USERS.accountant.email,
          email_verified: true,
        })
      );
      const pat1 = patient1Ctx();
      const pat2 = patient2Ctx();
      const unauth = unauthCtx();

      const catalogueDoc = {
        id: 'vcat-41-hepb',
        name: 'Recombinant Hepatitis B Vaccine',
        description: 'Adult Hepatitis B immunization series.',
        manufacturer: 'Serum Institute of India',
        targetDisease: 'Hepatitis B',
        totalDosesInSeries: 3,
        recommendedIntervalDays: 30,
        routeOfAdministration: 'Intramuscular',
        standardSite: 'Left Deltoid',
        storageTemperatureGuidance: '2°C to 8°C',
        vaccineChargePaise: 45000,
        administrationChargePaise: 15000,
        billingAmountPaise: 60000,
        linkedMedicineId: 'med-vac-hepb',
        active: true,
        doctorApproved: true,
      };

      // 1. vaccineCatalogue permissions
      await assertFails(setDoc(doc(recep, 'vaccineCatalogue', 'vcat-41-hepb'), catalogueDoc));
      await assertFails(setDoc(doc(pharm, 'vaccineCatalogue', 'vcat-41-hepb'), catalogueDoc));
      await assertFails(setDoc(doc(pat1, 'vaccineCatalogue', 'vcat-41-hepb'), catalogueDoc));
      await assertSucceeds(setDoc(doc(doctor, 'vaccineCatalogue', 'vcat-41-hepb'), catalogueDoc));
      await assertSucceeds(getDoc(doc(pat1, 'vaccineCatalogue', 'vcat-41-hepb')));
      await assertFails(getDoc(doc(unauth, 'vaccineCatalogue', 'vcat-41-hepb')));
      await assertFails(deleteDoc(doc(admin, 'vaccineCatalogue', 'vcat-41-hepb')));

      const baseVacRecord = {
        id: 'vac-41-001',
        vaccinationNumber: 'VAC-2026-4101',
        patientId: TEST_USERS.patient1.patientDocId,
        patientCode: TEST_USERS.patient1.patientCode,
        patientName: TEST_USERS.patient1.name,
        patientPhone: TEST_USERS.patient1.phone,
        catalogueItemId: 'vcat-41-hepb',
        vaccineName: 'Recombinant Hepatitis B Vaccine',
        targetDisease: 'Hepatitis B',
        doseNumber: 1,
        totalDosesInSeries: 3,
        scheduledDateTime: '2026-12-20T10:00',
        status: 'Scheduled',
        branchId: 'branch-main',
        consentRequired: true,
        consentObtained: false,
        safetyChecklist: [
          { id: 'vchk-1', label: 'Patient Identity Verified', verified: true },
          { id: 'vchk-5', label: 'Informed Consent Acknowledged', verified: false },
        ],
        billingAmountPaise: 60000,
        billingStatus: 'Unbilled',
        releasedToPatient: true,
        createdAt: '2026-12-09T10:00:00Z',
        createdByUid: TEST_USERS.receptionist.uid,
        createdByName: 'Anita Desk',
        updatedAt: '2026-12-09T10:00:00Z',
      };

      // 2. vaccinationRecords create permissions
      await assertFails(setDoc(doc(pat1, 'vaccinationRecords', 'vac-41-001'), baseVacRecord));
      await assertFails(setDoc(doc(acct, 'vaccinationRecords', 'vac-41-001'), baseVacRecord));
      await assertFails(
        setDoc(doc(recep, 'vaccinationRecords', 'vac-41-001'), {
          ...baseVacRecord,
          status: 'Administered',
        })
      );
      await assertSucceeds(setDoc(doc(recep, 'vaccinationRecords', 'vac-41-001'), baseVacRecord));

      // 3. vaccinationRecords read isolation
      await assertFails(getDoc(doc(acct, 'vaccinationRecords', 'vac-41-001')));
      await assertFails(getDoc(doc(pat2, 'vaccinationRecords', 'vac-41-001')));
      await assertSucceeds(getDoc(doc(pat1, 'vaccinationRecords', 'vac-41-001')));
      await assertSucceeds(getDoc(doc(doctor, 'vaccinationRecords', 'vac-41-001')));

      // 4. Role boundaries on clinical administration & next-dose recommendations
      await assertFails(
        updateDoc(doc(recep, 'vaccinationRecords', 'vac-41-001'), {
          status: 'Administered',
          authorizedByDoctorUid: TEST_USERS.doctor.uid,
          updatedAt: '2026-12-20T10:05:00Z',
        })
      );
      await assertFails(
        updateDoc(doc(pharm, 'vaccinationRecords', 'vac-41-001'), {
          status: 'Administered',
          // missing authorizedByDoctorUid
          updatedAt: '2026-12-20T10:05:00Z',
        })
      );
      await assertFails(
        updateDoc(doc(pharm, 'vaccinationRecords', 'vac-41-001'), {
          nextDoseRecommended: true,
          nextDoseRecommendedDate: '2027-01-20',
          updatedAt: '2026-12-20T10:05:00Z',
        })
      );
      await assertSucceeds(
        updateDoc(doc(pharm, 'vaccinationRecords', 'vac-41-001'), {
          status: 'Administered',
          consentObtained: true,
          batchId: 'batch-hbv-01',
          batchNumber: 'HBV-01',
          batchExpiryDate: '2027-06-30',
          authorizedByDoctorUid: TEST_USERS.doctor.uid,
          authorizedByDoctorName: TEST_USERS.doctor.name,
          updatedAt: '2026-12-20T10:05:00Z',
        })
      );

      // Doctor sets next-dose recommendation; patient still cannot read Cancelled records
      await assertSucceeds(
        updateDoc(doc(doctor, 'vaccinationRecords', 'vac-41-001'), {
          nextDoseRecommended: true,
          nextDoseNumber: 2,
          nextDoseRecommendedDate: '2027-01-20',
          updatedAt: '2026-12-20T10:06:00Z',
        })
      );
      await assertFails(deleteDoc(doc(admin, 'vaccinationRecords', 'vac-41-001')));

      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = asModularFirestore(ctx);
        await setDoc(doc(db, 'vaccinationRecords', 'vac-41-cancelled'), {
          ...baseVacRecord,
          id: 'vac-41-cancelled',
          vaccinationNumber: 'VAC-2026-4102',
          doseNumber: 2,
          status: 'Cancelled',
          releasedToPatient: false,
        });
      });
      await assertFails(getDoc(doc(pat1, 'vaccinationRecords', 'vac-41-cancelled')));

      // 5. Doctor vaccination stockMovements & vaccination_service invoice rules
      const validMovement = {
        id: 'mov-vac-41-1',
        medicineId: 'med-vac-hepb',
        medicineName: 'Hep-B Engerix Vial',
        batchId: 'batch-hbv-01',
        batchNumber: 'HBV-01',
        movementType: 'Vaccination',
        delta: -1,
        referenceType: 'vaccination',
        referenceId: 'vac-41-001',
        actorUid: TEST_USERS.doctor.uid,
        createdAt: '2026-12-20T10:05:00Z',
        branchId: 'branch-main',
      };
      await assertFails(setDoc(doc(recep, 'stockMovements', 'mov-vac-41-recep'), { ...validMovement, id: 'mov-vac-41-recep', actorUid: TEST_USERS.receptionist.uid }));
      await assertFails(setDoc(doc(doctor, 'stockMovements', 'mov-vac-41-pos'), { ...validMovement, id: 'mov-vac-41-pos', delta: 1 }));
      await assertSucceeds(setDoc(doc(doctor, 'stockMovements', 'mov-vac-41-1'), validMovement));

      await assertSucceeds(
        setDoc(doc(recep, 'invoices', 'inv-vac-41-1'), {
          id: 'inv-vac-41-1',
          invoiceNumber: 'INV-2026-4101',
          patientId: TEST_USERS.patient1.patientDocId,
          patientName: TEST_USERS.patient1.name,
          type: 'vaccination_service',
          vaccinationRecordId: 'vac-41-001',
          grandTotal: 600,
          paymentStatus: 'Paid',
          status: 'Active',
          branchId: 'branch-main',
        })
      );
    });
  });

  describe('N. Phase 42 Service Quality, Feedback, Complaints & Internal Note Isolation', () => {
    it('enforces Admin-only quality governance, patient ownership isolation, internal note separation, and complaint workflow rules', async () => {
      const admin = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.admin.uid, {
          email: TEST_USERS.admin.email,
          email_verified: true,
        })
      );
      const doctor = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.doctor.uid, {
          email: TEST_USERS.doctor.email,
          email_verified: true,
        })
      );
      const recep = staffCtx();
      const pharm = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.pharmacist.uid, {
          email: TEST_USERS.pharmacist.email,
          email_verified: true,
        })
      );
      const acct = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.accountant.uid, {
          email: TEST_USERS.accountant.email,
          email_verified: true,
        })
      );
      const pat1 = patient1Ctx();
      const pat2 = patient2Ctx();
      const unauth = unauthCtx();

      // Seed branch-main & branch-other appointments so ownership rules on appointmentId can be tested
      await seedScheduledAppointment({
        appointmentId: 'apt-42-p1',
        patientDocId: TEST_USERS.patient1.patientDocId,
        patientUid: TEST_USERS.patient1.uid,
        date: '2026-12-22',
        time: TIME_1000,
        tokenNumber: 1,
      });
      await seedScheduledAppointment({
        appointmentId: 'apt-42-p2',
        patientDocId: TEST_USERS.patient2.patientDocId,
        patientUid: TEST_USERS.patient2.uid,
        date: '2026-12-22',
        time: TIME_1015,
        tokenNumber: 2,
      });

      // 1. Governance configs (feedbackConfig, complaintCategories, complaintEscalationPolicies)
      const fbConfig = {
        id: 'default',
        ratingScaleMin: 1,
        ratingScaleMax: 5,
        allowOptionalComments: true,
        maxCommentLength: 1000,
        throttleWindowMinutes: 15,
        maxSubmissionsPerWindow: 5,
        retentionPolicyDays: 1825,
        updatedAt: '2026-12-09T10:00:00Z',
        updatedByUid: TEST_USERS.admin.uid,
        updatedByName: 'Dr. Admin',
      };
      const catDoc = {
        id: 'ccat-waiting',
        name: 'Waiting Time & Queue',
        description: 'Queue and consultation wait times.',
        defaultPriority: 'Medium',
        active: true,
        updatedAt: '2026-12-09T10:00:00Z',
      };
      const policyDoc = {
        id: 'cexc-medium',
        priority: 'Medium',
        slaResponseHours: 24,
        slaResolutionHours: 72,
        autoEscalateToRole: 'Receptionist',
        active: true,
        updatedAt: '2026-12-09T10:00:00Z',
      };

      await assertFails(setDoc(doc(unauth, 'feedbackConfig', 'default'), fbConfig));
      await assertFails(setDoc(doc(doctor, 'feedbackConfig', 'default'), fbConfig));
      await assertFails(setDoc(doc(pat1, 'complaintCategories', 'ccat-waiting'), catDoc));
      await assertFails(setDoc(doc(recep, 'complaintEscalationPolicies', 'cexc-medium'), policyDoc));

      await assertSucceeds(setDoc(doc(admin, 'feedbackConfig', 'default'), fbConfig));
      await assertSucceeds(setDoc(doc(admin, 'complaintCategories', 'ccat-waiting'), catDoc));
      await assertSucceeds(setDoc(doc(admin, 'complaintEscalationPolicies', 'cexc-medium'), policyDoc));

      await assertFails(getDoc(doc(unauth, 'feedbackConfig', 'default')));
      await assertSucceeds(getDoc(doc(pat1, 'feedbackConfig', 'default')));
      await assertSucceeds(getDoc(doc(doctor, 'complaintCategories', 'ccat-waiting')));

      // 2. Patient Feedback rules (ownership, cross-appointment block, Admin correction unlock)
      const validFeedback = {
        id: 'fb-42-1',
        feedbackNumber: 'FB-2026-4201',
        patientId: TEST_USERS.patient1.patientDocId,
        patientUid: TEST_USERS.patient1.uid,
        branchId: 'branch-main',
        appointmentId: 'apt-42-p1',
        ratingScaleMax: 5,
        overallRating: 4,
        aspectRatings: {
          appointment_experience: 4,
          waiting_time: 4,
          overall_experience: 4,
        },
        comments: 'Clear consultation flow.',
        submissionDate: '2026-12-09',
        status: 'Submitted',
        createdAt: '2026-12-09T10:05:00Z',
        updatedAt: '2026-12-09T10:05:00Z',
      };

      await assertFails(setDoc(doc(unauth, 'patientFeedback', 'fb-42-1'), validFeedback));
      // Cross-patient appointment reference rejected
      await assertFails(
        setDoc(doc(pat1, 'patientFeedback', 'fb-42-cross'), {
          ...validFeedback,
          id: 'fb-42-cross',
          appointmentId: 'apt-42-p2',
        })
      );
      // Patient cannot self-enable correctionEnabled
      await assertFails(
        setDoc(doc(pat1, 'patientFeedback', 'fb-42-corr-abuse'), {
          ...validFeedback,
          id: 'fb-42-corr-abuse',
          correctionEnabled: true,
        })
      );
      await assertSucceeds(setDoc(doc(pat1, 'patientFeedback', 'fb-42-1'), validFeedback));

      // Patient 2 cannot read Patient 1 feedback
      await assertFails(getDoc(doc(pat2, 'patientFeedback', 'fb-42-1')));
      await assertSucceeds(getDoc(doc(pat1, 'patientFeedback', 'fb-42-1')));
      await assertSucceeds(getDoc(doc(recep, 'patientFeedback', 'fb-42-1')));

      // Accountant cannot mark feedback Reviewed; Receptionist can
      await assertFails(
        updateDoc(doc(acct, 'patientFeedback', 'fb-42-1'), {
          status: 'Reviewed',
          updatedAt: '2026-12-09T10:06:00Z',
        })
      );
      await assertSucceeds(
        updateDoc(doc(recep, 'patientFeedback', 'fb-42-1'), {
          status: 'Reviewed',
          updatedAt: '2026-12-09T10:06:00Z',
        })
      );

      // Patient 1 cannot modify without Admin unlock
      await assertFails(
        updateDoc(doc(pat1, 'patientFeedback', 'fb-42-1'), {
          overallRating: 5,
          status: 'Submitted',
          updatedAt: '2026-12-09T10:07:00Z',
        })
      );
      // Non-admin cannot unlock correction
      await assertFails(
        updateDoc(doc(doctor, 'patientFeedback', 'fb-42-1'), {
          status: 'Correction Enabled',
          correctionEnabled: true,
          correctionEnabledByUid: TEST_USERS.doctor.uid,
          correctionEnabledReason: 'Unauthorized unlock attempt',
          updatedAt: '2026-12-09T10:08:00Z',
        })
      );
      // Admin unlocks correction; Patient 1 resubmits once and resets correctionEnabled=false
      await assertSucceeds(
        updateDoc(doc(admin, 'patientFeedback', 'fb-42-1'), {
          status: 'Correction Enabled',
          correctionEnabled: true,
          correctionEnabledByUid: TEST_USERS.admin.uid,
          correctionEnabledByName: 'Dr. Admin',
          correctionEnabledReason: 'Patient tapped wrong waiting time rating.',
          correctionEnabledAt: '2026-12-09T10:08:00Z',
          updatedAt: '2026-12-09T10:08:00Z',
        })
      );
      await assertSucceeds(
        updateDoc(doc(pat1, 'patientFeedback', 'fb-42-1'), {
          overallRating: 5,
          aspectRatings: { appointment_experience: 5, waiting_time: 5, overall_experience: 5 },
          status: 'Submitted',
          correctionEnabled: false,
          updatedAt: '2026-12-09T10:09:00Z',
        })
      );

      // 3. Patient Complaints & Database-Level Internal Notes Isolation
      const validComplaint = {
        id: 'cmp-42-1',
        complaintNumber: 'CMP-2026-4201',
        patientId: TEST_USERS.patient1.patientDocId,
        patientUid: TEST_USERS.patient1.uid,
        branchId: 'branch-main',
        categoryId: 'ccat-waiting',
        categoryName: 'Waiting Time & Queue',
        description: 'Consultation token wait time was longer than expected schedule.',
        relatedServiceType: 'Pharmacy',
        relatedAppointmentId: 'apt-42-p1',
        submissionDate: '2026-12-09',
        priority: 'Medium',
        status: 'Submitted',
        reopenCount: 0,
        internalNotes: [],
        patientResponses: [],
        statusHistory: [
          {
            id: 'cmph-1',
            timestamp: '2026-12-09T10:10:00Z',
            newStatus: 'Submitted',
            actorUid: TEST_USERS.patient1.uid,
            actorName: TEST_USERS.patient1.name,
            actorRole: 'Patient',
            action: 'Submitted',
            summary: 'Complaint submitted.',
          },
        ],
        createdAt: '2026-12-09T10:10:00Z',
        updatedAt: '2026-12-09T10:10:00Z',
      };

      // Reject non-empty internalNotes on patientComplaints doc
      await assertFails(
        setDoc(doc(pat1, 'patientComplaints', 'cmp-42-leak'), {
          ...validComplaint,
          id: 'cmp-42-leak',
          internalNotes: [
            {
              id: 'n1',
              createdAt: '2026-12-09T10:10:00Z',
              authorUid: TEST_USERS.patient1.uid,
              authorName: 'Bad',
              authorRole: 'Receptionist',
              note: 'Injected note',
            },
          ],
        })
      );
      await assertSucceeds(setDoc(doc(pat1, 'patientComplaints', 'cmp-42-1'), validComplaint));

      // Patient 2 and Accountant denied reading non-Billing complaint; Patient 1 and Staff permitted
      await assertFails(getDoc(doc(pat2, 'patientComplaints', 'cmp-42-1')));
      await assertFails(getDoc(doc(acct, 'patientComplaints', 'cmp-42-1')));
      await assertSucceeds(getDoc(doc(pat1, 'patientComplaints', 'cmp-42-1')));
      await assertSucceeds(getDoc(doc(pharm, 'patientComplaints', 'cmp-42-1')));

      // Seed a Billing complaint -> Accountant CAN read it, still CANNOT update/create internal notes
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = asModularFirestore(ctx);
        await setDoc(doc(db, 'patientComplaints', 'cmp-42-billing'), {
          ...validComplaint,
          id: 'cmp-42-billing',
          complaintNumber: 'CMP-2026-4202',
          relatedServiceType: 'Billing',
        });
      });
      await assertSucceeds(getDoc(doc(acct, 'patientComplaints', 'cmp-42-billing')));
      await assertFails(
        updateDoc(doc(acct, 'patientComplaints', 'cmp-42-billing'), {
          status: 'Under Review',
          updatedAt: '2026-12-09T10:11:00Z',
        })
      );

      // Internal Notes strictly separated in /complaintInternalNotes
      const internalNote = {
        id: 'cnote-42-1',
        complaintId: 'cmp-42-1',
        branchId: 'branch-main',
        createdAt: '2026-12-09T10:12:00Z',
        authorUid: TEST_USERS.doctor.uid,
        authorName: TEST_USERS.doctor.name,
        authorRole: 'Doctor',
        note: 'Internal staff investigation note: verify morning queue handover.',
      };
      await assertFails(setDoc(doc(pat1, 'complaintInternalNotes', 'cnote-p1'), { ...internalNote, id: 'cnote-p1', authorUid: TEST_USERS.patient1.uid }));
      await assertFails(setDoc(doc(acct, 'complaintInternalNotes', 'cnote-acct'), { ...internalNote, id: 'cnote-acct', authorUid: TEST_USERS.accountant.uid, authorRole: 'Accountant' }));
      await assertSucceeds(setDoc(doc(doctor, 'complaintInternalNotes', 'cnote-42-1'), internalNote));
      await assertFails(getDoc(doc(pat1, 'complaintInternalNotes', 'cnote-42-1')));
      await assertFails(getDoc(doc(acct, 'complaintInternalNotes', 'cnote-42-1')));
      await assertSucceeds(getDoc(doc(pharm, 'complaintInternalNotes', 'cnote-42-1')));

      // Pharmacist cannot assign complaints; Receptionist can assign
      await assertFails(
        updateDoc(doc(pharm, 'patientComplaints', 'cmp-42-1'), {
          status: 'Assigned',
          assignedToUid: TEST_USERS.receptionist.uid,
          assignedToName: 'Anita Desk',
          assignedToRole: 'Receptionist',
          assignedAt: '2026-12-09T10:13:00Z',
          updatedAt: '2026-12-09T10:13:00Z',
        })
      );
      await assertSucceeds(
        updateDoc(doc(recep, 'patientComplaints', 'cmp-42-1'), {
          status: 'Assigned',
          assignedToUid: TEST_USERS.receptionist.uid,
          assignedToName: 'Anita Desk',
          assignedToRole: 'Receptionist',
          assignedAt: '2026-12-09T10:13:00Z',
          updatedAt: '2026-12-09T10:13:00Z',
        })
      );

      // Staff clarification request & patient reply (patient cannot tamper priority)
      await assertSucceeds(
        updateDoc(doc(recep, 'patientComplaints', 'cmp-42-1'), {
          status: 'Waiting for Patient',
          patientResponses: [
            {
              id: 'resp-1',
              createdAt: '2026-12-09T10:14:00Z',
              authorType: 'Staff',
              authorDisplayName: 'Receptionist Desk',
              message: 'Did you check in at Counter 1?',
              kind: 'clarification_request',
            },
          ],
          updatedAt: '2026-12-09T10:14:00Z',
        })
      );
      await assertFails(
        updateDoc(doc(pat1, 'patientComplaints', 'cmp-42-1'), {
          priority: 'Urgent',
          patientResponses: [],
          updatedAt: '2026-12-09T10:15:00Z',
        })
      );
      await assertSucceeds(
        updateDoc(doc(pat1, 'patientComplaints', 'cmp-42-1'), {
          status: 'In Progress',
          patientResponses: [
            {
              id: 'resp-1',
              createdAt: '2026-12-09T10:14:00Z',
              authorType: 'Staff',
              authorDisplayName: 'Receptionist Desk',
              message: 'Did you check in at Counter 1?',
              kind: 'clarification_request',
            },
            {
              id: 'resp-2',
              createdAt: '2026-12-09T10:15:00Z',
              authorType: 'Patient',
              authorDisplayName: TEST_USERS.patient1.name,
              message: 'Yes, checked in at 9:45 AM.',
              kind: 'clarification_reply',
            },
          ],
          statusHistory: [
            ...validComplaint.statusHistory,
            {
              id: 'cmph-2',
              timestamp: '2026-12-09T10:15:00Z',
              previousStatus: 'Waiting for Patient',
              newStatus: 'In Progress',
              actorUid: TEST_USERS.patient1.uid,
              actorName: TEST_USERS.patient1.name,
              actorRole: 'Patient',
              action: 'Patient Clarification Provided',
              summary: 'Patient replied.',
            },
          ],
          updatedAt: '2026-12-09T10:15:00Z',
        })
      );

      // Resolution requires resolutionSummary >= 5 chars; patient can then reopen with reopenCount + 1
      await assertFails(
        updateDoc(doc(recep, 'patientComplaints', 'cmp-42-1'), {
          status: 'Resolved',
          updatedAt: '2026-12-09T10:16:00Z',
        })
      );
      await assertSucceeds(
        updateDoc(doc(recep, 'patientComplaints', 'cmp-42-1'), {
          status: 'Resolved',
          resolutionSummary: 'Token call display calibrated with reception team.',
          resolvedAt: '2026-12-09T10:16:00Z',
          resolvedByUid: TEST_USERS.receptionist.uid,
          resolvedByName: 'Anita Desk',
          updatedAt: '2026-12-09T10:16:00Z',
        })
      );
      await assertFails(
        updateDoc(doc(pat1, 'patientComplaints', 'cmp-42-1'), {
          status: 'Reopened',
          reopenCount: 0, // must increment
          updatedAt: '2026-12-09T10:17:00Z',
        })
      );
      await assertSucceeds(
        updateDoc(doc(pat1, 'patientComplaints', 'cmp-42-1'), {
          status: 'Reopened',
          reopenCount: 1,
          updatedAt: '2026-12-09T10:17:00Z',
        })
      );

      // 4. Delete denied across all Phase 42 collections even for Admin
      await assertFails(deleteDoc(doc(admin, 'feedbackConfig', 'default')));
      await assertFails(deleteDoc(doc(admin, 'complaintCategories', 'ccat-waiting')));
      await assertFails(deleteDoc(doc(admin, 'complaintEscalationPolicies', 'cexc-medium')));
      await assertFails(deleteDoc(doc(admin, 'patientFeedback', 'fb-42-1')));
      await assertFails(deleteDoc(doc(admin, 'patientComplaints', 'cmp-42-1')));
      await assertFails(deleteDoc(doc(admin, 'complaintInternalNotes', 'cnote-42-1')));

      // 5. Privacy-safe service_quality notifications for verified active patients
      await assertSucceeds(
        setDoc(doc(pat1, 'notifications', 'notif-sq-p1'), {
          title: 'Complaint Submitted',
          message: 'Your complaint CMP-2026-4201 has been logged.',
          type: 'complaint_submitted',
          category: 'service_quality',
          recipientRoles: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist'],
          recipientUid: TEST_USERS.patient1.uid,
          readByUids: [],
          createdByUid: TEST_USERS.patient1.uid,
          createdAt: '2026-12-09T10:18:00Z',
        })
      );
      await assertFails(
        setDoc(doc(pat1, 'notifications', 'notif-sq-cross'), {
          title: 'Tamper Notice',
          message: 'Cross-patient notification attempt.',
          type: 'complaint_resolved',
          category: 'service_quality',
          recipientRoles: [],
          recipientUid: TEST_USERS.patient2.uid,
          readByUids: [],
          createdByUid: TEST_USERS.patient1.uid,
          createdAt: '2026-12-09T10:18:00Z',
        })
      );
      await assertSucceeds(getDoc(doc(pat1, 'notifications', 'notif-sq-p1')));
    });
  });

  describe('O. Phase 43: Medical Certificates & Clinical Document Issuance Security Rules', () => {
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
    const patient1Ctx = () =>
      asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.patient1.uid, {
          email: TEST_USERS.patient1.email,
          email_verified: true,
        })
      );

    it('enforces Admin-only templates, Doctor-only certificate issuance/approval/revocation, and patient isolation', async () => {
      const admin = adminCtx();
      const doctor = doctorCtx();
      const recep = recepCtx();
      const pat1 = patient1Ctx();

      // 1. Certificate templates: Admin creates, others denied write
      await assertSucceeds(
        setDoc(doc(admin, 'certificateTemplates', 'cert-tpl-test'), {
          id: 'cert-tpl-test',
          certificateType: 'Medical Certificate',
          title: 'Test Template',
          description: 'Valid description for testing template rules.',
          active: true,
        })
      );
      await assertFails(
        setDoc(doc(doctor, 'certificateTemplates', 'cert-tpl-doc-try'), {
          id: 'cert-tpl-doc-try',
          certificateType: 'Medical Certificate',
          title: 'Doctor Template',
          description: 'Doctor attempt.',
          active: true,
        })
      );

      // Seed consultation for certificate tests
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = asModularFirestore(ctx);
        await setDoc(doc(db, 'consultations', 'cons-43-1'), {
          id: 'cons-43-1',
          patientId: TEST_USERS.patient1.patientDocId,
          patientName: TEST_USERS.patient1.name,
          doctorId: TEST_DOCTORS.sharma.id,
          doctorName: TEST_DOCTORS.sharma.name,
          date: '2026-07-01',
          diagnosis: 'Checkup',
          branchId: 'branch-main',
        });
      });

      const validCert = {
        id: 'cert-43-1',
        certificateReference: 'CERT-2026-999X1Y2',
        verificationCode: 'X1Y2Z3',
        versionNumber: 1,
        certificateType: 'Medical Certificate',
        patientId: TEST_USERS.patient1.patientDocId,
        patientCode: TEST_USERS.patient1.patientCode,
        patientName: TEST_USERS.patient1.name,
        consultationId: 'cons-43-1',
        branchId: 'branch-main',
        clinicName: 'SmartCare Clinic',
        doctorUid: TEST_USERS.doctor.uid,
        doctorName: TEST_USERS.doctor.name,
        status: 'Draft',
        issueDate: '2026-07-01',
        clinicalStatements: 'Patient attended clinical examination and is advised outpatient care.',
        history: [
          {
            id: 'h-1',
            timestamp: '2026-07-01T10:00:00Z',
            action: 'Draft Created',
            newStatus: 'Draft',
            actorUid: TEST_USERS.doctor.uid,
            actorName: TEST_USERS.doctor.name,
            actorRole: 'Doctor',
            summary: 'Created draft.',
          },
        ],
        createdAt: '2026-07-01T10:00:00Z',
        createdByUid: TEST_USERS.doctor.uid,
      };

      // 2. Doctor creates draft successfully; Receptionist denied create
      await assertFails(
        setDoc(doc(recep, 'medicalCertificates', 'cert-43-recep'), {
          ...validCert,
          id: 'cert-43-recep',
        })
      );
      await assertSucceeds(
        setDoc(doc(doctor, 'medicalCertificates', 'cert-43-1'), validCert)
      );

      // 3. Patient cannot read draft
      await assertFails(getDoc(doc(pat1, 'medicalCertificates', 'cert-43-1')));

      // 4. Issue certificate
      await assertSucceeds(
        updateDoc(doc(doctor, 'medicalCertificates', 'cert-43-1'), {
          status: 'Issued',
          issuedAt: '2026-07-01T10:05:00Z',
          issuedByUid: TEST_USERS.doctor.uid,
          issuedByName: TEST_USERS.doctor.name,
          documentId: 'doc-43-1',
          storageObjectKey: 'path/to/doc.pdf',
          pdfSha256: 'f'.repeat(64),
          updatedAt: '2026-07-01T10:05:00Z',
        })
      );

      // Patient can now read issued certificate
      await assertSucceeds(getDoc(doc(pat1, 'medicalCertificates', 'cert-43-1')));

      // 5. Verification collection test: signed in user can get verification doc, list is denied
      await assertSucceeds(
        setDoc(doc(doctor, 'certificateVerifications', 'CERT-2026-999X1Y2'), {
          id: 'CERT-2026-999X1Y2',
          certificateReference: 'CERT-2026-999X1Y2',
          verificationCodeHash: 'e'.repeat(64),
          validityStatus: 'Valid',
          revoked: false,
          certificateType: 'Medical Certificate',
          clinicName: 'SmartCare Clinic',
          branchId: 'branch-main',
          issueDate: '2026-07-01',
          issuedByUid: TEST_USERS.doctor.uid,
          updatedAt: '2026-07-01T10:05:00Z',
        })
      );
      await assertSucceeds(getDoc(doc(pat1, 'certificateVerifications', 'CERT-2026-999X1Y2')));
    });

    it('Section Q: Phase 47 Clinical Risk & Patient Safety Monitoring access control, doctor-only confirmation, and patient portal isolation', async () => {
      const doctor = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.doctor.uid, {
          email: TEST_USERS.doctor.email,
          email_verified: true,
        })
      );
      const admin = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.admin.uid, {
          email: TEST_USERS.admin.email,
          email_verified: true,
        })
      );
      const pharmacist = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.pharmacist.uid, {
          email: TEST_USERS.pharmacist.email,
          email_verified: true,
        })
      );
      const accountant = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.accountant.uid, {
          email: TEST_USERS.accountant.email,
          email_verified: true,
        })
      );
      const pat1 = patient1Ctx();
      const pat2 = patient2Ctx();

      const validStaffObservation = {
        id: 'saf-q-1',
        safetyReference: 'SAF-2026-0001',
        patientId: TEST_USERS.patient1.patientDocId,
        patientCode: TEST_USERS.patient1.patientCode,
        patientName: TEST_USERS.patient1.name,
        branchId: 'branch-main',
        category: 'Medication Safety Concern',
        description: 'Pharmacy dispensing check flagged potential duplication requiring review.',
        sourceOfInformation: 'Prescription / Pharmacy Check',
        status: 'Pending Review',
        concernOnly: true,
        doctorConfirmed: false,
        reportedByUid: TEST_USERS.pharmacist.uid,
        reportedByName: 'Pharmacist User',
        reportedByRole: 'Pharmacist',
        reportedAt: '2026-07-01T09:00:00Z',
        assessmentHistory: [],
        escalationHistory: [],
        escalated: false,
        reopenCount: 0,
        patientInstructionsApproved: false,
        releasedToPatient: false,
        statusHistory: [
          {
            id: 'h-1',
            action: 'Observation Reported',
            newStatus: 'Pending Review',
            performedByUid: TEST_USERS.pharmacist.uid,
            performedByName: 'Pharmacist User',
            performedByRole: 'Pharmacist',
            performedAt: '2026-07-01T09:00:00Z',
          },
        ],
        createdAt: '2026-07-01T09:00:00Z',
        updatedAt: '2026-07-01T09:00:00Z',
      };

      // 1. Pharmacist can create unconfirmed concern; Accountant & Patient are denied
      await assertFails(
        setDoc(doc(accountant, 'clinicalSafetyObservations', 'saf-q-acct'), {
          ...validStaffObservation,
          id: 'saf-q-acct',
          reportedByUid: TEST_USERS.accountant.uid,
          reportedByRole: 'Accountant',
        })
      );
      await assertFails(
        setDoc(doc(pat1, 'clinicalSafetyObservations', 'saf-q-pat'), {
          ...validStaffObservation,
          id: 'saf-q-pat',
          reportedByUid: TEST_USERS.patient1.uid,
        })
      );
      // Staff cannot forge pre-confirmed observation at creation
      await assertFails(
        setDoc(doc(pharmacist, 'clinicalSafetyObservations', 'saf-q-forged'), {
          ...validStaffObservation,
          id: 'saf-q-forged',
          concernOnly: false,
          doctorConfirmed: true,
        })
      );
      await assertSucceeds(
        setDoc(doc(pharmacist, 'clinicalSafetyObservations', 'saf-q-1'), validStaffObservation)
      );

      // 2. Accountant & Patients cannot read unconfirmed internal safety observations
      await assertFails(getDoc(doc(accountant, 'clinicalSafetyObservations', 'saf-q-1')));
      await assertFails(getDoc(doc(pat1, 'clinicalSafetyObservations', 'saf-q-1')));
      await assertFails(getDoc(doc(pat2, 'clinicalSafetyObservations', 'saf-q-1')));

      // 3. Admin and Pharmacist cannot confirm clinical risk or assess risk
      await assertFails(
        updateDoc(doc(admin, 'clinicalSafetyObservations', 'saf-q-1'), {
          concernOnly: false,
          doctorConfirmed: true,
          status: 'Monitoring',
          doctorAssessment: {
            id: 'a-1',
            riskCategory: 'Moderate',
            clinicalAssessment: 'Admin attempt.',
            assessmentReason: 'Unauthorized.',
            requiredReviewAction: 'None',
            reviewDate: '2026-07-01',
            assessedByDoctorUid: TEST_USERS.admin.uid,
            assessedByDoctorName: 'Admin',
            assessedAt: '2026-07-01T09:10:00Z',
          },
          updatedAt: '2026-07-01T09:10:00Z',
        })
      );

      // 4. Doctor confirms clinical risk assessment & releases patient-facing instructions
      await assertSucceeds(
        updateDoc(doc(doctor, 'clinicalSafetyObservations', 'saf-q-1'), {
          concernOnly: false,
          doctorConfirmed: true,
          status: 'Monitoring',
          doctorAssessment: {
            id: 'a-doc-1',
            riskCategory: 'Moderate',
            clinicalAssessment: 'Reviewed medication duplication and clarified regimen.',
            assessmentReason: 'Clinical medication safety check.',
            requiredReviewAction: 'Continue single antihypertensive as clarified.',
            reviewDate: '2026-07-01',
            assessedByDoctorUid: TEST_USERS.doctor.uid,
            assessedByDoctorName: TEST_USERS.doctor.name,
            assessedAt: '2026-07-01T09:20:00Z',
          },
          assessmentHistory: [
            {
              id: 'a-doc-1',
              riskCategory: 'Moderate',
              clinicalAssessment: 'Reviewed medication duplication and clarified regimen.',
              assessmentReason: 'Clinical medication safety check.',
              requiredReviewAction: 'Continue single antihypertensive as clarified.',
              reviewDate: '2026-07-01',
              assessedByDoctorUid: TEST_USERS.doctor.uid,
              assessedByDoctorName: TEST_USERS.doctor.name,
              assessedAt: '2026-07-01T09:20:00Z',
            },
          ],
          patientInstructionsApproved: true,
          releasedToPatient: true,
          patientInstructionsText:
            'Please continue only the confirmed morning tablet and attend your review next week.',
          updatedAt: '2026-07-01T09:25:00Z',
        })
      );

      // 5. Owning Patient1 can now read released instruction doc; Patient2 & Accountant remain denied; deletion denied
      await assertSucceeds(getDoc(doc(pat1, 'clinicalSafetyObservations', 'saf-q-1')));
      await assertFails(getDoc(doc(pat2, 'clinicalSafetyObservations', 'saf-q-1')));
      await assertFails(getDoc(doc(accountant, 'clinicalSafetyObservations', 'saf-q-1')));
      await assertFails(deleteDoc(doc(admin, 'clinicalSafetyObservations', 'saf-q-1')));
    });

    it('Section R: Phase 48 Clinical QA & Medical Record Audit least-privilege, anti-escalation, and clinician correction enforcement', async () => {
      const doctor = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.doctor.uid, {
          email: TEST_USERS.doctor.email,
          email_verified: true,
        })
      );
      const admin = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.admin.uid, {
          email: TEST_USERS.admin.email,
          email_verified: true,
        })
      );
      const receptionist = staffCtx();
      const pharmacist = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.pharmacist.uid, {
          email: TEST_USERS.pharmacist.email,
          email_verified: true,
        })
      );
      const accountant = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.accountant.uid, {
          email: TEST_USERS.accountant.email,
          email_verified: true,
        })
      );
      const pat1 = patient1Ctx();

      // 1. Checklist templates: Doctor & Admin can create; Accountant/Pharmacist/Patient denied; deletion denied
      const validChecklist = {
        id: 'qa-tpl-r-1',
        recordType: 'consultation',
        title: 'Consultation Audit Checklist',
        description: 'Structural documentation check.',
        active: true,
        requireDoctorSignOffOnCorrection: true,
        items: [],
        updatedAt: '2026-07-01T09:00:00Z',
      };
      await assertFails(
        setDoc(doc(pharmacist, 'clinicalQaChecklistTemplates', 'qa-tpl-r-1'), validChecklist)
      );
      await assertFails(
        setDoc(doc(accountant, 'clinicalQaChecklistTemplates', 'qa-tpl-r-1'), validChecklist)
      );
      await assertFails(
        setDoc(doc(pat1, 'clinicalQaChecklistTemplates', 'qa-tpl-r-1'), validChecklist)
      );
      await assertSucceeds(
        setDoc(doc(doctor, 'clinicalQaChecklistTemplates', 'qa-tpl-r-1'), validChecklist)
      );
      await assertFails(getDoc(doc(accountant, 'clinicalQaChecklistTemplates', 'qa-tpl-r-1')));
      await assertFails(getDoc(doc(pat1, 'clinicalQaChecklistTemplates', 'qa-tpl-r-1')));
      await assertFails(deleteDoc(doc(admin, 'clinicalQaChecklistTemplates', 'qa-tpl-r-1')));

      // 2. Auditor authorization anti-escalation on users collection
      await assertFails(
        updateDoc(doc(admin, 'users', TEST_USERS.admin.uid), {
          clinicalAuditorAuthorized: true,
        })
      );
      await assertFails(
        updateDoc(doc(admin, 'users', TEST_USERS.accountant.uid), {
          clinicalAuditorAuthorized: true,
        })
      );
      await assertFails(
        updateDoc(doc(receptionist, 'users', TEST_USERS.receptionist.uid), {
          clinicalAuditorAuthorized: true,
        })
      );

      // Admin authorizes Receptionist as Clinical QA Auditor in branch-main
      await assertSucceeds(
        updateDoc(doc(admin, 'users', TEST_USERS.receptionist.uid), {
          clinicalAuditorAuthorized: true,
          auditScopeBranchIds: ['branch-main'],
        })
      );

      const validQaCase = {
        id: 'qa-r-1',
        caseReference: 'QA-2026-9001',
        recordType: 'consultation',
        recordId: 'con-r-1',
        recordReference: 'CON-R-1',
        issueKey: 'consultation::con-r-1::documentation_completeness',
        patientId: TEST_USERS.patient1.patientDocId,
        patientCode: TEST_USERS.patient1.patientCode,
        patientName: TEST_USERS.patient1.name,
        branchId: 'branch-main',
        reviewCategory: 'Documentation Completeness',
        status: 'Pending',
        findingsOnly: true,
        createdAt: '2026-07-01T09:30:00Z',
        createdByUid: TEST_USERS.receptionist.uid,
        createdByName: 'Anita Desk',
        createdByRole: 'Receptionist',
        updatedAt: '2026-07-01T09:30:00Z',
        findings: [],
        clarifications: [],
        correctionReferences: [],
        history: [
          {
            id: 'qah-r-1',
            action: 'Review Case Created',
            newStatus: 'Pending',
            performedByUid: TEST_USERS.receptionist.uid,
            performedByName: 'Anita Desk',
            performedByRole: 'Receptionist',
            performedAt: '2026-07-01T09:30:00Z',
          },
        ],
      };

      // 3. Branch isolation + Accountant/Patient denials
      await assertFails(
        setDoc(doc(accountant, 'clinicalQaCases', 'qa-r-acct'), {
          ...validQaCase,
          id: 'qa-r-acct',
          createdByUid: TEST_USERS.accountant.uid,
          createdByRole: 'Accountant',
        })
      );
      await assertFails(
        setDoc(doc(pat1, 'clinicalQaCases', 'qa-r-pat'), {
          ...validQaCase,
          id: 'qa-r-pat',
          createdByUid: TEST_USERS.patient1.uid,
        })
      );
      await assertFails(
        setDoc(doc(receptionist, 'clinicalQaCases', 'qa-r-crossbranch'), {
          ...validQaCase,
          id: 'qa-r-crossbranch',
          branchId: 'branch-south',
        })
      );

      // Authorized Receptionist Auditor creates QA case in branch-main
      await assertSucceeds(setDoc(doc(receptionist, 'clinicalQaCases', 'qa-r-1'), validQaCase));
      await assertFails(getDoc(doc(accountant, 'clinicalQaCases', 'qa-r-1')));
      await assertFails(getDoc(doc(pat1, 'clinicalQaCases', 'qa-r-1')));

      // 4. Non-Doctor Auditor and Admin CANNOT mutate correctionReferences on clinical QA cases
      await assertFails(
        updateDoc(doc(receptionist, 'clinicalQaCases', 'qa-r-1'), {
          correctionReferences: [
            {
              id: 'corr-1',
              recordType: 'consultation',
              recordId: 'con-r-1',
              recordReference: 'CON-R-1',
              correctionReason: 'Direct edit attempt',
              amendmentSummary: 'Unauthorized override',
              previousSnapshotSummary: 'Original',
              correctedByUid: TEST_USERS.receptionist.uid,
              correctedByName: 'Anita Desk',
              correctedByRole: 'Receptionist',
              correctedAt: '2026-07-01T09:40:00Z',
              doctorApprovalRequired: true,
            },
          ],
          updatedAt: '2026-07-01T09:40:00Z',
        })
      );
      await assertFails(
        updateDoc(doc(admin, 'clinicalQaCases', 'qa-r-1'), {
          correctionReferences: [
            {
              id: 'corr-admin',
              recordType: 'consultation',
              recordId: 'con-r-1',
              recordReference: 'CON-R-1',
              correctionReason: 'Admin edit attempt',
              amendmentSummary: 'Unauthorized override',
              previousSnapshotSummary: 'Original',
              correctedByUid: TEST_USERS.admin.uid,
              correctedByName: 'Admin',
              correctedByRole: 'Admin',
              correctedAt: '2026-07-01T09:42:00Z',
              doctorApprovalRequired: true,
            },
          ],
          updatedAt: '2026-07-01T09:42:00Z',
        })
      );

      // 5. Active Doctor records signed versioned correction reference; delete strictly denied
      await assertSucceeds(
        updateDoc(doc(doctor, 'clinicalQaCases', 'qa-r-1'), {
          status: 'In Review',
          correctionReferences: [
            {
              id: 'corr-doc-1',
              recordType: 'consultation',
              recordId: 'con-r-1',
              recordReference: 'CON-R-1',
              correctionReason: 'Added missing chief complaint detail.',
              amendmentSummary: 'Revision #2 includes chief complaint history.',
              revisionNumber: 2,
              previousSnapshotSummary: 'Chief complaint blank on revision #1',
              correctedByUid: TEST_USERS.doctor.uid,
              correctedByName: TEST_USERS.doctor.name,
              correctedByRole: 'Doctor',
              correctedAt: '2026-07-01T09:45:00Z',
              doctorApprovalRequired: true,
              approvedByDoctorUid: TEST_USERS.doctor.uid,
              approvedByDoctorName: TEST_USERS.doctor.name,
              approvedAt: '2026-07-01T09:45:00Z',
            },
          ],
          history: [
            ...validQaCase.history,
            {
              id: 'qah-r-2',
              action: 'Versioned Correction Recorded',
              previousStatus: 'Pending',
              newStatus: 'In Review',
              performedByUid: TEST_USERS.doctor.uid,
              performedByName: TEST_USERS.doctor.name,
              performedByRole: 'Doctor',
              performedAt: '2026-07-01T09:45:00Z',
            },
          ],
          updatedAt: '2026-07-01T09:45:00Z',
        })
      );
      await assertFails(deleteDoc(doc(admin, 'clinicalQaCases', 'qa-r-1')));
    });

    it('Phase 54: enforces Zero-PII waitingRoomDisplay schema and queue check-in branch isolation', async () => {
      const receptionist = staffCtx();
      const accountant = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.accountant.uid, {
          email: TEST_USERS.accountant.email,
          email_verified: true,
        })
      );
      const patient1 = patient1Ctx();
      const unauth = unauthCtx();

      const validDisplay = {
        id: 'display_branch-main',
        branchId: 'branch-main',
        branchName: 'SmartCare Central Clinic',
        date: DATE_A,
        generatedAt: '2026-12-15T04:30:00Z',
        tokens: [
          {
            tokenNumber: 1,
            status: 'Waiting',
            department: 'General Internal Medicine',
            roomNumber: 'Consultation Room 101',
            displayStatus: 'Waiting',
          },
        ],
      };

      // Staff reception can write valid Zero-PII waiting room display projection
      await assertSucceeds(setDoc(doc(receptionist, 'waitingRoomDisplay', 'display_branch-main'), validDisplay));

      // Accountant, Patient, and unauthenticated users cannot write waiting room display
      await assertFails(setDoc(doc(accountant, 'waitingRoomDisplay', 'display_branch-main'), validDisplay));
      await assertFails(setDoc(doc(patient1, 'waitingRoomDisplay', 'display_branch-main'), validDisplay));
      await assertFails(setDoc(doc(unauth, 'waitingRoomDisplay', 'display_branch-main'), validDisplay));

      // Any payload exposing patient PII or clinical fields must be rejected
      await assertFails(
        setDoc(doc(receptionist, 'waitingRoomDisplay', 'display_branch-main'), {
          ...validDisplay,
          patientName: TEST_USERS.patient1.name,
        })
      );
      await assertFails(
        setDoc(doc(receptionist, 'waitingRoomDisplay', 'display_branch-main'), {
          ...validDisplay,
          diagnosis: 'Acute bronchitis',
        })
      );

      // Receptionist can read Zero-PII waitingRoomDisplay; unauth denied
      await assertSucceeds(getDoc(doc(receptionist, 'waitingRoomDisplay', 'display_branch-main')));
      await assertSucceeds(getDoc(doc(patient1, 'waitingRoomDisplay', 'display_branch-main')));
      await assertFails(getDoc(doc(unauth, 'waitingRoomDisplay', 'display_branch-main')));
      await assertFails(deleteDoc(doc(receptionist, 'waitingRoomDisplay', 'display_branch-main')));

      // Receptionist cannot update an appointment belonging to another branch
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = asModularFirestore(ctx);
        await setDoc(doc(db, 'appointments', 'apt-north-branch-1'), {
          id: 'apt-north-branch-1',
          tokenNumber: 1,
          patientId: TEST_USERS.patient1.patientDocId,
          patientName: TEST_USERS.patient1.name,
          patientPhone: TEST_USERS.patient1.phone,
          doctorId: TEST_DOCTORS.nair.id,
          doctorName: TEST_DOCTORS.nair.name,
          department: TEST_DOCTORS.nair.department,
          date: DATE_A,
          time: TIME_1100,
          type: 'Consultation',
          status: 'Scheduled',
          symptoms: 'Routine check',
          fee: 600,
          branchId: 'branch-north',
        });
      });

      await assertFails(
        updateDoc(doc(receptionist, 'appointments', 'apt-north-branch-1'), {
          status: 'Waiting',
          checkedInAt: '2026-12-15T04:45:00Z',
        })
      );
    });

    it('Phase 55: enforces Doctor-only clinical visit closure, immutable signed discharge summaries, patient Approved-only access, and Accountant billing reconciliation isolation', async () => {
      const doctor = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.doctor.uid, {
          email: TEST_USERS.doctor.email,
          email_verified: true,
        })
      );
      const receptionist = staffCtx();
      const admin = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.admin.uid, {
          email: TEST_USERS.admin.email,
          email_verified: true,
        })
      );
      const accountant = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.accountant.uid, {
          email: TEST_USERS.accountant.email,
          email_verified: true,
        })
      );
      const patient1 = patient1Ctx();
      const patient2 = patient2Ctx();

      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = asModularFirestore(ctx);
        await setDoc(doc(db, 'consultations', 'con-p55-1'), {
          id: 'con-p55-1',
          patientId: TEST_USERS.patient1.patientDocId,
          patientName: TEST_USERS.patient1.name,
          doctorId: TEST_DOCTORS.sharma.id,
          doctorName: TEST_DOCTORS.sharma.name,
          department: TEST_DOCTORS.sharma.department,
          date: DATE_A,
          chiefComplaints: 'Persistent fever for 2 days',
          diagnosis: 'Acute viral febrile illness',
          clinicalNotes: 'Hydration and fever monitoring advised.',
          prescriptions: [],
          branchId: 'branch-main',
        });
      });

      const validClosure = {
        id: 'vc_con-p55-1',
        closureReference: 'VC-20261215-P551',
        consultationId: 'con-p55-1',
        patientId: TEST_USERS.patient1.patientDocId,
        patientName: TEST_USERS.patient1.name,
        doctorName: TEST_DOCTORS.sharma.name,
        branchId: 'branch-main',
        visitDate: DATE_A,
        status: 'Closed',
        documentationCheck: {
          complete: true,
          hasChiefComplaints: true,
          hasDiagnosis: true,
          hasClinicalNotes: true,
          hasDoctorIdentity: true,
          missingFields: [],
        },
        prescriptionSummary: {
          prescriptionStatus: 'No Rx',
          prescriptionCount: 0,
          dispensingStatus: 'Not Required',
          pendingMedicineItems: [],
          dispensedMedicineItems: [],
        },
        investigationSummary: {
          labOrdersCount: 0,
          verifiedLabCount: 0,
          pendingLabCount: 0,
          radiologyOrdersCount: 0,
          verifiedRadiologyCount: 0,
          pendingRadiologyCount: 0,
          allCompletedAndVerified: true,
          items: [],
        },
        billingSummary: {
          consultationPaise: 50000,
          medicinePaise: 0,
          laboratoryPaise: 0,
          radiologyPaise: 0,
          procedurePaise: 0,
          grossBilledPaise: 50000,
          paymentsReceivedPaise: 50000,
          approvedRefundsPaise: 0,
          pendingRefundsPaise: 0,
          netCollectedPaise: 50000,
          outstandingBalancePaise: 0,
          linkedInvoiceIds: ['inv-1'],
          linkedInvoiceNumbers: ['INV-1'],
          duplicateInvoiceWarnings: [],
          reconciliationStatus: 'Discrepancy Flagged',
          hasDiscrepancy: true,
          discrepancyNotes: 'Duplicate receipt flagged',
        },
        followUpSummary: {
          hasFollowUpRecommendation: false,
          followUpIds: [],
          statusSummary: 'Not Recommended',
          doctorApproved: false,
        },
        pendingNonCriticalItems: [],
        closedAtUtc: '2026-12-15T11:00:00Z',
        closedByUid: TEST_USERS.doctor.uid,
        closedByName: TEST_USERS.doctor.name,
        closedByRole: 'Doctor',
        auditTrail: [
          {
            id: 'vca-1',
            action: 'Visit Closed',
            timestampUtc: '2026-12-15T11:00:00Z',
            actorUid: TEST_USERS.doctor.uid,
            actorName: TEST_USERS.doctor.name,
            actorRole: 'Doctor',
          },
        ],
        createdAt: '2026-12-15T11:00:00Z',
        updatedAt: '2026-12-15T11:00:00Z',
      };

      // Non-Doctor (Receptionist, Admin, Accountant) cannot create clinical visit closures
      await assertFails(setDoc(doc(receptionist, 'visitClosures', 'vc_con-p55-1'), validClosure));
      await assertFails(setDoc(doc(admin, 'visitClosures', 'vc_con-p55-1'), validClosure));
      await assertFails(setDoc(doc(accountant, 'visitClosures', 'vc_con-p55-1'), validClosure));

      // Authorized Doctor creates visit closure
      await assertSucceeds(setDoc(doc(doctor, 'visitClosures', 'vc_con-p55-1'), validClosure));
      // Patients cannot read internal visitClosures collection
      await assertFails(getDoc(doc(patient1, 'visitClosures', 'vc_con-p55-1')));

      // Accountant CANNOT mutate clinical fields on visitClosure
      await assertFails(
        updateDoc(doc(accountant, 'visitClosures', 'vc_con-p55-1'), {
          status: 'Open',
          updatedAt: '2026-12-15T11:30:00Z',
        })
      );

      // Accountant CAN resolve billing discrepancy only (without modifying clinical sub-objects)
      await assertSucceeds(
        updateDoc(doc(accountant, 'visitClosures', 'vc_con-p55-1'), {
          billingSummary: {
            ...validClosure.billingSummary,
            hasDiscrepancy: false,
            reconciliationStatus: 'Discrepancy Resolved',
            resolvedByUid: TEST_USERS.accountant.uid,
            resolvedByName: 'Suresh Accounts',
            resolvedByRole: 'Accountant',
            resolvedAtUtc: '2026-12-15T11:35:00Z',
            resolutionNotes: 'Reconciled receipt ledger cleanly.',
          },
          auditTrail: [
            ...validClosure.auditTrail,
            {
              id: 'vca-2',
              action: 'Billing Discrepancy Resolved',
              timestampUtc: '2026-12-15T11:35:00Z',
              actorUid: TEST_USERS.accountant.uid,
              actorName: 'Suresh Accounts',
              actorRole: 'Accountant',
            },
          ],
          updatedAt: '2026-12-15T11:35:00Z',
        })
      );

      // Discharge summary Draft -> Approved -> Patient read -> Immutable without amendment -> Amended v2 -> No delete
      const draftSummary = {
        id: 'ds_con-p55-1',
        summaryReference: 'DS-20261215-P551',
        consultationId: 'con-p55-1',
        patientId: TEST_USERS.patient1.patientDocId,
        patientName: TEST_USERS.patient1.name,
        branchId: 'branch-main',
        visitDate: DATE_A,
        doctorName: TEST_DOCTORS.sharma.name,
        status: 'Draft',
        approvedDiagnosis: 'Acute viral febrile illness',
        treatmentSummary: 'Hydration and fever monitoring.',
        approvedPrescriptions: [],
        investigationSummaries: [],
        followUpInstructions: 'Review in 5 days.',
        patientFacingNotes: 'Rest well.',
        versionNumber: 1,
        revisionHistory: [],
        createdByUid: TEST_USERS.doctor.uid,
        createdByName: TEST_USERS.doctor.name,
        createdByRole: 'Doctor',
        createdAt: '2026-12-15T11:05:00Z',
        updatedAt: '2026-12-15T11:05:00Z',
      };

      await assertFails(setDoc(doc(receptionist, 'dischargeSummaries', 'ds_con-p55-1'), draftSummary));
      await assertSucceeds(setDoc(doc(doctor, 'dischargeSummaries', 'ds_con-p55-1'), draftSummary));

      // Patient CANNOT read Draft discharge summary; Accountant also denied
      await assertFails(getDoc(doc(patient1, 'dischargeSummaries', 'ds_con-p55-1')));
      await assertFails(getDoc(doc(accountant, 'dischargeSummaries', 'ds_con-p55-1')));

      // Doctor approves summary
      await assertSucceeds(
        updateDoc(doc(doctor, 'dischargeSummaries', 'ds_con-p55-1'), {
          status: 'Approved',
          approvedByDoctorUid: TEST_USERS.doctor.uid,
          approvedByDoctorName: TEST_USERS.doctor.name,
          approvedAtUtc: '2026-12-15T11:10:00Z',
          updatedAt: '2026-12-15T11:10:00Z',
        })
      );

      // Patient1 can read own Approved summary; Patient2 denied
      await assertSucceeds(getDoc(doc(patient1, 'dischargeSummaries', 'ds_con-p55-1')));
      await assertFails(getDoc(doc(patient2, 'dischargeSummaries', 'ds_con-p55-1')));

      // Direct overwrite without incrementing versionNumber + revisionHistory must fail
      await assertFails(
        updateDoc(doc(doctor, 'dischargeSummaries', 'ds_con-p55-1'), {
          approvedDiagnosis: 'Direct unversioned edit',
          updatedAt: '2026-12-15T11:15:00Z',
        })
      );

      // Versioned amendment succeeds; delete denied
      await assertSucceeds(
        updateDoc(doc(doctor, 'dischargeSummaries', 'ds_con-p55-1'), {
          approvedDiagnosis: 'Acute viral febrile illness (resolving)',
          versionNumber: 2,
          isAmended: true,
          revisionHistory: [
            {
              versionNumber: 1,
              editedAtUtc: '2026-12-15T11:20:00Z',
              editedByUid: TEST_USERS.doctor.uid,
              editedByName: TEST_USERS.doctor.name,
              editedByRole: 'Doctor',
              amendmentReason: 'Updated clinical course.',
              previousStatus: 'Approved',
              previousApprovedDiagnosis: 'Acute viral febrile illness',
              previousTreatmentSummary: 'Hydration and fever monitoring.',
              previousFollowUpInstructions: 'Review in 5 days.',
              previousPatientFacingNotes: 'Rest well.',
            },
          ],
          updatedAt: '2026-12-15T11:20:00Z',
        })
      );

      await assertFails(deleteDoc(doc(admin, 'visitClosures', 'vc_con-p55-1')));
      await assertFails(deleteDoc(doc(admin, 'dischargeSummaries', 'ds_con-p55-1')));
    });

    it('Phase 56: enforces guardian records, duplicate matching review, and profile correction request validation', async () => {
      const receptionist = staffCtx();
      const patient1 = patient1Ctx();
      const patient2 = patient2Ctx();

      const validGuardian = {
        id: 'guard_pat-1_1',
        patientId: TEST_USERS.patient1.patientDocId,
        guardianName: 'Sanjay Mehta',
        relationship: 'Parent',
        phone: '9876511111',
        isMinorOrDependent: true,
        relationshipVerificationStatus: 'Verified',
        createdAt: '2026-12-15T11:00:00Z',
        updatedAt: '2026-12-15T11:00:00Z',
      };

      // Staff reception can create/read guardian record; patient can read own guardian
      await assertSucceeds(setDoc(doc(receptionist, 'patientGuardians', 'guard_pat-1_1'), validGuardian));
      await assertSucceeds(getDoc(doc(receptionist, 'patientGuardians', 'guard_pat-1_1')));
      await assertSucceeds(getDoc(doc(patient1, 'patientGuardians', 'guard_pat-1_1')));
      // Patient2 cannot read patient1's guardian record
      await assertFails(getDoc(doc(patient2, 'patientGuardians', 'guard_pat-1_1')));

      const validDuplicate = {
        id: 'dup_pat-3_pat-1',
        primaryPatientId: 'pat-3',
        matchingPatientId: TEST_USERS.patient1.patientDocId,
        matchReason: 'Exact Normalized Phone Match',
        similarityScore: 95,
        reviewStatus: 'Pending Review',
        branchId: 'branch-main',
        createdAt: '2026-12-15T11:05:00Z',
      };

      await assertSucceeds(setDoc(doc(receptionist, 'possibleDuplicates', 'dup_pat-3_pat-1'), validDuplicate));
      await assertSucceeds(getDoc(doc(receptionist, 'possibleDuplicates', 'dup_pat-3_pat-1')));

      const validCorrection = {
        id: 'corr_pat-1_1',
        uid: TEST_USERS.patient1.uid,
        patientId: TEST_USERS.patient1.patientDocId,
        fieldName: 'address',
        previousValueSummary: '12 MG Road',
        proposedValueSummary: '45 Park Street',
        correctionReason: 'Relocated to new residence last week.',
        status: 'Pending Review',
        requestedByUid: TEST_USERS.patient1.uid,
        requestedByName: TEST_USERS.patient1.name,
        branchId: 'branch-main',
        requestedAtUtc: '2026-12-15T11:10:00Z',
      };

      // Patient or staff can create correction request; patient can read own request
      await assertSucceeds(setDoc(doc(patient1, 'patientCorrectionRequests', 'corr_pat-1_1'), validCorrection));
      await assertSucceeds(getDoc(doc(patient1, 'patientCorrectionRequests', 'corr_pat-1_1')));
      await assertFails(getDoc(doc(patient2, 'patientCorrectionRequests', 'corr_pat-1_1')));

      // Staff reception can update correction request review status
      await assertSucceeds(
        updateDoc(doc(receptionist, 'patientCorrectionRequests', 'corr_pat-1_1'), {
          status: 'Approved',
          reviewedByUid: TEST_USERS.receptionist.uid,
          reviewedByName: 'Anita Desk',
        })
      );

      await assertFails(deleteDoc(doc(receptionist, 'patientGuardians', 'guard_pat-1_1')));
    });

    it('Phase 88: enforces voluntary wellness ownership, split-collection OH confidentiality, exposure escalation, and finalized inspection immutability', async () => {
      const admin = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.admin.uid, {
          email: TEST_USERS.admin.email,
          email_verified: true,
        })
      );
      const doctor = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.doctor.uid, {
          email: TEST_USERS.doctor.email,
          email_verified: true,
        })
      );
      const receptionist = staffCtx();
      const pharmacist = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.pharmacist.uid, {
          email: TEST_USERS.pharmacist.email,
          email_verified: true,
        })
      );
      const accountant = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.accountant.uid, {
          email: TEST_USERS.accountant.email,
          email_verified: true,
        })
      );
      const pat1 = patient1Ctx();

      // Authorize Doctor as Occupational Health Professional & Pharmacist as Branch Safety Officer via Admin
      await assertSucceeds(
        updateDoc(doc(admin, 'users', TEST_USERS.doctor.uid), {
          occupationalHealthAuthorized: true,
          safetyOfficerAuthorized: true,
        })
      );
      await assertSucceeds(
        updateDoc(doc(admin, 'users', TEST_USERS.pharmacist.uid), {
          safetyOfficerAuthorized: true,
        })
      );

      // 1. Voluntary wellness participation: strictly owner-only (Admin cannot read staff voluntary check-ins)
      const partDoc = {
        id: 'chk_part_88_1',
        programId: 'optional-checkin',
        programCode: 'CHK-VOLUNTARY',
        programTitle: 'Optional Daily Wellbeing Check-In',
        staffUid: TEST_USERS.receptionist.uid,
        staffName: 'Anita Desk',
        staffRole: 'Receptionist',
        branchId: 'branch-main',
        department: 'Front Desk',
        recordType: 'Optional Check-In',
        participating: true,
        energyBand: 'Balanced',
        workloadFeel: 'Manageable',
        restedBeforeShift: true,
        checkedInDate: '2026-12-12',
        createdAt: '2026-12-12T08:00:00Z',
        updatedAt: '2026-12-12T08:00:00Z',
      };
      await assertSucceeds(setDoc(doc(receptionist, 'staffWellnessParticipations', 'chk_part_88_1'), partDoc));
      await assertSucceeds(getDoc(doc(receptionist, 'staffWellnessParticipations', 'chk_part_88_1')));
      await assertFails(getDoc(doc(admin, 'staffWellnessParticipations', 'chk_part_88_1')));
      await assertFails(getDoc(doc(doctor, 'staffWellnessParticipations', 'chk_part_88_1')));
      await assertFails(getDoc(doc(pat1, 'staffWellnessParticipations', 'chk_part_88_1')));

      // 2. Split-collection OH governance
      const ohAdminDoc = {
        id: 'ohr_88_1',
        recordCode: 'OHR-2026-8801',
        staffId: 'stf-rec-1',
        staffUid: TEST_USERS.receptionist.uid,
        staffName: 'Anita Desk',
        staffRole: 'Receptionist',
        department: 'Front Desk',
        branchId: 'branch-main',
        assessmentType: 'Post-Exposure Review',
        assessmentStatus: 'Scheduled',
        fitnessForDutyStatus: 'Pending OH Review',
        workRestrictionStatus: 'None',
        documentVerificationStatus: 'Unverified',
        humanApprovalNotice: 'Human Professional Decision Notice',
        lockVersion: 1,
        history: [],
        createdByUid: TEST_USERS.admin.uid,
        createdByName: 'Admin',
        createdAt: '2026-12-12T08:00:00Z',
        updatedAt: '2026-12-12T08:00:00Z',
      };
      await assertSucceeds(setDoc(doc(admin, 'occupationalHealthRecords', 'ohr_88_1'), ohAdminDoc));
      // Admin CANNOT approve fitness status on administrative OH record
      await assertFails(
        updateDoc(doc(admin, 'occupationalHealthRecords', 'ohr_88_1'), {
          fitnessForDutyStatus: 'Fit for Duty',
          approvedByOhUid: TEST_USERS.admin.uid,
        })
      );
      // Ordinary Receptionist/Accountant/Pharmacist denied OH confidential collection
      const ohConfDoc = {
        id: 'ohr_88_1',
        ohRecordId: 'ohr_88_1',
        recordCode: 'OHR-2026-8801',
        staffUid: TEST_USERS.receptionist.uid,
        branchId: 'branch-main',
        confidentialAssessmentSummary: 'Authorized OH post-exposure review scheduled per clinic protocol.',
        restrictedProtocolGuidance: 'Complete day-14 clinic OH follow-up.',
        supportingDocumentRef: 'private/occupational-health/branch-main/oh-8801.pdf',
        enteredByOhUid: TEST_USERS.doctor.uid,
        enteredByOhName: TEST_USERS.doctor.name,
        verifiedByOhUid: TEST_USERS.doctor.uid,
        verifiedByOhName: TEST_USERS.doctor.name,
        verifiedAt: '2026-12-12T09:00:00Z',
        updatedAt: '2026-12-12T09:00:00Z',
      };
      await assertFails(setDoc(doc(admin, 'occupationalHealthConfidential', 'ohr_88_1'), ohConfDoc));
      await assertFails(setDoc(doc(pharmacist, 'occupationalHealthConfidential', 'ohr_88_1'), ohConfDoc));
      // Public URLs in supportingDocumentRef denied even for OH Doctor
      await assertFails(
        setDoc(doc(doctor, 'occupationalHealthConfidential', 'ohr_88_badref'), {
          ...ohConfDoc,
          id: 'ohr_88_badref',
          supportingDocumentRef: 'https://public.example.com/leak.pdf',
        })
      );
      // OH-authorized Doctor creates & reads confidential OH doc; Admin/HR strictly denied read!
      await assertSucceeds(setDoc(doc(doctor, 'occupationalHealthConfidential', 'ohr_88_1'), ohConfDoc));
      await assertSucceeds(getDoc(doc(doctor, 'occupationalHealthConfidential', 'ohr_88_1')));
      await assertFails(getDoc(doc(admin, 'occupationalHealthConfidential', 'ohr_88_1')));
      await assertFails(getDoc(doc(receptionist, 'occupationalHealthConfidential', 'ohr_88_1')));
      await assertFails(getDoc(doc(accountant, 'occupationalHealthConfidential', 'ohr_88_1')));

      // 3. Workplace Safety Inspection finalization immutability
      const inspDoc = {
        id: 'insp_88_1',
        inspectionCode: 'INSP-2026-8801',
        title: 'Pharmacy Safety Walk',
        areaType: 'Pharmacy',
        branchId: 'branch-main',
        department: 'Pharmacy',
        scheduledDate: '2026-12-12',
        dueDate: '2026-12-14',
        inspectorUid: TEST_USERS.pharmacist.uid,
        inspectorName: 'Vikram Pharma',
        inspectorRole: 'Pharmacist',
        status: 'Scheduled',
        overallRiskLevel: 'Low',
        checklistItems: [],
        linkedTaskIds: [],
        nonCertificationNotice: 'Operational notice',
        isFinalized: false,
        lockVersion: 1,
        history: [],
        createdByUid: TEST_USERS.admin.uid,
        createdByName: 'Admin',
        createdAt: '2026-12-12T08:00:00Z',
        updatedAt: '2026-12-12T08:00:00Z',
      };
      await assertSucceeds(setDoc(doc(admin, 'workplaceSafetyInspections', 'insp_88_1'), inspDoc));
      await assertSucceeds(
        updateDoc(doc(admin, 'workplaceSafetyInspections', 'insp_88_1'), {
          status: 'Verified & Closed',
          isFinalized: true,
          verifiedByUid: TEST_USERS.admin.uid,
          verifiedAt: '2026-12-12T10:00:00Z',
          lockVersion: 2,
          updatedAt: '2026-12-12T10:00:00Z',
        })
      );
      await assertFails(
        updateDoc(doc(admin, 'workplaceSafetyInspections', 'insp_88_1'), {
          findingsSummary: 'Post-finalization edit attempt',
        })
      );

      // 4. Delete denied on all Phase 88 collections
      await assertFails(deleteDoc(doc(admin, 'staffWellnessParticipations', 'chk_part_88_1')));
      await assertFails(deleteDoc(doc(admin, 'occupationalHealthRecords', 'ohr_88_1')));
      await assertFails(deleteDoc(doc(doctor, 'occupationalHealthConfidential', 'ohr_88_1')));
      await assertFails(deleteDoc(doc(admin, 'workplaceSafetyInspections', 'insp_88_1')));
    });

    it('Phase 89: enforces Doctor approval before portal publication, Pharmacist/Receptionist category limits, patient ownership isolation, and zero deletes', async () => {
      const admin = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.admin.uid, {
          email: TEST_USERS.admin.email,
          email_verified: true,
        })
      );
      const doctor = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.doctor.uid, {
          email: TEST_USERS.doctor.email,
          email_verified: true,
        })
      );
      const receptionist = staffCtx();
      const pharmacist = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.pharmacist.uid, {
          email: TEST_USERS.pharmacist.email,
          email_verified: true,
        })
      );
      const accountant = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.accountant.uid, {
          email: TEST_USERS.accountant.email,
          email_verified: true,
        })
      );
      const pat1 = patient1Ctx();
      const pat2 = patient2Ctx();

      // 1. patientEducationResources creation & approval rules
      const medDraft = {
        id: 'edu_89_med',
        resourceCode: 'EDU-2026-8901',
        contentType: 'Patient-Friendly Instruction',
        category: 'Medicine Safety Education',
        topics: ['Storage'],
        titleEn: 'Medicine Storage Safety',
        titleHi: 'दवा भंडारण सुरक्षा',
        summaryEn: 'Safe storage instructions.',
        summaryHi: 'सुरक्षित भंडारण निर्देश।',
        contentEn: 'Store away from heat and moisture.',
        contentHi: 'गर्मी और नमी से दूर रखें।',
        branchId: 'branch-main',
        status: 'Draft',
        versionNumber: 1,
        versions: [],
        effectiveDate: '2026-12-12',
        reviewDueDate: '2027-06-12',
        authorUid: TEST_USERS.pharmacist.uid,
        authorName: 'Vikram Pharma',
        authorRole: 'Pharmacist',
        doctorApproved: false,
        aiContentReviewedNotice: 'No unreviewed AI medical content.',
        nonClinicalDisclaimer: 'General health awareness only.',
        lockVersion: 1,
        auditHistory: [],
        createdAt: '2026-12-12T08:00:00Z',
        updatedAt: '2026-12-12T08:00:00Z',
      };

      // Accountant and Receptionist cannot create drafts; Pharmacist cannot create non-Medicine drafts
      await assertFails(setDoc(doc(accountant, 'patientEducationResources', 'edu_89_acct'), { ...medDraft, id: 'edu_89_acct', authorUid: TEST_USERS.accountant.uid }));
      await assertFails(setDoc(doc(receptionist, 'patientEducationResources', 'edu_89_rec'), { ...medDraft, id: 'edu_89_rec', authorUid: TEST_USERS.receptionist.uid }));
      await assertFails(setDoc(doc(pharmacist, 'patientEducationResources', 'edu_89_wrongcat'), { ...medDraft, id: 'edu_89_wrongcat', category: 'Preventive Health' }));

      // Pharmacist creates Medicine Safety draft -> Patient cannot read Draft
      await assertSucceeds(setDoc(doc(pharmacist, 'patientEducationResources', 'edu_89_med'), medDraft));
      await assertFails(getDoc(doc(pat1, 'patientEducationResources', 'edu_89_med')));
      await assertFails(getDoc(doc(accountant, 'patientEducationResources', 'edu_89_med')));

      // Non-Doctor (Admin & Pharmacist) cannot approve or publish unapproved content
      await assertFails(
        updateDoc(doc(pharmacist, 'patientEducationResources', 'edu_89_med'), {
          status: 'Published',
          doctorApproved: true,
          approvedByDoctorUid: TEST_USERS.pharmacist.uid,
        })
      );
      await assertFails(
        updateDoc(doc(admin, 'patientEducationResources', 'edu_89_med'), {
          status: 'Published',
          doctorApproved: true,
          approvedByDoctorUid: TEST_USERS.admin.uid,
        })
      );

      // Doctor approves & publishes -> Patient 1 can now read
      await assertSucceeds(
        updateDoc(doc(doctor, 'patientEducationResources', 'edu_89_med'), {
          status: 'Published',
          doctorApproved: true,
          approvedByDoctorUid: TEST_USERS.doctor.uid,
          approvedByDoctorName: TEST_USERS.doctor.name,
          approvedAt: '2026-12-12T09:00:00Z',
          publishedByUid: TEST_USERS.doctor.uid,
          publishedByName: TEST_USERS.doctor.name,
          publishedAt: '2026-12-12T09:00:00Z',
          updatedAt: '2026-12-12T09:00:00Z',
        })
      );
      await assertSucceeds(getDoc(doc(pat1, 'patientEducationResources', 'edu_89_med')));

      // 2. patientEducationShares category limits & ownership isolation
      const baseShare = {
        id: 'edushare_89_1',
        shareCode: 'EDS-2026-8901',
        resourceId: 'edu_89_med',
        resourceCode: 'EDU-2026-8901',
        resourceCategory: 'Medicine Safety Education',
        resourceTitleEn: 'Medicine Storage Safety',
        resourceTitleHi: 'दवा भंडारण सुरक्षा',
        resourceVersion: 1,
        patientId: TEST_USERS.patient1.patientDocId,
        patientCode: TEST_USERS.patient1.patientCode,
        patientUid: TEST_USERS.patient1.uid,
        patientName: TEST_USERS.patient1.name,
        branchId: 'branch-main',
        sharedFromContext: 'PatientProfile',
        sharedByUid: TEST_USERS.pharmacist.uid,
        sharedByName: 'Vikram Pharma',
        sharedByRole: 'Pharmacist',
        sharedAt: '2026-12-12T09:10:00Z',
        status: 'Active',
        consentChecked: true,
        nonDiagnosticNotice: 'General preventive notice.',
        history: [],
        createdAt: '2026-12-12T09:10:00Z',
        updatedAt: '2026-12-12T09:10:00Z',
      };

      // Receptionist cannot share Medicine Safety Education
      await assertFails(
        setDoc(doc(receptionist, 'patientEducationShares', 'edushare_89_rec_fail'), {
          ...baseShare,
          id: 'edushare_89_rec_fail',
          sharedByUid: TEST_USERS.receptionist.uid,
          sharedByRole: 'Receptionist',
        })
      );
      await assertSucceeds(setDoc(doc(pharmacist, 'patientEducationShares', 'edushare_89_1'), baseShare));

      // Patient 1 reads & acknowledges own share; Patient 2 denied
      await assertSucceeds(getDoc(doc(pat1, 'patientEducationShares', 'edushare_89_1')));
      await assertFails(getDoc(doc(pat2, 'patientEducationShares', 'edushare_89_1')));
      await assertSucceeds(
        updateDoc(doc(pat1, 'patientEducationShares', 'edushare_89_1'), {
          status: 'Acknowledged',
          acknowledgedAt: '2026-12-12T09:15:00Z',
          acknowledgedByUid: TEST_USERS.patient1.uid,
          history: [],
          updatedAt: '2026-12-12T09:15:00Z',
        })
      );

      // 3. Bookmarks & non-clinical feedback strictly patient-owned
      const bmkDoc = {
        id: 'edubmk_89_1',
        patientUid: TEST_USERS.patient1.uid,
        patientId: TEST_USERS.patient1.patientDocId,
        patientCode: TEST_USERS.patient1.patientCode,
        resourceId: 'edu_89_med',
        resourceCode: 'EDU-2026-8901',
        bookmarked: true,
        viewCount: 1,
        lastViewedAt: '2026-12-12T09:20:00Z',
        updatedAt: '2026-12-12T09:20:00Z',
      };
      await assertSucceeds(setDoc(doc(pat1, 'patientEducationBookmarks', 'edubmk_89_1'), bmkDoc));
      await assertFails(getDoc(doc(pat2, 'patientEducationBookmarks', 'edubmk_89_1')));
      await assertFails(getDoc(doc(accountant, 'patientEducationBookmarks', 'edubmk_89_1')));

      const fbDoc = {
        id: 'edufb_89_1',
        patientUid: TEST_USERS.patient1.uid,
        patientId: TEST_USERS.patient1.patientDocId,
        resourceId: 'edu_89_med',
        resourceCode: 'EDU-2026-8901',
        branchId: 'branch-main',
        helpful: true,
        languageUnderstandable: true,
        accessible: true,
        acknowledged: true,
        preferredLanguage: 'en',
        submittedAt: '2026-12-12T09:25:00Z',
        updatedAt: '2026-12-12T09:25:00Z',
      };
      await assertSucceeds(setDoc(doc(pat1, 'patientEducationFeedback', 'edufb_89_1'), fbDoc));
      await assertFails(getDoc(doc(pat2, 'patientEducationFeedback', 'edufb_89_1')));
      await assertFails(getDoc(doc(accountant, 'patientEducationFeedback', 'edufb_89_1')));

      // 4. Preventive programmes, voluntary participation, and reminders
      const progDoc = {
        id: 'prv_89_1',
        programCode: 'PRV-2026-8901',
        titleEn: 'Seasonal Hygiene Awareness',
        titleHi: 'मौसमी स्वच्छता जागरूकता',
        category: 'Hygiene & Sanitation',
        descriptionEn: 'General hygiene awareness programme.',
        descriptionHi: 'सामान्य स्वच्छता जागरूकता कार्यक्रम।',
        eligibilitySummary: 'Open voluntarily to all clinic visitors.',
        startDate: '2026-12-12',
        endDate: '2027-03-12',
        branchId: 'branch-main',
        status: 'Draft',
        linkedResourceIds: ['edu_89_med'],
        voluntaryNotice: 'Voluntary only.',
        noAutoClinicalScheduleNotice: 'Manual booking only.',
        createdByUid: TEST_USERS.admin.uid,
        createdByName: 'Admin',
        createdByRole: 'Admin',
        lockVersion: 1,
        auditHistory: [],
        createdAt: '2026-12-12T08:30:00Z',
        updatedAt: '2026-12-12T08:30:00Z',
      };
      await assertSucceeds(setDoc(doc(admin, 'preventiveCareProgrammes', 'prv_89_1'), progDoc));
      // Cannot activate without Doctor approval
      await assertFails(updateDoc(doc(admin, 'preventiveCareProgrammes', 'prv_89_1'), { status: 'Active' }));
      await assertSucceeds(
        updateDoc(doc(doctor, 'preventiveCareProgrammes', 'prv_89_1'), {
          status: 'Active',
          approvedByDoctorUid: TEST_USERS.doctor.uid,
          approvedByDoctorName: TEST_USERS.doctor.name,
          approvedAt: '2026-12-12T09:30:00Z',
        })
      );

      const partDoc = {
        id: 'pcp_89_1',
        programmeId: 'prv_89_1',
        programCode: 'PRV-2026-8901',
        patientUid: TEST_USERS.patient1.uid,
        patientId: TEST_USERS.patient1.patientDocId,
        branchId: 'branch-main',
        status: 'Participating',
        optedInAt: '2026-12-12T09:35:00Z',
        updatedAt: '2026-12-12T09:35:00Z',
      };
      await assertSucceeds(setDoc(doc(pat1, 'preventiveCareParticipations', 'pcp_89_1'), partDoc));
      await assertFails(getDoc(doc(pat2, 'preventiveCareParticipations', 'pcp_89_1')));

      const remDoc = {
        id: 'prm_89_1',
        reminderCode: 'PRM-2026-8901',
        dedupKey: 'prevrem__p1__prv_89_1__2026-12-12',
        patientUid: TEST_USERS.patient1.uid,
        patientId: TEST_USERS.patient1.patientDocId,
        branchId: 'branch-main',
        programmeId: 'prv_89_1',
        title: 'Seasonal Hygiene Awareness',
        message: 'Check the general hygiene guide in your portal.',
        channel: 'In-App Portal',
        consentPurpose: 'general_clinic_announcements',
        consentStatusAtSend: 'Granted',
        preferenceAllowed: true,
        deliveryStatus: 'In-App Created',
        educationalNotice: 'General preventive awareness notice.',
        approvedByDoctorUid: TEST_USERS.doctor.uid,
        approvedByDoctorName: TEST_USERS.doctor.name,
        createdByUid: TEST_USERS.doctor.uid,
        createdByName: TEST_USERS.doctor.name,
        createdByRole: 'Doctor',
        scheduledDate: '2026-12-12',
        createdAt: '2026-12-12T09:40:00Z',
        updatedAt: '2026-12-12T09:40:00Z',
      };
      await assertSucceeds(setDoc(doc(doctor, 'preventiveCareReminders', 'prm_89_1'), remDoc));
      await assertSucceeds(getDoc(doc(pat1, 'preventiveCareReminders', 'prm_89_1')));
      await assertFails(getDoc(doc(pat2, 'preventiveCareReminders', 'prm_89_1')));
      await assertFails(getDoc(doc(accountant, 'preventiveCareReminders', 'prm_89_1')));

      // 5. Delete denied on all 7 Phase 89 collections
      await assertFails(deleteDoc(doc(admin, 'patientEducationResources', 'edu_89_med')));
      await assertFails(deleteDoc(doc(admin, 'patientEducationShares', 'edushare_89_1')));
      await assertFails(deleteDoc(doc(admin, 'patientEducationBookmarks', 'edubmk_89_1')));
      await assertFails(deleteDoc(doc(admin, 'patientEducationFeedback', 'edufb_89_1')));
      await assertFails(deleteDoc(doc(admin, 'preventiveCareProgrammes', 'prv_89_1')));
      await assertFails(deleteDoc(doc(admin, 'preventiveCareParticipations', 'pcp_89_1')));
      await assertFails(deleteDoc(doc(admin, 'preventiveCareReminders', 'prm_89_1')));
    });

    it('Phase 90: Financial Assistance, Subsidy & Payment Support security rules', async () => {
      const admin = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.admin.uid, {
          email: TEST_USERS.admin.email,
          email_verified: true,
        })
      );
      const doctor = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.doctor.uid, {
          email: TEST_USERS.doctor.email,
          email_verified: true,
        })
      );
      const receptionist = staffCtx();
      const accountant = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.accountant.uid, {
          email: TEST_USERS.accountant.email,
          email_verified: true,
        })
      );
      const pat1 = patient1Ctx();
      const pat2 = patient2Ctx();

      // 1. Programme creation and Admin-only policy updates (Accountant can only update totalUtilizedPaise)
      const progDoc = {
        id: 'fap_90_1',
        code: 'FAP-2026-0001',
        name: 'Senior Citizen Care Subsidy',
        category: 'Senior Citizen Care',
        status: 'Active',
        maxAssistanceLimitPaise: 500000,
        totalBudgetPaise: 50000000,
        totalUtilizedPaise: 0,
        secondLevelApprovalThresholdPaise: 1000000,
        createdByUid: TEST_USERS.admin.uid,
        branchId: 'branch-main',
        updatedAt: '2026-12-12T10:00:00Z',
      };
      await assertSucceeds(setDoc(doc(admin, 'financialAssistancePrograms', 'fap_90_1'), progDoc));
      await assertFails(setDoc(doc(doctor, 'financialAssistancePrograms', 'fap_90_doc'), progDoc));
      await assertFails(setDoc(doc(accountant, 'financialAssistancePrograms', 'fap_90_acc'), progDoc));
      await assertSucceeds(getDoc(doc(pat1, 'financialAssistancePrograms', 'fap_90_1')));
      await assertFails(
        updateDoc(doc(accountant, 'financialAssistancePrograms', 'fap_90_1'), {
          maxAssistanceLimitPaise: 9999999,
        })
      );
      await assertSucceeds(
        updateDoc(doc(accountant, 'financialAssistancePrograms', 'fap_90_1'), {
          totalUtilizedPaise: 150000,
          updatedAt: '2026-12-12T10:02:00Z',
        })
      );

      // 2. Application creation, patient ownership isolation, & separation of duties
      const appDoc = {
        id: 'faa_90_1',
        applicationNumber: 'FAA-2026-0001',
        patientId: TEST_USERS.patient1.patientDocId,
        patientUid: TEST_USERS.patient1.uid,
        programId: 'fap_90_1',
        branchId: 'branch-main',
        category: 'Senior Citizen Care',
        requestedAmountPaise: 250000,
        status: 'Submitted',
        submittedByUid: TEST_USERS.patient1.uid,
        approvedAmountPaise: 0,
        remainingApprovedAmountPaise: 0,
        utilizedAmountPaise: 0,
        requiresSecondApproval: false,
        updatedAt: '2026-12-12T10:05:00Z',
      };
      await assertSucceeds(setDoc(doc(pat1, 'financialAssistanceApplications', 'faa_90_1'), appDoc));
      await assertSucceeds(getDoc(doc(pat1, 'financialAssistanceApplications', 'faa_90_1')));
      await assertFails(getDoc(doc(pat2, 'financialAssistanceApplications', 'faa_90_1')));

      // Cannot create pre-approved application
      await assertFails(
        setDoc(doc(accountant, 'financialAssistanceApplications', 'faa_90_pre'), {
          ...appDoc,
          id: 'faa_90_pre',
          status: 'Approved',
          submittedByUid: TEST_USERS.accountant.uid,
        })
      );

      // Submitter cannot approve or reject their own application
      const selfSubmittedDoc = {
        ...appDoc,
        id: 'faa_90_acc',
        status: 'Submitted',
        submittedByUid: TEST_USERS.accountant.uid,
      };
      await assertSucceeds(
        setDoc(doc(accountant, 'financialAssistanceApplications', 'faa_90_acc'), selfSubmittedDoc)
      );
      await assertFails(
        updateDoc(doc(accountant, 'financialAssistanceApplications', 'faa_90_acc'), {
          status: 'Approved',
          approvedAmountPaise: 200000,
        })
      );
      await assertFails(
        updateDoc(doc(accountant, 'financialAssistanceApplications', 'faa_90_acc'), {
          status: 'Rejected',
        })
      );

      // Authorized accountant can approve an application submitted by another user
      await assertSucceeds(
        updateDoc(doc(accountant, 'financialAssistanceApplications', 'faa_90_1'), {
          status: 'Approved',
          approvedAmountPaise: 250000,
          remainingApprovedAmountPaise: 250000,
        })
      );

      // 3. Payment support record (patient & staff requests, separation of duties)
      const psDoc = {
        id: 'psr_90_1',
        supportCode: 'PSR-2026-0001',
        patientId: TEST_USERS.patient1.patientDocId,
        patientUid: TEST_USERS.patient1.uid,
        invoiceId: 'inv_01',
        branchId: 'branch-main',
        supportType: 'Partial Payment Plan',
        status: 'Requested',
        requestedByUid: TEST_USERS.receptionist.uid,
        subsidizedPayablePaise: 100000,
        downPaymentPaise: 20000,
        remainingBalancePaise: 80000,
        updatedAt: '2026-12-12T10:10:00Z',
      };
      await assertSucceeds(setDoc(doc(receptionist, 'paymentSupportRecords', 'psr_90_1'), psDoc));
      await assertSucceeds(
        setDoc(doc(pat1, 'paymentSupportRecords', 'psr_90_pat1'), {
          ...psDoc,
          id: 'psr_90_pat1',
          requestedByUid: TEST_USERS.patient1.uid,
        })
      );
      await assertSucceeds(getDoc(doc(pat1, 'paymentSupportRecords', 'psr_90_1')));
      await assertFails(getDoc(doc(pat2, 'paymentSupportRecords', 'psr_90_1')));
      await assertSucceeds(
        updateDoc(doc(accountant, 'paymentSupportRecords', 'psr_90_1'), {
          status: 'Active',
        })
      );

      // 4. Audit entries (append-only)
      const auditDoc = {
        id: 'fa_aud_1',
        timestamp: '2026-12-12T10:15:00Z',
        action: 'Fully Approved',
        actorUid: TEST_USERS.accountant.uid,
        actorName: 'Suresh Accounts',
        actorRole: 'Accountant',
      };
      await assertSucceeds(setDoc(doc(accountant, 'financialAssistanceAudits', 'fa_aud_1'), auditDoc));
      await assertSucceeds(getDoc(doc(accountant, 'financialAssistanceAudits', 'fa_aud_1')));
      await assertFails(
        updateDoc(doc(accountant, 'financialAssistanceAudits', 'fa_aud_1'), { action: 'Tampered' })
      );

      // 5. Deletion denied on all Phase 90 collections
      await assertFails(deleteDoc(doc(admin, 'financialAssistancePrograms', 'fap_90_1')));
      await assertFails(deleteDoc(doc(admin, 'financialAssistanceApplications', 'faa_90_1')));
      await assertFails(deleteDoc(doc(admin, 'paymentSupportRecords', 'psr_90_1')));
      await assertFails(deleteDoc(doc(admin, 'financialAssistanceAudits', 'fa_aud_1')));
    });

    it('enforces Phase 91 insurance, pre-auth, claim, settlement, and private document RBAC and isolation', async () => {
      const admin = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.admin.uid, {
          email: TEST_USERS.admin.email,
          email_verified: true,
        })
      );
      const doctor = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.doctor.uid, {
          email: TEST_USERS.doctor.email,
          email_verified: true,
        })
      );
      const recep = staffCtx();
      const pharma = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.pharmacist.uid, {
          email: TEST_USERS.pharmacist.email,
          email_verified: true,
        })
      );
      const acct = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.accountant.uid, {
          email: TEST_USERS.accountant.email,
          email_verified: true,
        })
      );
      const pat1 = patient1Ctx();
      const pat2 = patient2Ctx();

      // 1. Insurance provider directory is Admin-write only; Pharmacist cannot read
      const provDoc = {
        id: 'ins_prov_91',
        providerCode: 'INS-2026-0091',
        name: 'Fictional Care Insurance Ltd.',
        providerType: 'Insurer',
        status: 'Active',
        version: 1,
        createdByUid: TEST_USERS.admin.uid,
        updatedAt: '2026-12-12T10:00:00Z',
      };
      await assertSucceeds(setDoc(doc(admin, 'insuranceProviders', 'ins_prov_91'), provDoc));
      await assertFails(setDoc(doc(recep, 'insuranceProviders', 'ins_prov_recep'), provDoc));
      await assertFails(setDoc(doc(acct, 'insuranceProviders', 'ins_prov_acct'), provDoc));
      await assertFails(getDoc(doc(pharma, 'insuranceProviders', 'ins_prov_91')));
      await assertSucceeds(getDoc(doc(pat1, 'insuranceProviders', 'ins_prov_91')));

      // 2. Patient insurance profile & private document self-upload isolation
      const patDocUpload = {
        id: 'doc_ins_91_pat1',
        patientId: TEST_USERS.patient1.patientDocId,
        patientCode: TEST_USERS.patient1.patientCode,
        patientName: TEST_USERS.patient1.name,
        category: 'Insurance Policy Document',
        originalFilename: 'policy-card.pdf',
        sanitizedFilename: 'policy-card.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 20480,
        uploadedAt: '2026-12-12T10:02:00Z',
        uploadedByUid: TEST_USERS.patient1.uid,
        uploadedByName: TEST_USERS.patient1.name,
        uploadedByRole: 'Patient',
        storageProvider: 'demo_memory_only',
        storageObjectKey: 'clinics/smartcare/patients/pat_1/insurance/policy-card.pdf',
        sha256Checksum: 'a'.repeat(64),
        accessClassification: 'Patient Portal Approved',
        status: 'Active',
        patientApproved: true,
        branchId: 'branch-main',
        updatedAt: '2026-12-12T10:02:00Z',
      };
      await assertSucceeds(setDoc(doc(pat1, 'patientDocuments', 'doc_ins_91_pat1'), patDocUpload));
      await assertFails(
        setDoc(doc(pat1, 'patientDocuments', 'doc_ins_91_pat1_lab'), {
          ...patDocUpload,
          id: 'doc_ins_91_pat1_lab',
          category: 'Laboratory Report',
        })
      );
      await assertSucceeds(getDoc(doc(acct, 'patientDocuments', 'doc_ins_91_pat1')));
      await assertFails(getDoc(doc(pharma, 'patientDocuments', 'doc_ins_91_pat1')));
      await assertFails(getDoc(doc(pat2, 'patientDocuments', 'doc_ins_91_pat1')));

      const profileDoc = {
        id: 'pip_91_1',
        profileCode: 'PIP-2026-0091',
        patientId: TEST_USERS.patient1.patientDocId,
        patientUid: TEST_USERS.patient1.uid,
        branchId: 'branch-main',
        providerId: 'ins_prov_91',
        policyReferenceMasked: '****9191',
        policyStartDate: '2026-01-01',
        policyExpiryDate: '2027-01-01',
        recordedCoverageLimitPaise: 50000000,
        verificationStatus: 'Submitted',
        submittedByUid: TEST_USERS.patient1.uid,
        submittedByRole: 'Patient',
        documentRefs: [],
        history: [],
        updatedAt: '2026-12-12T10:03:00Z',
      };
      await assertSucceeds(setDoc(doc(pat1, 'patientInsuranceProfiles', 'pip_91_1'), profileDoc));
      await assertFails(getDoc(doc(pat2, 'patientInsuranceProfiles', 'pip_91_1')));
      await assertFails(getDoc(doc(pharma, 'patientInsuranceProfiles', 'pip_91_1')));
      // Receptionist cannot mark Verified; Accountant/Admin can verify
      await assertFails(
        updateDoc(doc(recep, 'patientInsuranceProfiles', 'pip_91_1'), {
          verificationStatus: 'Verified',
        })
      );
      await assertSucceeds(
        updateDoc(doc(acct, 'patientInsuranceProfiles', 'pip_91_1'), {
          verificationStatus: 'Verified',
        })
      );

      // 3. Pre-auth lifecycle: Doctor updates clinical justification, Accountant records insurer decision
      const preAuthDoc = {
        id: 'pau_91_1',
        preAuthNumber: 'PAU-2026-0091',
        patientId: TEST_USERS.patient1.patientDocId,
        patientUid: TEST_USERS.patient1.uid,
        branchId: 'branch-main',
        insuranceProfileId: 'pip_91_1',
        providerId: 'ins_prov_91',
        estimatedCostPaise: 1000000,
        authorizedAmountPaise: 0,
        status: 'Submitted',
        createdByUid: TEST_USERS.receptionist.uid,
        updatedAt: '2026-12-12T10:05:00Z',
      };
      await assertSucceeds(setDoc(doc(recep, 'insurancePreAuths', 'pau_91_1'), preAuthDoc));
      await assertFails(
        updateDoc(doc(doctor, 'insurancePreAuths', 'pau_91_1'), {
          status: 'Approved',
          authorizedAmountPaise: 1000000,
        })
      );
      await assertSucceeds(
        updateDoc(doc(doctor, 'insurancePreAuths', 'pau_91_1'), {
          clinicalJustificationNote: 'Daycare cardiac monitoring clinically indicated.',
          clinicalSupportingUpdatedByUid: TEST_USERS.doctor.uid,
          updatedAt: '2026-12-12T10:06:00Z',
        })
      );
      await assertSucceeds(
        updateDoc(doc(acct, 'insurancePreAuths', 'pau_91_1'), {
          status: 'Approved',
          authorizedAmountPaise: 900000,
          updatedAt: '2026-12-12T10:07:00Z',
        })
      );

      // 4. Claim & Settlement separation
      const claimDoc = {
        id: 'clm_91_1',
        claimNumber: 'CLM-2026-0091',
        claimType: 'Cashless',
        patientId: TEST_USERS.patient1.patientDocId,
        patientUid: TEST_USERS.patient1.uid,
        branchId: 'branch-main',
        insuranceProfileId: 'pip_91_1',
        invoiceId: 'inv_91_1',
        requestedAmountPaise: 900000,
        submittedAmountPaise: 900000,
        approvedAmountPaise: 0,
        deductedAmountPaise: 0,
        settledAmountPaise: 0,
        patientPayablePaise: 0,
        settlementReconciled: false,
        status: 'Submitted',
        createdByUid: TEST_USERS.receptionist.uid,
        updatedAt: '2026-12-12T10:10:00Z',
      };
      await assertSucceeds(setDoc(doc(recep, 'insuranceClaims', 'clm_91_1'), claimDoc));
      await assertFails(getDoc(doc(pharma, 'insuranceClaims', 'clm_91_1')));
      await assertFails(getDoc(doc(pat2, 'insuranceClaims', 'clm_91_1')));
      await assertSucceeds(getDoc(doc(pat1, 'insuranceClaims', 'clm_91_1')));

      // Receptionist cannot approve or settle claims; Accountant records approval, then creates immutable settlement
      await assertFails(
        updateDoc(doc(recep, 'insuranceClaims', 'clm_91_1'), {
          status: 'Approved',
          approvedAmountPaise: 850000,
        })
      );
      await assertSucceeds(
        updateDoc(doc(acct, 'insuranceClaims', 'clm_91_1'), {
          status: 'Approved',
          approvedAmountPaise: 850000,
          deductedAmountPaise: 50000,
          patientPayablePaise: 150000,
        })
      );

      const settlementDoc = {
        id: 'set_91_1',
        settlementCode: 'SET-2026-0091',
        claimId: 'clm_91_1',
        invoiceId: 'inv_91_1',
        patientId: TEST_USERS.patient1.patientDocId,
        branchId: 'branch-main',
        settlementReference: 'NEFT-INS-99182',
        settlementAmountPaise: 850000,
        netReceivedPaise: 850000,
        reconciledByUid: TEST_USERS.accountant.uid,
        updatedAt: '2026-12-12T10:15:00Z',
      };
      await assertFails(setDoc(doc(recep, 'insuranceSettlements', 'set_91_bad'), settlementDoc));
      await assertFails(setDoc(doc(doctor, 'insuranceSettlements', 'set_91_doc'), settlementDoc));
      await assertSucceeds(setDoc(doc(acct, 'insuranceSettlements', 'set_91_1'), settlementDoc));
      await assertSucceeds(
        updateDoc(doc(acct, 'insuranceClaims', 'clm_91_1'), {
          status: 'Settled',
          settledAmountPaise: 850000,
          settlementReconciled: true,
        })
      );

      // 5. Audits append-only & deletes blocked
      await assertSucceeds(
        setDoc(doc(acct, 'insuranceAudits', 'aud_91_1'), {
          id: 'aud_91_1',
          timestamp: '2026-12-12T10:16:00Z',
          entityType: 'Settlement',
          entityId: 'set_91_1',
          action: 'Claim Settlement Reconciled',
          actorUid: TEST_USERS.accountant.uid,
          actorRole: 'Accountant',
        })
      );
      await assertFails(updateDoc(doc(acct, 'insuranceAudits', 'aud_91_1'), { action: 'Tamper' }));
      await assertFails(deleteDoc(doc(admin, 'insuranceClaims', 'clm_91_1')));
      await assertFails(deleteDoc(doc(admin, 'insuranceSettlements', 'set_91_1')));
    });
  });

  // =========================================================================
  // PHASE 92: Patient Transport, Ambulance & Medical Transfer Coordination
  // =========================================================================
  describe('Phase 92 — Patient Transport, Ambulance & Medical Transfer Security Rules', () => {
    it('enforces RBAC, branch isolation, patient ownership, Accountant billing-only updates, completed lock, and append-only audits', async () => {
      const admin = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.admin.uid, {
          email: TEST_USERS.admin.email,
          email_verified: true,
        })
      );
      const doctor = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.doctor.uid, {
          email: TEST_USERS.doctor.email,
          email_verified: true,
        })
      );
      const recep = staffCtx();
      const pharma = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.pharmacist.uid, {
          email: TEST_USERS.pharmacist.email,
          email_verified: true,
        })
      );
      const acct = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.accountant.uid, {
          email: TEST_USERS.accountant.email,
          email_verified: true,
        })
      );
      const pat1 = patient1Ctx();
      const pat2 = patient2Ctx();

      // 1. Transport Providers: Admin-only create/update, Pharmacist denied
      const provDoc = {
        id: 'trp_92_1',
        providerCode: 'TRP-2026-0092',
        name: 'SmartCare ALS Unit 92 (Demo)',
        category: 'ALS Ambulance',
        isClinicOwned: true,
        vehicleNumberOrRef: 'DL-01-SC-0092',
        branchId: 'branch-main',
        status: 'Available',
        isServiceable: true,
        maintenanceStatus: 'Operational',
        createdAt: '2026-12-12T10:00:00Z',
        updatedAt: '2026-12-12T10:00:00Z',
      };
      await assertFails(setDoc(doc(recep, 'transportProviders', 'trp_92_bad'), provDoc));
      await assertFails(setDoc(doc(pharma, 'transportProviders', 'trp_92_pharma'), provDoc));
      await assertSucceeds(setDoc(doc(admin, 'transportProviders', 'trp_92_1'), provDoc));
      await assertFails(getDoc(doc(pharma, 'transportProviders', 'trp_92_1')));
      await assertSucceeds(getDoc(doc(recep, 'transportProviders', 'trp_92_1')));

      // 2. Transport Requests: Receptionist/Doctor create, Pharmacist denied, Patient own-record read only
      const reqDoc = {
        id: 'trq_92_1',
        transportCode: 'TRQ-2026-0092',
        patientId: TEST_USERS.patient1.patientDocId,
        patientUid: TEST_USERS.patient1.uid,
        branchId: 'branch-main',
        pickupLocation: 'SmartCare Main OPD',
        destinationLocation: 'City Referral Hospital',
        scheduledDateTime: '2026-12-20T10:00:00Z',
        purpose: 'Inter-Facility Transfer',
        priority: 'Urgent',
        status: 'Requested',
        chargeable: true,
        estimatedCostPaise: 150000,
        finalCostPaise: 0,
        billingStatus: 'Estimated',
        billingLocked: false,
        completedLocked: false,
        emergencyEscalationConfirmed: false,
        patientPortalVisible: true,
        createdByUid: TEST_USERS.receptionist.uid,
        createdAt: '2026-12-12T10:05:00Z',
        updatedAt: '2026-12-12T10:05:00Z',
      };
      await assertFails(setDoc(doc(pharma, 'transportRequests', 'trq_92_bad'), reqDoc));
      await assertFails(setDoc(doc(acct, 'transportRequests', 'trq_92_acct'), reqDoc));
      await assertSucceeds(setDoc(doc(recep, 'transportRequests', 'trq_92_1'), reqDoc));

      await assertFails(getDoc(doc(pharma, 'transportRequests', 'trq_92_1')));
      await assertFails(getDoc(doc(pat2, 'transportRequests', 'trq_92_1')));
      await assertSucceeds(getDoc(doc(pat1, 'transportRequests', 'trq_92_1')));

      // Accountant can update billing fields ONLY (cannot tamper clinical/operational fields)
      await assertFails(
        updateDoc(doc(acct, 'transportRequests', 'trq_92_1'), {
          status: 'Completed',
        })
      );
      await assertSucceeds(
        updateDoc(doc(acct, 'transportRequests', 'trq_92_1'), {
          finalCostPaise: 165000,
          billingStatus: 'Finalized',
          updatedAt: '2026-12-12T10:10:00Z',
        })
      );
      await assertSucceeds(
        updateDoc(doc(acct, 'transportRequests', 'trq_92_1'), {
          billingStatus: 'Invoiced',
          invoiceId: 'inv_92_1',
          invoiceNumber: 'INV-2026-0092',
          billingLocked: true,
          updatedAt: '2026-12-12T10:12:00Z',
        })
      );
      // Duplicate billing change blocked once billingLocked == true
      await assertFails(
        updateDoc(doc(acct, 'transportRequests', 'trq_92_1'), {
          invoiceId: 'inv_92_dup',
          billingStatus: 'Invoiced',
        })
      );

      // Completed transport request becomes immutable
      await assertSucceeds(
        updateDoc(doc(recep, 'transportRequests', 'trq_92_1'), {
          status: 'Completed',
          completedLocked: true,
          updatedAt: '2026-12-12T10:20:00Z',
        })
      );
      await assertFails(
        updateDoc(doc(admin, 'transportRequests', 'trq_92_1'), {
          status: 'Cancelled',
        })
      );

      // 3. Medical Transfers: Doctor/Admin create only, Accountant & Pharmacist denied, Completed immutable
      const transferDoc = {
        id: 'mtr_92_1',
        transferCode: 'MTR-2026-0092',
        patientId: TEST_USERS.patient1.patientDocId,
        patientUid: TEST_USERS.patient1.uid,
        sendingBranchId: 'branch-main',
        receivingFacilityName: 'Metro Tertiary Care',
        transferReason: 'Specialist observation and inpatient telemetry',
        doctorAuthorizationUid: TEST_USERS.doctor.uid,
        patientConsentVerified: true,
        status: 'Authorized by Doctor',
        completedLocked: false,
        createdByUid: TEST_USERS.doctor.uid,
        createdAt: '2026-12-12T10:30:00Z',
        updatedAt: '2026-12-12T10:30:00Z',
      };
      await assertFails(setDoc(doc(recep, 'medicalTransfers', 'mtr_92_bad'), transferDoc));
      await assertFails(setDoc(doc(acct, 'medicalTransfers', 'mtr_92_acct'), transferDoc));
      await assertSucceeds(setDoc(doc(doctor, 'medicalTransfers', 'mtr_92_1'), transferDoc));
      await assertFails(getDoc(doc(pharma, 'medicalTransfers', 'mtr_92_1')));
      await assertFails(getDoc(doc(acct, 'medicalTransfers', 'mtr_92_1')));
      await assertSucceeds(getDoc(doc(recep, 'medicalTransfers', 'mtr_92_1')));

      await assertSucceeds(
        updateDoc(doc(doctor, 'medicalTransfers', 'mtr_92_1'), {
          status: 'Completed',
          completedLocked: true,
          updatedAt: '2026-12-12T11:00:00Z',
        })
      );
      await assertFails(
        updateDoc(doc(doctor, 'medicalTransfers', 'mtr_92_1'), {
          status: 'Cancelled',
        })
      );

      // 4. Transport Audits: append-only & deletes blocked
      await assertSucceeds(
        setDoc(doc(recep, 'transportAudits', 'taud_92_1'), {
          id: 'taud_92_1',
          timestamp: '2026-12-12T11:05:00Z',
          entityType: 'transport_request',
          entityId: 'trq_92_1',
          referenceCode: 'TRQ-2026-0092',
          branchId: 'branch-main',
          action: 'Handover Acknowledged',
          actorUid: TEST_USERS.receptionist.uid,
          actorRole: 'Receptionist',
          summary: 'Handover acknowledged at destination.',
        })
      );
      await assertFails(updateDoc(doc(admin, 'transportAudits', 'taud_92_1'), { action: 'Tamper' }));
      await assertFails(deleteDoc(doc(admin, 'transportAudits', 'taud_92_1')));
      await assertFails(deleteDoc(doc(admin, 'transportRequests', 'trq_92_1')));
      await assertFails(deleteDoc(doc(admin, 'medicalTransfers', 'mtr_92_1')));
    });
  });

  describe('Phase 93: Patient Satisfaction Surveys, Governed Loyalty & Community Outreach Rules', () => {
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

    it('enforces least-privilege RBAC, Accountant denial, Pharmacist pharmacy-only scope, immutability, non-cash loyalty, and explicit outreach consent', async () => {
      const admin = adminCtx();
      const doctor = doctorCtx();
      const recep = recepCtx();
      const pharma = pharmaCtx();
      const acct = acctCtx();
      const pat1 = patient1Ctx();
      const pat2 = patient2Ctx();

      // 1. Survey Templates: Admin/Doctor/Receptionist create; Accountant denied; Patients read Published only
      const consultTemplate = {
        id: 'srv_tmpl_93_consult',
        templateCode: 'SRV-2026-0093',
        version: 1,
        category: 'consultation_experience',
        branchScope: 'branch-main',
        titleEn: 'OPD Consultation Feedback',
        titleHi: 'ओपीडी परामर्श प्रतिक्रिया',
        allowAnonymous: true,
        requireExplicitConsent: true,
        status: 'Published',
        createdByUid: TEST_USERS.receptionist.uid,
        createdAt: '2026-12-12T08:00:00Z',
        updatedAt: '2026-12-12T08:00:00Z',
      };
      const pharmacyTemplate = {
        ...consultTemplate,
        id: 'srv_tmpl_93_pharma',
        templateCode: 'SRV-2026-0094',
        category: 'pharmacy_service',
        titleEn: 'Pharmacy Counter Feedback',
        titleHi: 'फार्मेसी काउंटर प्रतिक्रिया',
        createdByUid: TEST_USERS.admin.uid,
      };
      await assertFails(setDoc(doc(acct, 'surveyTemplates', 'srv_tmpl_93_acct'), { ...consultTemplate, id: 'srv_tmpl_93_acct', createdByUid: TEST_USERS.accountant.uid }));
      await assertSucceeds(setDoc(doc(recep, 'surveyTemplates', 'srv_tmpl_93_consult'), consultTemplate));
      await assertSucceeds(setDoc(doc(admin, 'surveyTemplates', 'srv_tmpl_93_pharma'), pharmacyTemplate));
      await assertSucceeds(getDoc(doc(pat1, 'surveyTemplates', 'srv_tmpl_93_consult')));
      await assertFails(getDoc(doc(pharma, 'surveyTemplates', 'srv_tmpl_93_consult')));
      await assertSucceeds(getDoc(doc(pharma, 'surveyTemplates', 'srv_tmpl_93_pharma')));
      await assertFails(deleteDoc(doc(admin, 'surveyTemplates', 'srv_tmpl_93_consult')));

      // 2. Survey Responses: Patient own create only; immutable; Accountant denied; Pharmacist pharmacy_service only
      const consultResponse = {
        id: 'srsp_93_consult_1',
        responseCode: 'RSP-2026-0093',
        templateId: 'srv_tmpl_93_consult',
        templateVersion: 1,
        category: 'consultation_experience',
        branchId: 'branch-main',
        patientUid: TEST_USERS.patient1.uid,
        patientId: TEST_USERS.patient1.patientDocId,
        anonymous: true,
        consentConfirmed: true,
        idempotencyKey: 'srsp_93_consult_1',
        overallRating: 5,
        submittedAt: '2026-12-12T09:00:00Z',
        immutableLocked: true,
      };
      const pharmacyResponse = {
        ...consultResponse,
        id: 'srsp_93_pharma_1',
        responseCode: 'RSP-2026-0094',
        templateId: 'srv_tmpl_93_pharma',
        category: 'pharmacy_service',
        anonymous: false,
        idempotencyKey: 'srsp_93_pharma_1',
      };
      // Patient cannot spoof another patient or omit explicit consent
      await assertFails(setDoc(doc(pat2, 'surveyResponses', 'srsp_93_consult_1'), consultResponse));
      await assertFails(setDoc(doc(pat1, 'surveyResponses', 'srsp_93_noconsent'), { ...consultResponse, id: 'srsp_93_noconsent', consentConfirmed: false }));
      await assertSucceeds(setDoc(doc(pat1, 'surveyResponses', 'srsp_93_consult_1'), consultResponse));
      await assertSucceeds(setDoc(doc(pat1, 'surveyResponses', 'srsp_93_pharma_1'), pharmacyResponse));
      // Immutability enforced
      await assertFails(updateDoc(doc(admin, 'surveyResponses', 'srsp_93_consult_1'), { overallRating: 1 }));
      await assertFails(deleteDoc(doc(admin, 'surveyResponses', 'srsp_93_consult_1')));
      // Role isolation
      await assertFails(getDoc(doc(acct, 'surveyResponses', 'srsp_93_consult_1')));
      await assertFails(getDoc(doc(pharma, 'surveyResponses', 'srsp_93_consult_1')));
      await assertSucceeds(getDoc(doc(pharma, 'surveyResponses', 'srsp_93_pharma_1')));
      await assertFails(getDoc(doc(pat2, 'surveyResponses', 'srsp_93_consult_1')));
      await assertSucceeds(getDoc(doc(doctor, 'surveyResponses', 'srsp_93_consult_1')));

      // 3. Feedback Follow-Ups: Accountant denied; Patient acknowledges non-anonymous own follow-up only
      const followUpDoc = {
        id: 'fup_93_1',
        followUpCode: 'FUP-2026-0093',
        sourceType: 'survey_response',
        sourceRecordId: 'srsp_93_pharma_1',
        category: 'pharmacy_service',
        branchId: 'branch-main',
        patientId: TEST_USERS.patient1.patientDocId,
        patientUid: TEST_USERS.patient1.uid,
        anonymous: false,
        status: 'Under Review',
        history: [{ id: 'h1', timestamp: '2026-12-12T09:10:00Z', action: 'Follow-up Initiated' }],
        createdByUid: TEST_USERS.receptionist.uid,
        createdAt: '2026-12-12T09:10:00Z',
        updatedAt: '2026-12-12T09:10:00Z',
      };
      await assertFails(setDoc(doc(acct, 'feedbackFollowUps', 'fup_93_acct'), { ...followUpDoc, id: 'fup_93_acct', createdByUid: TEST_USERS.accountant.uid }));
      await assertSucceeds(setDoc(doc(recep, 'feedbackFollowUps', 'fup_93_1'), followUpDoc));
      await assertFails(getDoc(doc(acct, 'feedbackFollowUps', 'fup_93_1')));
      await assertSucceeds(getDoc(doc(pharma, 'feedbackFollowUps', 'fup_93_1')));
      await assertSucceeds(
        updateDoc(doc(pat1, 'feedbackFollowUps', 'fup_93_1'), {
          status: 'Patient Acknowledged',
          patientAcknowledgedAt: '2026-12-12T09:30:00Z',
          patientAcknowledgementNote: 'Acknowledged clinic follow-up.',
          history: [...followUpDoc.history, { id: 'h2', timestamp: '2026-12-12T09:30:00Z', action: 'Patient Acknowledged' }],
          updatedAt: '2026-12-12T09:30:00Z',
        })
      );
      await assertFails(deleteDoc(doc(admin, 'feedbackFollowUps', 'fup_93_1')));

      // 4. Governed Loyalty Policy & Append-Only Loyalty Ledger
      const loyaltyPolicy = {
        enabled: true,
        programName: 'SmartCare Appreciation',
        nonCashOnly: true,
        nonTransferable: true,
        lifecycleStatus: 'Active',
        updatedAt: '2026-12-12T09:00:00Z',
        updatedByUid: TEST_USERS.admin.uid,
      };
      await assertFails(setDoc(doc(recep, 'loyaltyProgramPolicies', 'default_loyalty_policy'), { ...loyaltyPolicy, updatedByUid: TEST_USERS.receptionist.uid }));
      await assertFails(setDoc(doc(admin, 'loyaltyProgramPolicies', 'bad_cash_policy'), { ...loyaltyPolicy, nonCashOnly: false }));
      await assertSucceeds(setDoc(doc(admin, 'loyaltyProgramPolicies', 'default_loyalty_policy'), loyaltyPolicy));

      const loyaltyEntry = {
        id: 'loy_93_1',
        patientId: TEST_USERS.patient1.patientDocId,
        patientUid: TEST_USERS.patient1.uid,
        branchId: 'branch-main',
        type: 'Earned',
        pointsDelta: 25,
        balanceAfter: 25,
        reason: 'Completed scheduled outpatient check-in (Non-cash appreciation).',
        authorizedByUid: TEST_USERS.receptionist.uid,
        createdAt: '2026-12-12T09:40:00Z',
      };
      await assertFails(setDoc(doc(acct, 'loyaltyLedger', 'loy_93_acct'), { ...loyaltyEntry, id: 'loy_93_acct', authorizedByUid: TEST_USERS.accountant.uid }));
      // Receptionist cannot perform Admin-only Adjusted manual correction
      await assertFails(setDoc(doc(recep, 'loyaltyLedger', 'loy_93_adj_bad'), { ...loyaltyEntry, id: 'loy_93_adj_bad', type: 'Adjusted' }));
      await assertSucceeds(setDoc(doc(recep, 'loyaltyLedger', 'loy_93_1'), loyaltyEntry));
      await assertSucceeds(getDoc(doc(pat1, 'loyaltyLedger', 'loy_93_1')));
      await assertFails(getDoc(doc(pat2, 'loyaltyLedger', 'loy_93_1')));
      await assertFails(updateDoc(doc(admin, 'loyaltyLedger', 'loy_93_1'), { pointsDelta: 500 }));
      await assertFails(deleteDoc(doc(admin, 'loyaltyLedger', 'loy_93_1')));

      // 5. Community Outreach Programmes & Consent-Gated Registrations (Accountant & default Pharmacist denied)
      const outreachProg = {
        id: 'out_prog_93_1',
        programmeCode: 'OUT-2026-0093',
        programmeType: 'Health Education Workshop',
        titleEn: 'Hydration & Preventive Wellness',
        titleHi: 'जलयोजन एवं निवारक स्वास्थ्य कार्यशाला',
        branchId: 'branch-main',
        eventDate: '2026-12-22',
        venue: 'SmartCare Hall',
        status: 'Published',
        requiresOutreachConsent: true,
        createdByUid: TEST_USERS.admin.uid,
        createdAt: '2026-12-12T08:30:00Z',
        updatedAt: '2026-12-12T08:30:00Z',
      };
      await assertFails(setDoc(doc(acct, 'outreachProgrammes', 'out_prog_93_acct'), { ...outreachProg, id: 'out_prog_93_acct', createdByUid: TEST_USERS.accountant.uid }));
      await assertSucceeds(setDoc(doc(admin, 'outreachProgrammes', 'out_prog_93_1'), outreachProg));
      await assertFails(getDoc(doc(acct, 'outreachProgrammes', 'out_prog_93_1')));
      await assertFails(getDoc(doc(pharma, 'outreachProgrammes', 'out_prog_93_1')));
      await assertSucceeds(getDoc(doc(pat1, 'outreachProgrammes', 'out_prog_93_1')));

      const outreachReg = {
        id: 'oreg_93_1',
        registrationCode: 'OREG-2026-0093',
        programmeId: 'out_prog_93_1',
        branchId: 'branch-main',
        patientUid: TEST_USERS.patient1.uid,
        patientId: TEST_USERS.patient1.patientDocId,
        consentConfirmedByPatient: true,
        consentTimestamp: '2026-12-12T09:50:00Z',
        status: 'Registered',
        registeredAt: '2026-12-12T09:50:00Z',
        updatedAt: '2026-12-12T09:50:00Z',
      };
      // Auto-registration with consentConfirmedByPatient == false blocked at Firestore rules layer
      await assertFails(setDoc(doc(recep, 'outreachRegistrations', 'oreg_93_noconsent'), { ...outreachReg, id: 'oreg_93_noconsent', consentConfirmedByPatient: false }));
      await assertSucceeds(setDoc(doc(pat1, 'outreachRegistrations', 'oreg_93_1'), outreachReg));
      await assertFails(getDoc(doc(acct, 'outreachRegistrations', 'oreg_93_1')));
      await assertFails(getDoc(doc(pat2, 'outreachRegistrations', 'oreg_93_1')));

      // 6. Append-Only Engagement Audits (Accountant denied; immutable)
      await assertSucceeds(
        setDoc(doc(recep, 'engagementAudits', 'eaud_93_1'), {
          id: 'eaud_93_1',
          timestamp: '2026-12-12T10:00:00Z',
          entityType: 'survey_template',
          entityId: 'srv_tmpl_93_consult',
          referenceCode: 'SRV-2026-0093',
          branchId: 'branch-main',
          action: 'Survey Template Created',
          actorUid: TEST_USERS.receptionist.uid,
          actorRole: 'Receptionist',
          summary: 'Created OPD feedback template.',
        })
      );
      await assertFails(getDoc(doc(acct, 'engagementAudits', 'eaud_93_1')));
      await assertFails(updateDoc(doc(admin, 'engagementAudits', 'eaud_93_1'), { action: 'Tamper' }));
      await assertFails(deleteDoc(doc(admin, 'engagementAudits', 'eaud_93_1')));
    });
  });

  describe('Z. Default-Deny & Unverified Primary Admin Token Guards (Phase A Regression)', () => {
    it('denies read and write on unmatched collections for all roles including Admin', async () => {
      const unauth = unauthCtx();
      const pat1 = patient1Ctx();
      const recep = staffCtx();
      const admin = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.admin.uid, {
          email: TEST_USERS.admin.email,
          email_verified: true,
        })
      );

      for (const ctx of [unauth, pat1, recep, admin]) {
        await assertFails(getDoc(doc(ctx, 'unregisteredPhaseCollection', 'probe-1')));
        await assertFails(
          setDoc(doc(ctx, 'unregisteredPhaseCollection', 'probe-1'), {
            createdAt: '2026-12-13T00:00:00Z',
          })
        );
      }
    });

    it('rejects unverified primary admin email token from privileged reads and writes', async () => {
      const unverifiedPrimaryAdmin = asModularFirestore(
        testEnv.authenticatedContext('unverified-primary-admin-uid', {
          email: 'nitesh933438@gmail.com',
          email_verified: false,
        })
      );

      await assertFails(getDoc(doc(unverifiedPrimaryAdmin, 'users', TEST_USERS.admin.uid)));
      await assertFails(getDoc(doc(unverifiedPrimaryAdmin, 'auditLogs', 'aud-1')));
      await assertFails(
        setDoc(doc(unverifiedPrimaryAdmin, 'clinicSettings', 'default'), {
          clinicName: 'Tampered Clinic',
        })
      );
      await assertFails(
        setDoc(doc(unverifiedPrimaryAdmin, 'users', 'escalated-admin'), {
          uid: 'escalated-admin',
          email: 'nitesh933438@gmail.com',
          role: 'Admin',
          status: 'Active',
        })
      );
    });
  });

  describe('Batch 1 Regression Tests: patientAccounts, Financial Approvals, Insurance Verification & Booking Integrity', () => {
    const newPatientUid = 'patient-uid-new-b1';
    const suspendedPatientUid = 'patient-uid-susp-b1';
    const rejectedPatientUid = 'patient-uid-rej-b1';

    it('locks patientAccounts status/email/createdAt/link fields and blocks suspended or rejected self-reactivation', async () => {
      const newPat = asModularFirestore(
        testEnv.authenticatedContext(newPatientUid, {
          email: 'newpat@smartcare.test',
          email_verified: true,
        })
      );
      const suspendedPat = asModularFirestore(
        testEnv.authenticatedContext(suspendedPatientUid, {
          email: 'suspended@smartcare.test',
          email_verified: true,
        })
      );
      const rejectedPat = asModularFirestore(
        testEnv.authenticatedContext(rejectedPatientUid, {
          email: 'rejected@smartcare.test',
          email_verified: true,
        })
      );
      const pat1 = patient1Ctx();
      const recep = staffCtx();

      // Cannot self-create as active or pre-linked
      await assertFails(
        setDoc(doc(newPat, 'patientAccounts', newPatientUid), {
          uid: newPatientUid,
          email: 'newpat@smartcare.test',
          name: 'New Patient',
          status: 'active',
          createdAt: '2026-12-27T10:00:00Z',
          lastLogin: '2026-12-27T10:00:00Z',
        })
      );
      await assertFails(
        setDoc(doc(newPat, 'patientAccounts', newPatientUid), {
          uid: newPatientUid,
          email: 'newpat@smartcare.test',
          name: 'New Patient',
          status: 'pending',
          linkedPatientDocId: TEST_USERS.patient1.patientDocId,
          createdAt: '2026-12-27T10:00:00Z',
          lastLogin: '2026-12-27T10:00:00Z',
        })
      );

      // Legitimate pending self-registration succeeds
      await assertSucceeds(
        setDoc(doc(newPat, 'patientAccounts', newPatientUid), {
          uid: newPatientUid,
          email: 'newpat@smartcare.test',
          name: 'New Patient',
          status: 'pending',
          createdAt: '2026-12-27T10:00:00Z',
          lastLogin: '2026-12-27T10:00:00Z',
        })
      );

      // Safe profile fields (lastLogin, name) update succeeds; status/email/createdAt/link denied
      await assertSucceeds(
        updateDoc(doc(newPat, 'patientAccounts', newPatientUid), {
          lastLogin: '2026-12-27T11:00:00Z',
          name: 'Updated Name',
        })
      );
      await assertFails(
        updateDoc(doc(newPat, 'patientAccounts', newPatientUid), { status: 'active' })
      );
      await assertFails(
        updateDoc(doc(newPat, 'patientAccounts', newPatientUid), { email: 'spoof@smartcare.test' })
      );
      await assertFails(
        updateDoc(doc(newPat, 'patientAccounts', newPatientUid), { createdAt: '2020-01-01T00:00:00Z' })
      );
      await assertFails(
        updateDoc(doc(newPat, 'patientAccounts', newPatientUid), {
          linkedPatientDocId: TEST_USERS.patient1.patientDocId,
        })
      );
      // Cross-patient read/write denied
      await assertFails(getDoc(doc(pat1, 'patientAccounts', newPatientUid)));
      await assertFails(
        updateDoc(doc(pat1, 'patientAccounts', newPatientUid), { name: 'Hijack' })
      );

      // Seed suspended & rejected accounts and verify self-reactivation is strictly blocked
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = asModularFirestore(ctx);
        await setDoc(doc(db, 'patientAccounts', suspendedPatientUid), {
          uid: suspendedPatientUid,
          email: 'suspended@smartcare.test',
          name: 'Suspended User',
          status: 'suspended',
          createdAt: '2026-01-01T00:00:00Z',
          lastLogin: '2026-01-02T00:00:00Z',
        });
        await setDoc(doc(db, 'patientAccounts', rejectedPatientUid), {
          uid: rejectedPatientUid,
          email: 'rejected@smartcare.test',
          name: 'Rejected User',
          status: 'rejected',
          createdAt: '2026-01-01T00:00:00Z',
          lastLogin: '2026-01-02T00:00:00Z',
        });
      });

      await assertFails(
        updateDoc(doc(suspendedPat, 'patientAccounts', suspendedPatientUid), {
          status: 'active',
        })
      );
      await assertFails(
        updateDoc(doc(suspendedPat, 'patientAccounts', suspendedPatientUid), {
          lastLogin: '2026-12-27T12:00:00Z',
        })
      );
      await assertFails(
        updateDoc(doc(rejectedPat, 'patientAccounts', rejectedPatientUid), {
          status: 'pending',
        })
      );

      // Front-desk staff can still link/activate legitimate accounts
      await assertSucceeds(
        updateDoc(doc(recep, 'patientAccounts', newPatientUid), {
          status: 'active',
          linkedPatientDocId: TEST_USERS.patient1.patientDocId,
        })
      );
    });

    it('blocks patient self-approval, Receptionist approval, invalid transitions, and over-limit amounts on financialAssistanceApplications', async () => {
      const admin = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.admin.uid, {
          email: TEST_USERS.admin.email,
          email_verified: true,
        })
      );
      const acct = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.accountant.uid, {
          email: TEST_USERS.accountant.email,
          email_verified: true,
        })
      );
      const recep = staffCtx();
      const pat1 = patient1Ctx();

      const baseApp = {
        id: 'faa_b1_1',
        applicationNumber: 'FAA-2026-B101',
        patientId: TEST_USERS.patient1.patientDocId,
        patientUid: TEST_USERS.patient1.uid,
        programId: 'fap_90_1',
        branchId: 'branch-main',
        category: 'Senior Citizen Care',
        requestedAmountPaise: 200000,
        status: 'Submitted',
        submittedByUid: TEST_USERS.patient1.uid,
        approvedAmountPaise: 0,
        remainingApprovedAmountPaise: 0,
        utilizedAmountPaise: 0,
        updatedAt: '2026-12-27T10:00:00Z',
      };

      // Patient cannot create pre-approved or non-zero approvedAmountPaise
      await assertFails(
        setDoc(doc(pat1, 'financialAssistanceApplications', 'faa_b1_pat_bad'), {
          ...baseApp,
          id: 'faa_b1_pat_bad',
          status: 'Approved',
          approvedAmountPaise: 200000,
        })
      );
      await assertSucceeds(setDoc(doc(pat1, 'financialAssistanceApplications', 'faa_b1_1'), baseApp));

      // Patient cannot self-approve or edit amounts; can withdraw own unfinalized request
      await assertFails(
        updateDoc(doc(pat1, 'financialAssistanceApplications', 'faa_b1_1'), {
          status: 'Approved',
          approvedAmountPaise: 200000,
        })
      );
      // Receptionist cannot approve or alter approved amounts
      await assertFails(
        updateDoc(doc(recep, 'financialAssistanceApplications', 'faa_b1_1'), {
          status: 'Approved',
          approvedAmountPaise: 200000,
        })
      );
      // Accountant cannot approve above requestedAmountPaise or set amount on Rejected
      await assertFails(
        updateDoc(doc(acct, 'financialAssistanceApplications', 'faa_b1_1'), {
          status: 'Approved',
          approvedAmountPaise: 300000,
          remainingApprovedAmountPaise: 300000,
        })
      );
      await assertFails(
        updateDoc(doc(acct, 'financialAssistanceApplications', 'faa_b1_1'), {
          status: 'Rejected',
          approvedAmountPaise: 50000,
        })
      );
      // Admin cannot approve own submitted Draft
      await assertSucceeds(
        setDoc(doc(admin, 'financialAssistanceApplications', 'faa_b1_admin_self'), {
          ...baseApp,
          id: 'faa_b1_admin_self',
          status: 'Draft',
          submittedByUid: TEST_USERS.admin.uid,
        })
      );
      await assertFails(
        updateDoc(doc(admin, 'financialAssistanceApplications', 'faa_b1_admin_self'), {
          status: 'Approved',
          approvedAmountPaise: 100000,
        })
      );
      // Patient can withdraw own application
      await assertSucceeds(
        updateDoc(doc(pat1, 'financialAssistanceApplications', 'faa_b1_1'), {
          status: 'Withdrawn',
        })
      );
    });

    it('blocks patients and unauthorized staff from verifying patientInsuranceProfiles while preserving Doctor/submission flows', async () => {
      const doctor = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.doctor.uid, {
          email: TEST_USERS.doctor.email,
          email_verified: true,
        })
      );
      const acct = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.accountant.uid, {
          email: TEST_USERS.accountant.email,
          email_verified: true,
        })
      );
      const pat1 = patient1Ctx();

      const profile = {
        id: 'pip_b1_1',
        profileCode: 'PIP-2026-B101',
        patientId: TEST_USERS.patient1.patientDocId,
        patientUid: TEST_USERS.patient1.uid,
        branchId: 'branch-main',
        providerId: 'ins_prov_91',
        verificationStatus: 'Submitted',
        submittedByUid: TEST_USERS.patient1.uid,
        updatedAt: '2026-12-27T10:00:00Z',
      };

      // Patient cannot create pre-Verified profile
      await assertFails(
        setDoc(doc(pat1, 'patientInsuranceProfiles', 'pip_b1_bad'), {
          ...profile,
          id: 'pip_b1_bad',
          verificationStatus: 'Verified',
        })
      );
      await assertSucceeds(setDoc(doc(pat1, 'patientInsuranceProfiles', 'pip_b1_1'), profile));

      // Patient and Doctor cannot set Verified
      await assertFails(
        updateDoc(doc(pat1, 'patientInsuranceProfiles', 'pip_b1_1'), {
          verificationStatus: 'Verified',
        })
      );
      await assertFails(
        updateDoc(doc(doctor, 'patientInsuranceProfiles', 'pip_b1_1'), {
          verificationStatus: 'Verified',
        })
      );

      // Doctor CAN update clinical info while keeping verificationStatus unchanged
      await assertSucceeds(
        updateDoc(doc(doctor, 'patientInsuranceProfiles', 'pip_b1_1'), {
          clinicalNotes: 'Chronic cardiac coverage relevant',
        })
      );

      // Accountant CAN verify
      await assertSucceeds(
        updateDoc(doc(acct, 'patientInsuranceProfiles', 'pip_b1_1'), {
          verificationStatus: 'Verified',
          verifiedByUid: TEST_USERS.accountant.uid,
        })
      );
    });

    it('blocks spoofed bookingSource, cross-branch appointment reassignment, and patient schedule shrinking', async () => {
      await seedScheduledAppointment({
        appointmentId: 'apt-b1-sched',
        patientUid: TEST_USERS.patient1.uid,
        tokenNumber: 1,
      });

      const pat1 = patient1Ctx();
      const recep = staffCtx();
      const scheduleId = buildDoctorDayScheduleId(TEST_DOCTORS.sharma.id, DATE_A);

      // Patient cannot forge Reception bookingSource on create
      const counterId = buildQueueCounterId(TEST_DOCTORS.sharma.id, DATE_A);
      const spoofBatch = writeBatch(pat1);
      spoofBatch.update(doc(pat1, 'queueCounters', counterId), {
        nextSequence: 3,
        lastAppointmentId: 'apt-b1-spoof',
        updatedAt: '2026-12-27T10:05:00Z',
      });
      spoofBatch.set(doc(pat1, 'appointments', 'apt-b1-spoof'), {
        id: 'apt-b1-spoof',
        tokenNumber: 2,
        patientId: TEST_USERS.patient1.patientDocId,
        patientName: TEST_USERS.patient1.name,
        patientUid: TEST_USERS.patient1.uid,
        bookingSource: 'Reception',
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        date: DATE_A,
        time: TIME_1100,
        status: 'Scheduled',
        cancellationRequested: false,
      });
      await assertFails(spoofBatch.commit());

      // Staff cannot reassign a branch-main appointment into branch-north
      await assertFails(
        updateDoc(doc(recep, 'appointments', 'apt-b1-sched'), {
          branchId: 'branch-north',
        })
      );

      // Patient cannot shrink existing doctorDaySchedules.bookedIntervals
      await assertFails(
        updateDoc(doc(pat1, 'doctorDaySchedules', scheduleId), {
          bookedIntervals: [],
          lastAppointmentId: 'apt-b1-sched',
          updatedAt: '2026-12-27T10:10:00Z',
        })
      );
    });

    it('handles legacy doctorDaySchedules containing Cancelled intervals without weakening non-shrinking protection', async () => {
      const scheduleId = buildDoctorDayScheduleId(TEST_DOCTORS.sharma.id, DATE_A);
      const counterId = buildQueueCounterId(TEST_DOCTORS.sharma.id, DATE_A);
      const freedSlotId = buildAppointmentSlotId(TEST_DOCTORS.sharma.name, DATE_A, TIME_1100);

      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = asModularFirestore(ctx);
        await setDoc(doc(db, 'queueCounters', counterId), {
          id: counterId,
          doctorId: TEST_DOCTORS.sharma.id,
          doctorName: TEST_DOCTORS.sharma.name,
          date: DATE_A,
          nextSequence: 2,
          lastAppointmentId: 'apt-b1-active',
          updatedAt: '2026-12-27T09:00:00Z',
        });
        await setDoc(doc(db, 'doctorDaySchedules', scheduleId), {
          id: scheduleId,
          doctorId: TEST_DOCTORS.sharma.id,
          doctorName: TEST_DOCTORS.sharma.name,
          date: DATE_A,
          bookedIntervals: [
            { appointmentId: 'apt-b1-active', startMinutes: 600, endMinutes: 615, time: '10:00 AM', status: 'Booked' },
            { appointmentId: 'apt-b1-old-c1', startMinutes: 660, endMinutes: 675, time: TIME_1100, status: 'Cancelled' },
            { appointmentId: 'apt-b1-old-c2', startMinutes: 690, endMinutes: 705, time: '11:30 AM', status: 'Cancelled' },
          ],
          lastAppointmentId: 'apt-b1-active',
          updatedAt: '2026-12-27T09:00:00Z',
        });
      });

      const pat1 = patient1Ctx();

      // Stripping legacy Cancelled entries shrinks bookedIntervals (2 < 3) -> MUST FAIL
      const shrinkBatch = writeBatch(pat1);
      shrinkBatch.update(doc(pat1, 'queueCounters', counterId), {
        nextSequence: 3,
        lastAppointmentId: 'apt-b1-legacy-shrink',
        updatedAt: '2026-12-27T10:15:00Z',
      });
      shrinkBatch.update(doc(pat1, 'doctorDaySchedules', scheduleId), {
        date: DATE_A,
        bookedIntervals: [
          { appointmentId: 'apt-b1-active', startMinutes: 600, endMinutes: 615, time: '10:00 AM', status: 'Booked' },
          { appointmentId: 'apt-b1-legacy-shrink', startMinutes: 660, endMinutes: 675, time: TIME_1100, status: 'Booked' },
        ],
        lastAppointmentId: 'apt-b1-legacy-shrink',
        updatedAt: '2026-12-27T10:15:00Z',
      });
      shrinkBatch.set(doc(pat1, 'appointmentSlots', freedSlotId), {
        id: freedSlotId,
        doctorName: TEST_DOCTORS.sharma.name,
        date: DATE_A,
        time: TIME_1100,
        status: 'Booked',
        bookedByUid: TEST_USERS.patient1.uid,
        appointmentId: 'apt-b1-legacy-shrink',
        updatedAt: '2026-12-27T10:15:00Z',
      });
      shrinkBatch.set(doc(pat1, 'appointments', 'apt-b1-legacy-shrink'), {
        id: 'apt-b1-legacy-shrink',
        tokenNumber: 2,
        patientId: TEST_USERS.patient1.patientDocId,
        patientName: TEST_USERS.patient1.name,
        patientUid: TEST_USERS.patient1.uid,
        bookingSource: 'Patient Portal',
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        date: DATE_A,
        time: TIME_1100,
        status: 'Scheduled',
        cancellationRequested: false,
      });
      await assertFails(shrinkBatch.commit());

      // Preserving legacy Cancelled entries grows bookedIntervals (4 >= 3) -> SUCCEEDS
      const preserveBatch = writeBatch(pat1);
      preserveBatch.update(doc(pat1, 'queueCounters', counterId), {
        nextSequence: 3,
        lastAppointmentId: 'apt-b1-legacy-ok',
        updatedAt: '2026-12-27T10:16:00Z',
      });
      preserveBatch.update(doc(pat1, 'doctorDaySchedules', scheduleId), {
        date: DATE_A,
        bookedIntervals: [
          { appointmentId: 'apt-b1-active', startMinutes: 600, endMinutes: 615, time: '10:00 AM', status: 'Booked' },
          { appointmentId: 'apt-b1-old-c1', startMinutes: 660, endMinutes: 675, time: TIME_1100, status: 'Cancelled' },
          { appointmentId: 'apt-b1-old-c2', startMinutes: 690, endMinutes: 705, time: '11:30 AM', status: 'Cancelled' },
          { appointmentId: 'apt-b1-legacy-ok', startMinutes: 660, endMinutes: 675, time: TIME_1100, status: 'Booked' },
        ],
        lastAppointmentId: 'apt-b1-legacy-ok',
        updatedAt: '2026-12-27T10:16:00Z',
      });
      preserveBatch.set(doc(pat1, 'appointmentSlots', freedSlotId), {
        id: freedSlotId,
        doctorName: TEST_DOCTORS.sharma.name,
        date: DATE_A,
        time: TIME_1100,
        status: 'Booked',
        bookedByUid: TEST_USERS.patient1.uid,
        appointmentId: 'apt-b1-legacy-ok',
        updatedAt: '2026-12-27T10:16:00Z',
      });
      preserveBatch.set(doc(pat1, 'appointments', 'apt-b1-legacy-ok'), {
        id: 'apt-b1-legacy-ok',
        tokenNumber: 2,
        patientId: TEST_USERS.patient1.patientDocId,
        patientName: TEST_USERS.patient1.name,
        patientUid: TEST_USERS.patient1.uid,
        bookingSource: 'Patient Portal',
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        date: DATE_A,
        time: TIME_1100,
        status: 'Scheduled',
        cancellationRequested: false,
      });
      await assertSucceeds(preserveBatch.commit());
    });
  });

  describe('Z. Priority 1 Remediation: Patient Data Security & Strict Branch Isolation', () => {
    const adminCtx = () =>
      asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.admin.uid, {
          email: TEST_USERS.admin.email,
          email_verified: true,
        })
      );

    const doctorMainCtx = () =>
      asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.doctor.uid, {
          email: TEST_USERS.doctor.email,
          email_verified: true,
        })
      );

    const PAT_WEST_ID = 'pat-west-001';
    const PAT_NOBRANCH_ID = 'pat-nobranch-002';
    const PAT_ALLBRANCH_ID = 'pat-allbranch-003';

    beforeEach(async () => {
      // Seed test patients across branches and branch-less records with security rules disabled
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = asModularFirestore(ctx);
        // Cross-branch patient in branch-west
        await setDoc(doc(db, 'patients', PAT_WEST_ID), {
          id: PAT_WEST_ID,
          patientId: 'SC-2026-WEST-1',
          name: 'Sunita Sharma (West)',
          phone: '9876543299',
          age: 42,
          gender: 'Female',
          branchId: 'branch-west',
        });
        // Branch-less patient document (missing branchId)
        await setDoc(doc(db, 'patients', PAT_NOBRANCH_ID), {
          id: PAT_NOBRANCH_ID,
          patientId: 'SC-2026-NOB-1',
          name: 'Anonymous Branchless',
          phone: '9876543288',
          age: 38,
          gender: 'Male',
        });
        // Patient document with branchId: 'all'
        await setDoc(doc(db, 'patients', PAT_ALLBRANCH_ID), {
          id: PAT_ALLBRANCH_ID,
          patientId: 'SC-2026-ALL-1',
          name: 'Shared Global Patient',
          phone: '9876543277',
          age: 28,
          gender: 'Other',
          branchId: 'all',
        });
      });
    });

    it('1. Cross-branch patient get denial: non-admin staff cannot get patients from unauthorized branch', async () => {
      const doctor = doctorMainCtx(); // Doctor belongs to branch-main
      await assertFails(getDoc(doc(doctor, 'patients', PAT_WEST_ID)));
    });

    it('2. Cross-branch patient list denial: non-admin staff cannot list patients belonging to other branches or unfiltered', async () => {
      const doctor = doctorMainCtx(); // Doctor belongs to branch-main
      // Querying for unauthorized branch-west must be denied
      await assertFails(getDocs(query(collection(doctor, 'patients'), where('branchId', '==', 'branch-west'))));
      // Blanket query across all branches without branchId filter must be denied for non-admin staff
      await assertFails(getDocs(query(collection(doctor, 'patients'), limit(10))));
    });

    it('3. Branch-less patient document denial: non-admin staff cannot read patient documents with missing or all branchId', async () => {
      const doctor = doctorMainCtx();
      await assertFails(getDoc(doc(doctor, 'patients', PAT_NOBRANCH_ID)));
      await assertFails(getDoc(doc(doctor, 'patients', PAT_ALLBRANCH_ID)));
    });

    it('4. Authorized same-branch access: non-admin staff can get and list patients belonging to their own branch', async () => {
      const doctor = doctorMainCtx(); // Doctor belongs to branch-main
      // Get same-branch patient
      const snap = await assertSucceeds(getDoc(doc(doctor, 'patients', TEST_USERS.patient1.patientDocId)));
      expect(snap.exists()).toBe(true);

      // List same-branch patients
      const listSnap = await assertSucceeds(
        getDocs(query(collection(doctor, 'patients'), where('branchId', '==', 'branch-main'), limit(10)))
      );
      expect(listSnap.docs.length).toBeGreaterThanOrEqual(1);
    });

    it('5. Admin-authorized global access: admin can read cross-branch and branchless patients and list globally', async () => {
      const admin = adminCtx();
      // Admin gets cross-branch patient
      const westSnap = await assertSucceeds(getDoc(doc(admin, 'patients', PAT_WEST_ID)));
      expect(westSnap.exists()).toBe(true);

      // Admin gets branch-less patient
      const nobSnap = await assertSucceeds(getDoc(doc(admin, 'patients', PAT_NOBRANCH_ID)));
      expect(nobSnap.exists()).toBe(true);

      // Admin gets 'all' branch patient
      const allSnap = await assertSucceeds(getDoc(doc(admin, 'patients', PAT_ALLBRANCH_ID)));
      expect(allSnap.exists()).toBe(true);

      // Admin lists patients globally without branch constraint
      const globalSnap = await assertSucceeds(getDocs(query(collection(admin, 'patients'), limit(10))));
      expect(globalSnap.docs.length).toBeGreaterThanOrEqual(3);
    });

    it('6. Patient A cannot access Patient B records: portal patient accounts are strictly isolated to own linked document', async () => {
      const pat1 = patient1Ctx(); // linked to TEST_USERS.patient1.patientDocId ('pat-1')
      const pat2 = patient2Ctx(); // linked to TEST_USERS.patient2.patientDocId ('pat-2')

      // Patient 1 cannot get Patient 2's document
      await assertFails(getDoc(doc(pat1, 'patients', TEST_USERS.patient2.patientDocId)));
      // Patient 2 cannot get Patient 1's document
      await assertFails(getDoc(doc(pat2, 'patients', TEST_USERS.patient1.patientDocId)));

      // Patient 1 can get their own document
      const ownSnap = await assertSucceeds(getDoc(doc(pat1, 'patients', TEST_USERS.patient1.patientDocId)));
      expect(ownSnap.exists()).toBe(true);

      // Patients cannot list the patients collection
      await assertFails(getDocs(query(collection(pat1, 'patients'), limit(10))));
    });

    it('7. Multi-branch staff access: authorized branchIds succeed while unauthorized branch and unrestricted list fail', async () => {
      const PAT_EAST_ID = 'pat-east-004';
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = asModularFirestore(ctx);
        await setDoc(doc(db, 'patients', PAT_EAST_ID), {
          id: PAT_EAST_ID,
          patientId: 'SC-2026-EAST-1',
          name: 'Arjun Patel (East)',
          phone: '9876543215',
          age: 31,
          gender: 'Male',
          branchId: 'branch-east',
        });
      });

      const multiDoctor = asModularFirestore(
        testEnv.authenticatedContext(TEST_USERS.multiBranchDoctor.uid, {
          email: TEST_USERS.multiBranchDoctor.email,
          email_verified: true,
        })
      );

      // Authorized branches ('branch-main' and 'branch-east') succeed individually and via `in` query
      const eastSnap = await assertSucceeds(getDoc(doc(multiDoctor, 'patients', PAT_EAST_ID)));
      expect(eastSnap.exists()).toBe(true);
      const multiListSnap = await assertSucceeds(
        getDocs(
          query(
            collection(multiDoctor, 'patients'),
            where('branchId', 'in', ['branch-main', 'branch-east']),
            limit(20)
          )
        )
      );
      const returnedBranches = new Set(multiListSnap.docs.map((d) => d.data().branchId));
      expect(returnedBranches.has('branch-main')).toBe(true);
      expect(returnedBranches.has('branch-east')).toBe(true);
      expect(returnedBranches.has('branch-west')).toBe(false);

      // Unauthorized branch ('branch-west'), branch-less, and unrestricted list MUST fail
      await assertFails(getDoc(doc(multiDoctor, 'patients', PAT_WEST_ID)));
      await assertFails(
        getDocs(query(collection(multiDoctor, 'patients'), where('branchId', '==', 'branch-west')))
      );
      await assertFails(
        getDocs(
          query(
            collection(multiDoctor, 'patients'),
            where('branchId', 'in', ['branch-main', 'branch-west'])
          )
        )
      );
      await assertFails(getDoc(doc(multiDoctor, 'patients', PAT_NOBRANCH_ID)));
      await assertFails(getDoc(doc(multiDoctor, 'patients', PAT_ALLBRANCH_ID)));
      await assertFails(getDocs(query(collection(multiDoctor, 'patients'), limit(10))));
    });

    it('8. Named emulator database isolation: client targets TEST_DATABASE_ID and denies unauthorized access', async () => {
      const unauth = unauthCtx();
      assertDatabaseTargetsNamedId(unauth, TEST_DATABASE_ID);
      expect(getFirestoreDatabaseId(unauth)).toBe(TEST_DATABASE_ID);
      expect(getFirestoreDatabaseId(unauth)).not.toBe('(default)');

      // Unauthenticated reads and writes against the named emulator database MUST be denied by firestore.rules
      await assertFails(getDoc(doc(unauth, 'patients', TEST_USERS.patient1.patientDocId)));
      await assertFails(getDocs(query(collection(unauth, 'patients'), limit(10))));
      await assertFails(
        setDoc(doc(unauth, 'patients', 'pat-unauth-named-db'), {
          id: 'pat-unauth-named-db',
          patientId: 'SC-2026-UNAUTH',
          name: 'Unauthorized Write',
          branchId: 'branch-main',
        })
      );

      // Cross-branch staff read on clinicalReferrals using referringBranchId on the named database
      const doctorMain = doctorMainCtx();
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = asModularFirestore(ctx);
        await setDoc(doc(db, 'clinicalReferrals', 'ref-west-001'), {
          id: 'ref-west-001',
          patientId: PAT_WEST_ID,
          referringBranchId: 'branch-west',
          status: 'Draft',
        });
      });
      await assertFails(getDoc(doc(doctorMain, 'clinicalReferrals', 'ref-west-001')));
      await assertFails(
        getDocs(
          query(
            collection(doctorMain, 'clinicalReferrals'),
            where('referringBranchId', '==', 'branch-west')
          )
        )
      );
    });
  });
});






