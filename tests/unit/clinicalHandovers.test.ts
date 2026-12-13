import { describe, expect, it } from 'vitest';
import {
  CLINICAL_HANDOVER_SAFETY_NOTICE,
  CLINICAL_HANDOVER_TYPES,
  HandoverActorContext,
  NO_AUTO_DIAGNOSIS_OR_ACK_NOTICE,
  acknowledgeClinicalHandover,
  amendAcknowledgedClinicalHandover,
  buildClinicalHandoverDashboard,
  buildReadOnlyPatientClinicalSnapshot,
  canActorAccessHandovers,
  canActorCreateHandoverType,
  canActorViewHandover,
  checkReceiverAvailability,
  createClinicalHandoverRecord,
  editClinicalHandoverBeforeAck,
  evaluateHandoverStaleness,
  evaluateOverdueHandoverEscalations,
  evaluateShiftHandoverChecklist,
  exportScrubbedHandoverSummaryCsv,
  filterHandoversForActor,
  getAttachablePendingItems,
  reassignOrRejectClinicalHandover,
  requestHandoverClarification,
  respondToHandoverClarification,
  transitionHandoverWorkflowStatus,
  validateAndDeduplicateAttachedTasks,
  verifyHandoverPatientIdentity,
} from '../../src/lib/clinicalHandovers';
import {
  canUserViewNotification,
  createClinicalHandoverNotification,
} from '../../src/lib/notifications';
import {
  ClinicBranch,
  ClinicWorkflowTask,
  ClinicalHandoverRecord,
  Consultation,
  Patient,
  PatientAllergyRecord,
  StaffAttendanceRecord,
  StaffDutySchedule,
  StaffLeaveRequest,
  StaffMember,
} from '../../src/types/clinic';

const INITIAL_PATIENTS: Patient[] = [
  {
    id: 'pat-1',
    patientId: 'SC-2026-1041',
    name: 'Aarav Mehta',
    phone: '9810000001',
    age: 42,
    gender: 'Male',
    bloodGroup: 'O+',
    registrationDate: '2026-01-10',
    lastVisit: '2026-03-15',
    allergies: ['Penicillin'],
    address: '12 Park Street',
    branchId: 'branch-main',
    status: 'Active',
    emergencyContact: { name: 'Pooja Mehta', relationship: 'Spouse', phone: '9810000099' },
  },
];

const INITIAL_STAFF: StaffMember[] = [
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
  {
    id: 'user-02',
    uid: 'user-02',
    employeeId: 'EMP-002',
    name: 'Dr. Meera Iyer',
    role: 'Doctor',
    designation: 'Consultant Physician',
    department: 'General Medicine',
    email: 'meera.iyer@smartcare.test',
    branchId: 'branch-main',
    employmentStatus: 'Active',
    status: 'On Duty',
  },
  {
    id: 'user-04',
    uid: 'user-04',
    employeeId: 'EMP-004',
    name: 'Priya Nair',
    role: 'Pharmacist',
    designation: 'Senior Pharmacist',
    department: 'Pharmacy',
    email: 'priya.nair@smartcare.test',
    branchId: 'branch-main',
    employmentStatus: 'Active',
    status: 'On Duty',
  },
  {
    id: 'user-admin',
    uid: 'user-admin',
    employeeId: 'EMP-000',
    name: 'Clinic Admin',
    role: 'Admin',
    designation: 'Clinic Administrator',
    department: 'Administration',
    email: 'admin@smartcare.test',
    branchId: 'branch-main',
    branchIds: ['branch-main', 'branch-west'],
    employmentStatus: 'Active',
    status: 'On Duty',
  },
];

const INITIAL_CONSULTATIONS: Consultation[] = [
  {
    id: 'con-1',
    patientId: 'pat-1',
    patientName: 'Aarav Mehta',
    doctorId: 'doc-1',
    doctorName: 'Dr. Rajesh Sharma',
    date: '2026-12-10',
    vitals: {
      bloodPressure: '130/84',
      pulse: 76,
      temperature: 98.6,
      weight: 72,
      spo2: 98,
    },
    chiefComplaints: 'Morning dizziness check',
    diagnosis: 'Essential Hypertension',
    clinicalNotes: 'Continue medication and monitor BP.',
    followUpDays: 7,
    prescriptions: [
      {
        medicineName: 'Paracetamol 500mg',
        dosage: '1 tab',
        frequency: 'PRN',
        duration: '3 days',
        instructions: 'If febrile',
      },
    ],
    branchId: 'branch-main',
    updatedAt: '2026-12-10T09:00:00.000Z',
  },
];

