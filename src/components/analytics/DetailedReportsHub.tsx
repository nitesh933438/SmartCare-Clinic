import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Download,
  Printer,
  Search,
  Filter,
  Lock,
  Info,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  BarChart3,
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
} from 'lucide-react';
import { useData } from '../../context/DataContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { BiReportId, DatePresetId } from '../../types/clinic';
import {
  AnalyticsFilters,
  REPORT_CATALOG_16,
  buildDetailedReport,
  canRoleAccessReport,
  canRoleExportReport,
  computeAnalyticsCharts,
  getPermittedReportsForRole,
  resolveDateRange,
} from '../../lib/analyticsEngine';
import { buildReportCsvContent, triggerCsvDownload } from '../../lib/reportExporter';
import { BarTrendChart, BreakdownBarsCard, SvgLineTrendChart } from './BiCharts';
import { ReportPrintModal } from './ReportPrintModal';

type HubMode = 'reports' | 'charts';

export const DetailedReportsHub: React.FC = () => {
  const { currentUser } = useAuth();
  const { t } = useLanguage();
  const {
    patients,
    appointments,
    consultations,
    medicines,
    invoices,
    payments,
    refunds,
    purchases,
    purchaseReceipts,
    purchaseInvoices,
    suppliers,
    supplierPayments,
    expenses,
    salaryPayments,
    doctors,
    departments,
    rolePermissions,
    clinicSettings,
    userPreferences,
    isSyncing,
    getClinicToday,
    formatDateTime,
    syncBoundedAnalyticsWindow,
    recordReportExportAudit,
    logAccessDenied,
  } = useData();

  const role = currentUser?.role;
  const todayStr = getClinicToday();
  const canViewPayroll = role === 'Admin' || role === 'Accountant';

  const permittedReports = useMemo(
    () => getPermittedReportsForRole(role, rolePermissions),
    [role, rolePermissions]
  );

  const [hubMode, setHubMode] = useState<HubMode>('reports');
  const [selectedReportId, setSelectedReportId] = useState<BiReportId>(
    () => permittedReports[0]?.id || 'appointment'
  );

  // Filters
  const [preset, setPreset] = useState<DatePresetId>('this_month');
  const [customStart, setCustomStart] = useState('2026-03-01');
  const [customEnd, setCustomEnd] = useState(todayStr);
  const [doctor, setDoctor] = useState(
    role === 'Doctor' && currentUser?.name ? currentUser.name : 'all'
  );
  const [department, setDepartment] = useState('all');
  const [medicine, setMedicine] = useState('all');
  const [supplier, setSupplier] = useState('all');
  const [paymentMethod, setPaymentMethod] = useState('all');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');

  // Table pagination & feedback
  const pageSize = userPreferences.tablePageSize || 15;
  const [page, setPage] = useState(1);
  const [printOpen, setPrintOpen] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const lastDeniedRef = useRef<string>('');

  // Keep selectedReportId valid when role switches
  useEffect(() => {
    if (permittedReports.length > 0 && !canRoleAccessReport(role, selectedReportId, rolePermissions)) {
      setSelectedReportId(permittedReports[0].id);
    }
  }, [role, rolePermissions, permittedReports, selectedReportId]);

  useEffect(() => {
    setPage(1);
  }, [
    selectedReportId,
    preset,
    customStart,
    customEnd,
    doctor,
    department,
    medicine,
    supplier,
    paymentMethod,
    status,
    search,
  ]);

  const resolvedRange = useMemo(
    () => resolveDateRange(preset, todayStr, customStart, customEnd),
    [preset, todayStr, customStart, customEnd]
  );

  const filters: AnalyticsFilters = useMemo(
    () => ({
      preset,
      startDate: resolvedRange.startDate,
      endDate: resolvedRange.endDate,
      doctor,
      department,
      medicine,
      supplier,
      paymentMethod,
      status,
      search,
    }),
    [
      preset,
      resolvedRange,
      doctor,
      department,
      medicine,
      supplier,
      paymentMethod,
      status,
      search,
    ]
  );

  const dataset = useMemo(
    () => ({
      patients,
      appointments,
      consultations,
      medicines,
      invoices,
      payments,
      refunds,
      purchases,
      purchaseReceipts,
      purchaseInvoices,
      suppliers,
      supplierPayments,
      expenses,
      salaryPayments: canViewPayroll ? salaryPayments : [],
      doctors,
    }),
    [
      patients,
      appointments,
      consultations,
      medicines,
      invoices,
      payments,
      refunds,
      purchases,
      purchaseReceipts,
      purchaseInvoices,
      suppliers,
      supplierPayments,
      expenses,
      salaryPayments,
      canViewPayroll,
      doctors,
    ]
  );

  const builtReport = useMemo(
    () =>
      buildDetailedReport({
        reportId: selectedReportId,
        role,
        rolePermissions,
        filters,
        dateRangeLabel: resolvedRange.label,
        todayStr,
        data: dataset,
      }),
    [selectedReportId, role, rolePermissions, filters, resolvedRange.label, todayStr, dataset]
  );

  const charts = useMemo(
    () =>
      computeAnalyticsCharts({
        filters,
        data: dataset,
        todayStr,
        canViewPayroll,
      }),
    [filters, dataset, todayStr, canViewPayroll]
  );

  // Audit log when a user selects an unauthorized report
  useEffect(() => {
    if (builtReport.accessDenied) {
      const key = `${role || 'none'}:${selectedReportId}`;
      if (lastDeniedRef.current !== key) {
        lastDeniedRef.current = key;
        logAccessDenied(
          'reports',
          'view',
          selectedReportId,
          builtReport.deniedReason || 'Unauthorized BI report access attempt'
        ).catch(() => {});
      }
    }
  }, [builtReport.accessDenied, builtReport.deniedReason, role, selectedReportId, logAccessDenied]);

  const doctorOptions = useMemo(() => {
    const names = new Set<string>();
    doctors.forEach((d) => names.add(d.name));
    appointments.forEach((a) => {
      if (a.doctorName) names.add(a.doctorName);
    });
    consultations.forEach((c) => {
      if (c.doctorName) names.add(c.doctorName);
    });
    return Array.from(names).sort();
  }, [doctors, appointments, consultations]);

  const departmentOptions = useMemo(() => {
    const names = new Set<string>();
    departments.forEach((d) => names.add(d.name));
    appointments.forEach((a) => {
      if (a.department) names.add(a.department);
    });
    return Array.from(names).sort();
  }, [departments, appointments]);

  const canExportSelected = canRoleExportReport(role, selectedReportId, rolePermissions);

  const totalPages = Math.max(1, Math.ceil(builtReport.rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(() => {
    const startIdx = (safePage - 1) * pageSize;
    return builtReport.rows.slice(startIdx, startIdx + pageSize);
  }, [builtReport.rows, safePage, pageSize]);

  const showToast = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4500);
  };

  const handleApplyPreset = (nextPreset: DatePresetId) => {
    setPreset(nextPreset);
    const r = resolveDateRange(nextPreset, todayStr, customStart, customEnd);
    syncBoundedAnalyticsWindow(r.startDate, r.endDate).catch(() => {});
  };

  const jumpToRecordedDates = () => {
    const allDates = [
      ...appointments.map((a) => a.date),
      ...invoices.map((i) => i.date),
      ...expenses.map((e) => e.date),
      ...purchases.map((p) => p.date),
    ]
      .filter(Boolean)
      .sort();
    if (allDates.length > 0) {
      const s = allDates[0].slice(0, 10);
      const e = allDates[allDates.length - 1].slice(0, 10);
      setCustomStart(s);
      setCustomEnd(e);
      setPreset('custom');
      syncBoundedAnalyticsWindow(s, e).catch(() => {});
    }
  };

  const handleResetFilters = () => {
    setPreset('this_month');
    setDoctor(role === 'Doctor' && currentUser?.name ? currentUser.name : 'all');
    setDepartment('all');
    setMedicine('all');
    setSupplier('all');
    setPaymentMethod('all');
    setStatus('all');
    setSearch('');
  };

  const handleExportCsv = async () => {
    if (builtReport.accessDenied) {
      showToast('error', builtReport.deniedReason || 'Access denied for this report.');
      return;
    }
    try {
      await recordReportExportAudit({
        reportId: builtReport.id,
        reportTitle: builtReport.title,
        format: 'CSV',
        dateRangeLabel: builtReport.dateRangeLabel,
        rowCount: builtReport.rows.length,
      });

      const csv = buildReportCsvContent({
        clinicName: clinicSettings.clinicName || 'SmartCare Clinic',
        reportId: builtReport.id,
        reportTitle: builtReport.title,
        dateRangeLabel: builtReport.dateRangeLabel,
        generatedAt: formatDateTime(new Date().toISOString()),
        generatedBy: `${currentUser?.name || 'Staff'} (${role || 'Staff'})`,
        headers: builtReport.headers,
        rows: builtReport.rows,
      });
      triggerCsvDownload(
        `SmartCare_${builtReport.id}_${resolvedRange.startDate}_to_${resolvedRange.endDate}.csv`,
        csv
      );
      showToast(
        'success',
        `${builtReport.title} exported as CSV (${builtReport.rows.length} rows) & logged in Audit Trail.`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Report export denied by role permissions.');
    }
  };

  const handleOpenPrintPreview = () => {
    if (builtReport.accessDenied) {
      showToast('error', builtReport.deniedReason || 'Access denied for this report.');
      return;
    }
    setPrintOpen(true);
  };

  const handlePrintFromModal = async () => {
    try {
      await recordReportExportAudit({
        reportId: builtReport.id,
        reportTitle: builtReport.title,
        format: 'PDF_PRINT',
        dateRangeLabel: builtReport.dateRangeLabel,
        rowCount: builtReport.rows.length,
      });
      window.print();
    } catch (err: any) {
      showToast('error', err?.message || 'Print/PDF export denied by role permissions.');
    }
  };

  const hasZeroRowsInNonSnapshotReport =
    !builtReport.accessDenied &&
    builtReport.rows.length === 0 &&
    selectedReportId !== 'medicine_stock' &&
    selectedReportId !== 'expiry' &&
    selectedReportId !== 'supplier' &&
    (appointments.length > 0 || invoices.length > 0);

  const groupedReports = useMemo(() => {
    const groups: Array<{
      name: 'Clinical & OPD' | 'Pharmacy & Procurement' | 'Billing & Treasury' | 'Management';
      items: typeof REPORT_CATALOG_16;
    }> = [
      { name: 'Clinical & OPD', items: [] },
      { name: 'Pharmacy & Procurement', items: [] },
      { name: 'Billing & Treasury', items: [] },
      { name: 'Management', items: [] },
    ];
    for (const item of REPORT_CATALOG_16) {
      groups.find((g) => g.name === item.group)?.items.push(item);
    }
    return groups;
  }, []);

  const showDoctorChart = role === 'Admin' || role === 'Doctor' || role === 'Receptionist';
  const showPharmacyChart = role === 'Admin' || role === 'Pharmacist';
  const showFinancialChart = role === 'Admin' || role === 'Accountant';
  const showPaymentMixChart = role === 'Admin' || role === 'Accountant' || role === 'Receptionist';

  return (
    <div className="space-y-5">
      {/* Feedback Toast */}
      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center gap-2 print:hidden ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Hub Mode Switcher + Global Period Presets */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4 print:hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setHubMode('reports')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                hubMode === 'reports'
                  ? 'bg-slate-900 dark:bg-teal-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{t.bi?.detailedReportsTab || '16 Detailed Reports'}</span>
            </button>
            <button
              type="button"
              onClick={() => setHubMode('charts')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                hubMode === 'charts'
                  ? 'bg-slate-900 dark:bg-teal-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{t.bi?.chartsTrendsTab || 'Charts & Visual Trends'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'today', label: t.bi?.presetToday || 'Today' },
                { id: 'yesterday', label: t.bi?.presetYesterday || 'Yesterday' },
                { id: 'last_7_days', label: t.bi?.presetLast7 || 'Last 7 days' },
                { id: 'last_30_days', label: t.bi?.presetLast30 || 'Last 30 days' },
                { id: 'this_month', label: t.bi?.presetThisMonth || 'This month' },
                { id: 'previous_month', label: t.bi?.presetPrevMonth || 'Previous month' },
                { id: 'custom', label: t.bi?.presetCustom || 'Custom range' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => handleApplyPreset(btn.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                  preset === btn.id
                    ? 'bg-teal-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {btn.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() =>
                syncBoundedAnalyticsWindow(resolvedRange.startDate, resolvedRange.endDate)
              }
              className="px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
              title="Query bounded date window from Firestore"
            >
              <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>
          </div>
        </div>

        {/* Custom Range & Dimension Filters */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
          {preset === 'custom' && (
            <div className="sm:col-span-2 flex items-center gap-2">
              <div className="flex-1">
                <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="w-full text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5"
                />
              </div>
              <div className="flex-1">
                <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
                  End Date
                </label>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="w-full text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
              Doctor
            </label>
            <select
              value={doctor}
              onChange={(e) => setDoctor(e.target.value)}
              className="w-full text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-200"
            >
              <option value="all">All Doctors</option>
              {doctorOptions.map((docName) => (
                <option key={docName} value={docName}>
                  {docName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
              Department
            </label>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-200"
            >
              <option value="all">All Departments</option>
              {departmentOptions.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
              Medicine
            </label>
            <select
              value={medicine}
              onChange={(e) => setMedicine(e.target.value)}
              className="w-full text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-200"
            >
              <option value="all">All Medicines</option>
              {medicines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
              Supplier
            </label>
            <select
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
              className="w-full text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-200"
            >
              <option value="all">All Suppliers</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
              Payment Mode
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="w-full text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-200"
            >
              <option value="all">All Modes</option>
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
              <option value="Card">Card</option>
              <option value="Bank Transfer">Bank Transfer</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
              Status Filter
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-200"
            >
              <option value="all">All Statuses</option>
              <option value="Paid">Paid</option>
              <option value="Partial">Partial</option>
              <option value="Pending">Pending</option>
              <option value="Completed">Completed</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Waiting">Waiting</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
              <option value="Received">Received</option>
              <option value="Low Stock">Low Stock</option>
              <option value="Expired">Expired</option>
              <option value="Critical">Critical (&lt;=30d)</option>
              <option value="Near Expiry">Near Expiry (&lt;=90d)</option>
              <option value="Active">Active</option>
            </select>
          </div>

          <div className={preset === 'custom' ? 'xl:col-span-7' : ''}>
            <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
              Search Keyword
            </label>
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="ID, batch, drug, ref..."
                  className="w-full text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg pl-8 pr-2.5 py-1.5"
                />
              </div>
              <button
                type="button"
                onClick={handleResetFilters}
                title="Reset all filters"
                className="p-1.5 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-teal-600" />
            <span>
              Active Window: <strong className="text-slate-700 dark:text-slate-200">{resolvedRange.label}</strong>
            </span>
          </span>
          <span>
            Role: <strong className="text-slate-700 dark:text-slate-200">{role}</strong> ·{' '}
            {permittedReports.length} of 16 reports accessible
          </span>
        </div>
      </div>

      {/* Empty-window jump helper */}
      {hasZeroRowsInNonSnapshotReport && hubMode === 'reports' && (
        <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200 print:hidden">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Zero matching records in <strong>{resolvedRange.label}</strong>. Sample clinic
              records exist in earlier dates.
            </span>
          </div>
          <button
            type="button"
            onClick={jumpToRecordedDates}
            className="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded-lg font-semibold text-xs whitespace-nowrap cursor-pointer self-start sm:self-auto"
          >
            View Recorded Dates
          </button>
        </div>
      )}

      {/* MODE 1: 16 DETAILED REPORTS */}
      {hubMode === 'reports' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Left Report Directory (16 Reports) */}
          <div className="xl:col-span-4 2xl:col-span-3 space-y-3 print:hidden">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-4">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-teal-600" />
                  <span>16 BI Reports Directory</span>
                </h2>
                <span className="text-[11px] font-mono text-slate-400">
                  {permittedReports.length}/16
                </span>
              </div>

              {groupedReports.map((grp) => (
                <div key={grp.name} className="space-y-1">
                  <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {grp.name}
                  </div>
                  <div className="space-y-1">
                    {grp.items.map((item) => {
                      const allowed = canRoleAccessReport(role, item.id, rolePermissions);
                      const isSelected = selectedReportId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedReportId(item.id)}
                          className={`w-full text-left px-2.5 py-2 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                            isSelected
                              ? 'bg-slate-900 dark:bg-teal-600 text-white font-semibold'
                              : allowed
                                ? 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                : 'text-slate-400 dark:text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`font-mono text-[10px] shrink-0 ${
                                isSelected ? 'text-teal-200' : 'text-slate-400'
                              }`}
                            >
                              {item.number}
                            </span>
                            <span className="truncate">{item.title}</span>
                          </div>
                          {!allowed && <Lock className="w-3 h-3 shrink-0 opacity-70" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Report Workspace */}
          <div className="xl:col-span-8 2xl:col-span-9 space-y-4">
            {builtReport.accessDenied ? (
              <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-xl p-8 text-center space-y-3">
                <div className="w-11 h-11 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
                  <Lock className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Report Access Restricted ({builtReport.title})
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                  {builtReport.deniedReason} Unauthorized report attempts are logged in the clinic
                  security audit trail.
                </p>
              </div>
            ) : (
              <>
                {/* Report Title + Export Toolbar */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">
                        {builtReport.title}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {builtReport.subtitle}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
                      <button
                        type="button"
                        onClick={handleExportCsv}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                          canExportSelected
                            ? 'bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                        }`}
                        title={
                          canExportSelected
                            ? 'Download UTF-8 CSV with clinic metadata & audit log'
                            : 'Export permission required (Admin or Accountant)'
                        }
                      >
                        {!canExportSelected && <Lock className="w-3 h-3" />}
                        <Download className="w-3.5 h-3.5" />
                        <span>{t.bi?.exportCsv || 'Export CSV'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleOpenPrintPreview}
                        className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>{t.bi?.printPdf || 'Print / Save PDF'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Calculation Rule Note */}
                  <div className="p-2.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 rounded-lg text-[11px] text-slate-600 dark:text-slate-300 flex items-start gap-2">
                    <Info className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-slate-800 dark:text-slate-100">
                        Calculation Rule:
                      </strong>{' '}
                      {builtReport.calculationFormula}
                    </span>
                  </div>
                </div>

                {/* Summary KPI Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {builtReport.summaryCards.map((card) => (
                    <div
                      key={card.label}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5"
                    >
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {card.label}
                      </div>
                      <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                        {card.value}
                      </div>
                      {card.hint && (
                        <div className="text-[10px] text-slate-400 mt-0.5">{card.hint}</div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Paginated Data Table */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  {isSyncing ? (
                    <div className="p-6 space-y-3">
                      {[1, 2, 3, 4].map((n) => (
                        <div
                          key={n}
                          className="h-7 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse"
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                            {builtReport.headers.map((h) => (
                              <th key={h} className="py-2.5 px-3 whitespace-nowrap">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {pagedRows.length === 0 ? (
                            <tr>
                              <td
                                colSpan={Math.max(1, builtReport.headers.length)}
                                className="py-10 text-center text-slate-400 dark:text-slate-500"
                              >
                                No verified records match the selected period and filters.
                              </td>
                            </tr>
                          ) : (
                            pagedRows.map((row, rIdx) => (
                              <tr
                                key={rIdx}
                                className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                              >
                                {row.map((cell, cIdx) => (
                                  <td
                                    key={cIdx}
                                    className={`py-2.5 px-3 text-slate-700 dark:text-slate-200 ${
                                      cell.startsWith('₹') || cell.startsWith('-₹')
                                        ? 'font-mono tabular-nums font-semibold whitespace-nowrap'
                                        : cIdx === 0
                                          ? 'font-mono text-slate-900 dark:text-white whitespace-nowrap'
                                          : ''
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
                  )}

                  {/* Pagination Footer */}
                  <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      Showing{' '}
                      <strong className="text-slate-700 dark:text-slate-200">
                        {builtReport.rows.length === 0 ? 0 : (safePage - 1) * pageSize + 1}
                      </strong>
                      –
                      <strong className="text-slate-700 dark:text-slate-200">
                        {Math.min(safePage * pageSize, builtReport.rows.length)}
                      </strong>{' '}
                      of{' '}
                      <strong className="text-slate-700 dark:text-slate-200">
                        {builtReport.rows.length}
                      </strong>{' '}
                      rows (page size: {pageSize})
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Prev</span>
                      </button>
                      <span className="px-2 font-mono text-[11px]">
                        Page {safePage} / {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        className="px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* MODE 2: DYNAMIC CHARTS & TRENDS */}
      {hubMode === 'charts' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {showDoctorChart && (
            <SvgLineTrendChart
              title="Patient Registration Trends"
              subtitle={`New patient registrations (${resolvedRange.label})`}
              data={charts.patientRegistrationTrend}
              strokeColor="#0D9488"
            />
          )}

          {showDoctorChart && (
            <BarTrendChart
              title="Appointment Trends"
              subtitle="Active bookings vs completed visits by date"
              data={charts.appointmentTrend}
              primaryLabel="Active Bookings"
              secondaryLabel="Completed"
              primaryColor="#0D9488"
              secondaryColor="#16A34A"
              isLoading={isSyncing}
            />
          )}

          {showDoctorChart && (
            <SvgLineTrendChart
              title="Consultation Trends"
              subtitle="OPD clinical consultations logged per day"
              data={charts.consultationTrend}
              strokeColor="#2563EB"
            />
          )}

          {showPharmacyChart && (
            <BarTrendChart
              title="Medicine Sales Trends"
              subtitle="Pharmacy medicine billed value from active invoices"
              data={charts.medicineSalesTrend}
              primaryLabel="Medicine Billed (₹)"
              primaryColor="#16A34A"
              valuePrefix="₹"
              isLoading={isSyncing}
            />
          )}

          {showFinancialChart && (
            <BarTrendChart
              title="Revenue & Collections Trends"
              subtitle="Actual payments collected vs active invoice billings"
              data={charts.revenueCollectionsTrend}
              primaryLabel="Collected (₹)"
              secondaryLabel="Billed (₹)"
              primaryColor="#0D9488"
              secondaryColor="#64748B"
              valuePrefix="₹"
              isLoading={isSyncing}
            />
          )}

          {showFinancialChart && (
            <SvgLineTrendChart
              title="Expense Trends"
              subtitle="Approved operating expenses & disbursed payroll"
              data={charts.expenseTrend}
              strokeColor="#DC2626"
              valuePrefix="₹"
            />
          )}

          {showPaymentMixChart && (
            <BreakdownBarsCard
              title="Payment Method Distribution"
              subtitle="Successful patient payment receipts by tender mode"
              items={charts.paymentMethodDistribution.map((p) => ({
                label: p.label,
                value: p.value,
                displayValue: p.formatted,
                color: p.color,
              }))}
            />
          )}

          {showPharmacyChart && (
            <BreakdownBarsCard
              title="Medicine Stock Status"
              subtitle="Live SKU health breakdown across inventory lots"
              items={charts.medicineStockStatus.map((s) => ({
                label: s.label,
                value: s.count,
                displayValue: `${s.count} SKUs`,
                color: s.color,
              }))}
            />
          )}

          {(showPharmacyChart || showFinancialChart) && (
            <BarTrendChart
              title="Purchase & Procurement Trends"
              subtitle="Active supplier purchase orders by date"
              data={charts.purchaseTrend}
              primaryLabel="PO Value (₹)"
              primaryColor="#D97706"
              valuePrefix="₹"
              isLoading={isSyncing}
            />
          )}
        </div>
      )}

      {/* Printable Preview Modal */}
      <ReportPrintModal
        report={builtReport}
        isOpen={printOpen}
        canExport={canExportSelected}
        onClose={() => setPrintOpen(false)}
        onExportCSV={handleExportCsv}
        onTriggerPrint={handlePrintFromModal}
      />
    </div>
  );
};
