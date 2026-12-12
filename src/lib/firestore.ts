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
  ClinicAssetRecord,
  MaintenanceRequestRecord,
  WorkOrderRecord,
  ServiceVendorRecord,
  WasteCategoryConfig,
  WasteCollectionRecord,
  WasteStorageLocation,
  WasteAgencyVendor,
  WasteHandoverRecord,
  WasteDisposalRecord,
  WasteComplianceChecklistRecord,
  WasteComplianceExceptionRecord,
  BranchEmergencyProfile,
  EmergencyEquipmentRecord,
  FireSafetyInspectionRecord,
  EmergencyIncidentRecord,
  EmergencyDrillRecord,
  StaffSafetyTrainingRecord,
  SafetyCorrectiveActionRecord,
  InfectionControlPolicyRecord,
  HandHygieneObservationRecord,
  CleaningScheduleRecord,
  CleaningTaskRecord,
  EquipmentDisinfectionRecord,
  InfectionControlIncidentRecord,
  IpcCorrectiveActionRecord,
  StaffIpcTrainingRecord,
  InfectionControlAuditRecord,
  QualityIndicatorConfig,
  QualityIndicatorResultSnapshot,
  SafetyInvestigationCase,
  QualityCapaRecord,
  QualityImprovementProject,
  QualityManagementReviewRecord,
  LegalDocumentCategoryConfig,
  LegalDocumentRecord,
  LegalRenewalTaskRecord,
  RegulatoryRequirementChecklistRecord,
  ProcurementRequestRecord,
  ProcurementQuotationRecord,
  ProcurementApprovalPolicyConfig,
  ProcurementBudgetConfig,
  VendorPerformanceObservationRecord,
  CashRegisterSession,
  PaymentReconciliationRecord,
  ReceivableFollowUpRecord,
  FinancialAdjustmentRecord,
  PurchaseInvoice,
  StaffCompensationStructure,
  PayrollPolicyConfig,
  PayrollPeriodRecord,
  PayrollRunRecord,
  PayrollCorrectionRecord,
  EmployeePayslipRecord,
  SalaryPayment,
  SoftwareLicenseRecord,
  ItGovernancePolicyConfig,
  ItSupportTicketRecord,
  ItDeviceAssignmentRecord,
  ItReminderDispatchLog,
  SecurityEventRecord,
  SecurityIncidentRecord,
  StaffAccessReviewCycleRecord,
  PatientPrivacyPreferences,
  PatientDataAccessRequest,
  DataExportDisclosureRecord,
  DataRetentionPolicyRecord,
  RetentionHoldRecord,
  RetentionReviewDecisionRecord,
  PrivacyIncidentRecord,
  BackupPolicyConfig,
  BackupExecutionJobRecord,
  DisasterRecoveryPlanRecord,
  RecoveryDrillRecord,
  ContinuityIncidentRecord,
  PatientVisitInstruction,
  WaitingRoomDisplayConfig,
  PortalRescheduleRequest,
  PortalBookingConfirmationStatus,
  ClinicalDocumentationTemplate,
  ClinicalKnowledgeDocument,
  PatientSafetyIncidentRecord,
  PatientSafetyCapaRecord,
  ClinicalHandoverRecord,
  PatientSafetyAlert,
  ClinicalQualityIndicatorDefinition,
  ClinicalQualityAuditRecord,
  ClinicalQualityImprovementPlan,
  ClinicalGovernancePolicyRecord,
  GovernanceCommitteeRecord,
  CommitteeMeetingRecord,
  InternalComplianceReviewRecord,
  StaffPolicyAcknowledgementRecord,
  GovernanceActionRecord,
  StaffTrainingRecord,
  StaffTrainingAssignmentRecord,
  StaffCompetencyRecord,
  InternalTrainingCertificateRecord,
  StaffCredentialRecord,
  StaffCredentialRenewalRecord,
  WorkforceShiftRecord,
  WorkforceRosterVersionRecord,
  WorkforceCoverageRequirement,
  ShiftSwapRequestRecord,
  AppraisalCycleRecord,
  StaffAppraisalRecord,
  StaffDevelopmentGoalRecord,
  StaffRecognitionSupportRecord,
  StaffWellnessProgramRecord,
  StaffWellnessParticipationRecord,
  OccupationalHealthRecord,
  OccupationalHealthConfidentialRecord,
  WorkplaceExposureIncidentRecord,
  WorkplaceSafetyInspectionRecord,
  WorkloadFatiguePolicyConfig,
  StaffWellnessSupportRequestRecord,
  PatientEducationResourceRecord,
  PatientEducationShareRecord,
  PatientEducationBookmarkRecord,
  PatientEducationFeedbackRecord,
  PreventiveCareProgrammeRecord,
  PreventiveCareParticipationRecord,
  PreventiveCareReminderRecord,
  FinancialAssistanceProgramRecord,
  FinancialAssistanceApplicationRecord,
  PaymentSupportRecord,
  AssistanceAuditHistoryEntry,
  InsuranceProviderDirectoryRecord,
  PatientInsuranceProfileRecord,
  InsurancePreAuthRecord,
  InsuranceClaimRecord,
  InsuranceSettlementRecord,
  InsuranceAuditRecord,
  TransportProviderRecord,
  TransportRequestRecord,
  MedicalTransferRecord,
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

export async function updateStaffItAuthorization(
  uid: string,
  itAuthorized: boolean
): Promise<boolean> {
  if (!db || !uid) return false;
  try {
    await updateDoc(doc(db, 'users', uid), { itAuthorized: Boolean(itAuthorized) });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    return false;
  }
}

export async function updateStaffPrivacyAuthorization(
  uid: string,
  privacyAuthorized: boolean
): Promise<boolean> {
  if (!db || !uid) return false;
  try {
    await updateDoc(doc(db, 'users', uid), { privacyAuthorized: Boolean(privacyAuthorized) });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    return false;
  }
}

export async function updateStaffSafetyOfficerAuthorization(
  uid: string,
  safetyOfficerAuthorized: boolean
): Promise<boolean> {
  if (!db || !uid) return false;
  try {
    await updateDoc(doc(db, 'users', uid), {
      safetyOfficerAuthorized: Boolean(safetyOfficerAuthorized),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    return false;
  }
}

export async function updateStaffOccupationalHealthAuthorization(
  uid: string,
  occupationalHealthAuthorized: boolean
): Promise<boolean> {
  if (!db || !uid) return false;
  try {
    await updateDoc(doc(db, 'users', uid), {
      occupationalHealthAuthorized: Boolean(occupationalHealthAuthorized),
    });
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

export async function fetchBoundedBiCollectionSlice<T extends { id?: string }>(params: {
  collectionName: string;
  dateField?: string;
  startDate?: string;
  endDate?: string;
  branchId?: string;
  pageSize?: number;
  cursorDoc?: QueryDocumentSnapshot<DocumentData> | null;
}): Promise<{
  items: T[];
  nextCursor: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}> {
  if (!db) return { items: [], nextCursor: null, hasMore: false };
  const safeLimit = Math.min(250, Math.max(1, Math.floor(params.pageSize || 50)));
  const constraints: QueryConstraint[] = [];

  if (params.branchId && params.branchId !== 'ALL') {
    constraints.push(where('branchId', '==', params.branchId));
  }
  if (params.dateField && params.startDate) {
    constraints.push(where(params.dateField, '>=', params.startDate));
  }
  if (params.dateField && params.endDate) {
    constraints.push(where(params.dateField, '<=', params.endDate));
  }
  if (params.dateField) {
    constraints.push(orderBy(params.dateField, 'desc'));
  }
  if (params.cursorDoc) {
    constraints.push(startAfter(params.cursorDoc));
  }
  constraints.push(limit(safeLimit + 1));

  try {
    const snap = await getDocs(query(collection(db, params.collectionName), ...constraints));
    const hasMore = snap.docs.length > safeLimit;
    const pageDocs = hasMore ? snap.docs.slice(0, safeLimit) : snap.docs;
    return {
      items: pageDocs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T),
      nextCursor: hasMore && pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
      hasMore,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `bi/${params.collectionName}`);
    return { items: [], nextCursor: null, hasMore: false };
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
  privacyPreferences: PatientPrivacyPreferences | null;
  dataRequests: PatientDataAccessRequest[];
  disclosures: DataExportDisclosureRecord[];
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
  safetyAlerts: PatientSafetyAlert[];
  dischargeSummaries: DischargeSummaryRecord[];
  visitInstructions: PatientVisitInstruction[];
  educationResources: PatientEducationResourceRecord[];
  educationShares: PatientEducationShareRecord[];
  educationBookmarks: PatientEducationBookmarkRecord[];
  educationFeedback: PatientEducationFeedbackRecord[];
  preventiveProgrammes: PreventiveCareProgrammeRecord[];
  preventiveParticipations: PreventiveCareParticipationRecord[];
  preventiveReminders: PreventiveCareReminderRecord[];
  financialAssistancePrograms: FinancialAssistanceProgramRecord[];
  financialAssistanceApplications: FinancialAssistanceApplicationRecord[];
  paymentSupportRecords: PaymentSupportRecord[];
  insuranceProviders: InsuranceProviderDirectoryRecord[];
  patientInsuranceProfiles: PatientInsuranceProfileRecord[];
  insurancePreAuths: InsurancePreAuthRecord[];
  insuranceClaims: InsuranceClaimRecord[];
  insuranceSettlements: InsuranceSettlementRecord[];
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
      privacyPreferences: null,
      dataRequests: [],
      disclosures: [],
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
      safetyAlerts: [],
      dischargeSummaries: [],
      visitInstructions: [],
      educationResources: [],
      educationShares: [],
      educationBookmarks: [],
      educationFeedback: [],
      preventiveProgrammes: [],
      preventiveParticipations: [],
      preventiveReminders: [],
      financialAssistancePrograms: [],
      financialAssistanceApplications: [],
      paymentSupportRecords: [],
      insuranceProviders: [],
      patientInsuranceProfiles: [],
      insurancePreAuths: [],
      insuranceClaims: [],
      insuranceSettlements: [],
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
    privacyPrefsSnap,
    dataRequests,
    disclosures,
    visitInstructions,
    safetyAlertsRaw,
    educationResources,
    educationShares,
    educationBookmarks,
    educationFeedback,
    preventiveProgrammes,
    preventiveParticipations,
    preventiveReminders,
    financialAssistancePrograms,
    financialAssistanceApplications,
    paymentSupportRecords,
    insuranceProviders,
    patientInsuranceProfiles,
    insurancePreAuths,
    insuranceClaims,
    insuranceSettlements,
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
    getDoc(doc(db, 'patientPrivacyPreferences', uid)).catch(() => null),
    safeQuery<PatientDataAccessRequest>('patientDataRequests', [
      where('patientUid', '==', uid),
      limit(50),
    ]),
    safeQuery<DataExportDisclosureRecord>('dataDisclosures', [
      where('patientUid', '==', uid),
      where('approvalStatus', '==', 'Disclosed'),
      limit(50),
    ]),
    safeQuery<PatientVisitInstruction>('patientVisitInstructions', [
      where('status', '==', 'Published'),
      limit(100),
    ]),
    safeQuery<PatientSafetyAlert>('patientSafetyAlerts', [
      where('patientId', '==', linkedPatientDocId),
      where('patientPortalApproved', '==', true),
      where('isCurrentVersion', '==', true),
      where('status', 'in', ['Active', 'Verified']),
      limit(50),
    ]),
    safeQuery<PatientEducationResourceRecord>('patientEducationResources', [
      where('status', '==', 'Published'),
      where('doctorApproved', '==', true),
      limit(150),
    ]),
    safeQuery<PatientEducationShareRecord>('patientEducationShares', [
      where('patientUid', '==', uid),
      limit(100),
    ]),
    safeQuery<PatientEducationBookmarkRecord>('patientEducationBookmarks', [
      where('patientUid', '==', uid),
      limit(150),
    ]),
    safeQuery<PatientEducationFeedbackRecord>('patientEducationFeedback', [
      where('patientUid', '==', uid),
      limit(150),
    ]),
    safeQuery<PreventiveCareProgrammeRecord>('preventiveCareProgrammes', [
      where('status', '==', 'Active'),
      limit(100),
    ]),
    safeQuery<PreventiveCareParticipationRecord>('preventiveCareParticipations', [
      where('patientUid', '==', uid),
      limit(100),
    ]),
    safeQuery<PreventiveCareReminderRecord>('preventiveCareReminders', [
      where('patientUid', '==', uid),
      where('deliveryStatus', 'in', ['In-App Created', 'Read by Recipient']),
      limit(100),
    ]),
    safeQuery<FinancialAssistanceProgramRecord>('financialAssistancePrograms', [
      where('status', '==', 'Active'),
      limit(100),
    ]),
    safeQuery<FinancialAssistanceApplicationRecord>('financialAssistanceApplications', [
      where('patientUid', '==', uid),
      limit(100),
    ]),
    safeQuery<PaymentSupportRecord>('paymentSupportRecords', [
      where('patientUid', '==', uid),
      limit(100),
    ]),
    safeQuery<InsuranceProviderDirectoryRecord>('insuranceProviders', [
      where('status', '==', 'Active'),
      limit(100),
    ]),
    safeQuery<PatientInsuranceProfileRecord>('patientInsuranceProfiles', [
      where('patientUid', '==', uid),
      limit(100),
    ]),
    safeQuery<InsurancePreAuthRecord>('insurancePreAuths', [
      where('patientUid', '==', uid),
      limit(100),
    ]),
    safeQuery<InsuranceClaimRecord>('insuranceClaims', [
      where('patientUid', '==', uid),
      limit(100),
    ]),
    safeQuery<InsuranceSettlementRecord>('insuranceSettlements', [
      where('patientId', '==', linkedPatientDocId),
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
    privacyPreferences:
      privacyPrefsSnap && privacyPrefsSnap.exists()
        ? (privacyPrefsSnap.data() as PatientPrivacyPreferences)
        : null,
    dataRequests,
    disclosures,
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
    safetyAlerts: safetyAlertsRaw.filter(
      (a) => a.status === 'Active' || a.status === 'Verified'
    ),
    dischargeSummaries,
    visitInstructions,
    educationResources: educationResources.filter(
      (r) => r.status === 'Published' && r.doctorApproved === true
    ),
    educationShares,
    educationBookmarks,
    educationFeedback,
    preventiveProgrammes: preventiveProgrammes.filter((p) => p.status === 'Active'),
    preventiveParticipations,
    preventiveReminders,
    financialAssistancePrograms: financialAssistancePrograms.filter((p) => p.status === 'Active'),
    financialAssistanceApplications,
    paymentSupportRecords,
    insuranceProviders: insuranceProviders.filter((p) => p.status === 'Active'),
    patientInsuranceProfiles,
    insurancePreAuths,
    insuranceClaims,
    insuranceSettlements,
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
  maxResults: number = 250,
  role?: StaffRole,
  uid?: string
): Promise<PatientComplaintRecord[]> {
  if (!db) return [];
  try {
    const col = collection(db, 'patientComplaints');
    let q = query(col, limit(maxResults));
    if (role === 'Accountant') {
      q = query(
        col,
        where('relatedServiceType', '==', 'Billing'),
        where('confidential', '==', false),
        limit(maxResults)
      );
    } else if (role === 'Pharmacist') {
      q = query(
        col,
        where('confidential', '==', false),
        where('relatedServiceType', 'in', ['Pharmacy', 'General']),
        limit(maxResults)
      );
    } else if (role === 'Receptionist') {
      q = query(col, where('confidential', '==', false), limit(maxResults));
    } else if (role === 'Doctor' && uid) {
      // Doctors can read non-Billing and Clinical/Privacy complaints; query without Staff-Related confidential items if filtered
      q = query(col, limit(maxResults));
    }
    const snap = await getDocs(q);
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
  displayMode?: string;
  announcements?: Array<{
    id: string;
    branchId: string;
    title: string;
    message: string;
    active: boolean;
    updatedAt: string;
  }>;
  tokens: Array<{
    tokenNumber: number;
    status: string;
    department: string;
    roomNumber?: string;
    calledAt?: string;
    displayStatus: string;
    maskedLabel?: string;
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
        displayMode: projection.displayMode || 'token_only',
        announcements: projection.announcements || [],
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

export async function listClinicAssetsFromFirestore(
  maxRecords = 250
): Promise<ClinicAssetRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'clinicAssets'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as ClinicAssetRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'clinicAssets');
    return [];
  }
}

export async function saveClinicAssetInFirestore(asset: ClinicAssetRecord): Promise<boolean> {
  if (!db || !asset.id) return false;
  try {
    await setDoc(doc(db, 'clinicAssets', asset.id), stripUndefinedFields(asset));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `clinicAssets/${asset.id}`);
    return false;
  }
}

export async function listMaintenanceRequestsFromFirestore(
  maxRecords = 250
): Promise<MaintenanceRequestRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'maintenanceRequests'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as MaintenanceRequestRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'maintenanceRequests');
    return [];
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

export async function listWorkOrdersFromFirestore(
  maxRecords = 250
): Promise<WorkOrderRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'workOrders'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as WorkOrderRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'workOrders');
    return [];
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

export async function listServiceVendorsFromFirestore(
  maxRecords = 200
): Promise<ServiceVendorRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'serviceVendors'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as ServiceVendorRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'serviceVendors');
    return [];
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

/**
 * Atomically creates a work order, transitions its linked maintenance request to Assigned,
 * and updates the linked clinic asset status (e.g. Under Maintenance / Under Repair) inside a single transaction.
 * Prevents duplicate work order creation unless explicitly authorized and audited.
 */
export async function createWorkOrderAtomicInFirestore(params: {
  workOrder: WorkOrderRecord;
  updatedRequest: MaintenanceRequestRecord;
  updatedAsset?: ClinicAssetRecord;
  allowAuthorizedDuplicate?: boolean;
}): Promise<boolean> {
  if (!db || !params.workOrder.id || !params.updatedRequest.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const reqRef = doc(db, 'maintenanceRequests', params.updatedRequest.id);
      const woRef = doc(db, 'workOrders', params.workOrder.id);

      const reqSnap = await tx.get(reqRef);
      if (reqSnap.exists()) {
        const currentReq = reqSnap.data() as MaintenanceRequestRecord;
        if (currentReq.workOrderId && !params.allowAuthorizedDuplicate && currentReq.workOrderId !== params.workOrder.id) {
          throw new Error(
            `Maintenance request ${currentReq.requestCode} already has work order ${currentReq.workOrderId}.`
          );
        }
      }

      const woSnap = await tx.get(woRef);
      if (woSnap.exists()) {
        // Idempotent retry: already persisted
        return;
      }

      tx.set(woRef, stripUndefinedFields(params.workOrder));
      tx.set(reqRef, stripUndefinedFields(params.updatedRequest));

      if (params.updatedAsset?.id) {
        const assetRef = doc(db, 'clinicAssets', params.updatedAsset.id);
        tx.set(assetRef, stripUndefinedFields(params.updatedAsset));
      }
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workOrders/${params.workOrder.id}`);
    return false;
  }
}

/**
 * Atomically completes a work order and marks its linked maintenance request Completed.
 * Does NOT automatically restore or clinically certify any linked asset.
 */
export async function completeWorkOrderAtomicInFirestore(params: {
  completedWorkOrder: WorkOrderRecord;
  completedRequest?: MaintenanceRequestRecord;
}): Promise<boolean> {
  if (!db || !params.completedWorkOrder.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const woRef = doc(db, 'workOrders', params.completedWorkOrder.id);
      const woSnap = await tx.get(woRef);
      if (woSnap.exists()) {
        const existingWo = woSnap.data() as WorkOrderRecord;
        if (existingWo.status === 'Completed') {
          return;
        }
      }
      tx.set(woRef, stripUndefinedFields(params.completedWorkOrder));
      if (params.completedRequest?.id) {
        const reqRef = doc(db, 'maintenanceRequests', params.completedRequest.id);
        tx.set(reqRef, stripUndefinedFields(params.completedRequest));
      }
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workOrders/${params.completedWorkOrder.id}`);
    return false;
  }
}

// ============================================================================
// PHASE 61 — BIOMEDICAL WASTE MANAGEMENT & DISPOSAL TRACKING
// ============================================================================

export async function listWasteCategoriesFromFirestore(
  maxRecords = 100
): Promise<WasteCategoryConfig[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'wasteCategories'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as WasteCategoryConfig);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'wasteCategories');
    return [];
  }
}

export async function saveWasteCategoryInFirestore(
  category: WasteCategoryConfig
): Promise<boolean> {
  if (!db || !category.id) return false;
  try {
    await setDoc(doc(db, 'wasteCategories', category.id), stripUndefinedFields(category));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `wasteCategories/${category.id}`);
    return false;
  }
}

export async function listWasteCollectionsFromFirestore(
  maxRecords = 250
): Promise<WasteCollectionRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'wasteCollections'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as WasteCollectionRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'wasteCollections');
    return [];
  }
}

export async function saveWasteCollectionInFirestore(
  record: WasteCollectionRecord
): Promise<boolean> {
  if (!db || !record.id) return false;
  try {
    await setDoc(doc(db, 'wasteCollections', record.id), stripUndefinedFields(record));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `wasteCollections/${record.id}`);
    return false;
  }
}

