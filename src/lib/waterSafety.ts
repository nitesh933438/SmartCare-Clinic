import {
  WaterSourceRecord,
  WaterQualityTestRecord,
  WaterSanitationInspectionRecord,
  StaffRole,
} from '../types/clinic';
import { canStaffAccessBranch, DEFAULT_BRANCH_ID } from './branchIsolation';

export interface WaterSafetyActorContext {
  uid: string;
  name: string;
  role: StaffRole;
  status?: string;
  branchId?: string;
  branchIds?: string[];
  department?: string;
  isSanitationAuthorized?: boolean;
}

export const WATER_SAFETY_DISCLOSURES = {
  noAiWaterSafetyNotice:
    'Clinical Safety Mandate: AI does not independently declare water safe for clinical use. All water quality laboratory reports, bacteriological parameters, and sanitation clearances require explicit human review by authorized clinical or infection-control personnel.',
  humanGovernanceNotice:
    'Sanitation Governance Mandate: Water supply restrictions, boiling advisories, and chlorination or filtration measures require human-led authorization. No automated water treatment occurs.',
  immutableAuditNotice:
    'Auditable Compliance Guarantee: Water quality test results and sanitation inspection records are immutable and append-only. Failed test records are never overwritten.',
  zeroPiiOperationalNotice:
    'Operational Privacy Protection: Water safety reports track water sources, sample collection numbers, laboratory certificates, and branch locations only. Patient data is excluded.',
};

export function isWaterActorActive(actor?: WaterSafetyActorContext | null): boolean {
  if (!actor) return false;
  if (actor.role === 'Admin') return true;
  if (actor.status && actor.status !== 'active') return false;
  return true;
}

export function canActorAccessWaterBranch(actor?: WaterSafetyActorContext | null, branchId?: string): boolean {
  if (!actor) return false;
  if (actor.role === 'Admin') return true;
  const targetBranch = branchId || DEFAULT_BRANCH_ID;
  return canStaffAccessBranch(actor, targetBranch);
}

// RBAC Permissions
export function canActorViewWaterSafety(actor?: WaterSafetyActorContext | null): boolean {
  if (!actor || !isWaterActorActive(actor)) return false;
  return ['Admin', 'Doctor', 'Pharmacist', 'Engineer', 'Technician', 'Safety Officer'].includes(actor.role) || Boolean(actor.isSanitationAuthorized);
}

export function canActorManageWaterSources(actor?: WaterSafetyActorContext | null): boolean {
  if (!actor || !isWaterActorActive(actor)) return false;
  return ['Admin', 'Engineer', 'Technician'].includes(actor.role);
}

export function canActorVerifyWaterTests(actor?: WaterSafetyActorContext | null): boolean {
  if (!actor || !isWaterActorActive(actor)) return false;
  // Only Admin, Doctor, or authorized infection-control staff can verify laboratory reports
  return ['Admin', 'Doctor', 'Engineer'].includes(actor.role) || Boolean(actor.isSanitationAuthorized);
}

export function canActorInspectWaterSanitation(actor?: WaterSafetyActorContext | null): boolean {
  if (!actor || !isWaterActorActive(actor)) return false;
  return ['Admin', 'Engineer', 'Technician'].includes(actor.role);
}

export function canActorExportWaterSafety(actor?: WaterSafetyActorContext | null): boolean {
  if (!actor || !isWaterActorActive(actor)) return false;
  return ['Admin', 'Engineer', 'Technician'].includes(actor.role);
}

// Initial Mock Data
export const INITIAL_WATER_SOURCES: WaterSourceRecord[] = [
  {
    id: 'w_src_1',
    sourceCode: 'WTR-SRC-001',
    sourceName: 'Main Municipal Supply Inlet',
    category: 'Municipal Supply',
    branchId: 'branch-main',
    location: 'Primary Building Ground Floor Utility Room',
    department: 'Facility & Maintenance',
    installationDate: '2024-01-10',
    providerOrSupplier: 'City Municipal Water Board',
    operationalStatus: 'Operational',
    lastInspectionDate: '2026-11-01',
    nextInspectionDate: '2026-12-15',
    createdAt: '2024-01-10T08:00:00Z',
    updatedAt: '2026-11-01T08:00:00Z',
  },
  {
    id: 'w_src_2',
    sourceCode: 'WTR-SRC-002',
    sourceName: 'Emergency Groundwater Borewell',
    category: 'Borewell / Groundwater',
    branchId: 'branch-main',
    location: 'Rear Yard Pump House',
    department: 'Facility & Maintenance',
    installationDate: '2024-03-15',
    providerOrSupplier: 'AquaDrill Services',
    operationalStatus: 'Operational',
    lastInspectionDate: '2026-10-15',
    nextInspectionDate: '2026-12-20',
    createdAt: '2024-03-15T09:00:00Z',
    updatedAt: '2026-10-15T09:00:00Z',
  },
  {
    id: 'w_src_3',
    sourceCode: 'WTR-SRC-003',
    sourceName: 'RO Water Filtration & Dispenser Unit',
    category: 'Filtration & Treatment System',
    branchId: 'branch-main',
    location: 'OPD Waiting Lounge Corridor',
    department: 'Patient Services',
    installationDate: '2025-02-20',
    providerOrSupplier: 'PureAqua Technologies',
    operationalStatus: 'Operational',
    lastInspectionDate: '2026-11-10',
    nextInspectionDate: '2026-12-10',
    createdAt: '2025-02-20T10:00:00Z',
    updatedAt: '2026-11-10T10:00:00Z',
  },
];

