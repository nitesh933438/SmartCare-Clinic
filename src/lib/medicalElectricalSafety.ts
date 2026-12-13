import {
  MedicalElectricalSafetyRecord,
  MedicalElectricalInspectionRecord,
  StaffRole,
} from '../types/clinic';
import { canStaffAccessBranch, DEFAULT_BRANCH_ID } from './branchIsolation';

export interface ElectricalSafetyActorContext {
  uid: string;
  name: string;
  role: StaffRole;
  status?: string;
  branchId?: string;
  branchIds?: string[];
  department?: string;
  isElectricalInspector?: boolean;
}

export const ELECTRICAL_SAFETY_DISCLOSURES = {
  noInventedThresholdsNotice:
    'Technical Compliance Mandate: Electrical safety thresholds, earth continuity limits, and leakage parameters must adhere strictly to manufacturer documentation and IEC 60601 / approved clinical standards. No arbitrary limits are invented.',
  qualifiedPersonnelNotice:
    'Safety Governance Mandate: Electrical testing and safety clearance require authorized biomedical or qualified technical personnel. Unqualified staff are prohibited from conducting or authorizing electrical safety tests.',
  immutableAuditNotice:
    'Auditable Compliance Guarantee: Inspection results, calibration validations, and failure restrictions are append-only. Failed safety results are never overwritten.',
  zeroPiiOperationalNotice:
    'Operational Privacy Protection: Electrical safety reports track equipment identifiers, calibration certificates, branch departments, and test results only. Patient data is excluded.',
};

export function isElectricalActorActive(actor?: ElectricalSafetyActorContext | null): boolean {
  if (!actor) return false;
  if (actor.role === 'Admin') return true;
  if (actor.status && actor.status !== 'active') return false;
  return true;
}

export function canActorAccessElectricalBranch(actor?: ElectricalSafetyActorContext | null, branchId?: string): boolean {
  if (!actor) return false;
  if (actor.role === 'Admin') return true;
  const targetBranch = branchId || DEFAULT_BRANCH_ID;
  return canStaffAccessBranch(actor, targetBranch);
}

// RBAC Permissions
export function canActorViewElectricalSafety(actor?: ElectricalSafetyActorContext | null): boolean {
  if (!actor || !isElectricalActorActive(actor)) return false;
  // Admin, Doctor, Pharmacist, Biomedical/Maintenance staff
  return ['Admin', 'Doctor', 'Pharmacist', 'Engineer', 'Technician'].includes(actor.role) || Boolean(actor.isElectricalInspector);
}

export function canActorPerformElectricalInspection(actor?: ElectricalSafetyActorContext | null): boolean {
  if (!actor || !isElectricalActorActive(actor)) return false;
  // Only Admin, Biomedical Engineer, Technician, or explicitly flagged electrical inspectors
  return ['Admin', 'Engineer', 'Technician'].includes(actor.role) || Boolean(actor.isElectricalInspector);
}

export function canActorApproveElectricalInspection(actor?: ElectricalSafetyActorContext | null): boolean {
  if (!actor || !isElectricalActorActive(actor)) return false;
  return ['Admin', 'Engineer'].includes(actor.role);
}

export function canActorExportElectricalSafety(actor?: ElectricalSafetyActorContext | null): boolean {
  if (!actor || !isElectricalActorActive(actor)) return false;
  return ['Admin', 'Engineer', 'Technician'].includes(actor.role);
}

