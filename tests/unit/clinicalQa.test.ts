import { describe, it, expect } from 'vitest';
import {
  DEFAULT_QA_CHECKLIST_TEMPLATES,
  addClinicalQaFinding,
  aggregateClinicalQaDashboardSummary,
  approveQaCorrectionByDoctor,
  assertNotModifyingOwnAuditorPermissions,
  assignClinicalQaReviewer,
  auditPrescriptionDocumentation,
  buildClinicalQaReviewCase,
  canAccessQaCase,
  canConfigureQaChecklists,
  canCreateQaReviewCase,
  canExecuteClinicalCorrectionForRecordType,
  canViewClinicalQaModule,
  closeClinicalQaCase,
  evaluateRecordDocumentationChecklist,
  recordVersionedClinicalCorrection,
  requestClinicalQaClarification,
  requestClinicalQaCorrection,
  resolveClinicalQaCase,
  submitClinicalQaClarification,
} from '../../src/lib/clinicalQa';
import { buildConsultationRevisionUpdate } from '../../src/lib/medicalRecords';
import {
  ClinicBranch,
  ClinicalQaChecklistTemplate,
  ClinicalQaReviewCase,
  Consultation,
  DispensingRecord,
  Patient,
  PrescriptionRecord,
  StaffMember,
} from '../../src/types/clinic';
import {
  ROLE_ALLOWED_CATEGORIES,
  buildClinicalQaNotification,
  canUserViewNotification,
} from '../../src/lib/notifications';
import { hasModulePermission, DEFAULT_ROLE_PERMISSIONS } from '../../src/lib/permissions';

