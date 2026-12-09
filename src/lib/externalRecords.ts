import {
  ExternalMedicalRecord,
  ExternalRecordCategory,
  ExternalRecordFacilityType,
  ExternalRecordConsentMethod,
  ExternalRecordImportStatus,
  ExternalRecordHistoryEntry,
  ExternalRecordReconciliationReview,
  ReconciledMedication,
  ReconciledFinding,
  StaffRole,
} from '../types/clinic';

export const PERMITTED_EXTERNAL_RECORD_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export const MAX_EXTERNAL_RECORD_FILE_SIZE = 15 * 1024 * 1024; // 15 Megabytes

export const PROHIBITED_EXECUTABLE_EXTENSIONS = [
  '.exe',
  '.bat',
  '.cmd',
  '.sh',
  '.vbs',
  '.js',
  '.msi',
  '.dll',
  '.com',
  '.scr',
  '.jar',
  '.apk',
  '.bin',
  '.app',
  '.pif',
  '.vbe',
  '.wsf',
  '.wsh',
] as const;

export interface FileValidationResult {
  valid: boolean;
  error?: string;
}

export function validateExternalRecordFile(file: {
  name: string;
  type: string;
  size: number;
}): FileValidationResult {
  if (!file || !file.name) {
    return { valid: false, error: 'A valid document file is required.' };
  }

  const lowerName = file.name.toLowerCase();
  for (const ext of PROHIBITED_EXECUTABLE_EXTENSIONS) {
    if (lowerName.endsWith(ext)) {
      return {
        valid: false,
        error: `Executable and script files (${ext}) are strictly prohibited for medical safety.`,
      };
    }
  }

  if (file.size <= 0) {
    return { valid: false, error: 'File appears to be empty (0 bytes).' };
  }

  if (file.size > MAX_EXTERNAL_RECORD_FILE_SIZE) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      valid: false,
      error: `File size (${sizeMb} MB) exceeds maximum permitted limit of 15 MB.`,
    };
  }

  const normalizedMime = (file.type || '').toLowerCase();
  const isPermittedMime = (PERMITTED_EXTERNAL_RECORD_MIME_TYPES as readonly string[]).includes(
    normalizedMime
  );

  // Fallback check on file extension if browser didn't resolve mime type accurately
  const hasPermittedExt =
    lowerName.endsWith('.pdf') ||
    lowerName.endsWith('.png') ||
    lowerName.endsWith('.jpg') ||
    lowerName.endsWith('.jpeg') ||
    lowerName.endsWith('.webp');

  if (!isPermittedMime && !hasPermittedExt) {
    return {
      valid: false,
      error: `Unsupported file format (${file.type || 'unknown'}). Allowed: PDF, PNG, JPG, WEBP.`,
    };
  }

  return { valid: true };
}

export function sanitizeFileName(name: string): string {
  return (name || 'external_document')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_{2,}/g, '_');
}

export function buildExternalRecordStorageKey(
  clinicId: string,
  patientId: string,
  recordReference: string,
  fileName: string
): string {
  const safeClinic = (clinicId || 'smartcare').replace(/[^a-zA-Z0-9-]/g, '');
  const safePatient = (patientId || 'unknown_patient').replace(/[^a-zA-Z0-9-]/g, '');
  const safeRef = (recordReference || `EXT-${Date.now()}`).replace(/[^a-zA-Z0-9-]/g, '');
  const safeFile = sanitizeFileName(fileName);
  return `clinics/${safeClinic}/patients/${safePatient}/external-records/${safeRef}_${safeFile}`;
}

export function generateExternalRecordReference(sequenceNumber: number): string {
  const year = new Date().getFullYear();
  const padded = String(Math.max(1, sequenceNumber)).padStart(4, '0');
  return `EXT-${year}-${padded}`;
}

