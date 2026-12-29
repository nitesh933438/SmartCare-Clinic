import { auth, db } from './firebase';
import {
  arrayUnion,
  collection,
  doc,
  DocumentData,
  getDoc,
  getDocs,
  limit,
  query,
  QueryConstraint,
  QueryDocumentSnapshot,
  runTransaction,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ALL_BACKUP_CATEGORIES,
  BackupPaginationTelemetry,
  IMMUTABLE_BACKUP_CATEGORIES,
  RestoreExecutionPlan,
  RestoreExecutionProgress,
  RestoreExecutionSummary,
} from './backupManager';
import {
  buildVaccinationStockDeduction,
  validateAndRecordAdministration,
} from './vaccinations';
import {
  buildAppointmentSlotId,
  buildDoctorDayScheduleId,
  buildQueueCounterId,
  parseTimeToMinutes,
} from './patientPortal';
import {
  isBranchScopedCollection,
  isValidFirestoreBranchId,
  planBranchScopedFirestoreBatches,
  resolveStaffAuthorizedBranchIds,
  StaffBranchQueryScope,
} from './branchIsolation';
import type {
  Appointment,
  AppPreferences,
  AuditLog,
  BackupCategory,
  BackupRecord,
  ClinicAutomationControlSettings,
  ClinicBranch,
  ClinicSettings,
  DepartmentSetting,
  DiagnosticOrder,
  DiagnosticTestPackage,
  DiagnosticTestCatalogItem,
  DoctorSetting,
  EmergencyCartInspectionRecord,
  EmergencyCartRecord,
  EmergencyCartSealEventRecord,
  EmergencyComplianceAuditRecord,
  EmergencyPostIncidentReviewRecord,
  EmergencyReplenishmentRequestRecord,
  EmergencyResponseEventRecord,
  EmergencyResponseTimelineEntry,
  Medicine,
  MedicineBatch,
  Patient,
  PatientAccount,
  PatientDocumentAuditEvent,
  PatientDocumentRecord,
  RoleModulePermissions,
  RolePermissionsMatrix,
  StaffRole,
  UserProfile,
  VaccinationRecord,
  VisitClosureRecord,
} from '../types/clinic';

export const CLINIC_ID = 'smartcare_clinic_primary';
export const PRIMARY_ADMIN_EMAIL = 'nitesh933438@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function stripUndefinedFields<T>(obj: T): T {
  if (obj === null || obj === undefined || typeof obj !== 'object') {
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map((item) => stripUndefinedFields(item)) as unknown as T;
  }
  const clone: Record<string, unknown> = {};
  for (const key of Object.keys(obj as Record<string, unknown>)) {
    const val = (obj as Record<string, unknown>)[key];
    if (val !== undefined) {
      clone[key] = typeof val === 'object' && val !== null ? stripUndefinedFields(val) : val;
    }
  }
  return clone as T;
}

export function sanitizePublicRequestedRole(
  role?: string | null
): 'Receptionist' | 'Doctor' | 'Pharmacist' {
  if (role === 'Doctor' || role === 'Pharmacist' || role === 'Receptionist') {
    return role;
  }
  return 'Receptionist';
}

function assertDbReady(path: string, op: OperationType) {
  if (!db) {
    handleFirestoreError(new Error('Firestore client is not initialized.'), op, path);
  }
}

