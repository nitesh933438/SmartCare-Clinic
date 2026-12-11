import { describe, expect, it } from 'vitest';
import {
  AdverseDrugReactionRecord,
  Appointment,
  ChronicConditionRecord,
  ClinicBranch,
  ClinicalCarePlanRecord,
  Consultation,
  CriticalResultAlert,
  DiagnosticOrder,
  DiagnosticResultRecord,
  DoctorSetting,
  FollowUpRecommendation,
  ImagingOrder,
  ImagingReportRecord,
  Medicine,
  MedicineBatch,
  Patient,
  PatientAllergyRecord,
  VisitClosureRecord,
} from '../../src/types/clinic';
import {
  assertDoctorAssignedToClinicalRecord,
  assertDoctorWorkspaceAccess,
  buildConsultationClinicalContext,
  buildConsultationDraftStorageKey,
  buildDoctorWorkspaceSnapshot,
  buildTemplateDraftPreview,
  canAccessDoctorWorkspace,
  clearLocalConsultationDraft,
  CLINICAL_TEMPLATE_CATEGORIES,
  computeDoctorProductivityMetrics,
  confirmConsultationPatientIdentity,
  createClinicalDocTemplate,
  DEFAULT_CLINICAL_DOC_TEMPLATES,
  detectConsultationRevisionConflict,
  DoctorWorkspaceActor,
  getPrescriptionMedicineAvailability,
  hasDuplicateConsultationFollowUp,
  loadLocalConsultationDraft,
  prepareNewConsultationFromAppointment,
  rejectDraftPrescriptionByDoctor,
  saveLocalConsultationDraft,
  updateClinicalDocTemplate,
  validateTemplateNoFabricatedFindings,
} from '../../src/lib/doctorWorkspace';

