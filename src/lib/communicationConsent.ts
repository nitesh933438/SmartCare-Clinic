import {
  AppNotification,
  CommunicationDeliveryStatus,
  CommunicationHistoryCategory,
  CommunicationHistoryRecord,
  CommunicationMetadataCorrection,
  ConsentChannel,
  ConsentPurpose,
  ConsentStatus,
  NotificationType,
  PatientCommunicationPreferences,
  PatientConsentHistoryEntry,
  PatientConsentRecord,
  PrivacyPreferenceUpdateSource,
  StaffRole,
} from '../types/clinic';
import { sanitizeNotificationText } from './notifications';

export const CONSENT_PURPOSE_CATALOG: Array<{
  purpose: ConsentPurpose;
  title: string;
  description: string;
  defaultChannel: ConsentChannel;
}> = [
  {
    purpose: 'appointment_followup_reminders',
    title: 'Appointment & Follow-up Reminders',
    description:
      'Receive optional in-app reminders for upcoming appointments and doctor-recommended follow-up dates.',
    defaultChannel: 'In-App Portal',
  },
  {
    purpose: 'prescription_billing_notices',
    title: 'Prescription & Billing Updates',
    description:
      'Receive optional in-app alerts when approved prescriptions are ready or when invoices and receipts are updated.',
    defaultChannel: 'In-App Portal',
  },
  {
    purpose: 'general_clinic_announcements',
    title: 'General Clinic Announcements & Health Camps',
    description:
      'Receive optional clinic holiday notices, wellness camps, and non-urgent clinic announcements. Separate from clinical care.',
    defaultChannel: 'In-App Portal',
  },
  {
    purpose: 'community_outreach_events',
    title: 'Community Outreach & Health Education Events',
    description:
      'Receive optional invitations and registration updates for clinic community health awareness events and patient education workshops. Strictly separate from clinical care reminders.',
    defaultChannel: 'In-App Portal',
  },
  {
    purpose: 'promotional_outreach',
    title: 'Optional Promotional & Clinic Programme Updates',
    description:
      'Receive optional non-clinical clinic outreach updates and patient appreciation programme notices. Withdrawing this consent never affects appointments, prescriptions, or clinical care.',
    defaultChannel: 'In-App Portal',
  },
  {
    purpose: 'satisfaction_survey_invitations',
    title: 'Patient Satisfaction Survey Invitations',
    description:
      'Receive optional post-visit satisfaction survey invitations to help improve clinic services. Participation is always voluntary.',
    defaultChannel: 'In-App Portal',
  },
  {
    purpose: 'recall_outreach_calls',
    title: 'Clinic Front-Desk Recall Outreach',
    description:
      'Allow clinic reception or care team to contact you by phone regarding unbooked doctor-recommended follow-ups.',
    defaultChannel: 'Phone Outreach',
  },
  {
    purpose: 'patient_portal_access',
    title: 'Patient Portal Digital Record Access',
    description:
      'Explicit patient consent to access verified appointments, approved prescriptions, lab reports, and billing summaries in the portal.',
    defaultChannel: 'In-App Portal',
  },
  {
    purpose: 'telemedicine_participation',
    title: 'Telemedicine & Virtual Consultation Participation',
    description:
      'Explicit consent to participate in scheduled virtual consultations and digital care check-ins when booked.',
    defaultChannel: 'In-App Portal',
  },
  {
    purpose: 'external_record_sharing',
    title: 'External Specialist & Provider Record Sharing',
    description:
      'Optional consent allowing authorized clinic staff to share clinical summaries with designated external specialists or facilities.',
    defaultChannel: 'In-Person Desk',
  },
  {
    purpose: 'medical_document_sharing',
    title: 'Medical Document & Certificate Digital Sharing',
    description:
      'Explicit consent for controlled digital release or portal download of approved certificates and clinical documents.',
    defaultChannel: 'In-App Portal',
  },
];

export const VALID_CONSENT_PURPOSES: ConsentPurpose[] = CONSENT_PURPOSE_CATALOG.map(
  (c) => c.purpose
);