export async function listWasteStorageLocationsFromFirestore(
  maxRecords = 100
): Promise<WasteStorageLocation[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'wasteStorageLocations'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as WasteStorageLocation);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'wasteStorageLocations');
    return [];
  }
}

export async function saveWasteStorageLocationInFirestore(
  location: WasteStorageLocation
): Promise<boolean> {
  if (!db || !location.id) return false;
  try {
    await setDoc(doc(db, 'wasteStorageLocations', location.id), stripUndefinedFields(location));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `wasteStorageLocations/${location.id}`);
    return false;
  }
}

export async function listWasteAgenciesFromFirestore(
  maxRecords = 100
): Promise<WasteAgencyVendor[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'wasteAgencies'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as WasteAgencyVendor);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'wasteAgencies');
    return [];
  }
}

export async function saveWasteAgencyInFirestore(
  agency: WasteAgencyVendor
): Promise<boolean> {
  if (!db || !agency.id) return false;
  try {
    await setDoc(doc(db, 'wasteAgencies', agency.id), stripUndefinedFields(agency));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `wasteAgencies/${agency.id}`);
    return false;
  }
}

export async function listWasteHandoversFromFirestore(
  maxRecords = 250
): Promise<WasteHandoverRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'wasteHandovers'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as WasteHandoverRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'wasteHandovers');
    return [];
  }
}

export async function listWasteDisposalsFromFirestore(
  maxRecords = 250
): Promise<WasteDisposalRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'wasteDisposals'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as WasteDisposalRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'wasteDisposals');
    return [];
  }
}

export async function listWasteChecklistsFromFirestore(
  maxRecords = 150
): Promise<WasteComplianceChecklistRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'wasteComplianceChecklists'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as WasteComplianceChecklistRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'wasteComplianceChecklists');
    return [];
  }
}

export async function saveWasteChecklistInFirestore(
  checklist: WasteComplianceChecklistRecord
): Promise<boolean> {
  if (!db || !checklist.id) return false;
  try {
    await setDoc(doc(db, 'wasteComplianceChecklists', checklist.id), stripUndefinedFields(checklist));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `wasteComplianceChecklists/${checklist.id}`);
    return false;
  }
}

export async function listWasteExceptionsFromFirestore(
  maxRecords = 250
): Promise<WasteComplianceExceptionRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'wasteExceptions'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as WasteComplianceExceptionRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'wasteExceptions');
    return [];
  }
}

export async function saveWasteExceptionInFirestore(
  exceptionRecord: WasteComplianceExceptionRecord
): Promise<boolean> {
  if (!db || !exceptionRecord.id) return false;
  try {
    await setDoc(doc(db, 'wasteExceptions', exceptionRecord.id), stripUndefinedFields(exceptionRecord));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `wasteExceptions/${exceptionRecord.id}`);
    return false;
  }
}

/**
 * Atomically transfers a waste collection record into a configured temporary storage location
 * and increments category-wise storage stock without marking the waste as disposed.
 */
export async function transferWasteCollectionToStorageAtomicInFirestore(params: {
  updatedCollection: WasteCollectionRecord;
  updatedStorageLocation: WasteStorageLocation;
}): Promise<boolean> {
  if (!db || !params.updatedCollection.id || !params.updatedStorageLocation.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const colRef = doc(db, 'wasteCollections', params.updatedCollection.id);
      const locRef = doc(db, 'wasteStorageLocations', params.updatedStorageLocation.id);
      const colSnap = await tx.get(colRef);
      if (colSnap.exists()) {
        const current = colSnap.data() as WasteCollectionRecord;
        if (current.status === 'In Temporary Storage' && current.storageLocationId === params.updatedStorageLocation.id) {
          return; // Safe idempotent retry
        }
        if (current.status === 'Handed Over' || current.status === 'Disposal Confirmed') {
          throw new Error(`Collection ${current.collectionCode} is already ${current.status}.`);
        }
      }
      tx.set(colRef, stripUndefinedFields(params.updatedCollection));
      tx.set(locRef, stripUndefinedFields(params.updatedStorageLocation));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `wasteCollections/${params.updatedCollection.id}`);
    return false;
  }
}

/**
 * Atomically creates an authorized waste handover, links all included collections
 * (preventing duplicate handovers), and deducts stock from affected temporary storage locations.
 */
export async function createWasteHandoverAtomicInFirestore(params: {
  handover: WasteHandoverRecord;
  updatedCollections: WasteCollectionRecord[];
  updatedStorageLocations: WasteStorageLocation[];
}): Promise<boolean> {
  if (!db || !params.handover.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const handoverRef = doc(db, 'wasteHandovers', params.handover.id);
      const existingHandoverSnap = await tx.get(handoverRef);
      if (existingHandoverSnap.exists()) {
        return; // Idempotent retry
      }

      for (const col of params.updatedCollections) {
        const colRef = doc(db, 'wasteCollections', col.id);
        const colSnap = await tx.get(colRef);
        if (colSnap.exists()) {
          const current = colSnap.data() as WasteCollectionRecord;
          if (current.handoverId && current.handoverId !== params.handover.id) {
            throw new Error(
              `Collection ${current.collectionCode} is already assigned to handover ${current.handoverCode || current.handoverId}.`
            );
          }
        }
      }

      tx.set(handoverRef, stripUndefinedFields(params.handover));
      for (const col of params.updatedCollections) {
        tx.set(doc(db, 'wasteCollections', col.id), stripUndefinedFields(col));
      }
      for (const loc of params.updatedStorageLocations) {
        tx.set(doc(db, 'wasteStorageLocations', loc.id), stripUndefinedFields(loc));
      }
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `wasteHandovers/${params.handover.id}`);
    return false;
  }
}

/**
 * Atomically records verified disposal confirmation, links the handover record,
 * and updates all originating waste collection records to Disposal Confirmed.
 */
export async function confirmWasteDisposalAtomicInFirestore(params: {
  disposal: WasteDisposalRecord;
  updatedHandover: WasteHandoverRecord;
  updatedCollections: WasteCollectionRecord[];
}): Promise<boolean> {
  if (!db || !params.disposal.id || !params.updatedHandover.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const dispRef = doc(db, 'wasteDisposals', params.disposal.id);
      const hoRef = doc(db, 'wasteHandovers', params.updatedHandover.id);

      const [dispSnap, hoSnap] = await Promise.all([tx.get(dispRef), tx.get(hoRef)]);
      if (dispSnap.exists()) {
        return; // Safe idempotent retry
      }
      if (hoSnap.exists()) {
        const currentHo = hoSnap.data() as WasteHandoverRecord;
        if (currentHo.disposalRecordId && currentHo.disposalRecordId !== params.disposal.id) {
          throw new Error(
            `Handover ${currentHo.handoverCode} already has confirmed disposal ${currentHo.disposalCode || currentHo.disposalRecordId}.`
          );
        }
      }

      tx.set(dispRef, stripUndefinedFields(params.disposal));
      tx.set(hoRef, stripUndefinedFields(params.updatedHandover));
      for (const col of params.updatedCollections) {
        tx.set(doc(db, 'wasteCollections', col.id), stripUndefinedFields(col));
      }
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `wasteDisposals/${params.disposal.id}`);
    return false;
  }
}

export async function updateWasteHandoverExceptionAtomicInFirestore(params: {
  updatedHandover: WasteHandoverRecord;
  updatedCollections: WasteCollectionRecord[];
}): Promise<boolean> {
  if (!db || !params.updatedHandover.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      tx.set(doc(db, 'wasteHandovers', params.updatedHandover.id), stripUndefinedFields(params.updatedHandover));
      for (const col of params.updatedCollections) {
        tx.set(doc(db, 'wasteCollections', col.id), stripUndefinedFields(col));
      }
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `wasteHandovers/${params.updatedHandover.id}`);
    return false;
  }
}

// ============================================================================
// PHASE 62 — FIRE SAFETY, EMERGENCY PREPAREDNESS & INCIDENT MANAGEMENT
// ============================================================================

export async function listBranchEmergencyProfilesFromFirestore(
  maxRecords = 50
): Promise<BranchEmergencyProfile[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'emergencyPreparednessProfiles'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as BranchEmergencyProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'emergencyPreparednessProfiles');
    return [];
  }
}

export async function saveBranchEmergencyProfileInFirestore(
  profile: BranchEmergencyProfile
): Promise<boolean> {
  if (!db || !profile.id) return false;
  try {
    await setDoc(doc(db, 'emergencyPreparednessProfiles', profile.id), stripUndefinedFields(profile));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `emergencyPreparednessProfiles/${profile.id}`);
    return false;
  }
}

export async function listEmergencyEquipmentFromFirestore(
  maxRecords = 250
): Promise<EmergencyEquipmentRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'emergencyEquipment'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as EmergencyEquipmentRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'emergencyEquipment');
    return [];
  }
}

export async function saveEmergencyEquipmentInFirestore(
  equipment: EmergencyEquipmentRecord
): Promise<boolean> {
  if (!db || !equipment.id) return false;
  try {
    await setDoc(doc(db, 'emergencyEquipment', equipment.id), stripUndefinedFields(equipment));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `emergencyEquipment/${equipment.id}`);
    return false;
  }
}

export async function listFireSafetyInspectionsFromFirestore(
  maxRecords = 250
): Promise<FireSafetyInspectionRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'fireSafetyInspections'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as FireSafetyInspectionRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'fireSafetyInspections');
    return [];
  }
}

export async function saveFireSafetyInspectionInFirestore(
  inspection: FireSafetyInspectionRecord
): Promise<boolean> {
  if (!db || !inspection.id) return false;
  try {
    await setDoc(doc(db, 'fireSafetyInspections', inspection.id), stripUndefinedFields(inspection));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `fireSafetyInspections/${inspection.id}`);
    return false;
  }
}

export async function listEmergencyIncidentsFromFirestore(
  maxRecords = 250
): Promise<EmergencyIncidentRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'emergencyIncidents'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as EmergencyIncidentRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'emergencyIncidents');
    return [];
  }
}

export async function saveEmergencyIncidentInFirestore(
  incident: EmergencyIncidentRecord
): Promise<boolean> {
  if (!db || !incident.id) return false;
  try {
    await setDoc(doc(db, 'emergencyIncidents', incident.id), stripUndefinedFields(incident));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `emergencyIncidents/${incident.id}`);
    return false;
  }
}

export async function listEmergencyDrillsFromFirestore(
  maxRecords = 200
): Promise<EmergencyDrillRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'emergencyDrills'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as EmergencyDrillRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'emergencyDrills');
    return [];
  }
}

export async function saveEmergencyDrillInFirestore(
  drill: EmergencyDrillRecord
): Promise<boolean> {
  if (!db || !drill.id) return false;
  try {
    await setDoc(doc(db, 'emergencyDrills', drill.id), stripUndefinedFields(drill));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `emergencyDrills/${drill.id}`);
    return false;
  }
}

export async function listStaffSafetyTrainingFromFirestore(
  maxRecords = 250
): Promise<StaffSafetyTrainingRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'staffSafetyTraining'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as StaffSafetyTrainingRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffSafetyTraining');
    return [];
  }
}

export async function saveStaffSafetyTrainingInFirestore(
  record: StaffSafetyTrainingRecord
): Promise<boolean> {
  if (!db || !record.id) return false;
  try {
    await setDoc(doc(db, 'staffSafetyTraining', record.id), stripUndefinedFields(record));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staffSafetyTraining/${record.id}`);
    return false;
  }
}

export async function listSafetyCorrectiveActionsFromFirestore(
  maxRecords = 250
): Promise<SafetyCorrectiveActionRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'safetyCorrectiveActions'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as SafetyCorrectiveActionRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'safetyCorrectiveActions');
    return [];
  }
}

export async function saveSafetyCorrectiveActionInFirestore(
  action: SafetyCorrectiveActionRecord
): Promise<boolean> {
  if (!db || !action.id) return false;
  try {
    await setDoc(doc(db, 'safetyCorrectiveActions', action.id), stripUndefinedFields(action));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `safetyCorrectiveActions/${action.id}`);
    return false;
  }
}

/**
 * Atomically flags a fire safety equipment deficiency, creates the linked Phase 60 Maintenance Request,
 * and ensures equipment verifiedSafeAfterMaintenance becomes false.
 */
export async function flagEmergencyEquipmentDeficiencyAtomicInFirestore(params: {
  updatedEquipment: EmergencyEquipmentRecord;
  maintenanceRequest: MaintenanceRequestRecord;
}): Promise<boolean> {
  if (!db || !params.updatedEquipment.id || !params.maintenanceRequest.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const eqRef = doc(db, 'emergencyEquipment', params.updatedEquipment.id);
      const mrRef = doc(db, 'maintenanceRequests', params.maintenanceRequest.id);
      const mrSnap = await tx.get(mrRef);
      if (mrSnap.exists()) {
        return; // Safe idempotent retry
      }
      tx.set(eqRef, stripUndefinedFields(params.updatedEquipment));
      tx.set(mrRef, stripUndefinedFields(params.maintenanceRequest));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `emergencyEquipment/${params.updatedEquipment.id}`);
    return false;
  }
}

/**
 * Atomically verifies a completed fire safety inspection as passed and updates any
 * eligible inspected equipment records without auto-certifying equipment under maintenance.
 */
export async function verifyFireSafetyInspectionAtomicInFirestore(params: {
  verifiedInspection: FireSafetyInspectionRecord;
  updatedEquipmentList: EmergencyEquipmentRecord[];
}): Promise<boolean> {
  if (!db || !params.verifiedInspection.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const inspRef = doc(db, 'fireSafetyInspections', params.verifiedInspection.id);
      const inspSnap = await tx.get(inspRef);
      if (inspSnap.exists()) {
        const current = inspSnap.data() as FireSafetyInspectionRecord;
        if (current.verifiedPassed) {
          return; // Safe idempotent retry
        }
      }
      tx.set(inspRef, stripUndefinedFields(params.verifiedInspection));
      for (const eq of params.updatedEquipmentList) {
        tx.set(doc(db, 'emergencyEquipment', eq.id), stripUndefinedFields(eq));
      }
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `fireSafetyInspections/${params.verifiedInspection.id}`);
    return false;
  }
}

/**
 * Atomically records a corrective action and links its ID to the originating
 * fire safety inspection, emergency incident, or drill record when applicable.
 */
export async function createSafetyCorrectiveActionAtomicInFirestore(params: {
  action: SafetyCorrectiveActionRecord;
  updatedInspection?: FireSafetyInspectionRecord;
  updatedIncident?: EmergencyIncidentRecord;
  updatedDrill?: EmergencyDrillRecord;
}): Promise<boolean> {
  if (!db || !params.action.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const actionRef = doc(db, 'safetyCorrectiveActions', params.action.id);
      const actionSnap = await tx.get(actionRef);
      if (actionSnap.exists()) {
        return; // Safe idempotent retry
      }
      tx.set(actionRef, stripUndefinedFields(params.action));
      if (params.updatedInspection) {
        tx.set(
          doc(db, 'fireSafetyInspections', params.updatedInspection.id),
          stripUndefinedFields(params.updatedInspection)
        );
      }
      if (params.updatedIncident) {
        tx.set(
          doc(db, 'emergencyIncidents', params.updatedIncident.id),
          stripUndefinedFields(params.updatedIncident)
        );
      }
      if (params.updatedDrill) {
        tx.set(
          doc(db, 'emergencyDrills', params.updatedDrill.id),
          stripUndefinedFields(params.updatedDrill)
        );
      }
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `safetyCorrectiveActions/${params.action.id}`);
    return false;
  }
}

// ============================================================================
// PHASE 63 — INFECTION PREVENTION & CONTROL MANAGEMENT
// ============================================================================

export async function listIpcPoliciesFromFirestore(
  maxRecords = 150
): Promise<InfectionControlPolicyRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'infectionControlPolicies'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as InfectionControlPolicyRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'infectionControlPolicies');
    return [];
  }
}

export async function saveIpcPolicyInFirestore(
  policy: InfectionControlPolicyRecord
): Promise<boolean> {
  if (!db || !policy.id) return false;
  try {
    await setDoc(doc(db, 'infectionControlPolicies', policy.id), stripUndefinedFields(policy));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `infectionControlPolicies/${policy.id}`);
    return false;
  }
}

export async function listHandHygieneObservationsFromFirestore(
  maxRecords = 300
): Promise<HandHygieneObservationRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'handHygieneObservations'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as HandHygieneObservationRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'handHygieneObservations');
    return [];
  }
}

export async function saveHandHygieneObservationInFirestore(
  obs: HandHygieneObservationRecord
): Promise<boolean> {
  if (!db || !obs.id) return false;
  try {
    await setDoc(doc(db, 'handHygieneObservations', obs.id), stripUndefinedFields(obs));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `handHygieneObservations/${obs.id}`);
    return false;
  }
}

export async function listCleaningSchedulesFromFirestore(
  maxRecords = 200
): Promise<CleaningScheduleRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'cleaningSchedules'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as CleaningScheduleRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'cleaningSchedules');
    return [];
  }
}

export async function saveCleaningScheduleInFirestore(
  schedule: CleaningScheduleRecord
): Promise<boolean> {
  if (!db || !schedule.id) return false;
  try {
    await setDoc(doc(db, 'cleaningSchedules', schedule.id), stripUndefinedFields(schedule));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `cleaningSchedules/${schedule.id}`);
    return false;
  }
}

export async function listCleaningTasksFromFirestore(
  maxRecords = 350
): Promise<CleaningTaskRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'cleaningTasks'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as CleaningTaskRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'cleaningTasks');
    return [];
  }
}

export async function saveCleaningTaskInFirestore(
  task: CleaningTaskRecord
): Promise<boolean> {
  if (!db || !task.id) return false;
  try {
    await setDoc(doc(db, 'cleaningTasks', task.id), stripUndefinedFields(task));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `cleaningTasks/${task.id}`);
    return false;
  }
}

export async function completeCleaningTaskAtomicInFirestore(params: {
  completedTask: CleaningTaskRecord;
  updatedSchedule?: CleaningScheduleRecord;
}): Promise<boolean> {
  if (!db || !params.completedTask.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const taskRef = doc(db, 'cleaningTasks', params.completedTask.id);
      tx.set(taskRef, stripUndefinedFields(params.completedTask));
      if (params.updatedSchedule) {
        tx.set(
          doc(db, 'cleaningSchedules', params.updatedSchedule.id),
          stripUndefinedFields(params.updatedSchedule)
        );
      }
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `cleaningTasks/${params.completedTask.id}`);
    return false;
  }
}

export async function listEquipmentDisinfectionsFromFirestore(
  maxRecords = 250
): Promise<EquipmentDisinfectionRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'equipmentDisinfections'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as EquipmentDisinfectionRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'equipmentDisinfections');
    return [];
  }
}

export async function saveEquipmentDisinfectionInFirestore(
  record: EquipmentDisinfectionRecord
): Promise<boolean> {
  if (!db || !record.id) return false;
  try {
    await setDoc(doc(db, 'equipmentDisinfections', record.id), stripUndefinedFields(record));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `equipmentDisinfections/${record.id}`);
    return false;
  }
}

export async function recordEquipmentDisinfectionWithMaintenanceAtomicInFirestore(params: {
  disinfectionRecord: EquipmentDisinfectionRecord;
  maintenanceRequest?: MaintenanceRequestRecord;
}): Promise<boolean> {
  if (!db || !params.disinfectionRecord.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const eqRef = doc(db, 'equipmentDisinfections', params.disinfectionRecord.id);
      const eqSnap = await tx.get(eqRef);
      if (eqSnap.exists()) {
        return; // Idempotent retry guard
      }
      tx.set(eqRef, stripUndefinedFields(params.disinfectionRecord));
      if (params.maintenanceRequest) {
        const mrRef = doc(db, 'maintenanceRequests', params.maintenanceRequest.id);
        const mrSnap = await tx.get(mrRef);
        if (!mrSnap.exists()) {
          tx.set(mrRef, stripUndefinedFields(params.maintenanceRequest));
        }
      }
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `equipmentDisinfections/${params.disinfectionRecord.id}`);
    return false;
  }
}

export async function listIpcIncidentsFromFirestore(
  maxRecords = 250
): Promise<InfectionControlIncidentRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'infectionControlIncidents'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as InfectionControlIncidentRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'infectionControlIncidents');
    return [];
  }
}

export async function saveIpcIncidentInFirestore(
  incident: InfectionControlIncidentRecord
): Promise<boolean> {
  if (!db || !incident.id) return false;
  try {
    await setDoc(doc(db, 'infectionControlIncidents', incident.id), stripUndefinedFields(incident));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `infectionControlIncidents/${incident.id}`);
    return false;
  }
}

export async function listIpcCorrectiveActionsFromFirestore(
  maxRecords = 250
): Promise<IpcCorrectiveActionRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'ipcCorrectiveActions'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as IpcCorrectiveActionRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'ipcCorrectiveActions');
    return [];
  }
}

export async function saveIpcCorrectiveActionInFirestore(
  action: IpcCorrectiveActionRecord
): Promise<boolean> {
  if (!db || !action.id) return false;
  try {
    await setDoc(doc(db, 'ipcCorrectiveActions', action.id), stripUndefinedFields(action));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `ipcCorrectiveActions/${action.id}`);
    return false;
  }
}

export async function createIpcCorrectiveActionAtomicInFirestore(params: {
  action: IpcCorrectiveActionRecord;
  updatedIncident?: InfectionControlIncidentRecord;
  updatedAudit?: InfectionControlAuditRecord;
}): Promise<boolean> {
  if (!db || !params.action.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const actionRef = doc(db, 'ipcCorrectiveActions', params.action.id);
      const snap = await tx.get(actionRef);
      if (snap.exists()) {
        return; // Idempotent retry guard
      }
      tx.set(actionRef, stripUndefinedFields(params.action));
      if (params.updatedIncident) {
        tx.set(
          doc(db, 'infectionControlIncidents', params.updatedIncident.id),
          stripUndefinedFields(params.updatedIncident)
        );
      }
      if (params.updatedAudit) {
        tx.set(
          doc(db, 'infectionControlAudits', params.updatedAudit.id),
          stripUndefinedFields(params.updatedAudit)
        );
      }
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `ipcCorrectiveActions/${params.action.id}`);
    return false;
  }
}

export async function listStaffIpcTrainingFromFirestore(
  maxRecords = 250
): Promise<StaffIpcTrainingRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'staffIpcTraining'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as StaffIpcTrainingRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffIpcTraining');
    return [];
  }
}

export async function saveStaffIpcTrainingInFirestore(
  record: StaffIpcTrainingRecord
): Promise<boolean> {
  if (!db || !record.id) return false;
  try {
    await setDoc(doc(db, 'staffIpcTraining', record.id), stripUndefinedFields(record));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staffIpcTraining/${record.id}`);
    return false;
  }
}

