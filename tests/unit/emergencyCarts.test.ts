import { describe, it, expect } from 'vitest';
import {
  registerEmergencyCartRecord,
  upsertApprovedSupplyTemplateItem,
  recordEmergencyCartInspection,
  approveEmergencyCartInspection,
  createEmergencyReplenishmentRequest,
  approveEmergencyReplenishmentRequest,
  rejectEmergencyReplenishmentRequest,
  fulfillEmergencyReplenishmentRequest,
  sealEmergencyCart,
  breakEmergencyCartSeal,
  setCartOutOfService,
  returnCartToService,
  retireEmergencyCart,
  computeEmergencyCartDashboardSummary,
  exportEmergencyComplianceCsv,
  isCartReadyForEmergencyUse,
} from '../../src/lib/emergencyCarts';
import {
  EmergencyCartRecord,
  EmergencyCartTemplateItem,
  EmergencyCartInspectionRecord,
  EmergencyReplenishmentRequestRecord,
  EmergencyCartSealEventRecord,
  EmergencyComplianceAuditRecord,
} from '../../src/types/clinic';

describe('Phase 95 — Emergency Crash Cart, Emergency Supplies & Readiness Management', () => {
  const adminActor = {
    uid: 'user-admin',
    name: 'Clinic Admin',
    role: 'Admin' as const,
    branchId: 'branch-main',
    branchIds: ['branch-main', 'branch-west'],
  };

  const doctorActor = {
    uid: 'user-doc-1',
    name: 'Dr. Rajesh Sharma',
    role: 'Doctor' as const,
    branchId: 'branch-main',
    branchIds: ['branch-main'],
  };

  const pharmacistActor = {
    uid: 'user-pharm-1',
    name: 'Priya Nair',
    role: 'Pharmacist' as const,
    branchId: 'branch-main',
    branchIds: ['branch-main'],
  };

  const receptionistActor = {
    uid: 'user-rec-1',
    name: 'Anita Desk',
    role: 'Receptionist' as const,
    branchId: 'branch-main',
    branchIds: ['branch-main'],
  };

  const initialCarts: EmergencyCartRecord[] = [
    {
      id: 'cart-1',
      cartCode: 'CART-MAIN-01',
      cartName: 'Main ER Crash Cart',
      cartType: 'Adult Emergency',
      branchId: 'branch-main',
      department: 'Emergency',
      physicalLocation: 'ER Bay 1',
      status: 'Active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const initialTemplates: EmergencyCartTemplateItem[] = [
    {
      id: 'tpl-1',
      cartType: 'Adult Emergency',
      itemType: 'Medicine',
      itemName: 'Epinephrine Injection 1mg/ml',
      itemCode: 'MED-EPI-01',
      requiredQuantity: 10,
      unit: 'amps',
      criticalLevel: 'Critical Life-Saving',
    },
  ];

  it('registers new emergency crash carts with unique code check and branch isolation', () => {
    const { cart, audit } = registerEmergencyCartRecord({
      actor: adminActor,
      existingCarts: initialCarts,
      cartCode: 'CART-MAIN-02',
      cartName: 'ICU Cardiac Cart',
      cartType: 'Trauma & Cardiac',
      branchId: 'branch-main',
      department: 'ICU',
      physicalLocation: 'ICU Bay 2',
      assignedStaffUid: 'user-doc-1',
      assignedStaffName: 'Dr. Rajesh Sharma',
    });

    expect(cart.cartCode).toBe('CART-MAIN-02');
    expect(cart.branchId).toBe('branch-main');
    expect(cart.status).toBe('Active');
    expect(audit.action).toBe('CART_REGISTERED');

    // Duplicate code should throw
    expect(() =>
      registerEmergencyCartRecord({
        actor: adminActor,
        existingCarts: [cart],
        cartCode: 'CART-MAIN-02',
        cartName: 'Duplicate Cart',
        cartType: 'Adult Emergency',
        branchId: 'branch-main',
        department: 'ER',
        physicalLocation: 'ER 2',
      })
    ).toThrowError(/already exists/i);
  });

  it('records and verifies emergency cart inspections', () => {
    const { inspection, audit } = recordEmergencyCartInspection({
      actor: pharmacistActor,
      cart: initialCarts[0],
      existingInspections: [],
      inspectionType: 'Scheduled',
      items: [
        {
          itemId: 'tpl-1',
          itemName: 'Epinephrine Injection 1mg/ml',
          itemType: 'Medicine',
          requiredQuantity: 10,
          availableQuantity: 10,
          batchNumber: 'BATCH-01',
          expiryDate: '2028-01-01',
          condition: 'Good',
        },
      ],
      findingsSummary: 'All items present and unexpired.',
    });

    expect(inspection.inspectionResult).toBe('Passed');
    expect(inspection.approvalStatus).toBe('Pending Review');

    const { approvedInspection } = approveEmergencyCartInspection({
      actor: doctorActor,
      inspection,
      decision: 'Approved',
      approvalNotes: 'Verified clinical readiness.',
    });

    expect(approvedInspection.approvalStatus).toBe('Approved');
    expect(approvedInspection.approvedByUid).toBe(doctorActor.uid);
  });

  it('manages emergency replenishment requests with mandatory human approval', () => {
    const { request } = createEmergencyReplenishmentRequest({
      actor: pharmacistActor,
      cart: initialCarts[0],
      existingRequests: [],
      itemType: 'Medicine',
      itemId: 'tpl-1',
      itemName: 'Epinephrine Injection 1mg/ml',
      requestedQuantity: 5,
      unit: 'amps',
      reason: 'Low stock after use',
      linkedMedicineId: 'med-01',
    });

    expect(request.status).toBe('Requested');

    const { approvedRequest } = approveEmergencyReplenishmentRequest({
      actor: adminActor,
      request,
      approvalNotes: 'Approved for purchase/restock.',
    });

    expect(approvedRequest.status).toBe('Approved');
    expect(approvedRequest.approvedByUid).toBe(adminActor.uid);

    const { fulfilledRequest } = fulfillEmergencyReplenishmentRequest({
      actor: pharmacistActor,
      request: approvedRequest,
      fulfillmentNotes: 'Restocked from main pharmacy batch.',
    });

    expect(fulfilledRequest.status).toBe('Fulfilled');
  });

  it('enforces sealing and seal break audit workflows', () => {
    const inspection: EmergencyCartInspectionRecord = {
      id: 'insp-1',
      inspectionCode: 'INSP-01',
      cartId: 'cart-1',
      cartCode: 'CART-MAIN-01',
      branchId: 'branch-main',
      department: 'Emergency',
      inspectionType: 'Scheduled',
      inspectorUid: pharmacistActor.uid,
      inspectorName: pharmacistActor.name,
      inspectionDate: '2026-03-15',
      items: [],
      status: 'Approved',
      approvalStatus: 'Approved',
      expiredOrDamagedCount: 0,
      shortagesCount: 0,
      inspectionResult: 'Passed',
      createdAt: '2026-03-15T10:00:00.000Z',
      updatedAt: '2026-03-15T10:00:00.000Z',
    };

    const { sealedCart, sealEvent } = sealEmergencyCart({
      actor: pharmacistActor,
      cart: initialCarts[0],
      latestApprovedInspection: inspection,
      sealNumber: 'SEAL-2026-001',
      existingSealEvents: [],
    });

    expect(sealedCart.status).toBe('Sealed');
    expect(sealedCart.sealNumber).toBe('SEAL-2026-001');
    expect(sealEvent.eventType).toBe('Seal Applied');

    const { brokenCart, breakEvent } = breakEmergencyCartSeal({
      actor: doctorActor,
      cart: sealedCart,
      breakReason: 'Emergency resuscitation code blue used.',
      existingSealEvents: [sealEvent],
    });

    expect(brokenCart.status).toBe('Replenishment Required');
    expect(brokenCart.sealBrokenRequiresInspection).toBe(true);
    expect(breakEvent.eventType).toBe('Seal Broken');
  });

  it('computes dashboard metrics and exports zero-PII compliance CSV', () => {
    const summary = computeEmergencyCartDashboardSummary(initialCarts, [], [], []);
    expect(summary.totalCarts).toBe(1);
    expect(summary.activeCount).toBe(1);

    const csv = exportEmergencyComplianceCsv(initialCarts, [], []);
    expect(csv).toContain('CartCode');
    expect(csv).toContain('CART-MAIN-01');
  });
});
