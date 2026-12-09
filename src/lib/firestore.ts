import { User as FirebaseUser } from 'firebase/auth';
import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  QueryConstraint,
  QueryDocumentSnapshot,
  DocumentData,
} from 'firebase/firestore';
import { db } from './firebase';
import { OperationType, handleFirestoreError } from './errorHandling';
import { PRIMARY_ADMIN_LOCKED_EMAIL } from './staffGuards';
import {
  BACKUP_SCHEMA_VERSION,
  IMMUTABLE_BACKUP_CATEGORIES,
  RestoreExecutionProgress,
  RestoreExecutionSummary,
  RestoreExecutionPlan,
} from './backupManager';
import {
  createDefaultPatientCommunicationPreferences,
  normalizePatientCommunicationPreferences,
} from './communicationConsent';
import {
  VaccinationActor,
  buildVaccinationStockDeduction,
  validateAndRecordAdministration,
} from './vaccinations';
import { sanitizeComplaintForPatient } from './serviceQuality';
import { sanitizeSafetyRecordForPatientPortal } from './clinicalSafety';
import { buildAppointmentSlotId, isValidClinicDateString } from './patientPortal';
import {
  AccountStatus,
  AdverseDrugReactionRecord,
  AppNotification,
  AppPreferences,
  Appointment,
  AppointmentSlotRecord,
  AuditLog,
  BackupCategory,
  BackupRecord,
  BillingRefund,
  CertificateTemplateConfig,
  CertificateVerificationRecord,
  ClinicBranch,
  ClinicSettings,
  ClinicalCarePlanRecord,
  ClinicalProcedureRecord,
  ClinicalReferralRecord,
  CommunicationHistoryRecord,
  ComplaintCategoryConfig,
  ComplaintEscalationPolicy,
  ComplaintInternalNoteRecord,
  Consultation,
  CriticalEscalationPolicy,
  CriticalResultAlert,
  DepartmentSetting,
  DiagnosticOrder,
  DiagnosticQcConfig,
  DiagnosticQcRecord,
  DiagnosticResultRecord,
  DiagnosticSample,
  DiagnosticTestCatalogItem,
  DiagnosticTestPackage,
  DoctorSetting,
  ExternalMedicalRecord,
  FeedbackConfig,
  FollowUpRecommendation,
  ImagingAppointment,
  ImagingOrder,
  ImagingReportRecord,
  ImagingTestCatalogItem,
  Invoice,
  MedicalCertificateRecord,
  Medicine,
  MedicineBatch,
  Patient,
  PatientAccount,
  PatientAllergyRecord,
  PatientCommunicationPreferences,
  PatientComplaintPortalView,
  PatientComplaintRecord,
  PatientConsentHistoryEntry,
  PatientConsentRecord,
  PatientCorrectionRequest,
  PatientDocumentAuditEvent,
  PatientDocumentRecord,
  PatientFeedbackRecord,
  PatientLinkRequest,
  PaymentRecord,
  ProcedureCatalogueItem,
  ReportExportAuditRecord,
  RoleModulePermissions,
  RolePermissionsMatrix,
  SpecialistDirectoryEntry,
  StaffInvitation,
  StaffMember,
  StaffRole,
  UserProfile,
  VaccinationRecord,
  VaccineAdministrationRoute,
  VaccineCatalogueItem,
  Expense,
  PurchaseOrder,
  SupplierPayment,
  DoctorDayScheduleInterval,
  ChronicConditionRecord,
  DoctorMonitoringPlanRecord,
  ChronicReviewRecord,
  PatientSelfMeasurementRecord,
  ClinicalSafetyObservationRecord,
  PatientPortalSafetyNotice,
  ClinicalQaChecklistTemplate,
  ClinicalQaReviewCase,
  WorkflowAutomationRuleConfig,
  ClinicWorkflowTask,
  VisitClosureRecord,
  DischargeSummaryRecord,
  MaintenanceRequestRecord,
  WorkOrderRecord,
  ServiceVendorRecord,
} from '../types/clinic';

export const PRIMARY_ADMIN_EMAIL = PRIMARY_ADMIN_LOCKED_EMAIL;
export const CLINIC_ID = 'smartcare-clinic-eabc0';

export function stripUndefinedFields<T>(input: T): T {
  if (input === null || input === undefined) return input;
  if (Array.isArray(input)) {
    return input.map((item) => stripUndefinedFields(item)) as unknown as T;
  }
  if (typeof input === 'object' && !(input instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedFields(v);
      }
    }
    return out as T;
  }
  return input;
}

export function sanitizePublicRequestedRole(role?: StaffRole): StaffRole {
  if (role === 'Doctor' || role === 'Pharmacist' || role === 'Receptionist') {
    return role;
  }
  return 'Receptionist';
}

// ============================================================================
// STAFF PROFILES, INVITATIONS & ROLE PERMISSIONS
// ============================================================================

export async function getStaffProfile(uid: string): Promise<UserProfile | null> {
  if (!db || !uid) return null;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
    return null;
  }
}

export async function syncUserProfileOnLogin(
  fbUser: FirebaseUser,
  requestedRole?: StaffRole
): Promise<UserProfile> {
  const email = (fbUser.email || '').trim().toLowerCase();
  const nowIso = new Date().toISOString();
  const isPrimaryAdmin =
    email === PRIMARY_ADMIN_EMAIL.toLowerCase() && Boolean(fbUser.emailVerified);

  const userRef = doc(db, 'users', fbUser.uid);
  try {
    const existingSnap = await getDoc(userRef);
    if (existingSnap.exists()) {
      const existing = existingSnap.data() as UserProfile;
      const patch: Partial<UserProfile> = {
        lastLogin: nowIso,
        ...(fbUser.displayName && !existing.name ? { name: fbUser.displayName } : {}),
        ...(fbUser.photoURL && !existing.photoURL ? { photoURL: fbUser.photoURL } : {}),
      };
      if (isPrimaryAdmin && (existing.role !== 'Admin' || existing.status !== 'active')) {
        patch.role = 'Admin';
        patch.status = 'active';
      }
      await updateDoc(userRef, stripUndefinedFields(patch)).catch(() => {});
      return { ...existing, ...patch };
    }

    const safeRole = isPrimaryAdmin ? 'Admin' : sanitizePublicRequestedRole(requestedRole);
    const profile: UserProfile = stripUndefinedFields({
      uid: fbUser.uid,
      name:
        fbUser.displayName ||
        (email ? email.split('@')[0].replace(/[._-]+/g, ' ') : 'Clinic Staff'),
      email,
      ...(fbUser.photoURL ? { photoURL: fbUser.photoURL } : {}),
      role: safeRole,
      status: isPrimaryAdmin ? 'active' : 'pending',
      department: isPrimaryAdmin ? 'Administration' : 'Pending Verification',
      clinicId: CLINIC_ID,
      branchId: 'branch-main',
      branchIds: ['branch-main'],
      labAuthorized: isPrimaryAdmin,
      createdAt: nowIso,
      lastLogin: nowIso,
    });
    await setDoc(userRef, profile);
    return profile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${fbUser.uid}`);
    throw err;
  }
}

export async function listAllStaff(maxResults: number = 100): Promise<UserProfile[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
    return [];
  }
}

export async function saveStaffMemberInFirestore(member: StaffMember): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'staff', member.id), stripUndefinedFields(member), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staff/${member.id}`);
    return false;
  }
}

export async function listStaffMembersFromFirestore(maxResults: number = 100): Promise<StaffMember[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'staff'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as StaffMember);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staff');
    return [];
  }
}

export async function saveStaffInvitationInFirestore(inv: StaffInvitation): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'staffInvitations', inv.id), stripUndefinedFields(inv), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staffInvitations/${inv.id}`);
    return false;
  }
}

export async function listStaffInvitationsFromFirestore(
  maxResults: number = 100
): Promise<StaffInvitation[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'staffInvitations'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as StaffInvitation);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffInvitations');
    return [];
  }
}

export async function updateStaffRoleAndStatus(
  uid: string,
  role: StaffRole,
  status: AccountStatus
): Promise<boolean> {
  if (!db || !uid) return false;
  try {
    await updateDoc(doc(db, 'users', uid), stripUndefinedFields({ role, status }));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    return false;
  }
}

export async function updateStaffBranchAssignment(
  uid: string,
  branchId: string,
  branchIds: string[]
): Promise<boolean> {
  if (!db || !uid) return false;
  try {
    await updateDoc(doc(db, 'users', uid), stripUndefinedFields({ branchId, branchIds }));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    return false;
  }
}

export async function updateStaffLabAuthorization(
  uid: string,
  labAuthorized: boolean
): Promise<boolean> {
  if (!db || !uid) return false;
  try {
    await updateDoc(doc(db, 'users', uid), { labAuthorized: Boolean(labAuthorized) });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    return false;
  }
}

export async function updateStaffAuditorAuthorization(
  uid: string,
  clinicalAuditorAuthorized: boolean,
  auditScopeBranchIds?: string[]
): Promise<boolean> {
  if (!db || !uid) return false;
  try {
    await updateDoc(
      doc(db, 'users', uid),
      stripUndefinedFields({
        clinicalAuditorAuthorized: Boolean(clinicalAuditorAuthorized),
        ...(auditScopeBranchIds ? { auditScopeBranchIds } : {}),
      })
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    return false;
  }
}

export async function loadRolePermissionsFromFirestore(): Promise<Partial<RolePermissionsMatrix> | null> {
  if (!db) return null;
  try {
    const snap = await getDocs(query(collection(db, 'rolePermissions'), limit(20)));
    if (snap.empty) return null;
    const out: Partial<RolePermissionsMatrix> = {};
    for (const d of snap.docs) {
      const data = d.data() as { role?: StaffRole; modules?: RoleModulePermissions };
      const roleKey = data.role || (d.id as StaffRole);
      if (data.modules) {
        out[roleKey] = data.modules;
      }
    }
    return Object.keys(out).length > 0 ? out : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'rolePermissions');
    return null;
  }
}

export async function saveRolePermissionsInFirestore(
  role: StaffRole,
  modules: RoleModulePermissions,
  updatedByUid: string
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(
      doc(db, 'rolePermissions', role),
      stripUndefinedFields({
        role,
        modules,
        updatedByUid,
        updatedAt: new Date().toISOString(),
      }),
      { merge: true }
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `rolePermissions/${role}`);
    return false;
  }
}

// ============================================================================
// AUDIT LOGS, REPORT EXPORTS, BACKUP HISTORY & NOTIFICATIONS
// ============================================================================

export async function appendAuditLogInFirestore(log: AuditLog): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'auditLogs', log.id), stripUndefinedFields(log));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `auditLogs/${log.id}`);
    return false;
  }
}

export async function listAuditLogsFromFirestore(maxResults: number = 250): Promise<AuditLog[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'auditLogs'), orderBy('timestamp', 'desc'), limit(maxResults))
    );
    return snap.docs.map((d) => d.data() as AuditLog);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'auditLogs');
    return [];
  }
}

export async function appendReportExportAuditInFirestore(
  rec: ReportExportAuditRecord
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'reportExports', rec.id), stripUndefinedFields(rec));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reportExports/${rec.id}`);
    return false;
  }
}

export async function appendBackupHistoryInFirestore(rec: BackupRecord): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'backupHistory', rec.id), stripUndefinedFields(rec));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `backupHistory/${rec.id}`);
    return false;
  }
}

export async function listBackupHistoryFromFirestore(
  maxResults: number = 100
): Promise<BackupRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'backupHistory'), orderBy('exportDate', 'desc'), limit(maxResults))
    );
    return snap.docs.map((d) => d.data() as BackupRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'backupHistory');
    return [];
  }
}

export async function createNotificationInFirestore(notif: AppNotification): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'notifications', notif.id), stripUndefinedFields(notif));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `notifications/${notif.id}`);
    return false;
  }
}

export async function listNotificationsFromFirestore(
  uid: string,
  role: StaffRole | 'Patient',
  maxResults: number = 150
): Promise<AppNotification[]> {
  if (!db) return [];
  try {
    if (role === 'Admin') {
      const snap = await getDocs(
        query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(maxResults))
      );
      return snap.docs.map((d) => d.data() as AppNotification);
    }

    const queries = [
      getDocs(
        query(collection(db, 'notifications'), where('recipientUid', '==', uid), limit(maxResults))
      ).catch(() => null),
    ];
    if (role !== 'Patient') {
      queries.push(
        getDocs(
          query(
            collection(db, 'notifications'),
            where('recipientRoles', 'array-contains', role),
            limit(maxResults)
          )
        ).catch(() => null)
      );
    }
    const snaps = await Promise.all(queries);
    const map = new Map<string, AppNotification>();
    for (const snap of snaps) {
      if (!snap) continue;
      for (const d of snap.docs) {
        const item = d.data() as AppNotification;
        map.set(item.id, item);
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      (b.createdAt || '').localeCompare(a.createdAt || '')
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
    return [];
  }
}

export async function markNotificationReadInFirestore(
  notifId: string,
  uid: string
): Promise<boolean> {
  if (!db || !notifId || !uid) return false;
  try {
    await updateDoc(doc(db, 'notifications', notifId), {
      readByUids: arrayUnion(uid),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
    return false;
  }
}

// ============================================================================
// CLINIC SETTINGS, CLINICAL CONFIG & USER PREFERENCES
// ============================================================================

export async function loadClinicSettingsFromFirestore(): Promise<ClinicSettings | null> {
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, 'clinicSettings', 'general'));
    return snap.exists() ? (snap.data() as ClinicSettings) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'clinicSettings/general');
    return null;
  }
}

export async function saveClinicSettingsInFirestore(settings: ClinicSettings): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'clinicSettings', 'general'), stripUndefinedFields(settings), {
      merge: true,
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'clinicSettings/general');
    return false;
  }
}

export async function loadClinicalConfigFromFirestore(): Promise<{
  departments?: DepartmentSetting[];
  doctors?: DoctorSetting[];
  branches?: ClinicBranch[];
} | null> {
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, 'clinicSettings', 'clinicalConfig'));
    return snap.exists()
      ? (snap.data() as {
          departments?: DepartmentSetting[];
          doctors?: DoctorSetting[];
          branches?: ClinicBranch[];
        })
      : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'clinicSettings/clinicalConfig');
    return null;
  }
}