const INITIAL_CLINICAL_HANDOVERS: ClinicalHandoverRecord[] = [
  {
    id: 'hnd_seed_01',
    handoverReference: 'HND-2026-0001',
    handoverType: 'Doctor-to-Doctor',
    operationalOnly: false,
    sourceBranchId: 'branch-main',
    destinationBranchId: 'branch-main',
    sourceDepartment: 'General Medicine',
    destinationDepartment: 'General Medicine',
    shiftLabel: 'Morning -> Evening',
    handoverDate: '2026-12-11',
    handoverTime: '17:00',
    acknowledgementDueAt: '2026-12-11T17:30:00.000Z',
    priority: 'High',
    status: 'Awaiting Acknowledgement',
    sourceStaffUid: 'user-01',
    sourceStaffName: 'Dr. Rajesh Sharma',
    sourceStaffRole: 'Doctor',
    receivingStaffUid: 'user-02',
    receivingStaffName: 'Dr. Meera Iyer',
    receivingStaffRole: 'Doctor',
    patientReferenceId: 'pat-1',
    patientReferenceCode: 'SC-2026-1001',
    sbar: {
      situation: 'Follow up evening fever curve after Paracetamol 500mg',
      background: 'OPD review completed for SC-2026-1001',
      assessment: 'Stable hemodynamics',
      recommendation: 'Review repeat CBC before shift end',
    },
    attachedTasks: [],
    clarifications: [],
    amendments: [],
    versionNumber: 1,
    isAmended: false,
    lockedAfterAcknowledgement: false,
    escalated: false,
    auditHistory: [],
    createdByUid: 'user-01',
    createdByName: 'Dr. Rajesh Sharma',
    createdAt: '2026-12-11T16:30:00.000Z',
    updatedByUid: 'user-01',
    updatedAt: '2026-12-11T16:30:00.000Z',
  },
  {
    id: 'hnd_seed_02',
    handoverReference: 'HND-2026-0002',
    handoverType: 'Shift-to-Shift',
    operationalOnly: false,
    sourceBranchId: 'branch-main',
    destinationBranchId: 'branch-main',
    sourceDepartment: 'Pharmacy',
    destinationDepartment: 'Pharmacy',
    shiftLabel: 'Morning -> Evening',
    handoverDate: '2026-12-11',
    handoverTime: '17:00',
    acknowledgementDueAt: '2026-12-11T17:30:00.000Z',
    priority: 'Normal',
    status: 'Awaiting Acknowledgement',
    sourceStaffUid: 'user-01',
    sourceStaffName: 'Dr. Rajesh Sharma',
    sourceStaffRole: 'Doctor',
    receivingStaffUid: 'user-04',
    receivingStaffName: 'Priya Nair',
    receivingStaffRole: 'Pharmacist',
    sbar: {
      situation: 'Cold chain stock restock check',
      background: 'Evening pharmacy delivery arrived',
      assessment: 'Requires batch verification',
      recommendation: 'Verify lot numbers and refrigerator log',
    },
    attachedTasks: [],
    clarifications: [],
    amendments: [],
    versionNumber: 1,
    isAmended: false,
    lockedAfterAcknowledgement: false,
    escalated: false,
    auditHistory: [],
    createdByUid: 'user-01',
    createdByName: 'Dr. Rajesh Sharma',
    createdAt: '2026-12-11T16:35:00.000Z',
    updatedByUid: 'user-01',
    updatedAt: '2026-12-11T16:35:00.000Z',
  },
  {
    id: 'hnd_seed_03',
    handoverReference: 'HND-2026-0003',
    handoverType: 'End-of-Day Pending Care',
    operationalOnly: true,
    sourceBranchId: 'branch-west',
    destinationBranchId: 'branch-west',
    sourceDepartment: 'Front Desk',
    destinationDepartment: 'Front Desk',
    shiftLabel: 'Evening -> Morning',
    handoverDate: '2026-12-11',
    handoverTime: '19:30',
    acknowledgementDueAt: '2026-12-12T08:00:00.000Z',
    priority: 'Normal',
    status: 'Completed',
    sourceStaffUid: 'user-03',
    sourceStaffName: 'Anita Desk',
    sourceStaffRole: 'Receptionist',
    receivingStaffUid: 'user-admin',
    receivingStaffName: 'Clinic Admin',
    receivingStaffRole: 'Admin',
    sbar: {
      situation: 'West branch reception token tray reset',
      background: 'End of day front desk check',
      assessment: '',
      recommendation: 'Open morning registration counter at 08:00',
    },
    attachedTasks: [],
    clarifications: [],
    amendments: [],
    versionNumber: 1,
    isAmended: false,
    lockedAfterAcknowledgement: true,
    escalated: false,
    auditHistory: [],
    createdByUid: 'user-03',
    createdByName: 'Anita Desk',
    createdAt: '2026-12-11T19:30:00.000Z',
    updatedByUid: 'user-admin',
    updatedAt: '2026-12-11T19:45:00.000Z',
    completedAt: '2026-12-11T19:45:00.000Z',
  },
];

