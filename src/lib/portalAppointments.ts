import {
  Appointment,
  AppointmentSlotRecord,
  ClinicSettings,
  DoctorSetting,
  FollowUpRecommendation,
  Patient,
  StaffRole,
} from '../types/clinic';
import { resolveRecordBranchId } from './branchIsolation';
import { buildAppointmentSlotId, isAppointmentTimeOverlapping, parseTimeToMinutes, formatMinutesTo12h } from './patientPortal';
import { sanitizeNotificationText, createSafeNotification } from './notifications';
import { isRecordOwnedByPatient } from './patientPortal';

export interface PortalBookingRequest {
  patient: Patient;
  branchId: string;
  department: string;
  doctorName: string;
  date: string;
  time: string;
  reason: string;
  followUpId?: string;
  bookingSource?: 'Patient Portal' | 'Follow-up';
}

export function validatePortalAppointmentBooking(params: {
  request: PortalBookingRequest;
  doctors: DoctorSetting[];
  clinicSettings: ClinicSettings;
  appointments: Appointment[];
  slotLocks: AppointmentSlotRecord[];
  todayIso: string;
}): { valid: true; durationMinutes: number; fee: number; slotId: string } | { valid: false; error: string } {
  const { request, doctors, clinicSettings, appointments, slotLocks, todayIso } = params;

  if (!request.patient || !request.patient.id) {
    return { valid: false, error: 'Authenticated patient profile required for booking.' };
  }
  if (request.patient.status === 'Archived') {
    return { valid: false, error: 'Archived patient accounts cannot book new appointments.' };
  }
  const cleanBranch = resolveRecordBranchId(request.branchId);
  if (!cleanBranch) {
    return { valid: false, error: 'Please select a valid clinic branch.' };
  }
  if (!request.date || request.date < todayIso) {
    return { valid: false, error: 'Appointment date must be today or in the future.' };
  }

  const doctor = doctors.find((d) => d.name === request.doctorName);
  if (!doctor || !doctor.active) {
    return { valid: false, error: `Selected doctor (${request.doctorName}) is not currently active.` };
  }
  if (doctor.department !== request.department) {
    return { valid: false, error: `Doctor ${doctor.name} belongs to department ${doctor.department}, not ${request.department}.` };
  }

  const cleanTime = (request.time || '').trim();
  const timeMins = parseTimeToMinutes(cleanTime);
  if (timeMins === null) {
    return { valid: false, error: 'Please select a valid appointment time slot.' };
  }

  const durationMinutes = Math.max(10, doctor.slotDurationMinutes || clinicSettings.defaultSlotDurationMinutes || 15);
  const slotId = buildAppointmentSlotId(doctor.name, request.date, cleanTime);

  // Check if slot lock exists and is booked
  const lockedSlot = slotLocks.find((s) => s.id === slotId);
  if (lockedSlot && lockedSlot.status === 'Booked') {
    return { valid: false, error: 'This time slot was just booked by another patient. Please choose another slot.' };
  }

  // Check active appointment overlap for the doctor
  const doctorDayAppts = appointments.filter(
    (a) => a.doctorName === doctor.name && a.date === request.date && a.status !== 'Cancelled'
  );
  const overlaps = doctorDayAppts.some((a) =>
    isAppointmentTimeOverlapping(cleanTime, durationMinutes, a.time, a.durationMinutes || durationMinutes)
  );
  if (overlaps) {
    return { valid: false, error: 'Selected time slot conflicts with an existing appointment for this doctor.' };
  }

  return {
    valid: true,
    durationMinutes,
    fee: doctor.consultationFee || clinicSettings.defaultConsultationFee || 500,
    slotId,
  };
}

export function buildPortalAppointmentRecord(params: {
  request: PortalBookingRequest;
  doctorId: string;
  tokenNumber: number;
  durationMinutes: number;
  fee: number;
  nowIso?: string;
}): Appointment {
  const { request, doctorId, tokenNumber, durationMinutes, fee } = params;
  const branchId = resolveRecordBranchId(request.branchId);
  const nowIso = params.nowIso || new Date().toISOString();
  const appId = `apt_portal_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  return {
    id: appId,
    tokenNumber,
    patientId: request.patient.id,
    patientName: request.patient.name,
    patientPhone: request.patient.phone,
    patientUid: request.patient.portalUid,
    doctorId,
    doctorName: request.doctorName,
    department: request.department,
    date: request.date,
    time: request.time,
    type: request.followUpId ? 'Follow-up' : 'Consultation',
    status: 'Scheduled',
    confirmationStatus: 'Pending Clinic Confirmation',
    createdAt: nowIso,
    symptoms: request.reason.trim().slice(0, 256) || 'Patient portal self-service booking',
    fee,
    bookingSource: request.bookingSource || 'Patient Portal',
    durationMinutes,
    branchId,
    ...(request.followUpId ? { followUpId: request.followUpId } : {}),
  };
}

export function validateAppointmentRescheduleRequest(params: {
  appointment: Appointment;
  linkedPatientDocId: string;
  linkedPatientCode?: string;
  newDate: string;
  newTime: string;
  todayIso: string;
}): { valid: true; normalizedTime: string } | { valid: false; error: string } {
  const { appointment, linkedPatientDocId, linkedPatientCode, newDate, newTime, todayIso } = params;

  if (!isRecordOwnedByPatient(appointment.patientId, linkedPatientDocId, linkedPatientCode)) {
    return { valid: false, error: 'Access denied: appointment does not belong to the authenticated patient.' };
  }
  if (appointment.status === 'Cancelled' || appointment.status === 'Completed' || appointment.status === 'In Consultation') {
    return { valid: false, error: `Appointments with status '${appointment.status}' cannot be rescheduled.` };
  }
  if (!newDate || newDate < todayIso) {
    return { valid: false, error: 'Rescheduled date must be today or in the future.' };
  }

  const normalizedTime = parseTimeToMinutes(newTime);
  if (normalizedTime === null) {
    return { valid: false, error: 'Please provide a valid rescheduled time.' };
  }

  return { valid: true, normalizedTime: formatMinutesTo12h(normalizedTime) };
}

export function buildPortalNotification(params: {
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  title: string;
  message: string;
  relatedRecordId?: string;
  createdByUid?: string;
}): ReturnType<typeof createSafeNotification> {
  const { recipientUid, recipientRoles, title, message, relatedRecordId, createdByUid } = params;
  return createSafeNotification({
    recipientUid,
    recipientRoles: recipientRoles || (recipientUid ? undefined : ['Admin', 'Receptionist']),
    title: sanitizeNotificationText(title, 96),
    message: sanitizeNotificationText(message, 220),
    type: 'patient_link_approved',
    category: 'patient_portal',
    relatedRecordId,
    actionModule: 'appointments',
    createdByUid,
    priority: 'normal',
  });
}