export async function saveClinicalConfigInFirestore(cfg: {
  departments?: DepartmentSetting[];
  doctors?: DoctorSetting[];
  branches?: ClinicBranch[];
  updatedBy: string;
}): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(
      doc(db, 'clinicSettings', 'clinicalConfig'),
      stripUndefinedFields({
        ...cfg,
        updatedAt: new Date().toISOString(),
      }),
      { merge: true }
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'clinicSettings/clinicalConfig');
    return false;
  }
}

export async function loadClinicDefaultPreferencesFromFirestore(): Promise<Partial<AppPreferences> | null> {
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, 'clinicSettings', 'preferences'));
    return snap.exists() ? (snap.data() as Partial<AppPreferences>) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'clinicSettings/preferences');
    return null;
  }
}

export async function saveClinicDefaultPreferencesInFirestore(
  prefs: AppPreferences,
  updatedBy: string
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(
      doc(db, 'clinicSettings', 'preferences'),
      stripUndefinedFields({
        ...prefs,
        updatedBy,
        updatedAt: new Date().toISOString(),
      }),
      { merge: true }
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'clinicSettings/preferences');
    return false;
  }
}

export async function loadUserPreferencesFromFirestore(
  uid: string
): Promise<Partial<AppPreferences> | null> {
  if (!db || !uid) return null;
  try {
    const snap = await getDoc(doc(db, 'userPreferences', uid));
    return snap.exists() ? (snap.data() as Partial<AppPreferences>) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `userPreferences/${uid}`);
    return null;
  }
}

export async function saveUserPreferencesInFirestore(
  uid: string,
  prefs: AppPreferences
): Promise<boolean> {
  if (!db || !uid) return false;
  try {
    await setDoc(
      doc(db, 'userPreferences', uid),
      stripUndefinedFields({
        ...prefs,
        updatedAt: new Date().toISOString(),
      }),
      { merge: true }
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `userPreferences/${uid}`);
    return false;
  }
}

// ============================================================================
// ANALYTICS & PAGINATED BACKUP / STAGED RESTORE (PHASE 31)
// ============================================================================

export async function queryAnalyticsWindowFromFirestore(
  startDate: string,
  endDate: string,
  maxPerCollection: number = 200
): Promise<{
  appointments: Appointment[];
  invoices: Invoice[];
  payments: PaymentRecord[];
  refunds: BillingRefund[];
  expenses: Expense[];
  purchases: PurchaseOrder[];
  supplierPayments: SupplierPayment[];
}> {
  if (!db) {
    return {
      appointments: [],
      invoices: [],
      payments: [],
      refunds: [],
      expenses: [],
      purchases: [],
      supplierPayments: [],
    };
  }
  try {
    const rangeQuery = (colName: string, dateField: string = 'date') =>
      getDocs(
        query(
          collection(db, colName),
          where(dateField, '>=', startDate),
          where(dateField, '<=', endDate),
          limit(maxPerCollection)
        )
      ).catch(() => getDocs(query(collection(db, colName), limit(maxPerCollection))));

    const [aptSnap, invSnap, paySnap, refSnap, expSnap, poSnap, spaySnap] = await Promise.all([
      rangeQuery('appointments', 'date'),
      rangeQuery('invoices', 'date'),
      rangeQuery('payments', 'date'),
      rangeQuery('refunds', 'date'),
      rangeQuery('expenses', 'date'),
      rangeQuery('purchases', 'date'),
      rangeQuery('supplierPayments', 'date'),
    ]);

    return {
      appointments: aptSnap.docs.map((d) => d.data() as Appointment),
      invoices: invSnap.docs.map((d) => d.data() as Invoice),
      payments: paySnap.docs.map((d) => d.data() as PaymentRecord),
      refunds: refSnap.docs.map((d) => d.data() as BillingRefund),
      expenses: expSnap.docs.map((d) => d.data() as Expense),
      purchases: poSnap.docs.map((d) => d.data() as PurchaseOrder),
      supplierPayments: spaySnap.docs.map((d) => d.data() as SupplierPayment),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'analyticsWindow');
    return {
      appointments: [],
      invoices: [],
      payments: [],
      refunds: [],
      expenses: [],
      purchases: [],
      supplierPayments: [],
    };
  }
}

async function readCollectionPaginated(
  collectionName: string,
  pageSize: number,
  maxPages: number
): Promise<{ docs: Record<string, unknown>[]; truncated: boolean }> {
  const out: Record<string, unknown>[] = [];
  let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
  let truncated = false;

  for (let page = 0; page < maxPages; page++) {
    const constraints: QueryConstraint[] = cursor
      ? [startAfter(cursor), limit(pageSize)]
      : [limit(pageSize)];
    const snap = await getDocs(query(collection(db, collectionName), ...constraints));
    if (snap.empty) break;
    snap.docs.forEach((d) => {
      out.push({ id: d.id, ...(d.data() as Record<string, unknown>) });
    });
    if (snap.docs.length < pageSize) break;
    cursor = snap.docs[snap.docs.length - 1];
    if (page === maxPages - 1) truncated = true;
  }

  return { docs: out, truncated };
}

export async function exportClinicCollectionsPaginatedFromFirestore(params: {
  categories: BackupCategory[];
  adminUid: string;
  pageSize?: number;
  maxPagesPerCollection?: number;
  onProgress?: (label: string, completed: number, total: number) => void;
}): Promise<{
  datasets: Partial<Record<BackupCategory, unknown[]>>;
  pagination: {
    mode: 'firestore_cursor_paginated';
    pageSize: number;
    maxPagesPerCollection: number;
    truncatedCollections: string[];
  };
  warnings: string[];
}> {
  const pageSize = Math.min(250, Math.max(25, params.pageSize || 200));
  const maxPagesPerCollection = Math.min(30, Math.max(1, params.maxPagesPerCollection || 20));
  const datasets: Partial<Record<BackupCategory, unknown[]>> = {};
  const truncatedCollections: string[] = [];
  const warnings: string[] = [];

  const total = params.categories.length;
  for (let i = 0; i < total; i++) {
    const cat = params.categories[i];
    params.onProgress?.(`Exporting ${cat}`, i, total);

    try {
      if (cat === 'queueRecords') {
        const [slots, counters, schedules] = await Promise.all([
          readCollectionPaginated('appointmentSlots', pageSize, maxPagesPerCollection),
          readCollectionPaginated('queueCounters', pageSize, maxPagesPerCollection),
          readCollectionPaginated('doctorDaySchedules', pageSize, maxPagesPerCollection),
        ]);
        if (slots.truncated) truncatedCollections.push('appointmentSlots');
        if (counters.truncated) truncatedCollections.push('queueCounters');
        if (schedules.truncated) truncatedCollections.push('doctorDaySchedules');
        datasets[cat] = [
          ...slots.docs.map((d) => ({ ...d, _sourceCollection: 'appointmentSlots' })),
          ...counters.docs.map((d) => ({ ...d, _sourceCollection: 'queueCounters' })),
          ...schedules.docs.map((d) => ({ ...d, _sourceCollection: 'doctorDaySchedules' })),
        ];
      } else if (cat === 'visits') {
        const rootVisits = await readCollectionPaginated('visits', pageSize, maxPagesPerCollection);
        if (rootVisits.truncated) truncatedCollections.push('visits');
        const patList = datasets.patients
          ? (datasets.patients as Array<{ id?: string }>)
          : (await readCollectionPaginated('patients', pageSize, maxPagesPerCollection)).docs;
        const subVisits: Record<string, unknown>[] = [];
        for (const pat of patList) {
          if (!pat?.id) continue;
          const svSnap = await getDocs(
            query(collection(db, 'patients', String(pat.id), 'visits'), limit(200))
          ).catch(() => null);
          if (svSnap) {
            svSnap.docs.forEach((d) =>
              subVisits.push({
                id: d.id,
                _parentPatientDocId: pat.id,
                ...(d.data() as Record<string, unknown>),
              })
            );
          }
        }
        const merged = new Map<string, Record<string, unknown>>();
        rootVisits.docs.forEach((v) => merged.set(String(v.id), v));
        subVisits.forEach((v) => {
          if (!merged.has(String(v.id))) merged.set(String(v.id), v);
        });
        datasets[cat] = Array.from(merged.values());
      } else if (cat === 'staff') {
        const [staffDocs, userDocs, invDocs, permDocs] = await Promise.all([
          readCollectionPaginated('staff', pageSize, maxPagesPerCollection),
          readCollectionPaginated('users', pageSize, maxPagesPerCollection),
          readCollectionPaginated('staffInvitations', pageSize, maxPagesPerCollection),
          readCollectionPaginated('rolePermissions', pageSize, maxPagesPerCollection),
        ]);
        datasets[cat] = [
          ...staffDocs.docs.map((d) => ({ ...d, _sourceCollection: 'staff' })),
          ...userDocs.docs.map((d) => ({ ...d, _sourceCollection: 'users' })),
          ...invDocs.docs.map((d) => ({ ...d, _sourceCollection: 'staffInvitations' })),
          ...permDocs.docs.map((d) => ({ ...d, _sourceCollection: 'rolePermissions' })),
        ];
      } else if (cat === 'auditLogs') {
        const [audDocs, repDocs, bkpDocs] = await Promise.all([
          readCollectionPaginated('auditLogs', pageSize, maxPagesPerCollection),
          readCollectionPaginated('reportExports', pageSize, maxPagesPerCollection),
          readCollectionPaginated('backupHistory', pageSize, maxPagesPerCollection),
        ]);
        if (audDocs.truncated) truncatedCollections.push('auditLogs');
        datasets[cat] = [
          ...audDocs.docs.map((d) => ({ ...d, _sourceCollection: 'auditLogs' })),
          ...repDocs.docs.map((d) => ({ ...d, _sourceCollection: 'reportExports' })),
          ...bkpDocs.docs.map((d) => ({ ...d, _sourceCollection: 'backupHistory' })),
        ];
      } else if (cat === 'settings') {
        const [csSnap, adminPrefSnap] = await Promise.all([
          getDocs(query(collection(db, 'clinicSettings'), limit(50))).catch(() => null),
          params.adminUid
            ? getDoc(doc(db, 'userPreferences', params.adminUid)).catch(() => null)
            : Promise.resolve(null),
        ]);
        const settingsRows: Record<string, unknown>[] = [];
        csSnap?.docs.forEach((d) => {
          settingsRows.push({
            id: `clinicSettings-${d.id}`,
            _sourceCollection: 'clinicSettings',
            _docId: d.id,
            ...(d.data() as Record<string, unknown>),
          });
        });
        if (adminPrefSnap && adminPrefSnap.exists()) {
          settingsRows.push({
            id: `userPreferences-${params.adminUid}`,
            _sourceCollection: 'userPreferences',
            _docId: params.adminUid,
            ...(adminPrefSnap.data() as Record<string, unknown>),
          });
        }
        datasets[cat] = settingsRows;
      } else {
        const res = await readCollectionPaginated(cat, pageSize, maxPagesPerCollection);
        if (res.truncated) truncatedCollections.push(cat);
        datasets[cat] = res.docs;
      }
    } catch (catErr: any) {
      warnings.push(`Skipped or partial read on ${cat}: ${catErr?.message || 'permission/network notice'}`);
      datasets[cat] = datasets[cat] || [];
    }
  }
  params.onProgress?.('Complete', total, total);

  return {
    datasets,
    pagination: {
      mode: 'firestore_cursor_paginated',
      pageSize,
      maxPagesPerCollection,
      truncatedCollections,
    },
    warnings,
  };
}