// Initial Mock Data
export const INITIAL_ELECTRICAL_SAFETY_ASSETS: MedicalElectricalSafetyRecord[] = [
  {
    id: 'el_asset_1',
    assetCode: 'EQ-ELEC-001',
    equipmentName: 'Defibrillator & Monitor Unit',
    category: 'Emergency Resuscitation',
    manufacturer: 'BioMedix Corp',
    model: 'Lifeguard 500',
    serialNumber: 'BM-DEF-88214',
    branchId: 'branch-main',
    department: 'Emergency / OPD',
    safetyClassification: 'Applied Part Type CF',
    operationalStatus: 'Operational',
    lastInspectionDate: '2026-06-10',
    nextInspectionDate: '2026-12-15',
    responsibleInspectorUid: 'staff_eng_1',
    responsibleInspectorName: 'Vikram Engineer',
    createdAt: '2025-06-10T08:00:00Z',
    updatedAt: '2026-06-10T08:00:00Z',
  },
  {
    id: 'el_asset_2',
    assetCode: 'EQ-ELEC-002',
    equipmentName: 'Infusion Pump dual channel',
    category: 'Life Support / Infusion',
    manufacturer: 'MedPump Tech',
    model: 'InfusePro 200',
    serialNumber: 'MP-INF-33109',
    branchId: 'branch-main',
    department: 'ICU / Treatment',
    safetyClassification: 'Class I (Protective Earthing)',
    operationalStatus: 'Operational',
    lastInspectionDate: '2026-07-15',
    nextInspectionDate: '2026-12-10',
    responsibleInspectorUid: 'staff_eng_1',
    responsibleInspectorName: 'Vikram Engineer',
    createdAt: '2025-07-15T09:00:00Z',
    updatedAt: '2026-07-15T09:00:00Z',
  },
  {
    id: 'el_asset_3',
    assetCode: 'EQ-ELEC-003',
    equipmentName: 'Electrosurgical Unit (Cautery)',
    category: 'Surgical Equipment',
    manufacturer: 'ElectroSurg Inc',
    model: 'SurgiCut 300',
    serialNumber: 'ES-CUT-11029',
    branchId: 'branch-main',
    department: 'Minor Procedure Room',
    safetyClassification: 'Applied Part Type BF',
    operationalStatus: 'Safety Review Required',
    lastInspectionDate: '2026-05-20',
    nextInspectionDate: '2026-11-20',
    responsibleInspectorUid: 'staff_eng_1',
    responsibleInspectorName: 'Vikram Engineer',
    createdAt: '2025-05-20T10:00:00Z',
    updatedAt: '2026-11-20T11:00:00Z',
  },
];

export const INITIAL_ELECTRICAL_INSPECTIONS: MedicalElectricalInspectionRecord[] = [
  {
    id: 'el_insp_1',
    inspectionCode: 'EL-INSP-2026-001',
    assetId: 'el_asset_1',
    assetCode: 'EQ-ELEC-001',
    branchId: 'branch-main',
    department: 'Emergency / OPD',
    inspectorUid: 'staff_eng_1',
    inspectorName: 'Vikram Engineer',
    inspectorRole: 'Engineer',
    testInstrumentId: 'inst_cal_1',
    testInstrumentCode: 'CAL-MET-01',
    testInstrumentCalibrationValid: true,
    inspectionDate: '2026-06-10',
    outcome: 'Pass',
    checklist: [
      { item: 'Protective Earth Continuity (< 0.2 ohms)', status: 'Pass', measurementValue: '0.08 ohms', observations: 'Within safe limits.' },
      { item: 'Insulation Resistance (> 20 Mohms)', status: 'Pass', measurementValue: '45.2 Mohms', observations: 'Excellent insulation.' },
      { item: 'Earth Leakage Current (< 0.5 mA)', status: 'Pass', measurementValue: '0.12 mA', observations: 'Compliant.' },
    ],
    earthContinuityOhms: 0.08,
    insulationResistanceMohms: 45.2,
    earthLeakageMa: 0.12,
    generalObservations: 'Defibrillator passed all electrical safety tests per IEC 60601.',
    status: 'Approved',
    reviewedByUid: 'staff_admin_1',
    reviewedByName: 'Dr. Admin Director',
    reviewedAt: '2026-06-10T11:00:00Z',
    createdAt: '2026-06-10T10:00:00Z',
    updatedAt: '2026-06-10T11:00:00Z',
  },
];

