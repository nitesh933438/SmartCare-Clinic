import {
  DocumentCategory,
  InsuranceAnalyticsSummary,
  InsuranceAuditAction,
  InsuranceAuditRecord,
  InsuranceClaimRecord,
  InsuranceClaimStatus,
  InsuranceClaimType,
  InsuranceDependentRelationship,
  InsuranceDirectoryStatus,
  InsuranceDocumentLink,
  InsurancePolicyType,
  InsurancePreAuthRecord,
  InsurancePreAuthStatus,
  InsuranceProviderDirectoryRecord,
  InsuranceProviderType,
  InsuranceSettlementMode,
  InsuranceSettlementRecord,
  Invoice,
  Patient,
  PatientInsuranceProfileRecord,
  StaffRole,
} from '../types/clinic';
import { fromPaise, toPaise } from './financeMath';

export const INSURANCE_DIRECTORY_DISCLOSURE =
  'Clinic-Maintained Directory Notice: Insurer and TPA entries are configured manually by Clinic Administrators. SmartCare does not connect to external insurer APIs or claim live automated policy verification.';

export const INSURANCE_VERIFICATION_DISCLOSURE =
  'Document Verification Notice: Clinic verification confirms review of submitted insurance documents only. Policy validity, active membership, and final coverage eligibility remain solely with the insurer or TPA.';

export const INSURANCE_DECISION_DISCLOSURE =
  'Insurer Decision Notice: Pre-authorization limits, claim admissibility, deductions, and final coverage decisions belong exclusively to the patient’s insurer or TPA. SmartCare never guarantees claim approval or coverage.';

export const INSURANCE_ACCOUNTING_SEPARATION_NOTICE =
  'Accounting Separation Notice: Claim approvals do not represent cash received. Insurer remittances are tracked separately from patient counter payments and recognized only after authorized Accountant or Admin settlement reconciliation. Finalized clinic invoices and historical patient payment records are never altered.';

export const INSURANCE_POLICY_TYPES: InsurancePolicyType[] = [
  'Individual',
  'Family Floater',
  'Corporate / Group',
  'Senior Citizen',
  'Government / Trust Panel',
  'Other',
];

export const INSURANCE_DEPENDENT_RELATIONSHIPS: InsuranceDependentRelationship[] = [
  'Self',
  'Spouse',
  'Child',
  'Parent',
  'Other Dependent',
];

export const INSURANCE_CLAIM_TYPES: InsuranceClaimType[] = ['Cashless', 'Reimbursement'];

export const INSURANCE_SETTLEMENT_MODES: InsuranceSettlementMode[] = [
  'NEFT / RTGS',
  'TPA Remittance',
  'Bank Transfer',
  'Cheque',
];

export const PREAUTH_ALL_STATUSES: InsurancePreAuthStatus[] = [
  'Draft',
  'Submitted',
  'Under Review',
  'Query Raised',
  'Approved',
  'Partially Approved',
  'Rejected',
  'Expired',
  'Cancelled',
];

export { toPaise, fromPaise };

export function formatInsurancePaise(paise: number): string {
  const safe = Number.isFinite(paise) ? Math.round(paise) : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(fromPaise(safe));
}

export function maskPolicyNumber(rawPolicyNumber: string): string {
  const clean = (rawPolicyNumber || '').trim();
  if (!clean) return '****';
  if (clean.length <= 4) return `****${clean}`;
  return `****${clean.slice(-4)}`;
}

export function sanitizeInsuranceAuditText(raw: string, maxLength = 260): string {
  let clean = String(raw || '')
    .replace(/[\r\n]+/g, ' ')
    .trim();
  // Strip any long alphanumeric tokens (e.g. raw policy/member/Aadhaar/bank numbers >= 7 chars with digits)
  clean = clean.replace(/\b(?=[A-Za-z0-9\-/]*\d)[A-Za-z0-9\-/]{7,}\b/g, '[redacted-ref]');
  // Strip clinical diagnostic phrasing if accidentally typed into operational notes
  clean = clean.replace(
    /\b(diagnosis|symptoms?|clinical\s*notes?|allerg(?:y|ies)|prescription\s*details?)\b[:\s-]*/gi,
    '[redacted-clinical] '
  );
  if (clean.length > maxLength) {
    return `${clean.slice(0, maxLength - 3)}...`;
  }
  return clean;
}

export function makeInsuranceRefCode(prefix: string, seq: number, year = 2026): string {
  return `${prefix}-${year}-${String(Math.max(1, seq)).padStart(4, '0')}`;
}

export function daysBetweenDates(startIso: string, endIso: string): number {
  const start = new Date(`${startIso.slice(0, 10)}T00:00:00Z`).getTime();
  const end = new Date(`${endIso.slice(0, 10)}T00:00:00Z`).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return NaN;
  return Math.round((end - start) / 86_400_000);
}

export function isInsuranceProfileExpired(
  profile: Pick<PatientInsuranceProfileRecord, 'policyExpiryDate' | 'verificationStatus'>,
  todayIso: string
): boolean {
  if (profile.verificationStatus === 'Expired') return true;
  if (!profile.policyExpiryDate) return false;
  return profile.policyExpiryDate.slice(0, 10) < todayIso.slice(0, 10);
}

export function isInsuranceProfileExpiringSoon(
  profile: Pick<PatientInsuranceProfileRecord, 'policyExpiryDate' | 'verificationStatus'>,
  todayIso: string,
  daysWindow = 30
): boolean {
  if (isInsuranceProfileExpired(profile, todayIso)) return false;
  if (!profile.policyExpiryDate) return false;
  const diff = daysBetweenDates(todayIso, profile.policyExpiryDate);
  return Number.isFinite(diff) && diff >= 0 && diff <= daysWindow;
}