export async function executeStagedRestoreBatchesInFirestore(params: {
  plan: RestoreExecutionPlan;
  backupId: string;
  adminUid: string;
  resolveDoctorMeta?: (doctorName: string, doctorId?: string) => { doctorId?: string; doctorName: string };
  defaultSlotDurationMinutes?: number;
  onProgress?: (progress: RestoreExecutionProgress) => void;
}): Promise<RestoreExecutionSummary> {
  if (!db) {
    throw new Error('Firestore connection is unavailable for backup restore.');
  }

  const writeOps: Array<{
    path: [string, ...string[]];
    data: Record<string, unknown>;
    kind: 'create' | 'update';
  }> = [];

  let skippedCount = 0;
  (Object.values(params.plan.skippedCountByCategory || {}) as number[]).forEach((c) => {
    skippedCount += Number(c) || 0;
  });

  const nowIso = new Date().toISOString();

  (Object.keys(params.plan.creationsByCategory) as BackupCategory[]).forEach((cat) => {
    if (IMMUTABLE_BACKUP_CATEGORIES.has(cat)) return;
    const rows = params.plan.creationsByCategory[cat] || [];
    for (const raw of rows) {
      const row = { ...raw };
      const sourceCol =
        typeof row._sourceCollection === 'string' && row._sourceCollection
          ? row._sourceCollection
          : cat;
      const docId = String(row._docId || row.id || row.uid || row.role || '');
      if (!docId) continue;
      delete row._sourceCollection;
      delete row._docId;

      if (cat === 'settings') {
        if (sourceCol === 'clinicSettings') {
          const cleanId = docId.replace(/^clinicSettings-/, '');
          writeOps.push({ path: ['clinicSettings', cleanId], data: stripUndefinedFields(row), kind: 'create' });
        }
        continue;
      }

      if (cat === 'visits' && typeof row._parentPatientDocId === 'string' && row._parentPatientDocId) {
        const pid = row._parentPatientDocId;
        delete row._parentPatientDocId;
        writeOps.push({ path: ['patients', pid, 'visits', docId], data: stripUndefinedFields(row), kind: 'create' });
        continue;
      }

      writeOps.push({
        path: [sourceCol, docId],
        data: stripUndefinedFields({ ...row, _restoredFromBackupId: params.backupId, _restoredAt: nowIso }),
        kind: 'create',
      });
    }
  });

  (Object.keys(params.plan.safeUpdatesByCategory) as BackupCategory[]).forEach((cat) => {
    const rows = params.plan.safeUpdatesByCategory[cat] || [];
    for (const raw of rows) {
      const row = { ...raw };
      const sourceCol =
        typeof row._sourceCollection === 'string' && row._sourceCollection
          ? row._sourceCollection
          : 'clinicSettings';
      const docId = String(row._docId || row.id || 'general').replace(/^clinicSettings-/, '').replace(/^userPreferences-/, '');
      delete row._sourceCollection;
      delete row._docId;
      if (sourceCol === 'clinicSettings') {
        writeOps.push({ path: ['clinicSettings', docId], data: stripUndefinedFields(row), kind: 'update' });
      } else if (sourceCol === 'userPreferences' && docId === params.adminUid) {
        writeOps.push({ path: ['userPreferences', docId], data: stripUndefinedFields(row), kind: 'update' });
      }
    }
  });

  const CHUNK_SIZE = 400;
  const totalBatches = Math.max(1, Math.ceil(writeOps.length / CHUNK_SIZE));
  let completedBatches = 0;
  let addedCount = 0;
  let updatedCount = 0;
  const errors: string[] = [];

  params.onProgress?.({
    stage: 'preparing',
    completedBatches: 0,
    totalBatches,
    addedCount: 0,
    updatedCount: 0,
    skippedCount,
    errorCount: 0,
  });

  for (let i = 0; i < writeOps.length; i += CHUNK_SIZE) {
    const chunk = writeOps.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    let chunkAdds = 0;
    let chunkUpdates = 0;

    for (const op of chunk) {
      const ref = doc(db, ...(op.path as [string, ...string[]]));
      batch.set(ref, op.data, { merge: op.kind === 'update' });
      if (op.kind === 'create') chunkAdds += 1;
      else chunkUpdates += 1;
    }

    try {
      await batch.commit();
      addedCount += chunkAdds;
      updatedCount += chunkUpdates;
    } catch (err: any) {
      errors.push(`Batch ${completedBatches + 1} failed: ${err?.message || 'Firestore write error'}`);
    }

    completedBatches += 1;
    params.onProgress?.({
      stage: completedBatches === totalBatches ? 'finalizing' : 'writing_batches',
      completedBatches,
      totalBatches,
      addedCount,
      updatedCount,
      skippedCount,
      errorCount: errors.length,
    });
  }

  return {
    status: errors.length > 0 ? 'Completed With Partial Errors' : 'Completed',
    backupId: params.backupId,
    addedCount,
    updatedCount,
    skippedDuplicates: skippedCount,
    completedBatches,
    totalBatches,
    errors,
    notes: `Staged restore schema=${BACKUP_SCHEMA_VERSION}: ${addedCount} created, ${updatedCount} updated, ${skippedCount} skipped/protected (${errors.length} batch errors).`,
  };
}

// ============================================================================
// PATIENT PORTAL, LINKING, CORRECTION REQUESTS & SCOPED WORKSPACE
// ============================================================================

export async function getPatientAccountFromFirestore(uid: string): Promise<PatientAccount | null> {
  if (!db || !uid) return null;
  try {
    const snap = await getDoc(doc(db, 'patientAccounts', uid));
    return snap.exists() ? (snap.data() as PatientAccount) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `patientAccounts/${uid}`);
    return null;
  }
}

export async function syncPatientAccountOnLogin(
  fbUser: FirebaseUser,
  displayNameOverride?: string
): Promise<PatientAccount> {
  const email = (fbUser.email || '').trim().toLowerCase();
  const nowIso = new Date().toISOString();
  const acctRef = doc(db, 'patientAccounts', fbUser.uid);

  try {
    const snap = await getDoc(acctRef);
    if (snap.exists()) {
      const existing = snap.data() as PatientAccount;
      const patch: Partial<PatientAccount> = {
        lastLogin: nowIso,
        ...(displayNameOverride ? { name: displayNameOverride.trim() } : {}),
      };
      await updateDoc(acctRef, stripUndefinedFields(patch)).catch(() => {});
      return { ...existing, ...patch };
    }

    const acct: PatientAccount = stripUndefinedFields({
      uid: fbUser.uid,
      email,
      name:
        displayNameOverride?.trim() ||
        fbUser.displayName ||
        (email ? email.split('@')[0] : 'Patient User'),
      status: 'unlinked',
      createdAt: nowIso,
      lastLogin: nowIso,
    });
    await setDoc(acctRef, acct);
    return acct;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `patientAccounts/${fbUser.uid}`);
    throw err;
  }
}

export async function listPatientAccountsFromFirestore(
  maxResults: number = 100
): Promise<PatientAccount[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'patientAccounts'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as PatientAccount);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientAccounts');
    return [];
  }
}

export async function listMyPatientLinkRequestsFromFirestore(
  uid: string
): Promise<PatientLinkRequest[]> {
  if (!db || !uid) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'patientLinkRequests'), where('patientUid', '==', uid), limit(50))
    );
    return snap.docs.map((d) => d.data() as PatientLinkRequest);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientLinkRequests');
    return [];
  }
}

export async function listAllPatientLinkRequestsFromFirestore(
  maxResults: number = 100
): Promise<PatientLinkRequest[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'patientLinkRequests'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as PatientLinkRequest);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientLinkRequests');
    return [];
  }
}

export async function submitPatientLinkRequestInFirestore(
  req: PatientLinkRequest
): Promise<boolean> {
  if (!db) return false;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'patientLinkRequests', req.id), stripUndefinedFields(req));
    batch.update(
      doc(db, 'patientAccounts', req.patientUid),
      stripUndefinedFields({
        status: 'pending_verification',
        claimedPatientCode: req.claimedPatientCode,
        claimedPhone: req.claimedPhone,
        claimedDobOrAge: req.claimedDobOrAge,
        linkRequestedAt: req.createdAt,
      })
    );
    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `patientLinkRequests/${req.id}`);
    return false;
  }
}

export async function approvePatientLinkInFirestore(params: {
  requestId: string;
  patientUid: string;
  patientDoc: Patient;
  reviewerUid: string;
  reviewerName: string;
  reviewNotes?: string;
}): Promise<void> {
  if (!db) throw new Error('Firestore unavailable.');
  const nowIso = new Date().toISOString();
  try {
    await runTransaction(db, async (tx) => {
      const lockRef = doc(db, 'patientLinkLocks', params.patientDoc.id);
      const lockSnap = await tx.get(lockRef);
      if (lockSnap.exists()) {
        const lockData = lockSnap.data() as { status?: string; portalUid?: string };
        if (lockData.status === 'active' && lockData.portalUid !== params.patientUid) {
          throw new Error('This patient profile is already linked to another active portal account.');
        }
      }

      tx.update(
        doc(db, 'patientLinkRequests', params.requestId),
        stripUndefinedFields({
          status: 'Approved',
          resolvedPatientDocId: params.patientDoc.id,
          resolvedPatientId: params.patientDoc.patientId,
          reviewedByUid: params.reviewerUid,
          reviewedByName: params.reviewerName,
          reviewNotes: params.reviewNotes || 'Verified against clinic registry',
          reviewedAt: nowIso,
        })
      );
      tx.update(
        doc(db, 'patientAccounts', params.patientUid),
        stripUndefinedFields({
          status: 'active',
          linkedPatientDocId: params.patientDoc.id,
          linkedPatientId: params.patientDoc.patientId,
          approvedByUid: params.reviewerUid,
          approvedByName: params.reviewerName,
          approvedAt: nowIso,
        })
      );
      tx.update(doc(db, 'patients', params.patientDoc.id), {
        portalUid: params.patientUid,
        updatedAt: nowIso,
      });
      tx.set(lockRef, {
        patientDocId: params.patientDoc.id,
        patientCode: params.patientDoc.patientId,
        portalUid: params.patientUid,
        status: 'active',
        linkedAt: nowIso,
        linkedByUid: params.reviewerUid,
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `patientLinkRequests/${params.requestId}`);
  }
}

export async function rejectPatientLinkInFirestore(params: {
  requestId: string;
  patientUid: string;
  reviewerUid: string;
  reviewerName: string;
  reason: string;
}): Promise<void> {
  if (!db) throw new Error('Firestore unavailable.');
  const nowIso = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    batch.update(
      doc(db, 'patientLinkRequests', params.requestId),
      stripUndefinedFields({
        status: 'Rejected',
        reviewedByUid: params.reviewerUid,
        reviewedByName: params.reviewerName,
        reviewNotes: params.reason,
        reviewedAt: nowIso,
      })
    );
    batch.update(
      doc(db, 'patientAccounts', params.patientUid),
      stripUndefinedFields({
        status: 'rejected',
        rejectionReason: params.reason,
        approvedAt: nowIso,
      })
    );
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `patientLinkRequests/${params.requestId}`);
  }
}

export async function updatePatientPortalAccessStatusInFirestore(params: {
  patientUid: string;
  linkedPatientDocId?: string;
  status: 'active' | 'suspended' | 'unlinked';
  reviewerUid: string;
  reviewerName: string;
  reason?: string;
}): Promise<void> {
  if (!db) throw new Error('Firestore unavailable.');
  const nowIso = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    batch.update(
      doc(db, 'patientAccounts', params.patientUid),
      stripUndefinedFields({
        status: params.status,
        ...(params.status === 'unlinked' ? { linkedPatientDocId: '', linkedPatientId: '' } : {}),
        ...(params.reason ? { rejectionReason: params.reason } : {}),
        reviewedByUid: params.reviewerUid,
        reviewedByName: params.reviewerName,
        updatedAt: nowIso,
      })
    );
    if (params.linkedPatientDocId) {
      batch.set(
        doc(db, 'patientLinkLocks', params.linkedPatientDocId),
        {
          patientDocId: params.linkedPatientDocId,
          portalUid: params.patientUid,
          status: params.status,
          linkedAt: nowIso,
        },
        { merge: true }
      );
      if (params.status === 'unlinked') {
        batch.update(doc(db, 'patients', params.linkedPatientDocId), {
          portalUid: '',
          updatedAt: nowIso,
        });
      }
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `patientAccounts/${params.patientUid}`);
  }
}

