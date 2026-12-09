import React, { useMemo, useState } from 'react';
import {
  HeartPulse,
  Plus,
  Search,
  CheckCircle2,
  XCircle,
  Edit3,
  History,
  Activity,
  Calendar,
  ClipboardList,
  Lock,
  Stethoscope,
  AlertCircle,
  X,
  FileText,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import {
  ChronicConditionCategory,
  ChronicConditionRecord,
  ChronicConditionStatus,
  ChronicReviewRecord,
  ChronicReviewStatus,
  DoctorMonitoringPlanRecord,
  MonitoringMeasurementType,
} from '../types/clinic';
import {
  CHRONIC_CONDITION_CATEGORIES,
  CHRONIC_CONDITION_STATUSES,
  MEASUREMENT_METADATA,
  aggregateLongitudinalPatientObservations,
  buildChronicTrendSeries,
  canStaffAccessChronicBranch,
  isChronicCareDoctor,
} from '../lib/chronicDisease';
import { formatClinicDate, formatClinicDateTime } from '../lib/clinicFormatting';
import { ChronicTrendChart } from '../components/patients/ChronicTrendChart';

type PageTab = 'registry' | 'trends' | 'plans' | 'reviews';

const SELECTABLE_METRICS: MonitoringMeasurementType[] = [
  'blood_pressure_systolic',
  'blood_glucose',
  'lab_hba1c',
  'weight',
  'bmi',
  'lab_tsh',
  'lab_glucose',
  'pulse',
  'spo2',
  'temperature',
  'peak_flow',
];

function statusTagClass(status: ChronicConditionStatus): string {
  switch (status) {
    case 'Confirmed':
    case 'Active Monitoring':
      return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800';
    case 'Controlled':
      return 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800';
    case 'Pending Doctor Confirmation':
      return 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800';
    case 'Inactive / Closed':
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700';
  }
}

function reviewStatusClass(status: ChronicReviewStatus): string {
  switch (status) {
    case 'Completed':
      return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800';
    case 'Scheduled':
    case 'Rescheduled':
      return 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800';
    case 'Missed':
      return 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800';
    case 'Cancelled':
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700';
  }
}

export const ChronicDiseasePage: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    patients,
    consultations,
    diagnosticResults,
    carePlans,
    doctors,
    branches,
    activeBranchId,
    clinicSettings,
    chronicConditions,
    monitoringPlans,
    chronicReviews,
    patientSelfMeasurements,
    canPerform,
    getClinicToday,
    createChronicCondition,
    confirmChronicCondition,
    updateChronicCondition,
    closeChronicCondition,
    createMonitoringPlan,
    amendMonitoringPlan,
    scheduleChronicReview,
    transitionChronicReview,
    reviewPatientSelfMeasurement,
  } = useData();

  const actor = currentUser
    ? {
        uid: currentUser.uid || currentUser.id,
        name: currentUser.name,
        role: currentUser.role,
        status: currentUser.status,
        branchId: currentUser.branchId,
        branchIds: currentUser.branchIds,
      }
    : null;

  const isDoctor = isChronicCareDoctor(actor);
  const canCreateEntry = canPerform('chronicDisease', 'create');

  const [activeTab, setActiveTab] = useState<PageTab>('registry');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    () => chronicConditions[0]?.patientId || patients[0]?.id || ''
  );
  const [selectedMetric, setSelectedMetric] =
    useState<MonitoringMeasurementType>('blood_pressure_systolic');
  const [includePatientReported, setIncludePatientReported] = useState(true);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Register Condition Modal
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [regPatientId, setRegPatientId] = useState(() => patients[0]?.id || '');
  const [regName, setRegName] = useState('');
  const [regCategory, setRegCategory] = useState<ChronicConditionCategory>('Diabetes');
  const [regDiagRef, setRegDiagRef] = useState('');
  const [regConsultationId, setRegConsultationId] = useState('');
  const [regDate, setRegDate] = useState(() => getClinicToday());
  const [regReviewDate, setRegReviewDate] = useState('');
  const [regNotes, setRegNotes] = useState('');
  const [regConfirmNow, setRegConfirmNow] = useState(true);
  const [regReleasePortal, setRegReleasePortal] = useState(true);

  // Condition Update / Confirm / History Modals
  const [editTarget, setEditTarget] = useState<ChronicConditionRecord | null>(null);
  const [editStatus, setEditStatus] = useState<ChronicConditionStatus>('Active Monitoring');
  const [editDiagRef, setEditDiagRef] = useState('');
  const [editReviewDate, setEditReviewDate] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editReleasePortal, setEditReleasePortal] = useState(true);
  const [editReason, setEditReason] = useState('');
  const [historyTarget, setHistoryTarget] = useState<ChronicConditionRecord | null>(null);

  // Close Condition Modal
  const [closeTarget, setCloseTarget] = useState<ChronicConditionRecord | null>(null);
  const [closeReason, setCloseReason] = useState('');
  const [closeNotes, setCloseNotes] = useState('');

  // Monitoring Plan Create / Amend Modal
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [amendPlanTarget, setAmendPlanTarget] = useState<DoctorMonitoringPlanRecord | null>(null);
  const [planConditionId, setPlanConditionId] = useState('');
  const [planObjectives, setPlanObjectives] = useState('');
  const [planMeasurements, setPlanMeasurements] = useState<MonitoringMeasurementType[]>([
    'blood_pressure_systolic',
    'weight',
  ]);
  const [planFrequency, setPlanFrequency] = useState('Every 4 weeks');
  const [planFollowUpDate, setPlanFollowUpDate] = useState('');
  const [planInstructions, setPlanInstructions] = useState('');
  const [planCarePlanId, setPlanCarePlanId] = useState('');
  const [planReleasePortal, setPlanReleasePortal] = useState(true);
  const [planAmendReason, setPlanAmendReason] = useState('');

  // Schedule Review Modal
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [revConditionId, setRevConditionId] = useState('');
  const [revDoctorName, setRevDoctorName] = useState(
    () => (isDoctor && currentUser?.name) || doctors[0]?.name || ''
  );
  const [revDate, setRevDate] = useState(() => getClinicToday());
  const [revTime, setRevTime] = useState('10:30 AM');
  const [revBookApt, setRevBookApt] = useState(false);
  const [revNotes, setRevNotes] = useState('');

  // Complete / Reschedule Review Modal
  const [completeReviewTarget, setCompleteReviewTarget] = useState<ChronicReviewRecord | null>(
    null
  );
  const [revFindings, setRevFindings] = useState('');
  const [revProgress, setRevProgress] = useState('');
  const [revPlanChange, setRevPlanChange] = useState('');
  const [revNextDate, setRevNextDate] = useState('');

  const [rescheduleTarget, setRescheduleTarget] = useState<ChronicReviewRecord | null>(null);
  const [reschedDate, setReschedDate] = useState(() => getClinicToday());
  const [reschedTime, setReschedTime] = useState('11:00 AM');
  const [reschedNotes, setReschedNotes] = useState('');

  // Doctor note on unverified patient self-measurement
  const [reviewMeasTargetId, setReviewMeasTargetId] = useState<string | null>(null);
  const [reviewMeasNote, setReviewMeasNote] = useState('');

  // Branch-filtered visibility
  const visibleConditions = useMemo(
    () =>
      chronicConditions.filter((c) => canStaffAccessChronicBranch(actor, c.branchId)),
    [chronicConditions, currentUser?.role, currentUser?.branchId, currentUser?.branchIds]
  );

  const visiblePlans = useMemo(
    () => monitoringPlans.filter((p) => canStaffAccessChronicBranch(actor, p.branchId)),
    [monitoringPlans, currentUser?.role, currentUser?.branchId, currentUser?.branchIds]
  );

  const visibleReviews = useMemo(
    () => chronicReviews.filter((r) => canStaffAccessChronicBranch(actor, r.branchId)),
    [chronicReviews, currentUser?.role, currentUser?.branchId, currentUser?.branchIds]
  );

  const visibleSelfMeasurements = useMemo(
    () =>
      patientSelfMeasurements.filter((m) =>
        canStaffAccessChronicBranch(actor, m.branchId)
      ),
    [patientSelfMeasurements, currentUser?.role, currentUser?.branchId, currentUser?.branchIds]
  );

  const filteredConditions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return visibleConditions.filter((c) => {
      if (filterCategory !== 'ALL' && c.category !== filterCategory) return false;
      if (filterStatus !== 'ALL' && c.status !== filterStatus) return false;
      if (!q) return true;
      return (
        c.patientName.toLowerCase().includes(q) ||
        c.patientCode.toLowerCase().includes(q) ||
        c.conditionName.toLowerCase().includes(q) ||
        c.conditionReference.toLowerCase().includes(q)
      );
    });
  }, [visibleConditions, searchTerm, filterCategory, filterStatus]);

  const activePatient =
    patients.find((p) => p.id === selectedPatientId || p.patientId === selectedPatientId) ||
    patients[0] ||
    null;

  const longitudinalObservations = useMemo(() => {
    if (!activePatient) return [];
    return aggregateLongitudinalPatientObservations({
      patientId: activePatient.id,
      patientCode: activePatient.patientId,
      consultations,
      diagnosticResults,
      selfMeasurements: patientSelfMeasurements,
      actor,
      activeBranchId,
      portalMode: false,
    });
  }, [
    activePatient?.id,
    activePatient?.patientId,
    consultations,
    diagnosticResults,
    patientSelfMeasurements,
    currentUser?.role,
    currentUser?.branchId,
    activeBranchId,
  ]);

  const trendDateAxis = useMemo(() => {
    const allDates = longitudinalObservations.map((o) => o.recordedDate);
    return Array.from(new Set(allDates)).sort();
  }, [longitudinalObservations]);

  const activeTrendSeries = useMemo(
    () =>
      buildChronicTrendSeries({
        observations: longitudinalObservations,
        measurementType: selectedMetric,
        dateAxis: trendDateAxis,
        includePatientReported,
      }),
    [longitudinalObservations, selectedMetric, trendDateAxis, includePatientReported]
  );

  const metricsSummary = useMemo(() => {
    const confirmedActive = visibleConditions.filter(
      (c) =>
        c.status === 'Confirmed' ||
        c.status === 'Active Monitoring' ||
        c.status === 'Controlled'
    ).length;
    const pendingConfirm = visibleConditions.filter(
      (c) => c.status === 'Pending Doctor Confirmation'
    ).length;
    const pendingReviews = visibleReviews.filter(
      (r) => r.status === 'Scheduled' || r.status === 'Rescheduled' || r.status === 'Missed'
    ).length;
    const unverifiedHomeLogs = visibleSelfMeasurements.filter(
      (m) => m.reviewStatus === 'Unverified Patient Report'
    ).length;
    return { confirmedActive, pendingConfirm, pendingReviews, unverifiedHomeLogs };
  }, [visibleConditions, visibleReviews, visibleSelfMeasurements]);

  if (!canPerform('chronicDisease', 'view')) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
        <Lock className="w-8 h-8 text-slate-400 mx-auto" />
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Restricted Clinical Module
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Your role does not permit viewing chronic condition records or longitudinal clinical observations.
        </p>
      </div>
    );
  }

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const created = await createChronicCondition({
        patientId: regPatientId,
        conditionName: regName,
        category: regCategory,
        diagnosisReference: regDiagRef || undefined,
        consultationId: regConsultationId || undefined,
        dateRecorded: regDate,
        reviewDate: regReviewDate || undefined,
        clinicalNotes: regNotes || undefined,
        confirmImmediately: isDoctor ? regConfirmNow : false,
        releaseToPatientPortal: isDoctor && regConfirmNow ? regReleasePortal : false,
      });
      setSelectedPatientId(created.patientId);
      setShowRegisterModal(false);
      setRegName('');
      setRegDiagRef('');
      setRegNotes('');
      setNotice({
        type: 'ok',
        text: `Registered ${created.conditionReference} (${created.status}) for ${created.patientName}.`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to register chronic condition.' });
    } finally {
      setBusy(false);
    }
  };

  const handlePlanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      if (amendPlanTarget) {
        const updated = await amendMonitoringPlan({
          planId: amendPlanTarget.id,
          objectives: planObjectives,
          selectedMeasurements: planMeasurements,
          reviewFrequency: planFrequency,
          plannedFollowUpDate: planFollowUpDate || undefined,
          doctorInstructions: planInstructions,
          linkedCarePlanId: planCarePlanId || undefined,
          releaseToPatientPortal: planReleasePortal,
          reason: planAmendReason,
        });
        setNotice({
          type: 'ok',
          text: `Amended ${updated.planReference} to v${updated.versionNumber}.`,
        });
      } else {
        const created = await createMonitoringPlan({
          conditionId: planConditionId,
          objectives: planObjectives,
          selectedMeasurements: planMeasurements,
          reviewFrequency: planFrequency,
          plannedFollowUpDate: planFollowUpDate || undefined,
          doctorInstructions: planInstructions,
          linkedCarePlanId: planCarePlanId || undefined,
          releaseToPatientPortal: planReleasePortal,
        });
        setNotice({
          type: 'ok',
          text: `Doctor-approved monitoring plan ${created.planReference} created.`,
        });
      }
      setShowPlanModal(false);
      setAmendPlanTarget(null);
      setPlanAmendReason('');
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to save monitoring plan.' });
    } finally {
      setBusy(false);
    }
  };

  const handleScheduleReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const matchingPlan = visiblePlans.find((p) => p.conditionId === revConditionId);
      const docObj = doctors.find((d) => d.name === revDoctorName);
      const created = await scheduleChronicReview({
        conditionId: revConditionId,
        monitoringPlanId: matchingPlan?.id,
        doctorName: revDoctorName,
        doctorUid: docObj?.staffId || docObj?.id,
        scheduledDate: revDate,
        scheduledTime: revTime || undefined,
        bookLinkedAppointment: revBookApt,
        department: docObj?.department,
        releaseToPatientPortal: true,
        notes: revNotes || undefined,
      });
      setShowReviewModal(false);
      setRevNotes('');
      setNotice({
        type: 'ok',
        text: `Scheduled review ${created.reviewReference} on ${created.scheduledDate}.`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to schedule chronic review.' });
    } finally {
      setBusy(false);
    }
  };

  const formatDate = (val?: string) => (val ? formatClinicDate(val, clinicSettings) : '—');
  const formatDateTime = (val?: string) =>
    val ? formatClinicDateTime(val, clinicSettings) : '—';

  const patientConsultationsForReg = consultations.filter(
    (c) => c.patientId === regPatientId
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <HeartPulse className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
            <span>Chronic Disease Registry &amp; Longitudinal Monitoring</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Doctor-confirmed chronic conditions, integrated clinic &amp; lab longitudinal trajectories, monitoring plans, and periodic review schedules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isDoctor && (
            <button
              type="button"
              onClick={() => {
                const confirmedCond = visibleConditions.find(
                  (c) =>
                    c.status !== 'Pending Doctor Confirmation' &&
                    c.status !== 'Inactive / Closed'
                );
                setAmendPlanTarget(null);
                setPlanConditionId(confirmedCond?.id || '');
                setPlanObjectives('');
                setPlanInstructions('');
                setPlanMeasurements(['blood_pressure_systolic', 'weight']);
                setPlanFrequency('Every 4 weeks');
                setPlanFollowUpDate('');
                setPlanCarePlanId('');
                setPlanReleasePortal(true);
                setShowPlanModal(true);
              }}
              className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ClipboardList className="w-3.5 h-3.5 text-teal-600" />
              <span>New Monitoring Plan</span>
            </button>
          )}
          {canCreateEntry && (
            <button
              type="button"
              onClick={() => setShowRegisterModal(true)}
              className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Register Condition</span>
            </button>
          )}
        </div>
      </div>

      {/* Role Policy Notice */}
      {!isDoctor && (
        <div className="px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
          <Stethoscope className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            <strong>Physician Governance Active:</strong> Only authorized Doctors may confirm chronic conditions, modify diagnoses, author monitoring plans, or finalize review findings. Staff entries remain &ldquo;Pending Doctor Confirmation&rdquo; until reviewed by a physician.
          </span>
        </div>
      )}

      {notice && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4 Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Active Monitored Conditions
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {metricsSummary.confirmedActive}
          </div>
          <div className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5">
            Doctor confirmed registry
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Pending Doctor Confirmation
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {metricsSummary.pendingConfirm}
          </div>
          <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5">
            Awaiting physician sign-off
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Open Review Schedules
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {metricsSummary.pendingReviews}
          </div>
          <div className="text-[11px] text-sky-600 dark:text-sky-400 mt-0.5">
            Scheduled, Rescheduled, or Missed
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Unverified Home Logs
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {metricsSummary.unverifiedHomeLogs}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Patient-reported values awaiting note
          </div>
        </div>
      </div>

      {/* Tab Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1.5 flex flex-wrap gap-1">
        {[
          { id: 'registry' as const, label: `Condition Registry (${visibleConditions.length})`, icon: HeartPulse },
          { id: 'trends' as const, label: 'Longitudinal Monitoring & Trends', icon: Activity },
          { id: 'plans' as const, label: `Monitoring Plans (${visiblePlans.length})`, icon: ClipboardList },
          { id: 'reviews' as const, label: `Reviews & Follow-ups (${visibleReviews.length})`, icon: Calendar },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-teal-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: CHRONIC CONDITION REGISTRY */}
      {activeTab === 'registry' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by patient name, ID, condition, or CHR reference..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="ALL">All Categories</option>
              {CHRONIC_CONDITION_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="ALL">All Statuses</option>
              {CHRONIC_CONDITION_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          {filteredConditions.length === 0 ? (
            <div className="py-12 text-center text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              No chronic condition records match the active filters.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredConditions.map((rec) => (
                <div
                  key={rec.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2.5"
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                          {rec.conditionReference}
                        </span>
                        <span className="font-bold text-sm text-slate-900 dark:text-white">
                          {rec.conditionName}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-medium">
                          {rec.category}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${statusTagClass(rec.status)}`}>
                          {rec.status}
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-semibold">{rec.patientName}</span>
                        <span className="font-mono text-slate-400">({rec.patientCode})</span>
                        <span>·</span>
                        <span>Recorded: {formatDate(rec.dateRecorded)}</span>
                        <span>·</span>
                        <span>
                          Branch:{' '}
                          {branches.find((b) => b.id === rec.branchId)?.code || 'MAIN'}
                        </span>
                        {rec.diagnosisReference && (
                          <>
                            <span>·</span>
                            <span className="font-mono text-[10px] text-slate-500">
                              Dx Ref: {rec.diagnosisReference}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPatientId(rec.patientId);
                          setActiveTab('trends');
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 text-[11px] font-semibold cursor-pointer flex items-center gap-1 whitespace-nowrap"
                      >
                        <Activity className="w-3 h-3 text-teal-600" />
                        <span>View Trends</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setHistoryTarget(rec)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 text-[11px] font-semibold cursor-pointer flex items-center gap-1 whitespace-nowrap"
                      >
                        <History className="w-3 h-3" />
                        <span>History ({rec.history?.length || 0})</span>
                      </button>

                      {isDoctor && rec.status === 'Pending Doctor Confirmation' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            setNotice(null);
                            try {
                              await confirmChronicCondition({
                                conditionId: rec.id,
                                nextStatus: 'Active Monitoring',
                                releaseToPatientPortal: true,
                                reason: 'Doctor confirmed diagnosis and activated longitudinal monitoring.',
                              });
                              setNotice({
                                type: 'ok',
                                text: `Confirmed ${rec.conditionReference} (${rec.conditionName}).`,
                              });
                            } catch (err: any) {
                              setNotice({ type: 'err', text: err?.message || 'Unable to confirm.' });
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer flex items-center gap-1 whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Doctor Confirm</span>
                        </button>
                      )}

                      {isDoctor && rec.status !== 'Inactive / Closed' && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditTarget(rec);
                              setEditStatus(
                                rec.status === 'Pending Doctor Confirmation'
                                  ? 'Active Monitoring'
                                  : rec.status
                              );
                              setEditDiagRef(rec.diagnosisReference || '');
                              setEditReviewDate(rec.reviewDate || '');
                              setEditNotes(rec.clinicalNotes || '');
                              setEditReleasePortal(rec.releaseToPatientPortal);
                              setEditReason('');
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 text-[11px] font-semibold cursor-pointer flex items-center gap-1 whitespace-nowrap"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Modify</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCloseTarget(rec);
                              setCloseReason('');
                              setCloseNotes('');
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 bg-white dark:bg-slate-900 hover:bg-rose-50 text-[11px] font-semibold cursor-pointer flex items-center gap-1 whitespace-nowrap"
                          >
                            <XCircle className="w-3 h-3" />
                            <span>Close</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {rec.clinicalNotes && (
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        Internal Clinical Notes:{' '}
                      </span>
                      {rec.clinicalNotes}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span>
                      {rec.verifiedByDoctorName
                        ? `Confirmed by ${rec.verifiedByDoctorName}`
                        : `Submitted by ${rec.recordedByName} (${rec.recordedByRole}) — Unconfirmed`}
                    </span>
                    <div className="flex items-center gap-3">
                      {rec.reviewDate && (
                        <span className="font-mono">
                          Next Review: {formatDate(rec.reviewDate)}
                        </span>
                      )}
                      <span>
                        Portal Visibility:{' '}
                        {rec.releaseToPatientPortal ? 'Released to Patient' : 'Staff Only'}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: LONGITUDINAL MONITORING & TRENDS */}
      {activeTab === 'trends' && (
        <div className="space-y-4 text-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                  Patient
                </label>
                <select
                  value={activePatient?.id || ''}
                  onChange={(e) => setSelectedPatientId(e.target.value)}
                  className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-medium"
                >
                  {patients
                    .filter((p) => p.status !== 'Archived')
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.patientId} · {p.name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                  Measurement Series
                </label>
                <select
                  value={selectedMetric}
                  onChange={(e) =>
                    setSelectedMetric(e.target.value as MonitoringMeasurementType)
                  }
                  className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-medium"
                >
                  {SELECTABLE_METRICS.map((m) => (
                    <option key={m} value={m}>
                      {MEASUREMENT_METADATA[m].label} ({MEASUREMENT_METADATA[m].unit})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includePatientReported}
                onChange={(e) => setIncludePatientReported(e.target.checked)}
              />
              <span>Include unverified Patient-Reported home readings</span>
            </label>
          </div>

          <ChronicTrendChart
            series={activeTrendSeries}
            primaryColor={MEASUREMENT_METADATA[selectedMetric].chartColor}
            secondaryColor={MEASUREMENT_METADATA[selectedMetric].secondaryColor}
          />

          {/* Integrated Observations Table (Consultations + Verified Labs + Patient Self-Reports) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Integrated Longitudinal Observations ({longitudinalObservations.length})
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Aggregated directly from existing Consultations, Verified Lab Reports, and Patient Home Logs with explicit provenance.
                </p>
              </div>
            </div>

            {longitudinalObservations.length === 0 ? (
              <div className="py-8 text-center text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                No longitudinal vitals, verified lab results, or patient logs found for this patient in your branch scope.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 uppercase">
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Parameter</th>
                      <th className="py-2 pr-3">Reading</th>
                      <th className="py-2 pr-3">Provenance</th>
                      <th className="py-2 pr-3">Source</th>
                      {isDoctor && <th className="py-2 text-right">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {[...longitudinalObservations].reverse().map((obs) => {
                      const rawMsr =
                        obs.sourceCollection === 'patientSelfMeasurements'
                          ? patientSelfMeasurements.find((m) => m.id === obs.sourceRecordId)
                          : undefined;
                      return (
                        <tr key={obs.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                          <td className="py-2.5 pr-3 font-mono tabular-nums whitespace-nowrap">
                            {formatDate(obs.recordedDate)}
                          </td>
                          <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white">
                            {obs.label}
                          </td>
                          <td className="py-2.5 pr-3 font-mono font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                            {obs.secondaryValue !== undefined
                              ? `${obs.value}/${obs.secondaryValue} ${obs.unit}`
                              : `${obs.value} ${obs.unit}`}
                          </td>
                          <td className="py-2.5 pr-3 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                obs.provenance === 'Doctor Verified'
                                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                  : obs.provenance === 'Laboratory Generated'
                                  ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
                                  : obs.provenance === 'Staff Recorded'
                                  ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800'
                                  : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                              }`}
                            >
                              {obs.provenance}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-[11px] text-slate-600 dark:text-slate-300">
                            <div>{obs.sourceSummary}</div>
                            {rawMsr?.doctorNote && (
                              <div className="text-[10px] text-teal-700 dark:text-teal-300 mt-0.5">
                                Doctor Note: {rawMsr.doctorNote}
                              </div>
                            )}
                          </td>
                          {isDoctor && (
                            <td className="py-2.5 text-right whitespace-nowrap">
                              {rawMsr && rawMsr.reviewStatus === 'Unverified Patient Report' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReviewMeasTargetId(rawMsr.id);
                                    setReviewMeasNote('');
                                  }}
                                  className="px-2 py-1 rounded border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 hover:bg-teal-50 text-[10px] font-semibold cursor-pointer"
                                >
                                  Add Review Note
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {reviewMeasTargetId && isDoctor && (
              <div className="p-3 rounded-lg bg-teal-50/40 dark:bg-teal-950/20 border border-teal-200 dark:border-teal-800 flex flex-col sm:flex-row gap-2 items-end">
                <div className="flex-1 w-full">
                  <label className="block font-semibold text-[11px] mb-1">
                    Doctor Review Note (Preserves &ldquo;Patient Reported&rdquo; Provenance)
                  </label>
                  <input
                    type="text"
                    value={reviewMeasNote}
                    onChange={(e) => setReviewMeasNote(e.target.value)}
                    placeholder="e.g., Noted morning home reading; discuss cuff sizing at next visit"
                    className="w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setReviewMeasTargetId(null)}
                    className="px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busy || !reviewMeasNote.trim()}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await reviewPatientSelfMeasurement({
                          measurementId: reviewMeasTargetId,
                          doctorNote: reviewMeasNote,
                        });
                        setReviewMeasTargetId(null);
                        setReviewMeasNote('');
                        setNotice({
                          type: 'ok',
                          text: 'Doctor review note added (Patient Reported provenance preserved).',
                        });
                      } catch (err: any) {
                        setNotice({ type: 'err', text: err?.message || 'Unable to save note.' });
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Save Note
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: DOCTOR-DEFINED MONITORING PLANS */}
      {activeTab === 'plans' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Doctor-Defined Monitoring Plans ({visiblePlans.length})
              </h2>
              <p className="text-[11px] text-slate-500">
                Physician-authored monitoring objectives, frequency, and instructions — no hardcoded treatment rules or automated medication changes.
              </p>
            </div>
          </div>

          {visiblePlans.length === 0 ? (
            <div className="py-10 text-center text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              No monitoring plans documented yet.
            </div>
          ) : (
            <div className="space-y-3">
              {visiblePlans.map((plan) => (
                <div
                  key={plan.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/30 space-y-2.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                          {plan.planReference}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {plan.conditionName}
                        </span>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700">
                          v{plan.versionNumber} · {plan.status}
                        </span>
                        {plan.linkedCarePlanNumber && (
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                            Care Plan: {plan.linkedCarePlanNumber}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {plan.patientName} ({plan.patientCode}) · Dr. {plan.doctorName} · Frequency: {plan.reviewFrequency}
                        {plan.plannedFollowUpDate
                          ? ` · Target Review: ${formatDate(plan.plannedFollowUpDate)}`
                          : ''}
                      </div>
                    </div>

                    {isDoctor && plan.status !== 'Closed' && (
                      <button
                        type="button"
                        onClick={() => {
                          setAmendPlanTarget(plan);
                          setPlanConditionId(plan.conditionId);
                          setPlanObjectives(plan.objectives);
                          setPlanMeasurements([...plan.selectedMeasurements]);
                          setPlanFrequency(plan.reviewFrequency);
                          setPlanFollowUpDate(plan.plannedFollowUpDate || '');
                          setPlanInstructions(plan.doctorInstructions);
                          setPlanCarePlanId(plan.linkedCarePlanId || '');
                          setPlanReleasePortal(plan.releaseToPatientPortal);
                          setPlanAmendReason('');
                          setShowPlanModal(true);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 text-[11px] font-semibold cursor-pointer flex items-center gap-1 self-start whitespace-nowrap"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Amend Plan</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Monitoring Objectives
                      </div>
                      <p className="text-slate-700 dark:text-slate-300">{plan.objectives}</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Doctor Instructions
                      </div>
                      <p className="text-slate-700 dark:text-slate-300">{plan.doctorInstructions}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className="text-slate-500 font-semibold">Tracked Parameters:</span>
                    {plan.selectedMeasurements.map((m) => (
                      <span
                        key={m}
                        className="px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800 font-medium"
                      >
                        {MEASUREMENT_METADATA[m]?.label || m}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SCHEDULED & MISSED CHRONIC CARE REVIEWS */}
      {activeTab === 'reviews' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Chronic Follow-up &amp; Review Schedules ({visibleReviews.length})
              </h2>
              <p className="text-[11px] text-slate-500">
                Duplicate-safe review tracking linked with clinic appointments and Doctor clinical findings.
              </p>
            </div>
            {['Doctor', 'Receptionist', 'Admin'].includes(currentUser?.role || '') && (
              <button
                type="button"
                onClick={() => {
                  const firstConf = visibleConditions.find(
                    (c) =>
                      c.status !== 'Pending Doctor Confirmation' &&
                      c.status !== 'Inactive / Closed'
                  );
                  setRevConditionId(firstConf?.id || '');
                  setShowReviewModal(true);
                }}
                className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Schedule Review</span>
              </button>
            )}
          </div>

          {visibleReviews.length === 0 ? (
            <div className="py-10 text-center text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              No chronic care reviews scheduled yet.
            </div>
          ) : (
            <div className="space-y-3">
              {visibleReviews.map((rev) => (
                <div
                  key={rev.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                          {rev.reviewReference}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {rev.patientName} ({rev.patientCode})
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${reviewStatusClass(rev.status)}`}>
                          {rev.status}
                        </span>
                        {rev.appointmentId && (
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                            Linked Appointment
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        {rev.conditionName} · Scheduled: {formatDate(rev.scheduledDate)}
                        {rev.scheduledTime ? ` at ${rev.scheduledTime}` : ''} · {rev.doctorName}
                      </div>
                    </div>

                    {(rev.status === 'Scheduled' ||
                      rev.status === 'Rescheduled' ||
                      rev.status === 'Missed') && (
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {isDoctor && (
                          <button
                            type="button"
                            onClick={() => {
                              setCompleteReviewTarget(rev);
                              setRevFindings('');
                              setRevProgress('');
                              setRevPlanChange('');
                              setRevNextDate('');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Record Findings
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setRescheduleTarget(rev);
                            setReschedDate(rev.scheduledDate);
                            setReschedTime(rev.scheduledTime || '11:00 AM');
                            setReschedNotes('');
                          }}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Reschedule
                        </button>
                        {rev.status !== 'Missed' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                await transitionChronicReview({
                                  reviewId: rev.id,
                                  nextStatus: 'Missed',
                                  notes: 'Patient did not attend scheduled chronic review.',
                                });
                                setNotice({
                                  type: 'ok',
                                  text: `${rev.reviewReference} marked Missed.`,
                                });
                              } catch (err: any) {
                                setNotice({ type: 'err', text: err?.message || 'Failed update.' });
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 bg-white dark:bg-slate-900 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Mark Missed
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {rev.reviewFindings && (
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] space-y-1">
                      <div>
                        <span className="font-semibold">Doctor Review Findings: </span>
                        {rev.reviewFindings}
                      </div>
                      {rev.objectiveProgressSummary && (
                        <div>
                          <span className="font-semibold">Objective Progress: </span>
                          {rev.objectiveProgressSummary}
                        </div>
                      )}
                      {rev.planChangesSummary && (
                        <div>
                          <span className="font-semibold">Plan Adjustments: </span>
                          {rev.planChangesSummary}
                        </div>
                      )}
                      {rev.nextReviewDate && (
                        <div className="font-mono text-teal-700 dark:text-teal-400">
                          Recommended Next Review: {formatDate(rev.nextReviewDate)}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL: REGISTER CHRONIC CONDITION */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-xs">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Register Chronic Condition
              </h3>
              <button
                type="button"
                onClick={() => setShowRegisterModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRegisterSubmit} className="p-5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Patient *</label>
                  <select
                    required
                    value={regPatientId}
                    onChange={(e) => {
                      setRegPatientId(e.target.value);
                      setRegConsultationId('');
                    }}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {patients
                      .filter((p) => p.status !== 'Archived')
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.patientId} · {p.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Category *</label>
                  <select
                    value={regCategory}
                    onChange={(e) =>
                      setRegCategory(e.target.value as ChronicConditionCategory)
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {CHRONIC_CONDITION_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Condition Name *</label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="e.g., Type 2 Diabetes Mellitus, Hypothyroidism"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Diagnosis Reference (Optional)</label>
                  <input
                    type="text"
                    value={regDiagRef}
                    onChange={(e) => setRegDiagRef(e.target.value)}
                    placeholder="e.g., ICD-10 E11"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Linked Consultation (Optional)</label>
                  <select
                    value={regConsultationId}
                    onChange={(e) => setRegConsultationId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="">None</option>
                    {patientConsultationsForReg.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.date} · {c.diagnosis.slice(0, 32)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Date Recorded *</label>
                  <input
                    type="date"
                    required
                    value={regDate}
                    onChange={(e) => setRegDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Review Date (Optional)</label>
                  <input
                    type="date"
                    value={regReviewDate}
                    onChange={(e) => setRegReviewDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Internal Clinical Notes</label>
                <textarea
                  rows={2}
                  value={regNotes}
                  onChange={(e) => setRegNotes(e.target.value)}
                  placeholder="Staff-only clinical context (excluded from Patient Portal)"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              {isDoctor ? (
                <div className="space-y-2 pt-1">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={regConfirmNow}
                      onChange={(e) => setRegConfirmNow(e.target.checked)}
                    />
                    <span className="font-medium">Confirm clinically now as Doctor</span>
                  </label>
                  {regConfirmNow && (
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={regReleasePortal}
                        onChange={(e) => setRegReleasePortal(e.target.checked)}
                      />
                      <span>Release confirmed condition summary to Patient Portal</span>
                    </label>
                  )}
                </div>
              ) : (
                <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-300">
                  Saved as &ldquo;Pending Doctor Confirmation&rdquo; until a physician confirms.
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Saving...' : 'Save Condition'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DOCTOR MODIFY CONDITION */}
      {editTarget && isDoctor && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-xs">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Modify {editTarget.conditionReference}
              </h3>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  await updateChronicCondition({
                    conditionId: editTarget.id,
                    status: editStatus,
                    diagnosisReference: editDiagRef,
                    reviewDate: editReviewDate,
                    clinicalNotes: editNotes,
                    releaseToPatientPortal: editReleasePortal,
                    reason: editReason,
                  });
                  setEditTarget(null);
                  setNotice({
                    type: 'ok',
                    text: `Updated ${editTarget.conditionReference} (${editStatus}).`,
                  });
                } catch (err: any) {
                  setNotice({ type: 'err', text: err?.message || 'Unable to update.' });
                } finally {
                  setBusy(false);
                }
              }}
              className="p-5 space-y-3"
            >
              <div>
                <label className="block font-semibold mb-1">Clinical Status *</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as ChronicConditionStatus)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="Confirmed">Confirmed</option>
                  <option value="Active Monitoring">Active Monitoring</option>
                  <option value="Controlled">Controlled</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Diagnosis Reference</label>
                <input
                  type="text"
                  value={editDiagRef}
                  onChange={(e) => setEditDiagRef(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Next Review Date</label>
                <input
                  type="date"
                  value={editReviewDate}
                  onChange={(e) => setEditReviewDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Internal Clinical Notes</label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editReleasePortal}
                  onChange={(e) => setEditReleasePortal(e.target.checked)}
                />
                <span>Visible on Patient Portal</span>
              </label>
              <div>
                <label className="block font-semibold mb-1">Clinical Update Reason *</label>
                <input
                  type="text"
                  required
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="Reason recorded in permanent condition audit history"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Save Update
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DOCTOR CLOSE CONDITION */}
      {closeTarget && isDoctor && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-xs">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Close {closeTarget.conditionReference} (History Preserved)
              </h3>
              <button
                type="button"
                onClick={() => setCloseTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  await closeChronicCondition({
                    conditionId: closeTarget.id,
                    reason: closeReason,
                    clinicalNotes: closeNotes || undefined,
                  });
                  setCloseTarget(null);
                  setNotice({
                    type: 'ok',
                    text: `${closeTarget.conditionReference} closed cleanly (history preserved).`,
                  });
                } catch (err: any) {
                  setNotice({ type: 'err', text: err?.message || 'Unable to close.' });
                } finally {
                  setBusy(false);
                }
              }}
              className="p-5 space-y-3"
            >
              <div>
                <label className="block font-semibold mb-1">Closure Reason *</label>
                <input
                  type="text"
                  required
                  value={closeReason}
                  onChange={(e) => setCloseReason(e.target.value)}
                  placeholder="e.g., Clinical remission confirmed / reclassified"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Final Clinical Note</label>
                <textarea
                  rows={2}
                  value={closeNotes}
                  onChange={(e) => setCloseNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCloseTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Confirm Closure
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONDITION HISTORY */}
      {historyTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-xs">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Audit History — {historyTarget.conditionReference}
              </h3>
              <button
                type="button"
                onClick={() => setHistoryTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 max-h-96 overflow-y-auto space-y-2.5">
              {(historyTarget.history || []).map((entry) => (
                <div
                  key={entry.id}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {entry.action}: {entry.previousStatus ? `${entry.previousStatus} → ` : ''}
                      {entry.newStatus}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {formatDateTime(entry.performedAt)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    By {entry.performedByName} ({entry.performedByRole}) — {entry.reason}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DOCTOR MONITORING PLAN CREATE / AMEND */}
      {showPlanModal && isDoctor && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden text-xs my-6">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {amendPlanTarget
                  ? `Amend Monitoring Plan ${amendPlanTarget.planReference}`
                  : 'Create Doctor Monitoring Plan'}
              </h3>
              <button
                type="button"
                onClick={() => setShowPlanModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handlePlanSubmit} className="p-5 space-y-3">
              {!amendPlanTarget && (
                <div>
                  <label className="block font-semibold mb-1">Confirmed Chronic Condition *</label>
                  <select
                    required
                    value={planConditionId}
                    onChange={(e) => setPlanConditionId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="">Select confirmed condition...</option>
                    {visibleConditions
                      .filter(
                        (c) =>
                          c.status !== 'Pending Doctor Confirmation' &&
                          c.status !== 'Inactive / Closed'
                      )
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.conditionReference} · {c.patientName} — {c.conditionName}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold mb-1">Doctor Monitoring Objectives *</label>
                <textarea
                  rows={2}
                  required
                  value={planObjectives}
                  onChange={(e) => setPlanObjectives(e.target.value)}
                  placeholder="Patient-specific monitoring objectives authored by physician"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1.5">
                  Tracked Measurement Parameters *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {SELECTABLE_METRICS.map((m) => {
                    const checked = planMeasurements.includes(m);
                    return (
                      <label
                        key={m}
                        className="flex items-center gap-1.5 p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 cursor-pointer text-[11px]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setPlanMeasurements((prev) => [...prev, m]);
                            } else {
                              setPlanMeasurements((prev) => prev.filter((x) => x !== m));
                            }
                          }}
                        />
                        <span className="truncate">{MEASUREMENT_METADATA[m].label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Review Frequency *</label>
                  <input
                    type="text"
                    required
                    value={planFrequency}
                    onChange={(e) => setPlanFrequency(e.target.value)}
                    placeholder="e.g., Every 4 weeks, Quarterly"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Planned Follow-up Date</label>
                  <input
                    type="date"
                    value={planFollowUpDate}
                    onChange={(e) => setPlanFollowUpDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  Link Existing Clinical Care Plan (Optional)
                </label>
                <select
                  value={planCarePlanId}
                  onChange={(e) => setPlanCarePlanId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="">None</option>
                  {carePlans.map((cp) => (
                    <option key={cp.id} value={cp.id}>
                      {cp.carePlanNumber} · {cp.patientName} ({cp.status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  Doctor Instructions for Patient &amp; Care Team *
                </label>
                <textarea
                  rows={2}
                  required
                  value={planInstructions}
                  onChange={(e) => setPlanInstructions(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              {amendPlanTarget && (
                <div>
                  <label className="block font-semibold mb-1">Amendment Reason *</label>
                  <input
                    type="text"
                    required
                    value={planAmendReason}
                    onChange={(e) => setPlanAmendReason(e.target.value)}
                    placeholder="Reason stored in monitoring plan version history"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              )}

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={planReleasePortal}
                  onChange={(e) => setPlanReleasePortal(e.target.checked)}
                />
                <span>Release approved instructions to Patient Portal</span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowPlanModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Saving...' : amendPlanTarget ? 'Save Amendment' : 'Approve & Save Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SCHEDULE CHRONIC REVIEW */}
      {showReviewModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-xs">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Schedule Chronic Monitoring Review
              </h3>
              <button
                type="button"
                onClick={() => setShowReviewModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleScheduleReview} className="p-5 space-y-3">
              <div>
                <label className="block font-semibold mb-1">Confirmed Chronic Condition *</label>
                <select
                  required
                  value={revConditionId}
                  onChange={(e) => setRevConditionId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="">Select condition...</option>
                  {visibleConditions
                    .filter(
                      (c) =>
                        c.status !== 'Pending Doctor Confirmation' &&
                        c.status !== 'Inactive / Closed'
                    )
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.conditionReference} · {c.patientName} — {c.conditionName}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Reviewing Doctor *</label>
                <select
                  required
                  value={revDoctorName}
                  onChange={(e) => setRevDoctorName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name} ({d.department})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Review Date *</label>
                  <input
                    type="date"
                    required
                    value={revDate}
                    onChange={(e) => setRevDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Preferred Time</label>
                  <input
                    type="text"
                    value={revTime}
                    onChange={(e) => setRevTime(e.target.value)}
                    placeholder="10:30 AM"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={revBookApt}
                  onChange={(e) => setRevBookApt(e.target.checked)}
                />
                <span>Also reserve linked OPD appointment slot</span>
              </label>
              <div>
                <label className="block font-semibold mb-1">Schedule Notes</label>
                <input
                  type="text"
                  value={revNotes}
                  onChange={(e) => setRevNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowReviewModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Schedule Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: COMPLETE REVIEW WITH DOCTOR FINDINGS */}
      {completeReviewTarget && isDoctor && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-xs">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Complete Review — {completeReviewTarget.reviewReference}
              </h3>
              <button
                type="button"
                onClick={() => setCompleteReviewTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  await transitionChronicReview({
                    reviewId: completeReviewTarget.id,
                    nextStatus: 'Completed',
                    reviewFindings: revFindings,
                    objectiveProgressSummary: revProgress || undefined,
                    planChangesSummary: revPlanChange || undefined,
                    nextReviewDate: revNextDate || undefined,
                  });
                  setCompleteReviewTarget(null);
                  setNotice({
                    type: 'ok',
                    text: `Finalized clinical findings for ${completeReviewTarget.reviewReference}.`,
                  });
                } catch (err: any) {
                  setNotice({ type: 'err', text: err?.message || 'Unable to finalize review.' });
                } finally {
                  setBusy(false);
                }
              }}
              className="p-5 space-y-3"
            >
              <div>
                <label className="block font-semibold mb-1">Doctor Clinical Review Findings *</label>
                <textarea
                  rows={2}
                  required
                  value={revFindings}
                  onChange={(e) => setRevFindings(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Objective Progress Summary</label>
                <input
                  type="text"
                  value={revProgress}
                  onChange={(e) => setRevProgress(e.target.value)}
                  placeholder="e.g., Home logs consistent; clinic vitals stable"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Monitoring Plan Changes</label>
                <input
                  type="text"
                  value={revPlanChange}
                  onChange={(e) => setRevPlanChange(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Next Recommended Review Date</label>
                <input
                  type="date"
                  value={revNextDate}
                  onChange={(e) => setRevNextDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCompleteReviewTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Finalize Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RESCHEDULE REVIEW */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden text-xs">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Reschedule {rescheduleTarget.reviewReference}
              </h3>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  await transitionChronicReview({
                    reviewId: rescheduleTarget.id,
                    nextStatus: 'Rescheduled',
                    rescheduledDate: reschedDate,
                    rescheduledTime: reschedTime,
                    notes: reschedNotes || 'Rescheduled per patient/clinic request.',
                  });
                  setRescheduleTarget(null);
                  setNotice({
                    type: 'ok',
                    text: `Rescheduled ${rescheduleTarget.reviewReference} to ${reschedDate}.`,
                  });
                } catch (err: any) {
                  setNotice({ type: 'err', text: err?.message || 'Unable to reschedule.' });
                } finally {
                  setBusy(false);
                }
              }}
              className="p-5 space-y-3"
            >
              <div>
                <label className="block font-semibold mb-1">New Review Date *</label>
                <input
                  type="date"
                  required
                  value={reschedDate}
                  onChange={(e) => setReschedDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">New Time</label>
                <input
                  type="text"
                  value={reschedTime}
                  onChange={(e) => setReschedTime(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Reason / Notes</label>
                <input
                  type="text"
                  value={reschedNotes}
                  onChange={(e) => setReschedNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setRescheduleTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Confirm Reschedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
