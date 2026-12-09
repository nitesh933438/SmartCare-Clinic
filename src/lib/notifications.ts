import {
  AppNotification,
  AppPreferences,
  NotificationCategory,
  NotificationType,
  StaffRole,
} from '../types/clinic';

export const ALL_NOTIFICATION_TYPES: Array<{
  type: NotificationType;
  label: string;
  category: NotificationCategory;
}> = [
  { type: 'new_appointment', label: 'New Appointment', category: 'appointments' },
  { type: 'appointment_cancelled', label: 'Appointment Cancelled', category: 'appointments' },
  { type: 'upcoming_appointment', label: 'Upcoming Appointment', category: 'appointments' },
  { type: 'patient_checked_in', label: 'Patient Checked In', category: 'appointments' },
  { type: 'patient_waiting', label: 'Patient Waiting', category: 'appointments' },
  { type: 'follow_up_reminder', label: 'Follow-up Reminder', category: 'appointments' },
  { type: 'low_stock', label: 'Low Medicine Stock', category: 'inventory' },
  { type: 'medicine_expiry', label: 'Medicine Expiry Warning', category: 'inventory' },
  { type: 'pending_supplier_payment', label: 'Pending Supplier Payment', category: 'finance' },
  { type: 'outstanding_invoice', label: 'Outstanding Patient Invoice', category: 'finance' },
  { type: 'pending_expense_approval', label: 'Pending Expense Approval', category: 'approvals' },
  { type: 'pending_staff_approval', label: 'Pending Staff Approval', category: 'approvals' },
  { type: 'admin_alert', label: 'Administrative Alert', category: 'admin' },
  { type: 'patient_link_approved', label: 'Portal Account Verified', category: 'patient_portal' },
  { type: 'patient_prescription_ready', label: 'Approved Prescription Ready', category: 'patient_portal' },
  { type: 'patient_invoice_issued', label: 'New Clinic Invoice', category: 'patient_portal' },
  { type: 'patient_payment_updated', label: 'Payment Receipt Updated', category: 'patient_portal' },
  { type: 'patient_announcement', label: 'Clinic Announcement', category: 'patient_portal' },
  { type: 'diagnostic_order_created', label: 'New Diagnostic Test Order', category: 'laboratory' },
  { type: 'sample_collection_pending', label: 'Sample Collection Pending', category: 'laboratory' },
  { type: 'lab_processing_completed', label: 'Lab Processing Completed', category: 'laboratory' },
  { type: 'lab_result_awaiting_verification', label: 'Result Awaiting Doctor Verification', category: 'laboratory' },
  { type: 'lab_report_released', label: 'Verified Lab Report Available', category: 'laboratory' },
  { type: 'sample_recollection_required', label: 'Sample Recollection Required', category: 'laboratory' },
  { type: 'lab_qc_failure', label: 'Laboratory QC Failure', category: 'laboratory' },
  { type: 'lab_sample_mismatch', label: 'Sample Order/Type Mismatch', category: 'laboratory' },
  { type: 'lab_critical_result', label: 'Critical Lab Result Flagged', category: 'laboratory' },
  { type: 'lab_critical_ack_pending', label: 'Critical Acknowledgement Pending', category: 'laboratory' },
  { type: 'lab_critical_escalated', label: 'Critical Alert Escalated', category: 'laboratory' },
  { type: 'lab_result_amended', label: 'Verified Lab Result Amended', category: 'laboratory' },
  { type: 'imaging_order_created', label: 'New Radiology / Imaging Order', category: 'radiology' },
  { type: 'imaging_appointment_scheduled', label: 'Imaging Appointment Scheduled', category: 'radiology' },
  { type: 'imaging_appointment_rescheduled', label: 'Imaging Appointment Rescheduled', category: 'radiology' },
  { type: 'imaging_appointment_cancelled', label: 'Imaging Appointment Cancelled', category: 'radiology' },
  { type: 'imaging_procedure_updated', label: 'Imaging Procedure Status Updated', category: 'radiology' },
  { type: 'imaging_report_verified', label: 'Imaging Report Verified', category: 'radiology' },
  { type: 'imaging_report_released', label: 'Verified Imaging Report Available', category: 'radiology' },
  { type: 'imaging_report_amended', label: 'Verified Imaging Report Amended', category: 'radiology' },
  { type: 'referral_created', label: 'New Clinical Referral', category: 'referrals' },
  { type: 'referral_approved', label: 'Clinical Referral Approved', category: 'referrals' },
  { type: 'referral_accepted', label: 'Specialist Referral Accepted', category: 'referrals' },
  { type: 'referral_declined', label: 'Specialist Referral Declined', category: 'referrals' },
  { type: 'referral_appointment_scheduled', label: 'Referral Appointment Scheduled', category: 'referrals' },
  { type: 'referral_outcome_recorded', label: 'Specialist Referral Outcome Recorded', category: 'referrals' },
  { type: 'referral_follow_up_due', label: 'Referral Follow-up Due', category: 'referrals' },
  { type: 'care_plan_created', label: 'New Clinical Care Plan', category: 'care_plans' },
  { type: 'care_plan_approved', label: 'Clinical Care Plan Approved', category: 'care_plans' },
  { type: 'care_plan_updated', label: 'Clinical Care Plan Updated', category: 'care_plans' },
  { type: 'care_plan_review_due', label: 'Care Plan Review Due', category: 'care_plans' },
  { type: 'care_plan_progress_added', label: 'Care Plan Progress Added', category: 'care_plans' },
  { type: 'procedure_scheduled', label: 'Procedure Scheduled', category: 'procedures' },
  { type: 'procedure_approved', label: 'Procedure Approved', category: 'procedures' },
  { type: 'procedure_checklist_completed', label: 'Procedure Checklist Completed', category: 'procedures' },
  { type: 'procedure_documented', label: 'Procedure Documented', category: 'procedures' },
  { type: 'procedure_cancelled', label: 'Procedure Cancelled', category: 'procedures' },
  { type: 'vaccination_scheduled', label: 'Vaccination Scheduled', category: 'vaccinations' },
  { type: 'vaccination_administered', label: 'Vaccination Administered', category: 'vaccinations' },
  { type: 'vaccination_cancelled', label: 'Vaccination Cancelled', category: 'vaccinations' },
  { type: 'vaccination_next_dose_recommended', label: 'Next Vaccination Dose Due', category: 'vaccinations' },
  { type: 'feedback_submitted', label: 'Patient Feedback Received', category: 'service_quality' },
  { type: 'complaint_submitted', label: 'Patient Complaint Submitted', category: 'service_quality' },
  { type: 'complaint_assigned', label: 'Complaint Assigned', category: 'service_quality' },
  { type: 'complaint_status_updated', label: 'Complaint Status Updated', category: 'service_quality' },
  { type: 'complaint_clarification_requested', label: 'Complaint Clarification Requested', category: 'service_quality' },
  { type: 'complaint_clarification_submitted', label: 'Patient Clarification Provided', category: 'service_quality' },
  { type: 'complaint_resolved', label: 'Complaint Resolved', category: 'service_quality' },
  { type: 'complaint_reopened', label: 'Complaint Reopened', category: 'service_quality' },
  { type: 'certificate_pending_approval', label: 'Certificate Awaiting Doctor Approval', category: 'medical_certificates' },
  { type: 'certificate_approved', label: 'Certificate Approved by Doctor', category: 'medical_certificates' },
  { type: 'certificate_issued', label: 'Medical Certificate Issued', category: 'medical_certificates' },
  { type: 'certificate_revoked', label: 'Medical Certificate Revoked', category: 'medical_certificates' },
  { type: 'certificate_replaced', label: 'Medical Certificate Replaced', category: 'medical_certificates' },
  { type: 'external_record_uploaded', label: 'External Medical Record Uploaded', category: 'external_records' },
  { type: 'external_record_under_review', label: 'External Record Under Doctor Review', category: 'external_records' },
  { type: 'external_record_accepted', label: 'External Record Accepted by Doctor', category: 'external_records' },
  { type: 'external_record_rejected', label: 'External Record Review Concluded', category: 'external_records' },
  { type: 'external_record_clarification_requested', label: 'External Record Clarification Requested', category: 'external_records' },
  { type: 'chronic_review_scheduled', label: 'Chronic Monitoring Review Scheduled', category: 'chronic_care' },
  { type: 'chronic_review_upcoming', label: 'Upcoming Chronic Care Review', category: 'chronic_care' },
  { type: 'chronic_review_missed', label: 'Missed Chronic Care Review', category: 'chronic_care' },
  { type: 'chronic_plan_updated', label: 'Monitoring Plan Approved or Updated', category: 'chronic_care' },
];