export async function loadPatientScopedWorkspaceFromFirestore(params: {
  uid: string;
  linkedPatientDocId: string;
  linkedPatientCode?: string;
}): Promise<{
  patient: Patient | null;
  appointments: Appointment[];
  consultations: Consultation[];
  invoices: Invoice[];
  payments: PaymentRecord[];
  refunds: BillingRefund[];
  slotLocks: AppointmentSlotRecord[];
  correctionRequests: PatientCorrectionRequest[];
  notifications: AppNotification[];
  followUps: FollowUpRecommendation[];
  communicationPreferences: PatientCommunicationPreferences;
  consents: PatientConsentRecord[];
  consentHistory: PatientConsentHistoryEntry[];
  documents: PatientDocumentRecord[];
  labResults: DiagnosticResultRecord[];
  imagingAppointments: ImagingAppointment[];
  imagingReports: ImagingReportRecord[];
  vaccinations: VaccinationRecord[];
  feedback: PatientFeedbackRecord[];
  complaints: PatientComplaintPortalView[];
  certificates: MedicalCertificateRecord[];
  externalRecords: ExternalMedicalRecord[];
  allergies: PatientAllergyRecord[];
  adverseReactions: AdverseDrugReactionRecord[];
  chronicConditions: ChronicConditionRecord[];
  monitoringPlans: DoctorMonitoringPlanRecord[];
  chronicReviews: ChronicReviewRecord[];
  selfMeasurements: PatientSelfMeasurementRecord[];
  safetyNotices: PatientPortalSafetyNotice[];
  dischargeSummaries: DischargeSummaryRecord[];
}> {
  const { uid, linkedPatientDocId, linkedPatientCode } = params;
  const emptyPrefs = createDefaultPatientCommunicationPreferences({
    patientUid: uid,
    patientDocId: linkedPatientDocId,
    patientCode: linkedPatientCode,
  });

  if (!db || !uid || !linkedPatientDocId) {
    return {
      patient: null,
      appointments: [],
      consultations: [],
      invoices: [],
      payments: [],
      refunds: [],
      slotLocks: [],
      correctionRequests: [],
      notifications: [],
      followUps: [],
      communicationPreferences: emptyPrefs,
      consents: [],
      consentHistory: [],
      documents: [],
      labResults: [],
      imagingAppointments: [],
      imagingReports: [],
      vaccinations: [],
      feedback: [],
      complaints: [],
      certificates: [],
      externalRecords: [],
      allergies: [],
      adverseReactions: [],
      chronicConditions: [],
      monitoringPlans: [],
      chronicReviews: [],
      selfMeasurements: [],
      safetyNotices: [],
      dischargeSummaries: [],
    };
  }

  const safeQuery = async <T>(colName: string, constraints: QueryConstraint[]): Promise<T[]> => {
    try {
      const snap = await getDocs(query(collection(db, colName), ...constraints));
      return snap.docs.map((d) => d.data() as T);
    } catch {
      return [];
    }
  };

  const [
    patSnap,
    appointments,
    consultations,
    invoices,
    payments,
    refunds,
    slotLocks,
    correctionRequests,
    notifications,
    followUps,
    prefsSnap,
    consents,
    consentHistory,
    documents,
    labResults,
    imagingAppointments,
    imagingReports,
    vaccinations,
    feedback,
    complaintsRaw,
    certificates,
    externalRecords,
    allergies,
    adverseReactions,
    chronicConditions,
    monitoringPlans,
    chronicReviews,
    selfMeasurements,
    safetyObservationsRaw,
    dischargeSummaries,
  ] = await Promise.all([
    getDoc(doc(db, 'patients', linkedPatientDocId)).catch(() => null),
    safeQuery<Appointment>('appointments', [where('patientId', '==', linkedPatientDocId), limit(100)]),
    safeQuery<Consultation>('consultations', [
      where('patientId', '==', linkedPatientDocId),
      where('prescriptionStatus', '==', 'Approved'),
      limit(100),
    ]),
    safeQuery<Invoice>('invoices', [where('patientId', '==', linkedPatientDocId), limit(100)]),
    safeQuery<PaymentRecord>('payments', [where('patientId', '==', linkedPatientDocId), limit(100)]),
    safeQuery<BillingRefund>('refunds', [where('patientId', '==', linkedPatientDocId), limit(100)]),
    safeQuery<AppointmentSlotRecord>('appointmentSlots', [limit(200)]),
    safeQuery<PatientCorrectionRequest>('patientCorrectionRequests', [
      where('patientUid', '==', uid),
      limit(50),
    ]),
    safeQuery<AppNotification>('notifications', [where('recipientUid', '==', uid), limit(100)]),
    safeQuery<FollowUpRecommendation>('followUps', [
      where('patientId', '==', linkedPatientDocId),
      limit(100),
    ]),
    getDoc(doc(db, 'patientCommunicationPreferences', uid)).catch(() => null),
    safeQuery<PatientConsentRecord>('patientConsents', [where('patientUid', '==', uid), limit(50)]),
    safeQuery<PatientConsentHistoryEntry>('patientConsentHistory', [
      where('patientUid', '==', uid),
      limit(100),
    ]),
    safeQuery<PatientDocumentRecord>('patientDocuments', [
      where('patientId', '==', linkedPatientDocId),
      where('status', '==', 'Active'),
      where('patientApproved', '==', true),
      where('accessClassification', '==', 'Patient Portal Approved'),
      limit(100),
    ]),
    safeQuery<DiagnosticResultRecord>('diagnosticResults', [
      where('patientId', '==', linkedPatientDocId),
      where('releasedToPatient', '==', true),
      limit(100),
    ]),
    safeQuery<ImagingAppointment>('imagingAppointments', [
      where('patientId', '==', linkedPatientDocId),
      limit(100),
    ]),
    safeQuery<ImagingReportRecord>('imagingReports', [
      where('patientId', '==', linkedPatientDocId),
      where('releasedToPatient', '==', true),
      limit(100),
    ]),
    safeQuery<VaccinationRecord>('vaccinationRecords', [
      where('patientId', '==', linkedPatientDocId),
      limit(100),
    ]),
    safeQuery<PatientFeedbackRecord>('patientFeedback', [where('patientUid', '==', uid), limit(100)]),
    safeQuery<PatientComplaintRecord>('patientComplaints', [
      where('patientUid', '==', uid),
      limit(100),
    ]),
    safeQuery<MedicalCertificateRecord>('medicalCertificates', [
      where('patientId', '==', linkedPatientDocId),
      where('status', 'in', ['Issued', 'Revoked']),
      limit(100),
    ]),
    safeQuery<ExternalMedicalRecord>('externalMedicalRecords', [
      where('patientId', '==', linkedPatientDocId),
      limit(100),
    ]),
    safeQuery<PatientAllergyRecord>('patientAllergies', [
      where('patientId', '==', linkedPatientDocId),
      limit(100),
    ]),
    safeQuery<AdverseDrugReactionRecord>('adverseDrugReactions', [
      where('patientId', '==', linkedPatientDocId),
      limit(100),
    ]),
    safeQuery<ChronicConditionRecord>('chronicConditions', [
      where('patientId', '==', linkedPatientDocId),
      where('releaseToPatientPortal', '==', true),
      limit(100),
    ]),
    safeQuery<DoctorMonitoringPlanRecord>('monitoringPlans', [
      where('patientId', '==', linkedPatientDocId),
      where('releaseToPatientPortal', '==', true),
      limit(100),
    ]),
    safeQuery<ChronicReviewRecord>('chronicReviews', [
      where('patientId', '==', linkedPatientDocId),
      where('releaseToPatientPortal', '==', true),
      limit(100),
    ]),
    safeQuery<PatientSelfMeasurementRecord>('patientSelfMeasurements', [
      where('createdByUid', '==', uid),
      limit(200),
    ]),
    safeQuery<ClinicalSafetyObservationRecord>('clinicalSafetyObservations', [
      where('patientId', '==', linkedPatientDocId),
      where('doctorConfirmed', '==', true),
      where('releasedToPatient', '==', true),
      where('patientInstructionsApproved', '==', true),
      limit(100),
    ]),
    safeQuery<DischargeSummaryRecord>('dischargeSummaries', [
      where('patientId', '==', linkedPatientDocId),
      where('status', '==', 'Approved'),
      limit(100),
    ]),
  ]);

  const rawPrefs = prefsSnap && prefsSnap.exists() ? (prefsSnap.data() as PatientCommunicationPreferences) : undefined;
  const communicationPreferences = normalizePatientCommunicationPreferences(
    rawPrefs,
    uid,
    linkedPatientDocId,
    linkedPatientCode
  );

  return {
    patient: patSnap && patSnap.exists() ? (patSnap.data() as Patient) : null,
    appointments,
    consultations,
    invoices,
    payments,
    refunds,
    slotLocks,
    correctionRequests,
    notifications,
    followUps,
    communicationPreferences,
    consents,
    consentHistory,
    documents,
    labResults,
    imagingAppointments,
    imagingReports,
    vaccinations,
    feedback,
    complaints: complaintsRaw.map((c) => sanitizeComplaintForPatient(c)),
    certificates,
    externalRecords,
    allergies,
    adverseReactions,
    chronicConditions,
    monitoringPlans,
    chronicReviews,
    selfMeasurements,
    safetyNotices: safetyObservationsRaw
      .map((obs) => sanitizeSafetyRecordForPatientPortal(obs))
      .filter((notice): notice is NonNullable<typeof notice> => Boolean(notice)),
    dischargeSummaries,
  };
}

export async function updateOwnPatientContactInFirestore(
  patientDocId: string,
  sanitized: Partial<Patient>
): Promise<boolean> {
  if (!db || !patientDocId) return false;
  try {
    await updateDoc(
      doc(db, 'patients', patientDocId),
      stripUndefinedFields({
        ...sanitized,
        updatedAt: new Date().toISOString(),
      })
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `patients/${patientDocId}`);
    return false;
  }
}

export async function createPatientSlotAndAppointmentInFirestore(params: {
  appointment: Appointment;
  slotLocks: AppointmentSlotRecord[];
  scheduleInterval?: DoctorDayScheduleInterval;
  doctorId?: string;
}): Promise<boolean> {
  if (!db) return false;
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'appointments', params.appointment.id),
      stripUndefinedFields(params.appointment)
    );
    for (const lock of params.slotLocks) {
      batch.set(doc(db, 'appointmentSlots', lock.id), stripUndefinedFields(lock));
    }
    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `appointments/${params.appointment.id}`);
    return false;
  }
}

export async function syncSlotLockFromStaffAppointment(params: {
  doctorName: string;
  date: string;
  time: string;
  status: 'Booked' | 'Available';
  appointmentId?: string;
}): Promise<boolean> {
  if (!db || !isValidClinicDateString(params.date)) return false;
  const slotId = buildAppointmentSlotId(params.doctorName, params.date, params.time);
  try {
    await setDoc(
      doc(db, 'appointmentSlots', slotId),
      stripUndefinedFields({
        id: slotId,
        doctorName: params.doctorName,
        date: params.date,
        time: params.time,
        status: params.status,
        ...(params.appointmentId ? { appointmentId: params.appointmentId } : {}),
        updatedAt: new Date().toISOString(),
      }),
      { merge: true }
    );
    return true;
  } catch {
    return false;
  }
}

export async function requestAppointmentCancellationInFirestore(
  appointmentId: string,
  cleanReason: string
): Promise<boolean> {
  if (!db || !appointmentId) return false;
  try {
    await updateDoc(doc(db, 'appointments', appointmentId), {
      cancellationRequested: true,
      cancellationReason: cleanReason,
      cancellationRequestedAt: new Date().toISOString(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `appointments/${appointmentId}`);
    return false;
  }
}

export async function submitPatientCorrectionRequestInFirestore(
  req: PatientCorrectionRequest
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'patientCorrectionRequests', req.id), stripUndefinedFields(req));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `patientCorrectionRequests/${req.id}`);
    return false;
  }
}

export async function listAllCorrectionRequestsFromFirestore(
  maxResults: number = 100
): Promise<PatientCorrectionRequest[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'patientCorrectionRequests'), limit(maxResults))
    );
    return snap.docs.map((d) => d.data() as PatientCorrectionRequest);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientCorrectionRequests');
    return [];
  }
}

export async function reviewCorrectionRequestInFirestore(params: {
  requestId: string;
  decision: 'Approved' | 'Rejected';
  reviewerName: string;
  reviewNotes: string;
  patientDocId?: string;
  patientUpdates?: Partial<Patient>;
}): Promise<boolean> {
  if (!db) return false;
  const nowIso = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    batch.update(
      doc(db, 'patientCorrectionRequests', params.requestId),
      stripUndefinedFields({
        status: params.decision,
        reviewedByName: params.reviewerName,
        reviewNotes: params.reviewNotes,
        reviewedAt: nowIso,
      })
    );
    if (
      params.decision === 'Approved' &&
      params.patientDocId &&
      params.patientUpdates &&
      Object.keys(params.patientUpdates).length > 0
    ) {
      batch.update(
        doc(db, 'patients', params.patientDocId),
        stripUndefinedFields({
          ...params.patientUpdates,
          updatedAt: nowIso,
          updatedBy: params.reviewerName,
        })
      );
    }
    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `patientCorrectionRequests/${params.requestId}`);
    return false;
  }
}

// ============================================================================
// PHASE 29: COMMUNICATION PREFERENCES, CONSENTS & HISTORY
// ============================================================================

export async function savePatientCommPreferencesInFirestore(
  prefs: PatientCommunicationPreferences
): Promise<boolean> {
  if (!db || !prefs.patientUid) return false;
  try {
    await setDoc(
      doc(db, 'patientCommunicationPreferences', prefs.patientUid),
      stripUndefinedFields(prefs),
      { merge: true }
    );
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `patientCommunicationPreferences/${prefs.patientUid}`
    );
    return false;
  }
}

export async function listPatientCommPreferencesForStaffFromFirestore(
  maxResults: number = 150
): Promise<PatientCommunicationPreferences[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'patientCommunicationPreferences'), limit(maxResults))
    );
    return snap.docs.map((d) => d.data() as PatientCommunicationPreferences);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientCommunicationPreferences');
    return [];
  }
}

export async function savePatientConsentChangeInFirestore(params: {
  record: PatientConsentRecord;
  historyEntry: PatientConsentHistoryEntry;
}): Promise<boolean> {
  if (!db) return false;
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'patientConsents', params.record.id),
      stripUndefinedFields(params.record),
      { merge: true }
    );
    batch.set(
      doc(db, 'patientConsentHistory', params.historyEntry.id),
      stripUndefinedFields(params.historyEntry)
    );
    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `patientConsents/${params.record.id}`);
    return false;
  }
}

export async function listPatientConsentsForStaffFromFirestore(
  maxResults: number = 150
): Promise<PatientConsentRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'patientConsents'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as PatientConsentRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientConsents');
    return [];
  }
}

export async function listPatientConsentHistoryForStaffFromFirestore(
  maxResults: number = 200
): Promise<PatientConsentHistoryEntry[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'patientConsentHistory'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as PatientConsentHistoryEntry);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientConsentHistory');
    return [];
  }
}

export async function createCommunicationHistoryInFirestore(
  rec: CommunicationHistoryRecord
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'communicationHistory', rec.id), stripUndefinedFields(rec));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `communicationHistory/${rec.id}`);
    return false;
  }
}

export async function listCommunicationHistoryFromFirestore(
  maxResults: number = 200
): Promise<CommunicationHistoryRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'communicationHistory'), orderBy('createdAt', 'desc'), limit(maxResults))
    );
    return snap.docs.map((d) => d.data() as CommunicationHistoryRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'communicationHistory');
    return [];
  }
}

export async function markCommunicationHistoryStatusInFirestore(params: {
  commId: string;
  deliveryStatus: CommunicationHistoryRecord['deliveryStatus'];
  updatedAt: string;
}): Promise<boolean> {
  if (!db || !params.commId) return false;
  try {
    await updateDoc(doc(db, 'communicationHistory', params.commId), {
      deliveryStatus: params.deliveryStatus,
      updatedAt: params.updatedAt,
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `communicationHistory/${params.commId}`);
    return false;
  }
}

export async function correctCommunicationMetadataInFirestore(
  updated: CommunicationHistoryRecord
): Promise<boolean> {
  if (!db) return false;
  try {
    await updateDoc(
      doc(db, 'communicationHistory', updated.id),
      stripUndefinedFields({
        deliveryStatus: updated.deliveryStatus,
        notes: updated.notes,
        metadataCorrections: updated.metadataCorrections,
        updatedAt: updated.updatedAt,
      })
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `communicationHistory/${updated.id}`);
    return false;
  }
}

// ============================================================================
// PHASE 30: PATIENT DOCUMENTS & DOCUMENT AUDIT EVENTS
// ============================================================================

export async function listPatientDocumentsForStaffFromFirestore(
  role?: StaffRole,
  maxResults: number = 150
): Promise<PatientDocumentRecord[]> {
  if (!db || !role || role === 'Pharmacist' || role === 'Accountant') return [];
  try {
    const constraints: QueryConstraint[] = [];
    if (role === 'Receptionist') {
      constraints.push(
        where('status', '==', 'Active'),
        where('accessClassification', '==', 'Reception Administrative')
      );
    } else if (role === 'Doctor') {
      constraints.push(where('status', 'in', ['Active', 'Archived']));
    }
    constraints.push(limit(maxResults));
    const snap = await getDocs(query(collection(db, 'patientDocuments'), ...constraints));
    return snap.docs.map((d) => d.data() as PatientDocumentRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientDocuments');
    return [];
  }
}

export async function createPatientDocumentWithAuditInFirestore(params: {
  document: PatientDocumentRecord;
  auditEvent: PatientDocumentAuditEvent;
}): Promise<boolean> {
  if (!db) return false;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'patientDocuments', params.document.id), stripUndefinedFields(params.document));
    batch.set(
      doc(db, 'patientDocumentEvents', params.auditEvent.id),
      stripUndefinedFields(params.auditEvent)
    );
    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `patientDocuments/${params.document.id}`);
    return false;
  }
}