export async function listIpcAuditsFromFirestore(
  maxRecords = 250
): Promise<InfectionControlAuditRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'infectionControlAudits'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as InfectionControlAuditRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'infectionControlAudits');
    return [];
  }
}

export async function saveIpcAuditInFirestore(
  audit: InfectionControlAuditRecord
): Promise<boolean> {
  if (!db || !audit.id) return false;
  try {
    await setDoc(doc(db, 'infectionControlAudits', audit.id), stripUndefinedFields(audit));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `infectionControlAudits/${audit.id}`);
    return false;
  }
}

// ============================================================================
// PHASE 64 – CLINIC QUALITY MANAGEMENT & INCIDENT INVESTIGATION
// ============================================================================

export async function listQualityIndicatorsFromFirestore(
  maxRecords = 200
): Promise<QualityIndicatorConfig[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'qualityIndicators'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as QualityIndicatorConfig);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'qualityIndicators');
    return [];
  }
}

export async function saveQualityIndicatorInFirestore(
  indicator: QualityIndicatorConfig
): Promise<boolean> {
  if (!db || !indicator.id) return false;
  try {
    await setDoc(doc(db, 'qualityIndicators', indicator.id), stripUndefinedFields(indicator));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `qualityIndicators/${indicator.id}`);
    return false;
  }
}

export async function listQualityIndicatorResultsFromFirestore(
  maxRecords = 500
): Promise<QualityIndicatorResultSnapshot[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'qualityIndicatorResults'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as QualityIndicatorResultSnapshot);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'qualityIndicatorResults');
    return [];
  }
}

export async function saveQualityIndicatorResultInFirestore(
  snapshot: QualityIndicatorResultSnapshot
): Promise<boolean> {
  if (!db || !snapshot.id) return false;
  try {
    await setDoc(doc(db, 'qualityIndicatorResults', snapshot.id), stripUndefinedFields(snapshot));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `qualityIndicatorResults/${snapshot.id}`);
    return false;
  }
}

export async function listSafetyInvestigationsFromFirestore(
  role?: StaffRole,
  maxRecords = 250
): Promise<SafetyInvestigationCase[]> {
  if (!db || role === 'Accountant') return [];
  try {
    const snap = await getDocs(query(collection(db, 'safetyInvestigations'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as SafetyInvestigationCase);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'safetyInvestigations');
    return [];
  }
}

export async function saveSafetyInvestigationInFirestore(
  record: SafetyInvestigationCase
): Promise<boolean> {
  if (!db || !record.id) return false;
  try {
    await setDoc(doc(db, 'safetyInvestigations', record.id), stripUndefinedFields(record));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `safetyInvestigations/${record.id}`);
    return false;
  }
}

export async function createSafetyInvestigationAtomicInFirestore(
  record: SafetyInvestigationCase
): Promise<boolean> {
  if (!db || !record.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'safetyInvestigations', record.id);
      const snap = await tx.get(ref);
      if (snap.exists()) return;
      tx.set(ref, stripUndefinedFields(record));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `safetyInvestigations/${record.id}`);
    return false;
  }
}

export async function listQualityCapasFromFirestore(
  maxRecords = 300
): Promise<QualityCapaRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'qualityCapaPlans'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as QualityCapaRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'qualityCapaPlans');
    return [];
  }
}

export async function saveQualityCapaInFirestore(
  capa: QualityCapaRecord
): Promise<boolean> {
  if (!db || !capa.id) return false;
  try {
    await setDoc(doc(db, 'qualityCapaPlans', capa.id), stripUndefinedFields(capa));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `qualityCapaPlans/${capa.id}`);
    return false;
  }
}

export async function createQualityCapaAtomicInFirestore(params: {
  capa: QualityCapaRecord;
  updatedInvestigation?: SafetyInvestigationCase;
  updatedReview?: QualityManagementReviewRecord;
}): Promise<boolean> {
  if (!db || !params.capa.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const capaRef = doc(db, 'qualityCapaPlans', params.capa.id);
      const snap = await tx.get(capaRef);
      if (snap.exists()) return;
      tx.set(capaRef, stripUndefinedFields(params.capa));
      if (params.updatedInvestigation) {
        tx.set(
          doc(db, 'safetyInvestigations', params.updatedInvestigation.id),
          stripUndefinedFields(params.updatedInvestigation)
        );
      }
      if (params.updatedReview) {
        tx.set(
          doc(db, 'qualityManagementReviews', params.updatedReview.id),
          stripUndefinedFields(params.updatedReview)
        );
      }
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `qualityCapaPlans/${params.capa.id}`);
    return false;
  }
}

export async function verifyQualityCapaAtomicInFirestore(
  verifiedCapa: QualityCapaRecord
): Promise<boolean> {
  if (!db || !verifiedCapa.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const capaRef = doc(db, 'qualityCapaPlans', verifiedCapa.id);
      const snap = await tx.get(capaRef);
      if (snap.exists()) {
        const current = snap.data() as QualityCapaRecord;
        if (current.immutableClosed) {
          throw new Error('CAPA is already immutably closed.');
        }
        if (
          verifiedCapa.verifiedByUid === current.assignedToUid ||
          (current.completedByUid && verifiedCapa.verifiedByUid === current.completedByUid)
        ) {
          throw new Error('Independent verifier cannot be the CAPA assignee or executor.');
        }
      }
      tx.set(capaRef, stripUndefinedFields(verifiedCapa));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `qualityCapaPlans/${verifiedCapa.id}`);
    return false;
  }
}

export async function listQualityProjectsFromFirestore(
  maxRecords = 200
): Promise<QualityImprovementProject[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'qualityImprovementProjects'), limit(maxRecords))
    );
    return snap.docs.map((d) => d.data() as QualityImprovementProject);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'qualityImprovementProjects');
    return [];
  }
}

export async function saveQualityProjectInFirestore(
  project: QualityImprovementProject
): Promise<boolean> {
  if (!db || !project.id) return false;
  try {
    await setDoc(doc(db, 'qualityImprovementProjects', project.id), stripUndefinedFields(project));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `qualityImprovementProjects/${project.id}`);
    return false;
  }
}

export async function listQualityManagementReviewsFromFirestore(
  role?: StaffRole,
  maxRecords = 150
): Promise<QualityManagementReviewRecord[]> {
  if (!db || (role && role !== 'Admin' && role !== 'Doctor' && role !== 'Accountant')) {
    return [];
  }
  try {
    const snap = await getDocs(
      query(collection(db, 'qualityManagementReviews'), limit(maxRecords))
    );
    return snap.docs.map((d) => d.data() as QualityManagementReviewRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'qualityManagementReviews');
    return [];
  }
}

export async function saveQualityManagementReviewInFirestore(
  review: QualityManagementReviewRecord
): Promise<boolean> {
  if (!db || !review.id) return false;
  try {
    await setDoc(doc(db, 'qualityManagementReviews', review.id), stripUndefinedFields(review));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `qualityManagementReviews/${review.id}`);
    return false;
  }
}

// ============================================================================
// PHASE 65 – CLINIC LEGAL DOCUMENTS, LICENSES, PERMITS & RENEWALS
// ============================================================================

export async function listLegalDocumentCategoriesFromFirestore(
  maxRecords = 150
): Promise<LegalDocumentCategoryConfig[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'legalDocumentCategories'), limit(maxRecords))
    );
    return snap.docs.map((d) => d.data() as LegalDocumentCategoryConfig);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'legalDocumentCategories');
    return [];
  }
}

export async function saveLegalDocumentCategoryInFirestore(
  category: LegalDocumentCategoryConfig
): Promise<boolean> {
  if (!db || !category.id) return false;
  try {
    await setDoc(doc(db, 'legalDocumentCategories', category.id), stripUndefinedFields(category));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `legalDocumentCategories/${category.id}`);
    return false;
  }
}

export async function listLegalDocumentsFromFirestore(
  maxRecords = 400
): Promise<LegalDocumentRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'legalDocuments'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as LegalDocumentRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'legalDocuments');
    return [];
  }
}

export async function saveLegalDocumentInFirestore(docRecord: LegalDocumentRecord): Promise<boolean> {
  if (!db || !docRecord.id) return false;
  try {
    await setDoc(doc(db, 'legalDocuments', docRecord.id), stripUndefinedFields(docRecord));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `legalDocuments/${docRecord.id}`);
    return false;
  }
}

export async function createLegalDocumentAtomicInFirestore(
  docRecord: LegalDocumentRecord
): Promise<boolean> {
  if (!db || !docRecord.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'legalDocuments', docRecord.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        return; // Safe idempotent create
      }
      tx.set(ref, stripUndefinedFields(docRecord));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `legalDocuments/${docRecord.id}`);
    return false;
  }
}

export async function verifyLegalDocumentAtomicInFirestore(
  verifiedDoc: LegalDocumentRecord
): Promise<boolean> {
  if (!db || !verifiedDoc.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'legalDocuments', verifiedDoc.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const current = snap.data() as LegalDocumentRecord;
        if (current.status === 'Archived' || current.status === 'Revoked') {
          throw new Error(`Document ${current.documentCode} is ${current.status}.`);
        }
        if (!current.uploadedFileAttached) {
          throw new Error(`Document ${current.documentCode} lacks an attached file.`);
        }
      }
      tx.set(ref, stripUndefinedFields(verifiedDoc));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `legalDocuments/${verifiedDoc.id}`);
    return false;
  }
}

/**
 * Atomically issues a renewed LegalDocumentRecord version while keeping the
 * previous/expired document intact (linked via previousDocumentId/renewedByDocumentId)
 * and optionally marks the linked renewal task Completed.
 */
export async function issueRenewedLegalDocumentAtomicInFirestore(params: {
  preservedPreviousDocument: LegalDocumentRecord;
  renewedNewDocument: LegalDocumentRecord;
  completedRenewalTask?: LegalRenewalTaskRecord;
}): Promise<boolean> {
  if (!db || !params.preservedPreviousDocument.id || !params.renewedNewDocument.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const prevRef = doc(db, 'legalDocuments', params.preservedPreviousDocument.id);
      const newRef = doc(db, 'legalDocuments', params.renewedNewDocument.id);
      const prevSnap = await tx.get(prevRef);
      const newSnap = await tx.get(newRef);
      if (prevSnap.exists()) {
        const currentPrev = prevSnap.data() as LegalDocumentRecord;
        if (
          currentPrev.renewedByDocumentId &&
          currentPrev.renewedByDocumentId !== params.renewedNewDocument.id
        ) {
          throw new Error(
            `Document ${currentPrev.documentCode} already has successor ${currentPrev.renewedByDocumentCode}.`
          );
        }
      }
      if (!newSnap.exists()) {
        tx.set(newRef, stripUndefinedFields(params.renewedNewDocument));
      }
      tx.set(prevRef, stripUndefinedFields(params.preservedPreviousDocument));
      if (params.completedRenewalTask) {
        tx.set(
          doc(db, 'legalRenewalTasks', params.completedRenewalTask.id),
          stripUndefinedFields(params.completedRenewalTask)
        );
      }
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `legalDocuments/${params.renewedNewDocument.id}`);
    return false;
  }
}

export async function listLegalRenewalTasksFromFirestore(
  maxRecords = 300
): Promise<LegalRenewalTaskRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'legalRenewalTasks'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as LegalRenewalTaskRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'legalRenewalTasks');
    return [];
  }
}

export async function saveLegalRenewalTaskInFirestore(
  task: LegalRenewalTaskRecord
): Promise<boolean> {
  if (!db || !task.id) return false;
  try {
    await setDoc(doc(db, 'legalRenewalTasks', task.id), stripUndefinedFields(task));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `legalRenewalTasks/${task.id}`);
    return false;
  }
}

export async function createLegalRenewalAtomicInFirestore(
  task: LegalRenewalTaskRecord
): Promise<boolean> {
  if (!db || !task.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'legalRenewalTasks', task.id);
      const snap = await tx.get(ref);
      if (snap.exists()) return;
      tx.set(ref, stripUndefinedFields(task));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `legalRenewalTasks/${task.id}`);
    return false;
  }
}

export async function listRegulatoryRequirementsFromFirestore(
  maxRecords = 300
): Promise<RegulatoryRequirementChecklistRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'regulatoryRequirements'), limit(maxRecords))
    );
    return snap.docs.map((d) => d.data() as RegulatoryRequirementChecklistRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'regulatoryRequirements');
    return [];
  }
}

export async function saveRegulatoryRequirementInFirestore(
  req: RegulatoryRequirementChecklistRecord
): Promise<boolean> {
  if (!db || !req.id) return false;
  try {
    await setDoc(doc(db, 'regulatoryRequirements', req.id), stripUndefinedFields(req));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `regulatoryRequirements/${req.id}`);
    return false;
  }
}

// ============================================================================
// PHASE 66: CLINIC PROCUREMENT, PURCHASE PLANNING & VENDOR PERFORMANCE
// ============================================================================

export async function listProcurementRequestsFromFirestore(
  maxRecords = 300
): Promise<ProcurementRequestRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'procurementRequests'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as ProcurementRequestRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'procurementRequests');
    return [];
  }
}

export async function createProcurementRequestAtomicInFirestore(
  req: ProcurementRequestRecord
): Promise<boolean> {
  if (!db || !req.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'procurementRequests', req.id);
      const snap = await tx.get(ref);
      if (snap.exists()) return;
      tx.set(ref, stripUndefinedFields(req));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `procurementRequests/${req.id}`);
    return false;
  }
}

export async function saveProcurementRequestInFirestore(
  req: ProcurementRequestRecord
): Promise<boolean> {
  if (!db || !req.id) return false;
  try {
    await setDoc(doc(db, 'procurementRequests', req.id), stripUndefinedFields(req));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `procurementRequests/${req.id}`);
    return false;
  }
}

export async function approveProcurementRequestAtomicInFirestore(
  updatedRequest: ProcurementRequestRecord
): Promise<boolean> {
  if (!db || !updatedRequest.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'procurementRequests', updatedRequest.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const current = snap.data() as ProcurementRequestRecord;
        if (current.status !== 'Submitted' && current.status !== 'Under Review') {
          throw new Error(`Request ${current.requestCode} is already ${current.status}.`);
        }
        if (updatedRequest.approvedByUid && updatedRequest.approvedByUid === current.requesterUid) {
          throw new Error('Separation of duties violation: requester cannot approve own request.');
        }
      }
      tx.set(ref, stripUndefinedFields(updatedRequest));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `procurementRequests/${updatedRequest.id}`);
    return false;
  }
}

export async function convertProcurementRequestToPoAtomicInFirestore(params: {
  updatedRequest: ProcurementRequestRecord;
  purchaseOrder: PurchaseOrder;
}): Promise<boolean> {
  if (!db || !params.updatedRequest.id || !params.purchaseOrder.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const reqRef = doc(db, 'procurementRequests', params.updatedRequest.id);
      const poRef = doc(db, 'purchases', params.purchaseOrder.id);
      const reqSnap = await tx.get(reqRef);
      if (reqSnap.exists()) {
        const current = reqSnap.data() as ProcurementRequestRecord;
        if (current.linkedPurchaseOrderId) {
          throw new Error(
            `Duplicate PO prevention: ${current.requestCode} is already linked to PO ${current.linkedPurchaseOrderNumber || current.linkedPurchaseOrderId}.`
          );
        }
        if (current.status !== 'Approved') {
          throw new Error(`Request ${current.requestCode} must remain Approved before PO conversion.`);
        }
      }
      tx.set(poRef, stripUndefinedFields(params.purchaseOrder));
      tx.set(reqRef, stripUndefinedFields(params.updatedRequest));
    });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `procurementRequests/${params.updatedRequest.id}`
    );
    return false;
  }
}

export async function listProcurementQuotationsFromFirestore(
  maxRecords = 300
): Promise<ProcurementQuotationRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'procurementQuotations'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as ProcurementQuotationRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'procurementQuotations');
    return [];
  }
}

export async function saveProcurementQuotationInFirestore(
  quotation: ProcurementQuotationRecord
): Promise<boolean> {
  if (!db || !quotation.id) return false;
  try {
    await setDoc(doc(db, 'procurementQuotations', quotation.id), stripUndefinedFields(quotation));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `procurementQuotations/${quotation.id}`);
    return false;
  }
}

export async function listProcurementApprovalPoliciesFromFirestore(
  maxRecords = 50
): Promise<ProcurementApprovalPolicyConfig[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'procurementApprovalPolicies'), limit(maxRecords))
    );
    return snap.docs.map((d) => d.data() as ProcurementApprovalPolicyConfig);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'procurementApprovalPolicies');
    return [];
  }
}

export async function saveProcurementApprovalPolicyInFirestore(
  policy: ProcurementApprovalPolicyConfig
): Promise<boolean> {
  if (!db || !policy.id) return false;
  try {
    await setDoc(
      doc(db, 'procurementApprovalPolicies', policy.id),
      stripUndefinedFields(policy)
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `procurementApprovalPolicies/${policy.id}`);
    return false;
  }
}

export async function listProcurementBudgetsFromFirestore(
  maxRecords = 100
): Promise<ProcurementBudgetConfig[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'procurementBudgets'), limit(maxRecords)));
    return snap.docs.map((d) => d.data() as ProcurementBudgetConfig);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'procurementBudgets');
    return [];
  }
}

export async function saveProcurementBudgetInFirestore(
  budget: ProcurementBudgetConfig
): Promise<boolean> {
  if (!db || !budget.id) return false;
  try {
    await setDoc(doc(db, 'procurementBudgets', budget.id), stripUndefinedFields(budget));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `procurementBudgets/${budget.id}`);
    return false;
  }
}

export async function listVendorPerformanceObservationsFromFirestore(
  maxRecords = 300
): Promise<VendorPerformanceObservationRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'vendorPerformanceObservations'), limit(maxRecords))
    );
    return snap.docs.map((d) => d.data() as VendorPerformanceObservationRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'vendorPerformanceObservations');
    return [];
  }
}

export async function saveVendorPerformanceObservationInFirestore(
  obs: VendorPerformanceObservationRecord
): Promise<boolean> {
  if (!db || !obs.id) return false;
  try {
    await setDoc(
      doc(db, 'vendorPerformanceObservations', obs.id),
      stripUndefinedFields(obs)
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `vendorPerformanceObservations/${obs.id}`);
    return false;
  }
}

// ============================================================================
// Phase 67: Clinic Financial Accounting, Cash Management & Daily Reconciliation
// ============================================================================

export async function listCashRegisterSessionsFromFirestore(
  maxRecords = 300
): Promise<CashRegisterSession[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'cashRegisterSessions'), limit(maxRecords))
    );
    return snap.docs.map((d) => d.data() as CashRegisterSession);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'cashRegisterSessions');
    return [];
  }
}

export async function createCashRegisterSessionAtomicInFirestore(
  session: CashRegisterSession
): Promise<boolean> {
  if (!db || !session.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'cashRegisterSessions', session.id);
      const existing = await tx.get(ref);
      if (existing.exists()) {
        throw new Error(`Cash session ${session.sessionCode} already exists.`);
      }
      tx.set(ref, stripUndefinedFields(session));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `cashRegisterSessions/${session.id}`);
    return false;
  }
}