export const VALID_CONSENT_CHANNELS: ConsentChannel[] = [
  'In-App Portal',
  'Phone Outreach',
  'In-Person Desk',
];

export const COMMUNICATION_VIEW_ROLES: StaffRole[] = [
  'Admin',
  'Doctor',
  'Receptionist',
  'Accountant',
];

export const ANNOUNCEMENT_CREATOR_ROLES: StaffRole[] = ['Admin', 'Receptionist'];

export function canRoleViewCommunicationHistory(role?: StaffRole | null): boolean {
  if (!role) return false;
  return COMMUNICATION_VIEW_ROLES.includes(role);
}

export function canRoleViewConsentStatus(role?: StaffRole | null): boolean {
  if (!role) return false;
  return role === 'Admin' || role === 'Doctor' || role === 'Receptionist';
}

export function canRoleManageAnnouncements(role?: StaffRole | null): boolean {
  if (!role) return false;
  return ANNOUNCEMENT_CREATOR_ROLES.includes(role);
}

export function canRoleCorrectCommunicationMetadata(role?: StaffRole | null): boolean {
  return role === 'Admin';
}

export function createDefaultPatientCommunicationPreferences(params: {
  patientUid: string;
  patientDocId?: string;
  patientCode?: string;
  nowIso?: string;
}): PatientCommunicationPreferences {
  const nowIso = params.nowIso || new Date().toISOString();
  return {
    patientUid: params.patientUid,
    ...(params.patientDocId ? { patientDocId: params.patientDocId } : {}),
    ...(params.patientCode ? { patientCode: params.patientCode } : {}),
    appointmentReminders: true,
    followUpReminders: true,
    prescriptionReady: true,
    billingAndPayment: true,
    // Optional announcements & outreach must NEVER be preselected by default
    generalAnnouncements: false,
    communityOutreachUpdates: false,
    promotionalOutreach: false,
    surveyInvitations: false,
    outreachPreferredChannel: 'In-App Portal',
    // Essential account-security alerts cannot be disabled
    accountSecurity: true,
    updatedAt: nowIso,
    updatedByUid: params.patientUid,
    updatedByRole: 'Patient',
  };
}

export function normalizePatientCommunicationPreferences(
  raw: Partial<PatientCommunicationPreferences> | null | undefined,
  patientUid: string,
  patientDocId?: string,
  patientCode?: string
): PatientCommunicationPreferences {
  const defaults = createDefaultPatientCommunicationPreferences({
    patientUid,
    patientDocId: raw?.patientDocId || patientDocId,
    patientCode: raw?.patientCode || patientCode,
  });
  if (!raw) return defaults;

  return {
    ...defaults,
    ...raw,
    patientUid,
    ...(raw.patientDocId || patientDocId
      ? { patientDocId: raw.patientDocId || patientDocId }
      : {}),
    ...(raw.patientCode || patientCode
      ? { patientCode: raw.patientCode || patientCode }
      : {}),
    appointmentReminders:
      typeof raw.appointmentReminders === 'boolean'
        ? raw.appointmentReminders
        : defaults.appointmentReminders,
    followUpReminders:
      typeof raw.followUpReminders === 'boolean'
        ? raw.followUpReminders
        : defaults.followUpReminders,
    prescriptionReady:
      typeof raw.prescriptionReady === 'boolean'
        ? raw.prescriptionReady
        : defaults.prescriptionReady,
    billingAndPayment:
      typeof raw.billingAndPayment === 'boolean'
        ? raw.billingAndPayment
        : defaults.billingAndPayment,
    generalAnnouncements:
      typeof raw.generalAnnouncements === 'boolean' ? raw.generalAnnouncements : false,
    communityOutreachUpdates:
      typeof raw.communityOutreachUpdates === 'boolean' ? raw.communityOutreachUpdates : false,
    promotionalOutreach:
      typeof raw.promotionalOutreach === 'boolean' ? raw.promotionalOutreach : false,
    surveyInvitations:
      typeof raw.surveyInvitations === 'boolean' ? raw.surveyInvitations : false,
    outreachPreferredChannel:
      raw.outreachPreferredChannel && VALID_CONSENT_CHANNELS.includes(raw.outreachPreferredChannel)
        ? raw.outreachPreferredChannel
        : 'In-App Portal',
    // Always enforce essential security notifications enabled
    accountSecurity: true,
  };
}

