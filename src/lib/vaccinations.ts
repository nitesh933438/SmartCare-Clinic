/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  VaccinationRecord,
  VaccineCatalogueItem,
  VaccinationDoseStatus,
  PreVaccinationChecklistItem,
  VaccineAdministrationRoute,
  MedicineBatch,
  Patient,
  StaffRole,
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

export function canViewVaccinationClinicalDetails(actor: VaccinationActor | null | undefined): boolean {
  if (!isActiveStaff(actor)) return false;
  // Accountants cannot access unnecessary clinical notes/records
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
// 1. VACCINE CATALOGUE VALIDATION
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
  billingAmountPaise: number;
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
  billingAmountPaise: number;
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
  if (isNaN(totalDosesInSeries) || totalDosesInSeries < 1 || totalDosesInSeries > 10) {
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

  const billingAmountPaise = Number(input.billingAmountPaise);
  if (isNaN(billingAmountPaise) || billingAmountPaise < 0) {
    throw new Error('Billing amount in paise cannot be negative.');
  }

  return {
    name,
    description: input.description?.trim() || `Vaccine immunization for ${targetDisease}.`,
    manufacturer,
    targetDisease,
    totalDosesInSeries,
    recommendedIntervalDays,
    minAgeDays: input.minAgeDays ? Number(input.minAgeDays) : undefined,
    maxAgeDays: input.maxAgeDays ? Number(input.maxAgeDays) : undefined,
    eligibilityNotes: input.eligibilityNotes?.trim() || 'Standard clinical screening applies.',
    storageTemperatureGuidance: input.storageTemperatureGuidance?.trim() || '2°C to 8°C (Cold Chain Maintained)',
    routeOfAdministration: input.routeOfAdministration || 'Intramuscular',
    standardSite: input.standardSite.trim() || 'Left Deltoid',
    billingAmountPaise,
  };
}

// ---------------------------------------------------------------------------
// 2. BATCH INVENTORY INTEGRATION & RESTRICTIONS
// ---------------------------------------------------------------------------

export function validateVaccineBatchAvailability(
  batch: MedicineBatch | null | undefined,
  currentDateStr: string
): { isValid: boolean; errorMessage?: string } {
  if (!batch) {
    return { isValid: false, errorMessage: 'Vaccine batch record not found in pharmacy inventory.' };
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

// ---------------------------------------------------------------------------
// 3. VACCINATION SCHEDULING & DUPLICATE DOSE PREVENTION
// ---------------------------------------------------------------------------

export const DEFAULT_VACCINATION_CHECKLIST: PreVaccinationChecklistItem[] = [
  { id: 'vchk-1', label: 'Patient Identity & Date of Birth Verified', verified: false },
  { id: 'vchk-2', label: 'Vaccine Vial & Cold Chain Integrity Confirmed (2°C-8°C)', verified: false },
  { id: 'vchk-3', label: 'Batch Expiry & Non-Recall Status Inspected', verified: false },
  { id: 'vchk-4', label: 'Allergy & Severe Adverse Reaction History Screened', verified: false },
  { id: 'vchk-5', label: 'Informed Consent Acknowledged by Patient/Guardian', verified: false },
];

export function buildVaccinationScheduleRecord(params: {
  actor: VaccinationActor;
  vaccinationNumber: string;
  patient: Patient;
  catalogueItem: VaccineCatalogueItem;
  doseNumber: number;
  scheduledDateTime: string;
  branchId?: string;
  existingRecords: VaccinationRecord[];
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
    branchId,
    existingRecords,
    idempotencyKey,
    allowConflict = false,
  } = params;

  if (!canScheduleVaccination(actor)) {
    throw new Error('Unauthorized: Staff role lacks permission to schedule vaccination appointments.');
  }
  if (patient.status === 'Archived') {
    throw new Error(`Cannot schedule vaccination for archived patient ${patient.name}.`);
  }
  if (!catalogueItem.active) {
    throw new Error(`Vaccine "${catalogueItem.name}" is currently inactive in the catalogue.`);
  }
  if (doseNumber < 1 || doseNumber > catalogueItem.totalDosesInSeries) {
    throw new Error(`Dose number must be between 1 and ${catalogueItem.totalDosesInSeries} for ${catalogueItem.name}.`);
  }

  if (idempotencyKey) {
    const existing = existingRecords.find((r) => r.idempotencyKey === idempotencyKey);
    if (existing) {
      return { record: existing, wasIdempotentHit: true };
    }
  }

  // Prevent duplicate active vaccination for same patient, vaccine, and dose number
  const duplicateDose = existingRecords.find((r) => {
    if (r.status === 'Cancelled') return false;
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

  // Prevent schedule time collision for same patient on same date & time
  if (!allowConflict) {
    const timeCollision = existingRecords.find((r) => {
      if (r.status === 'Cancelled') return false;
      return r.patientId === patient.id && r.scheduledDateTime === scheduledDateTime;
    });
    if (timeCollision) {
      throw new Error(
        `Scheduling Conflict: Patient already has an appointment (${timeCollision.vaccinationNumber}) scheduled at ${scheduledDateTime}.`
      );
    }
  }

  const nowIso = new Date().toISOString();
  const recordId = idempotencyKey
    ? `vac_${idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)}`
    : `vac-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const resolvedBranch = resolveRecordBranchId(branchId || actor.branchId || DEFAULT_BRANCH_ID);

  const record: VaccinationRecord = {
    id: recordId,
    vaccinationNumber,
    patientId: patient.id,
    patientCode: patient.patientId,
    patientName: patient.name,
    patientPhone: patient.phone,
    patientBirthDate: patient.registrationDate,
    catalogueItemId: catalogueItem.id,
    vaccineName: catalogueItem.name,
    targetDisease: catalogueItem.targetDisease,
    doseNumber,
    totalDosesInSeries: catalogueItem.totalDosesInSeries,
    scheduledDateTime,
    status: 'Scheduled',
    branchId: resolvedBranch,
    consentRequired: true,
    consentObtained: false,
    safetyChecklist: DEFAULT_VACCINATION_CHECKLIST.map((c) => ({ ...c })),
    billingAmountPaise: catalogueItem.billingAmountPaise,
    billingStatus: 'Unbilled',
    amendmentHistory: [],
    idempotencyKey,
    releasedToPatient: true,
    createdAt: nowIso,
    createdByUid: actor.uid,
    createdByName: actor.name,
    updatedAt: nowIso,
  };

  return { record, wasIdempotentHit: false };
}

// ---------------------------------------------------------------------------
// 4. VACCINATION ADMINISTRATION VALIDATION
// ---------------------------------------------------------------------------

export function validateAndRecordAdministration(params: {
  record: VaccinationRecord;
  actor: VaccinationActor;
  doctorAuthorizer: VaccinationActor;
  batch: MedicineBatch;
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
  if (!isVaccinationDoctor(doctorAuthorizer)) {
    throw new Error('Authorization Error: Clinical vaccination must be authorized by an active Doctor or Admin.');
  }
  if (record.status === 'Administered') {
    throw new Error(`Vaccination record (${record.vaccinationNumber}) has already been administered.`);
  }
  if (record.status === 'Cancelled') {
    throw new Error(`Cannot administer cancelled vaccination (${record.vaccinationNumber}).`);
  }
  if (!record.consentObtained) {
    throw new Error('Consent Error: Patient or guardian informed consent must be recorded before vaccine administration.');
  }

  // Pre-administration safety checklist verification
  const unverifiedCheck = record.safetyChecklist.find((c) => !c.verified);
  if (unverifiedCheck) {
    throw new Error(`Safety Checklist Incomplete: "${unverifiedCheck.label}" must be verified prior to administration.`);
  }

  // Verify batch status (expiry, recall, quarantine, stock)
  const batchCheck = validateVaccineBatchAvailability(batch, currentDateStr);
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
    batchId: batch.id,
    batchNumber: batch.batchNumber,
    batchExpiryDate: batch.expiryDate,
    manufacturer: batch.medicineName || record.vaccineName,
    administeredAt: adminTime,
    administeredByUid: actor.uid,
    administeredByName: actor.name,
    administeredByRole: actor.role,
    administrationSite: site,
    route: route || record.route || 'Intramuscular',
    doseVolumeMl: doseVolumeMl || '0.5 mL',
    authorizedByDoctorUid: doctorAuthorizer.uid,
    authorizedByDoctorName: doctorAuthorizer.name,
    authorizedAt: adminTime,
    screeningObservations: screeningObservations?.trim(),
    clinicalNotes: clinicalNotes?.trim(),
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// 5. DOCTOR-APPROVED NEXT-DOSE RECOMMENDATION
// ---------------------------------------------------------------------------

export function recommendNextVaccineDose(params: {
  record: VaccinationRecord;
  doctorActor: VaccinationActor;
  recommendedDate: string;
  notes?: string;
}): VaccinationRecord {
  const { record, doctorActor, recommendedDate, notes } = params;

  if (!isVaccinationDoctor(doctorActor)) {
    throw new Error('Unauthorized: Only an active Doctor or Admin can recommend subsequent vaccination doses.');
  }
  if (record.status !== 'Administered') {
    throw new Error('Cannot recommend next dose for an unadministered vaccination record.');
  }
  if (record.doseNumber >= record.totalDosesInSeries) {
    throw new Error(`Vaccine series completed (${record.doseNumber} of ${record.totalDosesInSeries} doses). No subsequent dose required.`);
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
    nextDoseDoctorNotes: notes?.trim() || `Next dose recommended by Dr. ${doctorActor.name} on ${recommendedDate}.`,
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// 6. RECORD AMENDMENT & AUDIT TRAIL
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
// 7. PATIENT PORTAL ISOLATION
// ---------------------------------------------------------------------------

export function filterVaccinationsForPatient(
  records: VaccinationRecord[],
  patientId?: string,
  linkedPatientDocId?: string
): VaccinationRecord[] {
  if (!patientId && !linkedPatientDocId) return [];
  return records.filter((r) => {
    const matchesId = patientId && r.patientId === patientId;
    const matchesDocId = linkedPatientDocId && r.patientId === linkedPatientDocId;
    if (!matchesId && !matchesDocId) return false;
    // Patient portal only shows released records and hides cancelled records unless doctor authorized
    return r.releasedToPatient && r.status !== 'Cancelled';
  });
}