export function buildInsuranceAuditRecord(params: {
  id?: string;
  timestamp: string;
  entityType: InsuranceAuditRecord['entityType'];
  entityId: string;
  referenceCode: string;
  branchId: string;
  patientId?: string;
  action: InsuranceAuditAction | string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole | 'Patient';
  previousStatus?: string;
  newStatus?: string;
  details: string;
}): InsuranceAuditRecord {
  return {
    id: params.id || `insaud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: params.timestamp,
    entityType: params.entityType,
    entityId: params.entityId,
    referenceCode: params.referenceCode,
    branchId: params.branchId || 'branch-main',
    ...(params.patientId ? { patientId: params.patientId } : {}),
    action: params.action,
    actorUid: params.actorUid,
    actorName: params.actorName,
    actorRole: params.actorRole,
    ...(params.previousStatus ? { previousStatus: params.previousStatus } : {}),
    ...(params.newStatus ? { newStatus: params.newStatus } : {}),
    details: sanitizeInsuranceAuditText(params.details),
  };
}

// ============================================================================
// 1. INSURANCE PROVIDER & TPA DIRECTORY (ADMIN-CONTROLLED)
// ============================================================================

export function isProviderAvailableForBranch(
  provider: InsuranceProviderDirectoryRecord,
  branchId: string
): boolean {
  if (!provider.applicableBranchIds || provider.applicableBranchIds.length === 0) return true;
  if (provider.applicableBranchIds.includes('all')) return true;
  return provider.applicableBranchIds.includes(branchId || 'branch-main');
}

export function createInsuranceProviderDirectoryRecord(params: {
  id: string;
  providerCode: string;
  name: string;
  providerType: InsuranceProviderType;
  tpaName?: string;
  contactPerson?: string;
  contactPhone?: string;
  contactEmail?: string;
  supportDeskHours?: string;
  supportedClaimTypes: InsuranceClaimType[];
  requiredDocumentsPolicy?: string[];
  requiredDocumentsPreAuth?: string[];
  requiredDocumentsClaim?: string[];
  applicableBranchIds: string[];
  notes?: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  nowIso: string;
}): InsuranceProviderDirectoryRecord {
  if (params.actorRole !== 'Admin') {
    throw new Error('Only Administrators may create or configure Insurer/TPA directory entries.');
  }
  const cleanName = params.name.trim();
  if (!cleanName) {
    throw new Error('Provider / TPA name is required.');
  }
  if (!params.supportedClaimTypes || params.supportedClaimTypes.length === 0) {
    throw new Error('At least one supported claim type (Cashless or Reimbursement) is required.');
  }
  const branchIds =
    params.applicableBranchIds.length > 0 ? Array.from(new Set(params.applicableBranchIds)) : ['all'];
  const claimDocs = (params.requiredDocumentsClaim || []).filter(Boolean);

  return {
    id: params.id,
    providerCode: params.providerCode,
    name: cleanName,
    providerType: params.providerType,
    ...(params.tpaName?.trim() ? { tpaName: params.tpaName.trim() } : {}),
    ...(params.contactPerson?.trim() ? { contactPerson: params.contactPerson.trim() } : {}),
    ...(params.contactPhone?.trim() ? { contactPhone: params.contactPhone.trim() } : {}),
    ...(params.contactEmail?.trim() ? { contactEmail: params.contactEmail.trim() } : {}),
    ...(params.supportDeskHours?.trim()
      ? { supportDeskHours: params.supportDeskHours.trim() }
      : {}),
    supportedClaimTypes: Array.from(new Set(params.supportedClaimTypes)),
    requiredDocumentsPolicy: (params.requiredDocumentsPolicy || [
      'Insurance Policy Schedule / Certificate',
      'Member / Beneficiary ID Card',
    ]).filter(Boolean),
    requiredDocumentsPreAuth: (params.requiredDocumentsPreAuth || [
      'Signed Pre-Authorization Form',
      'Estimated Treatment Cost Sheet',
    ]).filter(Boolean),
    requiredDocumentsClaim:
      claimDocs.length > 0
        ? claimDocs
        : ['Final Itemized Clinic Invoice', 'Claim Form', 'Supporting Reports'],
    applicableBranchIds: branchIds,
    status: 'Active',
    ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
    directoryDisclosure: INSURANCE_DIRECTORY_DISCLOSURE,
    version: 1,
    configHistory: [
      {
        version: 1,
        updatedAt: params.nowIso,
        updatedByUid: params.actorUid,
        updatedByName: params.actorName,
        summaryOfChanges: 'Initial clinic-configured Insurer/TPA directory entry created.',
        supportedClaimTypes: Array.from(new Set(params.supportedClaimTypes)),
        applicableBranchIds: branchIds,
        requiredDocumentsClaim:
          claimDocs.length > 0
            ? claimDocs
            : ['Final Itemized Clinic Invoice', 'Claim Form', 'Supporting Reports'],
        status: 'Active',
      },
    ],
    createdByUid: params.actorUid,
    createdByName: params.actorName,
    createdAt: params.nowIso,
    updatedAt: params.nowIso,
  };
}

export function updateInsuranceProviderDirectoryRecord(params: {
  existing: InsuranceProviderDirectoryRecord;
  updates: {
    name?: string;
    providerType?: InsuranceProviderType;
    tpaName?: string;
    contactPerson?: string;
    contactPhone?: string;
    contactEmail?: string;
    supportDeskHours?: string;
    supportedClaimTypes?: InsuranceClaimType[];
    requiredDocumentsPolicy?: string[];
    requiredDocumentsPreAuth?: string[];
    requiredDocumentsClaim?: string[];
    applicableBranchIds?: string[];
    status?: InsuranceDirectoryStatus;
    notes?: string;
  };
  summaryOfChanges: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  nowIso: string;
}): InsuranceProviderDirectoryRecord {
  if (params.actorRole !== 'Admin') {
    throw new Error('Only Administrators may modify Insurer/TPA directory entries.');
  }
  const nextClaimTypes =
    params.updates.supportedClaimTypes && params.updates.supportedClaimTypes.length > 0
      ? Array.from(new Set(params.updates.supportedClaimTypes))
      : params.existing.supportedClaimTypes;
  const nextBranches =
    params.updates.applicableBranchIds && params.updates.applicableBranchIds.length > 0
      ? Array.from(new Set(params.updates.applicableBranchIds))
      : params.existing.applicableBranchIds;
  const nextStatus = params.updates.status || params.existing.status;
  const nextClaimDocs =
    params.updates.requiredDocumentsClaim || params.existing.requiredDocumentsClaim;
  const nextVersion = params.existing.version + 1;

  return {
    ...params.existing,
    name: params.updates.name?.trim() || params.existing.name,
    providerType: params.updates.providerType || params.existing.providerType,
    tpaName:
      params.updates.tpaName !== undefined
        ? params.updates.tpaName.trim() || undefined
        : params.existing.tpaName,
    contactPerson:
      params.updates.contactPerson !== undefined
        ? params.updates.contactPerson.trim() || undefined
        : params.existing.contactPerson,
    contactPhone:
      params.updates.contactPhone !== undefined
        ? params.updates.contactPhone.trim() || undefined
        : params.existing.contactPhone,
    contactEmail:
      params.updates.contactEmail !== undefined
        ? params.updates.contactEmail.trim() || undefined
        : params.existing.contactEmail,
    supportDeskHours:
      params.updates.supportDeskHours !== undefined
        ? params.updates.supportDeskHours.trim() || undefined
        : params.existing.supportDeskHours,
    supportedClaimTypes: nextClaimTypes,
    requiredDocumentsPolicy:
      params.updates.requiredDocumentsPolicy || params.existing.requiredDocumentsPolicy,
    requiredDocumentsPreAuth:
      params.updates.requiredDocumentsPreAuth || params.existing.requiredDocumentsPreAuth,
    requiredDocumentsClaim: nextClaimDocs,
    applicableBranchIds: nextBranches,
    status: nextStatus,
    notes:
      params.updates.notes !== undefined
        ? params.updates.notes.trim() || undefined
        : params.existing.notes,
    version: nextVersion,
    configHistory: [
      ...params.existing.configHistory,
      {
        version: nextVersion,
        updatedAt: params.nowIso,
        updatedByUid: params.actorUid,
        updatedByName: params.actorName,
        summaryOfChanges:
          params.summaryOfChanges.trim() || `Updated provider configuration to v${nextVersion}.`,
        supportedClaimTypes: nextClaimTypes,
        applicableBranchIds: nextBranches,
        requiredDocumentsClaim: nextClaimDocs,
        status: nextStatus,
      },
    ],
    updatedAt: params.nowIso,
  };
}

// ============================================================================
// 2. PATIENT INSURANCE PROFILES
// ============================================================================

export function createPatientInsuranceProfile(params: {
  id: string;
  profileCode: string;
  patient: Patient;
  branchId: string;
  provider: InsuranceProviderDirectoryRecord;
  tpaName?: string;
  tpaContact?: string;
  policyNumber: string;
  policyType: InsurancePolicyType;
  policyStartDate: string;
  policyExpiryDate: string;
  recordedCoverageLimitPaise: number;
  policyholderName: string;
  dependentRelationship: InsuranceDependentRelationship;
  documentRefs?: InsuranceDocumentLink[];
  submitForReview?: boolean;
  existingProfiles: PatientInsuranceProfileRecord[];
  actorUid: string;
  actorName: string;
  actorRole: StaffRole | 'Patient';
  nowIso: string;
}): { profile: PatientInsuranceProfileRecord; audit: InsuranceAuditRecord } {
  if (params.provider.status !== 'Active') {
    throw new Error(`Provider "${params.provider.name}" is inactive and cannot accept new policies.`);
  }
  const cleanPolicy = params.policyNumber.trim();
  if (cleanPolicy.length < 4) {
    throw new Error('Valid policy / member identification reference is required.');
  }
  if (!params.policyStartDate || !params.policyExpiryDate) {
    throw new Error('Policy start date and expiry date are required.');
  }
  if (params.policyExpiryDate < params.policyStartDate) {
    throw new Error('Policy expiry date cannot be earlier than policy start date.');
  }
  if (!Number.isFinite(params.recordedCoverageLimitPaise) || params.recordedCoverageLimitPaise <= 0) {
    throw new Error('Recorded coverage limit must be a positive amount.');
  }
  if (!params.policyholderName.trim()) {
    throw new Error('Policyholder name is required.');
  }

  const duplicate = params.existingProfiles.find(
    (p) =>
      p.patientId === params.patient.id &&
      p.providerId === params.provider.id &&
      p.policyNumber.trim().toLowerCase() === cleanPolicy.toLowerCase() &&
      p.verificationStatus !== 'Rejected' &&
      p.verificationStatus !== 'Expired'
  );
  if (duplicate) {
    throw new Error(
      `An insurance profile (${duplicate.profileCode}) already exists for this policy reference.`
    );
  }

  const todayDate = params.nowIso.slice(0, 10);
  const initialStatus =
    params.policyExpiryDate < todayDate
      ? 'Expired'
      : params.submitForReview !== false
      ? 'Submitted'
      : 'Unverified';
  const masked = maskPolicyNumber(cleanPolicy);
  const branch = params.branchId || params.patient.branchId || 'branch-main';

  const audit = buildInsuranceAuditRecord({
    timestamp: params.nowIso,
    entityType: 'Profile',
    entityId: params.id,
    referenceCode: params.profileCode,
    branchId: branch,
    patientId: params.patient.id,
    action: initialStatus === 'Submitted' ? 'Profile Submitted' : 'Profile Created',
    actorUid: params.actorUid,
    actorName: params.actorName,
    actorRole: params.actorRole,
    newStatus: initialStatus,
    details: `Insurance profile ${params.profileCode} created for ${params.provider.name} (ref ${masked}) with status ${initialStatus}.`,
  });

  const profile: PatientInsuranceProfileRecord = {
    id: params.id,
    profileCode: params.profileCode,
    patientId: params.patient.id,
    ...(params.patient.portalUid ? { patientUid: params.patient.portalUid } : {}),
    patientCode: params.patient.patientId,
    patientName: params.patient.name,
    branchId: branch,
    providerId: params.provider.id,
    providerName: params.provider.name,
    tpaName: params.tpaName?.trim() || params.provider.tpaName,
    tpaContact: params.tpaContact?.trim() || params.provider.contactPhone,
    policyNumber: cleanPolicy,
    policyReferenceMasked: masked,
    policyType: params.policyType,
    policyStartDate: params.policyStartDate,
    policyExpiryDate: params.policyExpiryDate,
    recordedCoverageLimitPaise: Math.round(params.recordedCoverageLimitPaise),
    policyholderName: params.policyholderName.trim(),
    dependentRelationship: params.dependentRelationship,
    documentRefs: params.documentRefs || [],
    verificationStatus: initialStatus,
    submittedByUid: params.actorUid,
    submittedByName: params.actorName,
    submittedByRole: params.actorRole,
    submittedAt: params.nowIso,
    verificationDisclosure: INSURANCE_VERIFICATION_DISCLOSURE,
    history: [audit],
    createdAt: params.nowIso,
    updatedAt: params.nowIso,
  };

  return { profile, audit };
}

export function reviewInsuranceProfileVerification(params: {
  profile: PatientInsuranceProfileRecord;
  decision: 'Under Review' | 'Verified' | 'Rejected' | 'Expired';
  reason: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  nowIso: string;
}): { updatedProfile: PatientInsuranceProfileRecord; audit: InsuranceAuditRecord } {
  if (params.actorRole !== 'Admin' && params.actorRole !== 'Accountant') {
    throw new Error('Only authorized Admin or Accountant reviewers may verify or reject insurance profiles.');
  }
  const cleanReason = params.reason.trim();
  if ((params.decision === 'Rejected' || params.decision === 'Expired') && !cleanReason) {
    throw new Error('A clear reason is mandatory when rejecting or marking an insurance profile expired.');
  }
  if (
    params.decision === 'Verified' &&
    isInsuranceProfileExpired(params.profile, params.nowIso.slice(0, 10))
  ) {
    throw new Error('Cannot verify an insurance policy whose expiry date has already passed.');
  }
  if (params.decision === 'Verified' && params.profile.documentRefs.length === 0) {
    throw new Error('At least one private policy or member card document must be attached before clinic verification.');
  }

  const prev = params.profile.verificationStatus;
  const actionMap: Record<typeof params.decision, InsuranceAuditAction> = {
    'Under Review': 'Profile Submitted',
    Verified: 'Profile Verified',
    Rejected: 'Profile Rejected',
    Expired: 'Profile Marked Expired',
  };

  const audit = buildInsuranceAuditRecord({
    timestamp: params.nowIso,
    entityType: 'Profile',
    entityId: params.profile.id,
    referenceCode: params.profile.profileCode,
    branchId: params.profile.branchId,
    patientId: params.profile.patientId,
    action: actionMap[params.decision],
    actorUid: params.actorUid,
    actorName: params.actorName,
    actorRole: params.actorRole,
    previousStatus: prev,
    newStatus: params.decision,
    details: `${params.profile.profileCode} status updated ${prev} -> ${params.decision}${cleanReason ? `: ${cleanReason}` : ''}.`,
  });

  const updatedProfile: PatientInsuranceProfileRecord = {
    ...params.profile,
    verificationStatus: params.decision,
    verificationDate: params.nowIso.slice(0, 10),
    verifiedByUid: params.actorUid,
    verifiedByName: params.actorName,
    ...(cleanReason ? { verificationReason: cleanReason } : {}),
    ...(params.decision === 'Rejected' ? { rejectionReason: cleanReason } : {}),
    documentRefs:
      params.decision === 'Verified'
        ? params.profile.documentRefs.map((d) => ({
            ...d,
            verified: true,
            verifiedByUid: params.actorUid,
            verifiedByName: params.actorName,
            verifiedAt: params.nowIso,
          }))
        : params.profile.documentRefs,
    history: [...params.profile.history, audit],
    updatedAt: params.nowIso,
  };

  return { updatedProfile, audit };
}

// ============================================================================
// 3. PRE-AUTHORIZATION MANAGEMENT
// ============================================================================

export function createPreAuthRequest(params: {
  id: string;
  preAuthNumber: string;
  profile: PatientInsuranceProfileRecord;
  encounterType: InsurancePreAuthRecord['encounterType'];
  linkedConsultationId?: string;
  linkedProcedureId?: string;
  linkedAppointmentId?: string;
  linkedInvoiceId?: string;
  requestedServiceSummary: string;
  clinicalJustificationNote?: string;
  estimatedCostPaise: number;
  supportingDocRefs?: InsuranceDocumentLink[];
  submitImmediately?: boolean;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  nowIso: string;
}): { preAuth: InsurancePreAuthRecord; audit: InsuranceAuditRecord } {
  if (params.actorRole === 'Pharmacist') {
    throw new Error('Pharmacist role is not authorized to create pre-authorization requests.');
  }
  if (
    params.profile.verificationStatus === 'Rejected' ||
    isInsuranceProfileExpired(params.profile, params.nowIso.slice(0, 10))
  ) {
    throw new Error('Cannot create a pre-authorization against a rejected or expired insurance profile.');
  }
  if (!params.requestedServiceSummary.trim()) {
    throw new Error('Requested procedure/service summary is required.');
  }
  if (!Number.isFinite(params.estimatedCostPaise) || params.estimatedCostPaise <= 0) {
    throw new Error('Estimated cost must be a positive amount in paise.');
  }
  if (params.submitImmediately && params.profile.verificationStatus !== 'Verified') {
    throw new Error('Patient insurance profile must be clinic-verified before submitting a pre-authorization.');
  }

  const initialStatus: InsurancePreAuthStatus = params.submitImmediately ? 'Submitted' : 'Draft';
  const audit = buildInsuranceAuditRecord({
    timestamp: params.nowIso,
    entityType: 'PreAuth',
    entityId: params.id,
    referenceCode: params.preAuthNumber,
    branchId: params.profile.branchId,
    patientId: params.profile.patientId,
    action: params.submitImmediately ? 'Pre-Auth Submitted' : 'Pre-Auth Draft Created',
    actorUid: params.actorUid,
    actorName: params.actorName,
    actorRole: params.actorRole,
    newStatus: initialStatus,
    details: `Pre-auth ${params.preAuthNumber} (${params.encounterType}) created for ${params.profile.providerName} (${formatInsurancePaise(params.estimatedCostPaise)}).`,
  });

  const preAuth: InsurancePreAuthRecord = {
    id: params.id,
    preAuthNumber: params.preAuthNumber,
    patientId: params.profile.patientId,
    ...(params.profile.patientUid ? { patientUid: params.profile.patientUid } : {}),
    patientCode: params.profile.patientCode,
    patientName: params.profile.patientName,
    branchId: params.profile.branchId,
    insuranceProfileId: params.profile.id,
    profileCode: params.profile.profileCode,
    providerId: params.profile.providerId,
    providerName: params.profile.providerName,
    ...(params.profile.tpaName ? { tpaName: params.profile.tpaName } : {}),
    encounterType: params.encounterType,
    ...(params.linkedConsultationId ? { linkedConsultationId: params.linkedConsultationId } : {}),
    ...(params.linkedProcedureId ? { linkedProcedureId: params.linkedProcedureId } : {}),
    ...(params.linkedAppointmentId ? { linkedAppointmentId: params.linkedAppointmentId } : {}),
    ...(params.linkedInvoiceId ? { linkedInvoiceId: params.linkedInvoiceId } : {}),
    requestedServiceSummary: params.requestedServiceSummary.trim(),
    ...(params.actorRole === 'Doctor' && params.clinicalJustificationNote?.trim()
      ? {
          clinicalJustificationNote: params.clinicalJustificationNote.trim(),
          clinicalSupportingUpdatedByUid: params.actorUid,
          clinicalSupportingUpdatedByName: params.actorName,
        }
      : {}),
    estimatedCostPaise: Math.round(params.estimatedCostPaise),
    authorizedAmountPaise: 0,
    supportingDocRefs: params.supportingDocRefs || [],
    ...(params.submitImmediately ? { submissionDate: params.nowIso.slice(0, 10) } : {}),
    responsibleStaffUid: params.actorUid,
    responsibleStaffName: params.actorName,
    status: initialStatus,
    queries: [],
    decisionDisclosure: INSURANCE_DECISION_DISCLOSURE,
    history: [audit],
    createdByUid: params.actorUid,
    createdByName: params.actorName,
    createdByRole: params.actorRole,
    createdAt: params.nowIso,
    updatedAt: params.nowIso,
  };

  return { preAuth, audit };
}

export function transitionPreAuthStatus(params: {
  preAuth: InsurancePreAuthRecord;
  nextStatus: InsurancePreAuthStatus;
  authorizedAmountPaise?: number;
  authorizationReferenceNumber?: string;
  validityStartDate?: string;
  validityEndDate?: string;
  reason?: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  nowIso: string;
}): { updatedPreAuth: InsurancePreAuthRecord; audit: InsuranceAuditRecord } {
  const prev = params.preAuth.status;
  if (prev === 'Cancelled' || prev === 'Expired') {
    throw new Error(`Pre-authorization ${params.preAuth.preAuthNumber} is already ${prev}.`);
  }

  const isFinancialDecision =
    params.nextStatus === 'Approved' ||
    params.nextStatus === 'Partially Approved' ||
    params.nextStatus === 'Rejected' ||
    params.nextStatus === 'Expired';

  if (isFinancialDecision && params.actorRole !== 'Admin' && params.actorRole !== 'Accountant') {
    throw new Error('Only Admin or Accountant may record insurer/TPA pre-authorization decisions.');
  }
  if (params.actorRole === 'Pharmacist') {
    throw new Error('Pharmacist role cannot modify pre-authorization requests.');
  }

  let nextAuthorized = params.preAuth.authorizedAmountPaise;
  if (params.nextStatus === 'Approved' || params.nextStatus === 'Partially Approved') {
    const authAmt = Math.round(params.authorizedAmountPaise ?? 0);
    if (!Number.isFinite(authAmt) || authAmt <= 0 || authAmt > params.preAuth.estimatedCostPaise) {
      throw new Error(
        `Authorized amount must be positive and cannot exceed estimated cost (${formatInsurancePaise(params.preAuth.estimatedCostPaise)}).`
      );
    }
    if (!params.authorizationReferenceNumber?.trim()) {
      throw new Error('Insurer/TPA authorization reference number is required when recording pre-auth approval.');
    }
    if (params.nextStatus === 'Partially Approved' && !params.reason?.trim()) {
      throw new Error('Reason / deduction notes are required for partially approved pre-authorizations.');
    }
    nextAuthorized = authAmt;
  } else if (params.nextStatus === 'Rejected' || params.nextStatus === 'Cancelled') {
    if (!params.reason?.trim()) {
      throw new Error(`A reason is required when marking pre-authorization ${params.nextStatus}.`);
    }
    nextAuthorized = 0;
  }

  const action: InsuranceAuditAction =
    params.nextStatus === 'Submitted'
      ? 'Pre-Auth Submitted'
      : params.nextStatus === 'Cancelled'
      ? 'Pre-Auth Cancelled'
      : 'Pre-Auth Decision Recorded';

  const audit = buildInsuranceAuditRecord({
    timestamp: params.nowIso,
    entityType: 'PreAuth',
    entityId: params.preAuth.id,
    referenceCode: params.preAuth.preAuthNumber,
    branchId: params.preAuth.branchId,
    patientId: params.preAuth.patientId,
    action,
    actorUid: params.actorUid,
    actorName: params.actorName,
    actorRole: params.actorRole,
    previousStatus: prev,
    newStatus: params.nextStatus,
    details: `${params.preAuth.preAuthNumber} moved ${prev} -> ${params.nextStatus}${
      nextAuthorized > 0 ? ` (authorized ${formatInsurancePaise(nextAuthorized)})` : ''
    }${params.reason?.trim() ? ` · ${params.reason.trim()}` : ''}.`,
  });

  const updatedPreAuth: InsurancePreAuthRecord = {
    ...params.preAuth,
    status: params.nextStatus,
    authorizedAmountPaise: nextAuthorized,
    ...(params.nextStatus === 'Submitted' && !params.preAuth.submissionDate
      ? { submissionDate: params.nowIso.slice(0, 10) }
      : {}),
    ...(params.authorizationReferenceNumber?.trim()
      ? { authorizationReferenceNumber: params.authorizationReferenceNumber.trim() }
      : {}),
    ...(params.validityStartDate ? { validityStartDate: params.validityStartDate } : {}),
    ...(params.validityEndDate ? { validityEndDate: params.validityEndDate } : {}),
    ...(params.reason?.trim() ? { decisionReason: params.reason.trim() } : {}),
    ...(isFinancialDecision
      ? {
          verifiedByUid: params.actorUid,
          verifiedByName: params.actorName,
          verifiedAt: params.nowIso,
        }
      : {}),
    history: [...params.preAuth.history, audit],
    updatedAt: params.nowIso,
  };

  return { updatedPreAuth, audit };
}

export function addOrRespondInsurerQuery<
  T extends Pick<InsurancePreAuthRecord, 'id' | 'branchId' | 'patientId' | 'queries'> & {
    status: string;
  },
>(params: {
  record: T;
  entityType: 'PreAuth' | 'Claim';
  referenceCode: string;
  mode: 'raise' | 'respond';
  queryId?: string;
  queryReference?: string;
  message: string;
  requestedDocs?: string[];
  responseDocumentIds?: string[];
  actorUid: string;
  actorName: string;
  actorRole: StaffRole | 'Patient';
  nowIso: string;
}): {
  updatedQueries: T['queries'];
  nextStatus: string;
  audit: InsuranceAuditRecord;
} {
  if (params.actorRole === 'Pharmacist') {
    throw new Error('Pharmacist role is not permitted to manage insurer queries.');
  }
  const cleanMsg = params.message.trim();
  if (!cleanMsg) {
    throw new Error('Query or response message cannot be empty.');
  }

  if (params.mode === 'raise') {
    if (params.actorRole === 'Patient') {
      throw new Error('Patients cannot raise insurer queries.');
    }
    const newQuery = {
      id: `qry_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      raisedAt: params.nowIso,
      ...(params.queryReference?.trim() ? { queryReference: params.queryReference.trim() } : {}),
      queryMessage: cleanMsg,
      requestedDocs: (params.requestedDocs || []).filter(Boolean),
      raisedRecordedByUid: params.actorUid,
      raisedRecordedByName: params.actorName,
      raisedRecordedByRole: params.actorRole,
      responseDocumentIds: [],
      status: 'Open' as const,
    };
    const audit = buildInsuranceAuditRecord({
      timestamp: params.nowIso,
      entityType: params.entityType,
      entityId: params.record.id,
      referenceCode: params.referenceCode,
      branchId: params.record.branchId,
      patientId: params.record.patientId,
      action: params.entityType === 'PreAuth' ? 'Pre-Auth Query Raised' : 'Claim Query Raised',
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: params.actorRole,
      previousStatus: params.record.status,
      newStatus: 'Query Raised',
      details: `Insurer query recorded on ${params.referenceCode}.`,
    });
    return {
      updatedQueries: [...params.record.queries, newQuery],
      nextStatus: 'Query Raised',
      audit,
    };
  }

  const targetId =
    params.queryId || params.record.queries.find((q) => q.status === 'Open')?.id;
  if (!targetId) {
    throw new Error('No open insurer query found to respond to.');
  }
  const updatedQueries = params.record.queries.map((q) =>
    q.id === targetId
      ? {
          ...q,
          respondedAt: params.nowIso,
          responseMessage: cleanMsg,
          responseDocumentIds: Array.from(
            new Set([...(q.responseDocumentIds || []), ...(params.responseDocumentIds || [])])
          ),
          respondedByUid: params.actorUid,
          respondedByName: params.actorName,
          respondedByRole: params.actorRole,
          status: 'Responded' as const,
        }
      : q
  );
  const stillHasOpen = updatedQueries.some((q) => q.status === 'Open');
  const nextStatus = stillHasOpen ? 'Query Raised' : 'Under Review';

  const audit = buildInsuranceAuditRecord({
    timestamp: params.nowIso,
    entityType: params.entityType,
    entityId: params.record.id,
    referenceCode: params.referenceCode,
    branchId: params.record.branchId,
    patientId: params.record.patientId,
    action:
      params.entityType === 'PreAuth' ? 'Pre-Auth Query Responded' : 'Claim Query Responded',
    actorUid: params.actorUid,
    actorName: params.actorName,
    actorRole: params.actorRole,
    previousStatus: params.record.status,
    newStatus: nextStatus,
    details: `Query response logged for ${params.referenceCode}.`,
  });

  return { updatedQueries, nextStatus, audit };
}

