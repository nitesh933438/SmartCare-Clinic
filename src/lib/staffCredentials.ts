/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  StaffCredentialDashboardSummary,
  StaffCredentialHistoryEntry,
  StaffCredentialRecord,
  StaffCredentialRenewalRecord,
  StaffCredentialRenewalStatus,
  StaffCredentialType,
  StaffCredentialVerificationMethod,
  StaffCredentialVerificationStatus,
  StaffRole,
  AppNotification,
} from '../types/clinic';
import { canStaffAccessBranch, DEFAULT_BRANCH_ID, resolveRecordBranchId } from './branchIsolation';
import { SECRET_PATTERNS } from './securityOperations';
import { getDocumentStorageRuntimeStatus } from './patientDocuments';
import { createStaffCredentialNotification, shouldSuppressDuplicateNotification } from './notifications';

export interface StaffCredentialActorContext {
  uid: string;
  name: string;
  role: StaffRole | 'Patient';
  status?: string;
  branchId?: string;
  branchIds?: string[];
  department?: string;
}

export const STAFF_CREDENTIAL_DISCLOSURES = {
  authorityVerificationNotice:
    'Authority Verification Notice: Recording an educational qualification, professional degree, registration, or license in the clinic credential registry does NOT assert independent external verification unless an authoritative primary-source or official state council verification has been executed and documented.',
  humanVerificationGuard:
    'Human Verification Guard: Credential approvals, license verification, and professional registration status changes must be performed by authorized human administrators or designated clinical leads. Automated algorithms or document-view telemetry are strictly prohibited from autonomously determining credential verification.',
  noAutomaticExtensionNotice:
    'No Automatic Extension Notice: Expired credentials and professional licenses are never automatically renewed, extended, or waived by software timers. All renewals require formal submission and human administrative review.',
  confidentialityNotice:
    'Confidential Attachment Notice: Supporting certificates and license documents contain sensitive professional and personal identifying data. Document attachments are strictly confidential and restricted to authorized clinic administrators and the credential holder.',
} as const;

export const STAFF_CREDENTIAL_TYPES: StaffCredentialType[] = [
  'Educational Qualification',
  'Professional Degree',
  'Professional Registration',
  'Practice License',
  'Professional Certification',
  'Specialized Training Credential',
  'Other Professional Document',
];

export const STAFF_CREDENTIAL_STATUSES: StaffCredentialVerificationStatus[] = [
  'Draft',
  'Submitted',
  'Under Verification',
  'Verified',
  'Rejected',
  'Expired',
  'Suspended',
  'Archived',
];

export const CREDENTIAL_VERIFICATION_METHODS: StaffCredentialVerificationMethod[] = [
  'Direct Primary Source Verification',
  'State Council Registry Check',
  'Document Review & Notarization',
  'Authority Portal Lookup',
  'Self-Attestation (Unverified)',
];

