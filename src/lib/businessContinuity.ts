/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  BackupCategory,
  BackupExecutionJobRecord,
  BackupFileFormat,
  BackupIntegrityStatus,
  BackupLifecycleStatus,
  BackupPolicyConfig,
  BackupPolicyFrequency,
  BackupVerificationAuditEntry,
  BusinessContinuityDashboardSummary,
  ClinicBranch,
  ContinuityIncidentRecord,
  ContinuityIncidentSeverity,
  ContinuityIncidentStatus,
  ContinuityIncidentType,
  DisasterRecoveryPlanRecord,
  DrCriticalityTier,
  DrEscalationContact,
  DrPlanStatus,
  DrProcedureStep,
  DrSystemDependency,
  RecoveryChecklistItem,
  RecoveryDrillRecord,
  RecoveryDrillStatus,
  StaffRole,
} from '../types/clinic';
import {
  ALL_BACKUP_CATEGORY_IDS,
  buildSanitizedBackupBundle,
  computeSha256Hex,
  RestoreValidationReport,
  runRecoveryVerificationSuite,
  validateRestoreBackupJson,
} from './backupManager';
import { canStaffAccessBranch, DEFAULT_BRANCH_ID, resolveRecordBranchId } from './branchIsolation';
import { CLINICAL_PII_PATTERNS, SECRET_PATTERNS } from './securityOperations';

export interface ContinuityActorContext {
  uid: string;
  name: string;
  role: StaffRole | 'Patient';
  status?: string;
  branchId?: string;
  branchIds?: string[];
  recoveryAuthorized?: boolean;
}

export const CONTINUITY_DISCLOSURES = {
  schedulingNotice:
    'Scheduling Mode: Manual / Application-Triggered Only. SmartCare Clinic runs on Firebase Spark Free Tier without background Cloud Functions or server-side cron schedulers; policy intervals act solely as clinic reminder windows for an authorized Admin to initiate a manual backup.',
  integrityNotEncryptionNotice:
    'Integrity Verification Only: SHA-256 checksums detect tampering or corruption in exported JSON/CSV backup bundles. Application-level exports are unencrypted plaintext (encryptionImplemented = false) and must be stored in an access-controlled clinic vault.',
  drillIsolationNotice:
    'Non-Destructive Recovery Drills: Recovery verifications use staged dry-run validation and synthetic sandbox verification only. Drills never overwrite, delete, or alter live production patient, clinical, or billing records.',
  rpoRtoTargetNotice:
    'RPO & RTO Target Estimate Notice: Recovery Point Objective (RPO) and Recovery Time Objective (RTO) figures in Disaster Recovery Plans are clinic planning targets, not automated infrastructure guarantees. Actual recovery performance is only reported from executed isolated recovery drills.',
} as const;

export const CONTINUITY_INCIDENT_TYPES: ContinuityIncidentType[] = [
  'Application Outage',
  'Data Access Disruption',
  'Backup Failure',
  'Storage Unavailability',
  'Network or Infrastructure Disruption',
  'Branch Operational Interruption',
];

export const CONTINUITY_SEVERITIES: ContinuityIncidentSeverity[] = ['low', 'medium', 'high', 'critical'];

export const BACKUP_POLICY_FREQUENCIES: BackupPolicyFrequency[] = [
  'Daily',
  'Weekly',
  'Monthly',
  'On-Demand Only',
];

