import React, { useMemo, useState } from 'react';
import {
  ShoppingCart,
  Plus,
  Search,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
  Upload,
  Download,
  PackageCheck,
  TrendingUp,
  Building2,
  ShieldCheck,
  Sliders,
  ArrowRight,
  Edit3,
  MessageSquareWarning,
  Info,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  ProcurementCategory,
  ProcurementPriority,
  ProcurementQuotationRecord,
  ProcurementRequestRecord,
  ProcurementRequestStatus,
  PurchaseOrder,
  ReorderSuggestionItem,
  VendorObservationOutcome,
  VendorObservationType,
} from '../types/clinic';
import {
  PROCUREMENT_CATEGORIES,
  PROCUREMENT_PRIORITIES,
  PROCUREMENT_REQUEST_STATUSES,
  VENDOR_OBSERVATION_TYPES,
  canActorConvertApprovedRequestToPo,
  canActorManageProcurementBudgetsOrPolicies,
  compareSupplierQuotations,
  isProcurementRequestCategoryAllowedForRole,
  resolveApprovalPolicyForBranch,
} from '../lib/procurement';
import { fromPaise, toPaise } from '../lib/financeMath';
import { resolveRecordBranchId } from '../lib/branchIsolation';

type WorkspaceTab =
  | 'overview'
  | 'requests'
  | 'reorder'
  | 'quotations'
  | 'deliveries'
  | 'vendors';

