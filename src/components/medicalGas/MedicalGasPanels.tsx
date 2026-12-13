import React, { useState } from 'react';
import { useMedicalGas } from '../../context/MedicalGasContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  ShieldAlert,
  Flame,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  Plus,
  RefreshCw,
  Download,
  Filter,
  Check,
  X,
  MapPin,
  Truck,
  Box,
} from 'lucide-react';

export const MedicalGasPanels: React.FC = () => {
  const {
    cylinders,
    movements,
    inspections,
    refills,
    activeActor,
    dashboardMetrics,
    permissions,
    registerCylinderAction,
    moveCylinderAction,
    createInspectionAction,
    reviewInspectionAction,
    createRefillRequestAction,
    processRefillAction,
    exportZeroPiiCsvAction,
  } = useMedicalGas();

  const { t, language } = useLanguage();
  const [activeTab, setActiveTab] = useState<'registry' | 'inspections' | 'refills' | 'movements'>('registry');
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Modals state
  const [showRegisterModal, setShowRegisterModal] = useState<boolean>(false);
  const [showMoveModal, setShowMoveModal] = useState<boolean>(false);
  const [selectedCylinderId, setSelectedCylinderId] = useState<string>('');
  const [showInspectionModal, setShowInspectionModal] = useState<boolean>(false);
  const [showRefillModal, setShowRefillModal] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  // Register form state
  const [regCode, setRegCode] = useState<string>('');
  const [regGasType, setRegGasType] = useState<string>('Oxygen (O2)');
  const [regSupplierId, setRegSupplierId] = useState<string>('sup_med_1');
  const [regSupplierName, setRegSupplierName] = useState<string>('Apex Medical Gases Ltd');
  const [regCapacity, setRegCapacity] = useState<string>('E-Size (Medium)');
  const [regSerial, setRegSerial] = useState<string>('');
  const [regOwnership, setRegOwnership] = useState<string>('Owned');
  const [regBranchId, setRegBranchId] = useState<string>('branch-main');
  const [regLocation, setRegLocation] = useState<string>('Emergency Bay Storage');
  const [regNotes, setRegNotes] = useState<string>('');

  // Move form state
  const [moveLocation, setMoveLocation] = useState<string>('');
  const [moveStatus, setMoveStatus] = useState<string>('');
  const [moveNotes, setMoveNotes] = useState<string>('');

  // Inspection form state
  const [inspOutcome, setInspOutcome] = useState<'Pass' | 'Fail' | 'Requires Review'>('Pass');
  const [inspObs, setInspObs] = useState<string>('');
  const [inspEscalation, setInspEscalation] = useState<boolean>(false);

  // Refill request state
  const [refillCylIds, setRefillCylIds] = useState<string[]>([]);
  const [refillSupplierId, setRefillSupplierId] = useState<string>('sup_med_2');
  const [refillSupplierName, setRefillSupplierName] = useState<string>('Purity Respiratory Solutions');

  const filteredCylinders = cylinders.filter((c) => {
    if (branchFilter !== 'ALL' && c.branchId !== branchFilter) return false;
    if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      return (
        c.cylinderCode.toLowerCase().includes(q) ||
        c.serialNumber.toLowerCase().includes(q) ||
        c.storageLocation.toLowerCase().includes(q) ||
        c.supplierName.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      await registerCylinderAction({
        cylinderCode: regCode,
        gasType: regGasType,
        supplierId: regSupplierId,
        supplierName: regSupplierName,
        capacity: regCapacity,
        serialNumber: regSerial,
        ownership: regOwnership,
        branchId: regBranchId,
        storageLocation: regLocation,
        acquisitionDate: new Date().toISOString().substring(0, 10),
        notes: regNotes,
      });
      setSuccessMsg(language === 'hi' ? 'सिलेंडर सफलतापूर्वक पंजीकृत किया गया।' : 'Cylinder registered successfully.');
      setShowRegisterModal(false);
      setRegCode('');
      setRegSerial('');
      setRegLocation('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to register cylinder.');
    } finally {
      setBusy(false);
    }
  };

  const handleMoveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCylinderId) return;
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      await moveCylinderAction({
        cylinderId: selectedCylinderId,
        newLocation: moveLocation,
        newStatus: moveStatus || undefined,
        notes: moveNotes,
      });
      setSuccessMsg(language === 'hi' ? 'सिलेंडर की स्थिति अपडेट की गई।' : 'Cylinder location/status updated successfully.');
      setShowMoveModal(false);
      setSelectedCylinderId('');
      setMoveLocation('');
      setMoveNotes('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update cylinder location.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCylinderId) return;
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      await createInspectionAction({
        cylinderId: selectedCylinderId,
        inspectionDate: new Date().toISOString().substring(0, 10),
        outcome: inspOutcome,
        checklist: [
          { item: 'Cylinder Identification & Barcode', status: inspOutcome === 'Pass' ? 'Pass' : 'Fail', observations: inspObs },
          { item: 'Physical Condition & Valves', status: inspOutcome === 'Pass' ? 'Pass' : 'Fail', observations: inspObs },
          { item: 'Securing & Chain Brackets', status: inspOutcome === 'Pass' ? 'Pass' : 'Fail', observations: inspObs },
        ],
        generalObservations: inspObs || 'Routine safety inspection conducted.',
        safetyEscalationRequired: inspEscalation,
      });
      setSuccessMsg(language === 'hi' ? 'निरीक्षण सफलतापूर्वक दर्ज किया गया।' : 'Safety inspection recorded successfully.');
      setShowInspectionModal(false);
      setSelectedCylinderId('');
      setInspObs('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create inspection.');
    } finally {
      setBusy(false);
    }
  };

  const handleReviewInspection = async (inspId: string, approve: boolean) => {
    try {
      await reviewInspectionAction({
        inspectionId: inspId,
        approve,
        reviewNotes: approve ? 'Inspection approved and verified by authorized reviewer.' : 'Inspection rejected. Cylinder quarantined.',
      });
      setSuccessMsg(language === 'hi' ? 'निरीक्षण समीक्षा सहेजी गई।' : 'Inspection review completed.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Review failed.');
    }
  };

  const handleCreateRefill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (refillCylIds.length === 0) {
      setErrorMsg('Please select at least one cylinder for refill.');
      return;
    }
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      await createRefillRequestAction({
        branchId: regBranchId,
        cylinderIds: refillCylIds,
        supplierId: refillSupplierId,
        supplierName: refillSupplierName,
      });
      setSuccessMsg(language === 'hi' ? 'सिलेंडर रिफिल अनुरोध सबमिट किया गया।' : 'Refill request submitted successfully.');
      setShowRefillModal(false);
      setRefillCylIds([]);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to submit refill request.');
    } finally {
      setBusy(false);
    }
  };

  const handleProcessRefill = async (refId: string, action: 'Approve' | 'Dispatch' | 'Receive' | 'Reject') => {
    try {
      await processRefillAction({
        refillId: refId,
        action,
        notes: `Refill step "${action}" completed by ${activeActor?.name}.`,
      });
      setSuccessMsg(language === 'hi' ? 'रिफिल अनुरोध अपडेट किया गया।' : `Refill request updated to "${action}".`);
    } catch (err: any) {
      setErrorMsg(err.message || 'Refill action failed.');
    }
  };

  const handleExportCsv = async () => {
    try {
      const csv = await exportZeroPiiCsvAction(branchFilter);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `medical_gas_inventory_${new Date().toISOString().substring(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setErrorMsg(err.message || 'CSV export failed.');
    }
  };

  if (!permissions.canView) {
    return (
      <div className="p-8 text-center bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800">
        <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto mb-3" />
        <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">
          {language === 'hi' ? 'अनधिकृत पहुंच' : 'Access Restricted'}
        </h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          {language === 'hi'
            ? 'आपके पास मेडिकल गैस प्रबंधन मॉड्यूल तक पहुँचने की अनुमति नहीं है।'
            : 'You do not have permission to view the Medical Gas & Cylinder Safety module.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner / Disclosures */}
      <div className="bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-800/80 rounded-2xl p-5 text-cyan-900 dark:text-cyan-200 shadow-sm">
        <div className="flex items-start gap-3">
          <Flame className="w-6 h-6 text-cyan-600 dark:text-cyan-400 shrink-0 mt-0.5" />
          <div className="space-y-1 text-sm leading-relaxed">
            <h4 className="font-bold flex items-center gap-2">
              {language === 'hi' ? 'मेडिकल गैस और ऑक्सीजन सुरक्षा प्रबंधन' : 'Medical Gas, Oxygen Supply & Cylinder Safety Management'}
            </h4>
            <p className="opacity-90">
              {language === 'hi'
                ? 'यह मॉड्यूल ऑक्सीजन सिलेंडरों, भंडारण सुरक्षा, आवधिक निरीक्षणों और रिफिल श्रृंखला की देखरेख करता है। यह नैदानिक खुराक या रोगी के प्रवाह की गणना नहीं करता है।'
                : 'Maintains strict cylinder traceability, safety inspections, storage compliance, and supplier refill chains. Operates under human-led clinical governance with zero-PII operational reporting.'}
            </p>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 rounded-xl text-sm flex items-center justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg('')}><X className="w-4 h-4" /></button>
        </div>
      )}

      {successMsg && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 rounded-xl text-sm flex items-center justify-between">
          <span>{successMsg}</span>
          <button onClick={() => setSuccessMsg('')}><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* KPI Dashboard Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs text-slate-500 font-medium">{language === 'hi' ? 'कुल सिलेंडर' : 'Total Cylinders'}</span>
          <div className="text-2xl font-bold text-slate-800 dark:text-slate-100 mt-1">{dashboardMetrics.totalCylinders}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">{language === 'hi' ? 'उपलब्ध' : 'Available'}</span>
          <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-300 mt-1">{dashboardMetrics.availableCount}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs text-blue-600 dark:text-blue-400 font-medium">{language === 'hi' ? 'उपयोग में' : 'In Use'}</span>
          <div className="text-2xl font-bold text-blue-700 dark:text-blue-300 mt-1">{dashboardMetrics.inUseCount}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs text-amber-600 dark:text-amber-400 font-medium">{language === 'hi' ? 'खाली' : 'Empty'}</span>
          <div className="text-2xl font-bold text-amber-700 dark:text-amber-300 mt-1">{dashboardMetrics.emptyCount}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs text-rose-600 dark:text-rose-400 font-medium">{language === 'hi' ? 'संगरोधित' : 'Quarantined'}</span>
          <div className="text-2xl font-bold text-rose-700 dark:text-rose-300 mt-1">{dashboardMetrics.quarantinedCount}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs text-purple-600 dark:text-purple-400 font-medium">{language === 'hi' ? 'रिफिल पेंडिंग' : 'Pending Refills'}</span>
          <div className="text-2xl font-bold text-purple-700 dark:text-purple-300 mt-1">{dashboardMetrics.pendingRefillsCount}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs text-indigo-600 dark:text-indigo-400 font-medium">{language === 'hi' ? 'निरीक्षण लंबित' : 'Pending Inspections'}</span>
          <div className="text-2xl font-bold text-indigo-700 dark:text-indigo-300 mt-1">{dashboardMetrics.pendingInspectionsCount}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs text-rose-600 dark:text-rose-400 font-medium">{language === 'hi' ? 'सुरक्षा एस्केलेशन' : 'Safety Alerts'}</span>
          <div className="text-2xl font-bold text-rose-700 dark:text-rose-300 mt-1">{dashboardMetrics.safetyEscalationsCount}</div>
        </div>
      </div>

      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('registry')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${
              activeTab === 'registry'
                ? 'bg-cyan-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {language === 'hi' ? 'सिलेंडर रजिस्ट्री' : 'Cylinder Registry'}
          </button>
          <button
            onClick={() => setActiveTab('inspections')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${
              activeTab === 'inspections'
                ? 'bg-cyan-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {language === 'hi' ? 'सुरक्षा निरीक्षण' : 'Safety Inspections'} ({inspections.length})
          </button>
          <button
            onClick={() => setActiveTab('refills')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${
              activeTab === 'refills'
                ? 'bg-cyan-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {language === 'hi' ? 'रिफिल चेन' : 'Refill Chain'} ({refills.length})
          </button>
          <button
            onClick={() => setActiveTab('movements')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${
              activeTab === 'movements'
                ? 'bg-cyan-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {language === 'hi' ? 'मूवमेंट ऑडिट लॉग' : 'Movement Audit Log'} ({movements.length})
          </button>
        </div>

        <div className="flex items-center gap-3">
          {permissions.canManage && activeTab === 'registry' && (
            <button
              onClick={() => setShowRegisterModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-sm font-semibold shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              {language === 'hi' ? 'सिलेंडर रजिस्टर करें' : 'Register Cylinder'}
            </button>
          )}
          {permissions.canRequestRefill && activeTab === 'refills' && (
            <button
              onClick={() => setShowRefillModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-sm font-semibold shadow-sm transition"
            >
              <Truck className="w-4 h-4" />
              {language === 'hi' ? 'रिफिल अनुरोध करें' : 'Request Refill'}
            </button>
          )}
          {permissions.canExport && (
            <button
              onClick={handleExportCsv}
              className="flex items-center gap-2 px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-sm font-medium transition"
            >
              <Download className="w-4 h-4" />
              {language === 'hi' ? 'CSV निर्यात करें' : 'Export CSV'}
            </button>
          )}
        </div>
      </div>

      {/* Tab Content: Cylinder Registry */}
      {activeTab === 'registry' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <input
                type="text"
                placeholder={language === 'hi' ? 'सिलेंडर कोड या सीरियल खोजें...' : 'Search cylinder code, serial, location...'}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-800 dark:text-slate-100 w-72 focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
              >
                <option value="ALL">All Statuses</option>
                <option value="Available">Available</option>
                <option value="In Use">In Use</option>
                <option value="Empty">Empty</option>
                <option value="Quarantined">Quarantined</option>
                <option value="Maintenance Required">Maintenance Required</option>
              </select>
            </div>
            <div className="text-xs text-slate-500">
              Showing {filteredCylinders.length} of {cylinders.length} cylinders
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="p-4">Cylinder Code / Serial</th>
                  <th className="p-4">Gas Type & Capacity</th>
                  <th className="p-4">Storage Location</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Supplier</th>
                  <th className="p-4">Next Inspection</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm text-slate-700 dark:text-slate-300">
                {filteredCylinders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">
                      {language === 'hi' ? 'कोई सिलेंडर नहीं मिला।' : 'No medical gas cylinders found matching criteria.'}
                    </td>
                  </tr>
                ) : (
                  filteredCylinders.map((cyl) => (
                    <tr key={cyl.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition">
                      <td className="p-4">
                        <div className="font-bold text-slate-900 dark:text-slate-100">{cyl.cylinderCode}</div>
                        <div className="text-xs text-slate-500 font-mono">SN: {cyl.serialNumber}</div>
                      </td>
                      <td className="p-4">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">{cyl.gasType}</div>
                        <div className="text-xs text-slate-500">{cyl.capacity} ({cyl.ownership})</div>
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{cyl.storageLocation}</span>
                        </div>
                      </td>
                      <td className="p-4">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full text-xs font-semibold ${
                            cyl.status === 'Available'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : cyl.status === 'In Use'
                              ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                              : cyl.status === 'Empty'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}
                        >
                          {cyl.status}
                        </span>
                      </td>
                      <td className="p-4 text-xs font-medium">{cyl.supplierName}</td>
                      <td className="p-4 text-xs">{cyl.nextInspectionDate || 'N/A'}</td>
                      <td className="p-4 text-right space-x-2">
                        {permissions.canManage && (
                          <button
                            onClick={() => {
                              setSelectedCylinderId(cyl.id);
                              setMoveLocation(cyl.storageLocation);
                              setShowMoveModal(true);
                            }}
                            className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-medium transition"
                          >
                            {language === 'hi' ? 'मूव / स्टेटस' : 'Move / Status'}
                          </button>
                        )}
                        {permissions.canInspect && (
                          <button
                            onClick={() => {
                              setSelectedCylinderId(cyl.id);
                              setShowInspectionModal(true);
                            }}
                            className="px-3 py-1.5 bg-cyan-50 dark:bg-cyan-950/60 hover:bg-cyan-100 dark:hover:bg-cyan-900 text-cyan-700 dark:text-cyan-300 rounded-lg text-xs font-medium transition"
                          >
                            {language === 'hi' ? 'निरीक्षण' : 'Inspect'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab Content: Safety Inspections */}
      {activeTab === 'inspections' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-800 dark:text-slate-100">
            {language === 'hi' ? 'सिलेंडर सुरक्षा और भंडारण निरीक्षण' : 'Cylinder Storage & Safety Inspections'}
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {inspections.length === 0 ? (
              <div className="p-8 text-center text-slate-400">No safety inspections recorded.</div>
            ) : (
              inspections.map((insp) => (
                <div key={insp.id} className="p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-slate-900 dark:text-slate-100">{insp.inspectionCode}</span>
                      <span className="text-xs font-mono px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded text-slate-600 dark:text-slate-400">
                        Cylinder: {insp.cylinderCode}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          insp.outcome === 'Pass'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                        }`}
                      >
                        {insp.outcome}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">Location: {insp.storageLocation} | Inspector: {insp.inspectorName} ({insp.inspectorRole})</p>
                    <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 italic">"{insp.generalObservations}"</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold text-slate-500">Status: {insp.status}</span>
                    {insp.status === 'Pending Review' && permissions.canApproveRefill && (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleReviewInspection(insp.id, true)}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => handleReviewInspection(insp.id, false)}
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold"
                        >
                          Quarantine
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tab Content: Refills */}
      {activeTab === 'refills' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-800 dark:text-slate-100">
            {language === 'hi' ? 'रिफिल और सप्लायर चेन अनुरोध' : 'Refill & Supplier Chain Requests'}
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {refills.length === 0 ? (
              <div className="p-8 text-center text-slate-400">No refill requests found.</div>
            ) : (
              refills.map((ref) => (
                <div key={ref.id} className="p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-slate-900 dark:text-slate-100">{ref.refillCode}</span>
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 font-semibold">
                        {ref.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">Supplier: {ref.supplierName} | Cylinders: {ref.cylinderIds.join(', ')}</p>
                    <p className="text-xs text-slate-500">Requested by {ref.requestedByName} on {new Date(ref.requestedAt).toLocaleString()}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {ref.status === 'Pending Approval' && permissions.canApproveRefill && (
                      <>
                        <button
                          onClick={() => handleProcessRefill(ref.id, 'Approve')}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => handleProcessRefill(ref.id, 'Reject')}
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {ref.status === 'Approved' && permissions.canManage && (
                      <button
                        onClick={() => handleProcessRefill(ref.id, 'Dispatch')}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold"
                      >
                        Dispatch to Supplier
                      </button>
                    )}
                    {ref.status === 'Dispatched to Supplier' && permissions.canManage && (
                      <button
                        onClick={() => handleProcessRefill(ref.id, 'Receive')}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold"
                      >
                        Receive & Verify
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tab Content: Movements Audit Log */}
      {activeTab === 'movements' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-800 dark:text-slate-100">
            {language === 'hi' ? 'सिलेंडर मूवमेंट ऑडिट ट्रेल (इम्यूटेबल)' : 'Cylinder Movement Audit Trail (Append-Only)'}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="p-4">Movement Code</th>
                  <th className="p-4">Cylinder</th>
                  <th className="p-4">Type</th>
                  <th className="p-4">From / To Location</th>
                  <th className="p-4">Actor</th>
                  <th className="p-4">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm text-slate-700 dark:text-slate-300">
                {movements.map((mov) => (
                  <tr key={mov.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition">
                    <td className="p-4 font-mono text-xs font-bold text-slate-800 dark:text-slate-200">{mov.movementCode}</td>
                    <td className="p-4 font-semibold">{mov.cylinderCode}</td>
                    <td className="p-4"><span className="px-2 py-0.5 rounded text-xs bg-cyan-100 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300 font-semibold">{mov.movementType}</span></td>
                    <td className="p-4 text-xs">
                      <div>From: {mov.fromLocation || 'Initial'}</div>
                      <div>To: {mov.toLocation || 'N/A'}</div>
                    </td>
                    <td className="p-4 text-xs">{mov.actorName} ({mov.actorRole})</td>
                    <td className="p-4 text-xs text-slate-500">{new Date(mov.timestamp).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Register Cylinder */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">
                {language === 'hi' ? 'नया मेडिकल गैस सिलेंडर पंजीकृत करें' : 'Register Medical Gas Cylinder'}
              </h3>
              <button onClick={() => setShowRegisterModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Cylinder Code</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. CYL-O2-005"
                    value={regCode}
                    onChange={(e) => setRegCode(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Serial Number</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. SN-99821"
                    value={regSerial}
                    onChange={(e) => setRegSerial(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Gas Type</label>
                  <select
                    value={regGasType}
                    onChange={(e) => setRegGasType(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  >
                    <option value="Oxygen (O2)">Oxygen (O2)</option>
                    <option value="Nitrous Oxide (N2O)">Nitrous Oxide (N2O)</option>
                    <option value="Medical Air">Medical Air</option>
                    <option value="Carbon Dioxide (CO2)">Carbon Dioxide (CO2)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Capacity Size</label>
                  <select
                    value={regCapacity}
                    onChange={(e) => setRegCapacity(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  >
                    <option value="D-Size (Small)">D-Size (Small)</option>
                    <option value="E-Size (Medium)">E-Size (Medium)</option>
                    <option value="F-Size (Large)">F-Size (Large)</option>
                    <option value="G-Size">G-Size</option>
                    <option value="H-Size (Jumbo)">H-Size (Jumbo)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Ownership</label>
                  <select
                    value={regOwnership}
                    onChange={(e) => setRegOwnership(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  >
                    <option value="Owned">Owned</option>
                    <option value="Rented">Rented</option>
                    <option value="Consignment">Consignment</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Storage Location</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. OPD Emergency Store"
                    value={regLocation}
                    onChange={(e) => setRegLocation(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Supplier Name</label>
                <input
                  type="text"
                  required
                  value={regSupplierName}
                  onChange={(e) => setRegSupplierName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Notes / Remarks</label>
                <textarea
                  rows={2}
                  value={regNotes}
                  onChange={(e) => setRegNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>
              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-sm font-semibold shadow-sm"
                >
                  {busy ? 'Registering...' : 'Save Cylinder'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Move / Status Update */}
      {showMoveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">
                {language === 'hi' ? 'सिलेंडर स्थान और स्थिति अपडेट करें' : 'Update Cylinder Location & Status'}
              </h3>
              <button onClick={() => setShowMoveModal(false)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleMoveSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">New Storage Location</label>
                <input
                  type="text"
                  required
                  value={moveLocation}
                  onChange={(e) => setMoveLocation(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Cylinder Status</label>
                <select
                  value={moveStatus}
                  onChange={(e) => setMoveStatus(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                >
                  <option value="">(Keep Current Status)</option>
                  <option value="Available">Available (Full)</option>
                  <option value="In Use">In Use</option>
                  <option value="Empty">Empty</option>
                  <option value="Quarantined">Quarantined (Safety Hold)</option>
                  <option value="Maintenance Required">Maintenance Required</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Movement Notes</label>
                <textarea
                  rows={2}
                  required
                  placeholder="Reason for movement or status change..."
                  value={moveNotes}
                  onChange={(e) => setMoveNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>
              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowMoveModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-sm font-semibold shadow-sm"
                >
                  Confirm Update
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Inspection */}
      {showInspectionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">
                {language === 'hi' ? 'सिलेंडर सुरक्षा निरीक्षण दर्ज करें' : 'Record Cylinder Safety Inspection'}
              </h3>
              <button onClick={() => setShowInspectionModal(false)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleCreateInspection} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Inspection Outcome</label>
                <select
                  value={inspOutcome}
                  onChange={(e) => setInspOutcome(e.target.value as any)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                >
                  <option value="Pass">Pass (Fully Compliant)</option>
                  <option value="Fail">Fail (Defect Detected)</option>
                  <option value="Requires Review">Requires Review</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Observations & Valve Notes</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Record valve condition, physical damage checks, storage security..."
                  value={inspObs}
                  onChange={(e) => setInspObs(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="escCheck"
                  checked={inspEscalation}
                  onChange={(e) => setInspEscalation(e.target.checked)}
                  className="rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
                />
                <label htmlFor="escCheck" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Flag for immediate safety escalation / quarantine
                </label>
              </div>
              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowInspectionModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-sm font-semibold shadow-sm"
                >
                  Submit Inspection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Refill Request */}
      {showRefillModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">
                {language === 'hi' ? 'रिफिल अनुरोध बनाएँ' : 'Create Refill & Supplier Order'}
              </h3>
              <button onClick={() => setShowRefillModal(false)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleCreateRefill} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Select Cylinders (Empty / Low)</label>
                <div className="max-h-48 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl p-2 space-y-1 bg-slate-50 dark:bg-slate-800">
                  {cylinders.map((c) => (
                    <label key={c.id} className="flex items-center gap-2 p-2 hover:bg-slate-100 dark:hover:bg-slate-700/60 rounded-lg cursor-pointer text-xs">
                      <input
                        type="checkbox"
                        checked={refillCylIds.includes(c.id)}
                        onChange={(e) => {
                          if (e.target.checked) setRefillCylIds([...refillCylIds, c.id]);
                          else setRefillCylIds(refillCylIds.filter((id) => id !== c.id));
                        }}
                        className="rounded border-slate-300 text-purple-600 focus:ring-purple-500"
                      />
                      <span className="font-semibold text-slate-800 dark:text-slate-100">{c.cylinderCode}</span>
                      <span className="text-slate-500">({c.gasType} - {c.capacity})</span>
                      <span className="ml-auto px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 font-semibold">{c.status}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Supplier Name</label>
                <input
                  type="text"
                  required
                  value={refillSupplierName}
                  onChange={(e) => setRefillSupplierName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>
              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowRefillModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-sm font-semibold shadow-sm"
                >
                  Submit Refill Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
