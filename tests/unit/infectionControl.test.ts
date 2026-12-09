import { describe, it, expect } from 'vitest';
import {
  IpcActorContext,
  DEFAULT_IPC_NON_CERTIFICATION_DISCLAIMER,
  DEFAULT_STERILITY_DISCLAIMER,
  createIpcPolicy,
  updateIpcPolicyVersion,
  approveAndPublishIpcPolicy,
  setIpcPolicyActiveStatus,
  recordHandHygieneObservation,
  addHandHygieneCorrectiveGuidance,
  createCleaningSchedule,
  generateCleaningTaskFromSchedule,
  completeCleaningTask,
  flagCleaningTaskMissedOrIncomplete,
  verifyCleaningTask,
  isCleaningTaskOverdue,
  recordEquipmentDisinfection,
  verifyEquipmentDisinfection,
  reportIpcIncident,
  transitionIpcIncidentStatus,
  sanitizeIpcIncidentForViewer,
  createIpcCorrectiveAction,
  updateIpcCorrectiveActionStatus,
  recordStaffIpcTraining,
  acknowledgeStaffIpcTraining,
  isTrainingRefresherDueOrOverdue,
  createIpcAudit,
  submitIpcAuditFindings,
  verifyIpcAuditSnapshot,
  cancelIpcAudit,
  computeAuditChecklistScore,
  computeInfectionControlDashboardMetrics,
  canRoleViewIpcExpenses,
  validateIpcStorageKeys,
  assertZeroPatientPii,
} from '../../src/lib/infectionControl';
import {
  ClinicAssetRecord,
  ClinicBranch,
  StaffMember,
} from '../../src/types/clinic';

// Strictly fictional test actors and non-PII fixtures
const adminMain: IpcActorContext = {
  uid: 'uid-admin-test',
  name: 'Test Admin',
  role: 'Admin',
  status: 'active',
  branchId: 'branch-main',
};

