import React, { Suspense, lazy, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { ModuleLoadingSkeleton } from '../components/pwa/ModuleLoadingSkeleton';

const FinancialDashboardSection = lazy(() =>
  import('../components/finance/FinancialDashboardSection').then((m) => ({
    default: m.FinancialDashboardSection,
  }))
);
const IncomeLedgerSection = lazy(() =>
  import('../components/finance/IncomeLedgerSection').then((m) => ({
    default: m.IncomeLedgerSection,
  }))
);
const ReconciliationSection = lazy(() =>
  import('../components/finance/ReconciliationSection').then((m) => ({
    default: m.ReconciliationSection,
  }))
);
const FinancialReportsSection = lazy(() =>
  import('../components/finance/FinancialReportsSection').then((m) => ({
    default: m.FinancialReportsSection,
  }))
);
const DetailedReportsHub = lazy(() =>
  import('../components/analytics/DetailedReportsHub').then((m) => ({
    default: m.DetailedReportsHub,
  }))
);
const BranchNetworkReportSection = lazy(() =>
  import('../components/analytics/BranchNetworkReportSection').then((m) => ({
    default: m.BranchNetworkReportSection,
  }))
);
import { maskPhoneNumber } from '../lib/analyticsEngine';
import { isCancelledInvoice, getInvoicePaidPaise, fromPaise, toPaise } from '../lib/financeMath';
import { buildReportCsvContent, triggerCsvDownload } from '../lib/reportExporter';
import {
  BarChart3,
  TrendingUp,
  Scale,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  PieChart,
  Lock,
  AlertTriangle,
  Building2,
} from 'lucide-react';

type ReportsHubTab = 'bi' | 'branches' | 'dashboard' | 'income' | 'reconciliation' | 'reports';

export const ReportsPage: React.FC = () => {
  const { t } = useLanguage();
  const { currentUser } = useAuth();
  const {
    invoices,
    payments,
    clinicSettings,
    canPerform,
    recordReportExportAudit,
    formatDateTime,
  } = useData();

  const role = currentUser?.role;
  const canViewFinanceTabs = role === 'Admin' || role === 'Accountant';
  const canExportReports = canPerform('reports', 'export');

  const [activeTab, setActiveTab] = useState<ReportsHubTab>('bi');
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const handleExportBillingCSV = async () => {
    setExportError(null);
    const activeInvoices = invoices.filter((inv) => !isCancelledInvoice(inv));

    const headers = [
      'Invoice Number',
      'Date',
      'Time',
      'Patient ID',
      'Masked Contact',
      'Transaction Type',
      'Subtotal',
      'Discount',
      'GST Tax',
      'Grand Total',
      'Paid Amount',
      'Refunded Amount',
      'Payment Mode',
      'Payment Status',
    ];

    const rows = activeInvoices.map((i) => [
      i.invoiceNumber,
      i.date,
      i.time,
      i.patientId,
      maskPhoneNumber(i.patientPhone),
      i.type,
      fromPaise(toPaise(i.subtotal)).toFixed(2),
      fromPaise(toPaise(i.discountAmount)).toFixed(2),
      fromPaise(toPaise(i.taxAmount)).toFixed(2),
      fromPaise(toPaise(i.grandTotal)).toFixed(2),
      fromPaise(getInvoicePaidPaise(i, payments)).toFixed(2),
      fromPaise(toPaise(i.refundedAmount ?? 0)).toFixed(2),
      i.paymentMode,
      i.paymentStatus,
    ]);

    try {
      await recordReportExportAudit({
        reportId: 'invoice',
        reportTitle: 'Billing Transactions Ledger',
        format: 'CSV',
        dateRangeLabel: 'All Recorded Active Invoices',
        rowCount: rows.length,
      });

      const csvContent = buildReportCsvContent({
        clinicName: clinicSettings.clinicName || 'SmartCare Clinic',
        reportId: 'invoice',
        reportTitle: 'Billing Transactions Ledger (Cancelled Excluded, Contacts Masked)',
        dateRangeLabel: 'All Recorded Active Invoices',
        generatedAt: formatDateTime(new Date().toISOString()),
        generatedBy: `${currentUser?.name || 'Staff'} (${role || 'Staff'})`,
        headers,
        rows,
      });

      triggerCsvDownload(`SmartCare_Billing_Ledger_${Date.now()}.csv`, csvContent);
      setDownloadSuccess(true);
      setTimeout(() => setDownloadSuccess(false), 3500);
    } catch (err: any) {
      setExportError(err?.message || 'Report export denied by role permissions.');
      setTimeout(() => setExportError(null), 4500);
    }
  };

  const tabs: Array<{ id: ReportsHubTab; label: string; Icon: React.FC<{ className?: string }> }> =
    canViewFinanceTabs
      ? [
          {
            id: 'bi',
            label: t.bi?.biHubTab || 'BI Reports (16) & Charts',
            Icon: PieChart,
          },
          { id: 'branches', label: 'Branch Network & Consolidated', Icon: Building2 },
          { id: 'dashboard', label: t.finance.financialDashboard, Icon: BarChart3 },
          { id: 'income', label: t.finance.incomeManagement, Icon: TrendingUp },
          { id: 'reconciliation', label: t.finance.paymentReconciliation, Icon: Scale },
          { id: 'reports', label: t.finance.financialReports, Icon: FileSpreadsheet },
        ]
      : [
          {
            id: 'bi',
            label: t.bi?.biHubTab || 'BI Reports & Visual Analytics',
            Icon: PieChart,
          },
          { id: 'branches', label: 'Branch Operational Metrics', Icon: Building2 },
        ];

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.bi?.reportsHubTitle || `${t.nav.reports} & Business Intelligence`}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.bi?.reportsHubSubtitle ||
              '16 Role-Authorized Clinic Reports, Interactive Trends, Financial Ledger & Print/CSV Exports'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportBillingCSV}
          className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 shadow-xs transition-colors cursor-pointer self-start sm:self-auto whitespace-nowrap shrink-0 ${
            canExportReports
              ? 'bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
          }`}
        >
          {!canExportReports && <Lock className="w-3.5 h-3.5" />}
          <Download className="w-4 h-4" />
          <span>{downloadSuccess ? 'Ledger Downloaded' : 'Export Billing Ledger (CSV)'}</span>
        </button>
      </div>

      {downloadSuccess && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2 print:hidden">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            Active billing transactions ledger exported as UTF-8 CSV (contacts masked) &amp; logged
            in Audit Trail.
          </span>
        </div>
      )}

      {exportError && (
        <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg text-xs text-rose-800 dark:text-rose-300 flex items-center gap-2 print:hidden">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{exportError}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto print:hidden">
        {tabs.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === id
                ? 'border-teal-600 text-teal-700 dark:text-teal-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <Suspense fallback={<ModuleLoadingSkeleton label="Loading analytics & financial reports..." />}>
        {activeTab === 'bi' && <DetailedReportsHub />}
        {activeTab === 'branches' && <BranchNetworkReportSection />}
        {canViewFinanceTabs && activeTab === 'dashboard' && <FinancialDashboardSection />}
        {canViewFinanceTabs && activeTab === 'income' && <IncomeLedgerSection />}
        {canViewFinanceTabs && activeTab === 'reconciliation' && <ReconciliationSection />}
        {canViewFinanceTabs && activeTab === 'reports' && <FinancialReportsSection />}
      </Suspense>
    </div>
  );
};
