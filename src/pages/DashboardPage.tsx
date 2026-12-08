import React, { useMemo, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { NavModule } from '../components/layout/Sidebar';
import { DatePresetId } from '../types/clinic';
import {
  AnalyticsFilters,
  computeAnalyticsCharts,
  computeRoleDashboardData,
  daysBetweenIso,
  resolveDateRange,
} from '../lib/analyticsEngine';
import {
  AccountantRoleDashboard,
  AdminRoleDashboard,
  DoctorRoleDashboard,
  PharmacistRoleDashboard,
  ReceptionistRoleDashboard,
} from '../components/dashboard/RoleDashboardViews';
import {
  Calendar,
  UserPlus,
  Receipt,
  RefreshCw,
  BarChart3,
  Info,
  Stethoscope,
} from 'lucide-react';

interface DashboardPageProps {
  onNavigate: (module: NavModule) => void;
  onOpenAddPatient: () => void;
  onOpenBookAppointment: () => void;
  onOpenNewBill: () => void;
  onOpenNewPrescription: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  onNavigate,
  onOpenAddPatient,
  onOpenBookAppointment,
  onOpenNewBill,
}) => {
  const { t } = useLanguage();
  const { currentUser } = useAuth();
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
    lowStockMedicines,
    canPerform,
    getClinicToday,
    formatCurrency,
    formatDate,
    isSyncing,
    syncBoundedAnalyticsWindow,
  } = useData();

  const todayStr = getClinicToday();
  const role = currentUser?.role || 'Receptionist';
  const canViewPayroll = role === 'Admin' || role === 'Accountant';

  const [preset, setPreset] = useState<DatePresetId>('this_month');
  const [customStart, setCustomStart] = useState(`${todayStr.slice(0, 7)}-01`);
  const [customEnd, setCustomEnd] = useState(todayStr);

  const resolvedRange = useMemo(
    () => resolveDateRange(preset, todayStr, customStart, customEnd),
    [preset, todayStr, customStart, customEnd]
  );

  const filters: AnalyticsFilters = useMemo(
    () => ({
      preset,
      startDate: resolvedRange.startDate,
      endDate: resolvedRange.endDate,
      doctor: role === 'Doctor' && currentUser?.name ? currentUser.name : 'all',
      department: 'all',
      medicine: 'all',
      supplier: 'all',
      paymentMethod: 'all',
      status: 'all',
      search: '',
    }),
    [preset, resolvedRange, role, currentUser?.name]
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

  const metrics = useMemo(
    () =>
      computeRoleDashboardData({
        role,
        todayStr,
        startDate: resolvedRange.startDate,
        endDate: resolvedRange.endDate,
        periodLabel: resolvedRange.label,
        data: dataset,
        canViewPayroll,
        doctorFilterName: role === 'Doctor' ? currentUser?.name : undefined,
      }),
    [role, todayStr, resolvedRange, dataset, canViewPayroll, currentUser?.name]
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

  const nearExpiryMedicines = useMemo(
    () =>
      medicines.filter((m) => {
        const d = daysBetweenIso(todayStr, m.expiryDate);
        return d >= 0 && d <= 90;
      }),
    [medicines, todayStr]
  );

  const expiredMedicines = useMemo(
    () => medicines.filter((m) => daysBetweenIso(todayStr, m.expiryDate) < 0),
    [medicines, todayStr]
  );

  const hasZeroActivityInWindow =
    metrics.totalAppointments === 0 &&
    metrics.grossPaymentsReceivedPaise === 0 &&
    metrics.completedConsultations === 0 &&
    (appointments.length > 0 || invoices.length > 0);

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

  const roleHeaderTitle =
    role === 'Admin'
      ? t.bi?.adminDashboard || 'Clinic Executive Dashboard (Admin)'
      : role === 'Doctor'
        ? t.bi?.doctorDashboard || 'Doctor Clinical Dashboard'
        : role === 'Receptionist'
          ? t.bi?.receptionistDashboard || 'Reception & Queue Dashboard'
          : role === 'Pharmacist'
            ? t.bi?.pharmacistDashboard || 'Pharmacy & Inventory Dashboard'
            : t.bi?.accountantDashboard || 'Accountant Financial Dashboard';

  return (
    <div className="space-y-5 pb-12">
      {/* Header + Role-Safe Quick Actions */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <span>{roleHeaderTitle}</span>
            <span className="text-[11px] font-semibold text-teal-600 dark:text-teal-400">
              · {role}
            </span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Live metrics computed from verified Firestore records · Window: {resolvedRange.label}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canPerform('patients', 'create') && (
            <button
              onClick={onOpenAddPatient}
              className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{t.dashboard.registerPatient}</span>
            </button>
          )}
          {canPerform('appointments', 'view') && role !== 'Pharmacist' && role !== 'Accountant' && (
            <button
              onClick={onOpenBookAppointment}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Stethoscope className="w-3.5 h-3.5" />
              <span>OPD Queue</span>
            </button>
          )}
          {canPerform('salesBilling', 'create') && (
            <button
              onClick={onOpenNewBill}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>{t.dashboard.newBill}</span>
            </button>
          )}
          {canPerform('reports', 'view') && (
            <button
              onClick={() => onNavigate('reports')}
              className="px-3 py-1.5 text-xs font-medium text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{t.nav.reports}</span>
            </button>
          )}
        </div>
      </div>

      {/* Date Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <Calendar className="w-4 h-4 text-teal-600 shrink-0" />
          <span className="font-semibold">Period:</span>
          <span className="font-mono text-slate-900 dark:text-white">{resolvedRange.label}</span>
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
              { id: 'custom', label: t.bi?.presetCustom || 'Custom' },
            ] as const
          ).map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => handleApplyPreset(btn.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                preset === btn.id
                  ? 'bg-slate-900 dark:bg-teal-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {btn.label}
            </button>
          ))}

          {preset === 'custom' && (
            <div className="flex items-center gap-1.5 ml-1">
              <input
                type="date"
                aria-label="Dashboard custom start date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                aria-label="Dashboard custom end date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => syncBoundedAnalyticsWindow(resolvedRange.startDate, resolvedRange.endDate)}
            className="px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
            title="Sync bounded date window from Firestore"
          >
            <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{t.bi?.syncWindow || 'Sync'}</span>
          </button>
        </div>
      </div>

      {/* Helpful empty-window notice if data exists in earlier clinic dates */}
      {hasZeroActivityInWindow && (
        <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Zero transactions recorded in <strong>{resolvedRange.label}</strong>. Clinic test
              records exist in earlier dates.
            </span>
          </div>
          <button
            type="button"
            onClick={jumpToRecordedDates}
            className="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded-lg font-semibold text-xs whitespace-nowrap cursor-pointer self-start sm:self-auto"
          >
            {t.bi?.viewRecordedDates || 'View Recorded Dates'}
          </button>
        </div>
      )}

      {/* Role-Specific Dashboard View */}
      {role === 'Admin' && (
        <AdminRoleDashboard
          metrics={metrics}
          charts={charts}
          appointments={appointments}
          lowStockMedicines={lowStockMedicines}
          expiringMedicines={nearExpiryMedicines}
          expiredMedicines={expiredMedicines}
          formatCurrency={formatCurrency}
          formatDate={formatDate}
          onNavigate={onNavigate}
          isLoading={isSyncing}
        />
      )}
      {role === 'Doctor' && (
        <DoctorRoleDashboard
          metrics={metrics}
          charts={charts}
          appointments={appointments}
          lowStockMedicines={lowStockMedicines}
          expiringMedicines={nearExpiryMedicines}
          expiredMedicines={expiredMedicines}
          formatCurrency={formatCurrency}
          formatDate={formatDate}
          onNavigate={onNavigate}
          isLoading={isSyncing}
        />
      )}
      {role === 'Receptionist' && (
        <ReceptionistRoleDashboard
          metrics={metrics}
          charts={charts}
          appointments={appointments}
          lowStockMedicines={lowStockMedicines}
          expiringMedicines={nearExpiryMedicines}
          expiredMedicines={expiredMedicines}
          formatCurrency={formatCurrency}
          formatDate={formatDate}
          onNavigate={onNavigate}
          isLoading={isSyncing}
        />
      )}
      {role === 'Pharmacist' && (
        <PharmacistRoleDashboard
          metrics={metrics}
          charts={charts}
          appointments={appointments}
          lowStockMedicines={lowStockMedicines}
          expiringMedicines={nearExpiryMedicines}
          expiredMedicines={expiredMedicines}
          formatCurrency={formatCurrency}
          formatDate={formatDate}
          onNavigate={onNavigate}
          isLoading={isSyncing}
        />
      )}
      {role === 'Accountant' && (
        <AccountantRoleDashboard
          metrics={metrics}
          charts={charts}
          appointments={appointments}
          lowStockMedicines={lowStockMedicines}
          expiringMedicines={nearExpiryMedicines}
          expiredMedicines={expiredMedicines}
          formatCurrency={formatCurrency}
          formatDate={formatDate}
          onNavigate={onNavigate}
          isLoading={isSyncing}
        />
      )}
    </div>
  );
};
