import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Info,
  Landmark,
  Lock,
  Pill,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  Users,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import {
  BiActorContext,
  BiDataset,
  BiDomainId,
  BiQueryScope,
  BiTrendInterval,
} from '../types/clinic';
import {
  computeClinicalOpsBiAnalytics,
  computeExecutiveBiSummary,
  computeFinancialPerformanceBiAnalytics,
  computeHrWorkforceBiAnalytics,
  computeMultiBranchComparison,
  computePharmacyInventoryBiAnalytics,
  computeQualityExperienceBiAnalytics,
  buildControlledBiReport,
  exportControlledBiReportCsv,
  getAllowedBiDomains,
  normalizeBiDateRange,
  resolveAuthorizedBranchesForActor,
} from '../lib/businessIntelligence';
import { formatPaiseINR, fromPaise } from '../lib/financeMath';
import { triggerCsvDownload } from '../lib/reportExporter';
import { BarTrendChart, BreakdownBarsCard } from '../components/analytics/BiCharts';

export const BusinessIntelligencePage: React.FC = () => {
  const { currentUser } = useAuth();
  const { t } = useLanguage();
  const {
    branches,
    patients,
    appointments,
    consultations,
    invoices,
    payments,
    refunds,
    expenses,
    suppliers,
    purchases,
    purchaseReceipts,
    purchaseInvoices,
    supplierPayments,
    medicines,
    medicineBatches,
    dispensings,
    cashRegisterSessions,
    financialAdjustments,
    staff,
    attendanceRecords,
    leaveRequests,
    dutySchedules,
    payrollRuns,
    salaryPayments,
    workflowTasks,
    followUps,
    diagnosticOrders,
    diagnosticResults,
    diagnosticQcRecords,
    imagingOrders,
    imagingReports,
    patientFeedback,
    patientComplaints,
    qualityIndicators,
    qualityIndicatorResults,
    clinicalSafetyObservations,
    safetyInvestigations,
    emergencyIncidents,
    ipcIncidents,
    ipcHandHygieneObservations,
    ipcAudits,
    maintenanceRequests,
    workOrders,
    wasteCollections,
    wasteExceptions,
    consultationRooms,
    resourceBookings,
    visitClosures,
    rolePermissions,
    clinicSettings,
    userPreferences,
    isSyncing,
    getClinicToday,
    formatDateTime,
    syncBoundedAnalyticsWindow,
    recordReportExportAudit,
    canPerform,
  } = useData();

  const todayStr = getClinicToday();

  const actor: BiActorContext | null = useMemo(() => {
    if (!currentUser) return null;
    const staffMatch = staff.find(
      (s) =>
        (s.uid && s.uid === (currentUser.uid || currentUser.id)) ||
        s.email.toLowerCase() === currentUser.email.toLowerCase()
    );
    return {
      uid: currentUser.uid || currentUser.id,
      id: currentUser.id,
      name: currentUser.name,
      role: currentUser.role,
      branchId: currentUser.branchId || staffMatch?.branchId,
      branchIds: currentUser.branchIds || staffMatch?.branchIds,
      status: currentUser.status || 'active',
      employmentStatus: staffMatch?.employmentStatus || 'Active',
      isPatientSession: false,
    };
  }, [currentUser, staff]);

  const allowedDomains = useMemo(
    () => getAllowedBiDomains(actor, rolePermissions),
    [actor, rolePermissions]
  );
  const authorizedBranches = useMemo(
    () => resolveAuthorizedBranchesForActor(actor, branches),
    [actor, branches]
  );

  const [activeDomain, setActiveDomain] = useState<BiDomainId>(
    () => allowedDomains[0] || 'operations'
  );
  const [startDate, setStartDate] = useState<string>(() => `${todayStr.slice(0, 7)}-01`);
  const [endDate, setEndDate] = useState<string>(todayStr);
  const [interval, setInterval] = useState<BiTrendInterval>('daily');
  const [branchScope, setBranchScope] = useState<string>('ALL');

  // Controlled Report Builder state
  const builderDomains = useMemo(
    () => allowedDomains.filter((d): d is Exclude<BiDomainId, 'reportBuilder'> => d !== 'reportBuilder'),
    [allowedDomains]
  );
  const [builderDomain, setBuilderDomain] = useState<Exclude<BiDomainId, 'reportBuilder'>>(
    () => builderDomains[0] || 'operations'
  );
  const [selectedColumns, setSelectedColumns] = useState<string[]>([]);
  const [builderPage, setBuilderPage] = useState<number>(1);
  const pageSize = userPreferences.tablePageSize || 15;
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (allowedDomains.length > 0 && !allowedDomains.includes(activeDomain)) {
      setActiveDomain(allowedDomains[0]);
    }
  }, [allowedDomains, activeDomain]);

  useEffect(() => {
    if (builderDomains.length > 0 && !builderDomains.includes(builderDomain)) {
      setBuilderDomain(builderDomains[0]);
      setSelectedColumns([]);
    }
  }, [builderDomains, builderDomain]);

  useEffect(() => {
    setSelectedColumns([]);
    setBuilderPage(1);
  }, [builderDomain]);

  useEffect(() => {
    setBuilderPage(1);
  }, [startDate, endDate, interval, branchScope]);

  const normalizedRange = useMemo(
    () => normalizeBiDateRange(startDate, endDate, todayStr),
    [startDate, endDate, todayStr]
  );

  const effectiveBranchScope = useMemo(() => {
    if (branchScope === 'ALL') return 'ALL';
    return authorizedBranches.some((b) => b.id === branchScope) ? branchScope : 'ALL';
  }, [branchScope, authorizedBranches]);

  const scope: BiQueryScope = useMemo(
    () => ({
      startDate: normalizedRange.startDate,
      endDate: normalizedRange.endDate,
      interval,
      branchScope: effectiveBranchScope,
      todayStr,
    }),
    [normalizedRange.startDate, normalizedRange.endDate, interval, effectiveBranchScope, todayStr]
  );

  const dataset: BiDataset = useMemo(
    () => ({
      branches,
      patients,
      appointments,
      consultations,
      invoices,
      payments,
      refunds,
      expenses,
      suppliers,
      purchaseOrders: purchases,
      purchaseReceipts,
      purchaseInvoices,
      supplierPayments,
      medicines,
      medicineBatches,
      dispensingRecords: dispensings,
      cashRegisterSessions,
      financialAdjustments,
      staff,
      attendanceRecords,
      leaveRequests,
      dutySchedules,
      payrollRuns,
      salaryPayments,
      workflowTasks,
      followUps,
      diagnosticOrders,
      diagnosticResults,
      diagnosticQcRecords,
      imagingOrders,
      imagingReports,
      patientFeedback,
      patientComplaints,
      qualityIndicators,
      qualityIndicatorResults,
      clinicalSafetyObservations,
      safetyInvestigations,
      emergencyIncidents,
      ipcIncidents,
      ipcHandHygieneObservations,
      ipcAudits,
      maintenanceRequests,
      workOrders,
      wasteCollections,
      wasteExceptions,
      clinicResources: consultationRooms,
      resourceBookings,
      visitClosures,
    }),
    [
      branches,
      patients,
      appointments,
      consultations,
      invoices,
      payments,
      refunds,
      expenses,
      suppliers,
      purchases,
      purchaseReceipts,
      purchaseInvoices,
      supplierPayments,
      medicines,
      medicineBatches,
      dispensings,
      cashRegisterSessions,
      financialAdjustments,
      staff,
      attendanceRecords,
      leaveRequests,
      dutySchedules,
      payrollRuns,
      salaryPayments,
      workflowTasks,
      followUps,
      diagnosticOrders,
      diagnosticResults,
      diagnosticQcRecords,
      imagingOrders,
      imagingReports,
      patientFeedback,
      patientComplaints,
      qualityIndicators,
      qualityIndicatorResults,
      clinicalSafetyObservations,
      safetyInvestigations,
      emergencyIncidents,
      ipcIncidents,
      ipcHandHygieneObservations,
      ipcAudits,
      maintenanceRequests,
      workOrders,
      wasteCollections,
      wasteExceptions,
      consultationRooms,
      resourceBookings,
      visitClosures,
    ]
  );

  const execData = useMemo(() => {
    if (activeDomain !== 'executive' || !allowedDomains.includes('executive')) return null;
    return computeExecutiveBiSummary({ actor, dataset, scope, rolePermissions });
  }, [activeDomain, allowedDomains, actor, dataset, scope, rolePermissions]);

  const financialData = useMemo(() => {
    if (activeDomain !== 'financial' || !allowedDomains.includes('financial')) return null;
    return computeFinancialPerformanceBiAnalytics({ actor, dataset, scope, rolePermissions });
  }, [activeDomain, allowedDomains, actor, dataset, scope, rolePermissions]);

  const pharmacyData = useMemo(() => {
    if (activeDomain !== 'pharmacy' || !allowedDomains.includes('pharmacy')) return null;
    return computePharmacyInventoryBiAnalytics({ actor, dataset, scope, rolePermissions });
  }, [activeDomain, allowedDomains, actor, dataset, scope, rolePermissions]);

  const opsData = useMemo(() => {
    if (activeDomain !== 'operations' || !allowedDomains.includes('operations')) return null;
    return computeClinicalOpsBiAnalytics({ actor, dataset, scope, rolePermissions });
  }, [activeDomain, allowedDomains, actor, dataset, scope, rolePermissions]);

  const hrData = useMemo(() => {
    if (activeDomain !== 'hrWorkforce' || !allowedDomains.includes('hrWorkforce')) return null;
    return computeHrWorkforceBiAnalytics({ actor, dataset, scope, rolePermissions });
  }, [activeDomain, allowedDomains, actor, dataset, scope, rolePermissions]);

  const qualityData = useMemo(() => {
    if (activeDomain !== 'quality' || !allowedDomains.includes('quality')) return null;
    return computeQualityExperienceBiAnalytics({ actor, dataset, scope, rolePermissions });
  }, [activeDomain, allowedDomains, actor, dataset, scope, rolePermissions]);

  const branchComparisonRows = useMemo(() => {
    if (activeDomain !== 'branchComparison' || !allowedDomains.includes('branchComparison')) {
      return null;
    }
    return computeMultiBranchComparison({ actor, dataset, scope, rolePermissions });
  }, [activeDomain, allowedDomains, actor, dataset, scope, rolePermissions]);

  // Base report schema for column picker + active controlled report preview
  const baseBuilderReport = useMemo(() => {
    if (activeDomain !== 'reportBuilder' || !allowedDomains.includes('reportBuilder')) return null;
    return buildControlledBiReport({
      actor,
      dataset,
      spec: {
        domain: builderDomain,
        startDate: normalizedRange.startDate,
        endDate: normalizedRange.endDate,
        interval,
        branchScope: effectiveBranchScope,
        page: 1,
        pageSize,
      },
      rolePermissions,
      todayStr,
    });
  }, [
    activeDomain,
    allowedDomains,
    actor,
    dataset,
    builderDomain,
    normalizedRange.startDate,
    normalizedRange.endDate,
    interval,
    effectiveBranchScope,
    pageSize,
    rolePermissions,
    todayStr,
  ]);

  const builderReport = useMemo(() => {
    if (activeDomain !== 'reportBuilder' || !allowedDomains.includes('reportBuilder')) return null;
    return buildControlledBiReport({
      actor,
      dataset,
      spec: {
        domain: builderDomain,
        startDate: normalizedRange.startDate,
        endDate: normalizedRange.endDate,
        interval,
        branchScope: effectiveBranchScope,
        selectedColumns: selectedColumns.length > 0 ? selectedColumns : undefined,
        page: builderPage,
        pageSize,
      },
      rolePermissions,
      todayStr,
    });
  }, [
    activeDomain,
    allowedDomains,
    actor,
    dataset,
    builderDomain,
    normalizedRange.startDate,
    normalizedRange.endDate,
    interval,
    effectiveBranchScope,
    selectedColumns,
    builderPage,
    pageSize,
    rolePermissions,
    todayStr,
  ]);

  const canExportBi = canPerform('businessIntelligence', 'export');

  const handleSyncWindow = async () => {
    setStatusMessage(null);
    try {
      await syncBoundedAnalyticsWindow(normalizedRange.startDate, normalizedRange.endDate);
      setStatusMessage({
        type: 'success',
        text: `Synced bounded analytics window (${normalizedRange.label}).`,
      });
    } catch (err: unknown) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to sync analytics window.',
      });
    }
  };

  const handleExportBuilderCsv = async () => {
    if (!builderReport) return;
    setStatusMessage(null);
    try {
      const csv = exportControlledBiReportCsv({
        actor,
        clinicName: clinicSettings.clinicName || 'SmartCare Clinic',
        report: builderReport,
        rolePermissions,
      });

      if (canPerform('reports', 'export')) {
        await recordReportExportAudit({
          reportId: 'financial_summary',
          reportTitle: `BI Controlled Export · ${builderReport.title}`,
          format: 'CSV',
          dateRangeLabel: normalizedRange.label,
          rowCount: builderReport.allRows.length,
        }).catch(() => {});
      }

      triggerCsvDownload(
        `SmartCare_BI_${builderReport.domain}_${normalizedRange.startDate}_${normalizedRange.endDate}.csv`,
        csv
      );
      setStatusMessage({
        type: 'success',
        text: `Exported ${builderReport.allRows.length} rows (${builderReport.title}) with zero patient PII.`,
      });
    } catch (err: unknown) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'BI CSV export denied.',
      });
    }
  };

  const domainTabs: Array<{
    id: BiDomainId;
    label: string;
    Icon: React.FC<{ className?: string }>;
  }> = [
    { id: 'executive', label: t.biAdvanced.executiveTab, Icon: BarChart3 },
    { id: 'financial', label: t.biAdvanced.financialTab, Icon: Landmark },
    { id: 'pharmacy', label: t.biAdvanced.pharmacyTab, Icon: Pill },
    { id: 'operations', label: t.biAdvanced.operationsTab, Icon: Stethoscope },
    { id: 'hrWorkforce', label: t.biAdvanced.hrWorkforceTab, Icon: Users },
    { id: 'quality', label: t.biAdvanced.qualityTab, Icon: ShieldCheck },
    { id: 'branchComparison', label: t.biAdvanced.branchComparisonTab, Icon: Building2 },
    { id: 'reportBuilder', label: t.biAdvanced.reportBuilderTab, Icon: FileSpreadsheet },
  ];

  const visibleTabs = domainTabs.filter((tab) => allowedDomains.includes(tab.id));

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.biAdvanced.title}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.biAdvanced.subtitle}
          </p>
          <p className="text-[11px] text-teal-700 dark:text-teal-400 font-medium mt-1">
            {t.biAdvanced.readOnlyBoundary}
          </p>
        </div>

        <button
          type="button"
          onClick={handleSyncWindow}
          disabled={isSyncing}
          className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2 self-start lg:self-auto cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
          <span>{t.bi.syncWindow}</span>
        </button>
      </div>

      {/* Filter Control Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
            {t.biAdvanced.fromDate}
          </label>
          <div className="relative">
            <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
            {t.biAdvanced.toDate}
          </label>
          <div className="relative">
            <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
            {t.biAdvanced.interval}
          </label>
          <select
            value={interval}
            onChange={(e) => setInterval(e.target.value as BiTrendInterval)}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          >
            <option value="daily">{t.biAdvanced.daily}</option>
            <option value="weekly">{t.biAdvanced.weekly}</option>
            <option value="monthly">{t.biAdvanced.monthly}</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
            {t.biAdvanced.branchScope}
          </label>
          <select
            value={effectiveBranchScope}
            onChange={(e) => setBranchScope(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          >
            {authorizedBranches.length > 1 && (
              <option value="ALL">
                {t.biAdvanced.allAuthorizedBranches} ({authorizedBranches.length})
              </option>
            )}
            {authorizedBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} · {b.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {normalizedRange.clampedToMaxRange && (
        <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
          <Info className="w-4 h-4 shrink-0" />
          <span>
            Date window was bounded to {normalizedRange.daysCount} days ({normalizedRange.label}) to
            prevent unbounded dataset scans.
          </span>
        </div>
      )}

      {statusMessage && (
        <div
          className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Domain Navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
        {visibleTabs.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveDomain(id)}
            className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activeDomain === id
                ? 'border-teal-600 text-teal-700 dark:text-teal-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* 1. EXECUTIVE OVERVIEW */}
      {activeDomain === 'executive' && execData && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <KpiCard
              label="Consultations & Visits"
              value={String(execData.visitsAndConsultationsCount)}
              hint={`${execData.uniquePatientsSeenCount} unique patients (count only)`}
            />
            <KpiCard
              label="Appointments Booked"
              value={String(execData.appointmentBookingsCount)}
              hint={`${execData.appointmentCompletedCount} completed · ${execData.appointmentCancellationsCount} cancelled · ${execData.appointmentNoShowsCount} no-show`}
            />
            <KpiCard
              label="New Patient Registrations"
              value={String(execData.newPatientRegistrationsCount)}
              hint="In selected period"
            />
            <KpiCard
              label="Lab & Radiology Volumes"
              value={`${execData.labOrdersCount} / ${execData.radiologyOrdersCount}`}
              hint={`Verified: ${execData.labResultsVerifiedCount} lab · ${execData.radiologyReportsVerifiedCount} imaging`}
            />

            <KpiCard
              label="Pharmacy Units Dispensed"
              value={String(execData.pharmacyUnitsDispensed)}
              hint={
                execData.pharmacySalesPaise !== null
                  ? `Sales billed: ${formatPaiseINR(execData.pharmacySalesPaise)}`
                  : 'Financial totals restricted'
              }
            />
            <KpiCard
              label="Active Staff & Attendance"
              value={`${execData.activeStaffCount} staff`}
              hint={`${execData.attendanceLogsCount} attendance logs · ${execData.pendingLeaveRequestsCount} pending leaves`}
            />
            <KpiCard
              label="Feedback & Quality Targets"
              value={
                execData.averageFeedbackRating !== null
                  ? `${execData.averageFeedbackRating} / 5`
                  : 'Unavailable'
              }
              hint={`${execData.feedbackSubmissionsCount} reviews · ${execData.qualityTargetsMetPct !== null ? `${execData.qualityTargetsMetPct}% QC targets met` : 'No quality snapshots'}`}
            />
            <KpiCard
              label="Open Tasks & Incidents"
              value={`${execData.openOperationalTasksCount} / ${execData.unresolvedIncidentsCount}`}
              hint="Open operational tasks / unresolved incidents"
            />
          </div>

          {!execData.financialAccessRestricted ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <KpiCard
                label="Gross Billed (Not Profit)"
                value={formatPaiseINR(execData.totalBilledPaise ?? 0)}
                hint={`OPD: ${formatPaiseINR(execData.consultationBilledPaise ?? 0)} · Services: ${formatPaiseINR(execData.serviceBilledPaise ?? 0)}`}
              />
              <KpiCard
                label="Net Patient Collections"
                value={formatPaiseINR(execData.netCollectedPaise ?? 0)}
                hint={`Gross: ${formatPaiseINR(execData.grossCollectedPaise ?? 0)} · Refunds: ${formatPaiseINR(execData.approvedRefundsPaise ?? 0)}`}
              />
              <KpiCard
                label="Receivables / Supplier Payables"
                value={formatPaiseINR(execData.patientReceivablesPaise ?? 0)}
                hint={`Supplier payables due: ${formatPaiseINR(execData.supplierPayablesPaise ?? 0)}`}
              />
              <KpiCard
                label="Approved OPEX & Cash Variance"
                value={formatPaiseINR(execData.approvedOpexPaise ?? 0)}
                hint={`${execData.cashSessionsCount ?? 0} cash sessions · Net variance: ${formatPaiseINR(execData.cashNetVariancePaise ?? 0)}`}
              />
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0 text-slate-500" />
              <span>
                Financial revenue, receivables, supplier payables, and expense KPIs are restricted to Admin and Accountant roles.
              </span>
            </div>
          )}

          <IncompleteSignalsPanel
            title={t.biAdvanced.incompleteSignalsTitle}
            signals={execData.incompleteSignals}
          />
        </div>
      )}

      {/* 2. FINANCIAL PERFORMANCE */}
      {activeDomain === 'financial' && financialData && (
        <div className="space-y-5">
          <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 flex items-center gap-2">
            <Info className="w-4 h-4 shrink-0 text-teal-600 dark:text-teal-400" />
            <span>{financialData.accountingBasisDisclaimer}</span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <KpiCard
              label="Gross Billed (Active)"
              value={formatPaiseINR(financialData.grossBilledPaise)}
              hint="Cancelled invoices excluded"
            />
            <KpiCard
              label="Net Cash Collected"
              value={formatPaiseINR(financialData.netCollectedPaise)}
              hint={`Gross: ${formatPaiseINR(financialData.grossCollectedPaise)} less Refunds: ${formatPaiseINR(financialData.approvedRefundsPaise)}`}
            />
            <KpiCard
              label="Receivables / Payables"
              value={formatPaiseINR(financialData.patientReceivablesPaise)}
              hint={`Supplier Payables: ${formatPaiseINR(financialData.supplierPayablesPaise)} · Paid: ${formatPaiseINR(financialData.supplierPaymentsPaise)}`}
            />
            <KpiCard
              label="Approved OPEX & Payroll"
              value={formatPaiseINR(financialData.approvedOpexPaise)}
              hint={
                financialData.paidPayrollPaise !== null
                  ? `Paid payroll: ${formatPaiseINR(financialData.paidPayrollPaise)} · Pending OPEX: ${formatPaiseINR(financialData.pendingOpexPaise)}`
                  : `Pending OPEX: ${formatPaiseINR(financialData.pendingOpexPaise)}`
              }
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <BarTrendChart
              title="Billed vs Net Collected Trajectory"
              subtitle={`Grouped by ${financialData.scope.interval} intervals (INR)`}
              data={financialData.trends.map((pt) => ({
                date: pt.bucketKey,
                label: pt.label,
                primary: Math.round(pt.netCollectedPaise / 100),
                secondary: Math.round(pt.billedPaise / 100),
              }))}
              primaryLabel="Net Collected (INR)"
              secondaryLabel="Gross Billed (INR)"
              valuePrefix="₹"
            />

            <BreakdownBarsCard
              title="Collections by Payment Method"
              subtitle="Successful payment receipts"
              items={financialData.paymentMethodDistribution.map((m, idx) => ({
                label: m.mode,
                value: Math.round(m.collectedPaise / 100),
                displayValue: formatPaiseINR(m.collectedPaise),
                color: ['#0D9488', '#16A34A', '#2563EB', '#475569'][idx % 4],
              }))}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <BreakdownBarsCard
              title="Collections by Service Category"
              subtitle="Net of approved refunds"
              items={financialData.serviceCategoryBreakdown.map((s, idx) => ({
                label: s.category,
                value: Math.round(s.collectedPaise / 100),
                displayValue: formatPaiseINR(s.collectedPaise),
                color: ['#0D9488', '#0284C7', '#4F46E5', '#D97706', '#64748B'][idx % 5],
              }))}
            />

            <BreakdownBarsCard
              title="Expense Category Analysis"
              subtitle="Approved operating expenses & payroll"
              items={financialData.expenseCategoryBreakdown.slice(0, 6).map((e, idx) => ({
                label: e.category,
                value: Math.round(e.amountPaise / 100),
                displayValue: formatPaiseINR(e.amountPaise),
                color: ['#DC2626', '#EA580C', '#D97706', '#0D9488', '#2563EB', '#64748B'][idx % 6],
              }))}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Cash Register Variance Summary
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                <div>
                  <span className="text-slate-500">Sessions (Open / Closed)</span>
                  <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                    {financialData.cashReconciliationSummary.sessionsCount} ({financialData.cashReconciliationSummary.openSessionsCount} / {financialData.cashReconciliationSummary.closedSessionsCount})
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Net Variance / Flagged</span>
                  <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                    {formatPaiseINR(financialData.cashReconciliationSummary.netVariancePaise)} · {financialData.cashReconciliationSummary.flaggedVarianceCount} flagged
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Refunds & Financial Adjustments
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                <div>
                  <span className="text-slate-500">Approved Refunds ({financialData.refundsAndAdjustmentsSummary.approvedRefundsCount})</span>
                  <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                    {formatPaiseINR(financialData.refundsAndAdjustmentsSummary.approvedRefundsPaise)} ({financialData.refundsAndAdjustmentsSummary.pendingRefundsCount} pending)
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Adjustments ({financialData.refundsAndAdjustmentsSummary.adjustmentsCount})</span>
                  <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                    {formatPaiseINR(financialData.refundsAndAdjustmentsSummary.adjustmentsNetDeltaPaise)}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <IncompleteSignalsPanel
            title={t.biAdvanced.incompleteSignalsTitle}
            signals={financialData.incompleteSignals}
          />
        </div>
      )}

      {/* 3. PHARMACY & INVENTORY */}
      {activeDomain === 'pharmacy' && pharmacyData && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <KpiCard
              label="Pharmacy Sales (Range)"
              value={formatPaiseINR(pharmacyData.totalSalesValuePaise)}
              hint={`${pharmacyData.totalSoldUnits} units dispensed (read-only)`}
            />
            <KpiCard
              label="Stock Valuation (Purchase Cost)"
              value={formatPaiseINR(pharmacyData.stockValuationCostPaise)}
              hint={`MRP value: ${formatPaiseINR(pharmacyData.stockValuationMrpPaise)} · ${pharmacyData.totalStockUnitsOnHand} units`}
            />
            <KpiCard
              label="Purchase vs Sales Movement"
              value={`${pharmacyData.totalPurchasedUnits} in / ${pharmacyData.totalSoldUnits} out`}
              hint={`PO value: ${formatPaiseINR(pharmacyData.totalPurchasedCostPaise)}`}
            />
            <KpiCard
              label="Stock & Expiry Risk"
              value={`${pharmacyData.lowStockSkusCount} low · ${pharmacyData.expiredBatchesCount} expired`}
              hint={`Expiring <=30d: ${pharmacyData.expiring30DaysBatchesCount} · <=90d: ${pharmacyData.expiring90DaysBatchesCount} · Recalled: ${pharmacyData.quarantinedOrRecalledBatchesCount}`}
            />
          </div>

          <BarTrendChart
            title="Medicine Sales Trajectory"
            subtitle={`Grouped by ${pharmacyData.scope.interval} intervals (INR)`}
            data={pharmacyData.salesTrend.map((pt) => ({
              date: pt.bucketKey,
              label: pt.label,
              primary: Math.round(pt.salesValuePaise / 100),
              secondary: pt.soldUnits,
            }))}
            primaryLabel="Sales (INR)"
            secondaryLabel="Units Sold"
            valuePrefix=""
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
                Fast-Moving Medicines (Top 10)
              </h3>
              {pharmacyData.fastMovingSkus.length === 0 ? (
                <p className="text-xs text-slate-400">No medicine sales recorded in this range.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                        <th className="pb-2">Medicine</th>
                        <th className="pb-2 text-right">Sold</th>
                        <th className="pb-2 text-right">On Hand</th>
                        <th className="pb-2 text-right">Sales Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {pharmacyData.fastMovingSkus.map((sku) => (
                        <tr key={sku.medicineId}>
                          <td className="py-2 font-medium text-slate-800 dark:text-slate-200">
                            {sku.medicineName}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums">{sku.soldUnits}</td>
                          <td className="py-2 text-right font-mono tabular-nums">
                            {sku.currentStockUnits}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums">
                            {formatPaiseINR(sku.soldValuePaise)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
                Slow-Moving Stock (On Hand, Lowest Movement)
              </h3>
              {pharmacyData.slowMovingSkus.length === 0 ? (
                <p className="text-xs text-slate-400">No active batch stock available.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                        <th className="pb-2">Medicine</th>
                        <th className="pb-2 text-right">Sold</th>
                        <th className="pb-2 text-right">Stock</th>
                        <th className="pb-2 text-right">Cost Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {pharmacyData.slowMovingSkus.map((sku) => (
                        <tr key={sku.medicineId}>
                          <td className="py-2 font-medium text-slate-800 dark:text-slate-200">
                            {sku.medicineName}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums">{sku.soldUnits}</td>
                          <td className="py-2 text-right font-mono tabular-nums">
                            {sku.currentStockUnits}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums">
                            {formatPaiseINR(sku.stockValuationCostPaise)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <IncompleteSignalsPanel
            title={t.biAdvanced.incompleteSignalsTitle}
            signals={pharmacyData.incompleteSignals}
          />
        </div>
      )}

      {/* 4. APPOINTMENTS & OPERATIONS */}
      {activeDomain === 'operations' && opsData && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <KpiCard
              label="Appointment Utilization"
              value={`${opsData.utilizationRatePct}%`}
              hint={`${opsData.completedAppointmentsCount} completed of ${opsData.totalAppointmentsCount}`}
            />
            <KpiCard
              label="Cancellation & No-Show"
              value={`${opsData.cancellationRatePct}% / ${opsData.noShowRatePct}%`}
              hint={`${opsData.cancelledAppointmentsCount} cancelled · ${opsData.noShowAppointmentsCount} no-show`}
            />
            <KpiCard
              label="Observed Wait Time"
              value={
                opsData.waitTimeAvailable && opsData.averageWaitMinutes !== null
                  ? `${opsData.averageWaitMinutes} min avg`
                  : 'Unavailable'
              }
              hint={
                opsData.waitTimeAvailable
                  ? `Median ${opsData.medianWaitMinutes} min (${opsData.waitTimeSampleCount} timestamped visits)`
                  : 'Requires valid check-in & queue call timestamps'
              }
            />
            <KpiCard
              label="Follow-Up Completion"
              value={`${opsData.followUpSummary.completionRatePct}%`}
              hint={`${opsData.followUpSummary.completedCount} completed · ${opsData.followUpSummary.overdueCount} overdue`}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
                Doctor Throughput & Workload (Aggregate)
              </h3>
              {opsData.doctorWorkload.length === 0 ? (
                <p className="text-xs text-slate-400">No doctor encounters in selected window.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                        <th className="pb-2">Doctor</th>
                        <th className="pb-2 text-right">Appointments</th>
                        <th className="pb-2 text-right">Completed</th>
                        <th className="pb-2 text-right">Consultations</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {opsData.doctorWorkload.map((doc) => (
                        <tr key={doc.doctorName}>
                          <td className="py-2 font-medium text-slate-800 dark:text-slate-200">
                            {doc.doctorName}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums">
                            {doc.appointmentsCount}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums">
                            {doc.completedAppointmentsCount}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums">
                            {doc.consultationsCount}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
                Department Workload & Resource Utilization
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                {opsData.resourceUtilization.tracked
                  ? `${opsData.resourceUtilization.totalResources} rooms/resources · ${opsData.resourceUtilization.activeBookingsCount} active · ${opsData.resourceUtilization.completedBookingsCount} completed bookings`
                  : opsData.resourceUtilization.unavailableReason}
              </p>
              {opsData.departmentWorkload.length === 0 ? (
                <p className="text-xs text-slate-400">No department appointments in range.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                        <th className="pb-2">Department</th>
                        <th className="pb-2 text-right">Total</th>
                        <th className="pb-2 text-right">Completed</th>
                        <th className="pb-2 text-right">Cancel / No-Show</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {opsData.departmentWorkload.map((d) => (
                        <tr key={d.department}>
                          <td className="py-2 font-medium text-slate-800 dark:text-slate-200">
                            {d.department}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums">
                            {d.appointmentsCount}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums">
                            {d.completedCount}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums">
                            {d.cancelledOrNoShowCount}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {opsData.journeyAnalytics && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Patient Journey &amp; Front-Desk Funnel (Zero PII)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Computed from verified appointment, check-in, consultation, visit closure, follow-up, and feedback records.
                  </p>
                </div>
                <span className="text-[11px] font-mono text-teal-700 dark:text-teal-400">
                  {opsData.journeyAnalytics.totalAppointmentsCount} total · {opsData.journeyAnalytics.checkedInCount} checked-in
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] text-slate-500">Check-In Conversion</div>
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                    {opsData.journeyAnalytics.appointmentToCheckInConversionPct}%
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] text-slate-500">Avg Visit Duration</div>
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                    {opsData.journeyAnalytics.averageVisitCompletionMinutes !== null
                      ? `${opsData.journeyAnalytics.averageVisitCompletionMinutes} min`
                      : 'Unavailable'}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] text-slate-500">Portal Bookings</div>
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                    {opsData.journeyAnalytics.portalBookingUsagePct}% ({opsData.journeyAnalytics.portalBookingCount})
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] text-slate-500">Follow-up / Feedback %</div>
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                    {opsData.journeyAnalytics.followUpCompletionPct}% / {opsData.journeyAnalytics.feedbackResponseRatePct}%
                  </div>
                </div>
              </div>

              {opsData.journeyAnalytics.missingDataSignals.length > 0 && (
                <div className="text-[11px] text-amber-700 dark:text-amber-300 space-y-0.5">
                  {opsData.journeyAnalytics.missingDataSignals.map((sig, i) => (
                    <div key={i}>• {sig}</div>
                  ))}
                </div>
              )}
            </div>
          )}

          <IncompleteSignalsPanel
            title={t.biAdvanced.incompleteSignalsTitle}
            signals={opsData.incompleteSignals}
          />
        </div>
      )}

      {/* 5. HR & WORKFORCE */}
      {activeDomain === 'hrWorkforce' && hrData && (
        <div className="space-y-5">
          <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 flex items-center gap-2">
            {hrData.payrollCostAuthorized ? (
              <Info className="w-4 h-4 shrink-0 text-teal-600" />
            ) : (
              <Lock className="w-4 h-4 shrink-0 text-amber-600" />
            )}
            <span>{hrData.compensationPrivacyNotice}</span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <KpiCard
              label="Active Staff"
              value={String(hrData.totalActiveStaff)}
              hint={`${hrData.attendanceSummary.presentOrLateRatePct}% attendance rate`}
            />
            <KpiCard
              label="Attendance Logs"
              value={String(hrData.attendanceSummary.totalRecords)}
              hint={`${hrData.attendanceSummary.presentCount} present · ${hrData.attendanceSummary.lateCount} late · ${hrData.attendanceSummary.absentCount} absent`}
            />
            <KpiCard
              label="Leave Requests"
              value={String(hrData.leaveSummary.totalRequests)}
              hint={`${hrData.pendingHrActions.pendingLeaveApprovals} pending · ${hrData.leaveSummary.approvedCount} approved`}
            />
            <KpiCard
              label={hrData.payrollCostAuthorized ? 'Paid Payroll (Range)' : 'Overtime Tracking'}
              value={
                hrData.payrollCostAuthorized
                  ? formatPaiseINR(hrData.totalPaidPayrollPaise ?? 0)
                  : hrData.overtimeTracked
                    ? `${hrData.overtimeTotalMinutes ?? 0} min`
                    : 'Not Tracked'
              }
              hint={
                hrData.payrollCostAuthorized
                  ? `${hrData.pendingHrActions.draftPayrollRuns} draft · ${hrData.pendingHrActions.underReviewPayrollRuns} under review`
                  : hrData.overtimeUnavailableNotice
              }
            />
          </div>

          {hrData.payrollCostAuthorized && hrData.payrollByBranch.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
                Aggregate Payroll Cost by Authorized Branch (Admin / Accountant Only)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                      <th className="pb-2">Branch</th>
                      <th className="pb-2 text-right">Runs</th>
                      <th className="pb-2 text-right">Net Payable</th>
                      <th className="pb-2 text-right">Paid</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {hrData.payrollByBranch.map((b) => (
                      <tr key={b.branchId}>
                        <td className="py-2 font-medium text-slate-800 dark:text-slate-200">
                          {b.branchName}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">{b.runsCount}</td>
                        <td className="py-2 text-right font-mono tabular-nums">
                          {formatPaiseINR(b.netPayablePaise)}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">
                          {formatPaiseINR(b.paidPaise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <IncompleteSignalsPanel
            title={t.biAdvanced.incompleteSignalsTitle}
            signals={hrData.incompleteSignals}
          />
        </div>
      )}

      {/* 6. QUALITY & EXPERIENCE */}
      {activeDomain === 'quality' && qualityData && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <KpiCard
              label="Patient Feedback"
              value={
                qualityData.feedback.averageOverallRating !== null
                  ? `${qualityData.feedback.averageOverallRating} / ${qualityData.feedback.ratingScaleMax}`
                  : 'Unavailable'
              }
              hint={`${qualityData.feedback.totalCount} submissions`}
            />
            <KpiCard
              label="Service Complaints"
              value={`${qualityData.complaints.openCount} open`}
              hint={`${qualityData.complaints.totalCount} total · ${qualityData.complaints.escalatedCount} escalated`}
            />
            <KpiCard
              label="Quality Indicators"
              value={
                qualityData.qualityIndicators.targetMetPct !== null
                  ? `${qualityData.qualityIndicators.targetMetPct}% met`
                  : 'Unavailable'
              }
              hint={`${qualityData.qualityIndicators.activeIndicatorsCount} active · ${qualityData.qualityIndicators.snapshotsInRangeCount} snapshots`}
            />
            <KpiCard
              label="Diagnostic QC & Safety"
              value={`${qualityData.diagnosticQuality.qcPassedCount} / ${qualityData.diagnosticQuality.qcRecordsCount} QC pass`}
              hint={`Safety open: ${qualityData.safetyAndIncidents.clinicalSafetyOpenCount} · Investigations: ${qualityData.safetyAndIncidents.safetyInvestigationsOpenCount}`}
            />
            <KpiCard
              label="Infection Control (IPC)"
              value={
                qualityData.infectionControl.handHygieneCompliancePct !== null
                  ? `${qualityData.infectionControl.handHygieneCompliancePct}% hygiene`
                  : 'Unavailable'
              }
              hint={`${qualityData.infectionControl.ipcIncidentsOpenCount} open incidents · ${qualityData.infectionControl.ipcAuditsCount} audits`}
            />
            <KpiCard
              label="Emergency Safety"
              value={`${qualityData.safetyAndIncidents.emergencyIncidentsOpenCount} open`}
              hint={`${qualityData.safetyAndIncidents.emergencyIncidentsTotalCount} total incidents`}
            />
            <KpiCard
              label="Maintenance Work Orders"
              value={`${qualityData.maintenanceAndWaste.openWorkOrdersCount} open`}
              hint={`${qualityData.maintenanceAndWaste.openMaintenanceRequestsCount} open requests`}
            />
            <KpiCard
              label="Biomedical Waste"
              value={`${qualityData.maintenanceAndWaste.wasteCollectionsCount} logs`}
              hint={`${qualityData.maintenanceAndWaste.openWasteExceptionsCount} open exceptions`}
            />
          </div>

          <IncompleteSignalsPanel
            title={t.biAdvanced.incompleteSignalsTitle}
            signals={qualityData.incompleteSignals}
          />
        </div>
      )}

      {/* 7. MULTI-BRANCH COMPARISON */}
      {activeDomain === 'branchComparison' && branchComparisonRows && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 overflow-x-auto">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
            Authorized Branch Comparison ({branchComparisonRows.length})
          </h3>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                <th className="pb-2 pr-3">Branch</th>
                <th className="pb-2 text-right px-2">Appts</th>
                <th className="pb-2 text-right px-2">Completed</th>
                <th className="pb-2 text-right px-2">Consults</th>
                <th className="pb-2 text-right px-2">Staff</th>
                <th className="pb-2 text-right px-2">Open Tasks</th>
                <th className="pb-2 text-right px-2">Open Incidents</th>
                {branchComparisonRows[0]?.netCollectedPaise !== null && (
                  <>
                    <th className="pb-2 text-right px-2">Billed</th>
                    <th className="pb-2 text-right px-2">Net Collected</th>
                    <th className="pb-2 text-right pl-2">Approved OPEX</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {branchComparisonRows.map((row) => (
                <tr key={row.branchId}>
                  <td className="py-2.5 pr-3 font-medium text-slate-800 dark:text-slate-200">
                    {row.branchCode} · {row.branchName}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                    {row.appointmentsCount}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                    {row.completedAppointmentsCount}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                    {row.consultationsCount}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                    {row.activeStaffCount}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                    {row.openTasksCount}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                    {row.unresolvedIncidentsCount}
                  </td>
                  {row.netCollectedPaise !== null && (
                    <>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                        {formatPaiseINR(row.billedPaise ?? 0)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                        {formatPaiseINR(row.netCollectedPaise)}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono tabular-nums">
                        {formatPaiseINR(row.approvedOpexPaise ?? 0)}
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 8. CONTROLLED REPORT BUILDER */}
      {activeDomain === 'reportBuilder' && builderReport && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {builderReport.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {builderReport.filterMetadata.branchScopeLabel} · {normalizedRange.label} ·
                  Generated {formatDateTime(builderReport.generatedAtIso)}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <select
                  aria-label="Report domain"
                  value={builderDomain}
                  onChange={(e) =>
                    setBuilderDomain(e.target.value as Exclude<BiDomainId, 'reportBuilder'>)
                  }
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {builderDomains.map((dom) => (
                    <option key={dom} value={dom}>
                      {dom}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={handleExportBuilderCsv}
                  disabled={!canExportBi || builderReport.accessDenied}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {!canExportBi && <Lock className="w-3.5 h-3.5" />}
                  <Download className="w-3.5 h-3.5" />
                  <span>{t.biAdvanced.exportCsv}</span>
                </button>
              </div>
            </div>

            {baseBuilderReport && baseBuilderReport.headers.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[11px] font-semibold text-slate-500">Columns:</span>
                {baseBuilderReport.headers.map((col) => {
                  const checked =
                    selectedColumns.length === 0 || selectedColumns.includes(col);
                  return (
                    <label
                      key={col}
                      className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const current =
                            selectedColumns.length === 0
                              ? [...baseBuilderReport.headers]
                              : [...selectedColumns];
                          const next = current.includes(col)
                            ? current.filter((c) => c !== col)
                            : [...current, col];
                          setSelectedColumns(
                            next.length === baseBuilderReport.headers.length ? [] : next
                          );
                        }}
                      />
                      <span>{col}</span>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="overflow-x-auto">
              {builderReport.paginated.items.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  {t.biAdvanced.noDataNotice}
                </div>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                      {builderReport.headers.map((h) => (
                        <th key={h} className="pb-2 pr-3">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {builderReport.paginated.items.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className="py-2 pr-3 text-slate-800 dark:text-slate-200 font-mono tabular-nums"
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {builderReport.paginated.totalPages > 1 && (
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
                <span>
                  Page {builderReport.paginated.page} of {builderReport.paginated.totalPages} (
                  {builderReport.paginated.totalRows} rows)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={builderReport.paginated.page <= 1}
                    onClick={() => setBuilderPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={builderReport.paginated.page >= builderReport.paginated.totalPages}
                    onClick={() =>
                      setBuilderPage((p) =>
                        Math.min(builderReport.paginated.totalPages, p + 1)
                      )
                    }
                    className="p-1.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const KpiCard: React.FC<{ label: string; value: string; hint?: string }> = ({
  label,
  value,
  hint,
}) => (
  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</div>
    <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white font-mono tabular-nums">
      {value}
    </div>
    {hint && (
      <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
        {hint}
      </div>
    )}
  </div>
);

const IncompleteSignalsPanel: React.FC<{ title: string; signals: string[] }> = ({
  title,
  signals,
}) => {
  if (signals.length === 0) return null;
  return (
    <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1.5">
      <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
        <Info className="w-3.5 h-3.5 text-slate-400" />
        <span>{title}</span>
      </div>
      <ul className="list-disc pl-5 text-[11px] text-slate-600 dark:text-slate-400 space-y-0.5">
        {signals.map((sig, i) => (
          <li key={i}>{sig}</li>
        ))}
      </ul>
    </div>
  );
};
