import React, { useState, useMemo } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import {
  ClinicalCarePlanRecord,
  CarePlanStatus,
  CarePlanObjectiveStatus,
  Patient,
  Consultation,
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
  Play,
  Pause,
  ArrowRight,
} from 'lucide-react';
import { resolveRecordBranchId } from '../lib/branchIsolation';

export const CarePlansPage: React.FC = () => {
  const { t } = useLanguage();
  const {
    carePlans,
    patients,
    consultations,
    doctors,
    branches,
    saveCarePlan,
    updateCarePlanStatus,
    addCarePlanProgress,
    amendCarePlan,
  } = useData();
  const { currentUser } = useAuth();

  const role = currentUser?.role || 'Receptionist';
  const isDoctor = role === 'Doctor';
  const canManage = role === 'Doctor' || role === 'Admin';
  const canRecordProgress = role === 'Doctor' || role === 'Receptionist' || role === 'Pharmacist' || role === 'Admin';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('all');
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>('all');
  const [selectedPlan, setSelectedPlan] = useState<ClinicalCarePlanRecord | null>(
    carePlans[0] || null
  );

  const activeCarePlan = useMemo(() => {
    if (!selectedPlan) return null;
    return carePlans.find((cp) => cp.id === selectedPlan.id) ?? selectedPlan;
  }, [carePlans, selectedPlan]);

  // Modal states
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [isProgressModalOpen, setIsProgressModalOpen] = useState(false);
  const [isAmendModalOpen, setIsAmendModalOpen] = useState(false);
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [targetStatus, setTargetStatus] = useState<CarePlanStatus | null>(null);
  const [statusReason, setStatusReason] = useState('');

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // New Care Plan Form State
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [selectedConsultationId, setSelectedConsultationId] = useState('');
  const [plannedReviewDate, setPlannedReviewDate] = useState(
    new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0]
  );
  const [careInstructions, setCareInstructions] = useState('');
  const [lifestyleGuidance, setLifestyleGuidance] = useState('');
  const [objectivesInput, setObjectivesInput] = useState<Array<{ title: string; description: string; targetDate: string; status?: CarePlanObjectiveStatus }>>([
    { title: '', description: '', targetDate: '', status: 'Pending' },
  ]);
  const [plannedProceduresInput, setPlannedProceduresInput] = useState('');
  const [reviewMilestonesInput, setReviewMilestonesInput] = useState('');

  // Progress Form State
  const [progressGoalSummary, setProgressGoalSummary] = useState('');
  const [progressReviewNotes, setProgressReviewNotes] = useState('');
  const [progressCompletionStatus, setProgressCompletionStatus] = useState<'In Progress' | 'Satisfactory' | 'Needs Attention' | 'Goal Achieved'>('In Progress');

  // Amend Form State
  const [amendedInstructions, setAmendedInstructions] = useState('');
  const [amendedLifestyle, setAmendedLifestyle] = useState('');
  const [amendChangeReason, setAmendChangeReason] = useState('');

  const filteredPlans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return carePlans.filter((cp) => {
      if (
        selectedBranchFilter !== 'all' &&
        resolveRecordBranchId(cp.branchId) !== selectedBranchFilter
      ) {
        return false;
      }
      if (selectedStatusFilter !== 'all' && cp.status !== selectedStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        cp.carePlanNumber.toLowerCase().includes(q) ||
        cp.patientName.toLowerCase().includes(q) ||
        (cp.patientCode && cp.patientCode.toLowerCase().includes(q)) ||
        cp.doctorName.toLowerCase().includes(q) ||
        cp.department.toLowerCase().includes(q)
      );
    });
  }, [carePlans, searchQuery, selectedStatusFilter, selectedBranchFilter]);

  const stats = useMemo(() => {
    return {
      total: carePlans.length,
      active: carePlans.filter((cp) => cp.status === 'Active').length,
      pending: carePlans.filter((cp) => cp.status === 'Pending Approval').length,
      completed: carePlans.filter((cp) => cp.status === 'Completed').length,
    };
  }, [carePlans]);

  const patientConsultations = useMemo(() => {
    if (!selectedPatientId) return [];
    return consultations.filter((c) => c.patientId === selectedPatientId);
  }, [consultations, selectedPatientId]);

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isDoctor) {
      setActionError('Only doctors can create clinical care plans.');
      return;
    }
    const patient = patients.find((p) => p.id === selectedPatientId);
    const consultation = consultations.find((c) => c.id === selectedConsultationId);
    if (!patient || !consultation) {
      setActionError('Please select a valid patient and consultation encounter.');
      return;
    }
    if (objectivesInput.length === 0 || !objectivesInput[0].title.trim()) {
      setActionError('Please define at least one treatment objective.');
      return;
    }

    try {
      setIsSubmitting(true);
      setActionError(null);
      const validObjectives = objectivesInput
        .filter((o) => o.title.trim())
        .map((o) => ({
          title: o.title.trim(),
          description: o.description.trim() || o.title.trim(),
          targetDate: o.targetDate || plannedReviewDate,
          status: o.status || ('Pending' as CarePlanObjectiveStatus),
        }));

      await saveCarePlan({
        patientId: patient.id,
        consultationId: consultation.id,
        creationDate: new Date().toISOString().split('T')[0],
        plannedReviewDate,
        objectives: validObjectives,
        careInstructions,
        lifestyleGuidance,
        plannedProcedures: plannedProceduresInput ? plannedProceduresInput.split('\n').map((s) => s.trim()).filter(Boolean) : [],
        reviewMilestones: reviewMilestonesInput ? reviewMilestonesInput.split('\n').map((s) => s.trim()).filter(Boolean) : [],
        initialStatus: 'Active',
      });

      setIsNewModalOpen(false);
      setActionSuccess('Clinical care plan created and activated successfully.');
      setTimeout(() => setActionSuccess(null), 4000);
      setSelectedPatientId('');
      setSelectedConsultationId('');
      setCareInstructions('');
      setLifestyleGuidance('');
      setObjectivesInput([{ title: '', description: '', targetDate: '', status: 'Pending' }]);
      setPlannedProceduresInput('');
      setReviewMilestonesInput('');
    } catch (err: any) {
      setActionError(err.message || 'Failed to create clinical care plan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddProgressSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCarePlan) return;
    if (!progressGoalSummary.trim() || !progressReviewNotes.trim()) {
      setActionError('Goal progress summary and review notes are required.');
      return;
    }

    try {
      setIsSubmitting(true);
      setActionError(null);
      await addCarePlanProgress({
        carePlanId: activeCarePlan.id,
        goalProgressSummary: progressGoalSummary.trim(),
        completionStatus: progressCompletionStatus,
        reviewNotes: progressReviewNotes.trim(),
      });

      setIsProgressModalOpen(false);
      setProgressGoalSummary('');
      setProgressReviewNotes('');
      setActionSuccess('Care plan progress update recorded successfully.');
      setTimeout(() => setActionSuccess(null), 4000);
    } catch (err: any) {
      setActionError(err.message || 'Failed to record progress.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStatusTransitionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCarePlan || !targetStatus) return;

    try {
      setIsSubmitting(true);
      setActionError(null);
      await updateCarePlanStatus({
        carePlanId: activeCarePlan.id,
        nextStatus: targetStatus,
        reason: statusReason.trim() || undefined,
      });

      setIsStatusModalOpen(false);
      setTargetStatus(null);
      setStatusReason('');
      setActionSuccess(`Care plan status transitioned to ${targetStatus}.`);
      setTimeout(() => setActionSuccess(null), 4000);
    } catch (err: any) {
      setActionError(err.message || 'Failed to transition care plan status.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAmendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCarePlan) return;
    if (!amendedInstructions.trim() || !amendChangeReason.trim()) {
      setActionError('Amended care instructions and change reason are required.');
      return;
    }

    try {
      setIsSubmitting(true);
      setActionError(null);
      await amendCarePlan({
        carePlanId: activeCarePlan.id,
        updates: {
          careInstructions: amendedInstructions.trim(),
          lifestyleGuidance: amendedLifestyle.trim() || activeCarePlan.lifestyleGuidance,
        },
        changeReason: amendChangeReason.trim(),
      });

      setIsAmendModalOpen(false);
      setAmendedInstructions('');
      setAmendedLifestyle('');
      setAmendChangeReason('');
      setActionSuccess('Clinical care plan amended successfully with version snapshot.');
      setTimeout(() => setActionSuccess(null), 4000);
    } catch (err: any) {
      setActionError(err.message || 'Failed to amend care plan.');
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
            <Activity className="w-4 h-4" />
            Phase 39 Clinical Care
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Clinical Care Plans & Treatment Management
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Structured treatment objectives, doctor-approved instructions, self-care guidance, and milestone progress tracking.
          </p>
        </div>

        {isDoctor && (
          <button
            onClick={() => setIsNewModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-medium text-xs shadow-sm transition-all cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            Create Care Plan
          </button>
        )}
      </div>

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
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Plans</span>
          <div className="text-xl font-bold text-slate-900 dark:text-white mt-1">{stats.total}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-medium text-teal-600 dark:text-teal-400">Active Plans</span>
          <div className="text-xl font-bold text-teal-600 dark:text-teal-400 mt-1">{stats.active}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-medium text-amber-600 dark:text-amber-400">Pending Approval</span>
          <div className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-1">{stats.pending}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-medium text-blue-600 dark:text-blue-400">Completed</span>
          <div className="text-xl font-bold text-blue-600 dark:text-blue-400 mt-1">{stats.completed}</div>
        </div>
      </div>

      {/* Main Content Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left List Pane (5 cols) */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                placeholder="Search care plans, patient, doctor..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={selectedStatusFilter}
                onChange={(e) => setSelectedStatusFilter(e.target.value)}
                className="flex-1 py-1.5 px-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-700 dark:text-slate-300 focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="Draft">Draft</option>
                <option value="Pending Approval">Pending Approval</option>
                <option value="Active">Active</option>
                <option value="On Hold">On Hold</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>

              <select
                value={selectedBranchFilter}
                onChange={(e) => setSelectedBranchFilter(e.target.value)}
                className="flex-1 py-1.5 px-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-700 dark:text-slate-300 focus:outline-none"
              >
                <option value="all">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 overflow-y-auto max-h-[600px]">
            {filteredPlans.length === 0 ? (
              <div className="p-8 text-center text-slate-500 text-xs">
                No clinical care plans found.
              </div>
            ) : (
              filteredPlans.map((cp) => {
                const isSelected = activeCarePlan?.id === cp.id;
                const statusColor =
                  cp.status === 'Active'
                    ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300 border-teal-200 dark:border-teal-800'
                    : cp.status === 'Completed'
                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                    : cp.status === 'Pending Approval'
                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700';

                return (
                  <button
                    type="button"
                    key={cp.id}
                    onClick={() => setSelectedPlan(cp)}
                    className={`w-full text-left p-4 cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                      isSelected ? 'bg-teal-50/60 dark:bg-teal-950/30 border-l-4 border-teal-600' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-xs text-slate-900 dark:text-white">
                        {cp.carePlanNumber}
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${statusColor}`}>
                        {cp.status}
                      </span>
                    </div>

                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                      {cp.patientName} <span className="text-slate-400 font-normal">({cp.patientCode ?? 'N/A'})</span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>Dr. {cp.doctorName}</span>
                      <span>Review: {cp.plannedReviewDate}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Detail Pane (7 cols) */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col overflow-hidden">
          {activeCarePlan ? (
            <div className="p-6 overflow-y-auto max-h-[700px] space-y-6">
              {/* Header Info */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {activeCarePlan.carePlanNumber}
                    </span>
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 font-medium border border-teal-200 dark:border-teal-800">
                      {activeCarePlan.status}
                    </span>
                  </div>
                  <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 mt-1">
                    Patient: {activeCarePlan.patientName} ({activeCarePlan.patientCode ?? 'N/A'})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Department: {activeCarePlan.department} | Created by Dr. {activeCarePlan.doctorName} on {activeCarePlan.creationDate}
                  </p>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {canRecordProgress && activeCarePlan.status === 'Active' && (
                    <button
                      onClick={() => setIsProgressModalOpen(true)}
                      className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
                    >
                      Record Progress
                    </button>
                  )}

                  {isDoctor && activeCarePlan.status === 'Active' && (
                    <button
                      onClick={() => {
                        setAmendedInstructions(activeCarePlan.careInstructions);
                        setAmendedLifestyle(activeCarePlan.lifestyleGuidance);
                        setIsAmendModalOpen(true);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Amend Plan
                    </button>
                  )}

                  {canManage && activeCarePlan.status === 'Draft' && (
                    <button
                      onClick={() => {
                        setTargetStatus('Active');
                        setIsStatusModalOpen(true);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Activate
                    </button>
                  )}

                  {canManage && activeCarePlan.status === 'Active' && (
                    <button
                      onClick={() => {
                        setTargetStatus('Completed');
                        setIsStatusModalOpen(true);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Complete
                    </button>
                  )}
                </div>
              </div>

              {/* Review Date & Objectives */}
              <div className="space-y-4">
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                  <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                    <Calendar className="w-4 h-4 text-teal-600" />
                    <span>Planned Review Milestone Date: <strong>{activeCarePlan.plannedReviewDate}</strong></span>
                  </div>
                  <span className="text-xs text-slate-500">Phone: {activeCarePlan.patientPhone}</span>
                </div>

                {/* Treatment Objectives */}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                    Treatment Objectives ({activeCarePlan.objectives.length})
                  </h3>
                  <div className="space-y-2">
                    {activeCarePlan.objectives.map((obj, i) => (
                      <div key={obj.id || i} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="w-5 h-5 rounded-full bg-teal-50 dark:bg-teal-950 text-teal-600 text-[11px] font-bold flex items-center justify-center shrink-0">
                              {i + 1}
                            </span>
                            <span className="text-xs font-bold text-slate-900 dark:text-white">{obj.title}</span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 pl-7">{obj.description}</p>
                        </div>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium shrink-0 ${
                          obj.status === 'Achieved' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}>
                          {obj.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Instructions & Lifestyle Guidance */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white mb-2">Doctor Care Instructions</h4>
                    <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{activeCarePlan.careInstructions}</p>
                  </div>
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white mb-2">Lifestyle & Self-Care Guidance</h4>
                    <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{activeCarePlan.lifestyleGuidance}</p>
                  </div>
                </div>

                {/* Planned Procedures & Review Milestones */}
                {(activeCarePlan.plannedProcedures?.length || activeCarePlan.reviewMilestones?.length) ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {activeCarePlan.plannedProcedures && activeCarePlan.plannedProcedures.length > 0 && (
                      <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white mb-2">Planned Procedures</h4>
                        <ul className="list-disc list-inside text-xs text-slate-700 dark:text-slate-300 space-y-1">
                          {activeCarePlan.plannedProcedures.map((proc, idx) => (
                            <li key={idx}>{proc}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {activeCarePlan.reviewMilestones && activeCarePlan.reviewMilestones.length > 0 && (
                      <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white mb-2">Review Milestones</h4>
                        <ul className="list-disc list-inside text-xs text-slate-700 dark:text-slate-300 space-y-1">
                          {activeCarePlan.reviewMilestones.map((m, idx) => (
                            <li key={idx}>{m}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : null}

                {/* Progress Updates Timeline */}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                    Progress Updates ({activeCarePlan.progressUpdates?.length || 0})
                  </h3>
                  {activeCarePlan.progressUpdates && activeCarePlan.progressUpdates.length > 0 ? (
                    <div className="space-y-2">
                      {activeCarePlan.progressUpdates.map((prog) => (
                        <div key={prog.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                          <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white mb-1">
                            <span>{prog.goalProgressSummary}</span>
                            <span className="text-[10px] text-slate-400 font-normal">{new Date(prog.recordedAt).toLocaleDateString()} by {prog.recordedByName} ({prog.recordedByRole})</span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400">{prog.reviewNotes}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 italic">No progress updates recorded yet.</p>
                  )}
                </div>

                {/* Version History */}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                    Version History ({activeCarePlan.versionHistory?.length || 1})
                  </h3>
                  <div className="space-y-2">
                    {activeCarePlan.versionHistory?.map((ver) => (
                      <div key={ver.versionNumber} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 text-xs">
                        <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white mb-1">
                          <span>Version v{ver.versionNumber} — {ver.changeReason}</span>
                          <span className="text-[10px] text-slate-400 font-normal">{new Date(ver.modifiedAt).toLocaleString()}</span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-400">{ver.snapshotSummary} (Modified by {ver.modifiedByName})</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-slate-400">
              <FileText className="w-10 h-10 mb-2 opacity-50" />
              <p className="text-xs font-medium">Select a clinical care plan from the list to view complete details.</p>
            </div>
          )}
        </div>
      </div>

      {/* NEW CARE PLAN MODAL */}
      {isNewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Create Clinical Care Plan</h2>
              <button onClick={() => setIsNewModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreatePlan} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Select Patient *</label>
                  <select
                    value={selectedPatientId}
                    onChange={(e) => {
                      setSelectedPatientId(e.target.value);
                      setSelectedConsultationId('');
                    }}
                    required
                    className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">-- Choose Patient --</option>
                    {patients.filter((p) => p.status !== 'Archived').map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.patientId})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Select Consultation *</label>
                  <select
                    value={selectedConsultationId}
                    onChange={(e) => setSelectedConsultationId(e.target.value)}
                    required
                    disabled={!selectedPatientId}
                    className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">-- Choose Consultation Encounter --</option>
                    {patientConsultations.map((c) => (
                      <option key={c.id} value={c.id}>
                        Consultation #{c.id.slice(-6)} ({c.createdAt ? new Date(c.createdAt).toLocaleDateString() : 'Recent'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Planned Review Date *</label>
                <input
                  type="date"
                  value={plannedReviewDate}
                  onChange={(e) => setPlannedReviewDate(e.target.value)}
                  required
                  className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Treatment Objectives *</label>
                {objectivesInput.map((obj, idx) => (
                  <div key={idx} className="flex gap-2 mb-2">
                    <input
                      type="text"
                      placeholder={`Objective #${idx + 1} Title`}
                      value={obj.title}
                      onChange={(e) => {
                        const copy = [...objectivesInput];
                        copy[idx].title = e.target.value;
                        setObjectivesInput(copy);
                      }}
                      required={idx === 0}
                      className="flex-1 py-1.5 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Description"
                      value={obj.description}
                      onChange={(e) => {
                        const copy = [...objectivesInput];
                        copy[idx].description = e.target.value;
                        setObjectivesInput(copy);
                      }}
                      className="flex-1 py-1.5 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setObjectivesInput([...objectivesInput, { title: '', description: '', targetDate: '', status: 'Pending' }])}
                  className="text-xs text-teal-600 dark:text-teal-400 font-semibold cursor-pointer"
                >
                  + Add Another Objective
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Doctor Care Instructions * (Min 10 chars)</label>
                <textarea
                  rows={3}
                  value={careInstructions}
                  onChange={(e) => setCareInstructions(e.target.value)}
                  required
                  placeholder="Enter detailed clinical care instructions..."
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Lifestyle & Self-Care Guidance * (Min 5 chars)</label>
                <textarea
                  rows={2}
                  value={lifestyleGuidance}
                  onChange={(e) => setLifestyleGuidance(e.target.value)}
                  required
                  placeholder="Enter lifestyle and dietary guidance..."
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Planned Procedures (one per line)</label>
                  <textarea
                    rows={2}
                    value={plannedProceduresInput}
                    onChange={(e) => setPlannedProceduresInput(e.target.value)}
                    placeholder="e.g. ECG scan, Blood glucose panel"
                    className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Review Milestones (one per line)</label>
                  <textarea
                    rows={2}
                    value={reviewMilestonesInput}
                    onChange={(e) => setReviewMilestonesInput(e.target.value)}
                    placeholder="e.g. Week 2 blood pressure check"
                    className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Creating...' : 'Create Care Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RECORD PROGRESS MODAL */}
      {isProgressModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Record Care Plan Progress</h2>
              <button onClick={() => setIsProgressModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddProgressSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Goal Progress Summary *</label>
                <input
                  type="text"
                  value={progressGoalSummary}
                  onChange={(e) => setProgressGoalSummary(e.target.value)}
                  required
                  placeholder="e.g. Blood pressure target reached"
                  className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Completion Status *</label>
                <select
                  value={progressCompletionStatus}
                  onChange={(e) => setProgressCompletionStatus(e.target.value as any)}
                  className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                >
                  <option value="In Progress">In Progress</option>
                  <option value="Satisfactory">Satisfactory</option>
                  <option value="Needs Attention">Needs Attention</option>
                  <option value="Goal Achieved">Goal Achieved</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Review Notes & Observations *</label>
                <textarea
                  rows={3}
                  value={progressReviewNotes}
                  onChange={(e) => setProgressReviewNotes(e.target.value)}
                  required
                  placeholder="Enter progress observation notes..."
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsProgressModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Save Progress'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AMEND PLAN MODAL */}
      {isAmendModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Amend Clinical Care Plan</h2>
              <button onClick={() => setIsAmendModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAmendSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Amended Care Instructions *</label>
                <textarea
                  rows={3}
                  value={amendedInstructions}
                  onChange={(e) => setAmendedInstructions(e.target.value)}
                  required
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Amended Lifestyle Guidance</label>
                <textarea
                  rows={2}
                  value={amendedLifestyle}
                  onChange={(e) => setAmendedLifestyle(e.target.value)}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Reason for Amendment * (Min 5 chars)</label>
                <input
                  type="text"
                  value={amendChangeReason}
                  onChange={(e) => setAmendChangeReason(e.target.value)}
                  required
                  placeholder="e.g. Adjusted dosage instructions per follow-up lab review"
                  className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAmendModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Amending...' : 'Save Amendment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* STATUS TRANSITION MODAL */}
      {isStatusModalOpen && targetStatus && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Transition Status to {targetStatus}</h2>
              <button onClick={() => setIsStatusModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleStatusTransitionSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Reason for Status Change</label>
                <input
                  type="text"
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                  placeholder="Optional note explaining status transition..."
                  className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsStatusModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Updating...' : `Confirm ${targetStatus}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
