import { describe, expect, it } from 'vitest';
import {
  addInvestigationRcaRevision,
  assignSafetyIncidentInvestigator,
  buildSafetyMonitoringDashboard,
  canActorAccessSafetyIncidentModule,
  canResolveOrCloseIncident,
  closeSafetyCapaAction,
  createPatientSafetyIncident,
  createSafetyCapaAction,
  evaluateSafetyIncidentReminders,
  exportSanitizedSafetySummaryCsv,
  filterSafetyCapasForActor,
  filterSafetyIncidentsForActor,
  getEffectiveSafetyCapaStatus,
  isSafetyCapaOverdue,
  reviewSafetyIncidentRca,
  SAFETY_INCIDENT_CATEGORIES,
  SAFETY_INCIDENT_CULTURE_NOTICE,
  SAFETY_INVESTIGATION_BOUNDARY_NOTICE,
  SafetyIncidentActor,
  sanitizeSafetyIncidentForViewer,
  transitionSafetyIncidentStatus,
  updateSafetyCapaProgress,
  verifyOrRejectSafetyCapa,
} from '../../src/lib/patientSafetyIncidents';
import {
  buildSafetyIncidentManagementNotification,
  canUserViewNotification,
} from '../../src/lib/notifications';
import {
  ClinicBranch,
  Patient,
  PatientSafetyCapaRecord,
  PatientSafetyIncidentRecord,
  StaffMember,
} from '../../src/types/clinic';

const INITIAL_PATIENTS: Patient[] = [
  {
    id: 'pat-1',
    patientId: 'SC-2026-1001',
    name: 'Aarav Patel',
    phone: '9810000001',
    age: 42,
    gender: 'Male',
    bloodGroup: 'O+',
    registrationDate: '2026-01-10',
    lastVisit: '2026-12-01',
    allergies: ['Penicillin'],
    address: '12 Park Street',
    branchId: 'branch-main',
    status: 'Active',
    emergencyContact: { name: 'Pooja Patel', relationship: 'Spouse', phone: '9810000099' },
  },
];

const INITIAL_STAFF: StaffMember[] = [
  {
    id: 'user-admin',
    uid: 'user-admin',
    employeeId: 'EMP-000',
    name: 'Dr. Vikram Mehta',
    role: 'Admin',
    designation: 'Medical Director',
    department: 'Administration',
    email: 'admin@smartcare.test',
    branchId: 'branch-main',
    branchIds: ['branch-main', 'branch-west'],
    employmentStatus: 'Active',
    status: 'On Duty',
  },
  {
    id: 'user-01',
    uid: 'user-01',
    employeeId: 'EMP-001',
    name: 'Dr. Rajesh Sharma',
    role: 'Doctor',
    designation: 'Senior Physician',
    department: 'General Medicine',
    email: 'rajesh.sharma@smartcare.test',
    branchId: 'branch-main',
    employmentStatus: 'Active',
    status: 'On Duty',
  },
];

