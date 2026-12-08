import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  DiagnosticOrder,
  DiagnosticParameterConfig,
  DiagnosticResultRecord,
  DiagnosticSample,
  DiagnosticSampleStatus,
  DiagnosticSampleType,
  DiagnosticTestCatalogItem,
  DiagnosticTestPackage,
  LabProcessingStatus,
} from '../types/clinic';
import {
  DIAGNOSTIC_SAMPLE_TYPES,
  canActorCancelDiagnosticOrder,
  canActorCollectSample,
  canActorProcessLabResults,
  canActorVerifyDiagnosticResult,
} from '../lib/laboratory';
import { canStaffAccessBranch, DEFAULT_BRANCH_ID } from '../lib/branchIsolation';
import { DiagnosticReportPrintModal } from '../components/laboratory/DiagnosticReportPrintModal';
import {
  FlaskConical,
  Search,
  ShieldCheck,
  TestTube,
  ClipboardCheck,
  BookOpen,
  Plus,
  X,
  AlertCircle,
  CheckCircle2,
  Printer,
  Edit3,
  Ban,
  Loader2,
  Eye,
  EyeOff,
  History,
  Building2,
} from 'lucide-react';

type LabTab = 'orders' | 'collection' | 'processing' | 'catalogue';

export const LaboratoryPage: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    branches,
    diagnosticTests,
    diagnosticPackages,
    diagnosticOrders,
    diagnosticSamples,
    diagnosticResults,
    saveDiagnosticTest,
    saveDiagnosticPackage,
    cancelDiagnosticOrder,
    collectDiagnosticSample,
    updateDiagnosticSampleStatus,
    saveDiagnosticLabResult,
    verifyDiagnosticResult,
    amendDiagnosticResult,
    releaseDiagnosticResultToPatient,
    formatCurrency,
    formatDateTime,
  } = useData();

  const actor = useMemo(
    () =>
      currentUser
        ? {
            uid: currentUser.uid || currentUser.id,
            name: currentUser.name,
            role: currentUser.role,
            status: currentUser.status,
            department: currentUser.department,
            labAuthorized: currentUser.labAuthorized,
            branchId: currentUser.branchId,
            branchIds: currentUser.branchIds,
          }
        : null,
    [currentUser]
  );

  const isDoctor = currentUser?.role === 'Doctor' && currentUser?.status === 'active';
  const isAdmin = currentUser?.role === 'Admin' && currentUser?.status === 'active';
  const canProcessLab = canActorProcessLabResults(actor).allowed;
  const canCollect = canActorCollectSample(actor).allowed;
  const canCancelOrder = canActorCancelDiagnosticOrder(actor).allowed;
  const isAccountant = currentUser?.role === 'Accountant';

  const [activeTab, setActiveTab] = useState<LabTab>('orders');
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Printable Report Modal State
  const [reportModalResult, setReportModalResult] = useState<DiagnosticResultRecord | null>(null);
  const [reportModalOrder, setReportModalOrder] = useState<DiagnosticOrder | null>(null);

  // Cancel Order Modal State
  const [cancelOrderTarget, setCancelOrderTarget] = useState<DiagnosticOrder | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);

  // Collect Sample Modal State
  const [collectOrderTarget, setCollectOrderTarget] = useState<DiagnosticOrder | null>(null);
  const [collectSampleType, setCollectSampleType] = useState<DiagnosticSampleType>('Blood');
  const [collectNotes, setCollectNotes] = useState('');
  const [collectBusy, setCollectBusy] = useState(false);

  // Update Sample Status Modal State
  const [sampleStatusTarget, setSampleStatusTarget] = useState<DiagnosticSample | null>(null);
  const [nextSampleStatus, setNextSampleStatus] = useState<DiagnosticSampleStatus>('Collected');
  const [sampleStatusNotes, setSampleStatusNotes] = useState('');
  const [sampleStatusBusy, setSampleStatusBusy] = useState(false);

  // Processing / Lab Workbench Modal State
  const [processTargetSample, setProcessTargetSample] = useState<DiagnosticSample | null>(null);
  const [processStatus, setProcessStatus] = useState<LabProcessingStatus>('Completed');
  const [processEntries, setProcessEntries] = useState<
    Array<{
      testId: string;
      testCode: string;
      testName: string;
      parameterId: string;
      parameterName: string;
      value: string;
      unit: string;
      referenceRangeConfigured: boolean;
      refDisplay: string;
    }>
  >([]);
  const [processInternalNotes, setProcessInternalNotes] = useState('');
  const [processReportNotes, setProcessReportNotes] = useState('');
  const [processBusy, setProcessBusy] = useState(false);

  // Doctor Amendment Modal State
  const [amendTargetResult, setAmendTargetResult] = useState<DiagnosticResultRecord | null>(null);
  const [amendReason, setAmendReason] = useState('');
  const [amendEntries, setAmendEntries] = useState<
    Array<{
      testId: string;
      testCode: string;
      testName: string;
      parameterId: string;
      parameterName: string;
      value: string;
      unit: string;
    }>
  >([]);
  const [amendReportNotes, setAmendReportNotes] = useState('');
  const [amendReverify, setAmendReverify] = useState(true);
  const [amendBusy, setAmendBusy] = useState(false);

  // Test Catalogue Editor Modal
  const [editingTest, setEditingTest] = useState<Partial<DiagnosticTestCatalogItem> | null>(null);
  const [testParamsDraft, setTestParamsDraft] = useState<DiagnosticParameterConfig[]>([]);
  const [testSaving, setTestSaving] = useState(false);

  // Package Editor Modal
  const [editingPkg, setEditingPkg] = useState<Partial<DiagnosticTestPackage> | null>(null);
  const [pkgSaving, setPkgSaving] = useState(false);

  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const clearFeedback = () => {
    setBannerError(null);
    setBannerSuccess(null);
  };

  const getBranchName = (branchId?: string) =>
    branches.find((b) => b.id === branchId)?.name || branchId || DEFAULT_BRANCH_ID;

  const filteredOrders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return diagnosticOrders.filter((ord) => {
      if (
        branchFilter !== 'ALL' &&
        ord.orderingBranchId !== branchFilter &&
        ord.performingBranchId !== branchFilter
      ) {
        return false;
      }
      if (statusFilter !== 'ALL' && ord.status !== statusFilter) {
        return false;
      }
      if (q) {
        const matches =
          ord.orderNumber.toLowerCase().includes(q) ||
          ord.patientName.toLowerCase().includes(q) ||
          (ord.patientCode || '').toLowerCase().includes(q) ||
          ord.doctorName.toLowerCase().includes(q) ||
          ord.tests.some(
            (t) =>
              t.testCode.toLowerCase().includes(q) || t.testName.toLowerCase().includes(q)
          );
        if (!matches) return false;
      }
      return true;
    });
  }, [diagnosticOrders, branchFilter, statusFilter, searchTerm]);

  const samplesByOrderId = useMemo(() => {
    const map = new Map<string, DiagnosticSample[]>();
    for (const s of diagnosticSamples) {
      const list = map.get(s.orderId) || [];
      list.push(s);
      map.set(s.orderId, list);
    }
    return map;
  }, [diagnosticSamples]);

  const resultsByOrderId = useMemo(() => {
    const map = new Map<string, DiagnosticResultRecord>();
    for (const r of diagnosticResults) {
      map.set(r.orderId, r);
    }
    return map;
  }, [diagnosticResults]);

  const openProcessWorkbench = (sample: DiagnosticSample) => {
    clearFeedback();
    const ord = diagnosticOrders.find((o) => o.id === sample.orderId);
    if (!ord) {
      setBannerError('Linked diagnostic order not found.');
      return;
    }
    const existingResult = diagnosticResults.find((r) => r.orderId === sample.orderId);
    const rows: typeof processEntries = [];

    for (const line of ord.tests) {
      const catTest = diagnosticTests.find((t) => t.id === line.testId);
      const params =
        catTest && catTest.parameters.length > 0
          ? catTest.parameters
          : [
              {
                parameterId: `param_${line.testCode.toLowerCase()}`,
                name: line.testName,
                unit: '',
                referenceRangeConfigured: false,
              },
            ];

      for (const p of params) {
        const existingEntry = existingResult?.entries.find(
          (e) => e.testId === line.testId && e.parameterId === p.parameterId
        );
        let refDisplay = 'Reference range not configured';
        if (p.referenceRangeConfigured) {
          if (p.refText) refDisplay = p.refText;
          else if (p.refMin !== undefined && p.refMax !== undefined) {
            refDisplay = `${p.refMin} – ${p.refMax}${p.unit ? ` ${p.unit}` : ''}`;
          } else if (p.refMin !== undefined) {
            refDisplay = `>= ${p.refMin}${p.unit ? ` ${p.unit}` : ''}`;
          } else if (p.refMax !== undefined) {
            refDisplay = `<= ${p.refMax}${p.unit ? ` ${p.unit}` : ''}`;
          }
        }
        rows.push({
          testId: line.testId,
          testCode: line.testCode,
          testName: line.testName,
          parameterId: p.parameterId,
          parameterName: p.name,
          value: existingEntry?.value || '',
          unit: existingEntry?.unit || p.unit || '',
          referenceRangeConfigured: p.referenceRangeConfigured,
          refDisplay,
        });
      }
    }

    setProcessEntries(rows);
    setProcessStatus(existingResult?.processingStatus || 'Completed');
    setProcessInternalNotes(existingResult?.internalLabNotes || '');
    setProcessReportNotes(existingResult?.reportSummaryNotes || '');
    setProcessTargetSample(sample);
  };

  const openAmendModal = (res: DiagnosticResultRecord) => {
    clearFeedback();
    setAmendTargetResult(res);
    setAmendReason('');
    setAmendReportNotes(res.reportSummaryNotes || '');
    setAmendReverify(true);
    setAmendEntries(
      res.entries.map((e) => ({
        testId: e.testId,
        testCode: e.testCode,
        testName: e.testName,
        parameterId: e.parameterId,
        parameterName: e.parameterName,
        value: e.value,
        unit: e.unit || '',
      }))
    );
  };

  const openNewTestModal = () => {
    clearFeedback();
    setEditingTest({
      testCode: '',
      name: '',
      category: 'Hematology',
      description: '',
      sampleType: 'Blood',
      preparationInstructions: '',
      turnaroundHours: 6,
      price: 500,
      taxPercent: 0,
      active: true,
      branchIds: [currentUser?.branchId || branches[0]?.id || DEFAULT_BRANCH_ID],
    });
    setTestParamsDraft([
      {
        parameterId: `param_${Date.now()}`,
        name: '',
        unit: '',
        referenceRangeConfigured: false,
      },
    ]);
  };

  const openEditTestModal = (test: DiagnosticTestCatalogItem) => {
    clearFeedback();
    setEditingTest({ ...test });
    setTestParamsDraft(
      test.parameters.length > 0
        ? test.parameters.map((p) => ({ ...p }))
        : [
            {
              parameterId: `param_${Date.now()}`,
              name: test.name,
              unit: '',
              referenceRangeConfigured: false,
            },
          ]
    );
  };

  const openNewPkgModal = () => {
    clearFeedback();
    setEditingPkg({
      packageCode: '',
      name: '',
      description: '',
      testIds: [],
      packagePrice: 1200,
      taxPercent: 0,
      active: true,
      branchIds: [currentUser?.branchId || branches[0]?.id || DEFAULT_BRANCH_ID],
    });
  };

  if (isAccountant) {
    return (
      <div className="max-w-3xl mx-auto mt-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2">
        <FlaskConical className="w-8 h-8 text-slate-400 mx-auto" />
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Clinical Laboratory Workspace Restricted
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Accountant accounts manage diagnostic billing and financial invoices inside the Billing &amp;
          Finance workspaces and do not access clinical laboratory results.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FlaskConical className="w-5 h-5 text-teal-600 dark:text-teal-400" />
            <span>Laboratory &amp; Diagnostic Test Management</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Doctor-ordered diagnostics · Specimen tracking · Lab workbench · Physician verification
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5">
            <Building2 className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="bg-transparent text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none"
            >
              <option value="ALL">All Authorized Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Diagnostic Orders</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
            {diagnosticOrders.length}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Pending Collection</div>
          <div className="text-xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
            {diagnosticOrders.filter((o) => o.status === 'Sample Pending').length}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Awaiting Doctor Verification</div>
          <div className="text-xl font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400 mt-0.5">
            {
              diagnosticResults.filter(
                (r) => r.processingStatus === 'Completed' && r.verificationStatus !== 'Verified'
              ).length
            }
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Doctor-Verified Reports</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
            {diagnosticResults.filter((r) => r.verificationStatus === 'Verified').length}
          </div>
        </div>
      </div>

      {/* Feedback Banners */}
      {bannerError && (
        <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{bannerError}</span>
          </div>
          <button type="button" onClick={() => setBannerError(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {bannerSuccess && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{bannerSuccess}</span>
          </div>
          <button type="button" onClick={() => setBannerSuccess(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Sub-Tabs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1.5 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => {
            clearFeedback();
            setActiveTab('orders');
          }}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
            activeTab === 'orders'
              ? 'bg-slate-900 text-white dark:bg-teal-600'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Orders &amp; Doctor Verification</span>
        </button>
        <button
          type="button"
          onClick={() => {
            clearFeedback();
            setActiveTab('collection');
          }}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
            activeTab === 'collection'
              ? 'bg-slate-900 text-white dark:bg-teal-600'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <TestTube className="w-3.5 h-3.5" />
          <span>Sample Collection Queue</span>
        </button>
        <button
          type="button"
          onClick={() => {
            clearFeedback();
            setActiveTab('processing');
          }}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
            activeTab === 'processing'
              ? 'bg-slate-900 text-white dark:bg-teal-600'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <ClipboardCheck className="w-3.5 h-3.5" />
          <span>Lab Processing Workbench</span>
        </button>
        <button
          type="button"
          onClick={() => {
            clearFeedback();
            setActiveTab('catalogue');
          }}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
            activeTab === 'catalogue'
              ? 'bg-slate-900 text-white dark:bg-teal-600'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Test Catalogue &amp; Packages</span>
        </button>
      </div>

      {/* TAB 1: ORDERS & DOCTOR VERIFICATION */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-wrap items-center gap-3 text-xs">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search order #, patient name/ID, test code, or doctor..."
                className="w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="ALL">All Order Statuses</option>
              <option value="Sample Pending">Sample Pending</option>
              <option value="Sample Collected">Sample Collected</option>
              <option value="In Lab">In Lab</option>
              <option value="Completed">Completed</option>
              <option value="Verified">Verified</option>
              <option value="Cancelled">Cancelled</option>
            </select>
            <span className="text-[11px] text-slate-500">
              Clinical orders originate from Doctor Consultations.
            </span>
          </div>

          <div className="space-y-3">
            {filteredOrders.map((ord) => {
              const linkedSamples = samplesByOrderId.get(ord.id) || [];
              const linkedResult = resultsByOrderId.get(ord.id);
              const verifyAuth = linkedResult
                ? canActorVerifyDiagnosticResult(actor, linkedResult)
                : { allowed: false };
              const branchAllowed = canStaffAccessBranch(
                currentUser,
                ord.performingBranchId
              );

              return (
                <div
                  key={ord.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {ord.orderNumber}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span
                          className={
                            ord.priority === 'STAT'
                              ? 'text-rose-600 dark:text-rose-400 font-bold'
                              : ord.priority === 'Urgent'
                              ? 'text-amber-600 dark:text-amber-400 font-semibold'
                              : 'text-slate-500'
                          }
                        >
                          {ord.priority}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="font-sans font-semibold text-teal-700 dark:text-teal-400">
                          {ord.status}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600 dark:text-slate-300">
                          Billing: {ord.billingStatus}
                          {ord.billedInvoiceNumber ? ` (${ord.billedInvoiceNumber})` : ''}
                        </span>
                      </div>

                      <div className="mt-1 font-semibold text-sm text-slate-900 dark:text-white">
                        {ord.patientName}{' '}
                        <span className="font-mono text-xs font-normal text-slate-500">
                          ({ord.patientCode || ord.patientId})
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Ordered by <strong>{ord.doctorName}</strong> · Branch:{' '}
                        {getBranchName(ord.orderingBranchId)} → Lab:{' '}
                        {getBranchName(ord.performingBranchId)}
                        {ord.crossBranchAuthorized ? ' · Cross-Branch Authorized' : ''} ·{' '}
                        {formatDateTime(ord.createdAt)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {linkedResult && (
                        <button
                          type="button"
                          onClick={() => {
                            setReportModalOrder(ord);
                            setReportModalResult(linkedResult);
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>View Report</span>
                        </button>
                      )}

                      {linkedResult && verifyAuth.allowed && linkedResult.verificationStatus !== 'Verified' && (
                        <button
                          type="button"
                          disabled={actionBusyId === linkedResult.id || !branchAllowed}
                          onClick={async () => {
                            clearFeedback();
                            setActionBusyId(linkedResult.id);
                            try {
                              await verifyDiagnosticResult({
                                resultId: linkedResult.id,
                                releaseToPatient: true,
                              });
                              setBannerSuccess(
                                `Result for ${ord.orderNumber} verified by Dr. ${currentUser?.name} and released to Patient Portal.`
                              );
                            } catch (err: any) {
                              setBannerError(err?.message || 'Unable to verify result.');
                            } finally {
                              setActionBusyId(null);
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          {actionBusyId === linkedResult.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <ShieldCheck className="w-3.5 h-3.5" />
                          )}
                          <span>Verify &amp; Release</span>
                        </button>
                      )}

                      {linkedResult && isDoctor && linkedResult.verificationStatus === 'Verified' && (
                        <>
                          <button
                            type="button"
                            disabled={actionBusyId === linkedResult.id}
                            onClick={async () => {
                              clearFeedback();
                              setActionBusyId(linkedResult.id);
                              try {
                                await releaseDiagnosticResultToPatient({
                                  resultId: linkedResult.id,
                                  released: !linkedResult.releasedToPatient,
                                });
                                setBannerSuccess(
                                  !linkedResult.releasedToPatient
                                    ? `Released ${ord.orderNumber} report to Patient Portal.`
                                    : `Withheld ${ord.orderNumber} report from Patient Portal.`
                                );
                              } catch (err: any) {
                                setBannerError(err?.message || 'Unable to toggle release state.');
                              } finally {
                                setActionBusyId(null);
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            {linkedResult.releasedToPatient ? (
                              <>
                                <EyeOff className="w-3.5 h-3.5 text-amber-600" />
                                <span>Withhold Portal</span>
                              </>
                            ) : (
                              <>
                                <Eye className="w-3.5 h-3.5 text-teal-600" />
                                <span>Release to Portal</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => openAmendModal(linkedResult)}
                            className="px-2.5 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Amend Result</span>
                          </button>
                        </>
                      )}

                      {canCancelOrder &&
                        ord.status !== 'Cancelled' &&
                        ord.status !== 'Verified' &&
                        ord.billingStatus !== 'Billed' && (
                          <button
                            type="button"
                            onClick={() => {
                              clearFeedback();
                              setCancelOrderTarget(ord);
                              setCancelReason('');
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Cancel Order</span>
                          </button>
                        )}
                    </div>
                  </div>

                  {/* Clinical Reason & Ordered Tests */}
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 space-y-1.5">
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">
                      <strong>Clinical Indication:</strong> {ord.clinicalReason}
                    </div>
                    <div className="flex flex-wrap gap-2 text-[11px] font-mono text-slate-700 dark:text-slate-200">
                      {ord.tests.map((t) => (
                        <span
                          key={t.testId}
                          className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                        >
                          {t.testCode} · {t.testName} ({t.sampleType}) ·{' '}
                          {formatCurrency(t.unitPrice)}
                        </span>
                      ))}
                    </div>
                    {ord.status === 'Cancelled' && ord.cancellationReason && (
                      <div className="text-[11px] text-rose-600 dark:text-rose-400">
                        Cancelled by {ord.cancelledByName}: {ord.cancellationReason}
                      </div>
                    )}
                    {linkedSamples.length > 0 && (
                      <div className="text-[11px] text-slate-500 font-mono">
                        Samples:{' '}
                        {linkedSamples
                          .map((s) => `${s.sampleId} [${s.barcodeValue}] (${s.collectionStatus})`)
                          .join(' · ')}
                      </div>
                    )}
                    {linkedResult && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono">
                        Lab Result: {linkedResult.processingStatus} · Verification:{' '}
                        {linkedResult.verificationStatus}
                        {linkedResult.verificationStatus === 'Verified'
                          ? ` (${linkedResult.verifiedByName})`
                          : ''}
                        {' · '}Portal:{' '}
                        {linkedResult.releasedToPatient ? 'Released' : 'Internal Only'}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {filteredOrders.length === 0 && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
                No diagnostic orders match the current filters. Doctors can issue new test orders
                directly from active consultations.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SAMPLE COLLECTION QUEUE */}
      {activeTab === 'collection' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          {/* Orders Needing Sample Collection */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <h2 className="font-bold text-sm text-slate-900 dark:text-white">
                Collection Queue (Active Orders)
              </h2>
              <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                {
                  diagnosticOrders.filter(
                    (o) =>
                      o.status !== 'Cancelled' &&
                      o.status !== 'Verified' &&
                      (branchFilter === 'ALL' || o.performingBranchId === branchFilter)
                  ).length
                }{' '}
                orders
              </span>
            </div>

            <div className="space-y-2.5">
              {diagnosticOrders
                .filter(
                  (o) =>
                    o.status !== 'Cancelled' &&
                    o.status !== 'Verified' &&
                    (branchFilter === 'ALL' || o.performingBranchId === branchFilter)
                )
                .map((ord) => {
                  const ordSamples = samplesByOrderId.get(ord.id) || [];
                  const uniqueSampleTypes = Array.from(
                    new Set(ord.tests.map((t) => t.sampleType))
                  );
                  return (
                    <div
                      key={ord.id}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono font-bold text-slate-900 dark:text-white">
                            {ord.orderNumber} · {ord.priority}
                          </div>
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            {ord.patientName} ({ord.patientCode || ord.patientId})
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Performing Branch: {getBranchName(ord.performingBranchId)} · Types:{' '}
                            {uniqueSampleTypes.join(', ')}
                          </div>
                        </div>
                        {canCollect && (
                          <button
                            type="button"
                            onClick={() => {
                              clearFeedback();
                              setCollectOrderTarget(ord);
                              setCollectSampleType(uniqueSampleTypes[0] || 'Blood');
                              setCollectNotes('');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Collect Sample</span>
                          </button>
                        )}
                      </div>

                      {ordSamples.length > 0 && (
                        <div className="text-[11px] font-mono text-slate-500">
                          Existing specimens:{' '}
                          {ordSamples
                            .map((s) => `${s.sampleId} (${s.sampleType}: ${s.collectionStatus})`)
                            .join(', ')}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Recorded Specimens & Tracking History */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <h2 className="font-bold text-sm text-slate-900 dark:text-white">
                Specimen Registry &amp; Barcodes
              </h2>
              <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                {diagnosticSamples.length} specimens
              </span>
            </div>

            <div className="space-y-2.5">
              {diagnosticSamples
                .filter((s) => branchFilter === 'ALL' || s.branchId === branchFilter)
                .map((s) => (
                  <div
                    key={s.id}
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="font-mono font-bold text-slate-900 dark:text-white">
                          {s.sampleId} · {s.barcodeValue}
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300">
                          {s.orderNumber} · {s.patientName} · Specimen: <strong>{s.sampleType}</strong>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Status: <strong>{s.collectionStatus}</strong> · Branch:{' '}
                          {getBranchName(s.branchId)}
                          {s.collectedByName ? ` · Collected by ${s.collectedByName}` : ''}
                        </div>
                      </div>
                      {canCollect && (
                        <button
                          type="button"
                          onClick={() => {
                            clearFeedback();
                            setSampleStatusTarget(s);
                            setNextSampleStatus(
                              s.collectionStatus === 'Collected'
                                ? 'Recollection Required'
                                : 'Collected'
                            );
                            setSampleStatusNotes('');
                          }}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Update Status
                        </button>
                      )}
                    </div>
                    {s.rejectionReason && (
                      <div className="text-[11px] text-rose-600 dark:text-rose-400">
                        Reason: {s.rejectionReason}
                      </div>
                    )}
                    {s.trackingHistory.length > 0 && (
                      <div className="bg-slate-50 dark:bg-slate-800/40 rounded p-2 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                        <div className="font-semibold flex items-center gap-1 text-[10px] uppercase text-slate-500">
                          <History className="w-3 h-3" />
                          <span>Tracking History ({s.trackingHistory.length})</span>
                        </div>
                        {s.trackingHistory.map((ev, idx) => (
                          <div key={idx} className="font-mono text-[10px]">
                            {formatDateTime(ev.timestamp)} · {ev.status} · {ev.actorName}
                            {ev.notes ? ` — ${ev.notes}` : ''}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: LAB PROCESSING WORKBENCH */}
      {activeTab === 'processing' && (
        <div className="space-y-4 text-xs">
          {!canProcessLab && (
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300">
              Only Admin, Pharmacist, or lab-authorized personnel (<code>labAuthorized</code> or
              Diagnostics &amp; Lab department) can enter laboratory measurements. Doctors review
              and verify results in Orders &amp; Doctor Verification.
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {diagnosticSamples
              .filter(
                (s) =>
                  s.collectionStatus === 'Collected' &&
                  (branchFilter === 'ALL' || s.branchId === branchFilter)
              )
              .map((sample) => {
                const res = resultsByOrderId.get(sample.orderId);
                return (
                  <div
                    key={sample.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono font-bold text-slate-900 dark:text-white">
                          {sample.sampleId} · {sample.barcodeValue}
                        </div>
                        <div className="font-semibold text-sm text-slate-800 dark:text-slate-100 mt-0.5">
                          {sample.patientName} · {sample.orderNumber}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {sample.sampleType} · Branch: {getBranchName(sample.branchId)}
                        </div>
                      </div>
                      <div className="text-right font-mono text-[11px]">
                        <div className="font-semibold text-teal-700 dark:text-teal-400">
                          {res ? res.processingStatus : 'Awaiting Bench Entry'}
                        </div>
                        <div className="text-slate-500">
                          {res ? res.verificationStatus : 'Unverified'}
                        </div>
                      </div>
                    </div>

                    {canProcessLab && (
                      <button
                        type="button"
                        onClick={() => openProcessWorkbench(sample)}
                        className="w-full py-2 px-3 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 text-white font-semibold cursor-pointer"
                      >
                        {res ? 'Update Lab Measurements' : 'Enter Lab Measurements'}
                      </button>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* TAB 4: TEST CATALOGUE & PACKAGES */}
      {activeTab === 'catalogue' && (
        <div className="space-y-5 text-xs">
          {/* Tests Section */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h2 className="font-bold text-sm text-slate-900 dark:text-white">
                  Diagnostic Test Catalogue ({diagnosticTests.length})
                </h2>
                <p className="text-[11px] text-slate-500">
                  Reference ranges remain unconfigured unless explicitly entered by clinical leadership.
                </p>
              </div>
              {(isAdmin || isDoctor || canProcessLab) && (
                <button
                  type="button"
                  onClick={openNewTestModal}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Diagnostic Test</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {diagnosticTests.map((test) => (
                <div
                  key={test.id}
                  className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-[11px] font-bold text-teal-700 dark:text-teal-400">
                        {test.testCode} · {test.category} · {test.sampleType}
                      </div>
                      <div className="font-bold text-sm text-slate-900 dark:text-white">
                        {test.name}
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-bold text-slate-900 dark:text-white">
                        {formatCurrency(test.price)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        GST {test.taxPercent}% · {test.turnaroundHours}h TAT
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    {test.description}
                  </p>
                  <div className="text-[11px] text-slate-500">
                    Parameters ({test.parameters.length}):{' '}
                    {test.parameters
                      .map(
                        (p) =>
                          `${p.name}${p.unit ? ` (${p.unit})` : ''} [${
                            p.referenceRangeConfigured ? 'Range Configured' : 'Unconfigured'
                          }]`
                      )
                      .join(', ')}
                  </div>
                  <div className="flex items-center justify-between pt-1 text-[11px]">
                    <span className="text-slate-500">
                      Branches: {test.branchIds.map(getBranchName).join(', ')} ·{' '}
                      {test.active ? 'Active' : 'Inactive'}
                    </span>
                    {(isAdmin || isDoctor || canProcessLab) && (
                      <button
                        type="button"
                        onClick={() => openEditTestModal(test)}
                        className="text-teal-600 dark:text-teal-400 font-semibold hover:underline cursor-pointer"
                      >
                        Edit Test
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Packages Section */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="font-bold text-sm text-slate-900 dark:text-white">
                Diagnostic Test Packages ({diagnosticPackages.length})
              </h2>
              {(isAdmin || isDoctor || canProcessLab) && (
                <button
                  type="button"
                  onClick={openNewPkgModal}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Test Package</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {diagnosticPackages.map((pkg) => (
                <div
                  key={pkg.id}
                  className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="font-mono text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                        {pkg.packageCode}
                      </div>
                      <div className="font-bold text-sm text-slate-900 dark:text-white">
                        {pkg.name}
                      </div>
                    </div>
                    <div className="font-mono font-bold text-slate-900 dark:text-white">
                      {formatCurrency(pkg.packagePrice)}
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    {pkg.description}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                    <span>
                      Includes {pkg.testIds.length} tests ·{' '}
                      {pkg.branchIds.map(getBranchName).join(', ')}
                    </span>
                    {(isAdmin || isDoctor || canProcessLab) && (
                      <button
                        type="button"
                        onClick={() => setEditingPkg({ ...pkg })}
                        className="text-teal-600 dark:text-teal-400 font-semibold hover:underline cursor-pointer"
                      >
                        Edit Package
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Printable Report Modal */}
      <DiagnosticReportPrintModal
        result={reportModalResult}
        order={reportModalOrder}
        isOpen={Boolean(reportModalResult)}
        onClose={() => {
          setReportModalResult(null);
          setReportModalOrder(null);
        }}
      />

      {/* Cancel Order Modal */}
      {cancelOrderTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-4 text-xs shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Cancel Diagnostic Order {cancelOrderTarget.orderNumber}
              </h3>
              <button
                type="button"
                onClick={() => !cancelBusy && setCancelOrderTarget(null)}
                className="cursor-pointer text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (cancelBusy) return;
                setCancelBusy(true);
                clearFeedback();
                try {
                  await cancelDiagnosticOrder({
                    orderId: cancelOrderTarget.id,
                    reason: cancelReason,
                  });
                  setBannerSuccess(
                    `Diagnostic order ${cancelOrderTarget.orderNumber} cancelled.`
                  );
                  setCancelOrderTarget(null);
                } catch (err: any) {
                  setBannerError(err?.message || 'Unable to cancel diagnostic order.');
                } finally {
                  setCancelBusy(false);
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="block font-semibold mb-1">Cancellation Reason *</label>
                <textarea
                  rows={3}
                  required
                  minLength={5}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Document clinical or administrative reason for cancelling this order"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCancelOrderTarget(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={cancelBusy}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {cancelBusy ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Collect Sample Modal */}
      {collectOrderTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-4 text-xs shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Collect Specimen · {collectOrderTarget.orderNumber}
              </h3>
              <button
                type="button"
                onClick={() => !collectBusy && setCollectOrderTarget(null)}
                className="cursor-pointer text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (collectBusy) return;
                setCollectBusy(true);
                clearFeedback();
                try {
                  const created = await collectDiagnosticSample({
                    orderId: collectOrderTarget.id,
                    sampleType: collectSampleType,
                    collectionStatus: 'Collected',
                    notes: collectNotes,
                  });
                  setBannerSuccess(
                    `Sample ${created.sampleId} (${created.barcodeValue}) collected.`
                  );
                  setCollectOrderTarget(null);
                } catch (err: any) {
                  setBannerError(err?.message || 'Unable to record sample collection.');
                } finally {
                  setCollectBusy(false);
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="block font-semibold mb-1">Specimen Type *</label>
                <select
                  value={collectSampleType}
                  onChange={(e) => setCollectSampleType(e.target.value as DiagnosticSampleType)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {DIAGNOSTIC_SAMPLE_TYPES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Collection Notes</label>
                <input
                  type="text"
                  value={collectNotes}
                  onChange={(e) => setCollectNotes(e.target.value)}
                  placeholder="e.g. Fasting EDTA vacutainer verified"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCollectOrderTarget(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={collectBusy}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {collectBusy ? 'Generating Barcode...' : 'Generate Barcode & Collect'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Sample Status Modal */}
      {sampleStatusTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-4 text-xs shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Update Specimen Status · {sampleStatusTarget.sampleId}
              </h3>
              <button
                type="button"
                onClick={() => !sampleStatusBusy && setSampleStatusTarget(null)}
                className="cursor-pointer text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (sampleStatusBusy) return;
                setSampleStatusBusy(true);
                clearFeedback();
                try {
                  await updateDiagnosticSampleStatus({
                    sampleId: sampleStatusTarget.id,
                    status: nextSampleStatus,
                    notes: sampleStatusNotes,
                  });
                  setBannerSuccess(
                    `Specimen ${sampleStatusTarget.sampleId} updated to ${nextSampleStatus}.`
                  );
                  setSampleStatusTarget(null);
                } catch (err: any) {
                  setBannerError(err?.message || 'Unable to update sample status.');
                } finally {
                  setSampleStatusBusy(false);
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="block font-semibold mb-1">Collection Status *</label>
                <select
                  value={nextSampleStatus}
                  onChange={(e) => setNextSampleStatus(e.target.value as DiagnosticSampleStatus)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="Collected">Collected</option>
                  <option value="Rejected">Rejected</option>
                  <option value="Recollection Required">Recollection Required</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Reason / Tracking Notes *</label>
                <textarea
                  rows={2}
                  required
                  minLength={3}
                  value={sampleStatusNotes}
                  onChange={(e) => setSampleStatusNotes(e.target.value)}
                  placeholder="Required for rejection/recollection tracking audit trail"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSampleStatusTarget(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sampleStatusBusy}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {sampleStatusBusy ? 'Saving...' : 'Save Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lab Result Processing Modal */}
      {processTargetSample && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl p-5 my-6 space-y-4 text-xs shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  Lab Result Entry · {processTargetSample.sampleId} ({processTargetSample.orderNumber})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Results remain Unverified until explicit Doctor verification.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !processBusy && setProcessTargetSample(null)}
                className="cursor-pointer text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (processBusy) return;
                setProcessBusy(true);
                clearFeedback();
                try {
                  await saveDiagnosticLabResult({
                    orderId: processTargetSample.orderId,
                    sampleId: processTargetSample.id,
                    processingStatus: processStatus,
                    rawEntries: processEntries.map((row) => ({
                      testId: row.testId,
                      testCode: row.testCode,
                      testName: row.testName,
                      parameterId: row.parameterId,
                      parameterName: row.parameterName,
                      value: row.value,
                      unit: row.unit,
                    })),
                    internalLabNotes: processInternalNotes,
                    reportSummaryNotes: processReportNotes,
                  });
                  setBannerSuccess(
                    `Lab measurements saved for ${processTargetSample.orderNumber} (${processStatus} · Unverified).`
                  );
                  setProcessTargetSample(null);
                } catch (err: any) {
                  setBannerError(err?.message || 'Unable to save lab result.');
                } finally {
                  setProcessBusy(false);
                }
              }}
              className="space-y-3 max-h-[70vh] overflow-y-auto pr-1"
            >
              <div>
                <label className="block font-semibold mb-1">Processing Status *</label>
                <select
                  value={processStatus}
                  onChange={(e) => setProcessStatus(e.target.value as LabProcessingStatus)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="Received">Received</option>
                  <option value="Processing">Processing</option>
                  <option value="Completed">Completed (Ready for Doctor Verification)</option>
                  <option value="Rejected">Rejected</option>
                </select>
              </div>

              <div className="space-y-2">
                {processEntries.map((row, idx) => (
                  <div
                    key={`${row.testId}-${row.parameterId}-${idx}`}
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 grid grid-cols-1 sm:grid-cols-3 gap-2 items-center"
                  >
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {row.parameterName}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500">
                        {row.testCode} · {row.refDisplay}
                      </div>
                    </div>
                    <input
                      type="text"
                      value={row.value}
                      onChange={(e) => {
                        const val = e.target.value;
                        setProcessEntries((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, value: val } : item))
                        );
                      }}
                      placeholder="Measured value"
                      className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded font-mono"
                    />
                    <input
                      type="text"
                      value={row.unit}
                      onChange={(e) => {
                        const val = e.target.value;
                        setProcessEntries((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, unit: val } : item))
                        );
                      }}
                      placeholder="Unit (e.g. mg/dL)"
                      className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded font-mono"
                    />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">
                    Internal Lab Notes (Staff-Only)
                  </label>
                  <textarea
                    rows={2}
                    value={processInternalNotes}
                    onChange={(e) => setProcessInternalNotes(e.target.value)}
                    placeholder="Analyzer QC / bench observations (hidden from patients)"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Report Technical Remarks</label>
                  <textarea
                    rows={2}
                    value={processReportNotes}
                    onChange={(e) => setProcessReportNotes(e.target.value)}
                    placeholder="Optional factual specimen remarks"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setProcessTargetSample(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processBusy}
                  className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {processBusy ? 'Saving Results...' : 'Save Lab Results (Unverified)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Doctor Amendment Modal */}
      {amendTargetResult && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl p-5 my-6 space-y-4 text-xs shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  Amend Verified Lab Report · {amendTargetResult.orderNumber}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Prior Revision #{amendTargetResult.revisionNumber} will be preserved in audit history.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !amendBusy && setAmendTargetResult(null)}
                className="cursor-pointer text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (amendBusy) return;
                setAmendBusy(true);
                clearFeedback();
                try {
                  await amendDiagnosticResult({
                    resultId: amendTargetResult.id,
                    updatedEntries: amendEntries,
                    reason: amendReason,
                    reportSummaryNotes: amendReportNotes,
                    reverifyImmediately: amendReverify,
                  });
                  setBannerSuccess(
                    `Amended result for ${amendTargetResult.orderNumber} (Revision #${(amendTargetResult.revisionNumber || 1) + 1}).`
                  );
                  setAmendTargetResult(null);
                } catch (err: any) {
                  setBannerError(err?.message || 'Unable to amend result.');
                } finally {
                  setAmendBusy(false);
                }
              }}
              className="space-y-3 max-h-[70vh] overflow-y-auto pr-1"
            >
              <div>
                <label className="block font-semibold mb-1">Amendment Reason *</label>
                <input
                  type="text"
                  required
                  minLength={5}
                  value={amendReason}
                  onChange={(e) => setAmendReason(e.target.value)}
                  placeholder="Document clinical or transcription correction reason"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="space-y-2">
                {amendEntries.map((row, idx) => (
                  <div
                    key={`${row.testId}-${row.parameterId}-${idx}`}
                    className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-3 gap-2 items-center"
                  >
                    <div className="font-semibold">
                      {row.parameterName}{' '}
                      <span className="font-mono text-[10px] text-slate-500">({row.testCode})</span>
                    </div>
                    <input
                      type="text"
                      value={row.value}
                      onChange={(e) => {
                        const val = e.target.value;
                        setAmendEntries((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, value: val } : item))
                        );
                      }}
                      className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border rounded font-mono"
                    />
                    <input
                      type="text"
                      value={row.unit}
                      onChange={(e) => {
                        const val = e.target.value;
                        setAmendEntries((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, unit: val } : item))
                        );
                      }}
                      className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border rounded font-mono"
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="block font-semibold mb-1">Updated Report Remarks</label>
                <textarea
                  rows={2}
                  value={amendReportNotes}
                  onChange={(e) => setAmendReportNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <label className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={amendReverify}
                  onChange={(e) => setAmendReverify(e.target.checked)}
                />
                <span>Re-verify immediately under Dr. {currentUser?.name}</span>
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAmendTargetResult(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={amendBusy}
                  className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {amendBusy ? 'Saving Revision...' : 'Save Revision'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Diagnostic Test Catalogue Modal */}
      {editingTest && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl p-5 my-6 space-y-4 text-xs shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                {editingTest.id ? 'Edit Diagnostic Test' : 'Add Diagnostic Test'}
              </h3>
              <button
                type="button"
                onClick={() => !testSaving && setEditingTest(null)}
                className="cursor-pointer text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (testSaving) return;
                setTestSaving(true);
                clearFeedback();
                try {
                  await saveDiagnosticTest({
                    ...(editingTest.id ? { id: editingTest.id } : {}),
                    testCode: editingTest.testCode || '',
                    name: editingTest.name || '',
                    category: editingTest.category || 'General',
                    description: editingTest.description || '',
                    sampleType: (editingTest.sampleType || 'Blood') as DiagnosticSampleType,
                    preparationInstructions: editingTest.preparationInstructions || '',
                    turnaroundHours: Number(editingTest.turnaroundHours || 4),
                    price: Number(editingTest.price || 0),
                    taxPercent: Number(editingTest.taxPercent || 0),
                    active: editingTest.active !== false,
                    branchIds: editingTest.branchIds || [],
                    parameters: testParamsDraft,
                  });
                  setBannerSuccess(`Saved diagnostic test ${editingTest.testCode}.`);
                  setEditingTest(null);
                } catch (err: any) {
                  setBannerError(err?.message || 'Unable to save diagnostic test.');
                } finally {
                  setTestSaving(false);
                }
              }}
              className="space-y-3 max-h-[75vh] overflow-y-auto pr-1"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">Test Code *</label>
                  <input
                    type="text"
                    required
                    value={editingTest.testCode || ''}
                    onChange={(e) =>
                      setEditingTest((prev) => ({ ...prev, testCode: e.target.value }))
                    }
                    placeholder="CBC-01"
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border rounded font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">Test Name *</label>
                  <input
                    type="text"
                    required
                    value={editingTest.name || ''}
                    onChange={(e) => setEditingTest((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="Complete Blood Count"
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border rounded"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">Category *</label>
                  <input
                    type="text"
                    required
                    value={editingTest.category || ''}
                    onChange={(e) =>
                      setEditingTest((prev) => ({ ...prev, category: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Sample Type *</label>
                  <select
                    value={editingTest.sampleType || 'Blood'}
                    onChange={(e) =>
                      setEditingTest((prev) => ({
                        ...prev,
                        sampleType: e.target.value as DiagnosticSampleType,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border rounded"
                  >
                    {DIAGNOSTIC_SAMPLE_TYPES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Price (₹) *</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={editingTest.price ?? 0}
                    onChange={(e) =>
                      setEditingTest((prev) => ({ ...prev, price: Number(e.target.value) }))
                    }
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">GST %</label>
                  <input
                    type="number"
                    min={0}
                    max={28}
                    step="0.01"
                    value={editingTest.taxPercent ?? 0}
                    onChange={(e) =>
                      setEditingTest((prev) => ({ ...prev, taxPercent: Number(e.target.value) }))
                    }
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border rounded font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">Turnaround Hours *</label>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    required
                    value={editingTest.turnaroundHours ?? 6}
                    onChange={(e) =>
                      setEditingTest((prev) => ({
                        ...prev,
                        turnaroundHours: Number(e.target.value),
                      }))
                    }
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Preparation Instructions</label>
                  <input
                    type="text"
                    value={editingTest.preparationInstructions || ''}
                    onChange={(e) =>
                      setEditingTest((prev) => ({
                        ...prev,
                        preparationInstructions: e.target.value,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border rounded"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Description</label>
                <input
                  type="text"
                  value={editingTest.description || ''}
                  onChange={(e) =>
                    setEditingTest((prev) => ({ ...prev, description: e.target.value }))
                  }
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border rounded"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Branch Availability *</label>
                <div className="flex flex-wrap gap-3">
                  {branches.map((b) => {
                    const checked = (editingTest.branchIds || []).includes(b.id);
                    return (
                      <label key={b.id} className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...(editingTest.branchIds || []), b.id]
                              : (editingTest.branchIds || []).filter((id) => id !== b.id);
                            setEditingTest((prev) => ({ ...prev, branchIds: next }));
                          }}
                        />
                        <span>{b.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Parameters */}
              <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold">Measured Parameters</span>
                  <button
                    type="button"
                    onClick={() =>
                      setTestParamsDraft((prev) => [
                        ...prev,
                        {
                          parameterId: `param_${Date.now()}`,
                          name: '',
                          unit: '',
                          referenceRangeConfigured: false,
                        },
                      ])
                    }
                    className="text-teal-600 dark:text-teal-400 font-semibold hover:underline cursor-pointer"
                  >
                    + Add Parameter
                  </button>
                </div>
                {testParamsDraft.map((param, idx) => (
                  <div
                    key={param.parameterId}
                    className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 space-y-2"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        value={param.name}
                        onChange={(e) => {
                          const val = e.target.value;
                          setTestParamsDraft((prev) =>
                            prev.map((p, i) => (i === idx ? { ...p, name: val } : p))
                          );
                        }}
                        placeholder="Parameter name"
                        className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border rounded"
                      />
                      <input
                        type="text"
                        value={param.unit || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setTestParamsDraft((prev) =>
                            prev.map((p, i) => (i === idx ? { ...p, unit: val } : p))
                          );
                        }}
                        placeholder="Unit (optional)"
                        className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border rounded font-mono"
                      />
                    </div>

                    <label className="flex items-center gap-2 cursor-pointer text-[11px]">
                      <input
                        type="checkbox"
                        checked={param.referenceRangeConfigured}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setTestParamsDraft((prev) =>
                            prev.map((p, i) =>
                              i === idx ? { ...p, referenceRangeConfigured: checked } : p
                            )
                          );
                        }}
                      />
                      <span>Explicitly configure laboratory reference range</span>
                    </label>

                    {param.referenceRangeConfigured && (
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="number"
                          step="any"
                          value={param.refMin ?? ''}
                          onChange={(e) => {
                            const val = e.target.value === '' ? undefined : Number(e.target.value);
                            setTestParamsDraft((prev) =>
                              prev.map((p, i) => (i === idx ? { ...p, refMin: val } : p))
                            );
                          }}
                          placeholder="Min"
                          className="px-2 py-1 bg-slate-50 dark:bg-slate-800 border rounded font-mono"
                        />
                        <input
                          type="number"
                          step="any"
                          value={param.refMax ?? ''}
                          onChange={(e) => {
                            const val = e.target.value === '' ? undefined : Number(e.target.value);
                            setTestParamsDraft((prev) =>
                              prev.map((p, i) => (i === idx ? { ...p, refMax: val } : p))
                            );
                          }}
                          placeholder="Max"
                          className="px-2 py-1 bg-slate-50 dark:bg-slate-800 border rounded font-mono"
                        />
                        <input
                          type="text"
                          value={param.refText || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTestParamsDraft((prev) =>
                              prev.map((p, i) => (i === idx ? { ...p, refText: val } : p))
                            );
                          }}
                          placeholder="Or text range"
                          className="px-2 py-1 bg-slate-50 dark:bg-slate-800 border rounded"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingTest.active !== false}
                  onChange={(e) =>
                    setEditingTest((prev) => ({ ...prev, active: e.target.checked }))
                  }
                />
                <span>Active in ordering catalogue</span>
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingTest(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={testSaving}
                  className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {testSaving ? 'Saving...' : 'Save Test'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Diagnostic Package Modal */}
      {editingPkg && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-5 space-y-4 text-xs shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                {editingPkg.id ? 'Edit Diagnostic Package' : 'Add Diagnostic Package'}
              </h3>
              <button
                type="button"
                onClick={() => !pkgSaving && setEditingPkg(null)}
                className="cursor-pointer text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (pkgSaving) return;
                setPkgSaving(true);
                clearFeedback();
                try {
                  await saveDiagnosticPackage({
                    ...(editingPkg.id ? { id: editingPkg.id } : {}),
                    packageCode: editingPkg.packageCode || '',
                    name: editingPkg.name || '',
                    description: editingPkg.description || '',
                    testIds: editingPkg.testIds || [],
                    packagePrice: Number(editingPkg.packagePrice || 0),
                    taxPercent: Number(editingPkg.taxPercent || 0),
                    active: editingPkg.active !== false,
                    branchIds: editingPkg.branchIds || [],
                  });
                  setBannerSuccess(`Saved package ${editingPkg.packageCode}.`);
                  setEditingPkg(null);
                } catch (err: any) {
                  setBannerError(err?.message || 'Unable to save package.');
                } finally {
                  setPkgSaving(false);
                }
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">Package Code *</label>
                  <input
                    type="text"
                    required
                    value={editingPkg.packageCode || ''}
                    onChange={(e) =>
                      setEditingPkg((prev) => ({ ...prev, packageCode: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Package Price (₹) *</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={editingPkg.packagePrice ?? 0}
                    onChange={(e) =>
                      setEditingPkg((prev) => ({
                        ...prev,
                        packagePrice: Number(e.target.value),
                      }))
                    }
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border rounded font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Package Name *</label>
                <input
                  type="text"
                  required
                  value={editingPkg.name || ''}
                  onChange={(e) => setEditingPkg((prev) => ({ ...prev, name: e.target.value }))}
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border rounded"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Included Tests *</label>
                <div className="max-h-36 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-lg p-2 space-y-1">
                  {diagnosticTests.map((t) => {
                    const checked = (editingPkg.testIds || []).includes(t.id);
                    return (
                      <label key={t.id} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...(editingPkg.testIds || []), t.id]
                              : (editingPkg.testIds || []).filter((id) => id !== t.id);
                            setEditingPkg((prev) => ({ ...prev, testIds: next }));
                          }}
                        />
                        <span>
                          {t.testCode} · {t.name}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingPkg(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pkgSaving}
                  className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {pkgSaving ? 'Saving...' : 'Save Package'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