export const INITIAL_WATER_TESTS: WaterQualityTestRecord[] = [
  {
    id: 'w_tst_1',
    testCode: 'WTR-TST-2026-001',
    sourceId: 'w_src_3',
    sourceName: 'RO Water Filtration & Dispenser Unit',
    branchId: 'branch-main',
    collectionDate: '2026-11-10',
    sampleNumber: 'SMP-2026-884',
    collectorName: 'Vikram Engineer',
    testingLaboratory: 'Apex Accredited Analytical Labs',
    labReportRef: 'LAB-REP-99214',
    parameters: [
      { parameter: 'Coliform Bacteria', unit: 'CFU/100ml', measuredValue: '0', standardLimit: '0', outcome: 'Pass' },
      { parameter: 'pH Level', unit: 'units', measuredValue: '7.2', standardLimit: '6.5 - 8.5', outcome: 'Pass' },
      { parameter: 'Total Dissolved Solids (TDS)', unit: 'mg/L', measuredValue: '120', standardLimit: '< 500', outcome: 'Pass' },
      { parameter: 'Residual Chlorine', unit: 'mg/L', measuredValue: '0.3', standardLimit: '0.2 - 1.0', outcome: 'Pass' },
    ],
    status: 'Verified',
    verifiedByUid: 'staff_admin_1',
    verifiedByName: 'Dr. Admin Director',
    verifiedAt: '2026-11-11T10:00:00Z',
    verificationNotes: 'Water quality meets all drinking and clinical safety standards.',
    createdAt: '2026-11-10T14:00:00Z',
    updatedAt: '2026-11-11T10:00:00Z',
  },
];

export const INITIAL_WATER_INSPECTIONS: WaterSanitationInspectionRecord[] = [
  {
    id: 'w_insp_1',
    inspectionCode: 'WTR-INSP-2026-001',
    sourceId: 'w_src_1',
    sourceName: 'Main Municipal Supply Inlet',
    branchId: 'branch-main',
    inspectorUid: 'staff_eng_1',
    inspectorName: 'Vikram Engineer',
    inspectorRole: 'Engineer',
    inspectionDate: '2026-11-01',
    outcome: 'Pass',
    checklist: [
      { item: 'Tank cover and sanitary seal integrity', status: 'Pass', observations: 'Securely locked.' },
      { item: 'Absence of sediment and biofilm', status: 'Pass', observations: 'Clean walls.' },
      { item: 'Backflow prevention valve check', status: 'Pass', observations: 'Fully functional.' },
    ],
    generalObservations: 'Municipal inlet and storage reservoir fully sanitized.',
    status: 'Approved',
    reviewedByUid: 'staff_admin_1',
    reviewedByName: 'Dr. Admin Director',
    reviewedAt: '2026-11-01T11:00:00Z',
    createdAt: '2026-11-01T09:00:00Z',
    updatedAt: '2026-11-01T11:00:00Z',
  },
];

