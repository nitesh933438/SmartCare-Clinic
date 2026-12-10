import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_SIGNIFICANT_VARIANCE_THRESHOLD_PAISE,
  assertCashSessionMutable,
  assertZeroClinicalPiiInFinanceNotes,
  buildDoctorConsultationBillingSummary,
  buildPharmacistBillingSummary,
  buildSystemMethodLedgerPaise,
  closeCashRegisterSession,
  computeBranchReceivables,
  computeBranchSupplierPayables,
  computeCashSessionFlowsPaise,
  computeFinancialOperationsReport,
  createFinancialAdjustment,
  createPaymentReconciliation,
  createReceivableFollowUp,
  finalizePaymentReconciliation,
  handoverCashRegisterSession,
  openCashRegisterSession,
  recordCashSessionDeposit,
  resolveReconciliationException,
  reviewClosedCashVariance,
  validateNoDuplicateInvoicePayment,
  validateNoDuplicateSupplierPayment,
} from '../../src/lib/financialOperations';
import { DEFAULT_ROLE_PERMISSIONS } from '../../src/lib/permissions';
import { buildFinancialOperationNotification } from '../../src/lib/notifications';
import {
  AuthUser,
  BillingRefund,
  CashRegisterSession,
  Expense,
  Invoice,
  PaymentReconciliationRecord,
  PaymentRecord,
  PurchaseInvoice,
  PurchaseOrder,
  PurchaseReturn,
  ReceivableFollowUpRecord,
  SalaryPayment,
  StaffMember,
  Supplier,
  SupplierPayment,
} from '../../src/types/clinic';

const ADMIN_ACTOR: AuthUser = {
  id: 'uid-admin',
  uid: 'uid-admin',
  email: 'admin@smartcare.example',
  name: 'Neha Admin',
  role: 'Admin',
  department: 'Administration',
  status: 'active',
  clinicId: 'clinic-1',
  branchId: 'branch-main',
  branchIds: ['branch-main', 'branch-west'],
};

const ACCOUNTANT_ACTOR: AuthUser = {
  id: 'uid-acct',
  uid: 'uid-acct',
  email: 'accounts@smartcare.example',
  name: 'Rajesh Accountant',
  role: 'Accountant',
  department: 'Accounts',
  status: 'active',
  clinicId: 'clinic-1',
  branchId: 'branch-main',
  branchIds: ['branch-main', 'branch-west'],
};

