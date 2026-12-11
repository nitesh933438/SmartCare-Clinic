/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import {
  StaffPerformanceActorContext,
  STAFF_PERFORMANCE_DISCLOSURES,
  canAdministerAppraisalCycles,
  canManageOrReviewDepartmentAppraisals,
  canViewAppraisalRecord,
  canReadConfidentialReviewerNotes,
  redactAppraisalForViewer,
  redactRecognitionSupportForViewer,
  buildStaffReadOnlyReferenceSummary,
  createAppraisalCycle,
  transitionAppraisalCycleStatus,
  createAndAssignStaffAppraisal,
  submitStaffSelfAssessment,
  submitReviewerAssessment,
  requestAppraisalRevision,
  approveAndCloseAppraisal,
  issueAuthorizedAppraisalCorrection,
  acknowledgeCompletedAppraisal,
  submitAppraisalDispute,
  resolveAppraisalDispute,
  createStaffDevelopmentGoal,
  updateDevelopmentGoalProgress,
  attachTaskToDevelopmentGoal,
  createStaffRecognitionSupportRecord,
  respondToRecognitionSupportRecord,
  computeStaffPerformanceDashboardSummary,
  exportStaffPerformanceCsv,
  buildStaffPerformanceAlertNotifications,
} from '../../src/lib/staffPerformance';
import { DEFAULT_ROLE_PERMISSIONS } from '../../src/lib/permissions';
import { en } from '../../src/locales/en';
import { hi } from '../../src/locales/hi';
import {
  StaffAttendanceRecord,
  StaffCompetencyRecord,
  StaffLeaveRequest,
  StaffMember,
  StaffTrainingAssignmentRecord,
} from '../../src/types/clinic';

