import React from 'react';
import { NavModule } from '../layout/Sidebar';
import { RoleDashboardMetrics, AnalyticsChartsBundle } from '../../lib/analyticsEngine';
import { formatPaiseINR } from '../../lib/financeMath';
import { Appointment, DoctorWorkspaceSummary, Medicine } from '../../types/clinic';
import { BarTrendChart, BreakdownBarsCard, SvgLineTrendChart } from '../analytics/BiCharts';
import {
  Users,
  Calendar,
  Stethoscope,
  Pill,
  CreditCard,
  AlertTriangle,
  Clock,
  Wallet,
  Truck,
  Receipt,
  CheckCircle2,
  ClipboardList,
  ArrowRight,
  Info,
  Package,
  RefreshCw,
} from 'lucide-react';

interface RoleDashboardProps {
  metrics: RoleDashboardMetrics;
  charts: AnalyticsChartsBundle;
  appointments: Appointment[];
  lowStockMedicines: Medicine[];
  expiringMedicines: Medicine[];
  expiredMedicines: Medicine[];
  formatCurrency: (amount: number) => string;
  formatDate: (input: string | Date) => string;
  onNavigate: (mod: NavModule) => void;
  isLoading?: boolean;
  doctorWorkspaceSummary?: DoctorWorkspaceSummary | null;
}

interface KpiCardProps {
  label: string;
  value: string;
  hint: string;
  icon: React.ElementType;
  tone?: 'default' | 'teal' | 'emerald' | 'amber' | 'rose';
  onClick?: () => void;
}

const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'default',
  onClick,
}) => {
  const toneText =
    tone === 'teal'
      ? 'text-teal-600 dark:text-teal-400'
      : tone === 'emerald'
        ? 'text-emerald-600 dark:text-emerald-400'
        : tone === 'amber'
          ? 'text-amber-600 dark:text-amber-400'
          : tone === 'rose'
            ? 'text-rose-600 dark:text-rose-400'
            : 'text-slate-900 dark:text-white';

  const iconColor =
    tone === 'teal'
      ? 'text-teal-600 dark:text-teal-400'
      : tone === 'emerald'
        ? 'text-emerald-600 dark:text-emerald-400'
        : tone === 'amber'
          ? 'text-amber-600 dark:text-amber-400'
          : tone === 'rose'
            ? 'text-rose-600 dark:text-rose-400'
            : 'text-slate-500 dark:text-slate-400';

  const baseClass =
    'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 transition-colors';

  const content = (
    <>
      <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1.5">
        <span className="text-[11px] font-medium truncate pr-2">{label}</span>
        <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} />
      </div>
      <div className={`text-lg font-bold font-mono tabular-nums ${toneText}`}>{value}</div>
      <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">{hint}</div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${baseClass} w-full text-left hover:border-teal-500/60 cursor-pointer`}
      >
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
};

