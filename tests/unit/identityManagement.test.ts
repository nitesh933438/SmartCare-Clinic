import { describe, expect, it } from 'vitest';
import {
  normalizePhoneNumber,
  isValidPhoneNumber,
  isValidEmailAddress,
  detectPossibleDuplicates,
  updatePatientVerificationStatus,
  savePatientGuardianRecord,
  submitPatientProfileCorrectionRequest,
  reviewPatientProfileCorrectionRequest,
  computeIdentityManagementMetrics,
  IdentityActorContext,
} from '../../src/lib/identityManagement';
import { Patient } from '../../src/types/clinic';

const STAFF_DOCTOR: IdentityActorContext = {
  uid: 'staff-doc-1',
  name: 'Dr. Rajesh Sharma',
  role: 'Doctor',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  status: 'active',
};

const STAFF_RECEPTIONIST: IdentityActorContext = {
  uid: 'staff-rec-1',
  name: 'Anita Desk',
  role: 'Receptionist',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  status: 'active',
};

const PATIENT_1: Patient = {
  id: 'pat-1',
  patientId: 'SC-2026-1001',
  name: 'Rohan Mehta',
  phone: '9876543210',
  age: 34,
  gender: 'Male',
  bloodGroup: 'O+',
  registrationDate: '2026-01-10',
  lastVisit: '2026-12-15',
  allergies: [],
  address: '12 MG Road',
  emergencyContact: {
    name: 'Priya Mehta',
    relationship: 'Spouse',
    phone: '9876500001',
  },
  branchId: 'branch-main',
  status: 'Active',
};

describe('Phase 56 — Patient Registration Verification & Identity Management', () => {
  it('normalizes and validates phone numbers and email addresses', () => {
    expect(normalizePhoneNumber('+91 98765-43210')).toBe('9876543210');
    expect(isValidPhoneNumber('9876543210')).toBe(true);
    expect(isValidPhoneNumber('1234567890')).toBe(false); // does not start with 6-9
    expect(isValidEmailAddress('patient@smartcare.test')).toBe(true);
    expect(isValidEmailAddress('invalid-email')).toBe(false);
  });

  it('detects possible duplicates using normalized phone matching and ID lookup without merging', () => {
    const existing: Patient[] = [
      PATIENT_1,
      {
        ...PATIENT_1,
        id: 'pat-2',
        patientId: 'SC-2026-1002',
        name: 'Rohan Metah', // typo
        phone: '+919876543210', // exact normalized phone match
      },
    ];

    const newPat = {
      id: 'pat-3',
      patientId: 'SC-2026-1003',
      name: 'Rohan Mehta Jr.',
      phone: '9876543210',
      branchId: 'branch-main',
    };

    const dups = detectPossibleDuplicates({ newPatient: newPat, existingPatients: existing });
    expect(dups.length).toBeGreaterThan(0);
    expect(dups[0].matchReason).toBe('Exact Normalized Phone Match');
    expect(dups[0].similarityScore).toBe(95);
    expect(dups[0].reviewStatus).toBe('Pending Review');
  });

  it('manages patient verification status transitions with audit history', () => {
    const result = updatePatientVerificationStatus({
      actor: STAFF_RECEPTIONIST,
      patient: PATIENT_1,
      currentVerificationStatus: 'Not Verified',
      newStatus: 'Verified',
      method: 'Government ID Document',
      notes: 'Verified Aadhaar card at reception desk.',
      nowIso: '2026-12-15T10:00:00Z',
    });

    expect(result.verificationStatus).toBe('Verified');
    expect(result.verificationHistory).toHaveLength(1);
    expect(result.verificationHistory[0].previousStatus).toBe('Not Verified');
    expect(result.verificationHistory[0].newStatus).toBe('Verified');
    expect(result.verificationHistory[0].verifiedByName).toBe('Anita Desk');
  });

  it('restricts guardian record creation and relationship verification to authorized staff', () => {
    const guardian = savePatientGuardianRecord({
      actor: STAFF_DOCTOR,
      patient: PATIENT_1,
      guardianName: 'Sanjay Mehta',
      relationship: 'Parent',
      phone: '9876511111',
      isMinorOrDependent: true,
      relationshipVerificationStatus: 'Verified',
      idDocumentType: 'PAN Card',
      idDocumentNumberLast4: '4321',
      nowIso: '2026-12-15T10:15:00Z',
    });

    expect(guardian.guardianName).toBe('Sanjay Mehta');
    expect(guardian.isMinorOrDependent).toBe(true);
    expect(guardian.relationshipVerificationStatus).toBe('Verified');
    expect(guardian.verifiedByName).toBe('Dr. Rajesh Sharma');

    // Invalid guardian phone throws error
    expect(() =>
      savePatientGuardianRecord({
        actor: STAFF_DOCTOR,
        patient: PATIENT_1,
        guardianName: 'Bad Phone',
        relationship: 'Parent',
        phone: '12345',
        isMinorOrDependent: true,
      })
    ).toThrow(/valid 10-digit guardian mobile number/i);
  });

  it('handles profile correction request submission and staff review workflow', () => {
    const req = submitPatientProfileCorrectionRequest({
      actor: { uid: 'patient-uid-1', name: 'Rohan Mehta', role: 'Patient' },
      patient: PATIENT_1,
      fieldName: 'address',
      previousValueSummary: '12 MG Road',
      proposedValueSummary: '45 Park Street, Sector 4',
      correctionReason: 'Relocated to new residence last week.',
      nowIso: '2026-12-15T10:30:00Z',
    });

    expect(req.status).toBe('Pending Review');
    expect(req.fieldName).toBe('address');
    expect(req.correctionReason.length).toBeGreaterThanOrEqual(5);

    const reviewed = reviewPatientProfileCorrectionRequest({
      actor: STAFF_RECEPTIONIST,
      request: req,
      decision: 'Approved',
      reviewNotes: 'Verified electricity bill for new address.',
      nowIso: '2026-12-15T11:00:00Z',
    });

    expect(reviewed.status).toBe('Approved');
    expect(reviewed.reviewedByName).toBe('Anita Desk');
  });

  it('computes zero-PII identity management dashboard metrics', () => {
    const metrics = computeIdentityManagementMetrics({
      patients: [PATIENT_1],
      duplicates: [],
      corrections: [],
      guardians: [],
      todayIso: '2026-12-15',
      branchId: 'branch-main',
    });

    expect(metrics.totalRegisteredPatients).toBe(1);
    expect(metrics.duplicateReviewCasesCount).toBe(0);
    expect(metrics.pendingCorrectionRequestsCount).toBe(0);
    expect(JSON.stringify(metrics)).not.toContain('Rohan Mehta');
  });
});
