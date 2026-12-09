import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  ProcurementActorContext,
  assertNonNegativeIntegerPaise,
  assertZeroPatientPiiInProcurementText,
  buildSafeProcurementQuotationStorageKey,
  canActorAccessProcurementBranch,
  isProcurementRequestCategoryAllowedForRole,
  createProcurementRequestDomain,
  submitProcurementRequestDomain,
  amendProcurementRequestDomain,
  resolveApprovalPolicyForBranch,
  reviewOrApproveProcurementRequestDomain,
  computeReorderAndStockSuggestions,
  createOrReviseQuotationDomain,
  selectQuotationForRequestDomain,
  compareSupplierQuotations,
  convertApprovedRequestToPurchaseOrderDomain,
  applyReceiptQuantitiesToPurchaseOrder,
  syncProcurementRequestFromPurchaseReceiptDomain,
  saveProcurementBudgetConfigDomain,
  summarizeProcurementBudgetsAndCosts,
  recordVendorPerformanceObservationDomain,
  computeVendorPerformanceSummaries,
  buildProcurementDashboardMetrics,
} from '../../src/lib/procurement';
import {
  ClinicBranch,
  Expense,
  Medicine,
  MedicineBatch,
  ProcurementApprovalPolicyConfig,
  ProcurementRequestRecord,
  PurchaseInvoice,
  PurchaseOrder,
  PurchaseReceipt,
  PurchaseReturn,
  Supplier,
  SupplierPayment,
} from '../../src/types/clinic';
import { DEFAULT_ROLE_PERMISSIONS } from '../../src/lib/permissions';
import { buildProcurementNotification } from '../../src/lib/notifications';

const ADMIN_ACTOR: ProcurementActorContext = {
  uid: 'uid-admin-test',
  name: 'Clinic Admin',
  role: 'Admin',
  branchId: 'branch-main',
  branchIds: ['branch-main', 'branch-west'],
};

