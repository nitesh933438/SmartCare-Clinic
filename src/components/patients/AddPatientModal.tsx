import React, { useState, useRef, useEffect } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useData } from '../../context/DataContext';
import { Gender, BloodGroup, Patient } from '../../types/clinic';
import { X, UserPlus, AlertCircle, Check, AlertTriangle, ExternalLink } from 'lucide-react';

interface AddPatientModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (patient: Patient) => void;
  onSelectExisting?: (patient: Patient) => void;
}

const createPatientIdemKey = () =>
  `pat_idem_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

export const AddPatientModal: React.FC<AddPatientModalProps> = ({
  isOpen,
  onClose,
  onCreated,
  onSelectExisting,
}) => {
  const { t } = useLanguage();
  const { addPatient, checkDuplicatePatient } = useData();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+91 ');
  const [age, setAge] = useState<number | ''>('');
  const [gender, setGender] = useState<Gender>('Male');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('B+');
  const [address, setAddress] = useState('');
  const [allergiesText, setAllergiesText] = useState('');
  const [chronicText, setChronicText] = useState('');
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyRelation, setEmergencyRelation] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const isSubmittingRef = useRef(false);
  const idempotencyKeyRef = useRef<string>(createPatientIdemKey());

  // Duplicate warning modal state
  const [duplicatePatient, setDuplicatePatient] = useState<Patient | null>(null);
  const [showDuplicateWarning, setShowDuplicateWarning] = useState(false);

  useEffect(() => {
    if (isOpen) {
      idempotencyKeyRef.current = createPatientIdemKey();
      setError(null);
      setIsSaving(false);
      isSubmittingRef.current = false;
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSaving, onClose]);

  if (!isOpen) return null;

  const performRegistration = async () => {
    if (isSubmittingRef.current || isSaving) return;
    isSubmittingRef.current = true;
    setIsSaving(true);
    setError(null);
    const allergies = allergiesText
      ? allergiesText.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    const chronic = chronicText
      ? chronicText.split(',').map((s) => s.trim()).filter(Boolean)
      : [];

    try {
      const newPat = await addPatient({
        name: name.trim(),
        phone: phone.trim(),
        age: Number(age),
        gender,
        bloodGroup,
        address: address.trim() || 'Residential address not specified',
        allergies,
        chronicConditions: chronic,
        emergencyContact: {
          name: emergencyName.trim() || 'Not specified',
          relationship: emergencyRelation.trim() || 'Family',
          phone: emergencyPhone.trim() || phone.trim(),
        },
        idempotencyKey: idempotencyKeyRef.current,
      });

      idempotencyKeyRef.current = createPatientIdemKey();
      if (onCreated) onCreated(newPat);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Error creating patient record');
    } finally {
      isSubmittingRef.current = false;
      setIsSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current || isSaving) return;
    if (!name.trim()) {
      setError('Patient name is required');
      return;
    }
    if (!phone.trim() || phone.trim() === '+91') {
      setError('A valid contact phone number is required');
      return;
    }
    if (age === '' || Number(age) <= 0) {
      setError('Please provide a valid age');
      return;
    }

    // Check duplicate phone number (never auto-merges on similar names alone)
    const existing = checkDuplicatePatient(phone, name);
    if (existing && !showDuplicateWarning) {
      setDuplicatePatient(existing);
      setShowDuplicateWarning(true);
      return;
    }

    await performRegistration();
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.patients.addPatient}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden my-8 animate-in fade-in zoom-in-95 relative"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/50 dark:bg-slate-800/40">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
              <UserPlus className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                {t.patients.addPatient}
              </h3>
              <p className="text-xs text-slate-500 truncate">
                Register new OPD patient in clinic directory
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Duplicate Review Warning Modal overlay if triggered */}
        {showDuplicateWarning && duplicatePatient && (
          <div className="absolute inset-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm p-6 flex flex-col justify-center items-center text-center animate-in fade-in">
            <div className="w-12 h-12 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-3">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h4 className="text-base font-bold text-slate-900 dark:text-white mb-1">
              Potential Duplicate Patient Found
            </h4>
            <p className="text-xs text-slate-500 max-w-md mb-4">
              A patient with phone number <strong className="font-mono">{duplicatePatient.phone}</strong> is already registered in SmartCare Clinic:
            </p>

            <div className="p-3.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-left w-full max-w-md text-xs space-y-1 mb-6">
              <div className="font-bold text-slate-900 dark:text-white flex items-center justify-between">
                <span>
                  {duplicatePatient.name} ({duplicatePatient.patientId})
                </span>
                {duplicatePatient.status === 'Archived' && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px]">
                    Archived
                  </span>
                )}
              </div>
              <div className="text-slate-500">
                Age: {duplicatePatient.age} · Gender: {duplicatePatient.gender} · Blood Group: {duplicatePatient.bloodGroup}
              </div>
              <div className="text-slate-500 font-mono">
                Registered: {duplicatePatient.registrationDate} · Last Visit: {duplicatePatient.lastVisit}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full max-w-md">
              <button
                type="button"
                onClick={() => {
                  setShowDuplicateWarning(false);
                  if (onSelectExisting) onSelectExisting(duplicatePatient);
                  onClose();
                }}
                className="w-full py-2 px-4 bg-teal-600 hover:bg-teal-500 text-white rounded-lg font-medium text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Open Existing Profile &amp; Record Visit</span>
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => {
                  setShowDuplicateWarning(false);
                  performRegistration();
                }}
                className="w-full py-2 px-4 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg font-medium text-xs cursor-pointer disabled:opacity-50"
              >
                Register as Separate Record
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowDuplicateWarning(false)}
              className="mt-3 text-xs text-slate-400 hover:underline cursor-pointer"
            >
              Cancel &amp; Edit Details
            </button>
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Full Name & Phone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t.patients.name} *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Vikram Malhotra"
                className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t.patients.phone} *
              </label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98200 00000"
                className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
              />
            </div>
          </div>

          {/* Age, Gender, Blood Group */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t.patients.age} *
              </label>
              <input
                type="number"
                min="0"
                max="125"
                required
                value={age}
                onChange={(e) => setAge(e.target.value === '' ? '' : Number(e.target.value))}
                placeholder="42"
                className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t.patients.gender}
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as Gender)}
                className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t.patients.bloodGroup}
              </label>
              <select
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
                className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
              >
                <option value="A+">A+</option>
                <option value="A-">A-</option>
                <option value="B+">B+</option>
                <option value="B-">B-</option>
                <option value="AB+">AB+</option>
                <option value="AB-">AB-</option>
                <option value="O+">O+</option>
                <option value="O-">O-</option>
                <option value="Unknown">Unknown</option>
              </select>
            </div>
          </div>

          {/* Address */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {t.patients.address}
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Flat / House No, Street, Locality, City"
              className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
            />
          </div>

          {/* Clinical Alerts: Allergies & Chronic */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t.patients.allergies} (comma separated)
              </label>
              <input
                type="text"
                value={allergiesText}
                onChange={(e) => setAllergiesText(e.target.value)}
                placeholder="e.g. Penicillin, Sulfa, NSAIDs"
                className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Chronic Conditions
              </label>
              <input
                type="text"
                value={chronicText}
                onChange={(e) => setChronicText(e.target.value)}
                placeholder="e.g. Hypertension, Type 2 DM"
                className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Emergency Contact */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-2">
              {t.patients.emergencyContact}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                aria-label="Emergency contact name"
                value={emergencyName}
                onChange={(e) => setEmergencyName(e.target.value)}
                placeholder="Contact Name"
                className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
              <input
                type="text"
                aria-label="Emergency contact relationship"
                value={emergencyRelation}
                onChange={(e) => setEmergencyRelation(e.target.value)}
                placeholder="Relationship (e.g. Spouse)"
                className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
              <input
                type="text"
                aria-label="Emergency contact mobile"
                value={emergencyPhone}
                onChange={(e) => setEmergencyPhone(e.target.value)}
                placeholder="Emergency Mobile"
                className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
              />
            </div>
          </div>

          {/* Actions */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer disabled:opacity-50"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 rounded-lg shadow-xs cursor-pointer disabled:opacity-60 flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Registering...' : t.patients.addPatient}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
