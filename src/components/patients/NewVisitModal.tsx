import React, { useState, useRef, useEffect } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useData } from '../../context/DataContext';
import { useAuth } from '../../context/AuthContext';
import { Patient, Consultation } from '../../types/clinic';
import { X, Heart, Check, AlertCircle, Stethoscope } from 'lucide-react';

interface NewVisitModalProps {
  patient: Patient | null;
  isOpen: boolean;
  onClose: () => void;
  onVisitCreated?: (visit: Consultation) => void;
}

const createVisitIdemKey = () =>
  `visit_idem_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

export const NewVisitModal: React.FC<NewVisitModalProps> = ({
  patient,
  isOpen,
  onClose,
  onVisitCreated,
}) => {
  const { t } = useLanguage();
  const { currentUser } = useAuth();
  const { addPatientVisit, doctors } = useData();
  const activeDoctors = doctors.filter((d) => d.active);
  const rosterDoctors = activeDoctors.length > 0 ? activeDoctors : doctors;

  const [doctorName, setDoctorName] = useState(rosterDoctors[0]?.name || '');
  const [chiefComplaints, setChiefComplaints] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [followUpDays, setFollowUpDays] = useState(7);

  // Vitals
  const [bp, setBp] = useState('120/80');
  const [pulse, setPulse] = useState<number | ''>(78);
  const [temp, setTemp] = useState<number | ''>(98.6);
  const [weight, setWeight] = useState<number | ''>(70);
  const [spo2, setSpo2] = useState<number | ''>(98);

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const isSubmittingRef = useRef(false);
  const idempotencyKeyRef = useRef<string>(createVisitIdemKey());

  useEffect(() => {
    if (isOpen) {
      idempotencyKeyRef.current = createVisitIdemKey();
      setError(null);
      setLoading(false);
      isSubmittingRef.current = false;
    }
  }, [isOpen, patient?.id]);

  if (!isOpen || !patient) return null;

  const isArchived = patient.status === 'Archived';
  const matchedDoc = rosterDoctors.find((d) => d.name === doctorName);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current || loading) return;
    if (isArchived) {
      setError('Cannot record a new visit for an Archived patient. Reactivate the patient profile first.');
      return;
    }
    if (!diagnosis.trim() || !chiefComplaints.trim()) {
      setError('Please provide chief complaints and preliminary diagnosis.');
      return;
    }

    isSubmittingRef.current = true;
    setLoading(true);
    setError(null);

    try {
      const newVisit = await addPatientVisit({
        patientId: patient.id,
        patientName: patient.name,
        doctorId: matchedDoc?.id,
        doctorName: doctorName,
        vitals: {
          bloodPressure: bp.trim() || '120/80',
          pulse: Number(pulse) || 75,
          temperature: Number(temp) || 98.6,
          weight: Number(weight) || 65,
          spo2: Number(spo2) || 98,
        },
        chiefComplaints: chiefComplaints.trim(),
        diagnosis: diagnosis.trim(),
        clinicalNotes: clinicalNotes.trim() || 'No additional notes provided.',
        followUpDays: Number(followUpDays) || 7,
        prescriptions: [],
        prescriptionStatus: currentUser?.role === 'Doctor' ? 'Approved' : 'Draft',
        idempotencyKey: idempotencyKeyRef.current,
      });

      idempotencyKeyRef.current = createVisitIdemKey();
      setLoading(false);
      isSubmittingRef.current = false;
      if (onVisitCreated) onVisitCreated(newVisit);
      onClose();
    } catch (err: any) {
      setLoading(false);
      isSubmittingRef.current = false;
      setError(err?.message || 'Failed to record repeat visit.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden my-6 animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950 text-teal-600 dark:text-teal-400 flex items-center justify-center">
              <Stethoscope className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Record New Repeat Visit
              </h3>
              <p className="text-xs text-slate-500">
                Patient: <strong className="text-slate-800 dark:text-slate-200">{patient.name}</strong> ({patient.patientId})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Attending Doctor */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Attending Doctor / Physician *
            </label>
            <select
              value={doctorName}
              onChange={(e) => setDoctorName(e.target.value)}
              className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
            >
              {rosterDoctors.map((doc) => (
                <option key={doc.id} value={doc.name}>
                  {doc.name} ({doc.specialization || doc.department})
                </option>
              ))}
            </select>
          </div>

          {/* Vitals Section */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-3">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
              <Heart className="w-3.5 h-3.5 text-teal-600" /> Vitals Measurement
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">BP (mmHg)</label>
                <input
                  type="text"
                  required
                  value={bp}
                  onChange={(e) => setBp(e.target.value)}
                  placeholder="120/80"
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Pulse (bpm)</label>
                <input
                  type="number"
                  required
                  value={pulse}
                  onChange={(e) => setPulse(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="78"
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Temp (°F)</label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={temp}
                  onChange={(e) => setTemp(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="98.6"
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Weight (kg)</label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={weight}
                  onChange={(e) => setWeight(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="70"
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">SpO₂ (%)</label>
                <input
                  type="number"
                  required
                  value={spo2}
                  onChange={(e) => setSpo2(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="98"
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md font-mono"
                />
              </div>
            </div>
          </div>

          {/* Chief Complaints & Diagnosis */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Chief Complaints *
              </label>
              <textarea
                rows={2}
                required
                value={chiefComplaints}
                onChange={(e) => setChiefComplaints(e.target.value)}
                placeholder="e.g. Persistent dry cough for 3 days, mild fatigue"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Preliminary Diagnosis *
              </label>
              <textarea
                rows={2}
                required
                value={diagnosis}
                onChange={(e) => setDiagnosis(e.target.value)}
                placeholder="e.g. Acute upper respiratory tract infection"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Clinical Notes & Follow up */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Doctor Examination Notes
              </label>
              <input
                type="text"
                value={clinicalNotes}
                onChange={(e) => setClinicalNotes(e.target.value)}
                placeholder="Lungs clear, throat congested. Advised hydration."
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Follow-up (Days)
              </label>
              <input
                type="number"
                min="0"
                value={followUpDays}
                onChange={(e) => setFollowUpDays(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
              />
            </div>
          </div>

          {/* Actions */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 rounded-lg shadow-xs cursor-pointer disabled:opacity-70 flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{loading ? 'Recording...' : 'Save Repeat Visit'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
