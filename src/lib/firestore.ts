/**
 * SmartCare Clinic - Firestore Data Access Layer
 * Typed helper functions for Users, Staff Directory, Invitations, Role Permissions, and Audit Logs.
 */

import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  query,
  getDocs,
  limit,
  orderBy,
  runTransaction,
  documentId,
  startAfter,
  writeBatch,
  arrayUnion,
  where,
} from 'firebase/firestore';
import { User as FirebaseUser } from 'firebase/auth';
import { db } from './firebase';
import {
  UserProfile,
  StaffRole,
  AccountStatus,
  StaffMember,
  StaffInvitation,
  RoleModulePermissions,
  RolePermissionsMatrix,
  AuditLog,
  ClinicSettings,
  ClinicBranch,
  DepartmentSetting,
  DoctorSetting,
  AppPreferences,
  AppNotification,
  BackupCategory,
  BackupRecord,
  ReportExportAuditRecord,
  Appointment,
  Invoice,
  PaymentRecord,
  BillingRefund,
  Expense,
  PurchaseOrder,
  SupplierPayment,
  Patient,
  Consultation,
  PatientAccount,
  PatientLinkRequest,
  PatientLinkLock,
  PatientCorrectionRequest,
  AppointmentSlotRecord,
  FollowUpRecommendation,
  PatientCommunicationPreferences,
  PatientConsentRecord,
  PatientConsentHistoryEntry,
  CommunicationHistoryRecord,
  CommunicationDeliveryStatus,
  PatientDocumentRecord,
  PatientDocumentAuditEvent,
  DiagnosticTestCatalogItem,
  DiagnosticTestPackage,
  DiagnosticOrder,
  DiagnosticSample,
  DiagnosticResultRecord,
  DiagnosticQcConfig,
  DiagnosticQcRecord,
  CriticalResultAlert,
  CriticalEscalationPolicy,
  ImagingTestCatalogItem,
  ImagingOrder,
  ImagingAppointment,
  ImagingReportRecord,
  SpecialistDirectoryEntry,
  ClinicalReferralRecord,
  ClinicalProcedureRecord,
  ProcedureCatalogueItem,
  ClinicalCarePlanRecord,
  VaccineCatalogueItem,
  VaccinationRecord,
  Medicine,
  MedicineBatch,
  StockMovementRecord,
  VaccineAdministrationRoute,
  FeedbackConfig,
  ComplaintCategoryConfig,
  ComplaintEscalationPolicy,
  PatientFeedbackRecord,
  PatientComplaintRecord,
  PatientComplaintPortalView,
  ComplaintInternalNoteRecord,
  CertificateTemplateConfig,
  MedicalCertificateRecord,
  CertificateVerificationRecord,
  ExternalMedicalRecord,
} from '../types/clinic';
import { filterCertificatesForPatient } from './medicalCertificates';
import {
  filterComplaintsForPatient,
  filterFeedbackForPatient,
} from './serviceQuality';
import { sanitizeDiagnosticResultForPatient } from './laboratory';
import {
  filterImagingAppointmentsForPatient,
  filterReleasedImagingReportsForPatient,
} from './radiology';
import {
  VaccinationActor,
  validateAndRecordAdministration,
  buildVaccinationStockDeduction,
  filterVaccinationsForPatient,
} from './vaccinations';
import { handleFirestoreError, OperationType } from './errorHandling';
import { STAFF_ROLES, normalizeRolePermissions } from './permissions';
import { normalizePatientCommunicationPreferences } from './communicationConsent';
import { RECEPTIONIST_ALLOWED_DOC_CATEGORIES } from './patientDocuments';
import {
  BackupPaginationTelemetry,
  IMMUTABLE_BACKUP_CATEGORIES,
  RestoreExecutionPlan,
  RestoreExecutionProgress,
  RestoreExecutionSummary,
  sanitizeBackupValue,
} from './backupManager';
import {
  buildPrescriptionRecordFromConsultation,
  stripConsultationPrescriptionsToVisit,
} from './medicalRecords';
import {
  getAppointmentCoveredSlots,
  normalizeAppointmentTime,
} from './patientPortal';

export const PRIMARY_ADMIN_EMAIL = 'nitesh933438@gmail.com';
export const CLINIC_ID = 'smartcare-clinic-eabc0';

const PUBLIC_SELF_SIGNUP_ROLES: StaffRole[] = ['Doctor', 'Receptionist', 'Pharmacist'];

export function sanitizePublicRequestedRole(role?: StaffRole): StaffRole {
  if (role && PUBLIC_SELF_SIGNUP_ROLES.includes(role)) {
    return role;
  }
  return 'Receptionist';
}

/**
 * Fetch a user's verified staff profile from Firestore /users/{uid}.
 */
