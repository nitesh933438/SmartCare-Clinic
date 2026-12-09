/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import {
  addComplaintInternalNoteHelper,
  assignComplaintHelper,
  buildPatientComplaintRecord,
  buildPatientFeedbackRecord,
  canAssignComplaint,
  canConfigureQualityGovernance,
  canManageComplaints,
  canViewComplaintDetail,
  canViewQualityDashboard,
  checkSubmissionThrottle,
  computeServiceQualityMetrics,
  DEFAULT_COMPLAINT_CATEGORIES,
  DEFAULT_ESCALATION_POLICIES,
  DEFAULT_FEEDBACK_CONFIG,
  enableFeedbackCorrectionHelper,
  escalateComplaintHelper,
  filterComplaintsForPatient,
  filterComplaintsForStaff,
  filterFeedbackForPatient,
  reopenComplaintHelper,
  sanitizeComplaintForPatient,
  submitPatientClarificationHelper,
  transitionComplaintStatusHelper,
  validateComplaintCategoryInput,
  validateEscalationPolicyInput,
  validateFeedbackConfigInput,
} from '../../src/lib/serviceQuality';
import {
  evaluatePatientCommunicationEligibility,
  mapNotificationTypeToCategory,
} from '../../src/lib/communicationConsent';
import {
  Appointment,
  ClinicBranch,
  Invoice,
  Patient,
  PatientCommunicationPreferences,
  PatientConsentRecord,
  StaffMember,
} from '../../src/types/clinic';

