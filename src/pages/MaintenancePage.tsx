import React, { useMemo, useState } from 'react';
import {
  Wrench,
  ClipboardList,
  Building2,
  ShieldCheck,
  AlertTriangle,
  Plus,
  CheckCircle2,
  XCircle,
  Clock,
  IndianRupee,
  Search,
  Filter,
  Loader2,
  ShieldAlert,
  FileText,
  Calendar,
  Package,
  UserCheck,
  Lock,
  RefreshCw,
  Activity,
  CalendarClock,
  FileLock2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import {
  BiomedicalDashboardPanel,
  MedicalEquipmentRegistryPanel,
  CalibrationManagementPanel,
  PreventiveMaintenancePanel,
  VendorServiceDocumentsPanel,
} from '../components/biomedical/BiomedicalCompliancePanels';
import {
  ClinicAssetRecord,
  MaintenanceRequestCategory,
  MaintenanceRequestPriority,
  MaintenanceRequestRecord,
  MaintenanceRequestStatus,
  ServiceVendorCategory,
  ServiceVendorRecord,
  WorkOrderPartItem,
  WorkOrderRecord,
  WorkOrderStatus,
} from '../types/clinic';
import {
  assertAssetAvailableForClinicalUse,
  canRoleApproveMaintenance,
  canRoleManageVendors,
  canRoleManageWorkOrders,
  canRoleReportMaintenance,
  canRoleRestoreAssetSafety,
  canRoleViewMaintenanceCosts,
  isWorkOrderOverdue,
} from '../lib/maintenanceWorkOrders';

type MaintenanceTab =
  | 'dashboard'
  | 'requests'
  | 'workOrders'
  | 'assets'
  | 'vendors'
  | 'bioDashboard'
  | 'bioRegistry'
  | 'bioCalibration'
  | 'bioPreventive'
  | 'bioVendorDocs';

const REQUEST_CATEGORIES: MaintenanceRequestCategory[] = [
  'Medical Equipment',
  'Facility',
  'Electrical',
  'Plumbing',
  'HVAC',
  'IT & Telecom',
  'Safety & Security',
  'General',
];

const REQUEST_PRIORITIES: MaintenanceRequestPriority[] = ['Low', 'Medium', 'High', 'Emergency'];

const REQUEST_STATUSES: MaintenanceRequestStatus[] = [
  'Submitted',
  'Under Review',
  'Approved',
  'Rejected',
  'Assigned',
  'In Progress',
  'On Hold',
  'Completed',
  'Cancelled',
];

const WORK_ORDER_STATUSES: WorkOrderStatus[] = [
  'Draft',
  'Assigned',
  'In Progress',
  'Awaiting Parts',
  'Completed',
  'Cancelled',
];

const VENDOR_CATEGORIES: ServiceVendorCategory[] = [
  'Biomedical Equipment',
  'HVAC & Refrigeration',
  'Electrical & Power',
  'Plumbing & Sanitation',
  'IT & Networking',
  'General Facility',
];

function formatPaiseAsInr(paise: number): string {
  const safe = Number.isFinite(paise) ? Math.max(0, Math.round(paise)) : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe / 100);
}

function rupeesInputToPaise(raw: string): number {
  const cleaned = raw.trim();
  if (!cleaned) return 0;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return -1;
  return Math.round(num * 100);
}

