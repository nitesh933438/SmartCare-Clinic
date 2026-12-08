import { describe, expect, it } from 'vitest';
import {
  assertActivePatientForEncounter,
  assertDoctorCanApprovePrescription,
  buildConsultationDocId,
  buildConsultationRevisionUpdate,
  buildPrescriptionRecordFromConsultation,
  buildSafePatientProfileUpdate,
  detectDuplicatePatient,
  generateNextPatientCode,
  resolvePrescriptionStatusForActor,
  stripConsultationPrescriptionsToVisit,
} from '../../src/lib/medicalRecords';
import {
  buildSanitizedBackupBundle,
  validateRestoreBackupJson,
} from '../../src/lib/backupManager';
import {
  isConsultationApprovedForPatient,
  isRecordOwnedByPatient,
} from '../../src/lib/patientPortal';
import { Consultation, Patient } from '../../src/types/clinic';

describe('Phase 21 Medical Records, Identity & Integrity (Unit Tests)', () => {
  const samplePatientA: Patient = {
    id: 'pat-test-1',
    patientId: 'SC-2026-1099',
    name: 'Test Patient Alpha',
    phone: '+91 90000 00001',
    age: 38,
    gender: 'Male',
    bloodGroup: 'O+',
    registrationDate: '2026-01-10',
    lastVisit: '2026-12-01',
    allergies: ['Penicillin'],
    address: '100 Clinic Test Lane',
    emergencyContact: {
      name: 'Test Contact Alpha',
      relationship: 'Spouse',
      phone: '9000000002',
    },
    status: 'Active',
    portalUid: 'portal-uid-alpha',
  };

  const sampleConsultation: Consultation = {
    id: 'con-test-1',
    appointmentId: 'apt-test-1',
    patientId: samplePatientA.id,
    patientName: samplePatientA.name,
    doctorId: 'doc-1',
    doctorName: 'Dr. Test Sharma',
    date: '2026-12-01',
    vitals: {
      bloodPressure: '124/82',
      pulse: 78,
      temperature: 98.4,
      weight: 72,
      spo2: 98,
    },
    chiefComplaints: 'Persistent mild headache',
    diagnosis: 'Essential Stage 1 Hypertension',
    clinicalNotes: 'Low sodium diet and morning walk.',
    followUpDays: 14,
    prescriptions: [
      {
        medicineName: 'Amlodipine',
        dosage: '5mg',
        frequency: '1-0-0',
        duration: '14 Days',
        instructions: 'After breakfast',
      },
    ],
    prescriptionStatus: 'Approved',
    approvedAt: '2026-12-01T10:30:00.000Z',
    approvedByUid: 'staff-doctor-1',
    approvedByName: 'Dr. Test Sharma',
    revisionNumber: 1,
    idempotencyKey: 'idem_test_1',
  };

  it('generates collision-free next patientId scanning max existing sequence rather than count', () => {
    const code = generateNextPatientCode([samplePatientA], '2026');
    expect(code).toBe('SC-2026-1100');
  });

  it('detects duplicates by patientId or normalized 10-digit phone, never by similar name alone', () => {
    const byId = detectDuplicatePatient([samplePatientA], {
      patientId: 'sc-2026-1099',
      phone: '9111111111',
      name: 'Different Name',
    });
    expect(byId?.matchType).toBe('patientId');
    expect(byId?.patient.id).toBe('pat-test-1');

    const byPhone = detectDuplicatePatient([samplePatientA], {
      phone: '9000000001',
      name: 'Different Name',
    });
    expect(byPhone?.matchType).toBe('phone');

    // Exact same name with distinct phone and no matching patientId MUST NOT auto-match or merge
    const sameNameDifferentPerson = detectDuplicatePatient([samplePatientA], {
      name: 'Test Patient Alpha',
      phone: '9000099999',
    });
    expect(sameNameDifferentPerson).toBeNull();
  });

  it('rejects mutating immutable patientId, id, registrationDate, or portalUid via ordinary profile updates', () => {
    expect(() =>
      buildSafePatientProfileUpdate(samplePatientA, { patientId: 'SC-2026-9999' }, 'Test Staff')
    ).toThrow(/cannot be changed/i);

    expect(() =>
      buildSafePatientProfileUpdate(samplePatientA, { registrationDate: '2025-01-01' }, 'Test Staff')
    ).toThrow(/registrationDate/i);

    expect(() =>
      buildSafePatientProfileUpdate(samplePatientA, { portalUid: 'hijack-uid' }, 'Test Staff')
    ).toThrow(/Portal UID/i);

    const updated = buildSafePatientProfileUpdate(
      samplePatientA,
      { age: 39, address: '200 Updated Test Ave' },
      'Test Receptionist',
      '2026-12-08T00:00:00.000Z'
    );
    expect(updated.patientId).toBe('SC-2026-1099');
    expect(updated.age).toBe(39);
    expect(updated.address).toBe('200 Updated Test Ave');
    expect(updated.updatedBy).toBe('Test Receptionist');
  });

  it('blocks new clinical encounters for Archived or missing patients while preserving active checks', () => {
    expect(assertActivePatientForEncounter(samplePatientA)).toBe(samplePatientA);
    expect(() => assertActivePatientForEncounter(undefined, 'create visit')).toThrow(/does not exist/i);
    expect(() =>
      assertActivePatientForEncounter({ ...samplePatientA, status: 'Archived' }, 'create visit')
    ).toThrow(/Archived/i);
  });

  it('produces deterministic consultation IDs for idempotency retries', () => {
    const id1 = buildConsultationDocId('idem_abc_123', 'con');
    const id2 = buildConsultationDocId('idem_abc_123', 'con');
    const idOther = buildConsultationDocId('idem_xyz_999', 'con');
    expect(id1).toBe('con-idem_abc_123');
    expect(id2).toBe(id1);
    expect(idOther).not.toBe(id1);
  });

  it('restricts prescription approval strictly to active Doctor role (excludes Admin, Receptionist, Pharmacist, Accountant, Patient, AI)', () => {
    expect(() =>
      assertDoctorCanApprovePrescription({ id: 'd1', role: 'Doctor', status: 'active' })
    ).not.toThrow();

    for (const badRole of ['Admin', 'Receptionist', 'Pharmacist', 'Accountant', 'Patient', 'AI']) {
      expect(() =>
        assertDoctorCanApprovePrescription({ id: 'u1', role: badRole, status: 'active' })
      ).toThrow(/only an authorized Doctor/i);
      expect(() =>
        resolvePrescriptionStatusForActor({ id: 'u1', role: badRole, status: 'active' }, 'Approved')
      ).toThrow(/only an authorized Doctor/i);
      expect(
        resolvePrescriptionStatusForActor({ id: 'u1', role: badRole, status: 'active' }, undefined)
      ).toBe('Draft');
    }

    expect(() =>
      assertDoctorCanApprovePrescription({ id: 'd2', role: 'Doctor', status: 'suspended' })
    ).toThrow(/must be active/i);
  });

  it('preserves full prior clinical state inside revisionHistory during Doctor amendments', () => {
    expect(() =>
      buildConsultationRevisionUpdate({
        existing: sampleConsultation,
        updates: { diagnosis: 'Changed Diagnosis' },
        actor: { id: 'adm-1', name: 'Test Admin', role: 'Admin', status: 'active' },
        editReason: 'Admin override attempt',
      })
    ).toThrow(/only an authorized Doctor/i);

    expect(() =>
      buildConsultationRevisionUpdate({
        existing: sampleConsultation,
        updates: { diagnosis: 'Changed Diagnosis' },
        actor: { id: 'staff-doctor-1', name: 'Dr. Test Sharma', role: 'Doctor', status: 'active' },
        editReason: 'fix',
      })
    ).toThrow(/at least 4 characters/i);

    const amended = buildConsultationRevisionUpdate({
      existing: sampleConsultation,
      updates: {
        diagnosis: 'Essential Stage 2 Hypertension',
        prescriptions: [
          {
            medicineName: 'Amlodipine',
            dosage: '10mg',
            frequency: '1-0-0',
            duration: '30 Days',
            instructions: 'After breakfast',
          },
        ],
        prescriptionStatus: 'Approved',
      },
      actor: { id: 'staff-doctor-1', name: 'Dr. Test Sharma', role: 'Doctor', status: 'active' },
      editReason: 'BP remained elevated on repeat reading',
      nowIso: '2026-12-08T10:00:00.000Z',
    });

    expect(amended.revisionNumber).toBe(2);
    expect(amended.diagnosis).toBe('Essential Stage 2 Hypertension');
    expect(amended.revisionHistory).toHaveLength(1);
    expect(amended.revisionHistory?.[0].previousDiagnosis).toBe('Essential Stage 1 Hypertension');
    expect(amended.revisionHistory?.[0].previousPrescriptions[0].dosage).toBe('5mg');
    expect(amended.revisionHistory?.[0].editReason).toBe('BP remained elevated on repeat reading');

    const rxDoc = buildPrescriptionRecordFromConsultation(amended);
    expect(rxDoc.revisionNumber).toBe(2);
    expect(rxDoc.items[0].dosage).toBe('10mg');

    const strippedVisit = stripConsultationPrescriptionsToVisit(amended);
    expect('prescriptions' in strippedVisit).toBe(false);
    expect(strippedVisit.revisionNumber).toBe(2);
  });

  it('isolates Patient Portal views to own Approved consultations only', () => {
    expect(isRecordOwnedByPatient('pat-test-1', 'pat-test-1', 'SC-2026-1099')).toBe(true);
    expect(isRecordOwnedByPatient('pat-test-2', 'pat-test-1', 'SC-2026-1099')).toBe(false);

    expect(
      isConsultationApprovedForPatient(
        { patientId: 'pat-test-1', prescriptionStatus: 'Approved' },
        'pat-test-1',
        'SC-2026-1099'
      )
    ).toBe(true);

    expect(
      isConsultationApprovedForPatient(
        { patientId: 'pat-test-1', prescriptionStatus: 'Draft' },
        'pat-test-1',
        'SC-2026-1099'
      )
    ).toBe(false);

    expect(
      isConsultationApprovedForPatient(
        { patientId: 'pat-test-2', prescriptionStatus: 'Approved' },
        'pat-test-1',
        'SC-2026-1099'
      )
    ).toBe(false);
  });

  it('validates backup/restore referential integrity and rejects duplicate patientId collisions', async () => {
    const { jsonString } = await buildSanitizedBackupBundle({
      clinicId: 'smartcare-test',
      timezone: 'Asia/Kolkata',
      actorName: 'Test Admin',
      actorUid: 'staff-admin-1',
      actorRole: 'Admin',
      categories: ['patients', 'consultations'],
      datasets: {
        patients: [samplePatientA],
        consultations: [sampleConsultation],
      },
    });

    const validReport = await validateRestoreBackupJson(jsonString, {}, []);
    expect(validReport.valid).toBe(true);
    expect(validReport.errors).toEqual([]);

    // Reject orphaned consultation referencing non-existent patientId
    const { jsonString: orphanJson } = await buildSanitizedBackupBundle({
      clinicId: 'smartcare-test',
      timezone: 'Asia/Kolkata',
      actorName: 'Test Admin',
      actorUid: 'staff-admin-1',
      actorRole: 'Admin',
      categories: ['patients', 'consultations'],
      datasets: {
        patients: [samplePatientA],
        consultations: [{ ...sampleConsultation, id: 'con-orphan', patientId: 'pat-missing' }],
      },
    });
    const orphanReport = await validateRestoreBackupJson(orphanJson, {}, [samplePatientA]);
    expect(orphanReport.valid).toBe(false);
    expect(orphanReport.errors.some((e) => /Referential integrity error/i.test(e))).toBe(true);

    // Reject duplicate clinical patientId assigned to another doc ID
    const { jsonString: dupCodeJson } = await buildSanitizedBackupBundle({
      clinicId: 'smartcare-test',
      timezone: 'Asia/Kolkata',
      actorName: 'Test Admin',
      actorUid: 'staff-admin-1',
      actorRole: 'Admin',
      categories: ['patients'],
      datasets: {
        patients: [{ ...samplePatientA, id: 'pat-different-doc-id' }],
      },
    });
    const dupCodeReport = await validateRestoreBackupJson(dupCodeJson, {}, [samplePatientA]);
    expect(dupCodeReport.valid).toBe(false);
    expect(dupCodeReport.errors.some((e) => /Duplicate patientId/i.test(e))).toBe(true);
  });
});
