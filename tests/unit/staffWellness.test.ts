/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import {
  StaffWellnessActorContext,
  STAFF_WELLNESS_DISCLOSURES,
  SAFETY_INSPECTION_AREA_TYPES,
  DEFAULT_INSPECTION_CHECKLIST_TEMPLATES,
  DEFAULT_WORKLOAD_FATIGUE_POLICY,
  canManageWellnessPrograms,
  canViewOccupationalHealthAdminRecord,
  canViewConfidentialOccupationalHealth,
  redactOccupationalHealthForViewer,
  validatePrivateOhDocumentRef,
  createWellnessProgram,
  participateOrWithdrawWellnessProgram,
  submitOptionalWellnessCheckIn,
  computeAggregateWellnessStats,
  createOccupationalHealthAdminRecord,
  recordOccupationalHealthClinicalAssessment,
  updateOccupationalHealthAdminAssignment,
  sanitizeExposureIncidentForViewer,
  reportWorkplaceExposureIncident,
  updateExposureIncidentWorkflow,
  scheduleWorkplaceSafetyInspection,
  recordSafetyInspectionFindings,
  verifyAndCloseSafetyInspection,
  updateWorkloadFatiguePolicy,
  computeWorkloadFatigueAwareness,
  canViewWellnessSupportRequest,
  submitWellnessSupportRequest,
  assignOrFollowUpSupportRequest,
  acknowledgeOrCloseSupportRequest,
  buildStaffWellnessAlertCandidates,
  exportOperationalSafetyCsv,
  buildStaffWellnessDashboardSummary,
} from '../../src/lib/staffWellness';
import { DEFAULT_ROLE_PERMISSIONS } from '../../src/lib/permissions';
import { en } from '../../src/locales/en';
import { hi } from '../../src/locales/hi';
import {
  StaffAttendanceRecord,
  StaffDutySchedule,
  StaffLeaveRequest,
  StaffMember,
  WorkforceShiftRecord,
} from '../../src/types/clinic';

