import React, { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { Consultation } from '../types/clinic';
import { PrescriptionPrintModal } from '../components/consultations/PrescriptionPrintModal';
import {
  Stethoscope,
  Plus,
  Search,
  Activity,
  Heart,
  Calendar,
  FileText,
  User,
  X,
  Check,
  Printer,
  ShieldCheck,
  Trash2,
} from 'lucide-react';

interface ConsultationsPageProps {
  onPrescribe?: (consultation: Consultation) => void;
}

export const ConsultationsPage: React.FC<ConsultationsPageProps> = ({ onPrescribe }) => {
  const { t } = useLanguage();
  const { consultations, patients, addConsultation, medicines } = useData();
  const { currentUser } = useAuth();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedConsultation, setSelectedConsultation] = useState<Consultation | null>(
    consultations[0] || null
  );
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // Form state for new consultation & prescription builder
  const [patientId, setPatientId] = useState(patients[0]?.id || '');
  const [doctorName, setDoctorName] = useState(currentUser?.name || 'Dr. Rajesh Sharma');
  const [bp, setBp] = useState('120/80');
  const [pulse, setPulse] = useState(76);
  const [temp, setTemp] = useState(98.6);
  const [weight, setWeight] = useState(70);
  const [spo2, setSpo2] = useState(98);
  const [chiefComplaints, setChiefComplaints] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [notes, setNotes] = useState('');
  const [followUpDays, setFollowUpDays] = useState(7);

  // Multi-item prescription builder rows
  const [rxRows, setRxRows] = useState([
    {
      medicineName: 'Augmentin 625 Duo',
      dosage: '625mg',
      frequency: '1-0-1 (After Food)',
      duration: '5 Days',
      instructions: 'Take with plenty of water',
    },
  ]);

  const addRxRow = () => {
    setRxRows((prev) => [
      ...prev,
      {
        medicineName: 'Paracetamol 650',
        dosage: '650mg',
        frequency: '1-0-1 (As Needed)',
        duration: '3 Days',
        instructions: 'For fever above 100°F',
      },
    ]);
  };

  const removeRxRow = (index: number) => {
    setRxRows((prev) => prev.filter((_, i) => i !== index));
  };

  const filtered = consultations.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    return (
      !q ||
      c.patientName.toLowerCase().includes(q) ||
      c.diagnosis.toLowerCase().includes(q) ||
      c.doctorName.toLowerCase().includes(q)
    );
  });

  const handleCreateConsultation = async (e: React.FormEvent) => {
    e.preventDefault();
    const pat = patients.find((p) => p.id === patientId);
    if (!pat) return;

    try {
      const newCons = await addConsultation({
        appointmentId: `apt-auto-${Date.now()}`,
        patientId: pat.id,
        patientName: pat.name,
        doctorName,
        vitals: {
          bloodPressure: bp,
          pulse: Number(pulse),
          temperature: Number(temp),
          weight: Number(weight),
          spo2: Number(spo2),
        },
        chiefComplaints: chiefComplaints || 'Routine outpatient follow-up',
        diagnosis: diagnosis || 'General Clinical Review',
        clinicalNotes: notes || 'Advised healthy lifestyle and prescribed medication.',
        followUpDays: Number(followUpDays) || 7,
        prescriptions: rxRows,
      });

      setSelectedConsultation(newCons);
      setIsNewModalOpen(false);
      setIsPrintModalOpen(true);
      if (onPrescribe) onPrescribe(newCons);
    } catch (err) {
      console.error('Error saving consultation:', err);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.nav.consultations} & Digital Prescriptions
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Electronic Medical Records, Vitals, and Doctor-Approved Rx Builder
          </p>
        </div>

        <button
          onClick={() => setIsNewModalOpen(true)}
          className="px-4 py-2 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-2 shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Consultation & Prescription</span>
        </button>
      </div>

      {/* Main Grid: Left Consultation List, Right Detail Note */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left List */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search diagnosis or patient..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-2 max-h-[600px] overflow-y-auto">
            {filtered.map((c) => {
              const isSelected = selectedConsultation?.id === c.id;
              return (
                <div
                  key={c.id}
                  onClick={() => setSelectedConsultation(c)}
                  className={`p-3 rounded-lg border text-xs cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-teal-50/60 dark:bg-teal-950/40 border-teal-600 dark:border-teal-700'
                      : 'bg-white dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {c.patientName}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">{c.date}</span>
                  </div>
                  <div className="text-[11px] font-medium text-teal-700 dark:text-teal-400 truncate">
                    {c.diagnosis}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-1">
                    {c.doctorName} · BP {c.vitals.bloodPressure}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Active Clinical Note */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-xs">
          {selectedConsultation ? (
            <div className="space-y-5">
              {/* Header */}
              <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
                <div>
                  <span className="text-[10px] uppercase font-bold text-teal-600 tracking-wider">
                    OPD Clinical Encounter & Approved Rx
                  </span>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                    {selectedConsultation.patientName}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Attending: {selectedConsultation.doctorName} · Date: {selectedConsultation.date}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIsPrintModalOpen(true)}
                    className="px-3 py-1.5 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Prescription (A4)</span>
                  </button>
                </div>
              </div>

              {/* Vitals Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 font-mono text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 block">Blood Pressure</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {selectedConsultation.vitals.bloodPressure}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Pulse Rate</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {selectedConsultation.vitals.pulse} bpm
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Body Temp</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {selectedConsultation.vitals.temperature}°F
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Weight</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {selectedConsultation.vitals.weight} kg
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">SpO2 Oxygen</span>
                  <span className="font-bold text-teal-600 dark:text-teal-400">
                    {selectedConsultation.vitals.spo2}%
                  </span>
                </div>
              </div>

              {/* Complaints & Diagnosis */}
              <div className="space-y-3 text-xs">
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    Chief Complaints & History
                  </span>
                  <p className="text-slate-800 dark:text-slate-200">
                    {selectedConsultation.chiefComplaints}
                  </p>
                </div>

                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    Clinical Impression / Diagnosis
                  </span>
                  <p className="font-bold text-sm text-slate-900 dark:text-white">
                    {selectedConsultation.diagnosis}
                  </p>
                </div>

                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    Clinical Management & Lifestyle Advice
                  </span>
                  <p className="text-slate-700 dark:text-slate-300">
                    {selectedConsultation.clinicalNotes}
                  </p>
                </div>
              </div>

              {/* Prescribed Medications */}
              <div className="pt-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-2">
                  Prescription Orders (Rx)
                </span>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden text-xs">
                  {selectedConsultation.prescriptions.map((rx, idx) => (
                    <div key={idx} className="p-3 flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {rx.medicineName}{' '}
                          <span className="font-mono text-slate-400">({rx.dosage})</span>
                        </div>
                        <div className="text-[11px] text-slate-500">{rx.instructions}</div>
                      </div>
                      <div className="text-right font-mono text-[11px] text-teal-700 dark:text-teal-400 font-medium">
                        {rx.frequency} · {rx.duration}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="py-20 text-center text-slate-400 text-xs">
              Select a clinical encounter from the left or log a new note.
            </div>
          )}
        </div>
      </div>

      {/* New Consultation & Prescription Builder Modal */}
      {isNewModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl p-6 my-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950 text-teal-600 flex items-center justify-center">
                  <Stethoscope className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    OPD Consultation & Digital Prescription Builder
                  </h3>
                  <p className="text-xs text-slate-500">Phase 5 Clinical Notes & Doctor Approval</p>
                </div>
              </div>
              <button
                onClick={() => setIsNewModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateConsultation} className="space-y-4 text-xs max-h-[70vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Patient *</label>
                  <select
                    value={patientId}
                    onChange={(e) => setPatientId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  >
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.patientId})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Attending Doctor *</label>
                  <input
                    type="text"
                    value={doctorName}
                    onChange={(e) => setDoctorName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Vitals row */}
              <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                <span className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider text-[10px] block">
                  Latest Vitals Measurement
                </span>
                <div className="grid grid-cols-5 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">BP</label>
                    <input
                      type="text"
                      value={bp}
                      onChange={(e) => setBp(e.target.value)}
                      className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Pulse</label>
                    <input
                      type="number"
                      value={pulse}
                      onChange={(e) => setPulse(Number(e.target.value))}
                      className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Temp (°F)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={temp}
                      onChange={(e) => setTemp(Number(e.target.value))}
                      className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Weight (kg)</label>
                    <input
                      type="number"
                      value={weight}
                      onChange={(e) => setWeight(Number(e.target.value))}
                      className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">SpO2 (%)</label>
                    <input
                      type="number"
                      value={spo2}
                      onChange={(e) => setSpo2(Number(e.target.value))}
                      className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border rounded font-mono"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Chief Complaints *</label>
                <input
                  type="text"
                  required
                  value={chiefComplaints}
                  onChange={(e) => setChiefComplaints(e.target.value)}
                  placeholder="e.g. Occasional morning headaches, high blood pressure"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Diagnosis (Provisional / Confirmed) *</label>
                <input
                  type="text"
                  required
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                  placeholder="e.g. Essential Stage 1 Hypertension"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg font-bold"
                />
              </div>

              {/* Prescription Builder Rows */}
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider text-[11px]">
                    Prescription Builder (Rx)
                  </span>
                  <button
                    type="button"
                    onClick={addRxRow}
                    className="text-xs text-teal-600 dark:text-teal-400 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Medicine
                  </button>
                </div>

                <div className="space-y-2">
                  {rxRows.map((rx, idx) => (
                    <div key={idx} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800 dark:text-slate-200">Medicine #{idx + 1}</span>
                        {rxRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeRxRow(idx)}
                            className="text-rose-500 hover:text-rose-700 p-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <input
                          type="text"
                          required
                          value={rx.medicineName}
                          onChange={(e) => {
                            const val = e.target.value;
                            setRxRows((prev) => prev.map((item, i) => i === idx ? { ...item, medicineName: val } : item));
                          }}
                          placeholder="Medicine Name"
                          className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border rounded"
                        />
                        <input
                          type="text"
                          required
                          value={rx.dosage}
                          onChange={(e) => {
                            const val = e.target.value;
                            setRxRows((prev) => prev.map((item, i) => i === idx ? { ...item, dosage: val } : item));
                          }}
                          placeholder="Strength (e.g. 500mg)"
                          className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border rounded"
                        />
                        <input
                          type="text"
                          required
                          value={rx.frequency}
                          onChange={(e) => {
                            const val = e.target.value;
                            setRxRows((prev) => prev.map((item, i) => i === idx ? { ...item, frequency: val } : item));
                          }}
                          placeholder="Frequency (1-0-1)"
                          className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border rounded"
                        />
                        <input
                          type="text"
                          required
                          value={rx.duration}
                          onChange={(e) => {
                            const val = e.target.value;
                            setRxRows((prev) => prev.map((item, i) => i === idx ? { ...item, duration: val } : item));
                          }}
                          placeholder="Duration (5 Days)"
                          className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border rounded"
                        />
                      </div>
                      <input
                        type="text"
                        value={rx.instructions}
                        onChange={(e) => {
                          const val = e.target.value;
                          setRxRows((prev) => prev.map((item, i) => i === idx ? { ...item, instructions: val } : item));
                        }}
                        placeholder="Instructions (e.g. Take after food with warm water)"
                        className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border rounded text-[11px]"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Clinical Notes & Advice</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Low sodium diet advised. Regular BP monitoring."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(false)}
                  className="px-4 py-2 font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-semibold text-white bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 rounded-lg shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-4 h-4 text-teal-300" />
                  <span>Save & Approve Prescription</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Prescription Modal */}
      <PrescriptionPrintModal
        consultation={selectedConsultation}
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        onApprove={() => {
          setIsPrintModalOpen(false);
        }}
      />
    </div>
  );
};
