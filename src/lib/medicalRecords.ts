import {
  AllergyCheckResult,
  AllergyWarningAcknowledgement,
  ClinicalRevisionSnapshot,
  Consultation,
  Patient,
  PrescriptionApprovalStatus,
  PrescriptionItem,
  PrescriptionRecord,
  StaffRole,
} from '../types/clinic';

export interface ClinicalActor {
  id?: string;
  uid?: string;
  name?: string;
  role?: StaffRole | string;
  status?: string;
}

/**
 * Generates the next collision-free clinic patient code (e.g. SC-2026-1041)
 * by scanning all existing patient records (including archived records and loaded slice)
 * rather than trusting `patients.length`.
 */
export function generateNextPatientCode(
  existingPatients: Array<Pick<Patient, 'patientId'>>,
  yearStr: string = new Date().getFullYear().toString()
): string {
  const prefix = `SC-${yearStr}-`;
  let maxNum = 1040;
  for (const p of existingPatients) {
    if (!p.patientId) continue;
    const match = p.patientId.match(/^SC-\d{4}-(\d+)$/i);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }
  return `${prefix}${maxNum + 1}`;
}

/**
 * Normalizes a phone string to its trailing 10 digits for exact mobile matching.
 */
export function normalizePhoneDigits(phone: string | undefined): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export interface DuplicatePatientMatch {
  matchType: 'patientId' | 'phone';
  patient: Patient;
}

/**
 * Detects duplicate patients safely via explicit patientId or exact 10-digit phone match.
 * NEVER auto-merges or flags duplicates solely based on similar names (two people can share a name).
 */
export function detectDuplicatePatient(
  patients: Patient[],
  input: { phone?: string; patientId?: string; name?: string }
): DuplicatePatientMatch | null {
  const candidateCode = (input.patientId || '').trim().toUpperCase();
  if (candidateCode) {
    const byCode = patients.find((p) => p.patientId.trim().toUpperCase() === candidateCode);
    if (byCode) {
      return { matchType: 'patientId', patient: byCode };
    }
  }

  const cleanPhone = normalizePhoneDigits(input.phone);
  if (cleanPhone.length >= 10) {
    const byPhone = patients.find((p) => normalizePhoneDigits(p.phone) === cleanPhone);
    if (byPhone) {
      return { matchType: 'phone', patient: byPhone };
    }
  }

  // Name alone must NEVER trigger duplicate blocking or automatic merging
  return null;
}

/**
 * Enforces immutability of core patient identity attributes during staff profile updates.
 */
export function buildSafePatientProfileUpdate(
  existing: Patient,
  updates: Partial<Patient>,
  actorName: string,
  nowIso: string = new Date().toISOString()
): Patient {
  if (updates.id !== undefined && updates.id !== existing.id) {
    throw new Error('Patient document ID cannot be modified.');
  }
  if (updates.patientId !== undefined && updates.patientId !== existing.patientId) {
    throw new Error(
      `Patient ID (${existing.patientId}) is permanent and cannot be changed during profile edits.`
    );
  }
  if (
    updates.registrationDate !== undefined &&
    updates.registrationDate !== existing.registrationDate
  ) {
    throw new Error('Patient registrationDate cannot be altered after initial registration.');
  }
  if (updates.portalUid !== undefined && updates.portalUid !== existing.portalUid) {
    throw new Error('Portal UID linkage can only be changed via Patient Portal Link Verification.');
  }

  const nextName = updates.name !== undefined ? updates.name.trim() : existing.name;
  const nextPhone = updates.phone !== undefined ? updates.phone.trim() : existing.phone;
  const nextAge = updates.age !== undefined ? Number(updates.age) : existing.age;
  const nextAddress = updates.address !== undefined ? updates.address.trim() : existing.address;

  if (!nextName) {
    throw new Error('Patient full name cannot be empty.');
  }
  if (normalizePhoneDigits(nextPhone).length < 7) {
    throw new Error('Please provide a valid patient contact phone number.');
  }
  if (!Number.isFinite(nextAge) || nextAge < 0 || nextAge > 130) {
    throw new Error('Patient age must be a valid number between 0 and 130.');
  }

  return {
    ...existing,
    name: nextName,
    phone: nextPhone,
    age: nextAge,
    gender: updates.gender ?? existing.gender,
    bloodGroup: updates.bloodGroup ?? existing.bloodGroup,
    address: nextAddress || existing.address,
    allergies: updates.allergies ?? existing.allergies,
    chronicConditions: updates.chronicConditions ?? existing.chronicConditions ?? [],
    emergencyContact: updates.emergencyContact ?? existing.emergencyContact,
    // Immutable identity fields pinned to existing record
    id: existing.id,
    patientId: existing.patientId,
    registrationDate: existing.registrationDate,
    lastVisit: existing.lastVisit,
    ...(existing.portalUid ? { portalUid: existing.portalUid } : {}),
    ...(existing.status ? { status: existing.status } : {}),
    ...(existing.archivedAt ? { archivedAt: existing.archivedAt } : {}),
    ...(existing.archivedBy ? { archivedBy: existing.archivedBy } : {}),
    updatedAt: nowIso,
    updatedBy: actorName,
  };
}

