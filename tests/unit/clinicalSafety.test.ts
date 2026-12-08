import { describe, it, expect } from 'vitest';
import {
  assertDoctorCanApprovePrescription,
  buildConsultationRevisionUpdate,
  detectDuplicatePatient,
} from '../../src/lib/medicalRecords';
import { Consultation, Patient, StaffRole } from '../../src/types/clinic';

describe('Clinical Workflow, Patient Safety & Prescription Quality Control Unit Tests', () => {
  const today = '2026-06-01';

  it('rejects prescription approval when attempted by non-doctor role (e.g. Pharmacist or Receptionist)', () => {
    const pharmacistActor = { role: 'Pharmacist' as StaffRole, status: 'active', name: 'Bob' };
    expect(() => assertDoctorCanApprovePrescription(pharmacistActor)).toThrowError(/Doctor/i);

    const receptionActor = { role: 'Receptionist' as StaffRole, status: 'active', name: 'Alice' };
    expect(() => assertDoctorCanApprovePrescription(receptionActor)).toThrowError(/Doctor/i);
  });

  it('allows prescription approval by active Doctor', () => {
    const doctorActor = { role: 'Doctor' as StaffRole, status: 'active', name: 'Dr. House' };
    expect(() => assertDoctorCanApprovePrescription(doctorActor)).not.toThrow();
  });

  it('prevents patient duplicate matching based solely on similar names', () => {
    const existingPatients: Patient[] = [
      {
        id: 'pat-1',
        patientId: 'SC-2026-001',
        name: 'John Smith',
        phone: '9876543210',
        age: 30,
        gender: 'Male',
        bloodGroup: 'O+',
        registrationDate: '2026-01-01',
        lastVisit: '2026-01-01',
        allergies: [],
        address: 'City',
        emergencyContact: { name: 'Jane', relationship: 'Spouse', phone: '123' },
      },
    ];

    // Searching with same name 'John Smith' but different phone and no patientId should return null (no match)
    const match = detectDuplicatePatient(existingPatients, {
      name: 'John Smith',
      phone: '1111111111',
    });
    expect(match).toBeNull();
  });

  it('builds consultation revision update with audit snapshot and incremented revision number', () => {
    const existingConsultation: Consultation = {
      id: 'con-1',
      patientId: 'pat-1',
      patientName: 'John Smith',
      doctorName: 'Dr. House',
      date: today,
      vitals: { bloodPressure: '120/80', pulse: 72, temperature: 98.6, weight: 70, spo2: 98 },
      chiefComplaints: 'Cough',
      diagnosis: 'Common Cold',
      clinicalNotes: 'Rest prescribed',
      followUpDays: 5,
      prescriptionStatus: 'Approved',
      revisionNumber: 1,
      prescriptions: [
        {
          medicineName: 'Paracetamol',
          dosage: '1 tab',
          frequency: 'BD',
          duration: '3 days',
          instructions: 'After food',
        },
      ],
    };

    const doctorActor = { role: 'Doctor' as StaffRole, status: 'active', name: 'Dr. House', uid: 'doc-1' };

    const updated = buildConsultationRevisionUpdate({
      existing: existingConsultation,
      updates: {
        diagnosis: 'Acute Bronchitis',
        clinicalNotes: 'Added cough syrup',
      },
      actor: doctorActor,
      editReason: 'Refined diagnosis after lab review',
      nowIso: '2026-06-01T12:00:00Z',
    });

    expect(updated.diagnosis).toBe('Acute Bronchitis');
    expect(updated.revisionNumber).toBe(2);
    expect(updated.revisionHistory).toHaveLength(1);
    expect(updated.revisionHistory![0].previousDiagnosis).toBe('Common Cold');
    expect(updated.revisionHistory![0].editReason).toBe('Refined diagnosis after lab review');
  });
});
