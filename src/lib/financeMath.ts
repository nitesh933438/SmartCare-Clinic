/**
 * SmartCare Clinic — Decimal-Safe Integer Paise Financial Engine (Phase 9)
 *
 * Calculation Principles:
 * 1. All currency arithmetic is performed in integer paise (1 INR = 100 paise)
 *    using Math.round(amount * 100) to eliminate IEEE-754 floating-point drift.
 * 2. Cash Collection vs. Billed Sales:
 *    - Gross Billed Sales = Sum of finalized Invoice.grandTotal.
 *    - Cash Collection = Sum of actual PaymentRecord.amount linked to invoices.
 *    - Unpaid ('Pending') invoices contribute ₹0 to received income and appear in
 *      Patient Outstanding Receivables.
 *    - Partial payments contribute only the actually received PaymentRecord amounts.
 *    - Approved Refunds (BillingRefund with status === 'Approved') are subtracted
 *      from Gross Collections to yield Net Received Income.
 * 3. Zero Duplicate Counting:
 *    - Payments are matched by unique PaymentRecord.id; invoices are never summed
 *      on top of their PaymentRecord rows.
 *    - Operating Expenses include only Expense records with status === 'Approved'.
 *    - Staff Payroll (SalaryPayment with paymentStatus === 'Paid') is summed
 *      separately; stock purchases are tracked in Accounts Payable & Inventory
 *      and only SupplierPayment cash outflows appear in Cash Flow.
 * 4. Management Summaries Only:
 *    - All derived figures represent clinic management summaries, not audited
 *      statutory financial statements.
 */

import {
  Invoice,
  PaymentRecord,
  BillingRefund,
  Expense,
  SalaryPayment,
  Supplier,
  SupplierPayment,
  PurchaseInvoice,
  VerificationStatus,
} from '../types/clinic';

export const CLINIC_TODAY = '2026-03-07';
export const CLINIC_YESTERDAY = '2026-03-06';
export const CLINIC_MONTH_PREFIX = '2026-03';

