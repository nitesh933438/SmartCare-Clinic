import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import {
  WasteCategoryConfig,
  WasteCategoryType,
  WasteChecklistItemConfig,
  WasteCollectionRecord,
  WasteComplianceExceptionRecord,
  WasteExceptionSeverity,
  WasteExceptionType,
  WasteHandoverRecord,
  WasteQuantityUnit,
  WasteStorageLocation,
} from '../types/clinic';
import {
  WASTE_CATEGORY_TYPES,
  VALID_WASTE_UNITS,
  WASTE_EXCEPTION_TYPES,
  WASTE_EXCEPTION_SEVERITIES,
  canRoleConfigureWasteCategories,
  canRoleConfigureStorageLocations,
  canRoleManageWasteAgencies,
  canRoleRecordWasteCollection,
  canRoleVerifyWasteCollection,
  canRoleTransferToStorage,
  canRoleAdjustStorageQuantity,
  canRoleApproveHandover,
  canRoleConfirmDisposal,
  canRoleReportWasteException,
  canRoleManageComplianceExceptions,
  canRoleViewWasteExpenses,
  computeStorageDurationHours,
  isStoredCollectionOverdue,
  buildZeroPiiAgencySummary,
} from '../lib/biomedicalWaste';
import { canStaffAccessBranch } from '../lib/branchIsolation';
import {
  Recycle,
  Plus,
  CheckCircle2,
  AlertTriangle,
  Archive,
  Truck,
  ShieldCheck,
  ClipboardList,
  Layers,
  Clock,
  Lock,
  Search,
  History,
  X,
  Building2,
  FileText,
  IndianRupee,
  ShieldAlert,
  Loader2,
  Info,
} from 'lucide-react';

type WasteTab =
  | 'dashboard'
  | 'collections'
  | 'storage'
  | 'handovers'
  | 'agencies'
  | 'compliance'
  | 'categories';

