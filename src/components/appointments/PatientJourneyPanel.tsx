import React, { useMemo, useState } from 'react';
import {
  ClinicBranch,
  DoctorSetting,
  PatientInstructionCategory,
  PatientJourneyStageStatus,
  PatientJourneyTimeline,
  PatientVisitInstruction,
  StaffRole,
  VisitCoordinationSummary,
} from '../../types/clinic';
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  FileCheck2,
  Lock,
  PauseCircle,
  Plus,
  Route,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { PHASE75_LIMITATION_DISCLOSURES } from '../../lib/patientJourney';

const STAGE_STATUS_STYLES: Record<PatientJourneyStageStatus, string> = {
  Completed:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  'In Progress':
    'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
  Paused:
    'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-700',
  Pending:
    'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  Cancelled:
    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
  Unavailable:
    'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800/60 dark:text-slate-400 dark:border-slate-700',
};

function renderStageIcon(status: PatientJourneyStageStatus) {
  switch (status) {
    case 'Completed':
      return <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />;
    case 'In Progress':
      return <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />;
    case 'Paused':
      return <PauseCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />;
    case 'Cancelled':
      return <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />;
    default:
      return <Clock className="w-4 h-4 text-slate-400 shrink-0" />;
  }
}

export function formatJourneyTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Timestamp not recorded';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Timestamp not recorded';
  return parsed.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

interface PatientJourneyTimelineModalProps {
  timeline: PatientJourneyTimeline | null;
  onClose: () => void;
}

