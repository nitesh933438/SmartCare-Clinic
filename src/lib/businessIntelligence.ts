/**
 * SmartCare Clinic — Phase 72 Business Intelligence, Advanced Analytics & Decision Support
 *
 * Strictly read-only, free-tier-compatible consolidated analytics layer.
 * - Reads authoritative SmartCare operational, clinical, pharmacy, financial, HR & quality collections.
 * - Never mutates source records, stock, invoices, cash balances, or clinical charts.
 * - Uses integer-paise math via financeMath.ts and never labels gross/net collections as profit.
 * - Zero patient-identifiable information (names, phones, emails, diagnoses, prescriptions) in aggregates or exports.
 * - Zero AI/autonomous clinical decision-making, diagnosis, or prescribing.
 */

import {
  Appointment,
  BiActorContext,
  BiDataset,
  BiDateRangeResult,
  BiDomainId,
  BiQueryScope,
  BiTrendInterval,
  BranchComparisonRow,
  ClinicalOpsBiAnalytics,
  ClinicalSafetyObservationRecord,
  ClinicBranch,
  ClinicWorkflowTask,
  Consultation,
  ControlledBiReportResult,
  ControlledBiReportSpec,
  DiagnosticOrder,
  DiagnosticQcRecord,
  DiagnosticResultRecord,
  DispensingRecord,
  EmergencyIncidentRecord,
  ExecutiveBiSummary,
  Expense,
  FinancialAdjustmentRecord,
  FinancialBiTrendPoint,
  FinancialBranchBreakdownRow,
  FinancialPerformanceBiAnalytics,
  FollowUpRecommendation,
  HandHygieneObservationRecord,
  HrWorkforceBiAnalytics,
  ImagingOrder,
  ImagingReportRecord,
  InfectionControlAuditRecord,
  InfectionControlIncidentRecord,
  Invoice,
  MaintenanceRequestRecord,
  Medicine,
  MedicineBatch,
  PaginatedBiRows,
  Patient,
  PatientComplaintRecord,
  PatientFeedbackRecord,
  PatientJourneyAnalytics,
  PaymentRecord,
  PayrollRunRecord,
  PharmacyBranchInventorySummary,
  PharmacyInventoryBiAnalytics,
  PharmacySkuMovementItem,
  PurchaseInvoice,
  PurchaseOrder,
  PurchaseReceipt,
  QualityExperienceBiAnalytics,
  QualityIndicatorConfig,
  QualityIndicatorResultSnapshot,
  ResourceBooking,
  RolePermissionsMatrix,
  SafetyInvestigationCase,
  SalaryPayment,
  StaffAttendanceRecord,
  StaffDutySchedule,
  StaffLeaveRequest,
  StaffMember,
  Supplier,
  SupplierPayment,
  WasteCollectionRecord,
  WasteComplianceExceptionRecord,
  WorkOrderRecord,
  BillingRefund,
  CashRegisterSession,
} from '../types/clinic';
import { daysBetweenIso } from './analyticsEngine';
import {
  DEFAULT_BRANCH_ID,
  canStaffAccessBranch,
  resolveRecordBranchId,
} from './branchIsolation';
import {
  computeExpenseSummary,
  computeIncomeSummary,
  computeSupplierPayablesPaise,
  fromPaise,
  getInvoicePaidPaise,
  isCancelledInvoice,
  isDateInRange,
  isSuccessfulPayment,
  normalizeExpenseCategory,
  sumPaise,
  toPaise,
} from './financeMath';
import { canViewStaffCompensation } from './hrPayroll';
import { computePatientJourneyAnalytics } from './patientJourney';
import { hasModulePermission } from './permissions';
import { buildReportCsvContent } from './reportExporter';

export const MAX_BI_RANGE_DAYS = 366;
export const MAX_CONTROLLED_EXPORT_ROWS = 2000;
export const DEFAULT_BI_PAGE_SIZE = 20;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const FORBIDDEN_PII_EXPORT_PATTERNS: RegExp[] = [
  /\bpatient\s*name\b/i,
  /\bfull\s*name\b/i,
  /\bphone\b/i,
  /\bmobile\b/i,
  /\bcontact\s*number\b/i,
  /\bemail\b/i,
  /\baddress\b/i,
  /\bdiagnosis\b/i,
  /\bsymptoms?\b/i,
  /\bchief\s*complaints?\b/i,
  /\bclinical\s*notes?\b/i,
  /\bprescription\b/i,
  /\ballerg(?:y|ies)\b/i,
  /\baadhaar\b/i,
  /\bpan\b/i,
  /\bdob\b/i,
  /\bdate\s*of\s*birth\b/i,
];

const RESTRICTED_HR_SALARY_EXPORT_PATTERNS: RegExp[] = [
  /\bsalary\b/i,
  /\bnet\s*payable\b/i,
  /\bgross\s*pay\b/i,
  /\bbasic\s*pay\b/i,
  /\bcompensation\b/i,
  /\bpayslip\b/i,
  /\bbank\s*account\b/i,
  /\bpayroll\s*cost\b/i,
  /\bpaid\s*payroll\b/i,
];

// ============================================================================
// 1. ROLE, BRANCH & PRIVACY AUTHORIZATION GUARDS
// ============================================================================

export function isAuthorizedBiStaffActor(actor: BiActorContext | null | undefined): boolean {
  if (!actor || !actor.role) return false;
  if (actor.isPatientSession) return false;
  if (actor.status && actor.status !== 'active') return false;
  if (actor.employmentStatus && actor.employmentStatus !== 'Active') return false;
  return (
    actor.role === 'Admin' ||
    actor.role === 'Doctor' ||
    actor.role === 'Receptionist' ||
    actor.role === 'Pharmacist' ||
    actor.role === 'Accountant'
  );
}

export function canViewBiHrSalaryAggregates(
  actor: BiActorContext | null | undefined
): boolean {
  if (!isAuthorizedBiStaffActor(actor) || !actor?.role || actor.role === 'Patient') return false;
  return canViewStaffCompensation({ role: actor.role });
}

export function canViewBiFinancialAnalytics(
  actor: BiActorContext | null | undefined
): boolean {
  if (!isAuthorizedBiStaffActor(actor)) return false;
  return actor?.role === 'Admin' || actor?.role === 'Accountant';
}

export function canViewBiPharmacyAnalytics(
  actor: BiActorContext | null | undefined
): boolean {
  if (!isAuthorizedBiStaffActor(actor)) return false;
  return (
    actor?.role === 'Admin' ||
    actor?.role === 'Accountant' ||
    actor?.role === 'Pharmacist'
  );
}

export function getAllowedBiDomains(
  actor: BiActorContext | null | undefined,
  rolePermissions?: RolePermissionsMatrix
): BiDomainId[] {
  if (!isAuthorizedBiStaffActor(actor) || !actor?.role || actor.role === 'Patient') return [];
  if (
    rolePermissions &&
    !hasModulePermission(rolePermissions, actor.role, 'businessIntelligence', 'view')
  ) {
    return [];
  }

  switch (actor.role) {
    case 'Admin':
      return [
        'executive',
        'financial',
        'pharmacy',
        'operations',
        'hrWorkforce',
        'quality',
        'branchComparison',
        'reportBuilder',
      ];
    case 'Accountant':
      return [
        'executive',
        'financial',
        'pharmacy',
        'hrWorkforce',
        'branchComparison',
        'reportBuilder',
      ];
    case 'Pharmacist':
      return ['pharmacy', 'branchComparison', 'reportBuilder'];
    case 'Doctor':
      return ['executive', 'operations', 'quality', 'branchComparison', 'reportBuilder'];
    case 'Receptionist':
      return ['executive', 'operations', 'reportBuilder'];
    default:
      return [];
  }
}

export function canViewBiDomain(
  actor: BiActorContext | null | undefined,
  domain: BiDomainId,
  rolePermissions?: RolePermissionsMatrix
): boolean {
  return getAllowedBiDomains(actor, rolePermissions).includes(domain);
}

export function resolveAuthorizedBranchesForActor(
  actor: BiActorContext | null | undefined,
  branches: ClinicBranch[]
): ClinicBranch[] {
  if (!isAuthorizedBiStaffActor(actor) || !actor?.role || actor.role === 'Patient') return [];
  const baseBranches =
    branches.length > 0
      ? branches
      : [
          {
            id: DEFAULT_BRANCH_ID,
            code: 'MAIN',
            name: 'Main Clinic',
            address: '',
            phone: '',
            email: '',
            timezone: 'Asia/Kolkata',
            openingHours: '09:00',
            closingHours: '20:00',
            active: true,
            isDefault: true,
            updatedAt: '',
          },
        ];
  const staffActor = {
    role: actor.role,
    branchId: actor.branchId,
    branchIds: actor.branchIds,
  };
  return baseBranches.filter((b) => canStaffAccessBranch(staffActor, b.id));
}

export function resolveSelectedBranchScope(params: {
  actor: BiActorContext | null | undefined;
  branches: ClinicBranch[];
  branchScope?: string;
}): {
  authorizedBranches: ClinicBranch[];
  authorizedBranchIds: string[];
  selectedBranches: ClinicBranch[];
  selectedBranchIds: string[];
} {
  const authorizedBranches = resolveAuthorizedBranchesForActor(params.actor, params.branches);
  if (authorizedBranches.length === 0) {
    throw new Error('Unauthorized BI access: no permitted clinic branch for current user.');
  }
  const authorizedBranchIds = authorizedBranches.map((b) => b.id);
  const requested = (params.branchScope || 'ALL').trim();

  if (!requested || requested.toUpperCase() === 'ALL') {
    return {
      authorizedBranches,
      authorizedBranchIds,
      selectedBranches: authorizedBranches,
      selectedBranchIds: authorizedBranchIds,
    };
  }

  const matched = authorizedBranches.find((b) => b.id === requested);
  if (!matched) {
    throw new Error(
      `Branch isolation enforced: user role (${params.actor?.role || 'Unknown'}) is not authorized to query branch '${requested}'.`
    );
  }

  return {
    authorizedBranches,
    authorizedBranchIds,
    selectedBranches: [matched],
    selectedBranchIds: [matched.id],
  };
}

// ============================================================================
// 2. BOUNDED DATE RANGE, DEDUPLICATION & PAGINATION HELPERS
// ============================================================================

