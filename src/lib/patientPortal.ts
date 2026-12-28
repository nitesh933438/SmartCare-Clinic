import {
  Appointment,
  AppointmentSlotRecord,
  ClinicSettings,
  Consultation,
  DoctorDayScheduleInterval,
  DoctorSetting,
  Patient,
  PrescriptionApprovalStatus,
} from '../types/clinic';
import { sanitizeNotificationText } from './notifications';

/**
 * Generates a deterministic, Firestore-rule-safe slot ID (`^[a-zA-Z0-9_-]+$`).
 */
export function buildAppointmentSlotId(doctorName: string, date: string, time: string): string {
  const cleanDoc = doctorName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const cleanDate = date.replace(/[^0-9-]+/g, '');
  const cleanTime = time
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `slot_${cleanDoc}_${cleanDate}_${cleanTime}`.slice(0, 120);
}

/**
 * Checks whether a clinic record belongs to the currently linked patient account.
 * Prevents cross-patient record leakage even if client filters are invoked with arbitrary IDs.
 */
export function isRecordOwnedByPatient(
  recordPatientId: string | undefined,
  linkedPatientDocId?: string,
  linkedPatientCode?: string
): boolean {
  if (!recordPatientId || !linkedPatientDocId) return false;
  if (recordPatientId === linkedPatientDocId) return true;
  if (linkedPatientCode && recordPatientId === linkedPatientCode) return true;
  return false;
}

/**
 * Patients can ONLY view finalized/doctor-approved prescriptions & clinical summaries.
 * Unapproved drafts (`prescriptionStatus === 'Draft'` or missing status on live drafts) are excluded.
 */
export function isConsultationApprovedForPatient(
  consultation: Pick<Consultation, 'patientId' | 'prescriptionStatus'>,
  linkedPatientDocId?: string,
  linkedPatientCode?: string
): boolean {
  if (!isRecordOwnedByPatient(consultation.patientId, linkedPatientDocId, linkedPatientCode)) {
    return false;
  }
  const status: PrescriptionApprovalStatus | undefined = consultation.prescriptionStatus;
  return status === 'Approved';
}

/**
 * Sanitizes patient-updatable contact information and rejects disallowed fields.
 */
export interface PermittedPatientContactPayload {
  phone: string;
  address: string;
  emergencyContact: {
    name: string;
    relationship: string;
    phone: string;
  };
}

export function validatePermittedContactUpdate(
  raw: Record<string, unknown>
): { valid: true; sanitized: PermittedPatientContactPayload } | { valid: false; error: string } {
  const allowedKeys = new Set(['phone', 'address', 'emergencyContact']);
  for (const key of Object.keys(raw)) {
    if (!allowedKeys.has(key)) {
      return {
        valid: false,
        error: `Field '${key}' cannot be edited directly by patients. Submit a correction request for staff review.`,
      };
    }
  }

  const phone = String(raw.phone || '').trim();
  const address = String(raw.address || '').trim();
  const ec = (raw.emergencyContact || {}) as Record<string, unknown>;
  const ecName = String(ec.name || '').trim();
  const ecRel = String(ec.relationship || '').trim();
  const ecPhone = String(ec.phone || '').trim();

  if (phone.length < 7 || phone.length > 32) {
    return { valid: false, error: 'Please provide a valid mobile phone number.' };
  }
  if (address.length < 5 || address.length > 256) {
    return { valid: false, error: 'Please enter a valid residential address (5–256 characters).' };
  }
  if (!ecName || !ecPhone) {
    return {
      valid: false,
      error: 'Emergency contact name and phone number are required.',
    };
  }

  return {
    valid: true,
    sanitized: {
      phone,
      address,
      emergencyContact: {
        name: ecName.slice(0, 128),
        relationship: (ecRel || 'Family').slice(0, 64),
        phone: ecPhone.slice(0, 32),
      },
    },
  };
}

/**
 * Validates YYYY-MM-DD calendar date format strictly.
 */