export const ROLE_ALLOWED_CATEGORIES: Record<StaffRole, NotificationCategory[]> = {
  Admin: ['appointments', 'inventory', 'finance', 'approvals', 'admin', 'patient_portal', 'laboratory', 'radiology', 'telemedicine', 'referrals', 'care_plans', 'procedures', 'vaccinations', 'service_quality', 'medical_certificates', 'external_records', 'chronic_care'],
  Doctor: ['appointments', 'admin', 'laboratory', 'radiology', 'telemedicine', 'referrals', 'care_plans', 'procedures', 'vaccinations', 'service_quality', 'medical_certificates', 'external_records', 'chronic_care'],
  Receptionist: ['appointments', 'admin', 'patient_portal', 'laboratory', 'radiology', 'telemedicine', 'referrals', 'care_plans', 'procedures', 'vaccinations', 'service_quality', 'medical_certificates', 'external_records', 'chronic_care'],
  Pharmacist: ['inventory', 'admin', 'laboratory', 'radiology', 'telemedicine', 'vaccinations', 'service_quality', 'chronic_care'],
  Accountant: ['finance', 'approvals', 'admin'],
};

const SENSITIVE_MEDICAL_PATTERNS: RegExp[] = [
  /\bdiagnosis\b[:\s-]*/gi,
  /\bsymptoms?\b[:\s-]*/gi,
  /\ballerg(?:y|ies)\b[:\s-]*/gi,
  /\bclinical\s*notes?\b[:\s-]*/gi,
  /\bchronic\s*conditions?\b[:\s-]*/gi,
  /\bblood\s*pressure\b[:\s-]*/gi,
  /\bprescription\s*details?\b[:\s-]*/gi,
];

