import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Users,
  Wallet,
  FileText,
  Clock,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Plus,
  Download,
  Printer,
  RefreshCw,
  Send,
  History,
  FileSpreadsheet,
  Banknote,
  Settings2,
  X,
  Eye,
  Info,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  CompensationComponentCategory,
  EmployeePayslipRecord,
  EmploymentCategory,
  PayrollCorrectionType,
  PayrollRunRecord,
  StaffCompensationStructure,
  StaffLeaveRequest,
  StaffMember,
  SalaryPayment,
} from '../types/clinic';
import {
  COMPENSATION_CATEGORIES,
  EMPLOYMENT_CATEGORIES,
  EMPLOYMENT_SUB_STATUSES,
  canViewStaffCompensation,
  resolvePayrollPolicyForBranch,
  DEFAULT_PAYROLL_POLICY,
} from '../lib/hrPayroll';
import { formatPaiseINR, fromPaise, toPaise } from '../lib/financeMath';
import { canStaffAccessBranch } from '../lib/branchIsolation';

type HrTab = 'overview' | 'compensation' | 'attendance' | 'payroll' | 'payslips';

interface EditableComponentRow {
  id: string;
  label: string;
  category: CompensationComponentCategory;
  amountRupees: string;
  notes: string;
}

const LEAVE_TYPES_ALL: StaffLeaveRequest['leaveType'][] = [
  'Casual',
  'Sick',
  'Earned',
  'Emergency',
  'Maternity/Paternity',
  'Unpaid',
];

