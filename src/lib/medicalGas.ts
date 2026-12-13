import {
  MedicalGasCylinderRecord,
  CylinderMovementRecord,
  MedicalGasInspectionRecord,
  MedicalGasRefillRequestRecord,
  MedicalGasType,
  CylinderCapacity,
  CylinderOwnership,
  CylinderStatus,
  StaffRole,
  StaffMember,
} from '../types/clinic';
import { canStaffAccessBranch, DEFAULT_BRANCH_ID } from './branchIsolation';

export interface MedicalGasActorContext {
  uid: string;
  name: string;
  role: StaffRole;
  status?: string;
  branchId?: string;
  branchIds?: string[];
  department?: string;
}

export const MEDICAL_GAS_DISCLOSURES = {
  noPatientDosageNotice:
    'Clinical Safety Mandate: The medical gas management module tracks cylinder inventory, storage safety, and refill chains only. It does not calculate, recommend, or prescribe patient oxygen flow rates, therapy duration, or clinical settings.',
  humanControlNotice:
    'Equipment Governance Mandate: No automatic valve operation, gas pressure regulation, or equipment control occurs. All cylinder issues, maintenance, and refill dispatches require explicit human authorization.',
  immutableTraceabilityNotice:
    'Auditable Inventory Guarantee: Cylinder movements, inspection logs, and refill requests are immutable and append-only to maintain strict medical gas chain-of-custody.',
  zeroPiiOperationalNotice:
    'Operational Privacy Protection: Medical gas reports and exports track cylinder capacities, storage locations, inspection statuses, and supplier chains only. Patient data is strictly excluded.',
};

export function isMedicalGasActorActive(actor?: MedicalGasActorContext | null): boolean {
  if (!actor) return false;
  if (actor.role === 'Admin') return true;
  if (actor.status && actor.status !== 'active') return false;
  return true;
}

export function canActorAccessMedicalGasBranch(actor?: MedicalGasActorContext | null, branchId?: string): boolean {
  if (!actor) return false;
  if (actor.role === 'Admin') return true;
  const targetBranch = branchId || DEFAULT_BRANCH_ID;
  return canStaffAccessBranch(actor, targetBranch);
}

// Role-Based Access Control
export function canActorViewMedicalGas(actor?: MedicalGasActorContext | null): boolean {
  if (!actor || !isMedicalGasActorActive(actor)) return false;
  // Admin, Doctor, Pharmacist, Accountant can view; Receptionist and Patient excluded
  return ['Admin', 'Doctor', 'Pharmacist', 'Accountant'].includes(actor.role);
}

export function canActorManageCylinders(actor?: MedicalGasActorContext | null): boolean {
  if (!actor || !isMedicalGasActorActive(actor)) return false;
  // Admin and Pharmacist can register/move/quarantine cylinders
  return ['Admin', 'Pharmacist'].includes(actor.role);
}

export function canActorInspectCylinders(actor?: MedicalGasActorContext | null): boolean {
  if (!actor || !isMedicalGasActorActive(actor)) return false;
  // Admin, Pharmacist, Doctor can conduct storage/safety inspections
  return ['Admin', 'Pharmacist', 'Doctor'].includes(actor.role);
}

export function canActorRequestRefill(actor?: MedicalGasActorContext | null): boolean {
  if (!actor || !isMedicalGasActorActive(actor)) return false;
  return ['Admin', 'Pharmacist'].includes(actor.role);
}

export function canActorApproveRefill(actor?: MedicalGasActorContext | null): boolean {
  if (!actor || !isMedicalGasActorActive(actor)) return false;
  return actor.role === 'Admin';
}

export function canActorExportMedicalGas(actor?: MedicalGasActorContext | null): boolean {
  if (!actor || !isMedicalGasActorActive(actor)) return false;
  return ['Admin', 'Pharmacist'].includes(actor.role);
}

