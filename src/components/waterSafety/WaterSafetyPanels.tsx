import React, { useState } from 'react';
import { useWaterSafety } from '../../context/WaterSafetyContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  ShieldAlert,
  Droplets,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Plus,
  Download,
  X,
  Check,
  FileCheck,
  Activity,
  MapPin,
  Building2,
} from 'lucide-react';

export const WaterSafetyPanels: React.FC = () => {
  const {
    sources,
    tests,
    inspections,
    activeActor,
    dashboardMetrics,
    permissions,
    registerSourceAction,
    createTestRecordAction,
    verifyTestRecordAction,
    exportZeroPiiCsvAction,
  } = useWaterSafety();

  const { t, language } = useLanguage();
  const [activeTab, setActiveTab] = useState<'sources' | 'tests'>('sources');
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Modals
  const [showRegisterModal, setShowRegisterModal] = useState<boolean>(false);
  const [showTestModal, setShowTestModal] = useState<boolean>(false);
  const [selectedSourceId, setSelectedSourceId] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  // Register source form
  const [regCode, setRegCode] = useState<string>('');
  const [regName, setRegName] = useState<string>('');
  const [regCategory, setRegCategory] = useState<string>('Storage Tank');
  const [regBranch, setRegBranch] = useState<string>('branch-main');
  const [regLocation, setRegLocation] = useState<string>('');
  const [regDept, setRegDept] = useState<string>('Facility & Maintenance');
  const [regProvider, setRegProvider] = useState<string>('');
  const [regNextDate, setRegNextDate] = useState<string>('2027-01-15');

  // Water quality test form
  const [sampleNo, setSampleNo] = useState<string>('');
  const [labName, setLabName] = useState<string>('Apex Accredited Analytical Labs');
  const [labRef, setLabRef] = useState<string>('');
  const [coliformPass, setColiformPass] = useState<boolean>(true);
  const [phVal, setPhVal] = useState<string>('7.2');

  const filteredSources = sources.filter((s) => {
    if (branchFilter !== 'ALL' && s.branchId !== branchFilter) return false;
    if (statusFilter !== 'ALL' && s.operationalStatus !== statusFilter) return false;
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      return (
        s.sourceCode.toLowerCase().includes(q) ||
        s.sourceName.toLowerCase().includes(q) ||
        s.location.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleRegisterSource = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      await registerSourceAction({
        sourceCode: regCode,
        sourceName: regName,
        category: regCategory,
        branchId: regBranch,
        location: regLocation,
        department: regDept,
        providerOrSupplier: regProvider,
        nextInspectionDate: regNextDate,
      });
      setSuccessMsg(language === 'hi' ? 'जल स्रोत सफलतापूर्वक पंजीकृत किया गया।' : 'Water source registered successfully.');
      setShowRegisterModal(false);
      setRegCode('');
      setRegName('');
      setRegLocation('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to register water source.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSourceId) return;
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      await createTestRecordAction({
        sourceId: selectedSourceId,
        collectionDate: new Date().toISOString().substring(0, 10),
        sampleNumber: sampleNo || `SMP-${Math.floor(1000 + Math.random() * 9000)}`,
        collectorName: activeActor?.name || 'Staff Collector',
        testingLaboratory: labName,
        labReportRef: labRef || `LAB-REP-${Math.floor(10000 + Math.random() * 90000)}`,
        parameters: [
          { parameter: 'Coliform Bacteria', unit: 'CFU/100ml', measuredValue: coliformPass ? '0' : '5', standardLimit: '0', outcome: coliformPass ? 'Pass' : 'Fail' },
          { parameter: 'pH Level', unit: 'units', measuredValue: phVal, standardLimit: '6.5 - 8.5', outcome: 'Pass' },
        ],
      });
      setSuccessMsg(language === 'hi' ? 'जल गुणवत्ता परीक्षण रिकॉर्ड सबमिट किया गया।' : 'Water quality test record submitted.');
      setShowTestModal(false);
      setSelectedSourceId('');
      setSampleNo('');
      setLabRef('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to submit test record.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyTest = async (testId: string, approve: boolean) => {
    try {
      await verifyTestRecordAction({
        testId,
        approve,
        verificationNotes: approve ? 'Verified by authorized clinical reviewer.' : 'Rejected / Restricted due to parameter failure.',
      });
      setSuccessMsg(language === 'hi' ? 'परीक्षण परिणाम सत्यापित किया गया।' : 'Test record verification completed.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Verification failed.');
    }
  };

  const handleExportCsv = async () => {
    try {
      const csv = await exportZeroPiiCsvAction(branchFilter);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `water_safety_sources_${new Date().toISOString().substring(0, 10)}.csv`;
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
            ? 'आपके पास जल गुणवत्ता एवं स्वच्छता सुरक्षा मॉड्यूल तक पहुँचने की अनुमति नहीं है।'
            : 'You do not have permission to view the Water Quality & Sanitation Safety module.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/80 rounded-2xl p-5 text-blue-900 dark:text-blue-200 shadow-sm">
        <div className="flex items-start gap-3">
          <Droplets className="w-6 h-6 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
          <div className="space-y-1 text-sm leading-relaxed">
            <h4 className="font-bold flex items-center gap-2">
              {language === 'hi' ? 'जल गुणवत्ता, जलापूर्ति और स्वच्छता सुरक्षा प्रबंधन' : 'Water Quality, Water Supply & Sanitation Safety'}
            </h4>
            <p className="opacity-90">
              {language === 'hi'
                ? 'नगरपालिका आपूर्ति, बोरवेल, भंडारण टैंक और आरओ डिस्पेंसर की देखरेख करता है। सभी प्रयोगशाला रिपोर्टों की मानव-नेतृत्व वाली समीक्षा अनिवार्य है।'
                : 'Tracks municipal inlets, borewells, storage reservoirs, and RO dispensers. Requires mandatory human review by authorized clinicians for all bacteriological and chemical test results.'}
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
          <span className="text-xs text-slate-500 font-medium">{language === 'hi' ? 'कुल जल स्रोत' : 'Total Sources'}</span>
          <div className="text-2xl font-bold text-slate-800 dark:text-slate-100 mt-1">{dashboardMetrics.totalSources}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">{language === 'hi' ? 'संचालन योग्य' : 'Operational'}</span>
          <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-300 mt-1">{dashboardMetrics.operationalSources}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs text-rose-600 dark:text-rose-400 font-medium">{language === 'hi' ? 'प्रतिबंधित / सलाहकार' : 'Restricted Sources'}</span>
          <div className="text-2xl font-bold text-rose-700 dark:text-rose-300 mt-1">{dashboardMetrics.restrictedSources}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs text-purple-600 dark:text-purple-400 font-medium">{language === 'hi' ? 'लंबित परीक्षण' : 'Pending Tests'}</span>
          <div className="text-2xl font-bold text-purple-700 dark:text-purple-300 mt-1">{dashboardMetrics.pendingTestsCount}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs text-rose-600 dark:text-rose-400 font-medium">{language === 'hi' ? 'असफल परीक्षण' : 'Failed Tests'}</span>
          <div className="text-2xl font-bold text-rose-700 dark:text-rose-300 mt-1">{dashboardMetrics.failedTestsCount}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs text-indigo-600 dark:text-indigo-400 font-medium">{language === 'hi' ? 'निरीक्षण लंबित' : 'Pending Inspections'}</span>
          <div className="text-2xl font-bold text-indigo-700 dark:text-indigo-300 mt-1">{dashboardMetrics.pendingInspectionsCount}</div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('sources')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${
              activeTab === 'sources'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {language === 'hi' ? 'जल स्रोत और टंकियाँ' : 'Water Sources & Tanks'}
          </button>
          <button
            onClick={() => setActiveTab('tests')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${
              activeTab === 'tests'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {language === 'hi' ? 'गुणवत्ता परीक्षण रिकॉर्ड' : 'Quality Test Records'} ({tests.length})
          </button>
        </div>

        <div className="flex items-center gap-3">
          {permissions.canManage && activeTab === 'sources' && (
            <button
              onClick={() => setShowRegisterModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              {language === 'hi' ? 'जल स्रोत रजिस्टर करें' : 'Register Source'}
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

      {/* Tab: Sources */}
      {activeTab === 'sources' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <input
                type="text"
                placeholder={language === 'hi' ? 'स्रोत कोड, नाम, स्थान खोजें...' : 'Search source code, name, location...'}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-800 dark:text-slate-100 w-72 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="ALL">All Statuses</option>
                <option value="Operational">Operational</option>
                <option value="Restricted / Boiling Advisory">Restricted / Boiling Advisory</option>
                <option value="Out of Service">Out of Service</option>
              </select>
            </div>
            <div className="text-xs text-slate-500">Showing {filteredSources.length} of {sources.length} sources</div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="p-4">Source Code / Name</th>
                  <th className="p-4">Category</th>
                  <th className="p-4">Location</th>
                  <th className="p-4">Operational Status</th>
                  <th className="p-4">Next Inspection</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm text-slate-700 dark:text-slate-300">
                {filteredSources.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">No water sources found.</td>
                  </tr>
                ) : (
                  filteredSources.map((src) => (
                    <tr key={src.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition">
                      <td className="p-4">
                        <div className="font-bold text-slate-900 dark:text-slate-100">{src.sourceCode} - {src.sourceName}</div>
                        <div className="text-xs text-slate-500">{src.department} {src.providerOrSupplier ? `(${src.providerOrSupplier})` : ''}</div>
                      </td>
                      <td className="p-4 text-xs font-semibold">{src.category}</td>
                      <td className="p-4 text-xs">
                        <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{src.location}</span>
                        </div>
                      </td>
                      <td className="p-4">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full text-xs font-semibold ${
                            src.operationalStatus === 'Operational'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}
                        >
                          {src.operationalStatus}
                        </span>
                      </td>
                      <td className="p-4 text-xs font-mono">{src.nextInspectionDate}</td>
                      <td className="p-4 text-right">
                        {permissions.canInspect && (
                          <button
                            onClick={() => {
                              setSelectedSourceId(src.id);
                              setShowTestModal(true);
                            }}
                            className="px-3 py-1.5 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900 text-blue-700 dark:text-blue-300 rounded-lg text-xs font-semibold transition"
                          >
                            {language === 'hi' ? 'नमूना परीक्षण' : 'Submit Lab Test'}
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

      {/* Tab: Tests */}
      {activeTab === 'tests' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-800 dark:text-slate-100">
            {language === 'hi' ? 'जल गुणवत्ता प्रयोगशाला परीक्षण और सत्यापन' : 'Water Quality Laboratory Tests & Verification'}
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {tests.length === 0 ? (
              <div className="p-8 text-center text-slate-400">No water quality tests recorded.</div>
            ) : (
              tests.map((tst) => (
                <div key={tst.id} className="p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-slate-900 dark:text-slate-100">{tst.testCode}</span>
                      <span className="text-xs font-mono px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded text-slate-600 dark:text-slate-400">
                        Source: {tst.sourceName}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          tst.status === 'Verified'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : tst.status === 'Failed'
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {tst.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">Lab: {tst.testingLaboratory} | Ref: {tst.labReportRef} | Sample: {tst.sampleNumber}</p>
                    <div className="flex flex-wrap gap-3 mt-1 text-xs">
                      {tst.parameters.map((p, idx) => (
                        <span key={idx} className="px-2 py-1 bg-slate-100 dark:bg-slate-800 rounded text-slate-700 dark:text-slate-300 font-mono">
                          {p.parameter}: {p.measuredValue} {p.unit} ({p.outcome})
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {tst.status !== 'Verified' && permissions.canVerify && (
                      <>
                        <button
                          onClick={() => handleVerifyTest(tst.id, true)}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold"
                        >
                          Verify & Approve
                        </button>
                        <button
                          onClick={() => handleVerifyTest(tst.id, false)}
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold"
                        >
                          Restrict / Fail
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Modal: Register Source */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">
                {language === 'hi' ? 'जल स्रोत या टंकी रजिस्टर करें' : 'Register Water Source or Storage Tank'}
              </h3>
              <button onClick={() => setShowRegisterModal(false)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleRegisterSource} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Source Code</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. WTR-SRC-004"
                    value={regCode}
                    onChange={(e) => setRegCode(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Source Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Rooftop Tank Block B"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Category</label>
                  <select
                    value={regCategory}
                    onChange={(e) => setRegCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  >
                    <option value="Municipal Supply">Municipal Supply</option>
                    <option value="Borewell / Groundwater">Borewell / Groundwater</option>
                    <option value="Storage Tank">Storage Tank</option>
                    <option value="Drinking Water Dispenser">Drinking Water Dispenser</option>
                    <option value="Filtration & Treatment System">Filtration & Treatment System</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Physical Location</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Roof Top"
                    value={regLocation}
                    onChange={(e) => setRegLocation(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Provider / Supplier</label>
                <input
                  type="text"
                  placeholder="e.g. Municipal Board"
                  value={regProvider}
                  onChange={(e) => setRegProvider(e.target.value)}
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
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold shadow-sm"
                >
                  Save Source
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Lab Test Submission */}
      {showTestModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">
                {language === 'hi' ? 'जल गुणवत्ता प्रयोगशाला परीक्षण दर्ज करें' : 'Submit Water Quality Lab Test'}
              </h3>
              <button onClick={() => setShowTestModal(false)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleCreateTest} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Sample Number</label>
                  <input
                    type="text"
                    required
                    placeholder="SMP-2026-990"
                    value={sampleNo}
                    onChange={(e) => setSampleNo(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Lab Report Reference</label>
                  <input
                    type="text"
                    required
                    placeholder="LAB-REP-1102"
                    value={labRef}
                    onChange={(e) => setLabRef(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Testing Laboratory</label>
                  <input
                    type="text"
                    required
                    value={labName}
                    onChange={(e) => setLabName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">pH Level</label>
                  <input
                    type="text"
                    required
                    value={phVal}
                    onChange={(e) => setPhVal(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="coliCheck"
                  checked={coliformPass}
                  onChange={(e) => setColiformPass(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <label htmlFor="coliCheck" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Coliform Bacteria Test Passed (0 CFU/100ml)
                </label>
              </div>
              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowTestModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold shadow-sm"
                >
                  Submit Lab Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