describe('Phase 42: Patient Feedback, Complaints & Service Quality Management', () => {
  const NOW_ISO = '2026-12-09T10:00:00.000Z';

  const patientOne: Patient = {
    id: 'pat-42-1',
    patientId: 'SC-2026-4201',
    name: 'Rohan Mehta',
    phone: '9876543210',
    age: 34,
    gender: 'Male',
    bloodGroup: 'O+',
    registrationDate: '2026-01-10',
    lastVisit: '2026-12-01',
    allergies: ['None'],
    address: 'Bengaluru',
    emergencyContact: { name: 'Asha Mehta', relationship: 'Spouse', phone: '9876543211' },
    status: 'Active',
    portalUid: 'uid-pat-1',
  };

  const patientTwo: Patient = {
    ...patientOne,
    id: 'pat-42-2',
    patientId: 'SC-2026-4202',
    name: 'Meera Kapoor',
    phone: '9811122233',
    portalUid: 'uid-pat-2',
  };

  const archivedPatient: Patient = {
    ...patientOne,
    id: 'pat-42-arch',
    patientId: 'SC-2026-4299',
    status: 'Archived',
  };

  const adminActor = {
    uid: 'staff-admin-1',
    name: 'Dr. Admin',
    role: 'Admin' as const,
    status: 'active',
    branchId: 'branch-main',
  };

  const doctorActor = {
    uid: 'staff-doctor-1',
    name: 'Dr. Rajesh Sharma',
    role: 'Doctor' as const,
    status: 'active',
    branchId: 'branch-main',
  };

  const receptionistActor = {
    uid: 'staff-recep-1',
    name: 'Anita Desk',
    role: 'Receptionist' as const,
    status: 'active',
    branchId: 'branch-main',
  };

  const pharmacistActor = {
    uid: 'staff-pharm-1',
    name: 'Vikram Pharma',
    role: 'Pharmacist' as const,
    status: 'active',
    branchId: 'branch-main',
  };

  const accountantActor = {
    uid: 'staff-acct-1',
    name: 'Suresh Accounts',
    role: 'Accountant' as const,
    status: 'active',
    branchId: 'branch-main',
  };

  const northBranchDoctor = {
    uid: 'staff-doctor-north',
    name: 'Dr. Kiran North',
    role: 'Doctor' as const,
    status: 'active',
    branchId: 'branch-north',
  };

  const staffMemberActiveMain: StaffMember = {
    id: 'st-recep-1',
    employeeId: 'EMP-RECEP-1',
    uid: 'staff-recep-1',
    name: 'Anita Desk',
    email: 'anita@smartcare.test',
    phone: '9800000001',
    role: 'Receptionist',
    department: 'Front Desk',
    designation: 'Coordinator',
    shift: 'Full Day',
    status: 'On Duty',
    employmentStatus: 'Active',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    joiningDate: '2026-01-01',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const staffMemberInactive: StaffMember = {
    ...staffMemberActiveMain,
    id: 'st-inactive',
    employeeId: 'EMP-INACTIVE',
    uid: 'staff-inactive',
    name: 'Inactive Desk',
    status: 'On Leave',
    employmentStatus: 'Inactive',
  };

  const staffMemberNorth: StaffMember = {
    ...staffMemberActiveMain,
    id: 'st-north',
    employeeId: 'EMP-NORTH-1',
    uid: 'staff-north',
    name: 'North Desk',
    branchId: 'branch-north',
    branchIds: ['branch-north'],
  };

  const apptPatOne: Appointment = {
    id: 'apt-42-1',
    tokenNumber: 1,
    patientId: patientOne.id,
    patientName: patientOne.name,
    patientPhone: patientOne.phone,
    doctorId: 'doc-1',
    doctorName: 'Dr. Rajesh Sharma',
    department: 'General Internal Medicine',
    date: '2026-12-08',
    time: '10:00 AM',
    type: 'Consultation',
    status: 'Completed',
    symptoms: 'Fever',
    fee: 500,
    branchId: 'branch-main',
  };

  const apptPatTwo: Appointment = {
    ...apptPatOne,
    id: 'apt-42-2',
    patientId: patientTwo.id,
    patientName: patientTwo.name,
    patientPhone: patientTwo.phone,
  };

  const invoicePatTwo: Invoice = {
    id: 'inv-42-2',
    invoiceNumber: 'INV-4202',
    patientId: patientTwo.id,
    patientName: patientTwo.name,
    patientPhone: patientTwo.phone,
    date: '2026-12-08',
    time: '10:30 AM',
    type: 'consultation_only',
    consultationFee: 500,
    items: [],
    subtotal: 500,
    discountAmount: 0,
    taxAmount: 0,
    grandTotal: 500,
    paidAmount: 500,
    paymentMode: 'UPI',
    paymentStatus: 'Paid',
    status: 'Active',
    billedBy: 'Anita Desk',
    branchId: 'branch-main',
  };

  const branches: ClinicBranch[] = [
    {
      id: 'branch-main',
      code: 'MAIN',
      name: 'Main Clinic',
      address: 'MG Road',
      phone: '080-111111',
      email: 'main@smartcare.test',
      timezone: 'Asia/Kolkata',
      openingHours: '09:00',
      closingHours: '19:00',
      active: true,
      isDefault: true,
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'branch-north',
      code: 'NORTH',
      name: 'North Wing',
      address: 'Yelahanka',
      phone: '080-222222',
      email: 'north@smartcare.test',
      timezone: 'Asia/Kolkata',
      openingHours: '09:00',
      closingHours: '19:00',
      active: true,
      isDefault: false,
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  it('1. validates ratings against configurable rating scales and comment constraints', () => {
    const customConfig = validateFeedbackConfigInput(
      {
        ratingScaleMin: 1,
        ratingScaleMax: 10,
        allowOptionalComments: true,
        maxCommentLength: 100,
        throttleWindowMinutes: 15,
        maxSubmissionsPerWindow: 5,
        retentionPolicyDays: 365,
      },
      adminActor,
      NOW_ISO
    );
    expect(customConfig.ratingScaleMax).toBe(10);

    // Valid rating on 1..10 scale
    const valid = buildPatientFeedbackRecord({
      feedbackNumber: 'FB-2026-0001',
      patient: patientOne,
      patientUid: 'uid-pat-1',
      branchId: 'branch-main',
      appointment: apptPatOne,
      aspectRatings: {
        appointment_experience: 9,
        waiting_time: 8,
        reception_service: 10,
        pharmacy_service: 9,
        overall_experience: 9,
      },
      comments: 'Prompt consultation and clear token queue display.',
      config: customConfig,
      existingFeedback: [],
      nowIso: NOW_ISO,
    });
    expect(valid.record.overallRating).toBe(9);
    expect(valid.record.ratingScaleMax).toBe(10);

    // Out-of-range rating rejected on default 1..5 scale
    expect(() =>
      buildPatientFeedbackRecord({
        feedbackNumber: 'FB-2026-0002',
        patient: patientOne,
        patientUid: 'uid-pat-1',
        branchId: 'branch-main',
        aspectRatings: { waiting_time: 6, overall_experience: 5 },
        config: DEFAULT_FEEDBACK_CONFIG,
        existingFeedback: [],
        nowIso: NOW_ISO,
      })
    ).toThrow(/between 1 and 5/i);

    // Comment length limit enforced
    expect(() =>
      buildPatientFeedbackRecord({
        feedbackNumber: 'FB-2026-0003',
        patient: patientOne,
        patientUid: 'uid-pat-1',
        branchId: 'branch-main',
        aspectRatings: { overall_experience: 8 },
        comments: 'x'.repeat(120),
        config: customConfig,
        existingFeedback: [],
        nowIso: NOW_ISO,
      })
    ).toThrow(/cannot exceed 100/i);

    // Disabled optional comments rejected when comment text is provided
    const noCommentConfig = { ...customConfig, allowOptionalComments: false };
    expect(() =>
      buildPatientFeedbackRecord({
        feedbackNumber: 'FB-2026-0004',
        patient: patientOne,
        patientUid: 'uid-pat-1',
        branchId: 'branch-main',
        aspectRatings: { overall_experience: 8 },
        comments: 'Extra text',
        config: noCommentConfig,
        existingFeedback: [],
        nowIso: NOW_ISO,
      })
    ).toThrow(/disabled/i);
  });

  it('2. blocks duplicate feedback per appointment unless Admin explicitly unlocks correction', () => {
    const first = buildPatientFeedbackRecord({
      feedbackNumber: 'FB-2026-0010',
      patient: patientOne,
      patientUid: 'uid-pat-1',
      branchId: 'branch-main',
      appointment: apptPatOne,
      aspectRatings: { overall_experience: 4, appointment_experience: 4 },
      config: DEFAULT_FEEDBACK_CONFIG,
      existingFeedback: [],
      idempotencyKey: 'fb-idem-1',
      nowIso: NOW_ISO,
    });

    // Idempotent retry returns same record safely
    const idempotentRetry = buildPatientFeedbackRecord({
      feedbackNumber: 'FB-2026-0011',
      patient: patientOne,
      patientUid: 'uid-pat-1',
      branchId: 'branch-main',
      appointment: apptPatOne,
      aspectRatings: { overall_experience: 4 },
      config: DEFAULT_FEEDBACK_CONFIG,
      existingFeedback: [first.record],
      idempotencyKey: 'fb-idem-1',
      nowIso: NOW_ISO,
    });
    expect(idempotentRetry.wasIdempotentHit).toBe(true);
    expect(idempotentRetry.record.id).toBe(first.record.id);

    // Duplicate feedback without idempotency key and without correctionEnabled is blocked
    expect(() =>
      buildPatientFeedbackRecord({
        feedbackNumber: 'FB-2026-0012',
        patient: patientOne,
        patientUid: 'uid-pat-1',
        branchId: 'branch-main',
        appointment: apptPatOne,
        aspectRatings: { overall_experience: 5 },
        config: DEFAULT_FEEDBACK_CONFIG,
        existingFeedback: [first.record],
        nowIso: NOW_ISO,
      })
    ).toThrow(/Duplicate Feedback Blocked/i);

    // Non-admin cannot unlock correction workflow
    expect(() =>
      enableFeedbackCorrectionHelper({
        feedback: first.record,
        adminActor: receptionistActor,
        reason: 'Patient pressed wrong rating',
        nowIso: NOW_ISO,
      })
    ).toThrow(/Only an active Clinic Admin/i);

    // Admin unlocks correction workflow with reason
    const unlocked = enableFeedbackCorrectionHelper({
      feedback: first.record,
      adminActor,
      reason: 'Patient requested rating correction for waiting time.',
      nowIso: NOW_ISO,
    });
    expect(unlocked.correctionEnabled).toBe(true);
    expect(unlocked.status).toBe('Correction Enabled');

    // Patient resubmits once, resetting correctionEnabled to false
    const corrected = buildPatientFeedbackRecord({
      feedbackNumber: 'FB-2026-0012',
      patient: patientOne,
      patientUid: 'uid-pat-1',
      branchId: 'branch-main',
      appointment: apptPatOne,
      aspectRatings: { overall_experience: 5, waiting_time: 5 },
      comments: 'Corrected waiting time feedback.',
      config: DEFAULT_FEEDBACK_CONFIG,
      existingFeedback: [unlocked],
      nowIso: '2026-12-09T10:05:00.000Z',
    });
    expect(corrected.isCorrectionResubmission).toBe(true);
    expect(corrected.record.id).toBe(first.record.id);
    expect(corrected.record.correctionEnabled).toBe(false);
    expect(corrected.record.status).toBe('Submitted');
    expect(corrected.record.overallRating).toBe(5);
  });

  it('3. creates complaints with SLA due dates, retention windows, category checks, and idempotency', () => {
    const activeCat = DEFAULT_COMPLAINT_CATEGORIES[2]; // Pharmacy (High)
    const inactiveCat = { ...activeCat, active: false };

    expect(() =>
      buildPatientComplaintRecord({
        complaintNumber: 'CMP-2026-0001',
        patient: patientOne,
        patientUid: 'uid-pat-1',
        branchId: 'branch-main',
        category: inactiveCat,
        description: 'This is a valid length complaint description.',
        existingComplaints: [],
      })
    ).toThrow(/inactive/i);

    expect(() =>
      buildPatientComplaintRecord({
        complaintNumber: 'CMP-2026-0001',
        patient: archivedPatient,
        patientUid: 'uid-pat-1',
        branchId: 'branch-main',
        category: activeCat,
        description: 'This is a valid length complaint description.',
        existingComplaints: [],
      })
    ).toThrow(/Archived patient/i);

    expect(() =>
      buildPatientComplaintRecord({
        complaintNumber: 'CMP-2026-0001',
        patient: patientOne,
        patientUid: 'uid-pat-1',
        branchId: 'branch-main',
        category: activeCat,
        description: 'Too short',
        existingComplaints: [],
      })
    ).toThrow(/between 10 and 1500/i);

    const created = buildPatientComplaintRecord({
      complaintNumber: 'CMP-2026-0001',
      patient: patientOne,
      patientUid: 'uid-pat-1',
      branchId: 'branch-main',
      category: activeCat,
      description: 'Waited 40 minutes at pharmacy dispensing counter for approved prescription.',
      relatedServiceType: 'Pharmacy',
      policies: DEFAULT_ESCALATION_POLICIES,
      config: DEFAULT_FEEDBACK_CONFIG,
      existingComplaints: [],
      idempotencyKey: 'cmp-idem-1',
      nowIso: NOW_ISO,
    });

    expect(created.record.status).toBe('Submitted');
    expect(created.record.priority).toBe('High');
    expect(created.record.reopenCount).toBe(0);
    expect(created.record.internalNotes).toEqual([]);
    expect(created.record.slaDueAt).toBe('2026-12-10T10:00:00.000Z'); // 24h SLA for High
    expect(created.record.retentionUntil).toBe('2031-12-08'); // +1825 days

    const retry = buildPatientComplaintRecord({
      complaintNumber: 'CMP-2026-0002',
      patient: patientOne,
      patientUid: 'uid-pat-1',
      branchId: 'branch-main',
      category: activeCat,
      description: 'Duplicate retry call',
      existingComplaints: [created.record],
      idempotencyKey: 'cmp-idem-1',
      nowIso: NOW_ISO,
    });
    expect(retry.wasIdempotentHit).toBe(true);
    expect(retry.record.id).toBe(created.record.id);
  });

  it('4. enforces patient ownership isolation on feedback, complaints, clarifications, and reopens', () => {
    // Cross-patient appointment/invoice feedback denied
    expect(() =>
      buildPatientFeedbackRecord({
        feedbackNumber: 'FB-2026-0020',
        patient: patientOne,
        patientUid: 'uid-pat-1',
        branchId: 'branch-main',
        appointment: apptPatTwo,
        aspectRatings: { overall_experience: 4 },
        config: DEFAULT_FEEDBACK_CONFIG,
        existingFeedback: [],
      })
    ).toThrow(/Ownership Violation/i);

    expect(() =>
      buildPatientFeedbackRecord({
        feedbackNumber: 'FB-2026-0021',
        patient: patientOne,
        patientUid: 'uid-pat-1',
        branchId: 'branch-main',
        invoice: invoicePatTwo,
        aspectRatings: { overall_experience: 4 },
        config: DEFAULT_FEEDBACK_CONFIG,
        existingFeedback: [],
      })
    ).toThrow(/Ownership Violation/i);

    const fb1 = buildPatientFeedbackRecord({
      feedbackNumber: 'FB-2026-0022',
      patient: patientOne,
      patientUid: 'uid-pat-1',
      branchId: 'branch-main',
      aspectRatings: { overall_experience: 5 },
      config: DEFAULT_FEEDBACK_CONFIG,
      existingFeedback: [],
      nowIso: NOW_ISO,
    }).record;

    const fb2 = buildPatientFeedbackRecord({
      feedbackNumber: 'FB-2026-0023',
      patient: patientTwo,
      patientUid: 'uid-pat-2',
      branchId: 'branch-main',
      aspectRatings: { overall_experience: 3 },
      config: DEFAULT_FEEDBACK_CONFIG,
      existingFeedback: [],
      nowIso: NOW_ISO,
    }).record;

    const patOneFeedback = filterFeedbackForPatient([fb1, fb2], 'uid-pat-1', patientOne.id);
    expect(patOneFeedback).toHaveLength(1);
    expect(patOneFeedback[0].id).toBe(fb1.id);

    const cmp1 = buildPatientComplaintRecord({
      complaintNumber: 'CMP-2026-0022',
      patient: patientOne,
      patientUid: 'uid-pat-1',
      branchId: 'branch-main',
      category: DEFAULT_COMPLAINT_CATEGORIES[0],
      description: 'Patient 1 queue issue description for testing.',
      existingComplaints: [],
      nowIso: NOW_ISO,
    }).record;

    // Patient 2 cannot reply clarification or reopen Patient 1's complaint
    expect(() =>
      submitPatientClarificationHelper({
        complaint: cmp1,
        patientUid: 'uid-pat-2',
        patientDocId: patientTwo.id,
        patientName: patientTwo.name,
        message: 'Unauthorized reply',
      })
    ).toThrow(/Ownership Violation/i);

    const resolvedCmp1 = transitionComplaintStatusHelper({
      complaint: cmp1,
      staffActor: receptionistActor,
      nextStatus: 'Resolved',
      resolutionSummary: 'Queue sequence audited and corrected.',
    });

    expect(() =>
      reopenComplaintHelper({
        complaint: resolvedCmp1,
        actorType: 'Patient',
        actorUid: 'uid-pat-2',
        actorName: patientTwo.name,
        actorRole: 'Patient',
        patientDocId: patientTwo.id,
        reason: 'Cross patient tamper reopen',
      })
    ).toThrow(/Ownership Violation/i);
  });

  it('5. enforces staff assignment permissions, branch match, and active status checks', () => {
    expect(canAssignComplaint(adminActor)).toBe(true);
    expect(canAssignComplaint(doctorActor)).toBe(true);
    expect(canAssignComplaint(receptionistActor)).toBe(true);
    expect(canAssignComplaint(pharmacistActor)).toBe(false);
    expect(canAssignComplaint(accountantActor)).toBe(false);

    const cmp = buildPatientComplaintRecord({
      complaintNumber: 'CMP-2026-0030',
      patient: patientOne,
      patientUid: 'uid-pat-1',
      branchId: 'branch-main',
      category: DEFAULT_COMPLAINT_CATEGORIES[1],
      description: 'Reception call wait time lasted over fifteen minutes.',
      existingComplaints: [],
      nowIso: NOW_ISO,
    }).record;

    expect(() =>
      assignComplaintHelper({
        complaint: cmp,
        staffActor: pharmacistActor,
        assignee: staffMemberActiveMain,
      })
    ).toThrow(/Unauthorized/i);

    expect(() =>
      assignComplaintHelper({
        complaint: cmp,
        staffActor: adminActor,
        assignee: staffMemberInactive,
      })
    ).toThrow(/inactive staff member/i);

    expect(() =>
      assignComplaintHelper({
        complaint: cmp,
        staffActor: adminActor,
        assignee: staffMemberNorth,
      })
    ).toThrow(/Branch Mismatch/i);

    const assigned = assignComplaintHelper({
      complaint: cmp,
      staffActor: doctorActor,
      assignee: staffMemberActiveMain,
      note: 'Please verify desk queue call log.',
      nowIso: NOW_ISO,
    });
    expect(assigned.status).toBe('Assigned');
    expect(assigned.assignedToUid).toBe(staffMemberActiveMain.uid);
  });

  it('6. enforces branch-scoped staff visibility and Accountant Billing-only complaint scoping', () => {
    const cmpMainBilling = buildPatientComplaintRecord({
      complaintNumber: 'CMP-2026-0040',
      patient: patientOne,
      patientUid: 'uid-pat-1',
      branchId: 'branch-main',
      category: DEFAULT_COMPLAINT_CATEGORIES[3],
      description: 'Duplicate UPI charge appeared on my consultation receipt.',
      relatedServiceType: 'Billing',
      existingComplaints: [],
      nowIso: NOW_ISO,
    }).record;

    const cmpMainPharmacy = buildPatientComplaintRecord({
      complaintNumber: 'CMP-2026-0041',
      patient: patientOne,
      patientUid: 'uid-pat-1',
      branchId: 'branch-main',
      category: DEFAULT_COMPLAINT_CATEGORIES[2],
      description: 'Pharmacy token display skipped my prescription number.',
      relatedServiceType: 'Pharmacy',
      existingComplaints: [],
      nowIso: NOW_ISO,
    }).record;

    const cmpNorthGeneral = buildPatientComplaintRecord({
      complaintNumber: 'CMP-2026-0042',
      patient: patientTwo,
      patientUid: 'uid-pat-2',
      branchId: 'branch-north',
      category: DEFAULT_COMPLAINT_CATEGORIES[4],
      description: 'Waiting room AC in north clinic branch was switched off.',
      relatedServiceType: 'General',
      existingComplaints: [],
      nowIso: NOW_ISO,
    }).record;

    const allComplaints = [cmpMainBilling, cmpMainPharmacy, cmpNorthGeneral];

    expect(filterComplaintsForStaff(allComplaints, adminActor).map((c) => c.id)).toHaveLength(3);
    expect(filterComplaintsForStaff(allComplaints, northBranchDoctor).map((c) => c.id)).toEqual([
      cmpNorthGeneral.id,
    ]);
    // Accountant can only inspect Billing complaints in their accessible branch
    expect(filterComplaintsForStaff(allComplaints, accountantActor).map((c) => c.id)).toEqual([
      cmpMainBilling.id,
    ]);
    expect(canViewComplaintDetail(accountantActor, cmpMainPharmacy)).toBe(false);
    expect(canManageComplaints(accountantActor)).toBe(false);
    expect(canViewQualityDashboard(accountantActor)).toBe(true);
  });

  it('7. isolates staff internal notes and internal UIDs from Patient Portal views', () => {
    const cmp = buildPatientComplaintRecord({
      complaintNumber: 'CMP-2026-0050',
      patient: patientOne,
      patientUid: 'uid-pat-1',
      branchId: 'branch-main',
      category: DEFAULT_COMPLAINT_CATEGORIES[0],
      description: 'Long waiting delay before morning consultation session.',
      existingComplaints: [],
      nowIso: NOW_ISO,
    }).record;

    const withNote = addComplaintInternalNoteHelper({
      complaint: cmp,
      staffActor: doctorActor,
      note: 'Internal QA memo: nurse shift change overlapped peak 10 AM walk-ins.',
      nowIso: NOW_ISO,
    });

    const assigned = assignComplaintHelper({
      complaint: withNote,
      staffActor: adminActor,
      assignee: staffMemberActiveMain,
      nowIso: NOW_ISO,
    });

    const withPublicClarification = transitionComplaintStatusHelper({
      complaint: assigned,
      staffActor: receptionistActor,
      nextStatus: 'Waiting for Patient',
      patientVisibleMessage: 'Could you share whether you checked in before 10:00 AM?',
      nowIso: NOW_ISO,
    });

    const portalViews = filterComplaintsForPatient(
      [withPublicClarification],
      'uid-pat-1',
      patientOne.id
    );
    expect(portalViews).toHaveLength(1);
    const portalView = portalViews[0];

    // Internal notes & staff UIDs must never exist in portal payload
    expect('internalNotes' in portalView).toBe(false);
    expect('assignedToUid' in portalView).toBe(false);
    expect('escalatedByUid' in portalView).toBe(false);
    expect('resolvedByUid' in portalView).toBe(false);
    expect('idempotencyKey' in portalView).toBe(false);
    expect(JSON.stringify(portalView)).not.toContain('Internal QA memo');
    expect(JSON.stringify(portalView)).not.toContain(doctorActor.uid);
    expect(JSON.stringify(portalView)).not.toContain(staffMemberActiveMain.uid);

    // Patient-visible clarification IS retained
    expect(portalView.patientResponses).toHaveLength(1);
    expect(portalView.patientResponses[0].kind).toBe('clarification_request');

    // Sanitizer explicitly anonymizes staff actor names/UIDs in statusHistory
    const staffHistory = portalView.statusHistory.filter((h) => h.actorRole !== 'Patient');
    expect(staffHistory.every((h) => h.actorUid === 'clinic-staff')).toBe(true);
    expect(staffHistory.every((h) => h.actorName === 'Clinic Quality Team')).toBe(true);
    expect(sanitizeComplaintForPatient(withNote)).not.toHaveProperty('internalNotes');
  });

  it('8. enforces complaint status lifecycle transitions, clarification & resolution rules', () => {
    const cmp = buildPatientComplaintRecord({
      complaintNumber: 'CMP-2026-0060',
      patient: patientOne,
      patientUid: 'uid-pat-1',
      branchId: 'branch-main',
      category: DEFAULT_COMPLAINT_CATEGORIES[2],
      description: 'Received fewer strips than prescribed on billing counter.',
      relatedServiceType: 'Pharmacy',
      existingComplaints: [],
      nowIso: NOW_ISO,
    }).record;

    // Waiting for Patient requires question (>= 5 chars)
    expect(() =>
      transitionComplaintStatusHelper({
        complaint: cmp,
        staffActor: pharmacistActor,
        nextStatus: 'Waiting for Patient',
        patientVisibleMessage: 'hi',
      })
    ).toThrow(/patient-visible question/i);

    const waiting = transitionComplaintStatusHelper({
      complaint: cmp,
      staffActor: pharmacistActor,
      nextStatus: 'Waiting for Patient',
      patientVisibleMessage: 'Please share the printed batch number from your strip.',
    });
    expect(waiting.status).toBe('Waiting for Patient');

    // Patient replies -> automatically transitions back to Under Review
    const replied = submitPatientClarificationHelper({
      complaint: waiting,
      patientUid: 'uid-pat-1',
      patientDocId: patientOne.id,
      patientName: patientOne.name,
      message: 'The strip shows Batch B-4402, only 1 strip instead of 2.',
    });
    expect(replied.status).toBe('Under Review');

    // Resolved requires documented resolution summary
    expect(() =>
      transitionComplaintStatusHelper({
        complaint: replied,
        staffActor: pharmacistActor,
        nextStatus: 'Resolved',
        resolutionSummary: 'ok',
      })
    ).toThrow(/resolution summary/i);

    const resolved = transitionComplaintStatusHelper({
      complaint: replied,
      staffActor: pharmacistActor,
      nextStatus: 'Resolved',
      resolutionSummary: 'Verified dispensing log and issued the remaining 1 strip at zero charge.',
    });
    expect(resolved.status).toBe('Resolved');
    expect(resolved.resolvedByUid).toBe(pharmacistActor.uid);

    const closed = transitionComplaintStatusHelper({
      complaint: resolved,
      staffActor: receptionistActor,
      nextStatus: 'Closed',
    });
    expect(closed.status).toBe('Closed');

    // Invalid direct transition from Closed -> Assigned without reopening
    expect(() =>
      transitionComplaintStatusHelper({
        complaint: closed,
        staffActor: adminActor,
        nextStatus: 'Assigned',
      })
    ).toThrow(/Invalid Status Transition/i);
  });

  it('9. enforces complaint escalation and reopen workflows with mandatory reasons', () => {
    const cmp = buildPatientComplaintRecord({
      complaintNumber: 'CMP-2026-0070',
      patient: patientOne,
      patientUid: 'uid-pat-1',
      branchId: 'branch-main',
      category: DEFAULT_COMPLAINT_CATEGORIES[0],
      description: 'Appointment schedule slipped significantly without token update.',
      existingComplaints: [],
      nowIso: NOW_ISO,
    }).record;

    expect(() =>
      escalateComplaintHelper({
        complaint: cmp,
        staffActor: receptionistActor,
        reason: 'no',
      })
    ).toThrow(/at least 5 characters/i);

    const escalated = escalateComplaintHelper({
      complaint: cmp,
      staffActor: receptionistActor,
      reason: 'Approaching 24h SLA without resolution.',
      nowIso: '2026-12-09T12:00:00.000Z',
    });
    expect(escalated.escalated).toBe(true);
    expect(escalated.priority).toBe('High');

    const resolved = transitionComplaintStatusHelper({
      complaint: escalated,
      staffActor: doctorActor,
      nextStatus: 'Resolved',
      resolutionSummary: 'Reviewed OPD delay cause and updated queue announcement.',
    });

    // Cannot escalate after Closed
    const closed = transitionComplaintStatusHelper({
      complaint: resolved,
      staffActor: adminActor,
      nextStatus: 'Closed',
    });
    expect(() =>
      escalateComplaintHelper({
        complaint: closed,
        staffActor: adminActor,
        reason: 'Escalating closed item',
      })
    ).toThrow(/Closed complaint/i);

    // Reopen requires >= 5 chars reason and increments reopenCount
    expect(() =>
      reopenComplaintHelper({
        complaint: closed,
        actorType: 'Patient',
        actorUid: 'uid-pat-1',
        actorName: patientOne.name,
        actorRole: 'Patient',
        patientDocId: patientOne.id,
        reason: 'bad',
      })
    ).toThrow(/at least 5 characters|>= 5 characters/i);

    const reopened = reopenComplaintHelper({
      complaint: closed,
      actorType: 'Patient',
      actorUid: 'uid-pat-1',
      actorName: patientOne.name,
      actorRole: 'Patient',
      patientDocId: patientOne.id,
      reason: 'Same queue display issue recurred on my follow-up visit.',
    });
    expect(reopened.status).toBe('Reopened');
    expect(reopened.reopenCount).toBe(1);
    expect(reopened.patientResponses[reopened.patientResponses.length - 1].kind).toBe(
      'reopen_reason'
    );
  });

  it('10. enforces submission throttling and respects patient communication consent & preferences', () => {
    expect(() =>
      checkSubmissionThrottle({
        existingTimestamps: [
          '2026-12-09T09:55:00.000Z',
          '2026-12-09T09:57:00.000Z',
          '2026-12-09T09:59:00.000Z',
        ],
        nowIso: '2026-12-09T10:00:00.000Z',
        windowMinutes: 15,
        maxSubmissions: 3,
      })
    ).toThrow(/Submission Limit Reached/i);

    expect(mapNotificationTypeToCategory('complaint_resolved').prefKey).toBe('appointmentReminders');
    expect(mapNotificationTypeToCategory('complaint_clarification_requested').consentPurpose).toBe(
      'appointment_followup_reminders'
    );

    const prefsOptedOut: PatientCommunicationPreferences = {
      patientUid: 'uid-pat-1',
      patientDocId: patientOne.id,
      appointmentReminders: false,
      followUpReminders: true,
      prescriptionReady: true,
      billingAndPayment: true,
      generalAnnouncements: false,
      accountSecurity: true,
      updatedAt: NOW_ISO,
      updatedByUid: 'uid-pat-1',
      updatedByRole: 'Patient',
    };

    const prefsOptedIn: PatientCommunicationPreferences = {
      ...prefsOptedOut,
      appointmentReminders: true,
    };

    const activeConsent: PatientConsentRecord[] = [
      {
        id: 'c-apt-1',
        patientUid: 'uid-pat-1',
        patientDocId: patientOne.id,
        patientName: patientOne.name,
        purpose: 'appointment_followup_reminders',
        channel: 'In-App Portal',
        status: 'Granted',
        grantedAt: NOW_ISO,
        updatedAt: NOW_ISO,
        responsibleUid: 'uid-pat-1',
        responsibleName: patientOne.name,
        responsibleActorType: 'Patient',
      },
    ];

    const suppressed = evaluatePatientCommunicationEligibility({
      patientUid: 'uid-pat-1',
      type: 'complaint_resolved',
      preferences: prefsOptedOut,
      consents: activeConsent,
    });
    expect(suppressed.allowed).toBe(false);

    const allowed = evaluatePatientCommunicationEligibility({
      patientUid: 'uid-pat-1',
      type: 'complaint_resolved',
      preferences: prefsOptedIn,
      consents: activeConsent,
    });
    expect(allowed.allowed).toBe(true);
  });

  it('11. computes zero-PII aggregate Service Quality metrics distinguishing unavailable (null) vs 0', () => {
    // Empty dataset: averages must be null (N/A), never fabricated zeros
    const emptySummary = computeServiceQualityMetrics({
      feedbackList: [],
      complaints: [],
      branches,
      actor: adminActor,
      nowIso: NOW_ISO,
    });
    expect(emptySummary.averageRating).toBeNull();
    expect(emptySummary.averageResolutionHours).toBeNull();
    expect(emptySummary.aspectAverages.waiting_time).toBeNull();

    const fbMain = buildPatientFeedbackRecord({
      feedbackNumber: 'FB-1',
      patient: patientOne,
      patientUid: 'uid-pat-1',
      branchId: 'branch-main',
      aspectRatings: { waiting_time: 4, overall_experience: 4 },
      config: DEFAULT_FEEDBACK_CONFIG,
      existingFeedback: [],
      nowIso: NOW_ISO,
    }).record;

    const fbNorth = buildPatientFeedbackRecord({
      feedbackNumber: 'FB-2',
      patient: patientTwo,
      patientUid: 'uid-pat-2',
      branchId: 'branch-north',
      aspectRatings: { waiting_time: 2, overall_experience: 2 },
      config: DEFAULT_FEEDBACK_CONFIG,
      existingFeedback: [],
      nowIso: NOW_ISO,
    }).record;

    const cmpMainOverdue = buildPatientComplaintRecord({
      complaintNumber: 'CMP-1',
      patient: patientOne,
      patientUid: 'uid-pat-1',
      branchId: 'branch-main',
      category: DEFAULT_COMPLAINT_CATEGORIES[0],
      description: 'Main clinic waiting delay complaint over SLA window.',
      existingComplaints: [],
      nowIso: '2026-12-01T10:00:00.000Z', // 72h SLA due 2026-12-04 -> overdue at 2026-12-09
    }).record;

    const cmpNorthResolved = transitionComplaintStatusHelper({
      complaint: buildPatientComplaintRecord({
        complaintNumber: 'CMP-2',
        patient: patientTwo,
        patientUid: 'uid-pat-2',
        branchId: 'branch-north',
        category: DEFAULT_COMPLAINT_CATEGORIES[2],
        description: 'North pharmacy counter issue resolved within four hours.',
        existingComplaints: [],
        nowIso: '2026-12-08T06:00:00.000Z',
      }).record,
      staffActor: adminActor,
      nextStatus: 'Resolved',
      resolutionSummary: 'Resolved within same morning shift.',
      nowIso: '2026-12-08T10:00:00.000Z',
    });

    const adminMetrics = computeServiceQualityMetrics({
      feedbackList: [fbMain, fbNorth],
      complaints: [cmpMainOverdue, cmpNorthResolved],
      branches,
      actor: adminActor,
      nowIso: NOW_ISO,
    });

    expect(adminMetrics.feedbackVolume).toBe(2);
    expect(adminMetrics.averageRating).toBe(3);
    expect(adminMetrics.overdueComplaints).toBe(1);
    expect(adminMetrics.averageResolutionHours).toBe(4);
    expect(adminMetrics.branchBreakdown).toHaveLength(2);

    // Zero PII & zero individual staff ranking fields in summary output
    const serialized = JSON.stringify(adminMetrics);
    expect(serialized).not.toContain(patientOne.name);
    expect(serialized).not.toContain(patientOne.phone);
    expect(serialized).not.toContain(patientTwo.name);
    expect(serialized).not.toContain('staffRank');

    // Branch-scoped doctor only sees branch-north data
    const northMetrics = computeServiceQualityMetrics({
      feedbackList: [fbMain, fbNorth],
      complaints: [cmpMainOverdue, cmpNorthResolved],
      branches,
      actor: northBranchDoctor,
      nowIso: NOW_ISO,
    });
    expect(northMetrics.feedbackVolume).toBe(1);
    expect(northMetrics.averageRating).toBe(2);
    expect(northMetrics.branchBreakdown).toHaveLength(1);
    expect(northMetrics.branchBreakdown[0].branchId).toBe('branch-north');
  });

  it('12. blocks unauthorized non-Admin staff from editing quality governance configs', () => {
    expect(canConfigureQualityGovernance(adminActor)).toBe(true);
    expect(canConfigureQualityGovernance(doctorActor)).toBe(false);
    expect(canConfigureQualityGovernance(receptionistActor)).toBe(false);
    expect(canConfigureQualityGovernance(pharmacistActor)).toBe(false);
    expect(canConfigureQualityGovernance(accountantActor)).toBe(false);

    expect(() =>
      validateFeedbackConfigInput({ ratingScaleMax: 10 }, doctorActor, NOW_ISO)
    ).toThrow(/Unauthorized/i);

    expect(() =>
      validateComplaintCategoryInput(
        { name: 'Custom Category', description: 'Unauthorized category', defaultPriority: 'High' },
        receptionistActor,
        NOW_ISO
      )
    ).toThrow(/Unauthorized/i);

    expect(() =>
      validateEscalationPolicyInput(
        { priority: 'Urgent', slaResponseHours: 1, slaResolutionHours: 4, autoEscalateToRole: 'Admin' },
        pharmacistActor,
        NOW_ISO
      )
    ).toThrow(/Unauthorized/i);
  });
});
