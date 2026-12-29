import fs from 'node:fs';
import path from 'node:path';
import {
  initializeTestEnvironment,
  RulesTestContext,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, Firestore, setDoc } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const TEST_PROJECT_ID = 'demo-smartcare-clinic';
export const TEST_DATABASE_ID =
  firebaseConfig.firestoreDatabaseId ||
  'ai-studio-smartcareclinic-37bbef72-970c-4e26-a5be-fbc4eb582a4f';

export interface EmulatorHostPort {
  host: string;
  port: number;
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

export async function isFirestoreEmulatorReachable(
  { host, port }: EmulatorHostPort = getEmulatorHostPort()
): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1000);
  try {
    const res = await fetch(`http://${host}:${port}/`, {
      method: 'GET',
      signal: controller.signal,
    });
    const body = (await res.text()).trim();
    // Firebase Firestore Emulator responds with "Ok" on GET /; ignore HTML proxies (e.g. Nginx on port 8080).
    return res.ok && body === 'Ok';
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function createClinicTestEnvironment(): Promise<RulesTestEnvironment> {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');
  const { host, port } = getEmulatorHostPort();

  const reachable = await isFirestoreEmulatorReachable({ host, port });
  if (!reachable) {
    throw new Error(
      `Firestore Emulator is not reachable at ${host}:${port}. Start the emulator with "npm run test:emulator" (requires Java JDK 17+ or 21+).`
    );
  }

  try {
    const testEnv = await initializeTestEnvironment({
      projectId: TEST_PROJECT_ID,
      firestore: {
        rules,
        host,
        port,
      },
    });

    // Best-effort named database rules sync on local emulator when multi-database endpoint is active
    try {
      await fetch(
        `http://${host}:${port}/emulator/v1/projects/${TEST_PROJECT_ID}/databases/${TEST_DATABASE_ID}:securityRules`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rules: {
              files: [{ content: rules }],
            },
          }),
        }
      );
    } catch {
      // Single-project mode: project-level rules apply to all databases via match /databases/{database}/documents
    }

    return testEnv;
  } catch (err) {
    const detail = err instanceof Error && err.message ? err.message : 'Unable to load firestore.rules into emulator';
    throw new Error(
      `Failed to initialize Firestore Emulator at ${host}:${port}: ${detail}. Ensure Firebase Firestore Emulator is running with Java JDK 17+ or 21+.`
    );
  }
}

export function asModularFirestore(ctx: RulesTestContext): Firestore {
  return ctx.firestore() as unknown as Firestore;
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

export async function seedClinicIdentities(testEnv: RulesTestEnvironment): Promise<void> {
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