export function buildConsentRecordId(patientUid: string, purpose: ConsentPurpose): string {
  const cleanUid = patientUid.trim().replace(/[^a-zA-Z0-9_-]+/g, '_');
  return `consent_${cleanUid}_${purpose}`.slice(0, 120);
}

export function buildConsentHistoryId(consentId: string, suffix?: string): string {
  const clean = (suffix || `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`).replace(
    /[^a-zA-Z0-9_-]+/g,
    '_'
  );
  return `chist_${consentId}_${clean}`.slice(0, 120);
}

export function getPatientConsentStatus(
  consents: PatientConsentRecord[],
  patientUid: string | undefined,
  purpose: ConsentPurpose
): ConsentStatus | 'Not Recorded' {
  if (!patientUid) return 'Not Recorded';
  const found = consents.find(
    (c) => c.patientUid === patientUid && c.purpose === purpose
  );
  return found ? found.status : 'Not Recorded';
}

export function prepareConsentChange(params: {
  patientUid: string;
  patientDocId: string;
  patientCode?: string;
  patientName: string;
  purpose: ConsentPurpose;
  channel: ConsentChannel;
  action: ConsentStatus;
  existingRecord?: PatientConsentRecord | null;
  actorUid: string;
  actorName: string;
  actorType: 'Patient' | 'Staff';
  actorRole?: StaffRole;
  notes?: string;
  source?: PrivacyPreferenceUpdateSource;
  effectiveDate?: string;
  withdrawalReason?: string;
  nowIso?: string;
  historyIdSuffix?: string;
}): {
  record: PatientConsentRecord;
  historyEntry: PatientConsentHistoryEntry;
} {
  const {
    patientUid,
    patientDocId,
    patientCode,
    patientName,
    purpose,
    channel,
    action,
    existingRecord,
    actorUid,
    actorName,
    actorType,
    actorRole,
    notes,
    source,
    effectiveDate,
    withdrawalReason,
  } = params;

  if (!patientUid || !patientDocId) {
    throw new Error('Verified patient account and linked clinical record are required.');
  }
  if (!VALID_CONSENT_PURPOSES.includes(purpose)) {
    throw new Error('Invalid or bundled consent purpose is not permitted.');
  }
  if (!VALID_CONSENT_CHANNELS.includes(channel)) {
    throw new Error('Invalid communication consent channel.');
  }

  // Strict privacy guard: staff can NEVER silently grant consent on a patient's behalf.
  if (actorType === 'Staff') {
    if (action === 'Granted') {
      throw new Error(
        'Access denied: clinic staff cannot silently grant communication consent on behalf of a patient.'
      );
    }
    if (!canRoleViewConsentStatus(actorRole)) {
      throw new Error(
        'Access denied: unauthorized staff role cannot record patient-requested consent withdrawal.'
      );
    }
  } else if (actorUid !== patientUid) {
    throw new Error(
      'Access denied: patients can only manage communication consent for their own account.'
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const consentId = buildConsentRecordId(patientUid, purpose);
  const previousStatus: 'Not Recorded' | ConsentStatus = existingRecord
    ? existingRecord.status
    : 'Not Recorded';
  const cleanNotes = (notes || '').trim().slice(0, 256);
  const cleanWithdrawalReason = (withdrawalReason || '').trim().slice(0, 256);
  const nextVersion = (existingRecord?.version || 0) + 1;
  const resolvedSource: PrivacyPreferenceUpdateSource =
    source || (actorType === 'Patient' ? 'Patient Portal' : 'Reception Desk');
  const resolvedEffectiveDate = effectiveDate || nowIso.slice(0, 10);

  const record: PatientConsentRecord = {
    id: consentId,
    patientUid,
    patientDocId,
    ...(patientCode ? { patientCode } : {}),
    patientName,
    purpose,
    channel,
    status: action,
    grantedAt:
      action === 'Granted'
        ? nowIso
        : existingRecord?.grantedAt,
    withdrawnAt:
      action === 'Withdrawn'
        ? nowIso
        : existingRecord?.withdrawnAt,
    updatedAt: nowIso,
    responsibleUid: actorUid,
    responsibleName: actorName,
    responsibleActorType: actorType,
    ...(actorRole ? { responsibleRole: actorRole } : {}),
    ...(cleanNotes ? { notes: cleanNotes } : {}),
    version: nextVersion,
    source: resolvedSource,
    effectiveDate: resolvedEffectiveDate,
    ...(action === 'Withdrawn' && cleanWithdrawalReason
      ? { withdrawalReason: cleanWithdrawalReason }
      : {}),
    doesNotBlockEmergencyCare: true,
    legalRetentionUnaffected: true,
  };

  const historyEntry: PatientConsentHistoryEntry = {
    id: buildConsentHistoryId(consentId, params.historyIdSuffix),
    consentId,
    patientUid,
    patientDocId,
    ...(patientCode ? { patientCode } : {}),
    patientName,
    purpose,
    channel,
    action,
    previousStatus,
    newStatus: action,
    timestamp: nowIso,
    responsibleUid: actorUid,
    responsibleName: actorName,
    responsibleActorType: actorType,
    ...(actorRole ? { responsibleRole: actorRole } : {}),
    ...(cleanNotes ? { notes: cleanNotes } : {}),
    version: nextVersion,
    source: resolvedSource,
    effectiveDate: resolvedEffectiveDate,
    ...(action === 'Withdrawn' && cleanWithdrawalReason
      ? { withdrawalReason: cleanWithdrawalReason }
      : {}),
  };

  return { record, historyEntry };
}

export function mapNotificationTypeToCategory(
  type: NotificationType,
  isEssentialSecurity?: boolean
): {
  commCategory: CommunicationHistoryCategory;
  prefKey?: keyof Pick<
    PatientCommunicationPreferences,
    | 'appointmentReminders'
    | 'followUpReminders'
    | 'prescriptionReady'
    | 'billingAndPayment'
    | 'generalAnnouncements'
    | 'communityOutreachUpdates'
    | 'promotionalOutreach'
    | 'surveyInvitations'
  >;
  consentPurpose?: ConsentPurpose;
  essentialSecurity: boolean;
} {
  if (isEssentialSecurity || type === 'patient_link_approved') {
    return {
      commCategory: 'account_security',
      essentialSecurity: true,
    };
  }
  if (
    type === 'follow_up_reminder' ||
    type === 'vaccination_next_dose_recommended' ||
    type === 'education_resource_shared' ||
    type === 'preventive_care_reminder'
  ) {
    return {
      commCategory: 'follow_up_reminder',
      prefKey: 'followUpReminders',
      consentPurpose: 'appointment_followup_reminders',
      essentialSecurity: false,
    };
  }
  if (
    type === 'new_appointment' ||
    type === 'upcoming_appointment' ||
    type === 'appointment_cancelled' ||
    type === 'visit_closed' ||
    type === 'vaccination_scheduled' ||
    type === 'vaccination_cancelled' ||
    type === 'vaccination_administered' ||
    type === 'complaint_submitted' ||
    type === 'complaint_assigned' ||
    type === 'complaint_status_updated' ||
    type === 'complaint_clarification_requested' ||
    type === 'complaint_resolved' ||
    type === 'complaint_reopened' ||
    type === 'certificate_pending_approval' ||
    type === 'certificate_approved' ||
    type === 'certificate_issued' ||
    type === 'certificate_revoked' ||
    type === 'certificate_replaced' ||
    type === 'external_record_uploaded' ||
    type === 'external_record_under_review' ||
    type === 'external_record_accepted' ||
    type === 'external_record_rejected' ||
    type === 'external_record_clarification_requested'
  ) {
    return {
      commCategory: 'appointment_reminder',
      prefKey: 'appointmentReminders',
      consentPurpose: 'appointment_followup_reminders',
      essentialSecurity: false,
    };
  }
  if (
    type === 'patient_prescription_ready' ||
    type === 'discharge_summary_approved'
  ) {
    return {
      commCategory: 'prescription_ready',
      prefKey: 'prescriptionReady',
      consentPurpose: 'prescription_billing_notices',
      essentialSecurity: false,
    };
  }
  if (
    type === 'patient_invoice_issued' ||
    type === 'patient_payment_updated' ||
    type === 'outstanding_invoice' ||
    type === 'billing_reconciliation_pending'
  ) {
    return {
      commCategory: 'billing_payment',
      prefKey: 'billingAndPayment',
      consentPurpose: 'prescription_billing_notices',
      essentialSecurity: false,
    };
  }
  if (type === 'outreach_event_published') {
    return {
      commCategory: 'general_announcement',
      prefKey: 'communityOutreachUpdates',
      consentPurpose: 'community_outreach_events',
      essentialSecurity: false,
    };
  }
  if (type === 'survey_published') {
    return {
      commCategory: 'general_announcement',
      prefKey: 'surveyInvitations',
      consentPurpose: 'satisfaction_survey_invitations',
      essentialSecurity: false,
    };
  }
  if (type === 'patient_announcement') {
    return {
      commCategory: 'general_announcement',
      prefKey: 'generalAnnouncements',
      consentPurpose: 'general_clinic_announcements',
      essentialSecurity: false,
    };
  }
  return {
    commCategory: 'account_security',
    essentialSecurity: true,
  };
}

export function evaluatePatientCommunicationEligibility(params: {
  type: NotificationType;
  isEssentialSecurity?: boolean;
  preferences?: PatientCommunicationPreferences | null;
  consents?: PatientConsentRecord[];
  patientUid: string;
}): {
  allowed: boolean;
  deliveryStatus: CommunicationDeliveryStatus;
  consentStatusAtTime: ConsentStatus | 'Not Recorded' | 'Essential (Consent Not Required)';
  commCategory: CommunicationHistoryCategory;
  consentPurpose?: ConsentPurpose;
} {
  const mapped = mapNotificationTypeToCategory(params.type, params.isEssentialSecurity);
  const prefs = normalizePatientCommunicationPreferences(
    params.preferences,
    params.patientUid
  );
  const consents = params.consents || [];

  if (mapped.essentialSecurity) {
    return {
      allowed: true,
      deliveryStatus: 'In-App Created',
      consentStatusAtTime: 'Essential (Consent Not Required)',
      commCategory: mapped.commCategory,
    };
  }

  const consentStatus = mapped.consentPurpose
    ? getPatientConsentStatus(consents, params.patientUid, mapped.consentPurpose)
    : 'Not Recorded';

  // Announcements, outreach events, and survey invitations strictly require BOTH explicit Granted consent AND enabled preference.
  if (mapped.commCategory === 'general_announcement') {
    if (consentStatus !== 'Granted') {
      return {
        allowed: false,
        deliveryStatus: 'Suppressed (No Consent)',
        consentStatusAtTime: consentStatus,
        commCategory: mapped.commCategory,
        consentPurpose: mapped.consentPurpose,
      };
    }
    const prefEnabled = mapped.prefKey ? Boolean(prefs[mapped.prefKey]) : Boolean(prefs.generalAnnouncements);
    if (!prefEnabled) {
      return {
        allowed: false,
        deliveryStatus: 'Suppressed (Preference Disabled)',
        consentStatusAtTime: consentStatus,
        commCategory: mapped.commCategory,
        consentPurpose: mapped.consentPurpose,
      };
    }
    return {
      allowed: true,
      deliveryStatus: 'In-App Created',
      consentStatusAtTime: consentStatus,
      commCategory: mapped.commCategory,
      consentPurpose: mapped.consentPurpose,
    };
  }

  // Operational categories respect explicit preference opt-outs and track consent status.
  if (mapped.prefKey && !prefs[mapped.prefKey]) {
    return {
      allowed: false,
      deliveryStatus: 'Suppressed (Preference Disabled)',
      consentStatusAtTime: consentStatus,
      commCategory: mapped.commCategory,
      consentPurpose: mapped.consentPurpose,
    };
  }

  // If the patient explicitly withdrew consent for that purpose, suppress optional reminders
  if (consentStatus === 'Withdrawn') {
    return {
      allowed: false,
      deliveryStatus: 'Suppressed (No Consent)',
      consentStatusAtTime: consentStatus,
      commCategory: mapped.commCategory,
      consentPurpose: mapped.consentPurpose,
    };
  }

  return {
    allowed: true,
    deliveryStatus: 'In-App Created',
    consentStatusAtTime: consentStatus,
    commCategory: mapped.commCategory,
    consentPurpose: mapped.consentPurpose,
  };
}

export function doesPatientPreferenceAllowNotification(
  notif: Pick<AppNotification, 'type' | 'isEssentialSecurity' | 'recipientUid'>,
  prefs?: PatientCommunicationPreferences | null,
  consents?: PatientConsentRecord[]
): boolean {
  if (!notif.recipientUid) return false;
  return evaluatePatientCommunicationEligibility({
    type: notif.type,
    isEssentialSecurity: notif.isEssentialSecurity,
    preferences: prefs,
    consents,
    patientUid: notif.recipientUid,
  }).allowed;
}

const ANNOUNCEMENT_CLINICAL_PHI_PATTERNS: RegExp[] = [
  /\bdiagnosis\b/i,
  /\bhba1c\b/i,
  /\btelmisartan\b/i,
  /\bmetformin\b/i,
  /\binsulin\b/i,
  /\bprescription\b/i,
  /\bsymptoms?\b/i,
  /\ballerg(?:y|ies)\b/i,
  /\bblood\s*pressure\b/i,
  /\bmg\b/i,
  /\btablet\b/i,
  /\bcapsule\b/i,
  /\bclinical\s*notes?\b/i,
  /\bchronic\s*conditions?\b/i,
];

export function containsClinicalPhiInAnnouncement(text: string): boolean {
  const clean = String(text || '').trim();
  return ANNOUNCEMENT_CLINICAL_PHI_PATTERNS.some((rx) => rx.test(clean));
}

export function validateSanitizedAnnouncement(params: {
  title: string;
  message: string;
  actorRole?: StaffRole | null;
}): { title: string; message: string } {
  if (!canRoleManageAnnouncements(params.actorRole)) {
    throw new Error(
      'Access denied: only Clinic Admins or Receptionists can issue general clinic announcements.'
    );
  }
  const title = sanitizeNotificationText(params.title, 96);
  const message = sanitizeNotificationText(params.message, 220);
  if (title.length < 3) {
    throw new Error('Announcement title must be at least 3 characters.');
  }
  if (message.length < 5) {
    throw new Error('Announcement message must be at least 5 characters.');
  }
  if (containsClinicalPhiInAnnouncement(title) || containsClinicalPhiInAnnouncement(message)) {
    throw new Error(
      'General clinic announcements must not include patient diagnoses, prescription details, or private clinical terms.'
    );
  }
  return { title, message };
}

export function buildCommunicationHistoryRecord(params: {
  id?: string;
  category: CommunicationHistoryCategory;
  intendedRecipientType?: 'Patient' | 'Opted-In Broadcast';
  intendedRecipientUid?: string;
  intendedRecipientPatientId?: string;
  intendedRecipientCode?: string;
  intendedRecipientLabel: string;
  notificationId?: string;
  title: string;
  preview: string;
  timestamp?: string;
  deliveryStatus: CommunicationDeliveryStatus;
  responsibleUid: string;
  responsibleName: string;
  responsibleRole: StaffRole | 'System';
  consentStatusAtTime: ConsentStatus | 'Not Recorded' | 'Essential (Consent Not Required)';
  consentPurpose?: ConsentPurpose;
  notes?: string;
  dedupKey?: string;
}): CommunicationHistoryRecord {
  const nowIso = params.timestamp || new Date().toISOString();
  return {
    id: params.id || `comm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    category: params.category,
    intendedRecipientType: params.intendedRecipientType || 'Patient',
    ...(params.intendedRecipientUid
      ? { intendedRecipientUid: params.intendedRecipientUid }
      : {}),
    ...(params.intendedRecipientPatientId
      ? { intendedRecipientPatientId: params.intendedRecipientPatientId }
      : {}),
    ...(params.intendedRecipientCode
      ? { intendedRecipientCode: params.intendedRecipientCode }
      : {}),
    intendedRecipientLabel: params.intendedRecipientLabel.trim().slice(0, 128),
    channel: 'In-App Portal',
    ...(params.notificationId ? { notificationId: params.notificationId } : {}),
    title: sanitizeNotificationText(params.title, 96),
    preview: sanitizeNotificationText(params.preview, 220),
    timestamp: nowIso,
    deliveryStatus: params.deliveryStatus,
    responsibleUid: params.responsibleUid,
    responsibleName: params.responsibleName.trim().slice(0, 128),
    responsibleRole: params.responsibleRole,
    consentStatusAtTime: params.consentStatusAtTime,
    ...(params.consentPurpose ? { consentPurpose: params.consentPurpose } : {}),
    ...(params.notes ? { notes: params.notes.trim().slice(0, 256) } : {}),
    ...(params.dedupKey ? { dedupKey: params.dedupKey.trim().slice(0, 128) } : {}),
  };
}

export function applyCommunicationMetadataCorrection(params: {
  record: CommunicationHistoryRecord;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  field: 'deliveryStatus' | 'notes';
  newValue: string;
  reason: string;
  nowIso?: string;
}): CommunicationHistoryRecord {
  if (!canRoleCorrectCommunicationMetadata(params.actorRole)) {
    throw new Error(
      'Access denied: only Clinic Admins can correct communication metadata.'
    );
  }
  const cleanReason = params.reason.trim();
  if (cleanReason.length < 5 || cleanReason.length > 256) {
    throw new Error('Metadata correction reason must be between 5 and 256 characters.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const previousValue =
    params.field === 'deliveryStatus'
      ? params.record.deliveryStatus
      : params.record.notes || '';
  const cleanNew = params.newValue.trim().slice(0, 256);

  if (params.field === 'deliveryStatus') {
    const validStatuses: CommunicationDeliveryStatus[] = [
      'In-App Created',
      'Read by Recipient',
      'Suppressed (No Consent)',
      'Suppressed (Preference Disabled)',
      'Pending Provider Integration',
    ];
    if (!validStatuses.includes(cleanNew as CommunicationDeliveryStatus)) {
      throw new Error('Invalid communication delivery status value.');
    }
  }

  const entry: CommunicationMetadataCorrection = {
    correctedAt: nowIso,
    correctedByUid: params.actorUid,
    correctedByName: params.actorName,
    correctedByRole: params.actorRole,
    field: params.field,
    previousValue,
    newValue: cleanNew,
    reason: cleanReason,
  };

  return {
    ...params.record,
    ...(params.field === 'deliveryStatus'
      ? { deliveryStatus: cleanNew as CommunicationDeliveryStatus }
      : { notes: cleanNew }),
    metadataCorrections: [...(params.record.metadataCorrections || []), entry],
    updatedAt: nowIso,
  };
}

export function filterCommunicationHistoryForRole(
  records: CommunicationHistoryRecord[],
  role?: StaffRole | null
): CommunicationHistoryRecord[] {
  if (!role || !canRoleViewCommunicationHistory(role)) {
    return [];
  }
  if (role === 'Admin') return records;
  if (role === 'Accountant') {
    return records.filter((r) => r.category === 'billing_payment');
  }
  if (role === 'Doctor') {
    return records.filter((r) =>
      [
        'appointment_reminder',
        'follow_up_reminder',
        'prescription_ready',
        'general_announcement',
      ].includes(r.category)
    );
  }
  if (role === 'Receptionist') {
    return records.filter((r) =>
      [
        'appointment_reminder',
        'follow_up_reminder',
        'billing_payment',
        'general_announcement',
        'account_security',
      ].includes(r.category)
    );
  }
  return [];
}