export async function getStaffProfile(uid: string): Promise<UserProfile | null> {
  try {
    const userDocRef = doc(db, 'users', uid);
    const snap = await getDoc(userDocRef);
    if (!snap.exists()) {
      return null;
    }
    const data = snap.data();
    return {
      uid: data.uid || uid,
      name: data.name || 'Staff User',
      email: data.email || '',
      photoURL: data.photoURL || undefined,
      role: (data.role as StaffRole) || 'Receptionist',
      status: (data.status as AccountStatus) || 'pending',
      department: data.department || 'Outpatient Clinical Department',
      clinicId: data.clinicId || CLINIC_ID,
      branchId: data.branchId || 'branch-main',
      branchIds: Array.isArray(data.branchIds)
        ? data.branchIds.filter((b: unknown): b is string => typeof b === 'string' && b.trim().length > 0)
        : data.branchId
        ? [data.branchId]
        : ['branch-main'],
      createdAt: data.createdAt || new Date().toISOString(),
      lastLogin: data.lastLogin || new Date().toISOString(),
      phone: data.phone || '',
      labAuthorized: Boolean(data.labAuthorized),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
    return null;
  }
}

/**
 * Handles initial user profile creation or lastLogin update when an authenticated
 * Firebase user signs in.
 *
 * Security invariants:
 * - Public registration can never self-assign 'Admin' or 'Accountant'.
 * - Non-primary accounts always initialize with status: 'pending'.
 * - Existing profiles preserve their server-stored role and status.
 */
export async function syncUserProfileOnLogin(
  fbUser: FirebaseUser,
  requestedRole: StaffRole = 'Receptionist'
): Promise<UserProfile> {
  const uid = fbUser.uid;
  const email = fbUser.email?.toLowerCase() || '';
  const isPrimaryAdmin = email === PRIMARY_ADMIN_EMAIL.toLowerCase();

  try {
    const existing = await getStaffProfile(uid);

    if (existing) {
      try {
        const userDocRef = doc(db, 'users', uid);
        await updateDoc(userDocRef, {
          lastLogin: new Date().toISOString(),
          photoURL: fbUser.photoURL || existing.photoURL || '',
        });
      } catch (updateErr) {
        console.warn('Could not update lastLogin timestamp:', updateErr);
      }
      return existing;
    }

    const safeRequestedRole = sanitizePublicRequestedRole(requestedRole);
    const initialRole: StaffRole = isPrimaryAdmin ? 'Admin' : safeRequestedRole;
    const initialStatus: AccountStatus = isPrimaryAdmin ? 'active' : 'pending';

    const newProfile: UserProfile = {
      uid,
      name: fbUser.displayName || email.split('@')[0] || 'Clinic Staff',
      email,
      photoURL: fbUser.photoURL || '',
      role: initialRole,
      status: initialStatus,
      department: isPrimaryAdmin ? 'Clinic Administration' : 'Pending Department Assignment',
      clinicId: CLINIC_ID,
      branchId: 'branch-main',
      branchIds: ['branch-main'],
      createdAt: new Date().toISOString(),
      lastLogin: new Date().toISOString(),
      phone: fbUser.phoneNumber || '',
    };

    const userDocRef = doc(db, 'users', uid);
    await setDoc(userDocRef, newProfile);
    return newProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
    return {
      uid,
      name: fbUser.displayName || email.split('@')[0] || 'Clinic Staff',
      email,
      photoURL: fbUser.photoURL || undefined,
      role: isPrimaryAdmin ? 'Admin' : sanitizePublicRequestedRole(requestedRole),
      status: isPrimaryAdmin ? 'active' : 'pending',
      department: 'Pending Verification',
      clinicId: CLINIC_ID,
      createdAt: new Date().toISOString(),
    };
  }
}

/**
 * Update own contact details (phone, name, photoURL) — never modifies role or status.
 */
export async function updateStaffContact(
  uid: string,
  updates: { name?: string; phone?: string; photoURL?: string }
): Promise<boolean> {
  try {
    const userDocRef = doc(db, 'users', uid);
    await updateDoc(userDocRef, {
      ...updates,
      lastLogin: new Date().toISOString(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    return false;
  }
}

/**
 * Admin action: Approve, suspend, reactivate, or change a staff user's role/status in /users/{uid}.
 */
export async function updateStaffRoleAndStatus(
  targetUid: string,
  newRole: StaffRole,
  newStatus: AccountStatus
): Promise<boolean> {
  try {
    const userDocRef = doc(db, 'users', targetUid);
    await updateDoc(userDocRef, {
      role: newRole,
      status: newStatus,
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
    return false;
  }
}

/**
 * Admin action: Update a staff user's assigned clinic branches in /users/{uid}.
 */
export async function updateStaffBranchAssignment(
  targetUid: string,
  branchId: string,
  branchIds: string[]
): Promise<boolean> {
  try {
    const userDocRef = doc(db, 'users', targetUid);
    await updateDoc(userDocRef, {
      branchId,
      branchIds,
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
    return false;
  }
}

export async function updateStaffLabAuthorization(
  targetUid: string,
  labAuthorized: boolean
): Promise<boolean> {
  try {
    const userDocRef = doc(db, 'users', targetUid);
    await updateDoc(userDocRef, {
      labAuthorized: Boolean(labAuthorized),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
    return false;
  }
}

/**
 * List user authorization records from /users.
 */
export async function listAllStaff(maxResults: number = 100): Promise<UserProfile[]> {
  try {
    const usersCol = collection(db, 'users');
    const q = query(usersCol, limit(maxResults));
    const snap = await getDocs(q);
    const list: UserProfile[] = [];
    snap.forEach((d) => {
      list.push(d.data() as UserProfile);
    });
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
    return [];
  }
}

// ============================================================================
// PHASE 13: SECURE PATIENT PORTAL FIRESTORE OPERATIONS
// ============================================================================

export async function getPatientAccountFromFirestore(
  uid: string
): Promise<PatientAccount | null> {
  try {
    const snap = await getDoc(doc(db, 'patientAccounts', uid));
    if (!snap.exists()) return null;
    return snap.data() as PatientAccount;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `patientAccounts/${uid}`);
    return null;
  }
}

export async function syncPatientAccountOnLogin(
  fbUser: FirebaseUser,
  displayNameOverride?: string
): Promise<PatientAccount> {
  const uid = fbUser.uid;
  const email = fbUser.email?.toLowerCase() || '';
  const nowIso = new Date().toISOString();

  try {
    const existing = await getPatientAccountFromFirestore(uid);
    if (existing) {
      await updateDoc(doc(db, 'patientAccounts', uid), {
        lastLogin: nowIso,
        ...(displayNameOverride?.trim() ? { name: displayNameOverride.trim() } : {}),
      }).catch(() => {});
      return {
        ...existing,
        lastLogin: nowIso,
      };
    }

    const initialAccount: PatientAccount = {
      uid,
      email,
      name:
        displayNameOverride?.trim() ||
        fbUser.displayName ||
        email.split('@')[0] ||
        'Patient User',
      status: 'unlinked',
      createdAt: nowIso,
      lastLogin: nowIso,
    };

    await setDoc(doc(db, 'patientAccounts', uid), stripUndefinedFields(initialAccount));
    return initialAccount;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `patientAccounts/${uid}`);
    return {
      uid,
      email,
      name:
        displayNameOverride?.trim() ||
        fbUser.displayName ||
        email.split('@')[0] ||
        'Patient User',
      status: 'unlinked',
      createdAt: nowIso,
      lastLogin: nowIso,
    };
  }
}

export async function listPatientAccountsFromFirestore(
  maxResults: number = 100
): Promise<PatientAccount[]> {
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
  try {
    const snap = await getDocs(
      query(collection(db, 'patientLinkRequests'), where('patientUid', '==', uid), limit(25))
    );
    return snap.docs
      .map((d) => d.data() as PatientLinkRequest)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientLinkRequests');
    return [];
  }
}

export async function listAllPatientLinkRequestsFromFirestore(
  maxResults: number = 100
): Promise<PatientLinkRequest[]> {
  try {
    const snap = await getDocs(query(collection(db, 'patientLinkRequests'), limit(maxResults)));
    return snap.docs
      .map((d) => d.data() as PatientLinkRequest)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientLinkRequests');
    return [];
  }
}

export async function submitPatientLinkRequestInFirestore(
  req: PatientLinkRequest
): Promise<boolean> {
  try {
    await setDoc(doc(db, 'patientLinkRequests', req.id), stripUndefinedFields(req));
    await updateDoc(doc(db, 'patientAccounts', req.patientUid), {
      status: 'pending_verification',
      claimedPatientCode: req.claimedPatientCode || '',
      claimedPhone: req.claimedPhone,
      claimedDobOrAge: req.claimedDobOrAge || '',
      linkRequestedAt: req.createdAt,
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `patientLinkRequests/${req.id}`);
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
  const { requestId, patientUid, patientDoc, reviewerUid, reviewerName, reviewNotes } = params;
  const nowIso = new Date().toISOString();

  // Check duplicate binding lock first
  const lockRef = doc(db, 'patientLinkLocks', patientDoc.id);
  const existingLock = await getDoc(lockRef);
  if (existingLock.exists()) {
    const lockData = existingLock.data() as PatientLinkLock;
    if (lockData.status === 'active' && lockData.portalUid !== patientUid) {
      throw new Error(
        `Patient ${patientDoc.patientId} (${patientDoc.name}) is already linked to another active portal account.`
      );
    }
  }

  const lockPayload: PatientLinkLock = {
    patientDocId: patientDoc.id,
    patientId: patientDoc.patientId,
    portalUid: patientUid,
    status: 'active',
    linkedAt: nowIso,
  };

  await setDoc(lockRef, lockPayload);
  await updateDoc(doc(db, 'patients', patientDoc.id), {
    portalUid: patientUid,
  });
  await updateDoc(doc(db, 'patientAccounts', patientUid), {
    status: 'active',
    linkedPatientDocId: patientDoc.id,
    linkedPatientId: patientDoc.patientId,
    approvedByUid: reviewerUid,
    approvedByName: reviewerName,
    approvedAt: nowIso,
    rejectionReason: '',
  });
  if (requestId) {
    await updateDoc(doc(db, 'patientLinkRequests', requestId), {
      status: 'Approved',
      resolvedPatientDocId: patientDoc.id,
      resolvedPatientId: patientDoc.patientId,
      reviewedByUid: reviewerUid,
      reviewedByName: reviewerName,
      reviewNotes: reviewNotes || 'Verified against clinic registry',
      reviewedAt: nowIso,
    });
  }
}

export async function rejectPatientLinkInFirestore(params: {
  requestId: string;
  patientUid: string;
  reviewerUid: string;
  reviewerName: string;
  reason: string;
}): Promise<void> {
  const { requestId, patientUid, reviewerUid, reviewerName, reason } = params;
  const nowIso = new Date().toISOString();

  await updateDoc(doc(db, 'patientAccounts', patientUid), {
    status: 'rejected',
    rejectionReason: reason,
    approvedByUid: reviewerUid,
    approvedByName: reviewerName,
    approvedAt: nowIso,
  });

  if (requestId) {
    await updateDoc(doc(db, 'patientLinkRequests', requestId), {
      status: 'Rejected',
      reviewedByUid: reviewerUid,
      reviewedByName: reviewerName,
      reviewNotes: reason,
      reviewedAt: nowIso,
    });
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
  const { patientUid, linkedPatientDocId, status, reviewerUid, reviewerName, reason } = params;
  const nowIso = new Date().toISOString();

  if (status === 'unlinked') {
    await updateDoc(doc(db, 'patientAccounts', patientUid), {
      status: 'unlinked',
      linkedPatientDocId: '',
      linkedPatientId: '',
      rejectionReason: reason || 'Unlinked by clinic staff',
    });
    if (linkedPatientDocId) {
      await updateDoc(doc(db, 'patientLinkLocks', linkedPatientDocId), {
        status: 'unlinked',
        linkedAt: nowIso,
      }).catch(() => {});
      await updateDoc(doc(db, 'patients', linkedPatientDocId), {
        portalUid: '',
      }).catch(() => {});
    }
    return;
  }

  await updateDoc(doc(db, 'patientAccounts', patientUid), {
    status,
    approvedByUid: reviewerUid,
    approvedByName: reviewerName,
    approvedAt: nowIso,
    ...(reason ? { rejectionReason: reason } : {}),
  });
  if (linkedPatientDocId) {
    await updateDoc(doc(db, 'patientLinkLocks', linkedPatientDocId), {
      status,
      linkedAt: nowIso,
    }).catch(() => {});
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
}> {
  const { uid, linkedPatientDocId, linkedPatientCode } = params;

  const [
    patSnap,
    aptsSnap,
    consSnap,
    invsSnap,
    paysSnap,
    refsSnap,
    slotsSnap,
    corrSnap,
    notifSnap,
    followUpsSnap,
    commPrefsSnap,
    patConsentsSnap,
    patConsentHistSnap,
    patDocsSnap,
    patLabResultsSnap,
    patImagingAppointmentsSnap,
    patImagingReportsSnap,
    patVaccinationsSnap,
    patFeedbackSnap,
    patComplaintsSnap,
    patCertificatesSnap,
    patExternalRecordsSnap,
  ] = await Promise.all([
    getDoc(doc(db, 'patients', linkedPatientDocId)).catch((err) => {
      handleFirestoreError(err, OperationType.GET, `patients/${linkedPatientDocId}`);
      return null;
    }),
    getDocs(
      query(collection(db, 'appointments'), where('patientId', '==', linkedPatientDocId), limit(100))
    ).catch((err) => {
      handleFirestoreError(err, OperationType.LIST, 'appointments');
      return null;
    }),
    getDocs(
      query(
        collection(db, 'consultations'),
        where('patientId', '==', linkedPatientDocId),
        where('prescriptionStatus', '==', 'Approved'),
        limit(100)
      )
    ).catch((err) => {
      handleFirestoreError(err, OperationType.LIST, 'consultations');
      return null;
    }),
    getDocs(
      query(collection(db, 'invoices'), where('patientId', '==', linkedPatientDocId), limit(100))
    ).catch((err) => {
      handleFirestoreError(err, OperationType.LIST, 'invoices');
      return null;
    }),
    getDocs(
      query(collection(db, 'payments'), where('patientId', '==', linkedPatientDocId), limit(100))
    ).catch((err) => {
      handleFirestoreError(err, OperationType.LIST, 'payments');
      return null;
    }),
    getDocs(
      query(collection(db, 'refunds'), where('patientId', '==', linkedPatientDocId), limit(100))
    ).catch((err) => {
      handleFirestoreError(err, OperationType.LIST, 'refunds');
      return null;
    }),
    getDocs(query(collection(db, 'appointmentSlots'), limit(200))).catch((err) => {
      handleFirestoreError(err, OperationType.LIST, 'appointmentSlots');
      return null;
    }),
    getDocs(
      query(
        collection(db, 'patientCorrectionRequests'),
        where('patientUid', '==', uid),
        where('patientDocId', '==', linkedPatientDocId),
        limit(50)
      )
    ).catch((err) => {
      handleFirestoreError(err, OperationType.LIST, 'patientCorrectionRequests');
      return null;
    }),
    getDocs(
      query(
        collection(db, 'notifications'),
        where('recipientUid', '==', uid),
        where('category', 'in', ['appointments', 'finance', 'patient_portal', 'laboratory', 'radiology', 'vaccinations', 'service_quality']),
        limit(50)
      )
    ).catch((err) => {
      handleFirestoreError(err, OperationType.LIST, 'notifications');
      return null;
    }),
    getDocs(
      query(
        collection(db, 'followUps'),
        where('patientId', '==', linkedPatientDocId),
        where('doctorApproved', '==', true),
        limit(100)
      )
    ).catch((err) => {
      handleFirestoreError(err, OperationType.LIST, 'followUps');
      return null;
    }),
    getDoc(doc(db, 'patientCommunicationPreferences', uid)).catch(() => null),
    getDocs(
      query(
        collection(db, 'patientConsents'),
        where('patientUid', '==', uid),
        limit(25)
      )
    ).catch(() => null),
    getDocs(
      query(
        collection(db, 'patientConsentHistory'),
        where('patientUid', '==', uid),
        limit(100)
      )
    ).catch(() => null),
    getDocs(
      query(
        collection(db, 'patientDocuments'),
        where('patientId', '==', linkedPatientDocId),
        where('patientApproved', '==', true),
        where('accessClassification', '==', 'Patient Portal Approved'),
        where('status', '==', 'Active'),
        limit(100)
      )
    ).catch(() => null),
    getDocs(
      query(
        collection(db, 'diagnosticResults'),
        where('patientId', '==', linkedPatientDocId),
        where('processingStatus', '==', 'Completed'),
        where('verificationStatus', '==', 'Verified'),
        where('releasedToPatient', '==', true),
        limit(100)
      )
    ).catch(() => null),
    getDocs(
      query(
        collection(db, 'imagingAppointments'),
        where('patientId', '==', linkedPatientDocId),
        where('status', 'in', ['Scheduled', 'Confirmed', 'Checked In', 'Rescheduled', 'Completed']),
        limit(100)
      )
    ).catch(() => null),
    getDocs(
      query(
        collection(db, 'imagingReports'),
        where('patientId', '==', linkedPatientDocId),
        where('verificationStatus', '==', 'Verified'),
        where('releasedToPatient', '==', true),
        limit(100)
      )
    ).catch(() => null),
    getDocs(
      query(
        collection(db, 'vaccinationRecords'),
        where('patientId', '==', linkedPatientDocId),
        where('releasedToPatient', '==', true),
        limit(100)
      )
    ).catch(() => null),
    getDocs(
      query(
        collection(db, 'patientFeedback'),
        where('patientUid', '==', uid),
        limit(100)
      )
    ).catch(() => null),
    getDocs(
      query(
        collection(db, 'patientComplaints'),
        where('patientUid', '==', uid),
        limit(100)
      )
    ).catch(() => null),
    getDocs(
      query(
        collection(db, 'medicalCertificates'),
        where('patientId', '==', linkedPatientDocId),
        where('status', 'in', ['Issued', 'Revoked']),
        limit(100)
      )
    ).catch(() => null),
    getDocs(
      query(
        collection(db, 'externalMedicalRecords'),
        where('patientId', '==', linkedPatientDocId),
        limit(100)
      )
    ).catch(() => null),
  ]);

  return {
    patient: patSnap && patSnap.exists() ? (patSnap.data() as Patient) : null,
    appointments: aptsSnap
      ? aptsSnap.docs
          .map((d) => d.data() as Appointment)
          .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))
      : [],
    consultations: consSnap
      ? consSnap.docs
          .map((d) => d.data() as Consultation)
          .sort((a, b) => b.date.localeCompare(a.date))
      : [],
    invoices: invsSnap
      ? invsSnap.docs
          .map((d) => d.data() as Invoice)
          .sort((a, b) => b.date.localeCompare(a.date))
      : [],
    payments: paysSnap
      ? paysSnap.docs
          .map((d) => d.data() as PaymentRecord)
          .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      : [],
    refunds: refsSnap
      ? refsSnap.docs
          .map((d) => d.data() as BillingRefund)
          .sort((a, b) => b.date.localeCompare(a.date))
      : [],
    slotLocks: slotsSnap ? slotsSnap.docs.map((d) => d.data() as AppointmentSlotRecord) : [],
    correctionRequests: corrSnap
      ? corrSnap.docs
          .map((d) => d.data() as PatientCorrectionRequest)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      : [],
    notifications: notifSnap
      ? notifSnap.docs
          .map((d) => d.data() as AppNotification)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      : [],
    followUps: followUpsSnap
      ? followUpsSnap.docs
          .map((d) => d.data() as FollowUpRecommendation)
          .sort((a, b) => a.recommendedDate.localeCompare(b.recommendedDate))
      : [],
    communicationPreferences: normalizePatientCommunicationPreferences(
      commPrefsSnap && commPrefsSnap.exists()
        ? (commPrefsSnap.data() as Partial<PatientCommunicationPreferences>)
        : null,
      uid,
      linkedPatientDocId,
      linkedPatientCode
    ),
    consents: patConsentsSnap
      ? patConsentsSnap.docs.map((d) => d.data() as PatientConsentRecord)
      : [],
    consentHistory: patConsentHistSnap
      ? patConsentHistSnap.docs
          .map((d) => d.data() as PatientConsentHistoryEntry)
          .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      : [],
    documents: patDocsSnap
      ? patDocsSnap.docs
          .map((d) => d.data() as PatientDocumentRecord)
          .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
      : [],
    labResults: patLabResultsSnap
      ? patLabResultsSnap.docs
          .map((d) => sanitizeDiagnosticResultForPatient(d.data() as DiagnosticResultRecord))
          .sort((a, b) => (b.verifiedAt || b.updatedAt).localeCompare(a.verifiedAt || a.updatedAt))
      : [],
    imagingAppointments: patImagingAppointmentsSnap
      ? filterImagingAppointmentsForPatient(
          patImagingAppointmentsSnap.docs.map((d) => d.data() as ImagingAppointment),
          linkedPatientDocId
        )
      : [],
    imagingReports: patImagingReportsSnap
      ? filterReleasedImagingReportsForPatient(
          patImagingReportsSnap.docs.map((d) => d.data() as ImagingReportRecord),
          linkedPatientDocId
        )
      : [],
    vaccinations: patVaccinationsSnap
      ? filterVaccinationsForPatient(
          patVaccinationsSnap.docs.map((d) => d.data() as VaccinationRecord),
          linkedPatientDocId,
          linkedPatientDocId
        )
      : [],
    feedback: patFeedbackSnap
      ? filterFeedbackForPatient(
          patFeedbackSnap.docs.map((d) => d.data() as PatientFeedbackRecord),
          uid,
          linkedPatientDocId
        )
      : [],
    complaints: patComplaintsSnap
      ? filterComplaintsForPatient(
          patComplaintsSnap.docs.map((d) => d.data() as PatientComplaintRecord),
          uid,
          linkedPatientDocId
        )
      : [],
    certificates: patCertificatesSnap
      ? filterCertificatesForPatient(
          patCertificatesSnap.docs.map((d) => d.data() as MedicalCertificateRecord),
          linkedPatientDocId,
          linkedPatientCode
        )
      : [],
    externalRecords: patExternalRecordsSnap
      ? patExternalRecordsSnap.docs
          .map((d) => d.data() as ExternalMedicalRecord)
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      : [],
  };
}

export async function updateOwnPatientContactInFirestore(
  patientDocId: string,
  updates: Pick<Patient, 'phone' | 'address' | 'emergencyContact'>
): Promise<void> {
  await updateDoc(doc(db, 'patients', patientDocId), {
    phone: updates.phone,
    address: updates.address,
    emergencyContact: updates.emergencyContact,
  });
}

export async function createPatientSlotAndAppointmentInFirestore(
  appointment: Appointment,
  slot: AppointmentSlotRecord
): Promise<void> {
  // Create/claim zero-PII slot lock first so concurrent double-booking is blocked by Firestore rules
  const slotRef = doc(db, 'appointmentSlots', slot.id);
  const existingSlot = await getDoc(slotRef);
  if (existingSlot.exists() && (existingSlot.data() as AppointmentSlotRecord).status === 'Booked') {
    throw new Error('This appointment slot was just booked by another patient. Please pick another time.');
  }
  await setDoc(slotRef, stripUndefinedFields(slot));
  await setDoc(doc(db, 'appointments', appointment.id), stripUndefinedFields(appointment));
}

export async function syncSlotLockFromStaffAppointment(
  slot: AppointmentSlotRecord
): Promise<void> {
  try {
    await setDoc(doc(db, 'appointmentSlots', slot.id), stripUndefinedFields(slot));
  } catch {
    // Non-blocking mirror sync
  }
}

export async function requestAppointmentCancellationInFirestore(
  appointmentId: string,
  reason: string
): Promise<void> {
  await updateDoc(doc(db, 'appointments', appointmentId), {
    cancellationRequested: true,
    cancellationReason: reason,
    cancellationRequestedAt: new Date().toISOString(),
  });
}

export async function submitPatientCorrectionRequestInFirestore(
  req: PatientCorrectionRequest
): Promise<void> {
  await setDoc(doc(db, 'patientCorrectionRequests', req.id), stripUndefinedFields(req));
}

export async function listAllCorrectionRequestsFromFirestore(
  maxResults: number = 100
): Promise<PatientCorrectionRequest[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'patientCorrectionRequests'), limit(maxResults))
    );
    return snap.docs
      .map((d) => d.data() as PatientCorrectionRequest)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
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
}): Promise<void> {
  const { requestId, decision, reviewerName, reviewNotes, patientDocId, patientUpdates } = params;
  const nowIso = new Date().toISOString();

  if (decision === 'Approved' && patientDocId && patientUpdates && Object.keys(patientUpdates).length > 0) {
    await updateDoc(doc(db, 'patients', patientDocId), stripUndefinedFields(patientUpdates));
  }

  await updateDoc(doc(db, 'patientCorrectionRequests', requestId), {
    status: decision,
    reviewedByName: reviewerName,
    reviewNotes,
    reviewedAt: nowIso,
  });
}


/**
 * Staff Directory persistence (/staff/{staffId})
 */
export async function saveStaffMemberInFirestore(member: StaffMember): Promise<boolean> {
  try {
    const ref = doc(db, 'staff', member.id);
    await setDoc(ref, member, { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staff/${member.id}`);
    return false;
  }
}

export async function listStaffMembersFromFirestore(
  maxResults: number = 100
): Promise<StaffMember[]> {
  try {
    const snap = await getDocs(query(collection(db, 'staff'), limit(maxResults)));
    const items: StaffMember[] = [];
    snap.forEach((d) => {
      items.push(d.data() as StaffMember);
    });
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staff');
    return [];
  }
}

/**
 * Staff Invitations persistence (/staffInvitations/{inviteId})
 */
export async function saveStaffInvitationInFirestore(inv: StaffInvitation): Promise<boolean> {
  try {
    const ref = doc(db, 'staffInvitations', inv.id);
    await setDoc(ref, inv, { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staffInvitations/${inv.id}`);
    return false;
  }
}

export async function listStaffInvitationsFromFirestore(
  maxResults: number = 100
): Promise<StaffInvitation[]> {
  try {
    const snap = await getDocs(query(collection(db, 'staffInvitations'), limit(maxResults)));
    const items: StaffInvitation[] = [];
    snap.forEach((d) => {
      items.push(d.data() as StaffInvitation);
    });
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffInvitations');
    return [];
  }
}

/**
 * Role Permissions Matrix persistence (/rolePermissions/{role})
 */
export async function saveRolePermissionsInFirestore(
  role: StaffRole,
  permissions: RoleModulePermissions,
  updatedByUid: string
): Promise<boolean> {
  try {
    const ref = doc(db, 'rolePermissions', role);
    await setDoc(
      ref,
      {
        role,
        modules: permissions,
        updatedByUid,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `rolePermissions/${role}`);
    return false;
  }
}

export async function loadRolePermissionsFromFirestore(): Promise<
  Partial<RolePermissionsMatrix> | null
> {
  try {
    const snap = await getDocs(query(collection(db, 'rolePermissions'), limit(20)));
    if (snap.empty) return null;
    const partial: Partial<RolePermissionsMatrix> = {};
    snap.forEach((d) => {
      const roleKey = d.id as StaffRole;
      if (STAFF_ROLES.includes(roleKey)) {
        const data = d.data();
        partial[roleKey] = normalizeRolePermissions(roleKey, data?.modules);
      }
    });
    return Object.keys(partial).length > 0 ? partial : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'rolePermissions');
    return null;
  }
}

/**
 * Append-only Audit Logs (/auditLogs/{logId})
 */
export async function appendAuditLogInFirestore(log: AuditLog): Promise<boolean> {
  try {
    const ref = doc(db, 'auditLogs', log.id);
    await setDoc(ref, log);
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `auditLogs/${log.id}`);
    return false;
  }
}

export async function listAuditLogsFromFirestore(
  maxResults: number = 250
): Promise<AuditLog[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'auditLogs'), orderBy('timestamp', 'desc'), limit(maxResults))
    );
    const items: AuditLog[] = [];
    snap.forEach((d) => {
      items.push(d.data() as AuditLog);
    });
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'auditLogs');
    return [];
  }
}

function stripUndefinedFields<T extends Record<string, any>>(obj: T): T {
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) clean[k] = v;
  }
  return clean as T;
}