const formatInr = (paise: number): string =>
  `₹${fromPaise(paise).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const statusBadgeClass = (status: ProcurementRequestStatus): string => {
  switch (status) {
    case 'Draft':
      return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
    case 'Submitted':
      return 'bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300';
    case 'Under Review':
      return 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300';
    case 'Approved':
      return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300';
    case 'Ordered':
      return 'bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300';
    case 'Partially Received':
      return 'bg-violet-50 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300';
    case 'Completed':
      return 'bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300';
    case 'Rejected':
      return 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300';
    case 'Cancelled':
      return 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400';
    default:
      return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
  }
};

const priorityBadgeClass = (priority: ProcurementPriority): string => {
  switch (priority) {
    case 'Urgent':
      return 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300';
    case 'High':
      return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300';
    case 'Normal':
      return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
    case 'Low':
    default:
      return 'bg-slate-50 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400';
  }
};

interface DraftLineItem {
  medicineId?: string;
  assetId?: string;
  itemName: string;
  unit: string;
  requestedQuantity: number;
  unitEstimateInr: string;
  specifications: string;
}

interface GrnLineInput {
  medicineId: string;
  medicineName: string;
  orderedQty: number;
  alreadyReceivedQty: number;
  remainingQty: number;
  receiveNowQty: number;
  freeQty: number;
  batchNumber: string;
  expiryDate: string;
  purchaseRate: number;
  mrp: number;
  sellingPrice: number;
}

export const ProcurementPage: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    branches,
    activeBranchId,
    setActiveBranchId,
    departments,
    medicines,
    suppliers,
    purchases,
    purchaseReceipts,
    purchaseReturns,
    clinicAssets,
    maintenanceRequests,
    canPerform,
    procurementRequests,
    procurementQuotations,
    procurementApprovalPolicies,
    procurementBudgets,
    vendorPerformanceObservations,
    getProcurementReorderSuggestions,
    createProcurementRequest,
    submitProcurementDraft,
    amendProcurementRequest,
    reviewOrApproveProcurementRequest,
    recordOrReviseProcurementQuotation,
    downloadProcurementQuotationDocument,
    selectProcurementQuotation,
    convertApprovedRequestToPurchaseOrder,
    saveProcurementApprovalPolicy,
    saveProcurementBudgetConfig,
    recordVendorPerformanceObservation,
    getVendorPerformanceSummaries,
    getProcurementDashboardMetrics,
    receiveGoods,
  } = useData();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [branchScope, setBranchScope] = useState<string>(
    currentUser?.role === 'Admin' ? 'ALL' : activeBranchId || 'branch-main'
  );
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Requests tab filters & selection
  const [reqSearch, setReqSearch] = useState('');
  const [reqStatusFilter, setReqStatusFilter] = useState<'ALL' | ProcurementRequestStatus>('ALL');
  const [reqCategoryFilter, setReqCategoryFilter] = useState<'ALL' | ProcurementCategory>('ALL');
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(
    procurementRequests[0]?.id || null
  );

  // Reorder tab filters
  const [reorderOnlyAlerts, setReorderOnlyAlerts] = useState(true);
  const [reorderSearch, setReorderSearch] = useState('');

  // Quotations tab selection
  const [quoteFilterRequestId, setQuoteFilterRequestId] = useState<string>('ALL');

  // Create/Amend Request Modal state
  const [isReqModalOpen, setIsReqModalOpen] = useState(false);
  const [editingRequestForAmend, setEditingRequestForAmend] =
    useState<ProcurementRequestRecord | null>(null);
  const [reqBranchId, setReqBranchId] = useState<string>(activeBranchId || 'branch-main');
  const [reqDepartment, setReqDepartment] = useState<string>('Pharmacy');
  const [reqCategory, setReqCategory] = useState<ProcurementCategory>(
    currentUser?.role === 'Doctor'
      ? 'Medical Supplies'
      : currentUser?.role === 'Receptionist'
      ? 'General Clinic Consumables'
      : 'Medicines'
  );
  const [reqTitle, setReqTitle] = useState('');
  const [reqJustification, setReqJustification] = useState('');
  const [reqRequiredByDate, setReqRequiredByDate] = useState(
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );
  const [reqPriority, setReqPriority] = useState<ProcurementPriority>('Normal');
  const [reqLinkedAssetId, setReqLinkedAssetId] = useState<string>('');
  const [reqLinkedMaintId, setReqLinkedMaintId] = useState<string>('');
  const [reqAmendNote, setReqAmendNote] = useState('');
  const [reqItems, setReqItems] = useState<DraftLineItem[]>([
    { itemName: '', unit: 'Box', requestedQuantity: 1, unitEstimateInr: '0', specifications: '' },
  ]);
  const [isSavingReq, setIsSavingReq] = useState(false);

  // Decision / Review Modal state
  const [decisionModal, setDecisionModal] = useState<{
    request: ProcurementRequestRecord;
    decision: 'Moved to Review' | 'Approved' | 'Rejected' | 'Amendment Requested' | 'Cancelled';
  } | null>(null);
  const [decisionReason, setDecisionReason] = useState('');

  // PO Conversion Modal state
  const [poModalRequest, setPoModalRequest] = useState<ProcurementRequestRecord | null>(null);
  const [poSupplierId, setPoSupplierId] = useState('');
  const [poQuotationId, setPoQuotationId] = useState('');
  const [poExpectedDate, setPoExpectedDate] = useState(
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );
  const [poPaymentStatus, setPoPaymentStatus] = useState<PurchaseOrder['paymentStatus']>('Credit');
  const [poNotes, setPoNotes] = useState('');

  // Quotation Modal state
  const [quoteModalState, setQuoteModalState] = useState<{
    requestId: string;
    editingQuotation?: ProcurementQuotationRecord;
  } | null>(null);
  const [qSupplierId, setQSupplierId] = useState('');
  const [qItemSummary, setQItemSummary] = useState('');
  const [qQty, setQQty] = useState(1);
  const [qUnit, setQUnit] = useState('Unit');
  const [qUnitPriceInr, setQUnitPriceInr] = useState('0');
  const [qShippingInr, setQShippingInr] = useState('0');
  const [qLeadDays, setQLeadDays] = useState(5);
  const [qValidUntil, setQValidUntil] = useState(
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  );
  const [qWarrantyTerms, setQWarrantyTerms] = useState('');
  const [qPaymentTerms, setQPaymentTerms] = useState('Net 30 days');
  const [qNotes, setQNotes] = useState('');
  const [qChangeNote, setQChangeNote] = useState('');
  const [qFile, setQFile] = useState<File | null>(null);

  // Partial/Full GRN Modal state
  const [grnModalPo, setGrnModalPo] = useState<PurchaseOrder | null>(null);
  const [grnSupplierInvoiceNumber, setGrnSupplierInvoiceNumber] = useState('');
  const [grnReceivedDate, setGrnReceivedDate] = useState(new Date().toISOString().slice(0, 10));
  const [grnLines, setGrnLines] = useState<GrnLineInput[]>([]);

  // Vendor Observation Modal state
  const [isObsModalOpen, setIsObsModalOpen] = useState(false);
  const [obsSupplierId, setObsSupplierId] = useState('');
  const [obsBranchId, setObsBranchId] = useState(activeBranchId || 'branch-main');
  const [obsPoId, setObsPoId] = useState('');
  const [obsReceiptId, setObsReceiptId] = useState('');
  const [obsReturnId, setObsReturnId] = useState('');
  const [obsType, setObsType] = useState<VendorObservationType>('Delivery Timing');
  const [obsOutcome, setObsOutcome] = useState<VendorObservationOutcome>('Positive');
  const [obsDeliveredOnTime, setObsDeliveredOnTime] = useState<'yes' | 'no' | 'na'>('yes');
  const [obsDelayDays, setObsDelayDays] = useState('0');
  const [obsAcceptedQty, setObsAcceptedQty] = useState('');
  const [obsRejectedQty, setObsRejectedQty] = useState('0');
  const [obsNotes, setObsNotes] = useState('');

  // Budget Modal state
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [budBranchId, setBudBranchId] = useState(activeBranchId || 'branch-main');
  const [budDepartment, setBudDepartment] = useState('Pharmacy');
  const [budPeriodLabel, setBudPeriodLabel] = useState('2026-Q4');
  const [budStart, setBudStart] = useState('2026-10-01');
  const [budEnd, setBudEnd] = useState('2026-12-31');
  const [budAmountInr, setBudAmountInr] = useState('100000');
  const [budThresholdPct, setBudThresholdPct] = useState(80);
  const [budNotes, setBudNotes] = useState('');

  // Policy edit state
  const activeGlobalPolicy = useMemo(
    () => resolveApprovalPolicyForBranch(procurementApprovalPolicies, activeBranchId || 'ALL'),
    [procurementApprovalPolicies, activeBranchId]
  );
  const [polSepDuties, setPolSepDuties] = useState(activeGlobalPolicy.requireSeparationOfDuties);
  const [polAllowAcct, setPolAllowAcct] = useState(activeGlobalPolicy.allowAccountantApproval);
  const [polAcctLimitInr, setPolAcctLimitInr] = useState(
    String(fromPaise(activeGlobalPolicy.standardApprovalLimitPaise))
  );
  const [polQuoteThresholdInr, setPolQuoteThresholdInr] = useState(
    String(fromPaise(activeGlobalPolicy.requireQuotationAbovePaise))
  );

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const effectiveBranchForReorder =
    branchScope === 'ALL' ? activeBranchId || branches[0]?.id || 'branch-main' : branchScope;

  const dashboardMetrics = useMemo(
    () =>
      getProcurementDashboardMetrics({
        branchScope,
        referenceDate: todayIso,
      }),
    [getProcurementDashboardMetrics, branchScope, todayIso]
  );

  const reorderSuggestions = useMemo(
    () =>
      getProcurementReorderSuggestions({
        branchId: effectiveBranchForReorder,
        referenceDate: todayIso,
      }),
    [getProcurementReorderSuggestions, effectiveBranchForReorder, todayIso]
  );

  const filteredReorderSuggestions = useMemo(() => {
    const q = reorderSearch.trim().toLowerCase();
    return reorderSuggestions.filter((item) => {
      if (reorderOnlyAlerts && item.suggestedReorderQty <= 0 && item.expiringSoonUsableStock <= 0) {
        return false;
      }
      if (!q) return true;
      return (
        item.medicineName.toLowerCase().includes(q) ||
        item.genericName.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [reorderSuggestions, reorderOnlyAlerts, reorderSearch]);

  const filteredRequests = useMemo(() => {
    const q = reqSearch.trim().toLowerCase();
    return procurementRequests.filter((r) => {
      if (branchScope !== 'ALL' && r.branchId !== branchScope) return false;
      if (reqStatusFilter !== 'ALL' && r.status !== reqStatusFilter) return false;
      if (reqCategoryFilter !== 'ALL' && r.category !== reqCategoryFilter) return false;
      if (!q) return true;
      return (
        r.requestCode.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.department.toLowerCase().includes(q) ||
        r.requesterName.toLowerCase().includes(q) ||
        (r.linkedPurchaseOrderNumber || '').toLowerCase().includes(q)
      );
    });
  }, [procurementRequests, branchScope, reqStatusFilter, reqCategoryFilter, reqSearch]);

  const selectedRequest = useMemo(
    () =>
      filteredRequests.find((r) => r.id === selectedRequestId) ||
      procurementRequests.find((r) => r.id === selectedRequestId) ||
      filteredRequests[0] ||
      null,
    [filteredRequests, procurementRequests, selectedRequestId]
  );

  const selectedRequestQuotations = useMemo(() => {
    if (!selectedRequest) return [];
    return compareSupplierQuotations(procurementQuotations, selectedRequest.id);
  }, [procurementQuotations, selectedRequest]);

  const vendorSummaries = useMemo(
    () => getVendorPerformanceSummaries(),
    [getVendorPerformanceSummaries]
  );

  const scopedPurchases = useMemo(
    () =>
      purchases.filter((po) =>
        branchScope === 'ALL' ? true : resolveRecordBranchId(po.branchId) === branchScope
      ),
    [purchases, branchScope]
  );

  const activeSuppliers = useMemo(
    () => suppliers.filter((s) => s.status === 'Active'),
    [suppliers]
  );

  const accessibleBranches = useMemo(() => {
    if (currentUser?.role === 'Admin') return branches;
    const allowed = new Set(
      [currentUser?.branchId, ...(currentUser?.branchIds || [])].filter(Boolean) as string[]
    );
    return branches.filter((b) => allowed.size === 0 || allowed.has(b.id));
  }, [branches, currentUser]);

  const getBranchName = (bId: string) => branches.find((b) => b.id === bId)?.name || bId;

  const openNewRequestModal = (prefillFromReorder?: ReorderSuggestionItem) => {
    setEditingRequestForAmend(null);
    setReqBranchId(
      prefillFromReorder?.branchId ||
        (branchScope === 'ALL' ? activeBranchId || 'branch-main' : branchScope)
    );
    setReqDepartment(prefillFromReorder ? 'Pharmacy' : currentUser?.department || 'Pharmacy');
    const defaultCat: ProcurementCategory = prefillFromReorder
      ? 'Medicines'
      : currentUser?.role === 'Doctor'
      ? 'Medical Supplies'
      : currentUser?.role === 'Receptionist'
      ? 'General Clinic Consumables'
      : 'Medicines';
    setReqCategory(defaultCat);
    setReqTitle(
      prefillFromReorder
        ? `Reorder Planning: ${prefillFromReorder.medicineName}`
        : ''
    );
    setReqJustification(
      prefillFromReorder
        ? `Usable stock (${prefillFromReorder.currentUsableStock}) vs reorder level (${prefillFromReorder.reorderLevel}); net of pending POs (${prefillFromReorder.pendingOpenPoQty}).`
        : ''
    );
    setReqPriority(
      prefillFromReorder && prefillFromReorder.currentUsableStock === 0 ? 'High' : 'Normal'
    );
    setReqLinkedAssetId('');
    setReqLinkedMaintId('');
    setReqAmendNote('');
    setReqItems(
      prefillFromReorder
        ? [
            {
              medicineId: prefillFromReorder.medicineId,
              itemName: prefillFromReorder.medicineName,
              unit: prefillFromReorder.unit || 'Unit',
              requestedQuantity: Math.max(1, prefillFromReorder.suggestedReorderQty),
              unitEstimateInr: String(fromPaise(prefillFromReorder.lastPurchasePricePaise)),
              specifications: prefillFromReorder.soonestUsableExpiryDate
                ? `Soonest usable FEFO batch expires ${prefillFromReorder.soonestUsableExpiryDate}`
                : '',
            },
          ]
        : [
            {
              itemName: '',
              unit: 'Box',
              requestedQuantity: 1,
              unitEstimateInr: '0',
              specifications: '',
            },
          ]
    );
    setIsReqModalOpen(true);
  };

  const openAmendRequestModal = (req: ProcurementRequestRecord) => {
    setEditingRequestForAmend(req);
    setReqBranchId(req.branchId);
    setReqDepartment(req.department);
    setReqCategory(req.category);
    setReqTitle(req.title);
    setReqJustification(req.justification);
    setReqRequiredByDate(req.requiredByDate);
    setReqPriority(req.priority);
    setReqLinkedAssetId(req.linkedAssetId || '');
    setReqLinkedMaintId(req.linkedMaintenanceRequestId || '');
    setReqAmendNote('');
    setReqItems(
      req.items.map((it) => ({
        medicineId: it.medicineId,
        assetId: it.assetId,
        itemName: it.itemName,
        unit: it.unit,
        requestedQuantity: it.requestedQuantity,
        unitEstimateInr: String(fromPaise(it.unitEstimatePaise)),
        specifications: it.specifications || '',
      }))
    );
    setIsReqModalOpen(true);
  };

  const handleSaveRequest = async (saveAsDraft: boolean) => {
    try {
      setIsSavingReq(true);
      const parsedItems = reqItems.map((it) => ({
        medicineId: it.medicineId,
        assetId: it.assetId,
        itemName: it.itemName,
        unit: it.unit,
        requestedQuantity: Number(it.requestedQuantity),
        unitEstimatePaise: toPaise(Number(it.unitEstimateInr || 0)),
        specifications: it.specifications || undefined,
      }));
      if (editingRequestForAmend) {
        const updated = await amendProcurementRequest({
          requestId: editingRequestForAmend.id,
          title: reqTitle,
          justification: reqJustification,
          requiredByDate: reqRequiredByDate,
          priority: reqPriority,
          items: parsedItems,
          changeNote: reqAmendNote,
        });
        setSelectedRequestId(updated.id);
        setFeedbackBanner({
          type: 'success',
          text: `Amended procurement request ${updated.requestCode}.`,
        });
      } else {
        const created = await createProcurementRequest({
          branchId: reqBranchId,
          department: reqDepartment,
          category: reqCategory,
          title: reqTitle,
          justification: reqJustification,
          requiredByDate: reqRequiredByDate,
          priority: reqPriority,
          items: parsedItems,
          linkedAssetId: reqLinkedAssetId || undefined,
          linkedMaintenanceRequestId: reqLinkedMaintId || undefined,
          saveAsDraft,
        });
        setSelectedRequestId(created.id);
        setFeedbackBanner({
          type: 'success',
          text: `${created.requestCode} saved as ${created.status}.`,
        });
      }
      setIsReqModalOpen(false);
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save procurement request.',
      });
    } finally {
      setIsSavingReq(false);
    }
  };

  const handleSubmitDraft = async (req: ProcurementRequestRecord) => {
    try {
      const updated = await submitProcurementDraft(req.id);
      setSelectedRequestId(updated.id);
      setFeedbackBanner({
        type: 'success',
        text: `Submitted ${updated.requestCode} for procurement review.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit draft.',
      });
    }
  };

  const handleConfirmDecision = async () => {
    if (!decisionModal) return;
    try {
      const updated = await reviewOrApproveProcurementRequest({
        requestId: decisionModal.request.id,
        decision: decisionModal.decision,
        reasonOrRemarks: decisionReason,
      });
      setSelectedRequestId(updated.id);
      setDecisionModal(null);
      setDecisionReason('');
      setFeedbackBanner({
        type: 'success',
        text: `${updated.requestCode} updated to ${updated.status}.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Action blocked by approval governance.',
      });
    }
  };

  const openQuotationModal = (request: ProcurementRequestRecord, editing?: ProcurementQuotationRecord) => {
    setQuoteModalState({ requestId: request.id, editingQuotation: editing });
    if (editing) {
      setQSupplierId(editing.supplierId);
      setQItemSummary(editing.itemSummary);
      setQQty(editing.quantity);
      setQUnit(editing.unit);
      setQUnitPriceInr(String(fromPaise(editing.unitPricePaise)));
      setQShippingInr(String(fromPaise(editing.shippingPaise)));
      setQLeadDays(editing.estimatedDeliveryDays);
      setQValidUntil(editing.validUntil);
      setQWarrantyTerms(editing.warrantyTerms || '');
      setQPaymentTerms(editing.paymentTerms || '');
      setQNotes(editing.notes || '');
      setQChangeNote('');
    } else {
      setQSupplierId(activeSuppliers[0]?.id || '');
      setQItemSummary(request.title);
      setQQty(request.items.reduce((s, i) => s + i.requestedQuantity, 0) || 1);
      setQUnit(request.items[0]?.unit || 'Unit');
      setQUnitPriceInr('0');
      setQShippingInr('0');
      setQLeadDays(5);
      setQValidUntil(new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
      setQWarrantyTerms('');
      setQPaymentTerms('Net 30 days');
      setQNotes('');
      setQChangeNote('');
    }
    setQFile(null);
  };

  const handleSaveQuotation = async () => {
    if (!quoteModalState) return;
    try {
      const saved = await recordOrReviseProcurementQuotation({
        requestId: quoteModalState.requestId,
        supplierId: qSupplierId,
        editingQuotationId: quoteModalState.editingQuotation?.id,
        itemSummary: qItemSummary,
        quantity: Number(qQty),
        unit: qUnit,
        unitPricePaise: toPaise(Number(qUnitPriceInr || 0)),
        shippingPaise: toPaise(Number(qShippingInr || 0)),
        estimatedDeliveryDays: Number(qLeadDays),
        validUntil: qValidUntil,
        warrantyTerms: qWarrantyTerms || undefined,
        paymentTerms: qPaymentTerms || undefined,
        notes: qNotes || undefined,
        file: qFile || undefined,
        changeNote: qChangeNote || undefined,
      });
      setQuoteModalState(null);
      setFeedbackBanner({
        type: 'success',
        text: `Saved quotation ${saved.quotationCode} v${saved.versionNumber} from ${saved.supplierName}.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save quotation.',
      });
    }
  };

  const handleDownloadQuotationDoc = async (quotationId: string) => {
    try {
      const res = await downloadProcurementQuotationDocument(quotationId);
      const buffer = new ArrayBuffer(res.bytes.byteLength);
      new Uint8Array(buffer).set(res.bytes);
      const blob = new Blob([buffer], { type: res.mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.sanitizedFilename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setFeedbackBanner({
        type: 'success',
        text: `Downloaded ${res.sanitizedFilename} (${res.sha256Verified ? 'SHA-256 verified' : 'saved'}).`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to download attachment.',
      });
    }
  };

  const openPoModal = (req: ProcurementRequestRecord) => {
    setPoModalRequest(req);
    setPoSupplierId(req.selectedSupplierId || activeSuppliers[0]?.id || '');
    setPoQuotationId(req.selectedQuotationId || '');
    setPoExpectedDate(req.requiredByDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
    setPoPaymentStatus('Credit');
    setPoNotes('');
  };

  const handleConvertPo = async () => {
    if (!poModalRequest) return;
    try {
      const { purchaseOrder, updatedRequest } = await convertApprovedRequestToPurchaseOrder({
        requestId: poModalRequest.id,
        supplierId: poSupplierId,
        quotationId: poQuotationId || undefined,
        expectedDeliveryDate: poExpectedDate,
        paymentStatus: poPaymentStatus,
        notes: poNotes || undefined,
      });
      setPoModalRequest(null);
      setSelectedRequestId(updatedRequest.id);
      setFeedbackBanner({
        type: 'success',
        text: `Generated ${purchaseOrder.orderNumber} from ${updatedRequest.requestCode}.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to convert request to Purchase Order.',
      });
    }
  };

  const openGrnModal = (po: PurchaseOrder) => {
    setGrnModalPo(po);
    setGrnSupplierInvoiceNumber(`SINV-${Math.floor(1000 + Math.random() * 9000)}`);
    setGrnReceivedDate(todayIso);
    const defaultExp = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
    setGrnLines(
      po.items.map((it, idx) => {
        const already = it.receivedQuantity || 0;
        const remaining = Math.max(0, it.quantity - already);
        const matchedMed = medicines.find((m) => m.id === it.medicineId);
        return {
          medicineId: it.medicineId,
          medicineName: it.medicineName,
          orderedQty: it.quantity,
          alreadyReceivedQty: already,
          remainingQty: remaining,
          receiveNowQty: remaining,
          freeQty: 0,
          batchNumber: `B-${todayIso.replace(/-/g, '').slice(2)}-${idx + 1}`,
          expiryDate: matchedMed?.expiryDate || defaultExp,
          purchaseRate: it.estimatedPrice || matchedMed?.purchasePrice || 0,
          mrp: matchedMed?.mrp || Math.round((it.estimatedPrice || 0) * 1.25 * 100) / 100,
          sellingPrice: matchedMed?.sellingPrice || Math.round((it.estimatedPrice || 0) * 1.2 * 100) / 100,
        };
      })
    );
  };

  const handleRecordGrn = async () => {
    if (!grnModalPo) return;
    try {
      const itemsToReceive = grnLines
        .filter((l) => l.receiveNowQty > 0)
        .map((l) => ({
          medicineId: l.medicineId,
          medicineName: l.medicineName,
          batchNumber: l.batchNumber.trim() || `B-${Date.now()}`,
          mfgDate: todayIso,
          expiryDate: l.expiryDate || todayIso,
          receivedQty: Math.min(l.remainingQty || l.orderedQty, Math.max(0, Math.round(l.receiveNowQty))),
          freeQty: Math.max(0, Math.round(l.freeQty || 0)),
          purchaseRate: Number(l.purchaseRate || 0),
          mrp: Number(l.mrp || 0),
          sellingPrice: Number(l.sellingPrice || 0),
          taxPercent: 5,
        }));
      if (itemsToReceive.length === 0) {
        setFeedbackBanner({
          type: 'error',
          text: 'Enter a received quantity (> 0) for at least one item.',
        });
        return;
      }
      const receipt = await receiveGoods(grnModalPo.id, {
        poId: grnModalPo.id,
        supplierId: grnModalPo.supplierId,
        supplierName: grnModalPo.supplierName,
        receivedDate: grnReceivedDate,
        supplierInvoiceRef: grnSupplierInvoiceNumber || `SINV-${Date.now()}`,
        items: itemsToReceive,
        receivedBy: currentUser?.name || 'Clinic Staff',
      });
      setGrnModalPo(null);
      setFeedbackBanner({
        type: 'success',
        text: `Recorded ${receipt.receiptNumber} against ${grnModalPo.orderNumber} (${itemsToReceive.length} item(s)).`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to record GRN delivery.',
      });
    }
  };

  const handleSaveObservation = async () => {
    try {
      const saved = await recordVendorPerformanceObservation({
        branchId: obsBranchId,
        supplierId: obsSupplierId,
        relatedPurchaseOrderId: obsPoId || undefined,
        relatedReceiptId: obsReceiptId || undefined,
        relatedReturnId: obsReturnId || undefined,
        observationType: obsType,
        outcome: obsOutcome,
        deliveredOnTime: obsDeliveredOnTime === 'na' ? undefined : obsDeliveredOnTime === 'yes',
        delayDays: Number(obsDelayDays || 0),
        acceptedQty: obsAcceptedQty ? Number(obsAcceptedQty) : undefined,
        rejectedOrDamagedQty: obsRejectedQty ? Number(obsRejectedQty) : undefined,
        factualNotes: obsNotes,
      });
      setIsObsModalOpen(false);
      setObsNotes('');
      setFeedbackBanner({
        type: 'success',
        text: `Recorded vendor observation ${saved.observationCode} for ${saved.supplierName}.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to record vendor observation.',
      });
    }
  };

  const handleSaveBudget = async () => {
    try {
      const saved = await saveProcurementBudgetConfig({
        branchId: budBranchId,
        department: budDepartment,
        periodLabel: budPeriodLabel,
        periodStart: budStart,
        periodEnd: budEnd,
        allocatedPaise: toPaise(Number(budAmountInr || 0)),
        warningThresholdPct: Number(budThresholdPct || 80),
        active: true,
        notes: budNotes || undefined,
      });
      setIsBudgetModalOpen(false);
      setFeedbackBanner({
        type: 'success',
        text: `Configured procurement budget ${saved.budgetCode}.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save procurement budget.',
      });
    }
  };

  const handleSavePolicy = async () => {
    try {
      await saveProcurementApprovalPolicy({
        editingPolicyId: activeGlobalPolicy.id.startsWith('pol_proc_fallback')
          ? 'pol_proc_global_default'
          : activeGlobalPolicy.id,
        branchId: 'ALL',
        requireSeparationOfDuties: polSepDuties,
        allowAccountantApproval: polAllowAcct,
        standardApprovalLimitPaise: toPaise(Number(polAcctLimitInr || 0)),
        requireQuotationAbovePaise: toPaise(Number(polQuoteThresholdInr || 0)),
        active: true,
      });
      setFeedbackBanner({
        type: 'success',
        text: 'Updated procurement approval governance policy.',
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Only Clinic Admin can update governance policies.',
      });
    }
  };

  const canCreateRequest = canPerform('procurement', 'create');
  const canManageBudgets = canActorManageProcurementBudgetsOrPolicies(
    currentUser?.role || 'Receptionist'
  );
  const canConvertPo = canActorConvertApprovedRequestToPo(currentUser?.role || 'Receptionist');
  const showFinancials =
    canPerform('expenses', 'view') ||
    canPerform('purchases', 'view') ||
    canPerform('procurement', 'manage');

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-teal-600/10 dark:bg-teal-500/20 flex items-center justify-center text-teal-700 dark:text-teal-300">
              <ShoppingCart className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                Clinic Procurement, Purchase Planning &amp; Vendor Performance
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Branch-isolated request approvals, FEFO stock reorder planning, supplier quotations, PO/GRN tracking &amp; factual vendor logs.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5">
            <Building2 className="w-4 h-4 text-slate-400" />
            <select
              value={branchScope}
              onChange={(e) => {
                const next = e.target.value;
                setBranchScope(next);
                if (next !== 'ALL') setActiveBranchId(next);
              }}
              aria-label="Branch scope"
              className="bg-transparent text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none"
            >
              {currentUser?.role === 'Admin' && <option value="ALL">All Clinic Branches</option>}
              {accessibleBranches.map((br) => (
                <option key={br.id} value={br.id}>
                  {br.name}
                </option>
              ))}
            </select>
          </div>

          {canCreateRequest && (
            <button
              onClick={() => openNewRequestModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Procurement Request
            </button>
          )}
        </div>
      </div>

      {/* Explicit Planning & Governance Notice */}
      <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-slate-100/90 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
        <Info className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-slate-800 dark:text-slate-100">
            Governance &amp; Data Integrity Notice:
          </span>{' '}
          Reorder alerts are informational planning aids and never place orders automatically. Approval requires separation of duties (requester cannot self-approve). Vendor performance metrics reflect recorded Purchase Orders, GRNs, returns, and factual staff observations only.
        </div>
      </div>

      {feedbackBanner && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-medium ${
            feedbackBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{feedbackBanner.text}</span>
          <button
            onClick={() => setFeedbackBanner(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {(
          [
            { id: 'overview', label: 'Overview & Budgets', icon: TrendingUp },
            {
              id: 'requests',
              label: `Requests & Approvals (${filteredRequests.length})`,
              icon: FileText,
            },
            {
              id: 'reorder',
              label: `Reorder Planning (${dashboardMetrics.reorderAlertCount})`,
              icon: AlertTriangle,
            },
            {
              id: 'quotations',
              label: `Quotations (${dashboardMetrics.activeQuotationsCount})`,
              icon: Sliders,
            },
            {
              id: 'deliveries',
              label: `POs & Partial Deliveries (${scopedPurchases.length})`,
              icon: PackageCheck,
            },
            {
              id: 'vendors',
              label: `Vendor Performance & Policies`,
              icon: ShieldCheck,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white dark:bg-teal-600 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & BUDGETS */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              {
                label: 'Total Requests',
                value: dashboardMetrics.totalRequestsCount,
                sub: `${dashboardMetrics.draftRequestsCount} drafts`,
              },
              {
                label: 'Pending Review',
                value: dashboardMetrics.pendingApprovalCount,
                sub: 'Submitted / Review',
              },
              {
                label: 'Ready for PO',
                value: dashboardMetrics.approvedAwaitingOrderCount,
                sub: 'Approved & unlinked',
              },
              {
                label: 'Active Orders',
                value: dashboardMetrics.orderedOrPartialCount,
                sub: `${dashboardMetrics.partialDeliveryPoCount} partial POs`,
              },
              {
                label: 'Reorder Alerts',
                value: dashboardMetrics.reorderAlertCount,
                sub: `${dashboardMetrics.lowStockWithZeroPendingPoCount} without open PO`,
              },
              {
                label: 'Vendor Issues',
                value: dashboardMetrics.vendorIssueCount,
                sub: 'Documented observations',
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4"
              >
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {kpi.label}
                </div>
                <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {kpi.value}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">{kpi.sub}</div>
              </div>
            ))}
          </div>

          {showFinancials && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              {[
                {
                  label: 'Active Request Estimates',
                  value: formatInr(dashboardMetrics.totalRequestedEstimatedPaise),
                  note: 'Excludes rejected & cancelled',
                },
                {
                  label: 'Open PO Commitments',
                  value: formatInr(dashboardMetrics.openPoCommittedPaise),
                  note: 'Draft, Pending, Approved, Partial',
                },
                {
                  label: 'GRN Received Goods Value',
                  value: formatInr(dashboardMetrics.receivedGrnValuePaise),
                  note: 'Recorded Purchase Receipts',
                },
                {
                  label: 'Linked Clinic Expenses',
                  value: formatInr(dashboardMetrics.procurementLinkedExpensePaise),
                  note: 'Stock, Repair & Consumables',
                },
              ].map((card) => (
                <div
                  key={card.label}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4"
                >
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {card.label}
                  </div>
                  <div className="text-lg font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                    {card.value}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{card.note}</div>
                </div>
              ))}
            </div>
          )}

          {/* Configured Budgets */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Configured Procurement Budgets
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tracks utilization strictly against explicitly configured branch &amp; department budgets.
                </p>
              </div>
              {canManageBudgets && (
                <button
                  onClick={() => setIsBudgetModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Configure Budget
                </button>
              )}
            </div>

            {!showFinancials ? (
              <div className="text-xs text-slate-500 py-4">
                Financial budget utilization is restricted to authorized financial and administrative roles.
              </div>
            ) : !dashboardMetrics.budgetConfigured ? (
              <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400">
                No procurement budget configured for the selected scope. SmartCare never fabricates default budget caps.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {dashboardMetrics.budgetSummaries.map((b) => {
                  const pct = Math.min(100, Math.max(0, b.utilizationPct ?? 0));
                  return (
                    <div
                      key={b.budgetId}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white">
                            {getBranchName(b.branchId)} · {b.department}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {b.budgetCode} · Period {b.periodLabel}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold tabular-nums ${
                            b.thresholdExceeded
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                          }`}
                        >
                          {b.utilizationPct ?? 0}% used
                        </span>
                      </div>

                      <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            b.thresholdExceeded ? 'bg-rose-500' : 'bg-teal-600'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] pt-1">
                        <div>
                          <span className="text-slate-400 block">Allocated</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                            {formatInr(b.allocatedPaise)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Pending Reqs</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                            {formatInr(b.committedRequestPaise)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">PO Spend</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                            {formatInr(b.orderedPoPaise)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Remaining</span>
                          <span
                            className={`font-semibold tabular-nums ${
                              b.remainingPaise < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {formatInr(b.remainingPaise)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Branch Summary Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Branch Procurement Summary
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Branch</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Pending Approval</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Approved Awaiting PO</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Open POs</th>
                    {showFinancials && (
                      <th className="px-4 py-2.5 font-semibold text-right">Est. Request Value</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {dashboardMetrics.branchSummary.map((row) => (
                    <tr key={row.branchId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-white">
                        {row.branchName}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{row.pendingRequests}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{row.approvedAwaitingPo}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{row.openPoCount}</td>
                      {showFinancials && (
                        <td className="px-4 py-2.5 text-right tabular-nums font-medium">
                          {formatInr(row.estimatedSpendPaise)}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: REQUESTS & APPROVALS */}
      {activeTab === 'requests' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-7 space-y-3">
            <div className="flex flex-wrap gap-2">
              <div className="relative flex-1 min-w-48">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={reqSearch}
                  onChange={(e) => setReqSearch(e.target.value)}
                  placeholder="Search PRQ code, title, department, PO..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>
              <select
                value={reqStatusFilter}
                onChange={(e) =>
                  setReqStatusFilter(e.target.value as 'ALL' | ProcurementRequestStatus)
                }
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              >
                <option value="ALL">All Statuses</option>
                {PROCUREMENT_REQUEST_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select
                value={reqCategoryFilter}
                onChange={(e) =>
                  setReqCategoryFilter(e.target.value as 'ALL' | ProcurementCategory)
                }
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              >
                <option value="ALL">All Categories</option>
                {PROCUREMENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2.5">
              {filteredRequests.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-500">
                  No procurement requests match the selected filters.
                </div>
              ) : (
                filteredRequests.map((r) => {
                  const isSelected = selectedRequest?.id === r.id;
                  return (
                    <button
                      key={r.id}
                      onClick={() => setSelectedRequestId(r.id)}
                      className={`w-full text-left p-4 rounded-2xl border transition cursor-pointer ${
                        isSelected
                          ? 'bg-teal-50/60 dark:bg-teal-950/20 border-teal-500 shadow-xs'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="font-mono font-bold text-slate-900 dark:text-white">
                              {r.requestCode}
                            </span>
                            <span className="text-slate-300 dark:text-slate-700">•</span>
                            <span className="text-slate-600 dark:text-slate-300 font-medium">
                              {r.category}
                            </span>
                            <span className="text-slate-300 dark:text-slate-700">•</span>
                            <span className="text-slate-500">{getBranchName(r.branchId)}</span>
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            {r.title}
                          </div>
                          <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                            <span>Dept: {r.department}</span>
                            <span>·</span>
                            <span>By: {r.requesterName}</span>
                            <span>·</span>
                            <span>Need by {r.requiredByDate}</span>
                            {r.linkedPurchaseOrderNumber && (
                              <>
                                <span>·</span>
                                <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                                  {r.linkedPurchaseOrderNumber}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1.5 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${statusBadgeClass(
                              r.status
                            )}`}
                          >
                            {r.status}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${priorityBadgeClass(
                              r.priority
                            )}`}
                          >
                            {r.priority}
                          </span>
                          {showFinancials && (
                            <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                              {formatInr(r.estimatedTotalPaise)}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Detail Panel */}
          <div className="xl:col-span-5">
            {!selectedRequest ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-500">
                Select a procurement request to inspect items, approval trail, quotations, and PO linkage.
              </div>
            ) : (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono font-bold text-teal-700 dark:text-teal-400">
                      {selectedRequest.requestCode}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                      {selectedRequest.title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">{selectedRequest.justification}</p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${statusBadgeClass(
                      selectedRequest.status
                    )}`}
                  >
                    {selectedRequest.status}
                  </span>
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 text-xs">
                  <div>
                    <span className="text-[11px] text-slate-400 block">Branch &amp; Dept</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {getBranchName(selectedRequest.branchId)} · {selectedRequest.department}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Requester</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {selectedRequest.requesterName} ({selectedRequest.requesterRole})
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Required By</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {selectedRequest.requiredByDate}
                    </span>
                  </div>
                  {showFinancials && (
                    <div>
                      <span className="text-[11px] text-slate-400 block">Estimated Total</span>
                      <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatInr(selectedRequest.estimatedTotalPaise)}
                      </span>
                    </div>
                  )}
                  {selectedRequest.approvedByName && (
                    <div className="col-span-2">
                      <span className="text-[11px] text-slate-400 block">Approved By</span>
                      <span className="font-medium text-emerald-700 dark:text-emerald-400">
                        {selectedRequest.approvedByName} ({selectedRequest.approvedByRole})
                      </span>
                    </div>
                  )}
                  {selectedRequest.linkedPurchaseOrderNumber && (
                    <div className="col-span-2">
                      <span className="text-[11px] text-slate-400 block">Linked Purchase Order</span>
                      <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                        {selectedRequest.linkedPurchaseOrderNumber} ·{' '}
                        {selectedRequest.selectedSupplierName}
                      </span>
                    </div>
                  )}
                  {selectedRequest.linkedAssetCode && (
                    <div className="col-span-2">
                      <span className="text-[11px] text-slate-400 block">Linked Asset</span>
                      <span className="font-mono text-slate-700 dark:text-slate-300">
                        {selectedRequest.linkedAssetCode}
                      </span>
                    </div>
                  )}
                </div>

                {/* Items */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Line Items ({selectedRequest.items.length})
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                    {selectedRequest.items.map((it) => (
                      <div key={it.id} className="p-2.5 text-xs flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {it.itemName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Req: {it.requestedQuantity} {it.unit}
                            {typeof it.orderedQuantity === 'number' && it.orderedQuantity > 0
                              ? ` · Ordered: ${it.orderedQuantity}`
                              : ''}
                            {typeof it.receivedQuantity === 'number' && it.receivedQuantity > 0
                              ? ` · Received: ${it.receivedQuantity}`
                              : ''}
                          </div>
                          {it.specifications && (
                            <div className="text-[11px] text-slate-400">{it.specifications}</div>
                          )}
                        </div>
                        {showFinancials && (
                          <div className="text-right tabular-nums shrink-0">
                            <div className="font-semibold text-slate-800 dark:text-slate-200">
                              {formatInr(it.lineEstimatePaise)}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {formatInr(it.unitEstimatePaise)} / {it.unit}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Context-Aware Governance Actions */}
                <div className="flex flex-wrap gap-2 pt-1">
                  {selectedRequest.status === 'Draft' &&
                    (currentUser?.role === 'Admin' ||
                      (currentUser?.uid || currentUser?.id) === selectedRequest.requesterUid) && (
                      <button
                        onClick={() => void handleSubmitDraft(selectedRequest)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                        Submit Draft
                      </button>
                    )}

                  {(selectedRequest.status === 'Draft' || selectedRequest.status === 'Submitted') &&
                    (currentUser?.role === 'Admin' ||
                      (currentUser?.uid || currentUser?.id) === selectedRequest.requesterUid) && (
                      <button
                        onClick={() => openAmendRequestModal(selectedRequest)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Amend
                      </button>
                    )}

                  {(selectedRequest.status === 'Submitted' ||
                    selectedRequest.status === 'Under Review') &&
                    (canPerform('procurement', 'approve') || currentUser?.role === 'Admin') && (
                      <>
                        {selectedRequest.status === 'Submitted' && (
                          <button
                            onClick={() => {
                              setDecisionModal({
                                request: selectedRequest,
                                decision: 'Moved to Review',
                              });
                              setDecisionReason('Moved to procurement & budget review.');
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Clock className="w-3.5 h-3.5" />
                            Review
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setDecisionModal({ request: selectedRequest, decision: 'Approved' });
                            setDecisionReason('Approved for supplier quotation / PO conversion.');
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve
                        </button>
                        <button
                          onClick={() => {
                            setDecisionModal({
                              request: selectedRequest,
                              decision: 'Amendment Requested',
                            });
                            setDecisionReason('');
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 text-xs font-semibold cursor-pointer"
                        >
                          Return for Edit
                        </button>
                        <button
                          onClick={() => {
                            setDecisionModal({ request: selectedRequest, decision: 'Rejected' });
                            setDecisionReason('');
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </>
                    )}

                  {!['Rejected', 'Cancelled', 'Completed'].includes(selectedRequest.status) && (
                    <button
                      onClick={() => openQuotationModal(selectedRequest)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Quote ({selectedRequestQuotations.length})
                    </button>
                  )}

                  {selectedRequest.status === 'Approved' &&
                    !selectedRequest.linkedPurchaseOrderId &&
                    canConvertPo && (
                      <button
                        onClick={() => openPoModal(selectedRequest)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <ShoppingCart className="w-3.5 h-3.5" />
                        Convert to PO
                      </button>
                    )}

                  {(selectedRequest.status === 'Ordered' ||
                    selectedRequest.status === 'Partially Received') &&
                    selectedRequest.linkedPurchaseOrderId && (
                      <button
                        onClick={() => {
                          const linkedPo = purchases.find(
                            (p) => p.id === selectedRequest.linkedPurchaseOrderId
                          );
                          if (linkedPo) openGrnModal(linkedPo);
                          else setActiveTab('deliveries');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <PackageCheck className="w-3.5 h-3.5" />
                        Receive Delivery (GRN)
                      </button>
                    )}
                </div>

                {/* Quotation Comparison Snapshot */}
                {selectedRequestQuotations.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Supplier Quotations ({selectedRequestQuotations.length})
                    </div>
                    <div className="space-y-1.5">
                      {selectedRequestQuotations.map((q) => (
                        <div
                          key={q.quotationId}
                          className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                              <span>{q.supplierName}</span>
                              {q.isLowestTotalPrice && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 text-[10px]">
                                  Lowest Price
                                </span>
                              )}
                              {q.isFastestQuotedDelivery && (
                                <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300 text-[10px]">
                                  Fastest ({q.estimatedDeliveryDays}d)
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {q.quotationCode} · Valid until {q.validUntil} · {q.paymentTerms}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-bold tabular-nums">
                              {formatInr(q.totalPricePaise)}
                            </span>
                            {q.status !== 'Selected' &&
                              !selectedRequest.linkedPurchaseOrderId &&
                              canConvertPo && (
                                <button
                                  onClick={() =>
                                    void selectProcurementQuotation({
                                      requestId: selectedRequest.id,
                                      quotationId: q.quotationId,
                                    })
                                  }
                                  className="px-2 py-1 rounded bg-slate-900 dark:bg-teal-600 text-white text-[10px] font-semibold cursor-pointer"
                                >
                                  Select
                                </button>
                              )}
                            {q.status === 'Selected' && (
                              <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300 text-[10px] font-semibold">
                                Selected
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Immutable Approval & Audit Trail */}
                <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Approval &amp; Governance History
                  </div>
                  <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                    {[...selectedRequest.approvalHistory].reverse().map((h) => (
                      <div
                        key={h.id}
                        className="text-[11px] p-2 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800"
                      >
                        <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-200">
                          <span>
                            {h.action} ({h.newStatus})
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {h.timestamp.slice(0, 16).replace('T', ' ')}
                          </span>
                        </div>
                        <div className="text-slate-500">
                          {h.actorName} ({h.actorRole})
                          {h.reason || h.remarks ? ` — ${h.reason || h.remarks}` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: REORDER & STOCK PLANNING */}
      {activeTab === 'reorder' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-56 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={reorderSearch}
                onChange={(e) => setReorderSearch(e.target.value)}
                placeholder="Search medicine catalog..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={reorderOnlyAlerts}
                onChange={(e) => setReorderOnlyAlerts(e.target.checked)}
                className="rounded border-slate-300"
              />
              Show reorder / expiring-soon alerts only
            </label>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Medicine / Item</th>
                    <th className="px-4 py-3 font-semibold text-right">Usable Stock</th>
                    <th className="px-4 py-3 font-semibold text-right">Excluded (Exp/Rec/Quar)</th>
                    <th className="px-4 py-3 font-semibold">FEFO Earliest Batch</th>
                    <th className="px-4 py-3 font-semibold text-right">Pending PO / Req</th>
                    <th className="px-4 py-3 font-semibold text-right">Reorder Level</th>
                    <th className="px-4 py-3 font-semibold text-right">Suggested Qty</th>
                    <th className="px-4 py-3 font-semibold text-right">Est. Cost</th>
                    <th className="px-4 py-3 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredReorderSuggestions.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                        No reorder suggestions or low-stock medicines found in{' '}
                        {getBranchName(effectiveBranchForReorder)}.
                      </td>
                    </tr>
                  ) : (
                    filteredReorderSuggestions.map((item) => {
                      const excludedTotal =
                        item.excludedExpiredStock +
                        item.excludedRecalledStock +
                        item.excludedQuarantinedStock;
                      return (
                        <tr
                          key={item.medicineId}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {item.medicineName}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {item.genericName} · {item.unit}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right font-bold tabular-nums">
                            {item.currentUsableStock}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-slate-500">
                            {excludedTotal > 0 ? (
                              <span className="text-rose-600 dark:text-rose-400 font-semibold">
                                {excludedTotal} ({item.excludedExpiredStock}e/{item.excludedRecalledStock}r/{item.excludedQuarantinedStock}q)
                              </span>
                            ) : (
                              '0'
                            )}
                          </td>
                          <td className="px-4 py-3 text-[11px]">
                            {item.soonestUsableExpiryDate ? (
                              <div>
                                <span className="font-mono">{item.soonestUsableExpiryDate}</span>
                                {item.expiringSoonUsableStock > 0 && (
                                  <span className="block text-amber-600 dark:text-amber-400 font-semibold">
                                    {item.expiringSoonUsableStock} exp &lt;90d
                                  </span>
                                )}
                              </div>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            {item.pendingOpenPoQty} / {item.pendingProcurementRequestQty}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">{item.reorderLevel}</td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            {item.suggestedReorderQty > 0 ? (
                              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-300 font-bold">
                                +{item.suggestedReorderQty}
                              </span>
                            ) : (
                              <span className="text-emerald-600 dark:text-emerald-400">Covered</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            {showFinancials ? formatInr(item.estimatedReorderCostPaise) : '—'}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {canCreateRequest && item.suggestedReorderQty > 0 && (
                              <button
                                onClick={() => openNewRequestModal(item)}
                                className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Draft Request
                              </button>
                            )}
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

      {/* TAB 4: QUOTATIONS & COMPARISON */}
      {activeTab === 'quotations' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Filter by Request:
              </span>
              <select
                value={quoteFilterRequestId}
                onChange={(e) => setQuoteFilterRequestId(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              >
                <option value="ALL">All Requests</option>
                {procurementRequests.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.requestCode} — {r.title}
                  </option>
                ))}
              </select>
            </div>
            {activeSuppliers.length === 0 && (
              <div className="text-xs text-amber-700 dark:text-amber-300 font-medium">
                Register an active supplier in Suppliers first before logging supplier quotations.
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Quote Code</th>
                    <th className="px-4 py-3 font-semibold">Request</th>
                    <th className="px-4 py-3 font-semibold">Supplier</th>
                    <th className="px-4 py-3 font-semibold text-right">Qty</th>
                    <th className="px-4 py-3 font-semibold text-right">Total Quoted</th>
                    <th className="px-4 py-3 font-semibold text-right">Lead Time</th>
                    <th className="px-4 py-3 font-semibold">Terms &amp; Valid Until</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {procurementQuotations
                    .filter(
                      (q) =>
                        (branchScope === 'ALL' || q.branchId === branchScope) &&
                        (quoteFilterRequestId === 'ALL' ||
                          q.procurementRequestId === quoteFilterRequestId)
                    )
                    .map((q) => {
                      const parentReq = procurementRequests.find(
                        (r) => r.id === q.procurementRequestId
                      );
                      return (
                        <tr
                          key={q.id}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-3 font-mono font-bold">
                            {q.quotationCode} <span className="text-[10px] text-slate-400">v{q.versionNumber}</span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-mono text-[11px] font-semibold">
                              {q.procurementRequestCode}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate max-w-44">
                              {q.itemSummary}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-medium">{q.supplierName}</td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            {q.quantity} {q.unit}
                          </td>
                          <td className="px-4 py-3 text-right font-bold tabular-nums">
                            {formatInr(q.totalPricePaise)}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            {q.estimatedDeliveryDays}d
                          </td>
                          <td className="px-4 py-3 text-[11px] text-slate-500">
                            <div>Valid: {q.validUntil}</div>
                            <div>{q.paymentTerms || 'Not specified'}</div>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                q.status === 'Selected'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              }`}
                            >
                              {q.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right space-x-1.5">
                            {q.sourceDocumentStorageKey && (
                              <button
                                onClick={() => void handleDownloadQuotationDoc(q.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] cursor-pointer"
                              >
                                <Download className="w-3 h-3" />
                                File
                              </button>
                            )}
                            {parentReq && !parentReq.linkedPurchaseOrderId && (
                              <button
                                onClick={() => openQuotationModal(parentReq, q)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] cursor-pointer"
                              >
                                Revise
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  {procurementQuotations.length === 0 && (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                        No supplier quotations logged yet. Select a request in Requests &amp; Approvals to log supplier quotations.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: POs & PARTIAL DELIVERIES */}
      {activeTab === 'deliveries' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Purchase Orders &amp; Partial / Full Goods Receipt (GRN)
              </h2>
              <p className="text-xs text-slate-500">
                Uses SmartCare&apos;s unified GRN workflow to update inventory batches, supplier ledger balances, and linked procurement requests.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">PO Number</th>
                  <th className="px-4 py-3 font-semibold">Supplier</th>
                  <th className="px-4 py-3 font-semibold">Linked PRQ</th>
                  <th className="px-4 py-3 font-semibold">Expected</th>
                  <th className="px-4 py-3 font-semibold">Delivery Progress</th>
                  {showFinancials && <th className="px-4 py-3 font-semibold text-right">Amount</th>}
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">GRN Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {scopedPurchases.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      No purchase orders found in this branch scope. Convert an Approved procurement request to generate a PO.
                    </td>
                  </tr>
                ) : (
                  scopedPurchases.map((po) => {
                    const ordQty = po.items.reduce((s, i) => s + (i.quantity || 0), 0);
                    const recQty = po.items.reduce((s, i) => s + (i.receivedQuantity || 0), 0);
                    const canReceive =
                      po.status === 'Approved' || po.status === 'Partially Received';
                    return (
                      <tr key={po.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-mono font-bold text-slate-900 dark:text-white">
                          {po.orderNumber}
                        </td>
                        <td className="px-4 py-3 font-medium">{po.supplierName}</td>
                        <td className="px-4 py-3 font-mono text-[11px]">
                          {po.procurementRequestCode || 'Direct PO'}
                        </td>
                        <td className="px-4 py-3">{po.expectedDeliveryDate}</td>
                        <td className="px-4 py-3 tabular-nums">
                          {recQty} / {ordQty} units
                        </td>
                        {showFinancials && (
                          <td className="px-4 py-3 text-right font-semibold tabular-nums">
                            {formatInr(po.totalPaise ?? toPaise(po.totalAmount || 0))}
                          </td>
                        )}
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                              po.status === 'Received'
                                ? 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300'
                                : po.status === 'Partially Received'
                                ? 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-300'
                                : po.status === 'Approved'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {po.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {canReceive && (
                            <button
                              onClick={() => openGrnModal(po)}
                              className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Record GRN
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: VENDOR PERFORMANCE & GOVERNANCE */}
      {activeTab === 'vendors' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Factual Vendor Performance Summary
                </h2>
                <p className="text-xs text-slate-500">
                  Aggregated strictly from recorded POs, GRNs, supplier returns, payments, and documented observations (zero fabricated star ratings).
                </p>
              </div>
              {suppliers.length > 0 && canCreateRequest && (
                <button
                  onClick={() => {
                    setObsSupplierId(suppliers[0]?.id || '');
                    setObsBranchId(activeBranchId || 'branch-main');
                    setIsObsModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                >
                  <MessageSquareWarning className="w-3.5 h-3.5" />
                  Log Factual Observation
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Supplier</th>
                    <th className="px-4 py-3 font-semibold text-right">POs (Open/Done)</th>
                    <th className="px-4 py-3 font-semibold text-right">On-Time Rate</th>
                    <th className="px-4 py-3 font-semibold text-right">Return Rate</th>
                    {showFinancials && <th className="px-4 py-3 font-semibold text-right">Total Spend</th>}
                    {showFinancials && <th className="px-4 py-3 font-semibold text-right">Balance Due</th>}
                    <th className="px-4 py-3 font-semibold text-right">Issues / Obs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {vendorSummaries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                        No registered suppliers found. Add vendors in the Suppliers module to track factual delivery &amp; pricing history.
                      </td>
                    </tr>
                  ) : (
                    vendorSummaries.map((vs) => (
                      <tr key={vs.supplierId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                          {vs.supplierName}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {vs.totalPurchaseOrders} ({vs.openPurchaseOrders}/{vs.completedPurchaseOrders})
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {vs.onTimeRatePct === null
                            ? '—'
                            : `${vs.onTimeRatePct}% (${vs.onTimeDeliveries}/${vs.onTimeDeliveries + vs.lateDeliveries})`}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {vs.returnRatePct === null ? '—' : `${vs.returnRatePct}%`}
                        </td>
                        {showFinancials && (
                          <td className="px-4 py-3 text-right tabular-nums">
                            {formatInr(vs.totalPoSpendPaise)}
                          </td>
                        )}
                        {showFinancials && (
                          <td className="px-4 py-3 text-right tabular-nums">
                            {formatInr(vs.outstandingBalancePaise)}
                          </td>
                        )}
                        <td className="px-4 py-3 text-right tabular-nums">
                          <span className={vs.documentedIssuesCount > 0 ? 'text-rose-600 font-bold' : ''}>
                            {vs.documentedIssuesCount}
                          </span>{' '}
                          / {vs.factualObservationsCount}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Factual Observation Log */}
          {vendorPerformanceObservations.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Documented Vendor Observations
              </h3>
              <div className="space-y-2">
                {vendorPerformanceObservations.map((obs) => (
                  <div
                    key={obs.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs flex items-start justify-between gap-3"
                  >
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {obs.observationCode} · {obs.supplierName} · {obs.observationType}
                      </div>
                      <div className="text-slate-600 dark:text-slate-300 mt-0.5">
                        {obs.factualNotes}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        Logged by {obs.recordedByName} ({obs.recordedByRole}) on{' '}
                        {obs.recordedAt.slice(0, 10)}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold shrink-0 ${
                        obs.outcome === 'Issue Logged'
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300'
                          : obs.outcome === 'Positive'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {obs.outcome}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Approval Governance Policy (Admin Editable) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Approval Governance Policy
                </h3>
                <p className="text-xs text-slate-500">
                  Enforces separation of duties and monetary approval limits before PO conversion.
                </p>
              </div>
              {currentUser?.role === 'Admin' && (
                <button
                  onClick={() => void handleSavePolicy()}
                  className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Save Governance Policy
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <label className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={polSepDuties}
                  disabled={currentUser?.role !== 'Admin'}
                  onChange={(e) => setPolSepDuties(e.target.checked)}
                />
                <span>Require Separation of Duties</span>
              </label>
              <label className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={polAllowAcct}
                  disabled={currentUser?.role !== 'Admin'}
                  onChange={(e) => setPolAllowAcct(e.target.checked)}
                />
                <span>Allow Accountant Approval</span>
              </label>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <span className="text-[11px] text-slate-500 block mb-1">
                  Accountant Approval Cap (INR)
                </span>
                <input
                  type="number"
                  min={0}
                  disabled={currentUser?.role !== 'Admin'}
                  value={polAcctLimitInr}
                  onChange={(e) => setPolAcctLimitInr(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
                />
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <span className="text-[11px] text-slate-500 block mb-1">
                  Quotation Threshold (INR)
                </span>
                <input
                  type="number"
                  min={0}
                  disabled={currentUser?.role !== 'Admin'}
                  value={polQuoteThresholdInr}
                  onChange={(e) => setPolQuoteThresholdInr(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CREATE / AMEND PROCUREMENT REQUEST */}
      {isReqModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingRequestForAmend
                  ? `Amend ${editingRequestForAmend.requestCode}`
                  : 'Create Procurement Request'}
              </h3>
              <button
                onClick={() => setIsReqModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Branch</label>
                <select
                  value={reqBranchId}
                  disabled={Boolean(editingRequestForAmend)}
                  onChange={(e) => setReqBranchId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                >
                  {accessibleBranches.map((br) => (
                    <option key={br.id} value={br.id}>
                      {br.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Department
                </label>
                <select
                  value={reqDepartment}
                  disabled={Boolean(editingRequestForAmend)}
                  onChange={(e) => setReqDepartment(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                >
                  {['Pharmacy', 'Administration', 'Laboratory', ...departments.map((d) => d.name)]
                    .filter((v, i, arr) => arr.indexOf(v) === i)
                    .map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Category
                </label>
                <select
                  value={reqCategory}
                  disabled={Boolean(editingRequestForAmend)}
                  onChange={(e) => setReqCategory(e.target.value as ProcurementCategory)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                >
                  {PROCUREMENT_CATEGORIES.filter((c) =>
                    isProcurementRequestCategoryAllowedForRole(
                      currentUser?.role || 'Receptionist',
                      c
                    )
                  ).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Title</label>
                <input
                  type="text"
                  value={reqTitle}
                  onChange={(e) => setReqTitle(e.target.value)}
                  placeholder="Concise non-PII procurement summary..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Priority
                </label>
                <select
                  value={reqPriority}
                  onChange={(e) => setReqPriority(e.target.value as ProcurementPriority)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                >
                  {PROCUREMENT_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Required By Date
                </label>
                <input
                  type="date"
                  value={reqRequiredByDate}
                  onChange={(e) => setReqRequiredByDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
              </div>
              {!editingRequestForAmend && (
                <>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Link Asset (Optional)
                    </label>
                    <select
                      value={reqLinkedAssetId}
                      onChange={(e) => setReqLinkedAssetId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                    >
                      <option value="">None</option>
                      {clinicAssets.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.assetCode} — {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Link Maintenance Req (Optional)
                    </label>
                    <select
                      value={reqLinkedMaintId}
                      onChange={(e) => setReqLinkedMaintId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                    >
                      <option value="">None</option>
                      {maintenanceRequests.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.requestCode} — {m.category}: {m.description.slice(0, 48)}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Operational Justification (Zero Patient PII)
                </label>
                <textarea
                  rows={2}
                  value={reqJustification}
                  onChange={(e) => setReqJustification(e.target.value)}
                  placeholder="Describe operational reason for procurement..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
              </div>
              {editingRequestForAmend && (
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Amendment Change Note
                  </label>
                  <input
                    type="text"
                    value={reqAmendNote}
                    onChange={(e) => setReqAmendNote(e.target.value)}
                    placeholder="Reason for updating quantities or specifications..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                  />
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Requested Items
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setReqItems((prev) => [
                      ...prev,
                      {
                        itemName: '',
                        unit: 'Box',
                        requestedQuantity: 1,
                        unitEstimateInr: '0',
                        specifications: '',
                      },
                    ])
                  }
                  className="text-xs font-semibold text-teal-600 hover:underline cursor-pointer"
                >
                  + Add Line Item
                </button>
              </div>
              <div className="space-y-2">
                {reqItems.map((it, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs"
                  >
                    <input
                      type="text"
                      placeholder="Item name"
                      value={it.itemName}
                      onChange={(e) =>
                        setReqItems((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, itemName: e.target.value } : row
                          )
                        )
                      }
                      className="col-span-5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <input
                      type="text"
                      placeholder="Unit"
                      value={it.unit}
                      onChange={(e) =>
                        setReqItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, unit: e.target.value } : row))
                        )
                      }
                      className="col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <input
                      type="number"
                      min={1}
                      placeholder="Qty"
                      value={it.requestedQuantity}
                      onChange={(e) =>
                        setReqItems((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? { ...row, requestedQuantity: Number(e.target.value || 1) }
                              : row
                          )
                        )
                      }
                      className="col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
                    />
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      placeholder="Est ₹"
                      value={it.unitEstimateInr}
                      onChange={(e) =>
                        setReqItems((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, unitEstimateInr: e.target.value } : row
                          )
                        )
                      }
                      className="col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
                    />
                    {reqItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setReqItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="col-span-1 text-rose-500 hover:text-rose-700 flex justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsReqModalOpen(false)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              {!editingRequestForAmend && (
                <button
                  type="button"
                  disabled={isSavingReq}
                  onClick={() => void handleSaveRequest(true)}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Save Draft
                </button>
              )}
              <button
                type="button"
                disabled={isSavingReq}
                onClick={() => void handleSaveRequest(false)}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                {editingRequestForAmend ? 'Save Amendment' : 'Submit Request'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DECISION / APPROVAL */}
      {decisionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {decisionModal.decision} — {decisionModal.request.requestCode}
            </h3>
            <p className="text-xs text-slate-500">
              {decisionModal.request.title} ({formatInr(decisionModal.request.estimatedTotalPaise)})
            </p>
            <textarea
              rows={3}
              value={decisionReason}
              onChange={(e) => setDecisionReason(e.target.value)}
              placeholder="Enter governance remarks or reason..."
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDecisionModal(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => void handleConfirmDecision()}
                className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Confirm {decisionModal.decision}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: LOG QUOTATION */}
      {quoteModalState && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {quoteModalState.editingQuotation
                  ? `Revise Quotation ${quoteModalState.editingQuotation.quotationCode}`
                  : 'Record Supplier Quotation'}
              </h3>
              <button
                onClick={() => setQuoteModalState(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Active Registered Supplier
                </label>
                <select
                  value={qSupplierId}
                  disabled={Boolean(quoteModalState.editingQuotation)}
                  onChange={(e) => setQSupplierId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                >
                  <option value="">Select supplier...</option>
                  {activeSuppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.supplierId})
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Quoted Item Summary
                </label>
                <input
                  type="text"
                  value={qItemSummary}
                  onChange={(e) => setQItemSummary(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Quoted Quantity
                </label>
                <input
                  type="number"
                  min={1}
                  value={qQty}
                  onChange={(e) => setQQty(Number(e.target.value || 1))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Unit</label>
                <input
                  type="text"
                  value={qUnit}
                  onChange={(e) => setQUnit(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Unit Price (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={qUnitPriceInr}
                  onChange={(e) => setQUnitPriceInr(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Shipping / Freight (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={qShippingInr}
                  onChange={(e) => setQShippingInr(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Delivery Lead Time (Days)
                </label>
                <input
                  type="number"
                  min={0}
                  value={qLeadDays}
                  onChange={(e) => setQLeadDays(Number(e.target.value || 0))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Quote Valid Until
                </label>
                <input
                  type="date"
                  value={qValidUntil}
                  onChange={(e) => setQValidUntil(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Payment Terms
                </label>
                <input
                  type="text"
                  value={qPaymentTerms}
                  onChange={(e) => setQPaymentTerms(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Warranty Terms (Optional)
                </label>
                <input
                  type="text"
                  value={qWarrantyTerms}
                  onChange={(e) => setQWarrantyTerms(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Attach Supplier Quotation File (PDF/JPG/PNG/WEBP, private storage)
                </label>
                <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 cursor-pointer">
                  <Upload className="w-4 h-4 text-slate-400" />
                  <span className="truncate">{qFile ? qFile.name : 'Choose quote document...'}</span>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                    className="hidden"
                    onChange={(e) => setQFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
              {quoteModalState.editingQuotation && (
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Revision Change Note
                  </label>
                  <input
                    type="text"
                    value={qChangeNote}
                    onChange={(e) => setQChangeNote(e.target.value)}
                    placeholder="Supplier revised unit price or lead time..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                  />
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={() => setQuoteModalState(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => void handleSaveQuotation()}
                className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                Save Quotation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CONVERT APPROVED REQUEST TO PO */}
      {poModalRequest && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Convert {poModalRequest.requestCode} to Purchase Order
            </h3>
            {poModalRequest.estimatedTotalPaise > activeGlobalPolicy.requireQuotationAbovePaise &&
              !poModalRequest.selectedQuotationId && (
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-300">
                  Policy note: requests above {formatInr(activeGlobalPolicy.requireQuotationAbovePaise)}{' '}
                  recommend attaching/selecting a supplier quotation prior to PO conversion.
                </div>
              )}
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Supplier (Registered &amp; Active)
                </label>
                <select
                  value={poSupplierId}
                  onChange={(e) => setPoSupplierId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                >
                  <option value="">Select active supplier...</option>
                  {activeSuppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Linked Quotation (Optional)
                </label>
                <select
                  value={poQuotationId}
                  onChange={(e) => setPoQuotationId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                >
                  <option value="">None (use request item estimates)</option>
                  {procurementQuotations
                    .filter((q) => q.procurementRequestId === poModalRequest.id)
                    .map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.quotationCode} · {q.supplierName} ({formatInr(q.totalPricePaise)})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Expected Delivery Date
                </label>
                <input
                  type="date"
                  value={poExpectedDate}
                  onChange={(e) => setPoExpectedDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Payment Terms
                </label>
                <select
                  value={poPaymentStatus}
                  onChange={(e) =>
                    setPoPaymentStatus(e.target.value as PurchaseOrder['paymentStatus'])
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                >
                  <option value="Credit">Credit</option>
                  <option value="Partial">Partial</option>
                  <option value="Paid">Paid</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Notes</label>
                <input
                  type="text"
                  value={poNotes}
                  onChange={(e) => setPoNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={() => setPoModalRequest(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => void handleConvertPo()}
                className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
              >
                Generate Purchase Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: PARTIAL / FULL GRN DELIVERY */}
      {grnModalPo && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Record Goods Receipt (GRN) — {grnModalPo.orderNumber} ({grnModalPo.supplierName})
              </h3>
              <button
                onClick={() => setGrnModalPo(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Supplier Invoice Number
                </label>
                <input
                  type="text"
                  value={grnSupplierInvoiceNumber}
                  onChange={(e) => setGrnSupplierInvoiceNumber(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Received Date
                </label>
                <input
                  type="date"
                  value={grnReceivedDate}
                  onChange={(e) => setGrnReceivedDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Item</th>
                    <th className="px-3 py-2 text-right">Remaining</th>
                    <th className="px-3 py-2 text-right">Receive Now</th>
                    <th className="px-3 py-2">Batch #</th>
                    <th className="px-3 py-2">Expiry</th>
                    <th className="px-3 py-2 text-right">Rate (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {grnLines.map((line, idx) => (
                    <tr key={line.medicineId}>
                      <td className="px-3 py-2 font-medium">{line.medicineName}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {line.remainingQty} / {line.orderedQty}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          min={0}
                          max={line.remainingQty}
                          value={line.receiveNowQty}
                          onChange={(e) =>
                            setGrnLines((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, receiveNowQty: Number(e.target.value || 0) }
                                  : row
                              )
                            )
                          }
                          className="w-20 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-right tabular-nums"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={line.batchNumber}
                          onChange={(e) =>
                            setGrnLines((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, batchNumber: e.target.value } : row
                              )
                            )
                          }
                          className="w-28 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="date"
                          value={line.expiryDate}
                          onChange={(e) =>
                            setGrnLines((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, expiryDate: e.target.value } : row
                              )
                            )
                          }
                          className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={line.purchaseRate}
                          onChange={(e) =>
                            setGrnLines((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, purchaseRate: Number(e.target.value || 0) }
                                  : row
                              )
                            )
                          }
                          className="w-24 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-right tabular-nums"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setGrnModalPo(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => void handleRecordGrn()}
                className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                Confirm GRN &amp; Update Stock
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: VENDOR OBSERVATION */}
      {isObsModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Log Factual Vendor Observation
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Supplier
                </label>
                <select
                  value={obsSupplierId}
                  onChange={(e) => setObsSupplierId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Branch</label>
                <select
                  value={obsBranchId}
                  onChange={(e) => setObsBranchId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                >
                  {accessibleBranches.map((br) => (
                    <option key={br.id} value={br.id}>
                      {br.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Observation Category
                </label>
                <select
                  value={obsType}
                  onChange={(e) => setObsType(e.target.value as VendorObservationType)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                >
                  {VENDOR_OBSERVATION_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Outcome</label>
                <select
                  value={obsOutcome}
                  onChange={(e) => setObsOutcome(e.target.value as VendorObservationOutcome)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                >
                  <option value="Positive">Positive</option>
                  <option value="Neutral">Neutral</option>
                  <option value="Issue Logged">Issue Logged</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Related PO (Optional)
                </label>
                <select
                  value={obsPoId}
                  onChange={(e) => setObsPoId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                >
                  <option value="">None</option>
                  {purchases.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.orderNumber}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Delivered On Time?
                </label>
                <select
                  value={obsDeliveredOnTime}
                  onChange={(e) =>
                    setObsDeliveredOnTime(e.target.value as 'yes' | 'no' | 'na')
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                >
                  <option value="yes">Yes</option>
                  <option value="no">No (Delayed)</option>
                  <option value="na">Not Applicable</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Delay Days
                </label>
                <input
                  type="number"
                  min={0}
                  value={obsDelayDays}
                  onChange={(e) => setObsDelayDays(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Damaged / Rejected Qty
                </label>
                <input
                  type="number"
                  min={0}
                  value={obsRejectedQty}
                  onChange={(e) => setObsRejectedQty(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Factual Observation Notes (No Patient PII)
                </label>
                <textarea
                  rows={3}
                  value={obsNotes}
                  onChange={(e) => setObsNotes(e.target.value)}
                  placeholder="Document verified delivery, seal, invoice, or packaging details..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setIsObsModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => void handleSaveObservation()}
                className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Save Observation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CONFIGURE BUDGET */}
      {isBudgetModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Configure Procurement Budget
            </h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Branch</label>
                <select
                  value={budBranchId}
                  onChange={(e) => setBudBranchId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                >
                  {accessibleBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Department (or All)
                  </label>
                  <input
                    type="text"
                    value={budDepartment}
                    onChange={(e) => setBudDepartment(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Period Label
                  </label>
                  <input
                    type="text"
                    value={budPeriodLabel}
                    onChange={(e) => setBudPeriodLabel(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Start</label>
                  <input
                    type="date"
                    value={budStart}
                    onChange={(e) => setBudStart(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">End</label>
                  <input
                    type="date"
                    value={budEnd}
                    onChange={(e) => setBudEnd(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Allocated Budget (INR)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={budAmountInr}
                    onChange={(e) => setBudAmountInr(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Alert Threshold (%)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={100}
                    value={budThresholdPct}
                    onChange={(e) => setBudThresholdPct(Number(e.target.value || 80))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Notes</label>
                <input
                  type="text"
                  value={budNotes}
                  onChange={(e) => setBudNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setIsBudgetModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => void handleSaveBudget()}
                className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                Save Budget
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