// ============================================================================
// 4. CASHLESS & REIMBURSEMENT CLAIMS + SETTLEMENT RECONCILIATION
// ============================================================================

export function createInsuranceClaim(params: {
  id: string;
  claimNumber: string;
  claimType: InsuranceClaimType;
  profile: PatientInsuranceProfileRecord;
  provider: InsuranceProviderDirectoryRecord;
  invoice: Invoice;
  preAuth?: InsurancePreAuthRecord | null;
  requestedAmountPaise: number;
  linkedServiceRefs?: string[];
  supportingDocRefs?: InsuranceDocumentLink[];
  submitImmediately?: boolean;
  existingClaims: InsuranceClaimRecord[];
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  nowIso: string;
}): { claim: InsuranceClaimRecord; audit: InsuranceAuditRecord } {
  if (params.actorRole === 'Pharmacist') {
    throw new Error('Pharmacist role cannot create insurance claims.');
  }
  if (params.invoice.status === 'Cancelled') {
    throw new Error('Cannot create an insurance claim for a cancelled invoice.');
  }
  if (params.invoice.patientId !== params.profile.patientId) {
    throw new Error('Selected invoice does not belong to the selected insurance profile patient.');
  }
  if (
    !params.provider.supportedClaimTypes.includes(params.claimType)
  ) {
    throw new Error(
      `Provider "${params.provider.name}" is not configured for ${params.claimType} claims.`
    );
  }
  if (
    params.profile.verificationStatus === 'Rejected' ||
    isInsuranceProfileExpired(params.profile, params.nowIso.slice(0, 10))
  ) {
    throw new Error('Cannot initiate a claim on a rejected or expired insurance profile.');
  }

  const activeExisting = params.existingClaims.find(
    (c) =>
      c.invoiceId === params.invoice.id &&
      c.status !== 'Rejected' &&
      c.status !== 'Cancelled'
  );
  if (activeExisting) {
    throw new Error(
      `Invoice ${params.invoice.invoiceNumber} already has an active insurance claim (${activeExisting.claimNumber}).`
    );
  }

  const invoiceGrandTotalPaise = toPaise(params.invoice.grandTotal);
  const requestedPaise = Math.round(params.requestedAmountPaise);
  if (!Number.isFinite(requestedPaise) || requestedPaise <= 0) {
    throw new Error('Requested claim amount must be greater than zero.');
  }
  if (requestedPaise > invoiceGrandTotalPaise) {
    throw new Error(
      `Requested claim amount (${formatInsurancePaise(requestedPaise)}) cannot exceed invoice total (${formatInsurancePaise(invoiceGrandTotalPaise)}).`
    );
  }
  if (params.submitImmediately && params.profile.verificationStatus !== 'Verified') {
    throw new Error('Patient insurance profile must be clinic-verified before claim submission.');
  }
  if (
    params.claimType === 'Cashless' &&
    params.submitImmediately &&
    params.preAuth &&
    params.preAuth.status !== 'Approved' &&
    params.preAuth.status !== 'Partially Approved'
  ) {
    throw new Error('Linked pre-authorization for a cashless claim submission must be Approved or Partially Approved.');
  }

  const initialStatus: InsuranceClaimStatus = params.submitImmediately ? 'Submitted' : 'Draft';
  const branchId = params.profile.branchId || params.invoice.branchId || 'branch-main';
  const audit = buildInsuranceAuditRecord({
    timestamp: params.nowIso,
    entityType: 'Claim',
    entityId: params.id,
    referenceCode: params.claimNumber,
    branchId,
    patientId: params.profile.patientId,
    action: params.submitImmediately ? 'Claim Submitted' : 'Claim Draft Created',
    actorUid: params.actorUid,
    actorName: params.actorName,
    actorRole: params.actorRole,
    newStatus: initialStatus,
    details: `${params.claimType} claim ${params.claimNumber} linked to invoice ${params.invoice.invoiceNumber} (${formatInsurancePaise(requestedPaise)}).`,
  });

  const claim: InsuranceClaimRecord = {
    id: params.id,
    claimNumber: params.claimNumber,
    claimType: params.claimType,
    patientId: params.profile.patientId,
    ...(params.profile.patientUid ? { patientUid: params.profile.patientUid } : {}),
    patientCode: params.profile.patientCode,
    patientName: params.profile.patientName,
    branchId,
    insuranceProfileId: params.profile.id,
    profileCode: params.profile.profileCode,
    providerId: params.provider.id,
    providerName: params.provider.name,
    ...(params.profile.tpaName ? { tpaName: params.profile.tpaName } : {}),
    ...(params.preAuth?.id ? { preAuthId: params.preAuth.id } : {}),
    ...(params.preAuth?.preAuthNumber ? { preAuthNumber: params.preAuth.preAuthNumber } : {}),
    invoiceId: params.invoice.id,
    invoiceNumber: params.invoice.invoiceNumber,
    linkedServiceRefs: params.linkedServiceRefs || [],
    invoiceGrandTotalPaise,
    requestedAmountPaise: requestedPaise,
    submittedAmountPaise: params.submitImmediately ? requestedPaise : 0,
    approvedAmountPaise: 0,
    deductedAmountPaise: 0,
    settledAmountPaise: 0,
    patientPayablePaise: invoiceGrandTotalPaise,
    status: initialStatus,
    statusHistory: [
      {
        id: `chst_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: params.nowIso,
        newStatus: initialStatus,
        action: params.submitImmediately ? 'Created & Submitted Claim' : 'Created Claim Draft',
        actorUid: params.actorUid,
        actorName: params.actorName,
        actorRole: params.actorRole,
        notes: `Linked to finalized invoice ${params.invoice.invoiceNumber}.`,
      },
    ],
    queries: [],
    appeals: [],
    supportingDocRefs: params.supportingDocRefs || [],
    ...(params.submitImmediately
      ? {
          submittedDate: params.nowIso.slice(0, 10),
          submittedByUid: params.actorUid,
          submittedByName: params.actorName,
        }
      : {}),
    settlementReconciled: false,
    coverageDecisionNotice: INSURANCE_DECISION_DISCLOSURE,
    createdByUid: params.actorUid,
    createdByName: params.actorName,
    createdByRole: params.actorRole,
    createdAt: params.nowIso,
    updatedAt: params.nowIso,
  };

  return { claim, audit };
}

export function submitExistingInsuranceClaim(params: {
  claim: InsuranceClaimRecord;
  profile: PatientInsuranceProfileRecord;
  submittedAmountPaise?: number;
  claimReferenceNumber?: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  nowIso: string;
}): { updatedClaim: InsuranceClaimRecord; audit: InsuranceAuditRecord } {
  if (params.actorRole === 'Pharmacist') {
    throw new Error('Pharmacist role cannot submit claims.');
  }
  if (params.claim.status !== 'Draft' && params.claim.status !== 'Ready for Submission') {
    throw new Error(`Claim ${params.claim.claimNumber} is already in "${params.claim.status}" status.`);
  }
  if (params.profile.verificationStatus !== 'Verified') {
    throw new Error('Patient insurance profile must be Verified before submitting the claim.');
  }
  if (isInsuranceProfileExpired(params.profile, params.nowIso.slice(0, 10))) {
    throw new Error('Cannot submit a claim using an expired insurance policy.');
  }

  const submittedPaise = Math.round(
    params.submittedAmountPaise ?? params.claim.requestedAmountPaise
  );
  if (submittedPaise <= 0 || submittedPaise > params.claim.invoiceGrandTotalPaise) {
    throw new Error('Submitted amount must be positive and within invoice grand total.');
  }

  const audit = buildInsuranceAuditRecord({
    timestamp: params.nowIso,
    entityType: 'Claim',
    entityId: params.claim.id,
    referenceCode: params.claim.claimNumber,
    branchId: params.claim.branchId,
    patientId: params.claim.patientId,
    action: 'Claim Submitted',
    actorUid: params.actorUid,
    actorName: params.actorName,
    actorRole: params.actorRole,
    previousStatus: params.claim.status,
    newStatus: 'Submitted',
    details: `Claim ${params.claim.claimNumber} submitted for ${formatInsurancePaise(submittedPaise)}.`,
  });

  const updatedClaim: InsuranceClaimRecord = {
    ...params.claim,
    status: 'Submitted',
    submittedAmountPaise: submittedPaise,
    submittedDate: params.nowIso.slice(0, 10),
    submittedByUid: params.actorUid,
    submittedByName: params.actorName,
    ...(params.claimReferenceNumber?.trim()
      ? { claimReferenceNumber: params.claimReferenceNumber.trim() }
      : {}),
    statusHistory: [
      ...params.claim.statusHistory,
      {
        id: `chst_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: params.nowIso,
        previousStatus: params.claim.status,
        newStatus: 'Submitted',
        action: 'Submitted Claim to Insurer / TPA',
        actorUid: params.actorUid,
        actorName: params.actorName,
        actorRole: params.actorRole,
      },
    ],
    updatedAt: params.nowIso,
  };

  return { updatedClaim, audit };
}

