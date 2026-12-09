import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { Appointment, AppointmentType } from '../../types/clinic';
import { canDoctorServeBranch, canStaffAccessBranch } from '../../lib/branchIsolation';
import {
  INITIAL_BRANCH_OPERATING_CONFIGS,
  INITIAL_CLINIC_HOLIDAYS,
  isBranchOpenOnDateAndTime,
} from '../../lib/clinicCalendar';
import {
  findNextAvailableWalkInSlot,
  searchPatientsByAuthorizedIdentifiers,
} from '../../lib/receptionQueue';
import { AlertCircle, Clock, Loader2, Search, UserCheck, UserPlus, X } from 'lucide-react';

interface WalkInModalProps {
  isOpen: boolean;
  initialPatientId?: string;
  onClose: () => void;
  onOpenNewPatientModal: () => void;
  onSuccess?: (apt: Appointment) => void;
}

export const WalkInModal: React.FC<WalkInModalProps> = ({
  isOpen,
  initialPatientId,
  onClose,
  onOpenNewPatientModal,
  onSuccess,
}) => {
  const { currentUser } = useAuth();
  const {
    patients,
    doctors,
    branches,
    activeBranchId,
    appointments,
    clinicSettings,
    registerWalkInPatient,
    getClinicToday,
  } = useData();

  const todayIso = getClinicToday();
  const activeBranches = branches.filter(
    (b) => b.active && canStaffAccessBranch(currentUser, b.id)
  );
  const availableBranches = activeBranches.length > 0 ? activeBranches : branches;

  const [patientSearch, setPatientSearch] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState(initialPatientId || '');
  const [branchId, setBranchId] = useState(
    availableBranches.some((b) => b.id === activeBranchId)
      ? activeBranchId
      : availableBranches[0]?.id || 'branch-main'
  );
  const [doctorName, setDoctorName] = useState('');
  const [department, setDepartment] = useState('');
  const [date, setDate] = useState(todayIso);
  const [time, setTime] = useState('10:00 AM');
  const [visitType, setVisitType] = useState<AppointmentType>('Consultation');
  const [symptoms, setSymptoms] = useState('');
  const [fee, setFee] = useState<number>(clinicSettings.defaultConsultationFee);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const isSubmittingRef = useRef(false);
  const idempotencyKeyRef = useRef(
    `walkin_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );

  const eligibleDoctors = useMemo(
    () =>
      doctors.filter((d) => d.active && canDoctorServeBranch(d, branchId)),
    [doctors, branchId]
  );

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setDate(getClinicToday());
    if (initialPatientId) {
      setSelectedPatientId(initialPatientId);
    } else if (!selectedPatientId && patients[0]) {
      setSelectedPatientId(patients[0].id);
    }
    idempotencyKeyRef.current = `walkin_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }, [isOpen, initialPatientId]);

  useEffect(() => {
    if (!isOpen) return;
    const chosen = eligibleDoctors[0];
    if (chosen && !eligibleDoctors.some((d) => d.name === doctorName)) {
      setDoctorName(chosen.name);
      setDepartment(chosen.department);
      setFee(chosen.consultationFee);
      const branchObj = branches.find((b) => b.id === branchId);
      if (branchObj) {
        const nextSlot = findNextAvailableWalkInSlot({
          branch: branchObj,
          doctor: chosen,
          date,
          existingAppointments: appointments,
          operatingConfigs: INITIAL_BRANCH_OPERATING_CONFIGS,
          holidays: INITIAL_CLINIC_HOLIDAYS,
        });
        if (nextSlot) setTime(nextSlot);
      }
    }
  }, [isOpen, branchId, eligibleDoctors]);

  const matchedPatients = useMemo(() => {
    if (!patientSearch.trim()) return patients.slice(0, 12);
    return searchPatientsByAuthorizedIdentifiers(patients, patientSearch).slice(0, 12);
  }, [patients, patientSearch]);

  const selectedPatient = patients.find((p) => p.id === selectedPatientId);
  const selectedBranchObj = branches.find((b) => b.id === branchId);
  const selectedDoctorObj = doctors.find((d) => d.name === doctorName);

  const branchOpenHint = useMemo(() => {
    if (!selectedBranchObj || !date || !time) return null;
    return isBranchOpenOnDateAndTime({
      branchId: selectedBranchObj.id,
      date,
      time,
      configs: INITIAL_BRANCH_OPERATING_CONFIGS,
      holidays: INITIAL_CLINIC_HOLIDAYS,
      fallbackBranch: selectedBranchObj,
    });
  }, [selectedBranchObj, date, time]);

  if (!isOpen) return null;

  const handleDoctorChange = (nextDocName: string) => {
    setDoctorName(nextDocName);
    const chosen = doctors.find((d) => d.name === nextDocName);
    if (chosen) {
      setDepartment(chosen.department);
      setFee(chosen.consultationFee);
      if (selectedBranchObj) {
        const nextSlot = findNextAvailableWalkInSlot({
          branch: selectedBranchObj,
          doctor: chosen,
          date,
          existingAppointments: appointments,
          operatingConfigs: INITIAL_BRANCH_OPERATING_CONFIGS,
          holidays: INITIAL_CLINIC_HOLIDAYS,
        });
        if (nextSlot) setTime(nextSlot);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current || isSaving) return;
    isSubmittingRef.current = true;
    setError(null);
    setIsSaving(true);
    try {
      const created = await registerWalkInPatient({
        patientId: selectedPatientId,
        branchId,
        doctorName,
        doctorId: selectedDoctorObj?.id,
        department,
        date,
        time,
        type: visitType,
        symptoms: symptoms.trim() || 'Walk-in OPD consultation',
        fee,
        idempotencyKey: idempotencyKeyRef.current,
      });
      idempotencyKeyRef.current = `walkin_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      setSymptoms('');
      onSuccess?.(created);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Unable to register walk-in patient.');
    } finally {
      isSubmittingRef.current = false;
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-6 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Register Walk-in Patient &amp; Queue Token
            </h3>
            <p className="text-xs text-slate-500">
              Search and reuse existing patient profiles or register a new profile first
            </p>
          </div>
          <button
            type="button"
            onClick={() => !isSaving && onClose()}
            className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Patient Search & Profile Reuse */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                1. Search Existing Patient Profile *
              </label>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenNewPatientModal();
                }}
                className="text-teal-600 dark:text-teal-400 font-semibold inline-flex items-center gap-1 hover:underline cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Create New Profile</span>
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={patientSearch}
                onChange={(e) => setPatientSearch(e.target.value)}
                placeholder="Filter existing patients by name, mobile, or Patient ID..."
                className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
            </div>

            <select
              aria-label="Select existing patient for walk-in"
              value={selectedPatientId}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              required
            >
              {matchedPatients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.patientId}) · {p.phone}
                </option>
              ))}
              {matchedPatients.length === 0 && (
                <option value="" disabled>
                  No existing patient matches search — click Create New Profile
                </option>
              )}
            </select>

            {selectedPatient && (
              <div className="px-2.5 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300 flex items-center gap-2">
                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Reusing permanent profile: <strong>{selectedPatient.name}</strong> ({selectedPatient.patientId})
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Clinic Branch *
              </label>
              <select
                aria-label="Walk-in Branch"
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              >
                {availableBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} · {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Attending Doctor *
              </label>
              <select
                aria-label="Walk-in Attending Doctor"
                value={doctorName}
                onChange={(e) => handleDoctorChange(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                required
              >
                {eligibleDoctors.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name} ({d.department})
                  </option>
                ))}
                {eligibleDoctors.length === 0 && (
                  <option value="" disabled>
                    No active doctors assigned to this branch
                  </option>
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
                required
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Queue Slot Time
              </label>
              <input
                type="text"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                placeholder="10:30 AM"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
                required
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Visit Type
              </label>
              <select
                value={visitType}
                onChange={(e) => setVisitType(e.target.value as AppointmentType)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              >
                <option value="Consultation">Consultation</option>
                <option value="Follow-up">Follow-up</option>
                <option value="Emergency">Emergency</option>
              </select>
            </div>
          </div>

          {branchOpenHint && !branchOpenHint.isOpen && (
            <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 flex items-center gap-2">
              <Clock className="w-4 h-4 shrink-0" />
              <span>{branchOpenHint.reason || 'Branch is closed at the selected time.'}</span>
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Chief Complaint / Reception Notes
            </label>
            <input
              type="text"
              value={symptoms}
              onChange={(e) => setSymptoms(e.target.value)}
              placeholder="e.g. Walk-in fever evaluation, blood pressure review"
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="px-4 py-2 font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || !selectedPatientId || eligibleDoctors.length === 0}
              className="px-5 py-2 font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{isSaving ? 'Assigning Token...' : 'Issue Walk-in Token (Waiting)'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