export interface IntakeValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateExternalRecordIntake(
  record: Partial<ExternalMedicalRecord>
): IntakeValidationResult {
  const errors: string[] = [];

  if (!record.patientId?.trim()) {
    errors.push('Permanent Patient ID is required.');
  }
  if (!record.patientName?.trim()) {
    errors.push('Patient name is required.');
  }
  if (!record.branchId?.trim()) {
    errors.push('Branch assignment is required.');
  }
  if (!record.sourceOrganization?.trim()) {
    errors.push('Source organization (hospital, clinic, or diagnostic centre) is required.');
  }
  if (!record.documentDate?.trim()) {
    errors.push('Document date is required.');
  } else if (!/^\d{4}-\d{2}-\d{2}/.test(record.documentDate)) {
    errors.push('Document date must follow YYYY-MM-DD format.');
  }
  if (!record.category) {
    errors.push('Document clinical category is required.');
  }
  if (!record.consentMethod) {
    errors.push('Documented consent or legal authorization method is required.');
  }
  if (!record.fileName?.trim()) {
    errors.push('File name is required.');
  }
  if (!record.fileSha256 || !/^[0-9a-f]{64}$/i.test(record.fileSha256)) {
    errors.push('Cryptographic SHA-256 integrity hash (64 hex characters) is required.');
  }
  if (!record.storageObjectKey?.trim()) {
    errors.push('Private storage object key is required.');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export interface DuplicateCheckResult {
  isDuplicate: boolean;
  type?: 'identical_hash' | 'metadata_collision';
  existingRecord?: ExternalMedicalRecord;
  message?: string;
}

export function detectDuplicateExternalRecord(
  existingRecords: ExternalMedicalRecord[],
  candidate: {
    patientId: string;
    fileSha256: string;
    documentDate?: string;
    sourceOrganization?: string;
    category?: ExternalRecordCategory;
    currentRecordId?: string;
  }
): DuplicateCheckResult {
  if (!candidate.patientId || !candidate.fileSha256) {
    return { isDuplicate: false };
  }

  const patientRecords = existingRecords.filter(
    (r) =>
      r.patientId === candidate.patientId &&
      r.id !== candidate.currentRecordId &&
      r.status !== 'Rejected' &&
      r.status !== 'Superseded'
  );

  // 1. Strict SHA-256 match
  const hashMatch = patientRecords.find(
    (r) => r.fileSha256.toLowerCase() === candidate.fileSha256.toLowerCase()
  );
  if (hashMatch) {
    return {
      isDuplicate: true,
      type: 'identical_hash',
      existingRecord: hashMatch,
      message: `An identical file was already registered for this patient under reference ${hashMatch.recordReference} (Status: ${hashMatch.status}).`,
    };
  }

  // 2. Exact metadata match (same doc date, source org, and category)
  if (candidate.documentDate && candidate.sourceOrganization && candidate.category) {
    const metaMatch = patientRecords.find(
      (r) =>
        r.documentDate === candidate.documentDate &&
        (r.sourceOrganization || '').trim().toLowerCase() === candidate.sourceOrganization!.trim().toLowerCase() &&
        r.category === candidate.category
    );
    if (metaMatch) {
      return {
        isDuplicate: true,
        type: 'metadata_collision',
        existingRecord: metaMatch,
        message: `A matching external record (${candidate.category} from ${candidate.sourceOrganization} dated ${candidate.documentDate}) already exists under reference ${metaMatch.recordReference}.`,
      };
    }
  }

  return { isDuplicate: false };
}

export function buildExternalRecordHistoryEntry(
  action: ExternalRecordHistoryEntry['action'],
  fromStatus: ExternalRecordImportStatus | undefined,
  toStatus: ExternalRecordImportStatus,
  actor: { uid: string; name: string; role: StaffRole | 'Patient' },
  notes?: string,
  reconciliationSummarySnippet?: string
): ExternalRecordHistoryEntry {
  return {
    id: `ext-hist-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    action,
    fromStatus,
    toStatus,
    performedAt: new Date().toISOString(),
    performedByUid: actor.uid,
    performedByName: actor.name,
    performedByRole: actor.role,
    notes: notes?.trim() || undefined,
    reconciliationSummarySnippet: reconciliationSummarySnippet?.trim() || undefined,
  };
}

export function claimRecordForReviewHelper(
  record: ExternalMedicalRecord,
  doctor: { uid: string; name: string; role: StaffRole }
): { record: ExternalMedicalRecord; error?: string } {
  if (doctor.role !== 'Doctor' && doctor.role !== 'Admin') {
    return { record, error: 'Only authorized physicians may claim external medical records for clinical review.' };
  }
  if (record.status === 'Accepted') {
    return { record, error: 'This external record has already been clinically reconciled and accepted.' };
  }
  if (record.status === 'Rejected') {
    return { record, error: 'This external record was previously rejected.' };
  }

  const now = new Date().toISOString();
  const updated: ExternalMedicalRecord = {
    ...record,
    status: 'Under Doctor Review',
    assignedDoctorUid: doctor.uid,
    assignedDoctorName: doctor.name.startsWith('Dr.') ? doctor.name : `Dr. ${doctor.name}`,
    reviewClaimedAt: now,
    updatedAt: now,
    updatedByUid: doctor.uid,
    history: [
      ...record.history,
      buildExternalRecordHistoryEntry(
        'Claim Review',
        record.status,
        'Under Doctor Review',
        doctor,
        `Doctor claimed external record for clinical review.`
      ),
    ],
  };

  return { record: updated };
}

export interface DoctorAcceptanceInput {
  summary: string;
  clinicalInterpretation: string;
  reconciledDiagnoses: string[];
  reconciledMedications: ReconciledMedication[];
  findings: ReconciledFinding[];
  releaseToPatientPortal: boolean;
  notes?: string;
}

export function acceptExternalRecordHelper(
  record: ExternalMedicalRecord,
  doctor: { uid: string; name: string; role: StaffRole },
  input: DoctorAcceptanceInput
): { record: ExternalMedicalRecord; error?: string } {
  if (doctor.role !== 'Doctor') {
    return {
      record,
      error: 'Doctor authorization required. Only a verified physician can accept external clinical records.',
    };
  }
  if (!input.clinicalInterpretation?.trim() || input.clinicalInterpretation.trim().length < 10) {
    return {
      record,
      error: 'Clinical interpretation and reconciliation reasoning must be at least 10 characters long.',
    };
  }
  if (!input.summary?.trim()) {
    return {
      record,
      error: 'Reconciliation summary is required for patient timeline presentation.',
    };
  }

  const now = new Date().toISOString();
  const reconciliation: ExternalRecordReconciliationReview = {
    reviewedAt: now,
    reviewedByDoctorUid: doctor.uid,
    reviewedByDoctorName: doctor.name,
    summary: input.summary.trim(),
    clinicalInterpretation: input.clinicalInterpretation.trim(),
    reconciledDiagnoses: input.reconciledDiagnoses || [],
    reconciledMedications: input.reconciledMedications || [],
    findings: input.findings || [],
    actionTaken: 'Accepted into Timeline',
    releaseToPatientPortal: input.releaseToPatientPortal !== false,
    releasedAt: input.releaseToPatientPortal !== false ? now : undefined,
    releasedByDoctorUid: input.releaseToPatientPortal !== false ? doctor.uid : undefined,
  };

  const doctorDisplayName = doctor.name.startsWith('Dr.') ? doctor.name : `Dr. ${doctor.name}`;
  const updated: ExternalMedicalRecord = {
    ...record,
    status: 'Accepted',
    assignedDoctorUid: doctor.uid,
    assignedDoctorName: doctorDisplayName,
    reconciliation,
    rejectionReason: undefined,
    clarificationRequest: undefined,
    timelineBadgeLabel: `[EXTERNAL RECORD — Verified by ${doctorDisplayName}]`,
    updatedAt: now,
    updatedByUid: doctor.uid,
    history: [
      ...record.history,
      buildExternalRecordHistoryEntry(
        'Doctor Acceptance',
        record.status,
        'Accepted',
        { ...doctor, name: doctorDisplayName },
        input.notes || `Reconciled and accepted into patient timeline by ${doctorDisplayName}.`,
        input.summary.trim()
      ),
    ],
  };

  return { record: updated };
}

export function rejectExternalRecordHelper(
  record: ExternalMedicalRecord,
  doctor: { uid: string; name: string; role: StaffRole },
  rejectionReason: string
): { record: ExternalMedicalRecord; error?: string } {
  if (doctor.role !== 'Doctor' && doctor.role !== 'Admin') {
    return {
      record,
      error: 'Only an authorized doctor or clinical administrator can reject an external record.',
    };
  }
  const cleanReason = (rejectionReason || '').trim();
  if (cleanReason.length < 5) {
    return {
      record,
      error: 'Rejection reason must be at least 5 characters long and provide clear clinical justification.',
    };
  }

  const now = new Date().toISOString();
  const updated: ExternalMedicalRecord = {
    ...record,
    status: 'Rejected',
    rejectionReason: cleanReason,
    assignedDoctorUid: doctor.uid,
    assignedDoctorName: doctor.name,
    updatedAt: now,
    updatedByUid: doctor.uid,
    history: [
      ...record.history,
      buildExternalRecordHistoryEntry(
        'Doctor Rejection',
        record.status,
        'Rejected',
        doctor,
        `External record rejected. Reason: ${cleanReason}`
      ),
    ],
  };

  return { record: updated };
}

export function requestClarificationHelper(
  record: ExternalMedicalRecord,
  doctor: { uid: string; name: string; role: StaffRole },
  clarificationMessage: string
): { record: ExternalMedicalRecord; error?: string } {
  if (doctor.role !== 'Doctor' && doctor.role !== 'Admin') {
    return {
      record,
      error: 'Only an authorized doctor or administrator can request clarification on external records.',
    };
  }
  const cleanMessage = (clarificationMessage || '').trim();
  if (cleanMessage.length < 5) {
    return {
      record,
      error: 'Clarification request must be at least 5 characters.',
    };
  }

  const now = new Date().toISOString();
  const updated: ExternalMedicalRecord = {
    ...record,
    status: 'Pending Review',
    clarificationRequest: cleanMessage,
    assignedDoctorUid: doctor.uid,
    assignedDoctorName: doctor.name,
    updatedAt: now,
    updatedByUid: doctor.uid,
    history: [
      ...record.history,
      buildExternalRecordHistoryEntry(
        'Clarification Requested',
        record.status,
        'Pending Review',
        doctor,
        `Clarification requested from patient/source: ${cleanMessage}`
      ),
    ],
  };

  return { record: updated };
}

export function supersedeExternalRecordHelper(
  record: ExternalMedicalRecord,
  actor: { uid: string; name: string; role: StaffRole },
  newRecordReference: string,
  reason: string
): { record: ExternalMedicalRecord; error?: string } {
  const now = new Date().toISOString();
  const updated: ExternalMedicalRecord = {
    ...record,
    status: 'Superseded',
    supersededByRecordId: newRecordReference,
    updatedAt: now,
    updatedByUid: actor.uid,
    history: [
      ...record.history,
      buildExternalRecordHistoryEntry(
        'Superseded',
        record.status,
        'Superseded',
        actor,
        `Superseded by ${newRecordReference}. Reason: ${reason || 'Updated document provided'}`
      ),
    ],
  };

  return { record: updated };
}

export interface FormattedTimelineExternalItem {
  id: string;
  recordReference: string;
  badgeLabel: string;
  category: ExternalRecordCategory;
  sourceOrganization: string;
  facilityType: ExternalRecordFacilityType;
  documentDate: string;
  uploadDate: string;
  verifiedByDoctor: string;
  reconciliationSummary: string;
  reconciledDiagnoses: string[];
  reconciledMedications: ReconciledMedication[];
  findings: ReconciledFinding[];
  fileName: string;
  fileSha256: string;
  storageObjectKey: string;
  releasedToPortal: boolean;
}

export function formatExternalRecordForTimeline(
  record: ExternalMedicalRecord
): FormattedTimelineExternalItem | null {
  if (record.status !== 'Accepted' || !record.reconciliation) {
    return null;
  }

  return {
    id: record.id,
    recordReference: record.recordReference,
    badgeLabel: record.timelineBadgeLabel || `[EXTERNAL RECORD — Verified by Dr. ${record.reconciliation.reviewedByDoctorName}]`,
    category: record.category,
    sourceOrganization: record.sourceOrganization,
    facilityType: record.facilityType,
    documentDate: record.documentDate,
    uploadDate: record.uploadDate,
    verifiedByDoctor: record.reconciliation.reviewedByDoctorName,
    reconciliationSummary: record.reconciliation.summary,
    reconciledDiagnoses: record.reconciliation.reconciledDiagnoses || [],
    reconciledMedications: record.reconciliation.reconciledMedications || [],
    findings: record.reconciliation.findings || [],
    fileName: record.fileName,
    fileSha256: record.fileSha256,
    storageObjectKey: record.storageObjectKey,
    releasedToPortal: record.reconciliation.releaseToPatientPortal,
  };
}