/**
 * Clinic Profile Settings (/clinicSettings/general)
 */
export async function loadClinicSettingsFromFirestore(): Promise<Partial<ClinicSettings> | null> {
  try {
    const snap = await getDoc(doc(db, 'clinicSettings', 'general'));
    if (!snap.exists()) return null;
    return snap.data() as Partial<ClinicSettings>;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'clinicSettings/general');
    return null;
  }
}

export async function saveClinicSettingsInFirestore(settings: ClinicSettings): Promise<boolean> {
  try {
    await setDoc(
      doc(db, 'clinicSettings', 'general'),
      stripUndefinedFields({ ...settings, id: 'general' }),
      { merge: true }
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'clinicSettings/general');
    return false;
  }
}

/**
 * Doctor & Department Settings (/clinicSettings/clinicalConfig)
 */
export async function loadClinicalConfigFromFirestore(): Promise<{
  doctors?: DoctorSetting[];
  departments?: DepartmentSetting[];
  branches?: ClinicBranch[];
} | null> {
  try {
    const snap = await getDoc(doc(db, 'clinicSettings', 'clinicalConfig'));
    if (!snap.exists()) return null;
    return snap.data() as {
      doctors?: DoctorSetting[];
      departments?: DepartmentSetting[];
      branches?: ClinicBranch[];
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'clinicSettings/clinicalConfig');
    return null;
  }
}

export async function saveClinicalConfigInFirestore(payload: {
  doctors: DoctorSetting[];
  departments: DepartmentSetting[];
  branches?: ClinicBranch[];
  updatedBy: string;
}): Promise<boolean> {
  try {
    await setDoc(
      doc(db, 'clinicSettings', 'clinicalConfig'),
      {
        doctors: payload.doctors.map((d) => stripUndefinedFields(d)),
        departments: payload.departments.map((dep) => stripUndefinedFields(dep)),
        ...(payload.branches
          ? { branches: payload.branches.map((b) => stripUndefinedFields(b)) }
          : {}),
        updatedBy: payload.updatedBy,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'clinicSettings/clinicalConfig');
    return false;
  }
}

/**
 * Clinic Default Application Preferences (/clinicSettings/preferences)
 * & Individual User Preferences (/userPreferences/{uid})
 */
export async function loadClinicDefaultPreferencesFromFirestore(): Promise<Partial<AppPreferences> | null> {
  try {
    const snap = await getDoc(doc(db, 'clinicSettings', 'preferences'));
    if (!snap.exists()) return null;
    return snap.data() as Partial<AppPreferences>;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'clinicSettings/preferences');
    return null;
  }
}

export async function saveClinicDefaultPreferencesInFirestore(
  prefs: AppPreferences,
  updatedBy: string
): Promise<boolean> {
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
  try {
    const snap = await getDoc(doc(db, 'userPreferences', uid));
    if (!snap.exists()) return null;
    return snap.data() as Partial<AppPreferences>;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `userPreferences/${uid}`);
    return null;
  }
}

export async function saveUserPreferencesInFirestore(
  uid: string,
  prefs: AppPreferences
): Promise<boolean> {
  try {
    await setDoc(
      doc(db, 'userPreferences', uid),
      stripUndefinedFields({
        ...prefs,
        uid,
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

/**
 * Role & UID-scoped In-App Notifications (/notifications/{notificationId})
 */
export async function listNotificationsFromFirestore(
  uid: string,
  role: StaffRole
): Promise<AppNotification[]> {
  try {
    if (role === 'Admin') {
      const snap = await getDocs(
        query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(150))
      );
      return snap.docs.map((d) => d.data() as AppNotification);
    }

    const [roleSnap, uidSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'notifications'),
          where('recipientRoles', 'array-contains', role),
          limit(100)
        )
      ),
      getDocs(
        query(collection(db, 'notifications'), where('recipientUid', '==', uid), limit(50))
      ),
    ]);

    const merged = new Map<string, AppNotification>();
    roleSnap.forEach((d) => merged.set(d.id, d.data() as AppNotification));
    uidSnap.forEach((d) => merged.set(d.id, d.data() as AppNotification));
    return Array.from(merged.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
    return [];
  }
}

export async function createNotificationInFirestore(notif: AppNotification): Promise<boolean> {
  try {
    await setDoc(doc(db, 'notifications', notif.id), stripUndefinedFields(notif));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `notifications/${notif.id}`);
    return false;
  }
}

export async function markNotificationReadInFirestore(
  notifId: string,
  uid: string
): Promise<boolean> {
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

/**
 * Admin-Only Backup & Restore History (/backupHistory/{backupId})
 */
export async function listBackupHistoryFromFirestore(
  maxResults: number = 100
): Promise<BackupRecord[]> {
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

export async function appendBackupHistoryInFirestore(record: BackupRecord): Promise<boolean> {
  try {
    await setDoc(doc(db, 'backupHistory', record.id), stripUndefinedFields(record));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `backupHistory/${record.id}`);
    return false;
  }
}

/**
 * Bounded Single-Field Date-Range Query Helper (Zero Composite Index Required)
 */
export async function queryDateRangeCollection<T>(
  collectionName: string,
  dateField: string,
  startDate: string,
  endDate: string,
  maxResults: number = 150
): Promise<T[]> {
  try {
    const q = query(
      collection(db, collectionName),
      where(dateField, '>=', startDate),
      where(dateField, '<=', endDate),
      orderBy(dateField, 'desc'),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as T);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, collectionName);
    return [];
  }
}

export interface BoundedAnalyticsWindowResult {
  appointments: Appointment[];
  invoices: Invoice[];
  payments: PaymentRecord[];
  refunds: BillingRefund[];
  expenses: Expense[];
  purchases: PurchaseOrder[];
  supplierPayments: SupplierPayment[];
}

