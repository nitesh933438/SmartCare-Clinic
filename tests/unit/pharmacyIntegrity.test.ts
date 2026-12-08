import { describe, it, expect } from 'vitest';
import {
  selectFefoBatchAllocations,
  validatePrescriptionDispensing,
  validateMedicineReturnAndReversal,
  computeRxDispensingStatus,
} from '../../src/lib/pharmacyIntegrity';
import { Medicine, MedicineBatch, PrescriptionRecord, Patient, Invoice, BillingRefund } from '../../src/types/clinic';

describe('Pharmacy Integrity & Dispensing Unit Tests', () => {
  const today = '2026-06-01';

  const sampleMedicine: Medicine = {
    id: 'med-1',
    name: 'Paracetamol 500mg',
    genericName: 'Paracetamol',
    category: 'Analgesics & Pain',
    manufacturer: 'PharmaCorp',
    batchNumber: 'BATCH-A',
    expiryDate: '2027-01-01',
    mrp: 10,
    sellingPrice: 10,
    purchasePrice: 8,
    stock: 100,
    unit: 'Tablet',
    reorderLevel: 10,
    rackLocation: 'Rack-1',
    prescriptionRequired: false,
  };

  it('selects batches using strict FEFO ordering and excludes expired batches', () => {
    const batches: MedicineBatch[] = [
      {
        id: 'bat-expired',
        medicineId: 'med-1',
        medicineName: 'Paracetamol 500mg',
        batchNumber: 'EXP-1',
        expiryDate: '2025-01-01', // Expired
        mrp: 10,
        sellingPrice: 10,
        purchasePrice: 8,
        stock: 50,
        unit: 'Tablet',
        rackLocation: 'Rack-1',
        receivedDate: '2024-01-01',
      },
      {
        id: 'bat-later',
        medicineId: 'med-1',
        medicineName: 'Paracetamol 500mg',
        batchNumber: 'LATE-1',
        expiryDate: '2028-01-01',
        mrp: 10,
        sellingPrice: 10,
        purchasePrice: 8,
        stock: 50,
        unit: 'Tablet',
        rackLocation: 'Rack-1',
        receivedDate: '2026-01-01',
      },
      {
        id: 'bat-sooner',
        medicineId: 'med-1',
        medicineName: 'Paracetamol 500mg',
        batchNumber: 'SOON-1',
        expiryDate: '2026-12-01',
        mrp: 10,
        sellingPrice: 10,
        purchasePrice: 8,
        stock: 30,
        unit: 'Tablet',
        rackLocation: 'Rack-1',
        receivedDate: '2026-01-02',
      },
    ];

    const result = selectFefoBatchAllocations({
      medicine: sampleMedicine,
      batchesForMedicine: batches,
      requestedQty: 40,
      todayIso: today,
    });

    expect(result.allocations).toHaveLength(2);
    // Should allocate from bat-sooner first (30 units) then bat-later (10 units)
    expect(result.allocations[0].batchId).toBe('bat-sooner');
    expect(result.allocations[0].quantity).toBe(30);
    expect(result.allocations[1].batchId).toBe('bat-later');
    expect(result.allocations[1].quantity).toBe(10);
  });

  it('rejects expired batch allocation', () => {
    const batches: MedicineBatch[] = [
      {
        id: 'bat-expired',
        medicineId: 'med-1',
        medicineName: 'Paracetamol 500mg',
        batchNumber: 'EXP-1',
        expiryDate: '2025-01-01',
        mrp: 10,
        sellingPrice: 10,
        purchasePrice: 8,
        stock: 50,
        unit: 'Tablet',
        rackLocation: 'Rack-1',
        receivedDate: '2024-01-01',
      },
    ];

    expect(() =>
      selectFefoBatchAllocations({
        medicine: sampleMedicine,
        batchesForMedicine: batches,
        requestedQty: 10,
        todayIso: today,
      })
    ).toThrowError(/expired/i);
  });

  it('rejects draft prescription dispensing', () => {
    const patient: Patient = {
      id: 'pat-1',
      patientId: 'SC-2026-001',
      name: 'John Doe',
      phone: '9876543210',
      age: 30,
      gender: 'Male',
      bloodGroup: 'O+',
      registrationDate: '2026-01-01',
      lastVisit: '2026-06-01',
      allergies: [],
      address: 'City',
      emergencyContact: { name: 'Jane', relationship: 'Spouse', phone: '123' },
    };

    const prescription: PrescriptionRecord = {
      id: 'rx-1',
      rxNumber: 'RX-2026-001',
      patientId: 'pat-1',
      patientName: 'John Doe',
      doctorName: 'Dr. Smith',
      date: '2026-06-01',
      diagnosis: 'Fever',
      prescriptionStatus: 'Draft', // Not approved
      items: [
        {
          medicineName: 'Paracetamol 500mg',
          dosage: '1 tab',
          frequency: 'TDS',
          duration: '5 days',
          quantity: 15,
          instructions: 'After food',
        },
      ],
    };

    expect(() =>
      validatePrescriptionDispensing({
        prescription,
        patient,
        lines: [{ prescriptionItemIndex: 0, medicineId: 'med-1', quantity: 5 }],
      })
    ).toThrowError(/Approved/i);
  });

  it('supports partial dispensing and calculates correct status', () => {
    const patient: Patient = {
      id: 'pat-1',
      patientId: 'SC-2026-001',
      name: 'John Doe',
      phone: '9876543210',
      age: 30,
      gender: 'Male',
      bloodGroup: 'O+',
      registrationDate: '2026-01-01',
      lastVisit: '2026-06-01',
      allergies: [],
      address: 'City',
      emergencyContact: { name: 'Jane', relationship: 'Spouse', phone: '123' },
    };

    const prescription: PrescriptionRecord = {
      id: 'rx-1',
      rxNumber: 'RX-2026-001',
      patientId: 'pat-1',
      patientName: 'John Doe',
      doctorName: 'Dr. Smith',
      date: '2026-06-01',
      diagnosis: 'Fever',
      prescriptionStatus: 'Approved',
      items: [
        {
          medicineName: 'Paracetamol 500mg',
          dosage: '1 tab',
          frequency: 'TDS',
          duration: '5 days',
          quantity: 20,
          instructions: 'After food',
        },
      ],
    };

    const validation = validatePrescriptionDispensing({
      prescription,
      patient,
      lines: [{ prescriptionItemIndex: 0, medicineId: 'med-1', quantity: 10 }],
    });

    expect(validation.nextDispensingStatus).toBe('Partially Dispensed');
    expect(validation.nextDispensedQtyByItem['0']).toBe(10);
  });

  it('validates medicine return limits and restock eligibility', () => {
    const invoice: Invoice = {
      id: 'inv-1',
      invoiceNumber: 'INV-2026-001',
      date: '2026-06-01',
      time: '10:00',
      type: 'medicine_only',
      patientId: 'pat-1',
      patientName: 'John Doe',
      patientPhone: '9876543210',
      consultationFee: 0,
      items: [
        {
          medicineId: 'med-1',
          medicineName: 'Paracetamol 500mg',
          batch: 'BATCH-A',
          quantity: 10,
          unitPrice: 10,
          taxPercent: 5,
          total: 100,
        },
      ],
      subtotal: 100,
      discountAmount: 0,
      taxAmount: 5,
      grandTotal: 105,
      paidAmount: 105,
      refundedAmount: 0,
      paymentMode: 'Cash',
      paymentStatus: 'Paid',
      billedBy: 'Pharmacist',
    };

    const returnResult = validateMedicineReturnAndReversal({
      invoice,
      existingRefundsForInvoice: [],
      requestedReturnItems: [
        {
          invoiceItemIndex: 0,
          quantity: 4,
          condition: 'Unopened / Resaleable',
        },
      ],
      requestedRefundAmount: 42,
      paidPaise: 10500,
      todayIso: today,
    });

    expect(returnResult.normalizedReturnItems).toHaveLength(1);
    expect(returnResult.normalizedReturnItems[0].quantity).toBe(4);
    expect(returnResult.normalizedReturnItems[0].restockEligible).toBe(true);

    // Attempt returning more than purchased
    expect(() =>
      validateMedicineReturnAndReversal({
        invoice,
        existingRefundsForInvoice: [],
        requestedReturnItems: [
          {
            invoiceItemIndex: 0,
            quantity: 15, // more than 10 purchased
            condition: 'Unopened / Resaleable',
          },
        ],
        requestedRefundAmount: 100,
        paidPaise: 10500,
        todayIso: today,
      })
    ).toThrowError(/remain returnable/i);
  });
});