// Validation & Safety Helpers
export function assertValidCylinderStatusTransition(currentStatus: string, newStatus: string): void {
  if (['Empty', 'Quarantined', 'Maintenance Required', 'Retired'].includes(currentStatus) && newStatus === 'Available') {
    throw new Error(`Safety Restriction: Cannot transition cylinder from "${currentStatus}" directly to "Available" without inspection/maintenance clearance.`);
  }
}

// Initial Mock Data
export const INITIAL_MEDICAL_GAS_CYLINDERS: MedicalGasCylinderRecord[] = [
  {
    id: 'cyl_101',
    cylinderCode: 'CYL-O2-001',
    gasType: 'Oxygen (O2)',
    supplierId: 'sup_med_1',
    supplierName: 'Apex Medical Gases Ltd',
    capacity: 'E-Size (Medium)',
    serialNumber: 'O2-SER-98214',
    batchNumber: 'BCH-OX-2026-01',
    ownership: 'Owned',
    branchId: 'branch-main',
    storageLocation: 'Main OPD - Emergency Bay Storage',
    acquisitionDate: '2025-06-15',
    lastInspectionDate: '2026-11-10',
    nextInspectionDate: '2026-12-25',
    status: 'Available',
    hydrostaticTestDueDate: '2028-06-15',
    notes: 'Primary emergency backup oxygen cylinder for resuscitation cart.',
    createdAt: '2025-06-15T08:00:00Z',
    updatedAt: '2026-11-10T09:30:00Z',
  },
  {
    id: 'cyl_102',
    cylinderCode: 'CYL-O2-002',
    gasType: 'Oxygen (O2)',
    supplierId: 'sup_med_1',
    supplierName: 'Apex Medical Gases Ltd',
    capacity: 'F-Size (Large)',
    serialNumber: 'O2-SER-98215',
    batchNumber: 'BCH-OX-2026-02',
    ownership: 'Rented',
    branchId: 'branch-main',
    storageLocation: 'Central Gas Manifold Room',
    acquisitionDate: '2025-08-20',
    lastInspectionDate: '2026-10-05',
    nextInspectionDate: '2026-12-20',
    status: 'In Use',
    hydrostaticTestDueDate: '2029-08-20',
    notes: 'Connected to treatment room nebulization manifold.',
    createdAt: '2025-08-20T10:00:00Z',
    updatedAt: '2026-11-12T14:00:00Z',
  },
  {
    id: 'cyl_103',
    cylinderCode: 'CYL-AIR-001',
    gasType: 'Medical Air',
    supplierId: 'sup_med_2',
    supplierName: 'Purity Respiratory Solutions',
    capacity: 'E-Size (Medium)',
    serialNumber: 'AIR-SER-44102',
    batchNumber: 'BCH-AIR-2026-01',
    ownership: 'Owned',
    branchId: 'branch-main',
    storageLocation: 'Pharmacy Gas Store Room A',
    acquisitionDate: '2025-09-10',
    lastInspectionDate: '2026-09-15',
    nextInspectionDate: '2026-12-15',
    status: 'Empty',
    hydrostaticTestDueDate: '2028-09-10',
    notes: 'Exhausted during morning nebulization sessions. Awaiting refill.',
    createdAt: '2025-09-10T11:00:00Z',
    updatedAt: '2026-12-01T16:20:00Z',
  },
];

export const INITIAL_CYLINDER_MOVEMENTS: CylinderMovementRecord[] = [
  {
    id: 'mov_1',
    movementCode: 'MOV-2026-0001',
    cylinderId: 'cyl_102',
    cylinderCode: 'CYL-O2-002',
    branchId: 'branch-main',
    movementType: 'Issue',
    fromLocation: 'Central Gas Manifold Room',
    toLocation: 'Treatment Room Bay 2',
    actorUid: 'staff_pharm_1',
    actorName: 'Ramesh Pharmacist',
    actorRole: 'Pharmacist',
    timestamp: '2026-11-12T14:00:00Z',
    notes: 'Issued cylinder for scheduled respiratory therapy support.',
    createdAt: '2026-11-12T14:00:00Z',
  },
  {
    id: 'mov_2',
    movementCode: 'MOV-2026-0002',
    cylinderId: 'cyl_103',
    cylinderCode: 'CYL-AIR-001',
    branchId: 'branch-main',
    movementType: 'Return',
    fromLocation: 'Treatment Room Bay 1',
    toLocation: 'Pharmacy Gas Store Room A',
    actorUid: 'staff_pharm_1',
    actorName: 'Ramesh Pharmacist',
    actorRole: 'Pharmacist',
    timestamp: '2026-12-01T16:20:00Z',
    notes: 'Returned empty cylinder to pharmacy holding zone.',
    createdAt: '2026-12-01T16:20:00Z',
  },
];

