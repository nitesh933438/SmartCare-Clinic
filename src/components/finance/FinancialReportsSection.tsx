import React, { useMemo, useState } from 'react';
import { useData } from '../../context/DataContext';
import { useAuth } from '../../context/AuthContext';
import {
  CLINIC_TODAY,
  computeIncomeSummary,
  computeExpenseSummary,
  computeSupplierPayablesPaise,
  formatPaiseINR,
  getInvoicePaidPaise,
  isDateInRange,
  normalizeExpenseCategory,
  toPaise,
} from '../../lib/financeMath';
import { EXPENSE_CATEGORIES_12 } from './ExpenseFormModal';
import {
  PrintableFinancialReportModal,
  PrintableReportData,
} from './PrintableFinancialReportModal';
import { Download, Printer, FileText, AlertCircle } from 'lucide-react';

type ReportId =
  | 'daily_income'
  | 'monthly_income'
  | 'expense_report'
  | 'category_expense'
  | 'pharmacy_sales'
  | 'consultation_income'
  | 'payment_method'
  | 'supplier_payable'
  | 'patient_outstanding'
  | 'cash_flow'
  | 'profit_loss';

const REPORT_CATALOG: Array<{ id: ReportId; label: string; group: string }> = [
  { id: 'daily_income', label: '01. Daily Income Report', group: 'Income' },
  { id: 'monthly_income', label: '02. Monthly Income Report', group: 'Income' },
  { id: 'expense_report', label: '03. Expense Report', group: 'Expenses' },
  { id: 'category_expense', label: '04. Category-wise Expense', group: 'Expenses' },
  { id: 'pharmacy_sales', label: '05. Pharmacy Sales Report', group: 'Revenue' },
  { id: 'consultation_income', label: '06. Consultation Income', group: 'Revenue' },
  { id: 'payment_method', label: '07. Payment Method Report', group: 'Treasury' },
  { id: 'supplier_payable', label: '08. Supplier Payable', group: 'Balances' },
  { id: 'patient_outstanding', label: '09. Patient Outstanding', group: 'Balances' },
  { id: 'cash_flow', label: '10. Cash Flow Summary', group: 'Management' },
  { id: 'profit_loss', label: '11. Profit & Loss Summary', group: 'Management' },
];