/**
 * Strips any clinical/medical phrasing from notification titles or messages
 * so notifications never leak protected patient medical details.
 */
export function sanitizeNotificationText(text: string, maxLength: number = 220): string {
  let clean = String(text || '').replace(/[\r\n]+/g, ' ').trim();
  for (const rx of SENSITIVE_MEDICAL_PATTERNS) {
    clean = clean.replace(rx, '[redacted clinical term] ');
  }
  if (clean.length > maxLength) {
    return `${clean.slice(0, maxLength - 3)}...`;
  }
  return clean;
}

export function getAuthorizedRolesForNotification(
  category: NotificationCategory,
  requestedRoles?: StaffRole[]
): StaffRole[] {
  const validRoles: StaffRole[] = ['Admin', 'Doctor', 'Receptionist', 'Pharmacist', 'Accountant'];
  const defaultByCategory: Record<NotificationCategory, StaffRole[]> = {
    appointments: ['Admin', 'Doctor', 'Receptionist'],
    inventory: ['Admin', 'Pharmacist'],
    finance: ['Admin', 'Accountant'],
    approvals: ['Admin', 'Accountant'],
    admin: ['Admin'],
    patient_portal: ['Admin', 'Receptionist'],
    laboratory: ['Admin', 'Doctor', 'Pharmacist', 'Receptionist'],
    radiology: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist'],
    telemedicine: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist'],
    referrals: ['Admin', 'Doctor', 'Receptionist'],
    care_plans: ['Admin', 'Doctor', 'Receptionist'],
    procedures: ['Admin', 'Doctor', 'Receptionist'],
    vaccinations: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist'],
    service_quality: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist'],
    medical_certificates: ['Admin', 'Doctor', 'Receptionist'],
    external_records: ['Admin', 'Doctor', 'Receptionist'],
    clinical_safety: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist'],
    chronic_care: ['Admin', 'Doctor', 'Receptionist'],
  };

  if (!requestedRoles || requestedRoles.length === 0) {
    return defaultByCategory[category];
  }

  const filtered = requestedRoles.filter((r) => validRoles.includes(r));
  if (!filtered.includes('Admin')) {
    filtered.push('Admin');
  }
  return Array.from(new Set(filtered));
}