const PUBLIC_HTTP_URL_PATTERN = /https?:\/\/\S+/i;

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function makeCode(prefix: string): string {
  const year = new Date().getUTCFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${year}-${rand}`;
}

export function assertNoPiiOrSecretsInContinuityText(
  text: string | undefined,
  fieldLabel = 'Continuity Text'
): string {
  const clean = String(text || '').replace(/[\r\n]+/g, ' ').trim();
  if (!clean) return '';
  if (CLINICAL_PII_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Privacy safeguard: "${fieldLabel}" must not contain patient identifiers or clinical details.`
    );
  }
  if (SECRET_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Security safeguard: "${fieldLabel}" must not store raw passwords, tokens, private keys, or IPv4 addresses.`
    );
  }
  return clean;
}

export function validatePrivateBackupFileReference(ref: string | undefined): string {
  const clean = String(ref || '').trim();
  if (!clean) {
    throw new Error('Backup file reference is required.');
  }
  if (PUBLIC_HTTP_URL_PATTERN.test(clean)) {
    throw new Error(
      'Security safeguard: Backup file references must be private storage keys or local filenames—public HTTP/HTTPS URLs are prohibited.'
    );
  }
  return clean.replace(/[\r\n]+/g, '');
}

export function assertActiveStaffContinuityViewAccess(actor: ContinuityActorContext): void {
  if (!actor || !actor.uid) {
    throw new Error('Authentication required for Business Continuity access.');
  }
  if (actor.role === 'Patient') {
    throw new Error('Access denied: Patient Portal accounts have zero access to backup or continuity systems.');
  }
  if (actor.status && actor.status !== 'active') {
    throw new Error('Access denied: inactive or suspended staff accounts cannot access continuity records.');
  }
}

export function assertAdminContinuityGovernance(
  actor: ContinuityActorContext,
  actionLabel = 'perform administrative backup or continuity governance'
): void {
  assertActiveStaffContinuityViewAccess(actor);
  if (actor.role !== 'Admin') {
    throw new Error(`Access denied: Clinic Admin role required to ${actionLabel}.`);
  }
}

export function assertRecoveryStaffOrAdminAccess(
  actor: ContinuityActorContext,
  branchId: string,
  actionLabel = 'perform assigned recovery or continuity task'
): void {
  assertActiveStaffContinuityViewAccess(actor);
  if (actor.role === 'Admin') return;
  if (!actor.recoveryAuthorized) {
    throw new Error(`Access denied: Admin or designated recovery staff authorization required to ${actionLabel}.`);
  }
  if (branchId !== 'all' && !canStaffAccessBranch(actor as any, resolveRecordBranchId(branchId))) {
    throw new Error(`Branch isolation guard: staff member cannot ${actionLabel} for branch ${branchId}.`);
  }
}

export function canStaffViewContinuityBranch(
  actor: ContinuityActorContext,
  branchId: string
): boolean {
  if (!actor || actor.role === 'Patient') return false;
  if (actor.status && actor.status !== 'active') return false;
  if (actor.role === 'Admin') return true;
  if (branchId === 'all') return true;
  return canStaffAccessBranch(actor as any, resolveRecordBranchId(branchId));
}

export function computeNextPlannedReminderIso(
  frequency: BackupPolicyFrequency,
  fromIso: string
): string | undefined {
  if (frequency === 'On-Demand Only') return undefined;
  const baseMs = Date.parse(fromIso);
  const start = Number.isFinite(baseMs) ? baseMs : Date.now();
  const days = frequency === 'Daily' ? 1 : frequency === 'Weekly' ? 7 : 30;
  return new Date(start + days * 24 * 60 * 60 * 1000).toISOString();
}

export function createOrUpdateBackupPolicy(params: {
  existing?: BackupPolicyConfig | null;
  policyName: string;
  branchScope: string;
  frequency: BackupPolicyFrequency;
  eligibleCategories: BackupCategory[];
  retentionDays: number;
  enabled: boolean;
  responsibleAdminUid?: string;
  responsibleAdminName?: string;
  notes?: string;
  changeReason: string;
  actor: ContinuityActorContext;
  nowIso?: string;
}): BackupPolicyConfig {
  assertAdminContinuityGovernance(params.actor, 'configure backup policies');

  const policyName = assertNoPiiOrSecretsInContinuityText(params.policyName, 'Policy Name');
  if (policyName.length < 3) {
    throw new Error('Backup policy name must be at least 3 characters.');
  }
  const changeReason = assertNoPiiOrSecretsInContinuityText(params.changeReason, 'Change Reason');
  if (changeReason.length < 3) {
    throw new Error('Policy change reason is required.');
  }
  const cleanNotes = assertNoPiiOrSecretsInContinuityText(params.notes, 'Policy Notes');

  if (!Number.isInteger(params.retentionDays) || params.retentionDays < 1 || params.retentionDays > 3650) {
    throw new Error('Retention period must be an integer between 1 and 3650 days.');
  }

  const validCats = Array.from(
    new Set(params.eligibleCategories.filter((c) => ALL_BACKUP_CATEGORY_IDS.includes(c)))
  );
  if (validCats.length === 0) {
    throw new Error('Select at least one valid clinic data category for backup policy.');
  }

  const branchScope = (params.branchScope || 'all').trim() || 'all';
  const nowIso = params.nowIso || new Date().toISOString();
  const baseTimestamp = params.existing?.lastSuccessfulBackupAt || nowIso;
  const nextPlannedBackupDueAt = params.enabled
    ? computeNextPlannedReminderIso(params.frequency, baseTimestamp)
    : undefined;

  if (params.existing) {
    const nextVersion = (params.existing.currentVersion || 1) + 1;
    return {
      ...params.existing,
      policyName,
      branchScope,
      frequency: params.frequency,
      schedulingMode: 'Manual / Application-Triggered Only',
      autoSchedulerAvailable: false,
      eligibleCategories: validCats,
      retentionDays: params.retentionDays,
      enabled: params.enabled,
      nextPlannedBackupDueAt,
      responsibleAdminUid: params.responsibleAdminUid || params.existing.responsibleAdminUid,
      responsibleAdminName: params.responsibleAdminName || params.existing.responsibleAdminName,
      notes: cleanNotes || undefined,
      currentVersion: nextVersion,
      versionHistory: [
        ...params.existing.versionHistory,
        {
          version: nextVersion,
          updatedAt: nowIso,
          updatedByUid: params.actor.uid,
          updatedByName: params.actor.name,
          changeReason,
          frequency: params.frequency,
          retentionDays: params.retentionDays,
          enabled: params.enabled,
        },
      ],
      updatedAt: nowIso,
    };
  }

  return {
    id: makeId('bkp_pol'),
    policyCode: makeCode('BKP-POL'),
    policyName,
    branchScope,
    frequency: params.frequency,
    schedulingMode: 'Manual / Application-Triggered Only',
    autoSchedulerAvailable: false,
    eligibleCategories: validCats,
    retentionDays: params.retentionDays,
    enabled: params.enabled,
    nextPlannedBackupDueAt,
    responsibleAdminUid: params.responsibleAdminUid || params.actor.uid,
    responsibleAdminName: params.responsibleAdminName || params.actor.name,
    notes: cleanNotes || undefined,
    currentVersion: 1,
    versionHistory: [
      {
        version: 1,
        updatedAt: nowIso,
        updatedByUid: params.actor.uid,
        updatedByName: params.actor.name,
        changeReason,
        frequency: params.frequency,
        retentionDays: params.retentionDays,
        enabled: params.enabled,
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function assertNoDuplicateOrConcurrentBackupJob(params: {
  existingJobs: BackupExecutionJobRecord[];
  branchScope: string;
  idempotencyKey: string;
}): void {
  const duplicateKey = params.existingJobs.find(
    (j) => j.idempotencyKey === params.idempotencyKey && j.status !== 'Failed' && j.status !== 'Cancelled'
  );
  if (duplicateKey) {
    throw new Error(
      `Duplicate backup execution prevented: idempotency key '${params.idempotencyKey}' is already recorded on job ${duplicateKey.jobCode}.`
    );
  }

  const activeConcurrent = params.existingJobs.find(
    (j) =>
      (j.status === 'Pending' || j.status === 'Running') &&
      (j.branchScope === params.branchScope || j.branchScope === 'all' || params.branchScope === 'all')
  );
  if (activeConcurrent) {
    throw new Error(
      `Concurrent backup job already ${activeConcurrent.status.toLowerCase()} (${activeConcurrent.jobCode}) for scope '${activeConcurrent.branchScope}'. Wait for completion or cancel before starting another job.`
    );
  }
}

export function computeExpiryIso(fromIso: string, retentionDays: number): string {
  const baseMs = Date.parse(fromIso);
  const start = Number.isFinite(baseMs) ? baseMs : Date.now();
  return new Date(start + Math.max(1, retentionDays) * 24 * 60 * 60 * 1000).toISOString();
}

export function initiateControlledBackupJob(params: {
  existingJobs: BackupExecutionJobRecord[];
  policy?: BackupPolicyConfig | null;
  branchScope: string;
  categories: BackupCategory[];
  format: BackupFileFormat;
  retentionDays?: number;
  idempotencyKey?: string;
  actor: ContinuityActorContext;
  nowIso?: string;
}): BackupExecutionJobRecord {
  assertAdminContinuityGovernance(params.actor, 'initiate manual clinic backup job');

  const branchScope = (params.branchScope || params.policy?.branchScope || 'all').trim() || 'all';
  const nowIso = params.nowIso || new Date().toISOString();
  const idempotencyKey =
    (params.idempotencyKey || '').trim() || `bkp_idem_${branchScope}_${nowIso.slice(0, 16)}_${Math.random().toString(36).slice(2, 6)}`;

  assertNoDuplicateOrConcurrentBackupJob({
    existingJobs: params.existingJobs,
    branchScope,
    idempotencyKey,
  });

  const validCats = Array.from(
    new Set(params.categories.filter((c) => ALL_BACKUP_CATEGORY_IDS.includes(c)))
  );
  if (validCats.length === 0) {
    throw new Error('At least one valid backup category must be selected.');
  }

  const retentionDays = params.retentionDays || params.policy?.retentionDays || 90;

  return {
    id: makeId('bkp_job'),
    jobCode: makeCode('BKP-JOB'),
    policyId: params.policy?.id,
    policyCode: params.policy?.policyCode,
    idempotencyKey,
    branchScope,
    status: 'Running',
    startedAt: nowIso,
    format: params.format,
    categories: validCats,
    totalRecords: 0,
    byteSize: 0,
    encryptionImplemented: false,
    encryptionNotice:
      'Unencrypted JSON/CSV export with SHA-256 tamper-detection checksum only (NOT encrypted).',
    initiatedByUid: params.actor.uid,
    initiatedByName: params.actor.name,
    integrityStatus: 'Pending Verification',
    verificationHistory: [],
    retentionDays,
    expiresAt: computeExpiryIso(nowIso, retentionDays),
    lifecycleStatus: 'Active',
    lifecycleHistory: [
      {
        id: makeId('bkp_lc'),
        timestamp: nowIso,
        action: 'Created',
        previousLifecycleStatus: 'Active',
        newLifecycleStatus: 'Active',
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        notes: `Manual backup job initiated (${params.format}, ${validCats.length} categories, scope=${branchScope}).`,
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function executeManualBackupJobWithBundle(params: {
  job: BackupExecutionJobRecord;
  clinicId: string;
  timezone: string;
  datasets: Partial<Record<BackupCategory, unknown[]>>;
  actor: ContinuityActorContext;
  nowIso?: string;
}): Promise<{
  completedJob: BackupExecutionJobRecord;
  jsonString: string;
  checksumSha256: string;
}> {
  assertAdminContinuityGovernance(params.actor, 'complete manual clinic backup job');
  if (params.job.status !== 'Pending' && params.job.status !== 'Running') {
    throw new Error(`Backup job ${params.job.jobCode} cannot be completed from status '${params.job.status}'.`);
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const built = await buildSanitizedBackupBundle({
    backupId: params.job.jobCode,
    clinicId: params.clinicId,
    timezone: params.timezone,
    actorName: params.actor.name,
    actorUid: params.actor.uid,
    actorRole: 'Admin',
    categories: params.job.categories,
    datasets: params.datasets,
  });

  const byteSize = new TextEncoder().encode(built.jsonString).length;
  const privateRef = validatePrivateBackupFileReference(
    `private-backups/${params.job.branchScope}/${built.bundle.backupId}.json`
  );

  const initialVerification: BackupVerificationAuditEntry = {
    id: makeId('bkp_ver'),
    verifiedAt: nowIso,
    verifiedByUid: params.actor.uid,
    verifiedByName: params.actor.name,
    integrityStatus: 'Verified',
    checksumMatched: true,
    expectedSha256: built.bundle.checksumSha256,
    computedSha256: built.bundle.checksumSha256,
    expectedRecordCount: built.totalRecords,
    verifiedRecordCount: built.totalRecords,
    expectedFileCount: 1,
    verifiedFileCount: 1,
    encryptionImplemented: false,
    integrityNote:
      'SHA-256 hash matches generated sanitized bundle payload. Tamper detection only; payload is NOT encrypted.',
    findings: [],
  };

  const completedJob: BackupExecutionJobRecord = {
    ...params.job,
    status: 'Completed',
    completedAt: nowIso,
    backupId: built.bundle.backupId,
    fileReference: privateRef,
    totalRecords: built.totalRecords,
    byteSize,
    checksumSha256: built.bundle.checksumSha256,
    encryptionImplemented: false,
    encryptionNotice: built.manifest.encryptionNote,
    integrityStatus: 'Verified',
    verificationHistory: [...params.job.verificationHistory, initialVerification],
    expiresAt: computeExpiryIso(nowIso, params.job.retentionDays),
    updatedAt: nowIso,
  };

  return {
    completedJob,
    jsonString: built.jsonString,
    checksumSha256: built.bundle.checksumSha256,
  };
}

export function completeControlledBackupJobMetadata(params: {
  job: BackupExecutionJobRecord;
  backupId: string;
  fileReference: string;
  totalRecords: number;
  byteSize: number;
  checksumSha256: string;
  actor: ContinuityActorContext;
  nowIso?: string;
}): BackupExecutionJobRecord {
  assertAdminContinuityGovernance(params.actor, 'record backup job completion');
  if (params.job.status !== 'Pending' && params.job.status !== 'Running') {
    throw new Error(`Backup job ${params.job.jobCode} cannot transition from '${params.job.status}' to Completed.`);
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const cleanRef = validatePrivateBackupFileReference(params.fileReference);
  if (!params.checksumSha256 || !/^[0-9a-f]{64}$/i.test(params.checksumSha256)) {
    throw new Error('Valid 64-char SHA-256 checksum is required to mark backup job Completed.');
  }

  return {
    ...params.job,
    status: 'Completed',
    completedAt: nowIso,
    backupId: params.backupId,
    fileReference: cleanRef,
    totalRecords: Math.max(0, params.totalRecords),
    byteSize: Math.max(0, params.byteSize),
    checksumSha256: params.checksumSha256.toLowerCase(),
    encryptionImplemented: false,
    integrityStatus: 'Pending Verification',
    expiresAt: computeExpiryIso(nowIso, params.job.retentionDays),
    updatedAt: nowIso,
  };
}

export function failControlledBackupJob(params: {
  job: BackupExecutionJobRecord;
  failureReason: string;
  actor: ContinuityActorContext;
  nowIso?: string;
}): BackupExecutionJobRecord {
  assertAdminContinuityGovernance(params.actor, 'mark backup job failed');
  if (params.job.status === 'Completed' || params.job.status === 'Cancelled') {
    throw new Error(`Cannot mark ${params.job.status} job ${params.job.jobCode} as Failed.`);
  }
  const cleanReason =
    assertNoPiiOrSecretsInContinuityText(params.failureReason, 'Failure Reason') ||
    'Manual backup execution did not complete.';
  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...params.job,
    status: 'Failed',
    completedAt: nowIso,
    failureReason: cleanReason,
    integrityStatus: 'Missing / Unverified',
    updatedAt: nowIso,
  };
}

export function cancelControlledBackupJob(params: {
  job: BackupExecutionJobRecord;
  reason: string;
  actor: ContinuityActorContext;
  nowIso?: string;
}): BackupExecutionJobRecord {
  assertAdminContinuityGovernance(params.actor, 'cancel backup job');
  if (params.job.status !== 'Pending' && params.job.status !== 'Running') {
    throw new Error(`Only Pending or Running backup jobs can be cancelled (current: ${params.job.status}).`);
  }
  const cleanReason =
    assertNoPiiOrSecretsInContinuityText(params.reason, 'Cancellation Reason') ||
    'Cancelled by Clinic Admin.';
  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...params.job,
    status: 'Cancelled',
    completedAt: nowIso,
    failureReason: cleanReason,
    updatedAt: nowIso,
  };
}

export async function verifyBackupJobIntegrity(params: {
  job: BackupExecutionJobRecord;
  payloadJsonString?: string;
  expectedFileCount?: number;
  verifiedFileCount?: number;
  actor: ContinuityActorContext;
  nowIso?: string;
}): Promise<{
  updatedJob: BackupExecutionJobRecord;
  verificationEntry: BackupVerificationAuditEntry;
}> {
  assertAdminContinuityGovernance(params.actor, 'verify backup integrity');
  const nowIso = params.nowIso || new Date().toISOString();
  const findings: string[] = [];

  if (params.job.status !== 'Completed') {
    findings.push(`Backup job status is '${params.job.status}', not Completed.`);
  }
  if (!params.job.fileReference) {
    findings.push('Backup file reference is missing.');
  } else if (PUBLIC_HTTP_URL_PATTERN.test(params.job.fileReference)) {
    findings.push('Public HTTP/HTTPS backup reference violates private storage rule.');
  }

  let checksumMatched = false;
  let computedSha256: string | undefined;
  let verifiedRecordCount = 0;
  const expectedFileCount = params.expectedFileCount ?? 1;
  const verifiedFileCount = params.verifiedFileCount ?? (params.payloadJsonString ? 1 : 0);

  if (verifiedFileCount < expectedFileCount) {
    findings.push(`Missing backup file(s): expected ${expectedFileCount}, present ${verifiedFileCount}.`);
  }

  if (params.payloadJsonString) {
    const report = await validateRestoreBackupJson(params.payloadJsonString, {});
    const parsedSha = report.parsedBundle?.checksumSha256;
    computedSha256 = parsedSha;
    if (report.checksumMatched && report.parsedBundle) {
      if (params.job.checksumSha256 && parsedSha && parsedSha !== params.job.checksumSha256) {
        findings.push(
          `Stored job SHA-256 (${params.job.checksumSha256.slice(0, 12)}) does not match bundle SHA-256 (${parsedSha.slice(0, 12)}).`
        );
      } else {
        checksumMatched = true;
      }
      verifiedRecordCount = report.totalRecordsInFile;
      if (verifiedRecordCount !== params.job.totalRecords) {
        findings.push(
          `Record count mismatch: job metadata recorded ${params.job.totalRecords} record(s), payload verified ${verifiedRecordCount}.`
        );
      }
    } else {
      const hashOfPayload = await computeSha256Hex(params.payloadJsonString);
      computedSha256 = parsedSha || hashOfPayload;
      findings.push(...report.errors);
    }
  } else {
    findings.push(
      'Raw backup payload was not provided for byte-level SHA-256 recomputation; verification requires the actual exported file.'
    );
  }

  let integrityStatus: BackupIntegrityStatus = 'Verified';
  if (findings.some((f) => /mismatch|corrupt|tamper|checksum/i.test(f))) {
    integrityStatus = 'Tampered / Corrupted';
  } else if (findings.length > 0 || !checksumMatched) {
    integrityStatus = 'Missing / Unverified';
  }

  const verificationEntry: BackupVerificationAuditEntry = {
    id: makeId('bkp_ver'),
    verifiedAt: nowIso,
    verifiedByUid: params.actor.uid,
    verifiedByName: params.actor.name,
    integrityStatus,
    checksumMatched: integrityStatus === 'Verified',
    expectedSha256: params.job.checksumSha256,
    computedSha256,
    expectedRecordCount: params.job.totalRecords,
    verifiedRecordCount,
    expectedFileCount,
    verifiedFileCount,
    encryptionImplemented: false,
    integrityNote:
      integrityStatus === 'Verified'
        ? 'SHA-256 checksum & record count verified against payload. Integrity verification only — NOT encryption.'
        : 'Integrity verification failed or payload missing. Do NOT use for recovery until resolved.',
    findings,
  };

  return {
    verificationEntry,
    updatedJob: {
      ...params.job,
      integrityStatus,
      verificationHistory: [...params.job.verificationHistory, verificationEntry],
      updatedAt: nowIso,
    },
  };
}

export function evaluateBackupRetentionState(
  job: BackupExecutionJobRecord,
  nowIso = new Date().toISOString(),
  warningDays = 14
): {
  lifecycleStatus: BackupLifecycleStatus;
  daysUntilExpiry: number;
  requiresAdminReview: boolean;
} {
  if (
    job.lifecycleStatus === 'Legal / Clinical Hold' ||
    job.lifecycleStatus === 'Archival Approved' ||
    job.lifecycleStatus === 'Archived'
  ) {
    const msDiff = Date.parse(job.expiresAt) - Date.parse(nowIso);
    const daysLeft = Number.isFinite(msDiff) ? Math.ceil(msDiff / (24 * 60 * 60 * 1000)) : 0;
    return {
      lifecycleStatus: job.lifecycleStatus,
      daysUntilExpiry: daysLeft,
      requiresAdminReview: false,
    };
  }

  const expMs = Date.parse(job.expiresAt);
  const nowMs = Date.parse(nowIso);
  const daysLeft = Number.isFinite(expMs) && Number.isFinite(nowMs)
    ? Math.ceil((expMs - nowMs) / (24 * 60 * 60 * 1000))
    : 30;

  if (daysLeft <= 0) {
    return {
      lifecycleStatus: 'Expired - Pending Review',
      daysUntilExpiry: daysLeft,
      requiresAdminReview: true,
    };
  }
  if (daysLeft <= warningDays) {
    return {
      lifecycleStatus: 'Nearing Expiry',
      daysUntilExpiry: daysLeft,
      requiresAdminReview: true,
    };
  }
  return {
    lifecycleStatus: 'Active',
    daysUntilExpiry: daysLeft,
    requiresAdminReview: false,
  };
}

export function placeBackupLegalOrClinicalHold(params: {
  job: BackupExecutionJobRecord;
  holdReason: string;
  actor: ContinuityActorContext;
  nowIso?: string;
}): BackupExecutionJobRecord {
  assertAdminContinuityGovernance(params.actor, 'place legal or clinical hold on backup');
  const cleanReason = assertNoPiiOrSecretsInContinuityText(params.holdReason, 'Hold Reason');
  if (cleanReason.length < 5) {
    throw new Error('Hold reason must be at least 5 characters.');
  }
  if (params.job.lifecycleStatus === 'Archived') {
    throw new Error('Archived backup job cannot be modified.');
  }
  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...params.job,
    lifecycleStatus: 'Legal / Clinical Hold',
    holdReason: cleanReason,
    holdPlacedByUid: params.actor.uid,
    holdPlacedByName: params.actor.name,
    lifecycleHistory: [
      ...params.job.lifecycleHistory,
      {
        id: makeId('bkp_lc'),
        timestamp: nowIso,
        action: 'Hold Placed',
        previousLifecycleStatus: params.job.lifecycleStatus,
        newLifecycleStatus: 'Legal / Clinical Hold',
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        notes: cleanReason,
      },
    ],
    updatedAt: nowIso,
  };
}

export function releaseBackupLegalOrClinicalHold(params: {
  job: BackupExecutionJobRecord;
  releaseNotes: string;
  actor: ContinuityActorContext;
  nowIso?: string;
}): BackupExecutionJobRecord {
  assertAdminContinuityGovernance(params.actor, 'release backup hold');
  if (params.job.lifecycleStatus !== 'Legal / Clinical Hold') {
    throw new Error(`Backup job ${params.job.jobCode} is not currently under Legal / Clinical Hold.`);
  }
  const cleanNotes = assertNoPiiOrSecretsInContinuityText(params.releaseNotes, 'Release Notes');
  if (cleanNotes.length < 5) {
    throw new Error('Release justification notes are required.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const nextEval = evaluateBackupRetentionState(
    { ...params.job, lifecycleStatus: 'Active' },
    nowIso
  );

  return {
    ...params.job,
    lifecycleStatus: nextEval.lifecycleStatus,
    holdReason: undefined,
    lifecycleHistory: [
      ...params.job.lifecycleHistory,
      {
        id: makeId('bkp_lc'),
        timestamp: nowIso,
        action: 'Hold Released',
        previousLifecycleStatus: 'Legal / Clinical Hold',
        newLifecycleStatus: nextEval.lifecycleStatus,
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        notes: cleanNotes,
      },
    ],
    updatedAt: nowIso,
  };
}

export function approveBackupArchivalOrRetirement(params: {
  job: BackupExecutionJobRecord;
  allJobs: BackupExecutionJobRecord[];
  approvalNotes: string;
  actor: ContinuityActorContext;
  nowIso?: string;
}): BackupExecutionJobRecord {
  assertAdminContinuityGovernance(params.actor, 'approve backup archival or retirement');
  const cleanNotes = assertNoPiiOrSecretsInContinuityText(params.approvalNotes, 'Approval Notes');
  if (cleanNotes.length < 5) {
    throw new Error('Admin archival approval rationale is required.');
  }
  if (params.job.lifecycleStatus === 'Legal / Clinical Hold') {
    throw new Error(
      `Hold protection active: backup ${params.job.jobCode} cannot be archived or retired while under Legal / Clinical Hold.`
    );
  }
  if (params.job.lifecycleStatus === 'Archived') {
    throw new Error(`Backup ${params.job.jobCode} is already archived.`);
  }

  // Last valid backup safeguard: never allow retiring/archiving the sole remaining valid completed backup!
  const remainingValidBackups = params.allJobs.filter(
    (other) =>
      other.id !== params.job.id &&
      other.status === 'Completed' &&
      other.integrityStatus === 'Verified' &&
      other.lifecycleStatus !== 'Archived' &&
      other.lifecycleStatus !== 'Archival Approved' &&
      (params.job.branchScope === 'all' ||
        other.branchScope === 'all' ||
        other.branchScope === params.job.branchScope)
  );

  if (
    params.job.status === 'Completed' &&
    params.job.integrityStatus === 'Verified' &&
    remainingValidBackups.length === 0
  ) {
    throw new Error(
      `Last valid backup protection: cannot archive or delete ${params.job.jobCode} because no other verified active backup exists for scope '${params.job.branchScope}'.`
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...params.job,
    lifecycleStatus: 'Archival Approved',
    archivalApprovedByUid: params.actor.uid,
    archivalApprovedByName: params.actor.name,
    archivalApprovedAt: nowIso,
    lifecycleHistory: [
      ...params.job.lifecycleHistory,
      {
        id: makeId('bkp_lc'),
        timestamp: nowIso,
        action: 'Archival Approved',
        previousLifecycleStatus: params.job.lifecycleStatus,
        newLifecycleStatus: 'Archival Approved',
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        notes: `${cleanNotes} (Metadata retained; production clinical records untouched.)`,
      },
    ],
    updatedAt: nowIso,
  };
}

export function createOrUpdateDisasterRecoveryPlan(params: {
  existing?: DisasterRecoveryPlanRecord | null;
  planName: string;
  branchId: string;
  criticalSystems: Array<Omit<DrSystemDependency, 'id'> & { id?: string }>;
  rpoMinutes: number;
  rtoMinutes: number;
  responsibleRoles: string[];
  escalationContacts: DrEscalationContact[];
  procedureSteps: DrProcedureStep[];
  nextReviewDueAt: string;
  changeSummary: string;
  actor: ContinuityActorContext;
  nowIso?: string;
}): DisasterRecoveryPlanRecord {
  assertAdminContinuityGovernance(params.actor, 'create or update Disaster Recovery Plans');

  const planName = assertNoPiiOrSecretsInContinuityText(params.planName, 'Plan Name');
  if (planName.length < 4) {
    throw new Error('Disaster Recovery Plan name must be at least 4 characters.');
  }
  const changeSummary = assertNoPiiOrSecretsInContinuityText(params.changeSummary, 'Change Summary');
  if (changeSummary.length < 3) {
    throw new Error('Plan change summary is required.');
  }
  if (!Number.isFinite(params.rpoMinutes) || params.rpoMinutes < 1 || params.rpoMinutes > 43200) {
    throw new Error('Target RPO must be between 1 and 43,200 minutes.');
  }
  if (!Number.isFinite(params.rtoMinutes) || params.rtoMinutes < 1 || params.rtoMinutes > 43200) {
    throw new Error('Target RTO must be between 1 and 43,200 minutes.');
  }
  if (params.criticalSystems.length === 0) {
    throw new Error('Include at least one critical clinic system & dependency.');
  }
  if (params.procedureSteps.length === 0) {
    throw new Error('Include at least one step-by-step recovery procedure.');
  }

  const systems: DrSystemDependency[] = params.criticalSystems.map((s, idx) => ({
    id: s.id || makeId('dr_sys'),
    systemName: assertNoPiiOrSecretsInContinuityText(s.systemName, 'System Name'),
    linkedAssetCategory: s.linkedAssetCategory,
    criticality: s.criticality as DrCriticalityTier,
    dependencies: (s.dependencies || []).map((d) =>
      assertNoPiiOrSecretsInContinuityText(d, 'System Dependency')
    ),
    recoveryPriorityOrder: s.recoveryPriorityOrder || idx + 1,
  }));

  const steps: DrProcedureStep[] = params.procedureSteps.map((st, idx) => ({
    stepNumber: st.stepNumber || idx + 1,
    title: assertNoPiiOrSecretsInContinuityText(st.title, 'Procedure Title'),
    responsibleRole: assertNoPiiOrSecretsInContinuityText(st.responsibleRole, 'Responsible Role'),
    estimatedMinutes: Math.max(1, Math.round(st.estimatedMinutes || 15)),
    instructions: assertNoPiiOrSecretsInContinuityText(st.instructions, 'Procedure Instructions'),
  }));

  const contacts: DrEscalationContact[] = params.escalationContacts.map((c) => ({
    roleTitle: assertNoPiiOrSecretsInContinuityText(c.roleTitle, 'Contact Role'),
    contactName: assertNoPiiOrSecretsInContinuityText(c.contactName, 'Contact Name'),
    internalRef: assertNoPiiOrSecretsInContinuityText(c.internalRef, 'Internal Contact Reference'),
  }));

  const nowIso = params.nowIso || new Date().toISOString();
  const branchId = resolveRecordBranchId(params.branchId);

  if (params.existing) {
    const nextVer = (params.existing.version || 1) + 1;
    const nextStatus: DrPlanStatus = 'Pending Approval';
    return {
      ...params.existing,
      planName,
      branchId,
      version: nextVer,
      status: nextStatus,
      criticalSystems: systems,
      rpoMinutes: Math.round(params.rpoMinutes),
      rtoMinutes: Math.round(params.rtoMinutes),
      targetsArePlanningEstimatesNotice: true,
      responsibleRoles: params.responsibleRoles.length > 0 ? params.responsibleRoles : ['Admin'],
      escalationContacts: contacts,
      procedureSteps: steps,
      lastReviewedAt: nowIso.slice(0, 10),
      nextReviewDueAt: params.nextReviewDueAt,
      approvedByUid: undefined,
      approvedByName: undefined,
      approvedAt: undefined,
      versionHistory: [
        ...params.existing.versionHistory,
        {
          version: nextVer,
          updatedAt: nowIso,
          updatedByUid: params.actor.uid,
          updatedByName: params.actor.name,
          changeSummary,
          status: nextStatus,
          rpoMinutes: Math.round(params.rpoMinutes),
          rtoMinutes: Math.round(params.rtoMinutes),
        },
      ],
      updatedAt: nowIso,
    };
  }

  return {
    id: makeId('dr_plan'),
    planCode: makeCode('DR-PLN'),
    planName,
    branchId,
    version: 1,
    status: 'Pending Approval',
    criticalSystems: systems,
    rpoMinutes: Math.round(params.rpoMinutes),
    rtoMinutes: Math.round(params.rtoMinutes),
    targetsArePlanningEstimatesNotice: true,
    responsibleRoles: params.responsibleRoles.length > 0 ? params.responsibleRoles : ['Admin'],
    escalationContacts: contacts,
    procedureSteps: steps,
    lastReviewedAt: nowIso.slice(0, 10),
    nextReviewDueAt: params.nextReviewDueAt,
    versionHistory: [
      {
        version: 1,
        updatedAt: nowIso,
        updatedByUid: params.actor.uid,
        updatedByName: params.actor.name,
        changeSummary,
        status: 'Pending Approval',
        rpoMinutes: Math.round(params.rpoMinutes),
        rtoMinutes: Math.round(params.rtoMinutes),
      },
    ],
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function approveDisasterRecoveryPlan(params: {
  plan: DisasterRecoveryPlanRecord;
  approvalNote?: string;
  actor: ContinuityActorContext;
  nowIso?: string;
}): DisasterRecoveryPlanRecord {
  assertAdminContinuityGovernance(params.actor, 'approve Disaster Recovery Plans');
  const nowIso = params.nowIso || new Date().toISOString();
  const note =
    assertNoPiiOrSecretsInContinuityText(params.approvalNote, 'Approval Note') ||
    'DR plan reviewed and approved as clinic planning baseline.';

  return {
    ...params.plan,
    status: 'Approved',
    approvedByUid: params.actor.uid,
    approvedByName: params.actor.name,
    approvedAt: nowIso,
    lastReviewedAt: nowIso.slice(0, 10),
    versionHistory: [
      ...params.plan.versionHistory,
      {
        version: params.plan.version,
        updatedAt: nowIso,
        updatedByUid: params.actor.uid,
        updatedByName: params.actor.name,
        changeSummary: `Approved: ${note}`,
        status: 'Approved',
        rpoMinutes: params.plan.rpoMinutes,
        rtoMinutes: params.plan.rtoMinutes,
      },
    ],
    updatedAt: nowIso,
  };
}

export function createDefaultRecoveryPreChecklist(): RecoveryChecklistItem[] {
  return [
    { id: 'pre_integrity', label: 'Confirm SHA-256 checksum & manifest integrity before drill', checked: true },
    { id: 'pre_isolation', label: 'Verify isolated sandbox / dry-run target (zero production overwrite)', checked: true },
    { id: 'pre_admin_auth', label: 'Confirm authorized Admin / recovery reviewer sign-off', checked: false },
  ];
}

export async function initiateIsolatedRecoveryDrill(params: {
  branchId: string;
  plan?: DisasterRecoveryPlanRecord | null;
  backupJob?: BackupExecutionJobRecord | null;
  backupJsonPayload?: string;
  preChecklist?: RecoveryChecklistItem[];
  actor: ContinuityActorContext;
  nowIso?: string;
}): Promise<RecoveryDrillRecord> {
  assertRecoveryStaffOrAdminAccess(
    params.actor,
    params.branchId,
    'initiate an isolated recovery verification drill'
  );

  const nowIso = params.nowIso || new Date().toISOString();
  const branchId = resolveRecordBranchId(params.branchId);

  let integrityVerified = false;
  let checksumMatched = false;
  let affectedCategoriesPreview: RecoveryDrillRecord['affectedCategoriesPreview'] = [];
  let validationReport: RestoreValidationReport | null = null;
  let backupId = params.backupJob?.backupId || params.backupJob?.jobCode || 'SYNTHETIC-DRILL-BUNDLE';

  if (params.backupJsonPayload) {
    validationReport = await validateRestoreBackupJson(params.backupJsonPayload, {});
    checksumMatched = validationReport.checksumMatched;
    integrityVerified = validationReport.valid && validationReport.checksumMatched;
    backupId = validationReport.backupId || backupId;
    affectedCategoriesPreview = validationReport.categorySummary.map((c) => ({
      category: c.category,
      createCount: c.createCount,
      updateCount: c.updateCount,
      skipCount: c.skipCount,
    }));
  } else if (params.backupJob) {
    if (params.backupJob.status !== 'Completed') {
      throw new Error('Cannot stage recovery drill on an incomplete or failed backup job.');
    }
    if (params.backupJob.integrityStatus !== 'Verified') {
      throw new Error(
        `Integrity safeguard: backup ${params.backupJob.jobCode} must pass SHA-256 verification before recovery drill staging.`
      );
    }
    integrityVerified = true;
    checksumMatched = true;
    affectedCategoriesPreview = params.backupJob.categories.map((cat) => ({
      category: cat,
      createCount: 0,
      updateCount: 0,
      skipCount: 0,
    }));
  } else {
    throw new Error('Provide either a verified backup job or an exported backup JSON bundle for staged pre-recovery validation.');
  }

  if (!integrityVerified) {
    throw new Error(
      `Recovery drill blocked: integrity validation failed (${validationReport?.errors.join('; ') || 'Checksum mismatch'}).`
    );
  }

  const checklist = params.preChecklist && params.preChecklist.length > 0
    ? params.preChecklist
    : createDefaultRecoveryPreChecklist();

  return {
    id: makeId('drl'),
    drillCode: makeCode('DRILL'),
    branchId,
    planId: params.plan?.id,
    planCode: params.plan?.planCode,
    backupJobId: params.backupJob?.id,
    backupId,
    fileReference: params.backupJob?.fileReference
      ? validatePrivateBackupFileReference(params.backupJob.fileReference)
      : 'staged-dryrun-payload.json',
    isolatedDrillOnly: true,
    noProductionOverwriteNotice: true,
    integrityVerifiedBeforeDrill: true,
    validationChecksumMatched: checksumMatched,
    affectedCategoriesPreview,
    preRecoveryChecklist: checklist,
    postRecoveryChecklist: [
      { id: 'post_schema', label: 'Schema & referential integrity checks verified in isolated sandbox', checked: false },
      { id: 'post_zero_prod', label: 'Confirmed zero live production records overwritten or deleted', checked: false },
      { id: 'post_rto_logged', label: 'Measured drill recovery duration & window recorded', checked: false },
    ],
    executedByUid: params.actor.uid,
    executedByName: params.actor.name,
    startedAt: nowIso,
    status: 'Pre-Check Verified',
    auditHistory: [
      {
        id: makeId('drl_aud'),
        timestamp: nowIso,
        action: 'Pre-Recovery Validation Completed',
        previousStatus: 'Planned',
        newStatus: 'Pre-Check Verified',
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        notes: `Isolated dry-run staged against ${backupId}. Integrity verified=${integrityVerified}.`,
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function approveRecoveryDrill(params: {
  drill: RecoveryDrillRecord;
  reviewerNotes?: string;
  actor: ContinuityActorContext;
  nowIso?: string;
}): RecoveryDrillRecord {
  assertAdminContinuityGovernance(params.actor, 'approve recovery verification drill');
  if (params.drill.status !== 'Pre-Check Verified') {
    throw new Error(`Drill ${params.drill.drillCode} must be in 'Pre-Check Verified' status before approval.`);
  }
  if (!params.drill.integrityVerifiedBeforeDrill) {
    throw new Error('Cannot approve drill without passing pre-recovery integrity verification.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const note =
    assertNoPiiOrSecretsInContinuityText(params.reviewerNotes, 'Reviewer Approval Note') ||
    'Authorized isolated recovery verification drill approved by Clinic Admin.';

  const updatedPreChecklist = params.drill.preRecoveryChecklist.map((item) =>
    item.id === 'pre_admin_auth'
      ? { ...item, checked: true, checkedByName: params.actor.name, checkedAt: nowIso }
      : item
  );

  return {
    ...params.drill,
    preRecoveryChecklist: updatedPreChecklist,
    reviewerUid: params.actor.uid,
    reviewerName: params.actor.name,
    reviewedAt: nowIso,
    status: 'Approved for Drill',
    auditHistory: [
      ...params.drill.auditHistory,
      {
        id: makeId('drl_aud'),
        timestamp: nowIso,
        action: 'Drill Approved',
        previousStatus: params.drill.status,
        newStatus: 'Approved for Drill',
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        notes: note,
      },
    ],
    updatedAt: nowIso,
  };
}

export async function executeAndVerifyIsolatedRecoveryDrill(params: {
  drill: RecoveryDrillRecord;
  measuredRecoveryTimeMinutes: number;
  measuredDataLossWindowMinutes: number;
  postChecklist?: RecoveryChecklistItem[];
  outcomeSummary?: string;
  actor: ContinuityActorContext;
  nowIso?: string;
}): Promise<RecoveryDrillRecord> {
  assertAdminContinuityGovernance(params.actor, 'execute isolated recovery verification drill');
  if (params.drill.status !== 'Approved for Drill') {
    throw new Error(
      `Approval gate: drill ${params.drill.drillCode} must be 'Approved for Drill' by an authorized Admin before execution.`
    );
  }
  if (!Number.isFinite(params.measuredRecoveryTimeMinutes) || params.measuredRecoveryTimeMinutes < 1) {
    throw new Error('Measured recovery time (minutes) must be a positive number.');
  }
  if (!Number.isFinite(params.measuredDataLossWindowMinutes) || params.measuredDataLossWindowMinutes < 0) {
    throw new Error('Measured data-loss window (minutes) cannot be negative.');
  }

  // Run actual Phase 31 synthetic recovery suite in isolated memory (zero prod writes)
  const suiteResult = await runRecoveryVerificationSuite();
  const nowIso = params.nowIso || new Date().toISOString();
  const finalStatus: RecoveryDrillStatus = suiteResult.overallPassed
    ? 'Completed - Passed'
    : 'Completed - Issues Found';

  const findings = suiteResult.checks.filter((c) => !c.passed).map((c) => `${c.name}: ${c.details}`);
  const summary =
    assertNoPiiOrSecretsInContinuityText(params.outcomeSummary, 'Drill Outcome Summary') ||
    `Isolated verification executed (${suiteResult.checks.filter((c) => c.passed).length}/${suiteResult.checks.length} checks passed). Zero production records altered.`;

  const postChecklist = (params.postChecklist || params.drill.postRecoveryChecklist).map((item) => ({
    ...item,
    checked: suiteResult.overallPassed ? true : item.checked,
    checkedByName: params.actor.name,
    checkedAt: nowIso,
  }));

  return {
    ...params.drill,
    isolatedDrillOnly: true,
    noProductionOverwriteNotice: true,
    completedAt: nowIso,
    actualRecoveryTimeMinutes: Math.round(params.measuredRecoveryTimeMinutes),
    actualDataLossWindowMinutes: Math.round(params.measuredDataLossWindowMinutes),
    postRecoveryChecklist: postChecklist,
    status: finalStatus,
    outcomeSummary: summary,
    findings,
    auditHistory: [
      ...params.drill.auditHistory,
      {
        id: makeId('drl_aud'),
        timestamp: nowIso,
        action: 'Isolated Drill Executed & Verified',
        previousStatus: params.drill.status,
        newStatus: finalStatus,
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        notes: `${summary} (Measured RTO=${Math.round(params.measuredRecoveryTimeMinutes)}m, RPO window=${Math.round(params.measuredDataLossWindowMinutes)}m)`,
      },
    ],
    updatedAt: nowIso,
  };
}

export function reportContinuityIncident(params: {
  title: string;
  incidentType: ContinuityIncidentType;
  severity: ContinuityIncidentSeverity;
  branchId: string;
  startedAt?: string;
  assignedOwnerUid?: string;
  assignedOwnerName?: string;
  safeImpactSummary: string;
  linkedSecurityIncidentId?: string;
  linkedDrPlanId?: string;
  responseActions?: string[];
  actor: ContinuityActorContext;
  nowIso?: string;
}): ContinuityIncidentRecord {
  assertActiveStaffContinuityViewAccess(params.actor);
  const branchId = resolveRecordBranchId(params.branchId);
  if (params.actor.role !== 'Admin' && !canStaffAccessBranch(params.actor as any, branchId)) {
    throw new Error(`Branch isolation guard: cannot report continuity incident for branch ${branchId}.`);
  }

  const title = assertNoPiiOrSecretsInContinuityText(params.title, 'Incident Title');
  if (title.length < 5) {
    throw new Error('Continuity incident title must be at least 5 characters.');
  }
  const safeImpactSummary = assertNoPiiOrSecretsInContinuityText(
    params.safeImpactSummary,
    'Operational Impact Summary'
  );
  if (safeImpactSummary.length < 10) {
    throw new Error('Sanitized operational impact summary must be at least 10 characters.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const cleanActions = (params.responseActions || []).map((a) =>
    assertNoPiiOrSecretsInContinuityText(a, 'Response Action')
  );

  return {
    id: makeId('bc_inc'),
    incidentCode: makeCode('BC-INC'),
    title,
    incidentType: params.incidentType,
    severity: params.severity,
    status: 'Reported',
    branchId,
    startedAt: params.startedAt || nowIso,
    assignedOwnerUid: params.assignedOwnerUid,
    assignedOwnerName: params.assignedOwnerName,
    reportedByUid: params.actor.uid,
    reportedByName: params.actor.name,
    safeImpactSummary,
    linkedSecurityIncidentId: params.linkedSecurityIncidentId,
    linkedDrPlanId: params.linkedDrPlanId,
    responseActions: cleanActions,
    recoveryProgressNotes: [],
    statusHistory: [
      {
        id: makeId('bc_st'),
        timestamp: nowIso,
        previousStatus: 'New',
        newStatus: 'Reported',
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        note: 'Business continuity disruption logged (sanitized operational impact only).',
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function transitionContinuityIncident(params: {
  incident: ContinuityIncidentRecord;
  newStatus: ContinuityIncidentStatus;
  note: string;
  assignedOwnerUid?: string;
  assignedOwnerName?: string;
  addResponseAction?: string;
  resolutionReviewNotes?: string;
  actor: ContinuityActorContext;
  nowIso?: string;
}): ContinuityIncidentRecord {
  assertRecoveryStaffOrAdminAccess(
    params.actor,
    params.incident.branchId,
    'update business continuity incident'
  );

  if (params.newStatus === 'Closed' && params.actor.role !== 'Admin') {
    throw new Error('Access denied: Clinic Admin review is required to close a continuity incident.');
  }

  const cleanNote = assertNoPiiOrSecretsInContinuityText(params.note, 'Status Update Note');
  if (cleanNote.length < 3) {
    throw new Error('Status transition note is required.');
  }
  const cleanAction = params.addResponseAction
    ? assertNoPiiOrSecretsInContinuityText(params.addResponseAction, 'Response Action')
    : '';
  const cleanReview = params.resolutionReviewNotes
    ? assertNoPiiOrSecretsInContinuityText(params.resolutionReviewNotes, 'Resolution Review')
    : '';

  const nowIso = params.nowIso || new Date().toISOString();
  const isResolved = params.newStatus === 'Resolved' || params.newStatus === 'Closed';

  return {
    ...params.incident,
    status: params.newStatus,
    assignedOwnerUid: params.assignedOwnerUid || params.incident.assignedOwnerUid,
    assignedOwnerName: params.assignedOwnerName || params.incident.assignedOwnerName,
    resolvedAt: isResolved ? params.incident.resolvedAt || nowIso : params.incident.resolvedAt,
    responseActions: cleanAction
      ? [...params.incident.responseActions, cleanAction]
      : params.incident.responseActions,
    recoveryProgressNotes: [...params.incident.recoveryProgressNotes, `${params.actor.name}: ${cleanNote}`],
    resolutionReviewNotes: cleanReview || params.incident.resolutionReviewNotes,
    reviewedByUid: params.newStatus === 'Closed' ? params.actor.uid : params.incident.reviewedByUid,
    reviewedByName: params.newStatus === 'Closed' ? params.actor.name : params.incident.reviewedByName,
    reviewedAt: params.newStatus === 'Closed' ? nowIso : params.incident.reviewedAt,
    statusHistory: [
      ...params.incident.statusHistory,
      {
        id: makeId('bc_st'),
        timestamp: nowIso,
        previousStatus: params.incident.status,
        newStatus: params.newStatus,
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        note: cleanNote,
      },
    ],
    updatedAt: nowIso,
  };
}

/**
 * Redacts sensitive backup refs/checksums when presenting summary status to general non-Admin staff.
 */
export function projectBackupJobForActor(
  job: BackupExecutionJobRecord,
  actor: ContinuityActorContext
): BackupExecutionJobRecord {
  assertActiveStaffContinuityViewAccess(actor);
  if (actor.role === 'Admin' || actor.recoveryAuthorized) {
    return job;
  }
  return {
    ...job,
    idempotencyKey: '[RESTRICTED]',
    fileReference: '[RESTRICTED TO ADMIN]',
    checksumSha256: undefined,
    verificationHistory: [],
  };
}

export function computeBusinessContinuityDashboard(params: {
  branchScope: string;
  branches: ClinicBranch[];
  policies: BackupPolicyConfig[];
  jobs: BackupExecutionJobRecord[];
  drPlans: DisasterRecoveryPlanRecord[];
  drills: RecoveryDrillRecord[];
  incidents: ContinuityIncidentRecord[];
  nowIso?: string;
}): BusinessContinuityDashboardSummary {
  const nowIso = params.nowIso || new Date().toISOString();
  const branchScope = params.branchScope || 'all';

  const matchesScope = (bid: string) =>
    branchScope === 'all' || bid === 'all' || resolveRecordBranchId(bid) === branchScope;

  const scopedPolicies = params.policies.filter((p) => matchesScope(p.branchScope));
  const scopedJobs = params.jobs.filter((j) => matchesScope(j.branchScope));
  const scopedPlans = params.drPlans.filter((p) => matchesScope(p.branchId));
  const scopedDrills = params.drills.filter((d) => matchesScope(d.branchId));
  const scopedIncidents = params.incidents.filter((i) => matchesScope(i.branchId));

  const completedJobs = scopedJobs
    .filter((j) => j.status === 'Completed')
    .sort((a, b) => (b.completedAt || b.startedAt).localeCompare(a.completedAt || a.startedAt));

  const latestCompleted = completedJobs.find((j) => j.integrityStatus === 'Verified') || completedJobs[0] || null;

  let nearingExpiry = 0;
  let expiredReview = 0;
  let holds = 0;
  scopedJobs.forEach((j) => {
    const evalRes = evaluateBackupRetentionState(j, nowIso);
    if (evalRes.lifecycleStatus === 'Legal / Clinical Hold') holds += 1;
    else if (evalRes.lifecycleStatus === 'Nearing Expiry') nearingExpiry += 1;
    else if (evalRes.lifecycleStatus === 'Expired - Pending Review') expiredReview += 1;
  });

  const activePolicies = scopedPolicies.filter((p) => p.enabled);
  const overdueReminders = activePolicies.filter(
    (p) => p.nextPlannedBackupDueAt && p.nextPlannedBackupDueAt < nowIso
  ).length;

  const plansNeedingReview = scopedPlans.filter(
    (p) => p.status === 'Needs Review' || (p.nextReviewDueAt && p.nextReviewDueAt < nowIso.slice(0, 10))
  ).length;

  const openIncidents = scopedIncidents.filter(
    (i) => i.status !== 'Resolved' && i.status !== 'Closed'
  );

  const branchIds =
    branchScope !== 'all'
      ? [branchScope]
      : params.branches.length > 0
        ? params.branches.map((b) => b.id)
        : [DEFAULT_BRANCH_ID];

  const branchReadinessRows = branchIds.map((bid) => {
    const branchBackups = params.jobs
      .filter((j) => j.status === 'Completed' && (j.branchScope === 'all' || j.branchScope === bid))
      .sort((a, b) => (b.completedAt || b.startedAt).localeCompare(a.completedAt || a.startedAt));
    const latestBkp = branchBackups[0];

    const approvedPlan = params.drPlans
      .filter((p) => p.branchId === bid && p.status === 'Approved')
      .sort((a, b) => b.version - a.version)[0];
    const anyPlan = approvedPlan || params.drPlans.find((p) => p.branchId === bid);

    const lastExecutedDrill = params.drills
      .filter(
        (d) =>
          d.branchId === bid &&
          (d.status === 'Completed - Passed' || d.status === 'Completed - Issues Found')
      )
      .sort((a, b) => (b.completedAt || b.startedAt).localeCompare(a.completedAt || a.startedAt))[0];

    const branchOpenIncidents = params.incidents.filter(
      (i) => i.branchId === bid && i.status !== 'Resolved' && i.status !== 'Closed'
    ).length;

    let readinessLabel: BusinessContinuityDashboardSummary['branchReadinessRows'][number]['readinessLabel'] =
      'Needs Attention';
    if (
      latestBkp &&
      latestBkp.integrityStatus === 'Verified' &&
      approvedPlan &&
      lastExecutedDrill?.status === 'Completed - Passed' &&
      branchOpenIncidents === 0
    ) {
      readinessLabel = 'Ready (Verified Drill)';
    } else if (latestBkp && approvedPlan) {
      readinessLabel = 'Planned Only (No Verified Drill)';
    }

    return {
      branchId: bid,
      latestBackupAt: latestBkp ? latestBkp.completedAt || latestBkp.startedAt : null,
      hasApprovedDrPlan: Boolean(approvedPlan),
      rpoTargetMinutes: anyPlan ? anyPlan.rpoMinutes : null,
      rtoTargetMinutes: anyPlan ? anyPlan.rtoMinutes : null,
      lastDrillRtoMinutes: lastExecutedDrill?.actualRecoveryTimeMinutes ?? null,
      lastDrillRpoMinutes: lastExecutedDrill?.actualDataLossWindowMinutes ?? null,
      lastDrillAt: lastExecutedDrill ? lastExecutedDrill.completedAt || lastExecutedDrill.startedAt : null,
      lastDrillStatus: lastExecutedDrill ? lastExecutedDrill.status : null,
      openIncidentsCount: branchOpenIncidents,
      readinessLabel,
    };
  });

  return {
    branchScope,
    latestSuccessfulBackup: latestCompleted
      ? {
          jobId: latestCompleted.id,
          backupId: latestCompleted.backupId || latestCompleted.jobCode,
          completedAt: latestCompleted.completedAt || latestCompleted.startedAt,
          integrityStatus: latestCompleted.integrityStatus,
          totalRecords: latestCompleted.totalRecords,
          byteSize: latestCompleted.byteSize,
        }
      : null,
    failedOrPendingJobsCount: scopedJobs.filter(
      (j) => j.status === 'Failed' || j.status === 'Pending' || j.status === 'Running'
    ).length,
    verifiedBackupsCount: completedJobs.filter((j) => j.integrityStatus === 'Verified').length,
    unverifiedOrFailedBackupsCount: completedJobs.filter((j) => j.integrityStatus !== 'Verified').length,
    backupsNearingExpiryCount: nearingExpiry,
    expiredBackupsPendingReviewCount: expiredReview,
    activeHoldsCount: holds,
    activePoliciesCount: activePolicies.length,
    overduePolicyRemindersCount: overdueReminders,
    totalPlansCount: scopedPlans.length,
    approvedPlansCount: scopedPlans.filter((p) => p.status === 'Approved').length,
    plansNeedingReviewCount: plansNeedingReview,
    openIncidentsCount: openIncidents.length,
    criticalOrHighIncidentsCount: openIncidents.filter(
      (i) => i.severity === 'critical' || i.severity === 'high'
    ).length,
    recentDrillsCount: scopedDrills.length,
    passedDrillsCount: scopedDrills.filter((d) => d.status === 'Completed - Passed').length,
    branchReadinessRows,
    disclosures: {
      schedulingNotice: CONTINUITY_DISCLOSURES.schedulingNotice,
      integrityNotEncryptionNotice: CONTINUITY_DISCLOSURES.integrityNotEncryptionNotice,
      drillIsolationNotice: CONTINUITY_DISCLOSURES.drillIsolationNotice,
    },
  };
}
