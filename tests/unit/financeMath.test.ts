import { describe, it, expect } from 'vitest';
import {
  toPaise,
  fromPaise,
  sumPaise,
  computeIncomeSummary,
  getInvoicePaidPaise,
} from '../../src/lib/financeMath';
import { Invoice, PaymentRecord, BillingRefund } from '../../src/types/clinic';

describe('Financial Reconciliation, Billing Accuracy & Payment Integrity Unit Tests', () => {
  const today = '2026-06-01';

  it('converts currency to integer paise correctly without floating point drift', () => {
    expect(toPaise(105.5)).toBe(10550);
    expect(toPaise(0.1 + 0.2)).toBe(30); // 0.30 INR -> 30 paise
    expect(fromPaise(10550)).toBe(105.5);
    expect(sumPaise([10.25, 20.75, 5])).toBe(3600); // 36.00 INR
  });

  it('calculates invoice paid paise and payment status accurately', () => {
    const invoice: Invoice = {
      id: 'inv-1',
      invoiceNumber: 'INV-2026-001',
      date: today,
      time: '10:00',
      type: 'consultation_only',
      patientId: 'pat-1',
      patientName: 'John Doe',
      patientPhone: '9876543210',
      consultationFee: 500,
      items: [],
      subtotal: 500,
      discountAmount: 0,
      taxAmount: 0,
      grandTotal: 500,
      paidAmount: 200,
      refundedAmount: 0,
      paymentMode: 'Cash',
      paymentStatus: 'Partial',
      billedBy: 'Receptionist',
    };

    const payments: PaymentRecord[] = [
      {
        id: 'pay-1',
        paymentId: 'RCPT-001',
        invoiceId: 'inv-1',
        patientId: 'pat-1',
        patientName: 'John Doe',
        amount: 200,
        paymentMode: 'Cash',
        paymentStatus: 'Partial',
        timestamp: `${today} 10:00`,
        date: today,
        collectedBy: 'Receptionist',
      },
    ];

    const paidPaise = getInvoicePaidPaise(invoice, payments);
    expect(paidPaise).toBe(20000); // ₹200.00
  });

  it('computes unified income summary and net collections without duplicate counting', () => {
    const invoices: Invoice[] = [
      {
        id: 'inv-1',
        invoiceNumber: 'INV-2026-001',
        date: today,
        time: '10:00',
        type: 'consultation_only',
        patientId: 'pat-1',
        patientName: 'John Doe',
        patientPhone: '9876543210',
        consultationFee: 1000,
        items: [],
        subtotal: 1000,
        discountAmount: 0,
        taxAmount: 0,
        grandTotal: 1000,
        paidAmount: 1000,
        refundedAmount: 0,
        paymentMode: 'UPI',
        paymentStatus: 'Paid',
        billedBy: 'Receptionist',
      },
    ];

    const payments: PaymentRecord[] = [
      {
        id: 'pay-1',
        paymentId: 'RCPT-001',
        invoiceId: 'inv-1',
        patientId: 'pat-1',
        patientName: 'John Doe',
        amount: 1000,
        paymentMode: 'UPI',
        paymentStatus: 'Paid',
        timestamp: `${today} 10:00`,
        date: today,
        collectedBy: 'Receptionist',
      },
    ];

    const refunds: BillingRefund[] = [
      {
        id: 'ref-1',
        refundNumber: 'CRN-001',
        invoiceId: 'inv-1',
        invoiceNumber: 'INV-2026-001',
        patientId: 'pat-1',
        patientName: 'John Doe',
        amount: 200,
        refundMode: 'UPI',
        reason: 'Service adjustment',
        status: 'Approved',
        date: today,
        createdBy: 'Accountant',
      },
    ];

    const summary = computeIncomeSummary(invoices, payments, refunds, today, today);

    expect(summary.breakdown.grossCollectedPaise).toBe(100000); // ₹1,000
    expect(summary.breakdown.approvedRefundsPaise).toBe(20000); // ₹200
    expect(summary.breakdown.netCollectedPaise).toBe(80000); // ₹800
    expect(summary.breakdown.consultationPaise).toBe(80000); // Net consultation income
  });
});
