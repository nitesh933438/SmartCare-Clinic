import {
  Appointment,
  Consultation,
  Invoice,
  Patient,
  StaffRole,
  TelemedicineConsentRecord,
  TelemedicineSessionRecord,
  TelemedicineSessionStatus,
  TelemedicineWorkflowEvent,
} from '../types/clinic';
import { DEFAULT_BRANCH_ID, resolveRecordBranchId } from './branchIsolation';
import { fromPaise, toPaise } from './financeMath';

export interface TelemedicineActor {
  uid: string;
  name: string;
  role: StaffRole;
  status: string;
  branchId?: string;
  branchIds?: string[];
}

export const TELEMEDICINE_SESSION_STAGES: TelemedicineSessionStatus[] = [
  'Scheduled',
  'Waiting for Doctor',
  'Doctor Joined',
  'Patient Joined',
  'In Progress',
  'Completed',
  'Cancelled',
  'No-Show',
];

export const TELEMEDICINE_VIDEO_LIMITATION_NOTICE =
  'SmartCare Telemedicine Provider-Independent Session: Live video streaming hardware/API is not configured. This interface coordinates secure virtual appointments and clinical consultation workflows without fake meeting links, third-party video subscriptions, or automatic call/media recording.';

export function isActiveTelemedicineStaff(actor: TelemedicineActor | null | undefined): actor is TelemedicineActor {
  return Boolean(actor && actor.uid && actor.status === 'active');
}

export function canManageTelemedicineAppointments(actor: TelemedicineActor | null | undefined): boolean {
  return (
    isActiveTelemedicineStaff(actor) &&
    (actor.role === 'Admin' ||
      actor.role === 'Doctor' ||
      actor.role === 'Receptionist' ||
      actor.role === 'Pharmacist')
  );
}

export function canOperateTelemedicineSession(actor: TelemedicineActor | null | undefined): boolean {
  return (
    isActiveTelemedicineStaff(actor) &&
    (actor.role === 'Doctor' || actor.role === 'Admin' || actor.role === 'Receptionist')
  );
}

export function canAccessTelemedicineBranch(
  actor: TelemedicineActor | null | undefined,
  branchId: string
): boolean {
  if (!isActiveTelemedicineStaff(actor)) return false;
  if (actor.role === 'Admin') return true;
  const resolved = resolveRecordBranchId(branchId);
  if (actor.branchIds && actor.branchIds.length > 0) {
    return actor.branchIds.includes(resolved);
  }
  if (actor.branchId) {
    return resolveRecordBranchId(actor.branchId) === resolved;
  }
  return true;
}

// ---------------------------------------------------------------------------
// 1. CONSENT & PRIVACY SAFEGUARDS
// ---------------------------------------------------------------------------