export async function queryAnalyticsWindowFromFirestore(
  startDate: string,
  endDate: string,
  maxPerCollection: number = 200
): Promise<BoundedAnalyticsWindowResult> {
  const [appointments, invoices, payments, refunds, expenses, purchases, supplierPayments] =
    await Promise.all([
      queryDateRangeCollection<Appointment>('appointments', 'date', startDate, endDate, maxPerCollection),
      queryDateRangeCollection<Invoice>('invoices', 'date', startDate, endDate, maxPerCollection),
      queryDateRangeCollection<PaymentRecord>('payments', 'date', startDate, endDate, maxPerCollection),
      queryDateRangeCollection<BillingRefund>('refunds', 'date', startDate, endDate, maxPerCollection),
      queryDateRangeCollection<Expense>('expenses', 'date', startDate, endDate, maxPerCollection),
      queryDateRangeCollection<PurchaseOrder>('purchases', 'date', startDate, endDate, maxPerCollection),
      queryDateRangeCollection<SupplierPayment>('supplierPayments', 'date', startDate, endDate, maxPerCollection),
    ]);

  return {
    appointments,
    invoices,
    payments,
    refunds,
    expenses,
    purchases,
    supplierPayments,
  };
}

/**
 * Immutable Report Export Audit Log (/reportExports/{exportId})
 */
