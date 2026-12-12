/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AccountStatus,
  ConsentChannel,
  ConsentPurpose,
  ConsentStatus,
  DataExportDisclosureRecord,
  DataPrivacyDashboardSummary,
  DataRequestDecisionHistoryEntry,
  DataRetentionPolicyRecord,
  DisclosureApprovalStatus,
  DisclosurePurpose,
  DisclosureRecipientCategory,
  IdentityVerificationStatus,
  PatientConsentHistoryEntry,
  PatientConsentRecord,
  PatientDataAccessRequest,
  PatientDataRequestStatus,
  PatientDataRequestType,
  PatientPrivacyPreferences,
  PatientPrivacyPreferenceVersion,
  PrivacyIncidentCategory,
  PrivacyIncidentRecord,
  PrivacyIncidentSeverity,
  PrivacyIncidentStatus,
  PrivacyPreferenceUpdateSource,
  RetentionHoldRecord,
  RetentionHoldType,
  RetentionLegalReviewStatus,
  RetentionRecordCategory,
  RetentionReviewDecisionRecord,
  RetentionReviewOutcome,
  StaffRole,
} from '../types/clinic';
import { canStaffAccessBranch } from './branchIsolation';
import { prepareConsentChange } from './communicationConsent';
import {
  assertNoSensitiveSecretsInSecurityText,
  redactSensitiveSecurityData,
} from './securityOperations';

export interface PrivacyActorContext {
  uid: string;
  name: string;
  actorType: 'Staff' | 'Patient';
  role?: StaffRole;
  status?: AccountStatus | string;
  branchId?: string;
  branchIds?: string[];
  privacyAuthorized?: boolean;
  patientDocId?: string;
  patientCode?: string;
}

export const DATA_PRIVACY_DISCLOSURE = {
  complianceBoundary:
    'These governance workflows support internal clinic privacy administration, consent tracking, and records oversight. Software controls alone do not constitute formal GDPR, HIPAA, DPDP, or regional legal compliance certification.',
  retentionReviewNotice:
    'Default retention periods are configurable placeholders marked "Pending Qualified Legal Review". Automated record deletion is permanently disabled; active holds and authorized manual review are required for lifecycle decisions.',
  regulatoryNotificationNotice:
    'Privacy incidents log discovery timestamps, containment steps, and corrective actions internally. The system never transmits automatic external regulatory or breach notifications.',
  auditIntegrityNotice:
    'Consent, request, disclosure, retention, and incident histories enforce append-only client validation and Firestore write-once rules. Client-side logging reflects application events and does not replace backend server-side IAM telemetry.',
  exportSecurityNotice:
    'Controlled disclosures reference private storage object keys rather than public URLs. Client-side validation does not assert cryptographic encryption guarantees beyond configured private storage access controls.',
};

export const DATA_REQUEST_TYPE_CATALOG: Array<{
  type: PatientDataRequestType;
  label: string;
  description: string;
  defaultSlaDays: number;
  requiresDoctorAmendmentForClinicalChange: boolean;
}> = [
  {
    type: 'record_copy',
    label: 'Request Copy of Clinic Records',
    description:
      'Request a controlled private copy of consultations, prescriptions, or lab/imaging summaries after identity verification.',
    defaultSlaDays: 30,
    requiresDoctorAmendmentForClinicalChange: false,
  },
  {
    type: 'demographic_correction',
    label: 'Demographic Profile Correction',
    description:
      'Request updates to contact phone, address, or emergency contact details on your permanent patient record.',
    defaultSlaDays: 14,
    requiresDoctorAmendmentForClinicalChange: false,
  },
  {
    type: 'data_categories_review',
    label: 'Review Stored Data Categories',
    description:
      'Request an overview of the personal, visit, billing, and consent categories held in clinic records.',
    defaultSlaDays: 15,
    requiresDoctorAmendmentForClinicalChange: false,
  },
  {
    type: 'clinical_correction_clarification',
    label: 'Clinical Record Clarification / Addendum',
    description:
      'Request doctor review of a clinical note or summary. Original clinical history is never silently overwritten; verified clarifications are recorded as doctor-authorized addenda.',
    defaultSlaDays: 21,
    requiresDoctorAmendmentForClinicalChange: true,
  },
  {
    type: 'restriction_or_deletion',
    label: 'Processing Restriction / Erasure Review',
    description:
      'Request restriction of optional processing or erasure review where permitted. Legally required clinical and billing records and active holds cannot be auto-deleted.',
    defaultSlaDays: 30,
    requiresDoctorAmendmentForClinicalChange: false,
  },
];

export const RETENTION_RECORD_CATEGORIES: RetentionRecordCategory[] = [
  'Consultations & Clinical Notes',
  'Prescriptions & Pharmacy',
  'Lab & Diagnostic Reports',
  'Billing & Financial Invoices',
  'Patient Consent & Privacy Logs',
  'External Medical Records',
  'Security & Audit Logs',
];

export const PRIVACY_INCIDENT_CATEGORIES: PrivacyIncidentCategory[] = [
  'Suspected Unauthorized Disclosure',
  'Accidental Exposure',
  'Wrong Recipient or Branch',
  'Lost or Improperly Handled Document',
  'Unauthorized Patient Record Access',
  'Privacy Account Compromise',
];

export function isPrivacyAuthorizedStaff(actor?: PrivacyActorContext | null): boolean {
  if (!actor || actor.actorType !== 'Staff' || !actor.uid) return false;
  if (actor.status && actor.status !== 'active') return false;
  return actor.role === 'Admin' || Boolean(actor.privacyAuthorized);
}

export function canViewPrivacyModule(actor?: PrivacyActorContext | null): boolean {
  if (!actor || actor.actorType !== 'Staff' || !actor.uid) return false;
  if (actor.status && actor.status !== 'active') return false;
  if (isPrivacyAuthorizedStaff(actor)) return true;
  return actor.role === 'Doctor' || actor.role === 'Receptionist';
}

export function canReviewDataRequests(actor?: PrivacyActorContext | null): boolean {
  if (!actor || actor.actorType !== 'Staff' || !actor.uid) return false;
  if (actor.status && actor.status !== 'active') return false;
  return isPrivacyAuthorizedStaff(actor) || actor.role === 'Doctor';
}

export function canApproveDataDisclosures(actor?: PrivacyActorContext | null): boolean {
  return isPrivacyAuthorizedStaff(actor);
}

export function canManageRetentionGovernance(actor?: PrivacyActorContext | null): boolean {
  return isPrivacyAuthorizedStaff(actor);
}

