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
];

export const ROLE_ALLOWED_CATEGORIES: Record<StaffRole, NotificationCategory[]> = {
  Admin: ['appointments', 'inventory', 'finance', 'approvals', 'admin', 'patient_portal'],
  Doctor: ['appointments', 'admin'],
  Receptionist: ['appointments', 'admin', 'patient_portal'],
  Pharmacist: ['inventory', 'admin'],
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

export function createSafeNotification(params: {
  id?: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  title: string;
  message: string;
  type: NotificationType;
  category: NotificationCategory;
  relatedRecordId?: string;
  actionModule?: AppNotification['actionModule'];
  createdByUid?: string;
  priority?: 'normal' | 'high';
}): AppNotification {
  return {
    id: params.id || `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    ...(params.recipientUid ? { recipientUid: params.recipientUid } : {}),
    recipientRoles: params.recipientUid
      ? []
      : getAuthorizedRolesForNotification(params.category, params.recipientRoles),
    title: sanitizeNotificationText(params.title, 96),
    message: sanitizeNotificationText(params.message, 220),
    type: params.type,
    category: params.category,
    ...(params.relatedRecordId ? { relatedRecordId: params.relatedRecordId } : {}),
    ...(params.actionModule ? { actionModule: params.actionModule } : {}),
    createdAt: new Date().toISOString(),
    ...(params.createdByUid ? { createdByUid: params.createdByUid } : {}),
    readByUids: [],
    priority: params.priority || 'normal',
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
  }

  return true;
}

export function isNotificationReadByUser(notif: AppNotification, uid: string | undefined): boolean {
  if (!uid) return false;
  return Array.isArray(notif.readByUids) && notif.readByUids.includes(uid);
}
