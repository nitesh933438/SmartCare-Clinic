import React, { useState, useMemo } from 'react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  Server,
  Laptop,
  Printer,
  Router,
  Zap,
  Video,
  Shield,
  Key,
  LifeBuoy,
  UserCheck,
  Plus,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  FileText,
  Building2,
  Lock,
  Search,
  Filter,
  ArrowRightLeft,
  RotateCcw,
  Settings,
  Clock,
  Check,
  Eye,
  Hash,
} from 'lucide-react';
import {
  ItDeviceCategory,
  ItAssetCondition,
  SoftwareLicenseType,
  ItSupportTicketCategory,
  ItSupportTicketPriority,
  ItSupportTicketStatus,
  ClinicAssetRecord,
  SoftwareLicenseRecord,
  ItSupportTicketRecord,
  ItDeviceAssignmentRecord,
  ItGovernancePolicyConfig,
} from '../types/clinic';
import {
  IT_DEVICE_CATEGORIES,
  IT_ASSET_CONDITIONS,
  SOFTWARE_LICENSE_TYPES,
  IT_SUPPORT_CATEGORIES,
  IT_SUPPORT_PRIORITIES,
  computeLicenseKeyFingerprintSha256,
} from '../lib/itInfrastructure';

export const ItInfrastructurePage: React.FC = () => {
  const { language } = useLanguage();
  const { currentUser } = useAuth();
  const {
    clinicSettings,
    branches,
    staff,
    clinicAssets,
    softwareLicenses,
    itGovernancePolicies,
    itSupportTickets,
    itDeviceAssignments,
    registerItAsset,
    updateItAsset,
    registerSoftwareLicense,
    verifySoftwareLicense,
    renewSoftwareLicense,
    acknowledgeLicenseAlert,
    renewAssetWarranty,
    acknowledgeWarrantyAlert,
    saveItPolicy,
    submitItTicket,
    assignItTicket,
    transitionItTicket,
    addItWorkNote,
    assignItDevice,
    returnItDevice,
    transferItDevice,
    runItExpiryReminders,
    getItDashboardMetrics,
  } = useData();

  const [activeTab, setActiveTab] = useState<
    'overview' | 'assets' | 'licenses' | 'tickets' | 'assignments' | 'policy'
  >('overview');
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // Modals state
  const [isRegisterAssetModalOpen, setIsRegisterAssetModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<ClinicAssetRecord | null>(null);

  const [isRegisterLicenseModalOpen, setIsRegisterLicenseModalOpen] = useState(false);
  const [renewingLicense, setRenewingLicense] = useState<SoftwareLicenseRecord | null>(null);
  const [verifyingLicense, setVerifyingLicense] = useState<SoftwareLicenseRecord | null>(null);

  const [isSubmitTicketModalOpen, setIsSubmitTicketModalOpen] = useState(false);
  const [inspectingTicket, setInspectingTicket] = useState<ItSupportTicketRecord | null>(null);

  const [isAssignDeviceModalOpen, setIsAssignDeviceModalOpen] = useState(false);
  const [returningAssignment, setReturningAssignment] = useState<ItDeviceAssignmentRecord | null>(null);
  const [transferringAssignment, setTransferringAssignment] = useState<ItDeviceAssignmentRecord | null>(null);

  const [reminderRunnerResult, setReminderRunnerResult] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [loadingAction, setLoadingAction] = useState(false);

  // Form states
  // Asset
  const [assetName, setAssetName] = useState('');
  const [assetCat, setAssetCat] = useState<ItDeviceCategory>('Desktop / Laptop');
  const [assetManufacturer, setAssetManufacturer] = useState('');
  const [assetModel, setAssetModel] = useState('');
  const [assetSerial, setAssetSerial] = useState('');
  const [assetBranch, setAssetBranch] = useState(currentUser?.branchId || 'branch-main');
  const [assetDept, setAssetDept] = useState('Front Desk');
  const [assetLocation, setAssetLocation] = useState('');
  const [assetPurchaseDate, setAssetPurchaseDate] = useState('2026-01-01');
  const [assetCost, setAssetCost] = useState('50000');
  const [assetSupplier, setAssetSupplier] = useState('');
  const [assetWarrantyStart, setAssetWarrantyStart] = useState('2026-01-01');
  const [assetWarrantyEnd, setAssetWarrantyEnd] = useState('2027-12-31');
  const [assetCondition, setAssetCondition] = useState<ItAssetCondition>('Good');
  const [assetNotes, setAssetNotes] = useState('');

  // License
  const [licSoftware, setLicSoftware] = useState('');
  const [licVendor, setLicVendor] = useState('');
  const [licType, setLicType] = useState<SoftwareLicenseType>('Subscription');
  const [licRawKey, setLicRawKey] = useState('');
  const [licVaultRef, setLicVaultRef] = useState('');
  const [licSeats, setLicSeats] = useState('5');
  const [licBranch, setLicBranch] = useState(currentUser?.branchId || 'branch-main');
  const [licStartDate, setLicStartDate] = useState('2026-01-01');
  const [licExpiryDate, setLicExpiryDate] = useState('2026-12-31');
  const [licCost, setLicCost] = useState('15000');
  const [licDepartments, setLicDepartments] = useState('Front Desk, Pharmacy');
  const [licNotes, setLicNotes] = useState('');

  // Ticket
  const [tktCategory, setTktCategory] = useState<ItSupportTicketCategory>('Hardware & Workstation');
  const [tktPriority, setTktPriority] = useState<ItSupportTicketPriority>('Medium');
  const [tktSubject, setTktSubject] = useState('');
  const [tktDescription, setTktDescription] = useState('');
  const [tktBranch, setTktBranch] = useState(currentUser?.branchId || 'branch-main');
  const [tktLinkedAssetId, setTktLinkedAssetId] = useState('');

  // Device Assignment
  const [asnAssetId, setAsnAssetId] = useState('');
  const [asnStaffId, setAsnStaffId] = useState('');
  const [asnDate, setAsnDate] = useState('2026-03-01');
  const [asnReturnDate, setAsnReturnDate] = useState('');
  const [asnCondition, setAsnCondition] = useState<ItAssetCondition>('Good');
  const [asnNotes, setAsnNotes] = useState('');

  const actorCtx = useMemo(() => {
    if (!currentUser) return null;
    return {
      uid: currentUser.uid || currentUser.id,
      name: currentUser.name,
      role: currentUser.role,
      status: currentUser.status || 'active',
      branchId: currentUser.branchId,
      branchIds: currentUser.branchIds,
      itAuthorized: currentUser.itAuthorized,
    };
  }, [currentUser]);

  const isAdmin = currentUser?.role === 'Admin';
  const isItAuthorized = Boolean(currentUser?.itAuthorized || isAdmin);

  const metrics = useMemo(() => {
    return getItDashboardMetrics(selectedBranchFilter === 'ALL' ? undefined : selectedBranchFilter);
  }, [getItDashboardMetrics, selectedBranchFilter]);

  const filteredAssets = useMemo(() => {
    return clinicAssets.filter((a: ClinicAssetRecord) => {
      if (!a.isItAsset && a.category !== 'IT & Computing' && !a.itDeviceCategory) return false;
      if (selectedBranchFilter !== 'ALL' && a.branchId !== selectedBranchFilter) return false;
      if (searchTerm) {
        const query = searchTerm.toLowerCase();
        return (
          a.assetCode.toLowerCase().includes(query) ||
          a.name.toLowerCase().includes(query) ||
          a.manufacturer.toLowerCase().includes(query) ||
          a.model.toLowerCase().includes(query) ||
          (a.serialNumber && a.serialNumber.toLowerCase().includes(query))
        );
      }
      return true;
    });
  }, [clinicAssets, selectedBranchFilter, searchTerm]);

  const filteredLicenses = useMemo(() => {
    return softwareLicenses.filter((l: SoftwareLicenseRecord) => {
      if (selectedBranchFilter !== 'ALL' && l.branchId !== selectedBranchFilter) return false;
      if (searchTerm) {
        const query = searchTerm.toLowerCase();
        return (
          l.licenseCode.toLowerCase().includes(query) ||
          l.softwareName.toLowerCase().includes(query) ||
          l.vendorName.toLowerCase().includes(query) ||
          l.maskedLicenseKey.toLowerCase().includes(query)
        );
      }
      return true;
    });
  }, [softwareLicenses, selectedBranchFilter, searchTerm]);

  const filteredTickets = useMemo(() => {
    return itSupportTickets.filter((t: ItSupportTicketRecord) => {
      if (selectedBranchFilter !== 'ALL' && t.branchId !== selectedBranchFilter) return false;
      if (!isItAuthorized && t.requesterUid !== (currentUser?.uid || currentUser?.id)) return false;
      if (searchTerm) {
        const query = searchTerm.toLowerCase();
        return (
          t.ticketCode.toLowerCase().includes(query) ||
          t.subject.toLowerCase().includes(query) ||
          t.requesterName.toLowerCase().includes(query) ||
          t.category.toLowerCase().includes(query)
        );
      }
      return true;
    });
  }, [itSupportTickets, selectedBranchFilter, isItAuthorized, currentUser, searchTerm]);

  const filteredAssignments = useMemo(() => {
    return itDeviceAssignments.filter((asn: ItDeviceAssignmentRecord) => {
      if (selectedBranchFilter !== 'ALL' && asn.branchId !== selectedBranchFilter) return false;
      if (!isItAuthorized && asn.assignedToUid !== (currentUser?.uid || currentUser?.id)) return false;
      if (searchTerm) {
        const query = searchTerm.toLowerCase();
        return (
          asn.assignmentCode.toLowerCase().includes(query) ||
          asn.assetCode.toLowerCase().includes(query) ||
          asn.assetName.toLowerCase().includes(query) ||
          asn.assignedToName.toLowerCase().includes(query)
        );
      }
      return true;
    });
  }, [itDeviceAssignments, selectedBranchFilter, isItAuthorized, currentUser, searchTerm]);

  const handleRunExpiryReminders = async () => {
    setLoadingAction(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const targetBranch = selectedBranchFilter === 'ALL' ? (branches[0]?.id || 'branch-main') : selectedBranchFilter;
      const dispatchedCount = await runItExpiryReminders(targetBranch);
      setActionSuccess(
        `Successfully scanned branch assets and licenses. Dispatched ${dispatchedCount} deduplicated in-app alert(s).`
      );
    } catch (err: any) {
      setActionError(err?.message || 'Failed to dispatch IT expiry reminders.');
    } finally {
      setLoadingAction(false);
    }
  };

  const handleRegisterAssetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoadingAction(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      await registerItAsset({
        name: assetName,
        itDeviceCategory: assetCat,
        manufacturer: assetManufacturer,
        model: assetModel,
        serialNumber: assetSerial || undefined,
        branchId: assetBranch,
        department: assetDept,
        installationLocation: assetLocation || undefined,
        purchaseDate: assetPurchaseDate,
        purchaseCostPaise: Math.round((parseFloat(assetCost) || 0) * 100),
        supplierName: assetSupplier || undefined,
        warrantyStartDate: assetWarrantyStart,
        warrantyEndDate: assetWarrantyEnd,
        assetCondition,
        notes: assetNotes || undefined,
      });
      setActionSuccess('IT equipment asset successfully registered.');
      setIsRegisterAssetModalOpen(false);
      setAssetName('');
      setAssetSerial('');
      setAssetModel('');
    } catch (err: any) {
      setActionError(err?.message || 'Failed to register IT asset.');
    } finally {
      setLoadingAction(false);
    }
  };

  const handleRegisterLicenseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoadingAction(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const fp = await computeLicenseKeyFingerprintSha256(licRawKey);
      await registerSoftwareLicense({
        softwareName: licSoftware,
        vendorName: licVendor,
        licenseType: licType,
        maskedLicenseKey: licRawKey,
        keyFingerprintSha256: fp,
        vaultStorageReference: licVaultRef || undefined,
        permittedSeats: parseInt(licSeats, 10) || 1,
        assignedDepartments: licDepartments.split(',').map((s) => s.trim()).filter(Boolean),
        branchId: licBranch,
        startDate: licStartDate,
        expiryDate: licExpiryDate,
        renewalCostPaise: Math.round((parseFloat(licCost) || 0) * 100),
        notes: licNotes || undefined,
      });
      setActionSuccess('Software license successfully registered (key masked & SHA-256 fingerprint generated).');
      setIsRegisterLicenseModalOpen(false);
      setLicSoftware('');
      setLicRawKey('');
      setLicVaultRef('');
    } catch (err: any) {
      setActionError(err?.message || 'Failed to register software license.');
    } finally {
      setLoadingAction(false);
    }
  };

  const handleSubmitTicketSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoadingAction(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const linked = clinicAssets.find((a) => a.id === tktLinkedAssetId);
      await submitItTicket({
        category: tktCategory,
        priority: tktPriority,
        subject: tktSubject,
        description: tktDescription,
        branchId: tktBranch,
        department: currentUser?.department || 'General',
        linkedAssetId: linked ? linked.id : undefined,
      });
      setActionSuccess('IT support ticket submitted successfully.');
      setIsSubmitTicketModalOpen(false);
      setTktSubject('');
      setTktDescription('');
      setTktLinkedAssetId('');
    } catch (err: any) {
      setActionError(err?.message || 'Failed to submit IT support ticket.');
    } finally {
      setLoadingAction(false);
    }
  };

  const handleAssignDeviceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoadingAction(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const asset = clinicAssets.find((a) => a.id === asnAssetId);
      const targetStaff = staff.find((s) => s.id === asnStaffId);
      if (!asset || !targetStaff) {
        throw new Error('Please select both a valid IT asset and an active staff member.');
      }
      await assignItDevice({
        assetId: asset.id,
        assignedToStaffId: targetStaff.id,
        assignedToName: targetStaff.name,
        department: targetStaff.department || asset.department,
        expectedReturnDate: asnReturnDate || undefined,
        conditionAtIssue: asnCondition,
        assignmentNotes: asnNotes || undefined,
      });
      setActionSuccess('IT device successfully assigned to staff member.');
      setIsAssignDeviceModalOpen(false);
      setAsnAssetId('');
      setAsnStaffId('');
      setAsnNotes('');
    } catch (err: any) {
      setActionError(err?.message || 'Failed to assign IT device.');
    } finally {
      setLoadingAction(false);
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="p-3 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400 border border-teal-200 dark:border-teal-800">
            <Server className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              IT Infrastructure, Devices &amp; Software Licenses
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Secure branch asset register, masked software license vault, warranty tracking, support ticketing, and device assignment logs.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <select
            value={selectedBranchFilter}
            onChange={(e) => setSelectedBranchFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            <option value="ALL">All Clinic Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          {isItAuthorized && (
            <>
              <button
                onClick={() => setIsRegisterAssetModalOpen(true)}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold flex items-center gap-2 shadow-sm transition-all"
              >
                <Plus className="w-4 h-4" /> Register IT Asset
              </button>
              <button
                onClick={() => setIsRegisterLicenseModalOpen(true)}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold flex items-center gap-2 shadow-sm transition-all"
              >
                <Key className="w-4 h-4" /> Add Software License
              </button>
              <button
                onClick={() => setIsAssignDeviceModalOpen(true)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 text-sm font-semibold flex items-center gap-2 transition-all"
              >
                <ArrowRightLeft className="w-4 h-4" /> Assign Device
              </button>
            </>
          )}

          <button
            onClick={() => setIsSubmitTicketModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-2 shadow-sm transition-all"
          >
            <LifeBuoy className="w-4 h-4" /> Submit IT Ticket
          </button>
        </div>
      </div>

      {/* Action Banner Alerts */}
      {actionError && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm flex items-center justify-between">
          <span>{actionError}</span>
          <button onClick={() => setActionError(null)} className="text-rose-500 hover:text-rose-700 font-bold">×</button>
        </div>
      )}
      {actionSuccess && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-sm flex items-center justify-between">
          <span>{actionSuccess}</span>
          <button onClick={() => setActionSuccess(null)} className="text-emerald-500 hover:text-emerald-700 font-bold">×</button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 overflow-x-auto pb-1">
        {[
          { id: 'overview', label: 'Dashboard & Overview', icon: Server },
          { id: 'assets', label: `IT Assets (${filteredAssets.length})`, icon: Laptop },
          { id: 'licenses', label: `Software Licenses (${filteredLicenses.length})`, icon: Key },
          { id: 'tickets', label: `Support Tickets (${filteredTickets.length})`, icon: LifeBuoy },
          { id: 'assignments', label: `Device Assignments (${filteredAssignments.length})`, icon: ArrowRightLeft },
          ...(isAdmin ? [{ id: 'policy', label: 'Governance & SLA Policy', icon: Settings }] : []),
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-4 py-2.5 rounded-t-xl text-sm font-semibold flex items-center gap-2 transition-all border-b-2 whitespace-nowrap ${
                isActive
                  ? 'border-teal-600 text-teal-600 dark:text-teal-400 bg-teal-50/50 dark:bg-teal-950/20'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Search Bar for data lists */}
      {activeTab !== 'overview' && activeTab !== 'policy' && (
        <div className="flex items-center gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by asset code, name, serial number, software name, or ticket code..."
            className="w-full bg-transparent text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
          />
        </div>
      )}

      {/* TAB CONTENT: OVERVIEW */}
      {activeTab === 'overview' && metrics && (
        <div className="space-y-6">
          {/* KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total IT Assets</span>
                <Laptop className="w-5 h-5 text-teal-600 dark:text-teal-400" />
              </div>
              <div className="text-3xl font-bold font-mono text-slate-900 dark:text-white mt-2 tabular-nums">
                {metrics.totalItAssets}
              </div>
              <div className="text-xs text-slate-500 mt-1 flex items-center gap-2">
                <span className="text-emerald-600 font-medium">{metrics.assignedDevicesCount} assigned</span>
                <span>·</span>
                <span className="text-teal-600 font-medium">{metrics.availableDevicesCount} available</span>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Open Support Tickets</span>
                <LifeBuoy className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              </div>
              <div className="text-3xl font-bold font-mono text-slate-900 dark:text-white mt-2 tabular-nums">
                {metrics.openTicketsCount}
              </div>
              <div className="text-xs text-rose-600 mt-1 font-medium">
                {metrics.overdueTicketsCount} overdue beyond SLA
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Warranty Alerts</span>
                <Shield className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              </div>
              <div className="text-3xl font-bold font-mono text-slate-900 dark:text-white mt-2 tabular-nums">
                {metrics.upcomingWarrantyExpiriesCount + metrics.expiredWarrantyCount}
              </div>
              <div className="text-xs text-slate-500 mt-1 flex items-center gap-2">
                <span className="text-amber-600 font-medium">{metrics.upcomingWarrantyExpiriesCount} expiring soon</span>
                <span>·</span>
                <span className="text-rose-600 font-medium">{metrics.expiredWarrantyCount} expired</span>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">License Expiries</span>
                <Key className="w-5 h-5 text-purple-600 dark:text-purple-400" />
              </div>
              <div className="text-3xl font-bold font-mono text-slate-900 dark:text-white mt-2 tabular-nums">
                {metrics.upcomingLicenseRenewalsCount + metrics.expiredLicensesReviewCount}
              </div>
              <div className="text-xs text-slate-500 mt-1 flex items-center gap-2">
                <span className="text-purple-600 font-medium">{metrics.upcomingLicenseRenewalsCount} renewals</span>
                <span>·</span>
                <span className="text-rose-600 font-medium">{metrics.expiredLicensesReviewCount} expired</span>
              </div>
            </div>
          </div>

          {/* Quick Runner Panel */}
          {isItAuthorized && (
            <div className="bg-gradient-to-r from-teal-900 to-slate-900 text-white p-6 rounded-2xl shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <Shield className="w-5 h-5 text-teal-400" /> Branch IT Expiry &amp; Reminder Scanner
                </h2>
                <p className="text-xs text-slate-300 mt-1 max-w-2xl">
                  Run duplicate-safe reminder checks against configured branch reminder intervals (60, 30, 14, 7 days) for equipment warranties and software licenses. Generates deduplicated in-app notifications instantly.
                </p>
              </div>
              <button
                onClick={handleRunExpiryReminders}
                disabled={loadingAction}
                className="px-5 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-sm flex items-center gap-2 shadow transition-all shrink-0"
              >
                <RefreshCw className={`w-4 h-4 ${loadingAction ? 'animate-spin' : ''}`} />
                Run Expiry Reminder Scan
              </button>
            </div>
          )}

          {/* Breakdown grids */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">IT Assets by Category</h3>
              <div className="space-y-3">
                {metrics.byCategory.map((cat: { category: string; count: number }) => (
                  <div key={cat.category} className="flex items-center justify-between text-sm">
                    <span className="text-slate-600 dark:text-slate-300 font-medium">{cat.category}</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 tabular-nums">
                      {String(cat.count)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">Support Tickets by Status</h3>
              <div className="space-y-3">
                {(Object.entries(metrics.byTicketStatus) as [string, number][]).map(([status, count]) => (
                  <div key={status} className="flex items-center justify-between text-sm">
                    <span className="text-slate-600 dark:text-slate-300 font-medium">{status}</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 tabular-nums">
                      {String(count)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: ASSETS */}
      {activeTab === 'assets' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between">
            <span>IT Equipment Register ({filteredAssets.length})</span>
            <span className="text-xs font-normal text-slate-500">Zero patient PII · Branch isolated</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="p-4">Code / Name</th>
                  <th className="p-4">Category</th>
                  <th className="p-4">Manufacturer &amp; Model</th>
                  <th className="p-4">Branch &amp; Location</th>
                  <th className="p-4">Warranty Expiry</th>
                  <th className="p-4">Condition</th>
                  <th className="p-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filteredAssets.map((asset) => (
                  <tr key={asset.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="p-4">
                      <div className="font-mono font-bold text-slate-900 dark:text-white">{asset.assetCode}</div>
                      <div className="text-xs text-slate-500">{asset.name}</div>
                    </td>
                    <td className="p-4">
                      <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                        {asset.itDeviceCategory || asset.category}
                      </span>
                    </td>
                    <td className="p-4 text-slate-700 dark:text-slate-300">
                      {asset.manufacturer} {asset.model}
                      {asset.serialNumber && <div className="text-xs font-mono text-slate-400">SN: {asset.serialNumber}</div>}
                    </td>
                    <td className="p-4 text-slate-600 dark:text-slate-400">
                      <div>{asset.branchId}</div>
                      <div className="text-xs text-slate-400">{asset.installationLocation || asset.department}</div>
                    </td>
                    <td className="p-4 font-mono text-xs text-slate-700 dark:text-slate-300">
                      {asset.warrantyEndDate}
                    </td>
                    <td className="p-4">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                        asset.assetCondition === 'Excellent' || asset.assetCondition === 'Good'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                      }`}>
                        {asset.assetCondition || 'Good'}
                      </span>
                    </td>
                    <td className="p-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        asset.operationalStatus === 'Active'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                      }`}>
                        {asset.operationalStatus}
                      </span>
                    </td>
                  </tr>
                ))}
                {filteredAssets.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">
                      No IT equipment assets found matching filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB CONTENT: LICENSES */}
      {activeTab === 'licenses' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between">
            <span>Software &amp; License Vault ({filteredLicenses.length})</span>
            <span className="text-xs font-normal text-slate-500">Keys masked · SHA-256 fingerprint verified</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="p-4">Code / Software</th>
                  <th className="p-4">Vendor &amp; Type</th>
                  <th className="p-4">Masked Key</th>
                  <th className="p-4">Seats</th>
                  <th className="p-4">Expiry</th>
                  <th className="p-4">Renewal Status</th>
                  <th className="p-4">Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filteredLicenses.map((lic: SoftwareLicenseRecord) => (
                  <tr key={lic.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="p-4">
                      <div className="font-mono font-bold text-slate-900 dark:text-white">{lic.licenseCode}</div>
                      <div className="text-xs text-slate-500">{lic.softwareName}</div>
                    </td>
                    <td className="p-4 text-slate-700 dark:text-slate-300">
                      <div>{lic.vendorName}</div>
                      <div className="text-xs font-medium text-teal-600 dark:text-teal-400">{lic.licenseType}</div>
                    </td>
                    <td className="p-4 font-mono text-xs text-slate-800 dark:text-slate-200">
                      {lic.maskedLicenseKey}
                    </td>
                    <td className="p-4 font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                      {lic.assignedAssetIds.length} / {lic.permittedSeats}
                    </td>
                    <td className="p-4 font-mono text-xs text-slate-700 dark:text-slate-300">
                      {lic.expiryDate}
                    </td>
                    <td className="p-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        lic.renewalStatus === 'Active' || lic.renewalStatus === 'Renewed'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                      }`}>
                        {lic.renewalStatus}
                      </span>
                    </td>
                    <td className="p-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                        lic.verificationStatus === 'Verified'
                          ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300'
                          : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                      }`}>
                        {lic.verificationStatus}
                      </span>
                    </td>
                  </tr>
                ))}
                {filteredLicenses.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">
                      No software licenses found matching filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB CONTENT: TICKETS */}
      {activeTab === 'tickets' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between">
            <span>IT Support Requests ({filteredTickets.length})</span>
            <span className="text-xs font-normal text-slate-500">Internal notes restricted to IT staff</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="p-4">Ticket Code / Subject</th>
                  <th className="p-4">Category</th>
                  <th className="p-4">Priority</th>
                  <th className="p-4">Requester</th>
                  <th className="p-4">SLA Due At</th>
                  <th className="p-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filteredTickets.map((tkt: ItSupportTicketRecord) => (
                  <tr key={tkt.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="p-4">
                      <div className="font-mono font-bold text-slate-900 dark:text-white">{tkt.ticketCode}</div>
                      <div className="text-xs text-slate-600 dark:text-slate-300 font-medium">{tkt.subject}</div>
                    </td>
                    <td className="p-4">
                      <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300">
                        {tkt.category}
                      </span>
                    </td>
                    <td className="p-4">
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        tkt.priority === 'Critical' || tkt.priority === 'High'
                          ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}>
                        {tkt.priority}
                      </span>
                    </td>
                    <td className="p-4 text-slate-700 dark:text-slate-300 text-xs">
                      <div>{tkt.requesterName}</div>
                      <div className="text-slate-400">{tkt.department}</div>
                    </td>
                    <td className="p-4 font-mono text-xs text-slate-700 dark:text-slate-300">
                      {new Date(tkt.slaDueAt).toLocaleString()}
                    </td>
                    <td className="p-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        tkt.status === 'Resolved' || tkt.status === 'Closed'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300'
                      }`}>
                        {tkt.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {filteredTickets.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">
                      No IT support tickets found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB CONTENT: ASSIGNMENTS */}
      {activeTab === 'assignments' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between">
            <span>Device Assignments &amp; Custody ({filteredAssignments.length})</span>
            <span className="text-xs font-normal text-slate-500">Branch-isolated custody tracking</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="p-4">Assignment Code</th>
                  <th className="p-4">Device Asset</th>
                  <th className="p-4">Assigned Staff Member</th>
                  <th className="p-4">Assigned Date</th>
                  <th className="p-4">Condition at Issue</th>
                  <th className="p-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filteredAssignments.map((asn: ItDeviceAssignmentRecord) => (
                  <tr key={asn.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="p-4 font-mono font-bold text-slate-900 dark:text-white">
                      {asn.assignmentCode}
                    </td>
                    <td className="p-4">
                      <div className="font-mono font-semibold text-slate-800 dark:text-slate-200">{asn.assetCode}</div>
                      <div className="text-xs text-slate-500">{asn.assetName}</div>
                    </td>
                    <td className="p-4 text-slate-700 dark:text-slate-300 font-medium">
                      {asn.assignedToName}
                      <div className="text-xs text-slate-400">{asn.department}</div>
                    </td>
                    <td className="p-4 font-mono text-xs text-slate-700 dark:text-slate-300">
                      {asn.assignedDate}
                    </td>
                    <td className="p-4">
                      <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {asn.conditionAtIssue}
                      </span>
                    </td>
                    <td className="p-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        asn.status === 'Active'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}>
                        {asn.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {filteredAssignments.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">
                      No device assignments found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB CONTENT: POLICY */}
      {activeTab === 'policy' && isAdmin && (
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Settings className="w-5 h-5 text-teal-600" /> Branch IT Governance &amp; SLA Policy
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Configure expiry reminder intervals (days) and default support ticket SLA hours for each branch.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {branches.map((b) => {
              const pol = itGovernancePolicies.find((p: ItGovernancePolicyConfig) => p.branchId === b.id) || {
                branchId: b.id,
                reminderIntervalsDays: [60, 30, 14, 7],
                defaultTicketSlaHours: 24,
              };
              return (
                <div key={b.id} className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 space-y-3">
                  <h4 className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-teal-600" /> {b.name}
                  </h4>
                  <div className="text-xs text-slate-500">
                    Reminder Intervals: <span className="font-mono font-bold text-slate-700 dark:text-slate-300">{pol.reminderIntervalsDays.join(', ')} days</span>
                  </div>
                  <div className="text-xs text-slate-500">
                    Default Ticket SLA: <span className="font-mono font-bold text-slate-700 dark:text-slate-300">{pol.defaultTicketSlaHours} hours</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL: REGISTER IT ASSET */}
      {isRegisterAssetModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full p-6 border border-slate-200 dark:border-slate-800 shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <Laptop className="w-5 h-5 text-teal-600" /> Register IT Equipment Asset
            </h3>
            <form onSubmit={handleRegisterAssetSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Asset Name</label>
                  <input
                    type="text"
                    required
                    value={assetName}
                    onChange={(e) => setAssetName(e.target.value)}
                    placeholder="e.g. Reception Terminal PC-02"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">IT Device Category</label>
                  <select
                    value={assetCat}
                    onChange={(e) => setAssetCat(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    {IT_DEVICE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Manufacturer</label>
                  <input
                    type="text"
                    required
                    value={assetManufacturer}
                    onChange={(e) => setAssetManufacturer(e.target.value)}
                    placeholder="e.g. Dell / HP / Lenovo"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Model</label>
                  <input
                    type="text"
                    required
                    value={assetModel}
                    onChange={(e) => setAssetModel(e.target.value)}
                    placeholder="e.g. OptiPlex 7010"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Serial Number (Optional)</label>
                  <input
                    type="text"
                    value={assetSerial}
                    onChange={(e) => setAssetSerial(e.target.value)}
                    placeholder="e.g. SN-DL-9912"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Branch</label>
                  <select
                    value={assetBranch}
                    onChange={(e) => setAssetBranch(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Department</label>
                  <input
                    type="text"
                    required
                    value={assetDept}
                    onChange={(e) => setAssetDept(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Installation Location</label>
                  <input
                    type="text"
                    value={assetLocation}
                    onChange={(e) => setAssetLocation(e.target.value)}
                    placeholder="e.g. Reception Desk Bay 2"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Warranty Start Date</label>
                  <input
                    type="date"
                    required
                    value={assetWarrantyStart}
                    onChange={(e) => setAssetWarrantyStart(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Warranty End Date</label>
                  <input
                    type="date"
                    required
                    value={assetWarrantyEnd}
                    onChange={(e) => setAssetWarrantyEnd(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Purchase Cost (INR)</label>
                  <input
                    type="number"
                    required
                    value={assetCost}
                    onChange={(e) => setAssetCost(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Condition</label>
                  <select
                    value={assetCondition}
                    onChange={(e) => setAssetCondition(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    {IT_ASSET_CONDITIONS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Notes (Zero Patient PII)</label>
                <textarea
                  value={assetNotes}
                  onChange={(e) => setAssetNotes(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>

              <div className="pt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsRegisterAssetModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loadingAction}
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold shadow"
                >
                  {loadingAction ? 'Registering...' : 'Register Asset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: REGISTER SOFTWARE LICENSE */}
      {isRegisterLicenseModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full p-6 border border-slate-200 dark:border-slate-800 shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <Key className="w-5 h-5 text-indigo-600" /> Add Software License
            </h3>
            <form onSubmit={handleRegisterLicenseSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Software Name</label>
                  <input
                    type="text"
                    required
                    value={licSoftware}
                    onChange={(e) => setLicSoftware(e.target.value)}
                    placeholder="e.g. Antivirus Enterprise"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Vendor Name</label>
                  <input
                    type="text"
                    required
                    value={licVendor}
                    onChange={(e) => setLicVendor(e.target.value)}
                    placeholder="e.g. CyberGuard India"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">License Type</label>
                  <select
                    value={licType}
                    onChange={(e) => setLicType(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    {SOFTWARE_LICENSE_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Raw License Key / Serial (Will be Masked)</label>
                  <input
                    type="text"
                    required
                    value={licRawKey}
                    onChange={(e) => setLicRawKey(e.target.value)}
                    placeholder="e.g. ABC12-XYZ98-DEF45-9F4A"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Permitted Seats / Devices</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={licSeats}
                    onChange={(e) => setLicSeats(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Branch</label>
                  <select
                    value={licBranch}
                    onChange={(e) => setLicBranch(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Start Date</label>
                  <input
                    type="date"
                    required
                    value={licStartDate}
                    onChange={(e) => setLicStartDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Expiry Date</label>
                  <input
                    type="date"
                    required
                    value={licExpiryDate}
                    onChange={(e) => setLicExpiryDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Renewal Cost (INR)</label>
                  <input
                    type="number"
                    required
                    value={licCost}
                    onChange={(e) => setLicCost(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Vault Storage Reference</label>
                  <input
                    type="text"
                    value={licVaultRef}
                    onChange={(e) => setLicVaultRef(e.target.value)}
                    placeholder="e.g. clinic-vault://it/licenses/2026"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="pt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsRegisterLicenseModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loadingAction}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow"
                >
                  {loadingAction ? 'Adding...' : 'Save Software License'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SUBMIT SUPPORT TICKET */}
      {isSubmitTicketModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full p-6 border border-slate-200 dark:border-slate-800 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <LifeBuoy className="w-5 h-5 text-emerald-600" /> Submit IT Support Request
            </h3>
            <form onSubmit={handleSubmitTicketSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Issue Category</label>
                  <select
                    value={tktCategory}
                    onChange={(e) => setTktCategory(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    {IT_SUPPORT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Priority</label>
                  <select
                    value={tktPriority}
                    onChange={(e) => setTktPriority(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    {IT_SUPPORT_PRIORITIES.map((pri) => (
                      <option key={pri} value={pri}>{pri}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Subject</label>
                <input
                  type="text"
                  required
                  value={tktSubject}
                  onChange={(e) => setTktSubject(e.target.value)}
                  placeholder="e.g. Printer tray 2 paper jam error"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Detailed Description</label>
                <textarea
                  required
                  rows={3}
                  value={tktDescription}
                  onChange={(e) => setTktDescription(e.target.value)}
                  placeholder="Describe the issue in detail (minimum 10 characters)..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Link IT Asset (Optional)</label>
                <select
                  value={tktLinkedAssetId}
                  onChange={(e) => setTktLinkedAssetId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  <option value="">-- None / General Facility --</option>
                  {filteredAssets.map((a) => (
                    <option key={a.id} value={a.id}>{a.assetCode} - {a.name}</option>
                  ))}
                </select>
              </div>

              <div className="pt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsSubmitTicketModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loadingAction}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow"
                >
                  {loadingAction ? 'Submitting...' : 'Submit Support Ticket'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ASSIGN DEVICE */}
      {isAssignDeviceModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full p-6 border border-slate-200 dark:border-slate-800 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <ArrowRightLeft className="w-5 h-5 text-teal-600" /> Assign IT Device to Staff
            </h3>
            <form onSubmit={handleAssignDeviceSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Select Available IT Asset</label>
                <select
                  required
                  value={asnAssetId}
                  onChange={(e) => setAsnAssetId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  <option value="">-- Choose Active IT Device --</option>
                  {clinicAssets
                    .filter((a) => (a.isItAsset || a.category === 'IT & Computing') && a.operationalStatus === 'Active' && !a.activeAssignmentId)
                    .map((a) => (
                      <option key={a.id} value={a.id}>{a.assetCode} - {a.name} ({a.branchId})</option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Select Active Staff Member</label>
                <select
                  required
                  value={asnStaffId}
                  onChange={(e) => setAsnStaffId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  <option value="">-- Choose Staff Member --</option>
                  {staff
                    .filter((s) => s.employmentStatus === 'Active')
                    .map((s) => (
                      <option key={s.id} value={s.id}>{s.name} ({s.role} - {s.department})</option>
                    ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Assignment Date</label>
                  <input
                    type="date"
                    required
                    value={asnDate}
                    onChange={(e) => setAsnDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Condition at Issue</label>
                  <select
                    value={asnCondition}
                    onChange={(e) => setAsnCondition(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    {IT_ASSET_CONDITIONS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Assignment Notes (Optional)</label>
                <textarea
                  rows={2}
                  value={asnNotes}
                  onChange={(e) => setAsnNotes(e.target.value)}
                  placeholder="Accessories included, charger serial, dock model..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>

              <div className="pt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAssignDeviceModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loadingAction}
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold shadow"
                >
                  {loadingAction ? 'Assigning...' : 'Confirm Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