describe('Phase 88: Clinic Staff Wellness, Occupational Health & Workplace Safety Management', () => {
  const adminActor: StaffWellnessActorContext = {
    uid: 'user-admin',
    name: 'Clinic Admin',
    role: 'Admin',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main', 'branch-west'],
    department: 'Administration',
    safetyOfficerAuthorized: true,
    occupationalHealthAuthorized: false, // Admin/HR does NOT hold OH medical clearance
  };

  const ohDoctorActor: StaffWellnessActorContext = {
    uid: 'user-doc-oh',
    name: 'Dr. Kavita Rao (OH Lead)',
    role: 'Doctor',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    department: 'General Medicine',
    occupationalHealthAuthorized: true,
    safetyOfficerAuthorized: true,
  };

  const nonOhDoctorActor: StaffWellnessActorContext = {
    uid: 'user-doc-2',
    name: 'Dr. Rohan Mehta',
    role: 'Doctor',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    department: 'General Medicine',
    occupationalHealthAuthorized: false,
  };

  const westOhDoctorActor: StaffWellnessActorContext = {
    uid: 'user-doc-west',
    name: 'Dr. Arjun Menon',
    role: 'Doctor',
    status: 'active',
    branchId: 'branch-west',
    branchIds: ['branch-west'],
    department: 'General Medicine',
    occupationalHealthAuthorized: true,
  };

  const safetyPharmacistActor: StaffWellnessActorContext = {
    uid: 'user-pharm-safety',
    name: 'Vikram Pharma (Safety Officer)',
    role: 'Pharmacist',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    department: 'Pharmacy',
    safetyOfficerAuthorized: true,
    occupationalHealthAuthorized: false,
  };

  const receptionistActor: StaffWellnessActorContext = {
    uid: 'user-rec-1',
    name: 'Anita Desk',
    role: 'Receptionist',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    department: 'Front Desk',
  };

  const pharmacistActor: StaffWellnessActorContext = {
    uid: 'user-pharm-1',
    name: 'Priya Nair',
    role: 'Pharmacist',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    department: 'Pharmacy',
  };

  const accountantActor: StaffWellnessActorContext = {
    uid: 'user-acc-1',
    name: 'Neha Finance',
    role: 'Accountant',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    department: 'Finance',
  };

  const patientActor: StaffWellnessActorContext = {
    uid: 'user-pat-1',
    name: 'Demo Patient',
    role: 'Patient',
    status: 'active',
  };

  const nurseOrPharmStaff: StaffMember = {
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

  const ohDoctorStaff: StaffMember = {
    id: 'stf-doc-oh',
    employeeId: 'EMP-101',
    uid: 'user-doc-oh',
    name: 'Dr. Kavita Rao (OH Lead)',
    role: 'Doctor',
    designation: 'Occupational Health Lead Physician',
    department: 'General Medicine',
    phone: '9800000101',
    email: 'kavita@smartcare.clinic',
    shift: 'Morning (8 AM - 2 PM)',
    status: 'On Duty',
    employmentStatus: 'Active',
    joiningDate: '2022-01-01',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    occupationalHealthAuthorized: true,
    safetyOfficerAuthorized: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const receptionistStaff: StaffMember = {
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

  it('1. manages voluntary wellness programmes, opt-in/decline/withdrawal without penalties, and anonymized aggregate check-in stats', () => {
    expect(canManageWellnessPrograms(receptionistActor, DEFAULT_ROLE_PERMISSIONS)).toBe(false);
    expect(canManageWellnessPrograms(adminActor, DEFAULT_ROLE_PERMISSIONS)).toBe(true);
    expect(canManageWellnessPrograms(ohDoctorActor, DEFAULT_ROLE_PERMISSIONS)).toBe(true);

    // Patient denied all module actions
    expect(() =>
      submitOptionalWellnessCheckIn({
        energyBand: 'Balanced',
        workloadFeel: 'Manageable',
        restedBeforeShift: true,
        actor: patientActor,
      })
    ).toThrow(/Patient Portal accounts/);

    // Receptionist cannot publish clinic programmes
    expect(() =>
      createWellnessProgram({
        title: 'Unauthorized Programme',
        category: 'Voluntary Programme',
        description: 'Should fail role guard.',
        resourceGuidance: 'N/A',
        actor: receptionistActor,
        rolePermissions: DEFAULT_ROLE_PERMISSIONS,
      })
    ).toThrow(/Access denied/);

    // Admin creates voluntary programme
    const program = createWellnessProgram({
      title: 'Ergonomic Desk & Hydration Breaks',
      category: 'Ergonomics & Rest Guide',
      description: 'Voluntary posture micro-breaks and hydration guidance during OPD hours.',
      resourceGuidance: 'Stretch shoulders every 2 hours and rotate high-volume desk tasks.',
      branchScopeIds: ['branch-main'],
      department: 'All Departments',
      scheduleLabel: 'Wednesdays 4:00 PM',
      actor: adminActor,
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });
    expect(program.programCode).toMatch(/^WEL-/);
    expect(program.voluntaryParticipationNotice).toContain('strictly voluntary');

    // Staff enrolls, then declines or withdraws freely
    const enrolled = participateOrWithdrawWellnessProgram({
      program,
      action: 'enroll',
      actor: receptionistActor,
      nowIso: '2026-12-01T09:00:00.000Z',
    });
    expect(enrolled.participating).toBe(true);

    const withdrawn = participateOrWithdrawWellnessProgram({
      program,
      existing: enrolled,
      action: 'withdraw',
      actor: receptionistActor,
      nowIso: '2026-12-02T09:00:00.000Z',
    });
    expect(withdrawn.participating).toBe(false);
    expect(withdrawn.withdrawnAt).toBe('2026-12-02T09:00:00.000Z');

    const declined = participateOrWithdrawWellnessProgram({
      program,
      action: 'decline',
      actor: pharmacistActor,
      nowIso: '2026-12-02T10:00:00.000Z',
    });
    expect(declined.participating).toBe(false);
    expect(declined.declinedExplicitly).toBe(true);

    // Optional check-ins block patient PII / medical history
    expect(() =>
      submitOptionalWellnessCheckIn({
        energyBand: 'Stretched',
        workloadFeel: 'Heavy',
        restedBeforeShift: false,
        nonSensitiveNote: 'Handled Patient Ramesh Sharma walk-in',
        actor: receptionistActor,
      })
    ).toThrow(/Privacy safeguard/);

    const chk1 = submitOptionalWellnessCheckIn({
      energyBand: 'Balanced',
      workloadFeel: 'Manageable',
      restedBeforeShift: true,
      nonSensitiveNote: 'Smooth morning coordination.',
      checkedInDate: '2026-12-05',
      actor: receptionistActor,
    });
    const chk2 = submitOptionalWellnessCheckIn({
      energyBand: 'Stretched',
      workloadFeel: 'Heavy',
      restedBeforeShift: false,
      checkedInDate: '2026-12-05',
      actor: pharmacistActor,
    });

    const stats = computeAggregateWellnessStats({
      programs: [program],
      participations: [withdrawn, declined, chk1, chk2],
      branchFilter: 'branch-main',
    });
    expect(stats.activeProgramsCount).toBe(1);
    expect(stats.enrolledParticipantsCount).toBe(0);
    expect(stats.declinedOrWithdrawnCount).toBe(2);
    expect(stats.optionalCheckInsCount).toBe(2);
    expect(stats.restedPercentage).toBe(50);
    expect(stats.energyDistribution.Balanced).toBe(1);
    expect(stats.energyDistribution.Stretched).toBe(1);
  });

  it('2. enforces OH split-collection confidentiality, blocks Admin/HR/Reception/Pharmacy/Accountant from clinical notes, and enforces separation of duties & mandatory review dates', () => {
    // Document reference security validation
    expect(() => validatePrivateOhDocumentRef('https://public-bucket.example.com/oh.pdf')).toThrow(
      /Public or inline URLs are prohibited/
    );
    expect(() => validatePrivateOhDocumentRef('data:application/pdf;base64,AAAA')).toThrow(
      /Public or inline URLs are prohibited/
    );
    expect(() => validatePrivateOhDocumentRef('private/../etc/passwd')).toThrow(/path traversal/);
    expect(validatePrivateOhDocumentRef('private/occupational-health/branch-main/oh-001.pdf')).toBe(
      'private/occupational-health/branch-main/oh-001.pdf'
    );

    // Admin initiates administrative OH tracking record (no clinical details, never auto-approved)
    let adminRec = createOccupationalHealthAdminRecord({
      targetStaff: nurseOrPharmStaff,
      assessmentType: 'Post-Exposure Review',
      assignedOhReviewerUid: ohDoctorActor.uid,
      assignedOhReviewerName: ohDoctorActor.name,
      followUpDueDate: '2026-12-10',
      privateDocumentKey: 'private/occupational-health/branch-main/clearance-01.pdf',
      privateDocumentFileName: 'clearance-01.pdf',
      nonMedicalSummary: 'Post-incident occupational health clearance check initiated.',
      actor: adminActor,
    });
    expect(adminRec.fitnessForDutyStatus).toBe('Pending OH Review');
    expect(adminRec.approvedByOhUid).toBeUndefined();

    // Unnecessary medical diagnosis/history rejected in administrative nonMedicalSummary
    expect(() =>
      createOccupationalHealthAdminRecord({
        targetStaff: nurseOrPharmStaff,
        assessmentType: 'Fitness-for-Duty Administrative Status',
        nonMedicalSummary: 'Diagnosis: ICD-10 J06.9 prescribed amoxicillin 500mg',
        actor: adminActor,
      })
    ).toThrow(/Occupational health privacy safeguard/);

    // Admin CANNOT assign/submit clinical OH assessment
    expect(() =>
      recordOccupationalHealthClinicalAssessment({
        adminRecord: adminRec,
        fitnessForDutyStatus: 'Fit for Duty',
        workRestrictionStatus: 'None',
        documentVerificationStatus: 'Verified',
        assessmentStatus: 'Assessed',
        confidentialAssessmentSummary: 'Admin attempting to approve OH status.',
        restrictedProtocolGuidance: 'None',
        approveDecision: true,
        actor: adminActor,
      })
    ).toThrow(/Only an explicitly authorized qualified Occupational Health Professional/);

    // Non-OH Doctor & cross-branch OH Doctor DENIED
    expect(() =>
      recordOccupationalHealthClinicalAssessment({
        adminRecord: adminRec,
        fitnessForDutyStatus: 'Fit for Duty',
        workRestrictionStatus: 'None',
        documentVerificationStatus: 'Verified',
        assessmentStatus: 'Assessed',
        confidentialAssessmentSummary: 'Doctor without OH clearance.',
        restrictedProtocolGuidance: 'None',
        approveDecision: true,
        actor: nonOhDoctorActor,
      })
    ).toThrow(/Access denied/);

    expect(() =>
      recordOccupationalHealthClinicalAssessment({
        adminRecord: adminRec,
        fitnessForDutyStatus: 'Fit for Duty',
        workRestrictionStatus: 'None',
        documentVerificationStatus: 'Verified',
        assessmentStatus: 'Assessed',
        confidentialAssessmentSummary: 'West branch OH doctor accessing Main branch staff.',
        restrictedProtocolGuidance: 'None',
        approveDecision: true,
        actor: westOhDoctorActor,
      })
    ).toThrow(/Access denied/);

    // Restricted duty without review date blocked
    expect(() =>
      recordOccupationalHealthClinicalAssessment({
        adminRecord: adminRec,
        fitnessForDutyStatus: 'Fit with Temporary Restriction',
        workRestrictionStatus: 'No Sterile / Sharps Duty Pending Review',
        documentVerificationStatus: 'Verified',
        assessmentStatus: 'In Review',
        confidentialAssessmentSummary: 'Temporary sharps duty deferral per clinic PEP protocol schedule.',
        restrictedProtocolGuidance: 'Follow clinic OH baseline and day-14 review protocol.',
        approveDecision: true,
        actor: ohDoctorActor,
      })
    ).toThrow(/formal review date is mandatory/);

    // Authorized OH Lead Doctor records split assessment cleanly
    const result = recordOccupationalHealthClinicalAssessment({
      adminRecord: adminRec,
      fitnessForDutyStatus: 'Fit with Temporary Restriction',
      workRestrictionStatus: 'No Sterile / Sharps Duty Pending Review',
      workRestrictionReviewDate: '2026-12-20',
      followUpDueDate: '2026-12-20',
      documentVerificationStatus: 'Verified',
      assessmentStatus: 'In Review',
      confidentialAssessmentSummary: 'Authorized OH baseline check completed; clinic PEP follow-up scheduled.',
      restrictedProtocolGuidance: 'Review clearance prior to resuming sterile compounding.',
      supportingDocumentRef: 'private/occupational-health/branch-main/clearance-01.pdf',
      approveDecision: true,
      expectedLockVersion: 1,
      actor: ohDoctorActor,
    });

    adminRec = result.updatedAdminRecord;
    const confRec = result.confidentialRecord;
    expect(adminRec.assessmentStatus).toBe('Assessed');
    expect(adminRec.approvedByOhUid).toBe(ohDoctorActor.uid);
    expect(adminRec.lockVersion).toBe(2);
    expect(confRec.confidentialAssessmentSummary).toContain('Authorized OH baseline check');

    // Stale lockVersion conflict rejected
    expect(() =>
      recordOccupationalHealthClinicalAssessment({
        adminRecord: adminRec,
        existingConfidential: confRec,
        fitnessForDutyStatus: 'Fit for Duty',
        workRestrictionStatus: 'None',
        documentVerificationStatus: 'Verified',
        assessmentStatus: 'Assessed',
        confidentialAssessmentSummary: 'Stale overwrite attempt.',
        restrictedProtocolGuidance: 'None',
        approveDecision: true,
        expectedLockVersion: 1,
        actor: ohDoctorActor,
      })
    ).toThrow(/Concurrent modification conflict/);

    // Separation of duties: OH Lead Doctor CANNOT assess their own OH record
    const ohOwnRecord = createOccupationalHealthAdminRecord({
      targetStaff: ohDoctorStaff,
      assessmentType: 'Immunization / Screening Status',
      actor: adminActor,
    });
    expect(() =>
      recordOccupationalHealthClinicalAssessment({
        adminRecord: ohOwnRecord,
        fitnessForDutyStatus: 'Fit for Duty',
        workRestrictionStatus: 'None',
        documentVerificationStatus: 'Verified',
        assessmentStatus: 'Assessed',
        confidentialAssessmentSummary: 'Self-clearing own record.',
        restrictedProtocolGuidance: 'None',
        approveDecision: true,
        actor: ohDoctorActor,
      })
    ).toThrow(/Separation of duties/);

    // Confidentiality checks across all roles
    expect(canViewOccupationalHealthAdminRecord(receptionistActor, adminRec)).toBe(false);
    expect(canViewOccupationalHealthAdminRecord(accountantActor, adminRec)).toBe(false);
    expect(canViewOccupationalHealthAdminRecord(adminActor, adminRec)).toBe(true);
    expect(canViewOccupationalHealthAdminRecord(pharmacistActor, adminRec)).toBe(true);

    expect(canViewConfidentialOccupationalHealth(adminActor, adminRec)).toBe(false);
    expect(canViewConfidentialOccupationalHealth(pharmacistActor, adminRec)).toBe(false);
    expect(canViewConfidentialOccupationalHealth(receptionistActor, adminRec)).toBe(false);
    expect(canViewConfidentialOccupationalHealth(accountantActor, adminRec)).toBe(false);
    expect(canViewConfidentialOccupationalHealth(nonOhDoctorActor, adminRec)).toBe(false);
    expect(canViewConfidentialOccupationalHealth(ohDoctorActor, adminRec)).toBe(true);

    // Admin sees administrative restriction status ONLY (confidentialRecord = null, privateDocumentKey stripped)
    const redactedAdmin = redactOccupationalHealthForViewer({
      adminRecord: adminRec,
      confidentialRecord: confRec,
      actor: adminActor,
    });
    expect(redactedAdmin.adminRecord?.fitnessForDutyStatus).toBe('Fit with Temporary Restriction');
    expect(redactedAdmin.adminRecord?.privateDocumentKey).toBeUndefined();
    expect(redactedAdmin.confidentialRecord).toBeNull();

    // OH Professional sees full confidential record
    const visibleOh = redactOccupationalHealthForViewer({
      adminRecord: adminRec,
      confidentialRecord: confRec,
      actor: ohDoctorActor,
    });
    expect(visibleOh.confidentialRecord?.confidentialAssessmentSummary).toContain('Authorized OH baseline check');

    // Admin can assign/reassign reviewer on admin record without altering fitness decision
    const reassigned = updateOccupationalHealthAdminAssignment({
      adminRecord: adminRec,
      assignedOhReviewerUid: ohDoctorActor.uid,
      assignedOhReviewerName: ohDoctorActor.name,
      followUpDueDate: '2026-12-22',
      actor: adminActor,
    });
    expect(reassigned.lockVersion).toBe(3);
    expect(reassigned.followUpDueDate).toBe('2026-12-22');
  });

  it('3. handles workplace exposure reporting, confidential reporter redaction, immediate escalation, separation-of-duties closure & immutability', () => {
    // Pharmacist reports a confidential sharps exposure
    const incident = reportWorkplaceExposureIncident({
      category: 'Needlestick / Sharps Exposure',
      branchId: 'branch-main',
      department: 'Pharmacy',
      locationArea: 'Dispensing Injection Prep Bay',
      incidentDate: '2026-12-08',
      incidentTime: '11:20',
      confidentialReport: true,
      description: 'Accidental sterile needle cap puncture during vaccine tray disposal.',
      immediateEscalation: false, // Still auto-escalated because Needlestick / Sharps
      linkedIpcIncidentId: 'ipc-01',
      actor: pharmacistActor,
    });

    expect(incident.immediateEscalationStatus).toBe('Immediate Escalation Required');
    expect(incident.followUpStatus).toBe('Escalated');
    expect(incident.protocolNotice).toContain('post-exposure prophylaxis (PEP)');

    // Confidential reporter identity redacted for non-Safety/non-OH Doctor, visible to Safety Officer & reporter
    const forNonOhDoctor = sanitizeExposureIncidentForViewer(incident, nonOhDoctorActor);
    expect(forNonOhDoctor?.reportedByName).toBe('Confidential Reporter');
    expect(forNonOhDoctor?.reportedByUid).toBe('confidential');

    const forSafetyOfficer = sanitizeExposureIncidentForViewer(incident, safetyPharmacistActor);
    expect(forSafetyOfficer?.reportedByUid).toBe(pharmacistActor.uid);

    // Accountant & cross-branch staff cannot read
    expect(sanitizeExposureIncidentForViewer(incident, accountantActor)).toBeNull();
    expect(sanitizeExposureIncidentForViewer(incident, westOhDoctorActor)).toBeNull();

    // Reporter with Safety Officer flag (non-Admin) CANNOT independently verify closure of own incident
    const selfReport = reportWorkplaceExposureIncident({
      category: 'Chemical Exposure',
      branchId: 'branch-main',
      department: 'Pharmacy',
      locationArea: 'Disinfectant Store',
      incidentDate: '2026-12-08',
      confidentialReport: false,
      description: 'Minor hypochlorite splash while diluting surface cleaner.',
      immediateEscalation: false,
      actor: safetyPharmacistActor,
    });
    expect(() =>
      updateExposureIncidentWorkflow({
        incident: selfReport,
        followUpStatus: 'Verified & Closed',
        notes: 'Attempting to self-close own safety report.',
        actor: safetyPharmacistActor,
      })
    ).toThrow(/Separation of duties/);

    // Independent Safety Officer or OH Lead can verify closure of pharmacist's incident
    const underReview = updateExposureIncidentWorkflow({
      incident,
      assignedReviewerUid: ohDoctorActor.uid,
      assignedReviewerName: ohDoctorActor.name,
      assignedReviewerRole: 'Doctor',
      followUpStatus: 'Follow-Up Pending',
      addCorrectiveActionRef: 'CAPA-SHARPS-09',
      addTaskId: 'tsk_exp_01',
      notes: 'Referred to OH Lead and installed counter-height sharps bracket.',
      actor: safetyPharmacistActor,
    });
    expect(underReview.linkedTaskIds).toEqual(['tsk_exp_01']);

    const closed = updateExposureIncidentWorkflow({
      incident: underReview,
      followUpStatus: 'Verified & Closed',
      notes: 'OH protocol completed and sharps bracket verified on walk-through.',
      actor: ohDoctorActor,
    });
    expect(closed.followUpStatus).toBe('Verified & Closed');
    expect(closed.closureVerifiedByUid).toBe(ohDoctorActor.uid);

    // Closed exposure incident cannot be modified
    expect(() =>
      updateExposureIncidentWorkflow({
        incident: closed,
        followUpStatus: 'Under Review',
        notes: 'Reopening silently.',
        actor: adminActor,
      })
    ).toThrow(/finalized/);
  });

  it('4. supports all 7 clinic area inspection templates, mandatory corrective owners, separation-of-duties closure & immutability', () => {
    expect(SAFETY_INSPECTION_AREA_TYPES).toHaveLength(7);
    for (const area of SAFETY_INSPECTION_AREA_TYPES) {
      expect(DEFAULT_INSPECTION_CHECKLIST_TEMPLATES[area].length).toBeGreaterThanOrEqual(3);
    }

    // Non-safety receptionist cannot schedule inspections
    expect(() =>
      scheduleWorkplaceSafetyInspection({
        title: 'Unauthorized Check',
        areaType: 'Reception & Waiting Areas',
        branchId: 'branch-main',
        department: 'Front Desk',
        scheduledDate: '2026-12-10',
        dueDate: '2026-12-12',
        inspectorUid: receptionistActor.uid,
        inspectorName: receptionistActor.name,
        inspectorRole: 'Receptionist',
        actor: receptionistActor,
      })
    ).toThrow(/Access denied/);

    // Admin schedules Laboratory inspection assigned to Safety Officer Vikram
    let inspection = scheduleWorkplaceSafetyInspection({
      title: 'Q4 Laboratory Biosafety & Chemical Storage Walk',
      areaType: 'Laboratory',
      branchId: 'branch-main',
      department: 'Diagnostics & Lab',
      scheduledDate: '2026-12-10',
      dueDate: '2026-12-12',
      inspectorUid: safetyPharmacistActor.uid,
      inspectorName: safetyPharmacistActor.name,
      inspectorRole: 'Pharmacist',
      customChecklistTitles: ['Emergency eyewash weekly flush tag initialed'],
      actor: adminActor,
    });

    expect(inspection.checklistItems).toHaveLength(4);
    expect(inspection.nonCertificationNotice).toContain('does NOT claim statutory audit certification');

    // Flagging a hazard WITHOUT assigning correctiveActionOwnerUid fails
    const itemsWithHazard = inspection.checklistItems.map((item, idx) =>
      idx === 1
        ? {
            ...item,
            result: 'Hazard Flagged' as const,
            riskLevel: 'High' as const,
            findingNotes: 'SDS binder missing latest reagent sheet.',
          }
        : { ...item, result: 'Pass' as const, riskLevel: 'Low' as const }
    );

    expect(() =>
      recordSafetyInspectionFindings({
        inspection,
        checklistItems: itemsWithHazard,
        overallRiskLevel: 'High',
        findingsSummary: 'Missing SDS sheet in reagent bay.',
        actor: safetyPharmacistActor,
      })
    ).toThrow(/Corrective action owner assignment is required/);

    // Save findings WITH corrective owner and Maintenance link
    inspection = recordSafetyInspectionFindings({
      inspection,
      checklistItems: itemsWithHazard,
      overallRiskLevel: 'High',
      findingsSummary: 'Missing SDS sheet in reagent bay; holder bracket loose.',
      correctiveActionOwnerUid: adminActor.uid,
      correctiveActionOwnerName: adminActor.name,
      correctiveActionDueDate: '2026-12-14',
      linkedMaintenanceRequestId: 'mnt-02',
      addTaskId: 'tsk_insp_01',
      actor: safetyPharmacistActor,
    });
    expect(inspection.status).toBe('Corrective Action Pending');

    // Separation of duties: inspector CANNOT self-verify & close their own inspection
    expect(() =>
      verifyAndCloseSafetyInspection({
        inspection,
        verificationNotes: 'Self verifying own lab check.',
        actor: safetyPharmacistActor,
      })
    ).toThrow(/Separation of duties/);

    // Admin verifies corrective action and finalizes inspection
    const finalized = verifyAndCloseSafetyInspection({
      inspection,
      verificationNotes: 'Updated SDS binder verified on shelf and bracket secured.',
      actor: adminActor,
    });
    expect(finalized.isFinalized).toBe(true);
    expect(finalized.status).toBe('Verified & Closed');

    // Finalized inspection is immutable
    expect(() =>
      recordSafetyInspectionFindings({
        inspection: finalized,
        checklistItems: finalized.checklistItems,
        overallRiskLevel: 'Low',
        findingsSummary: 'Post-close tamper attempt.',
        actor: adminActor,
      })
    ).toThrow(/immutable/);
  });

  it('5. derives read-only workload & fatigue indicators from scheduling/leave/duty data without mutating source records', () => {
    expect(() =>
      updateWorkloadFatiguePolicy({
        current: DEFAULT_WORKLOAD_FATIGUE_POLICY,
        maxConsecutiveShiftDays: 5,
        minRestHoursBetweenShifts: 10,
        maxWeeklyScheduledHours: 48,
        maxOvernightShiftsPerWeek: 2,
        actor: nonOhDoctorActor,
      })
    ).toThrow(/Only Clinic Admin/);

    const updatedPolicy = updateWorkloadFatiguePolicy({
      current: DEFAULT_WORKLOAD_FATIGUE_POLICY,
      maxConsecutiveShiftDays: 4,
      minRestHoursBetweenShifts: 11,
      maxWeeklyScheduledHours: 40,
      maxOvernightShiftsPerWeek: 2,
      actor: adminActor,
    });

    const shifts: WorkforceShiftRecord[] = [
      // Receptionist Anita: 5 consecutive days + short turnaround between Day 2 (ends 22:00) and Day 3 (starts 06:00 = 8h rest!)
      {
        id: 'sh-1',
        shiftCode: 'SHF-1',
        title: 'Front Desk Morning',
        date: '2026-12-07',
        branchId: 'branch-main',
        department: 'Front Desk',
        timezone: 'Asia/Kolkata',
        shiftCategory: 'Morning',
        startTime: '08:00',
        endTime: '17:00',
        isOvernight: false,
        requiredStaffCount: 1,
        assignments: [{ id: 'asg-1', staffId: receptionistStaff.id, staffUid: receptionistStaff.uid || receptionistStaff.id, staffName: receptionistStaff.name, staffRole: 'Receptionist', department: 'Front Desk', assignedAt: '2026-12-01T00:00:00Z', assignedByUid: 'user-admin', assignedByName: 'Clinic Admin', status: 'Assigned' }],
        shiftStatus: 'Published',
        approvalStatus: 'Approved',
        rosterVersion: 1,
        assignmentLockVersion: 1,
        amendmentHistory: [],
        createdByUid: 'user-admin',
        createdByName: 'Clinic Admin',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
      },
      {
        id: 'sh-2',
        shiftCode: 'SHF-2',
        title: 'Front Desk Evening',
        date: '2026-12-08',
        branchId: 'branch-main',
        department: 'Front Desk',
        timezone: 'Asia/Kolkata',
        shiftCategory: 'Evening',
        startTime: '14:00',
        endTime: '22:00',
        isOvernight: false,
        requiredStaffCount: 1,
        assignments: [{ id: 'asg-2', staffId: receptionistStaff.id, staffUid: receptionistStaff.uid || receptionistStaff.id, staffName: receptionistStaff.name, staffRole: 'Receptionist', department: 'Front Desk', assignedAt: '2026-12-01T00:00:00Z', assignedByUid: 'user-admin', assignedByName: 'Clinic Admin', status: 'Assigned' }],
        shiftStatus: 'Published',
        approvalStatus: 'Approved',
        rosterVersion: 1,
        assignmentLockVersion: 1,
        amendmentHistory: [],
        createdByUid: 'user-admin',
        createdByName: 'Clinic Admin',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
      },
      {
        id: 'sh-3',
        shiftCode: 'SHF-3',
        title: 'Front Desk Early',
        date: '2026-12-09',
        branchId: 'branch-main',
        department: 'Front Desk',
        timezone: 'Asia/Kolkata',
        shiftCategory: 'Morning',
        startTime: '06:00',
        endTime: '15:00',
        isOvernight: false,
        requiredStaffCount: 2, // Unfilled slot (1/2)
        assignments: [{ id: 'asg-3', staffId: receptionistStaff.id, staffUid: receptionistStaff.uid || receptionistStaff.id, staffName: receptionistStaff.name, staffRole: 'Receptionist', department: 'Front Desk', assignedAt: '2026-12-01T00:00:00Z', assignedByUid: 'user-admin', assignedByName: 'Clinic Admin', status: 'Assigned' }],
        shiftStatus: 'Published',
        approvalStatus: 'Approved',
        rosterVersion: 1,
        assignmentLockVersion: 1,
        amendmentHistory: [],
        createdByUid: 'user-admin',
        createdByName: 'Clinic Admin',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
      },
      {
        id: 'sh-4',
        shiftCode: 'SHF-4',
        title: 'Front Desk Day',
        date: '2026-12-10',
        branchId: 'branch-main',
        department: 'Front Desk',
        timezone: 'Asia/Kolkata',
        shiftCategory: 'Morning',
        startTime: '08:00',
        endTime: '17:00',
        isOvernight: false,
        requiredStaffCount: 1,
        assignments: [{ id: 'asg-4', staffId: receptionistStaff.id, staffUid: receptionistStaff.uid || receptionistStaff.id, staffName: receptionistStaff.name, staffRole: 'Receptionist', department: 'Front Desk', assignedAt: '2026-12-01T00:00:00Z', assignedByUid: 'user-admin', assignedByName: 'Clinic Admin', status: 'Assigned' }],
        shiftStatus: 'Published',
        approvalStatus: 'Approved',
        rosterVersion: 1,
        assignmentLockVersion: 1,
        amendmentHistory: [],
        createdByUid: 'user-admin',
        createdByName: 'Clinic Admin',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
      },
      {
        id: 'sh-5',
        shiftCode: 'SHF-5',
        title: 'Front Desk Night',
        date: '2026-12-11',
        branchId: 'branch-main',
        department: 'Front Desk',
        timezone: 'Asia/Kolkata',
        shiftCategory: 'Night',
        startTime: '21:00',
        endTime: '07:00',
        isOvernight: true,
        requiredStaffCount: 1,
        assignments: [{ id: 'asg-5', staffId: receptionistStaff.id, staffUid: receptionistStaff.uid || receptionistStaff.id, staffName: receptionistStaff.name, staffRole: 'Receptionist', department: 'Front Desk', assignedAt: '2026-12-01T00:00:00Z', assignedByUid: 'user-admin', assignedByName: 'Clinic Admin', status: 'Assigned' }],
        shiftStatus: 'Published',
        approvalStatus: 'Approved',
        rosterVersion: 1,
        assignmentLockVersion: 1,
        amendmentHistory: [],
        createdByUid: 'user-admin',
        createdByName: 'Clinic Admin',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
      },
    ];

    const leaves: StaffLeaveRequest[] = [
      {
        id: 'lv-1',
        staffId: receptionistStaff.id,
        staffName: receptionistStaff.name,
        staffRole: 'Receptionist',
        leaveType: 'Casual',
        startDate: '2026-12-11',
        endDate: '2026-12-11',
        daysCount: 1,
        reason: 'Planned family commitment',
        status: 'Approved',
        appliedAt: '2026-12-01T00:00:00Z',
      },
    ];

    const dutySchedules: StaffDutySchedule[] = [];
    const attendance: StaffAttendanceRecord[] = [];
    const snapshotBefore = JSON.stringify({ shifts, leaves, dutySchedules, attendance });

    const awareness = computeWorkloadFatigueAwareness({
      staff: [receptionistStaff, nurseOrPharmStaff],
      workforceShifts: shifts,
      dutySchedules,
      attendanceRecords: attendance,
      leaveRequests: leaves,
      swapRequests: [],
      policy: updatedPolicy,
      periodStart: '2026-12-07',
      periodEnd: '2026-12-13',
      branchFilter: 'branch-main',
    });

    // Source scheduling/leave objects must remain completely untouched
    expect(JSON.stringify({ shifts, leaves, dutySchedules, attendance })).toBe(snapshotBefore);

    const anitaWarn = awareness.staffWarnings.find((w) => w.staffId === receptionistStaff.id);
    expect(anitaWarn).toBeDefined();
    expect(anitaWarn?.consecutiveScheduledDays).toBe(5);
    expect(anitaWarn?.overnightShiftsCount).toBe(1);
    expect(anitaWarn?.weeklyScheduledHours).toBe(45);
    expect(anitaWarn?.shortRestIntervalsCount).toBe(1);
    expect(anitaWarn?.minObservedRestHours).toBe(8);
    expect(anitaWarn?.hasLeaveConflictOrCoverageGap).toBe(true);
    expect(anitaWarn?.severity).toBe('Elevated Workload');
    expect(awareness.unfilledShiftsCount).toBe(1);
    expect(awareness.missingCoverageAlerts.length).toBeGreaterThanOrEqual(2);
  });

  it('6. enforces support request confidentiality, deduplicated privacy-safe notifications, CSV filtering, and bilingual labels', () => {
    // Confidential OH Callback forces isConfidential=true & hides from Admin without OH auth
    const callbackReq = submitWellnessSupportRequest({
      category: 'Confidential OH Callback Request',
      summary: 'Requesting private OH callback regarding shift standing strain.',
      isConfidential: false, // Even if false passed, engine forces true
      preferredFollowUpChannel: 'Private Phone / Call',
      actor: receptionistActor,
    });
    expect(callbackReq.isConfidential).toBe(true);
    expect(canViewWellnessSupportRequest(callbackReq, receptionistActor)).toBe(true);
    expect(canViewWellnessSupportRequest(callbackReq, adminActor)).toBe(false);
    expect(canViewWellnessSupportRequest(callbackReq, safetyPharmacistActor)).toBe(false);
    expect(canViewWellnessSupportRequest(callbackReq, ohDoctorActor)).toBe(true);

    // Non-OH Admin cannot follow up Confidential OH Callback Request
    expect(() =>
      assignOrFollowUpSupportRequest({
        request: callbackReq,
        assignedReviewerUid: ohDoctorActor.uid,
        assignedReviewerName: ohDoctorActor.name,
        assignedReviewerRole: 'Doctor',
        status: 'In Follow-Up',
        followUpNotes: 'Admin trying to intervene.',
        actor: adminActor,
      })
    ).toThrow(/Occupational Health authorization/);

    const followed = assignOrFollowUpSupportRequest({
      request: callbackReq,
      assignedReviewerUid: ohDoctorActor.uid,
      assignedReviewerName: ohDoctorActor.name,
      assignedReviewerRole: 'Doctor',
      status: 'In Follow-Up',
      linkedTaskId: 'tsk_sup_1',
      followUpNotes: 'Callback scheduled for 3:00 PM private slot.',
      actor: ohDoctorActor,
    });
    expect(followed.status).toBe('In Follow-Up');

    const acked = acknowledgeOrCloseSupportRequest({
      request: followed,
      action: 'acknowledge',
      actor: receptionistActor,
    });
    expect(acked.status).toBe('Acknowledged');

    const closed = acknowledgeOrCloseSupportRequest({
      request: acked,
      action: 'close',
      notes: 'Callback completed.',
      actor: ohDoctorActor,
    });
    expect(closed.status).toBe('Closed');

    // Privacy-safe notifications (no clinical diagnosis text) + deduplication
    const ohRec = createOccupationalHealthAdminRecord({
      targetStaff: nurseOrPharmStaff,
      assessmentType: 'Work Restriction Review',
      assignedOhReviewerUid: ohDoctorActor.uid,
      assignedOhReviewerName: ohDoctorActor.name,
      followUpDueDate: '2026-12-10',
      actor: adminActor,
    });
    const insp = scheduleWorkplaceSafetyInspection({
      title: 'Pharmacy Safety Check',
      areaType: 'Pharmacy',
      branchId: 'branch-main',
      department: 'Pharmacy',
      scheduledDate: '2026-12-09',
      dueDate: '2026-12-10',
      inspectorUid: safetyPharmacistActor.uid,
      inspectorName: safetyPharmacistActor.name,
      inspectorRole: 'Pharmacist',
      actor: adminActor,
    });
    const exp = reportWorkplaceExposureIncident({
      category: 'Needlestick / Sharps Exposure',
      branchId: 'branch-main',
      department: 'Pharmacy',
      locationArea: 'Prep Room',
      incidentDate: '2026-12-08',
      confidentialReport: true,
      description: 'Sterile needle puncture during tray disposal.',
      immediateEscalation: true,
      actor: pharmacistActor,
    });

    const alerts1 = buildStaffWellnessAlertCandidates({
      occupationalHealthRecords: [ohRec],
      inspections: [insp],
      exposureIncidents: [exp],
      existingNotifications: [],
      todayIso: '2026-12-08',
      actorUid: adminActor.uid,
    });
    expect(alerts1.length).toBe(3);
    expect(alerts1.every((n) => n.category === 'staff_wellness')).toBe(true);
    const alerts2 = buildStaffWellnessAlertCandidates({
      occupationalHealthRecords: [ohRec],
      inspections: [insp],
      exposureIncidents: [exp],
      existingNotifications: alerts1,
      todayIso: '2026-12-08',
      actorUid: adminActor.uid,
    });
    expect(alerts2).toHaveLength(0);

    // Export CSV enforces role permission & excludes confidential medical details
    expect(() =>
      exportOperationalSafetyCsv({
        inspections: [insp],
        exposureIncidents: [exp],
        actor: accountantActor,
        rolePermissions: DEFAULT_ROLE_PERMISSIONS,
      })
    ).toThrow(/Access denied/);

    const westInsp = scheduleWorkplaceSafetyInspection({
      title: 'West Branch Safety Check',
      areaType: 'Staff Facilities',
      branchId: 'branch-west',
      department: 'General',
      scheduledDate: '2026-12-09',
      dueDate: '2026-12-10',
      inspectorUid: westOhDoctorActor.uid,
      inspectorName: westOhDoctorActor.name,
      inspectorRole: 'Doctor',
      actor: adminActor,
    });

    const csvForMainDoctor = exportOperationalSafetyCsv({
      inspections: [insp, westInsp],
      exposureIncidents: [exp],
      actor: nonOhDoctorActor,
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });
    expect(csvForMainDoctor).toContain(insp.inspectionCode);
    expect(csvForMainDoctor).toContain(exp.exposureCode);
    expect(csvForMainDoctor).not.toContain(westInsp.inspectionCode); // Branch isolation enforced on export!

    // Dashboard summary & bilingual localization check
    const dashboard = buildStaffWellnessDashboardSummary({
      programs: [],
      participations: [],
      occupationalHealthRecords: [ohRec],
      exposureIncidents: [exp],
      inspections: [insp],
      supportRequests: [closed],
      workloadSummary: {
        periodStart: '2026-12-07',
        periodEnd: '2026-12-13',
        policySnapshot: DEFAULT_WORKLOAD_FATIGUE_POLICY,
        operationalNotice: STAFF_WELLNESS_DISCLOSURES.workloadOperationalNotice,
        staffWarnings: [],
        unfilledShiftsCount: 0,
        missingCoverageAlerts: [],
        openFatigueConcernRequestsCount: 0,
      },
      todayIso: '2026-12-08',
    });
    expect(dashboard.immediateEscalationIncidentsCount).toBe(1);
    expect(dashboard.scheduledInspectionsCount).toBe(1);
    expect(en.nav.staffWellness).toBeTruthy();
    expect(hi.nav.staffWellness).toBeTruthy();
  });
});
