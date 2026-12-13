import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  ClinicalSafetyCategory,
  ClinicalSafetyObservationRecord,
  DoctorRiskCategory,
  SafetyFlagLifecycleStatus,
  SafetyLinkedRecordType,
  SafetyObservationSource,
} from '../types/clinic';
import {
  DEFAULT_CLINICAL_SAFETY_CATEGORIES,
  DOCTOR_RISK_CATEGORIES,
  SAFETY_LINKED_RECORD_TYPES,
  SAFETY_OBSERVATION_SOURCES,
  aggregateClinicalSafetyOperationalSummary,
  canAssignOrEscalateSafetyCase,
  canPerformDoctorSafetyAssessment,
  canReportSafetyObservation,
  canTransitionSafetyLifecycle,
  isSafetyCaseOpen,
  isSafetyReviewOverdue,
} from '../lib/clinicalSafety';
import { canStaffAccessBranch as canAccessBranch } from '../lib/branchIsolation';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  History,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';

export const ClinicalSafetyPage: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    patients,
    consultations,
    prescriptions,
    diagnosticResults,
    imagingReports,
    patientAllergies,
    adverseDrugReactions,
    chronicConditions,
    carePlans,
    appointments,
    followUps,
    staff,
    branches,
    activeBranchId,
    clinicalSafetyObservations,
    canPerform,
    getClinicToday,
    formatDate,
    formatDateTime,
    reportSafetyObservation,
    assignSafetyObservation,
    recordDoctorSafetyAssessment,
    transitionSafetyStatus,
    escalateSafetyObservation,
    acknowledgeSafetyObservation,
    releaseSafetyInstructionsToPatient,
    reopenSafetyObservation,
  } = useData();

  const todayIso = getClinicToday();
  const actor = currentUser
    ? {
        uid: currentUser.id,
        name: currentUser.name,
        role: currentUser.role,
        status: currentUser.status,
        branchId: currentUser.branchId,
        branchIds: currentUser.branchIds,
      }
    : null;

  const canView = canPerform('clinicalSafety', 'view');
  const canCreate = canPerform('clinicalSafety', 'create') && canReportSafetyObservation(actor);
  const isDoctor = canPerformDoctorSafetyAssessment(actor);
  const canAssignOrEscalate = canAssignOrEscalateSafetyCase(actor);

  // Filters
  const [branchFilter, setBranchFilter] = useState<string>(
    activeBranchId && activeBranchId !== 'all' ? activeBranchId : 'all'
  );
  const [statusFilter, setStatusFilter] = useState<string>('open');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [overdueOnly, setOverdueOnly] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Feedback banner
  const [actionNotice, setActionNotice] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Selected record for history/detail drawer
  const [selectedObsId, setSelectedObsId] = useState<string | null>(null);

  // Modals
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [obsPatientId, setObsPatientId] = useState('');
  const [obsBranchId, setObsBranchId] = useState(
    activeBranchId && activeBranchId !== 'all'
      ? activeBranchId
      : branches[0]?.id || 'branch-main'
  );
  const [obsCategory, setObsCategory] = useState<ClinicalSafetyCategory>(
    'Allergy Safety Concern'
  );
  const [obsCustomLabel, setObsCustomLabel] = useState('');
  const [obsSource, setObsSource] = useState<SafetyObservationSource>('Consultation Review');
  const [obsLinkedType, setObsLinkedType] = useState<SafetyLinkedRecordType | ''>('');
  const [obsLinkedId, setObsLinkedId] = useState('');
  const [obsDoctorUid, setObsDoctorUid] = useState('');
  const [obsDueDate, setObsDueDate] = useState('');
  const [obsDescription, setObsDescription] = useState('');
  const [obsBusy, setObsBusy] = useState(false);

  // Doctor Assessment Modal
  const [assessTarget, setAssessTarget] = useState<ClinicalSafetyObservationRecord | null>(null);
  const [assessRisk, setAssessRisk] = useState<DoctorRiskCategory>('Moderate');
  const [assessSummary, setAssessSummary] = useState('');
  const [assessReason, setAssessReason] = useState('');
  const [assessAction, setAssessAction] = useState('');
  const [assessGuidanceNote, setAssessGuidanceNote] = useState('');
  const [assessDate, setAssessDate] = useState(() => todayIso);
  const [assessNextDate, setAssessNextDate] = useState('');
  const [assessNextStatus, setAssessNextStatus] = useState<
    'Under Clinical Review' | 'Action Required' | 'Monitoring' | 'Resolved'
  >('Monitoring');
  const [assessBusy, setAssessBusy] = useState(false);

  // Assign / Escalate Modal
  const [escalateTarget, setEscalateTarget] = useState<{
    obs: ClinicalSafetyObservationRecord;
    mode: 'assign' | 'escalate';
  } | null>(null);
  const [escDoctorUid, setEscDoctorUid] = useState('');
  const [escDueDate, setEscDueDate] = useState('');
  const [escReason, setEscReason] = useState('');
  const [escBusy, setEscBusy] = useState(false);

  // Lifecycle Action Modal (Resolve / Reopen / Release Instructions)
  const [lifecycleModal, setLifecycleModal] = useState<{
    obs: ClinicalSafetyObservationRecord;
    mode: 'resolve' | 'reopen' | 'release_patient' | 'acknowledge';
  } | null>(null);
  const [lifecycleText, setLifecycleText] = useState('');
  const [lifecycleSecondaryText, setLifecycleSecondaryText] = useState('');
  const [lifecycleDate, setLifecycleDate] = useState('');
  const [lifecycleBusy, setLifecycleBusy] = useState(false);

  const authorizedBranches = useMemo(
    () => branches.filter((b) => canAccessBranch(actor, b.id)),
    [branches, actor]
  );

  const branchScopedDoctors = useMemo(
    () =>
      staff.filter(
        (s) =>
          s.role === 'Doctor' &&
          s.employmentStatus === 'Active' &&
          s.status !== 'Inactive' &&
          (!branchFilter || branchFilter === 'all' || canAccessBranch(s, branchFilter))
      ),
    [staff, branchFilter]
  );

  const operationalSummary = useMemo(
    () =>
      aggregateClinicalSafetyOperationalSummary({
        observations: clinicalSafetyObservations,
        branches,
        actor,
        todayIso,
        selectedBranchId: branchFilter,
      }),
    [clinicalSafetyObservations, branches, actor, todayIso, branchFilter]
  );

  const visibleObservations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return clinicalSafetyObservations.filter((obs) => {
      if (!canAccessBranch(actor, obs.branchId)) return false;
      if (branchFilter !== 'all' && obs.branchId !== branchFilter) return false;
      if (statusFilter === 'open' && !isSafetyCaseOpen(obs.status)) return false;
      if (statusFilter === 'pending_review' && obs.doctorConfirmed) return false;
      if (statusFilter === 'confirmed' && !obs.doctorConfirmed) return false;
      if (
        statusFilter !== 'all' &&
        statusFilter !== 'open' &&
        statusFilter !== 'pending_review' &&
        statusFilter !== 'confirmed' &&
        obs.status !== statusFilter
      ) {
        return false;
      }
      if (categoryFilter !== 'all' && obs.category !== categoryFilter) return false;
      if (overdueOnly && !isSafetyReviewOverdue(obs, todayIso)) return false;
      if (q) {
        const hay = [
          obs.safetyReference,
          obs.patientName,
          obs.patientCode,
          obs.category,
          obs.description,
          obs.assignedDoctorName || '',
          obs.linkedRecordReference || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    clinicalSafetyObservations,
    actor,
    branchFilter,
    statusFilter,
    categoryFilter,
    overdueOnly,
    todayIso,
    searchTerm,
  ]);

  const selectedObs = useMemo(
    () => clinicalSafetyObservations.find((o) => o.id === selectedObsId) || null,
    [clinicalSafetyObservations, selectedObsId]
  );

  const activePatients = useMemo(
    () => patients.filter((p) => p.status !== 'Archived'),
    [patients]
  );

  // Linked clinical records for selected patient in Report Observation Modal
  const linkedRecordOptions = useMemo(() => {
    if (!obsPatientId || !obsLinkedType) return [];
    const pat = patients.find((p) => p.id === obsPatientId);
    const pCode = pat?.patientId;
    const matchPatient = (pid?: string, code?: string) =>
      pid === obsPatientId || (pCode && (pid === pCode || code === pCode));

    switch (obsLinkedType) {
      case 'consultation':
        return consultations
          .filter((c) => matchPatient(c.patientId))
          .map((c) => ({
            id: c.id,
            ref: `${c.date} · Dr. ${c.doctorName}`,
            label: `${c.date} — ${c.diagnosis || 'Consultation'}`,
          }));
      case 'prescription':
        return prescriptions
          .filter((rx) => matchPatient(rx.patientId))
          .map((rx) => ({
            id: rx.id,
            ref: rx.rxNumber || rx.id,
            label: `${rx.rxNumber || rx.id} · ${rx.date} (${rx.items.length} meds)`,
          }));
      case 'laboratory':
        return diagnosticResults
          .filter((r) => matchPatient(r.patientId))
          .map((r) => ({
            id: r.id,
            ref: r.reportNumber || r.orderNumber || r.id,
            label: `${r.reportNumber || r.orderNumber} · ${
              r.entries?.map((e) => e.testName).filter(Boolean).slice(0, 2).join(', ') ||
              r.orderNumber
            }`,
          }));
      case 'radiology':
        return imagingReports
          .filter((r) => matchPatient(r.patientId))
          .map((r) => ({
            id: r.id,
            ref: r.reportNumber || r.orderNumber || r.id,
            label: `${r.reportNumber} · ${r.modality} (${r.studySummary})`,
          }));
      case 'allergy':
        return patientAllergies
          .filter((a) => matchPatient(a.patientId, a.patientCode))
          .map((a) => ({
            id: a.id,
            ref: a.allergyReference,
            label: `${a.allergyReference} · ${a.substance} (${a.status})`,
          }));
      case 'adr':
        return adverseDrugReactions
          .filter((r) => matchPatient(r.patientId, r.patientCode))
          .map((r) => ({
            id: r.id,
            ref: r.adrReference,
            label: `${r.adrReference} · ${r.suspectedMedicine} (${r.severity})`,
          }));
      case 'chronic_condition':
        return chronicConditions
          .filter((c) => matchPatient(c.patientId, c.patientCode))
          .map((c) => ({
            id: c.id,
            ref: c.conditionReference,
            label: `${c.conditionReference} · ${c.conditionName} (${c.status})`,
          }));
      case 'care_plan':
        return carePlans
          .filter((cp) => matchPatient(cp.patientId))
          .map((cp) => ({
            id: cp.id,
            ref: cp.carePlanNumber,
            label: `${cp.carePlanNumber} · ${cp.department} (${cp.status})`,
          }));
      case 'appointment':
        return appointments
          .filter((ap) => matchPatient(ap.patientId))
          .map((ap) => ({
            id: ap.id,
            ref: `APT-${ap.date}-${ap.tokenNumber}`,
            label: `${ap.date} ${ap.time} · Dr. ${ap.doctorName}`,
          }));
      case 'follow_up':
        return followUps
          .filter((fu) => matchPatient(fu.patientId))
          .map((fu) => ({
            id: fu.id,
            ref: fu.id,
            label: `${fu.recommendedDate} · ${fu.doctorName} (${fu.status})`,
          }));
      default:
        return [];
    }
  }, [
    obsPatientId,
    obsLinkedType,
    patients,
    consultations,
    prescriptions,
    diagnosticResults,
    imagingReports,
    patientAllergies,
    adverseDrugReactions,
    chronicConditions,
    carePlans,
    appointments,
    followUps,
  ]);

  if (!canView) {
    return (
      <div className="max-w-lg mx-auto mt-12 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-xl p-8 text-center space-y-3">
        <ShieldAlert className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Clinical Safety Access Restricted
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Your role ({currentUser?.role || 'Unknown'}) does not have clinical permissions to access Patient Safety observations or risk assessments.
        </p>
      </div>
    );
  }

  const getBranchName = (bId: string) =>
    branches.find((b) => b.id === bId)?.name || bId;

  const getStatusToneClass = (status: SafetyFlagLifecycleStatus): string => {
    switch (status) {
      case 'Action Required':
        return 'text-rose-700 dark:text-rose-400';
      case 'Pending Review':
      case 'Reported':
      case 'Reopened':
        return 'text-amber-700 dark:text-amber-400';
      case 'Under Clinical Review':
        return 'text-sky-700 dark:text-sky-400';
      case 'Monitoring':
        return 'text-teal-700 dark:text-teal-400';
      case 'Resolved':
      case 'Closed':
        return 'text-emerald-700 dark:text-emerald-400';
      default:
        return 'text-slate-600 dark:text-slate-300';
    }
  };

  const getRiskToneClass = (risk: DoctorRiskCategory): string => {
    switch (risk) {
      case 'Urgent Review':
      case 'High':
        return 'text-rose-700 dark:text-rose-400';
      case 'Moderate':
        return 'text-amber-700 dark:text-amber-400';
      case 'Low':
        return 'text-emerald-700 dark:text-emerald-400';
      default:
        return 'text-slate-600 dark:text-slate-300';
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionNotice(null);
    setObsBusy(true);
    try {
      const selectedLink = linkedRecordOptions.find((o) => o.id === obsLinkedId);
      const created = await reportSafetyObservation({
        patientId: obsPatientId,
        branchId: obsBranchId,
        category: obsCategory,
        customCategoryLabel:
          obsCategory === 'Other Clinical Safety Concern' ? obsCustomLabel : undefined,
        description: obsDescription,
        sourceOfInformation: obsSource,
        linkedRecordType: obsLinkedType || undefined,
        linkedRecordId: obsLinkedId || undefined,
        linkedRecordReference: selectedLink?.ref,
        assignedDoctorUid: obsDoctorUid || undefined,
        dueReviewAt: obsDueDate || undefined,
      });
      setIsReportOpen(false);
      setObsPatientId('');
      setObsDescription('');
      setObsCustomLabel('');
      setObsLinkedType('');
      setObsLinkedId('');
      setObsDoctorUid('');
      setObsDueDate('');
      setSelectedObsId(created.id);
      setActionNotice({
        type: 'ok',
        text: `Safety observation ${created.safetyReference} logged as an unverified concern awaiting Doctor assessment.`,
      });
    } catch (err: any) {
      setActionNotice({
        type: 'err',
        text: err?.message || 'Unable to log clinical safety observation.',
      });
    } finally {
      setObsBusy(false);
    }
  };

  const handleDoctorAssessSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assessTarget) return;
    setActionNotice(null);
    setAssessBusy(true);
    try {
      const updated = await recordDoctorSafetyAssessment({
        safetyId: assessTarget.id,
        riskCategory: assessRisk,
        clinicalAssessment: assessSummary,
        assessmentReason: assessReason,
        requiredReviewAction: assessAction,
        urgentClinicalGuidanceNotice: assessGuidanceNote || undefined,
        reviewDate: assessDate,
        nextReviewDate: assessNextDate || undefined,
        nextStatus: assessNextStatus,
      });
      setAssessTarget(null);
      setSelectedObsId(updated.id);
      setActionNotice({
        type: 'ok',
        text: `Doctor clinical risk assessment saved for ${updated.safetyReference} (Risk: ${assessRisk}).`,
      });
    } catch (err: any) {
      setActionNotice({
        type: 'err',
        text: err?.message || 'Unable to save doctor clinical risk assessment.',
      });
    } finally {
      setAssessBusy(false);
    }
  };

  const handleEscalateOrAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!escalateTarget) return;
    setActionNotice(null);
    setEscBusy(true);
    try {
      if (escalateTarget.mode === 'assign') {
        const updated = await assignSafetyObservation({
          safetyId: escalateTarget.obs.id,
          targetDoctorUid: escDoctorUid,
          dueReviewAt: escDueDate || undefined,
          notes: escReason || undefined,
        });
        setSelectedObsId(updated.id);
        setActionNotice({
          type: 'ok',
          text: `Assigned ${updated.safetyReference} to Dr. ${updated.assignedDoctorName}.`,
        });
      } else {
        const updated = await escalateSafetyObservation({
          safetyId: escalateTarget.obs.id,
          targetDoctorUid: escDoctorUid,
          reason: escReason,
        });
        setSelectedObsId(updated.id);
        setActionNotice({
          type: 'ok',
          text: `Escalation recorded for ${updated.safetyReference}; Doctor acknowledgement notification sent.`,
        });
      }
      setEscalateTarget(null);
      setEscReason('');
    } catch (err: any) {
      setActionNotice({
        type: 'err',
        text: err?.message || 'Unable to complete assignment or escalation.',
      });
    } finally {
      setEscBusy(false);
    }
  };

  const handleLifecycleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lifecycleModal) return;
    setActionNotice(null);
    setLifecycleBusy(true);
    try {
      const { obs, mode } = lifecycleModal;
      if (mode === 'resolve') {
        const updated = await transitionSafetyStatus({
          safetyId: obs.id,
          nextStatus: 'Resolved',
          resolutionSummary: lifecycleText,
          actionTakenSummary: lifecycleSecondaryText || undefined,
        });
        setSelectedObsId(updated.id);
        setActionNotice({
          type: 'ok',
          text: `Safety case ${updated.safetyReference} marked Resolved.`,
        });
      } else if (mode === 'reopen') {
        const updated = await reopenSafetyObservation({
          safetyId: obs.id,
          reason: lifecycleText,
          dueReviewAt: lifecycleDate || undefined,
        });
        setSelectedObsId(updated.id);
        setActionNotice({
          type: 'ok',
          text: `Safety case ${updated.safetyReference} reopened with documented audit reason.`,
        });
      } else if (mode === 'acknowledge') {
        const updated = await acknowledgeSafetyObservation({
          safetyId: obs.id,
          acknowledgementNotes: lifecycleText,
          actionTaken: lifecycleSecondaryText || undefined,
        });
        setSelectedObsId(updated.id);
        setActionNotice({
          type: 'ok',
          text: `Acknowledgement logged for ${updated.safetyReference}.`,
        });
      } else if (mode === 'release_patient') {
        const updated = await releaseSafetyInstructionsToPatient({
          safetyId: obs.id,
          patientInstructionsText: lifecycleText,
        });
        setSelectedObsId(updated.id);
        setActionNotice({
          type: 'ok',
          text: `Clinic-approved patient-facing instructions released for ${updated.safetyReference}. Internal staff notes remain hidden.`,
        });
      }
      setLifecycleModal(null);
      setLifecycleText('');
      setLifecycleSecondaryText('');
      setLifecycleDate('');
    } catch (err: any) {
      setActionNotice({
        type: 'err',
        text: err?.message || 'Unable to update clinical safety record.',
      });
    } finally {
      setLifecycleBusy(false);
    }
  };

  const handleAdminOrDoctorClose = async (obs: ClinicalSafetyObservationRecord) => {
    setActionNotice(null);
    try {
      const updated = await transitionSafetyStatus({
        safetyId: obs.id,
        nextStatus: 'Closed',
      });
      setSelectedObsId(updated.id);
      setActionNotice({
        type: 'ok',
        text: `Safety case ${updated.safetyReference} closed.`,
      });
    } catch (err: any) {
      setActionNotice({
        type: 'err',
        text: err?.message || 'Unable to close safety case.',
      });
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <AlertOctagon className="w-5 h-5 text-teal-600" />
            <span>Clinical Risk Assessment &amp; Patient Safety Monitoring</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Staff safety concerns remain unconfirmed observations until an authorized Doctor evaluates risk, sets clinical review actions, and documents resolution. No automated risk scoring or diagnosis is used.
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => {
              setObsBranchId(
                branchFilter !== 'all' ? branchFilter : authorizedBranches[0]?.id || 'branch-main'
              );
              setIsReportOpen(true);
            }}
            className="px-4 py-2 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer self-start lg:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Report Safety Observation</span>
          </button>
        )}
      </div>

      {actionNotice && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            actionNotice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
          }`}
        >
          <span>{actionNotice.text}</span>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Aggregated Branch-Scoped Operational Summary (Zero PII, Zero Doctor Rankings) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Open Safety Cases
          </div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {operationalSummary.totalOpen}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Branch-scoped active items</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Pending Clinical Review
          </div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
            {operationalSummary.pendingClinicalReview}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Awaiting doctor assessment</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Overdue Reviews
          </div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
            {operationalSummary.overdueSafetyReviews}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Past scheduled review date</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Action Required
          </div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
            {operationalSummary.actionRequiredCount}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Doctor-flagged follow-up</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Active Monitoring
          </div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-teal-600 dark:text-teal-400">
            {operationalSummary.monitoringCount}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Under clinical supervision</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Resolved / Closed
          </div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            {operationalSummary.resolvedOrClosedCount}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Completed safety loops</div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search SAF #, patient, linked record..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <select
            aria-label="Filter by branch"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
          >
            {authorizedBranches.length > 1 && <option value="all">All Authorized Branches</option>}
            {authorizedBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
          >
            <option value="open">Open Safety Cases</option>
            <option value="pending_review">Unconfirmed Staff Concerns Only</option>
            <option value="confirmed">Doctor-Assessed Records Only</option>
            <option value="all">All Statuses</option>
            <option value="Pending Review">Pending Review</option>
            <option value="Under Clinical Review">Under Clinical Review</option>
            <option value="Action Required">Action Required</option>
            <option value="Monitoring">Monitoring</option>
            <option value="Resolved">Resolved</option>
            <option value="Closed">Closed</option>
            <option value="Reopened">Reopened</option>
          </select>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
          >
            <option value="all">All Categories</option>
            {DEFAULT_CLINICAL_SAFETY_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setOverdueOnly((v) => !v)}
            className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer flex items-center gap-1.5 ${
              overdueOnly
                ? 'bg-rose-600 text-white border-rose-600'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Overdue Only</span>
          </button>
        </div>

        <div className="text-[11px] font-mono tabular-nums text-slate-500">
          Showing {visibleObservations.length} record{visibleObservations.length === 1 ? '' : 's'}
        </div>
      </div>

      {/* Main Split View: Records List + Selected Audit / Detail Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
        <div className="xl:col-span-2 space-y-3">
          {visibleObservations.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
              <ShieldCheck className="w-8 h-8 text-teal-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                No clinical safety records match the active filters
              </p>
              <p className="text-xs text-slate-500">
                Adjust branch, status, or search criteria above, or report a new staff observation if clinical review is required.
              </p>
            </div>
          ) : (
            visibleObservations.map((obs) => {
              const overdue = isSafetyReviewOverdue(obs, todayIso);
              const isSelected = selectedObsId === obs.id;
              return (
                <div
                  key={obs.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedObsId(obs.id)}
                  onKeyDown={(e) => {
                    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      setSelectedObsId(obs.id);
                    }
                  }}
                  className={`bg-white dark:bg-slate-900 border rounded-xl p-4 space-y-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-teal-600 dark:border-teal-500'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  {/* Top Row: Reference · Status · Risk Distinction (Zero-Pill Typography) */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                          {obs.safetyReference}
                        </span>
                        <span className="text-slate-300 dark:text-slate-600">·</span>
                        <span className={`font-semibold ${getStatusToneClass(obs.status)}`}>
                          {obs.status}
                        </span>
                        <span className="text-slate-300 dark:text-slate-600">·</span>
                        {obs.doctorConfirmed && obs.doctorAssessment ? (
                          <span
                            className={`font-semibold ${getRiskToneClass(
                              obs.doctorAssessment.riskCategory
                            )}`}
                          >
                            Doctor Assessed Risk: {obs.doctorAssessment.riskCategory}
                          </span>
                        ) : (
                          <span className="font-semibold text-amber-700 dark:text-amber-400">
                            Concern Only (Unverified Staff Observation)
                          </span>
                        )}
                        {overdue && (
                          <>
                            <span className="text-slate-300 dark:text-slate-600">·</span>
                            <span className="font-semibold text-rose-600 dark:text-rose-400">
                              Overdue Review
                            </span>
                          </>
                        )}
                        {obs.escalated && !obs.acknowledgedAt && (
                          <>
                            <span className="text-slate-300 dark:text-slate-600">·</span>
                            <span className="font-semibold text-rose-600 dark:text-rose-400">
                              Escalated · Ack Pending
                            </span>
                          </>
                        )}
                      </div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {obs.patientName}{' '}
                        <span className="text-xs font-mono font-normal text-slate-500">
                          ({obs.patientCode})
                        </span>
                        <span className="text-xs font-normal text-slate-500">
                          {' '}
                          · {obs.category}
                          {obs.customCategoryLabel ? ` (${obs.customCategoryLabel})` : ''}
                        </span>
                      </div>
                    </div>

                    <div className="text-right text-[11px] font-mono tabular-nums text-slate-500">
                      <div>{getBranchName(obs.branchId)}</div>
                      {obs.dueReviewAt && <div>Due: {formatDate(obs.dueReviewAt)}</div>}
                    </div>
                  </div>

                  {/* Staff Observation Summary */}
                  <div className="text-xs text-slate-700 dark:text-slate-300">
                    {obs.description}
                  </div>

                  {/* Metadata Line */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Source: {obs.sourceOfInformation}</span>
                    <span>·</span>
                    <span>
                      Reported by {obs.reportedByName} ({obs.reportedByRole})
                    </span>
                    {obs.assignedDoctorName && (
                      <>
                        <span>·</span>
                        <span>Assigned: Dr. {obs.assignedDoctorName}</span>
                      </>
                    )}
                    {obs.linkedRecordReference && (
                      <>
                        <span>·</span>
                        <span className="font-mono">
                          Linked {obs.linkedRecordType}: {obs.linkedRecordReference}
                        </span>
                      </>
                    )}
                    {obs.releasedToPatient && (
                      <>
                        <span>·</span>
                        <span className="text-teal-700 dark:text-teal-400 font-semibold">
                          Patient Safety Guidance Released
                        </span>
                      </>
                    )}
                  </div>

                  {/* Verified Doctor Assessment Snippet if confirmed */}
                  {obs.doctorConfirmed && obs.doctorAssessment && (
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        Doctor Clinical Assessment ({obs.doctorAssessment.assessedByDoctorName} ·{' '}
                        <span className="font-mono">{formatDate(obs.doctorAssessment.reviewDate)}</span>)
                      </div>
                      <p className="text-slate-700 dark:text-slate-300">
                        {obs.doctorAssessment.clinicalAssessment}
                      </p>
                      <div className="text-[11px] text-slate-500">
                        Required Action: {obs.doctorAssessment.requiredReviewAction}
                        {obs.doctorAssessment.nextReviewDate
                          ? ` · Next Review: ${formatDate(obs.doctorAssessment.nextReviewDate)}`
                          : ''}
                      </div>
                      {obs.doctorAssessment.urgentClinicalGuidanceNotice && (
                        <div className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                          Clinic-Approved Urgent Notice:{' '}
                          {obs.doctorAssessment.urgentClinicalGuidanceNotice}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Row Action Buttons */}
                  <div
                    className="flex flex-wrap items-center gap-2 pt-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {isDoctor && canAccessBranch(actor, obs.branchId) && isSafetyCaseOpen(obs.status) && (
                      <button
                        type="button"
                        onClick={() => {
                          setAssessTarget(obs);
                          setAssessRisk(obs.doctorAssessment?.riskCategory || 'Moderate');
                          setAssessSummary(obs.doctorAssessment?.clinicalAssessment || '');
                          setAssessReason(obs.doctorAssessment?.assessmentReason || '');
                          setAssessAction(obs.doctorAssessment?.requiredReviewAction || '');
                          setAssessGuidanceNote(
                            obs.doctorAssessment?.urgentClinicalGuidanceNotice || ''
                          );
                          setAssessDate(todayIso);
                          setAssessNextDate(
                            obs.doctorAssessment?.nextReviewDate || obs.dueReviewAt || ''
                          );
                          setAssessNextStatus('Monitoring');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-semibold cursor-pointer flex items-center gap-1"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        <span>
                          {obs.doctorConfirmed ? 'Update Risk Assessment' : 'Doctor Risk Assessment'}
                        </span>
                      </button>
                    )}

                    {canAssignOrEscalate &&
                      canAccessBranch(actor, obs.branchId) &&
                      isSafetyCaseOpen(obs.status) && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEscalateTarget({ obs, mode: 'assign' });
                              setEscDoctorUid(
                                obs.assignedDoctorUid || branchScopedDoctors[0]?.uid || ''
                              );
                              setEscDueDate(obs.dueReviewAt || todayIso);
                              setEscReason('');
                            }}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer flex items-center gap-1"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Assign Doctor</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setEscalateTarget({ obs, mode: 'escalate' });
                              setEscDoctorUid(
                                obs.assignedDoctorUid || branchScopedDoctors[0]?.uid || ''
                              );
                              setEscReason(
                                overdue
                                  ? `Review overdue since ${obs.dueReviewAt}; escalating for clinical prioritization.`
                                  : ''
                              );
                            }}
                            className="px-2.5 py-1 rounded-lg border border-amber-300 dark:border-amber-800 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-[11px] font-semibold cursor-pointer flex items-center gap-1"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>Escalate</span>
                          </button>
                        </>
                      )}

                    {isDoctor &&
                      canAccessBranch(actor, obs.branchId) &&
                      isSafetyCaseOpen(obs.status) &&
                      !obs.acknowledgedAt && (
                        <button
                          type="button"
                          onClick={() => {
                            setLifecycleModal({ obs, mode: 'acknowledge' });
                            setLifecycleText('Clinician acknowledged safety case.');
                            setLifecycleSecondaryText('');
                          }}
                          className="px-2.5 py-1 rounded-lg border border-teal-300 dark:border-teal-800 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30 text-[11px] font-semibold cursor-pointer"
                        >
                          Acknowledge
                        </button>
                      )}

                    {isDoctor &&
                      canAccessBranch(actor, obs.branchId) &&
                      obs.doctorConfirmed &&
                      isSafetyCaseOpen(obs.status) && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setLifecycleModal({ obs, mode: 'resolve' });
                              setLifecycleText(obs.resolutionSummary || '');
                              setLifecycleSecondaryText(obs.actionTakenSummary || '');
                            }}
                            className="px-2.5 py-1 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-[11px] font-semibold cursor-pointer flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Mark Resolved</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setLifecycleModal({ obs, mode: 'release_patient' });
                              setLifecycleText(obs.patientInstructionsText || '');
                            }}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer flex items-center gap-1"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>
                              {obs.releasedToPatient
                                ? 'Update Patient Guidance'
                                : 'Release Patient Guidance'}
                            </span>
                          </button>
                        </>
                      )}

                    {obs.status === 'Resolved' &&
                      canTransitionSafetyLifecycle(actor, obs.status, 'Closed', obs.branchId) && (
                        <button
                          type="button"
                          onClick={() => void handleAdminOrDoctorClose(obs)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer"
                        >
                          Close Case
                        </button>
                      )}

                    {(obs.status === 'Resolved' || obs.status === 'Closed') &&
                      canTransitionSafetyLifecycle(actor, obs.status, 'Reopened', obs.branchId) && (
                        <button
                          type="button"
                          onClick={() => {
                            setLifecycleModal({ obs, mode: 'reopen' });
                            setLifecycleText('');
                            setLifecycleDate(todayIso);
                          }}
                          className="px-2.5 py-1 rounded-lg border border-amber-300 dark:border-amber-800 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-[11px] font-semibold cursor-pointer flex items-center gap-1"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reopen</span>
                        </button>
                      )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right Column: Audit Trail, Assessment History, Escalation History & Branch Operational Counts */}
        <div className="space-y-4">
          {selectedObs ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono font-bold text-slate-900 dark:text-white">
                    {selectedObs.safetyReference}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {selectedObs.patientName} ({selectedObs.patientCode})
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedObsId(null)}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1">
                <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-teal-600" />
                  <span>Patient Portal Visibility</span>
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                  {selectedObs.releasedToPatient && selectedObs.patientInstructionsApproved
                    ? `Released by ${selectedObs.patientInstructionsReleasedByName} on ${formatDateTime(
                        selectedObs.patientInstructionsReleasedAt || selectedObs.updatedAt
                      )}. Internal clinical notes & risk labels remain hidden.`
                    : 'Not visible to patient. Internal staff concerns and clinician risk assessments are strictly hidden unless a Doctor explicitly publishes patient-facing instructions.'}
                </div>
              </div>

              {selectedObs.escalationHistory.length > 0 && (
                <div className="space-y-2">
                  <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                    <span>Escalation &amp; Acknowledgement Trail ({selectedObs.escalationHistory.length})</span>
                  </h3>
                  <div className="space-y-2">
                    {selectedObs.escalationHistory.map((esc) => (
                      <div
                        key={esc.id}
                        className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-1 text-[11px]"
                      >
                        <div className="font-semibold text-slate-900 dark:text-white">
                          Escalated to Dr. {esc.targetDoctorName}
                          {esc.overdueDetected ? ' · Overdue' : ''}
                        </div>
                        <div className="text-slate-600 dark:text-slate-300">{esc.reason}</div>
                        <div className="font-mono text-slate-500">
                          {formatDateTime(esc.escalatedAt)} · By {esc.escalatedByName}
                        </div>
                        {esc.acknowledgedAt && (
                          <div className="text-emerald-700 dark:text-emerald-400">
                            Ack by {esc.acknowledgedByName} on {formatDateTime(esc.acknowledgedAt)}
                            {esc.actionTaken ? ` — Action: ${esc.actionTaken}` : ''}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-teal-600" />
                  <span>Immutable Lifecycle Audit Trail ({selectedObs.statusHistory.length})</span>
                </h3>
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {selectedObs.statusHistory
                    .slice()
                    .reverse()
                    .map((item) => (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-0.5 text-[11px]"
                      >
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {item.action} → {item.newStatus}
                        </div>
                        {item.notes && (
                          <div className="text-slate-600 dark:text-slate-300">{item.notes}</div>
                        )}
                        {item.reason && (
                          <div className="text-amber-700 dark:text-amber-300">
                            Reason: {item.reason}
                          </div>
                        )}
                        <div className="font-mono text-slate-500">
                          {formatDateTime(item.performedAt)} · {item.performedByName} ({item.performedByRole})
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-teal-600" />
                <span>Branch Operational Breakdown (Zero PII)</span>
              </h3>
              {operationalSummary.branchBreakdown.length === 0 ? (
                <p className="text-slate-500">No branch activity recorded for current filters.</p>
              ) : (
                <div className="space-y-2">
                  {operationalSummary.branchBreakdown.map((br) => (
                    <div
                      key={br.branchId}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex items-center justify-between"
                    >
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {br.branchName}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                        {br.openCount} open · {br.pendingReviewCount} pending ·{' '}
                        <span className={br.overdueCount > 0 ? 'text-rose-600 font-bold' : ''}>
                          {br.overdueCount} overdue
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-[11px] text-slate-500 pt-1">
                Select any observation card on the left to inspect its append-only assessment history, escalation logs, and patient portal visibility state.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Modal 1: Report Clinical Safety Observation */}
      {isReportOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleReportSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl p-6 space-y-4 text-xs shadow-2xl my-8"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Report Clinical Safety Observation
                </h2>
                <p className="text-[11px] text-slate-500">
                  Logged as an unverified staff concern until evaluated by an authorized Doctor.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsReportOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Patient *</label>
                <select
                  required
                  value={obsPatientId}
                  onChange={(e) => {
                    setObsPatientId(e.target.value);
                    setObsLinkedId('');
                  }}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="">Select permanent patient...</option>
                  {activePatients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.patientId})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">Branch *</label>
                <select
                  required
                  value={obsBranchId}
                  onChange={(e) => setObsBranchId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {authorizedBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Safety Category *</label>
                <select
                  required
                  value={obsCategory}
                  onChange={(e) => setObsCategory(e.target.value as ClinicalSafetyCategory)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {DEFAULT_CLINICAL_SAFETY_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">Source of Information *</label>
                <select
                  required
                  value={obsSource}
                  onChange={(e) => setObsSource(e.target.value as SafetyObservationSource)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {SAFETY_OBSERVATION_SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {obsCategory === 'Other Clinical Safety Concern' && (
              <div>
                <label className="block font-semibold mb-1">Doctor-Defined Category Label</label>
                <input
                  type="text"
                  value={obsCustomLabel}
                  onChange={(e) => setObsCustomLabel(e.target.value)}
                  placeholder="Enter clinic safety concern sub-label"
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Linked Record Type (optional)</label>
                <select
                  value={obsLinkedType}
                  onChange={(e) => {
                    setObsLinkedType(e.target.value as SafetyLinkedRecordType | '');
                    setObsLinkedId('');
                  }}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="">None / General Patient Chart</option>
                  {SAFETY_LINKED_RECORD_TYPES.map((rt) => (
                    <option key={rt.id} value={rt.id}>
                      {rt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">Linked Record Reference (optional)</label>
                <select
                  disabled={!obsPatientId || !obsLinkedType}
                  value={obsLinkedId}
                  onChange={(e) => setObsLinkedId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 disabled:opacity-50"
                >
                  <option value="">
                    {obsPatientId && obsLinkedType
                      ? `Select matching record (${linkedRecordOptions.length})...`
                      : 'Select patient & record type first'}
                  </option>
                  {linkedRecordOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Assign Reviewing Doctor (optional)</label>
                <select
                  value={obsDoctorUid}
                  onChange={(e) => setObsDoctorUid(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="">Queue for Attending Doctor</option>
                  {staff
                    .filter(
                      (s) =>
                        s.role === 'Doctor' &&
                        s.employmentStatus === 'Active' &&
                        s.status !== 'Inactive' &&
                        canAccessBranch(s, obsBranchId)
                    )
                    .map((doc) => (
                      <option key={doc.uid || doc.id} value={doc.uid || doc.id}>
                        Dr. {doc.name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">Target Review Date (optional)</label>
                <input
                  type="date"
                  value={obsDueDate}
                  onChange={(e) => setObsDueDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Observation Description *</label>
              <textarea
                required
                minLength={5}
                rows={3}
                value={obsDescription}
                onChange={(e) => setObsDescription(e.target.value)}
                placeholder="Describe objective concern observed. Do not record unverified diagnoses."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsReportOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={obsBusy}
                className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {obsBusy ? 'Saving...' : 'Submit Safety Observation'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 2: Doctor Risk Assessment (Strictly Doctor-Only) */}
      {assessTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleDoctorAssessSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl p-6 space-y-4 text-xs shadow-2xl my-8"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Doctor Clinical Risk Assessment — {assessTarget.safetyReference}
                </h2>
                <p className="text-[11px] text-slate-500">
                  Patient: {assessTarget.patientName} ({assessTarget.patientCode}) · Select clinician-determined risk category.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssessTarget(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Doctor Risk Category *</label>
                <select
                  required
                  value={assessRisk}
                  onChange={(e) => setAssessRisk(e.target.value as DoctorRiskCategory)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {DOCTOR_RISK_CATEGORIES.map((rc) => (
                    <option key={rc} value={rc}>
                      {rc}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">Workflow Status *</label>
                <select
                  required
                  value={assessNextStatus}
                  onChange={(e) =>
                    setAssessNextStatus(
                      e.target.value as
                        | 'Under Clinical Review'
                        | 'Action Required'
                        | 'Monitoring'
                        | 'Resolved'
                    )
                  }
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="Under Clinical Review">Under Clinical Review</option>
                  <option value="Action Required">Action Required</option>
                  <option value="Monitoring">Monitoring</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Clinical Assessment *</label>
              <textarea
                required
                minLength={5}
                rows={3}
                value={assessSummary}
                onChange={(e) => setAssessSummary(e.target.value)}
                placeholder="Document physician evaluation of the reported concern..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Assessment Rationale *</label>
              <input
                type="text"
                required
                minLength={5}
                value={assessReason}
                onChange={(e) => setAssessReason(e.target.value)}
                placeholder="Reason supporting selected risk category..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Required Review Action *</label>
              <input
                type="text"
                required
                minLength={3}
                value={assessAction}
                onChange={(e) => setAssessAction(e.target.value)}
                placeholder="e.g. Repeat lab verification, medication reconciliation at consultation"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Review Date *</label>
                <input
                  type="date"
                  required
                  value={assessDate}
                  onChange={(e) => setAssessDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Next Planned Review Date (optional)</label>
                <input
                  type="date"
                  value={assessNextDate}
                  onChange={(e) => setAssessNextDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">
                Clinic-Approved Urgent Clinician Guidance Notice (optional)
              </label>
              <input
                type="text"
                value={assessGuidanceNote}
                onChange={(e) => setAssessGuidanceNote(e.target.value)}
                placeholder="Optional clinic-approved clinician escalation note (internal chart)"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAssessTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={assessBusy}
                className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {assessBusy ? 'Saving...' : 'Confirm Doctor Assessment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 3: Assign / Escalate */}
      {escalateTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleEscalateOrAssignSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {escalateTarget.mode === 'assign'
                  ? `Assign Doctor — ${escalateTarget.obs.safetyReference}`
                  : `Escalate Safety Review — ${escalateTarget.obs.safetyReference}`}
              </h2>
              <button
                type="button"
                onClick={() => setEscalateTarget(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block font-semibold mb-1">Active Branch Doctor *</label>
              <select
                required
                value={escDoctorUid}
                onChange={(e) => setEscDoctorUid(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="">Select active doctor...</option>
                {staff
                  .filter(
                    (s) =>
                      s.role === 'Doctor' &&
                      s.employmentStatus === 'Active' &&
                      s.status !== 'Inactive' &&
                      canAccessBranch(s, escalateTarget.obs.branchId)
                  )
                  .map((doc) => (
                    <option key={doc.uid || doc.id} value={doc.uid || doc.id}>
                      Dr. {doc.name}
                    </option>
                  ))}
              </select>
            </div>

            {escalateTarget.mode === 'assign' && (
              <div>
                <label className="block font-semibold mb-1">Due Review Date</label>
                <input
                  type="date"
                  value={escDueDate}
                  onChange={(e) => setEscDueDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
            )}

            <div>
              <label className="block font-semibold mb-1">
                {escalateTarget.mode === 'escalate' ? 'Escalation Reason *' : 'Assignment Note (optional)'}
              </label>
              <textarea
                required={escalateTarget.mode === 'escalate'}
                minLength={escalateTarget.mode === 'escalate' ? 5 : undefined}
                rows={3}
                value={escReason}
                onChange={(e) => setEscReason(e.target.value)}
                placeholder={
                  escalateTarget.mode === 'escalate'
                    ? 'Reason for clinician escalation...'
                    : 'Optional scheduling or review context...'
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEscalateTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={escBusy}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {escBusy
                  ? 'Saving...'
                  : escalateTarget.mode === 'assign'
                    ? 'Assign Review'
                    : 'Trigger Escalation'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 4: Acknowledge / Resolve / Reopen / Release Patient Guidance */}
      {lifecycleModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleLifecycleSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {lifecycleModal.mode === 'resolve'
                  ? `Resolve Safety Case — ${lifecycleModal.obs.safetyReference}`
                  : lifecycleModal.mode === 'reopen'
                    ? `Reopen Safety Case — ${lifecycleModal.obs.safetyReference}`
                    : lifecycleModal.mode === 'acknowledge'
                      ? `Acknowledge Safety Alert — ${lifecycleModal.obs.safetyReference}`
                      : `Release Patient-Facing Guidance — ${lifecycleModal.obs.safetyReference}`}
              </h2>
              <button
                type="button"
                onClick={() => setLifecycleModal(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {lifecycleModal.mode === 'release_patient' && (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300">
                Only the clinic-approved instructions entered below will be visible to the verified owning patient in their Patient Portal. Internal staff observations, reporter UIDs, and risk assessment rationale remain strictly confidential.
              </div>
            )}

            <div>
              <label className="block font-semibold mb-1">
                {lifecycleModal.mode === 'resolve'
                  ? 'Resolution Summary *'
                  : lifecycleModal.mode === 'reopen'
                    ? 'Mandatory Reopen Reason *'
                    : lifecycleModal.mode === 'acknowledge'
                      ? 'Acknowledgement Note'
                      : 'Patient-Facing Safety Instructions *'}
              </label>
              <textarea
                required
                minLength={5}
                rows={4}
                value={lifecycleText}
                onChange={(e) => setLifecycleText(e.target.value)}
                placeholder={
                  lifecycleModal.mode === 'release_patient'
                    ? 'Clear, clinic-approved follow-up instructions written for the patient...'
                    : 'Enter detailed documentation...'
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            {(lifecycleModal.mode === 'resolve' || lifecycleModal.mode === 'acknowledge') && (
              <div>
                <label className="block font-semibold mb-1">Clinical Action Taken (optional)</label>
                <input
                  type="text"
                  value={lifecycleSecondaryText}
                  onChange={(e) => setLifecycleSecondaryText(e.target.value)}
                  placeholder="Summary of clinical action completed"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            )}

            {lifecycleModal.mode === 'reopen' && (
              <div>
                <label className="block font-semibold mb-1">Updated Review Due Date (optional)</label>
                <input
                  type="date"
                  value={lifecycleDate}
                  onChange={(e) => setLifecycleDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setLifecycleModal(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={lifecycleBusy}
                className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {lifecycleBusy ? 'Saving...' : 'Confirm & Save'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