export async function appendReportExportAuditInFirestore(
  record: ReportExportAuditRecord
): Promise<boolean> {
  try {
    await setDoc(doc(db, 'reportExports', record.id), stripUndefinedFields(record));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reportExports/${record.id}`);
    return false;
  }
}

export async function listReportExportAuditsFromFirestore(
  maxResults: number = 100
): Promise<ReportExportAuditRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'reportExports'), orderBy('exportedAt', 'desc'), limit(maxResults))
    );
    return snap.docs.map((d) => d.data() as ReportExportAuditRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'reportExports');
    return [];
  }
}

// ============================================================================
// PHASE 29: PATIENT COMMUNICATION PREFERENCES, CONSENT & HISTORY
// ============================================================================

export async function savePatientCommPreferencesInFirestore(
  prefs: PatientCommunicationPreferences
): Promise<boolean> {
  try {
    await setDoc(
      doc(db, 'patientCommunicationPreferences', prefs.patientUid),
      stripUndefinedFields({ ...prefs, accountSecurity: true }),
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
  try {
    await runTransaction(db, async (tx) => {
      const consentRef = doc(db, 'patientConsents', params.record.id);
      const historyRef = doc(db, 'patientConsentHistory', params.historyEntry.id);
      await tx.get(consentRef);
      tx.set(consentRef, stripUndefinedFields(params.record));
      tx.set(historyRef, stripUndefinedFields(params.historyEntry));
    });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `patientConsents/${params.record.id}`
    );
    return false;
  }
}

export async function listPatientConsentsForStaffFromFirestore(
  maxResults: number = 150
): Promise<PatientConsentRecord[]> {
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
  try {
    const snap = await getDocs(
      query(
        collection(db, 'patientConsentHistory'),
        orderBy('timestamp', 'desc'),
        limit(maxResults)
      )
    );
    return snap.docs.map((d) => d.data() as PatientConsentHistoryEntry);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientConsentHistory');
    return [];
  }
}

export async function createCommunicationHistoryInFirestore(
  record: CommunicationHistoryRecord
): Promise<boolean> {
  try {
    await setDoc(doc(db, 'communicationHistory', record.id), stripUndefinedFields(record));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `communicationHistory/${record.id}`);
    return false;
  }
}

export async function listCommunicationHistoryFromFirestore(
  maxResults: number = 200
): Promise<CommunicationHistoryRecord[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'communicationHistory'),
        orderBy('timestamp', 'desc'),
        limit(maxResults)
      )
    );
    return snap.docs.map((d) => d.data() as CommunicationHistoryRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'communicationHistory');
    return [];
  }
}

export async function markCommunicationHistoryStatusInFirestore(params: {
  commId: string;
  deliveryStatus: CommunicationDeliveryStatus;
  updatedAt: string;
}): Promise<boolean> {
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
  updatedRecord: CommunicationHistoryRecord
): Promise<boolean> {
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'communicationHistory', updatedRecord.id);
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Communication history record not found.');
      }
      tx.update(ref, {
        deliveryStatus: updatedRecord.deliveryStatus,
        ...(updatedRecord.notes !== undefined ? { notes: updatedRecord.notes } : {}),
        metadataCorrections: updatedRecord.metadataCorrections || [],
        updatedAt: updatedRecord.updatedAt || new Date().toISOString(),
      });
    });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `communicationHistory/${updatedRecord.id}`
    );
    return false;
  }
}

// ============================================================================
// PHASE 30: PATIENT DOCUMENTS & AUDIT EVENTS
// ============================================================================

export async function listPatientDocumentsForStaffFromFirestore(
  role: StaffRole | undefined,
  maxResults: number = 150
): Promise<PatientDocumentRecord[]> {
  if (!role || role === 'Pharmacist' || role === 'Accountant') {
    return [];
  }
  try {
    let q;
    if (role === 'Admin') {
      q = query(collection(db, 'patientDocuments'), limit(maxResults));
    } else if (role === 'Doctor') {
      q = query(
        collection(db, 'patientDocuments'),
        where('status', 'in', ['Active', 'Archived']),
        limit(maxResults)
      );
    } else {
      // Receptionist: strictly scoped to active Reception Administrative permitted categories
      q = query(
        collection(db, 'patientDocuments'),
        where('accessClassification', '==', 'Reception Administrative'),
        where('status', '==', 'Active'),
        where('category', 'in', RECEPTIONIST_ALLOWED_DOC_CATEGORIES),
        limit(maxResults)
      );
    }
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as PatientDocumentRecord)
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientDocuments');
    return [];
  }
}

export async function createPatientDocumentWithAuditInFirestore(params: {
  document: PatientDocumentRecord;
  auditEvent: PatientDocumentAuditEvent;
}): Promise<boolean> {
  try {
    await runTransaction(db, async (tx) => {
      const docRef = doc(db, 'patientDocuments', params.document.id);
      const patRef = doc(db, 'patients', params.document.patientId);
      const evtRef = doc(db, 'patientDocumentEvents', params.auditEvent.id);

      const [existingDocSnap, patSnap] = await Promise.all([
        tx.get(docRef),
        tx.get(patRef),
      ]);

      if (existingDocSnap.exists()) {
        throw new Error('Duplicate document ID detected during atomic write.');
      }
      if (!patSnap.exists()) {
        throw new Error('Selected patient record does not exist in Firestore.');
      }
      const patData = patSnap.data() as Patient;
      if (patData.status === 'Archived') {
        throw new Error('Cannot attach new documents to an archived patient.');
      }

      tx.set(docRef, stripUndefinedFields(params.document));
      tx.set(evtRef, stripUndefinedFields(params.auditEvent));
    });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `patientDocuments/${params.document.id}`
    );
    return false;
  }
}

export async function updatePatientDocumentWithAuditInFirestore(params: {
  updatedDoc: PatientDocumentRecord;
  auditEvent: PatientDocumentAuditEvent;
}): Promise<boolean> {
  try {
    await runTransaction(db, async (tx) => {
      const docRef = doc(db, 'patientDocuments', params.updatedDoc.id);
      const evtRef = doc(db, 'patientDocumentEvents', params.auditEvent.id);
      const existingSnap = await tx.get(docRef);
      if (!existingSnap.exists()) {
        throw new Error('Patient document record no longer exists.');
      }
      const existingData = existingSnap.data() as PatientDocumentRecord;
      if (existingData.status === 'Deleted') {
        throw new Error('Deleted document records are locked and cannot be modified.');
      }

      tx.set(docRef, stripUndefinedFields(params.updatedDoc));
      tx.set(evtRef, stripUndefinedFields(params.auditEvent));
    });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `patientDocuments/${params.updatedDoc.id}`
    );
    return false;
  }
}

export async function appendDocumentAuditEventInFirestore(
  event: PatientDocumentAuditEvent
): Promise<boolean> {
  try {
    await setDoc(doc(db, 'patientDocumentEvents', event.id), stripUndefinedFields(event));
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `patientDocumentEvents/${event.id}`
    );
    return false;
  }
}

export async function listDocumentAuditEventsForStaffFromFirestore(
  role: StaffRole | undefined,
  maxResults: number = 200
): Promise<PatientDocumentAuditEvent[]> {
  if (!role || (role !== 'Admin' && role !== 'Doctor')) {
    return [];
  }
  try {
    const snap = await getDocs(
      query(
        collection(db, 'patientDocumentEvents'),
        orderBy('timestamp', 'desc'),
        limit(maxResults)
      )
    );
    return snap.docs.map((d) => d.data() as PatientDocumentAuditEvent);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientDocumentEvents');
    return [];
  }
}

// ============================================================================
// PHASE 31: PAGINATED BACKUP EXPORT & STAGED NON-DESTRUCTIVE BATCHED RESTORE
// ============================================================================

export interface PaginatedFetchResult<T = Record<string, unknown>> {
  rows: T[];
  pagesFetched: number;
  truncated: boolean;
  error?: string;
}

export async function fetchCollectionPaginatedFromFirestore<T = Record<string, unknown>>(params: {
  collectionName: string;
  pageSize?: number;
  maxPages?: number;
}): Promise<PaginatedFetchResult<T>> {
  const pageSize = Math.max(10, Math.min(500, params.pageSize ?? 200));
  const maxPages = Math.max(1, Math.min(50, params.maxPages ?? 20));
  const rows: T[] = [];
  let pagesFetched = 0;
  let lastVisible: any = null;
  let truncated = false;

  try {
    while (pagesFetched < maxPages) {
      const constraints: any[] = [orderBy(documentId()), limit(pageSize)];
      if (lastVisible) {
        constraints.splice(1, 0, startAfter(lastVisible));
      }
      const q = query(collection(db, params.collectionName), ...constraints);
      const snap = await getDocs(q);
      pagesFetched += 1;

      if (snap.empty) {
        break;
      }

      for (const docSnap of snap.docs) {
        const rawData = docSnap.data() as Record<string, unknown>;
        const sanitized = sanitizeBackupValue({
          id: typeof rawData.id === 'string' && rawData.id.trim() ? rawData.id : docSnap.id,
          ...rawData,
        }) as T;
        rows.push(sanitized);
      }

      if (snap.docs.length < pageSize) {
        break;
      }
      lastVisible = snap.docs[snap.docs.length - 1];
      if (pagesFetched === maxPages) {
        truncated = true;
      }
    }

    return { rows, pagesFetched, truncated };
  } catch (err: any) {
    return {
      rows,
      pagesFetched,
      truncated,
      error: err?.message || `Failed paginated read on '${params.collectionName}'.`,
    };
  }
}

const SINGLE_COLLECTION_CATEGORY_MAP: Partial<Record<BackupCategory, string>> = {
  patients: 'patients',
  appointments: 'appointments',
  consultations: 'consultations',
  prescriptions: 'prescriptions',
  followUps: 'followUps',
  followUpRecalls: 'followUpRecalls',
  medicines: 'medicines',
  medicineBatches: 'medicineBatches',
  stockMovements: 'stockMovements',
  dispensings: 'dispensings',
  invoices: 'invoices',
  payments: 'payments',
  refunds: 'refunds',
  suppliers: 'suppliers',
  purchases: 'purchases',
  purchaseReceipts: 'purchaseReceipts',
  purchaseInvoices: 'purchaseInvoices',
  supplierPayments: 'supplierPayments',
  purchaseReturns: 'purchaseReturns',
  expenses: 'expenses',
  expenseApprovals: 'expenseApprovals',
  salaryPayments: 'salaryPayments',
  dutySchedules: 'dutySchedules',
  staffAttendance: 'staffAttendance',
  staffLeaves: 'staffLeaves',
  notifications: 'notifications',
  patientCommunicationPreferences: 'patientCommunicationPreferences',
  patientConsents: 'patientConsents',
  patientConsentHistory: 'patientConsentHistory',
  communicationHistory: 'communicationHistory',
  patientDocuments: 'patientDocuments',
  patientDocumentEvents: 'patientDocumentEvents',
};

export async function exportClinicCollectionsPaginatedFromFirestore(params: {
  categories: BackupCategory[];
  adminUid: string;
  pageSize?: number;
  maxPagesPerCollection?: number;
  onProgress?: (label: string, completedCount: number, totalCount: number) => void;
}): Promise<{
  datasets: Partial<Record<BackupCategory, unknown[]>>;
  pagination: BackupPaginationTelemetry;
  warnings: string[];
}> {
  const pageSize = params.pageSize ?? 200;
  const maxPagesPerCollection = params.maxPagesPerCollection ?? 20;
  const datasets: Partial<Record<BackupCategory, unknown[]>> = {};
  const truncatedCollections = new Set<string>();
  const warnings: string[] = [];
  let cachedPatientIds: string[] | null = null;

  const ensurePatientIds = async (): Promise<string[]> => {
    if (cachedPatientIds) return cachedPatientIds;
    const patRes = await fetchCollectionPaginatedFromFirestore<{ id: string }>({
      collectionName: 'patients',
      pageSize,
      maxPages: maxPagesPerCollection,
    });
    if (patRes.truncated) truncatedCollections.add('patients');
    if (patRes.error) {
      warnings.push(`patients read warning: ${patRes.error}`);
    }
    cachedPatientIds = patRes.rows.map((p) => p.id).filter(Boolean);
    if (params.categories.includes('patients') && !datasets.patients) {
      datasets.patients = patRes.rows;
    }
    return cachedPatientIds;
  };

  for (let i = 0; i < params.categories.length; i += 1) {
    const cat = params.categories[i];
    params.onProgress?.(cat, i, params.categories.length);

    if (cat === 'patients' && datasets.patients) {
      continue;
    }

    if (cat === 'visits') {
      const visitMap = new Map<string, Record<string, unknown>>();
      const rootVisits = await fetchCollectionPaginatedFromFirestore<Record<string, unknown>>({
        collectionName: 'visits',
        pageSize,
        maxPages: maxPagesPerCollection,
      });
      if (rootVisits.truncated) truncatedCollections.add('visits');
      if (rootVisits.error) warnings.push(`visits read warning: ${rootVisits.error}`);
      rootVisits.rows.forEach((v) => {
        if (typeof v.id === 'string' && v.id) visitMap.set(v.id, v);
      });

      const patientIds = await ensurePatientIds();
      const maxPatientsForSubcollectionScan = Math.min(patientIds.length, 300);
      if (patientIds.length > maxPatientsForSubcollectionScan) {
        truncatedCollections.add('patients/{patientId}/visits');
        warnings.push(
          `Patient subcollection visit scan capped at ${maxPatientsForSubcollectionScan} patients; root /visits collection exported up to pagination cap.`
        );
      }

      const chunkSize = 15;
      for (let idx = 0; idx < maxPatientsForSubcollectionScan; idx += chunkSize) {
        const chunk = patientIds.slice(idx, idx + chunkSize);
        const snaps = await Promise.all(
          chunk.map((pid) =>
            getDocs(
              query(
                collection(db, 'patients', pid, 'visits'),
                orderBy(documentId()),
                limit(200)
              )
            ).catch(() => null)
          )
        );
        snaps.forEach((snap, offset) => {
          if (!snap) return;
          const pid = chunk[offset];
          snap.forEach((d) => {
            const safe = sanitizeBackupValue({
              id: d.id,
              patientId: pid,
              _subcollection: `patients/${pid}/visits`,
              ...(d.data() as Record<string, unknown>),
            }) as Record<string, unknown>;
            const vid = String(safe.id || d.id);
            if (!visitMap.has(vid)) {
              visitMap.set(vid, safe);
            }
          });
        });
      }

      datasets.visits = Array.from(visitMap.values());
      continue;
    }

    if (cat === 'queueRecords') {
      const [slotsRes, countersRes, schedulesRes] = await Promise.all([
        fetchCollectionPaginatedFromFirestore<Record<string, unknown>>({
          collectionName: 'appointmentSlots',
          pageSize,
          maxPages: maxPagesPerCollection,
        }),
        fetchCollectionPaginatedFromFirestore<Record<string, unknown>>({
          collectionName: 'queueCounters',
          pageSize,
          maxPages: maxPagesPerCollection,
        }),
        fetchCollectionPaginatedFromFirestore<Record<string, unknown>>({
          collectionName: 'doctorDaySchedules',
          pageSize,
          maxPages: maxPagesPerCollection,
        }),
      ]);
      if (slotsRes.truncated) truncatedCollections.add('appointmentSlots');
      if (countersRes.truncated) truncatedCollections.add('queueCounters');
      if (schedulesRes.truncated) truncatedCollections.add('doctorDaySchedules');
      [slotsRes, countersRes, schedulesRes].forEach((r, idx) => {
        if (r.error) {
          const names = ['appointmentSlots', 'queueCounters', 'doctorDaySchedules'];
          warnings.push(`${names[idx]} read warning: ${r.error}`);
        }
      });
      datasets.queueRecords = [
        ...slotsRes.rows.map((r) => ({ ...r, _sourceCollection: 'appointmentSlots' })),
        ...countersRes.rows.map((r) => ({ ...r, _sourceCollection: 'queueCounters' })),
        ...schedulesRes.rows.map((r) => ({ ...r, _sourceCollection: 'doctorDaySchedules' })),
      ];
      continue;
    }

    if (cat === 'staff') {
      const [staffRes, usersRes, invitesRes, permsRes] = await Promise.all([
        fetchCollectionPaginatedFromFirestore<Record<string, unknown>>({
          collectionName: 'staff',
          pageSize,
          maxPages: maxPagesPerCollection,
        }),
        fetchCollectionPaginatedFromFirestore<Record<string, unknown>>({
          collectionName: 'users',
          pageSize,
          maxPages: maxPagesPerCollection,
        }),
        fetchCollectionPaginatedFromFirestore<Record<string, unknown>>({
          collectionName: 'staffInvitations',
          pageSize,
          maxPages: maxPagesPerCollection,
        }),
        fetchCollectionPaginatedFromFirestore<Record<string, unknown>>({
          collectionName: 'rolePermissions',
          pageSize,
          maxPages: maxPagesPerCollection,
        }),
      ]);
      if (staffRes.truncated) truncatedCollections.add('staff');
      if (usersRes.truncated) truncatedCollections.add('users');
      if (invitesRes.truncated) truncatedCollections.add('staffInvitations');
      if (permsRes.truncated) truncatedCollections.add('rolePermissions');

      datasets.staff = [
        ...staffRes.rows.map((r) => ({ ...r, _sourceCollection: 'staff' })),
        ...usersRes.rows.map((r) => ({
          ...r,
          id: `user-${r.uid || r.id}`,
          _sourceCollection: 'users',
        })),
        ...invitesRes.rows.map((r) => ({ ...r, _sourceCollection: 'staffInvitations' })),
        ...permsRes.rows.map((r) => ({
          ...r,
          id: `roleperm-${r.role || r.id}`,
          _sourceCollection: 'rolePermissions',
        })),
      ];
      continue;
    }

    if (cat === 'auditLogs') {
      const [audRes, repRes, bkpRes] = await Promise.all([
        fetchCollectionPaginatedFromFirestore<Record<string, unknown>>({
          collectionName: 'auditLogs',
          pageSize,
          maxPages: maxPagesPerCollection,
        }),
        fetchCollectionPaginatedFromFirestore<Record<string, unknown>>({
          collectionName: 'reportExports',
          pageSize,
          maxPages: maxPagesPerCollection,
        }),
        fetchCollectionPaginatedFromFirestore<Record<string, unknown>>({
          collectionName: 'backupHistory',
          pageSize,
          maxPages: maxPagesPerCollection,
        }),
      ]);
      if (audRes.truncated) truncatedCollections.add('auditLogs');
      if (repRes.truncated) truncatedCollections.add('reportExports');
      if (bkpRes.truncated) truncatedCollections.add('backupHistory');
      datasets.auditLogs = [
        ...audRes.rows.map((r) => ({ ...r, _sourceCollection: 'auditLogs' })),
        ...repRes.rows.map((r) => ({ ...r, _sourceCollection: 'reportExports' })),
        ...bkpRes.rows.map((r) => ({ ...r, _sourceCollection: 'backupHistory' })),
      ];
      continue;
    }

    if (cat === 'settings') {
      const settingsOut: Record<string, unknown>[] = [];
      const [genSnap, clinSnap, prefSnap, adminPrefSnap] = await Promise.all([
        getDoc(doc(db, 'clinicSettings', 'general')).catch(() => null),
        getDoc(doc(db, 'clinicSettings', 'clinicalConfig')).catch(() => null),
        getDoc(doc(db, 'clinicSettings', 'preferences')).catch(() => null),
        params.adminUid
          ? getDoc(doc(db, 'userPreferences', params.adminUid)).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (genSnap?.exists()) {
        settingsOut.push(
          sanitizeBackupValue({
            id: 'clinicSettings-general',
            _sourceCollection: 'clinicSettings',
            _docId: 'general',
            ...(genSnap.data() as Record<string, unknown>),
          }) as Record<string, unknown>
        );
      }
      if (clinSnap?.exists()) {
        settingsOut.push(
          sanitizeBackupValue({
            id: 'clinicSettings-clinicalConfig',
            _sourceCollection: 'clinicSettings',
            _docId: 'clinicalConfig',
            ...(clinSnap.data() as Record<string, unknown>),
          }) as Record<string, unknown>
        );
      }
      if (prefSnap?.exists()) {
        settingsOut.push(
          sanitizeBackupValue({
            id: 'clinicSettings-preferences',
            _sourceCollection: 'clinicSettings',
            _docId: 'preferences',
            ...(prefSnap.data() as Record<string, unknown>),
          }) as Record<string, unknown>
        );
      }
      if (adminPrefSnap?.exists()) {
        settingsOut.push(
          sanitizeBackupValue({
            id: `userPreferences-${params.adminUid}`,
            _sourceCollection: 'userPreferences',
            _docId: params.adminUid,
            ...(adminPrefSnap.data() as Record<string, unknown>),
          }) as Record<string, unknown>
        );
      }
      datasets.settings = settingsOut;
      continue;
    }

    const colName = SINGLE_COLLECTION_CATEGORY_MAP[cat];
    if (!colName) {
      datasets[cat] = [];
      continue;
    }

    const res = await fetchCollectionPaginatedFromFirestore<Record<string, unknown>>({
      collectionName: colName,
      pageSize,
      maxPages: maxPagesPerCollection,
    });
    if (res.truncated) truncatedCollections.add(colName);
    if (res.error) warnings.push(`${colName} read warning: ${res.error}`);
    datasets[cat] = res.rows;
    if (cat === 'patients') {
      cachedPatientIds = res.rows
        .map((r) => (typeof r.id === 'string' ? r.id : ''))
        .filter(Boolean);
    }
  }

  params.onProgress?.('Complete', params.categories.length, params.categories.length);

  return {
    datasets,
    pagination: {
      mode: 'firestore_cursor_paginated',
      pageSize,
      maxPagesPerCollection,
      truncatedCollections: Array.from(truncatedCollections),
    },
    warnings,
  };
}

export async function executeStagedRestoreBatchesInFirestore(params: {
  plan: RestoreExecutionPlan;
  backupId: string;
  adminUid: string;
  resolveDoctorMeta: (doctorName?: string, doctorId?: string) => {
    docSetting?: DoctorSetting;
    canonicalDoctorName: string;
    doctorId?: string;
  };
  defaultSlotDurationMinutes: number;
  onProgress?: (progress: RestoreExecutionProgress) => void;
}): Promise<RestoreExecutionSummary> {
  const orderedCategories: BackupCategory[] = [
    'patients',
    'staff',
    'dutySchedules',
    'staffAttendance',
    'staffLeaves',
    'medicines',
    'medicineBatches',
    'suppliers',
    'purchases',
    'purchaseReceipts',
    'purchaseInvoices',
    'supplierPayments',
    'purchaseReturns',
    'stockMovements',
    'dispensings',
    'appointments',
    'queueRecords',
    'consultations',
    'visits',
    'prescriptions',
    'followUps',
    'followUpRecalls',
    'invoices',
    'payments',
    'refunds',
    'expenses',
    'salaryPayments',
    'notifications',
    'patientDocuments',
    'settings',
  ];

  interface PlannedWriteOp {
    category: BackupCategory;
    colPath: string;
    docId: string;
    data: Record<string, unknown>;
    mode: 'create_if_missing' | 'safe_merge';
  }

  const ops: PlannedWriteOp[] = [];
  let preSkipped = 0;

  for (const cat of Object.keys(params.plan.skippedCountByCategory) as BackupCategory[]) {
    preSkipped += params.plan.skippedCountByCategory[cat] || 0;
  }

  for (const cat of orderedCategories) {
    if (IMMUTABLE_BACKUP_CATEGORIES.has(cat)) {
      const skippedImmutable = params.plan.creationsByCategory[cat]?.length || 0;
      preSkipped += skippedImmutable;
      continue;
    }

    const creations = params.plan.creationsByCategory[cat] || [];
    for (const rawRow of creations) {
      const clean = sanitizeBackupValue(rawRow) as Record<string, unknown>;
      const id = String(clean.id || '').trim();
      if (!id) continue;

      if (cat === 'staff') {
        const src = String(clean._sourceCollection || 'staff');
        if (src !== 'staff') {
          preSkipped += 1;
          continue;
        }
        const { _sourceCollection: _ignored, ...payload } = clean;
        ops.push({
          category: cat,
          colPath: 'staff',
          docId: id,
          data: stripUndefinedFields(payload),
          mode: 'create_if_missing',
        });
        continue;
      }

      if (cat === 'queueRecords') {
        const src = String(clean._sourceCollection || '');
        if (!['appointmentSlots', 'queueCounters', 'doctorDaySchedules'].includes(src)) {
          preSkipped += 1;
          continue;
        }
        const { _sourceCollection: _ignored, ...payload } = clean;
        ops.push({
          category: cat,
          colPath: src,
          docId: id,
          data: stripUndefinedFields(payload),
          mode: 'create_if_missing',
        });
        continue;
      }

      if (cat === 'settings') {
        const docId =
          clean._docId && typeof clean._docId === 'string'
            ? clean._docId
            : id.replace(/^clinicSettings-/, '');
        const colPath =
          clean._sourceCollection === 'userPreferences' ? 'userPreferences' : 'clinicSettings';
        if (colPath === 'userPreferences' && docId !== params.adminUid) {
          preSkipped += 1;
          continue;
        }
        const {
          _sourceCollection: _sc,
          _docId: _di,
          id: _id,
          ...payload
        } = clean;
        ops.push({
          category: cat,
          colPath,
          docId,
          data: stripUndefinedFields(payload),
          mode: 'safe_merge',
        });
        continue;
      }

      if (cat === 'appointments') {
        const apt = clean as unknown as Appointment;
        ops.push({
          category: cat,
          colPath: 'appointments',
          docId: id,
          data: stripUndefinedFields(clean),
          mode: 'create_if_missing',
        });
        if (apt.status === 'Scheduled' && apt.time && apt.date) {
          const { docSetting, canonicalDoctorName, doctorId } = params.resolveDoctorMeta(
            apt.doctorName,
            apt.doctorId
          );
          const duration = Math.max(
            5,
            Number(apt.durationMinutes) ||
              docSetting?.slotDurationMinutes ||
              params.defaultSlotDurationMinutes ||
              15
          );
          const step =
            docSetting?.slotDurationMinutes || params.defaultSlotDurationMinutes || 15;
          const normalized = normalizeAppointmentTime(apt.time) || apt.time;
          const covered = getAppointmentCoveredSlots(
            canonicalDoctorName,
            apt.date,
            normalized,
            duration,
            step
          );
          covered.forEach((slotObj) => {
            ops.push({
              category: 'queueRecords',
              colPath: 'appointmentSlots',
              docId: slotObj.slotId,
              data: stripUndefinedFields({
                id: slotObj.slotId,
                doctorId,
                doctorName: canonicalDoctorName,
                date: apt.date,
                time: slotObj.time,
                status: 'Booked',
                appointmentId: apt.id,
                updatedAt: new Date().toISOString(),
              }),
              mode: 'create_if_missing',
            });
          });
        }
        continue;
      }

      if (cat === 'consultations') {
        const cons = clean as unknown as Consultation;
        ops.push({
          category: 'consultations',
          colPath: 'consultations',
          docId: id,
          data: stripUndefinedFields(clean),
          mode: 'create_if_missing',
        });
        if (cons.patientId) {
          ops.push({
            category: 'visits',
            colPath: `patients/${cons.patientId}/visits`,
            docId: id,
            data: stripUndefinedFields(stripConsultationPrescriptionsToVisit(cons)),
            mode: 'create_if_missing',
          });
        }
        if (cons.prescriptionStatus === 'Approved') {
          ops.push({
            category: 'prescriptions',
            colPath: 'prescriptions',
            docId: id,
            data: stripUndefinedFields(
              buildPrescriptionRecordFromConsultation(cons) as unknown as Record<string, unknown>
            ),
            mode: 'create_if_missing',
          });
        }
        continue;
      }

      if (cat === 'visits') {
        const { _subcollection: _sc, ...visitPayload } = clean;
        const pid = typeof clean.patientId === 'string' ? clean.patientId : '';
        ops.push({
          category: 'visits',
          colPath: 'visits',
          docId: id,
          data: stripUndefinedFields(visitPayload),
          mode: 'create_if_missing',
        });
        if (pid) {
          ops.push({
            category: 'visits',
            colPath: `patients/${pid}/visits`,
            docId: id,
            data: stripUndefinedFields(visitPayload),
            mode: 'create_if_missing',
          });
        }
        continue;
      }

      const targetCol = SINGLE_COLLECTION_CATEGORY_MAP[cat];
      if (targetCol) {
        ops.push({
          category: cat,
          colPath: targetCol,
          docId: id,
          data: stripUndefinedFields(clean),
          mode: 'create_if_missing',
        });
      }
    }

    // Newer safe metadata updates (settings only)
    const safeUpdates = params.plan.safeUpdatesByCategory[cat] || [];
    for (const rawRow of safeUpdates) {
      if (cat !== 'settings') continue;
      const clean = sanitizeBackupValue(rawRow) as Record<string, unknown>;
      const id = String(clean.id || '').trim();
      const docId =
        clean._docId && typeof clean._docId === 'string'
          ? clean._docId
          : id.replace(/^clinicSettings-/, '');
      const colPath =
        clean._sourceCollection === 'userPreferences' ? 'userPreferences' : 'clinicSettings';
      if (colPath === 'userPreferences' && docId !== params.adminUid) {
        preSkipped += 1;
        continue;
      }
      const {
        _sourceCollection: _sc,
        _docId: _di,
        id: _id,
        ...payload
      } = clean;
      ops.push({
        category: 'settings',
        colPath,
        docId,
        data: stripUndefinedFields(payload),
        mode: 'safe_merge',
      });
    }
  }

  const CHUNK_SIZE = 100;
  const totalBatches = Math.max(1, Math.ceil(ops.length / CHUNK_SIZE));
  let addedCount = 0;
  let updatedCount = 0;
  let skippedDuplicates = preSkipped;
  let completedBatches = 0;
  const errors: string[] = [];

  params.onProgress?.({
    stage: 'preparing',
    completedBatches: 0,
    totalBatches,
    addedCount: 0,
    updatedCount: 0,
    skippedCount: skippedDuplicates,
    errorCount: 0,
  });

  for (let start = 0; start < ops.length; start += CHUNK_SIZE) {
    const chunk = ops.slice(start, start + CHUNK_SIZE);
    try {
      const batch = writeBatch(db);
      let chunkAdded = 0;
      let chunkUpdated = 0;
      let batchOps = 0;

      // Re-verify target docs do not already exist before committing creates
      const snaps = await Promise.all(
        chunk.map((op) => getDoc(doc(db, op.colPath, op.docId)).catch(() => null))
      );

      chunk.forEach((op, idx) => {
        const snap = snaps[idx];
        const targetRef = doc(db, op.colPath, op.docId);
        if (op.mode === 'create_if_missing') {
          if (snap && snap.exists()) {
            skippedDuplicates += 1;
            return;
          }
          batch.set(targetRef, op.data);
          chunkAdded += 1;
          batchOps += 1;
        } else {
          batch.set(targetRef, op.data, { merge: true });
          if (snap && snap.exists()) {
            chunkUpdated += 1;
          } else {
            chunkAdded += 1;
          }
          batchOps += 1;
        }
      });

      if (batchOps > 0) {
        await batch.commit();
        addedCount += chunkAdded;
        updatedCount += chunkUpdated;
      }
    } catch (err: any) {
      errors.push(
        `Batch ${completedBatches + 1} (${chunk[0]?.colPath || 'unknown'}): ${err?.message || 'Firestore write rejected (rules or network).'}`
      );
    }

    completedBatches += 1;
    params.onProgress?.({
      stage: 'writing_batches',
      completedBatches,
      totalBatches,
      addedCount,
      updatedCount,
      skippedCount: skippedDuplicates,
      errorCount: errors.length,
    });
  }

  params.onProgress?.({
    stage: 'finalizing',
    completedBatches: totalBatches,
    totalBatches,
    addedCount,
    updatedCount,
    skippedCount: skippedDuplicates,
    errorCount: errors.length,
  });

  return {
    status: errors.length > 0 ? 'Completed With Partial Errors' : 'Completed',
    backupId: params.backupId,
    addedCount,
    updatedCount,
    skippedDuplicates,
    completedBatches,
    totalBatches,
    errors,
    notes:
      errors.length > 0
        ? `Partial restore completed with ${errors.length} batch warning(s). Existing records and immutable audit logs remained intact.`
        : `Non-destructive batched restore applied across ${completedBatches} batch(es). Existing records and audit logs remained intact.`,
  };
}

// ============================================================================
// PHASE 34: LABORATORY & DIAGNOSTIC MANAGEMENT FIRESTORE OPERATIONS
// ============================================================================

export async function listDiagnosticCatalogFromFirestore(): Promise<{
  tests: DiagnosticTestCatalogItem[];
  packages: DiagnosticTestPackage[];
}> {
  const [testsSnap, pkgsSnap] = await Promise.all([
    getDocs(query(collection(db, 'diagnosticTests'), limit(200))).catch(() => null),
    getDocs(query(collection(db, 'diagnosticPackages'), limit(100))).catch(() => null),
  ]);
  return {
    tests: testsSnap
      ? testsSnap.docs
          .map((d) => d.data() as DiagnosticTestCatalogItem)
          .sort((a, b) => a.testCode.localeCompare(b.testCode))
      : [],
    packages: pkgsSnap
      ? pkgsSnap.docs
          .map((d) => d.data() as DiagnosticTestPackage)
          .sort((a, b) => a.packageCode.localeCompare(b.packageCode))
      : [],
  };
}

export async function upsertDiagnosticTestInFirestore(
  test: DiagnosticTestCatalogItem
): Promise<boolean> {
  try {
    await setDoc(doc(db, 'diagnosticTests', test.id), stripUndefinedFields(test));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `diagnosticTests/${test.id}`);
    return false;
  }
}

export async function upsertDiagnosticPackageInFirestore(
  pkg: DiagnosticTestPackage
): Promise<boolean> {
  try {
    await setDoc(doc(db, 'diagnosticPackages', pkg.id), stripUndefinedFields(pkg));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `diagnosticPackages/${pkg.id}`);
    return false;
  }
}

export async function listDiagnosticOrdersFromFirestore(
  role: StaffRole | undefined,
  maxResults: number = 150
): Promise<DiagnosticOrder[]> {
  if (!role || role === 'Accountant') return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'diagnosticOrders'), orderBy('createdAt', 'desc'), limit(maxResults))
    );
    return snap.docs.map((d) => d.data() as DiagnosticOrder);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'diagnosticOrders');
    return [];
  }
}

export async function createDiagnosticOrderInFirestore(
  order: DiagnosticOrder
): Promise<boolean> {
  try {
    await setDoc(doc(db, 'diagnosticOrders', order.id), stripUndefinedFields(order));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `diagnosticOrders/${order.id}`);
    return false;
  }
}

export async function updateDiagnosticOrderInFirestore(
  order: DiagnosticOrder
): Promise<boolean> {
  try {
    await setDoc(doc(db, 'diagnosticOrders', order.id), stripUndefinedFields(order), {
      merge: true,
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `diagnosticOrders/${order.id}`);
    return false;
  }
}

export async function listDiagnosticSamplesFromFirestore(
  role: StaffRole | undefined,
  maxResults: number = 200
): Promise<DiagnosticSample[]> {
  if (!role || role === 'Accountant') return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'diagnosticSamples'), orderBy('updatedAt', 'desc'), limit(maxResults))
    );
    return snap.docs.map((d) => d.data() as DiagnosticSample);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'diagnosticSamples');
    return [];
  }
}

export async function upsertDiagnosticSampleWithOrderSyncInFirestore(params: {
  sample: DiagnosticSample;
  nextOrderStatus?: DiagnosticOrder['status'];
  updatedAt: string;
}): Promise<boolean> {
  try {
    await runTransaction(db, async (tx) => {
      const sampleRef = doc(db, 'diagnosticSamples', params.sample.id);
      const orderRef = doc(db, 'diagnosticOrders', params.sample.orderId);
      const orderSnap = await tx.get(orderRef);
      tx.set(sampleRef, stripUndefinedFields(params.sample), { merge: true });
      if (orderSnap.exists() && params.nextOrderStatus) {
        tx.update(orderRef, {
          status: params.nextOrderStatus,
          updatedAt: params.updatedAt,
        });
      }
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `diagnosticSamples/${params.sample.id}`);
    return false;
  }
}

export async function listDiagnosticResultsFromFirestore(params: {
  role: StaffRole | undefined;
  labAuthorized?: boolean;
  maxResults?: number;
}): Promise<DiagnosticResultRecord[]> {
  if (!params.role || params.role === 'Accountant' || (params.role === 'Receptionist' && !params.labAuthorized)) {
    return [];
  }
  try {
    const snap = await getDocs(
      query(
        collection(db, 'diagnosticResults'),
        orderBy('updatedAt', 'desc'),
        limit(params.maxResults ?? 150)
      )
    );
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
  try {
    await runTransaction(db, async (tx) => {
      const resRef = doc(db, 'diagnosticResults', params.result.id);
      const orderRef = doc(db, 'diagnosticOrders', params.result.orderId);
      const orderSnap = await tx.get(orderRef);
      tx.set(resRef, stripUndefinedFields(params.result), { merge: true });
      if (orderSnap.exists()) {
        tx.update(orderRef, {
          status: params.nextOrderStatus,
          updatedAt: params.result.updatedAt,
        });
      }
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `diagnosticResults/${params.result.id}`);
    return false;
  }
}

// ============================================================================
// PHASE 35: LABORATORY QC, CRITICAL RESULTS & ESCALATION POLICY FIRESTORE OPS
// ============================================================================

export async function listDiagnosticQcConfigsFromFirestore(
  role: StaffRole | undefined,
  labAuthorized?: boolean,
  maxResults: number = 100
): Promise<DiagnosticQcConfig[]> {
  if (!role || role === 'Accountant' || (role === 'Receptionist' && !labAuthorized)) {
    return [];
  }
  try {
    const snap = await getDocs(
      query(
        collection(db, 'diagnosticQcConfigs'),
        orderBy('updatedAt', 'desc'),
        limit(maxResults)
      )
    );
    return snap.docs.map((d) => d.data() as DiagnosticQcConfig);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'diagnosticQcConfigs');
    return [];
  }
}

export async function upsertDiagnosticQcConfigInFirestore(
  config: DiagnosticQcConfig
): Promise<boolean> {
  try {
    await setDoc(doc(db, 'diagnosticQcConfigs', config.id), stripUndefinedFields(config));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `diagnosticQcConfigs/${config.id}`);
    return false;
  }
}

export async function listDiagnosticQcRecordsFromFirestore(
  role: StaffRole | undefined,
  labAuthorized?: boolean,
  maxResults: number = 200
): Promise<DiagnosticQcRecord[]> {
  if (!role || role === 'Accountant' || (role === 'Receptionist' && !labAuthorized)) {
    return [];
  }
  try {
    const snap = await getDocs(
      query(
        collection(db, 'diagnosticQcRecords'),
        orderBy('timestamp', 'desc'),
        limit(maxResults)
      )
    );
    return snap.docs.map((d) => d.data() as DiagnosticQcRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'diagnosticQcRecords');
    return [];
  }
}

export async function upsertDiagnosticQcRecordInFirestore(
  record: DiagnosticQcRecord
): Promise<boolean> {
  try {
    await setDoc(doc(db, 'diagnosticQcRecords', record.id), stripUndefinedFields(record), {
      merge: true,
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `diagnosticQcRecords/${record.id}`);
    return false;
  }
}

export async function listCriticalResultAlertsFromFirestore(
  role: StaffRole | undefined,
  labAuthorized?: boolean,
  maxResults: number = 150
): Promise<CriticalResultAlert[]> {
  if (!role || role === 'Accountant' || (role === 'Receptionist' && !labAuthorized)) {
    return [];
  }
  try {
    const snap = await getDocs(
      query(
        collection(db, 'diagnosticCriticalAlerts'),
        orderBy('flaggedAt', 'desc'),
        limit(maxResults)
      )
    );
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
  try {
    await runTransaction(db, async (tx) => {
      const alertRef = doc(db, 'diagnosticCriticalAlerts', params.alert.id);
      const resRef = doc(db, 'diagnosticResults', params.alert.resultId);
      const resSnap = await tx.get(resRef);
      tx.set(alertRef, stripUndefinedFields(params.alert), { merge: true });
      if (resSnap.exists() && params.resultSync) {
        tx.update(resRef, stripUndefinedFields(params.resultSync));
      }
    });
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
  try {
    await setDoc(doc(db, 'clinicSettings', 'labSafetyPolicy'), stripUndefinedFields(policy));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'clinicSettings/labSafetyPolicy');
    return false;
  }
}

// ============================================================================
// PHASE 36: RADIOLOGY & IMAGING MANAGEMENT FIRESTORE OPS
// ============================================================================

export async function listImagingTestsFromFirestore(
  role: StaffRole | undefined,
  maxResults: number = 150
): Promise<ImagingTestCatalogItem[]> {
  if (!role) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'imagingTests'), orderBy('name', 'asc'), limit(maxResults))
    );
    return snap.docs.map((d) => d.data() as ImagingTestCatalogItem);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'imagingTests');
    return [];
  }
}

export async function upsertImagingTestInFirestore(
  test: ImagingTestCatalogItem
): Promise<boolean> {
  try {
    await setDoc(doc(db, 'imagingTests', test.id), stripUndefinedFields(test), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `imagingTests/${test.id}`);
    return false;
  }
}

export async function listImagingOrdersFromFirestore(
  role: StaffRole | undefined,
  maxResults: number = 150
): Promise<ImagingOrder[]> {
  if (!role || role === 'Accountant') return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'imagingOrders'), orderBy('createdAt', 'desc'), limit(maxResults))
    );
    return snap.docs.map((d) => d.data() as ImagingOrder);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'imagingOrders');
    return [];
  }
}

export async function createImagingOrderInFirestore(order: ImagingOrder): Promise<boolean> {
  try {
    await setDoc(doc(db, 'imagingOrders', order.id), stripUndefinedFields(order));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `imagingOrders/${order.id}`);
    return false;
  }
}

export async function updateImagingOrderInFirestore(order: ImagingOrder): Promise<boolean> {
  try {
    await setDoc(doc(db, 'imagingOrders', order.id), stripUndefinedFields(order), {
      merge: true,
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `imagingOrders/${order.id}`);
    return false;
  }
}

export async function listImagingAppointmentsFromFirestore(
  role: StaffRole | undefined,
  maxResults: number = 200
): Promise<ImagingAppointment[]> {
  if (!role || role === 'Accountant') return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'imagingAppointments'),
        orderBy('scheduledDate', 'desc'),
        limit(maxResults)
      )
    );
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
  try {
    await runTransaction(db, async (tx) => {
      const aptRef = doc(db, 'imagingAppointments', params.appointment.id);
      const orderRef = doc(db, 'imagingOrders', params.appointment.orderId);
      const orderSnap = await tx.get(orderRef);
      tx.set(aptRef, stripUndefinedFields(params.appointment), { merge: true });
      if (orderSnap.exists() && params.orderUpdate) {
        tx.update(orderRef, stripUndefinedFields(params.orderUpdate));
      }
    });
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
  role: StaffRole | undefined;
  labAuthorized?: boolean;
  maxResults?: number;
}): Promise<ImagingReportRecord[]> {
  if (
    !params.role ||
    params.role === 'Accountant' ||
    (params.role === 'Receptionist' && !params.labAuthorized)
  ) {
    return [];
  }
  try {
    const snap = await getDocs(
      query(
        collection(db, 'imagingReports'),
        orderBy('updatedAt', 'desc'),
        limit(params.maxResults ?? 150)
      )
    );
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
  try {
    await runTransaction(db, async (tx) => {
      const repRef = doc(db, 'imagingReports', params.report.id);
      const orderRef = doc(db, 'imagingOrders', params.report.orderId);
      const orderSnap = await tx.get(orderRef);
      tx.set(repRef, stripUndefinedFields(params.report), { merge: true });
      if (orderSnap.exists() && params.orderUpdate) {
        tx.update(orderRef, stripUndefinedFields(params.orderUpdate));
      }
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `imagingReports/${params.report.id}`);
    return false;
  }
}

// ==========================================
// Phase 38: Clinical Referrals & Specialist Directory
// ==========================================

export async function listSpecialistDirectoryFromFirestore(
  maxResults: number = 100
): Promise<SpecialistDirectoryEntry[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'specialistDirectory'), orderBy('name', 'asc'), limit(maxResults))
    );
    return snap.docs.map((d) => d.data() as SpecialistDirectoryEntry);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'specialistDirectory');
    return [];
  }
}

export async function upsertSpecialistDirectoryEntryInFirestore(
  entry: SpecialistDirectoryEntry
): Promise<boolean> {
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
  role: StaffRole | undefined,
  maxResults: number = 150
): Promise<ClinicalReferralRecord[]> {
  if (!role || role === 'Accountant') return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'clinicalReferrals'), orderBy('createdAt', 'desc'), limit(maxResults))
    );
    return snap.docs.map((d) => d.data() as ClinicalReferralRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'clinicalReferrals');
    return [];
  }
}

export async function createClinicalReferralInFirestore(
  referral: ClinicalReferralRecord
): Promise<boolean> {
  try {
    await setDoc(doc(db, 'clinicalReferrals', referral.id), stripUndefinedFields(referral));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `clinicalReferrals/${referral.id}`);
    return false;
  }
}

export async function updateClinicalReferralInFirestore(
  referralId: string,
  updates: Partial<ClinicalReferralRecord>
): Promise<boolean> {
  try {
    await updateDoc(doc(db, 'clinicalReferrals', referralId), stripUndefinedFields(updates));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `clinicalReferrals/${referralId}`);
    return false;
  }
}

// ==========================================
// Phase 39: Clinical Care Plans & Treatment Plan Management
// ==========================================

export async function listClinicalCarePlansFromFirestore(
  role: StaffRole | undefined,
  maxResults: number = 150
): Promise<ClinicalCarePlanRecord[]> {
  if (!role || role === 'Accountant') return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'clinicalCarePlans'), orderBy('createdAt', 'desc'), limit(maxResults))
    );
    return snap.docs.map((d) => d.data() as ClinicalCarePlanRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'clinicalCarePlans');
    return [];
  }
}

export async function createClinicalCarePlanInFirestore(
  carePlan: ClinicalCarePlanRecord
): Promise<boolean> {
  try {
    await setDoc(doc(db, 'clinicalCarePlans', carePlan.id), stripUndefinedFields(carePlan));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `clinicalCarePlans/${carePlan.id}`);
    return false;
  }
}

export async function updateClinicalCarePlanInFirestore(
  carePlanId: string,
  updates: Partial<ClinicalCarePlanRecord>
): Promise<boolean> {
  try {
    await updateDoc(doc(db, 'clinicalCarePlans', carePlanId), stripUndefinedFields(updates));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `clinicalCarePlans/${carePlanId}`);
    return false;
  }
}

// Phase 40: Clinical Procedures & Catalogue
export async function listClinicalProceduresFromFirestore(
  role?: string,
  maxResults = 150
): Promise<ClinicalProcedureRecord[]> {
  try {
    if (role === 'Accountant') {
      return [];
    }
    const q = query(collection(db, 'clinicalProcedures'), orderBy('createdAt', 'desc'), limit(maxResults));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ClinicalProcedureRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'clinicalProcedures');
    return [];
  }
}

export async function createClinicalProcedureInFirestore(
  procedure: ClinicalProcedureRecord
): Promise<boolean> {
  try {
    await setDoc(doc(db, 'clinicalProcedures', procedure.id), stripUndefinedFields(procedure));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `clinicalProcedures/${procedure.id}`);
    return false;
  }
}

export async function updateClinicalProcedureInFirestore(
  procedureId: string,
  updates: Partial<ClinicalProcedureRecord>
): Promise<boolean> {
  try {
    await updateDoc(doc(db, 'clinicalProcedures', procedureId), stripUndefinedFields(updates));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `clinicalProcedures/${procedureId}`);
    return false;
  }
}

export async function listProcedureCatalogueFromFirestore(): Promise<ProcedureCatalogueItem[]> {
  try {
    const snap = await getDocs(collection(db, 'procedureCatalogue'));
    return snap.docs.map((d) => d.data() as ProcedureCatalogueItem);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'procedureCatalogue');
    return [];
  }
}

export async function saveProcedureCatalogueItemInFirestore(
  item: ProcedureCatalogueItem
): Promise<boolean> {
  try {
    await setDoc(doc(db, 'procedureCatalogue', item.id), stripUndefinedFields(item));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `procedureCatalogue/${item.id}`);
    return false;
  }
}

// ==========================================
// Phase 41: Vaccination & Immunization Management
// ==========================================

export async function listVaccineCatalogueFromFirestore(
  maxResults = 100
): Promise<VaccineCatalogueItem[]> {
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
  try {
    await setDoc(
      doc(db, 'vaccineCatalogue', item.id),
      stripUndefinedFields(item),
      { merge: true }
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `vaccineCatalogue/${item.id}`);
    return false;
  }
}

export async function listVaccinationRecordsFromFirestore(
  role?: string,
  maxResults = 200
): Promise<VaccinationRecord[]> {
  try {
    if (role === 'Accountant') {
      return [];
    }
    const q = query(
      collection(db, 'vaccinationRecords'),
      orderBy('createdAt', 'desc'),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as VaccinationRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'vaccinationRecords');
    return [];
  }
}

export async function createVaccinationRecordInFirestore(
  record: VaccinationRecord
): Promise<boolean> {
  try {
    await setDoc(doc(db, 'vaccinationRecords', record.id), stripUndefinedFields(record));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `vaccinationRecords/${record.id}`);
    return false;
  }
}

export async function updateVaccinationRecordInFirestore(
  recordId: string,
  updates: Partial<VaccinationRecord>
): Promise<boolean> {
  try {
    await updateDoc(doc(db, 'vaccinationRecords', recordId), stripUndefinedFields(updates));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `vaccinationRecords/${recordId}`);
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
  screeningObservations: string;
  clinicalNotes?: string;
  currentDateStr: string;
}): Promise<{
  updatedRecord: VaccinationRecord;
  updatedBatch: MedicineBatch;
  updatedMedicine?: Medicine;
  stockMovement: StockMovementRecord;
}> {
  const {
    recordId,
    batchId,
    actor,
    doctorAuthorizer,
    manufacturer,
    administrationSite,
    route,
    doseVolumeMl,
    screeningObservations,
    clinicalNotes,
    currentDateStr,
  } = params;

  return runTransaction(db, async (tx) => {
    const recRef = doc(db, 'vaccinationRecords', recordId);
    const batchRef = doc(db, 'medicineBatches', batchId);

    // 1. Transaction READS first
    const [recSnap, batchSnap] = await Promise.all([tx.get(recRef), tx.get(batchRef)]);
    if (!recSnap.exists()) {
      throw new Error(`Vaccination record ${recordId} not found in Firestore.`);
    }
    if (!batchSnap.exists()) {
      throw new Error(`Vaccine batch ${batchId} not found in Firestore.`);
    }

    const liveRecord = recSnap.data() as VaccinationRecord;
    const liveBatch = batchSnap.data() as MedicineBatch;

    const medRef = doc(db, 'medicines', liveBatch.medicineId);
    const medSnap = await tx.get(medRef);
    const liveMedicine = medSnap.exists() ? (medSnap.data() as Medicine) : null;

    // 2. Pure validations (consent, checklist, Doctor auth, batch expiry/recall/quarantine/branch/stock)
    const nowIso = new Date().toISOString();
    const updatedRecord = validateAndRecordAdministration({
      record: liveRecord,
      actor,
      doctorAuthorizer,
      batch: liveBatch,
      manufacturer,
      administeredAt: nowIso,
      administrationSite,
      route,
      doseVolumeMl,
      screeningObservations,
      clinicalNotes,
      currentDateStr,
    });

    const deduction = buildVaccinationStockDeduction({
      record: updatedRecord,
      batch: liveBatch,
      medicine: liveMedicine,
      actor,
      nowIso,
    });

    // 3. Transaction WRITES after all reads
    tx.update(batchRef, { stock: deduction.updatedBatch.stock });
    if (deduction.updatedMedicine) {
      tx.update(medRef, { stock: deduction.updatedMedicine.stock });
    }
    tx.set(
      doc(db, 'stockMovements', deduction.stockMovement.id),
      stripUndefinedFields(deduction.stockMovement)
    );
    tx.set(recRef, stripUndefinedFields(updatedRecord), { merge: true });

    return {
      updatedRecord,
      updatedBatch: deduction.updatedBatch,
      updatedMedicine: deduction.updatedMedicine,
      stockMovement: deduction.stockMovement,
    };
  });
}

export async function toggleBatchRecallOrQuarantineInFirestore(
  batchId: string,
  updates: { recalled?: boolean; quarantined?: boolean; recallReason?: string }
): Promise<boolean> {
  try {
    await updateDoc(doc(db, 'medicineBatches', batchId), stripUndefinedFields(updates));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `medicineBatches/${batchId}`);
    return false;
  }
}

// ==========================================
// Phase 42: Patient Feedback, Complaints & Service Quality Management
// ==========================================

export async function loadFeedbackConfigFromFirestore(): Promise<FeedbackConfig | null> {
  try {
    const snap = await getDoc(doc(db, 'feedbackConfig', 'default'));
    return snap.exists() ? (snap.data() as FeedbackConfig) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'feedbackConfig/default');
    return null;
  }
}

export async function saveFeedbackConfigInFirestore(
  config: FeedbackConfig
): Promise<boolean> {
  try {
    await setDoc(doc(db, 'feedbackConfig', 'default'), stripUndefinedFields(config), {
      merge: true,
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'feedbackConfig/default');
    return false;
  }
}

export async function listComplaintCategoriesFromFirestore(
  maxResults = 100
): Promise<ComplaintCategoryConfig[]> {
  try {
    const snap = await getDocs(query(collection(db, 'complaintCategories'), limit(maxResults)));
    return snap.docs.map((d) => d.data() as ComplaintCategoryConfig);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'complaintCategories');
    return [];
  }
}

export async function saveComplaintCategoryInFirestore(
  category: ComplaintCategoryConfig
): Promise<boolean> {
  try {
    await setDoc(
      doc(db, 'complaintCategories', category.id),
      stripUndefinedFields(category),
      { merge: true }
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `complaintCategories/${category.id}`);
    return false;
  }
}

export async function listComplaintEscalationPoliciesFromFirestore(
  maxResults = 25
): Promise<ComplaintEscalationPolicy[]> {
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
  try {
    await setDoc(
      doc(db, 'complaintEscalationPolicies', policy.id),
      stripUndefinedFields(policy),
      { merge: true }
    );
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `complaintEscalationPolicies/${policy.id}`
    );
    return false;
  }
}

export async function listPatientFeedbackFromFirestore(
  maxResults = 250
): Promise<PatientFeedbackRecord[]> {
  try {
    const q = query(
      collection(db, 'patientFeedback'),
      orderBy('createdAt', 'desc'),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PatientFeedbackRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientFeedback');
    return [];
  }
}

export async function savePatientFeedbackInFirestore(
  feedback: PatientFeedbackRecord,
  isUpdate: boolean = false
): Promise<boolean> {
  try {
    await setDoc(doc(db, 'patientFeedback', feedback.id), stripUndefinedFields(feedback), {
      merge: isUpdate,
    });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      isUpdate ? OperationType.UPDATE : OperationType.CREATE,
      `patientFeedback/${feedback.id}`
    );
    return false;
  }
}

export async function listPatientComplaintsFromFirestore(
  maxResults = 250
): Promise<PatientComplaintRecord[]> {
  try {
    const q = query(
      collection(db, 'patientComplaints'),
      orderBy('createdAt', 'desc'),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PatientComplaintRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'patientComplaints');
    return [];
  }
}

export async function createPatientComplaintInFirestore(
  complaint: PatientComplaintRecord
): Promise<boolean> {
  try {
    // Database-level privacy: never store internal staff notes inside patient-readable document
    const sanitizedDoc: PatientComplaintRecord = {
      ...complaint,
      internalNotes: [],
    };
    await setDoc(doc(db, 'patientComplaints', complaint.id), stripUndefinedFields(sanitizedDoc));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `patientComplaints/${complaint.id}`);
    return false;
  }
}

export async function updatePatientComplaintInFirestore(
  complaintId: string,
  updates: Partial<PatientComplaintRecord>
): Promise<boolean> {
  try {
    // Never write internalNotes onto the patient-readable patientComplaints document
    const { internalNotes: _ignoredInternalNotes, ...safeUpdates } = updates;
    await updateDoc(doc(db, 'patientComplaints', complaintId), stripUndefinedFields(safeUpdates));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `patientComplaints/${complaintId}`);
    return false;
  }
}

export async function listComplaintInternalNotesFromFirestore(
  role: StaffRole | undefined,
  maxResults = 300
): Promise<ComplaintInternalNoteRecord[]> {
  if (!role || role === 'Accountant') {
    return [];
  }
  try {
    const q = query(
      collection(db, 'complaintInternalNotes'),
      orderBy('createdAt', 'asc'),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ComplaintInternalNoteRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'complaintInternalNotes');
    return [];
  }
}

export async function createComplaintInternalNoteInFirestore(
  note: ComplaintInternalNoteRecord
): Promise<boolean> {
  try {
    await setDoc(doc(db, 'complaintInternalNotes', note.id), stripUndefinedFields(note));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `complaintInternalNotes/${note.id}`);
    return false;
  }
}

// --- Phase 43: Medical Certificates & Verification Firestore Helpers ---

export async function listCertificateTemplatesFromFirestore(
  maxResults = 50
): Promise<CertificateTemplateConfig[]> {
  try {
    const q = query(
      collection(db, 'certificateTemplates'),
      orderBy('certificateType', 'asc'),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CertificateTemplateConfig);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'certificateTemplates');
    return [];
  }
}

export async function saveCertificateTemplateInFirestore(
  template: CertificateTemplateConfig,
  isUpdate: boolean = false
): Promise<boolean> {
  try {
    await setDoc(
      doc(db, 'certificateTemplates', template.id),
      stripUndefinedFields(template),
      { merge: isUpdate }
    );
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      isUpdate ? OperationType.UPDATE : OperationType.CREATE,
      `certificateTemplates/${template.id}`
    );
    return false;
  }
}

export async function listMedicalCertificatesFromFirestore(
  role: StaffRole | undefined,
  maxResults = 250
): Promise<MedicalCertificateRecord[]> {
  if (!role || role === 'Pharmacist' || role === 'Accountant') {
    return [];
  }
  try {
    const q =
      role === 'Receptionist'
        ? query(
            collection(db, 'medicalCertificates'),
            where('status', 'in', ['Issued', 'Revoked']),
            orderBy('createdAt', 'desc'),
            limit(maxResults)
          )
        : query(
            collection(db, 'medicalCertificates'),
            orderBy('createdAt', 'desc'),
            limit(maxResults)
          );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as MedicalCertificateRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'medicalCertificates');
    return [];
  }
}

export async function createMedicalCertificateDraftInFirestore(
  certificate: MedicalCertificateRecord
): Promise<boolean> {
  try {
    await setDoc(
      doc(db, 'medicalCertificates', certificate.id),
      stripUndefinedFields(certificate)
    );
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `medicalCertificates/${certificate.id}`
    );
    return false;
  }
}

export async function updateMedicalCertificateInFirestore(
  certificateId: string,
  updates: Partial<MedicalCertificateRecord>
): Promise<boolean> {
  try {
    await updateDoc(
      doc(db, 'medicalCertificates', certificateId),
      stripUndefinedFields(updates)
    );
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `medicalCertificates/${certificateId}`
    );
    return false;
  }
}

export async function issueCertificateWithVerificationInFirestore(params: {
  certificate: MedicalCertificateRecord;
  verificationRecord: CertificateVerificationRecord;
  patientDocument: PatientDocumentRecord;
  documentAuditEvent: PatientDocumentAuditEvent;
}): Promise<boolean> {
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'patientDocuments', params.patientDocument.id),
      stripUndefinedFields(params.patientDocument)
    );
    batch.set(
      doc(db, 'patientDocumentEvents', params.documentAuditEvent.id),
      stripUndefinedFields(params.documentAuditEvent)
    );
    batch.set(
      doc(db, 'medicalCertificates', params.certificate.id),
      stripUndefinedFields(params.certificate),
      { merge: true }
    );
    batch.set(
      doc(db, 'certificateVerifications', params.verificationRecord.id),
      stripUndefinedFields(params.verificationRecord)
    );
    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `medicalCertificates/${params.certificate.id}`
    );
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
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'patientDocuments', params.patientDocument.id),
      stripUndefinedFields(params.patientDocument)
    );
    batch.set(
      doc(db, 'patientDocumentEvents', params.documentAuditEvent.id),
      stripUndefinedFields(params.documentAuditEvent)
    );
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
    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `medicalCertificates/${params.originalId}`
    );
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
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `medicalCertificates/${params.certificateId}`
    );
    return false;
  }
}

export async function getCertificateVerificationFromFirestore(
  certificateReference: string
): Promise<CertificateVerificationRecord | null> {
  const cleanRef = certificateReference.trim().toUpperCase();
  if (!cleanRef) return null;
  try {
    const snap = await getDoc(doc(db, 'certificateVerifications', cleanRef));
    if (!snap.exists()) return null;
    return snap.data() as CertificateVerificationRecord;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.GET,
      `certificateVerifications/${cleanRef}`
    );
    return null;
  }
}

// --- Phase 44: External Records & Clinical Reconciliation ---

export async function listExternalRecordsFromFirestore(params?: {
  branchId?: string;
  patientId?: string;
  maxResults?: number;
}): Promise<ExternalMedicalRecord[]> {
  if (isFirestoreConfiguredClientOnly()) {
    return [];
  }
  const maxResults = params?.maxResults || 200;
  try {
    const constraints: any[] = [orderBy('createdAt', 'desc'), limit(maxResults)];
    if (params?.patientId) {
      constraints.unshift(where('patientId', '==', params.patientId));
    } else if (params?.branchId) {
      constraints.unshift(where('branchId', '==', params.branchId));
    }
    const q = query(collection(db, 'externalMedicalRecords'), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ExternalMedicalRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'externalMedicalRecords');
    return [];
  }
}

export async function createExternalRecordInFirestore(
  record: ExternalMedicalRecord,
  auditEvent?: PatientDocumentAuditEvent
): Promise<boolean> {
  try {
    if (auditEvent) {
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'externalMedicalRecords', record.id),
        stripUndefinedFields(record)
      );
      batch.set(
        doc(db, 'patientDocumentEvents', auditEvent.id),
        stripUndefinedFields(auditEvent)
      );
      await batch.commit();
    } else {
      await setDoc(
        doc(db, 'externalMedicalRecords', record.id),
        stripUndefinedFields(record)
      );
    }
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `externalMedicalRecords/${record.id}`
    );
    return false;
  }
}

export async function updateExternalRecordInFirestore(
  recordId: string,
  updates: Partial<ExternalMedicalRecord>,
  auditEvent?: PatientDocumentAuditEvent
): Promise<boolean> {
  try {
    if (auditEvent) {
      const batch = writeBatch(db);
      batch.update(
        doc(db, 'externalMedicalRecords', recordId),
        stripUndefinedFields(updates)
      );
      batch.set(
        doc(db, 'patientDocumentEvents', auditEvent.id),
        stripUndefinedFields(auditEvent)
      );
      await batch.commit();
    } else {
      await updateDoc(
        doc(db, 'externalMedicalRecords', recordId),
        stripUndefinedFields(updates)
      );
    }
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `externalMedicalRecords/${recordId}`
    );
    return false;
  }
}






