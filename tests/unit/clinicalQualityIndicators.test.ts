import { describe, expect, it } from 'vitest';
import {
  addImprovementProgressUpdate,
  advancePdsaStage,
  amendImprovementPlanVersion,
  approveQualityAudit,
  buildClinicalQualityDashboardSummary,
  buildDefaultClinicalQualityIndicators,
  calculateQualityIndicators,
  canActorApproveOrCloseAudit,
  canActorConfigureIndicators,
  canActorCreateAudit,
  canActorEditAuditRecord,
  canActorExportQualityReport,
  canActorReviewAudit,
  canActorViewQualityAudits,
  canRoleAccessClinicalQualityModule,
  closeQualityAudit,
  computeChecklistCompliancePct,
  createImprovementPlan,
  createIndicatorDefinition,
  createQualityAuditPlan,
  exportImprovementPlansCsv,
  exportQualityAuditSummariesCsv,
  exportQualityIndicatorsCsv,
  filterImprovementPlansForActor,
  filterQualityAuditsForActor,
  isImprovementPlanDueSoon,
  isImprovementPlanOverdue,
  reviewQualityAudit,
  sanitizeEvidenceStorageKeys,
  submitAuditForReview,
  updateAuditChecklistAndFindings,
  updateIndicatorDefinition,
  verifyAndCloseImprovementPlan,
  ClinicalQualityActorContext,
} from '../../src/lib/clinicalQualityIndicators';
import {
  canUserViewNotification,
  createClinicalQualityNotification,
} from '../../src/lib/notifications';
import {
  CleaningTaskRecord,
  ClinicBranch,
  ClinicalHandoverRecord,
  ClinicalQualityAuditRecord,
  ClinicalQualityImprovementPlan,
  Consultation,
  DiagnosticResultRecord,
  DoctorSetting,
  FollowUpRecommendation,
  ImagingReportRecord,
  InfectionControlAuditRecord,
  Patient,
  PatientAllergyRecord,
  PatientComplaintRecord,
  PatientSafetyCapaRecord,
  PrescriptionRecord,
  QualityCapaRecord,
} from '../../src/types/clinic';

const INITIAL_CLINICAL_QUALITY_INDICATORS = buildDefaultClinicalQualityIndicators();

const INITIAL_CLINICAL_QUALITY_AUDITS: ClinicalQualityAuditRecord[] = [
  {
    id: 'cqa_seed_001',
    auditCode: 'CQA-2026-0001',
    title: 'OPD Prescription & Documentation Compliance Audit',
    auditType: 'Clinical documentation audits',
    branchId: 'branch-main',
    department: 'General Medicine',
    scheduledDate: '2026-12-01',
    periodStart: '2026-11-01',
    periodEnd: '2026-11-30',
    scopeSummary: 'Random sample of 20 OPD encounters',
    status: 'Closed',
    checklistItems: [],
    checklistCompliancePct: 92,
    evidenceStorageKeys: [],
    findings: [],
    auditorUid: 'user-01',
    auditorName: 'Dr. Rajesh Sharma',
    auditorRole: 'Doctor',
    reviewerUid: 'user-admin',
    reviewerName: 'Clinic Admin',
    reviewerRole: 'Admin',
    approverUid: 'user-admin',
    approverName: 'Clinic Admin',
    approverRole: 'Admin',
    closedAt: '2026-12-05T10:00:00.000Z',
    immutableClosed: true,
    linkedCapaIds: [],
    linkedImprovementPlanIds: [],
    confidentialClinicalRestricted: true,
    noAutoJudgmentNotice: true,
    zeroPatientPiiNotice: true,
    auditHistory: [],
    createdByUid: 'user-01',
    createdByName: 'Dr. Rajesh Sharma',
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedByUid: 'user-admin',
    updatedByName: 'Clinic Admin',
    updatedAt: '2026-12-05T10:00:00.000Z',
  },
];

const INITIAL_CLINICAL_QUALITY_PLANS: ClinicalQualityImprovementPlan[] = [
  {
    id: 'cip_seed_001',
    planCode: 'CIP-2026-0001',
    title: 'Improve OPD Follow-Up Documentation Rate',
    sourceType: 'Quality Indicator',
    linkedIndicatorId: 'cqi_def_follow_up',
    linkedIndicatorCode: 'CQI-2026-0005',
    linkedIndicatorName: 'Follow-Up Completion Rates',
    branchId: 'branch-main',
    department: 'General Medicine',
    identifiedOpportunity: 'Increase documented follow-up interval confirmation.',
    objective: 'Achieve >= 90% documented follow-up scheduling.',
    plannedAction: 'Standardize OPD check-out follow-up reminder checklist.',
    responsibleUid: 'user-01',
    responsibleName: 'Dr. Rajesh Sharma',
    responsibleRole: 'Doctor',
    dueDate: '2026-12-05',
    successMeasurement: '>= 90% compliance over 14 days',
    pdsaStage: 'Do',
    pdsaNotes: { plan: 'Baseline check', do: 'Rolled out checklist', study: '', act: '' },
    pdsaStageHistory: [],
    status: 'Active',
    progressUpdates: [],
    verificationEvidenceRefs: [],
    versionNumber: 1,
    versionHistory: [],
    noAutoEffectivenessNotice: true,
    zeroPatientPiiNotice: true,
    auditHistory: [],
    createdByUid: 'user-admin',
    createdByName: 'Clinic Admin',
    createdAt: '2026-11-25T09:00:00.000Z',
    updatedByUid: 'user-admin',
    updatedByName: 'Clinic Admin',
    updatedAt: '2026-11-25T09:00:00.000Z',
  },
];