export function canReportPrivacyIncident(actor?: PrivacyActorContext | null): boolean {
  if (!actor || actor.actorType !== 'Staff' || !actor.uid) return false;
  if (actor.status && actor.status !== 'active') return false;
  return true;
}

export function canInvestigatePrivacyIncident(actor?: PrivacyActorContext | null): boolean {
  return isPrivacyAuthorizedStaff(actor);
}

export function canActorAccessPrivacyBranch(
  actor: PrivacyActorContext | null | undefined,
  recordBranchId?: string
): boolean {
  if (!actor || !actor.uid) return false;
  if (actor.actorType === 'Patient') return true;
  if (!recordBranchId || recordBranchId === 'all') return true;
  if (actor.role === 'Admin') return true;
  return canStaffAccessBranch(
    {
      role: actor.role || 'Receptionist',
      branchId: actor.branchId,
      branchIds: actor.branchIds,
    },
    recordBranchId
  );
}

export function canPatientAccessPrivacyRecord(
  actor: PrivacyActorContext | null | undefined,
  targetPatientUid?: string,
  targetPatientDocId?: string
): boolean {
  if (!actor || !actor.uid || actor.actorType !== 'Patient') return false;
  if (actor.status && actor.status !== 'active') return false;
  if (targetPatientUid && actor.uid !== targetPatientUid) return false;
  if (targetPatientDocId && actor.patientDocId && actor.patientDocId !== targetPatientDocId) {
    return false;
  }
  return Boolean(targetPatientUid ? actor.uid === targetPatientUid : actor.patientDocId === targetPatientDocId);
}

/**
 * Validates private object storage keys for controlled export/disclosure references.
 * Rejects public URLs (`http://`, `https://`), data URIs, and traversal segments (`..`).
 */
export function validatePrivateDisclosureFileKey(rawKey?: string): string | undefined {
  if (!rawKey || !rawKey.trim()) return undefined;
  const key = rawKey.trim();
  if (/^(https?:|data:|javascript:|blob:|file:)/i.test(key)) {
    throw new Error(
      'Privacy safeguard: disclosures must reference private storage keys only; public HTTP/URL links are forbidden.'
    );
  }
  if (key.includes('..') || key.startsWith('/') || /\s/.test(key)) {
    throw new Error('Invalid private storage key format.');
  }
  if (!/^[a-zA-Z0-9._/-]{4,240}$/.test(key)) {
    throw new Error('Private storage key contains disallowed characters.');
  }
  return key;
}

export function sanitizePrivacyAuditPayload<T>(payload: T): T {
  const redacted = redactSensitiveSecurityData(payload);
  if (typeof redacted === 'string') {
    return redacted
      .replace(/\b(diagnosis|symptoms|clinical\s*notes?|allerg(?:y|ies)|prescription\s*details?)\b[^,;\n]*/gi, '[REDACTED_CLINICAL]')
      .slice(0, 512) as unknown as T;
  }
  if (Array.isArray(redacted)) {
    return redacted.map((item) => sanitizePrivacyAuditPayload(item)) as unknown as T;
  }
  if (redacted !== null && typeof redacted === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(redacted as Record<string, unknown>)) {
      if (/^(diagnosis|symptoms|clinicalNotes|allergies|prescriptions|phone|email|address)$/i.test(key)) {
        out[key] = '[REDACTED_PII]';
      } else {
        out[key] = sanitizePrivacyAuditPayload(val);
      }
    }
    return out as T;
  }
  return redacted;
}

export function createDefaultPatientPrivacyPreferences(params: {
  patientUid: string;
  patientDocId: string;
  patientCode?: string;
  branchId?: string;
  actorName?: string;
  nowIso?: string;
}): PatientPrivacyPreferences {
  const nowIso = params.nowIso || new Date().toISOString();
  const effectiveDate = nowIso.slice(0, 10);
  const actorName = (params.actorName || 'Patient Portal').trim().slice(0, 128);
  const initialVersion: PatientPrivacyPreferenceVersion = {
    version: 1,
    effectiveDate,
    recordedAt: nowIso,
    actorUid: params.patientUid,
    actorName,
    actorType: 'Patient',
    source: 'Patient Portal',
    reason: 'Initial default privacy preferences (non-essential sharing disabled)',
    communicationChannels: {
      inAppPortal: true,
      smsUpdates: false,
      emailUpdates: false,
      phoneOutreach: false,
    },
    portalFeatures: {
      digitalLabReports: true,
      telemedicineEnabled: false,
      patientFeedbackEnabled: true,
      appointmentHistoryExport: true,
    },
    externalProviderSharing: false,
  };

  return {
    id: `priv_pref_${params.patientUid}`.slice(0, 120),
    patientUid: params.patientUid,
    patientDocId: params.patientDocId,
    ...(params.patientCode ? { patientCode: params.patientCode } : {}),
    branchId: params.branchId || 'branch-main',
    currentVersion: 1,
    effectiveDate,
    source: 'Patient Portal',
    reason: initialVersion.reason,
    communicationChannels: { ...initialVersion.communicationChannels },
    portalFeatures: { ...initialVersion.portalFeatures },
    externalProviderSharing: false,
    accountSecurityAlertsLocked: true,
    updatedAt: nowIso,
    updatedByUid: params.patientUid,
    updatedByName: actorName,
    updatedByRole: 'Patient',
    history: [initialVersion],
  };
}

