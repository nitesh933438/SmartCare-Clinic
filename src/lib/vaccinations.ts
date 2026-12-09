/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Appointment,
  Medicine,
  MedicineBatch,
  Patient,
  PreVaccinationChecklistItem,
  StaffRole,
  StockMovementRecord,
  VaccinationConsentHistoryEntry,
  VaccinationDoseStatus,
  VaccinationRecord,
  VaccineAdministrationRoute,
  VaccineCatalogueItem,
} from '../types/clinic';
import { DEFAULT_BRANCH_ID, resolveRecordBranchId } from './branchIsolation';

export interface VaccinationActor {
  uid: string;
  name: string;
  role: StaffRole;
  status: string;
  branchId?: string;
  branchIds?: string[];
}

function isActiveStaff(actor: VaccinationActor | null | undefined): actor is VaccinationActor {
  return Boolean(actor && actor.uid && actor.status === 'active');
}

export function isVaccinationDoctor(actor: VaccinationActor | null | undefined): boolean {
  return isActiveStaff(actor) && (actor.role === 'Doctor' || actor.role === 'Admin');
}

export function canManageVaccineCatalogue(actor: VaccinationActor | null | undefined): boolean {
  return isActiveStaff(actor) && (actor.role === 'Admin' || actor.role === 'Doctor');
}

export function canScheduleVaccination(actor: VaccinationActor | null | undefined): boolean {
  return (
    isActiveStaff(actor) &&
    (actor.role === 'Doctor' || actor.role === 'Receptionist' || actor.role === 'Admin')
  );
}

export function canAuthorizeVaccination(actor: VaccinationActor | null | undefined): boolean {
  return isVaccinationDoctor(actor);
}

export function canAdministerVaccination(actor: VaccinationActor | null | undefined): boolean {
  return (
    isActiveStaff(actor) &&
    (actor.role === 'Doctor' || actor.role === 'Admin' || actor.role === 'Pharmacist')
  );
}

export function canViewVaccinationClinicalDetails(
  actor: VaccinationActor | null | undefined
): boolean {
  if (!isActiveStaff(actor)) return false;
  if (actor.role === 'Accountant') return false;
  return true;
}