/** Convert INR number to integer paise */
export function toPaise(amount: number | undefined | null): number {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

/** Convert integer paise back to INR (2 decimal precision) */
export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

/** Sum an array of INR numbers safely in integer paise */
export function sumPaise(amounts: Array<number | undefined | null>): number {
  return amounts.reduce<number>((acc, val) => acc + toPaise(val), 0);
}

/** Format integer paise as Indian Rupee currency string */
export function formatPaiseINR(paise: number): string {
  const inr = fromPaise(paise);
  const absFormatted = Math.abs(inr).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return inr < 0 ? `-₹${absFormatted}` : `₹${absFormatted}`;
}

/** Format INR number safely via paise rounding */
export function formatINR(amount: number): string {
  return formatPaiseINR(toPaise(amount));
}

export function isDateInRange(dateStr: string | undefined, startDate?: string, endDate?: string): boolean {
  if (!dateStr) return false;
  const cleanDate = dateStr.slice(0, 10);
  if (startDate && cleanDate < startDate) return false;
  if (endDate && cleanDate > endDate) return false;
  return true;
}

export interface IncomeCategoryBreakdownPaise {
  consultationPaise: number;
  pharmacyPaise: number;
  proceduresPaise: number;
  diagnosticsPaise: number;
  otherIncomePaise: number;
  grossCollectedPaise: number;
  approvedRefundsPaise: number;
  netCollectedPaise: number;
  grossBilledPaise: number;
  patientOutstandingPaise: number;
}

export interface UnifiedIncomeRow {
  paymentId: string;
  invoiceId: string;
  invoiceNumber: string;
  date: string;
  patientName: string;
  categoryLabel: string;
  paymentMode: string;
  invoiceTotalPaise: number;
  receivedPaise: number;
  refundedPaise: number;
  netPaise: number;
  invoiceStatus: string;
  verificationStatus: VerificationStatus;
}

/**
 * Allocates an invoice's collected payment across its revenue categories
 * using largest-remainder integer paise math so category sums equal collectedPaise.
 */
function allocateInvoiceCategoriesPaise(
  inv: Invoice,
  collectedPaise: number
): {
  consultation: number;
  pharmacy: number;
  procedures: number;
  diagnostics: number;
  other: number;
} {
  if (collectedPaise <= 0) {
    return { consultation: 0, pharmacy: 0, procedures: 0, diagnostics: 0, other: 0 };
  }

  const consultWeight = toPaise(inv.consultationFee);
  const medsBase = sumPaise(inv.items.map((it) => it.total));
  const isPureDiagnostic =
    inv.type === 'diagnostic_only' ||
    inv.type === 'imaging_only' ||
    (inv.items.length === 0 && inv.serviceCategory === 'Diagnostic/Service Charges');
  const isConsultPlusImaging = inv.type === 'consultation_plus_imaging';
  const medsTax =
    inv.type === 'consultation_only' || isPureDiagnostic || isConsultPlusImaging
      ? 0
      : toPaise(inv.taxAmount);
  const pharmacyWeight = medsBase + medsTax;

  const serviceWeight = toPaise(inv.serviceFee || 0);
  let procWeight = 0;
  let diagWeight =
    isPureDiagnostic || isConsultPlusImaging
      ? serviceWeight + toPaise(inv.taxAmount)
      : 0;
  let otherWeight = 0;

  if (serviceWeight > 0 && !isPureDiagnostic && !isConsultPlusImaging) {
    if (inv.serviceCategory === 'Procedures') procWeight = serviceWeight;
    else if (inv.serviceCategory === 'Diagnostic/Service Charges') diagWeight = serviceWeight;
    else otherWeight = serviceWeight;
  }

  const totalWeight = consultWeight + pharmacyWeight + procWeight + diagWeight + otherWeight;
  if (totalWeight <= 0) {
    return { consultation: 0, pharmacy: 0, procedures: 0, diagnostics: 0, other: collectedPaise };
  }

  const weights = [consultWeight, pharmacyWeight, procWeight, diagWeight, otherWeight];
  const allocated = weights.map((w) => Math.floor((collectedPaise * w) / totalWeight));
  const remainder = collectedPaise - allocated.reduce((a, b) => a + b, 0);

  // Assign any 1-2 paise rounding remainder to the largest weight bucket
  let maxIdx = 0;
  for (let i = 1; i < weights.length; i++) {
    if (weights[i] > weights[maxIdx]) maxIdx = i;
  }
  allocated[maxIdx] += remainder;

  return {
    consultation: allocated[0],
    pharmacy: allocated[1],
    procedures: allocated[2],
    diagnostics: allocated[3],
    other: allocated[4],
  };
}

export function isCancelledInvoice(inv: Invoice): boolean {
  return inv.status === 'Cancelled' || inv.paymentStatus === 'Cancelled';
}

export function isSuccessfulPayment(p: PaymentRecord): boolean {
  if (p.status === 'Failed' || p.status === 'Reversed') return false;
  if (p.paymentStatus === 'Cancelled') return false;
  return toPaise(p.amount) > 0;
}

export function getInvoicePaidPaise(inv: Invoice, payments: PaymentRecord[]): number {
  if (isCancelledInvoice(inv)) return 0;
  const linkedPayments = payments.filter(
    (p) => p.invoiceId === inv.id && isSuccessfulPayment(p)
  );
  if (linkedPayments.length > 0) {
    return sumPaise(linkedPayments.map((p) => p.amount));
  }
  if (inv.paymentStatus === 'Paid') return toPaise(inv.grandTotal);
  if (inv.paymentStatus === 'Partial') return toPaise(inv.paidAmount || 0);
  return 0;
}

export function computeIncomeSummary(
  invoices: Invoice[],
  payments: PaymentRecord[],
  refunds: BillingRefund[],
  startDate?: string,
  endDate?: string
): {
  breakdown: IncomeCategoryBreakdownPaise;
  rows: UnifiedIncomeRow[];
  paymentMethodBreakdownPaise: Record<string, number>;
} {
  const invoiceMap = new Map<string, Invoice>();
  invoices.forEach((inv) => invoiceMap.set(inv.id, inv));

  // Deduplicate successful payments by id and exclude payments belonging to cancelled invoices
  const seenPaymentIds = new Set<string>();
  const filteredPayments = payments.filter((p) => {
    if (seenPaymentIds.has(p.id)) return false;
    seenPaymentIds.add(p.id);
    if (!isSuccessfulPayment(p)) return false;
    const linkedInv = invoiceMap.get(p.invoiceId);
    if (linkedInv && isCancelledInvoice(linkedInv)) return false;
    const pDate = p.date || p.timestamp.slice(0, 10);
    return isDateInRange(pDate, startDate, endDate);
  });

  const filteredInvoices = invoices.filter(
    (inv) => !isCancelledInvoice(inv) && isDateInRange(inv.date, startDate, endDate)
  );
  const approvedRefunds = refunds.filter(
    (r) => r.status === 'Approved' && isDateInRange(r.date, startDate, endDate)
  );

  let consultationPaise = 0;
  let pharmacyPaise = 0;
  let proceduresPaise = 0;
  let diagnosticsPaise = 0;
  let otherIncomePaise = 0;
  let grossCollectedPaise = 0;

  const paymentMethodBreakdownPaise: Record<string, number> = {
    Cash: 0,
    UPI: 0,
    Card: 0,
    'Bank Transfer': 0,
  };

  const rows: UnifiedIncomeRow[] = [];

  for (const pay of filteredPayments) {
    const inv = invoiceMap.get(pay.invoiceId);
    const payPaise = toPaise(pay.amount);
    grossCollectedPaise += payPaise;

    const modeKey = pay.paymentMode || 'Cash';
    paymentMethodBreakdownPaise[modeKey] = (paymentMethodBreakdownPaise[modeKey] || 0) + payPaise;

    if (inv) {
      const alloc = allocateInvoiceCategoriesPaise(inv, payPaise);
      consultationPaise += alloc.consultation;
      pharmacyPaise += alloc.pharmacy;
      proceduresPaise += alloc.procedures;
      diagnosticsPaise += alloc.diagnostics;
      otherIncomePaise += alloc.other;

      const invRefunds = approvedRefunds
        .filter((r) => r.invoiceId === inv.id)
        .reduce((sum, r) => sum + toPaise(r.amount), 0);

      let categoryLabel = 'Other Clinic Income';
      if (inv.type === 'both') categoryLabel = 'Consultation + Pharmacy';
      else if (inv.type === 'consultation_only') categoryLabel = 'Consultation Fees';
      else if (inv.type === 'medicine_only') categoryLabel = 'Medicine Sales';
      else if (inv.type === 'imaging_only') categoryLabel = 'Radiology & Imaging';
      else if (inv.type === 'consultation_plus_imaging') categoryLabel = 'Consultation + Imaging';
      else if (inv.serviceCategory) categoryLabel = inv.serviceCategory;

      rows.push({
        paymentId: pay.paymentId,
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        date: pay.date || pay.timestamp.slice(0, 10),
        patientName: pay.patientName,
        categoryLabel,
        paymentMode: pay.paymentMode,
        invoiceTotalPaise: toPaise(inv.grandTotal),
        receivedPaise: payPaise,
        refundedPaise: invRefunds,
        netPaise: payPaise - invRefunds,
        invoiceStatus: inv.paymentStatus,
        verificationStatus: pay.verificationStatus || 'Recorded',
      });
    } else {
      otherIncomePaise += payPaise;
      rows.push({
        paymentId: pay.paymentId,
        invoiceId: pay.invoiceId,
        invoiceNumber: pay.invoiceNumber || 'DIRECT',
        date: pay.date || pay.timestamp.slice(0, 10),
        patientName: pay.patientName,
        categoryLabel: 'Other Clinic Income',
        paymentMode: pay.paymentMode,
        invoiceTotalPaise: payPaise,
        receivedPaise: payPaise,
        refundedPaise: 0,
        netPaise: payPaise,
        invoiceStatus: pay.paymentStatus,
        verificationStatus: pay.verificationStatus || 'Recorded',
      });
    }
  }

  // Deduct approved refunds from their corresponding categories
  let approvedRefundsPaise = 0;
  for (const ref of approvedRefunds) {
    const refPaise = toPaise(ref.amount);
    approvedRefundsPaise += refPaise;
    const inv = invoiceMap.get(ref.invoiceId);
    if (inv) {
      const alloc = allocateInvoiceCategoriesPaise(inv, refPaise);
      consultationPaise = Math.max(0, consultationPaise - alloc.consultation);
      pharmacyPaise = Math.max(0, pharmacyPaise - alloc.pharmacy);
      proceduresPaise = Math.max(0, proceduresPaise - alloc.procedures);
      diagnosticsPaise = Math.max(0, diagnosticsPaise - alloc.diagnostics);
      otherIncomePaise = Math.max(0, otherIncomePaise - alloc.other);
    } else {
      otherIncomePaise = Math.max(0, otherIncomePaise - refPaise);
    }
  }

  const netCollectedPaise = grossCollectedPaise - approvedRefundsPaise;
  const grossBilledPaise = sumPaise(filteredInvoices.map((i) => i.grandTotal));

  // Patient outstanding receivables across filtered invoices (using total lifetime payments against each invoice)
  const patientOutstandingPaise = filteredInvoices.reduce((acc, inv) => {
    const billed = toPaise(inv.grandTotal);
    const paid = getInvoicePaidPaise(inv, payments);
    return acc + Math.max(0, billed - paid);
  }, 0);

  return {
    breakdown: {
      consultationPaise,
      pharmacyPaise,
      proceduresPaise,
      diagnosticsPaise,
      otherIncomePaise,
      grossCollectedPaise,
      approvedRefundsPaise,
      netCollectedPaise,
      grossBilledPaise,
      patientOutstandingPaise,
    },
    rows,
    paymentMethodBreakdownPaise,
  };
}

export interface ExpenseSummaryPaise {
  approvedOpexPaise: number;
  pendingOpexPaise: number;
  paidSalaryPaise: number;
  supplierPaymentsPaise: number;
  totalOperatingExpensePaise: number;
  totalCashOutflowPaise: number;
  categoryBreakdownPaise: Record<string, number>;
}

export function normalizeExpenseCategory(cat: string): string {
  switch (cat) {
    case 'Clinic Rent':
      return 'Rent';
    case 'Electricity & Water':
      return 'Electricity';
    case 'Medical Consumables':
      return 'Medical Supplies';
    case 'Staff Advance':
      return 'Staff Salary';
    case 'Equipment Maintenance':
      return 'Equipment';
    case 'Sanitization':
      return 'Maintenance';
    case 'Other':
      return 'Other Expenses';
    default:
      return cat;
  }
}

export function computeExpenseSummary(
  expenses: Expense[],
  salaryPayments: SalaryPayment[],
  supplierPayments: SupplierPayment[],
  startDate?: string,
  endDate?: string
): ExpenseSummaryPaise {
  const categoryBreakdownPaise: Record<string, number> = {};
  let approvedOpexPaise = 0;
  let pendingOpexPaise = 0;

  for (const exp of expenses) {
    if (!isDateInRange(exp.date, startDate, endDate)) continue;
    const status = exp.status || 'Approved';
    const amt = toPaise(exp.amount);
    if (status === 'Approved') {
      approvedOpexPaise += amt;
      const normCat = normalizeExpenseCategory(exp.category);
      categoryBreakdownPaise[normCat] = (categoryBreakdownPaise[normCat] || 0) + amt;
    } else if (status === 'Pending Approval') {
      pendingOpexPaise += amt;
    }
  }

  let paidSalaryPaise = 0;
  for (const sal of salaryPayments) {
    if (sal.paymentStatus !== 'Paid') continue;
    if (!isDateInRange(sal.paymentDate, startDate, endDate)) continue;
    const net = toPaise(sal.netAmount);
    paidSalaryPaise += net;
    categoryBreakdownPaise['Staff Salary'] = (categoryBreakdownPaise['Staff Salary'] || 0) + net;
  }

  let supplierPaymentsPaise = 0;
  for (const sp of supplierPayments) {
    if (!isDateInRange(sp.date, startDate, endDate)) continue;
    supplierPaymentsPaise += toPaise(sp.amount);
  }

  const totalOperatingExpensePaise = approvedOpexPaise + paidSalaryPaise;
  const totalCashOutflowPaise = totalOperatingExpensePaise + supplierPaymentsPaise;

  return {
    approvedOpexPaise,
    pendingOpexPaise,
    paidSalaryPaise,
    supplierPaymentsPaise,
    totalOperatingExpensePaise,
    totalCashOutflowPaise,
    categoryBreakdownPaise,
  };
}

export interface ReconciliationItem {
  id: string;
  refNumber: string;
  date: string;
  direction: 'Inflow' | 'Outflow';
  sourceType: 'Patient Payment' | 'Patient Refund' | 'Supplier Payment' | 'Operating Expense' | 'Staff Salary';
  partyName: string;
  paymentMethod: string;
  amountPaise: number;
  verificationStatus: VerificationStatus;
  verifiedBy?: string;
  sourceId: string;
}

export function buildReconciliationRows(
  payments: PaymentRecord[],
  refunds: BillingRefund[],
  expenses: Expense[],
  supplierPayments: SupplierPayment[],
  salaryPayments: SalaryPayment[],
  startDate?: string,
  endDate?: string
): ReconciliationItem[] {
  const rows: ReconciliationItem[] = [];

  for (const p of payments) {
    if (!isSuccessfulPayment(p)) continue;
    const pDate = p.date || p.timestamp.slice(0, 10);
    if (!isDateInRange(pDate, startDate, endDate)) continue;
    rows.push({
      id: `rec-pay-${p.id}`,
      refNumber: p.paymentId,
      date: pDate,
      direction: 'Inflow',
      sourceType: 'Patient Payment',
      partyName: p.patientName,
      paymentMethod: p.paymentMode,
      amountPaise: toPaise(p.amount),
      verificationStatus: p.verificationStatus || 'Recorded',
      verifiedBy: p.verifiedBy,
      sourceId: p.id,
    });
  }

  for (const r of refunds) {
    if (r.status !== 'Approved' || !isDateInRange(r.date, startDate, endDate)) continue;
    rows.push({
      id: `rec-ref-${r.id}`,
      refNumber: r.refundNumber,
      date: r.date,
      direction: 'Outflow',
      sourceType: 'Patient Refund',
      partyName: r.patientName,
      paymentMethod: r.refundMode,
      amountPaise: toPaise(r.amount),
      verificationStatus: r.verificationStatus || 'Recorded',
      verifiedBy: r.approvedBy,
      sourceId: r.id,
    });
  }

  for (const sp of supplierPayments) {
    if (!isDateInRange(sp.date, startDate, endDate)) continue;
    rows.push({
      id: `rec-sup-${sp.id}`,
      refNumber: sp.paymentId,
      date: sp.date,
      direction: 'Outflow',
      sourceType: 'Supplier Payment',
      partyName: sp.supplierName,
      paymentMethod: sp.paymentMethod,
      amountPaise: toPaise(sp.amount),
      verificationStatus: sp.verificationStatus || 'Recorded',
      verifiedBy: sp.verifiedBy,
      sourceId: sp.id,
    });
  }

  for (const exp of expenses) {
    if ((exp.status || 'Approved') !== 'Approved' || !isDateInRange(exp.date, startDate, endDate)) continue;
    rows.push({
      id: `rec-exp-${exp.id}`,
      refNumber: exp.expenseId || exp.receiptNumber || exp.id,
      date: exp.date,
      direction: 'Outflow',
      sourceType: 'Operating Expense',
      partyName: exp.vendorPayee || exp.title,
      paymentMethod: exp.paymentMode,
      amountPaise: toPaise(exp.amount),
      verificationStatus: exp.verificationStatus || 'Recorded',
      verifiedBy: exp.verifiedBy,
      sourceId: exp.id,
    });
  }

  for (const sal of salaryPayments) {
    if (sal.paymentStatus !== 'Paid' || !isDateInRange(sal.paymentDate, startDate, endDate)) continue;
    rows.push({
      id: `rec-sal-${sal.id}`,
      refNumber: sal.paymentId,
      date: sal.paymentDate,
      direction: 'Outflow',
      sourceType: 'Staff Salary',
      partyName: `${sal.staffName} (${sal.salaryPeriod})`,
      paymentMethod: sal.paymentMethod,
      amountPaise: toPaise(sal.netAmount),
      verificationStatus: sal.verificationStatus || 'Recorded',
      sourceId: sal.id,
    });
  }

  return rows.sort((a, b) => b.date.localeCompare(a.date));
}

export function computeSupplierPayablesPaise(
  suppliers: Supplier[],
  purchaseInvoices: PurchaseInvoice[]
): number {
  const fromSuppliers = sumPaise(suppliers.map((s) => s.balanceDue));
  if (fromSuppliers > 0) return fromSuppliers;
  return sumPaise(purchaseInvoices.map((pi) => pi.outstandingAmount));
}
