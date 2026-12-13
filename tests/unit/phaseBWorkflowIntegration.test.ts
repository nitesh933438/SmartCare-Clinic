import { describe, expect, it } from 'vitest';
import { findExistingPatientForWalkIn } from '../../src/lib/receptionQueue';
import { checkPrescriptionAllergies } from '../../src/lib/allergySafety';
import {
  selectFefoBatchAllocations,
  validateDirectPharmacySalePolicy,
  validateMedicineReturnAndReversal,
  validatePrescriptionDispensing,
} from '../../src/lib/pharmacyIntegrity';
import {
  buildReconciliationRows,
  computeExpenseSummary,
  computeIncomeSummary,
  computeSupplierPayablesPaise,
  toPaise,
} from '../../src/lib/financeMath';
import {
  assertZeroPatientPiiInProcurementText,
  isProcurementRequestCategoryAllowedForRole,
} from '../../src/lib/procurement';
import { computeShiftDurationHours } from '../../src/lib/staffScheduling';
import {
  assertAccountantOrAdminCanReconcileBilling,
  buildVisitClosureRecord,
  evaluateVisitClosureReadiness,
  VisitClosureActor,
} from '../../src/lib/visitClosure';
import {
  BillingRefund,
  Consultation,
  DispensingRecord,
  Expense,
  Invoice,
  Medicine,
  MedicineBatch,
  Patient,
  PatientAllergyRecord,
  PaymentRecord,
  PrescriptionRecord,
  PurchaseInvoice,
  SalaryPayment,
  Supplier,
  SupplierPayment,
} from '../../src/types/clinic';