export async function updateCashRegisterSessionAtomicInFirestore(
  updatedSession: CashRegisterSession,
  mode: 'open_ops' | 'variance_review'
): Promise<boolean> {
  if (!db || !updatedSession.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'cashRegisterSessions', updatedSession.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const current = snap.data() as CashRegisterSession;
        if (current.immutableClosed || current.status === 'Closed') {
          throw new Error(
            `Cash session ${current.sessionCode} is closed and immutable against modifications.`
          );
        }
        if (mode === 'open_ops' && current.status !== 'Open') {
          throw new Error(`Cash session ${current.sessionCode} is no longer Open.`);
        }
        if (mode === 'variance_review') {
          if (current.status !== 'Pending Review') {
            throw new Error(
              `Cash session ${current.sessionCode} is not awaiting variance review.`
            );
          }
          if (
            updatedSession.varianceReviewedByUid &&
            updatedSession.varianceReviewedByUid === current.closedByUid
          ) {
            throw new Error(
              'Separation of duties violation: closer cannot review own significant variance.'
            );
          }
        }
      }
      tx.set(ref, stripUndefinedFields(updatedSession));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `cashRegisterSessions/${updatedSession.id}`);
    return false;
  }
}

export async function listPaymentReconciliationsFromFirestore(
  maxRecords = 300
): Promise<PaymentReconciliationRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'paymentReconciliations'), limit(maxRecords))
    );
    return snap.docs.map((d) => d.data() as PaymentReconciliationRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'paymentReconciliations');
    return [];
  }
}

export async function createPaymentReconciliationAtomicInFirestore(
  record: PaymentReconciliationRecord
): Promise<boolean> {
  if (!db || !record.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'paymentReconciliations', record.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        throw new Error(`Reconciliation ${record.reconciliationCode} already exists.`);
      }
      tx.set(ref, stripUndefinedFields(record));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `paymentReconciliations/${record.id}`);
    return false;
  }
}

export async function updatePaymentReconciliationAtomicInFirestore(
  updated: PaymentReconciliationRecord
): Promise<boolean> {
  if (!db || !updated.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'paymentReconciliations', updated.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const current = snap.data() as PaymentReconciliationRecord;
        if (current.immutableFinalized || current.status === 'Finalized') {
          throw new Error(
            `Reconciliation ${current.reconciliationCode} is finalized and immutable.`
          );
        }
      }
      tx.set(ref, stripUndefinedFields(updated));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `paymentReconciliations/${updated.id}`);
    return false;
  }
}

export async function listReceivableFollowUpsFromFirestore(
  maxRecords = 400
): Promise<ReceivableFollowUpRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'receivableFollowUps'), limit(maxRecords))
    );
    return snap.docs.map((d) => d.data() as ReceivableFollowUpRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'receivableFollowUps');
    return [];
  }
}

export async function createReceivableFollowUpInFirestore(
  record: ReceivableFollowUpRecord
): Promise<boolean> {
  if (!db || !record.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'receivableFollowUps', record.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        throw new Error(`Follow-up ${record.followUpCode} already exists.`);
      }
      tx.set(ref, stripUndefinedFields(record));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `receivableFollowUps/${record.id}`);
    return false;
  }
}

export async function listFinancialAdjustmentsFromFirestore(
  maxRecords = 400
): Promise<FinancialAdjustmentRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'financialAdjustments'), limit(maxRecords))
    );
    return snap.docs.map((d) => d.data() as FinancialAdjustmentRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'financialAdjustments');
    return [];
  }
}

export async function createFinancialAdjustmentAtomicInFirestore(
  record: FinancialAdjustmentRecord
): Promise<boolean> {
  if (!db || !record.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'financialAdjustments', record.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        throw new Error(`Adjustment ${record.adjustmentCode} already exists (append-only).`);
      }
      tx.set(ref, stripUndefinedFields(record));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `financialAdjustments/${record.id}`);
    return false;
  }
}

export async function recordFinancialSupplierPaymentAtomicInFirestore(params: {
  payment: SupplierPayment;
  nextSupplierBalanceDue?: number;
  updatedPurchaseInvoice?: PurchaseInvoice;
}): Promise<boolean> {
  if (!db || !params.payment.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const payRef = doc(db, 'supplierPayments', params.payment.id);
      const existingPay = await tx.get(payRef);
      if (existingPay.exists()) {
        throw new Error(`Duplicate supplier payment ${params.payment.paymentId} blocked.`);
      }

      if (params.updatedPurchaseInvoice?.id) {
        const pinvRef = doc(db, 'purchaseInvoices', params.updatedPurchaseInvoice.id);
        tx.set(pinvRef, stripUndefinedFields(params.updatedPurchaseInvoice));
      }

      if (params.nextSupplierBalanceDue !== undefined) {
        const supRef = doc(db, 'suppliers', params.payment.supplierId);
        const supSnap = await tx.get(supRef);
        if (supSnap.exists()) {
          tx.update(supRef, {
            balanceDue: params.nextSupplierBalanceDue,
            updatedAt: params.payment.date,
          });
        }
      }

      tx.set(payRef, stripUndefinedFields(params.payment));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `supplierPayments/${params.payment.id}`);
    return false;
  }
}

// ============================================================================
// PHASE 68: CLINIC HR, PAYROLL & STAFF COMPENSATION MANAGEMENT
// ============================================================================

export async function listCompensationStructuresFromFirestore(
  maxRecords = 300
): Promise<StaffCompensationStructure[]> {
  if (!db) return [];
  try {
    const q = query(collection(db, 'staffCompensationStructures'), limit(maxRecords));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as StaffCompensationStructure);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffCompensationStructures');
    return [];
  }
}

export async function saveCompensationStructureRevisionAtomicInFirestore(params: {
  newStructure: StaffCompensationStructure;
  supersededStructure?: StaffCompensationStructure;
}): Promise<boolean> {
  if (!db || !params.newStructure.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const newRef = doc(db, 'staffCompensationStructures', params.newStructure.id);
      const newSnap = await tx.get(newRef);
      if (newSnap.exists()) {
        throw new Error(`Compensation structure ${params.newStructure.structureCode} already exists.`);
      }

      if (params.supersededStructure?.id) {
        const oldRef = doc(db, 'staffCompensationStructures', params.supersededStructure.id);
        const oldSnap = await tx.get(oldRef);
        if (oldSnap.exists()) {
          const oldData = oldSnap.data() as StaffCompensationStructure;
          if (oldData.status !== 'Active') {
            throw new Error(`Previous compensation structure ${oldData.structureCode} is already ${oldData.status}.`);
          }
          tx.set(oldRef, stripUndefinedFields(params.supersededStructure));
        }
      }

      tx.set(newRef, stripUndefinedFields(params.newStructure));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staffCompensationStructures/${params.newStructure.id}`);
    return false;
  }
}

export async function listPayrollPoliciesFromFirestore(
  maxRecords = 50
): Promise<PayrollPolicyConfig[]> {
  if (!db) return [];
  try {
    const q = query(collection(db, 'payrollPolicies'), limit(maxRecords));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as PayrollPolicyConfig);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'payrollPolicies');
    return [];
  }
}

export async function savePayrollPolicyInFirestore(policy: PayrollPolicyConfig): Promise<boolean> {
  if (!db || !policy.id) return false;
  try {
    await setDoc(doc(db, 'payrollPolicies', policy.id), stripUndefinedFields(policy));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `payrollPolicies/${policy.id}`);
    return false;
  }
}

export async function listPayrollPeriodsFromFirestore(
  maxRecords = 200
): Promise<PayrollPeriodRecord[]> {
  if (!db) return [];
  try {
    const q = query(collection(db, 'payrollPeriods'), limit(maxRecords));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as PayrollPeriodRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'payrollPeriods');
    return [];
  }
}

export async function savePayrollPeriodInFirestore(period: PayrollPeriodRecord): Promise<boolean> {
  if (!db || !period.id) return false;
  try {
    await setDoc(doc(db, 'payrollPeriods', period.id), stripUndefinedFields(period));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `payrollPeriods/${period.id}`);
    return false;
  }
}

export async function listPayrollRunsFromFirestore(params: {
  role?: StaffRole;
  actorUid?: string;
  maxRecords?: number;
}): Promise<PayrollRunRecord[]> {
  if (!db) return [];
  const lim = params.maxRecords || 400;
  try {
    if (params.role === 'Admin' || params.role === 'Accountant') {
      const q = query(collection(db, 'payrollRuns'), limit(lim));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as PayrollRunRecord);
    }
    if (!params.actorUid) return [];
    const q = query(
      collection(db, 'payrollRuns'),
      where('staffUid', '==', params.actorUid),
      where('status', 'in', ['Approved', 'Paid']),
      limit(lim)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as PayrollRunRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'payrollRuns');
    return [];
  }
}

export async function createPayrollRunAtomicInFirestore(run: PayrollRunRecord): Promise<boolean> {
  if (!db || !run.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'payrollRuns', run.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        throw new Error(`Payroll run ${run.payrollRunCode} already exists.`);
      }
      tx.set(ref, stripUndefinedFields(run));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `payrollRuns/${run.id}`);
    return false;
  }
}

export async function updatePayrollRunAtomicInFirestore(
  nextRun: PayrollRunRecord
): Promise<boolean> {
  if (!db || !nextRun.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'payrollRuns', nextRun.id);
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error(`Payroll run ${nextRun.payrollRunCode} not found.`);
      }
      const existing = snap.data() as PayrollRunRecord;
      if (existing.immutableApproved || existing.status === 'Approved' || existing.status === 'Paid') {
        if (
          nextRun.grossEarningsPaise !== existing.grossEarningsPaise ||
          nextRun.totalDeductionsPaise !== existing.totalDeductionsPaise ||
          nextRun.netPayablePaise !== existing.netPayablePaise
        ) {
          throw new Error(`Approved payroll run ${existing.payrollRunCode} totals are immutable.`);
        }
      }
      if (nextRun.status === 'Approved' && existing.status === 'Under Review') {
        if (
          (existing.staffUid && nextRun.approvedByUid && existing.staffUid === nextRun.approvedByUid) ||
          (existing.submittedByUid && nextRun.approvedByUid && existing.submittedByUid === nextRun.approvedByUid)
        ) {
          throw new Error('Separation of duties violation: cannot approve own payroll run or submission.');
        }
      }
      tx.set(ref, stripUndefinedFields(nextRun));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `payrollRuns/${nextRun.id}`);
    return false;
  }
}

export async function listPayrollCorrectionsFromFirestore(
  maxRecords = 300
): Promise<PayrollCorrectionRecord[]> {
  if (!db) return [];
  try {
    const q = query(collection(db, 'payrollCorrections'), limit(maxRecords));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as PayrollCorrectionRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'payrollCorrections');
    return [];
  }
}

export async function createPayrollCorrectionAtomicInFirestore(params: {
  correction: PayrollCorrectionRecord;
  updatedRun: PayrollRunRecord;
}): Promise<boolean> {
  if (!db || !params.correction.id || !params.updatedRun.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const corrRef = doc(db, 'payrollCorrections', params.correction.id);
      const corrSnap = await tx.get(corrRef);
      if (corrSnap.exists()) {
        throw new Error(`Payroll correction ${params.correction.correctionCode} already exists.`);
      }
      const runRef = doc(db, 'payrollRuns', params.updatedRun.id);
      const runSnap = await tx.get(runRef);
      if (!runSnap.exists()) {
        throw new Error(`Target payroll run ${params.updatedRun.payrollRunCode} not found.`);
      }
      const existingRun = runSnap.data() as PayrollRunRecord;
      if (existingRun.status !== 'Approved' && existingRun.status !== 'Paid') {
        throw new Error('Post-approval payroll corrections require an Approved or Paid run.');
      }
      tx.set(corrRef, stripUndefinedFields(params.correction));
      tx.set(runRef, stripUndefinedFields(params.updatedRun));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `payrollCorrections/${params.correction.id}`);
    return false;
  }
}

export async function listEmployeePayslipsFromFirestore(params: {
  role?: StaffRole;
  actorUid?: string;
  maxRecords?: number;
}): Promise<EmployeePayslipRecord[]> {
  if (!db) return [];
  const lim = params.maxRecords || 400;
  try {
    if (params.role === 'Admin' || params.role === 'Accountant') {
      const q = query(collection(db, 'employeePayslips'), limit(lim));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as EmployeePayslipRecord);
    }
    if (!params.actorUid) return [];
    const q = query(
      collection(db, 'employeePayslips'),
      where('employeeUid', '==', params.actorUid),
      limit(lim)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as EmployeePayslipRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'employeePayslips');
    return [];
  }
}

export async function createEmployeePayslipAtomicInFirestore(params: {
  payslip: EmployeePayslipRecord;
  updatedRun: PayrollRunRecord;
}): Promise<boolean> {
  if (!db || !params.payslip.id || !params.updatedRun.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const pslRef = doc(db, 'employeePayslips', params.payslip.id);
      const pslSnap = await tx.get(pslRef);
      if (pslSnap.exists()) {
        throw new Error(`Payslip ${params.payslip.payslipCode} already exists.`);
      }
      const runRef = doc(db, 'payrollRuns', params.updatedRun.id);
      const runSnap = await tx.get(runRef);
      if (!runSnap.exists()) {
        throw new Error(`Payroll run ${params.updatedRun.payrollRunCode} not found.`);
      }
      const existingRun = runSnap.data() as PayrollRunRecord;
      if (existingRun.status !== 'Approved' && existingRun.status !== 'Paid') {
        throw new Error('Payslips can only be issued for Approved or Paid payroll runs.');
      }
      tx.set(pslRef, stripUndefinedFields(params.payslip));
      tx.set(runRef, stripUndefinedFields(params.updatedRun));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `employeePayslips/${params.payslip.id}`);
    return false;
  }
}

export async function recordPayrollPaymentAtomicInFirestore(params: {
  salaryPayment: SalaryPayment;
  updatedRun: PayrollRunRecord;
  updatedPayslip?: EmployeePayslipRecord;
}): Promise<boolean> {
  if (!db || !params.salaryPayment.id || !params.updatedRun.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const salRef = doc(db, 'salaryPayments', params.salaryPayment.id);
      const salSnap = await tx.get(salRef);
      if (salSnap.exists()) {
        throw new Error(`Salary payment ${params.salaryPayment.paymentId} already exists.`);
      }

      const runRef = doc(db, 'payrollRuns', params.updatedRun.id);
      const runSnap = await tx.get(runRef);
      if (!runSnap.exists()) {
        throw new Error(`Payroll run ${params.updatedRun.payrollRunCode} not found.`);
      }
      const existingRun = runSnap.data() as PayrollRunRecord;
      if (!existingRun.immutableApproved || existingRun.status !== 'Approved') {
        throw new Error(`Payroll run ${existingRun.payrollRunCode} must be Approved and not already settled.`);
      }
      const payAmt = params.salaryPayment.amountPaise || 0;
      if (existingRun.paidAmountPaise + payAmt > existingRun.netPayablePaise) {
        throw new Error('Overpayment blocked inside Firestore transaction.');
      }

      tx.set(salRef, stripUndefinedFields(params.salaryPayment));
      tx.set(runRef, stripUndefinedFields(params.updatedRun));

      if (params.updatedPayslip?.id) {
        const pslRef = doc(db, 'employeePayslips', params.updatedPayslip.id);
        const pslSnap = await tx.get(pslRef);
        if (pslSnap.exists()) {
          tx.update(pslRef, {
            paidAmountPaise: params.updatedPayslip.paidAmountPaise,
            paymentStatus: params.updatedPayslip.paymentStatus,
            updatedAt: params.updatedPayslip.updatedAt,
          });
        }
      }
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `salaryPayments/${params.salaryPayment.id}`);
    return false;
  }
}

// ============================================================================
// Phase 69: Clinic IT Infrastructure, Devices & Software License Management
// ============================================================================

export async function listSoftwareLicensesFromFirestore(params: {
  role?: StaffRole;
  itAuthorized?: boolean;
  maxRecords?: number;
}): Promise<SoftwareLicenseRecord[]> {
  if (!db) return [];
  if (params.role !== 'Admin' && !params.itAuthorized) {
    return [];
  }
  try {
    const q = query(
      collection(db, 'itSoftwareLicenses'),
      limit(params.maxRecords || 250)
    );
    const snap = await getDocs(q);
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as SoftwareLicenseRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'itSoftwareLicenses');
    return [];
  }
}

export async function saveSoftwareLicenseAtomicInFirestore(
  license: SoftwareLicenseRecord,
  isNew: boolean
): Promise<boolean> {
  if (!db || !license.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'itSoftwareLicenses', license.id);
      const snap = await tx.get(ref);
      if (isNew && snap.exists()) {
        throw new Error(`Software license ${license.licenseCode} already exists.`);
      }
      if (!isNew && !snap.exists()) {
        throw new Error(`Software license ${license.licenseCode} not found.`);
      }
      if (snap.exists()) {
        const existing = snap.data() as SoftwareLicenseRecord;
        if ((license.renewalHistory?.length || 0) < (existing.renewalHistory?.length || 0)) {
          throw new Error('Renewal history is append-only and cannot be truncated.');
        }
      }
      tx.set(ref, stripUndefinedFields(license));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `itSoftwareLicenses/${license.id}`);
    return false;
  }
}

export async function listItGovernancePoliciesFromFirestore(params: {
  role?: StaffRole;
  itAuthorized?: boolean;
  maxRecords?: number;
}): Promise<ItGovernancePolicyConfig[]> {
  if (!db) return [];
  if (params.role !== 'Admin' && !params.itAuthorized) {
    return [];
  }
  try {
    const q = query(
      collection(db, 'itGovernancePolicies'),
      limit(params.maxRecords || 50)
    );
    const snap = await getDocs(q);
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as ItGovernancePolicyConfig
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'itGovernancePolicies');
    return [];
  }
}

export async function saveItGovernancePolicyInFirestore(
  policy: ItGovernancePolicyConfig
): Promise<boolean> {
  if (!db || !policy.id) return false;
  try {
    await setDoc(doc(db, 'itGovernancePolicies', policy.id), stripUndefinedFields(policy));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `itGovernancePolicies/${policy.id}`);
    return false;
  }
}

export async function listItSupportTicketsFromFirestore(params: {
  role?: StaffRole;
  itAuthorized?: boolean;
  actorUid?: string;
  maxRecords?: number;
}): Promise<ItSupportTicketRecord[]> {
  if (!db) return [];
  const lim = params.maxRecords || 300;
  try {
    const isItStaff = params.role === 'Admin' || Boolean(params.itAuthorized);
    if (isItStaff) {
      const q = query(collection(db, 'itSupportRequests'), limit(lim));
      const snap = await getDocs(q);
      return snap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as ItSupportTicketRecord
      );
    }
    if (!params.actorUid) return [];
    const q = query(
      collection(db, 'itSupportRequests'),
      where('requesterUid', '==', params.actorUid),
      limit(lim)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const rec = { id: d.id, ...(d.data() as Record<string, unknown>) } as ItSupportTicketRecord;
      return { ...rec, internalWorkNotes: [] };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'itSupportRequests');
    return [];
  }
}

export async function saveItSupportTicketAtomicInFirestore(
  ticket: ItSupportTicketRecord,
  isNew: boolean
): Promise<boolean> {
  if (!db || !ticket.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'itSupportRequests', ticket.id);
      const snap = await tx.get(ref);
      if (isNew && snap.exists()) {
        throw new Error(`IT support ticket ${ticket.ticketCode} already exists.`);
      }
      if (!isNew) {
        if (!snap.exists()) {
          throw new Error(`IT support ticket ${ticket.ticketCode} not found.`);
        }
        const existing = snap.data() as ItSupportTicketRecord;
        if (existing.status === 'Closed') {
          throw new Error(`IT support ticket ${existing.ticketCode} is Closed and immutable.`);
        }
        if ((ticket.statusHistory?.length || 0) < (existing.statusHistory?.length || 0)) {
          throw new Error('Ticket status history cannot shrink.');
        }
      }
      tx.set(ref, stripUndefinedFields(ticket));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `itSupportRequests/${ticket.id}`);
    return false;
  }
}

export async function listItDeviceAssignmentsFromFirestore(params: {
  role?: StaffRole;
  itAuthorized?: boolean;
  actorUid?: string;
  maxRecords?: number;
}): Promise<ItDeviceAssignmentRecord[]> {
  if (!db) return [];
  const lim = params.maxRecords || 350;
  try {
    const isItStaff = params.role === 'Admin' || Boolean(params.itAuthorized);
    if (isItStaff) {
      const q = query(collection(db, 'itDeviceAssignments'), limit(lim));
      const snap = await getDocs(q);
      return snap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as ItDeviceAssignmentRecord
      );
    }
    if (!params.actorUid) return [];
    const q = query(
      collection(db, 'itDeviceAssignments'),
      where('assignedToUid', '==', params.actorUid),
      limit(lim)
    );
    const snap = await getDocs(q);
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as ItDeviceAssignmentRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'itDeviceAssignments');
    return [];
  }
}

export async function assignItDeviceAtomicInFirestore(params: {
  assignment: ItDeviceAssignmentRecord;
  updatedAsset: ClinicAssetRecord;
}): Promise<boolean> {
  if (!db || !params.assignment.id || !params.updatedAsset.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const asnRef = doc(db, 'itDeviceAssignments', params.assignment.id);
      const assetRef = doc(db, 'clinicAssets', params.updatedAsset.id);
      const [asnSnap, assetSnap] = await Promise.all([tx.get(asnRef), tx.get(assetRef)]);
      if (asnSnap.exists()) {
        throw new Error(`Assignment ${params.assignment.assignmentCode} already exists.`);
      }
      if (!assetSnap.exists()) {
        throw new Error(`IT asset ${params.updatedAsset.assetCode} not found.`);
      }
      const existingAsset = assetSnap.data() as ClinicAssetRecord;
      if (existingAsset.operationalStatus !== 'Active') {
        throw new Error(`IT asset ${existingAsset.assetCode} is not Active.`);
      }
      if (existingAsset.activeAssignmentId) {
        throw new Error(`IT asset ${existingAsset.assetCode} already has an active assignment.`);
      }
      tx.set(asnRef, stripUndefinedFields(params.assignment));
      tx.set(assetRef, stripUndefinedFields(params.updatedAsset));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `itDeviceAssignments/${params.assignment.id}`);
    return false;
  }
}

export async function returnItDeviceAtomicInFirestore(params: {
  updatedAssignment: ItDeviceAssignmentRecord;
  updatedAsset: ClinicAssetRecord;
}): Promise<boolean> {
  if (!db || !params.updatedAssignment.id || !params.updatedAsset.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const asnRef = doc(db, 'itDeviceAssignments', params.updatedAssignment.id);
      const assetRef = doc(db, 'clinicAssets', params.updatedAsset.id);
      const [asnSnap, assetSnap] = await Promise.all([tx.get(asnRef), tx.get(assetRef)]);
      if (!asnSnap.exists()) {
        throw new Error(`Assignment ${params.updatedAssignment.assignmentCode} not found.`);
      }
      const existingAsn = asnSnap.data() as ItDeviceAssignmentRecord;
      if (existingAsn.status !== 'Active') {
        throw new Error(`Assignment ${existingAsn.assignmentCode} is not Active.`);
      }
      if (!assetSnap.exists()) {
        throw new Error(`IT asset ${params.updatedAsset.assetCode} not found.`);
      }
      tx.set(asnRef, stripUndefinedFields(params.updatedAssignment));
      tx.set(assetRef, stripUndefinedFields(params.updatedAsset));
    });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `itDeviceAssignments/${params.updatedAssignment.id}`
    );
    return false;
  }
}

export async function transferItDeviceAtomicInFirestore(params: {
  closedAssignment: ItDeviceAssignmentRecord;
  newAssignment: ItDeviceAssignmentRecord;
  updatedAsset: ClinicAssetRecord;
}): Promise<boolean> {
  if (
    !db ||
    !params.closedAssignment.id ||
    !params.newAssignment.id ||
    !params.updatedAsset.id
  ) {
    return false;
  }
  try {
    await runTransaction(db, async (tx) => {
      const prevRef = doc(db, 'itDeviceAssignments', params.closedAssignment.id);
      const nextRef = doc(db, 'itDeviceAssignments', params.newAssignment.id);
      const assetRef = doc(db, 'clinicAssets', params.updatedAsset.id);
      const [prevSnap, nextSnap, assetSnap] = await Promise.all([
        tx.get(prevRef),
        tx.get(nextRef),
        tx.get(assetRef),
      ]);
      if (!prevSnap.exists()) {
        throw new Error(`Assignment ${params.closedAssignment.assignmentCode} not found.`);
      }
      const existingPrev = prevSnap.data() as ItDeviceAssignmentRecord;
      if (existingPrev.status !== 'Active') {
        throw new Error(`Assignment ${existingPrev.assignmentCode} is already ${existingPrev.status}.`);
      }
      if (nextSnap.exists()) {
        throw new Error(`New assignment ${params.newAssignment.assignmentCode} already exists.`);
      }
      if (!assetSnap.exists()) {
        throw new Error(`IT asset ${params.updatedAsset.assetCode} not found.`);
      }
      tx.set(prevRef, stripUndefinedFields(params.closedAssignment));
      tx.set(nextRef, stripUndefinedFields(params.newAssignment));
      tx.set(assetRef, stripUndefinedFields(params.updatedAsset));
    });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `itDeviceAssignments/${params.newAssignment.id}`
    );
    return false;
  }
}

export async function listItReminderDispatchesFromFirestore(params: {
  role?: StaffRole;
  itAuthorized?: boolean;
  maxRecords?: number;
}): Promise<ItReminderDispatchLog[]> {
  if (!db) return [];
  if (params.role !== 'Admin' && !params.itAuthorized) {
    return [];
  }
  try {
    const q = query(
      collection(db, 'itReminderDispatches'),
      limit(params.maxRecords || 500)
    );
    const snap = await getDocs(q);
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as ItReminderDispatchLog
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'itReminderDispatches');
    return [];
  }
}

export async function recordItReminderDispatchAtomicInFirestore(
  log: ItReminderDispatchLog
): Promise<'created' | 'already_exists' | 'failed'> {
  if (!db || !log.id) return 'failed';
  try {
    let outcome: 'created' | 'already_exists' = 'created';
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'itReminderDispatches', log.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        outcome = 'already_exists';
        return;
      }
      tx.set(ref, stripUndefinedFields(log));
    });
    return outcome;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `itReminderDispatches/${log.id}`);
    return 'failed';
  }
}

export async function saveSecurityEventInFirestore(event: SecurityEventRecord): Promise<boolean> {
  if (!db || !event.id) return false;
  try {
    const ref = doc(db, 'securityEvents', event.id);
    await setDoc(ref, stripUndefinedFields(event));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `securityEvents/${event.id}`);
    return false;
  }
}

export async function listSecurityEventsFromFirestore(params?: {
  branchId?: string;
  maxRecords?: number;
}): Promise<SecurityEventRecord[]> {
  if (!db) return [];
  try {
    const lim = params?.maxRecords || 500;
    const constraints: QueryConstraint[] = [orderBy('timestamp', 'desc'), limit(lim)];
    if (params?.branchId && params.branchId !== 'all') {
      constraints.unshift(where('branchId', '==', params.branchId));
    }
    const q = query(collection(db, 'securityEvents'), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as SecurityEventRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'securityEvents');
    return [];
  }
}

export async function saveSecurityIncidentInFirestore(incident: SecurityIncidentRecord): Promise<boolean> {
  if (!db || !incident.id) return false;
  try {
    const ref = doc(db, 'securityIncidents', incident.id);
    await setDoc(ref, stripUndefinedFields(incident));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `securityIncidents/${incident.id}`);
    return false;
  }
}

export async function listSecurityIncidentsFromFirestore(params?: {
  branchId?: string;
  maxRecords?: number;
}): Promise<SecurityIncidentRecord[]> {
  if (!db) return [];
  try {
    const lim = params?.maxRecords || 200;
    const constraints: QueryConstraint[] = [orderBy('createdAt', 'desc'), limit(lim)];
    if (params?.branchId && params.branchId !== 'all') {
      constraints.unshift(where('branchId', '==', params.branchId));
    }
    const q = query(collection(db, 'securityIncidents'), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as SecurityIncidentRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'securityIncidents');
    return [];
  }
}

export async function saveStaffAccessReviewCycleInFirestore(cycle: StaffAccessReviewCycleRecord): Promise<boolean> {
  if (!db || !cycle.id) return false;
  try {
    const ref = doc(db, 'staffAccessReviews', cycle.id);
    await setDoc(ref, stripUndefinedFields(cycle));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staffAccessReviews/${cycle.id}`);
    return false;
  }
}

