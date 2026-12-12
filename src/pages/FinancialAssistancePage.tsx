/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import {
  AssistanceApplicationStatus,
  AssistanceCategory,
  AssistanceChecklistItem,
  AssistanceDocumentRef,
  AssistanceProgramStatus,
  FinancialAssistanceApplicationRecord,
  FinancialAssistanceProgramRecord,
  PaymentMode,
  PaymentSupportRecord,
  PaymentSupportStatus,
  PaymentSupportType,
} from '../types/clinic';
import {
  calculateInvoiceSubsidyAdjustment,
  formatPaise,
  getInvoiceFinancialBreakdownPaise,
  isProgramApplicableForPatient,
  toPaise,
} from '../lib/financialAssistance';
import { resolveRecordBranchId } from '../lib/branchIsolation';
import { triggerCsvDownload } from '../lib/reportExporter';
import {
  AlertCircle,
  AlertTriangle,
  BadgeIndianRupee,
  Bell,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  FileText,
  History,
  Info,
  Layers,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';

type AssistanceTab = 'overview' | 'programmes' | 'applications' | 'paymentSupport' | 'reports';

const ASSISTANCE_CATEGORIES: AssistanceCategory[] = [
  'Low Income Subsidy',
  'Senior Citizen Care',
  'Emergency Relief',
  'Chronic Disease Support',
  'Maternal & Child Assistance',
  'BPL / Ayushman Co-pay Relief',
  'Staff & Community Hardship',
  'Disaster & Epidemic Relief',
  'Custom Clinic Relief',
];

const PAYMENT_SUPPORT_TYPES: PaymentSupportType[] = [
  'Partial Payment Plan',
  'Payment Deferral',
  'Due Date Extension',
];

function appStatusBadgeClass(status: AssistanceApplicationStatus): string {
  switch (status) {
    case 'Approved':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
    case 'Partially Approved':
      return 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800';
    case 'Submitted':
    case 'Under Review':
      return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800';
    case 'More Information Required':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
    case 'Rejected':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800';
    case 'Draft':
    case 'Withdrawn':
    case 'Closed':
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

function planStatusBadgeClass(status: PaymentSupportStatus): string {
  switch (status) {
    case 'Active':
      return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800';
    case 'Completed':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
    case 'Requested':
    case 'Under Review':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
    case 'Rejected':
    case 'Defaulted':
    case 'Cancelled':
    default:
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800';
  }
}

export const FinancialAssistancePage: React.FC = () => {
  const { currentUser } = useAuth();
  const { t } = useLanguage();
  const {
    patients,
    invoices,
    branches,
    staff,
    activeBranchId,
    canPerform,
    getClinicToday,
    formatDate,
    formatDateTime,
    financialAssistancePrograms,
    financialAssistanceApplications,
    paymentSupportRecords,
    financialAssistanceAudits,
    createFinancialAssistanceProgram,
    updateFinancialAssistanceProgram,
    setFinancialAssistanceProgramStatus,
    submitFinancialAssistanceApplication,
    submitFinancialAssistanceDraft,
    withdrawFinancialAssistanceApplication,
    closeFinancialAssistanceApplication,
    assignApplicationReviewer,
    requestMoreApplicationInfo,
    submitAdditionalApplicationInfo,
    recordApplicationDecision,
    reviseApplicationDecision,
    applyAssistanceSubsidyToInvoice,
    createPaymentSupportPlan,
    approvePaymentSupportPlan,
    rejectPaymentSupportPlan,
    recordInstallmentPayment,
    sendPaymentSupportReminder,
    getFinancialAssistanceAnalytics,
    exportFinancialAssistanceCsv,
    exportPaymentSupportCsv,
  } = useData();

  const faText = t.financialAssistance;
  const todayIso = getClinicToday();
  const currentUid = currentUser?.uid || currentUser?.id || '';
  const canManagePrograms = canPerform('financialAssistance', 'manage');
  const canCreate = canPerform('financialAssistance', 'create');
  const canEdit = canPerform('financialAssistance', 'edit');
  const canApprove = canPerform('financialAssistance', 'approve');
  const canCancel = canPerform('financialAssistance', 'cancel');
  const canExport = canPerform('financialAssistance', 'export');

  const [activeTab, setActiveTab] = useState<AssistanceTab>('overview');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Filters
  const [programSearch, setProgramSearch] = useState('');
  const [programStatusFilter, setProgramStatusFilter] = useState<AssistanceProgramStatus | 'all'>('all');
  const [appSearch, setAppSearch] = useState('');
  const [appStatusFilter, setAppStatusFilter] = useState<AssistanceApplicationStatus | 'all'>('all');
  const [planSearch, setPlanSearch] = useState('');
  const [planStatusFilter, setPlanStatusFilter] = useState<PaymentSupportStatus | 'all'>('all');

  // Programme modal state
  const [progModalMode, setProgModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingProgram, setEditingProgram] = useState<FinancialAssistanceProgramRecord | null>(null);
  const [progHistoryTarget, setProgHistoryTarget] = useState<FinancialAssistanceProgramRecord | null>(null);
  const [progName, setProgName] = useState('');
  const [progDesc, setProgDesc] = useState('');
  const [progCategory, setProgCategory] = useState<AssistanceCategory>('Senior Citizen Care');
  const [progType, setProgType] = useState<'Fixed' | 'Percentage' | 'Hybrid'>('Hybrid');
  const [progMaxRupees, setProgMaxRupees] = useState('5000');
  const [progMaxPct, setProgMaxPct] = useState('50');
  const [progThresholdRupees, setProgThresholdRupees] = useState('10000');
  const [progBudgetRupees, setProgBudgetRupees] = useState('250000');
  const [progStartDate, setProgStartDate] = useState(todayIso);
  const [progEndDate, setProgEndDate] = useState('');
  const [progBranches, setProgBranches] = useState<string[]>(['all']);
  const [progCriteriaText, setProgCriteriaText] = useState('Verified financial hardship\nActive clinic care plan');
  const [progDocsText, setProgDocsText] = useState('Identity Proof\nIncome or Hardship Declaration');
  const [progChangeSummary, setProgChangeSummary] = useState('');

  // New Application modal state
  const [isNewAppOpen, setIsNewAppOpen] = useState(false);
  const [appPatientId, setAppPatientId] = useState('');
  const [appProgramId, setAppProgramId] = useState('');
  const [appBranchId, setAppBranchId] = useState(
    activeBranchId && activeBranchId !== 'all' ? activeBranchId : resolveRecordBranchId(currentUser?.branchId)
  );
  const [appRequestedRupees, setAppRequestedRupees] = useState('2500');
  const [appRequestedPct, setAppRequestedPct] = useState('');
  const [appReason, setAppReason] = useState('');
  const [appDocType, setAppDocType] = useState('Income Certificate / ID Proof');
  const [appDocTitle, setAppDocTitle] = useState('');
  const [appAsDraft, setAppAsDraft] = useState(false);

  // Application Inspect / Action Modals
  const [inspectApp, setInspectApp] = useState<FinancialAssistanceApplicationRecord | null>(null);
  const [assignModalApp, setAssignModalApp] = useState<FinancialAssistanceApplicationRecord | null>(null);
  const [assignReviewerUid, setAssignReviewerUid] = useState('');
  const [infoModalApp, setInfoModalApp] = useState<FinancialAssistanceApplicationRecord | null>(null);
  const [infoModalMode, setInfoModalMode] = useState<'request' | 'submit'>('request');
  const [infoNotes, setInfoNotes] = useState('');
  const [infoDocTitle, setInfoDocTitle] = useState('');
  const [decisionModalApp, setDecisionModalApp] = useState<FinancialAssistanceApplicationRecord | null>(null);
  const [decisionMode, setDecisionMode] = useState<'initial' | 'revise'>('initial');
  const [decisionChoice, setDecisionChoice] = useState<'Approved' | 'Partially Approved' | 'Rejected'>('Approved');
  const [decisionAmountRupees, setDecisionAmountRupees] = useState('');
  const [decisionPct, setDecisionPct] = useState('');
  const [decisionReason, setDecisionReason] = useState('');
  const [decisionCorrectionReason, setDecisionCorrectionReason] = useState('');
  const [decisionConditions, setDecisionConditions] = useState('');
  const [decisionValidUntil, setDecisionValidUntil] = useState('');
  const [decisionNotes, setDecisionNotes] = useState('');
  const [decisionChecklist, setDecisionChecklist] = useState<AssistanceChecklistItem[]>([]);

  // Apply Subsidy to Invoice Modal
  const [subsidyModalApp, setSubsidyModalApp] = useState<FinancialAssistanceApplicationRecord | null>(null);
  const [subsidyInvoiceId, setSubsidyInvoiceId] = useState('');
  const [subsidyAmountRupees, setSubsidyAmountRupees] = useState('');
  const [subsidySelectedItems, setSubsidySelectedItems] = useState<number[]>([]);

  // Payment Support Modals
  const [isNewPlanOpen, setIsNewPlanOpen] = useState(false);
  const [planInvoiceId, setPlanInvoiceId] = useState('');
  const [planSupportType, setPlanSupportType] = useState<PaymentSupportType>('Partial Payment Plan');
  const [planDownPaymentRupees, setPlanDownPaymentRupees] = useState('0');
  const [planInstallmentsCount, setPlanInstallmentsCount] = useState('3');
  const [planFrequency, setPlanFrequency] = useState<'Weekly' | 'Bi-weekly' | 'Monthly'>('Monthly');
  const [planOriginalDueDate, setPlanOriginalDueDate] = useState(todayIso);
  const [planExtendedDueDate, setPlanExtendedDueDate] = useState('');
  const [planReason, setPlanReason] = useState('');

  const [rejectPlanTarget, setRejectPlanTarget] = useState<PaymentSupportRecord | null>(null);
  const [rejectPlanReason, setRejectPlanReason] = useState('');
  const [installmentModal, setInstallmentModal] = useState<{
    plan: PaymentSupportRecord;
    installmentNumber: number;
    amountPaise: number;
  } | null>(null);
  const [installmentMode, setInstallmentMode] = useState<Exclude<PaymentMode, 'Pending'>>('Cash');
  const [installmentReceipt, setInstallmentReceipt] = useState('');

  const [closeWithdrawModal, setCloseWithdrawModal] = useState<{
    app: FinancialAssistanceApplicationRecord;
    mode: 'withdraw' | 'close';
  } | null>(null);
  const [closeWithdrawReason, setCloseWithdrawReason] = useState('');

  const analytics = useMemo(() => getFinancialAssistanceAnalytics(), [getFinancialAssistanceAnalytics]);

  const branchNameMap = useMemo(() => {
    const map: Record<string, string> = { all: 'All Clinic Branches' };
    branches.forEach((b) => {
      map[b.id] = b.name;
    });
    return map;
  }, [branches]);

  const eligibleApprovers = useMemo(
    () =>
      staff.filter(
        (s) =>
          (s.role === 'Admin' || s.role === 'Accountant') &&
          s.employmentStatus === 'Active'
      ),
    [staff]
  );

  const filteredPrograms = useMemo(() => {
    const q = programSearch.trim().toLowerCase();
    return financialAssistancePrograms.filter((p) => {
      if (programStatusFilter !== 'all' && p.status !== programStatusFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [financialAssistancePrograms, programSearch, programStatusFilter]);

  const filteredApplications = useMemo(() => {
    const q = appSearch.trim().toLowerCase();
    return financialAssistanceApplications.filter((a) => {
      if (appStatusFilter !== 'all' && a.status !== appStatusFilter) return false;
      if (!q) return true;
      return (
        a.applicationNumber.toLowerCase().includes(q) ||
        a.patientName.toLowerCase().includes(q) ||
        a.patientCode.toLowerCase().includes(q) ||
        a.programName.toLowerCase().includes(q)
      );
    });
  }, [financialAssistanceApplications, appSearch, appStatusFilter]);

  const filteredPaymentPlans = useMemo(() => {
    const q = planSearch.trim().toLowerCase();
    return paymentSupportRecords.filter((p) => {
      if (planStatusFilter !== 'all' && p.status !== planStatusFilter) return false;
      if (!q) return true;
      return (
        p.supportCode.toLowerCase().includes(q) ||
        p.patientName.toLowerCase().includes(q) ||
        p.invoiceNumber.toLowerCase().includes(q)
      );
    });
  }, [paymentSupportRecords, planSearch, planStatusFilter]);

  const unpaidOrPartialInvoices = useMemo(
    () =>
      invoices.filter(
        (inv) =>
          inv.status !== 'Cancelled' &&
          inv.paymentStatus !== 'Cancelled' &&
          inv.paymentStatus !== 'Paid'
      ),
    [invoices]
  );

  const subsidyEligibleInvoices = useMemo(() => {
    if (!subsidyModalApp) return [];
    return unpaidOrPartialInvoices.filter(
      (inv) =>
        inv.patientId === subsidyModalApp.patientId &&
        !inv.financialAssistanceApplicationId &&
        !subsidyModalApp.appliedInvoiceIds.includes(inv.id) &&
        (subsidyModalApp.branchId === 'all' ||
          resolveRecordBranchId(inv.branchId) === resolveRecordBranchId(subsidyModalApp.branchId))
    );
  }, [subsidyModalApp, unpaidOrPartialInvoices]);

  const selectedSubsidyInvoice = useMemo(
    () => subsidyEligibleInvoices.find((i) => i.id === subsidyInvoiceId) || null,
    [subsidyEligibleInvoices, subsidyInvoiceId]
  );

  const subsidyPreview = useMemo(() => {
    if (!subsidyModalApp || !selectedSubsidyInvoice) return null;
    const requestedPaise = subsidyAmountRupees.trim() ? toPaise(subsidyAmountRupees) : undefined;
    return calculateInvoiceSubsidyAdjustment(
      selectedSubsidyInvoice,
      subsidyModalApp,
      requestedPaise,
      subsidySelectedItems.length > 0 ? subsidySelectedItems : undefined,
      todayIso
    );
  }, [subsidyModalApp, selectedSubsidyInvoice, subsidyAmountRupees, subsidySelectedItems, todayIso]);

  const showOk = (text: string) => setNotice({ type: 'ok', text });
  const showErr = (err: unknown) =>
    setNotice({ type: 'err', text: err instanceof Error ? err.message : String(err) });

  const openCreateProgram = () => {
    setProgModalMode('create');
    setEditingProgram(null);
    setProgName('');
    setProgDesc('');
    setProgCategory('Senior Citizen Care');
    setProgType('Hybrid');
    setProgMaxRupees('5000');
    setProgMaxPct('50');
    setProgThresholdRupees('10000');
    setProgBudgetRupees('250000');
    setProgStartDate(todayIso);
    setProgEndDate('');
    setProgBranches(['all']);
    setProgCriteriaText('Verified financial hardship\nActive clinic care plan');
    setProgDocsText('Identity Proof\nIncome or Hardship Declaration');
    setProgChangeSummary('');
  };

  const openEditProgram = (p: FinancialAssistanceProgramRecord) => {
    setProgModalMode('edit');
    setEditingProgram(p);
    setProgName(p.name);
    setProgDesc(p.description);
    setProgCategory(p.category);
    setProgType(p.assistanceType);
    setProgMaxRupees(String(p.maxAssistanceLimitPaise / 100));
    setProgMaxPct(p.maxPercentage !== undefined ? String(p.maxPercentage) : '');
    setProgThresholdRupees(String(p.secondLevelApprovalThresholdPaise / 100));
    setProgBudgetRupees(String(p.totalBudgetPaise / 100));
    setProgStartDate(p.effectiveStartDate);
    setProgEndDate(p.effectiveEndDate || '');
    setProgBranches(p.applicableBranchIds);
    setProgCriteriaText(p.eligibilityCriteria.join('\n'));
    setProgDocsText(p.requiredDocumentTypes.join('\n'));
    setProgChangeSummary('');
  };

  const handleSaveProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        name: progName.trim(),
        description: progDesc.trim(),
        category: progCategory,
        effectiveStartDate: progStartDate,
        effectiveEndDate: progEndDate.trim() || undefined,
        applicableBranchIds: progBranches.length > 0 ? progBranches : ['all'],
        assistanceType: progType,
        maxAssistanceLimitPaise: toPaise(progMaxRupees),
        maxPercentage:
          progType === 'Percentage' || progType === 'Hybrid'
            ? Number(progMaxPct) || undefined
            : undefined,
        secondLevelApprovalThresholdPaise: toPaise(progThresholdRupees),
        totalBudgetPaise: toPaise(progBudgetRupees),
        eligibilityCriteria: progCriteriaText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        requiredDocumentTypes: progDocsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
      };
      if (progModalMode === 'create') {
        await createFinancialAssistanceProgram(payload);
        showOk(`Programme "${payload.name}" created.`);
      } else if (progModalMode === 'edit' && editingProgram) {
        await updateFinancialAssistanceProgram(
          editingProgram.id,
          payload,
          progChangeSummary.trim() || 'Policy revision'
        );
        showOk(`Programme "${payload.name}" updated.`);
      }
      setProgModalMode(null);
    } catch (err) {
      showErr(err);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitNewApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const pat = patients.find((p) => p.id === appPatientId);
      if (!pat) throw new Error('Please select a registered patient.');
      const docs: AssistanceDocumentRef[] = appDocTitle.trim()
        ? [
            {
              id: `doc-${Date.now()}`,
              docType: appDocType.trim() || 'Supporting Document',
              title: appDocTitle.trim(),
              verified: false,
            },
          ]
        : [];
      const created = await submitFinancialAssistanceApplication({
        patientId: pat.id,
        patientUid: pat.portalUid,
        patientCode: pat.patientId,
        patientName: pat.name,
        patientPhone: pat.phone,
        branchId: appBranchId,
        programId: appProgramId,
        requestedAmountPaise: toPaise(appRequestedRupees),
        requestedPercentage: appRequestedPct ? Number(appRequestedPct) : undefined,
        requestedReason: appReason,
        documents: docs,
        isDraft: appAsDraft,
      });
      setIsNewAppOpen(false);
      showOk(
        `${created.applicationNumber} ${created.status === 'Draft' ? 'saved as Draft' : 'submitted for review'}.`
      );
    } catch (err) {
      showErr(err);
    } finally {
      setBusy(false);
    }
  };

  const openDecisionModal = (
    app: FinancialAssistanceApplicationRecord,
    mode: 'initial' | 'revise'
  ) => {
    setDecisionModalApp(app);
    setDecisionMode(mode);
    setDecisionChoice(
      app.decision?.decision === 'Partially Approved'
        ? 'Partially Approved'
        : app.decision?.decision === 'Rejected'
        ? 'Rejected'
        : 'Approved'
    );
    const defaultRupees =
      app.decision?.approvedAmountPaise && app.decision.approvedAmountPaise > 0
        ? String(app.decision.approvedAmountPaise / 100)
        : String(app.requestedAmountPaise / 100);
    setDecisionAmountRupees(defaultRupees);
    setDecisionPct(
      app.decision?.approvedPercentage !== undefined
        ? String(app.decision.approvedPercentage)
        : app.requestedPercentage !== undefined
        ? String(app.requestedPercentage)
        : ''
    );
    setDecisionReason(app.rejectionReason || app.partialApprovalReason || '');
    setDecisionCorrectionReason('');
    setDecisionConditions(app.decision?.specialConditions || '');
    setDecisionValidUntil(app.decision?.validUntil || '');
    setDecisionNotes('');
    setDecisionChecklist(app.eligibilityChecklist.map((c) => ({ ...c })));
  };

  const handleSaveDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionModalApp) return;
    setBusy(true);
    try {
      const payload = {
        decision: decisionChoice,
        approvedAmountPaise:
          decisionChoice === 'Rejected' ? 0 : toPaise(decisionAmountRupees || '0'),
        approvedPercentage: decisionPct.trim() ? Number(decisionPct) : undefined,
        reason: decisionReason.trim() || undefined,
        specialConditions: decisionConditions.trim() || undefined,
        validUntil: decisionValidUntil.trim() || undefined,
        checklistUpdates: decisionChecklist,
        reviewerNotes: decisionNotes.trim() || undefined,
      };
      if (decisionMode === 'revise') {
        const res = await reviseApplicationDecision(decisionModalApp.id, {
          ...payload,
          correctionReason: decisionCorrectionReason.trim(),
        });
        showOk(`Decision revised on ${res.applicationNumber} (${res.status}).`);
      } else {
        const res = await recordApplicationDecision(decisionModalApp.id, payload);
        showOk(
          res.status === 'Under Review'
            ? `First-level approval recorded for ${res.applicationNumber}. Second-level sign-off required.`
            : `Decision (${res.status}) finalized for ${res.applicationNumber}.`
        );
      }
      setDecisionModalApp(null);
    } catch (err) {
      showErr(err);
    } finally {
      setBusy(false);
    }
  };

  const handleApplySubsidy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subsidyModalApp || !selectedSubsidyInvoice) return;
    setBusy(true);
    try {
      const customPaise = subsidyAmountRupees.trim() ? toPaise(subsidyAmountRupees) : undefined;
      const res = await applyAssistanceSubsidyToInvoice(
        selectedSubsidyInvoice.id,
        subsidyModalApp.id,
        customPaise,
        subsidySelectedItems.length > 0 ? subsidySelectedItems : undefined
      );
      setSubsidyModalApp(null);
      showOk(
        `Subsidy applied to #${selectedSubsidyInvoice.invoiceNumber}. Net payable: ${formatPaise(res.netPayablePaise)}.`
      );
    } catch (err) {
      showErr(err);
    } finally {
      setBusy(false);
    }
  };

  const handleCreatePaymentPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const inv = unpaidOrPartialInvoices.find((i) => i.id === planInvoiceId);
      if (!inv) throw new Error('Please select an eligible unpaid or partially paid invoice.');
      const pat = patients.find((p) => p.id === inv.patientId);
      const breakdown = getInvoiceFinancialBreakdownPaise(inv);
      const created = await createPaymentSupportPlan({
        patientId: inv.patientId,
        patientUid: pat?.portalUid,
        patientCode: pat?.patientId || inv.patientId,
        patientName: inv.patientName,
        branchId: resolveRecordBranchId(inv.branchId),
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        supportType: planSupportType,
        reason: planReason.trim(),
        originalInvoiceAmountPaise: breakdown.grossTotalPaise,
        subsidizedPayablePaise: breakdown.balanceDuePaise,
        downPaymentPaise: toPaise(planDownPaymentRupees || '0'),
        originalDueDate: planOriginalDueDate || undefined,
        extendedDueDate: planExtendedDueDate || undefined,
        numberOfInstallments:
          planSupportType === 'Partial Payment Plan' ? Number(planInstallmentsCount) || 3 : undefined,
        frequency: planSupportType === 'Partial Payment Plan' ? planFrequency : undefined,
      });
      setIsNewPlanOpen(false);
      showOk(`Payment support request ${created.supportCode} created (${created.status}).`);
    } catch (err) {
      showErr(err);
    } finally {
      setBusy(false);
    }
  };

  const handleExportAppsCsv = async () => {
    try {
      const csv = await exportFinancialAssistanceCsv();
      triggerCsvDownload(`smartcare_financial_assistance_${todayIso}.csv`, csv);
      showOk('Zero-PII financial assistance CSV downloaded.');
    } catch (err) {
      showErr(err);
    }
  };

  const handleExportPlansCsv = async () => {
    try {
      const csv = await exportPaymentSupportCsv();
      triggerCsvDownload(`smartcare_payment_support_${todayIso}.csv`, csv);
      showOk('Zero-PII payment support CSV downloaded.');
    } catch (err) {
      showErr(err);
    }
  };

  const selectedProgramForNewApp = useMemo(
    () => financialAssistancePrograms.find((p) => p.id === appProgramId) || null,
    [financialAssistancePrograms, appProgramId]
  );

  const programAvailabilityHint = useMemo(() => {
    if (!selectedProgramForNewApp) return null;
    return isProgramApplicableForPatient(selectedProgramForNewApp, appBranchId, todayIso);
  }, [selectedProgramForNewApp, appBranchId, todayIso]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-teal-600/10 text-teal-700 dark:text-teal-400 flex items-center justify-center">
              <BadgeIndianRupee className="w-5 h-5" />
            </div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
              {faText.title}
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-3xl">
            {faText.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canManagePrograms && (
            <button
              type="button"
              onClick={openCreateProgram}
              className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{faText.newProgrammeBtn}</span>
            </button>
          )}
          {canCreate && (
            <>
              <button
                type="button"
                onClick={() => {
                  setAppPatientId(patients[0]?.id || '');
                  setAppProgramId(
                    financialAssistancePrograms.find((p) => p.status === 'Active')?.id || ''
                  );
                  setAppBranchId(
                    activeBranchId && activeBranchId !== 'all'
                      ? activeBranchId
                      : resolveRecordBranchId(currentUser?.branchId)
                  );
                  setAppReason('');
                  setAppDocTitle('');
                  setAppAsDraft(false);
                  setIsNewAppOpen(true);
                }}
                className="px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{faText.newApplicationBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlanInvoiceId(unpaidOrPartialInvoices[0]?.id || '');
                  setPlanSupportType('Partial Payment Plan');
                  setPlanDownPaymentRupees('0');
                  setPlanInstallmentsCount('3');
                  setPlanFrequency('Monthly');
                  setPlanOriginalDueDate(todayIso);
                  setPlanExtendedDueDate('');
                  setPlanReason('');
                  setIsNewPlanOpen(true);
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <CalendarClock className="w-3.5 h-3.5 text-teal-600" />
                <span>{faText.newPaymentSupportBtn}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Human Governance & Separation of Duties Banner */}
      <div className="p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
        <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <span>{faText.disclaimerBanner}</span>
      </div>

      {notice && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1.5 rounded-xl">
        {(
          [
            { id: 'overview', label: faText.overviewTab, icon: Layers },
            { id: 'programmes', label: faText.programmesTab, icon: SlidersHorizontal },
            { id: 'applications', label: faText.applicationsTab, icon: FileCheck2 },
            { id: 'paymentSupport', label: faText.paymentSupportTab, icon: Receipt },
            { id: 'reports', label: faText.reportsTab, icon: History },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                active
                  ? 'bg-slate-900 dark:bg-teal-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & ANALYTICS */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {faText.activeProgrammes}
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {analytics.activeProgramsCount} / {analytics.totalProgramsCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {analytics.expiringProgramsCount} {faText.expiringSoon.toLowerCase()}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {faText.pendingReviews}
              </div>
              <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
                {analytics.pendingReviewCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                {analytics.approvedApplicationsCount} approved · {analytics.rejectedApplicationsCount} rejected
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {faText.approvedUtilized}
              </div>
              <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
                {formatPaise(analytics.totalApprovedAssistancePaise)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                Utilized: {formatPaise(analytics.totalUtilizedSubsidyPaise)} · Budget: {formatPaise(analytics.totalAllocatedBudgetPaise)}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {faText.activePaymentPlans}
              </div>
              <div className="text-2xl font-bold text-blue-700 dark:text-blue-400 mt-1 tabular-nums">
                {analytics.totalActivePaymentPlansCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                Outstanding Balance: {formatPaise(analytics.totalPaymentPlanOutstandingPaise)}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {faText.overdueInstallments}
              </div>
              <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
                {analytics.overdueInstallmentsCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Installments / deferrals past scheduled due date
              </div>
            </div>
          </div>

          {/* Branch Breakdown & Category Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-teal-600" />
                  Branch-Wise Assistance Summary
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2.5 px-3">Branch</th>
                      <th className="py-2.5 px-3 text-right tabular-nums">Apps</th>
                      <th className="py-2.5 px-3 text-right tabular-nums">Approved</th>
                      <th className="py-2.5 px-3 text-right tabular-nums">Utilized</th>
                      <th className="py-2.5 px-3 text-right tabular-nums">Active Plans</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {analytics.branchBreakdown.map((b) => (
                      <tr key={b.branchId}>
                        <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">
                          {branchNameMap[b.branchId] || b.branchId}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{b.applicationsCount}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatPaise(b.approvedAmountPaise)}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                          {formatPaise(b.utilizedAmountPaise)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{b.activePaymentPlansCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Category & Monthly Assistance Breakdown
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2.5 px-3">Category / Month</th>
                      <th className="py-2.5 px-3 text-right tabular-nums">Applications</th>
                      <th className="py-2.5 px-3 text-right tabular-nums">Approved</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {analytics.categoryBreakdown.map((c) => (
                      <tr key={c.category}>
                        <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">{c.category}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{c.applicationsCount}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatPaise(c.approvedAmountPaise)}</td>
                      </tr>
                    ))}
                    {analytics.monthlyTrends.map((m) => (
                      <tr key={`m-${m.month}`} className="bg-slate-50/50 dark:bg-slate-800/20">
                        <td className="py-2 px-3 font-mono text-slate-600 dark:text-slate-300">Month: {m.month}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">{m.applicationsCount}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {formatPaise(m.approvedAmountPaise)} (Used {formatPaise(m.utilizedAmountPaise)})
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ASSISTANCE PROGRAMMES */}
      {activeTab === 'programmes' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-52">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={programSearch}
                onChange={(e) => setProgramSearch(e.target.value)}
                placeholder="Search programme name, code, or category..."
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <select
              value={programStatusFilter}
              onChange={(e) => setProgramStatusFilter(e.target.value as AssistanceProgramStatus | 'all')}
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="all">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Suspended">Suspended</option>
              <option value="Closed">Closed</option>
              <option value="Draft">Draft</option>
            </select>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredPrograms.map((prog) => {
              const budgetPct =
                prog.totalBudgetPaise > 0
                  ? Math.min(100, Math.round((prog.totalUtilizedPaise / prog.totalBudgetPaise) * 100))
                  : 0;
              return (
                <div
                  key={prog.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500">
                        <span>{prog.code}</span>
                        <span>· v{prog.version}</span>
                        <span>· {prog.category}</span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                        {prog.name}
                      </h3>
                    </div>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${
                        prog.status === 'Active'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                          : 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {prog.status}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-400">{prog.description}</p>

                  <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-lg">
                    <div>
                      <span className="text-slate-500 block">Max Cap / Type</span>
                      <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                        {formatPaise(prog.maxAssistanceLimitPaise)}
                        {prog.maxPercentage ? ` (${prog.maxPercentage}%)` : ''} · {prog.assistanceType}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">2nd-Level Approval &gt;</span>
                      <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                        {formatPaise(prog.secondLevelApprovalThresholdPaise)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Effective Window</span>
                      <span className="font-mono text-slate-700 dark:text-slate-300">
                        {prog.effectiveStartDate} → {prog.effectiveEndDate || 'Ongoing'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Branches</span>
                      <span className="text-slate-700 dark:text-slate-300">
                        {prog.applicableBranchIds.map((id) => branchNameMap[id] || id).join(', ')}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-slate-500 mb-1 tabular-nums">
                      <span>Utilized: {formatPaise(prog.totalUtilizedPaise)}</span>
                      <span>Budget: {formatPaise(prog.totalBudgetPaise)} ({budgetPct}%)</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-teal-600 rounded-full"
                        style={{ width: `${budgetPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setProgHistoryTarget(prog)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
                    >
                      <History className="w-3 h-3" />
                      {faText.policyHistoryBtn} ({prog.policyHistory.length})
                    </button>
                    {canManagePrograms && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditProgram(prog)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          Edit Policy
                        </button>
                        {prog.status === 'Active' ? (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await setFinancialAssistanceProgramStatus(prog.id, 'Suspended');
                                showOk(`Programme ${prog.code} suspended.`);
                              } catch (e) {
                                showErr(e);
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg border border-amber-200 text-amber-700 dark:border-amber-800 dark:text-amber-300 text-[11px] font-semibold cursor-pointer"
                          >
                            Suspend
                          </button>
                        ) : prog.status !== 'Closed' ? (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await setFinancialAssistanceProgramStatus(prog.id, 'Active');
                                showOk(`Programme ${prog.code} activated.`);
                              } catch (e) {
                                showErr(e);
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg border border-emerald-200 text-emerald-700 dark:border-emerald-800 dark:text-emerald-300 text-[11px] font-semibold cursor-pointer"
                          >
                            Activate
                          </button>
                        ) : null}
                        {prog.status !== 'Closed' && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await setFinancialAssistanceProgramStatus(prog.id, 'Closed');
                                showOk(`Programme ${prog.code} closed.`);
                              } catch (e) {
                                showErr(e);
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-700 dark:border-rose-800 dark:text-rose-300 text-[11px] font-semibold cursor-pointer"
                          >
                            Close
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: APPLICATIONS & REVIEWS */}
      {activeTab === 'applications' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-52">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={appSearch}
                onChange={(e) => setAppSearch(e.target.value)}
                placeholder="Search application #, patient name/ID, or programme..."
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <select
              value={appStatusFilter}
              onChange={(e) => setAppStatusFilter(e.target.value as AssistanceApplicationStatus | 'all')}
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="all">All Statuses</option>
              <option value="Draft">Draft</option>
              <option value="Submitted">Submitted</option>
              <option value="Under Review">Under Review</option>
              <option value="More Information Required">More Information Required</option>
              <option value="Approved">Approved</option>
              <option value="Partially Approved">Partially Approved</option>
              <option value="Rejected">Rejected</option>
              <option value="Withdrawn">Withdrawn</option>
              <option value="Closed">Closed</option>
            </select>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-3 px-3">Application</th>
                    <th className="py-3 px-3">Patient &amp; Branch</th>
                    <th className="py-3 px-3">Programme</th>
                    <th className="py-3 px-3 text-right">Amounts</th>
                    <th className="py-3 px-3">Status &amp; Controls</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredApplications.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        {faText.noRecordsFound}
                      </td>
                    </tr>
                  ) : (
                    filteredApplications.map((app) => {
                      const isSelfSubmitter = app.submittedByUid === currentUid;
                      const awaitingSecond =
                        app.requiresSecondApproval &&
                        app.status === 'Under Review' &&
                        Boolean(app.decision?.firstApproverUid) &&
                        !app.decision?.secondApproverUid;
                      const isSameFirstApprover = app.decision?.firstApproverUid === currentUid;
                      const canApplyToInvoice =
                        canApprove &&
                        (app.status === 'Approved' || app.status === 'Partially Approved') &&
                        app.remainingApprovedAmountPaise > 0;

                      return (
                        <tr key={app.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                          <td className="py-3 px-3 align-top">
                            <div className="font-mono font-bold text-slate-900 dark:text-white">
                              {app.applicationNumber}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Submitted by {app.submittedByName}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {formatDate(app.submittedAt)} · Rev {app.revision}
                            </div>
                          </td>
                          <td className="py-3 px-3 align-top">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {app.patientName}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500">
                              {app.patientCode}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {branchNameMap[app.branchId] || app.branchId}
                            </div>
                          </td>
                          <td className="py-3 px-3 align-top">
                            <div className="font-medium text-slate-900 dark:text-white">
                              {app.programName}
                            </div>
                            <div className="text-[11px] text-slate-500">{app.category}</div>
                            {app.requiresSecondApproval && (
                              <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800">
                                <ShieldCheck className="w-3 h-3" />
                                {faText.dualApprovalBadge}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 align-top text-right font-mono tabular-nums">
                            <div className="text-slate-700 dark:text-slate-300">
                              Req: {formatPaise(app.requestedAmountPaise)}
                            </div>
                            <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                              Appr: {formatPaise(app.approvedAmountPaise)}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Rem: {formatPaise(app.remainingApprovedAmountPaise)} (Used {formatPaise(app.utilizedAmountPaise)})
                            </div>
                          </td>
                          <td className="py-3 px-3 align-top space-y-1">
                            <span
                              className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded border ${appStatusBadgeClass(app.status)}`}
                            >
                              {app.status}
                            </span>
                            {awaitingSecond && (
                              <div className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">
                                1st Approved by {app.decision?.firstApproverName} — awaiting 2nd approver
                              </div>
                            )}
                            {app.assignedReviewerName && (
                              <div className="text-[11px] text-slate-500">
                                Reviewer: {app.assignedReviewerName}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 align-top text-right">
                            <div className="flex flex-wrap justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setInspectApp(app)}
                                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer flex items-center gap-1"
                              >
                                <Eye className="w-3 h-3" />
                                Details
                              </button>

                              {app.status === 'Draft' && canCreate && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await submitFinancialAssistanceDraft(app.id);
                                      showOk(`${app.applicationNumber} submitted for review.`);
                                    } catch (e) {
                                      showErr(e);
                                    }
                                  }}
                                  className="px-2 py-1 rounded-lg bg-teal-600 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  {faText.submitDraftBtn}
                                </button>
                              )}

                              {canApprove &&
                                ['Submitted', 'Under Review', 'More Information Required'].includes(app.status) && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setAssignModalApp(app);
                                        setAssignReviewerUid(
                                          eligibleApprovers.find((s) => (s.uid || s.id) !== app.submittedByUid)?.uid ||
                                            eligibleApprovers.find((s) => (s.uid || s.id) !== app.submittedByUid)?.id ||
                                            ''
                                        );
                                      }}
                                      className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold cursor-pointer flex items-center gap-1"
                                    >
                                      <UserCheck className="w-3 h-3" />
                                      {faText.assignReviewerBtn}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setInfoModalApp(app);
                                        setInfoModalMode('request');
                                        setInfoNotes('');
                                        setInfoDocTitle('');
                                      }}
                                      className="px-2 py-1 rounded-lg border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-[11px] font-semibold cursor-pointer"
                                    >
                                      {faText.requestInfoBtn}
                                    </button>
                                  </>
                                )}

                              {canEdit &&
                                ['Draft', 'More Information Required', 'Under Review'].includes(app.status) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setInfoModalApp(app);
                                      setInfoModalMode('submit');
                                      setInfoNotes('');
                                      setInfoDocTitle('');
                                    }}
                                    className="px-2 py-1 rounded-lg border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-[11px] font-semibold cursor-pointer"
                                  >
                                    {faText.provideInfoBtn}
                                  </button>
                                )}

                              {canApprove &&
                                ['Submitted', 'Under Review', 'More Information Required'].includes(app.status) &&
                                !awaitingSecond && (
                                  <button
                                    type="button"
                                    disabled={isSelfSubmitter}
                                    title={isSelfSubmitter ? faText.separationNotice : undefined}
                                    onClick={() => openDecisionModal(app, 'initial')}
                                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 ${
                                      isSelfSubmitter
                                        ? 'bg-slate-200 text-slate-400 dark:bg-slate-800 cursor-not-allowed'
                                        : 'bg-slate-900 dark:bg-teal-600 text-white cursor-pointer'
                                    }`}
                                  >
                                    <ClipboardCheck className="w-3 h-3" />
                                    {faText.reviewDecideBtn}
                                  </button>
                                )}

                              {canApprove && awaitingSecond && (
                                <button
                                  type="button"
                                  disabled={isSelfSubmitter || isSameFirstApprover}
                                  title={
                                    isSelfSubmitter || isSameFirstApprover
                                      ? 'Must be signed off by a distinct second approver (not submitter or 1st approver).'
                                      : undefined
                                  }
                                  onClick={async () => {
                                    try {
                                      const res = await recordApplicationDecision(app.id, {
                                        decision:
                                          app.decision?.decision === 'Partially Approved'
                                            ? 'Partially Approved'
                                            : 'Approved',
                                        reviewerNotes: 'Second-level executive authorization completed.',
                                      });
                                      showOk(`2nd-level authorization completed for ${res.applicationNumber}.`);
                                    } catch (e) {
                                      showErr(e);
                                    }
                                  }}
                                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 ${
                                    isSelfSubmitter || isSameFirstApprover
                                      ? 'bg-slate-200 text-slate-400 dark:bg-slate-800 cursor-not-allowed'
                                      : 'bg-indigo-600 text-white cursor-pointer'
                                  }`}
                                >
                                  <ShieldCheck className="w-3 h-3" />
                                  {faText.secondSignOffBtn}
                                </button>
                              )}

                              {canApprove &&
                                ['Approved', 'Partially Approved', 'Rejected'].includes(app.status) && (
                                  <button
                                    type="button"
                                    disabled={isSelfSubmitter}
                                    onClick={() => openDecisionModal(app, 'revise')}
                                    className={`px-2 py-1 rounded-lg border text-[11px] font-semibold ${
                                      isSelfSubmitter
                                        ? 'border-slate-200 text-slate-400 cursor-not-allowed'
                                        : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer'
                                    }`}
                                  >
                                    {faText.reviseDecisionBtn}
                                  </button>
                                )}

                              {canApplyToInvoice && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSubsidyModalApp(app);
                                    const firstEligible = unpaidOrPartialInvoices.find(
                                      (inv) =>
                                        inv.patientId === app.patientId &&
                                        !inv.financialAssistanceApplicationId &&
                                        !app.appliedInvoiceIds.includes(inv.id)
                                    );
                                    setSubsidyInvoiceId(firstEligible?.id || '');
                                    setSubsidyAmountRupees('');
                                    setSubsidySelectedItems([]);
                                  }}
                                  className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer flex items-center gap-1"
                                >
                                  <BadgeIndianRupee className="w-3 h-3" />
                                  {faText.applySubsidyBtn}
                                </button>
                              )}

                              {canCancel &&
                                ['Draft', 'Submitted', 'Under Review', 'More Information Required'].includes(
                                  app.status
                                ) &&
                                app.utilizedAmountPaise === 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCloseWithdrawModal({ app, mode: 'withdraw' });
                                      setCloseWithdrawReason('');
                                    }}
                                    className="px-2 py-1 rounded-lg border border-rose-200 text-rose-700 dark:border-rose-800 dark:text-rose-300 text-[11px] font-semibold cursor-pointer"
                                  >
                                    {faText.withdrawBtn}
                                  </button>
                                )}
                              {canCancel && app.status !== 'Closed' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCloseWithdrawModal({ app, mode: 'close' });
                                    setCloseWithdrawReason('');
                                  }}
                                  className="px-2 py-1 rounded-lg border border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300 text-[11px] font-semibold cursor-pointer"
                                >
                                  {faText.closeBtn}
                                </button>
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
          </div>
        </div>
      )}

      {/* TAB 4: PAYMENT SUPPORT & PLANS */}
      {activeTab === 'paymentSupport' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-52">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={planSearch}
                onChange={(e) => setPlanSearch(e.target.value)}
                placeholder="Search support code, patient name, or invoice #..."
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <select
              value={planStatusFilter}
              onChange={(e) => setPlanStatusFilter(e.target.value as PaymentSupportStatus | 'all')}
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="all">All Statuses</option>
              <option value="Requested">Requested</option>
              <option value="Active">Active</option>
              <option value="Completed">Completed</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>

          <div className="space-y-4">
            {filteredPaymentPlans.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
                {faText.noRecordsFound}
              </div>
            ) : (
              filteredPaymentPlans.map((plan) => {
                const isSelfRequester = plan.requestedByUid === currentUid;
                return (
                  <div
                    key={plan.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {plan.supportCode}
                          </span>
                          <span className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${planStatusBadgeClass(plan.status)}`}>
                            {plan.status}
                          </span>
                          <span className="text-slate-500">· {plan.supportType}</span>
                        </div>
                        <div className="text-xs text-slate-700 dark:text-slate-300 mt-1">
                          Patient: <span className="font-semibold">{plan.patientName}</span> ({plan.patientCode}) · Invoice{' '}
                          <span className="font-mono font-semibold">#{plan.invoiceNumber}</span> · Branch: {branchNameMap[plan.branchId] || plan.branchId}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Requested by {plan.requestedByName} — {plan.reason}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {canApprove && (plan.status === 'Requested' || plan.status === 'Under Review') && (
                          <>
                            <button
                              type="button"
                              disabled={isSelfRequester}
                              title={isSelfRequester ? faText.separationNotice : undefined}
                              onClick={async () => {
                                try {
                                  await approvePaymentSupportPlan(plan.id);
                                  showOk(`Payment plan ${plan.supportCode} approved & activated.`);
                                } catch (e) {
                                  showErr(e);
                                }
                              }}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                                isSelfRequester
                                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                                  : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                              }`}
                            >
                              {faText.approvePlanBtn}
                            </button>
                            <button
                              type="button"
                              disabled={isSelfRequester}
                              onClick={() => {
                                setRejectPlanTarget(plan);
                                setRejectPlanReason('');
                              }}
                              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                                isSelfRequester
                                  ? 'border-slate-200 text-slate-400 cursor-not-allowed'
                                  : 'border-rose-200 text-rose-700 dark:border-rose-800 dark:text-rose-300 cursor-pointer'
                              }`}
                            >
                              {faText.rejectPlanBtn}
                            </button>
                          </>
                        )}

                        {canEdit && plan.status === 'Active' && plan.remainingBalancePaise > 0 && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await sendPaymentSupportReminder(plan.id);
                                showOk(`Payment reminder sent for ${plan.supportCode}.`);
                              } catch (e) {
                                showErr(e);
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                          >
                            <Bell className="w-3.5 h-3.5 text-amber-500" />
                            {faText.sendReminderBtn} ({plan.reminderSentCount || 0})
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-lg text-xs tabular-nums">
                      <div>
                        <span className="text-[11px] text-slate-500 block">Original Invoice</span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-white">
                          {formatPaise(plan.originalInvoiceAmountPaise)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 block">Payable Under Plan</span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-white">
                          {formatPaise(plan.subsidizedPayablePaise)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 block">Down Payment</span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-white">
                          {formatPaise(plan.downPaymentPaise)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 block">Remaining Plan Balance</span>
                        <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                          {formatPaise(plan.remainingBalancePaise)}
                        </span>
                      </div>
                    </div>

                    {plan.extendedDueDate && (
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        Due Date Extension: Original <span className="font-mono">{plan.originalDueDate || '—'}</span> → Extended{' '}
                        <span className="font-mono font-semibold">{plan.extendedDueDate}</span>
                      </div>
                    )}

                    {plan.installments.length > 0 && (
                      <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                              <th className="py-2 px-3">#</th>
                              <th className="py-2 px-3">Due Date</th>
                              <th className="py-2 px-3 text-right">Amount</th>
                              <th className="py-2 px-3">Status</th>
                              <th className="py-2 px-3">Receipt</th>
                              <th className="py-2 px-3 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {plan.installments.map((inst) => (
                              <tr key={inst.installmentNumber}>
                                <td className="py-2 px-3 font-mono">#{inst.installmentNumber}</td>
                                <td className="py-2 px-3 font-mono">{inst.dueDate}</td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums">
                                  {formatPaise(inst.amountPaise)}
                                </td>
                                <td className="py-2 px-3">
                                  <span
                                    className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${
                                      inst.status === 'Paid'
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300'
                                        : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300'
                                    }`}
                                  >
                                    {inst.status}
                                  </span>
                                </td>
                                <td className="py-2 px-3 font-mono text-[11px] text-slate-500">
                                  {inst.receiptNumber || '—'}
                                </td>
                                <td className="py-2 px-3 text-right">
                                  {plan.status === 'Active' &&
                                    inst.status !== 'Paid' &&
                                    (canEdit || canApprove) && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setInstallmentModal({
                                            plan,
                                            installmentNumber: inst.installmentNumber,
                                            amountPaise: inst.amountPaise,
                                          });
                                          setInstallmentMode('Cash');
                                          setInstallmentReceipt('');
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-[11px] font-semibold cursor-pointer"
                                      >
                                        {faText.recordInstallmentBtn}
                                      </button>
                                    )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 5: REPORTS & AUDIT LOG */}
      {activeTab === 'reports' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Privacy-Safe Financial Assistance Exports (Zero PII)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Exports omit patient names, phone numbers, and supporting identity document references.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {canExport && (
                <>
                  <button
                    type="button"
                    onClick={handleExportAppsCsv}
                    className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {faText.exportCsvBtn}
                  </button>
                  <button
                    type="button"
                    onClick={handleExportPlansCsv}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {faText.exportPaymentCsvBtn}
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Append-Only Financial Assistance Audit Trail
              </h3>
              <span className="text-[11px] text-slate-500">
                {financialAssistanceAudits.length} recorded entries
              </span>
            </div>
            {currentUser?.role !== 'Admin' && currentUser?.role !== 'Accountant' ? (
              <div className="p-6 text-xs text-slate-500 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-500" />
                Full financial assistance audit trail is restricted to Admin and Accountant roles.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2.5 px-3">Timestamp</th>
                      <th className="py-2.5 px-3">Action</th>
                      <th className="py-2.5 px-3">Actor</th>
                      <th className="py-2.5 px-3">Transition</th>
                      <th className="py-2.5 px-3">Details (Sanitized)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {financialAssistanceAudits.slice(0, 100).map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {formatDateTime(entry.timestamp)}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">
                          {entry.action}
                        </td>
                        <td className="py-2.5 px-3">
                          {entry.actorName} ({entry.actorRole})
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                          {entry.previousStatus ? `${entry.previousStatus} → ` : ''}
                          {entry.newStatus || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                          {entry.notes || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: CREATE / EDIT PROGRAMME */}
      {progModalMode && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveProgram}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl p-5 space-y-4 shadow-2xl my-6"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {progModalMode === 'create' ? faText.newProgrammeBtn : `Edit Programme (${editingProgram?.code})`}
              </h3>
              <button type="button" onClick={() => setProgModalMode(null)} className="text-slate-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Programme Name</label>
                <input
                  required
                  value={progName}
                  onChange={(e) => setProgName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Description</label>
                <textarea
                  required
                  rows={2}
                  value={progDesc}
                  onChange={(e) => setProgDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Category</label>
                <select
                  value={progCategory}
                  onChange={(e) => setProgCategory(e.target.value as AssistanceCategory)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {ASSISTANCE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Calculation Type</label>
                <select
                  value={progType}
                  onChange={(e) => setProgType(e.target.value as 'Fixed' | 'Percentage' | 'Hybrid')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="Fixed">Fixed Cap (INR)</option>
                  <option value="Percentage">Percentage (%)</option>
                  <option value="Hybrid">Hybrid (Min of % &amp; Cap)</option>
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Max Limit (₹)</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={progMaxRupees}
                  onChange={(e) => setProgMaxRupees(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              {(progType === 'Percentage' || progType === 'Hybrid') && (
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Max Percentage (%)</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    required
                    value={progMaxPct}
                    onChange={(e) => setProgMaxPct(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              )}
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">2nd Approval Threshold (₹)</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={progThresholdRupees}
                  onChange={(e) => setProgThresholdRupees(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Total Budget (₹)</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={progBudgetRupees}
                  onChange={(e) => setProgBudgetRupees(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Effective Start Date</label>
                <input
                  type="date"
                  required
                  value={progStartDate}
                  onChange={(e) => setProgStartDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Effective End Date (Optional)</label>
                <input
                  type="date"
                  value={progEndDate}
                  onChange={(e) => setProgEndDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Branch Availability</label>
                <select
                  value={progBranches[0] || 'all'}
                  onChange={(e) => setProgBranches([e.target.value])}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="all">All Clinic Branches</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Eligibility Criteria (one per line)</label>
                <textarea
                  rows={3}
                  value={progCriteriaText}
                  onChange={(e) => setProgCriteriaText(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Required Documents (one per line)</label>
                <textarea
                  rows={3}
                  value={progDocsText}
                  onChange={(e) => setProgDocsText(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              {progModalMode === 'edit' && (
                <div className="sm:col-span-2">
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Policy Revision Summary</label>
                  <input
                    required
                    value={progChangeSummary}
                    onChange={(e) => setProgChangeSummary(e.target.value)}
                    placeholder="Reason for updating policy limits or criteria..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button type="button" onClick={() => setProgModalMode(null)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer">
                {busy ? 'Saving...' : 'Save Programme'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: POLICY VERSION HISTORY */}
      {progHistoryTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Policy History — {progHistoryTarget.name}
              </h3>
              <button type="button" onClick={() => setProgHistoryTarget(null)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {[...progHistoryTarget.policyHistory].reverse().map((ver) => (
                <div key={ver.version} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span>Version v{ver.version}</span>
                    <span className="font-mono text-slate-500">{ver.effectiveFrom}</span>
                  </div>
                  <div className="text-slate-700 dark:text-slate-300">{ver.summaryOfChanges}</div>
                  <div className="text-[11px] text-slate-500">
                    Updated by {ver.updatedByName} · Cap {formatPaise(ver.maxAssistanceLimitPaise)}
                    {ver.maxPercentage ? ` / ${ver.maxPercentage}%` : ''}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: NEW APPLICATION */}
      {isNewAppOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSubmitNewApplication}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-2xl my-6"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {faText.newApplicationBtn}
              </h3>
              <button type="button" onClick={() => setIsNewAppOpen(false)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Patient</label>
                <select
                  required
                  value={appPatientId}
                  onChange={(e) => setAppPatientId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="">Select patient...</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.patientId})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Branch</label>
                  <select
                    value={appBranchId}
                    onChange={(e) => setAppBranchId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Programme</label>
                  <select
                    required
                    value={appProgramId}
                    onChange={(e) => setAppProgramId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="">Select programme...</option>
                    {financialAssistancePrograms.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.status})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {programAvailabilityHint && !programAvailabilityHint.applicable && (
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300">
                  {programAvailabilityHint.reason}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Requested Amount (₹)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={appRequestedRupees}
                    onChange={(e) => setAppRequestedRupees(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Requested % (Optional)</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={appRequestedPct}
                    onChange={(e) => setAppRequestedPct(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold block mb-1">Financial Hardship / Care Reason</label>
                <textarea
                  required
                  minLength={5}
                  rows={2}
                  value={appReason}
                  onChange={(e) => setAppReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Supporting Doc Type</label>
                  <input
                    value={appDocType}
                    onChange={(e) => setAppDocType(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Document Label / Ref</label>
                  <input
                    value={appDocTitle}
                    onChange={(e) => setAppDocTitle(e.target.value)}
                    placeholder="e.g. Pension Passbook Verified"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={appAsDraft}
                  onChange={(e) => setAppAsDraft(e.target.checked)}
                />
                Save as Draft before submitting for verification
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button type="button" onClick={() => setIsNewAppOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer">
                {appAsDraft ? faText.saveDraftBtn : faText.submitApplicationBtn}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: INSPECT APPLICATION DETAILS */}
      {inspectApp && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl p-5 space-y-4 shadow-2xl my-6">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {inspectApp.applicationNumber} — {inspectApp.patientName} ({inspectApp.patientCode})
                </h3>
                <div className="text-xs text-slate-500">
                  {inspectApp.programName} · {inspectApp.status}
                </div>
              </div>
              <button type="button" onClick={() => setInspectApp(null)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="text-xs space-y-3 max-h-[65vh] overflow-y-auto pr-1">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-1">
                <div className="font-semibold">Requested Reason:</div>
                <div className="text-slate-700 dark:text-slate-300">{inspectApp.requestedReason}</div>
                {inspectApp.moreInfoRequestedNotes && (
                  <div className="text-amber-700 dark:text-amber-300 mt-1">
                    Info Requested: {inspectApp.moreInfoRequestedNotes}
                  </div>
                )}
                {inspectApp.rejectionReason && (
                  <div className="text-rose-700 dark:text-rose-300 mt-1">
                    Rejection Reason: {inspectApp.rejectionReason}
                  </div>
                )}
                {inspectApp.partialApprovalReason && (
                  <div className="text-teal-700 dark:text-teal-300 mt-1">
                    Partial Approval Rationale: {inspectApp.partialApprovalReason}
                  </div>
                )}
              </div>

              <div>
                <h4 className="font-bold text-slate-700 dark:text-slate-300 mb-1.5">Eligibility Checklist</h4>
                <div className="space-y-1">
                  {inspectApp.eligibilityChecklist.map((item) => (
                    <div key={item.id} className="flex items-center gap-2">
                      {item.satisfied ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                      <span>{item.criterion}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Supporting Document References ({inspectApp.documents.length})
                </h4>
                {inspectApp.documents.length === 0 ? (
                  <p className="text-slate-500">No document references attached.</p>
                ) : (
                  <div className="space-y-1">
                    {inspectApp.documents.map((docItem) => (
                      <div key={docItem.id} className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/40 flex justify-between">
                        <span>
                          <FileText className="w-3 h-3 inline mr-1" />
                          {docItem.title} ({docItem.docType})
                        </span>
                        <span className="text-slate-500">{docItem.verified ? 'Verified' : 'Recorded'}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Audit &amp; Decision History ({inspectApp.history.length})
                </h4>
                <div className="space-y-1.5">
                  {[...inspectApp.history].reverse().map((h) => (
                    <div key={h.id} className="p-2 rounded-lg border border-slate-200 dark:border-slate-800">
                      <div className="flex justify-between font-semibold">
                        <span>{h.action}</span>
                        <span className="font-mono text-slate-500">{formatDateTime(h.timestamp)}</span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-400">
                        {h.actorName} ({h.actorRole}) — {h.notes || '—'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ASSIGN REVIEWER */}
      {assignModalApp && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                const chosen = eligibleApprovers.find((s) => (s.uid || s.id) === assignReviewerUid);
                if (!chosen) throw new Error('Select a valid Admin or Accountant reviewer.');
                await assignApplicationReviewer(
                  assignModalApp.id,
                  chosen.uid || chosen.id,
                  chosen.name,
                  chosen.role
                );
                setAssignModalApp(null);
                showOk(`Assigned ${chosen.name} to review ${assignModalApp.applicationNumber}.`);
              } catch (err) {
                showErr(err);
              } finally {
                setBusy(false);
              }
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl"
          >
            <h3 className="text-sm font-bold">Assign Reviewer — {assignModalApp.applicationNumber}</h3>
            <select
              required
              value={assignReviewerUid}
              onChange={(e) => setAssignReviewerUid(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="">Select Admin / Accountant...</option>
              {eligibleApprovers.map((s) => {
                const uid = s.uid || s.id;
                return (
                  <option key={uid} value={uid} disabled={uid === assignModalApp.submittedByUid}>
                    {s.name} ({s.role}){uid === assignModalApp.submittedByUid ? ' [Submitter - Blocked]' : ''}
                  </option>
                );
              })}
            </select>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAssignModalApp(null)} className="px-3 py-1.5 rounded-lg border text-xs cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer">
                Assign
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: REQUEST / PROVIDE MORE INFO */}
      {infoModalApp && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                if (infoModalMode === 'request') {
                  await requestMoreApplicationInfo(infoModalApp.id, infoNotes);
                  showOk(`Requested additional details for ${infoModalApp.applicationNumber}.`);
                } else {
                  const docs: AssistanceDocumentRef[] = infoDocTitle.trim()
                    ? [
                        {
                          id: `doc-${Date.now()}`,
                          docType: 'Additional Supporting Proof',
                          title: infoDocTitle.trim(),
                          verified: false,
                        },
                      ]
                    : [];
                  await submitAdditionalApplicationInfo(infoModalApp.id, docs, infoNotes);
                  showOk(`Submitted additional information for ${infoModalApp.applicationNumber}.`);
                }
                setInfoModalApp(null);
              } catch (err) {
                showErr(err);
              } finally {
                setBusy(false);
              }
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-3 shadow-2xl text-xs"
          >
            <h3 className="text-sm font-bold">
              {infoModalMode === 'request' ? faText.requestInfoBtn : faText.provideInfoBtn} — {infoModalApp.applicationNumber}
            </h3>
            {infoModalMode === 'submit' && (
              <div>
                <label className="font-semibold block mb-1">Additional Document Reference</label>
                <input
                  value={infoDocTitle}
                  onChange={(e) => setInfoDocTitle(e.target.value)}
                  placeholder="Document label..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            )}
            <div>
              <label className="font-semibold block mb-1">Notes</label>
              <textarea
                required
                rows={3}
                value={infoNotes}
                onChange={(e) => setInfoNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setInfoModalApp(null)} className="px-3 py-1.5 rounded-lg border cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="px-3 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer">
                Submit
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: RECORD / REVISE DECISION */}
      {decisionModalApp && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveDecision}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-5 space-y-3 shadow-2xl text-xs my-6"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <h3 className="text-sm font-bold">
                {decisionMode === 'revise' ? faText.reviseDecisionBtn : faText.reviewDecideBtn} — {decisionModalApp.applicationNumber}
              </h3>
              <button type="button" onClick={() => setDecisionModalApp(null)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            {decisionModalApp.requiresSecondApproval && decisionMode === 'initial' && (
              <div className="p-2.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200">
                Requested amount exceeds ₹10,000 threshold. Recording approval logs 1st-level authorization and places the application in queue for a distinct 2nd-level approver.
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold block mb-1">Decision</label>
                <select
                  value={decisionChoice}
                  onChange={(e) =>
                    setDecisionChoice(e.target.value as 'Approved' | 'Partially Approved' | 'Rejected')
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="Approved">Approved</option>
                  <option value="Partially Approved">Partially Approved</option>
                  <option value="Rejected">Rejected</option>
                </select>
              </div>
              {decisionChoice !== 'Rejected' && (
                <div>
                  <label className="font-semibold block mb-1">Approved Amount (₹)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={decisionAmountRupees}
                    onChange={(e) => setDecisionAmountRupees(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              )}
              {decisionChoice !== 'Rejected' && (
                <div>
                  <label className="font-semibold block mb-1">Approved % Cap (Optional)</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={decisionPct}
                    onChange={(e) => setDecisionPct(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              )}
              <div>
                <label className="font-semibold block mb-1">Valid Until (Optional)</label>
                <input
                  type="date"
                  value={decisionValidUntil}
                  onChange={(e) => setDecisionValidUntil(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>

            <div>
              <label className="font-semibold block mb-1">
                Decision Reason {decisionChoice !== 'Approved' ? '(Mandatory)' : '(Optional)'}
              </label>
              <textarea
                required={decisionChoice !== 'Approved'}
                rows={2}
                value={decisionReason}
                onChange={(e) => setDecisionReason(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            {decisionMode === 'revise' && (
              <div>
                <label className="font-semibold block mb-1">Mandatory Correction Audit Reason</label>
                <input
                  required
                  minLength={5}
                  value={decisionCorrectionReason}
                  onChange={(e) => setDecisionCorrectionReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            )}

            <div>
              <label className="font-semibold block mb-1">Eligibility Checklist Verification</label>
              <div className="space-y-1 bg-slate-50 dark:bg-slate-800/40 p-2.5 rounded-lg">
                {decisionChecklist.map((c, idx) => (
                  <label key={c.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={c.satisfied}
                      onChange={(e) => {
                        const next = [...decisionChecklist];
                        next[idx] = { ...c, satisfied: e.target.checked };
                        setDecisionChecklist(next);
                      }}
                    />
                    <span>{c.criterion}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button type="button" onClick={() => setDecisionModalApp(null)} className="px-4 py-2 rounded-lg border cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer">
                Confirm Decision
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: APPLY SUBSIDY TO INVOICE */}
      {subsidyModalApp && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleApplySubsidy}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-2xl text-xs my-6"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <h3 className="text-sm font-bold">
                {faText.applySubsidyBtn} ({subsidyModalApp.applicationNumber})
              </h3>
              <button type="button" onClick={() => setSubsidyModalApp(null)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex justify-between">
              <span>Remaining Approved Assistance Balance:</span>
              <span className="font-mono font-bold tabular-nums">
                {formatPaise(subsidyModalApp.remainingApprovedAmountPaise)}
              </span>
            </div>

            <div>
              <label className="font-semibold block mb-1">Eligible Unpaid / Partial Invoice</label>
              <select
                required
                value={subsidyInvoiceId}
                onChange={(e) => {
                  setSubsidyInvoiceId(e.target.value);
                  setSubsidySelectedItems([]);
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="">Select eligible invoice...</option>
                {subsidyEligibleInvoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    #{inv.invoiceNumber} — Total ₹{inv.grandTotal.toFixed(2)} ({inv.paymentStatus})
                  </option>
                ))}
              </select>
            </div>

            {selectedSubsidyInvoice && selectedSubsidyInvoice.items.length > 0 && (
              <div>
                <label className="font-semibold block mb-1">
                  Optional: Restrict to Specific Line Items (leave unchecked for full invoice)
                </label>
                <div className="space-y-1 bg-slate-50 dark:bg-slate-800/40 p-2.5 rounded-lg max-h-32 overflow-y-auto">
                  {selectedSubsidyInvoice.items.map((item, idx) => (
                    <label key={`${item.medicineName}-${idx}`} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={subsidySelectedItems.includes(idx)}
                          onChange={(e) => {
                            setSubsidySelectedItems((prev) =>
                              e.target.checked ? [...prev, idx] : prev.filter((x) => x !== idx)
                            );
                          }}
                        />
                        <span>{item.medicineName}</span>
                      </span>
                      <span className="font-mono tabular-nums">₹{item.total.toFixed(2)}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="font-semibold block mb-1">Override Subsidy Amount (₹) (Optional — auto-calculates maximum allowed if blank)</label>
              <input
                type="number"
                min="1"
                step="0.01"
                value={subsidyAmountRupees}
                onChange={(e) => setSubsidyAmountRupees(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            {subsidyPreview && (
              <div
                className={`p-3 rounded-xl border space-y-1 tabular-nums ${
                  subsidyPreview.valid
                    ? 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                    : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                }`}
              >
                {subsidyPreview.valid ? (
                  <>
                    <div className="flex justify-between">
                      <span>{faText.originalGrossTotal}:</span>
                      <span className="font-mono">{formatPaise(subsidyPreview.grossTotalPaise)}</span>
                    </div>
                    <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-semibold">
                      <span>Subsidy Adjustment:</span>
                      <span className="font-mono">-{formatPaise(subsidyPreview.subsidyPaise)}</span>
                    </div>
                    <div className="flex justify-between font-bold border-t border-slate-200 dark:border-slate-700 pt-1">
                      <span>{faText.netPatientPayable}:</span>
                      <span className="font-mono">{formatPaise(subsidyPreview.netPatientPayablePaise)}</span>
                    </div>
                  </>
                ) : (
                  <div>{subsidyPreview.message}</div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSubsidyModalApp(null)} className="px-4 py-2 rounded-lg border cursor-pointer">
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !subsidyPreview?.valid}
                className="px-4 py-2 rounded-lg bg-emerald-600 disabled:bg-slate-300 text-white font-semibold cursor-pointer"
              >
                Commit Subsidy
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: NEW PAYMENT SUPPORT PLAN */}
      {isNewPlanOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleCreatePaymentPlan}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-5 space-y-3 shadow-2xl text-xs my-6"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <h3 className="text-sm font-bold">{faText.newPaymentSupportBtn}</h3>
              <button type="button" onClick={() => setIsNewPlanOpen(false)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div>
              <label className="font-semibold block mb-1">Target Invoice</label>
              <select
                required
                value={planInvoiceId}
                onChange={(e) => setPlanInvoiceId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="">Select unpaid / partial invoice...</option>
                {unpaidOrPartialInvoices.map((inv) => {
                  const bd = getInvoiceFinancialBreakdownPaise(inv);
                  return (
                    <option key={inv.id} value={inv.id}>
                      #{inv.invoiceNumber} — {inv.patientName} (Due {formatPaise(bd.balanceDuePaise)})
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold block mb-1">Support Type</label>
                <select
                  value={planSupportType}
                  onChange={(e) => setPlanSupportType(e.target.value as PaymentSupportType)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {PAYMENT_SUPPORT_TYPES.map((pt) => (
                    <option key={pt} value={pt}>{pt}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Down Payment (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={planDownPaymentRupees}
                  onChange={(e) => setPlanDownPaymentRupees(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>

            {planSupportType === 'Partial Payment Plan' ? (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Installments (2–12)</label>
                  <input
                    type="number"
                    min="2"
                    max="12"
                    value={planInstallmentsCount}
                    onChange={(e) => setPlanInstallmentsCount(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Frequency</label>
                  <select
                    value={planFrequency}
                    onChange={(e) => setPlanFrequency(e.target.value as 'Weekly' | 'Bi-weekly' | 'Monthly')}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="Weekly">Weekly</option>
                    <option value="Bi-weekly">Bi-weekly</option>
                    <option value="Monthly">Monthly</option>
                  </select>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Original Due Date</label>
                  <input
                    type="date"
                    value={planOriginalDueDate}
                    onChange={(e) => setPlanOriginalDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Extended Due Date</label>
                  <input
                    type="date"
                    required
                    value={planExtendedDueDate}
                    onChange={(e) => setPlanExtendedDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="font-semibold block mb-1">Reason for Payment Support</label>
              <textarea
                required
                minLength={5}
                rows={2}
                value={planReason}
                onChange={(e) => setPlanReason(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setIsNewPlanOpen(false)} className="px-4 py-2 rounded-lg border cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer">
                Submit Request
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: RECORD INSTALLMENT RECEIPT */}
      {installmentModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await recordInstallmentPayment(
                  installmentModal.plan.id,
                  installmentModal.installmentNumber,
                  installmentModal.amountPaise,
                  installmentReceipt.trim() || undefined,
                  installmentMode
                );
                setInstallmentModal(null);
                showOk(`Installment #${installmentModal.installmentNumber} recorded.`);
              } catch (err) {
                showErr(err);
              } finally {
                setBusy(false);
              }
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-3 shadow-2xl text-xs"
          >
            <h3 className="text-sm font-bold">
              Record Installment #{installmentModal.installmentNumber} — {installmentModal.plan.supportCode}
            </h3>
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 flex justify-between">
              <span>Installment Amount:</span>
              <span className="font-mono font-bold tabular-nums">{formatPaise(installmentModal.amountPaise)}</span>
            </div>
            <div>
              <label className="font-semibold block mb-1">Payment Mode</label>
              <select
                value={installmentMode}
                onChange={(e) => setInstallmentMode(e.target.value as Exclude<PaymentMode, 'Pending'>)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Card">Card</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
            </div>
            <div>
              <label className="font-semibold block mb-1">Reference / Receipt # (Optional)</label>
              <input
                value={installmentReceipt}
                onChange={(e) => setInstallmentReceipt(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setInstallmentModal(null)} className="px-3 py-1.5 rounded-lg border cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer">
                Confirm Receipt
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: REJECT PAYMENT PLAN */}
      {rejectPlanTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await rejectPaymentSupportPlan(rejectPlanTarget.id, rejectPlanReason);
                setRejectPlanTarget(null);
                showOk(`Payment plan ${rejectPlanTarget.supportCode} rejected.`);
              } catch (err) {
                showErr(err);
              } finally {
                setBusy(false);
              }
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-3 shadow-2xl text-xs"
          >
            <h3 className="text-sm font-bold">Reject Payment Plan — {rejectPlanTarget.supportCode}</h3>
            <textarea
              required
              rows={3}
              placeholder="Mandatory rejection reason..."
              value={rejectPlanReason}
              onChange={(e) => setRejectPlanReason(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectPlanTarget(null)} className="px-3 py-1.5 rounded-lg border cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer">
                Reject Plan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: WITHDRAW / CLOSE APPLICATION */}
      {closeWithdrawModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                if (closeWithdrawModal.mode === 'withdraw') {
                  await withdrawFinancialAssistanceApplication(closeWithdrawModal.app.id, closeWithdrawReason);
                  showOk(`${closeWithdrawModal.app.applicationNumber} withdrawn.`);
                } else {
                  await closeFinancialAssistanceApplication(closeWithdrawModal.app.id, closeWithdrawReason);
                  showOk(`${closeWithdrawModal.app.applicationNumber} closed.`);
                }
                setCloseWithdrawModal(null);
              } catch (err) {
                showErr(err);
              } finally {
                setBusy(false);
              }
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-3 shadow-2xl text-xs"
          >
            <h3 className="text-sm font-bold">
              {closeWithdrawModal.mode === 'withdraw' ? 'Withdraw Application' : 'Close Application'} — {closeWithdrawModal.app.applicationNumber}
            </h3>
            <textarea
              required
              rows={3}
              placeholder="Reason..."
              value={closeWithdrawReason}
              onChange={(e) => setCloseWithdrawReason(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCloseWithdrawModal(null)} className="px-3 py-1.5 rounded-lg border cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer">
                Confirm
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
