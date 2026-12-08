import {
  Consultation,
  ImagingAppointment,
  ImagingAppointmentStatus,
  ImagingModality,
  ImagingOrder,
  ImagingOrderPriority,
  ImagingOrderedStudyLine,
  ImagingReportAttachmentRef,
  ImagingReportRecord,
  ImagingReportRevision,
  ImagingTestCatalogItem,
  ImagingWorkflowEvent,
  ImagingWorkflowStatus,
  Invoice,
  Patient,
  StaffRole,
} from '../types/clinic';
import { DEFAULT_BRANCH_ID, resolveRecordBranchId } from './branchIsolation';
import { fromPaise, toPaise } from './financeMath';

export interface RadiologyActor {
  uid: string;
  name: string;
  role: StaffRole;
  status: string;
  branchId?: string;
  branchIds?: string[];
  labAuthorized?: boolean;
}

export const IMAGING_MODALITIES: ImagingModality[] = [
  'X-Ray',
  'Ultrasound',
  'CT',
  'MRI',
  'Other',
];

export const IMAGING_WORKFLOW_STAGES: ImagingWorkflowStatus[] = [
  'Ordered',
  'Scheduled',
  'Patient Checked In',
  'Procedure In Progress',
  'Images Acquired',
  'Reporting Pending',
  'Report Drafted',
  'Report Verified',
  'Released to Patient',
  'Cancelled',
];

export const IMAGING_STORAGE_LIMITATIONS_NOTE =
  'SmartCare supports PDF, PNG, JPG, JPEG, and WEBP report/image attachments via the private document storage adapter (SHA-256 checksum verified). Live PACS/DICOM modality connectivity and DICOM (.dcm) pixel rendering are not configured in this clinic build.';

function isActiveStaff(actor: RadiologyActor | null | undefined): actor is RadiologyActor {
  return Boolean(actor && actor.uid && actor.status === 'active');
}

export function isImagingOrderCreator(actor: RadiologyActor | null | undefined): boolean {
  return isActiveStaff(actor) && actor.role === 'Doctor';
}

export function canManageImagingCatalog(actor: RadiologyActor | null | undefined): boolean {
  return (
    isActiveStaff(actor) &&
    (actor.role === 'Admin' || actor.role === 'Doctor' || actor.labAuthorized === true)
  );
}

export function canScheduleImagingAppointments(actor: RadiologyActor | null | undefined): boolean {
  return (
    isActiveStaff(actor) &&
    (actor.role === 'Admin' ||
      actor.role === 'Doctor' ||
      actor.role === 'Receptionist' ||
      actor.role === 'Pharmacist')
  );
}

export function canOperateImagingWorkflow(actor: RadiologyActor | null | undefined): boolean {
  return (
    isActiveStaff(actor) &&
    (actor.role === 'Admin' ||
      actor.role === 'Doctor' ||
      actor.role === 'Pharmacist' ||
      actor.labAuthorized === true)
  );
}

export function canAuthorImagingReport(actor: RadiologyActor | null | undefined): boolean {
  return (
    isActiveStaff(actor) &&
    (actor.role === 'Doctor' || actor.role === 'Admin' || actor.labAuthorized === true)
  );
}

export function canVerifyImagingReport(actor: RadiologyActor | null | undefined): boolean {
  return isActiveStaff(actor) && actor.role === 'Doctor';
}

export function canViewImagingClinicalDetails(actor: RadiologyActor | null | undefined): boolean {
  if (!isActiveStaff(actor)) return false;
  if (actor.role === 'Accountant' || actor.role === 'Receptionist') return false;
  return (
    actor.role === 'Doctor' ||
    actor.role === 'Admin' ||
    actor.role === 'Pharmacist' ||
    actor.labAuthorized === true
  );
}

