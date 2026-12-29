import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import {
  asModularFirestore,
  ClinicTestEnvironment,
  createClinicTestEnvironment,
  seedClinicIdentities,
  TEST_DOCTORS,
  TEST_USERS,
} from './emulatorHelpers';

describe('Phase 21 Medical Records & Clinical Privacy Firestore Rules (Emulator)', () => {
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

  const doctorCtx = () =>
    asModularFirestore(
      testEnv.authenticatedContext(TEST_USERS.doctor.uid, {
        email: TEST_USERS.doctor.email,
        email_verified: true,
      })
    );

  const adminCtx = () =>
    asModularFirestore(
      testEnv.authenticatedContext(TEST_USERS.admin.uid, {
        email: TEST_USERS.admin.email,
        email_verified: true,
      })
    );

  const receptionistCtx = () =>
    asModularFirestore(
      testEnv.authenticatedContext(TEST_USERS.receptionist.uid, {
        email: TEST_USERS.receptionist.email,
        email_verified: true,
      })
    );

  const pharmacistCtx = () =>
    asModularFirestore(
      testEnv.authenticatedContext(TEST_USERS.pharmacist.uid, {
        email: TEST_USERS.pharmacist.email,
        email_verified: true,
      })
    );

  const accountantCtx = () =>
    asModularFirestore(
      testEnv.authenticatedContext(TEST_USERS.accountant.uid, {
        email: TEST_USERS.accountant.email,
        email_verified: true,
      })
    );

  const patient1Ctx = () =>
    asModularFirestore(
      testEnv.authenticatedContext(TEST_USERS.patient1.uid, {
        email: TEST_USERS.patient1.email,
        email_verified: true,
      })
    );

  const patient2Ctx = () =>
    asModularFirestore(
      testEnv.authenticatedContext(TEST_USERS.patient2.uid, {
        email: TEST_USERS.patient2.email,
        email_verified: true,
      })
    );

  const unauthCtx = () => asModularFirestore(testEnv.unauthenticatedContext());

  async function seedClinicalRecords() {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = asModularFirestore(ctx);

      await setDoc(doc(db, 'patients', 'pat-archived'), {
        id: 'pat-archived',
        patientId: 'SC-2026-1090',
        name: 'Test Archived Patient',
        phone: '9000000090',
        age: 50,
        gender: 'Male',
        status: 'Archived',
        registrationDate: '2026-01-05',
        branchId: 'branch-main',
      });

      await setDoc(doc(db, 'consultations', 'con-approved-p1'), {
        id: 'con-approved-p1',
        patientId: TEST_USERS.patient1.patientDocId,
        patientName: TEST_USERS.patient1.name,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        date: '2026-12-10',
        diagnosis: 'Acute Pharyngitis',
        chiefComplaints: 'Sore throat',
        clinicalNotes: 'Warm saline gargles.',
        prescriptions: [
          {
            medicineName: 'Azithromycin',
            dosage: '500mg',
            frequency: '1-0-0',
            duration: '3 Days',
            instructions: 'After food',
          },
        ],
        prescriptionStatus: 'Approved',
        approvedByUid: TEST_USERS.doctor.uid,
        approvedByName: TEST_DOCTORS.sharma.name,
        revisionNumber: 1,
        createdByUid: TEST_USERS.doctor.uid,
        branchId: 'branch-main',
      });

      await setDoc(doc(db, 'consultations', 'con-draft-p1'), {
        id: 'con-draft-p1',
        patientId: TEST_USERS.patient1.patientDocId,
        patientName: TEST_USERS.patient1.name,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        date: '2026-12-11',
        diagnosis: 'Draft Clinical Impression',
        chiefComplaints: 'Fatigue',
        clinicalNotes: 'Pending review',
        prescriptions: [],
        prescriptionStatus: 'Draft',
        revisionNumber: 1,
        createdByUid: TEST_USERS.doctor.uid,
        branchId: 'branch-main',
      });

      await setDoc(doc(db, 'patients', TEST_USERS.patient1.patientDocId, 'visits', 'con-approved-p1'), {
        id: 'con-approved-p1',
        patientId: TEST_USERS.patient1.patientDocId,
        patientName: TEST_USERS.patient1.name,
        doctorId: TEST_DOCTORS.sharma.id,
        doctorName: TEST_DOCTORS.sharma.name,
        date: '2026-12-10',
        diagnosis: 'Acute Pharyngitis',
        prescriptionStatus: 'Approved',
        revisionNumber: 1,
        createdByUid: TEST_USERS.doctor.uid,
        branchId: 'branch-main',
      });

      await setDoc(doc(db, 'prescriptions', 'con-approved-p1'), {
        id: 'con-approved-p1',
        rxNumber: 'RX-CON-APPROVED-P1',
        patientId: TEST_USERS.patient1.patientDocId,
        patientName: TEST_USERS.patient1.name,
        doctorName: TEST_DOCTORS.sharma.name,
        date: '2026-12-10',
        diagnosis: 'Acute Pharyngitis',
        items: [],
        prescriptionStatus: 'Approved',
        branchId: 'branch-main',
      });

      await setDoc(doc(db, 'prescriptions', 'con-draft-p1'), {
        id: 'con-draft-p1',
        rxNumber: 'RX-CON-DRAFT-P1',
        patientId: TEST_USERS.patient1.patientDocId,
        patientName: TEST_USERS.patient1.name,
        doctorName: TEST_DOCTORS.sharma.name,
        date: '2026-12-11',
        diagnosis: 'Draft Clinical Impression',
        items: [],
        prescriptionStatus: 'Draft',
        branchId: 'branch-main',
      });
    });
  }

  it('enforces least-privilege reads across consultations, visits, and prescriptions', async () => {
    await seedClinicalRecords();

    // Doctor & Admin can read consultations and subcollection visits
    await assertSucceeds(getDoc(doc(doctorCtx(), 'consultations', 'con-draft-p1')));
    await assertSucceeds(getDoc(doc(adminCtx(), 'consultations', 'con-approved-p1')));
    await assertSucceeds(
      getDoc(doc(doctorCtx(), 'patients', TEST_USERS.patient1.patientDocId, 'visits', 'con-approved-p1'))
    );

    // Receptionist, Pharmacist, Accountant, and Unauthenticated CANNOT read clinical consultations or visits
    await assertFails(getDoc(doc(receptionistCtx(), 'consultations', 'con-approved-p1')));
    await assertFails(getDoc(doc(pharmacistCtx(), 'consultations', 'con-approved-p1')));
    await assertFails(getDoc(doc(accountantCtx(), 'consultations', 'con-approved-p1')));
    await assertFails(getDoc(doc(unauthCtx(), 'consultations', 'con-approved-p1')));
    await assertFails(
      getDoc(doc(pharmacistCtx(), 'patients', TEST_USERS.patient1.patientDocId, 'visits', 'con-approved-p1'))
    );

    // Pharmacist & Receptionist can read Approved prescriptions ONLY, never Drafts
    await assertSucceeds(getDoc(doc(pharmacistCtx(), 'prescriptions', 'con-approved-p1')));
    await assertSucceeds(getDoc(doc(receptionistCtx(), 'prescriptions', 'con-approved-p1')));
    await assertFails(getDoc(doc(pharmacistCtx(), 'prescriptions', 'con-draft-p1')));
    await assertFails(getDoc(doc(receptionistCtx(), 'prescriptions', 'con-draft-p1')));
    await assertFails(getDoc(doc(accountantCtx(), 'prescriptions', 'con-approved-p1')));

    // Patient 1 sees ONLY own Approved consultation & prescription, never Draft, never Patient 2
    await assertSucceeds(getDoc(doc(patient1Ctx(), 'consultations', 'con-approved-p1')));
    await assertSucceeds(getDoc(doc(patient1Ctx(), 'prescriptions', 'con-approved-p1')));
    await assertFails(getDoc(doc(patient1Ctx(), 'consultations', 'con-draft-p1')));
    await assertFails(getDoc(doc(patient1Ctx(), 'prescriptions', 'con-draft-p1')));
    await assertFails(getDoc(doc(patient2Ctx(), 'consultations', 'con-approved-p1')));
    await assertFails(getDoc(doc(patient2Ctx(), 'prescriptions', 'con-approved-p1')));
  });

  it('restricts prescription approval and clinical revision strictly to active Doctor role', async () => {
    await seedClinicalRecords();

    // Admin, Receptionist, Pharmacist, and Patient CANNOT approve a Draft consultation/prescription
    await assertFails(
      updateDoc(doc(adminCtx(), 'consultations', 'con-draft-p1'), { prescriptionStatus: 'Approved' })
    );
    await assertFails(
      updateDoc(doc(receptionistCtx(), 'consultations', 'con-draft-p1'), { prescriptionStatus: 'Approved' })
    );
    await assertFails(
      updateDoc(doc(pharmacistCtx(), 'consultations', 'con-draft-p1'), { prescriptionStatus: 'Approved' })
    );
    await assertFails(
      updateDoc(doc(patient1Ctx(), 'consultations', 'con-draft-p1'), { prescriptionStatus: 'Approved' })
    );

    // Non-doctor CANNOT create an Approved consultation directly
    await assertFails(
      setDoc(doc(adminCtx(), 'consultations', 'con-admin-forged'), {
        id: 'con-admin-forged',
        patientId: TEST_USERS.patient1.patientDocId,
        patientName: TEST_USERS.patient1.name,
        doctorName: TEST_DOCTORS.sharma.name,
        date: '2026-12-12',
        diagnosis: 'Forged Approved Rx',
        prescriptionStatus: 'Approved',
      })
    );

    // Doctor CAN approve Draft consultation
    await assertSucceeds(
      updateDoc(doc(doctorCtx(), 'consultations', 'con-draft-p1'), {
        prescriptionStatus: 'Approved',
        approvedByUid: TEST_USERS.doctor.uid,
        approvedByName: TEST_DOCTORS.sharma.name,
      })
    );

    // Doctor CANNOT overwrite clinical diagnosis on an Approved record without revisionNumber + revisionHistory
    await assertFails(
      updateDoc(doc(doctorCtx(), 'consultations', 'con-approved-p1'), {
        diagnosis: 'Silent Overwrite Without History',
      })
    );

    // Doctor CAN amend an Approved record when incrementing revisionNumber & appending revisionHistory
    await assertSucceeds(
      updateDoc(doc(doctorCtx(), 'consultations', 'con-approved-p1'), {
        diagnosis: 'Acute Streptococcal Pharyngitis',
        revisionNumber: 2,
        revisionHistory: [
          {
            revisionNumber: 1,
            editedAt: '2026-12-10T12:00:00Z',
            editedByUid: TEST_USERS.doctor.uid,
            editedByName: TEST_DOCTORS.sharma.name,
            editedByRole: 'Doctor',
            editReason: 'Rapid strep positive',
            previousDiagnosis: 'Acute Pharyngitis',
          },
        ],
      })
    );
  });

  it('blocks encounters for Archived patients, protects immutable patientId, and blocks all clinical hard deletes', async () => {
    await seedClinicalRecords();

    // Cannot create consultation for Archived patient
    await assertFails(
      setDoc(doc(doctorCtx(), 'consultations', 'con-archived-fail'), {
        id: 'con-archived-fail',
        patientId: 'pat-archived',
        patientName: 'Test Archived Patient',
        doctorName: TEST_DOCTORS.sharma.name,
        date: '2026-12-12',
        diagnosis: 'Checkup',
        prescriptionStatus: 'Draft',
      })
    );

    // Cannot mutate patientId through profile update
    await assertFails(
      updateDoc(doc(receptionistCtx(), 'patients', TEST_USERS.patient1.patientDocId), {
        patientId: 'SC-2026-9999',
      })
    );

    // Non-clinical Pharmacist/Accountant cannot update patient profile
    await assertFails(
      updateDoc(doc(pharmacistCtx(), 'patients', TEST_USERS.patient1.patientDocId), {
        phone: '9000001111',
      })
    );

    // Receptionist/Admin CAN archive patient non-destructively
    await assertSucceeds(
      updateDoc(doc(receptionistCtx(), 'patients', TEST_USERS.patient1.patientDocId), {
        status: 'Archived',
      })
    );

    // Hard deletes blocked even for Admin and Doctor across all medical record collections
    await assertFails(deleteDoc(doc(adminCtx(), 'patients', TEST_USERS.patient1.patientDocId)));
    await assertFails(deleteDoc(doc(adminCtx(), 'consultations', 'con-approved-p1')));
    await assertFails(deleteDoc(doc(doctorCtx(), 'consultations', 'con-approved-p1')));
    await assertFails(deleteDoc(doc(adminCtx(), 'prescriptions', 'con-approved-p1')));
    await assertFails(
      deleteDoc(doc(adminCtx(), 'patients', TEST_USERS.patient1.patientDocId, 'visits', 'con-approved-p1'))
    );
  });
});
