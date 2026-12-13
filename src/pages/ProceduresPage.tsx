import React, { useState, useMemo } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import {
  ClinicalProcedureRecord,
  ProcedureCatalogueItem,
  ProcedureStatus,
  Patient,
  Consultation,
  PreProcedureChecklistItem,
} from '../types/clinic';
import {
  Activity,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  X,
  FileText,
  Calendar,
  User,
  ShieldCheck,
  Edit3,
  Check,
  Ban,
  Scissors,
  DollarSign,
  ClipboardList,
} from 'lucide-react';
import { resolveRecordBranchId } from '../lib/branchIsolation';
import { EquipmentSafetyWarningBanner } from '../components/biomedical/BiomedicalCompliancePanels';
import { evaluateEquipmentForClinicalProcedure } from '../lib/biomedicalEquipment';

export const ProceduresPage: React.FC = () => {
  const { t } = useLanguage();
  const {
    procedures,
    procedureCatalogue,
    patients,
    consultations,
    doctors,
    branches,
    saveProcedureCatalogueItem,
    scheduleClinicalProcedure,
    approveClinicalProcedure,
    updateProcedureChecklist,
    updateProcedureConsent,
    documentProcedure,
    updateProcedureStatus,
    rescheduleClinicalProcedure,
    biomedicalAssets,
    equipmentPreventivePlans,
  } = useData();
  const { currentUser } = useAuth();

  const role = currentUser?.role || 'Receptionist';
  const isDoctor = role === 'Doctor';
  const canManageCatalogue = role === 'Admin' || role === 'Doctor';
  const canSchedule = role === 'Doctor' || role === 'Receptionist' || role === 'Admin';
  const canApproveOrDoc = role === 'Doctor' || role === 'Admin';
  const canChecklist = role === 'Doctor' || role === 'Receptionist' || role === 'Pharmacist' || role === 'Admin';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('all');
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>('all');
  const [selectedProcedure, setSelectedProcedure] = useState<ClinicalProcedureRecord | null>(
    procedures[0] || null
  );

  const activeProcedure = useMemo(() => {
    if (!selectedProcedure) return null;
    return procedures.find((p: ClinicalProcedureRecord) => p.id === selectedProcedure.id) ?? selectedProcedure;
  }, [procedures, selectedProcedure]);

  // Modal states
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [isCatalogueModalOpen, setIsCatalogueModalOpen] = useState(false);
  const [isDocumentModalOpen, setIsDocumentModalOpen] = useState(false);
  const [isRescheduleModalOpen, setIsRescheduleModalOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Schedule Form State
  const [schedPatientId, setSchedPatientId] = useState('');
  const [schedCatalogueId, setSchedCatalogueId] = useState('');
  const [schedDateTime, setSchedDateTime] = useState('');
  const [schedDepartment, setSchedDepartment] = useState('General Surgery');
  const [schedConsultationId, setSchedConsultationId] = useState('');
  const [schedEquipmentAssetId, setSchedEquipmentAssetId] = useState('');

  // Catalogue Form State
  const [catName, setCatName] = useState('');
  const [catCategory, setCatCategory] = useState('Minor Surgery');
  const [catDuration, setCatDuration] = useState('30');
  const [catPrep, setCatPrep] = useState('');
  const [catAmountPaise, setCatAmountPaise] = useState('150000');

  // Documentation Form State
  const [docClinicalNotes, setDocClinicalNotes] = useState('');
  const [docOutcome, setDocOutcome] = useState('Successful procedure with uncomplicated hemostasis.');
  const [docComplications, setDocComplications] = useState('');
  const [docPostOpInstructions, setDocPostOpInstructions] = useState('Keep surgical site clean and dry. Review in 7 days for suture removal.');
  const [docFollowUpRecs, setDocFollowUpRecs] = useState('Review in OPD in 1 week.');

  // Reschedule Form State
  const [reschedNewDateTime, setReschedNewDateTime] = useState('');
  const [reschedReason, setReschedReason] = useState('');

  const filteredProcedures = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return procedures.filter((p: ClinicalProcedureRecord) => {
      if (
        selectedBranchFilter !== 'all' &&
        resolveRecordBranchId(p.branchId) !== selectedBranchFilter
      ) {
        return false;
      }
      if (selectedStatusFilter !== 'all' && p.status !== selectedStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.procedureNumber.toLowerCase().includes(q) ||
        p.patientName.toLowerCase().includes(q) ||
        p.procedureName.toLowerCase().includes(q) ||
        p.doctorName.toLowerCase().includes(q) ||
        p.department.toLowerCase().includes(q)
      );
    });
  }, [procedures, searchQuery, selectedStatusFilter, selectedBranchFilter]);

  const stats = useMemo(() => {
    return {
      total: procedures.length,
      scheduled: procedures.filter((p: ClinicalProcedureRecord) => p.status === 'Scheduled').length,
      approved: procedures.filter((p: ClinicalProcedureRecord) => p.status === 'Approved').length,
      completed: procedures.filter((p: ClinicalProcedureRecord) => p.status === 'Completed').length,
    };
  }, [procedures]);

  const handleScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSchedule) {
      setActionError('Unauthorized: Role lacks permission to schedule procedures.');
      return;
    }
    const patient = patients.find((p: Patient) => p.id === schedPatientId);
    const catalogueItem = procedureCatalogue.find((c: ProcedureCatalogueItem) => c.id === schedCatalogueId);
    if (!patient || !catalogueItem) {
      setActionError('Please select a valid patient and procedure catalogue item.');
      return;
    }
    if (!schedDateTime) {
      setActionError('Please specify a valid schedule date and time.');
      return;
    }

    try {
      setIsSubmitting(true);
      setActionError(null);
      const procNumber = `PROC-2026-${String(procedures.length + 1).padStart(4, '0')}`;
      await scheduleClinicalProcedure({
        procedureNumber: procNumber,
        patientId: patient.id,
        catalogueItemId: catalogueItem.id,
        scheduledDateTime: schedDateTime,
        department: schedDepartment,
        consultationId: schedConsultationId || undefined,
        linkedEquipmentAssetId: schedEquipmentAssetId || undefined,
      });

      setIsScheduleModalOpen(false);
      setActionSuccess('Clinical procedure scheduled successfully.');
      setTimeout(() => setActionSuccess(null), 4000);
      setSchedPatientId('');
      setSchedCatalogueId('');
      setSchedDateTime('');
      setSchedEquipmentAssetId('');
    } catch (err: any) {
      setActionError(err.message || 'Failed to schedule procedure.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveCatalogueItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageCatalogue) {
      setActionError('Only administrators or doctors can manage the procedure catalogue.');
      return;
    }

    try {
      setIsSubmitting(true);
      setActionError(null);
      const catId = `cat-${Date.now()}`;
      await saveProcedureCatalogueItem({
        id: catId,
        name: catName.trim(),
        description: 'Clinic approved procedure protocol.',
        category: catCategory.trim(),
        active: true,
        estimatedDurationMinutes: parseInt(catDuration) || 30,
        preparationInstructions: catPrep.trim() || 'Standard preoperative preparation.',
        consentTemplateId: 'consent-general-01',
        billingAmountPaise: parseInt(catAmountPaise) || 100000,
      });

      setIsCatalogueModalOpen(false);
      setActionSuccess('Procedure catalogue item added successfully.');
      setTimeout(() => setActionSuccess(null), 4000);
      setCatName('');
      setCatPrep('');
    } catch (err: any) {
      setActionError(err.message || 'Failed to save catalogue item.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDocumentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProcedure || !isDoctor) {
      setActionError('Only authorized doctors can finalize and document clinical procedures.');
      return;
    }

    try {
      setIsSubmitting(true);
      setActionError(null);
      await documentProcedure({
        procedureId: activeProcedure.id,
        clinicalNotes: docClinicalNotes.trim(),
        outcome: docOutcome.trim(),
        complications: docComplications.trim() || undefined,
        postProcedureInstructions: docPostOpInstructions.trim(),
        followUpRecommendations: docFollowUpRecs.trim() || undefined,
      });

      setIsDocumentModalOpen(false);
      setActionSuccess('Procedure documentation finalized and recorded.');
      setTimeout(() => setActionSuccess(null), 4000);
    } catch (err: any) {
      setActionError(err.message || 'Failed to document procedure.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProcedure) return;

    try {
      setIsSubmitting(true);
      setActionError(null);
      await rescheduleClinicalProcedure({
        procedureId: activeProcedure.id,
        newDateTime: reschedNewDateTime,
        reason: reschedReason.trim(),
      });

      setIsRescheduleModalOpen(false);
      setReschedNewDateTime('');
      setReschedReason('');
      setActionSuccess('Procedure rescheduled successfully.');
      setTimeout(() => setActionSuccess(null), 4000);
    } catch (err: any) {
      setActionError(err.message || 'Failed to reschedule procedure.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Stats */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-teal-600 dark:text-teal-400 text-xs font-semibold uppercase tracking-wider mb-1">
            <Scissors className="w-4 h-4" />
            Phase 40 Clinical Procedures & Minor Surgery
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Procedure Scheduling, Consent & Documentation
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Manage clinic procedure catalogue, pre-operative checklists, doctor authorizations, and clinical outcomes.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canSchedule && (
            <button
              onClick={() => setIsScheduleModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-medium text-xs shadow-sm transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Schedule Procedure
            </button>
          )}
          {canManageCatalogue && (
            <button
              onClick={() => setIsCatalogueModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-medium text-xs hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Catalogue Item
            </button>
          )}
        </div>
      </div>

      {/* Phase 94: Procedures & Minor Surgery Equipment Calibration & Safety Warnings */}
      <EquipmentSafetyWarningBanner
        departmentKeywords={['proc', 'surg', 'autoclave', 'steril', 'monitor', 'defib', 'ecg']}
        departmentLabel="Procedures & Minor Surgery"
      />

      {actionSuccess && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {actionError && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button onClick={() => setActionError(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-medium text-slate-500">Total Procedures</span>
          <div className="text-xl font-bold text-slate-900 dark:text-white mt-1">{stats.total}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-medium text-amber-600">Scheduled</span>
          <div className="text-xl font-bold text-amber-600 mt-1">{stats.scheduled}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-medium text-teal-600">Approved</span>
          <div className="text-xl font-bold text-teal-600 mt-1">{stats.approved}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-medium text-blue-600">Completed</span>
          <div className="text-xl font-bold text-blue-600 mt-1">{stats.completed}</div>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left List Pane (5 cols) */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                placeholder="Search procedures, patient..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={selectedStatusFilter}
                onChange={(e) => setSelectedStatusFilter(e.target.value)}
                className="flex-1 py-1.5 px-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-700 dark:text-slate-300"
              >
                <option value="all">All Statuses</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Approved">Approved</option>
                <option value="Ready for Procedure">Ready for Procedure</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>

              <select
                value={selectedBranchFilter}
                onChange={(e) => setSelectedBranchFilter(e.target.value)}
                className="flex-1 py-1.5 px-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-700 dark:text-slate-300"
              >
                <option value="all">All Branches</option>
                {branches.map((b: any) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 overflow-y-auto max-h-[600px]">
            {filteredProcedures.length === 0 ? (
              <div className="p-8 text-center text-slate-500 text-xs">
                No clinical procedures found.
              </div>
            ) : (
              filteredProcedures.map((p: ClinicalProcedureRecord) => {
                const isSelected = activeProcedure?.id === p.id;
                const statusColor =
                  p.status === 'Approved' || p.status === 'Ready for Procedure'
                    ? 'bg-teal-50 text-teal-700 border-teal-200'
                    : p.status === 'Completed'
                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                    : p.status === 'Scheduled'
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : 'bg-slate-100 text-slate-700 border-slate-200';

                return (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => setSelectedProcedure(p)}
                    className={`w-full text-left p-4 cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                      isSelected ? 'bg-teal-50/60 dark:bg-teal-950/30 border-l-4 border-teal-600' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-xs text-slate-900 dark:text-white">
                        {p.procedureNumber}
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${statusColor}`}>
                        {p.status}
                      </span>
                    </div>

                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                      {p.procedureName}
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>{p.patientName}</span>
                      <span>{p.scheduledDateTime}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Detail Pane (7 cols) */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col overflow-hidden">
          {activeProcedure ? (
            <div className="p-6 overflow-y-auto max-h-[700px] space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {activeProcedure.procedureNumber}
                    </span>
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-700 font-medium border border-teal-200">
                      {activeProcedure.status}
                    </span>
                  </div>
                  <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 mt-1">
                    {activeProcedure.procedureName}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Patient: {activeProcedure.patientName} ({activeProcedure.patientCode ?? 'N/A'}) | Scheduled: {activeProcedure.scheduledDateTime}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isDoctor && activeProcedure.status === 'Scheduled' && (
                    <button
                      onClick={() => approveClinicalProcedure(activeProcedure.id)}
                      className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Approve Procedure
                    </button>
                  )}

                  {isDoctor && (activeProcedure.status === 'Approved' || activeProcedure.status === 'Ready for Procedure') && !activeProcedure.documentation && (
                    <button
                      onClick={() => setIsDocumentModalOpen(true)}
                      className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Document Outcome
                    </button>
                  )}

                  {canSchedule && activeProcedure.status === 'Scheduled' && (
                    <button
                      onClick={() => setIsRescheduleModalOpen(true)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-100 cursor-pointer"
                    >
                      Reschedule
                    </button>
                  )}
                </div>
              </div>

              {/* Procedure Details */}
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                    <span className="text-slate-500 block mb-1">Department & Category</span>
                    <strong className="text-slate-800 dark:text-slate-200">{activeProcedure.department} — {activeProcedure.category}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                    <span className="text-slate-500 block mb-1">Estimated Charges</span>
                    <strong className="text-teal-600">₹{(activeProcedure.billingAmountPaise / 100).toFixed(2)} ({activeProcedure.billingStatus})</strong>
                  </div>
                </div>

                {/* Checklist */}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Pre-Procedure Checklist ({activeProcedure.checklist.filter((c: PreProcedureChecklistItem) => c.completed).length}/{activeProcedure.checklist.length})
                  </h3>
                  <div className="space-y-2">
                    {activeProcedure.checklist.map((item: PreProcedureChecklistItem) => (
                      <div key={item.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={item.completed}
                            disabled={!canChecklist}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => updateProcedureChecklist({ procedureId: activeProcedure.id, checklistId: item.id, completed: e.target.checked })}
                            className="w-4 h-4 text-teal-600 rounded cursor-pointer"
                          />
                          <span className={item.completed ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200 font-medium'}>
                            {item.title} {item.requiredDoctorReview && <span className="text-[10px] text-amber-600 font-normal">(Doctor Review Req.)</span>}
                          </span>
                        </div>
                        {item.completed && <span className="text-[10px] text-slate-400">by {item.completedByName}</span>}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Consent */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between text-xs">
                  <div>
                    <h4 className="font-bold text-slate-900 dark:text-white mb-1">Patient Informed Consent</h4>
                    <p className="text-slate-500">Consent required and verified for {activeProcedure.procedureName}.</p>
                  </div>
                  <button
                    onClick={() => updateProcedureConsent({ procedureId: activeProcedure.id, consentObtained: !activeProcedure.consentObtained })}
                    className={`px-3 py-1.5 rounded-lg font-semibold text-xs cursor-pointer ${
                      activeProcedure.consentObtained ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {activeProcedure.consentObtained ? 'Consent Obtained' : 'Mark Consent Obtained'}
                  </button>
                </div>

                {/* Documentation Record */}
                {activeProcedure.documentation ? (
                  <div className="p-4 rounded-xl border border-teal-200 dark:border-teal-900 bg-teal-50/40 dark:bg-teal-950/20 space-y-3">
                    <h4 className="text-xs font-bold text-teal-900 dark:text-teal-200 uppercase tracking-wide">Finalized Procedure Documentation</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div><strong>Outcome:</strong> {activeProcedure.documentation.outcome}</div>
                      <div><strong>Performed By:</strong> Dr. {activeProcedure.documentation.performedByName}</div>
                    </div>
                    <div><strong>Clinical Notes:</strong> <p className="text-slate-700 dark:text-slate-300 mt-1">{activeProcedure.documentation.clinicalNotes}</p></div>
                    <div><strong>Post-Op Instructions:</strong> <p className="text-slate-700 dark:text-slate-300 mt-1">{activeProcedure.documentation.postProcedureInstructions}</p></div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-slate-400 text-xs">
                    Procedure documentation pending doctor completion.
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-slate-400">
              <Scissors className="w-10 h-10 mb-2 opacity-50" />
              <p className="text-xs font-medium">Select a clinical procedure from the list to view details.</p>
            </div>
          )}
        </div>
      </div>

      {/* SCHEDULE PROCEDURE MODAL */}
      {isScheduleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Schedule Clinical Procedure</h2>
              <button onClick={() => setIsScheduleModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleScheduleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Select Patient *</label>
                <select
                  value={schedPatientId}
                  onChange={(e) => setSchedPatientId(e.target.value)}
                  required
                  className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                >
                  <option value="">-- Choose Patient --</option>
                  {patients.filter((p: Patient) => p.status !== 'Archived').map((p: Patient) => (
                    <option key={p.id} value={p.id}>{p.name} ({p.patientId})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Procedure Catalogue Item *</label>
                <select
                  value={schedCatalogueId}
                  onChange={(e) => setSchedCatalogueId(e.target.value)}
                  required
                  className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                >
                  <option value="">-- Choose Procedure from Catalogue --</option>
                  {procedureCatalogue.filter((c: ProcedureCatalogueItem) => c.active).map((cat: ProcedureCatalogueItem) => (
                    <option key={cat.id} value={cat.id}>{cat.name} (₹{(cat.billingAmountPaise / 100).toFixed(2)})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Scheduled Date & Time *</label>
                <input
                  type="datetime-local"
                  value={schedDateTime}
                  onChange={(e) => setSchedDateTime(e.target.value)}
                  required
                  className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Department *</label>
                <input
                  type="text"
                  value={schedDepartment}
                  onChange={(e) => setSchedDepartment(e.target.value)}
                  required
                  className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Medical Equipment Assignment (Optional — Safety Checked)
                </label>
                <select
                  value={schedEquipmentAssetId}
                  onChange={(e) => setSchedEquipmentAssetId(e.target.value)}
                  className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                >
                  <option value="">-- No Specific Equipment Linked --</option>
                  {biomedicalAssets.map((asset) => {
                    const check = evaluateEquipmentForClinicalProcedure(
                      asset,
                      equipmentPreventivePlans
                    );
                    return (
                      <option key={asset.id} value={asset.id} disabled={!check.allowed}>
                        {asset.name} ({asset.assetCode}) —{' '}
                        {check.allowed
                          ? `${check.effectiveStatus}`
                          : t.biomedicalEquipment.outOfServiceBlockedLabel}
                      </option>
                    );
                  })}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Out-of-Service or calibration-overdue policy-blocked equipment cannot be selected
                  for new procedures.
                </p>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsScheduleModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Scheduling...' : 'Schedule Procedure'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CATALOGUE ITEM MODAL */}
      {isCatalogueModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Add Procedure Catalogue Item</h2>
              <button onClick={() => setIsCatalogueModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCatalogueItem} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Procedure Name *</label>
                <input
                  type="text"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  required
                  placeholder="e.g. Minor Excision & Biopsy"
                  className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Category *</label>
                  <input
                    type="text"
                    value={catCategory}
                    onChange={(e) => setCatCategory(e.target.value)}
                    required
                    className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Duration (Mins) *</label>
                  <input
                    type="number"
                    value={catDuration}
                    onChange={(e) => setCatDuration(e.target.value)}
                    required
                    className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Billing Amount (Paise) *</label>
                <input
                  type="number"
                  value={catAmountPaise}
                  onChange={(e) => setCatAmountPaise(e.target.value)}
                  required
                  placeholder="150000 = ₹1,500.00"
                  className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Preparation Instructions</label>
                <textarea
                  rows={2}
                  value={catPrep}
                  onChange={(e) => setCatPrep(e.target.value)}
                  placeholder="Preoperative prep instructions..."
                  className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCatalogueModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Save Catalogue Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DOCUMENT PROCEDURE MODAL */}
      {isDocumentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Document Clinical Procedure Outcome</h2>
              <button onClick={() => setIsDocumentModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleDocumentSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Procedure Outcome *</label>
                <input
                  type="text"
                  value={docOutcome}
                  onChange={(e) => setDocOutcome(e.target.value)}
                  required
                  className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Detailed Clinical Notes *</label>
                <textarea
                  rows={3}
                  value={docClinicalNotes}
                  onChange={(e) => setDocClinicalNotes(e.target.value)}
                  required
                  placeholder="Enter intraoperative and clinical notes..."
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Complications (if any)</label>
                <input
                  type="text"
                  value={docComplications}
                  onChange={(e) => setDocComplications(e.target.value)}
                  placeholder="None reported"
                  className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Post-Procedure Instructions *</label>
                <textarea
                  rows={2}
                  value={docPostOpInstructions}
                  onChange={(e) => setDocPostOpInstructions(e.target.value)}
                  required
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Follow-up Recommendations</label>
                <input
                  type="text"
                  value={docFollowUpRecs}
                  onChange={(e) => setDocFollowUpRecs(e.target.value)}
                  className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsDocumentModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Finalizing...' : 'Finalize Documentation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