function triggerBlobDownload(bytes: Uint8Array, filename: string, mimeType: string): void {
  const safeCopy = new Uint8Array(bytes);
  const blob = new Blob([safeCopy], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getRunStatusStyle(status: PayrollRunRecord['status']): string {
  switch (status) {
    case 'Paid':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800';
    case 'Approved':
      return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800';
    case 'Under Review':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800';
    case 'Cancelled':
      return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700';
    default:
      return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800';
  }
}

export const HrPayrollPage: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    clinicSettings,
    branches,
    activeBranchId,
    staff,
    leaveRequests,
    salaryPayments,
    compensationStructures,
    payrollPolicies,
    payrollPeriods,
    payrollRuns,
    payrollCorrections,
    employeePayslips,
    employmentProfileDirectory,
    canPerform,
    getClinicToday,
    updateStaffEmploymentProfile,
    savePayrollPolicy,
    reviseStaffCompensation,
    previewStaffPeriodAttendance,
    createPayrollPeriod,
    generatePayrollRun,
    recalculatePayrollRun,
    submitPayrollRun,
    reviewPayrollRun,
    cancelPayrollRun,
    createPayrollCorrection,
    generateEmployeePayslip,
    downloadEmployeePayslip,
    recordPayrollPayment,
    getHrPayrollDashboardMetrics,
  } = useData();

  const role = currentUser?.role;
  const isAdmin = role === 'Admin';
  const isHrPrivileged = canViewStaffCompensation(currentUser);
  const canExport = canPerform('hrPayroll', 'export');
  const actorUid = currentUser?.uid || currentUser?.id || '';

  const accessibleBranches = useMemo(
    () =>
      branches.filter((b) =>
        canStaffAccessBranch(
          {
            role: currentUser?.role,
            branchId: currentUser?.branchId,
            branchIds: currentUser?.branchIds,
          },
          b.id
        )
      ),
    [branches, currentUser]
  );

  const [selectedBranchId, setSelectedBranchId] = useState<string>(
    activeBranchId && activeBranchId !== 'all'
      ? activeBranchId
      : accessibleBranches[0]?.id || 'branch-main'
  );
  const [activeTab, setActiveTab] = useState<HrTab>('overview');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Filters
  const [staffSearch, setStaffSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | EmploymentCategory>('ALL');
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('ALL');
  const [runStatusFilter, setRunStatusFilter] = useState<'ALL' | PayrollRunRecord['status']>('ALL');

  // Attendance Preview State
  const currentMonthDefault = (getClinicToday() || '2026-12-10').slice(0, 7);
  const [attPreviewStart, setAttPreviewStart] = useState<string>(`${currentMonthDefault}-01`);
  const [attPreviewEnd, setAttPreviewEnd] = useState<string>(`${currentMonthDefault}-31`);

  // Modals / Drawers
  const [editingEmploymentStaff, setEditingEmploymentStaff] = useState<StaffMember | null>(null);
  const [empCategoryForm, setEmpCategoryForm] = useState<EmploymentCategory>('Full-Time');
  const [empSubStatusForm, setEmpSubStatusForm] = useState<
    NonNullable<StaffMember['employmentSubStatus']>
  >('Confirmed');
  const [empScheduleForm, setEmpScheduleForm] = useState('');
  const [empDesignationForm, setEmpDesignationForm] = useState('');
  const [empDepartmentForm, setEmpDepartmentForm] = useState('');
  const [empManagerNameForm, setEmpManagerNameForm] = useState('');

  const [compModalStaff, setCompModalStaff] = useState<StaffMember | null>(null);
  const [compCategoryForm, setCompCategoryForm] = useState<EmploymentCategory>('Full-Time');
  const [compEffectiveFrom, setCompEffectiveFrom] = useState<string>(getClinicToday());
  const [compReason, setCompReason] = useState('');
  const [compRows, setCompRows] = useState<EditableComponentRow[]>([]);

  const [historyModalStaff, setHistoryModalStaff] = useState<StaffMember | null>(null);
  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [policyStdDays, setPolicyStdDays] = useState('26');
  const [policyHalfWeight, setPolicyHalfWeight] = useState('0.5');
  const [policyUnpaidTypes, setPolicyUnpaidTypes] = useState<StaffLeaveRequest['leaveType'][]>([
    'Unpaid',
  ]);

  const [periodModalOpen, setPeriodModalOpen] = useState(false);
  const [newPeriodMonth, setNewPeriodMonth] = useState(currentMonthDefault);
  const [newPeriodLabel, setNewPeriodLabel] = useState('');
  const [newPeriodStart, setNewPeriodStart] = useState(`${currentMonthDefault}-01`);
  const [newPeriodEnd, setNewPeriodEnd] = useState(`${currentMonthDefault}-31`);

  const [runModalOpen, setRunModalOpen] = useState(false);
  const [genRunPeriodId, setGenRunPeriodId] = useState('');
  const [genRunStaffId, setGenRunStaffId] = useState('');
  const [genRunDeltaRupees, setGenRunDeltaRupees] = useState('0');

  const [recalcModalRun, setRecalcModalRun] = useState<PayrollRunRecord | null>(null);
  const [recalcDeltaRupees, setRecalcDeltaRupees] = useState('0');

  const [reviewModalRun, setReviewModalRun] = useState<PayrollRunRecord | null>(null);
  const [reviewDecision, setReviewDecision] = useState<'Approve' | 'Return'>('Approve');
  const [reviewRemarks, setReviewRemarks] = useState('');

  const [cancelModalRun, setCancelModalRun] = useState<PayrollRunRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const [paymentModalRun, setPaymentModalRun] = useState<PayrollRunRecord | null>(null);
  const [payAmountRupees, setPayAmountRupees] = useState('');
  const [payDate, setPayDate] = useState(getClinicToday());
  const [payMethod, setPayMethod] = useState<SalaryPayment['paymentMethod']>('Bank Transfer');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');

  const [correctionModalRun, setCorrectionModalRun] = useState<PayrollRunRecord | null>(null);
  const [corrType, setCorrType] = useState<PayrollCorrectionType>('Adjustment Credit');
  const [corrDeltaRupees, setCorrDeltaRupees] = useState('');
  const [corrReason, setCorrReason] = useState('');

  const [detailModalRun, setDetailModalRun] = useState<PayrollRunRecord | null>(null);
  const [previewPayslip, setPreviewPayslip] = useState<EmployeePayslipRecord | null>(null);

  const notifySuccess = (text: string) => setBanner({ type: 'success', text });
  const notifyError = (err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err || 'Operation failed.');
    setBanner({ type: 'error', text: msg });
  };

  // Branch-scoped datasets for HR/Admin
  const dashboardMetrics = useMemo(
    () =>
      isHrPrivileged
        ? getHrPayrollDashboardMetrics({ branchId: selectedBranchId })
        : null,
    [isHrPrivileged, getHrPayrollDashboardMetrics, selectedBranchId]
  );

  const activeBranchPolicy = useMemo(
    () =>
      resolvePayrollPolicyForBranch(
        payrollPolicies.length > 0 ? payrollPolicies : [DEFAULT_PAYROLL_POLICY],
        selectedBranchId === 'all' ? 'branch-main' : selectedBranchId
      ),
    [selectedBranchId, payrollPolicies]
  );

  const branchDirectory = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return employmentProfileDirectory.filter(({ staff: s }) => {
      if (selectedBranchId !== 'all' && (s.branchId || 'branch-main') !== selectedBranchId) {
        return false;
      }
      if (categoryFilter !== 'ALL' && (s.employmentCategory || 'Full-Time') !== categoryFilter) {
        return false;
      }
      if (
        q &&
        !s.name.toLowerCase().includes(q) &&
        !s.employeeId.toLowerCase().includes(q) &&
        !s.department.toLowerCase().includes(q) &&
        !s.designation.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [employmentProfileDirectory, selectedBranchId, categoryFilter, staffSearch]);

  const branchPeriods = useMemo(
    () =>
      payrollPeriods.filter(
        (p) => selectedBranchId === 'all' || p.branchId === selectedBranchId
      ),
    [payrollPeriods, selectedBranchId]
  );

  const branchRuns = useMemo(
    () =>
      payrollRuns.filter((r) => {
        if (selectedBranchId !== 'all' && r.branchId !== selectedBranchId) return false;
        if (selectedPeriodId !== 'ALL' && r.periodId !== selectedPeriodId) return false;
        if (runStatusFilter !== 'ALL' && r.status !== runStatusFilter) return false;
        return true;
      }),
    [payrollRuns, selectedBranchId, selectedPeriodId, runStatusFilter]
  );

  const branchCorrections = useMemo(
    () =>
      payrollCorrections.filter(
        (c) => selectedBranchId === 'all' || c.branchId === selectedBranchId
      ),
    [payrollCorrections, selectedBranchId]
  );

  const correctedRunIds = useMemo(
    () => new Set(branchCorrections.map((c) => c.payrollRunId)),
    [branchCorrections]
  );

  const branchPayslips = useMemo(
    () =>
      employeePayslips.filter(
        (p) => !isHrPrivileged || selectedBranchId === 'all' || p.branchId === selectedBranchId
      ),
    [employeePayslips, isHrPrivileged, selectedBranchId]
  );

  const branchAttendancePreviews = useMemo(() => {
    if (!isHrPrivileged) return [];
    return branchDirectory.map(({ staff: member }) => ({
      staff: member,
      summary: previewStaffPeriodAttendance({
        staffId: member.id,
        startDate: attPreviewStart,
        endDate: attPreviewEnd,
        branchId: member.branchId,
      }),
    }));
  }, [
    isHrPrivileged,
    branchDirectory,
    previewStaffPeriodAttendance,
    attPreviewStart,
    attPreviewEnd,
  ]);

  const historyForModalStaff = useMemo(() => {
    if (!historyModalStaff) return [];
    return compensationStructures
      .filter((c) => c.staffId === historyModalStaff.id)
      .sort((a, b) => b.versionNumber - a.versionNumber);
  }, [historyModalStaff, compensationStructures]);

  // Handlers
  const openEmploymentEditor = (member: StaffMember) => {
    setEditingEmploymentStaff(member);
    setEmpCategoryForm(member.employmentCategory || 'Full-Time');
    setEmpSubStatusForm(member.employmentSubStatus || 'Confirmed');
    setEmpScheduleForm(member.workScheduleType || member.shift || '');
    setEmpDesignationForm(member.designation || '');
    setEmpDepartmentForm(member.department || '');
    setEmpManagerNameForm(member.reportingManagerName || '');
  };

  const handleSaveEmploymentProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmploymentStaff) return;
    setBusyKey('emp-save');
    try {
      await updateStaffEmploymentProfile({
        staffId: editingEmploymentStaff.id,
        employmentCategory: empCategoryForm,
        employmentSubStatus: empSubStatusForm,
        workScheduleType: empScheduleForm,
        designation: empDesignationForm,
        department: empDepartmentForm,
        reportingManagerName: empManagerNameForm,
      });
      notifySuccess(`Updated employment profile for ${editingEmploymentStaff.name}.`);
      setEditingEmploymentStaff(null);
    } catch (err) {
      notifyError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const openCompensationModal = (
    member: StaffMember,
    activeComp: StaffCompensationStructure | null
  ) => {
    setCompModalStaff(member);
    setCompCategoryForm(
      activeComp?.employmentCategory || member.employmentCategory || 'Full-Time'
    );
    setCompEffectiveFrom(getClinicToday());
    setCompReason('');
    if (activeComp && activeComp.components.length > 0) {
      setCompRows(
        activeComp.components.map((c, idx) => ({
          id: c.id || `row-${idx}`,
          label: c.label,
          category: c.category,
          amountRupees: fromPaise(c.amountPaise).toFixed(2),
          notes: c.notes || '',
        }))
      );
    } else {
      setCompRows([
        {
          id: 'row-1',
          label: 'Basic Salary',
          category: 'Basic',
          amountRupees: '25000.00',
          notes: '',
        },
        {
          id: 'row-2',
          label: 'House & Transport Allowance',
          category: 'Allowance',
          amountRupees: '5000.00',
          notes: '',
        },
      ]);
    }
  };

  const handleSaveCompensation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!compModalStaff) return;
    setBusyKey('comp-save');
    try {
      const created = await reviseStaffCompensation({
        staffId: compModalStaff.id,
        employmentCategory: compCategoryForm,
        effectiveFrom: compEffectiveFrom,
        components: compRows.map((r) => ({
          id: r.id,
          label: r.label,
          category: r.category,
          amountPaise: toPaise(Number(r.amountRupees) || 0),
          notes: r.notes || undefined,
        })),
        revisionReason: compReason,
      });
      notifySuccess(
        `Saved ${created.structureCode} (v${created.versionNumber}) for ${compModalStaff.name}.`
      );
      setCompModalStaff(null);
    } catch (err) {
      notifyError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const openPolicyModal = () => {
    setPolicyStdDays(String(activeBranchPolicy.standardWorkingDaysPerMonth));
    setPolicyHalfWeight(String(activeBranchPolicy.halfDayWeight));
    setPolicyUnpaidTypes([...activeBranchPolicy.unpaidLeaveTypes]);
    setPolicyModalOpen(true);
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('policy-save');
    try {
      const targetBranch =
        selectedBranchId === 'all' ? accessibleBranches[0]?.id || 'branch-main' : selectedBranchId;
      const saved = await savePayrollPolicy({
        branchId: targetBranch,
        standardWorkingDaysPerMonth: Number(policyStdDays),
        halfDayWeight: Number(policyHalfWeight),
        unpaidLeaveTypes: policyUnpaidTypes,
      });
      notifySuccess(`Updated payroll policy for ${saved.branchId}.`);
      setPolicyModalOpen(false);
    } catch (err) {
      notifyError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreatePeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('period-create');
    try {
      const targetBranch =
        selectedBranchId === 'all' ? accessibleBranches[0]?.id || 'branch-main' : selectedBranchId;
      const period = await createPayrollPeriod({
        branchId: targetBranch,
        salaryPeriod: newPeriodMonth,
        periodLabel: newPeriodLabel || `${newPeriodMonth} Monthly Payroll`,
        startDate: newPeriodStart,
        endDate: newPeriodEnd,
      });
      notifySuccess(`Opened payroll period ${period.periodCode} (${period.salaryPeriod}).`);
      setSelectedPeriodId(period.id);
      setPeriodModalOpen(false);
    } catch (err) {
      notifyError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleGenerateRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('run-gen');
    try {
      const deltaPaise = toPaise(Number(genRunDeltaRupees) || 0);
      const run = await generatePayrollRun({
        periodId: genRunPeriodId,
        staffId: genRunStaffId,
        manualAdjustmentDeltaPaise: deltaPaise,
      });
      notifySuccess(`Generated draft payroll run ${run.payrollRunCode} for ${run.staffName}.`);
      setRunModalOpen(false);
    } catch (err) {
      notifyError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleRecalculateRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recalcModalRun) return;
    setBusyKey('run-recalc');
    try {
      const deltaPaise = toPaise(Number(recalcDeltaRupees) || 0);
      const updated = await recalculatePayrollRun({
        runId: recalcModalRun.id,
        manualAdjustmentDeltaPaise: deltaPaise,
      });
      notifySuccess(`Recalculated draft ${updated.payrollRunCode}.`);
      setRecalcModalRun(null);
    } catch (err) {
      notifyError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleSubmitForReview = async (run: PayrollRunRecord) => {
    setBusyKey(`submit-${run.id}`);
    try {
      const updated = await submitPayrollRun({
        runId: run.id,
        remarks: `Submitted for independent review on ${getClinicToday()}.`,
      });
      notifySuccess(`Submitted ${updated.payrollRunCode} for independent review.`);
    } catch (err) {
      notifyError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleReviewDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewModalRun) return;
    setBusyKey('run-review');
    try {
      const updated = await reviewPayrollRun({
        runId: reviewModalRun.id,
        decision: reviewDecision,
        remarks: reviewRemarks,
      });
      notifySuccess(
        `${reviewDecision === 'Approve' ? 'Approved' : 'Returned'} ${updated.payrollRunCode}.`
      );
      setReviewModalRun(null);
    } catch (err) {
      notifyError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleCancelRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelModalRun) return;
    setBusyKey('run-cancel');
    try {
      const updated = await cancelPayrollRun({
        runId: cancelModalRun.id,
        reason: cancelReason,
      });
      notifySuccess(`Cancelled draft payroll run ${updated.payrollRunCode}.`);
      setCancelModalRun(null);
    } catch (err) {
      notifyError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleGeneratePayslip = async (run: PayrollRunRecord) => {
    setBusyKey(`psl-${run.id}`);
    try {
      const payslip = await generateEmployeePayslip({ runId: run.id });
      notifySuccess(`Generated private payslip ${payslip.payslipCode} for ${payslip.staffName}.`);
    } catch (err) {
      notifyError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleDownloadPayslip = async (payslip: EmployeePayslipRecord) => {
    setBusyKey(`dl-${payslip.id}`);
    try {
      const result = await downloadEmployeePayslip(payslip.id);
      triggerBlobDownload(result.bytes, result.filename, result.mimeType);
      notifySuccess(
        `Verified SHA-256 (${result.sha256.slice(0, 12)}…) and downloaded ${result.filename}.`
      );
    } catch (err) {
      notifyError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalRun) return;
    setBusyKey('run-pay');
    try {
      const amountPaise = toPaise(Number(payAmountRupees) || 0);
      const res = await recordPayrollPayment({
        runId: paymentModalRun.id,
        amountPaise,
        paymentDate: payDate,
        paymentMethod: payMethod,
        paymentRef: payRef,
        notes: payNotes,
      });
      notifySuccess(
        `Recorded ${res.salaryPayment.paymentId} (${formatPaiseINR(amountPaise)}) for ${res.updatedRun.payrollRunCode}.`
      );
      setPaymentModalRun(null);
    } catch (err) {
      notifyError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctionModalRun) return;
    setBusyKey('run-corr');
    try {
      const deltaPaise = toPaise(Number(corrDeltaRupees) || 0);
      const corr = await createPayrollCorrection({
        runId: correctionModalRun.id,
        correctionType: corrType,
        deltaPaise,
        reason: corrReason,
      });
      notifySuccess(
        `Logged append-only correction ${corr.correctionCode} on ${correctionModalRun.payrollRunCode}.`
      );
      setCorrectionModalRun(null);
    } catch (err) {
      notifyError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleExportPayrollCsv = () => {
    const header = [
      'Run Code',
      'Period',
      'Branch',
      'Employee ID',
      'Staff Name',
      'Department',
      'Payable Days',
      'Gross INR',
      'Deductions INR',
      'Net Payable INR',
      'Paid INR',
      'Remaining INR',
      'Status',
    ];
    const rows = branchRuns.map((r) => [
      r.payrollRunCode,
      r.salaryPeriod,
      r.branchId,
      r.employeeId,
      r.staffName,
      r.department,
      `${r.attendanceSummary.payableDays}/${r.attendanceSummary.standardWorkingDays}`,
      fromPaise(r.grossEarningsPaise).toFixed(2),
      fromPaise(r.totalDeductionsPaise).toFixed(2),
      fromPaise(r.netPayablePaise).toFixed(2),
      fromPaise(r.paidAmountPaise).toFixed(2),
      fromPaise(r.remainingPayablePaise).toFixed(2),
      r.status,
    ]);
    const csvContent = [header, ...rows]
      .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    triggerBlobDownload(
      new TextEncoder().encode(csvContent),
      `smartcare_payroll_register_${selectedBranchId}_${getClinicToday()}.csv`,
      'text/csv;charset=utf-8'
    );
    notifySuccess('Exported payroll register CSV.');
  };

  // =========================================================================
  // SELF-SERVICE EMPLOYEE VIEW (Doctor / Receptionist / Pharmacist)
  // =========================================================================
  if (!isHrPrivileged) {
    const myEntry = employmentProfileDirectory[0] || null;
    const myStaff = myEntry?.staff || null;
    const myComp = myEntry?.activeCompensation || null;

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-teal-600/10 text-teal-700 dark:text-teal-300 flex items-center justify-center">
                <Briefcase className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
                  My Employment & Private Payslips
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Strictly private self-service view — only your own employment profile and payslips are visible.
                </p>
              </div>
            </div>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
            <Lock className="w-3.5 h-3.5 text-teal-600" />
            <span>Private Employee Access Only</span>
          </div>
        </div>

        {banner && (
          <div
            className={`p-3 rounded-lg border text-sm flex items-center justify-between gap-3 ${
              banner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-200'
                : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/30 dark:border-rose-800 dark:text-rose-200'
            }`}
          >
            <span>{banner.text}</span>
            <button onClick={() => setBanner(null)} className="p-1 hover:opacity-70">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Own Employment Profile */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-teal-600" />
                Employment Profile
              </h2>
              {myStaff && (
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {myStaff.employeeId}
                </span>
              )}
            </div>
            {myStaff ? (
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Full Name</dt>
                  <dd className="font-medium text-slate-900 dark:text-white">{myStaff.name}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Designation / Role</dt>
                  <dd className="font-medium text-slate-900 dark:text-white">
                    {myStaff.designation} ({myStaff.role})
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Department</dt>
                  <dd className="text-slate-800 dark:text-slate-200">{myStaff.department}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Employment Category</dt>
                  <dd className="text-slate-800 dark:text-slate-200">
                    {myStaff.employmentCategory || 'Full-Time'} • {myStaff.employmentSubStatus || myStaff.employmentStatus}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Joining Date</dt>
                  <dd className="font-mono text-slate-800 dark:text-slate-200">{myStaff.joiningDate}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Schedule / Manager</dt>
                  <dd className="text-slate-800 dark:text-slate-200">
                    {myStaff.workScheduleType || myStaff.shift}
                    {myStaff.reportingManagerName ? ` • ${myStaff.reportingManagerName}` : ''}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="text-sm text-slate-500">No linked staff employment profile found.</p>
            )}
          </div>

          {/* Own Active Compensation Plan */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Wallet className="w-4 h-4 text-teal-600" />
                Active Compensation Structure
              </h2>
              {myComp && (
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300">
                  {myComp.structureCode} (v{myComp.versionNumber})
                </span>
              )}
            </div>
            {myComp ? (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  {myComp.components.map((comp) => (
                    <div key={comp.id} className="flex items-center justify-between text-sm">
                      <span className="text-slate-600 dark:text-slate-300">
                        {comp.label}{' '}
                        <span className="text-xs text-slate-400">({comp.category})</span>
                      </span>
                      <span
                        className={`font-mono tabular-nums font-medium ${
                          comp.category === 'Deduction'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {comp.category === 'Deduction' ? '-' : ''}
                        {formatPaiseINR(comp.amountPaise)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-sm font-semibold">
                  <span className="text-slate-700 dark:text-slate-200">Monthly Net Estimate</span>
                  <span className="font-mono tabular-nums text-teal-700 dark:text-teal-300">
                    {formatPaiseINR(myComp.netMonthlyEstimatePaise)}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Effective {myComp.effectiveFrom} • Clinic-configured compensation components only (no statutory/tax deductions claimed).
                </p>
              </div>
            ) : (
              <p className="text-sm text-slate-500">
                No active compensation structure assigned yet. Contact Clinic Admin.
              </p>
            )}
          </div>
        </div>

        {/* Own Private Payslips */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-teal-600" />
              My Private Payslips ({branchPayslips.length})
            </h2>
          </div>
          {branchPayslips.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No payslips have been issued to your account yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Payslip</th>
                    <th className="px-4 py-3">Period</th>
                    <th className="px-4 py-3 text-right">Gross</th>
                    <th className="px-4 py-3 text-right">Deductions</th>
                    <th className="px-4 py-3 text-right">Net Payable</th>
                    <th className="px-4 py-3 text-right">Paid</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {branchPayslips.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-medium text-slate-900 dark:text-white">
                        {p.payslipCode}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700 dark:text-slate-300">
                        {p.salaryPeriod}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatPaiseINR(p.grossEarningsPaise)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-rose-600">
                        {formatPaiseINR(p.totalDeductionsPaise)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                        {formatPaiseINR(p.netPayablePaise)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                        {formatPaiseINR(p.paidAmountPaise)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${
                            p.paymentStatus === 'Paid'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : p.paymentStatus === 'Partially Paid'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {p.paymentStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            onClick={() => setPreviewPayslip(p)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Preview
                          </button>
                          <button
                            onClick={() => handleDownloadPayslip(p)}
                            disabled={busyKey === `dl-${p.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                          >
                            <Download className="w-3.5 h-3.5" />
                            PDF
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {previewPayslip && (
          <PayslipPreviewModal
            clinicName={clinicSettings.clinicName || 'SmartCare Clinic'}
            payslip={previewPayslip}
            onClose={() => setPreviewPayslip(null)}
            onDownload={() => handleDownloadPayslip(previewPayslip)}
          />
        )}
      </div>
    );
  }

  // =========================================================================
  // AUTHORIZED ADMIN / ACCOUNTANT WORKSPACE
  // =========================================================================
  const openPeriodsForGen = branchPeriods.filter((p) => p.status !== 'Closed');
  const activeBranchStaffForGen = branchDirectory
    .map((d) => d.staff)
    .filter((s) => s.employmentStatus === 'Active');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-600/10 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
            <Briefcase className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
              Clinic HR, Payroll & Compensation Management
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Branch-isolated employment profiles, versioned integer-paise compensation, attendance sync, separation-of-duties approvals, and private payslips.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedBranchId}
            onChange={(e) => {
              setSelectedBranchId(e.target.value);
              setSelectedPeriodId('ALL');
            }}
            aria-label="Select Branch"
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
          >
            {accessibleBranches.length > 1 && <option value="all">All Authorized Branches</option>}
            {accessibleBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          {canExport && (
            <button
              onClick={handleExportPayrollCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Export Register CSV
            </button>
          )}
        </div>
      </div>

      {/* Compliance Guard Banner */}
      <div className="px-4 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0" />
          <span>
            Approval locks net pay and enforces separation of duties (cannot self-approve or approve own submission). Manual payment confirmation only — no bank API transfers or statutory tax rates claimed.
          </span>
        </span>
        {!isAdmin && (
          <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-300">
            <Lock className="w-3.5 h-3.5" />
            Accountant Mode: Employment & Compensation edits are Admin-only
          </span>
        )}
      </div>

      {banner && (
        <div
          className={`p-3 rounded-lg border text-sm flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/30 dark:border-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{banner.text}</span>
          <button onClick={() => setBanner(null)} className="p-1 hover:opacity-70">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {(
          [
            { id: 'overview', label: 'HR Overview & Reports', icon: Briefcase },
            { id: 'compensation', label: 'Employment & Compensation', icon: Wallet },
            { id: 'attendance', label: 'Attendance & Leave Sync', icon: Clock },
            { id: 'payroll', label: 'Payroll Periods & Runs', icon: Banknote },
            { id: 'payslips', label: 'Private Payslips', icon: FileText },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-teal-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & REPORTS */}
      {activeTab === 'overview' && dashboardMetrics && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiCard
              title="Active Branch Staff"
              value={`${dashboardMetrics.activeStaffCount}`}
              subtitle={`${dashboardMetrics.compensationRevisionsCount} compensation bands • ${dashboardMetrics.payrollPeriodsCount} periods`}
            />
            <KpiCard
              title="Pending Approval Liability"
              value={formatPaiseINR(dashboardMetrics.pendingApprovalPaise)}
              subtitle={`${dashboardMetrics.pendingApprovalCount} Draft / Under Review runs`}
              tone="amber"
            />
            <KpiCard
              title="Approved Unpaid Payroll"
              value={formatPaiseINR(dashboardMetrics.approvedUnpaidPaise)}
              subtitle={`${dashboardMetrics.approvedUnpaidCount} Approved runs awaiting payout`}
              tone="sky"
            />
            <KpiCard
              title="Paid This Scope"
              value={formatPaiseINR(dashboardMetrics.paidPayrollPaise)}
              subtitle={`${dashboardMetrics.paidPayrollCount} settled runs • ${dashboardMetrics.attendanceExceptionCount} att. flags`}
              tone="emerald"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Department Expenditure Breakdown */}
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Department Payroll Expenditure
                </h2>
                <span className="text-xs text-slate-500">Excludes Cancelled runs</span>
              </div>
              {dashboardMetrics.departmentExpenditure.length === 0 ? (
                <div className="p-6 text-sm text-slate-500 text-center">
                  No active payroll runs recorded for this branch scope yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Department</th>
                        <th className="px-4 py-3 text-right">Staff</th>
                        <th className="px-4 py-3 text-right">Gross</th>
                        <th className="px-4 py-3 text-right">Net Payable</th>
                        <th className="px-4 py-3 text-right">Paid</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {dashboardMetrics.departmentExpenditure.map((dept) => (
                        <tr key={dept.department}>
                          <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                            {dept.department}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {dept.staffCount}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {formatPaiseINR(dept.grossEarningsPaise)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums font-medium">
                            {formatPaiseINR(dept.netPayablePaise)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                            {formatPaiseINR(dept.paidAmountPaise)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Policy Card */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Settings2 className="w-4 h-4 text-teal-600" />
                  Branch Payroll Policy
                </h2>
                {isAdmin && (
                  <button
                    onClick={openPolicyModal}
                    className="text-xs font-medium text-teal-600 hover:underline whitespace-nowrap shrink-0"
                  >
                    Configure
                  </button>
                )}
              </div>
              <dl className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Standard Working Days / Mo</dt>
                  <dd className="font-mono font-medium">{activeBranchPolicy.standardWorkingDaysPerMonth}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Half-Day Weight</dt>
                  <dd className="font-mono font-medium">{activeBranchPolicy.halfDayWeight}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Unpaid Leave Categories</dt>
                  <dd className="font-medium text-slate-800 dark:text-slate-200">
                    {activeBranchPolicy.unpaidLeaveTypes.join(', ') || 'None'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Pending Leave Requests</dt>
                  <dd className="font-mono font-medium text-amber-600">
                    {dashboardMetrics.leaveSummary.pendingCount}
                  </dd>
                </div>
              </dl>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-600 dark:text-slate-400">
                Unverified or incomplete attendance entries are flagged for manual review and are never auto-deducted.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EMPLOYMENT & COMPENSATION */}
      {activeTab === 'compensation' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                value={staffSearch}
                onChange={(e) => setStaffSearch(e.target.value)}
                placeholder="Search employee ID, name, department..."
                className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 min-w-[240px]"
              />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | EmploymentCategory)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="ALL">All Categories</option>
                {EMPLOYMENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <span className="text-xs text-slate-500">
              Showing {branchDirectory.length} staff profiles
            </span>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Dept & Role</th>
                    <th className="px-4 py-3">Category / Status</th>
                    <th className="px-4 py-3">Active Plan</th>
                    <th className="px-4 py-3 text-right">Monthly Gross</th>
                    <th className="px-4 py-3 text-right">Net Estimate</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {branchDirectory.map(({ staff: s, activeCompensation: comp, revisionCount }) => (
                    <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900 dark:text-white">{s.name}</div>
                        <div className="text-xs font-mono text-slate-500">
                          {s.employeeId} • Joined {s.joiningDate}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-800 dark:text-slate-200">{s.department}</div>
                        <div className="text-xs text-slate-500">{s.designation}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-800 dark:text-slate-200">
                          {s.employmentCategory || 'Full-Time'}
                        </div>
                        <div className="text-xs text-slate-500">
                          {s.employmentSubStatus || s.employmentStatus}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {comp ? (
                          <div>
                            <div className="font-mono text-xs font-medium text-teal-700 dark:text-teal-300">
                              {comp.structureCode} (v{comp.versionNumber})
                            </div>
                            <div className="text-xs text-slate-500">
                              From {comp.effectiveFrom} • {revisionCount} rev
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-amber-600">Not configured</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {comp ? formatPaiseINR(comp.grossMonthlyPaise) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                        {comp ? formatPaiseINR(comp.netMonthlyEstimatePaise) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            onClick={() => setHistoryModalStaff(s)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                          >
                            <History className="w-3.5 h-3.5" />
                            History
                          </button>
                          {isAdmin && (
                            <>
                              <button
                                onClick={() => openEmploymentEditor(s)}
                                className="px-2.5 py-1 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                              >
                                Employment
                              </button>
                              <button
                                onClick={() => openCompensationModal(s, comp)}
                                className="px-2.5 py-1 rounded-md text-xs font-medium bg-teal-600 text-white hover:bg-teal-700 whitespace-nowrap shrink-0"
                              >
                                {comp ? 'Revise Comp' : 'Set Comp'}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ATTENDANCE & LEAVE SYNC */}
      {activeTab === 'attendance' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Period Start
                </label>
                <input
                  type="date"
                  value={attPreviewStart}
                  onChange={(e) => setAttPreviewStart(e.target.value)}
                  className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Period End
                </label>
                <input
                  type="date"
                  value={attPreviewEnd}
                  onChange={(e) => setAttPreviewEnd(e.target.value)}
                  className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-2">
              <Info className="w-4 h-4 text-teal-600 shrink-0" />
              <span>
                Read-only aggregation of Duty Schedules, Attendance Logs, and Approved Leaves. Original attendance records are never mutated and unverified punches are flagged without pay deduction.
              </span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Staff</th>
                    <th className="px-4 py-3 text-right">Present / Late / Half</th>
                    <th className="px-4 py-3 text-right">Paid Leave</th>
                    <th className="px-4 py-3 text-right">Unpaid Leave</th>
                    <th className="px-4 py-3 text-right">Payable / Std</th>
                    <th className="px-4 py-3">Exceptions & Flags</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {branchAttendancePreviews.map(({ staff: s, summary }) => {
                    const flagCount =
                      summary.missingAttendanceDays +
                      summary.conflictingAttendanceDays +
                      summary.unverifiedAttendanceDays;
                    return (
                      <tr key={s.id}>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900 dark:text-white">{s.name}</div>
                          <div className="text-xs font-mono text-slate-500">{s.employeeId}</div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {summary.presentDays} / {summary.lateDays} / {summary.halfDays}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-teal-700 dark:text-teal-300">
                          {summary.paidLeaveDays}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-amber-700 dark:text-amber-300">
                          {summary.unpaidLeaveDays}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                          {summary.payableDays} / {summary.standardWorkingDays}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {flagCount > 0 ? (
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-medium">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              {summary.missingAttendanceDays} missing •{' '}
                              {summary.conflictingAttendanceDays} conflict •{' '}
                              {summary.unverifiedAttendanceDays} unverified
                            </span>
                          ) : (
                            <span className="text-slate-500">
                              {summary.exceptionFlags[0] || 'No attendance/leave conflicts'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PAYROLL PERIODS & RUNS */}
      {activeTab === 'payroll' && (
        <div className="space-y-6">
          {/* Action Toolbar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={selectedPeriodId}
                onChange={(e) => setSelectedPeriodId(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="ALL">All Payroll Periods ({branchPeriods.length})</option>
                {branchPeriods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.periodCode} — {p.periodLabel} ({p.salaryPeriod})
                  </option>
                ))}
              </select>
              <select
                value={runStatusFilter}
                onChange={(e) =>
                  setRunStatusFilter(e.target.value as 'ALL' | PayrollRunRecord['status'])
                }
                className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="ALL">All Statuses</option>
                <option value="Draft">Draft</option>
                <option value="Under Review">Under Review</option>
                <option value="Approved">Approved</option>
                <option value="Paid">Paid</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={() => setPeriodModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Open Payroll Period
              </button>
              <button
                onClick={() => {
                  setGenRunPeriodId(openPeriodsForGen[0]?.id || '');
                  setGenRunStaffId(activeBranchStaffForGen[0]?.id || '');
                  setGenRunDeltaRupees('0');
                  setRunModalOpen(true);
                }}
                disabled={openPeriodsForGen.length === 0 || activeBranchStaffForGen.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Generate Payroll Run
              </button>
            </div>
          </div>

          {/* Payroll Runs Table */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            {branchRuns.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No payroll runs match the selected branch, period, and status filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Run / Period</th>
                      <th className="px-4 py-3">Staff</th>
                      <th className="px-4 py-3 text-right">Days</th>
                      <th className="px-4 py-3 text-right">Gross / Ded</th>
                      <th className="px-4 py-3 text-right">Net Payable</th>
                      <th className="px-4 py-3 text-right">Paid / Due</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Workflow Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {branchRuns.map((run) => {
                      const isSelfRun =
                        (run.staffUid && run.staffUid === actorUid) ||
                        currentUser?.staffId === run.staffId;
                      const isSelfSubmitter =
                        run.submittedByUid && run.submittedByUid === actorUid;
                      const reviewBlockedReason = isSelfRun
                        ? 'Cannot review own payroll run'
                        : isSelfSubmitter
                          ? 'Approver cannot match submitter'
                          : null;

                      return (
                        <tr
                          key={run.id}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-3">
                            <div className="font-mono font-medium text-slate-900 dark:text-white">
                              {run.payrollRunCode}
                            </div>
                            <div className="text-xs font-mono text-slate-500">
                              {run.salaryPeriod} • {run.periodCode}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900 dark:text-white">
                              {run.staffName}
                            </div>
                            <div className="text-xs text-slate-500">
                              {run.employeeId} • {run.department}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {run.attendanceSummary.payableDays}/
                            {run.attendanceSummary.standardWorkingDays}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">
                            <div>+{formatPaiseINR(run.grossEarningsPaise)}</div>
                            <div className="text-rose-600">
                              -{formatPaiseINR(run.totalDeductionsPaise)}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                            {formatPaiseINR(run.netPayablePaise)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">
                            <div className="text-emerald-700 dark:text-emerald-300">
                              {formatPaiseINR(run.paidAmountPaise)}
                            </div>
                            <div className="text-slate-500">
                              Due {formatPaiseINR(run.remainingPayablePaise)}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="space-y-1">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${getRunStatusStyle(run.status)}`}
                              >
                                {run.status}
                              </span>
                              {correctedRunIds.has(run.id) && (
                                <div className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                  Has Correction Log
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex flex-wrap justify-end gap-1.5">
                              <button
                                onClick={() => setDetailModalRun(run)}
                                className="px-2 py-1 rounded text-xs border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                              >
                                Details
                              </button>

                              {run.status === 'Draft' && (
                                <>
                                  <button
                                    onClick={() => {
                                      setRecalcModalRun(run);
                                      setRecalcDeltaRupees(
                                        fromPaise(run.manualAdjustmentDeltaPaise).toFixed(2)
                                      );
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                                  >
                                    <RefreshCw className="w-3 h-3" />
                                    Recalc
                                  </button>
                                  <button
                                    onClick={() => handleSubmitForReview(run)}
                                    disabled={busyKey === `submit-${run.id}`}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                                  >
                                    <Send className="w-3 h-3" />
                                    Submit
                                  </button>
                                  <button
                                    onClick={() => {
                                      setCancelModalRun(run);
                                      setCancelReason('');
                                    }}
                                    className="px-2 py-1 rounded text-xs text-rose-600 border border-rose-200 hover:bg-rose-50 whitespace-nowrap shrink-0"
                                  >
                                    Cancel
                                  </button>
                                </>
                              )}

                              {run.status === 'Under Review' && (
                                <button
                                  onClick={() => {
                                    setReviewModalRun(run);
                                    setReviewDecision('Approve');
                                    setReviewRemarks('');
                                  }}
                                  disabled={Boolean(reviewBlockedReason)}
                                  title={reviewBlockedReason || 'Review or Approve'}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-40 whitespace-nowrap shrink-0"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  {reviewBlockedReason ? 'Segregated' : 'Review'}
                                </button>
                              )}

                              {(run.status === 'Approved' || run.status === 'Paid') && (
                                <>
                                  {!run.payslipId && (
                                    <button
                                      onClick={() => handleGeneratePayslip(run)}
                                      disabled={busyKey === `psl-${run.id}`}
                                      className="px-2 py-1 rounded text-xs font-medium border border-teal-200 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30 whitespace-nowrap shrink-0"
                                    >
                                      Issue Payslip
                                    </button>
                                  )}
                                  {run.status === 'Approved' && run.remainingPayablePaise > 0 && (
                                    <button
                                      onClick={() => {
                                        setPaymentModalRun(run);
                                        setPayAmountRupees(
                                          fromPaise(run.remainingPayablePaise).toFixed(2)
                                        );
                                        setPayDate(getClinicToday());
                                        setPayRef('');
                                        setPayNotes('');
                                      }}
                                      className="px-2.5 py-1 rounded text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                                    >
                                      Record Payment
                                    </button>
                                  )}
                                  <button
                                    onClick={() => {
                                      setCorrectionModalRun(run);
                                      setCorrDeltaRupees('0.00');
                                      setCorrReason('');
                                    }}
                                    className="px-2 py-1 rounded text-xs border border-amber-200 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 whitespace-nowrap shrink-0"
                                  >
                                    Correction
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Post-Approval Append-Only Corrections Ledger */}
          {branchCorrections.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Append-Only Post-Approval Payroll Corrections ({branchCorrections.length})
                </h2>
                <span className="text-xs text-slate-500">Original approved totals preserved</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Code</th>
                      <th className="px-4 py-2.5">Run / Staff</th>
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5 text-right">Delta</th>
                      <th className="px-4 py-2.5">Reason</th>
                      <th className="px-4 py-2.5">Requested / Approved</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {branchCorrections.map((c) => (
                      <tr key={c.id}>
                        <td className="px-4 py-2.5 font-mono text-xs font-medium">
                          {c.correctionCode}
                        </td>
                        <td className="px-4 py-2.5 text-xs">
                          <div className="font-mono font-medium">{c.payrollRunCode}</div>
                          <div className="text-slate-500">{c.staffName}</div>
                        </td>
                        <td className="px-4 py-2.5 text-xs">{c.correctionType}</td>
                        <td
                          className={`px-4 py-2.5 text-right font-mono tabular-nums font-semibold ${
                            c.deltaPaise >= 0 ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {c.deltaPaise >= 0 ? '+' : ''}
                          {formatPaiseINR(c.deltaPaise)}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-700 dark:text-slate-300 max-w-xs">
                          {c.reason}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-500">
                          Req: {c.requestedByName} • Appr: {c.approvedByName}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: PRIVATE PAYSLIPS */}
      {activeTab === 'payslips' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Issued Employee Payslips ({branchPayslips.length})
              </h2>
              <p className="text-xs text-slate-500">
                SHA-256 checksum verified PDF records stored under private staff keys (no electronic signature claimed).
              </p>
            </div>
          </div>
          {branchPayslips.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No payslips generated for this branch scope yet. Approve a payroll run and click "Issue Payslip".
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Payslip</th>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Period</th>
                    <th className="px-4 py-3 text-right">Net Payable</th>
                    <th className="px-4 py-3 text-right">Paid</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">SHA-256</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {branchPayslips.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-mono font-medium">
                        <div>{p.payslipCode}</div>
                        <div className="text-xs text-slate-500">{p.payrollRunCode}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {p.staffName}
                        </div>
                        <div className="text-xs text-slate-500">
                          {p.employeeId} • {p.department}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono">{p.salaryPeriod}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                        {formatPaiseINR(p.netPayablePaise)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                        {formatPaiseINR(p.paidAmountPaise)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded text-xs font-medium border ${
                            p.paymentStatus === 'Paid'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : p.paymentStatus === 'Partially Paid'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {p.paymentStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">
                        {p.sha256Checksum.slice(0, 12)}…
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            onClick={() => setPreviewPayslip(p)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Preview
                          </button>
                          <button
                            onClick={() => handleDownloadPayslip(p)}
                            disabled={busyKey === `dl-${p.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                          >
                            <Download className="w-3.5 h-3.5" />
                            PDF
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ==================== MODALS ==================== */}

      {/* Employment Profile Editor Modal (Admin only) */}
      {editingEmploymentStaff && (
        <ModalShell
          title={`Edit Employment Profile — ${editingEmploymentStaff.name}`}
          onClose={() => setEditingEmploymentStaff(null)}
        >
          <form onSubmit={handleSaveEmploymentProfile} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Employment Category
                </label>
                <select
                  value={empCategoryForm}
                  onChange={(e) => setEmpCategoryForm(e.target.value as EmploymentCategory)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {EMPLOYMENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Employment Sub-Status
                </label>
                <select
                  value={empSubStatusForm}
                  onChange={(e) =>
                    setEmpSubStatusForm(
                      e.target.value as NonNullable<StaffMember['employmentSubStatus']>
                    )
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {EMPLOYMENT_SUB_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Designation
                </label>
                <input
                  type="text"
                  value={empDesignationForm}
                  onChange={(e) => setEmpDesignationForm(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Department
                </label>
                <input
                  type="text"
                  value={empDepartmentForm}
                  onChange={(e) => setEmpDepartmentForm(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Work Schedule Type
                </label>
                <input
                  type="text"
                  value={empScheduleForm}
                  onChange={(e) => setEmpScheduleForm(e.target.value)}
                  placeholder="e.g. Morning OPD (8 AM - 2 PM)"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Reporting Manager
                </label>
                <input
                  type="text"
                  value={empManagerNameForm}
                  onChange={(e) => setEmpManagerNameForm(e.target.value)}
                  placeholder="Optional reporting supervisor"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingEmploymentStaff(null)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyKey === 'emp-save'}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50"
              >
                Save Employment Profile
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Revise Compensation Modal (Admin only) */}
      {compModalStaff && (
        <ModalShell
          title={`Configure / Revise Compensation — ${compModalStaff.name}`}
          onClose={() => setCompModalStaff(null)}
          wide
        >
          <form onSubmit={handleSaveCompensation} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Employment Category
                </label>
                <select
                  value={compCategoryForm}
                  onChange={(e) => setCompCategoryForm(e.target.value as EmploymentCategory)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {EMPLOYMENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Effective From
                </label>
                <input
                  type="date"
                  value={compEffectiveFrom}
                  onChange={(e) => setCompEffectiveFrom(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Revision Reason
                </label>
                <input
                  type="text"
                  value={compReason}
                  onChange={(e) => setCompReason(e.target.value)}
                  required
                  placeholder="e.g. Annual increment FY26"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Compensation Components (INR)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setCompRows((prev) => [
                      ...prev,
                      {
                        id: `row-${Date.now()}`,
                        label: '',
                        category: 'Allowance',
                        amountRupees: '0.00',
                        notes: '',
                      },
                    ])
                  }
                  className="text-xs font-medium text-teal-600 hover:underline"
                >
                  + Add Component
                </button>
              </div>
              {compRows.map((row, idx) => (
                <div key={row.id} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    value={row.label}
                    onChange={(e) =>
                      setCompRows((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, label: e.target.value } : r))
                      )
                    }
                    placeholder="Component label"
                    required
                    className="col-span-5 px-2.5 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <select
                    value={row.category}
                    onChange={(e) =>
                      setCompRows((prev) =>
                        prev.map((r, i) =>
                          i === idx
                            ? { ...r, category: e.target.value as CompensationComponentCategory }
                            : r
                        )
                      )
                    }
                    className="col-span-3 px-2 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {COMPENSATION_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={row.amountRupees}
                    onChange={(e) =>
                      setCompRows((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, amountRupees: e.target.value } : r
                        )
                      )
                    }
                    required
                    className="col-span-3 px-2.5 py-1.5 text-sm font-mono text-right rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    onClick={() => setCompRows((prev) => prev.filter((_, i) => i !== idx))}
                    disabled={compRows.length <= 1}
                    className="col-span-1 text-slate-400 hover:text-rose-600 disabled:opacity-30 flex justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-600 dark:text-slate-400">
              Saving a new version atomically supersedes any prior active structure while preserving full version history. No statutory/tax rates are automatically generated.
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCompModalStaff(null)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyKey === 'comp-save'}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50"
              >
                Commit Compensation Version
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Compensation History Modal */}
      {historyModalStaff && (
        <ModalShell
          title={`Compensation Version History — ${historyModalStaff.name}`}
          onClose={() => setHistoryModalStaff(null)}
          wide
        >
          {historyForModalStaff.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">No compensation revisions recorded yet.</p>
          ) : (
            <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
              {historyForModalStaff.map((st) => (
                <div
                  key={st.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold">{st.structureCode}</span>
                      <span className="text-xs font-mono">v{st.versionNumber}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                          st.status === 'Active'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {st.status}
                      </span>
                    </div>
                    <span className="font-mono font-semibold text-sm">
                      Net Est: {formatPaiseINR(st.netMonthlyEstimatePaise)}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    Effective {st.effectiveFrom} • Reason: {st.revisionReason} • By {st.createdByName}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 text-xs">
                    {st.components.map((c) => (
                      <div
                        key={c.id}
                        className="px-2.5 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between gap-2"
                      >
                        <span className="truncate">{c.label}</span>
                        <span className="font-mono tabular-nums">
                          {c.category === 'Deduction' ? '-' : ''}
                          {formatPaiseINR(c.amountPaise)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </ModalShell>
      )}

      {/* Payroll Policy Modal (Admin only) */}
      {policyModalOpen && (
        <ModalShell
          title="Configure Branch Payroll Policy"
          onClose={() => setPolicyModalOpen(false)}
        >
          <form onSubmit={handleSavePolicy} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Standard Working Days / Month
                </label>
                <input
                  type="number"
                  min={15}
                  max={31}
                  value={policyStdDays}
                  onChange={(e) => setPolicyStdDays(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Half-Day Weight (0.1–1.0)
                </label>
                <input
                  type="number"
                  step="0.05"
                  min={0.1}
                  max={1}
                  value={policyHalfWeight}
                  onChange={(e) => setPolicyHalfWeight(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Leave Categories Treated as Unpaid
              </label>
              <div className="flex flex-wrap gap-2">
                {LEAVE_TYPES_ALL.map((lt) => {
                  const checked = policyUnpaidTypes.includes(lt);
                  return (
                    <label
                      key={lt}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setPolicyUnpaidTypes((prev) =>
                            e.target.checked ? [...prev, lt] : prev.filter((x) => x !== lt)
                          )
                        }
                      />
                      {lt}
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300 space-y-1">
              <div className="font-medium">Immutable Attendance Safeguards</div>
              <p>
                Unverified or incomplete attendance punches are always flagged for HR review and
                never auto-deducted (`deductUnverifiedAttendance: false`). Scheduled shifts with
                missing attendance logs remain highlighted without altering original attendance records.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPolicyModalOpen(false)}
                className="px-3.5 py-2 rounded-lg text-xs border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyKey === 'policy-save'}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-teal-600 text-white hover:bg-teal-700"
              >
                Save Policy
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Open Payroll Period Modal */}
      {periodModalOpen && (
        <ModalShell title="Open Payroll Period" onClose={() => setPeriodModalOpen(false)}>
          <form onSubmit={handleCreatePeriod} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Salary Month (YYYY-MM)
                </label>
                <input
                  type="month"
                  value={newPeriodMonth}
                  onChange={(e) => {
                    setNewPeriodMonth(e.target.value);
                    if (e.target.value) {
                      setNewPeriodStart(`${e.target.value}-01`);
                      setNewPeriodEnd(`${e.target.value}-28`);
                    }
                  }}
                  required
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Period Label
                </label>
                <input
                  type="text"
                  value={newPeriodLabel}
                  onChange={(e) => setNewPeriodLabel(e.target.value)}
                  placeholder="e.g. January 2027 Payroll"
                  required
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  value={newPeriodStart}
                  onChange={(e) => setNewPeriodStart(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  End Date
                </label>
                <input
                  type="date"
                  value={newPeriodEnd}
                  onChange={(e) => setNewPeriodEnd(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPeriodModalOpen(false)}
                className="px-3.5 py-2 rounded-lg text-xs border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyKey === 'period-create'}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-teal-600 text-white hover:bg-teal-700"
              >
                Open Period
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Generate Payroll Run Modal */}
      {runModalOpen && (
        <ModalShell title="Generate Staff Payroll Run" onClose={() => setRunModalOpen(false)}>
          <form onSubmit={handleGenerateRun} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Payroll Period
              </label>
              <select
                value={genRunPeriodId}
                onChange={(e) => setGenRunPeriodId(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {openPeriodsForGen.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.periodCode} — {p.periodLabel} ({p.branchId})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Staff Member
              </label>
              <select
                value={genRunStaffId}
                onChange={(e) => setGenRunStaffId(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {activeBranchStaffForGen.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.employeeId} — {s.department})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Optional Draft Manual Adjustment (INR, +credit / -deduction)
              </label>
              <input
                type="number"
                step="0.01"
                value={genRunDeltaRupees}
                onChange={(e) => setGenRunDeltaRupees(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRunModalOpen(false)}
                className="px-3.5 py-2 rounded-lg text-xs border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyKey === 'run-gen'}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-teal-600 text-white hover:bg-teal-700"
              >
                Generate Draft Run
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Recalculate Draft Modal */}
      {recalcModalRun && (
        <ModalShell
          title={`Recalculate Draft — ${recalcModalRun.payrollRunCode}`}
          onClose={() => setRecalcModalRun(null)}
        >
          <form onSubmit={handleRecalculateRun} className="space-y-4">
            <p className="text-xs text-slate-500">
              Re-reads current Active compensation and read-only attendance/leave logs for {recalcModalRun.staffName}.
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Manual Draft Adjustment (INR)
              </label>
              <input
                type="number"
                step="0.01"
                value={recalcDeltaRupees}
                onChange={(e) => setRecalcDeltaRupees(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRecalcModalRun(null)}
                className="px-3.5 py-2 rounded-lg text-xs border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyKey === 'run-recalc'}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-teal-600 text-white hover:bg-teal-700"
              >
                Recalculate
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Review / Approve Modal */}
      {reviewModalRun && (
        <ModalShell
          title={`Review Payroll Run — ${reviewModalRun.payrollRunCode}`}
          onClose={() => setReviewModalRun(null)}
        >
          <form onSubmit={handleReviewDecision} className="space-y-4">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs space-y-1">
              <div className="font-medium text-slate-900 dark:text-white">
                {reviewModalRun.staffName} ({reviewModalRun.salaryPeriod})
              </div>
              <div>
                Net Payable:{' '}
                <span className="font-mono font-semibold">
                  {formatPaiseINR(reviewModalRun.netPayablePaise)}
                </span>{' '}
                • Submitted by {reviewModalRun.submittedByName || 'Staff'}
              </div>
              <div className="text-slate-500">
                Approving freezes calculations permanently and marks the run Approved (never automatically Paid).
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Decision</label>
              <select
                value={reviewDecision}
                onChange={(e) => setReviewDecision(e.target.value as 'Approve' | 'Return')}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="Approve">Approve & Freeze Calculation</option>
                <option value="Return">Return to Draft for Revision</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Review Remarks (required)
              </label>
              <textarea
                rows={3}
                required
                value={reviewRemarks}
                onChange={(e) => setReviewRemarks(e.target.value)}
                placeholder="Document verification notes..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewModalRun(null)}
                className="px-3.5 py-2 rounded-lg text-xs border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyKey === 'run-review'}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-sky-600 text-white hover:bg-sky-700"
              >
                Confirm Decision
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Cancel Draft Modal */}
      {cancelModalRun && (
        <ModalShell
          title={`Cancel Draft Run — ${cancelModalRun.payrollRunCode}`}
          onClose={() => setCancelModalRun(null)}
        >
          <form onSubmit={handleCancelRun} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Cancellation Reason
              </label>
              <textarea
                rows={2}
                required
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Explain why this pre-approval draft is cancelled..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelModalRun(null)}
                className="px-3.5 py-2 rounded-lg text-xs border border-slate-200 dark:border-slate-700"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={busyKey === 'run-cancel'}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-rose-600 text-white hover:bg-rose-700"
              >
                Cancel Draft
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Manual Payment Modal */}
      {paymentModalRun && (
        <ModalShell
          title={`Record Manual Salary Payout — ${paymentModalRun.payrollRunCode}`}
          onClose={() => setPaymentModalRun(null)}
        >
          <form onSubmit={handleRecordPayment} className="space-y-4">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs flex justify-between">
              <span>{paymentModalRun.staffName}</span>
              <span className="font-mono font-semibold">
                Remaining Due: {formatPaiseINR(paymentModalRun.remainingPayablePaise)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Amount (INR)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={payAmountRupees}
                  onChange={(e) => setPayAmountRupees(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Payment Date
                </label>
                <input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Payment Method
                </label>
                <select
                  value={payMethod}
                  onChange={(e) =>
                    setPayMethod(e.target.value as SalaryPayment['paymentMethod'])
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Cheque">Cheque</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Manual Reference / UTR
                </label>
                <input
                  type="text"
                  required
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="e.g. NEFT-123456"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Notes</label>
              <input
                type="text"
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                placeholder="Optional disbursement remarks"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPaymentModalRun(null)}
                className="px-3.5 py-2 rounded-lg text-xs border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyKey === 'run-pay'}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700"
              >
                Confirm Manual Payout
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Post-Approval Correction Modal */}
      {correctionModalRun && (
        <ModalShell
          title={`Append-Only Correction — ${correctionModalRun.payrollRunCode}`}
          onClose={() => setCorrectionModalRun(null)}
        >
          <form onSubmit={handleCreateCorrection} className="space-y-4">
            <p className="text-xs text-slate-500">
              Creates a permanent append-only correction log linked to {correctionModalRun.payrollRunCode}. Approved run totals remain frozen.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Correction Type
                </label>
                <select
                  value={corrType}
                  onChange={(e) => setCorrType(e.target.value as PayrollCorrectionType)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="Adjustment Credit">Adjustment Credit</option>
                  <option value="Adjustment Deduction">Adjustment Deduction</option>
                  <option value="Attendance Re-sync Note">Attendance Re-sync Note</option>
                  <option value="Reversal">Reversal</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Delta Amount (INR, non-zero)
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={corrDeltaRupees}
                  onChange={(e) => setCorrDeltaRupees(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Justification Reason (min 6 chars)
              </label>
              <textarea
                rows={3}
                required
                value={corrReason}
                onChange={(e) => setCorrReason(e.target.value)}
                placeholder="Explain post-approval correction..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCorrectionModalRun(null)}
                className="px-3.5 py-2 rounded-lg text-xs border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyKey === 'run-corr'}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-amber-600 text-white hover:bg-amber-700"
              >
                Log Append-Only Correction
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Run Details & Approval History Modal */}
      {detailModalRun && (
        <ModalShell
          title={`Payroll Run Breakdown — ${detailModalRun.payrollRunCode}`}
          onClose={() => setDetailModalRun(null)}
          wide
        >
          <div className="space-y-4 max-h-[68vh] overflow-y-auto pr-1 text-sm">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                <div className="text-slate-500">Staff</div>
                <div className="font-semibold">{detailModalRun.staffName}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                <div className="text-slate-500">Payable Days</div>
                <div className="font-mono font-semibold">
                  {detailModalRun.attendanceSummary.payableDays}/
                  {detailModalRun.attendanceSummary.standardWorkingDays}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                <div className="text-slate-500">Net Payable</div>
                <div className="font-mono font-semibold">
                  {formatPaiseINR(detailModalRun.netPayablePaise)}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                <div className="text-slate-500">Immutable Lock</div>
                <div className="font-semibold">
                  {detailModalRun.immutableApproved ? 'Frozen (Approved)' : 'Draft / Editable'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <h3 className="text-xs font-semibold uppercase text-slate-500 mb-2">Earnings</h3>
                {detailModalRun.earningsBreakdown.map((item, i) => (
                  <div key={i} className="flex justify-between text-xs py-1">
                    <span>{item.label}</span>
                    <span className="font-mono">{formatPaiseINR(item.amountPaise)}</span>
                  </div>
                ))}
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <h3 className="text-xs font-semibold uppercase text-slate-500 mb-2">Deductions</h3>
                {detailModalRun.deductionsBreakdown.length === 0 ? (
                  <p className="text-xs text-slate-400">None</p>
                ) : (
                  detailModalRun.deductionsBreakdown.map((item, i) => (
                    <div key={i} className="flex justify-between text-xs py-1 text-rose-600">
                      <span>{item.label}</span>
                      <span className="font-mono">-{formatPaiseINR(item.amountPaise)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {detailModalRun.attendanceSummary.exceptionFlags.length > 0 && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs space-y-1">
                <div className="font-semibold text-amber-800 dark:text-amber-300">
                  Attendance & Leave Notes (Original Logs Unmodified):
                </div>
                {detailModalRun.attendanceSummary.exceptionFlags.map((flag, i) => (
                  <div key={i} className="text-amber-700 dark:text-amber-200">
                    • {flag}
                  </div>
                ))}
              </div>
            )}

            <div>
              <h3 className="text-xs font-semibold uppercase text-slate-500 mb-2">
                Approval & Audit History
              </h3>
              <div className="space-y-2">
                {detailModalRun.approvalHistory.map((h) => (
                  <div
                    key={h.id}
                    className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs flex items-start justify-between gap-3"
                  >
                    <div>
                      <span className="font-semibold">{h.action}</span> by {h.actorName} (
                      {h.actorRole})
                      <div className="text-slate-600 dark:text-slate-400 mt-0.5">{h.remarks}</div>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400 shrink-0">
                      {h.timestamp.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </ModalShell>
      )}

      {/* Payslip Preview Modal */}
      {previewPayslip && (
        <PayslipPreviewModal
          clinicName={clinicSettings.clinicName || 'SmartCare Clinic'}
          payslip={previewPayslip}
          onClose={() => setPreviewPayslip(null)}
          onDownload={() => handleDownloadPayslip(previewPayslip)}
        />
      )}
    </div>
  );
};

const KpiCard: React.FC<{
  title: string;
  value: string;
  subtitle: string;
  tone?: 'default' | 'amber' | 'sky' | 'emerald';
}> = ({ title, value, subtitle, tone = 'default' }) => {
  const accent =
    tone === 'emerald'
      ? 'text-emerald-700 dark:text-emerald-300'
      : tone === 'amber'
        ? 'text-amber-700 dark:text-amber-300'
        : tone === 'sky'
          ? 'text-sky-700 dark:text-sky-300'
          : 'text-slate-900 dark:text-white';
  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{title}</div>
      <div className={`mt-1.5 text-xl font-semibold font-mono tabular-nums ${accent}`}>
        {value}
      </div>
      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{subtitle}</div>
    </div>
  );
};

const ModalShell: React.FC<{
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: React.ReactNode;
}> = ({ title, onClose, wide, children }) => (
  <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
    <div
      className={`bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl w-full ${
        wide ? 'max-w-3xl' : 'max-w-lg'
      } overflow-hidden`}
    >
      <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
        <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
          <XCircle className="w-4 h-4" />
        </button>
      </div>
      <div className="p-5">{children}</div>
    </div>
  </div>
);

const PayslipPreviewModal: React.FC<{
  clinicName: string;
  payslip: EmployeePayslipRecord;
  onClose: () => void;
  onDownload: () => void;
}> = ({ clinicName, payslip, onClose, onDownload }) => (
  <ModalShell
    title={`Private Payslip Preview — ${payslip.payslipCode}`}
    onClose={onClose}
    wide
  >
    <div className="space-y-4">
      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 space-y-4">
        <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <div className="text-base font-semibold text-slate-900 dark:text-white">
              {clinicName}
            </div>
            <div className="text-xs text-slate-500">
              Private Employee Compensation Statement • Period {payslip.salaryPeriod}
            </div>
          </div>
          <div className="text-right font-mono text-xs">
            <div className="font-semibold">{payslip.payslipCode}</div>
            <div className="text-slate-500">{payslip.payrollRunCode}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <div className="text-slate-500">Employee</div>
            <div className="font-medium">{payslip.staffName}</div>
          </div>
          <div>
            <div className="text-slate-500">Employee ID</div>
            <div className="font-mono">{payslip.employeeId}</div>
          </div>
          <div>
            <div className="text-slate-500">Department</div>
            <div>{payslip.department}</div>
          </div>
          <div>
            <div className="text-slate-500">Payment Status</div>
            <div className="font-semibold">{payslip.paymentStatus}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div>
            <div className="text-xs font-semibold uppercase text-slate-500 mb-1.5">Earnings</div>
            {payslip.earningsBreakdown.map((e, i) => (
              <div key={i} className="flex justify-between text-xs py-1">
                <span>{e.label}</span>
                <span className="font-mono tabular-nums">{formatPaiseINR(e.amountPaise)}</span>
              </div>
            ))}
          </div>
          <div>
            <div className="text-xs font-semibold uppercase text-slate-500 mb-1.5">Deductions</div>
            {payslip.deductionsBreakdown.length === 0 ? (
              <div className="text-xs text-slate-400">No deductions</div>
            ) : (
              payslip.deductionsBreakdown.map((d, i) => (
                <div key={i} className="flex justify-between text-xs py-1 text-rose-600">
                  <span>{d.label}</span>
                  <span className="font-mono tabular-nums">-{formatPaiseINR(d.amountPaise)}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="border-t border-slate-200 dark:border-slate-800 pt-3 flex flex-wrap justify-between gap-2 text-sm font-semibold">
          <span>Net Payable: {formatPaiseINR(payslip.netPayablePaise)}</span>
          <span className="text-emerald-700 dark:text-emerald-300">
            Paid: {formatPaiseINR(payslip.paidAmountPaise)}
          </span>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 space-y-1">
          <div>
            SHA-256 Integrity Checksum: <span className="font-mono">{payslip.sha256Checksum}</span>
          </div>
          <div className="font-medium text-slate-600 dark:text-slate-400">
            System Record — No Electronic Digital Signature Applied • Non-statutory internal payroll statement.
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700"
        >
          <Printer className="w-3.5 h-3.5" />
          Print
        </button>
        <button
          onClick={onDownload}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-teal-600 text-white hover:bg-teal-700"
        >
          <Download className="w-3.5 h-3.5" />
          Download Verified PDF
        </button>
      </div>
    </div>
  </ModalShell>
);