/**
 * Validates that the patient exists and is Active (not Archived) before allowing new clinical records.
 */
export function assertActivePatientForEncounter(
  patient: Patient | undefined,
  actionLabel: string = 'record clinical encounter'
): Patient {
  if (!patient) {
    throw new Error(`Cannot ${actionLabel}: referenced patient record does not exist.`);
  }
  if (patient.status === 'Archived') {
    throw new Error(
      `Cannot ${actionLabel}: patient ${patient.name} (${patient.patientId}) is currently Archived. Reactivate the patient profile first while preserving history.`
    );
  }
  return patient;
}

/**
 * Strictly enforces that ONLY an active Doctor can approve or finalize clinical prescriptions.
 * Non-doctors (Admin, Receptionist, Pharmacist, Accountant), Patients, and AI assistants are rejected.
 */
export function assertDoctorCanApprovePrescription(actor: ClinicalActor | null | undefined): void {
  if (!actor || actor.role !== 'Doctor') {
    throw new Error(
      'Prescription approval denied: only an authorized Doctor can approve or sign digital prescriptions.'
    );
  }
  if (actor.status && actor.status !== 'active') {
    throw new Error('Prescription approval denied: doctor account must be active.');
  }
}

export function resolvePrescriptionStatusForActor(
  actor: ClinicalActor | null | undefined,
  requestedStatus?: PrescriptionApprovalStatus
): PrescriptionApprovalStatus {
  if (requestedStatus === 'Approved') {
    assertDoctorCanApprovePrescription(actor);
    return 'Approved';
  }
  if (actor?.role === 'Doctor' && requestedStatus === undefined) {
    return 'Approved';
  }
  return 'Draft';
}