const RECEPTION_MAIN_ACTOR: AuthUser = {
  id: 'uid-rec-main',
  uid: 'uid-rec-main',
  email: 'desk.main@smartcare.example',
  name: 'Anita Reception',
  role: 'Receptionist',
  department: 'Front Desk',
  status: 'active',
  clinicId: 'clinic-1',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const PHARMACIST_MAIN_ACTOR: AuthUser = {
  id: 'uid-pharm-main',
  uid: 'uid-pharm-main',
  email: 'pharm.main@smartcare.example',
  name: 'Priya Pharmacist',
  role: 'Pharmacist',
  department: 'Pharmacy',
  status: 'active',
  clinicId: 'clinic-1',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const INCOMING_CASHIER_MAIN: StaffMember = {
  id: 'staff-pharm-main',
  uid: 'uid-pharm-main',
  employeeId: 'EMP-204',
  name: 'Priya Pharmacist',
  email: 'pharm.main@smartcare.example',
  phone: '9800001122',
  department: 'Pharmacy',
  designation: 'Senior Pharmacist',
  role: 'Pharmacist',
  shift: 'Full Day',
  joiningDate: '2025-02-01',
  status: 'On Duty',
  employmentStatus: 'Active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  createdAt: '2025-02-01T09:00:00Z',
  updatedAt: '2025-02-01T09:00:00Z',
};

const INCOMING_CASHIER_WEST: StaffMember = {
  ...INCOMING_CASHIER_MAIN,
  id: 'staff-rec-west',
  uid: 'uid-rec-west',
  name: 'Kiran West',
  role: 'Receptionist',
  branchId: 'branch-west',
  branchIds: ['branch-west'],
};

const TEST_INVOICES: Invoice[] = [
  {
    id: 'inv-1',
    invoiceNumber: 'INV-2026-0101',
    branchId: 'branch-main',
    patientId: 'SC-1001',
    patientName: 'Fictional Patient Alpha',
    patientPhone: '9900000001',
    doctorName: 'Dr. Vikram',
    date: '2026-12-10',
    time: '10:05',
    type: 'both',
    items: [
      {
        medicineId: 'med-1',
        medicineName: 'Paracetamol 650mg',
        batch: 'B01',
        quantity: 10,
        unitPrice: 20,
        taxPercent: 12,
        total: 224,
      },
    ],
    consultationFee: 500,
    subtotal: 700,
    discountAmount: 50,
    taxAmount: 24,
    grandTotal: 674,
    paymentMode: 'Cash',
    paymentStatus: 'Paid',
    paidAmount: 674,
    billedBy: 'Anita Reception',
  },
  {
    id: 'inv-2',
    invoiceNumber: 'INV-2026-0102',
    branchId: 'branch-main',
    patientId: 'SC-1002',
    patientName: 'Fictional Patient Beta',
    patientPhone: '9900000002',
    doctorName: 'Dr. Vikram',
    date: '2026-12-10',
    time: '10:45',
    type: 'consultation_only',
    items: [],
    consultationFee: 800,
    subtotal: 800,
    discountAmount: 0,
    taxAmount: 0,
    grandTotal: 800,
    paymentMode: 'UPI',
    paymentStatus: 'Partial',
    paidAmount: 300,
    billedBy: 'Anita Reception',
  },
  {
    id: 'inv-3',
    invoiceNumber: 'INV-2026-0103',
    branchId: 'branch-main',
    patientId: 'SC-1003',
    patientName: 'Fictional Patient Gamma',
    patientPhone: '9900000003',
    date: '2026-12-09',
    time: '15:10',
    type: 'medicine_only',
    items: [
      {
        medicineId: 'med-2',
        medicineName: 'Amoxicillin 500mg',
        batch: 'B02',
        quantity: 10,
        unitPrice: 45,
        taxPercent: 12,
        total: 504,
      },
    ],
    consultationFee: 0,
    subtotal: 450,
    discountAmount: 0,
    taxAmount: 54,
    grandTotal: 504,
    paymentMode: 'Pending',
    paymentStatus: 'Pending',
    paidAmount: 0,
    billedBy: 'Priya Pharmacist',
  },
  {
    id: 'inv-4-cancelled',
    invoiceNumber: 'INV-2026-0104',
    branchId: 'branch-main',
    patientId: 'SC-1004',
    patientName: 'Fictional Cancelled',
    patientPhone: '9900000004',
    date: '2026-12-10',
    time: '11:30',
    type: 'consultation_only',
    items: [],
    consultationFee: 600,
    subtotal: 600,
    grandTotal: 600,
    paymentMode: 'Cash',
    paymentStatus: 'Cancelled',
    status: 'Cancelled',
    paidAmount: 0,
    billedBy: 'Anita Reception',
  },
  {
    id: 'inv-5-west',
    invoiceNumber: 'INV-2026-0105',
    branchId: 'branch-west',
    patientId: 'SC-2001',
    patientName: 'Fictional West Patient',
    patientPhone: '9900000005',
    date: '2026-12-10',
    time: '11:50',
    type: 'consultation_only',
    items: [],
    consultationFee: 400,
    subtotal: 400,
    grandTotal: 400,
    paymentMode: 'Card',
    paymentStatus: 'Paid',
    paidAmount: 400,
    billedBy: 'Kiran West',
  },
];

const TEST_PAYMENTS: PaymentRecord[] = [
  {
    id: 'pay-1',
    paymentId: 'PAY-2026-0101',
    branchId: 'branch-main',
    invoiceId: 'inv-1',
    invoiceNumber: 'INV-2026-0101',
    patientId: 'SC-1001',
    patientName: 'Fictional Patient Alpha',
    amount: 674,
    paymentMode: 'Cash',
    paymentStatus: 'Paid',
    date: '2026-12-10',
    timestamp: '2026-12-10T10:15:00Z',
    collectedBy: 'Anita Reception',
    verificationStatus: 'Verified',
  },
  {
    id: 'pay-2',
    paymentId: 'PAY-2026-0102',
    branchId: 'branch-main',
    invoiceId: 'inv-2',
    invoiceNumber: 'INV-2026-0102',
    patientId: 'SC-1002',
    patientName: 'Fictional Patient Beta',
    amount: 300,
    paymentMode: 'UPI',
    paymentStatus: 'Partial',
    transactionRef: 'UTR-99881122',
    date: '2026-12-10',
    timestamp: '2026-12-10T11:00:00Z',
    collectedBy: 'Anita Reception',
    verificationStatus: 'Recorded',
  },
  {
    id: 'pay-5-west',
    paymentId: 'PAY-2026-0105',
    branchId: 'branch-west',
    invoiceId: 'inv-5-west',
    invoiceNumber: 'INV-2026-0105',
    patientId: 'SC-2001',
    patientName: 'Fictional West Patient',
    amount: 400,
    paymentMode: 'Card',
    paymentStatus: 'Paid',
    transactionRef: 'AUTH-5544',
    date: '2026-12-10',
    timestamp: '2026-12-10T12:00:00Z',
    collectedBy: 'Kiran West',
    verificationStatus: 'Verified',
  },
];

const TEST_REFUNDS: BillingRefund[] = [
  {
    id: 'ref-1',
    refundNumber: 'REF-2026-001',
    branchId: 'branch-main',
    invoiceId: 'inv-1',
    invoiceNumber: 'INV-2026-0101',
    patientId: 'SC-1001',
    patientName: 'Fictional Patient Alpha',
    amount: 74,
    reason: 'Returned unopened blister strip',
    refundMode: 'Cash',
    date: '2026-12-10',
    createdBy: 'Anita Reception',
    approvedBy: 'Neha Admin',
    status: 'Approved',
  },
];

const TEST_EXPENSES: Expense[] = [
  {
    id: 'exp-1',
    expenseId: 'EXP-2026-001',
    branchId: 'branch-main',
    date: '2026-12-10',
    title: 'Reception courier & stationery',
    category: 'Office Supplies',
    description: 'Reception petty cash courier & stationery',
    amount: 100,
    paymentMode: 'Cash',
    vendorPayee: 'City Courier Services',
    recordedBy: 'Anita Reception',
    status: 'Approved',
    createdAt: '2026-12-10T12:30:00Z',
  },
  {
    id: 'exp-2-pending',
    expenseId: 'EXP-2026-002',
    branchId: 'branch-main',
    date: '2026-12-10',
    title: 'Printer repair invoice',
    category: 'Maintenance',
    description: 'Pending printer repair invoice',
    amount: 250,
    paymentMode: 'Cash',
    vendorPayee: 'Office Tech',
    recordedBy: 'Anita Reception',
    status: 'Pending Approval',
    createdAt: '2026-12-10T12:45:00Z',
  },
];

describe('Phase 67: Clinic Financial Accounting, Cash Management & Daily Reconciliation', () => {
  it('manages branch-wise daily cash sessions, live integer-paise flows, deposits, handovers, and immutability', () => {
    const opened = openCashRegisterSession({
      actor: RECEPTION_MAIN_ACTOR,
      branchId: 'branch-main',
      registerName: 'OPD Counter 1',
      sessionDate: '2026-12-10',
      openingBalancePaise: 200000, // INR 2000.00
      existingSessions: [],
      idempotencyKey: 'open-opd-1-2026-12-10',
    });

    expect(opened.sessionCode).toBe('CSH-2026-0001');
    expect(opened.status).toBe('Open');
    expect(opened.immutableClosed).toBe(false);
    expect(opened.neverSilentlyAdjustedNotice).toBe(true);

    // Idempotent duplicate open returns existing session without creating a second counter
    const idempotentReplay = openCashRegisterSession({
      actor: RECEPTION_MAIN_ACTOR,
      branchId: 'branch-main',
      registerName: 'OPD Counter 1',
      sessionDate: '2026-12-10',
      openingBalancePaise: 200000,
      existingSessions: [opened],
      idempotencyKey: 'open-opd-1-2026-12-10',
    });
    expect(idempotentReplay.id).toBe(opened.id);

    // Reject concurrent open session on same counter without idempotency replay
    expect(() =>
      openCashRegisterSession({
        actor: RECEPTION_MAIN_ACTOR,
        branchId: 'branch-main',
        registerName: 'OPD Counter 1',
        sessionDate: '2026-12-10',
        openingBalancePaise: 100000,
        existingSessions: [opened],
      })
    ).toThrow(/already has an active session/i);

    // Opening: 2000.00 (200000p) + Cash Receipts: 674.00 (67400p) - Approved Cash Refund: 74.00 (7400p) - Approved Cash Expense: 100.00 (10000p) = 2500.00 (250000p)
    const liveFlows = computeCashSessionFlowsPaise({
      session: opened,
      invoices: TEST_INVOICES,
      payments: TEST_PAYMENTS,
      refunds: TEST_REFUNDS,
      expenses: TEST_EXPENSES,
    });
    expect(liveFlows.cashReceiptsPaise).toBe(67400);
    expect(liveFlows.cashRefundsPaise).toBe(7400);
    expect(liveFlows.authorizedCashExpensesPaise).toBe(10000);
    expect(liveFlows.expectedClosingPaise).toBe(250000);

    // Record mid-day bank deposit of INR 500.00 -> expected closing becomes INR 2000.00 (200000p)
    const afterDeposit = recordCashSessionDeposit({
      actor: RECEPTION_MAIN_ACTOR,
      session: opened,
      amountPaise: 50000,
      depositRef: 'DEP-SBI-7788',
      bankAccountLabel: 'SBI Main Clinic Current',
      notes: 'Mid-day safe drop',
      invoices: TEST_INVOICES,
      payments: TEST_PAYMENTS,
      refunds: TEST_REFUNDS,
      expenses: TEST_EXPENSES,
    });
    expect(afterDeposit.bankDepositsPaise).toBe(50000);
    expect(afterDeposit.expectedClosingPaise).toBe(200000);

    // Cross-branch cashier handover rejected
    expect(() =>
      handoverCashRegisterSession({
        actor: RECEPTION_MAIN_ACTOR,
        session: afterDeposit,
        incomingCashier: INCOMING_CASHIER_WEST,
        countedCashAtHandoverPaise: 200000,
        invoices: TEST_INVOICES,
        payments: TEST_PAYMENTS,
        refunds: TEST_REFUNDS,
        expenses: TEST_EXPENSES,
      })
    ).toThrow(/not assigned to this branch/i);

    // Valid handover to active same-branch pharmacist
    const afterHandover = handoverCashRegisterSession({
      actor: RECEPTION_MAIN_ACTOR,
      session: afterDeposit,
      incomingCashier: INCOMING_CASHIER_MAIN,
      countedCashAtHandoverPaise: 200000,
      notes: 'Afternoon shift handover',
      invoices: TEST_INVOICES,
      payments: TEST_PAYMENTS,
      refunds: TEST_REFUNDS,
      expenses: TEST_EXPENSES,
    });
    expect(afterHandover.activeCashierUid).toBe('uid-pharm-main');
    expect(afterHandover.authorizedCashierUids).toContain('uid-pharm-main');
    expect(afterHandover.handovers).toHaveLength(1);
    expect(afterHandover.handovers[0].varianceAtHandoverPaise).toBe(0);

    // Exact match close marks session Closed + immutable
    const closedExact = closeCashRegisterSession({
      actor: PHARMACIST_MAIN_ACTOR,
      session: afterHandover,
      countedClosingPaise: 200000,
      invoices: TEST_INVOICES,
      payments: TEST_PAYMENTS,
      refunds: TEST_REFUNDS,
      expenses: TEST_EXPENSES,
    });
    expect(closedExact.status).toBe('Closed');
    expect(closedExact.immutableClosed).toBe(true);
    expect(closedExact.varianceType).toBe('Matched');
    expect(closedExact.variancePaise).toBe(0);
    expect(() => assertCashSessionMutable(closedExact)).toThrow(/locked against edits/i);
  });

  it('enforces mandatory variance explanation, significant variance review, and separation of duties', () => {
    const session = openCashRegisterSession({
      actor: RECEPTION_MAIN_ACTOR,
      branchId: 'branch-main',
      registerName: 'OPD Counter 2',
      sessionDate: '2026-12-10',
      openingBalancePaise: 100000, // INR 1000.00 + 500.00 live net = INR 1500.00 (150000p)
      varianceThresholdPaise: DEFAULT_SIGNIFICANT_VARIANCE_THRESHOLD_PAISE,
      existingSessions: [],
    });

    // Variance without explanation is blocked
    expect(() =>
      closeCashRegisterSession({
        actor: RECEPTION_MAIN_ACTOR,
        session,
        countedClosingPaise: 135000, // Shortage of INR 150.00 (-15000p > 5000p threshold)
        varianceExplanation: '',
        invoices: TEST_INVOICES,
        payments: TEST_PAYMENTS,
        refunds: TEST_REFUNDS,
        expenses: TEST_EXPENSES,
      })
    ).toThrow(/Variance explanation/i);

    const pendingReview = closeCashRegisterSession({
      actor: RECEPTION_MAIN_ACTOR,
      session,
      countedClosingPaise: 135000,
      varianceExplanation: 'Possible miscounted INR 150 change during morning rush.',
      invoices: TEST_INVOICES,
      payments: TEST_PAYMENTS,
      refunds: TEST_REFUNDS,
      expenses: TEST_EXPENSES,
    });

    expect(pendingReview.varianceType).toBe('Shortage');
    expect(pendingReview.variancePaise).toBe(-15000);
    expect(pendingReview.isSignificantVariance).toBe(true);
    expect(pendingReview.status).toBe('Pending Review');
    expect(pendingReview.varianceReviewStatus).toBe('Pending Review');

    // Receptionist cannot review variance
    expect(() =>
      reviewClosedCashVariance({
        actor: RECEPTION_MAIN_ACTOR,
        session: pendingReview,
        decision: 'Reviewed - Approved',
        reviewNotes: 'Trying self-review as receptionist',
      })
    ).toThrow(/Only Accountant or Admin/i);

    // Same closer (even if Accountant) cannot review own variance
    const accountantSelfClosed = closeCashRegisterSession({
      actor: ACCOUNTANT_ACTOR,
      session: openCashRegisterSession({
        actor: ACCOUNTANT_ACTOR,
        branchId: 'branch-main',
        registerName: 'Back Office Till',
        sessionDate: '2026-12-10',
        openingBalancePaise: 100000,
        existingSessions: [],
      }),
      countedClosingPaise: 162000, // Surplus of +12000p
      varianceExplanation: 'Extra unapplied cash envelope held in drawer.',
      invoices: TEST_INVOICES,
      payments: TEST_PAYMENTS,
      refunds: TEST_REFUNDS,
      expenses: TEST_EXPENSES,
    });
    expect(accountantSelfClosed.varianceType).toBe('Surplus');
    expect(() =>
      reviewClosedCashVariance({
        actor: ACCOUNTANT_ACTOR,
        session: accountantSelfClosed,
        decision: 'Reviewed - Approved',
        reviewNotes: 'Accountant trying to approve own close',
      })
    ).toThrow(/Separation of duties/i);

    // Independent Accountant reviews receptionist variance; preserves variance figures verbatim
    const reviewed = reviewClosedCashVariance({
      actor: ACCOUNTANT_ACTOR,
      session: pendingReview,
      decision: 'Reviewed - Flagged',
      reviewNotes: 'Confirmed shortage of INR 150.00; logged for counter audit.',
    });
    expect(reviewed.status).toBe('Closed');
    expect(reviewed.immutableClosed).toBe(true);
    expect(reviewed.variancePaise).toBe(-15000); // Never forced to zero!
    expect(reviewed.expectedClosingPaise).toBe(150000);
    expect(reviewed.countedClosingPaise).toBe(135000);
  });

  it('reconciles payment methods from system records, flags duplicates/disputes, and locks upon finalization', () => {
    const duplicateAndDisputedPayments: PaymentRecord[] = [
      ...TEST_PAYMENTS,
      {
        id: 'pay-2-dup',
        paymentId: 'PAY-2026-0102B',
        branchId: 'branch-main',
        invoiceId: 'inv-2',
        invoiceNumber: 'INV-2026-0102',
        patientId: 'SC-1002',
        patientName: 'Fictional Patient Beta',
        amount: 300,
        paymentMode: 'UPI',
        paymentStatus: 'Partial',
        transactionRef: 'UTR-99881122',
        date: '2026-12-10',
        timestamp: '2026-12-10T11:02:00Z',
        collectedBy: 'Anita Reception',
        verificationStatus: 'Disputed',
      },
    ];

    const ledger = buildSystemMethodLedgerPaise({
      branchId: 'branch-main',
      periodStart: '2026-12-10',
      periodEnd: '2026-12-10',
      paymentMethod: 'UPI',
      invoices: TEST_INVOICES,
      payments: duplicateAndDisputedPayments,
      refunds: TEST_REFUNDS,
    });
    expect(ledger.systemRecordedCount).toBe(2);
    expect(ledger.systemGrossPaise).toBe(60000);
    expect(ledger.suspectedDuplicatePaymentIds).toHaveLength(2);
    expect(ledger.disputedPaymentIds).toEqual(['pay-2-dup']);

    const rec = createPaymentReconciliation({
      actor: ACCOUNTANT_ACTOR,
      branchId: 'branch-main',
      reconciliationDate: '2026-12-10',
      periodStart: '2026-12-10',
      periodEnd: '2026-12-10',
      paymentMethod: 'UPI',
      enteredSettlementPaise: 30000,
      settlementReference: 'UPI-BATCH-DEC10',
      reconciliationNotes: 'Manual comparison against bank UPI statement.',
      invoices: TEST_INVOICES,
      payments: duplicateAndDisputedPayments,
      refunds: TEST_REFUNDS,
      existingReconciliations: [],
    });

    expect(rec.reconciliationCode).toBe('REC-2026-0001');
    expect(rec.manualEntryOnlyNotice).toBe(true);
    expect(rec.discrepancyPaise).toBe(-30000);
    expect(rec.status).toBe('Exceptions Flagged');
    expect(rec.exceptions.length).toBeGreaterThanOrEqual(3);

    // Finalization blocked while exceptions remain Open
    expect(() =>
      finalizePaymentReconciliation({
        actor: ACCOUNTANT_ACTOR,
        record: rec,
      })
    ).toThrow(/open exception/i);

    let updated: PaymentReconciliationRecord = rec;
    for (const exc of rec.exceptions) {
      updated = resolveReconciliationException({
        actor: ACCOUNTANT_ACTOR,
        record: updated,
        exceptionId: exc.id,
        resolutionStatus: 'Resolved',
        resolutionNotes: 'Verified duplicate UPI retry against bank settlement.',
      });
    }
    expect(updated.status).toBe('In Review');

    const finalized = finalizePaymentReconciliation({
      actor: ACCOUNTANT_ACTOR,
      record: updated,
      finalNotes: 'Closed after duplicate confirmation.',
    });
    expect(finalized.status).toBe('Finalized');
    expect(finalized.immutableFinalized).toBe(true);

    expect(() =>
      resolveReconciliationException({
        actor: ACCOUNTANT_ACTOR,
        record: finalized,
        exceptionId: finalized.exceptions[0].id,
        resolutionStatus: 'Escalated',
        resolutionNotes: 'Post-finalization edit attempt',
      })
    ).toThrow(/finalized and immutable/i);
  });

  it('computes receivables without clinical PII, blocks duplicate collections, and logs follow-ups', () => {
    const followUps: ReceivableFollowUpRecord[] = [];
    const receivables = computeBranchReceivables({
      invoices: TEST_INVOICES,
      payments: TEST_PAYMENTS,
      followUps,
      branchId: 'branch-main',
    });

    expect(receivables.map((r) => r.invoiceId)).toEqual(['inv-2', 'inv-3']);
    expect(receivables[0].outstandingPaise).toBe(50000);
    expect(receivables[0].maskedPatientLabel).toBe('SC-1002');
    expect(receivables[1].outstandingPaise).toBe(50400);

    expect(() =>
      validateNoDuplicateInvoicePayment({
        invoice: TEST_INVOICES[1],
        existingPayments: TEST_PAYMENTS,
        amount: 200,
        paymentMode: 'UPI',
        transactionRef: 'utr-99881122',
        date: '2026-12-10',
      })
    ).toThrow(/Duplicate transaction reference/i);

    expect(() =>
      validateNoDuplicateInvoicePayment({
        invoice: TEST_INVOICES[1],
        existingPayments: TEST_PAYMENTS,
        amount: 600,
        paymentMode: 'Cash',
        date: '2026-12-10',
      })
    ).toThrow(/exceeds outstanding invoice balance/i);

    expect(() =>
      createReceivableFollowUp({
        actor: RECEPTION_MAIN_ACTOR,
        invoice: TEST_INVOICES[1],
        payments: TEST_PAYMENTS,
        channel: 'Phone Call',
        outcome: 'Called account holder',
        notes: 'Patient diagnosis diabetes discussed on call',
        existingFollowUps: [],
      })
    ).toThrow(/clinical or diagnostic patient details/i);

    const followUp = createReceivableFollowUp({
      actor: RECEPTION_MAIN_ACTOR,
      invoice: TEST_INVOICES[1],
      payments: TEST_PAYMENTS,
      channel: 'Phone Call',
      outcome: 'Promised settlement on Friday',
      promisedPayDate: '2026-12-14',
      notes: 'Spoke with billing contact; agreed to clear INR 500 via UPI.',
      existingFollowUps: [],
    });
    expect(followUp.followUpCode).toBe('RFU-2026-0001');
    expect(followUp.outstandingAtFollowUpPaise).toBe(50000);
  });

  it('reconciles supplier payables and blocks duplicate supplier payments', () => {
    const suppliers: Supplier[] = [
      {
        id: 'sup-1',
        supplierId: 'SUP-001',
        name: 'Apollo Pharma Distributors',
        contactPerson: 'Suresh Rao',
        phone: '9800000001',
        email: 'orders@apollo.example',
        gstin: '27AAACA0000A1Z5',
        drugLicenseNo: 'DL-MH-1001',
        address: 'Plot 4',
        creditDays: 30,
        openingBalance: 0,
        balanceDue: 1500,
        status: 'Active',
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
    ];
    const purchases: PurchaseOrder[] = [
      {
        id: 'pur-1',
        orderNumber: 'PO-2026-001',
        branchId: 'branch-main',
        supplierId: 'sup-1',
        supplierName: 'Apollo Pharma Distributors',
        date: '2026-12-05',
        expectedDeliveryDate: '2026-12-08',
        items: [],
        discount: 0,
        tax: 240,
        totalAmount: 2240,
        totalPaise: 224000,
        itemsCount: 1,
        paymentStatus: 'Partial',
        status: 'Received',
        createdBy: 'Priya Pharmacist',
      },
    ];
    const purchaseInvoices: PurchaseInvoice[] = [
      {
        id: 'pinv-1',
        invoiceNumber: 'PINV-2026-001',
        supplierId: 'sup-1',
        supplierName: 'Apollo Pharma Distributors',
        date: '2026-12-05',
        items: [],
        subtotal: 2000,
        discount: 0,
        taxAmount: 240,
        freight: 0,
        grandTotal: 2240,
        paidAmount: 500,
        outstandingAmount: 1740,
        paymentStatus: 'Partial',
      },
    ];
    const purchaseReturns: PurchaseReturn[] = [
      {
        id: 'pret-1',
        returnNumber: 'PRET-2026-001',
        supplierId: 'sup-1',
        supplierName: 'Apollo Pharma Distributors',
        purchaseRef: 'PO-2026-001',
        medicineName: 'Paracetamol 650mg',
        batchNumber: 'B01',
        returnQty: 10,
        reason: 'Damaged strips',
        date: '2026-12-06',
        creditAmount: 240,
        status: 'Approved',
      },
    ];
    const supplierPayments: SupplierPayment[] = [
      {
        id: 'spay-1',
        paymentId: 'SPAY-2026-001',
        branchId: 'branch-main',
        supplierId: 'sup-1',
        supplierName: 'Apollo Pharma Distributors',
        invoiceId: 'pinv-1',
        amount: 500,
        paymentMethod: 'Bank Transfer',
        paymentRef: 'NEFT-112233',
        date: '2026-12-07',
        recordedBy: 'Rajesh Accountant',
        verificationStatus: 'Recorded',
      },
    ];

    const summaries = computeBranchSupplierPayables({
      suppliers,
      purchases,
      purchaseInvoices,
      purchaseReturns,
      supplierPayments,
      expenses: TEST_EXPENSES,
      branchId: 'branch-main',
    });
    expect(summaries).toHaveLength(1);
    expect(summaries[0].outstandingPayablePaise).toBe(150000); // 174000 - 24000 credit = 150000p
    expect(summaries[0].unverifiedPaymentsCount).toBe(1);

    expect(() =>
      validateNoDuplicateSupplierPayment({
        supplierId: 'sup-1',
        amount: 500,
        paymentMethod: 'Bank Transfer',
        paymentRef: 'neft-112233',
        date: '2026-12-07',
        existingSupplierPayments: supplierPayments,
        purchaseInvoice: purchaseInvoices[0],
      })
    ).toThrow(/Duplicate supplier payment reference/i);

    expect(() =>
      validateNoDuplicateSupplierPayment({
        supplierId: 'sup-1',
        amount: 2000,
        paymentMethod: 'Bank Transfer',
        paymentRef: 'NEFT-NEW',
        date: '2026-12-10',
        existingSupplierPayments: supplierPayments,
        purchaseInvoice: purchaseInvoices[0],
      })
    ).toThrow(/exceeds purchase invoice/i);
  });

  it('creates append-only financial adjustments and computes branch-scoped financial reports without profit claims', () => {
    expect(() =>
      createFinancialAdjustment({
        actor: ACCOUNTANT_ACTOR,
        branchId: 'branch-main',
        targetType: 'Payment',
        targetId: 'pay-2',
        targetReference: 'PAY-2026-0102',
        actionType: 'Settlement Adjustment',
        amountDeltaPaise: -500,
        reason: 'Too short',
        existingAdjustments: [],
      })
    ).toThrow(/at least 10 characters/i);

    const adj = createFinancialAdjustment({
      actor: ADMIN_ACTOR,
      branchId: 'branch-main',
      targetType: 'Payment',
      targetId: 'pay-2',
      targetReference: 'PAY-2026-0102',
      actionType: 'Correction Entry',
      amountDeltaPaise: 1000,
      reason: 'Reclassifying bank clearing adjustment fee while keeping original receipt.',
      supportingReference: 'STMT-2026-12-10',
      requestedByUid: ACCOUNTANT_ACTOR.uid,
      requestedByName: ACCOUNTANT_ACTOR.name,
      requestedByRole: ACCOUNTANT_ACTOR.role,
      existingAdjustments: [],
    });
    expect(adj.adjustmentCode).toBe('ADJ-2026-0001');
    expect(adj.preservesOriginalRecordNotice).toBe(true);

    const salaryPayments: SalaryPayment[] = [
      {
        id: 'sal-1',
        paymentId: 'SAL-2026-01',
        staffId: 'staff-1',
        staffName: 'Anita Reception',
        staffRole: 'Receptionist',
        salaryPeriod: '2026-12',
        grossAmount: 25000,
        deductions: 0,
        netAmount: 25000,
        paymentMethod: 'Bank Transfer',
        paymentRef: 'SAL-REF-001',
        paymentDate: '2026-12-10',
        paymentStatus: 'Paid',
        recordedBy: 'Rajesh Accountant',
        createdAt: '2026-12-10T09:00:00Z',
      },
    ];
    const pos: PurchaseOrder[] = [
      {
        id: 'po-1',
        orderNumber: 'PO-2026-001',
        branchId: 'branch-main',
        supplierId: 'sup-1',
        supplierName: 'Apollo Pharma Distributors',
        date: '2026-12-10',
        expectedDeliveryDate: '2026-12-12',
        items: [],
        discount: 0,
        tax: 120,
        totalAmount: 1120,
        totalPaise: 112000,
        itemsCount: 1,
        paymentStatus: 'Credit',
        status: 'Approved',
        createdBy: 'Priya Pharmacist',
      },
    ];
    const cashSessions: CashRegisterSession[] = [
      {
        ...openCashRegisterSession({
          actor: RECEPTION_MAIN_ACTOR,
          branchId: 'branch-main',
          registerName: 'OPD Counter 1',
          sessionDate: '2026-12-10',
          openingBalancePaise: 100000,
          existingSessions: [],
        }),
        variancePaise: -2500,
        varianceType: 'Shortage',
        status: 'Closed',
        immutableClosed: true,
      },
    ];

    const report = computeFinancialOperationsReport({
      branchId: 'branch-main',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      invoices: TEST_INVOICES,
      payments: TEST_PAYMENTS,
      refunds: TEST_REFUNDS,
      expenses: TEST_EXPENSES,
      salaryPayments,
      suppliers: [],
      purchases: pos,
      purchaseInvoices: [],
      purchaseReturns: [],
      supplierPayments: [],
      procurementOrders: pos,
      cashSessions,
    });

    expect(report.isProfitStatement).toBe(false);
    expect(report.grossCollectionsPaise).toBe(97400); // 674 + 300 (excludes branch-west 400)
    expect(report.approvedRefundsPaise).toBe(7400);
    expect(report.netCollectionsPaise).toBe(90000);
    expect(report.totalDiscountsPaise).toBe(5000);
    expect(report.approvedExpensesPaise).toBe(10000); // Pending exp-2 excluded
    expect(report.paidPayrollPaise).toBe(2500000);
    expect(report.procurementPoCommittedPaise).toBe(112000);
    expect(report.dailyCashShortagePaise).toBe(2500);
    expect(report.monthlyTrends).toHaveLength(1);
    expect(report.monthlyTrends[0].monthKey).toBe('2026-12');
  });

  it('enforces role-scoped views, clinical PII guards, notifications, and Firestore rules/blueprint compliance', () => {
    expect(DEFAULT_ROLE_PERMISSIONS.Accountant.financialOperations).toEqual({
      view: true,
      create: true,
      edit: true,
      approve: true,
      export: true,
      cancel: false,
      manage: true,
    });
    expect(DEFAULT_ROLE_PERMISSIONS.Receptionist.financialOperations).toEqual({
      view: true,
      create: true,
      edit: true,
      approve: false,
      export: false,
      cancel: false,
      manage: false,
    });
    expect(DEFAULT_ROLE_PERMISSIONS.Doctor.financialOperations).toEqual({
      view: true,
      create: false,
      edit: false,
      approve: false,
      export: false,
      cancel: false,
      manage: false,
    });

    const docSummary = buildDoctorConsultationBillingSummary({
      doctorName: 'Dr. Vikram',
      branchId: 'branch-main',
      invoices: TEST_INVOICES,
    });
    expect(docSummary.consultationInvoicesCount).toBe(2);
    expect(docSummary.billedConsultationPaise).toBe(130000);

    const pharmSummary = buildPharmacistBillingSummary({
      branchId: 'branch-main',
      invoices: TEST_INVOICES,
      payments: TEST_PAYMENTS,
    });
    expect(pharmSummary.pharmacyInvoicesCount).toBe(2);
    expect(pharmSummary.pharmacyCollectedPaise).toBe(67400);
    expect(pharmSummary.pharmacyPendingPaise).toBe(50400);

    expect(() =>
      assertZeroClinicalPiiInFinanceNotes('Patient allergies to penicillin noted', 'Note')
    ).toThrow(/clinical or diagnostic patient details/i);

    const notif = buildFinancialOperationNotification({
      type: 'cash_variance_flagged',
      recordId: 'csh-1',
      referenceCode: 'CSH-2026-0001',
      branchId: 'branch-main',
      detailText: 'Shortage INR 150.00 requires review.',
      recipientRoles: ['Admin', 'Accountant'],
    });
    expect(notif.category).toBe('finance');
    expect(notif.actionModule).toBe('financialOperations');

    const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf-8');
    const blueprint = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf-8')
    );

    expect(rules).toContain('match /cashRegisterSessions/{sessionId}');
    expect(rules).toContain('match /paymentReconciliations/{reconciliationId}');
    expect(rules).toContain('match /receivableFollowUps/{followUpId}');
    expect(rules).toContain('match /financialAdjustments/{adjustmentId}');
    expect(rules).toContain('existing().immutableClosed == false');
    expect(rules).toContain('existing().immutableFinalized == false');
    expect(rules).toContain('incoming().varianceReviewedByUid != existing().closedByUid');
    expect(rules).toContain('isAccountantOrAdmin()');

    expect(blueprint.entities.CashRegisterSession).toBeDefined();
    expect(blueprint.entities.PaymentReconciliationRecord).toBeDefined();
    expect(blueprint.entities.ReceivableFollowUpRecord).toBeDefined();
    expect(blueprint.entities.FinancialAdjustmentRecord).toBeDefined();
  });
});
