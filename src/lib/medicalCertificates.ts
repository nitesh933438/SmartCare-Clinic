import {
  AccountStatus,
  CertificateTemplateConfig,
  CertificateType,
  CertificateValidityStatus,
  CertificateVerificationRecord,
  CertificateVerificationView,
  Consultation,
  DocumentStorageProvider,
  MedicalCertificateHistoryEntry,
  MedicalCertificateRecord,
  MedicalCertificateStatus,
  Patient,
  StaffRole,
} from '../types/clinic';
import { canStaffAccessBranch } from './branchIsolation';
import { computeBinarySha256Hex } from './patientDocuments';

export const CERTIFICATE_TYPES: CertificateType[] = [
  'Medical Certificate',
  'Sick Leave Certificate',
  'Fitness Certificate',
  'Consultation Certificate',
  'Treatment Attendance Certificate',
  'Other Clinical Document',
];

export const CERTIFICATE_VISUAL_SIGN_OFF_LABEL =
  'Visual Doctor Sign-Off Only (Not a Cryptographic PKI Signature)';

export const CERTIFICATE_REFERENCE_REGEX = /^CERT-\d{4}-[A-Z0-9]{4,10}$/;

export const VERIFICATION_RATE_LIMIT_MAX_ATTEMPTS = 10;
export const VERIFICATION_RATE_LIMIT_WINDOW_MS = 60_000;

export interface CertificateActorContext {
  uid: string;
  name: string;
  role?: StaffRole;
  status?: AccountStatus;
  branchId?: string;
  branchIds?: string[];
  qualification?: string;
  registrationNumber?: string;
}

const TEMPLATE_PROHIBITED_CLAIM_PATTERNS: RegExp[] = [
  /\bautomatically\s+(?:medically\s+)?fit\b/i,
  /\bauto[- ]?declare[d]?\s+(?:fit|fitness|healthy)\b/i,
  /\bdeclared\s+(?:medically\s+)?fit\b/i,
  /\bpresumed\s+(?:healthy|fit)\b/i,
  /\bguaranteed\s+(?:cured|fit|recovery)\b/i,
  /\bno\s+examination\s+required\b/i,
  /\bdefault\s+diagnosis\b/i,
];