const BRANCHES: ClinicBranch[] = [
  {
    id: 'branch-main',
    code: 'MAIN',
    name: 'SmartCare Main Branch',
    address: '100 Clinic Road',
    phone: '+91-9811100001',
    email: 'main@smartcare.test',
    timezone: 'Asia/Kolkata',
    openingHours: '09:00',
    closingHours: '18:00',
    active: true,
    isDefault: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'branch-east',
    code: 'EAST',
    name: 'SmartCare East Annex',
    address: '200 East Avenue',
    phone: '+91-9811100002',
    email: 'east@smartcare.test',
    timezone: 'Asia/Kolkata',
    openingHours: '09:00',
    closingHours: '18:00',
    active: true,
    isDefault: false,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const DOCTORS: DoctorSetting[] = [
  {
    id: 'doc-1',
    name: 'Dr. Rajesh Sharma',
    department: 'General Internal Medicine',
    specialization: 'Internal Medicine',
    qualification: 'MD',
    registrationNumber: 'REG-1001',
    consultationFee: 500,
    workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    workingHours: '09:00-17:00',
    slotDurationMinutes: 15,
    maxDailyCapacity: 30,
    active: true,
    branchId: 'branch-main',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'doc-2',
    name: 'Dr. Meera Iyer',
    department: 'Pediatrics',
    specialization: 'Pediatrics',
    qualification: 'MD Pediatrics',
    registrationNumber: 'REG-1002',
    consultationFee: 600,
    workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    workingHours: '09:00-17:00',
    slotDurationMinutes: 15,
    maxDailyCapacity: 25,
    active: true,
    branchId: 'branch-east',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const ACTOR_DOCTOR_1: DoctorWorkspaceActor = {
  uid: 'uid-doc-1',
  name: 'Dr. Rajesh Sharma',
  role: 'Doctor',
  status: 'active',
  doctorId: 'doc-1',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const ACTOR_ADMIN: DoctorWorkspaceActor = {
  uid: 'uid-admin-1',
  name: 'Ananya Verma (Admin)',
  role: 'Admin',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main', 'branch-east'],
};

const ACTOR_RECEPTIONIST: DoctorWorkspaceActor = {
  uid: 'uid-rec-1',
  name: 'Kavita Frontdesk',
  role: 'Receptionist',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const PATIENT_1: Patient = {
  id: 'pat-1',
  patientId: 'SC-1001',
  name: 'Rohan Kulkarni',
  age: 42,
  gender: 'Male',
  phone: '+91-9800000001',
  address: '12 Lake View',
  bloodGroup: 'O+',
  registrationDate: '2026-01-10',
  lastVisit: '2026-01-10',
  allergies: [],
  emergencyContact: {
    name: 'Meera Kulkarni',
    phone: '+91-9800000099',
    relationship: 'Spouse',
  },
  branchId: 'branch-main',
  status: 'Active',
};

function makeConsultation(overrides: Partial<Consultation> = {}): Consultation {
  return {
    id: 'con-1',
    appointmentId: 'apt-1',
    patientId: 'pat-1',
    patientName: 'Rohan Kulkarni',
    doctorId: 'doc-1',
    doctorName: 'Dr. Rajesh Sharma',
    branchId: 'branch-main',
    date: '2026-06-15',
    vitals: { bloodPressure: '124/82', pulse: 78, temperature: 98.4, weight: 74, spo2: 98 },
    chiefComplaints: 'Fever and dry cough for 3 days',
    examinationNotes: 'Throat mild erythema, bilateral air entry clear on clinician auscultation',
    diagnosis: 'Acute Upper Respiratory Tract Infection',
    treatmentPlan: 'Rest, hydration, symptomatic antipyretic PRN',
    clinicalNotes: 'Reviewed hydration instructions.',
    followUpDays: 5,
    prescriptions: [
      {
        medicineId: 'med-para',
        medicineName: 'Paracetamol 500mg',
        dosage: '500mg',
        frequency: '1 tab SOS',
        duration: '3 days',
        instructions: 'After food if fever >= 100F',
      },
    ],
    prescriptionStatus: 'Draft',
    rxReviewStatus: 'Pending Review',
    documentationStatus: 'Completed',
    revisionNumber: 1,
    revisionHistory: [],
    startedAt: '2026-06-15T10:00:00.000Z',
    completedAt: '2026-06-15T10:15:00.000Z',
    updatedAt: '2026-06-15T10:15:00.000Z',
    ...overrides,
  };
}

function makeMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

describe('Phase 76 — Doctor Productivity, Clinical Documentation & Consultation Workspace', () => {
  it('1. Scopes Unified Doctor Workspace to assigned doctor & authorized branch only', () => {
    const appointments: Appointment[] = [
      {
        id: 'apt-doc1-wait',
        patientId: 'pat-1',
        patientName: 'Rohan Kulkarni',
        patientPhone: '+91-9800000001',
        doctorId: 'doc-1',
        doctorName: 'Dr. Rajesh Sharma',
        branchId: 'branch-main',
        department: 'General Internal Medicine',
        date: '2026-06-15',
        time: '10:00',
        type: 'Consultation',
        symptoms: 'Fever',
        fee: 500,
        status: 'Checked In',
        tokenNumber: 1,
      },
      {
        id: 'apt-doc2-east',
        patientId: 'pat-2',
        patientName: 'Sneha Nair',
        patientPhone: '+91-9800000002',
        doctorId: 'doc-2',
        doctorName: 'Dr. Meera Iyer',
        branchId: 'branch-east',
        department: 'Pediatrics',
        date: '2026-06-15',
        time: '10:15',
        type: 'Consultation',
        symptoms: 'Cough',
        fee: 600,
        status: 'Checked In',
        tokenNumber: 2,
      },
    ];

    const summary = buildDoctorWorkspaceSnapshot({
      actor: ACTOR_DOCTOR_1,
      appointments,
      consultations: [
        makeConsultation(),
        makeConsultation({
          id: 'con-doc2',
          doctorId: 'doc-2',
          doctorName: 'Dr. Meera Iyer',
          branchId: 'branch-east',
          patientName: 'Sneha Nair',
        }),
      ],
      diagnosticOrders: [],
      diagnosticResults: [],
      criticalResultAlerts: [],
      imagingOrders: [],
      imagingReports: [],
      followUps: [],
      visitClosures: [],
      doctors: DOCTORS,
      todayIso: '2026-06-15',
    });

    expect(summary.todaysAppointments.map((a) => a.id)).toEqual(['apt-doc1-wait']);
    expect(summary.awaitingConsultation).toHaveLength(1);
    expect(summary.draftPrescriptionsAwaitingReview.map((c) => c.id)).toEqual(['con-1']);
    expect(() =>
      assertDoctorAssignedToClinicalRecord({
        actor: ACTOR_DOCTOR_1,
        recordBranchId: 'branch-east',
        recordDoctorId: 'doc-2',
        recordDoctorName: 'Dr. Meera Iyer',
        doctors: DOCTORS,
      })
    ).toThrow(/Branch isolation denied|Assignment restriction/i);
  });

  it('2. Restricts Admin from impersonating Doctor Rx rejection while allowing Doctor access', () => {
    expect(canAccessDoctorWorkspace(ACTOR_ADMIN)).toBe(true);
    expect(canAccessDoctorWorkspace(ACTOR_DOCTOR_1)).toBe(true);

    const draftCons = makeConsultation({ prescriptionStatus: 'Draft' });
    expect(() =>
      rejectDraftPrescriptionByDoctor({
        actor: ACTOR_ADMIN,
        consultation: draftCons,
        rejectionReason: 'Admin cannot reject Rx',
      })
    ).toThrow(/Doctor/i);
  });

  it('3. Validates explicit patient identity confirmation and rejects mismatched IDs', () => {
    const ok = confirmConsultationPatientIdentity({
      actor: ACTOR_DOCTOR_1,
      patient: PATIENT_1,
      confirmedPatientCodeOrId: 'SC-1001',
      nowIso: '2026-06-15T09:58:00.000Z',
    });
    expect(ok.identityConfirmed).toBe(true);
    expect(ok.identityConfirmedByName).toBe('Dr. Rajesh Sharma');

    expect(() =>
      confirmConsultationPatientIdentity({
        actor: ACTOR_DOCTOR_1,
        patient: PATIENT_1,
        confirmedPatientCodeOrId: 'SC-9999',
      })
    ).toThrow(/Identity mismatch/i);
  });

  it('4. Keeps Read-Only Historical Context separate and never auto-copies old diagnoses or Rx into new consultation', () => {
    const priorConsultation = makeConsultation({
      id: 'con-old',
      date: '2026-02-01',
      diagnosis: 'Essential Hypertension',
      treatmentPlan: 'Low sodium diet + antihypertensive',
      prescriptions: [
        {
          medicineName: 'Amlodipine 5mg',
          dosage: '5mg',
          frequency: 'OD',
          duration: '30 days',
          instructions: 'Morning',
        },
      ],
    });
    const allergies: PatientAllergyRecord[] = [
      {
        id: 'alg-1',
        allergyReference: 'ALG-2026-0001',
        patientId: 'pat-1',
        patientCode: 'SC-1001',
        patientName: 'Rohan Kulkarni',
        substance: 'Penicillin',
        category: 'Medication',
        severity: 'Severe',
        reportedReaction: 'Urticaria',
        source: 'Clinical Observation',
        status: 'Doctor Verified',
        recordedByUid: 'uid-doc-1',
        recordedByName: 'Dr. Rajesh Sharma',
        recordedByRole: 'Doctor',
        history: [],
        createdAt: '2026-01-15T10:00:00.000Z',
        createdByUid: 'uid-doc-1',
        updatedAt: '2026-01-15T10:00:00.000Z',
      },
    ];
    const adrs: AdverseDrugReactionRecord[] = [];
    const chronics: ChronicConditionRecord[] = [
      {
        id: 'chr-1',
        conditionReference: 'CHR-2026-0001',
        patientId: 'pat-1',
        patientCode: 'SC-1001',
        patientName: 'Rohan Kulkarni',
        conditionName: 'Essential Hypertension',
        category: 'Hypertension',
        diagnosisReference: 'I10',
        status: 'Active Monitoring',
        dateRecorded: '2025-05-01',
        recordedByUid: 'uid-doc-1',
        recordedByName: 'Dr. Rajesh Sharma',
        recordedByRole: 'Doctor',
        branchId: 'branch-main',
        releaseToPatientPortal: true,
        history: [],
        createdAt: '2026-01-10T10:00:00.000Z',
        createdByUid: 'uid-doc-1',
        updatedAt: '2026-01-10T10:00:00.000Z',
      },
    ];
    const carePlans: ClinicalCarePlanRecord[] = [];
    const followUps: FollowUpRecommendation[] = [];
    const diagnosticOrders: DiagnosticOrder[] = [];
    const imagingOrders: ImagingOrder[] = [];
    const visitClosures: VisitClosureRecord[] = [];

    const context = buildConsultationClinicalContext({
      actor: ACTOR_DOCTOR_1,
      patient: PATIENT_1,
      consultations: [priorConsultation],
      patientAllergies: allergies,
      adverseDrugReactions: adrs,
      chronicConditions: chronics,
      carePlans,
      followUps,
      diagnosticOrders,
      imagingOrders,
      visitClosures,
    });

    expect(context.historicalConsultations).toHaveLength(1);
    expect(context.activeAllergies).toHaveLength(1);
    expect(context.chronicConditions).toHaveLength(1);
    expect(context.historicalSeparationNotice).toMatch(/read-only/i);

    const freshDraft = prepareNewConsultationFromAppointment({
      patient: PATIENT_1,
      doctorName: 'Dr. Rajesh Sharma',
      doctorId: 'doc-1',
    });
    expect(freshDraft.diagnosis).toBe('');
    expect(freshDraft.examinationNotes).toBe('');
    expect(freshDraft.treatmentPlan).toBe('');
    expect(freshDraft.clinicalNotes).toBe('');
    expect(freshDraft.prescriptions).toEqual([]);
  });

  it('5. Enforces Admin-only template governance, versioning, and anti-fabrication guardrails', () => {
    expect(CLINICAL_TEMPLATE_CATEGORIES).toHaveLength(5);
    expect(DEFAULT_CLINICAL_DOC_TEMPLATES.every((t) => t.nonFabricatedNotice)).toBe(true);

    // Reject Doctor trying to publish governance template
    expect(() =>
      createClinicalDocTemplate({
        actor: ACTOR_DOCTOR_1,
        name: 'Cardiac Follow-up Prompts',
        category: 'Follow-up consultation',
        description: 'Structured review prompts',
        fields: [
          {
            key: 'symptom_interval',
            label: 'Interval Symptoms',
            placeholder: 'Describe patient-reported interval changes',
            sectionType: 'examination',
          },
        ],
      })
    ).toThrow(/Admin/i);

    // Reject fabricated normal findings or diagnoses inside template definitions
    expect(() =>
      validateTemplateNoFabricatedFindings({
        name: 'Bad Template',
        description: 'Auto normal template',
        fields: [
          {
            key: 'exam',
            label: 'Physical Exam',
            placeholder: 'Normal heart sounds, lungs clear',
            sectionType: 'examination',
          },
        ],
      })
    ).toThrow(/fabricated/i);

    const created = createClinicalDocTemplate({
      actor: ACTOR_ADMIN,
      name: 'Preventive Adult Screening Prompts',
      category: 'Preventive check-up',
      description: 'Blank checklist prompts for preventive clinic visit',
      fields: [
        {
          key: 'screening_review',
          label: 'Screening Topics Discussed',
          placeholder: 'Document screenings reviewed...',
          sectionType: 'follow_up',
        },
      ],
      nowIso: '2026-06-01T08:00:00.000Z',
    });
    expect(created.version).toBe(1);
    expect(created.versionHistory).toHaveLength(1);

    const updated = updateClinicalDocTemplate({
      actor: ACTOR_ADMIN,
      existing: created,
      description: 'Updated preventive checklist prompts',
      changeNote: 'Added immunization prompt note',
      nowIso: '2026-06-10T09:00:00.000Z',
    });
    expect(updated.version).toBe(2);
    expect(updated.versionHistory).toHaveLength(2);
  });

  it('6. Initializes blank template structured section keys without injecting synthetic values', () => {
    const preview = buildTemplateDraftPreview({
      template: DEFAULT_CLINICAL_DOC_TEMPLATES[0],
    });
    expect(preview.templateId).toBe(DEFAULT_CLINICAL_DOC_TEMPLATES[0].id);
    expect(Object.values(preview.structuredSections).every((val) => val === '')).toBe(true);
  });

  it('7. Persists, recovers, and clears local consultation drafts cleanly', () => {
    const storage = makeMemoryStorage();
    const key = buildConsultationDraftStorageKey({
      doctorUid: 'uid-doc-1',
      patientId: 'pat-1',
      appointmentId: 'apt-1',
    });

    saveLocalConsultationDraft(
      {
        draftKey: key,
        doctorUid: 'uid-doc-1',
        doctorName: 'Dr. Rajesh Sharma',
        patientId: 'pat-1',
        appointmentId: 'apt-1',
        branchId: 'branch-main',
        vitals: { bloodPressure: '118/78', pulse: 72, temperature: 98.4, weight: 70, spo2: 99 },
        chiefComplaints: 'Headache',
        examinationNotes: 'Neuro intact',
        diagnosis: 'Tension-type headache',
        treatmentPlan: 'Hydration & ergonomics',
        clinicalNotes: 'Monitor frequency',
        followUpDays: 14,
        structuredSections: {},
        prescriptions: [],
        identityConfirmed: true,
        updatedAt: '2026-06-15T11:00:00.000Z',
      },
      storage
    );

    const recovered = loadLocalConsultationDraft(key, storage);
    expect(recovered?.diagnosis).toBe('Tension-type headache');
    expect(recovered?.identityConfirmed).toBe(true);

    clearLocalConsultationDraft(key, storage);
    expect(loadLocalConsultationDraft(key, storage)).toBeNull();
  });

  it('8. Detects concurrent consultation revision conflicts instead of silently overwriting', () => {
    const latest = makeConsultation({
      id: 'con-1',
      revisionNumber: 3,
      updatedAt: '2026-06-15T10:30:00.000Z',
      updatedByName: 'Dr. Rajesh Sharma',
    });

    const conflictByRev = detectConsultationRevisionConflict({
      latestSaved: latest,
      expectedRevisionNumber: 2,
      expectedUpdatedAt: '2026-06-15T10:15:00.000Z',
    });
    expect(conflictByRev.hasConflict).toBe(true);
    expect(conflictByRev.message).toMatch(/Revision #3/i);

    const conflictByTimestamp = detectConsultationRevisionConflict({
      latestSaved: latest,
      expectedRevisionNumber: 3,
      expectedUpdatedAt: '2026-06-15T10:20:00.000Z',
    });
    expect(conflictByTimestamp.hasConflict).toBe(true);

    const noConflict = detectConsultationRevisionConflict({
      latestSaved: latest,
      expectedRevisionNumber: 3,
      expectedUpdatedAt: '2026-06-15T10:30:00.000Z',
    });
    expect(noConflict.hasConflict).toBe(false);
  });

  it('9. Allows Doctor-only draft Rx rejection with documented reason and immutable revision snapshot', () => {
    const draft = makeConsultation({ prescriptionStatus: 'Draft', revisionNumber: 1 });

    expect(() =>
      rejectDraftPrescriptionByDoctor({
        actor: ACTOR_DOCTOR_1,
        consultation: draft,
        rejectionReason: 'no',
      })
    ).toThrow(/at least 4 characters/i);

    const rejected = rejectDraftPrescriptionByDoctor({
      actor: ACTOR_DOCTOR_1,
      consultation: draft,
      rejectionReason: 'Dose adjustment needed after reviewing renal function panel.',
      nowIso: '2026-06-15T10:40:00.000Z',
    });

    expect(rejected.prescriptionStatus).toBe('Draft');
    expect(rejected.rxReviewStatus).toBe('Rejected');
    expect(rejected.rxRejection?.rejected).toBe(true);
    expect(rejected.rxRejection?.rejectedByName).toBe('Dr. Rajesh Sharma');
    expect(rejected.revisionNumber).toBe(2);
    expect(rejected.revisionHistory).toHaveLength(1);
    expect(rejected.revisionHistory?.[0].editReason).toMatch(/Dose adjustment needed/);
  });

  it('10. Computes read-only pharmacy stock availability hints excluding recalled/expired batches', () => {
    const medicines: Medicine[] = [
      {
        id: 'med-1',
        name: 'Paracetamol 500mg',
        genericName: 'Paracetamol',
        category: 'Analgesics & Pain',
        manufacturer: 'SmartCare Pharma',
        unit: 'Tablet',
        batchNumber: 'B1',
        expiryDate: '2027-01-01',
        mrp: 20,
        sellingPrice: 18,
        purchasePrice: 10,
        stock: 50,
        reorderLevel: 15,
        rackLocation: 'A1',
        prescriptionRequired: false,
      },
      {
        id: 'med-2',
        name: 'Azithromycin 500mg',
        genericName: 'Azithromycin',
        category: 'Antibiotics',
        manufacturer: 'SmartCare Pharma',
        unit: 'Tablet',
        batchNumber: 'B2',
        expiryDate: '2027-01-01',
        mrp: 120,
        sellingPrice: 100,
        purchasePrice: 70,
        stock: 6,
        reorderLevel: 10,
        rackLocation: 'B2',
        prescriptionRequired: true,
      },
    ];
    const batches: MedicineBatch[] = [
      {
        id: 'batch-1',
        medicineId: 'med-1',
        medicineName: 'Paracetamol 500mg',
        batchNumber: 'B1',
        expiryDate: '2027-01-01',
        mrp: 20,
        sellingPrice: 18,
        purchasePrice: 10,
        stock: 40,
        unit: 'Tablet',
        rackLocation: 'A1',
        receivedDate: '2026-01-01',
        branchId: 'branch-main',
      },
      {
        id: 'batch-recalled',
        medicineId: 'med-1',
        medicineName: 'Paracetamol 500mg',
        batchNumber: 'B-REC',
        expiryDate: '2027-01-01',
        mrp: 20,
        sellingPrice: 18,
        purchasePrice: 10,
        stock: 100,
        unit: 'Tablet',
        rackLocation: 'A1',
        receivedDate: '2026-01-01',
        branchId: 'branch-main',
        recalled: true,
      },
    ];

    const hints = getPrescriptionMedicineAvailability({
      items: [
        { medicineId: 'med-1', medicineName: 'Paracetamol 500mg' },
        { medicineId: 'med-2', medicineName: 'Azithromycin 500mg' },
        { medicineName: 'Custom Compound XYZ' },
      ],
      medicines,
      medicineBatches: batches,
      branchId: 'branch-main',
      todayIso: '2026-06-15',
    });

    expect(hints[0].status).toBe('In Stock');
    expect(hints[0].availableStock).toBe(40);
    expect(hints[1].status).toBe('Low Stock');
    expect(hints[1].availableStock).toBe(6);
    expect(hints[2].status).toBe('Not in Formulary');
  });

  it('11. Surfaces pending lab/radiology reviews and unacknowledged critical alerts in workspace summary', () => {
    const diagOrders: DiagnosticOrder[] = [
      {
        id: 'dord-1',
        orderNumber: 'LAB-1001',
        patientId: 'pat-1',
        patientName: 'Rohan Kulkarni',
        consultationId: 'con-1',
        doctorId: 'doc-1',
        doctorName: 'Dr. Rajesh Sharma',
        orderingBranchId: 'branch-main',
        performingBranchId: 'branch-main',
        tests: [],
        clinicalReason: 'Fever panel',
        priority: 'Urgent',
        status: 'Completed',
        billingStatus: 'Billed',
        createdAt: '2026-06-15T09:30:00.000Z',
        createdByUid: 'uid-doc-1',
        createdByName: 'Dr. Rajesh Sharma',
        updatedAt: '2026-06-15T10:00:00.000Z',
      },
    ];
    const diagResults: DiagnosticResultRecord[] = [
      {
        id: 'dres-1',
        reportNumber: 'RPT-1',
        orderId: 'dord-1',
        orderNumber: 'LAB-1001',
        sampleId: 'SMP-1',
        patientId: 'pat-1',
        patientName: 'Rohan Kulkarni',
        consultationId: 'con-1',
        doctorId: 'doc-1',
        doctorName: 'Dr. Rajesh Sharma',
        orderingBranchId: 'branch-main',
        performingBranchId: 'branch-main',
        processingStatus: 'Completed',
        entries: [
          {
            testId: 't1',
            testCode: 'K',
            testName: 'Serum Potassium',
            parameterId: 'p1',
            parameterName: 'Potassium',
            value: '6.4',
            unit: 'mEq/L',
            referenceRangeConfigured: true,
            abnormalFlag: 'High',
          },
        ],
        processingHistory: [],
        verificationStatus: 'Unverified',
        isCritical: true,
        releasedToPatient: false,
        revisionNumber: 1,
        revisionHistory: [],
        createdAt: '2026-06-15T10:00:00.000Z',
        updatedAt: '2026-06-15T10:05:00.000Z',
      },
    ];
    const alerts: CriticalResultAlert[] = [
      {
        id: 'crit-1',
        alertNumber: 'CRIT-1',
        resultId: 'dres-1',
        reportNumber: 'RPT-1',
        orderId: 'dord-1',
        orderNumber: 'LAB-1001',
        sampleId: 'SMP-1',
        patientId: 'pat-1',
        patientName: 'Rohan Kulkarni',
        orderingBranchId: 'branch-main',
        performingBranchId: 'branch-main',
        doctorId: 'doc-1',
        doctorName: 'Dr. Rajesh Sharma',
        criticalBasis: 'Configured Clinical Rule',
        clinicalJustification: 'Potassium critically high',
        flaggedByUid: 'uid-lab-1',
        flaggedByName: 'Lab Tech',
        flaggedByRole: 'Admin',
        flaggedAt: '2026-06-15T10:05:00.000Z',
        status: 'Pending Acknowledgement',
        alertHistory: [],
        createdAt: '2026-06-15T10:05:00.000Z',
        updatedAt: '2026-06-15T10:05:00.000Z',
      },
    ];
    const imgOrders: ImagingOrder[] = [
      {
        id: 'iord-1',
        orderNumber: 'IMG-1001',
        patientId: 'pat-1',
        patientName: 'Rohan Kulkarni',
        consultationId: 'con-1',
        doctorId: 'doc-1',
        doctorName: 'Dr. Rajesh Sharma',
        orderingBranchId: 'branch-main',
        performingBranchId: 'branch-main',
        studies: [
          {
            testId: 'xray-1',
            testCode: 'CXR',
            testName: 'Chest X-Ray PA',
            modality: 'X-Ray',
            bodyRegion: 'Chest',
            preparationInstructions: 'None',
            turnaroundHours: 4,
            unitPrice: 500,
            taxPercent: 0,
          },
        ],
        clinicalIndication: 'Persistent cough',
        priority: 'Routine',
        status: 'Report Drafted',
        workflowHistory: [],
        billingStatus: 'Billed',
        createdAt: '2026-06-15T09:40:00.000Z',
        createdByUid: 'uid-doc-1',
        createdByName: 'Dr. Rajesh Sharma',
        updatedAt: '2026-06-15T10:15:00.000Z',
      },
    ];
    const imgReports: ImagingReportRecord[] = [
      {
        id: 'irpt-1',
        reportNumber: 'IRPT-1',
        orderId: 'iord-1',
        orderNumber: 'IMG-1001',
        patientId: 'pat-1',
        patientName: 'Rohan Kulkarni',
        consultationId: 'con-1',
        doctorId: 'doc-1',
        doctorName: 'Dr. Rajesh Sharma',
        modality: 'X-Ray',
        studySummary: 'Chest X-Ray PA',
        bodyRegion: 'Chest',
        orderingBranchId: 'branch-main',
        performingBranchId: 'branch-main',
        findings: 'Pending radiologist verification',
        impression: 'Draft',
        verificationStatus: 'Draft',
        authoredByUid: 'uid-rad-1',
        authoredByName: 'Imaging Tech',
        authoredByRole: 'Admin',
        authoredAt: '2026-06-15T10:15:00.000Z',
        releasedToPatient: false,
        revisionNumber: 1,
        revisionHistory: [],
        createdAt: '2026-06-15T10:15:00.000Z',
        updatedAt: '2026-06-15T10:15:00.000Z',
      },
    ];

    const summary = buildDoctorWorkspaceSnapshot({
      actor: ACTOR_DOCTOR_1,
      appointments: [],
      consultations: [],
      diagnosticOrders: diagOrders,
      diagnosticResults: diagResults,
      criticalResultAlerts: alerts,
      imagingOrders: imgOrders,
      imagingReports: imgReports,
      followUps: [],
      visitClosures: [],
      doctors: DOCTORS,
      todayIso: '2026-06-15',
    });

    expect(summary.workloadSummary.pendingResultReviewCount).toBe(2);
    expect(summary.workloadSummary.criticalAlertsPendingCount).toBe(1);
    expect(summary.pendingDiagnosticReviews.map((i) => i.consultationId)).toEqual(['con-1', 'con-1']);
  });

  it('12. Prevents duplicate consultation follow-up entries on the same consultation, date, and department', () => {
    const existingFollowUps: FollowUpRecommendation[] = [
      {
        id: 'fu-1',
        patientId: 'pat-1',
        patientName: 'Rohan Kulkarni',
        consultationId: 'con-1',
        doctorId: 'doc-1',
        doctorName: 'Dr. Rajesh Sharma',
        department: 'General Internal Medicine',
        recommendedDate: '2026-06-22',
        reason: 'Re-check temperature and cough resolution',
        status: 'Pending',
        doctorApproved: true,
        createdAt: '2026-06-15T10:20:00.000Z',
        createdByUid: 'uid-doc-1',
        createdByName: 'Dr. Rajesh Sharma',
        updatedAt: '2026-06-15T10:20:00.000Z',
      },
    ];

    expect(
      hasDuplicateConsultationFollowUp({
        existingFollowUps,
        consultationId: 'con-1',
        recommendedDate: '2026-06-22',
        department: 'general internal medicine',
      })
    ).toBe(true);

    expect(
      hasDuplicateConsultationFollowUp({
        existingFollowUps,
        consultationId: 'con-1',
        recommendedDate: '2026-06-29',
        department: 'General Internal Medicine',
      })
    ).toBe(false);
  });

  it('13. Computes non-punitive operational productivity metrics using real timestamps or null when unavailable', () => {
    const withTimestamps = makeConsultation({
      id: 'con-1',
      startedAt: '2026-06-15T10:00:00.000Z',
      completedAt: '2026-06-15T10:20:00.000Z',
    });
    const withoutTimestamps = makeConsultation({
      id: 'con-2',
      startedAt: undefined,
      completedAt: undefined,
      approvedAt: undefined,
      documentationStatus: 'Draft',
    });

    const metricsWith = computeDoctorProductivityMetrics({
      actor: ACTOR_DOCTOR_1,
      appointments: [],
      consultations: [withTimestamps, withoutTimestamps],
      diagnosticOrders: [],
      diagnosticResults: [],
      imagingOrders: [],
      imagingReports: [],
      followUps: [],
      doctors: DOCTORS,
      branches: BRANCHES,
      startDate: '2026-06-01',
      endDate: '2026-06-30',
    });

    expect(metricsWith.consultationsCompleted).toBe(1);
    expect(metricsWith.documentationPending).toBe(1);
    expect(metricsWith.averageConsultationMinutes).toBe(20);
    expect(metricsWith.durationSampleCount).toBe(1);
    expect(metricsWith.durationUnavailableCount).toBe(1);
    expect(metricsWith.methodologyDisclaimer).toMatch(/never be used to score or rank doctors/i);

    const metricsNull = computeDoctorProductivityMetrics({
      actor: ACTOR_DOCTOR_1,
      appointments: [],
      consultations: [withoutTimestamps],
      diagnosticOrders: [],
      diagnosticResults: [],
      imagingOrders: [],
      imagingReports: [],
      followUps: [],
      doctors: DOCTORS,
      branches: BRANCHES,
      startDate: '2026-06-01',
      endDate: '2026-06-30',
    });
    expect(metricsNull.averageConsultationMinutes).toBeNull();
  });

  it('14. Blocks non-clinical roles from accessing Doctor Workspace functions', () => {
    expect(canAccessDoctorWorkspace(ACTOR_RECEPTIONIST)).toBe(false);
    expect(() => assertDoctorWorkspaceAccess(ACTOR_RECEPTIONIST, 'branch-main')).toThrow(/Access denied/i);
    expect(() =>
      buildDoctorWorkspaceSnapshot({
        actor: ACTOR_RECEPTIONIST,
        appointments: [],
        consultations: [],
        diagnosticOrders: [],
        diagnosticResults: [],
        criticalResultAlerts: [],
        imagingOrders: [],
        imagingReports: [],
        followUps: [],
        visitClosures: [],
        todayIso: '2026-06-15',
      })
    ).toThrow(/Unauthorized/i);
  });
});