export async function listStaffAccessReviewCyclesFromFirestore(params?: {
  branchId?: string;
  maxRecords?: number;
}): Promise<StaffAccessReviewCycleRecord[]> {
  if (!db) return [];
  try {
    const lim = params?.maxRecords || 100;
    const constraints: QueryConstraint[] = [orderBy('createdAt', 'desc'), limit(lim)];
    if (params?.branchId && params.branchId !== 'all') {
      constraints.unshift(where('branchId', '==', params.branchId));
    }
    const q = query(collection(db, 'staffAccessReviews'), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as StaffAccessReviewCycleRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffAccessReviews');
    return [];
  }
}

// ============================================================================
// PHASE 71: DATA PRIVACY, PATIENT CONSENT & DATA PROTECTION MANAGEMENT
// ============================================================================

export async function savePatientPrivacyPreferencesInFirestore(
  prefs: PatientPrivacyPreferences
): Promise<boolean> {
  if (!db || !prefs.patientUid) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'patientPrivacyPreferences', prefs.patientUid);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const existing = snap.data() as PatientPrivacyPreferences;
        if (prefs.currentVersion <= (existing.currentVersion || 0)) {
          throw new Error('Stale privacy preference version detected; please refresh and retry.');
        }
        if ((prefs.history?.length || 0) <= (existing.history?.length || 0)) {
          throw new Error('Privacy preference history must remain strictly append-only.');
        }
      }
      tx.set(ref, stripUndefinedFields(prefs));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `patientPrivacyPreferences/${prefs.patientUid}`);
    return false;
  }
}

export async function listPatientPrivacyPreferencesFromFirestore(
  maxRecords: number = 250
): Promise<PatientPrivacyPreferences[]> {
  if (!db) return [];
  try {
    const q = query(collection(db, 'patientPrivacyPreferences'), limit(maxRecords));
    const snap = await getDocs(q);
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as PatientPrivacyPreferences
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientPrivacyPreferences');
    return [];
  }
}

export async function savePatientDataRequestAtomicInFirestore(
  request: PatientDataAccessRequest
): Promise<boolean> {
  if (!db || !request.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'patientDataRequests', request.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const existing = snap.data() as PatientDataAccessRequest;
        if ((request.decisionHistory?.length || 0) < (existing.decisionHistory?.length || 0)) {
          throw new Error('Data access request decision history is strictly append-only.');
        }
      }
      tx.set(ref, stripUndefinedFields(request));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `patientDataRequests/${request.id}`);
    return false;
  }
}

export async function listPatientDataRequestsFromFirestore(params?: {
  branchId?: string;
  maxRecords?: number;
}): Promise<PatientDataAccessRequest[]> {
  if (!db) return [];
  try {
    const lim = params?.maxRecords || 250;
    const constraints: QueryConstraint[] = [orderBy('submittedAt', 'desc'), limit(lim)];
    if (params?.branchId && params.branchId !== 'all') {
      constraints.unshift(where('branchId', '==', params.branchId));
    }
    const q = query(collection(db, 'patientDataRequests'), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as PatientDataAccessRequest
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientDataRequests');
    return [];
  }
}

export async function saveDataDisclosureAtomicInFirestore(
  disclosure: DataExportDisclosureRecord
): Promise<boolean> {
  if (!db || !disclosure.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'dataDisclosures', disclosure.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const existing = snap.data() as DataExportDisclosureRecord;
        if ((disclosure.history?.length || 0) < (existing.history?.length || 0)) {
          throw new Error('Disclosure register audit history is strictly append-only.');
        }
      }
      tx.set(ref, stripUndefinedFields(disclosure));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `dataDisclosures/${disclosure.id}`);
    return false;
  }
}

export async function listDataDisclosuresFromFirestore(params?: {
  branchId?: string;
  maxRecords?: number;
}): Promise<DataExportDisclosureRecord[]> {
  if (!db) return [];
  try {
    const lim = params?.maxRecords || 250;
    const constraints: QueryConstraint[] = [orderBy('createdAt', 'desc'), limit(lim)];
    if (params?.branchId && params.branchId !== 'all') {
      constraints.unshift(where('branchId', '==', params.branchId));
    }
    const q = query(collection(db, 'dataDisclosures'), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as DataExportDisclosureRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'dataDisclosures');
    return [];
  }
}

export async function saveRetentionPolicyAtomicInFirestore(
  policy: DataRetentionPolicyRecord
): Promise<boolean> {
  if (!db || !policy.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'dataRetentionPolicies', policy.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const existing = snap.data() as DataRetentionPolicyRecord;
        if (policy.currentVersion <= (existing.currentVersion || 0)) {
          throw new Error('Retention policy version must increase monotonically.');
        }
        if ((policy.versionHistory?.length || 0) <= (existing.versionHistory?.length || 0)) {
          throw new Error('Retention policy version history is strictly append-only.');
        }
      }
      tx.set(ref, stripUndefinedFields(policy));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `dataRetentionPolicies/${policy.id}`);
    return false;
  }
}

export async function listRetentionPoliciesFromFirestore(
  maxRecords: number = 100
): Promise<DataRetentionPolicyRecord[]> {
  if (!db) return [];
  try {
    const q = query(collection(db, 'dataRetentionPolicies'), limit(maxRecords));
    const snap = await getDocs(q);
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as DataRetentionPolicyRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'dataRetentionPolicies');
    return [];
  }
}

export async function saveRetentionHoldInFirestore(hold: RetentionHoldRecord): Promise<boolean> {
  if (!db || !hold.id) return false;
  try {
    await setDoc(doc(db, 'retentionHolds', hold.id), stripUndefinedFields(hold));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `retentionHolds/${hold.id}`);
    return false;
  }
}

export async function listRetentionHoldsFromFirestore(
  maxRecords: number = 200
): Promise<RetentionHoldRecord[]> {
  if (!db) return [];
  try {
    const q = query(collection(db, 'retentionHolds'), limit(maxRecords));
    const snap = await getDocs(q);
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as RetentionHoldRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'retentionHolds');
    return [];
  }
}

export async function recordRetentionReviewDecisionInFirestore(
  decision: RetentionReviewDecisionRecord
): Promise<boolean> {
  if (!db || !decision.id) return false;
  try {
    await setDoc(doc(db, 'retentionReviewDecisions', decision.id), stripUndefinedFields(decision));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `retentionReviewDecisions/${decision.id}`);
    return false;
  }
}

export async function listRetentionReviewDecisionsFromFirestore(
  maxRecords: number = 200
): Promise<RetentionReviewDecisionRecord[]> {
  if (!db) return [];
  try {
    const q = query(
      collection(db, 'retentionReviewDecisions'),
      orderBy('reviewedAt', 'desc'),
      limit(maxRecords)
    );
    const snap = await getDocs(q);
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as RetentionReviewDecisionRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'retentionReviewDecisions');
    return [];
  }
}

export async function savePrivacyIncidentAtomicInFirestore(
  incident: PrivacyIncidentRecord
): Promise<boolean> {
  if (!db || !incident.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'privacyIncidents', incident.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const existing = snap.data() as PrivacyIncidentRecord;
        if ((incident.statusHistory?.length || 0) < (existing.statusHistory?.length || 0)) {
          throw new Error('Privacy incident status history is strictly append-only.');
        }
      }
      tx.set(ref, stripUndefinedFields(incident));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `privacyIncidents/${incident.id}`);
    return false;
  }
}

export async function listPrivacyIncidentsFromFirestore(params?: {
  branchId?: string;
  maxRecords?: number;
}): Promise<PrivacyIncidentRecord[]> {
  if (!db) return [];
  try {
    const lim = params?.maxRecords || 200;
    const constraints: QueryConstraint[] = [orderBy('createdAt', 'desc'), limit(lim)];
    if (params?.branchId && params.branchId !== 'all') {
      constraints.unshift(where('branchId', '==', params.branchId));
    }
    const q = query(collection(db, 'privacyIncidents'), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as PrivacyIncidentRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'privacyIncidents');
    return [];
  }
}

// ============================================================================
// PHASE 73: BUSINESS CONTINUITY, DISASTER RECOVERY & BACKUP MANAGEMENT
// ============================================================================

export async function saveBackupPolicyAtomicInFirestore(
  policy: BackupPolicyConfig
): Promise<boolean> {
  if (!db || !policy.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'backupPolicies', policy.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const existing = snap.data() as BackupPolicyConfig;
        if ((policy.versionHistory?.length || 0) < (existing.versionHistory?.length || 0)) {
          throw new Error('Backup policy version history is strictly append-only.');
        }
      }
      tx.set(ref, stripUndefinedFields(policy));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `backupPolicies/${policy.id}`);
    return false;
  }
}

export async function listBackupPoliciesFromFirestore(
  maxRecords: number = 100
): Promise<BackupPolicyConfig[]> {
  if (!db) return [];
  try {
    const q = query(collection(db, 'backupPolicies'), limit(maxRecords));
    const snap = await getDocs(q);
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as BackupPolicyConfig
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'backupPolicies');
    return [];
  }
}

export async function saveBackupExecutionJobAtomicInFirestore(
  job: BackupExecutionJobRecord
): Promise<boolean> {
  if (!db || !job.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'backupJobs', job.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const existing = snap.data() as BackupExecutionJobRecord;
        if ((job.verificationHistory?.length || 0) < (existing.verificationHistory?.length || 0)) {
          throw new Error('Backup verification history is strictly append-only.');
        }
        if ((job.lifecycleHistory?.length || 0) < (existing.lifecycleHistory?.length || 0)) {
          throw new Error('Backup lifecycle history is strictly append-only.');
        }
      }
      tx.set(ref, stripUndefinedFields(job));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `backupJobs/${job.id}`);
    return false;
  }
}

export async function listBackupExecutionJobsFromFirestore(params?: {
  branchScope?: string;
  maxRecords?: number;
}): Promise<BackupExecutionJobRecord[]> {
  if (!db) return [];
  try {
    const lim = params?.maxRecords || 200;
    const constraints: QueryConstraint[] = [orderBy('startedAt', 'desc'), limit(lim)];
    if (params?.branchScope && params.branchScope !== 'all') {
      constraints.unshift(where('branchScope', '==', params.branchScope));
    }
    const q = query(collection(db, 'backupJobs'), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as BackupExecutionJobRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'backupJobs');
    return [];
  }
}

export async function saveDrPlanAtomicInFirestore(
  plan: DisasterRecoveryPlanRecord
): Promise<boolean> {
  if (!db || !plan.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'drPlans', plan.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const existing = snap.data() as DisasterRecoveryPlanRecord;
        if (plan.version < (existing.version || 1)) {
          throw new Error('DR plan version cannot move backwards.');
        }
        if ((plan.versionHistory?.length || 0) < (existing.versionHistory?.length || 0)) {
          throw new Error('DR plan version history is strictly append-only.');
        }
      }
      tx.set(ref, stripUndefinedFields(plan));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `drPlans/${plan.id}`);
    return false;
  }
}

export async function listDrPlansFromFirestore(params?: {
  branchId?: string;
  maxRecords?: number;
}): Promise<DisasterRecoveryPlanRecord[]> {
  if (!db) return [];
  try {
    const lim = params?.maxRecords || 100;
    const constraints: QueryConstraint[] = [orderBy('updatedAt', 'desc'), limit(lim)];
    if (params?.branchId && params.branchId !== 'all') {
      constraints.unshift(where('branchId', '==', params.branchId));
    }
    const q = query(collection(db, 'drPlans'), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as DisasterRecoveryPlanRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'drPlans');
    return [];
  }
}

export async function saveRecoveryDrillAtomicInFirestore(
  drill: RecoveryDrillRecord
): Promise<boolean> {
  if (!db || !drill.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'recoveryDrills', drill.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const existing = snap.data() as RecoveryDrillRecord;
        if ((drill.auditHistory?.length || 0) < (existing.auditHistory?.length || 0)) {
          throw new Error('Recovery drill audit history is strictly append-only.');
        }
      }
      tx.set(ref, stripUndefinedFields(drill));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `recoveryDrills/${drill.id}`);
    return false;
  }
}

export async function listRecoveryDrillsFromFirestore(params?: {
  branchId?: string;
  maxRecords?: number;
}): Promise<RecoveryDrillRecord[]> {
  if (!db) return [];
  try {
    const lim = params?.maxRecords || 150;
    const constraints: QueryConstraint[] = [orderBy('startedAt', 'desc'), limit(lim)];
    if (params?.branchId && params.branchId !== 'all') {
      constraints.unshift(where('branchId', '==', params.branchId));
    }
    const q = query(collection(db, 'recoveryDrills'), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as RecoveryDrillRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'recoveryDrills');
    return [];
  }
}

export async function saveContinuityIncidentAtomicInFirestore(
  incident: ContinuityIncidentRecord
): Promise<boolean> {
  if (!db || !incident.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'continuityIncidents', incident.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const existing = snap.data() as ContinuityIncidentRecord;
        if ((incident.statusHistory?.length || 0) < (existing.statusHistory?.length || 0)) {
          throw new Error('Continuity incident status history is strictly append-only.');
        }
      }
      tx.set(ref, stripUndefinedFields(incident));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `continuityIncidents/${incident.id}`);
    return false;
  }
}

export async function listContinuityIncidentsFromFirestore(params?: {
  branchId?: string;
  maxRecords?: number;
}): Promise<ContinuityIncidentRecord[]> {
  if (!db) return [];
  try {
    const lim = params?.maxRecords || 200;
    const constraints: QueryConstraint[] = [orderBy('createdAt', 'desc'), limit(lim)];
    if (params?.branchId && params.branchId !== 'all') {
      constraints.unshift(where('branchId', '==', params.branchId));
    }
    const q = query(collection(db, 'continuityIncidents'), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as ContinuityIncidentRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'continuityIncidents');
    return [];
  }
}

// ============================================================================
// PHASE 75 — PATIENT JOURNEY, INSTRUCTIONS, DISPLAY CONFIG & PORTAL REQUESTS
// ============================================================================

export async function savePatientVisitInstructionInFirestore(
  instruction: PatientVisitInstruction
): Promise<boolean> {
  if (!db || !instruction.id) return false;
  try {
    await setDoc(
      doc(db, 'patientVisitInstructions', instruction.id),
      stripUndefinedFields(instruction),
      { merge: true }
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `patientVisitInstructions/${instruction.id}`);
    return false;
  }
}

