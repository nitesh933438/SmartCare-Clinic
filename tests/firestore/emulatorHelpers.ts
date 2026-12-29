import fs from 'node:fs';
import path from 'node:path';
import { deleteApp, FirebaseApp, initializeApp } from 'firebase/app';
import {
  connectFirestoreEmulator,
  doc,
  EmulatorMockTokenOptions,
  Firestore,
  getFirestore,
  setDoc,
  terminate,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const TEST_PROJECT_ID = 'demo-smartcare-clinic';
export const TEST_DATABASE_ID =
  firebaseConfig.firestoreDatabaseId ||
  'ai-studio-smartcareclinic-37bbef72-970c-4e26-a5be-fbc4eb582a4f';

export interface EmulatorHostPort {
  host: string;
  port: number;
}

/**
 * Minimal named-database context replacing @firebase/rules-unit-testing's
 * ctx.firestore(), which hardcodes the (default) Firestore database in v6.
 */
export interface NamedDatabaseTestContext {
  readonly databaseId: string;
  firestore(): Firestore;
}

/**
 * Isolated Firestore emulator test environment backed directly by the modular
 * Firebase SDK connected to TEST_DATABASE_ID on demo-smartcare-clinic.
 */
export interface ClinicTestEnvironment {
  readonly projectId: string;
  readonly databaseId: string;
  readonly host: string;
  readonly port: number;
  authenticatedContext(
    uid: string,
    tokenOptions?: Omit<EmulatorMockTokenOptions, 'sub' | 'user_id'>
  ): NamedDatabaseTestContext;
  unauthenticatedContext(): NamedDatabaseTestContext;
  withSecurityRulesDisabled<T>(
    callback: (ctx: NamedDatabaseTestContext) => Promise<T>
  ): Promise<T>;
  clearFirestore(): Promise<void>;
  cleanup(): Promise<void>;
}

export function getEmulatorHostPort(): EmulatorHostPort {
  const envHost = process.env.FIRESTORE_EMULATOR_HOST;
  if (envHost && envHost.includes(':')) {
    const [host, rawPort] = envHost.split(':');
    const port = Number(rawPort);
    if (host && Number.isFinite(port) && port > 0) {
      return { host, port };
    }
  }
  return { host: '127.0.0.1', port: 8080 };
}

export function getFirestoreDatabaseId(db: Firestore): string {
  const internal = db as unknown as {
    _databaseId?: { database?: string };
    toJSON?: () => { databaseId?: string };
  };
  if (internal._databaseId?.database) {
    return internal._databaseId.database;
  }
  if (typeof internal.toJSON === 'function') {
    const serialized = internal.toJSON();
    if (serialized?.databaseId) {
      return serialized.databaseId;
    }
  }
  return '(unknown)';
}

export function assertDatabaseTargetsNamedId(
  db: Firestore,
  expectedDatabaseId: string = TEST_DATABASE_ID
): void {
  const actual = getFirestoreDatabaseId(db);
  if (actual !== expectedDatabaseId) {
    throw new Error(
      `Expected Firestore test client to target named database "${expectedDatabaseId}", but got "${actual}".`
    );
  }
}

export async function isFirestoreEmulatorReachable(
  { host, port }: EmulatorHostPort = getEmulatorHostPort()
): Promise<boolean> {
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
      const res = await fetch(`http://${host}:${port}/`, {
        method: 'GET',
        signal: controller.signal,
      });
      const body = (await res.text()).trim();
      // Firebase Firestore Emulator responds with "Ok" on GET /; ignore HTML proxies (e.g. Nginx on port 8080).
      if (res.ok && body === 'Ok') return true;
    } catch {
      // Retry on transient GC/teardown pause between suites
    } finally {
      clearTimeout(timer);
    }
    if (attempt < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }
  return false;
}

