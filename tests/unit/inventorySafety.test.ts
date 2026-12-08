import { describe, it, expect } from 'vitest';
import { MedicineBatch } from '../../src/types/clinic';
import { selectFefoBatchAllocations } from '../../src/lib/pharmacyIntegrity';
import { daysBetweenIso } from '../../src/lib/analyticsEngine';

describe('Medicine Expiry, Batch Recall & Inventory Safety Unit Tests', () => {
  const today = '2026-06-01';

  const batchSafe: MedicineBatch = {
    id: 'bat-1',
    medicineId: 'med-1',
    medicineName: 'Paracetamol 500mg',
    batchNumber: 'SAFE-001',
    expiryDate: '2027-06-01',
    mrp: 10,
    sellingPrice: 10,
    purchasePrice: 8,
    stock: 100,
    unit: 'Tablet',
    rackLocation: 'A-1',
    receivedDate: '2026-01-01',
  };

  const batchExpired: MedicineBatch = {
    id: 'bat-2',
    medicineId: 'med-1',
    medicineName: 'Paracetamol 500mg',
    batchNumber: 'EXP-001',
    expiryDate: '2025-01-01',
    mrp: 10,
    sellingPrice: 10,
    purchasePrice: 8,
    stock: 50,
    unit: 'Tablet',
    rackLocation: 'A-2',
    receivedDate: '2024-01-01',
  };

  const batchNearExpiry: MedicineBatch = {
    id: 'bat-3',
    medicineId: 'med-1',
    medicineName: 'Paracetamol 500mg',
    batchNumber: 'NEAR-001',
    expiryDate: '2026-06-15', // 14 days from today
    mrp: 10,
    sellingPrice: 10,
    purchasePrice: 8,
    stock: 30,
    unit: 'Tablet',
    rackLocation: 'A-3',
    receivedDate: '2026-05-01',
  };

  it('identifies expired batch correctly', () => {
    const days = daysBetweenIso(today, batchExpired.expiryDate);
    expect(days < 0).toBe(true);
  });

  it('identifies near-expiry batch within 30 days', () => {
    const days = daysBetweenIso(today, batchNearExpiry.expiryDate);
    expect(days >= 0 && days <= 30).toBe(true);
  });

  it('identifies safe batch correctly', () => {
    const days = daysBetweenIso(today, batchSafe.expiryDate);
    expect(days > 30).toBe(true);
  });

  it('rejects expired batch during FEFO stock allocation', () => {
    const med = {
      id: 'med-1',
      name: 'Paracetamol 500mg',
      genericName: 'Paracetamol',
      category: 'Analgesics & Pain' as const,
      manufacturer: 'Pharma',
      batchNumber: 'EXP-001',
      expiryDate: '2025-01-01',
      mrp: 10,
      sellingPrice: 10,
      purchasePrice: 8,
      stock: 50,
      unit: 'Tablet' as const,
      reorderLevel: 10,
      rackLocation: 'A-2',
      prescriptionRequired: false,
    };

    expect(() =>
      selectFefoBatchAllocations({
        medicine: med,
        batchesForMedicine: [batchExpired],
        requestedQty: 10,
        todayIso: today,
      })
    ).toThrowError(/expired/i);
  });

  it('calculates unsaleable stock valuation correctly', () => {
    const unsaleableBatches = [batchExpired];
    const totalUnsaleableCost = unsaleableBatches.reduce(
      (sum, b) => sum + b.stock * b.purchasePrice,
      0
    );
    expect(totalUnsaleableCost).toBe(50 * 8); // 400
  });
});