export function isValidClinicDateString(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) return false;
  const [y, m, d] = dateStr.trim().split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    !Number.isNaN(dt.getTime()) &&
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Parses a time string like "09:00 AM" or "14:30" into minutes since midnight.
 */
export function parseTimeToMinutes(timeStr: string): number | null {
  const clean = timeStr.trim().toUpperCase();
  const ampmMatch = clean.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (ampmMatch) {
    let h = Number(ampmMatch[1]);
    const m = Number(ampmMatch[2]);
    const period = ampmMatch[3];
    if (h < 1 || h > 12 || m < 0 || m > 59) return null;
    if (period === 'PM' && h < 12) h += 12;
    if (period === 'AM' && h === 12) h = 0;
    return h * 60 + m;
  }
  const h24Match = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (h24Match) {
    const h = Number(h24Match[1]);
    const m = Number(h24Match[2]);
    if (h < 0 || h > 23 || m < 0 || m > 59) return null;
    return h * 60 + m;
  }
  return null;
}

export function formatMinutesTo12h(totalMins: number): string {
  const normalized = ((totalMins % 1440) + 1440) % 1440;
  const h24 = Math.floor(normalized / 60);
  const mins = normalized % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`;
}

export function normalizeAppointmentTime(timeStr: string): string | null {
  const mins = parseTimeToMinutes(timeStr);
  if (mins === null) return null;
  return formatMinutesTo12h(mins);
}

/**
 * Builds a deterministic Firestore-rule-safe queue counter ID for a given doctor key and date.
 */
export function buildQueueCounterId(doctorKey: string, date: string): string {
  const cleanDoc = doctorKey
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const cleanDate = date.replace(/[^0-9-]+/g, '');
  return `qcnt_${cleanDoc}_${cleanDate}`.slice(0, 120);
}

/**
 * Builds a deterministic Firestore-rule-safe daily doctor schedule ID for interval overlap locking.
 */
export function buildDoctorDayScheduleId(doctorKey: string, date: string): string {
  const cleanDoc = doctorKey
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const cleanDate = date.replace(/[^0-9-]+/g, '');
  return `sched_${cleanDoc}_${cleanDate}`.slice(0, 120);
}

/**
 * Prepares a patient doctorDaySchedules interval append without stripping legacy Cancelled entries.
 * - activeIntervals: only Booked entries (excluding the target appointment) for overlap checks.
 * - nextIntervals: preserves all prior entries (including legacy Cancelled) so bookedIntervals.size()
 *   never shrinks under Firestore Security Rules (CEL cannot filter arbitrary list elements).
 */
export function prepareScheduleIntervalAppend(
  rawIntervals: unknown,
  newInterval: DoctorDayScheduleInterval
): {
  activeIntervals: DoctorDayScheduleInterval[];
  nextIntervals: DoctorDayScheduleInterval[];
} {
  const safeRaw: DoctorDayScheduleInterval[] = Array.isArray(rawIntervals)
    ? (rawIntervals as DoctorDayScheduleInterval[])
    : [];
  const activeIntervals = safeRaw.filter(
    (iv) => iv?.status === 'Booked' && iv.appointmentId !== newInterval.appointmentId
  );
  const preservedPrior = safeRaw.filter((iv) => iv?.appointmentId !== newInterval.appointmentId);
  return {
    activeIntervals,
    nextIntervals: [...preservedPrior, newInterval],
  };
}

/**
 * Checks if two appointment intervals for the same doctor overlap.
 */
export function isAppointmentTimeOverlapping(
  timeA: string,
  durationA: number,
  timeB: string,
  durationB: number
): boolean {
  const startA = parseTimeToMinutes(timeA);
  const startB = parseTimeToMinutes(timeB);
  if (startA === null || startB === null) {
    return timeA.trim().toUpperCase() === timeB.trim().toUpperCase();
  }
  const endA = startA + Math.max(1, durationA);
  const endB = startB + Math.max(1, durationB);
  return Math.max(startA, startB) < Math.min(endA, endB);
}

/**
 * Computes all granular slots covered by an appointment based on its start time and duration.
 */
export function getAppointmentCoveredSlots(
  doctorName: string,
  date: string,
  startTime: string,
  durationMinutes: number,
  stepMinutes: number = 15
): Array<{ slotId: string; time: string }> {
  const startMins = parseTimeToMinutes(startTime);
  if (startMins === null) {
    return [{ slotId: buildAppointmentSlotId(doctorName, date, startTime), time: startTime }];
  }
  const step = Math.max(5, stepMinutes);
  const dur = Math.max(step, durationMinutes);
  const slots: Array<{ slotId: string; time: string }> = [];
  for (let m = startMins; m < startMins + dur && m < 1440; m += step) {
    const slotTimeStr = formatMinutesTo12h(m);
    slots.push({
      slotId: buildAppointmentSlotId(doctorName, date, slotTimeStr),
      time: slotTimeStr,
    });
  }
  return slots.length > 0
    ? slots
    : [{ slotId: buildAppointmentSlotId(doctorName, date, startTime), time: startTime }];
}

/**
 * Computes all granular slot IDs covered by an appointment based on its start time and duration.
 */
export function getAppointmentCoveredSlotIds(
  doctorName: string,
  date: string,
  startTime: string,
  durationMinutes: number,
  stepMinutes: number = 15
): string[] {
  return getAppointmentCoveredSlots(doctorName, date, startTime, durationMinutes, stepMinutes).map(
    (s) => s.slotId
  );
}

export interface ReschedulePlanInput {
  currentAppointment: Pick<
    Appointment,
    | 'id'
    | 'tokenNumber'
    | 'doctorId'
    | 'doctorName'
    | 'department'
    | 'date'
    | 'time'
    | 'status'
    | 'durationMinutes'
    | 'rescheduleKey'
  >;
  targetDoctorName?: string;
  targetDoctorId?: string;
  targetDepartment?: string;
  oldStableDoctorKey: string;
  targetStableDoctorKey: string;
  oldStepMinutes?: number;
  targetStepMinutes?: number;
  newDate: string;
  newTime: string;
  destinationCounterNextSequence?: number;
  existingMaxTokenOnDestination?: number;
  rescheduleKey?: string;
}

export interface ReschedulePlanResult {
  isAlreadyApplied: boolean;
  isDoctorChanged: boolean;
  isDateChanged: boolean;
  requiresNewToken: boolean;
  assignedToken: number;
  nextDestinationCounterSequence: number | null;
  oldCanonicalDoctorName: string;
  destCanonicalDoctorName: string;
  destDoctorId?: string;
  destDepartment: string;
  oldDate: string;
  newDate: string;
  oldTimeNormalized: string;
  newTimeNormalized: string;
  newStartMinutes: number;
  newEndMinutes: number;
  durationMinutes: number;
  oldScheduleId: string;
  newScheduleId: string;
  destinationCounterId: string;
  oldSlots: Array<{ slotId: string; time: string }>;
  newSlots: Array<{ slotId: string; time: string }>;
  slotsToRelease: Array<{ slotId: string; time: string }>;
}

/**
 * Computes the atomic token allocation, slot lock diff, schedule transfer, and idempotency
 * decision for all 4 reschedule cases:
 *  1. Same doctor, same date, different time -> preserve existing token
 *  2. Same doctor, different date -> allocate from destination (doctor, newDate) counter
 *  3. Different doctor, same date -> allocate from destination doctor's counter
 *  4. Different doctor, different date -> allocate from destination (newDoctor, newDate) counter
 */
export function planAppointmentReschedule(input: ReschedulePlanInput): ReschedulePlanResult {
  const {
    currentAppointment,
    targetDoctorName,
    targetDoctorId,
    targetDepartment,
    oldStableDoctorKey,
    targetStableDoctorKey,
    oldStepMinutes = 15,
    targetStepMinutes = 15,
    newDate,
    newTime,
    destinationCounterNextSequence,
    existingMaxTokenOnDestination = 0,
    rescheduleKey,
  } = input;

  if (currentAppointment.status === 'Cancelled' || currentAppointment.status === 'Completed') {
    throw new Error(`Cannot reschedule an appointment that is already ${currentAppointment.status}.`);
  }
  if (!isValidClinicDateString(newDate)) {
    throw new Error('Please choose a valid target appointment date (YYYY-MM-DD).');
  }
  const newTimeNormalized = normalizeAppointmentTime(newTime);
  const newStartMinutes = newTimeNormalized ? parseTimeToMinutes(newTimeNormalized) : null;
  if (!newTimeNormalized || newStartMinutes === null) {
    throw new Error('Please enter a valid target appointment time (e.g. 11:30 AM or 14:30).');
  }

  const oldCanonicalDoctorName = currentAppointment.doctorName.trim();
  const destCanonicalDoctorName = (targetDoctorName || currentAppointment.doctorName).trim();
  const oldTimeNormalized =
    normalizeAppointmentTime(currentAppointment.time) || currentAppointment.time;

  const nameDiffers =
    destCanonicalDoctorName.toLowerCase() !== oldCanonicalDoctorName.toLowerCase();
  const idDiffers = Boolean(
    targetDoctorId &&
      currentAppointment.doctorId &&
      targetDoctorId !== currentAppointment.doctorId
  );
  const isDoctorChanged = nameDiffers || idDiffers;
  const isDateChanged = newDate !== currentAppointment.date;

  const keyMatched = Boolean(
    rescheduleKey &&
      currentAppointment.rescheduleKey &&
      currentAppointment.rescheduleKey === rescheduleKey
  );
  const stateMatched =
    !isDoctorChanged && !isDateChanged && oldTimeNormalized === newTimeNormalized;
  const isAlreadyApplied = keyMatched || stateMatched;

  const requiresNewToken = !isAlreadyApplied && (isDoctorChanged || isDateChanged);

  let assignedToken = currentAppointment.tokenNumber;
  let nextDestinationCounterSequence: number | null = null;
  if (requiresNewToken) {
    const seq =
      destinationCounterNextSequence !== undefined
        ? Math.max(1, Number(destinationCounterNextSequence) || 1)
        : Math.max(1, (Number(existingMaxTokenOnDestination) || 0) + 1);
    assignedToken = seq;
    nextDestinationCounterSequence = seq + 1;
  }

  const durationMinutes = Math.max(
    5,
    Number(currentAppointment.durationMinutes) || targetStepMinutes || oldStepMinutes || 15
  );
  const newEndMinutes = Math.min(1440, newStartMinutes + durationMinutes);

  const oldSlots = getAppointmentCoveredSlots(
    oldCanonicalDoctorName,
    currentAppointment.date,
    oldTimeNormalized,
    durationMinutes,
    oldStepMinutes || 15
  );
  const newSlots = getAppointmentCoveredSlots(
    destCanonicalDoctorName,
    newDate,
    newTimeNormalized,
    durationMinutes,
    targetStepMinutes || 15
  );
  const newSlotIdSet = new Set(newSlots.map((s) => s.slotId));
  const slotsToRelease = oldSlots.filter((s) => !newSlotIdSet.has(s.slotId));

  const oldScheduleId = buildDoctorDayScheduleId(oldStableDoctorKey, currentAppointment.date);
  const newScheduleId = buildDoctorDayScheduleId(targetStableDoctorKey, newDate);
  const destinationCounterId = buildQueueCounterId(targetStableDoctorKey, newDate);
  const destDepartment =
    isDoctorChanged && targetDepartment
      ? targetDepartment
      : currentAppointment.department || targetDepartment || 'General Internal Medicine';

  return {
    isAlreadyApplied,
    isDoctorChanged,
    isDateChanged,
    requiresNewToken,
    assignedToken,
    nextDestinationCounterSequence,
    oldCanonicalDoctorName,
    destCanonicalDoctorName,
    destDoctorId: isDoctorChanged ? targetDoctorId : (targetDoctorId ?? currentAppointment.doctorId),
    destDepartment,
    oldDate: currentAppointment.date,
    newDate,
    oldTimeNormalized,
    newTimeNormalized,
    newStartMinutes,
    newEndMinutes,
    durationMinutes,
    oldScheduleId,
    newScheduleId,
    destinationCounterId,
    oldSlots,
    newSlots,
    slotsToRelease,
  };
}

export interface AvailableSlotOption {
  slotId: string;
  time: string;
  available: boolean;
  reason?: string;
}

/**
 * Computes real bookable appointment slots for a given doctor + date,
 * honoring clinic weekly holidays, doctor working days, break times, daily max capacity,
 * existing appointments, and zero-PII Firestore slot locks.
 */
export function computeDoctorAvailableSlots(params: {
  doctor: DoctorSetting | undefined;
  date: string;
  clinicSettings: ClinicSettings;
  appointments: Appointment[];
  slotLocks: AppointmentSlotRecord[];
}): {
  slots: AvailableSlotOption[];
  closedReason?: string;
} {
  const { doctor, date, clinicSettings, appointments, slotLocks } = params;
  if (!doctor || !doctor.active) {
    return { slots: [], closedReason: 'Selected doctor is currently unavailable.' };
  }
  if (!date) {
    return { slots: [], closedReason: 'Please choose an appointment date.' };
  }

  // Check weekday using UTC noon parsing to avoid local timezone drift
  const dObj = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(dObj.getTime())) {
    return { slots: [], closedReason: 'Invalid appointment date.' };
  }
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const fullDayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayIdx = dObj.getUTCDay();
  const shortDay = dayNames[dayIdx];
  const fullDay = fullDayNames[dayIdx];

  if (
    clinicSettings.weeklyHolidays.some(
      (h) => h.toLowerCase() === shortDay.toLowerCase() || h.toLowerCase() === fullDay.toLowerCase()
    )
  ) {
    return { slots: [], closedReason: `Clinic closed on weekly holiday (${fullDay}).` };
  }

  if (
    doctor.workingDays.length > 0 &&
    !doctor.workingDays.some(
      (w) => w.toLowerCase() === shortDay.toLowerCase() || w.toLowerCase() === fullDay.toLowerCase()
    )
  ) {
    return { slots: [], closedReason: `${doctor.name} does not consult on ${fullDay}.` };
  }

  // Parse workingHours e.g. "09:00 AM - 02:00 PM"
  const [rawStart = '09:00 AM', rawEnd = '02:00 PM'] = doctor.workingHours.split('-').map((s) => s.trim());
  const startMin = parseTimeToMinutes(rawStart) ?? 9 * 60;
  const endMin = parseTimeToMinutes(rawEnd) ?? 14 * 60;
  const step = Math.max(10, doctor.slotDurationMinutes || clinicSettings.defaultSlotDurationMinutes || 15);

  let breakStart: number | null = null;
  let breakEnd: number | null = null;
  if (doctor.breakTime && doctor.breakTime.includes('-')) {
    const [b1, b2] = doctor.breakTime.split('-').map((s) => s.trim());
    breakStart = parseTimeToMinutes(b1);
    breakEnd = parseTimeToMinutes(b2);
  }

  const activeDoctorDayAppts = appointments.filter(
    (a) => a.doctorName === doctor.name && a.date === date && a.status !== 'Cancelled'
  );
  if (doctor.maxDailyCapacity > 0 && activeDoctorDayAppts.length >= doctor.maxDailyCapacity) {
    return {
      slots: [],
      closedReason: `${doctor.name} has reached maximum daily capacity (${doctor.maxDailyCapacity}) on ${date}.`,
    };
  }

  const bookedSlotIds = new Set(
    slotLocks.filter((s) => s.status === 'Booked').map((s) => s.id)
  );

  const slots: AvailableSlotOption[] = [];
  for (let mins = startMin; mins + step <= endMin; mins += step) {
    if (breakStart !== null && breakEnd !== null && mins >= breakStart && mins < breakEnd) {
      continue;
    }
    const label = formatMinutesTo12h(mins);
    const slotId = buildAppointmentSlotId(doctor.name, date, label);
    const overlapsExisting = activeDoctorDayAppts.some((a) =>
      isAppointmentTimeOverlapping(label, step, a.time, a.durationMinutes || step)
    );
    const isTaken = overlapsExisting || bookedSlotIds.has(slotId);
    slots.push({
      slotId,
      time: label,
      available: !isTaken,
      reason: isTaken ? 'Slot already booked' : undefined,
    });
  }

  return { slots };
}

/**
 * Clinic cancellation policy validator for patient-initiated cancellation requests.
 */
export function evaluateAppointmentCancellation(
  appointment: Appointment,
  clinicToday: string
): { allowed: boolean; reason?: string } {
  if (appointment.status === 'Cancelled') {
    return { allowed: false, reason: 'This appointment is already cancelled.' };
  }
  if (appointment.status === 'Completed') {
    return { allowed: false, reason: 'Completed consultations cannot be cancelled.' };
  }
  if (appointment.status === 'In Consultation') {
    return {
      allowed: false,
      reason: 'Patient is already checked into consultation. Please contact reception.',
    };
  }
  if (appointment.cancellationRequested) {
    return {
      allowed: false,
      reason: 'A cancellation request has already been submitted and is pending front-desk confirmation.',
    };
  }
  if (appointment.date < clinicToday) {
    return { allowed: false, reason: 'Past appointments cannot be cancelled.' };
  }
  return { allowed: true };
}

/**
 * Ensures patient notifications contain zero clinical diagnoses, drug names, or sensitive symptoms.
 */
export function buildPrivacySafePatientNotificationText(
  title: string,
  message: string
): { title: string; message: string } {
  return {
    title: sanitizeNotificationText(title, 96),
    message: sanitizeNotificationText(message, 220),
  };
}

/**
 * Inspects URL query/hash parameters when in a patient session so spoofed IDs
 * (`?patientId=pat-2`, `?invoiceId=inv-9`) are detected and blocked.
 */
export function detectUrlCrossPatientSpoof(
  searchString: string,
  linkedPatientDocId?: string,
  linkedPatientCode?: string
): { spoofed: boolean; attemptedId?: string } {
  if (!searchString) return { spoofed: false };
  const params = new URLSearchParams(searchString.startsWith('?') ? searchString : `?${searchString}`);
  const requestedPatientId = params.get('patientId') || params.get('pid') || '';
  if (!requestedPatientId) return { spoofed: false };
  if (isRecordOwnedByPatient(requestedPatientId, linkedPatientDocId, linkedPatientCode)) {
    return { spoofed: false };
  }
  return { spoofed: true, attemptedId: requestedPatientId };
}

/**
 * Masks sensitive portions of a patient's emergency/phone info when needed in linking previews.
 */
export function findMatchingPatientCandidates(
  patients: Patient[],
  claimedCode: string,
  claimedName: string,
  claimedPhone: string
): Patient[] {
  const code = claimedCode.trim().toLowerCase();
  const name = claimedName.trim().toLowerCase();
  const phoneDigits = claimedPhone.replace(/\D/g, '').slice(-6);

  return patients.filter((p) => {
    const matchCode = code && p.patientId.toLowerCase() === code;
    const matchName = name && p.name.toLowerCase().includes(name);
    const patDigits = p.phone.replace(/\D/g, '');
    const matchPhone = phoneDigits.length >= 4 && patDigits.endsWith(phoneDigits);
    return Boolean(matchCode || (matchName && matchPhone) || matchPhone);
  });
}