async function installRulesOnNamedEmulatorDatabase(params: {
  host: string;
  port: number;
  projectId: string;
  databaseId: string;
  rules: string;
}): Promise<void> {
  const { host, port, projectId, databaseId, rules } = params;
  const endpoint = `http://${host}:${port}/emulator/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}:securityRules`;
  const resp = await fetch(endpoint, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      rules: {
        files: [{ name: 'firestore.rules', content: rules }],
      },
    }),
  });

  if (!resp.ok) {
    const body = await resp.text().catch(() => '');
    throw new Error(
      `Failed to install firestore.rules on named emulator database "${databaseId}" (project "${projectId}") at ${endpoint}: HTTP ${resp.status} ${resp.statusText}${body ? ` — ${body}` : ''}`
    );
  }
}

async function clearNamedEmulatorDatabase(params: {
  host: string;
  port: number;
  projectId: string;
  databaseId: string;
}): Promise<void> {
  const { host, port, projectId, databaseId } = params;
  const endpoint = `http://${host}:${port}/emulator/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents`;
  const resp = await fetch(endpoint, {
    method: 'DELETE',
  });
  if (!resp.ok) {
    const body = await resp.text().catch(() => '');
    throw new Error(
      `Failed to clear named emulator database "${databaseId}" (project "${projectId}") at ${endpoint}: HTTP ${resp.status} ${resp.statusText}${body ? ` — ${body}` : ''}`
    );
  }
}

function buildNamedFirestoreClient(params: {
  appName: string;
  host: string;
  port: number;
  projectId: string;
  databaseId: string;
  mockUserToken?: EmulatorMockTokenOptions | string;
}): { app: FirebaseApp; db: Firestore } {
  const app = initializeApp(
    {
      projectId: params.projectId,
      apiKey: 'demo-smartcare-emulator-key',
    },
    params.appName
  );
  const db = getFirestore(app, params.databaseId);
  connectFirestoreEmulator(
    db,
    params.host,
    params.port,
    params.mockUserToken ? { mockUserToken: params.mockUserToken } : undefined
  );
  assertDatabaseTargetsNamedId(db, params.databaseId);
  return { app, db };
}

export async function createClinicTestEnvironment(): Promise<ClinicTestEnvironment> {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');
  const { host, port } = getEmulatorHostPort();

  const reachable = await isFirestoreEmulatorReachable({ host, port });
  if (!reachable) {
    throw new Error(
      `Firestore Emulator is not reachable at ${host}:${port}. Start the emulator with "npm run test:emulator" (requires Java JDK 17+ or 21+).`
    );
  }

  // Install firestore.rules directly on TEST_DATABASE_ID and fail loudly on any non-2xx HTTP status.
  await installRulesOnNamedEmulatorDatabase({
    host,
    port,
    projectId: TEST_PROJECT_ID,
    databaseId: TEST_DATABASE_ID,
    rules,
  });

  const cachedClients = new Map<string, { app: FirebaseApp; db: Firestore }>();
  let appCounter = 0;

  const getOrCreateClient = (
    cacheKey: string,
    mockUserToken?: EmulatorMockTokenOptions | string
  ): Firestore => {
    const existing = cachedClients.get(cacheKey);
    if (existing) return existing.db;
    appCounter += 1;
    const client = buildNamedFirestoreClient({
      appName: `smartcare-emu-${TEST_DATABASE_ID.slice(0, 16)}-${appCounter}`,
      host,
      port,
      projectId: TEST_PROJECT_ID,
      databaseId: TEST_DATABASE_ID,
      mockUserToken,
    });
    cachedClients.set(cacheKey, client);
    return client.db;
  };

  const disposeCachedClients = async (): Promise<void> => {
    const clients = Array.from(cachedClients.values());
    cachedClients.clear();
    await Promise.all(
      clients.map(async ({ app, db }) => {
        try {
          await terminate(db);
        } catch {
          // Ignore already-terminated instances during teardown
        }
        try {
          await deleteApp(app);
        } catch {
          // Ignore already-deleted apps during teardown
        }
      })
    );
  };

  return {
    projectId: TEST_PROJECT_ID,
    databaseId: TEST_DATABASE_ID,
    host,
    port,
    authenticatedContext(uid, tokenOptions = {}) {
      const normalizedClaims: EmulatorMockTokenOptions = {
        ...tokenOptions,
        sub: uid,
        user_id: uid,
      };
      const sortedKey = JSON.stringify(
        Object.keys(normalizedClaims)
          .sort()
          .reduce<Record<string, unknown>>((acc, k) => {
            acc[k] = normalizedClaims[k as keyof EmulatorMockTokenOptions];
            return acc;
          }, {})
      );
      const db = getOrCreateClient(`auth:${sortedKey}`, normalizedClaims);
      return {
        databaseId: TEST_DATABASE_ID,
        firestore: () => db,
      };
    },
    unauthenticatedContext() {
      const db = getOrCreateClient('unauth', undefined);
      return {
        databaseId: TEST_DATABASE_ID,
        firestore: () => db,
      };
    },
    async withSecurityRulesDisabled(callback) {
      // Dedicated modular client using the emulator's special "owner" bearer token,
      // matching @firebase/rules-unit-testing's withSecurityRulesDisabled while targeting TEST_DATABASE_ID.
      const db = getOrCreateClient('owner-rules-disabled', 'owner');
      const ctx: NamedDatabaseTestContext = {
        databaseId: TEST_DATABASE_ID,
        firestore: () => db,
      };
      return callback(ctx);
    },
    async clearFirestore() {
      await disposeCachedClients();
      await clearNamedEmulatorDatabase({
        host,
        port,
        projectId: TEST_PROJECT_ID,
        databaseId: TEST_DATABASE_ID,
      });
    },
    async cleanup() {
      await disposeCachedClients();
    },
  };
}

