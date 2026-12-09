import React, { useState, useMemo } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { AdrReactionType, AdrSeverity } from '../types/clinic';
import { daysBetweenIso } from '../lib/analyticsEngine';
import { resolveRecordBranchId } from '../lib/branchIsolation';
import { INGREDIENT_MAPPING_LIMITATION_NOTICE } from '../lib/allergySafety';
import { AddMedicineModal } from '../components/pharmacy/AddMedicineModal';
import {
  Search,
  Plus,
  Pill,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Package,
  PlusCircle,
  MinusCircle,
  X,
  ShieldAlert,
  ShieldCheck,
  FileWarning,
  Lock,
} from 'lucide-react';

interface PharmacyPageProps {
  onNewBill?: () => void;
}

export const PharmacyPage: React.FC<PharmacyPageProps> = ({ onNewBill }) => {
  const { t } = useLanguage();
  const { currentUser } = useAuth();
  const {
    medicines,
    medicineBatches,
    patients,
    prescriptions,
    consultations,
    dispensings,
    patientAllergies,
    adverseDrugReactions,
    activeBranchId,
    activeBranch,
    adjustMedicineStock,
    checkPrescriptionAllergiesForPatient,
    dispensePrescription,
    reportAdverseDrugReaction,
    getClinicToday,
  } = useData();
  const todayStr = getClinicToday();

  const getBranchUsableStock = (medicineId: string) =>
    medicineBatches
      .filter(
        (b) =>
          b.medicineId === medicineId &&
          resolveRecordBranchId(b.branchId) === activeBranchId &&
          !b.recalled &&
          !b.quarantined &&
          b.stock > 0
      )
      .reduce((sum, b) => sum + b.stock, 0);

  const [activeTab, setActiveTab] = useState<'catalogue' | 'dispensingSafety'>('catalogue');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'in_stock' | 'low_stock' | 'expiring'>('all');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [stockError, setStockError] = useState<string | null>(null);
  const [safetyNotice, setSafetyNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [dispensingBusyId, setDispensingBusyId] = useState<string | null>(null);

  // Quick ADR reporting modal linked to dispensing/batch/prescription
  const [isAdrModalOpen, setIsAdrModalOpen] = useState(false);
  const [adrPatientId, setAdrPatientId] = useState('');
  const [adrMedicine, setAdrMedicine] = useState('');
  const [adrBatch, setAdrBatch] = useState('');
  const [adrRxId, setAdrRxId] = useState('');
  const [adrRxRef, setAdrRxRef] = useState('');
  const [adrDispId, setAdrDispId] = useState('');
  const [adrDispRef, setAdrDispRef] = useState('');
  const [adrSeverity, setAdrSeverity] = useState<AdrSeverity>('Moderate');
  const [adrType, setAdrType] = useState<AdrReactionType>('Type B (Idiosyncratic / Allergic)');
  const [adrOnset, setAdrOnset] = useState(todayStr);
  const [adrDesc, setAdrDesc] = useState('');
  const [adrBusy, setAdrBusy] = useState(false);

  const canDispense =
    currentUser?.role === 'Admin' || currentUser?.role === 'Pharmacist';

  // Approved Rx ready for pharmacy safety review & dispensing
  const approvedRxOrders = useMemo(() => {
    const source =
      prescriptions.length > 0
        ? prescriptions.filter((rx) => rx.prescriptionStatus === 'Approved')
        : consultations
            .filter((c) => c.prescriptionStatus === 'Approved')
            .map((c) => ({
              id: c.id,
              rxNumber: `RX-${c.id.toUpperCase()}`,
              patientId: c.patientId,
              patientName: c.patientName,
              doctorName: c.doctorName,
              date: c.date,
              diagnosis: c.diagnosis,
              items: c.prescriptions,
              dispensingStatus: c.dispensingStatus || 'Pending',
              allergyWarningAcknowledgement: c.allergyWarningAcknowledgement,
              branchId: c.branchId,
            }));
    return source;
  }, [prescriptions, consultations]);

  // Filter logic
  const filteredMedicines = medicines.filter((med) => {
    const query = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !query ||
      med.name.toLowerCase().includes(query) ||
      med.genericName.toLowerCase().includes(query) ||
      med.batchNumber.toLowerCase().includes(query) ||
      med.manufacturer.toLowerCase().includes(query);

    const matchesCategory = selectedCategory === 'all' || med.category === selectedCategory;

    let matchesStock = true;
    if (stockFilter === 'low_stock') {
      matchesStock = med.stock <= med.reorderLevel;
    } else if (stockFilter === 'expiring') {
      matchesStock = daysBetweenIso(todayStr, med.expiryDate) <= 90;
    } else if (stockFilter === 'in_stock') {
      matchesStock = med.stock > med.reorderLevel;
    }

    return matchesSearch && matchesCategory && matchesStock;
  });

  const openAdrReportModal = (preset?: {
    patientId?: string;
    medicine?: string;
    batch?: string;
    rxId?: string;
    rxRef?: string;
    dispId?: string;
    dispRef?: string;
  }) => {
    setSafetyNotice(null);
    setAdrPatientId(preset?.patientId || patients[0]?.id || '');
    setAdrMedicine(preset?.medicine || medicines[0]?.name || '');
    setAdrBatch(preset?.batch || '');
    setAdrRxId(preset?.rxId || '');
    setAdrRxRef(preset?.rxRef || '');
    setAdrDispId(preset?.dispId || '');
    setAdrDispRef(preset?.dispRef || '');
    setAdrSeverity('Moderate');
    setAdrType('Type B (Idiosyncratic / Allergic)');
    setAdrOnset(todayStr);
    setAdrDesc('');
    setIsAdrModalOpen(true);
  };

  const handleQuickDispenseFirstMatched = async (rx: (typeof approvedRxOrders)[number]) => {
    setSafetyNotice(null);
    setDispensingBusyId(rx.id);
    try {
      const lines: Array<{ prescriptionItemIndex: number; medicineId: string; quantity: number }> = [];
      rx.items.forEach((item, idx) => {
        const lower = item.medicineName.toLowerCase();
        const matchMed = medicines.find(
          (m) =>
            (m.name.toLowerCase().includes(lower) || lower.includes(m.name.toLowerCase())) &&
            getBranchUsableStock(m.id) > 0
        );
        if (matchMed) {
          lines.push({
            prescriptionItemIndex: idx,
            medicineId: matchMed.id,
            quantity: 1,
          });
        }
      });
      if (lines.length === 0) {
        throw new Error(
          'No matching in-stock SKU at this branch matched the Rx medicine names. Use Dispense / Bill to pick batches manually.'
        );
      }
      const res = await dispensePrescription({
        prescriptionId: rx.id,
        lines,
        createInvoice: true,
        paymentMode: 'Pending',
        branchId: activeBranchId,
        idempotencyKey: `phm_disp_${rx.id}_${Date.now()}`,
      });
      setSafetyNotice({
        type: 'ok',
        text: `Dispensed ${res.dispensing.dispenseNumber} for ${rx.patientName}.`,
      });
    } catch (err: any) {
      setSafetyNotice({
        type: 'err',
        text: err?.message || 'Unable to dispense prescription.',
      });
    } finally {
      setDispensingBusyId(null);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.pharmacy.title}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.pharmacy.subtitle} · Catalogue Size: {medicines.length} SKUs · Active Branch: <span className="font-semibold text-teal-700 dark:text-teal-300">{activeBranch?.code || 'MAIN'}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => openAdrReportModal()}
            className="px-3.5 py-2 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <FileWarning className="w-3.5 h-3.5" />
            <span>Report Suspected ADR</span>
          </button>
          <button
            onClick={() => {
              const headers = ['Medicine ID', 'Name', 'Generic Name', 'Category', 'Manufacturer', 'Batch #', 'Expiry', 'MRP', 'Price', 'Stock', 'Reorder Level'];
              const rows = medicines.map((m) => [
                m.id,
                `"${m.name}"`,
                `"${m.genericName}"`,
                `"${m.category}"`,
                `"${m.manufacturer}"`,
                `"${m.batchNumber}"`,
                m.expiryDate,
                m.mrp,
                m.sellingPrice,
                m.stock,
                m.reorderLevel,
              ]);
              const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
              const encodedUri = encodeURI(csvContent);
              const link = document.createElement('a');
              link.setAttribute('href', encodedUri);
              link.setAttribute('download', `smartcare_pharmacy_stock_report_${Date.now()}.csv`);
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
            }}
            className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Export CSV Stock Report"
          >
            <Package className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            <span>Export Stock CSV</span>
          </button>
          {onNewBill && (
            <button
              onClick={onNewBill}
              className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Dispense / Bill</span>
            </button>
          )}
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="px-4 py-2 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.pharmacy.addMedicine}</span>
          </button>
        </div>
      </div>

      {/* View Switcher Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('catalogue')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'catalogue'
              ? 'bg-slate-900 dark:bg-teal-600 text-white'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          <Pill className="w-3.5 h-3.5" />
          <span>Medicine Stock &amp; Catalogue ({medicines.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('dispensingSafety')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'dispensingSafety'
              ? 'bg-slate-900 dark:bg-teal-600 text-white'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Rx Allergy Safety, Dispensing &amp; ADRs ({approvedRxOrders.length})</span>
        </button>
      </div>

      {safetyNotice && (
        <div
          className={`p-3 rounded-xl text-xs border flex items-center justify-between ${
            safetyNotice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{safetyNotice.text}</span>
          <button type="button" onClick={() => setSafetyNotice(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeTab === 'dispensingSafety' ? (
        <div className="space-y-5">
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <Lock className="w-4 h-4 text-teal-600 shrink-0" />
              <span>
                <strong>Pharmacist Safety Policy:</strong> Active patient allergies and Doctor warning acknowledgements are displayed prior to dispensing. Pharmacists cannot alter or remove Doctor-verified allergies.
              </span>
            </div>
            <span className="text-[11px] text-slate-500 italic">
              {INGREDIENT_MAPPING_LIMITATION_NOTICE}
            </span>
          </div>

          {/* Approved Rx Safety Review & Dispensing Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {approvedRxOrders.map((rx) => {
              const patAllergies = patientAllergies.filter(
                (a) =>
                  a.patientId === rx.patientId &&
                  a.status !== 'Ruled Out' &&
                  a.status !== 'Resolved or Inactive'
              );
              const patAdrs = adverseDrugReactions.filter(
                (r) => r.patientId === rx.patientId && r.resolutionStatus !== 'Not Confirmed'
              );
              const check = checkPrescriptionAllergiesForPatient(
                rx.patientId,
                rx.items.map((i) => i.medicineName)
              );
              return (
                <div
                  key={rx.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-teal-700 dark:text-teal-400">
                          {rx.rxNumber || rx.id}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold">
                          Dispensing: {rx.dispensingStatus || 'Pending'}
                        </span>
                        {check.hasWarnings && (
                          <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                            {check.warnings.length} Allergy Alert
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                        {rx.patientName}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        {rx.doctorName} · {rx.date} · Dx: {rx.diagnosis}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          openAdrReportModal({
                            patientId: rx.patientId,
                            medicine: rx.items[0]?.medicineName || '',
                            rxId: rx.id,
                            rxRef: rx.rxNumber || rx.id,
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-[11px] font-semibold cursor-pointer"
                      >
                        Report ADR
                      </button>
                      {canDispense && rx.dispensingStatus !== 'Fully Dispensed' && (
                        <button
                          type="button"
                          disabled={dispensingBusyId === rx.id}
                          onClick={() => void handleQuickDispenseFirstMatched(rx)}
                          className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {dispensingBusyId === rx.id ? 'Dispensing...' : 'Dispense Stock'}
                        </button>
                      )}
                    </div>
                  </div>

                  {patAllergies.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {patAllergies.map((a) => (
                        <span
                          key={a.id}
                          className={`px-2 py-0.5 rounded border text-[11px] ${
                            a.status === 'Doctor Verified'
                              ? 'bg-rose-100 border-rose-300 text-rose-900 font-semibold'
                              : 'bg-amber-50 border-amber-300 text-amber-900'
                          }`}
                        >
                          {a.substance} ({a.severity}) · {a.status}
                        </span>
                      ))}
                    </div>
                  )}

                  {check.hasWarnings && (
                    <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 space-y-1">
                      {check.warnings.map((w, wi) => (
                        <div key={wi} className="text-[11px] text-rose-900 dark:text-rose-200">
                          <strong>[{w.warningLevel === 'CRITICAL_DOCTOR_VERIFIED' ? 'CRITICAL' : w.severity}]</strong> {w.medicineName} ↔ {w.matchedSubstance} ({w.verificationStatus}) — {w.reportedReaction}
                        </div>
                      ))}
                    </div>
                  )}

                  {rx.allergyWarningAcknowledgement && (
                    <div className="p-2.5 rounded-lg bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 text-[11px] space-y-0.5">
                      <div className="font-bold text-teal-900 dark:text-teal-200 flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>
                          Doctor Override Acknowledgement ({rx.allergyWarningAcknowledgement.acknowledgedByDoctorName})
                        </span>
                      </div>
                      <div className="text-slate-700 dark:text-slate-300">
                        {rx.allergyWarningAcknowledgement.clinicalJustification}
                      </div>
                    </div>
                  )}

                  {patAdrs.length > 0 && (
                    <div className="text-[11px] text-purple-900 dark:text-purple-200 bg-purple-50 dark:bg-purple-950/30 border border-purple-200 rounded px-2.5 py-1.5">
                      <strong>Patient ADRs:</strong>{' '}
                      {patAdrs.map((r) => `${r.suspectedMedicine} (${r.severity} · ${r.resolutionStatus})`).join('; ')}
                    </div>
                  )}

                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                    {rx.items.map((item, idx) => (
                      <div key={idx} className="p-2 flex items-center justify-between text-[11px]">
                        <span className="font-semibold">{item.medicineName} ({item.dosage})</span>
                        <span className="font-mono text-slate-500">{item.frequency} · {item.duration}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Recent Dispensing Records with 1-Click Batch/Dispensing-Linked ADR Reporting */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Recent Pharmacy Dispensings ({dispensings.length})
            </h3>
            {dispensings.length === 0 ? (
              <p className="text-slate-500 py-4 text-center">No dispensing records logged yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 px-3">Dispense #</th>
                      <th className="py-2 px-3">Patient</th>
                      <th className="py-2 px-3">Medicines &amp; Batch</th>
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3 text-right">ADR Report</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {dispensings.slice(0, 15).map((d) => (
                      <tr key={d.id}>
                        <td className="py-2 px-3 font-mono font-semibold">{d.dispenseNumber || d.dispensingNumber || d.id}</td>
                        <td className="py-2 px-3 font-medium">{d.patientName}</td>
                        <td className="py-2 px-3 text-[11px] text-slate-600 dark:text-slate-300">
                          {d.items
                            .map((i) => `${i.medicineName}${i.batchNumber ? ` [Batch ${i.batchNumber}]` : ''}`)
                            .join(', ')}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-500">{d.date}</td>
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              openAdrReportModal({
                                patientId: d.patientId,
                                medicine: d.items[0]?.medicineName || '',
                                batch: d.items[0]?.batchNumber || '',
                                rxId: d.prescriptionId,
                                dispId: d.id,
                                dispRef: d.dispenseNumber || d.dispensingNumber || d.id,
                              })
                            }
                            className="px-2.5 py-1 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 text-[11px] font-semibold cursor-pointer"
                          >
                            Report Suspected ADR
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
      {/* Search, Stock status tabs & Category filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Search bar */}
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.pharmacy.searchPlaceholder}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Category Dropdown */}
          <div className="flex items-center gap-2">
            <select
              aria-label="Filter by category"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-hidden cursor-pointer"
            >
              <option value="all">All Drug Categories</option>
              <option value="Antibiotics">Antibiotics</option>
              <option value="Analgesics & Pain">Analgesics & Pain</option>
              <option value="Cardiovascular">Cardiovascular</option>
              <option value="Diabetes">Diabetes</option>
              <option value="Antacids & GI">Antacids & GI</option>
              <option value="Respiratory & Allergy">Respiratory & Allergy</option>
              <option value="Vitamins & Minerals">Vitamins & Minerals</option>
            </select>
          </div>
        </div>

        {/* Segmented stock filter tabs */}
        <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 overflow-x-auto">
          <button
            onClick={() => setStockFilter('all')}
            className={`px-3 py-1 text-xs rounded-md font-medium transition-colors cursor-pointer ${
              stockFilter === 'all'
                ? 'bg-slate-900 text-white dark:bg-teal-600'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            All Stock ({medicines.length})
          </button>
          <button
            onClick={() => setStockFilter('low_stock')}
            className={`px-3 py-1 text-xs rounded-md font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
              stockFilter === 'low_stock'
                ? 'bg-rose-600 text-white'
                : 'text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800'
            }`}
          >
            <AlertTriangle className="w-3 h-3" />
            <span>Low Stock (≤ Reorder)</span>
          </button>
          <button
            onClick={() => setStockFilter('expiring')}
            className={`px-3 py-1 text-xs rounded-md font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
              stockFilter === 'expiring'
                ? 'bg-amber-600 text-white'
                : 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800'
            }`}
          >
            <Clock className="w-3 h-3" />
            <span>Expiring Soon (&lt;90d)</span>
          </button>
          <button
            onClick={() => setStockFilter('in_stock')}
            className={`px-3 py-1 text-xs rounded-md font-medium transition-colors cursor-pointer ${
              stockFilter === 'in_stock'
                ? 'bg-slate-900 text-white dark:bg-teal-600'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            Optimal Stock
          </button>
        </div>
      </div>

      {stockError && (
        <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
          <span>{stockError}</span>
          <button type="button" onClick={() => setStockError(null)} className="text-rose-500">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Medicine Catalogue Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/75 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-semibold">
                <th className="py-3 px-4 font-semibold">{t.pharmacy.medicineName}</th>
                <th className="py-3 px-4 font-semibold">{t.pharmacy.category}</th>
                <th className="py-3 px-4 font-semibold">{t.pharmacy.manufacturer}</th>
                <th className="py-3 px-4 font-semibold">{t.pharmacy.batchNumber}</th>
                <th className="py-3 px-4 font-semibold">{t.pharmacy.expiryDate}</th>
                <th className="py-3 px-4 font-semibold">{t.pharmacy.sellingPrice}</th>
                <th className="py-3 px-4 font-semibold">{t.pharmacy.stock}</th>
                <th className="py-3 px-4 font-semibold text-right">Quick Stock Adjustment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredMedicines.map((med) => {
                const isLowStock = med.stock <= med.reorderLevel;
                const daysToExpiry = daysBetweenIso(todayStr, med.expiryDate);
                const isExpired = daysToExpiry < 0;
                const isExpiring = !isExpired && daysToExpiry <= 90;

                return (
                  <tr
                    key={med.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    {/* Name & Generic */}
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <span>{med.name}</span>
                        {med.prescriptionRequired && (
                          <span
                            title="Prescription Required"
                            className="text-[10px] font-mono font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950 px-1 rounded border border-rose-200 dark:border-rose-900"
                          >
                            Rx
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate max-w-xs">
                        {med.genericName}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {med.rackLocation} · {med.unit}
                      </div>
                    </td>

                    {/* Category */}
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {med.category}
                    </td>

                    {/* Manufacturer */}
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                      {med.manufacturer}
                    </td>

                    {/* Batch Number */}
                    <td className="py-3 px-4 font-mono font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {med.batchNumber}
                    </td>

                    {/* Expiry Date */}
                    <td className="py-3 px-4 font-mono whitespace-nowrap">
                      <span
                        className={
                          isExpired
                            ? 'text-rose-600 dark:text-rose-400 font-bold'
                            : isExpiring
                              ? 'text-amber-600 dark:text-amber-400 font-semibold'
                              : 'text-slate-600 dark:text-slate-400'
                        }
                      >
                        {med.expiryDate}
                      </span>
                      {isExpired && (
                        <span className="ml-1.5 text-[10px] px-1 rounded bg-rose-50 dark:bg-rose-950 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
                          Expired
                        </span>
                      )}
                    </td>

                    {/* Pricing */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono font-bold text-slate-900 dark:text-white">
                        ₹{med.sellingPrice.toFixed(2)}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">
                        MRP: ₹{med.mrp.toFixed(2)}
                      </div>
                    </td>

                    {/* Stock Count */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono font-bold tabular-nums text-xs ${
                            isLowStock
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {getBranchUsableStock(med.id)}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          / {med.stock} net
                        </span>
                        {isLowStock && (
                          <span className="text-[10px] text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950 px-1 rounded border border-rose-200">
                            Low
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        Branch {activeBranch?.code || 'MAIN'} · Min: {med.reorderLevel}
                      </div>
                    </td>

                    {/* Quick Adjust Buttons */}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700">
                        <button
                          onClick={async () => {
                            setStockError(null);
                            try {
                              await adjustMedicineStock(med.id, -1);
                            } catch (err: unknown) {
                              setStockError(
                                err instanceof Error ? err.message : 'Stock adjustment failed'
                              );
                            }
                          }}
                          disabled={med.stock <= 0}
                          title="Dispense 1 unit"
                          className="p-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 hover:bg-white dark:hover:bg-slate-700 rounded disabled:opacity-40"
                        >
                          <MinusCircle className="w-3.5 h-3.5" />
                        </button>
                        <span className="font-mono text-[11px] px-1.5 text-slate-700 dark:text-slate-300">
                          {med.stock}
                        </span>
                        <button
                          onClick={async () => {
                            setStockError(null);
                            try {
                              await adjustMedicineStock(med.id, 10);
                            } catch (err: unknown) {
                              setStockError(
                                err instanceof Error ? err.message : 'Stock adjustment failed'
                              );
                            }
                          }}
                          title="Restock +10 units"
                          className="p-1 text-slate-600 dark:text-slate-400 hover:text-teal-600 hover:bg-white dark:hover:bg-slate-700 rounded"
                        >
                          <PlusCircle className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Empty state */}
        {filteredMedicines.length === 0 && (
          <div className="py-12 px-4 text-center">
            <Pill className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
            <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {t.common.emptyTitle}
            </h4>
            <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
              No medicines match your search filters. Add a new drug formulation to the catalogue.
            </p>
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="mt-4 px-3 py-1.5 text-xs bg-slate-900 dark:bg-teal-600 text-white rounded-lg font-medium inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.pharmacy.addMedicine}</span>
            </button>
          </div>
        )}
      </div>
        </>
      )}

      {/* Pharmacy Suspected ADR Reporting Modal */}
      {isAdrModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-xs my-6">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-rose-50/70 dark:bg-rose-950/30">
              <div className="flex items-center gap-2">
                <FileWarning className="w-5 h-5 text-rose-600" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Report Suspected Adverse Drug Reaction (Pharmacy)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Links suspected reaction to medicine, batch #, dispensing, or Rx for Doctor review.
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setIsAdrModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setAdrBusy(true);
                setSafetyNotice(null);
                try {
                  const created = await reportAdverseDrugReaction({
                    patientId: adrPatientId,
                    suspectedMedicine: adrMedicine,
                    suspectedBatchNumber: adrBatch || undefined,
                    prescriptionId: adrRxId || undefined,
                    prescriptionReference: adrRxRef || undefined,
                    dispensingId: adrDispId || undefined,
                    dispensingReference: adrDispRef || undefined,
                    reactionType: adrType,
                    severity: adrSeverity,
                    reportedOnsetDate: adrOnset,
                    reactionDescription: adrDesc,
                  });
                  setIsAdrModalOpen(false);
                  setSafetyNotice({
                    type: 'ok',
                    text: `Reported ADR ${created.adrReference} for ${created.patientName}. Sent to Doctor review queue (not auto-verified as allergy).`,
                  });
                } catch (err: any) {
                  setSafetyNotice({ type: 'err', text: err?.message || 'Failed to report ADR.' });
                } finally {
                  setAdrBusy(false);
                }
              }}
              className="p-5 space-y-3"
            >
              <div>
                <label className="block font-semibold mb-1">Patient *</label>
                <select
                  required
                  value={adrPatientId}
                  onChange={(e) => setAdrPatientId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.patientId})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Suspected Medicine *</label>
                  <input
                    type="text"
                    required
                    value={adrMedicine}
                    onChange={(e) => setAdrMedicine(e.target.value)}
                    placeholder="Medicine name"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Batch Number (Optional)</label>
                  <input
                    type="text"
                    value={adrBatch}
                    onChange={(e) => setAdrBatch(e.target.value)}
                    placeholder="e.g. B-2026-04"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Severity *</label>
                  <select
                    value={adrSeverity}
                    onChange={(e) => setAdrSeverity(e.target.value as AdrSeverity)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="Mild">Mild</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Severe">Severe</option>
                    <option value="Life-Threatening">Life-Threatening</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Reaction Type</label>
                  <select
                    value={adrType}
                    onChange={(e) => setAdrType(e.target.value as AdrReactionType)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="Type B (Idiosyncratic / Allergic)">Type B (Idiosyncratic / Allergic)</option>
                    <option value="Type A (Dose-dependent / Predictable)">Type A (Dose-dependent / Predictable)</option>
                    <option value="Type C (Chronic / Long-term)">Type C (Chronic / Long-term)</option>
                    <option value="Type D (Delayed)">Type D (Delayed)</option>
                    <option value="Unknown">Unknown</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Onset Date *</label>
                  <input
                    type="date"
                    required
                    value={adrOnset}
                    onChange={(e) => setAdrOnset(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>
              {(adrDispRef || adrRxRef) && (
                <div className="p-2 rounded bg-slate-50 dark:bg-slate-800 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                  Linked Ref: {adrDispRef ? `Dispensing ${adrDispRef}` : ''} {adrRxRef ? `· Rx ${adrRxRef}` : ''}
                </div>
              )}
              <div>
                <label className="block font-semibold mb-1">Reaction Description *</label>
                <textarea
                  rows={3}
                  required
                  minLength={5}
                  value={adrDesc}
                  onChange={(e) => setAdrDesc(e.target.value)}
                  placeholder="Describe observed symptoms, timing after dispensing, and batch details..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setIsAdrModalOpen(false)} className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adrBusy}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {adrBusy ? 'Submitting...' : 'Submit Suspected ADR'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Medicine Modal */}
      <AddMedicineModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
      />
    </div>
  );
};