const BRANCHES: ClinicBranch[] = [
  {
    id: 'branch-main',
    name: 'SmartCare Central Clinic',
    code: 'MAIN',
    address: '100 Clinic Rd',
    phone: '011-22223333',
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
    address: '200 West Rd',
    phone: '011-44445555',
    email: 'west@smartcare.test',
    timezone: 'Asia/Kolkata',
    openingHours: '08:00',
    closingHours: '20:00',
    active: true,
    isDefault: false,
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

const ACTOR_ADMIN: ClinicalQualityActorContext = {
  uid: 'user-admin',
  name: 'Clinic Admin',
  role: 'Admin',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main', 'branch-west'],
};

const ACTOR_DOCTOR: ClinicalQualityActorContext = {
  uid: 'user-01',
  name: 'Dr. Rajesh Sharma',
  role: 'Doctor',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  department: 'General Medicine',
};

const ACTOR_DOCTOR_2: ClinicalQualityActorContext = {
  uid: 'user-02',
  name: 'Dr. Ananya Rao',
  role: 'Doctor',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  department: 'Pediatrics',
};

const ACTOR_PHARMACIST: ClinicalQualityActorContext = {
  uid: 'user-04',
  name: 'Priya Nair',
  role: 'Pharmacist',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  department: 'Pharmacy',
};

const ACTOR_RECEPTIONIST: ClinicalQualityActorContext = {
  uid: 'user-05',
  name: 'Neha Verma',
  role: 'Receptionist',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  department: 'Front Desk',
};

const ACTOR_ACCOUNTANT: ClinicalQualityActorContext = {
  uid: 'user-06',
  name: 'Vikram Mehta',
  role: 'Accountant',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  department: 'Finance',
};

const ACTOR_PATIENT: ClinicalQualityActorContext = {
  uid: 'pat-portal-1',
  name: 'Patient Demo',
  role: 'Patient',
  status: 'active',
  isPatientSession: true,
};

function makeConsultation(overrides: Partial<Consultation>): Consultation {
  return {
    id: 'con-1',
    patientId: 'pat-1',
    patientName: 'Test Patient',
    doctorName: 'Dr. Rajesh Sharma',
    doctorId: 'doc-1',
    date: '2026-12-05',
    vitals: {
      bloodPressure: '120/80',
      pulse: 72,
      temperature: 98.4,
      weight: 68,
      spo2: 99,
    },
    chiefComplaints: 'Fever and cough',
    diagnosis: 'Viral URI',
    clinicalNotes: 'Rest and hydration advised.',
    followUpDays: 5,
    prescriptions: [
      {
        medicineName: 'Paracetamol 500mg',
        dosage: '1 tab',
        frequency: 'BD',
        duration: '3 days',
        instructions: 'After meals',
      },
    ],
    prescriptionStatus: 'Approved',
    rxReviewStatus: 'Approved',
    documentationStatus: 'Completed',
    identityConfirmed: true,
    allergyCheckSnapshot: {
      hasWarnings: false,
      hasCriticalWarnings: false,
      warnings: [],
      ingredientMappingLimitationsNotice: 'Checked against documented clinic allergies.',
    },
    branchId: 'branch-main',
    ...overrides,
  };
}

const DOCTORS: DoctorSetting[] = [
  {
    id: 'doc-1',
    name: 'Dr. Rajesh Sharma',
    department: 'General Medicine',
    qualification: 'MBBS, MD',
    registrationNumber: 'REG-1001',
    specialization: 'General Medicine',
    consultationFee: 500,
    workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    workingHours: '09:00-17:00',
    slotDurationMinutes: 15,
    maxDailyCapacity: 30,
    active: true,
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'doc-2',
    name: 'Dr. Ananya Rao',
    department: 'Pediatrics',
    qualification: 'MBBS, DCH',
    registrationNumber: 'REG-1002',
    specialization: 'Pediatrics',
    consultationFee: 600,
    workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    workingHours: '09:00-17:00',
    slotDurationMinutes: 15,
    maxDailyCapacity: 30,
    active: true,
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

describe('Phase 81 — Clinical Quality Indicators, Audits & Continuous Improvement', () => {
  it('computes all 10 clinical quality indicators accurately from source clinic records with branch, department, and period filtering', () => {
    const definitions = buildDefaultClinicalQualityIndicators();
    const consultations: Consultation[] = [
      makeConsultation({
        id: 'con-main-1',
        patientId: 'pat-1',
        doctorId: 'doc-1',
        date: '2026-12-05',
        branchId: 'branch-main',
        identityConfirmed: true,
        documentationStatus: 'Completed',
        prescriptionStatus: 'Approved',
        rxReviewStatus: 'Approved',
      }),
      makeConsultation({
        id: 'con-main-2',
        patientId: 'pat-2',
        doctorId: 'doc-1',
        date: '2026-12-06',
        branchId: 'branch-main',
        identityConfirmed: false,
        documentationStatus: 'Draft',
        chiefComplaints: '',
        diagnosis: '',
        clinicalNotes: '',
        prescriptionStatus: 'Draft',
        rxReviewStatus: 'Pending Review',
        allergyCheckSnapshot: undefined,
      }),
      // Different branch (branch-west) and different department (Pediatrics)
      makeConsultation({
        id: 'con-west-1',
        patientId: 'pat-3',
        doctorId: 'doc-2',
        doctorName: 'Dr. Ananya Rao',
        date: '2026-12-06',
        branchId: 'branch-west',
        identityConfirmed: true,
      }),
      // Out of date range
      makeConsultation({
        id: 'con-old',
        patientId: 'pat-1',
        doctorId: 'doc-1',
        date: '2026-10-15',
        branchId: 'branch-main',
      }),
    ];

    const patients: Patient[] = [
      {
        id: 'pat-1',
        patientId: 'SC-2026-0001',
        name: 'Patient One',
        age: 34,
        gender: 'Female',
        phone: '9876543210',
        address: '10 Main St',
        bloodGroup: 'O+',
        emergencyContact: { name: 'Contact One', relationship: 'Spouse', phone: '9876500001' },
        allergies: ['Penicillin'],
        registrationDate: '2026-01-10',
        lastVisit: '2026-12-05',
      },
      {
        id: 'pat-2',
        patientId: 'SC-2026-0002',
        name: 'Patient Two',
        age: 42,
        gender: 'Male',
        phone: '9876543211',
        address: '20 Main St',
        bloodGroup: 'A+',
        emergencyContact: { name: 'Contact Two', relationship: 'Sibling', phone: '9876500002' },
        allergies: [],
        registrationDate: '2026-02-10',
        lastVisit: '2026-12-06',
      },
      {
        id: 'pat-3',
        patientId: 'SC-2026-0003',
        name: 'Patient Three',
        age: 8,
        gender: 'Female',
        phone: '9876543212',
        address: '30 West St',
        bloodGroup: 'B+',
        emergencyContact: { name: 'Contact Three', relationship: 'Parent', phone: '9876500003' },
        allergies: ['Sulfa'],
        registrationDate: '2026-03-10',
        lastVisit: '2026-12-06',
      },
    ];

    const allergies: PatientAllergyRecord[] = [
      {
        id: 'alg-1',
        allergyReference: 'ALG-2026-0001',
        patientId: 'pat-1',
        patientCode: 'SC-2026-0001',
        patientName: 'Patient One',
        category: 'Medication',
        substance: 'Penicillin',
        reportedReaction: 'Rash',
        severity: 'Moderate',
        status: 'Doctor Verified',
        source: 'Clinical Observation',
        branchId: 'branch-main',
        dateFirstReported: '2026-12-01',
        recordedByUid: 'user-01',
        recordedByName: 'Dr. Rajesh Sharma',
        recordedByRole: 'Doctor',
        history: [],
        createdAt: '2026-12-01T00:00:00.000Z',
        createdByUid: 'user-01',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ];

    const followUps: FollowUpRecommendation[] = [
      {
        id: 'fu-1',
        patientId: 'pat-1',
        patientName: 'Patient One',
        consultationId: 'con-main-1',
        doctorName: 'Dr. Rajesh Sharma',
        department: 'General Medicine',
        recommendedDate: '2026-12-08',
        reason: 'Fever check',
        status: 'Completed',
        doctorApproved: true,
        createdByUid: 'user-01',
        createdByName: 'Dr. Rajesh Sharma',
        createdAt: '2026-12-05T10:00:00.000Z',
        updatedAt: '2026-12-08T10:00:00.000Z',
      },
      {
        id: 'fu-2',
        patientId: 'pat-2',
        patientName: 'Patient Two',
        consultationId: 'con-main-2',
        doctorName: 'Dr. Rajesh Sharma',
        department: 'General Medicine',
        recommendedDate: '2026-12-09',
        reason: 'BP follow-up',
        status: 'Scheduled',
        doctorApproved: true,
        createdByUid: 'user-01',
        createdByName: 'Dr. Rajesh Sharma',
        createdAt: '2026-12-06T10:00:00.000Z',
        updatedAt: '2026-12-06T10:00:00.000Z',
      },
      {
        id: 'fu-cancelled',
        patientId: 'pat-2',
        patientName: 'Patient Two',
        consultationId: 'con-main-2',
        doctorName: 'Dr. Rajesh Sharma',
        department: 'General Medicine',
        recommendedDate: '2026-12-09',
        reason: 'Cancelled',
        status: 'Cancelled',
        doctorApproved: true,
        createdByUid: 'user-01',
        createdByName: 'Dr. Rajesh Sharma',
        createdAt: '2026-12-06T10:00:00.000Z',
        updatedAt: '2026-12-06T10:00:00.000Z',
      },
    ];

    const diagnosticResults: DiagnosticResultRecord[] = [
      {
        id: 'lab-1',
        reportNumber: 'LAB-1',
        orderId: 'ord-1',
        orderNumber: 'ORD-1',
        sampleId: 'SMP-1',
        patientId: 'pat-1',
        patientName: 'Patient One',
        consultationId: 'con-main-1',
        doctorId: 'doc-1',
        doctorName: 'Dr. Rajesh Sharma',
        orderingBranchId: 'branch-main',
        performingBranchId: 'branch-main',
        processingStatus: 'Completed',
        entries: [],
        processingHistory: [],
        verificationStatus: 'Verified',
        releasedToPatient: true,
        revisionNumber: 1,
        revisionHistory: [],
        createdAt: '2026-12-05T11:00:00.000Z',
        updatedAt: '2026-12-05T12:00:00.000Z',
      } as unknown as DiagnosticResultRecord,
      {
        id: 'lab-2',
        reportNumber: 'LAB-2',
        orderId: 'ord-2',
        orderNumber: 'ORD-2',
        sampleId: 'SMP-2',
        patientId: 'pat-2',
        patientName: 'Patient Two',
        consultationId: 'con-main-2',
        doctorId: 'doc-1',
        doctorName: 'Dr. Rajesh Sharma',
        orderingBranchId: 'branch-main',
        performingBranchId: 'branch-main',
        processingStatus: 'Completed',
        entries: [],
        processingHistory: [],
        verificationStatus: 'Unverified',
        releasedToPatient: false,
        revisionNumber: 1,
        revisionHistory: [],
        createdAt: '2026-12-06T11:00:00.000Z',
        updatedAt: '2026-12-06T12:00:00.000Z',
      } as unknown as DiagnosticResultRecord,
    ];

    const imagingReports: ImagingReportRecord[] = [
      {
        id: 'img-1',
        reportNumber: 'RAD-1',
        orderId: 'rord-1',
        orderNumber: 'RORD-1',
        patientId: 'pat-1',
        patientName: 'Patient One',
        consultationId: 'con-main-1',
        doctorId: 'doc-1',
        doctorName: 'Dr. Rajesh Sharma',
        modality: 'X-Ray',
        studySummary: 'Chest PA',
        bodyRegion: 'Chest',
        orderingBranchId: 'branch-main',
        performingBranchId: 'branch-main',
        findings: 'Clear lung fields',
        impression: 'Normal',
        verificationStatus: 'Verified',
        authoredByUid: 'user-01',
        authoredByName: 'Dr. Rajesh Sharma',
        authoredByRole: 'Doctor',
        authoredAt: '2026-12-05T12:00:00.000Z',
        releasedToPatient: true,
        revisionNumber: 1,
        revisionHistory: [],
        createdAt: '2026-12-05T12:00:00.000Z',
        updatedAt: '2026-12-05T12:00:00.000Z',
      },
    ];

    const clinicalHandovers: ClinicalHandoverRecord[] = [
      {
        id: 'ho-1',
        handoverReference: 'HND-2026-0001',
        handoverType: 'Shift Handover',
        priority: 'Normal',
        branchId: 'branch-main',
        sourceBranchId: 'branch-main',
        destinationBranchId: 'branch-main',
        sourceDepartment: 'General Medicine',
        destinationDepartment: 'General Medicine',
        handoverDate: '2026-12-05',
        sourceStaffUid: 'user-01',
        sourceStaffName: 'Dr. Rajesh Sharma',
        sourceStaffRole: 'Doctor',
        receivingStaffUid: 'user-02',
        receivingStaffName: 'Dr. Ananya Rao',
        receivingStaffRole: 'Doctor',
        sbar: {
          situation: 'Evening OPD transition',
          background: '2 pending labs',
          assessment: 'Stable',
          recommendation: 'Review labs before 6 PM',
        },
        pendingItems: [],
        status: 'Acknowledged',
        acknowledgedAt: '2026-12-05T17:10:00.000Z',
        auditHistory: [],
        createdByUid: 'user-01',
        createdByName: 'Dr. Rajesh Sharma',
        createdAt: '2026-12-05T17:00:00.000Z',
        updatedByUid: 'user-02',
        updatedAt: '2026-12-05T17:10:00.000Z',
      } as unknown as ClinicalHandoverRecord,
      {
        id: 'ho-2',
        handoverReference: 'HND-2026-0002',
        handoverType: 'Shift Handover',
        priority: 'Urgent',
        branchId: 'branch-main',
        sourceBranchId: 'branch-main',
        destinationBranchId: 'branch-main',
        sourceDepartment: 'General Medicine',
        destinationDepartment: 'General Medicine',
        handoverDate: '2026-12-06',
        sourceStaffUid: 'user-01',
        sourceStaffName: 'Dr. Rajesh Sharma',
        sourceStaffRole: 'Doctor',
        receivingStaffUid: 'user-02',
        receivingStaffName: 'Dr. Ananya Rao',
        receivingStaffRole: 'Doctor',
        sbar: {
          situation: 'Pending review',
          background: 'OPD',
          assessment: 'Stable',
          recommendation: 'Check queue',
        },
        pendingItems: [],
        status: 'Submitted',
        auditHistory: [],
        createdByUid: 'user-01',
        createdByName: 'Dr. Rajesh Sharma',
        createdAt: '2026-12-06T17:00:00.000Z',
        updatedByUid: 'user-01',
        updatedAt: '2026-12-06T17:00:00.000Z',
      } as unknown as ClinicalHandoverRecord,
    ];

    const cleaningTasks: CleaningTaskRecord[] = [
      {
        id: 'cln-1',
        taskNumber: 'CLN-1',
        branchId: 'branch-main',
        department: 'General Medicine',
        areaName: 'OPD Room 1',
        areaType: 'Consultation Room',
        category: 'Routine',
        dueDate: '2026-12-05',
        status: 'Completed',
        verified: true,
        createdAt: '2026-12-05T08:00:00.000Z',
        updatedAt: '2026-12-05T09:00:00.000Z',
      } as unknown as CleaningTaskRecord,
      {
        id: 'cln-2',
        taskNumber: 'CLN-2',
        branchId: 'branch-main',
        department: 'General Medicine',
        areaName: 'OPD Room 2',
        areaType: 'Consultation Room',
        category: 'Routine',
        dueDate: '2026-12-06',
        status: 'Pending',
        verified: false,
        createdAt: '2026-12-06T08:00:00.000Z',
        updatedAt: '2026-12-06T08:00:00.000Z',
      } as unknown as CleaningTaskRecord,
    ];

    const ipcAudits: InfectionControlAuditRecord[] = [
      {
        id: 'ipc-1',
        auditNumber: 'IPCA-1',
        branchId: 'branch-main',
        department: 'General Medicine',
        scheduledDate: '2026-12-06',
        status: 'Completed',
        checklistItems: [
          { id: 'i1', category: 'Hand Hygiene', label: 'Sanitizer stocked', result: 'Pass' },
          { id: 'i2', category: 'PPE', label: 'Gloves stocked', result: 'Pass' },
        ],
        createdAt: '2026-12-06T08:00:00.000Z',
        updatedAt: '2026-12-06T10:00:00.000Z',
      } as unknown as InfectionControlAuditRecord,
    ];

    const complaints: PatientComplaintRecord[] = [
      {
        id: 'cmp-1',
        complaintNumber: 'CMP-1',
        patientId: 'pat-1',
        patientUid: 'pu-1',
        branchId: 'branch-main',
        categoryId: 'cat-1',
        categoryName: 'Wait Time',
        description: 'Delay at OPD desk',
        relatedServiceType: 'General Medicine' as never,
        submissionDate: '2026-12-05',
        priority: 'Medium',
        status: 'Resolved',
        reopenCount: 0,
        internalNotes: [],
        patientResponses: [],
        statusHistory: [],
        createdAt: '2026-12-05T10:00:00.000Z',
        updatedAt: '2026-12-05T14:00:00.000Z',
      },
      {
        id: 'cmp-2',
        complaintNumber: 'CMP-2',
        patientId: 'pat-2',
        patientUid: 'pu-2',
        branchId: 'branch-main',
        categoryId: 'cat-1',
        categoryName: 'Wait Time',
        description: 'Queue concern',
        relatedServiceType: 'General Medicine' as never,
        submissionDate: '2026-12-06',
        priority: 'Medium',
        status: 'Submitted',
        reopenCount: 0,
        internalNotes: [],
        patientResponses: [],
        statusHistory: [],
        createdAt: '2026-12-06T10:00:00.000Z',
        updatedAt: '2026-12-06T10:00:00.000Z',
      },
    ];

    const safetyCapas: PatientSafetyCapaRecord[] = [
      {
        id: 'pscapa-1',
        capaReference: 'CAPA-2026-0001',
        incidentId: 'inc-1',
        incidentReference: 'PSI-1',
        incidentCategory: 'Medication and dispensing incidents',
        branchId: 'branch-main',
        department: 'General Medicine',
        actionType: 'Corrective',
        priority: 'High',
        title: 'Double check labels',
        description: 'Check labels',
        responsiblePersonUid: 'user-01',
        responsiblePersonName: 'Dr. Rajesh Sharma',
        responsiblePersonRole: 'Doctor',
        dueDate: '2026-12-15',
        mandatoryForResolution: true,
        verificationMethod: 'Supervisor spot check',
        completionEvidenceRefs: [],
        approvalStatus: 'Approved',
        status: 'Verified',
        auditHistory: [],
        createdByUid: 'user-admin',
        createdByName: 'Clinic Admin',
        createdAt: '2026-12-05T10:00:00.000Z',
        updatedAt: '2026-12-06T10:00:00.000Z',
      },
    ];

    const qualityCapas: QualityCapaRecord[] = [
      {
        id: 'qcapa-1',
        capaCode: 'QCAPA-1',
        linkedType: 'Investigation',
        linkedId: 'inc-2',
        linkedCode: 'QINV-1',
        branchId: 'branch-main',
        department: 'General Medicine',
        title: 'Follow-up recall script',
        description: 'Standardize recall outreach log',
        completionCriteria: '100% follow-up log documented',
        priority: 'Medium',
        assignedToUid: 'user-01',
        assignedToName: 'Dr. Rajesh Sharma',
        assignedToRole: 'Doctor',
        targetDate: '2026-12-20',
        status: 'In Progress',
        escalated: false,
        immutableClosed: false,
        history: [],
        createdByUid: 'user-admin',
        createdByName: 'Clinic Admin',
        createdAt: '2026-12-06T10:00:00.000Z',
        updatedAt: '2026-12-06T10:00:00.000Z',
      },
    ];

    const results = calculateQualityIndicators({
      definitions,
      periodStart: '2026-12-01',
      periodEnd: '2026-12-10',
      branchId: 'branch-main',
      department: 'General Medicine',
      consultations,
      appointments: [],
      prescriptions: [] as PrescriptionRecord[],
      patients,
      patientAllergies: allergies,
      followUps,
      diagnosticResults,
      imagingReports,
      clinicalHandovers,
      cleaningTasks,
      infectionControlAudits: ipcAudits,
      patientComplaints: complaints,
      patientFeedback: [],
      patientSafetyCapas: safetyCapas,
      qualityCapas,
      doctors: DOCTORS,
    });

    const byKey = new Map(results.map((r) => [r.indicatorKey, r]));

    expect(byKey.get('patient_identification_compliance')?.numeratorCount).toBe(1);
    expect(byKey.get('patient_identification_compliance')?.denominatorCount).toBe(2);
    expect(byKey.get('patient_identification_compliance')?.actualValue).toBe(50);

    expect(byKey.get('clinical_documentation_completeness')?.actualValue).toBe(50);
    expect(byKey.get('prescription_review_compliance')?.actualValue).toBe(50);
    expect(byKey.get('allergy_documentation_completeness')?.actualValue).toBe(50);

    // Follow-ups: 1 completed / 2 active (cancelled excluded) = 50%
    expect(byKey.get('follow_up_completion_rates')?.numeratorCount).toBe(1);
    expect(byKey.get('follow_up_completion_rates')?.denominatorCount).toBe(2);
    expect(byKey.get('follow_up_completion_rates')?.actualValue).toBe(50);

    // Investigation reviews: (1 verified lab + 1 verified imaging) / (2 labs + 1 imaging) = 66.7%
    expect(byKey.get('investigation_result_review_completion')?.numeratorCount).toBe(2);
    expect(byKey.get('investigation_result_review_completion')?.denominatorCount).toBe(3);
    expect(byKey.get('investigation_result_review_completion')?.actualValue).toBe(66.7);

    // Handover acknowledgement: 1 / 2 = 50%
    expect(byKey.get('patient_handover_acknowledgement_rates')?.actualValue).toBe(50);

    // IPC compliance: (1 completed task + 2 pass audit items) / (2 tasks + 2 items) = 75%
    expect(byKey.get('infection_prevention_checklist_compliance')?.numeratorCount).toBe(3);
    expect(byKey.get('infection_prevention_checklist_compliance')?.denominatorCount).toBe(4);
    expect(byKey.get('infection_prevention_checklist_compliance')?.actualValue).toBe(75);

    // Feedback / Complaints resolution: 1 / 2 = 50%
    expect(byKey.get('patient_feedback_resolution_rates')?.actualValue).toBe(50);

    // CAPA closure: 1 verified safety CAPA / (1 safety + 1 quality CAPA) = 50%
    expect(byKey.get('patient_safety_action_closure_rates')?.numeratorCount).toBe(1);
    expect(byKey.get('patient_safety_action_closure_rates')?.denominatorCount).toBe(2);
    expect(byKey.get('patient_safety_action_closure_rates')?.actualValue).toBe(50);
  });

  it('handles zero-denominator periods safely without NaN or fabricated percentages', () => {
    const definitions = buildDefaultClinicalQualityIndicators();
    const emptyResults = calculateQualityIndicators({
      definitions,
      periodStart: '2026-01-01',
      periodEnd: '2026-01-05',
      branchId: 'branch-west',
      department: 'Dermatology',
      consultations: [],
      appointments: [],
      prescriptions: [],
      patients: [],
      patientAllergies: [],
      followUps: [],
      diagnosticResults: [],
      imagingReports: [],
      clinicalHandovers: [],
      cleaningTasks: [],
      infectionControlAudits: [],
      patientComplaints: [],
      patientFeedback: [],
      patientSafetyCapas: [],
      qualityCapas: [],
      doctors: DOCTORS,
    });

    expect(emptyResults.length).toBe(10);
    for (const r of emptyResults) {
      expect(r.denominatorCount).toBe(0);
      expect(r.zeroDenominator).toBe(true);
      expect(r.actualValue).toBeNull();
      expect(r.targetMet).toBeNull();
      expect(r.varianceFromTarget).toBeNull();
      expect(r.clinicDefinedTarget).toBe(true);
    }
  });

  it('restricts configurable targets and custom indicators to Admin only and maintains definition revision history', () => {
    expect(canActorConfigureIndicators(ACTOR_ADMIN)).toBe(true);
    expect(canActorConfigureIndicators(ACTOR_DOCTOR)).toBe(false);
    expect(canActorConfigureIndicators(ACTOR_PHARMACIST)).toBe(false);
    expect(canActorConfigureIndicators(ACTOR_ACCOUNTANT)).toBe(false);
    expect(canActorConfigureIndicators(ACTOR_PATIENT)).toBe(false);

    expect(() =>
      createIndicatorDefinition({
        actor: ACTOR_DOCTOR,
        name: 'Doctor Attempt',
        description: 'Should fail',
        category: 'Clinical Documentation',
        measurementDefinition: 'N/D',
        numeratorDefinition: 'N',
        denominatorDefinition: 'D',
        targetValue: 90,
        targetRationale: 'Clinic defined',
        dataSource: 'consultations',
      })
    ).toThrow(/Administrators/i);

    const created = createIndicatorDefinition({
      actor: ACTOR_ADMIN,
      name: 'OPD Turnaround Checklist Compliance',
      description: 'Percentage of operational audits compliant',
      category: 'Operational Quality',
      measurementDefinition: '(Compliant items / Scored items) * 100',
      numeratorDefinition: 'Compliant items',
      denominatorDefinition: 'Scored items',
      targetValue: 88,
      targetRationale: 'Internal OPD operational baseline.',
      dataSource: 'clinicalQualityAudits',
      existingCount: 10,
      nowIso: '2026-12-08T10:00:00.000Z',
    });
    expect(created.indicatorCode).toBe('CQI-2026-0011');
    expect(created.clinicDefinedTarget).toBe(true);
    expect(created.version).toBe(1);

    const updated = updateIndicatorDefinition({
      actor: ACTOR_ADMIN,
      existing: created,
      targetValue: 92,
      targetRationale: 'Tightened clinic operational target for Q1.',
      reason: 'Quarterly governance committee calibration',
      nowIso: '2026-12-09T10:00:00.000Z',
    });

    expect(updated.version).toBe(2);
    expect(updated.targetValue).toBe(92);
    expect(updated.definitionHistory.length).toBe(1);
    expect(updated.definitionHistory[0].previousTargetValue).toBe(88);
    expect(updated.definitionHistory[0].newTargetValue).toBe(92);
  });

  it('enforces audit workflow lifecycle, separation of duties, CAPA linkage, evidence key scrubbing, and closed immutability', () => {
    // Reject PII/secrets in storage keys
    expect(() =>
      sanitizeEvidenceStorageKeys(['quality-audits/patient_raj@example.com.pdf'])
    ).toThrow(/zero|no patient emails|sanitized/i);
    expect(() =>
      sanitizeEvidenceStorageKeys(['-----BEGIN RSA PRIVATE KEY-----ABC'])
    ).toThrow(/sanitized/i);
    expect(() => sanitizeEvidenceStorageKeys(['Bearer abcdefghijklmnop123456'])).toThrow(
      /sanitized/i
    );

    // Pharmacist can only plan Pharmacy process audits
    expect(canActorCreateAudit(ACTOR_PHARMACIST, 'Pharmacy process audits')).toBe(true);
    expect(canActorCreateAudit(ACTOR_PHARMACIST, 'Clinical documentation audits')).toBe(false);
    expect(canActorCreateAudit(ACTOR_RECEPTIONIST, 'Operational quality audits')).toBe(true);
    expect(canActorCreateAudit(ACTOR_RECEPTIONIST, 'Patient safety audits')).toBe(false);

    // Cannot assign same staff as auditor & reviewer
    expect(() =>
      createQualityAuditPlan({
        actor: ACTOR_DOCTOR,
        title: 'Self review check',
        auditType: 'Clinical documentation audits',
        branchId: 'branch-main',
        department: 'General Medicine',
        scheduledDate: '2026-12-10',
        periodStart: '2026-12-01',
        periodEnd: '2026-12-10',
        scopeSummary: '20 sample charts',
        auditorUid: ACTOR_DOCTOR.uid,
        auditorName: ACTOR_DOCTOR.name,
        auditorRole: 'Doctor',
        reviewerUid: ACTOR_DOCTOR.uid,
        reviewerName: ACTOR_DOCTOR.name,
        reviewerRole: 'Doctor',
      })
    ).toThrow(/separation of duties/i);

    let audit = createQualityAuditPlan({
      actor: ACTOR_DOCTOR,
      title: 'OPD Documentation Audit Dec 2026',
      auditType: 'Clinical documentation audits',
      branchId: 'branch-main',
      department: 'General Medicine',
      scheduledDate: '2026-12-10',
      periodStart: '2026-12-01',
      periodEnd: '2026-12-10',
      scopeSummary: 'Random sample of 15 OPD consultations',
      auditorUid: ACTOR_DOCTOR.uid,
      auditorName: ACTOR_DOCTOR.name,
      auditorRole: 'Doctor',
      reviewerUid: ACTOR_ADMIN.uid,
      reviewerName: ACTOR_ADMIN.name,
      reviewerRole: 'Admin',
      evidenceStorageKeys: ['quality-audits/2026-12/opd_sample_sheet.pdf'],
      existingCount: 2,
      nowIso: '2026-12-10T09:00:00.000Z',
    });

    expect(audit.status).toBe('Checklist Ready');
    expect(audit.auditCode).toBe('CQA-2026-0003');

    // Cannot submit while required checklist items remain Pending
    expect(() => submitAuditForReview({ actor: ACTOR_DOCTOR, audit })).toThrow(/required/i);

    // Evaluate checklist + add finding requiring CAPA without linking yet
    const evaluatedChecklist = audit.checklistItems.map((item, idx) => ({
      ...item,
      response: (idx === 0 ? 'Compliant' : 'Partial') as 'Compliant' | 'Partial',
      evidenceNote: 'Verified sample records without PII',
    }));

    expect(computeChecklistCompliancePct(evaluatedChecklist)).toBe(66.7);

    audit = updateAuditChecklistAndFindings({
      actor: ACTOR_DOCTOR,
      audit,
      checklistItems: evaluatedChecklist,
      findings: [
        {
          severity: 'Minor',
          summary: 'Missing follow-up interval in 2 charts',
          affectedProcess: 'OPD Consultation Closure',
          requiresCorrectiveAction: true,
        },
      ],
      nowIso: '2026-12-10T10:00:00.000Z',
    });
    expect(audit.status).toBe('In Progress');

    audit = submitAuditForReview({
      actor: ACTOR_DOCTOR,
      audit,
      nowIso: '2026-12-10T11:00:00.000Z',
    });
    expect(audit.status).toBe('Submitted for Review');

    // Auditor CANNOT self-review or self-approve
    expect(canActorReviewAudit(ACTOR_DOCTOR, audit)).toBe(false);
    expect(canActorApproveOrCloseAudit(ACTOR_DOCTOR, audit)).toBe(false);
    expect(() =>
      reviewQualityAudit({
        actor: ACTOR_DOCTOR,
        audit,
        decision: 'Reviewed',
        reviewerComments: 'Self check',
      })
    ).toThrow(/independent/i);

    // Independent Doctor 2 or Admin reviews & returns first, then reviews
    audit = reviewQualityAudit({
      actor: ACTOR_DOCTOR_2,
      audit,
      decision: 'Returned for Revision',
      reviewerComments: 'Please link CAPA or PDSA plan to FND-01.',
      nowIso: '2026-12-10T12:00:00.000Z',
    });
    expect(audit.status).toBe('Returned for Revision');

    // Link valid CAPA from patientSafetyCapas
    const validCapa: PatientSafetyCapaRecord = {
      id: 'pscapa-valid',
      capaReference: 'CAPA-2026-0099',
      incidentId: 'inc-1',
      incidentReference: 'PSI-1',
      incidentCategory: 'Clinical documentation incidents',
      branchId: 'branch-main',
      department: 'General Medicine',
      actionType: 'Corrective',
      priority: 'Moderate',
      title: 'Standardize follow-up interval',
      description: 'Checklist update',
      responsiblePersonUid: ACTOR_DOCTOR.uid,
      responsiblePersonName: ACTOR_DOCTOR.name,
      responsiblePersonRole: 'Doctor',
      dueDate: '2026-12-20',
      mandatoryForResolution: true,
      verificationMethod: 'Chart spot check',
      completionEvidenceRefs: [],
      approvalStatus: 'Pending',
      status: 'Open',
      auditHistory: [],
      createdByUid: ACTOR_ADMIN.uid,
      createdByName: ACTOR_ADMIN.name,
      createdAt: '2026-12-10T12:15:00.000Z',
      updatedAt: '2026-12-10T12:15:00.000Z',
    };

    // Unlinked CAPA ID must throw
    expect(() =>
      updateAuditChecklistAndFindings({
        actor: ACTOR_DOCTOR,
        audit,
        findings: [
          {
            ...audit.findings[0],
            linkedCapaId: 'non-existent-capa',
          },
        ],
        existingSafetyCapas: [validCapa],
      })
    ).toThrow(/does not exist/i);

    // Resubmit without linked CAPA -> Review -> Approve -> Closure blocked until CAPA/PDSA linked!
    audit = submitAuditForReview({ actor: ACTOR_DOCTOR, audit, nowIso: '2026-12-10T13:00:00.000Z' });
    audit = reviewQualityAudit({
      actor: ACTOR_ADMIN,
      audit,
      decision: 'Reviewed',
      reviewerComments: 'Evidence verified.',
      nowIso: '2026-12-10T14:00:00.000Z',
    });
    audit = approveQualityAudit({
      actor: ACTOR_ADMIN,
      audit,
      approvalNotes: 'Approved.',
      nowIso: '2026-12-10T15:00:00.000Z',
    });

    expect(() =>
      closeQualityAudit({
        actor: ACTOR_ADMIN,
        audit,
        closureNotes: 'Closing',
      })
    ).toThrow(/linked CAPA or PDSA improvement plan/i);

    // Admin links CAPA (Admin can edit Approved audit prior to Closed), then closes
    audit = updateAuditChecklistAndFindings({
      actor: ACTOR_ADMIN,
      audit,
      findings: [
        {
          ...audit.findings[0],
          linkedCapaId: validCapa.id,
        },
      ],
      existingSafetyCapas: [validCapa],
      nowIso: '2026-12-10T15:30:00.000Z',
    });

    audit = closeQualityAudit({
      actor: ACTOR_ADMIN,
      audit,
      closureNotes: 'CAPA linked and audit archived.',
      nowIso: '2026-12-10T16:00:00.000Z',
    });

    expect(audit.status).toBe('Closed');
    expect(audit.immutableClosed).toBe(true);
    expect(audit.auditHistory.length).toBeGreaterThanOrEqual(7);

    // Closed audit immutability check
    expect(canActorEditAuditRecord(ACTOR_ADMIN, audit)).toBe(false);
    expect(() =>
      updateAuditChecklistAndFindings({
        actor: ACTOR_ADMIN,
        audit,
        notes: 'Tamper attempt',
      })
    ).toThrow(/immutable/i);
  });

  it('tracks PDSA improvement plans, overdue detection, progress logs, versioned amendments, and verified closure', () => {
    let plan = createImprovementPlan({
      actor: ACTOR_DOCTOR,
      title: 'Standardize OPD Allergy Screening Confirmation',
      sourceType: 'Quality Indicator',
      linkedIndicatorId: 'cqi_def_allergy_doc',
      linkedIndicatorCode: 'CQI-2026-0004',
      linkedIndicatorName: 'Allergy Documentation Completeness',
      branchId: 'branch-main',
      department: 'General Medicine',
      identifiedOpportunity: 'Ensure NKA vs active allergy confirmation is recorded consistently.',
      objective: 'Reach clinic target of >= 90%',
      plannedAction: 'Add consultation sign-off prompt reminder.',
      responsibleUid: ACTOR_DOCTOR.uid,
      responsibleName: ACTOR_DOCTOR.name,
      responsibleRole: 'Doctor',
      dueDate: '2026-12-10',
      successMeasurement: '>= 90% compliance over 14 days',
      existingCount: 2,
      nowIso: '2026-12-01T09:00:00.000Z',
    });

    expect(plan.pdsaStage).toBe('Plan');
    expect(plan.versionNumber).toBe(1);
    expect(isImprovementPlanOverdue(plan, '2026-12-12')).toBe(true);
    expect(isImprovementPlanDueSoon(plan, '2026-12-08', 7)).toBe(true);

    plan = advancePdsaStage({
      actor: ACTOR_DOCTOR,
      plan,
      nextStage: 'Do',
      stageNotes: 'Rolled out OPD briefing with clinicians.',
      nowIso: '2026-12-03T10:00:00.000Z',
    });
    expect(plan.pdsaStage).toBe('Do');

    plan = addImprovementProgressUpdate({
      actor: ACTOR_DOCTOR,
      plan,
      progressPct: 60,
      summary: 'Week 1 check complete across 30 encounters.',
      evidenceStorageKeys: ['quality-pdsa/2026-12/allergy_check_week1.pdf'],
      nowIso: '2026-12-06T12:00:00.000Z',
    });
    expect(plan.progressUpdates.length).toBe(1);

    plan = amendImprovementPlanVersion({
      actor: ACTOR_ADMIN,
      plan,
      amendmentReason: 'Extended due date after holiday clinic schedule',
      dueDate: '2026-12-18',
      nowIso: '2026-12-09T10:00:00.000Z',
    });
    expect(plan.versionNumber).toBe(2);
    expect(plan.versionHistory.length).toBe(1);
    expect(plan.versionHistory[0].snapshot.dueDate).toBe('2026-12-10');
    expect(isImprovementPlanOverdue(plan, '2026-12-12')).toBe(false);

    plan = advancePdsaStage({
      actor: ACTOR_DOCTOR,
      plan,
      nextStage: 'Study',
      stageNotes: 'Reviewed post-intervention allergy documentation count manually.',
      nowIso: '2026-12-12T10:00:00.000Z',
    });
    plan = advancePdsaStage({
      actor: ACTOR_DOCTOR,
      plan,
      nextStage: 'Act',
      stageNotes: 'Adopted as standard OPD consultation workflow.',
      nowIso: '2026-12-14T10:00:00.000Z',
    });
    expect(plan.status).toBe('Verification Pending');

    // Receptionist or Pharmacist cannot verify & close PDSA plan
    expect(() =>
      verifyAndCloseImprovementPlan({
        actor: ACTOR_PHARMACIST,
        plan,
        closureDecision: 'Sustained & Closed',
        verificationNotes: 'Attempted',
      })
    ).toThrow(/Admin or Doctor/i);

    plan = verifyAndCloseImprovementPlan({
      actor: ACTOR_ADMIN,
      plan,
      closureDecision: 'Sustained & Closed',
      verificationNotes: 'Verified >= 90% sustained compliance in Dec 14 indicator calculation.',
      verificationEvidenceRefs: ['quality-pdsa/2026-12/allergy_closure_verify.pdf'],
      nowIso: '2026-12-15T10:00:00.000Z',
    });

    expect(plan.status).toBe('Closed');
    expect(plan.closureDecision).toBe('Sustained & Closed');
    expect(isImprovementPlanOverdue(plan, '2026-12-25')).toBe(false);
  });

  it('enforces Accountant aggregate-only boundaries, Patient block, zero-PII CSV exports, and notifications', () => {
    expect(canRoleAccessClinicalQualityModule(ACTOR_PATIENT)).toBe(false);
    expect(canRoleAccessClinicalQualityModule(ACTOR_ACCOUNTANT)).toBe(true);
    expect(canActorViewQualityAudits(ACTOR_ACCOUNTANT)).toBe(false);
    expect(canActorExportQualityReport(ACTOR_ACCOUNTANT, 'indicators')).toBe(true);
    expect(canActorExportQualityReport(ACTOR_ACCOUNTANT, 'audits')).toBe(false);
    expect(canActorExportQualityReport(ACTOR_ACCOUNTANT, 'plans')).toBe(false);

    expect(filterQualityAuditsForActor(INITIAL_CLINICAL_QUALITY_AUDITS, ACTOR_ACCOUNTANT)).toEqual(
      []
    );
    expect(
      filterImprovementPlansForActor(INITIAL_CLINICAL_QUALITY_PLANS, ACTOR_ACCOUNTANT)
    ).toEqual([]);

    // Seeded indicators computed with zero consultations
    const computed = calculateQualityIndicators({
      definitions: INITIAL_CLINICAL_QUALITY_INDICATORS,
      periodStart: '2026-12-01',
      periodEnd: '2026-12-31',
      branchId: 'all',
      department: 'all',
      consultations: [],
      appointments: [],
      prescriptions: [],
      patients: [],
      patientAllergies: [],
      followUps: [],
      diagnosticResults: [],
      imagingReports: [],
      clinicalHandovers: [],
      cleaningTasks: [],
      infectionControlAudits: [],
      patientComplaints: [],
      patientFeedback: [],
      patientSafetyCapas: [],
      qualityCapas: [],
      doctors: DOCTORS,
    });

    const accountantSummary = buildClinicalQualityDashboardSummary({
      actor: ACTOR_ACCOUNTANT,
      indicatorResults: computed,
      definitions: INITIAL_CLINICAL_QUALITY_INDICATORS,
      audits: INITIAL_CLINICAL_QUALITY_AUDITS,
      improvementPlans: INITIAL_CLINICAL_QUALITY_PLANS,
      branches: BRANCHES,
      todayIso: '2026-12-11',
    });
    expect(accountantSummary.authorized).toBe(true);
    expect(accountantSummary.accountantAggregateOnly).toBe(true);
    expect(accountantSummary.openAuditsCount).toBe(0);
    expect(accountantSummary.completedAuditSummaries).toEqual([]);

    const adminSummary = buildClinicalQualityDashboardSummary({
      actor: ACTOR_ADMIN,
      indicatorResults: computed,
      definitions: INITIAL_CLINICAL_QUALITY_INDICATORS,
      audits: INITIAL_CLINICAL_QUALITY_AUDITS,
      improvementPlans: INITIAL_CLINICAL_QUALITY_PLANS,
      branches: BRANCHES,
      todayIso: '2026-12-11',
    });
    expect(adminSummary.overdueImprovementPlansCount).toBeGreaterThanOrEqual(1);
    expect(adminSummary.completedAuditSummaries.length).toBeGreaterThanOrEqual(1);

    // Zero-PII CSV export scrubbing check
    const indicatorCsv = exportQualityIndicatorsCsv({
      actor: ACTOR_ACCOUNTANT,
      results: computed,
    });
    expect(indicatorCsv).toContain('CQI-2026-0001');
    expect(indicatorCsv).toContain('N/A (0 denominator)');

    expect(() =>
      exportQualityAuditSummariesCsv({
        actor: ACTOR_ACCOUNTANT,
        audits: INITIAL_CLINICAL_QUALITY_AUDITS,
      })
    ).toThrow(/Unauthorized/i);

    const scrubbedAudit = {
      ...INITIAL_CLINICAL_QUALITY_AUDITS[0],
      title: 'Audit covering SC-2026-1001 and test@patient.org 9876543210',
    };
    const auditCsv = exportQualityAuditSummariesCsv({
      actor: ACTOR_ADMIN,
      audits: [scrubbedAudit],
    });
    expect(auditCsv).not.toContain('SC-2026-1001');
    expect(auditCsv).not.toContain('test@patient.org');
    expect(auditCsv).not.toContain('9876543210');

    const plansCsv = exportImprovementPlansCsv({
      actor: ACTOR_ADMIN,
      plans: INITIAL_CLINICAL_QUALITY_PLANS,
      todayIso: '2026-12-11',
    });
    expect(plansCsv).toContain('CIP-2026-0001');

    // Notification scrubbing & role visibility
    const notif = createClinicalQualityNotification({
      type: 'cqi_improvement_overdue',
      recordId: 'cip_seed_002',
      referenceCode: 'CIP-2026-0002',
      branchId: 'branch-main',
      department: 'Pharmacy',
      recipientUid: ACTOR_PHARMACIST.uid,
      recipientRoles: ['Admin', 'Doctor', 'Pharmacist'],
      createdByUid: ACTOR_ADMIN.uid,
      details: 'Patient SC-2026-1001 phone 9876543210 follow-up overdue',
    });
    expect(notif.message).not.toContain('SC-2026-1001');
    expect(notif.message).not.toContain('9876543210');
    expect(canUserViewNotification(notif, ACTOR_PHARMACIST.uid, 'Pharmacist')).toBe(true);
    expect(canUserViewNotification(notif, ACTOR_ADMIN.uid, 'Admin')).toBe(false);
    expect(canUserViewNotification(notif, 'pat-1', undefined)).toBe(false);

    const roleWideNotif = createClinicalQualityNotification({
      type: 'cqi_target_missed',
      recordId: 'cqi_def_001',
      referenceCode: 'CQI-2026-0001',
      branchId: 'branch-main',
      recipientRoles: ['Admin', 'Doctor'],
      createdByUid: ACTOR_ADMIN.uid,
    });
    expect(canUserViewNotification(roleWideNotif, ACTOR_ADMIN.uid, 'Admin')).toBe(true);
    expect(canUserViewNotification(roleWideNotif, ACTOR_ACCOUNTANT.uid, 'Accountant')).toBe(false);
  });
});