function getPriorityStyle(priority: MaintenanceRequestPriority): string {
  switch (priority) {
    case 'Emergency':
      return 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800';
    case 'High':
      return 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800';
    case 'Medium':
      return 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

function getStatusStyle(status: string): string {
  switch (status) {
    case 'Completed':
    case 'Active':
    case 'Approved':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800';
    case 'In Progress':
    case 'Assigned':
    case 'Under Review':
      return 'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800';
    case 'Under Maintenance':
    case 'Under Repair':
    case 'Awaiting Parts':
    case 'On Hold':
    case 'Submitted':
      return 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800';
    case 'Rejected':
    case 'Cancelled':
    case 'Out of Service':
    case 'Retired':
    case 'Disposed':
    case 'Inactive':
      return 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

function isAssetClinicallyAvailable(asset: ClinicAssetRecord): { safe: boolean; reason?: string } {
  try {
    assertAssetAvailableForClinicalUse(asset);
    return { safe: true };
  } catch (err) {
    return {
      safe: false,
      reason: err instanceof Error ? err.message : 'Blocked from clinical use',
    };
  }
}

export const MaintenancePage: React.FC = () => {
  const { currentUser } = useAuth();
  const { t } = useLanguage();
  const {
    branches,
    activeBranchId,
    staff,
    isSyncing,
    canPerform,
    clinicAssets,
    maintenanceRequests,
    workOrders,
    serviceVendors,
    biomedicalAssets,
    equipmentCalibrations,
    equipmentPreventivePlans,
    equipmentDocuments,
    submitMaintenanceRequest,
    transitionMaintenanceRequest,
    approveClinicMaintenanceRequest,
    rejectClinicMaintenanceRequest,
    createClinicWorkOrder,
    updateClinicWorkOrderStatus,
    updateClinicWorkOrderServiceDetails,
    recordClinicWorkOrderCosts,
    completeClinicWorkOrder,
    verifyAndRestoreClinicAsset,
    registerServiceVendor,
    updateClinicServiceVendor,
    getMaintenanceDashboardMetrics,
  } = useData();

  const role = currentUser?.role;
  const userUid = currentUser?.uid || currentUser?.id || '';
  const canViewModule = canPerform('maintenance', 'view');
  const canReport = canRoleReportMaintenance(role);
  const canApprove = canRoleApproveMaintenance(role);
  const canManageWo = canRoleManageWorkOrders(role);
  const canManageVendors = canRoleManageVendors(role);
  const canRestoreAsset = canRoleRestoreAssetSafety(role);
  const canViewCosts = canRoleViewMaintenanceCosts(role);

  const [activeTab, setActiveTab] = useState<MaintenanceTab>('dashboard');
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>(
    role === 'Admin' ? 'ALL' : currentUser?.branchId || activeBranchId || 'branch-main'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [overdueOnly, setOverdueOnly] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Create Request Modal
  const [isNewRequestOpen, setIsNewRequestOpen] = useState(false);
  const [reqForm, setReqForm] = useState({
    category: (role === 'Receptionist' ? 'Facility' : 'Medical Equipment') as MaintenanceRequestCategory,
    description: '',
    priority: 'Medium' as MaintenanceRequestPriority,
    branchId: currentUser?.branchId || activeBranchId || 'branch-main',
    department: currentUser?.department || 'Facility',
    location: '',
    assetId: '',
    attachmentKey: '',
    attachmentName: '',
  });

  // Reject Request Modal
  const [rejectTarget, setRejectTarget] = useState<MaintenanceRequestRecord | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Create Work Order Modal
  const [woRequestTarget, setWoRequestTarget] = useState<MaintenanceRequestRecord | null>(null);
  const [woForm, setWoForm] = useState({
    description: '',
    plannedStartDate: new Date().toISOString().slice(0, 10),
    expectedCompletionDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    assignedTechnicianUid: '',
    vendorId: '',
    estimatedCostRupees: '0',
    targetAssetStatus: 'Under Maintenance' as 'Under Maintenance' | 'Under Repair',
    underWarranty: false,
    warrantyCoverageNotes: '',
    quotationNumber: '',
    allowDuplicateOverride: false,
    duplicateAuthorizationReason: '',
  });

  // Work Order Costs & Service Modal
  const [costTarget, setCostTarget] = useState<WorkOrderRecord | null>(null);
  const [costParts, setCostParts] = useState<WorkOrderPartItem[]>([]);
  const [newPartName, setNewPartName] = useState('');
  const [newPartQty, setNewPartQty] = useState('1');
  const [newPartUnitRupees, setNewPartUnitRupees] = useState('0');
  const [serviceCostRupees, setServiceCostRupees] = useState('0');
  const [serviceDetailsForm, setServiceDetailsForm] = useState({
    serviceVisitDate: '',
    quotationNumber: '',
    invoiceNumber: '',
    underWarranty: false,
    warrantyCoverageNotes: '',
  });

  // Complete Work Order Modal
  const [completeTarget, setCompleteTarget] = useState<WorkOrderRecord | null>(null);
  const [completeForm, setCompleteForm] = useState({
    findings: '',
    completionNotes: '',
    actualCompletionDate: new Date().toISOString().slice(0, 10),
    invoiceNumber: '',
  });

  // Verify & Restore Asset Modal
  const [restoreTarget, setRestoreTarget] = useState<ClinicAssetRecord | null>(null);
  const [restoreForm, setRestoreForm] = useState({
    calibrationPassed: true,
    calibrationDate: new Date().toISOString().slice(0, 10),
    nextCalibrationDueDate: '',
    verificationNotes: '',
  });

  // Service Vendor Modal
  const [isVendorModalOpen, setIsVendorModalOpen] = useState(false);
  const [editingVendor, setEditingVendor] = useState<ServiceVendorRecord | null>(null);
  const [vendorForm, setVendorForm] = useState({
    name: '',
    serviceCategory: 'Biomedical Equipment' as ServiceVendorCategory,
    contactPerson: '',
    phone: '',
    email: '',
    address: '',
    branchId: currentUser?.branchId || activeBranchId || 'branch-main',
    status: 'Active' as 'Active' | 'Inactive',
    notes: '',
  });

  const allowedBranches = useMemo(() => {
    if (role === 'Admin') return branches;
    const allowedIds = new Set<string>();
    if (currentUser?.branchId) allowedIds.add(currentUser.branchId);
    (currentUser?.branchIds || []).forEach((id) => allowedIds.add(id));
    if (allowedIds.size === 0) allowedIds.add(activeBranchId || 'branch-main');
    return branches.filter((b) => allowedIds.has(b.id));
  }, [branches, role, currentUser?.branchId, currentUser?.branchIds, activeBranchId]);

  const effectiveBranchId = selectedBranchFilter === 'ALL' ? undefined : selectedBranchFilter;

  const branchScopedAssets = useMemo(() => {
    return clinicAssets.filter((a) => !effectiveBranchId || a.branchId === effectiveBranchId);
  }, [clinicAssets, effectiveBranchId]);

  const branchScopedRequests = useMemo(() => {
    return maintenanceRequests
      .filter((r) => !effectiveBranchId || r.branchId === effectiveBranchId)
      .filter((r) => (statusFilter === 'ALL' ? true : r.status === statusFilter))
      .filter((r) => (priorityFilter === 'ALL' ? true : r.priority === priorityFilter))
      .filter((r) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          r.requestCode.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          r.location.toLowerCase().includes(q) ||
          r.department.toLowerCase().includes(q) ||
          (r.assetName || '').toLowerCase().includes(q)
        );
      });
  }, [maintenanceRequests, effectiveBranchId, statusFilter, priorityFilter, searchQuery]);

  const branchScopedWorkOrders = useMemo(() => {
    const nowIso = new Date().toISOString();
    return workOrders
      .filter((w) => !effectiveBranchId || w.branchId === effectiveBranchId)
      .filter((w) => (statusFilter === 'ALL' ? true : w.status === statusFilter))
      .filter((w) => (overdueOnly ? isWorkOrderOverdue(w, nowIso) : true))
      .filter((w) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          w.workOrderCode.toLowerCase().includes(q) ||
          (w.requestCode || '').toLowerCase().includes(q) ||
          w.description.toLowerCase().includes(q) ||
          (w.assetName || '').toLowerCase().includes(q) ||
          (w.vendorName || '').toLowerCase().includes(q)
        );
      });
  }, [workOrders, effectiveBranchId, statusFilter, overdueOnly, searchQuery]);

  const branchScopedVendors = useMemo(() => {
    return serviceVendors
      .filter((v) => {
        if (!effectiveBranchId) return true;
        const vBranches = new Set([v.branchId, ...(v.branchIds || [])]);
        return vBranches.has(effectiveBranchId);
      })
      .filter((v) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          v.name.toLowerCase().includes(q) ||
          v.vendorCode.toLowerCase().includes(q) ||
          v.serviceCategory.toLowerCase().includes(q) ||
          v.contactPerson.toLowerCase().includes(q)
        );
      });
  }, [serviceVendors, effectiveBranchId, searchQuery]);

  const metrics = useMemo(() => {
    return getMaintenanceDashboardMetrics({ branchId: effectiveBranchId });
  }, [getMaintenanceDashboardMetrics, effectiveBranchId]);

  if (!canViewModule) {
    return (
      <div className="max-w-lg mx-auto mt-12 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-2xl p-8 text-center space-y-3">
        <ShieldAlert className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Maintenance Module Access Restricted
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Your role ({role || 'Unknown'}) does not have permission to view Maintenance & Work Orders.
        </p>
      </div>
    );
  }

  const showSuccess = (message: string) => setFeedback({ type: 'success', message });
  const showError = (err: unknown) =>
    setFeedback({
      type: 'error',
      message: err instanceof Error ? err.message : 'Operation failed. Please try again.',
    });

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setFeedback(null);
    try {
      const storageKeys = reqForm.attachmentKey.trim() ? [reqForm.attachmentKey.trim()] : [];
      const attachmentNames =
        storageKeys.length > 0 ? [reqForm.attachmentName.trim() || 'Maintenance Attachment'] : [];

      const created = await submitMaintenanceRequest({
        category: reqForm.category,
        description: reqForm.description,
        priority: reqForm.priority,
        branchId: reqForm.branchId,
        department: reqForm.department,
        location: reqForm.location,
        assetId: reqForm.assetId || undefined,
        attachmentStorageKeys: storageKeys,
        attachmentNames,
      });
      setIsNewRequestOpen(false);
      setReqForm({
        category: role === 'Receptionist' ? 'Facility' : 'Medical Equipment',
        description: '',
        priority: 'Medium',
        branchId: currentUser?.branchId || activeBranchId || 'branch-main',
        department: currentUser?.department || 'Facility',
        location: '',
        assetId: '',
        attachmentKey: '',
        attachmentName: '',
      });
      showSuccess(`Maintenance request ${created.requestCode} submitted successfully.`);
    } catch (err) {
      showError(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleApproveRequest = async (req: MaintenanceRequestRecord) => {
    setIsSubmitting(true);
    setFeedback(null);
    try {
      await approveClinicMaintenanceRequest({
        requestId: req.id,
        note: `Approved by ${currentUser?.name || 'Authorized Staff'}`,
      });
      showSuccess(`Request ${req.requestCode} approved and ready for work order creation.`);
    } catch (err) {
      showError(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRejectRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setIsSubmitting(true);
    setFeedback(null);
    try {
      await rejectClinicMaintenanceRequest({
        requestId: rejectTarget.id,
        reason: rejectReason,
      });
      showSuccess(`Request ${rejectTarget.requestCode} rejected.`);
      setRejectTarget(null);
      setRejectReason('');
    } catch (err) {
      showError(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const openCreateWorkOrderModal = (req: MaintenanceRequestRecord) => {
    setWoRequestTarget(req);
    setWoForm({
      description: req.description,
      plannedStartDate: new Date().toISOString().slice(0, 10),
      expectedCompletionDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
      assignedTechnicianUid: '',
      vendorId: '',
      estimatedCostRupees: '0',
      targetAssetStatus: 'Under Maintenance',
      underWarranty: false,
      warrantyCoverageNotes: '',
      quotationNumber: '',
      allowDuplicateOverride: Boolean(req.workOrderId),
      duplicateAuthorizationReason: '',
    });
  };

  const handleCreateWorkOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!woRequestTarget) return;
    const estPaise = rupeesInputToPaise(woForm.estimatedCostRupees);
    if (estPaise < 0) {
      showError(new Error('Estimated cost must be a non-negative amount.'));
      return;
    }

    const tech = staff.find((s) => (s.uid || s.id) === woForm.assignedTechnicianUid);
    setIsSubmitting(true);
    setFeedback(null);
    try {
      const created = await createClinicWorkOrder({
        requestId: woRequestTarget.id,
        description: woForm.description,
        plannedStartDate: woForm.plannedStartDate,
        expectedCompletionDate: woForm.expectedCompletionDate,
        assignedTechnicianUid: tech ? tech.uid || tech.id : undefined,
        assignedTechnicianName: tech?.name,
        vendorId: woForm.vendorId || undefined,
        estimatedCostPaise: estPaise,
        targetAssetStatus: woForm.targetAssetStatus,
        underWarranty: woForm.underWarranty,
        warrantyCoverageNotes: woForm.warrantyCoverageNotes || undefined,
        quotationNumber: woForm.quotationNumber || undefined,
        allowDuplicateOverride: woForm.allowDuplicateOverride,
        duplicateAuthorizationReason: woForm.duplicateAuthorizationReason || undefined,
      });
      setWoRequestTarget(null);
      showSuccess(
        `Work order ${created.workOrderCode} created${
          created.assetName ? ` and ${created.assetName} moved to ${woForm.targetAssetStatus}` : ''
        }.`
      );
      setActiveTab('workOrders');
    } catch (err) {
      showError(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const openCostAndServiceModal = (wo: WorkOrderRecord) => {
    setCostTarget(wo);
    setCostParts(wo.partsUsed || []);
    setServiceCostRupees(((wo.serviceCostPaise || 0) / 100).toFixed(2));
    setServiceDetailsForm({
      serviceVisitDate: wo.serviceVisitDate || '',
      quotationNumber: wo.quotationNumber || '',
      invoiceNumber: wo.invoiceNumber || '',
      underWarranty: Boolean(wo.underWarranty),
      warrantyCoverageNotes: wo.warrantyCoverageNotes || '',
    });
    setNewPartName('');
    setNewPartQty('1');
    setNewPartUnitRupees('0');
  };

  const handleAddPartRow = () => {
    const name = newPartName.trim();
    const qty = Number(newPartQty);
    const unitPaise = rupeesInputToPaise(newPartUnitRupees);
    if (!name || !Number.isInteger(qty) || qty <= 0 || unitPaise < 0) {
      showError(new Error('Enter a valid part name, positive integer quantity, and non-negative unit cost.'));
      return;
    }
    setCostParts((prev) => [
      ...prev,
      {
        partName: name,
        quantity: qty,
        unitCostPaise: unitPaise,
        totalCostPaise: qty * unitPaise,
      },
    ]);
    setNewPartName('');
    setNewPartQty('1');
    setNewPartUnitRupees('0');
  };

  const handleSaveCostAndService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!costTarget) return;
    const svcPaise = rupeesInputToPaise(serviceCostRupees);
    if (svcPaise < 0) {
      showError(new Error('Service charge must be a non-negative amount.'));
      return;
    }
    setIsSubmitting(true);
    setFeedback(null);
    try {
      await recordClinicWorkOrderCosts({
        workOrderId: costTarget.id,
        partsUsed: costParts,
        serviceCostPaise: svcPaise,
      });
      await updateClinicWorkOrderServiceDetails({
        workOrderId: costTarget.id,
        serviceVisitDate: serviceDetailsForm.serviceVisitDate || undefined,
        quotationNumber: serviceDetailsForm.quotationNumber || undefined,
        invoiceNumber: serviceDetailsForm.invoiceNumber || undefined,
        underWarranty: serviceDetailsForm.underWarranty,
        warrantyCoverageNotes: serviceDetailsForm.warrantyCoverageNotes || undefined,
      });
      showSuccess(`Updated costs and service records for ${costTarget.workOrderCode}.`);
      setCostTarget(null);
    } catch (err) {
      showError(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCompleteWorkOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeTarget) return;
    setIsSubmitting(true);
    setFeedback(null);
    try {
      const done = await completeClinicWorkOrder({
        workOrderId: completeTarget.id,
        findings: completeForm.findings || undefined,
        completionNotes: completeForm.completionNotes,
        actualCompletionDate: completeForm.actualCompletionDate,
        invoiceNumber: completeForm.invoiceNumber || undefined,
      });
      setCompleteTarget(null);
      showSuccess(
        `Work order ${done.workOrderCode} completed. ${
          done.assetName
            ? 'Note: Linked equipment requires explicit Doctor/Admin safety verification before clinical use.'
            : ''
        }`
      );
    } catch (err) {
      showError(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRestoreAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restoreTarget) return;
    setIsSubmitting(true);
    setFeedback(null);
    try {
      const restored = await verifyAndRestoreClinicAsset({
        assetId: restoreTarget.id,
        calibrationPassed: restoreTarget.requiresCalibration ? restoreForm.calibrationPassed : undefined,
        calibrationDate: restoreTarget.requiresCalibration ? restoreForm.calibrationDate : undefined,
        nextCalibrationDueDate:
          restoreTarget.requiresCalibration && restoreForm.nextCalibrationDueDate
            ? restoreForm.nextCalibrationDueDate
            : undefined,
        verificationNotes: restoreForm.verificationNotes,
      });
      setRestoreTarget(null);
      showSuccess(`Asset ${restored.assetCode} (${restored.name}) verified and restored to Active status.`);
    } catch (err) {
      showError(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const openVendorModal = (vendor?: ServiceVendorRecord) => {
    if (vendor) {
      setEditingVendor(vendor);
      setVendorForm({
        name: vendor.name,
        serviceCategory: vendor.serviceCategory,
        contactPerson: vendor.contactPerson,
        phone: vendor.phone,
        email: vendor.email,
        address: vendor.address,
        branchId: vendor.branchId,
        status: (vendor.status as 'Active' | 'Inactive') || 'Active',
        notes: vendor.notes || '',
      });
    } else {
      setEditingVendor(null);
      setVendorForm({
        name: '',
        serviceCategory: 'Biomedical Equipment',
        contactPerson: '',
        phone: '',
        email: '',
        address: '',
        branchId: currentUser?.branchId || activeBranchId || 'branch-main',
        status: 'Active',
        notes: '',
      });
    }
    setIsVendorModalOpen(true);
  };

  const handleSaveVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setFeedback(null);
    try {
      if (editingVendor) {
        const updated = await updateClinicServiceVendor({
          vendorId: editingVendor.id,
          name: vendorForm.name,
          serviceCategory: vendorForm.serviceCategory,
          contactPerson: vendorForm.contactPerson,
          phone: vendorForm.phone,
          email: vendorForm.email,
          address: vendorForm.address,
          status: vendorForm.status,
          notes: vendorForm.notes || undefined,
        });
        showSuccess(`Updated vendor ${updated.vendorCode} (${updated.name}).`);
      } else {
        const created = await registerServiceVendor({
          name: vendorForm.name,
          serviceCategory: vendorForm.serviceCategory,
          contactPerson: vendorForm.contactPerson,
          phone: vendorForm.phone,
          email: vendorForm.email,
          address: vendorForm.address,
          branchId: vendorForm.branchId,
          notes: vendorForm.notes || undefined,
        });
        showSuccess(`Registered service vendor ${created.vendorCode} (${created.name}).`);
      }
      setIsVendorModalOpen(false);
    } catch (err) {
      showError(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const tabs: { id: MaintenanceTab; label: string; icon: React.ElementType; count?: number }[] = [
    { id: 'dashboard', label: 'Dashboard & Reports', icon: ClipboardList },
    {
      id: 'bioDashboard',
      label: t.biomedicalEquipment.dashboardTab,
      icon: ShieldCheck,
    },
    ...(role !== 'Accountant'
      ? [
          {
            id: 'bioRegistry' as MaintenanceTab,
            label: t.biomedicalEquipment.registryTab,
            icon: ShieldAlert,
            count: biomedicalAssets.length,
          },
          {
            id: 'bioCalibration' as MaintenanceTab,
            label: t.biomedicalEquipment.calibrationTab,
            icon: Activity,
            count: equipmentCalibrations.length,
          },
          {
            id: 'bioPreventive' as MaintenanceTab,
            label: t.biomedicalEquipment.preventiveTab,
            icon: CalendarClock,
            count: equipmentPreventivePlans.length,
          },
        ]
      : []),
    {
      id: 'bioVendorDocs',
      label: t.biomedicalEquipment.vendorDocsTab,
      icon: FileLock2,
      count: equipmentDocuments.length,
    },
    {
      id: 'requests',
      label: 'Maintenance Requests',
      icon: FileText,
      count: metrics.openRequestsCount,
    },
    {
      id: 'workOrders',
      label: 'Work Orders',
      icon: Wrench,
      count: metrics.activeWorkOrdersCount,
    },
    {
      id: 'assets',
      label: 'Asset Safety & Lifecycle',
      icon: ShieldCheck,
      count: branchScopedAssets.filter((a) => !isAssetClinicallyAvailable(a).safe).length,
    },
    {
      id: 'vendors',
      label: 'Service Vendors',
      icon: Building2,
      count: branchScopedVendors.filter((v) => v.status === 'Active').length,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-teal-600 dark:text-teal-400 shrink-0">
            <Wrench className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
              Clinic Maintenance, Work Orders & Service Vendors
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Integrated with Phase 59 Asset Lifecycle · Branch-isolated operations · Zero patient PII exposure
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by branch"
            value={selectedBranchFilter}
            onChange={(e) => setSelectedBranchFilter(e.target.value)}
            className="px-3 py-2 rounded-lg text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
          >
            {role === 'Admin' && <option value="ALL">All Clinic Branches</option>}
            {allowedBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          {canReport && (
            <button
              type="button"
              onClick={() => setIsNewRequestOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Request
            </button>
          )}

          {canManageVendors && (
            <button
              type="button"
              onClick={() => openVendorModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <Building2 className="w-4 h-4" />
              Add Vendor
            </button>
          )}
        </div>
      </div>

      {/* Role-specific informational banner for Accountant */}
      {role === 'Accountant' && (
        <div className="p-3.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 flex items-center gap-2.5 text-xs text-sky-900 dark:text-sky-200">
          <Lock className="w-4 h-4 text-sky-600 shrink-0" />
          <span>
            Accountant Financial View: You have read-only access to maintenance expenses, work order cost breakdowns, and vendor spend summaries.
          </span>
        </div>
      )}

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-500 hover:text-slate-800 dark:hover:text-white font-semibold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Loading Indicator */}
      {isSyncing && (
        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
          <span>Syncing clinic assets, maintenance requests, and work orders...</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setStatusFilter('ALL');
                setSearchQuery('');
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-t-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer border-b-2 ${
                active
                  ? 'border-teal-600 text-teal-700 dark:text-teal-400 bg-teal-50/50 dark:bg-teal-950/30'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && tab.count > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: DASHBOARD & REPORTS */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Open Requests</span>
                <FileText className="w-4 h-4 text-teal-600" />
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
                {metrics.openRequestsCount}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Pending Approval</span>
                <Clock className="w-4 h-4 text-amber-500" />
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
                {metrics.pendingApprovalsCount}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Active Work Orders</span>
                <Wrench className="w-4 h-4 text-sky-600" />
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
                {metrics.activeWorkOrdersCount}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-rose-600 dark:text-rose-400 font-medium">
                <span>Overdue Orders</span>
                <AlertTriangle className="w-4 h-4" />
              </div>
              <p className="text-2xl font-bold text-rose-700 dark:text-rose-300 mt-2 tabular-nums">
                {metrics.overdueWorkOrdersCount}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Completed Orders</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
                {metrics.completedWorkOrdersCount}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Total Spend</span>
                <IndianRupee className="w-4 h-4 text-teal-600" />
              </div>
              <p className="text-lg font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
                {canViewCosts ? formatPaiseAsInr(metrics.totalMaintenanceCostPaise) : 'Restricted'}
              </p>
              {canViewCosts && (
                <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  Completed WOs
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Vendor-wise Activity Report */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Service Vendor Activity & Spend
                  </h2>
                  <p className="text-xs text-slate-500">
                    Aggregate work orders by vendor · Zero patient data
                  </p>
                </div>
                <Building2 className="w-4 h-4 text-slate-400" />
              </div>

              {metrics.vendorActivitySummary.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  No vendor work order activity recorded for this branch.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <th className="py-2 pr-3 font-semibold">Vendor</th>
                        <th className="py-2 px-2 font-semibold text-right">Active</th>
                        <th className="py-2 px-2 font-semibold text-right">Completed</th>
                        {canViewCosts && (
                          <th className="py-2 pl-2 font-semibold text-right">Total Cost</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {metrics.vendorActivitySummary.map((v) => (
                        <tr key={v.vendorId}>
                          <td className="py-2.5 pr-3 font-medium text-slate-800 dark:text-slate-100">
                            {v.vendorName}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums">
                            {v.activeWorkOrders}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                            {v.completedWorkOrders}
                          </td>
                          {canViewCosts && (
                            <td className="py-2.5 pl-2 text-right font-semibold tabular-nums">
                              {formatPaiseAsInr(v.totalCostPaise)}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Asset-wise Maintenance History Summary */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Asset-wise Maintenance History
                  </h2>
                  <p className="text-xs text-slate-500">
                    Service frequency, last maintenance date, and cumulative cost
                  </p>
                </div>
                <ShieldCheck className="w-4 h-4 text-slate-400" />
              </div>

              {metrics.assetHistorySummary.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  No asset maintenance history recorded for this branch.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <th className="py-2 pr-3 font-semibold">Asset</th>
                        <th className="py-2 px-2 font-semibold text-right">Services</th>
                        <th className="py-2 px-2 font-semibold">Last Service</th>
                        {canViewCosts && (
                          <th className="py-2 pl-2 font-semibold text-right">Total Spend</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {metrics.assetHistorySummary.map((item) => (
                        <tr key={item.assetId}>
                          <td className="py-2.5 pr-3 font-medium text-slate-800 dark:text-slate-100">
                            {item.assetName}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums">
                            {item.totalRequests}
                          </td>
                          <td className="py-2.5 px-2 text-slate-500 tabular-nums">
                            {item.lastServicedAt || 'In Progress'}
                          </td>
                          {canViewCosts && (
                            <td className="py-2.5 pl-2 text-right font-semibold tabular-nums">
                              {formatPaiseAsInr(item.totalCostPaise)}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MAINTENANCE REQUESTS */}
      {activeTab === 'requests' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search request code, asset, location, or description..."
                className="w-full pl-9 pr-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-slate-400" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2.5 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              >
                <option value="ALL">All Statuses</option>
                {REQUEST_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="px-2.5 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              >
                <option value="ALL">All Priorities</option>
                {REQUEST_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {branchScopedRequests.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-2">
              <FileText className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                No maintenance requests found
              </p>
              <p className="text-xs text-slate-500">
                Adjust your branch/status filters or create a new maintenance request.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {branchScopedRequests.map((req) => (
                <div
                  key={req.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                          {req.requestCode}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${getStatusStyle(
                            req.status
                          )}`}
                        >
                          {req.status}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${getPriorityStyle(
                            req.priority
                          )}`}
                        >
                          {req.priority}
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {req.category}
                        </span>
                        {req.assetName && (
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                            Asset: {req.assetName}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-800 dark:text-slate-100 font-medium">
                        {req.description}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                        <span>Location: {req.location}</span>
                        <span>Department: {req.department}</span>
                        <span>
                          Reported by: {req.requesterName} ({req.requesterRole})
                        </span>
                        <span>Date: {req.createdAt.slice(0, 10)}</span>
                        {(req.attachmentStorageKeys?.length || 0) > 0 && (
                          <span className="inline-flex items-center gap-1 text-teal-600 dark:text-teal-400">
                            <Lock className="w-3 h-3" />
                            {req.attachmentStorageKeys?.length} private attachment(s)
                          </span>
                        )}
                      </div>
                      {req.rejectionReason && (
                        <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                          Rejection reason: {req.rejectionReason}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {canApprove && req.status === 'Submitted' && (
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={async () => {
                            try {
                              await transitionMaintenanceRequest({
                                requestId: req.id,
                                nextStatus: 'Under Review',
                                note: 'Marked under review',
                              });
                              showSuccess(`${req.requestCode} moved to Under Review.`);
                            } catch (err) {
                              showError(err);
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Start Review
                        </button>
                      )}

                      {canApprove &&
                        (req.status === 'Submitted' || req.status === 'Under Review') && (
                          <>
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => void handleApproveRequest(req)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => {
                                setRejectTarget(req);
                                setRejectReason('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </>
                        )}

                      {canManageWo && req.status === 'Approved' && (
                        <button
                          type="button"
                          onClick={() => openCreateWorkOrderModal(req)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white cursor-pointer"
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          Create Work Order
                        </button>
                      )}

                      {role === 'Admin' && req.status === 'Assigned' && req.workOrderId && (
                        <button
                          type="button"
                          onClick={() => openCreateWorkOrderModal(req)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-amber-300 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                        >
                          Authorized Follow-up WO
                        </button>
                      )}

                      {req.status === 'Submitted' &&
                        (canApprove || req.requesterUid === userUid) && (
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={async () => {
                              try {
                                await transitionMaintenanceRequest({
                                  requestId: req.id,
                                  nextStatus: 'Cancelled',
                                  cancellationReason: 'Cancelled by requester',
                                });
                                showSuccess(`${req.requestCode} cancelled.`);
                              } catch (err) {
                                showError(err);
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                    </div>
                  </div>

                  {/* Status History Trail */}
                  <details className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <summary className="cursor-pointer font-medium text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
                      Status History ({req.statusHistory.length} events)
                    </summary>
                    <ul className="mt-2 space-y-1.5 pl-3 border-l-2 border-slate-200 dark:border-slate-700">
                      {req.statusHistory.map((h, idx) => (
                        <li key={`${req.id}-h-${idx}`} className="text-[11px] text-slate-600 dark:text-slate-300">
                          <span className="font-semibold text-slate-800 dark:text-white">
                            {h.status}
                          </span>{' '}
                          · {h.changedByName} · {h.changedAt.slice(0, 16).replace('T', ' ')}
                          {h.note && <span className="text-slate-500"> — {h.note}</span>}
                        </li>
                      ))}
                    </ul>
                  </details>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: WORK ORDERS */}
      {activeTab === 'workOrders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search work order code, vendor, asset, or work description..."
                className="w-full pl-9 pr-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              <option value="ALL">All Statuses</option>
              {WORK_ORDER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={overdueOnly}
                onChange={(e) => setOverdueOnly(e.target.checked)}
                className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
              />
              Overdue Only
            </label>
          </div>

          {branchScopedWorkOrders.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-2">
              <Wrench className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                No work orders found
              </p>
              <p className="text-xs text-slate-500">
                Approve a maintenance request and create a work order to track execution here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {branchScopedWorkOrders.map((wo) => {
                const overdue = isWorkOrderOverdue(wo);
                return (
                  <div
                    key={wo.id}
                    className={`bg-white dark:bg-slate-900 border rounded-xl p-4 space-y-3 ${
                      overdue
                        ? 'border-rose-300 dark:border-rose-800'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                            {wo.workOrderCode}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${getStatusStyle(
                              wo.status
                            )}`}
                          >
                            {wo.status}
                          </span>
                          {overdue && (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                              Overdue
                            </span>
                          )}
                          {wo.underWarranty && (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                              Warranty Covered
                            </span>
                          )}
                          {wo.requestCode && (
                            <span className="text-[11px] text-slate-500 font-mono">
                              Req: {wo.requestCode}
                            </span>
                          )}
                        </div>

                        <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                          {wo.description}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                          {wo.assetName && <span>Asset: {wo.assetName}</span>}
                          {wo.vendorName && <span>Vendor: {wo.vendorName}</span>}
                          {wo.assignedTechnicianName && (
                            <span>Technician: {wo.assignedTechnicianName}</span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            Due: {wo.expectedCompletionDate}
                          </span>
                          {wo.actualCompletionDate && (
                            <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                              Completed: {wo.actualCompletionDate}
                            </span>
                          )}
                          {wo.quotationNumber && <span>Quote: {wo.quotationNumber}</span>}
                          {wo.invoiceNumber && <span>Invoice: {wo.invoiceNumber}</span>}
                        </div>

                        {canViewCosts && (
                          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs tabular-nums">
                            <span className="text-slate-600 dark:text-slate-300">
                              Parts:{' '}
                              <strong className="text-slate-900 dark:text-white">
                                {formatPaiseAsInr(wo.partsCostPaise)}
                              </strong>
                            </span>
                            <span className="text-slate-600 dark:text-slate-300">
                              Service:{' '}
                              <strong className="text-slate-900 dark:text-white">
                                {formatPaiseAsInr(wo.serviceCostPaise)}
                              </strong>
                            </span>
                            <span className="text-slate-600 dark:text-slate-300">
                              Estimated:{' '}
                              <strong className="text-slate-900 dark:text-white">
                                {formatPaiseAsInr(wo.estimatedCostPaise)}
                              </strong>
                            </span>
                            <span className="text-teal-700 dark:text-teal-400 font-semibold">
                              Actual Total: {formatPaiseAsInr(wo.actualCostPaise)}
                            </span>
                          </div>
                        )}

                        {wo.findings && (
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            <span className="font-semibold">Findings:</span> {wo.findings}
                          </p>
                        )}
                        {wo.completionNotes && (
                          <p className="text-xs text-emerald-700 dark:text-emerald-400">
                            <span className="font-semibold">Completion Notes:</span>{' '}
                            {wo.completionNotes}
                          </p>
                        )}
                      </div>

                      {canManageWo && wo.status !== 'Completed' && wo.status !== 'Cancelled' && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {wo.status !== 'In Progress' && (
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={async () => {
                                try {
                                  await updateClinicWorkOrderStatus({
                                    workOrderId: wo.id,
                                    nextStatus: 'In Progress',
                                    note: 'Work started',
                                  });
                                  showSuccess(`${wo.workOrderCode} marked In Progress.`);
                                } catch (err) {
                                  showError(err);
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white cursor-pointer"
                            >
                              Start Work
                            </button>
                          )}

                          {wo.status === 'In Progress' && (
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={async () => {
                                try {
                                  await updateClinicWorkOrderStatus({
                                    workOrderId: wo.id,
                                    nextStatus: 'Awaiting Parts',
                                    note: 'Waiting for replacement components',
                                  });
                                  showSuccess(`${wo.workOrderCode} set to Awaiting Parts.`);
                                } catch (err) {
                                  showError(err);
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-amber-300 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                            >
                              Awaiting Parts
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => openCostAndServiceModal(wo)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Package className="w-3.5 h-3.5" />
                            Parts & Service
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setCompleteTarget(wo);
                              setCompleteForm({
                                findings: wo.findings || '',
                                completionNotes: '',
                                actualCompletionDate: new Date().toISOString().slice(0, 10),
                                invoiceNumber: wo.invoiceNumber || '',
                              });
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Complete
                          </button>
                        </div>
                      )}
                    </div>

                    <details className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <summary className="cursor-pointer font-medium text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
                        Work Order History ({wo.statusHistory.length} events) · Parts ({wo.partsUsed.length})
                      </summary>
                      <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-4">
                        <ul className="space-y-1.5 pl-3 border-l-2 border-slate-200 dark:border-slate-700">
                          {wo.statusHistory.map((h, idx) => (
                            <li
                              key={`${wo.id}-h-${idx}`}
                              className="text-[11px] text-slate-600 dark:text-slate-300"
                            >
                              <span className="font-semibold text-slate-800 dark:text-white">
                                {h.status}
                              </span>{' '}
                              · {h.changedByName} · {h.changedAt.slice(0, 16).replace('T', ' ')}
                              {h.note && <span className="text-slate-500"> — {h.note}</span>}
                            </li>
                          ))}
                        </ul>
                        {wo.partsUsed.length > 0 && (
                          <div className="space-y-1">
                            <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                              Parts / Materials Used
                            </p>
                            {wo.partsUsed.map((part, idx) => (
                              <div
                                key={`${wo.id}-p-${idx}`}
                                className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300"
                              >
                                <span>
                                  {part.partName} × {part.quantity}
                                </span>
                                {canViewCosts && (
                                  <span className="tabular-nums font-medium">
                                    {formatPaiseAsInr(part.totalCostPaise)}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </details>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: ASSET SAFETY & LIFECYCLE */}
      {activeTab === 'assets' && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Clinical Safety Gate: Completing a maintenance work order does <strong>not</strong>{' '}
              automatically certify equipment as safe or calibrated. Assets under maintenance, under repair, out of service, or with pending/failed calibration remain blocked from clinical use until explicitly verified by an authorized Doctor or Admin.
            </span>
          </div>

          {branchScopedAssets.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center text-xs text-slate-500">
              No clinic assets found for the selected branch.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {branchScopedAssets.map((asset) => {
                const safety = isAssetClinicallyAvailable(asset);
                return (
                  <div
                    key={asset.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                            {asset.assetCode}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${getStatusStyle(
                              asset.operationalStatus
                            )}`}
                          >
                            {asset.operationalStatus}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                          {asset.name}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {asset.category} · {asset.department}
                          {asset.manufacturer ? ` · ${asset.manufacturer}` : ''}
                        </p>
                      </div>

                      <span
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 ${
                          safety.safe
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                            : 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
                        }`}
                      >
                        {safety.safe ? 'Clinically Safe' : 'Blocked for Clinical Use'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3">
                      <div>
                        <span className="text-slate-400 block">Warranty Coverage</span>
                        <span className="font-medium">
                          {asset.warrantyEndDate
                            ? `Until ${asset.warrantyEndDate}`
                            : 'Not recorded'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Calibration Status</span>
                        <span className="font-medium">
                          {asset.requiresCalibration
                            ? `${asset.calibrationResult || 'Pending'}${
                                asset.lastCalibrationDate
                                  ? ` (${asset.lastCalibrationDate})`
                                  : ''
                              }`
                            : 'Not required'}
                        </span>
                      </div>
                    </div>

                    {!safety.safe && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400">{safety.reason}</p>
                    )}

                    {canRestoreAsset &&
                      (asset.operationalStatus === 'Under Maintenance' ||
                        asset.operationalStatus === 'Under Repair' ||
                        asset.operationalStatus === 'Out of Service') && (
                        <button
                          type="button"
                          onClick={() => {
                            setRestoreTarget(asset);
                            setRestoreForm({
                              calibrationPassed: true,
                              calibrationDate: new Date().toISOString().slice(0, 10),
                              nextCalibrationDueDate: asset.nextCalibrationDueDate || '',
                              verificationNotes: '',
                            });
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          Verify Safety & Restore to Active
                        </button>
                      )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: SERVICE VENDORS */}
      {activeTab === 'vendors' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search vendor name, code, category, or contact person..."
                className="w-full pl-9 pr-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <span className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-teal-600" />
              Vendor profiles are strictly isolated from patient records
            </span>
          </div>

          {branchScopedVendors.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center text-xs text-slate-500">
              No service vendors registered for this branch.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {branchScopedVendors.map((vendor) => (
                <div
                  key={vendor.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[11px] font-bold text-slate-500">
                        {vendor.vendorCode}
                      </span>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {vendor.name}
                      </h3>
                      <p className="text-xs text-teal-700 dark:text-teal-400 font-medium">
                        {vendor.serviceCategory}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${getStatusStyle(
                        vendor.status
                      )}`}
                    >
                      {vendor.status}
                    </span>
                  </div>

                  <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    <p>Contact: {vendor.contactPerson}</p>
                    <p>Phone: {vendor.phone}</p>
                    <p>Email: {vendor.email}</p>
                    <p className="text-[11px] text-slate-500">{vendor.address}</p>
                    {vendor.notes && (
                      <p className="text-[11px] text-slate-500 italic pt-1">{vendor.notes}</p>
                    )}
                  </div>

                  {canManageVendors && (
                    <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => openVendorModal(vendor)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Edit Profile
                      </button>
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={async () => {
                          try {
                            await updateClinicServiceVendor({
                              vendorId: vendor.id,
                              status: vendor.status === 'Active' ? 'Inactive' : 'Active',
                            });
                            showSuccess(
                              `${vendor.name} set to ${
                                vendor.status === 'Active' ? 'Inactive' : 'Active'
                              }.`
                            );
                          } catch (err) {
                            showError(err);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        {vendor.status === 'Active' ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PHASE 94: BIOMEDICAL EQUIPMENT COMPLIANCE & CALIBRATION TABS */}
      {activeTab === 'bioDashboard' && (
        <BiomedicalDashboardPanel
          onFeedback={(msg, isErr) => (isErr ? showError(new Error(msg)) : showSuccess(msg))}
        />
      )}
      {activeTab === 'bioRegistry' && (
        <MedicalEquipmentRegistryPanel
          onFeedback={(msg, isErr) => (isErr ? showError(new Error(msg)) : showSuccess(msg))}
        />
      )}
      {activeTab === 'bioCalibration' && (
        <CalibrationManagementPanel
          onFeedback={(msg, isErr) => (isErr ? showError(new Error(msg)) : showSuccess(msg))}
        />
      )}
      {activeTab === 'bioPreventive' && (
        <PreventiveMaintenancePanel
          onFeedback={(msg, isErr) => (isErr ? showError(new Error(msg)) : showSuccess(msg))}
        />
      )}
      {activeTab === 'bioVendorDocs' && (
        <VendorServiceDocumentsPanel
          onFeedback={(msg, isErr) => (isErr ? showError(new Error(msg)) : showSuccess(msg))}
        />
      )}

      {/* MODAL: NEW MAINTENANCE REQUEST */}
      {isNewRequestOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateRequest}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Submit Maintenance Request
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Category
                </label>
                <select
                  value={reqForm.category}
                  onChange={(e) =>
                    setReqForm((f) => ({
                      ...f,
                      category: e.target.value as MaintenanceRequestCategory,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  {REQUEST_CATEGORIES.filter((cat) =>
                    role === 'Receptionist' ? cat !== 'Medical Equipment' : true
                  ).map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Priority
                </label>
                <select
                  value={reqForm.priority}
                  onChange={(e) =>
                    setReqForm((f) => ({
                      ...f,
                      priority: e.target.value as MaintenanceRequestPriority,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  {REQUEST_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Branch
                </label>
                <select
                  value={reqForm.branchId}
                  onChange={(e) => setReqForm((f) => ({ ...f, branchId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  {allowedBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Department
                </label>
                <input
                  type="text"
                  required
                  value={reqForm.department}
                  onChange={(e) => setReqForm((f) => ({ ...f, department: e.target.value }))}
                  placeholder="e.g. Radiology, Pharmacy, Facility"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Location / Room
                </label>
                <input
                  type="text"
                  required
                  value={reqForm.location}
                  onChange={(e) => setReqForm((f) => ({ ...f, location: e.target.value }))}
                  placeholder="e.g. X-Ray Room 1, Waiting Hall"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Linked Clinic Asset (Optional)
                </label>
                <select
                  value={reqForm.assetId}
                  onChange={(e) => setReqForm((f) => ({ ...f, assetId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  <option value="">General Facility / No Asset</option>
                  {clinicAssets
                    .filter((a) => a.branchId === reqForm.branchId)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.assetCode} — {a.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Issue Description
              </label>
              <textarea
                required
                rows={3}
                value={reqForm.description}
                onChange={(e) => setReqForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Describe the observed fault, error code, or facility issue (min 5 chars)..."
                className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Private Storage Key (Optional)
                </label>
                <input
                  type="text"
                  value={reqForm.attachmentKey}
                  onChange={(e) => setReqForm((f) => ({ ...f, attachmentKey: e.target.value }))}
                  placeholder="private/maintenance/photo-01.jpg"
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Attachment Label
                </label>
                <input
                  type="text"
                  value={reqForm.attachmentName}
                  onChange={(e) => setReqForm((f) => ({ ...f, attachmentName: e.target.value }))}
                  placeholder="Error screen photo"
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <p className="sm:col-span-2 text-[10px] text-slate-500">
                Only private document-storage abstraction keys are permitted. Public HTTP/HTTPS URLs are blocked.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsNewRequestOpen(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? 'Submitting...' : 'Submit Request'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: REJECT REQUEST */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleRejectRequest}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Reject Request {rejectTarget.requestCode}
            </h2>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Rejection Reason (Required)
              </label>
              <textarea
                required
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Provide clear rationale for rejecting this request..."
                className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              >
                Confirm Rejection
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: CREATE WORK ORDER */}
      {woRequestTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateWorkOrder}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Create Work Order for {woRequestTarget.requestCode}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {woRequestTarget.assetName
                  ? `Linked Asset: ${woRequestTarget.assetName} — will be transitioned out of clinical use.`
                  : `Facility Location: ${woRequestTarget.location}`}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Work Scope / Instructions
              </label>
              <textarea
                required
                rows={3}
                value={woForm.description}
                onChange={(e) => setWoForm((f) => ({ ...f, description: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Planned Start Date
                </label>
                <input
                  type="date"
                  value={woForm.plannedStartDate}
                  onChange={(e) => setWoForm((f) => ({ ...f, plannedStartDate: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Expected Completion Date
                </label>
                <input
                  type="date"
                  required
                  value={woForm.expectedCompletionDate}
                  onChange={(e) =>
                    setWoForm((f) => ({ ...f, expectedCompletionDate: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Service Vendor
                </label>
                <select
                  value={woForm.vendorId}
                  onChange={(e) => setWoForm((f) => ({ ...f, vendorId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  <option value="">Internal / No External Vendor</option>
                  {serviceVendors
                    .filter((v) => v.status === 'Active')
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.vendorCode} — {v.name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Responsible Internal Staff
                </label>
                <select
                  value={woForm.assignedTechnicianUid}
                  onChange={(e) =>
                    setWoForm((f) => ({ ...f, assignedTechnicianUid: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  <option value="">Select Staff Coordinator (Optional)</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.uid || s.id}>
                      {s.name} ({s.role})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Estimated Cost (INR)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={woForm.estimatedCostRupees}
                  onChange={(e) =>
                    setWoForm((f) => ({ ...f, estimatedCostRupees: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              {woRequestTarget.assetId && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Asset Lifecycle Status
                  </label>
                  <select
                    value={woForm.targetAssetStatus}
                    onChange={(e) =>
                      setWoForm((f) => ({
                        ...f,
                        targetAssetStatus: e.target.value as 'Under Maintenance' | 'Under Repair',
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="Under Maintenance">Under Maintenance</option>
                    <option value="Under Repair">Under Repair</option>
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Quotation Number (Optional)
                </label>
                <input
                  type="text"
                  value={woForm.quotationNumber}
                  onChange={(e) => setWoForm((f) => ({ ...f, quotationNumber: e.target.value }))}
                  placeholder="QT-2026-001"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={woForm.underWarranty}
                    onChange={(e) =>
                      setWoForm((f) => ({ ...f, underWarranty: e.target.checked }))
                    }
                    className="rounded border-slate-300 text-teal-600"
                  />
                  Under Warranty Coverage
                </label>
              </div>
            </div>

            {woForm.allowDuplicateOverride && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-2">
                <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                  Admin-Authorized Follow-up Work Order Override
                </p>
                <input
                  type="text"
                  required
                  value={woForm.duplicateAuthorizationReason}
                  onChange={(e) =>
                    setWoForm((f) => ({ ...f, duplicateAuthorizationReason: e.target.value }))
                  }
                  placeholder="Mandatory audit reason (min 10 characters)..."
                  className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setWoRequestTarget(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white cursor-pointer"
              >
                {isSubmitting ? 'Creating...' : 'Create Work Order'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: PARTS, COSTS & SERVICE DETAILS */}
      {costTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCostAndService}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Parts, Costs & Vendor Details — {costTarget.workOrderCode}
            </h2>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Add Parts / Materials
              </label>
              <div className="grid grid-cols-12 gap-2">
                <input
                  type="text"
                  value={newPartName}
                  onChange={(e) => setNewPartName(e.target.value)}
                  placeholder="Part name"
                  className="col-span-5 px-2.5 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={newPartQty}
                  onChange={(e) => setNewPartQty(e.target.value)}
                  placeholder="Qty"
                  className="col-span-2 px-2 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={newPartUnitRupees}
                  onChange={(e) => setNewPartUnitRupees(e.target.value)}
                  placeholder="Unit ₹"
                  className="col-span-3 px-2 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
                <button
                  type="button"
                  onClick={handleAddPartRow}
                  className="col-span-2 px-2 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-teal-600 text-white cursor-pointer"
                >
                  Add
                </button>
              </div>

              {costParts.length > 0 && (
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
                  {costParts.map((p, idx) => (
                    <div
                      key={`${p.partName}-${idx}`}
                      className="flex items-center justify-between px-3 py-2 text-xs"
                    >
                      <span>
                        {p.partName} × {p.quantity} (@ {formatPaiseAsInr(p.unitCostPaise)})
                      </span>
                      <div className="flex items-center gap-3">
                        <strong className="tabular-nums">
                          {formatPaiseAsInr(p.totalCostPaise)}
                        </strong>
                        <button
                          type="button"
                          onClick={() => setCostParts((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-rose-600 text-[11px] font-semibold cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Service Charge (INR)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={serviceCostRupees}
                  onChange={(e) => setServiceCostRupees(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Vendor Service Visit Date
                </label>
                <input
                  type="date"
                  value={serviceDetailsForm.serviceVisitDate}
                  onChange={(e) =>
                    setServiceDetailsForm((f) => ({ ...f, serviceVisitDate: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Quotation Number
                </label>
                <input
                  type="text"
                  value={serviceDetailsForm.quotationNumber}
                  onChange={(e) =>
                    setServiceDetailsForm((f) => ({ ...f, quotationNumber: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Vendor Invoice Reference
                </label>
                <input
                  type="text"
                  value={serviceDetailsForm.invoiceNumber}
                  onChange={(e) =>
                    setServiceDetailsForm((f) => ({ ...f, invoiceNumber: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCostTarget(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white cursor-pointer"
              >
                Save Costs & Details
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: COMPLETE WORK ORDER */}
      {completeTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCompleteWorkOrder}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Complete Work Order {completeTarget.workOrderCode}
            </h2>

            {completeTarget.assetName && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200">
                Completing this work order will <strong>not</strong> automatically certify{' '}
                <strong>{completeTarget.assetName}</strong> as clinically safe. Use the Asset Safety tab afterward for explicit Doctor/Admin verification.
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Technical Findings
              </label>
              <textarea
                rows={2}
                value={completeForm.findings}
                onChange={(e) => setCompleteForm((f) => ({ ...f, findings: e.target.value }))}
                placeholder="Root cause and inspection findings..."
                className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Completion Notes (Required)
              </label>
              <textarea
                required
                rows={3}
                value={completeForm.completionNotes}
                onChange={(e) =>
                  setCompleteForm((f) => ({ ...f, completionNotes: e.target.value }))
                }
                placeholder="Summary of repair/servicing completed..."
                className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Completion Date
                </label>
                <input
                  type="date"
                  required
                  value={completeForm.actualCompletionDate}
                  onChange={(e) =>
                    setCompleteForm((f) => ({ ...f, actualCompletionDate: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Vendor Invoice #
                </label>
                <input
                  type="text"
                  value={completeForm.invoiceNumber}
                  onChange={(e) =>
                    setCompleteForm((f) => ({ ...f, invoiceNumber: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCompleteTarget(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
              >
                Mark Completed
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: VERIFY SAFETY & RESTORE ASSET */}
      {restoreTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleRestoreAsset}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Verify Clinical Safety & Restore Asset
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {restoreTarget.assetCode} — {restoreTarget.name}
              </p>
            </div>

            {restoreTarget.requiresCalibration && (
              <div className="space-y-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={restoreForm.calibrationPassed}
                    onChange={(e) =>
                      setRestoreForm((f) => ({ ...f, calibrationPassed: e.target.checked }))
                    }
                    className="rounded border-slate-300 text-teal-600"
                  />
                  Calibration & Safety Inspection Passed
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Calibration Date
                    </label>
                    <input
                      type="date"
                      value={restoreForm.calibrationDate}
                      onChange={(e) =>
                        setRestoreForm((f) => ({ ...f, calibrationDate: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Next Calibration Due
                    </label>
                    <input
                      type="date"
                      value={restoreForm.nextCalibrationDueDate}
                      onChange={(e) =>
                        setRestoreForm((f) => ({ ...f, nextCalibrationDueDate: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    />
                  </div>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Verification Sign-Off Notes (Required)
              </label>
              <textarea
                required
                rows={3}
                value={restoreForm.verificationNotes}
                onChange={(e) =>
                  setRestoreForm((f) => ({ ...f, verificationNotes: e.target.value }))
                }
                placeholder="Confirm inspection, safety check, and calibration test report review..."
                className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRestoreTarget(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white cursor-pointer"
              >
                Verify & Restore Active
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ADD / EDIT SERVICE VENDOR */}
      {isVendorModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveVendor}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {editingVendor ? `Edit Vendor ${editingVendor.vendorCode}` : 'Register Service Vendor'}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Vendor Name
                </label>
                <input
                  type="text"
                  required
                  value={vendorForm.name}
                  onChange={(e) => setVendorForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Service Category
                </label>
                <select
                  value={vendorForm.serviceCategory}
                  onChange={(e) =>
                    setVendorForm((f) => ({
                      ...f,
                      serviceCategory: e.target.value as ServiceVendorCategory,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  {VENDOR_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Contact Person
                </label>
                <input
                  type="text"
                  required
                  value={vendorForm.contactPerson}
                  onChange={(e) => setVendorForm((f) => ({ ...f, contactPerson: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Phone
                </label>
                <input
                  type="text"
                  required
                  value={vendorForm.phone}
                  onChange={(e) => setVendorForm((f) => ({ ...f, phone: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={vendorForm.email}
                  onChange={(e) => setVendorForm((f) => ({ ...f, email: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Primary Branch
                </label>
                <select
                  value={vendorForm.branchId}
                  disabled={Boolean(editingVendor)}
                  onChange={(e) => setVendorForm((f) => ({ ...f, branchId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Address
              </label>
              <input
                type="text"
                required
                value={vendorForm.address}
                onChange={(e) => setVendorForm((f) => ({ ...f, address: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                AMC / Warranty Service Notes
              </label>
              <textarea
                rows={2}
                value={vendorForm.notes}
                onChange={(e) => setVendorForm((f) => ({ ...f, notes: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsVendorModalOpen(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white cursor-pointer"
              >
                {editingVendor ? 'Save Changes' : 'Register Vendor'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
