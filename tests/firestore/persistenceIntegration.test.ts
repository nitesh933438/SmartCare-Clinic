import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  asModularFirestore,
  ClinicTestEnvironment,
  createClinicTestEnvironment,
  seedClinicIdentities,
  TEST_USERS,
} from './emulatorHelpers';

describe('Stage 7.1 Persistence & Security Rules Integration Suite (Emulator)', () => {
  let testEnv: ClinicTestEnvironment;

  beforeAll(async () => {
    testEnv = await createClinicTestEnvironment();
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await seedClinicIdentities(testEnv);
  });

  afterAll(async () => {
    if (testEnv) {
      await testEnv.cleanup();
    }
  });

  const ctxFor = (uid: string, email: string) =>
    asModularFirestore(testEnv.authenticatedContext(uid, { email, email_verified: true }));

  it('persists staff & patient login profiles without allowing role/approval self-escalation', async () => {
    const admin = ctxFor(TEST_USERS.admin.uid, TEST_USERS.admin.email);
    const pendingStaff = ctxFor('pending-staff-71', 'newstaff@smartcare.test');
    const pendingPatient = ctxFor('pending-pat-71', 'newpat@smartcare.test');

    // Pending staff profile creation allowed with pending status & non-Admin role
    await assertSucceeds(
      setDoc(doc(pendingStaff, 'users', 'pending-staff-71'), {
        uid: 'pending-staff-71',
        name: 'New Clinician',
        email: 'newstaff@smartcare.test',
        role: 'Doctor',
        status: 'pending',
        createdAt: '2026-12-12T10:00:00Z',
      })
    );

    // Self-registration cannot grant Admin or active status
    await assertFails(
      setDoc(doc(pendingStaff, 'users', 'pending-staff-esc'), {
        uid: 'pending-staff-esc',
        name: 'Escalator',
        email: 'newstaff@smartcare.test',
        role: 'Admin',
        status: 'active',
      })
    );

    // Staff cannot self-approve own status
    await assertFails(
      updateDoc(doc(pendingStaff, 'users', 'pending-staff-71'), {
        status: 'active',
      })
    );

    // Admin can approve another user
    await assertSucceeds(
      updateDoc(doc(admin, 'users', 'pending-staff-71'), {
        status: 'active',
      })
    );

    // Patient self-registration starts pending and cannot link own patient record
    await assertSucceeds(
      setDoc(doc(pendingPatient, 'patientAccounts', 'pending-pat-71'), {
        uid: 'pending-pat-71',
        email: 'newpat@smartcare.test',
        name: 'New Patient',
        status: 'pending',
        createdAt: '2026-12-12T10:00:00Z',
      })
    );
    await assertFails(
      updateDoc(doc(pendingPatient, 'patientAccounts', 'pending-pat-71'), {
        status: 'active',
        linkedPatientDocId: TEST_USERS.patient1.patientDocId,
      })
    );
  });

  it('persists core clinical, pharmacy, billing, audit, and pilot governance records with strict RBAC and immutability', async () => {
    const admin = ctxFor(TEST_USERS.admin.uid, TEST_USERS.admin.email);
    const doctor = ctxFor(TEST_USERS.doctor.uid, TEST_USERS.doctor.email);
    const recep = ctxFor(TEST_USERS.receptionist.uid, TEST_USERS.receptionist.email);
    const pharma = ctxFor(TEST_USERS.pharmacist.uid, TEST_USERS.pharmacist.email);
    const acct = ctxFor(TEST_USERS.accountant.uid, TEST_USERS.accountant.email);
    const pat1 = ctxFor(TEST_USERS.patient1.uid, TEST_USERS.patient1.email);
    const pat2 = ctxFor(TEST_USERS.patient2.uid, TEST_USERS.patient2.email);

    // 1. Patients & Consultations & Prescriptions (approved-only patient read)
    await assertSucceeds(
      setDoc(doc(recep, 'patients', 'pat-71-new'), {
        id: 'pat-71-new',
        patientId: 'SC-2026-7101',
        name: 'Kiran Verma',
        phone: '9876599999',
        branchId: 'branch-main',
      })
    );
    await assertFails(
      setDoc(doc(pharma, 'patients', 'pat-71-pharma'), {
        id: 'pat-71-pharma',
        patientId: 'SC-2026-7102',
        name: 'Blocked',
        branchId: 'branch-main',
      })
    );

    await assertSucceeds(
      setDoc(doc(doctor, 'consultations', 'con-71-1'), {
        id: 'con-71-1',
        patientId: TEST_USERS.patient1.patientDocId,
        patientName: TEST_USERS.patient1.name,
        doctorId: 'doc-1',
        doctorName: TEST_USERS.doctor.name,
        diagnosis: 'Seasonal rhinitis',
        prescriptionStatus: 'Draft',
        branchId: 'branch-main',
      })
    );
    await assertFails(getDoc(doc(pat1, 'consultations', 'con-71-1')));

    await assertSucceeds(
      updateDoc(doc(doctor, 'consultations', 'con-71-1'), {
        prescriptionStatus: 'Approved',
      })
    );
    await assertSucceeds(getDoc(doc(pat1, 'consultations', 'con-71-1')));
    await assertFails(getDoc(doc(pat2, 'consultations', 'con-71-1')));
    await assertFails(
      updateDoc(doc(pat1, 'consultations', 'con-71-1'), {
        diagnosis: 'Patient Tamper',
      })
    );

    // 2. Pharmacy stock & Invoices / Payments / Refunds
    await assertSucceeds(
      setDoc(doc(pharma, 'medicines', 'med-71-1'), {
        id: 'med-71-1',
        name: 'Paracetamol 500mg',
        currentStock: 100,
        branchId: 'branch-main',
      })
    );
    await assertSucceeds(
      setDoc(doc(acct, 'invoices', 'inv-71-1'), {
        id: 'inv-71-1',
        patientId: TEST_USERS.patient1.patientDocId,
        grandTotal: 500,
        paymentStatus: 'Paid',
        branchId: 'branch-main',
      })
    );
    await assertSucceeds(getDoc(doc(pat1, 'invoices', 'inv-71-1')));
    await assertFails(getDoc(doc(pat2, 'invoices', 'inv-71-1')));
    await assertSucceeds(
      setDoc(doc(acct, 'payments', 'pay-71-1'), {
        id: 'pay-71-1',
        invoiceId: 'inv-71-1',
        patientId: TEST_USERS.patient1.patientDocId,
        amount: 500,
        branchId: 'branch-main',
      })
    );
    await assertFails(updateDoc(doc(acct, 'payments', 'pay-71-1'), { amount: 1 }));
    await assertFails(deleteDoc(doc(admin, 'invoices', 'inv-71-1')));

    // 3. Immutable Audit Logs
    await assertSucceeds(
      setDoc(doc(doctor, 'auditLogs', 'aud-71-1'), {
        id: 'aud-71-1',
        action: 'Consultation Approved',
        actorUid: TEST_USERS.doctor.uid,
        timestamp: '2026-12-12T10:05:00Z',
      })
    );
    await assertFails(updateDoc(doc(admin, 'auditLogs', 'aud-71-1'), { action: 'Tampered' }));
    await assertFails(deleteDoc(doc(admin, 'auditLogs', 'aud-71-1')));
    const adminAuditSnap = await assertSucceeds(getDocs(query(collection(admin, 'auditLogs'), limit(10))));
    if (adminAuditSnap.empty) {
      throw new Error('Expected seeded audit log to persist in Firestore.');
    }

    // 4. Pilot Governance & Issue Logs
    await assertSucceeds(
      setDoc(doc(doctor, 'pilotApprovals', 'Doctor'), {
        id: 'Doctor',
        reviewerRole: 'Doctor',
        status: 'PENDING',
      })
    );
    await assertFails(
      setDoc(doc(recep, 'pilotApprovals', 'Doctor'), {
        id: 'Doctor',
        reviewerRole: 'Doctor',
        status: 'PASS',
      })
    );
    await assertFails(
      setDoc(doc(doctor, 'pilotControls', 'default'), {
        pilotActivated: true,
      })
    );
    await assertSucceeds(
      setDoc(doc(admin, 'pilotControls', 'default'), {
        pilotActivated: false,
      })
    );
  });
});