export function buildNotificationDedupKey(params: {
  type: NotificationType;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  relatedRecordId?: string;
  title?: string;
}): string {
  const scope = params.recipientUid
    ? `uid_${params.recipientUid}`
    : `roles_${(params.recipientRoles || []).slice().sort().join('_')}`;
  const rec = params.relatedRecordId ? params.relatedRecordId.trim() : 'none';
  const titleSlug = (params.title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return `${params.type}__${scope}__${rec}__${titleSlug}`.slice(0, 128);
}

export function shouldSuppressDuplicateNotification(
  existing: AppNotification[],
  candidate: Pick<AppNotification, 'type' | 'recipientUid' | 'recipientRoles' | 'relatedRecordId' | 'title' | 'dedupKey' | 'createdAt'>,
  windowMinutes: number = 60
): AppNotification | null {
  const candKey =
    candidate.dedupKey ||
    buildNotificationDedupKey({
      type: candidate.type,
      recipientUid: candidate.recipientUid,
      recipientRoles: candidate.recipientRoles,
      relatedRecordId: candidate.relatedRecordId,
      title: candidate.title,
    });
  const candMs = Date.parse(candidate.createdAt || '') || Date.now();
  const windowMs = Math.max(1, windowMinutes) * 60 * 1000;

  for (const item of existing) {
    const itemKey =
      item.dedupKey ||
      buildNotificationDedupKey({
        type: item.type,
        recipientUid: item.recipientUid,
        recipientRoles: item.recipientRoles,
        relatedRecordId: item.relatedRecordId,
        title: item.title,
      });
    if (itemKey !== candKey) continue;
    if (candidate.dedupKey && item.dedupKey === candidate.dedupKey) {
      return item;
    }
    const itemMs = Date.parse(item.createdAt || '') || 0;
    if (Math.abs(candMs - itemMs) <= windowMs) {
      return item;
    }
  }
  return null;
}

export function createSafeNotification(params: {
  id?: string;
  recipientUid?: string;
  recipientPatientId?: string;
  recipientRoles?: StaffRole[];
  title: string;
  message: string;
  type: NotificationType;
  category: NotificationCategory;
  relatedRecordId?: string;
  actionModule?: AppNotification['actionModule'];
  createdByUid?: string;
  priority?: 'normal' | 'high';
  dedupKey?: string;
  isEssentialSecurity?: boolean;
}): AppNotification {
  const safeTitle = sanitizeNotificationText(params.title, 96);
  const safeMessage = sanitizeNotificationText(params.message, 220);
  const normalizedRoles = params.recipientUid
    ? []
    : getAuthorizedRolesForNotification(params.category, params.recipientRoles);
  const dedupKey =
    params.dedupKey?.trim().slice(0, 128) ||
    buildNotificationDedupKey({
      type: params.type,
      recipientUid: params.recipientUid,
      recipientRoles: normalizedRoles,
      relatedRecordId: params.relatedRecordId,
      title: safeTitle,
    });

  return {
    id: params.id || `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    ...(params.recipientUid ? { recipientUid: params.recipientUid } : {}),
    ...(params.recipientPatientId ? { recipientPatientId: params.recipientPatientId } : {}),
    recipientRoles: normalizedRoles,
    title: safeTitle,
    message: safeMessage,
    type: params.type,
    category: params.category,
    ...(params.relatedRecordId ? { relatedRecordId: params.relatedRecordId } : {}),
    ...(params.actionModule ? { actionModule: params.actionModule } : {}),
    createdAt: new Date().toISOString(),
    ...(params.createdByUid ? { createdByUid: params.createdByUid } : {}),
    readByUids: [],
    priority: params.priority || 'normal',
    dedupKey,
    ...(params.isEssentialSecurity ? { isEssentialSecurity: true } : {}),
  };
}

export function canUserViewNotification(
  notif: AppNotification,
  uid: string | undefined,
  role: StaffRole | undefined,
  prefs?: AppPreferences['notificationPreferences']
): boolean {
  if (!role || !uid) return false;

  // Direct UID match always visible to that recipient
  if (notif.recipientUid) {
    if (notif.recipientUid !== uid) return false;
  } else {
    // Role-based match must pass BOTH notification recipientRoles AND role's allowed categories
    if (!notif.recipientRoles.includes(role)) return false;
    const allowedCats = ROLE_ALLOWED_CATEGORIES[role] || [];
    if (role !== 'Admin' && !allowedCats.includes(notif.category)) return false;
  }

  if (prefs) {
    if (notif.category === 'appointments' && !prefs.appointments) return false;
    if (notif.category === 'inventory' && !prefs.inventory) return false;
    if (notif.category === 'finance' && !prefs.finance) return false;
    if (notif.category === 'approvals' && !prefs.approvals) return false;
    if (notif.category === 'admin' && !prefs.adminAlerts) return false;
    if (notif.category === 'patient_portal' && !prefs.appointments) return false;
    if (notif.category === 'laboratory' && prefs.laboratory === false) return false;
    if (notif.category === 'radiology' && prefs.radiology === false) return false;
  }

  return true;
}

export function isNotificationReadByUser(notif: AppNotification, uid: string | undefined): boolean {
  if (!uid) return false;
  return Array.isArray(notif.readByUids) && notif.readByUids.includes(uid);
}