describe('Phase 48 — Clinical Quality Assurance & Medical Record Audit Unit Tests', () => {
  const branches: ClinicBranch[] = [
    {
      id: 'branch-main',
      code: 'MAIN',
      name: 'SmartCare Main Branch',
      address: '100 Main St',
      phone: '9999999999',
      email: 'main@smartcare.test',
      timezone: 'Asia/Kolkata',
      openingHours: '09:00',
      closingHours: '20:00',
      active: true,
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'branch-north',
      code: 'NORTH',
      name: 'SmartCare North Clinic',
      address: '200 North Rd',
      phone: '8888888888',
      email: 'north@smartcare.test',
      timezone: 'Asia/Kolkata',
      openingHours: '09:00',
      closingHours: '20:00',
      active: true,
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ];

  const patient: Patient = {
    id: 'pat-qa-1',
    patientId: 'SC-2026-901',
    name: 'Asha Kulkarni',
    phone: '9876500001',
    age: 34,
    gender: 'Female',
    bloodGroup: 'B+',
    registrationDate: '2026-01-10',
    lastVisit: '2026-06-15',
    allergies: ['Penicillin'],
    address: 'Pune',
    branchId: 'branch-main',
    emergencyContact: { name: 'Rohan', relationship: 'Spouse', phone: '9876500002' },
  };

  const adminActor = {
    uid: 'uid-admin',
    name: 'Clinic Admin',
    role: 'Admin' as const,
    status: 'active' as const,
    branchId: 'branch-main',
    branchIds: ['branch-main', 'branch-north'],
  };

  const doctorActor = {
    uid: 'uid-doc',
    name: 'Dr. Ananya Sharma',
    role: 'Doctor' as const,
    status: 'active' as const,
    branchId: 'branch-main',
    branchIds: ['branch-main'],
  };

  const auditorReceptionist = {
    uid: 'uid-aud-rec',
    name: 'Meera Auditor',
    role: 'Receptionist' as const,
    status: 'active' as const,
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    clinicalAuditorAuthorized: true,
    auditScopeBranchIds: ['branch-main'],
  };

  const plainReceptionist = {
    uid: 'uid-rec-plain',
    name: 'Riya Desk',
    role: 'Receptionist' as const,
    status: 'active' as const,
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    clinicalAuditorAuthorized: false,
  };

  const accountantActor = {
    uid: 'uid-acct',
    name: 'Finance Accountant',
    role: 'Accountant' as const,
    status: 'active' as const,
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    clinicalAuditorAuthorized: true, // Even if forced, Accountant must remain denied
  };

  it('1. Evaluates configurable documentation checklists structurally without clinical verdicts', () => {
    const template: ClinicalQaChecklistTemplate = DEFAULT_QA_CHECKLIST_TEMPLATES.find(
      (t) => t.recordType === 'consultation'
    )!;

    const incompleteConsultation: Partial<Consultation> = {
      id: 'con-inc-1',
      patientId: patient.id,
      chiefComplaints: '',
      diagnosis: 'Acute Rhinitis',
      vitals: { bloodPressure: '', pulse: 0, temperature: 0, weight: 0, spo2: 0 },
      clinicalNotes: '',
    };

    const result = evaluateRecordDocumentationChecklist({
      recordType: 'consultation',
      recordId: 'con-inc-1',
      recordReference: 'CON-INC-1',
      template,
      recordData: incompleteConsultation as Record<string, unknown>,
      patient,
    });

    expect(result.passesChecklist).toBe(false);
    expect(result.missingDocumentationIssues.length).toBe(2);
    expect(result.missingDocumentationIssues.every((i) => i.issueType === 'Documentation Issue')).toBe(
      true
    );
    expect(result.missingDocumentationIssues.map((i) => i.fieldLabel)).toEqual([
      'Chief Complaints Recorded',
      'Baseline Vitals Recorded',
    ]);
  });

  it('2. Prevents duplicate active QA review cases for the same record and category while allowing after Close', () => {
    const firstCase = buildClinicalQaReviewCase({
      actor: auditorReceptionist,
      existingCases: [],
      patient,
      branchId: 'branch-main',
      recordType: 'consultation',
      recordId: 'con-1',
      recordReference: 'CON-1',
      reviewCategory: 'Documentation Completeness',
      initialFindings: [
        {
          category: 'Missing Documentation',
          fieldLabel: 'Chief Complaints',
          description: 'Chief complaints missing on encounter note.',
        },
      ],
    });

    expect(() =>
      buildClinicalQaReviewCase({
        actor: auditorReceptionist,
        existingCases: [firstCase],
        patient,
        branchId: 'branch-main',
        recordType: 'consultation',
        recordId: 'con-1',
        recordReference: 'CON-1',
        reviewCategory: 'Documentation Completeness',
      })
    ).toThrow(/Duplicate active review prevented/i);

    const resolved = resolveClinicalQaCase({
      actor: auditorReceptionist,
      reviewCase: firstCase,
      resolutionStatus: 'Documentation Clarified',
      resolutionNotes: 'Clinician clarified missing complaints in chart.',
    });
    const closed = closeClinicalQaCase({
      actor: auditorReceptionist,
      reviewCase: resolved,
    });

    const newAfterClose = buildClinicalQaReviewCase({
      actor: auditorReceptionist,
      existingCases: [closed],
      patient,
      branchId: 'branch-main',
      recordType: 'consultation',
      recordId: 'con-1',
      recordReference: 'CON-1',
      reviewCategory: 'Documentation Completeness',
    });
    expect(newAfterClose.caseReference).toBe('QA-2026-0002');
    expect(newAfterClose.status).toBe('Pending');
  });

  it('3. Enforces least-privilege permissions, branch scope, and denies Accountant and self-escalation', () => {
    expect(canViewClinicalQaModule(accountantActor)).toBe(false);
    expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Accountant', 'clinicalQa', 'view')).toBe(false);
    expect(canCreateQaReviewCase(plainReceptionist, 'branch-main')).toBe(false);
    expect(canCreateQaReviewCase(auditorReceptionist, 'branch-main')).toBe(true);
    expect(canCreateQaReviewCase(auditorReceptionist, 'branch-north')).toBe(false);
    expect(canConfigureQaChecklists(auditorReceptionist)).toBe(false);
    expect(canConfigureQaChecklists(doctorActor)).toBe(true);

    // Admin self-escalation prevention
    expect(() =>
      assertNotModifyingOwnAuditorPermissions('uid-admin', 'uid-admin', 'admin@clinic.com', 'admin@clinic.com')
    ).toThrow(/Privilege safety violation/i);

    const mainCase = buildClinicalQaReviewCase({
      actor: adminActor,
      existingCases: [],
      patient,
      branchId: 'branch-main',
      recordType: 'diagnosis',
      recordId: 'con-9',
      recordReference: 'CON-9',
      reviewCategory: 'Documentation Completeness',
    });

    // Unassigned non-auditor receptionist cannot freely browse Pending cases
    expect(canAccessQaCase(plainReceptionist, mainCase)).toBe(false);
    // Once clarification is requested, scoped branch staff can access to respond
    const clarifiedCase = requestClinicalQaClarification({
      actor: adminActor,
      reviewCase: mainCase,
      reason: 'Please clarify ICD documentation detail.',
    });
    expect(canAccessQaCase(plainReceptionist, clarifiedCase)).toBe(true);
    expect(canAccessQaCase(accountantActor, clarifiedCase)).toBe(false);
  });

  it('4. Blocks Auditors and Admins from overwriting clinical records; requires Doctor/authorized clinician amendments', () => {
    expect(canExecuteClinicalCorrectionForRecordType(auditorReceptionist, 'consultation').allowed).toBe(
      false
    );
    expect(canExecuteClinicalCorrectionForRecordType(adminActor, 'prescription').allowed).toBe(false);
    expect(canExecuteClinicalCorrectionForRecordType(doctorActor, 'consultation').allowed).toBe(true);
    expect(
      canExecuteClinicalCorrectionForRecordType(
        { uid: 'uid-pharm', name: 'Pharm', role: 'Pharmacist', status: 'active' },
        'vaccination'
      ).allowed
    ).toBe(true);

    const qaCase = buildClinicalQaReviewCase({
      actor: auditorReceptionist,
      existingCases: [],
      patient,
      branchId: 'branch-main',
      recordType: 'consultation',
      recordId: 'con-1',
      recordReference: 'CON-1',
      reviewCategory: 'Documentation Completeness',
    });

    expect(() =>
      recordVersionedClinicalCorrection({
        actor: adminActor,
        reviewCase: qaCase,
        correctionReason: 'Trying direct admin override',
        amendmentSummary: 'Admin direct edit',
        previousSnapshotSummary: 'Original diagnosis',
      })
    ).toThrow(/cannot overwrite or modify/i);
  });

  it('5. Audits prescription authorization, patient linkage, allergy warning ack, and dispensing linkage without clinical judgment', () => {
    const draftRxWithMissingAck: PrescriptionRecord = {
      id: 'rx-1',
      rxNumber: 'RX-2026-101',
      patientId: 'missing-patient',
      patientName: 'Unknown',
      doctorName: 'Dr. Sharma',
      date: '2026-06-15',
      diagnosis: 'URI',
      prescriptionStatus: 'Draft',
      dispensingStatus: 'Fully Dispensed',
      allergyCheckSnapshot: {
        hasWarnings: true,
        hasCriticalWarnings: true,
        ingredientMappingLimitationsNotice: 'Ingredient check performed against mapped entries.',
        warnings: [
          {
            medicineName: 'Amoxicillin',
            matchedSubstance: 'Penicillin',
            matchType: 'Ingredient / Class Match',
            allergyRecordId: 'alg-1',
            allergyReference: 'ALG-1',
            verificationStatus: 'Doctor Verified',
            severity: 'Severe',
            reportedReaction: 'Anaphylaxis',
            isDoctorVerified: true,
            warningLevel: 'CRITICAL_DOCTOR_VERIFIED',
          },
        ],
      },
      items: [
        {
          medicineName: 'Amoxicillin 500mg',
          dosage: '',
          frequency: 'TID',
          duration: '5 days',
          instructions: 'After food',
        },
      ],
    };

    const failAudit = auditPrescriptionDocumentation({
      prescription: draftRxWithMissingAck,
      dispensingRecords: [],
      patients: [patient],
    });

    expect(failAudit.passesDocumentationAudit).toBe(false);
    expect(failAudit.doctorAuthorized).toBe(false);
    expect(failAudit.patientLinked).toBe(false);
    expect(failAudit.hasMedicationDocumentation).toBe(false);
    expect(failAudit.allergyAcknowledgementRecorded).toBe(false);
    expect(failAudit.dispensingLinked).toBe(false);
    expect(failAudit.documentationIssues.length).toBe(5);

    const passingRx: PrescriptionRecord = {
      id: 'rx-2',
      rxNumber: 'RX-2026-102',
      patientId: patient.id,
      patientName: patient.name,
      doctorId: 'doc-1',
      doctorName: 'Dr. Ananya Sharma',
      date: '2026-06-15',
      diagnosis: 'Fever',
      prescriptionStatus: 'Approved',
      approvedByUid: 'uid-doc',
      approvedByName: 'Dr. Ananya Sharma',
      dispensingStatus: 'Fully Dispensed',
      allergyCheckSnapshot: {
        hasWarnings: false,
        hasCriticalWarnings: false,
        ingredientMappingLimitationsNotice: 'No matched allergies.',
        warnings: [],
      },
      items: [
        {
          medicineName: 'Paracetamol 500mg',
          dosage: '1 tab',
          frequency: 'SOS',
          duration: '3 days',
          instructions: 'After food',
        },
      ],
    };

    const dispensing: DispensingRecord = {
      id: 'disp-1',
      dispenseMode: 'prescription',
      prescriptionId: 'rx-2',
      patientId: patient.id,
      patientName: patient.name,
      branchId: 'branch-main',
      billingStatus: 'Unbilled',
      status: 'Dispensed',
      dispensedAt: '2026-06-15T11:00:00Z',
      dispensedByUid: 'uid-pharm',
      dispensedByName: 'Pharmacist',
      items: [],
    };

    const passAudit = auditPrescriptionDocumentation({
      prescription: passingRx,
      dispensingRecords: [dispensing],
      patients: [patient],
    });
    expect(passAudit.passesDocumentationAudit).toBe(true);
    expect(passAudit.documentationIssues).toHaveLength(0);
  });

  it('6. Preserves immutable version history on clinical correction and enforces Doctor sign-off before resolution', () => {
    const existingConsultation: Consultation = {
      id: 'con-rev-1',
      patientId: patient.id,
      patientName: patient.name,
      doctorName: 'Dr. Ananya Sharma',
      date: '2026-06-15',
      vitals: { bloodPressure: '120/80', pulse: 74, temperature: 98.4, weight: 60, spo2: 99 },
      chiefComplaints: '',
      diagnosis: 'Viral Pyrexia',
      clinicalNotes: 'Hydration',
      followUpDays: 3,
      prescriptionStatus: 'Approved',
      revisionNumber: 1,
      branchId: 'branch-main',
      prescriptions: [],
    };

    const revisedConsultation = buildConsultationRevisionUpdate({
      existing: existingConsultation,
      updates: { chiefComplaints: 'Fever x 2 days, mild myalgia' },
      editReason: 'QA completeness addendum',
      actor: { uid: doctorActor.uid, name: doctorActor.name, role: doctorActor.role, status: 'active' },
    });

    expect(revisedConsultation.revisionNumber).toBe(2);
    expect(revisedConsultation.revisionHistory).toHaveLength(1);
    expect(revisedConsultation.revisionHistory?.[0].previousChiefComplaints).toBe('');

    const pharmacistActor = {
      uid: 'uid-pharm',
      name: 'Raj Pharmacist',
      role: 'Pharmacist' as const,
      status: 'active' as const,
      branchId: 'branch-main',
      branchIds: ['branch-main'],
    };

    const vaxCase = buildClinicalQaReviewCase({
      actor: adminActor,
      existingCases: [],
      patient,
      branchId: 'branch-main',
      recordType: 'vaccination',
      recordId: 'vax-1',
      recordReference: 'VAX-2026-01',
      reviewCategory: 'Consent & Procedure Documentation',
    });

    const strictTpl: ClinicalQaChecklistTemplate = {
      ...DEFAULT_QA_CHECKLIST_TEMPLATES.find((t) => t.recordType === 'vaccination')!,
      requireDoctorSignOffOnCorrection: true,
    };

    const withCorrection = recordVersionedClinicalCorrection({
      actor: pharmacistActor,
      reviewCase: vaxCase,
      correctionReason: 'Added verified lot number to amendment history',
      amendmentSummary: 'Lot VAC-778 documented on revision #2',
      previousSnapshotSummary: 'Batch number blank on revision #1',
      revisionNumber: 2,
      template: strictTpl,
    });

    // Cannot resolve until Doctor explicitly approves sign-off
    expect(() =>
      resolveClinicalQaCase({
        actor: adminActor,
        reviewCase: withCorrection,
        resolutionStatus: 'Versioned Correction Verified',
        resolutionNotes: 'Batch reference corrected.',
      })
    ).toThrow(/requires Doctor approval sign-off/i);

    const signedOff = approveQaCorrectionByDoctor({
      actor: doctorActor,
      reviewCase: withCorrection,
      correctionId: withCorrection.correctionReferences[0].id,
      approvalNotes: 'Verified lot documentation.',
    });

    const resolved = resolveClinicalQaCase({
      actor: adminActor,
      reviewCase: signedOff,
      resolutionStatus: 'Versioned Correction Verified',
      resolutionNotes: 'Doctor signed off batch documentation amendment.',
    });
    expect(resolved.status).toBe('Resolved');
    expect(resolved.findings.every((f) => f.status === 'Verified Closed')).toBe(true);
  });

  it('7. Tracks full workflow history across assignment, findings, clarifications, correction request, and closure', () => {
    const reviewerStaff: StaffMember = {
      id: 'st-doc-1',
      employeeId: 'EMP-DOC-1',
      uid: doctorActor.uid,
      name: doctorActor.name,
      role: 'Doctor',
      designation: 'Consultant',
      department: 'General Medicine',
      phone: '9999990001',
      email: 'doc@smartcare.test',
      shift: 'Morning (8 AM - 2 PM)',
      status: 'On Duty',
      employmentStatus: 'Active',
      joiningDate: '2025-01-01',
      branchId: 'branch-main',
      branchIds: ['branch-main'],
      createdAt: '2025-01-01T00:00:00Z',
      updatedAt: '2025-01-01T00:00:00Z',
    };

    const c0 = buildClinicalQaReviewCase({
      actor: auditorReceptionist,
      existingCases: [],
      patient,
      branchId: 'branch-main',
      recordType: 'procedure',
      recordId: 'proc-1',
      recordReference: 'PROC-2026-001',
      reviewCategory: 'Consent & Procedure Documentation',
    });
    const c1 = addClinicalQaFinding({
      actor: auditorReceptionist,
      reviewCase: c0,
      category: 'Missing Approval / Authorization',
      fieldLabel: 'Informed Consent',
      description: 'Consent acknowledgment signature timestamp missing.',
    });
    const c2 = assignClinicalQaReviewer({
      actor: adminActor,
      reviewCase: c1,
      reviewer: reviewerStaff,
      dueDate: '2026-06-20',
    });
    const c3 = requestClinicalQaClarification({
      actor: doctorActor,
      reviewCase: c2,
      reason: 'Confirm whether signed paper consent was archived.',
    });
    const c4 = submitClinicalQaClarification({
      actor: doctorActor,
      reviewCase: c3,
      responseText: 'Paper consent scanned into external chart; updating digital flag.',
    });
    const c5 = requestClinicalQaCorrection({
      actor: doctorActor,
      reviewCase: c4,
      reason: 'Attach consent reference in procedure revision.',
    });
    const c6 = resolveClinicalQaCase({
      actor: doctorActor,
      reviewCase: c5,
      resolutionStatus: 'Documentation Clarified',
      resolutionNotes: 'Consent attachment verified.',
    });
    const c7 = closeClinicalQaCase({
      actor: adminActor,
      reviewCase: c6,
    });

    expect(c7.status).toBe('Closed');
    expect(c7.clarifications).toHaveLength(1);
    expect(c7.history.length).toBeGreaterThanOrEqual(8);
  });

  it('8. Produces branch-wise zero-PII aggregate QA metrics with zero staff rankings', () => {
    const northPatient: Patient = { ...patient, id: 'pat-n-1', patientId: 'SC-N-1', branchId: 'branch-north' };
    const caseMain: ClinicalQaReviewCase = buildClinicalQaReviewCase({
      actor: adminActor,
      existingCases: [],
      patient,
      branchId: 'branch-main',
      recordType: 'consultation',
      recordId: 'con-m1',
      recordReference: 'CON-M1',
      reviewCategory: 'Documentation Completeness',
      dueDate: '2026-06-01', // Overdue compared to 2026-06-15
    });
    const caseNorth: ClinicalQaReviewCase = buildClinicalQaReviewCase({
      actor: adminActor,
      existingCases: [caseMain],
      patient: northPatient,
      branchId: 'branch-north',
      recordType: 'lab_report',
      recordId: 'lab-n1',
      recordReference: 'LAB-N1',
      reviewCategory: 'Approval & Verification Traceability',
    });

    const scopedSummary = aggregateClinicalQaDashboardSummary({
      cases: [caseMain, caseNorth],
      branches,
      actor: auditorReceptionist, // Scoped ONLY to branch-main
      referenceDateIso: '2026-06-15',
    });

    expect(scopedSummary.totalCases).toBe(1);
    expect(scopedSummary.overdueCount).toBe(1);
    expect(scopedSummary.byBranch).toHaveLength(1);
    expect(scopedSummary.byBranch[0].branchId).toBe('branch-main');

    const serialized = JSON.stringify(scopedSummary);
    expect(serialized).not.toContain(patient.name);
    expect(serialized).not.toContain(patient.patientId);
    expect(serialized).not.toContain('ranking');
    expect(serialized).not.toContain(doctorActor.name);
  });

  it('9. Builds privacy-safe QA notifications and enforces role + preference filtering', () => {
    const note = buildClinicalQaNotification({
      type: 'qa_correction_requested',
      caseId: 'qa-100',
      caseReference: 'QA-2026-0100',
      recordReference: 'RX-2026-101',
      branchId: 'branch-main',
      recipientRoles: ['Doctor', 'Admin'],
    });

    expect(note.category).toBe('clinical_qa');
    expect(note.recipientRoles).not.toContain('Accountant');
    expect(note.message).toContain('QA-2026-0100');
    expect(note.dedupKey).toContain('qa_correction_requested__qa-100');

    expect(ROLE_ALLOWED_CATEGORIES.Accountant.includes('clinical_qa')).toBe(false);
    expect(ROLE_ALLOWED_CATEGORIES.Doctor.includes('clinical_qa')).toBe(true);

    const mockNotification = {
      ...note,
      id: 'notif-qa-1',
      createdAt: '2026-06-15T10:00:00Z',
      readByUids: [],
    };

    expect(canUserViewNotification(mockNotification, 'uid-acct', 'Accountant')).toBe(false);
    expect(
      canUserViewNotification(mockNotification, 'uid-doc', 'Doctor', {
        appointments: true,
        inventory: true,
        finance: true,
        approvals: true,
        adminAlerts: true,
        laboratory: true,
        radiology: true,
        clinicalQa: false,
        desktopBadge: true,
      })
    ).toBe(false);
    expect(canUserViewNotification(mockNotification, 'uid-doc', 'Doctor')).toBe(true);
  });
});