// Core Actions
export function registerElectricalSafetyAsset(params: {
  actor: ElectricalSafetyActorContext;
  assetCode: string;
  equipmentName: string;
  category: string;
  manufacturer: string;
  model: string;
  serialNumber: string;
  branchId: string;
  department: string;
  safetyClassification: any;
  nextInspectionDate: string;
  existingAssets: MedicalElectricalSafetyRecord[];
}): MedicalElectricalSafetyRecord {
  if (!canActorPerformElectricalInspection(params.actor)) {
    throw new Error('Unauthorized: Only authorized technical personnel can register electrical safety assets.');
  }
  if (!canActorAccessElectricalBranch(params.actor, params.branchId)) {
    throw new Error('Unauthorized: Staff cannot register assets outside their assigned branch.');
  }

  const cleanCode = params.assetCode.trim();
  const cleanSerial = params.serialNumber.trim();

  const duplicate = params.existingAssets.find(
    (a) => a.assetCode.toLowerCase() === cleanCode.toLowerCase() || a.serialNumber.toLowerCase() === cleanSerial.toLowerCase()
  );
  if (duplicate) {
    throw new Error(`Duplicate Prevented: Asset with code "${cleanCode}" or serial number "${cleanSerial}" already exists.`);
  }

  const nowIso = new Date().toISOString();
  return {
    id: `el_ast_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
    assetCode: cleanCode,
    equipmentName: params.equipmentName.trim(),
    category: params.category.trim(),
    manufacturer: params.manufacturer.trim(),
    model: params.model.trim(),
    serialNumber: cleanSerial,
    branchId: params.branchId,
    department: params.department.trim(),
    safetyClassification: params.safetyClassification,
    operationalStatus: 'Operational',
    nextInspectionDate: params.nextInspectionDate,
    responsibleInspectorUid: params.actor.uid,
    responsibleInspectorName: params.actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function createElectricalInspection(params: {
  actor: ElectricalSafetyActorContext;
  asset: MedicalElectricalSafetyRecord;
  testInstrumentId: string;
  testInstrumentCode: string;
  testInstrumentCalibrationValid: boolean;
  inspectionDate: string;
  outcome: 'Pass' | 'Fail' | 'Requires Review';
  checklist: Array<{ item: string; status: 'Pass' | 'Fail' | 'N/A'; measurementValue?: string; observations?: string }>;
  earthContinuityOhms?: number;
  insulationResistanceMohms?: number;
  earthLeakageMa?: number;
  generalObservations: string;
  existingInspections: MedicalElectricalInspectionRecord[];
}): MedicalElectricalInspectionRecord {
  if (!canActorPerformElectricalInspection(params.actor)) {
    throw new Error('Unauthorized: Only qualified electrical safety inspectors can perform device testing.');
  }
  if (!canActorAccessElectricalBranch(params.actor, params.asset.branchId)) {
    throw new Error('Unauthorized: Staff cannot inspect assets outside their assigned branch.');
  }
  if (!params.testInstrumentCalibrationValid) {
    throw new Error('Calibration Gate Violation: Testing instrument calibration certificate is invalid or overdue. Inspection cannot be verified.');
  }

  const year = new Date().getFullYear();
  const sequence = String(params.existingInspections.length + 1).padStart(3, '0');
  const inspectionCode = `EL-INSP-${year}-${sequence}`;
  const nowIso = new Date().toISOString();

  return {
    id: `el_insp_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
    inspectionCode,
    assetId: params.asset.id,
    assetCode: params.asset.assetCode,
    branchId: params.asset.branchId,
    department: params.asset.department,
    inspectorUid: params.actor.uid,
    inspectorName: params.actor.name,
    inspectorRole: params.actor.role,
    testInstrumentId: params.testInstrumentId,
    testInstrumentCode: params.testInstrumentCode,
    testInstrumentCalibrationValid: params.testInstrumentCalibrationValid,
    inspectionDate: params.inspectionDate,
    outcome: params.outcome,
    checklist: params.checklist,
    earthContinuityOhms: params.earthContinuityOhms,
    insulationResistanceMohms: params.insulationResistanceMohms,
    earthLeakageMa: params.earthLeakageMa,
    generalObservations: params.generalObservations.trim(),
    status: 'Pending Review',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function reviewAndApproveElectricalInspection(params: {
  actor: ElectricalSafetyActorContext;
  inspection: MedicalElectricalInspectionRecord;
  asset: MedicalElectricalSafetyRecord;
  approve: boolean;
  reviewNotes?: string;
}): { inspection: MedicalElectricalInspectionRecord; asset: MedicalElectricalSafetyRecord } {
  if (!canActorApproveElectricalInspection(params.actor)) {
    throw new Error('Unauthorized: Only Admin or Biomedical Engineers can approve or clear electrical safety inspections.');
  }
  if (!canActorAccessElectricalBranch(params.actor, params.inspection.branchId)) {
    throw new Error('Unauthorized: Staff cannot review inspections outside their assigned branch.');
  }

  const nowIso = new Date().toISOString();
  const passed = params.approve && params.inspection.outcome === 'Pass';

  const updatedInspection: MedicalElectricalInspectionRecord = {
    ...params.inspection,
    status: params.approve ? 'Approved' : 'Rejected',
    reviewedByUid: params.actor.uid,
    reviewedByName: params.actor.name,
    reviewedAt: nowIso,
    updatedAt: nowIso,
  };

  const nextOperationalStatus = passed ? 'Operational' : 'Safety Review Required';

  const updatedAsset: MedicalElectricalSafetyRecord = {
    ...params.asset,
    operationalStatus: nextOperationalStatus,
    lastInspectionDate: params.inspection.inspectionDate,
    updatedAt: nowIso,
  };

  return { inspection: updatedInspection, asset: updatedAsset };
}

// Dashboard Metrics
export function computeElectricalSafetyDashboardMetrics(
  assets: MedicalElectricalSafetyRecord[],
  inspections: MedicalElectricalInspectionRecord[]
) {
  const totalAssets = assets.length;
  const operationalCount = assets.filter((a) => a.operationalStatus === 'Operational').length;
  const safetyReviewRequiredCount = assets.filter((a) => a.operationalStatus === 'Safety Review Required').length;
  const outOfServiceCount = assets.filter((a) => a.operationalStatus === 'Out of Service').length;

  const nowIso = new Date().toISOString().substring(0, 10);
  const overdueInspectionsCount = assets.filter((a) => a.nextInspectionDate < nowIso).length;
  const pendingReviewsCount = inspections.filter((i) => i.status === 'Pending Review').length;

  return {
    totalAssets,
    operationalCount,
    safetyReviewRequiredCount,
    outOfServiceCount,
    overdueInspectionsCount,
    pendingReviewsCount,
  };
}

// Zero-PII CSV Export
export function exportElectricalSafetyCsv(assets: MedicalElectricalSafetyRecord[], inspections: MedicalElectricalInspectionRecord[]): string {
  const headers = [
    'AssetCode',
    'EquipmentName',
    'Category',
    'Manufacturer',
    'Model',
    'SerialNumber',
    'BranchId',
    'Department',
    'SafetyClassification',
    'OperationalStatus',
    'LastInspectionDate',
    'NextInspectionDate',
  ];

  const rows = assets.map((a) =>
    [
      a.assetCode,
      `"${a.equipmentName.replace(/"/g, '""')}"`,
      `"${a.category}"`,
      `"${a.manufacturer}"`,
      `"${a.model}"`,
      a.serialNumber,
      a.branchId,
      `"${a.department}"`,
      `"${a.safetyClassification}"`,
      a.operationalStatus,
      a.lastInspectionDate || 'N/A',
      a.nextInspectionDate,
    ].join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}