const INITIAL_PATIENT_SAFETY_INCIDENTS: PatientSafetyIncidentRecord[] = [
  {
    id: 'psi_seed_001',
    incidentReference: 'PNM-2026-0001',
    reportType: 'Near Miss',
    category: 'Medication and dispensing incidents',
    title: 'Look-alike strip spotted at dispensing counter',
    description: 'Barcode verification identified different strength carton before patient handoff.',
    occurredAt: '2026-12-08T10:15:00.000Z',
    branchId: 'branch-main',
    department: 'Pharmacy',
    immediateSafetyActions: 'Moved strips to separated color bins.',
    patientReferenceId: 'pat-1',
    patientReferenceCode: 'PAT-001',
    patientHarmOccurred: false,
    confidentialReport: true,
    reportedByUid: 'user-04',
    reporterName: 'Priya Nair',
    reporterRole: 'Pharmacist',
    assignedInvestigatorUid: 'user-01',
    assignedInvestigatorName: 'Dr. Rajesh Sharma',
    assignedInvestigatorRole: 'Doctor',
    investigationDueDate: '2026-12-15',
    status: 'Under Investigation',
    currentRcaRevisionNumber: 1,
    rcaReviewStatus: 'Pending Review',
    investigationRevisions: [
      {
        revisionNumber: 1,
        authoredByUid: 'user-01',
        authoredByName: 'Dr. Rajesh Sharma',
        authoredByRole: 'Doctor',
        authoredAt: '2026-12-09T11:00:00.000Z',
        investigationNotes: 'Initial bin inspection completed.',
        contributingFactors: ['Medication & Supply'],
        contributingFactorDetails: 'Adjacent packaging looked identical.',
        fiveWhys: [{ level: 1, prompt: 'Why mispicked?', finding: 'Similar carton design' }],
        processWorkflowAnalysis: 'Added tall-man lettering label.',
        equipmentEnvironmentFactors: 'Adequate lighting.',
        trainingCommunicationFactors: 'Briefed relief staff.',
        humanFactorConsiderations: 'Counter rush hour.',
        rootCauseFindings: 'Look-alike packaging stored in adjacent bins.',
        evidenceReferences: [],
      },
    ],
    linkedCapaIds: ['capa_seed_001'],
    supportingDocumentRefs: [],
    nonPunitiveCultureNotice: true,
    noAutomatedStaffScoringNotice: true,
    originalSubmission: {
      title: 'Look-alike strip spotted at dispensing counter',
      description: 'Barcode verification identified different strength carton before patient handoff.',
      occurredAt: '2026-12-08T10:15:00.000Z',
      category: 'Medication and dispensing incidents',
      immediateSafetyActions: 'Moved strips to separated color bins.',
    },
    auditHistory: [],
    createdAt: '2026-12-08T10:20:00.000Z',
    updatedAt: '2026-12-09T11:00:00.000Z',
    updatedByUid: 'user-01',
  },
  {
    id: 'psi_seed_002',
    incidentReference: 'PSI-2026-0002',
    reportType: 'Incident',
    category: 'Patient falls and physical safety incidents',
    title: 'Wet floor near west waiting bay',
    description: 'Housekeeping mopped floor without caution cone; staff placed cone immediately.',
    occurredAt: '2026-12-09T09:30:00.000Z',
    branchId: 'branch-west',
    department: 'Reception',
    immediateSafetyActions: 'Placed caution sign and dried walkway.',
    patientHarmOccurred: false,
    confidentialReport: false,
    reportedByUid: 'user-west-rec',
    reporterName: 'Kiran West',
    reporterRole: 'Receptionist',
    status: 'Submitted',
    currentRcaRevisionNumber: 0,
    investigationRevisions: [],
    linkedCapaIds: [],
    supportingDocumentRefs: [],
    nonPunitiveCultureNotice: true,
    noAutomatedStaffScoringNotice: true,
    originalSubmission: {
      title: 'Wet floor near west waiting bay',
      description: 'Housekeeping mopped floor without caution cone; staff placed cone immediately.',
      occurredAt: '2026-12-09T09:30:00.000Z',
      category: 'Patient falls and physical safety incidents',
      immediateSafetyActions: 'Placed caution sign and dried walkway.',
    },
    auditHistory: [],
    createdAt: '2026-12-09T09:35:00.000Z',
    updatedAt: '2026-12-09T09:35:00.000Z',
    updatedByUid: 'user-west-rec',
  },
];

const INITIAL_PATIENT_SAFETY_CAPAS: PatientSafetyCapaRecord[] = [
  {
    id: 'capa_seed_001',
    capaReference: 'CAPA-2026-0001',
    incidentId: 'psi_seed_001',
    incidentReference: 'PNM-2026-0001',
    incidentCategory: 'Medication and dispensing incidents',
    branchId: 'branch-main',
    department: 'Pharmacy',
    actionType: 'Corrective',
    priority: 'High',
    title: 'Add LASA color separation dividers',
    description: 'Separate look-alike medication packs into distinct shelf zones.',
    responsiblePersonUid: 'user-04',
    responsiblePersonName: 'Priya Nair',
    responsiblePersonRole: 'Pharmacist',
    dueDate: '2026-12-10',
    mandatoryForResolution: true,
    verificationMethod: 'Supervisor shelf check',
    completionEvidenceRefs: [],
    approvalStatus: 'Approved',
    status: 'Open',
    auditHistory: [],
    createdByUid: 'user-admin',
    createdByName: 'Dr. Vikram Mehta',
    createdAt: '2026-12-09T12:00:00.000Z',
    updatedAt: '2026-12-09T12:00:00.000Z',
  },
];

