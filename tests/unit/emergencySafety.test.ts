import { describe, it, expect } from 'vitest';
import {
  EmergencyActorContext,
  DEFAULT_INFORMATIONAL_DISCLAIMER,
  upsertBranchEmergencyProfile,
  registerEmergencyEquipment,
  computeEffectiveEquipmentStatus,
  flagEquipmentDeficiencyWithMaintenance,
  markEquipmentMaintenanceCompletedPendingVerification,
  verifyEmergencyEquipmentSafe,
  createFireSafetyInspection,
  startFireSafetyInspection,
  submitFireSafetyInspectionFindings,
  verifyAndPassFireSafetyInspection,
  cancelFireSafetyInspection,
  checkDuplicateEmergencyIncident,
  reportEmergencyIncident,
  transitionEmergencyIncident,
  scheduleEmergencyDrill,
  completeEmergencyDrill,
  recordStaffSafetyTraining,
  acknowledgeStaffSafetyTraining,
  createCorrectiveAction,
  updateCorrectiveActionStatus,
  computeEmergencySafetyDashboardMetrics,
  canRoleViewSafetyExpenses,
  validateSecureSafetyAttachmentKeys,
  assertNoUnnecessaryPatientPii,
} from '../../src/lib/emergencySafety';
import {
  ClinicAssetRecord,
  ClinicBranch,
  EmergencyDrillRecord,
  EmergencyEquipmentRecord,
  EmergencyIncidentRecord,
  FireSafetyInspectionRecord,
  MaintenanceRequestRecord,
  SafetyCorrectiveActionRecord,
  StaffSafetyTrainingRecord,
} from '../../src/types/clinic';

// Fictional test actors only (zero patient PII)
const adminMain: EmergencyActorContext = {
  uid: 'uid-admin-test',
  name: 'Test Admin',
  role: 'Admin',
  status: 'active',
  branchId: 'branch-main',
};