// Core Actions
export function registerWaterSource(params: {
  actor: WaterSafetyActorContext;
  sourceCode: string;
  sourceName: string;
  category: any;
  branchId: string;
  location: string;
  department: string;
  providerOrSupplier?: string;
  nextInspectionDate: string;
  existingSources: WaterSourceRecord[];
}): WaterSourceRecord {
  if (!canActorManageWaterSources(params.actor)) {
    throw new Error('Unauthorized: Only authorized technical staff can register water sources.');
  }
  if (!canActorAccessWaterBranch(params.actor, params.branchId)) {
    throw new Error('Unauthorized: Staff cannot register water sources outside their assigned branch.');
  }

  const cleanCode = params.sourceCode.trim();
  const cleanName = params.sourceName.trim();

  const duplicate = params.existingSources.find((s) => s.sourceCode.toLowerCase() === cleanCode.toLowerCase());
  if (duplicate) {
    throw new Error(`Duplicate Prevented: Water source with code "${cleanCode}" already exists.`);
  }

  const nowIso = new Date().toISOString();
  return {
    id: `w_src_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
    sourceCode: cleanCode,
    sourceName: cleanName,
    category: params.category,
    branchId: params.branchId,
    location: params.location.trim(),
    department: params.department.trim(),
    installationDate: nowIso.substring(0, 10),
    providerOrSupplier: params.providerOrSupplier?.trim(),
    operationalStatus: 'Operational',
    nextInspectionDate: params.nextInspectionDate,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function createWaterQualityTest(params: {
  actor: WaterSafetyActorContext;
  source: WaterSourceRecord;
  collectionDate: string;
  sampleNumber: string;
  collectorName: string;
  testingLaboratory: string;
  labReportRef: string;
  parameters: Array<{ parameter: string; unit: string; measuredValue: string; standardLimit: string; outcome: 'Pass' | 'Fail' }>;
  existingTests: WaterQualityTestRecord[];
}): WaterQualityTestRecord {
  if (!canActorInspectWaterSanitation(params.actor)) {
    throw new Error('Unauthorized: Only authorized staff can submit water quality test records.');
  }
  if (!canActorAccessWaterBranch(params.actor, params.source.branchId)) {
    throw new Error('Unauthorized: Staff cannot submit tests outside their assigned branch.');
  }

  const year = new Date().getFullYear();
  const sequence = String(params.existingTests.length + 1).padStart(3, '0');
  const testCode = `WTR-TST-${year}-${sequence}`;
  const nowIso = new Date().toISOString();

  const hasFailure = params.parameters.some((p) => p.outcome === 'Fail');

  return {
    id: `w_tst_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
    testCode,
    sourceId: params.source.id,
    sourceName: params.source.sourceName,
    branchId: params.source.branchId,
    collectionDate: params.collectionDate,
    sampleNumber: params.sampleNumber.trim(),
    collectorName: params.collectorName.trim(),
    testingLaboratory: params.testingLaboratory.trim(),
    labReportRef: params.labReportRef.trim(),
    parameters: params.parameters,
    status: hasFailure ? 'Failed' : 'Submitted',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function verifyWaterQualityTest(params: {
  actor: WaterSafetyActorContext;
  test: WaterQualityTestRecord;
  source: WaterSourceRecord;
  approve: boolean;
  verificationNotes: string;
}): { test: WaterQualityTestRecord; source: WaterSourceRecord } {
  if (!canActorVerifyWaterTests(params.actor)) {
    throw new Error('Unauthorized: Only authorized clinical or infection-control reviewers can verify water quality test reports.');
  }
  if (!canActorAccessWaterBranch(params.actor, params.test.branchId)) {
    throw new Error('Unauthorized: Staff cannot verify test reports outside their assigned branch.');
  }

  const nowIso = new Date().toISOString();
  const testFailed = params.test.status === 'Failed' || params.test.parameters.some((p) => p.outcome === 'Fail');

  const updatedTest: WaterQualityTestRecord = {
    ...params.test,
    status: params.approve && !testFailed ? 'Verified' : 'Requires Review',
    verifiedByUid: params.actor.uid,
    verifiedByName: params.actor.name,
    verifiedAt: nowIso,
    verificationNotes: params.verificationNotes.trim(),
    updatedAt: nowIso,
  };

  const nextSourceStatus = params.approve && !testFailed ? 'Operational' : 'Restricted / Boiling Advisory';

  const updatedSource: WaterSourceRecord = {
    ...params.source,
    operationalStatus: nextSourceStatus,
    lastInspectionDate: params.test.collectionDate,
    updatedAt: nowIso,
  };

  return { test: updatedTest, source: updatedSource };
}

// Dashboard Metrics
export function computeWaterSafetyDashboardMetrics(
  sources: WaterSourceRecord[],
  tests: WaterQualityTestRecord[],
  inspections: WaterSanitationInspectionRecord[]
) {
  const totalSources = sources.length;
  const operationalSources = sources.filter((s) => s.operationalStatus === 'Operational').length;
  const restrictedSources = sources.filter((s) => s.operationalStatus !== 'Operational').length;

  const pendingTestsCount = tests.filter((t) => ['Pending', 'Submitted', 'Requires Review'].includes(t.status)).length;
  const failedTestsCount = tests.filter((t) => t.status === 'Failed').length;
  const pendingInspectionsCount = inspections.filter((i) => i.status === 'Pending Review').length;

  return {
    totalSources,
    operationalSources,
    restrictedSources,
    pendingTestsCount,
    failedTestsCount,
    pendingInspectionsCount,
  };
}

// Zero-PII CSV Export
export function exportWaterSafetyCsv(sources: WaterSourceRecord[], tests: WaterQualityTestRecord[]): string {
  const headers = [
    'SourceCode',
    'SourceName',
    'Category',
    'BranchId',
    'Location',
    'Department',
    'OperationalStatus',
    'ProviderOrSupplier',
    'NextInspectionDate',
  ];

  const rows = sources.map((s) =>
    [
      s.sourceCode,
      `"${s.sourceName.replace(/"/g, '""')}"`,
      `"${s.category}"`,
      s.branchId,
      `"${s.location.replace(/"/g, '""')}"`,
      `"${s.department}"`,
      s.operationalStatus,
      `"${s.providerOrSupplier || 'N/A'}"`,
      s.nextInspectionDate,
    ].join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}