export async function updatePatientDocumentWithAuditInFirestore(params: {
  updatedDoc: PatientDocumentRecord;
  auditEvent: PatientDocumentAuditEvent;
}): Promise<boolean> {
  if (!db) return false;
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'patientDocuments', params.updatedDoc.id),
      stripUndefinedFields(params.updatedDoc),
      { merge: true }
    );
    batch.set(
      doc(db, 'patientDocumentEvents', params.auditEvent.id),
      stripUndefinedFields(params.auditEvent)
    );
    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `patientDocuments/${params.updatedDoc.id}`);
    return false;
  }
}

export async function appendDocumentAuditEventInFirestore(
  event: PatientDocumentAuditEvent
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'patientDocumentEvents', event.id), stripUndefinedFields(event));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `patientDocumentEvents/${event.id}`);
    return false;
  }
}

export async function listDocumentAuditEventsForStaffFromFirestore(
  role?: StaffRole,
  maxResults: number = 200
): Promise<PatientDocumentAuditEvent[]> {
  if (!db || (role !== 'Admin' && role !== 'Doctor')) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'patientDocumentEvents'), orderBy('timestamp', 'desc'), limit(maxResults))
    );
    return snap.docs.map((d) => d.data() as PatientDocumentAuditEvent);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientDocumentEvents');
    return [];
  }
}

// ============================================================================
// PHASE 34-35: DIAGNOSTIC LABORATORY, QC & CRITICAL RESULT ALERTS
// ============================================================================

export async function listDiagnosticCatalogFromFirestore(): Promise<{
  tests: DiagnosticTestCatalogItem[];
  packages: DiagnosticTestPackage[];
}> {
  if (!db) return { tests: [], packages: [] };
  try {
    const [testsSnap, pkgsSnap] = await Promise.all([
      getDocs(query(collection(db, 'diagnosticTests'), limit(200))),
      getDocs(query(collection(db, 'diagnosticPackages'), limit(100))),
    ]);
    return {
      tests: testsSnap.docs.map((d) => d.data() as DiagnosticTestCatalogItem),
      packages: pkgsSnap.docs.map((d) => d.data() as DiagnosticTestPackage),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'diagnosticTests');
    return { tests: [], packages: [] };
  }
}

export async function upsertDiagnosticTestInFirestore(
  item: DiagnosticTestCatalogItem
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'diagnosticTests', item.id), stripUndefinedFields(item), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `diagnosticTests/${item.id}`);
    return false;
  }
}

export async function upsertDiagnosticPackageInFirestore(
  pkg: DiagnosticTestPackage
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'diagnosticPackages', pkg.id), stripUndefinedFields(pkg), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `diagnosticPackages/${pkg.id}`);
    return false;
  }
}

export async function listDiagnosticOrdersFromFirestore(
  role?: StaffRole,
  maxResults: number = 150
): Promise<DiagnosticOrder[]> {
  if (!db || role === 'Accountant') return [];
  try {
    const snap = await getDocs(query(collection(db, 'diagnosticOrders'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as DiagnosticOrder);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'diagnosticOrders');
    return [];
  }
}

export async function createDiagnosticOrderInFirestore(order: DiagnosticOrder): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'diagnosticOrders', order.id), stripUndefinedFields(order));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `diagnosticOrders/${order.id}`);
    return false;
  }
}

export async function updateDiagnosticOrderInFirestore(order: DiagnosticOrder): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'diagnosticOrders', order.id), stripUndefinedFields(order), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `diagnosticOrders/${order.id}`);
    return false;
  }
}

export async function listDiagnosticSamplesFromFirestore(
  role?: StaffRole,
  maxResults: number = 200
): Promise<DiagnosticSample[]> {
  if (!db || role === 'Accountant') return [];
  try {
    const snap = await getDocs(query(collection(db, 'diagnosticSamples'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as DiagnosticSample);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'diagnosticSamples');
    return [];
  }
}

export async function upsertDiagnosticSampleWithOrderSyncInFirestore(params: {
  sample: DiagnosticSample;
  nextOrderStatus: DiagnosticOrder['status'];
  updatedAt: string;
}): Promise<boolean> {
  if (!db) return false;
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'diagnosticSamples', params.sample.id),
      stripUndefinedFields(params.sample),
      { merge: true }
    );
    batch.update(doc(db, 'diagnosticOrders', params.sample.orderId), {
      status: params.nextOrderStatus,
      updatedAt: params.updatedAt,
    });
    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `diagnosticSamples/${params.sample.id}`);
    return false;
  }
}

export async function listDiagnosticResultsFromFirestore(params: {
  role?: StaffRole;
  labAuthorized?: boolean;
  maxResults?: number;
}): Promise<DiagnosticResultRecord[]> {
  const { role, labAuthorized, maxResults = 150 } = params;
  if (!db || role === 'Accountant') return [];
  if (role === 'Pharmacist' && !labAuthorized) return [];
  try {
    const constraints: QueryConstraint[] = [];
    if (role === 'Receptionist') {
      constraints.push(where('verificationStatus', 'in', ['Verified', 'Amended']));
    }
    constraints.push(limit(maxResults));
    const snap = await getDocs(query(collection(db, 'diagnosticResults'), ...constraints));
    return snap.docs.map((d) => d.data() as DiagnosticResultRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'diagnosticResults');
    return [];
  }
}

export async function saveDiagnosticResultWithOrderSyncInFirestore(params: {
  result: DiagnosticResultRecord;
  nextOrderStatus: DiagnosticOrder['status'];
}): Promise<boolean> {
  if (!db) return false;
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'diagnosticResults', params.result.id),
      stripUndefinedFields(params.result),
      { merge: true }
    );
    batch.update(doc(db, 'diagnosticOrders', params.result.orderId), {
      status: params.nextOrderStatus,
      updatedAt: params.result.updatedAt,
    });
    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `diagnosticResults/${params.result.id}`);
    return false;
  }
}

export async function listDiagnosticQcConfigsFromFirestore(
  role?: StaffRole,
  labAuthorized?: boolean,
  maxResults: number = 100
): Promise<DiagnosticQcConfig[]> {
  if (!db || role === 'Accountant' || role === 'Receptionist') return [];
  if (role === 'Pharmacist' && !labAuthorized) return [];
  try {
    const snap = await getDocs(query(collection(db, 'diagnosticQcConfigs'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as DiagnosticQcConfig);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'diagnosticQcConfigs');
    return [];
  }
}

export async function upsertDiagnosticQcConfigInFirestore(
  cfg: DiagnosticQcConfig
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'diagnosticQcConfigs', cfg.id), stripUndefinedFields(cfg), {
      merge: true,
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `diagnosticQcConfigs/${cfg.id}`);
    return false;
  }
}

export async function listDiagnosticQcRecordsFromFirestore(
  role?: StaffRole,
  labAuthorized?: boolean,
  maxResults: number = 200
): Promise<DiagnosticQcRecord[]> {
  if (!db || role === 'Accountant' || role === 'Receptionist') return [];
  if (role === 'Pharmacist' && !labAuthorized) return [];
  try {
    const snap = await getDocs(query(collection(db, 'diagnosticQcRecords'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as DiagnosticQcRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'diagnosticQcRecords');
    return [];
  }
}

export async function upsertDiagnosticQcRecordInFirestore(
  rec: DiagnosticQcRecord
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'diagnosticQcRecords', rec.id), stripUndefinedFields(rec), {
      merge: true,
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `diagnosticQcRecords/${rec.id}`);
    return false;
  }
}

export async function listCriticalResultAlertsFromFirestore(
  role?: StaffRole,
  labAuthorized?: boolean,
  maxResults: number = 150
): Promise<CriticalResultAlert[]> {
  if (!db || role === 'Accountant' || role === 'Receptionist') return [];
  if (role === 'Pharmacist' && !labAuthorized) return [];
  try {
    const snap = await getDocs(query(collection(db, 'diagnosticCriticalAlerts'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as CriticalResultAlert);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'diagnosticCriticalAlerts');
    return [];
  }
}

export async function upsertCriticalResultAlertWithResultSyncInFirestore(params: {
  alert: CriticalResultAlert;
  resultSync?: Partial<DiagnosticResultRecord>;
}): Promise<boolean> {
  if (!db) return false;
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'diagnosticCriticalAlerts', params.alert.id),
      stripUndefinedFields(params.alert),
      { merge: true }
    );
    if (params.resultSync && params.alert.resultId) {
      batch.set(
        doc(db, 'diagnosticResults', params.alert.resultId),
        stripUndefinedFields(params.resultSync),
        { merge: true }
      );
    }
    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `diagnosticCriticalAlerts/${params.alert.id}`
    );
    return false;
  }
}

export async function loadLabSafetyPolicyFromFirestore(): Promise<CriticalEscalationPolicy | null> {
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, 'clinicSettings', 'labSafetyPolicy'));
    return snap.exists() ? (snap.data() as CriticalEscalationPolicy) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'clinicSettings/labSafetyPolicy');
    return null;
  }
}

export async function saveLabSafetyPolicyInFirestore(
  policy: CriticalEscalationPolicy
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'clinicSettings', 'labSafetyPolicy'), stripUndefinedFields(policy), {
      merge: true,
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'clinicSettings/labSafetyPolicy');
    return false;
  }
}

// ============================================================================
// PHASE 36: RADIOLOGY & IMAGING MANAGEMENT
// ============================================================================

export async function listImagingTestsFromFirestore(
  _role?: StaffRole,
  maxResults: number = 150
): Promise<ImagingTestCatalogItem[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'imagingTests'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as ImagingTestCatalogItem);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'imagingTests');
    return [];
  }
}

export async function upsertImagingTestInFirestore(item: ImagingTestCatalogItem): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'imagingTests', item.id), stripUndefinedFields(item), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `imagingTests/${item.id}`);
    return false;
  }
}

export async function listImagingOrdersFromFirestore(
  role?: StaffRole,
  maxResults: number = 150
): Promise<ImagingOrder[]> {
  if (!db || role === 'Accountant' || role === 'Pharmacist') return [];
  try {
    const snap = await getDocs(query(collection(db, 'imagingOrders'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as ImagingOrder);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'imagingOrders');
    return [];
  }
}

export async function createImagingOrderInFirestore(order: ImagingOrder): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'imagingOrders', order.id), stripUndefinedFields(order));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `imagingOrders/${order.id}`);
    return false;
  }
}

export async function updateImagingOrderInFirestore(order: ImagingOrder): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'imagingOrders', order.id), stripUndefinedFields(order), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `imagingOrders/${order.id}`);
    return false;
  }
}

export async function listImagingAppointmentsFromFirestore(
  role?: StaffRole,
  maxResults: number = 200
): Promise<ImagingAppointment[]> {
  if (!db || role === 'Accountant' || role === 'Pharmacist') return [];
  try {
    const snap = await getDocs(query(collection(db, 'imagingAppointments'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as ImagingAppointment);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'imagingAppointments');
    return [];
  }
}

export async function upsertImagingAppointmentWithOrderSyncInFirestore(params: {
  appointment: ImagingAppointment;
  orderUpdate?: Partial<ImagingOrder>;
}): Promise<boolean> {
  if (!db) return false;
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'imagingAppointments', params.appointment.id),
      stripUndefinedFields(params.appointment),
      { merge: true }
    );
    if (params.orderUpdate && params.appointment.orderId) {
      batch.set(
        doc(db, 'imagingOrders', params.appointment.orderId),
        stripUndefinedFields(params.orderUpdate),
        { merge: true }
      );
    }
    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `imagingAppointments/${params.appointment.id}`
    );
    return false;
  }
}

export async function listImagingReportsFromFirestore(params: {
  role?: StaffRole;
  labAuthorized?: boolean;
  maxResults?: number;
}): Promise<ImagingReportRecord[]> {
  const { role, labAuthorized, maxResults = 150 } = params;
  if (!db || role === 'Accountant') return [];
  if (role === 'Pharmacist' && !labAuthorized) return [];
  try {
    const constraints: QueryConstraint[] = [];
    if (role === 'Receptionist') {
      constraints.push(where('verificationStatus', 'in', ['Verified', 'Amended']));
    }
    constraints.push(limit(maxResults));
    const snap = await getDocs(query(collection(db, 'imagingReports'), ...constraints));
    return snap.docs.map((d) => d.data() as ImagingReportRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'imagingReports');
    return [];
  }
}

export async function saveImagingReportWithOrderSyncInFirestore(params: {
  report: ImagingReportRecord;
  orderUpdate?: Partial<ImagingOrder>;
}): Promise<boolean> {
  if (!db) return false;
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'imagingReports', params.report.id),
      stripUndefinedFields(params.report),
      { merge: true }
    );
    if (params.orderUpdate && params.report.orderId) {
      batch.set(
        doc(db, 'imagingOrders', params.report.orderId),
        stripUndefinedFields(params.orderUpdate),
        { merge: true }
      );
    }
    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `imagingReports/${params.report.id}`);
    return false;
  }
}

// ============================================================================
// PHASE 38-41: REFERRALS, CARE PLANS, PROCEDURES & VACCINATIONS
// ============================================================================

export async function listSpecialistDirectoryFromFirestore(
  maxResults: number = 100
): Promise<SpecialistDirectoryEntry[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'specialistDirectory'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as SpecialistDirectoryEntry);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'specialistDirectory');
    return [];
  }
}

export async function upsertSpecialistDirectoryEntryInFirestore(
  entry: SpecialistDirectoryEntry
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'specialistDirectory', entry.id), stripUndefinedFields(entry), {
      merge: true,
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `specialistDirectory/${entry.id}`);
    return false;
  }
}

export async function listClinicalReferralsFromFirestore(
  role?: StaffRole,
  maxResults: number = 150
): Promise<ClinicalReferralRecord[]> {
  if (!db || role === 'Accountant' || role === 'Pharmacist') return [];
  try {
    const snap = await getDocs(query(collection(db, 'clinicalReferrals'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as ClinicalReferralRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'clinicalReferrals');
    return [];
  }
}

export async function createClinicalReferralInFirestore(
  rec: ClinicalReferralRecord
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'clinicalReferrals', rec.id), stripUndefinedFields(rec));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `clinicalReferrals/${rec.id}`);
    return false;
  }
}

export async function updateClinicalReferralInFirestore(
  id: string,
  patch: Partial<ClinicalReferralRecord>
): Promise<boolean> {
  if (!db || !id) return false;
  try {
    await updateDoc(doc(db, 'clinicalReferrals', id), stripUndefinedFields(patch));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `clinicalReferrals/${id}`);
    return false;
  }
}

