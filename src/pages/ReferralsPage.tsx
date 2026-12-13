import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  ClinicalReferralRecord,
  ReferralPriority,
  ReferralStatus,
  SpecialistDirectoryEntry,
} from '../types/clinic';
import {
  REFERRAL_PRIORITIES,
  REFERRAL_STATUS_STAGES,
  canAccessReferralBranch,
  canManageSpecialistDirectory,
  canRecordReferralOutcome,
  canScheduleReferralAppointment,
  isReferralDoctor,
  redactReferralForRole,
} from '../lib/referrals';
import {
  Share2,
  Plus,
  Search,
  UserCheck,
  Calendar,
  FileText,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  Paperclip,
  Stethoscope,
  Building2,
  X,
  ShieldAlert,
} from 'lucide-react';

type ReferralsTab = 'queue' | 'specialists';

export const ReferralsPage: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    referrals,
    specialists,
    patients,
    consultations,
    appointments,
    patientDocuments,
    branches,
    departments,
    activeBranchId,
    saveSpecialistDirectoryEntry,
    createReferral,
    updateReferralStatus,
    attachReferralDocument,
    linkReferralAppointment,
    recordReferralOutcome,
    formatDateTime,
  } = useData();

  const [activeTab, setActiveTab] = useState<ReferralsTab>('queue');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ReferralStatus>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | ReferralPriority>('ALL');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [selectedReferral, setSelectedReferral] = useState<ClinicalReferralRecord | null>(null);

  // New Referral Modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [refPatientId, setRefPatientId] = useState('');
  const [refConsultationId, setRefConsultationId] = useState('');
  const [refDestType, setRefDestType] = useState<
    'Internal Specialist' | 'External Specialist' | 'Department' | 'External Facility'
  >('Internal Specialist');
  const [refSpecialistId, setRefSpecialistId] = useState('');
  const [refDepartment, setRefDepartment] = useState('');
  const [refFacilityName, setRefFacilityName] = useState('');
  const [refPriority, setRefPriority] = useState<ReferralPriority>('Routine');
  const [refRequestedService, setRefRequestedService] = useState('');
  const [refClinicalReason, setRefClinicalReason] = useState('');
  const [refFollowUp, setRefFollowUp] = useState('');
  const [busy, setBusy] = useState(false);

  // Outcome Modal (Doctor only)
  const [outcomeTarget, setOutcomeTarget] = useState<ClinicalReferralRecord | null>(null);
  const [outcomeResponse, setOutcomeResponse] = useState('');
  const [outcomeSummary, setOutcomeSummary] = useState('');
  const [outcomeRecommendations, setOutcomeRecommendations] = useState('');
  const [outcomeFollowUpPlan, setOutcomeFollowUpPlan] = useState('');

  // Status reason / Link Appointment / Attach Doc modals
  const [transitionReasonTarget, setTransitionReasonTarget] = useState<{
    referral: ClinicalReferralRecord;
    nextStatus: ReferralStatus;
  } | null>(null);
  const [transitionReasonText, setTransitionReasonText] = useState('');
  const [transitionReasonError, setTransitionReasonError] = useState<string | null>(null);
  const [linkAptTarget, setLinkAptTarget] = useState<ClinicalReferralRecord | null>(null);
  const [selectedAptId, setSelectedAptId] = useState('');
  const [attachDocTarget, setAttachDocTarget] = useState<ClinicalReferralRecord | null>(null);
  const [selectedDocId, setSelectedDocId] = useState('');
  const [shareDocWithPatient, setShareDocWithPatient] = useState(false);

  // Specialist Modal (Admin only)
  const [isSpecModalOpen, setIsSpecModalOpen] = useState(false);
  const [editingSpecialist, setEditingSpecialist] = useState<SpecialistDirectoryEntry | null>(null);
  const [specName, setSpecName] = useState('');
  const [specDept, setSpecDept] = useState('');
  const [specDesignation, setSpecDesignation] = useState('');
  const [specHours, setSpecHours] = useState('09:00 AM - 02:00 PM');
  const [specDays, setSpecDays] = useState('Mon, Tue, Wed, Thu, Fri');
  const [specBranchId, setSpecBranchId] = useState('branch-main');
  const [specAccepting, setSpecAccepting] = useState(true);

  const actor = useMemo(
    () =>
      currentUser
        ? {
            uid: currentUser.id,
            name: currentUser.name,
            role: currentUser.role,
            status: currentUser.status,
            branchId: currentUser.branchId,
            branchIds: currentUser.branchIds,
          }
        : null,
    [currentUser]
  );

  const isDoctor = isReferralDoctor(actor);
  const isAdmin = canManageSpecialistDirectory(actor);
  const canSchedule = canScheduleReferralAppointment(actor);
  const canRecordOutcome = canRecordReferralOutcome(actor);

  const visibleReferrals = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return referrals
      .filter((r) => {
        const refBranch = r.referringBranchId || 'branch-main';
        if (!canAccessReferralBranch(actor, refBranch)) return false;
        if (
          activeBranchId &&
          activeBranchId !== 'all' &&
          activeBranchId !== 'ALL' &&
          refBranch !== activeBranchId &&
          r.destinationBranchId !== activeBranchId
        ) {
          return false;
        }
        if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
        if (priorityFilter !== 'ALL' && r.priority !== priorityFilter) return false;
        if (query) {
          const hay = `${r.referralNumber} ${r.patientName} ${r.patientCode || ''} ${r.destinationDepartment} ${r.destinationSpecialistName || ''} ${r.destinationFacilityName || ''}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      })
      .map((r) => redactReferralForRole(r, actor))
      .filter((r): r is ClinicalReferralRecord => Boolean(r));
  }, [referrals, actor, activeBranchId, statusFilter, priorityFilter, searchTerm]);

  const kpis = useMemo(() => {
    const open = visibleReferrals.filter((r) => !['Completed', 'Cancelled', 'Declined'].includes(r.status)).length;
    const urgent = visibleReferrals.filter(
      (r) => (r.priority === 'Urgent' || r.priority === 'Emergency') && !['Completed', 'Cancelled'].includes(r.status)
    ).length;
    const scheduled = visibleReferrals.filter((r) => r.status === 'Appointment Scheduled').length;
    const completed = visibleReferrals.filter((r) => r.status === 'Completed').length;
    return { total: visibleReferrals.length, open, urgent, scheduled, completed };
  }, [visibleReferrals]);

  const patientConsultations = useMemo(
    () => consultations.filter((c) => c.patientId === refPatientId),
    [consultations, refPatientId]
  );

  const handleCreateReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const selectedSpec = specialists.find((s) => s.id === refSpecialistId);
      const dept = refDepartment.trim() || selectedSpec?.department || 'General Medicine';
      const created = await createReferral({
        patientId: refPatientId,
        consultationId: refConsultationId || undefined,
        destinationType: refDestType,
        specialistId: refDestType === 'Internal Specialist' || refDestType === 'External Specialist' ? refSpecialistId || undefined : undefined,
        destinationDepartment: dept,
        destinationFacilityName: refDestType === 'External Facility' ? refFacilityName.trim() : undefined,
        priority: refPriority,
        requestedService: refRequestedService,
        clinicalReason: refClinicalReason,
        followUpInstructions: refFollowUp || undefined,
      });
      setIsCreateOpen(false);
      setRefClinicalReason('');
      setRefRequestedService('');
      setRefFollowUp('');
      setSelectedReferral(created);
      setNotice({ type: 'ok', text: `Referral ${created.referralNumber} created and approved.` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to create referral.' });
    } finally {
      setBusy(false);
    }
  };

  const executeTransition = async (
    referral: ClinicalReferralRecord,
    nextStatus: ReferralStatus,
    reason?: string
  ) => {
    setBusy(true);
    setNotice(null);
    try {
      const updated = await updateReferralStatus({
        referralId: referral.id,
        nextStatus,
        reason,
      });
      if (selectedReferral?.id === updated.id) setSelectedReferral(updated);
      setNotice({ type: 'ok', text: `Referral ${updated.referralNumber} updated to ${updated.status}.` });
      return true;
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to update referral status.' });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleTransition = async (referral: ClinicalReferralRecord, nextStatus: ReferralStatus) => {
    if (nextStatus === 'Declined' || nextStatus === 'Cancelled') {
      setTransitionReasonTarget({ referral, nextStatus });
      setTransitionReasonText('');
      setTransitionReasonError(null);
      return;
    }
    await executeTransition(referral, nextStatus);
  };

  const handleConfirmTransitionWithReason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transitionReasonTarget) return;
    const trimmed = transitionReasonText.trim();
    if (trimmed.length < 5) {
      setTransitionReasonError('A clear reason (at least 5 characters) is required.');
      return;
    }
    setTransitionReasonError(null);
    const ok = await executeTransition(
      transitionReasonTarget.referral,
      transitionReasonTarget.nextStatus,
      trimmed
    );
    if (ok) {
      setTransitionReasonTarget(null);
      setTransitionReasonText('');
    }
  };

  const handleSaveOutcome = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!outcomeTarget) return;
    setBusy(true);
    setNotice(null);
    try {
      const updated = await recordReferralOutcome({
        referralId: outcomeTarget.id,
        specialistResponse: outcomeResponse,
        summary: outcomeSummary,
        recommendations: outcomeRecommendations,
        followUpPlan: outcomeFollowUpPlan,
      });
      setOutcomeTarget(null);
      setOutcomeResponse('');
      setOutcomeSummary('');
      setOutcomeRecommendations('');
      setOutcomeFollowUpPlan('');
      if (selectedReferral?.id === updated.id) setSelectedReferral(updated);
      setNotice({ type: 'ok', text: `Specialist outcome recorded for ${updated.referralNumber}.` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to record outcome.' });
    } finally {
      setBusy(false);
    }
  };

  const handleLinkAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkAptTarget || !selectedAptId) return;
    setBusy(true);
    setNotice(null);
    try {
      const updated = await linkReferralAppointment({
        referralId: linkAptTarget.id,
        appointmentId: selectedAptId,
      });
      setLinkAptTarget(null);
      setSelectedAptId('');
      if (selectedReferral?.id === updated.id) setSelectedReferral(updated);
      setNotice({ type: 'ok', text: `Appointment linked to referral ${updated.referralNumber}.` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to link appointment.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAttachDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!attachDocTarget || !selectedDocId) return;
    setBusy(true);
    setNotice(null);
    try {
      const updated = await attachReferralDocument({
        referralId: attachDocTarget.id,
        documentId: selectedDocId,
        isApprovedForSharing: shareDocWithPatient,
      });
      setAttachDocTarget(null);
      setSelectedDocId('');
      setShareDocWithPatient(false);
      if (selectedReferral?.id === updated.id) setSelectedReferral(updated);
      setNotice({ type: 'ok', text: `Clinical document attached to ${updated.referralNumber}.` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to attach document.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSpecialist = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const saved = await saveSpecialistDirectoryEntry({
        id: editingSpecialist?.id,
        name: specName,
        department: specDept,
        designation: specDesignation,
        branchId: specBranchId,
        branchIds: [specBranchId],
        workingDays: specDays.split(',').map((d) => d.trim()).filter(Boolean),
        workingHours: specHours,
        slotDurationMinutes: 30,
        active: true,
        acceptingReferrals: specAccepting,
      });
      setIsSpecModalOpen(false);
      setEditingSpecialist(null);
      setNotice({ type: 'ok', text: `Specialist ${saved.name} saved to directory.` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to save specialist.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Share2 className="w-5 h-5 text-teal-600 dark:text-teal-400" />
            <span>Clinical Referrals & Specialist Coordination</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Doctor-authorized internal/external specialist referrals, scheduling linkage, and outcome tracking
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isDoctor && (
            <button
              type="button"
              onClick={() => {
                setRefPatientId(patients[0]?.id || '');
                setIsCreateOpen(true);
              }}
              className="px-4 py-2 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Clinical Referral</span>
            </button>
          )}
          {isAdmin && activeTab === 'specialists' && (
            <button
              type="button"
              onClick={() => {
                setEditingSpecialist(null);
                setSpecName('');
                setSpecDept(departments[0]?.name || 'Cardiology');
                setSpecDesignation('Consultant Specialist');
                setIsSpecModalOpen(true);
              }}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Specialist</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('queue')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
            activeTab === 'queue'
              ? 'bg-slate-900 dark:bg-teal-600 text-white'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          <Stethoscope className="w-3.5 h-3.5" />
          <span>Referrals Queue ({visibleReferrals.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('specialists')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
            activeTab === 'specialists'
              ? 'bg-slate-900 dark:bg-teal-600 text-white'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          <UserCheck className="w-3.5 h-3.5" />
          <span>Specialist Directory ({specialists.length})</span>
        </button>
      </div>

      {notice && (
        <div
          className={`p-3 rounded-xl text-xs border flex items-center justify-between ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeTab === 'queue' && (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <span className="text-[11px] font-medium text-slate-500">Active Referrals</span>
              <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 font-mono">{kpis.open}</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <span className="text-[11px] font-medium text-slate-500">Urgent / Emergency</span>
              <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1 font-mono">{kpis.urgent}</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <span className="text-[11px] font-medium text-slate-500">Scheduled</span>
              <div className="text-2xl font-bold text-teal-600 dark:text-teal-400 mt-1 font-mono">{kpis.scheduled}</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <span className="text-[11px] font-medium text-slate-500">Outcomes Recorded</span>
              <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 font-mono">{kpis.completed}</div>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search referral #, patient, specialist, or department..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <select
              aria-label="Filter referral status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5"
            >
              <option value="ALL">All Statuses</option>
              {REFERRAL_STATUS_STAGES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter referral priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as any)}
              className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5"
            >
              <option value="ALL">All Priorities</option>
              {REFERRAL_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          {/* Referrals List */}
          <div className="space-y-3">
            {visibleReferrals.map((ref) => (
              <div
                key={ref.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                        {ref.referralNumber}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          ref.priority === 'Emergency'
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                            : ref.priority === 'Urgent'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {ref.priority}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 text-[10px] font-semibold">
                        {ref.status}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                      {ref.patientName} ({ref.patientCode || ref.patientId})
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      To: <strong className="text-slate-700 dark:text-slate-200">{ref.destinationDepartment}</strong>
                      {ref.destinationSpecialistName ? ` · ${ref.destinationSpecialistName}` : ''}
                      {ref.destinationFacilityName ? ` · ${ref.destinationFacilityName}` : ''}
                      {' · '}Referred by {ref.referringDoctorName}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {ref.status === 'Draft' && isDoctor && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleTransition(ref, 'Approved')}
                        className="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Approve & Release
                      </button>
                    )}
                    {ref.status === 'Approved' && canSchedule && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleTransition(ref, 'Sent')}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Mark Sent
                      </button>
                    )}
                    {(ref.status === 'Sent' || ref.status === 'Approved') && canSchedule && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleTransition(ref, 'Accepted')}
                        className="px-2.5 py-1 rounded-lg border border-teal-300 text-teal-700 dark:text-teal-300 text-[11px] font-semibold cursor-pointer"
                      >
                        Accept
                      </button>
                    )}
                    {canSchedule && !['Completed', 'Cancelled', 'Declined'].includes(ref.status) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setLinkAptTarget(ref);
                          setSelectedAptId(
                            appointments.find((a) => a.patientId === ref.patientId && a.status !== 'Cancelled')?.id || ''
                          );
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Calendar className="w-3 h-3" />
                        <span>Link Appt</span>
                      </button>
                    )}
                    {currentUser?.role !== 'Accountant' && !['Completed', 'Cancelled'].includes(ref.status) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setAttachDocTarget(ref);
                          setSelectedDocId(
                            patientDocuments.find((d) => d.patientId === ref.patientId && d.status === 'Active')?.id || ''
                          );
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Paperclip className="w-3 h-3" />
                        <span>Attach Doc</span>
                      </button>
                    )}
                    {canRecordOutcome && !['Completed', 'Cancelled', 'Declined'].includes(ref.status) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setOutcomeTarget(ref)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Record Outcome
                      </button>
                    )}
                    {canSchedule && !['Completed', 'Cancelled', 'Declined'].includes(ref.status) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleTransition(ref, 'Cancelled')}
                        className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 text-[11px] font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-slate-800/40 rounded-lg p-3">
                  <div>
                    <span className="text-[11px] text-slate-400 block">Requested Service</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">{ref.requestedService}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Clinical Reason</span>
                    <span className="text-slate-700 dark:text-slate-300">{ref.clinicalReason}</span>
                  </div>
                </div>

                {ref.outcome && (
                  <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs space-y-1">
                    <div className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Specialist Outcome Recorded ({ref.outcome.recordedByName})</span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300">
                      <strong>Assessment:</strong> {ref.outcome.assessmentSummary} · <strong>Recommendations:</strong> {ref.outcome.recommendations}
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-1">
                  <div className="flex items-center gap-3">
                    {ref.appointmentDate && (
                      <span className="flex items-center gap-1 text-teal-700 dark:text-teal-300 font-medium">
                        <Calendar className="w-3 h-3" />
                        Linked Appt: {ref.appointmentDate} {ref.appointmentTime}
                      </span>
                    )}
                    {ref.attachments && ref.attachments.length > 0 && (
                      <span className="flex items-center gap-1">
                        <FileText className="w-3 h-3" />
                        {ref.attachments.length} attached document(s)
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedReferral(selectedReferral?.id === ref.id ? null : ref)}
                    className="text-teal-600 dark:text-teal-400 font-semibold hover:underline cursor-pointer"
                  >
                    {selectedReferral?.id === ref.id ? 'Hide Timeline' : 'View Audit Timeline'}
                  </button>
                </div>

                {selectedReferral?.id === ref.id && (
                  <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-1.5 text-[11px]">
                    {ref.workflowHistory.map((ev, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
                        <span>
                          <strong className="text-slate-800 dark:text-white">{ev.status}</strong> — {ev.notes} ({ev.actorName})
                        </span>
                        <span className="font-mono text-slate-400">{formatDateTime(ev.timestamp)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {visibleReferrals.length === 0 && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
                No clinical referrals match the current branch or filter selection.
              </div>
            )}
          </div>
        </>
      )}

      {activeTab === 'specialists' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {specialists.map((spec) => (
            <div
              key={spec.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{spec.name}</h3>
                  <p className="text-xs text-teal-600 dark:text-teal-400 font-medium">
                    {spec.department} · {spec.designation}
                  </p>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                    spec.acceptingReferrals
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {spec.acceptingReferrals ? 'Accepting' : 'Paused'}
                </span>
              </div>
              <div className="text-xs text-slate-500 space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>
                    {spec.workingDays.join(', ')} ({spec.workingHours})
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5" />
                  <span>{branches.find((b) => b.id === spec.branchId)?.name || spec.branchId}</span>
                </div>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingSpecialist(spec);
                    setSpecName(spec.name);
                    setSpecDept(spec.department);
                    setSpecDesignation(spec.designation);
                    setSpecHours(spec.workingHours);
                    setSpecDays(spec.workingDays.join(', '));
                    setSpecBranchId(spec.branchId || 'branch-main');
                    setSpecAccepting(spec.acceptingReferrals);
                    setIsSpecModalOpen(true);
                  }}
                  className="mt-2 px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Edit Directory Entry
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Create Referral Modal (Doctor Only) */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateReferral}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">New Clinical Referral</h3>
              <button type="button" onClick={() => setIsCreateOpen(false)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Patient *</label>
                <select
                  required
                  value={refPatientId}
                  onChange={(e) => {
                    setRefPatientId(e.target.value);
                    setRefConsultationId('');
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.patientId})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Consultation *</label>
                <select
                  value={refConsultationId}
                  onChange={(e) => setRefConsultationId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  <option value="">Latest patient consultation</option>
                  {patientConsultations.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.visitDate} — {c.diagnosis}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Destination Type</label>
                <select
                  value={refDestType}
                  onChange={(e) => setRefDestType(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  <option value="Internal Specialist">Internal Specialist</option>
                  <option value="Department">Department</option>
                  <option value="External Specialist">External Specialist</option>
                  <option value="External Facility">External Facility</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Priority</label>
                <select
                  value={refPriority}
                  onChange={(e) => setRefPriority(e.target.value as ReferralPriority)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  {REFERRAL_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {(refDestType === 'Internal Specialist' || refDestType === 'External Specialist') && (
              <div className="text-xs">
                <label className="block font-semibold mb-1">Specialist *</label>
                <select
                  required
                  value={refSpecialistId}
                  onChange={(e) => {
                    setRefSpecialistId(e.target.value);
                    const found = specialists.find((s) => s.id === e.target.value);
                    if (found) setRefDepartment(found.department);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  <option value="">Select specialist...</option>
                  {specialists
                    .filter((s) => s.active && s.acceptingReferrals)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.department})
                      </option>
                    ))}
                </select>
              </div>
            )}

            <div className="text-xs">
              <label className="block font-semibold mb-1">Destination Department *</label>
              <input
                type="text"
                required
                value={refDepartment}
                onChange={(e) => setRefDepartment(e.target.value)}
                placeholder="Cardiology / Orthopedics / Ophthalmology"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>

            {refDestType === 'External Facility' && (
              <div className="text-xs">
                <label className="block font-semibold mb-1">External Facility Name *</label>
                <input
                  type="text"
                  required
                  value={refFacilityName}
                  onChange={(e) => setRefFacilityName(e.target.value)}
                  placeholder="City Super Specialty Hospital"
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
            )}

            <div className="text-xs">
              <label className="block font-semibold mb-1">Requested Service / Evaluation *</label>
              <input
                type="text"
                required
                minLength={3}
                value={refRequestedService}
                onChange={(e) => setRefRequestedService(e.target.value)}
                placeholder="Echocardiogram and specialist evaluation"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div className="text-xs">
              <label className="block font-semibold mb-1">Clinical Reason *</label>
              <textarea
                required
                minLength={5}
                rows={3}
                value={refClinicalReason}
                onChange={(e) => setRefClinicalReason(e.target.value)}
                placeholder="Clinical indication and pertinent findings..."
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div className="text-xs">
              <label className="block font-semibold mb-1">Follow-Up Instructions</label>
              <input
                type="text"
                value={refFollowUp}
                onChange={(e) => setRefFollowUp(e.target.value)}
                placeholder="Bring prior lab reports"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="px-4 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 text-xs rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer"
              >
                {busy ? 'Saving...' : 'Create & Approve Referral'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Record Outcome Modal */}
      {outcomeTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveOutcome}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-3 text-xs"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Record Outcome — {outcomeTarget.referralNumber}
            </h3>
            <input
              type="text"
              required
              minLength={3}
              value={outcomeResponse}
              onChange={(e) => setOutcomeResponse(e.target.value)}
              placeholder="Specialist response notes *"
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
            <textarea
              required
              minLength={3}
              rows={2}
              value={outcomeSummary}
              onChange={(e) => setOutcomeSummary(e.target.value)}
              placeholder="Assessment summary *"
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
            <textarea
              required
              minLength={3}
              rows={2}
              value={outcomeRecommendations}
              onChange={(e) => setOutcomeRecommendations(e.target.value)}
              placeholder="Clinical recommendations *"
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
            <input
              type="text"
              required
              minLength={3}
              value={outcomeFollowUpPlan}
              onChange={(e) => setOutcomeFollowUpPlan(e.target.value)}
              placeholder="Follow-up plan *"
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setOutcomeTarget(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
              >
                Save Outcome
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Link Appointment Modal */}
      {linkAptTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleLinkAppointment}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-3 text-xs"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Link Appointment — {linkAptTarget.referralNumber}
            </h3>
            <select
              required
              value={selectedAptId}
              onChange={(e) => setSelectedAptId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              <option value="">Select patient appointment...</option>
              {appointments
                .filter((a) => a.patientId === linkAptTarget.patientId && a.status !== 'Cancelled')
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    #{a.tokenNumber} · {a.date} {a.time} ({a.doctorName})
                  </option>
                ))}
            </select>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setLinkAptTarget(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !selectedAptId}
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Link Appointment
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Attach Document Modal */}
      {attachDocTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleAttachDocument}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-3 text-xs"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Attach Clinical Document — {attachDocTarget.referralNumber}
            </h3>
            <select
              required
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              <option value="">Select patient document...</option>
              {patientDocuments
                .filter((d) => d.patientId === attachDocTarget.patientId && d.status === 'Active')
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.originalFilename} ({d.category})
                  </option>
                ))}
            </select>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={shareDocWithPatient}
                onChange={(e) => setShareDocWithPatient(e.target.checked)}
              />
              <span>Visible when Patient Portal attachment sharing is approved</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAttachDocTarget(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !selectedDocId}
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Attach Document
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Specialist Directory Modal (Admin Only) */}
      {isSpecModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSpecialist}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-3 text-xs"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {editingSpecialist ? 'Edit Specialist Entry' : 'Add Specialist Directory Entry'}
            </h3>
            <input
              type="text"
              required
              minLength={2}
              value={specName}
              onChange={(e) => setSpecName(e.target.value)}
              placeholder="Specialist Full Name *"
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
            <input
              type="text"
              required
              minLength={2}
              value={specDept}
              onChange={(e) => setSpecDept(e.target.value)}
              placeholder="Clinical Department *"
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
            <input
              type="text"
              required
              minLength={2}
              value={specDesignation}
              onChange={(e) => setSpecDesignation(e.target.value)}
              placeholder="Designation *"
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
            <input
              type="text"
              required
              value={specDays}
              onChange={(e) => setSpecDays(e.target.value)}
              placeholder="Working Days (comma-separated) *"
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
            <input
              type="text"
              required
              value={specHours}
              onChange={(e) => setSpecHours(e.target.value)}
              placeholder="Working Hours *"
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
            <select
              value={specBranchId}
              onChange={(e) => setSpecBranchId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={specAccepting}
                onChange={(e) => setSpecAccepting(e.target.checked)}
              />
              <span>Currently accepting clinical referrals</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsSpecModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-3 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Save Specialist
              </button>
            </div>
          </form>
        </div>
      )}

      {transitionReasonTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmTransitionWithReason}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 text-xs shadow-2xl"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Mark Referral {transitionReasonTarget.referral.referralNumber} as{' '}
              {transitionReasonTarget.nextStatus}
            </h3>
            <p className="text-slate-500 dark:text-slate-400">
              Provide a clear clinical or administrative reason for audit logging (minimum 5 characters).
            </p>
            {transitionReasonError && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300">
                {transitionReasonError}
              </div>
            )}
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Reason *
              </label>
              <textarea
                rows={3}
                required
                value={transitionReasonText}
                onChange={(e) => {
                  setTransitionReasonText(e.target.value);
                  if (transitionReasonError) setTransitionReasonError(null);
                }}
                placeholder={`Enter reason to mark as ${transitionReasonTarget.nextStatus}...`}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setTransitionReasonTarget(null);
                  setTransitionReasonError(null);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Updating...' : `Confirm ${transitionReasonTarget.nextStatus}`}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default ReferralsPage;