export const CREDENTIAL_PII_PATTERNS: RegExp[] = [
  /\bpatient\s+(?:id|name|phone|contact|aadhaar|ssn)\s*[:=]?\s*\w+/i,
  /\bpatient\s*[:#-]\s*\w+/i,
  /\bmrn\s*[:#-]?\s*\d+/i,
  /\baadhaar\b/i,
  /\bpan\s*card\b/i,
  /\bssn\b/i,
  /\bsc-\d{4}-\d{3,}/i,
  /\bchief\s*complaint\s*:/i,
  /\bdiagnosis\s*:\s*[a-z]/i,
  /\bprescription\s*#\s*\d+/i,
  /\bphone\s*[:#-]?\s*\d{7,}/i,
  /\bpatient\s+(?!(?:safety|privacy|care|communication|rights|consent|education|satisfaction|experience|portal|dignity|advocacy|journey|feedback|relations|records|management)\b)[A-Z][a-z]+\s+[A-Z][a-z]+/i,
];

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function makeCode(prefix: string): string {
  const year = new Date().getUTCFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${year}-${rand}`;
}

export function assertNoPiiOrSecretsInCredentialText(
  text: string | undefined,
  fieldLabel = 'Credential Field'
): string {
  const clean = String(text || '').replace(/[\r\n]+/g, ' ').trim();
  if (!clean) return '';
  if (CREDENTIAL_PII_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Privacy safeguard: "${fieldLabel}" must not contain patient clinical PII or personal identifiers.`
    );
  }
  if (SECRET_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Security safeguard: "${fieldLabel}" must not contain raw passwords, secret keys, or authentication tokens.`
    );
  }
  return clean;
}

export function assertStaffCredentialViewAccess(actor: StaffCredentialActorContext): void {
  if (!actor || !actor.uid) {
    throw new Error('Authentication required for Staff Credential module.');
  }
  if (actor.role === 'Patient') {
    throw new Error('Access denied: Patient Portal accounts have zero access to internal staff credentials.');
  }
  if (actor.status && actor.status !== 'active') {
    throw new Error('Access denied: Inactive or suspended staff accounts cannot access staff credentials.');
  }
}

export function canStaffManageCredentials(
  actor: StaffCredentialActorContext,
  targetStaffUid?: string
): boolean {
  if (!actor || actor.role === 'Patient' || actor.status === 'suspended') return false;
  if (actor.role === 'Admin') return true;
  // Doctors and Pharmacists can manage/submit their own credentials
  if ((actor.role === 'Doctor' || actor.role === 'Pharmacist') && targetStaffUid && actor.uid === targetStaffUid) {
    return true;
  }
  return false;
}

export function canStaffVerifyCredentials(
  actor: StaffCredentialActorContext,
  credential: StaffCredentialRecord
): boolean {
  if (!actor || actor.role === 'Patient' || actor.status === 'suspended') return false;
  // Separation of duties: A staff member cannot verify their own credentials
  if (actor.uid === credential.staffUid) return false;
  if (actor.role === 'Admin') return true;
  // Clinical leads / Doctors can verify clinical staff credentials in their department
  if (actor.role === 'Doctor' && credential.staffRole === 'Doctor') {
    return true;
  }
  // Senior Pharmacists can verify pharmacy staff credentials
  if (actor.role === 'Pharmacist' && credential.staffRole === 'Pharmacist') {
    return true;
  }
  return false;
}

export function assertCanVerifyStaffCredential(
  actor: StaffCredentialActorContext,
  credential: StaffCredentialRecord
): void {
  assertStaffCredentialViewAccess(actor);
  if (actor.uid === credential.staffUid) {
    throw new Error(
      'Separation of duties: A staff member cannot verify their own credentials. An independent authorized administrator or lead must perform verification.'
    );
  }
  if (!canStaffVerifyCredentials(actor, credential)) {
    throw new Error(
      `Access denied: ${actor.role} role is not authorized to verify ${credential.staffRole} credentials.`
    );
  }
}

export function canViewConfidentialAttachment(
  actor: StaffCredentialActorContext,
  credential: StaffCredentialRecord
): boolean {
  if (!actor || actor.role === 'Patient' || actor.status === 'suspended') return false;
  // Admin can view all attachments
  if (actor.role === 'Admin') return true;
  // Owner can view their own attachments
  if (actor.uid === credential.staffUid) return true;
  // Verifying doctor or pharmacist for relevant role
  if (canStaffVerifyCredentials(actor, credential)) return true;
  // Receptionist and Accountant have NO access to confidential documents
  return false;
}

export function maskRegistrationNumber(
  regNum: string | undefined,
  actor: StaffCredentialActorContext,
  credential: StaffCredentialRecord
): string {
  const clean = String(regNum || '').trim();
  if (!clean) return 'N/A';
  // If authorized to view full details
  if (actor.role === 'Admin' || actor.uid === credential.staffUid || canStaffVerifyCredentials(actor, credential)) {
    return clean;
  }
  // Otherwise mask: keep last 4 chars if long enough
  if (clean.length <= 4) return '****';
  return `***${clean.slice(-4)}`;
}

export function calculateDaysUntilExpiry(expiryDateStr: string | undefined, asOfDateStr?: string): number | null {
  if (!expiryDateStr) return null;
  const expiry = new Date(expiryDateStr);
  if (isNaN(expiry.getTime())) return null;
  const asOf = asOfDateStr ? new Date(asOfDateStr) : new Date();
  const diffMs = expiry.getTime() - asOf.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function computeCredentialExpiryStatus(
  credential: StaffCredentialRecord,
  asOfDateStr?: string
): 'Permanent' | 'Expired' | 'Critical Renewal' | 'Upcoming Renewal' | 'Refresher Window' | 'Valid' {
  if (credential.isPermanent || !credential.expiryDate) {
    return 'Permanent';
  }
  const days = calculateDaysUntilExpiry(credential.expiryDate, asOfDateStr);
  if (days === null) return 'Valid';
  if (days < 0) return 'Expired';
  if (days <= 30) return 'Critical Renewal';
  if (days <= 60) return 'Upcoming Renewal';
  if (days <= 90) return 'Refresher Window';
  return 'Valid';
}

export const DEFAULT_CREDENTIAL_REMINDER_INTERVALS_DAYS = [90, 60, 30, 15, 0] as const;

export function validatePrivateCredentialAttachmentRef(ref: string | undefined): string | undefined {
  if (!ref) return undefined;
  const clean = ref.trim();
  if (!clean) return undefined;
  const lower = clean.toLowerCase();
  if (
    lower.startsWith('http://') ||
    lower.startsWith('https://') ||
    lower.startsWith('data:') ||
    lower.startsWith('javascript:') ||
    lower.startsWith('blob:')
  ) {
    throw new Error(
      'Security safeguard: Public or inline attachment URLs are strictly prohibited. Use private clinic storage object keys (e.g., private/credentials/...).'
    );
  }
  if (clean.includes('..') || clean.length > 256) {
    throw new Error('Invalid private document storage reference (path traversal or length exceeded).');
  }
  if (!clean.startsWith('private/') && !clean.startsWith('doc_cred_')) {
    throw new Error(
      'Invalid attachment key: Credentials must reference clinic private storage namespace (private/... or doc_cred_...).'
    );
  }
  return clean;
}

export function getCredentialStorageSecurityStatement(isDemoSession = true) {
  const status = getDocumentStorageRuntimeStatus(isDemoSession);
  const isProdR2 = status.mode === 'live_r2_presigned';
  return {
    mode: status.mode,
    providerLabel: status.providerLabel,
    isLiveR2Configured: isProdR2,
    encryptionClaim: status.encryptionAtRestClaim,
    limitationNote: isProdR2
      ? 'Private Cloudflare R2 presigned uploads enabled. Short-lived signed URLs mediate authorized access.'
      : 'Metadata-only & session-local mode active: Live external R2 object storage (VITE_R2_PRESIGN_ENDPOINT) is not configured in this free-tier environment. No permanent public URLs are exposed.',
  };
}

export function createStaffCredential(params: {
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  department: string;
  branchId?: string;
  credentialType: StaffCredentialType;
  title: string;
  issuingAuthority: string;
  registrationOrCertificateNumber: string;
  stateOrJurisdiction?: string;
  issueDate: string;
  expiryDate?: string;
  isPermanent?: boolean;
  supportingDocumentRef?: string;
  supportingDocumentFileName?: string;
  isConfidentialAttachment?: boolean;
  initialStatus?: 'Draft' | 'Submitted';
  notes?: string;
  actor: StaffCredentialActorContext;
  nowIso?: string;
}): StaffCredentialRecord {
  assertStaffCredentialViewAccess(params.actor);
  if (!canStaffManageCredentials(params.actor, params.staffUid)) {
    throw new Error('Access denied: You are not authorized to create credentials for this staff member.');
  }

  const title = assertNoPiiOrSecretsInCredentialText(params.title, 'Credential Title');
  if (title.length < 3) {
    throw new Error('Credential title must be at least 3 characters.');
  }

  const issuingAuthority = assertNoPiiOrSecretsInCredentialText(params.issuingAuthority, 'Issuing Authority');
  if (issuingAuthority.length < 3) {
    throw new Error('Issuing authority must be at least 3 characters.');
  }

  const regNum = assertNoPiiOrSecretsInCredentialText(
    params.registrationOrCertificateNumber,
    'Registration / Certificate Number'
  );
  if (regNum.length < 2) {
    throw new Error('Registration or certificate number must be at least 2 characters.');
  }

  const stateOrJurisdiction = params.stateOrJurisdiction
    ? assertNoPiiOrSecretsInCredentialText(params.stateOrJurisdiction, 'State / Jurisdiction')
    : undefined;

  const notes = params.notes
    ? assertNoPiiOrSecretsInCredentialText(params.notes, 'Submission Notes')
    : undefined;

  const validatedDocRef = validatePrivateCredentialAttachmentRef(params.supportingDocumentRef);

  const nowIso = params.nowIso || new Date().toISOString();
  const branchId = resolveRecordBranchId(params.branchId || params.actor.branchId || DEFAULT_BRANCH_ID);

  // Never allow automatic verification at creation time
  const initialStatus: StaffCredentialVerificationStatus =
    params.initialStatus === 'Draft' ? 'Draft' : 'Submitted';

  const historyEntry: StaffCredentialHistoryEntry = {
    id: makeId('his'),
    timestamp: nowIso,
    action: initialStatus === 'Draft' ? 'Saved Credential Draft' : 'Created & Submitted for Verification',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    newStatus: initialStatus,
    notes: notes || (initialStatus === 'Draft' ? 'Saved as draft pending submission.' : 'Credential record created and submitted for verification.'),
  };

  return {
    id: makeId('crd'),
    credentialCode: makeCode('CRD'),
    staffUid: params.staffUid,
    staffName: params.staffName,
    staffRole: params.staffRole,
    department: params.department,
    branchId,
    credentialType: params.credentialType,
    title,
    issuingAuthority,
    registrationOrCertificateNumber: regNum,
    stateOrJurisdiction,
    issueDate: params.issueDate || nowIso.slice(0, 10),
    expiryDate: params.isPermanent ? undefined : params.expiryDate,
    isPermanent: params.isPermanent || false,
    verificationStatus: initialStatus,
    supportingDocumentRef: validatedDocRef,
    supportingDocumentFileName: params.supportingDocumentFileName,
    isConfidentialAttachment: params.isConfidentialAttachment ?? true,
    history: [historyEntry],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function updateStaffCredential(params: {
  existing: StaffCredentialRecord;
  title?: string;
  issuingAuthority?: string;
  registrationOrCertificateNumber?: string;
  stateOrJurisdiction?: string;
  issueDate?: string;
  expiryDate?: string;
  isPermanent?: boolean;
  supportingDocumentRef?: string;
  supportingDocumentFileName?: string;
  submitForVerification?: boolean;
  notes?: string;
  actor: StaffCredentialActorContext;
  nowIso?: string;
}): StaffCredentialRecord {
  assertStaffCredentialViewAccess(params.actor);
  if (!canStaffManageCredentials(params.actor, params.existing.staffUid)) {
    throw new Error('Access denied: You are not authorized to update this credential.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const title = params.title
    ? assertNoPiiOrSecretsInCredentialText(params.title, 'Credential Title')
    : params.existing.title;
  const issuingAuthority = params.issuingAuthority
    ? assertNoPiiOrSecretsInCredentialText(params.issuingAuthority, 'Issuing Authority')
    : params.existing.issuingAuthority;
  const regNum = params.registrationOrCertificateNumber
    ? assertNoPiiOrSecretsInCredentialText(params.registrationOrCertificateNumber, 'Registration Number')
    : params.existing.registrationOrCertificateNumber;
  const stateOrJurisdiction = params.stateOrJurisdiction !== undefined
    ? (params.stateOrJurisdiction ? assertNoPiiOrSecretsInCredentialText(params.stateOrJurisdiction, 'Jurisdiction') : undefined)
    : params.existing.stateOrJurisdiction;

  const notes = params.notes
    ? assertNoPiiOrSecretsInCredentialText(params.notes, 'Update Notes')
    : undefined;

  const validatedDocRef = params.supportingDocumentRef !== undefined
    ? validatePrivateCredentialAttachmentRef(params.supportingDocumentRef)
    : params.existing.supportingDocumentRef;

  // If a verified credential changes its core registration number or authority, it must transition back to 'Submitted'
  const isCoreFieldChanged =
    regNum !== params.existing.registrationOrCertificateNumber ||
    issuingAuthority !== params.existing.issuingAuthority;

  let newStatus = params.existing.verificationStatus;
  if (params.existing.verificationStatus === 'Verified' && isCoreFieldChanged) {
    newStatus = 'Submitted';
  } else if (params.existing.verificationStatus === 'Rejected') {
    newStatus = 'Submitted';
  } else if (params.existing.verificationStatus === 'Draft' && params.submitForVerification) {
    newStatus = 'Submitted';
  }

  const historyEntry: StaffCredentialHistoryEntry = {
    id: makeId('his'),
    timestamp: nowIso,
    action: isCoreFieldChanged
      ? 'Updated Core Details (Requires Re-Verification)'
      : newStatus === 'Submitted' && params.existing.verificationStatus === 'Draft'
      ? 'Submitted Draft for Verification'
      : 'Updated Credential Details',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    previousStatus: params.existing.verificationStatus,
    newStatus,
    notes: notes || 'Credential record updated.',
  };

  return {
    ...params.existing,
    title,
    issuingAuthority,
    registrationOrCertificateNumber: regNum,
    stateOrJurisdiction,
    issueDate: params.issueDate || params.existing.issueDate,
    expiryDate: params.isPermanent ? undefined : (params.expiryDate ?? params.existing.expiryDate),
    isPermanent: params.isPermanent ?? params.existing.isPermanent,
    supportingDocumentRef: validatedDocRef,
    supportingDocumentFileName: params.supportingDocumentFileName ?? params.existing.supportingDocumentFileName,
    verificationStatus: newStatus,
    verifiedByUid: isCoreFieldChanged ? undefined : params.existing.verifiedByUid,
    verifiedByName: isCoreFieldChanged ? undefined : params.existing.verifiedByName,
    verifiedAt: isCoreFieldChanged ? undefined : params.existing.verifiedAt,
    history: [historyEntry, ...params.existing.history],
    updatedAt: nowIso,
  };
}

export function verifyStaffCredential(params: {
  credential: StaffCredentialRecord;
  verificationMethod: StaffCredentialVerificationMethod;
  notes?: string;
  actor: StaffCredentialActorContext;
  nowIso?: string;
}): StaffCredentialRecord {
  assertCanVerifyStaffCredential(params.actor, params.credential);

  const nowIso = params.nowIso || new Date().toISOString();
  const notes = params.notes
    ? assertNoPiiOrSecretsInCredentialText(params.notes, 'Verification Notes')
    : 'Primary verification check completed.';

  const historyEntry: StaffCredentialHistoryEntry = {
    id: makeId('his'),
    timestamp: nowIso,
    action: 'Verified Credential',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    previousStatus: params.credential.verificationStatus,
    newStatus: 'Verified',
    notes: `${params.verificationMethod}: ${notes}`,
  };

  return {
    ...params.credential,
    verificationStatus: 'Verified',
    verificationMethod: params.verificationMethod,
    verifiedByUid: params.actor.uid,
    verifiedByName: params.actor.name,
    verifiedAt: nowIso,
    verificationNotes: notes,
    rejectionReason: undefined,
    history: [historyEntry, ...params.credential.history],
    updatedAt: nowIso,
  };
}

export function rejectStaffCredential(params: {
  credential: StaffCredentialRecord;
  rejectionReason: string;
  actor: StaffCredentialActorContext;
  nowIso?: string;
}): StaffCredentialRecord {
  assertCanVerifyStaffCredential(params.actor, params.credential);

  const reason = assertNoPiiOrSecretsInCredentialText(params.rejectionReason, 'Rejection Reason');
  if (reason.length < 5) {
    throw new Error('Rejection reason must be at least 5 characters.');
  }

  const nowIso = params.nowIso || new Date().toISOString();

  const historyEntry: StaffCredentialHistoryEntry = {
    id: makeId('his'),
    timestamp: nowIso,
    action: 'Rejected Credential Verification',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    previousStatus: params.credential.verificationStatus,
    newStatus: 'Rejected',
    rejectionReason: reason,
    notes: reason,
  };

  return {
    ...params.credential,
    verificationStatus: 'Rejected',
    rejectionReason: reason,
    history: [historyEntry, ...params.credential.history],
    updatedAt: nowIso,
  };
}

export function suspendStaffCredential(params: {
  credential: StaffCredentialRecord;
  suspensionReason: string;
  actor: StaffCredentialActorContext;
  nowIso?: string;
}): StaffCredentialRecord {
  assertStaffCredentialViewAccess(params.actor);
  if (params.actor.role !== 'Admin') {
    throw new Error('Access denied: Only clinic Administrators can suspend verified staff credentials.');
  }

  const reason = assertNoPiiOrSecretsInCredentialText(params.suspensionReason, 'Suspension Reason');
  if (reason.length < 5) {
    throw new Error('Suspension reason must be at least 5 characters.');
  }

  const nowIso = params.nowIso || new Date().toISOString();

  const historyEntry: StaffCredentialHistoryEntry = {
    id: makeId('his'),
    timestamp: nowIso,
    action: 'Suspended Credential',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    previousStatus: params.credential.verificationStatus,
    newStatus: 'Suspended',
    suspensionReason: reason,
    notes: reason,
  };

  return {
    ...params.credential,
    verificationStatus: 'Suspended',
    suspensionReason: reason,
    history: [historyEntry, ...params.credential.history],
    updatedAt: nowIso,
  };
}

export function initiateCredentialRenewal(params: {
  credential: StaffCredentialRecord;
  renewalAuthority?: string;
  actor: StaffCredentialActorContext;
  nowIso?: string;
}): StaffCredentialRenewalRecord {
  assertStaffCredentialViewAccess(params.actor);
  if (!canStaffManageCredentials(params.actor, params.credential.staffUid)) {
    throw new Error('Access denied: You are not authorized to initiate renewals for this credential.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const renewalAuthority = params.renewalAuthority
    ? assertNoPiiOrSecretsInCredentialText(params.renewalAuthority, 'Renewal Authority')
    : params.credential.issuingAuthority;

  return {
    id: makeId('rnw'),
    renewalCode: makeCode('RNW'),
    credentialId: params.credential.id,
    credentialCode: params.credential.credentialCode,
    staffUid: params.credential.staffUid,
    staffName: params.credential.staffName,
    staffRole: params.credential.staffRole,
    department: params.credential.department,
    branchId: params.credential.branchId,
    currentExpiryDate: params.credential.expiryDate,
    renewalAuthority,
    status: 'Pending Submission',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function submitCredentialRenewal(params: {
  renewal: StaffCredentialRenewalRecord;
  renewalApplicationRef: string;
  submissionDate: string;
  requestedExpiryDate: string;
  notes?: string;
  actor: StaffCredentialActorContext;
  nowIso?: string;
}): StaffCredentialRenewalRecord {
  assertStaffCredentialViewAccess(params.actor);
  if (!canStaffManageCredentials(params.actor, params.renewal.staffUid)) {
    throw new Error('Access denied: You are not authorized to submit renewals for this credential.');
  }

  const appRef = assertNoPiiOrSecretsInCredentialText(
    params.renewalApplicationRef,
    'Renewal Application Reference'
  );
  if (appRef.length < 3) {
    throw new Error('Renewal application reference must be at least 3 characters.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const notes = params.notes
    ? assertNoPiiOrSecretsInCredentialText(params.notes, 'Submission Notes')
    : undefined;

  return {
    ...params.renewal,
    renewalApplicationRef: appRef,
    submissionDate: params.submissionDate || nowIso.slice(0, 10),
    requestedExpiryDate: params.requestedExpiryDate,
    status: 'Submitted for Review',
    reviewNotes: notes,
    updatedAt: nowIso,
  };
}

export function reviewCredentialRenewal(params: {
  renewal: StaffCredentialRenewalRecord;
  credential: StaffCredentialRecord;
  approved: boolean;
  newExpiryDate?: string;
  notes?: string;
  rejectionReason?: string;
  actor: StaffCredentialActorContext;
  nowIso?: string;
}): { updatedRenewal: StaffCredentialRenewalRecord; updatedCredential: StaffCredentialRecord } {
  assertCanVerifyStaffCredential(params.actor, params.credential);

  const nowIso = params.nowIso || new Date().toISOString();

  if (params.approved) {
    if (!params.newExpiryDate) {
      throw new Error(
        'License renewal approval safeguard: An authoritative new expiry date must be specified. Software cannot automatically renew licenses.'
      );
    }
    const notes = params.notes
      ? assertNoPiiOrSecretsInCredentialText(params.notes, 'Review Notes')
      : 'Renewal approved after authority verification.';

    const updatedRenewal: StaffCredentialRenewalRecord = {
      ...params.renewal,
      status: 'Approved',
      reviewedByUid: params.actor.uid,
      reviewedByName: params.actor.name,
      reviewedAt: nowIso,
      reviewNotes: notes,
      updatedAt: nowIso,
    };

    const historyEntry: StaffCredentialHistoryEntry = {
      id: makeId('his'),
      timestamp: nowIso,
      action: 'Renewal Approved & License Extended',
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role as StaffRole,
      previousStatus: params.credential.verificationStatus,
      newStatus: 'Verified',
      notes: `License renewed. Expiry extended from ${params.credential.expiryDate || 'N/A'} to ${params.newExpiryDate}. ${notes}`,
    };

    const updatedCredential: StaffCredentialRecord = {
      ...params.credential,
      expiryDate: params.newExpiryDate,
      verificationStatus: 'Verified',
      history: [historyEntry, ...params.credential.history],
      updatedAt: nowIso,
    };

    return { updatedRenewal, updatedCredential };
  } else {
    const rejectionReason = assertNoPiiOrSecretsInCredentialText(
      params.rejectionReason,
      'Renewal Rejection Reason'
    );
    if (rejectionReason.length < 5) {
      throw new Error('Renewal rejection reason must be at least 5 characters.');
    }

    const updatedRenewal: StaffCredentialRenewalRecord = {
      ...params.renewal,
      status: 'Rejected',
      reviewedByUid: params.actor.uid,
      reviewedByName: params.actor.name,
      reviewedAt: nowIso,
      rejectionReason,
      updatedAt: nowIso,
    };

    const historyEntry: StaffCredentialHistoryEntry = {
      id: makeId('his'),
      timestamp: nowIso,
      action: 'Renewal Rejected',
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role as StaffRole,
      previousStatus: params.credential.verificationStatus,
      newStatus: params.credential.verificationStatus,
      rejectionReason,
      notes: `Renewal application rejected: ${rejectionReason}`,
    };

    const updatedCredential: StaffCredentialRecord = {
      ...params.credential,
      history: [historyEntry, ...params.credential.history],
      updatedAt: nowIso,
    };

    return { updatedRenewal, updatedCredential };
  }
}

export function computeStaffCredentialDashboardSummary(
  credentials: StaffCredentialRecord[],
  renewals: StaffCredentialRenewalRecord[] = [],
  branchFilter?: string,
  asOfDateStr?: string
): StaffCredentialDashboardSummary {
  const filtered = branchFilter && branchFilter !== 'all'
    ? credentials.filter((c) => c.branchId === branchFilter)
    : credentials;

  let verifiedCount = 0;
  let pendingVerificationCount = 0;
  let upcomingRenewalsCount = 0;
  let expiredCount = 0;
  let suspendedCount = 0;
  let rejectedCount = 0;

  const departmentBreakdown: Record<string, { total: number; verified: number; pending: number; expired: number }> = {};
  const branchBreakdown: Record<string, { total: number; verified: number; pending: number; expired: number }> = {};
  const upcomingExpiringCredentials: StaffCredentialRecord[] = [];
  const pendingVerificationQueue: StaffCredentialRecord[] = [];

  for (const cred of filtered) {
    const dept = cred.department || 'General';
    const br = cred.branchId || 'main';

    if (!departmentBreakdown[dept]) {
      departmentBreakdown[dept] = { total: 0, verified: 0, pending: 0, expired: 0 };
    }
    if (!branchBreakdown[br]) {
      branchBreakdown[br] = { total: 0, verified: 0, pending: 0, expired: 0 };
    }

    departmentBreakdown[dept].total += 1;
    branchBreakdown[br].total += 1;

    const expiryStatus = computeCredentialExpiryStatus(cred, asOfDateStr);

    if (cred.verificationStatus === 'Verified') {
      if (expiryStatus === 'Expired') {
        expiredCount += 1;
        departmentBreakdown[dept].expired += 1;
        branchBreakdown[br].expired += 1;
      } else {
        verifiedCount += 1;
        departmentBreakdown[dept].verified += 1;
        branchBreakdown[br].verified += 1;
      }
    } else if (cred.verificationStatus === 'Draft' || cred.verificationStatus === 'Submitted' || cred.verificationStatus === 'Under Verification') {
      pendingVerificationCount += 1;
      departmentBreakdown[dept].pending += 1;
      branchBreakdown[br].pending += 1;
      pendingVerificationQueue.push(cred);
    } else if (cred.verificationStatus === 'Expired') {
      expiredCount += 1;
      departmentBreakdown[dept].expired += 1;
      branchBreakdown[br].expired += 1;
    } else if (cred.verificationStatus === 'Suspended') {
      suspendedCount += 1;
    } else if (cred.verificationStatus === 'Rejected') {
      rejectedCount += 1;
    }

    if (
      cred.verificationStatus === 'Verified' &&
      (expiryStatus === 'Critical Renewal' || expiryStatus === 'Upcoming Renewal')
    ) {
      upcomingRenewalsCount += 1;
      upcomingExpiringCredentials.push(cred);
    }
  }

  // Sort upcoming expiring ascending by expiry date
  upcomingExpiringCredentials.sort((a, b) => {
    const da = a.expiryDate ? new Date(a.expiryDate).getTime() : Infinity;
    const db = b.expiryDate ? new Date(b.expiryDate).getTime() : Infinity;
    return da - db;
  });

  // Sort pending queue by submission / creation date descending
  pendingVerificationQueue.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return {
    totalCredentials: filtered.length,
    verifiedCount,
    pendingVerificationCount,
    upcomingRenewalsCount,
    expiredCount,
    suspendedCount,
    rejectedCount,
    departmentBreakdown,
    branchBreakdown,
    upcomingExpiringCredentials,
    pendingVerificationQueue,
  };
}

export function markCredentialUnderVerification(params: {
  credential: StaffCredentialRecord;
  notes?: string;
  actor: StaffCredentialActorContext;
  nowIso?: string;
}): StaffCredentialRecord {
  assertCanVerifyStaffCredential(params.actor, params.credential);
  const nowIso = params.nowIso || new Date().toISOString();
  const notes = params.notes
    ? assertNoPiiOrSecretsInCredentialText(params.notes, 'Verification Review Notes')
    : 'Primary source verification review started.';

  const historyEntry: StaffCredentialHistoryEntry = {
    id: makeId('his'),
    timestamp: nowIso,
    action: 'Moved to Under Verification',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    previousStatus: params.credential.verificationStatus,
    newStatus: 'Under Verification',
    notes,
  };

  return {
    ...params.credential,
    verificationStatus: 'Under Verification',
    verificationNotes: notes,
    history: [historyEntry, ...params.credential.history],
    updatedAt: nowIso,
  };
}

export function markCredentialExpired(params: {
  credential: StaffCredentialRecord;
  reason?: string;
  actor: StaffCredentialActorContext;
  nowIso?: string;
}): StaffCredentialRecord {
  assertStaffCredentialViewAccess(params.actor);
  if (params.actor.role !== 'Admin') {
    throw new Error('Access denied: Only clinic Administrators can mark credentials as Expired.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const notes = params.reason
    ? assertNoPiiOrSecretsInCredentialText(params.reason, 'Expiration Notes')
    : 'License or registration expiry date reached. Renewal verification required before active status restoration.';

  const historyEntry: StaffCredentialHistoryEntry = {
    id: makeId('his'),
    timestamp: nowIso,
    action: 'Marked Expired',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    previousStatus: params.credential.verificationStatus,
    newStatus: 'Expired',
    notes,
  };

  return {
    ...params.credential,
    verificationStatus: 'Expired',
    history: [historyEntry, ...params.credential.history],
    updatedAt: nowIso,
  };
}

export function archiveStaffCredential(params: {
  credential: StaffCredentialRecord;
  notes?: string;
  actor: StaffCredentialActorContext;
  nowIso?: string;
}): StaffCredentialRecord {
  assertStaffCredentialViewAccess(params.actor);
  if (params.actor.role !== 'Admin') {
    throw new Error('Access denied: Only clinic Administrators can archive credentials.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const notes = params.notes
    ? assertNoPiiOrSecretsInCredentialText(params.notes, 'Archive Notes')
    : 'Credential archived for historical audit retention.';

  const historyEntry: StaffCredentialHistoryEntry = {
    id: makeId('his'),
    timestamp: nowIso,
    action: 'Archived Credential',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role as StaffRole,
    previousStatus: params.credential.verificationStatus,
    newStatus: 'Archived',
    notes,
  };

  return {
    ...params.credential,
    verificationStatus: 'Archived',
    history: [historyEntry, ...params.credential.history],
    updatedAt: nowIso,
  };
}

export function assertCannotDeleteVerifiedCredential(credential: StaffCredentialRecord): void {
  if (
    credential.verificationStatus === 'Verified' ||
    credential.history.some((h) => h.newStatus === 'Verified')
  ) {
    throw new Error(
      'Audit integrity guard: Verified historical credentials cannot be deleted. Archive or suspend the record instead.'
    );
  }
}

export interface StaffProfileCredentialSummary {
  total: number;
  verifiedCount: number;
  pendingCount: number;
  upcomingRenewalCount: number;
  expiredCount: number;
  suspendedOrRestrictedCount: number;
}

export function summarizeStaffProfileCredentials(
  staffUid: string | undefined,
  credentials: StaffCredentialRecord[],
  asOfDateStr?: string
): StaffProfileCredentialSummary {
  if (!staffUid) {
    return {
      total: 0,
      verifiedCount: 0,
      pendingCount: 0,
      upcomingRenewalCount: 0,
      expiredCount: 0,
      suspendedOrRestrictedCount: 0,
    };
  }
  const staffCreds = credentials.filter((c) => c.staffUid === staffUid && c.verificationStatus !== 'Archived');
  let verifiedCount = 0;
  let pendingCount = 0;
  let upcomingRenewalCount = 0;
  let expiredCount = 0;
  let suspendedOrRestrictedCount = 0;

  for (const c of staffCreds) {
    const expState = computeCredentialExpiryStatus(c, asOfDateStr);
    if (c.verificationStatus === 'Suspended' || c.verificationStatus === 'Rejected') {
      suspendedOrRestrictedCount += 1;
    } else if (c.verificationStatus === 'Expired' || (c.verificationStatus === 'Verified' && expState === 'Expired')) {
      expiredCount += 1;
    } else if (c.verificationStatus === 'Verified') {
      verifiedCount += 1;
      if (expState === 'Critical Renewal' || expState === 'Upcoming Renewal') {
        upcomingRenewalCount += 1;
      }
    } else {
      pendingCount += 1;
    }
  }

  return {
    total: staffCreds.length,
    verifiedCount,
    pendingCount,
    upcomingRenewalCount,
    expiredCount,
    suspendedOrRestrictedCount,
  };
}

export function buildCredentialExpiryAlertNotifications(params: {
  credentials: StaffCredentialRecord[];
  existingNotifications: AppNotification[];
  reminderIntervalsDays?: number[];
  asOfDateStr?: string;
  actorUid?: string;
}): AppNotification[] {
  const intervals = [...(params.reminderIntervalsDays || DEFAULT_CREDENTIAL_REMINDER_INTERVALS_DAYS)].sort(
    (a, b) => a - b
  );
  const generated: AppNotification[] = [];

  for (const cred of params.credentials) {
    if (cred.isPermanent || !cred.expiryDate) continue;
    if (cred.verificationStatus === 'Archived' || cred.verificationStatus === 'Suspended' || cred.verificationStatus === 'Rejected') {
      continue;
    }
    const daysRemaining = calculateDaysUntilExpiry(cred.expiryDate, params.asOfDateStr);
    if (daysRemaining === null) continue;

    let candidate: AppNotification | null = null;
    if (daysRemaining < 0 || cred.verificationStatus === 'Expired') {
      candidate = createStaffCredentialNotification({
        type: 'credential_expired',
        credentialId: cred.id,
        credentialCode: cred.credentialCode,
        branchId: cred.branchId,
        department: cred.department,
        recipientUid: cred.staffUid,
        createdByUid: params.actorUid,
        intervalTag: 'expired',
        details: `${cred.title} expired on ${cred.expiryDate}`,
      });
    } else {
      const matchedInterval = intervals.find((threshold) => daysRemaining <= threshold);
      if (matchedInterval !== undefined) {
        candidate = createStaffCredentialNotification({
          type: 'credential_expiring_soon',
          credentialId: cred.id,
          credentialCode: cred.credentialCode,
          branchId: cred.branchId,
          department: cred.department,
          recipientUid: cred.staffUid,
          createdByUid: params.actorUid,
          intervalTag: `${matchedInterval}d`,
          details: `${cred.title} expires on ${cred.expiryDate}`,
        });
      }
    }

    if (
      candidate &&
      !shouldSuppressDuplicateNotification([...params.existingNotifications, ...generated], candidate)
    ) {
      generated.push(candidate);
    }
  }

  return generated;
}