export async function listClinicalCarePlansFromFirestore(
  role?: StaffRole,
  maxResults: number = 150
): Promise<ClinicalCarePlanRecord[]> {
  if (!db || role === 'Accountant' || role === 'Pharmacist') return [];
  try {
    const snap = await getDocs(query(collection(db, 'clinicalCarePlans'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as ClinicalCarePlanRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'clinicalCarePlans');
    return [];
  }
}

export async function createClinicalCarePlanInFirestore(
  plan: ClinicalCarePlanRecord
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'clinicalCarePlans', plan.id), stripUndefinedFields(plan));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `clinicalCarePlans/${plan.id}`);
    return false;
  }
}

export async function updateClinicalCarePlanInFirestore(
  id: string,
  patch: Partial<ClinicalCarePlanRecord>
): Promise<boolean> {
  if (!db || !id) return false;
  try {
    await updateDoc(doc(db, 'clinicalCarePlans', id), stripUndefinedFields(patch));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `clinicalCarePlans/${id}`);
    return false;
  }
}

export async function listClinicalProceduresFromFirestore(
  role?: StaffRole,
  maxResults: number = 150
): Promise<ClinicalProcedureRecord[]> {
  if (!db || role === 'Accountant') return [];
  try {
    const snap = await getDocs(query(collection(db, 'clinicalProcedures'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as ClinicalProcedureRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'clinicalProcedures');
    return [];
  }
}

export async function createClinicalProcedureInFirestore(
  rec: ClinicalProcedureRecord
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'clinicalProcedures', rec.id), stripUndefinedFields(rec));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `clinicalProcedures/${rec.id}`);
    return false;
  }
}

export async function updateClinicalProcedureInFirestore(
  id: string,
  patch: Partial<ClinicalProcedureRecord>
): Promise<boolean> {
  if (!db || !id) return false;
  try {
    await updateDoc(doc(db, 'clinicalProcedures', id), stripUndefinedFields(patch));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `clinicalProcedures/${id}`);
    return false;
  }
}

export async function listProcedureCatalogueFromFirestore(
  maxResults: number = 100
): Promise<ProcedureCatalogueItem[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'procedureCatalogue'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as ProcedureCatalogueItem);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'procedureCatalogue');
    return [];
  }
}

export async function saveProcedureCatalogueItemInFirestore(
  item: ProcedureCatalogueItem
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'procedureCatalogue', item.id), stripUndefinedFields(item), {
      merge: true,
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `procedureCatalogue/${item.id}`);
    return false;
  }
}

export async function listVaccineCatalogueFromFirestore(
  maxResults: number = 100
): Promise<VaccineCatalogueItem[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'vaccineCatalogue'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as VaccineCatalogueItem);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'vaccineCatalogue');
    return [];
  }
}

export async function saveVaccineCatalogueItemInFirestore(
  item: VaccineCatalogueItem
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'vaccineCatalogue', item.id), stripUndefinedFields(item), {
      merge: true,
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `vaccineCatalogue/${item.id}`);
    return false;
  }
}

export async function listVaccinationRecordsFromFirestore(
  role?: StaffRole,
  maxResults: number = 200
): Promise<VaccinationRecord[]> {
  if (!db || role === 'Accountant') return [];
  try {
    const snap = await getDocs(query(collection(db, 'vaccinationRecords'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as VaccinationRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'vaccinationRecords');
    return [];
  }
}

export async function createVaccinationRecordInFirestore(
  rec: VaccinationRecord
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'vaccinationRecords', rec.id), stripUndefinedFields(rec));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `vaccinationRecords/${rec.id}`);
    return false;
  }
}

export async function updateVaccinationRecordInFirestore(
  id: string,
  patch: Partial<VaccinationRecord>
): Promise<boolean> {
  if (!db || !id) return false;
  try {
    await updateDoc(doc(db, 'vaccinationRecords', id), stripUndefinedFields(patch));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `vaccinationRecords/${id}`);
    return false;
  }
}

export async function administerVaccinationInFirestore(params: {
  recordId: string;
  batchId: string;
  actor: VaccinationActor;
  doctorAuthorizer: VaccinationActor;
  manufacturer?: string;
  administrationSite: string;
  route?: VaccineAdministrationRoute;
  doseVolumeMl?: string;
  screeningObservations?: string;
  clinicalNotes?: string;
  currentDateStr: string;
}): Promise<{
  updatedRecord: VaccinationRecord;
  updatedBatch: MedicineBatch;
  updatedMedicine?: Medicine;
  stockMovement: any;
}> {
  if (!db) throw new Error('Firestore connection unavailable.');
  try {
    return await runTransaction(db, async (tx) => {
      const recRef = doc(db, 'vaccinationRecords', params.recordId);
      const batchRef = doc(db, 'medicineBatches', params.batchId);
      const [recSnap, batchSnap] = await Promise.all([tx.get(recRef), tx.get(batchRef)]);
      if (!recSnap.exists()) throw new Error('Vaccination record not found in Firestore.');
      if (!batchSnap.exists()) {
        throw new Error(`Vaccine batch (${params.batchId}) not found in Firestore.`);
      }
      const existing = recSnap.data() as VaccinationRecord;
      const batch = batchSnap.data() as MedicineBatch;
      const medRef = doc(db, 'medicines', batch.medicineId);
      const medSnap = await tx.get(medRef);
      const medicine = medSnap.exists() ? (medSnap.data() as Medicine) : null;

      const nowIso = new Date().toISOString();
      const updatedRecord = validateAndRecordAdministration({
        record: existing,
        actor: params.actor,
        doctorAuthorizer: params.doctorAuthorizer,
        batch,
        manufacturer: params.manufacturer,
        administeredAt: nowIso,
        administrationSite: params.administrationSite,
        route: params.route,
        doseVolumeMl: params.doseVolumeMl,
        screeningObservations: params.screeningObservations,
        clinicalNotes: params.clinicalNotes,
        currentDateStr: params.currentDateStr,
      });

      const deduction = buildVaccinationStockDeduction({
        record: updatedRecord,
        batch,
        medicine,
        actor: params.actor,
        nowIso,
      });

      tx.set(recRef, stripUndefinedFields(updatedRecord), { merge: true });
      tx.set(batchRef, stripUndefinedFields(deduction.updatedBatch), { merge: true });
      if (deduction.updatedMedicine) {
        tx.update(medRef, { stock: deduction.updatedMedicine.stock });
      }
      tx.set(
        doc(db, 'stockMovements', deduction.stockMovement.id),
        stripUndefinedFields(deduction.stockMovement)
      );

      return {
        updatedRecord,
        updatedBatch: deduction.updatedBatch,
        updatedMedicine: deduction.updatedMedicine,
        stockMovement: deduction.stockMovement,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `vaccinationRecords/${params.recordId}`);
    throw err;
  }
}

export async function toggleBatchRecallOrQuarantineInFirestore(
  batchId: string,
  updates: { recalled?: boolean; quarantined?: boolean; recallReason?: string }
): Promise<boolean> {
  if (!db || !batchId) return false;
  try {
    await updateDoc(doc(db, 'medicineBatches', batchId), stripUndefinedFields(updates));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `medicineBatches/${batchId}`);
    return false;
  }
}

// ============================================================================
// PHASE 42: PATIENT FEEDBACK, COMPLAINTS & SERVICE QUALITY
// ============================================================================

export async function loadFeedbackConfigFromFirestore(): Promise<FeedbackConfig | null> {
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, 'feedbackConfig', 'default'));
    return snap.exists() ? (snap.data() as FeedbackConfig) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'feedbackConfig/default');
    return null;
  }
}

export async function saveFeedbackConfigInFirestore(cfg: FeedbackConfig): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'feedbackConfig', 'default'), stripUndefinedFields(cfg), {
      merge: true,
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'feedbackConfig/default');
    return false;
  }
}

export async function listComplaintCategoriesFromFirestore(
  maxResults: number = 100
): Promise<ComplaintCategoryConfig[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'complaintCategories'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as ComplaintCategoryConfig);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'complaintCategories');
    return [];
  }
}

export async function saveComplaintCategoryInFirestore(
  cat: ComplaintCategoryConfig
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'complaintCategories', cat.id), stripUndefinedFields(cat), {
      merge: true,
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `complaintCategories/${cat.id}`);
    return false;
  }
}

export async function listComplaintEscalationPoliciesFromFirestore(
  maxResults: number = 25
): Promise<ComplaintEscalationPolicy[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'complaintEscalationPolicies'), limit(maxResults))
    );
    return snap.docs.map((d) => d.data() as ComplaintEscalationPolicy);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'complaintEscalationPolicies');
    return [];
  }
}

export async function saveComplaintEscalationPolicyInFirestore(
  policy: ComplaintEscalationPolicy
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'complaintEscalationPolicies', policy.id), stripUndefinedFields(policy), {
      merge: true,
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `complaintEscalationPolicies/${policy.id}`);
    return false;
  }
}

export async function listPatientFeedbackFromFirestore(
  maxResults: number = 250
): Promise<PatientFeedbackRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'patientFeedback'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as PatientFeedbackRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientFeedback');
    return [];
  }
}

export async function savePatientFeedbackInFirestore(
  record: PatientFeedbackRecord,
  isUpdate: boolean = false
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'patientFeedback', record.id), stripUndefinedFields(record), {
      merge: isUpdate,
    });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      isUpdate ? OperationType.UPDATE : OperationType.CREATE,
      `patientFeedback/${record.id}`
    );
    return false;
  }
}

export async function listPatientComplaintsFromFirestore(
  maxResults: number = 250
): Promise<PatientComplaintRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'patientComplaints'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as PatientComplaintRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientComplaints');
    return [];
  }
}

export async function createPatientComplaintInFirestore(
  record: PatientComplaintRecord
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'patientComplaints', record.id), stripUndefinedFields(record));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `patientComplaints/${record.id}`);
    return false;
  }
}

export async function updatePatientComplaintInFirestore(
  id: string,
  patch: Partial<PatientComplaintRecord>
): Promise<boolean> {
  if (!db || !id) return false;
  try {
    await updateDoc(doc(db, 'patientComplaints', id), stripUndefinedFields(patch));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `patientComplaints/${id}`);
    return false;
  }
}

export async function listComplaintInternalNotesFromFirestore(
  role?: StaffRole,
  maxResults: number = 300
): Promise<ComplaintInternalNoteRecord[]> {
  if (!db || role === 'Accountant') return [];
  try {
    const snap = await getDocs(query(collection(db, 'complaintInternalNotes'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as ComplaintInternalNoteRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'complaintInternalNotes');
    return [];
  }
}

export async function createComplaintInternalNoteInFirestore(
  note: ComplaintInternalNoteRecord
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'complaintInternalNotes', note.id), stripUndefinedFields(note));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `complaintInternalNotes/${note.id}`);
    return false;
  }
}

// ============================================================================
// PHASE 43: MEDICAL CERTIFICATES & VERIFICATION
// ============================================================================

export async function listCertificateTemplatesFromFirestore(
  maxResults: number = 50
): Promise<CertificateTemplateConfig[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'certificateTemplates'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as CertificateTemplateConfig);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'certificateTemplates');
    return [];
  }
}

export async function saveCertificateTemplateInFirestore(
  tpl: CertificateTemplateConfig,
  exists: boolean = false
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'certificateTemplates', tpl.id), stripUndefinedFields(tpl), {
      merge: exists,
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `certificateTemplates/${tpl.id}`);
    return false;
  }
}

export async function listMedicalCertificatesFromFirestore(
  role?: StaffRole,
  maxResults: number = 250
): Promise<MedicalCertificateRecord[]> {
  if (!db || role === 'Accountant' || role === 'Pharmacist') return [];
  try {
    const constraints: QueryConstraint[] = [];
    if (role === 'Receptionist') {
      constraints.push(where('status', 'in', ['Issued', 'Revoked']));
    }
    constraints.push(limit(maxResults));
    const snap = await getDocs(query(collection(db, 'medicalCertificates'), ...constraints));
    return snap.docs.map((d) => d.data() as MedicalCertificateRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'medicalCertificates');
    return [];
  }
}

export async function createMedicalCertificateDraftInFirestore(
  rec: MedicalCertificateRecord
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'medicalCertificates', rec.id), stripUndefinedFields(rec));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `medicalCertificates/${rec.id}`);
    return false;
  }
}

export async function updateMedicalCertificateInFirestore(
  id: string,
  patch: Partial<MedicalCertificateRecord>
): Promise<boolean> {
  if (!db || !id) return false;
  try {
    await updateDoc(doc(db, 'medicalCertificates', id), stripUndefinedFields(patch));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `medicalCertificates/${id}`);
    return false;
  }
}

export async function issueCertificateWithVerificationInFirestore(params: {
  certificate: MedicalCertificateRecord;
  verificationRecord: CertificateVerificationRecord;
  patientDocument: PatientDocumentRecord;
  documentAuditEvent: PatientDocumentAuditEvent;
}): Promise<boolean> {
  if (!db) return false;
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'medicalCertificates', params.certificate.id),
      stripUndefinedFields(params.certificate),
      { merge: true }
    );
    batch.set(
      doc(db, 'certificateVerifications', params.verificationRecord.id),
      stripUndefinedFields(params.verificationRecord)
    );
    batch.set(
      doc(db, 'patientDocuments', params.patientDocument.id),
      stripUndefinedFields(params.patientDocument)
    );
    batch.set(
      doc(db, 'patientDocumentEvents', params.documentAuditEvent.id),
      stripUndefinedFields(params.documentAuditEvent)
    );
    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `medicalCertificates/${params.certificate.id}`);
    return false;
  }
}

