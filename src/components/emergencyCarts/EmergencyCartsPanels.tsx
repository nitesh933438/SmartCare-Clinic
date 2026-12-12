import React, { useState, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  EmergencyCartRecord,
  EmergencyCartInspectionRecord,
  EmergencyReplenishmentRequestRecord,
  EmergencyCartSealEventRecord,
  EmergencyCartType,
  EmergencyCartItemType,
  StaffRole,
  StaffMember,
} from '../../types/clinic';
import {
  EmergencyActorContext,
  EMERGENCY_DISCLOSURES,
  canActorViewCarts,
  canActorManageCarts,
  canActorInspectCarts,
  canActorApproveInspections,
  canActorManageReplenishments,
  canActorSealCarts,
  exportEmergencyComplianceCsv,
} from '../../lib/emergencyCarts';

function useEmergencyActor(): EmergencyActorContext | null {
  const { currentUser, isPatientSession } = useAuth();
  const { staff } = useData();
  return useMemo(() => {
    if (!currentUser || isPatientSession) return null;
    const matched = staff.find(
      (s) => s.email && currentUser.email && s.email.toLowerCase() === currentUser.email.toLowerCase()
    );
    return {
      uid: currentUser.uid || '',
      name: currentUser.name,
      role: currentUser.role,
      status: currentUser.status,
      branchId: currentUser.branchId,
      branchIds: currentUser.branchIds,
      department: matched?.department,
      pharmacistAuthorized: Boolean(currentUser.pharmacistAuthorized || matched?.role === 'Pharmacist'),
      emergencyAuthorized: Boolean(currentUser.emergencyAuthorized || matched?.emergencyAuthorized || currentUser.role === 'Doctor'),
      safetyOfficerAuthorized: Boolean(currentUser.safetyOfficerAuthorized || matched?.safetyOfficerAuthorized),
      adminAuthorized: Boolean(currentUser.role === 'Admin'),
    };
  }, [currentUser, isPatientSession, staff]);
}

