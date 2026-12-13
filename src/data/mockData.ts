import {
  EmergencyCartRecord,
  EmergencyCartTemplateItem,
  EmergencyCartInspectionRecord,
  EmergencyReplenishmentRequestRecord,
  EmergencyCartSealEventRecord,
  EmergencyComplianceAuditRecord,
  EmergencyResponseEventRecord,
  EmergencyResponseTimelineEntry,
  EmergencyPostIncidentReviewRecord,
  Patient,
  Consultation,
  FollowUpRecommendation,
  FollowUpRecallAttempt,
  ClinicAssetRecord,
  ServiceVendorRecord,
  MaintenanceRequestRecord,
  WorkOrderRecord,
  ClinicalKnowledgeDocument,
  ClinicalHandoverRecord,
  ClinicalQualityAuditRecord,
  ClinicalQualityImprovementPlan,
  PatientSafetyAlert,
  PatientSafetyIncidentRecord,
  PatientSafetyCapaRecord,
  StaffMember,
  AuthUser,
} from '../types/clinic';

export const DEMO_USERS: AuthUser[] = [
  { id: 'user-01', name: 'Dr. Rajesh Sharma', email: 'rajesh.sharma@smartcare.test', role: 'Doctor', branchId: 'branch-main' },
  { id: 'user-admin', name: 'Clinic Admin', email: 'nitesh933438@gmail.com', role: 'Admin', branchId: 'branch-main' },
  { id: 'user-pharm-1', name: 'Priya Nair', email: 'priya.nair@smartcare.test', role: 'Pharmacist', branchId: 'branch-main' },
];

export const INITIAL_PATIENTS: Patient[] = [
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
    emergencyContact: { name: 'Pooja Mehta', phone: '9810000099' },
  },
];

export const INITIAL_STAFF: StaffMember[] = [
  {
    id: 'staff-1',
    employeeId: 'EMP-001',
    name: 'Dr. Rajesh Sharma',
    role: 'Doctor',
    designation: 'Senior Physician',
    department: 'General Medicine',
    email: 'rajesh.sharma@smartcare.test',
    branchId: 'branch-main',
    employmentStatus: 'Active',
  },
];

export const INITIAL_CONSULTATIONS: Consultation[] = [];
export const INITIAL_FOLLOW_UPS: FollowUpRecommendation[] = [];
export const INITIAL_FOLLOW_UP_RECALLS: FollowUpRecallAttempt[] = [];
export const INITIAL_CLINIC_ASSETS: ClinicAssetRecord[] = [];
export const INITIAL_SERVICE_VENDORS: ServiceVendorRecord[] = [];
export const INITIAL_MAINTENANCE_REQUESTS: MaintenanceRequestRecord[] = [];
export const INITIAL_WORK_ORDERS: WorkOrderRecord[] = [];
export const INITIAL_CLINICAL_KNOWLEDGE_DOCS: ClinicalKnowledgeDocument[] = [];
export const INITIAL_CLINICAL_HANDOVERS: ClinicalHandoverRecord[] = [];
export const INITIAL_CLINICAL_QUALITY_AUDITS: ClinicalQualityAuditRecord[] = [];
export const INITIAL_CLINICAL_QUALITY_INDICATORS: any[] = [];
export const INITIAL_CLINICAL_QUALITY_PLANS: ClinicalQualityImprovementPlan[] = [];
export const INITIAL_PATIENT_SAFETY_ALERTS: PatientSafetyAlert[] = [];
export const INITIAL_PATIENT_SAFETY_INCIDENTS: PatientSafetyIncidentRecord[] = [];
export const INITIAL_PATIENT_SAFETY_CAPAS: PatientSafetyCapaRecord[] = [];

export const mockClinicalGovernancePolicies: any[] = [];
export const mockGovernanceCommittees: any[] = [];
export const mockCommitteeMeetings: any[] = [];
export const mockInternalComplianceReviews: any[] = [];
export const mockStaffPolicyAcknowledgements: any[] = [];
export const mockGovernanceActions: any[] = [];