export function canAccessVaccinationBranch(
  actor: VaccinationActor | null | undefined,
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
// 1. VACCINE CATALOGUE VALIDATION & DOCTOR APPROVAL
// ---------------------------------------------------------------------------

export function validateVaccineCatalogueItem(input: {
  name: string;
  description?: string;
  manufacturer: string;
  targetDisease: string;
  totalDosesInSeries: number;
  recommendedIntervalDays?: number;
  minAgeDays?: number;
  maxAgeDays?: number;
  eligibilityNotes?: string;
  storageTemperatureGuidance?: string;
  routeOfAdministration: VaccineAdministrationRoute;
  standardSite: string;
  vaccineChargePaise?: number;
  administrationChargePaise?: number;
  billingAmountPaise: number;
  linkedMedicineId?: string;
}): {
  name: string;
  description: string;
  manufacturer: string;
  targetDisease: string;
  totalDosesInSeries: number;
  recommendedIntervalDays?: number;
  minAgeDays?: number;
  maxAgeDays?: number;
  eligibilityNotes: string;
  storageTemperatureGuidance: string;
  routeOfAdministration: VaccineAdministrationRoute;
  standardSite: string;
  vaccineChargePaise: number;
  administrationChargePaise: number;
  billingAmountPaise: number;
  linkedMedicineId?: string;
} {
  const name = input.name.trim();
  if (name.length < 3) {
    throw new Error('Vaccine name must be at least 3 characters.');
  }
  const manufacturer = input.manufacturer.trim();
  if (!manufacturer) {
    throw new Error('Vaccine manufacturer cannot be empty.');
  }
  const targetDisease = input.targetDisease.trim();
  if (!targetDisease) {
    throw new Error('Target disease cannot be empty.');
  }
  const totalDosesInSeries = Number(input.totalDosesInSeries);
  if (!Number.isInteger(totalDosesInSeries) || totalDosesInSeries < 1 || totalDosesInSeries > 10) {
    throw new Error('Total doses in series must be an integer between 1 and 10.');
  }

  let recommendedIntervalDays: number | undefined = undefined;
  if (input.recommendedIntervalDays !== undefined && input.recommendedIntervalDays !== null) {
    const interval = Number(input.recommendedIntervalDays);
    if (isNaN(interval) || interval < 0) {
      throw new Error('Recommended interval days cannot be negative.');
    }
    recommendedIntervalDays = interval;
  }

  const hasSplitCharges =
    input.vaccineChargePaise !== undefined || input.administrationChargePaise !== undefined;
  const vaccineChargePaise = hasSplitCharges
    ? Math.round(Number(input.vaccineChargePaise ?? 0))
    : Math.round(Number(input.billingAmountPaise));
  const administrationChargePaise = hasSplitCharges
    ? Math.round(Number(input.administrationChargePaise ?? 0))
    : 0;

  if (isNaN(vaccineChargePaise) || vaccineChargePaise < 0) {
    throw new Error('Vaccine fee in paise cannot be negative.');
  }
  if (isNaN(administrationChargePaise) || administrationChargePaise < 0) {
    throw new Error('Administration fee in paise cannot be negative.');
  }

  const billingAmountPaise = hasSplitCharges
    ? vaccineChargePaise + administrationChargePaise
    : Math.round(Number(input.billingAmountPaise));

  if (isNaN(billingAmountPaise) || billingAmountPaise < 0) {
    throw new Error('Billing amount in paise cannot be negative.');
  }

  if (
    input.minAgeDays !== undefined &&
    input.maxAgeDays !== undefined &&
    Number(input.minAgeDays) > Number(input.maxAgeDays)
  ) {
    throw new Error('Minimum age guidance cannot exceed maximum age guidance.');
  }

  return {
    name,
    description: input.description?.trim() || `Vaccine immunization for ${targetDisease}.`,
    manufacturer,
    targetDisease,
    totalDosesInSeries,
    recommendedIntervalDays,
    minAgeDays:
      input.minAgeDays !== undefined && input.minAgeDays !== null
        ? Number(input.minAgeDays)
        : undefined,
    maxAgeDays:
      input.maxAgeDays !== undefined && input.maxAgeDays !== null
        ? Number(input.maxAgeDays)
        : undefined,
    eligibilityNotes: input.eligibilityNotes?.trim() || 'Standard clinical screening applies.',
    storageTemperatureGuidance:
      input.storageTemperatureGuidance?.trim() || '2°C to 8°C (Cold Chain Maintained)',
    routeOfAdministration: input.routeOfAdministration || 'Intramuscular',
    standardSite: input.standardSite.trim() || 'Left Deltoid',
    vaccineChargePaise,
    administrationChargePaise,
    billingAmountPaise,
    linkedMedicineId: input.linkedMedicineId?.trim() || undefined,
  };
}

export function approveVaccineCatalogueItem(params: {
  item: VaccineCatalogueItem;
  doctorActor: VaccinationActor;
  nowIso?: string;
}): VaccineCatalogueItem {
  if (!isVaccinationDoctor(params.doctorActor)) {
    throw new Error(
      'Unauthorized: Clinical vaccine configuration must be reviewed and approved by an active Doctor or Admin.'
    );
  }
  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...params.item,
    doctorApproved: true,
    reviewedByDoctorUid: params.doctorActor.uid,
    reviewedByDoctorName: params.doctorActor.name,
    reviewedAt: nowIso,
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// 2. BATCH INVENTORY INTEGRATION & RESTRICTIONS
// ---------------------------------------------------------------------------

export function validateVaccineBatchAvailability(
  batch: MedicineBatch | null | undefined,
  currentDateStr: string,
  requiredBranchId?: string
): { isValid: boolean; errorMessage?: string } {
  if (!batch) {
    return {
      isValid: false,
      errorMessage: 'Vaccine batch record not found in pharmacy inventory.',
    };
  }
  if (requiredBranchId) {
    const batchBranch = resolveRecordBranchId(batch.branchId);
    const targetBranch = resolveRecordBranchId(requiredBranchId);
    if (batchBranch !== targetBranch) {
      return {
        isValid: false,
        errorMessage: `Branch Mismatch: Vaccine batch ${batch.batchNumber} belongs to ${batchBranch}, not ${targetBranch}.`,
      };
    }
  }
  if (batch.recalled) {
    return {
      isValid: false,
      errorMessage: `Recall Alert: Vaccine batch ${batch.batchNumber} has been recalled (${batch.recallReason || 'Safety alert'}) and cannot be administered.`,
    };
  }
  if (batch.quarantined) {
    return {
      isValid: false,
      errorMessage: `Quarantine Alert: Vaccine batch ${batch.batchNumber} is currently quarantined and cannot be administered.`,
    };
  }
  if (batch.expiryDate && batch.expiryDate < currentDateStr) {
    return {
      isValid: false,
      errorMessage: `Expiry Alert: Vaccine batch ${batch.batchNumber} expired on ${batch.expiryDate}. Administration prohibited.`,
    };
  }
  if (batch.stock <= 0) {
    return {
      isValid: false,
      errorMessage: `Stock Alert: Vaccine batch ${batch.batchNumber} has 0 available doses.`,
    };
  }

  return { isValid: true };
}

export function findEligibleVaccineBatches(params: {
  batches: MedicineBatch[];
  medicines: Medicine[];
  catalogueItem?: VaccineCatalogueItem | null;
  branchId: string;
  currentDateStr: string;
}): {
  eligible: MedicineBatch[];
  blocked: Array<{ batch: MedicineBatch; reason: string }>;
} {
  const { batches, medicines, catalogueItem, branchId, currentDateStr } = params;
  const resolvedBranch = resolveRecordBranchId(branchId);

  const vaccineMedicineIds = new Set(
    medicines.filter((m) => m.category === 'Vaccines').map((m) => m.id)
  );
  if (catalogueItem?.linkedMedicineId) {
    vaccineMedicineIds.add(catalogueItem.linkedMedicineId);
  }

  const candidateBatches = batches.filter((b) => {
    if (catalogueItem?.linkedMedicineId) {
      return b.medicineId === catalogueItem.linkedMedicineId;
    }
    if (catalogueItem?.name) {
      const catName = catalogueItem.name.toLowerCase();
      const bName = b.medicineName.toLowerCase();
      return (
        vaccineMedicineIds.has(b.medicineId) ||
        bName.includes(catName.split(' ')[0]) ||
        catName.includes(bName.split(' ')[0])
      );
    }
    return vaccineMedicineIds.has(b.medicineId);
  });

  const eligible: MedicineBatch[] = [];
  const blocked: Array<{ batch: MedicineBatch; reason: string }> = [];

  for (const batch of candidateBatches) {
    const check = validateVaccineBatchAvailability(batch, currentDateStr, resolvedBranch);
    if (check.isValid) {
      eligible.push(batch);
    } else if (check.errorMessage) {
      blocked.push({ batch, reason: check.errorMessage });
    }
  }

  // FEFO sort (First Expiry, First Out)
  eligible.sort((a, b) => (a.expiryDate || '').localeCompare(b.expiryDate || ''));

  return { eligible, blocked };
}

// ---------------------------------------------------------------------------
// 3. VACCINATION SCHEDULING & DUPLICATE / CONFLICT PREVENTION
// ---------------------------------------------------------------------------

export const DEFAULT_VACCINATION_CHECKLIST: PreVaccinationChecklistItem[] = [
  { id: 'vchk-1', label: 'Patient Identity & Date of Birth Verified', verified: false },
  {
    id: 'vchk-2',
    label: 'Vaccine Vial & Cold Chain Integrity Confirmed (2°C-8°C)',
    verified: false,
  },
  { id: 'vchk-3', label: 'Batch Expiry & Non-Recall Status Inspected', verified: false },
  { id: 'vchk-4', label: 'Allergy & Severe Adverse Reaction History Screened', verified: false },
  { id: 'vchk-5', label: 'Informed Consent Acknowledged by Patient/Guardian', verified: false },
];

function extractDateAndTime(scheduledDateTime: string): { date: string; hhmm: string } {
  const parts = scheduledDateTime.split('T');
  return {
    date: parts[0] || '',
    hhmm: (parts[1] || '').slice(0, 5),
  };
}

export function buildVaccinationScheduleRecord(params: {
  actor: VaccinationActor;
  vaccinationNumber: string;
  patient: Patient;
  catalogueItem: VaccineCatalogueItem;
  doseNumber: number;
  scheduledDateTime: string;
  doctorId?: string;
  doctorName?: string;
  linkedAppointmentId?: string;
  medicineId?: string;
  branchId?: string;
  existingRecords: VaccinationRecord[];
  existingAppointments?: Appointment[];
  idempotencyKey?: string;
  allowConflict?: boolean;
}): { record: VaccinationRecord; wasIdempotentHit: boolean } {
  const {
    actor,
    vaccinationNumber,
    patient,
    catalogueItem,
    doseNumber,
    scheduledDateTime,
    doctorId,
    doctorName,
    linkedAppointmentId,
    medicineId,
    branchId,
    existingRecords,
    existingAppointments = [],
    idempotencyKey,
    allowConflict = false,
  } = params;

  if (!canScheduleVaccination(actor)) {
    throw new Error(
      'Unauthorized: Staff role lacks permission to schedule vaccination appointments.'
    );
  }
  if (patient.status === 'Archived') {
    throw new Error(`Cannot schedule vaccination for archived patient ${patient.name}.`);
  }
  if (!catalogueItem.active) {
    throw new Error(`Vaccine "${catalogueItem.name}" is currently inactive in the catalogue.`);
  }
  if (catalogueItem.doctorApproved === false) {
    throw new Error(
      `Clinical Approval Required: Vaccine "${catalogueItem.name}" must be approved by a Doctor before scheduling.`
    );
  }
  if (!Number.isInteger(doseNumber) || doseNumber < 1 || doseNumber > catalogueItem.totalDosesInSeries) {
    throw new Error(
      `Dose number must be between 1 and ${catalogueItem.totalDosesInSeries} for ${catalogueItem.name}.`
    );
  }
  if (!scheduledDateTime || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(scheduledDateTime)) {
    throw new Error('Scheduled date and time must be provided in YYYY-MM-DDTHH:mm format.');
  }

  const resolvedBranch = resolveRecordBranchId(branchId || actor.branchId || DEFAULT_BRANCH_ID);
  if (!canAccessVaccinationBranch(actor, resolvedBranch)) {
    throw new Error(`Branch Access Denied: Cannot schedule vaccination for branch ${resolvedBranch}.`);
  }

  if (idempotencyKey) {
    const existing = existingRecords.find((r) => r.idempotencyKey === idempotencyKey);
    if (existing) {
      return { record: existing, wasIdempotentHit: true };
    }
  }

  // Prevent duplicate active vaccination for same patient, vaccine, and dose number
  const duplicateDose = existingRecords.find((r) => {
    if (r.status === 'Cancelled' || r.status === 'Missed') return false;
    return (
      r.patientId === patient.id &&
      r.catalogueItemId === catalogueItem.id &&
      r.doseNumber === doseNumber
    );
  });
  if (duplicateDose) {
    throw new Error(
      `Duplicate Dose Alert: Patient ${patient.name} already has Dose ${doseNumber} of ${catalogueItem.name} (${duplicateDose.vaccinationNumber}, Status: ${duplicateDose.status}).`
    );
  }

  // Prevent schedule time collision for same patient & same doctor
  if (!allowConflict) {
    const patientTimeCollision = existingRecords.find((r) => {
      if (r.status === 'Cancelled' || r.status === 'Missed') return false;
      return r.patientId === patient.id && r.scheduledDateTime === scheduledDateTime;
    });
    if (patientTimeCollision) {
      throw new Error(
        `Scheduling Conflict: Patient already has a vaccination (${patientTimeCollision.vaccinationNumber}) scheduled at ${scheduledDateTime}.`
      );
    }

    const cleanDoctorName = (doctorName || '').trim();
    if (doctorId || cleanDoctorName) {
      const doctorTimeCollision = existingRecords.find((r) => {
        if (r.status === 'Cancelled' || r.status === 'Missed') return false;
        const matchesDoctor =
          (doctorId && r.doctorId === doctorId) ||
          (cleanDoctorName &&
            r.doctorName &&
            r.doctorName.toLowerCase() === cleanDoctorName.toLowerCase());
        return Boolean(matchesDoctor && r.scheduledDateTime === scheduledDateTime);
      });
      if (doctorTimeCollision) {
        throw new Error(
          `Doctor Schedule Conflict: ${cleanDoctorName || doctorId} already has vaccination ${doctorTimeCollision.vaccinationNumber} scheduled at ${scheduledDateTime}.`
        );
      }

      // Also guard against same-doctor exact-minute OPD appointment clash if appointments provided
      const { date, hhmm } = extractDateAndTime(scheduledDateTime);
      const opdClash = existingAppointments.find((a) => {
        if (a.status === 'Cancelled' || a.status === 'Completed') return false;
        if (linkedAppointmentId && a.id === linkedAppointmentId) return false;
        const sameDoctor =
          (doctorId && a.doctorId === doctorId) ||
          (cleanDoctorName && a.doctorName.toLowerCase() === cleanDoctorName.toLowerCase());
        if (!sameDoctor || a.date !== date) return false;
        return a.time.startsWith(hhmm);
      });
      if (opdClash) {
        throw new Error(
          `Doctor Schedule Conflict: ${cleanDoctorName || doctorId} has an OPD appointment (${opdClash.id}) at ${date} ${opdClash.time}.`
        );
      }
    }
  }

  const nowIso = new Date().toISOString();
  const recordId = idempotencyKey
    ? `vac_${idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)}`
    : `vac-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const vaccineChargePaise =
    catalogueItem.vaccineChargePaise ?? catalogueItem.billingAmountPaise;
  const administrationChargePaise = catalogueItem.administrationChargePaise ?? 0;
  const billingAmountPaise =
    catalogueItem.billingAmountPaise ?? vaccineChargePaise + administrationChargePaise;

  const record: VaccinationRecord = {
    id: recordId,
    vaccinationNumber,
    patientId: patient.id,
    patientCode: patient.patientId,
    patientName: patient.name,
    patientPhone: patient.phone,
    patientBirthDate: `${patient.age}y`,
    catalogueItemId: catalogueItem.id,
    vaccineName: catalogueItem.name,
    targetDisease: catalogueItem.targetDisease,
    doseNumber,
    totalDosesInSeries: catalogueItem.totalDosesInSeries,
    scheduledDateTime,
    status: 'Scheduled',
    ...(doctorId ? { doctorId } : {}),
    ...(doctorName?.trim() ? { doctorName: doctorName.trim() } : {}),
    ...(linkedAppointmentId ? { linkedAppointmentId } : {}),
    ...(medicineId || catalogueItem.linkedMedicineId
      ? { medicineId: medicineId || catalogueItem.linkedMedicineId }
      : {}),
    route: catalogueItem.routeOfAdministration,
    branchId: resolvedBranch,
    consentRequired: true,
    consentObtained: false,
    consentWithdrawn: false,
    consentHistory: [],
    safetyChecklist: DEFAULT_VACCINATION_CHECKLIST.map((c) => ({ ...c })),
    vaccineChargePaise,
    administrationChargePaise,
    billingAmountPaise,
    billingStatus: 'Unbilled',
    amendmentHistory: [],
    ...(idempotencyKey ? { idempotencyKey } : {}),
    releasedToPatient: true,
    createdAt: nowIso,
    createdByUid: actor.uid,
    createdByName: actor.name,
    updatedAt: nowIso,
  };

  return { record, wasIdempotentHit: false };
}

// ---------------------------------------------------------------------------
// 4. CONSENT GRANT/WITHDRAWAL, CHECKLIST, STATUS & RESCHEDULE
// ---------------------------------------------------------------------------

export function recordVaccinationConsentChange(params: {
  record: VaccinationRecord;
  actor: VaccinationActor;
  action: 'Granted' | 'Withdrawn';
  acknowledgedBy: string;
  relationship: 'Self' | 'Parent' | 'Guardian';
  notes?: string;
  nowIso?: string;
}): VaccinationRecord {
  const { record, actor, action, acknowledgedBy, relationship, notes } = params;
  if (!canScheduleVaccination(actor) && !canAdministerVaccination(actor)) {
    throw new Error('Unauthorized: Staff lacks permission to update vaccination consent.');
  }
  if (!canAccessVaccinationBranch(actor, record.branchId)) {
    throw new Error('Branch Access Denied: Cannot update consent for another branch.');
  }
  if (record.status === 'Administered' || record.status === 'Cancelled') {
    throw new Error(
      `Cannot alter consent after vaccination record is ${record.status}.`
    );
  }
  const cleanAck = acknowledgedBy.trim();
  if (cleanAck.length < 2) {
    throw new Error('Name of patient/guardian acknowledging consent is required.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const entry: VaccinationConsentHistoryEntry = {
    action,
    timestamp: nowIso,
    acknowledgedBy: cleanAck,
    relationship,
    recordedByUid: actor.uid,
    recordedByName: actor.name,
    ...(notes?.trim() ? { notes: notes.trim() } : {}),
  };

  const nextChecklist = record.safetyChecklist.map((item) =>
    item.id === 'vchk-5'
      ? {
          ...item,
          verified: action === 'Granted',
          notes:
            action === 'Granted'
              ? `Consent granted by ${cleanAck} (${relationship})`
              : `Consent withdrawn by ${cleanAck} (${relationship})`,
        }
      : item
  );

  return {
    ...record,
    consentObtained: action === 'Granted',
    consentWithdrawn: action === 'Withdrawn',
    consentObtainedAt: action === 'Granted' ? nowIso : record.consentObtainedAt,
    consentWithdrawnAt: action === 'Withdrawn' ? nowIso : undefined,
    consentId:
      record.consentId || `vconsent_${record.id}_${nowIso.slice(0, 10)}`,
    consentAcknowledgedBy: cleanAck,
    consentRelationship: relationship,
    consentNotes: notes?.trim() || record.consentNotes,
    consentHistory: [...(record.consentHistory || []), entry],
    safetyChecklist: nextChecklist,
    updatedAt: nowIso,
  };
}

export function updateVaccinationChecklistItem(params: {
  record: VaccinationRecord;
  actor: VaccinationActor;
  itemId: string;
  verified: boolean;
  notes?: string;
}): VaccinationRecord {
  const { record, actor, itemId, verified, notes } = params;
  if (!canScheduleVaccination(actor) && !canAdministerVaccination(actor)) {
    throw new Error('Unauthorized: Staff lacks permission to update safety checklist.');
  }
  if (!canAccessVaccinationBranch(actor, record.branchId)) {
    throw new Error('Branch Access Denied: Cannot update checklist for another branch.');
  }
  if (record.status === 'Administered' || record.status === 'Cancelled') {
    throw new Error(`Cannot modify checklist on ${record.status} vaccination record.`);
  }
  if (itemId === 'vchk-5' && verified && (!record.consentObtained || record.consentWithdrawn)) {
    throw new Error(
      'Consent check cannot be verified until patient/guardian informed consent is recorded and active.'
    );
  }

  return {
    ...record,
    safetyChecklist: record.safetyChecklist.map((item) =>
      item.id === itemId
        ? {
            ...item,
            verified,
            ...(notes !== undefined ? { notes: notes.trim() } : {}),
          }
        : item
    ),
    updatedAt: new Date().toISOString(),
  };
}

export function updateVaccinationStatusHelper(params: {
  record: VaccinationRecord;
  actor: VaccinationActor;
  nextStatus: 'Confirmed' | 'Missed' | 'Cancelled';
  reason?: string;
  nowIso?: string;
}): VaccinationRecord {
  const { record, actor, nextStatus, reason } = params;
  if (!canScheduleVaccination(actor) && !canAdministerVaccination(actor)) {
    throw new Error('Unauthorized: Staff lacks permission to update vaccination status.');
  }
  if (!canAccessVaccinationBranch(actor, record.branchId)) {
    throw new Error('Branch Access Denied: Cannot modify vaccination from another branch.');
  }
  if (record.status === 'Administered') {
    throw new Error(
      `Administered vaccination (${record.vaccinationNumber}) cannot transition to ${nextStatus}; use clinical amendment if needed.`
    );
  }
  if (record.status === 'Cancelled') {
    throw new Error(`Cancelled vaccination (${record.vaccinationNumber}) cannot be transitioned.`);
  }
  if (nextStatus === 'Cancelled') {
    const cleanReason = (reason || '').trim();
    if (cleanReason.length < 5) {
      throw new Error('Cancellation reason must be at least 5 characters.');
    }
    const nowIso = params.nowIso || new Date().toISOString();
    return {
      ...record,
      status: 'Cancelled',
      cancellationReason: cleanReason,
      releasedToPatient: false,
      updatedAt: nowIso,
    };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...record,
    status: nextStatus,
    ...(reason?.trim() ? { clinicalNotes: reason.trim() } : {}),
    updatedAt: nowIso,
  };
}

export function rescheduleVaccinationRecordHelper(params: {
  record: VaccinationRecord;
  actor: VaccinationActor;
  newScheduledDateTime: string;
  existingRecords: VaccinationRecord[];
  doctorId?: string;
  doctorName?: string;
}): VaccinationRecord {
  const { record, actor, newScheduledDateTime, existingRecords, doctorId, doctorName } = params;
  if (!canScheduleVaccination(actor)) {
    throw new Error('Unauthorized: Staff lacks permission to reschedule vaccinations.');
  }
  if (!canAccessVaccinationBranch(actor, record.branchId)) {
    throw new Error('Branch Access Denied: Cannot reschedule vaccination from another branch.');
  }
  if (record.status === 'Administered' || record.status === 'Cancelled') {
    throw new Error(`Cannot reschedule a ${record.status} vaccination record.`);
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(newScheduledDateTime)) {
    throw new Error('New scheduled date/time must be in YYYY-MM-DDTHH:mm format.');
  }

  const targetDoctorId = doctorId ?? record.doctorId;
  const targetDoctorName = doctorName ?? record.doctorName;

  const patientConflict = existingRecords.find(
    (r) =>
      r.id !== record.id &&
      r.status !== 'Cancelled' &&
      r.status !== 'Missed' &&
      r.patientId === record.patientId &&
      r.scheduledDateTime === newScheduledDateTime
  );
  if (patientConflict) {
    throw new Error(
      `Scheduling Conflict: Patient already has vaccination ${patientConflict.vaccinationNumber} at ${newScheduledDateTime}.`
    );
  }

  if (targetDoctorId || targetDoctorName) {
    const doctorConflict = existingRecords.find((r) => {
      if (r.id === record.id || r.status === 'Cancelled' || r.status === 'Missed') return false;
      const sameDoc =
        (targetDoctorId && r.doctorId === targetDoctorId) ||
        (targetDoctorName &&
          r.doctorName &&
          r.doctorName.toLowerCase() === targetDoctorName.toLowerCase());
      return Boolean(sameDoc && r.scheduledDateTime === newScheduledDateTime);
    });
    if (doctorConflict) {
      throw new Error(
        `Doctor Schedule Conflict: ${targetDoctorName || targetDoctorId} already has vaccination ${doctorConflict.vaccinationNumber} at ${newScheduledDateTime}.`
      );
    }
  }

  return {
    ...record,
    scheduledDateTime: newScheduledDateTime,
    ...(targetDoctorId ? { doctorId: targetDoctorId } : {}),
    ...(targetDoctorName ? { doctorName: targetDoctorName } : {}),
    status: record.status === 'Missed' ? 'Scheduled' : record.status,
    updatedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// 5. VACCINATION ADMINISTRATION VALIDATION & ATOMIC INVENTORY DEDUCTION
// ---------------------------------------------------------------------------

export function validateAndRecordAdministration(params: {
  record: VaccinationRecord;
  actor: VaccinationActor;
  doctorAuthorizer: VaccinationActor;
  batch: MedicineBatch;
  manufacturer?: string;
  administeredAt?: string;
  administrationSite: string;
  route?: VaccineAdministrationRoute;
  doseVolumeMl?: string;
  screeningObservations?: string;
  clinicalNotes?: string;
  currentDateStr: string;
}): VaccinationRecord {
  const {
    record,
    actor,
    doctorAuthorizer,
    batch,
    manufacturer,
    administeredAt,
    administrationSite,
    route,
    doseVolumeMl,
    screeningObservations,
    clinicalNotes,
    currentDateStr,
  } = params;

  if (!canAdministerVaccination(actor)) {
    throw new Error('Unauthorized: Staff lacks permission to administer clinical vaccinations.');
  }
  if (!canAccessVaccinationBranch(actor, record.branchId)) {
    throw new Error(
      `Branch Access Denied: Actor cannot administer vaccinations for branch ${record.branchId}.`
    );
  }
  if (!isVaccinationDoctor(doctorAuthorizer)) {
    throw new Error(
      'Authorization Error: Clinical vaccination must be authorized by an active Doctor or Admin.'
    );
  }
  if (record.status === 'Administered') {
    throw new Error(`Vaccination record (${record.vaccinationNumber}) has already been administered.`);
  }
  if (record.status === 'Cancelled') {
    throw new Error(`Cannot administer cancelled vaccination (${record.vaccinationNumber}).`);
  }
  if (record.status === 'Missed') {
    throw new Error(
      `Cannot administer missed vaccination (${record.vaccinationNumber}); reschedule before administering.`
    );
  }
  if (record.consentWithdrawn || !record.consentObtained) {
    throw new Error(
      'Consent Error: Active patient or guardian informed consent is required before vaccine administration.'
    );
  }

  // Pre-administration safety checklist verification
  const unverifiedCheck = record.safetyChecklist.find((c) => !c.verified);
  if (unverifiedCheck) {
    throw new Error(
      `Safety Checklist Incomplete: "${unverifiedCheck.label}" must be verified prior to administration.`
    );
  }

  const cleanScreening = (screeningObservations || '').trim();
  if (cleanScreening.length < 3) {
    throw new Error(
      'Clinical Screening Required: Pre-administration screening observations must be documented.'
    );
  }

  // Verify batch status (branch, expiry, recall, quarantine, stock)
  const batchCheck = validateVaccineBatchAvailability(batch, currentDateStr, record.branchId);
  if (!batchCheck.isValid) {
    throw new Error(batchCheck.errorMessage);
  }

  const site = administrationSite.trim();
  if (!site) {
    throw new Error('Administration site (e.g. Left Deltoid, Right Deltoid) must be specified.');
  }

  const nowIso = new Date().toISOString();
  const adminTime = administeredAt || nowIso;

  return {
    ...record,
    status: 'Administered',
    medicineId: batch.medicineId || record.medicineId,
    batchId: batch.id,
    batchNumber: batch.batchNumber,
    batchExpiryDate: batch.expiryDate,
    manufacturer: manufacturer?.trim() || record.manufacturer || batch.medicineName,
    administeredAt: adminTime,
    administeredByUid: actor.uid,
    administeredByName: actor.name,
    administeredByRole: actor.role,
    administrationSite: site,
    route: route || record.route || 'Intramuscular',
    doseVolumeMl: doseVolumeMl?.trim() || '0.5 mL',
    authorizedByDoctorUid: doctorAuthorizer.uid,
    authorizedByDoctorName: doctorAuthorizer.name,
    authorizedAt: adminTime,
    screeningObservations: cleanScreening,
    clinicalNotes: clinicalNotes?.trim() || undefined,
    updatedAt: nowIso,
  };
}

export function buildVaccinationStockDeduction(params: {
  record: VaccinationRecord;
  batch: MedicineBatch;
  medicine?: Medicine | null;
  actor: VaccinationActor;
  nowIso?: string;
}): {
  updatedBatch: MedicineBatch;
  updatedMedicine?: Medicine;
  stockMovement: StockMovementRecord;
} {
  const { record, batch, medicine, actor } = params;
  if (batch.stock < 1) {
    throw new Error(`Stock Alert: Batch ${batch.batchNumber} has insufficient stock (< 1).`);
  }
  if (medicine && medicine.stock < 1) {
    throw new Error(`Stock Alert: Medicine ${medicine.name} has insufficient stock (< 1).`);
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const prevBatchStock = batch.stock;
  const newBatchStock = prevBatchStock - 1;

  const updatedBatch: MedicineBatch = {
    ...batch,
    stock: newBatchStock,
  };

  const updatedMedicine: Medicine | undefined = medicine
    ? {
        ...medicine,
        stock: Math.max(0, medicine.stock - 1),
      }
    : undefined;

  const stockMovement: StockMovementRecord = {
    id: `mov-vac-${record.id}`,
    medicineId: batch.medicineId,
    medicineName: batch.medicineName,
    batchId: batch.id,
    batchNumber: batch.batchNumber,
    expiryDate: batch.expiryDate,
    movementType: 'Vaccination',
    type: 'Vaccination',
    delta: -1,
    quantityDelta: -1,
    previousStock: prevBatchStock,
    newStock: newBatchStock,
    referenceType: 'vaccination',
    referenceId: record.id,
    reason: `Vaccine Dose ${record.doseNumber}/${record.totalDosesInSeries} administered (${record.vaccinationNumber})`,
    actorUid: actor.uid,
    performedByUid: actor.uid,
    actorName: actor.name,
    performedByName: actor.name,
    performedByRole: actor.role,
    createdAt: nowIso,
    branchId: resolveRecordBranchId(record.branchId),
  };

  return { updatedBatch, updatedMedicine, stockMovement };
}

// ---------------------------------------------------------------------------
// 6. BILLING PAYLOAD HELPER (INTEGER-PAISE & IDEMPOTENT)
// ---------------------------------------------------------------------------

export function buildVaccinationBillingPayload(params: {
  record: VaccinationRecord;
  catalogueItem?: VaccineCatalogueItem | null;
}): {
  idempotencyKey: string;
  vaccineChargeInr: number;
  administrationChargeInr: number;
  totalAmountInr: number;
  totalAmountPaise: number;
  lineSummary: string;
} {
  const { record, catalogueItem } = params;
  if (record.status === 'Cancelled') {
    throw new Error('Cannot generate a bill for a cancelled vaccination record.');
  }
  if (record.billingStatus === 'Billed' && record.billedInvoiceId) {
    throw new Error(
      `Duplicate Billing Blocked: Vaccination ${record.vaccinationNumber} is already billed under ${record.billedInvoiceNumber || record.billedInvoiceId}.`
    );
  }
  if (record.billingStatus === 'Waived') {
    throw new Error(`Vaccination ${record.vaccinationNumber} has been marked as Waived.`);
  }

  const vaccinePaise =
    record.vaccineChargePaise ??
    catalogueItem?.vaccineChargePaise ??
    record.billingAmountPaise;
  const adminPaise =
    record.administrationChargePaise ?? catalogueItem?.administrationChargePaise ?? 0;
  const totalAmountPaise = Math.max(0, Math.round(vaccinePaise + adminPaise));

  return {
    idempotencyKey: `vac-bill-${record.id}`,
    vaccineChargeInr: vaccinePaise / 100,
    administrationChargeInr: adminPaise / 100,
    totalAmountInr: totalAmountPaise / 100,
    totalAmountPaise,
    lineSummary: `${record.vaccineName} (Dose ${record.doseNumber}/${record.totalDosesInSeries})${
      record.batchNumber ? ` · Batch ${record.batchNumber}` : ''
    }`,
  };
}

// ---------------------------------------------------------------------------
// 7. DOCTOR-APPROVED NEXT-DOSE RECOMMENDATION
// ---------------------------------------------------------------------------

export function recommendNextVaccineDose(params: {
  record: VaccinationRecord;
  doctorActor: VaccinationActor;
  recommendedDate: string;
  notes?: string;
}): VaccinationRecord {
  const { record, doctorActor, recommendedDate, notes } = params;

  if (!isVaccinationDoctor(doctorActor)) {
    throw new Error(
      'Unauthorized: Only an active Doctor or Admin can recommend subsequent vaccination doses.'
    );
  }
  if (record.status !== 'Administered') {
    throw new Error('Cannot recommend next dose for an unadministered vaccination record.');
  }
  if (record.doseNumber >= record.totalDosesInSeries) {
    throw new Error(
      `Vaccine series completed (${record.doseNumber} of ${record.totalDosesInSeries} doses). No subsequent dose required.`
    );
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(recommendedDate)) {
    throw new Error('Recommended next dose date must be in YYYY-MM-DD format.');
  }

  const nowIso = new Date().toISOString();
  return {
    ...record,
    nextDoseRecommended: true,
    nextDoseNumber: record.doseNumber + 1,
    nextDoseRecommendedDate: recommendedDate,
    nextDoseDoctorNotes:
      notes?.trim() ||
      `Next dose recommended by Dr. ${doctorActor.name} on ${recommendedDate}.`,
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// 8. RECORD AMENDMENT & AUDIT TRAIL
// ---------------------------------------------------------------------------

export function amendVaccinationRecord(params: {
  record: VaccinationRecord;
  actor: VaccinationActor;
  reason: string;
  newStatus?: VaccinationDoseStatus;
  clinicalNotes?: string;
}): VaccinationRecord {
  const { record, actor, reason, newStatus, clinicalNotes } = params;

  if (!canAdministerVaccination(actor)) {
    throw new Error('Unauthorized: Staff lacks permission to amend vaccination records.');
  }
  const cleanReason = reason.trim();
  if (cleanReason.length < 5) {
    throw new Error('Amendment reason must be at least 5 characters for clinical audit trail.');
  }

  const nowIso = new Date().toISOString();
  const amendmentEntry = {
    amendedAt: nowIso,
    amendedByUid: actor.uid,
    amendedByName: actor.name,
    amendedByRole: actor.role,
    reason: cleanReason,
    previousStatus: record.status,
  };

  return {
    ...record,
    status: newStatus || record.status,
    clinicalNotes: clinicalNotes !== undefined ? clinicalNotes.trim() : record.clinicalNotes,
    amendmentHistory: [...(record.amendmentHistory || []), amendmentEntry],
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// 9. PATIENT PORTAL ISOLATION & REDACTION
// ---------------------------------------------------------------------------

export function filterVaccinationsForPatient(
  records: VaccinationRecord[],
  patientId?: string,
  linkedPatientDocId?: string
): VaccinationRecord[] {
  if (!patientId && !linkedPatientDocId) return [];
  return records
    .filter((r) => {
      const matchesId = patientId && r.patientId === patientId;
      const matchesDocId = linkedPatientDocId && r.patientId === linkedPatientDocId;
      if (!matchesId && !matchesDocId) return false;
      // Patient portal only shows released non-cancelled records
      return r.releasedToPatient && r.status !== 'Cancelled';
    })
    .map((r) => ({
      ...r,
      // Strictly strip staff-only clinical screening notes, internal audit amendments, and consent admin notes
      screeningObservations: undefined,
      clinicalNotes: undefined,
      amendmentHistory: undefined,
      consentNotes: undefined,
      idempotencyKey: undefined,
    }));
}