const doctorMain: EmergencyActorContext = {
  uid: 'uid-doc-main',
  name: 'Dr. Test Main',
  role: 'Doctor',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const doctorNorth: EmergencyActorContext = {
  uid: 'uid-doc-north',
  name: 'Dr. Test North',
  role: 'Doctor',
  status: 'active',
  branchId: 'branch-north',
  branchIds: ['branch-north'],
};

const receptionistMain: EmergencyActorContext = {
  uid: 'uid-rec-main',
  name: 'Test Receptionist',
  role: 'Receptionist',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const pharmacistMain: EmergencyActorContext = {
  uid: 'uid-pharm-main',
  name: 'Test Pharmacist',
  role: 'Pharmacist',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const accountantMain: EmergencyActorContext = {
  uid: 'uid-acc-main',
  name: 'Test Accountant',
  role: 'Accountant',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const inactiveActor: EmergencyActorContext = {
  uid: 'uid-suspended',
  name: 'Suspended Account',
  role: 'Doctor',
  status: 'suspended',
  branchId: 'branch-main',
};

const mainBranch: Pick<ClinicBranch, 'id' | 'name'> = {
  id: 'branch-main',
  name: 'Main Clinic Campus',
};

const sampleAssetMain: ClinicAssetRecord = {
  id: 'asset_ext_01',
  assetCode: 'AST-2026-0001',
  name: 'ABC Dry Powder Extinguisher 6kg',
  category: 'Emergency & Resuscitation',
  manufacturer: 'SafeGuard Fire Systems',
  model: 'SG-ABC-6KG',
  serialNumber: 'EXT-HAL-009',
  branchId: 'branch-main',
  department: 'OPD Corridor',
  purchaseDate: '2026-01-10',
  purchaseCostPaise: 450000,
  warrantyStartDate: '2026-01-10',
  warrantyEndDate: '2028-01-09',
  operationalStatus: 'Active',
  requiresCalibration: false,
  createdAt: '2026-01-10T08:00:00.000Z',
  updatedAt: '2026-01-10T08:00:00.000Z',
};

describe('Phase 62 — Clinic Fire Safety, Emergency Preparedness & Incident Management', () => {
  // 1. Role and branch authorization + Emergency preparedness profile
  it('1. enforces role-based access, branch isolation, and informational-only preparedness configuration', () => {
    const profile = upsertBranchEmergencyProfile({
      actor: adminMain,
      branch: mainBranch,
      emergencyContacts: [
        {
          id: 'ec-1',
          roleTitle: 'Branch Fire Safety Officer',
          name: 'Test Safety Lead',
          phone: '+91-90000-11101',
          escalationLevel: 1,
          isPrimary: true,
        },
        {
          id: 'ec-2',
          roleTitle: 'Clinic Operations Escalation',
          name: 'Test Operations Head',
          phone: '+91-90000-11102',
          escalationLevel: 2,
          isPrimary: false,
        },
      ],
      escalationNotes: 'Escalate Level 2 within 5 minutes if corridor hazard persists.',
      procedures: [
        {
          id: 'proc-1',
          title: 'OPD Fire Alarm & Assembly SOP',
          category: 'Fire / Smoke',
          steps: [
            'Alert floor staff verbally and pull manual call point if trained.',
            'Guide staff and clinic occupants calmly toward Exit B.',
            'Account for personnel at East Courtyard Assembly Point.',
          ],
          active: true,
          lastUpdatedAt: '2026-06-01T08:00:00.000Z',
        },
      ],
      assemblyPoints: [
        {
          id: 'ap-1',
          name: 'East Courtyard Assembly Point',
          locationDescription: 'Open parking apron 25m east of OPD main exit.',
          capacityEstimate: 60,
          signageVerified: true,
        },
      ],
      evacuationRoutes: [
        {
          id: 'er-1',
          zoneOrDepartment: 'OPD Ground Floor',
          exitName: 'Exit B (East Courtyard Door)',
          routeDescription: 'Exit consultation wing left down main ramp.',
          assemblyPointId: 'ap-1',
          unobstructed: true,
        },
      ],
      emergencyExits: [
        {
          id: 'ex-1',
          label: 'Exit B — East Ramp',
          floorOrWing: 'Ground Floor East',
          locationDescription: 'Double push-bar door beside Reception.',
          emergencyLightingPresent: true,
          accessibleRoute: true,
        },
      ],
      existingProfiles: [],
      nowIso: '2026-06-01T08:00:00.000Z',
    });

    expect(profile.profileCode).toBe('EPP-2026-0001');
    expect(profile.informationalOnlyNotice).toBe(true);
    expect(profile.internalComplianceDisclaimer).toBe(DEFAULT_INFORMATIONAL_DISCLAIMER);

    // Non-admin blocked from editing emergency preparedness profile
    expect(() =>
      upsertBranchEmergencyProfile({
        actor: doctorMain,
        branch: mainBranch,
        emergencyContacts: profile.emergencyContacts,
        procedures: profile.procedures,
        assemblyPoints: profile.assemblyPoints,
        evacuationRoutes: profile.evacuationRoutes,
        emergencyExits: profile.emergencyExits,
      })
    ).toThrow(/Permission denied/i);

    // Inactive actor blocked
    expect(() =>
      registerEmergencyEquipment({
        actor: inactiveActor,
        branchId: 'branch-main',
        department: 'OPD',
        location: 'Hall',
        name: 'Test Kit',
        equipmentType: 'First-Aid Kit',
        nextInspectionDate: '2026-07-01',
        inspectionIntervalDays: 30,
      })
    ).toThrow(/active clinic staff/i);

    // Accountant has view/expense permission only, blocked from operational mutations
    expect(canRoleViewSafetyExpenses('Accountant')).toBe(true);
    expect(canRoleViewSafetyExpenses('Doctor')).toBe(false);

    // Cross-branch staff denied inspection conduct
    const mainInspection = createFireSafetyInspection({
      actor: adminMain,
      branchId: 'branch-main',
      department: 'OPD',
      title: 'Monthly Fire Exit Check',
      inspectionMode: 'Scheduled',
      scheduledDate: '2026-06-10',
      checklistItems: [{ label: 'Exits unobstructed', required: true }],
      responsibleStaffUid: doctorMain.uid,
      responsibleStaffName: doctorMain.name,
      responsibleStaffRole: doctorMain.role,
    });
    expect(() =>
      startFireSafetyInspection({
        actor: doctorNorth,
        inspection: mainInspection,
      })
    ).toThrow(/Branch isolation denied/i);
  });

  // 2. Inspection scheduling, ad-hoc creation, findings submission & Admin-only verification
  it('2. creates scheduled and ad-hoc inspections, blocks auto-pass on findings, and enforces Admin-only verification', () => {
    const scheduled = createFireSafetyInspection({
      actor: adminMain,
      branchId: 'branch-main',
      department: 'OPD Wing',
      title: 'Monthly Fire Extinguisher & Exit Audit',
      inspectionMode: 'Scheduled',
      scheduledDate: '2026-06-05',
      checklistItems: [
        { label: 'Extinguisher pressure gauge within green zone', required: true },
        { label: 'Emergency exit signage illuminated', required: true },
      ],
      responsibleStaffUid: doctorMain.uid,
      responsibleStaffName: doctorMain.name,
      responsibleStaffRole: doctorMain.role,
      existingInspections: [],
      idempotencyKey: 'idem-fsin-1',
      nowIso: '2026-06-01T09:00:00.000Z',
    });

    expect(scheduled.inspectionCode).toBe('FSIN-2026-0001');
    expect(scheduled.status).toBe('Scheduled');
    expect(scheduled.verifiedPassed).toBe(false);

    // Idempotent retry returns same record
    const retry = createFireSafetyInspection({
      actor: adminMain,
      branchId: 'branch-main',
      department: 'OPD Wing',
      title: 'Monthly Fire Extinguisher & Exit Audit',
      inspectionMode: 'Scheduled',
      scheduledDate: '2026-06-05',
      checklistItems: [{ label: 'Extinguisher pressure gauge within green zone', required: true }],
      responsibleStaffUid: doctorMain.uid,
      responsibleStaffName: doctorMain.name,
      responsibleStaffRole: doctorMain.role,
      existingInspections: [scheduled],
      idempotencyKey: 'idem-fsin-1',
    });
    expect(retry.id).toBe(scheduled.id);

    // Ad-hoc starts directly in In Progress
    const adHoc = createFireSafetyInspection({
      actor: adminMain,
      branchId: 'branch-main',
      department: 'Pharmacy',
      title: 'Ad-Hoc Electrical Panel Check',
      inspectionMode: 'Ad-Hoc',
      scheduledDate: '2026-06-05',
      checklistItems: [{ label: 'Panel clearance >= 1m maintained', required: true }],
      responsibleStaffUid: adminMain.uid,
      responsibleStaffName: adminMain.name,
      responsibleStaffRole: adminMain.role,
      existingInspections: [scheduled],
      nowIso: '2026-06-05T10:00:00.000Z',
    });
    expect(adHoc.status).toBe('In Progress');

    // Assigned doctor starts & submits passing checklist findings -> verifiedPassed remains FALSE
    const started = startFireSafetyInspection({
      actor: doctorMain,
      inspection: scheduled,
      nowIso: '2026-06-05T11:00:00.000Z',
    });
    expect(started.status).toBe('In Progress');

    const submitted = submitFireSafetyInspectionFindings({
      actor: doctorMain,
      inspection: started,
      checklistItems: started.checklistItems.map((c) => ({ ...c, result: 'Pass' })),
      observations: 'All OPD corridor extinguishers and exit signs checked.',
      outcome: 'Awaiting Verification',
      nowIso: '2026-06-05T11:30:00.000Z',
    });
    expect(submitted.status).toBe('Completed');
    expect(submitted.verifiedPassed).toBe(false);
    expect(submitted.immutableSnapshot).toBe(false);

    // Doctor cannot verify/pass inspection
    expect(() =>
      verifyAndPassFireSafetyInspection({
        actor: doctorMain,
        inspection: submitted,
      })
    ).toThrow(/Permission denied/i);

    // Admin verifies and marks immutable
    const { verifiedInspection } = verifyAndPassFireSafetyInspection({
      actor: adminMain,
      inspection: submitted,
      verificationNotes: 'Reviewed signed inspection checklist during safety huddle.',
      nowIso: '2026-06-05T12:00:00.000Z',
    });
    expect(verifiedInspection.verifiedPassed).toBe(true);
    expect(verifiedInspection.immutableSnapshot).toBe(true);
    expect(verifiedInspection.internalOperationalOnlyNotice).toBe(true);
  });

  // 3. Fire safety equipment status & Phase 59/60 maintenance integration
  it('3. integrates equipment with Phase 59 assets and Phase 60 maintenance without auto-certifying safe', () => {
    const eq: EmergencyEquipmentRecord = registerEmergencyEquipment({
      actor: adminMain,
      branchId: 'branch-main',
      department: 'OPD Corridor',
      location: 'Ground Floor Hall A',
      name: 'Hall A ABC Extinguisher 6kg',
      equipmentType: 'Fire Extinguisher',
      serialNumber: 'EXT-HAL-009',
      capacityOrSpec: '6kg ABC Stored Pressure',
      linkedAsset: sampleAssetMain,
      lastInspectionDate: '2026-05-01',
      nextInspectionDate: '2026-06-20',
      inspectionIntervalDays: 30,
      existingEquipment: [],
      nowIso: '2026-06-01T08:00:00.000Z',
    });

    expect(eq.equipmentCode).toBe('FSEQ-2026-0001');
    expect(eq.linkedAssetId).toBe(sampleAssetMain.id);
    expect(computeEffectiveEquipmentStatus(eq, '2026-06-01')).toBe('Operational');
    expect(computeEffectiveEquipmentStatus(eq, '2026-06-15')).toBe('Inspection Due');
    expect(computeEffectiveEquipmentStatus(eq, '2026-06-25')).toBe('Overdue');

    // Cross-branch asset link rejected
    expect(() =>
      registerEmergencyEquipment({
        actor: adminMain,
        branchId: 'branch-main',
        department: 'OPD',
        location: 'Hall B',
        name: 'Wrong Asset Branch',
        equipmentType: 'Emergency Lighting',
        linkedAsset: { ...sampleAssetMain, branchId: 'branch-north' },
        nextInspectionDate: '2026-07-01',
        inspectionIntervalDays: 30,
      })
    ).toThrow(/belongs to branch/i);

    // Flagging deficiency creates a Phase 60 MaintenanceRequestRecord and marks verifiedSafeAfterMaintenance = false
    const { updatedEquipment, maintenanceRequest }: {
      updatedEquipment: EmergencyEquipmentRecord;
      maintenanceRequest: MaintenanceRequestRecord;
    } = flagEquipmentDeficiencyWithMaintenance({
      actor: doctorMain,
      equipment: eq,
      deficiencyDescription: 'Pressure gauge needle resting below green operating band.',
      priority: 'High',
      linkedAsset: sampleAssetMain,
      existingMaintenanceRequests: [],
      nowIso: '2026-06-05T10:00:00.000Z',
    });

    expect(maintenanceRequest.category).toBe('Safety & Security');
    expect(maintenanceRequest.assetId).toBe(sampleAssetMain.id);
    expect(updatedEquipment.status).toBe('Maintenance Requested');
    expect(updatedEquipment.maintenanceStatus).toBe('Maintenance Required');
    expect(updatedEquipment.verifiedSafeAfterMaintenance).toBe(false);
    expect(updatedEquipment.activeMaintenanceRequestId).toBe(maintenanceRequest.id);

    // Completing maintenance transitions equipment to Pending Verification — NEVER automatically safe
    const pendingVerify = markEquipmentMaintenanceCompletedPendingVerification({
      actor: receptionistMain,
      equipment: updatedEquipment,
      maintenanceNote: 'Extinguisher cylinder refilled by service vendor.',
      nowIso: '2026-06-06T15:00:00.000Z',
    });
    expect(pendingVerify.maintenanceStatus).toBe('Pending Verification');
    expect(pendingVerify.status).toBe('Inspection Due');
    expect(pendingVerify.verifiedSafeAfterMaintenance).toBe(false);
    expect(computeEffectiveEquipmentStatus(pendingVerify, '2026-06-06')).toBe('Inspection Due');

    // Non-admin cannot verify equipment safe
    expect(() =>
      verifyEmergencyEquipmentSafe({
        actor: doctorMain,
        equipment: pendingVerify,
      })
    ).toThrow(/Permission denied/i);

    // Admin verifies equipment safe and clears pending maintenance reference
    const restored = verifyEmergencyEquipmentSafe({
      actor: adminMain,
      equipment: pendingVerify,
      verificationNotes: 'Seal, pin, and gauge pressure verified in person.',
      nowIso: '2026-06-06T16:30:00.000Z',
    });
    expect(restored.status).toBe('Operational');
    expect(restored.maintenanceStatus).toBe('Normal');
    expect(restored.verifiedSafeAfterMaintenance).toBe(true);
    expect(restored.activeMaintenanceRequestId).toBeUndefined();
  });

  // 4. Incident lifecycle, escalation, Pharmacist scope & Zero-PII guard
  it('4. enforces incident lifecycle, Pharmacist pharmacy scope, Admin closure, and zero-PII privacy guard', () => {
    // Reject unnecessary patient PII in safety records
    expect(() =>
      assertNoUnnecessaryPatientPii('Patient PAT-10025 tripped near exit', 'Incident title')
    ).toThrow(/Privacy guard/i);
    expect(() =>
      reportEmergencyIncident({
        actor: doctorMain,
        branchId: 'branch-main',
        department: 'OPD',
        roomOrLocation: 'Waiting Bay',
        category: 'Facility Hazard',
        incidentDate: '2026-06-07',
        incidentTime: '09:30',
        severity: 'Medium',
        title: 'Water leak near waiting area',
        description: 'Diagnosis: fracture risk for Patient name: Test Person.',
        immediateResponse: 'Placed caution cones and called housekeeping.',
      })
    ).toThrow(/Privacy guard/i);

    // Reject public URLs in attachment keys
    expect(() =>
      validateSecureSafetyAttachmentKeys(['https://public.example.com/photo.jpg'])
    ).toThrow(/Public or inline document URLs are not permitted/i);

    // Pharmacist blocked from non-pharmacy incidents, allowed on pharmacy/cold-chain incidents
    expect(() =>
      reportEmergencyIncident({
        actor: pharmacistMain,
        branchId: 'branch-main',
        department: 'OPD Room 3',
        roomOrLocation: 'Examination Bay',
        category: 'Power / Utility Failure',
        incidentDate: '2026-06-07',
        incidentTime: '10:00',
        severity: 'Medium',
        title: 'Ceiling light flickering',
        description: 'Main corridor LED fixture flickering intermittently.',
        immediateResponse: 'Switched circuit off and alerted facilities.',
      })
    ).toThrow(/Role scope denied/i);

    const pharmaIncident = reportEmergencyIncident({
      actor: pharmacistMain,
      branchId: 'branch-main',
      department: 'Pharmacy',
      roomOrLocation: 'Cold Chain Dispensary Store',
      category: 'Power / Utility Failure',
      incidentDate: '2026-06-07',
      incidentTime: '10:15',
      severity: 'High',
      title: 'Pharmacy cold-chain UPS alarm triggered',
      description: 'Backup power unit indicated overload during mains voltage dip.',
      immediateResponse: 'Switched cold-chain fridge to emergency generator circuit.',
      attachmentStorageKeys: ['private/safety-docs/ups-panel-2026-06-07.jpg'],
      safetyCostPaise: 45000,
      existingIncidents: [],
      nowIso: '2026-06-07T10:15:00.000Z',
    });
    expect(pharmaIncident.incidentCode).toBe('EINC-2026-0001');
    expect(pharmaIncident.status).toBe('Reported');
    expect(pharmaIncident.informationalNoAutoDispatchNotice).toBe(true);

    // Accountant blocked from reporting incidents
    expect(() =>
      reportEmergencyIncident({
        actor: accountantMain,
        branchId: 'branch-main',
        department: 'Accounts',
        roomOrLocation: 'Billing Desk',
        category: 'Facility Hazard',
        incidentDate: '2026-06-07',
        incidentTime: '11:00',
        severity: 'Low',
        title: 'Loose floor mat',
        description: 'Mat edge curling near desk.',
        immediateResponse: 'Removed mat temporarily.',
      })
    ).toThrow(/Permission denied/i);

    // Escalate and transition: Reported -> Response Active -> Resolved -> Closed (Admin-only)
    const active = transitionEmergencyIncident({
      actor: doctorMain,
      incident: pharmaIncident,
      nextStatus: 'Response Active',
      escalationLevel: 2,
      escalationContactNotifiedName: 'Test Operations Head',
      responseActionTaken: 'Verified generator load balance across dispensary.',
      nowIso: '2026-06-07T10:25:00.000Z',
    });
    expect(active.status).toBe('Response Active');
    expect(active.escalationLevel).toBe(2);
    expect(active.acknowledgedAt).toBe('2026-06-07T10:25:00.000Z');

    // Doctor cannot mark Resolved or Closed (Admin lifecycle control)
    expect(() =>
      transitionEmergencyIncident({
        actor: doctorMain,
        incident: active,
        nextStatus: 'Resolved',
        resolutionNotes: 'Attempted doctor resolution.',
      })
    ).toThrow(/Permission denied/i);

    const resolved = transitionEmergencyIncident({
      actor: adminMain,
      incident: active,
      nextStatus: 'Resolved',
      resolutionNotes: 'Electrical vendor stabilized voltage regulator and cleared UPS fault.',
      safetyCostPaise: 125000,
      nowIso: '2026-06-07T12:15:00.000Z',
    });
    expect(resolved.status).toBe('Resolved');

    const closed = transitionEmergencyIncident({
      actor: adminMain,
      incident: resolved,
      nextStatus: 'Closed',
      nowIso: '2026-06-07T14:00:00.000Z',
    });
    expect(closed.status).toBe('Closed');
    expect(closed.closedByUid).toBe(adminMain.uid);
  });

  // 5. Duplicate incident prevention & idempotency
  it('5. prevents duplicate open incident reports and handles idempotent retries safely', () => {
    const first = reportEmergencyIncident({
      actor: receptionistMain,
      branchId: 'branch-main',
      department: 'OPD',
      roomOrLocation: 'Waiting Hall West',
      category: 'Fire / Smoke',
      incidentDate: '2026-06-08',
      incidentTime: '14:10',
      severity: 'Critical',
      title: 'Electrical burning smell near AC duct',
      description: 'Staff noticed mild smoke odor coming from west waiting AC grille.',
      immediateResponse: 'Turned off west AC breaker and cleared waiting bay.',
      existingIncidents: [],
      idempotencyKey: 'idem-inc-west-01',
      nowIso: '2026-06-08T14:10:00.000Z',
    });
    expect(first.escalationLevel).toBe(2); // Critical severity auto-sets Level 2

    // Idempotent retry succeeds cleanly without duplicating
    const retry = reportEmergencyIncident({
      actor: receptionistMain,
      branchId: 'branch-main',
      department: 'OPD',
      roomOrLocation: 'Waiting Hall West',
      category: 'Fire / Smoke',
      incidentDate: '2026-06-08',
      incidentTime: '14:10',
      severity: 'Critical',
      title: 'Electrical burning smell near AC duct',
      description: 'Staff noticed mild smoke odor coming from west waiting AC grille.',
      immediateResponse: 'Turned off west AC breaker and cleared waiting bay.',
      existingIncidents: [first],
      idempotencyKey: 'idem-inc-west-01',
    });
    expect(retry.id).toBe(first.id);

    // Duplicate helper detects open match
    const dupCheck = checkDuplicateEmergencyIncident({
      existingIncidents: [first],
      branchId: 'branch-main',
      department: 'OPD',
      roomOrLocation: 'Waiting Hall West',
      category: 'Fire / Smoke',
      incidentDate: '2026-06-08',
      title: 'AC vent smoke smell',
    });
    expect(dupCheck.isDuplicate).toBe(true);

    // Without matching idempotencyKey, duplicate open incident is blocked
    expect(() =>
      reportEmergencyIncident({
        actor: doctorMain,
        branchId: 'branch-main',
        department: 'OPD',
        roomOrLocation: 'Waiting Hall West',
        category: 'Fire / Smoke',
        incidentDate: '2026-06-08',
        incidentTime: '14:12',
        severity: 'High',
        title: 'Duplicate report of same AC duct smell',
        description: 'Second report for same room and category.',
        immediateResponse: 'Breaker already switched off.',
        existingIncidents: [first],
      })
    ).toThrow(/Duplicate incident prevented/i);
  });

  // 6. Emergency drill scheduling, completion & repeat historical comparison
  it('6. schedules and completes emergency drills with historical evacuation duration comparison', () => {
    const baselineScheduled = scheduleEmergencyDrill({
      actor: adminMain,
      branchId: 'branch-main',
      department: 'All Clinic Floors',
      drillType: 'Fire Evacuation',
      scenarioTitle: 'Q1 Ground & First Floor Evacuation Drill',
      scenarioDescription: 'Simulated corridor smoke alarm during afternoon lull.',
      scheduledDate: '2026-03-15',
      scheduledTime: '16:30',
      leadCoordinatorUid: adminMain.uid,
      leadCoordinatorName: adminMain.name,
      participatingStaffUids: [adminMain.uid, doctorMain.uid, receptionistMain.uid],
      participatingStaffNames: [adminMain.name, doctorMain.name, receptionistMain.name],
      assemblyPointUsed: 'East Courtyard Assembly Point',
      existingDrills: [],
      nowIso: '2026-03-10T09:00:00.000Z',
    });
    const baselineCompleted: EmergencyDrillRecord = completeEmergencyDrill({
      actor: adminMain,
      drill: baselineScheduled,
      evacuationDurationMinutes: 6,
      observations: 'Receptionist escorted corridor staff promptly; stairwell bottleneck noted.',
      findingsSummary: 'Full muster achieved at East Courtyard in 6 minutes.',
      improvementNotes: 'Keep stairwell landing clear of supply trolleys.',
      nowIso: '2026-03-15T16:40:00.000Z',
    });
    expect(baselineCompleted.drillCode).toBe('EDRL-2026-0001');
    expect(baselineCompleted.internalTrainingOnlyNotice).toBe(true);

    // Non-admin cannot schedule drills
    expect(() =>
      scheduleEmergencyDrill({
        actor: doctorMain,
        branchId: 'branch-main',
        department: 'OPD',
        drillType: 'Fire Evacuation',
        scenarioTitle: 'Unauthorized drill',
        scenarioDescription: 'Should be blocked for Doctor.',
        scheduledDate: '2026-06-20',
        scheduledTime: '16:00',
        leadCoordinatorUid: doctorMain.uid,
        leadCoordinatorName: doctorMain.name,
        participatingStaffUids: [doctorMain.uid],
        participatingStaffNames: [doctorMain.name],
      })
    ).toThrow(/Permission denied/i);

    // Repeat drill linked to baseline computes time improvement delta
    const repeatScheduled = scheduleEmergencyDrill({
      actor: adminMain,
      branchId: 'branch-main',
      department: 'All Clinic Floors',
      drillType: 'Fire Evacuation',
      scenarioTitle: 'Q2 Follow-Up Evacuation Drill',
      scenarioDescription: 'Repeat evacuation drill verifying cleared stairwell landing.',
      scheduledDate: '2026-06-15',
      scheduledTime: '16:30',
      leadCoordinatorUid: adminMain.uid,
      leadCoordinatorName: adminMain.name,
      participatingStaffUids: [adminMain.uid, doctorMain.uid, receptionistMain.uid, pharmacistMain.uid],
      participatingStaffNames: [
        adminMain.name,
        doctorMain.name,
        receptionistMain.name,
        pharmacistMain.name,
      ],
      assemblyPointUsed: 'East Courtyard Assembly Point',
      previousDrill: baselineCompleted,
      existingDrills: [baselineCompleted],
      nowIso: '2026-06-05T09:00:00.000Z',
    });
    const repeatCompleted = completeEmergencyDrill({
      actor: adminMain,
      drill: repeatScheduled,
      evacuationDurationMinutes: 4,
      observations: 'Stairwell clear; all four participating team members reached courtyard.',
      findingsSummary: 'Full muster achieved in 4 minutes.',
      previousDrill: baselineCompleted,
      nowIso: '2026-06-15T16:38:00.000Z',
    });
    expect(repeatCompleted.previousDrillCode).toBe('EDRL-2026-0001');
    expect(repeatCompleted.comparisonNotes).toContain('2 min faster than EDRL-2026-0001');
  });

  // 7. Staff training records and self-acknowledgement
  it('7. records staff safety training and restricts acknowledgement to assigned staff or Admin', () => {
    const training: StaffSafetyTrainingRecord = recordStaffSafetyTraining({
      actor: adminMain,
      branchId: 'branch-main',
      staffUid: doctorMain.uid,
      staffName: doctorMain.name,
      staffRole: doctorMain.role,
      department: 'OPD',
      topicTitle: 'PASS Extinguisher Operation & Assembly Briefing',
      trainingCategory: 'Fire Safety & Extinguisher Use',
      sessionDate: '2026-06-06',
      trainerName: 'Test Safety Lead',
      deliveryMode: 'Practical Drill',
      completed: true,
      safetyExpensePaise: 30000,
      existingRecords: [],
      nowIso: '2026-06-06T11:00:00.000Z',
    });
    expect(training.trainingCode).toBe('ESTRN-2026-0001');
    expect(training.acknowledgedByStaff).toBe(false);
    expect(training.internalTrainingOnlyNotice).toBe(true);

    // Another non-admin staff member cannot acknowledge Doctor's training
    expect(() =>
      acknowledgeStaffSafetyTraining({
        actor: receptionistMain,
        record: training,
      })
    ).toThrow(/Permission denied/i);

    // Assigned Doctor self-acknowledges
    const acknowledged = acknowledgeStaffSafetyTraining({
      actor: doctorMain,
      record: training,
      nowIso: '2026-06-06T12:00:00.000Z',
    });
    expect(acknowledged.acknowledgedByStaff).toBe(true);
    expect(acknowledged.acknowledgedAt).toBe('2026-06-06T12:00:00.000Z');
  });

  // 8. Corrective action creation, progress updates, and Admin-only verification
  it('8. manages corrective action lifecycle from assignment through progress to Admin-only verification', () => {
    const action: SafetyCorrectiveActionRecord = createCorrectiveAction({
      actor: adminMain,
      branchId: 'branch-main',
      department: 'OPD Corridor',
      sourceType: 'Inspection',
      sourceId: 'fsin_branch-main_fsin-2026-0002',
      sourceCode: 'FSIN-2026-0002',
      title: 'Replace faded Exit B directional sign',
      description: 'Photoluminescent exit sign at OPD junction requires replacement.',
      priority: 'High',
      assignedToUid: receptionistMain.uid,
      assignedToName: receptionistMain.name,
      assignedToRole: receptionistMain.role,
      targetDate: '2026-06-12',
      existingActions: [],
      nowIso: '2026-06-05T13:00:00.000Z',
    });
    expect(action.actionCode).toBe('SCAP-2026-0001');
    expect(action.status).toBe('Pending');

    // Unassigned doctor cannot update receptionist's corrective action
    expect(() =>
      updateCorrectiveActionStatus({
        actor: doctorMain,
        action,
        nextStatus: 'In Progress',
        progressNotes: 'Unauthorized update',
      })
    ).toThrow(/Permission denied/i);

    // Assigned receptionist moves to In Progress and then Completed
    const inProgress = updateCorrectiveActionStatus({
      actor: receptionistMain,
      action,
      nextStatus: 'In Progress',
      progressNotes: 'Ordered replacement photoluminescent plaque.',
      nowIso: '2026-06-06T10:00:00.000Z',
    });
    const completed = updateCorrectiveActionStatus({
      actor: receptionistMain,
      action: inProgress,
      nextStatus: 'Completed',
      completionSummary: 'Mounted new Exit B directional sign above corridor doorway.',
      evidenceStorageKeys: ['private/safety-docs/exit-b-sign-2026-06-08.jpg'],
      nowIso: '2026-06-08T15:00:00.000Z',
    });
    expect(completed.status).toBe('Completed');

    // Assigned receptionist cannot self-verify closure
    expect(() =>
      updateCorrectiveActionStatus({
        actor: receptionistMain,
        action: completed,
        nextStatus: 'Verified',
      })
    ).toThrow(/Permission denied/i);

    // Admin verifies & seals corrective action
    const verified = updateCorrectiveActionStatus({
      actor: adminMain,
      action: completed,
      nextStatus: 'Verified',
      verificationNotes: 'Inspected installed sign illumination at dusk.',
      nowIso: '2026-06-09T18:30:00.000Z',
    });
    expect(verified.status).toBe('Verified');
    expect(verified.immutableClosed).toBe(true);
  });

  // 9. Audit trail & immutability enforcement
  it('9. preserves audit history and blocks mutations on finalized inspections, closed incidents, and verified actions', () => {
    const ins = createFireSafetyInspection({
      actor: adminMain,
      branchId: 'branch-main',
      department: 'Laboratory',
      title: 'Lab Alarm & Blanket Audit',
      inspectionMode: 'Ad-Hoc',
      scheduledDate: '2026-06-09',
      checklistItems: [{ label: 'Fire blanket accessible', required: true }],
      responsibleStaffUid: adminMain.uid,
      responsibleStaffName: adminMain.name,
      responsibleStaffRole: adminMain.role,
    });
    const failed: FireSafetyInspectionRecord = submitFireSafetyInspectionFindings({
      actor: adminMain,
      inspection: ins,
      checklistItems: [{ ...ins.checklistItems[0], result: 'Fail' }],
      deficienciesSummary: 'Fire blanket bracket loose on wall mount.',
      outcome: 'Failed',
    });
    expect(failed.status).toBe('Failed');
    expect(failed.immutableSnapshot).toBe(true);

    // Failed and Cancelled inspections cannot be mutated or cancelled again
    expect(() =>
      submitFireSafetyInspectionFindings({
        actor: adminMain,
        inspection: failed,
        checklistItems: [{ ...ins.checklistItems[0], result: 'Pass' }],
        outcome: 'Awaiting Verification',
      })
    ).toThrow(/immutable/i);

    const cancelled = cancelFireSafetyInspection({
      actor: adminMain,
      inspection: createFireSafetyInspection({
        actor: adminMain,
        branchId: 'branch-main',
        department: 'OPD',
        title: 'Scheduled Walkthrough #2',
        inspectionMode: 'Scheduled',
        scheduledDate: '2026-06-14',
        checklistItems: [{ label: 'Check corridor exits', required: true }],
        responsibleStaffUid: adminMain.uid,
        responsibleStaffName: adminMain.name,
        responsibleStaffRole: adminMain.role,
        existingInspections: [failed],
      }),
      reason: 'Rescheduled due to branch wing renovation.',
    });
    expect(cancelled.immutableSnapshot).toBe(true);
    expect(() =>
      startFireSafetyInspection({ actor: adminMain, inspection: cancelled })
    ).toThrow(/immutable/i);

    // Closed incident immutability
    const inc = reportEmergencyIncident({
      actor: adminMain,
      branchId: 'branch-main',
      department: 'OPD',
      roomOrLocation: 'Corridor 2',
      category: 'Facility Hazard',
      incidentDate: '2026-06-09',
      incidentTime: '08:00',
      severity: 'Low',
      title: 'Blocked corridor signage',
      description: 'Delivery carton placed briefly under exit sign.',
      immediateResponse: 'Moved carton to storeroom immediately.',
    });
    const incRes = transitionEmergencyIncident({
      actor: adminMain,
      incident: transitionEmergencyIncident({
        actor: adminMain,
        incident: inc,
        nextStatus: 'Response Active',
      }),
      nextStatus: 'Resolved',
      resolutionNotes: 'Corridor completely cleared and briefed store staff.',
    });
    const incClosed = transitionEmergencyIncident({
      actor: adminMain,
      incident: incRes,
      nextStatus: 'Closed',
    });
    expect(incClosed.history.map((h) => h.status)).toEqual([
      'Reported',
      'Response Active',
      'Resolved',
      'Closed',
    ]);
    expect(() =>
      transitionEmergencyIncident({
        actor: adminMain,
        incident: incClosed,
        nextStatus: 'Response Active',
      })
    ).toThrow(/immutable/i);

    // Verified corrective action immutability
    const cap = updateCorrectiveActionStatus({
      actor: adminMain,
      action: updateCorrectiveActionStatus({
        actor: adminMain,
        action: createCorrectiveAction({
          actor: adminMain,
          branchId: 'branch-main',
          department: 'Laboratory',
          sourceType: 'Inspection',
          sourceId: failed.id,
          sourceCode: failed.inspectionCode,
          title: 'Re-anchor fire blanket bracket',
          description: 'Install heavy-duty wall anchors for lab blanket box.',
          priority: 'High',
          assignedToUid: adminMain.uid,
          assignedToName: adminMain.name,
          assignedToRole: adminMain.role,
          targetDate: '2026-06-11',
        }),
        nextStatus: 'Completed',
        completionSummary: 'Wall anchors installed and pull-tested.',
      }),
      nextStatus: 'Verified',
    });
    expect(() =>
      updateCorrectiveActionStatus({
        actor: adminMain,
        action: cap,
        nextStatus: 'In Progress',
      })
    ).toThrow(/immutable/i);
  });

  // 10. Zero-PII branch-filtered dashboard metrics aggregation
  it('10. aggregates accurate branch-scoped zero-PII dashboard metrics and integer paise safety expenses', () => {
    const eqMainOverdue = registerEmergencyEquipment({
      actor: adminMain,
      branchId: 'branch-main',
      department: 'OPD',
      location: 'Hall A',
      name: 'Main Extinguisher 1',
      equipmentType: 'Fire Extinguisher',
      nextInspectionDate: '2026-06-01', // overdue relative to 2026-06-10
      inspectionIntervalDays: 30,
      nowIso: '2026-05-01T09:00:00.000Z',
    });
    const eqNorthOk = registerEmergencyEquipment({
      actor: adminMain,
      branchId: 'branch-north',
      department: 'OPD',
      location: 'North Hall',
      name: 'North Extinguisher 1',
      equipmentType: 'Fire Extinguisher',
      nextInspectionDate: '2026-07-15',
      inspectionIntervalDays: 30,
      nowIso: '2026-06-01T09:00:00.000Z',
    });

    const insOverdue = createFireSafetyInspection({
      actor: adminMain,
      branchId: 'branch-main',
      department: 'OPD',
      title: 'Overdue OPD Audit',
      inspectionMode: 'Scheduled',
      scheduledDate: '2026-06-04',
      checklistItems: [{ label: 'Check alarms', required: true }],
      responsibleStaffUid: doctorMain.uid,
      responsibleStaffName: doctorMain.name,
      responsibleStaffRole: doctorMain.role,
      nowIso: '2026-06-01T09:00:00.000Z',
    });

    const incMain = transitionEmergencyIncident({
      actor: adminMain,
      incident: transitionEmergencyIncident({
        actor: doctorMain,
        incident: reportEmergencyIncident({
          actor: receptionistMain,
          branchId: 'branch-main',
          department: 'OPD',
          roomOrLocation: 'Utility Room',
          category: 'Power / Utility Failure',
          incidentDate: '2026-06-09',
          incidentTime: '09:00',
          severity: 'High',
          title: 'Sub-panel breaker trip',
          description: 'Lighting breaker tripped during peak load.',
          immediateResponse: 'Switched essential lights to inverter backup.',
          safetyCostPaise: 50000,
          nowIso: '2026-06-09T09:00:00.000Z',
        }),
        nextStatus: 'Response Active',
        nowIso: '2026-06-09T09:10:00.000Z', // 10 min ack
      }),
      nextStatus: 'Resolved',
      resolutionNotes: 'Replaced faulty MCB and verified load.',
      nowIso: '2026-06-09T10:00:00.000Z', // 60 min resolution
    });

    const incNorth: EmergencyIncidentRecord = reportEmergencyIncident({
      actor: doctorNorth,
      branchId: 'branch-north',
      department: 'OPD',
      roomOrLocation: 'North Waiting',
      category: 'Facility Hazard',
      incidentDate: '2026-06-09',
      incidentTime: '11:00',
      severity: 'Low',
      title: 'North exit door hinge squeak',
      description: 'Minor hinge friction on North emergency exit.',
      immediateResponse: 'Logged for adjustment.',
      safetyCostPaise: 999999, // Must NOT leak into branch-main metrics
      nowIso: '2026-06-09T11:00:00.000Z',
    });

    const trMain = acknowledgeStaffSafetyTraining({
      actor: doctorMain,
      record: recordStaffSafetyTraining({
        actor: adminMain,
        branchId: 'branch-main',
        staffUid: doctorMain.uid,
        staffName: doctorMain.name,
        staffRole: doctorMain.role,
        department: 'OPD',
        topicTitle: 'Fire Safety Briefing',
        trainingCategory: 'Fire Safety & Extinguisher Use',
        sessionDate: '2026-06-05',
        trainerName: 'Safety Officer',
        deliveryMode: 'In-Person Briefing',
        safetyExpensePaise: 25000,
      }),
    });

    const capMain = createCorrectiveAction({
      actor: adminMain,
      branchId: 'branch-main',
      department: 'OPD',
      sourceType: 'Equipment',
      sourceId: eqMainOverdue.id,
      sourceCode: eqMainOverdue.equipmentCode,
      title: 'Complete overdue extinguisher inspection',
      description: 'Inspect and service overdue OPD extinguisher.',
      priority: 'High',
      assignedToUid: adminMain.uid,
      assignedToName: adminMain.name,
      assignedToRole: adminMain.role,
      targetDate: '2026-06-08', // overdue relative to 2026-06-10
    });

    const metricsMain = computeEmergencySafetyDashboardMetrics({
      branchId: 'branch-main',
      inspections: [insOverdue],
      equipment: [eqMainOverdue, eqNorthOk],
      incidents: [incMain, incNorth],
      drills: [],
      trainingRecords: [trMain],
      correctiveActions: [capMain],
      todayDate: '2026-06-10',
    });

    expect(metricsMain.branchScope).toBe('branch-main');
    expect(metricsMain.overdueInspectionsCount).toBe(1);
    expect(metricsMain.equipmentTotalCount).toBe(1);
    expect(metricsMain.equipmentOverdueCount).toBe(1);
    expect(metricsMain.totalIncidentsCount).toBe(1);
    expect(metricsMain.openIncidentsCount).toBe(0); // incMain is Resolved, incNorth is excluded
    expect(metricsMain.pendingCorrectiveActionsCount).toBe(1);
    expect(metricsMain.overdueCorrectiveActionsCount).toBe(1);
    expect(metricsMain.trainingAcknowledgementRatePct).toBe(100);
    expect(metricsMain.averageIncidentAckMinutes).toBe(10);
    expect(metricsMain.averageIncidentResolutionMinutes).toBe(60);
    expect(metricsMain.totalSafetyExpensePaise).toBe(75000); // 50000 + 25000

    // Explicitly verify zero patient PII keys appear anywhere in metrics output
    const serialized = JSON.stringify(metricsMain);
    expect(serialized).not.toMatch(/patientId|patientName|diagnosis|prescription|aadhaar|mrn/i);
  });
});