// Phase 95
export const INITIAL_EMERGENCY_CARTS: EmergencyCartRecord[] = [
  {
    id: 'cart_01',
    cartCode: 'CART-ER-01',
    cartName: 'Main Emergency Crash Cart Bay 1',
    cartType: 'Adult Emergency',
    branchId: 'branch-main',
    department: 'Emergency',
    physicalLocation: 'ER Resuscitation Room A',
    assignedStaffUid: 'staff-3',
    assignedStaffName: 'Sandeep Biomed',
    status: 'Sealed',
    sealNumber: 'SEAL-2026-9001',
    sealedAt: '2026-11-20T08:30:00.000Z',
    sealedByUid: 'staff-3',
    sealedByName: 'Sandeep Biomed',
    lastInspectionDate: '2026-11-20',
    nextInspectionDueDate: '2026-12-20',
    lastInspectionResult: 'Passed',
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2026-11-20T08:30:00.000Z',
  },
];

export const INITIAL_EMERGENCY_CART_TEMPLATES: EmergencyCartTemplateItem[] = [
  {
    id: 'tpl_01',
    cartType: 'Adult Emergency',
    itemType: 'Medicine',
    itemName: 'Epinephrine Injection 1mg/1ml',
    itemCode: 'MED-EPI-01',
    requiredQuantity: 10,
    unit: 'amps',
    criticalLevel: 'Critical Life-Saving',
  },
];

export const INITIAL_EMERGENCY_INSPECTIONS: EmergencyCartInspectionRecord[] = [];
export const INITIAL_EMERGENCY_REPLENISHMENTS: EmergencyReplenishmentRequestRecord[] = [];
export const INITIAL_EMERGENCY_SEAL_EVENTS: EmergencyCartSealEventRecord[] = [];
export const INITIAL_EMERGENCY_AUDITS: EmergencyComplianceAuditRecord[] = [];

// Phase 96 Mock Data
export const INITIAL_EMERGENCY_EVENTS: EmergencyResponseEventRecord[] = [
  {
    id: 'emrg_mock_01',
    eventCode: 'CODE-2026-0001',
    category: 'Code Blue - Cardiac/Respiratory Arrest',
    severity: 'Critical',
    branchId: 'branch-main',
    department: 'Emergency & Triage',
    location: 'Resuscitation Bay 1',
    eventDateTime: '2026-12-10T14:20:00.000Z',
    status: 'Stabilized',
    escalationLevel: 'Level 2 - Branch-wide Team',
    coordinatorUid: 'user-01',
    coordinatorName: 'Dr. Rajesh Sharma',
    coordinatorRole: 'Doctor',
    summary: 'Adult sudden cardiac arrest in OPD triage area. High quality CPR and single defibrillation delivered.',
    isPatientRelated: true,
    patientId: 'patient_01',
    patientName: 'Aarav Patel',
    linkedCrashCartId: 'cart_01',
    linkedCrashCartCode: 'CART-ER-01',
    responseTeam: [
      {
        id: 'tm_01',
        staffUid: 'user-01',
        staffName: 'Dr. Rajesh Sharma',
        staffRole: 'Doctor',
        assignedRole: 'Team Lead',
        status: 'On Scene',
        onSceneAt: '2026-12-10T14:21:00.000Z',
      },
      {
        id: 'tm_02',
        staffUid: 'user-admin',
        staffName: 'Clinic Admin',
        staffRole: 'Admin',
        assignedRole: 'Runner / Logistics',
        status: 'On Scene',
        onSceneAt: '2026-12-10T14:22:00.000Z',
      },
    ],
    acknowledgedAt: '2026-12-10T14:20:45.000Z',
    acknowledgedByUid: 'user-01',
    acknowledgedByName: 'Dr. Rajesh Sharma',
    stabilizedAt: '2026-12-10T14:38:00.000Z',
    stabilizedByUid: 'user-01',
    createdAt: '2026-12-10T14:20:00.000Z',
    updatedAt: '2026-12-10T14:38:00.000Z',
  },
];