const doctorMain: IpcActorContext = {
  uid: 'uid-doc-main',
  name: 'Dr. Test Main',
  role: 'Doctor',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const doctorWest: IpcActorContext = {
  uid: 'uid-doc-west',
  name: 'Dr. Test West',
  role: 'Doctor',
  status: 'active',
  branchId: 'branch-west',
  branchIds: ['branch-west'],
};

const receptionistMain: IpcActorContext = {
  uid: 'uid-rec-main',
  name: 'Test Receptionist',
  role: 'Receptionist',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const pharmacistMain: IpcActorContext = {
  uid: 'uid-pharm-main',
  name: 'Test Pharmacist',
  role: 'Pharmacist',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const accountantMain: IpcActorContext = {
  uid: 'uid-acc-main',
  name: 'Test Accountant',
  role: 'Accountant',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const inactiveActor: IpcActorContext = {
  uid: 'uid-suspended',
  name: 'Suspended Staff',
  role: 'Doctor',
  status: 'suspended',
  branchId: 'branch-main',
};

const staffDocMain: Pick<
  StaffMember,
  'id' | 'uid' | 'name' | 'role' | 'status' | 'department' | 'branchId' | 'branchIds'
> = {
  id: 'staff-doc-1',
  uid: 'uid-doc-main',
  name: 'Dr. Test Main',
  role: 'Doctor',
  status: 'On Duty',
  department: 'General OPD',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const staffRecMain: Pick<
  StaffMember,
  'id' | 'uid' | 'name' | 'role' | 'status' | 'department' | 'branchId' | 'branchIds'
> = {
  id: 'staff-rec-1',
  uid: 'uid-rec-main',
  name: 'Test Receptionist',
  role: 'Receptionist',
  status: 'On Duty',
  department: 'Front Desk',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const staffAccMain: Pick<
  StaffMember,
  'id' | 'uid' | 'name' | 'role' | 'status' | 'department' | 'branchId' | 'branchIds'
> = {
  id: 'staff-acc-1',
  uid: 'uid-acc-main',
  name: 'Test Accountant',
  role: 'Accountant',
  status: 'On Duty',
  department: 'Accounts',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const branches: ClinicBranch[] = [
  {
    id: 'branch-main',
    code: 'MAIN',
    name: 'Main Clinic',
    address: 'Demo Road',
    phone: '0000000000',
    email: 'main@demo.invalid',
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
    name: 'West Clinic',
    address: 'West Road',
    phone: '0000000001',
    email: 'west@demo.invalid',
    timezone: 'Asia/Kolkata',
    openingHours: '09:00',
    closingHours: '20:00',
    active: true,
    isDefault: false,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const autoclaveAssetMain: ClinicAssetRecord = {
  id: 'asset_demo_autoclave',
  assetCode: 'AST-DEMO-01',
  name: 'Tabletop Steam Autoclave',
  category: 'Diagnostic Equipment',
  manufacturer: 'DemoMed Systems',
  model: 'DM-24L',
  serialNumber: 'SN-DEMO-001',
  branchId: 'branch-main',
  department: 'Procedure Room',
  purchaseDate: '2026-01-15',
  purchaseCostPaise: 9500000,
  warrantyStartDate: '2026-01-15',
  warrantyEndDate: '2027-01-15',
  operationalStatus: 'Active',
  requiresCalibration: true,
  createdAt: '2026-01-15T00:00:00.000Z',
  updatedAt: '2026-01-15T00:00:00.000Z',
};

const pharmacyFridgeMain: ClinicAssetRecord = {
  ...autoclaveAssetMain,
  id: 'asset_demo_fridge',
  assetCode: 'AST-DEMO-02',
  name: 'Pharmacy Vaccine Fridge',
  department: 'Pharmacy',
};

const retiredAssetMain: ClinicAssetRecord = {
  ...autoclaveAssetMain,
  id: 'asset_demo_retired',
  assetCode: 'AST-DEMO-99',
  operationalStatus: 'Retired',
};

describe('Phase 63 — Infection Prevention & Control Management', () => {
  it('enforces Admin-only IPC policy creation, revision history, and publication with non-certification notice', () => {
    expect(() =>
      createIpcPolicy({
        actor: doctorMain,
        branchId: 'branch-main',
        title: 'OPD Hand Hygiene Protocol',
        category: 'Hand Hygiene',
        instructions: 'Perform alcohol hand rub before and after every clinical procedure.',
        effectiveDate: '2026-12-01',
        reviewDate: '2027-06-01',
      })
    ).toThrow(/Permission denied/i);

    const draft = createIpcPolicy({
      actor: adminMain,
      branchId: 'branch-main',
      title: 'OPD Hand Hygiene Protocol',
      category: 'Hand Hygiene',
      instructions: 'Perform alcohol hand rub before and after every clinical procedure.',
      effectiveDate: '2026-12-01',
      reviewDate: '2027-06-01',
      nowIso: '2026-12-01T09:00:00.000Z',
    });

    expect(draft.policyCode).toMatch(/^ICP-\d{4}-0001$/);
    expect(draft.status).toBe('Pending Approval');
    expect(draft.active).toBe(false);
    expect(draft.versionNumber).toBe(1);
    expect(draft.regulatoryNonCertificationNotice).toBe(true);
    expect(draft.internalComplianceDisclaimer).toBe(DEFAULT_IPC_NON_CERTIFICATION_DISCLAIMER);

    // Non-admin cannot publish
    expect(() => approveAndPublishIpcPolicy({ actor: doctorMain, policy: draft })).toThrow(
      /only authorized Admin/i
    );

    const published = approveAndPublishIpcPolicy({
      actor: adminMain,
      policy: draft,
      nowIso: '2026-12-01T10:00:00.000Z',
    });
    expect(published.status).toBe('Published');
    expect(published.active).toBe(true);

    const revised = updateIpcPolicyVersion({
      actor: adminMain,
      policy: published,
      instructions:
        'Perform alcohol hand rub or soap-water wash before and after every clinical procedure and gloving.',
      changeSummary: 'Clarified soap-water wash step after glove removal.',
      nowIso: '2026-12-02T09:00:00.000Z',
    });
    expect(revised.versionNumber).toBe(2);
    expect(revised.versionHistory).toHaveLength(2);
    expect(revised.status).toBe('Pending Approval');
    expect(revised.active).toBe(false);

    // Cannot activate before publishing v2 if unapproved draft had no approvedAt; deactivate works once published
    const v2Published = approveAndPublishIpcPolicy({ actor: adminMain, policy: revised });
    const deactivated = setIpcPolicyActiveStatus({
      actor: adminMain,
      policy: v2Published,
      active: false,
    });
    expect(deactivated.active).toBe(false);
    expect(deactivated.status).toBe('Inactive');
  });

  it('rejects patient PII in hand hygiene observations and enforces Pharmacist pharmacy-area scoping', () => {
    expect(() =>
      assertZeroPatientPii('Observed with patient PAT-1042 in Room 1', 'Observation Notes')
    ).toThrow(/Privacy guard rejected/i);

    expect(() =>
      recordHandHygieneObservation({
        actor: doctorMain,
        branchId: 'branch-main',
        department: 'General OPD',
        areaOrLocation: 'OPD Room 1',
        observationDate: '2026-12-05',
        observationTime: '10:30',
        shift: 'Morning',
        observationCategory: 'Before Patient Contact',
        outcome: 'Non-Compliant',
        observationNotes: 'diagnosis: viral fever contact',
      })
    ).toThrow(/Privacy guard rejected/i);

    // Pharmacist cannot observe General OPD, only Pharmacy
    expect(() =>
      recordHandHygieneObservation({
        actor: pharmacistMain,
        branchId: 'branch-main',
        department: 'General OPD',
        areaOrLocation: 'OPD Room 2',
        observationDate: '2026-12-05',
        observationTime: '10:30',
        shift: 'Morning',
        observationCategory: 'Before Patient Contact',
        outcome: 'Compliant',
      })
    ).toThrow(/Permission denied/i);

    const pharmObs = recordHandHygieneObservation({
      actor: pharmacistMain,
      branchId: 'branch-main',
      department: 'Pharmacy',
      areaOrLocation: 'Dispensing Counter',
      observationDate: '2026-12-05',
      observationTime: '11:00',
      shift: 'Morning',
      observationCategory: 'PPE / Gloving Protocol',
      outcome: 'Non-Compliant',
      idempotencyKey: 'hh-pharm-1',
    });
    expect(pharmObs.observationCode).toMatch(/^HHOBS-/);
    expect(pharmObs.zeroPatientPiiNotice).toBe(true);

    // Idempotent retry returns same record
    const retry = recordHandHygieneObservation({
      actor: pharmacistMain,
      branchId: 'branch-main',
      department: 'Pharmacy',
      areaOrLocation: 'Dispensing Counter',
      observationDate: '2026-12-05',
      observationTime: '11:00',
      shift: 'Morning',
      observationCategory: 'PPE / Gloving Protocol',
      outcome: 'Non-Compliant',
      idempotencyKey: 'hh-pharm-1',
      existingObservations: [pharmObs],
    });
    expect(retry.id).toBe(pharmObs.id);

    // Doctor/Admin adds supervisory guidance; Pharmacist cannot
    expect(() =>
      addHandHygieneCorrectiveGuidance({
        actor: pharmacistMain,
        observation: pharmObs,
        correctiveGuidance: 'Use hand rub before handling blister packs.',
      })
    ).toThrow(/Permission denied/i);

    const guided = addHandHygieneCorrectiveGuidance({
      actor: doctorMain,
      observation: pharmObs,
      correctiveGuidance: 'Re-briefed shift staff on gloving and rub protocol.',
    });
    expect(guided.correctiveGuidance).toContain('gloving');
  });

  it('handles cleaning schedules, duplicate task guard, completion/delayed/missed flagging, and Admin-only verification lock', () => {
    // Accountant cannot be assigned cleaning tasks
    expect(() =>
      createCleaningSchedule({
        actor: adminMain,
        branchId: 'branch-main',
        department: 'General OPD',
        areaType: 'Consultation Room',
        areaOrEquipmentName: 'OPD Room 1',
        cleaningCategory: 'Routine Surface Cleaning',
        frequency: 'Daily',
        assignedStaff: staffAccMain,
        nextDueDate: '2026-12-05',
        instructions: 'Wipe high-touch desk and chair surfaces with disinfectant.',
      })
    ).toThrow(/Accountant role cannot be assigned/i);

    // Custom frequency requires integer 1..365
    expect(() =>
      createCleaningSchedule({
        actor: adminMain,
        branchId: 'branch-main',
        department: 'General OPD',
        areaType: 'Consultation Room',
        areaOrEquipmentName: 'OPD Room 1',
        cleaningCategory: 'Routine Surface Cleaning',
        frequency: 'Custom',
        customIntervalDays: 0,
        assignedStaff: staffRecMain,
        nextDueDate: '2026-12-05',
        instructions: 'Wipe surfaces.',
      })
    ).toThrow(/positive integer interval/i);

    const schedule = createCleaningSchedule({
      actor: adminMain,
      branchId: 'branch-main',
      department: 'Front Desk',
      areaType: 'Waiting Area',
      areaOrEquipmentName: 'OPD Waiting Seating & Check-In Counter',
      cleaningCategory: 'High-Touch Point Sanitization',
      frequency: 'Daily',
      assignedStaff: staffRecMain,
      nextDueDate: '2026-12-05',
      instructions: 'Sanitize armrests, door handles, and reception counter glass.',
    });

    const task = generateCleaningTaskFromSchedule({
      actor: adminMain,
      schedule,
      dueDate: '2026-12-05',
    });
    expect(task.taskCode).toMatch(/^CLTSK-/);
    expect(isCleaningTaskOverdue(task, '2026-12-06')).toBe(true);

    // Duplicate task for same schedule + date rejected
    expect(() =>
      generateCleaningTaskFromSchedule({
        actor: adminMain,
        schedule,
        dueDate: '2026-12-05',
        existingTasks: [task],
      })
    ).toThrow(/already exists/i);

    // Flagging missed requires valid reason >= 5 chars
    expect(() =>
      flagCleaningTaskMissedOrIncomplete({
        actor: receptionistMain,
        task,
        status: 'Missed',
        reason: 'no',
      })
    ).toThrow(/minimum 5 characters/i);

    // Assigned receptionist completes after due date -> marked Delayed
    const completedLate = completeCleaningTask({
      actor: receptionistMain,
      task,
      completionDate: '2026-12-06',
      completionNotes: 'Completed deep sanitization prior to morning opening.',
    });
    expect(completedLate.status).toBe('Delayed');

    // Doctor cannot verify cleaning task (Admin only)
    expect(() => verifyCleaningTask({ actor: doctorMain, task: completedLate })).toThrow(
      /only authorized Admin/i
    );

    const verified = verifyCleaningTask({
      actor: adminMain,
      task: completedLate,
      verificationNotes: 'Spot-checked waiting zone surfaces.',
    });
    expect(verified.verified).toBe(true);
    expect(verified.immutableVerifiedSnapshot).toBe(true);

    // Locked after verification
    expect(() => completeCleaningTask({ actor: adminMain, task: verified })).toThrow(
      /verified and immutable/i
    );
  });

  it('integrates equipment disinfection with Phase 59 assets & Phase 60 maintenance requests without auto-certifying sterility', () => {
    // Rejects retired asset
    expect(() =>
      recordEquipmentDisinfection({
        actor: doctorMain,
        asset: retiredAssetMain,
        disinfectionMethod: 'Autoclave Cycle (Internal Log)',
        activityDate: '2026-12-06',
        activityTime: '09:00',
        conditionObserved: 'Normal',
      })
    ).toThrow(/Retired asset/i);

    // Rejects cross-branch doctor
    expect(() =>
      recordEquipmentDisinfection({
        actor: doctorWest,
        asset: autoclaveAssetMain,
        disinfectionMethod: 'Autoclave Cycle (Internal Log)',
        activityDate: '2026-12-06',
        activityTime: '09:00',
        conditionObserved: 'Normal',
      })
    ).toThrow(/Branch isolation denied/i);

    // Defect triggers Phase 60 MaintenanceRequestRecord automatically
    const defectRes = recordEquipmentDisinfection({
      actor: doctorMain,
      asset: autoclaveAssetMain,
      disinfectionMethod: 'Autoclave Cycle (Internal Log)',
      activityDate: '2026-12-06',
      activityTime: '09:15',
      conditionObserved: 'Defect / Contamination Concern',
      defectNotes: 'Door gasket pressure drop noted during cycle warmup.',
      disinfectionSupplyCostPaise: 25000,
    });
    expect(defectRes.disinfectionRecord.automaticallyCertifiedSafe).toBe(false);
    expect(defectRes.disinfectionRecord.sterilityClaimDisclaimer).toBe(DEFAULT_STERILITY_DISCLAIMER);
    expect(defectRes.maintenanceRequest).toBeDefined();
    expect(defectRes.maintenanceRequest?.assetId).toBe(autoclaveAssetMain.id);
    expect(defectRes.disinfectionRecord.linkedMaintenanceRequestId).toBe(
      defectRes.maintenanceRequest?.id
    );

    // Cannot verify defective disinfection log
    expect(() =>
      verifyEquipmentDisinfection({
        actor: adminMain,
        record: defectRes.disinfectionRecord,
      })
    ).toThrow(/defect\/contamination concern/i);

    // Normal cycle by Pharmacist on Pharmacy Vaccine Fridge succeeds & stays non-auto-certified even after Admin verification
    const pharmCycle = recordEquipmentDisinfection({
      actor: pharmacistMain,
      asset: pharmacyFridgeMain,
      disinfectionMethod: 'Manufacturer-Recommended Wipe',
      activityDate: '2026-12-06',
      activityTime: '10:00',
      conditionObserved: 'Normal',
    });
    const verifiedCycle = verifyEquipmentDisinfection({
      actor: adminMain,
      record: pharmCycle.disinfectionRecord,
    });
    expect(verifiedCycle.verified).toBe(true);
    expect(verifiedCycle.automaticallyCertifiedSafe).toBe(false);
  });

  it('enforces IPC incident reporting roles, restricted summary isolation, status transitions, and zero AI diagnosis', () => {
    // Receptionist allowed for facility/environmental spill
    const recInc = reportIpcIncident({
      actor: receptionistMain,
      branchId: 'branch-main',
      department: 'Waiting Area',
      roomOrArea: 'Reception Desk',
      category: 'Environmental Hygiene Breach',
      severity: 'Low',
      incidentDate: '2026-12-06',
      incidentTime: '10:00',
      title: 'Delayed mop-up of entryway liquid spill',
      description: 'Rainwater and tracked mud near clinic front door needed immediate sanitization.',
      immediateAction: 'Placed wet floor cone and called facility attendant.',
    });
    expect(recInc.incidentCode).toMatch(/^ICINC-/);
    expect(recInc.noAiDiagnosisNotice).toBe(true);

    // Receptionist blocked from clinical sharps/sterilization breach or adding restricted notes
    expect(() =>
      reportIpcIncident({
        actor: receptionistMain,
        branchId: 'branch-main',
        department: 'Procedure Room',
        roomOrArea: 'Procedure Room 1',
        category: 'Sterilization / Disinfection Breach',
        severity: 'High',
        incidentDate: '2026-12-06',
        incidentTime: '11:00',
        title: 'Autoclave tape failure',
        description: 'Indicator tape unchanged.',
        immediateAction: 'Quarantined tray.',
      })
    ).toThrow(/Permission denied/i);

    const docInc = reportIpcIncident({
      actor: doctorMain,
      branchId: 'branch-main',
      department: 'Procedure Room',
      roomOrArea: 'Procedure Bay 1',
      category: 'Needle-Stick / Sharps Exposure',
      severity: 'High',
      incidentDate: '2026-12-06',
      incidentTime: '12:00',
      title: 'Recapping needle exposure during tray clearance',
      description: 'Staff member experienced glove nick while clearing procedure tray.',
      immediateAction: 'Washed area thoroughly and logged occupational exposure protocol.',
      restrictedSensitiveSummary: 'Confidential occupational health follow-up initiated in staff clinic.',
      ipcExpensePaise: 50000,
    });

    // Restricted sensitive notes stripped for Receptionist/Pharmacist/Accountant, preserved for Doctor/Admin
    expect(sanitizeIpcIncidentForViewer(docInc, 'Doctor').restrictedSensitiveSummary).toBeDefined();
    expect(
      sanitizeIpcIncidentForViewer(docInc, 'Receptionist').restrictedSensitiveSummary
    ).toBeUndefined();
    expect(
      sanitizeIpcIncidentForViewer(docInc, 'Accountant').restrictedSensitiveSummary
    ).toBeUndefined();

    // Doctor can transition to Resolved, but only Admin can Close
    const resolved = transitionIpcIncidentStatus({
      actor: doctorMain,
      incident: docInc,
      newStatus: 'Resolved',
      reviewer: staffDocMain,
      resolutionNotes: 'Completed tray safety re-briefing and installed wall sharps holder.',
    });
    expect(resolved.status).toBe('Resolved');

    expect(() =>
      transitionIpcIncidentStatus({
        actor: doctorMain,
        incident: resolved,
        newStatus: 'Closed',
      })
    ).toThrow(/only authorized Admin/i);

    const closed = transitionIpcIncidentStatus({
      actor: adminMain,
      incident: resolved,
      newStatus: 'Closed',
    });
    expect(closed.status).toBe('Closed');
  });

  it('validates private storage keys, corrective action lifecycle, staff training refreshers, and audit verification snapshots', () => {
    // Reject public URLs and path traversal in evidence keys
    expect(() => validateIpcStorageKeys(['https://example.com/public.png'])).toThrow(/Insecure attachment/i);
    expect(() => validateIpcStorageKeys(['ipc-docs/../../secret'])).toThrow(/Invalid private document storage key/i);
    expect(validateIpcStorageKeys(['ipc-docs/audit-main-01.pdf'])).toEqual([
      'ipc-docs/audit-main-01.pdf',
    ]);

    const audit = createIpcAudit({
      actor: adminMain,
      branchId: 'branch-main',
      department: 'General OPD',
      title: 'Monthly OPD Infection Prevention Audit',
      auditMode: 'Scheduled',
      scheduledDate: '2026-12-07',
      auditor: staffDocMain,
      checklistItems: [
        { id: 'c1', category: 'Hand Hygiene', label: 'Hand rub stocked', required: true },
        { id: 'c2', category: 'Waste Segregation', label: 'BMW bins lined', required: true },
      ],
    });
    expect(audit.auditCode).toMatch(/^ICAUD-/);
    expect(audit.nonCertifyingScoreNotice).toBe(true);

    // Pending required item cannot be submitted
    expect(() =>
      submitIpcAuditFindings({
        actor: doctorMain,
        audit,
        checklistItems: audit.checklistItems,
        observations: 'Checked OPD rooms.',
        findingsSummary: 'Pending item test.',
      })
    ).toThrow(/must be evaluated/i);

    const submitted = submitIpcAuditFindings({
      actor: doctorMain,
      audit,
      checklistItems: [
        { ...audit.checklistItems[0], result: 'Pass' },
        { ...audit.checklistItems[1], result: 'Fail', observation: 'Sharps bin lid loose' },
      ],
      observations: 'OPD rooms inspected; one sharps bin lid needed replacement.',
      findingsSummary: '1 of 2 checks failed (Waste Segregation).',
      evidenceStorageKeys: ['ipc-docs/audit-dec07.pdf'],
      auditExpensePaise: 30000,
    });
    expect(computeAuditChecklistScore(submitted).passRatePct).toBe(50);

    // Doctor cannot verify/lock audit snapshot; Admin can
    expect(() => verifyIpcAuditSnapshot({ actor: doctorMain, audit: submitted })).toThrow(
      /only authorized Admin/i
    );
    const verifiedAudit = verifyIpcAuditSnapshot({ actor: adminMain, audit: submitted });
    expect(verifiedAudit.immutableSnapshot).toBe(true);
    expect(() =>
      cancelIpcAudit({ actor: adminMain, audit: verifiedAudit, reason: 'Try cancel after verify' })
    ).toThrow(/Cannot cancel audit/i);

    // Corrective Action assigned to Receptionist, updated by Receptionist, Verified by Admin
    const cap = createIpcCorrectiveAction({
      actor: doctorMain,
      branchId: 'branch-main',
      department: 'General OPD',
      sourceType: 'Audit',
      sourceId: verifiedAudit.id,
      sourceCode: verifiedAudit.auditCode,
      title: 'Replace loose sharps bin lid in OPD bay',
      description: 'Install new wall-mounted locking lid bin.',
      priority: 'High',
      assignedTo: staffRecMain,
      targetDate: '2026-12-10',
      actionExpensePaise: 40000,
    });
    const capDone = updateIpcCorrectiveActionStatus({
      actor: receptionistMain,
      action: cap,
      newStatus: 'Completed',
      notes: 'Replaced locking bin unit and tested closure.',
      evidenceStorageKeys: ['ipc-docs/bin-fix.jpg'],
    });
    expect(() =>
      updateIpcCorrectiveActionStatus({
        actor: doctorMain,
        action: capDone,
        newStatus: 'Verified',
      })
    ).toThrow(/only authorized Admin/i);
    const capVerified = updateIpcCorrectiveActionStatus({
      actor: adminMain,
      action: capDone,
      newStatus: 'Verified',
      notes: 'Verified physically.',
    });
    expect(capVerified.immutableClosed).toBe(true);

    // Staff IPC training refresher & acknowledgement rules
    const training = recordStaffIpcTraining({
      actor: adminMain,
      branchId: 'branch-main',
      staffMember: staffRecMain,
      topicTitle: 'Spill Kit & Front Desk Hygiene Briefing',
      trainingCategory: 'Spill & Exposure Response',
      sessionDate: '2026-06-01',
      refresherCycleDays: 180,
      trainerName: 'Infection Control Lead',
      deliveryMode: 'In-Person Session',
      completed: true,
      trainingExpensePaise: 15000,
    });
    expect(training.nextRefresherDueDate).toBe('2026-11-28');
    expect(isTrainingRefresherDueOrOverdue(training, '2026-12-07')).toBe(true);

    // Doctor cannot acknowledge Receptionist's training record; Receptionist self-acknowledges
    expect(() => acknowledgeStaffIpcTraining({ actor: doctorMain, record: training })).toThrow(
      /cannot acknowledge another staff/i
    );
    const acked = acknowledgeStaffIpcTraining({ actor: receptionistMain, record: training });
    expect(acked.acknowledgedByStaff).toBe(true);

    // Accountant has read-only expense visibility, inactive actor blocked
    expect(canRoleViewIpcExpenses(accountantMain.role)).toBe(true);
    expect(canRoleViewIpcExpenses(receptionistMain.role)).toBe(false);
    expect(() =>
      createIpcPolicy({
        actor: inactiveActor,
        branchId: 'branch-main',
        title: 'Blocked',
        category: 'Hand Hygiene',
        instructions: 'Blocked inactive account.',
        effectiveDate: '2026-12-01',
        reviewDate: '2027-01-01',
      })
    ).toThrow(/only active clinic staff/i);

    // Dashboard metrics sum integer paise cleanly & contain zero PII
    const metrics = computeInfectionControlDashboardMetrics({
      branchScope: 'branch-main',
      branches,
      handHygieneObservations: [],
      cleaningTasks: [],
      equipmentDisinfections: [],
      incidents: [],
      correctiveActions: [capVerified],
      trainingRecords: [acked],
      audits: [verifiedAudit],
      referenceDate: '2026-12-07',
    });
    expect(metrics.totalIpcExpensePaise).toBe(30000 + 40000 + 15000);
    expect(metrics.verifiedCorrectiveActionsCount).toBe(1);
    expect(metrics.overdueRefresherTrainingCount).toBe(1);
    expect(metrics.branchTrends[0].auditPassRatePct).toBe(50);
  });
});
