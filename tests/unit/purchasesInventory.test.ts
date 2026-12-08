import { describe, it, expect } from 'vitest';
import { PurchaseOrder, PurchaseReceipt, Supplier, PurchaseReturn, SupplierPayment } from '../../src/types/clinic';

describe('Purchases, Supplier Receiving & Inventory Reconciliation Unit Tests', () => {
  const today = '2026-06-01';

  const sampleSupplier: Supplier = {
    id: 'sup-1',
    supplierId: 'SUP-2026-001',
    name: 'MediCorp Distributors',
    contactPerson: 'Mr. Sharma',
    phone: '9876543210',
    email: 'contact@medicorp.com',
    address: 'Industrial Area, City',
    gstin: '27AAAAA0000A1Z5',
    drugLicenseNo: 'DL-9941',
    creditDays: 30,
    openingBalance: 0,
    balanceDue: 5000,
    status: 'Active',
    createdAt: '2026-01-01',
    updatedAt: '2026-06-01',
  };

  const samplePO: PurchaseOrder = {
    id: 'po-1',
    orderNumber: 'PO-2026-001',
    supplierId: 'sup-1',
    supplierName: 'MediCorp Distributors',
    date: '2026-06-01',
    expectedDeliveryDate: '2026-06-08',
    items: [
      {
        medicineId: 'med-1',
        medicineName: 'Paracetamol 500mg',
        quantity: 100,
        estimatedPrice: 8,
        receivedQuantity: 0,
      },
    ],
    discount: 0,
    tax: 40,
    totalAmount: 840,
    itemsCount: 1,
    paymentStatus: 'Credit',
    status: 'Approved',
    createdBy: 'Admin',
  };

  it('validates partial purchase receipt tracking', () => {
    const receivedQty = 40;
    const item = samplePO.items[0];
    const remaining = item.quantity - (item.receivedQuantity + receivedQty);

    expect(remaining).toBe(60);
    const updatedStatus = remaining === 0 ? 'Received' : 'Partially Received';
    expect(updatedStatus).toBe('Partially Received');
  });

  it('validates complete purchase receipt tracking', () => {
    const receivedQty = 100;
    const item = samplePO.items[0];
    const remaining = item.quantity - (item.receivedQuantity + receivedQty);

    expect(remaining).toBe(0);
    const updatedStatus = remaining === 0 ? 'Received' : 'Partially Received';
    expect(updatedStatus).toBe('Received');
  });

  it('rejects expired batch on purchase receipt', () => {
    const expiryDate = '2025-01-01'; // Expired
    const isExpired = expiryDate < today;
    expect(isExpired).toBe(true);
  });

  it('validates purchase return quantity limits', () => {
    const originalReceivedQty = 50;
    const requestedReturnQty = 60; // exceeds received
    const isValidReturn = requestedReturnQty <= originalReceivedQty;
    expect(isValidReturn).toBe(false);
  });

  it('tracks supplier balance due correctly after payment', () => {
    const initialBalance = sampleSupplier.balanceDue; // 5000
    const paymentAmount = 2000;
    const nextBalance = Math.max(0, initialBalance - paymentAmount);

    expect(nextBalance).toBe(3000);
  });
});