export async function listPatientVisitInstructionsFromFirestore(params?: {
  branchId?: string;
  status?: string;
  maxRecords?: number;
}): Promise<PatientVisitInstruction[]> {
  if (!db) return [];
  try {
    const lim = params?.maxRecords || 150;
    const constraints: QueryConstraint[] = [];
    if (params?.branchId && params.branchId !== 'all') {
      constraints.push(where('branchId', '==', params.branchId));
    }
    if (params?.status) {
      constraints.push(where('status', '==', params.status));
    }
    constraints.push(limit(lim));
    const q = query(collection(db, 'patientVisitInstructions'), ...constraints);
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as PatientVisitInstruction)
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientVisitInstructions');
    return [];
  }
}

export async function saveWaitingRoomDisplayConfigInFirestore(
  config: WaitingRoomDisplayConfig
): Promise<boolean> {
  if (!db || !config.branchId) return false;
  try {
    await setDoc(
      doc(db, 'waitingRoomDisplayConfigs', config.branchId),
      stripUndefinedFields(config),
      { merge: true }
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `waitingRoomDisplayConfigs/${config.branchId}`);
    return false;
  }
}

export async function listWaitingRoomDisplayConfigsFromFirestore(): Promise<WaitingRoomDisplayConfig[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'waitingRoomDisplayConfigs'), limit(50)));
    return snap.docs.map((d) => d.data() as WaitingRoomDisplayConfig);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'waitingRoomDisplayConfigs');
    return [];
  }
}

export async function confirmPortalAppointmentInFirestore(params: {
  appointmentId: string;
  confirmationStatus: PortalBookingConfirmationStatus;
  confirmedAt: string;
  confirmedByUid: string;
  confirmedByName: string;
}): Promise<boolean> {
  if (!db || !params.appointmentId) return false;
  try {
    await updateDoc(
      doc(db, 'appointments', params.appointmentId),
      stripUndefinedFields({
        confirmationStatus: params.confirmationStatus,
        confirmedAt: params.confirmedAt,
        confirmedByUid: params.confirmedByUid,
        confirmedByName: params.confirmedByName,
      })
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `appointments/${params.appointmentId}`);
    return false;
  }
}

export async function requestAppointmentRescheduleInFirestore(params: {
  appointmentId: string;
  rescheduleRequest: PortalRescheduleRequest;
}): Promise<boolean> {
  if (!db || !params.appointmentId) return false;
  try {
    await updateDoc(
      doc(db, 'appointments', params.appointmentId),
      stripUndefinedFields({
        rescheduleRequest: params.rescheduleRequest,
      })
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `appointments/${params.appointmentId}`);
    return false;
  }
}

export async function saveClinicalDocumentationTemplateInFirestore(
  template: ClinicalDocumentationTemplate
): Promise<boolean> {
  if (!db || !template.id) return false;
  try {
    await setDoc(
      doc(db, 'clinicalDocumentationTemplates', template.id),
      stripUndefinedFields(template),
      { merge: true }
    );
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `clinicalDocumentationTemplates/${template.id}`
    );
    return false;
  }
}

export async function listClinicalDocumentationTemplatesFromFirestore(
  maxResults: number = 100
): Promise<ClinicalDocumentationTemplate[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'clinicalDocumentationTemplates'), limit(maxResults))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as ClinicalDocumentationTemplate
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'clinicalDocumentationTemplates');
    return [];
  }
}

// ============================================================================
// PHASE 77: CLINICAL KNOWLEDGE BASE, PROTOCOLS & SOPs
// ============================================================================

export async function listClinicalKnowledgeDocsFromFirestore(
  maxRecords: number = 300
): Promise<ClinicalKnowledgeDocument[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'clinicalKnowledgeDocs'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as ClinicalKnowledgeDocument
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'clinicalKnowledgeDocs');
    return [];
  }
}

export async function saveClinicalKnowledgeDocInFirestore(
  kbDoc: ClinicalKnowledgeDocument
): Promise<boolean> {
  if (!db || !kbDoc.id) return false;
  try {
    await setDoc(
      doc(db, 'clinicalKnowledgeDocs', kbDoc.id),
      stripUndefinedFields(kbDoc)
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `clinicalKnowledgeDocs/${kbDoc.id}`);
    return false;
  }
}

// ============================================================================
// PHASE 78: CLINIC PATIENT SAFETY, MEDICAL INCIDENT & CAPA MANAGEMENT
// ============================================================================

export async function listPatientSafetyIncidentsFromFirestore(
  maxRecords: number = 300
): Promise<PatientSafetyIncidentRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'patientSafetyIncidents'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as PatientSafetyIncidentRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientSafetyIncidents');
    return [];
  }
}

export async function listPatientSafetyCapasFromFirestore(
  maxRecords: number = 400
): Promise<PatientSafetyCapaRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'patientSafetyCapas'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as PatientSafetyCapaRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientSafetyCapas');
    return [];
  }
}

export async function savePatientSafetyIncidentInFirestore(
  incident: PatientSafetyIncidentRecord
): Promise<boolean> {
  if (!db || !incident.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const incRef = doc(db, 'patientSafetyIncidents', incident.id);
      const existingSnap = await tx.get(incRef);
      if (existingSnap.exists()) {
        const existingData = existingSnap.data() as PatientSafetyIncidentRecord;
        if (existingData.status === 'Closed') {
          throw new Error('Closed incident records are immutable in Firestore.');
        }
        if (incident.status === 'Resolved' || incident.status === 'Closed') {
          const capaIds = existingData.linkedCapaIds || [];
          for (const capaId of capaIds) {
            const capaSnap = await tx.get(doc(db, 'patientSafetyCapas', capaId));
            if (capaSnap.exists()) {
              const capaData = capaSnap.data() as PatientSafetyCapaRecord;
              if (
                capaData.mandatoryForResolution &&
                capaData.status !== 'Verified' &&
                capaData.status !== 'Closed'
              ) {
                throw new Error(
                  `Cannot resolve or close incident while mandatory CAPA ${capaData.capaReference} is ${capaData.status}.`
                );
              }
            }
          }
        }
      }
      tx.set(incRef, stripUndefinedFields(incident));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `patientSafetyIncidents/${incident.id}`);
    return false;
  }
}

export async function createOrUpdateSafetyCapaAtomicInFirestore(params: {
  capa: PatientSafetyCapaRecord;
  updatedIncident?: PatientSafetyIncidentRecord;
}): Promise<boolean> {
  if (!db || !params.capa.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const capaRef = doc(db, 'patientSafetyCapas', params.capa.id);
      const existingCapa = await tx.get(capaRef);
      if (existingCapa.exists()) {
        const prev = existingCapa.data() as PatientSafetyCapaRecord;
        if (prev.status === 'Closed') {
          throw new Error('Closed CAPA actions cannot be modified.');
        }
      }
      if (params.updatedIncident) {
        const incRef = doc(db, 'patientSafetyIncidents', params.updatedIncident.id);
        const existingInc = await tx.get(incRef);
        if (existingInc.exists() && (existingInc.data() as PatientSafetyIncidentRecord).status === 'Closed') {
          throw new Error('Cannot link CAPA updates to a Closed incident.');
        }
        tx.set(incRef, stripUndefinedFields(params.updatedIncident));
      }
      tx.set(capaRef, stripUndefinedFields(params.capa));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `patientSafetyCapas/${params.capa.id}`);
    return false;
  }
}

// ============================================================================
// PHASE 79: CLINICAL HANDOVER, SHIFT TRANSFER & CONTINUITY OF CARE
// ============================================================================

export async function listClinicalHandoversFromFirestore(
  maxRecords: number = 300
): Promise<ClinicalHandoverRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'clinicalHandovers'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as ClinicalHandoverRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'clinicalHandovers');
    return [];
  }
}

export async function saveClinicalHandoverInFirestore(
  handover: ClinicalHandoverRecord
): Promise<boolean> {
  if (!db || !handover.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'clinicalHandovers', handover.id);
      const existingSnap = await tx.get(ref);
      if (existingSnap.exists()) {
        const existingData = existingSnap.data() as ClinicalHandoverRecord;
        if (existingData.status === 'Cancelled') {
          throw new Error('Cancelled handover records cannot be modified.');
        }
        if (existingData.submittedSnapshot && !handover.submittedSnapshot) {
          throw new Error('Original submitted handover snapshot cannot be removed.');
        }
        if (
          existingData.lockedAfterAcknowledgement &&
          JSON.stringify(existingData.sbar) !== JSON.stringify(handover.sbar) &&
          !(
            handover.versionNumber > existingData.versionNumber &&
            handover.amendments.length > existingData.amendments.length
          )
        ) {
          throw new Error('Post-acknowledgement handover edits require a versioned amendment with reason.');
        }
      }
      tx.set(ref, stripUndefinedFields(handover));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `clinicalHandovers/${handover.id}`);
    return false;
  }
}

export async function acknowledgeHandoverWithTasksAtomicInFirestore(params: {
  updatedHandover: ClinicalHandoverRecord;
  updatedTasks: ClinicWorkflowTask[];
}): Promise<boolean> {
  if (!db || !params.updatedHandover.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const handoverRef = doc(db, 'clinicalHandovers', params.updatedHandover.id);
      const existingSnap = await tx.get(handoverRef);
      if (existingSnap.exists()) {
        const prev = existingSnap.data() as ClinicalHandoverRecord;
        if (prev.status === 'Cancelled' || prev.status === 'Completed') {
          throw new Error(`Cannot acknowledge handover in status ${prev.status}.`);
        }
      }

      for (const task of params.updatedTasks) {
        const taskRef = doc(db, 'workflowTasks', task.id);
        const taskSnap = await tx.get(taskRef);
        if (taskSnap.exists()) {
          const liveTask = taskSnap.data() as ClinicWorkflowTask;
          if (liveTask.status === 'Completed' || liveTask.status === 'Cancelled') {
            throw new Error(`Cannot transfer already ${liveTask.status} task ${liveTask.taskReference}.`);
          }
          tx.set(taskRef, stripUndefinedFields(task));
        }
      }

      tx.set(handoverRef, stripUndefinedFields(params.updatedHandover));
    });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `clinicalHandovers/${params.updatedHandover.id}`
    );
    return false;
  }
}

// ============================================================================
// Phase 80: Patient Safety Alerts & Clinical Warnings Firestore Methods
// ============================================================================

export async function fetchPatientSafetyAlertsFromFirestore(
  maxRecords = 500,
  role?: StaffRole
): Promise<PatientSafetyAlert[]> {
  if (!db) return [];
  try {
    if (role === 'Accountant') return [];
    const constraints: QueryConstraint[] = [limit(maxRecords)];
    if (role === 'Receptionist') {
      constraints.unshift(where('category', '==', 'Fall and mobility risks'));
    }
    const snap = await getDocs(
      query(collection(db, 'patientSafetyAlerts'), ...constraints)
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as PatientSafetyAlert
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientSafetyAlerts');
    return [];
  }
}

export async function savePatientSafetyAlertInFirestore(
  alert: PatientSafetyAlert
): Promise<boolean> {
  if (!db || !alert.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'patientSafetyAlerts', alert.id);
      const existingSnap = await tx.get(ref);
      if (existingSnap.exists()) {
        const existingData = existingSnap.data() as PatientSafetyAlert;
        if (existingData.status === 'Archived' && alert.status !== 'Archived') {
          throw new Error('Archived safety alerts cannot be unarchived or overwritten.');
        }
        if (
          existingData.status === 'Active' &&
          existingData.verifiedAt &&
          !alert.verifiedAt
        ) {
          throw new Error('Verified status and verification credentials cannot be removed.');
        }
      }
      tx.set(ref, stripUndefinedFields(alert));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `patientSafetyAlerts/${alert.id}`);
    return false;
  }
}

// ============================================================================
// Phase 81: Clinical Quality Indicators, Audits & Continuous Improvement
// ============================================================================

export async function fetchClinicalQualityIndicatorsFromFirestore(
  maxRecords = 200
): Promise<ClinicalQualityIndicatorDefinition[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'clinicalQualityIndicators'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) =>
        ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as ClinicalQualityIndicatorDefinition
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'clinicalQualityIndicators');
    return [];
  }
}

export async function saveClinicalQualityIndicatorInFirestore(
  indicator: ClinicalQualityIndicatorDefinition
): Promise<boolean> {
  if (!db || !indicator.id) return false;
  try {
    await setDoc(
      doc(db, 'clinicalQualityIndicators', indicator.id),
      stripUndefinedFields(indicator)
    );
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `clinicalQualityIndicators/${indicator.id}`
    );
    return false;
  }
}

export async function fetchClinicalQualityAuditsFromFirestore(
  maxRecords = 300,
  role?: StaffRole
): Promise<ClinicalQualityAuditRecord[]> {
  if (!db) return [];
  try {
    if (role === 'Accountant') return [];
    const snap = await getDocs(
      query(collection(db, 'clinicalQualityAudits'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) =>
        ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as ClinicalQualityAuditRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'clinicalQualityAudits');
    return [];
  }
}

export async function saveClinicalQualityAuditInFirestore(
  audit: ClinicalQualityAuditRecord
): Promise<boolean> {
  if (!db || !audit.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'clinicalQualityAudits', audit.id);
      const existingSnap = await tx.get(ref);
      if (existingSnap.exists()) {
        const existingData = existingSnap.data() as ClinicalQualityAuditRecord;
        if (existingData.status === 'Closed' || existingData.immutableClosed) {
          throw new Error('Closed quality audit records are immutable in Firestore.');
        }
      }
      tx.set(ref, stripUndefinedFields(audit));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `clinicalQualityAudits/${audit.id}`);
    return false;
  }
}

export async function fetchClinicalQualityPlansFromFirestore(
  maxRecords = 300,
  role?: StaffRole
): Promise<ClinicalQualityImprovementPlan[]> {
  if (!db) return [];
  try {
    if (role === 'Accountant') return [];
    const snap = await getDocs(
      query(collection(db, 'clinicalQualityImprovementPlans'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) =>
        ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as ClinicalQualityImprovementPlan
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'clinicalQualityImprovementPlans');
    return [];
  }
}

export async function saveClinicalQualityPlanInFirestore(
  plan: ClinicalQualityImprovementPlan
): Promise<boolean> {
  if (!db || !plan.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'clinicalQualityImprovementPlans', plan.id);
      const existingSnap = await tx.get(ref);
      if (existingSnap.exists()) {
        const existingData = existingSnap.data() as ClinicalQualityImprovementPlan;
        if (existingData.status === 'Closed') {
          throw new Error('Closed improvement plans cannot be overwritten.');
        }
      }
      tx.set(ref, stripUndefinedFields(plan));
    });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `clinicalQualityImprovementPlans/${plan.id}`
    );
    return false;
  }
}

// --- Phase 83: Clinical Governance, Medical Policy & Compliance ---

export async function fetchClinicalGovernancePoliciesFromFirestore(
  maxRecords = 300,
  role?: StaffRole
): Promise<ClinicalGovernancePolicyRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient') return [];
    const snap = await getDocs(
      query(collection(db, 'clinicalGovernancePolicies'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as ClinicalGovernancePolicyRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'clinicalGovernancePolicies');
    return [];
  }
}

export async function saveClinicalGovernancePolicyInFirestore(
  policy: ClinicalGovernancePolicyRecord
): Promise<boolean> {
  if (!db || !policy.id) return false;
  try {
    await setDoc(doc(db, 'clinicalGovernancePolicies', policy.id), stripUndefinedFields(policy));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `clinicalGovernancePolicies/${policy.id}`);
    return false;
  }
}

export async function fetchGovernanceCommitteesFromFirestore(
  maxRecords = 100,
  role?: StaffRole
): Promise<GovernanceCommitteeRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient') return [];
    const snap = await getDocs(
      query(collection(db, 'governanceCommittees'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as GovernanceCommitteeRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'governanceCommittees');
    return [];
  }
}

export async function saveGovernanceCommitteeInFirestore(
  committee: GovernanceCommitteeRecord
): Promise<boolean> {
  if (!db || !committee.id) return false;
  try {
    await setDoc(doc(db, 'governanceCommittees', committee.id), stripUndefinedFields(committee));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `governanceCommittees/${committee.id}`);
    return false;
  }
}

export async function fetchCommitteeMeetingsFromFirestore(
  maxRecords = 200,
  role?: StaffRole
): Promise<CommitteeMeetingRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient') return [];
    const snap = await getDocs(
      query(collection(db, 'committeeMeetings'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as CommitteeMeetingRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'committeeMeetings');
    return [];
  }
}

export async function saveCommitteeMeetingInFirestore(
  meeting: CommitteeMeetingRecord
): Promise<boolean> {
  if (!db || !meeting.id) return false;
  try {
    await setDoc(doc(db, 'committeeMeetings', meeting.id), stripUndefinedFields(meeting));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `committeeMeetings/${meeting.id}`);
    return false;
  }
}

export async function fetchInternalComplianceReviewsFromFirestore(
  maxRecords = 300,
  role?: StaffRole
): Promise<InternalComplianceReviewRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient') return [];
    const snap = await getDocs(
      query(collection(db, 'internalComplianceReviews'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as InternalComplianceReviewRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'internalComplianceReviews');
    return [];
  }
}

export async function saveInternalComplianceReviewInFirestore(
  review: InternalComplianceReviewRecord
): Promise<boolean> {
  if (!db || !review.id) return false;
  try {
    await setDoc(doc(db, 'internalComplianceReviews', review.id), stripUndefinedFields(review));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `internalComplianceReviews/${review.id}`);
    return false;
  }
}

export async function fetchStaffPolicyAcknowledgementsFromFirestore(
  maxRecords = 500,
  role?: StaffRole
): Promise<StaffPolicyAcknowledgementRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient') return [];
    const snap = await getDocs(
      query(collection(db, 'staffPolicyAcknowledgements'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as StaffPolicyAcknowledgementRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffPolicyAcknowledgements');
    return [];
  }
}

export async function saveStaffPolicyAcknowledgementInFirestore(
  ack: StaffPolicyAcknowledgementRecord
): Promise<boolean> {
  if (!db || !ack.id) return false;
  try {
    await setDoc(doc(db, 'staffPolicyAcknowledgements', ack.id), stripUndefinedFields(ack));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staffPolicyAcknowledgements/${ack.id}`);
    return false;
  }
}

export async function fetchGovernanceActionsFromFirestore(
  maxRecords = 300,
  role?: StaffRole
): Promise<GovernanceActionRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient') return [];
    const snap = await getDocs(
      query(collection(db, 'governanceActions'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as GovernanceActionRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'governanceActions');
    return [];
  }
}

export async function saveGovernanceActionInFirestore(
  action: GovernanceActionRecord
): Promise<boolean> {
  if (!db || !action.id) return false;
  try {
    await setDoc(doc(db, 'governanceActions', action.id), stripUndefinedFields(action));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `governanceActions/${action.id}`);
    return false;
  }
}

export async function fetchStaffTrainingRecordsFromFirestore(
  maxRecords = 300,
  role?: StaffRole
): Promise<StaffTrainingRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient') return [];
    const snap = await getDocs(
      query(collection(db, 'staffTrainingRecords'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as StaffTrainingRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffTrainingRecords');
    return [];
  }
}

export async function saveStaffTrainingRecordInFirestore(
  record: StaffTrainingRecord
): Promise<boolean> {
  if (!db || !record.id) return false;
  try {
    await setDoc(doc(db, 'staffTrainingRecords', record.id), stripUndefinedFields(record));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staffTrainingRecords/${record.id}`);
    return false;
  }
}

export async function fetchStaffTrainingAssignmentsFromFirestore(
  maxRecords = 500,
  role?: StaffRole
): Promise<StaffTrainingAssignmentRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient') return [];
    const snap = await getDocs(
      query(collection(db, 'staffTrainingAssignments'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as StaffTrainingAssignmentRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffTrainingAssignments');
    return [];
  }
}

export async function saveStaffTrainingAssignmentInFirestore(
  assignment: StaffTrainingAssignmentRecord
): Promise<boolean> {
  if (!db || !assignment.id) return false;
  try {
    await setDoc(doc(db, 'staffTrainingAssignments', assignment.id), stripUndefinedFields(assignment));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staffTrainingAssignments/${assignment.id}`);
    return false;
  }
}

export async function fetchStaffCompetencyRecordsFromFirestore(
  maxRecords = 300,
  role?: StaffRole
): Promise<StaffCompetencyRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient') return [];
    const snap = await getDocs(
      query(collection(db, 'staffCompetencyRecords'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as StaffCompetencyRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffCompetencyRecords');
    return [];
  }
}

export async function saveStaffCompetencyRecordInFirestore(
  competency: StaffCompetencyRecord
): Promise<boolean> {
  if (!db || !competency.id) return false;
  try {
    await setDoc(doc(db, 'staffCompetencyRecords', competency.id), stripUndefinedFields(competency));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staffCompetencyRecords/${competency.id}`);
    return false;
  }
}

export async function fetchInternalTrainingCertificatesFromFirestore(
  maxRecords = 300,
  role?: StaffRole
): Promise<InternalTrainingCertificateRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient') return [];
    const snap = await getDocs(
      query(collection(db, 'internalTrainingCertificates'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as InternalTrainingCertificateRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'internalTrainingCertificates');
    return [];
  }
}