const PHARMACIST_ACTOR: ProcurementActorContext = {
  uid: 'uid-pharm-test',
  name: 'Priya Pharmacist',
  role: 'Pharmacist',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const DOCTOR_ACTOR: ProcurementActorContext = {
  uid: 'uid-doc-test',
  name: 'Dr. Vikram',
  role: 'Doctor',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const RECEPTION_ACTOR: ProcurementActorContext = {
  uid: 'uid-rec-test',
  name: 'Anita Desk',
  role: 'Receptionist',
  branchId: 'branch-west',
  branchIds: ['branch-west'],
};

const ACCOUNTANT_ACTOR: ProcurementActorContext = {
  uid: 'uid-acct-test',
  name: 'Neha Finance',
  role: 'Accountant',
  branchId: 'branch-main',
  branchIds: ['branch-main', 'branch-west'],
};

const TEST_SUPPLIERS: Supplier[] = [
  {
    id: 'sup-test-1',
    supplierId: 'SUP-001',
    name: 'Apollo MedSolutions Pvt Ltd',
    contactPerson: 'Suresh Rao',
    phone: '9800000001',
    email: 'orders@apollomed-test.example',
    gstin: '27AAACA0000A1Z5',
    drugLicenseNo: 'DL-MH-1001',
    address: 'Unit 4, Pharma Park',
    creditDays: 30,
    openingBalance: 0,
    balanceDue: 0,
    status: 'Active',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  },
  {
    id: 'sup-test-2',
    supplierId: 'SUP-002',
    name: 'MedLine Healthcare Distributors',
    contactPerson: 'Kavita Desai',
    phone: '9800000002',
    email: 'quotes@medline-test.example',
    gstin: '27AAACB0000B1Z5',
    drugLicenseNo: 'DL-MH-1002',
    address: 'Plot 12, Industrial Estate',
    creditDays: 15,
    openingBalance: 0,
    balanceDue: 0,
    status: 'Active',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  },
];

const TEST_BRANCHES: ClinicBranch[] = [
  {
    id: 'branch-main',
    code: 'MAIN',
    name: 'Main Clinic Branch',
    address: 'Primary Campus',
    phone: '022-4000-0001',
    email: 'main@smartcare-test.example',
    timezone: 'Asia/Kolkata',
    openingHours: '09:00',
    closingHours: '21:00',
    active: true,
    isDefault: true,
    updatedAt: '2026-01-01',
  },
  {
    id: 'branch-west',
    code: 'WEST',
    name: 'West Satellite Branch',
    address: 'West Wing',
    phone: '022-4000-0002',
    email: 'west@smartcare-test.example',
    timezone: 'Asia/Kolkata',
    openingHours: '09:00',
    closingHours: '18:00',
    active: true,
    isDefault: false,
    updatedAt: '2026-01-01',
  },
];

const TEST_POLICY: ProcurementApprovalPolicyConfig = {
  id: 'pol-test-1',
  branchId: 'ALL',
  requireSeparationOfDuties: true,
  standardApprovalLimitPaise: 5000000, // ₹50,000
  allowAccountantApproval: true,
  requireQuotationAbovePaise: 2500000, // ₹25,000
  active: true,
  updatedByUid: ADMIN_ACTOR.uid,
  updatedByName: ADMIN_ACTOR.name,
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('Phase 66: Clinic Procurement, Purchase Planning & Vendor Performance', () => {
  it('enforces zero patient PII and non-negative integer paise validation', () => {
    expect(() =>
      assertZeroPatientPiiInProcurementText('Patient Name: John Doe', 'justification')
    ).toThrow(/Privacy guard/i);
    expect(() =>
      assertZeroPatientPiiInProcurementText('SC-2026-1041 refill', 'title')
    ).toThrow(/Privacy guard/i);
    expect(() => assertNonNegativeIntegerPaise(-10, 'unitEstimatePaise')).toThrow(
      /Financial integrity guard/i
    );
    expect(() => assertNonNegativeIntegerPaise(12.5, 'unitEstimatePaise')).toThrow(
      /Financial integrity guard/i
    );
    expect(assertNonNegativeIntegerPaise(25000, 'unitEstimatePaise')).toBe(25000);
  });

  it('enforces role-scoped categories, branch isolation, and default permissions', () => {
    expect(isProcurementRequestCategoryAllowedForRole('Pharmacist', 'Medicines')).toBe(true);
    expect(isProcurementRequestCategoryAllowedForRole('Pharmacist', 'Medical Equipment')).toBe(false);
    expect(isProcurementRequestCategoryAllowedForRole('Doctor', 'Medical Equipment')).toBe(true);
    expect(isProcurementRequestCategoryAllowedForRole('Doctor', 'Medicines')).toBe(false);
    expect(
      isProcurementRequestCategoryAllowedForRole('Receptionist', 'General Clinic Consumables')
    ).toBe(true);
    expect(isProcurementRequestCategoryAllowedForRole('Receptionist', 'Medicines')).toBe(false);

    expect(canActorAccessProcurementBranch(PHARMACIST_ACTOR, 'branch-main')).toBe(true);
    expect(canActorAccessProcurementBranch(PHARMACIST_ACTOR, 'branch-west')).toBe(false);
    expect(canActorAccessProcurementBranch(ADMIN_ACTOR, 'branch-west')).toBe(true);

    expect(DEFAULT_ROLE_PERMISSIONS.Admin.procurement.manage).toBe(true);
    expect(DEFAULT_ROLE_PERMISSIONS.Pharmacist.procurement.create).toBe(true);
    expect(DEFAULT_ROLE_PERMISSIONS.Pharmacist.procurement.approve).toBe(false);
    expect(DEFAULT_ROLE_PERMISSIONS.Accountant.procurement.approve).toBe(true);
  });

  it('creates draft/submitted requests with idempotency and allows requester amendment', () => {
    const draft = createProcurementRequestDomain({
      actor: PHARMACIST_ACTOR,
      existingRequests: [],
      branchId: 'branch-main',
      department: 'Pharmacy',
      category: 'Medicines',
      title: 'Monthly Antibiotic & Antipyretic Stock Plan',
      justification: 'Maintain baseline OPD pharmacy stock for 30 days.',
      requiredByDate: '2026-12-22',
      priority: 'Normal',
      items: [
        {
          medicineId: 'med-1',
          itemName: 'Amoxicillin + Clavulanate 625mg',
          unit: 'Strip',
          requestedQuantity: 50,
          unitEstimatePaise: 15000,
        },
      ],
      saveAsDraft: true,
      todayIso: '2026-12-09',
      idempotencyKey: 'idem-prq-001',
    });

    expect(draft.status).toBe('Draft');
    expect(draft.requestCode).toBe('PRQ-2026-0001');
    expect(draft.estimatedTotalPaise).toBe(750000);
    expect(draft.noAutoOrderNotice).toBe(true);

    const dup = createProcurementRequestDomain({
      actor: PHARMACIST_ACTOR,
      existingRequests: [draft],
      branchId: 'branch-main',
      department: 'Pharmacy',
      category: 'Medicines',
      title: 'Duplicate Attempt',
      justification: 'Duplicate submission guard.',
      requiredByDate: '2026-12-22',
      priority: 'Normal',
      items: [
        {
          itemName: 'Duplicate Item',
          unit: 'Strip',
          requestedQuantity: 10,
          unitEstimatePaise: 1000,
        },
      ],
      todayIso: '2026-12-09',
      idempotencyKey: 'idem-prq-001',
    });
    expect(dup.id).toBe(draft.id);

    const amended = amendProcurementRequestDomain({
      actor: PHARMACIST_ACTOR,
      request: draft,
      changeNote: 'Increased quantity from 50 to 80 strips per OPD volume.',
      items: [
        {
          medicineId: 'med-1',
          itemName: 'Amoxicillin + Clavulanate 625mg',
          unit: 'Strip',
          requestedQuantity: 80,
          unitEstimatePaise: 15000,
        },
      ],
    });
    expect(amended.estimatedTotalPaise).toBe(1200000);
    expect(amended.approvalHistory.some((h) => h.action === 'Updated')).toBe(true);

    const submitted = submitProcurementRequestDomain({
      actor: PHARMACIST_ACTOR,
      request: amended,
      remarks: 'Ready for review.',
    });
    expect(submitted.status).toBe('Submitted');
  });

  it('enforces separation of duties and monetary approval limits', () => {
    const reqByAcct = createProcurementRequestDomain({
      actor: ACCOUNTANT_ACTOR,
      existingRequests: [],
      branchId: 'branch-main',
      department: 'Administration',
      category: 'Medical Equipment',
      title: 'OPD ECG Lead Kit Purchase',
      justification: 'Replace worn ECG cables in Consultation Room 2.',
      requiredByDate: '2026-12-25',
      priority: 'High',
      items: [
        {
          itemName: '12-Lead Diagnostic ECG Cable Set',
          unit: 'Unit',
          requestedQuantity: 2,
          unitEstimatePaise: 1500000, // ₹30,000 total
        },
      ],
      todayIso: '2026-12-09',
    });

    // Self-approval blocked
    expect(() =>
      reviewOrApproveProcurementRequestDomain({
        actor: ACCOUNTANT_ACTOR,
        request: reqByAcct,
        policy: TEST_POLICY,
        decision: 'Approved',
        reasonOrRemarks: 'Self-approve test',
      })
    ).toThrow(/Separation of duties/i);

    // Non-approver (Doctor) blocked
    expect(() =>
      reviewOrApproveProcurementRequestDomain({
        actor: DOCTOR_ACTOR,
        request: reqByAcct,
        policy: TEST_POLICY,
        decision: 'Approved',
        reasonOrRemarks: 'Doctor approve test',
      })
    ).toThrow(/Access denied/i);

    // High-value request (> ₹50,000 limit) cannot be approved by Accountant, only Admin
    const highValueReq = createProcurementRequestDomain({
      actor: DOCTOR_ACTOR,
      existingRequests: [reqByAcct],
      branchId: 'branch-main',
      department: 'General Internal Medicine',
      category: 'Medical Equipment',
      title: 'Portable Multipara Monitor',
      justification: 'Procedure room patient monitoring backup.',
      requiredByDate: '2026-12-30',
      priority: 'High',
      items: [
        {
          itemName: 'Clinical Multipara Vital Monitor',
          unit: 'Unit',
          requestedQuantity: 1,
          unitEstimatePaise: 7500000, // ₹75,000
        },
      ],
      todayIso: '2026-12-09',
    });

    expect(() =>
      reviewOrApproveProcurementRequestDomain({
        actor: ACCOUNTANT_ACTOR,
        request: highValueReq,
        policy: TEST_POLICY,
        decision: 'Approved',
        reasonOrRemarks: 'Exceeds limit',
      })
    ).toThrow(/Approval authority limit exceeded/i);

    const adminApproved = reviewOrApproveProcurementRequestDomain({
      actor: ADMIN_ACTOR,
      request: highValueReq,
      policy: TEST_POLICY,
      decision: 'Approved',
      reasonOrRemarks: 'Approved within annual clinic capital equipment review.',
    });
    expect(adminApproved.status).toBe('Approved');
    expect(adminApproved.approvedByUid).toBe(ADMIN_ACTOR.uid);
    expect(resolveApprovalPolicyForBranch([TEST_POLICY], 'branch-main').id).toBe('pol-test-1');
  });

  it('computes FEFO-aware reorder suggestions excluding expired, recalled, and quarantined batches and never auto-orders', () => {
    const medicines: Medicine[] = [
      {
        id: 'med-par',
        name: 'Paracetamol 650mg',
        genericName: 'Paracetamol',
        manufacturer: 'Cipla Ltd',
        category: 'Analgesics & Pain',
        batchNumber: 'B-OLD',
        expiryDate: '2027-06-01',
        purchasePrice: 12,
        mrp: 20,
        sellingPrice: 18,
        stock: 999, // Deliberately different from batch sums to verify batch-truth aggregation
        reorderLevel: 50,
        unit: 'Strip (10 tabs)',
        rackLocation: 'A1',
        prescriptionRequired: false,
      },
      {
        id: 'med-cov',
        name: 'Azithromycin 500mg',
        genericName: 'Azithromycin',
        manufacturer: 'Sun Pharma',
        category: 'Antibiotics',
        batchNumber: 'AZ-1',
        expiryDate: '2027-08-01',
        purchasePrice: 45,
        mrp: 75,
        sellingPrice: 65,
        stock: 10,
        reorderLevel: 30,
        unit: 'Strip (10 tabs)',
        rackLocation: 'B2',
        prescriptionRequired: true,
      },
    ];

    const batches: MedicineBatch[] = [
      {
        id: 'bat-usable-1',
        medicineId: 'med-par',
        medicineName: 'Paracetamol 650mg',
        batchNumber: 'PAR-EARLY',
        expiryDate: '2027-01-15',
        mrp: 20,
        sellingPrice: 18,
        purchasePrice: 12,
        stock: 20,
        unit: 'Strip (10 tabs)',
        rackLocation: 'A1',
        receivedDate: '2026-06-01',
        branchId: 'branch-main',
      },
      {
        id: 'bat-expired',
        medicineId: 'med-par',
        medicineName: 'Paracetamol 650mg',
        batchNumber: 'PAR-EXP',
        expiryDate: '2026-11-01', // Expired relative to 2026-12-09
        mrp: 20,
        sellingPrice: 18,
        purchasePrice: 12,
        stock: 100,
        unit: 'Strip (10 tabs)',
        rackLocation: 'A1',
        receivedDate: '2025-11-01',
        branchId: 'branch-main',
      },
      {
        id: 'bat-recalled',
        medicineId: 'med-par',
        medicineName: 'Paracetamol 650mg',
        batchNumber: 'PAR-REC',
        expiryDate: '2027-09-01',
        mrp: 20,
        sellingPrice: 18,
        purchasePrice: 12,
        stock: 60,
        unit: 'Strip (10 tabs)',
        rackLocation: 'A1',
        receivedDate: '2026-07-01',
        branchId: 'branch-main',
        recalled: true,
      },
      {
        id: 'bat-quar',
        medicineId: 'med-par',
        medicineName: 'Paracetamol 650mg',
        batchNumber: 'PAR-QUAR',
        expiryDate: '2027-09-01',
        mrp: 20,
        sellingPrice: 18,
        purchasePrice: 12,
        stock: 40,
        unit: 'Strip (10 tabs)',
        rackLocation: 'A1',
        receivedDate: '2026-08-01',
        branchId: 'branch-main',
        quarantined: true,
      },
      {
        id: 'bat-az-usable',
        medicineId: 'med-cov',
        medicineName: 'Azithromycin 500mg',
        batchNumber: 'AZ-OK',
        expiryDate: '2027-08-01',
        mrp: 75,
        sellingPrice: 65,
        purchasePrice: 45,
        stock: 10,
        unit: 'Strip (10 tabs)',
        rackLocation: 'B2',
        receivedDate: '2026-09-01',
        branchId: 'branch-main',
      },
    ];

    const openPoForAz: PurchaseOrder = {
      id: 'po-open-az',
      orderNumber: 'PO-2026-0315',
      supplierId: 'sup-test-1',
      supplierName: 'Apollo MedSolutions Pvt Ltd',
      date: '2026-12-08',
      expectedDeliveryDate: '2026-12-14',
      items: [
        {
          medicineId: 'med-cov',
          medicineName: 'Azithromycin 500mg',
          quantity: 50,
          estimatedPrice: 45,
          receivedQuantity: 0,
        },
      ],
      discount: 0,
      tax: 112.5,
      totalAmount: 2362.5,
      itemsCount: 1,
      paymentStatus: 'Credit',
      status: 'Approved',
      createdBy: 'Clinic Admin',
      branchId: 'branch-main',
    };

    const suggestions = computeReorderAndStockSuggestions({
      medicines,
      batches,
      purchases: [openPoForAz],
      procurementRequests: [],
      branchId: 'branch-main',
      todayIso: '2026-12-09',
    });

    const parSug = suggestions.find((s) => s.medicineId === 'med-par')!;
    expect(parSug.currentUsableStock).toBe(20);
    expect(parSug.excludedExpiredStock).toBe(100);
    expect(parSug.excludedRecalledStock).toBe(60);
    expect(parSug.excludedQuarantinedStock).toBe(40);
    expect(parSug.expiringSoonUsableStock).toBe(20); // 2027-01-15 is < 90 days from 2026-12-09
    expect(parSug.soonestUsableBatchNumber).toBe('PAR-EARLY');
    expect(parSug.suggestedReorderQty).toBe(80); // max(100, 60) - 20 = 80
    expect(parSug.isInformationalOnly).toBe(true);

    // Azithromycin has 10 usable + 50 on open PO = 60 effective stock > 30 reorder level => no reorder alert
    const azSug = suggestions.find((s) => s.medicineId === 'med-cov')!;
    expect(azSug.pendingOpenPoQty).toBe(50);
    expect(azSug.effectiveProjectedStock).toBe(60);
    expect(azSug.suggestedReorderQty).toBe(0);
    expect(azSug.isInformationalOnly).toBe(true);
  });

  it('records versioned quotations with private storage keys and produces factual side-by-side comparisons', () => {
    const req = createProcurementRequestDomain({
      actor: DOCTOR_ACTOR,
      existingRequests: [],
      branchId: 'branch-main',
      department: 'General Internal Medicine',
      category: 'Medical Supplies',
      title: 'Sterile Surgical Dressings',
      justification: 'Restock OPD dressing room.',
      requiredByDate: '2026-12-20',
      priority: 'Normal',
      items: [
        {
          itemName: 'Sterile Dressing Pack',
          unit: 'Box',
          requestedQuantity: 20,
          unitEstimatePaise: 50000,
        },
      ],
      todayIso: '2026-12-09',
    });

    const storageKey = buildSafeProcurementQuotationStorageKey({
      clinicId: 'smartcare-clinic-eabc0',
      branchId: 'branch-main',
      quotationId: 'pqt_branch_main_PQT_2026_0001',
      filename: '../evil/quote 2026.pdf',
    });
    expect(storageKey.startsWith('clinics/smartcare-clinic-eabc0/procurement/branch-main/')).toBe(
      true
    );
    expect(storageKey.includes('..')).toBe(false);

    const q1 = createOrReviseQuotationDomain({
      actor: PHARMACIST_ACTOR,
      existingQuotations: [],
      request: req,
      supplier: TEST_SUPPLIERS[0],
      itemSummary: 'Sterile Dressing Pack',
      quantity: 20,
      unit: 'Box',
      unitPricePaise: 48000,
      shippingPaise: 20000,
      estimatedDeliveryDays: 4,
      validUntil: '2026-12-31',
      paymentTerms: 'Net 30',
      sourceAttachment: {
        storageObjectKey: storageKey,
        filename: 'quote_2026.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 2048,
        sha256Checksum: 'a'.repeat(64),
      },
      todayIso: '2026-12-09',
    });

    const q2 = createOrReviseQuotationDomain({
      actor: PHARMACIST_ACTOR,
      existingQuotations: [q1],
      request: req,
      supplier: TEST_SUPPLIERS[1],
      itemSummary: 'Sterile Dressing Pack',
      quantity: 20,
      unit: 'Box',
      unitPricePaise: 51000,
      shippingPaise: 0,
      estimatedDeliveryDays: 2,
      validUntil: '2026-12-31',
      todayIso: '2026-12-09',
    });

    const q1Revised = createOrReviseQuotationDomain({
      actor: PHARMACIST_ACTOR,
      existingQuotations: [q1, q2],
      request: req,
      supplier: TEST_SUPPLIERS[0],
      editingQuotationId: q1.id,
      itemSummary: 'Sterile Dressing Pack',
      quantity: 20,
      unit: 'Box',
      unitPricePaise: 45000,
      shippingPaise: 10000,
      estimatedDeliveryDays: 4,
      validUntil: '2026-12-31',
      changeNote: 'Vendor offered bulk clinic discount.',
      todayIso: '2026-12-09',
    });
    expect(q1Revised.versionNumber).toBe(2);
    expect(q1Revised.totalPricePaise).toBe(20 * 45000 + 10000);

    const comparison = compareSupplierQuotations([q1Revised, q2], req.id);
    expect(comparison).toHaveLength(2);
    expect(comparison[0].quotationId).toBe(q1Revised.id);
    expect(comparison[0].isLowestTotalPrice).toBe(true);
    expect(comparison[0].isFastestQuotedDelivery).toBe(false);
    expect(comparison[1].isFastestQuotedDelivery).toBe(true);
    expect(comparison[1].warrantyTerms).toBe('Not specified in quote');

    const { updatedRequest, updatedQuotations } = selectQuotationForRequestDomain({
      actor: ACCOUNTANT_ACTOR,
      request: req,
      quotationsForRequest: [q1Revised, q2],
      selectedQuotationId: q1Revised.id,
    });
    expect(updatedRequest.selectedQuotationId).toBe(q1Revised.id);
    expect(updatedQuotations.find((q) => q.id === q1Revised.id)?.status).toBe('Selected');
  });

  it('prevents duplicate PO conversion and syncs partial and completed GRN deliveries cleanly', () => {
    const submitted = createProcurementRequestDomain({
      actor: PHARMACIST_ACTOR,
      existingRequests: [],
      branchId: 'branch-main',
      department: 'Pharmacy',
      category: 'Medicines',
      title: 'Metformin 500mg Replenishment',
      justification: 'Chronic diabetes OPD dispensing replenishment.',
      requiredByDate: '2026-12-18',
      priority: 'Normal',
      items: [
        {
          medicineId: 'med-met',
          itemName: 'Metformin 500mg',
          unit: 'Strip',
          requestedQuantity: 100,
          unitEstimatePaise: 2500,
        },
      ],
      todayIso: '2026-12-09',
    });

    const approved = reviewOrApproveProcurementRequestDomain({
      actor: ACCOUNTANT_ACTOR,
      request: submitted,
      policy: TEST_POLICY,
      decision: 'Approved',
      reasonOrRemarks: 'Approved.',
    });

    const { purchaseOrder, updatedRequest: orderedReq } =
      convertApprovedRequestToPurchaseOrderDomain({
        actor: PHARMACIST_ACTOR,
        request: approved,
        supplier: TEST_SUPPLIERS[0],
        existingPurchases: [],
        expectedDeliveryDate: '2026-12-15',
        todayIso: '2026-12-09',
      });

    expect(orderedReq.status).toBe('Ordered');
    expect(orderedReq.linkedPurchaseOrderId).toBe(purchaseOrder.id);

    // Duplicate conversion must fail
    expect(() =>
      convertApprovedRequestToPurchaseOrderDomain({
        actor: PHARMACIST_ACTOR,
        request: orderedReq,
        supplier: TEST_SUPPLIERS[0],
        existingPurchases: [purchaseOrder],
        expectedDeliveryDate: '2026-12-16',
        todayIso: '2026-12-09',
      })
    ).toThrow(/Approved|Duplicate/i);

    // First GRN: partial delivery (40 of 100)
    const partialPoEval = applyReceiptQuantitiesToPurchaseOrder(purchaseOrder, [
      {
        medicineId: 'med-met',
        medicineName: 'Metformin 500mg',
        batchNumber: 'MET-1',
        mfgDate: '2026-12-01',
        expiryDate: '2028-01-01',
        receivedQty: 40,
        freeQty: 0,
        purchaseRate: 25,
        mrp: 40,
        sellingPrice: 35,
        taxPercent: 5,
      },
    ]);
    expect(partialPoEval.nextStatus).toBe('Partially Received');
    expect(partialPoEval.remainingQty).toBe(60);

    const partialReq = syncProcurementRequestFromPurchaseReceiptDomain({
      request: orderedReq,
      updatedPo: { ...partialPoEval.updatedPo, receiptRef: 'GRN-2026-0090' },
      receiptNumber: 'GRN-2026-0090',
      actor: PHARMACIST_ACTOR,
    });
    expect(partialReq.status).toBe('Partially Received');
    expect(partialReq.items[0].receivedQuantity).toBe(40);

    // Second GRN: remaining 60
    const completePoEval = applyReceiptQuantitiesToPurchaseOrder(partialPoEval.updatedPo, [
      {
        medicineId: 'med-met',
        medicineName: 'Metformin 500mg',
        batchNumber: 'MET-2',
        mfgDate: '2026-12-01',
        expiryDate: '2028-02-01',
        receivedQty: 60,
        freeQty: 0,
        purchaseRate: 25,
        mrp: 40,
        sellingPrice: 35,
        taxPercent: 5,
      },
    ]);
    expect(completePoEval.nextStatus).toBe('Received');
    expect(completePoEval.remainingQty).toBe(0);

    const completedReq = syncProcurementRequestFromPurchaseReceiptDomain({
      request: partialReq,
      updatedPo: { ...completePoEval.updatedPo, receiptRef: 'GRN-2026-0091' },
      receiptNumber: 'GRN-2026-0091',
      actor: PHARMACIST_ACTOR,
    });
    expect(completedReq.status).toBe('Completed');
    expect(completedReq.items[0].receivedQuantity).toBe(100);
  });

  it('tracks configured budgets without fabricating limits when unconfigured', () => {
    // Empty budgets returns empty array (no fabricated budget limits)
    expect(
      summarizeProcurementBudgetsAndCosts({
        budgets: [],
        requests: [],
        purchases: [],
        expenses: [],
        branchScope: 'branch-main',
      })
    ).toEqual([]);

    const bud = saveProcurementBudgetConfigDomain({
      actor: ACCOUNTANT_ACTOR,
      existingBudgets: [],
      branchId: 'branch-main',
      department: 'Pharmacy',
      periodLabel: '2026-Q4',
      periodStart: '2026-10-01',
      periodEnd: '2026-12-31',
      allocatedPaise: 10000000, // ₹1,00,000
      warningThresholdPct: 80,
      active: true,
      todayIso: '2026-12-09',
    });

    const req = createProcurementRequestDomain({
      actor: PHARMACIST_ACTOR,
      existingRequests: [],
      branchId: 'branch-main',
      department: 'Pharmacy',
      category: 'Medicines',
      title: 'Diabetes Oral Therapy Stock',
      justification: 'Maintain supply.',
      requiredByDate: '2026-12-20',
      priority: 'Normal',
      items: [
        {
          itemName: 'Glimepiride 2mg',
          unit: 'Strip',
          requestedQuantity: 100,
          unitEstimatePaise: 25000, // ₹25,000 committed
        },
      ],
      todayIso: '2026-12-09',
    });

    const po: PurchaseOrder = {
      id: 'po-bud-1',
      orderNumber: 'PO-2026-0400',
      supplierId: 'sup-test-1',
      supplierName: 'Apollo MedSolutions Pvt Ltd',
      date: '2026-11-15',
      expectedDeliveryDate: '2026-11-20',
      items: [],
      discount: 0,
      tax: 0,
      totalAmount: 60000,
      totalPaise: 6000000, // ₹60,000
      itemsCount: 1,
      paymentStatus: 'Credit',
      status: 'Received',
      createdBy: 'Admin',
      branchId: 'branch-main',
      department: 'Pharmacy',
    };

    const expenses: Expense[] = [
      {
        id: 'exp-1',
        expenseId: 'EXP-1',
        title: 'Medical Supplies Settlement',
        date: '2026-11-20',
        category: 'Medical Supplies',
        description: 'Invoice settlement',
        amount: 60000,
        paymentMode: 'Bank Transfer',
        recordedBy: 'Rohan Accountant',
        branchId: 'branch-main',
        status: 'Approved',
      },
    ];

    const summary = summarizeProcurementBudgetsAndCosts({
      budgets: [bud],
      requests: [req],
      purchases: [po],
      expenses,
      branchScope: 'branch-main',
    });

    expect(summary).toHaveLength(1);
    expect(summary[0].budgetConfigured).toBe(true);
    expect(summary[0].committedRequestPaise).toBe(2500000);
    expect(summary[0].orderedPoPaise).toBe(6000000);
    expect(summary[0].utilizationPct).toBe(85);
    expect(summary[0].thresholdExceeded).toBe(true);
    expect(summary[0].remainingPaise).toBe(1500000);
  });

  it('aggregates factual vendor performance and masks dashboard financials for clinical-only roles', () => {
    const pos: PurchaseOrder[] = [
      {
        id: 'po-v-1',
        orderNumber: 'PO-2026-0301',
        supplierId: 'sup-test-1',
        supplierName: 'Apollo MedSolutions Pvt Ltd',
        date: '2026-12-01',
        expectedDeliveryDate: '2026-12-05',
        items: [
          {
            medicineId: 'med-1',
            medicineName: 'Amoxicillin',
            quantity: 100,
            estimatedPrice: 100,
            receivedQuantity: 100,
          },
        ],
        discount: 0,
        tax: 500,
        totalAmount: 10500,
        totalPaise: 1050000,
        itemsCount: 1,
        paymentStatus: 'Paid',
        status: 'Received',
        createdBy: 'Admin',
        branchId: 'branch-main',
      },
    ];

    const receipts: PurchaseReceipt[] = [
      {
        id: 'grn-v-1',
        receiptNumber: 'GRN-2026-0080',
        poId: 'po-v-1',
        supplierId: 'sup-test-1',
        supplierName: 'Apollo MedSolutions Pvt Ltd',
        receivedDate: '2026-12-04', // On time relative to 2026-12-05
        supplierInvoiceRef: 'SINV-101',
        items: [
          {
            medicineId: 'med-1',
            medicineName: 'Amoxicillin',
            batchNumber: 'B-1',
            mfgDate: '2026-11-01',
            expiryDate: '2027-12-01',
            receivedQty: 100,
            freeQty: 0,
            purchaseRate: 100,
            mrp: 150,
            sellingPrice: 140,
            taxPercent: 5,
          },
        ],
        receivedBy: 'Priya Pharmacist',
      },
    ];

    const returns: PurchaseReturn[] = [
      {
        id: 'ret-v-1',
        returnNumber: 'RET-01',
        supplierId: 'sup-test-1',
        supplierName: 'Apollo MedSolutions Pvt Ltd',
        purchaseRef: 'GRN-2026-0080',
        medicineName: 'Amoxicillin',
        batchNumber: 'B-1',
        returnQty: 5,
        reason: 'Damaged outer carton',
        date: '2026-12-05',
        creditAmount: 500,
        status: 'Approved',
      },
    ];

    const invoices: PurchaseInvoice[] = [];
    const payments: SupplierPayment[] = [];

    const obs = recordVendorPerformanceObservationDomain({
      actor: PHARMACIST_ACTOR,
      existingObservations: [],
      branchId: 'branch-main',
      supplier: TEST_SUPPLIERS[0],
      relatedPurchaseOrder: pos[0],
      relatedReceipt: receipts[0],
      observationType: 'Quality / Packaging',
      outcome: 'Issue Logged',
      deliveredOnTime: true,
      acceptedQty: 95,
      rejectedOrDamagedQty: 5,
      factualNotes: '5 strips rejected due to moisture damage on secondary carton.',
      todayIso: '2026-12-09',
    });

    const summaries = computeVendorPerformanceSummaries({
      suppliers: TEST_SUPPLIERS,
      purchases: pos,
      receipts,
      invoices,
      payments,
      returns,
      quotations: [],
      observations: [obs],
    });

    const sup1 = summaries.find((s) => s.supplierId === 'sup-test-1')!;
    const sup2 = summaries.find((s) => s.supplierId === 'sup-test-2')!;
    expect(sup1.onTimeRatePct).toBe(100);
    expect(sup1.returnRatePct).toBe(5);
    expect(sup1.documentedIssuesCount).toBe(1);
    expect(sup2.onTimeRatePct).toBeNull(); // Zero measured deliveries -> null, never fabricated!

    const maskedDash = buildProcurementDashboardMetrics({
      requests: [],
      quotations: [],
      purchases: pos,
      receipts,
      expenses: [],
      budgets: [],
      observations: [obs],
      reorderSuggestions: [],
      branches: TEST_BRANCHES,
      branchScope: 'ALL',
      includeFinancials: false,
    });
    expect(maskedDash.openPoCommittedPaise).toBe(0);
    expect(maskedDash.receivedGrnValuePaise).toBe(0);
    expect(maskedDash.budgetConfigured).toBe(false);

    const notif = buildProcurementNotification({
      type: 'procurement_vendor_issue_logged',
      recordId: obs.id,
      referenceCode: obs.observationCode,
      branchId: obs.branchId,
      detailText: `${obs.supplierName}`,
      recipientRoles: ['Admin', 'Pharmacist'],
    });
    expect(notif.category).toBe('procurement');
    expect(notif.actionModule).toBe('procurement');
  });

  it('verifies Firestore security rules and blueprint contracts for Phase 66 collections', () => {
    const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf-8');
    const blueprint = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf-8')
    );

    expect(rules).toContain('match /procurementRequests/{requestId}');
    expect(rules).toContain('match /procurementQuotations/{quotationId}');
    expect(rules).toContain('match /procurementApprovalPolicies/{policyId}');
    expect(rules).toContain('match /procurementBudgets/{budgetId}');
    expect(rules).toContain('match /vendorPerformanceObservations/{observationId}');
    expect(rules).toContain('incoming().approvedByUid != existing().requesterUid');
    expect(rules).toContain("'procurement'");

    expect(blueprint.entities.ProcurementRequestRecord).toBeDefined();
    expect(blueprint.entities.ProcurementQuotationRecord).toBeDefined();
    expect(blueprint.entities.ProcurementApprovalPolicyConfig).toBeDefined();
    expect(blueprint.entities.ProcurementBudgetConfig).toBeDefined();
    expect(blueprint.entities.VendorPerformanceObservationRecord).toBeDefined();
  });

  it('rejects requests containing unauthorized branch access from non-admin staff', () => {
    expect(() =>
      createProcurementRequestDomain({
        actor: RECEPTION_ACTOR, // Receptionist restricted to branch-west
        existingRequests: [],
        branchId: 'branch-main',
        department: 'Administration',
        category: 'General Clinic Consumables',
        title: 'Cross-Branch Attempt',
        justification: 'Unauthorized branch write.',
        requiredByDate: '2026-12-20',
        priority: 'Low',
        items: [
          {
            itemName: 'A4 Paper Ream',
            unit: 'Ream',
            requestedQuantity: 5,
            unitEstimatePaise: 30000,
          },
        ],
        todayIso: '2026-12-09',
      })
    ).toThrow(/Access denied/i);

    const unused: ProcurementRequestRecord[] = [];
    expect(unused).toHaveLength(0);
  });
});