// ============================================================================
// 1. ADMIN EXECUTIVE DASHBOARD
// ============================================================================
export const AdminRoleDashboard: React.FC<RoleDashboardProps> = ({
  metrics,
  charts,
  lowStockMedicines,
  expiringMedicines,
  formatDate,
  onNavigate,
  isLoading,
}) => {
  return (
    <div className="space-y-6">
      {/* Row 1: Core Clinic & Revenue KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3">
        <KpiCard
          label="Total Registered Patients"
          value={metrics.totalPatients.toLocaleString()}
          hint={`+${metrics.newPatientsInRange} new in window`}
          icon={Users}
          tone="teal"
          onClick={() => onNavigate('patients')}
        />
        <KpiCard
          label="Appointments (Window)"
          value={String(metrics.totalAppointments)}
          hint={`${metrics.todayAppointments} scheduled today`}
          icon={Calendar}
          onClick={() => onNavigate('appointments')}
        />
        <KpiCard
          label="Completed Consultations"
          value={String(metrics.completedConsultations)}
          hint={`${metrics.todayConsultations} completed today`}
          icon={Stethoscope}
          onClick={() => onNavigate('consultations')}
        />
        <KpiCard
          label="Pharmacy Sales (Net)"
          value={formatPaiseINR(metrics.pharmacySalesPaise)}
          hint={`${metrics.dispensedItemsCount} units dispensed`}
          icon={Pill}
          tone="emerald"
          onClick={() => onNavigate('pharmacy')}
        />
        <KpiCard
          label="Payments Received (Net)"
          value={formatPaiseINR(metrics.netPaymentsReceivedPaise)}
          hint={`Gross ${formatPaiseINR(metrics.grossPaymentsReceivedPaise)} less refunds`}
          icon={CreditCard}
          tone="teal"
          onClick={() => onNavigate('reports')}
        />
        <KpiCard
          label="Patient Outstanding"
          value={formatPaiseINR(metrics.patientOutstandingPaise)}
          hint={`${metrics.pendingPartialInvoicesCount} unpaid/partial bills`}
          icon={Clock}
          tone="amber"
          onClick={() => onNavigate('salesBilling')}
        />
      </div>

      {/* Row 2: Costs, Payables & Inventory Risk */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiCard
          label="Total Operating Expenses"
          value={formatPaiseINR(metrics.totalExpensesPaise)}
          hint={`OPEX + Paid Payroll (${metrics.pendingExpensesCount} pending)`}
          icon={Wallet}
          tone="rose"
          onClick={() => onNavigate('expenses')}
        />
        <KpiCard
          label="Supplier Outstanding Dues"
          value={formatPaiseINR(metrics.supplierOutstandingPaise)}
          hint={`Paid in window: ${formatPaiseINR(metrics.supplierPaymentsPaise)}`}
          icon={Truck}
          tone="amber"
          onClick={() => onNavigate('suppliers')}
        />
        <KpiCard
          label="Net Operating Cash Balance"
          value={formatPaiseINR(metrics.netOperatingCashBalancePaise)}
          hint="Net Collections minus Approved OPEX/Payroll (non-profit)"
          icon={Receipt}
          tone={metrics.netOperatingCashBalancePaise >= 0 ? 'emerald' : 'rose'}
          onClick={() => onNavigate('reports')}
        />
        <KpiCard
          label="Low-Stock Medicines"
          value={String(metrics.lowStockCount)}
          hint="At or below minimum reorder level"
          icon={AlertTriangle}
          tone={metrics.lowStockCount > 0 ? 'rose' : 'emerald'}
          onClick={() => onNavigate('pharmacy')}
        />
        <KpiCard
          label="Near-Expiry / Expired"
          value={`${metrics.nearExpiryCount} / ${metrics.expiredCount}`}
          hint="Batches <=90 days / already expired"
          icon={Package}
          tone={metrics.nearExpiryCount + metrics.expiredCount > 0 ? 'amber' : 'emerald'}
          onClick={() => onNavigate('medicineInventory')}
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <BarTrendChart
            title="Collections vs Billed Invoices Trend"
            subtitle="Daily actual payment receipts collected vs gross active bills (INR)"
            data={charts.revenueCollectionsTrend}
            primaryLabel="Collected"
            secondaryLabel="Gross Billed"
            primaryColor="#0D9488"
            secondaryColor="#334155"
            valuePrefix="₹"
            isLoading={isLoading}
          />
        </div>
        <BreakdownBarsCard
          title="Payment Method Distribution"
          subtitle="Collected receipts by tender channel (excludes unpaid bills)"
          items={charts.paymentMethodDistribution.map((p) => ({
            label: p.label,
            value: p.value,
            displayValue: p.formatted,
            color: p.color,
          }))}
        />
      </div>

      {/* Department & Inventory Operational Lists (Zero Patient PII) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <BreakdownBarsCard
          title="OPD Visits by Department"
          subtitle="Aggregated active appointments across clinic departments"
          items={metrics.departmentVisits.map((d, idx) => ({
            label: d.department,
            value: d.count,
            displayValue: `${d.count} visits`,
            color: idx % 2 === 0 ? '#0D9488' : '#2563EB',
          }))}
        />

        {/* Low Stock Alert Box */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              <span>Low-Stock Medicines</span>
            </h3>
            <button
              onClick={() => onNavigate('purchases')}
              className="text-xs text-teal-600 dark:text-teal-400 font-semibold hover:underline cursor-pointer"
            >
              Reorder &rarr;
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {lowStockMedicines.slice(0, 5).map((m) => (
              <div key={m.id} className="py-2 flex items-center justify-between gap-2">
                <div className="truncate">
                  <div className="font-semibold text-slate-900 dark:text-white truncate">{m.name}</div>
                  <div className="text-[11px] text-slate-500">{m.rackLocation}</div>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <span className="text-rose-600 dark:text-rose-400 font-bold block">
                    {m.stock} {m.unit}
                  </span>
                  <span className="text-[10px] text-slate-400">Min {m.reorderLevel}</span>
                </div>
              </div>
            ))}
            {lowStockMedicines.length === 0 && (
              <div className="py-6 text-center text-slate-400">All SKUs meet reorder levels.</div>
            )}
          </div>
        </div>

        {/* Expiry Alert Box */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600" />
              <span>Near-Expiry Lots</span>
            </h3>
            <button
              onClick={() => onNavigate('medicineInventory')}
              className="text-xs text-teal-600 dark:text-teal-400 font-semibold hover:underline cursor-pointer"
            >
              Audit Lots &rarr;
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {expiringMedicines.slice(0, 5).map((m) => (
              <div key={m.id} className="py-2 flex items-center justify-between gap-2">
                <div className="truncate">
                  <div className="font-semibold text-slate-900 dark:text-white truncate">{m.name}</div>
                  <div className="text-[11px] text-slate-500 font-mono">{m.batchNumber}</div>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <span className="text-amber-600 dark:text-amber-400 font-semibold block">
                    {formatDate(m.expiryDate)}
                  </span>
                  <span className="text-[10px] text-slate-400">{m.stock} left</span>
                </div>
              </div>
            ))}
            {expiringMedicines.length === 0 && (
              <div className="py-6 text-center text-slate-400">No batches expiring within 90 days.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 2. DOCTOR CLINICAL DASHBOARD
// ============================================================================
export const DoctorRoleDashboard: React.FC<RoleDashboardProps> = ({
  metrics,
  charts,
  appointments,
  onNavigate,
  isLoading,
  doctorWorkspaceSummary,
}) => {
  const todayQueue = appointments.filter((a) => a.date === metrics.todayStr);
  const ws = doctorWorkspaceSummary?.workloadSummary;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Today's Appointments"
          value={String(metrics.todayAppointments)}
          hint={`${metrics.totalAppointments} total in active window`}
          icon={Calendar}
          tone="teal"
          onClick={() => onNavigate('appointments')}
        />
        <KpiCard
          label="Completed Consultations"
          value={String(metrics.completedConsultations)}
          hint={`${metrics.todayConsultations} completed today`}
          icon={CheckCircle2}
          tone="emerald"
          onClick={() => onNavigate('consultations')}
        />
        <KpiCard
          label="Pending Consultations"
          value={String(metrics.pendingConsultations)}
          hint="Scheduled or currently in OPD"
          icon={Clock}
          tone="amber"
          onClick={() => onNavigate('appointments')}
        />
        <KpiCard
          label="Follow-Up Patients"
          value={String(metrics.followUpPatientsCount)}
          hint="Consultations with scheduled follow-up"
          icon={RefreshCw}
          onClick={() => onNavigate('consultations')}
        />
      </div>

      {ws && (
        <div className="bg-white dark:bg-slate-900 border border-teal-200/80 dark:border-teal-900/50 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Stethoscope className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                Doctor Clinical Workspace Queue
              </span>
              {ws.criticalAlertsPendingCount > 0 && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                  {ws.criticalAlertsPendingCount} Critical Result Alert(s)
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('consultations')}
              className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Open Doctor Workspace</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('consultations')}
              className="text-left p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <div className="text-[10px] text-slate-500">Checked-In / Waiting</div>
              <div className="font-mono font-bold text-sm text-teal-700 dark:text-teal-300 tabular-nums">
                {ws.awaitingConsultationCount}
              </div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('consultations')}
              className="text-left p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <div className="text-[10px] text-slate-500">Pending Documentation</div>
              <div className="font-mono font-bold text-sm text-amber-600 dark:text-amber-400 tabular-nums">
                {ws.pendingDocumentationCount}
              </div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('prescriptions')}
              className="text-left p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <div className="text-[10px] text-slate-500">Draft Rx Review</div>
              <div className="font-mono font-bold text-sm text-slate-900 dark:text-white tabular-nums">
                {ws.draftRxReviewCount}
              </div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('laboratory')}
              className="text-left p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <div className="text-[10px] text-slate-500">Pending Lab/Imaging</div>
              <div className="font-mono font-bold text-sm text-rose-600 dark:text-rose-400 tabular-nums">
                {ws.pendingResultReviewCount}
              </div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('consultations')}
              className="text-left p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <div className="text-[10px] text-slate-500">Follow-Ups Due</div>
              <div className="font-mono font-bold text-sm text-slate-900 dark:text-white tabular-nums">
                {ws.dueFollowUpsCount}
              </div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('consultations')}
              className="text-left p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <div className="text-[10px] text-slate-500">Open Closures</div>
              <div className="font-mono font-bold text-sm text-slate-900 dark:text-white tabular-nums">
                {ws.incompleteClosuresCount}
              </div>
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SvgLineTrendChart
          title="Consultation Volume Trend"
          subtitle="Completed clinical consultations over the active date filter"
          data={charts.consultationTrend}
          strokeColor="#0D9488"
        />

        <BreakdownBarsCard
          title="Aggregated Diagnosis Statistics"
          subtitle="Anonymized clinical case mix (no patient identifiers shown)"
          items={metrics.diagnosisStats.map((d, idx) => ({
            label: d.diagnosis,
            value: d.count,
            displayValue: `${d.count} cases`,
            color: idx % 2 === 0 ? '#0D9488' : '#334155',
          }))}
          emptyText="No consultation diagnoses recorded in this date window."
        />
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Today&apos;s OPD Queue ({metrics.todayStr})
            </h3>
            <p className="text-[11px] text-slate-500">
              Token schedule without exposing unrequested patient contact details
            </p>
          </div>
          <button
            onClick={() => onNavigate('consultations')}
            className="text-xs text-teal-600 dark:text-teal-400 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>Open Consultations</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {isLoading ? (
          <div className="h-24 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse" />
        ) : todayQueue.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
            No appointments scheduled for today ({metrics.todayStr}). Adjust filter to review historical consultations.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                  <th className="py-2.5 px-3">Token</th>
                  <th className="py-2.5 px-3">Slot</th>
                  <th className="py-2.5 px-3">Patient ID</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {todayQueue.map((apt) => (
                  <tr key={apt.id}>
                    <td className="py-2.5 px-3 font-mono font-bold">#{apt.tokenNumber}</td>
                    <td className="py-2.5 px-3 font-mono">{apt.time}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-700 dark:text-slate-300">
                      {apt.patientId}
                    </td>
                    <td className="py-2.5 px-3">{apt.type}</td>
                    <td className="py-2.5 px-3 font-semibold">{apt.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 3. RECEPTIONIST FRONT-DESK DASHBOARD
// ============================================================================
export const ReceptionistRoleDashboard: React.FC<RoleDashboardProps> = ({
  metrics,
  charts,
  appointments,
  onNavigate,
}) => {
  const upcomingQueue = appointments
    .filter((a) => a.date >= metrics.todayStr && a.status !== 'Cancelled')
    .slice(0, 8);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <KpiCard
          label="Today's Appointments"
          value={String(metrics.todayAppointments)}
          hint={`Clinic date ${metrics.todayStr}`}
          icon={Calendar}
          tone="teal"
          onClick={() => onNavigate('appointments')}
        />
        <KpiCard
          label="Waiting Queue"
          value={String(metrics.waitingQueueCount)}
          hint="Scheduled & waiting at desk"
          icon={Clock}
          tone="amber"
          onClick={() => onNavigate('appointments')}
        />
        <KpiCard
          label="Checked-In / In OPD"
          value={String(metrics.checkedInCount)}
          hint="Currently in consultation"
          icon={Stethoscope}
          tone="emerald"
          onClick={() => onNavigate('appointments')}
        />
        <KpiCard
          label="New Patient Registrations"
          value={String(metrics.newPatientsInRange)}
          hint={`Total directory: ${metrics.totalPatients}`}
          icon={Users}
          onClick={() => onNavigate('patients')}
        />
        <KpiCard
          label="Upcoming Appointments"
          value={String(metrics.upcomingAppointmentsCount)}
          hint="Scheduled today & forward"
          icon={ClipboardList}
          onClick={() => onNavigate('appointments')}
        />
        <KpiCard
          label="Pending Confirmations"
          value={String(metrics.pendingConfirmationsCount)}
          hint={`${metrics.pendingPartialInvoicesCount} open billing dues`}
          icon={AlertTriangle}
          tone="amber"
          onClick={() => onNavigate('salesBilling')}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <BarTrendChart
          title="Appointment & Completion Trend"
          subtitle="Daily active OPD bookings vs completed visits"
          data={charts.appointmentTrend}
          primaryLabel="Active Bookings"
          secondaryLabel="Completed"
          primaryColor="#0D9488"
          secondaryColor="#16A34A"
        />

        <BreakdownBarsCard
          title="Department Queue Distribution"
          subtitle="Visits split across outpatient departments"
          items={metrics.departmentVisits.map((d, i) => ({
            label: d.department,
            value: d.count,
            displayValue: `${d.count}`,
            color: i % 2 === 0 ? '#0D9488' : '#2563EB',
          }))}
        />
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Upcoming &amp; Active OPD Queue
          </h3>
          <button
            onClick={() => onNavigate('appointments')}
            className="text-xs text-teal-600 dark:text-teal-400 font-semibold hover:underline cursor-pointer"
          >
            Manage Queue &rarr;
          </button>
        </div>

        {upcomingQueue.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
            No upcoming appointments from {metrics.todayStr} onward.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                  <th className="py-2.5 px-3">Token</th>
                  <th className="py-2.5 px-3">Date &amp; Time</th>
                  <th className="py-2.5 px-3">Doctor</th>
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {upcomingQueue.map((apt) => (
                  <tr key={apt.id}>
                    <td className="py-2.5 px-3 font-mono font-bold">#{apt.tokenNumber}</td>
                    <td className="py-2.5 px-3 font-mono">
                      {apt.date} · {apt.time}
                    </td>
                    <td className="py-2.5 px-3">{apt.doctorName}</td>
                    <td className="py-2.5 px-3 text-slate-500">{apt.department}</td>
                    <td className="py-2.5 px-3 font-semibold">{apt.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 4. PHARMACIST INVENTORY & DISPENSING DASHBOARD
// ============================================================================
export const PharmacistRoleDashboard: React.FC<RoleDashboardProps> = ({
  metrics,
  charts,
  lowStockMedicines,
  expiringMedicines,
  expiredMedicines,
  formatDate,
  onNavigate,
}) => {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        <KpiCard
          label="Today's Medicine Sales"
          value={formatPaiseINR(metrics.todayMedicineSalesPaise)}
          hint={`Period: ${formatPaiseINR(metrics.pharmacySalesPaise)}`}
          icon={Pill}
          tone="teal"
          onClick={() => onNavigate('pharmacy')}
        />
        <KpiCard
          label="Medicines in Stock"
          value={`${metrics.inStockSkus} SKUs`}
          hint={`${metrics.totalPhysicalUnits.toLocaleString()} physical units`}
          icon={Package}
          tone="emerald"
          onClick={() => onNavigate('medicineInventory')}
        />
        <KpiCard
          label="Low-Stock Medicines"
          value={String(metrics.lowStockCount)}
          hint="Requires PO reorder"
          icon={AlertTriangle}
          tone={metrics.lowStockCount > 0 ? 'amber' : 'emerald'}
          onClick={() => onNavigate('purchases')}
        />
        <KpiCard
          label="Near-Expiry (<=90d)"
          value={String(metrics.nearExpiryCount)}
          hint="FIFO dispense priority"
          icon={Clock}
          tone={metrics.nearExpiryCount > 0 ? 'amber' : 'emerald'}
          onClick={() => onNavigate('medicineInventory')}
        />
        <KpiCard
          label="Expired Batches"
          value={String(metrics.expiredCount)}
          hint="Quarantine immediately"
          icon={AlertTriangle}
          tone={metrics.expiredCount > 0 ? 'rose' : 'emerald'}
          onClick={() => onNavigate('medicineInventory')}
        />
        <KpiCard
          label="Dispensed Units"
          value={String(metrics.dispensedItemsCount)}
          hint="Active invoice medicine qty"
          icon={CheckCircle2}
          onClick={() => onNavigate('salesBilling')}
        />
        <KpiCard
          label="Stock Inward (PO)"
          value={`+${metrics.inwardReceivedUnits}`}
          hint="Received units in period"
          icon={Truck}
          onClick={() => onNavigate('purchases')}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <BarTrendChart
          title="Medicine Sales Trend"
          subtitle="Daily billed pharmacy medicine revenue in active window (INR)"
          data={charts.medicineSalesTrend}
          primaryLabel="Medicine Sales"
          primaryColor="#0D9488"
          valuePrefix="₹"
        />
        <BreakdownBarsCard
          title="Medicine Stock Health Status"
          subtitle="SKU distribution across healthy, low-stock, near-expiry, and expired lots"
          items={metrics.stockStatusBreakdown.map((s) => ({
            label: s.label,
            value: s.count,
            displayValue: `${s.count} SKUs`,
            color: s.color,
          }))}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Low-Stock Reorder Queue
            </h3>
            <button
              onClick={() => onNavigate('purchases')}
              className="text-xs text-teal-600 dark:text-teal-400 font-semibold hover:underline cursor-pointer"
            >
              Create PO &rarr;
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {lowStockMedicines.map((m) => (
              <div key={m.id} className="py-2 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">{m.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {m.batchNumber} · {m.rackLocation}
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <span className="font-bold text-rose-600 dark:text-rose-400">
                    {m.stock} / Min {m.reorderLevel}
                  </span>
                </div>
              </div>
            ))}
            {lowStockMedicines.length === 0 && (
              <div className="py-6 text-center text-slate-400">No low-stock medicines.</div>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Expired &amp; Near-Expiry Batches
            </h3>
            <button
              onClick={() => onNavigate('medicineInventory')}
              className="text-xs text-teal-600 dark:text-teal-400 font-semibold hover:underline cursor-pointer"
            >
              Inventory Audit &rarr;
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {[...expiredMedicines, ...expiringMedicines].slice(0, 6).map((m) => (
              <div key={m.id} className="py-2 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">{m.name}</div>
                  <div className="text-[11px] text-slate-500 font-mono">Batch {m.batchNumber}</div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <span className="font-semibold text-amber-600 dark:text-amber-400 block">
                    Exp {formatDate(m.expiryDate)}
                  </span>
                  <span className="text-[10px] text-slate-400">{m.stock} units</span>
                </div>
              </div>
            ))}
            {expiredMedicines.length === 0 && expiringMedicines.length === 0 && (
              <div className="py-6 text-center text-slate-400">No expired or expiring batches.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 5. ACCOUNTANT FINANCIAL DASHBOARD
// ============================================================================
export const AccountantRoleDashboard: React.FC<RoleDashboardProps> = ({
  metrics,
  charts,
  onNavigate,
  isLoading,
}) => {
  return (
    <div className="space-y-6">
      <div className="p-3 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
        <Info className="w-4 h-4 text-teal-600 shrink-0" />
        <span>
          <strong>Accounting Rule:</strong> Net Collections = Actual Successful PaymentRecords (
          {formatPaiseINR(metrics.grossPaymentsReceivedPaise)}) minus Approved Refunds (
          {formatPaiseINR(metrics.approvedRefundsPaise)}). Cancelled bills &amp; unpaid invoices are
          excluded from collections.
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Net Payments Received"
          value={formatPaiseINR(metrics.netPaymentsReceivedPaise)}
          hint={`Gross receipts: ${formatPaiseINR(metrics.grossPaymentsReceivedPaise)}`}
          icon={CreditCard}
          tone="teal"
          onClick={() => onNavigate('reports')}
        />
        <KpiCard
          label="Pending & Partial Receivables"
          value={formatPaiseINR(metrics.patientOutstandingPaise)}
          hint={`${metrics.pendingPartialInvoicesCount} open patient invoices`}
          icon={Clock}
          tone="amber"
          onClick={() => onNavigate('salesBilling')}
        />
        <KpiCard
          label="Approved Refunds"
          value={formatPaiseINR(metrics.approvedRefundsPaise)}
          hint={`${metrics.pendingRefundsCount} refunds awaiting approval`}
          icon={RefreshCw}
          tone="rose"
          onClick={() => onNavigate('salesBilling')}
        />
        <KpiCard
          label="Net Operating Cash Balance"
          value={formatPaiseINR(metrics.netOperatingCashBalancePaise)}
          hint="Net Collections minus Approved OPEX & Paid Payroll (not profit)"
          icon={Receipt}
          tone={metrics.netOperatingCashBalancePaise >= 0 ? 'emerald' : 'rose'}
          onClick={() => onNavigate('reports')}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Supplier Payments Made"
          value={formatPaiseINR(metrics.supplierPaymentsPaise)}
          hint="Vendor cash disbursements in window"
          icon={Truck}
          onClick={() => onNavigate('suppliers')}
        />
        <KpiCard
          label="Outstanding Supplier Dues"
          value={formatPaiseINR(metrics.supplierOutstandingPaise)}
          hint="Active Accounts Payable balance"
          icon={AlertTriangle}
          tone="amber"
          onClick={() => onNavigate('suppliers')}
        />
        <KpiCard
          label="Approved Expenses (OPEX)"
          value={formatPaiseINR(metrics.approvedOpexPaise)}
          hint={`${metrics.pendingExpensesCount} awaiting review`}
          icon={Wallet}
          tone="rose"
          onClick={() => onNavigate('expenses')}
        />
        <KpiCard
          label="Paid Staff Payroll"
          value={formatPaiseINR(metrics.paidPayrollPaise)}
          hint="Admin/Accountant restricted ledger"
          icon={Users}
          onClick={() => onNavigate('expenses')}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <BarTrendChart
            title="Collections vs Expenses Trend"
            subtitle="Daily successful patient receipts vs approved OPEX & payroll disbursements (INR)"
            data={charts.revenueCollectionsTrend}
            primaryLabel="Collected"
            secondaryLabel="Gross Billed"
            primaryColor="#0D9488"
            secondaryColor="#475569"
            valuePrefix="₹"
            isLoading={isLoading}
          />
        </div>
        <BreakdownBarsCard
          title="Revenue Channel Separation"
          subtitle="Consultation vs Pharmacy vs Other clinic services collected"
          items={[
            {
              label: 'Doctor Consultations',
              value: metrics.consultationIncomePaise,
              displayValue: formatPaiseINR(metrics.consultationIncomePaise),
              color: '#2563EB',
            },
            {
              label: 'Pharmacy Medicine Sales',
              value: metrics.pharmacySalesPaise,
              displayValue: formatPaiseINR(metrics.pharmacySalesPaise),
              color: '#0D9488',
            },
            {
              label: 'Procedures & Other Services',
              value: metrics.otherServiceIncomePaise,
              displayValue: formatPaiseINR(metrics.otherServiceIncomePaise),
              color: '#16A34A',
            },
          ]}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SvgLineTrendChart
          title="Approved Expense Trajectory"
          subtitle="Daily operating expenses & disbursed payroll (INR)"
          data={charts.expenseTrend}
          strokeColor="#DC2626"
          valuePrefix="₹"
        />
        <BreakdownBarsCard
          title="Payment Method Distribution"
          subtitle="Tender breakdown of actual collected payments"
          items={charts.paymentMethodDistribution.map((p) => ({
            label: p.label,
            value: p.value,
            displayValue: p.formatted,
            color: p.color,
          }))}
        />
      </div>
    </div>
  );
};
