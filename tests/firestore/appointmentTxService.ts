import { doc, Firestore, runTransaction } from 'firebase/firestore';
import {
  buildDoctorDayScheduleId,
  buildQueueCounterId,
  getAppointmentCoveredSlots,
  normalizeAppointmentTime,
  parseTimeToMinutes,
  planAppointmentReschedule,
} from '../../src/lib/patientPortal';
import type {
  Appointment,
  AppointmentSlotRecord,
  DoctorDayScheduleInterval,
} from '../../src/types/clinic';

export interface TxBookParams {
  id?: string;
  patientId: string;
  patientName: string;
  patientPhone: string;
  patientUid?: string;
  bookingSource?: Appointment['bookingSource'];
  doctorId: string;
  doctorName: string;
  department: string;
  date: string;
  time: string;
  durationMinutes?: number;
  stepMinutes?: number;
  fee?: number;
  idempotencyKey?: string;
}

function omitUndefined<T extends Record<string, any>>(obj: T): T {
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) clean[k] = v;
  }
  return clean as T;
}

function sanitizeDocId(raw: string, prefix: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const withPrefix = clean.startsWith(prefix) ? clean : `${prefix}${clean}`;
  return withPrefix.slice(0, 120);
}

/**
 * Executes the exact Firestore atomic booking transaction used in DataContext.tsx
 * against an active Firestore / Emulator instance.
 */