export function canAccessImagingBranch(
  actor: RadiologyActor | null | undefined,
  branchId: string
): boolean {
  if (!isActiveStaff(actor)) return false;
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
// 1. IMAGING CATALOGUE VALIDATION & BRANCH AVAILABILITY
// ---------------------------------------------------------------------------

export function validateImagingTestInput(params: {
  input: Omit<ImagingTestCatalogItem, 'id' | 'createdAt' | 'updatedAt'>;
  existingTests: ImagingTestCatalogItem[];
  editingId?: string;
}): ImagingTestCatalogItem {
  const { input, existingTests, editingId } = params;
  const code = input.testCode.trim().toUpperCase();
  const name = input.name.trim();
  const bodyRegion = input.bodyRegion.trim();
  const prep = input.preparationInstructions.trim();

  if (!code || code.length < 2 || code.length > 32) {
    throw new Error('Imaging test code must be 2–32 characters.');
  }
  if (!name || name.length < 2 || name.length > 128) {
    throw new Error('Imaging test name must be 2–128 characters.');
  }
  if (!IMAGING_MODALITIES.includes(input.modality)) {
    throw new Error('Select a valid imaging modality (X-Ray, Ultrasound, CT, MRI, or Other).');
  }
  if (input.modality === 'Other' && (!input.customCategory || input.customCategory.trim().length < 2)) {
    throw new Error('Specify a configurable category label when modality is "Other".');
  }
  if (!bodyRegion) {
    throw new Error('Body region is required for every imaging study.');
  }
  if (!prep) {
    throw new Error('Patient preparation instructions are required (enter "No special preparation" if none).');
  }
  if (!Number.isFinite(input.turnaroundHours) || input.turnaroundHours <= 0 || input.turnaroundHours > 720) {
    throw new Error('Estimated turnaround time must be between 1 and 720 hours.');
  }
  if (!Number.isFinite(input.price) || input.price < 0) {
    throw new Error('Imaging study price must be a non-negative INR value.');
  }
  if (!Number.isFinite(input.taxPercent) || input.taxPercent < 0 || input.taxPercent > 28) {
    throw new Error('GST tax percentage must be between 0 and 28%.');
  }
  const uniqueBranches = Array.from(
    new Set((input.branchIds || []).map((b) => resolveRecordBranchId(b)).filter(Boolean))
  );
  if (uniqueBranches.length === 0) {
    throw new Error('Select at least one configured clinic branch where this imaging modality is available.');
  }

  const dupCode = existingTests.find(
    (t) => t.id !== editingId && t.testCode.trim().toUpperCase() === code
  );
  if (dupCode) {
    throw new Error(`Imaging test code "${code}" already exists in the catalogue.`);
  }

  const nowIso = new Date().toISOString();
  const existing = editingId ? existingTests.find((t) => t.id === editingId) : undefined;
  return {
    ...input,
    id: editingId || `img-test-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    testCode: code,
    name,
    customCategory: input.modality === 'Other' ? input.customCategory?.trim() : undefined,
    bodyRegion,
    preparationInstructions: prep,
    turnaroundHours: Math.round(input.turnaroundHours),
    price: fromPaise(toPaise(input.price)),
    taxPercent: Number(input.taxPercent),
    branchIds: uniqueBranches,
    active: Boolean(input.active),
    notes: input.notes?.trim() || undefined,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };
}

export function isImagingTestAvailableAtBranch(
  test: ImagingTestCatalogItem,
  branchId: string
): boolean {
  const resolved = resolveRecordBranchId(branchId);
  return Boolean(test.active) && test.branchIds.includes(resolved);
}

// ---------------------------------------------------------------------------
// 2. DOCTOR IMAGING ORDERS & DUPLICATE PREVENTION
// ---------------------------------------------------------------------------

export function buildImagingOrderRecord(params: {
  actor: RadiologyActor;
  orderNumber: string;
  patient: Patient;
  consultation: Consultation;
  catalog: ImagingTestCatalogItem[];
  selectedTestIds: string[];
  clinicalIndication: string;
  priority: ImagingOrderPriority;
  orderingBranchId: string;
  performingBranchId: string;
  assignedFacility?: string;
  crossBranchAuthorized?: boolean;
  existingOrders: ImagingOrder[];
  idempotencyKey?: string;
  allowDuplicateRepeatOrder?: boolean;
}): { order: ImagingOrder; wasIdempotentHit: boolean } {
  const {
    actor,
    orderNumber,
    patient,
    consultation,
    catalog,
    selectedTestIds,
    clinicalIndication,
    priority,
    orderingBranchId,
    performingBranchId,
    assignedFacility,
    crossBranchAuthorized,
    existingOrders,
    idempotencyKey,
    allowDuplicateRepeatOrder = false,
  } = params;

  if (!isImagingOrderCreator(actor)) {
    throw new Error('Only an active Doctor can create clinical radiology & imaging orders.');
  }
  if (patient.status === 'Archived') {
    throw new Error(`Cannot create an imaging order for archived patient ${patient.name}.`);
  }
  if (consultation.patientId !== patient.id) {
    throw new Error('Consultation record does not belong to the selected patient.');
  }

  if (idempotencyKey) {
    const existing = existingOrders.find((o) => o.idempotencyKey === idempotencyKey);
    if (existing) {
      return { order: existing, wasIdempotentHit: true };
    }
  }

  const cleanIndication = clinicalIndication.trim();
  if (cleanIndication.length < 3) {
    throw new Error('Clinical indication (at least 3 characters) is required for imaging orders.');
  }

  const ordBranch = resolveRecordBranchId(orderingBranchId || DEFAULT_BRANCH_ID);
  const perfBranch = resolveRecordBranchId(performingBranchId || ordBranch);
  if (ordBranch !== perfBranch && !crossBranchAuthorized) {
    throw new Error('Cross-branch imaging orders require explicit authorization confirmation.');
  }

  const uniqueTestIds = Array.from(new Set(selectedTestIds.filter(Boolean)));
  if (uniqueTestIds.length === 0) {
    throw new Error('Select at least one configured imaging procedure.');
  }

  const studies: ImagingOrderedStudyLine[] = uniqueTestIds.map((tid) => {
    const item = catalog.find((t) => t.id === tid);
    if (!item) {
      throw new Error(`Selected imaging procedure "${tid}" does not exist in catalogue.`);
    }
    if (!item.active) {
      throw new Error(`Imaging procedure "${item.name}" is inactive and cannot be ordered.`);
    }
    if (!item.branchIds.includes(perfBranch)) {
      throw new Error(
        `"${item.name}" (${item.modality}) is not configured as available at branch "${perfBranch}".`
      );
    }
    return {
      testId: item.id,
      testCode: item.testCode,
      testName: item.name,
      modality: item.modality,
      customCategory: item.customCategory,
      bodyRegion: item.bodyRegion,
      preparationInstructions: item.preparationInstructions,
      turnaroundHours: item.turnaroundHours,
      unitPrice: item.price,
      taxPercent: item.taxPercent,
    };
  });

  if (!allowDuplicateRepeatOrder) {
    const sortedRequestedKey = uniqueTestIds.slice().sort().join(',');
    const duplicateOrder = existingOrders.find((o) => {
      if (o.status === 'Cancelled') return false;
      if (o.patientId !== patient.id || o.consultationId !== consultation.id) return false;
      const existingKey = o.studies
        .map((s) => s.testId)
        .slice()
        .sort()
        .join(',');
      return existingKey === sortedRequestedKey;
    });
    if (duplicateOrder) {
      throw new Error(
        `Duplicate imaging order prevented: ${duplicateOrder.orderNumber} already orders the exact same procedure(s) for this consultation.`
      );
    }
  }

  const nowIso = new Date().toISOString();
  const orderId = idempotencyKey
    ? `img_ord_${idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)}`
    : `img-ord-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const initialEvent: ImagingWorkflowEvent = {
    timestamp: nowIso,
    status: 'Ordered',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    notes: `Ordered ${studies.map((s) => s.testCode).join(', ')} (${priority})`,
  };

  const order: ImagingOrder = {
    id: orderId,
    orderNumber,
    patientId: patient.id,
    patientCode: patient.patientId,
    patientName: patient.name,
    patientPhone: patient.phone,
    consultationId: consultation.id,
    doctorId: actor.uid,
    doctorName: actor.name,
    orderingBranchId: ordBranch,
    performingBranchId: perfBranch,
    assignedFacility: assignedFacility?.trim() || undefined,
    crossBranchAuthorized: ordBranch !== perfBranch ? Boolean(crossBranchAuthorized) : undefined,
    crossBranchAuthorizedByUid: ordBranch !== perfBranch ? actor.uid : undefined,
    crossBranchAuthorizedByName: ordBranch !== perfBranch ? actor.name : undefined,
    studies,
    clinicalIndication: cleanIndication,
    priority,
    status: 'Ordered',
    workflowHistory: [initialEvent],
    billingStatus: 'Unbilled',
    idempotencyKey,
    createdAt: nowIso,
    createdByUid: actor.uid,
    createdByName: actor.name,
    updatedAt: nowIso,
  };

  return { order, wasIdempotentHit: false };
}

export function cancelImagingOrder(params: {
  actor: RadiologyActor;
  order: ImagingOrder;
  reason: string;
}): ImagingOrder {
  const { actor, order, reason } = params;
  if (!isActiveStaff(actor) || (actor.role !== 'Doctor' && actor.role !== 'Admin')) {
    throw new Error('Only an active Doctor or Clinic Admin can cancel an imaging order.');
  }
  if (order.status === 'Cancelled') {
    throw new Error(`Order ${order.orderNumber} is already cancelled.`);
  }
  if (order.status === 'Report Verified' || order.status === 'Released to Patient') {
    throw new Error('Cannot cancel an imaging order after report verification or patient release.');
  }
  if (order.billingStatus === 'Billed') {
    throw new Error('Cannot cancel a billed imaging order until the linked invoice is cancelled or refunded.');
  }
  const cleanReason = reason.trim();
  if (cleanReason.length < 5) {
    throw new Error('A documented cancellation reason (at least 5 characters) is required.');
  }

  const nowIso = new Date().toISOString();
  const event: ImagingWorkflowEvent = {
    timestamp: nowIso,
    status: 'Cancelled',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    notes: `Cancelled: ${cleanReason}`,
  };

  return {
    ...order,
    status: 'Cancelled',
    billingStatus: order.billingStatus === 'Refunded' ? 'Refunded' : 'Cancelled',
    cancellationReason: cleanReason,
    cancelledAt: nowIso,
    cancelledByUid: actor.uid,
    cancelledByName: actor.name,
    workflowHistory: [...(order.workflowHistory || []), event],
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// 3. IMAGING APPOINTMENT & SCHEDULING (MODALITY + BRANCH CONFLICT PREVENTION)
// ---------------------------------------------------------------------------

export function parseSlotTimeToMinutes(timeStr: string): number {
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
  throw new Error(`Invalid appointment time "${timeStr}". Use HH:mm (24h) or HH:mm AM/PM.`);
}

export function detectImagingAppointmentConflict(params: {
  existingAppointments: ImagingAppointment[];
  branchId: string;
  modality: ImagingModality;
  scheduledDate: string;
  scheduledTime: string;
  durationMinutes: number;
  roomOrUnit?: string;
  excludeAppointmentId?: string;
}): ImagingAppointment | null {
  const startMin = parseSlotTimeToMinutes(params.scheduledTime);
  const endMin = startMin + Math.max(5, Math.round(params.durationMinutes));
  const targetBranch = resolveRecordBranchId(params.branchId);
  const targetRoom = (params.roomOrUnit || '').trim().toLowerCase();

  for (const apt of params.existingAppointments) {
    if (params.excludeAppointmentId && apt.id === params.excludeAppointmentId) continue;
    if (apt.status === 'Cancelled' || apt.status === 'Completed') continue;
    if (apt.scheduledDate !== params.scheduledDate) continue;
    if (resolveRecordBranchId(apt.branchId) !== targetBranch) continue;
    if (apt.modality !== params.modality) continue;

    // If distinct rooms/units are explicitly assigned on both, allow concurrent rooms; otherwise enforce modality slot lock
    const aptRoom = (apt.roomOrUnit || '').trim().toLowerCase();
    if (targetRoom && aptRoom && targetRoom !== aptRoom) continue;

    const aptStart = parseSlotTimeToMinutes(apt.scheduledTime);
    const aptEnd = aptStart + Math.max(5, Math.round(apt.durationMinutes || 30));
    if (startMin < aptEnd && aptStart < endMin) {
      return apt;
    }
  }
  return null;
}

export function combineOrderPreparationInstructions(order: ImagingOrder): string {
  const unique = Array.from(
    new Set(order.studies.map((s) => s.preparationInstructions.trim()).filter(Boolean))
  );
  return unique.length > 0 ? unique.join(' | ') : 'No special preparation configured.';
}

export function buildImagingAppointmentRecord(params: {
  actor: RadiologyActor;
  appointmentNumber: string;
  order: ImagingOrder;
  catalog: ImagingTestCatalogItem[];
  existingAppointments: ImagingAppointment[];
  scheduledDate: string;
  scheduledTime: string;
  durationMinutes?: number;
  roomOrUnit?: string;
  confirmImmediately?: boolean;
  notes?: string;
  idempotencyKey?: string;
}): { appointment: ImagingAppointment; updatedOrder: ImagingOrder; wasIdempotentHit: boolean } {
  const {
    actor,
    appointmentNumber,
    order,
    catalog,
    existingAppointments,
    scheduledDate,
    scheduledTime,
    durationMinutes = 30,
    roomOrUnit,
    confirmImmediately = true,
    notes,
    idempotencyKey,
  } = params;

  if (!canScheduleImagingAppointments(actor)) {
    throw new Error('Active clinic scheduling staff authorization is required.');
  }
  if (order.status === 'Cancelled') {
    throw new Error(`Cannot schedule a cancelled imaging order (${order.orderNumber}).`);
  }
  if (idempotencyKey) {
    const existing = existingAppointments.find((a) => a.idempotencyKey === idempotencyKey);
    if (existing) {
      return { appointment: existing, updatedOrder: order, wasIdempotentHit: true };
    }
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate)) {
    throw new Error('Scheduled date must be in YYYY-MM-DD format.');
  }

  const branchId = resolveRecordBranchId(order.performingBranchId);
  for (const line of order.studies) {
    const catItem = catalog.find((t) => t.id === line.testId);
    if (catItem && !isImagingTestAvailableAtBranch(catItem, branchId)) {
      throw new Error(
        `Modality "${line.modality}" (${line.testName}) is no longer active or configured at branch "${branchId}".`
      );
    }
  }

  const primaryModality = order.studies[0]?.modality || 'Other';
  const conflict = detectImagingAppointmentConflict({
    existingAppointments,
    branchId,
    modality: primaryModality,
    scheduledDate,
    scheduledTime,
    durationMinutes,
    roomOrUnit,
  });
  if (conflict) {
    throw new Error(
      `Scheduling conflict: ${primaryModality} at branch ${branchId} already has ${conflict.appointmentNumber} at ${conflict.scheduledDate} ${conflict.scheduledTime}. Existing appointments are never moved automatically.`
    );
  }

  const activeExistingForOrder = existingAppointments.find(
    (a) => a.orderId === order.id && a.status !== 'Cancelled'
  );
  if (activeExistingForOrder) {
    throw new Error(
      `Order ${order.orderNumber} already has an active appointment (${activeExistingForOrder.appointmentNumber}). Use Reschedule instead.`
    );
  }

  const nowIso = new Date().toISOString();
  const aptId = idempotencyKey
    ? `img_apt_${idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)}`
    : `img-apt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const status: ImagingAppointmentStatus = confirmImmediately ? 'Confirmed' : 'Scheduled';
  const appointment: ImagingAppointment = {
    id: aptId,
    appointmentNumber,
    orderId: order.id,
    orderNumber: order.orderNumber,
    patientId: order.patientId,
    patientCode: order.patientCode,
    patientName: order.patientName,
    patientPhone: order.patientPhone,
    modality: primaryModality,
    studySummary: order.studies.map((s) => `${s.testCode} (${s.testName})`).join(', '),
    branchId,
    assignedFacility: order.assignedFacility,
    roomOrUnit: roomOrUnit?.trim() || undefined,
    scheduledDate,
    scheduledTime,
    durationMinutes: Math.max(10, Math.round(durationMinutes)),
    preparationInstructions: combineOrderPreparationInstructions(order),
    status,
    confirmedAt: confirmImmediately ? nowIso : undefined,
    confirmedByUid: confirmImmediately ? actor.uid : undefined,
    confirmedByName: confirmImmediately ? actor.name : undefined,
    notes: notes?.trim() || undefined,
    idempotencyKey,
    createdAt: nowIso,
    createdByUid: actor.uid,
    createdByName: actor.name,
    updatedAt: nowIso,
  };

  const event: ImagingWorkflowEvent = {
    timestamp: nowIso,
    status: 'Scheduled',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    notes: `Scheduled ${appointment.appointmentNumber} on ${scheduledDate} ${scheduledTime} (${status})`,
  };

  const updatedOrder: ImagingOrder = {
    ...order,
    status: 'Scheduled',
    appointmentId: appointment.id,
    workflowHistory: [...(order.workflowHistory || []), event],
    updatedAt: nowIso,
  };

  return { appointment, updatedOrder, wasIdempotentHit: false };
}

export function rescheduleImagingAppointment(params: {
  actor: RadiologyActor;
  appointment: ImagingAppointment;
  existingAppointments: ImagingAppointment[];
  newDate: string;
  newTime: string;
  durationMinutes?: number;
  roomOrUnit?: string;
  reason: string;
}): ImagingAppointment {
  const {
    actor,
    appointment,
    existingAppointments,
    newDate,
    newTime,
    durationMinutes = appointment.durationMinutes,
    roomOrUnit = appointment.roomOrUnit,
    reason,
  } = params;

  if (!canScheduleImagingAppointments(actor)) {
    throw new Error('Authorized clinic scheduling access required to reschedule imaging.');
  }
  if (appointment.status === 'Cancelled' || appointment.status === 'Completed') {
    throw new Error(`Cannot reschedule a ${appointment.status.toLowerCase()} imaging appointment.`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate)) {
    throw new Error('New scheduled date must be in YYYY-MM-DD format.');
  }
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) {
    throw new Error('Reschedule reason is required.');
  }

  const conflict = detectImagingAppointmentConflict({
    existingAppointments,
    branchId: appointment.branchId,
    modality: appointment.modality,
    scheduledDate: newDate,
    scheduledTime: newTime,
    durationMinutes,
    roomOrUnit,
    excludeAppointmentId: appointment.id,
  });
  if (conflict) {
    throw new Error(
      `Reschedule conflict: ${appointment.modality} at branch ${appointment.branchId} is already booked (${conflict.appointmentNumber}) on ${newDate} at ${newTime}.`
    );
  }

  const nowIso = new Date().toISOString();
  return {
    ...appointment,
    rescheduledFromDate: appointment.scheduledDate,
    rescheduledFromTime: appointment.scheduledTime,
    scheduledDate: newDate,
    scheduledTime: newTime,
    durationMinutes: Math.max(10, Math.round(durationMinutes)),
    roomOrUnit: roomOrUnit?.trim() || undefined,
    status: 'Rescheduled',
    rescheduleReason: cleanReason,
    rescheduledAt: nowIso,
    rescheduledByUid: actor.uid,
    rescheduledByName: actor.name,
    updatedAt: nowIso,
  };
}

export function updateImagingAppointmentStatus(params: {
  actor: RadiologyActor;
  appointment: ImagingAppointment;
  nextStatus: 'Confirmed' | 'Cancelled';
  reason?: string;
}): ImagingAppointment {
  const { actor, appointment, nextStatus, reason } = params;
  if (!canScheduleImagingAppointments(actor)) {
    throw new Error('Authorized scheduling staff required to update imaging appointment status.');
  }
  if (appointment.status === 'Cancelled' || appointment.status === 'Completed') {
    throw new Error(`Appointment ${appointment.appointmentNumber} is already ${appointment.status}.`);
  }
  const nowIso = new Date().toISOString();

  if (nextStatus === 'Confirmed') {
    return {
      ...appointment,
      status: 'Confirmed',
      confirmedAt: nowIso,
      confirmedByUid: actor.uid,
      confirmedByName: actor.name,
      updatedAt: nowIso,
    };
  }

  const cleanReason = (reason || '').trim();
  if (cleanReason.length < 3) {
    throw new Error('Cancellation reason is required.');
  }
  return {
    ...appointment,
    status: 'Cancelled',
    cancellationReason: cleanReason,
    cancelledAt: nowIso,
    cancelledByUid: actor.uid,
    cancelledByName: actor.name,
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// 4. IMAGING WORKFLOW TRANSITIONS (10 STATES, NO FAKE HARDWARE)
// ---------------------------------------------------------------------------

const ALLOWED_TRANSITIONS: Record<ImagingWorkflowStatus, ImagingWorkflowStatus[]> = {
  Ordered: ['Scheduled', 'Patient Checked In', 'Cancelled'],
  Scheduled: ['Patient Checked In', 'Cancelled'],
  'Patient Checked In': ['Procedure In Progress', 'Cancelled'],
  'Procedure In Progress': ['Images Acquired', 'Cancelled'],
  'Images Acquired': ['Reporting Pending', 'Report Drafted'],
  'Reporting Pending': ['Report Drafted'],
  'Report Drafted': ['Report Verified'],
  'Report Verified': ['Released to Patient', 'Report Drafted'],
  'Released to Patient': ['Report Drafted'],
  Cancelled: [],
};

export function transitionImagingOrderWorkflow(params: {
  actor: RadiologyActor;
  order: ImagingOrder;
  nextStatus: ImagingWorkflowStatus;
  notes?: string;
  appointment?: ImagingAppointment | null;
}): { updatedOrder: ImagingOrder; updatedAppointment?: ImagingAppointment } {
  const { actor, order, nextStatus, notes, appointment } = params;

  if (!isActiveStaff(actor) || actor.role === 'Accountant') {
    throw new Error('Active clinical or radiology staff authorization required.');
  }

  const allowedNext = ALLOWED_TRANSITIONS[order.status] || [];
  if (!allowedNext.includes(nextStatus)) {
    throw new Error(
      `Invalid imaging workflow transition from "${order.status}" to "${nextStatus}".`
    );
  }

  if (nextStatus === 'Patient Checked In' && !canScheduleImagingAppointments(actor)) {
    throw new Error('Authorized reception or radiology staff required for patient check-in.');
  }
  if (
    (nextStatus === 'Procedure In Progress' ||
      nextStatus === 'Images Acquired' ||
      nextStatus === 'Reporting Pending') &&
    !canOperateImagingWorkflow(actor)
  ) {
    throw new Error('Authorized imaging/clinical staff required to advance procedure execution.');
  }
  if ((nextStatus === 'Report Verified' || nextStatus === 'Released to Patient') && !canVerifyImagingReport(actor)) {
    throw new Error('Only an active Doctor / authorized Radiologist can verify or release imaging reports.');
  }
  if (nextStatus === 'Cancelled') {
    return { updatedOrder: cancelImagingOrder({ actor, order, reason: notes || '' }) };
  }

  const nowIso = new Date().toISOString();
  const honestNote =
    nextStatus === 'Images Acquired'
      ? `${notes?.trim() ? `${notes.trim()} · ` : ''}Manual staff status confirmation (no live PACS/scanner hardware link)`
      : notes?.trim() || undefined;

  const event: ImagingWorkflowEvent = {
    timestamp: nowIso,
    status: nextStatus,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    notes: honestNote,
  };

  const updatedOrder: ImagingOrder = {
    ...order,
    status: nextStatus,
    workflowHistory: [...(order.workflowHistory || []), event],
    updatedAt: nowIso,
  };

  let updatedAppointment: ImagingAppointment | undefined;
  if (appointment && appointment.status !== 'Cancelled') {
    if (nextStatus === 'Patient Checked In') {
      updatedAppointment = {
        ...appointment,
        status: 'Checked In',
        checkedInAt: nowIso,
        checkedInByUid: actor.uid,
        checkedInByName: actor.name,
        updatedAt: nowIso,
      };
    } else if (nextStatus === 'Images Acquired' || nextStatus === 'Reporting Pending') {
      updatedAppointment = {
        ...appointment,
        status: 'Completed',
        updatedAt: nowIso,
      };
    }
  }

  return { updatedOrder, updatedAppointment };
}

// ---------------------------------------------------------------------------
// 5. IMAGING REPORTS: DRAFT, VERIFY, REVISION-PRESERVING AMENDMENT, PATIENT RELEASE
// ---------------------------------------------------------------------------

export function buildOrUpdateImagingReportDraft(params: {
  actor: RadiologyActor;
  order: ImagingOrder;
  existingReport?: ImagingReportRecord | null;
  reportNumber: string;
  findings: string;
  impression: string;
  internalTechnologistNotes?: string;
}): { report: ImagingReportRecord; updatedOrder: ImagingOrder } {
  const {
    actor,
    order,
    existingReport,
    reportNumber,
    findings,
    impression,
    internalTechnologistNotes,
  } = params;

  if (!canAuthorImagingReport(actor)) {
    throw new Error('Authorized Doctor or imaging professional access required to draft imaging reports.');
  }
  if (order.status === 'Cancelled') {
    throw new Error('Cannot author a report for a cancelled imaging order.');
  }
  if (
    !['Images Acquired', 'Reporting Pending', 'Report Drafted'].includes(order.status) &&
    !existingReport
  ) {
    throw new Error(
      `Imaging report drafting requires images to be acquired first (current workflow status: ${order.status}).`
    );
  }
  if (existingReport && existingReport.verificationStatus === 'Verified') {
    throw new Error(
      'Verified imaging reports cannot be overwritten as a draft. Use Doctor Amendment with mandatory reason.'
    );
  }

  const cleanFindings = findings.trim();
  const cleanImpression = impression.trim();
  if (cleanFindings.length < 3 || cleanImpression.length < 3) {
    throw new Error('Both Findings and Impression must be entered manually by the authorized professional.');
  }

  const nowIso = new Date().toISOString();
  const reportId =
    existingReport?.id || `img-rpt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const report: ImagingReportRecord = {
    id: reportId,
    reportNumber: existingReport?.reportNumber || reportNumber,
    orderId: order.id,
    orderNumber: order.orderNumber,
    appointmentId: order.appointmentId,
    patientId: order.patientId,
    patientCode: order.patientCode,
    patientName: order.patientName,
    consultationId: order.consultationId,
    doctorId: order.doctorId,
    doctorName: order.doctorName,
    modality: order.studies[0]?.modality || 'Other',
    studySummary: order.studies.map((s) => `${s.testCode} (${s.testName})`).join(', '),
    bodyRegion: Array.from(new Set(order.studies.map((s) => s.bodyRegion))).join(', '),
    orderingBranchId: order.orderingBranchId,
    performingBranchId: order.performingBranchId,
    assignedFacility: order.assignedFacility,
    findings: cleanFindings,
    impression: cleanImpression,
    internalTechnologistNotes: internalTechnologistNotes?.trim() || undefined,
    verificationStatus: 'Draft',
    authoredByUid: actor.uid,
    authoredByName: actor.name,
    authoredByRole: actor.role,
    authoredAt: nowIso,
    releasedToPatient: false,
    attachments: existingReport?.attachments || [],
    revisionNumber: existingReport?.revisionNumber || 1,
    revisionHistory: existingReport?.revisionHistory || [],
    createdAt: existingReport?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  const event: ImagingWorkflowEvent = {
    timestamp: nowIso,
    status: 'Report Drafted',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    notes: `Report ${report.reportNumber} drafted (unverified)`,
  };

  const updatedOrder: ImagingOrder = {
    ...order,
    status: 'Report Drafted',
    reportId: report.id,
    workflowHistory:
      order.status === 'Report Drafted'
        ? order.workflowHistory
        : [...(order.workflowHistory || []), event],
    updatedAt: nowIso,
  };

  return { report, updatedOrder };
}

export function verifyImagingReportByDoctor(params: {
  actor: RadiologyActor;
  report: ImagingReportRecord;
  order: ImagingOrder;
  releaseToPatient: boolean;
}): { report: ImagingReportRecord; updatedOrder: ImagingOrder } {
  const { actor, report, order, releaseToPatient } = params;
  if (!canVerifyImagingReport(actor)) {
    throw new Error('Only an active Doctor / authorized Radiologist can verify imaging reports.');
  }
  if (!report.findings.trim() || !report.impression.trim()) {
    throw new Error('Findings and Impression cannot be empty when verifying a report.');
  }

  const nowIso = new Date().toISOString();
  const nextOrderStatus: ImagingWorkflowStatus = releaseToPatient
    ? 'Released to Patient'
    : 'Report Verified';

  const updatedReport: ImagingReportRecord = {
    ...report,
    verificationStatus: 'Verified',
    verifiedByUid: actor.uid,
    verifiedByName: actor.name,
    verifiedAt: nowIso,
    originalVerifiedByName: report.originalVerifiedByName || actor.name,
    originalVerifiedAt: report.originalVerifiedAt || nowIso,
    releasedToPatient: Boolean(releaseToPatient),
    releasedAt: releaseToPatient ? nowIso : undefined,
    releasedByUid: releaseToPatient ? actor.uid : undefined,
    releasedByName: releaseToPatient ? actor.name : undefined,
    updatedAt: nowIso,
  };

  const events: ImagingWorkflowEvent[] = [
    {
      timestamp: nowIso,
      status: 'Report Verified',
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      notes: `Verified by ${actor.name}`,
    },
  ];
  if (releaseToPatient) {
    events.push({
      timestamp: nowIso,
      status: 'Released to Patient',
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      notes: `Released to Patient Portal by ${actor.name}`,
    });
  }

  const updatedOrder: ImagingOrder = {
    ...order,
    status: nextOrderStatus,
    reportId: updatedReport.id,
    workflowHistory: [...(order.workflowHistory || []), ...events],
    updatedAt: nowIso,
  };

  return { report: updatedReport, updatedOrder };
}

export function amendVerifiedImagingReport(params: {
  actor: RadiologyActor;
  report: ImagingReportRecord;
  order: ImagingOrder;
  findings: string;
  impression: string;
  amendmentReason: string;
  reverifyAndKeepRelease?: boolean;
}): { report: ImagingReportRecord; updatedOrder: ImagingOrder } {
  const {
    actor,
    report,
    order,
    findings,
    impression,
    amendmentReason,
    reverifyAndKeepRelease = true,
  } = params;

  if (!canVerifyImagingReport(actor)) {
    throw new Error('Only an active Doctor / authorized Radiologist can amend a verified imaging report.');
  }
  if (report.verificationStatus !== 'Verified') {
    throw new Error('Only verified imaging reports require a revision-preserving amendment.');
  }

  const cleanReason = amendmentReason.trim();
  if (cleanReason.length < 5) {
    throw new Error('Amendment reason (at least 5 characters) is mandatory.');
  }
  const cleanFindings = findings.trim();
  const cleanImpression = impression.trim();
  if (cleanFindings.length < 3 || cleanImpression.length < 3) {
    throw new Error('Amended Findings and Impression cannot be empty.');
  }

  const nowIso = new Date().toISOString();
  const snapshot: ImagingReportRevision = {
    revisionNumber: report.revisionNumber || 1,
    amendedAt: nowIso,
    amendedByUid: actor.uid,
    amendedByName: actor.name,
    reviewerUid: actor.uid,
    reviewerName: actor.name,
    reviewedAt: nowIso,
    reason: cleanReason,
    previousFindings: report.findings,
    previousImpression: report.impression,
    previousVerificationStatus: report.verificationStatus,
    previousVerifiedByUid: report.verifiedByUid,
    previousVerifiedByName: report.verifiedByName,
    previousVerifiedAt: report.verifiedAt,
  };

  const keepReleased = reverifyAndKeepRelease && report.releasedToPatient;
  const nextOrderStatus: ImagingWorkflowStatus = reverifyAndKeepRelease
    ? keepReleased
      ? 'Released to Patient'
      : 'Report Verified'
    : 'Report Drafted';

  const updatedReport: ImagingReportRecord = {
    ...report,
    findings: cleanFindings,
    impression: cleanImpression,
    verificationStatus: reverifyAndKeepRelease ? 'Verified' : 'Draft',
    verifiedByUid: reverifyAndKeepRelease ? actor.uid : undefined,
    verifiedByName: reverifyAndKeepRelease ? actor.name : undefined,
    verifiedAt: reverifyAndKeepRelease ? nowIso : undefined,
    releasedToPatient: keepReleased,
    releasedAt: keepReleased ? nowIso : undefined,
    releasedByUid: keepReleased ? actor.uid : undefined,
    releasedByName: keepReleased ? actor.name : undefined,
    isAmended: true,
    amendedByUid: actor.uid,
    amendedByName: actor.name,
    amendedAt: nowIso,
    lastAmendmentReason: cleanReason,
    revisionNumber: (report.revisionNumber || 1) + 1,
    revisionHistory: [...(report.revisionHistory || []), snapshot],
    updatedAt: nowIso,
  };

  const event: ImagingWorkflowEvent = {
    timestamp: nowIso,
    status: nextOrderStatus,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    notes: `Report amended (Rev #${updatedReport.revisionNumber}): ${cleanReason}`,
  };

  const updatedOrder: ImagingOrder = {
    ...order,
    status: nextOrderStatus,
    workflowHistory: [...(order.workflowHistory || []), event],
    updatedAt: nowIso,
  };

  return { report: updatedReport, updatedOrder };
}

export function attachDocumentToImagingReport(params: {
  actor: RadiologyActor;
  report: ImagingReportRecord;
  attachment: ImagingReportAttachmentRef;
}): ImagingReportRecord {
  const { actor, report, attachment } = params;
  if (!canAuthorImagingReport(actor)) {
    throw new Error('Authorized clinical or imaging staff required to attach imaging report files.');
  }
  const existing = report.attachments || [];
  if (existing.some((a) => a.documentId === attachment.documentId)) {
    return report;
  }
  return {
    ...report,
    attachments: [...existing, attachment],
    updatedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// 6. PATIENT PORTAL ISOLATION & ROLE REDACTION
// ---------------------------------------------------------------------------

export function filterImagingAppointmentsForPatient(
  appointments: ImagingAppointment[],
  patientId: string | undefined
): ImagingAppointment[] {
  if (!patientId) return [];
  return appointments.filter(
    (a) =>
      a.patientId === patientId &&
      ['Scheduled', 'Confirmed', 'Checked In', 'Rescheduled', 'Completed'].includes(a.status)
  );
}

export function filterReleasedImagingReportsForPatient(
  reports: ImagingReportRecord[],
  patientId: string | undefined
): ImagingReportRecord[] {
  if (!patientId) return [];
  return reports
    .filter(
      (r) =>
        r.patientId === patientId &&
        r.verificationStatus === 'Verified' &&
        r.releasedToPatient === true
    )
    .map((r) => ({
      ...r,
      internalTechnologistNotes: undefined,
      attachments: (r.attachments || []).filter((att) => att.patientApproved),
    }));
}

export function redactImagingOrderForRole(
  order: ImagingOrder,
  actor: RadiologyActor | null | undefined
): ImagingOrder | null {
  if (!isActiveStaff(actor) || actor.role === 'Accountant') return null;
  if (canViewImagingClinicalDetails(actor)) return order;
  // Receptionist sees scheduling/billing metadata only — no clinical indication
  return {
    ...order,
    clinicalIndication: '[Restricted clinical indication]',
  };
}

export function redactImagingReportForRole(
  report: ImagingReportRecord,
  actor: RadiologyActor | null | undefined
): ImagingReportRecord | null {
  if (!canViewImagingClinicalDetails(actor)) return null;
  return report;
}

// ---------------------------------------------------------------------------
// 7. INTEGER-PAISE BILLING INTEGRATION
// ---------------------------------------------------------------------------

export function computeImagingOrderTotalsPaise(order: ImagingOrder): {
  subtotalPaise: number;
  taxPaise: number;
  grandTotalPaise: number;
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
  description: string;
} {
  let subtotalPaise = 0;
  let taxPaise = 0;

  for (const study of order.studies) {
    const linePaise = Math.max(0, toPaise(study.unitPrice));
    const lineTaxPaise = Math.round((linePaise * Math.max(0, study.taxPercent || 0)) / 100);
    subtotalPaise += linePaise;
    taxPaise += lineTaxPaise;
  }

  const grandTotalPaise = subtotalPaise + taxPaise;
  const description = `Imaging Order ${order.orderNumber}: ${order.studies
    .map((s) => `${s.testCode} (${s.testName})`)
    .join(', ')}`;

  return {
    subtotalPaise,
    taxPaise,
    grandTotalPaise,
    subtotal: fromPaise(subtotalPaise),
    taxAmount: fromPaise(taxPaise),
    grandTotal: fromPaise(grandTotalPaise),
    description,
  };
}

export function computeConsultationPlusImagingTotalsPaise(params: {
  consultationFeeInr: number;
  order: ImagingOrder;
  discountInr?: number;
}): {
  consultationPaise: number;
  imagingSubtotalPaise: number;
  imagingTaxPaise: number;
  subtotalPaise: number;
  discountPaise: number;
  grandTotalPaise: number;
  grandTotal: number;
} {
  const consultationPaise = Math.max(0, toPaise(params.consultationFeeInr));
  const img = computeImagingOrderTotalsPaise(params.order);
  const subtotalPaise = consultationPaise + img.subtotalPaise;
  const discountPaise = Math.min(subtotalPaise, Math.max(0, toPaise(params.discountInr || 0)));
  const grandTotalPaise = Math.max(0, subtotalPaise - discountPaise + img.taxPaise);
  return {
    consultationPaise,
    imagingSubtotalPaise: img.subtotalPaise,
    imagingTaxPaise: img.taxPaise,
    subtotalPaise,
    discountPaise,
    grandTotalPaise,
    grandTotal: fromPaise(grandTotalPaise),
  };
}

export function validateImagingOrderForBilling(params: {
  order: ImagingOrder;
  existingInvoices: Invoice[];
  billingBranchId: string;
  allowCrossBranch?: boolean;
}): { valid: boolean; reason?: string } {
  const { order, existingInvoices, billingBranchId, allowCrossBranch = false } = params;
  if (order.status === 'Cancelled') {
    return {
      valid: false,
      reason: `Imaging order ${order.orderNumber} is Cancelled and cannot be billed.`,
    };
  }
  const activeExisting = existingInvoices.find(
    (inv) =>
      inv.imagingOrderId === order.id &&
      inv.status !== 'Cancelled' &&
      inv.paymentStatus !== 'Cancelled'
  );
  if (order.billingStatus === 'Billed' || activeExisting) {
    return {
      valid: false,
      reason: `Duplicate charge prevented: imaging order ${order.orderNumber} is already billed under invoice ${
        activeExisting?.invoiceNumber || order.billedInvoiceNumber || order.billedInvoiceId
      }.`,
    };
  }

  const resolvedBillBranch = resolveRecordBranchId(billingBranchId);
  const resolvedPerfBranch = resolveRecordBranchId(order.performingBranchId);
  const resolvedOrdBranch = resolveRecordBranchId(order.orderingBranchId);
  if (
    resolvedBillBranch !== resolvedPerfBranch &&
    resolvedBillBranch !== resolvedOrdBranch &&
    !allowCrossBranch
  ) {
    return {
      valid: false,
      reason: `Billing branch (${resolvedBillBranch}) differs from imaging performing branch (${resolvedPerfBranch}). Enable cross-branch override (Admin only) or switch branch.`,
    };
  }

  return { valid: true };
}