export const INITIAL_MEDICAL_GAS_INSPECTIONS: MedicalGasInspectionRecord[] = [
  {
    id: 'insp_1',
    inspectionCode: 'INSP-MG-2026-001',
    cylinderId: 'cyl_101',
    cylinderCode: 'CYL-O2-001',
    branchId: 'branch-main',
    storageLocation: 'Main OPD - Emergency Bay Storage',
    inspectorUid: 'staff_pharm_1',
    inspectorName: 'Ramesh Pharmacist',
    inspectorRole: 'Pharmacist',
    inspectionDate: '2026-11-10',
    outcome: 'Pass',
    checklist: [
      { item: 'Cylinder Identification & Barcode Legibility', status: 'Pass', observations: 'Clear and readable.' },
      { item: 'Physical Condition & Absence of Dents/Rust', status: 'Pass', observations: 'Surface pristine.' },
      { item: 'Valve Integrity & Safety Cap', status: 'Pass', observations: 'Secured tightly.' },
      { item: 'Chain Securing / Anti-Topple Brackets', status: 'Pass', observations: 'Wall chain securely locked.' },
      { item: 'Segregation of Full vs Empty', status: 'Pass', observations: 'Correctly positioned in full bay.' },
    ],
    generalObservations: 'Cylinder storage fully compliant with safety guidelines.',
    safetyEscalationRequired: false,
    status: 'Approved',
    reviewedByUid: 'staff_admin_1',
    reviewedByName: 'Dr. Admin Director',
    reviewedAt: '2026-11-10T10:00:00Z',
    reviewNotes: 'Approved by safety officer.',
    createdAt: '2026-11-10T09:30:00Z',
    updatedAt: '2026-11-10T10:00:00Z',
  },
];

export const INITIAL_MEDICAL_GAS_REFILLS: MedicalGasRefillRequestRecord[] = [
  {
    id: 'ref_1',
    refillCode: 'REF-2026-0001',
    branchId: 'branch-main',
    cylinderIds: ['cyl_103'],
    supplierId: 'sup_med_2',
    supplierName: 'Purity Respiratory Solutions',
    status: 'Pending Approval',
    requestedByUid: 'staff_pharm_1',
    requestedByName: 'Ramesh Pharmacist',
    requestedAt: '2026-12-02T09:00:00Z',
    createdAt: '2026-12-02T09:00:00Z',
    updatedAt: '2026-12-02T09:00:00Z',
  },
];