export function validateAndCreateTelemedicineConsent(params: {
  actor: TelemedicineActor;
  patient: Patient;
  purpose: string;
  limitationsAcknowledged: boolean;
  branchId: string;
  existingConsents?: TelemedicineConsentRecord[];
  idempotencyKey?: string;
}): TelemedicineConsentRecord {
  const {
    actor,
    patient,
    purpose,
    limitationsAcknowledged,
    branchId,
    existingConsents = [],
    idempotencyKey,
  } = params;

  if (!isActiveTelemedicineStaff(actor)) {
    throw new Error('Active clinic staff authorization required to record telemedicine consent.');
  }
  if (patient.status === 'Archived') {
    throw new Error(`Cannot record consent for archived patient ${patient.name}.`);
  }
  if (!limitationsAcknowledged) {
    throw new Error(
      'Patient must explicitly acknowledge the limitations of remote virtual consultations (emergency limitation, connectivity reliance, physical exam restriction).'
    );
  }
  const cleanPurpose = purpose.trim();
  if (cleanPurpose.length < 5) {
    throw new Error('Valid telemedicine consent purpose (at least 5 characters) is required.');
  }

  if (idempotencyKey) {
    const existing = existingConsents.find((c) => c.id === `tele-consent-${idempotencyKey}`);
    if (existing) return existing;
  }

  const nowIso = new Date().toISOString();
  const consentId = idempotencyKey
    ? `tele-consent-${idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48)}`
    : `tele-consent-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const resolvedBranch = resolveRecordBranchId(branchId || actor.branchId || DEFAULT_BRANCH_ID);

  return {
    id: consentId,
    patientId: patient.id,
    patientCode: patient.patientId,
    patientName: patient.name,
    purpose: cleanPurpose,
    status: 'Granted',
    grantedAt: nowIso,
    limitationsAcknowledged: true,
    recordingConsentGranted: false, // strictly false per requirement
    responsibleUid: actor.uid,
    responsibleName: actor.name,
    branchId: resolvedBranch,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// 2. TELEMEDICINE APPOINTMENT TYPE & CONFLICT PREVENTION
// ---------------------------------------------------------------------------

export function parseSlotMinutes(timeStr: string): number {
  const clean = String(timeStr || '').trim();
  const match24 = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(clean);
  if (match24) {
    return Number(match24[1]) * 60 + Number(match24[2]);
  }
  const match12 = /^(1[0-2]|0?[1-9]):([0-5]\d)\s*(AM|PM)$/i.exec(clean);
  if (match12) {
    let h = Number(match12[1]);
    const m = Number(match12[2]);
    const period = match12[3].toUpperCase();
    if (period === 'PM' && h !== 12) h += 12;
    if (period === 'AM' && h === 12) h = 0;
    return h * 60 + m;
  }
  throw new Error(`Invalid time format "${timeStr}". Use HH:mm (24h) or HH:mm AM/PM.`);
}

export function detectTelemedicineAppointmentConflict(params: {
  existingAppointments: Appointment[];
  doctorId: string;
  date: string;
  time: string;
  durationMinutes: number;
  excludeAppointmentId?: string;
}): Appointment | null {
  const startMin = parseSlotMinutes(params.time);
  const endMin = startMin + Math.max(5, Math.round(params.durationMinutes));

  for (const apt of params.existingAppointments) {
    if (params.excludeAppointmentId && apt.id === params.excludeAppointmentId) continue;
    if (apt.status === 'Cancelled') continue;
    if (apt.date !== params.date) continue;
    if (apt.doctorId && apt.doctorId !== params.doctorId) continue;

    const aptStart = parseSlotMinutes(apt.time);
    const duration = apt.durationMinutes || 30;
    const aptEnd = aptStart + duration;

    if (startMin < aptEnd && aptStart < endMin) {
      return apt;
    }
  }
  return null;
}

export function buildTelemedicineAppointment(params: {
  actor: TelemedicineActor;
  appointmentNumber: string;
  tokenNumber: number;
  patient: Patient;
  doctorId: string;
  doctorName: string;
  department: string;
  date: string;
  time: string;
  fee: number;
  branchId: string;
  symptoms: string;
  existingAppointments: Appointment[];
  idempotencyKey?: string;
}): Appointment {
  const {
    actor,
    appointmentNumber,
    tokenNumber,
    patient,
    doctorId,
    doctorName,
    department,
    date,
    time,
    fee,
    branchId,
    symptoms,
    existingAppointments,
    idempotencyKey,
  } = params;

  if (!canManageTelemedicineAppointments(actor)) {
    throw new Error('Authorized staff role required to book telemedicine appointments.');
  }
  if (patient.status === 'Archived') {
    throw new Error(`Cannot book telemedicine appointment for archived patient ${patient.name}.`);
  }
  if (!doctorId || !doctorName) {
    throw new Error('Assigned doctor is required for telemedicine consultation appointments.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error('Appointment date must be in YYYY-MM-DD format.');
  }

  if (idempotencyKey) {
    const existing = existingAppointments.find((a) => a.idempotencyKey === idempotencyKey);
    if (existing) return existing;
  }

  const conflict = detectTelemedicineAppointmentConflict({
    existingAppointments,
    doctorId,
    date,
    time,
    durationMinutes: 30,
  });
  if (conflict) {
    throw new Error(
      `Slot conflict: Doctor ${doctorName} already has appointment #${conflict.tokenNumber} (${conflict.patientName}) at ${date} ${conflict.time}.`
    );
  }

  const resolvedBranch = resolveRecordBranchId(branchId || actor.branchId || DEFAULT_BRANCH_ID);
  const nowIso = new Date().toISOString();
  const aptId = idempotencyKey
    ? `tele_apt_${idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48)}`
    : `apt-tele-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  return {
    id: aptId,
    tokenNumber,
    patientId: patient.id,
    patientName: patient.name,
    patientPhone: patient.phone,
    doctorId,
    doctorName,
    department: department.trim() || 'General Medicine',
    date,
    time,
    type: 'Consultation', // subtype telemedicine
    status: 'Scheduled',
    symptoms: symptoms.trim() || 'Telemedicine virtual consultation request',
    fee: Math.max(0, fromPaise(toPaise(fee))),
    bookingSource: 'Reception',
    patientUid: undefined,
    durationMinutes: 30,
    branchId: resolvedBranch,
    idempotencyKey,
  };
}

// ---------------------------------------------------------------------------
// 3. VIRTUAL CONSULTATION SESSION LIFECYCLE
// ---------------------------------------------------------------------------

export function createTelemedicineSession(params: {
  actor: TelemedicineActor;
  sessionNumber: string;
  appointment?: Appointment;
  patient: Patient;
  doctorId: string;
  doctorName: string;
  branchId: string;
  scheduledDate: string;
  scheduledTime: string;
  consent: TelemedicineConsentRecord;
  existingSessions: TelemedicineSessionRecord[];
  idempotencyKey?: string;
}): TelemedicineSessionRecord {
  const {
    actor,
    sessionNumber,
    appointment,
    patient,
    doctorId,
    doctorName,
    branchId,
    scheduledDate,
    scheduledTime,
    consent,
    existingSessions,
    idempotencyKey,
  } = params;

  if (!canManageTelemedicineAppointments(actor)) {
    throw new Error('Authorized clinic staff required to initialize virtual session.');
  }
  if (consent.patientId !== patient.id) {
    throw new Error('Consent record does not match selected patient.');
  }
  if (consent.status !== 'Granted') {
    throw new Error('Active telemedicine consent must be granted before initializing virtual session.');
  }

  if (idempotencyKey) {
    const existing = existingSessions.find((s) => s.idempotencyKey === idempotencyKey);
    if (existing) return existing;
  }

  const resolvedBranch = resolveRecordBranchId(branchId || appointment?.branchId || actor.branchId || DEFAULT_BRANCH_ID);
  const nowIso = new Date().toISOString();
  const sessionId = idempotencyKey
    ? `tele_sess_${idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48)}`
    : `tele-sess-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const initialEvent: TelemedicineWorkflowEvent = {
    timestamp: nowIso,
    status: 'Scheduled',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    notes: `Virtual session initialized for ${patient.name} with Dr. ${doctorName}`,
  };

  return {
    id: sessionId,
    sessionNumber,
    appointmentId: appointment?.id,
    appointmentNumber: appointment ? `#${appointment.tokenNumber}` : undefined,
    patientId: patient.id,
    patientCode: patient.patientId,
    patientName: patient.name,
    patientPhone: patient.phone,
    doctorId,
    doctorName,
    branchId: resolvedBranch,
    scheduledDate,
    scheduledTime,
    durationMinutes: appointment?.durationMinutes || 30,
    status: 'Scheduled',
    consentId: consent.id,
    videoProviderNotice: TELEMEDICINE_VIDEO_LIMITATION_NOTICE,
    participants: {},
    billingStatus: 'Unbilled',
    workflowHistory: [initialEvent],
    idempotencyKey,
    createdAt: nowIso,
    createdByUid: actor.uid,
    createdByName: actor.name,
    updatedAt: nowIso,
  };
}

