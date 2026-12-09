import React, { useState, useEffect } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useData } from '../../context/DataContext';
import { useAuth } from '../../context/AuthContext';
import { Patient, Gender, BloodGroup } from '../../types/clinic';
import { NewVisitModal } from './NewVisitModal';
import { PatientDocumentsPanel } from './PatientDocumentsPanel';
import { canRoleOpenPatientDocuments } from '../../lib/patientDocuments';
import { filterPatientVisitsForStaff, resolveRecordBranchId } from '../../lib/branchIsolation';
import {
  X,
  Phone,
  MapPin,
  AlertTriangle,
  Heart,
  Receipt,
  Plus,
  Activity,
  Edit3,
  Archive,
  RotateCcw,
  Check,
  History,
  Lock,
  FolderOpen,
  ShieldCheck,
  Syringe,
} from 'lucide-react';

interface PatientProfileModalProps {
  patient: Patient | null;
  isOpen: boolean;
  onClose: () => void;
  onBookAppointment?: (patient: Patient) => void;
  onNewInvoice?: (patient: Patient) => void;
}

export const PatientProfileModal: React.FC<PatientProfileModalProps> = ({
  patient,
  isOpen,
  onClose,
  onBookAppointment,
  onNewInvoice,
}) => {
  const { t } = useLanguage();
  const { currentUser } = useAuth();
  const {
    patients,
    consultations,
    appointments,
    invoices,
    vaccinationRecords,
    branches,
    activeBranchId,
    requestCrossBranchClinicalAccess,
    updatePatientProfile,
    archivePatient,
    reactivatePatient,
  } = useData();

  const [isNewVisitOpen, setIsNewVisitOpen] = useState(false);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [expandedRevisions, setExpandedRevisions] = useState<Record<string, boolean>>({});
  const [profileTab, setProfileTab] = useState<'overview' | 'documents'>('overview');
  const [crossBranchUnlocked, setCrossBranchUnlocked] = useState(false);

  // Edit form fields (patientId is immutable and never editable)
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAge, setEditAge] = useState<number | ''>('');
  const [editGender, setEditGender] = useState<Gender>('Male');
  const [editBloodGroup, setEditBloodGroup] = useState<BloodGroup>('Unknown');
  const [editAddress, setEditAddress] = useState('');
  const [editAllergies, setEditAllergies] = useState('');
  const [editChronic, setEditChronic] = useState('');

  const livePatient = patient
    ? patients.find((p) => p.id === patient.id) || patient
    : null;

  useEffect(() => {
    if (livePatient) {
      setEditName(livePatient.name);
      setEditPhone(livePatient.phone);
      setEditAge(livePatient.age);
      setEditGender(livePatient.gender);
      setEditBloodGroup(livePatient.bloodGroup);
      setEditAddress(livePatient.address);
      setEditAllergies((livePatient.allergies || []).join(', '));
      setEditChronic((livePatient.chronicConditions || []).join(', '));
      setIsEditingProfile(false);
      setProfileTab('overview');
      setProfileError(null);
      setProfileSuccess(null);
      setCrossBranchUnlocked(false);
    }
  }, [livePatient?.id, isOpen]);

  if (!isOpen || !livePatient) return null;

  const isArchived = livePatient.status === 'Archived';
  const canEditDemographics =
    currentUser?.role === 'Admin' ||
    currentUser?.role === 'Doctor' ||
    currentUser?.role === 'Receptionist';
  const canOpenDocs = canRoleOpenPatientDocuments(currentUser?.role);

  // Filter clinical history for this patient (preserved even when archived)
  const patientAppointments = appointments.filter(
    (a) => a.patientId === livePatient.id || a.patientId === livePatient.patientId
  );
  const rawPatientConsultations = consultations.filter(
    (c) => c.patientId === livePatient.id || c.patientId === livePatient.patientId
  );
  const patientConsultations = filterPatientVisitsForStaff(
    rawPatientConsultations,
    currentUser,
    activeBranchId,
    crossBranchUnlocked
  );
  const hiddenCrossBranchVisits = rawPatientConsultations.filter(
    (v) => !patientConsultations.some((pv) => pv.id === v.id)
  );
  const patientInvoices = invoices.filter(
    (i) => i.patientId === livePatient.id || i.patientId === livePatient.patientId
  );
  const patientVaccinations = vaccinationRecords.filter(
    (v) => v.patientId === livePatient.id || v.patientId === livePatient.patientId
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);
    setProfileBusy(true);
    try {
      await updatePatientProfile(livePatient.id, {
        name: editName.trim(),
        phone: editPhone.trim(),
        age: Number(editAge),
        gender: editGender,
        bloodGroup: editBloodGroup,
        address: editAddress.trim(),
        allergies: editAllergies
          ? editAllergies.split(',').map((s) => s.trim()).filter(Boolean)
          : [],
        chronicConditions: editChronic
          ? editChronic.split(',').map((s) => s.trim()).filter(Boolean)
          : [],
      });
      setIsEditingProfile(false);
      setProfileSuccess('Patient demographics updated safely (Patient ID preserved).');
    } catch (err: any) {
      setProfileError(err?.message || 'Unable to update patient profile.');
    } finally {
      setProfileBusy(false);
    }
  };

  const handleToggleArchive = async () => {
    setProfileError(null);
    setProfileSuccess(null);
    setProfileBusy(true);
    try {
      if (isArchived) {
        await reactivatePatient(livePatient.id, 'Reactivated from patient profile');
        setProfileSuccess('Patient profile reactivated for active OPD intake.');
      } else {
        await archivePatient(livePatient.id, 'Archived from patient profile (history preserved)');
        setProfileSuccess(
          'Patient archived safely. All visits, consultations, prescriptions, and invoices remain preserved.'
        );
      }
    } catch (err: any) {
      setProfileError(err?.message || 'Unable to update patient archival status.');
    } finally {
      setProfileBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden my-6 animate-in fade-in zoom-in-95">
        {/* Modal Header */}
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 bg-slate-50/50 dark:bg-slate-800/40">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-slate-900 dark:bg-teal-600 text-white flex items-center justify-center font-bold text-xl shrink-0 shadow-sm">
              {livePatient.name.charAt(0)}
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                  {livePatient.name}
                </h3>
                <span className="font-mono text-xs px-2.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                  {livePatient.patientId}
                </span>
                <span className="text-xs px-2.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 font-mono font-medium">
                  Blood: {livePatient.bloodGroup}
                </span>
                <span
                  className={`text-[11px] px-2 py-0.5 rounded font-semibold ${
                    isArchived
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  }`}
                >
                  {isArchived ? 'Archived (Read-Only History)' : 'Active'}
                </span>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-500 mt-1 flex-wrap">
                <span>{livePatient.age} Years · {livePatient.gender}</span>
                <span>·</span>
                <span className="font-mono">{livePatient.phone}</span>
                <span>·</span>
                <span>Reg: {livePatient.registrationDate}</span>
                <span>·</span>
                <span>Last Visit: {livePatient.lastVisit}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap justify-end">
            {canEditDemographics && (
              <>
                <button
                  type="button"
                  onClick={() => setIsEditingProfile((v) => !v)}
                  className="px-3 py-2 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{isEditingProfile ? 'Cancel Edit' : 'Edit Profile'}</span>
                </button>
                <button
                  type="button"
                  disabled={profileBusy}
                  onClick={handleToggleArchive}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer border disabled:opacity-50 ${
                    isArchived
                      ? 'border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                      : 'border-amber-300 text-amber-800 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                  }`}
                >
                  {isArchived ? (
                    <>
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reactivate</span>
                    </>
                  ) : (
                    <>
                      <Archive className="w-3.5 h-3.5" />
                      <span>Archive</span>
                    </>
                  )}
                </button>
              </>
            )}
            <button
              type="button"
              disabled={isArchived}
              onClick={() => setIsNewVisitOpen(true)}
              title={isArchived ? 'Reactivate patient to record a new repeat visit' : undefined}
              className="px-3.5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Plus className="w-4 h-4" />
              <span>Record Repeat Visit</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Profile Section Sub-Tabs */}
        {canOpenDocs && (
          <div className="px-6 pt-3 pb-0 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 bg-slate-50/40 dark:bg-slate-900/60">
            <button
              type="button"
              onClick={() => setProfileTab('overview')}
              className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                profileTab === 'overview'
                  ? 'border-teal-600 text-teal-700 dark:text-teal-300'
                  : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              <Heart className="w-3.5 h-3.5" />
              <span>Clinical Overview &amp; Visits</span>
            </button>
            <button
              type="button"
              onClick={() => setProfileTab('documents')}
              className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                profileTab === 'documents'
                  ? 'border-teal-600 text-teal-700 dark:text-teal-300'
                  : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Medical Documents &amp; Attachments</span>
            </button>
          </div>
        )}

        {/* Content Body */}
        <div className="p-6 max-h-[75vh] overflow-y-auto space-y-6">
          {profileTab === 'documents' && canOpenDocs ? (
            <PatientDocumentsPanel patient={livePatient} compact />
          ) : (
            <>
          {profileError && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {profileError}
            </div>
          )}
          {profileSuccess && (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200">
              {profileSuccess}
            </div>
          )}

          {isArchived && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
              <strong>Archived Record:</strong> New clinical visits and appointments are paused while archived. All medical records, prescriptions, and billing history remain permanently preserved.
            </div>
          )}

          {/* Safe Demographic Edit Form (Immutable Patient ID enforced) */}
          {isEditingProfile && canEditDemographics && (
            <form
              onSubmit={handleSaveProfile}
              className="p-4 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/30 dark:bg-teal-950/20 space-y-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 dark:text-white">
                  Edit Patient Profile (Permanent ID Locked)
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  <Lock className="w-3 h-3" /> {livePatient.patientId} (Immutable)
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Phone *</label>
                  <input
                    type="text"
                    required
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Age *</label>
                  <input
                    type="number"
                    min="0"
                    max="130"
                    required
                    value={editAge}
                    onChange={(e) => setEditAge(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Blood Group</label>
                  <select
                    value={editBloodGroup}
                    onChange={(e) => setEditBloodGroup(e.target.value as BloodGroup)}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'].map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Gender</label>
                  <select
                    value={editGender}
                    onChange={(e) => setEditGender(e.target.value as Gender)}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">Address</label>
                  <input
                    type="text"
                    value={editAddress}
                    onChange={(e) => setEditAddress(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Allergies (comma separated)</label>
                  <input
                    type="text"
                    value={editAllergies}
                    onChange={(e) => setEditAllergies(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Chronic Conditions (comma separated)</label>
                  <input
                    type="text"
                    value={editChronic}
                    onChange={(e) => setEditChronic(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditingProfile(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={profileBusy}
                  className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{profileBusy ? 'Saving...' : 'Save Demographics'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Drug Allergy Warning Banner if any */}
          {livePatient.allergies && livePatient.allergies.length > 0 ? (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl flex items-center gap-2.5 text-xs text-rose-800 dark:text-rose-200">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <div>
                <span className="font-bold">Drug Allergy Warning:</span>{' '}
                {livePatient.allergies.join(', ')}
              </div>
            </div>
          ) : (
            <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-lg text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
              <span>{t.patients.noAllergies}</span>
            </div>
          )}

          {/* Quick Demographics & Emergency Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 text-xs space-y-2">
              <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Residential Address
              </div>
              <div className="flex items-start gap-2 text-slate-700 dark:text-slate-300">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span>{livePatient.address}</span>
              </div>
              {livePatient.chronicConditions && livePatient.chronicConditions.length > 0 && (
                <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                  Chronic: {livePatient.chronicConditions.join(', ')}
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 text-xs space-y-2">
              <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Emergency Next of Kin
              </div>
              <div className="font-semibold text-slate-900 dark:text-white">
                {livePatient.emergencyContact.name}{' '}
                <span className="font-normal text-slate-500">
                  ({livePatient.emergencyContact.relationship})
                </span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-mono">
                <Phone className="w-3.5 h-3.5 text-teal-600" />
                <span>{livePatient.emergencyContact.phone}</span>
              </div>
            </div>
          </div>

          {/* Permanent Visit Timeline & Medical History */}
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Heart className="w-3.5 h-3.5 text-teal-600" />
                Permanent Visit History &amp; Timeline ({patientConsultations.length}) · Appointments ({patientAppointments.length})
              </h4>
              {!isArchived && (
                <button
                  onClick={() => setIsNewVisitOpen(true)}
                  className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Visit Record
                </button>
              )}
            </div>

            {hiddenCrossBranchVisits.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    {hiddenCrossBranchVisits.length} clinical visit(s) from other clinic branches are hidden under branch isolation rules.
                  </span>
                </div>
                {currentUser?.role === 'Doctor' ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const targetBid = resolveRecordBranchId(hiddenCrossBranchVisits[0]?.branchId);
                      const res = await requestCrossBranchClinicalAccess(livePatient.id, targetBid);
                      if (res.allowed) {
                        setCrossBranchUnlocked(true);
                        setProfileSuccess('Cross-branch clinical history unlocked and recorded in audit log.');
                      } else {
                        setProfileError(res.reason || 'Cross-branch clinical access denied.');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-semibold cursor-pointer"
                  >
                    Unlock Cross-Branch History (Audited)
                  </button>
                ) : (
                  <span className="text-[11px] font-medium">
                    Doctor/Admin authorization required
                  </span>
                )}
              </div>
            )}

            {patientConsultations.length > 0 ? (
              <div className="space-y-3">
                {patientConsultations.map((visit, idx) => {
                  const hasRevisions = (visit.revisionHistory?.length || 0) > 0;
                  const showRevs = Boolean(expandedRevisions[visit.id]);
                  return (
                    <div
                      key={visit.id || idx}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-3"
                    >
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-full bg-teal-50 dark:bg-teal-950 text-teal-600 dark:text-teal-400 text-xs font-bold flex items-center justify-center">
                            #{patientConsultations.length - idx}
                          </span>
                          <span className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm">
                            {visit.diagnosis}
                          </span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                              visit.prescriptionStatus === 'Approved'
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {visit.prescriptionStatus === 'Approved' ? 'Doctor Approved' : 'Draft'}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-xs text-slate-500 font-mono">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px]">
                            {branches.find((b) => b.id === resolveRecordBranchId(visit.branchId))?.code || 'MAIN'}
                          </span>
                          <span>{visit.doctorName}</span>
                          <span>·</span>
                          <span>{visit.date}</span>
                        </div>
                      </div>

                      {visit.vitals && (
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-[11px] font-mono text-slate-700 dark:text-slate-300">
                          <div>BP: <strong className="text-slate-900 dark:text-white">{visit.vitals.bloodPressure}</strong></div>
                          <div>Pulse: <strong className="text-slate-900 dark:text-white">{visit.vitals.pulse} bpm</strong></div>
                          <div>Temp: <strong className="text-slate-900 dark:text-white">{visit.vitals.temperature}°F</strong></div>
                          <div>Weight: <strong className="text-slate-900 dark:text-white">{visit.vitals.weight} kg</strong></div>
                          <div>SpO₂: <strong className="text-slate-900 dark:text-white">{visit.vitals.spo2}%</strong></div>
                        </div>
                      )}

                      <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                        <div><strong className="text-slate-700 dark:text-slate-200">Complaints:</strong> {visit.chiefComplaints}</div>
                        <div><strong className="text-slate-700 dark:text-slate-200">Notes:</strong> {visit.clinicalNotes}</div>
                      </div>

                      {visit.prescriptions && visit.prescriptions.length > 0 && (
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                          <span className="font-semibold text-slate-500 block mb-1">Prescribed Medicines:</span>
                          <div className="flex flex-wrap gap-1.5">
                            {visit.prescriptions.map((rx, rxi) => (
                              <span
                                key={rxi}
                                className="px-2 py-1 rounded bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 border border-teal-200 dark:border-teal-800 font-mono text-[11px]"
                              >
                                {rx.medicineName} ({rx.dosage}) - {rx.frequency}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {hasRevisions && (
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedRevisions((prev) => ({
                                ...prev,
                                [visit.id]: !prev[visit.id],
                              }))
                            }
                            className="text-teal-600 dark:text-teal-400 font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5" />
                            <span>
                              {showRevs ? 'Hide' : 'View'} Revision Audit History ({visit.revisionHistory!.length})
                            </span>
                          </button>
                          {showRevs && (
                            <div className="mt-2 space-y-1.5 pl-3 border-l-2 border-teal-200 dark:border-teal-800">
                              {visit.revisionHistory!.map((rev) => (
                                <div key={rev.revisionNumber} className="text-slate-500">
                                  <span className="font-mono font-semibold">Rev #{rev.revisionNumber}</span> by {rev.editedByName} ({rev.editedAt.slice(0, 10)}) — Reason: {rev.editReason} · Prior Diagnosis: &ldquo;{rev.previousDiagnosis}&rdquo;
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-8 text-center bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                <Activity className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  No previous consultation visit records found.
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Click &lsquo;Record Repeat Visit&rsquo; above to log the first physical examination.
                </p>
              </div>
            )}
          </div>

          {/* Immunization & Vaccination History */}
          <div className="space-y-3 pt-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Syringe className="w-3.5 h-3.5 text-teal-600" />
              Immunization &amp; Vaccination History ({patientVaccinations.length})
            </h4>

            {patientVaccinations.length > 0 ? (
              <div className="space-y-2">
                {patientVaccinations.map((vac) => (
                  <div
                    key={vac.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                          {vac.vaccinationNumber}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {vac.vaccineName}
                        </span>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                          Dose {vac.doseNumber}/{vac.totalDosesInSeries}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                          vac.status === 'Administered'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : vac.status === 'Cancelled'
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                            : vac.status === 'Missed'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                        }`}
                      >
                        {vac.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono">
                      {vac.status === 'Administered' && vac.administeredAt
                        ? `Administered: ${vac.administeredAt.slice(0, 16).replace('T', ' ')}`
                        : `Scheduled: ${vac.scheduledDateTime.replace('T', ' ')}`}
                      {vac.doctorName ? ` · Dr. ${vac.doctorName}` : ''}
                      {vac.batchNumber ? ` · Batch ${vac.batchNumber} (Exp ${vac.batchExpiryDate || '—'})` : ''}
                    </div>
                    {vac.status === 'Administered' && (
                      <div className="text-[11px] text-slate-500">
                        Site: {vac.administrationSite} ({vac.route}) · Authorized by{' '}
                        {vac.authorizedByDoctorName || 'Attending Doctor'}
                      </div>
                    )}
                    {vac.nextDoseRecommended && vac.nextDoseRecommendedDate && (
                      <div className="text-[11px] text-teal-700 dark:text-teal-300 font-medium">
                        Doctor Recommended Next Dose #{vac.nextDoseNumber}: {vac.nextDoseRecommendedDate}
                        {vac.nextDoseDoctorNotes ? ` — ${vac.nextDoseDoctorNotes}` : ''}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">No vaccination or immunization doses recorded yet.</p>
            )}
          </div>

          {/* Billing & Purchase History */}
          <div className="space-y-3 pt-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Receipt className="w-3.5 h-3.5 text-teal-600" />
              Invoices &amp; Billing History ({patientInvoices.length})
            </h4>

            {patientInvoices.length > 0 ? (
              <div className="space-y-2">
                {patientInvoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-mono font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                        <span>{inv.invoiceNumber}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                          {branches.find((b) => b.id === resolveRecordBranchId(inv.branchId))?.code || 'MAIN'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {inv.date} · {inv.items.length} items
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold font-mono text-slate-900 dark:text-white">
                        ₹{inv.grandTotal.toFixed(2)}
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-medium">
                        {inv.paymentStatus}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">No billing transactions recorded yet.</p>
            )}
          </div>
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="text-xs text-slate-500 font-mono">
            Patient Internal ID: {livePatient.id}
          </div>
          <div className="flex items-center gap-2">
            {onBookAppointment && !isArchived && (
              <button
                onClick={() => {
                  onClose();
                  onBookAppointment(livePatient);
                }}
                className="px-3.5 py-1.5 text-xs bg-slate-900 dark:bg-slate-800 text-white rounded-lg hover:bg-slate-800 font-medium cursor-pointer"
              >
                Book Appointment
              </button>
            )}
            {onNewInvoice && !isArchived && (
              <button
                onClick={() => {
                  onClose();
                  onNewInvoice(livePatient);
                }}
                className="px-3.5 py-1.5 text-xs bg-teal-600 text-white rounded-lg hover:bg-teal-500 font-medium cursor-pointer"
              >
                Generate Bill / Invoice
              </button>
            )}
          </div>
        </div>
      </div>

      {/* New Visit Modal */}
      <NewVisitModal
        patient={livePatient}
        isOpen={isNewVisitOpen}
        onClose={() => setIsNewVisitOpen(false)}
        onVisitCreated={() => {
          setProfileSuccess('Repeat clinical visit saved.');
        }}
      />
    </div>
  );
};
