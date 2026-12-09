import { describe, expect, it } from 'vitest';
import {
  acknowledgeSafetyObservation,
  aggregateClinicalSafetyOperationalSummary,
  assignSafetyConcernToDoctor,
  canPerformDoctorSafetyAssessment,
  canReportSafetyObservation,
  canTransitionSafetyLifecycle,
  canViewClinicalSafetyModule,
  escalateSafetyObservation,
  isSafetyReviewOverdue,
  recordDoctorRiskAssessment,
  releaseSafetyInstructionsToPatient,
  reopenSafetyObservation,
  sanitizeSafetyRecordForPatientPortal,
  transitionSafetyObservationStatus,
  validateAndCreateSafetyObservation,
} from '../../src/lib/clinicalSafety';
import { buildClinicalSafetyNotification } from '../../src/lib/notifications';
import {
  ClinicBranch,
  Patient,
  StaffMember,
} from '../../src/types/clinic';

const BRANCHES: ClinicBranch[] = [
  {
    id: 'branch-main',
    code: 'MAIN',
    name: 'SmartCare Main Branch',
    address: 'MG Road',
    phone: '080-111111',
    email: 'main@smartcare.test',
    timezone: 'Asia/Kolkata',
    openingHours: '09:00',
    closingHours: '20:00',
    active: true,
    isDefault: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'branch-west',
    code: 'WEST',
    name: 'SmartCare West Branch',
    address: 'Indiranagar',
    phone: '080-222222',
    email: 'west@smartcare.test',
    timezone: 'Asia/Kolkata',
    openingHours: '09:00',
    closingHours: '20:00',
    active: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const ACTIVE_PATIENT: Patient = {
  id: 'pat-1',
  patientId: 'SC-2026-1041',
  name: 'Aarav Mehta',
  age: 42,
  gender: 'Male',
  phone: '9876543210',
  emergencyContact: {
    name: 'Meera Mehta',
    relationship: 'Spouse',
    phone: '9876500000',
  },
  bloodGroup: 'O+',
  address: 'Bengaluru',
  allergies: ['Penicillin'],
  chronicConditions: ['Hypertension'],
  registrationDate: '2026-01-10',
  lastVisit: '2026-03-01',
  status: 'Active',
  branchId: 'branch-main',
};

const ARCHIVED_PATIENT: Patient = {
  ...ACTIVE_PATIENT,
  id: 'pat-arch',
  patientId: 'SC-2026-9999',
  status: 'Archived',
};

const DOCTOR_MAIN: StaffMember = {
  id: 'staff-doc-1',
  employeeId: 'EMP-DOC-01',
  uid: 'doc-uid-1',
  name: 'Dr. Sneha Kulkarni',
  designation: 'Senior Physician',
  email: 'sneha@smartcare.test',
  phone: '9000000001',
  role: 'Doctor',
  department: 'Internal Medicine',
  shift: 'Full Day',
  employmentStatus: 'Active',
  status: 'On Duty',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  joiningDate: '2025-01-01',
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
};

const DOCTOR_WEST: StaffMember = {
  id: 'staff-doc-2',
  employeeId: 'EMP-DOC-02',
  uid: 'doc-uid-2',
  name: 'Dr. Vikram Rao',
  designation: 'Consultant Cardiologist',
  email: 'vikram@smartcare.test',
  phone: '9000000002',
  role: 'Doctor',
  department: 'Cardiology',
  shift: 'Full Day',
  employmentStatus: 'Active',
  status: 'On Duty',
  branchId: 'branch-west',
  branchIds: ['branch-west'],
  joiningDate: '2025-01-01',
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
};

const RECEPTIONIST_MAIN = {
  uid: 'recep-uid-1',
  name: 'Priya Menon',
  role: 'Receptionist' as const,
  status: 'active' as const,
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const PHARMACIST_MAIN = {
  uid: 'pharm-uid-1',
  name: 'Arjun Nair',
  role: 'Pharmacist' as const,
  status: 'active' as const,
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const ADMIN_ALL = {
  uid: 'admin-uid-1',
  name: 'Dr. Rajesh Sharma (Admin)',
  role: 'Admin' as const,
  status: 'active' as const,
  branchId: 'branch-main',
  branchIds: ['branch-main', 'branch-west'],
};

const ACCOUNTANT = {
  uid: 'acct-uid-1',
  name: 'Suresh Iyer',
  role: 'Accountant' as const,
  status: 'active' as const,
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const DOC_ACTOR_MAIN = {
  uid: 'doc-uid-1',
  name: DOCTOR_MAIN.name,
  role: 'Doctor' as const,
  status: 'active' as const,
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const DOC_ACTOR_WEST = {
  uid: 'doc-uid-2',
  name: DOCTOR_WEST.name,
  role: 'Doctor' as const,
  status: 'active' as const,
  branchId: 'branch-west',
  branchIds: ['branch-west'],
};

describe('Phase 47: Clinical Risk Assessment & Patient Safety Monitoring', () => {
  it('1. creates staff clinical safety observation linked to permanent patient ID with unconfirmed concern-only status and zero auto-risk score', () => {
    const obs = validateAndCreateSafetyObservation({
      existingObservations: [],
      patient: ACTIVE_PATIENT,
      branchId: 'branch-main',
      category: 'Medication Safety Concern',
      description: 'Possible duplicate antihypertensive noted during pharmacy counseling check.',
      sourceOfInformation: 'Prescription / Pharmacy Check',
      linkedRecordType: 'prescription',
      linkedRecordId: 'rx-1',
      linkedRecordReference: 'RX-2026-0101',
      assignedDoctor: DOCTOR_MAIN,
      dueReviewAt: '2026-03-10',
      actor: PHARMACIST_MAIN,
      todayIso: '2026-03-09',
    });

    expect(obs.safetyReference).toBe('SAF-2026-0001');
    expect(obs.patientId).toBe(ACTIVE_PATIENT.id);
    expect(obs.patientCode).toBe(ACTIVE_PATIENT.patientId);
    expect(obs.linkedRecordType).toBe('prescription');
    expect(obs.linkedRecordId).toBe('rx-1');
    expect(obs.concernOnly).toBe(true);
    expect(obs.doctorConfirmed).toBe(false);
    expect(obs.doctorAssessment).toBeUndefined();
    expect(obs.status).toBe('Pending Review');
    expect(obs.releasedToPatient).toBe(false);
    expect(obs.patientInstructionsApproved).toBe(false);
    expect(obs.statusHistory).toHaveLength(2);
  });

  it('2. rejects observation creation for archived patients or empty/short descriptions', () => {
    expect(() =>
      validateAndCreateSafetyObservation({
        existingObservations: [],
        patient: ARCHIVED_PATIENT,
        category: 'Follow-Up Concern',
        description: 'Missed post-discharge follow-up call.',
        sourceOfInformation: 'Follow-Up / Patient Contact',
        actor: RECEPTIONIST_MAIN,
      })
    ).toThrow(/archived/i);

    expect(() =>
      validateAndCreateSafetyObservation({
        existingObservations: [],
        patient: ACTIVE_PATIENT,
        category: 'Follow-Up Concern',
        description: 'bad',
        sourceOfInformation: 'Follow-Up / Patient Contact',
        actor: RECEPTIONIST_MAIN,
      })
    ).toThrow(/at least 5 characters/i);
  });

  it('3. enforces Doctor-only clinical risk assessment and denies Receptionist, Pharmacist, Admin, and Accountant', () => {
    const obs = validateAndCreateSafetyObservation({
      existingObservations: [],
      patient: ACTIVE_PATIENT,
      category: 'Abnormal Observation Requiring Review',
      description: 'Triage BP reading repeated twice and flagged for attending doctor assessment.',
      sourceOfInformation: 'Vitals Observation',
      actor: RECEPTIONIST_MAIN,
    });

    expect(canPerformDoctorSafetyAssessment(RECEPTIONIST_MAIN, 'branch-main')).toBe(false);
    expect(canPerformDoctorSafetyAssessment(PHARMACIST_MAIN, 'branch-main')).toBe(false);
    expect(canPerformDoctorSafetyAssessment(ADMIN_ALL, 'branch-main')).toBe(false);
    expect(canPerformDoctorSafetyAssessment(ACCOUNTANT, 'branch-main')).toBe(false);
    expect(canPerformDoctorSafetyAssessment(DOC_ACTOR_MAIN, 'branch-main')).toBe(true);

    for (const nonDoc of [RECEPTIONIST_MAIN, PHARMACIST_MAIN, ADMIN_ALL, ACCOUNTANT]) {
      expect(() =>
        recordDoctorRiskAssessment({
          observation: obs,
          riskCategory: 'High',
          clinicalAssessment: 'Attempting unauthorized confirmation.',
          assessmentReason: 'Unauthorized actor check.',
          requiredReviewAction: 'Review immediately.',
          reviewDate: '2026-03-09',
          actor: nonDoc,
        })
      ).toThrow(/active Doctor/i);
    }
  });

  it('4. preserves zero automatic risk classification and records manual Doctor-selected risk category & assessment history', () => {
    const initial = validateAndCreateSafetyObservation({
      existingObservations: [],
      patient: ACTIVE_PATIENT,
      category: 'Allergy Safety Concern',
      description: 'Patient reported mild rash history on sulfa drugs at front desk.',
      sourceOfInformation: 'Allergy / ADR Record',
      linkedRecordType: 'allergy',
      linkedRecordId: 'alg-1',
      linkedRecordReference: 'ALG-2026-0001',
      actor: RECEPTIONIST_MAIN,
    });

    const assessed = recordDoctorRiskAssessment({
      observation: initial,
      riskCategory: 'Moderate',
      clinicalAssessment: 'Confirmed non-severe historical reaction; updated allergy alert reference.',
      assessmentReason: 'Clinician reviewed allergy documentation with patient.',
      requiredReviewAction: 'Verify sulfa avoidance prior to future prescribing.',
      urgentClinicalGuidanceNotice: 'Escalate to attending physician before any antibiotic substitution.',
      reviewDate: '2026-03-09',
      nextReviewDate: '2026-03-20',
      nextStatus: 'Monitoring',
      actor: DOC_ACTOR_MAIN,
    });

    expect(assessed.doctorConfirmed).toBe(true);
    expect(assessed.concernOnly).toBe(false);
    expect(assessed.status).toBe('Monitoring');
    expect(assessed.doctorAssessment?.riskCategory).toBe('Moderate');
    expect(assessed.assessmentHistory).toHaveLength(1);
    expect(assessed.dueReviewAt).toBe('2026-03-20');

    // Second clinical review appends immutably without overwriting prior assessment
    const reassessed = recordDoctorRiskAssessment({
      observation: assessed,
      riskCategory: 'Low',
      clinicalAssessment: 'Follow-up completed; allergy reconciliation verified.',
      assessmentReason: 'Stable outpatient follow-up.',
      requiredReviewAction: 'Routine chart maintenance.',
      reviewDate: '2026-03-20',
      nextStatus: 'Action Required',
      actor: DOC_ACTOR_MAIN,
    });
    expect(reassessed.assessmentHistory).toHaveLength(2);
    expect(reassessed.assessmentHistory[0].riskCategory).toBe('Moderate');
    expect(reassessed.assessmentHistory[1].riskCategory).toBe('Low');
  });

  it('5. validates lifecycle state transitions and enforces mandatory reason when reopening', () => {
    const obs = validateAndCreateSafetyObservation({
      existingObservations: [],
      patient: ACTIVE_PATIENT,
      category: 'Follow-Up Concern',
      description: 'Lab follow-up pending appointment check.',
      sourceOfInformation: 'Laboratory Report',
      actor: RECEPTIONIST_MAIN,
    });

    // Cannot jump directly from Pending Review to Closed without Doctor assessment & Resolved
    expect(() =>
      transitionSafetyObservationStatus({
        observation: obs,
        nextStatus: 'Closed',
        actor: DOC_ACTOR_MAIN,
      })
    ).toThrow(/cannot transition/i);

    const assessed = recordDoctorRiskAssessment({
      observation: obs,
      riskCategory: 'Low',
      clinicalAssessment: 'Reviewed lab report; no acute clinical issue.',
      assessmentReason: 'Normal clinical review.',
      requiredReviewAction: 'Close safety flag.',
      reviewDate: '2026-03-09',
      nextStatus: 'Resolved',
      resolutionSummary: 'Resolved after physician lab check.',
      actor: DOC_ACTOR_MAIN,
    });

    const closed = transitionSafetyObservationStatus({
      observation: assessed,
      nextStatus: 'Closed',
      actor: ADMIN_ALL,
    });
    expect(closed.status).toBe('Closed');

    // Reopening without a documented reason is blocked
    expect(() =>
      reopenSafetyObservation({
        observation: closed,
        actor: DOC_ACTOR_MAIN,
        reason: 'ok',
      })
    ).toThrow(/mandatory/i);

    const reopened = reopenSafetyObservation({
      observation: closed,
      actor: DOC_ACTOR_MAIN,
      reason: 'Patient called reporting new mild dizziness requiring fresh review.',
      dueReviewAt: '2026-03-12',
    });
    expect(reopened.status).toBe('Reopened');
    expect(reopened.reopenCount).toBe(1);
    expect(reopened.lastReopenReason).toContain('dizziness');
  });

  it('6. handles doctor assignment, overdue detection, escalation, and clinician acknowledgement', () => {
    const obs = validateAndCreateSafetyObservation({
      existingObservations: [],
      patient: ACTIVE_PATIENT,
      category: 'Abnormal Observation Requiring Review',
      description: 'Delayed follow-up callback on pending lab check.',
      sourceOfInformation: 'Laboratory Report',
      dueReviewAt: '2026-03-05',
      actor: RECEPTIONIST_MAIN,
    });

    // Overdue detection compares dueReviewAt against clinic today when open
    expect(isSafetyReviewOverdue(obs, '2026-03-09')).toBe(true);
    expect(isSafetyReviewOverdue(obs, '2026-03-04')).toBe(false);

    // Cross-branch doctor cannot be assigned to branch-main case
    expect(() =>
      assignSafetyConcernToDoctor({
        observation: obs,
        targetDoctor: DOCTOR_WEST,
        actor: ADMIN_ALL,
      })
    ).toThrow(/not assigned to branch/i);

    const assigned = assignSafetyConcernToDoctor({
      observation: obs,
      targetDoctor: DOCTOR_MAIN,
      dueReviewAt: '2026-03-05',
      actor: ADMIN_ALL,
    });
    expect(assigned.assignedDoctorUid).toBe(DOCTOR_MAIN.uid);

    const escalated = escalateSafetyObservation({
      observation: assigned,
      targetDoctor: DOCTOR_MAIN,
      reason: 'Review is overdue by 4 days and requires immediate attending review.',
      actor: ADMIN_ALL,
      todayIso: '2026-03-09',
    });
    expect(escalated.escalated).toBe(true);
    expect(escalated.escalationHistory).toHaveLength(1);
    expect(escalated.escalationHistory[0].overdueDetected).toBe(true);

    // Non-doctor cannot acknowledge escalation
    expect(() =>
      acknowledgeSafetyObservation({
        observation: escalated,
        actor: ADMIN_ALL,
      })
    ).toThrow(/active Doctor/i);

    const acked = acknowledgeSafetyObservation({
      observation: escalated,
      actor: DOC_ACTOR_MAIN,
      acknowledgementNotes: 'Reviewed escalation and scheduled same-day telehealth check.',
      actionTaken: 'Patient contacted for clinic follow-up slot.',
    });
    expect(acked.acknowledgedByUid).toBe(DOCTOR_MAIN.uid);
    expect(acked.escalationHistory[0].acknowledgedAt).toBeTruthy();
    expect(acked.escalationHistory[0].actionTaken).toContain('follow-up slot');
  });

  it('7. enforces Patient Portal privacy isolation: hides internal staff observations and risk categories until Doctor releases explicit patient guidance', () => {
    const unverifiedConcern = validateAndCreateSafetyObservation({
      existingObservations: [],
      patient: ACTIVE_PATIENT,
      category: 'Clinical Documentation Concern',
      description: 'Internal staff concern noting missing medication signature.',
      sourceOfInformation: 'Prescription / Pharmacy Check',
      actor: PHARMACIST_MAIN,
    });

    // Unconfirmed observation NEVER exposed to patient portal
    expect(sanitizeSafetyRecordForPatientPortal(unverifiedConcern)).toBeNull();

    // Non-doctor cannot release patient instructions
    expect(() =>
      releaseSafetyInstructionsToPatient({
        observation: unverifiedConcern,
        patientInstructionsText: 'Please come in.',
        actor: RECEPTIONIST_MAIN,
      })
    ).toThrow(/active Doctor/i);

    // Doctor assessment alone (without explicit portal release) stays internal
    const doctorAssessedInternalOnly = recordDoctorRiskAssessment({
      observation: unverifiedConcern,
      riskCategory: 'High',
      clinicalAssessment: 'Internal chart clinical assessment note not for raw patient feed.',
      assessmentReason: 'Internal review only.',
      requiredReviewAction: 'Verify dosage with patient at next visit.',
      reviewDate: '2026-03-09',
      nextReviewDate: '2026-03-14',
      nextStatus: 'Monitoring',
      actor: DOC_ACTOR_MAIN,
    });
    expect(sanitizeSafetyRecordForPatientPortal(doctorAssessedInternalOnly)).toBeNull();

    // Doctor explicitly publishes patient-facing guidance
    const released = releaseSafetyInstructionsToPatient({
      observation: doctorAssessedInternalOnly,
      patientInstructionsText:
        'Please bring your current medication strips to your scheduled review on 14 Mar 2026.',
      actor: DOC_ACTOR_MAIN,
    });
    const portalView = sanitizeSafetyRecordForPatientPortal(released);
    expect(portalView).not.toBeNull();
    expect(portalView?.patientInstructionsText).toContain('medication strips');
    expect(portalView?.doctorName).toBe(DOCTOR_MAIN.name);
    // Strict redaction check: internal fields must NOT appear on PatientPortalSafetyNotice
    expect(JSON.stringify(portalView)).not.toContain('High');
    expect(JSON.stringify(portalView)).not.toContain('Internal staff concern');
    expect(JSON.stringify(portalView)).not.toContain('Internal chart clinical assessment');
    expect(JSON.stringify(portalView)).not.toContain(PHARMACIST_MAIN.uid);
  });

  it('8. enforces strict branch isolation and Accountant module denial across domain checks and operational summaries', () => {
    expect(canViewClinicalSafetyModule(ACCOUNTANT)).toBe(false);
    expect(canReportSafetyObservation(ACCOUNTANT, 'branch-main')).toBe(false);
    expect(canTransitionSafetyLifecycle(ACCOUNTANT, 'Pending Review', 'Resolved', 'branch-main')).toBe(
      false
    );

    // Receptionist / Doctor restricted to branch-main cannot create or assess records in branch-west
    expect(() =>
      validateAndCreateSafetyObservation({
        existingObservations: [],
        patient: ACTIVE_PATIENT,
        branchId: 'branch-west',
        category: 'Follow-Up Concern',
        description: 'Cross-branch unauthorized entry attempt.',
        sourceOfInformation: 'Follow-Up / Patient Contact',
        actor: RECEPTIONIST_MAIN,
      })
    ).toThrow(/Branch isolation/i);

    const westObs = validateAndCreateSafetyObservation({
      existingObservations: [],
      patient: ACTIVE_PATIENT,
      branchId: 'branch-west',
      category: 'Follow-Up Concern',
      description: 'West branch follow-up safety note.',
      sourceOfInformation: 'Follow-Up / Patient Contact',
      dueReviewAt: '2026-03-01',
      actor: DOC_ACTOR_WEST,
    });

    const mainObs = validateAndCreateSafetyObservation({
      existingObservations: [],
      patient: ACTIVE_PATIENT,
      branchId: 'branch-main',
      category: 'Medication Safety Concern',
      description: 'Main branch safety concern awaiting clinician review.',
      sourceOfInformation: 'Prescription / Pharmacy Check',
      dueReviewAt: '2026-03-02',
      actor: PHARMACIST_MAIN,
    });

    // Accountant operational summary stays strictly unauthorized & zeroed
    const acctSummary = aggregateClinicalSafetyOperationalSummary({
      observations: [mainObs, westObs],
      branches: BRANCHES,
      actor: ACCOUNTANT,
      todayIso: '2026-03-09',
    });
    expect(acctSummary.authorized).toBe(false);
    expect(acctSummary.totalOpen).toBe(0);

    // Main-branch doctor sees only main-branch aggregate counts, with zero patient PII and zero doctor rankings
    const mainDocSummary = aggregateClinicalSafetyOperationalSummary({
      observations: [mainObs, westObs],
      branches: BRANCHES,
      actor: DOC_ACTOR_MAIN,
      todayIso: '2026-03-09',
    });
    expect(mainDocSummary.authorized).toBe(true);
    expect(mainDocSummary.totalOpen).toBe(1);
    expect(mainDocSummary.overdueSafetyReviews).toBe(1);
    expect(mainDocSummary.branchBreakdown).toHaveLength(1);
    expect(mainDocSummary.branchBreakdown[0].branchId).toBe('branch-main');
    expect(JSON.stringify(mainDocSummary)).not.toContain(ACTIVE_PATIENT.name);
    expect(JSON.stringify(mainDocSummary)).not.toContain(ACTIVE_PATIENT.patientId);
  });

  it('9. builds privacy-safe clinical_safety notifications without leaking patient PII or raw clinical descriptions', () => {
    const notif = buildClinicalSafetyNotification({
      type: 'safety_escalation_triggered',
      safetyId: 'saf-123',
      safetyReference: 'SAF-2026-0042',
      branchId: 'branch-main',
      recipientUid: DOCTOR_MAIN.uid,
      createdByUid: ADMIN_ALL.uid,
    });

    expect(notif.category).toBe('clinical_safety');
    expect(notif.priority).toBe('high');
    expect(notif.recipientUid).toBe(DOCTOR_MAIN.uid);
    expect(notif.actionModule).toBe('clinicalSafety');
    expect(notif.message).toContain('SAF-2026-0042');
    expect(notif.message).not.toContain(ACTIVE_PATIENT.name);
  });
});