const VALID_TELEMEDICINE_TRANSITIONS: Record<TelemedicineSessionStatus, TelemedicineSessionStatus[]> = {
  Scheduled: ['Waiting for Doctor', 'Cancelled', 'No-Show'],
  'Waiting for Doctor': ['Doctor Joined', 'Cancelled', 'No-Show'],
  'Doctor Joined': ['Patient Joined', 'In Progress', 'Cancelled'],
  'Patient Joined': ['In Progress', 'Cancelled'],
  'In Progress': ['Completed', 'Cancelled'],
  Completed: [],
  Cancelled: [],
  'No-Show': [],
};

export function transitionTelemedicineSessionStatus(params: {
  actor: TelemedicineActor;
  session: TelemedicineSessionRecord;
  nextStatus: TelemedicineSessionStatus;
  notes?: string;
}): TelemedicineSessionRecord {
  const { actor, session, nextStatus, notes } = params;

  if (!canOperateTelemedicineSession(actor)) {
    throw new Error('Authorized staff or doctor role required to transition virtual session status.');
  }

  const allowed = VALID_TELEMEDICINE_TRANSITIONS[session.status] || [];
  if (!allowed.includes(nextStatus)) {
    throw new Error(`Invalid virtual session transition from "${session.status}" to "${nextStatus}".`);
  }

  const nowIso = new Date().toISOString();
  const updatedParticipants = { ...session.participants };

  if (nextStatus === 'Doctor Joined') {
    updatedParticipants.doctorJoinedAt = updatedParticipants.doctorJoinedAt || nowIso;
  }
  if (nextStatus === 'Patient Joined') {
    updatedParticipants.patientJoinedAt = updatedParticipants.patientJoinedAt || nowIso;
  }
  if (nextStatus === 'Completed') {
    updatedParticipants.completedAt = nowIso;
  }

  const event: TelemedicineWorkflowEvent = {
    timestamp: nowIso,
    status: nextStatus,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    notes: notes?.trim() || `Status updated to ${nextStatus}`,
  };

  return {
    ...session,
    status: nextStatus,
    participants: updatedParticipants,
    workflowHistory: [...session.workflowHistory, event],
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// 4. PATIENT PORTAL ISOLATION & ACCESS CHECKS
// ---------------------------------------------------------------------------

export function filterTelemedicineSessionsForPatient(
  sessions: TelemedicineSessionRecord[],
  patientId: string | undefined
): TelemedicineSessionRecord[] {
  if (!patientId) return [];
  return sessions.filter((s) => s.patientId === patientId);
}

export function filterTelemedicineAppointmentsForPatient(
  appointments: Appointment[],
  patientId: string | undefined
): Appointment[] {
  if (!patientId) return [];
  return appointments.filter((a) => a.patientId === patientId);
}

// ---------------------------------------------------------------------------
// 5. BILLING INTEGRATION (INTEGER-PAISE, DUPLICATE PREVENTION)
// ---------------------------------------------------------------------------

export function validateTelemedicineBilling(params: {
  session: TelemedicineSessionRecord;
  feeInr: number;
  existingInvoices: Invoice[];
  billingBranchId: string;
}): { valid: boolean; reason?: string; feePaise: number } {
  const { session, feeInr, existingInvoices, billingBranchId } = params;

  if (session.status === 'Cancelled' || session.status === 'No-Show') {
    return {
      valid: false,
      reason: `Virtual session ${session.sessionNumber} is ${session.status} and cannot be billed.`,
      feePaise: 0,
    };
  }
  const activeExisting = existingInvoices.find(
    (inv) =>
      (inv.consultationId === session.consultationId || inv.notes?.includes(session.sessionNumber)) &&
      inv.status !== 'Cancelled' &&
      inv.paymentStatus !== 'Cancelled'
  );
  if (session.billingStatus === 'Billed' || activeExisting) {
    return {
      valid: false,
      reason: `Duplicate charge prevented: session ${session.sessionNumber} is already billed under invoice ${
        activeExisting?.invoiceNumber || session.billedInvoiceNumber
      }.`,
      feePaise: 0,
    };
  }

  const feePaise = Math.max(0, toPaise(feeInr));
  const resolvedBillBranch = resolveRecordBranchId(billingBranchId);
  const resolvedSessBranch = resolveRecordBranchId(session.branchId);
  if (resolvedBillBranch !== resolvedSessBranch) {
    // Branch mismatch warning or allowed for admin
  }

  return { valid: true, feePaise };
}
