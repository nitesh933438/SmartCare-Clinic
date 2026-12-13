import React, { useState } from 'react';
import { useMedicalElectricalSafety } from '../../context/MedicalElectricalSafetyContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  ShieldAlert,
  Zap,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Plus,
  Download,
  X,
  Check,
  Wrench,
  Activity,
  FileCheck,
} from 'lucide-react';

export const ElectricalSafetyPanels: React.FC = () => {
  const {
    assets,
    inspections,
    activeActor,
    dashboardMetrics,
    permissions,
    registerAssetAction,
    createInspectionAction,
    reviewInspectionAction,
    exportZeroPiiCsvAction,
  } = useMedicalElectricalSafety();

  const { t, language } = useLanguage();
  const [activeTab, setActiveTab] = useState<'assets' | 'inspections' | 'compliance'>('assets');
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Modals
  const [showRegisterModal, setShowRegisterModal] = useState<boolean>(false);
  const [showInspectModal, setShowInspectModal] = useState<boolean>(false);
  const [selectedAssetId, setSelectedAssetId] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  // Register form
  const [regCode, setRegCode] = useState<string>('');
  const [regName, setRegName] = useState<string>('');
  const [regCategory, setRegCategory] = useState<string>('Emergency Resuscitation');
  const [regManufacturer, setRegManufacturer] = useState<string>('BioMedix Corp');
  const [regModel, setRegModel] = useState<string>('Model X');
  const [regSerial, setRegSerial] = useState<string>('');
  const [regBranch, setRegBranch] = useState<string>('branch-main');
  const [regDept, setRegDept] = useState<string>('ICU / OPD');
  const [regClassification, setRegClassification] = useState<string>('Applied Part Type CF');
  const [regNextDate, setRegNextDate] = useState<string>('2027-06-12');

  // Inspection form
  const [inspOutcome, setInspOutcome] = useState<'Pass' | 'Fail' | 'Requires Review'>('Pass');
  const [inspEarth, setInspEarth] = useState<string>('0.10');
  const [inspInsul, setInspInsul] = useState<string>('35.0');
  const [inspLeak, setInspLeak] = useState<string>('0.15');
  const [inspObs, setInspObs] = useState<string>('');
  const [calValid, setCalValid] = useState<boolean>(true);

  const filteredAssets = assets.filter((a) => {
    if (branchFilter !== 'ALL' && a.branchId !== branchFilter) return false;
    if (statusFilter !== 'ALL' && a.operationalStatus !== statusFilter) return false;
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      return (
        a.assetCode.toLowerCase().includes(q) ||
        a.equipmentName.toLowerCase().includes(q) ||
        a.serialNumber.toLowerCase().includes(q) ||
        a.department.toLowerCase().includes(q)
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
      await registerAssetAction({
        assetCode: regCode,
        equipmentName: regName,
        category: regCategory,
        manufacturer: regManufacturer,
        model: regModel,
        serialNumber: regSerial,
        branchId: regBranch,
        department: regDept,
        safetyClassification: regClassification,
        nextInspectionDate: regNextDate,
      });
      setSuccessMsg(language === 'hi' ? 'इलेक्ट्रिकल एसेट सफलतापूर्वक पंजीकृत किया गया।' : 'Electrical safety asset registered successfully.');
      setShowRegisterModal(false);
      setRegCode('');
      setRegName('');
      setRegSerial('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to register asset.');
    } finally {
      setBusy(false);
    }
  };

  const handleInspectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAssetId) return;
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      await createInspectionAction({
        assetId: selectedAssetId,
        testInstrumentId: 'inst_cal_1',
        testInstrumentCode: 'CAL-MET-01',
        testInstrumentCalibrationValid: calValid,
        inspectionDate: new Date().toISOString().substring(0, 10),
        outcome: inspOutcome,
        checklist: [
          { item: 'Earth Continuity', status: inspOutcome === 'Pass' ? 'Pass' : 'Fail', measurementValue: `${inspEarth} ohms` },
          { item: 'Insulation Resistance', status: inspOutcome === 'Pass' ? 'Pass' : 'Fail', measurementValue: `${inspInsul} Mohms` },
          { item: 'Earth Leakage Current', status: inspOutcome === 'Pass' ? 'Pass' : 'Fail', measurementValue: `${inspLeak} mA` },
        ],
        earthContinuityOhms: parseFloat(inspEarth) || 0.1,
        insulationResistanceMohms: parseFloat(inspInsul) || 30.0,
        earthLeakageMa: parseFloat(inspLeak) || 0.1,
        generalObservations: inspObs || 'Electrical safety inspection performed per IEC 60601.',
      });
      setSuccessMsg(language === 'hi' ? 'इलेक्ट्रिकल निरीक्षण रिकॉर्ड किया गया।' : 'Electrical inspection recorded successfully.');
      setShowInspectModal(false);
      setSelectedAssetId('');
      setInspObs('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to record inspection.');
    } finally {
      setBusy(false);
    }
  };

  const handleReviewInspection = async (inspId: string, approve: boolean) => {
    try {
      await reviewInspectionAction({
        inspectionId: inspId,
        approve,
        reviewNotes: approve ? 'Inspection reviewed and approved.' : 'Inspection rejected. Safety review required.',
      });
      setSuccessMsg(language === 'hi' ? 'निरीक्षण समीक्षा सहेजी गई।' : 'Inspection review processed.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Review failed.');
    }
  };

  const handleExportCsv = async () => {
    try {
      const csv = await exportZeroPiiCsvAction(branchFilter);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `medical_electrical_safety_${new Date().toISOString().substring(0, 10)}.csv`;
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
            ? 'आपके पास मेडिकल इलेक्ट्रिकल सेफ्टी मॉड्यूल तक पहुँचने की अनुमति नहीं है।'
            : 'You do not have permission to view the Medical Electrical Safety & Compliance module.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 rounded-2xl p-5 text-amber-900 dark:text-amber-200 shadow-sm">
        <div className="flex items-start gap-3">
          <Zap className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1 text-sm leading-relaxed">
            <h4 className="font-bold flex items-center gap-2">
              {language === 'hi' ? 'मेडिकल इलेक्ट्रिकल सुरक्षा और अनुपालन प्रबंधन' : 'Medical Electrical Safety, Device Testing & Compliance'}
            </h4>
            <p className="opacity-90">
              {language === 'hi'
                ? 'इलेक्ट्रिकल आइसोलेशन, अर्थ निरंतरता, लीकेज करंट और IEC 60601 सुरक्षा मानकों की देखरेख करता है। केवल योग्य तकनीकी कर्मी ही परीक्षण कर सकते हैं।'
                : 'Tracks earth continuity, insulation resistance, earth leakage, and IEC 60601 safety classifications with mandatory calibration gates and failed-device quarantine.'}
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

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs text-slate-500 font-medium">{language === 'hi' ? 'कुल एसेट' : 'Total Assets'}</span>
          <div className="text-2xl font-bold text-slate-800 dark:text-slate-100 mt-1">{dashboardMetrics.totalAssets}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">{language === 'hi' ? 'संचालन योग्य' : 'Operational'}</span>
          <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-300 mt-1">{dashboardMetrics.operationalCount}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs text-amber-600 dark:text-amber-400 font-medium">{language === 'hi' ? 'सुरक्षा समीक्षा आवश्यक' : 'Safety Review'}</span>
          <div className="text-2xl font-bold text-amber-700 dark:text-amber-300 mt-1">{dashboardMetrics.safetyReviewRequiredCount}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs text-rose-600 dark:text-rose-400 font-medium">{language === 'hi' ? 'सेवा से बाहर' : 'Out of Service'}</span>
          <div className="text-2xl font-bold text-rose-700 dark:text-rose-300 mt-1">{dashboardMetrics.outOfServiceCount}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs text-purple-600 dark:text-purple-400 font-medium">{language === 'hi' ? 'अतिदेय निरीक्षण' : 'Overdue Inspections'}</span>
          <div className="text-2xl font-bold text-purple-700 dark:text-purple-300 mt-1">{dashboardMetrics.overdueInspectionsCount}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs text-indigo-600 dark:text-indigo-400 font-medium">{language === 'hi' ? 'लंबित समीक्षाएँ' : 'Pending Reviews'}</span>
          <div className="text-2xl font-bold text-indigo-700 dark:text-indigo-300 mt-1">{dashboardMetrics.pendingReviewsCount}</div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('assets')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${
              activeTab === 'assets'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {language === 'hi' ? 'इलेक्ट्रिकल एसेट्स' : 'Electrical Assets'}
          </button>
          <button
            onClick={() => setActiveTab('inspections')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${
              activeTab === 'inspections'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {language === 'hi' ? 'सुरक्षा निरीक्षण' : 'Safety Inspections'} ({inspections.length})
          </button>
        </div>

        <div className="flex items-center gap-3">
          {permissions.canPerform && activeTab === 'assets' && (
            <button
              onClick={() => setShowRegisterModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-sm font-semibold shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              {language === 'hi' ? 'इलेक्ट्रिकल एसेट रजिस्टर करें' : 'Register Asset'}
            </button>
          )}
          {permissions.canExport && (
            <button
              onClick={handleExportCsv}
              className="flex items-center gap-2 px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-sm font-medium transition"
            >
              <Download className="w-4 h-4" />
              {language === 'hi' ? 'CSV निर्यात' : 'Export CSV'}
            </button>
          )}
        </div>
      </div>

      {/* Tab: Assets */}
      {activeTab === 'assets' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <input
                type="text"
                placeholder={language === 'hi' ? 'एसेट कोड, नाम, सीरियल खोजें...' : 'Search asset code, name, serial...'}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-800 dark:text-slate-100 w-72 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="ALL">All Statuses</option>
                <option value="Operational">Operational</option>
                <option value="Safety Review Required">Safety Review Required</option>
                <option value="Out of Service">Out of Service</option>
              </select>
            </div>
            <div className="text-xs text-slate-500">Showing {filteredAssets.length} of {assets.length} assets</div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="p-4">Asset Code / Equipment</th>
                  <th className="p-4">Safety Classification</th>
                  <th className="p-4">Department</th>
                  <th className="p-4">Operational Status</th>
                  <th className="p-4">Next Inspection</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm text-slate-700 dark:text-slate-300">
                {filteredAssets.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">No medical electrical safety assets found.</td>
                  </tr>
                ) : (
                  filteredAssets.map((ast) => (
                    <tr key={ast.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition">
                      <td className="p-4">
                        <div className="font-bold text-slate-900 dark:text-slate-100">{ast.assetCode} - {ast.equipmentName}</div>
                        <div className="text-xs text-slate-500">SN: {ast.serialNumber} ({ast.manufacturer})</div>
                      </td>
                      <td className="p-4 text-xs font-semibold">{ast.safetyClassification}</td>
                      <td className="p-4 text-xs">{ast.department}</td>
                      <td className="p-4">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full text-xs font-semibold ${
                            ast.operationalStatus === 'Operational'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}
                        >
                          {ast.operationalStatus}
                        </span>
                      </td>
                      <td className="p-4 text-xs font-mono">{ast.nextInspectionDate}</td>
                      <td className="p-4 text-right">
                        {permissions.canPerform && (
                          <button
                            onClick={() => {
                              setSelectedAssetId(ast.id);
                              setShowInspectModal(true);
                            }}
                            className="px-3 py-1.5 bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900 text-amber-700 dark:text-amber-300 rounded-lg text-xs font-semibold transition"
                          >
                            {language === 'hi' ? 'परीक्षण करें' : 'Electrical Test'}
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

      {/* Tab: Inspections */}
      {activeTab === 'inspections' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-800 dark:text-slate-100">
            {language === 'hi' ? 'इलेक्ट्रिकल सुरक्षा निरीक्षण और माप परिणाम' : 'Electrical Safety Inspections & Measurement Results'}
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {inspections.length === 0 ? (
              <div className="p-8 text-center text-slate-400">No inspections recorded.</div>
            ) : (
              inspections.map((insp) => (
                <div key={insp.id} className="p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-slate-900 dark:text-slate-100">{insp.inspectionCode}</span>
                      <span className="text-xs font-mono px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded text-slate-600 dark:text-slate-400">
                        Asset: {insp.assetCode}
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
                    <div className="text-xs text-slate-600 dark:text-slate-400 flex flex-wrap gap-3">
                      <span>Earth Cont: <strong>{insp.earthContinuityOhms ?? 'N/A'} Ω</strong></span>
                      <span>Insul Res: <strong>{insp.insulationResistanceMohms ?? 'N/A'} MΩ</strong></span>
                      <span>Leakage: <strong>{insp.earthLeakageMa ?? 'N/A'} mA</strong></span>
                      <span>Inspector: {insp.inspectorName} ({insp.inspectorRole})</span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 italic">"{insp.generalObservations}"</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold text-slate-500">Status: {insp.status}</span>
                    {insp.status === 'Pending Review' && permissions.canApprove && (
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
                          Reject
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

      {/* Modal: Register Asset */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">
                {language === 'hi' ? 'इलेक्ट्रिकल एसेट रजिस्टर करें' : 'Register Medical Electrical Asset'}
              </h3>
              <button onClick={() => setShowRegisterModal(false)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Asset Code</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. EQ-ELEC-004"
                    value={regCode}
                    onChange={(e) => setRegCode(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Equipment Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. ECG Machine"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Serial Number</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. SN-9982"
                    value={regSerial}
                    onChange={(e) => setRegSerial(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Safety Classification</label>
                  <select
                    value={regClassification}
                    onChange={(e) => setRegClassification(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  >
                    <option value="Class I (Protective Earthing)">Class I (Protective Earthing)</option>
                    <option value="Class II (Double Insulated)">Class II (Double Insulated)</option>
                    <option value="Applied Part Type BF">Applied Part Type BF</option>
                    <option value="Applied Part Type CF">Applied Part Type CF</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Department</label>
                <input
                  type="text"
                  required
                  value={regDept}
                  onChange={(e) => setRegDept(e.target.value)}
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
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-sm font-semibold shadow-sm"
                >
                  Save Asset
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Inspection */}
      {showInspectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">
                {language === 'hi' ? 'इलेक्ट्रिकल सुरक्षा परीक्षण निष्पादित करें' : 'Perform Electrical Safety Test (IEC 60601)'}
              </h3>
              <button onClick={() => setShowInspectModal(false)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleInspectSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Test Outcome</label>
                <select
                  value={inspOutcome}
                  onChange={(e) => setInspOutcome(e.target.value as any)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                >
                  <option value="Pass">Pass (Compliant)</option>
                  <option value="Fail">Fail (Quarantine Device)</option>
                  <option value="Requires Review">Requires Review</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Earth Cont (Ω)</label>
                  <input
                    type="text"
                    value={inspEarth}
                    onChange={(e) => setInspEarth(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Insulation (MΩ)</label>
                  <input
                    type="text"
                    value={inspInsul}
                    onChange={(e) => setInspInsul(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Leakage (mA)</label>
                  <input
                    type="text"
                    value={inspLeak}
                    onChange={(e) => setInspLeak(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="calCheck"
                  checked={calValid}
                  onChange={(e) => setCalValid(e.target.checked)}
                  className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                />
                <label htmlFor="calCheck" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Test Instrument Calibration Certificate Verified & Valid
                </label>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">General Observations</label>
                <textarea
                  rows={2}
                  value={inspObs}
                  onChange={(e) => setInspObs(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>
              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowInspectModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-sm font-semibold shadow-sm"
                >
                  Submit Inspection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
