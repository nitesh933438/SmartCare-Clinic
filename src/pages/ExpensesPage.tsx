import React, { useState, useMemo, useEffect } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { Expense, ExpenseCategory, ExpenseStatus } from '../types/clinic';
import {
  computeExpenseSummary,
  normalizeExpenseCategory,
  formatPaiseINR,
  isDateInRange,
} from '../lib/financeMath';
import { resolveRecordBranchId } from '../lib/branchIsolation';
import { ExpenseFormModal, EXPENSE_CATEGORIES_12 } from '../components/finance/ExpenseFormModal';
import { PayrollTab } from '../components/finance/PayrollTab';
import {
  Plus,
  Search,
  Download,
  CheckCircle2,
  XCircle,
  Edit3,
  Send,
  Ban,
  ShieldCheck,
  History,
  Users,
  Wallet,
  X,
  AlertCircle,
  Lock,
} from 'lucide-react';

type ExpenseTab = 'expenses' | 'approvals' | 'payroll';

export const ExpensesPage: React.FC = () => {
  const { t } = useLanguage();
  const {
    expenses,
    expenseApprovals,
    expensePolicy,
    salaryPayments,
    supplierPayments,
    branches,
    addExpense,
    updateDraftExpense,
    transitionExpenseStatus,
    updateExpensePolicy,
  } = useData();
  const { currentUser } = useAuth();

  const [activeTab, setActiveTab] = useState<ExpenseTab>('expenses');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 8;

  // Modals & Action state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingDraft, setEditingDraft] = useState<Expense | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Expense | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Policy edit state (Admin only)
  const [autoLimitInput, setAutoLimitInput] = useState(expensePolicy.autoApproveLimit);
  const [acctLimitInput, setAcctLimitInput] = useState(expensePolicy.accountantLimit);
  const [allowRec, setAllowRec] = useState(expensePolicy.allowReceptionistSubmit);
  const [allowPharm, setAllowPharm] = useState(expensePolicy.allowPharmacistSubmit);
  const [allowDoc, setAllowDoc] = useState(expensePolicy.allowDoctorSubmit);
  const [policySaved, setPolicySaved] = useState(false);
  const [policyError, setPolicyError] = useState<string | null>(null);
  const [isSavingPolicy, setIsSavingPolicy] = useState(false);

  useEffect(() => {
    setAutoLimitInput(expensePolicy.autoApproveLimit);
    setAcctLimitInput(expensePolicy.accountantLimit);
    setAllowRec(expensePolicy.allowReceptionistSubmit);
    setAllowPharm(expensePolicy.allowPharmacistSubmit);
    setAllowDoc(expensePolicy.allowDoctorSubmit);
  }, [expensePolicy]);

  const role = currentUser?.role || 'Receptionist';
  const isAdmin = role === 'Admin';
  const canApprove = role === 'Admin' || role === 'Accountant';
  const canSubmitExpense =
    role === 'Admin' ||
    role === 'Accountant' ||
    (role === 'Receptionist' && expensePolicy.allowReceptionistSubmit) ||
    (role === 'Pharmacist' && expensePolicy.allowPharmacistSubmit) ||
    (role === 'Doctor' && expensePolicy.allowDoctorSubmit);

  const summary = useMemo(
    () =>
      computeExpenseSummary(
        expenses,
        canApprove ? salaryPayments : [],
        supplierPayments,
        startDate || undefined,
        endDate || undefined
      ),
    [expenses, salaryPayments, supplierPayments, startDate, endDate, canApprove]
  );

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return expenses.filter((e) => {
      if (!isDateInRange(e.date, startDate || undefined, endDate || undefined)) return false;
      if (
        selectedBranchFilter !== 'all' &&
        resolveRecordBranchId(e.branchId) !== selectedBranchFilter
      ) {
        return false;
      }
      const normCat = normalizeExpenseCategory(e.category);
      const matchesSearch =
        !q ||
        e.title.toLowerCase().includes(q) ||
        (e.expenseId && e.expenseId.toLowerCase().includes(q)) ||
        (e.vendorPayee && e.vendorPayee.toLowerCase().includes(q)) ||
        (e.receiptNumber && e.receiptNumber.toLowerCase().includes(q));
      const matchesCat =
        selectedCategory === 'all' || normCat === selectedCategory || e.category === selectedCategory;
      const matchesStatus =
        selectedStatus === 'all' || (e.status || 'Approved') === selectedStatus;
      return matchesSearch && matchesCat && matchesStatus;
    });
  }, [
    expenses,
    searchQuery,
    selectedBranchFilter,
    selectedCategory,
    selectedStatus,
    startDate,
    endDate,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredExpenses.length / pageSize));
  const paginatedExpenses = filteredExpenses.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const pendingApprovalsCount = expenses.filter((e) => e.status === 'Pending Approval').length;

  const handleSaveExpenseForm = async (
    payload: {
      title: string;
      category: ExpenseCategory;
      amount: number;
      paymentMode: Expense['paymentMode'];
      vendorPayee: string;
      receiptNumber: string;
      description: string;
      attachmentRef: string;
      branchId: string;
      saveAsDraft: boolean;
    },
    draftId?: string
  ) => {
    setActionError(null);
    if (draftId) {
      await updateDraftExpense(
        draftId,
        {
          title: payload.title,
          category: payload.category,
          amount: payload.amount,
          paymentMode: payload.paymentMode,
          vendorPayee: payload.vendorPayee || undefined,
          receiptNumber: payload.receiptNumber,
          description: payload.description || undefined,
          attachmentRef: payload.attachmentRef || undefined,
          branchId: payload.branchId,
        },
        currentUser?.name || 'Clinic Staff',
        role
      );
      return;
    }

    await addExpense(
      {
        title: payload.title,
        category: payload.category,
        amount: payload.amount,
        paymentMode: payload.paymentMode,
        vendorPayee: payload.vendorPayee || undefined,
        receiptNumber: payload.receiptNumber,
        description: payload.description || undefined,
        attachmentRef: payload.attachmentRef || undefined,
        branchId: payload.branchId,
        recordedBy: currentUser?.name || 'Clinic Staff',
        createdByUid: currentUser?.id,
        status: payload.saveAsDraft ? 'Draft' : 'Pending Approval',
      },
      role
    );
  };

  const handleTransition = async (
    exp: Expense,
    nextStatus: ExpenseStatus,
    reason?: string
  ): Promise<boolean> => {
    setActionError(null);
    try {
      await transitionExpenseStatus(
        exp.id,
        nextStatus,
        currentUser?.name || 'Clinic Staff',
        role,
        reason
      );
      return true;
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Status update failed.');
      return false;
    }
  };

  const handleRejectConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    if (!rejectReason.trim()) return;
    const ok = await handleTransition(rejectTarget, 'Rejected', rejectReason.trim());
    if (ok) {
      setRejectTarget(null);
      setRejectReason('');
    }
  };

  const handleExportCSV = () => {
    const headers = [
      'Expense ID',
      'Date',
      'Title',
      'Category',
      'Vendor/Payee',
      'Payment Mode',
      'Receipt Ref',
      'Status',
      'Recorded By',
      'Approved By',
      'Amount (INR)',
    ];
    const rows = filteredExpenses.map((e) => [
      e.expenseId || e.id,
      e.date,
      `"${e.title.replace(/"/g, '""')}"`,
      normalizeExpenseCategory(e.category),
      `"${(e.vendorPayee || '').replace(/"/g, '""')}"`,
      e.paymentMode,
      e.receiptNumber || '',
      e.status || 'Approved',
      e.recordedBy,
      e.approvedBy || '',
      e.amount.toFixed(2),
    ]);
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csv));
    link.setAttribute('download', `SmartCare_Expenses_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingPolicy) return;
    setPolicyError(null);
    setPolicySaved(false);
    setIsSavingPolicy(true);
    try {
      await updateExpensePolicy(
        {
          autoApproveLimit: Math.max(0, Number(autoLimitInput)),
          accountantLimit: Math.max(0, Number(acctLimitInput)),
          allowReceptionistSubmit: allowRec,
          allowPharmacistSubmit: allowPharm,
          allowDoctorSubmit: allowDoc,
        },
        currentUser?.name || 'Admin'
      );
      setPolicySaved(true);
      setTimeout(() => setPolicySaved(false), 2500);
    } catch (err: unknown) {
      setPolicyError(err instanceof Error ? err.message : 'Failed to update expense policy.');
    } finally {
      setIsSavingPolicy(false);
    }
  };

  const getStatusBadgeClass = (status: ExpenseStatus = 'Approved') => {
    switch (status) {
      case 'Approved':
        return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
      case 'Pending Approval':
        return 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800';
      case 'Draft':
        return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700';
      case 'Rejected':
      case 'Cancelled':
        return 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.nav.expenses} & Financial Outflows
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Operating Expenses, Approval Workflows, Policy Limits & Confidential Staff Payroll
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleExportCSV}
            className="px-3.5 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>

          {canSubmitExpense && (
            <button
              type="button"
              onClick={() => {
                setEditingDraft(null);
                setIsFormOpen(true);
              }}
              className="px-4 py-2 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Record Expense</span>
            </button>
          )}
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('expenses')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
            activeTab === 'expenses'
              ? 'border-teal-600 text-teal-700 dark:text-teal-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Wallet className="w-3.5 h-3.5" />
          <span>Operating Expenses ({expenses.length})</span>
          {pendingApprovalsCount > 0 && (
            <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
              {pendingApprovalsCount} pending
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('approvals')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
            activeTab === 'approvals'
              ? 'border-teal-600 text-teal-700 dark:text-teal-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Approval Trail & Policy</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('payroll')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
            activeTab === 'payroll'
              ? 'border-teal-600 text-teal-700 dark:text-teal-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          {canApprove ? <Users className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
          <span>Staff Salary & Payroll</span>
        </button>
      </div>

      {actionError && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button type="button" onClick={() => setActionError(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: OPERATING EXPENSES */}
      {activeTab === 'expenses' && (
        <div className="space-y-5">
          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
              <span className="text-xs text-slate-500 font-medium">Approved Operating Expenses</span>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {formatPaiseINR(summary.approvedOpexPaise)}
              </div>
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5 block">
                Only approved expenses count in P&amp;L
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
              <span className="text-xs text-slate-500 font-medium">Pending Approval Queue</span>
              <div className="text-xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
                {formatPaiseINR(summary.pendingOpexPaise)}
              </div>
              <span className="text-[11px] text-slate-400 mt-0.5 block">
                {pendingApprovalsCount} entries awaiting review
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
              <span className="text-xs text-slate-500 font-medium">Supplier Cash Payments</span>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {formatPaiseINR(summary.supplierPaymentsPaise)}
              </div>
              <span className="text-[11px] text-slate-400 mt-0.5 block">
                Accounts Payable settlements (non-duplicated)
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
              <span className="text-xs text-slate-500 font-medium">
                {canApprove ? 'Payroll Outflow (Paid)' : 'Policy Auto-Approve Cap'}
              </span>
              <div className="text-xl font-bold font-mono tabular-nums text-teal-600 dark:text-teal-400 mt-1">
                {canApprove
                  ? formatPaiseINR(summary.paidSalaryPaise)
                  : `₹${expensePolicy.autoApproveLimit.toLocaleString()}`}
              </div>
              <span className="text-[11px] text-slate-400 mt-0.5 block">
                {canApprove
                  ? 'Admin/Accountant restricted payroll'
                  : 'Higher entries route to Accountant/Admin'}
              </span>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search expense ID, title, vendor or receipt #..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by branch"
                value={selectedBranchFilter}
                onChange={(e) => {
                  setSelectedBranchFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                <option value="all">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by expense category"
                value={selectedCategory}
                onChange={(e) => {
                  setSelectedCategory(e.target.value);
                  setCurrentPage(1);
                }}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                <option value="all">All 12 Categories</option>
                {EXPENSE_CATEGORIES_12.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by expense status"
                value={selectedStatus}
                onChange={(e) => {
                  setSelectedStatus(e.target.value);
                  setCurrentPage(1);
                }}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                <option value="all">All Statuses</option>
                <option value="Draft">Draft</option>
                <option value="Pending Approval">Pending Approval</option>
                <option value="Approved">Approved</option>
                <option value="Rejected">Rejected</option>
                <option value="Cancelled">Cancelled</option>
              </select>

              <input
                type="date"
                aria-label="Start date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 font-mono text-slate-700 dark:text-slate-300"
              />
              <input
                type="date"
                aria-label="End date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 font-mono text-slate-700 dark:text-slate-300"
              />
            </div>
          </div>

          {/* Expenses Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50/75 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                    <th className="py-3 px-4 font-mono">ID &amp; Date</th>
                    <th className="py-3 px-4">Expense &amp; Vendor</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Mode / Ref</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right font-mono">Amount (₹)</th>
                    <th className="py-3 px-4 text-right">Workflow Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {paginatedExpenses.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 px-4 text-center text-xs text-slate-400">
                        No expenses match the active search or status filters.
                      </td>
                    </tr>
                  ) : (
                    paginatedExpenses.map((exp) => {
                    const status: ExpenseStatus = exp.status || 'Approved';
                    const isDraft = status === 'Draft';
                    const isPending = status === 'Pending Approval';

                    return (
                      <tr key={exp.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                        <td className="py-3 px-4 font-mono whitespace-nowrap">
                          <div className="font-semibold text-slate-700 dark:text-slate-300">
                            {exp.expenseId || exp.id}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {exp.date} ·{' '}
                            <span className="text-teal-700 dark:text-teal-300 font-semibold">
                              {branches.find((b) => b.id === resolveRecordBranchId(exp.branchId))?.code || 'MAIN'}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {exp.title}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {exp.vendorPayee ? `${exp.vendorPayee} · ` : ''}By {exp.recordedBy}
                          </div>
                          {exp.rejectionReason && (
                            <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">
                              Reason: {exp.rejectionReason}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-600 dark:text-slate-400">
                          {normalizeExpenseCategory(exp.category)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="text-slate-700 dark:text-slate-300">{exp.paymentMode}</div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {exp.receiptNumber || '—'}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-mono font-medium border ${getStatusBadgeClass(
                              status
                            )}`}
                          >
                            {status}
                          </span>
                          {exp.approvedBy && status === 'Approved' && (
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              By {exp.approvedBy}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                          ₹{exp.amount.toFixed(2)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {isDraft && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingDraft(exp);
                                    setIsFormOpen(true);
                                  }}
                                  className="px-2 py-1 text-[11px] font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 rounded border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleTransition(exp, 'Pending Approval')}
                                  className="px-2 py-1 text-[11px] font-medium bg-teal-600 hover:bg-teal-500 text-white rounded inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Send className="w-3 h-3" />
                                  <span>Submit</span>
                                </button>
                              </>
                            )}
                            {isPending && canApprove && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleTransition(exp, 'Approved', 'Approved via Expense Desk')
                                  }
                                  className="px-2 py-1 text-[11px] font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Approve</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectTarget(exp);
                                    setRejectReason('');
                                  }}
                                  className="px-2 py-1 text-[11px] font-medium bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 rounded inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <XCircle className="w-3 h-3" />
                                  <span>Reject</span>
                                </button>
                              </>
                            )}
                            {(isDraft || isPending) && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleTransition(exp, 'Cancelled', 'Cancelled by staff')
                                }
                                title="Cancel Expense"
                                className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {!isDraft && !isPending && (
                              <span className="text-[11px] font-mono text-slate-400">Locked</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            {totalPages > 1 && (
              <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                <span>
                  Page {currentPage} of {totalPages} ({filteredExpenses.length} entries)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: IMMUTABLE APPROVAL HISTORY & ADMIN POLICY */}
      {activeTab === 'approvals' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Immutable Approval Trail */}
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Immutable Expense Approval History
                </h3>
                <p className="text-[11px] text-slate-500">
                  Append-only governance log recording submissions, edits, approvals & rejections
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                    <th className="py-2.5 px-4 font-mono">Approval ID</th>
                    <th className="py-2.5 px-4">Expense</th>
                    <th className="py-2.5 px-4">Transition</th>
                    <th className="py-2.5 px-4">Actor &amp; Reason</th>
                    <th className="py-2.5 px-4 text-right font-mono">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {expenseApprovals.map((app) => (
                    <tr key={app.id}>
                      <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                        <div className="font-semibold text-slate-700 dark:text-slate-300">
                          {app.approvalId}
                        </div>
                        <div className="text-[10px] text-slate-400">{app.timestamp}</div>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {app.expenseTitle}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {app.expenseCode}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap font-mono text-[11px]">
                        <span className="text-slate-400">{app.previousStatus}</span> →{' '}
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {app.newStatus}
                        </span>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {app.actorName} ({app.actorRole})
                        </div>
                        {app.reason && (
                          <div className="text-[11px] text-slate-500">{app.reason}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                        ₹{app.amount.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Admin Approval Policy Config */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-4 self-start">
            <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <ShieldCheck className="w-4 h-4 text-teal-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Approval Limits &amp; Role Policy
                </h3>
                <p className="text-[11px] text-slate-500">
                  {isAdmin
                    ? 'Configurable by Admin'
                    : 'Read-only view (Admin role required to modify)'}
                </p>
              </div>
            </div>

            {policySaved && (
              <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300">
                Expense approval policy updated.
              </div>
            )}

            {policyError && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                {policyError}
              </div>
            )}

            <form onSubmit={handleSavePolicy} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">
                  Auto-Approve Threshold (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  disabled={!isAdmin}
                  value={autoLimitInput}
                  onChange={(e) => setAutoLimitInput(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono disabled:opacity-60"
                />
                <span className="text-[10px] text-slate-400">
                  Petty expenses at or below this limit auto-approve upon submission
                </span>
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  Accountant Approval Limit (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  disabled={!isAdmin}
                  value={acctLimitInput}
                  onChange={(e) => setAcctLimitInput(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono disabled:opacity-60"
                />
                <span className="text-[10px] text-slate-400">
                  Expenses above this cap require Clinic Admin sign-off
                </span>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <span className="block font-semibold">Allowed Staff Submitters</span>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!isAdmin}
                    checked={allowRec}
                    onChange={(e) => setAllowRec(e.target.checked)}
                    className="rounded border-slate-300 text-teal-600"
                  />
                  <span>Receptionist can submit petty/OPD expenses</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!isAdmin}
                    checked={allowPharm}
                    onChange={(e) => setAllowPharm(e.target.checked)}
                    className="rounded border-slate-300 text-teal-600"
                  />
                  <span>Pharmacist can submit pharmacy/supply expenses</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!isAdmin}
                    checked={allowDoc}
                    onChange={(e) => setAllowDoc(e.target.checked)}
                    className="rounded border-slate-300 text-teal-600"
                  />
                  <span>Doctor can submit clinical equipment/supplies</span>
                </label>
              </div>

              {isAdmin && (
                <button
                  type="submit"
                  disabled={isSavingPolicy}
                  className="w-full py-2 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50 text-white font-semibold rounded-lg cursor-pointer"
                >
                  {isSavingPolicy ? 'Saving Policy...' : 'Save Approval Policy'}
                </button>
              )}
            </form>
          </div>
        </div>
      )}

      {/* TAB 3: RESTRICTED STAFF SALARY & PAYROLL */}
      {activeTab === 'payroll' && <PayrollTab />}

      {/* Create / Edit Draft Expense Modal */}
      <ExpenseFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingDraft(null);
        }}
        editingDraft={editingDraft}
        onSave={handleSaveExpenseForm}
      />

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Reject Expense · {rejectTarget.expenseId}
              </h3>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleRejectConfirm} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Mandatory Rejection Reason *</label>
                <textarea
                  rows={3}
                  required
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Specify why this expense is rejected (e.g., missing GST voucher, duplicate claim)..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRejectTarget(null)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-semibold rounded-lg"
                >
                  Confirm Rejection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