export const INITIAL_EMERGENCY_TIMELINES: EmergencyResponseTimelineEntry[] = [
  {
    id: 'tl_mock_01',
    eventId: 'emrg_mock_01',
    eventCode: 'CODE-2026-0001',
    branchId: 'branch-main',
    entryType: 'Reported',
    description: 'Code Blue (Critical) reported in Resuscitation Bay 1 by triage receptionist.',
    actorUid: 'user-01',
    actorName: 'Dr. Rajesh Sharma',
    actorRole: 'Doctor',
    timestamp: '2026-12-10T14:20:00.000Z',
    createdAt: '2026-12-10T14:20:00.000Z',
  },
  {
    id: 'tl_mock_02',
    eventId: 'emrg_mock_01',
    eventCode: 'CODE-2026-0001',
    branchId: 'branch-main',
    entryType: 'Acknowledged',
    description: 'Dr. Rajesh Sharma acknowledged and took role of resuscitation Team Lead.',
    actorUid: 'user-01',
    actorName: 'Dr. Rajesh Sharma',
    actorRole: 'Doctor',
    timestamp: '2026-12-10T14:20:45.000Z',
    createdAt: '2026-12-10T14:20:45.000Z',
  },
  {
    id: 'tl_mock_03',
    eventId: 'emrg_mock_01',
    eventCode: 'CODE-2026-0001',
    branchId: 'branch-main',
    entryType: 'Cart / Equipment Deployed',
    description: 'Main ER Crash Cart (CART-ER-01) deployed to bedside; seal verified.',
    actorUid: 'user-01',
    actorName: 'Dr. Rajesh Sharma',
    actorRole: 'Doctor',
    timestamp: '2026-12-10T14:21:30.000Z',
    createdAt: '2026-12-10T14:21:30.000Z',
  },
  {
    id: 'tl_mock_04',
    eventId: 'emrg_mock_01',
    eventCode: 'CODE-2026-0001',
    branchId: 'branch-main',
    entryType: 'Stabilization',
    description: 'ROSC achieved at 18 minutes. Sinus rhythm confirmed. Patient stable.',
    actorUid: 'user-01',
    actorName: 'Dr. Rajesh Sharma',
    actorRole: 'Doctor',
    timestamp: '2026-12-10T14:38:00.000Z',
    createdAt: '2026-12-10T14:38:00.000Z',
  },
];

export const INITIAL_EMERGENCY_REVIEWS: EmergencyPostIncidentReviewRecord[] = [
  {
    id: 'pir_mock_01',
    reviewCode: 'PIR-2026-0001',
    eventId: 'emrg_mock_01',
    eventCode: 'CODE-2026-0001',
    branchId: 'branch-main',
    status: 'Approved',
    eventSummary: 'Rapid response to sudden cardiac arrest in OPD triage area. Effective CPR and defibrillation resulted in successful ROSC.',
    timelineReviewNotes: 'First compression at 40s; defibrillator rhythm check at 2m 15s; shock delivered at 3m.',
    resourceAvailabilityNotes: 'Main ER Crash Cart was intact and fully sealed with valid unexpired drugs.',
    communicationCoordinationNotes: 'Paging alert system worked promptly without audio lag.',
    contributingOperationalFactors: 'Triage crowding slightly hindered cart transit from room corridor.',
    lessonsLearned: 'Keep dedicated emergency cart corridor unobstructed during peak morning rush.',
    recommendations: [
      {
        id: 'rec_mock_01',
        recommendation: 'Paint high-visibility yellow floor boundary for emergency cart route.',
        actionType: 'Facility Adjustment',
        assignedOwnerUid: 'user-admin',
        assignedOwnerName: 'Clinic Admin',
        dueDate: '2026-12-25',
        status: 'In Progress',
      },
    ],
    leadReviewerUid: 'user-01',
    leadReviewerName: 'Dr. Rajesh Sharma',
    submittedAt: '2026-12-11T10:00:00.000Z',
    approvedByUid: 'user-admin',
    approvedByName: 'Clinic Admin',
    approvedAt: '2026-12-11T16:30:00.000Z',
    approvalNotes: 'Clinical and operational recommendations approved for immediate facility execution.',
    createdAt: '2026-12-11T09:30:00.000Z',
    updatedAt: '2026-12-11T16:30:00.000Z',
  },
];

