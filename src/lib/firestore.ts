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
  DepartmentSetting,
  DoctorSetting,
  AppPreferences,
  AppNotification,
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
} from '../types/clinic';
import { handleFirestoreError, OperationType } from './errorHandling';
import { STAFF_ROLES, normalizeRolePermissions } from './permissions';
import { arrayUnion, where } from 'firebase/firestore';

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
      createdAt: data.createdAt || new Date().toISOString(),
      lastLogin: data.lastLogin || new Date().toISOString(),
      phone: data.phone || '',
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
}> {
  const { uid, linkedPatientDocId } = params;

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
        where('category', 'in', ['appointments', 'finance', 'patient_portal']),
        limit(50)
      )
    ).catch((err) => {
      handleFirestoreError(err, OperationType.LIST, 'notifications');
      return null;
    }),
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
} | null> {
  try {
    const snap = await getDoc(doc(db, 'clinicSettings', 'clinicalConfig'));
    if (!snap.exists()) return null;
    return snap.data() as { doctors?: DoctorSetting[]; departments?: DepartmentSetting[] };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'clinicSettings/clinicalConfig');
    return null;
  }
}

export async function saveClinicalConfigInFirestore(payload: {
  doctors: DoctorSetting[];
  departments: DepartmentSetting[];
  updatedBy: string;
}): Promise<boolean> {
  try {
    await setDoc(
      doc(db, 'clinicSettings', 'clinicalConfig'),
      {
        doctors: payload.doctors.map((d) => stripUndefinedFields(d)),
        departments: payload.departments.map((dep) => stripUndefinedFields(dep)),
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