export function buildConsultationDocId(idempotencyKey?: string, prefix: string = 'con'): string {
  const cleanKey = (idempotencyKey || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '');
  if (cleanKey) {
    return cleanKey.startsWith('con-') || cleanKey.startsWith('visit-')
      ? cleanKey.slice(0, 120)
      : `${prefix}-${cleanKey}`.slice(0, 120);
  }
  const entropy = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${entropy}`;
}

export function buildPrescriptionRecordFromConsultation(
  consultation: Consultation
): PrescriptionRecord {
  return {
    id: consultation.id,
    rxNumber: `RX-${consultation.id.toUpperCase()}`,
    visitId: consultation.id,
    patientId: consultation.patientId,
    patientName: consultation.patientName,
    ...(consultation.doctorId ? { doctorId: consultation.doctorId } : {}),
    doctorName: consultation.doctorName,
    date: consultation.date,
    diagnosis: consultation.diagnosis,
    items: consultation.prescriptions.map((item) => ({ ...item })),
    instructions: consultation.clinicalNotes,
    followUpDays: consultation.followUpDays,
    prescriptionStatus: consultation.prescriptionStatus || 'Draft',
    ...(consultation.approvedAt ? { approvedAt: consultation.approvedAt } : {}),
    ...(consultation.approvedByUid ? { approvedByUid: consultation.approvedByUid } : {}),
    ...(consultation.approvedByName ? { approvedByName: consultation.approvedByName } : {}),
    ...(consultation.revisionNumber !== undefined
      ? { revisionNumber: consultation.revisionNumber }
      : {}),
    ...(consultation.dispensedQtyByItem
      ? { dispensedQtyByItem: { ...consultation.dispensedQtyByItem } }
      : {}),
    ...(consultation.dispensingStatus
      ? { dispensingStatus: consultation.dispensingStatus }
      : {}),
    ...(consultation.lastDispensedAt ? { lastDispensedAt: consultation.lastDispensedAt } : {}),
    ...(consultation.lastDispensedByUid
      ? { lastDispensedByUid: consultation.lastDispensedByUid }
      : {}),
    ...(consultation.lastDispensedByName
      ? { lastDispensedByName: consultation.lastDispensedByName }
      : {}),
    ...(consultation.allergyWarningAcknowledgement
      ? { allergyWarningAcknowledgement: consultation.allergyWarningAcknowledgement }
      : {}),
    ...(consultation.allergyCheckSnapshot
      ? { allergyCheckSnapshot: consultation.allergyCheckSnapshot }
      : {}),
  };
}

export function stripConsultationPrescriptionsToVisit(
  consultation: Consultation
): Omit<Consultation, 'prescriptions'> {
  const { prescriptions: _rx, ...visitFields } = consultation;
  return visitFields;
}

/**
 * Builds an immutable-audit-trail amendment for an existing consultation / prescription.
 * Preserves the full prior clinical state inside `revisionHistory`, increments `revisionNumber`,
 * and requires Doctor authorization if re-approving or amending an Approved prescription.
 */
export function buildConsultationRevisionUpdate(params: {
  existing: Consultation;
  updates: {
    vitals?: Consultation['vitals'];
    chiefComplaints?: string;
    examinationNotes?: string;
    diagnosis?: string;
    treatmentPlan?: string;
    clinicalNotes?: string;
    followUpDays?: number;
    prescriptions?: PrescriptionItem[];
    prescriptionStatus?: PrescriptionApprovalStatus;
    rxReviewStatus?: Consultation['rxReviewStatus'];
    rxRejection?: Consultation['rxRejection'];
    documentationStatus?: Consultation['documentationStatus'];
    templateId?: string;
    templateName?: string;
    templateVersion?: number;
    structuredSections?: Record<string, string>;
    startedAt?: string;
    completedAt?: string;
    allergyWarningAcknowledgement?: AllergyWarningAcknowledgement;
    allergyCheckSnapshot?: AllergyCheckResult;
  };
  actor: ClinicalActor & { role: StaffRole; name: string };
  editReason: string;
  nowIso?: string;
}): Consultation {
  const { existing, updates, actor, editReason } = params;
  const nowIso = params.nowIso || new Date().toISOString();
  const cleanReason = editReason.trim();
  if (cleanReason.length < 4) {
    throw new Error('A descriptive clinical revision reason (at least 4 characters) is required.');
  }

  if (actor.role !== 'Doctor') {
    throw new Error(
      'Clinical amendment denied: only an authorized Doctor can amend saved consultations or prescriptions.'
    );
  }
  assertDoctorCanApprovePrescription(actor);

  const nextStatus: PrescriptionApprovalStatus =
    updates.prescriptionStatus ?? existing.prescriptionStatus ?? 'Draft';

  if (nextStatus === 'Approved') {
    assertDoctorCanApprovePrescription(actor);
  }

  const nextRxReviewStatus =
    updates.rxReviewStatus ??
    (nextStatus === 'Approved' ? 'Approved' : existing.rxReviewStatus || 'Pending Review');

  const prevRevisionNum = existing.revisionNumber ?? 1;
  const snapshot: ClinicalRevisionSnapshot = {
    revisionNumber: prevRevisionNum,
    editedAt: nowIso,
    editedByUid: actor.uid || actor.id || 'unknown',
    editedByName: actor.name,
    editedByRole: actor.role,
    editReason: cleanReason,
    previousDiagnosis: existing.diagnosis,
    previousChiefComplaints: existing.chiefComplaints,
    previousClinicalNotes: existing.clinicalNotes,
    previousVitals: { ...existing.vitals },
    previousPrescriptions: existing.prescriptions.map((p) => ({ ...p })),
    previousPrescriptionStatus: existing.prescriptionStatus || 'Draft',
    ...(existing.approvedByName ? { previousApprovedByName: existing.approvedByName } : {}),
    ...(existing.approvedAt ? { previousApprovedAt: existing.approvedAt } : {}),
    ...(existing.examinationNotes !== undefined
      ? { previousExaminationNotes: existing.examinationNotes }
      : {}),
    ...(existing.treatmentPlan !== undefined
      ? { previousTreatmentPlan: existing.treatmentPlan }
      : {}),
    ...(existing.rxReviewStatus ? { previousRxReviewStatus: existing.rxReviewStatus } : {}),
    ...(existing.rxRejection?.reason
      ? { previousRxRejectionReason: existing.rxRejection.reason }
      : {}),
  };

  const nextRevisionNum = prevRevisionNum + 1;
  const nextHistory = [...(existing.revisionHistory || []), snapshot];
  const actorUid = actor.uid || actor.id || 'unknown';

  return {
    ...existing,
    vitals: updates.vitals ? { ...updates.vitals } : existing.vitals,
    chiefComplaints:
      updates.chiefComplaints !== undefined
        ? updates.chiefComplaints.trim()
        : existing.chiefComplaints,
    ...(updates.examinationNotes !== undefined
      ? { examinationNotes: updates.examinationNotes.trim() }
      : existing.examinationNotes !== undefined
        ? { examinationNotes: existing.examinationNotes }
        : {}),
    diagnosis: updates.diagnosis !== undefined ? updates.diagnosis.trim() : existing.diagnosis,
    ...(updates.treatmentPlan !== undefined
      ? { treatmentPlan: updates.treatmentPlan.trim() }
      : existing.treatmentPlan !== undefined
        ? { treatmentPlan: existing.treatmentPlan }
        : {}),
    clinicalNotes:
      updates.clinicalNotes !== undefined ? updates.clinicalNotes.trim() : existing.clinicalNotes,
    followUpDays:
      updates.followUpDays !== undefined ? Number(updates.followUpDays) : existing.followUpDays,
    prescriptions: updates.prescriptions
      ? updates.prescriptions.map((p) => ({ ...p }))
      : existing.prescriptions,
    prescriptionStatus: nextStatus,
    rxReviewStatus: nextRxReviewStatus,
    ...(updates.rxRejection !== undefined
      ? { rxRejection: updates.rxRejection }
      : nextStatus === 'Approved'
        ? { rxRejection: undefined }
        : existing.rxRejection
          ? { rxRejection: existing.rxRejection }
          : {}),
    ...(updates.documentationStatus !== undefined
      ? { documentationStatus: updates.documentationStatus }
      : existing.documentationStatus
        ? { documentationStatus: existing.documentationStatus }
        : {}),
    ...(updates.templateId !== undefined
      ? { templateId: updates.templateId }
      : existing.templateId
        ? { templateId: existing.templateId }
        : {}),
    ...(updates.templateName !== undefined
      ? { templateName: updates.templateName }
      : existing.templateName
        ? { templateName: existing.templateName }
        : {}),
    ...(updates.templateVersion !== undefined
      ? { templateVersion: updates.templateVersion }
      : existing.templateVersion !== undefined
        ? { templateVersion: existing.templateVersion }
        : {}),
    ...(updates.structuredSections !== undefined
      ? { structuredSections: { ...updates.structuredSections } }
      : existing.structuredSections
        ? { structuredSections: existing.structuredSections }
        : {}),
    ...(updates.startedAt !== undefined
      ? { startedAt: updates.startedAt }
      : existing.startedAt
        ? { startedAt: existing.startedAt }
        : {}),
    ...(updates.completedAt !== undefined
      ? { completedAt: updates.completedAt }
      : existing.completedAt
        ? { completedAt: existing.completedAt }
        : {}),
    ...(nextStatus === 'Approved'
      ? {
          approvedAt: nowIso,
          approvedByUid: actorUid,
          approvedByName: actor.name,
        }
      : {}),
    updatedAt: nowIso,
    updatedByUid: actorUid,
    updatedByName: actor.name,
    revisionNumber: nextRevisionNum,
    revisionHistory: nextHistory,
    ...(existing.dispensedQtyByItem
      ? { dispensedQtyByItem: { ...existing.dispensedQtyByItem } }
      : {}),
    ...(existing.dispensingStatus ? { dispensingStatus: existing.dispensingStatus } : {}),
    ...(updates.allergyWarningAcknowledgement || existing.allergyWarningAcknowledgement
      ? {
          allergyWarningAcknowledgement:
            updates.allergyWarningAcknowledgement || existing.allergyWarningAcknowledgement,
        }
      : {}),
    ...(updates.allergyCheckSnapshot || existing.allergyCheckSnapshot
      ? {
          allergyCheckSnapshot: updates.allergyCheckSnapshot || existing.allergyCheckSnapshot,
        }
      : {}),
  };
}