export const PatientJourneyTimelineModal: React.FC<PatientJourneyTimelineModalProps> = ({
  timeline,
  onClose,
}) => {
  if (!timeline) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-3xl max-h-[90vh] shadow-2xl flex flex-col overflow-hidden text-xs">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Route className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Unified Patient Journey Timeline</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Token #{timeline.tokenNumber} · {timeline.patientLabel} · {timeline.doctorName} ({timeline.department}) · {timeline.branchName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Top KPI & Progress Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Progress</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {timeline.completedStagesCount}/{timeline.totalStagesCount} stages ({timeline.progressPercent}%)
              </div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Booking Status</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                {timeline.confirmationStatus}
              </div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Actual Wait Time</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {timeline.waitingMinutesActual !== null
                  ? `${timeline.waitingMinutesActual} min`
                  : 'Unavailable'}
              </div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Visit Duration</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {timeline.visitDurationMinutesActual !== null
                  ? `${timeline.visitDurationMinutesActual} min`
                  : 'Unavailable'}
              </div>
            </div>
          </div>

          {/* Role Visibility Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
              <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                {!timeline.clinicalDetailsVisible && <Lock className="w-3 h-3 text-slate-400" />}
                <span>Clinical Summary</span>
              </div>
              <div className="mt-1 font-medium text-slate-800 dark:text-slate-200">
                {timeline.clinicalSummaryLabel || 'Pending clinical encounter'}
              </div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
              <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                {!timeline.financialDetailsVisible && <Lock className="w-3 h-3 text-slate-400" />}
                <span>Billing &amp; Settlement</span>
              </div>
              <div className="mt-1 font-medium text-slate-800 dark:text-slate-200">
                {timeline.billingStatusLabel || 'Pending billing review'}
              </div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
              <div className="text-[11px] font-semibold text-slate-500">Pharmacy &amp; Follow-up</div>
              <div className="mt-1 font-medium text-slate-800 dark:text-slate-200">
                {timeline.pharmacyStatusLabel || 'No dispensing recorded'} · {timeline.followUpStatusLabel || 'No follow-up scheduled'}
              </div>
            </div>
          </div>

          {/* 10-Stage Operational Timeline */}
          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              End-to-End Visit Stages (Source Record ID: {timeline.appointmentId})
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {timeline.stages.map((stage) => (
                <div
                  key={stage.key}
                  className="p-3.5 bg-white dark:bg-slate-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-0.5">{renderStageIcon(stage.status)}</div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] text-slate-400">
                          {String(stage.order).padStart(2, '0')}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {stage.label}
                        </span>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border ${STAGE_STATUS_STYLES[stage.status]}`}
                        >
                          {stage.status}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-400 mt-0.5">{stage.detail}</p>
                      {stage.actorLabel && (
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Recorded by: {stage.actorLabel}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 sm:text-right shrink-0">
                    {stage.timestampAvailable && stage.timestamp
                      ? formatJourneyTimestamp(stage.timestamp)
                      : 'Timestamp not recorded'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="px-6 py-3 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
            <span>Timestamps displayed strictly from verified source records; role visibility enforced.</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 font-semibold text-white bg-slate-900 dark:bg-teal-600 rounded-lg cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

interface VisitCoordinationAndInstructionsSectionProps {
  viewerRole: StaffRole;
  branches: ClinicBranch[];
  doctors: DoctorSetting[];
  selectedBranchFilter: string;
  coordinationSummary: VisitCoordinationSummary;
  instructions: PatientVisitInstruction[];
  onViewTimeline: (appointmentId: string) => void;
  onCreateInstructionDraft: (params: {
    branchId: string;
    title: string;
    category: PatientInstructionCategory;
    department?: string;
    doctorName?: string;
    content: string;
    checklistItems: string[];
  }) => Promise<PatientVisitInstruction>;
  onApprovePublishInstruction: (instructionId: string) => Promise<PatientVisitInstruction>;
  onArchiveInstruction: (instructionId: string) => Promise<PatientVisitInstruction>;
}

const INSTRUCTION_CATEGORIES: PatientInstructionCategory[] = [
  'Appointment Preparation',
  'Arrival & Registration',
  'Document Checklist',
  'Follow-up Instructions',
  'Visit Completion Guidance',
];

export const VisitCoordinationAndInstructionsSection: React.FC<
  VisitCoordinationAndInstructionsSectionProps
> = ({
  viewerRole,
  branches,
  doctors,
  selectedBranchFilter,
  coordinationSummary,
  instructions,
  onViewTimeline,
  onCreateInstructionDraft,
  onApprovePublishInstruction,
  onArchiveInstruction,
}) => {
  const [showNewForm, setShowNewForm] = useState(false);
  const [branchId, setBranchId] = useState(
    selectedBranchFilter !== 'all' ? selectedBranchFilter : branches[0]?.id || 'branch-main'
  );
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<PatientInstructionCategory>('Appointment Preparation');
  const [department, setDepartment] = useState('');
  const [doctorName, setDoctorName] = useState('');
  const [content, setContent] = useState('');
  const [checklistText, setChecklistText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const canCreateDraft = ['Admin', 'Doctor', 'Receptionist'].includes(viewerRole);
  const canApprovePublish = ['Admin', 'Doctor'].includes(viewerRole);

  const departmentsList = useMemo(
    () => Array.from(new Set(doctors.map((d) => d.department).filter(Boolean))),
    [doctors]
  );

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError(null);
    setIsSubmitting(true);
    try {
      const checklistItems = checklistText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      await onCreateInstructionDraft({
        branchId,
        title,
        category,
        department: department || undefined,
        doctorName: doctorName || undefined,
        content,
        checklistItems,
      });
      setTitle('');
      setContent('');
      setChecklistText('');
      setDepartment('');
      setDoctorName('');
      setShowNewForm(false);
    } catch (err: any) {
      setFormError(err?.message || 'Unable to save instruction draft.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Visit Progress & Reception Coordination Board */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Visit Progress &amp; Reception Coordination ({coordinationSummary.date})</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Live operational view across check-in, queue, room readiness, consultation, billing settlement, and visit closure.
            </p>
          </div>
          <span className="text-[11px] font-mono text-slate-500 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 self-start">
            {PHASE75_LIMITATION_DISCLOSURES.notificationChannelNotice.slice(0, 72)}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {[
            { label: 'Checked In', value: coordinationSummary.checkedInCount },
            { label: 'Waiting', value: coordinationSummary.waitingCount },
            { label: 'Paused', value: coordinationSummary.pausedCount },
            { label: 'Called', value: coordinationSummary.calledCount },
            { label: 'In Consult', value: coordinationSummary.inConsultationCount },
            { label: 'Delayed (>10m)', value: coordinationSummary.delayedCount, tone: 'text-amber-700 dark:text-amber-400' },
            { label: 'Billing Pending', value: coordinationSummary.billingPendingCount, tone: 'text-rose-700 dark:text-rose-400' },
            { label: 'Visit Closed', value: coordinationSummary.visitClosedCount, tone: 'text-emerald-700 dark:text-emerald-400' },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40"
            >
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {kpi.label}
              </div>
              <div className={`text-lg font-bold tabular-nums mt-0.5 ${kpi.tone || 'text-slate-900 dark:text-white'}`}>
                {kpi.value}
              </div>
            </div>
          ))}
        </div>

        {coordinationSummary.items.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
            No scheduled or active visits for {coordinationSummary.date} in the selected branch scope.
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-3 font-semibold">Token</th>
                  <th className="py-2.5 px-3 font-semibold">Patient</th>
                  <th className="py-2.5 px-3 font-semibold">Doctor / Dept</th>
                  <th className="py-2.5 px-3 font-semibold">Slot &amp; Delay</th>
                  <th className="py-2.5 px-3 font-semibold">Room &amp; Queue</th>
                  <th className="py-2.5 px-3 font-semibold">Consult / Billing</th>
                  <th className="py-2.5 px-3 font-semibold">Journey</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Timeline</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {coordinationSummary.items.map((row) => (
                  <tr key={row.appointmentId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                      #{row.tokenNumber}
                      <div className="text-[10px] font-normal text-slate-400">{row.branchCode}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {row.patientName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {row.identityConfirmed ? 'ID Verified' : 'ID Check Pending'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {row.doctorName}
                      </div>
                      <div className="text-[11px] text-slate-500">{row.department}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono">
                      <div className="text-slate-800 dark:text-slate-200">{row.scheduledTime}</div>
                      {row.isDelayed && row.delayMinutes !== null && (
                        <div className="text-[11px] text-amber-700 dark:text-amber-400 font-semibold">
                          Delayed +{row.delayMinutes}m
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {row.status}
                      </span>
                      <div className="text-[11px] text-slate-500">
                        {row.assignedRoomNumber || 'No room assigned'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-slate-700 dark:text-slate-300">
                        {row.consultationStatus}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Billing: {row.billingStatus} {row.visitClosed ? '· Closed' : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300 mb-1">
                        {row.completedStagesCount}/{row.totalStagesCount} ({row.progressPercent}%)
                      </div>
                      <div className="w-20 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-teal-600 dark:bg-teal-400"
                          style={{ width: `${row.progressPercent}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => onViewTimeline(row.appointmentId)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-teal-600" />
                        <span>Journey</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 2. Controlled Patient Instructions & Visit Preparation */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Patient Visit Preparation &amp; Operational Instructions</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {PHASE75_LIMITATION_DISCLOSURES.noAutonomousClinicalInstructionsNotice}
            </p>
          </div>
          {canCreateDraft && (
            <button
              type="button"
              onClick={() => setShowNewForm((prev) => !prev)}
              className="px-3 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer self-start"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showNewForm ? 'Cancel Draft' : 'Draft New Instruction'}</span>
            </button>
          )}
        </div>

        {showNewForm && (
          <form
            onSubmit={handleSaveDraft}
            className="p-4 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/30 dark:bg-teal-950/20 space-y-3 text-xs"
          >
            {formError && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., OPD Check-in & Document Checklist"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Branch *
                </label>
                <select
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} · {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as PatientInstructionCategory)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {INSTRUCTION_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Optional Department Scope
                </label>
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="">All Departments</option>
                  {departmentsList.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Optional Doctor Scope
                </label>
                <select
                  value={doctorName}
                  onChange={(e) => setDoctorName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="">All Doctors</option>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Instruction Summary *
              </label>
              <textarea
                rows={2}
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write clear, non-diagnostic operational arrival or preparation instructions..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Checklist Items (one per line)
              </label>
              <textarea
                rows={3}
                value={checklistText}
                onChange={(e) => setChecklistText(e.target.value)}
                placeholder={'Arrive 15 minutes early\nBring previous lab reports\nCarry photo ID'}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? 'Saving Draft...' : 'Save as Draft (Requires Doctor/Admin Approval)'}
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {instructions.map((ins) => {
            const branchObj = branches.find((b) => b.id === ins.branchId);
            const isBusy = busyId === ins.id;
            return (
              <div
                key={ins.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2 text-xs flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white text-sm">
                        {ins.title}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {ins.category} · {branchObj?.code || ins.branchId}
                        {ins.department ? ` · ${ins.department}` : ''}
                        {ins.doctorName ? ` · ${ins.doctorName}` : ''}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold shrink-0 ${
                        ins.status === 'Published'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                          : ins.status === 'Draft'
                          ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                          : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                      }`}
                    >
                      {ins.status}
                    </span>
                  </div>

                  <p className="text-slate-700 dark:text-slate-300">{ins.content}</p>

                  {ins.checklistItems.length > 0 && (
                    <ul className="list-disc pl-5 space-y-0.5 text-slate-600 dark:text-slate-400">
                      {ins.checklistItems.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>
                    Author: {ins.createdByName}
                    {ins.approvedByName ? ` · Approved by ${ins.approvedByName}` : ''}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {canApprovePublish && (ins.status === 'Draft' || ins.status === 'Approved') && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setBusyId(ins.id);
                          try {
                            await onApprovePublishInstruction(ins.id);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Approve &amp; Publish
                      </button>
                    )}
                    {canApprovePublish && ins.status === 'Published' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setBusyId(ins.id);
                          try {
                            await onArchiveInstruction(ins.id);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Archive className="w-3 h-3" />
                        <span>Archive</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