describe('Phase B — Pure Cross-Module Clinic Workflow Integration Tests', () => {
  const todayIso = '2026-06-15';

  const patient: Patient = {
    id: 'pat-fictional-101',
    patientId: 'SC-2026-4101',
    name: 'Aarav Kulkarni',
    phone: '+91 9820011223',
    age: 41,
    gender: 'Male',
    bloodGroup: 'B+',
    registrationDate: '2026-01-12',
    lastVisit: todayIso,
    allergies: ['Penicillin'],
    address: '14 Residency Lane, Pune',
    emergencyContact: {
      name: 'Neha Kulkarni',
      relationship: 'Spouse',
      phone: '9820011224',
    },
    branchId: 'branch-main',
    status: 'Active',
  };

  const archivedPatient: Patient = {
    ...patient,
    id: 'pat-archived-999',
    patientId: 'SC-2026-9999',
    phone: '+91 9999900000',
    status: 'Archived',
  };

  it('1. Integrates duplicate patient lookup -> allergy cross-reactivity -> Rx approval -> FEFO dispensing -> return restock/quarantine -> billing reconciliation', () => {
    // 1. Duplicate check finds active patient by normalized phone or permanent patient ID, ignoring archived records
    const matchedByPhone = findExistingPatientForWalkIn([archivedPatient, patient], {
      phone: '9820011223',
    });
    expect(matchedByPhone?.id).toBe(patient.id);
    expect(
      findExistingPatientForWalkIn([archivedPatient, patient], { phone: '9999900000' })
    ).toBeNull();

    // 2. Doctor-verified Penicillin allergy flags both Amoxicillin and cross-reactive Cephalosporins (Cefixime)
    const verifiedPenicillinAllergy: PatientAllergyRecord = {
      id: 'alg-1',
      allergyReference: 'ALG-2026-001',
      patientId: patient.id,
      patientName: patient.name,
      category: 'Medication',
      substance: 'Penicillin',
      severity: 'Severe / Anaphylaxis Risk',
      reportedReaction: 'Generalized urticaria and bronchospasm',
      status: 'Doctor Verified',
      source: 'Doctor Examination',
      branchId: 'branch-main',
      recordedByUid: 'doc-1',
      recordedByName: 'Dr. Kavita Rao',
      recordedByRole: 'Doctor',
      recordedAt: '2026-06-15T09:00:00Z',
      updatedAt: '2026-06-15T09:00:00Z',
      updatedByUid: 'doc-1',
      history: [],
    };

    const allergyCheck = checkPrescriptionAllergies(
      [{ name: 'Augmentin 625' }, { name: 'Cefixime 200mg' }, { name: 'Azithromycin 500mg' }],
      [verifiedPenicillinAllergy]
    );
    expect(allergyCheck.hasCriticalWarnings).toBe(true);
    expect(allergyCheck.warnings.map((w) => w.medicineName)).toEqual([
      'Augmentin 625',
      'Cefixime 200mg',
    ]);

    // 3. Doctor prescribes safe Azithromycin 500mg (Rx-required) + Paracetamol 500mg (OTC)
    const rxMedicine: Medicine = {
      id: 'med-azithro',
      name: 'Azithromycin 500mg',
      genericName: 'Azithromycin',
      category: 'Antibiotics',
      manufacturer: 'Fictional Labs',
      batchNumber: 'AZ-2026-B',
      expiryDate: '2026-10-01',
      mrp: 120,
      sellingPrice: 100,
      purchasePrice: 75,
      stock: 55,
      unit: 'Tablet',
      reorderLevel: 10,
      rackLocation: 'A-02',
      prescriptionRequired: true,
    };

    // Unapproved / missing Rx is blocked under strict clinic policy
    expect(() =>
      validateDirectPharmacySalePolicy({
        items: [{ medicine: rxMedicine, quantity: 3 }],
        patient,
        clinicSettings: { rxRequiredDirectSalePolicy: 'require_approved_rx' },
        actorRole: 'Pharmacist',
      })
    ).toThrow(/Approved doctor prescription/i);

    const approvedRx: PrescriptionRecord = {
      id: 'rx-101',
      consultationId: 'con-101',
      patientId: patient.id,
      patientName: patient.name,
      doctorId: 'doc-1',
      doctorName: 'Dr. Kavita Rao',
      date: todayIso,
      diagnosis: 'Acute bacterial pharyngitis',
      prescriptionStatus: 'Approved',
      dispensingStatus: 'Pending',
      items: [
        {
          medicineId: rxMedicine.id,
          medicineName: rxMedicine.name,
          dosage: '1 tab',
          frequency: 'OD',
          duration: '5 days',
          quantity: 5,
        },
      ],
    };

    const policyCheck = validateDirectPharmacySalePolicy({
      items: [{ medicine: rxMedicine, quantity: 5, prescriptionItemIndex: 0 }],
      linkedPrescription: approvedRx,
      patient,
      clinicSettings: { rxRequiredDirectSalePolicy: 'require_approved_rx' },
      actorRole: 'Pharmacist',
    });
    expect(policyCheck.dispenseMode).toBe('prescription');

    // 4. Over-dispensing past prescribed quantity (5) is blocked; partial then full dispensing transitions cleanly
    expect(() =>
      validatePrescriptionDispensing({
        prescription: approvedRx,
        patient,
        lines: [{ prescriptionItemIndex: 0, medicineId: rxMedicine.id, quantity: 6 }],
      })
    ).toThrow(/only 5 of 5 prescribed/i);

    const partialDispense = validatePrescriptionDispensing({
      prescription: approvedRx,
      patient,
      lines: [{ prescriptionItemIndex: 0, medicineId: rxMedicine.id, quantity: 3 }],
    });
    expect(partialDispense.nextDispensingStatus).toBe('Partially Dispensed');

    const fullDispense = validatePrescriptionDispensing({
      prescription: { ...approvedRx, dispensedQtyByItem: partialDispense.nextDispensedQtyByItem },
      patient,
      lines: [{ prescriptionItemIndex: 0, medicineId: rxMedicine.id, quantity: 2 }],
    });
    expect(fullDispense.nextDispensingStatus).toBe('Fully Dispensed');

    // 5. FEFO selection skips expired (2026-05-01) and quarantined batches, draining 2026-07-15 before 2027-02-01
    const batches: MedicineBatch[] = [
      {
        id: 'bat-exp',
        medicineId: rxMedicine.id,
        medicineName: rxMedicine.name,
        batchNumber: 'EXP-01',
        expiryDate: '2026-05-01',
        mrp: 120,
        sellingPrice: 100,
        purchasePrice: 75,
        stock: 20,
        unit: 'Tablet',
        rackLocation: 'A-02',
        receivedDate: '2025-11-01',
      },
      {
        id: 'bat-quar',
        medicineId: rxMedicine.id,
        medicineName: rxMedicine.name,
        batchNumber: 'QUAR-01',
        expiryDate: '2026-07-01',
        mrp: 120,
        sellingPrice: 100,
        purchasePrice: 75,
        stock: 15,
        unit: 'Tablet',
        rackLocation: 'Q-01',
        receivedDate: '2026-01-01',
        quarantined: true,
      },
      {
        id: 'bat-soon',
        medicineId: rxMedicine.id,
        medicineName: rxMedicine.name,
        batchNumber: 'SOON-01',
        expiryDate: '2026-07-15',
        mrp: 120,
        sellingPrice: 100,
        purchasePrice: 75,
        stock: 3,
        unit: 'Tablet',
        rackLocation: 'A-02',
        receivedDate: '2026-02-01',
      },
      {
        id: 'bat-late',
        medicineId: rxMedicine.id,
        medicineName: rxMedicine.name,
        batchNumber: 'LATE-01',
        expiryDate: '2027-02-01',
        mrp: 120,
        sellingPrice: 100,
        purchasePrice: 75,
        stock: 17,
        unit: 'Tablet',
        rackLocation: 'A-02',
        receivedDate: '2026-03-01',
      },
    ];

    const fefo = selectFefoBatchAllocations({
      medicine: rxMedicine,
      batchesForMedicine: batches,
      requestedQty: 5,
      todayIso,
    });
    expect(fefo.allocations).toEqual([
      { batchId: 'bat-soon', batchNumber: 'SOON-01', expiryDate: '2026-07-15', quantity: 3 },
      { batchId: 'bat-late', batchNumber: 'LATE-01', expiryDate: '2027-02-01', quantity: 2 },
    ]);
    expect(fefo.updatedBatches.find((b) => b.id === 'bat-soon')?.stock).toBe(0);
    expect(fefo.updatedBatches.find((b) => b.id === 'bat-late')?.stock).toBe(15);

    // 6. Combined Consultation + Medicine billing, partial payment, medicine return (1 resaleable, 1 damaged), and net income summary
    const invoice: Invoice = {
      id: 'inv-101',
      invoiceNumber: 'INV-2026-101',
      patientId: patient.id,
      patientName: patient.name,
      date: todayIso,
      type: 'both',
      consultationFee: 500,
      items: [
        {
          medicineId: rxMedicine.id,
          medicineName: rxMedicine.name,
          batch: 'SOON-01',
          batchId: 'bat-soon',
          expiryDate: '2026-07-15',
          quantity: 5,
          unitPrice: 100,
          taxPercent: 0,
          total: 500,
        },
      ],
      subtotal: 1000,
      discount: 0,
      taxAmount: 0,
      grandTotal: 1000,
      paidAmount: 1000,
      paymentStatus: 'Paid',
      paymentMode: 'UPI',
      status: 'Finalized',
    };

    const payment: PaymentRecord = {
      id: 'pay-101',
      paymentId: 'PAY-2026-101',
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      patientId: patient.id,
      patientName: patient.name,
      amount: 1000,
      paymentMode: 'UPI',
      paymentStatus: 'Paid',
      date: todayIso,
      timestamp: `${todayIso}T10:15:00Z`,
      recordedBy: 'Reception Desk',
      status: 'Succeeded',
      verificationStatus: 'Recorded',
    };

    // Unopened return is restock-eligible; Damaged return is NOT restock-eligible
    const resaleableReturn = validateMedicineReturnAndReversal({
      invoice,
      existingRefundsForInvoice: [],
      requestedReturnItems: [
        { invoiceItemIndex: 0, quantity: 2, condition: 'Unopened / Resaleable' },
      ],
      requestedRefundAmount: 200,
      paidPaise: toPaise(1000),
      todayIso,
      clinicSettings: { allowMedicineReturnRestock: true },
    });
    expect(resaleableReturn.normalizedReturnItems[0].restockEligible).toBe(true);

    const damagedReturn = validateMedicineReturnAndReversal({
      invoice,
      existingRefundsForInvoice: [],
      requestedReturnItems: [{ invoiceItemIndex: 0, quantity: 1, condition: 'Damaged / Crushed' }],
      requestedRefundAmount: 100,
      paidPaise: toPaise(1000),
      todayIso,
      clinicSettings: { allowMedicineReturnRestock: true },
    });
    expect(damagedReturn.normalizedReturnItems[0].restockEligible).toBe(false);

    const approvedRefund: BillingRefund = {
      id: 'ref-101',
      refundNumber: 'REF-2026-101',
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      patientId: patient.id,
      patientName: patient.name,
      amount: 200,
      reason: 'Unused medicine strips returned',
      refundMode: 'UPI',
      date: todayIso,
      requestedBy: 'Pharmacist',
      approvedBy: 'Accountant',
      status: 'Approved',
      returnItems: resaleableReturn.normalizedReturnItems,
    };

    // Trying to refund ₹900 after ₹200 already refunded exceeds remaining ₹800 refundable balance
    expect(() =>
      validateMedicineReturnAndReversal({
        invoice: { ...invoice, refundedAmount: 200 },
        existingRefundsForInvoice: [approvedRefund],
        requestedReturnItems: [{ invoiceItemIndex: 0, quantity: 1, condition: 'Unopened / Resaleable' }],
        requestedRefundAmount: 900,
        paidPaise: toPaise(1000),
        todayIso,
      })
    ).toThrow(/exceeds remaining refundable/i);

    const income = computeIncomeSummary([invoice], [payment], [approvedRefund], todayIso, todayIso);
    expect(income.breakdown.grossCollectedPaise).toBe(toPaise(1000));
    expect(income.breakdown.approvedRefundsPaise).toBe(toPaise(200));
    expect(income.breakdown.netCollectedPaise).toBe(toPaise(800));
    expect(income.breakdown.consultationPaise + income.breakdown.pharmacyPaise).toBe(toPaise(800));
  });

  it('2. Enforces procurement privacy & role guards and reconciles expenses, payroll, and supplier payables accurately', () => {
    // Privacy guard blocks patient ID or diagnosis leakage into procurement text
    expect(() =>
      assertZeroPatientPiiInProcurementText('Urgent order for SC-2026-4101', 'Justification')
    ).toThrow(/Privacy guard/i);
    expect(isProcurementRequestCategoryAllowedForRole('Receptionist', 'General Clinic Consumables')).toBe(
      true
    );
    expect(isProcurementRequestCategoryAllowedForRole('Receptionist', 'Medicines')).toBe(false);
    expect(isProcurementRequestCategoryAllowedForRole('Pharmacist', 'Medicines')).toBe(true);

    const suppliers: Supplier[] = [
      {
        id: 'sup-1',
        supplierId: 'SUP-01',
        name: 'Deccan Pharma Distributors',
        contactPerson: 'Suresh Patil',
        phone: '9800000001',
        email: 'orders@deccan.example',
        address: 'Pune',
        gstin: '27AAAAA0000A1Z5',
        drugLicenseNo: 'MH-DL-100',
        creditDays: 30,
        openingBalance: 10000,
        balanceDue: 6000,
        status: 'Active',
      },
    ];
    const purchaseInvoices: PurchaseInvoice[] = [
      {
        id: 'pinv-1',
        invoiceNumber: 'PINV-01',
        supplierId: 'sup-1',
        supplierName: 'Deccan Pharma Distributors',
        date: todayIso,
        subtotal: 6000,
        discount: 0,
        taxAmount: 0,
        freight: 0,
        grandTotal: 6000,
        paidAmount: 0,
        outstandingAmount: 6000,
        paymentStatus: 'Pending',
      },
    ];
    expect(computeSupplierPayablesPaise(suppliers, purchaseInvoices)).toBe(toPaise(6000));

    const expenses: Expense[] = [
      {
        id: 'exp-approved',
        expenseId: 'EXP-01',
        title: 'Generator Fuel',
        category: 'Electricity & Water',
        amount: 1500,
        date: todayIso,
        paymentMode: 'Cash',
        recordedBy: 'Admin',
        status: 'Approved',
      },
      {
        id: 'exp-pending',
        expenseId: 'EXP-02',
        title: 'Pending Equipment Quote',
        category: 'Equipment',
        amount: 5000,
        date: todayIso,
        paymentMode: 'Bank Transfer',
        recordedBy: 'Doctor',
        status: 'Pending Approval',
      },
    ];
    const salaries: SalaryPayment[] = [
      {
        id: 'sal-1',
        paymentId: 'SAL-01',
        staffId: 'st-1',
        staffName: 'Anita Desk',
        staffRole: 'Receptionist',
        salaryPeriod: 'June 2026',
        grossAmount: 25000,
        deductions: 1000,
        netAmount: 24000,
        paymentDate: todayIso,
        paymentMethod: 'Bank Transfer',
        paymentRef: 'UTR-SAL-1',
        paymentStatus: 'Paid',
        recordedBy: 'Accountant',
      },
    ];
    const supplierPayments: SupplierPayment[] = [
      {
        id: 'spay-1',
        paymentId: 'SPAY-01',
        supplierId: 'sup-1',
        supplierName: 'Deccan Pharma Distributors',
        amount: 4000,
        date: todayIso,
        paymentMethod: 'Bank Transfer',
        paymentRef: 'UTR-SUP-1',
        recordedBy: 'Accountant',
      },
    ];

    const expSummary = computeExpenseSummary(expenses, salaries, supplierPayments, todayIso, todayIso);
    expect(expSummary.approvedOpexPaise).toBe(toPaise(1500));
    expect(expSummary.pendingOpexPaise).toBe(toPaise(5000));
    expect(expSummary.paidSalaryPaise).toBe(toPaise(24000));
    expect(expSummary.supplierPaymentsPaise).toBe(toPaise(4000));
    expect(expSummary.totalCashOutflowPaise).toBe(toPaise(29500));

    const reconRows = buildReconciliationRows([], [], expenses, supplierPayments, salaries, todayIso, todayIso);
    expect(reconRows).toHaveLength(3); // Pending Approval expense is excluded from cash reconciliation
    expect(reconRows.every((r) => r.verificationStatus === 'Recorded')).toBe(true);
  });

  it('3. Validates HR shift durations and enforces Doctor-only clinical visit closure with justified pending checks', () => {
    expect(computeShiftDurationHours('09:00', '17:30')).toEqual({
      isOvernight: false,
      durationMinutes: 510,
      durationHours: 8.5,
    });
    expect(computeShiftDurationHours('22:00', '06:00')).toEqual({
      isOvernight: true,
      durationMinutes: 480,
      durationHours: 8,
    });
    expect(() => computeShiftDurationHours('09:00', '09:00')).toThrow(/zero-duration/i);

    const doctorActor: VisitClosureActor = {
      uid: 'doc-1',
      name: 'Dr. Kavita Rao',
      role: 'Doctor',
      doctorId: 'doc-1',
      branchId: 'branch-main',
      branchIds: ['branch-main'],
      status: 'active',
    };
    const receptionistActor: VisitClosureActor = {
      uid: 'rec-1',
      name: 'Anita Desk',
      role: 'Receptionist',
      branchId: 'branch-main',
      branchIds: ['branch-main'],
      status: 'active',
    };

    const consultation: Consultation = {
      id: 'con-101',
      appointmentId: 'apt-101',
      patientId: patient.id,
      patientName: patient.name,
      doctorId: 'doc-1',
      doctorName: 'Dr. Kavita Rao',
      date: todayIso,
      chiefComplaints: 'Sore throat and fever for 2 days',
      vitals: { bloodPressure: '118/76', pulse: 82, temperature: 100.2, weight: 70, spo2: 99 },
      diagnosis: 'Acute bacterial pharyngitis',
      clinicalNotes: 'Hydration and oral antibiotics advised.',
      followUpDays: 5,
      prescriptions: [],
      prescriptionStatus: 'Approved',
      branchId: 'branch-main',
    };

    const dispensing: DispensingRecord = {
      id: 'disp-1',
      prescriptionId: 'rx-101',
      patientId: patient.id,
      patientName: patient.name,
      doctorName: 'Dr. Kavita Rao',
      date: todayIso,
      dispensedBy: 'Pharmacist',
      items: [],
      totalAmount: 500,
    };

    const readiness = evaluateVisitClosureReadiness({
      actor: doctorActor,
      consultation,
      patient,
      prescriptions: [],
      dispensings: [dispensing],
      diagnosticOrders: [],
      diagnosticResults: [],
      imagingOrders: [],
      imagingReports: [],
      invoices: [],
      payments: [],
      refunds: [],
      followUps: [],
    });
    expect(readiness.blockingReasons).toEqual([]);
    // Missing discharge summary triggers non-critical justification requirement
    expect(readiness.requiresJustification).toBe(true);

    // Receptionist cannot close a visit or reconcile billing discrepancies
    expect(() =>
      buildVisitClosureRecord({
        actor: receptionistActor,
        consultation,
        patient,
        prescriptions: [],
        dispensings: [dispensing],
        diagnosticOrders: [],
        diagnosticResults: [],
        imagingOrders: [],
        imagingReports: [],
        invoices: [],
        payments: [],
        refunds: [],
        followUps: [],
        pendingNonCriticalJustification: 'Outpatient visit completed',
      })
    ).toThrow(/only an authorized Doctor/i);

    expect(() =>
      assertAccountantOrAdminCanReconcileBilling(receptionistActor, 'branch-main')
    ).toThrow(/Accountant or Clinic Admin/i);

    const closed = buildVisitClosureRecord({
      actor: doctorActor,
      consultation,
      patient,
      prescriptions: [],
      dispensings: [dispensing],
      diagnosticOrders: [],
      diagnosticResults: [],
      imagingOrders: [],
      imagingReports: [],
      invoices: [],
      payments: [],
      refunds: [],
      followUps: [],
      pendingNonCriticalJustification: 'Outpatient visit, discharge sheet waived.',
    });
    expect(closed.status).toBe('Closed');
    expect(closed.branchId).toBe('branch-main');
  });
});
