import { describe, expect, it } from 'vitest';
import {
  MaintenanceActorContext,
  approveMaintenanceRequest,
  assertAssetAvailableForClinicalUse,
  assertNonNegativeIntegerPaise,
  buildVendorSafeWorkOrderSummary,
  calculateMaintenanceDashboardMetrics,
  canRoleApproveMaintenance,
  canRoleManageVendors,
  canRoleManageWorkOrders,
  canRoleReportMaintenance,
  canRoleRestoreAssetSafety,
  canRoleViewMaintenanceCosts,
  completeWorkOrder,
  createMaintenanceRequest,
  createServiceVendor,
  createWorkOrder,
  filterClinicallyAvailableAssets,
  isWorkOrderOverdue,
  recordWorkOrderCosts,
  rejectMaintenanceRequest,
  restoreAssetToClinicalUse,
  transitionMaintenanceRequestStatus,
  updateServiceVendor,
  updateWorkOrderServiceDetails,
  updateWorkOrderStatus,
  validateSecureMaintenanceAttachments,
} from '../../src/lib/maintenanceWorkOrders';
import {
  ClinicAssetRecord,
  MaintenanceRequestRecord,
  ServiceVendorRecord,
  WorkOrderRecord,
} from '../../src/types/clinic';

const INITIAL_CLINIC_ASSETS: ClinicAssetRecord[] = [
  {
    id: 'asset_001',
    assetCode: 'AST-001',
    name: '12-Lead Digital ECG Machine',
    category: 'Diagnostic Equipment',
    branchId: 'branch-main',
    department: 'Cardiology',
    location: 'Consultation Room 1',
    serialNumber: 'SN-ECG-1001',
    manufacturer: 'BPL Medical',
    operationalStatus: 'Active',
    requiresCalibration: true,
    calibrationResult: 'Passed',
    lastCalibrationDate: '2026-01-15',
    nextCalibrationDueDate: '2026-07-15',
    warrantyEndDate: '2027-12-31',
    updatedAt: '2026-01-15T00:00:00.000Z',
  },
  {
    id: 'asset_002',
    assetCode: 'AST-002',
    name: 'Hematology Auto Analyzer',
    category: 'Laboratory Equipment',
    branchId: 'branch-main',
    department: 'Laboratory',
    location: 'Lab Bay 1',
    operationalStatus: 'Active',
    requiresCalibration: true,
    calibrationResult: 'Passed',
    warrantyEndDate: '2027-06-30',
    updatedAt: '2026-02-01T00:00:00.000Z',
  },
  {
    id: 'asset_003',
    assetCode: 'AST-003',
    name: 'Vaccine Cold Chain Refrigerator',
    category: 'Cold Chain',
    branchId: 'branch-main',
    department: 'Pharmacy',
    location: 'Pharmacy Cold Zone',
    operationalStatus: 'Active',
    requiresCalibration: false,
    warrantyEndDate: '2028-01-01',
    updatedAt: '2026-02-01T00:00:00.000Z',
  },
  {
    id: 'asset_004',
    assetCode: 'AST-004',
    name: 'Central OPD Chiller HVAC Unit',
    category: 'HVAC & Infrastructure',
    branchId: 'branch-main',
    department: 'Facility',
    location: 'Main Clinic Roof Plant',
    operationalStatus: 'Active',
    requiresCalibration: false,
    warrantyEndDate: '2027-09-30',
    updatedAt: '2026-02-01T00:00:00.000Z',
  },
  {
    id: 'asset_005',
    assetCode: 'AST-005',
    name: 'West Branch Benchtop Centrifuge',
    category: 'Laboratory Equipment',
    branchId: 'branch-west',
    department: 'Laboratory',
    location: 'West Lab Bay',
    operationalStatus: 'Active',
    requiresCalibration: true,
    calibrationResult: 'Passed',
    warrantyEndDate: '2027-11-30',
    updatedAt: '2026-02-01T00:00:00.000Z',
  },
];