export function asModularFirestore(ctx: NamedDatabaseTestContext): Firestore {
  const db = ctx.firestore();
  assertDatabaseTargetsNamedId(db, TEST_DATABASE_ID);
  return db;
}

export const TEST_DOCTORS = {
  sharma: {
    id: 'doc-1',
    name: 'Dr. Rajesh Sharma',
    department: 'General Internal Medicine',
    slotDurationMinutes: 15,
    fee: 500,
  },
  nair: {
    id: 'doc-2',
    name: 'Dr. Priya Nair',
    department: 'Pediatrics',
    slotDurationMinutes: 15,
    fee: 600,
  },
} as const;

export const TEST_USERS = {
  admin: { uid: 'staff-admin-1', email: 'admin@smartcare.test' },
  doctor: { uid: 'staff-doctor-1', email: 'doctor@smartcare.test', name: 'Dr. Rajesh Sharma' },
  multiBranchDoctor: {
    uid: 'staff-doctor-multi',
    email: 'doctor.multi@smartcare.test',
    name: 'Dr. Kavita Multi',
    branchId: 'branch-main',
    branchIds: ['branch-main', 'branch-east'],
  },
  receptionist: { uid: 'staff-recep-1', email: 'reception@smartcare.test' },
  pharmacist: { uid: 'staff-pharm-1', email: 'pharmacist@smartcare.test' },
  accountant: { uid: 'staff-acct-1', email: 'accountant@smartcare.test' },
  patient1: {
    uid: 'patient-uid-1',
    email: 'patient1@smartcare.test',
    patientDocId: 'pat-1',
    patientCode: 'SC-2026-1001',
    name: 'Rohan Mehta',
    phone: '9876543210',
  },
  patient2: {
    uid: 'patient-uid-2',
    email: 'patient2@smartcare.test',
    patientDocId: 'pat-2',
    patientCode: 'SC-2026-1002',
    name: 'Meera Kapoor',
    phone: '9876501234',
  },
} as const;