export const INITIAL_MEDICINES = [];
export const INITIAL_INVOICES = [];
export const INITIAL_PAYMENTS = [];
export const INITIAL_REFUNDS = [];
export const INITIAL_APPOINTMENTS = [];
export const INITIAL_SUPPLIERS = [];
export const INITIAL_PURCHASES = [];
export const INITIAL_EXPENSES = [];
export const INITIAL_EXPENSE_APPROVALS = [];
export const INITIAL_SALARY_PAYMENTS = [];
export const INITIAL_SUPPLIER_PAYMENTS = [];
export const INITIAL_INVITATIONS = [];
export const INITIAL_AUDIT_LOGS = [];
export const INITIAL_DUTY_SCHEDULES = [];
export const INITIAL_ATTENDANCE_RECORDS = [];
export const INITIAL_LEAVE_REQUESTS = [];
export const INITIAL_PATIENT_COMM_PREFERENCES = [];
export const INITIAL_PATIENT_CONSENTS = [];
export const INITIAL_PATIENT_CONSENT_HISTORY = [];
export const INITIAL_COMMUNICATION_HISTORY = [];
export const DEMO_SEED_DOCUMENT_LABELS = [];
export const INITIAL_PATIENT_DOCUMENTS = [];
export const INITIAL_PATIENT_DOCUMENT_EVENTS = [];
export const INITIAL_DIAGNOSTIC_TESTS = [];
export const INITIAL_DIAGNOSTIC_PACKAGES = [];
export const INITIAL_DIAGNOSTIC_ORDERS = [];
export const INITIAL_DIAGNOSTIC_SAMPLES = [];
export const INITIAL_DIAGNOSTIC_RESULTS = [];
export const INITIAL_DIAGNOSTIC_QC_CONFIGS = [];
export const INITIAL_DIAGNOSTIC_QC_RECORDS = [];
export const INITIAL_CRITICAL_RESULT_ALERTS = [];
export const INITIAL_CRITICAL_ESCALATION_POLICY = {};
export const INITIAL_IMAGING_TESTS = [];
export const INITIAL_IMAGING_ORDERS = [];
export const INITIAL_IMAGING_APPOINTMENTS = [];
export const INITIAL_IMAGING_REPORTS = [];
export const INITIAL_SPECIALIST_DIRECTORY = [];
export const INITIAL_CLINICAL_REFERRALS = [];
export const INITIAL_CLINICAL_CARE_PLANS = [];
export const INITIAL_PROCEDURE_CATALOGUE = [];
export const INITIAL_CLINICAL_PROCEDURES = [];
export const INITIAL_VACCINE_BATCHES = [];
export const INITIAL_VACCINE_CATALOGUE = [];
export const INITIAL_VACCINATION_RECORDS = [];
export const INITIAL_FEEDBACK_CONFIG = {};
export const INITIAL_COMPLAINT_CATEGORIES = [];
export const INITIAL_COMPLAINT_ESCALATION_POLICIES = [];
export const INITIAL_PATIENT_FEEDBACK = [];
export const INITIAL_PATIENT_COMPLAINTS = [];
export const INITIAL_CERTIFICATE_TEMPLATES = [];
export const INITIAL_MEDICAL_CERTIFICATES = [];
export const INITIAL_CERTIFICATE_VERIFICATIONS = [];
export const INITIAL_EXTERNAL_RECORDS = [];
export const INITIAL_PATIENT_ALLERGIES = [];
export const INITIAL_ADRS = [];
export const INITIAL_CHRONIC_CONDITIONS = [];
export const INITIAL_MONITORING_PLANS = [];
export const INITIAL_CHRONIC_REVIEWS = [];
export const INITIAL_SELF_MEASUREMENTS = [];
export const INITIAL_CLINICAL_SAFETY_OBSERVATIONS = [];
export const INITIAL_QA_CHECKLIST_TEMPLATES = [];
export const INITIAL_QA_CASES = [];
export const INITIAL_WORKFLOW_TASKS = [];
export const INITIAL_VISIT_CLOSURES = [];
export const INITIAL_DISCHARGE_SUMMARIES = [];
export const INITIAL_WASTE_CATEGORIES = [];
export const INITIAL_WASTE_STORAGE_LOCATIONS = [];
export const INITIAL_WASTE_AGENCIES = [];
export const INITIAL_WASTE_COLLECTIONS = [];
export const INITIAL_WASTE_HANDOVERS = [];
export const INITIAL_WASTE_DISPOSALS = [];
export const INITIAL_WASTE_CHECKLISTS = [];
export const INITIAL_WASTE_EXCEPTIONS = [];
export const INITIAL_EMERGENCY_PROFILES = [];
export const INITIAL_EMERGENCY_EQUIPMENT = [];
export const INITIAL_FIRE_SAFETY_INSPECTIONS = [];
export const INITIAL_EMERGENCY_INCIDENTS = [];
export const INITIAL_EMERGENCY_DRILLS = [];
export const INITIAL_STAFF_SAFETY_TRAINING = [];
export const INITIAL_SAFETY_CORRECTIVE_ACTIONS = [];
export const INITIAL_IPC_POLICIES = [];
export const INITIAL_IPC_HAND_HYGIENE = [];
export const INITIAL_IPC_CLEANING_SCHEDULES = [];
export const INITIAL_IPC_CLEANING_TASKS = [];
export const INITIAL_IPC_EQUIPMENT_DISINFECTIONS = [];
export const INITIAL_IPC_INCIDENTS = [];
export const INITIAL_IPC_CORRECTIVE_ACTIONS = [];
export const INITIAL_IPC_STAFF_TRAINING = [];
export const INITIAL_IPC_AUDITS = [];
export const INITIAL_QUALITY_INDICATORS = [];
export const INITIAL_QUALITY_INDICATOR_RESULTS = [];
export const INITIAL_SAFETY_INVESTIGATIONS = [];
export const INITIAL_QUALITY_CAPAS = [];
export const INITIAL_QUALITY_PROJECTS = [];
export const INITIAL_QUALITY_MANAGEMENT_REVIEWS = [];
export const INITIAL_LEGAL_DOCUMENT_CATEGORIES = [];
export const INITIAL_LEGAL_DOCUMENTS = [];
export const INITIAL_LEGAL_RENEWAL_TASKS = [];
export const INITIAL_REGULATORY_REQUIREMENTS = [];
export const INITIAL_PROCUREMENT_APPROVAL_POLICIES = [];
export const INITIAL_PROCUREMENT_BUDGETS = [];
export const INITIAL_PROCUREMENT_REQUESTS = [];
export const INITIAL_PROCUREMENT_QUOTATIONS = [];
export const INITIAL_VENDOR_OBSERVATIONS = [];
export const INITIAL_CASH_REGISTER_SESSIONS = [];
export const INITIAL_PAYMENT_RECONCILIATIONS = [];
export const INITIAL_RECEIVABLE_FOLLOW_UPS = [];
export const INITIAL_FINANCIAL_ADJUSTMENTS = [];
export const INITIAL_PAYROLL_POLICIES = [];
export const INITIAL_COMPENSATION_STRUCTURES = [];
export const INITIAL_PAYROLL_PERIODS = [];
export const INITIAL_PAYROLL_RUNS = [];
export const INITIAL_PAYROLL_CORRECTIONS = [];
export const INITIAL_EMPLOYEE_PAYSLIPS = [];
export const INITIAL_SOFTWARE_LICENSES = [];
export const INITIAL_IT_GOVERNANCE_POLICIES = [];
export const INITIAL_IT_DEVICE_ASSIGNMENTS = [];
export const INITIAL_IT_SUPPORT_TICKETS = [];
export const INITIAL_IT_REMINDER_LOGS = [];
export const INITIAL_SECURITY_EVENTS = [];
export const INITIAL_SECURITY_INCIDENTS = [];
export const INITIAL_STAFF_ACCESS_REVIEWS = [];
export const INITIAL_PATIENT_PRIVACY_PREFERENCES = [];
export const INITIAL_PATIENT_DATA_REQUESTS = [];
export const INITIAL_DATA_DISCLOSURES = [];
export const INITIAL_RETENTION_POLICIES = [];
export const INITIAL_RETENTION_HOLDS = [];
export const INITIAL_RETENTION_REVIEW_DECISIONS = [];
export const INITIAL_PRIVACY_INCIDENTS = [];
export const INITIAL_BACKUP_POLICIES = [];
export const INITIAL_BACKUP_EXECUTION_JOBS = [];
export const INITIAL_DR_PLANS = [];
export const INITIAL_RECOVERY_DRILLS = [];
export const INITIAL_CONTINUITY_INCIDENTS = [];
export const INITIAL_CRM_SEGMENTS = [];
export const INITIAL_CRM_TEMPLATES = [];
export const INITIAL_CRM_CAMPAIGNS = [];
export const INITIAL_CRM_TASKS = [];
export const INITIAL_LOYALTY_CONFIG = {};
export const INITIAL_LOYALTY_LEDGER = [];
export const INITIAL_STAFF_TRAINING_RECORDS = [];
export const INITIAL_STAFF_TRAINING_ASSIGNMENTS = [];
export const INITIAL_STAFF_COMPETENCY_RECORDS = [];
export const INITIAL_INTERNAL_TRAINING_CERTIFICATES = [];
export const INITIAL_STAFF_CREDENTIAL_RECORDS = [];
export const INITIAL_STAFF_CREDENTIAL_RENEWALS = [];
export const INITIAL_WORKFORCE_SHIFTS = [];
export const INITIAL_WORKFORCE_ROSTERS = [];
export const INITIAL_WORKFORCE_COVERAGE_TARGETS = [];
export const INITIAL_SHIFT_SWAP_REQUESTS = [];
export const INITIAL_APPRAISAL_CYCLES = [];
export const INITIAL_STAFF_APPRAISALS = [];
export const INITIAL_STAFF_DEVELOPMENT_GOALS = [];
export const INITIAL_STAFF_RECOGNITION_SUPPORT = [];
export const INITIAL_WELLNESS_PROGRAMS = [];
export const INITIAL_WELLNESS_PARTICIPATIONS = [];
export const INITIAL_OCCUPATIONAL_HEALTH_RECORDS = [];
export const INITIAL_OCCUPATIONAL_HEALTH_CONFIDENTIAL = [];
export const INITIAL_WORKPLACE_EXPOSURE_INCIDENTS = [];
export const INITIAL_WORKPLACE_SAFETY_INSPECTIONS = [];
export const INITIAL_WORKLOAD_FATIGUE_POLICY = {};
export const INITIAL_WELLNESS_SUPPORT_REQUESTS = [];
export const INITIAL_PATIENT_EDUCATION_RESOURCES = [];
export const INITIAL_PATIENT_EDUCATION_SHARES = [];
export const INITIAL_PATIENT_EDUCATION_BOOKMARKS = [];
export const INITIAL_PATIENT_EDUCATION_FEEDBACK = [];
export const INITIAL_PREVENTIVE_CARE_PROGRAMMES = [];
export const INITIAL_PREVENTIVE_CARE_PARTICIPATIONS = [];
export const INITIAL_PREVENTIVE_CARE_REMINDERS = [];
export const INITIAL_FINANCIAL_ASSISTANCE_PROGRAMS = [];
export const INITIAL_FINANCIAL_ASSISTANCE_APPLICATIONS = [];
export const INITIAL_PAYMENT_SUPPORT_RECORDS = [];
export const INITIAL_INSURANCE_PROVIDERS = [];
export const INITIAL_PATIENT_INSURANCE_PROFILES = [];
export const INITIAL_INSURANCE_PRE_AUTHS = [];
export const INITIAL_INSURANCE_CLAIMS = [];
export const INITIAL_INSURANCE_SETTLEMENTS = [];
export const INITIAL_INSURANCE_AUDITS = [];
export const INITIAL_TRANSPORT_PROVIDERS_EXPORT = [];
export const INITIAL_TRANSPORT_REQUESTS_EXPORT = [];
export const INITIAL_MEDICAL_TRANSFERS_EXPORT = [];
