import React, { useState, useMemo, useEffect } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { Patient } from '../types/clinic';
import { findMatchingPatientCandidates } from '../lib/patientPortal';
import { AddPatientModal } from '../components/patients/AddPatientModal';
import { PatientProfileModal } from '../components/patients/PatientProfileModal';
import { PatientDocumentsPanel } from '../components/patients/PatientDocumentsPanel';
import { canRoleOpenPatientDocuments } from '../lib/patientDocuments';
import {
  Search,
  UserPlus,
  Users,
  Eye,
  AlertTriangle,
  X,
  Link2,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Ban,
  RefreshCw,
  FileEdit,
  FolderOpen,
  ShieldAlert,
} from 'lucide-react';

interface PatientsPageProps {
  onBookAppointment?: (patient: Patient) => void;
  onNewInvoice?: (patient: Patient) => void;
  initialTab?: 'directory' | 'documents' | 'portalLinks' | 'corrections';
}

export const PatientsPage: React.FC<PatientsPageProps> = ({
  onBookAppointment,
  onNewInvoice,
  initialTab,
}) => {
  const { t } = useLanguage();
  const { currentUser } = useAuth();
  const {
    patients,
    patientAccounts,
    patientLinkRequests,
    patientCorrectionRequests,
    patientAllergies,
    adverseDrugReactions,
    canPerform,
    approvePatientLinkRequest,
    rejectPatientLinkRequest,
    updatePatientPortalAccess,
    reviewPatientCorrectionRequest,
    formatDateTime,
  } = useData();

  const [activeTab, setActiveTab] = useState<'directory' | 'documents' | 'portalLinks' | 'corrections'>(
    initialTab || 'directory'
  );

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGender, setSelectedGender] = useState<string>('all');
  const [selectedBloodGroup, setSelectedBloodGroup] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<'active' | 'all' | 'archived'>('active');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedPatientForView, setSelectedPatientForView] = useState<Patient | null>(null);

  // Portal linking & corrections staff state
  const [selectedCandidateByReq, setSelectedCandidateByReq] = useState<Record<string, string>>({});
  const [reviewNotesById, setReviewNotesById] = useState<Record<string, string>>({});
  const [portalBusyId, setPortalBusyId] = useState<string | null>(null);
  const [portalNotice, setPortalNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const canManagePortalLinking =
    currentUser?.role === 'Admin' ||
    currentUser?.role === 'Receptionist' ||
    canPerform('patients', 'edit');
  const canOpenDocuments = canRoleOpenPatientDocuments(currentUser?.role);

  const pendingLinkCount = useMemo(
    () => patientLinkRequests.filter((r) => r.status === 'Pending').length,
    [patientLinkRequests]
  );
  const pendingCorrectionCount = useMemo(
    () => patientCorrectionRequests.filter((r) => r.status === 'Pending').length,
    [patientCorrectionRequests]
  );

  // Filter logic
  const filteredPatients = patients.filter((patient) => {
    const query = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !query ||
      patient.name.toLowerCase().includes(query) ||
      patient.patientId.toLowerCase().includes(query) ||
      patient.phone.includes(query);

    const matchesGender = selectedGender === 'all' || patient.gender === selectedGender;
    const matchesBlood = selectedBloodGroup === 'all' || patient.bloodGroup === selectedBloodGroup;
    const isArchived = patient.status === 'Archived';
    const matchesStatus =
      selectedStatus === 'all' ||
      (selectedStatus === 'active' && !isArchived) ||
      (selectedStatus === 'archived' && isArchived);

    return matchesSearch && matchesGender && matchesBlood && matchesStatus;
  });

  return (
    <div className="space-y-6 pb-12">
      {/* Header and Add Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.patients.title}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.patients.subtitle} · Total Registered: {patients.length}
          </p>
        </div>

        <button
          onClick={() => setIsAddModalOpen(true)}
          className="px-4 py-2 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-2 shadow-xs transition-colors self-start sm:self-auto cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          <span>{t.patients.addPatient}</span>
        </button>
      </div>

      {/* Directory, Documents vs Portal Governance Tabs */}
      {(canManagePortalLinking || canOpenDocuments) && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
          <button
            type="button"
            onClick={() => setActiveTab('directory')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'directory'
                ? 'bg-slate-900 dark:bg-teal-600 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Patient Directory ({patients.length})</span>
          </button>

          {canOpenDocuments && (
            <button
              type="button"
              onClick={() => setActiveTab('documents')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeTab === 'documents'
                  ? 'bg-slate-900 dark:bg-teal-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Medical Documents</span>
            </button>
          )}

          {canManagePortalLinking && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('portalLinks')}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  activeTab === 'portalLinks'
                    ? 'bg-slate-900 dark:bg-teal-600 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Portal Link Requests & Access</span>
                {pendingLinkCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-mono">
                    {pendingLinkCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('corrections')}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  activeTab === 'corrections'
                    ? 'bg-slate-900 dark:bg-teal-600 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <FileEdit className="w-3.5 h-3.5" />
                <span>Correction Requests</span>
                {pendingCorrectionCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-mono">
                    {pendingCorrectionCount}
                  </span>
                )}
              </button>
            </>
          )}
        </div>
      )}

      {portalNotice && (
        <div
          className={`p-3 rounded-xl text-xs border flex items-center justify-between ${
            portalNotice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{portalNotice.text}</span>
          <button
            type="button"
            onClick={() => setPortalNotice(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeTab === 'directory' && (
        <>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.patients.searchPlaceholder}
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

        {/* Filters */}
        <div className="flex items-center gap-2 overflow-x-auto">
          {/* Gender Filter */}
          <select
            aria-label="Filter by gender"
            value={selectedGender}
            onChange={(e) => setSelectedGender(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-hidden cursor-pointer"
          >
            <option value="all">All Genders</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="Other">Other</option>
          </select>

          {/* Blood Group Filter */}
          <select
            aria-label="Filter by blood group"
            value={selectedBloodGroup}
            onChange={(e) => setSelectedBloodGroup(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-hidden cursor-pointer"
          >
            <option value="all">All Blood Groups</option>
            <option value="A+">A+</option>
            <option value="A-">A-</option>
            <option value="B+">B+</option>
            <option value="B-">B-</option>
            <option value="AB+">AB+</option>
            <option value="AB-">AB-</option>
            <option value="O+">O+</option>
            <option value="O-">O-</option>
          </select>

          <select
            aria-label="Filter by patient status"
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value as 'active' | 'all' | 'archived')}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-hidden cursor-pointer"
          >
            <option value="active">Active Patients</option>
            <option value="all">All (Incl. Archived)</option>
            <option value="archived">Archived Only</option>
          </select>

          {(searchQuery || selectedGender !== 'all' || selectedBloodGroup !== 'all' || selectedStatus !== 'active') && (
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedGender('all');
                setSelectedBloodGroup('all');
                setSelectedStatus('active');
              }}
              className="text-xs text-rose-600 dark:text-rose-400 hover:underline px-1.5"
            >
              {t.common.clearFilters}
            </button>
          )}
        </div>
      </div>

      {/* Patients Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/75 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-semibold">
                <th className="py-3 px-4 font-semibold">{t.patients.patientId}</th>
                <th className="py-3 px-4 font-semibold">{t.patients.name}</th>
                <th className="py-3 px-4 font-semibold">{t.patients.phone}</th>
                <th className="py-3 px-4 font-semibold">Age / Sex</th>
                <th className="py-3 px-4 font-semibold">{t.patients.bloodGroup}</th>
                <th className="py-3 px-4 font-semibold">{t.patients.regDate}</th>
                <th className="py-3 px-4 font-semibold">{t.patients.lastVisit}</th>
                <th className="py-3 px-4 font-semibold text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredPatients.map((patient) => {
                const activeStructuredAllergies = patientAllergies.filter(
                  (a) =>
                    (a.patientId === patient.id || a.patientId === patient.patientId) &&
                    a.status !== 'Ruled Out' &&
                    a.status !== 'Resolved or Inactive'
                );
                const verifiedAllergies = activeStructuredAllergies.filter(
                  (a) => a.status === 'Doctor Verified'
                );
                const unverifiedAllergies = activeStructuredAllergies.filter(
                  (a) => a.status !== 'Doctor Verified'
                );
                const patientAdrs = adverseDrugReactions.filter(
                  (r) =>
                    (r.patientId === patient.id || r.patientId === patient.patientId) &&
                    r.resolutionStatus !== 'Closed' &&
                    r.resolutionStatus !== 'Not Confirmed'
                );
                const hasLegacyAllergy =
                  activeStructuredAllergies.length === 0 &&
                  patient.allergies &&
                  patient.allergies.length > 0;

                return (
                  <tr
                    key={patient.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {patient.patientId}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                        <span>{patient.name}</span>
                        {patient.status === 'Archived' && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                            Archived
                          </span>
                        )}
                        {verifiedAllergies.length > 0 && (
                          <span
                            title={`Doctor Verified Allergies: ${verifiedAllergies.map((a) => `${a.substance} (${a.severity})`).join(', ')}`}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 text-[10px] font-semibold cursor-help"
                          >
                            <AlertTriangle className="w-3 h-3" />
                            <span>{verifiedAllergies.length} Verified</span>
                          </span>
                        )}
                        {unverifiedAllergies.length > 0 && (
                          <span
                            title={`Unverified / Pending Allergies: ${unverifiedAllergies.map((a) => `${a.substance} (${a.status})`).join(', ')}`}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-[10px] font-semibold cursor-help"
                          >
                            <ShieldAlert className="w-3 h-3" />
                            <span>{unverifiedAllergies.length} Unverified</span>
                          </span>
                        )}
                        {patientAdrs.length > 0 && (
                          <span
                            title={`Active ADR Reports: ${patientAdrs.map((r) => `${r.suspectedMedicine} (${r.resolutionStatus})`).join(', ')}`}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-950/70 text-purple-800 dark:text-purple-300 text-[10px] font-semibold cursor-help"
                          >
                            <span>{patientAdrs.length} ADR</span>
                          </span>
                        )}
                        {hasLegacyAllergy && (
                          <span
                            title={`Legacy Allergy Alert (Unverified): ${patient.allergies.join(', ')}`}
                            className="text-amber-600 dark:text-amber-400 cursor-help"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate max-w-xs">
                        {patient.address}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {patient.phone}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-700 dark:text-slate-300">
                      {patient.age}y / {patient.gender}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-mono px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {patient.bloodGroup}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                      {patient.registrationDate}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                      {patient.lastVisit}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        onClick={() => setSelectedPatientForView(patient)}
                        className="px-2.5 py-1 text-xs font-medium text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded border border-teal-200/80 dark:border-teal-800/80 inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{t.patients.viewProfile}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Empty state */}
        {filteredPatients.length === 0 && (
          <div className="py-12 px-4 text-center">
            <Users className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
            <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {t.common.emptyTitle}
            </h4>
            <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
              {t.common.emptyDesc}
            </p>
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="mt-4 px-3 py-1.5 text-xs bg-slate-900 dark:bg-teal-600 text-white rounded-lg font-medium inline-flex items-center gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{t.patients.addPatient}</span>
            </button>
          </div>
        )}
      </div>
        </>
      )}

      {/* Portal Link Requests & Access Tab */}
      {activeTab === 'portalLinks' && canManagePortalLinking && (
        <div className="space-y-6">
          {/* Pending & Historical Link Requests */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-teal-600" />
                <span>Patient Record-Linking Verification Queue ({patientLinkRequests.length})</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Verify patient identity against clinic registration before activating portal access. One active portal UID per clinic patient record.
              </p>
            </div>

            <div className="space-y-3">
              {patientLinkRequests.map((req) => {
                const candidates = findMatchingPatientCandidates(
                  patients,
                  req.claimedPatientCode || '',
                  req.claimedName,
                  req.claimedPhone
                );
                const defaultPatientId =
                  selectedCandidateByReq[req.id] || candidates[0]?.id || '';
                const reviewNote = reviewNotesById[req.id] || '';
                const isBusy = portalBusyId === req.id;

                return (
                  <div
                    key={req.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">
                          {req.patientName} ({req.patientEmail})
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                          Claimed Name: {req.claimedName} · Phone: {req.claimedPhone}
                          {req.claimedPatientCode ? ` · ID: ${req.claimedPatientCode}` : ''}
                          {req.claimedDobOrAge ? ` · Age/DOB: ${req.claimedDobOrAge}` : ''}
                        </div>
                        {req.notes && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                            Note: {req.notes}
                          </div>
                        )}
                        <div className="text-[10px] font-mono text-slate-400 mt-1">
                          Submitted: {formatDateTime(req.createdAt)}
                        </div>
                      </div>

                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          req.status === 'Approved'
                            ? 'bg-emerald-100 text-emerald-700'
                            : req.status === 'Rejected'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>

                    {req.status === 'Pending' ? (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div>
                          <label className="block text-[11px] font-semibold mb-1">
                            Link to Clinic Patient Record ({candidates.length} match)
                          </label>
                          <select
                            value={defaultPatientId}
                            onChange={(e) =>
                              setSelectedCandidateByReq((prev) => ({
                                ...prev,
                                [req.id]: e.target.value,
                              }))
                            }
                            className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                          >
                            <option value="">Select clinic patient...</option>
                            {patients.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.patientId} — {p.name} ({p.phone})
                                {p.portalUid ? ' [Already Linked]' : ''}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold mb-1">
                            Verification / Rejection Notes
                          </label>
                          <input
                            type="text"
                            value={reviewNote}
                            onChange={(e) =>
                              setReviewNotesById((prev) => ({ ...prev, [req.id]: e.target.value }))
                            }
                            placeholder="Verified phone & registration ID"
                            className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                          />
                        </div>

                        <div className="flex items-end gap-2">
                          <button
                            type="button"
                            disabled={isBusy || !defaultPatientId}
                            onClick={async () => {
                              setPortalBusyId(req.id);
                              setPortalNotice(null);
                              try {
                                await approvePatientLinkRequest(
                                  req.id,
                                  defaultPatientId,
                                  reviewNote || 'Verified against clinic registry'
                                );
                                setPortalNotice({
                                  type: 'ok',
                                  text: `Approved portal link for ${req.patientEmail}.`,
                                });
                              } catch (err: any) {
                                setPortalNotice({
                                  type: 'err',
                                  text: err?.message || 'Approval failed.',
                                });
                              } finally {
                                setPortalBusyId(null);
                              }
                            }}
                            className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve Link</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              setPortalBusyId(req.id);
                              setPortalNotice(null);
                              try {
                                await rejectPatientLinkRequest(
                                  req.id,
                                  reviewNote || 'Claimed details did not match clinic records.'
                                );
                                setPortalNotice({
                                  type: 'ok',
                                  text: `Declined link request from ${req.patientEmail}.`,
                                });
                              } catch (err: any) {
                                setPortalNotice({
                                  type: 'err',
                                  text: err?.message || 'Rejection failed.',
                                });
                              } finally {
                                setPortalBusyId(null);
                              }
                            }}
                            className="py-1.5 px-3 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-500">
                        Reviewed by {req.reviewedByName || 'Clinic Staff'}
                        {req.resolvedPatientId ? ` · Linked to ${req.resolvedPatientId}` : ''}
                        {req.reviewNotes ? ` · "${req.reviewNotes}"` : ''}
                      </div>
                    )}
                  </div>
                );
              })}

              {patientLinkRequests.length === 0 && (
                <p className="text-xs text-slate-500 py-6 text-center">
                  No patient portal linking requests recorded yet.
                </p>
              )}
            </div>
          </div>

          {/* Registered Patient Portal Accounts Access Governance */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Registered Patient Portal Accounts ({patientAccounts.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                    <th className="py-2.5 px-3">Account</th>
                    <th className="py-2.5 px-3">Linked Patient ID</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Access Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {patientAccounts.map((acct) => (
                    <tr key={acct.uid}>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900 dark:text-white">{acct.name}</div>
                        <div className="text-[11px] text-slate-500">{acct.email}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {acct.linkedPatientId || '—'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold">
                          {acct.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right space-x-1.5 whitespace-nowrap">
                        {acct.status === 'active' && (
                          <button
                            type="button"
                            onClick={() =>
                              updatePatientPortalAccess(acct.uid, 'suspended', 'Suspended by clinic staff')
                            }
                            className="px-2 py-1 rounded border border-amber-300 text-amber-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Ban className="w-3 h-3" />
                            <span>Suspend</span>
                          </button>
                        )}
                        {acct.status === 'suspended' && (
                          <button
                            type="button"
                            onClick={() => updatePatientPortalAccess(acct.uid, 'active')}
                            className="px-2 py-1 rounded border border-emerald-300 text-emerald-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Reactivate</span>
                          </button>
                        )}
                        {acct.linkedPatientDocId && (
                          <button
                            type="button"
                            onClick={() =>
                              updatePatientPortalAccess(acct.uid, 'unlinked', 'Unlinked by clinic staff')
                            }
                            className="px-2 py-1 rounded border border-rose-300 text-rose-700 text-[11px] font-semibold cursor-pointer"
                          >
                            Unlink
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {patientAccounts.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-500">
                        No registered patient portal accounts yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Patient Profile/Clinical Correction Requests Tab */}
      {activeTab === 'corrections' && canManagePortalLinking && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Patient Profile & Clinical Correction Requests ({patientCorrectionRequests.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Approving updates the linked clinical patient record directly in Firestore.
            </p>
          </div>

          <div className="space-y-3">
            {patientCorrectionRequests.map((req) => {
              const note = reviewNotesById[req.id] || '';
              return (
                <div
                  key={req.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {req.patientName} ({req.patientId})
                      </span>
                      <span className="ml-2 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px]">
                        Field: {req.fieldName}
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        req.status === 'Approved'
                          ? 'bg-emerald-100 text-emerald-700'
                          : req.status === 'Rejected'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                    <div className="p-2 rounded bg-slate-50 dark:bg-slate-800/50">
                      <span className="text-slate-400 block">Current Value</span>
                      <span>{req.currentValue || '—'}</span>
                    </div>
                    <div className="p-2 rounded bg-teal-50/50 dark:bg-teal-950/30">
                      <span className="text-teal-700 dark:text-teal-400 block font-semibold">
                        Requested Value
                      </span>
                      <span className="font-semibold">{req.requestedValue}</span>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    Reason: {req.reason}
                  </div>

                  {req.status === 'Pending' ? (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <input
                        type="text"
                        value={note}
                        onChange={(e) =>
                          setReviewNotesById((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        placeholder="Staff review notes..."
                        className="flex-1 min-w-48 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                      <button
                        type="button"
                        disabled={portalBusyId === req.id}
                        onClick={async () => {
                          setPortalBusyId(req.id);
                          setPortalNotice(null);
                          try {
                            await reviewPatientCorrectionRequest(
                              req.id,
                              'Approved',
                              note || 'Verified and updated'
                            );
                            setPortalNotice({
                              type: 'ok',
                              text: `Approved correction request for ${req.patientName} (${req.fieldName}).`,
                            });
                          } catch (err: any) {
                            setPortalNotice({
                              type: 'err',
                              text: err?.message || 'Unable to approve correction request.',
                            });
                          } finally {
                            setPortalBusyId(null);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {portalBusyId === req.id ? 'Saving...' : 'Approve & Apply'}
                      </button>
                      <button
                        type="button"
                        disabled={portalBusyId === req.id}
                        onClick={async () => {
                          setPortalBusyId(req.id);
                          setPortalNotice(null);
                          try {
                            await reviewPatientCorrectionRequest(
                              req.id,
                              'Rejected',
                              note || 'Unable to verify correction request'
                            );
                            setPortalNotice({
                              type: 'ok',
                              text: `Rejected correction request for ${req.patientName}.`,
                            });
                          } catch (err: any) {
                            setPortalNotice({
                              type: 'err',
                              text: err?.message || 'Unable to reject correction request.',
                            });
                          } finally {
                            setPortalBusyId(null);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-500">
                      Reviewed by {req.reviewedByName || 'Clinic Staff'}
                      {req.reviewNotes ? ` · "${req.reviewNotes}"` : ''}
                    </div>
                  )}
                </div>
              );
            })}
            {patientCorrectionRequests.length === 0 && (
              <p className="text-xs text-slate-500 py-6 text-center">
                No patient correction requests submitted yet.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Medical Documents Tab */}
      {activeTab === 'documents' && canOpenDocuments && (
        <PatientDocumentsPanel />
      )}

      {/* Add Patient Modal */}
      <AddPatientModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onCreated={(newPatient) => {
          setSelectedPatientForView(newPatient);
        }}
        onSelectExisting={(existing) => {
          setSelectedPatientForView(existing);
        }}
      />

      {/* Patient Profile Modal */}
      <PatientProfileModal
        patient={selectedPatientForView}
        isOpen={!!selectedPatientForView}
        onClose={() => setSelectedPatientForView(null)}
        onBookAppointment={onBookAppointment}
        onNewInvoice={onNewInvoice}
      />
    </div>
  );
};