export function updatePatientPrivacyPreferences(params: {
  existing: PatientPrivacyPreferences | null | undefined;
  patientUid: string;
  patientDocId: string;
  patientCode?: string;
  branchId?: string;
  actor: PrivacyActorContext;
  source: PrivacyPreferenceUpdateSource;
  effectiveDate?: string;
  reason?: string;
  communicationChannels?: Partial<PatientPrivacyPreferences['communicationChannels']>;
  portalFeatures?: Partial<PatientPrivacyPreferences['portalFeatures']>;
  externalProviderSharing?: boolean;
  nowIso?: string;
}): PatientPrivacyPreferences {
  const { actor, patientUid, patientDocId } = params;
  if (!actor || !actor.uid) {
    throw new Error('Authentication required to update privacy preferences.');
  }

  if (actor.actorType === 'Patient') {
    if (!canPatientAccessPrivacyRecord(actor, patientUid, patientDocId)) {
      throw new Error('Access denied: patients may only manage their own privacy preferences.');
    }
  } else {
    if (!canViewPrivacyModule(actor)) {
      throw new Error('Access denied: unauthorized staff role cannot update patient privacy preferences.');
    }
    if (!canActorAccessPrivacyBranch(actor, params.branchId || params.existing?.branchId)) {
      throw new Error('Access denied: cross-branch privacy preference modification blocked.');
    }
    // Staff cannot silently enable external provider sharing on a patient's behalf
    const prevSharing = params.existing?.externalProviderSharing ?? false;
    if (params.externalProviderSharing === true && !prevSharing) {
      throw new Error(
        'Privacy safeguard: staff cannot silently enable external provider data sharing on a patient’s behalf.'
      );
    }
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const base =
    params.existing ||
    createDefaultPatientPrivacyPreferences({
      patientUid,
      patientDocId,
      patientCode: params.patientCode,
      branchId: params.branchId,
      actorName: actor.actorType === 'Patient' ? actor.name : 'Patient',
      nowIso,
    });

  const nextVersionNum = (base.currentVersion || base.history.length || 0) + 1;
  const effectiveDate = params.effectiveDate || nowIso.slice(0, 10);
  const cleanReason = (params.reason || '').trim().slice(0, 256) || 'Patient privacy preference update';

  const nextCommChannels = {
    ...base.communicationChannels,
    ...(params.communicationChannels || {}),
  };
  const nextPortalFeatures = {
    ...base.portalFeatures,
    ...(params.portalFeatures || {}),
  };
  const nextExternalSharing =
    typeof params.externalProviderSharing === 'boolean'
      ? params.externalProviderSharing
      : base.externalProviderSharing;

  const newSnapshot: PatientPrivacyPreferenceVersion = {
    version: nextVersionNum,
    effectiveDate,
    recordedAt: nowIso,
    actorUid: actor.uid,
    actorName: actor.name,
    actorType: actor.actorType,
    ...(actor.role ? { actorRole: actor.role } : {}),
    source: params.source,
    reason: cleanReason,
    communicationChannels: nextCommChannels,
    portalFeatures: nextPortalFeatures,
    externalProviderSharing: nextExternalSharing,
  };

  // Preserve append-only history without mutating prior snapshots
  const preservedHistory = [...(base.history || []), newSnapshot];

  return {
    ...base,
    id: base.id || `priv_pref_${patientUid}`.slice(0, 120),
    patientUid,
    patientDocId,
    ...(params.patientCode || base.patientCode ? { patientCode: params.patientCode || base.patientCode } : {}),
    branchId: params.branchId || base.branchId || 'branch-main',
    currentVersion: nextVersionNum,
    effectiveDate,
    source: params.source,
    reason: cleanReason,
    communicationChannels: nextCommChannels,
    portalFeatures: nextPortalFeatures,
    externalProviderSharing: nextExternalSharing,
    accountSecurityAlertsLocked: true,
    updatedAt: nowIso,
    updatedByUid: actor.uid,
    updatedByName: actor.name,
    updatedByRole: actor.actorType === 'Patient' ? 'Patient' : (actor.role || 'Receptionist'),
    history: preservedHistory,
  };
}

export function evaluateCareContinuityOnConsentWithdrawal(purpose: ConsentPurpose): {
  blocksEmergencyCare: false;
  preventsLegallyRequiredClinicalRetention: false;
  affectedOptionalFeature: string;
} {
  const featureLabels: Record<ConsentPurpose, string> = {
    appointment_followup_reminders: 'Optional appointment & follow-up reminders disabled',
    prescription_billing_notices: 'Optional prescription & billing alert notices disabled',
    general_clinic_announcements: 'Optional clinic announcements disabled',
    recall_outreach_calls: 'Front-desk phone recall outreach disabled',
    patient_portal_access: 'Self-service portal digital viewing disabled until re-consented',
    telemedicine_participation: 'Optional telemedicine video visits disabled',
    external_record_sharing: 'Optional external specialist sharing disabled',
    medical_document_sharing: 'Optional digital certificate/document portal sharing disabled',
    community_outreach_events: 'Optional community health outreach event notices disabled',
    promotional_outreach: 'Optional non-clinical clinic outreach announcements disabled',
    satisfaction_survey_invitations: 'Optional patient satisfaction survey invitations disabled',
  };
  return {
    blocksEmergencyCare: false,
    preventsLegallyRequiredClinicalRetention: false,
    affectedOptionalFeature: featureLabels[purpose],
  };
}

export function recordPurposeBasedConsentDecision(params: {
  patientUid: string;
  patientDocId: string;
  patientCode?: string;
  patientName: string;
  purpose: ConsentPurpose;
  channel: ConsentChannel;
  action: ConsentStatus;
  existingRecord?: PatientConsentRecord | null;
  actor: PrivacyActorContext;
  source?: PrivacyPreferenceUpdateSource;
  effectiveDate?: string;
  withdrawalReason?: string;
  notes?: string;
  nowIso?: string;
}): {
  record: PatientConsentRecord;
  historyEntry: PatientConsentHistoryEntry;
  careContinuityImpact: ReturnType<typeof evaluateCareContinuityOnConsentWithdrawal>;
} {
  if (!params.actor || !params.actor.uid) {
    throw new Error('Authentication required to update consent.');
  }
  if (params.actor.actorType === 'Staff' && params.action === 'Withdrawn') {
    if (!params.withdrawalReason || params.withdrawalReason.trim().length < 4) {
      throw new Error('Staff-recorded consent withdrawal must include a clear patient-requested reason.');
    }
  }
  const result = prepareConsentChange({
    patientUid: params.patientUid,
    patientDocId: params.patientDocId,
    patientCode: params.patientCode,
    patientName: params.patientName,
    purpose: params.purpose,
    channel: params.channel,
    action: params.action,
    existingRecord: params.existingRecord,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorType: params.actor.actorType,
    actorRole: params.actor.role,
    notes: params.notes,
    source: params.source,
    effectiveDate: params.effectiveDate,
    withdrawalReason: params.withdrawalReason,
    nowIso: params.nowIso,
  });

  return {
    ...result,
    careContinuityImpact: evaluateCareContinuityOnConsentWithdrawal(params.purpose),
  };
}

export function createPatientDataAccessRequest(params: {
  patientUid: string;
  patientDocId: string;
  patientCode?: string;
  patientLabel: string;
  branchId: string;
  requestType: PatientDataRequestType;
  requestedCategories: string[];
  description: string;
  actor: PrivacyActorContext;
  existingRequests?: PatientDataAccessRequest[];
  nowIso?: string;
}): PatientDataAccessRequest {
  const { actor } = params;
  if (!actor || !actor.uid) {
    throw new Error('Authentication required to submit a data access request.');
  }
  if (actor.actorType === 'Patient') {
    if (!canPatientAccessPrivacyRecord(actor, params.patientUid, params.patientDocId)) {
      throw new Error('Access denied: patients can only submit data requests for their own record.');
    }
  } else {
    if (!canViewPrivacyModule(actor)) {
      throw new Error('Access denied: unauthorized staff role cannot log a patient data request.');
    }
    if (!canActorAccessPrivacyBranch(actor, params.branchId)) {
      throw new Error('Access denied: cross-branch data request creation blocked.');
    }
  }

  const cleanDesc = params.description.trim();
  if (cleanDesc.length < 10) {
    throw new Error('Please provide a clear description (at least 10 characters) for your privacy request.');
  }

  const activeStatuses: PatientDataRequestStatus[] = [
    'Submitted',
    'Identity Verification Pending',
    'Under Review',
    'Approved',
    'Partially Approved',
  ];
  const duplicate = (params.existingRequests || []).find(
    (req) =>
      req.patientDocId === params.patientDocId &&
      req.requestType === params.requestType &&
      activeStatuses.includes(req.status)
  );
  if (duplicate) {
    throw new Error(
      `Duplicate active request blocked: an active ${params.requestType.replace(/_/g, ' ')} request (${duplicate.requestCode}) is already open for this patient.`
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const catalogMeta = DATA_REQUEST_TYPE_CATALOG.find((t) => t.type === params.requestType);
  const slaDays = catalogMeta?.defaultSlaDays ?? 30;
  const deadlineMs = (Date.parse(nowIso) || Date.now()) + slaDays * 24 * 60 * 60 * 1000;
  const targetDeadlineDate = new Date(deadlineMs).toISOString().slice(0, 10);

  const isPortalSessionVerified = actor.actorType === 'Patient';
  const initialVerificationStatus: IdentityVerificationStatus = isPortalSessionVerified
    ? 'Verified Portal Session'
    : 'Pending Verification';
  const initialStatus: PatientDataRequestStatus = isPortalSessionVerified
    ? 'Submitted'
    : 'Identity Verification Pending';

  const reqCodeSuffix = Math.floor(1000 + Math.random() * 9000);
  const requestId = `dar_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const initialHistory: DataRequestDecisionHistoryEntry = {
    id: `darh_${Date.now()}_1`,
    timestamp: nowIso,
    previousStatus: 'New',
    newStatus: initialStatus,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.actorType === 'Patient' ? 'Patient' : (actor.role || 'Receptionist'),
    note: isPortalSessionVerified
      ? 'Submitted via verified patient portal session.'
      : 'Logged at clinic desk; identity verification required before processing.',
    identityVerificationStatus: initialVerificationStatus,
  };

  return {
    id: requestId,
    requestCode: `DAR-${nowIso.slice(0, 4)}-${reqCodeSuffix}`,
    patientUid: params.patientUid,
    patientDocId: params.patientDocId,
    ...(params.patientCode ? { patientCode: params.patientCode } : {}),
    patientLabel: params.patientLabel.trim().slice(0, 64),
    branchId: params.branchId || 'branch-main',
    requestType: params.requestType,
    requestedCategories:
      params.requestedCategories.length > 0 ? params.requestedCategories : ['Demographics'],
    description: cleanDesc.slice(0, 1000),
    status: initialStatus,
    identityVerificationStatus: initialVerificationStatus,
    ...(isPortalSessionVerified
      ? {
          verifiedByUid: actor.uid,
          verifiedByName: actor.name,
          verifiedAt: nowIso,
        }
      : {}),
    submittedAt: nowIso,
    targetDeadlineDate,
    requiresDoctorClinicalAmendment: Boolean(catalogMeta?.requiresDoctorAmendmentForClinicalChange),
    decisionHistory: [initialHistory],
    updatedAt: nowIso,
  };
}

export function verifyPatientDataRequestIdentity(params: {
  request: PatientDataAccessRequest;
  verificationStatus: IdentityVerificationStatus;
  actor: PrivacyActorContext;
  note?: string;
  nowIso?: string;
}): PatientDataAccessRequest {
  const { actor, request } = params;
  if (!canViewPrivacyModule(actor)) {
    throw new Error('Access denied: only active clinic staff with privacy access may verify identity.');
  }
  if (!canActorAccessPrivacyBranch(actor, request.branchId)) {
    throw new Error('Access denied: cross-branch identity verification blocked.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const nextStatus: PatientDataRequestStatus =
    params.verificationStatus === 'Verification Failed'
      ? 'Rejected'
      : request.status === 'Identity Verification Pending' || request.status === 'Submitted'
        ? 'Under Review'
        : request.status;

  const entry: DataRequestDecisionHistoryEntry = {
    id: `darh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: nowIso,
    previousStatus: request.status,
    newStatus: nextStatus,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role || 'Receptionist',
    note:
      (params.note || '').trim().slice(0, 256) ||
      `Identity status updated to ${params.verificationStatus}.`,
    identityVerificationStatus: params.verificationStatus,
  };

  return {
    ...request,
    identityVerificationStatus: params.verificationStatus,
    verifiedByUid: actor.uid,
    verifiedByName: actor.name,
    verifiedAt: nowIso,
    status: nextStatus,
    ...(params.verificationStatus === 'Verification Failed'
      ? { decisionReason: entry.note }
      : {}),
    decisionHistory: [...request.decisionHistory, entry],
    updatedAt: nowIso,
  };
}

export function transitionPatientDataRequest(params: {
  request: PatientDataAccessRequest;
  newStatus: PatientDataRequestStatus;
  actor: PrivacyActorContext;
  reviewNotes?: string;
  decisionReason?: string;
  assignedReviewerUid?: string;
  assignedReviewerName?: string;
  doctorAmendmentRefId?: string;
  fulfillmentReference?: string;
  nowIso?: string;
}): PatientDataAccessRequest {
  const { actor, request, newStatus } = params;
  if (!canReviewDataRequests(actor)) {
    throw new Error(
      'Access denied: only Clinic Admins, authorized Privacy Reviewers, or reviewing Doctors can decide patient data requests.'
    );
  }
  if (!canActorAccessPrivacyBranch(actor, request.branchId)) {
    throw new Error('Access denied: cross-branch data request decision blocked.');
  }

  const verifiedStatuses: IdentityVerificationStatus[] = [
    'Verified In-Person',
    'Verified Portal Session',
  ];
  const requiresVerifiedIdentity: PatientDataRequestStatus[] = [
    'Approved',
    'Partially Approved',
    'Fulfilled',
  ];

  if (
    requiresVerifiedIdentity.includes(newStatus) &&
    !verifiedStatuses.includes(request.identityVerificationStatus)
  ) {
    throw new Error(
      'Privacy safeguard: patient identity verification is required before approving or fulfilling a data access request.'
    );
  }

  // Clinical corrections require Doctor review or explicit Doctor amendment reference, never silent auto-deletion
  if (
    request.requestType === 'clinical_correction_clarification' &&
    (newStatus === 'Approved' || newStatus === 'Fulfilled')
  ) {
    const hasAmendmentRef = Boolean(
      (params.doctorAmendmentRefId || request.doctorAmendmentRefId || '').trim()
    );
    if (actor.role !== 'Doctor' && !hasAmendmentRef) {
      throw new Error(
        'Clinical safeguard: clinical correction/clarification requests require a Doctor-authorized clinical addendum reference and cannot silently overwrite records.'
      );
    }
  }

  // Only Admin / privacyAuthorized can finalize restriction_or_deletion or Fulfill record exports
  if (
    (request.requestType === 'restriction_or_deletion' || newStatus === 'Fulfilled') &&
    !isPrivacyAuthorizedStaff(actor) &&
    !(request.requestType === 'clinical_correction_clarification' && actor.role === 'Doctor')
  ) {
    throw new Error(
      'Access denied: only Clinic Admins or Privacy-Authorized Reviewers can finalize restriction/erasure decisions or fulfill data exports.'
    );
  }

  if (newStatus === 'Fulfilled' && request.requestType === 'record_copy') {
    const ref = params.fulfillmentReference || request.fulfillmentReference;
    if (ref) {
      validatePrivateDisclosureFileKey(ref);
    } else {
      throw new Error(
        'A controlled private file key or disclosure reference is required to mark a record-copy request as Fulfilled.'
      );
    }
  }

  if (newStatus === 'Rejected' && (!params.decisionReason || params.decisionReason.trim().length < 5)) {
    throw new Error('A rejection reason (minimum 5 characters) is required.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const cleanNote =
    (params.decisionReason || params.reviewNotes || '').trim().slice(0, 256) ||
    `Status updated to ${newStatus}.`;

  const historyEntry: DataRequestDecisionHistoryEntry = {
    id: `darh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: nowIso,
    previousStatus: request.status,
    newStatus,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role || 'Admin',
    note: cleanNote,
    identityVerificationStatus: request.identityVerificationStatus,
  };

  return {
    ...request,
    status: newStatus,
    ...(params.reviewNotes ? { reviewNotes: params.reviewNotes.trim().slice(0, 500) } : {}),
    ...(params.decisionReason ? { decisionReason: params.decisionReason.trim().slice(0, 500) } : {}),
    ...(params.assignedReviewerUid ? { assignedReviewerUid: params.assignedReviewerUid } : {}),
    ...(params.assignedReviewerName ? { assignedReviewerName: params.assignedReviewerName } : {}),
    ...(params.doctorAmendmentRefId
      ? { doctorAmendmentRefId: params.doctorAmendmentRefId.trim().slice(0, 100) }
      : {}),
    ...(params.fulfillmentReference
      ? { fulfillmentReference: validatePrivateDisclosureFileKey(params.fulfillmentReference) }
      : {}),
    ...(newStatus === 'Fulfilled'
      ? {
          fulfilledAt: nowIso,
          fulfilledByUid: actor.uid,
          fulfilledByName: actor.name,
        }
      : {}),
    decisionHistory: [...request.decisionHistory, historyEntry],
    updatedAt: nowIso,
  };
}

export function createDataExportDisclosure(params: {
  patientDocId: string;
  patientCode?: string;
  patientUid?: string;
  branchId: string;
  dataCategoriesShared: string[];
  disclosurePurpose: DisclosurePurpose;
  authorizedRequesterName: string;
  authorizedRequesterUid?: string;
  recipientCategory: DisclosureRecipientCategory;
  recipientLabel: string;
  consentOrLegalBasisRef: string;
  linkedDataRequestId?: string;
  privateFileKey?: string;
  notes?: string;
  actor: PrivacyActorContext;
  nowIso?: string;
}): DataExportDisclosureRecord {
  const { actor } = params;
  if (!canViewPrivacyModule(actor)) {
    throw new Error('Access denied: unauthorized role cannot register a data disclosure.');
  }
  if (!canActorAccessPrivacyBranch(actor, params.branchId)) {
    throw new Error('Access denied: cross-branch disclosure registration blocked.');
  }
  if (!params.consentOrLegalBasisRef.trim()) {
    throw new Error('A documented patient consent reference or legal basis reference is required.');
  }
  if (!params.authorizedRequesterName.trim() || !params.recipientLabel.trim()) {
    throw new Error('Authorized requester name and recipient label are required.');
  }
  if (params.dataCategoriesShared.length === 0) {
    throw new Error('Select at least one data category included in the disclosure.');
  }
  const safeFileKey = validatePrivateDisclosureFileKey(params.privateFileKey);
  const nowIso = params.nowIso || new Date().toISOString();
  const id = `dsc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const code = `DSC-${nowIso.slice(0, 4)}-${Math.floor(1000 + Math.random() * 9000)}`;

  return {
    id,
    disclosureCode: code,
    patientDocId: params.patientDocId,
    ...(params.patientCode ? { patientCode: params.patientCode } : {}),
    ...(params.patientUid ? { patientUid: params.patientUid } : {}),
    branchId: params.branchId || 'branch-main',
    dataCategoriesShared: params.dataCategoriesShared,
    disclosurePurpose: params.disclosurePurpose,
    authorizedRequesterName: params.authorizedRequesterName.trim().slice(0, 128),
    ...(params.authorizedRequesterUid
      ? { authorizedRequesterUid: params.authorizedRequesterUid }
      : {}),
    recipientCategory: params.recipientCategory,
    recipientLabel: params.recipientLabel.trim().slice(0, 128),
    consentOrLegalBasisRef: params.consentOrLegalBasisRef.trim().slice(0, 128),
    ...(params.linkedDataRequestId ? { linkedDataRequestId: params.linkedDataRequestId } : {}),
    ...(safeFileKey ? { privateFileKey: safeFileKey } : {}),
    approvalStatus: 'Pending Approval',
    responsibleStaffUid: actor.uid,
    responsibleStaffName: actor.name,
    ...(params.notes ? { notes: params.notes.trim().slice(0, 256) } : {}),
    history: [
      {
        id: `dsch_${Date.now()}_1`,
        timestamp: nowIso,
        status: 'Pending Approval',
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role || 'Receptionist',
        note: 'Disclosure logged and queued for authorized privacy approval.',
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function decideDataExportDisclosure(params: {
  disclosure: DataExportDisclosureRecord;
  nextStatus: DisclosureApprovalStatus;
  actor: PrivacyActorContext;
  note?: string;
  privateFileKey?: string;
  nowIso?: string;
}): DataExportDisclosureRecord {
  const { actor, disclosure, nextStatus } = params;
  if (!canApproveDataDisclosures(actor)) {
    throw new Error(
      'Access denied: only Clinic Admins or Privacy-Authorized Reviewers may approve or release external disclosures.'
    );
  }
  if (!canActorAccessPrivacyBranch(actor, disclosure.branchId)) {
    throw new Error('Access denied: cross-branch disclosure approval blocked.');
  }

  if (nextStatus === 'Disclosed' && disclosure.approvalStatus !== 'Approved') {
    throw new Error('Disclosure must be Approved before marking it Disclosed.');
  }
  if (nextStatus === 'Rejected' && (!params.note || params.note.trim().length < 5)) {
    throw new Error('A clear rejection reason (minimum 5 characters) is required.');
  }

  const safeKey =
    validatePrivateDisclosureFileKey(params.privateFileKey) || disclosure.privateFileKey;
  const nowIso = params.nowIso || new Date().toISOString();
  const cleanNote = (params.note || '').trim().slice(0, 256) || `Status changed to ${nextStatus}.`;

  return {
    ...disclosure,
    approvalStatus: nextStatus,
    ...(safeKey ? { privateFileKey: safeKey } : {}),
    ...(nextStatus === 'Approved'
      ? {
          approvedByUid: actor.uid,
          approvedByName: actor.name,
          approvedAt: nowIso,
        }
      : {}),
    ...(nextStatus === 'Disclosed' ? { disclosedAt: nowIso } : {}),
    history: [
      ...disclosure.history,
      {
        id: `dsch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: nowIso,
        status: nextStatus,
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role || 'Admin',
        note: cleanNote,
      },
    ],
    updatedAt: nowIso,
  };
}

export function saveVersionedRetentionPolicy(params: {
  existing?: DataRetentionPolicyRecord | null;
  policyName: string;
  recordCategory: RetentionRecordCategory;
  branchId: string;
  retentionPeriodDays: number;
  legalReviewStatus?: RetentionLegalReviewStatus;
  effectiveDate?: string;
  nextReviewDate?: string;
  changeReason: string;
  notes?: string;
  actor: PrivacyActorContext;
  nowIso?: string;
}): DataRetentionPolicyRecord {
  const { actor, existing } = params;
  if (!canManageRetentionGovernance(actor)) {
    throw new Error(
      'Access denied: only Clinic Admins or Privacy-Authorized Reviewers can configure retention governance policies.'
    );
  }
  if (!canActorAccessPrivacyBranch(actor, params.branchId)) {
    throw new Error('Access denied: cross-branch retention policy update blocked.');
  }
  if (!Number.isFinite(params.retentionPeriodDays) || params.retentionPeriodDays < 1) {
    throw new Error('Retention period must be at least 1 day.');
  }
  const cleanReason = params.changeReason.trim();
  if (cleanReason.length < 5) {
    throw new Error('Policy change reason (minimum 5 characters) is required.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const effectiveDate = params.effectiveDate || existing?.effectiveDate || nowIso.slice(0, 10);
  const nextReviewDate =
    params.nextReviewDate ||
    existing?.nextReviewDate ||
    new Date((Date.parse(nowIso) || Date.now()) + 180 * 86400000).toISOString().slice(0, 10);

  const legalReviewStatus: RetentionLegalReviewStatus =
    params.legalReviewStatus || 'Pending Qualified Legal Review';
  const nextVersion = (existing?.currentVersion || 0) + 1;

  const versionEntry = {
    version: nextVersion,
    retentionPeriodDays: Math.round(params.retentionPeriodDays),
    legalReviewStatus,
    updatedAt: nowIso,
    updatedByUid: actor.uid,
    updatedByName: actor.name,
    changeReason: cleanReason.slice(0, 256),
  };

  return {
    id: existing?.id || `ret_pol_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    policyCode:
      existing?.policyCode || `RET-POL-${Math.floor(100 + Math.random() * 899)}`,
    policyName: params.policyName.trim().slice(0, 128),
    recordCategory: params.recordCategory,
    branchId: params.branchId || 'all',
    retentionPeriodDays: Math.round(params.retentionPeriodDays),
    legalReviewStatus,
    effectiveDate,
    nextReviewDate,
    noAutoDeletionNotice: true,
    ...(params.notes ? { notes: params.notes.trim().slice(0, 500) } : {}),
    currentVersion: nextVersion,
    versionHistory: [...(existing?.versionHistory || []), versionEntry],
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
    updatedByUid: actor.uid,
    updatedByName: actor.name,
  };
}

export function placeRetentionHold(params: {
  branchId: string;
  recordCategory: RetentionRecordCategory;
  targetRecordId: string;
  patientDocId?: string;
  patientCode?: string;
  holdType: RetentionHoldType;
  reason: string;
  actor: PrivacyActorContext;
  nowIso?: string;
}): RetentionHoldRecord {
  const { actor } = params;
  const isClinicalHoldByDoctor =
    params.holdType === 'Clinical Hold' && actor.role === 'Doctor' && actor.status === 'active';
  if (!canManageRetentionGovernance(actor) && !isClinicalHoldByDoctor) {
    throw new Error(
      'Access denied: only Clinic Admins, Privacy Reviewers, or Doctors (for Clinical Holds) may place retention holds.'
    );
  }
  if (!canActorAccessPrivacyBranch(actor, params.branchId)) {
    throw new Error('Access denied: cross-branch retention hold blocked.');
  }
  const cleanReason = params.reason.trim();
  if (cleanReason.length < 5) {
    throw new Error('Retention hold reason (minimum 5 characters) is required.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    id: `hld_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    holdCode: `HLD-${nowIso.slice(0, 4)}-${Math.floor(1000 + Math.random() * 9000)}`,
    branchId: params.branchId || 'branch-main',
    recordCategory: params.recordCategory,
    targetRecordId: params.targetRecordId.trim().slice(0, 100),
    ...(params.patientDocId ? { patientDocId: params.patientDocId } : {}),
    ...(params.patientCode ? { patientCode: params.patientCode } : {}),
    holdType: params.holdType,
    status: 'Active',
    reason: cleanReason.slice(0, 500),
    placedByUid: actor.uid,
    placedByName: actor.name,
    placedAt: nowIso,
    updatedAt: nowIso,
  };
}

export function releaseRetentionHold(params: {
  hold: RetentionHoldRecord;
  releaseReason: string;
  actor: PrivacyActorContext;
  nowIso?: string;
}): RetentionHoldRecord {
  const { actor, hold } = params;
  if (!canManageRetentionGovernance(actor)) {
    throw new Error(
      'Access denied: only Clinic Admins or Privacy-Authorized Reviewers can release active retention holds.'
    );
  }
  if (!canActorAccessPrivacyBranch(actor, hold.branchId)) {
    throw new Error('Access denied: cross-branch hold release blocked.');
  }
  const cleanReason = params.releaseReason.trim();
  if (cleanReason.length < 5) {
    throw new Error('Release reason (minimum 5 characters) is required.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...hold,
    status: 'Released',
    releasedByUid: actor.uid,
    releasedByName: actor.name,
    releasedAt: nowIso,
    releaseReason: cleanReason.slice(0, 500),
    updatedAt: nowIso,
  };
}

export function recordRetentionReviewDecision(params: {
  policy: DataRetentionPolicyRecord;
  targetRecordId: string;
  patientDocId?: string;
  branchId: string;
  outcome: RetentionReviewOutcome;
  rationale: string;
  activeHolds: RetentionHoldRecord[];
  actor: PrivacyActorContext;
  nowIso?: string;
}): RetentionReviewDecisionRecord {
  const { actor, policy } = params;
  if (!canManageRetentionGovernance(actor)) {
    throw new Error(
      'Access denied: only Clinic Admins or Privacy-Authorized Reviewers can log retention review decisions.'
    );
  }
  if (!canActorAccessPrivacyBranch(actor, params.branchId)) {
    throw new Error('Access denied: cross-branch retention review blocked.');
  }
  const cleanRationale = params.rationale.trim();
  if (cleanRationale.length < 5) {
    throw new Error('Retention review rationale (minimum 5 characters) is required.');
  }

  const blockingHold = params.activeHolds.find(
    (h) =>
      h.status === 'Active' &&
      (h.targetRecordId === params.targetRecordId ||
        (params.patientDocId &&
          h.patientDocId === params.patientDocId &&
          h.recordCategory === policy.recordCategory))
  );

  if (blockingHold && params.outcome === 'Archive (Non-Destructive)') {
    throw new Error(
      `Active ${blockingHold.holdType} (${blockingHold.holdCode}) prevents archiving or disposition of record ${params.targetRecordId}.`
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    id: `rrv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    reviewCode: `RRV-${nowIso.slice(0, 4)}-${Math.floor(1000 + Math.random() * 9000)}`,
    policyId: policy.id,
    policyName: policy.policyName,
    recordCategory: policy.recordCategory,
    targetRecordId: params.targetRecordId.trim().slice(0, 100),
    ...(params.patientDocId ? { patientDocId: params.patientDocId } : {}),
    branchId: params.branchId || 'branch-main',
    outcome: blockingHold ? 'Hold Applied' : params.outcome,
    rationale: cleanRationale.slice(0, 500),
    reviewedByUid: actor.uid,
    reviewedByName: actor.name,
    reviewedAt: nowIso,
    ...(blockingHold ? { blockedByHoldId: blockingHold.id } : {}),
  };
}

export function reportPrivacyIncident(params: {
  title: string;
  category: PrivacyIncidentCategory;
  severity: PrivacyIncidentSeverity;
  branchId: string;
  safeSummary: string;
  affectedRecordRefs: string[];
  discoveryTimestamp: string;
  linkedSecurityIncidentId?: string;
  actor: PrivacyActorContext;
  nowIso?: string;
}): PrivacyIncidentRecord {
  const { actor } = params;
  if (!canReportPrivacyIncident(actor)) {
    throw new Error('Access denied: active authenticated staff required to report a privacy incident.');
  }
  if (!canActorAccessPrivacyBranch(actor, params.branchId)) {
    throw new Error('Access denied: cross-branch privacy incident creation blocked.');
  }

  const safeTitle = assertNoSensitiveSecretsInSecurityText(params.title, 'Incident Title');
  const safeSummary = assertNoSensitiveSecretsInSecurityText(params.safeSummary, 'Incident Summary');
  if (safeTitle.length < 5 || safeSummary.length < 10) {
    throw new Error('Incident title and sanitized summary must be clearly described.');
  }

  const sanitizedRefs = params.affectedRecordRefs
    .map((ref) => assertNoSensitiveSecretsInSecurityText(ref, 'Affected Record Ref'))
    .filter(Boolean)
    .slice(0, 25);

  const nowIso = params.nowIso || new Date().toISOString();
  const id = `prv_inc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const code = `PRV-INC-${nowIso.slice(0, 4)}-${Math.floor(1000 + Math.random() * 9000)}`;

  return {
    id,
    incidentCode: code,
    title: safeTitle.slice(0, 128),
    category: params.category,
    severity: params.severity,
    status: 'Reported',
    branchId: params.branchId || 'branch-main',
    safeSummary: safeSummary.slice(0, 512),
    affectedRecordRefs: sanitizedRefs,
    discoveryTimestamp: params.discoveryTimestamp || nowIso,
    reportingTimestamp: nowIso,
    reportedByUid: actor.uid,
    reportedByName: actor.name,
    ...(params.linkedSecurityIncidentId
      ? { linkedSecurityIncidentId: params.linkedSecurityIncidentId }
      : {}),
    containmentActions: [],
    investigationNotes: [],
    correctiveActions: [],
    noAutoRegulatoryNotificationNotice: true,
    statusHistory: [
      {
        id: `pih_${Date.now()}_1`,
        status: 'Reported',
        changedByUid: actor.uid,
        changedByName: actor.name,
        changedAt: nowIso,
        note: 'Privacy incident reported internally without automatic external regulatory dispatch.',
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function transitionPrivacyIncidentStatus(params: {
  incident: PrivacyIncidentRecord;
  newStatus: PrivacyIncidentStatus;
  actor: PrivacyActorContext;
  note?: string;
  assignedPrivacyReviewerUid?: string;
  assignedPrivacyReviewerName?: string;
  newContainmentAction?: string;
  newCorrectiveAction?: string;
  closureSummary?: string;
  nowIso?: string;
}): PrivacyIncidentRecord {
  const { actor, incident, newStatus } = params;
  if (!canInvestigatePrivacyIncident(actor)) {
    throw new Error(
      'Access denied: only Clinic Admins or Privacy-Authorized Reviewers may manage privacy incident investigation and closure.'
    );
  }
  if (!canActorAccessPrivacyBranch(actor, incident.branchId)) {
    throw new Error('Access denied: cross-branch privacy incident modification blocked.');
  }

  if (
    newStatus === 'Closed' &&
    (!params.closureSummary || params.closureSummary.trim().length < 8)
  ) {
    throw new Error('Closing a privacy incident requires a sanitized closure summary (minimum 8 characters).');
  }

  const safeNote = params.note
    ? assertNoSensitiveSecretsInSecurityText(params.note, 'Status Transition Note')
    : `Status updated to ${newStatus}.`;
  const safeContainment = params.newContainmentAction
    ? assertNoSensitiveSecretsInSecurityText(params.newContainmentAction, 'Containment Action')
    : undefined;
  const safeCapa = params.newCorrectiveAction
    ? assertNoSensitiveSecretsInSecurityText(params.newCorrectiveAction, 'Corrective Action')
    : undefined;
  const safeClosure = params.closureSummary
    ? assertNoSensitiveSecretsInSecurityText(params.closureSummary, 'Closure Summary')
    : undefined;

  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...incident,
    status: newStatus,
    ...(params.assignedPrivacyReviewerUid
      ? { assignedPrivacyReviewerUid: params.assignedPrivacyReviewerUid }
      : {}),
    ...(params.assignedPrivacyReviewerName
      ? { assignedPrivacyReviewerName: params.assignedPrivacyReviewerName }
      : {}),
    containmentActions: safeContainment
      ? [...incident.containmentActions, safeContainment]
      : incident.containmentActions,
    correctiveActions: safeCapa
      ? [...incident.correctiveActions, safeCapa]
      : incident.correctiveActions,
    ...(safeClosure ? { closureSummary: safeClosure } : {}),
    ...(newStatus === 'Closed'
      ? {
          closedAt: nowIso,
          closedByUid: actor.uid,
          closedByName: actor.name,
        }
      : {}),
    statusHistory: [
      ...incident.statusHistory,
      {
        id: `pih_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        status: newStatus,
        changedByUid: actor.uid,
        changedByName: actor.name,
        changedAt: nowIso,
        note: safeNote,
      },
    ],
    updatedAt: nowIso,
  };
}

export function addPrivacyIncidentInvestigationNote(params: {
  incident: PrivacyIncidentRecord;
  actor: PrivacyActorContext;
  noteText: string;
  nowIso?: string;
}): PrivacyIncidentRecord {
  const { actor, incident } = params;
  if (!canInvestigatePrivacyIncident(actor)) {
    throw new Error(
      'Access denied: confidential privacy incident investigation notes are restricted to Clinic Admins and Privacy-Authorized Reviewers.'
    );
  }
  if (!canActorAccessPrivacyBranch(actor, incident.branchId)) {
    throw new Error('Access denied: cross-branch privacy incident note blocked.');
  }
  const cleanNote = assertNoSensitiveSecretsInSecurityText(
    params.noteText,
    'Privacy Investigation Note'
  );
  if (cleanNote.length < 5) {
    throw new Error('Investigation note must be at least 5 characters.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...incident,
    investigationNotes: [
      ...incident.investigationNotes,
      {
        id: `pin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        authorUid: actor.uid,
        authorName: actor.name,
        createdAt: nowIso,
        note: cleanNote.slice(0, 500),
      },
    ],
    updatedAt: nowIso,
  };
}

export function projectPrivacyIncidentForActor(
  incident: PrivacyIncidentRecord,
  actor?: PrivacyActorContext | null
): PrivacyIncidentRecord {
  if (isPrivacyAuthorizedStaff(actor)) {
    return incident;
  }
  return {
    ...incident,
    investigationNotes: [],
  };
}

export function computeDataPrivacyDashboardSummary(params: {
  branchScope: string;
  consents: PatientConsentRecord[];
  dataRequests: PatientDataAccessRequest[];
  disclosures: DataExportDisclosureRecord[];
  retentionPolicies: DataRetentionPolicyRecord[];
  retentionHolds: RetentionHoldRecord[];
  privacyIncidents: PrivacyIncidentRecord[];
  todayDate?: string;
}): DataPrivacyDashboardSummary {
  const today = params.todayDate || new Date().toISOString().slice(0, 10);
  const inBranch = (b?: string) =>
    params.branchScope === 'all' || !b || b === 'all' || b === params.branchScope;

  const scopedRequests = params.dataRequests.filter((r) => inBranch(r.branchId));
  const scopedDisclosures = params.disclosures.filter((d) => inBranch(d.branchId));
  const scopedPolicies = params.retentionPolicies.filter((p) => inBranch(p.branchId));
  const scopedHolds = params.retentionHolds.filter((h) => inBranch(h.branchId));
  const scopedIncidents = params.privacyIncidents.filter((i) => inBranch(i.branchId));

  const pendingRequestStatuses: PatientDataRequestStatus[] = [
    'Submitted',
    'Identity Verification Pending',
    'Under Review',
    'Approved',
    'Partially Approved',
  ];

  const activeGrantedConsentsCount = params.consents.filter(
    (c) => c.status === 'Granted'
  ).length;
  const withdrawnConsentsCount = params.consents.filter(
    (c) => c.status === 'Withdrawn'
  ).length;
  const consentsRequiringReviewCount = params.consents.filter(
    (c) =>
      c.status === 'Withdrawn' &&
      (c.purpose === 'external_record_sharing' || c.purpose === 'medical_document_sharing')
  ).length;

  const pendingDataRequests = scopedRequests.filter((r) =>
    pendingRequestStatuses.includes(r.status)
  );
  const overdueDataRequestsCount = pendingDataRequests.filter(
    (r) => r.targetDeadlineDate < today
  ).length;

  const pendingDisclosureApprovalsCount = scopedDisclosures.filter(
    (d) => d.approvalStatus === 'Pending Approval'
  ).length;

  const retentionPoliciesPendingLegalReviewCount = scopedPolicies.filter(
    (p) => p.legalReviewStatus !== 'Reviewed - Clinic Legal Counsel'
  ).length;
  const retentionReviewsDueCount = scopedPolicies.filter(
    (p) => p.nextReviewDate <= today
  ).length;
  const activeRetentionHoldsCount = scopedHolds.filter(
    (h) => h.status === 'Active'
  ).length;

  const openPrivacyIncidents = scopedIncidents.filter(
    (i) => i.status !== 'Resolved' && i.status !== 'Closed'
  );
  const highOrCriticalPrivacyIncidentsCount = openPrivacyIncidents.filter(
    (i) => i.severity === 'high' || i.severity === 'critical'
  ).length;

  return {
    branchScope: params.branchScope,
    consentsRequiringReviewCount,
    activeGrantedConsentsCount,
    withdrawnConsentsCount,
    pendingDataRequestsCount: pendingDataRequests.length,
    overdueDataRequestsCount,
    pendingDisclosureApprovalsCount,
    totalDisclosuresCount: scopedDisclosures.length,
    retentionPoliciesPendingLegalReviewCount,
    activeRetentionHoldsCount,
    retentionReviewsDueCount,
    openPrivacyIncidentsCount: openPrivacyIncidents.length,
    highOrCriticalPrivacyIncidentsCount,
  };
}