export async function seedClinicIdentities(testEnv: ClinicTestEnvironment): Promise<void> {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = asModularFirestore(ctx);

    await setDoc(doc(db, 'users', TEST_USERS.admin.uid), {
      uid: TEST_USERS.admin.uid,
      name: 'Dr. Admin',
      email: TEST_USERS.admin.email,
      role: 'Admin',
      status: 'active',
      department: 'Administration',
      clinicId: 'smartcare-main',
      branchId: 'branch-main',
      branchIds: ['branch-main'],
      createdAt: '2026-01-01T00:00:00Z',
    });

    await setDoc(doc(db, 'users', TEST_USERS.doctor.uid), {
      uid: TEST_USERS.doctor.uid,
      name: TEST_USERS.doctor.name,
      email: TEST_USERS.doctor.email,
      role: 'Doctor',
      status: 'active',
      department: 'General Internal Medicine',
      clinicId: 'smartcare-main',
      branchId: 'branch-main',
      branchIds: ['branch-main'],
      createdAt: '2026-01-01T00:00:00Z',
    });

    await setDoc(doc(db, 'users', TEST_USERS.multiBranchDoctor.uid), {
      uid: TEST_USERS.multiBranchDoctor.uid,
      name: TEST_USERS.multiBranchDoctor.name,
      email: TEST_USERS.multiBranchDoctor.email,
      role: 'Doctor',
      status: 'active',
      department: 'General Internal Medicine',
      clinicId: 'smartcare-main',
      branchId: TEST_USERS.multiBranchDoctor.branchId,
      branchIds: [...TEST_USERS.multiBranchDoctor.branchIds],
      createdAt: '2026-01-01T00:00:00Z',
    });

    await setDoc(doc(db, 'users', TEST_USERS.receptionist.uid), {
      uid: TEST_USERS.receptionist.uid,
      name: 'Anita Desk',
      email: TEST_USERS.receptionist.email,
      role: 'Receptionist',
      status: 'active',
      department: 'Front Desk',
      clinicId: 'smartcare-main',
      branchId: 'branch-main',
      branchIds: ['branch-main'],
      createdAt: '2026-01-01T00:00:00Z',
    });

    await setDoc(doc(db, 'users', TEST_USERS.pharmacist.uid), {
      uid: TEST_USERS.pharmacist.uid,
      name: 'Vikram Pharma',
      email: TEST_USERS.pharmacist.email,
      role: 'Pharmacist',
      status: 'active',
      department: 'Pharmacy',
      clinicId: 'smartcare-main',
      branchId: 'branch-main',
      branchIds: ['branch-main'],
      createdAt: '2026-01-01T00:00:00Z',
    });

    await setDoc(doc(db, 'users', TEST_USERS.accountant.uid), {
      uid: TEST_USERS.accountant.uid,
      name: 'Suresh Accounts',
      email: TEST_USERS.accountant.email,
      role: 'Accountant',
      status: 'active',
      department: 'Finance',
      clinicId: 'smartcare-main',
      branchId: 'branch-main',
      branchIds: ['branch-main'],
      createdAt: '2026-01-01T00:00:00Z',
    });

    await setDoc(doc(db, 'patientAccounts', TEST_USERS.patient1.uid), {
      uid: TEST_USERS.patient1.uid,
      email: TEST_USERS.patient1.email,
      name: TEST_USERS.patient1.name,
      status: 'active',
      linkedPatientDocId: TEST_USERS.patient1.patientDocId,
      linkedPatientId: TEST_USERS.patient1.patientCode,
      createdAt: '2026-01-01T00:00:00Z',
    });

    await setDoc(doc(db, 'patientAccounts', TEST_USERS.patient2.uid), {
      uid: TEST_USERS.patient2.uid,
      email: TEST_USERS.patient2.email,
      name: TEST_USERS.patient2.name,
      status: 'active',
      linkedPatientDocId: TEST_USERS.patient2.patientDocId,
      linkedPatientId: TEST_USERS.patient2.patientCode,
      createdAt: '2026-01-01T00:00:00Z',
    });

    await setDoc(doc(db, 'patients', TEST_USERS.patient1.patientDocId), {
      id: TEST_USERS.patient1.patientDocId,
      patientId: TEST_USERS.patient1.patientCode,
      name: TEST_USERS.patient1.name,
      phone: TEST_USERS.patient1.phone,
      age: 34,
      gender: 'Male',
      branchId: 'branch-main',
      portalUid: TEST_USERS.patient1.uid,
    });

    await setDoc(doc(db, 'patients', TEST_USERS.patient2.patientDocId), {
      id: TEST_USERS.patient2.patientDocId,
      patientId: TEST_USERS.patient2.patientCode,
      name: TEST_USERS.patient2.name,
      phone: TEST_USERS.patient2.phone,
      age: 29,
      gender: 'Female',
      branchId: 'branch-main',
      portalUid: TEST_USERS.patient2.uid,
    });
  });
}