const MOCK_BRANCHES: ClinicBranch[] = [
  {
    id: 'branch-main',
    name: 'SmartCare Main Branch',
    code: 'MAIN',
    address: '100 Clinic Ave',
    phone: '011-0000001',
    email: 'main@smartcare.test',
    timezone: 'Asia/Kolkata',
    openingHours: '08:00',
    closingHours: '20:00',
    active: true,
    isDefault: true,
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'branch-west',
    name: 'SmartCare West Branch',
    code: 'WEST',
    address: '200 West Ave',
    phone: '011-0000002',
    email: 'west@smartcare.test',
    timezone: 'Asia/Kolkata',
    openingHours: '08:00',
    closingHours: '20:00',
    active: true,
    isDefault: false,
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

const ADMIN_ACTOR: SafetyIncidentActor = {
  uid: 'user-admin',
  name: 'Dr. Vikram Mehta',
  role: 'Admin',
  branchId: 'branch-main',
  branchIds: ['branch-main', 'branch-west'],
};

const DOCTOR_MAIN_ACTOR: SafetyIncidentActor = {
  uid: 'user-01',
  name: 'Dr. Rajesh Sharma',
  role: 'Doctor',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const PHARMACIST_MAIN_ACTOR: SafetyIncidentActor = {
  uid: 'user-04',
  name: 'Priya Nair',
  role: 'Pharmacist',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const RECEPTIONIST_MAIN_ACTOR: SafetyIncidentActor = {
  uid: 'user-03',
  name: 'Sunita Verma',
  role: 'Receptionist',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const RECEPTIONIST_WEST_ACTOR: SafetyIncidentActor = {
  uid: 'user-west-rec',
  name: 'Kiran West',
  role: 'Receptionist',
  branchId: 'branch-west',
  branchIds: ['branch-west'],
};

const ACCOUNTANT_ACTOR: SafetyIncidentActor = {
  uid: 'user-acc',
  name: 'Neha Finance',
  role: 'Accountant',
  branchId: 'branch-main',
  branchIds: ['branch-main', 'branch-west'],
};

const PATIENT_ACTOR: SafetyIncidentActor = {
  uid: 'pat-portal-01',
  name: 'Portal Patient',
  role: 'Receptionist',
  branchId: 'branch-main',
  isPatientSession: true,
};

const INACTIVE_STAFF_ACTOR: SafetyIncidentActor = {
  uid: 'user-inactive',
  name: 'Former Staff',
  role: 'Doctor',
  status: 'Inactive',
  branchId: 'branch-main',
};

describe('Phase 78 — Patient Safety, Medical Incident & Corrective Action Management', () => {
  it('1. Validates incident submission fields and preserves non-punitive safety notices', () => {
    expect(SAFETY_INCIDENT_CATEGORIES).toHaveLength(9);
    expect(SAFETY_INCIDENT_CULTURE_NOTICE.toLowerCase()).toContain('non-punitive');
    expect(SAFETY_INVESTIGATION_BOUNDARY_NOTICE.toLowerCase()).toContain('human-led');

    expect(() =>
      createPatientSafetyIncident({
        actor: DOCTOR_MAIN_ACTOR,
        existingIncidents: INITIAL_PATIENT_SAFETY_INCIDENTS,
        reportType: 'Incident',
        category: 'Medication and dispensing incidents',
        title: 'Hi',
        description: 'Detailed description exceeding ten chars.',
        occurredAt: '2026-12-10T11:30',
        branchId: 'branch-main',
        department: 'Pharmacy',
        immediateSafetyActions: 'Held dispatch.',
      })
    ).toThrow(/at least 3 characters/);

    expect(() =>
      createPatientSafetyIncident({
        actor: DOCTOR_MAIN_ACTOR,
        existingIncidents: INITIAL_PATIENT_SAFETY_INCIDENTS,
        reportType: 'Incident',
        category: 'Medication and dispensing incidents',
        title: 'Duplicate dispensing label',
        description: 'Short',
        occurredAt: '2026-12-10T11:30',
        branchId: 'branch-main',
        department: 'Pharmacy',
        immediateSafetyActions: 'Held dispatch.',
      })
    ).toThrow(/at least 10 characters/);

    expect(() =>
      createPatientSafetyIncident({
        actor: DOCTOR_MAIN_ACTOR,
        existingIncidents: INITIAL_PATIENT_SAFETY_INCIDENTS,
        reportType: 'Incident',
        category: 'Equipment and infrastructure incidents',
        title: 'Unsafe doc scheme check',
        description: 'Detected invalid URI link in supporting document input.',
        occurredAt: '2026-12-10T11:30',
        branchId: 'branch-main',
        department: 'Lab',
        immediateSafetyActions: 'Ignored link.',
        supportingDocumentRefs: ['javascript:alert(1)'],
      })
    ).toThrow(/Unsafe URI scheme/);
  });

  it('2. Distinguishes near misses from incidents and preserves immutable originalSubmission', () => {
    const nearMiss = createPatientSafetyIncident({
      actor: PHARMACIST_MAIN_ACTOR,
      existingIncidents: INITIAL_PATIENT_SAFETY_INCIDENTS,
      reportType: 'Near Miss',
      category: 'Medication and dispensing incidents',
      title: 'Look-alike strip caught before handoff',
      description: 'Barcode verification flagged wrong strength pack prior to patient counseling.',
      occurredAt: '2026-12-11T09:15',
      branchId: 'branch-main',
      department: 'Pharmacy',
      immediateSafetyActions: 'Separated look-alike packs onto distinct color trays.',
      patient: INITIAL_PATIENTS[0],
      patientHarmOccurred: true, // Must force false for Near Miss
      supportingDocumentRefs: ['PHARM-BARCODE-CHK-09'],
      confidentialReport: false,
      nowIso: '2026-12-11T09:20:00.000Z',
    });

    expect(nearMiss.incidentReference).toMatch(/^PNM-2026-\d{4}$/);
    expect(nearMiss.reportType).toBe('Near Miss');
    expect(nearMiss.patientHarmOccurred).toBe(false);
    expect(nearMiss.nonPunitiveCultureNotice).toBe(true);
    expect(nearMiss.noAutomatedStaffScoringNotice).toBe(true);
    expect(nearMiss.originalSubmission.title).toBe('Look-alike strip caught before handoff');
    expect(nearMiss.originalSubmission.description).toContain('Barcode verification flagged');

    // Perform investigator assignment and RCA — originalSubmission must stay completely unchanged
    const assigned = assignSafetyIncidentInvestigator({
      actor: ADMIN_ACTOR,
      incident: nearMiss,
      investigator: INITIAL_STAFF[1], // Dr. Rajesh Sharma
      dueDate: '2026-12-14',
      nowIso: '2026-12-11T10:00:00.000Z',
    });

    const withRca = addInvestigationRcaRevision({
      actor: DOCTOR_MAIN_ACTOR,
      incident: assigned,
      investigationNotes: 'Reviewed pharmacy shelving layout.',
      contributingFactors: ['Medication & Supply', 'Process & Workflow'],
      contributingFactorDetails: 'Adjacent bins shared similar carton colors.',
      fiveWhys: [
        { level: 1, prompt: 'Why did the mispick happen?', finding: 'Similar carton design' },
        { level: 2, prompt: 'Why were packs adjacent?', finding: 'Alphabetical bin rule' },
      ],
      processWorkflowAnalysis: 'Added mandatory double-barcode scan step.',
      equipmentEnvironmentFactors: 'Shelving contrast adequate.',
      trainingCommunicationFactors: 'Huddle briefing held.',
      humanFactorConsiderations: 'High-volume counter distraction minimized.',
      rootCauseFindings: 'Alphabetical bin adjacency increased look-alike selection hazard.',
      evidenceReferences: ['SHELF-AUDIT-01'],
      nowIso: '2026-12-11T11:00:00.000Z',
    });

    expect(withRca.originalSubmission).toEqual(nearMiss.originalSubmission);
    expect(withRca.status).toBe('Root Cause Analysis');
  });

  it('3. Enforces role permissions across Admin, Doctor, Pharmacist, Receptionist, Accountant, Patient, Inactive', () => {
    expect(canActorAccessSafetyIncidentModule(ADMIN_ACTOR)).toBe(true);
    expect(canActorAccessSafetyIncidentModule(DOCTOR_MAIN_ACTOR)).toBe(true);
    expect(canActorAccessSafetyIncidentModule(PHARMACIST_MAIN_ACTOR)).toBe(true);
    expect(canActorAccessSafetyIncidentModule(RECEPTIONIST_MAIN_ACTOR)).toBe(true);
    expect(canActorAccessSafetyIncidentModule(ACCOUNTANT_ACTOR)).toBe(false);
    expect(canActorAccessSafetyIncidentModule(PATIENT_ACTOR)).toBe(false);
    expect(canActorAccessSafetyIncidentModule(INACTIVE_STAFF_ACTOR)).toBe(false);

    // Accountant & Patient get zero incidents and zero CAPAs
    expect(filterSafetyIncidentsForActor(INITIAL_PATIENT_SAFETY_INCIDENTS, ACCOUNTANT_ACTOR)).toEqual([]);
    expect(filterSafetyIncidentsForActor(INITIAL_PATIENT_SAFETY_INCIDENTS, PATIENT_ACTOR)).toEqual([]);
    expect(
      filterSafetyCapasForActor(INITIAL_PATIENT_SAFETY_CAPAS, INITIAL_PATIENT_SAFETY_INCIDENTS, ACCOUNTANT_ACTOR)
    ).toEqual([]);

    // Receptionist can submit operational incidents, CANNOT attach patient reference or manage investigations
    const recInc = createPatientSafetyIncident({
      actor: RECEPTIONIST_MAIN_ACTOR,
      existingIncidents: INITIAL_PATIENT_SAFETY_INCIDENTS,
      reportType: 'Incident',
      category: 'Patient falls and physical safety incidents',
      title: 'Loose mat edge near waiting entrance',
      description: 'Entrance floor mat curled at corner causing trip hazard; no patient fell.',
      occurredAt: '2026-12-11T08:45',
      branchId: 'branch-main',
      department: 'Reception',
      immediateSafetyActions: 'Removed mat and placed warning cone.',
      patient: INITIAL_PATIENTS[0], // Must be stripped for Receptionist
    });
    expect(recInc.patientReferenceId).toBeUndefined();
    expect(recInc.patientReferenceCode).toBeUndefined();

    expect(() =>
      assignSafetyIncidentInvestigator({
        actor: RECEPTIONIST_MAIN_ACTOR,
        incident: recInc,
        investigator: INITIAL_STAFF[1],
      })
    ).toThrow(/Admin or Doctor/);

    // Receptionist viewing visible operational incident gets redacted clinical/patient/investigation data
    const projectedForRec = sanitizeSafetyIncidentForViewer(INITIAL_PATIENT_SAFETY_INCIDENTS[0], RECEPTIONIST_MAIN_ACTOR);
    expect(projectedForRec).toBeNull(); // Medication incident is not in Receptionist operational categories
  });

  it('4. Enforces strict branch isolation boundaries across branch-main and branch-west', () => {
    const mainVisible = filterSafetyIncidentsForActor(INITIAL_PATIENT_SAFETY_INCIDENTS, DOCTOR_MAIN_ACTOR);
    expect(mainVisible.every((i) => i.branchId === 'branch-main')).toBe(true);
    expect(mainVisible.some((i) => i.branchId === 'branch-west')).toBe(false);

    const westVisible = filterSafetyIncidentsForActor(INITIAL_PATIENT_SAFETY_INCIDENTS, RECEPTIONIST_WEST_ACTOR);
    expect(westVisible.every((i) => i.branchId === 'branch-west')).toBe(true);

    // Doctor on branch-main cannot submit or investigate incident on branch-west
    expect(() =>
      createPatientSafetyIncident({
        actor: DOCTOR_MAIN_ACTOR,
        existingIncidents: INITIAL_PATIENT_SAFETY_INCIDENTS,
        reportType: 'Incident',
        category: 'Clinical documentation incidents',
        title: 'Cross-branch unauthorized submit attempt',
        description: 'Attempt to log incident for another clinic branch.',
        occurredAt: '2026-12-11T10:00',
        branchId: 'branch-west',
        department: 'OPD',
        immediateSafetyActions: 'None.',
      })
    ).toThrow(/not authorized/);
  });

  it('5. Masks confidential reporter identity from unauthorized viewers while preserving visibility for Admin, Doctor, and self-reporter', () => {
    const confNearMiss = createPatientSafetyIncident({
      actor: PHARMACIST_MAIN_ACTOR,
      existingIncidents: INITIAL_PATIENT_SAFETY_INCIDENTS,
      reportType: 'Near Miss',
      category: 'Equipment and infrastructure incidents',
      title: 'Cold-chain fridge alarm intermittent glitch',
      description: 'Door sensor intermittently stayed silent when door left slightly ajar.',
      occurredAt: '2026-12-11T12:00',
      branchId: 'branch-main',
      department: 'Pharmacy',
      immediateSafetyActions: 'Verified digital probe temperature at 4.1C and tagged door.',
      confidentialReport: true,
    });

    // Assign a non-Admin/Doctor peer or examine projection behavior
    const peerPharmacist: SafetyIncidentActor = {
      uid: 'user-pharm-2',
      name: 'Other Pharmacist',
      role: 'Pharmacist',
      branchId: 'branch-main',
    };

    // Unauthorized peer cannot inspect a confidential equipment incident at all
    expect(sanitizeSafetyIncidentForViewer(confNearMiss, peerPharmacist)).toBeNull();

    // Even if assigned as investigator, non-Admin/Doctor still sees masked confidential reporter identity
    const assignedPeer = assignSafetyIncidentInvestigator({
      actor: ADMIN_ACTOR,
      incident: confNearMiss,
      investigator: {
        id: 'user-pharm-2',
        uid: 'user-pharm-2',
        name: 'Other Pharmacist',
        role: 'Pharmacist',
        branchId: 'branch-main',
        employmentStatus: 'Active',
        status: 'On Duty',
      },
    });
    const peerProjection = sanitizeSafetyIncidentForViewer(assignedPeer, peerPharmacist);
    expect(peerProjection).not.toBeNull();
    expect(peerProjection!.reporterName).toBe('Confidential Reporter');
    expect(peerProjection!.reportedByUid).toBeUndefined();
    expect(peerProjection!.confidentialMasked).toBe(true);

    // Self-reporter, Doctor, and Admin DO see reporter identity
    const selfProjection = sanitizeSafetyIncidentForViewer(assignedPeer, PHARMACIST_MAIN_ACTOR);
    const doctorProjection = sanitizeSafetyIncidentForViewer(assignedPeer, DOCTOR_MAIN_ACTOR);
    expect(selfProjection!.reporterName).toBe('Priya Nair');
    expect(doctorProjection!.reporterName).toBe('Priya Nair');
  });

  it('6. Preserves versioned RCA investigation revisions and tracks human review decisions', () => {
    const inc = INITIAL_PATIENT_SAFETY_INCIDENTS[0];
    const rev2 = addInvestigationRcaRevision({
      actor: PHARMACIST_MAIN_ACTOR,
      incident: inc,
      investigationNotes: 'Follow-up double-check audit on LASA bins.',
      contributingFactors: ['Training & Communication', 'Information & Documentation'],
      contributingFactorDetails: 'New relief pharmacist orientation missed tall-man lettering briefing.',
      fiveWhys: [
        { level: 1, prompt: 'Why #1', finding: 'Similar container fonts' },
        { level: 2, prompt: 'Why #2', finding: 'Missing relief orientation checklist item' },
      ],
      processWorkflowAnalysis: 'Added mandatory orientation sign-off.',
      equipmentEnvironmentFactors: 'Shelf labels updated.',
      trainingCommunicationFactors: 'SOP circulated to relief staff.',
      humanFactorConsiderations: 'Visual contrast labels added.',
      rootCauseFindings: 'Relief pharmacist onboarding did not cover LASA shelf signage.',
      nowIso: '2026-12-11T13:00:00.000Z',
    });

    expect(rev2.investigationRevisions).toHaveLength(inc.investigationRevisions.length + 1);
    expect(rev2.investigationRevisions[0].rootCauseFindings).toBe(
      inc.investigationRevisions[0].rootCauseFindings
    );
    expect(rev2.currentRcaRevisionNumber).toBe(2);
    expect(rev2.rcaReviewStatus).toBe('Pending Review');

    const revRequested = reviewSafetyIncidentRca({
      actor: DOCTOR_MAIN_ACTOR,
      incident: rev2,
      decision: 'Revision Requested',
      reviewNotes: 'Please add evidence ref for onboarding checklist.',
    });
    expect(revRequested.rcaReviewStatus).toBe('Revision Requested');
    expect(revRequested.status).toBe('Under Investigation');

    const accepted = reviewSafetyIncidentRca({
      actor: ADMIN_ACTOR,
      incident: rev2,
      decision: 'Accepted',
      reviewNotes: 'Verified onboarding revision evidence.',
    });
    expect(accepted.rcaReviewStatus).toBe('Accepted');
    expect(accepted.status).toBe('Corrective Action Required');
  });

  it('7. Enforces CAPA lifecycle, dynamic Overdue evaluation, mandatory resolution gate, and Closed immutability', () => {
    const incident = createPatientSafetyIncident({
      actor: DOCTOR_MAIN_ACTOR,
      existingIncidents: INITIAL_PATIENT_SAFETY_INCIDENTS,
      reportType: 'Incident',
      category: 'Laboratory and diagnostic incidents',
      title: 'Sample barcode printer misalignment',
      description: 'Thermal printer misaligned edge barcode on two specimen tubes prior to dispatch.',
      occurredAt: '2026-12-01T09:00',
      branchId: 'branch-main',
      department: 'Laboratory',
      immediateSafetyActions: 'Re-printed labels manually and verified specimen integrity.',
    });

    const { capa, updatedIncident } = createSafetyCapaAction({
      actor: ADMIN_ACTOR,
      incident,
      existingCapas: INITIAL_PATIENT_SAFETY_CAPAS,
      actionType: 'Corrective',
      title: 'Calibrate thermal printer & add test print step',
      description: 'Recalibrate label roll guide and require morning test label verification.',
      responsibleStaff: INITIAL_STAFF[1], // user-01 Doctor
      dueDate: '2026-12-05',
      priority: 'High',
      verificationMethod: '7-day daily test label log review',
      mandatoryForResolution: true,
      nowIso: '2026-12-01T10:00:00.000Z',
    });

    expect(capa.status).toBe('Open');
    expect(updatedIncident.linkedCapaIds).toContain(capa.id);
    expect(updatedIncident.status).toBe('Corrective Action Required');

    // Overdue evaluation check when reference date > dueDate
    expect(isSafetyCapaOverdue(capa, '2026-12-11')).toBe(true);
    expect(getEffectiveSafetyCapaStatus(capa, '2026-12-11')).toBe('Overdue');

    // Mandatory CAPA blocks incident Resolved / Closed transition!
    const gateBefore = canResolveOrCloseIncident(updatedIncident, [capa]);
    expect(gateBefore.allowed).toBe(false);
    expect(gateBefore.blockingCapas).toHaveLength(1);

    expect(() =>
      transitionSafetyIncidentStatus({
        actor: ADMIN_ACTOR,
        incident: updatedIncident,
        nextStatus: 'Resolved',
        linkedCapas: [capa],
        resolutionSummary: 'Attempt premature resolution.',
      })
    ).toThrow(/mandatory CAPA/);

    // Progress -> Pending Verification
    const inProgress = updateSafetyCapaProgress({
      actor: DOCTOR_MAIN_ACTOR,
      capa,
      status: 'In Progress',
      progressNotes: 'Calibration kit ordered and applied.',
    });
    const pendingVerify = updateSafetyCapaProgress({
      actor: DOCTOR_MAIN_ACTOR,
      capa: inProgress,
      status: 'Pending Verification',
      progressNotes: 'Completed 7-day label test log.',
      completionSummary: 'Printer recalibrated and 7/7 morning barcode scans passed.',
      completionEvidenceRefs: ['LAB-CAL-LOG-2026-12'],
    });
    expect(pendingVerify.status).toBe('Pending Verification');

    // Rejection then verification path
    const rejected = verifyOrRejectSafetyCapa({
      actor: ADMIN_ACTOR,
      capa: pendingVerify,
      decision: 'Rejected',
      notes: 'Missing second technician sign-off.',
    });
    expect(rejected.status).toBe('Rejected');

    const resubmitted = updateSafetyCapaProgress({
      actor: DOCTOR_MAIN_ACTOR,
      capa: rejected,
      status: 'Pending Verification',
      progressNotes: 'Added second technician sign-off reference.',
      completionSummary: 'Dual verification complete on 7/7 scans.',
      completionEvidenceRefs: ['LAB-CAL-LOG-2026-12-SIGNED'],
    });

    const verified = verifyOrRejectSafetyCapa({
      actor: ADMIN_ACTOR,
      capa: resubmitted,
      decision: 'Verified',
      notes: 'Verified dual-signed test logs and label scan quality.',
    });
    expect(verified.status).toBe('Verified');
    expect(getEffectiveSafetyCapaStatus(verified, '2026-12-20')).toBe('Verified');

    // Close CAPA
    const closedCapa = closeSafetyCapaAction({
      actor: ADMIN_ACTOR,
      capa: verified,
      closureNotes: 'Archived in lab QA binder.',
    });
    expect(closedCapa.status).toBe('Closed');
    expect(() =>
      verifyOrRejectSafetyCapa({
        actor: ADMIN_ACTOR,
        capa: closedCapa,
        decision: 'Rejected',
        notes: 'Should fail when closed.',
      })
    ).toThrow(/locked/);

    // Now incident CAN be Resolved and Closed
    const resolved = transitionSafetyIncidentStatus({
      actor: ADMIN_ACTOR,
      incident: updatedIncident,
      nextStatus: 'Resolved',
      linkedCapas: [closedCapa],
      resolutionSummary: 'Label printer recalibrated and verified across 7-day log.',
    });
    expect(resolved.status).toBe('Resolved');

    const closedInc = transitionSafetyIncidentStatus({
      actor: ADMIN_ACTOR,
      incident: resolved,
      nextStatus: 'Closed',
      linkedCapas: [closedCapa],
      resolutionSummary: 'Closed with verified CAPA evidence.',
    });
    expect(closedInc.status).toBe('Closed');
    expect(closedInc.auditHistory.length).toBeGreaterThanOrEqual(4);

    // Closed incident immutability lock
    expect(() =>
      transitionSafetyIncidentStatus({
        actor: ADMIN_ACTOR,
        incident: closedInc,
        nextStatus: 'Under Investigation',
        linkedCapas: [closedCapa],
      })
    ).toThrow(/locked/);
  });

  it('8. Computes dashboard trends without staff ranking, exports zero-PII CSV, and scrubs notification payloads', () => {
    const dashboard = buildSafetyMonitoringDashboard({
      incidents: INITIAL_PATIENT_SAFETY_INCIDENTS,
      capas: INITIAL_PATIENT_SAFETY_CAPAS,
      branches: MOCK_BRANCHES,
      actor: ADMIN_ACTOR,
      referenceDateYmd: '2026-12-11',
    });

    expect(dashboard.authorized).toBe(true);
    expect(dashboard.nonPunitiveNotice).toBe(true);
    expect(dashboard.totalAccessible).toBe(INITIAL_PATIENT_SAFETY_INCIDENTS.length);
    expect(dashboard.nearMissCount).toBe(1);
    expect(dashboard.overdueCapaCount).toBeGreaterThanOrEqual(1); // CAPA-2026-0001 due 2026-12-10 < 2026-12-11
    expect((dashboard as unknown as Record<string, unknown>).staffRankings).toBeUndefined();

    // CSV export scrubs confidential reporters and omits patient identifiers
    const csv = exportSanitizedSafetySummaryCsv(
      INITIAL_PATIENT_SAFETY_INCIDENTS,
      INITIAL_PATIENT_SAFETY_CAPAS,
      ADMIN_ACTOR,
      '2026-12-11'
    );
    expect(csv).toContain('PNM-2026-0001');
    expect(csv).toContain('Confidential Reporter');
    expect(csv).not.toContain('PAT-001');

    const notif = buildSafetyIncidentManagementNotification({
      type: 'psi_incident_reported',
      recordId: 'psi_0099',
      referenceCode: 'PSI-2026-0099',
      branchId: 'branch-main',
      details: 'Reported by +91 9876543210 / doctor@smartcare.test in OPD',
      dedupKey: 'psi_test_dedup',
    });
    expect(notif.category).toBe('patient_safety_incidents');
    expect(notif.message).not.toContain('9876543210');
    expect(notif.message).not.toContain('doctor@smartcare.test');
    expect(notif.message).toContain('[redacted]');

    // Notifications respect role access (Accountant blocked, Admin allowed)
    expect(canUserViewNotification(notif, ACCOUNTANT_ACTOR.uid, 'Accountant')).toBe(false);
    expect(canUserViewNotification(notif, ADMIN_ACTOR.uid, 'Admin')).toBe(true);

    const reminders = evaluateSafetyIncidentReminders({
      incidents: INITIAL_PATIENT_SAFETY_INCIDENTS,
      capas: INITIAL_PATIENT_SAFETY_CAPAS,
      referenceDateYmd: '2026-12-11',
    });
    expect(reminders.some((r) => r.type === 'psi_capa_overdue')).toBe(true);
    expect(reminders.every((r) => Boolean(r.dedupKey))).toBe(true);
  });
});