export const DEFAULT_CERTIFICATE_TEMPLATES: CertificateTemplateConfig[] = [
  {
    id: 'cert-tpl-medical',
    certificateType: 'Medical Certificate',
    title: 'General Medical Certificate',
    description:
      'Doctor-authored clinical statement documenting outpatient examination and medical guidance.',
    defaultValidityRequired: false,
    requiresLeaveDates: false,
    requiresConsultation: true,
    guidanceNotes:
      'Attending doctor must enter objective clinical findings, dates, and recommendations manually.',
    active: true,
    createdAt: '2026-01-10T09:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: 'cert-tpl-sick-leave',
    certificateType: 'Sick Leave Certificate',
    title: 'Medical Sick Leave Recommendation',
    description:
      'Documents doctor-recommended rest period for workplace or academic leave verification.',
    defaultValidityRequired: true,
    requiresLeaveDates: true,
    requiresConsultation: true,
    guidanceNotes:
      'Requires explicit leave start/end dates and doctor-authored clinical rest justification.',
    active: true,
    createdAt: '2026-01-10T09:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: 'cert-tpl-fitness',
    certificateType: 'Fitness Certificate',
    title: 'Medical Fitness Assessment Statement',
    description:
      'Blank assessment framework for doctor evaluation of fitness for duty, travel, or activity.',
    defaultValidityRequired: true,
    requiresLeaveDates: false,
    requiresConsultation: true,
    guidanceNotes:
      'Doctor must explicitly document examination outcome and any restrictions; never pre-filled as fit.',
    active: true,
    createdAt: '2026-01-10T09:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: 'cert-tpl-consultation',
    certificateType: 'Consultation Certificate',
    title: 'Outpatient Consultation Certificate',
    description:
      'Confirms a clinical consultation took place on a specific visit date at an authorized clinic branch.',
    defaultValidityRequired: false,
    requiresLeaveDates: false,
    requiresConsultation: true,
    guidanceNotes:
      'Links directly to a verified patient consultation without disclosing extraneous medical history.',
    active: true,
    createdAt: '2026-01-10T09:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: 'cert-tpl-attendance',
    certificateType: 'Treatment Attendance Certificate',
    title: 'Treatment Attendance Certificate',
    description:
      'Confirms clinic visit or outpatient treatment attendance for a recorded clinical encounter.',
    defaultValidityRequired: false,
    requiresLeaveDates: false,
    requiresConsultation: true,
    guidanceNotes:
      'Doctor specifies exact clinical attendance dates and any approved non-diagnostic notes.',
    active: true,
    createdAt: '2026-01-10T09:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: 'cert-tpl-other',
    certificateType: 'Other Clinical Document',
    title: 'Authorized Clinical Document',
    description:
      'Structured clinic-approved clinical letter authored and finalized solely by an attending doctor.',
    defaultValidityRequired: false,
    requiresLeaveDates: false,
    requiresConsultation: true,
    guidanceNotes:
      'Specify document title clearly; requires explicit Doctor approval before issuance.',
    active: true,
    createdAt: '2026-01-10T09:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
];

// --- Role & Visibility Guards ---

export function isActiveStaffActor(actor?: CertificateActorContext | null): boolean {
  if (!actor || !actor.role) return false;
  return !actor.status || actor.status === 'active';
}

export function canConfigureCertificateTemplates(
  actor?: CertificateActorContext | null
): boolean {
  return isActiveStaffActor(actor) && actor?.role === 'Admin';
}

export function canDoctorApproveOrIssueCertificate(
  actor?: CertificateActorContext | null
): boolean {
  return isActiveStaffActor(actor) && actor?.role === 'Doctor';
}

export function canActorViewCertificatesModule(
  actor?: CertificateActorContext | null
): boolean {
  if (!isActiveStaffActor(actor) || !actor?.role) return false;
  return actor.role === 'Admin' || actor.role === 'Doctor' || actor.role === 'Receptionist';
}

export function canActorAccessCertificateBranch(
  actor: CertificateActorContext,
  branchId?: string
): boolean {
  if (!actor.role) return false;
  if (actor.role === 'Admin') return true;
  if (!branchId) return true;
  return canStaffAccessBranch(
    {
      role: actor.role,
      branchId: actor.branchId,
      branchIds: actor.branchIds,
    },
    branchId
  );
}

export function canActorViewCertificateRecord(
  actor: CertificateActorContext | null | undefined,
  record: MedicalCertificateRecord
): boolean {
  if (!actor || !canActorViewCertificatesModule(actor)) return false;
  if (!canActorAccessCertificateBranch(actor, record.branchId)) return false;
  // Front-desk receptionists may only view finalized Issued or Revoked records, never drafts/pending approvals
  if (actor.role === 'Receptionist') {
    return record.status === 'Issued' || record.status === 'Revoked';
  }
  return true;
}

export function filterCertificatesForStaff(
  records: MedicalCertificateRecord[],
  actor: CertificateActorContext | null | undefined
): MedicalCertificateRecord[] {
  if (!actor) return [];
  return records.filter((rec) => canActorViewCertificateRecord(actor, rec));
}

export function canPatientViewCertificate(
  record: MedicalCertificateRecord,
  patientDocId: string,
  patientCode?: string
): boolean {
  if (!patientDocId && !patientCode) return false;
  const ownsRecord =
    (Boolean(patientDocId) && record.patientId === patientDocId) ||
    (Boolean(patientCode) && record.patientCode === patientCode);
  if (!ownsRecord) return false;
  return record.status === 'Issued' || record.status === 'Revoked';
}

export function filterCertificatesForPatient(
  records: MedicalCertificateRecord[],
  patientDocId: string,
  patientCode?: string
): MedicalCertificateRecord[] {
  return records.filter((rec) => canPatientViewCertificate(rec, patientDocId, patientCode));
}

// --- Template Validation ---

export function containsProhibitedTemplateClaim(text: string): boolean {
  const clean = String(text || '').trim();
  return TEMPLATE_PROHIBITED_CLAIM_PATTERNS.some((rx) => rx.test(clean));
}

export function validateCertificateTemplateInput(params: {
  actor: CertificateActorContext;
  existing?: CertificateTemplateConfig | null;
  certificateType: CertificateType;
  title: string;
  description: string;
  guidanceNotes?: string;
  defaultValidityRequired?: boolean;
  requiresLeaveDates?: boolean;
  requiresConsultation?: boolean;
  active?: boolean;
  nowIso?: string;
}): CertificateTemplateConfig {
  if (!canConfigureCertificateTemplates(params.actor)) {
    throw new Error(
      'Access denied: only Clinic Administrators may configure clinical certificate templates.'
    );
  }
  if (!CERTIFICATE_TYPES.includes(params.certificateType)) {
    throw new Error('Invalid certificate type selected.');
  }
  const title = params.title.trim();
  const description = params.description.trim();
  const guidanceNotes = (params.guidanceNotes || '').trim();

  if (title.length < 3 || title.length > 100) {
    throw new Error('Template title must be between 3 and 100 characters.');
  }
  if (description.length < 5 || description.length > 300) {
    throw new Error('Template description must be between 5 and 300 characters.');
  }
  if (
    containsProhibitedTemplateClaim(title) ||
    containsProhibitedTemplateClaim(description) ||
    containsProhibitedTemplateClaim(guidanceNotes)
  ) {
    throw new Error(
      'Certificate templates must not include fabricated medical claims or pre-filled fitness decisions.'
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const id =
    params.existing?.id ||
    `cert-tpl-${params.certificateType
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')}`;

  return {
    id,
    certificateType: params.certificateType,
    title,
    description,
    defaultValidityRequired:
      params.defaultValidityRequired ?? params.existing?.defaultValidityRequired ?? false,
    requiresLeaveDates:
      params.requiresLeaveDates ?? params.existing?.requiresLeaveDates ?? false,
    requiresConsultation: params.requiresConsultation ?? true,
    guidanceNotes:
      guidanceNotes ||
      params.existing?.guidanceNotes ||
      'Doctor must enter all clinical findings and recommendations explicitly.',
    active: params.active ?? params.existing?.active ?? true,
    createdAt: params.existing?.createdAt || nowIso,
    updatedAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
  };
}

// --- Reference, Verification Code & Date Validation ---

const SAFE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateCertificateReference(
  existingRecords: Array<Pick<MedicalCertificateRecord, 'certificateReference'>>,
  issueDate?: string
): string {
  const yearMatch = String(issueDate || '').match(/^(\d{4})-/);
  const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
  const used = new Set(existingRecords.map((r) => r.certificateReference.toUpperCase()));

  // Use mixed monotonic sequence + random suffix to prevent predictable serial enumeration
  let seq = existingRecords.length + 101;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const randPart = Array.from({ length: 4 }, () =>
      SAFE_CODE_ALPHABET.charAt(Math.floor(Math.random() * SAFE_CODE_ALPHABET.length))
    ).join('');
    const candidate = `CERT-${year}-${String(seq).padStart(3, '0')}${randPart}`;
    if (!used.has(candidate)) return candidate;
    seq += 1;
  }
  return `CERT-${year}-${Date.now().toString(36).toUpperCase().slice(-7)}`;
}

export function generateVerificationCode(): string {
  return Array.from({ length: 6 }, () =>
    SAFE_CODE_ALPHABET.charAt(Math.floor(Math.random() * SAFE_CODE_ALPHABET.length))
  ).join('');
}

export async function hashVerificationCode(code: string): Promise<string> {
  const normalized = String(code || '').trim().toUpperCase();
  const bytes = new TextEncoder().encode(`smartcare-cert-v1:${normalized}`);
  return computeBinarySha256Hex(bytes);
}

export function isValidIsoDateString(val?: string): boolean {
  if (!val) return false;
  return /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

export function validateCertificateDates(params: {
  issueDate: string;
  validFrom?: string;
  validUntil?: string;
  leaveFromDate?: string;
  leaveToDate?: string;
  certificateType: CertificateType;
}): {
  issueDate: string;
  validFrom?: string;
  validUntil?: string;
  leaveFromDate?: string;
  leaveToDate?: string;
} {
  const issueDate = params.issueDate.trim();
  if (!isValidIsoDateString(issueDate)) {
    throw new Error('Issue date must be formatted as YYYY-MM-DD.');
  }

  const validFrom = params.validFrom?.trim() || undefined;
  const validUntil = params.validUntil?.trim() || undefined;
  if (validFrom && !isValidIsoDateString(validFrom)) {
    throw new Error('Validity start date must be formatted as YYYY-MM-DD.');
  }
  if (validUntil && !isValidIsoDateString(validUntil)) {
    throw new Error('Validity end date must be formatted as YYYY-MM-DD.');
  }
  if (validFrom && validUntil && validUntil < validFrom) {
    throw new Error('Certificate validity end date cannot precede validity start date.');
  }

  const leaveFromDate = params.leaveFromDate?.trim() || undefined;
  const leaveToDate = params.leaveToDate?.trim() || undefined;
  if (leaveFromDate && !isValidIsoDateString(leaveFromDate)) {
    throw new Error('Sick leave start date must be formatted as YYYY-MM-DD.');
  }
  if (leaveToDate && !isValidIsoDateString(leaveToDate)) {
    throw new Error('Sick leave end date must be formatted as YYYY-MM-DD.');
  }
  if (leaveFromDate && leaveToDate && leaveToDate < leaveFromDate) {
    throw new Error('Sick leave end date cannot precede sick leave start date.');
  }
  if (params.certificateType === 'Sick Leave Certificate' && (!leaveFromDate || !leaveToDate)) {
    throw new Error(
      'Sick Leave Certificate requires both leave start date and leave end date.'
    );
  }

  return {
    issueDate,
    validFrom,
    validUntil,
    leaveFromDate,
    leaveToDate,
  };
}

export function assertPatientAndConsultationValid(params: {
  patient?: Patient | null;
  consultation?: Consultation | null;
  branchId?: string;
}): { patient: Patient; consultation: Consultation } {
  const { patient, consultation, branchId } = params;
  if (!patient) {
    throw new Error('A registered clinic patient is required for certificate issuance.');
  }
  if (patient.status === 'Archived') {
    throw new Error('Archived patients cannot be issued new clinical certificates.');
  }
  if (!consultation) {
    throw new Error(
      'A recorded clinical consultation is required before preparing or issuing a certificate.'
    );
  }
  const matchesPatient =
    consultation.patientId === patient.id || consultation.patientId === patient.patientId;
  if (!matchesPatient) {
    throw new Error(
      'Consultation mismatch: selected consultation does not belong to the chosen patient.'
    );
  }
  if (branchId && consultation.branchId && consultation.branchId !== branchId) {
    throw new Error(
      'Branch mismatch: certificate branch must match the clinical encounter branch.'
    );
  }
  return { patient, consultation };
}

// --- Lifecycle Builders & Immutability Guards ---

function buildHistoryEntry(params: {
  action: MedicalCertificateHistoryEntry['action'];
  previousStatus?: MedicalCertificateStatus;
  newStatus: MedicalCertificateStatus;
  actor: CertificateActorContext;
  summary: string;
  reason?: string;
  nowIso: string;
}): MedicalCertificateHistoryEntry {
  return {
    id: `certh_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    timestamp: params.nowIso,
    action: params.action,
    ...(params.previousStatus ? { previousStatus: params.previousStatus } : {}),
    newStatus: params.newStatus,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role || 'Doctor',
    summary: params.summary,
    ...(params.reason ? { reason: params.reason } : {}),
  };
}

export function createCertificateDraftHelper(params: {
  actor: CertificateActorContext;
  existingCertificates: MedicalCertificateRecord[];
  patient: Patient;
  consultation: Consultation;
  certificateType: CertificateType;
  customDocumentTitle?: string;
  templateId?: string;
  clinicName: string;
  branchId: string;
  branchName: string;
  issueDate: string;
  validFrom?: string;
  validUntil?: string;
  leaveFromDate?: string;
  leaveToDate?: string;
  clinicalStatements: string;
  restrictionsOrNotes?: string;
  patientPortalSummary?: string;
  initialStatus?: 'Draft' | 'Pending Doctor Approval';
  idempotencyKey?: string;
  nowIso?: string;
}): MedicalCertificateRecord {
  if (!canDoctorApproveOrIssueCertificate(params.actor)) {
    throw new Error(
      'Access denied: only an active licensed Doctor may author clinical certificates.'
    );
  }
  if (!canActorAccessCertificateBranch(params.actor, params.branchId)) {
    throw new Error('Access denied: doctor is not assigned to the selected branch.');
  }

  assertPatientAndConsultationValid({
    patient: params.patient,
    consultation: params.consultation,
    branchId: params.branchId,
  });

  if (params.idempotencyKey) {
    const existing = params.existingCertificates.find(
      (c) => c.idempotencyKey === params.idempotencyKey
    );
    if (existing) {
      return existing;
    }
  }

  const cleanStatements = params.clinicalStatements.trim();
  if (cleanStatements.length < 15 || cleanStatements.length > 1500) {
    throw new Error(
      'Doctor-authored clinical statements must be between 15 and 1500 characters.'
    );
  }

  const dates = validateCertificateDates({
    issueDate: params.issueDate,
    validFrom: params.validFrom,
    validUntil: params.validUntil,
    leaveFromDate: params.leaveFromDate,
    leaveToDate: params.leaveToDate,
    certificateType: params.certificateType,
  });

  const nowIso = params.nowIso || new Date().toISOString();
  const status: MedicalCertificateStatus = params.initialStatus || 'Draft';
  const certificateReference = generateCertificateReference(
    params.existingCertificates,
    dates.issueDate
  );
  const verificationCode = generateVerificationCode();

  return {
    id: `cert_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    certificateReference,
    verificationCode,
    versionNumber: 1,
    ...(params.templateId ? { templateId: params.templateId } : {}),
    certificateType: params.certificateType,
    ...(params.customDocumentTitle?.trim()
      ? { customDocumentTitle: params.customDocumentTitle.trim().slice(0, 120) }
      : {}),
    patientId: params.patient.id,
    patientCode: params.patient.patientId,
    patientName: params.patient.name,
    consultationId: params.consultation.id,
    visitDate: params.consultation.date,
    branchId: params.branchId,
    branchName: params.branchName,
    clinicName: params.clinicName,
    doctorUid: params.actor.uid,
    doctorName: params.actor.name,
    ...(params.actor.qualification ? { doctorQualification: params.actor.qualification } : {}),
    ...(params.actor.registrationNumber
      ? { doctorRegistrationNumber: params.actor.registrationNumber }
      : {}),
    status,
    issueDate: dates.issueDate,
    ...(dates.validFrom ? { validFrom: dates.validFrom } : {}),
    ...(dates.validUntil ? { validUntil: dates.validUntil } : {}),
    ...(dates.leaveFromDate ? { leaveFromDate: dates.leaveFromDate } : {}),
    ...(dates.leaveToDate ? { leaveToDate: dates.leaveToDate } : {}),
    clinicalStatements: cleanStatements,
    ...(params.restrictionsOrNotes?.trim()
      ? { restrictionsOrNotes: params.restrictionsOrNotes.trim().slice(0, 500) }
      : {}),
    ...(params.patientPortalSummary?.trim()
      ? { patientPortalSummary: params.patientPortalSummary.trim().slice(0, 240) }
      : {}),
    visualSignOffLabel: CERTIFICATE_VISUAL_SIGN_OFF_LABEL,
    history: [
      buildHistoryEntry({
        action:
          status === 'Pending Doctor Approval'
            ? 'Submitted for Doctor Approval'
            : 'Draft Created',
        newStatus: status,
        actor: params.actor,
        summary: `Prepared ${params.certificateType} (${certificateReference}) for ${params.patient.name}.`,
        nowIso,
      }),
    ],
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
    createdAt: nowIso,
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdByRole: 'Doctor',
    updatedAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
  };
}

export function updateCertificateDraftHelper(params: {
  certificate: MedicalCertificateRecord;
  actor: CertificateActorContext;
  customDocumentTitle?: string;
  issueDate?: string;
  validFrom?: string;
  validUntil?: string;
  leaveFromDate?: string;
  leaveToDate?: string;
  clinicalStatements?: string;
  restrictionsOrNotes?: string;
  patientPortalSummary?: string;
  submitForApproval?: boolean;
  nowIso?: string;
}): MedicalCertificateRecord {
  if (!canDoctorApproveOrIssueCertificate(params.actor)) {
    throw new Error(
      'Access denied: only an active licensed Doctor may modify clinical certificate drafts.'
    );
  }
  if (!canActorAccessCertificateBranch(params.actor, params.certificate.branchId)) {
    throw new Error('Access denied: doctor is not assigned to this certificate branch.');
  }
  if (
    params.certificate.status !== 'Draft' &&
    params.certificate.status !== 'Pending Doctor Approval'
  ) {
    throw new Error(
      `Immutable clinical record: certificates in '${params.certificate.status}' state cannot be modified in place. Issue a replacement certificate for corrections.`
    );
  }

  const nextStatements =
    params.clinicalStatements !== undefined
      ? params.clinicalStatements.trim()
      : params.certificate.clinicalStatements;
  if (nextStatements.length < 15 || nextStatements.length > 1500) {
    throw new Error(
      'Doctor-authored clinical statements must be between 15 and 1500 characters.'
    );
  }

  const dates = validateCertificateDates({
    issueDate: params.issueDate ?? params.certificate.issueDate,
    validFrom:
      params.validFrom !== undefined ? params.validFrom : params.certificate.validFrom,
    validUntil:
      params.validUntil !== undefined ? params.validUntil : params.certificate.validUntil,
    leaveFromDate:
      params.leaveFromDate !== undefined
        ? params.leaveFromDate
        : params.certificate.leaveFromDate,
    leaveToDate:
      params.leaveToDate !== undefined ? params.leaveToDate : params.certificate.leaveToDate,
    certificateType: params.certificate.certificateType,
  });

  const nowIso = params.nowIso || new Date().toISOString();
  const nextStatus: MedicalCertificateStatus = params.submitForApproval
    ? 'Pending Doctor Approval'
    : params.certificate.status;

  return {
    ...params.certificate,
    ...(params.customDocumentTitle !== undefined
      ? { customDocumentTitle: params.customDocumentTitle.trim().slice(0, 120) || undefined }
      : {}),
    issueDate: dates.issueDate,
    validFrom: dates.validFrom,
    validUntil: dates.validUntil,
    leaveFromDate: dates.leaveFromDate,
    leaveToDate: dates.leaveToDate,
    clinicalStatements: nextStatements,
    ...(params.restrictionsOrNotes !== undefined
      ? { restrictionsOrNotes: params.restrictionsOrNotes.trim().slice(0, 500) || undefined }
      : {}),
    ...(params.patientPortalSummary !== undefined
      ? { patientPortalSummary: params.patientPortalSummary.trim().slice(0, 240) || undefined }
      : {}),
    status: nextStatus,
    history: [
      ...params.certificate.history,
      buildHistoryEntry({
        action: params.submitForApproval ? 'Submitted for Doctor Approval' : 'Draft Updated',
        previousStatus: params.certificate.status,
        newStatus: nextStatus,
        actor: params.actor,
        summary: params.submitForApproval
          ? `Submitted draft ${params.certificate.certificateReference} for final doctor approval.`
          : `Updated draft ${params.certificate.certificateReference}.`,
        nowIso,
      }),
    ],
    updatedAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
  };
}

export function approveCertificateHelper(params: {
  certificate: MedicalCertificateRecord;
  actor: CertificateActorContext;
  patient: Patient;
  consultation: Consultation;
  nowIso?: string;
}): MedicalCertificateRecord {
  if (!canDoctorApproveOrIssueCertificate(params.actor)) {
    throw new Error(
      'Access denied: only an active licensed Doctor may approve a clinical certificate.'
    );
  }
  if (!canActorAccessCertificateBranch(params.actor, params.certificate.branchId)) {
    throw new Error('Access denied: doctor is not assigned to this certificate branch.');
  }
  assertPatientAndConsultationValid({
    patient: params.patient,
    consultation: params.consultation,
    branchId: params.certificate.branchId,
  });

  if (
    params.certificate.status !== 'Draft' &&
    params.certificate.status !== 'Pending Doctor Approval'
  ) {
    throw new Error(
      `Only Draft or Pending Doctor Approval certificates can be approved (current: ${params.certificate.status}).`
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...params.certificate,
    doctorUid: params.actor.uid,
    doctorName: params.actor.name,
    ...(params.actor.qualification ? { doctorQualification: params.actor.qualification } : {}),
    ...(params.actor.registrationNumber
      ? { doctorRegistrationNumber: params.actor.registrationNumber }
      : {}),
    status: 'Approved',
    approvedAt: nowIso,
    approvedByUid: params.actor.uid,
    approvedByName: params.actor.name,
    approvedByRole: 'Doctor',
    history: [
      ...params.certificate.history,
      buildHistoryEntry({
        action: 'Doctor Approved',
        previousStatus: params.certificate.status,
        newStatus: 'Approved',
        actor: params.actor,
        summary: `Doctor approved ${params.certificate.certificateReference} for final issuance.`,
        nowIso,
      }),
    ],
    updatedAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
  };
}

export function finalizeCertificateIssuanceHelper(params: {
  certificate: MedicalCertificateRecord;
  actor: CertificateActorContext;
  patient: Patient;
  consultation: Consultation;
  documentId: string;
  storageObjectKey: string;
  storageProvider: DocumentStorageProvider;
  pdfSha256: string;
  pdfFileSizeBytes: number;
  nowIso?: string;
}): MedicalCertificateRecord {
  if (!canDoctorApproveOrIssueCertificate(params.actor)) {
    throw new Error(
      'Access denied: only an active licensed Doctor may finalize and issue clinical certificates.'
    );
  }
  if (!canActorAccessCertificateBranch(params.actor, params.certificate.branchId)) {
    throw new Error('Access denied: doctor is not assigned to this certificate branch.');
  }
  assertPatientAndConsultationValid({
    patient: params.patient,
    consultation: params.consultation,
    branchId: params.certificate.branchId,
  });
  if (params.certificate.status === 'Issued' || params.certificate.status === 'Revoked') {
    throw new Error(
      `Certificate ${params.certificate.certificateReference} is already ${params.certificate.status} and cannot be re-issued.`
    );
  }
  if (params.certificate.status !== 'Approved') {
    throw new Error(
      'Explicit Doctor approval is required before finalizing and issuing a certificate.'
    );
  }
  if (!params.documentId || !params.storageObjectKey || !params.pdfSha256) {
    throw new Error(
      'Private PDF storage record and SHA-256 checksum are required before finalizing certificate issuance.'
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...params.certificate,
    status: 'Issued',
    issuedAt: nowIso,
    issuedByUid: params.actor.uid,
    issuedByName: params.actor.name,
    issuedByRole: 'Doctor',
    documentId: params.documentId,
    storageObjectKey: params.storageObjectKey,
    storageProvider: params.storageProvider,
    pdfSha256: params.pdfSha256,
    pdfFileSizeBytes: params.pdfFileSizeBytes,
    history: [
      ...params.certificate.history,
      buildHistoryEntry({
        action: 'Issued',
        previousStatus: params.certificate.status,
        newStatus: 'Issued',
        actor: params.actor,
        summary: `Issued final certificate ${params.certificate.certificateReference} with private PDF SHA-256 ${params.pdfSha256.slice(0, 12)}...`,
        nowIso,
      }),
    ],
    updatedAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
  };
}

export function createReplacementCertificateHelper(params: {
  original: MedicalCertificateRecord;
  existingCertificates: MedicalCertificateRecord[];
  actor: CertificateActorContext;
  patient: Patient;
  consultation: Consultation;
  replacementReason: string;
  issueDate?: string;
  validFrom?: string;
  validUntil?: string;
  leaveFromDate?: string;
  leaveToDate?: string;
  clinicalStatements: string;
  restrictionsOrNotes?: string;
  patientPortalSummary?: string;
  documentId: string;
  storageObjectKey: string;
  storageProvider: DocumentStorageProvider;
  pdfSha256: string;
  pdfFileSizeBytes: number;
  nowIso?: string;
}): {
  updatedOriginal: MedicalCertificateRecord;
  replacement: MedicalCertificateRecord;
} {
  if (!canDoctorApproveOrIssueCertificate(params.actor)) {
    throw new Error(
      'Access denied: only an active licensed Doctor may issue replacement clinical certificates.'
    );
  }
  if (!canActorAccessCertificateBranch(params.actor, params.original.branchId)) {
    throw new Error('Access denied: doctor is not assigned to this certificate branch.');
  }
  if (params.original.status !== 'Issued') {
    throw new Error(
      `Only Issued certificates can be replaced with a new version (current status: ${params.original.status}).`
    );
  }
  if (params.original.supersededByCertificateId) {
    throw new Error(
      `Certificate ${params.original.certificateReference} has already been superseded by ${params.original.supersededByReference || params.original.supersededByCertificateId}.`
    );
  }

  const cleanReason = params.replacementReason.trim();
  if (cleanReason.length < 5 || cleanReason.length > 300) {
    throw new Error('Replacement reason must be between 5 and 300 characters.');
  }

  assertPatientAndConsultationValid({
    patient: params.patient,
    consultation: params.consultation,
    branchId: params.original.branchId,
  });

  const cleanStatements = params.clinicalStatements.trim();
  if (cleanStatements.length < 15 || cleanStatements.length > 1500) {
    throw new Error(
      'Doctor-authored clinical statements must be between 15 and 1500 characters.'
    );
  }

  const dates = validateCertificateDates({
    issueDate: params.issueDate ?? params.original.issueDate,
    validFrom:
      params.validFrom !== undefined ? params.validFrom : params.original.validFrom,
    validUntil:
      params.validUntil !== undefined ? params.validUntil : params.original.validUntil,
    leaveFromDate:
      params.leaveFromDate !== undefined
        ? params.leaveFromDate
        : params.original.leaveFromDate,
    leaveToDate:
      params.leaveToDate !== undefined ? params.leaveToDate : params.original.leaveToDate,
    certificateType: params.original.certificateType,
  });

  if (!params.documentId || !params.storageObjectKey || !params.pdfSha256) {
    throw new Error(
      'Private PDF storage record and SHA-256 checksum are required for replacement certificate issuance.'
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const newReference = generateCertificateReference(
    params.existingCertificates,
    dates.issueDate
  );
  const newId = `cert_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const replacement: MedicalCertificateRecord = {
    id: newId,
    certificateReference: newReference,
    verificationCode: generateVerificationCode(),
    versionNumber: (params.original.versionNumber || 1) + 1,
    supersedesCertificateId: params.original.id,
    supersedesReference: params.original.certificateReference,
    replacementReason: cleanReason,
    ...(params.original.templateId ? { templateId: params.original.templateId } : {}),
    certificateType: params.original.certificateType,
    ...(params.original.customDocumentTitle
      ? { customDocumentTitle: params.original.customDocumentTitle }
      : {}),
    patientId: params.original.patientId,
    patientCode: params.original.patientCode,
    patientName: params.original.patientName,
    consultationId: params.original.consultationId,
    visitDate: params.original.visitDate,
    branchId: params.original.branchId,
    branchName: params.original.branchName,
    clinicName: params.original.clinicName,
    doctorUid: params.actor.uid,
    doctorName: params.actor.name,
    ...(params.actor.qualification ? { doctorQualification: params.actor.qualification } : {}),
    ...(params.actor.registrationNumber
      ? { doctorRegistrationNumber: params.actor.registrationNumber }
      : {}),
    status: 'Issued',
    issueDate: dates.issueDate,
    ...(dates.validFrom ? { validFrom: dates.validFrom } : {}),
    ...(dates.validUntil ? { validUntil: dates.validUntil } : {}),
    ...(dates.leaveFromDate ? { leaveFromDate: dates.leaveFromDate } : {}),
    ...(dates.leaveToDate ? { leaveToDate: dates.leaveToDate } : {}),
    clinicalStatements: cleanStatements,
    ...(params.restrictionsOrNotes !== undefined
      ? { restrictionsOrNotes: params.restrictionsOrNotes.trim().slice(0, 500) || undefined }
      : params.original.restrictionsOrNotes
      ? { restrictionsOrNotes: params.original.restrictionsOrNotes }
      : {}),
    ...(params.patientPortalSummary !== undefined
      ? { patientPortalSummary: params.patientPortalSummary.trim().slice(0, 240) || undefined }
      : params.original.patientPortalSummary
      ? { patientPortalSummary: params.original.patientPortalSummary }
      : {}),
    approvedAt: nowIso,
    approvedByUid: params.actor.uid,
    approvedByName: params.actor.name,
    approvedByRole: 'Doctor',
    issuedAt: nowIso,
    issuedByUid: params.actor.uid,
    issuedByName: params.actor.name,
    issuedByRole: 'Doctor',
    documentId: params.documentId,
    storageObjectKey: params.storageObjectKey,
    storageProvider: params.storageProvider,
    pdfSha256: params.pdfSha256,
    pdfFileSizeBytes: params.pdfFileSizeBytes,
    visualSignOffLabel: CERTIFICATE_VISUAL_SIGN_OFF_LABEL,
    history: [
      buildHistoryEntry({
        action: 'Replacement Issued',
        newStatus: 'Issued',
        actor: params.actor,
        summary: `Issued replacement v${(params.original.versionNumber || 1) + 1} (${newReference}) superseding ${params.original.certificateReference}.`,
        reason: cleanReason,
        nowIso,
      }),
    ],
    createdAt: nowIso,
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdByRole: 'Doctor',
    updatedAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
  };

  // Preserve original clinical content and history untouched; only link forward reference
  const updatedOriginal: MedicalCertificateRecord = {
    ...params.original,
    supersededByCertificateId: replacement.id,
    supersededByReference: replacement.certificateReference,
    history: [
      ...params.original.history,
      buildHistoryEntry({
        action: 'Superseded',
        previousStatus: params.original.status,
        newStatus: params.original.status,
        actor: params.actor,
        summary: `Superseded by replacement certificate ${replacement.certificateReference} (v${replacement.versionNumber}).`,
        reason: cleanReason,
        nowIso,
      }),
    ],
    updatedAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
  };

  return { updatedOriginal, replacement };
}

export function revokeCertificateHelper(params: {
  certificate: MedicalCertificateRecord;
  actor: CertificateActorContext;
  revocationReason: string;
  nowIso?: string;
}): MedicalCertificateRecord {
  if (!canDoctorApproveOrIssueCertificate(params.actor)) {
    throw new Error(
      'Access denied: only an active licensed Doctor may revoke an issued clinical certificate.'
    );
  }
  if (!canActorAccessCertificateBranch(params.actor, params.certificate.branchId)) {
    throw new Error('Access denied: doctor is not assigned to this certificate branch.');
  }
  if (params.certificate.status !== 'Issued') {
    throw new Error(
      `Only Issued certificates may be revoked (current status: ${params.certificate.status}).`
    );
  }
  const cleanReason = params.revocationReason.trim();
  if (cleanReason.length < 5 || cleanReason.length > 300) {
    throw new Error('Revocation reason must be between 5 and 300 characters.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...params.certificate,
    status: 'Revoked',
    revokedAt: nowIso,
    revokedByUid: params.actor.uid,
    revokedByName: params.actor.name,
    revocationReason: cleanReason,
    history: [
      ...params.certificate.history,
      buildHistoryEntry({
        action: 'Revoked',
        previousStatus: 'Issued',
        newStatus: 'Revoked',
        actor: params.actor,
        summary: `Certificate ${params.certificate.certificateReference} revoked by ${params.actor.name}.`,
        reason: cleanReason,
        nowIso,
      }),
    ],
    updatedAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
  };
}

// --- Zero-PII Verification & Rate-Limiting ---

const verificationThrottleStore = new Map<string, number[]>();

export function checkVerificationThrottle(
  actorKey: string,
  nowMs: number = Date.now(),
  maxAttempts: number = VERIFICATION_RATE_LIMIT_MAX_ATTEMPTS,
  windowMs: number = VERIFICATION_RATE_LIMIT_WINDOW_MS
): void {
  const key = actorKey || 'anonymous';
  const windowStart = nowMs - windowMs;
  const recent = (verificationThrottleStore.get(key) || []).filter((ts) => ts >= windowStart);
  if (recent.length >= maxAttempts) {
    throw new Error(
      'Rate limit exceeded: too many certificate verification attempts. Please wait 60 seconds and try again.'
    );
  }
  recent.push(nowMs);
  verificationThrottleStore.set(key, recent);
}

export function resetVerificationThrottleForTests(): void {
  verificationThrottleStore.clear();
}

export function buildCertificateVerificationRecord(
  cert: MedicalCertificateRecord,
  verificationCodeHash: string,
  nowIso?: string
): CertificateVerificationRecord {
  const validityStatus: CertificateVerificationRecord['validityStatus'] =
    cert.status === 'Revoked'
      ? 'Revoked'
      : cert.supersededByReference
      ? 'Superseded'
      : 'Valid';

  return {
    id: cert.certificateReference,
    certificateReference: cert.certificateReference,
    verificationCodeHash,
    validityStatus,
    revoked: cert.status === 'Revoked',
    ...(cert.revokedAt ? { revokedAt: cert.revokedAt } : {}),
    ...(cert.supersededByReference ? { supersededByReference: cert.supersededByReference } : {}),
    certificateType: cert.certificateType,
    clinicName: cert.clinicName,
    branchId: cert.branchId,
    branchName: cert.branchName,
    issueDate: cert.issueDate,
    ...(cert.validFrom ? { validFrom: cert.validFrom } : {}),
    ...(cert.validUntil ? { validUntil: cert.validUntil } : {}),
    issuedByUid: cert.issuedByUid || cert.doctorUid,
    updatedAt: nowIso || new Date().toISOString(),
  };
}

export function computeEffectiveValidityStatus(
  record: Pick<
    CertificateVerificationRecord,
    'validityStatus' | 'revoked' | 'validUntil'
  >,
  todayStr: string
): CertificateValidityStatus {
  if (record.revoked || record.validityStatus === 'Revoked') return 'Revoked';
  if (record.validityStatus === 'Superseded') return 'Superseded';
  if (record.validUntil && todayStr > record.validUntil) return 'Expired';
  return 'Valid';
}

export async function verifyCertificateLookup(params: {
  certificateReference: string;
  verificationCode: string;
  verificationRecord?: CertificateVerificationRecord | null;
  todayStr: string;
  nowIso?: string;
}): Promise<CertificateVerificationView> {
  const cleanRef = params.certificateReference.trim().toUpperCase();
  if (!CERTIFICATE_REFERENCE_REGEX.test(cleanRef)) {
    throw new Error('Invalid certificate reference format.');
  }
  const cleanCode = params.verificationCode.trim().toUpperCase();
  if (cleanCode.length < 4) {
    throw new Error('Verification code is required to verify a medical certificate.');
  }

  const record = params.verificationRecord;
  if (!record || record.certificateReference.toUpperCase() !== cleanRef) {
    throw new Error(
      'Certificate verification failed: reference and verification code could not be matched.'
    );
  }

  const providedHash = await hashVerificationCode(cleanCode);
  if (providedHash !== record.verificationCodeHash) {
    throw new Error(
      'Certificate verification failed: reference and verification code could not be matched.'
    );
  }

  const effectiveStatus = computeEffectiveValidityStatus(record, params.todayStr);
  // Return strictly minimum-necessary non-PII verification metadata
  return {
    certificateReference: record.certificateReference,
    certificateType: record.certificateType,
    validityStatus: effectiveStatus,
    clinicName: record.clinicName,
    branchName: record.branchName,
    issueDate: record.issueDate,
    ...(record.validFrom ? { validFrom: record.validFrom } : {}),
    ...(record.validUntil ? { validUntil: record.validUntil } : {}),
    ...(record.revokedAt ? { revokedAt: record.revokedAt } : {}),
    ...(record.supersededByReference
      ? { supersededByReference: record.supersededByReference }
      : {}),
    checkedAt: params.nowIso || new Date().toISOString(),
  };
}

// --- Deterministic Real %PDF-1.4 Binary PDF Generator ---

function sanitizePdfAscii(text: string): string {
  return String(text || '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .trim();
}

function wrapTextLines(text: string, maxChars: number = 82): string[] {
  const words = String(text || '')
    .replace(/[\r\n]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current = `${current} ${w}`;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function generateCertificatePdfBytes(cert: MedicalCertificateRecord): Uint8Array {
  const title = cert.customDocumentTitle || cert.certificateType;
  const statusBanner =
    cert.status === 'Revoked'
      ? `STATUS: REVOKED (${cert.revocationReason || 'Revoked by Doctor'})`
      : cert.supersededByReference
      ? `STATUS: SUPERSEDED BY ${cert.supersededByReference}`
      : `STATUS: ISSUED CLINICAL DOCUMENT (Version ${cert.versionNumber || 1})`;

  const lines: Array<{ text: string; bold?: boolean; size?: number; gapAfter?: number }> = [
    { text: cert.clinicName || 'SmartCare Clinic', bold: true, size: 16, gapAfter: 18 },
    {
      text: `Branch: ${cert.branchName} (${cert.branchId})`,
      size: 10,
      gapAfter: 16,
    },
    { text: title.toUpperCase(), bold: true, size: 14, gapAfter: 16 },
    {
      text: `Certificate Ref: ${cert.certificateReference}  |  Verification Code: ${cert.verificationCode}`,
      bold: true,
      size: 10,
      gapAfter: 14,
    },
    { text: statusBanner, bold: true, size: 10, gapAfter: 16 },
    ...(cert.supersedesReference
      ? [
          {
            text: `Supersedes Certificate: ${cert.supersedesReference} (${cert.replacementReason || 'Doctor correction'})`,
            size: 9,
            gapAfter: 14,
          },
        ]
      : []),
    {
      text: `Patient: ${cert.patientName}  |  Permanent Patient ID: ${cert.patientCode}`,
      size: 10,
      gapAfter: 14,
    },
    {
      text: `Consultation Ref: ${cert.consultationId}  |  Visit Date: ${cert.visitDate}`,
      size: 10,
      gapAfter: 14,
    },
    {
      text: `Issue Date: ${cert.issueDate}${cert.validFrom ? `  |  Valid From: ${cert.validFrom}` : ''}${cert.validUntil ? `  |  Valid Until: ${cert.validUntil}` : ''}`,
      size: 10,
      gapAfter: 14,
    },
    ...(cert.leaveFromDate && cert.leaveToDate
      ? [
          {
            text: `Approved Leave Period: ${cert.leaveFromDate} to ${cert.leaveToDate}`,
            size: 10,
            gapAfter: 16,
          },
        ]
      : []),
    { text: 'Doctor-Authored Clinical Statement:', bold: true, size: 11, gapAfter: 14 },
  ];

  for (const wrapped of wrapTextLines(cert.clinicalStatements, 80)) {
    lines.push({ text: wrapped, size: 10, gapAfter: 13 });
  }

  if (cert.restrictionsOrNotes) {
    lines.push({ text: 'Clinical Notes / Restrictions:', bold: true, size: 10, gapAfter: 14 });
    for (const wrapped of wrapTextLines(cert.restrictionsOrNotes, 80)) {
      lines.push({ text: wrapped, size: 10, gapAfter: 13 });
    }
  }

  lines.push({ text: ' ', size: 10, gapAfter: 16 });
  lines.push({
    text: `Issuing Doctor: ${cert.doctorName}${cert.doctorQualification ? ` (${cert.doctorQualification})` : ''}`,
    bold: true,
    size: 10,
    gapAfter: 14,
  });
  if (cert.doctorRegistrationNumber) {
    lines.push({
      text: `Medical Registration No: ${cert.doctorRegistrationNumber}`,
      size: 10,
      gapAfter: 14,
    });
  }
  lines.push({
    text: `Sign-Off Disclosure: ${cert.visualSignOffLabel || CERTIFICATE_VISUAL_SIGN_OFF_LABEL}`,
    size: 8,
    gapAfter: 12,
  });
  lines.push({
    text: 'Verification: Confirm status using the Certificate Ref and Verification Code in SmartCare.',
    size: 8,
    gapAfter: 12,
  });

  const streamCommands: string[] = ['BT'];
  let y = 780;
  for (const line of lines.slice(0, 48)) {
    if (y < 48) break;
    const fontKey = line.bold ? '/F2' : '/F1';
    const fontSize = line.size || 10;
    streamCommands.push(`${fontKey} ${fontSize} Tf`);
    streamCommands.push(`1 0 0 1 48 ${y} Tm`);
    streamCommands.push(`(${sanitizePdfAscii(line.text)}) Tj`);
    y -= line.gapAfter || 14;
  }
  streamCommands.push('ET');
  const streamContent = streamCommands.join('\n');
  const encoder = new TextEncoder();
  const streamByteLength = encoder.encode(streamContent).byteLength;

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${streamByteLength} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
  ];

  let pdfBody = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(encoder.encode(pdfBody).byteLength);
    pdfBody += obj;
  }

  const xrefOffset = encoder.encode(pdfBody).byteLength;
  let xref = `xref\n0 ${objects.length + 1}\n`;
  xref += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i += 1) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return encoder.encode(pdfBody + xref + trailer);
}