function parseIsoDateUtcMs(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map((n) => Number(n));
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

function formatUtcMsToIso(ms: number): string {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function normalizeBiDateRange(
  rawStartDate: string | undefined,
  rawEndDate: string | undefined,
  fallbackToday: string = new Date().toISOString().slice(0, 10),
  maxDays: number = MAX_BI_RANGE_DAYS
): BiDateRangeResult {
  const todaySafe = ISO_DATE_RE.test(fallbackToday) ? fallbackToday : '2026-03-31';
  let endDate = ISO_DATE_RE.test(rawEndDate || '') ? (rawEndDate as string) : todaySafe;
  let startDate = ISO_DATE_RE.test(rawStartDate || '')
    ? (rawStartDate as string)
    : `${endDate.slice(0, 7)}-01`;

  if (startDate > endDate) {
    const tmp = startDate;
    startDate = endDate;
    endDate = tmp;
  }

  const spanDays = Math.max(1, daysBetweenIso(startDate, endDate) + 1);
  let clampedToMaxRange = false;
  if (spanDays > maxDays) {
    const endMs = parseIsoDateUtcMs(endDate);
    const clampedStartMs = endMs - (maxDays - 1) * 86400000;
    startDate = formatUtcMsToIso(clampedStartMs);
    clampedToMaxRange = true;
  }

  const daysCount = Math.max(1, daysBetweenIso(startDate, endDate) + 1);
  return {
    startDate,
    endDate,
    daysCount,
    clampedToMaxRange,
    label: `${startDate} to ${endDate}`,
  };
}

export function deduplicateBiRecords<T extends { id?: string }>(items: readonly T[] | undefined): T[] {
  if (!Array.isArray(items) || items.length === 0) return [];
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : '';
    if (id) {
      if (seen.has(id)) continue;
      seen.add(id);
    }
    out.push(item);
  }
  return out;
}

export function paginateBiRows<T>(
  rows: readonly T[],
  requestedPage: number = 1,
  requestedPageSize: number = DEFAULT_BI_PAGE_SIZE
): PaginatedBiRows<T> {
  const totalRows = rows.length;
  const pageSize = Math.min(100, Math.max(1, Math.floor(requestedPageSize || DEFAULT_BI_PAGE_SIZE)));
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  const page = Math.min(totalPages, Math.max(1, Math.floor(requestedPage || 1)));
  const start = (page - 1) * pageSize;
  return {
    items: rows.slice(start, start + pageSize),
    page,
    pageSize,
    totalRows,
    totalPages,
  };
}

function getBucketKey(dateStr: string, interval: BiTrendInterval): { key: string; label: string } {
  const clean = (dateStr || '').slice(0, 10);
  if (!ISO_DATE_RE.test(clean)) {
    return { key: 'unknown', label: 'Unknown' };
  }
  if (interval === 'monthly') {
    const key = clean.slice(0, 7);
    return { key, label: key };
  }
  if (interval === 'weekly') {
    const dt = new Date(`${clean}T00:00:00Z`);
    // ISO week calculation
    const dayNum = dt.getUTCDay() || 7;
    dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil(((dt.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    const key = `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
    return { key, label: key };
  }
  return { key: clean, label: clean.slice(5) };
}

function buildStaffBranchLookup(staff: readonly StaffMember[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const s of staff) {
    const set = new Set<string>();
    if (s.branchId) set.add(resolveRecordBranchId(s.branchId));
    if (Array.isArray(s.branchIds)) {
      s.branchIds.forEach((b) => {
        if (b) set.add(resolveRecordBranchId(b));
      });
    }
    if (set.size === 0) set.add(DEFAULT_BRANCH_ID);
    map.set(s.id, Array.from(set));
    if (s.uid) map.set(s.uid, Array.from(set));
  }
  return map;
}

function recordMatchesBranches(
  branchId: string | undefined,
  branchSet: Set<string>
): boolean {
  return branchSet.has(resolveRecordBranchId(branchId));
}

function parseTimestampMs(raw: string | undefined): number | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function computeWaitMinutesIfValid(apt: Appointment): number | null {
  const checkedInMs = parseTimestampMs(apt.checkedInAt);
  const calledMs = parseTimestampMs(apt.calledAt);
  if (checkedInMs === null || calledMs === null) return null;
  const diffMin = Math.round((calledMs - checkedInMs) / 60000);
  if (diffMin < 0 || diffMin > 480) return null;
  return diffMin;
}

function resolveInvoiceServiceCategory(inv: Invoice): 'Consultation' | 'Pharmacy' | 'Procedures' | 'Diagnostics' | 'Other Clinic Income' {
  if (inv.type === 'consultation_only') return 'Consultation';
  if (inv.type === 'medicine_only') return 'Pharmacy';
  if (inv.type === 'diagnostic_only' || inv.type === 'imaging_only' || inv.type === 'consultation_plus_imaging') {
    return 'Diagnostics';
  }
  if (inv.type === 'procedure_service' || inv.type === 'vaccination_service') return 'Procedures';
  if (inv.serviceCategory === 'Diagnostic/Service Charges') return 'Diagnostics';
  if (inv.serviceCategory === 'Procedures') return 'Procedures';
  if (inv.items.length > 0 && inv.consultationFee <= 0) return 'Pharmacy';
  if (inv.consultationFee > 0 && inv.items.length === 0) return 'Consultation';
  return 'Other Clinic Income';
}

// ============================================================================
// 3. EXECUTIVE OVERVIEW ANALYTICS
// ============================================================================

export function computeExecutiveBiSummary(params: {
  actor: BiActorContext | null | undefined;
  dataset: BiDataset;
  scope: BiQueryScope;
  rolePermissions?: RolePermissionsMatrix;
}): ExecutiveBiSummary {
  const { actor, dataset, scope, rolePermissions } = params;
  if (!canViewBiDomain(actor, 'executive', rolePermissions)) {
    throw new Error(
      `Access denied: role (${actor?.role || 'Unknown'}) cannot view Executive Overview BI.`
    );
  }

  const branchResolution = resolveSelectedBranchScope({
    actor,
    branches: dataset.branches,
    branchScope: scope.branchScope,
  });
  const branchSet = new Set(branchResolution.selectedBranchIds);
  const range = normalizeBiDateRange(scope.startDate, scope.endDate, scope.todayStr);
  const canFinance = canViewBiFinancialAnalytics(actor);
  const canPharmacy = canViewBiPharmacyAnalytics(actor);
  const incompleteSignals: string[] = [];
  if (range.clampedToMaxRange) {
    incompleteSignals.push(
      `Date range clamped to maximum bounded BI window (${MAX_BI_RANGE_DAYS} days).`
    );
  }

  const appointments = deduplicateBiRecords(dataset.appointments).filter(
    (a) =>
      recordMatchesBranches(a.branchId, branchSet) &&
      isDateInRange(a.date, range.startDate, range.endDate)
  );
  const consultations = deduplicateBiRecords(dataset.consultations).filter(
    (c) =>
      recordMatchesBranches(c.branchId, branchSet) &&
      isDateInRange(c.date, range.startDate, range.endDate)
  );
  const patients = deduplicateBiRecords(dataset.patients).filter(
    (p) =>
      recordMatchesBranches(p.branchId, branchSet) &&
      isDateInRange(p.registrationDate, range.startDate, range.endDate)
  );

  const uniquePatientsSet = new Set<string>();
  consultations.forEach((c) => uniquePatientsSet.add(c.patientId));
  appointments.forEach((a) => {
    if (a.status === 'Completed' || a.status === 'In Consultation') {
      uniquePatientsSet.add(a.patientId);
    }
  });

  const invoices = deduplicateBiRecords(dataset.invoices).filter((i) =>
    recordMatchesBranches(i.branchId, branchSet)
  );
  const payments = deduplicateBiRecords(dataset.payments).filter((p) =>
    recordMatchesBranches(p.branchId, branchSet)
  );
  const refunds = deduplicateBiRecords(dataset.refunds).filter((r) =>
    recordMatchesBranches(r.branchId, branchSet)
  );
  const expenses = deduplicateBiRecords(dataset.expenses).filter((e) =>
    recordMatchesBranches(e.branchId, branchSet)
  );
  const supplierPayments = deduplicateBiRecords(dataset.supplierPayments).filter((sp) =>
    recordMatchesBranches(sp.branchId, branchSet)
  );
  const cashSessions = deduplicateBiRecords(dataset.cashRegisterSessions).filter(
    (cs) =>
      recordMatchesBranches(cs.branchId, branchSet) &&
      isDateInRange(cs.sessionDate, range.startDate, range.endDate)
  );

  const incomeSummary = computeIncomeSummary(
    invoices,
    payments,
    refunds,
    range.startDate,
    range.endDate
  );
  const expenseSummary = computeExpenseSummary(
    expenses,
    canViewBiHrSalaryAggregates(actor) ? deduplicateBiRecords(dataset.salaryPayments) : [],
    supplierPayments,
    range.startDate,
    range.endDate
  );

  const activeRangedInvoices = invoices.filter(
    (inv) => !isCancelledInvoice(inv) && isDateInRange(inv.date, range.startDate, range.endDate)
  );
  const pharmacyUnitsDispensed = activeRangedInvoices.reduce(
    (sum, inv) => sum + inv.items.reduce((s, it) => s + (Number(it.quantity) || 0), 0),
    0
  );
  const pharmacyBilledPaise = activeRangedInvoices.reduce(
    (sum, inv) => sum + inv.items.reduce((s, it) => s + toPaise(it.total), 0),
    0
  );
  const consultationBilledPaise = activeRangedInvoices.reduce(
    (sum, inv) => sum + toPaise(inv.consultationFee),
    0
  );
  const serviceBilledPaise = activeRangedInvoices.reduce(
    (sum, inv) => sum + toPaise(inv.serviceFee),
    0
  );

  const supplierPayablesPaise = computeSupplierPayablesPaise(
    deduplicateBiRecords(dataset.suppliers),
    deduplicateBiRecords(dataset.purchaseInvoices)
  );

  let cashNetVariancePaise = 0;
  let flaggedCashVarianceCount = 0;
  for (const cs of cashSessions) {
    if (typeof cs.variancePaise === 'number') {
      cashNetVariancePaise += cs.variancePaise;
    }
    if (cs.isSignificantVariance || cs.varianceReviewStatus === 'Reviewed - Flagged') {
      flaggedCashVarianceCount += 1;
    }
  }

  const labOrders = deduplicateBiRecords(dataset.diagnosticOrders).filter(
    (o) =>
      (branchSet.has(resolveRecordBranchId(o.orderingBranchId)) ||
        branchSet.has(resolveRecordBranchId(o.performingBranchId))) &&
      isDateInRange((o.createdAt || '').slice(0, 10), range.startDate, range.endDate)
  );
  const labResultsVerifiedCount = deduplicateBiRecords(dataset.diagnosticResults).filter(
    (r) =>
      (branchSet.has(resolveRecordBranchId(r.orderingBranchId)) ||
        branchSet.has(resolveRecordBranchId(r.performingBranchId))) &&
      r.verificationStatus === 'Verified' &&
      isDateInRange((r.verifiedAt || r.updatedAt || '').slice(0, 10), range.startDate, range.endDate)
  ).length;

  const radiologyOrders = deduplicateBiRecords(dataset.imagingOrders).filter(
    (o) =>
      (branchSet.has(resolveRecordBranchId(o.orderingBranchId)) ||
        branchSet.has(resolveRecordBranchId(o.performingBranchId))) &&
      isDateInRange((o.createdAt || '').slice(0, 10), range.startDate, range.endDate)
  );
  const radiologyReportsVerifiedCount = deduplicateBiRecords(dataset.imagingReports).filter(
    (r) =>
      (branchSet.has(resolveRecordBranchId(r.orderingBranchId)) ||
        branchSet.has(resolveRecordBranchId(r.performingBranchId))) &&
      r.verificationStatus === 'Verified' &&
      isDateInRange((r.verifiedAt || r.updatedAt || '').slice(0, 10), range.startDate, range.endDate)
  ).length;

  const staffList = deduplicateBiRecords(dataset.staff);
  const staffBranchLookup = buildStaffBranchLookup(staffList);
  const activeStaffCount = staffList.filter(
    (s) =>
      s.employmentStatus === 'Active' &&
      (staffBranchLookup.get(s.id) || [DEFAULT_BRANCH_ID]).some((b) => branchSet.has(b))
  ).length;
  const attendanceLogsCount = deduplicateBiRecords(dataset.attendanceRecords).filter((att) => {
    const branchesForStaff = staffBranchLookup.get(att.staffId) || [DEFAULT_BRANCH_ID];
    return (
      branchesForStaff.some((b) => branchSet.has(b)) &&
      isDateInRange(att.date, range.startDate, range.endDate)
    );
  }).length;
  const pendingLeaveRequestsCount = deduplicateBiRecords(dataset.leaveRequests).filter((lr) => {
    const branchesForStaff = staffBranchLookup.get(lr.staffId) || [DEFAULT_BRANCH_ID];
    return lr.status === 'Pending' && branchesForStaff.some((b) => branchSet.has(b));
  }).length;

  const feedback = deduplicateBiRecords(dataset.patientFeedback).filter(
    (f) =>
      recordMatchesBranches(f.branchId, branchSet) &&
      isDateInRange(f.submissionDate, range.startDate, range.endDate)
  );
  const averageFeedbackRating =
    feedback.length > 0
      ? Number(
          (
            feedback.reduce((sum, f) => sum + (Number(f.overallRating) || 0), 0) /
            feedback.length
          ).toFixed(2)
        )
      : null;

  const qiResults = deduplicateBiRecords(dataset.qualityIndicatorResults).filter(
    (q) =>
      recordMatchesBranches(q.branchId, branchSet) &&
      isDateInRange((q.createdAt || '').slice(0, 10), range.startDate, range.endDate)
  );
  const qualityTargetsMetPct =
    qiResults.length > 0
      ? Math.round((qiResults.filter((q) => q.targetMet).length / qiResults.length) * 100)
      : null;

  const openOperationalTasksCount = deduplicateBiRecords(dataset.workflowTasks).filter(
    (t) =>
      recordMatchesBranches(t.branchId, branchSet) &&
      t.status !== 'Completed' &&
      t.status !== 'Cancelled'
  ).length;

  const unresolvedSafety = deduplicateBiRecords(dataset.clinicalSafetyObservations).filter(
    (s) =>
      recordMatchesBranches(s.branchId, branchSet) &&
      s.status !== 'Resolved' &&
      s.status !== 'Closed'
  ).length;
  const unresolvedInvestigations = deduplicateBiRecords(dataset.safetyInvestigations).filter(
    (s) => recordMatchesBranches(s.branchId, branchSet) && s.status !== 'Closed'
  ).length;
  const unresolvedEmergency = deduplicateBiRecords(dataset.emergencyIncidents).filter(
    (e) => recordMatchesBranches(e.branchId, branchSet) && e.status !== 'Closed'
  ).length;
  const unresolvedIpc = deduplicateBiRecords(dataset.ipcIncidents).filter(
    (i) => recordMatchesBranches(i.branchId, branchSet) && i.status !== 'Closed'
  ).length;
  const unresolvedComplaints = deduplicateBiRecords(dataset.patientComplaints).filter(
    (c) =>
      recordMatchesBranches(c.branchId, branchSet) &&
      c.status !== 'Resolved' &&
      c.status !== 'Closed'
  ).length;
  const unresolvedWasteExceptions = deduplicateBiRecords(dataset.wasteExceptions).filter(
    (w) => recordMatchesBranches(w.branchId, branchSet) && w.status !== 'Closed'
  ).length;

  if (feedback.length === 0) {
    incompleteSignals.push('No patient feedback submissions recorded in selected date window.');
  }
  if (qiResults.length === 0) {
    incompleteSignals.push('No clinical quality indicator snapshots recorded in selected period.');
  }
  if (!canFinance) {
    incompleteSignals.push(
      'Financial totals masked: detailed revenue, receivables, and expense figures require Admin or Accountant permissions.'
    );
  }

  return {
    scope: {
      startDate: range.startDate,
      endDate: range.endDate,
      clampedToMaxRange: range.clampedToMaxRange,
      authorizedBranchIds: branchResolution.authorizedBranchIds,
      selectedBranchIds: branchResolution.selectedBranchIds,
    },
    readOnlyConsolidatedNotice: true,
    noAiClinicalDecisionNotice: true,
    zeroPatientPiiNotice: true,
    financialAccessRestricted: !canFinance,
    visitsAndConsultationsCount: consultations.length,
    uniquePatientsSeenCount: uniquePatientsSet.size,
    appointmentBookingsCount: appointments.length,
    appointmentCompletedCount: appointments.filter((a) => a.status === 'Completed').length,
    appointmentCancellationsCount: appointments.filter((a) => a.status === 'Cancelled').length,
    appointmentNoShowsCount: appointments.filter((a) => a.status === 'No Show').length,
    newPatientRegistrationsCount: patients.length,
    pharmacySalesPaise: canFinance || canPharmacy ? pharmacyBilledPaise : null,
    pharmacyUnitsDispensed,
    labOrdersCount: labOrders.length,
    labResultsVerifiedCount,
    radiologyOrdersCount: radiologyOrders.length,
    radiologyReportsVerifiedCount,
    consultationBilledPaise: canFinance ? consultationBilledPaise : null,
    serviceBilledPaise: canFinance ? serviceBilledPaise : null,
    totalBilledPaise: canFinance ? incomeSummary.breakdown.grossBilledPaise : null,
    grossCollectedPaise: canFinance ? incomeSummary.breakdown.grossCollectedPaise : null,
    approvedRefundsPaise: canFinance ? incomeSummary.breakdown.approvedRefundsPaise : null,
    netCollectedPaise: canFinance ? incomeSummary.breakdown.netCollectedPaise : null,
    patientReceivablesPaise: canFinance ? incomeSummary.breakdown.patientOutstandingPaise : null,
    supplierPayablesPaise: canFinance ? supplierPayablesPaise : null,
    approvedOpexPaise: canFinance ? expenseSummary.approvedOpexPaise : null,
    pendingOpexPaise: canFinance ? expenseSummary.pendingOpexPaise : null,
    cashSessionsCount: canFinance ? cashSessions.length : null,
    cashNetVariancePaise: canFinance ? cashNetVariancePaise : null,
    flaggedCashVarianceCount: canFinance ? flaggedCashVarianceCount : null,
    notProfitStatementNotice: true,
    activeStaffCount,
    attendanceLogsCount,
    pendingLeaveRequestsCount,
    feedbackSubmissionsCount: feedback.length,
    averageFeedbackRating,
    qualityTargetsMetPct,
    openOperationalTasksCount,
    unresolvedIncidentsCount:
      unresolvedSafety +
      unresolvedInvestigations +
      unresolvedEmergency +
      unresolvedIpc +
      unresolvedComplaints +
      unresolvedWasteExceptions,
    incompleteSignals,
  };
}

// ============================================================================
// 4. FINANCIAL PERFORMANCE ANALYTICS
// ============================================================================

export function computeFinancialPerformanceBiAnalytics(params: {
  actor: BiActorContext | null | undefined;
  dataset: BiDataset;
  scope: BiQueryScope;
  rolePermissions?: RolePermissionsMatrix;
}): FinancialPerformanceBiAnalytics {
  const { actor, dataset, scope, rolePermissions } = params;
  if (!canViewBiDomain(actor, 'financial', rolePermissions) || !canViewBiFinancialAnalytics(actor)) {
    throw new Error(
      `Access denied: role (${actor?.role || 'Unknown'}) cannot view Financial Performance BI.`
    );
  }

  const branchResolution = resolveSelectedBranchScope({
    actor,
    branches: dataset.branches,
    branchScope: scope.branchScope,
  });
  const branchSet = new Set(branchResolution.selectedBranchIds);
  const range = normalizeBiDateRange(scope.startDate, scope.endDate, scope.todayStr);
  const interval: BiTrendInterval = scope.interval || 'daily';
  const canPayroll = canViewBiHrSalaryAggregates(actor);
  const incompleteSignals: string[] = [];

  if (range.clampedToMaxRange) {
    incompleteSignals.push(
      `Date range clamped to ${MAX_BI_RANGE_DAYS} days for bounded query performance.`
    );
  }

  const invoices = deduplicateBiRecords(dataset.invoices).filter((i) =>
    recordMatchesBranches(i.branchId, branchSet)
  );
  const payments = deduplicateBiRecords(dataset.payments).filter((p) =>
    recordMatchesBranches(p.branchId, branchSet)
  );
  const refunds = deduplicateBiRecords(dataset.refunds).filter((r) =>
    recordMatchesBranches(r.branchId, branchSet)
  );
  const expenses = deduplicateBiRecords(dataset.expenses).filter((e) =>
    recordMatchesBranches(e.branchId, branchSet)
  );
  const supplierPayments = deduplicateBiRecords(dataset.supplierPayments).filter((sp) =>
    recordMatchesBranches(sp.branchId, branchSet)
  );
  const salaryPayments = canPayroll
    ? deduplicateBiRecords(dataset.salaryPayments).filter((sal) =>
        recordMatchesBranches(sal.branchId, branchSet)
      )
    : [];
  const cashSessions = deduplicateBiRecords(dataset.cashRegisterSessions).filter(
    (cs) =>
      recordMatchesBranches(cs.branchId, branchSet) &&
      isDateInRange(cs.sessionDate, range.startDate, range.endDate)
  );
  const adjustments = deduplicateBiRecords(dataset.financialAdjustments).filter(
    (adj) =>
      recordMatchesBranches(adj.branchId, branchSet) &&
      isDateInRange((adj.createdAt || '').slice(0, 10), range.startDate, range.endDate)
  );

  const incomeSummary = computeIncomeSummary(
    invoices,
    payments,
    refunds,
    range.startDate,
    range.endDate
  );
  const expenseSummary = computeExpenseSummary(
    expenses,
    salaryPayments,
    supplierPayments,
    range.startDate,
    range.endDate
  );
  const supplierPayablesPaise = computeSupplierPayablesPaise(
    deduplicateBiRecords(dataset.suppliers),
    deduplicateBiRecords(dataset.purchaseInvoices)
  );

  // Trend buckets (daily / weekly / monthly)
  const bucketMap = new Map<string, FinancialBiTrendPoint>();
  const ensureBucket = (dateStr: string): FinancialBiTrendPoint => {
    const { key, label } = getBucketKey(dateStr, interval);
    let entry = bucketMap.get(key);
    if (!entry) {
      entry = {
        bucketKey: key,
        label,
        billedPaise: 0,
        grossCollectedPaise: 0,
        approvedRefundsPaise: 0,
        netCollectedPaise: 0,
        approvedOpexPaise: 0,
        cashVariancePaise: 0,
      };
      bucketMap.set(key, entry);
    }
    return entry;
  };

  for (const inv of invoices) {
    if (isCancelledInvoice(inv) || !isDateInRange(inv.date, range.startDate, range.endDate)) {
      continue;
    }
    ensureBucket(inv.date).billedPaise += toPaise(inv.grandTotal);
  }
  for (const pay of payments) {
    if (!isSuccessfulPayment(pay)) continue;
    const pDate = pay.date || (pay.timestamp || '').slice(0, 10);
    if (!isDateInRange(pDate, range.startDate, range.endDate)) continue;
    const amt = toPaise(pay.amount);
    const b = ensureBucket(pDate);
    b.grossCollectedPaise += amt;
    b.netCollectedPaise += amt;
  }
  for (const ref of refunds) {
    if (ref.status !== 'Approved' || !isDateInRange(ref.date, range.startDate, range.endDate)) {
      continue;
    }
    const amt = toPaise(ref.amount);
    const b = ensureBucket(ref.date);
    b.approvedRefundsPaise += amt;
    b.netCollectedPaise -= amt;
  }
  for (const exp of expenses) {
    if ((exp.status || 'Approved') !== 'Approved' || !isDateInRange(exp.date, range.startDate, range.endDate)) {
      continue;
    }
    ensureBucket(exp.date).approvedOpexPaise += toPaise(exp.amount);
  }
  for (const cs of cashSessions) {
    if (typeof cs.variancePaise === 'number') {
      ensureBucket(cs.sessionDate).cashVariancePaise += cs.variancePaise;
    }
  }

  const trends = Array.from(bucketMap.values()).sort((a, b) =>
    a.bucketKey.localeCompare(b.bucketKey)
  );

  // Branch breakdown
  const branchBreakdown: FinancialBranchBreakdownRow[] = branchResolution.selectedBranches.map(
    (branch) => {
      const bInv = invoices.filter((i) => resolveRecordBranchId(i.branchId) === branch.id);
      const bPay = payments.filter((p) => resolveRecordBranchId(p.branchId) === branch.id);
      const bRef = refunds.filter((r) => resolveRecordBranchId(r.branchId) === branch.id);
      const bExp = expenses.filter((e) => resolveRecordBranchId(e.branchId) === branch.id);
      const bInc = computeIncomeSummary(bInv, bPay, bRef, range.startDate, range.endDate);
      const bExpSum = computeExpenseSummary(bExp, [], [], range.startDate, range.endDate);
      const bVariance = cashSessions
        .filter((cs) => resolveRecordBranchId(cs.branchId) === branch.id)
        .reduce((sum, cs) => sum + (Number(cs.variancePaise) || 0), 0);

      return {
        branchId: branch.id,
        branchName: branch.name,
        billedPaise: bInc.breakdown.grossBilledPaise,
        grossCollectedPaise: bInc.breakdown.grossCollectedPaise,
        approvedRefundsPaise: bInc.breakdown.approvedRefundsPaise,
        netCollectedPaise: bInc.breakdown.netCollectedPaise,
        patientReceivablesPaise: bInc.breakdown.patientOutstandingPaise,
        approvedOpexPaise: bExpSum.approvedOpexPaise,
        cashVariancePaise: bVariance,
      };
    }
  );

  // Service category distribution (from net collected breakdown)
  const svcPairs = [
    { category: 'Consultation', collectedPaise: incomeSummary.breakdown.consultationPaise },
    { category: 'Pharmacy', collectedPaise: incomeSummary.breakdown.pharmacyPaise },
    { category: 'Procedures', collectedPaise: incomeSummary.breakdown.proceduresPaise },
    { category: 'Diagnostics & Imaging', collectedPaise: incomeSummary.breakdown.diagnosticsPaise },
    { category: 'Other Clinic Income', collectedPaise: incomeSummary.breakdown.otherIncomePaise },
  ];
  const svcTotal = Math.max(
    1,
    svcPairs.reduce((s, item) => s + item.collectedPaise, 0)
  );
  const serviceCategoryBreakdown = svcPairs.map((item) => ({
    ...item,
    percent: Math.round((item.collectedPaise / svcTotal) * 100),
  }));

  // Payment method distribution
  const modes = ['UPI', 'Cash', 'Card', 'Bank Transfer'];
  const totalModePaise = Math.max(
    1,
    modes.reduce((s, m) => s + (incomeSummary.paymentMethodBreakdownPaise[m] || 0), 0)
  );
  const paymentMethodDistribution = modes.map((mode) => {
    const collectedPaise = incomeSummary.paymentMethodBreakdownPaise[mode] || 0;
    return {
      mode,
      collectedPaise,
      percent: Math.round((collectedPaise / totalModePaise) * 100),
    };
  });

  // Expense category breakdown (normalized)
  const expEntries = Object.entries(expenseSummary.categoryBreakdownPaise).sort((a, b) => b[1] - a[1]);
  const totalExpCat = Math.max(
    1,
    expEntries.reduce((s, [, v]) => s + v, 0)
  );
  const expenseCategoryBreakdown = expEntries.map(([category, amountPaise]) => ({
    category,
    amountPaise,
    percent: Math.round((amountPaise / totalExpCat) * 100),
  }));

  // Cash register reconciliation
  let surplusPaise = 0;
  let shortagePaise = 0;
  let netVariancePaise = 0;
  let openSessionsCount = 0;
  let closedSessionsCount = 0;
  let flaggedVarianceCount = 0;
  for (const cs of cashSessions) {
    if (cs.status === 'Closed' || cs.immutableClosed) closedSessionsCount += 1;
    else openSessionsCount += 1;
    const v = Number(cs.variancePaise) || 0;
    netVariancePaise += v;
    if (v > 0) surplusPaise += v;
    else if (v < 0) shortagePaise += Math.abs(v);
    if (cs.isSignificantVariance || cs.varianceReviewStatus === 'Reviewed - Flagged') {
      flaggedVarianceCount += 1;
    }
  }

  const rangedRefunds = refunds.filter((r) => isDateInRange(r.date, range.startDate, range.endDate));
  const approvedRefundsCount = rangedRefunds.filter((r) => r.status === 'Approved').length;
  const pendingRefundsCount = rangedRefunds.filter((r) => r.status === 'Pending').length;
  const adjustmentsNetDeltaPaise = adjustments.reduce(
    (sum, a) => sum + (Number(a.amountDeltaPaise) || 0),
    0
  );

  if (cashSessions.length === 0) {
    incompleteSignals.push('No cash register sessions recorded in selected period/branch scope.');
  }

  return {
    scope: {
      startDate: range.startDate,
      endDate: range.endDate,
      interval,
      selectedBranchIds: branchResolution.selectedBranchIds,
    },
    isProfitStatement: false,
    accountingBasisDisclaimer:
      'Operational billing, cash collection, and expense summary only. Gross/net collections are not profit and exclude cost of goods sold, depreciation, and statutory taxes.',
    payrollCostIncluded: canPayroll,
    grossBilledPaise: incomeSummary.breakdown.grossBilledPaise,
    grossCollectedPaise: incomeSummary.breakdown.grossCollectedPaise,
    approvedRefundsPaise: incomeSummary.breakdown.approvedRefundsPaise,
    netCollectedPaise: incomeSummary.breakdown.netCollectedPaise,
    patientReceivablesPaise: incomeSummary.breakdown.patientOutstandingPaise,
    supplierPayablesPaise,
    supplierPaymentsPaise: expenseSummary.supplierPaymentsPaise,
    approvedOpexPaise: expenseSummary.approvedOpexPaise,
    pendingOpexPaise: expenseSummary.pendingOpexPaise,
    paidPayrollPaise: canPayroll ? expenseSummary.paidSalaryPaise : null,
    trends,
    branchBreakdown,
    serviceCategoryBreakdown,
    paymentMethodDistribution,
    expenseCategoryBreakdown,
    cashReconciliationSummary: {
      sessionsCount: cashSessions.length,
      openSessionsCount,
      closedSessionsCount,
      surplusPaise,
      shortagePaise,
      netVariancePaise,
      flaggedVarianceCount,
    },
    refundsAndAdjustmentsSummary: {
      approvedRefundsCount,
      approvedRefundsPaise: incomeSummary.breakdown.approvedRefundsPaise,
      pendingRefundsCount,
      adjustmentsCount: adjustments.length,
      adjustmentsNetDeltaPaise,
    },
    incompleteSignals,
  };
}

// ============================================================================
// 5. PHARMACY & INVENTORY ANALYTICS
// ============================================================================

export function computePharmacyInventoryBiAnalytics(params: {
  actor: BiActorContext | null | undefined;
  dataset: BiDataset;
  scope: BiQueryScope;
  rolePermissions?: RolePermissionsMatrix;
}): PharmacyInventoryBiAnalytics {
  const { actor, dataset, scope, rolePermissions } = params;
  if (!canViewBiDomain(actor, 'pharmacy', rolePermissions) || !canViewBiPharmacyAnalytics(actor)) {
    throw new Error(
      `Access denied: role (${actor?.role || 'Unknown'}) cannot view Pharmacy & Inventory BI.`
    );
  }

  const branchResolution = resolveSelectedBranchScope({
    actor,
    branches: dataset.branches,
    branchScope: scope.branchScope,
  });
  const branchSet = new Set(branchResolution.selectedBranchIds);
  const range = normalizeBiDateRange(scope.startDate, scope.endDate, scope.todayStr);
  const interval: BiTrendInterval = scope.interval || 'daily';
  const todayRef = ISO_DATE_RE.test(scope.todayStr || '') ? (scope.todayStr as string) : range.endDate;
  const incompleteSignals: string[] = [];

  const medicines = deduplicateBiRecords(dataset.medicines);
  const medicineById = new Map<string, Medicine>();
  medicines.forEach((m) => medicineById.set(m.id, m));

  const allBatches = deduplicateBiRecords(dataset.medicineBatches);
  const useBatches = allBatches.length > 0;
  if (!useBatches) {
    incompleteSignals.push(
      'Batch-level inventory records absent; falling back to medicine catalog stock under primary branch.'
    );
  }

  const activeInvoices = deduplicateBiRecords(dataset.invoices).filter(
    (inv) =>
      !isCancelledInvoice(inv) &&
      recordMatchesBranches(inv.branchId, branchSet) &&
      isDateInRange(inv.date, range.startDate, range.endDate)
  );

  // Sales trend + SKU movement
  const trendMap = new Map<string, { bucketKey: string; label: string; salesValuePaise: number; soldUnits: number }>();
  const skuSoldMap = new Map<string, { soldUnits: number; soldValuePaise: number; name: string }>();

  let totalSoldUnits = 0;
  let totalSalesValuePaise = 0;

  for (const inv of activeInvoices) {
    const { key, label } = getBucketKey(inv.date, interval);
    let pt = trendMap.get(key);
    if (!pt) {
      pt = { bucketKey: key, label, salesValuePaise: 0, soldUnits: 0 };
      trendMap.set(key, pt);
    }
    for (const item of inv.items) {
      const qty = Math.max(0, Number(item.quantity) || 0);
      const valPaise = toPaise(item.total);
      pt.soldUnits += qty;
      pt.salesValuePaise += valPaise;
      totalSoldUnits += qty;
      totalSalesValuePaise += valPaise;

      const medKey = item.medicineId || item.medicineName;
      const prev = skuSoldMap.get(medKey) || {
        soldUnits: 0,
        soldValuePaise: 0,
        name: item.medicineName,
      };
      prev.soldUnits += qty;
      prev.soldValuePaise += valPaise;
      skuSoldMap.set(medKey, prev);
    }
  }

  const salesTrend = Array.from(trendMap.values()).sort((a, b) =>
    a.bucketKey.localeCompare(b.bucketKey)
  );

  // Purchase vs Sales movement
  const purchases = deduplicateBiRecords(dataset.purchaseOrders).filter(
    (po) =>
      po.status !== 'Cancelled' &&
      recordMatchesBranches(po.branchId, branchSet) &&
      isDateInRange(po.date, range.startDate, range.endDate)
  );
  const supplierPayments = deduplicateBiRecords(dataset.supplierPayments).filter(
    (sp) =>
      recordMatchesBranches(sp.branchId, branchSet) &&
      isDateInRange(sp.date, range.startDate, range.endDate)
  );

  let totalPurchasedUnits = 0;
  let totalPurchasedCostPaise = 0;
  const supMap = new Map<
    string,
    {
      supplierId: string;
      supplierName: string;
      purchaseOrdersCount: number;
      orderedCostPaise: number;
      receivedUnits: number;
      paidPaise: number;
    }
  >();

  for (const po of purchases) {
    const costPaise =
      typeof po.totalPaise === 'number' ? po.totalPaise : toPaise(po.totalAmount);
    const recUnits = po.items.reduce((s, it) => s + (Number(it.receivedQuantity) || 0), 0);
    totalPurchasedUnits += recUnits;
    totalPurchasedCostPaise += costPaise;

    const sup = supMap.get(po.supplierId) || {
      supplierId: po.supplierId,
      supplierName: po.supplierName,
      purchaseOrdersCount: 0,
      orderedCostPaise: 0,
      receivedUnits: 0,
      paidPaise: 0,
    };
    sup.purchaseOrdersCount += 1;
    sup.orderedCostPaise += costPaise;
    sup.receivedUnits += recUnits;
    supMap.set(po.supplierId, sup);
  }
  for (const sp of supplierPayments) {
    const sup = supMap.get(sp.supplierId) || {
      supplierId: sp.supplierId,
      supplierName: sp.supplierName,
      purchaseOrdersCount: 0,
      orderedCostPaise: 0,
      receivedUnits: 0,
      paidPaise: 0,
    };
    sup.paidPaise += toPaise(sp.amount);
    supMap.set(sp.supplierId, sup);
  }

  // Branch inventory comparisons + global totals
  let totalStockUnitsOnHand = 0;
  let stockValuationCostPaise = 0;
  let stockValuationMrpPaise = 0;
  let lowStockSkusCount = 0;
  let expiring30DaysBatchesCount = 0;
  let expiring90DaysBatchesCount = 0;
  let expiredBatchesCount = 0;
  let quarantinedOrRecalledBatchesCount = 0;

  const skuStockByMedId = new Map<string, { units: number; costPaise: number }>();

  const branchComparisons: PharmacyBranchInventorySummary[] = branchResolution.selectedBranches.map(
    (branch) => {
      let bBatches: MedicineBatch[];
      if (useBatches) {
        bBatches = allBatches.filter((b) => resolveRecordBranchId(b.branchId) === branch.id);
      } else if (branch.id === DEFAULT_BRANCH_ID) {
        bBatches = medicines.map((m) => ({
          id: `fallback-${m.id}`,
          medicineId: m.id,
          medicineName: m.name,
          batchNumber: m.batchNumber,
          expiryDate: m.expiryDate,
          mrp: m.mrp,
          sellingPrice: m.sellingPrice,
          purchasePrice: m.purchasePrice,
          stock: m.stock,
          unit: m.unit,
          rackLocation: m.rackLocation,
          receivedDate: range.startDate,
          branchId: DEFAULT_BRANCH_ID,
        }));
      } else {
        bBatches = [];
      }

      const activeSkuUnits = new Map<string, number>();
      let bUnits = 0;
      let bCost = 0;
      let bMrp = 0;
      let bExp30 = 0;
      let bExp90 = 0;
      let bExpired = 0;
      let bQuarantined = 0;

      for (const batch of bBatches) {
        const qty = Math.max(0, Number(batch.stock) || 0);
        const unitCost = toPaise(batch.purchasePrice || batch.sellingPrice || 0);
        const unitMrp = toPaise(batch.mrp || batch.sellingPrice || 0);
        const batchCost = qty * unitCost;
        const batchMrp = qty * unitMrp;

        bUnits += qty;
        bCost += batchCost;
        bMrp += batchMrp;
        activeSkuUnits.set(
          batch.medicineId,
          (activeSkuUnits.get(batch.medicineId) || 0) + qty
        );

        const prevMed = skuStockByMedId.get(batch.medicineId) || { units: 0, costPaise: 0 };
        prevMed.units += qty;
        prevMed.costPaise += batchCost;
        skuStockByMedId.set(batch.medicineId, prevMed);

        if (batch.recalled || batch.quarantined) {
          bQuarantined += 1;
        }
        const daysLeft = daysBetweenIso(todayRef, batch.expiryDate);
        if (daysLeft < 0) bExpired += 1;
        else if (daysLeft <= 30) bExp30 += 1;
        else if (daysLeft <= 90) bExp90 += 1;
      }

      let bLowStock = 0;
      for (const [medId, units] of activeSkuUnits.entries()) {
        const med = medicineById.get(medId);
        const reorder = med ? med.reorderLevel : 10;
        if (units <= reorder) bLowStock += 1;
      }

      const bInvoices = activeInvoices.filter(
        (inv) => resolveRecordBranchId(inv.branchId) === branch.id
      );
      const bSalesValue = bInvoices.reduce(
        (sum, inv) => sum + inv.items.reduce((s, it) => s + toPaise(it.total), 0),
        0
      );
      const bSoldUnits = bInvoices.reduce(
        (sum, inv) => sum + inv.items.reduce((s, it) => s + (Number(it.quantity) || 0), 0),
        0
      );

      totalStockUnitsOnHand += bUnits;
      stockValuationCostPaise += bCost;
      stockValuationMrpPaise += bMrp;
      lowStockSkusCount += bLowStock;
      expiring30DaysBatchesCount += bExp30;
      expiring90DaysBatchesCount += bExp90;
      expiredBatchesCount += bExpired;
      quarantinedOrRecalledBatchesCount += bQuarantined;

      return {
        branchId: branch.id,
        branchName: branch.name,
        activeSkusCount: activeSkuUnits.size,
        totalUnitsOnHand: bUnits,
        stockValuationCostPaise: bCost,
        stockValuationMrpPaise: bMrp,
        lowStockCount: bLowStock,
        expiring30DaysCount: bExp30,
        expiring90DaysCount: bExp90,
        expiredBatchesCount: bExpired,
        quarantinedOrRecalledCount: bQuarantined,
        salesValuePaise: bSalesValue,
        soldUnitsCount: bSoldUnits,
      };
    }
  );

  // Build SKU movement rankings
  const allSkuIds = new Set<string>([
    ...medicines.map((m) => m.id),
    ...Array.from(skuSoldMap.keys()),
  ]);
  const skuRows: PharmacySkuMovementItem[] = Array.from(allSkuIds).map((medId) => {
    const med = medicineById.get(medId);
    const sold = skuSoldMap.get(medId) || {
      soldUnits: 0,
      soldValuePaise: 0,
      name: med?.name || medId,
    };
    const stockInfo = skuStockByMedId.get(medId) || { units: 0, costPaise: 0 };
    return {
      medicineId: medId,
      medicineName: med?.name || sold.name,
      category: med?.category || 'General',
      soldUnits: sold.soldUnits,
      soldValuePaise: sold.soldValuePaise,
      currentStockUnits: stockInfo.units,
      reorderLevel: med?.reorderLevel ?? 0,
      stockValuationCostPaise: stockInfo.costPaise,
    };
  });

  const fastMovingSkus = [...skuRows]
    .filter((s) => s.soldUnits > 0)
    .sort((a, b) => b.soldUnits - a.soldUnits || b.soldValuePaise - a.soldValuePaise)
    .slice(0, 10);

  const slowMovingSkus = [...skuRows]
    .filter((s) => s.currentStockUnits > 0)
    .sort((a, b) => a.soldUnits - b.soldUnits || b.currentStockUnits - a.currentStockUnits)
    .slice(0, 10);

  return {
    scope: {
      startDate: range.startDate,
      endDate: range.endDate,
      interval,
      selectedBranchIds: branchResolution.selectedBranchIds,
    },
    readOnlyNotice: true,
    clinicalSubstitutionGenerated: false,
    totalSoldUnits,
    totalSalesValuePaise,
    totalPurchasedUnits,
    totalPurchasedCostPaise,
    totalStockUnitsOnHand,
    stockValuationCostPaise,
    stockValuationMrpPaise,
    lowStockSkusCount,
    expiring30DaysBatchesCount,
    expiring90DaysBatchesCount,
    expiredBatchesCount,
    quarantinedOrRecalledBatchesCount,
    salesTrend,
    fastMovingSkus,
    slowMovingSkus,
    supplierProcurementSummary: Array.from(supMap.values()).sort(
      (a, b) => b.orderedCostPaise - a.orderedCostPaise
    ),
    branchComparisons,
    incompleteSignals,
  };
}

// ============================================================================
// 6. APPOINTMENT & CLINIC OPERATIONS ANALYTICS
// ============================================================================

export function computeClinicalOpsBiAnalytics(params: {
  actor: BiActorContext | null | undefined;
  dataset: BiDataset;
  scope: BiQueryScope;
  rolePermissions?: RolePermissionsMatrix;
}): ClinicalOpsBiAnalytics {
  const { actor, dataset, scope, rolePermissions } = params;
  if (!canViewBiDomain(actor, 'operations', rolePermissions)) {
    throw new Error(
      `Access denied: role (${actor?.role || 'Unknown'}) cannot view Clinic Operations BI.`
    );
  }

  const branchResolution = resolveSelectedBranchScope({
    actor,
    branches: dataset.branches,
    branchScope: scope.branchScope,
  });
  const branchSet = new Set(branchResolution.selectedBranchIds);
  const range = normalizeBiDateRange(scope.startDate, scope.endDate, scope.todayStr);
  const incompleteSignals: string[] = [];

  const appointments = deduplicateBiRecords(dataset.appointments).filter(
    (a) =>
      recordMatchesBranches(a.branchId, branchSet) &&
      isDateInRange(a.date, range.startDate, range.endDate)
  );
  const consultations = deduplicateBiRecords(dataset.consultations).filter(
    (c) =>
      recordMatchesBranches(c.branchId, branchSet) &&
      isDateInRange(c.date, range.startDate, range.endDate)
  );

  const totalAppointmentsCount = appointments.length;
  const completedAppointmentsCount = appointments.filter((a) => a.status === 'Completed').length;
  const cancelledAppointmentsCount = appointments.filter((a) => a.status === 'Cancelled').length;
  const noShowAppointmentsCount = appointments.filter((a) => a.status === 'No Show').length;
  const scheduledOrCheckedInCount = appointments.filter(
    (a) =>
      a.status === 'Scheduled' ||
      a.status === 'Checked In' ||
      a.status === 'Waiting' ||
      a.status === 'Called' ||
      a.status === 'In Consultation'
  ).length;

  const pct = (part: number, total: number) =>
    total > 0 ? Math.round((part / total) * 100) : 0;

  // Wait-time metrics ONLY where reliable check-in & call timestamps exist
  const waitSamples: number[] = [];
  for (const apt of appointments) {
    const wait = computeWaitMinutesIfValid(apt);
    if (wait !== null) waitSamples.push(wait);
  }
  waitSamples.sort((a, b) => a - b);

  const waitTimeAvailable = waitSamples.length > 0;
  const averageWaitMinutes = waitTimeAvailable
    ? Math.round(waitSamples.reduce((s, w) => s + w, 0) / waitSamples.length)
    : null;
  const medianWaitMinutes = waitTimeAvailable
    ? waitSamples[Math.floor(waitSamples.length / 2)]
    : null;
  const waitTimeUnavailableReason = waitTimeAvailable
    ? undefined
    : 'Unavailable: no appointments in selected range contain both valid check-in and queue-call timestamps.';

  if (!waitTimeAvailable && totalAppointmentsCount > 0) {
    incompleteSignals.push(waitTimeUnavailableReason as string);
  }

  // Doctor workload (aggregates only — zero patient names/diagnoses)
  const docMap = new Map<
    string,
    {
      doctorName: string;
      appointmentsCount: number;
      consultationsCount: number;
      completedAppointmentsCount: number;
    }
  >();
  for (const apt of appointments) {
    const key = apt.doctorName || 'Unassigned';
    const row = docMap.get(key) || {
      doctorName: key,
      appointmentsCount: 0,
      consultationsCount: 0,
      completedAppointmentsCount: 0,
    };
    row.appointmentsCount += 1;
    if (apt.status === 'Completed') row.completedAppointmentsCount += 1;
    docMap.set(key, row);
  }
  for (const cons of consultations) {
    const key = cons.doctorName || 'Unassigned';
    const row = docMap.get(key) || {
      doctorName: key,
      appointmentsCount: 0,
      consultationsCount: 0,
      completedAppointmentsCount: 0,
    };
    row.consultationsCount += 1;
    docMap.set(key, row);
  }

  // Department workload
  const deptMap = new Map<
    string,
    {
      department: string;
      appointmentsCount: number;
      completedCount: number;
      cancelledOrNoShowCount: number;
    }
  >();
  for (const apt of appointments) {
    const dept = apt.department || 'General OPD';
    const row = deptMap.get(dept) || {
      department: dept,
      appointmentsCount: 0,
      completedCount: 0,
      cancelledOrNoShowCount: 0,
    };
    row.appointmentsCount += 1;
    if (apt.status === 'Completed') row.completedCount += 1;
    if (apt.status === 'Cancelled' || apt.status === 'No Show') {
      row.cancelledOrNoShowCount += 1;
    }
    deptMap.set(dept, row);
  }

  // Resource / Room utilization from real ClinicResource & ResourceBooking records
  const resources = deduplicateBiRecords(dataset.clinicResources).filter((r) =>
    recordMatchesBranches(r.branchId, branchSet)
  );
  const bookings = deduplicateBiRecords(dataset.resourceBookings).filter(
    (b) =>
      recordMatchesBranches(b.branchId, branchSet) &&
      isDateInRange((b.startDateTime || '').slice(0, 10), range.startDate, range.endDate)
  );
  const resourceTracked = resources.length > 0 || bookings.length > 0;
  if (!resourceTracked) {
    incompleteSignals.push(
      'Room/resource utilization unavailable: no clinic resource or room booking records found for selected scope.'
    );
  }

  // Follow-up completion trends (linked back via consultation branch or patient branch fallback)
  const consBranchById = new Map<string, string>();
  deduplicateBiRecords(dataset.consultations).forEach((c) => {
    consBranchById.set(c.id, resolveRecordBranchId(c.branchId));
  });
  const followUps = deduplicateBiRecords(dataset.followUps).filter((f) => {
    const branchId = consBranchById.get(f.consultationId) || DEFAULT_BRANCH_ID;
    return (
      branchSet.has(branchId) &&
      isDateInRange(f.recommendedDate, range.startDate, range.endDate)
    );
  });
  const completedFollowUps = followUps.filter((f) => f.status === 'Completed').length;
  const activeFollowUps = followUps.filter((f) => f.status !== 'Cancelled').length;

  const journeyAnalytics: PatientJourneyAnalytics = computePatientJourneyAnalytics({
    appointments: deduplicateBiRecords(dataset.appointments),
    consultations: deduplicateBiRecords(dataset.consultations),
    visitClosures: deduplicateBiRecords(dataset.visitClosures),
    followUps: deduplicateBiRecords(dataset.followUps),
    feedbacks: deduplicateBiRecords(dataset.patientFeedback),
    branches: dataset.branches,
    branchIds: branchResolution.selectedBranchIds,
    startDate: range.startDate,
    endDate: range.endDate,
  });

  return {
    scope: {
      startDate: range.startDate,
      endDate: range.endDate,
      selectedBranchIds: branchResolution.selectedBranchIds,
    },
    zeroPatientPiiNotice: true,
    noClinicalDecisionNotice: true,
    totalAppointmentsCount,
    completedAppointmentsCount,
    scheduledOrCheckedInCount,
    cancelledAppointmentsCount,
    noShowAppointmentsCount,
    utilizationRatePct: pct(completedAppointmentsCount, totalAppointmentsCount),
    cancellationRatePct: pct(cancelledAppointmentsCount, totalAppointmentsCount),
    noShowRatePct: pct(noShowAppointmentsCount, totalAppointmentsCount),
    waitTimeAvailable,
    waitTimeSampleCount: waitSamples.length,
    averageWaitMinutes,
    medianWaitMinutes,
    waitTimeUnavailableReason,
    consultationsCount: consultations.length,
    queueBreakdown: {
      scheduledCount: appointments.filter((a) => a.status === 'Scheduled').length,
      checkedInWaitingCount: appointments.filter(
        (a) =>
          a.status === 'Checked In' ||
          a.status === 'Waiting' ||
          a.status === 'Paused' ||
          a.status === 'Called'
      ).length,
      inConsultationCount: appointments.filter((a) => a.status === 'In Consultation').length,
      completedCount: completedAppointmentsCount,
    },
    doctorWorkload: Array.from(docMap.values()).sort(
      (a, b) =>
        b.consultationsCount + b.appointmentsCount - (a.consultationsCount + a.appointmentsCount)
    ),
    departmentWorkload: Array.from(deptMap.values()).sort(
      (a, b) => b.appointmentsCount - a.appointmentsCount
    ),
    resourceUtilization: {
      tracked: resourceTracked,
      totalResources: resources.length,
      activeBookingsCount: bookings.filter((b) => b.status === 'Booked').length,
      completedBookingsCount: bookings.filter((b) => b.status === 'Completed').length,
      unavailableReason: resourceTracked
        ? undefined
        : 'No room/resource scheduling records available in selected scope.',
    },
    followUpSummary: {
      totalRecommended: followUps.length,
      scheduledCount: followUps.filter((f) => f.status === 'Scheduled').length,
      completedCount: completedFollowUps,
      overdueCount: followUps.filter((f) => f.status === 'Overdue').length,
      completionRatePct: pct(completedFollowUps, activeFollowUps),
    },
    journeyAnalytics,
    incompleteSignals,
  };
}

// ============================================================================
// 7. HR & WORKFORCE ANALYTICS (STRICT COMPENSATION PRIVACY GATING)
// ============================================================================

export function computeHrWorkforceBiAnalytics(params: {
  actor: BiActorContext | null | undefined;
  dataset: BiDataset;
  scope: BiQueryScope;
  rolePermissions?: RolePermissionsMatrix;
}): HrWorkforceBiAnalytics {
  const { actor, dataset, scope, rolePermissions } = params;
  if (!canViewBiDomain(actor, 'hrWorkforce', rolePermissions)) {
    throw new Error(
      `Access denied: role (${actor?.role || 'Unknown'}) cannot view HR & Workforce BI.`
    );
  }

  const branchResolution = resolveSelectedBranchScope({
    actor,
    branches: dataset.branches,
    branchScope: scope.branchScope,
  });
  const branchSet = new Set(branchResolution.selectedBranchIds);
  const range = normalizeBiDateRange(scope.startDate, scope.endDate, scope.todayStr);
  const payrollCostAuthorized = canViewBiHrSalaryAggregates(actor);
  const incompleteSignals: string[] = [];

  const allStaff = deduplicateBiRecords(dataset.staff);
  const staffBranchLookup = buildStaffBranchLookup(allStaff);
  const scopedStaff = allStaff.filter((s) =>
    (staffBranchLookup.get(s.id) || [DEFAULT_BRANCH_ID]).some((b) => branchSet.has(b))
  );
  const activeStaff = scopedStaff.filter((s) => s.employmentStatus === 'Active');

  const attendance = deduplicateBiRecords(dataset.attendanceRecords).filter((att) => {
    const branchesForStaff = staffBranchLookup.get(att.staffId) || [DEFAULT_BRANCH_ID];
    return (
      branchesForStaff.some((b) => branchSet.has(b)) &&
      isDateInRange(att.date, range.startDate, range.endDate)
    );
  });

  const presentCount = attendance.filter((a) => a.status === 'Present').length;
  const lateCount = attendance.filter((a) => a.status === 'Late').length;
  const halfDayCount = attendance.filter((a) => a.status === 'Half Day').length;
  const absentCount = attendance.filter((a) => a.status === 'Absent').length;
  const onLeaveCount = attendance.filter((a) => a.status === 'On Leave').length;
  const presentOrLateRatePct =
    attendance.length > 0
      ? Math.round(((presentCount + lateCount) / attendance.length) * 100)
      : 0;

  const attTrendMap = new Map<
    string,
    { date: string; presentCount: number; lateCount: number; absentOrLeaveCount: number }
  >();
  for (const att of attendance) {
    const d = att.date.slice(0, 10);
    const pt = attTrendMap.get(d) || {
      date: d,
      presentCount: 0,
      lateCount: 0,
      absentOrLeaveCount: 0,
    };
    if (att.status === 'Present') pt.presentCount += 1;
    else if (att.status === 'Late') pt.lateCount += 1;
    else if (att.status === 'Absent' || att.status === 'On Leave') pt.absentOrLeaveCount += 1;
    attTrendMap.set(d, pt);
  }

  const leaves = deduplicateBiRecords(dataset.leaveRequests).filter((lr) => {
    const branchesForStaff = staffBranchLookup.get(lr.staffId) || [DEFAULT_BRANCH_ID];
    return (
      branchesForStaff.some((b) => branchSet.has(b)) &&
      isDateInRange(lr.startDate, range.startDate, range.endDate)
    );
  });
  const leaveByTypeMap = new Map<string, number>();
  for (const lr of leaves) {
    leaveByTypeMap.set(lr.leaveType, (leaveByTypeMap.get(lr.leaveType) || 0) + 1);
  }

  const schedules = deduplicateBiRecords(dataset.dutySchedules).filter((ds) => {
    const branchesForStaff = staffBranchLookup.get(ds.staffId) || [DEFAULT_BRANCH_ID];
    return (
      ds.status !== 'Cancelled' &&
      branchesForStaff.some((b) => branchSet.has(b)) &&
      isDateInRange(ds.date, range.startDate, range.endDate)
    );
  });

  const deptWorkloadMap = new Map<
    string,
    { department: string; staffCount: number; scheduledShiftsCount: number }
  >();
  for (const s of activeStaff) {
    const dept = s.department || 'General';
    const row = deptWorkloadMap.get(dept) || {
      department: dept,
      staffCount: 0,
      scheduledShiftsCount: 0,
    };
    row.staffCount += 1;
    deptWorkloadMap.set(dept, row);
  }
  const staffDeptLookup = new Map<string, string>();
  allStaff.forEach((s) => staffDeptLookup.set(s.id, s.department || 'General'));
  for (const ds of schedules) {
    const dept = staffDeptLookup.get(ds.staffId) || 'General';
    const row = deptWorkloadMap.get(dept) || {
      department: dept,
      staffCount: 0,
      scheduledShiftsCount: 0,
    };
    row.scheduledShiftsCount += 1;
    deptWorkloadMap.set(dept, row);
  }

  // Overtime check: only report if explicit numeric overtimeMinutes exists on records
  let overtimeSum = 0;
  let overtimeRecordFound = false;
  for (const att of attendance as Array<StaffAttendanceRecord & { overtimeMinutes?: number }>) {
    if (typeof att.overtimeMinutes === 'number' && Number.isFinite(att.overtimeMinutes)) {
      overtimeSum += Math.max(0, att.overtimeMinutes);
      overtimeRecordFound = true;
    }
  }
  if (!overtimeRecordFound) {
    incompleteSignals.push(
      'Overtime hours unavailable: source attendance logs record late/early departure flags without overtime duration fields.'
    );
  }

  const payrollRuns = deduplicateBiRecords(dataset.payrollRuns).filter(
    (pr) =>
      pr.status !== 'Cancelled' &&
      recordMatchesBranches(pr.branchId, branchSet) &&
      isDateInRange(
        `${pr.salaryPeriod}-01`,
        `${range.startDate.slice(0, 7)}-01`,
        `${range.endDate.slice(0, 7)}-28`
      )
  );
  const salaryPayments = deduplicateBiRecords(dataset.salaryPayments).filter(
    (sp) =>
      sp.paymentStatus === 'Paid' &&
      recordMatchesBranches(sp.branchId, branchSet) &&
      isDateInRange(sp.paymentDate, range.startDate, range.endDate)
  );

  const pendingLeaveApprovals = deduplicateBiRecords(dataset.leaveRequests).filter((lr) => {
    const branchesForStaff = staffBranchLookup.get(lr.staffId) || [DEFAULT_BRANCH_ID];
    return lr.status === 'Pending' && branchesForStaff.some((b) => branchSet.has(b));
  }).length;

  let totalPaidPayrollPaise: number | null = null;
  const payrollByBranch: HrWorkforceBiAnalytics['payrollByBranch'] = [];
  const payrollByDepartment: HrWorkforceBiAnalytics['payrollByDepartment'] = [];

  if (payrollCostAuthorized) {
    totalPaidPayrollPaise = sumPaise(salaryPayments.map((s) => s.netAmount));

    const branchMap = new Map<
      string,
      { branchId: string; branchName: string; runsCount: number; netPayablePaise: number; paidPaise: number }
    >();
    branchResolution.selectedBranches.forEach((b) =>
      branchMap.set(b.id, {
        branchId: b.id,
        branchName: b.name,
        runsCount: 0,
        netPayablePaise: 0,
        paidPaise: 0,
      })
    );
    const deptPayMap = new Map<
      string,
      { department: string; runsCount: number; netPayablePaise: number; paidPaise: number }
    >();

    for (const pr of payrollRuns) {
      const bId = resolveRecordBranchId(pr.branchId);
      const bRow = branchMap.get(bId);
      if (bRow) {
        bRow.runsCount += 1;
        bRow.netPayablePaise += Number(pr.netPayablePaise) || 0;
        bRow.paidPaise += Number(pr.paidAmountPaise) || 0;
      }
      const dRow = deptPayMap.get(pr.department || 'General') || {
        department: pr.department || 'General',
        runsCount: 0,
        netPayablePaise: 0,
        paidPaise: 0,
      };
      dRow.runsCount += 1;
      dRow.netPayablePaise += Number(pr.netPayablePaise) || 0;
      dRow.paidPaise += Number(pr.paidAmountPaise) || 0;
      deptPayMap.set(pr.department || 'General', dRow);
    }

    payrollByBranch.push(...Array.from(branchMap.values()));
    payrollByDepartment.push(...Array.from(deptPayMap.values()));
  } else {
    incompleteSignals.push(
      'Payroll & compensation cost aggregates withheld: restricted to Admin and Accountant roles.'
    );
  }

  return {
    scope: {
      startDate: range.startDate,
      endDate: range.endDate,
      selectedBranchIds: branchResolution.selectedBranchIds,
    },
    payrollCostAuthorized,
    compensationPrivacyNotice: payrollCostAuthorized
      ? 'Branch/department aggregate payroll totals only; individual staff salary slips remain restricted to HR & Payroll.'
      : 'Restricted: individual compensation and aggregate payroll cost figures are hidden for your role.',
    totalActiveStaff: activeStaff.length,
    attendanceSummary: {
      totalRecords: attendance.length,
      presentCount,
      lateCount,
      halfDayCount,
      absentCount,
      onLeaveCount,
      presentOrLateRatePct,
    },
    attendanceTrend: Array.from(attTrendMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    ),
    leaveSummary: {
      totalRequests: leaves.length,
      pendingCount: leaves.filter((l) => l.status === 'Pending').length,
      approvedCount: leaves.filter((l) => l.status === 'Approved').length,
      rejectedCount: leaves.filter((l) => l.status === 'Rejected').length,
      byType: Array.from(leaveByTypeMap.entries()).map(([leaveType, count]) => ({
        leaveType,
        count,
      })),
    },
    dutyWorkloadByDepartment: Array.from(deptWorkloadMap.values()).sort(
      (a, b) => b.staffCount - a.staffCount
    ),
    overtimeTracked: overtimeRecordFound,
    overtimeTotalMinutes: overtimeRecordFound ? overtimeSum : null,
    overtimeUnavailableNotice: overtimeRecordFound
      ? 'Aggregated from explicit overtime minutes recorded on attendance logs.'
      : 'Overtime hours are not tracked in source attendance records.',
    pendingHrActions: {
      pendingLeaveApprovals,
      draftPayrollRuns: payrollRuns.filter((p) => p.status === 'Draft').length,
      underReviewPayrollRuns: payrollRuns.filter((p) => p.status === 'Under Review').length,
    },
    totalPaidPayrollPaise,
    payrollByBranch,
    payrollByDepartment,
    incompleteSignals,
  };
}

// ============================================================================
// 8. QUALITY & PATIENT EXPERIENCE ANALYTICS (ZERO PATIENT PII)
// ============================================================================

export function computeQualityExperienceBiAnalytics(params: {
  actor: BiActorContext | null | undefined;
  dataset: BiDataset;
  scope: BiQueryScope;
  rolePermissions?: RolePermissionsMatrix;
}): QualityExperienceBiAnalytics {
  const { actor, dataset, scope, rolePermissions } = params;
  if (!canViewBiDomain(actor, 'quality', rolePermissions)) {
    throw new Error(
      `Access denied: role (${actor?.role || 'Unknown'}) cannot view Quality & Experience BI.`
    );
  }

  const branchResolution = resolveSelectedBranchScope({
    actor,
    branches: dataset.branches,
    branchScope: scope.branchScope,
  });
  const branchSet = new Set(branchResolution.selectedBranchIds);
  const range = normalizeBiDateRange(scope.startDate, scope.endDate, scope.todayStr);
  const incompleteSignals: string[] = [];

  const feedback = deduplicateBiRecords(dataset.patientFeedback).filter(
    (f) =>
      recordMatchesBranches(f.branchId, branchSet) &&
      isDateInRange(f.submissionDate, range.startDate, range.endDate)
  );
  const ratingScaleMax = feedback[0]?.ratingScaleMax || 5;
  const averageOverallRating =
    feedback.length > 0
      ? Number(
          (
            feedback.reduce((sum, f) => sum + (Number(f.overallRating) || 0), 0) /
            feedback.length
          ).toFixed(2)
        )
      : null;

  const complaints = deduplicateBiRecords(dataset.patientComplaints).filter(
    (c) =>
      recordMatchesBranches(c.branchId, branchSet) &&
      isDateInRange(c.submissionDate, range.startDate, range.endDate)
  );

  const indicators = deduplicateBiRecords(dataset.qualityIndicators).filter(
    (qi) => qi.active && (qi.branchId === 'ALL' || branchSet.has(resolveRecordBranchId(qi.branchId)))
  );
  const qiResults = deduplicateBiRecords(dataset.qualityIndicatorResults).filter(
    (r) =>
      recordMatchesBranches(r.branchId, branchSet) &&
      isDateInRange((r.createdAt || '').slice(0, 10), range.startDate, range.endDate)
  );
  const targetsMetCount = qiResults.filter((r) => r.targetMet).length;

  const clinicalSafety = deduplicateBiRecords(dataset.clinicalSafetyObservations).filter(
    (s) =>
      recordMatchesBranches(s.branchId, branchSet) &&
      isDateInRange((s.reportedAt || s.createdAt || '').slice(0, 10), range.startDate, range.endDate)
  );
  const investigations = deduplicateBiRecords(dataset.safetyInvestigations).filter(
    (inv) =>
      recordMatchesBranches(inv.branchId, branchSet) &&
      isDateInRange(inv.incidentDate, range.startDate, range.endDate)
  );
  const emergencyIncidents = deduplicateBiRecords(dataset.emergencyIncidents).filter(
    (e) =>
      recordMatchesBranches(e.branchId, branchSet) &&
      isDateInRange(e.incidentDate, range.startDate, range.endDate)
  );

  const ipcIncidents = deduplicateBiRecords(dataset.ipcIncidents).filter(
    (i) =>
      recordMatchesBranches(i.branchId, branchSet) &&
      isDateInRange(i.incidentDate, range.startDate, range.endDate)
  );
  const handHygiene = deduplicateBiRecords(dataset.ipcHandHygieneObservations).filter(
    (h) =>
      recordMatchesBranches(h.branchId, branchSet) &&
      isDateInRange(h.observationDate, range.startDate, range.endDate)
  );
  const hhCompliant = handHygiene.filter((h) => h.outcome === 'Compliant').length;
  const ipcAudits = deduplicateBiRecords(dataset.ipcAudits).filter(
    (a) =>
      recordMatchesBranches(a.branchId, branchSet) &&
      isDateInRange(a.scheduledDate, range.startDate, range.endDate)
  );

  const maintReqs = deduplicateBiRecords(dataset.maintenanceRequests).filter((m) =>
    recordMatchesBranches(m.branchId, branchSet)
  );
  const workOrders = deduplicateBiRecords(dataset.workOrders).filter((w) =>
    recordMatchesBranches(w.branchId, branchSet)
  );
  const wasteCollections = deduplicateBiRecords(dataset.wasteCollections).filter(
    (wc) =>
      recordMatchesBranches(wc.branchId, branchSet) &&
      isDateInRange(wc.collectionDate, range.startDate, range.endDate)
  );
  const wasteExceptions = deduplicateBiRecords(dataset.wasteExceptions).filter((we) =>
    recordMatchesBranches(we.branchId, branchSet)
  );

  const qcRecords = deduplicateBiRecords(dataset.diagnosticQcRecords).filter(
    (q) =>
      recordMatchesBranches(q.branchId, branchSet) &&
      isDateInRange((q.timestamp || q.createdAt || '').slice(0, 10), range.startDate, range.endDate)
  );

  if (feedback.length === 0) {
    incompleteSignals.push('No patient feedback submissions in selected range.');
  }
  if (qcRecords.length === 0) {
    incompleteSignals.push('No diagnostic QC records logged in selected range.');
  }

  return {
    scope: {
      startDate: range.startDate,
      endDate: range.endDate,
      selectedBranchIds: branchResolution.selectedBranchIds,
    },
    zeroPatientPiiNotice: true,
    feedback: {
      totalCount: feedback.length,
      averageOverallRating,
      ratingScaleMax,
    },
    complaints: {
      totalCount: complaints.length,
      openCount: complaints.filter((c) => c.status !== 'Resolved' && c.status !== 'Closed').length,
      resolvedOrClosedCount: complaints.filter(
        (c) => c.status === 'Resolved' || c.status === 'Closed'
      ).length,
      escalatedCount: complaints.filter((c) => Boolean(c.escalated)).length,
      highOrUrgentCount: complaints.filter(
        (c) => c.priority === 'High' || c.priority === 'Urgent'
      ).length,
    },
    qualityIndicators: {
      activeIndicatorsCount: indicators.length,
      snapshotsInRangeCount: qiResults.length,
      targetsMetCount,
      targetsMissedCount: qiResults.length - targetsMetCount,
      targetMetPct:
        qiResults.length > 0 ? Math.round((targetsMetCount / qiResults.length) * 100) : null,
    },
    safetyAndIncidents: {
      clinicalSafetyOpenCount: clinicalSafety.filter(
        (s) => s.status !== 'Resolved' && s.status !== 'Closed'
      ).length,
      clinicalSafetyTotalCount: clinicalSafety.length,
      safetyInvestigationsOpenCount: investigations.filter((i) => i.status !== 'Closed').length,
      safetyInvestigationsTotalCount: investigations.length,
      emergencyIncidentsOpenCount: emergencyIncidents.filter((e) => e.status !== 'Closed').length,
      emergencyIncidentsTotalCount: emergencyIncidents.length,
    },
    infectionControl: {
      ipcIncidentsOpenCount: ipcIncidents.filter((i) => i.status !== 'Closed').length,
      ipcIncidentsTotalCount: ipcIncidents.length,
      handHygieneObservationsCount: handHygiene.length,
      handHygieneCompliancePct:
        handHygiene.length > 0 ? Math.round((hhCompliant / handHygiene.length) * 100) : null,
      ipcAuditsCount: ipcAudits.length,
    },
    maintenanceAndWaste: {
      openMaintenanceRequestsCount: maintReqs.filter(
        (m) => m.status !== 'Completed' && m.status !== 'Rejected' && m.status !== 'Cancelled'
      ).length,
      openWorkOrdersCount: workOrders.filter(
        (w) => w.status !== 'Completed' && w.status !== 'Cancelled'
      ).length,
      wasteCollectionsCount: wasteCollections.length,
      openWasteExceptionsCount: wasteExceptions.filter((w) => w.status !== 'Closed').length,
    },
    diagnosticQuality: {
      qcRecordsCount: qcRecords.length,
      qcPassedCount: qcRecords.filter(
        (q) => q.reviewStatus === 'Passed' || q.reviewStatus === 'Cleared'
      ).length,
      qcFailedOrBlockedCount: qcRecords.filter(
        (q) =>
          q.reviewStatus === 'Failed' ||
          q.reviewStatus === 'Corrective Action Required' ||
          Boolean(q.blocksTestProcessing)
      ).length,
    },
    incompleteSignals,
  };
}

// ============================================================================
// 9. MULTI-BRANCH COMPARISON (AUTHORIZED BRANCHES ONLY)
// ============================================================================

export function computeMultiBranchComparison(params: {
  actor: BiActorContext | null | undefined;
  dataset: BiDataset;
  scope: BiQueryScope;
  rolePermissions?: RolePermissionsMatrix;
}): BranchComparisonRow[] {
  const { actor, dataset, scope, rolePermissions } = params;
  if (!canViewBiDomain(actor, 'branchComparison', rolePermissions)) {
    throw new Error(
      `Access denied: role (${actor?.role || 'Unknown'}) cannot view Multi-Branch Comparison.`
    );
  }

  const branchResolution = resolveSelectedBranchScope({
    actor,
    branches: dataset.branches,
    branchScope: scope.branchScope,
  });
  const range = normalizeBiDateRange(scope.startDate, scope.endDate, scope.todayStr);
  const canFinance = canViewBiFinancialAnalytics(actor);
  const canPharmacy = canViewBiPharmacyAnalytics(actor);

  const invoices = deduplicateBiRecords(dataset.invoices);
  const payments = deduplicateBiRecords(dataset.payments);
  const refunds = deduplicateBiRecords(dataset.refunds);
  const expenses = deduplicateBiRecords(dataset.expenses);
  const appointments = deduplicateBiRecords(dataset.appointments);
  const consultations = deduplicateBiRecords(dataset.consultations);
  const batches = deduplicateBiRecords(dataset.medicineBatches);
  const staff = deduplicateBiRecords(dataset.staff);
  const staffBranches = buildStaffBranchLookup(staff);
  const workflowTasks = deduplicateBiRecords(dataset.workflowTasks);
  const feedback = deduplicateBiRecords(dataset.patientFeedback);
  const clinicalSafety = deduplicateBiRecords(dataset.clinicalSafetyObservations);
  const emergencyInc = deduplicateBiRecords(dataset.emergencyIncidents);
  const ipcInc = deduplicateBiRecords(dataset.ipcIncidents);

  return branchResolution.selectedBranches.map((branch) => {
    const bInv = invoices.filter((i) => resolveRecordBranchId(i.branchId) === branch.id);
    const bPay = payments.filter((p) => resolveRecordBranchId(p.branchId) === branch.id);
    const bRef = refunds.filter((r) => resolveRecordBranchId(r.branchId) === branch.id);
    const bExp = expenses.filter((e) => resolveRecordBranchId(e.branchId) === branch.id);

    const bInc = canFinance
      ? computeIncomeSummary(bInv, bPay, bRef, range.startDate, range.endDate)
      : null;
    const bExpSum = canFinance
      ? computeExpenseSummary(bExp, [], [], range.startDate, range.endDate)
      : null;

    const bApts = appointments.filter(
      (a) =>
        resolveRecordBranchId(a.branchId) === branch.id &&
        isDateInRange(a.date, range.startDate, range.endDate)
    );
    const bCons = consultations.filter(
      (c) =>
        resolveRecordBranchId(c.branchId) === branch.id &&
        isDateInRange(c.date, range.startDate, range.endDate)
    );

    const bActiveRangedInv = bInv.filter(
      (i) => !isCancelledInvoice(i) && isDateInRange(i.date, range.startDate, range.endDate)
    );
    const bPharmSalesPaise = bActiveRangedInv.reduce(
      (sum, inv) => sum + inv.items.reduce((s, it) => s + toPaise(it.total), 0),
      0
    );
    const bDispensedUnits = bActiveRangedInv.reduce(
      (sum, inv) => sum + inv.items.reduce((s, it) => s + (Number(it.quantity) || 0), 0),
      0
    );
    const bStockValuation = batches
      .filter((bt) => resolveRecordBranchId(bt.branchId) === branch.id)
      .reduce(
        (sum, bt) =>
          sum + Math.max(0, Number(bt.stock) || 0) * toPaise(bt.purchasePrice || bt.sellingPrice || 0),
        0
      );

    const bStaffCount = staff.filter(
      (s) =>
        s.employmentStatus === 'Active' &&
        (staffBranches.get(s.id) || [DEFAULT_BRANCH_ID]).includes(branch.id)
    ).length;

    const bOpenTasks = workflowTasks.filter(
      (t) =>
        resolveRecordBranchId(t.branchId) === branch.id &&
        t.status !== 'Completed' &&
        t.status !== 'Cancelled'
    ).length;

    const bUnresolvedInc =
      clinicalSafety.filter(
        (s) =>
          resolveRecordBranchId(s.branchId) === branch.id &&
          s.status !== 'Resolved' &&
          s.status !== 'Closed'
      ).length +
      emergencyInc.filter(
        (e) => resolveRecordBranchId(e.branchId) === branch.id && e.status !== 'Closed'
      ).length +
      ipcInc.filter(
        (i) => resolveRecordBranchId(i.branchId) === branch.id && i.status !== 'Closed'
      ).length;

    const bFeedback = feedback.filter(
      (f) =>
        resolveRecordBranchId(f.branchId) === branch.id &&
        isDateInRange(f.submissionDate, range.startDate, range.endDate)
    );
    const avgFb =
      bFeedback.length > 0
        ? Number(
            (
              bFeedback.reduce((s, f) => s + (Number(f.overallRating) || 0), 0) /
              bFeedback.length
            ).toFixed(2)
          )
        : null;

    return {
      branchId: branch.id,
      branchName: branch.name,
      branchCode: branch.code,
      active: branch.active,
      billedPaise: canFinance && bInc ? bInc.breakdown.grossBilledPaise : null,
      netCollectedPaise: canFinance && bInc ? bInc.breakdown.netCollectedPaise : null,
      approvedOpexPaise: canFinance && bExpSum ? bExpSum.approvedOpexPaise : null,
      patientReceivablesPaise: canFinance && bInc ? bInc.breakdown.patientOutstandingPaise : null,
      appointmentsCount: bApts.length,
      completedAppointmentsCount: bApts.filter((a) => a.status === 'Completed').length,
      consultationsCount: bCons.length,
      pharmacySalesPaise: canFinance || canPharmacy ? bPharmSalesPaise : null,
      dispensedUnitsCount: canFinance || canPharmacy ? bDispensedUnits : null,
      stockValuationCostPaise: canFinance || canPharmacy ? bStockValuation : null,
      activeStaffCount: bStaffCount,
      unresolvedIncidentsCount: bUnresolvedInc,
      openTasksCount: bOpenTasks,
      averageFeedbackRating: avgFb,
    };
  });
}

// ============================================================================
// 10. CONTROLLED REPORT BUILDER, PRIVACY GUARD & CSV EXPORT
// ============================================================================

export function assertSafeBiExportColumns(
  headers: readonly string[],
  actor: BiActorContext | null | undefined,
  domain: BiDomainId
): void {
  const allowSalaryCols =
    domain === 'hrWorkforce' && canViewBiHrSalaryAggregates(actor);

  for (const header of headers) {
    for (const piiPattern of FORBIDDEN_PII_EXPORT_PATTERNS) {
      if (piiPattern.test(header)) {
        throw new Error(
          `Privacy guard blocked BI column '${header}': patient-identifiable or clinical fields are prohibited in aggregate BI exports.`
        );
      }
    }
    if (!allowSalaryCols) {
      for (const salPattern of RESTRICTED_HR_SALARY_EXPORT_PATTERNS) {
        if (salPattern.test(header)) {
          throw new Error(
            `Compensation privacy guard blocked BI column '${header}' for role (${actor?.role || 'Unknown'}).`
          );
        }
      }
    }
  }
}

export function buildControlledBiReport(params: {
  actor: BiActorContext | null | undefined;
  dataset: BiDataset;
  spec: ControlledBiReportSpec;
  rolePermissions?: RolePermissionsMatrix;
  todayStr?: string;
  generatedAtIso?: string;
}): ControlledBiReportResult {
  const { actor, dataset, spec, rolePermissions, todayStr, generatedAtIso } = params;
  const nowIso = generatedAtIso || new Date().toISOString();
  const range = normalizeBiDateRange(spec.startDate, spec.endDate, todayStr);
  const interval: BiTrendInterval = spec.interval || 'daily';

  if (
    !canViewBiDomain(actor, 'reportBuilder', rolePermissions) ||
    !canViewBiDomain(actor, spec.domain, rolePermissions)
  ) {
    return {
      domain: spec.domain,
      title: `Restricted BI Report (${spec.domain})`,
      subtitle: 'Access restricted by clinic role permissions.',
      generatedAtIso: nowIso,
      filterMetadata: {
        startDate: range.startDate,
        endDate: range.endDate,
        interval,
        branchScopeLabel: spec.branchScope,
        authorizedBranchIds: [],
        clampedToMaxRange: range.clampedToMaxRange,
        truncatedExportRows: false,
      },
      headers: [],
      allRows: [],
      paginated: paginateBiRows([], 1, spec.pageSize),
      summaryNotes: [],
      zeroPatientPiiVerified: true,
      accessDenied: true,
      deniedReason: `Role (${actor?.role || 'Unknown'}) is not permitted to build '${spec.domain}' BI reports.`,
    };
  }

  let branchResolution;
  try {
    branchResolution = resolveSelectedBranchScope({
      actor,
      branches: dataset.branches,
      branchScope: spec.branchScope,
    });
  } catch (err: unknown) {
    return {
      domain: spec.domain,
      title: `Branch Restricted BI Report (${spec.domain})`,
      subtitle: 'Branch access restricted.',
      generatedAtIso: nowIso,
      filterMetadata: {
        startDate: range.startDate,
        endDate: range.endDate,
        interval,
        branchScopeLabel: spec.branchScope,
        authorizedBranchIds: [],
        clampedToMaxRange: range.clampedToMaxRange,
        truncatedExportRows: false,
      },
      headers: [],
      allRows: [],
      paginated: paginateBiRows([], 1, spec.pageSize),
      summaryNotes: [],
      zeroPatientPiiVerified: true,
      accessDenied: true,
      deniedReason: err instanceof Error ? err.message : 'Unauthorized branch scope.',
    };
  }

  const branchLabel =
    branchResolution.selectedBranches.length === 1
      ? `${branchResolution.selectedBranches[0].code} · ${branchResolution.selectedBranches[0].name}`
      : `Authorized Branches (${branchResolution.selectedBranches.length})`;

  const scope: BiQueryScope = {
    startDate: range.startDate,
    endDate: range.endDate,
    interval,
    branchScope: spec.branchScope,
    todayStr,
  };

  let title = '';
  let subtitle = '';
  let headers: string[] = [];
  let rows: string[][] = [];
  let summaryNotes: string[] = [];

  switch (spec.domain) {
    case 'executive': {
      const exec = computeExecutiveBiSummary({ actor, dataset, scope, rolePermissions });
      title = 'Executive Clinic BI Overview';
      subtitle = 'Consolidated aggregate clinical, operational, quality & billing metrics (non-PII)';
      headers = ['Metric Category', 'Indicator', 'Value'];
      rows = [
        ['Clinical & Visits', 'Consultations Completed', String(exec.visitsAndConsultationsCount)],
        ['Clinical & Visits', 'Unique Patients Seen (Count Only)', String(exec.uniquePatientsSeenCount)],
        ['Appointments', 'Total Bookings', String(exec.appointmentBookingsCount)],
        ['Appointments', 'Completed Appointments', String(exec.appointmentCompletedCount)],
        ['Appointments', 'Cancellations', String(exec.appointmentCancellationsCount)],
        ['Appointments', 'No-Shows', String(exec.appointmentNoShowsCount)],
        ['Registrations', 'New Patient Registrations', String(exec.newPatientRegistrationsCount)],
        ['Diagnostics', 'Lab Orders / Verified Results', `${exec.labOrdersCount} / ${exec.labResultsVerifiedCount}`],
        ['Diagnostics', 'Radiology Orders / Verified Reports', `${exec.radiologyOrdersCount} / ${exec.radiologyReportsVerifiedCount}`],
        ['Pharmacy', 'Units Dispensed', String(exec.pharmacyUnitsDispensed)],
        ['Workforce', 'Active Staff / Attendance Logs', `${exec.activeStaffCount} / ${exec.attendanceLogsCount}`],
        ['Quality', 'Feedback Count / Avg Rating', `${exec.feedbackSubmissionsCount} / ${exec.averageFeedbackRating ?? 'Unavailable'}`],
        ['Operations', 'Open Tasks / Unresolved Incidents', `${exec.openOperationalTasksCount} / ${exec.unresolvedIncidentsCount}`],
      ];
      if (!exec.financialAccessRestricted) {
        rows.push(
          ['Billing (Not Profit)', 'Gross Billed (INR)', fromPaise(exec.totalBilledPaise ?? 0).toFixed(2)],
          ['Billing (Not Profit)', 'Net Collected (INR)', fromPaise(exec.netCollectedPaise ?? 0).toFixed(2)],
          ['Receivables & Payables', 'Patient Receivables (INR)', fromPaise(exec.patientReceivablesPaise ?? 0).toFixed(2)],
          ['Receivables & Payables', 'Supplier Payables (INR)', fromPaise(exec.supplierPayablesPaise ?? 0).toFixed(2)],
          ['Expenses', 'Approved OPEX (INR)', fromPaise(exec.approvedOpexPaise ?? 0).toFixed(2)]
        );
      }
      summaryNotes = [...exec.incompleteSignals];
      break;
    }

    case 'financial': {
      const fin = computeFinancialPerformanceBiAnalytics({ actor, dataset, scope, rolePermissions });
      title = 'Financial Performance & Cash Summary';
      subtitle = fin.accountingBasisDisclaimer;
      headers = [
        'Period Bucket',
        'Gross Billed (INR)',
        'Gross Collected (INR)',
        'Approved Refunds (INR)',
        'Net Collected (INR)',
        'Approved OPEX (INR)',
        'Cash Register Variance (INR)',
      ];
      rows = fin.trends.map((t) => [
        t.bucketKey,
        fromPaise(t.billedPaise).toFixed(2),
        fromPaise(t.grossCollectedPaise).toFixed(2),
        fromPaise(t.approvedRefundsPaise).toFixed(2),
        fromPaise(t.netCollectedPaise).toFixed(2),
        fromPaise(t.approvedOpexPaise).toFixed(2),
        fromPaise(t.cashVariancePaise).toFixed(2),
      ]);
      summaryNotes = [fin.accountingBasisDisclaimer, ...fin.incompleteSignals];
      break;
    }

    case 'pharmacy': {
      const pharm = computePharmacyInventoryBiAnalytics({ actor, dataset, scope, rolePermissions });
      title = 'Pharmacy Movement & Branch Stock Valuation';
      subtitle = 'Read-only sales movement, batch expiry risk & purchase cost valuation';
      headers = [
        'Branch ID',
        'Branch Name',
        'Active SKUs',
        'Units On Hand',
        'Stock Cost Value (INR)',
        'Low Stock SKUs',
        'Expiring <=30d',
        'Expired Batches',
        'Sold Units',
        'Sales Value (INR)',
      ];
      rows = pharm.branchComparisons.map((b) => [
        b.branchId,
        b.branchName,
        String(b.activeSkusCount),
        String(b.totalUnitsOnHand),
        fromPaise(b.stockValuationCostPaise).toFixed(2),
        String(b.lowStockCount),
        String(b.expiring30DaysCount),
        String(b.expiredBatchesCount),
        String(b.soldUnitsCount),
        fromPaise(b.salesValuePaise).toFixed(2),
      ]);
      summaryNotes = [...pharm.incompleteSignals];
      break;
    }

    case 'operations': {
      const ops = computeClinicalOpsBiAnalytics({ actor, dataset, scope, rolePermissions });
      title = 'Appointment Utilization & Department Workload';
      subtitle = 'Aggregate scheduling, throughput, wait-time availability & follow-up metrics';
      headers = [
        'Department',
        'Total Appointments',
        'Completed',
        'Cancelled / No-Show',
        'Completion Rate (%)',
      ];
      rows = ops.departmentWorkload.map((d) => [
        d.department,
        String(d.appointmentsCount),
        String(d.completedCount),
        String(d.cancelledOrNoShowCount),
        d.appointmentsCount > 0
          ? String(Math.round((d.completedCount / d.appointmentsCount) * 100))
          : '0',
      ]);
      summaryNotes = [
        ops.waitTimeAvailable
          ? `Wait-time sample: ${ops.waitTimeSampleCount} visits (avg ${ops.averageWaitMinutes} min, median ${ops.medianWaitMinutes} min).`
          : ops.waitTimeUnavailableReason || 'Wait-time unavailable.',
        ...(ops.journeyAnalytics
          ? [
              `Journey metrics: Check-in conversion ${ops.journeyAnalytics.appointmentToCheckInConversionPct}%, Portal booking share ${ops.journeyAnalytics.portalBookingUsagePct}%, Feedback response ${ops.journeyAnalytics.feedbackResponseRatePct}%.`,
            ]
          : []),
        ...ops.incompleteSignals,
      ];
      break;
    }

    case 'hrWorkforce': {
      const hr = computeHrWorkforceBiAnalytics({ actor, dataset, scope, rolePermissions });
      title = 'HR & Workforce Attendance & Workload Summary';
      subtitle = hr.compensationPrivacyNotice;
      if (hr.payrollCostAuthorized && hr.payrollByBranch.length > 0) {
        headers = [
          'Branch ID',
          'Branch Name',
          'Payroll Runs',
          'Aggregate Net Payable (INR)',
          'Paid Payroll (INR)',
        ];
        rows = hr.payrollByBranch.map((b) => [
          b.branchId,
          b.branchName,
          String(b.runsCount),
          fromPaise(b.netPayablePaise).toFixed(2),
          fromPaise(b.paidPaise).toFixed(2),
        ]);
      } else {
        headers = ['Department', 'Active Staff Count', 'Scheduled Shifts'];
        rows = hr.dutyWorkloadByDepartment.map((d) => [
          d.department,
          String(d.staffCount),
          String(d.scheduledShiftsCount),
        ]);
      }
      summaryNotes = [hr.overtimeUnavailableNotice, ...hr.incompleteSignals];
      break;
    }

    case 'quality': {
      const qual = computeQualityExperienceBiAnalytics({ actor, dataset, scope, rolePermissions });
      title = 'Quality, Safety & Patient Experience Summary';
      subtitle = 'Aggregate non-PII feedback, complaints, safety, IPC & QC indicators';
      headers = ['Domain', 'Metric', 'Value'];
      rows = [
        ['Patient Experience', 'Feedback Count', String(qual.feedback.totalCount)],
        ['Patient Experience', `Average Rating (/ ${qual.feedback.ratingScaleMax})`, qual.feedback.averageOverallRating !== null ? String(qual.feedback.averageOverallRating) : 'Unavailable'],
        ['Complaints', 'Total / Open / Escalated', `${qual.complaints.totalCount} / ${qual.complaints.openCount} / ${qual.complaints.escalatedCount}`],
        ['Quality Indicators', 'Targets Met / Snapshots', `${qual.qualityIndicators.targetsMetCount} / ${qual.qualityIndicators.snapshotsInRangeCount}`],
        ['Clinical Safety', 'Open / Total Safety Flags', `${qual.safetyAndIncidents.clinicalSafetyOpenCount} / ${qual.safetyAndIncidents.clinicalSafetyTotalCount}`],
        ['Safety Investigations', 'Open / Total Investigations', `${qual.safetyAndIncidents.safetyInvestigationsOpenCount} / ${qual.safetyAndIncidents.safetyInvestigationsTotalCount}`],
        ['Emergency Safety', 'Open / Total Incidents', `${qual.safetyAndIncidents.emergencyIncidentsOpenCount} / ${qual.safetyAndIncidents.emergencyIncidentsTotalCount}`],
        ['Infection Control', 'Open IPC Incidents / Audits', `${qual.infectionControl.ipcIncidentsOpenCount} / ${qual.infectionControl.ipcAuditsCount}`],
        ['Maintenance & Waste', 'Open Work Orders / Waste Exceptions', `${qual.maintenanceAndWaste.openWorkOrdersCount} / ${qual.maintenanceAndWaste.openWasteExceptionsCount}`],
        ['Diagnostic QC', 'Pass / Fail-Blocked', `${qual.diagnosticQuality.qcPassedCount} / ${qual.diagnosticQuality.qcFailedOrBlockedCount}`],
      ];
      summaryNotes = [...qual.incompleteSignals];
      break;
    }

    case 'branchComparison': {
      const cmp = computeMultiBranchComparison({ actor, dataset, scope, rolePermissions });
      const canFin = canViewBiFinancialAnalytics(actor);
      const canPhm = canViewBiPharmacyAnalytics(actor);
      title = 'Multi-Branch Network Comparison';
      subtitle = 'Authorized branch performance comparison';
      headers = [
        'Branch Code',
        'Branch Name',
        'Appointments',
        'Completed',
        'Consultations',
        'Active Staff',
        'Open Tasks',
        'Unresolved Incidents',
      ];
      if (canFin) {
        headers.push('Billed (INR)', 'Net Collected (INR)', 'Approved OPEX (INR)');
      } else if (canPhm) {
        headers.push('Pharmacy Sales (INR)', 'Dispensed Units', 'Stock Cost Value (INR)');
      }
      rows = cmp.map((r) => {
        const base = [
          r.branchCode,
          r.branchName,
          String(r.appointmentsCount),
          String(r.completedAppointmentsCount),
          String(r.consultationsCount),
          String(r.activeStaffCount),
          String(r.openTasksCount),
          String(r.unresolvedIncidentsCount),
        ];
        if (canFin) {
          base.push(
            fromPaise(r.billedPaise ?? 0).toFixed(2),
            fromPaise(r.netCollectedPaise ?? 0).toFixed(2),
            fromPaise(r.approvedOpexPaise ?? 0).toFixed(2)
          );
        } else if (canPhm) {
          base.push(
            fromPaise(r.pharmacySalesPaise ?? 0).toFixed(2),
            String(r.dispensedUnitsCount ?? 0),
            fromPaise(r.stockValuationCostPaise ?? 0).toFixed(2)
          );
        }
        return base;
      });
      break;
    }
  }

  // Optional custom column selection (validated by data-layer privacy guard)
  if (Array.isArray(spec.selectedColumns) && spec.selectedColumns.length > 0) {
    assertSafeBiExportColumns(spec.selectedColumns, actor, spec.domain);
    const keepIndices: number[] = [];
    const nextHeaders: string[] = [];
    headers.forEach((h, idx) => {
      if (spec.selectedColumns!.includes(h)) {
        keepIndices.push(idx);
        nextHeaders.push(h);
      }
    });
    if (keepIndices.length > 0) {
      headers = nextHeaders;
      rows = rows.map((r) => keepIndices.map((i) => r[i] ?? ''));
    }
  }

  // Enforce data-layer privacy & salary guard on all resulting columns
  assertSafeBiExportColumns(headers, actor, spec.domain);

  const truncatedExportRows = rows.length > MAX_CONTROLLED_EXPORT_ROWS;
  const boundedRows = truncatedExportRows ? rows.slice(0, MAX_CONTROLLED_EXPORT_ROWS) : rows;

  return {
    domain: spec.domain,
    title,
    subtitle,
    generatedAtIso: nowIso,
    filterMetadata: {
      startDate: range.startDate,
      endDate: range.endDate,
      interval,
      branchScopeLabel: branchLabel,
      authorizedBranchIds: branchResolution.authorizedBranchIds,
      clampedToMaxRange: range.clampedToMaxRange,
      truncatedExportRows,
    },
    headers,
    allRows: boundedRows,
    paginated: paginateBiRows(boundedRows, spec.page || 1, spec.pageSize || DEFAULT_BI_PAGE_SIZE),
    summaryNotes,
    zeroPatientPiiVerified: true,
    accessDenied: false,
  };
}

export function exportControlledBiReportCsv(params: {
  actor: BiActorContext | null | undefined;
  clinicName: string;
  report: ControlledBiReportResult;
  rolePermissions?: RolePermissionsMatrix;
}): string {
  const { actor, clinicName, report, rolePermissions } = params;
  if (!isAuthorizedBiStaffActor(actor) || !actor?.role || actor.role === 'Patient') {
    throw new Error('Unauthorized BI export attempt.');
  }
  if (
    rolePermissions &&
    !hasModulePermission(rolePermissions, actor.role, 'businessIntelligence', 'export')
  ) {
    throw new Error(
      `Export denied: role (${actor.role}) lacks 'businessIntelligence.export' permission.`
    );
  }
  if (report.accessDenied) {
    throw new Error(report.deniedReason || 'Report access denied.');
  }

  assertSafeBiExportColumns(report.headers, actor, report.domain);

  return buildReportCsvContent({
    clinicName: clinicName || 'SmartCare Clinic',
    reportId: 'financial_summary',
    reportTitle: `${report.title} · Branch Scope: ${report.filterMetadata.branchScopeLabel}`,
    dateRangeLabel: `${report.filterMetadata.startDate} to ${report.filterMetadata.endDate} (${report.filterMetadata.interval})`,
    generatedAt: report.generatedAtIso,
    generatedBy: `${actor.name || 'Staff'} (${actor.role})`,
    headers: report.headers,
    rows: report.allRows,
  });
}
