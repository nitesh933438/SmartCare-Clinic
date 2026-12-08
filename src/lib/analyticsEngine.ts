import {
  Appointment,
  BiReportId,
  BillingRefund,
  ClinicModuleId,
  Consultation,
  DatePresetId,
  DoctorSetting,
  Expense,
  Invoice,
  Medicine,
  Patient,
  PaymentRecord,
  PurchaseInvoice,
  PurchaseOrder,
  PurchaseReceipt,
  RolePermissionsMatrix,
  SalaryPayment,
  StaffRole,
  Supplier,
  SupplierPayment,
} from '../types/clinic';
import {
  computeExpenseSummary,
  computeIncomeSummary,
  computeSupplierPayablesPaise,
  formatPaiseINR,
  getInvoicePaidPaise,
  isCancelledInvoice,
  isDateInRange,
  isSuccessfulPayment,
  normalizeExpenseCategory,
  toPaise,
} from './financeMath';
import { hasModulePermission } from './permissions';

export interface AnalyticsFilters {
  preset: DatePresetId;
  startDate: string;
  endDate: string;
  doctor: string;
  department: string;
  medicine: string;
  supplier: string;
  paymentMethod: string;
  status: string;
  search: string;
}

export interface ClinicAnalyticsDataset {
  patients: Patient[];
  appointments: Appointment[];
  consultations: Consultation[];
  medicines: Medicine[];
  invoices: Invoice[];
  payments: PaymentRecord[];
  refunds: BillingRefund[];
  purchases: PurchaseOrder[];
  purchaseReceipts: PurchaseReceipt[];
  purchaseInvoices: PurchaseInvoice[];
  suppliers: Supplier[];
  supplierPayments: SupplierPayment[];
  expenses: Expense[];
  salaryPayments: SalaryPayment[];
  doctors: DoctorSetting[];
}

export interface DateRangeResolved {
  startDate: string;
  endDate: string;
  label: string;
}