function formatRupeesFromPaise(paise: number): string {
  const rupees = (paise || 0) / 100;
  return `₹${rupees.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function getCollectionStatusBadge(status: WasteCollectionRecord['status']): string {
  switch (status) {
    case 'Recorded':
      return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
    case 'Verified':
      return 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300';
    case 'In Temporary Storage':
      return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300';
    case 'Pending Handover':
      return 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300';
    case 'Handed Over':
      return 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300';
    case 'Disposal Confirmed':
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300';
    case 'Exception':
      return 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300';
    default:
      return 'bg-slate-100 text-slate-700';
  }
}

function getExceptionStatusBadge(status: WasteComplianceExceptionRecord['status']): string {
  switch (status) {
    case 'Open':
      return 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300';
    case 'Corrective Action Assigned':
      return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300';
    case 'In Progress':
      return 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300';
    case 'Resolved':
      return 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300';
    case 'Closed':
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300';
    default:
      return 'bg-slate-100 text-slate-700';
  }
}

function getSeverityBadge(severity: WasteExceptionSeverity): string {
  switch (severity) {
    case 'Critical':
      return 'bg-rose-600 text-white';
    case 'High':
      return 'bg-amber-500 text-white';
    case 'Medium':
      return 'bg-sky-600 text-white';
    case 'Low':
      return 'bg-slate-500 text-white';
    default:
      return 'bg-slate-500 text-white';
  }
}

export const BiomedicalWastePage: React.FC = () => {
  const { currentUser } = useAuth();
  const { language } = useLanguage();
  const {
    canPerform,
    isSyncing,
    branches,
    activeBranchId,
    staff,
    wasteCategories,
    wasteCollections,
    wasteStorageLocations,
    wasteAgencies,
    wasteHandovers,
    wasteDisposals,
    wasteChecklists,
    wasteExceptions,
    addWasteCategory,
    editWasteCategory,
    recordWasteCollection,
    verifyWasteCollection,
    addWasteStorageLocation,
    moveCollectionToTemporaryStorage,
    adjustWasteStorageStock,
    registerWasteAgency,
    editWasteAgency,
    createWasteHandover,
    confirmClinicWasteDisposal,
    flagClinicHandoverException,
    saveWasteChecklist,
    reportWasteException,
    assignWasteExceptionAction,
    resolveWasteException,
    closeWasteException,
    getWasteDashboardMetrics,
  } = useData();

  const role = currentUser?.role;
  const isHi = language === 'hi';

  const [activeTab, setActiveTab] = useState<WasteTab>('dashboard');
  const [branchFilter, setBranchFilter] = useState<string>(
    role === 'Admin' ? 'all' : activeBranchId || 'branch-main'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);

  // Modal states
  const [showCollectionModal, setShowCollectionModal] = useState(false);
  const [transferCollectionTarget, setTransferCollectionTarget] =
    useState<WasteCollectionRecord | null>(null);
  const [historyCollectionTarget, setHistoryCollectionTarget] =
    useState<WasteCollectionRecord | null>(null);
  const [historyHandoverTarget, setHistoryHandoverTarget] = useState<WasteHandoverRecord | null>(
    null
  );
  const [showStorageModal, setShowStorageModal] = useState(false);
  const [adjustStorageTarget, setAdjustStorageTarget] = useState<WasteStorageLocation | null>(null);
  const [showHandoverModal, setShowHandoverModal] = useState(false);
  const [disposalHandoverTarget, setDisposalHandoverTarget] = useState<WasteHandoverRecord | null>(
    null
  );
  const [showAgencyModal, setShowAgencyModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState<WasteCategoryConfig | null>(null);
  const [showChecklistModal, setShowChecklistModal] = useState(false);
  const [showExceptionModal, setShowExceptionModal] = useState(false);
  const [assignExceptionTarget, setAssignExceptionTarget] =
    useState<WasteComplianceExceptionRecord | null>(null);
  const [resolveExceptionTarget, setResolveExceptionTarget] =
    useState<WasteComplianceExceptionRecord | null>(null);

  const todayIso = new Date().toISOString().slice(0, 10);
  const nowTime24 = new Date().toTimeString().slice(0, 5);

  // Form states — Collection
  const [colBranchId, setColBranchId] = useState(activeBranchId || 'branch-main');
  const [colDept, setColDept] = useState('OPD');
  const [colRoom, setColRoom] = useState('Procedure Room 1');
  const [colDate, setColDate] = useState(todayIso);
  const [colTime, setColTime] = useState(nowTime24);
  const [colCategoryId, setColCategoryId] = useState('');
  const [colQuantity, setColQuantity] = useState('1.5');
  const [colUnit, setColUnit] = useState<WasteQuantityUnit>('kg');
  const [colRemarks, setColRemarks] = useState('');

  // Form states — Transfer to storage
  const [transferStorageId, setTransferStorageId] = useState('');
  const [transferNote, setTransferNote] = useState('');

  // Form states — New Storage Location
  const [locName, setLocName] = useState('');
  const [locBranchId, setLocBranchId] = useState(activeBranchId || 'branch-main');
  const [locDept, setLocDept] = useState('Facility Operations');
  const [locRoom, setLocRoom] = useState('');
  const [locMaxHours, setLocMaxHours] = useState('48');
  const [locCapacity, setLocCapacity] = useState('');

  // Form states — Storage Adjustment
  const [adjCategoryId, setAdjCategoryId] = useState('');
  const [adjDelta, setAdjDelta] = useState('');
  const [adjUnit, setAdjUnit] = useState<WasteQuantityUnit>('kg');
  const [adjReason, setAdjReason] = useState('');

  // Form states — Handover
  const [hoBranchId, setHoBranchId] = useState(activeBranchId || 'branch-main');
  const [hoAgencyId, setHoAgencyId] = useState('');
  const [hoSelectedColIds, setHoSelectedColIds] = useState<string[]>([]);
  const [hoDate, setHoDate] = useState(todayIso);
  const [hoTime, setHoTime] = useState(nowTime24);
  const [hoReceiver, setHoReceiver] = useState('');
  const [hoManifestRef, setHoManifestRef] = useState('');
  const [hoDocKey, setHoDocKey] = useState('private/waste-manifests/manifest-001.pdf');
  const [hoFeeRupees, setHoFeeRupees] = useState('1200');
  const [hoRemarks, setHoRemarks] = useState('');

  // Form states — Disposal Confirmation
  const [dispDate, setDispDate] = useState(todayIso);
  const [dispMethod, setDispMethod] = useState('Authorized Treatment Facility Processing');
  const [dispCertRef, setDispCertRef] = useState('');
  const [dispDocKey, setDispDocKey] = useState('private/waste-disposals/disposal-cert-001.pdf');
  const [dispFeeRupees, setDispFeeRupees] = useState('0');
  const [dispRemarks, setDispRemarks] = useState('');

  // Form states — Agency
  const [agName, setAgName] = useState('');
  const [agAuthRef, setAgAuthRef] = useState('');
  const [agContact, setAgContact] = useState('');
  const [agPhone, setAgPhone] = useState('');
  const [agEmail, setAgEmail] = useState('');
  const [agAddress, setAgAddress] = useState('');
  const [agFeeRupees, setAgFeeRupees] = useState('1200');
  const [agBranches, setAgBranches] = useState<string[]>(['branch-main']);
  const [agCatIds, setAgCatIds] = useState<string[]>([]);

  // Form states — Category
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<WasteCategoryType>('Biomedical Infectious Waste');
  const [catDesc, setCatDesc] = useState('');
  const [catInstructions, setCatInstructions] = useState('');
  const [catContainer, setCatContainer] = useState('');
  const [catUnit, setCatUnit] = useState<WasteQuantityUnit>('kg');
  const [catMaxHours, setCatMaxHours] = useState('48');

  // Form states — Checklist
  const [chkTitle, setChkTitle] = useState('Daily Internal Segregation & Holding Inspection');
  const [chkBranchId, setChkBranchId] = useState(activeBranchId || 'branch-main');
  const [chkDept, setChkDept] = useState('OPD & Clinical Areas');
  const [chkDate, setChkDate] = useState(todayIso);
  const [chkCompleteNow, setChkCompleteNow] = useState(true);
  const [chkItems, setChkItems] = useState<WasteChecklistItemConfig[]>([
    {
      id: 'item_1',
      label: 'Configured clinic waste containers are properly labeled and closed',
      required: true,
      checked: true,
    },
    {
      id: 'item_2',
      label: 'Sharps containers are below fill limit and puncture-safe',
      required: true,
      checked: true,
    },
    {
      id: 'item_3',
      label: 'Temporary storage holding log matches physical quantities',
      required: true,
      checked: true,
    },
  ]);

  // Form states — Exception
  const [exBranchId, setExBranchId] = useState(activeBranchId || 'branch-main');
  const [exDept, setExDept] = useState('OPD');
  const [exType, setExType] = useState<WasteExceptionType>('Segregation Mistake');
  const [exSeverity, setExSeverity] = useState<WasteExceptionSeverity>('Medium');
  const [exDesc, setExDesc] = useState('');

  // Form states — Assign / Resolve Exception
  const [assignStaffUid, setAssignStaffUid] = useState('');
  const [assignPlan, setAssignPlan] = useState('');
  const [assignDueDate, setAssignDueDate] = useState(todayIso);
  const [resolveNotes, setResolveNotes] = useState('');
  const [resolveDocKey, setResolveDocKey] = useState('');

  const accessibleBranches = useMemo(
    () => branches.filter((b) => canStaffAccessBranch(currentUser, b.id)),
    [branches, currentUser]
  );

  const effectiveBranchFilter = useMemo(() => {
    if (role === 'Admin') return branchFilter;
    if (branchFilter !== 'all' && canStaffAccessBranch(currentUser, branchFilter)) {
      return branchFilter;
    }
    return activeBranchId || accessibleBranches[0]?.id || 'branch-main';
  }, [role, branchFilter, currentUser, activeBranchId, accessibleBranches]);

  const branchScoped = <T extends { branchId?: string }>(items: T[]): T[] => {
    return items.filter((item) => {
      const targetBranchId = item.branchId || 'branch-main';
      if (role !== 'Admin' && !canStaffAccessBranch(currentUser, targetBranchId)) {
        return false;
      }
      if (effectiveBranchFilter !== 'all' && targetBranchId !== effectiveBranchFilter) {
        return false;
      }
      return true;
    });
  };

  const visibleCollections = useMemo(() => {
    const scoped = branchScoped(wasteCollections);
    const q = searchQuery.trim().toLowerCase();
    return scoped.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.collectionCode.toLowerCase().includes(q) ||
        c.categoryName.toLowerCase().includes(q) ||
        c.department.toLowerCase().includes(q) ||
        c.room.toLowerCase().includes(q) ||
        c.responsibleStaffName.toLowerCase().includes(q)
      );
    });
  }, [wasteCollections, effectiveBranchFilter, role, currentUser, searchQuery, statusFilter]);

  const visibleStorageLocations = useMemo(
    () => branchScoped(wasteStorageLocations),
    [wasteStorageLocations, effectiveBranchFilter, role, currentUser]
  );

  const visibleHandovers = useMemo(
    () => branchScoped(wasteHandovers),
    [wasteHandovers, effectiveBranchFilter, role, currentUser]
  );

  const visibleDisposals = useMemo(
    () => branchScoped(wasteDisposals),
    [wasteDisposals, effectiveBranchFilter, role, currentUser]
  );

  const visibleChecklists = useMemo(
    () => branchScoped(wasteChecklists),
    [wasteChecklists, effectiveBranchFilter, role, currentUser]
  );

  const visibleExceptions = useMemo(
    () => branchScoped(wasteExceptions),
    [wasteExceptions, effectiveBranchFilter, role, currentUser]
  );

  const visibleAgencies = useMemo(() => {
    if (effectiveBranchFilter === 'all') return wasteAgencies;
    return wasteAgencies.filter(
      (a) => a.branchIds.includes('all') || a.branchIds.includes(effectiveBranchFilter)
    );
  }, [wasteAgencies, effectiveBranchFilter]);

  const metrics = useMemo(
    () => getWasteDashboardMetrics({ branchId: effectiveBranchFilter }),
    [getWasteDashboardMetrics, effectiveBranchFilter]
  );

  const permittedActiveCategories = useMemo(
    () =>
      wasteCategories.filter(
        (c) => c.active && canRoleRecordWasteCollection(role, c.categoryType)
      ),
    [wasteCategories, role]
  );

  const eligibleCollectionsForHandover = useMemo(
    () =>
      wasteCollections.filter(
        (c) =>
          c.branchId === hoBranchId &&
          !c.handoverId &&
          (c.status === 'Verified' ||
            c.status === 'In Temporary Storage' ||
            c.status === 'Pending Handover')
      ),
    [wasteCollections, hoBranchId]
  );

  const branchNameById = (id: string) =>
    branches.find((b) => b.id === id)?.name || id;

  const notifyResult = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.message === message ? null : prev));
    }, 6000);
  };

  if (!canPerform('biomedicalWaste', 'view')) {
    return (
      <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3">
        <div className="w-12 h-12 rounded-xl bg-rose-100 dark:bg-rose-900/30 text-rose-600 mx-auto flex items-center justify-center">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          {isHi ? 'अनुमति अस्वीकृत' : 'Permission Denied'}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          {isHi
            ? 'आपके खाते को जैव-चिकित्सा अपशिष्ट प्रबंधन मॉड्यूल देखने की अनुमति नहीं है।'
            : 'Your staff role does not have permission to access the Biomedical Waste Management module.'}
        </p>
      </div>
    );
  }

  if (isSyncing) {
    return (
      <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center gap-3 text-slate-600 dark:text-slate-300">
        <Loader2 className="w-5 h-5 animate-spin text-teal-600" />
        <span className="text-sm font-medium">
          {isHi ? 'अपशिष्ट रिकॉर्ड लोड हो रहे हैं...' : 'Loading biomedical waste records...'}
        </span>
      </div>
    );
  }

  // Action handlers
  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const qty = Number(colQuantity);
      const selectedCatId = colCategoryId || permittedActiveCategories[0]?.id || '';
      const created = await recordWasteCollection({
        branchId: colBranchId,
        department: colDept,
        room: colRoom,
        collectionDate: colDate,
        collectionTime: colTime,
        categoryId: selectedCatId,
        quantity: qty,
        unit: colUnit,
        remarks: colRemarks || undefined,
      });
      setShowCollectionModal(false);
      setColRemarks('');
      notifyResult('success', `Recorded waste collection ${created.collectionCode}.`);
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Failed to record collection.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyCollection = async (col: WasteCollectionRecord) => {
    setSubmitting(true);
    try {
      const updated = await verifyWasteCollection({ collectionId: col.id });
      notifyResult('success', `Verified waste collection ${updated.collectionCode}.`);
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransferToStorage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferCollectionTarget) return;
    setSubmitting(true);
    try {
      await moveCollectionToTemporaryStorage({
        collectionId: transferCollectionTarget.id,
        storageLocationId: transferStorageId,
        note: transferNote || undefined,
      });
      notifyResult(
        'success',
        `Transferred ${transferCollectionTarget.collectionCode} to temporary storage (disposal still pending).`
      );
      setTransferCollectionTarget(null);
      setTransferNote('');
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Storage transfer failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateStorageLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await addWasteStorageLocation({
        name: locName,
        branchId: locBranchId,
        department: locDept,
        roomOrArea: locRoom,
        maxHoldingHours: Number(locMaxHours),
        capacityDescription: locCapacity || undefined,
      });
      setShowStorageModal(false);
      setLocName('');
      setLocRoom('');
      setLocCapacity('');
      notifyResult('success', `Configured temporary storage ${created.locationCode}.`);
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Failed to create location.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdjustStorageStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustStorageTarget) return;
    setSubmitting(true);
    try {
      const updated = await adjustWasteStorageStock({
        storageLocationId: adjustStorageTarget.id,
        categoryId: adjCategoryId || wasteCategories[0]?.id || '',
        deltaQuantity: Number(adjDelta),
        unit: adjUnit,
        reason: adjReason,
      });
      setAdjustStorageTarget(null);
      setAdjDelta('');
      setAdjReason('');
      notifyResult('success', `Recorded audited stock adjustment for ${updated.locationCode}.`);
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Stock adjustment failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateHandover = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const feePaise = Math.round(Number(hoFeeRupees || '0') * 100);
      const created = await createWasteHandover({
        branchId: hoBranchId,
        agencyId: hoAgencyId,
        collectionIds: hoSelectedColIds,
        handoverDate: hoDate,
        handoverTime: hoTime,
        receivingPersonName: hoReceiver,
        manifestReferenceNumber: hoManifestRef,
        documentStorageKeys: hoDocKey
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        serviceChargePaise: feePaise,
        remarks: hoRemarks || undefined,
      });
      setShowHandoverModal(false);
      setHoSelectedColIds([]);
      setHoReceiver('');
      setHoManifestRef('');
      setHoRemarks('');
      notifyResult(
        'success',
        `Created authorized handover ${created.handoverCode}. Disposal confirmation remains pending until verified.`
      );
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Handover creation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDisposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disposalHandoverTarget) return;
    setSubmitting(true);
    try {
      const feePaise = Math.round(Number(dispFeeRupees || '0') * 100);
      const created = await confirmClinicWasteDisposal({
        handoverId: disposalHandoverTarget.id,
        disposalDate: dispDate,
        disposalMethodReference: dispMethod,
        certificateOrManifestRef: dispCertRef,
        documentStorageKeys: dispDocKey
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        disposalFeePaise: feePaise,
        remarks: dispRemarks || undefined,
      });
      setDisposalHandoverTarget(null);
      setDispCertRef('');
      setDispRemarks('');
      notifyResult('success', `Confirmed verified disposal ${created.disposalCode}.`);
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Disposal confirmation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFlagHandoverException = async (ho: WasteHandoverRecord) => {
    const reason = 'Documentation discrepancy or delayed disposal confirmation flagged for review.';
    setSubmitting(true);
    try {
      await flagClinicHandoverException({ handoverId: ho.id, reason });
      notifyResult('success', `Flagged handover ${ho.handoverCode} with Exception status.`);
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Failed to flag exception.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterAgency = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await registerWasteAgency({
        name: agName,
        authorizationReference: agAuthRef,
        contactPerson: agContact,
        phone: agPhone,
        email: agEmail,
        address: agAddress,
        branchIds: agBranches.length > 0 ? agBranches : ['branch-main'],
        acceptedCategoryIds:
          agCatIds.length > 0 ? agCatIds : wasteCategories.filter((c) => c.active).map((c) => c.id),
        serviceFeePaisePerPickup: Math.round(Number(agFeeRupees || '0') * 100),
      });
      setShowAgencyModal(false);
      setAgName('');
      setAgAuthRef('');
      setAgContact('');
      setAgPhone('');
      setAgEmail('');
      setAgAddress('');
      notifyResult('success', `Registered authorized waste agency ${created.agencyCode}.`);
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Failed to register agency.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingCategory) {
        const updated = await editWasteCategory({
          categoryId: editingCategory.id,
          name: catName,
          categoryType: catType,
          description: catDesc,
          segregationInstructions: catInstructions,
          containerLabel: catContainer,
          defaultUnit: catUnit,
          maxStorageHours: Number(catMaxHours),
        });
        notifyResult('success', `Updated waste category ${updated.categoryCode}.`);
      } else {
        const created = await addWasteCategory({
          name: catName,
          categoryType: catType,
          description: catDesc,
          segregationInstructions: catInstructions,
          containerLabel: catContainer || undefined,
          defaultUnit: catUnit,
          maxStorageHours: Number(catMaxHours),
        });
        notifyResult('success', `Created waste category ${created.categoryCode}.`);
      }
      setShowCategoryModal(false);
      setEditingCategory(null);
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Failed to save waste category.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await saveWasteChecklist({
        title: chkTitle,
        branchId: chkBranchId,
        department: chkDept,
        inspectionDate: chkDate,
        items: chkItems,
        completeNow: chkCompleteNow,
      });
      setShowChecklistModal(false);
      notifyResult(
        'success',
        `Saved internal operational checklist ${created.checklistCode} (${created.status}).`
      );
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Failed to save checklist.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReportException = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await reportWasteException({
        branchId: exBranchId,
        department: exDept,
        exceptionType: exType,
        severity: exSeverity,
        description: exDesc,
      });
      setShowExceptionModal(false);
      setExDesc('');
      notifyResult('success', `Reported waste exception ${created.exceptionCode}.`);
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Failed to report exception.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssignException = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignExceptionTarget) return;
    const assignee = staff.find((s) => (s.uid || s.id) === assignStaffUid) || staff[0];
    if (!assignee) {
      notifyResult('error', 'Select an eligible staff member to assign.');
      return;
    }
    setSubmitting(true);
    try {
      const updated = await assignWasteExceptionAction({
        exceptionId: assignExceptionTarget.id,
        assigneeUid: assignee.uid || assignee.id,
        assigneeName: assignee.name,
        assigneeRole: assignee.role,
        correctiveActionPlan: assignPlan,
        targetResolutionDate: assignDueDate,
      });
      setAssignExceptionTarget(null);
      setAssignPlan('');
      notifyResult('success', `Assigned corrective action on ${updated.exceptionCode}.`);
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Assignment failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolveException = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveExceptionTarget) return;
    setSubmitting(true);
    try {
      const keys = resolveDocKey
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const updated = await resolveWasteException({
        exceptionId: resolveExceptionTarget.id,
        resolutionNotes: resolveNotes,
        resolutionEvidenceKeys: keys.length > 0 ? keys : undefined,
      });
      setResolveExceptionTarget(null);
      setResolveNotes('');
      setResolveDocKey('');
      notifyResult('success', `Marked exception ${updated.exceptionCode} as Resolved.`);
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Resolution failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseException = async (ex: WasteComplianceExceptionRecord) => {
    setSubmitting(true);
    try {
      const updated = await closeWasteException({
        exceptionId: ex.id,
        closureNote: 'Corrective action verified and compliance audit trail locked.',
      });
      notifyResult('success', `Closed and locked exception ${updated.exceptionCode}.`);
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Failed to close exception.');
    } finally {
      setSubmitting(false);
    }
  };

  const openCategoryEditor = (cat?: WasteCategoryConfig) => {
    if (cat) {
      setEditingCategory(cat);
      setCatName(cat.name);
      setCatType(cat.categoryType);
      setCatDesc(cat.description);
      setCatInstructions(cat.segregationInstructions);
      setCatContainer(cat.containerLabel || '');
      setCatUnit(cat.defaultUnit);
      setCatMaxHours(String(cat.maxStorageHours));
    } else {
      setEditingCategory(null);
      setCatName('');
      setCatType('Other Configured Clinic Waste');
      setCatDesc('');
      setCatInstructions('');
      setCatContainer('');
      setCatUnit('kg');
      setCatMaxHours('48');
    }
    setShowCategoryModal(true);
  };

  const tabs: { id: WasteTab; label: string; icon: React.ElementType; count?: number }[] = [
    {
      id: 'dashboard',
      label: isHi ? 'डैशबोर्ड एवं रिपोर्ट' : 'Dashboard & Reports',
      icon: Recycle,
    },
    {
      id: 'collections',
      label: isHi ? 'अपशिष्ट संग्रह' : 'Collection Records',
      icon: ClipboardList,
      count: visibleCollections.length,
    },
    {
      id: 'storage',
      label: isHi ? 'अस्थायी भंडारण' : 'Temporary Storage',
      icon: Archive,
      count: visibleStorageLocations.length,
    },
    {
      id: 'handovers',
      label: isHi ? 'हैंडओवर और निपटान' : 'Handover & Disposal',
      icon: Truck,
      count: visibleHandovers.length,
    },
    {
      id: 'agencies',
      label: isHi ? 'अधिकृत एजेंसियां' : 'Waste Agencies',
      icon: Building2,
      count: visibleAgencies.length,
    },
    {
      id: 'compliance',
      label: isHi ? 'अनुपालन एवं अपवाद' : 'Compliance & Exceptions',
      icon: ShieldCheck,
      count: metrics.openExceptionsCount,
    },
    {
      id: 'categories',
      label: isHi ? 'अपशिष्ट श्रेणियां' : 'Waste Categories',
      icon: Layers,
      count: wasteCategories.length,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl bg-slate-900 text-white p-6 border border-slate-800 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-teal-500/20 border border-teal-400/40 flex items-center justify-center text-teal-300">
              <Recycle className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">
                {isHi
                  ? 'जैव-चिकित्सा अपशिष्ट प्रबंधन एवं निपटान ट्रैकिंग'
                  : 'Biomedical Waste Management & Disposal Tracking'}
              </h1>
              <p className="text-xs text-slate-300">
                {isHi
                  ? 'संग्रह, अस्थायी भंडारण, अधिकृत एजेंसी हैंडओवर, सत्यापित निपटान और आंतरिक अनुपालन ऑडिट'
                  : 'Segregation collection, temporary storage tracking, authorized handover, verified disposal confirmation & internal audit trail'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Branch selector */}
          <select
            aria-label="Filter by branch"
            value={effectiveBranchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs font-medium text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            {role === 'Admin' && (
              <option value="all">{isHi ? 'सभी शाखाएं' : 'All Clinic Branches'}</option>
            )}
            {accessibleBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          {permittedActiveCategories.length > 0 && (
            <button
              onClick={() => {
                setColBranchId(
                  effectiveBranchFilter === 'all' ? activeBranchId || 'branch-main' : effectiveBranchFilter
                );
                const firstCat = permittedActiveCategories[0];
                if (firstCat) {
                  setColCategoryId(firstCat.id);
                  setColUnit(firstCat.defaultUnit);
                }
                setShowCollectionModal(true);
              }}
              className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {isHi ? 'अपशिष्ट संग्रह दर्ज करें' : 'Record Waste Collection'}
            </button>
          )}

          {canRoleReportWasteException(role) && (
            <button
              onClick={() => {
                setExBranchId(
                  effectiveBranchFilter === 'all' ? activeBranchId || 'branch-main' : effectiveBranchFilter
                );
                setShowExceptionModal(true);
              }}
              className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
            >
              <AlertTriangle className="w-4 h-4" />
              {isHi ? 'अपवाद रिपोर्ट करें' : 'Report Exception'}
            </button>
          )}
        </div>
      </div>

      {/* Role Notice for Accountant */}
      {role === 'Accountant' && (
        <div className="p-3.5 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 flex items-center gap-2.5 text-xs text-sky-900 dark:text-sky-200">
          <Info className="w-4 h-4 text-sky-600 shrink-0" />
          <span>
            <strong>Read-Only Financial Oversight:</strong> Accountant access displays authorized
            waste-management service charges, agency summaries, and aggregate dashboards without
            patient PII or operational write permissions.
          </span>
        </div>
      )}

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{feedback.message}</span>
          <button onClick={() => setFeedback(null)} className="p-1 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white dark:bg-teal-600'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ====================================================================
          TAB 1: DASHBOARD & REPORTS
      ==================================================================== */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          {/* KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs font-medium text-slate-500">Total Collections</div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                {metrics.totalCollectionsCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Pending handover: <strong className="text-amber-600">{metrics.pendingHandoversCount}</strong>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs font-medium text-slate-500">Handed Over (Awaiting Disposal)</div>
              <div className="text-2xl font-bold text-purple-600 dark:text-purple-400 mt-1">
                {metrics.handedOverAwaitingDisposalCount}
              </div>
              <div className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1">
                Disposal Confirmed: <strong>{metrics.disposalConfirmationsCount}</strong>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs font-medium text-slate-500">Overdue Storage Alerts</div>
              <div
                className={`text-2xl font-bold mt-1 ${
                  metrics.overdueStorageAlertsCount > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {metrics.overdueStorageAlertsCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Open exceptions: <strong className="text-rose-600">{metrics.openExceptionsCount}</strong> ·
                Actions: <strong>{metrics.openCorrectiveActionsCount}</strong>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs font-medium text-slate-500 flex items-center gap-1">
                <IndianRupee className="w-3.5 h-3.5 text-teal-600" />
                Waste Service Charges
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                {canRoleViewWasteExpenses(role)
                  ? formatRupeesFromPaise(metrics.totalWasteServiceCostPaise)
                  : 'Restricted'}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {canRoleViewWasteExpenses(role)
                  ? 'Authorized agency & disposal fees (zero patient PII)'
                  : 'Visible to Admin & Accountant roles'}
              </div>
            </div>
          </div>

          {/* Two-Column Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Waste by Category */}
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Waste Generated by Category
              </h3>
              {metrics.wasteByCategory.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  No waste collection entries recorded in the selected branch scope.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {metrics.wasteByCategory.map((item) => (
                    <div
                      key={`${item.categoryId}_${item.unit}`}
                      className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60"
                    >
                      <div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          {item.categoryName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {item.categoryType} · {item.collectionsCount} record(s)
                        </div>
                      </div>
                      <div className="text-sm font-bold text-teal-700 dark:text-teal-400">
                        {item.totalQuantity} {item.unit}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Department Summary */}
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Department-wise Collection Summary
              </h3>
              {metrics.departmentSummary.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  No department collection data available.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="text-[11px] uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="py-2">Department</th>
                        <th className="py-2 text-right">Records</th>
                        <th className="py-2 text-right">Total Qty</th>
                        <th className="py-2 text-right">Pending Handover</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {metrics.departmentSummary.map((dept) => (
                        <tr key={dept.department}>
                          <td className="py-2.5 font-medium text-slate-900 dark:text-white">
                            {dept.department}
                          </td>
                          <td className="py-2.5 text-right">{dept.collectionsCount}</td>
                          <td className="py-2.5 text-right font-semibold">{dept.totalQuantity}</td>
                          <td className="py-2.5 text-right">
                            <span className="font-semibold text-amber-600 dark:text-amber-400">
                              {dept.pendingHandoverCount}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Monthly Trends & Storage Overview */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Monthly Waste Trends</h3>
              {metrics.monthlyTrends.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">No monthly trend entries yet.</p>
              ) : (
                <div className="space-y-2">
                  {metrics.monthlyTrends.map((m) => (
                    <div
                      key={m.month}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs"
                    >
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {m.month}
                      </span>
                      <span className="text-slate-600 dark:text-slate-400">
                        {m.collectionsCount} collections · {m.totalQuantity} units
                      </span>
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {m.confirmedDisposalsCount} confirmed disposal(s)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Temporary Storage Status
              </h3>
              {metrics.temporaryStorageSummary.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  No temporary storage locations configured for this branch.
                </p>
              ) : (
                <div className="space-y-2">
                  {metrics.temporaryStorageSummary.map((s) => (
                    <div
                      key={s.locationId}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {s.locationName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {branchNameById(s.branchId)} · Limit {s.maxHoldingHours}h
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {s.totalStoredQuantity} stored ({s.categoryBreakdownCount} cat.)
                        </div>
                        {s.overdueCollectionsCount > 0 ? (
                          <span className="text-[11px] font-semibold text-rose-600">
                            {s.overdueCollectionsCount} overdue alert(s)
                          </span>
                        ) : (
                          <span className="text-[11px] text-emerald-600">Within holding window</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
            All waste reports and dashboards aggregate operational clinic metrics only and contain zero patient PII.
          </p>
        </div>
      )}

      {/* ====================================================================
          TAB 2: WASTE COLLECTION RECORDS
      ==================================================================== */}
      {activeTab === 'collections' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search code, category, room, staff..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <select
              aria-label="Filter collection status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="all">All Statuses</option>
              <option value="Recorded">Recorded</option>
              <option value="Verified">Verified</option>
              <option value="In Temporary Storage">In Temporary Storage</option>
              <option value="Pending Handover">Pending Handover</option>
              <option value="Handed Over">Handed Over</option>
              <option value="Disposal Confirmed">Disposal Confirmed</option>
              <option value="Exception">Exception</option>
            </select>
          </div>

          {visibleCollections.length === 0 ? (
            <div className="text-center py-10 text-xs text-slate-500">
              No waste collection records match your filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[11px] uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5">Code / Date</th>
                    <th className="py-2.5">Branch & Area</th>
                    <th className="py-2.5">Category</th>
                    <th className="py-2.5">Quantity</th>
                    <th className="py-2.5">Responsible Staff</th>
                    <th className="py-2.5">Status</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {visibleCollections.map((col) => {
                    const storageLoc = wasteStorageLocations.find(
                      (l) => l.id === col.storageLocationId
                    );
                    const catCfg = wasteCategories.find((c) => c.id === col.categoryId);
                    const overdue = isStoredCollectionOverdue({
                      collection: col,
                      storageLocation: storageLoc,
                      category: catCfg,
                    });
                    return (
                      <tr key={col.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                        <td className="py-3">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {col.collectionCode}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {col.collectionDate} · {col.collectionTime}
                          </div>
                        </td>
                        <td className="py-3">
                          <div className="font-medium text-slate-800 dark:text-slate-200">
                            {col.department} — {col.room}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {branchNameById(col.branchId)}
                          </div>
                        </td>
                        <td className="py-3">
                          <div className="font-medium text-slate-900 dark:text-white">
                            {col.categoryName}
                          </div>
                          <div className="text-[11px] text-slate-500">{col.categoryType}</div>
                        </td>
                        <td className="py-3 font-bold text-slate-900 dark:text-white">
                          {col.quantity} {col.unit}
                        </td>
                        <td className="py-3">
                          <div>{col.responsibleStaffName}</div>
                          <div className="text-[11px] text-slate-500">{col.responsibleStaffRole}</div>
                        </td>
                        <td className="py-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${getCollectionStatusBadge(
                              col.status
                            )}`}
                          >
                            {col.status}
                          </span>
                          {overdue && (
                            <div className="text-[10px] font-bold text-rose-600 mt-0.5 flex items-center gap-1">
                              <Clock className="w-3 h-3" /> Overdue Storage
                            </div>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {col.status === 'Recorded' && canRoleVerifyWasteCollection(role) && (
                              <button
                                disabled={submitting}
                                onClick={() => handleVerifyCollection(col)}
                                className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Verify
                              </button>
                            )}
                            {(col.status === 'Recorded' || col.status === 'Verified') &&
                              canRoleTransferToStorage(role, col.categoryType) && (
                                <button
                                  disabled={submitting}
                                  onClick={() => {
                                    setTransferCollectionTarget(col);
                                    const branchLocs = wasteStorageLocations.filter(
                                      (l) => l.active && l.branchId === col.branchId
                                    );
                                    setTransferStorageId(branchLocs[0]?.id || '');
                                  }}
                                  className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  Move to Storage
                                </button>
                              )}
                            <button
                              onClick={() => setHistoryCollectionTarget(col)}
                              className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              title="View Chain of Custody"
                            >
                              <History className="w-3.5 h-3.5" />
                            </button>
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
      )}

      {/* ====================================================================
          TAB 3: TEMPORARY STORAGE MANAGEMENT
      ==================================================================== */}
      {activeTab === 'storage' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Temporary storage tracks held waste quantities and holding duration. Moving waste to
              temporary storage <strong>never</strong> marks waste as disposed.
            </p>
            {canRoleConfigureStorageLocations(role) && (
              <button
                onClick={() => {
                  setLocBranchId(
                    effectiveBranchFilter === 'all' ? activeBranchId || 'branch-main' : effectiveBranchFilter
                  );
                  setShowStorageModal(true);
                }}
                className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Storage Location
              </button>
            )}
          </div>

          {visibleStorageLocations.length === 0 ? (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">
              No temporary storage locations configured for this branch.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {visibleStorageLocations.map((loc) => {
                const stockEntries = Object.values(loc.categoryStock || {}) as any[];
                const storedCols = visibleCollections.filter(
                  (c) => c.storageLocationId === loc.id && c.status === 'In Temporary Storage'
                );
                return (
                  <div
                    key={loc.id}
                    className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          {loc.name}{' '}
                          <span className="text-xs font-normal text-slate-500">
                            ({loc.locationCode})
                          </span>
                        </div>
                        <div className="text-xs text-slate-500">
                          {branchNameById(loc.branchId)} · {loc.department} · {loc.roomOrArea}
                        </div>
                        <div className="text-[11px] text-amber-700 dark:text-amber-400 mt-1 font-medium">
                          Alert threshold: {loc.maxHoldingHours} hours
                          {loc.capacityDescription ? ` · ${loc.capacityDescription}` : ''}
                        </div>
                      </div>
                      {canRoleAdjustStorageQuantity(role) && (
                        <button
                          onClick={() => {
                            setAdjustStorageTarget(loc);
                            setAdjCategoryId(wasteCategories[0]?.id || '');
                            setAdjUnit(wasteCategories[0]?.defaultUnit || 'kg');
                          }}
                          className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Audited Adjustment
                        </button>
                      )}
                    </div>

                    {/* Category Stock */}
                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold uppercase text-slate-500">
                        Category-wise Held Stock
                      </div>
                      {stockEntries.length === 0 ? (
                        <div className="text-xs text-slate-500 italic">Currently empty (0 stored)</div>
                      ) : (
                        stockEntries.map((st) => {
                          const hoursHeld = st.oldestEntryAt
                            ? computeStorageDurationHours(st.oldestEntryAt)
                            : 0;
                          const isOverdue = st.quantity > 0 && hoursHeld > loc.maxHoldingHours;
                          return (
                            <div
                              key={st.categoryId}
                              className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs"
                            >
                              <div>
                                <div className="font-semibold text-slate-900 dark:text-white">
                                  {st.categoryName}
                                </div>
                                {st.quantity > 0 && (
                                  <div
                                    className={`text-[11px] ${
                                      isOverdue ? 'text-rose-600 font-bold' : 'text-slate-500'
                                    }`}
                                  >
                                    Oldest batch held: {hoursHeld}h {isOverdue ? '— OVERDUE' : ''}
                                  </div>
                                )}
                              </div>
                              <div className="font-bold text-slate-900 dark:text-white">
                                {st.quantity} {st.unit}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {storedCols.length > 0 && (
                      <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
                        Active stored collections ({storedCols.length}):{' '}
                        {storedCols.map((c) => c.collectionCode).join(', ')}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          TAB 4: AUTHORIZED HANDOVER & DISPOSAL TRACKING
      ==================================================================== */}
      {activeTab === 'handovers' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Handover dispatch and verified final disposal are tracked separately. Disposal is never
              auto-confirmed without authorized verification and private disposal documentation.
            </p>
            {canRoleApproveHandover(role) && (
              <button
                onClick={() => {
                  const targetBranch =
                    effectiveBranchFilter === 'all'
                      ? activeBranchId || 'branch-main'
                      : effectiveBranchFilter;
                  setHoBranchId(targetBranch);
                  const eligibleAg = wasteAgencies.find(
                    (a) => a.active && (a.branchIds.includes('all') || a.branchIds.includes(targetBranch))
                  );
                  setHoAgencyId(eligibleAg?.id || '');
                  setHoFeeRupees(String((eligibleAg?.serviceFeePaisePerPickup || 0) / 100));
                  setHoSelectedColIds([]);
                  setShowHandoverModal(true);
                }}
                className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                Create Authorized Handover
              </button>
            )}
          </div>

          {/* Handovers Table */}
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Waste Handover Manifests
            </h3>
            {visibleHandovers.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No handover records recorded in this branch scope.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-[11px] uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2">Handover / Manifest</th>
                      <th className="py-2">Agency & Receiver</th>
                      <th className="py-2">Category & Qty</th>
                      <th className="py-2">Charge</th>
                      <th className="py-2">Status</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {visibleHandovers.map((ho) => (
                      <tr key={ho.id}>
                        <td className="py-3">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {ho.handoverCode}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Manifest: {ho.manifestReferenceNumber} · {ho.handoverDate} {ho.handoverTime}
                          </div>
                        </td>
                        <td className="py-3">
                          <div className="font-medium text-slate-900 dark:text-white">
                            {ho.agencyName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Received by {ho.receivingPersonName} · {branchNameById(ho.branchId)}
                          </div>
                        </td>
                        <td className="py-3">
                          <div className="font-semibold">
                            {ho.quantity} {ho.unit}
                          </div>
                          <div className="text-[11px] text-slate-500">{ho.categoryName}</div>
                        </td>
                        <td className="py-3 font-medium">
                          {canRoleViewWasteExpenses(role)
                            ? formatRupeesFromPaise(ho.serviceChargePaise)
                            : '—'}
                        </td>
                        <td className="py-3">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded text-[11px] font-semibold ${getCollectionStatusBadge(
                              ho.status
                            )}`}
                          >
                            {ho.status}
                          </span>
                          {ho.disposalCode && (
                            <div className="text-[10px] text-emerald-600 font-semibold mt-0.5">
                              {ho.disposalCode}
                            </div>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {ho.status === 'Handed Over' && canRoleConfirmDisposal(role) && (
                              <>
                                <button
                                  onClick={() => {
                                    setDisposalHandoverTarget(ho);
                                    setDispDate(todayIso);
                                    setDispCertRef('');
                                    setDispDocKey(
                                      `private/waste-disposals/${ho.handoverCode.toLowerCase()}-cert.pdf`
                                    );
                                    setDispFeeRupees('0');
                                  }}
                                  className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  Confirm Disposal
                                </button>
                                <button
                                  disabled={submitting}
                                  onClick={() => handleFlagHandoverException(ho)}
                                  className="px-2 py-1 rounded border border-rose-300 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-[11px] font-semibold cursor-pointer"
                                >
                                  Flag Exception
                                </button>
                              </>
                            )}
                            <button
                              onClick={() => setHistoryHandoverTarget(ho)}
                              className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                              title="Chain of Custody"
                            >
                              <History className="w-3.5 h-3.5" />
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

          {/* Confirmed Disposals Table */}
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Verified Disposal Confirmations
            </h3>
            {visibleDisposals.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No verified disposal confirmations recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-[11px] uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2">Disposal Code</th>
                      <th className="py-2">Linked Handover & Agency</th>
                      <th className="py-2">Method & Certificate Ref</th>
                      <th className="py-2">Private Doc Key</th>
                      <th className="py-2">Verified By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {visibleDisposals.map((d) => (
                      <tr key={d.id}>
                        <td className="py-3">
                          <div className="font-bold text-emerald-700 dark:text-emerald-400">
                            {d.disposalCode}
                          </div>
                          <div className="text-[11px] text-slate-500">{d.disposalDate}</div>
                        </td>
                        <td className="py-3">
                          <div className="font-medium">
                            {d.handoverCode} · {d.agencyName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {d.quantity} {d.unit} {d.categoryName}
                          </div>
                        </td>
                        <td className="py-3">
                          <div>{d.disposalMethodReference}</div>
                          <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                            Ref: {d.certificateOrManifestRef}
                          </div>
                        </td>
                        <td className="py-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                          {d.documentStorageKeys.join(', ')}
                        </td>
                        <td className="py-3">
                          <div className="font-medium">{d.verifiedByName}</div>
                          <div className="text-[11px] text-slate-500">{d.verifiedByRole}</div>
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

      {/* ====================================================================
          TAB 5: WASTE AGENCIES / VENDORS
      ==================================================================== */}
      {activeTab === 'agencies' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Authorized waste-handling vendors store only operational agency metadata (zero patient
              PII).
            </p>
            {canRoleManageWasteAgencies(role) && (
              <button
                onClick={() => setShowAgencyModal(true)}
                className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Register Waste Agency
              </button>
            )}
          </div>

          {visibleAgencies.length === 0 ? (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">
              No authorized waste agencies configured for this branch.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {visibleAgencies.map((ag) => {
                const summary = buildZeroPiiAgencySummary({
                  agency: ag,
                  handovers: wasteHandovers,
                  disposals: wasteDisposals,
                });
                return (
                  <div
                    key={ag.id}
                    className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          {ag.name}{' '}
                          <span className="text-xs font-normal text-slate-500">
                            ({ag.agencyCode})
                          </span>
                        </div>
                        <div className="text-xs text-slate-500">
                          Auth Ref: {ag.authorizationReference}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            ag.active
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                              : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {ag.active ? 'Active' : 'Inactive'}
                        </span>
                        {canRoleManageWasteAgencies(role) && (
                          <button
                            disabled={submitting}
                            onClick={async () => {
                              try {
                                await editWasteAgency({ agencyId: ag.id, active: !ag.active });
                                notifyResult(
                                  'success',
                                  `${ag.name} marked ${!ag.active ? 'Active' : 'Inactive'}.`
                                );
                              } catch (err) {
                                notifyResult(
                                  'error',
                                  err instanceof Error ? err.message : 'Update failed.'
                                );
                              }
                            }}
                            className="text-[11px] font-semibold text-teal-600 hover:underline cursor-pointer"
                          >
                            {ag.active ? 'Deactivate' : 'Activate'}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                      <div>
                        Contact: <strong>{ag.contactPerson}</strong> · {ag.phone} · {ag.email}
                      </div>
                      <div className="text-slate-500">{ag.address}</div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <div>
                        <div className="text-[11px] text-slate-500">Handovers</div>
                        <div className="font-bold">{summary.totalHandoversCount}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Confirmed Disposals</div>
                        <div className="font-bold text-emerald-600">
                          {summary.confirmedDisposalsCount}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Total Charges</div>
                        <div className="font-bold">
                          {canRoleViewWasteExpenses(role)
                            ? formatRupeesFromPaise(summary.totalServiceChargesPaise)
                            : 'Restricted'}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          TAB 6: COMPLIANCE CHECKLISTS & EXCEPTIONS
      ==================================================================== */}
      {activeTab === 'compliance' && (
        <div className="space-y-6">
          {/* Disclaimer Banner */}
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong>Internal Operational Tools Only:</strong> Checklists and exception logs help
              clinic staff maintain internal segregation and disposal audit records. They are
              configurable by clinic administrators and do <strong>not</strong> constitute legal
              compliance certification or statutory regulatory approval.
            </span>
          </div>

          {/* Exceptions & Corrective Actions */}
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Waste Exceptions & Corrective Actions
              </h3>
              {canRoleReportWasteException(role) && (
                <button
                  onClick={() => setShowExceptionModal(true)}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Report Exception
                </button>
              )}
            </div>

            {visibleExceptions.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No compliance exceptions recorded in this branch scope.
              </p>
            ) : (
              <div className="space-y-3">
                {visibleExceptions.map((ex) => {
                  const isAssignee =
                    Boolean(ex.assignedToUid) &&
                    (ex.assignedToUid === currentUser?.uid || ex.assignedToUid === currentUser?.id);
                  return (
                    <div
                      key={ex.id}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                              {ex.exceptionCode}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${getSeverityBadge(
                                ex.severity
                              )}`}
                            >
                              {ex.severity}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold ${getExceptionStatusBadge(
                                ex.status
                              )}`}
                            >
                              {ex.status}
                            </span>
                            {ex.status === 'Closed' && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                                <Lock className="w-3 h-3" /> Immutable Audit Record
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                            {ex.exceptionType} · {ex.department} ({branchNameById(ex.branchId)})
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            {ex.description}
                          </p>
                        </div>

                        {ex.status !== 'Closed' && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {canRoleManageComplianceExceptions(role) && (
                              <button
                                onClick={() => {
                                  setAssignExceptionTarget(ex);
                                  setAssignStaffUid(staff[0]?.uid || staff[0]?.id || '');
                                  setAssignPlan(ex.correctiveActionPlan || '');
                                  setAssignDueDate(ex.targetResolutionDate || todayIso);
                                }}
                                className="px-2.5 py-1 rounded bg-slate-900 dark:bg-slate-700 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Assign Action
                              </button>
                            )}
                            {(canRoleManageComplianceExceptions(role) || isAssignee) &&
                              ex.status !== 'Resolved' && (
                                <button
                                  onClick={() => {
                                    setResolveExceptionTarget(ex);
                                    setResolveNotes('');
                                    setResolveDocKey('');
                                  }}
                                  className="px-2.5 py-1 rounded bg-teal-600 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  Record Resolution
                                </button>
                              )}
                            {canRoleManageComplianceExceptions(role) && ex.status === 'Resolved' && (
                              <button
                                disabled={submitting}
                                onClick={() => handleCloseException(ex)}
                                className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Verify & Lock Close
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {ex.correctiveActionPlan && (
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700">
                          <strong>Corrective Action ({ex.assignedToName} · Due {ex.targetResolutionDate}):</strong>{' '}
                          {ex.correctiveActionPlan}
                        </div>
                      )}

                      {ex.resolutionNotes && (
                        <div className="text-[11px] text-emerald-800 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800">
                          <strong>Resolution ({ex.resolvedByName}):</strong> {ex.resolutionNotes}
                          {ex.resolutionEvidenceKeys && ex.resolutionEvidenceKeys.length > 0 && (
                            <span className="block font-mono mt-1">
                              Evidence: {ex.resolutionEvidenceKeys.join(', ')}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Internal Operational Checklists */}
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Internal Operational Checklists
              </h3>
              {canRoleManageComplianceExceptions(role) && (
                <button
                  onClick={() => {
                    setChkBranchId(
                      effectiveBranchFilter === 'all'
                        ? activeBranchId || 'branch-main'
                        : effectiveBranchFilter
                    );
                    setShowChecklistModal(true);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Inspection Checklist
                </button>
              )}
            </div>

            {visibleChecklists.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                No internal waste checklists saved for this branch.
              </p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {visibleChecklists.map((chk) => (
                  <div
                    key={chk.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {chk.title} ({chk.checklistCode})
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {branchNameById(chk.branchId)} · {chk.department} · {chk.inspectionDate}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold inline-flex items-center gap-1 ${
                          chk.immutableSnapshot
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                            : 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300'
                        }`}
                      >
                        {chk.immutableSnapshot && <Lock className="w-3 h-3" />}
                        {chk.status}
                      </span>
                    </div>
                    <ul className="space-y-1 text-xs">
                      {chk.items.map((it) => (
                        <li key={it.id} className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                          <CheckCircle2
                            className={`w-3.5 h-3.5 shrink-0 ${
                              it.checked ? 'text-emerald-600' : 'text-slate-400'
                            }`}
                          />
                          <span>{it.label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 7: CONFIGURABLE WASTE CATEGORIES
      ==================================================================== */}
      {activeTab === 'categories' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              All waste category descriptions, container labels, and segregation instructions are
              clinic-configurable by authorized Admin users. No statutory color codes are hardcoded.
            </p>
            {canRoleConfigureWasteCategories(role) && (
              <button
                onClick={() => openCategoryEditor()}
                className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                Add Waste Category
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {wasteCategories.map((cat) => (
              <div
                key={cat.id}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {cat.name}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        ({cat.categoryCode})
                      </span>
                    </div>
                    <div className="text-[11px] font-medium text-teal-700 dark:text-teal-400">
                      {cat.categoryType} · Default unit: {cat.defaultUnit} · Alert limit:{' '}
                      {cat.maxStorageHours}h
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        cat.active
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                          : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {cat.active ? 'Active' : 'Inactive'}
                    </span>
                    {canRoleConfigureWasteCategories(role) && (
                      <>
                        <button
                          onClick={() => openCategoryEditor(cat)}
                          className="text-[11px] font-semibold text-teal-600 hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          disabled={submitting}
                          onClick={async () => {
                            try {
                              await editWasteCategory({ categoryId: cat.id, active: !cat.active });
                              notifyResult(
                                'success',
                                `${cat.name} marked ${!cat.active ? 'Active' : 'Inactive'}.`
                              );
                            } catch (err) {
                              notifyResult(
                                'error',
                                err instanceof Error ? err.message : 'Update failed.'
                              );
                            }
                          }}
                          className="text-[11px] font-semibold text-slate-500 hover:underline cursor-pointer"
                        >
                          {cat.active ? 'Disable' : 'Enable'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{cat.description}</p>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-[11px] text-slate-700 dark:text-slate-300">
                  <strong>Clinic Segregation Instructions:</strong> {cat.segregationInstructions}
                  {cat.containerLabel && (
                    <span className="block mt-1 text-slate-500">
                      Configured Container Label: {cat.containerLabel}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ====================================================================
          MODALS
      ==================================================================== */}

      {/* Record Collection Modal */}
      {showCollectionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateCollection}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Record Biomedical Waste Collection
              </h3>
              <button
                type="button"
                onClick={() => setShowCollectionModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold">Branch</span>
                <select
                  value={colBranchId}
                  onChange={(e) => setColBranchId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {accessibleBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Waste Category</span>
                <select
                  value={colCategoryId}
                  onChange={(e) => {
                    setColCategoryId(e.target.value);
                    const cat = permittedActiveCategories.find((c) => c.id === e.target.value);
                    if (cat) setColUnit(cat.defaultUnit);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {permittedActiveCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Department</span>
                <input
                  required
                  value={colDept}
                  onChange={(e) => setColDept(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Room / Area</span>
                <input
                  required
                  value={colRoom}
                  onChange={(e) => setColRoom(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Collection Date</span>
                <input
                  type="date"
                  required
                  value={colDate}
                  onChange={(e) => setColDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Collection Time (24h)</span>
                <input
                  type="time"
                  required
                  value={colTime}
                  onChange={(e) => setColTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Quantity (&gt; 0)</span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={colQuantity}
                  onChange={(e) => setColQuantity(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Unit</span>
                <select
                  value={colUnit}
                  onChange={(e) => setColUnit(e.target.value as WasteQuantityUnit)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {VALID_WASTE_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-semibold">Remarks (no patient PII)</span>
              <textarea
                rows={2}
                value={colRemarks}
                onChange={(e) => setColRemarks(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                placeholder="Sealed container verified at point of generation"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCollectionModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer"
              >
                {submitting ? 'Saving...' : 'Save Collection Record'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Move to Temporary Storage Modal */}
      {transferCollectionTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleTransferToStorage}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Transfer {transferCollectionTarget.collectionCode} to Temporary Storage
              </h3>
              <button
                type="button"
                onClick={() => setTransferCollectionTarget(null)}
                className="p-1 text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 p-2.5 rounded-lg">
              Status will change to <strong>In Temporary Storage</strong>. Waste is NOT marked as
              disposed until formal agency handover and verified disposal confirmation.
            </p>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold">Temporary Storage Location</span>
              <select
                required
                value={transferStorageId}
                onChange={(e) => setTransferStorageId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {wasteStorageLocations
                  .filter((l) => l.active && l.branchId === transferCollectionTarget.branchId)
                  .map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.locationCode})
                    </option>
                  ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold">Transfer Note</span>
              <input
                value={transferNote}
                onChange={(e) => setTransferNote(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                placeholder="Placed in locked holding bin"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTransferCollectionTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !transferStorageId}
                className="px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold cursor-pointer"
              >
                Confirm Storage Entry
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Storage Location Modal */}
      {showStorageModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateStorageLocation}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Configure Temporary Storage Location</h3>
              <button type="button" onClick={() => setShowStorageModal(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold">Storage Name</span>
                <input
                  required
                  value={locName}
                  onChange={(e) => setLocName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Branch</span>
                <select
                  value={locBranchId}
                  onChange={(e) => setLocBranchId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {accessibleBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Department</span>
                <input
                  required
                  value={locDept}
                  onChange={(e) => setLocDept(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Room / Area</span>
                <input
                  required
                  value={locRoom}
                  onChange={(e) => setLocRoom(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Overdue Alert Threshold (hours)</span>
                <input
                  type="number"
                  min="1"
                  max="720"
                  required
                  value={locMaxHours}
                  onChange={(e) => setLocMaxHours(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Capacity Description</span>
                <input
                  value={locCapacity}
                  onChange={(e) => setLocCapacity(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowStorageModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Save Location
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Audited Storage Stock Adjustment Modal */}
      {adjustStorageTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleAdjustStorageStock}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                Audited Adjustment — {adjustStorageTarget.locationCode}
              </h3>
              <button type="button" onClick={() => setAdjustStorageTarget(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold">Category</span>
                <select
                  value={adjCategoryId}
                  onChange={(e) => setAdjCategoryId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {wasteCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="font-semibold">Delta (+/-)</span>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={adjDelta}
                    onChange={(e) => setAdjDelta(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold">Unit</span>
                  <select
                    value={adjUnit}
                    onChange={(e) => setAdjUnit(e.target.value as WasteQuantityUnit)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {VALID_WASTE_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-semibold">Audit Reason (required)</span>
                <textarea
                  required
                  rows={2}
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustStorageTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Record Adjustment
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Authorized Handover Modal */}
      {showHandoverModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateHandover}
            className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Create Authorized Waste Handover</h3>
              <button type="button" onClick={() => setShowHandoverModal(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold">Branch</span>
                <select
                  value={hoBranchId}
                  onChange={(e) => {
                    setHoBranchId(e.target.value);
                    setHoSelectedColIds([]);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {accessibleBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Authorized Waste Agency</span>
                <select
                  required
                  value={hoAgencyId}
                  onChange={(e) => {
                    setHoAgencyId(e.target.value);
                    const ag = wasteAgencies.find((a) => a.id === e.target.value);
                    if (ag) setHoFeeRupees(String(ag.serviceFeePaisePerPickup / 100));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="">Select agency...</option>
                  {wasteAgencies
                    .filter((a) => a.active && (a.branchIds.includes('all') || a.branchIds.includes(hoBranchId)))
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.agencyCode})
                      </option>
                    ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Handover Date</span>
                <input
                  type="date"
                  required
                  value={hoDate}
                  onChange={(e) => setHoDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Handover Time</span>
                <input
                  type="time"
                  required
                  value={hoTime}
                  onChange={(e) => setHoTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Receiving Person Name</span>
                <input
                  required
                  value={hoReceiver}
                  onChange={(e) => setHoReceiver(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Manifest / Receipt Reference</span>
                <input
                  required
                  value={hoManifestRef}
                  onChange={(e) => setHoManifestRef(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold">
                  Private Document Storage Key (e.g. private/waste-manifests/...)
                </span>
                <input
                  required
                  value={hoDocKey}
                  onChange={(e) => setHoDocKey(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Service Charge (₹)</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={hoFeeRupees}
                  onChange={(e) => setHoFeeRupees(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
            </div>

            <div className="space-y-2 text-xs">
              <div className="font-semibold">
                Select Eligible Collections (same category & unit)
              </div>
              {eligibleCollectionsForHandover.length === 0 ? (
                <p className="text-slate-500 italic">
                  No verified or stored collections are pending handover in this branch.
                </p>
              ) : (
                <div className="max-h-36 overflow-y-auto space-y-1.5 border border-slate-200 dark:border-slate-700 rounded-lg p-2">
                  {eligibleCollectionsForHandover.map((col) => {
                    const checked = hoSelectedColIds.includes(col.id);
                    return (
                      <label
                        key={col.id}
                        className="flex items-center justify-between gap-2 p-1.5 rounded hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setHoSelectedColIds((prev) =>
                                e.target.checked
                                  ? [...prev, col.id]
                                  : prev.filter((id) => id !== col.id)
                              );
                            }}
                          />
                          <span className="font-semibold">{col.collectionCode}</span>
                          <span className="text-slate-500">{col.categoryName}</span>
                        </div>
                        <span className="font-bold">
                          {col.quantity} {col.unit}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowHandoverModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || hoSelectedColIds.length === 0}
                className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Approve & Record Handover
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Disposal Modal */}
      {disposalHandoverTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmDisposal}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                Confirm Verified Disposal — {disposalHandoverTarget.handoverCode}
              </h3>
              <button
                type="button"
                onClick={() => setDisposalHandoverTarget(null)}
                className="cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Only confirm final disposal after receiving reliable disposal documentation from{' '}
              <strong>{disposalHandoverTarget.agencyName}</strong>.
            </p>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold">Disposal Date</span>
                <input
                  type="date"
                  required
                  value={dispDate}
                  onChange={(e) => setDispDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Disposal Method / Facility Reference</span>
                <input
                  required
                  value={dispMethod}
                  onChange={(e) => setDispMethod(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Certificate / Manifest Confirmation Ref</span>
                <input
                  required
                  value={dispCertRef}
                  onChange={(e) => setDispCertRef(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Private Disposal Document Storage Key</span>
                <input
                  required
                  value={dispDocKey}
                  onChange={(e) => setDispDocKey(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Additional Disposal Fee (₹)</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={dispFeeRupees}
                  onChange={(e) => setDispFeeRupees(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDisposalHandoverTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
              >
                Verify & Confirm Disposal
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Register Agency Modal */}
      {showAgencyModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleRegisterAgency}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Register Authorized Waste Agency</h3>
              <button type="button" onClick={() => setShowAgencyModal(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold">Agency Name</span>
                <input
                  required
                  value={agName}
                  onChange={(e) => setAgName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Authorization Reference</span>
                <input
                  required
                  value={agAuthRef}
                  onChange={(e) => setAgAuthRef(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Pickup Fee (₹)</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={agFeeRupees}
                  onChange={(e) => setAgFeeRupees(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Contact Person</span>
                <input
                  required
                  value={agContact}
                  onChange={(e) => setAgContact(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Phone</span>
                <input
                  required
                  value={agPhone}
                  onChange={(e) => setAgPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold">Email</span>
                <input
                  type="email"
                  required
                  value={agEmail}
                  onChange={(e) => setAgEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold">Facility Address</span>
                <input
                  required
                  value={agAddress}
                  onChange={(e) => setAgAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAgencyModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Register Agency
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Category Config Modal */}
      {showCategoryModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCategory}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editingCategory ? `Edit ${editingCategory.categoryCode}` : 'Configure Waste Category'}
              </h3>
              <button type="button" onClick={() => setShowCategoryModal(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold">Category Name</span>
                <input
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Category Classification</span>
                <select
                  value={catType}
                  onChange={(e) => setCatType(e.target.value as WasteCategoryType)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {WASTE_CATEGORY_TYPES.map((ct) => (
                    <option key={ct} value={ct}>
                      {ct}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Description</span>
                <textarea
                  required
                  rows={2}
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Editable Segregation Instructions</span>
                <textarea
                  required
                  rows={2}
                  value={catInstructions}
                  onChange={(e) => setCatInstructions(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1">
                  <span className="font-semibold">Container Label</span>
                  <input
                    value={catContainer}
                    onChange={(e) => setCatContainer(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Default Unit</span>
                  <select
                    value={catUnit}
                    onChange={(e) => setCatUnit(e.target.value as WasteQuantityUnit)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {VALID_WASTE_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Max Holding (h)</span>
                  <input
                    type="number"
                    min="1"
                    max="720"
                    required
                    value={catMaxHours}
                    onChange={(e) => setCatMaxHours(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCategoryModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Save Category
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Checklist Modal */}
      {showChecklistModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveChecklist}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Internal Operational Inspection Checklist</h3>
              <button type="button" onClick={() => setShowChecklistModal(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold">Checklist Title</span>
                <input
                  required
                  value={chkTitle}
                  onChange={(e) => setChkTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="font-semibold">Department</span>
                  <input
                    required
                    value={chkDept}
                    onChange={(e) => setChkDept(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Inspection Date</span>
                  <input
                    type="date"
                    required
                    value={chkDate}
                    onChange={(e) => setChkDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>
              </div>
              <div className="space-y-2">
                <span className="font-semibold">Checklist Items</span>
                {chkItems.map((it, idx) => (
                  <label key={it.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={it.checked}
                      onChange={(e) => {
                        setChkItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, checked: e.target.checked } : x))
                        );
                      }}
                    />
                    <span>{it.label}</span>
                  </label>
                ))}
              </div>
              <label className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-400">
                <input
                  type="checkbox"
                  checked={chkCompleteNow}
                  onChange={(e) => setChkCompleteNow(e.target.checked)}
                />
                Lock as immutable completed snapshot
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowChecklistModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Save Checklist
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Report Exception Modal */}
      {showExceptionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleReportException}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Report Waste Compliance Exception</h3>
              <button type="button" onClick={() => setShowExceptionModal(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold">Branch</span>
                <select
                  value={exBranchId}
                  onChange={(e) => setExBranchId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {accessibleBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Department</span>
                <input
                  required
                  value={exDept}
                  onChange={(e) => setExDept(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="font-semibold">Exception Type</span>
                  <select
                    value={exType}
                    onChange={(e) => setExType(e.target.value as WasteExceptionType)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {WASTE_EXCEPTION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Severity</span>
                  <select
                    value={exSeverity}
                    onChange={(e) => setExSeverity(e.target.value as WasteExceptionSeverity)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {WASTE_EXCEPTION_SEVERITIES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-semibold">Operational Description (min 10 chars, no patient PII)</span>
                <textarea
                  required
                  rows={3}
                  value={exDesc}
                  onChange={(e) => setExDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowExceptionModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold cursor-pointer"
              >
                Submit Exception
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Assign Corrective Action Modal */}
      {assignExceptionTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleAssignException}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                Assign Corrective Action — {assignExceptionTarget.exceptionCode}
              </h3>
              <button type="button" onClick={() => setAssignExceptionTarget(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold">Responsible Staff</span>
                <select
                  value={assignStaffUid}
                  onChange={(e) => setAssignStaffUid(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {staff.map((s) => (
                    <option key={s.uid || s.id} value={s.uid || s.id}>
                      {s.name} ({s.role})
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Target Resolution Date</span>
                <input
                  type="date"
                  required
                  value={assignDueDate}
                  onChange={(e) => setAssignDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Corrective Action Plan</span>
                <textarea
                  required
                  rows={3}
                  value={assignPlan}
                  onChange={(e) => setAssignPlan(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAssignExceptionTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Assign Action
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Resolve Exception Modal */}
      {resolveExceptionTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleResolveException}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                Resolve Exception — {resolveExceptionTarget.exceptionCode}
              </h3>
              <button type="button" onClick={() => setResolveExceptionTarget(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold">Resolution Notes</span>
                <textarea
                  required
                  rows={3}
                  value={resolveNotes}
                  onChange={(e) => setResolveNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">
                  Private Evidence Storage Key (optional, e.g. private/waste-evidence/...)
                </span>
                <input
                  value={resolveDocKey}
                  onChange={(e) => setResolveDocKey(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResolveExceptionTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Mark Resolved
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Chain of Custody History Modal (Collection or Handover) */}
      {(historyCollectionTarget || historyHandoverTarget) && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold flex items-center gap-2">
                <FileText className="w-4 h-4 text-teal-600" />
                Chain of Custody —{' '}
                {historyCollectionTarget?.collectionCode || historyHandoverTarget?.handoverCode}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setHistoryCollectionTarget(null);
                  setHistoryHandoverTarget(null);
                }}
                className="cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              {(
                historyCollectionTarget?.custodyHistory ||
                historyHandoverTarget?.chainOfCustody ||
                []
              ).map((entry) => (
                <div
                  key={entry.id}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {entry.stage} ({entry.status})
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {entry.timestamp.replace('T', ' ').slice(0, 16)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    Actor: <strong>{entry.actorName}</strong> ({entry.actorRole})
                    {entry.referenceId ? ` · Ref: ${entry.referenceId}` : ''}
                  </div>
                  {entry.note && (
                    <div className="text-slate-600 dark:text-slate-400">{entry.note}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