// Core Actions
export function registerMedicalGasCylinder(params: {
  actor: MedicalGasActorContext;
  cylinderCode: string;
  gasType: MedicalGasType;
  supplierId: string;
  supplierName: string;
  capacity: CylinderCapacity;
  serialNumber: string;
  batchNumber?: string;
  ownership: CylinderOwnership;
  branchId: string;
  storageLocation: string;
  acquisitionDate: string;
  hydrostaticTestDueDate?: string;
  notes?: string;
  existingCylinders: MedicalGasCylinderRecord[];
}): { cylinder: MedicalGasCylinderRecord; movement: CylinderMovementRecord } {
  if (!canActorManageCylinders(params.actor)) {
    throw new Error('Unauthorized: Only Admin and Pharmacist roles can register medical gas cylinders.');
  }
  if (!canActorAccessMedicalGasBranch(params.actor, params.branchId)) {
    throw new Error('Unauthorized: Staff cannot register cylinders outside their assigned branch.');
  }
  if (!params.cylinderCode || !params.serialNumber || !params.storageLocation) {
    throw new Error('Validation Error: Cylinder code, serial number, and storage location are required.');
  }

  const cleanCode = params.cylinderCode.trim();
  const cleanSerial = params.serialNumber.trim();

  // Prevent duplicate identifiers
  const duplicate = params.existingCylinders.find(
    (c) => c.cylinderCode.toLowerCase() === cleanCode.toLowerCase() || c.serialNumber.toLowerCase() === cleanSerial.toLowerCase()
  );
  if (duplicate) {
    throw new Error(`Duplicate Prevented: Cylinder with code "${cleanCode}" or serial number "${cleanSerial}" already exists.`);
  }

  const nowIso = new Date().toISOString();
  const cylinderId = `cyl_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`;

  const cylinder: MedicalGasCylinderRecord = {
    id: cylinderId,
    cylinderCode: cleanCode,
    gasType: params.gasType,
    supplierId: params.supplierId,
    supplierName: params.supplierName,
    capacity: params.capacity,
    serialNumber: cleanSerial,
    batchNumber: params.batchNumber?.trim(),
    ownership: params.ownership,
    branchId: params.branchId,
    storageLocation: params.storageLocation.trim(),
    acquisitionDate: params.acquisitionDate,
    status: 'Available',
    hydrostaticTestDueDate: params.hydrostaticTestDueDate,
    notes: params.notes?.trim(),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const movement: CylinderMovementRecord = {
    id: `mov_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
    movementCode: `MOV-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`,
    cylinderId,
    cylinderCode: cleanCode,
    branchId: params.branchId,
    movementType: 'Receipt',
    toLocation: params.storageLocation.trim(),
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    timestamp: nowIso,
    notes: `Initial receipt and registration of ${params.gasType} cylinder (${params.capacity}).`,
    createdAt: nowIso,
  };

  return { cylinder, movement };
}

export function moveCylinderLocation(params: {
  actor: MedicalGasActorContext;
  cylinder: MedicalGasCylinderRecord;
  newLocation: string;
  newStatus?: CylinderStatus;
  notes: string;
}): { cylinder: MedicalGasCylinderRecord; movement: CylinderMovementRecord } {
  if (!canActorManageCylinders(params.actor)) {
    throw new Error('Unauthorized: Only Admin and Pharmacist roles can update cylinder locations and statuses.');
  }
  if (!canActorAccessMedicalGasBranch(params.actor, params.cylinder.branchId)) {
    throw new Error('Unauthorized: Staff cannot move cylinders outside their assigned branch.');
  }
  if (!params.newLocation || params.newLocation.trim().length === 0) {
    throw new Error('Validation Error: Destination location is required.');
  }

  if (params.newStatus && params.newStatus !== params.cylinder.status) {
    assertValidCylinderStatusTransition(params.cylinder.status, params.newStatus);
  }

  const nowIso = new Date().toISOString();
  const nextStatus = params.newStatus || params.cylinder.status;

  const updatedCylinder: MedicalGasCylinderRecord = {
    ...params.cylinder,
    storageLocation: params.newLocation.trim(),
    status: nextStatus,
    updatedAt: nowIso,
  };

  const isIssue = nextStatus === 'In Use';
  const isReturn = nextStatus === 'Available' || nextStatus === 'Empty';
  const isQuarantine = nextStatus === 'Quarantined';
  const movementType = isIssue ? 'Issue' : isReturn ? 'Return' : isQuarantine ? 'Quarantine' : 'Transfer';

  const movement: CylinderMovementRecord = {
    id: `mov_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
    movementCode: `MOV-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`,
    cylinderId: params.cylinder.id,
    cylinderCode: params.cylinder.cylinderCode,
    branchId: params.cylinder.branchId,
    movementType,
    fromLocation: params.cylinder.storageLocation,
    toLocation: params.newLocation.trim(),
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    timestamp: nowIso,
    notes: params.notes.trim() || `Cylinder moved to ${params.newLocation} with status "${nextStatus}".`,
    createdAt: nowIso,
  };

  return { cylinder: updatedCylinder, movement };
}

export function createMedicalGasInspection(params: {
  actor: MedicalGasActorContext;
  cylinder: MedicalGasCylinderRecord;
  inspectionDate: string;
  outcome: 'Pass' | 'Fail' | 'Requires Review';
  checklist: Array<{ item: string; status: 'Pass' | 'Fail' | 'N/A'; observations?: string }>;
  generalObservations: string;
  safetyEscalationRequired: boolean;
  existingInspections: MedicalGasInspectionRecord[];
}): MedicalGasInspectionRecord {
  if (!canActorInspectCylinders(params.actor)) {
    throw new Error('Unauthorized: Only authorized staff (Admin, Pharmacist, Doctor) can conduct cylinder safety inspections.');
  }
  if (!canActorAccessMedicalGasBranch(params.actor, params.cylinder.branchId)) {
    throw new Error('Unauthorized: Staff cannot inspect cylinders outside their assigned branch.');
  }

  const year = new Date().getFullYear();
  const sequence = String(params.existingInspections.length + 1).padStart(3, '0');
  const inspectionCode = `INSP-MG-${year}-${sequence}`;
  const nowIso = new Date().toISOString();

  return {
    id: `insp_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
    inspectionCode,
    cylinderId: params.cylinder.id,
    cylinderCode: params.cylinder.cylinderCode,
    branchId: params.cylinder.branchId,
    storageLocation: params.cylinder.storageLocation,
    inspectorUid: params.actor.uid,
    inspectorName: params.actor.name,
    inspectorRole: params.actor.role,
    inspectionDate: params.inspectionDate,
    outcome: params.outcome,
    checklist: params.checklist,
    generalObservations: params.generalObservations.trim(),
    safetyEscalationRequired: params.safetyEscalationRequired,
    status: 'Pending Review',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function reviewAndApproveInspection(params: {
  actor: MedicalGasActorContext;
  inspection: MedicalGasInspectionRecord;
  cylinder: MedicalGasCylinderRecord;
  approve: boolean;
  reviewNotes: string;
}): { inspection: MedicalGasInspectionRecord; cylinder?: MedicalGasCylinderRecord } {
  if (!canActorApproveRefill(params.actor) && params.actor.role !== 'Pharmacist') {
    throw new Error('Unauthorized: Only Admin and Pharmacist roles can review and approve safety inspections.');
  }
  if (!canActorAccessMedicalGasBranch(params.actor, params.inspection.branchId)) {
    throw new Error('Unauthorized: Staff cannot approve inspections outside their assigned branch.');
  }

  const nowIso = new Date().toISOString();
  const updatedInspection: MedicalGasInspectionRecord = {
    ...params.inspection,
    status: params.approve ? 'Approved' : 'Rejected',
    reviewedByUid: params.actor.uid,
    reviewedByName: params.actor.name,
    reviewedAt: nowIso,
    reviewNotes: params.reviewNotes.trim(),
    updatedAt: nowIso,
  };

  let updatedCylinder: MedicalGasCylinderRecord | undefined;
  if (params.approve && params.inspection.outcome === 'Pass') {
    updatedCylinder = {
      ...params.cylinder,
      lastInspectionDate: params.inspection.inspectionDate,
      status: params.cylinder.status === 'Quarantined' || params.cylinder.status === 'Maintenance Required' ? 'Available' : params.cylinder.status,
      updatedAt: nowIso,
    };
  } else if (!params.approve || params.inspection.outcome === 'Fail') {
    updatedCylinder = {
      ...params.cylinder,
      status: 'Quarantined',
      updatedAt: nowIso,
    };
  }

  return { inspection: updatedInspection, cylinder: updatedCylinder };
}

export function createRefillRequest(params: {
  actor: MedicalGasActorContext;
  branchId: string;
  cylinderIds: string[];
  supplierId: string;
  supplierName: string;
  existingRefills: MedicalGasRefillRequestRecord[];
}): MedicalGasRefillRequestRecord {
  if (!canActorRequestRefill(params.actor)) {
    throw new Error('Unauthorized: Only Admin and Pharmacist roles can submit refill requests.');
  }
  if (!canActorAccessMedicalGasBranch(params.actor, params.branchId)) {
    throw new Error('Unauthorized: Staff cannot request refills outside their assigned branch.');
  }
  if (!params.cylinderIds || params.cylinderIds.length === 0) {
    throw new Error('Validation Error: At least one cylinder must be selected for refill.');
  }

  const year = new Date().getFullYear();
  const sequence = String(params.existingRefills.length + 1).padStart(4, '0');
  const refillCode = `REF-${year}-${sequence}`;
  const nowIso = new Date().toISOString();

  return {
    id: `ref_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
    refillCode,
    branchId: params.branchId,
    cylinderIds: params.cylinderIds,
    supplierId: params.supplierId,
    supplierName: params.supplierName,
    status: 'Pending Approval',
    requestedByUid: params.actor.uid,
    requestedByName: params.actor.name,
    requestedAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function approveOrProcessRefill(params: {
  actor: MedicalGasActorContext;
  refill: MedicalGasRefillRequestRecord;
  action: 'Approve' | 'Dispatch' | 'Receive' | 'Reject';
  notes: string;
  cylinders: MedicalGasCylinderRecord[];
}): { refill: MedicalGasRefillRequestRecord; updatedCylinders: MedicalGasCylinderRecord[]; movements: CylinderMovementRecord[] } {
  if (!canActorApproveRefill(params.actor) && params.action !== 'Receive') {
    throw new Error('Unauthorized: Only Admin can approve or reject refill requests.');
  }
  if (!canActorAccessMedicalGasBranch(params.actor, params.refill.branchId)) {
    throw new Error('Unauthorized: Staff cannot process refills outside their assigned branch.');
  }

  const nowIso = new Date().toISOString();
  let nextStatus = params.refill.status;
  const updatedCylinders: MedicalGasCylinderRecord[] = [...params.cylinders];
  const movements: CylinderMovementRecord[] = [];

  if (params.action === 'Approve') {
    nextStatus = 'Approved';
  } else if (params.action === 'Dispatch') {
    nextStatus = 'Dispatched to Supplier';
    params.refill.cylinderIds.forEach((cylId) => {
      const idx = updatedCylinders.findIndex((c) => c.id === cylId);
      if (idx >= 0) {
        updatedCylinders[idx] = { ...updatedCylinders[idx], status: 'Reserved', updatedAt: nowIso };
        movements.push({
          id: `mov_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          movementCode: `MOV-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`,
          cylinderId: cylId,
          cylinderCode: updatedCylinders[idx].cylinderCode,
          branchId: params.refill.branchId,
          movementType: 'Refill Dispatch',
          fromLocation: updatedCylinders[idx].storageLocation,
          toLocation: `Supplier Dispatched (${params.refill.supplierName})`,
          actorUid: params.actor.uid,
          actorName: params.actor.name,
          actorRole: params.actor.role,
          timestamp: nowIso,
          notes: `Dispatched for supplier refill. Refill Ref: ${params.refill.refillCode}`,
          createdAt: nowIso,
        });
      }
    });
  } else if (params.action === 'Receive') {
    nextStatus = 'Received & Verified';
    params.refill.cylinderIds.forEach((cylId) => {
      const idx = updatedCylinders.findIndex((c) => c.id === cylId);
      if (idx >= 0) {
        updatedCylinders[idx] = { ...updatedCylinders[idx], status: 'Available', updatedAt: nowIso };
        movements.push({
          id: `mov_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          movementCode: `MOV-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`,
          cylinderId: cylId,
          cylinderCode: updatedCylinders[idx].cylinderCode,
          branchId: params.refill.branchId,
          movementType: 'Refill Return',
          fromLocation: `Supplier (${params.refill.supplierName})`,
          toLocation: updatedCylinders[idx].storageLocation,
          actorUid: params.actor.uid,
          actorName: params.actor.name,
          actorRole: params.actor.role,
          timestamp: nowIso,
          notes: `Refilled cylinder received and verified available. Notes: ${params.notes}`,
          createdAt: nowIso,
        });
      }
    });
  } else if (params.action === 'Reject') {
    nextStatus = 'Rejected';
  }

  const updatedRefill: MedicalGasRefillRequestRecord = {
    ...params.refill,
    status: nextStatus,
    approvedByUid: params.action === 'Approve' ? params.actor.uid : params.refill.approvedByUid,
    approvedByName: params.action === 'Approve' ? params.actor.name : params.refill.approvedByName,
    approvedAt: params.action === 'Approve' ? nowIso : params.refill.approvedAt,
    approvalNotes: params.action === 'Approve' ? params.notes.trim() : params.refill.approvalNotes,
    receivedByUid: params.action === 'Receive' ? params.actor.uid : params.refill.receivedByUid,
    receivedByName: params.action === 'Receive' ? params.actor.name : params.refill.receivedByName,
    receivedAt: params.action === 'Receive' ? nowIso : params.refill.receivedAt,
    verificationNotes: params.action === 'Receive' ? params.notes.trim() : params.refill.verificationNotes,
    updatedAt: nowIso,
  };

  return { refill: updatedRefill, updatedCylinders, movements };
}

// Dashboard Metrics
export function computeMedicalGasDashboardMetrics(
  cylinders: MedicalGasCylinderRecord[],
  refills: MedicalGasRefillRequestRecord[],
  inspections: MedicalGasInspectionRecord[]
) {
  const totalCylinders = cylinders.length;
  const availableCount = cylinders.filter((c) => c.status === 'Available').length;
  const inUseCount = cylinders.filter((c) => c.status === 'In Use').length;
  const emptyCount = cylinders.filter((c) => c.status === 'Empty').length;
  const quarantinedCount = cylinders.filter((c) => c.status === 'Quarantined').length;
  const maintenanceCount = cylinders.filter((c) => c.status === 'Maintenance Required').length;

  const pendingRefillsCount = refills.filter((r) => ['Pending Approval', 'Approved', 'Dispatched to Supplier'].includes(r.status)).length;
  const pendingInspectionsCount = inspections.filter((i) => i.status === 'Pending Review').length;
  const safetyEscalationsCount = inspections.filter((i) => i.safetyEscalationRequired && i.status !== 'Approved').length;

  return {
    totalCylinders,
    availableCount,
    inUseCount,
    emptyCount,
    quarantinedCount,
    maintenanceCount,
    pendingRefillsCount,
    pendingInspectionsCount,
    safetyEscalationsCount,
  };
}

// Zero-PII CSV Export
export function exportMedicalGasCsv(cylinders: MedicalGasCylinderRecord[], refills: MedicalGasRefillRequestRecord[]): string {
  const headers = [
    'CylinderCode',
    'GasType',
    'Capacity',
    'SerialNumber',
    'Ownership',
    'BranchId',
    'StorageLocation',
    'Status',
    'SupplierName',
    'AcquisitionDate',
    'NextInspectionDate',
  ];

  const rows = cylinders.map((c) =>
    [
      c.cylinderCode,
      `"${c.gasType}"`,
      `"${c.capacity}"`,
      c.serialNumber,
      c.ownership,
      c.branchId,
      `"${c.storageLocation.replace(/"/g, '""')}"`,
      c.status,
      `"${c.supplierName.replace(/"/g, '""')}"`,
      c.acquisitionDate,
      c.nextInspectionDate || 'N/A',
    ].join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}