export function addDaysToIso(isoDate: string, deltaDays: number): string {
  const clean = (isoDate || '2026-03-07').slice(0, 10);
  const [y, m, d] = clean.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function daysBetweenIso(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.slice(0, 10).split('-').map(Number);
  const [y2, m2, d2] = toIso.slice(0, 10).split('-').map(Number);
  const t1 = Date.UTC(y1 || 2026, (m1 || 1) - 1, d1 || 1);
  const t2 = Date.UTC(y2 || 2026, (m2 || 1) - 1, d2 || 1);
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
}

export function resolveDateRange(
  preset: DatePresetId,
  todayStr: string,
  customStart?: string,
  customEnd?: string
): DateRangeResolved {
  const cleanToday = (todayStr || '2026-03-07').slice(0, 10);
  const [y, m] = cleanToday.split('-').map(Number);

  switch (preset) {
    case 'today':
      return { startDate: cleanToday, endDate: cleanToday, label: `Today (${cleanToday})` };
    case 'yesterday': {
      const yest = addDaysToIso(cleanToday, -1);
      return { startDate: yest, endDate: yest, label: `Yesterday (${yest})` };
    }
    case 'last_7_days': {
      const start = addDaysToIso(cleanToday, -6);
      return { startDate: start, endDate: cleanToday, label: `Last 7 Days (${start} to ${cleanToday})` };
    }
    case 'last_30_days': {
      const start = addDaysToIso(cleanToday, -29);
      return { startDate: start, endDate: cleanToday, label: `Last 30 Days (${start} to ${cleanToday})` };
    }
    case 'this_month': {
      const start = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-01`;
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const end = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      return { startDate: start, endDate: end, label: `This Month (${start} to ${end})` };
    }
    case 'previous_month': {
      const prevDt = new Date(Date.UTC(y, m - 2, 1));
      const py = prevDt.getUTCFullYear();
      const pm = prevDt.getUTCMonth() + 1;
      const lastDay = new Date(Date.UTC(py, pm, 0)).getUTCDate();
      const start = `${String(py).padStart(4, '0')}-${String(pm).padStart(2, '0')}-01`;
      const end = `${String(py).padStart(4, '0')}-${String(pm).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      return { startDate: start, endDate: end, label: `Previous Month (${start} to ${end})` };
    }
    case 'custom': {
      let s = (customStart || addDaysToIso(cleanToday, -29)).slice(0, 10);
      let e = (customEnd || cleanToday).slice(0, 10);
      if (s > e) {
        const tmp = s;
        s = e;
        e = tmp;
      }
      return { startDate: s, endDate: e, label: `${s} to ${e}` };
    }
  }
}

export function maskPhoneNumber(phone?: string): string {
  if (!phone) return '—';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '••••';
  return `•••••${digits.slice(-4)}`;
}

export function getAgeBand(age: number): string {
  if (age < 12) return '0–11 yrs (Pediatric)';
  if (age < 18) return '12–17 yrs (Adolescent)';
  if (age < 35) return '18–34 yrs (Adult)';
  if (age < 60) return '35–59 yrs (Middle Age)';
  return '60+ yrs (Senior)';
}

export interface ReportMetadata {
  id: BiReportId;
  number: string;
  group: 'Clinical & OPD' | 'Pharmacy & Procurement' | 'Billing & Treasury' | 'Management';
  title: string;
  description: string;
  calculationNote: string;
  allowedRoles: StaffRole[];
  requiredModule: ClinicModuleId;
}

export const REPORT_CATALOG_16: ReportMetadata[] = [
  {
    id: 'patient_registration',
    number: '01',
    group: 'Clinical & OPD',
    title: 'Patient Registration Report',
    description: 'New patient registrations by age band, gender, and chronic flags (PII masked).',
    calculationNote: 'Counts distinct registered Patient IDs within the active registration date range.',
    allowedRoles: ['Admin', 'Doctor', 'Receptionist'],
    requiredModule: 'patients',
  },
  {
    id: 'patient_visit',
    number: '02',
    group: 'Clinical & OPD',
    title: 'Patient Visit Report',
    description: 'Outpatient visit log across appointments and follow-up encounters.',
    calculationNote: 'Aggregates completed/scheduled visits & consultation encounters by date and department.',
    allowedRoles: ['Admin', 'Doctor', 'Receptionist'],
    requiredModule: 'appointments',
  },
  {
    id: 'appointment',
    number: '03',
    group: 'Clinical & OPD',
    title: 'Appointment Report',
    description: 'Scheduled, in-consultation, completed, and cancelled OPD bookings.',
    calculationNote: 'Counts appointments by status, doctor, department, and type (cancelled excluded from completion rate).',
    allowedRoles: ['Admin', 'Doctor', 'Receptionist'],
    requiredModule: 'appointments',
  },
  {
    id: 'consultation',
    number: '04',
    group: 'Clinical & OPD',
    title: 'Consultation Report',
    description: 'Doctor OPD consultations, diagnosis categories, and follow-up plans.',
    calculationNote: 'Restricted to clinical roles (Admin & Doctor); counts recorded consultations in period.',
    allowedRoles: ['Admin', 'Doctor'],
    requiredModule: 'consultations',
  },
  {
    id: 'prescription',
    number: '05',
    group: 'Clinical & OPD',
    title: 'Prescription Report',
    description: 'Electronic prescription orders and prescribed medicine counts.',
    calculationNote: 'Derived from doctor-validated Rx items per consultation without exposing phone/address PII.',
    allowedRoles: ['Admin', 'Doctor', 'Pharmacist'],
    requiredModule: 'prescriptions',
  },
  {
    id: 'medicine_sales',
    number: '06',
    group: 'Pharmacy & Procurement',
    title: 'Medicine Sales Report',
    description: 'Itemized pharmacy medicine dispense sales excluding cancelled invoices.',
    calculationNote: 'Sums medicine line items from active (non-cancelled) invoices; net revenue reflects actual paid receipts.',
    allowedRoles: ['Admin', 'Pharmacist', 'Accountant', 'Receptionist'],
    requiredModule: 'salesBilling',
  },
  {
    id: 'medicine_stock',
    number: '07',
    group: 'Pharmacy & Procurement',
    title: 'Medicine Stock Report',
    description: 'Current SKU stock balances, reorder thresholds, and cost/retail valuation.',
    calculationNote: 'Evaluates live physical stock vs reorderLevel using integer-paise unit cost & selling price.',
    allowedRoles: ['Admin', 'Pharmacist', 'Accountant'],
    requiredModule: 'medicineInventory',
  },
  {
    id: 'expiry',
    number: '08',
    group: 'Pharmacy & Procurement',
    title: 'Expiry & Batch Risk Report',
    description: 'Batch expiry schedule flagging expired, critical (<=30d), and near-expiry (<=90d) lots.',
    calculationNote: 'Compares batch expiryDate against clinic timezone today; calculates stock value at risk.',
    allowedRoles: ['Admin', 'Pharmacist', 'Accountant'],
    requiredModule: 'medicineInventory',
  },
  {
    id: 'purchase',
    number: '09',
    group: 'Pharmacy & Procurement',
    title: 'Purchase Report',
    description: 'Purchase orders and supplier procurement commitments.',
    calculationNote: 'Lists POs within date window (excluding Cancelled POs from committed procurement totals).',
    allowedRoles: ['Admin', 'Pharmacist', 'Accountant'],
    requiredModule: 'purchases',
  },
  {
    id: 'supplier',
    number: '10',
    group: 'Pharmacy & Procurement',
    title: 'Supplier Report',
    description: 'Vendor directory, credit terms, purchase invoice totals, payments made, and balance due.',
    calculationNote: 'Reconciles supplier opening balance, billed purchase invoices, and supplier disbursements.',
    allowedRoles: ['Admin', 'Pharmacist', 'Accountant'],
    requiredModule: 'suppliers',
  },
  {
    id: 'invoice',
    number: '11',
    group: 'Billing & Treasury',
    title: 'Invoice Report',
    description: 'Billed invoices vs actual collected payments and outstanding patient balances.',
    calculationNote: 'Cancelled invoices excluded from billed totals; paid amount derived from successful PaymentRecords.',
    allowedRoles: ['Admin', 'Accountant', 'Receptionist', 'Pharmacist'],
    requiredModule: 'salesBilling',
  },
  {
    id: 'payment',
    number: '12',
    group: 'Billing & Treasury',
    title: 'Payment Report',
    description: 'Actual successful patient payment receipts across Cash, UPI, Card, and Bank Transfer.',
    calculationNote: 'Counts only successful PaymentRecords deduplicated by ID (never double-counted with invoices).',
    allowedRoles: ['Admin', 'Accountant', 'Receptionist'],
    requiredModule: 'salesBilling',
  },
  {
    id: 'refund',
    number: '13',
    group: 'Billing & Treasury',
    title: 'Refund Report',
    description: 'Credit notes & patient refunds with approval status.',
    calculationNote: 'Only Approved refunds reduce Net Collections; Pending and Rejected refunds are tracked separately.',
    allowedRoles: ['Admin', 'Accountant', 'Receptionist', 'Pharmacist'],
    requiredModule: 'salesBilling',
  },
  {
    id: 'expense',
    number: '14',
    group: 'Billing & Treasury',
    title: 'Expense Report',
    description: 'Clinic operating expenses and category breakdown (plus payroll for Admin/Accountant).',
    calculationNote: 'Operating Expense totals strictly count Approved expenses (excluding Draft/Pending/Rejected/Cancelled).',
    allowedRoles: ['Admin', 'Accountant'],
    requiredModule: 'expenses',
  },
  {
    id: 'cash_flow',
    number: '15',
    group: 'Management',
    title: 'Cash Flow Report',
    description: 'Cash inflows (successful payments) less approved refunds, OPEX, supplier payments & payroll.',
    calculationNote: 'Net Cash Flow = Gross Payments Collected - Approved Refunds - Approved OPEX - Supplier Payments - Paid Payroll.',
    allowedRoles: ['Admin', 'Accountant'],
    requiredModule: 'reports',
  },
  {
    id: 'financial_summary',
    number: '16',
    group: 'Management',
    title: 'Financial Management Summary',
    description: 'Consolidated management summary separating consultation, pharmacy, receivables, payables & OPEX.',
    calculationNote: 'Collections are NOT labeled as profit. Net Collections = Successful Payments - Approved Refunds. Operating Balance = Net Collections - Approved OPEX - Paid Payroll.',
    allowedRoles: ['Admin', 'Accountant'],
    requiredModule: 'reports',
  },
];

export function canRoleAccessReport(
  role: StaffRole | undefined,
  reportId: BiReportId,
  rolePermissions?: RolePermissionsMatrix
): boolean {
  if (!role) return false;
  if (rolePermissions && !hasModulePermission(rolePermissions, role, 'reports', 'view')) {
    return false;
  }
  const meta = REPORT_CATALOG_16.find((r) => r.id === reportId);
  if (!meta) return false;
  if (!meta.allowedRoles.includes(role)) return false;
  if (rolePermissions && !hasModulePermission(rolePermissions, role, meta.requiredModule, 'view')) {
    return false;
  }
  return true;
}

export function canRoleExportReport(
  role: StaffRole | undefined,
  reportId: BiReportId,
  rolePermissions?: RolePermissionsMatrix
): boolean {
  if (!role) return false;
  if (!canRoleAccessReport(role, reportId, rolePermissions)) return false;
  if (rolePermissions) {
    return hasModulePermission(rolePermissions, role, 'reports', 'export');
  }
  return role === 'Admin' || role === 'Accountant';
}

export function getPermittedReportsForRole(
  role: StaffRole | undefined,
  rolePermissions?: RolePermissionsMatrix
): ReportMetadata[] {
  return REPORT_CATALOG_16.filter((r) => canRoleAccessReport(role, r.id, rolePermissions));
}

// ============================================================================
// ROLE-BASED DASHBOARD COMPUTATION (100% REAL DATA, ZERO FAKE STATS / NO PII)
// ============================================================================

export interface RoleDashboardMetrics {
  role: StaffRole;
  todayStr: string;
  periodLabel: string;
  // Admin & shared
  totalPatients: number;
  newPatientsInRange: number;
  totalAppointments: number;
  todayAppointments: number;
  completedConsultations: number;
  todayConsultations: number;
  pendingConsultations: number;
  followUpPatientsCount: number;
  waitingQueueCount: number;
  checkedInCount: number;
  upcomingAppointmentsCount: number;
  pendingConfirmationsCount: number;
  // Pharmacy
  pharmacySalesPaise: number;
  todayMedicineSalesPaise: number;
  inStockSkus: number;
  totalPhysicalUnits: number;
  lowStockCount: number;
  nearExpiryCount: number;
  expiredCount: number;
  dispensedItemsCount: number;
  inwardReceivedUnits: number;
  // Financial (integer paise)
  grossBilledPaise: number;
  grossPaymentsReceivedPaise: number;
  approvedRefundsPaise: number;
  netPaymentsReceivedPaise: number;
  consultationIncomePaise: number;
  otherServiceIncomePaise: number;
  patientOutstandingPaise: number;
  pendingPartialInvoicesCount: number;
  pendingRefundsCount: number;
  totalExpensesPaise: number;
  approvedOpexPaise: number;
  pendingExpensesCount: number;
  paidPayrollPaise: number;
  supplierPaymentsPaise: number;
  supplierOutstandingPaise: number;
  netOperatingCashBalancePaise: number;
  // Aggregated non-PII tables for dashboards
  diagnosisStats: Array<{ diagnosis: string; count: number; percent: number }>;
  stockStatusBreakdown: Array<{ label: string; count: number; color: string }>;
  paymentMethodBreakdown: Array<{ mode: string; paise: number; percent: number }>;
  departmentVisits: Array<{ department: string; count: number; percent: number }>;
}

export function computeRoleDashboardData(params: {
  role: StaffRole;
  todayStr: string;
  startDate: string;
  endDate: string;
  periodLabel: string;
  data: ClinicAnalyticsDataset;
  canViewPayroll: boolean;
  doctorFilterName?: string;
}): RoleDashboardMetrics {
  const { role, todayStr, startDate, endDate, periodLabel, data, canViewPayroll, doctorFilterName } =
    params;

  const isDoctorScoped = role === 'Doctor' && Boolean(doctorFilterName);

  const visibleAppointments = data.appointments.filter((a) =>
    isDoctorScoped
      ? a.doctorName.toLowerCase() === (doctorFilterName || '').toLowerCase()
      : true
  );
  const rangedAppointments = visibleAppointments.filter((a) =>
    isDateInRange(a.date, startDate, endDate)
  );
  const todayAppointmentsList = visibleAppointments.filter((a) => a.date === todayStr);

  const visibleConsultations = data.consultations.filter((c) =>
    isDoctorScoped
      ? c.doctorName.toLowerCase() === (doctorFilterName || '').toLowerCase()
      : true
  );
  const rangedConsultations = visibleConsultations.filter((c) =>
    isDateInRange(c.date, startDate, endDate)
  );

  const newPatientsInRange = data.patients.filter((p) =>
    isDateInRange(p.registrationDate, startDate, endDate)
  ).length;

  const incomeRange = computeIncomeSummary(
    data.invoices,
    data.payments,
    data.refunds,
    startDate,
    endDate
  );
  const incomeToday = computeIncomeSummary(
    data.invoices,
    data.payments,
    data.refunds,
    todayStr,
    todayStr
  );
  const incomeAllTime = computeIncomeSummary(data.invoices, data.payments, data.refunds);

  const expenseRange = computeExpenseSummary(
    data.expenses,
    canViewPayroll ? data.salaryPayments : [],
    data.supplierPayments,
    startDate,
    endDate
  );

  const supplierOutstandingPaise = computeSupplierPayablesPaise(
    data.suppliers,
    data.purchaseInvoices
  );

  // Stock & expiry breakdown using todayStr
  let expiredCount = 0;
  let nearExpiryCount = 0;
  let lowStockCount = 0;
  let healthyCount = 0;
  let inStockSkus = 0;
  let totalPhysicalUnits = 0;

  for (const med of data.medicines) {
    totalPhysicalUnits += med.stock;
    if (med.stock > 0) inStockSkus += 1;
    const daysLeft = daysBetweenIso(todayStr, med.expiryDate);
    if (daysLeft < 0) expiredCount += 1;
    else if (daysLeft <= 90) nearExpiryCount += 1;

    if (med.stock <= med.reorderLevel) lowStockCount += 1;
    else if (daysLeft > 90) healthyCount += 1;
  }

  // Dispensed quantity from active invoices in range
  const dispensedItemsCount = data.invoices
    .filter((inv) => !isCancelledInvoice(inv) && isDateInRange(inv.date, startDate, endDate))
    .reduce((sum, inv) => sum + inv.items.reduce((s, it) => s + it.quantity, 0), 0);

  const inwardReceivedUnits = data.purchases
    .filter((po) => po.status !== 'Cancelled' && isDateInRange(po.date, startDate, endDate))
    .reduce(
      (sum, po) => sum + po.items.reduce((s, it) => s + (it.receivedQuantity || 0), 0),
      0
    );

  // Aggregated diagnosis stats (strictly NO patient identifiers)
  const diagMap = new Map<string, number>();
  for (const c of rangedConsultations) {
    const label = (c.diagnosis || 'General Review').split(/[.(]/)[0].trim() || 'General Review';
    diagMap.set(label, (diagMap.get(label) || 0) + 1);
  }
  const totalDiag = Math.max(1, rangedConsultations.length);
  const diagnosisStats = Array.from(diagMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([diagnosis, count]) => ({
      diagnosis,
      count,
      percent: Math.round((count / totalDiag) * 100),
    }));

  // Department visit counts (no PII)
  const deptMap = new Map<string, number>();
  for (const a of rangedAppointments) {
    if (a.status === 'Cancelled') continue;
    const dept = a.department || 'General OPD';
    deptMap.set(dept, (deptMap.get(dept) || 0) + 1);
  }
  const totalDeptVisits = Math.max(
    1,
    Array.from(deptMap.values()).reduce((a, b) => a + b, 0)
  );
  const departmentVisits = Array.from(deptMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([department, count]) => ({
      department,
      count,
      percent: Math.round((count / totalDeptVisits) * 100),
    }));

  // Payment method distribution
  const modes = ['UPI', 'Cash', 'Card', 'Bank Transfer'];
  const totalModePaise = Math.max(
    1,
    modes.reduce((s, m) => s + (incomeRange.paymentMethodBreakdownPaise[m] || 0), 0)
  );
  const paymentMethodBreakdown = modes.map((mode) => {
    const paise = incomeRange.paymentMethodBreakdownPaise[mode] || 0;
    return {
      mode,
      paise,
      percent: Math.round((paise / totalModePaise) * 100),
    };
  });

  const pendingPartialInvoicesCount = data.invoices.filter(
    (inv) =>
      !isCancelledInvoice(inv) &&
      (inv.paymentStatus === 'Pending' || inv.paymentStatus === 'Partial')
  ).length;

  const pendingRefundsCount = data.refunds.filter((r) => r.status === 'Pending').length;
  const pendingExpensesCount = data.expenses.filter(
    (e) => (e.status || 'Approved') === 'Pending Approval'
  ).length;

  const netOperatingCashBalancePaise =
    incomeRange.breakdown.netCollectedPaise - expenseRange.totalOperatingExpensePaise;

  return {
    role,
    todayStr,
    periodLabel,
    totalPatients: data.patients.length,
    newPatientsInRange,
    totalAppointments: rangedAppointments.filter((a) => a.status !== 'Cancelled').length,
    todayAppointments: todayAppointmentsList.filter((a) => a.status !== 'Cancelled').length,
    completedConsultations: rangedConsultations.length,
    todayConsultations: visibleConsultations.filter((c) => c.date === todayStr).length,
    pendingConsultations: todayAppointmentsList.filter(
      (a) => a.status === 'Scheduled' || a.status === 'In Consultation'
    ).length,
    followUpPatientsCount: rangedConsultations.filter((c) => c.followUpDays > 0).length,
    waitingQueueCount: todayAppointmentsList.filter((a) => a.status === 'Scheduled').length,
    checkedInCount: todayAppointmentsList.filter((a) => a.status === 'In Consultation').length,
    upcomingAppointmentsCount: visibleAppointments.filter(
      (a) => a.date >= todayStr && a.status === 'Scheduled'
    ).length,
    pendingConfirmationsCount:
      visibleAppointments.filter((a) => a.status === 'Scheduled').length,
    pharmacySalesPaise: incomeRange.breakdown.pharmacyPaise,
    todayMedicineSalesPaise: incomeToday.breakdown.pharmacyPaise,
    inStockSkus,
    totalPhysicalUnits,
    lowStockCount,
    nearExpiryCount,
    expiredCount,
    dispensedItemsCount,
    inwardReceivedUnits,
    grossBilledPaise: incomeRange.breakdown.grossBilledPaise,
    grossPaymentsReceivedPaise: incomeRange.breakdown.grossCollectedPaise,
    approvedRefundsPaise: incomeRange.breakdown.approvedRefundsPaise,
    netPaymentsReceivedPaise: incomeRange.breakdown.netCollectedPaise,
    consultationIncomePaise: incomeRange.breakdown.consultationPaise,
    otherServiceIncomePaise:
      incomeRange.breakdown.proceduresPaise +
      incomeRange.breakdown.diagnosticsPaise +
      incomeRange.breakdown.otherIncomePaise,
    patientOutstandingPaise: incomeAllTime.breakdown.patientOutstandingPaise,
    pendingPartialInvoicesCount,
    pendingRefundsCount,
    totalExpensesPaise: expenseRange.totalOperatingExpensePaise,
    approvedOpexPaise: expenseRange.approvedOpexPaise,
    pendingExpensesCount,
    paidPayrollPaise: expenseRange.paidSalaryPaise,
    supplierPaymentsPaise: expenseRange.supplierPaymentsPaise,
    supplierOutstandingPaise,
    netOperatingCashBalancePaise,
    diagnosisStats,
    stockStatusBreakdown: [
      { label: 'Healthy Stock', count: healthyCount, color: '#16A34A' },
      { label: 'Low Stock (<= Min)', count: lowStockCount, color: '#D97706' },
      { label: 'Near Expiry (<=90d)', count: nearExpiryCount, color: '#0D9488' },
      { label: 'Expired', count: expiredCount, color: '#DC2626' },
    ],
    paymentMethodBreakdown,
    departmentVisits,
  };
}

// ============================================================================
// DYNAMIC CHARTS & TRENDS (REACT TO ACTIVE FILTERS, ZERO FAKE OFFSETS)
// ============================================================================

export interface TrendPoint {
  date: string;
  label: string;
  primary: number;
  secondary?: number;
}

export interface AnalyticsChartsBundle {
  patientRegistrationTrend: TrendPoint[];
  appointmentTrend: TrendPoint[];
  consultationTrend: TrendPoint[];
  medicineSalesTrend: TrendPoint[];
  revenueCollectionsTrend: TrendPoint[];
  expenseTrend: TrendPoint[];
  purchaseTrend: TrendPoint[];
  paymentMethodDistribution: Array<{ label: string; value: number; formatted: string; color: string }>;
  medicineStockStatus: Array<{ label: string; count: number; color: string }>;
}

function buildSortedDateBuckets(dates: string[]): string[] {
  const unique = Array.from(new Set(dates.filter(Boolean).map((d) => d.slice(0, 10))));
  return unique.sort((a, b) => a.localeCompare(b));
}

export function computeAnalyticsCharts(params: {
  filters: AnalyticsFilters;
  data: ClinicAnalyticsDataset;
  todayStr: string;
  canViewPayroll: boolean;
}): AnalyticsChartsBundle {
  const { filters, data, todayStr, canViewPayroll } = params;
  const { startDate, endDate, doctor, department, medicine, supplier, paymentMethod, status } =
    filters;

  const matchesDoc = (docName?: string) =>
    doctor === 'all' || (docName || '').toLowerCase() === doctor.toLowerCase();
  const matchesDept = (deptName?: string) =>
    department === 'all' || (deptName || '').toLowerCase() === department.toLowerCase();
  const matchesStatus = (itemStatus?: string) =>
    status === 'all' || (itemStatus || '').toLowerCase() === status.toLowerCase();

  const filteredPatients = data.patients.filter((p) =>
    isDateInRange(p.registrationDate, startDate, endDate)
  );
  const filteredAppointments = data.appointments.filter(
    (a) =>
      isDateInRange(a.date, startDate, endDate) &&
      matchesDoc(a.doctorName) &&
      matchesDept(a.department) &&
      matchesStatus(a.status)
  );
  const filteredConsultations = data.consultations.filter(
    (c) => isDateInRange(c.date, startDate, endDate) && matchesDoc(c.doctorName)
  );

  const filteredInvoices = data.invoices.filter((inv) => {
    if (isCancelledInvoice(inv)) return false;
    if (!isDateInRange(inv.date, startDate, endDate)) return false;
    if (doctor !== 'all' && (inv.doctorName || '').toLowerCase() !== doctor.toLowerCase()) {
      return false;
    }
    if (paymentMethod !== 'all' && inv.paymentMode !== paymentMethod) return false;
    if (status !== 'all' && inv.paymentStatus.toLowerCase() !== status.toLowerCase()) return false;
    if (
      medicine !== 'all' &&
      !inv.items.some((it) => it.medicineId === medicine || it.medicineName === medicine)
    ) {
      return false;
    }
    return true;
  });

  const filteredInvoiceIds = new Set(filteredInvoices.map((i) => i.id));
  const filteredPayments = data.payments.filter((p) => {
    if (!isSuccessfulPayment(p)) return false;
    const pDate = p.date || p.timestamp.slice(0, 10);
    if (!isDateInRange(pDate, startDate, endDate)) return false;
    if (paymentMethod !== 'all' && p.paymentMode !== paymentMethod) return false;
    if (doctor !== 'all' || medicine !== 'all') {
      if (!filteredInvoiceIds.has(p.invoiceId)) return false;
    }
    return true;
  });

  const filteredExpenses = data.expenses.filter(
    (e) =>
      (e.status || 'Approved') === 'Approved' &&
      isDateInRange(e.date, startDate, endDate) &&
      (paymentMethod === 'all' || e.paymentMode === paymentMethod)
  );

  const filteredPurchases = data.purchases.filter(
    (po) =>
      po.status !== 'Cancelled' &&
      isDateInRange(po.date, startDate, endDate) &&
      (supplier === 'all' || po.supplierId === supplier) &&
      (medicine === 'all' || po.items.some((it) => it.medicineId === medicine))
  );

  const regDates = buildSortedDateBuckets(filteredPatients.map((p) => p.registrationDate));
  const patientRegistrationTrend: TrendPoint[] = regDates.map((d) => ({
    date: d,
    label: d.slice(5),
    primary: filteredPatients.filter((p) => p.registrationDate.slice(0, 10) === d).length,
  }));

  const aptDates = buildSortedDateBuckets(filteredAppointments.map((a) => a.date));
  const appointmentTrend: TrendPoint[] = aptDates.map((d) => {
    const dayApts = filteredAppointments.filter((a) => a.date.slice(0, 10) === d);
    return {
      date: d,
      label: d.slice(5),
      primary: dayApts.filter((a) => a.status !== 'Cancelled').length,
      secondary: dayApts.filter((a) => a.status === 'Completed').length,
    };
  });

  const conDates = buildSortedDateBuckets(filteredConsultations.map((c) => c.date));
  const consultationTrend: TrendPoint[] = conDates.map((d) => ({
    date: d,
    label: d.slice(5),
    primary: filteredConsultations.filter((c) => c.date.slice(0, 10) === d).length,
  }));

  const revDates = buildSortedDateBuckets([
    ...filteredInvoices.map((i) => i.date),
    ...filteredPayments.map((p) => p.date || p.timestamp.slice(0, 10)),
  ]);
  const medicineSalesTrend: TrendPoint[] = revDates.map((d) => {
    const medTotalPaise = filteredInvoices
      .filter((i) => i.date.slice(0, 10) === d)
      .reduce(
        (s, inv) =>
          s +
          inv.items
            .filter(
              (it) =>
                medicine === 'all' || it.medicineId === medicine || it.medicineName === medicine
            )
            .reduce((isum, it) => isum + toPaise(it.total), 0),
        0
      );
    return {
      date: d,
      label: d.slice(5),
      primary: Math.round(medTotalPaise / 100),
    };
  });

  const revenueCollectionsTrend: TrendPoint[] = revDates.map((d) => {
    const billedPaise = filteredInvoices
      .filter((i) => i.date.slice(0, 10) === d)
      .reduce((s, i) => s + toPaise(i.grandTotal), 0);
    const collectedPaise = filteredPayments
      .filter((p) => (p.date || p.timestamp.slice(0, 10)) === d)
      .reduce((s, p) => s + toPaise(p.amount), 0);
    return {
      date: d,
      label: d.slice(5),
      primary: Math.round(collectedPaise / 100),
      secondary: Math.round(billedPaise / 100),
    };
  });

  const expDates = buildSortedDateBuckets([
    ...filteredExpenses.map((e) => e.date),
    ...(canViewPayroll
      ? data.salaryPayments
          .filter((s) => s.paymentStatus === 'Paid' && isDateInRange(s.paymentDate, startDate, endDate))
          .map((s) => s.paymentDate)
      : []),
  ]);
  const expenseTrend: TrendPoint[] = expDates.map((d) => {
    const opexPaise = filteredExpenses
      .filter((e) => e.date.slice(0, 10) === d)
      .reduce((s, e) => s + toPaise(e.amount), 0);
    const salPaise = canViewPayroll
      ? data.salaryPayments
          .filter((sal) => sal.paymentStatus === 'Paid' && sal.paymentDate.slice(0, 10) === d)
          .reduce((s, sal) => s + toPaise(sal.netAmount), 0)
      : 0;
    return {
      date: d,
      label: d.slice(5),
      primary: Math.round((opexPaise + salPaise) / 100),
    };
  });

  const poDates = buildSortedDateBuckets(filteredPurchases.map((po) => po.date));
  const purchaseTrend: TrendPoint[] = poDates.map((d) => {
    const totalPaise = filteredPurchases
      .filter((po) => po.date.slice(0, 10) === d)
      .reduce((s, po) => s + toPaise(po.totalAmount), 0);
    return {
      date: d,
      label: d.slice(5),
      primary: Math.round(totalPaise / 100),
    };
  });

  const modeColors: Record<string, string> = {
    UPI: '#0D9488',
    Cash: '#16A34A',
    Card: '#2563EB',
    'Bank Transfer': '#475569',
  };
  const modeTotals: Record<string, number> = { UPI: 0, Cash: 0, Card: 0, 'Bank Transfer': 0 };
  for (const p of filteredPayments) {
    modeTotals[p.paymentMode] = (modeTotals[p.paymentMode] || 0) + toPaise(p.amount);
  }
  const paymentMethodDistribution = Object.entries(modeTotals).map(([label, paise]) => ({
    label,
    value: Math.round(paise / 100),
    formatted: formatPaiseINR(paise),
    color: modeColors[label] || '#64748B',
  }));

  let expired = 0;
  let nearExpiry = 0;
  let lowStock = 0;
  let healthy = 0;
  const filteredMeds = data.medicines.filter(
    (m) => medicine === 'all' || m.id === medicine || m.name === medicine
  );
  for (const med of filteredMeds) {
    const days = daysBetweenIso(todayStr, med.expiryDate);
    if (days < 0) expired += 1;
    else if (days <= 90) nearExpiry += 1;
    if (med.stock <= med.reorderLevel) lowStock += 1;
    else if (days > 90) healthy += 1;
  }

  return {
    patientRegistrationTrend,
    appointmentTrend,
    consultationTrend,
    medicineSalesTrend,
    revenueCollectionsTrend,
    expenseTrend,
    purchaseTrend,
    paymentMethodDistribution,
    medicineStockStatus: [
      { label: 'Healthy', count: healthy, color: '#16A34A' },
      { label: 'Low Stock', count: lowStock, color: '#D97706' },
      { label: 'Near Expiry (<=90d)', count: nearExpiry, color: '#0D9488' },
      { label: 'Expired', count: expired, color: '#DC2626' },
    ],
  };
}

// ============================================================================
// 16 DETAILED REPORTS BUILDER
// ============================================================================

export interface BuiltReportResult {
  id: BiReportId;
  title: string;
  subtitle: string;
  calculationFormula: string;
  dateRangeLabel: string;
  headers: string[];
  rows: string[][];
  summaryCards: Array<{ label: string; value: string; hint?: string }>;
  accessDenied: boolean;
  deniedReason?: string;
}

export function buildDetailedReport(params: {
  reportId: BiReportId;
  role: StaffRole | undefined;
  rolePermissions?: RolePermissionsMatrix;
  filters: AnalyticsFilters;
  dateRangeLabel: string;
  todayStr: string;
  data: ClinicAnalyticsDataset;
}): BuiltReportResult {
  const { reportId, role, rolePermissions, filters, dateRangeLabel, todayStr, data } = params;
  const meta = REPORT_CATALOG_16.find((r) => r.id === reportId)!;

  if (!canRoleAccessReport(role, reportId, rolePermissions)) {
    return {
      id: reportId,
      title: meta?.title || 'Restricted Report',
      subtitle: 'Access restricted by clinic role permissions.',
      calculationFormula: '',
      dateRangeLabel,
      headers: [],
      rows: [],
      summaryCards: [],
      accessDenied: true,
      deniedReason: `Role "${role || 'Unknown'}" is not authorized to view ${meta?.title || reportId}.`,
    };
  }

  const { startDate, endDate, doctor, department, medicine, supplier, paymentMethod, status, search } =
    filters;
  const q = search.trim().toLowerCase();
  const canViewPayroll = role === 'Admin' || role === 'Accountant';

  const rowMatchesSearch = (cells: string[]) =>
    !q || cells.some((c) => c.toLowerCase().includes(q));

  switch (reportId) {
    case 'patient_registration': {
      const matched = data.patients.filter((p) => {
        if (!isDateInRange(p.registrationDate, startDate, endDate)) return false;
        return rowMatchesSearch([p.patientId, p.gender, p.bloodGroup, getAgeBand(p.age)]);
      });
      const maleCount = matched.filter((p) => p.gender === 'Male').length;
      const femaleCount = matched.filter((p) => p.gender === 'Female').length;
      const rows = matched.map((p) => [
        p.patientId,
        p.registrationDate,
        getAgeBand(p.age),
        p.gender,
        p.bloodGroup,
        String(p.chronicConditions?.length || 0),
        maskPhoneNumber(p.phone),
      ]);
      return {
        id: reportId,
        title: meta.title,
        subtitle: `${meta.description} (Contact numbers masked for privacy.)`,
        calculationFormula: meta.calculationNote,
        dateRangeLabel,
        headers: ['Patient ID', 'Reg Date', 'Age Band', 'Gender', 'Blood Group', 'Conditions Flagged', 'Masked Contact'],
        rows,
        summaryCards: [
          { label: 'New Registrations', value: String(matched.length) },
          { label: 'Total Clinic Patients', value: String(data.patients.length) },
          { label: 'Male / Female', value: `${maleCount} / ${femaleCount}` },
          { label: 'Chronic Follow-up Flags', value: String(matched.filter((p) => (p.chronicConditions?.length || 0) > 0).length) },
        ],
        accessDenied: false,
      };
    }

    case 'patient_visit': {
      const matched = data.appointments.filter((a) => {
        if (!isDateInRange(a.date, startDate, endDate)) return false;
        if (doctor !== 'all' && a.doctorName.toLowerCase() !== doctor.toLowerCase()) return false;
        if (department !== 'all' && a.department.toLowerCase() !== department.toLowerCase()) return false;
        if (status !== 'all' && a.status.toLowerCase() !== status.toLowerCase()) return false;
        return rowMatchesSearch([a.id, a.patientId, a.doctorName, a.department, a.type, a.status]);
      });
      const rows = matched.map((a) => [
        a.id.toUpperCase(),
        a.date,
        a.patientId,
        a.doctorName,
        a.department,
        a.type,
        a.status,
      ]);
      return {
        id: reportId,
        title: meta.title,
        subtitle: meta.description,
        calculationFormula: meta.calculationNote,
        dateRangeLabel,
        headers: ['Visit Ref', 'Date', 'Patient ID', 'Doctor', 'Department', 'Visit Type', 'Status'],
        rows,
        summaryCards: [
          { label: 'Total Visits', value: String(matched.length) },
          { label: 'Completed Visits', value: String(matched.filter((a) => a.status === 'Completed').length) },
          { label: 'Follow-ups', value: String(matched.filter((a) => a.type === 'Follow-up').length) },
          { label: 'Emergency Visits', value: String(matched.filter((a) => a.type === 'Emergency').length) },
        ],
        accessDenied: false,
      };
    }

    case 'appointment': {
      const matched = data.appointments.filter((a) => {
        if (!isDateInRange(a.date, startDate, endDate)) return false;
        if (doctor !== 'all' && a.doctorName.toLowerCase() !== doctor.toLowerCase()) return false;
        if (department !== 'all' && a.department.toLowerCase() !== department.toLowerCase()) return false;
        if (status !== 'all' && a.status.toLowerCase() !== status.toLowerCase()) return false;
        return rowMatchesSearch([`#${a.tokenNumber}`, a.patientId, a.doctorName, a.department, a.type, a.status]);
      });
      const activeApts = matched.filter((a) => a.status !== 'Cancelled');
      const completedApts = matched.filter((a) => a.status === 'Completed');
      const completionRate =
        activeApts.length > 0 ? Math.round((completedApts.length / activeApts.length) * 100) : 0;
      const rows = matched.map((a) => [
        `#${a.tokenNumber}`,
        a.date,
        a.time,
        a.patientId,
        a.doctorName,
        a.department,
        a.type,
        a.status,
        formatPaiseINR(toPaise(a.fee)),
      ]);
      return {
        id: reportId,
        title: meta.title,
        subtitle: meta.description,
        calculationFormula: meta.calculationNote,
        dateRangeLabel,
        headers: ['Token', 'Date', 'Slot', 'Patient ID', 'Doctor', 'Department', 'Type', 'Status', 'OPD Fee'],
        rows,
        summaryCards: [
          { label: 'Active Bookings', value: String(activeApts.length) },
          { label: 'Completed', value: String(completedApts.length) },
          { label: 'Scheduled / Waiting', value: String(matched.filter((a) => a.status === 'Scheduled').length) },
          { label: 'Completion Rate', value: `${completionRate}%` },
        ],
        accessDenied: false,
      };
    }

    case 'consultation': {
      const matched = data.consultations.filter((c) => {
        if (!isDateInRange(c.date, startDate, endDate)) return false;
        if (doctor !== 'all' && c.doctorName.toLowerCase() !== doctor.toLowerCase()) return false;
        return rowMatchesSearch([c.id, c.patientId, c.doctorName, c.diagnosis]);
      });
      const rows = matched.map((c) => [
        c.id.toUpperCase(),
        c.date,
        c.patientId,
        c.doctorName,
        c.diagnosis.split('.')[0],
        String(c.prescriptions.length),
        `${c.followUpDays} days`,
      ]);
      return {
        id: reportId,
        title: meta.title,
        subtitle: meta.description,
        calculationFormula: meta.calculationNote,
        dateRangeLabel,
        headers: ['Consult ID', 'Date', 'Patient ID', 'Doctor', 'Primary Diagnosis', 'Rx Items', 'Follow-Up'],
        rows,
        summaryCards: [
          { label: 'Consultations Logged', value: String(matched.length) },
          { label: 'Total Rx Items Issued', value: String(matched.reduce((s, c) => s + c.prescriptions.length, 0)) },
          { label: 'Follow-Up Advised', value: String(matched.filter((c) => c.followUpDays > 0).length) },
          { label: 'Unique Doctors', value: String(new Set(matched.map((c) => c.doctorName)).size) },
        ],
        accessDenied: false,
      };
    }

    case 'prescription': {
      const matchedCons = data.consultations.filter((c) => {
        if (!isDateInRange(c.date, startDate, endDate)) return false;
        if (doctor !== 'all' && c.doctorName.toLowerCase() !== doctor.toLowerCase()) return false;
        const medMatch =
          medicine === 'all' ||
          c.prescriptions.some((rx) => rx.medicineName.toLowerCase().includes(medicine.toLowerCase()));
        if (!medMatch) return false;
        return rowMatchesSearch([
          c.id,
          c.patientId,
          c.doctorName,
          ...c.prescriptions.map((p) => p.medicineName),
        ]);
      });
      const rows: string[][] = [];
      for (const c of matchedCons) {
        for (const rx of c.prescriptions) {
          rows.push([
            `RX-${c.id.toUpperCase()}`,
            c.date,
            c.doctorName,
            c.patientId,
            rx.medicineName,
            rx.dosage,
            rx.frequency,
            rx.duration,
          ]);
        }
      }
      return {
        id: reportId,
        title: meta.title,
        subtitle: meta.description,
        calculationFormula: meta.calculationNote,
        dateRangeLabel,
        headers: ['Rx Order', 'Date', 'Doctor', 'Patient ID', 'Medicine', 'Dosage', 'Frequency', 'Duration'],
        rows,
        summaryCards: [
          { label: 'Prescription Orders', value: String(matchedCons.length) },
          { label: 'Prescribed Medicine Lines', value: String(rows.length) },
          { label: 'Unique Medicines', value: String(new Set(rows.map((r) => r[4])).size) },
          { label: 'Avg Items / Rx', value: matchedCons.length ? (rows.length / matchedCons.length).toFixed(1) : '0.0' },
        ],
        accessDenied: false,
      };
    }

    case 'medicine_sales': {
      const rows: string[][] = [];
      let totalUnitsSold = 0;
      let totalBilledLinePaise = 0;
      const activeInvoices = data.invoices.filter((inv) => {
        if (isCancelledInvoice(inv)) return false;
        if (!isDateInRange(inv.date, startDate, endDate)) return false;
        if (paymentMethod !== 'all' && inv.paymentMode !== paymentMethod) return false;
        if (status !== 'all' && inv.paymentStatus.toLowerCase() !== status.toLowerCase()) return false;
        return inv.items.length > 0;
      });
      for (const inv of activeInvoices) {
        for (const it of inv.items) {
          if (medicine !== 'all' && it.medicineId !== medicine && it.medicineName !== medicine) {
            continue;
          }
          const linePaise = toPaise(it.total);
          const candidate = [
            inv.invoiceNumber,
            inv.date,
            it.medicineName,
            it.batch,
            String(it.quantity),
            formatPaiseINR(toPaise(it.unitPrice)),
            formatPaiseINR(linePaise),
            inv.paymentStatus,
          ];
          if (!rowMatchesSearch(candidate)) continue;
          totalUnitsSold += it.quantity;
          totalBilledLinePaise += linePaise;
          rows.push(candidate);
        }
      }
      const inc = computeIncomeSummary(activeInvoices, data.payments, data.refunds, startDate, endDate);
      return {
        id: reportId,
        title: meta.title,
        subtitle: meta.description,
        calculationFormula: meta.calculationNote,
        dateRangeLabel,
        headers: ['Invoice #', 'Date', 'Medicine Item', 'Batch', 'Qty', 'Unit Price', 'Line Total', 'Bill Status'],
        rows,
        summaryCards: [
          { label: 'Dispense Line Items', value: String(rows.length) },
          { label: 'Units Sold', value: String(totalUnitsSold) },
          { label: 'Gross Medicine Billed', value: formatPaiseINR(totalBilledLinePaise) },
          { label: 'Net Pharmacy Collected', value: formatPaiseINR(inc.breakdown.pharmacyPaise), hint: 'Actual receipts minus approved refunds' },
        ],
        accessDenied: false,
      };
    }

    case 'medicine_stock': {
      const matched = data.medicines.filter((m) => {
        if (medicine !== 'all' && m.id !== medicine && m.name !== medicine) return false;
        const stockState =
          m.stock === 0 ? 'Out of Stock' : m.stock <= m.reorderLevel ? 'Low Stock' : 'In Stock';
        if (status !== 'all' && stockState.toLowerCase() !== status.toLowerCase()) return false;
        return rowMatchesSearch([m.id, m.name, m.genericName, m.category, m.batchNumber, stockState]);
      });
      const totalCostPaise = matched.reduce((s, m) => s + m.stock * toPaise(m.purchasePrice), 0);
      const totalRetailPaise = matched.reduce((s, m) => s + m.stock * toPaise(m.sellingPrice), 0);
      const rows = matched.map((m) => {
        const stockState =
          m.stock === 0 ? 'Out of Stock' : m.stock <= m.reorderLevel ? 'Low Stock' : 'Healthy';
        return [
          m.id.toUpperCase(),
          m.name,
          m.category,
          m.batchNumber,
          `${m.stock} ${m.unit}`,
          String(m.reorderLevel),
          stockState,
          formatPaiseINR(m.stock * toPaise(m.purchasePrice)),
          formatPaiseINR(m.stock * toPaise(m.sellingPrice)),
        ];
      });
      return {
        id: reportId,
        title: meta.title,
        subtitle: meta.description,
        calculationFormula: meta.calculationNote,
        dateRangeLabel: `Live Stock Snapshot (${todayStr})`,
        headers: ['SKU ID', 'Medicine Name', 'Category', 'Batch', 'Available', 'Reorder Min', 'Status', 'Cost Value', 'Retail Value'],
        rows,
        summaryCards: [
          { label: 'Matched SKUs', value: String(matched.length) },
          { label: 'Low / Out of Stock', value: String(matched.filter((m) => m.stock <= m.reorderLevel).length) },
          { label: 'Inventory Cost Value', value: formatPaiseINR(totalCostPaise) },
          { label: 'Retail Valuation', value: formatPaiseINR(totalRetailPaise) },
        ],
        accessDenied: false,
      };
    }

    case 'expiry': {
      const enriched = data.medicines
        .map((m) => {
          const daysLeft = daysBetweenIso(todayStr, m.expiryDate);
          const tier =
            daysLeft < 0
              ? 'Expired'
              : daysLeft <= 30
                ? 'Critical (<=30d)'
                : daysLeft <= 90
                  ? 'Near Expiry (<=90d)'
                  : 'Safe (>90d)';
          return { med: m, daysLeft, tier };
        })
        .filter(({ med, tier }) => {
          if (medicine !== 'all' && med.id !== medicine && med.name !== medicine) return false;
          if (status !== 'all' && !tier.toLowerCase().includes(status.toLowerCase())) return false;
          return rowMatchesSearch([med.batchNumber, med.name, med.manufacturer, med.expiryDate, tier]);
        })
        .sort((a, b) => a.daysLeft - b.daysLeft);

      const atRiskCostPaise = enriched
        .filter((e) => e.daysLeft <= 90)
        .reduce((s, e) => s + e.med.stock * toPaise(e.med.purchasePrice), 0);

      const rows = enriched.map(({ med, daysLeft, tier }) => [
        med.batchNumber,
        med.name,
        med.manufacturer,
        med.expiryDate,
        daysLeft < 0 ? `${Math.abs(daysLeft)}d overdue` : `${daysLeft} days`,
        tier,
        `${med.stock} ${med.unit}`,
        formatPaiseINR(med.stock * toPaise(med.purchasePrice)),
      ]);
      return {
        id: reportId,
        title: meta.title,
        subtitle: meta.description,
        calculationFormula: meta.calculationNote,
        dateRangeLabel: `Batch Audit vs ${todayStr}`,
        headers: ['Batch #', 'Medicine', 'Manufacturer', 'Expiry Date', 'Days Left', 'Risk Tier', 'Qty Remaining', 'Cost Value'],
        rows,
        summaryCards: [
          { label: 'Expired Batches', value: String(enriched.filter((e) => e.daysLeft < 0).length) },
          { label: 'Critical (<=30d)', value: String(enriched.filter((e) => e.daysLeft >= 0 && e.daysLeft <= 30).length) },
          { label: 'Near Expiry (<=90d)', value: String(enriched.filter((e) => e.daysLeft > 30 && e.daysLeft <= 90).length) },
          { label: 'At-Risk Cost Value', value: formatPaiseINR(atRiskCostPaise) },
        ],
        accessDenied: false,
      };
    }

    case 'purchase': {
      const matched = data.purchases.filter((po) => {
        if (!isDateInRange(po.date, startDate, endDate)) return false;
        if (supplier !== 'all' && po.supplierId !== supplier) return false;
        if (status !== 'all' && po.status.toLowerCase() !== status.toLowerCase()) return false;
        if (medicine !== 'all' && !po.items.some((it) => it.medicineId === medicine)) return false;
        return rowMatchesSearch([po.orderNumber, po.supplierName, po.status, po.paymentStatus]);
      });
      const activePOs = matched.filter((p) => p.status !== 'Cancelled');
      const totalCommittedPaise = activePOs.reduce((s, p) => s + toPaise(p.totalAmount), 0);
      const rows = matched.map((po) => [
        po.orderNumber,
        po.date,
        po.supplierName,
        String(po.itemsCount),
        po.expectedDeliveryDate,
        po.paymentStatus,
        po.status,
        formatPaiseINR(toPaise(po.totalAmount)),
      ]);
      return {
        id: reportId,
        title: meta.title,
        subtitle: meta.description,
        calculationFormula: meta.calculationNote,
        dateRangeLabel,
        headers: ['PO Number', 'Order Date', 'Supplier', 'Items', 'Expected Delivery', 'Pay Terms', 'PO Status', 'Total Amount'],
        rows,
        summaryCards: [
          { label: 'Purchase Orders', value: String(matched.length) },
          { label: 'Received Orders', value: String(matched.filter((p) => p.status === 'Received').length) },
          { label: 'Pending Approval', value: String(matched.filter((p) => p.status === 'Pending Approval').length) },
          { label: 'Committed PO Value', value: formatPaiseINR(totalCommittedPaise) },
        ],
        accessDenied: false,
      };
    }

    case 'supplier': {
      const matched = data.suppliers.filter((s) => {
        if (supplier !== 'all' && s.id !== supplier) return false;
        if (status !== 'all' && s.status.toLowerCase() !== status.toLowerCase()) return false;
        return rowMatchesSearch([s.supplierId, s.name, s.contactPerson, s.status]);
      });
      const rows = matched.map((s) => {
        const invoicedPaise = data.purchaseInvoices
          .filter((pi) => pi.supplierId === s.id && isDateInRange(pi.date, startDate, endDate))
          .reduce((sum, pi) => sum + toPaise(pi.grandTotal), 0);
        const paidPaise = data.supplierPayments
          .filter((sp) => sp.supplierId === s.id && isDateInRange(sp.date, startDate, endDate))
          .reduce((sum, sp) => sum + toPaise(sp.amount), 0);
        return [
          s.supplierId,
          s.name,
          `${s.creditDays} Days`,
          formatPaiseINR(toPaise(s.openingBalance)),
          formatPaiseINR(invoicedPaise),
          formatPaiseINR(paidPaise),
          formatPaiseINR(toPaise(s.balanceDue)),
          s.status,
        ];
      });
      const totalDuePaise = computeSupplierPayablesPaise(matched, data.purchaseInvoices);
      const periodPaidPaise = data.supplierPayments
        .filter((sp) => (supplier === 'all' || sp.supplierId === supplier) && isDateInRange(sp.date, startDate, endDate))
        .reduce((sum, sp) => sum + toPaise(sp.amount), 0);
      return {
        id: reportId,
        title: meta.title,
        subtitle: meta.description,
        calculationFormula: meta.calculationNote,
        dateRangeLabel,
        headers: ['Supplier ID', 'Vendor Name', 'Credit Days', 'Opening Bal', 'Period Billed', 'Period Paid', 'Current Due', 'Status'],
        rows,
        summaryCards: [
          { label: 'Suppliers Listed', value: String(matched.length) },
          { label: 'Active Vendors', value: String(matched.filter((s) => s.status === 'Active').length) },
          { label: 'Period Payments Made', value: formatPaiseINR(periodPaidPaise) },
          { label: 'Total Outstanding Dues', value: formatPaiseINR(totalDuePaise) },
        ],
        accessDenied: false,
      };
    }

    case 'invoice': {
      const matched = data.invoices.filter((inv) => {
        if (!isDateInRange(inv.date, startDate, endDate)) return false;
        if (doctor !== 'all' && (inv.doctorName || '').toLowerCase() !== doctor.toLowerCase()) return false;
        if (paymentMethod !== 'all' && inv.paymentMode !== paymentMethod) return false;
        if (status !== 'all' && inv.paymentStatus.toLowerCase() !== status.toLowerCase()) return false;
        return rowMatchesSearch([inv.invoiceNumber, inv.patientId, inv.type, inv.paymentMode, inv.paymentStatus]);
      });
      const nonCancelled = matched.filter((i) => !isCancelledInvoice(i));
      const billedPaise = nonCancelled.reduce((s, i) => s + toPaise(i.grandTotal), 0);
      const paidPaise = nonCancelled.reduce((s, i) => s + getInvoicePaidPaise(i, data.payments), 0);
      const duePaise = nonCancelled.reduce(
        (s, i) => s + Math.max(0, toPaise(i.grandTotal) - getInvoicePaidPaise(i, data.payments)),
        0
      );
      const rows = matched.map((inv) => {
        const cancelled = isCancelledInvoice(inv);
        const paid = cancelled ? 0 : getInvoicePaidPaise(inv, data.payments);
        const due = cancelled ? 0 : Math.max(0, toPaise(inv.grandTotal) - paid);
        return [
          inv.invoiceNumber,
          inv.date,
          inv.patientId,
          inv.type,
          inv.doctorName || '—',
          formatPaiseINR(toPaise(inv.grandTotal)),
          formatPaiseINR(paid),
          formatPaiseINR(due),
          cancelled ? 'Cancelled' : inv.paymentStatus,
        ];
      });
      return {
        id: reportId,
        title: meta.title,
        subtitle: meta.description,
        calculationFormula: meta.calculationNote,
        dateRangeLabel,
        headers: ['Invoice #', 'Date', 'Patient ID', 'Workflow Type', 'Doctor', 'Grand Total', 'Collected', 'Balance Due', 'Status'],
        rows,
        summaryCards: [
          { label: 'Active Invoices', value: String(nonCancelled.length), hint: `${matched.length - nonCancelled.length} cancelled excluded` },
          { label: 'Gross Billed', value: formatPaiseINR(billedPaise) },
          { label: 'Collected Against Bills', value: formatPaiseINR(paidPaise) },
          { label: 'Outstanding Balance', value: formatPaiseINR(duePaise) },
        ],
        accessDenied: false,
      };
    }

    case 'payment': {
      const seen = new Set<string>();
      const matched = data.payments.filter((p) => {
        if (seen.has(p.id)) return false;
        seen.add(p.id);
        if (!isSuccessfulPayment(p)) return false;
        const pDate = p.date || p.timestamp.slice(0, 10);
        if (!isDateInRange(pDate, startDate, endDate)) return false;
        if (paymentMethod !== 'all' && p.paymentMode !== paymentMethod) return false;
        if (status !== 'all' && p.paymentStatus.toLowerCase() !== status.toLowerCase()) return false;
        return rowMatchesSearch([p.paymentId, p.invoiceNumber || p.invoiceId, p.patientId, p.paymentMode, p.collectedBy]);
      });
      const totalCollectedPaise = matched.reduce((s, p) => s + toPaise(p.amount), 0);
      const verifiedPaise = matched
        .filter((p) => p.verificationStatus === 'Verified')
        .reduce((s, p) => s + toPaise(p.amount), 0);
      const rows = matched.map((p) => [
        p.paymentId,
        p.date || p.timestamp.slice(0, 10),
        p.invoiceNumber || p.invoiceId,
        p.patientId,
        p.paymentMode,
        p.collectedBy,
        p.verificationStatus || 'Recorded',
        formatPaiseINR(toPaise(p.amount)),
      ]);
      return {
        id: reportId,
        title: meta.title,
        subtitle: meta.description,
        calculationFormula: meta.calculationNote,
        dateRangeLabel,
        headers: ['Receipt #', 'Date', 'Invoice #', 'Patient ID', 'Mode', 'Collected By', 'Reconciliation', 'Amount'],
        rows,
        summaryCards: [
          { label: 'Successful Receipts', value: String(matched.length) },
          { label: 'Gross Collections', value: formatPaiseINR(totalCollectedPaise) },
          { label: 'Bank/Scroll Verified', value: formatPaiseINR(verifiedPaise) },
          { label: 'Partial Receipts', value: String(matched.filter((p) => p.paymentStatus === 'Partial').length) },
        ],
        accessDenied: false,
      };
    }

    case 'refund': {
      const matched = data.refunds.filter((r) => {
        if (!isDateInRange(r.date, startDate, endDate)) return false;
        if (paymentMethod !== 'all' && r.refundMode !== paymentMethod) return false;
        if (status !== 'all' && r.status.toLowerCase() !== status.toLowerCase()) return false;
        return rowMatchesSearch([r.refundNumber, r.invoiceNumber, r.patientId, r.reason, r.status]);
      });
      const approvedPaise = matched
        .filter((r) => r.status === 'Approved')
        .reduce((s, r) => s + toPaise(r.amount), 0);
      const pendingPaise = matched
        .filter((r) => r.status === 'Pending')
        .reduce((s, r) => s + toPaise(r.amount), 0);
      const rows = matched.map((r) => [
        r.refundNumber,
        r.date,
        r.invoiceNumber,
        r.patientId,
        r.refundMode,
        r.reason,
        r.status,
        formatPaiseINR(toPaise(r.amount)),
      ]);
      return {
        id: reportId,
        title: meta.title,
        subtitle: meta.description,
        calculationFormula: meta.calculationNote,
        dateRangeLabel,
        headers: ['Refund #', 'Date', 'Invoice #', 'Patient ID', 'Mode', 'Reason', 'Approval Status', 'Amount'],
        rows,
        summaryCards: [
          { label: 'Refund Requests', value: String(matched.length) },
          { label: 'Approved Refunds', value: formatPaiseINR(approvedPaise) },
          { label: 'Pending Review', value: formatPaiseINR(pendingPaise) },
          { label: 'Rejected Count', value: String(matched.filter((r) => r.status === 'Rejected').length) },
        ],
        accessDenied: false,
      };
    }

    case 'expense': {
      const matchedExp = data.expenses.filter((e) => {
        if (!isDateInRange(e.date, startDate, endDate)) return false;
        if (paymentMethod !== 'all' && e.paymentMode !== paymentMethod) return false;
        const st = e.status || 'Approved';
        if (status !== 'all' && st.toLowerCase() !== status.toLowerCase()) return false;
        return rowMatchesSearch([e.expenseId || e.id, e.title, normalizeExpenseCategory(e.category), e.vendorPayee || '', st]);
      });
      const expSummary = computeExpenseSummary(
        matchedExp,
        canViewPayroll ? data.salaryPayments : [],
        data.supplierPayments,
        startDate,
        endDate
      );
      const rows = matchedExp.map((e) => [
        e.expenseId || e.id.toUpperCase(),
        e.date,
        e.title,
        normalizeExpenseCategory(e.category),
        e.vendorPayee || '—',
        e.paymentMode,
        e.status || 'Approved',
        formatPaiseINR(toPaise(e.amount)),
      ]);
      return {
        id: reportId,
        title: meta.title,
        subtitle: meta.description,
        calculationFormula: meta.calculationNote,
        dateRangeLabel,
        headers: ['Expense ID', 'Date', 'Title', 'Category', 'Vendor/Payee', 'Mode', 'Approval Status', 'Amount'],
        rows,
        summaryCards: [
          { label: 'Approved OPEX', value: formatPaiseINR(expSummary.approvedOpexPaise) },
          { label: 'Pending Approval', value: formatPaiseINR(expSummary.pendingOpexPaise) },
          { label: 'Paid Payroll', value: canViewPayroll ? formatPaiseINR(expSummary.paidSalaryPaise) : 'Restricted' },
          { label: 'Total Operating Cost', value: formatPaiseINR(expSummary.totalOperatingExpensePaise) },
        ],
        accessDenied: false,
      };
    }

    case 'cash_flow': {
      const inc = computeIncomeSummary(data.invoices, data.payments, data.refunds, startDate, endDate);
      const exp = computeExpenseSummary(
        data.expenses,
        canViewPayroll ? data.salaryPayments : [],
        data.supplierPayments,
        startDate,
        endDate
      );
      const inflows = inc.breakdown.grossCollectedPaise;
      const refundsOut = inc.breakdown.approvedRefundsPaise;
      const netCollections = inc.breakdown.netCollectedPaise;
      const opexOut = exp.approvedOpexPaise;
      const supplierOut = exp.supplierPaymentsPaise;
      const payrollOut = canViewPayroll ? exp.paidSalaryPaise : 0;
      const totalOut = refundsOut + opexOut + supplierOut + payrollOut;
      const netCashMovement = inflows - totalOut;

      const rows: string[][] = [
        ['Patient Payments Collected (Cash/UPI/Card/NEFT)', 'Cash Inflow', 'Actual successful PaymentRecords', formatPaiseINR(inflows)],
        ['Less: Approved Patient Refunds', 'Cash Outflow', 'Approved BillingRefund credit notes', `-${formatPaiseINR(refundsOut)}`],
        ['Net Patient Collections', 'Subtotal Inflow', 'Gross Collections - Approved Refunds', formatPaiseINR(netCollections)],
        ['Less: Approved Clinic Operating Expenses', 'Cash Outflow', 'Approved Expense entries only', `-${formatPaiseINR(opexOut)}`],
        ['Less: Supplier Payments Disbursed', 'Cash Outflow', 'SupplierPayment cash settlements', `-${formatPaiseINR(supplierOut)}`],
        ['Less: Paid Staff Payroll', 'Cash Outflow', canViewPayroll ? 'Paid SalaryPayment records' : 'Restricted', canViewPayroll ? `-${formatPaiseINR(payrollOut)}` : 'Restricted'],
        ['Net Cash Flow Position (Period)', netCashMovement >= 0 ? 'Net Cash Surplus' : 'Net Cash Deficit', 'Cash Inflows - Cash Outflows', formatPaiseINR(netCashMovement)],
      ];
      return {
        id: reportId,
        title: meta.title,
        subtitle: meta.description,
        calculationFormula: meta.calculationNote,
        dateRangeLabel,
        headers: ['Cash Flow Line Item', 'Flow Direction', 'Basis / Source Collection', 'Amount'],
        rows,
        summaryCards: [
          { label: 'Gross Cash Collected', value: formatPaiseINR(inflows) },
          { label: 'Net Patient Collections', value: formatPaiseINR(netCollections) },
          { label: 'Total Cash Outflows', value: formatPaiseINR(totalOut) },
          { label: 'Net Cash Position', value: formatPaiseINR(netCashMovement) },
        ],
        accessDenied: false,
      };
    }

    case 'financial_summary': {
      const inc = computeIncomeSummary(data.invoices, data.payments, data.refunds, startDate, endDate);
      const exp = computeExpenseSummary(
        data.expenses,
        canViewPayroll ? data.salaryPayments : [],
        data.supplierPayments,
        startDate,
        endDate
      );
      const supplierDue = computeSupplierPayablesPaise(data.suppliers, data.purchaseInvoices);
      const otherServices =
        inc.breakdown.proceduresPaise + inc.breakdown.diagnosticsPaise + inc.breakdown.otherIncomePaise;
      const netOperatingCashBalance =
        inc.breakdown.netCollectedPaise - exp.totalOperatingExpensePaise;

      const rows: string[][] = [
        ['Gross Billed Invoices (Active)', 'Excludes Cancelled invoices', formatPaiseINR(inc.breakdown.grossBilledPaise)],
        ['Gross Payments Received', 'Actual successful PaymentRecords (zero invoice double-count)', formatPaiseINR(inc.breakdown.grossCollectedPaise)],
        ['Less: Approved Refunds', 'Pending/Rejected refunds excluded', `-${formatPaiseINR(inc.breakdown.approvedRefundsPaise)}`],
        ['Net Patient Collections (Cash Received)', 'Gross Payments Received - Approved Refunds', formatPaiseINR(inc.breakdown.netCollectedPaise)],
        ['  • Consultation Collections Share', 'OPD doctor fees collected', formatPaiseINR(inc.breakdown.consultationPaise)],
        ['  • Pharmacy Sales Collections Share', 'Medicine sales collected net of refunds', formatPaiseINR(inc.breakdown.pharmacyPaise)],
        ['  • Procedures & Other Service Income', 'ECG, diagnostics & service fees collected', formatPaiseINR(otherServices)],
        ['Pending / Partial Patient Receivables', 'Unpaid invoice balances in period', formatPaiseINR(inc.breakdown.patientOutstandingPaise)],
        ['Approved Operating Expenses (OPEX)', 'Excludes Draft/Pending/Rejected/Cancelled', `-${formatPaiseINR(exp.approvedOpexPaise)}`],
        ['Paid Staff Payroll', canViewPayroll ? 'Disbursed SalaryPayments' : 'Restricted', canViewPayroll ? `-${formatPaiseINR(exp.paidSalaryPaise)}` : 'Restricted'],
        ['Net Operating Cash Balance (Non-Profit Metric)', 'Net Collections - Approved OPEX - Paid Payroll', formatPaiseINR(netOperatingCashBalance)],
        ['Supplier Payments Disbursed (Period)', 'Accounts Payable settlements', formatPaiseINR(exp.supplierPaymentsPaise)],
        ['Outstanding Supplier Payables (Current)', 'Unpaid vendor balances across suppliers', formatPaiseINR(supplierDue)],
      ];
      return {
        id: reportId,
        title: meta.title,
        subtitle: meta.description,
        calculationFormula: meta.calculationNote,
        dateRangeLabel,
        headers: ['Financial Management Metric', 'Accounting Rule & Basis', 'Amount'],
        rows,
        summaryCards: [
          { label: 'Net Collections', value: formatPaiseINR(inc.breakdown.netCollectedPaise), hint: 'Payments - Approved Refunds' },
          { label: 'Patient Receivables Due', value: formatPaiseINR(inc.breakdown.patientOutstandingPaise) },
          { label: 'Operating Costs (OPEX+Pay)', value: formatPaiseINR(exp.totalOperatingExpensePaise) },
          { label: 'Net Operating Cash Balance', value: formatPaiseINR(netOperatingCashBalance), hint: 'Collections less OPEX/Payroll (not profit)' },
        ],
        accessDenied: false,
      };
    }
  }
}