export const FinancialReportsSection: React.FC = () => {
  const {
    invoices,
    payments,
    refunds,
    expenses,
    salaryPayments,
    supplierPayments,
    suppliers,
    purchaseInvoices,
  } = useData();
  const { currentUser } = useAuth();

  const canAccessPayroll =
    currentUser?.role === 'Admin' || currentUser?.role === 'Accountant';
  const visibleSalaries = canAccessPayroll ? salaryPayments : [];

  const [selectedReportId, setSelectedReportId] = useState<ReportId>('daily_income');
  const [startDate, setStartDate] = useState('2026-03-01');
  const [endDate, setEndDate] = useState(CLINIC_TODAY);
  const [isPrintOpen, setIsPrintOpen] = useState(false);

  const reportData: PrintableReportData = useMemo(() => {
    const sDate = startDate || undefined;
    const eDate = endDate || undefined;
    const dateRangeLabel = `${startDate || 'Beginning'} to ${endDate || 'Current'}`;

    const inc = computeIncomeSummary(invoices, payments, refunds, sDate, eDate);
    const expSum = computeExpenseSummary(
      expenses,
      visibleSalaries,
      supplierPayments,
      sDate,
      eDate
    );

    switch (selectedReportId) {
      case 'daily_income': {
        const byDate = new Map<
          string,
          { count: number; grossPaise: number; refundPaise: number; netPaise: number }
        >();
        for (const r of inc.rows) {
          const entry = byDate.get(r.date) || {
            count: 0,
            grossPaise: 0,
            refundPaise: 0,
            netPaise: 0,
          };
          entry.count += 1;
          entry.grossPaise += r.receivedPaise;
          entry.refundPaise += r.refundedPaise;
          entry.netPaise += r.netPaise;
          byDate.set(r.date, entry);
        }
        const sortedDates = Array.from(byDate.entries()).sort((a, b) => b[0].localeCompare(a[0]));
        return {
          id: 'daily_income',
          title: 'Daily Income Summary Report',
          subtitle: 'Aggregates actual received payments per date less approved refunds.',
          dateRangeLabel,
          headers: ['Date', 'Receipts Count', 'Gross Collected', 'Approved Refunds', 'Net Income'],
          rows: sortedDates.map(([date, v]) => [
            date,
            String(v.count),
            formatPaiseINR(v.grossPaise),
            formatPaiseINR(v.refundPaise),
            formatPaiseINR(v.netPaise),
          ]),
          summaryPairs: [
            { label: 'Gross Collected', value: formatPaiseINR(inc.breakdown.grossCollectedPaise) },
            { label: 'Approved Refunds', value: formatPaiseINR(inc.breakdown.approvedRefundsPaise) },
            { label: 'Net Received', value: formatPaiseINR(inc.breakdown.netCollectedPaise) },
            { label: 'Receivables Pending', value: formatPaiseINR(inc.breakdown.patientOutstandingPaise) },
          ],
        };
      }

      case 'monthly_income': {
        const byMonth = new Map<
          string,
          { count: number; grossPaise: number; refundPaise: number; netPaise: number }
        >();
        for (const r of inc.rows) {
          const month = r.date.slice(0, 7);
          const entry = byMonth.get(month) || {
            count: 0,
            grossPaise: 0,
            refundPaise: 0,
            netPaise: 0,
          };
          entry.count += 1;
          entry.grossPaise += r.receivedPaise;
          entry.refundPaise += r.refundedPaise;
          entry.netPaise += r.netPaise;
          byMonth.set(month, entry);
        }
        return {
          id: 'monthly_income',
          title: 'Monthly Income Summary Report',
          subtitle: 'Monthly aggregation of cash-collected clinical & pharmacy revenue.',
          dateRangeLabel,
          headers: ['Month (YYYY-MM)', 'Receipts', 'Gross Collected', 'Approved Refunds', 'Net Income'],
          rows: Array.from(byMonth.entries()).map(([m, v]) => [
            m,
            String(v.count),
            formatPaiseINR(v.grossPaise),
            formatPaiseINR(v.refundPaise),
            formatPaiseINR(v.netPaise),
          ]),
          summaryPairs: [
            { label: 'Consultation Share', value: formatPaiseINR(inc.breakdown.consultationPaise) },
            { label: 'Pharmacy Share', value: formatPaiseINR(inc.breakdown.pharmacyPaise) },
            { label: 'Procedures & Other', value: formatPaiseINR(inc.breakdown.proceduresPaise + inc.breakdown.diagnosticsPaise + inc.breakdown.otherIncomePaise) },
            { label: 'Monthly Net Income', value: formatPaiseINR(inc.breakdown.netCollectedPaise) },
          ],
        };
      }

      case 'expense_report': {
        const approvedList = expenses.filter(
          (e) => (e.status || 'Approved') === 'Approved' && isDateInRange(e.date, sDate, eDate)
        );
        return {
          id: 'expense_report',
          title: 'Approved Operating Expense Report',
          subtitle: 'Excludes Draft, Pending Approval, Rejected, and Cancelled expense entries.',
          dateRangeLabel,
          headers: ['Expense ID', 'Date', 'Title', 'Category', 'Vendor / Payee', 'Mode', 'Amount'],
          rows: approvedList.map((e) => [
            e.expenseId || e.id,
            e.date,
            e.title,
            normalizeExpenseCategory(e.category),
            e.vendorPayee || '—',
            e.paymentMode,
            formatPaiseINR(toPaise(e.amount)),
          ]),
          summaryPairs: [
            { label: 'Approved Entries', value: String(approvedList.length) },
            { label: 'Approved OPEX', value: formatPaiseINR(expSum.approvedOpexPaise) },
            { label: 'Pending Review', value: formatPaiseINR(expSum.pendingOpexPaise) },
            { label: 'Supplier Payments', value: formatPaiseINR(expSum.supplierPaymentsPaise) },
          ],
        };
      }

      case 'category_expense': {
        const categories = EXPENSE_CATEGORIES_12;
        const totalCatPaise = Object.values(expSum.categoryBreakdownPaise).reduce((a, b) => a + b, 0);
        return {
          id: 'category_expense',
          title: 'Category-Wise Operating Expense Report',
          subtitle: canAccessPayroll
            ? 'Covers all 12 standard clinic expense categories including restricted Staff Salary payroll.'
            : 'Covers standard clinic operating expense categories (Staff Salary restricted to Admin/Accountant).',
          dateRangeLabel,
          headers: ['Expense Category', 'Share of Total', 'Approved Total'],
          rows: categories.map((cat) => {
            const val = expSum.categoryBreakdownPaise[cat] || 0;
            const pct = totalCatPaise > 0 ? ((val / totalCatPaise) * 100).toFixed(1) : '0.0';
            const displayVal =
              cat === 'Staff Salary' && !canAccessPayroll
                ? 'Restricted (Admin/Accountant)'
                : formatPaiseINR(val);
            return [cat, `${pct}%`, displayVal];
          }),
          summaryPairs: [
            { label: 'Approved OPEX', value: formatPaiseINR(expSum.approvedOpexPaise) },
            {
              label: 'Paid Staff Payroll',
              value: canAccessPayroll ? formatPaiseINR(expSum.paidSalaryPaise) : 'Restricted',
            },
            {
              label: 'Total Operating Cost',
              value: formatPaiseINR(expSum.totalOperatingExpensePaise),
            },
            { label: 'Active Categories', value: String(Object.keys(expSum.categoryBreakdownPaise).length) },
          ],
        };
      }

      case 'pharmacy_sales': {
        const pharmRows = inc.rows.filter(
          (r) => r.categoryLabel.includes('Medicine') || r.categoryLabel.includes('Pharmacy')
        );
        return {
          id: 'pharmacy_sales',
          title: 'Pharmacy Dispense & POS Sales Report',
          subtitle: 'Lists collected pharmacy medicine sales & combined invoices with medicine line items.',
          dateRangeLabel,
          headers: ['Receipt ID', 'Date', 'Invoice #', 'Patient', 'Mode', 'Receipt Net'],
          rows: pharmRows.map((r) => [
            r.paymentId,
            r.date,
            r.invoiceNumber,
            r.patientName,
            r.paymentMode,
            formatPaiseINR(r.netPaise),
          ]),
          summaryPairs: [
            { label: 'Net Pharmacy Revenue', value: formatPaiseINR(inc.breakdown.pharmacyPaise) },
            { label: 'Pharmacy Receipts', value: String(pharmRows.length) },
            { label: 'Approved Refunds', value: formatPaiseINR(inc.breakdown.approvedRefundsPaise) },
            { label: 'Cash/UPI/Card Mix', value: 'Cash + Digital' },
          ],
        };
      }

      case 'consultation_income': {
        const consultInvoices = invoices.filter(
          (i) =>
            (i.type === 'consultation_only' || i.type === 'both' || i.consultationFee > 0) &&
            isDateInRange(i.date, sDate, eDate)
        );
        return {
          id: 'consultation_income',
          title: 'Doctor OPD Consultation Income Report',
          subtitle: 'OPD doctor consultation fees collected across standalone & combined bills.',
          dateRangeLabel,
          headers: ['Invoice #', 'Date', 'Doctor', 'Patient', 'Status', 'Consultation Fee', 'Collected'],
          rows: consultInvoices.map((inv) => {
            const paidPaise = getInvoicePaidPaise(inv, payments);
            return [
              inv.invoiceNumber,
              inv.date,
              inv.doctorName || 'OPD Doctor',
              inv.patientName,
              inv.paymentStatus,
              formatPaiseINR(toPaise(inv.consultationFee)),
              formatPaiseINR(Math.min(paidPaise, toPaise(inv.consultationFee))),
            ];
          }),
          summaryPairs: [
            { label: 'Consultation Income (Net)', value: formatPaiseINR(inc.breakdown.consultationPaise) },
            { label: 'OPD Invoices', value: String(consultInvoices.length) },
            { label: 'Pending Unpaid Fees', value: formatPaiseINR(inc.breakdown.patientOutstandingPaise) },
            { label: 'Period', value: dateRangeLabel },
          ],
        };
      }

      case 'payment_method': {
        const modes = ['Cash', 'UPI', 'Card', 'Bank Transfer'];
        const refundsByMode: Record<string, number> = {};
        for (const rf of refunds) {
          if (rf.status === 'Approved' && isDateInRange(rf.date, sDate, eDate)) {
            refundsByMode[rf.refundMode] = (refundsByMode[rf.refundMode] || 0) + toPaise(rf.amount);
          }
        }
        return {
          id: 'payment_method',
          title: 'Payment Method Collection Report',
          subtitle: 'Reconciles collections and approved refunds across Cash, UPI, Card, and Bank Transfer.',
          dateRangeLabel,
          headers: ['Payment Method', 'Gross Collections', 'Approved Refunds', 'Net Collection'],
          rows: modes.map((mode) => {
            const gross = inc.paymentMethodBreakdownPaise[mode] || 0;
            const ref = refundsByMode[mode] || 0;
            return [mode, formatPaiseINR(gross), formatPaiseINR(ref), formatPaiseINR(gross - ref)];
          }),
          summaryPairs: [
            { label: 'Cash Net', value: formatPaiseINR((inc.paymentMethodBreakdownPaise['Cash'] || 0) - (refundsByMode['Cash'] || 0)) },
            { label: 'UPI Net', value: formatPaiseINR((inc.paymentMethodBreakdownPaise['UPI'] || 0) - (refundsByMode['UPI'] || 0)) },
            { label: 'Card Net', value: formatPaiseINR((inc.paymentMethodBreakdownPaise['Card'] || 0) - (refundsByMode['Card'] || 0)) },
            { label: 'Bank Transfer Net', value: formatPaiseINR((inc.paymentMethodBreakdownPaise['Bank Transfer'] || 0) - (refundsByMode['Bank Transfer'] || 0)) },
          ],
        };
      }

      case 'supplier_payable': {
        const totalDuePaise = computeSupplierPayablesPaise(suppliers, purchaseInvoices);
        return {
          id: 'supplier_payable',
          title: 'Supplier Payable & Credit Summary',
          subtitle: 'Outstanding distributor balances and vendor credit terms.',
          dateRangeLabel: `As of ${endDate || CLINIC_TODAY}`,
          headers: ['Supplier ID', 'Vendor Name', 'Contact & Phone', 'Credit Terms', 'Opening Bal', 'Balance Due'],
          rows: suppliers.map((s) => [
            s.supplierId,
            s.name,
            `${s.contactPerson} · ${s.phone}`,
            `${s.creditDays} Days`,
            formatPaiseINR(toPaise(s.openingBalance)),
            formatPaiseINR(toPaise(s.balanceDue)),
          ]),
          summaryPairs: [
            { label: 'Active Suppliers', value: String(suppliers.filter((s) => s.status === 'Active').length) },
            { label: 'Total Payables Due', value: formatPaiseINR(totalDuePaise) },
            { label: 'Payments Disbursed', value: formatPaiseINR(expSum.supplierPaymentsPaise) },
            { label: 'Open Purchase Invoices', value: String(purchaseInvoices.length) },
          ],
        };
      }

      case 'patient_outstanding': {
        const dueInvoices = invoices.filter((inv) => {
          const billed = toPaise(inv.grandTotal);
          const paid = getInvoicePaidPaise(inv, payments);
          return billed - paid > 0;
        });
        const totalDue = dueInvoices.reduce(
          (acc, inv) => acc + Math.max(0, toPaise(inv.grandTotal) - getInvoicePaidPaise(inv, payments)),
          0
        );
        return {
          id: 'patient_outstanding',
          title: 'Patient Outstanding Receivables Report',
          subtitle: 'All Pending and Partially Paid invoices excluded from cash collected until received.',
          dateRangeLabel: `As of ${endDate || CLINIC_TODAY}`,
          headers: ['Invoice #', 'Date', 'Patient', 'Status', 'Grand Total', 'Paid', 'Balance Due'],
          rows: dueInvoices.map((inv) => {
            const billed = toPaise(inv.grandTotal);
            const paid = getInvoicePaidPaise(inv, payments);
            return [
              inv.invoiceNumber,
              inv.date,
              `${inv.patientName} (${inv.patientPhone})`,
              inv.paymentStatus,
              formatPaiseINR(billed),
              formatPaiseINR(paid),
              formatPaiseINR(Math.max(0, billed - paid)),
            ];
          }),
          summaryPairs: [
            { label: 'Open Invoices', value: String(dueInvoices.length) },
            { label: 'Total Receivables Due', value: formatPaiseINR(totalDue) },
            { label: 'Pending Count', value: String(dueInvoices.filter((i) => i.paymentStatus === 'Pending').length) },
            { label: 'Partial Count', value: String(dueInvoices.filter((i) => i.paymentStatus === 'Partial').length) },
          ],
        };
      }

      case 'cash_flow': {
        const inflows = inc.breakdown.grossCollectedPaise;
        const refundsOut = inc.breakdown.approvedRefundsPaise;
        const opexOut = expSum.approvedOpexPaise;
        const supplierOut = expSum.supplierPaymentsPaise;
        const payrollOut = canAccessPayroll ? expSum.paidSalaryPaise : 0;
        const netCashFlow = inflows - refundsOut - opexOut - supplierOut - payrollOut;
        return {
          id: 'cash_flow',
          title: 'Clinic Cash Flow Statement (Management View)',
          subtitle: 'Tracks actual cash inflows and cash disbursements without duplicating inventory purchase invoices.',
          dateRangeLabel,
          headers: ['Cash Flow Line Item', 'Flow Direction', 'Amount'],
          rows: [
            ['Patient Collections (Cash, UPI, Card, NEFT)', 'Operating Inflow', formatPaiseINR(inflows)],
            ['Approved Patient Refunds / Credit Notes', 'Outflow Deduction', `-${formatPaiseINR(refundsOut)}`],
            ['Approved Operating Expenses (Utilities, Supplies, Maint.)', 'Operating Outflow', `-${formatPaiseINR(opexOut)}`],
            ['Supplier Cash Payments (AP Settlements)', 'Procurement Outflow', `-${formatPaiseINR(supplierOut)}`],
            [
              canAccessPayroll
                ? 'Staff Salary & Payroll Disbursements'
                : 'Staff Salary & Payroll (Restricted to Admin/Accountant)',
              'Payroll Outflow',
              canAccessPayroll ? `-${formatPaiseINR(payrollOut)}` : 'Restricted',
            ],
            ['Net Period Cash Movement', netCashFlow >= 0 ? 'Net Surplus' : 'Net Deficit', formatPaiseINR(netCashFlow)],
          ],
          summaryPairs: [
            { label: 'Gross Cash In', value: formatPaiseINR(inflows) },
            { label: 'Total Cash Out', value: formatPaiseINR(refundsOut + opexOut + supplierOut + payrollOut) },
            { label: 'Net Cash Position', value: formatPaiseINR(netCashFlow) },
            { label: 'Period', value: dateRangeLabel },
          ],
        };
      }

      case 'profit_loss': {
        const netIncome = inc.breakdown.netCollectedPaise;
        const approvedOpex = expSum.approvedOpexPaise;
        const payrollCost = canAccessPayroll ? expSum.paidSalaryPaise : 0;
        const totalOperatingCost = approvedOpex + payrollCost;
        const netOperatingSurplus = netIncome - totalOperatingCost;
        return {
          id: 'profit_loss',
          title: 'Profit & Loss Management Summary',
          subtitle:
            'Net Collected Clinic Income minus Approved Operating Expenses & Payroll (excludes supplier stock purchase cash double-count).',
          dateRangeLabel,
          headers: ['Management P&L Component', 'Notes', 'Amount'],
          rows: [
            ['Doctor Consultation Income (Net)', 'OPD fee share of collected receipts', formatPaiseINR(inc.breakdown.consultationPaise)],
            ['Pharmacy Dispense Revenue (Net)', 'Medicine sales less approved refunds', formatPaiseINR(inc.breakdown.pharmacyPaise)],
            [
              'Procedures, Diagnostics & Other Income',
              'ECG, lab handling & clinic services',
              formatPaiseINR(
                inc.breakdown.proceduresPaise +
                  inc.breakdown.diagnosticsPaise +
                  inc.breakdown.otherIncomePaise
              ),
            ],
            ['Total Net Clinic Income', 'Excludes Pending unpaid invoices', formatPaiseINR(netIncome)],
            ['Less: Approved Operating Expenses', 'Verified overhead & consumables', `-${formatPaiseINR(approvedOpex)}`],
            [
              canAccessPayroll ? 'Less: Paid Staff Payroll' : 'Less: Staff Payroll (Restricted)',
              canAccessPayroll ? 'Admin/Accountant confidential payroll' : 'Hidden for current role',
              canAccessPayroll ? `-${formatPaiseINR(payrollCost)}` : 'Restricted',
            ],
            ['Net Operating Surplus / (Deficit)', 'Internal management summary only', formatPaiseINR(netOperatingSurplus)],
          ],
          summaryPairs: [
            { label: 'Net Clinic Income', value: formatPaiseINR(netIncome) },
            { label: 'Approved OPEX + Payroll', value: formatPaiseINR(totalOperatingCost) },
            { label: 'Net Operating Surplus', value: formatPaiseINR(netOperatingSurplus) },
            { label: 'Receivables Pending', value: formatPaiseINR(inc.breakdown.patientOutstandingPaise) },
          ],
        };
      }
    }
  }, [
    selectedReportId,
    startDate,
    endDate,
    invoices,
    payments,
    refunds,
    expenses,
    visibleSalaries,
    supplierPayments,
    suppliers,
    purchaseInvoices,
    canAccessPayroll,
  ]);

  const handleExportReportCSV = () => {
    const noticeRow = [
      '"Management Summary — Not an Audited Statutory Financial Statement"',
      `"Period: ${reportData.dateRangeLabel}"`,
    ];
    const csv =
      'data:text/csv;charset=utf-8,' +
      [
        noticeRow.join(','),
        reportData.headers.map((h) => `"${h}"`).join(','),
        ...reportData.rows.map((r) =>
          r.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')
        ),
      ].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csv));
    link.setAttribute('download', `SmartCare_${reportData.id}_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-5">
      {/* Explicit Statutory Disclaimer */}
      <div className="p-3.5 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <strong>Management Summary — Not an Audited Statutory Financial Statement.</strong>{' '}
          Figures are derived strictly from recorded clinic invoices, cash/digital receipts,
          approved credit notes, and approved operating expenses for internal clinic decision support.
        </div>
      </div>

      {/* 11-Report Selector Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
        {REPORT_CATALOG.map((rep) => (
          <button
            key={rep.id}
            type="button"
            onClick={() => setSelectedReportId(rep.id)}
            className={`px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
              selectedReportId === rep.id
                ? 'bg-slate-900 dark:bg-teal-600 text-white border-slate-900 dark:border-teal-600'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-teal-500'
            }`}
          >
            <div className="text-xs font-semibold truncate">{rep.label}</div>
            <div
              className={`text-[10px] mt-0.5 ${
                selectedReportId === rep.id ? 'text-slate-300 dark:text-teal-100' : 'text-slate-400'
              }`}
            >
              {rep.group}
            </div>
          </button>
        ))}
      </div>

      {/* Active Report Controls & Preview */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <FileText className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {reportData.title}
              </h3>
              <p className="text-[11px] text-slate-500">{reportData.subtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label="Report start date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              aria-label="Report end date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5"
            />

            <button
              type="button"
              onClick={handleExportReportCSV}
              className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => setIsPrintOpen(true)}
              className="px-3.5 py-1.5 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print PDF</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-slate-50/70 dark:bg-slate-800/30 border-b border-slate-200 dark:border-slate-800">
          {reportData.summaryPairs.map((pair) => (
            <div key={pair.label}>
              <div className="text-[11px] text-slate-500">{pair.label}</div>
              <div className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                {pair.value}
              </div>
            </div>
          ))}
        </div>

        {/* Preview Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                {reportData.headers.map((h) => (
                  <th key={h} className="py-3 px-4 whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {reportData.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={reportData.headers.length}
                    className="py-8 text-center text-slate-500"
                  >
                    No entries found for the selected report &amp; date window.
                  </td>
                </tr>
              ) : (
                reportData.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className={`py-3 px-4 ${
                          cell.startsWith('₹') || cell.startsWith('-₹')
                            ? 'font-mono tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Printable PDF Modal */}
      <PrintableFinancialReportModal
        report={reportData}
        isOpen={isPrintOpen}
        onClose={() => setIsPrintOpen(false)}
        onExportCSV={handleExportReportCSV}
      />
    </div>
  );
};