const MOCK_BRANCHES: ClinicBranch[] = [
  {
    id: 'branch-main',
    name: 'SmartCare Central Clinic',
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
    name: 'SmartCare West Clinic',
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

const ACTOR_ADMIN: HandoverActorContext = {
  uid: 'user-admin',
  name: 'Clinic Admin',
  role: 'Admin',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main', 'branch-west'],
};

const ACTOR_DOCTOR_1: HandoverActorContext = {
  uid: 'user-01',
  name: 'Dr. Rajesh Sharma',
  role: 'Doctor',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  department: 'General Medicine',
};

const ACTOR_DOCTOR_2: HandoverActorContext = {
  uid: 'user-02',
  name: 'Dr. Meera Iyer',
  role: 'Doctor',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main', 'branch-west'],
  department: 'General Medicine',
};

const ACTOR_RECEPTIONIST: HandoverActorContext = {
  uid: 'user-03',
  name: 'Anita Desk',
  role: 'Receptionist',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  department: 'Front Desk',
};

const ACTOR_PHARMACIST: HandoverActorContext = {
  uid: 'user-04',
  name: 'Priya Nair',
  role: 'Pharmacist',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  department: 'Pharmacy',
};

const ACTOR_ACCOUNTANT: HandoverActorContext = {
  uid: 'user-05',
  name: 'Neha Finance',
  role: 'Accountant',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const ACTOR_PATIENT: HandoverActorContext = {
  uid: 'pat-1',
  name: 'Fictional Patient',
  status: 'active',
  isPatientSession: true,
};

const makeTask = (
  id: string,
  status: ClinicWorkflowTask['status'],
  assignedToUid = 'user-01'
): ClinicWorkflowTask => ({
  id,
  taskReference: `TSK-2026-${id}`,
  title: `Fictional clinical follow-up ${id}`,
  description: 'Review pending diagnostic order.',
  category: 'Patient Follow-Up',
  branchId: 'branch-main',
  departmentName: 'General Medicine',
  priority: 'High',
  status,
  assignedToUid,
  assignedToName: 'Dr. Rajesh Sharma',
  assignedToRole: 'Doctor',
  previousAssigneeUids: [],
  createdByUid: 'user-01',
  createdByName: 'Dr. Rajesh Sharma',
  createdByRole: 'Doctor',
  createdAt: '2026-12-10T09:00:00.000Z',
  updatedAt: '2026-12-10T09:00:00.000Z',
  dueDate: '2026-12-11',
  reopenCount: 0,
  escalated: false,
  escalationLevel: 0,
  escalations: [],
  progressNotes: [],
  history: [],
  relatedPatientId: INITIAL_PATIENTS[0].id,
  relatedPatientCode: INITIAL_PATIENTS[0].patientId,
  clinicalActionBoundaryNotice: true,
});

describe('Phase 79 — Clinical Handover, Shift Transfer & Continuity of Care', () => {
  it('supports all handover types, SBAR structure, and immutable submitted snapshot', () => {
    expect(CLINICAL_HANDOVER_TYPES).toEqual([
      'Shift-to-Shift',
      'Doctor-to-Doctor',
      'Department-to-Department',
      'Branch Transfer',
      'Temporary Responsibility Transfer',
      'End-of-Day Pending Care',
    ]);
    expect(CLINICAL_HANDOVER_SAFETY_NOTICE).toContain('point-in-time snapshot');
    expect(NO_AUTO_DIAGNOSIS_OR_ACK_NOTICE).toContain('explicitly acknowledge');

    const { record, error } = createClinicalHandoverRecord({
      actor: ACTOR_DOCTOR_1,
      handoverType: 'Doctor-to-Doctor',
      operationalOnly: false,
      sourceBranchId: 'branch-main',
      destinationBranchId: 'branch-main',
      sourceDepartment: 'General Medicine',
      destinationDepartment: 'General Medicine',
      shiftLabel: 'Morning -> Evening',
      handoverDate: '2026-12-11',
      handoverTime: '17:00',
      priority: 'High',
      receivingStaffUid: ACTOR_DOCTOR_2.uid,
      receivingStaffName: ACTOR_DOCTOR_2.name,
      receivingStaffRole: 'Doctor',
      patientReferenceId: INITIAL_PATIENTS[0].id,
      patientReferenceCode: INITIAL_PATIENTS[0].patientId,
      sbar: {
        situation: 'Evening fever observation follow-up required.',
        background: 'Observed during morning OPD visit; labs pending.',
        assessment: 'Hemodynamically stable; awaiting CBC review.',
        recommendation: 'Review verified CBC by 19:00 and confirm hydration advice.',
      },
      attachedTasks: [],
      workflowTasks: [],
      submitImmediately: true,
      existingHandoversCount: 4,
      nowIso: '2026-12-11T11:30:00.000Z',
    });

    expect(error).toBeUndefined();
    expect(record).toBeDefined();
    expect(record?.handoverReference).toBe('HND-2026-0005');
    expect(record?.status).toBe('Awaiting Acknowledgement');
    expect(record?.submittedSnapshot?.sbar.situation).toBe(
      'Evening fever observation follow-up required.'
    );
    expect(record?.patientIdentityConfirmation?.verified).toBe(false);
    expect(record?.safetyBoundaryNotice).toBe(true);
    expect(record?.noAutoDiagnosisOrAckNotice).toBe(true);
  });

  it('captures read-only patient clinical context snapshot without mutating source records', () => {
    const patient = INITIAL_PATIENTS[0];
    const consultationsBefore = JSON.stringify(INITIAL_CONSULTATIONS);
    const allergies: PatientAllergyRecord[] = [
      {
        id: 'alg-1',
        allergyReference: 'ALG-2026-0001',
        patientId: patient.id,
        patientCode: patient.patientId,
        patientName: patient.name,
        substance: 'Penicillin',
        category: 'Medication',
        reportedReaction: 'Rash',
        severity: 'Severe',
        source: 'Patient Reported',
        status: 'Doctor Verified',
        recordedByUid: 'user-01',
        recordedByName: 'Dr. Rajesh Sharma',
        recordedByRole: 'Doctor',
        createdByUid: 'user-01',
        clinicalNotes: 'Avoid beta-lactam antibiotics.',
        branchId: 'branch-main',
        createdAt: '2025-01-01T00:00:00.000Z',
        updatedAt: '2025-01-01T00:00:00.000Z',
        history: [],
      },
    ];

    const snapshot = buildReadOnlyPatientClinicalSnapshot({
      patient,
      consultations: INITIAL_CONSULTATIONS,
      allergies,
      adrs: [],
      diagnosticOrders: [],
      diagnosticResults: [],
      imagingOrders: [],
      imagingReports: [],
      carePlans: [],
      followUps: [],
      workflowTasks: [makeTask('101', 'Open')],
      nowIso: '2026-12-11T10:00:00.000Z',
    });

    expect(snapshot.readOnlySourceNotice).toBe(true);
    expect(snapshot.allergiesSummary[0]).toContain('Penicillin');
    expect(snapshot.clinicalAlerts.some((a) => a.includes('Severe'))).toBe(true);
    expect(snapshot.outstandingClinicalTasksSummary[0]).toContain('TSK-2026-101');
    expect(JSON.stringify(INITIAL_CONSULTATIONS)).toBe(consultationsBefore);
  });

  it('flags stale or outdated clinical handover snapshots when >12h old or newer chart updates exist', () => {
    const patient = INITIAL_PATIENTS[0];
    const snapshot = buildReadOnlyPatientClinicalSnapshot({
      patient,
      consultations: INITIAL_CONSULTATIONS,
      allergies: [],
      adrs: [],
      diagnosticOrders: [],
      diagnosticResults: [],
      imagingOrders: [],
      imagingReports: [],
      carePlans: [],
      followUps: [],
      workflowTasks: [],
      nowIso: '2026-12-10T08:00:00.000Z',
    });

    const { record } = createClinicalHandoverRecord({
      actor: ACTOR_DOCTOR_1,
      handoverType: 'Shift-to-Shift',
      operationalOnly: false,
      sourceBranchId: 'branch-main',
      destinationBranchId: 'branch-main',
      sourceDepartment: 'General Medicine',
      destinationDepartment: 'General Medicine',
      handoverDate: '2026-12-10',
      handoverTime: '18:00',
      priority: 'Moderate',
      receivingStaffUid: ACTOR_DOCTOR_2.uid,
      receivingStaffName: ACTOR_DOCTOR_2.name,
      receivingStaffRole: 'Doctor',
      patientReferenceId: patient.id,
      patientReferenceCode: patient.patientId,
      sbar: {
        situation: 'Observation check.',
        background: 'Vitals checked.',
        assessment: 'Stable.',
        recommendation: 'Reassess vitals.',
      },
      clinicalContextSnapshot: snapshot,
      attachedTasks: [],
      workflowTasks: [],
      submitImmediately: true,
      existingHandoversCount: 1,
      nowIso: '2026-12-10T08:00:00.000Z',
    });

    const newerConsultations = [
      {
        ...INITIAL_CONSULTATIONS[0],
        patientId: patient.id,
        updatedAt: '2026-12-11T09:00:00.000Z',
      },
    ];

    const staleness = evaluateHandoverStaleness({
      handover: record!,
      consultations: newerConsultations,
      nowIso: '2026-12-11T10:00:00.000Z',
    });

    expect(staleness.isStale).toBe(true);
    expect(staleness.snapshotAgeHours).toBe(26);
    expect(staleness.reasons.some((r) => r.includes('12h'))).toBe(true);
    expect(staleness.reasons.some((r) => r.includes('newer consultation'))).toBe(true);
  });

  it('requires confirming patient identity before unlocking patient-linked clinical handover context', () => {
    const patient = INITIAL_PATIENTS[0];
    const { record } = createClinicalHandoverRecord({
      actor: ACTOR_DOCTOR_1,
      handoverType: 'Doctor-to-Doctor',
      operationalOnly: false,
      sourceBranchId: 'branch-main',
      destinationBranchId: 'branch-main',
      sourceDepartment: 'General Medicine',
      destinationDepartment: 'General Medicine',
      handoverDate: '2026-12-11',
      handoverTime: '17:00',
      priority: 'Moderate',
      receivingStaffUid: ACTOR_DOCTOR_2.uid,
      receivingStaffName: ACTOR_DOCTOR_2.name,
      receivingStaffRole: 'Doctor',
      patientReferenceId: patient.id,
      patientReferenceCode: patient.patientId,
      sbar: {
        situation: 'Confirm patient ID before viewing.',
        background: 'OPD check.',
        assessment: 'Stable.',
        recommendation: 'Verify vitals.',
      },
      attachedTasks: [],
      workflowTasks: [],
      submitImmediately: true,
      existingHandoversCount: 2,
    });

    const wrongAttempt = verifyHandoverPatientIdentity({
      handover: record!,
      enteredIdentifier: 'WRONG-ID-999',
      patient,
      actor: ACTOR_DOCTOR_2,
    });
    expect(wrongAttempt.verified).toBe(false);
    expect(wrongAttempt.error).toContain('does not match');

    const validAttempt = verifyHandoverPatientIdentity({
      handover: record!,
      enteredIdentifier: patient.patientId,
      patient,
      actor: ACTOR_DOCTOR_2,
    });
    expect(validAttempt.verified).toBe(true);
    expect(validAttempt.updated?.patientIdentityConfirmation?.verified).toBe(true);
    expect(validAttempt.updated?.auditHistory.some((a) => a.action === 'PatientIdentityConfirmed')).toBe(
      true
    );
  });

  it('prevents attaching Completed/Cancelled tasks or duplicates, and atomically transfers task ownership on acknowledgement', () => {
    const activeTask = makeTask('201', 'Open', ACTOR_DOCTOR_1.uid);
    const completedTask = makeTask('202', 'Completed', ACTOR_DOCTOR_1.uid);

    const candidates = getAttachablePendingItems({
      actor: ACTOR_DOCTOR_1,
      branchId: 'branch-main',
      workflowTasks: [activeTask, completedTask],
    });
    expect(candidates.map((c) => c.sourceRecordId)).toEqual(['201']);

    const blockedCompleted = validateAndDeduplicateAttachedTasks({
      selectedItems: [
        {
          id: 'att-comp',
          itemKind: 'workflow_task',
          sourceCollection: 'workflowTasks',
          sourceRecordId: completedTask.id,
          referenceCode: completedTask.taskReference,
          title: completedTask.title,
          statusAtAttachment: 'Completed',
          transferredOwnership: false,
        },
      ],
      workflowTasks: [activeTask, completedTask],
    });
    expect(blockedCompleted.valid).toBe(false);

    const dupItem = candidates[0];
    const { record } = createClinicalHandoverRecord({
      actor: ACTOR_DOCTOR_1,
      handoverType: 'Shift-to-Shift',
      operationalOnly: false,
      sourceBranchId: 'branch-main',
      destinationBranchId: 'branch-main',
      sourceDepartment: 'General Medicine',
      destinationDepartment: 'General Medicine',
      handoverDate: '2026-12-11',
      handoverTime: '17:00',
      priority: 'High',
      receivingStaffUid: ACTOR_DOCTOR_2.uid,
      receivingStaffName: ACTOR_DOCTOR_2.name,
      receivingStaffRole: 'Doctor',
      sbar: {
        situation: 'Transfer active task TSK-2026-201.',
        background: 'Pending evening review.',
        assessment: 'Open.',
        recommendation: 'Review today.',
      },
      attachedTasks: [dupItem, dupItem],
      workflowTasks: [activeTask],
      submitImmediately: true,
      existingHandoversCount: 3,
    });

    expect(record?.attachedTasks).toHaveLength(1);

    // Non-receiver cannot acknowledge (no automatic acknowledgement)
    const unauthorizedAck = acknowledgeClinicalHandover({
      handover: record!,
      actor: ACTOR_ADMIN,
      workflowTasks: [activeTask],
    });
    expect(unauthorizedAck.error).toContain('Only the assigned receiving staff member');
    expect(unauthorizedAck.updatedTasks).toHaveLength(0);

    // Explicit acknowledgement by assigned receiver transfers task ownership cleanly
    const receiverAck = acknowledgeClinicalHandover({
      handover: record!,
      actor: ACTOR_DOCTOR_2,
      acknowledgementNotes: 'Accepted evening shift coverage.',
      workflowTasks: [activeTask],
      nowIso: '2026-12-11T17:05:00.000Z',
    });

    expect(receiverAck.error).toBeUndefined();
    expect(receiverAck.updatedHandover?.status).toBe('Acknowledged');
    expect(receiverAck.updatedHandover?.lockedAfterAcknowledgement).toBe(true);
    expect(receiverAck.updatedTasks).toHaveLength(1);
    expect(receiverAck.updatedTasks[0].assignedToUid).toBe(ACTOR_DOCTOR_2.uid);
    expect(receiverAck.updatedTasks[0].previousAssigneeUids).toContain(ACTOR_DOCTOR_1.uid);
    expect(receiverAck.updatedTasks[0].history.some((h) => h.action === 'Task Reassigned')).toBe(
      true
    );
  });

  it('supports clarification requests/responses and rejection/reassignment with mandatory reason', () => {
    const { record } = createClinicalHandoverRecord({
      actor: ACTOR_DOCTOR_1,
      handoverType: 'Shift-to-Shift',
      operationalOnly: false,
      sourceBranchId: 'branch-main',
      destinationBranchId: 'branch-main',
      sourceDepartment: 'General Medicine',
      destinationDepartment: 'General Medicine',
      handoverDate: '2026-12-11',
      handoverTime: '17:00',
      priority: 'Moderate',
      receivingStaffUid: ACTOR_DOCTOR_2.uid,
      receivingStaffName: ACTOR_DOCTOR_2.name,
      receivingStaffRole: 'Doctor',
      sbar: {
        situation: 'Clarification test handover.',
        background: 'Pending report.',
        assessment: 'Stable.',
        recommendation: 'Monitor temperature.',
      },
      attachedTasks: [],
      workflowTasks: [],
      submitImmediately: true,
      existingHandoversCount: 5,
    });

    const clarifReq = requestHandoverClarification({
      handover: record!,
      actor: ACTOR_DOCTOR_2,
      question: 'Was repeat culture sample drawn before shift end?',
    });
    expect(clarifReq.updated?.status).toBe('Clarification Requested');

    const clarifResp = respondToHandoverClarification({
      handover: clarifReq.updated!,
      actor: ACTOR_DOCTOR_1,
      responseText: 'Yes, sample logged at 16:20; report awaited.',
    });
    expect(clarifResp.updated?.status).toBe('Awaiting Acknowledgement');
    expect(clarifResp.updated?.clarifications[0].responseText).toContain('16:20');

    const missingReason = reassignOrRejectClinicalHandover({
      handover: clarifResp.updated!,
      actor: ACTOR_DOCTOR_2,
      mode: 'reject',
      reason: 'No',
    });
    expect(missingReason.error).toContain('reason');

    const reassigned = reassignOrRejectClinicalHandover({
      handover: clarifResp.updated!,
      actor: ACTOR_DOCTOR_1,
      mode: 'reassign',
      reason: 'Dr. Meera Iyer reassigned to emergency triage; handing over to Priya Nair for Rx items.',
      newReceivingStaffUid: ACTOR_PHARMACIST.uid,
      newReceivingStaffName: ACTOR_PHARMACIST.name,
      newReceivingStaffRole: 'Pharmacist',
    });
    expect(reassigned.updated?.receivingStaffUid).toBe(ACTOR_PHARMACIST.uid);
    expect(reassigned.updated?.status).toBe('Awaiting Acknowledgement');
  });

  it('locks direct editing after acknowledgement and requires versioned amendments preserving original snapshot', () => {
    const { record } = createClinicalHandoverRecord({
      actor: ACTOR_DOCTOR_1,
      handoverType: 'Doctor-to-Doctor',
      operationalOnly: false,
      sourceBranchId: 'branch-main',
      destinationBranchId: 'branch-main',
      sourceDepartment: 'General Medicine',
      destinationDepartment: 'General Medicine',
      handoverDate: '2026-12-11',
      handoverTime: '17:00',
      priority: 'High',
      receivingStaffUid: ACTOR_DOCTOR_2.uid,
      receivingStaffName: ACTOR_DOCTOR_2.name,
      receivingStaffRole: 'Doctor',
      sbar: {
        situation: 'Initial submitted situation.',
        background: 'Initial background.',
        assessment: 'Initial assessment.',
        recommendation: 'Initial recommendation.',
      },
      attachedTasks: [],
      workflowTasks: [],
      submitImmediately: true,
      existingHandoversCount: 6,
    });

    const acked = acknowledgeClinicalHandover({
      handover: record!,
      actor: ACTOR_DOCTOR_2,
      workflowTasks: [],
    }).updatedHandover!;

    // Direct pre-ack edit blocked once acknowledged
    const blockedEdit = editClinicalHandoverBeforeAck({
      handover: acked,
      actor: ACTOR_DOCTOR_1,
      sbar: {
        situation: 'Tampered directly',
        background: '',
        assessment: '',
        recommendation: 'Tampered',
      },
      workflowTasks: [],
    });
    expect(blockedEdit.error).toContain('locked after acknowledgement');

    // Amendment without reason rejected
    const missingReasonAmend = amendAcknowledgedClinicalHandover({
      handover: acked,
      actor: ACTOR_DOCTOR_1,
      reason: 'ab',
      updatedSbar: acked.sbar,
    });
    expect(missingReasonAmend.error).toContain('mandatory');

    // Valid versioned amendment preserves original submittedSnapshot and history
    const amended = amendAcknowledgedClinicalHandover({
      handover: acked,
      actor: ACTOR_DOCTOR_1,
      reason: 'Added evening repeat BP instruction after verbal confirmation.',
      updatedSbar: {
        ...acked.sbar,
        recommendation: 'Initial recommendation + repeat BP check at 20:00.',
      },
    });
    expect(amended.error).toBeUndefined();
    expect(amended.updated?.versionNumber).toBe(2);
    expect(amended.updated?.isAmended).toBe(true);
    expect(amended.updated?.submittedSnapshot?.sbar.recommendation).toBe('Initial recommendation.');
    expect(amended.updated?.amendments).toHaveLength(1);
    expect(amended.updated?.amendments[0].previousSbar.recommendation).toBe('Initial recommendation.');

    const completed = transitionHandoverWorkflowStatus({
      handover: amended.updated!,
      actor: ACTOR_DOCTOR_2,
      nextStatus: 'Completed',
      notes: 'Completed evening shift actions.',
    });
    expect(completed.updated?.status).toBe('Completed');
  });

  it('integrates read-only with shift schedules, leave requests, and attendance checkout warnings without mutating them', () => {
    const schedules: StaffDutySchedule[] = [
      {
        id: 'sch-1',
        staffId: 'user-02',
        staffName: 'Dr. Meera Iyer',
        role: 'Doctor',
        date: '2026-12-11',
        shift: 'Evening',
        startTime: '14:00',
        endTime: '20:00',
        status: 'Scheduled',
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ];
    const leaves: StaffLeaveRequest[] = [
      {
        id: 'lv-1',
        staffId: 'user-04',
        staffName: 'Priya Nair',
        leaveType: 'Sick',
        startDate: '2026-12-11',
        endDate: '2026-12-11',
        reason: 'Sick leave',
        status: 'Approved',
        appliedAt: '2026-12-10T08:00:00.000Z',
      },
    ];
    const attendance: StaffAttendanceRecord[] = [
      {
        id: 'att-doc1',
        staffId: 'user-01',
        staffName: 'Dr. Rajesh Sharma',
        date: '2026-12-11',
        checkInTime: '08:00',
        checkOutTime: '17:05',
        status: 'Present',
        createdAt: '2026-12-11T08:00:00.000Z',
        updatedAt: '2026-12-11T17:05:00.000Z',
      },
    ];

    const leaveAvail = checkReceiverAvailability({
      staffMember: { id: 'user-04', name: 'Priya Nair', role: 'Pharmacist' },
      handoverDate: '2026-12-11',
      dutySchedules: schedules,
      attendanceRecords: attendance,
      leaveRequests: leaves,
    });
    expect(leaveAvail.available).toBe(false);
    expect(leaveAvail.statusLabel).toBe('On Approved Leave');

    const scheduleAvail = checkReceiverAvailability({
      staffMember: { id: 'user-02', name: 'Dr. Meera Iyer', role: 'Doctor' },
      handoverDate: '2026-12-11',
      dutySchedules: schedules,
      attendanceRecords: attendance,
      leaveRequests: leaves,
    });
    expect(scheduleAvail.available).toBe(true);
    expect(scheduleAvail.statusLabel).toBe('Available / Scheduled');

    const { record } = createClinicalHandoverRecord({
      actor: ACTOR_DOCTOR_1,
      handoverType: 'End-of-Day Pending Care',
      operationalOnly: false,
      sourceBranchId: 'branch-main',
      destinationBranchId: 'branch-main',
      sourceDepartment: 'General Medicine',
      destinationDepartment: 'Pharmacy',
      handoverDate: '2026-12-11',
      handoverTime: '17:00',
      priority: 'High',
      receivingStaffUid: 'user-04',
      receivingStaffName: 'Priya Nair',
      receivingStaffRole: 'Pharmacist',
      sbar: {
        situation: 'Outgoing doc checked out before ack; receiver on approved leave.',
        background: 'Evening transition.',
        assessment: 'Open.',
        recommendation: 'Reassign receiver.',
      },
      attachedTasks: [],
      workflowTasks: [],
      submitImmediately: true,
      existingHandoversCount: 7,
    });

    const attendanceCopyBefore = JSON.stringify(attendance);
    const checklist = evaluateShiftHandoverChecklist({
      handovers: [record!],
      actor: ACTOR_ADMIN,
      date: '2026-12-11',
      staff: INITIAL_STAFF,
      dutySchedules: schedules,
      attendanceRecords: attendance,
      leaveRequests: leaves,
    });

    expect(checklist.departureWarnings.some((w) => w.staffUid === 'user-01')).toBe(true);
    expect(checklist.unavailableReceiverAlerts.some((a) => a.receivingStaffUid === 'user-04')).toBe(
      true
    );
    expect(JSON.stringify(attendance)).toBe(attendanceCopyBefore);
  });

  it('escalates overdue unacknowledged handovers and emits PII-free notifications', () => {
    const { record } = createClinicalHandoverRecord({
      actor: ACTOR_DOCTOR_1,
      handoverType: 'Shift-to-Shift',
      operationalOnly: false,
      sourceBranchId: 'branch-main',
      destinationBranchId: 'branch-main',
      sourceDepartment: 'General Medicine',
      destinationDepartment: 'General Medicine',
      handoverDate: '2026-12-10',
      handoverTime: '09:00',
      priority: 'Urgent',
      receivingStaffUid: ACTOR_DOCTOR_2.uid,
      receivingStaffName: ACTOR_DOCTOR_2.name,
      receivingStaffRole: 'Doctor',
      sbar: {
        situation: 'Critical patient alert for Mr. Rajesh Kumar SC-2026-1001',
        background: 'High fever.',
        assessment: 'Observation required.',
        recommendation: 'Immediate check.',
      },
      attachedTasks: [],
      workflowTasks: [],
      submitImmediately: true,
      existingHandoversCount: 8,
      nowIso: '2026-12-10T09:00:00.000Z',
    });

    const escalations = evaluateOverdueHandoverEscalations({
      handovers: [record!],
      staff: INITIAL_STAFF,
      nowIso: '2026-12-10T10:00:00.000Z',
    });

    expect(escalations).toHaveLength(1);
    expect(escalations[0].handover.escalated).toBe(true);
    expect(escalations[0].handover.auditHistory.some((a) => a.action === 'OverdueEscalated')).toBe(
      true
    );

    const notif = createClinicalHandoverNotification({
      type: 'handover_overdue',
      handoverId: escalations[0].handover.id,
      handoverReference: escalations[0].handover.handoverReference,
      branchId: escalations[0].handover.sourceBranchId,
      department: 'General Medicine',
      priorityLevel: 'Urgent',
      recipientRoles: ['Admin', 'Doctor'],
      createdByUid: 'system',
    });

    expect(notif.category).toBe('clinical_handovers');
    expect(notif.message).not.toContain('Rajesh Kumar');
    expect(notif.message).not.toContain('SC-2026-1001');
    expect(canUserViewNotification(notif, 'user-05', 'Accountant')).toBe(false);
    expect(canUserViewNotification(notif, 'user-01', 'Doctor')).toBe(true);
  });

  it('enforces RBAC, branch isolation, Receptionist clinical masking, and Accountant/Patient lockout', () => {
    expect(canActorAccessHandovers(ACTOR_ACCOUNTANT)).toBe(false);
    expect(canActorAccessHandovers(ACTOR_PATIENT)).toBe(false);
    expect(canActorAccessHandovers(ACTOR_DOCTOR_1)).toBe(true);
    expect(canActorAccessHandovers(ACTOR_RECEPTIONIST)).toBe(true);
    expect(canActorAccessHandovers(ACTOR_PHARMACIST)).toBe(true);

    // Receptionist cannot initiate clinical Doctor-to-Doctor handovers
    const recBlocked = canActorCreateHandoverType(
      ACTOR_RECEPTIONIST,
      'Doctor-to-Doctor',
      false,
      'branch-main',
      'branch-main'
    );
    expect(recBlocked.allowed).toBe(false);

    // Cross-branch clinical handover blocked for out-of-branch doctor
    const branchBlocked = canActorCreateHandoverType(
      ACTOR_DOCTOR_1,
      'Shift-to-Shift',
      false,
      'branch-west',
      'branch-west'
    );
    expect(branchBlocked.allowed).toBe(false);

    // Receptionist sees ONLY operationalOnly handovers; clinical handovers are hidden
    const visibleToReceptionist = filterHandoversForActor(
      INITIAL_CLINICAL_HANDOVERS,
      ACTOR_RECEPTIONIST
    );
    expect(visibleToReceptionist.every((h) => h.operationalOnly)).toBe(true);
    expect(
      canActorViewHandover(INITIAL_CLINICAL_HANDOVERS[0], ACTOR_RECEPTIONIST)
    ).toBe(false);

    // Pharmacist sees Pharmacy-related or assigned handovers, not unrelated clinical Doctor-to-Doctor
    const visibleToPharmacist = filterHandoversForActor(
      INITIAL_CLINICAL_HANDOVERS,
      ACTOR_PHARMACIST
    );
    expect(
      visibleToPharmacist.every(
        (h) =>
          h.sourceStaffUid === ACTOR_PHARMACIST.uid ||
          h.receivingStaffUid === ACTOR_PHARMACIST.uid ||
          h.sourceDepartment === 'Pharmacy' ||
          h.destinationDepartment === 'Pharmacy'
      )
    ).toBe(true);
  });

  it('exports zero-PII scrubbed governance CSV and builds accurate continuity dashboard counts', () => {
    const dashboard = buildClinicalHandoverDashboard({
      handovers: INITIAL_CLINICAL_HANDOVERS,
      branches: MOCK_BRANCHES,
      actor: ACTOR_ADMIN,
      nowIso: '2026-12-11T10:00:00.000Z',
    });

    expect(dashboard.authorized).toBe(true);
    expect(dashboard.totalAccessible).toBe(INITIAL_CLINICAL_HANDOVERS.length);
    expect(dashboard.byBranch).toHaveLength(2);

    const { csv, rowCount } = exportScrubbedHandoverSummaryCsv({
      handovers: INITIAL_CLINICAL_HANDOVERS,
      actor: ACTOR_ADMIN,
    });

    expect(rowCount).toBe(INITIAL_CLINICAL_HANDOVERS.length);
    expect(csv).toContain('Handover Reference');
    expect(csv).not.toContain('SC-2026-1001');
    expect(csv).not.toContain('Paracetamol');
    expect(csv).not.toContain('fever');
  });
});