export function recordClaimInsurerDecision(params: {
  claim: InsuranceClaimRecord;
  decision: 'Under Review' | 'Approved' | 'Partially Approved' | 'Rejected';
  approvedAmountPaise?: number;
  deductionReason?: string;
  rejectionReason?: string;
  claimReferenceNumber?: string;
  appealAllowedUntil?: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  nowIso: string;
}): { updatedClaim: InsuranceClaimRecord; audit: InsuranceAuditRecord } {
  if (params.actorRole !== 'Admin' && params.actorRole !== 'Accountant') {
    throw new Error('Only Admin or Accountant may record insurer claim approval or rejection decisions.');
  }
  const prev = params.claim.status;
  if (prev === 'Settled' || prev === 'Closed' || prev === 'Cancelled') {
    throw new Error(`Claim ${params.claim.claimNumber} is already ${prev}.`);
  }

  let nextApproved = params.claim.approvedAmountPaise;
  let nextDeducted = params.claim.deductedAmountPaise;
  let nextPatientPayable = params.claim.patientPayablePaise;

  const baseSubmitted =
    params.claim.submittedAmountPaise > 0
      ? params.claim.submittedAmountPaise
      : params.claim.requestedAmountPaise;

  if (params.decision === 'Approved' || params.decision === 'Partially Approved') {
    const approved = Math.round(params.approvedAmountPaise ?? 0);
    if (!Number.isFinite(approved) || approved <= 0 || approved > baseSubmitted) {
      throw new Error(
        `Approved claim amount must be positive and cannot exceed submitted amount (${formatInsurancePaise(baseSubmitted)}).`
      );
    }
    if (params.decision === 'Partially Approved' && !params.deductionReason?.trim()) {
      throw new Error('Deduction reason is mandatory for partially approved claims.');
    }
    nextApproved = approved;
    nextDeducted = Math.max(0, baseSubmitted - approved);
    nextPatientPayable = Math.max(0, params.claim.invoiceGrandTotalPaise - approved);
  } else if (params.decision === 'Rejected') {
    if (!params.rejectionReason?.trim()) {
      throw new Error('Rejection reason is mandatory when recording a rejected claim.');
    }
    nextApproved = 0;
    nextDeducted = baseSubmitted;
    nextPatientPayable = params.claim.invoiceGrandTotalPaise;
  }

  const audit = buildInsuranceAuditRecord({
    timestamp: params.nowIso,
    entityType: 'Claim',
    entityId: params.claim.id,
    referenceCode: params.claim.claimNumber,
    branchId: params.claim.branchId,
    patientId: params.claim.patientId,
    action: 'Claim Decision Recorded',
    actorUid: params.actorUid,
    actorName: params.actorName,
    actorRole: params.actorRole,
    previousStatus: prev,
    newStatus: params.decision,
    details: `Claim ${params.claim.claimNumber} decision ${prev} -> ${params.decision}${
      nextApproved > 0 ? ` (approved ${formatInsurancePaise(nextApproved)}; cash NOT settled yet)` : ''
    }.`,
  });

  // CRITICAL: Recording insurer approval NEVER marks settledAmountPaise or settlementReconciled!
  const updatedClaim: InsuranceClaimRecord = {
    ...params.claim,
    status: params.decision,
    approvedAmountPaise: nextApproved,
    deductedAmountPaise: nextDeducted,
    patientPayablePaise: nextPatientPayable,
    ...(params.deductionReason?.trim() ? { deductionReason: params.deductionReason.trim() } : {}),
    ...(params.rejectionReason?.trim() ? { rejectionReason: params.rejectionReason.trim() } : {}),
    ...(params.claimReferenceNumber?.trim()
      ? { claimReferenceNumber: params.claimReferenceNumber.trim() }
      : {}),
    ...(params.appealAllowedUntil ? { appealAllowedUntil: params.appealAllowedUntil } : {}),
    statusHistory: [
      ...params.claim.statusHistory,
      {
        id: `chst_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: params.nowIso,
        previousStatus: prev,
        newStatus: params.decision,
        action: `Recorded Insurer Decision (${params.decision})`,
        actorUid: params.actorUid,
        actorName: params.actorName,
        actorRole: params.actorRole,
        notes: params.deductionReason?.trim() || params.rejectionReason?.trim() || undefined,
      },
    ],
    updatedAt: params.nowIso,
  };

  return { updatedClaim, audit };
}

export function appealOrResubmitClaim(params: {
  claim: InsuranceClaimRecord;
  reason: string;
  resubmittedAmountPaise?: number;
  additionalDocumentIds?: string[];
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  nowIso: string;
}): { updatedClaim: InsuranceClaimRecord; audit: InsuranceAuditRecord } {
  if (params.actorRole === 'Pharmacist') {
    throw new Error('Pharmacist role cannot appeal or resubmit claims.');
  }
  if (params.claim.status !== 'Rejected' && params.claim.status !== 'Partially Approved') {
    throw new Error('Only Rejected or Partially Approved claims can be appealed or resubmitted.');
  }
  const cleanReason = params.reason.trim();
  if (!cleanReason) {
    throw new Error('Appeal / resubmission justification reason is required.');
  }
  const resubmitted = Math.round(
    params.resubmittedAmountPaise ?? params.claim.requestedAmountPaise
  );
  if (resubmitted <= 0 || resubmitted > params.claim.invoiceGrandTotalPaise) {
    throw new Error('Resubmitted claim amount must be positive and within the invoice total.');
  }

  const appealEntry = {
    id: `apl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    appealNumber: params.claim.appeals.length + 1,
    submittedAt: params.nowIso,
    submittedByUid: params.actorUid,
    submittedByName: params.actorName,
    submittedByRole: params.actorRole,
    reason: cleanReason,
    additionalDocumentIds: params.additionalDocumentIds || [],
    resubmittedAmountPaise: resubmitted,
    outcome: 'Pending' as const,
  };

  const audit = buildInsuranceAuditRecord({
    timestamp: params.nowIso,
    entityType: 'Claim',
    entityId: params.claim.id,
    referenceCode: params.claim.claimNumber,
    branchId: params.claim.branchId,
    patientId: params.claim.patientId,
    action: 'Claim Appealed / Resubmitted',
    actorUid: params.actorUid,
    actorName: params.actorName,
    actorRole: params.actorRole,
    previousStatus: params.claim.status,
    newStatus: 'Appealed',
    details: `Appeal #${appealEntry.appealNumber} logged for ${params.claim.claimNumber} (${formatInsurancePaise(resubmitted)}).`,
  });

  const updatedClaim: InsuranceClaimRecord = {
    ...params.claim,
    status: 'Appealed',
    appeals: [...params.claim.appeals, appealEntry],
    statusHistory: [
      ...params.claim.statusHistory,
      {
        id: `chst_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: params.nowIso,
        previousStatus: params.claim.status,
        newStatus: 'Appealed',
        action: `Appeal #${appealEntry.appealNumber} Submitted`,
        actorUid: params.actorUid,
        actorName: params.actorName,
        actorRole: params.actorRole,
        notes: cleanReason,
      },
    ],
    updatedAt: params.nowIso,
  };

  return { updatedClaim, audit };
}

export function recordAndReconcileClaimSettlement(params: {
  settlementId: string;
  settlementCode: string;
  claim: InsuranceClaimRecord;
  existingSettlements: InsuranceSettlementRecord[];
  settlementReference: string;
  settlementDate: string;
  settlementAmountPaise: number;
  tdsOrAdjustmentPaise?: number;
  settlementMode: InsuranceSettlementMode;
  confirmationDocId?: string;
  notes?: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  nowIso: string;
}): {
  settlement: InsuranceSettlementRecord;
  updatedClaim: InsuranceClaimRecord;
  audit: InsuranceAuditRecord;
} {
  if (params.actorRole !== 'Accountant' && params.actorRole !== 'Admin') {
    throw new Error('Only Accountant or Admin roles may record and reconcile insurer settlements.');
  }
  const allowedStatuses: InsuranceClaimStatus[] = [
    'Approved',
    'Partially Approved',
    'Partially Settled',
    'Appealed',
  ];
  if (!allowedStatuses.includes(params.claim.status)) {
    throw new Error(
      `Claim ${params.claim.claimNumber} must be Approved, Partially Approved, or Partially Settled before settlement reconciliation (current: ${params.claim.status}).`
    );
  }
  const cleanRef = params.settlementReference.trim();
  if (!cleanRef) {
    throw new Error('Settlement / UTR remittance reference number is required.');
  }
  if (!params.settlementDate) {
    throw new Error('Settlement date is required.');
  }

  const duplicateRef = params.existingSettlements.find(
    (s) =>
      s.claimId === params.claim.id &&
      s.settlementReference.trim().toLowerCase() === cleanRef.toLowerCase()
  );
  if (duplicateRef) {
    throw new Error(
      `Duplicate settlement blocked: reference "${cleanRef}" was already reconciled for claim ${params.claim.claimNumber}.`
    );
  }

  const settlePaise = Math.round(params.settlementAmountPaise);
  const tdsPaise = Math.max(0, Math.round(params.tdsOrAdjustmentPaise ?? 0));
  if (!Number.isFinite(settlePaise) || settlePaise <= 0) {
    throw new Error('Settlement amount must be positive.');
  }
  if (tdsPaise > settlePaise) {
    throw new Error('TDS / bank adjustment cannot exceed gross settlement amount.');
  }

  const totalSettledSoFar = params.claim.settledAmountPaise;
  const remainingApproved = Math.max(0, params.claim.approvedAmountPaise - totalSettledSoFar);
  if (settlePaise > remainingApproved) {
    throw new Error(
      `Over-settlement blocked: attempted ${formatInsurancePaise(settlePaise)}, but only ${formatInsurancePaise(remainingApproved)} remains unsettled on approved claim ${params.claim.claimNumber}.`
    );
  }

  const newTotalSettled = totalSettledSoFar + settlePaise;
  const fullySettled = newTotalSettled >= params.claim.approvedAmountPaise;
  const nextClaimStatus: InsuranceClaimStatus = fullySettled ? 'Settled' : 'Partially Settled';
  const netReceivedPaise = settlePaise - tdsPaise;

  const settlement: InsuranceSettlementRecord = {
    id: params.settlementId,
    settlementCode: params.settlementCode,
    claimId: params.claim.id,
    claimNumber: params.claim.claimNumber,
    invoiceId: params.claim.invoiceId,
    invoiceNumber: params.claim.invoiceNumber,
    patientId: params.claim.patientId,
    patientCode: params.claim.patientCode,
    patientName: params.claim.patientName,
    branchId: params.claim.branchId,
    providerId: params.claim.providerId,
    providerName: params.claim.providerName,
    ...(params.claim.tpaName ? { tpaName: params.claim.tpaName } : {}),
    settlementReference: cleanRef,
    settlementDate: params.settlementDate,
    settlementAmountPaise: settlePaise,
    deductionAmountPaise: params.claim.deductedAmountPaise,
    tdsOrAdjustmentPaise: tdsPaise,
    netReceivedPaise,
    settlementMode: params.settlementMode,
    ...(params.confirmationDocId ? { confirmationDocId: params.confirmationDocId } : {}),
    reconciliationStatus: 'Reconciled',
    reconciledByUid: params.actorUid,
    reconciledByName: params.actorName,
    reconciledByRole: params.actorRole,
    reconciledAt: params.nowIso,
    ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
    createdAt: params.nowIso,
    updatedAt: params.nowIso,
  };

  const audit = buildInsuranceAuditRecord({
    timestamp: params.nowIso,
    entityType: 'Settlement',
    entityId: params.settlementId,
    referenceCode: `${params.claim.claimNumber} / ${params.settlementCode}`,
    branchId: params.claim.branchId,
    patientId: params.claim.patientId,
    action: 'Claim Settlement Reconciled',
    actorUid: params.actorUid,
    actorName: params.actorName,
    actorRole: params.actorRole,
    previousStatus: params.claim.status,
    newStatus: nextClaimStatus,
    details: `Reconciled insurer settlement ${params.settlementCode} (${formatInsurancePaise(settlePaise)}, net ${formatInsurancePaise(netReceivedPaise)}) for ${params.claim.claimNumber}.`,
  });

  const updatedClaim: InsuranceClaimRecord = {
    ...params.claim,
    status: nextClaimStatus,
    settledAmountPaise: newTotalSettled,
    settlementReference: cleanRef,
    settlementDate: params.settlementDate,
    settlementReconciled: fullySettled,
    reconciledByUid: params.actorUid,
    reconciledByName: params.actorName,
    reconciledAt: params.nowIso,
    patientPayablePaise: Math.max(0, params.claim.invoiceGrandTotalPaise - newTotalSettled),
    statusHistory: [
      ...params.claim.statusHistory,
      {
        id: `chst_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: params.nowIso,
        previousStatus: params.claim.status,
        newStatus: nextClaimStatus,
        action: `Settlement Reconciled (${params.settlementCode})`,
        actorUid: params.actorUid,
        actorName: params.actorName,
        actorRole: params.actorRole,
        notes: `${formatInsurancePaise(settlePaise)} via ${params.settlementMode}`,
      },
    ],
    updatedAt: params.nowIso,
  };

  return { settlement, updatedClaim, audit };
}

export function computeClaimFinancialBreakdown(
  claim: InsuranceClaimRecord,
  settlements: InsuranceSettlementRecord[] = []
): {
  invoiceGrandTotalPaise: number;
  requestedPaise: number;
  submittedPaise: number;
  approvedPaise: number;
  deductedPaise: number;
  settledPaise: number;
  pendingSettlementPaise: number;
  patientPayableAfterApprovedPaise: number;
  patientPayableAfterSettledPaise: number;
} {
  const claimSettlements = settlements.filter((s) => s.claimId === claim.id);
  const settledFromRecords = claimSettlements.reduce(
    (sum, s) => sum + Math.round(s.settlementAmountPaise || 0),
    0
  );
  const settledPaise = Math.max(claim.settledAmountPaise || 0, settledFromRecords);
  const approvedPaise = Math.max(0, claim.approvedAmountPaise || 0);
  const pendingSettlementPaise = Math.max(0, approvedPaise - settledPaise);
  const patientPayableAfterApprovedPaise = Math.max(
    0,
    claim.invoiceGrandTotalPaise - approvedPaise
  );
  const patientPayableAfterSettledPaise = Math.max(
    0,
    claim.invoiceGrandTotalPaise - settledPaise
  );

  return {
    invoiceGrandTotalPaise: claim.invoiceGrandTotalPaise,
    requestedPaise: claim.requestedAmountPaise,
    submittedPaise: claim.submittedAmountPaise,
    approvedPaise,
    deductedPaise: claim.deductedAmountPaise,
    settledPaise,
    pendingSettlementPaise,
    patientPayableAfterApprovedPaise,
    patientPayableAfterSettledPaise,
  };
}

// ============================================================================
// 5. DASHBOARD ANALYTICS & ZERO-PII CSV EXPORTS
// ============================================================================

export function computeInsuranceAnalyticsSummary(params: {
  providers: InsuranceProviderDirectoryRecord[];
  profiles: PatientInsuranceProfileRecord[];
  preAuths: InsurancePreAuthRecord[];
  claims: InsuranceClaimRecord[];
  settlements: InsuranceSettlementRecord[];
  todayIso: string;
  branchId?: string;
}): InsuranceAnalyticsSummary {
  const filterBranch = params.branchId && params.branchId !== 'ALL' ? params.branchId : null;

  const providers = filterBranch
    ? params.providers.filter((p) => isProviderAvailableForBranch(p, filterBranch))
    : params.providers;
  const profiles = filterBranch
    ? params.profiles.filter((p) => p.branchId === filterBranch)
    : params.profiles;
  const preAuths = filterBranch
    ? params.preAuths.filter((p) => p.branchId === filterBranch)
    : params.preAuths;
  const claims = filterBranch
    ? params.claims.filter((c) => c.branchId === filterBranch)
    : params.claims;

  const preAuthStatusCounts: Record<InsurancePreAuthStatus, number> = {
    Draft: 0,
    Submitted: 0,
    'Under Review': 0,
    'Query Raised': 0,
    Approved: 0,
    'Partially Approved': 0,
    Rejected: 0,
    Expired: 0,
    Cancelled: 0,
  };
  for (const pa of preAuths) {
    preAuthStatusCounts[pa.status] = (preAuthStatusCounts[pa.status] || 0) + 1;
  }

  let pendingProfileVerifications = 0;
  let verifiedProfiles = 0;
  let expiringProfilesCount = 0;
  let expiredProfilesCount = 0;

  for (const p of profiles) {
    if (p.verificationStatus === 'Submitted' || p.verificationStatus === 'Under Review') {
      pendingProfileVerifications += 1;
    }
    if (p.verificationStatus === 'Verified' && !isInsuranceProfileExpired(p, params.todayIso)) {
      verifiedProfiles += 1;
    }
    if (isInsuranceProfileExpired(p, params.todayIso)) {
      expiredProfilesCount += 1;
    } else if (isInsuranceProfileExpiringSoon(p, params.todayIso, 30)) {
      expiringProfilesCount += 1;
    }
  }

  const branchMap = new Map<
    string,
    {
      branchId: string;
      claimsCount: number;
      requestedPaise: number;
      approvedPaise: number;
      settledPaise: number;
      patientPayablePaise: number;
    }
  >();
  const providerMap = new Map<
    string,
    {
      providerId: string;
      providerName: string;
      claimsCount: number;
      approvedPaise: number;
      settledPaise: number;
      rejectedCount: number;
    }
  >();

  let claimsPendingSubmissionOrReview = 0;
  let openInsurerQueriesCount = 0;
  let rejectedOrAppealedClaimsCount = 0;
  let totalRequestedPaise = 0;
  let totalSubmittedPaise = 0;
  let totalApprovedPaise = 0;
  let totalDeductedPaise = 0;
  let totalSettledPaise = 0;
  let totalPendingSettlementReceivablePaise = 0;
  let totalPatientPayablePaise = 0;

  for (const pa of preAuths) {
    openInsurerQueriesCount += pa.queries.filter((q) => q.status === 'Open').length;
  }

  // Track unique claim IDs to guarantee zero double counting
  const seenClaimIds = new Set<string>();
  for (const c of claims) {
    if (seenClaimIds.has(c.id)) continue;
    seenClaimIds.add(c.id);

    openInsurerQueriesCount += c.queries.filter((q) => q.status === 'Open').length;
    if (
      c.status === 'Draft' ||
      c.status === 'Ready for Submission' ||
      c.status === 'Submitted' ||
      c.status === 'Under Review' ||
      c.status === 'Query Raised'
    ) {
      claimsPendingSubmissionOrReview += 1;
    }
    if (c.status === 'Rejected' || c.status === 'Appealed') {
      rejectedOrAppealedClaimsCount += 1;
    }

    const fin = computeClaimFinancialBreakdown(c, params.settlements);
    if (c.status !== 'Cancelled') {
      totalRequestedPaise += fin.requestedPaise;
      totalSubmittedPaise += fin.submittedPaise;
      totalApprovedPaise += fin.approvedPaise;
      totalDeductedPaise += fin.deductedPaise;
      totalSettledPaise += fin.settledPaise;
      totalPendingSettlementReceivablePaise += fin.pendingSettlementPaise;
      totalPatientPayablePaise += fin.patientPayableAfterApprovedPaise;
    }

    const bKey = c.branchId || 'branch-main';
    const bRow = branchMap.get(bKey) || {
      branchId: bKey,
      claimsCount: 0,
      requestedPaise: 0,
      approvedPaise: 0,
      settledPaise: 0,
      patientPayablePaise: 0,
    };
    bRow.claimsCount += 1;
    if (c.status !== 'Cancelled') {
      bRow.requestedPaise += fin.requestedPaise;
      bRow.approvedPaise += fin.approvedPaise;
      bRow.settledPaise += fin.settledPaise;
      bRow.patientPayablePaise += fin.patientPayableAfterApprovedPaise;
    }
    branchMap.set(bKey, bRow);

    const pRow = providerMap.get(c.providerId) || {
      providerId: c.providerId,
      providerName: c.providerName,
      claimsCount: 0,
      approvedPaise: 0,
      settledPaise: 0,
      rejectedCount: 0,
    };
    pRow.claimsCount += 1;
    if (c.status !== 'Cancelled') {
      pRow.approvedPaise += fin.approvedPaise;
      pRow.settledPaise += fin.settledPaise;
    }
    if (c.status === 'Rejected') pRow.rejectedCount += 1;
    providerMap.set(c.providerId, pRow);
  }

  return {
    totalProviders: providers.length,
    activeProviders: providers.filter((p) => p.status === 'Active').length,
    totalProfiles: profiles.length,
    pendingProfileVerifications,
    verifiedProfiles,
    expiringProfilesCount,
    expiredProfilesCount,
    totalPreAuths: preAuths.length,
    preAuthStatusCounts,
    totalClaims: seenClaimIds.size,
    claimsPendingSubmissionOrReview,
    openInsurerQueriesCount,
    rejectedOrAppealedClaimsCount,
    totalRequestedPaise,
    totalSubmittedPaise,
    totalApprovedPaise,
    totalDeductedPaise,
    totalSettledPaise,
    totalPendingSettlementReceivablePaise,
    totalPatientPayablePaise,
    branchBreakdown: Array.from(branchMap.values()),
    providerBreakdown: Array.from(providerMap.values()),
  };
}

export function buildZeroPiiInsuranceClaimsCsv(
  claims: InsuranceClaimRecord[],
  settlements: InsuranceSettlementRecord[] = []
): string {
  const escapeCell = (val: unknown): string => {
    const str = String(val ?? '');
    if (/[,"\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headers = [
    'ClaimNumber',
    'ClaimType',
    'BranchId',
    'ProviderName',
    'TpaName',
    'InvoiceNumber',
    'Status',
    'InvoiceTotalINR',
    'RequestedINR',
    'SubmittedINR',
    'ApprovedINR',
    'DeductedINR',
    'SettledINR',
    'PendingSettlementINR',
    'EstimatedPatientPayableINR',
    'SubmittedDate',
    'SettlementDate',
    'SettlementReconciled',
  ];

  const rows = claims.map((c) => {
    const fin = computeClaimFinancialBreakdown(c, settlements);
    return [
      c.claimNumber,
      c.claimType,
      c.branchId,
      c.providerName,
      c.tpaName || '-',
      c.invoiceNumber,
      c.status,
      fromPaise(fin.invoiceGrandTotalPaise).toFixed(2),
      fromPaise(fin.requestedPaise).toFixed(2),
      fromPaise(fin.submittedPaise).toFixed(2),
      fromPaise(fin.approvedPaise).toFixed(2),
      fromPaise(fin.deductedPaise).toFixed(2),
      fromPaise(fin.settledPaise).toFixed(2),
      fromPaise(fin.pendingSettlementPaise).toFixed(2),
      fromPaise(fin.patientPayableAfterApprovedPaise).toFixed(2),
      c.submittedDate || '-',
      c.settlementDate || '-',
      c.settlementReconciled ? 'Yes' : 'No',
    ]
      .map(escapeCell)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

export function canLinkInsuranceDocumentCategory(category: DocumentCategory): boolean {
  return (
    category === 'Insurance Policy Document' ||
    category === 'Insurance Member Card' ||
    category === 'Pre-Authorization Document' ||
    category === 'Insurance Claim Form' ||
    category === 'Supporting Invoice / Clinical Report' ||
    category === 'Insurer Query Document' ||
    category === 'Insurance Settlement Confirmation' ||
    category === 'Consent Form' ||
    category === 'Laboratory Report' ||
    category === 'Diagnostic Report'
  );
}