function cartStatusBadgeClass(status: EmergencyCartRecord['status']): string {
  switch (status) {
    case 'Sealed':
    case 'Active':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
    case 'Under Inspection':
      return 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800';
    case 'Replenishment Required':
      return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
    case 'Out of Service':
      return 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800';
    case 'Retired':
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

export const EmergencyCartsRegistryPanel: React.FC = () => {
  const { t } = useLanguage();
  const actor = useEmergencyActor();
  const {
    emergencyCarts,
    emergencyCartInspections,
    emergencyReplenishments,
    emergencySealEvents,
    emergencyAudits,
    registerEmergencyCartAction,
    recordCartInspectionAction,
    approveCartInspectionAction,
    requestReplenishmentAction,
    approveReplenishmentAction,
    fulfillReplenishmentAction,
    sealCartAction,
    breakCartSealAction,
    activeBranchId,
    staff,
  } = useData();

  const [activeTab, setActiveTab] = useState<'dashboard' | 'registry' | 'inspections' | 'replenishments' | 'seals'>('dashboard');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedBranchFilter, setSelectedBranchFilter] = useState('ALL');

  // Modals state
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [newCartName, setNewCartName] = useState('');
  const [newCartType, setNewCartType] = useState<EmergencyCartType>('Adult Emergency');
  const [newCartBranch, setNewCartBranch] = useState('branch-main');
  const [newCartDept, setNewCartDept] = useState('Emergency');
  const [newCartLocation, setNewCartLocation] = useState('');
  const [newCartStaffUid, setNewCartStaffUid] = useState('');
  const [newCartStaffName, setNewCartStaffName] = useState('');
  const [newCartNotes, setNewCartNotes] = useState('');

  // Inspection modal
  const [showInspectionModal, setShowInspectionModal] = useState(false);
  const [inspectingCartId, setInspectingCartId] = useState('');
  const [inspectionType, setInspectionType] = useState<'Scheduled' | 'Ad-Hoc' | 'Post-Seal-Break' | 'Pre-Shift'>('Scheduled');
  const [itemQuantities, setItemQuantities] = useState<Array<{
    itemId: string;
    itemName: string;
    itemType: EmergencyCartItemType;
    required: number;
    available: number;
    batch?: string;
    expiry?: string;
    condition: 'Good' | 'Expired' | 'Damaged' | 'Missing' | 'Recalled' | 'Near Expiry';
  }>>([
    { itemId: 'tpl_01', itemName: 'Epinephrine Injection 1mg/1ml', itemType: 'Medicine', required: 10, available: 10, condition: 'Good' },
    { itemId: 'tpl_02', itemName: 'Atropine Sulfate Injection 1mg/ml', itemType: 'Medicine', required: 5, available: 5, condition: 'Good' },
    { itemId: 'tpl_03', itemName: 'Disposable Ambu Bag (Adult with Mask)', itemType: 'Airway & Ventilation', required: 1, available: 1, condition: 'Good' },
    { itemId: 'tpl_04', itemName: 'Biphasic Defibrillator Pads (Adult)', itemType: 'Medical Equipment', required: 2, available: 2, condition: 'Good' },
  ]);

  // Replenishment modal
  const [showReplenishModal, setShowReplenishModal] = useState(false);
  const [repCartId, setRepCartId] = useState('');
  const [repDescription, setRepDescription] = useState('');
  const [repQty, setRepQty] = useState(1);
  const [repUrgency, setRepUrgency] = useState<'Emergency Immediate' | 'Urgent' | 'Routine'>('Emergency Immediate');

  // Seal modal
  const [showSealModal, setShowSealModal] = useState(false);
  const [sealCartId, setSealCartId] = useState('');
  const [sealIdentifier, setSealIdentifier] = useState('');

  // Break Seal modal
  const [showBreakModal, setShowBreakModal] = useState(false);
  const [breakCartId, setBreakCartId] = useState('');
  const [breakReason, setBreakReason] = useState('');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!canActorViewCarts(actor)) {
    return (
      <div className="p-8 text-center bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <h3 className="text-lg font-semibold text-red-600 dark:text-red-400">Access Restricted</h3>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
          Emergency Crash Cart & Readiness Management is restricted for your role.
        </p>
      </div>
    );
  }

  const filteredCarts = useMemo(() => {
    return emergencyCarts.filter((c) => {
      if (selectedBranchFilter !== 'ALL' && c.branchId !== selectedBranchFilter) return false;
      if (searchTerm && !c.cartCode.toLowerCase().includes(searchTerm.toLowerCase()) && !c.cartName.toLowerCase().includes(searchTerm.toLowerCase()) && !c.department.toLowerCase().includes(searchTerm.toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [emergencyCarts, selectedBranchFilter, searchTerm]);

  const dashboardMetrics = useMemo(() => {
    const total = emergencyCarts.length;
    const sealed = emergencyCarts.filter((c) => c.status === 'Sealed').length;
    const active = emergencyCarts.filter((c) => c.status === 'Active').length;
    const replenishmentNeeded = emergencyCarts.filter((c) => c.status === 'Replenishment Required' || c.status === 'Out of Service').length;
    const pendingInspections = emergencyCarts.filter((c) => {
      if (!c.nextInspectionDueDate) return false;
      return new Date(c.nextInspectionDueDate).getTime() <= Date.now();
    }).length;
    const recentSealsBroken = emergencySealEvents.filter((s) => s.eventType === 'Seal Broken').length;
    const pendingReplenishments = emergencyReplenishments.filter((r) => r.status === 'Requested' || r.status === 'Approved').length;

    return { total, sealed, active, replenishmentNeeded, pendingInspections, recentSealsBroken, pendingReplenishments };
  }, [emergencyCarts, emergencySealEvents, emergencyReplenishments]);

  const handleRegisterCart = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await registerEmergencyCartAction({
        cartName: newCartName,
        cartType: newCartType,
        branchId: newCartBranch,
        department: newCartDept,
        physicalLocation: newCartLocation,
        assignedStaffUid: newCartStaffUid || (staff[0]?.id ?? 'staff-01'),
        assignedStaffName: newCartStaffName || (staff[0]?.name ?? 'Assigned Staff'),
        notes: newCartNotes,
      });
      setSuccessMsg('Emergency crash cart registered successfully.');
      setShowRegisterModal(false);
      setNewCartName('');
      setNewCartLocation('');
      setNewCartNotes('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to register crash cart.');
    }
  };

  const handleRecordInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await recordCartInspectionAction({
        cartId: inspectingCartId,
        inspectionType,
        items: itemQuantities.map((i) => ({
          itemId: i.itemId,
          itemName: i.itemName,
          itemType: i.itemType,
          requiredQuantity: i.required,
          availableQuantity: i.available,
          batchNumber: i.batch,
          expiryDate: i.expiry,
          condition: i.condition,
        })),
      });
      setSuccessMsg('Crash cart inspection recorded successfully.');
      setShowInspectionModal(false);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to record inspection.');
    }
  };

  const handleRequestReplenishment = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await requestReplenishmentAction({
        cartId: repCartId,
        itemDescription: repDescription,
        requestedQuantity: repQty,
        urgency: repUrgency,
      });
      setSuccessMsg('Emergency replenishment request submitted.');
      setShowReplenishModal(false);
      setRepDescription('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to request replenishment.');
    }
  };

  const handleSealCart = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await sealCartAction(sealCartId, sealIdentifier);
      setSuccessMsg('Crash cart sealed securely.');
      setShowSealModal(false);
      setSealIdentifier('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to seal crash cart.');
    }
  };

  const handleBreakSeal = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await breakCartSealAction(breakCartId, breakReason);
      setSuccessMsg('Crash cart seal broken. Fresh inspection required.');
      setShowBreakModal(false);
      setBreakReason('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to break cart seal.');
    }
  };

  const handleExportCsv = () => {
    const csv = exportEmergencyComplianceCsv(emergencyCarts, emergencyCartInspections, emergencyReplenishments);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `emergency_cart_readiness_report_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header & Disclosures */}
      <div className="bg-gradient-to-r from-red-600 via-rose-600 to-orange-600 text-white p-6 rounded-2xl shadow-lg">
        <h1 className="text-2xl font-bold">{t('emergencyCarts.title')}</h1>
        <p className="text-red-100 mt-1 text-sm">{t('emergencyCarts.subtitle')}</p>
        <div className="mt-4 flex flex-wrap gap-3 items-center">
          {canActorManageCarts(actor) && (
            <button
              onClick={() => setShowRegisterModal(true)}
              className="px-4 py-2 bg-white text-red-700 font-semibold rounded-xl hover:bg-red-50 transition shadow"
            >
              + {t('emergencyCarts.registerCartBtn')}
            </button>
          )}
          <button
            onClick={handleExportCsv}
            className="px-4 py-2 bg-red-700/80 hover:bg-red-700 text-white font-medium rounded-xl border border-red-500/50 transition shadow text-sm flex items-center gap-2"
          >
            📥 {t('emergencyCarts.exportCsvBtn')}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm flex justify-between items-center">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="font-bold">×</button>
        </div>
      )}
      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl text-sm flex justify-between items-center">
          <span>{successMsg}</span>
          <button onClick={() => setSuccessMsg(null)} className="font-bold">×</button>
        </div>
      )}

      {/* Disclosures banner */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs bg-slate-50 dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
        <div>• {EMERGENCY_DISCLOSURES.manualInventoryLinkageNotice}</div>
        <div>• {EMERGENCY_DISCLOSURES.humanApprovalNotice}</div>
        <div>• {EMERGENCY_DISCLOSURES.noInventedProtocolsNotice}</div>
        <div>• {EMERGENCY_DISCLOSURES.zeroPiiCsvNotice}</div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 gap-6">
        {(['dashboard', 'registry', 'inspections', 'replenishments', 'seals'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`pb-3 font-medium text-sm border-b-2 transition capitalize ${
              activeTab === tab
                ? 'border-red-600 text-red-600 dark:text-red-400'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'
            }`}
          >
            {tab === 'dashboard' && t('emergencyCarts.dashboardTab')}
            {tab === 'registry' && t('emergencyCarts.registryTab')}
            {tab === 'inspections' && t('emergencyCarts.inspectionsTab')}
            {tab === 'replenishments' && t('emergencyCarts.replenishmentsTab')}
            {tab === 'seals' && t('emergencyCarts.sealHistoryTab')}
          </button>
        ))}
      </div>

      {/* TAB 1: DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-slate-500 text-xs font-semibold uppercase tracking-wider">Total Crash Carts</div>
              <div className="text-3xl font-extrabold text-slate-900 dark:text-white mt-2">{dashboardMetrics.total}</div>
              <div className="text-xs text-slate-500 mt-1">Active across branches</div>
            </div>
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-slate-500 text-xs font-semibold uppercase tracking-wider">Ready & Sealed</div>
              <div className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-2">{dashboardMetrics.sealed + dashboardMetrics.active}</div>
              <div className="text-xs text-slate-500 mt-1">{dashboardMetrics.sealed} securely sealed</div>
            </div>
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-slate-500 text-xs font-semibold uppercase tracking-wider">Replenishment Needed</div>
              <div className="text-3xl font-extrabold text-amber-600 dark:text-amber-400 mt-2">{dashboardMetrics.replenishmentNeeded}</div>
              <div className="text-xs text-slate-500 mt-1">{dashboardMetrics.pendingReplenishments} requests pending</div>
            </div>
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-slate-500 text-xs font-semibold uppercase tracking-wider">Seal Breaches Logged</div>
              <div className="text-3xl font-extrabold text-red-600 dark:text-red-400 mt-2">{dashboardMetrics.recentSealsBroken}</div>
              <div className="text-xs text-slate-500 mt-1">Requires fresh inspection</div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">Branch & Department Readiness Summary</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="pb-3 font-semibold">Cart Code</th>
                    <th className="pb-3 font-semibold">Cart Name</th>
                    <th className="pb-3 font-semibold">Department</th>
                    <th className="pb-3 font-semibold">Location</th>
                    <th className="pb-3 font-semibold">Status</th>
                    <th className="pb-3 font-semibold">Seal Identifier</th>
                    <th className="pb-3 font-semibold">Next Inspection Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {emergencyCarts.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50">
                      <td className="py-3 font-mono font-semibold text-red-600 dark:text-red-400">{c.cartCode}</td>
                      <td className="py-3 font-medium text-slate-900 dark:text-white">{c.cartName}</td>
                      <td className="py-3 text-slate-600 dark:text-slate-300">{c.department}</td>
                      <td className="py-3 text-slate-500">{c.physicalLocation}</td>
                      <td className="py-3">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${cartStatusBadgeClass(c.status)}`}>
                          {c.status}
                        </span>
                      </td>
                      <td className="py-3 font-mono text-xs">{c.sealNumber || 'Unsealed'}</td>
                      <td className="py-3 text-slate-600 dark:text-slate-300">{c.nextInspectionDueDate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: REGISTRY */}
      {activeTab === 'registry' && (
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row justify-between gap-4">
            <input
              type="text"
              placeholder="Search by cart code, name, department..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="px-4 py-2 border border-slate-300 dark:border-slate-700 rounded-xl bg-transparent text-sm w-full sm:w-80"
            />
            <select
              value={selectedBranchFilter}
              onChange={(e) => setSelectedBranchFilter(e.target.value)}
              className="px-4 py-2 border border-slate-300 dark:border-slate-700 rounded-xl bg-transparent text-sm"
            >
              <option value="ALL">All Branches</option>
              <option value="branch-main">Main Branch</option>
              <option value="branch-west">West Branch</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="pb-3 font-semibold">Cart Code</th>
                  <th className="pb-3 font-semibold">Name & Type</th>
                  <th className="pb-3 font-semibold">Department / Location</th>
                  <th className="pb-3 font-semibold">Assigned Staff</th>
                  <th className="pb-3 font-semibold">Status</th>
                  <th className="pb-3 font-semibold">Seal Status</th>
                  <th className="pb-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredCarts.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50">
                    <td className="py-3 font-mono font-bold text-red-600 dark:text-red-400">{c.cartCode}</td>
                    <td className="py-3">
                      <div className="font-medium text-slate-900 dark:text-white">{c.cartName}</div>
                      <div className="text-xs text-slate-500">{c.cartType}</div>
                    </td>
                    <td className="py-3">
                      <div className="text-slate-800 dark:text-slate-200">{c.department}</div>
                      <div className="text-xs text-slate-500">{c.physicalLocation}</div>
                    </td>
                    <td className="py-3 text-slate-600 dark:text-slate-300">{c.assignedStaffName}</td>
                    <td className="py-3">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${cartStatusBadgeClass(c.status)}`}>
                        {c.status}
                      </span>
                    </td>
                    <td className="py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {c.sealNumber ? `🔒 ${c.sealNumber}` : <span className="text-amber-600">🔓 Unsealed</span>}
                    </td>
                    <td className="py-3 text-right space-x-2">
                      {canActorInspectCarts(actor) && (
                        <button
                          onClick={() => {
                            setInspectingCartId(c.id);
                            setShowInspectionModal(true);
                          }}
                          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-medium"
                        >
                          Inspect
                        </button>
                      )}
                      {canActorManageCarts(actor) && c.status !== 'Sealed' && (
                        <button
                          onClick={() => {
                            setSealCartId(c.id);
                            setSealIdentifier(`SEAL-2026-${Math.floor(1000 + Math.random() * 9000)}`);
                            setShowSealModal(true);
                          }}
                          className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg text-xs font-semibold"
                        >
                          Seal Cart
                        </button>
                      )}
                      {canActorInspectCarts(actor) && c.status === 'Sealed' && (
                        <button
                          onClick={() => {
                            setBreakCartId(c.id);
                            setShowBreakModal(true);
                          }}
                          className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg text-xs font-semibold"
                        >
                          Break Seal
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: INSPECTIONS */}
      {activeTab === 'inspections' && (
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">Crash Cart Inspections & Verification History</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="pb-3 font-semibold">Inspection Code</th>
                  <th className="pb-3 font-semibold">Cart Code</th>
                  <th className="pb-3 font-semibold">Inspector</th>
                  <th className="pb-3 font-semibold">Date</th>
                  <th className="pb-3 font-semibold">Result</th>
                  <th className="pb-3 font-semibold">Shortages / Damaged</th>
                  <th className="pb-3 font-semibold">Status</th>
                  <th className="pb-3 font-semibold text-right">Approval</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {emergencyCartInspections.map((i) => (
                  <tr key={i.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50">
                    <td className="py-3 font-mono font-semibold text-red-600 dark:text-red-400">{i.inspectionCode}</td>
                    <td className="py-3 font-mono font-medium">{i.cartCode}</td>
                    <td className="py-3 text-slate-700 dark:text-slate-300">{i.inspectorName}</td>
                    <td className="py-3 text-slate-500">{i.inspectionDate}</td>
                    <td className="py-3">
                      <span className={`px-2 py-0.5 rounded text-xs font-bold ${i.overallResult === 'Passed' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                        {i.overallResult}
                      </span>
                    </td>
                    <td className="py-3 text-slate-600 dark:text-slate-300">
                      {i.shortagesCount} shortages, {i.expiredOrDamagedCount} expired
                    </td>
                    <td className="py-3 font-medium">{i.status}</td>
                    <td className="py-3 text-right">
                      {i.status === 'Submitted' && canActorApproveInspections(actor) ? (
                        <button
                          onClick={() => approveCartInspectionAction(i.id, 'Verified and approved by authorized clinician.')}
                          className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow"
                        >
                          Approve Inspection
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">{i.verifiedByName ? `Approved by ${i.verifiedByName}` : 'Pending'}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: REPLENISHMENTS */}
      {activeTab === 'replenishments' && (
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Emergency Supply Replenishments</h3>
            {canActorInspectCarts(actor) && (
              <button
                onClick={() => setShowReplenishModal(true)}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-medium rounded-xl text-sm shadow"
              >
                + Request Replenishment
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="pb-3 font-semibold">Request Code</th>
                  <th className="pb-3 font-semibold">Cart</th>
                  <th className="pb-3 font-semibold">Item Description</th>
                  <th className="pb-3 font-semibold">Urgency</th>
                  <th className="pb-3 font-semibold">Requested By</th>
                  <th className="pb-3 font-semibold">Status</th>
                  <th className="pb-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {emergencyReplenishments.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50">
                    <td className="py-3 font-mono font-semibold text-red-600 dark:text-red-400">{r.requestCode}</td>
                    <td className="py-3 font-mono font-medium">{r.cartCode}</td>
                    <td className="py-3 text-slate-900 dark:text-white font-medium">{r.itemDescription}</td>
                    <td className="py-3">
                      <span className={`px-2 py-0.5 rounded text-xs font-bold ${r.urgency === 'Emergency Immediate' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>
                        {r.urgency}
                      </span>
                    </td>
                    <td className="py-3 text-slate-600 dark:text-slate-300">{r.requestedByName}</td>
                    <td className="py-3 font-semibold text-slate-800 dark:text-slate-200">{r.status}</td>
                    <td className="py-3 text-right space-x-2">
                      {r.status === 'Requested' && canActorManageReplenishments(actor) && (
                        <button
                          onClick={() => approveReplenishmentAction(r.id)}
                          className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold"
                        >
                          Approve
                        </button>
                      )}
                      {r.status === 'Approved' && canActorManageReplenishments(actor) && (
                        <button
                          onClick={() => fulfillReplenishmentAction(r.id)}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold"
                        >
                          Fulfill Stock
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: SEALS & AUDITS */}
      {activeTab === 'seals' && (
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">Crash Cart Seal & Compliance Audit Trail</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="pb-3 font-semibold">Timestamp</th>
                  <th className="pb-3 font-semibold">Cart Code</th>
                  <th className="pb-3 font-semibold">Event Type</th>
                  <th className="pb-3 font-semibold">Seal Identifier</th>
                  <th className="pb-3 font-semibold">Actor</th>
                  <th className="pb-3 font-semibold">Notes / Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {emergencySealEvents.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50">
                    <td className="py-3 text-slate-500 text-xs">{new Date(s.timestamp).toLocaleString()}</td>
                    <td className="py-3 font-mono font-medium">{s.cartCode}</td>
                    <td className="py-3">
                      <span className={`px-2 py-0.5 rounded text-xs font-bold ${s.eventType === 'Sealed' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                        {s.eventType}
                      </span>
                    </td>
                    <td className="py-3 font-mono text-xs">{s.sealIdentifier}</td>
                    <td className="py-3 text-slate-700 dark:text-slate-300">{s.actorName} ({s.actorRole})</td>
                    <td className="py-3 text-slate-600 dark:text-slate-400">{s.breakReason || s.notes || 'N/A'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL 1: REGISTER CART */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Register Emergency Crash Cart</h3>
            <form onSubmit={handleRegisterCart} className="space-y-4 text-sm">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Cart Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Pediatric Resuscitation Cart 2"
                  value={newCartName}
                  onChange={(e) => setNewCartName(e.target.value)}
                  className="w-full px-3 py-2 border rounded-xl bg-transparent dark:border-slate-700"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Cart Type</label>
                  <select
                    value={newCartType}
                    onChange={(e) => setNewCartType(e.target.value as EmergencyCartType)}
                    className="w-full px-3 py-2 border rounded-xl bg-transparent dark:border-slate-700"
                  >
                    <option value="Adult Emergency">Adult Emergency</option>
                    <option value="Pediatric Emergency">Pediatric Emergency</option>
                    <option value="Trauma & Cardiac">Trauma & Cardiac</option>
                    <option value="General Ward Crash Cart">General Ward Crash Cart</option>
                    <option value="Specialized Procedure Cart">Specialized Procedure Cart</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Branch</label>
                  <select
                    value={newCartBranch}
                    onChange={(e) => setNewCartBranch(e.target.value)}
                    className="w-full px-3 py-2 border rounded-xl bg-transparent dark:border-slate-700"
                  >
                    <option value="branch-main">Main Branch</option>
                    <option value="branch-west">West Branch</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Department</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Emergency, ICU"
                    value={newCartDept}
                    onChange={(e) => setNewCartDept(e.target.value)}
                    className="w-full px-3 py-2 border rounded-xl bg-transparent dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Physical Location</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Bay 2 Resuscitation Room"
                    value={newCartLocation}
                    onChange={(e) => setNewCartLocation(e.target.value)}
                    className="w-full px-3 py-2 border rounded-xl bg-transparent dark:border-slate-700"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Assigned Staff Custodian</label>
                <select
                  value={newCartStaffUid}
                  onChange={(e) => {
                    const st = staff.find((s) => s.id === e.target.value);
                    setNewCartStaffUid(e.target.value);
                    if (st) setNewCartStaffName(st.name);
                  }}
                  className="w-full px-3 py-2 border rounded-xl bg-transparent dark:border-slate-700"
                >
                  <option value="">Select staff member...</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.role})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Notes / Instructions</label>
                <textarea
                  rows={2}
                  value={newCartNotes}
                  onChange={(e) => setNewCartNotes(e.target.value)}
                  className="w-full px-3 py-2 border rounded-xl bg-transparent dark:border-slate-700"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(false)}
                  className="px-4 py-2 border rounded-xl text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl font-medium shadow"
                >
                  Register Cart
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: INSPECT CART */}
      {showInspectionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full p-6 border border-slate-200 dark:border-slate-800 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Record Crash Cart Inspection</h3>
            <form onSubmit={handleRecordInspection} className="space-y-4 text-sm">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Inspection Type</label>
                <select
                  value={inspectionType}
                  onChange={(e) => setInspectionType(e.target.value as any)}
                  className="w-full px-3 py-2 border rounded-xl bg-transparent dark:border-slate-700"
                >
                  <option value="Scheduled">Scheduled Monthly / Periodic</option>
                  <option value="Ad-Hoc">Ad-Hoc Inspection</option>
                  <option value="Post-Seal-Break">Post-Seal-Break Inspection</option>
                  <option value="Pre-Shift">Pre-Shift Readiness Check</option>
                </select>
              </div>

              <div>
                <h4 className="font-semibold text-slate-800 dark:text-slate-200 mb-2">Checklist Items & Quantities</h4>
                <div className="space-y-3">
                  {itemQuantities.map((item, idx) => (
                    <div key={item.itemId} className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                      <div className="flex justify-between font-medium">
                        <span>{item.itemName}</span>
                        <span className="text-xs text-slate-500">Req: {item.required}</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        <div>
                          <label className="text-xs text-slate-500">Available Qty</label>
                          <input
                            type="number"
                            min={0}
                            value={item.available}
                            onChange={(e) => {
                              const val = parseInt(e.target.value) || 0;
                              setItemQuantities((prev) => prev.map((p, i) => (i === idx ? { ...p, available: val } : p)));
                            }}
                            className="w-full px-2 py-1 border rounded-lg bg-transparent"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-slate-500">Condition</label>
                          <select
                            value={item.condition}
                            onChange={(e) => {
                              const cond = e.target.value as any;
                              setItemQuantities((prev) => prev.map((p, i) => (i === idx ? { ...p, condition: cond } : p)));
                            }}
                            className="w-full px-2 py-1 border rounded-lg bg-transparent text-xs"
                          >
                            <option value="Good">Good</option>
                            <option value="Expired">Expired</option>
                            <option value="Damaged">Damaged</option>
                            <option value="Missing">Missing</option>
                            <option value="Recalled">Recalled</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-xs text-slate-500">Batch / Expiry</label>
                          <input
                            type="text"
                            placeholder="Batch & Expiry"
                            value={item.batch || ''}
                            onChange={(e) => {
                              const b = e.target.value;
                              setItemQuantities((prev) => prev.map((p, i) => (i === idx ? { ...p, batch: b } : p)));
                            }}
                            className="w-full px-2 py-1 border rounded-lg bg-transparent text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowInspectionModal(false)}
                  className="px-4 py-2 border rounded-xl text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl font-medium shadow"
                >
                  Submit Inspection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: REQUEST REPLENISHMENT */}
      {showReplenishModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Request Emergency Replenishment</h3>
            <form onSubmit={handleRequestReplenishment} className="space-y-4 text-sm">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Select Crash Cart</label>
                <select
                  required
                  value={repCartId}
                  onChange={(e) => setRepCartId(e.target.value)}
                  className="w-full px-3 py-2 border rounded-xl bg-transparent dark:border-slate-700"
                >
                  <option value="">Choose crash cart...</option>
                  {emergencyCarts.map((c) => (
                    <option key={c.id} value={c.id}>{c.cartCode} — {c.cartName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Item Description & Shortage Details</label>
                <textarea
                  required
                  rows={3}
                  placeholder="e.g. Epinephrine 1mg/ml (2 amps), Defibrillator pads (1 pair)"
                  value={repDescription}
                  onChange={(e) => setRepDescription(e.target.value)}
                  className="w-full px-3 py-2 border rounded-xl bg-transparent dark:border-slate-700"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Quantity</label>
                  <input
                    type="number"
                    min={1}
                    value={repQty}
                    onChange={(e) => setRepQty(parseInt(e.target.value) || 1)}
                    className="w-full px-3 py-2 border rounded-xl bg-transparent dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Urgency</label>
                  <select
                    value={repUrgency}
                    onChange={(e) => setRepUrgency(e.target.value as any)}
                    className="w-full px-3 py-2 border rounded-xl bg-transparent dark:border-slate-700"
                  >
                    <option value="Emergency Immediate">Emergency Immediate</option>
                    <option value="Urgent">Urgent</option>
                    <option value="Routine">Routine</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowReplenishModal(false)}
                  className="px-4 py-2 border rounded-xl text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl font-medium shadow"
                >
                  Submit Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: SEAL CART */}
      {showSealModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-6 border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Secure Crash Cart Seal</h3>
            <form onSubmit={handleSealCart} className="space-y-4 text-sm">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Tamper-Evident Seal Identifier</label>
                <input
                  type="text"
                  required
                  value={sealIdentifier}
                  onChange={(e) => setSealIdentifier(e.target.value)}
                  className="w-full px-3 py-2 border rounded-xl bg-transparent dark:border-slate-700 font-mono"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSealModal(false)}
                  className="px-4 py-2 border rounded-xl text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-medium shadow"
                >
                  Seal Cart
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: BREAK SEAL */}
      {showBreakModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Break Crash Cart Seal</h3>
            <form onSubmit={handleBreakSeal} className="space-y-4 text-sm">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Mandatory Reason for Breaking Seal</label>
                <textarea
                  required
                  rows={3}
                  placeholder="e.g. Emergency airway intubation during cardiac arrest response in ER Bay 2"
                  value={breakReason}
                  onChange={(e) => setBreakReason(e.target.value)}
                  className="w-full px-3 py-2 border rounded-xl bg-transparent dark:border-slate-700"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBreakModal(false)}
                  className="px-4 py-2 border rounded-xl text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl font-medium shadow"
                >
                  Break Seal & Inspect
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