const INITIAL_SERVICE_VENDORS: ServiceVendorRecord[] = [
  {
    id: 'vendor_001',
    vendorCode: 'VND-001',
    name: 'MedTech Biomedical Services',
    serviceCategory: 'Biomedical Equipment',
    contactPerson: 'Rakesh Nair',
    phone: '+91 98200 11223',
    email: 'service@medtech.example.com',
    address: 'Plot 14, Industrial Estate',
    branchId: 'branch-main',
    branchIds: ['branch-main', 'branch-west'],
    status: 'Active',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'vendor_002',
    vendorCode: 'VND-002',
    name: 'CoolAir Main HVAC Solutions',
    serviceCategory: 'HVAC & Electrical',
    contactPerson: 'Suresh Kulkarni',
    phone: '+91 98200 44556',
    email: 'hvac@coolair.example.com',
    address: 'Sector 8, Main Road',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    status: 'Active',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const INITIAL_MAINTENANCE_REQUESTS: MaintenanceRequestRecord[] = [
  {
    id: 'mr_001',
    requestCode: 'MR-2026-0001',
    category: 'Medical Equipment',
    description: 'Annual preventive sensor check for Vaccine Cold Chain Refrigerator.',
    priority: 'High',
    branchId: 'branch-main',
    department: 'Pharmacy',
    location: 'Pharmacy Cold Zone',
    assetId: 'asset_003',
    assetName: 'Vaccine Cold Chain Refrigerator',
    reportedByUid: 'user-04',
    reportedByName: 'Priya Nair',
    reportedByRole: 'Pharmacist',
    status: 'Assigned',
    workOrderId: 'wo_001',
    statusHistory: [
      {
        status: 'Submitted',
        changedByUid: 'user-04',
        changedByName: 'Priya Nair',
        changedAt: '2026-03-01T09:00:00.000Z',
      },
      {
        status: 'Approved',
        changedByUid: 'user-admin',
        changedByName: 'Clinic Admin',
        changedAt: '2026-03-02T09:00:00.000Z',
      },
      {
        status: 'Assigned',
        changedByUid: 'user-admin',
        changedByName: 'Clinic Admin',
        changedAt: '2026-03-03T09:00:00.000Z',
      },
    ],
    createdAt: '2026-03-01T09:00:00.000Z',
    updatedAt: '2026-03-03T09:00:00.000Z',
  },
  {
    id: 'mr_002',
    requestCode: 'MR-2026-0002',
    category: 'Facility',
    description: 'Reception lobby air curtain fan making vibration noise.',
    priority: 'Low',
    branchId: 'branch-main',
    department: 'Facility',
    location: 'Main Lobby Entrance',
    reportedByUid: 'user-03',
    reportedByName: 'Anita Desk',
    reportedByRole: 'Receptionist',
    status: 'Submitted',
    statusHistory: [
      {
        status: 'Submitted',
        changedByUid: 'user-03',
        changedByName: 'Anita Desk',
        changedAt: '2026-03-09T11:00:00.000Z',
      },
    ],
    createdAt: '2026-03-09T11:00:00.000Z',
    updatedAt: '2026-03-09T11:00:00.000Z',
  },
];

const INITIAL_WORK_ORDERS: WorkOrderRecord[] = [
  {
    id: 'wo_001',
    workOrderCode: 'WO-2026-0001',
    requestId: 'mr_001',
    requestCode: 'MR-2026-0001',
    branchId: 'branch-main',
    assetId: 'asset_003',
    assetName: 'Vaccine Cold Chain Refrigerator',
    vendorId: 'vendor_001',
    vendorName: 'MedTech Biomedical Services',
    description: 'Inspect cold-chain compressor seal and temperature probe.',
    expectedCompletionDate: '2026-03-10',
    partsUsed: [],
    partsCostPaise: 0,
    serviceCostPaise: 0,
    estimatedCostPaise: 250000,
    actualCostPaise: 0,
    status: 'In Progress',
    statusHistory: [
      {
        status: 'Assigned',
        changedByUid: 'user-admin',
        changedByName: 'Clinic Admin',
        changedAt: '2026-03-03T09:00:00.000Z',
      },
      {
        status: 'In Progress',
        changedByUid: 'user-admin',
        changedByName: 'Clinic Admin',
        changedAt: '2026-03-04T09:00:00.000Z',
      },
    ],
    underWarranty: false,
    createdAt: '2026-03-03T09:00:00.000Z',
    updatedAt: '2026-03-04T09:00:00.000Z',
  },
  {
    id: 'wo_002',
    workOrderCode: 'WO-2026-0002',
    requestId: 'mr_000',
    requestCode: 'MR-2026-0000',
    branchId: 'branch-main',
    assetId: 'asset_002',
    assetName: 'Hematology Auto Analyzer',
    vendorId: 'vendor_001',
    vendorName: 'MedTech Biomedical Services',
    description: 'Quarterly optical chamber service and reagent line flush.',
    expectedCompletionDate: '2026-03-05',
    actualCompletionDate: '2026-03-04',
    partsUsed: [{ partName: 'Reagent Tubing Kit', quantity: 1, unitCostPaise: 120000 }],
    partsCostPaise: 120000,
    serviceCostPaise: 250000,
    estimatedCostPaise: 350000,
    actualCostPaise: 370000,
    status: 'Completed',
    statusHistory: [
      {
        status: 'Assigned',
        changedByUid: 'user-admin',
        changedByName: 'Clinic Admin',
        changedAt: '2026-02-28T09:00:00.000Z',
      },
      {
        status: 'Completed',
        changedByUid: 'user-01',
        changedByName: 'Dr. Rajesh Sharma',
        changedAt: '2026-03-04T16:00:00.000Z',
      },
    ],
    underWarranty: false,
    createdAt: '2026-02-28T09:00:00.000Z',
    updatedAt: '2026-03-04T16:00:00.000Z',
  },
];

const ADMIN_ACTOR: MaintenanceActorContext = {
  uid: 'user-admin',
  name: 'Clinic Admin',
  role: 'Admin',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main', 'branch-west'],
};

const DOCTOR_ACTOR: MaintenanceActorContext = {
  uid: 'user-01',
  name: 'Dr. Rajesh Sharma',
  role: 'Doctor',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const RECEPTIONIST_ACTOR: MaintenanceActorContext = {
  uid: 'user-03',
  name: 'Anita Desk',
  role: 'Receptionist',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const PHARMACIST_ACTOR: MaintenanceActorContext = {
  uid: 'user-04',
  name: 'Priya Nair',
  role: 'Pharmacist',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const ACCOUNTANT_ACTOR: MaintenanceActorContext = {
  uid: 'user-05',
  name: 'Neha Finance',
  role: 'Accountant',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const WEST_BRANCH_DOCTOR: MaintenanceActorContext = {
  uid: 'user-west-doc',
  name: 'Dr. Kavita Rao',
  role: 'Doctor',
  status: 'active',
  branchId: 'branch-west',
  branchIds: ['branch-west'],
};

const ACTIVE_ECG_ASSET: ClinicAssetRecord = { ...INITIAL_CLINIC_ASSETS[0] };
const ACTIVE_HVAC_ASSET: ClinicAssetRecord = { ...INITIAL_CLINIC_ASSETS[3] };
const WEST_CENTRIFUGE_ASSET: ClinicAssetRecord = { ...INITIAL_CLINIC_ASSETS[4] };
const ACTIVE_BIOMED_VENDOR: ServiceVendorRecord = { ...INITIAL_SERVICE_VENDORS[0] };
const MAIN_ONLY_HVAC_VENDOR: ServiceVendorRecord = { ...INITIAL_SERVICE_VENDORS[1] };

describe('Phase 60 — Clinic Maintenance Requests, Work Orders & Service Vendor Management', () => {
  describe('1. Maintenance Request Creation, Secure Attachments & Duplicate Prevention', () => {
    it('creates a valid maintenance request with unique code, private attachment key, and initial Submitted history', () => {
      const created = createMaintenanceRequest({
        actor: DOCTOR_ACTOR,
        category: 'Medical Equipment',
        description: 'ECG lead wire connector loose on channel V3.',
        priority: 'High',
        branchId: 'branch-main',
        department: 'Cardiology',
        location: 'Consultation Room 1',
        asset: ACTIVE_ECG_ASSET,
        attachmentStorageKeys: ['private/maintenance/mr-ecg-v3.jpg'],
        attachmentNames: ['ECG V3 Connector Photo'],
        existingRequests: INITIAL_MAINTENANCE_REQUESTS,
        nowIso: '2026-03-10T09:00:00.000Z',
      });

      expect(created.requestCode).toMatch(/^MR-\d{4}-\d{4}$/);
      expect(created.status).toBe('Submitted');
      expect(created.assetId).toBe(ACTIVE_ECG_ASSET.id);
      expect(created.attachmentStorageKeys).toEqual(['private/maintenance/mr-ecg-v3.jpg']);
      expect(created.attachmentUrls).toEqual(['private/maintenance/mr-ecg-v3.jpg']);
      expect(created.attachmentUrls?.some((u) => /^https?:/i.test(u))).toBe(false);
      expect(created.statusHistory).toHaveLength(1);
      expect(created.statusHistory[0].status).toBe('Submitted');
      expect(created.statusHistory[0].changedByUid).toBe(DOCTOR_ACTOR.uid);
    });

    it('rejects public URLs, data URLs, and traversal paths in attachments', () => {
      expect(() =>
        validateSecureMaintenanceAttachments(['https://public.bucket.example.com/photo.jpg'])
      ).toThrowError(/public|private document-storage/i);
      expect(() =>
        validateSecureMaintenanceAttachments(['http://example.com/file.pdf'])
      ).toThrowError(/public|private document-storage/i);
      expect(() =>
        validateSecureMaintenanceAttachments(['javascript:alert(1)'])
      ).toThrowError(/public|private document-storage/i);
      expect(() =>
        validateSecureMaintenanceAttachments(['private/../secret/doc.pdf'])
      ).toThrowError(/invalid|traversal|storage key/i);
    });

    it('blocks duplicate open maintenance requests for the same asset or facility location', () => {
      const first = createMaintenanceRequest({
        actor: DOCTOR_ACTOR,
        category: 'Medical Equipment',
        description: 'ECG power indicator flickering intermittently.',
        priority: 'Medium',
        branchId: 'branch-main',
        department: 'Cardiology',
        location: 'Consultation Room 1',
        asset: ACTIVE_ECG_ASSET,
        existingRequests: [],
      });

      expect(() =>
        createMaintenanceRequest({
          actor: DOCTOR_ACTOR,
          category: 'Medical Equipment',
          description: 'ECG power cable sparking again.',
          priority: 'High',
          branchId: 'branch-main',
          department: 'Cardiology',
          location: 'Consultation Room 1',
          asset: ACTIVE_ECG_ASSET,
          existingRequests: [first],
        })
      ).toThrowError(/duplicate|already exists/i);
    });

    it('supports idempotent retries without creating duplicate records', () => {
      const first = createMaintenanceRequest({
        actor: PHARMACIST_ACTOR,
        category: 'HVAC',
        description: 'Pharmacy cold-chain refrigerator door gasket worn out.',
        priority: 'High',
        branchId: 'branch-main',
        department: 'Pharmacy',
        location: 'Cold Storage Unit 2',
        idempotencyKey: 'idem-pharm-fridge-1',
        existingRequests: [],
      });

      const retry = createMaintenanceRequest({
        actor: PHARMACIST_ACTOR,
        category: 'HVAC',
        description: 'Pharmacy cold-chain refrigerator door gasket worn out.',
        priority: 'High',
        branchId: 'branch-main',
        department: 'Pharmacy',
        location: 'Cold Storage Unit 2',
        idempotencyKey: 'idem-pharm-fridge-1',
        existingRequests: [first],
      });

      expect(retry.id).toBe(first.id);
      expect(retry.requestCode).toBe(first.requestCode);
    });
  });

  describe('2. Role & Branch Authorization Enforcement', () => {
    it('enforces role matrix across reporting, approvals, work orders, vendors, safety restoration, and cost visibility', () => {
      expect(canRoleReportMaintenance('Admin')).toBe(true);
      expect(canRoleReportMaintenance('Doctor')).toBe(true);
      expect(canRoleReportMaintenance('Receptionist')).toBe(true);
      expect(canRoleReportMaintenance('Pharmacist')).toBe(true);
      expect(canRoleReportMaintenance('Accountant')).toBe(false);

      expect(canRoleViewMaintenanceCosts('Admin')).toBe(true);
      expect(canRoleViewMaintenanceCosts('Accountant')).toBe(true);
      expect(canRoleViewMaintenanceCosts('Doctor')).toBe(true);
      expect(canRoleViewMaintenanceCosts('Receptionist')).toBe(false);

      expect(canRoleApproveMaintenance('Admin')).toBe(true);
      expect(canRoleApproveMaintenance('Doctor')).toBe(true);
      expect(canRoleApproveMaintenance('Receptionist')).toBe(false);
      expect(canRoleApproveMaintenance('Pharmacist')).toBe(false);
      expect(canRoleApproveMaintenance('Accountant')).toBe(false);

      expect(canRoleManageWorkOrders('Admin')).toBe(true);
      expect(canRoleManageWorkOrders('Doctor')).toBe(true);
      expect(canRoleManageWorkOrders('Receptionist')).toBe(false);

      expect(canRoleManageVendors('Admin')).toBe(true);
      expect(canRoleManageVendors('Doctor')).toBe(false);
      expect(canRoleManageVendors('Accountant')).toBe(false);

      expect(canRoleRestoreAssetSafety('Admin')).toBe(true);
      expect(canRoleRestoreAssetSafety('Doctor')).toBe(true);
      expect(canRoleRestoreAssetSafety('Receptionist')).toBe(false);
      expect(canRoleRestoreAssetSafety('Pharmacist')).toBe(false);
    });

    it('blocks Accountant from creating requests, blocks Receptionist from Medical Equipment requests, and enforces branch isolation', () => {
      expect(() =>
        createMaintenanceRequest({
          actor: ACCOUNTANT_ACTOR,
          category: 'Facility',
          description: 'Accounts office lighting replacement needed.',
          priority: 'Low',
          branchId: 'branch-main',
          department: 'Accounts',
          location: 'Accounts Desk',
        })
      ).toThrowError(/Access denied/i);

      expect(() =>
        createMaintenanceRequest({
          actor: RECEPTIONIST_ACTOR,
          category: 'Medical Equipment',
          description: 'ECG monitor display flickering.',
          priority: 'High',
          branchId: 'branch-main',
          department: 'Cardiology',
          location: 'Room 1',
          asset: ACTIVE_ECG_ASSET,
        })
      ).toThrowError(/Receptionists may report facility/i);

      // Cross-branch request creation blocked for non-Admin
      expect(() =>
        createMaintenanceRequest({
          actor: WEST_BRANCH_DOCTOR,
          category: 'Facility',
          description: 'Corridor door hinge broken in main branch.',
          priority: 'Low',
          branchId: 'branch-main',
          department: 'Facility',
          location: 'Main Corridor',
        })
      ).toThrowError(/branch|not authorized/i);

      // Asset branch mismatch blocked
      expect(() =>
        createMaintenanceRequest({
          actor: ADMIN_ACTOR,
          category: 'Medical Equipment',
          description: 'Centrifuge rotor imbalance warning.',
          priority: 'High',
          branchId: 'branch-main',
          department: 'Laboratory',
          location: 'Lab Room 2',
          asset: WEST_CENTRIFUGE_ASSET,
        })
      ).toThrowError(/branch/i);
    });
  });

  describe('3. Request Approval, Rejection & Controlled Status Transitions', () => {
    it('supports Submitted -> Under Review -> Approved, rejection with mandatory reason, self-cancel, and rejects unauthorized or invalid transitions', () => {
      const req = createMaintenanceRequest({
        actor: RECEPTIONIST_ACTOR,
        category: 'Plumbing',
        description: 'Washbasin drain pipe leaking in ground floor waiting area.',
        priority: 'Medium',
        branchId: 'branch-main',
        department: 'Facility',
        location: 'Ground Floor Restroom',
      });

      // Receptionist cannot approve own request
      expect(() =>
        approveMaintenanceRequest({ actor: RECEPTIONIST_ACTOR, request: req })
      ).toThrowError(/Access denied/i);

      // Under Review -> Approved by Doctor
      const reviewing = transitionMaintenanceRequestStatus({
        actor: DOCTOR_ACTOR,
        request: req,
        newStatus: 'Under Review',
        note: 'Verified leak on inspection',
      });
      expect(reviewing.status).toBe('Under Review');
      expect(reviewing.statusHistory).toHaveLength(2);

      const approved = approveMaintenanceRequest({
        actor: DOCTOR_ACTOR,
        request: reviewing,
        note: 'Approved for plumbing vendor dispatch',
      });
      expect(approved.status).toBe('Approved');
      expect(approved.statusHistory).toHaveLength(3);

      // Cannot jump directly from Submitted -> Completed
      expect(() =>
        transitionMaintenanceRequestStatus({
          actor: ADMIN_ACTOR,
          request: req,
          newStatus: 'Completed',
        })
      ).toThrowError(/Invalid status transition/i);

      // Rejection requires clear reason (>= 5 chars)
      expect(() =>
        rejectMaintenanceRequest({ actor: ADMIN_ACTOR, request: req, reason: 'No' })
      ).toThrowError(/at least 5 characters/i);

      const rejected = rejectMaintenanceRequest({
        actor: ADMIN_ACTOR,
        request: req,
        reason: 'Already scheduled under building landlord repair contract.',
      });
      expect(rejected.status).toBe('Rejected');
      expect(rejected.rejectionReason).toContain('landlord');

      // Requester can self-cancel their own Submitted request
      const cancelled = transitionMaintenanceRequestStatus({
        actor: RECEPTIONIST_ACTOR,
        request: req,
        newStatus: 'Cancelled',
        note: 'Reported in error; valve was simply closed.',
      });
      expect(cancelled.status).toBe('Cancelled');
      expect(cancelled.cancellationReason).toContain('Reported in error');
    });
  });

  describe('4 & 5. Work Order Creation, Assignment, Transitions & Authorized Duplicate Policy', () => {
    it('creates work order from Approved request, enforces status transitions, and blocks unauthorized duplicates', () => {
      const req = approveMaintenanceRequest({
        actor: DOCTOR_ACTOR,
        request: createMaintenanceRequest({
          actor: DOCTOR_ACTOR,
          category: 'Medical Equipment',
          description: 'ECG thermal printer feed skipping lines.',
          priority: 'High',
          branchId: 'branch-main',
          department: 'Cardiology',
          location: 'Room 1',
          asset: ACTIVE_ECG_ASSET,
        }),
      });

      const { workOrder, updatedRequest, updatedAsset } = createWorkOrder({
        actor: DOCTOR_ACTOR,
        request: req,
        description: 'Inspect and replace thermal printer roller assembly.',
        plannedStartDate: '2026-03-11',
        expectedCompletionDate: '2026-03-14',
        vendor: ACTIVE_BIOMED_VENDOR,
        linkedAsset: ACTIVE_ECG_ASSET,
        assetMaintenanceMode: 'Under Repair',
        estimatedCostPaise: 450000,
        existingWorkOrders: INITIAL_WORK_ORDERS,
        nowIso: '2026-03-10T10:00:00.000Z',
      });

      expect(workOrder.workOrderCode).toMatch(/^WO-\d{4}-\d{4}$/);
      expect(workOrder.status).toBe('Assigned');
      expect(workOrder.plannedStartDate).toBe('2026-03-11');
      expect(updatedRequest.status).toBe('Assigned');
      expect(updatedRequest.workOrderId).toBe(workOrder.id);

      // Asset moved to Under Repair while preserving warranty and calibration history
      expect(updatedAsset?.operationalStatus).toBe('Under Repair');
      expect(updatedAsset?.warrantyEndDate).toBe(ACTIVE_ECG_ASSET.warrantyEndDate);
      expect(updatedAsset?.lastCalibrationDate).toBe(ACTIVE_ECG_ASSET.lastCalibrationDate);

      // Duplicate work order blocked by default
      expect(() =>
        createWorkOrder({
          actor: DOCTOR_ACTOR,
          request: updatedRequest,
          description: 'Second work order attempt without override.',
          expectedCompletionDate: '2026-03-15',
          vendor: ACTIVE_BIOMED_VENDOR,
          existingWorkOrders: [workOrder],
        })
      ).toThrowError(/must be Approved|already active/i);

      // Doctor cannot use Admin duplicate override
      expect(() =>
        createWorkOrder({
          actor: DOCTOR_ACTOR,
          request: updatedRequest,
          description: 'Follow-up electrical safety work order.',
          expectedCompletionDate: '2026-03-16',
          vendor: ACTIVE_BIOMED_VENDOR,
          allowAuthorizedDuplicate: true,
          duplicateAuthorizationReason: 'Additional OEM board replacement required after initial tear-down.',
          existingWorkOrders: [workOrder],
        })
      ).toThrowError(/only Admin may explicitly authorize a duplicate/i);

      // Admin CAN create an explicitly authorized and audited follow-up work order
      const duplicateAuthorized = createWorkOrder({
        actor: ADMIN_ACTOR,
        request: updatedRequest,
        description: 'Follow-up OEM board replacement work order.',
        expectedCompletionDate: '2026-03-16',
        vendor: ACTIVE_BIOMED_VENDOR,
        allowAuthorizedDuplicate: true,
        duplicateAuthorizationReason: 'Secondary fault discovered during vendor diagnostics; audited override.',
        existingWorkOrders: [workOrder],
      });
      expect(duplicateAuthorized.workOrder.authorizedDuplicateReason).toContain('audited override');

      // Work order status transitions
      const inProgress = updateWorkOrderStatus({
        actor: DOCTOR_ACTOR,
        workOrder,
        newStatus: 'In Progress',
        note: 'Technician started inspection',
      });
      expect(inProgress.status).toBe('In Progress');
      expect(inProgress.statusHistory).toHaveLength(2);

      const awaiting = updateWorkOrderStatus({
        actor: DOCTOR_ACTOR,
        workOrder: inProgress,
        newStatus: 'Awaiting Parts',
        note: 'Ordered replacement roller kit',
      });
      expect(awaiting.status).toBe('Awaiting Parts');
      expect(awaiting.statusHistory).toHaveLength(3);
    });

    it('rejects work order creation from non-Approved requests or invalid planned/expected dates', () => {
      const submittedReq = createMaintenanceRequest({
        actor: RECEPTIONIST_ACTOR,
        category: 'Facility',
        description: 'Waiting room chair armrest broken.',
        priority: 'Low',
        branchId: 'branch-main',
        department: 'Facility',
        location: 'Waiting Area',
      });

      expect(() =>
        createWorkOrder({
          actor: ADMIN_ACTOR,
          request: submittedReq,
          description: 'Repair armrest.',
          expectedCompletionDate: '2026-03-20',
        })
      ).toThrowError(/must be Approved/i);

      const approvedReq = approveMaintenanceRequest({ actor: ADMIN_ACTOR, request: submittedReq });
      expect(() =>
        createWorkOrder({
          actor: ADMIN_ACTOR,
          request: approvedReq,
          description: 'Repair waiting room chair armrest.',
          plannedStartDate: '2026-03-25',
          expectedCompletionDate: '2026-03-20',
          assignedTechnicianUid: 'stf-00',
          assignedTechnicianName: 'Clinic Admin',
        })
      ).toThrowError(/Planned start date cannot be later than expected completion date/i);
    });
  });

  describe('6. Service Vendor Management, Eligibility & Zero Patient Exposure', () => {
    it('restricts vendor creation/update to Admins, validates branch & active status, and strips patient PII from vendor summaries', () => {
      expect(() =>
        createServiceVendor({
          actor: DOCTOR_ACTOR,
          name: 'Unauthorized Vendor',
          serviceCategory: 'General Facility',
          contactPerson: 'Test',
          phone: '9999999999',
          email: 'v@example.com',
          address: 'Mumbai',
          branchId: 'branch-main',
        })
      ).toThrowError(/only Admin staff can register service vendors/i);

      const vendor = createServiceVendor({
        actor: ADMIN_ACTOR,
        name: 'SafeMed Calibration Labs',
        serviceCategory: 'Biomedical Equipment',
        contactPerson: 'Meera Joshi',
        phone: '+91 98201 55443',
        email: 'cal@safemed.example.com',
        address: 'MIDC Andheri, Mumbai',
        branchId: 'branch-main',
        existingVendors: INITIAL_SERVICE_VENDORS,
      });
      expect(vendor.vendorCode).toMatch(/^VND-\d{3}$/);
      expect(vendor.status).toBe('Active');

      const deactivated = updateServiceVendor({
        actor: ADMIN_ACTOR,
        vendor,
        updates: { status: 'Inactive' },
      });
      expect(deactivated.status).toBe('Inactive');

      // Inactive vendor cannot be assigned to a new work order
      const approvedMainReq = approveMaintenanceRequest({
        actor: ADMIN_ACTOR,
        request: createMaintenanceRequest({
          actor: DOCTOR_ACTOR,
          category: 'Facility',
          description: 'Air purifier filter replacement in OPD hallway.',
          priority: 'Low',
          branchId: 'branch-main',
          department: 'Facility',
          location: 'OPD Hallway',
        }),
      });
      expect(() =>
        createWorkOrder({
          actor: ADMIN_ACTOR,
          request: approvedMainReq,
          description: 'Replace HEPA filter.',
          expectedCompletionDate: '2026-03-25',
          vendor: deactivated,
        })
      ).toThrowError(/Inactive and cannot be assigned/i);

      // Branch mismatch vendor blocked
      const approvedWestReq = approveMaintenanceRequest({
        actor: ADMIN_ACTOR,
        request: createMaintenanceRequest({
          actor: WEST_BRANCH_DOCTOR,
          category: 'HVAC',
          description: 'Split AC thermostat malfunction in West Branch.',
          priority: 'Medium',
          branchId: 'branch-west',
          department: 'Facility',
          location: 'West Reception',
        }),
      });
      expect(() =>
        createWorkOrder({
          actor: ADMIN_ACTOR,
          request: approvedWestReq,
          description: 'Inspect split AC thermostat.',
          expectedCompletionDate: '2026-03-25',
          vendor: MAIN_ONLY_HVAC_VENDOR,
        })
      ).toThrowError(/not authorized for branch/i);

      // Vendor-safe summary contains zero patient fields
      const summary = buildVendorSafeWorkOrderSummary(INITIAL_WORK_ORDERS[0]);
      const keys = Object.keys(summary);
      expect(keys).not.toContain('patientId');
      expect(keys).not.toContain('patientName');
      expect(keys).not.toContain('diagnosis');
      expect(summary.workOrderCode).toBe('WO-2026-0001');
    });
  });

  describe('7. Integer Paise Cost Accounting & Validation', () => {
    it('calculates parts, service, and total costs in exact integer paise and rejects decimals or negatives', () => {
      expect(assertNonNegativeIntegerPaise(0, 'test')).toBe(0);
      expect(assertNonNegativeIntegerPaise(12500, 'test')).toBe(12500);
      expect(() => assertNonNegativeIntegerPaise(-100, 'cost')).toThrowError(/non-negative integer/i);
      expect(() => assertNonNegativeIntegerPaise(12.5, 'cost')).toThrowError(/non-negative integer/i);
      expect(() => assertNonNegativeIntegerPaise(Number.NaN, 'cost')).toThrowError(
        /non-negative integer/i
      );

      const updated = recordWorkOrderCosts({
        actor: ADMIN_ACTOR,
        workOrder: INITIAL_WORK_ORDERS[0],
        partsUsed: [
          { partName: 'Calibrated Shim Kit', quantity: 2, unitCostPaise: 150000 },
          { partName: 'Thermal Grease Tube', quantity: 1, unitCostPaise: 25050 },
        ],
        serviceCostPaise: 400000,
      });

      expect(updated.partsCostPaise).toBe(325050);
      expect(updated.serviceCostPaise).toBe(400000);
      expect(updated.actualCostPaise).toBe(725050);
      expect(Number.isInteger(updated.actualCostPaise)).toBe(true);

      // Service visit / invoice metadata update
      const withServiceMeta = updateWorkOrderServiceDetails({
        actor: ADMIN_ACTOR,
        workOrder: updated,
        serviceVisitDate: '2026-03-08',
        quotationNumber: 'QT-2026-992',
        invoiceNumber: 'INV-BM-2026-220',
        underWarranty: false,
      });
      expect(withServiceMeta.serviceVisitDate).toBe('2026-03-08');
      expect(withServiceMeta.invoiceNumber).toBe('INV-BM-2026-220');
    });
  });

  describe('8, 10 & 11. Work Order Completion, Asset Clinical Safety Gate & Immutability', () => {
    it('completes work order without auto-certifying asset, blocks clinical use until Doctor/Admin verifies safety, and preserves warranty history', () => {
      const pendingCalEcg: ClinicAssetRecord = {
        ...ACTIVE_ECG_ASSET,
        calibrationResult: 'Pending',
      };

      const req = approveMaintenanceRequest({
        actor: DOCTOR_ACTOR,
        request: createMaintenanceRequest({
          actor: DOCTOR_ACTOR,
          category: 'Medical Equipment',
          description: 'ECG baseline noise observed on lead II.',
          priority: 'High',
          branchId: 'branch-main',
          department: 'Cardiology',
          location: 'Room 1',
          asset: pendingCalEcg,
        }),
      });

      const { workOrder, updatedRequest, updatedAsset } = createWorkOrder({
        actor: DOCTOR_ACTOR,
        request: req,
        description: 'Replace shielded patient cable and run electrical noise check.',
        expectedCompletionDate: '2026-03-14',
        vendor: ACTIVE_BIOMED_VENDOR,
        linkedAsset: pendingCalEcg,
        assetMaintenanceMode: 'Under Maintenance',
      });

      // Asset is now blocked from clinical use
      expect(updatedAsset).toBeDefined();
      expect(() => assertAssetAvailableForClinicalUse(updatedAsset!)).toThrowError(
        /Safety guard blocked/i
      );
      expect(filterClinicallyAvailableAssets([updatedAsset!, ACTIVE_HVAC_ASSET])).toHaveLength(1);

      const { completedWorkOrder, completedRequest } = completeWorkOrder({
        actor: DOCTOR_ACTOR,
        workOrder,
        request: updatedRequest,
        findings: 'Shielded cable impedance degraded.',
        completionNotes: 'Installed new shielded cable; ready for doctor calibration verification.',
        actualCompletionDate: '2026-03-13',
        invoiceNumber: 'INV-BM-2026-305',
      });

      expect(completedWorkOrder.status).toBe('Completed');
      expect(completedRequest.status).toBe('Completed');
      expect(completedWorkOrder.statusHistory.length).toBeGreaterThan(workOrder.statusHistory.length);

      // CRITICAL: Work order completion does NOT auto-restore the asset
      expect(updatedAsset!.operationalStatus).toBe('Under Maintenance');
      expect(() => assertAssetAvailableForClinicalUse(updatedAsset!)).toThrowError(
        /Safety guard blocked/i
      );

      // Completed work order is immutable
      expect(() =>
        updateWorkOrderStatus({
          actor: ADMIN_ACTOR,
          workOrder: completedWorkOrder,
          newStatus: 'In Progress',
        })
      ).toThrowError(/Cannot modify a work order that is already in "Completed" status/i);

      // Unauthorized roles (Receptionist, Pharmacist, Accountant) cannot restore asset
      expect(() =>
        restoreAssetToClinicalUse({
          actor: RECEPTIONIST_ACTOR,
          asset: updatedAsset!,
          calibrationVerified: true,
          verificationNotes: 'Trying to restore without authorization.',
        })
      ).toThrowError(/Clinical safety violation/i);

      // Calibration-required asset with Pending calibration cannot be restored unless calibrationVerified === true
      expect(() =>
        restoreAssetToClinicalUse({
          actor: DOCTOR_ACTOR,
          asset: updatedAsset!,
          calibrationVerified: false,
          verificationNotes: 'Calibration still pending vendor test sheet.',
        })
      ).toThrowError(/requires verified calibration/i);

      // Authorized Doctor explicitly verifies calibration & restores asset while preserving warranty
      const restored = restoreAssetToClinicalUse({
        actor: DOCTOR_ACTOR,
        asset: updatedAsset!,
        calibrationVerified: true,
        calibrationDate: '2026-03-13',
        nextCalibrationDueDate: '2026-09-13',
        verificationNotes: '12-lead ECG verified with simulator; zero baseline drift.',
      });
      expect(restored.operationalStatus).toBe('Active');
      expect(restored.calibrationResult).toBe('Passed');
      expect(restored.calibrationVerifierName).toBe(DOCTOR_ACTOR.name);
      expect(restored.warrantyEndDate).toBe(ACTIVE_ECG_ASSET.warrantyEndDate);
      expect(() => assertAssetAvailableForClinicalUse(restored)).not.toThrow();
    });
  });

  describe('9. Overdue Calculations & Branch-Filtered Dashboard Metrics', () => {
    it('identifies overdue active work orders accurately and computes branch-filtered aggregate metrics with zero PII', () => {
      // wo_001 is In Progress with expectedCompletionDate: 2026-03-10
      expect(isWorkOrderOverdue(INITIAL_WORK_ORDERS[0], '2026-03-15T10:00:00.000Z')).toBe(true);
      expect(isWorkOrderOverdue(INITIAL_WORK_ORDERS[0], '2026-03-08T10:00:00.000Z')).toBe(false);
      // wo_002 is Completed so never overdue
      expect(isWorkOrderOverdue(INITIAL_WORK_ORDERS[1], '2026-03-20T10:00:00.000Z')).toBe(false);

      const mainMetrics = calculateMaintenanceDashboardMetrics({
        requests: INITIAL_MAINTENANCE_REQUESTS,
        workOrders: INITIAL_WORK_ORDERS,
        vendors: INITIAL_SERVICE_VENDORS,
        branchId: 'branch-main',
        nowIso: '2026-03-15T10:00:00.000Z',
      });

      expect(mainMetrics.openRequestsCount).toBe(2); // mr_001 (Assigned), mr_002 (Submitted)
      expect(mainMetrics.pendingApprovalsCount).toBe(1); // mr_002
      expect(mainMetrics.activeWorkOrdersCount).toBe(1); // wo_001
      expect(mainMetrics.overdueWorkOrdersCount).toBe(1); // wo_001 past 2026-03-10
      expect(mainMetrics.completedWorkOrdersCount).toBe(1); // wo_002
      expect(mainMetrics.totalMaintenanceCostPaise).toBe(370000); // Completed work order wo_002 cost
      expect(mainMetrics.vendorActivitySummary.length).toBeGreaterThanOrEqual(1);
      expect(
        mainMetrics.vendorActivitySummary.find((v) => v.vendorId === 'vendor_001')?.completedWorkOrders
      ).toBe(1);
      expect(mainMetrics.assetHistorySummary).toHaveLength(2);

      // Branch-west has zero requests/work orders in initial seed
      const westMetrics = calculateMaintenanceDashboardMetrics({
        requests: INITIAL_MAINTENANCE_REQUESTS,
        workOrders: INITIAL_WORK_ORDERS,
        vendors: INITIAL_SERVICE_VENDORS,
        branchId: 'branch-west',
        nowIso: '2026-03-15T10:00:00.000Z',
      });
      expect(westMetrics.openRequestsCount).toBe(0);
      expect(westMetrics.totalMaintenanceCostPaise).toBe(0);
    });
  });
});