describe('Phase 87: Clinic Staff Performance, Appraisal & Professional Development Management', () => {
  const adminActor: StaffPerformanceActorContext = {
    uid: 'user-admin',
    name: 'Clinic Admin',
    role: 'Admin',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main', 'branch-west'],
    department: 'Administration',
  };

  const secondAdminActor: StaffPerformanceActorContext = {
    uid: 'user-admin-2',
    name: 'HR Director',
    role: 'Admin',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main', 'branch-west'],
    department: 'Administration',
  };

  const doctorMainActor: StaffPerformanceActorContext = {
    uid: 'user-doc-1',
    name: 'Dr. Kavita Rao',
    role: 'Doctor',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    department: 'General Medicine',
  };

  const doctorWestActor: StaffPerformanceActorContext = {
    uid: 'user-doc-west',
    name: 'Dr. Arjun Menon',
    role: 'Doctor',
    status: 'active',
    branchId: 'branch-west',
    branchIds: ['branch-west'],
    department: 'General Medicine',
  };

  const receptionistMainActor: StaffPerformanceActorContext = {
    uid: 'user-rec-1',
    name: 'Anita Desk',
    role: 'Receptionist',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    department: 'Front Desk',
  };

  const pharmacistMainActor: StaffPerformanceActorContext = {
    uid: 'user-pharm-1',
    name: 'Priya Nair',
    role: 'Pharmacist',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    department: 'Pharmacy',
  };

  const accountantActor: StaffPerformanceActorContext = {
    uid: 'user-acc-1',
    name: 'Neha Finance',
    role: 'Accountant',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    department: 'Finance',
  };

  const patientActor: StaffPerformanceActorContext = {
    uid: 'user-pat-1',
    name: 'Demo Patient',
    role: 'Patient',
    status: 'active',
  };

  const staffRec1: StaffMember = {
    id: 'stf-rec-1',
    employeeId: 'EMP-203',
    uid: 'user-rec-1',
    name: 'Anita Desk',
    role: 'Receptionist',
    designation: 'Front Desk Coordinator',
    department: 'Front Desk',
    phone: '9800000203',
    email: 'anita@smartcare.clinic',
    shift: 'Morning (8 AM - 2 PM)',
    status: 'On Duty',
    employmentStatus: 'Active',
    joiningDate: '2024-03-01',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const staffPharm1: StaffMember = {
    id: 'stf-pharm-1',
    employeeId: 'EMP-204',
    uid: 'user-pharm-1',
    name: 'Priya Nair',
    role: 'Pharmacist',
    designation: 'Lead Pharmacist',
    department: 'Pharmacy',
    phone: '9800000204',
    email: 'priya@smartcare.clinic',
    shift: 'Morning (8 AM - 2 PM)',
    status: 'On Duty',
    employmentStatus: 'Active',
    joiningDate: '2023-06-15',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const staffWestRec: StaffMember = {
    id: 'stf-rec-west',
    employeeId: 'EMP-301',
    uid: 'user-rec-west',
    name: 'Rohan West',
    role: 'Receptionist',
    designation: 'Front Desk Executive',
    department: 'Front Desk',
    phone: '9800000301',
    email: 'rohan@smartcare.clinic',
    shift: 'Morning (8 AM - 2 PM)',
    status: 'On Duty',
    employmentStatus: 'Active',
    joiningDate: '2025-01-10',
    branchId: 'branch-west',
    branchIds: ['branch-west'],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const doctorReviewerMember: StaffMember = {
    id: 'stf-doc-1',
    employeeId: 'EMP-101',
    uid: 'user-doc-1',
    name: 'Dr. Kavita Rao',
    role: 'Doctor',
    designation: 'Consultant Physician',
    department: 'General Medicine',
    phone: '9800000101',
    email: 'kavita@smartcare.clinic',
    shift: 'Morning (8 AM - 2 PM)',
    status: 'On Duty',
    employmentStatus: 'Active',
    joiningDate: '2022-01-01',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const sampleAttendance: StaffAttendanceRecord[] = [
    {
      id: 'att-1',
      staffId: 'stf-rec-1',
      staffName: 'Anita Desk',
      staffRole: 'Receptionist',
      date: '2026-12-01',
      shift: 'Morning (8 AM - 2 PM)',
      status: 'Present',
      checkInTime: '08:55',
      checkOutTime: '17:00',
      createdAt: '2026-12-01T08:55:00.000Z',
      updatedAt: '2026-12-01T17:00:00.000Z',
    },
    {
      id: 'att-2',
      staffId: 'stf-rec-1',
      staffName: 'Anita Desk',
      staffRole: 'Receptionist',
      date: '2026-12-02',
      shift: 'Morning (8 AM - 2 PM)',
      status: 'Late',
      isLate: true,
      lateMinutes: 15,
      checkInTime: '09:15',
      createdAt: '2026-12-02T09:15:00.000Z',
      updatedAt: '2026-12-02T09:15:00.000Z',
    },
  ];

  const sampleLeaves: StaffLeaveRequest[] = [
    {
      id: 'lev-1',
      staffId: 'stf-rec-1',
      staffName: 'Anita Desk',
      staffRole: 'Receptionist',
      leaveType: 'Casual',
      startDate: '2026-11-18',
      endDate: '2026-11-19',
      daysCount: 2,
      reason: 'Family function',
      status: 'Approved',
      appliedAt: '2026-11-10T09:00:00.000Z',
    },
  ];

  const sampleTrainingAssignments: StaffTrainingAssignmentRecord[] = [
    {
      id: 'tras-1',
      assignmentCode: 'TRA-2026-0001',
      trainingId: 'trn-1',
      trainingCode: 'TRN-2026-0001',
      trainingTitle: 'Patient Privacy & Front Desk Verification',
      staffUid: 'user-rec-1',
      staffName: 'Anita Desk',
      staffRole: 'Receptionist',
      department: 'Front Desk',
      branchId: 'branch-main',
      assignedByUid: 'user-admin',
      assignedByName: 'Clinic Admin',
      assignedAt: '2026-11-01T09:00:00.000Z',
      completionDeadline: '2026-12-05',
      status: 'Completed',
      attendanceRecorded: true,
      completedAt: '2026-11-25T15:00:00.000Z',
      policyAcknowledgementRequired: false,
      createdAt: '2026-11-01T09:00:00.000Z',
      updatedAt: '2026-11-25T15:00:00.000Z',
    },
  ];

  const sampleCompetencies: StaffCompetencyRecord[] = [
    {
      id: 'cmp-1',
      competencyCode: 'CMP-2026-0001',
      title: 'Reception Check-In Verification Competency',
      relatedJobRole: 'Receptionist',
      assessmentCriteria: ['Two-identifier check-in verification'],
      assessmentMethod: 'Practical Observation',
      staffUid: 'user-rec-1',
      staffName: 'Anita Desk',
      department: 'Front Desk',
      branchId: 'branch-main',
      assessorUid: 'user-admin',
      assessorName: 'Clinic Admin',
      assessorRole: 'Admin',
      assessmentDate: '2026-11-26',
      result: 'Competent',
      evidenceReferences: 'CHK-2026-11',
      feedback: 'Verified two-identifier check-in steps.',
      history: [],
      createdAt: '2026-11-26T11:00:00.000Z',
      updatedAt: '2026-11-26T11:00:00.000Z',
    },
  ];

  it('1. creates appraisal cycles, blocks non-admin cycle configuration, and prevents duplicates & PII/clinical-ranking inputs', () => {
    expect(canAdministerAppraisalCycles(adminActor)).toBe(true);
    expect(canAdministerAppraisalCycles(doctorMainActor)).toBe(false);

    expect(() =>
      createAppraisalCycle({
        title: 'H2 2026 Appraisal',
        periodLabel: 'H2 2026',
        startDate: '2026-07-01',
        dueDate: '2026-12-15',
        endDate: '2026-12-31',
        existingCycles: [],
        actor: doctorMainActor,
      })
    ).toThrow(/Only Administrators/);

    const cycle = createAppraisalCycle({
      title: 'H2 2026 Clinic Appraisal Cycle',
      periodLabel: 'H2 2026',
      startDate: '2026-07-01',
      dueDate: '2026-12-15',
      endDate: '2026-12-31',
      branchScopeIds: ['branch-main'],
      existingCycles: [],
      actor: adminActor,
    });

    expect(cycle.status).toBe('Open');
    expect(cycle.cycleCode).toMatch(/^CYC-/);

    // Prevent duplicate cycle for overlapping branch and period
    expect(() =>
      createAppraisalCycle({
        title: 'Duplicate H2 Cycle',
        periodLabel: 'H2 2026',
        startDate: '2026-07-01',
        dueDate: '2026-12-20',
        endDate: '2026-12-31',
        branchScopeIds: ['branch-main'],
        existingCycles: [cycle],
        actor: adminActor,
      })
    ).toThrow(/Duplicate appraisal cycle blocked/);

    // Block automated clinical outcome/prescribing quota text
    expect(() =>
      createAppraisalCycle({
        title: 'Prescribing quota review',
        periodLabel: 'Q1 2027',
        startDate: '2027-01-01',
        dueDate: '2027-03-20',
        endDate: '2027-03-31',
        existingCycles: [cycle],
        actor: adminActor,
      })
    ).toThrow(/Fairness safeguard/);

    // Transition lifecycle cleanly
    const closed = transitionAppraisalCycleStatus({
      cycle,
      nextStatus: 'Closed',
      actor: adminActor,
    });
    expect(closed.status).toBe('Closed');
    const archived = transitionAppraisalCycleStatus({
      cycle: closed,
      nextStatus: 'Archived',
      actor: adminActor,
    });
    expect(archived.status).toBe('Archived');
    expect(() =>
      transitionAppraisalCycleStatus({
        cycle: archived,
        nextStatus: 'Open',
        actor: adminActor,
      })
    ).toThrow(/Archived appraisal cycles cannot be modified/);
  });

  it('2 & 3. enforces reviewer authorization, branch isolation, read-only facts separation, and duplicate assignment prevention', () => {
    const cycleMain = createAppraisalCycle({
      title: 'H2 2026 Main Appraisal',
      periodLabel: 'H2 2026',
      startDate: '2026-07-01',
      dueDate: '2026-12-20',
      endDate: '2026-12-31',
      branchScopeIds: ['branch-main'],
      existingCycles: [],
      actor: adminActor,
    });

    // Self-review assignment rejected
    expect(() =>
      createAndAssignStaffAppraisal({
        cycle: cycleMain,
        staffMember: doctorReviewerMember,
        reviewerMember: doctorReviewerMember,
        existingAppraisals: [],
        attendanceRecords: sampleAttendance,
        leaveRequests: sampleLeaves,
        trainingAssignments: sampleTrainingAssignments,
        competencyRecords: sampleCompetencies,
        actor: adminActor,
        rolePermissions: DEFAULT_ROLE_PERMISSIONS,
      })
    ).toThrow(/cannot be assigned as their own reviewer/);

    // Cross-branch Doctor rejected for branch-main staff
    expect(() =>
      createAndAssignStaffAppraisal({
        cycle: cycleMain,
        staffMember: staffRec1,
        reviewerMember: doctorReviewerMember,
        existingAppraisals: [],
        attendanceRecords: sampleAttendance,
        leaveRequests: sampleLeaves,
        trainingAssignments: sampleTrainingAssignments,
        competencyRecords: sampleCompetencies,
        actor: doctorWestActor,
        rolePermissions: DEFAULT_ROLE_PERMISSIONS,
      })
    ).toThrow(/Authorization error/);

    // Doctor cannot review West branch if assigned outside branch access
    const cycleAll = createAppraisalCycle({
      title: 'All-Branch Q1 2027',
      periodLabel: 'Q1 2027',
      startDate: '2027-01-01',
      dueDate: '2027-03-20',
      endDate: '2027-03-31',
      branchScopeIds: [],
      existingCycles: [cycleMain],
      actor: adminActor,
    });

    expect(() =>
      createAndAssignStaffAppraisal({
        cycle: cycleAll,
        staffMember: staffWestRec,
        reviewerMember: doctorReviewerMember, // Main branch only
        existingAppraisals: [],
        attendanceRecords: [],
        leaveRequests: [],
        trainingAssignments: [],
        competencyRecords: [],
        actor: adminActor,
        rolePermissions: DEFAULT_ROLE_PERMISSIONS,
      })
    ).toThrow(/Branch isolation error/);

    // Valid assignment
    const appraisal = createAndAssignStaffAppraisal({
      cycle: cycleMain,
      staffMember: staffRec1,
      reviewerMember: doctorReviewerMember,
      existingAppraisals: [],
      attendanceRecords: sampleAttendance,
      leaveRequests: sampleLeaves,
      trainingAssignments: sampleTrainingAssignments,
      competencyRecords: sampleCompetencies,
      actor: doctorMainActor,
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });

    expect(appraisal.status).toBe('Self-Assessment');
    expect(appraisal.readOnlyReferences.presentDays).toBe(1);
    expect(appraisal.readOnlyReferences.lateDays).toBe(1);
    expect(appraisal.readOnlyReferences.approvedLeaveDays).toBe(2);
    expect(appraisal.readOnlyReferences.trainingCompletedCount).toBe(1);
    expect(appraisal.readOnlyReferences.competentCount).toBe(1);
    expect(appraisal.readOnlyReferences.referenceBoundaryNotice).toContain('read-only operational references');

    // Duplicate assignment within same cycle prevented
    expect(() =>
      createAndAssignStaffAppraisal({
        cycle: cycleMain,
        staffMember: staffRec1,
        reviewerMember: doctorReviewerMember,
        existingAppraisals: [appraisal],
        attendanceRecords: sampleAttendance,
        leaveRequests: sampleLeaves,
        trainingAssignments: sampleTrainingAssignments,
        competencyRecords: sampleCompetencies,
        actor: adminActor,
        rolePermissions: DEFAULT_ROLE_PERMISSIONS,
      })
    ).toThrow(/Duplicate appraisal prevented/);
  });

  it('4, 5 & 6. enforces self-assessment, separation-of-duties review & closure, immutable snapshots, formal revisions, and disputes', () => {
    const cycle = createAppraisalCycle({
      title: 'Annual Review 2026',
      periodLabel: 'FY 2026',
      startDate: '2026-01-01',
      dueDate: '2026-12-20',
      endDate: '2026-12-31',
      branchScopeIds: ['branch-main'],
      existingCycles: [],
      actor: adminActor,
    });

    let appraisal = createAndAssignStaffAppraisal({
      cycle,
      staffMember: staffRec1,
      reviewerMember: doctorReviewerMember,
      existingAppraisals: [],
      attendanceRecords: sampleAttendance,
      leaveRequests: sampleLeaves,
      trainingAssignments: sampleTrainingAssignments,
      competencyRecords: sampleCompetencies,
      actor: adminActor,
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });

    // Non-owner cannot submit another staff member's self-assessment
    expect(() =>
      submitStaffSelfAssessment({
        appraisal,
        selfAssessmentSummary: 'Trying to spoof',
        selfAssessmentStrengths: 'None',
        selfAssessmentChallenges: 'None',
        actor: pharmacistMainActor,
      })
    ).toThrow(/Only the appraised staff member/);

    // Staff submits self-assessment
    appraisal = submitStaffSelfAssessment({
      appraisal,
      selfAssessmentSummary: 'Coordinated morning OPD intake and completed privacy training.',
      selfAssessmentStrengths: 'Prompt patient queue updates and bilingual desk assistance.',
      selfAssessmentChallenges: 'High walk-in check-in surges during 9–11 AM.',
      evidenceReferences: ['TRN-2026-0001'],
      submitToManagerReview: true,
      actor: receptionistMainActor,
    });
    expect(appraisal.status).toBe('Manager Review');

    // Staff cannot review own appraisal
    expect(() =>
      submitReviewerAssessment({
        appraisal,
        categoryEvaluations: appraisal.categoryEvaluations,
        strengths: 'Self grading',
        improvementAreas: 'None',
        managerFeedback: 'Not allowed',
        actor: receptionistMainActor,
        rolePermissions: DEFAULT_ROLE_PERMISSIONS,
      })
    ).toThrow(/cannot review their own appraisal/);

    // Assigned reviewer requests revision first with mandatory reason
    expect(() =>
      requestAppraisalRevision({
        appraisal,
        reason: 'no',
        actor: doctorMainActor,
        rolePermissions: DEFAULT_ROLE_PERMISSIONS,
      })
    ).toThrow(/minimum 5 characters/);

    appraisal = requestAppraisalRevision({
      appraisal,
      reason: 'Please add afternoon queue handover checklist examples.',
      actor: doctorMainActor,
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });
    expect(appraisal.status).toBe('Revision Requested');

    // Staff resubmits self-assessment
    appraisal = submitStaffSelfAssessment({
      appraisal,
      selfAssessmentSummary: 'Updated with afternoon handover checklist coordination.',
      selfAssessmentStrengths: 'Consistent dual-identifier registration verification.',
      selfAssessmentChallenges: 'Need shared counter SOP quick-card.',
      submitToManagerReview: true,
      actor: receptionistMainActor,
    });

    // Reviewer completes review with qualitative descriptors & confidential notes
    const cats = appraisal.categoryEvaluations.map((c) => ({
      ...c,
      reviewerObservations: 'Constructive teamwork and accurate queue communication.',
      qualitativeDescriptor: 'Meets Expectations' as const,
    }));

    appraisal = submitReviewerAssessment({
      appraisal,
      categoryEvaluations: cats,
      strengths: 'Clear front-desk communication and punctual coordination.',
      improvementAreas: 'Continue documenting walk-in surge handoffs.',
      managerFeedback: 'Solid H2 performance aligned with front-desk SOPs.',
      confidentialReviewerNotes: 'Private mentorship pairing scheduled with senior coordinator.',
      actor: doctorMainActor,
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });

    // Separation of duties: primary reviewer CANNOT finalize/approve their own review!
    expect(() =>
      approveAndCloseAppraisal({
        appraisal,
        actor: doctorMainActor,
        rolePermissions: DEFAULT_ROLE_PERMISSIONS,
      })
    ).toThrow(/Final approver must be a different authorized official from the primary reviewer/);

    // Distinct Admin approves & closes appraisal, locking immutable snapshot
    const closedAppraisal = approveAndCloseAppraisal({
      appraisal,
      closeImmediately: true,
      approvalNote: 'Verified separation of duties and completeness.',
      actor: adminActor,
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });

    expect(closedAppraisal.status).toBe('Closed');
    expect(closedAppraisal.immutableSnapshot?.versionNumber).toBe(1);
    expect(closedAppraisal.versionHistory).toHaveLength(1);

    // Closed appraisal cannot be silently overwritten
    expect(() =>
      submitReviewerAssessment({
        appraisal: closedAppraisal,
        categoryEvaluations: cats,
        strengths: 'Silent edit attempt',
        improvementAreas: 'Attempt',
        managerFeedback: 'Should fail',
        actor: adminActor,
        rolePermissions: DEFAULT_ROLE_PERMISSIONS,
      })
    ).toThrow(/Immutable state error/);

    // Staff acknowledges and submits a fair dispute
    const acked = acknowledgeCompletedAppraisal({
      appraisal: closedAppraisal,
      staffComments: 'Appreciated feedback; requesting leave tally verification.',
      actor: receptionistMainActor,
    });
    expect(acked.acknowledgedByStaff).toBe(true);

    const disputed = submitAppraisalDispute({
      appraisal: acked,
      disputeReason: 'One late check-in was due to system terminal reboot logged by IT.',
      actor: receptionistMainActor,
    });
    expect(disputed.disputeStatus).toBe('Submitted');

    // Admin adjudicates dispute in favor of formal revision v2 while preserving v1 snapshot
    const revised = resolveAppraisalDispute({
      appraisal: disputed,
      outcome: 'Resolved - Revision Issued',
      resolutionNotes: 'IT log verified; opening v2 to update punctuality observation.',
      actor: secondAdminActor,
    });

    expect(revised.revisionNumber).toBe(2);
    expect(revised.status).toBe('Manager Review');
    expect(revised.versionHistory).toHaveLength(1);
    expect(revised.versionHistory[0].versionNumber).toBe(1);
    expect(revised.versionHistory[0].managerFeedback).toBe(
      'Solid H2 performance aligned with front-desk SOPs.'
    );
  });

  it('7 & 8. enforces RBAC and strips confidential reviewer notes from appraised staff and unauthorized roles', () => {
    const cycle = createAppraisalCycle({
      title: 'Confidentiality Cycle',
      periodLabel: '2026-C1',
      startDate: '2026-01-01',
      dueDate: '2026-12-20',
      endDate: '2026-12-31',
      existingCycles: [],
      actor: adminActor,
    });

    const assigned = createAndAssignStaffAppraisal({
      cycle,
      staffMember: staffPharm1,
      reviewerMember: doctorReviewerMember,
      existingAppraisals: [],
      attendanceRecords: [],
      leaveRequests: [],
      trainingAssignments: [],
      competencyRecords: [],
      actor: adminActor,
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });

    const reviewed = submitReviewerAssessment({
      appraisal: assigned,
      categoryEvaluations: assigned.categoryEvaluations,
      strengths: 'Accurate pharmacy inventory controls.',
      improvementAreas: 'Mentor new assistant.',
      managerFeedback: 'Consistent batch checks.',
      confidentialReviewerNotes: 'HR-only succession readiness note.',
      actor: doctorMainActor,
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });

    // RBAC checks
    expect(canViewAppraisalRecord(accountantActor, reviewed, DEFAULT_ROLE_PERMISSIONS)).toBe(false);
    expect(canViewAppraisalRecord(patientActor, reviewed, DEFAULT_ROLE_PERMISSIONS)).toBe(false);
    expect(canViewAppraisalRecord(receptionistMainActor, reviewed, DEFAULT_ROLE_PERMISSIONS)).toBe(false);
    expect(canViewAppraisalRecord(pharmacistMainActor, reviewed, DEFAULT_ROLE_PERMISSIONS)).toBe(true);
    expect(canViewAppraisalRecord(doctorMainActor, reviewed, DEFAULT_ROLE_PERMISSIONS)).toBe(true);
    expect(canViewAppraisalRecord(adminActor, reviewed, DEFAULT_ROLE_PERMISSIONS)).toBe(true);

    // Confidential note visibility checks
    expect(canReadConfidentialReviewerNotes(pharmacistMainActor, reviewed, DEFAULT_ROLE_PERMISSIONS)).toBe(
      false
    );
    expect(canReadConfidentialReviewerNotes(doctorMainActor, reviewed, DEFAULT_ROLE_PERMISSIONS)).toBe(true);
    expect(canReadConfidentialReviewerNotes(adminActor, reviewed, DEFAULT_ROLE_PERMISSIONS)).toBe(true);
    expect(canReadConfidentialReviewerNotes(accountantActor, reviewed, DEFAULT_ROLE_PERMISSIONS)).toBe(false);

    const redactedForStaff = redactAppraisalForViewer(
      pharmacistMainActor,
      reviewed,
      DEFAULT_ROLE_PERMISSIONS
    );
    expect(redactedForStaff.confidentialReviewerNotes).toBeUndefined();

    const visibleForAdmin = redactAppraisalForViewer(adminActor, reviewed, DEFAULT_ROLE_PERMISSIONS);
    expect(visibleForAdmin.confidentialReviewerNotes).toBe(
      'HR-only succession readiness note.'
    );
  });

  it('9 & 10. supports development goals with milestones, mandatory postponed/cancelled reason, task linkage, and non-mutating source refs', () => {
    const refsBefore = JSON.stringify({
      sampleAttendance,
      sampleLeaves,
      sampleTrainingAssignments,
      sampleCompetencies,
    });

    const goal = createStaffDevelopmentGoal({
      staffMember: staffRec1,
      managerMember: doctorReviewerMember,
      title: 'Standardize Morning Triage Queue Briefings',
      description: 'Complete reception communication refresher and daily huddle checklist.',
      targetDate: '2026-12-30',
      milestones: [
        { title: 'Complete Reception Communication training', targetDate: '2026-12-15' },
        { title: 'Submit week-1 checklist review', targetDate: '2026-12-22' },
      ],
      linkedTrainingIds: ['trn-1'],
      linkedCompetencyIds: ['cmp-1'],
      reviewMeetingDate: '2026-12-18',
      actor: doctorMainActor,
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });

    expect(goal.milestones).toHaveLength(2);
    expect(goal.linkedTrainingIds).toEqual(['trn-1']);

    // Postponed requires mandatory reason
    expect(() =>
      updateDevelopmentGoalProgress({
        goal,
        nextStatus: 'Postponed',
        progressPercent: 25,
        note: 'Delaying briefly',
        actor: receptionistMainActor,
      })
    ).toThrow(/reason is mandatory/);

    // Complete first milestone and update progress
    const updatedGoal = updateDevelopmentGoalProgress({
      goal,
      nextStatus: 'In Progress',
      progressPercent: 50,
      note: 'Completed reception training milestone.',
      completedMilestoneId: goal.milestones[0].id,
      reviewMeetingNotes: 'Mentor confirmed smooth queue announcements.',
      actor: receptionistMainActor,
    });

    expect(updatedGoal.progressPercent).toBe(50);
    expect(updatedGoal.milestones[0].completed).toBe(true);
    expect(updatedGoal.history).toHaveLength(2);

    const linkedGoal = attachTaskToDevelopmentGoal(updatedGoal, 'tsk_901');
    expect(linkedGoal.linkedTaskIds).toEqual(['tsk_901']);

    // Source attendance/leave/training/competency records remain untouched
    const summaryRefs = buildStaffReadOnlyReferenceSummary({
      staffId: staffRec1.id,
      staffUid: staffRec1.uid,
      attendanceRecords: sampleAttendance,
      leaveRequests: sampleLeaves,
      trainingAssignments: sampleTrainingAssignments,
      competencyRecords: sampleCompetencies,
    });
    expect(summaryRefs.presentDays).toBe(1);
    expect(
      JSON.stringify({ sampleAttendance, sampleLeaves, sampleTrainingAssignments, sampleCompetencies })
    ).toBe(refsBefore);
  });

  it('11. separates non-monetary recognition and supportive coaching from disciplinary proceedings and supports staff response', () => {
    expect(() =>
      createStaffRecognitionSupportRecord({
        recordType: 'Coaching Plan',
        staffMember: staffRec1,
        title: 'Peak Queue Coaching Plan',
        summary: 'Mentor pairing for peak window.',
        supportObjectives: [],
        reviewDate: '2026-12-28',
        actor: adminActor,
        rolePermissions: DEFAULT_ROLE_PERMISSIONS,
      })
    ).toThrow(/require specific objectives and a review date/);

    const coaching = createStaffRecognitionSupportRecord({
      recordType: 'Coaching Plan',
      staffMember: staffRec1,
      title: 'Peak-Hour Check-In Support Plan',
      summary: 'Weekly mentorship session to ease rush-hour intake flow.',
      supportObjectives: ['Shadow senior coordinator Tuesday mornings'],
      reviewDate: '2026-12-28',
      confidentialReviewerNotes: 'Strictly supportive; pair with shift lead.',
      actor: adminActor,
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });

    expect(coaching.nonDisciplinaryNotice).toContain('separate from legal or formal disciplinary HR proceedings');

    const redacted = redactRecognitionSupportForViewer(
      receptionistMainActor,
      coaching,
      DEFAULT_ROLE_PERMISSIONS
    );
    expect(redacted.confidentialReviewerNotes).toBeUndefined();

    const responded = respondToRecognitionSupportRecord({
      record: coaching,
      staffResponse: 'Looking forward to Tuesday morning mentor sessions.',
      acknowledge: true,
      actor: receptionistMainActor,
    });
    expect(responded.acknowledgedByStaff).toBe(true);
    expect(responded.status).toBe('Acknowledged');
  });

  it('12 & 13. generates privacy-filtered CSV exports, deduplicated due alerts, aggregate trends, and bilingual navigation labels', () => {
    const cycle = createAppraisalCycle({
      title: 'H2 2026 Cycle',
      periodLabel: 'H2 2026',
      startDate: '2026-07-01',
      dueDate: '2026-12-10',
      endDate: '2026-12-31',
      branchScopeIds: ['branch-main'],
      existingCycles: [],
      actor: adminActor,
    });

    const appr = createAndAssignStaffAppraisal({
      cycle,
      staffMember: staffRec1,
      reviewerMember: doctorReviewerMember,
      dueDate: '2026-12-10',
      existingAppraisals: [],
      attendanceRecords: sampleAttendance,
      leaveRequests: sampleLeaves,
      trainingAssignments: sampleTrainingAssignments,
      competencyRecords: sampleCompetencies,
      actor: adminActor,
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });

    const reviewed = submitReviewerAssessment({
      appraisal: appr,
      categoryEvaluations: appr.categoryEvaluations,
      strengths: 'Strong teamwork',
      improvementAreas: 'Checklist docs',
      managerFeedback: 'Good work',
      confidentialReviewerNotes: 'TOP_SECRET_CONFIDENTIAL_MARKER_NEVER_EXPORT',
      actor: doctorMainActor,
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });

    // Accountant denied CSV export
    expect(() =>
      exportStaffPerformanceCsv({
        clinicName: 'SmartCare Clinic',
        actor: accountantActor,
        rolePermissions: DEFAULT_ROLE_PERMISSIONS,
        appraisals: [reviewed],
      })
    ).toThrow(/Permission denied/);

    // Receptionist (no export perm) denied CSV export
    expect(() =>
      exportStaffPerformanceCsv({
        clinicName: 'SmartCare Clinic',
        actor: receptionistMainActor,
        rolePermissions: DEFAULT_ROLE_PERMISSIONS,
        appraisals: [reviewed],
      })
    ).toThrow(/Permission denied/);

    // Admin CSV export omits confidential notes
    const csv = exportStaffPerformanceCsv({
      clinicName: 'SmartCare Clinic',
      actor: adminActor,
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
      appraisals: [reviewed],
      branchId: 'branch-main',
    });
    expect(csv).toContain(reviewed.appraisalCode);
    expect(csv).not.toContain('TOP_SECRET_CONFIDENTIAL_MARKER_NEVER_EXPORT');

    // Dashboard trends
    const dashboard = computeStaffPerformanceDashboardSummary({
      cycles: [cycle],
      appraisals: [reviewed],
      goals: [],
      recognitionSupport: [],
      todayIso: '2026-12-11',
    });
    expect(dashboard.overdueAppraisalsCount).toBe(1);
    expect(dashboard.departmentTrends[0].department).toBe('Front Desk');

    // Deduplicated alerts
    const firstAlerts = buildStaffPerformanceAlertNotifications({
      appraisals: [reviewed],
      goals: [],
      existingNotifications: [],
      todayIso: '2026-12-11',
      actorUid: adminActor.uid,
    });
    expect(firstAlerts).toHaveLength(1);
    const secondAlerts = buildStaffPerformanceAlertNotifications({
      appraisals: [reviewed],
      goals: [],
      existingNotifications: firstAlerts,
      todayIso: '2026-12-11',
      actorUid: adminActor.uid,
    });
    expect(secondAlerts).toHaveLength(0);

    // Localization parity check
    expect(en.nav.staffPerformance).toBeTruthy();
    expect(hi.nav.staffPerformance).toBeTruthy();
    expect(STAFF_PERFORMANCE_DISCLOSURES.confidentialNotesNotice).toBeTruthy();
  });
});