export async function replaceCertificateWithVerificationInFirestore(params: {
  originalId: string;
  originalUpdates: Partial<MedicalCertificateRecord>;
  originalVerificationReference: string;
  originalVerificationUpdates: Partial<CertificateVerificationRecord>;
  replacement: MedicalCertificateRecord;
  replacementVerification: CertificateVerificationRecord;
  patientDocument: PatientDocumentRecord;
  documentAuditEvent: PatientDocumentAuditEvent;
}): Promise<boolean> {
  if (!db) return false;
  try {
    const batch = writeBatch(db);
    batch.update(
      doc(db, 'medicalCertificates', params.originalId),
      stripUndefinedFields(params.originalUpdates)
    );
    batch.update(
      doc(db, 'certificateVerifications', params.originalVerificationReference),
      stripUndefinedFields(params.originalVerificationUpdates)
    );
    batch.set(
      doc(db, 'medicalCertificates', params.replacement.id),
      stripUndefinedFields(params.replacement)
    );
    batch.set(
      doc(db, 'certificateVerifications', params.replacementVerification.id),
      stripUndefinedFields(params.replacementVerification)
    );
    batch.set(
      doc(db, 'patientDocuments', params.patientDocument.id),
      stripUndefinedFields(params.patientDocument)
    );
    batch.set(
      doc(db, 'patientDocumentEvents', params.documentAuditEvent.id),
      stripUndefinedFields(params.documentAuditEvent)
    );
    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `medicalCertificates/${params.replacement.id}`);
    return false;
  }
}

export async function revokeCertificateWithVerificationInFirestore(params: {
  certificateId: string;
  certificateUpdates: Partial<MedicalCertificateRecord>;
  verificationReference: string;
  verificationUpdates: Partial<CertificateVerificationRecord>;
  linkedDocumentId?: string;
  documentArchiveUpdates?: Partial<PatientDocumentRecord>;
  documentAuditEvent?: PatientDocumentAuditEvent;
}): Promise<boolean> {
  if (!db) return false;
  try {
    const batch = writeBatch(db);
    batch.update(
      doc(db, 'medicalCertificates', params.certificateId),
      stripUndefinedFields(params.certificateUpdates)
    );
    batch.update(
      doc(db, 'certificateVerifications', params.verificationReference),
      stripUndefinedFields(params.verificationUpdates)
    );
    if (params.linkedDocumentId && params.documentArchiveUpdates) {
      batch.update(
        doc(db, 'patientDocuments', params.linkedDocumentId),
        stripUndefinedFields(params.documentArchiveUpdates)
      );
    }
    if (params.documentAuditEvent) {
      batch.set(
        doc(db, 'patientDocumentEvents', params.documentAuditEvent.id),
        stripUndefinedFields(params.documentAuditEvent)
      );
    }
    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `medicalCertificates/${params.certificateId}`);
    return false;
  }
}

export async function getCertificateVerificationFromFirestore(
  cleanRef: string
): Promise<CertificateVerificationRecord | null> {
  if (!db || !cleanRef) return null;
  try {
    const snap = await getDoc(doc(db, 'certificateVerifications', cleanRef));
    return snap.exists() ? (snap.data() as CertificateVerificationRecord) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `certificateVerifications/${cleanRef}`);
    return null;
  }
}

// ============================================================================
// PHASE 44: EXTERNAL MEDICAL RECORDS & RECONCILIATION
// ============================================================================

export async function listExternalRecordsFromFirestore(
  role?: StaffRole,
  maxResults: number = 200
): Promise<ExternalMedicalRecord[]> {
  if (!db || role === 'Accountant' || role === 'Pharmacist') return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'externalMedicalRecords'), limit(maxResults))
    );
    return snap.docs.map((d) => d.data() as ExternalMedicalRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'externalMedicalRecords');
    return [];
  }
}

export async function createExternalRecordInFirestore(
  record: ExternalMedicalRecord
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'externalMedicalRecords', record.id), stripUndefinedFields(record));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `externalMedicalRecords/${record.id}`);
    return false;
  }
}

export async function updateExternalRecordInFirestore(
  recordId: string,
  updates: Partial<ExternalMedicalRecord>
): Promise<boolean> {
  if (!db || !recordId) return false;
  try {
    await updateDoc(doc(db, 'externalMedicalRecords', recordId), stripUndefinedFields(updates));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `externalMedicalRecords/${recordId}`);
    return false;
  }
}

// ============================================================================
// PHASE 45: PATIENT ALLERGIES & ADVERSE DRUG REACTIONS (ADR)
// ============================================================================

export async function createPatientAllergyInFirestore(
  record: PatientAllergyRecord
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'patientAllergies', record.id), stripUndefinedFields(record));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `patientAllergies/${record.id}`);
    return false;
  }
}

export async function updatePatientAllergyInFirestore(
  allergyId: string,
  updates: Partial<PatientAllergyRecord>
): Promise<boolean> {
  if (!db || !allergyId) return false;
  try {
    await updateDoc(doc(db, 'patientAllergies', allergyId), stripUndefinedFields(updates));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `patientAllergies/${allergyId}`);
    return false;
  }
}

export async function listPatientAllergiesFromFirestore(params?: {
  patientId?: string;
  branchId?: string;
  maxResults?: number;
}): Promise<PatientAllergyRecord[]> {
  if (!db) return [];
  const maxResults = params?.maxResults || 300;
  try {
    const constraints: QueryConstraint[] = [];
    const hasFilter = Boolean(params?.patientId || params?.branchId);
    if (params?.patientId) {
      constraints.push(where('patientId', '==', params.patientId));
    } else if (params?.branchId) {
      constraints.push(where('branchId', '==', params.branchId));
    }
    if (!hasFilter) {
      constraints.push(orderBy('createdAt', 'desc'));
    }
    constraints.push(limit(maxResults));
    const snap = await getDocs(query(collection(db, 'patientAllergies'), ...constraints));
    const list = snap.docs.map((d) => d.data() as PatientAllergyRecord);
    return list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientAllergies');
    return [];
  }
}

export async function createAdrInFirestore(
  record: AdverseDrugReactionRecord
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'adverseDrugReactions', record.id), stripUndefinedFields(record));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `adverseDrugReactions/${record.id}`);
    return false;
  }
}

export async function updateAdrInFirestore(
  adrId: string,
  updates: Partial<AdverseDrugReactionRecord>
): Promise<boolean> {
  if (!db || !adrId) return false;
  try {
    await updateDoc(doc(db, 'adverseDrugReactions', adrId), stripUndefinedFields(updates));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `adverseDrugReactions/${adrId}`);
    return false;
  }
}

export async function listAdrsFromFirestore(params?: {
  patientId?: string;
  branchId?: string;
  maxResults?: number;
}): Promise<AdverseDrugReactionRecord[]> {
  if (!db) return [];
  const maxResults = params?.maxResults || 300;
  try {
    const constraints: QueryConstraint[] = [];
    const hasFilter = Boolean(params?.patientId || params?.branchId);
    if (params?.patientId) {
      constraints.push(where('patientId', '==', params.patientId));
    } else if (params?.branchId) {
      constraints.push(where('branchId', '==', params.branchId));
    }
    if (!hasFilter) {
      constraints.push(orderBy('createdAt', 'desc'));
    }
    constraints.push(limit(maxResults));
    const snap = await getDocs(query(collection(db, 'adverseDrugReactions'), ...constraints));
    const list = snap.docs.map((d) => d.data() as AdverseDrugReactionRecord);
    return list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'adverseDrugReactions');
    return [];
  }
}

export async function confirmAdrWithAllergyInFirestore(params: {
  adr: AdverseDrugReactionRecord;
  newAllergy?: PatientAllergyRecord;
}): Promise<boolean> {
  if (!db) return false;
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'adverseDrugReactions', params.adr.id),
      stripUndefinedFields(params.adr),
      { merge: true }
    );
    if (params.newAllergy) {
      batch.set(
        doc(db, 'patientAllergies', params.newAllergy.id),
        stripUndefinedFields(params.newAllergy)
      );
    }
    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `adverseDrugReactions/${params.adr.id}`);
    return false;
  }
}

// ============================================================================
// PHASE 46: CHRONIC DISEASE REGISTRY & LONGITUDINAL PATIENT MONITORING
// ============================================================================

export async function createChronicConditionInFirestore(
  record: ChronicConditionRecord
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'chronicConditions', record.id), stripUndefinedFields(record));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `chronicConditions/${record.id}`);
    return false;
  }
}

export async function updateChronicConditionInFirestore(
  conditionId: string,
  updates: Partial<ChronicConditionRecord>
): Promise<boolean> {
  if (!db || !conditionId) return false;
  try {
    await updateDoc(doc(db, 'chronicConditions', conditionId), stripUndefinedFields(updates));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chronicConditions/${conditionId}`);
    return false;
  }
}

export async function listChronicConditionsFromFirestore(params?: {
  patientId?: string;
  branchId?: string;
  maxResults?: number;
}): Promise<ChronicConditionRecord[]> {
  if (!db) return [];
  const maxResults = params?.maxResults || 300;
  try {
    const constraints: QueryConstraint[] = [];
    const hasFilter = Boolean(params?.patientId || params?.branchId);
    if (params?.patientId) {
      constraints.push(where('patientId', '==', params.patientId));
    } else if (params?.branchId) {
      constraints.push(where('branchId', '==', params.branchId));
    }
    if (!hasFilter) {
      constraints.push(orderBy('createdAt', 'desc'));
    }
    constraints.push(limit(maxResults));
    const snap = await getDocs(query(collection(db, 'chronicConditions'), ...constraints));
    return snap.docs
      .map((d) => d.data() as ChronicConditionRecord)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'chronicConditions');
    return [];
  }
}

export async function createMonitoringPlanInFirestore(
  record: DoctorMonitoringPlanRecord
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'monitoringPlans', record.id), stripUndefinedFields(record));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `monitoringPlans/${record.id}`);
    return false;
  }
}

export async function updateMonitoringPlanInFirestore(
  planId: string,
  updates: Partial<DoctorMonitoringPlanRecord>
): Promise<boolean> {
  if (!db || !planId) return false;
  try {
    await updateDoc(doc(db, 'monitoringPlans', planId), stripUndefinedFields(updates));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `monitoringPlans/${planId}`);
    return false;
  }
}

export async function listMonitoringPlansFromFirestore(params?: {
  patientId?: string;
  branchId?: string;
  maxResults?: number;
}): Promise<DoctorMonitoringPlanRecord[]> {
  if (!db) return [];
  const maxResults = params?.maxResults || 300;
  try {
    const constraints: QueryConstraint[] = [];
    const hasFilter = Boolean(params?.patientId || params?.branchId);
    if (params?.patientId) {
      constraints.push(where('patientId', '==', params.patientId));
    } else if (params?.branchId) {
      constraints.push(where('branchId', '==', params.branchId));
    }
    if (!hasFilter) {
      constraints.push(orderBy('createdAt', 'desc'));
    }
    constraints.push(limit(maxResults));
    const snap = await getDocs(query(collection(db, 'monitoringPlans'), ...constraints));
    return snap.docs
      .map((d) => d.data() as DoctorMonitoringPlanRecord)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'monitoringPlans');
    return [];
  }
}

export async function createChronicReviewInFirestore(
  record: ChronicReviewRecord
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'chronicReviews', record.id), stripUndefinedFields(record));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `chronicReviews/${record.id}`);
    return false;
  }
}

export async function updateChronicReviewInFirestore(
  reviewId: string,
  updates: Partial<ChronicReviewRecord>
): Promise<boolean> {
  if (!db || !reviewId) return false;
  try {
    await updateDoc(doc(db, 'chronicReviews', reviewId), stripUndefinedFields(updates));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chronicReviews/${reviewId}`);
    return false;
  }
}

export async function listChronicReviewsFromFirestore(params?: {
  patientId?: string;
  branchId?: string;
  maxResults?: number;
}): Promise<ChronicReviewRecord[]> {
  if (!db) return [];
  const maxResults = params?.maxResults || 300;
  try {
    const constraints: QueryConstraint[] = [];
    const hasFilter = Boolean(params?.patientId || params?.branchId);
    if (params?.patientId) {
      constraints.push(where('patientId', '==', params.patientId));
    } else if (params?.branchId) {
      constraints.push(where('branchId', '==', params.branchId));
    }
    if (!hasFilter) {
      constraints.push(orderBy('createdAt', 'desc'));
    }
    constraints.push(limit(maxResults));
    const snap = await getDocs(query(collection(db, 'chronicReviews'), ...constraints));
    return snap.docs
      .map((d) => d.data() as ChronicReviewRecord)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'chronicReviews');
    return [];
  }
}

export async function createSelfMeasurementInFirestore(
  record: PatientSelfMeasurementRecord
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'patientSelfMeasurements', record.id), stripUndefinedFields(record));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `patientSelfMeasurements/${record.id}`);
    return false;
  }
}

export async function updateSelfMeasurementInFirestore(
  measurementId: string,
  updates: Partial<PatientSelfMeasurementRecord>
): Promise<boolean> {
  if (!db || !measurementId) return false;
  try {
    await updateDoc(
      doc(db, 'patientSelfMeasurements', measurementId),
      stripUndefinedFields(updates)
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `patientSelfMeasurements/${measurementId}`);
    return false;
  }
}

export async function listSelfMeasurementsFromFirestore(params?: {
  patientId?: string;
  branchId?: string;
  maxResults?: number;
}): Promise<PatientSelfMeasurementRecord[]> {
  if (!db) return [];
  const maxResults = params?.maxResults || 300;
  try {
    const constraints: QueryConstraint[] = [];
    const hasFilter = Boolean(params?.patientId || params?.branchId);
    if (params?.patientId) {
      constraints.push(where('patientId', '==', params.patientId));
    } else if (params?.branchId) {
      constraints.push(where('branchId', '==', params.branchId));
    }
    if (!hasFilter) {
      constraints.push(orderBy('recordedAt', 'desc'));
    }
    constraints.push(limit(maxResults));
    const snap = await getDocs(query(collection(db, 'patientSelfMeasurements'), ...constraints));
    return snap.docs
      .map((d) => d.data() as PatientSelfMeasurementRecord)
      .sort((a, b) => (b.recordedAt || '').localeCompare(a.recordedAt || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientSelfMeasurements');
    return [];
  }
}

// --- Phase 47: Clinical Risk Assessment & Patient Safety Monitoring ---

export async function createClinicalSafetyObservationInFirestore(
  record: ClinicalSafetyObservationRecord
): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'clinicalSafetyObservations', record.id), stripUndefinedFields(record));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `clinicalSafetyObservations/${record.id}`);
    return false;
  }
}