export async function txBookAppointment(
  db: Firestore,
  params: TxBookParams
): Promise<Appointment> {
  const normalizedTime = normalizeAppointmentTime(params.time);
  const startMins = normalizedTime ? parseTimeToMinutes(normalizedTime) : null;
  if (!normalizedTime || startMins === null) {
    throw new Error('Invalid appointment time');
  }

  const duration = Math.max(5, params.durationMinutes || 15);
  const step = Math.max(5, params.stepMinutes || 15);
  const endMins = Math.min(1440, startMins + duration);
  const coveredSlots = getAppointmentCoveredSlots(
    params.doctorName,
    params.date,
    normalizedTime,
    duration,
    step
  );
  const recordId =
    params.id ||
    (params.idempotencyKey
      ? sanitizeDocId(params.idempotencyKey, 'apt-')
      : `apt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);

  const slotRefs = coveredSlots.map((s) => doc(db, 'appointmentSlots', s.slotId));
  const counterId = buildQueueCounterId(params.doctorId || params.doctorName, params.date);
  const queueCounterRef = doc(db, 'queueCounters', counterId);
  const scheduleId = buildDoctorDayScheduleId(params.doctorId || params.doctorName, params.date);
  const scheduleRef = doc(db, 'doctorDaySchedules', scheduleId);
  const aptRef = doc(db, 'appointments', recordId);
  const nowIso = new Date().toISOString();

  let committedApt: Appointment | null = null;

  await runTransaction(db, async (transaction) => {
    committedApt = null;

    // 1. ALL READS FIRST
    const aptSnap = await transaction.get(aptRef);
    if (aptSnap.exists()) {
      const existing = aptSnap.data() as Appointment;
      const isSameRequest = Boolean(
        (params.idempotencyKey && existing.idempotencyKey === params.idempotencyKey) ||
          (existing.patientId === params.patientId &&
            existing.doctorName === params.doctorName &&
            existing.date === params.date &&
            (normalizeAppointmentTime(existing.time) || existing.time) === normalizedTime)
      );
      if (isSameRequest) {
        committedApt = existing;
        return; // Idempotent retry: zero counter increment, zero writes
      }
      throw new Error(`Appointment record ID ${recordId} already exists for a different request.`);
    }

    const scheduleSnap = await transaction.get(scheduleRef);
    const slotSnaps = await Promise.all(slotRefs.map((r) => transaction.get(r)));
    const counterSnap = await transaction.get(queueCounterRef);

    // 2. VALIDATIONS
    const existingIntervals: DoctorDayScheduleInterval[] = scheduleSnap.exists()
      ? ((scheduleSnap.data()?.bookedIntervals || []) as DoctorDayScheduleInterval[]).filter(
          (iv) => iv.status === 'Booked' && iv.appointmentId !== recordId
        )
      : [];

    const overlap = existingIntervals.find(
      (iv) => Math.max(startMins, iv.startMinutes) < Math.min(endMins, iv.endMinutes)
    );
    if (overlap) {
      throw new Error(
        `${params.doctorName} already has a confirmed appointment (${overlap.time}) overlapping with ${normalizedTime} on ${params.date}.`
      );
    }

    for (const sSnap of slotSnaps) {
      if (sSnap.exists()) {
        const sData = sSnap.data() as AppointmentSlotRecord;
        if (sData?.status === 'Booked' && sData?.appointmentId !== recordId) {
          throw new Error(
            `${params.doctorName} already has a confirmed appointment covering ${normalizedTime} on ${params.date}.`
          );
        }
      }
    }

    const nextSeq = counterSnap.exists()
      ? Math.max(1, Number(counterSnap.data()?.nextSequence) || 1)
      : 1;

    // 3. ALL WRITES AFTER ALL READS
    transaction.set(
      queueCounterRef,
      omitUndefined({
        id: counterId,
        doctorId: params.doctorId,
        doctorName: params.doctorName,
        date: params.date,
        nextSequence: nextSeq + 1,
        lastAppointmentId: recordId,
        updatedAt: nowIso,
      })
    );

    transaction.set(
      scheduleRef,
      omitUndefined({
        id: scheduleId,
        doctorId: params.doctorId,
        doctorName: params.doctorName,
        date: params.date,
        bookedIntervals: [
          ...existingIntervals,
          {
            appointmentId: recordId,
            startMinutes: startMins,
            endMinutes: endMins,
            time: normalizedTime,
            status: 'Booked' as const,
          },
        ],
        lastAppointmentId: recordId,
        updatedAt: nowIso,
      })
    );

    coveredSlots.forEach((slotObj, idx) => {
      transaction.set(
        slotRefs[idx],
        omitUndefined({
          id: slotObj.slotId,
          doctorId: params.doctorId,
          doctorName: params.doctorName,
          date: params.date,
          time: slotObj.time,
          status: 'Booked' as const,
          bookedByUid: params.patientUid,
          appointmentId: recordId,
          updatedAt: nowIso,
        })
      );
    });

    const aptPayload: Appointment = omitUndefined({
      id: recordId,
      tokenNumber: nextSeq,
      patientId: params.patientId,
      patientName: params.patientName,
      patientPhone: params.patientPhone,
      patientUid: params.patientUid,
      bookingSource: params.bookingSource || 'Reception',
      doctorId: params.doctorId,
      doctorName: params.doctorName,
      department: params.department,
      date: params.date,
      time: normalizedTime,
      type: 'Consultation',
      status: 'Scheduled',
      symptoms: 'Clinic checkup',
      fee: params.fee ?? 500,
      branchId: 'branch-main',
      durationMinutes: duration,
      idempotencyKey: params.idempotencyKey,
      ...(params.bookingSource === 'Patient Portal' ? { cancellationRequested: false } : {}),
    });

    transaction.set(aptRef, aptPayload);
    committedApt = aptPayload;
  });

  if (!committedApt) {
    throw new Error('Transaction completed without committed appointment');
  }
  return committedApt;
}

export async function txCancelAppointment(
  db: Firestore,
  appointmentId: string,
  stepMinutes: number = 15
): Promise<void> {
  const aptRef = doc(db, 'appointments', appointmentId);
  const nowIso = new Date().toISOString();

  await runTransaction(db, async (transaction) => {
    const aptSnap = await transaction.get(aptRef);
    if (!aptSnap.exists()) {
      throw new Error('Appointment not found');
    }
    const currentData = aptSnap.data() as Appointment;
    if (currentData.status === 'Cancelled') return;
    if (currentData.status === 'Completed') {
      throw new Error('Completed appointments cannot be cancelled');
    }

    const duration = Math.max(5, Number(currentData.durationMinutes) || stepMinutes);
    const coveredSlots = getAppointmentCoveredSlots(
      currentData.doctorName,
      currentData.date,
      currentData.time,
      duration,
      stepMinutes
    );
    const scheduleId = buildDoctorDayScheduleId(
      currentData.doctorId || currentData.doctorName,
      currentData.date
    );
    const scheduleRef = doc(db, 'doctorDaySchedules', scheduleId);
    const scheduleSnap = await transaction.get(scheduleRef);
    const slotSnaps = await Promise.all(
      coveredSlots.map((s) => transaction.get(doc(db, 'appointmentSlots', s.slotId)))
    );

    transaction.update(aptRef, { status: 'Cancelled', cancellationRequested: false });

    for (const sSnap of slotSnaps) {
      if (!sSnap.exists()) continue;
      const sData = sSnap.data() as AppointmentSlotRecord;
      if (sData.status === 'Booked' && sData.appointmentId === appointmentId) {
        transaction.set(
          sSnap.ref,
          omitUndefined({
            id: sSnap.id,
            doctorId: currentData.doctorId,
            doctorName: currentData.doctorName,
            date: currentData.date,
            time: sData.time || currentData.time,
            status: 'Cancelled' as const,
            appointmentId: '',
            updatedAt: nowIso,
          })
        );
      }
    }

    if (scheduleSnap.exists()) {
      const remaining = ((scheduleSnap.data()?.bookedIntervals ||
        []) as DoctorDayScheduleInterval[]).filter(
        (iv) => iv.appointmentId !== appointmentId && iv.status === 'Booked'
      );
      transaction.set(
        scheduleRef,
        omitUndefined({
          id: scheduleRef.id,
          doctorId: currentData.doctorId,
          doctorName: currentData.doctorName,
          date: currentData.date,
          bookedIntervals: remaining,
          lastAppointmentId: appointmentId,
          updatedAt: nowIso,
        })
      );
    }
  });
}

export async function txRescheduleAppointment(
  db: Firestore,
  params: {
    appointmentId: string;
    newDate: string;
    newTime: string;
    newDoctorName?: string;
    newDoctorId?: string;
    newDepartment?: string;
    oldStepMinutes?: number;
    targetStepMinutes?: number;
    rescheduleKey?: string;
  }
): Promise<Appointment> {
  const aptRef = doc(db, 'appointments', params.appointmentId);
  const nowIso = new Date().toISOString();
  let updatedApt: Appointment | null = null;

  await runTransaction(db, async (transaction) => {
    updatedApt = null;

    const aptSnap = await transaction.get(aptRef);
    if (!aptSnap.exists()) {
      throw new Error('Appointment not found');
    }
    const currentData = aptSnap.data() as Appointment;

    const destName = (params.newDoctorName || currentData.doctorName).trim();
    const isSwitchingByName =
      destName.toLowerCase() !== currentData.doctorName.trim().toLowerCase();
    const destDoctorId = isSwitchingByName
      ? params.newDoctorId
      : (params.newDoctorId ?? currentData.doctorId);

    const basePlan = planAppointmentReschedule({
      currentAppointment: currentData,
      targetDoctorName: destName,
      targetDoctorId: destDoctorId,
      targetDepartment: params.newDepartment,
      oldStableDoctorKey: currentData.doctorId || currentData.doctorName,
      targetStableDoctorKey: destDoctorId || destName,
      oldStepMinutes: params.oldStepMinutes || 15,
      targetStepMinutes: params.targetStepMinutes || 15,
      newDate: params.newDate,
      newTime: params.newTime,
      rescheduleKey: params.rescheduleKey,
    });

    if (basePlan.isAlreadyApplied) {
      updatedApt = currentData;
      return;
    }

    const slotsToReleaseRefs = basePlan.slotsToRelease.map((s) =>
      doc(db, 'appointmentSlots', s.slotId)
    );
    const newSlotRefs = basePlan.newSlots.map((s) => doc(db, 'appointmentSlots', s.slotId));
    const oldScheduleRef = doc(db, 'doctorDaySchedules', basePlan.oldScheduleId);
    const newScheduleRef = doc(db, 'doctorDaySchedules', basePlan.newScheduleId);
    const counterRef = doc(db, 'queueCounters', basePlan.destinationCounterId);

    const oldScheduleSnap = await transaction.get(oldScheduleRef);
    const newScheduleSnap =
      basePlan.oldScheduleId === basePlan.newScheduleId
        ? oldScheduleSnap
        : await transaction.get(newScheduleRef);
    const releaseSlotSnaps = await Promise.all(slotsToReleaseRefs.map((r) => transaction.get(r)));
    const newSlotSnaps = await Promise.all(newSlotRefs.map((r) => transaction.get(r)));
    const counterSnap = basePlan.requiresNewToken ? await transaction.get(counterRef) : null;

    const newDayIntervals: DoctorDayScheduleInterval[] = newScheduleSnap.exists()
      ? ((newScheduleSnap.data()?.bookedIntervals || []) as DoctorDayScheduleInterval[]).filter(
          (iv) => iv.status === 'Booked' && iv.appointmentId !== params.appointmentId
        )
      : [];

    const overlapping = newDayIntervals.find(
      (iv) =>
        Math.max(basePlan.newStartMinutes, iv.startMinutes) <
        Math.min(basePlan.newEndMinutes, iv.endMinutes)
    );
    if (overlapping) {
      throw new Error(
        `${basePlan.destCanonicalDoctorName} already has a confirmed appointment (${overlapping.time}) overlapping with ${basePlan.newTimeNormalized} on ${params.newDate}.`
      );
    }

    for (const sSnap of newSlotSnaps) {
      if (sSnap.exists()) {
        const sData = sSnap.data() as AppointmentSlotRecord;
        if (sData.status === 'Booked' && sData.appointmentId !== params.appointmentId) {
          throw new Error(
            `${basePlan.destCanonicalDoctorName} already has a confirmed slot at ${basePlan.newTimeNormalized} on ${params.newDate}.`
          );
        }
      }
    }

    const finalPlan = planAppointmentReschedule({
      currentAppointment: currentData,
      targetDoctorName: destName,
      targetDoctorId: destDoctorId,
      targetDepartment: params.newDepartment,
      oldStableDoctorKey: currentData.doctorId || currentData.doctorName,
      targetStableDoctorKey: destDoctorId || destName,
      oldStepMinutes: params.oldStepMinutes || 15,
      targetStepMinutes: params.targetStepMinutes || 15,
      newDate: params.newDate,
      newTime: params.newTime,
      destinationCounterNextSequence:
        counterSnap && counterSnap.exists()
          ? Number(counterSnap.data()?.nextSequence)
          : undefined,
      rescheduleKey: params.rescheduleKey,
    });

    if (finalPlan.requiresNewToken && finalPlan.nextDestinationCounterSequence !== null) {
      transaction.set(
        counterRef,
        omitUndefined({
          id: finalPlan.destinationCounterId,
          doctorId: destDoctorId,
          doctorName: finalPlan.destCanonicalDoctorName,
          date: params.newDate,
          nextSequence: finalPlan.nextDestinationCounterSequence,
          lastAppointmentId: params.appointmentId,
          updatedAt: nowIso,
        })
      );
    }

    for (const oSnap of releaseSlotSnaps) {
      if (!oSnap.exists()) continue;
      const oData = oSnap.data() as AppointmentSlotRecord;
      if (oData.status === 'Booked' && oData.appointmentId === params.appointmentId) {
        transaction.set(
          oSnap.ref,
          omitUndefined({
            id: oSnap.id,
            doctorId: oData.doctorId ?? currentData.doctorId,
            doctorName: currentData.doctorName,
            date: currentData.date,
            time: oData.time || finalPlan.oldTimeNormalized,
            status: 'Cancelled' as const,
            appointmentId: '',
            updatedAt: nowIso,
          })
        );
      }
    }

    finalPlan.newSlots.forEach((slotObj, idx) => {
      transaction.set(
        newSlotRefs[idx],
        omitUndefined({
          id: slotObj.slotId,
          doctorId: destDoctorId,
          doctorName: finalPlan.destCanonicalDoctorName,
          date: params.newDate,
          time: slotObj.time,
          status: 'Booked' as const,
          appointmentId: params.appointmentId,
          updatedAt: nowIso,
        })
      );
    });

    if (finalPlan.oldScheduleId !== finalPlan.newScheduleId && oldScheduleSnap.exists()) {
      const oldIntervals = ((oldScheduleSnap.data()?.bookedIntervals ||
        []) as DoctorDayScheduleInterval[]).filter(
        (iv) => iv.status === 'Booked' && iv.appointmentId !== params.appointmentId
      );
      transaction.set(
        oldScheduleRef,
        omitUndefined({
          id: finalPlan.oldScheduleId,
          doctorId: currentData.doctorId,
          doctorName: currentData.doctorName,
          date: currentData.date,
          bookedIntervals: oldIntervals,
          lastAppointmentId: params.appointmentId,
          updatedAt: nowIso,
        })
      );
    }

    transaction.set(
      newScheduleRef,
      omitUndefined({
        id: finalPlan.newScheduleId,
        doctorId: destDoctorId,
        doctorName: finalPlan.destCanonicalDoctorName,
        date: params.newDate,
        bookedIntervals: [
          ...newDayIntervals,
          {
            appointmentId: params.appointmentId,
            startMinutes: finalPlan.newStartMinutes,
            endMinutes: finalPlan.newEndMinutes,
            time: finalPlan.newTimeNormalized,
            status: 'Booked' as const,
          },
        ],
        lastAppointmentId: params.appointmentId,
        updatedAt: nowIso,
      })
    );

    const aptPatch = omitUndefined({
      date: params.newDate,
      time: finalPlan.newTimeNormalized,
      tokenNumber: finalPlan.assignedToken,
      durationMinutes: finalPlan.durationMinutes,
      rescheduledAt: nowIso,
      ...(params.rescheduleKey ? { rescheduleKey: params.rescheduleKey } : {}),
      ...(finalPlan.isDoctorChanged
        ? {
            doctorName: finalPlan.destCanonicalDoctorName,
            department: finalPlan.destDepartment,
            ...(destDoctorId ? { doctorId: destDoctorId } : {}),
          }
        : {}),
    });
    transaction.update(aptRef, aptPatch);

    updatedApt = omitUndefined({
      ...currentData,
      ...aptPatch,
    });
  });

  if (!updatedApt) {
    throw new Error('Reschedule transaction failed without output');
  }
  return updatedApt;
}