function resolveDocId(record: any, fallbackPrefix = 'rec'): string {
  const raw =
    record?.id ||
    record?.uid ||
    record?.patientUid ||
    record?.reference ||
    record?.certificateReference ||
    record?.branchId;
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw.trim();
  }
  return `${fallbackPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

let activeFirestoreBranchScope: StaffBranchQueryScope | null = null;

/**
 * Sets the active staff branch authorization scope used by branch-scoped
 * Firestore collection readers (fetchBoundedCollection / makeListReader).
 * Pass null/undefined on sign-out or non-staff sessions to fail closed.
 */
export function setActiveFirestoreBranchScope(
  actor:
    | { role?: StaffRole | string; branchId?: string | null; branchIds?: string[] | null }
    | null
    | undefined
): StaffBranchQueryScope {
  if (!actor) {
    activeFirestoreBranchScope = null;
    return { mode: 'none', branchIds: [] };
  }
  activeFirestoreBranchScope = resolveStaffAuthorizedBranchIds(actor);
  return activeFirestoreBranchScope;
}

export function getActiveFirestoreBranchScope(): StaffBranchQueryScope | null {
  return activeFirestoreBranchScope;
}

/**
 * Executes a branch-scoped Firestore collection query respecting Admin global access,
 * single-branch `==`, multi-branch `in` (chunked at 30), and fail-closed `none`.
 */
export async function fetchBranchScopedCollection<T = any>(
  collectionName: string,
  maxResults: number = 250,
  constraints: QueryConstraint[] = [],
  options?: {
    scope?: StaffBranchQueryScope | null;
    requestedBranchId?: string | null;
  }
): Promise<T[]> {
  assertDbReady(collectionName, OperationType.LIST);
  const boundedLimit = Math.max(1, Math.min(Number(maxResults) || 250, 1000));
  const scope = options?.scope !== undefined ? options.scope : activeFirestoreBranchScope;
  const batches = planBranchScopedFirestoreBatches(
    collectionName,
    scope,
    options?.requestedBranchId
  );

  // Fail closed: never issue an unrestricted query on a branch-scoped collection without authorization.
  if (!batches) {
    return [];
  }

  try {
    if (batches.length === 1) {
      const batch = batches[0];
      const branchConstraint =
        batch.kind === 'eq'
          ? [where(batch.field, '==', batch.value)]
          : batch.kind === 'in'
            ? [where(batch.field, 'in', batch.values)]
            : [];
      const q = query(
        collection(db, collectionName),
        ...branchConstraint,
        ...constraints,
        limit(boundedLimit)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as T);
    }

    const snaps = await Promise.all(
      batches.map((batch) => {
        const branchConstraint =
          batch.kind === 'eq'
            ? [where(batch.field, '==', batch.value)]
            : batch.kind === 'in'
              ? [where(batch.field, 'in', batch.values)]
              : [];
        return getDocs(
          query(
            collection(db, collectionName),
            ...branchConstraint,
            ...constraints,
            limit(boundedLimit)
          )
        );
      })
    );

    const dedup = new Map<string, T>();
    for (const snap of snaps) {
      for (const d of snap.docs) {
        if (!dedup.has(d.id)) {
          dedup.set(d.id, d.data() as T);
          if (dedup.size >= boundedLimit) {
            return Array.from(dedup.values());
          }
        }
      }
    }
    return Array.from(dedup.values());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, collectionName);
  }
}

async function fetchBoundedCollection<T = any>(
  collectionName: string,
  maxResults: number = 250,
  constraints: QueryConstraint[] = [],
  requestedBranchId?: string | null
): Promise<T[]> {
  if (isBranchScopedCollection(collectionName)) {
    return fetchBranchScopedCollection<T>(collectionName, maxResults, constraints, {
      requestedBranchId,
    });
  }
  assertDbReady(collectionName, OperationType.LIST);
  const boundedLimit = Math.max(1, Math.min(Number(maxResults) || 250, 1000));
  try {
    const q = query(collection(db, collectionName), ...constraints, limit(boundedLimit));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as T);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, collectionName);
  }
}

async function readSingleDoc<T = any>(collectionName: string, docId: string): Promise<T | null> {
  const path = `${collectionName}/${docId}`;
  assertDbReady(path, OperationType.GET);
  try {
    const snap = await getDoc(doc(db, collectionName, docId));
    if (!snap.exists()) return null;
    return snap.data() as T;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

async function writeSingleDoc(
  collectionName: string,
  docId: string,
  payload: any,
  op: OperationType = OperationType.WRITE,
  merge: boolean = true
): Promise<boolean> {
  const path = `${collectionName}/${docId}`;
  assertDbReady(path, op);
  try {
    const clean = stripUndefinedFields(payload);
    if (merge) {
      await setDoc(doc(db, collectionName, docId), clean, { merge: true });
    } else {
      await setDoc(doc(db, collectionName, docId), clean);
    }
    return true;
  } catch (err) {
    handleFirestoreError(err, op, path);
  }
}

async function patchSingleDoc(
  collectionName: string,
  docId: string,
  updates: Record<string, any>
): Promise<boolean> {
  const path = `${collectionName}/${docId}`;
  assertDbReady(path, OperationType.UPDATE);
  try {
    await updateDoc(doc(db, collectionName, docId), stripUndefinedFields(updates));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

interface AtomicWriteEntry {
  collection: string;
  id: string;
  data: any;
  mode: 'createOnly' | 'set' | 'merge' | 'update';
}

async function executeAtomicTransaction(
  pathLabel: string,
  entries: AtomicWriteEntry[]
): Promise<boolean> {
  assertDbReady(pathLabel, OperationType.WRITE);
  try {
    await runTransaction(db, async (tx) => {
      const refs = entries.map((e) => ({
        entry: e,
        ref: doc(db, e.collection, e.id),
      }));
      const createChecks = refs.filter((r) => r.entry.mode === 'createOnly');
      for (const item of createChecks) {
        const snap = await tx.get(item.ref);
        if (snap.exists()) {
          throw new Error(
            `Duplicate record conflict: ${item.entry.collection}/${item.entry.id} already exists.`
          );
        }
      }
      for (const { entry, ref } of refs) {
        const clean = stripUndefinedFields(entry.data);
        if (entry.mode === 'update') {
          tx.update(ref, clean);
        } else if (entry.mode === 'merge') {
          tx.set(ref, clean, { merge: true });
        } else {
          tx.set(ref, clean);
        }
      }
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, pathLabel);
  }
}

function makeListReader<T = any>(collectionName: string, defaultLimit = 250) {
  return async (arg1?: any, arg2?: any, arg3?: any, ..._extra: unknown[]): Promise<T[]> => {
    let lim = defaultLimit;
    let requestedBranchId: string | null = null;
    const constraints: QueryConstraint[] = [];
    if (typeof arg1 === 'number') lim = arg1;
    else if (typeof arg2 === 'number') lim = arg2;
    else if (typeof arg3 === 'number') lim = arg3;
    if (arg1 && typeof arg1 === 'object') {
      lim = Number(arg1.maxResults || arg1.maxRecords || arg1.limit || defaultLimit);
      if (isValidFirestoreBranchId(arg1.branchId)) {
        requestedBranchId = arg1.branchId.trim();
        if (!isBranchScopedCollection(collectionName)) {
          constraints.push(where('branchId', '==', requestedBranchId));
        }
      }
    }
    return fetchBoundedCollection<T>(collectionName, lim, constraints, requestedBranchId);
  };
}

function makeRecordSaver(collectionName: string, merge = true) {
  return async (recordOrId: any, maybeUpdates?: any): Promise<boolean> => {
    if (typeof recordOrId === 'string' && maybeUpdates && typeof maybeUpdates === 'object') {
      if ('id' in maybeUpdates || 'uid' in maybeUpdates) {
        return writeSingleDoc(collectionName, recordOrId, maybeUpdates, OperationType.WRITE, merge);
      }
      return patchSingleDoc(collectionName, recordOrId, maybeUpdates);
    }
    const id = resolveDocId(recordOrId);
    return writeSingleDoc(collectionName, id, recordOrId, OperationType.WRITE, merge);
  };
}

// =============================================================================
// AUTHENTICATION, STAFF GOVERNANCE & AUDIT LOGS
// =============================================================================

export async function getStaffProfile(uid: string): Promise<UserProfile | null> {
  if (!uid) return null;
  return readSingleDoc<UserProfile>('users', uid);
}

export function isVerifiedPrimaryAdminUser(
  fbUser: { email?: string | null; emailVerified?: boolean } | null | undefined
): boolean {
  const email = (fbUser?.email || '').trim().toLowerCase();
  return email === PRIMARY_ADMIN_EMAIL.toLowerCase() && Boolean(fbUser?.emailVerified);
}

export async function syncUserProfileOnLogin(
  fbUser: any,
  requestedRole?: string
): Promise<UserProfile> {
  const uid = fbUser?.uid || '';
  if (!uid) {
    handleFirestoreError(new Error('Missing authenticated user UID.'), OperationType.WRITE, 'users');
  }
  const path = `users/${uid}`;
  assertDbReady(path, OperationType.WRITE);

  const email = (fbUser?.email || '').trim().toLowerCase();
  const isPrimaryAdmin = isVerifiedPrimaryAdminUser(fbUser);
  const nowIso = new Date().toISOString();

  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      const updates: Record<string, any> = { lastLogin: nowIso };
      if (isPrimaryAdmin && (existing.role !== 'Admin' || existing.status !== 'active')) {
        updates.role = 'Admin';
        updates.status = 'active';
      }
      await setDoc(ref, updates, { merge: true });
      return { ...existing, ...updates } as UserProfile;
    }

    const safeRole = isPrimaryAdmin ? 'Admin' : sanitizePublicRequestedRole(requestedRole);
    const newProfile: UserProfile = {
      uid,
      name: fbUser?.displayName || email.split('@')[0] || 'Clinic Staff',
      email,
      ...(fbUser?.photoURL ? { photoURL: fbUser.photoURL } : {}),
      role: safeRole,
      status: isPrimaryAdmin ? 'active' : 'pending',
      department: isPrimaryAdmin ? 'Administration' : 'Pending Verification',
      clinicId: CLINIC_ID,
      branchId: 'branch-main',
      branchIds: ['branch-main'],
      createdAt: nowIso,
      lastLogin: nowIso,
    };
    await setDoc(ref, stripUndefinedFields(newProfile), { merge: true });
    return newProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function getPatientAccountFromFirestore(uid: string): Promise<PatientAccount | null> {
  if (!uid) return null;
  return readSingleDoc<PatientAccount>('patientAccounts', uid);
}

export async function syncPatientAccountOnLogin(
  fbUser: any,
  displayNameOverride?: string
): Promise<PatientAccount> {
  const uid = fbUser?.uid || '';
  if (!uid) {
    handleFirestoreError(
      new Error('Missing authenticated patient UID.'),
      OperationType.WRITE,
      'patientAccounts'
    );
  }
  const path = `patientAccounts/${uid}`;
  assertDbReady(path, OperationType.WRITE);

  const email = (fbUser?.email || '').trim().toLowerCase();
  const nowIso = new Date().toISOString();

  try {
    const ref = doc(db, 'patientAccounts', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existing = snap.data() as PatientAccount;
      // Suspended/rejected patient accounts are intentionally blocked from updating
      // their own patientAccounts doc by Firestore rules; return the authoritative
      // record without attempting a doomed lastLogin write so the gate UI renders cleanly.
      if (existing.status === 'suspended' || existing.status === 'rejected') {
        return existing;
      }
      const updates: Record<string, any> = { lastLogin: nowIso };
      if (displayNameOverride && !existing.name) {
        updates.name = displayNameOverride;
      }
      try {
        await setDoc(ref, updates, { merge: true });
        return { ...existing, ...updates } as PatientAccount;
      } catch (writeErr: any) {
        const code = String(writeErr?.code || '').toLowerCase();
        const msg = String(writeErr?.message || '').toLowerCase();
        if (code.includes('permission-denied') || msg.includes('missing or insufficient permissions')) {
          const latestSnap = await getDoc(ref).catch(() => null);
          if (latestSnap?.exists()) {
            const latest = latestSnap.data() as PatientAccount;
            if (latest.status === 'suspended' || latest.status === 'rejected') {
              return latest;
            }
          }
        }
        throw writeErr;
      }
    }

    const newAcct: PatientAccount = {
      uid,
      email,
      name: displayNameOverride || fbUser?.displayName || email.split('@')[0] || 'Patient',
      status: 'pending',
      createdAt: nowIso,
      lastLogin: nowIso,
    } as PatientAccount;
    await setDoc(ref, stripUndefinedFields(newAcct), { merge: true });
    return newAcct;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function appendAuditLogInFirestore(log: AuditLog): Promise<boolean> {
  const id = resolveDocId(log, 'aud');
  return writeSingleDoc('auditLogs', id, { ...log, id }, OperationType.CREATE, false);
}

export const listAuditLogsFromFirestore = makeListReader<AuditLog>('auditLogs', 250);
export const appendBackupHistoryInFirestore = async (record: BackupRecord): Promise<boolean> => {
  const id = resolveDocId(record, 'bkp');
  return writeSingleDoc('backupHistory', id, { ...record, id }, OperationType.CREATE, false);
};
export const listBackupHistoryFromFirestore = makeListReader<BackupRecord>('backupHistory', 100);
export const appendReportExportAuditInFirestore = async (record: any): Promise<boolean> => {
  const id = resolveDocId(record, 'rexp');
  return writeSingleDoc('reportExports', id, { ...record, id }, OperationType.CREATE, false);
};

export const listAllStaff = makeListReader<UserProfile>('users', 100);
export const listStaffMembersFromFirestore = makeListReader<any>('staff', 100);
export const saveStaffMemberInFirestore = makeRecordSaver('staff', true);
export const listStaffInvitationsFromFirestore = makeListReader<any>('staffInvitations', 100);
export const saveStaffInvitationInFirestore = makeRecordSaver('staffInvitations', true);

export async function updateStaffRoleAndStatus(
  uid: string,
  role: StaffRole,
  status: string
): Promise<boolean> {
  return patchSingleDoc('users', uid, { role, status, updatedAt: new Date().toISOString() });
}

export async function updateStaffBranchAssignment(
  uid: string,
  branchId: string,
  branchIds: string[]
): Promise<boolean> {
  return patchSingleDoc('users', uid, { branchId, branchIds, updatedAt: new Date().toISOString() });
}

export async function updateStaffLabAuthorization(
  uid: string,
  labAuthorized: boolean
): Promise<boolean> {
  return patchSingleDoc('users', uid, { labAuthorized, updatedAt: new Date().toISOString() });
}

export async function updateStaffAuditorAuthorization(
  uid: string,
  clinicalAuditorAuthorized: boolean,
  auditScopeBranchIds?: string[]
): Promise<boolean> {
  return patchSingleDoc('users', uid, {
    clinicalAuditorAuthorized,
    ...(auditScopeBranchIds !== undefined ? { auditScopeBranchIds } : {}),
    updatedAt: new Date().toISOString(),
  });
}

export async function updateStaffItAuthorization(uid: string, itAuthorized: boolean): Promise<boolean> {
  return patchSingleDoc('users', uid, { itAuthorized, updatedAt: new Date().toISOString() });
}

export async function updateStaffPrivacyAuthorization(
  uid: string,
  privacyAuthorized: boolean
): Promise<boolean> {
  return patchSingleDoc('users', uid, { privacyAuthorized, updatedAt: new Date().toISOString() });
}

export async function updateStaffSafetyOfficerAuthorization(
  uid: string,
  safetyOfficerAuthorized: boolean
): Promise<boolean> {
  return patchSingleDoc('users', uid, {
    safetyOfficerAuthorized,
    updatedAt: new Date().toISOString(),
  });
}

export async function updateStaffOccupationalHealthAuthorization(
  uid: string,
  occupationalHealthAuthorized: boolean
): Promise<boolean> {
  return patchSingleDoc('users', uid, {
    occupationalHealthAuthorized,
    updatedAt: new Date().toISOString(),
  });
}

// =============================================================================
// CLINIC SETTINGS, PREFERENCES, PERMISSIONS & NOTIFICATIONS
// =============================================================================

export async function loadClinicSettingsFromFirestore(): Promise<ClinicSettings | null> {
  return readSingleDoc<ClinicSettings>('clinicSettings', 'general');
}

export async function saveClinicSettingsInFirestore(payload: Partial<ClinicSettings>): Promise<boolean> {
  return writeSingleDoc(
    'clinicSettings',
    'general',
    { ...payload, id: 'general', updatedAt: new Date().toISOString() },
    OperationType.WRITE,
    true
  );
}

export async function loadClinicalConfigFromFirestore(): Promise<{
  departments?: DepartmentSetting[];
  doctors?: DoctorSetting[];
  branches?: ClinicBranch[];
  updatedAt?: string;
  updatedBy?: string;
} | null> {
  return readSingleDoc('clinicSettings', 'clinicalConfig');
}

export async function saveClinicalConfigInFirestore(payload: {
  departments?: DepartmentSetting[];
  doctors?: DoctorSetting[];
  branches?: ClinicBranch[];
  updatedBy?: string;
}): Promise<boolean> {
  return writeSingleDoc(
    'clinicSettings',
    'clinicalConfig',
    { ...payload, id: 'clinicalConfig', updatedAt: new Date().toISOString() },
    OperationType.WRITE,
    true
  );
}

export async function loadClinicDefaultPreferencesFromFirestore(): Promise<AppPreferences | null> {
  return readSingleDoc<AppPreferences>('clinicSettings', 'preferences');
}

export async function saveClinicDefaultPreferencesInFirestore(
  prefs: AppPreferences,
  updatedBy?: string
): Promise<boolean> {
  return writeSingleDoc(
    'clinicSettings',
    'preferences',
    { ...prefs, id: 'preferences', ...(updatedBy ? { updatedBy } : {}), updatedAt: new Date().toISOString() },
    OperationType.WRITE,
    true
  );
}

export async function loadAutomationControlSettingsFromFirestore(): Promise<ClinicAutomationControlSettings | null> {
  return readSingleDoc<ClinicAutomationControlSettings>('clinicSettings', 'automation');
}

export async function saveAutomationControlSettingsInFirestore(
  payload: ClinicAutomationControlSettings
): Promise<boolean> {
  return writeSingleDoc(
    'clinicSettings',
    'automation',
    { ...payload, id: 'automation', updatedAt: new Date().toISOString() },
    OperationType.WRITE,
    true
  );
}

export async function loadUserPreferencesFromFirestore(uid: string): Promise<AppPreferences | null> {
  if (!uid) return null;
  return readSingleDoc<AppPreferences>('userPreferences', uid);
}

export async function saveUserPreferencesInFirestore(
  uid: string,
  prefs: AppPreferences
): Promise<boolean> {
  return writeSingleDoc(
    'userPreferences',
    uid,
    { ...prefs, uid, updatedAt: new Date().toISOString() },
    OperationType.WRITE,
    true
  );
}

export async function loadRolePermissionsFromFirestore(): Promise<Partial<RolePermissionsMatrix> | null> {
  const docs = await fetchBoundedCollection<{ id?: string; role?: StaffRole } & Partial<RoleModulePermissions>>(
    'rolePermissions',
    20
  );
  if (docs.length === 0) return null;
  const matrix: Partial<RolePermissionsMatrix> = {};
  for (const d of docs) {
    const r = (d.role || d.id) as StaffRole | undefined;
    if (r === 'Admin' || r === 'Doctor' || r === 'Receptionist' || r === 'Pharmacist' || r === 'Accountant') {
      const { id: _id, role: _role, updatedAt: _u, updatedBy: _b, ...modules } = d as any;
      matrix[r] = modules;
    }
  }
  return Object.keys(matrix).length > 0 ? matrix : null;
}

export async function saveRolePermissionsInFirestore(
  role: StaffRole,
  permissions: RoleModulePermissions,
  updatedBy: string
): Promise<boolean> {
  return writeSingleDoc(
    'rolePermissions',
    role,
    {
      id: role,
      role,
      ...permissions,
      updatedBy,
      updatedAt: new Date().toISOString(),
    },
    OperationType.WRITE,
    true
  );
}

export async function createNotificationInFirestore(notif: any): Promise<boolean> {
  const id = resolveDocId(notif, 'notif');
  return writeSingleDoc('notifications', id, { ...notif, id }, OperationType.CREATE, true);
}

export async function listNotificationsFromFirestore(
  uid: string,
  role?: string,
  maxResults: number = 150
): Promise<any[]> {
  assertDbReady('notifications', OperationType.LIST);
  const all = await fetchBoundedCollection<any>('notifications', maxResults);
  return all.filter((n) => {
    if (n.recipientUid && n.recipientUid === uid) return true;
    if (role && Array.isArray(n.recipientRoles) && n.recipientRoles.includes(role)) return true;
    return !n.recipientUid && (!n.recipientRoles || n.recipientRoles.length === 0);
  });
}

export async function markNotificationReadInFirestore(
  notificationId: string,
  uid: string
): Promise<boolean> {
  const path = `notifications/${notificationId}`;
  assertDbReady(path, OperationType.UPDATE);
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      readByUids: arrayUnion(uid),
      read: true,
      readAt: new Date().toISOString(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// =============================================================================
// PATIENT PORTAL ACCOUNTS, LINKING, APPOINTMENTS & SCOPED WORKSPACE
// =============================================================================

export const listPatientAccountsFromFirestore = makeListReader<PatientAccount>('patientAccounts', 100);
export const listAllPatientLinkRequestsFromFirestore = makeListReader<any>('patientLinkRequests', 100);

export async function listMyPatientLinkRequestsFromFirestore(uid: string): Promise<any[]> {
  return fetchBoundedCollection('patientLinkRequests', 50, [where('uid', '==', uid)]);
}

export async function submitPatientLinkRequestInFirestore(req: any): Promise<boolean> {
  const id = resolveDocId(req, 'plr');
  const normalized = {
    ...req,
    id,
    uid: req.uid || req.patientUid,
    patientUid: req.patientUid || req.uid,
  };
  return writeSingleDoc('patientLinkRequests', id, normalized, OperationType.CREATE, false);
}

export async function approvePatientLinkInFirestore(params: {
  requestId: string;
  patientUid: string;
  patientDoc: Patient;
  reviewerUid: string;
  reviewerName: string;
  reviewNotes?: string;
}): Promise<boolean> {
  const nowIso = new Date().toISOString();
  const pathLabel = `patientLinkRequests/${params.requestId}`;
  assertDbReady(pathLabel, OperationType.WRITE);
  try {
    await runTransaction(db, async (tx) => {
      const reqRef = doc(db, 'patientLinkRequests', params.requestId);
      const lockRef = doc(db, 'patientLinkLocks', params.patientDoc.id);
      const acctRef = doc(db, 'patientAccounts', params.patientUid);
      const patRef = doc(db, 'patients', params.patientDoc.id);

      const lockSnap = await tx.get(lockRef);
      if (lockSnap.exists()) {
        const lockData = lockSnap.data();
        if (lockData?.linkedUid && lockData.linkedUid !== params.patientUid) {
          throw new Error('Patient record is already linked to another active portal account.');
        }
      }

      tx.update(reqRef, {
        status: 'Approved',
        reviewedByUid: params.reviewerUid,
        reviewedByName: params.reviewerName,
        reviewedAt: nowIso,
        ...(params.reviewNotes ? { reviewNotes: params.reviewNotes } : {}),
        linkedPatientDocId: params.patientDoc.id,
        linkedPatientId: params.patientDoc.patientId,
      });

      tx.set(
        lockRef,
        stripUndefinedFields({
          id: params.patientDoc.id,
          patientDocId: params.patientDoc.id,
          patientId: params.patientDoc.patientId,
          linkedUid: params.patientUid,
          linkedAt: nowIso,
          linkedByUid: params.reviewerUid,
        }),
        { merge: true }
      );

      tx.set(
        acctRef,
        stripUndefinedFields({
          uid: params.patientUid,
          status: 'active',
          linkedPatientDocId: params.patientDoc.id,
          linkedPatientId: params.patientDoc.patientId,
          linkedAt: nowIso,
          reviewedByUid: params.reviewerUid,
          reviewedByName: params.reviewerName,
          updatedAt: nowIso,
        }),
        { merge: true }
      );

      tx.update(patRef, {
        portalUid: params.patientUid,
        portalLinkedAt: nowIso,
      });
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, pathLabel);
  }
}

export async function rejectPatientLinkInFirestore(params: {
  requestId: string;
  patientUid: string;
  reviewerUid: string;
  reviewerName: string;
  reason?: string;
}): Promise<boolean> {
  const nowIso = new Date().toISOString();
  return executeAtomicTransaction(`patientLinkRequests/${params.requestId}`, [
    {
      collection: 'patientLinkRequests',
      id: params.requestId,
      mode: 'update',
      data: {
        status: 'Rejected',
        reviewedByUid: params.reviewerUid,
        reviewedByName: params.reviewerName,
        reviewedAt: nowIso,
        ...(params.reason ? { rejectionReason: params.reason } : {}),
      },
    },
    {
      collection: 'patientAccounts',
      id: params.patientUid,
      mode: 'merge',
      data: {
        uid: params.patientUid,
        status: 'rejected',
        rejectionReason: params.reason || 'Verification rejected by clinic staff.',
        updatedAt: nowIso,
      },
    },
  ]);
}

export async function updatePatientPortalAccessStatusInFirestore(params: {
  patientUid: string;
  linkedPatientDocId?: string;
  status: string;
  reviewerUid: string;
  reviewerName: string;
  reason?: string;
}): Promise<boolean> {
  const nowIso = new Date().toISOString();
  const writes: AtomicWriteEntry[] = [
    {
      collection: 'patientAccounts',
      id: params.patientUid,
      mode: 'merge',
      data: {
        uid: params.patientUid,
        status: params.status,
        reviewedByUid: params.reviewerUid,
        reviewedByName: params.reviewerName,
        ...(params.reason ? { statusReason: params.reason } : {}),
        updatedAt: nowIso,
      },
    },
  ];
  if (params.linkedPatientDocId && params.status === 'suspended') {
    writes.push({
      collection: 'patients',
      id: params.linkedPatientDocId,
      mode: 'update',
      data: { portalStatus: params.status, updatedAt: nowIso },
    });
  }
  return executeAtomicTransaction(`patientAccounts/${params.patientUid}`, writes);
}

export async function updateOwnPatientContactInFirestore(
  patientDocId: string,
  updates: Record<string, any>
): Promise<boolean> {
  return patchSingleDoc('patients', patientDocId, {
    ...updates,
    updatedAt: new Date().toISOString(),
  });
}

export async function createPatientSlotAndAppointmentInFirestore(params: {
  appointment: Appointment;
  slotId?: string;
  doctorId?: string;
  startMinutes?: number;
  endMinutes?: number;
}): Promise<boolean> {
  const apt = params.appointment;
  const pathLabel = `appointments/${apt.id}`;
  assertDbReady(pathLabel, OperationType.WRITE);

  const slotId = params.slotId || buildAppointmentSlotId(apt.doctorName, apt.date, apt.time);
  const doctorId = params.doctorId || apt.doctorId || apt.doctorName;
  const scheduleId = buildDoctorDayScheduleId(doctorId, apt.date);
  const counterId = buildQueueCounterId(doctorId, apt.date);
  const startMins = params.startMinutes ?? parseTimeToMinutes(apt.time) ?? 540;
  const endMins = params.endMinutes ?? startMins + (apt.durationMinutes || 15);
  const interval = { startMinutes: startMins, endMinutes: endMins };
  const nowIso = new Date().toISOString();

  try {
    await runTransaction(db, async (tx) => {
      const slotRef = doc(db, 'appointmentSlots', slotId);
      const scheduleRef = doc(db, 'doctorDaySchedules', scheduleId);
      const counterRef = doc(db, 'queueCounters', counterId);
      const aptRef = doc(db, 'appointments', apt.id);

      const [slotSnap, schedSnap, counterSnap] = await Promise.all([
        tx.get(slotRef),
        tx.get(scheduleRef),
        tx.get(counterRef),
      ]);

      if (slotSnap.exists() && slotSnap.data()?.status === 'Booked') {
        throw new Error(`Slot ${apt.time} on ${apt.date} is already booked.`);
      }

      const prevIntervals: any[] = schedSnap.exists()
        ? Array.isArray(schedSnap.data()?.bookedIntervals)
          ? schedSnap.data()!.bookedIntervals
          : []
        : [];
      const currentSeq = counterSnap.exists() ? Number(counterSnap.data()?.nextSequence || 1) : 1;

      tx.set(slotRef, {
        id: slotId,
        doctorId,
        doctorName: apt.doctorName,
        date: apt.date,
        time: apt.time,
        status: 'Booked',
        ...(apt.patientUid ? { bookedByUid: apt.patientUid } : {}),
        appointmentId: apt.id,
        updatedAt: nowIso,
      });

      tx.set(counterRef, {
        id: counterId,
        doctorId,
        doctorName: apt.doctorName,
        date: apt.date,
        nextSequence: currentSeq + 1,
        lastAppointmentId: apt.id,
        updatedAt: nowIso,
      });

      tx.set(scheduleRef, {
        id: scheduleId,
        doctorId,
        doctorName: apt.doctorName,
        date: apt.date,
        bookedIntervals: [
          ...prevIntervals,
          {
            appointmentId: apt.id,
            startMinutes: interval.startMinutes,
            endMinutes: interval.endMinutes,
            time: apt.time,
            status: 'Booked',
          },
        ],
        lastAppointmentId: apt.id,
        updatedAt: nowIso,
      });

      tx.set(
        aptRef,
        stripUndefinedFields({
          ...apt,
          tokenNumber: currentSeq,
        })
      );
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, pathLabel);
  }
}

export async function syncSlotLockFromStaffAppointment(params: {
  appointment: Appointment;
  slotStatus: 'Booked' | 'Cancelled';
}): Promise<boolean> {
  const apt = params.appointment;
  const slotId = buildAppointmentSlotId(apt.doctorName, apt.date, apt.time);
  const nowIso = new Date().toISOString();
  return executeAtomicTransaction(`appointmentSlots/${slotId}`, [
    {
      collection: 'appointments',
      id: apt.id,
      mode: 'merge',
      data: apt,
    },
    {
      collection: 'appointmentSlots',
      id: slotId,
      mode: 'merge',
      data: {
        id: slotId,
        doctorId: apt.doctorId || apt.doctorName,
        doctorName: apt.doctorName,
        date: apt.date,
        time: apt.time,
        status: params.slotStatus,
        appointmentId: params.slotStatus === 'Booked' ? apt.id : '',
        updatedAt: nowIso,
      },
    },
  ]);
}

export async function requestAppointmentCancellationInFirestore(
  appointmentId: string,
  reason: string
): Promise<boolean> {
  return patchSingleDoc('appointments', appointmentId, {
    cancellationRequested: true,
    cancellationReason: reason,
    cancellationRequestedAt: new Date().toISOString(),
  });
}

export async function confirmPortalAppointmentInFirestore(params: {
  appointmentId: string;
  confirmationStatus: string;
  confirmedAt: string;
  confirmedByUid: string;
  confirmedByName: string;
}): Promise<boolean> {
  return patchSingleDoc('appointments', params.appointmentId, {
    confirmationStatus: params.confirmationStatus,
    confirmedAt: params.confirmedAt,
    confirmedByUid: params.confirmedByUid,
    confirmedByName: params.confirmedByName,
  });
}

export async function requestAppointmentRescheduleInFirestore(params: {
  appointmentId: string;
  rescheduleRequest: any;
}): Promise<boolean> {
  return patchSingleDoc('appointments', params.appointmentId, {
    rescheduleRequest: params.rescheduleRequest,
  });
}

export async function submitPatientCorrectionRequestInFirestore(req: any): Promise<boolean> {
  const id = resolveDocId(req, 'pcr');
  const normalized = { ...req, id, uid: req.uid || req.patientUid };
  return writeSingleDoc('patientCorrectionRequests', id, normalized, OperationType.CREATE, false);
}

export const listAllCorrectionRequestsFromFirestore = makeListReader<any>(
  'patientCorrectionRequests',
  100
);

export async function reviewCorrectionRequestInFirestore(params: {
  requestId: string;
  decision: 'Approved' | 'Rejected' | string;
  reviewerName: string;
  reviewNotes?: string;
  patientDocId?: string;
  patientUpdates?: Record<string, any>;
}): Promise<boolean> {
  const nowIso = new Date().toISOString();
  const writes: AtomicWriteEntry[] = [
    {
      collection: 'patientCorrectionRequests',
      id: params.requestId,
      mode: 'update',
      data: {
        status: params.decision,
        reviewedByName: params.reviewerName,
        reviewedAt: nowIso,
        ...(params.reviewNotes ? { reviewNotes: params.reviewNotes } : {}),
      },
    },
  ];
  if (
    params.decision === 'Approved' &&
    params.patientDocId &&
    params.patientUpdates &&
    Object.keys(params.patientUpdates).length > 0
  ) {
    writes.push({
      collection: 'patients',
      id: params.patientDocId,
      mode: 'update',
      data: { ...params.patientUpdates, updatedAt: nowIso },
    });
  }
  return executeAtomicTransaction(`patientCorrectionRequests/${params.requestId}`, writes);
}

export async function loadPatientScopedWorkspaceFromFirestore(params: {
  uid: string;
  linkedPatientDocId?: string;
  linkedPatientCode?: string;
}) {
  const { uid, linkedPatientDocId } = params;
  assertDbReady('patients', OperationType.LIST);

  const safeList = async (col: string, constraints: QueryConstraint[], cap = 150) => {
    try {
      return await fetchBoundedCollection<any>(col, cap, constraints);
    } catch {
      return [];
    }
  };
  const safeGet = async (col: string, docId?: string) => {
    if (!docId) return null;
    try {
      return await readSingleDoc<any>(col, docId);
    } catch {
      return null;
    }
  };

  if (!linkedPatientDocId) {
    const [correctionRequests, notifications, communicationPreferences, consents, consentHistory, dataRequests, privacyPreferences] =
      await Promise.all([
        safeList('patientCorrectionRequests', [where('uid', '==', uid)], 50),
        safeList('notifications', [where('recipientUid', '==', uid)], 50),
        safeGet('patientCommunicationPreferences', uid),
        safeList('patientConsents', [where('patientUid', '==', uid)], 50),
        safeList('patientConsentHistory', [where('patientUid', '==', uid)], 100),
        safeList('patientDataRequests', [where('patientUid', '==', uid)], 50),
        safeGet('patientPrivacyPreferences', uid),
      ]);

    return {
      patient: null as Patient | null,
      appointments: [],
      consultations: [],
      invoices: [],
      payments: [],
      refunds: [],
      slotLocks: [],
      correctionRequests,
      notifications,
      followUps: [],
      communicationPreferences,
      consents,
      consentHistory,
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
      privacyPreferences,
      dataRequests,
      disclosures: [],
      safetyAlerts: [],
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
      transportRequests: [],
      surveyTemplates: [],
      surveyResponses: [],
      feedbackFollowUps: [],
      loyaltyProgramPolicy: null,
      loyaltyLedger: [],
      outreachProgrammes: [],
      outreachRegistrations: [],
    };
  }

  const byPat = [where('patientId', '==', linkedPatientDocId)];
  const [
    patient,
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
    complaints,
    certificates,
    externalRecords,
    allergies,
    adverseReactions,
    chronicConditions,
    monitoringPlans,
    chronicReviews,
    selfMeasurements,
    safetyNotices,
    dischargeSummaries,
    privacyPreferences,
    dataRequests,
    disclosures,
    safetyAlerts,
    visitInstructions,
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
    transportRequests,
    surveyTemplates,
    surveyResponses,
    feedbackFollowUps,
    loyaltyProgramPolicy,
    loyaltyLedger,
    outreachProgrammes,
    outreachRegistrations,
  ] = await Promise.all([
    safeGet('patients', linkedPatientDocId),
    safeList('appointments', byPat, 150),
    safeList('consultations', [...byPat, where('prescriptionStatus', '==', 'Approved')], 150),
    safeList('invoices', byPat, 150),
    safeList('payments', byPat, 150),
    safeList('refunds', byPat, 100),
    safeList('appointmentSlots', [], 200),
    safeList('patientCorrectionRequests', [where('uid', '==', uid)], 50),
    safeList('notifications', [where('recipientUid', '==', uid)], 100),
    safeList('followUps', [...byPat, where('doctorApproved', '==', true)], 100),
    safeGet('patientCommunicationPreferences', uid),
    safeList('patientConsents', [where('patientUid', '==', uid)], 50),
    safeList('patientConsentHistory', [where('patientUid', '==', uid)], 100),
    safeList(
      'patientDocuments',
      [
        ...byPat,
        where('status', '==', 'Active'),
        where('patientApproved', '==', true),
        where('accessClassification', '==', 'Patient Portal Approved'),
      ],
      100
    ),
    safeList(
      'diagnosticResults',
      [
        ...byPat,
        where('processingStatus', '==', 'Completed'),
        where('verificationStatus', '==', 'Verified'),
        where('releasedToPatient', '==', true),
      ],
      100
    ),
    safeList('imagingAppointments', byPat, 100),
    safeList(
      'imagingReports',
      [...byPat, where('verificationStatus', '==', 'Verified'), where('releasedToPatient', '==', true)],
      100
    ),
    safeList('vaccinationRecords', byPat, 100),
    safeList('patientFeedback', byPat, 100),
    safeList('patientComplaints', byPat, 100),
    safeList('medicalCertificates', byPat, 100),
    safeList('externalMedicalRecords', byPat, 100),
    safeList('patientAllergies', [...byPat, where('status', '==', 'Doctor Verified')], 100),
    safeList('adverseDrugReactions', [...byPat, where('resolutionStatus', '==', 'Confirmed')], 100),
    safeList('chronicConditions', byPat, 100),
    safeList('monitoringPlans', byPat, 100),
    safeList('chronicReviews', byPat, 100),
    safeList('patientSelfMeasurements', byPat, 150),
    safeList('clinicalSafetyObservations', byPat, 100),
    safeList('dischargeSummaries', byPat, 100),
    safeGet('patientPrivacyPreferences', uid),
    safeList('patientDataRequests', [where('patientUid', '==', uid)], 50),
    safeList('dataDisclosures', byPat, 50),
    safeList('patientSafetyAlerts', byPat, 50),
    safeList('patientVisitInstructions', byPat, 100),
    safeList('patientEducationResources', [], 100),
    safeList('patientEducationShares', byPat, 100),
    safeList('patientEducationBookmarks', [where('patientUid', '==', uid)], 100),
    safeList('patientEducationFeedback', [where('patientUid', '==', uid)], 100),
    safeList('preventiveCareProgrammes', [], 50),
    safeList('preventiveCareParticipations', byPat, 100),
    safeList('preventiveCareReminders', byPat, 100),
    safeList('financialAssistancePrograms', [], 50),
    safeList('financialAssistanceApplications', byPat, 50),
    safeList('paymentSupportRecords', byPat, 50),
    safeList('insuranceProviders', [], 50),
    safeList('patientInsuranceProfiles', byPat, 50),
    safeList('insurancePreAuths', byPat, 50),
    safeList('insuranceClaims', byPat, 50),
    safeList('insuranceSettlements', byPat, 50),
    safeList('transportRequests', byPat, 50),
    safeList('surveyTemplates', [], 50),
    safeList('surveyResponses', byPat, 100),
    safeList('feedbackFollowUps', byPat, 50),
    safeGet('loyaltyProgramPolicies', 'default'),
    safeList('loyaltyLedger', byPat, 100),
    safeList('outreachProgrammes', [], 50),
    safeList('outreachRegistrations', byPat, 100),
  ]);

  return {
    patient,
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
    complaints,
    certificates,
    externalRecords,
    allergies,
    adverseReactions,
    chronicConditions,
    monitoringPlans,
    chronicReviews,
    selfMeasurements,
    safetyNotices,
    dischargeSummaries,
    privacyPreferences,
    dataRequests,
    disclosures,
    safetyAlerts,
    visitInstructions,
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
    transportRequests,
    surveyTemplates,
    surveyResponses,
    feedbackFollowUps,
    loyaltyProgramPolicy,
    loyaltyLedger,
    outreachProgrammes,
    outreachRegistrations,
  };
}

// =============================================================================
// COMMUNICATIONS, CONSENTS & PRIVATE DOCUMENT STORAGE METADATA
// =============================================================================

export async function savePatientCommPreferencesInFirestore(prefs: any): Promise<boolean> {
  const id = prefs.patientUid || prefs.uid || prefs.id;
  return writeSingleDoc('patientCommunicationPreferences', id, prefs, OperationType.WRITE, true);
}

export const listPatientCommPreferencesForStaffFromFirestore = makeListReader<any>(
  'patientCommunicationPreferences',
  150
);

export async function savePatientConsentChangeInFirestore(params: {
  record: any;
  historyEntry: any;
}): Promise<boolean> {
  return executeAtomicTransaction(`patientConsents/${params.record.id}`, [
    { collection: 'patientConsents', id: params.record.id, mode: 'merge', data: params.record },
    {
      collection: 'patientConsentHistory',
      id: params.historyEntry.id,
      mode: 'createOnly',
      data: params.historyEntry,
    },
  ]);
}

export const listPatientConsentsForStaffFromFirestore = makeListReader<any>('patientConsents', 150);
export const listPatientConsentHistoryForStaffFromFirestore = makeListReader<any>(
  'patientConsentHistory',
  200
);

export const createCommunicationHistoryInFirestore = makeRecordSaver('communicationHistory', false);
export const listCommunicationHistoryFromFirestore = makeListReader<any>('communicationHistory', 200);

export async function markCommunicationHistoryStatusInFirestore(params: {
  commId: string;
  deliveryStatus: string;
  updatedAt: string;
}): Promise<boolean> {
  return patchSingleDoc('communicationHistory', params.commId, {
    deliveryStatus: params.deliveryStatus,
    updatedAt: params.updatedAt,
  });
}

export const correctCommunicationMetadataInFirestore = makeRecordSaver('communicationHistory', true);

export const listPatientDocumentsForStaffFromFirestore = makeListReader<PatientDocumentRecord>(
  'patientDocuments',
  150
);
export const listDocumentAuditEventsForStaffFromFirestore = makeListReader<PatientDocumentAuditEvent>(
  'patientDocumentEvents',
  200
);
export const appendDocumentAuditEventInFirestore = async (
  event: PatientDocumentAuditEvent
): Promise<boolean> => {
  const id = resolveDocId(event, 'docevt');
  return writeSingleDoc('patientDocumentEvents', id, { ...event, id }, OperationType.CREATE, false);
};

export async function createPatientDocumentWithAuditInFirestore(params: {
  document: PatientDocumentRecord;
  auditEvent: PatientDocumentAuditEvent;
}): Promise<boolean> {
  return executeAtomicTransaction(`patientDocuments/${params.document.id}`, [
    {
      collection: 'patientDocuments',
      id: params.document.id,
      mode: 'createOnly',
      data: params.document,
    },
    {
      collection: 'patientDocumentEvents',
      id: params.auditEvent.id,
      mode: 'createOnly',
      data: params.auditEvent,
    },
  ]);
}

export async function updatePatientDocumentWithAuditInFirestore(params: {
  updatedDoc: PatientDocumentRecord;
  auditEvent: PatientDocumentAuditEvent;
}): Promise<boolean> {
  return executeAtomicTransaction(`patientDocuments/${params.updatedDoc.id}`, [
    {
      collection: 'patientDocuments',
      id: params.updatedDoc.id,
      mode: 'merge',
      data: params.updatedDoc,
    },
    {
      collection: 'patientDocumentEvents',
      id: params.auditEvent.id,
      mode: 'createOnly',
      data: params.auditEvent,
    },
  ]);
}

// =============================================================================
// CURSOR-PAGINATED BACKUP EXPORT, STAGED RESTORE & BOUNDED ANALYTICS WINDOW
// =============================================================================

async function paginateCollectionWithCursor(
  colName: string,
  pageSize: number,
  maxPages: number
): Promise<{ docs: any[]; truncated: boolean }> {
  const out: any[] = [];
  let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
  let truncated = false;

  for (let page = 0; page < maxPages; page++) {
    const q = cursor
      ? query(collection(db, colName), startAfter(cursor), limit(pageSize))
      : query(collection(db, colName), limit(pageSize));
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      out.push(d.data());
    }
    if (snap.docs.length < pageSize) {
      break;
    }
    cursor = snap.docs[snap.docs.length - 1];
    if (page === maxPages - 1) {
      truncated = true;
    }
  }
  return { docs: out, truncated };
}

export async function exportClinicCollectionsPaginatedFromFirestore(params: {
  categories: BackupCategory[];
  adminUid: string;
  maxPagesPerCollection?: number;
  onProgress?: (label: string, current: number, total: number) => void;
}): Promise<{
  datasets: Partial<Record<BackupCategory, unknown[]>>;
  pagination: BackupPaginationTelemetry;
  warnings: string[];
}> {
  assertDbReady('backupHistory', OperationType.LIST);
  const pageSize = 200;
  const maxPagesPerCollection = Math.max(1, params.maxPagesPerCollection || 20);
  const datasets: Partial<Record<BackupCategory, unknown[]>> = {};
  const truncatedCollections: string[] = [];
  const warnings: string[] = [];

  for (let i = 0; i < params.categories.length; i++) {
    const cat = params.categories[i];
    const meta = ALL_BACKUP_CATEGORIES.find((c) => c.id === cat);
    params.onProgress?.(meta?.label || cat, i, params.categories.length);

    if (cat === 'settings') {
      const settingsRows: any[] = [];
      const gen = await readSingleDoc<any>('clinicSettings', 'general').catch(() => null);
      if (gen) settingsRows.push({ ...gen, id: 'clinicSettings-general' });
      const pref = await readSingleDoc<any>('clinicSettings', 'preferences').catch(() => null);
      if (pref) settingsRows.push({ ...pref, id: 'clinicSettings-preferences' });
      const clinCfg = await readSingleDoc<any>('clinicSettings', 'clinicalConfig').catch(() => null);
      if (clinCfg) settingsRows.push({ ...clinCfg, id: 'clinicSettings-clinicalConfig' });
      const autoCfg = await readSingleDoc<any>('clinicSettings', 'automation').catch(() => null);
      if (autoCfg) settingsRows.push({ ...autoCfg, id: 'clinicSettings-automation' });
      const userPref = await readSingleDoc<any>('userPreferences', params.adminUid).catch(() => null);
      if (userPref) settingsRows.push({ ...userPref, id: `userPreferences-${params.adminUid}` });
      datasets.settings = settingsRows;
      continue;
    }

    const cols = (meta?.firestoreCollections || [cat]).filter((c) => !c.includes('{'));
    const combined: any[] = [];
    for (const col of cols) {
      try {
        const res = await paginateCollectionWithCursor(col, pageSize, maxPagesPerCollection);
        combined.push(...res.docs);
        if (res.truncated) {
          truncatedCollections.push(col);
        }
      } catch (err: any) {
        warnings.push(`Skipped or partial collection '${col}': ${err?.message || 'Permission or query limit'}`);
      }
    }
    datasets[cat] = combined;
  }

  params.onProgress?.('Complete', params.categories.length, params.categories.length);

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

function mapBackupCategoryToCollection(cat: BackupCategory): string {
  if (cat === 'queueRecords') return 'appointmentSlots';
  const meta = ALL_BACKUP_CATEGORIES.find((c) => c.id === cat);
  const first = meta?.firestoreCollections.find((c) => !c.includes('{'));
  return first || cat;
}

export async function executeStagedRestoreBatchesInFirestore(params: {
  plan: RestoreExecutionPlan;
  backupId: string;
  adminUid: string;
  resolveDoctorMeta?: (doctorName?: string, doctorId?: string) => { doctorId?: string; doctorName: string };
  defaultSlotDurationMinutes?: number;
  onProgress?: (progress: RestoreExecutionProgress) => void;
}): Promise<RestoreExecutionSummary> {
  assertDbReady('backupHistory', OperationType.WRITE);

  const ops: Array<{ collection: string; id: string; data: Record<string, unknown>; isUpdate: boolean }> = [];
  let skippedCount = Object.values(params.plan.skippedCountByCategory || {}).reduce(
    (sum, n) => sum + (Number(n) || 0),
    0
  );

  for (const cat of Object.keys(params.plan.creationsByCategory) as BackupCategory[]) {
    if (IMMUTABLE_BACKUP_CATEGORIES.has(cat)) {
      skippedCount += params.plan.creationsByCategory[cat]?.length || 0;
      continue;
    }
    for (const row of params.plan.creationsByCategory[cat] || []) {
      if (cat === 'staff') {
        const sourceCol = String(row._sourceCollection || 'staff');
        if (sourceCol === 'users' || sourceCol === 'rolePermissions') {
          skippedCount++;
          continue;
        }
        const targetCol = sourceCol === 'staffInvitations' ? 'staffInvitations' : 'staff';
        const id = resolveDocId(row, 'staf');
        ops.push({ collection: targetCol, id, data: { ...row, id }, isUpdate: false });
        continue;
      }
      if (cat === 'settings') {
        const rawId = String(row.id || row._docId || '');
        if (rawId === 'clinicSettings-general' || rawId === 'general') {
          ops.push({ collection: 'clinicSettings', id: 'general', data: { ...row, id: 'general' }, isUpdate: false });
        } else if (rawId === 'clinicSettings-preferences' || rawId === 'preferences') {
          ops.push({ collection: 'clinicSettings', id: 'preferences', data: { ...row, id: 'preferences' }, isUpdate: false });
        } else if (rawId === 'clinicSettings-clinicalConfig' || rawId === 'clinicalConfig') {
          ops.push({ collection: 'clinicSettings', id: 'clinicalConfig', data: { ...row, id: 'clinicalConfig' }, isUpdate: false });
        } else if (rawId === 'clinicSettings-automation' || rawId === 'automation') {
          ops.push({ collection: 'clinicSettings', id: 'automation', data: { ...row, id: 'automation' }, isUpdate: false });
        } else if (rawId.startsWith('userPreferences-')) {
          ops.push({ collection: 'userPreferences', id: params.adminUid, data: { ...row, uid: params.adminUid }, isUpdate: false });
        }
        continue;
      }
      const targetCol = mapBackupCategoryToCollection(cat);
      const id = resolveDocId(row, cat.slice(0, 4));
      ops.push({ collection: targetCol, id, data: { ...row, id }, isUpdate: false });
    }
  }

  for (const cat of Object.keys(params.plan.safeUpdatesByCategory) as BackupCategory[]) {
    if (cat !== 'settings') continue;
    for (const row of params.plan.safeUpdatesByCategory[cat] || []) {
      const rawId = String(row.id || row._docId || '');
      if (rawId === 'clinicSettings-general' || rawId === 'general') {
        ops.push({ collection: 'clinicSettings', id: 'general', data: { ...row, id: 'general' }, isUpdate: true });
      } else if (rawId === 'clinicSettings-preferences' || rawId === 'preferences') {
        ops.push({
          collection: 'clinicSettings',
          id: 'preferences',
          data: { ...row, id: 'preferences' },
          isUpdate: true,
        });
      } else if (rawId === 'clinicSettings-clinicalConfig' || rawId === 'clinicalConfig') {
        ops.push({
          collection: 'clinicSettings',
          id: 'clinicalConfig',
          data: { ...row, id: 'clinicalConfig' },
          isUpdate: true,
        });
      } else if (rawId === 'clinicSettings-automation' || rawId === 'automation') {
        ops.push({
          collection: 'clinicSettings',
          id: 'automation',
          data: { ...row, id: 'automation' },
          isUpdate: true,
        });
      } else if (rawId.startsWith('userPreferences-')) {
        ops.push({
          collection: 'userPreferences',
          id: params.adminUid,
          data: { ...row, uid: params.adminUid },
          isUpdate: true,
        });
      }
    }
  }

  const chunkSize = 350;
  const totalBatches = Math.max(1, Math.ceil(ops.length / chunkSize));
  let addedCount = 0;
  let updatedCount = 0;
  let completedBatches = 0;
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

  for (let i = 0; i < ops.length; i += chunkSize) {
    const chunk = ops.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    let chunkAdds = 0;
    let chunkUpdates = 0;

    for (const op of chunk) {
      const ref = doc(db, op.collection, op.id);
      batch.set(ref, stripUndefinedFields(op.data), { merge: true });
      if (op.isUpdate) chunkUpdates++;
      else chunkAdds++;
    }

    try {
      await batch.commit();
      addedCount += chunkAdds;
      updatedCount += chunkUpdates;
    } catch (err: any) {
      errors.push(`Batch ${completedBatches + 1} failed: ${err?.message || String(err)}`);
    }

    completedBatches++;
    params.onProgress?.({
      stage: 'writing_batches',
      completedBatches,
      totalBatches,
      addedCount,
      updatedCount,
      skippedCount,
      errorCount: errors.length,
    });
  }

  params.onProgress?.({
    stage: 'finalizing',
    completedBatches: totalBatches,
    totalBatches,
    addedCount,
    updatedCount,
    skippedCount,
    errorCount: errors.length,
  });

  if (errors.length > 0 && addedCount === 0 && updatedCount === 0) {
    handleFirestoreError(new Error(errors.join('; ')), OperationType.WRITE, 'backupRestore');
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
    notes: `Staged Firestore merge finished: ${addedCount} created, ${updatedCount} settings updated, ${skippedCount} protected/duplicate skipped.`,
  };
}

export async function queryAnalyticsWindowFromFirestore(
  startDate: string,
  endDate: string,
  maxPerCollection: number = 200
) {
  assertDbReady('appointments', OperationType.LIST);
  const inWindow = (item: any) => {
    const d = String(item?.date || item?.createdAt || item?.paymentDate || item?.refundDate || '').slice(0, 10);
    if (!d) return true;
    if (startDate && d < startDate) return false;
    if (endDate && d > endDate) return false;
    return true;
  };

  const [appointments, invoices, payments, refunds, expenses, purchases, supplierPayments] =
    await Promise.all([
      fetchBoundedCollection<any>('appointments', maxPerCollection).then((r) => r.filter(inWindow)),
      fetchBoundedCollection<any>('invoices', maxPerCollection).then((r) => r.filter(inWindow)),
      fetchBoundedCollection<any>('payments', maxPerCollection).then((r) => r.filter(inWindow)),
      fetchBoundedCollection<any>('refunds', maxPerCollection).then((r) => r.filter(inWindow)),
      fetchBoundedCollection<any>('expenses', maxPerCollection).then((r) => r.filter(inWindow)),
      fetchBoundedCollection<any>('purchases', maxPerCollection).then((r) => r.filter(inWindow)),
      fetchBoundedCollection<any>('supplierPayments', maxPerCollection).then((r) => r.filter(inWindow)),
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

// =============================================================================
// LABORATORY & DIAGNOSTICS
// =============================================================================

export async function listDiagnosticCatalogFromFirestore(): Promise<{
  tests: DiagnosticTestCatalogItem[];
  packages: DiagnosticTestPackage[];
}> {
  const [tests, packages] = await Promise.all([
    fetchBoundedCollection<DiagnosticTestCatalogItem>('diagnosticTests', 200),
    fetchBoundedCollection<DiagnosticTestPackage>('diagnosticPackages', 100),
  ]);
  return { tests, packages };
}

export const upsertDiagnosticTestInFirestore = makeRecordSaver('diagnosticTests', true);
export const upsertDiagnosticPackageInFirestore = makeRecordSaver('diagnosticPackages', true);
export const listDiagnosticOrdersFromFirestore = makeListReader<DiagnosticOrder>('diagnosticOrders', 150);
export const createDiagnosticOrderInFirestore = makeRecordSaver('diagnosticOrders', false);
export const updateDiagnosticOrderInFirestore = makeRecordSaver('diagnosticOrders', true);
export const listDiagnosticSamplesFromFirestore = makeListReader<any>('diagnosticSamples', 200);

export async function upsertDiagnosticSampleWithOrderSyncInFirestore(params: {
  sample: any;
  nextOrderStatus?: string;
  updatedAt?: string;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    { collection: 'diagnosticSamples', id: params.sample.id, mode: 'merge', data: params.sample },
  ];
  if (params.sample.orderId && params.nextOrderStatus) {
    writes.push({
      collection: 'diagnosticOrders',
      id: params.sample.orderId,
      mode: 'update',
      data: {
        status: params.nextOrderStatus,
        updatedAt: params.updatedAt || new Date().toISOString(),
      },
    });
  }
  return executeAtomicTransaction(`diagnosticSamples/${params.sample.id}`, writes);
}

export const listDiagnosticResultsFromFirestore = makeListReader<any>('diagnosticResults', 150);

export async function saveDiagnosticResultWithOrderSyncInFirestore(params: {
  result: any;
  nextOrderStatus?: string;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    { collection: 'diagnosticResults', id: params.result.id, mode: 'merge', data: params.result },
  ];
  if (params.result.orderId && params.nextOrderStatus) {
    writes.push({
      collection: 'diagnosticOrders',
      id: params.result.orderId,
      mode: 'update',
      data: {
        status: params.nextOrderStatus,
        updatedAt: params.result.updatedAt || new Date().toISOString(),
      },
    });
  }
  return executeAtomicTransaction(`diagnosticResults/${params.result.id}`, writes);
}

export const listDiagnosticQcConfigsFromFirestore = makeListReader<any>('diagnosticQcConfigs', 100);
export const upsertDiagnosticQcConfigInFirestore = makeRecordSaver('diagnosticQcConfigs', true);
export const listDiagnosticQcRecordsFromFirestore = makeListReader<any>('diagnosticQcRecords', 200);
export const upsertDiagnosticQcRecordInFirestore = makeRecordSaver('diagnosticQcRecords', true);
export const listCriticalResultAlertsFromFirestore = makeListReader<any>('diagnosticCriticalAlerts', 150);

export async function upsertCriticalResultAlertWithResultSyncInFirestore(params: {
  alert: any;
  resultSync?: Record<string, any>;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    {
      collection: 'diagnosticCriticalAlerts',
      id: params.alert.id,
      mode: 'merge',
      data: params.alert,
    },
  ];
  if (params.alert.resultId && params.resultSync) {
    writes.push({
      collection: 'diagnosticResults',
      id: params.alert.resultId,
      mode: 'update',
      data: params.resultSync,
    });
  }
  return executeAtomicTransaction(`diagnosticCriticalAlerts/${params.alert.id}`, writes);
}

export async function loadLabSafetyPolicyFromFirestore(): Promise<any | null> {
  return readSingleDoc('clinicSettings', 'labSafetyPolicy');
}

export async function saveLabSafetyPolicyInFirestore(policy: any): Promise<boolean> {
  return writeSingleDoc(
    'clinicSettings',
    'labSafetyPolicy',
    { ...policy, id: 'labSafetyPolicy', updatedAt: new Date().toISOString() },
    OperationType.WRITE,
    true
  );
}

// =============================================================================
// RADIOLOGY & IMAGING
// =============================================================================

export const listImagingTestsFromFirestore = makeListReader<any>('imagingTests', 150);
export const upsertImagingTestInFirestore = makeRecordSaver('imagingTests', true);
export const listImagingOrdersFromFirestore = makeListReader<any>('imagingOrders', 150);
export const createImagingOrderInFirestore = makeRecordSaver('imagingOrders', false);
export const updateImagingOrderInFirestore = makeRecordSaver('imagingOrders', true);
export const listImagingAppointmentsFromFirestore = makeListReader<any>('imagingAppointments', 200);

export async function upsertImagingAppointmentWithOrderSyncInFirestore(params: {
  appointment: any;
  orderUpdate?: Record<string, any>;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    {
      collection: 'imagingAppointments',
      id: params.appointment.id,
      mode: 'merge',
      data: params.appointment,
    },
  ];
  if (params.appointment.orderId && params.orderUpdate) {
    writes.push({
      collection: 'imagingOrders',
      id: params.appointment.orderId,
      mode: 'update',
      data: params.orderUpdate,
    });
  }
  return executeAtomicTransaction(`imagingAppointments/${params.appointment.id}`, writes);
}

export const listImagingReportsFromFirestore = makeListReader<any>('imagingReports', 150);

export async function saveImagingReportWithOrderSyncInFirestore(params: {
  report: any;
  orderUpdate?: Record<string, any>;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    { collection: 'imagingReports', id: params.report.id, mode: 'merge', data: params.report },
  ];
  if (params.report.orderId && params.orderUpdate) {
    writes.push({
      collection: 'imagingOrders',
      id: params.report.orderId,
      mode: 'update',
      data: params.orderUpdate,
    });
  }
  return executeAtomicTransaction(`imagingReports/${params.report.id}`, writes);
}

// =============================================================================
// CLINICAL REFERRALS, CARE PLANS, PROCEDURES & VACCINATIONS
// =============================================================================

export const listSpecialistDirectoryFromFirestore = makeListReader<any>('specialistDirectory', 100);
export const upsertSpecialistDirectoryEntryInFirestore = makeRecordSaver('specialistDirectory', true);
export const listClinicalReferralsFromFirestore = makeListReader<any>('clinicalReferrals', 150);
export const createClinicalReferralInFirestore = makeRecordSaver('clinicalReferrals', false);
export const updateClinicalReferralInFirestore = makeRecordSaver('clinicalReferrals', true);
export const listClinicalCarePlansFromFirestore = makeListReader<any>('clinicalCarePlans', 150);
export const createClinicalCarePlanInFirestore = makeRecordSaver('clinicalCarePlans', false);
export const updateClinicalCarePlanInFirestore = makeRecordSaver('clinicalCarePlans', true);
export const listClinicalProceduresFromFirestore = makeListReader<any>('clinicalProcedures', 150);
export const createClinicalProcedureInFirestore = makeRecordSaver('clinicalProcedures', false);
export const updateClinicalProcedureInFirestore = makeRecordSaver('clinicalProcedures', true);
export const listProcedureCatalogueFromFirestore = makeListReader<any>('procedureCatalogue', 150);
export const saveProcedureCatalogueItemInFirestore = makeRecordSaver('procedureCatalogue', true);
export const listVaccineCatalogueFromFirestore = makeListReader<any>('vaccineCatalogue', 100);
export const saveVaccineCatalogueItemInFirestore = makeRecordSaver('vaccineCatalogue', true);
export const listVaccinationRecordsFromFirestore = makeListReader<VaccinationRecord>(
  'vaccinationRecords',
  200
);
export const createVaccinationRecordInFirestore = makeRecordSaver('vaccinationRecords', false);
export const updateVaccinationRecordInFirestore = makeRecordSaver('vaccinationRecords', true);

export async function administerVaccinationInFirestore(params: {
  recordId: string;
  batchId: string;
  actor: any;
  doctorAuthorizer: any;
  manufacturer?: string;
  administrationSite: string;
  route?: string;
  doseVolumeMl?: string;
  screeningObservations?: string;
  clinicalNotes?: string;
  currentDateStr: string;
}) {
  const pathLabel = `vaccinationRecords/${params.recordId}`;
  assertDbReady(pathLabel, OperationType.WRITE);

  try {
    return await runTransaction(db, async (tx) => {
      const recRef = doc(db, 'vaccinationRecords', params.recordId);
      const batchRef = doc(db, 'medicineBatches', params.batchId);

      const [recSnap, batchSnap] = await Promise.all([tx.get(recRef), tx.get(batchRef)]);
      if (!recSnap.exists()) {
        throw new Error(`Vaccination record ${params.recordId} does not exist in Firestore.`);
      }
      if (!batchSnap.exists()) {
        throw new Error(`Vaccine batch ${params.batchId} not found in pharmacy inventory.`);
      }

      const existingRecord = recSnap.data() as VaccinationRecord;
      const batch = batchSnap.data() as MedicineBatch;
      const medRef = doc(db, 'medicines', batch.medicineId);
      const medSnap = await tx.get(medRef);
      const medicine = medSnap.exists() ? (medSnap.data() as Medicine) : null;

      const nowIso = new Date().toISOString();
      const updatedRecord = validateAndRecordAdministration({
        record: existingRecord,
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
        tx.set(medRef, stripUndefinedFields(deduction.updatedMedicine), { merge: true });
      }
      const movRef = doc(db, 'stockMovements', deduction.stockMovement.id);
      tx.set(movRef, stripUndefinedFields(deduction.stockMovement));

      return {
        updatedRecord,
        updatedBatch: deduction.updatedBatch,
        updatedMedicine: deduction.updatedMedicine,
        stockMovement: deduction.stockMovement,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, pathLabel);
  }
}

export async function toggleBatchRecallOrQuarantineInFirestore(
  batchId: string,
  updates: Record<string, any>
): Promise<boolean> {
  return patchSingleDoc('medicineBatches', batchId, updates);
}

// =============================================================================
// FEEDBACK, COMPLAINTS, CERTIFICATES, EXTERNAL RECORDS, ALLERGIES & CHRONIC
// =============================================================================

export async function loadFeedbackConfigFromFirestore(): Promise<any | null> {
  return readSingleDoc('feedbackConfig', 'default');
}

export async function saveFeedbackConfigInFirestore(config: any): Promise<boolean> {
  return writeSingleDoc('feedbackConfig', 'default', { ...config, id: 'default' }, OperationType.WRITE, true);
}

export const listComplaintCategoriesFromFirestore = makeListReader<any>('complaintCategories', 100);
export const saveComplaintCategoryInFirestore = makeRecordSaver('complaintCategories', true);
export const listComplaintEscalationPoliciesFromFirestore = makeListReader<any>(
  'complaintEscalationPolicies',
  25
);
export const saveComplaintEscalationPolicyInFirestore = makeRecordSaver(
  'complaintEscalationPolicies',
  true
);
export const listPatientFeedbackFromFirestore = makeListReader<any>('patientFeedback', 250);
export const savePatientFeedbackInFirestore = makeRecordSaver('patientFeedback', true);
export const listPatientComplaintsFromFirestore = makeListReader<any>('patientComplaints', 250);
export const createPatientComplaintInFirestore = makeRecordSaver('patientComplaints', false);
export const updatePatientComplaintInFirestore = makeRecordSaver('patientComplaints', true);
export const listComplaintInternalNotesFromFirestore = makeListReader<any>('complaintInternalNotes', 300);
export const createComplaintInternalNoteInFirestore = makeRecordSaver('complaintInternalNotes', false);

export const listCertificateTemplatesFromFirestore = makeListReader<any>('certificateTemplates', 50);
export const saveCertificateTemplateInFirestore = makeRecordSaver('certificateTemplates', true);
export const listMedicalCertificatesFromFirestore = makeListReader<any>('medicalCertificates', 250);
export const createMedicalCertificateDraftInFirestore = makeRecordSaver('medicalCertificates', false);
export const updateMedicalCertificateInFirestore = makeRecordSaver('medicalCertificates', true);

export async function issueCertificateWithVerificationInFirestore(params: {
  certificate: any;
  verificationRecord: any;
  patientDocument: PatientDocumentRecord;
  documentAuditEvent: PatientDocumentAuditEvent;
}): Promise<boolean> {
  return executeAtomicTransaction(`medicalCertificates/${params.certificate.id}`, [
    {
      collection: 'medicalCertificates',
      id: params.certificate.id,
      mode: 'merge',
      data: params.certificate,
    },
    {
      collection: 'certificateVerifications',
      id: params.verificationRecord.id,
      mode: 'createOnly',
      data: params.verificationRecord,
    },
    {
      collection: 'patientDocuments',
      id: params.patientDocument.id,
      mode: 'createOnly',
      data: params.patientDocument,
    },
    {
      collection: 'patientDocumentEvents',
      id: params.documentAuditEvent.id,
      mode: 'createOnly',
      data: params.documentAuditEvent,
    },
  ]);
}

export async function replaceCertificateWithVerificationInFirestore(params: {
  originalId: string;
  originalUpdates: Record<string, any>;
  originalVerificationReference: string;
  originalVerificationUpdates: Record<string, any>;
  replacement: any;
  replacementVerification: any;
  patientDocument: PatientDocumentRecord;
  documentAuditEvent: PatientDocumentAuditEvent;
}): Promise<boolean> {
  return executeAtomicTransaction(`medicalCertificates/${params.replacement.id}`, [
    {
      collection: 'medicalCertificates',
      id: params.originalId,
      mode: 'update',
      data: params.originalUpdates,
    },
    {
      collection: 'certificateVerifications',
      id: params.originalVerificationReference,
      mode: 'update',
      data: params.originalVerificationUpdates,
    },
    {
      collection: 'medicalCertificates',
      id: params.replacement.id,
      mode: 'createOnly',
      data: params.replacement,
    },
    {
      collection: 'certificateVerifications',
      id: params.replacementVerification.id,
      mode: 'createOnly',
      data: params.replacementVerification,
    },
    {
      collection: 'patientDocuments',
      id: params.patientDocument.id,
      mode: 'createOnly',
      data: params.patientDocument,
    },
    {
      collection: 'patientDocumentEvents',
      id: params.documentAuditEvent.id,
      mode: 'createOnly',
      data: params.documentAuditEvent,
    },
  ]);
}

export async function revokeCertificateWithVerificationInFirestore(params: {
  certificateId: string;
  certificateUpdates: Record<string, any>;
  verificationReference: string;
  verificationUpdates: Record<string, any>;
  linkedDocumentId?: string;
  documentArchiveUpdates?: Record<string, any>;
  documentAuditEvent?: PatientDocumentAuditEvent;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    {
      collection: 'medicalCertificates',
      id: params.certificateId,
      mode: 'update',
      data: params.certificateUpdates,
    },
    {
      collection: 'certificateVerifications',
      id: params.verificationReference,
      mode: 'update',
      data: params.verificationUpdates,
    },
  ];
  if (params.linkedDocumentId && params.documentArchiveUpdates) {
    writes.push({
      collection: 'patientDocuments',
      id: params.linkedDocumentId,
      mode: 'update',
      data: params.documentArchiveUpdates,
    });
  }
  if (params.documentAuditEvent) {
    writes.push({
      collection: 'patientDocumentEvents',
      id: params.documentAuditEvent.id,
      mode: 'createOnly',
      data: params.documentAuditEvent,
    });
  }
  return executeAtomicTransaction(`medicalCertificates/${params.certificateId}`, writes);
}

export async function getCertificateVerificationFromFirestore(reference: string): Promise<any | null> {
  return readSingleDoc('certificateVerifications', reference);
}

export const listExternalRecordsFromFirestore = makeListReader<any>('externalMedicalRecords', 200);
export const createExternalRecordInFirestore = makeRecordSaver('externalMedicalRecords', false);
export const updateExternalRecordInFirestore = makeRecordSaver('externalMedicalRecords', true);

export const createPatientAllergyInFirestore = makeRecordSaver('patientAllergies', false);
export const updatePatientAllergyInFirestore = makeRecordSaver('patientAllergies', true);
export const listPatientAllergiesFromFirestore = makeListReader<any>('patientAllergies', 300);

export const createAdrInFirestore = makeRecordSaver('adverseDrugReactions', false);
export const updateAdrInFirestore = makeRecordSaver('adverseDrugReactions', true);
export const listAdrsFromFirestore = makeListReader<any>('adverseDrugReactions', 300);

export async function confirmAdrWithAllergyInFirestore(params: {
  adr: any;
  newAllergy?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    { collection: 'adverseDrugReactions', id: params.adr.id, mode: 'merge', data: params.adr },
  ];
  if (params.newAllergy) {
    writes.push({
      collection: 'patientAllergies',
      id: params.newAllergy.id,
      mode: 'createOnly',
      data: params.newAllergy,
    });
  }
  return executeAtomicTransaction(`adverseDrugReactions/${params.adr.id}`, writes);
}

export const createChronicConditionInFirestore = makeRecordSaver('chronicConditions', false);
export const updateChronicConditionInFirestore = makeRecordSaver('chronicConditions', true);
export const listChronicConditionsFromFirestore = makeListReader<any>('chronicConditions', 300);

export const createMonitoringPlanInFirestore = makeRecordSaver('monitoringPlans', false);
export const updateMonitoringPlanInFirestore = makeRecordSaver('monitoringPlans', true);
export const listMonitoringPlansFromFirestore = makeListReader<any>('monitoringPlans', 300);

export const createChronicReviewInFirestore = makeRecordSaver('chronicReviews', false);
export const updateChronicReviewInFirestore = makeRecordSaver('chronicReviews', true);
export const listChronicReviewsFromFirestore = makeListReader<any>('chronicReviews', 300);

export const createSelfMeasurementInFirestore = makeRecordSaver('patientSelfMeasurements', false);
export const updateSelfMeasurementInFirestore = makeRecordSaver('patientSelfMeasurements', true);
export const listSelfMeasurementsFromFirestore = makeListReader<any>('patientSelfMeasurements', 300);

export const createClinicalSafetyObservationInFirestore = makeRecordSaver(
  'clinicalSafetyObservations',
  false
);
export const updateClinicalSafetyObservationInFirestore = makeRecordSaver(
  'clinicalSafetyObservations',
  true
);
export const listClinicalSafetyObservationsFromFirestore = makeListReader<any>(
  'clinicalSafetyObservations',
  300
);

export const listQaChecklistTemplatesFromFirestore = makeListReader<any>(
  'clinicalQaChecklistTemplates',
  50
);
export const saveQaChecklistTemplateInFirestore = makeRecordSaver(
  'clinicalQaChecklistTemplates',
  true
);
export const createQaReviewCaseInFirestore = makeRecordSaver('clinicalQaCases', false);
export const updateQaReviewCaseInFirestore = makeRecordSaver('clinicalQaCases', true);
export const listQaReviewCasesFromFirestore = makeListReader<any>('clinicalQaCases', 300);

// =============================================================================
// WORKFLOW AUTOMATION, WAITING ROOM DISPLAY, VISIT CLOSURE & DISCHARGE
// =============================================================================

export const listWorkflowAutomationRulesFromFirestore = makeListReader<any>(
  'workflowAutomationRules',
  30
);
export const saveWorkflowAutomationRuleInFirestore = makeRecordSaver('workflowAutomationRules', true);
export const createWorkflowTaskInFirestore = makeRecordSaver('workflowTasks', false);
export const updateWorkflowTaskInFirestore = makeRecordSaver('workflowTasks', true);
export const listWorkflowTasksFromFirestore = makeListReader<any>('workflowTasks', 300);

export const syncWaitingRoomDisplayInFirestore = async (projection: any): Promise<boolean> => {
  const id = resolveDocId(projection, 'display');
  return writeSingleDoc('waitingRoomDisplay', id, { ...projection, id }, OperationType.WRITE, true);
};

export const listVisitClosuresFromFirestore = makeListReader<VisitClosureRecord>('visitClosures', 300);
export const listDischargeSummariesFromFirestore = makeListReader<any>('dischargeSummaries', 300);

export async function saveVisitClosureTransactionInFirestore(params: {
  closure: VisitClosureRecord;
  appointmentId?: string;
}): Promise<{ record: VisitClosureRecord; alreadyClosed: boolean }> {
  const pathLabel = `visitClosures/${params.closure.id}`;
  assertDbReady(pathLabel, OperationType.WRITE);

  try {
    return await runTransaction(db, async (tx) => {
      const closureRef = doc(db, 'visitClosures', params.closure.id);
      const existingSnap = await tx.get(closureRef);
      if (existingSnap.exists()) {
        return {
          record: existingSnap.data() as VisitClosureRecord,
          alreadyClosed: true,
        };
      }

      tx.set(closureRef, stripUndefinedFields(params.closure));
      if (params.appointmentId) {
        const aptRef = doc(db, 'appointments', params.appointmentId);
        const aptSnap = await tx.get(aptRef);
        if (aptSnap.exists()) {
          const st = aptSnap.data()?.status;
          if (st !== 'Completed' && st !== 'Cancelled') {
            tx.update(aptRef, { status: 'Completed', updatedAt: new Date().toISOString() });
          }
        }
      }
      return { record: params.closure, alreadyClosed: false };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, pathLabel);
  }
}

export const saveBillingDiscrepancyResolutionInFirestore = makeRecordSaver('visitClosures', true);
export const saveDischargeSummaryInFirestore = makeRecordSaver('dischargeSummaries', true);

// =============================================================================
// ASSETS, MAINTENANCE, BIOMEDICAL WASTE, EMERGENCY SAFETY & IPC
// =============================================================================

export const listClinicAssetsFromFirestore = makeListReader<any>('clinicAssets', 250);
export const saveClinicAssetInFirestore = makeRecordSaver('clinicAssets', true);
export const listMaintenanceRequestsFromFirestore = makeListReader<any>('maintenanceRequests', 250);
export const saveMaintenanceRequestInFirestore = makeRecordSaver('maintenanceRequests', true);
export const listWorkOrdersFromFirestore = makeListReader<any>('workOrders', 250);
export const saveWorkOrderInFirestore = makeRecordSaver('workOrders', true);
export const listServiceVendorsFromFirestore = makeListReader<any>('serviceVendors', 200);
export const saveServiceVendorInFirestore = makeRecordSaver('serviceVendors', true);

export async function createWorkOrderAtomicInFirestore(params: {
  workOrder: any;
  updatedRequest?: any;
  updatedAsset?: any;
  allowAuthorizedDuplicate?: boolean;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    { collection: 'workOrders', id: params.workOrder.id, mode: 'createOnly', data: params.workOrder },
  ];
  if (params.updatedRequest) {
    writes.push({
      collection: 'maintenanceRequests',
      id: params.updatedRequest.id,
      mode: 'merge',
      data: params.updatedRequest,
    });
  }
  if (params.updatedAsset) {
    writes.push({
      collection: 'clinicAssets',
      id: params.updatedAsset.id,
      mode: 'merge',
      data: params.updatedAsset,
    });
  }
  return executeAtomicTransaction(`workOrders/${params.workOrder.id}`, writes);
}

export async function completeWorkOrderAtomicInFirestore(params: {
  completedWorkOrder: any;
  completedRequest?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    {
      collection: 'workOrders',
      id: params.completedWorkOrder.id,
      mode: 'merge',
      data: params.completedWorkOrder,
    },
  ];
  if (params.completedRequest) {
    writes.push({
      collection: 'maintenanceRequests',
      id: params.completedRequest.id,
      mode: 'merge',
      data: params.completedRequest,
    });
  }
  return executeAtomicTransaction(`workOrders/${params.completedWorkOrder.id}`, writes);
}

export const listWasteCategoriesFromFirestore = makeListReader<any>('wasteCategories', 100);
export const saveWasteCategoryInFirestore = makeRecordSaver('wasteCategories', true);
export const listWasteCollectionsFromFirestore = makeListReader<any>('wasteCollections', 250);
export const saveWasteCollectionInFirestore = makeRecordSaver('wasteCollections', true);
export const listWasteStorageLocationsFromFirestore = makeListReader<any>('wasteStorageLocations', 100);
export const saveWasteStorageLocationInFirestore = makeRecordSaver('wasteStorageLocations', true);
export const listWasteAgenciesFromFirestore = makeListReader<any>('wasteAgencies', 100);
export const saveWasteAgencyInFirestore = makeRecordSaver('wasteAgencies', true);
export const listWasteHandoversFromFirestore = makeListReader<any>('wasteHandovers', 250);
export const listWasteDisposalsFromFirestore = makeListReader<any>('wasteDisposals', 250);
export const listWasteChecklistsFromFirestore = makeListReader<any>('wasteComplianceChecklists', 150);
export const saveWasteChecklistInFirestore = makeRecordSaver('wasteComplianceChecklists', true);
export const listWasteExceptionsFromFirestore = makeListReader<any>('wasteExceptions', 250);
export const saveWasteExceptionInFirestore = makeRecordSaver('wasteExceptions', true);

export async function transferWasteCollectionToStorageAtomicInFirestore(result: {
  updatedCollection: any;
  updatedStorageLocation: any;
}): Promise<boolean> {
  return executeAtomicTransaction(`wasteCollections/${result.updatedCollection.id}`, [
    {
      collection: 'wasteCollections',
      id: result.updatedCollection.id,
      mode: 'merge',
      data: result.updatedCollection,
    },
    {
      collection: 'wasteStorageLocations',
      id: result.updatedStorageLocation.id,
      mode: 'merge',
      data: result.updatedStorageLocation,
    },
  ]);
}

export async function createWasteHandoverAtomicInFirestore(result: {
  handover: any;
  updatedCollections: any[];
  updatedStorageLocations: any[];
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    { collection: 'wasteHandovers', id: result.handover.id, mode: 'createOnly', data: result.handover },
    ...result.updatedCollections.map((c) => ({
      collection: 'wasteCollections',
      id: c.id,
      mode: 'merge' as const,
      data: c,
    })),
    ...result.updatedStorageLocations.map((l) => ({
      collection: 'wasteStorageLocations',
      id: l.id,
      mode: 'merge' as const,
      data: l,
    })),
  ];
  return executeAtomicTransaction(`wasteHandovers/${result.handover.id}`, writes);
}

export async function confirmWasteDisposalAtomicInFirestore(result: {
  disposal: any;
  updatedHandover: any;
  updatedCollections: any[];
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    { collection: 'wasteDisposals', id: result.disposal.id, mode: 'createOnly', data: result.disposal },
    {
      collection: 'wasteHandovers',
      id: result.updatedHandover.id,
      mode: 'merge',
      data: result.updatedHandover,
    },
    ...result.updatedCollections.map((c) => ({
      collection: 'wasteCollections',
      id: c.id,
      mode: 'merge' as const,
      data: c,
    })),
  ];
  return executeAtomicTransaction(`wasteDisposals/${result.disposal.id}`, writes);
}

export async function updateWasteHandoverExceptionAtomicInFirestore(result: {
  updatedHandover: any;
  updatedCollections: any[];
  exceptionRecord?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    {
      collection: 'wasteHandovers',
      id: result.updatedHandover.id,
      mode: 'merge',
      data: result.updatedHandover,
    },
    ...result.updatedCollections.map((c) => ({
      collection: 'wasteCollections',
      id: c.id,
      mode: 'merge' as const,
      data: c,
    })),
  ];
  if (result.exceptionRecord) {
    writes.push({
      collection: 'wasteExceptions',
      id: result.exceptionRecord.id,
      mode: 'merge',
      data: result.exceptionRecord,
    });
  }
  return executeAtomicTransaction(`wasteHandovers/${result.updatedHandover.id}`, writes);
}

export const listBranchEmergencyProfilesFromFirestore = makeListReader<any>(
  'emergencyPreparednessProfiles',
  50
);
export const saveBranchEmergencyProfileInFirestore = makeRecordSaver(
  'emergencyPreparednessProfiles',
  true
);
export const listEmergencyEquipmentFromFirestore = makeListReader<any>('emergencyEquipment', 250);
export const saveEmergencyEquipmentInFirestore = makeRecordSaver('emergencyEquipment', true);
export const listFireSafetyInspectionsFromFirestore = makeListReader<any>('fireSafetyInspections', 250);
export const saveFireSafetyInspectionInFirestore = makeRecordSaver('fireSafetyInspections', true);
export const listEmergencyIncidentsFromFirestore = makeListReader<any>('emergencyIncidents', 250);
export const saveEmergencyIncidentInFirestore = makeRecordSaver('emergencyIncidents', true);
export const listEmergencyDrillsFromFirestore = makeListReader<any>('emergencyDrills', 200);
export const saveEmergencyDrillInFirestore = makeRecordSaver('emergencyDrills', true);
export const listStaffSafetyTrainingFromFirestore = makeListReader<any>('staffSafetyTraining', 250);
export const saveStaffSafetyTrainingInFirestore = makeRecordSaver('staffSafetyTraining', true);
export const listSafetyCorrectiveActionsFromFirestore = makeListReader<any>(
  'safetyCorrectiveActions',
  250
);
export const saveSafetyCorrectiveActionInFirestore = makeRecordSaver('safetyCorrectiveActions', true);

export async function flagEmergencyEquipmentDeficiencyAtomicInFirestore(result: {
  updatedEquipment: any;
  maintenanceRequest: any;
}): Promise<boolean> {
  return executeAtomicTransaction(`emergencyEquipment/${result.updatedEquipment.id}`, [
    {
      collection: 'emergencyEquipment',
      id: result.updatedEquipment.id,
      mode: 'merge',
      data: result.updatedEquipment,
    },
    {
      collection: 'maintenanceRequests',
      id: result.maintenanceRequest.id,
      mode: 'createOnly',
      data: result.maintenanceRequest,
    },
  ]);
}

export async function verifyFireSafetyInspectionAtomicInFirestore(result: {
  verifiedInspection: any;
  updatedEquipmentList: any[];
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    {
      collection: 'fireSafetyInspections',
      id: result.verifiedInspection.id,
      mode: 'merge',
      data: result.verifiedInspection,
    },
    ...(result.updatedEquipmentList || []).map((eq) => ({
      collection: 'emergencyEquipment',
      id: eq.id,
      mode: 'merge' as const,
      data: eq,
    })),
  ];
  return executeAtomicTransaction(`fireSafetyInspections/${result.verifiedInspection.id}`, writes);
}

export async function createSafetyCorrectiveActionAtomicInFirestore(params: {
  action: any;
  updatedInspection?: any;
  updatedIncident?: any;
  updatedDrill?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    { collection: 'safetyCorrectiveActions', id: params.action.id, mode: 'createOnly', data: params.action },
  ];
  if (params.updatedInspection) {
    writes.push({
      collection: 'fireSafetyInspections',
      id: params.updatedInspection.id,
      mode: 'merge',
      data: params.updatedInspection,
    });
  }
  if (params.updatedIncident) {
    writes.push({
      collection: 'emergencyIncidents',
      id: params.updatedIncident.id,
      mode: 'merge',
      data: params.updatedIncident,
    });
  }
  if (params.updatedDrill) {
    writes.push({
      collection: 'emergencyDrills',
      id: params.updatedDrill.id,
      mode: 'merge',
      data: params.updatedDrill,
    });
  }
  return executeAtomicTransaction(`safetyCorrectiveActions/${params.action.id}`, writes);
}

export const listIpcPoliciesFromFirestore = makeListReader<any>('infectionControlPolicies', 150);
export const saveIpcPolicyInFirestore = makeRecordSaver('infectionControlPolicies', true);
export const listHandHygieneObservationsFromFirestore = makeListReader<any>(
  'handHygieneObservations',
  300
);
export const saveHandHygieneObservationInFirestore = makeRecordSaver('handHygieneObservations', true);
export const listCleaningSchedulesFromFirestore = makeListReader<any>('cleaningSchedules', 200);
export const saveCleaningScheduleInFirestore = makeRecordSaver('cleaningSchedules', true);
export const listCleaningTasksFromFirestore = makeListReader<any>('cleaningTasks', 350);
export const saveCleaningTaskInFirestore = makeRecordSaver('cleaningTasks', true);

export async function completeCleaningTaskAtomicInFirestore(params: {
  completedTask: any;
  updatedSchedule?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    { collection: 'cleaningTasks', id: params.completedTask.id, mode: 'merge', data: params.completedTask },
  ];
  if (params.updatedSchedule) {
    writes.push({
      collection: 'cleaningSchedules',
      id: params.updatedSchedule.id,
      mode: 'merge',
      data: params.updatedSchedule,
    });
  }
  return executeAtomicTransaction(`cleaningTasks/${params.completedTask.id}`, writes);
}

export const listEquipmentDisinfectionsFromFirestore = makeListReader<any>(
  'equipmentDisinfections',
  250
);
export const saveEquipmentDisinfectionInFirestore = makeRecordSaver('equipmentDisinfections', true);

export async function recordEquipmentDisinfectionWithMaintenanceAtomicInFirestore(result: {
  disinfectionRecord: any;
  maintenanceRequest?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    {
      collection: 'equipmentDisinfections',
      id: result.disinfectionRecord.id,
      mode: 'createOnly',
      data: result.disinfectionRecord,
    },
  ];
  if (result.maintenanceRequest) {
    writes.push({
      collection: 'maintenanceRequests',
      id: result.maintenanceRequest.id,
      mode: 'createOnly',
      data: result.maintenanceRequest,
    });
  }
  return executeAtomicTransaction(`equipmentDisinfections/${result.disinfectionRecord.id}`, writes);
}

export const listIpcIncidentsFromFirestore = makeListReader<any>('infectionControlIncidents', 250);
export const saveIpcIncidentInFirestore = makeRecordSaver('infectionControlIncidents', true);
export const listIpcCorrectiveActionsFromFirestore = makeListReader<any>('ipcCorrectiveActions', 250);
export const saveIpcCorrectiveActionInFirestore = makeRecordSaver('ipcCorrectiveActions', true);

export async function createIpcCorrectiveActionAtomicInFirestore(params: {
  action: any;
  updatedIncident?: any;
  updatedAudit?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    { collection: 'ipcCorrectiveActions', id: params.action.id, mode: 'createOnly', data: params.action },
  ];
  if (params.updatedIncident) {
    writes.push({
      collection: 'infectionControlIncidents',
      id: params.updatedIncident.id,
      mode: 'merge',
      data: params.updatedIncident,
    });
  }
  if (params.updatedAudit) {
    writes.push({
      collection: 'infectionControlAudits',
      id: params.updatedAudit.id,
      mode: 'merge',
      data: params.updatedAudit,
    });
  }
  return executeAtomicTransaction(`ipcCorrectiveActions/${params.action.id}`, writes);
}

export const listStaffIpcTrainingFromFirestore = makeListReader<any>('staffIpcTraining', 250);
export const saveStaffIpcTrainingInFirestore = makeRecordSaver('staffIpcTraining', true);
export const listIpcAuditsFromFirestore = makeListReader<any>('infectionControlAudits', 250);
export const saveIpcAuditInFirestore = makeRecordSaver('infectionControlAudits', true);

// =============================================================================
// QUALITY MANAGEMENT, LEGAL DOCUMENTS & PROCUREMENT
// =============================================================================

export const listQualityIndicatorsFromFirestore = makeListReader<any>('qualityIndicators', 200);
export const saveQualityIndicatorInFirestore = makeRecordSaver('qualityIndicators', true);
export const listQualityIndicatorResultsFromFirestore = makeListReader<any>(
  'qualityIndicatorResults',
  500
);
export const saveQualityIndicatorResultInFirestore = makeRecordSaver('qualityIndicatorResults', true);
export const listSafetyInvestigationsFromFirestore = makeListReader<any>('safetyInvestigations', 250);
export const saveSafetyInvestigationInFirestore = makeRecordSaver('safetyInvestigations', true);
export const createSafetyInvestigationAtomicInFirestore = makeRecordSaver('safetyInvestigations', false);
export const listQualityCapasFromFirestore = makeListReader<any>('qualityCapaPlans', 300);
export const saveQualityCapaInFirestore = makeRecordSaver('qualityCapaPlans', true);

export async function createQualityCapaAtomicInFirestore(params: {
  capa: any;
  updatedInvestigation?: any;
  updatedReview?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    { collection: 'qualityCapaPlans', id: params.capa.id, mode: 'createOnly', data: params.capa },
  ];
  if (params.updatedInvestigation) {
    writes.push({
      collection: 'safetyInvestigations',
      id: params.updatedInvestigation.id,
      mode: 'merge',
      data: params.updatedInvestigation,
    });
  }
  if (params.updatedReview) {
    writes.push({
      collection: 'qualityManagementReviews',
      id: params.updatedReview.id,
      mode: 'merge',
      data: params.updatedReview,
    });
  }
  return executeAtomicTransaction(`qualityCapaPlans/${params.capa.id}`, writes);
}

export const verifyQualityCapaAtomicInFirestore = makeRecordSaver('qualityCapaPlans', true);
export const listQualityProjectsFromFirestore = makeListReader<any>('qualityImprovementProjects', 200);
export const saveQualityProjectInFirestore = makeRecordSaver('qualityImprovementProjects', true);
export const listQualityManagementReviewsFromFirestore = makeListReader<any>(
  'qualityManagementReviews',
  150
);
export const saveQualityManagementReviewInFirestore = makeRecordSaver('qualityManagementReviews', true);

export const listLegalDocumentCategoriesFromFirestore = makeListReader<any>(
  'legalDocumentCategories',
  150
);
export const saveLegalDocumentCategoryInFirestore = makeRecordSaver('legalDocumentCategories', true);
export const listLegalDocumentsFromFirestore = makeListReader<any>('legalDocuments', 400);
export const saveLegalDocumentInFirestore = makeRecordSaver('legalDocuments', true);
export const createLegalDocumentAtomicInFirestore = makeRecordSaver('legalDocuments', false);
export const verifyLegalDocumentAtomicInFirestore = makeRecordSaver('legalDocuments', true);

export async function issueRenewedLegalDocumentAtomicInFirestore(params: {
  preservedPreviousDocument: any;
  renewedNewDocument: any;
  completedRenewalTask?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    {
      collection: 'legalDocuments',
      id: params.preservedPreviousDocument.id,
      mode: 'merge',
      data: params.preservedPreviousDocument,
    },
    {
      collection: 'legalDocuments',
      id: params.renewedNewDocument.id,
      mode: 'createOnly',
      data: params.renewedNewDocument,
    },
  ];
  if (params.completedRenewalTask) {
    writes.push({
      collection: 'legalRenewalTasks',
      id: params.completedRenewalTask.id,
      mode: 'merge',
      data: params.completedRenewalTask,
    });
  }
  return executeAtomicTransaction(`legalDocuments/${params.renewedNewDocument.id}`, writes);
}

export const listLegalRenewalTasksFromFirestore = makeListReader<any>('legalRenewalTasks', 300);
export const saveLegalRenewalTaskInFirestore = makeRecordSaver('legalRenewalTasks', true);
export const createLegalRenewalAtomicInFirestore = makeRecordSaver('legalRenewalTasks', false);
export const listRegulatoryRequirementsFromFirestore = makeListReader<any>(
  'regulatoryRequirements',
  300
);
export const saveRegulatoryRequirementInFirestore = makeRecordSaver('regulatoryRequirements', true);

export const listProcurementRequestsFromFirestore = makeListReader<any>('procurementRequests', 300);
export const createProcurementRequestAtomicInFirestore = makeRecordSaver('procurementRequests', false);
export const saveProcurementRequestInFirestore = makeRecordSaver('procurementRequests', true);
export const approveProcurementRequestAtomicInFirestore = makeRecordSaver('procurementRequests', true);

export async function convertProcurementRequestToPoAtomicInFirestore(params: {
  updatedRequest: any;
  purchaseOrder: any;
}): Promise<boolean> {
  return executeAtomicTransaction(`procurementRequests/${params.updatedRequest.id}`, [
    {
      collection: 'procurementRequests',
      id: params.updatedRequest.id,
      mode: 'merge',
      data: params.updatedRequest,
    },
    {
      collection: 'purchases',
      id: params.purchaseOrder.id,
      mode: 'createOnly',
      data: params.purchaseOrder,
    },
  ]);
}

export const listProcurementQuotationsFromFirestore = makeListReader<any>('procurementQuotations', 300);
export const saveProcurementQuotationInFirestore = makeRecordSaver('procurementQuotations', true);
export const listProcurementApprovalPoliciesFromFirestore = makeListReader<any>(
  'procurementApprovalPolicies',
  50
);
export const saveProcurementApprovalPolicyInFirestore = makeRecordSaver(
  'procurementApprovalPolicies',
  true
);
export const listProcurementBudgetsFromFirestore = makeListReader<any>('procurementBudgets', 100);
export const saveProcurementBudgetInFirestore = makeRecordSaver('procurementBudgets', true);
export const listVendorPerformanceObservationsFromFirestore = makeListReader<any>(
  'vendorPerformanceObservations',
  300
);
export const saveVendorPerformanceObservationInFirestore = makeRecordSaver(
  'vendorPerformanceObservations',
  true
);

// =============================================================================
// FINANCIAL OPERATIONS, PAYROLL & IT INFRASTRUCTURE
// =============================================================================

export const listCashRegisterSessionsFromFirestore = makeListReader<any>('cashRegisterSessions', 300);
export const createCashRegisterSessionAtomicInFirestore = makeRecordSaver(
  'cashRegisterSessions',
  false
);
export async function updateCashRegisterSessionAtomicInFirestore(
  session: any,
  _mode?: string
): Promise<boolean> {
  return writeSingleDoc('cashRegisterSessions', session.id, session, OperationType.UPDATE, true);
}

export const listPaymentReconciliationsFromFirestore = makeListReader<any>(
  'paymentReconciliations',
  300
);
export const createPaymentReconciliationAtomicInFirestore = makeRecordSaver(
  'paymentReconciliations',
  false
);
export const updatePaymentReconciliationAtomicInFirestore = makeRecordSaver(
  'paymentReconciliations',
  true
);
export const listReceivableFollowUpsFromFirestore = makeListReader<any>('receivableFollowUps', 400);
export const createReceivableFollowUpInFirestore = makeRecordSaver('receivableFollowUps', false);
export const listFinancialAdjustmentsFromFirestore = makeListReader<any>('financialAdjustments', 400);
export const createFinancialAdjustmentAtomicInFirestore = makeRecordSaver(
  'financialAdjustments',
  false
);

export async function recordFinancialSupplierPaymentAtomicInFirestore(params: {
  payment: any;
  nextSupplierBalanceDue?: number;
  updatedPurchaseInvoice?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    { collection: 'supplierPayments', id: params.payment.id, mode: 'createOnly', data: params.payment },
  ];
  if (params.payment.supplierId && params.nextSupplierBalanceDue !== undefined) {
    writes.push({
      collection: 'suppliers',
      id: params.payment.supplierId,
      mode: 'update',
      data: { balanceDue: params.nextSupplierBalanceDue, updatedAt: new Date().toISOString() },
    });
  }
  if (params.updatedPurchaseInvoice) {
    writes.push({
      collection: 'purchaseInvoices',
      id: params.updatedPurchaseInvoice.id,
      mode: 'merge',
      data: params.updatedPurchaseInvoice,
    });
  }
  return executeAtomicTransaction(`supplierPayments/${params.payment.id}`, writes);
}

export const listCompensationStructuresFromFirestore = makeListReader<any>(
  'staffCompensationStructures',
  300
);

export async function saveCompensationStructureRevisionAtomicInFirestore(params: {
  newStructure: any;
  supersededStructure?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    {
      collection: 'staffCompensationStructures',
      id: params.newStructure.id,
      mode: 'createOnly',
      data: params.newStructure,
    },
  ];
  if (params.supersededStructure) {
    writes.push({
      collection: 'staffCompensationStructures',
      id: params.supersededStructure.id,
      mode: 'merge',
      data: params.supersededStructure,
    });
  }
  return executeAtomicTransaction(`staffCompensationStructures/${params.newStructure.id}`, writes);
}

export const listPayrollPoliciesFromFirestore = makeListReader<any>('payrollPolicies', 50);
export const savePayrollPolicyInFirestore = makeRecordSaver('payrollPolicies', true);
export const listPayrollPeriodsFromFirestore = makeListReader<any>('payrollPeriods', 200);
export const savePayrollPeriodInFirestore = makeRecordSaver('payrollPeriods', true);
export const listPayrollRunsFromFirestore = makeListReader<any>('payrollRuns', 400);
export const createPayrollRunAtomicInFirestore = makeRecordSaver('payrollRuns', false);
export const updatePayrollRunAtomicInFirestore = makeRecordSaver('payrollRuns', true);
export const listPayrollCorrectionsFromFirestore = makeListReader<any>('payrollCorrections', 300);

export async function createPayrollCorrectionAtomicInFirestore(params: {
  correction: any;
  updatedRun?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    {
      collection: 'payrollCorrections',
      id: params.correction.id,
      mode: 'createOnly',
      data: params.correction,
    },
  ];
  if (params.updatedRun) {
    writes.push({ collection: 'payrollRuns', id: params.updatedRun.id, mode: 'merge', data: params.updatedRun });
  }
  return executeAtomicTransaction(`payrollCorrections/${params.correction.id}`, writes);
}

export const listEmployeePayslipsFromFirestore = makeListReader<any>('employeePayslips', 400);

export async function createEmployeePayslipAtomicInFirestore(params: {
  payslip: any;
  updatedRun?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    { collection: 'employeePayslips', id: params.payslip.id, mode: 'createOnly', data: params.payslip },
  ];
  if (params.updatedRun) {
    writes.push({ collection: 'payrollRuns', id: params.updatedRun.id, mode: 'merge', data: params.updatedRun });
  }
  return executeAtomicTransaction(`employeePayslips/${params.payslip.id}`, writes);
}

export async function recordPayrollPaymentAtomicInFirestore(params: {
  salaryPayment: any;
  updatedRun?: any;
  updatedPayslip?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    {
      collection: 'salaryPayments',
      id: params.salaryPayment.id,
      mode: 'createOnly',
      data: params.salaryPayment,
    },
  ];
  if (params.updatedRun) {
    writes.push({ collection: 'payrollRuns', id: params.updatedRun.id, mode: 'merge', data: params.updatedRun });
  }
  if (params.updatedPayslip) {
    writes.push({
      collection: 'employeePayslips',
      id: params.updatedPayslip.id,
      mode: 'merge',
      data: params.updatedPayslip,
    });
  }
  return executeAtomicTransaction(`salaryPayments/${params.salaryPayment.id}`, writes);
}

export const listSoftwareLicensesFromFirestore = makeListReader<any>('itSoftwareLicenses', 200);
export const saveSoftwareLicenseAtomicInFirestore = async (
  license: any,
  isNew?: boolean
): Promise<boolean> => writeSingleDoc('itSoftwareLicenses', license.id, license, OperationType.WRITE, !isNew);
export const listItGovernancePoliciesFromFirestore = makeListReader<any>('itGovernancePolicies', 100);
export const saveItGovernancePolicyInFirestore = makeRecordSaver('itGovernancePolicies', true);
export const listItSupportTicketsFromFirestore = makeListReader<any>('itSupportRequests', 300);
export const saveItSupportTicketAtomicInFirestore = async (
  ticket: any,
  isNew?: boolean
): Promise<boolean> => writeSingleDoc('itSupportRequests', ticket.id, ticket, OperationType.WRITE, !isNew);
export const listItDeviceAssignmentsFromFirestore = makeListReader<any>('itDeviceAssignments', 300);

export async function assignItDeviceAtomicInFirestore(params: {
  assignment: any;
  updatedAsset: any;
}): Promise<boolean> {
  return executeAtomicTransaction(`itDeviceAssignments/${params.assignment.id}`, [
    {
      collection: 'itDeviceAssignments',
      id: params.assignment.id,
      mode: 'createOnly',
      data: params.assignment,
    },
    {
      collection: 'clinicAssets',
      id: params.updatedAsset.id,
      mode: 'merge',
      data: params.updatedAsset,
    },
  ]);
}

export async function returnItDeviceAtomicInFirestore(params: {
  updatedAssignment: any;
  updatedAsset: any;
}): Promise<boolean> {
  return executeAtomicTransaction(`itDeviceAssignments/${params.updatedAssignment.id}`, [
    {
      collection: 'itDeviceAssignments',
      id: params.updatedAssignment.id,
      mode: 'merge',
      data: params.updatedAssignment,
    },
    {
      collection: 'clinicAssets',
      id: params.updatedAsset.id,
      mode: 'merge',
      data: params.updatedAsset,
    },
  ]);
}

export async function transferItDeviceAtomicInFirestore(params: {
  closedAssignment: any;
  newAssignment: any;
  updatedAsset: any;
}): Promise<boolean> {
  return executeAtomicTransaction(`itDeviceAssignments/${params.newAssignment.id}`, [
    {
      collection: 'itDeviceAssignments',
      id: params.closedAssignment.id,
      mode: 'merge',
      data: params.closedAssignment,
    },
    {
      collection: 'itDeviceAssignments',
      id: params.newAssignment.id,
      mode: 'createOnly',
      data: params.newAssignment,
    },
    {
      collection: 'clinicAssets',
      id: params.updatedAsset.id,
      mode: 'merge',
      data: params.updatedAsset,
    },
  ]);
}

export const listItReminderDispatchesFromFirestore = makeListReader<any>('itReminderDispatches', 200);
export const recordItReminderDispatchAtomicInFirestore = makeRecordSaver(
  'itReminderDispatches',
  false
);

// =============================================================================
// SECURITY, PRIVACY, CONTINUITY, CLINICAL GOVERNANCE, HR & WORKFORCE
// =============================================================================

export const saveSecurityEventInFirestore = makeRecordSaver('securityEvents', true);
export const listSecurityEventsFromFirestore = makeListReader<any>('securityEvents', 250);
export const saveSecurityIncidentInFirestore = makeRecordSaver('securityIncidents', true);
export const listSecurityIncidentsFromFirestore = makeListReader<any>('securityIncidents', 200);
export const saveStaffAccessReviewCycleInFirestore = makeRecordSaver('staffAccessReviews', true);
export const listStaffAccessReviewCyclesFromFirestore = makeListReader<any>('staffAccessReviews', 100);

export const savePatientPrivacyPreferencesInFirestore = makeRecordSaver(
  'patientPrivacyPreferences',
  true
);
export const listPatientPrivacyPreferencesFromFirestore = makeListReader<any>(
  'patientPrivacyPreferences',
  250
);
export const savePatientDataRequestAtomicInFirestore = makeRecordSaver('patientDataRequests', true);
export const listPatientDataRequestsFromFirestore = makeListReader<any>('patientDataRequests', 250);
export const saveDataDisclosureAtomicInFirestore = makeRecordSaver('dataDisclosures', true);
export const listDataDisclosuresFromFirestore = makeListReader<any>('dataDisclosures', 250);
export const saveRetentionPolicyAtomicInFirestore = makeRecordSaver('dataRetentionPolicies', true);
export const listRetentionPoliciesFromFirestore = makeListReader<any>('dataRetentionPolicies', 100);
export const saveRetentionHoldInFirestore = makeRecordSaver('retentionHolds', true);
export const listRetentionHoldsFromFirestore = makeListReader<any>('retentionHolds', 200);
export const recordRetentionReviewDecisionInFirestore = makeRecordSaver(
  'retentionReviewDecisions',
  false
);
export const listRetentionReviewDecisionsFromFirestore = makeListReader<any>(
  'retentionReviewDecisions',
  200
);
export const savePrivacyIncidentAtomicInFirestore = makeRecordSaver('privacyIncidents', true);
export const listPrivacyIncidentsFromFirestore = makeListReader<any>('privacyIncidents', 200);

export const saveBackupPolicyAtomicInFirestore = makeRecordSaver('backupPolicies', true);
export const listBackupPoliciesFromFirestore = makeListReader<any>('backupPolicies', 100);
export const saveBackupExecutionJobAtomicInFirestore = makeRecordSaver('backupJobs', true);
export const listBackupExecutionJobsFromFirestore = makeListReader<any>('backupJobs', 200);
export const saveDrPlanAtomicInFirestore = makeRecordSaver('drPlans', true);
export const listDrPlansFromFirestore = makeListReader<any>('drPlans', 100);
export const saveRecoveryDrillAtomicInFirestore = makeRecordSaver('recoveryDrills', true);
export const listRecoveryDrillsFromFirestore = makeListReader<any>('recoveryDrills', 150);
export const saveContinuityIncidentAtomicInFirestore = makeRecordSaver('continuityIncidents', true);
export const listContinuityIncidentsFromFirestore = makeListReader<any>('continuityIncidents', 200);

export const savePatientVisitInstructionInFirestore = makeRecordSaver(
  'patientVisitInstructions',
  true
);
export const listPatientVisitInstructionsFromFirestore = makeListReader<any>(
  'patientVisitInstructions',
  150
);
export const saveWaitingRoomDisplayConfigInFirestore = makeRecordSaver(
  'waitingRoomDisplayConfigs',
  true
);
export const listWaitingRoomDisplayConfigsFromFirestore = makeListReader<any>(
  'waitingRoomDisplayConfigs',
  50
);
export const saveClinicalDocumentationTemplateInFirestore = makeRecordSaver(
  'clinicalDocumentationTemplates',
  true
);
export const listClinicalDocumentationTemplatesFromFirestore = makeListReader<any>(
  'clinicalDocumentationTemplates',
  100
);
export const listClinicalKnowledgeDocsFromFirestore = makeListReader<any>('clinicalKnowledgeDocs', 300);
export const saveClinicalKnowledgeDocInFirestore = makeRecordSaver('clinicalKnowledgeDocs', true);

export const listPatientSafetyIncidentsFromFirestore = makeListReader<any>(
  'patientSafetyIncidents',
  300
);
export const listPatientSafetyCapasFromFirestore = makeListReader<any>('patientSafetyCapas', 400);
export const savePatientSafetyIncidentInFirestore = makeRecordSaver('patientSafetyIncidents', true);

export async function createOrUpdateSafetyCapaAtomicInFirestore(params: {
  capa: any;
  updatedIncident?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    { collection: 'patientSafetyCapas', id: params.capa.id, mode: 'merge', data: params.capa },
  ];
  if (params.updatedIncident) {
    writes.push({
      collection: 'patientSafetyIncidents',
      id: params.updatedIncident.id,
      mode: 'merge',
      data: params.updatedIncident,
    });
  }
  return executeAtomicTransaction(`patientSafetyCapas/${params.capa.id}`, writes);
}

export const listClinicalHandoversFromFirestore = makeListReader<any>('clinicalHandovers', 300);
export const saveClinicalHandoverInFirestore = makeRecordSaver('clinicalHandovers', true);

export async function acknowledgeHandoverWithTasksAtomicInFirestore(params: {
  updatedHandover: any;
  updatedTasks?: any[];
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    {
      collection: 'clinicalHandovers',
      id: params.updatedHandover.id,
      mode: 'merge',
      data: params.updatedHandover,
    },
    ...(params.updatedTasks || []).map((t) => ({
      collection: 'workflowTasks',
      id: t.id,
      mode: 'merge' as const,
      data: t,
    })),
  ];
  return executeAtomicTransaction(`clinicalHandovers/${params.updatedHandover.id}`, writes);
}

export const fetchPatientSafetyAlertsFromFirestore = makeListReader<any>('patientSafetyAlerts', 400);
export const savePatientSafetyAlertInFirestore = makeRecordSaver('patientSafetyAlerts', true);
export const fetchClinicalQualityIndicatorsFromFirestore = makeListReader<any>(
  'clinicalQualityIndicators',
  200
);
export const saveClinicalQualityIndicatorInFirestore = makeRecordSaver(
  'clinicalQualityIndicators',
  true
);
export const fetchClinicalQualityAuditsFromFirestore = makeListReader<any>(
  'clinicalQualityAudits',
  300
);
export const saveClinicalQualityAuditInFirestore = makeRecordSaver('clinicalQualityAudits', true);
export const fetchClinicalQualityPlansFromFirestore = makeListReader<any>(
  'clinicalQualityImprovementPlans',
  300
);
export const saveClinicalQualityPlanInFirestore = makeRecordSaver(
  'clinicalQualityImprovementPlans',
  true
);

export const fetchClinicalGovernancePoliciesFromFirestore = makeListReader<any>(
  'clinicalGovernancePolicies',
  200
);
export const saveClinicalGovernancePolicyInFirestore = makeRecordSaver(
  'clinicalGovernancePolicies',
  true
);
export const fetchGovernanceCommitteesFromFirestore = makeListReader<any>('governanceCommittees', 100);
export const saveGovernanceCommitteeInFirestore = makeRecordSaver('governanceCommittees', true);
export const fetchCommitteeMeetingsFromFirestore = makeListReader<any>('committeeMeetings', 250);
export const saveCommitteeMeetingInFirestore = makeRecordSaver('committeeMeetings', true);
export const fetchInternalComplianceReviewsFromFirestore = makeListReader<any>(
  'internalComplianceReviews',
  250
);
export const saveInternalComplianceReviewInFirestore = makeRecordSaver(
  'internalComplianceReviews',
  true
);
export const fetchStaffPolicyAcknowledgementsFromFirestore = makeListReader<any>(
  'staffPolicyAcknowledgements',
  400
);
export const saveStaffPolicyAcknowledgementInFirestore = makeRecordSaver(
  'staffPolicyAcknowledgements',
  true
);
export const fetchGovernanceActionsFromFirestore = makeListReader<any>('governanceActions', 300);
export const saveGovernanceActionInFirestore = makeRecordSaver('governanceActions', true);

export const fetchStaffTrainingRecordsFromFirestore = makeListReader<any>('staffTrainingRecords', 250);
export const saveStaffTrainingRecordInFirestore = makeRecordSaver('staffTrainingRecords', true);
export const fetchStaffTrainingAssignmentsFromFirestore = makeListReader<any>(
  'staffTrainingAssignments',
  300
);
export const saveStaffTrainingAssignmentInFirestore = makeRecordSaver(
  'staffTrainingAssignments',
  true
);
export const fetchStaffCompetencyRecordsFromFirestore = makeListReader<any>(
  'staffCompetencyRecords',
  300
);
export const saveStaffCompetencyRecordInFirestore = makeRecordSaver('staffCompetencyRecords', true);
export const fetchInternalTrainingCertificatesFromFirestore = makeListReader<any>(
  'internalTrainingCertificates',
  300
);
export const saveInternalTrainingCertificateInFirestore = makeRecordSaver(
  'internalTrainingCertificates',
  true
);
export const fetchStaffCredentialsFromFirestore = makeListReader<any>('staffCredentials', 250);
export const saveStaffCredentialInFirestore = makeRecordSaver('staffCredentials', true);
export const fetchStaffCredentialRenewalsFromFirestore = makeListReader<any>(
  'staffCredentialRenewals',
  250
);
export const saveStaffCredentialRenewalInFirestore = makeRecordSaver('staffCredentialRenewals', true);

export const fetchWorkforceShiftsFromFirestore = makeListReader<any>('workforceShifts', 500);
export const saveWorkforceShiftInFirestore = makeRecordSaver('workforceShifts', true);
export const fetchWorkforceRostersFromFirestore = makeListReader<any>('workforceRosters', 200);
export const saveWorkforceRosterInFirestore = makeRecordSaver('workforceRosters', true);
export const fetchWorkforceCoverageTargetsFromFirestore = makeListReader<any>(
  'workforceCoverageTargets',
  200
);
export const saveWorkforceCoverageTargetInFirestore = makeRecordSaver(
  'workforceCoverageTargets',
  true
);
export const fetchShiftSwapRequestsFromFirestore = makeListReader<any>('shiftSwapRequests', 300);
export const saveShiftSwapRequestInFirestore = makeRecordSaver('shiftSwapRequests', true);

export const fetchAppraisalCyclesFromFirestore = makeListReader<any>('appraisalCycles', 100);
export const saveAppraisalCycleInFirestore = makeRecordSaver('appraisalCycles', true);
export const fetchStaffAppraisalsFromFirestore = makeListReader<any>('staffAppraisals', 300);
export const saveStaffAppraisalInFirestore = makeRecordSaver('staffAppraisals', true);
export const fetchStaffDevelopmentGoalsFromFirestore = makeListReader<any>(
  'staffDevelopmentGoals',
  300
);
export const saveStaffDevelopmentGoalInFirestore = makeRecordSaver('staffDevelopmentGoals', true);
export const fetchStaffRecognitionSupportFromFirestore = makeListReader<any>(
  'staffRecognitionSupport',
  300
);
export const saveStaffRecognitionSupportInFirestore = makeRecordSaver('staffRecognitionSupport', true);

export const fetchStaffWellnessProgramsFromFirestore = makeListReader<any>('staffWellnessPrograms', 150);
export const saveStaffWellnessProgramInFirestore = makeRecordSaver('staffWellnessPrograms', true);
export const fetchStaffWellnessParticipationsFromFirestore = makeListReader<any>(
  'staffWellnessParticipations',
  300
);
export const saveStaffWellnessParticipationInFirestore = makeRecordSaver(
  'staffWellnessParticipations',
  true
);
export async function fetchOccupationalHealthRecordsFromFirestore(
  maxResults = 250,
  role?: string,
  uid?: string,
  occupationalHealthAuthorized?: boolean,
  _safetyOfficerAuthorized?: boolean
): Promise<any[]> {
  if (role === 'Admin' || occupationalHealthAuthorized) {
    return fetchBoundedCollection('occupationalHealthRecords', maxResults);
  }
  if (!uid) return [];
  return fetchBoundedCollection('occupationalHealthRecords', maxResults, [
    where('staffUid', '==', uid),
  ]);
}
export const saveOccupationalHealthRecordInFirestore = makeRecordSaver(
  'occupationalHealthRecords',
  true
);
export async function fetchOccupationalHealthConfidentialFromFirestore(
  maxResults = 250,
  _role?: string,
  _uid?: string,
  occupationalHealthAuthorized?: boolean
): Promise<any[]> {
  if (!occupationalHealthAuthorized) return [];
  return fetchBoundedCollection('occupationalHealthConfidential', maxResults);
}
export const saveOccupationalHealthConfidentialInFirestore = makeRecordSaver(
  'occupationalHealthConfidential',
  true
);
export async function fetchWorkplaceExposureIncidentsFromFirestore(
  maxResults = 300,
  role?: string,
  uid?: string,
  safetyOfficerAuthorized?: boolean,
  occupationalHealthAuthorized?: boolean
): Promise<any[]> {
  if (role === 'Admin' || safetyOfficerAuthorized || occupationalHealthAuthorized) {
    return fetchBoundedCollection('workplaceExposureIncidents', maxResults);
  }
  if (!uid) return [];
  return fetchBoundedCollection('workplaceExposureIncidents', maxResults, [
    where('reportedByUid', '==', uid),
  ]);
}
export const saveWorkplaceExposureIncidentInFirestore = makeRecordSaver(
  'workplaceExposureIncidents',
  true
);
export const fetchWorkplaceSafetyInspectionsFromFirestore = makeListReader<any>(
  'workplaceSafetyInspections',
  250
);
export const saveWorkplaceSafetyInspectionInFirestore = makeRecordSaver(
  'workplaceSafetyInspections',
  true
);
export const fetchWorkloadFatiguePoliciesFromFirestore = makeListReader<any>(
  'workloadFatiguePolicies',
  20
);
export const saveWorkloadFatiguePolicyInFirestore = makeRecordSaver('workloadFatiguePolicies', true);
export async function fetchStaffWellnessSupportRequestsFromFirestore(
  maxResults = 250,
  role?: string,
  uid?: string,
  _safetyOfficerAuthorized?: boolean,
  _occupationalHealthAuthorized?: boolean
): Promise<any[]> {
  if (role === 'Admin') {
    return fetchBoundedCollection('staffWellnessSupportRequests', maxResults);
  }
  if (!uid) return [];
  return fetchBoundedCollection('staffWellnessSupportRequests', maxResults, [
    where('staffUid', '==', uid),
  ]);
}
export const saveStaffWellnessSupportRequestInFirestore = makeRecordSaver(
  'staffWellnessSupportRequests',
  true
);

// =============================================================================
// EDUCATION, PREVENTIVE CARE, FINANCIAL ASSISTANCE, INSURANCE & TRANSPORT
// =============================================================================

export const fetchPatientEducationResourcesFromFirestore = makeListReader<any>(
  'patientEducationResources',
  250
);
export const savePatientEducationResourceInFirestore = makeRecordSaver(
  'patientEducationResources',
  true
);
export const fetchPatientEducationSharesFromFirestore = makeListReader<any>(
  'patientEducationShares',
  300
);
export const savePatientEducationShareInFirestore = makeRecordSaver('patientEducationShares', true);
export const fetchPatientEducationBookmarksFromFirestore = makeListReader<any>(
  'patientEducationBookmarks',
  400
);
export const savePatientEducationBookmarkInFirestore = makeRecordSaver(
  'patientEducationBookmarks',
  true
);
export const fetchPatientEducationFeedbackFromFirestore = makeListReader<any>(
  'patientEducationFeedback',
  300
);
export const savePatientEducationFeedbackInFirestore = makeRecordSaver(
  'patientEducationFeedback',
  true
);

export const fetchPreventiveCareProgrammesFromFirestore = makeListReader<any>(
  'preventiveCareProgrammes',
  150
);
export const savePreventiveCareProgrammeInFirestore = makeRecordSaver(
  'preventiveCareProgrammes',
  true
);
export const fetchPreventiveCareParticipationsFromFirestore = makeListReader<any>(
  'preventiveCareParticipations',
  300
);
export const savePreventiveCareParticipationInFirestore = makeRecordSaver(
  'preventiveCareParticipations',
  true
);
export const fetchPreventiveCareRemindersFromFirestore = makeListReader<any>(
  'preventiveCareReminders',
  300
);
export const savePreventiveCareReminderInFirestore = makeRecordSaver('preventiveCareReminders', true);

export const fetchFinancialAssistanceProgramsFromFirestore = makeListReader<any>(
  'financialAssistancePrograms',
  150
);
export const saveFinancialAssistanceProgramInFirestore = makeRecordSaver(
  'financialAssistancePrograms',
  true
);
export const fetchFinancialAssistanceApplicationsFromFirestore = makeListReader<any>(
  'financialAssistanceApplications',
  300
);
export const saveFinancialAssistanceApplicationInFirestore = makeRecordSaver(
  'financialAssistanceApplications',
  true
);
export const fetchPaymentSupportRecordsFromFirestore = makeListReader<any>('paymentSupportRecords', 300);
export const savePaymentSupportRecordInFirestore = makeRecordSaver('paymentSupportRecords', true);
export const saveFinancialAssistanceAuditEntryInFirestore = makeRecordSaver(
  'financialAssistanceAudits',
  false
);
export const fetchFinancialAssistanceAuditsFromFirestore = makeListReader<any>(
  'financialAssistanceAudits',
  300
);

export async function applyAssistanceSubsidyTransactionInFirestore(params: {
  updatedInvoice: any;
  updatedApplication: any;
  appliedSubsidyPaise?: number;
  auditEntry?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    {
      collection: 'invoices',
      id: params.updatedInvoice.id,
      mode: 'merge',
      data: params.updatedInvoice,
    },
    {
      collection: 'financialAssistanceApplications',
      id: params.updatedApplication.id,
      mode: 'merge',
      data: params.updatedApplication,
    },
  ];
  if (params.auditEntry) {
    writes.push({
      collection: 'financialAssistanceAudits',
      id: params.auditEntry.id,
      mode: 'createOnly',
      data: params.auditEntry,
    });
  }
  return executeAtomicTransaction(`invoices/${params.updatedInvoice.id}`, writes);
}

export const fetchInsuranceProvidersFromFirestore = makeListReader<any>('insuranceProviders', 200);
export const saveInsuranceProviderInFirestore = makeRecordSaver('insuranceProviders', true);
export const fetchPatientInsuranceProfilesFromFirestore = makeListReader<any>(
  'patientInsuranceProfiles',
  300
);
export const savePatientInsuranceProfileInFirestore = makeRecordSaver(
  'patientInsuranceProfiles',
  true
);
export const fetchInsurancePreAuthsFromFirestore = makeListReader<any>('insurancePreAuths', 300);
export const saveInsurancePreAuthInFirestore = makeRecordSaver('insurancePreAuths', true);
export const fetchInsuranceClaimsFromFirestore = makeListReader<any>('insuranceClaims', 300);
export const saveInsuranceClaimInFirestore = makeRecordSaver('insuranceClaims', true);
export const fetchInsuranceSettlementsFromFirestore = makeListReader<any>('insuranceSettlements', 300);
export const fetchInsuranceAuditsFromFirestore = makeListReader<any>('insuranceAudits', 400);
export const saveInsuranceAuditInFirestore = makeRecordSaver('insuranceAudits', false);

export async function recordInsuranceSettlementTransactionInFirestore(params: {
  settlement: any;
  updatedClaim: any;
  auditEntry?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    {
      collection: 'insuranceSettlements',
      id: params.settlement.id,
      mode: 'createOnly',
      data: params.settlement,
    },
    {
      collection: 'insuranceClaims',
      id: params.updatedClaim.id,
      mode: 'merge',
      data: params.updatedClaim,
    },
  ];
  if (params.auditEntry) {
    writes.push({
      collection: 'insuranceAudits',
      id: params.auditEntry.id,
      mode: 'createOnly',
      data: params.auditEntry,
    });
  }
  return executeAtomicTransaction(`insuranceSettlements/${params.settlement.id}`, writes);
}

export const listTransportProviders = makeListReader<any>('transportProviders', 200);
export const saveTransportProvider = makeRecordSaver('transportProviders', true);
export const listTransportRequests = makeListReader<any>('transportRequests', 300);
export const saveTransportRequest = makeRecordSaver('transportRequests', true);

export async function assignTransportProviderTransactionInFirestore(params: {
  updatedRequest: any;
  providerId?: string;
  audit?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    {
      collection: 'transportRequests',
      id: params.updatedRequest.id,
      mode: 'merge',
      data: params.updatedRequest,
    },
  ];
  if (params.audit) {
    writes.push({
      collection: 'transportAudits',
      id: params.audit.id,
      mode: 'createOnly',
      data: params.audit,
    });
  }
  return executeAtomicTransaction(`transportRequests/${params.updatedRequest.id}`, writes);
}

export async function linkTransportChargeToInvoiceTransactionInFirestore(params: {
  updatedRequest: any;
  audit?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    {
      collection: 'transportRequests',
      id: params.updatedRequest.id,
      mode: 'merge',
      data: params.updatedRequest,
    },
  ];
  if (params.audit) {
    writes.push({
      collection: 'transportAudits',
      id: params.audit.id,
      mode: 'createOnly',
      data: params.audit,
    });
  }
  return executeAtomicTransaction(`transportRequests/${params.updatedRequest.id}`, writes);
}

export const listMedicalTransfers = makeListReader<any>('medicalTransfers', 200);
export const saveMedicalTransfer = makeRecordSaver('medicalTransfers', true);
export const listTransportAudits = makeListReader<any>('transportAudits', 400);
export const saveTransportAudit = makeRecordSaver('transportAudits', false);

// =============================================================================
// SURVEYS, LOYALTY, OUTREACH & BIOMEDICAL EQUIPMENT
// =============================================================================

export const listSurveyTemplates = makeListReader<any>('surveyTemplates', 200);
export const saveSurveyTemplate = makeRecordSaver('surveyTemplates', true);
export const listSurveyResponses = makeListReader<any>('surveyResponses', 400);

export async function submitSurveyResponseTransactionInFirestore(params: {
  response: any;
  audit?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    { collection: 'surveyResponses', id: params.response.id, mode: 'createOnly', data: params.response },
  ];
  if (params.audit) {
    writes.push({
      collection: 'engagementAudits',
      id: params.audit.id,
      mode: 'createOnly',
      data: params.audit,
    });
  }
  return executeAtomicTransaction(`surveyResponses/${params.response.id}`, writes);
}

export const listFeedbackFollowUps = makeListReader<any>('feedbackFollowUps', 300);
export const saveFeedbackFollowUp = makeRecordSaver('feedbackFollowUps', true);

export async function fetchLoyaltyProgramPolicy(id = 'default'): Promise<any | null> {
  return readSingleDoc('loyaltyProgramPolicies', id);
}

export async function saveLoyaltyProgramPolicy(policy: any, id = 'default'): Promise<boolean> {
  return writeSingleDoc('loyaltyProgramPolicies', id, { ...policy, id }, OperationType.WRITE, true);
}

export const listLoyaltyLedgerEntries = makeListReader<any>('loyaltyLedger', 500);

export async function appendLoyaltyLedgerTransactionInFirestore(params: {
  entry: any;
  audit?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    { collection: 'loyaltyLedger', id: params.entry.id, mode: 'createOnly', data: params.entry },
  ];
  if (params.audit) {
    writes.push({
      collection: 'engagementAudits',
      id: params.audit.id,
      mode: 'createOnly',
      data: params.audit,
    });
  }
  return executeAtomicTransaction(`loyaltyLedger/${params.entry.id}`, writes);
}

export const listOutreachProgrammes = makeListReader<any>('outreachProgrammes', 200);
export const saveOutreachProgramme = makeRecordSaver('outreachProgrammes', true);
export const listOutreachRegistrations = makeListReader<any>('outreachRegistrations', 500);

export async function registerOutreachTransactionInFirestore(params: {
  registration: any;
  audit?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    {
      collection: 'outreachRegistrations',
      id: params.registration.id,
      mode: 'createOnly',
      data: params.registration,
    },
  ];
  if (params.audit) {
    writes.push({
      collection: 'engagementAudits',
      id: params.audit.id,
      mode: 'createOnly',
      data: params.audit,
    });
  }
  return executeAtomicTransaction(`outreachRegistrations/${params.registration.id}`, writes);
}

export const saveOutreachRegistration = makeRecordSaver('outreachRegistrations', true);
export const listEngagementAudits = makeListReader<any>('engagementAudits', 500);
export const saveEngagementAudit = makeRecordSaver('engagementAudits', false);

export const listEquipmentCalibrations = makeListReader<any>('equipmentCalibrations', 500);

export async function recordEquipmentCalibrationTransactionInFirestore(params: {
  calibration: any;
  updatedAsset: any;
  audit?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    {
      collection: 'equipmentCalibrations',
      id: params.calibration.id,
      mode: 'createOnly',
      data: params.calibration,
    },
    { collection: 'clinicAssets', id: params.updatedAsset.id, mode: 'merge', data: params.updatedAsset },
  ];
  if (params.audit) {
    writes.push({
      collection: 'equipmentComplianceAudits',
      id: params.audit.id,
      mode: 'createOnly',
      data: params.audit,
    });
  }
  return executeAtomicTransaction(`equipmentCalibrations/${params.calibration.id}`, writes);
}

export async function verifyEquipmentCalibrationTransactionInFirestore(params: {
  calibration: any;
  updatedAsset: any;
  audit?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    {
      collection: 'equipmentCalibrations',
      id: params.calibration.id,
      mode: 'merge',
      data: params.calibration,
    },
    { collection: 'clinicAssets', id: params.updatedAsset.id, mode: 'merge', data: params.updatedAsset },
  ];
  if (params.audit) {
    writes.push({
      collection: 'equipmentComplianceAudits',
      id: params.audit.id,
      mode: 'createOnly',
      data: params.audit,
    });
  }
  return executeAtomicTransaction(`equipmentCalibrations/${params.calibration.id}`, writes);
}

export const listEquipmentPreventivePlans = makeListReader<any>('equipmentPreventivePlans', 500);
export const saveEquipmentPreventivePlan = makeRecordSaver('equipmentPreventivePlans', true);
export const listEquipmentVendorServices = makeListReader<any>('equipmentVendorServices', 500);
export const saveEquipmentVendorService = makeRecordSaver('equipmentVendorServices', true);
export const listEquipmentPrivateDocuments = makeListReader<any>('equipmentDocuments', 500);
export const saveEquipmentPrivateDocument = makeRecordSaver('equipmentDocuments', true);
export const listEquipmentComplianceAudits = makeListReader<any>('equipmentComplianceAudits', 500);
export const saveEquipmentComplianceAudit = makeRecordSaver('equipmentComplianceAudits', false);

export async function updateClinicAssetSafetyTransactionInFirestore(params: {
  updatedAsset: any;
  audit?: any;
}): Promise<boolean> {
  const writes: AtomicWriteEntry[] = [
    { collection: 'clinicAssets', id: params.updatedAsset.id, mode: 'merge', data: params.updatedAsset },
  ];
  if (params.audit) {
    writes.push({
      collection: 'equipmentComplianceAudits',
      id: params.audit.id,
      mode: 'createOnly',
      data: params.audit,
    });
  }
  return executeAtomicTransaction(`clinicAssets/${params.updatedAsset.id}`, writes);
}

// =============================================================================
// PHASES 95-99 SAFETY, EMERGENCY, MEDICAL GAS, ELECTRICAL & WATER SAFETY
// =============================================================================

export async function saveEmergencyCartToFirestore(cart: EmergencyCartRecord): Promise<boolean> {
  return writeSingleDoc('emergencyCarts', cart.id, cart, OperationType.UPDATE, true);
}

export async function saveEmergencyInspectionToFirestore(
  inspection: EmergencyCartInspectionRecord
): Promise<boolean> {
  return writeSingleDoc('emergencyCartInspections', inspection.id, inspection, OperationType.UPDATE, true);
}

export async function saveEmergencyReplenishmentToFirestore(
  replenishment: EmergencyReplenishmentRequestRecord
): Promise<boolean> {
  return writeSingleDoc(
    'emergencyReplenishments',
    replenishment.id,
    replenishment,
    OperationType.UPDATE,
    true
  );
}

export async function saveEmergencySealEventToFirestore(
  sealEvent: EmergencyCartSealEventRecord
): Promise<boolean> {
  return writeSingleDoc('emergencySealEvents', sealEvent.id, sealEvent, OperationType.CREATE, true);
}

export async function saveEmergencyAuditToFirestore(
  audit: EmergencyComplianceAuditRecord
): Promise<boolean> {
  return writeSingleDoc('emergencyAudits', audit.id, audit, OperationType.CREATE, true);
}

export const fetchEmergencyCartsFromFirestore = makeListReader<EmergencyCartRecord>(
  'emergencyCarts',
  200
);
export const fetchEmergencyInspectionsFromFirestore = makeListReader<EmergencyCartInspectionRecord>(
  'emergencyCartInspections',
  250
);
export const fetchEmergencyReplenishmentsFromFirestore =
  makeListReader<EmergencyReplenishmentRequestRecord>('emergencyReplenishments', 250);
export const fetchEmergencySealEventsFromFirestore = makeListReader<EmergencyCartSealEventRecord>(
  'emergencySealEvents',
  250
);
export const fetchEmergencyAuditsFromFirestore = makeListReader<EmergencyComplianceAuditRecord>(
  'emergencyAudits',
  250
);

export async function saveEmergencyResponseEventToFirestore(
  event: EmergencyResponseEventRecord
): Promise<boolean> {
  return writeSingleDoc('emergencyEvents', event.id, event, OperationType.UPDATE, true);
}

export const fetchEmergencyResponseEventsFromFirestore =
  makeListReader<EmergencyResponseEventRecord>('emergencyEvents', 200);

export async function saveEmergencyTimelineEntryToFirestore(
  entry: EmergencyResponseTimelineEntry
): Promise<boolean> {
  return writeSingleDoc('emergencyTimelines', entry.id, entry, OperationType.CREATE, true);
}

export async function fetchEmergencyTimelineEntriesFromFirestore(
  eventId?: string
): Promise<EmergencyResponseTimelineEntry[]> {
  if (eventId) {
    return fetchBoundedCollection<EmergencyResponseTimelineEntry>('emergencyTimelines', 300, [
      where('eventId', '==', eventId),
    ]);
  }
  return fetchBoundedCollection<EmergencyResponseTimelineEntry>('emergencyTimelines', 300);
}

export async function saveEmergencyPostIncidentReviewToFirestore(
  review: EmergencyPostIncidentReviewRecord
): Promise<boolean> {
  return writeSingleDoc('emergencyReviews', review.id, review, OperationType.UPDATE, true);
}

export const fetchEmergencyPostIncidentReviewsFromFirestore =
  makeListReader<EmergencyPostIncidentReviewRecord>('emergencyReviews', 200);

export const saveMedicalGasCylinderToFirestore = makeRecordSaver('medicalGasCylinders', true);
export const fetchMedicalGasCylindersFromFirestore = makeListReader<any>('medicalGasCylinders', 200);
export const saveCylinderMovementToFirestore = makeRecordSaver('cylinderMovements', false);
export const fetchCylinderMovementsFromFirestore = makeListReader<any>('cylinderMovements', 300);
export const saveMedicalGasInspectionToFirestore = makeRecordSaver('medicalGasInspections', true);
export const fetchMedicalGasInspectionsFromFirestore = makeListReader<any>(
  'medicalGasInspections',
  250
);
export const saveMedicalGasRefillToFirestore = makeRecordSaver('medicalGasRefills', true);
export const fetchMedicalGasRefillsFromFirestore = makeListReader<any>('medicalGasRefills', 250);

export const saveMedicalElectricalAssetToFirestore = makeRecordSaver('medicalElectricalAssets', true);
export const fetchMedicalElectricalAssetsFromFirestore = makeListReader<any>(
  'medicalElectricalAssets',
  250
);
export const saveMedicalElectricalInspectionToFirestore = makeRecordSaver(
  'medicalElectricalInspections',
  true
);
export const fetchMedicalElectricalInspectionsFromFirestore = makeListReader<any>(
  'medicalElectricalInspections',
  250
);

export const saveWaterSourceToFirestore = makeRecordSaver('waterSources', true);
export const fetchWaterSourcesFromFirestore = makeListReader<any>('waterSources', 200);
export const saveWaterQualityTestToFirestore = makeRecordSaver('waterQualityTests', true);
export const fetchWaterQualityTestsFromFirestore = makeListReader<any>('waterQualityTests', 300);
export const saveWaterSanitationInspectionToFirestore = makeRecordSaver(
  'waterSanitationInspections',
  true
);
export const fetchWaterSanitationInspectionsFromFirestore = makeListReader<any>(
  'waterSanitationInspections',
  250
);

// =============================================================================
// TELEMEDICINE & CRM ENGAGEMENT PERSISTENCE
// =============================================================================

export const listTelemedicineConsentsFromFirestore = makeListReader<any>('telemedicineConsents', 300);
export const saveTelemedicineConsentInFirestore = makeRecordSaver('telemedicineConsents', true);
export const listTelemedicineSessionsFromFirestore = makeListReader<any>('telemedicineSessions', 300);
export const saveTelemedicineSessionInFirestore = makeRecordSaver('telemedicineSessions', true);

export const listCrmTemplatesFromFirestore = makeListReader<any>('crmTemplates', 200);
export const saveCrmTemplateInFirestore = makeRecordSaver('crmTemplates', true);
export const listCrmCampaignsFromFirestore = makeListReader<any>('crmCampaigns', 200);
export const saveCrmCampaignInFirestore = makeRecordSaver('crmCampaigns', true);
export const listCrmEngagementTasksFromFirestore = makeListReader<any>('crmEngagementTasks', 400);
export const saveCrmEngagementTaskInFirestore = makeRecordSaver('crmEngagementTasks', true);

export async function executeCrmCampaignAtomicInFirestore(params: {
  completedCampaign: any;
  generatedTasks: any[];
}): Promise<boolean> {
  if (params.generatedTasks.length <= 400) {
    const writes: AtomicWriteEntry[] = [
      {
        collection: 'crmCampaigns',
        id: params.completedCampaign.id,
        mode: 'merge',
        data: params.completedCampaign,
      },
      ...params.generatedTasks.map((task) => ({
        collection: 'crmEngagementTasks',
        id: task.id,
        mode: 'createOnly' as const,
        data: task,
      })),
    ];
    return executeAtomicTransaction(`crmCampaigns/${params.completedCampaign.id}`, writes);
  }

  for (let i = 0; i < params.generatedTasks.length; i += 400) {
    const chunk = params.generatedTasks.slice(i, i + 400);
    await executeAtomicTransaction(
      `crmCampaigns/${params.completedCampaign.id}/tasks/${i}`,
      chunk.map((task) => ({
        collection: 'crmEngagementTasks',
        id: task.id,
        mode: 'createOnly' as const,
        data: task,
      }))
    );
  }
  return saveCrmCampaignInFirestore(params.completedCampaign);
}