export async function saveInternalTrainingCertificateInFirestore(
  cert: InternalTrainingCertificateRecord
): Promise<boolean> {
  if (!db || !cert.id) return false;
  try {
    await setDoc(doc(db, 'internalTrainingCertificates', cert.id), stripUndefinedFields(cert));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `internalTrainingCertificates/${cert.id}`);
    return false;
  }
}

// ============================================================================
// PHASE 85 — STAFF CREDENTIAL & LICENSE FIRESTORE ADAPTERS
// ============================================================================

export async function fetchStaffCredentialsFromFirestore(
  maxRecords = 500,
  role?: StaffRole
): Promise<StaffCredentialRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient') return [];
    const snap = await getDocs(
      query(collection(db, 'staffCredentials'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as StaffCredentialRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffCredentials');
    return [];
  }
}

export async function saveStaffCredentialInFirestore(
  credential: StaffCredentialRecord
): Promise<boolean> {
  if (!db || !credential.id) return false;
  try {
    await setDoc(doc(db, 'staffCredentials', credential.id), stripUndefinedFields(credential));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staffCredentials/${credential.id}`);
    return false;
  }
}

export async function fetchStaffCredentialRenewalsFromFirestore(
  maxRecords = 300,
  role?: StaffRole
): Promise<StaffCredentialRenewalRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient') return [];
    const snap = await getDocs(
      query(collection(db, 'staffCredentialRenewals'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as StaffCredentialRenewalRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffCredentialRenewals');
    return [];
  }
}

export async function saveStaffCredentialRenewalInFirestore(
  renewal: StaffCredentialRenewalRecord
): Promise<boolean> {
  if (!db || !renewal.id) return false;
  try {
    await setDoc(doc(db, 'staffCredentialRenewals', renewal.id), stripUndefinedFields(renewal));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staffCredentialRenewals/${renewal.id}`);
    return false;
  }
}

// ============================================================================
// PHASE 86 — STAFF SCHEDULING & WORKFORCE PLANNING FIRESTORE ADAPTERS
// ============================================================================

export async function fetchWorkforceShiftsFromFirestore(
  maxRecords = 500,
  role?: StaffRole
): Promise<WorkforceShiftRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient' || role === 'Accountant') return [];
    const snap = await getDocs(
      query(collection(db, 'workforceShifts'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as WorkforceShiftRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'workforceShifts');
    return [];
  }
}

export async function saveWorkforceShiftInFirestore(
  shift: WorkforceShiftRecord,
  expectedLockVersion?: number
): Promise<boolean> {
  if (!db || !shift.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'workforceShifts', shift.id);
      const existingSnap = await tx.get(ref);
      if (existingSnap.exists() && expectedLockVersion !== undefined) {
        const current = existingSnap.data() as WorkforceShiftRecord;
        if (current.assignmentLockVersion !== expectedLockVersion) {
          throw new Error(
            `Transaction conflict: Shift ${shift.shiftCode} was concurrently updated (lock v${current.assignmentLockVersion} vs expected v${expectedLockVersion}).`
          );
        }
      }
      tx.set(ref, stripUndefinedFields(shift));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workforceShifts/${shift.id}`);
    return false;
  }
}

export async function fetchWorkforceRostersFromFirestore(
  maxRecords = 200,
  role?: StaffRole
): Promise<WorkforceRosterVersionRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient' || role === 'Accountant') return [];
    const snap = await getDocs(
      query(collection(db, 'workforceRosters'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as WorkforceRosterVersionRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'workforceRosters');
    return [];
  }
}

export async function saveWorkforceRosterInFirestore(
  roster: WorkforceRosterVersionRecord
): Promise<boolean> {
  if (!db || !roster.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'workforceRosters', roster.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        throw new Error('Published workforce rosters are immutable and cannot be overwritten.');
      }
      tx.set(ref, stripUndefinedFields(roster));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workforceRosters/${roster.id}`);
    return false;
  }
}

export async function fetchWorkforceCoverageTargetsFromFirestore(
  maxRecords = 200,
  role?: StaffRole
): Promise<WorkforceCoverageRequirement[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient' || role === 'Accountant') return [];
    const snap = await getDocs(
      query(collection(db, 'workforceCoverageTargets'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as WorkforceCoverageRequirement
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'workforceCoverageTargets');
    return [];
  }
}

export async function saveWorkforceCoverageTargetInFirestore(
  target: WorkforceCoverageRequirement
): Promise<boolean> {
  if (!db || !target.id) return false;
  try {
    await setDoc(doc(db, 'workforceCoverageTargets', target.id), stripUndefinedFields(target));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workforceCoverageTargets/${target.id}`);
    return false;
  }
}

export async function fetchShiftSwapRequestsFromFirestore(
  maxRecords = 300,
  role?: StaffRole
): Promise<ShiftSwapRequestRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient' || role === 'Accountant') return [];
    const snap = await getDocs(
      query(collection(db, 'shiftSwapRequests'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as ShiftSwapRequestRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'shiftSwapRequests');
    return [];
  }
}

export async function saveShiftSwapRequestInFirestore(
  swap: ShiftSwapRequestRecord
): Promise<boolean> {
  if (!db || !swap.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'shiftSwapRequests', swap.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const existing = snap.data() as ShiftSwapRequestRecord;
        if (existing.status === 'Approved' && swap.status !== 'Approved') {
          throw new Error('Approved shift swaps are finalized and cannot be reverted.');
        }
      }
      tx.set(ref, stripUndefinedFields(swap));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `shiftSwapRequests/${swap.id}`);
    return false;
  }
}

// ---------------------------------------------------------------------------
// PHASE 87 — STAFF PERFORMANCE, APPRAISAL & PROFESSIONAL DEVELOPMENT
// ---------------------------------------------------------------------------

export async function fetchAppraisalCyclesFromFirestore(
  maxRecords = 100,
  role?: StaffRole
): Promise<AppraisalCycleRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient') return [];
    const snap = await getDocs(
      query(collection(db, 'appraisalCycles'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as AppraisalCycleRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'appraisalCycles');
    return [];
  }
}

export async function saveAppraisalCycleInFirestore(
  cycle: AppraisalCycleRecord
): Promise<boolean> {
  if (!db || !cycle.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'appraisalCycles', cycle.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const existing = snap.data() as AppraisalCycleRecord;
        if (existing.status === 'Archived') {
          throw new Error('Archived appraisal cycles cannot be modified.');
        }
      }
      tx.set(ref, stripUndefinedFields(cycle));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `appraisalCycles/${cycle.id}`);
    return false;
  }
}

export async function fetchStaffAppraisalsFromFirestore(
  maxRecords = 300,
  role?: StaffRole,
  uid?: string
): Promise<StaffAppraisalRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient' || !uid) return [];
    if (role === 'Admin') {
      const snap = await getDocs(
        query(collection(db, 'staffAppraisals'), limit(maxRecords))
      );
      return snap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as StaffAppraisalRecord
      );
    }
    const ownSnap = await getDocs(
      query(collection(db, 'staffAppraisals'), where('staffUid', '==', uid), limit(maxRecords))
    );
    const merged = new Map<string, StaffAppraisalRecord>();
    ownSnap.docs.forEach((d) => {
      merged.set(d.id, { id: d.id, ...(d.data() as Record<string, unknown>) } as StaffAppraisalRecord);
    });
    if (role === 'Doctor') {
      const revSnap = await getDocs(
        query(collection(db, 'staffAppraisals'), where('reviewerUid', '==', uid), limit(maxRecords))
      );
      revSnap.docs.forEach((d) => {
        merged.set(d.id, { id: d.id, ...(d.data() as Record<string, unknown>) } as StaffAppraisalRecord);
      });
    }
    return Array.from(merged.values());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffAppraisals');
    return [];
  }
}

export async function saveStaffAppraisalInFirestore(
  appraisal: StaffAppraisalRecord,
  expectedLockVersion?: number
): Promise<boolean> {
  if (!db || !appraisal.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'staffAppraisals', appraisal.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const existing = snap.data() as StaffAppraisalRecord;
        if (
          typeof expectedLockVersion === 'number' &&
          existing.lockVersion !== expectedLockVersion
        ) {
          throw new Error('Concurrent modification conflict on appraisal record.');
        }
        if (
          existing.status === 'Closed' &&
          appraisal.revisionNumber <= existing.revisionNumber &&
          appraisal.disputeStatus === existing.disputeStatus &&
          appraisal.acknowledgedByStaff === existing.acknowledgedByStaff &&
          appraisal.staffComments === existing.staffComments
        ) {
          throw new Error('Closed appraisals are immutable unless an authorized revision or staff response is recorded.');
        }
      }
      tx.set(ref, stripUndefinedFields(appraisal));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staffAppraisals/${appraisal.id}`);
    return false;
  }
}

export async function fetchStaffDevelopmentGoalsFromFirestore(
  maxRecords = 300,
  role?: StaffRole,
  uid?: string
): Promise<StaffDevelopmentGoalRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient' || !uid) return [];
    if (role === 'Admin') {
      const snap = await getDocs(
        query(collection(db, 'staffDevelopmentGoals'), limit(maxRecords))
      );
      return snap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as StaffDevelopmentGoalRecord
      );
    }
    const ownSnap = await getDocs(
      query(collection(db, 'staffDevelopmentGoals'), where('staffUid', '==', uid), limit(maxRecords))
    );
    const merged = new Map<string, StaffDevelopmentGoalRecord>();
    ownSnap.docs.forEach((d) => {
      merged.set(d.id, { id: d.id, ...(d.data() as Record<string, unknown>) } as StaffDevelopmentGoalRecord);
    });
    if (role === 'Doctor') {
      const mgrSnap = await getDocs(
        query(collection(db, 'staffDevelopmentGoals'), where('managerUid', '==', uid), limit(maxRecords))
      );
      mgrSnap.docs.forEach((d) => {
        merged.set(d.id, { id: d.id, ...(d.data() as Record<string, unknown>) } as StaffDevelopmentGoalRecord);
      });
    }
    return Array.from(merged.values());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffDevelopmentGoals');
    return [];
  }
}

export async function saveStaffDevelopmentGoalInFirestore(
  goal: StaffDevelopmentGoalRecord
): Promise<boolean> {
  if (!db || !goal.id) return false;
  try {
    await setDoc(doc(db, 'staffDevelopmentGoals', goal.id), stripUndefinedFields(goal));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staffDevelopmentGoals/${goal.id}`);
    return false;
  }
}

export async function fetchStaffRecognitionSupportFromFirestore(
  maxRecords = 300,
  role?: StaffRole,
  uid?: string
): Promise<StaffRecognitionSupportRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient' || !uid) return [];
    if (role === 'Admin') {
      const snap = await getDocs(
        query(collection(db, 'staffRecognitionSupport'), limit(maxRecords))
      );
      return snap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as StaffRecognitionSupportRecord
      );
    }
    const ownSnap = await getDocs(
      query(collection(db, 'staffRecognitionSupport'), where('staffUid', '==', uid), limit(maxRecords))
    );
    const merged = new Map<string, StaffRecognitionSupportRecord>();
    ownSnap.docs.forEach((d) => {
      merged.set(d.id, { id: d.id, ...(d.data() as Record<string, unknown>) } as StaffRecognitionSupportRecord);
    });
    if (role === 'Doctor') {
      const authSnap = await getDocs(
        query(collection(db, 'staffRecognitionSupport'), where('authorUid', '==', uid), limit(maxRecords))
      );
      authSnap.docs.forEach((d) => {
        merged.set(d.id, { id: d.id, ...(d.data() as Record<string, unknown>) } as StaffRecognitionSupportRecord);
      });
    }
    return Array.from(merged.values());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffRecognitionSupport');
    return [];
  }
}

export async function saveStaffRecognitionSupportInFirestore(
  record: StaffRecognitionSupportRecord
): Promise<boolean> {
  if (!db || !record.id) return false;
  try {
    await setDoc(doc(db, 'staffRecognitionSupport', record.id), stripUndefinedFields(record));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staffRecognitionSupport/${record.id}`);
    return false;
  }
}

// ---------------------------------------------------------------------------
// PHASE 88 — STAFF WELLNESS, OCCUPATIONAL HEALTH & WORKPLACE SAFETY
// ---------------------------------------------------------------------------

export async function fetchStaffWellnessProgramsFromFirestore(
  maxRecords = 150,
  role?: StaffRole
): Promise<StaffWellnessProgramRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient') return [];
    const snap = await getDocs(
      query(collection(db, 'staffWellnessPrograms'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as StaffWellnessProgramRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffWellnessPrograms');
    return [];
  }
}

export async function saveStaffWellnessProgramInFirestore(
  program: StaffWellnessProgramRecord
): Promise<boolean> {
  if (!db || !program.id) return false;
  try {
    await setDoc(doc(db, 'staffWellnessPrograms', program.id), stripUndefinedFields(program));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staffWellnessPrograms/${program.id}`);
    return false;
  }
}

export async function fetchStaffWellnessParticipationsFromFirestore(
  maxRecords = 300,
  role?: StaffRole,
  uid?: string
): Promise<StaffWellnessParticipationRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient' || !uid) return [];
    // Strict least-privilege: individual participation and optional check-in feelings are private to the staff member
    const snap = await getDocs(
      query(
        collection(db, 'staffWellnessParticipations'),
        where('staffUid', '==', uid),
        limit(maxRecords)
      )
    );
    return snap.docs.map(
      (d) =>
        ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as StaffWellnessParticipationRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffWellnessParticipations');
    return [];
  }
}

export async function saveStaffWellnessParticipationInFirestore(
  record: StaffWellnessParticipationRecord
): Promise<boolean> {
  if (!db || !record.id) return false;
  try {
    await setDoc(doc(db, 'staffWellnessParticipations', record.id), stripUndefinedFields(record));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staffWellnessParticipations/${record.id}`);
    return false;
  }
}

export async function fetchOccupationalHealthRecordsFromFirestore(
  maxRecords = 250,
  role?: StaffRole,
  uid?: string,
  occupationalHealthAuthorized?: boolean,
  safetyOfficerAuthorized?: boolean
): Promise<OccupationalHealthRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient' || !uid) return [];
    if (
      role === 'Admin' ||
      occupationalHealthAuthorized === true ||
      (role === 'Doctor' && safetyOfficerAuthorized === true)
    ) {
      const snap = await getDocs(
        query(collection(db, 'occupationalHealthRecords'), limit(maxRecords))
      );
      return snap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as OccupationalHealthRecord
      );
    }
    const ownSnap = await getDocs(
      query(collection(db, 'occupationalHealthRecords'), where('staffUid', '==', uid), limit(maxRecords))
    );
    return ownSnap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as OccupationalHealthRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'occupationalHealthRecords');
    return [];
  }
}

export async function saveOccupationalHealthRecordInFirestore(
  record: OccupationalHealthRecord,
  expectedLockVersion?: number
): Promise<boolean> {
  if (!db || !record.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'occupationalHealthRecords', record.id);
      const snap = await tx.get(ref);
      if (snap.exists() && typeof expectedLockVersion === 'number') {
        const current = snap.data() as OccupationalHealthRecord;
        if (current.lockVersion !== expectedLockVersion) {
          throw new Error(
            `Transaction conflict on occupational health record ${record.recordCode}.`
          );
        }
      }
      tx.set(ref, stripUndefinedFields(record));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `occupationalHealthRecords/${record.id}`);
    return false;
  }
}

export async function fetchOccupationalHealthConfidentialFromFirestore(
  maxRecords = 250,
  role?: StaffRole,
  uid?: string,
  occupationalHealthAuthorized?: boolean
): Promise<OccupationalHealthConfidentialRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient' || !uid) return [];
    // Strict split-collection isolation: Admin/HR/Managers/Receptionist/Pharmacist/Accountant cannot list all confidential OH records
    if (occupationalHealthAuthorized === true && (role === 'Doctor' || role === 'Admin')) {
      const snap = await getDocs(
        query(collection(db, 'occupationalHealthConfidential'), limit(maxRecords))
      );
      return snap.docs.map(
        (d) =>
          ({
            id: d.id,
            ...(d.data() as Record<string, unknown>),
          }) as OccupationalHealthConfidentialRecord
      );
    }
    const ownSnap = await getDocs(
      query(
        collection(db, 'occupationalHealthConfidential'),
        where('staffUid', '==', uid),
        limit(maxRecords)
      )
    );
    return ownSnap.docs.map(
      (d) =>
        ({
          id: d.id,
          ...(d.data() as Record<string, unknown>),
        }) as OccupationalHealthConfidentialRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'occupationalHealthConfidential');
    return [];
  }
}

export async function saveOccupationalHealthConfidentialInFirestore(
  record: OccupationalHealthConfidentialRecord
): Promise<boolean> {
  if (!db || !record.id) return false;
  try {
    await setDoc(
      doc(db, 'occupationalHealthConfidential', record.id),
      stripUndefinedFields(record)
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `occupationalHealthConfidential/${record.id}`);
    return false;
  }
}

export async function fetchWorkplaceExposureIncidentsFromFirestore(
  maxRecords = 300,
  role?: StaffRole,
  uid?: string,
  safetyOfficerAuthorized?: boolean,
  occupationalHealthAuthorized?: boolean
): Promise<WorkplaceExposureIncidentRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient' || !uid) return [];
    if (
      role === 'Admin' ||
      role === 'Doctor' ||
      safetyOfficerAuthorized === true ||
      occupationalHealthAuthorized === true
    ) {
      const snap = await getDocs(
        query(collection(db, 'workplaceExposureIncidents'), limit(maxRecords))
      );
      return snap.docs.map(
        (d) =>
          ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as WorkplaceExposureIncidentRecord
      );
    }
    const ownSnap = await getDocs(
      query(
        collection(db, 'workplaceExposureIncidents'),
        where('reportedByUid', '==', uid),
        limit(maxRecords)
      )
    );
    return ownSnap.docs.map(
      (d) =>
        ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as WorkplaceExposureIncidentRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'workplaceExposureIncidents');
    return [];
  }
}

export async function saveWorkplaceExposureIncidentInFirestore(
  record: WorkplaceExposureIncidentRecord,
  expectedLockVersion?: number
): Promise<boolean> {
  if (!db || !record.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'workplaceExposureIncidents', record.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const current = snap.data() as WorkplaceExposureIncidentRecord;
        if (
          typeof expectedLockVersion === 'number' &&
          current.lockVersion !== expectedLockVersion
        ) {
          throw new Error(
            `Transaction conflict on exposure incident ${record.exposureCode}.`
          );
        }
        if (current.followUpStatus === 'Verified & Closed') {
          throw new Error(
            `Closed workplace exposure incident ${record.exposureCode} is immutable.`
          );
        }
      }
      tx.set(ref, stripUndefinedFields(record));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workplaceExposureIncidents/${record.id}`);
    return false;
  }
}

export async function fetchWorkplaceSafetyInspectionsFromFirestore(
  maxRecords = 250,
  role?: StaffRole
): Promise<WorkplaceSafetyInspectionRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient') return [];
    const snap = await getDocs(
      query(collection(db, 'workplaceSafetyInspections'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) =>
        ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as WorkplaceSafetyInspectionRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'workplaceSafetyInspections');
    return [];
  }
}

export async function saveWorkplaceSafetyInspectionInFirestore(
  record: WorkplaceSafetyInspectionRecord,
  expectedLockVersion?: number
): Promise<boolean> {
  if (!db || !record.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'workplaceSafetyInspections', record.id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const current = snap.data() as WorkplaceSafetyInspectionRecord;
        if (current.isFinalized) {
          throw new Error(
            `Finalized workplace safety inspection ${record.inspectionCode} is immutable.`
          );
        }
        if (
          typeof expectedLockVersion === 'number' &&
          current.lockVersion !== expectedLockVersion
        ) {
          throw new Error(
            `Transaction conflict on inspection ${record.inspectionCode}.`
          );
        }
      }
      tx.set(ref, stripUndefinedFields(record));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workplaceSafetyInspections/${record.id}`);
    return false;
  }
}

export async function fetchWorkloadFatiguePoliciesFromFirestore(
  maxRecords = 20,
  role?: StaffRole
): Promise<WorkloadFatiguePolicyConfig[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient') return [];
    const snap = await getDocs(
      query(collection(db, 'workloadFatiguePolicies'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as WorkloadFatiguePolicyConfig
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'workloadFatiguePolicies');
    return [];
  }
}

export async function saveWorkloadFatiguePolicyInFirestore(
  policy: WorkloadFatiguePolicyConfig
): Promise<boolean> {
  if (!db || !policy.id) return false;
  try {
    await setDoc(doc(db, 'workloadFatiguePolicies', policy.id), stripUndefinedFields(policy));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workloadFatiguePolicies/${policy.id}`);
    return false;
  }
}

export async function fetchStaffWellnessSupportRequestsFromFirestore(
  maxRecords = 250,
  role?: StaffRole,
  uid?: string,
  safetyOfficerAuthorized?: boolean,
  occupationalHealthAuthorized?: boolean
): Promise<StaffWellnessSupportRequestRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient' || !uid) return [];
    if (
      role === 'Admin' ||
      occupationalHealthAuthorized === true ||
      (role === 'Doctor' && safetyOfficerAuthorized === true)
    ) {
      const snap = await getDocs(
        query(collection(db, 'staffWellnessSupportRequests'), limit(maxRecords))
      );
      return snap.docs.map(
        (d) =>
          ({
            id: d.id,
            ...(d.data() as Record<string, unknown>),
          }) as StaffWellnessSupportRequestRecord
      );
    }
    const ownSnap = await getDocs(
      query(
        collection(db, 'staffWellnessSupportRequests'),
        where('staffUid', '==', uid),
        limit(maxRecords)
      )
    );
    return ownSnap.docs.map(
      (d) =>
        ({
          id: d.id,
          ...(d.data() as Record<string, unknown>),
        }) as StaffWellnessSupportRequestRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffWellnessSupportRequests');
    return [];
  }
}

export async function saveStaffWellnessSupportRequestInFirestore(
  record: StaffWellnessSupportRequestRecord
): Promise<boolean> {
  if (!db || !record.id) return false;
  try {
    await setDoc(
      doc(db, 'staffWellnessSupportRequests', record.id),
      stripUndefinedFields(record)
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staffWellnessSupportRequests/${record.id}`);
    return false;
  }
}