export async function updateClinicalSafetyObservationInFirestore(
  safetyId: string,
  updates: Partial<ClinicalSafetyObservationRecord>
): Promise<boolean> {
  if (!db || !safetyId) return false;
  try {
    await updateDoc(
      doc(db, 'clinicalSafetyObservations', safetyId),
      stripUndefinedFields(updates)
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `clinicalSafetyObservations/${safetyId}`);
    return false;
  }
}

export async function listClinicalSafetyObservationsFromFirestore(params?: {
  patientId?: string;
  branchId?: string;
  maxResults?: number;
}): Promise<ClinicalSafetyObservationRecord[]> {
  if (!db) return [];
  const maxResults = params?.maxResults || 300;
  try {
    const constraints: QueryConstraint[] = [];
    const hasFilter = Boolean(params?.patientId || params?.branchId);
    if (params?.patientId) {
      constraints.push(where('patientId', '==', params.patientId));
    } else if (params?.branchId) {
      constraints.push(where('branchId', '==', params.branchId));
    }
    if (!hasFilter) {
      constraints.push(orderBy('updatedAt', 'desc'));
    }
    constraints.push(limit(maxResults));
    const snap = await getDocs(
      query(collection(db, 'clinicalSafetyObservations'), ...constraints)
    );
    return snap.docs
      .map((d) => d.data() as ClinicalSafetyObservationRecord)
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'clinicalSafetyObservations');
    return [];
  }
}

// --- Phase 48: Clinical Quality Assurance & Medical Record Audit Management ---

export async function listQaChecklistTemplatesFromFirestore(
  maxResults: number = 50
): Promise<ClinicalQaChecklistTemplate[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'clinicalQaChecklistTemplates'), limit(maxResults))
    );
    return snap.docs.map((d) => d.data() as ClinicalQaChecklistTemplate);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'clinicalQaChecklistTemplates');
    return [];
  }
}

export async function saveQaChecklistTemplateInFirestore(
  template: ClinicalQaChecklistTemplate
): Promise<boolean> {
  if (!db || !template.id) return false;
  try {
    await setDoc(
      doc(db, 'clinicalQaChecklistTemplates', template.id),
      stripUndefinedFields(template),
      { merge: true }
    );
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `clinicalQaChecklistTemplates/${template.id}`
    );
    return false;
  }
}

export async function createQaReviewCaseInFirestore(
  reviewCase: ClinicalQaReviewCase
): Promise<boolean> {
  if (!db || !reviewCase.id) return false;
  try {
    await setDoc(
      doc(db, 'clinicalQaCases', reviewCase.id),
      stripUndefinedFields(reviewCase)
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `clinicalQaCases/${reviewCase.id}`);
    return false;
  }
}

export async function updateQaReviewCaseInFirestore(
  caseId: string,
  updates: Partial<ClinicalQaReviewCase>
): Promise<boolean> {
  if (!db || !caseId) return false;
  try {
    await updateDoc(
      doc(db, 'clinicalQaCases', caseId),
      stripUndefinedFields(updates)
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `clinicalQaCases/${caseId}`);
    return false;
  }
}

export async function listQaReviewCasesFromFirestore(params?: {
  role?: StaffRole;
  branchId?: string;
  maxResults?: number;
}): Promise<ClinicalQaReviewCase[]> {
  if (!db || params?.role === 'Accountant') return [];
  const maxResults = params?.maxResults || 300;
  try {
    const constraints: QueryConstraint[] = [];
    if (params?.branchId) {
      constraints.push(where('branchId', '==', params.branchId));
    } else {
      constraints.push(orderBy('updatedAt', 'desc'));
    }
    constraints.push(limit(maxResults));
    const snap = await getDocs(query(collection(db, 'clinicalQaCases'), ...constraints));
    return snap.docs
      .map((d) => d.data() as ClinicalQaReviewCase)
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'clinicalQaCases');
    return [];
  }
}

// --- Phase 49: Clinical Workflow Automation & Task Management ---

export async function listWorkflowAutomationRulesFromFirestore(params?: {
  role?: StaffRole;
  maxResults?: number;
}): Promise<WorkflowAutomationRuleConfig[]> {
  if (!db || params?.role === 'Accountant') return [];
  const maxResults = params?.maxResults || 30;
  try {
    const snap = await getDocs(
      query(collection(db, 'workflowAutomationRules'), limit(maxResults))
    );
    return snap.docs.map((d) => d.data() as WorkflowAutomationRuleConfig);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'workflowAutomationRules');
    return [];
  }
}

export async function saveWorkflowAutomationRuleInFirestore(
  rule: WorkflowAutomationRuleConfig
): Promise<boolean> {
  if (!db || !rule.id) return false;
  try {
    await setDoc(
      doc(db, 'workflowAutomationRules', rule.id),
      stripUndefinedFields(rule),
      { merge: true }
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workflowAutomationRules/${rule.id}`);
    return false;
  }
}

export async function createWorkflowTaskInFirestore(
  task: ClinicWorkflowTask
): Promise<boolean> {
  if (!db || !task.id) return false;
  try {
    await setDoc(doc(db, 'workflowTasks', task.id), stripUndefinedFields(task));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `workflowTasks/${task.id}`);
    return false;
  }
}

export async function updateWorkflowTaskInFirestore(
  taskId: string,
  updates: Partial<ClinicWorkflowTask>
): Promise<boolean> {
  if (!db || !taskId) return false;
  try {
    await updateDoc(doc(db, 'workflowTasks', taskId), stripUndefinedFields(updates));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workflowTasks/${taskId}`);
    return false;
  }
}

export async function listWorkflowTasksFromFirestore(params?: {
  role?: StaffRole;
  uid?: string;
  branchId?: string;
  branchIds?: string[];
  maxResults?: number;
}): Promise<ClinicWorkflowTask[]> {
  if (!db) return [];
  const maxResults = params?.maxResults || 300;
  try {
    const constraints: QueryConstraint[] = [];
    if (params?.role === 'Accountant') {
      if (!params.uid) return [];
      constraints.push(where('assignedToUid', '==', params.uid));
    } else if (params?.role !== 'Admin') {
      const allowedBranches = Array.from(
        new Set(
          [
            ...(Array.isArray(params?.branchIds) ? params.branchIds : []),
            ...(params?.branchId ? [params.branchId] : []),
          ].filter(Boolean)
        )
      );
      if (allowedBranches.length === 1) {
        constraints.push(where('branchId', '==', allowedBranches[0]));
      } else if (allowedBranches.length > 1) {
        constraints.push(where('branchId', 'in', allowedBranches.slice(0, 10)));
      }
    } else if (params?.branchId) {
      constraints.push(where('branchId', '==', params.branchId));
    } else {
      constraints.push(orderBy('updatedAt', 'desc'));
    }
    constraints.push(limit(maxResults));
    const snap = await getDocs(query(collection(db, 'workflowTasks'), ...constraints));
    return snap.docs
      .map((d) => d.data() as ClinicWorkflowTask)
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'workflowTasks');
    return [];
  }
}

export async function syncWaitingRoomDisplayInFirestore(projection: {
  id: string;
  branchId: string;
  branchName?: string;
  date: string;
  generatedAt: string;
  tokens: Array<{
    tokenNumber: number;
    status: string;
    department: string;
    roomNumber?: string;
    calledAt?: string;
    displayStatus: string;
  }>;
}): Promise<boolean> {
  if (!db || !projection.id) return false;
  try {
    await setDoc(
      doc(db, 'waitingRoomDisplay', projection.id),
      stripUndefinedFields({
        id: projection.id,
        branchId: projection.branchId,
        branchName: projection.branchName || projection.branchId,
        date: projection.date,
        generatedAt: projection.generatedAt,
        tokens: projection.tokens,
      }),
      { merge: true }
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `waitingRoomDisplay/${projection.id}`);
    return false;
  }
}

// ============================================================================
// PHASE 55 — PATIENT DISCHARGE, VISIT CLOSURE & BILLING RECONCILIATION
// ============================================================================

export async function listVisitClosuresFromFirestore(params?: {
  role?: StaffRole;
  branchId?: string;
  branchIds?: string[];
  maxResults?: number;
}): Promise<VisitClosureRecord[]> {
  if (!db) return [];
  const maxResults = params?.maxResults || 300;
  try {
    const constraints: QueryConstraint[] = [];
    if (params?.role !== 'Admin') {
      const allowedBranches = Array.from(
        new Set(
          [
            ...(Array.isArray(params?.branchIds) ? params.branchIds : []),
            ...(params?.branchId ? [params.branchId] : []),
          ].filter(Boolean)
        )
      );
      if (allowedBranches.length === 1) {
        constraints.push(where('branchId', '==', allowedBranches[0]));
      } else if (allowedBranches.length > 1) {
        constraints.push(where('branchId', 'in', allowedBranches.slice(0, 10)));
      }
    } else if (params?.branchId && params.branchId !== 'all') {
      constraints.push(where('branchId', '==', params.branchId));
    } else {
      constraints.push(orderBy('updatedAt', 'desc'));
    }
    constraints.push(limit(maxResults));
    const snap = await getDocs(query(collection(db, 'visitClosures'), ...constraints));
    return snap.docs
      .map((d) => d.data() as VisitClosureRecord)
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'visitClosures');
    return [];
  }
}

export async function listDischargeSummariesFromFirestore(params?: {
  role?: StaffRole;
  branchId?: string;
  branchIds?: string[];
  maxResults?: number;
}): Promise<DischargeSummaryRecord[]> {
  if (!db || params?.role === 'Accountant') return [];
  const maxResults = params?.maxResults || 300;
  try {
    const constraints: QueryConstraint[] = [];
    if (params?.role !== 'Admin') {
      const allowedBranches = Array.from(
        new Set(
          [
            ...(Array.isArray(params?.branchIds) ? params.branchIds : []),
            ...(params?.branchId ? [params.branchId] : []),
          ].filter(Boolean)
        )
      );
      if (allowedBranches.length === 1) {
        constraints.push(where('branchId', '==', allowedBranches[0]));
      } else if (allowedBranches.length > 1) {
        constraints.push(where('branchId', 'in', allowedBranches.slice(0, 10)));
      }
    } else if (params?.branchId && params.branchId !== 'all') {
      constraints.push(where('branchId', '==', params.branchId));
    } else {
      constraints.push(orderBy('updatedAt', 'desc'));
    }
    constraints.push(limit(maxResults));
    const snap = await getDocs(query(collection(db, 'dischargeSummaries'), ...constraints));
    return snap.docs
      .map((d) => d.data() as DischargeSummaryRecord)
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'dischargeSummaries');
    return [];
  }
}

export async function saveVisitClosureTransactionInFirestore(params: {
  closure: VisitClosureRecord;
  appointmentId?: string;
}): Promise<{ saved: boolean; alreadyClosed: boolean; record: VisitClosureRecord }> {
  const { closure, appointmentId } = params;
  if (!db || !closure.id) {
    return { saved: false, alreadyClosed: false, record: closure };
  }
  try {
    const result = await runTransaction(db, async (tx) => {
      const closureRef = doc(db, 'visitClosures', closure.id);
      const existingSnap = await tx.get(closureRef);
      if (existingSnap.exists()) {
        const existingData = existingSnap.data() as VisitClosureRecord;
        if (existingData.status === 'Closed') {
          if (
            closure.idempotencyKey &&
            existingData.idempotencyKey &&
            existingData.idempotencyKey === closure.idempotencyKey
          ) {
            return { saved: true, alreadyClosed: true, record: existingData };
          }
          throw new Error(
            `Visit ${existingData.closureReference} is already closed (${existingData.closedAtUtc || ''}).`
          );
        }
      }

      let apptSnap: Awaited<ReturnType<typeof tx.get>> | null = null;
      const apptRef = appointmentId ? doc(db, 'appointments', appointmentId) : null;
      if (apptRef) {
        apptSnap = await tx.get(apptRef);
      }

      tx.set(closureRef, stripUndefinedFields(closure));

      if (apptRef && apptSnap && apptSnap.exists()) {
        const apptData = apptSnap.data() as Appointment;
        if (apptData.status !== 'Completed' && apptData.status !== 'Cancelled') {
          tx.update(apptRef, { status: 'Completed' });
        }
      }

      return { saved: true, alreadyClosed: false, record: closure };
    });

    return result;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `visitClosures/${closure.id}`);
    throw err;
  }
}

export async function saveBillingDiscrepancyResolutionInFirestore(
  closure: VisitClosureRecord
): Promise<boolean> {
  if (!db || !closure.id) return false;
  try {
    await updateDoc(doc(db, 'visitClosures', closure.id), {
      billingSummary: stripUndefinedFields(closure.billingSummary),
      auditTrail: stripUndefinedFields(closure.auditTrail),
      updatedAt: closure.updatedAt,
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `visitClosures/${closure.id}`);
    return false;
  }
}

export async function saveDischargeSummaryInFirestore(
  summary: DischargeSummaryRecord
): Promise<boolean> {
  if (!db || !summary.id) return false;
  try {
    await setDoc(doc(db, 'dischargeSummaries', summary.id), stripUndefinedFields(summary));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `dischargeSummaries/${summary.id}`);
    return false;
  }
}

export async function saveMaintenanceRequestInFirestore(
  request: MaintenanceRequestRecord
): Promise<boolean> {
  if (!db || !request.id) return false;
  try {
    await setDoc(doc(db, 'maintenanceRequests', request.id), stripUndefinedFields(request));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `maintenanceRequests/${request.id}`);
    return false;
  }
}

export async function saveWorkOrderInFirestore(
  workOrder: WorkOrderRecord
): Promise<boolean> {
  if (!db || !workOrder.id) return false;
  try {
    await setDoc(doc(db, 'workOrders', workOrder.id), stripUndefinedFields(workOrder));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workOrders/${workOrder.id}`);
    return false;
  }
}

export async function saveServiceVendorInFirestore(
  vendor: ServiceVendorRecord
): Promise<boolean> {
  if (!db || !vendor.id) return false;
  try {
    await setDoc(doc(db, 'serviceVendors', vendor.id), stripUndefinedFields(vendor));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `serviceVendors/${vendor.id}`);
    return false;
  }
}