// ==========================================
// Phase 89: Patient Education & Preventive Care Firestore Persistence
// ==========================================

export async function fetchPatientEducationResourcesFromFirestore(
  maxRecords = 250,
  role?: StaffRole,
  uid?: string
): Promise<PatientEducationResourceRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient' || role === 'Accountant') return [];
    if (role === 'Receptionist') {
      const snap = await getDocs(
        query(
          collection(db, 'patientEducationResources'),
          where('status', '==', 'Published'),
          where('doctorApproved', '==', true),
          limit(maxRecords)
        )
      );
      return snap.docs.map(
        (d) =>
          ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as PatientEducationResourceRecord
      );
    }
    if (role === 'Pharmacist' && uid) {
      const [pubSnap, ownSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'patientEducationResources'),
            where('status', '==', 'Published'),
            where('doctorApproved', '==', true),
            limit(maxRecords)
          )
        ),
        getDocs(
          query(
            collection(db, 'patientEducationResources'),
            where('authorUid', '==', uid),
            where('category', '==', 'Medicine Safety Education'),
            limit(maxRecords)
          )
        ),
      ]);
      const byId = new Map<string, PatientEducationResourceRecord>();
      for (const d of [...pubSnap.docs, ...ownSnap.docs]) {
        byId.set(d.id, {
          id: d.id,
          ...(d.data() as Record<string, unknown>),
        } as PatientEducationResourceRecord);
      }
      return Array.from(byId.values());
    }
    const snap = await getDocs(query(collection(db, 'patientEducationResources'), limit(maxRecords)));
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as PatientEducationResourceRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientEducationResources');
    return [];
  }
}

export async function savePatientEducationResourceInFirestore(
  record: PatientEducationResourceRecord,
  expectedLockVersion?: number
): Promise<boolean> {
  if (!db || !record.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'patientEducationResources', record.id);
      const snap = await tx.get(ref);
      if (snap.exists() && typeof expectedLockVersion === 'number') {
        const current = snap.data() as PatientEducationResourceRecord;
        if (current.lockVersion !== expectedLockVersion) {
          throw new Error(
            `Version conflict on education guide ${record.resourceCode}. Please refresh.`
          );
        }
      }
      tx.set(ref, stripUndefinedFields(record));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `patientEducationResources/${record.id}`);
    return false;
  }
}

export async function fetchPatientEducationSharesFromFirestore(
  maxRecords = 300,
  role?: StaffRole
): Promise<PatientEducationShareRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient' || role === 'Accountant') return [];
    const snap = await getDocs(query(collection(db, 'patientEducationShares'), limit(maxRecords)));
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as PatientEducationShareRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientEducationShares');
    return [];
  }
}

export async function savePatientEducationShareInFirestore(
  share: PatientEducationShareRecord
): Promise<boolean> {
  if (!db || !share.id) return false;
  try {
    await setDoc(doc(db, 'patientEducationShares', share.id), stripUndefinedFields(share));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `patientEducationShares/${share.id}`);
    return false;
  }
}

export async function fetchPatientEducationBookmarksFromFirestore(
  maxRecords = 400,
  role?: StaffRole
): Promise<PatientEducationBookmarkRecord[]> {
  if (!db) return [];
  try {
    if (role !== 'Admin' && role !== 'Doctor') return [];
    const snap = await getDocs(
      query(collection(db, 'patientEducationBookmarks'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) =>
        ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as PatientEducationBookmarkRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientEducationBookmarks');
    return [];
  }
}

export async function savePatientEducationBookmarkInFirestore(
  bookmark: PatientEducationBookmarkRecord
): Promise<boolean> {
  if (!db || !bookmark.id) return false;
  try {
    await setDoc(doc(db, 'patientEducationBookmarks', bookmark.id), stripUndefinedFields(bookmark));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `patientEducationBookmarks/${bookmark.id}`);
    return false;
  }
}

export async function fetchPatientEducationFeedbackFromFirestore(
  maxRecords = 300,
  role?: StaffRole
): Promise<PatientEducationFeedbackRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient' || role === 'Accountant') return [];
    const snap = await getDocs(query(collection(db, 'patientEducationFeedback'), limit(maxRecords)));
    return snap.docs.map(
      (d) =>
        ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as PatientEducationFeedbackRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientEducationFeedback');
    return [];
  }
}

export async function savePatientEducationFeedbackInFirestore(
  feedback: PatientEducationFeedbackRecord
): Promise<boolean> {
  if (!db || !feedback.id) return false;
  try {
    await setDoc(doc(db, 'patientEducationFeedback', feedback.id), stripUndefinedFields(feedback));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `patientEducationFeedback/${feedback.id}`);
    return false;
  }
}

export async function fetchPreventiveCareProgrammesFromFirestore(
  maxRecords = 150,
  role?: StaffRole
): Promise<PreventiveCareProgrammeRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient' || role === 'Accountant') return [];
    const snap = await getDocs(query(collection(db, 'preventiveCareProgrammes'), limit(maxRecords)));
    return snap.docs.map(
      (d) =>
        ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as PreventiveCareProgrammeRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'preventiveCareProgrammes');
    return [];
  }
}

export async function savePreventiveCareProgrammeInFirestore(
  programme: PreventiveCareProgrammeRecord,
  expectedLockVersion?: number
): Promise<boolean> {
  if (!db || !programme.id) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'preventiveCareProgrammes', programme.id);
      const snap = await tx.get(ref);
      if (snap.exists() && typeof expectedLockVersion === 'number') {
        const current = snap.data() as PreventiveCareProgrammeRecord;
        if (current.lockVersion !== expectedLockVersion) {
          throw new Error(`Concurrency conflict on programme ${programme.programCode}.`);
        }
      }
      tx.set(ref, stripUndefinedFields(programme));
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `preventiveCareProgrammes/${programme.id}`);
    return false;
  }
}

export async function fetchPreventiveCareParticipationsFromFirestore(
  maxRecords = 300,
  role?: StaffRole
): Promise<PreventiveCareParticipationRecord[]> {
  if (!db) return [];
  try {
    if (role !== 'Admin' && role !== 'Doctor') return [];
    const snap = await getDocs(
      query(collection(db, 'preventiveCareParticipations'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) =>
        ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as PreventiveCareParticipationRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'preventiveCareParticipations');
    return [];
  }
}

export async function savePreventiveCareParticipationInFirestore(
  participation: PreventiveCareParticipationRecord
): Promise<boolean> {
  if (!db || !participation.id) return false;
  try {
    await setDoc(
      doc(db, 'preventiveCareParticipations', participation.id),
      stripUndefinedFields(participation)
    );
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `preventiveCareParticipations/${participation.id}`
    );
    return false;
  }
}

export async function fetchPreventiveCareRemindersFromFirestore(
  maxRecords = 300,
  role?: StaffRole
): Promise<PreventiveCareReminderRecord[]> {
  if (!db) return [];
  try {
    if ((role as string) === 'Patient' || role === 'Accountant') return [];
    const snap = await getDocs(query(collection(db, 'preventiveCareReminders'), limit(maxRecords)));
    return snap.docs.map(
      (d) =>
        ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as PreventiveCareReminderRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'preventiveCareReminders');
    return [];
  }
}

export async function savePreventiveCareReminderInFirestore(
  reminder: PreventiveCareReminderRecord
): Promise<boolean> {
  if (!db || !reminder.id) return false;
  try {
    await setDoc(doc(db, 'preventiveCareReminders', reminder.id), stripUndefinedFields(reminder));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `preventiveCareReminders/${reminder.id}`);
    return false;
  }
}

// ============================================================================
// PHASE 90: FINANCIAL ASSISTANCE, SUBSIDY & PAYMENT SUPPORT FIRESTORE API
// ============================================================================

export async function fetchFinancialAssistanceProgramsFromFirestore(
  maxRecords = 200
): Promise<FinancialAssistanceProgramRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'financialAssistancePrograms'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) =>
        ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as FinancialAssistanceProgramRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'financialAssistancePrograms');
    return [];
  }
}

export async function saveFinancialAssistanceProgramInFirestore(
  program: FinancialAssistanceProgramRecord
): Promise<boolean> {
  if (!db || !program.id) return false;
  try {
    await setDoc(
      doc(db, 'financialAssistancePrograms', program.id),
      stripUndefinedFields(program)
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `financialAssistancePrograms/${program.id}`);
    return false;
  }
}

export async function fetchFinancialAssistanceApplicationsFromFirestore(
  maxRecords = 300
): Promise<FinancialAssistanceApplicationRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'financialAssistanceApplications'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) =>
        ({
          id: d.id,
          ...(d.data() as Record<string, unknown>),
        }) as FinancialAssistanceApplicationRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'financialAssistanceApplications');
    return [];
  }
}

export async function saveFinancialAssistanceApplicationInFirestore(
  application: FinancialAssistanceApplicationRecord
): Promise<boolean> {
  if (!db || !application.id) return false;
  try {
    await setDoc(
      doc(db, 'financialAssistanceApplications', application.id),
      stripUndefinedFields(application)
    );
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `financialAssistanceApplications/${application.id}`
    );
    return false;
  }
}

export async function fetchPaymentSupportRecordsFromFirestore(
  maxRecords = 300
): Promise<PaymentSupportRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'paymentSupportRecords'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) =>
        ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as PaymentSupportRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'paymentSupportRecords');
    return [];
  }
}

export async function savePaymentSupportRecordInFirestore(
  record: PaymentSupportRecord
): Promise<boolean> {
  if (!db || !record.id) return false;
  try {
    await setDoc(
      doc(db, 'paymentSupportRecords', record.id),
      stripUndefinedFields(record)
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `paymentSupportRecords/${record.id}`);
    return false;
  }
}

export async function saveFinancialAssistanceAuditEntryInFirestore(
  entry: AssistanceAuditHistoryEntry & { relatedRecordId?: string; branchId?: string }
): Promise<boolean> {
  if (!db || !entry.id) return false;
  try {
    await setDoc(
      doc(db, 'financialAssistanceAudits', entry.id),
      stripUndefinedFields(entry)
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `financialAssistanceAudits/${entry.id}`);
    return false;
  }
}

export async function fetchFinancialAssistanceAuditsFromFirestore(
  maxRecords = 300
): Promise<AssistanceAuditHistoryEntry[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'financialAssistanceAudits'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as AssistanceAuditHistoryEntry
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'financialAssistanceAudits');
    return [];
  }
}

export async function applyAssistanceSubsidyTransactionInFirestore(params: {
  updatedInvoice: Invoice;
  updatedApplication: FinancialAssistanceApplicationRecord;
  appliedSubsidyPaise: number;
  auditEntry?: AssistanceAuditHistoryEntry & { relatedRecordId?: string; branchId?: string };
}): Promise<boolean> {
  if (!db) return false;
  try {
    await runTransaction(db, async (tx) => {
      const invRef = doc(db, 'invoices', params.updatedInvoice.id);
      const appRef = doc(db, 'financialAssistanceApplications', params.updatedApplication.id);
      const progRef = doc(db, 'financialAssistancePrograms', params.updatedApplication.programId);

      const [invSnap, appSnap, progSnap] = await Promise.all([
        tx.get(invRef),
        tx.get(appRef),
        tx.get(progRef),
      ]);

      if (invSnap.exists()) {
        const liveInv = invSnap.data() as Invoice;
        if (liveInv.status === 'Cancelled' || liveInv.paymentStatus === 'Paid') {
          throw new Error('Invoice is cancelled or already fully paid.');
        }
        if (liveInv.financialAssistanceApplicationId) {
          throw new Error('Financial assistance subsidy has already been applied to this invoice.');
        }
      }

      if (appSnap.exists()) {
        const liveApp = appSnap.data() as FinancialAssistanceApplicationRecord;
        if (liveApp.remainingApprovedAmountPaise < params.appliedSubsidyPaise) {
          throw new Error('Insufficient remaining approved assistance balance.');
        }
      }

      tx.set(invRef, stripUndefinedFields(params.updatedInvoice), { merge: true });
      tx.set(appRef, stripUndefinedFields(params.updatedApplication), { merge: true });

      if (progSnap.exists()) {
        const liveProg = progSnap.data() as FinancialAssistanceProgramRecord;
        tx.update(progRef, {
          totalUtilizedPaise: (liveProg.totalUtilizedPaise || 0) + params.appliedSubsidyPaise,
          updatedAt: params.updatedApplication.updatedAt,
        });
      }

      if (params.auditEntry) {
        const audRef = doc(db, 'financialAssistanceAudits', params.auditEntry.id);
        tx.set(audRef, stripUndefinedFields(params.auditEntry));
      }
    });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `invoices/${params.updatedInvoice.id}`
    );
    return false;
  }
}

// ============================================================================
// PHASE 91: PATIENT INSURANCE, TPA & CASHLESS CLAIMS FIRESTORE API
// ============================================================================

export async function fetchInsuranceProvidersFromFirestore(
  maxRecords = 200
): Promise<InsuranceProviderDirectoryRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'insuranceProviders'), limit(maxRecords)));
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as InsuranceProviderDirectoryRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'insuranceProviders');
    return [];
  }
}

export async function saveInsuranceProviderInFirestore(
  provider: InsuranceProviderDirectoryRecord
): Promise<boolean> {
  if (!db || !provider.id) return false;
  try {
    await setDoc(doc(db, 'insuranceProviders', provider.id), stripUndefinedFields(provider));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `insuranceProviders/${provider.id}`);
    return false;
  }
}

export async function fetchPatientInsuranceProfilesFromFirestore(
  maxRecords = 300
): Promise<PatientInsuranceProfileRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'patientInsuranceProfiles'), limit(maxRecords))
    );
    return snap.docs.map(
      (d) =>
        ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as PatientInsuranceProfileRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientInsuranceProfiles');
    return [];
  }
}

export async function savePatientInsuranceProfileInFirestore(
  profile: PatientInsuranceProfileRecord
): Promise<boolean> {
  if (!db || !profile.id) return false;
  try {
    await setDoc(doc(db, 'patientInsuranceProfiles', profile.id), stripUndefinedFields(profile));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `patientInsuranceProfiles/${profile.id}`);
    return false;
  }
}

export async function fetchInsurancePreAuthsFromFirestore(
  maxRecords = 300
): Promise<InsurancePreAuthRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'insurancePreAuths'), limit(maxRecords)));
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as InsurancePreAuthRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'insurancePreAuths');
    return [];
  }
}

export async function saveInsurancePreAuthInFirestore(
  preAuth: InsurancePreAuthRecord
): Promise<boolean> {
  if (!db || !preAuth.id) return false;
  try {
    await setDoc(doc(db, 'insurancePreAuths', preAuth.id), stripUndefinedFields(preAuth));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `insurancePreAuths/${preAuth.id}`);
    return false;
  }
}

export async function fetchInsuranceClaimsFromFirestore(
  maxRecords = 300
): Promise<InsuranceClaimRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'insuranceClaims'), limit(maxRecords)));
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as InsuranceClaimRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'insuranceClaims');
    return [];
  }
}

export async function saveInsuranceClaimInFirestore(
  claim: InsuranceClaimRecord
): Promise<boolean> {
  if (!db || !claim.id) return false;
  try {
    await setDoc(doc(db, 'insuranceClaims', claim.id), stripUndefinedFields(claim));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `insuranceClaims/${claim.id}`);
    return false;
  }
}

export async function fetchInsuranceSettlementsFromFirestore(
  maxRecords = 300
): Promise<InsuranceSettlementRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'insuranceSettlements'), limit(maxRecords)));
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as InsuranceSettlementRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'insuranceSettlements');
    return [];
  }
}

export async function fetchInsuranceAuditsFromFirestore(
  maxRecords = 400
): Promise<InsuranceAuditRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(query(collection(db, 'insuranceAudits'), limit(maxRecords)));
    return snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as InsuranceAuditRecord
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'insuranceAudits');
    return [];
  }
}

export async function saveInsuranceAuditInFirestore(
  entry: InsuranceAuditRecord
): Promise<boolean> {
  if (!db || !entry.id) return false;
  try {
    await setDoc(doc(db, 'insuranceAudits', entry.id), stripUndefinedFields(entry));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `insuranceAudits/${entry.id}`);
    return false;
  }
}

/**
 * Atomically records an insurer settlement remittance against an approved claim:
 * - Verifies claim exists & is in Approved / Partially Approved / Partially Settled state
 * - Verifies cumulative settled amount does not exceed approvedAmountPaise
 * - Prevents duplicate settlementReference within the same claim
 * - Writes InsuranceSettlementRecord, updates InsuranceClaimRecord, and appends InsuranceAuditRecord
 * - Never alters finalized Invoice totals or counter PaymentRecord rows.
 */
export async function recordInsuranceSettlementTransactionInFirestore(params: {
  settlement: InsuranceSettlementRecord;
  updatedClaim: InsuranceClaimRecord;
  auditEntry: InsuranceAuditRecord;
}): Promise<boolean> {
  if (!db) return false;
  try {
    // Pre-check duplicate settlementReference across settlements collection
    const dupSnap = await getDocs(
      query(
        collection(db, 'insuranceSettlements'),
        where('settlementReference', '==', params.settlement.settlementReference),
        limit(1)
      )
    );
    if (!dupSnap.empty) {
      throw new Error(
        `Duplicate insurer settlement reference ${params.settlement.settlementReference} detected.`
      );
    }

    await runTransaction(db, async (tx) => {
      const claimRef = doc(db, 'insuranceClaims', params.updatedClaim.id);
      const settlementRef = doc(db, 'insuranceSettlements', params.settlement.id);
      const auditRef = doc(db, 'insuranceAudits', params.auditEntry.id);

      const claimSnap = await tx.get(claimRef);
      if (claimSnap.exists()) {
        const liveClaim = claimSnap.data() as InsuranceClaimRecord;
        if (
          liveClaim.status !== 'Approved' &&
          liveClaim.status !== 'Partially Approved' &&
          liveClaim.status !== 'Partially Settled'
        ) {
          throw new Error(`Claim ${liveClaim.claimNumber} is not eligible for settlement in status ${liveClaim.status}.`);
        }
        const nextSettled = (liveClaim.settledAmountPaise || 0) + params.settlement.settlementAmountPaise;
        if (nextSettled > (liveClaim.approvedAmountPaise || 0)) {
          throw new Error('Settlement amount exceeds remaining approved claim balance.');
        }
      }

      tx.set(settlementRef, stripUndefinedFields(params.settlement));
      tx.set(claimRef, stripUndefinedFields(params.updatedClaim), { merge: true });
      tx.set(auditRef, stripUndefinedFields(params.auditEntry));
    });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `insuranceClaims/${params.updatedClaim.id}`
    );
    return false;
  }
}

export async function listTransportProviders(maxRecords = 200): Promise<TransportProviderRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'transportProviders'), limit(maxRecords)));
    return snap.docs.map(d => d.data() as TransportProviderRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'transportProviders');
    return [];
  }
}

export async function saveTransportProvider(provider: TransportProviderRecord): Promise<boolean> {
  try {
    await setDoc(doc(db, 'transportProviders', provider.id), stripUndefinedFields(provider));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `transportProviders/${provider.id}`);
    return false;
  }
}

export async function listTransportRequests(maxRecords = 300): Promise<TransportRequestRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'transportRequests'), limit(maxRecords)));
    return snap.docs.map(d => d.data() as TransportRequestRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'transportRequests');
    return [];
  }
}

export async function saveTransportRequest(req: TransportRequestRecord): Promise<boolean> {
  try {
    await setDoc(doc(db, 'transportRequests', req.id), stripUndefinedFields(req));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `transportRequests/${req.id}`);
    return false;
  }
}

export async function listMedicalTransfers(maxRecords = 200): Promise<MedicalTransferRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'medicalTransfers'), limit(maxRecords)));
    return snap.docs.map(d => d.data() as MedicalTransferRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'medicalTransfers');
    return [];
  }
}

export async function saveMedicalTransfer(transfer: MedicalTransferRecord): Promise<boolean> {
  try {
    await setDoc(doc(db, 'medicalTransfers', transfer.id), stripUndefinedFields(transfer));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `medicalTransfers/${transfer.id}`);
    return false;
  }
}







