import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  CLINICAL_HANDOVER_PRIORITIES,
  CLINICAL_HANDOVER_SAFETY_NOTICE,
  CLINICAL_HANDOVER_STATUSES,
  CLINICAL_HANDOVER_TYPES,
  NO_AUTO_DIAGNOSIS_OR_ACK_NOTICE,
  RECEPTIONIST_OPERATIONAL_HANDOVER_TYPES,
  canActorAccessHandovers,
  isHandoverOverdue,
} from '../lib/clinicalHandovers';
import { canStaffAccessBranch } from '../lib/branchIsolation';
import { getTodayInTimezone } from '../lib/clinicFormatting';
import { PatientSafetyAlertBanner } from '../components/safety/PatientSafetyAlertBanner';
import {
  ClinicalHandoverPriority,
  ClinicalHandoverRecord,
  ClinicalHandoverStatus,
  ClinicalHandoverType,
  HandoverPendingItemRef,
  HandoverSbarContent,
} from '../types/clinic';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Edit3,
  FileText,
  History,
  Lock,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';

type HandoverTab = 'dashboard' | 'register' | 'shiftChecklist';
type RegisterScope = 'all' | 'incoming' | 'outgoing' | 'awaiting_ack' | 'overdue';

const HANDOVER_STATUS_BADGE: Record<ClinicalHandoverStatus, string> = {
  Draft:
    'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  Submitted:
    'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800',
  'Awaiting Acknowledgement':
    'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
  'Clarification Requested':
    'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800',
  Acknowledged:
    'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800',
  'In Progress':
    'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800',
  Completed:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
  Cancelled:
    'bg-zinc-100 text-zinc-600 border-zinc-300 dark:bg-zinc-900 dark:text-zinc-400 dark:border-zinc-700',
};

const HANDOVER_PRIORITY_BADGE: Record<ClinicalHandoverPriority, string> = {
  Low: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  Moderate:
    'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800',
  High: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
  Urgent:
    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
};

export const ClinicalHandoversPage: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    clinicalHandovers,
    clinicalHandoverDashboard,
    shiftHandoverReadiness,
    branches,
    departments,
    staff,
    patients,
    clinicSettings,
    canPerform,
    buildPatientHandoverSnapshotPreview,
    getHandoverStalenessAssessment,
    getTransferablePendingItemsForHandover,
    getHandoverReceiverAvailability,
    createClinicalHandover,
    updateHandoverDraftOrPreAck,
    confirmHandoverPatientIdentityAction,
    acknowledgeHandoverAction,
    requestHandoverClarificationAction,
    respondHandoverClarificationAction,
    reassignOrRejectHandoverAction,
    transitionHandoverStatusAction,
    amendAcknowledgedHandoverAction,
    dispatchOverdueHandoverEscalations,
    exportScrubbedHandoversCsv,
  } = useData();

  const currentUid = currentUser?.uid || currentUser?.id || '';
  const todayYmd = getTodayInTimezone(clinicSettings.timezone);
  const actorContext = useMemo(
    () =>
      currentUser
        ? {
            uid: currentUid,
            name: currentUser.name,
            role: currentUser.role,
            status: currentUser.status,
            branchId: currentUser.branchId,
            branchIds: currentUser.branchIds,
            department: currentUser.department,
            isPatientSession: false,
          }
        : null,
    [currentUser, currentUid]
  );

  const isAuthorized = canActorAccessHandovers(actorContext) && canPerform('clinicalHandovers', 'view');
  const canCreate = isAuthorized && canPerform('clinicalHandovers', 'create');
  const isReceptionist = currentUser?.role === 'Receptionist';

  const accessibleBranches = useMemo(
    () => branches.filter((b) => canStaffAccessBranch(currentUser, b.id)),
    [branches, currentUser]
  );

  // Navigation & Filters
  const [activeTab, setActiveTab] = useState<HandoverTab>('dashboard');
  const [registerScope, setRegisterScope] = useState<RegisterScope>('all');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Alerts / Toast feedback
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [busyAction, setBusyAction] = useState<boolean>(false);

  // Selected Handover for Detail Drawer
  const [selectedHandoverId, setSelectedHandoverId] = useState<string | null>(null);
  const selectedHandover = useMemo(
    () => clinicalHandovers.find((h) => h.id === selectedHandoverId) || null,
    [clinicalHandovers, selectedHandoverId]
  );

  // Create / Pre-Ack Edit Modal State
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [editingHandoverId, setEditingHandoverId] = useState<string | null>(null);
  const [formType, setFormType] = useState<ClinicalHandoverType>('Shift-to-Shift');
  const [formOperationalOnly, setFormOperationalOnly] = useState<boolean>(isReceptionist);
  const [formSourceBranchId, setFormSourceBranchId] = useState<string>(
    accessibleBranches[0]?.id || 'branch-main'
  );
  const [formDestBranchId, setFormDestBranchId] = useState<string>(
    accessibleBranches[0]?.id || 'branch-main'
  );
  const [formSourceDept, setFormSourceDept] = useState<string>('General Medicine');
  const [formDestDept, setFormDestDept] = useState<string>('General Medicine');
  const [formShiftLabel, setFormShiftLabel] = useState<string>('Evening Shift');
  const [formDate, setFormDate] = useState<string>(todayYmd);
  const [formTime, setFormTime] = useState<string>('17:00');
  const [formPriority, setFormPriority] = useState<ClinicalHandoverPriority>('Moderate');
  const [formReceiverUid, setFormReceiverUid] = useState<string>('');
  const [formPatientId, setFormPatientId] = useState<string>('');
  const [formCaptureSnapshot, setFormCaptureSnapshot] = useState<boolean>(true);
  const [formSbar, setFormSbar] = useState<HandoverSbarContent>({
    situation: '',
    background: '',
    assessment: '',
    recommendation: '',
  });
  const [formAttachedTasks, setFormAttachedTasks] = useState<HandoverPendingItemRef[]>([]);

  // Detail Interactive States
  const [identityConfirmInput, setIdentityConfirmInput] = useState('');
  const [ackNotesInput, setAckNotesInput] = useState('');
  const [clarificationQuestionInput, setClarificationQuestionInput] = useState('');
  const [clarificationReplyInput, setClarificationReplyInput] = useState('');
  const [reassignMode, setReassignMode] = useState<'none' | 'reject' | 'reassign'>('none');
  const [reassignTargetUid, setReassignTargetUid] = useState('');
  const [reassignReasonInput, setReassignReasonInput] = useState('');
  const [cancelReasonInput, setCancelReasonInput] = useState('');
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [completionNotesInput, setCompletionNotesInput] = useState('');
  const [showAmendmentForm, setShowAmendmentForm] = useState(false);
  const [amendmentReason, setAmendmentReason] = useState('');
  const [amendmentPriority, setAmendmentPriority] = useState<ClinicalHandoverPriority>('Moderate');
  const [amendmentSbar, setAmendmentSbar] = useState<HandoverSbarContent>({
    situation: '',
    background: '',
    assessment: '',
    recommendation: '',
  });

  const departmentOptions = useMemo(() => {
    const names = new Set<string>([
      'General Medicine',
      'Pediatrics',
      'Laboratory',
      'Radiology',
      'Pharmacy',
      'Front Desk',
      'Operations',
    ]);
    departments.forEach((d) => {
      if (d.name) names.add(d.name);
    });
    return Array.from(names).sort();
  }, [departments]);

  const activeReceiverCandidates = useMemo(() => {
    return staff.filter((s) => {
      const uid = s.uid || s.id;
      if (s.status !== 'On Duty') return false;
      if (uid === currentUid) return false;
      if (s.role === 'Accountant') return false;
      if (formOperationalOnly && s.role === 'Receptionist') return true;
      if (isReceptionist) return s.role === 'Receptionist' || s.role === 'Admin' || s.role === 'Doctor';
      return true;
    });
  }, [staff, currentUid, formOperationalOnly, isReceptionist]);

  const selectedReceiverAvailability = useMemo(() => {
    if (!formReceiverUid) return null;
    return getHandoverReceiverAvailability(formReceiverUid, formDate || todayYmd);
  }, [formReceiverUid, formDate, todayYmd, getHandoverReceiverAvailability]);

  const patientSnapshotPreview = useMemo(() => {
    if (formOperationalOnly || isReceptionist || !formPatientId || !formCaptureSnapshot) {
      return null;
    }
    return buildPatientHandoverSnapshotPreview(formPatientId);
  }, [
    formOperationalOnly,
    isReceptionist,
    formPatientId,
    formCaptureSnapshot,
    buildPatientHandoverSnapshotPreview,
  ]);

  const transferableCandidates = useMemo(() => {
    return getTransferablePendingItemsForHandover({
      branchId: formSourceBranchId,
      patientId: !formOperationalOnly && formPatientId ? formPatientId : undefined,
      existingAttached: formAttachedTasks,
    });
  }, [
    getTransferablePendingItemsForHandover,
    formSourceBranchId,
    formOperationalOnly,
    formPatientId,
    formAttachedTasks,
  ]);

  const filteredHandovers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clinicalHandovers
      .filter((h) => {
        if (registerScope === 'incoming') {
          if (h.receivingStaffUid !== currentUid || h.status === 'Completed' || h.status === 'Cancelled') {
            return false;
          }
        } else if (registerScope === 'outgoing') {
          if (h.sourceStaffUid !== currentUid || h.status === 'Completed' || h.status === 'Cancelled') {
            return false;
          }
        } else if (registerScope === 'awaiting_ack') {
          if (h.status !== 'Awaiting Acknowledgement' && h.status !== 'Submitted') return false;
        } else if (registerScope === 'overdue') {
          if (!isHandoverOverdue(h)) return false;
        }

        if (branchFilter !== 'all') {
          if (h.sourceBranchId !== branchFilter && h.destinationBranchId !== branchFilter) return false;
        }
        if (departmentFilter !== 'all') {
          if (
            h.sourceDepartment !== departmentFilter &&
            h.destinationDepartment !== departmentFilter
          ) {
            return false;
          }
        }
        if (statusFilter !== 'all' && h.status !== statusFilter) return false;
        if (priorityFilter !== 'all' && h.priority !== priorityFilter) return false;
        if (dateFilter && h.handoverDate !== dateFilter) return false;
        if (q) {
          const hay = [
            h.handoverReference,
            h.handoverType,
            h.sourceStaffName,
            h.receivingStaffName,
            h.sourceDepartment,
            h.destinationDepartment,
            h.patientReferenceCode || '',
            h.shiftLabel || '',
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [
    clinicalHandovers,
    registerScope,
    currentUid,
    branchFilter,
    departmentFilter,
    statusFilter,
    priorityFilter,
    dateFilter,
    searchQuery,
  ]);

  const openNewComposer = () => {
    setEditingHandoverId(null);
    const defaultType: ClinicalHandoverType = isReceptionist
      ? 'Shift-to-Shift'
      : 'Shift-to-Shift';
    const defaultBranch = accessibleBranches[0]?.id || 'branch-main';
    setFormType(defaultType);
    setFormOperationalOnly(isReceptionist);
    setFormSourceBranchId(defaultBranch);
    setFormDestBranchId(defaultBranch);
    setFormSourceDept(isReceptionist ? 'Front Desk' : currentUser?.department || 'General Medicine');
    setFormDestDept(isReceptionist ? 'Front Desk' : currentUser?.department || 'General Medicine');
    setFormShiftLabel('Evening Shift');
    setFormDate(todayYmd);
    setFormTime('17:00');
    setFormPriority('Moderate');
    setFormReceiverUid('');
    setFormPatientId('');
    setFormCaptureSnapshot(!isReceptionist);
    setFormSbar({ situation: '', background: '', assessment: '', recommendation: '' });
    setFormAttachedTasks([]);
    setIsComposerOpen(true);
  };

  const openPreAckEditComposer = (h: ClinicalHandoverRecord) => {
    setEditingHandoverId(h.id);
    setFormType(h.handoverType);
    setFormOperationalOnly(h.operationalOnly);
    setFormSourceBranchId(h.sourceBranchId);
    setFormDestBranchId(h.destinationBranchId);
    setFormSourceDept(h.sourceDepartment);
    setFormDestDept(h.destinationDepartment);
    setFormShiftLabel(h.shiftLabel || '');
    setFormDate(h.handoverDate);
    setFormTime(h.handoverTime);
    setFormPriority(h.priority);
    setFormReceiverUid(h.receivingStaffUid);
    setFormPatientId(h.patientReferenceId || '');
    setFormCaptureSnapshot(Boolean(h.clinicalContextSnapshot));
    setFormSbar({ ...h.sbar });
    setFormAttachedTasks([...h.attachedTasks]);
    setIsComposerOpen(true);
  };

  const handleSaveComposer = async (submitImmediately: boolean) => {
    setBusyAction(true);
    setFeedback(null);
    try {
      if (editingHandoverId) {
        const updated = await updateHandoverDraftOrPreAck({
          handoverId: editingHandoverId,
          sbar: formSbar,
          priority: formPriority,
          attachedTasks: formAttachedTasks,
          submitNow: submitImmediately,
        });
        setFeedback({
          kind: 'success',
          text: `Handover ${updated.handoverReference} updated (${updated.status}).`,
        });
        setSelectedHandoverId(updated.id);
      } else {
        const created = await createClinicalHandover({
          handoverType: formType,
          operationalOnly: formOperationalOnly,
          sourceBranchId: formSourceBranchId,
          destinationBranchId: formDestBranchId,
          sourceDepartment: formSourceDept,
          destinationDepartment: formDestDept,
          shiftLabel: formShiftLabel,
          handoverDate: formDate,
          handoverTime: formTime,
          priority: formPriority,
          receivingStaffUid: formReceiverUid,
          patientReferenceId: !formOperationalOnly && formPatientId ? formPatientId : undefined,
          sbar: formSbar,
          captureClinicalSnapshot: formCaptureSnapshot,
          attachedTasks: formAttachedTasks,
          submitImmediately,
        });
        setFeedback({
          kind: 'success',
          text: `Handover ${created.handoverReference} saved (${created.status}).`,
        });
        setSelectedHandoverId(created.id);
      }
      setIsComposerOpen(false);
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to save clinical handover.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleExportCsv = async () => {
    setBusyAction(true);
    setFeedback(null);
    try {
      const csv = await exportScrubbedHandoversCsv();
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `smartcare-handover-governance-${todayYmd}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      setFeedback({
        kind: 'success',
        text: 'Exported scrubbed continuity governance CSV (patient identifiers & clinical text omitted).',
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to export CSV.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleOverdueCheck = async () => {
    setBusyAction(true);
    setFeedback(null);
    try {
      const count = await dispatchOverdueHandoverEscalations();
      setFeedback({
        kind: 'success',
        text:
          count > 0
            ? `Escalated ${count} overdue unacknowledged handover(s) to branch supervision.`
            : 'All unacknowledged handovers are currently within acknowledgement windows.',
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not evaluate overdue handovers.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  if (!isAuthorized) {
    return (
      <div className="max-w-lg mx-auto mt-12 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-2xl p-8 text-center space-y-3">
        <ShieldAlert className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Clinical Handovers Restricted
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Your active role ({currentUser?.role || 'Unknown'}) does not have access to Clinical Handovers & Continuity of Care.
        </p>
      </div>
    );
  }

  const branchNameById = (id: string) =>
    branches.find((b) => b.id === id)?.name || id;

  const selectedStaleness = selectedHandover
    ? getHandoverStalenessAssessment(selectedHandover.id)
    : null;
  const selectedReceiverAvail = selectedHandover
    ? getHandoverReceiverAvailability(
        selectedHandover.receivingStaffUid,
        selectedHandover.handoverDate
      )
    : null;
  const requiresPatientConfirm = Boolean(
    selectedHandover &&
      !selectedHandover.operationalOnly &&
      selectedHandover.patientReferenceId &&
      !selectedHandover.patientIdentityConfirmation?.verified
  );

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-600/10 border border-teal-600/20 flex items-center justify-center text-teal-600 dark:text-teal-400">
              <ArrowLeftRight className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                Clinical Handover &amp; Continuity of Care
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Structured SBAR shift transfers, explicit responsibility acknowledgement, and atomic task continuity
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyAction}
            onClick={handleOverdueCheck}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <BellRing className="w-3.5 h-3.5 text-amber-600" />
            Check Overdue Escalations
          </button>
          <button
            type="button"
            disabled={busyAction}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            Export Sanitized CSV
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={openNewComposer}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Handover
            </button>
          )}
        </div>
      </div>

      {/* Clinical Safety & Governance Banner */}
      <div className="rounded-xl border border-teal-200 dark:border-teal-900/70 bg-teal-50/70 dark:bg-teal-950/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-teal-900 dark:text-teal-200">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-semibold">{CLINICAL_HANDOVER_SAFETY_NOTICE}</div>
            <div className="text-[11px] text-teal-800/90 dark:text-teal-300/90">
              {NO_AUTO_DIAGNOSIS_OR_ACK_NOTICE}
            </div>
          </div>
        </div>
      </div>

      {/* Action Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-xl border p-3 flex items-center justify-between gap-2 text-xs ${
            feedback.kind === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800">
        {(
          [
            { id: 'dashboard', label: 'Continuity Dashboard' },
            {
              id: 'register',
              label: `Handover Register (${clinicalHandovers.length})`,
            },
            {
              id: 'shiftChecklist',
              label: `Shift Readiness & Alerts (${
                shiftHandoverReadiness.departureWarnings.length +
                shiftHandoverReadiness.unavailableReceiverAlerts.length
              })`,
            },
          ] as { id: HandoverTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === tab.id
                ? 'border-teal-600 text-teal-700 dark:text-teal-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: CONTINUITY DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="space-y-5">
          {/* 8 KPI Summary Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              {
                label: 'Incoming to Me',
                value: clinicalHandoverDashboard.incomingCount,
                scope: 'incoming' as RegisterScope,
                tone: 'text-teal-600 dark:text-teal-400',
              },
              {
                label: 'Outgoing by Me',
                value: clinicalHandoverDashboard.outgoingCount,
                scope: 'outgoing' as RegisterScope,
                tone: 'text-sky-600 dark:text-sky-400',
              },
              {
                label: 'Awaiting Ack',
                value: clinicalHandoverDashboard.awaitingAcknowledgementCount,
                scope: 'awaiting_ack' as RegisterScope,
                tone: 'text-amber-600 dark:text-amber-400',
              },
              {
                label: 'Clarifications',
                value: clinicalHandoverDashboard.clarificationRequestedCount,
                scope: 'all' as RegisterScope,
                tone: 'text-violet-600 dark:text-violet-400',
              },
              {
                label: 'High / Urgent',
                value: clinicalHandoverDashboard.highPriorityCount,
                scope: 'all' as RegisterScope,
                tone: 'text-rose-600 dark:text-rose-400',
              },
              {
                label: 'Pending Tasks',
                value: clinicalHandoverDashboard.pendingClinicalTasksCount,
                scope: 'all' as RegisterScope,
                tone: 'text-indigo-600 dark:text-indigo-400',
              },
              {
                label: 'Overdue Ack',
                value: clinicalHandoverDashboard.overdueCount,
                scope: 'overdue' as RegisterScope,
                tone:
                  clinicalHandoverDashboard.overdueCount > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-600 dark:text-slate-300',
              },
              {
                label: 'Completed',
                value: clinicalHandoverDashboard.recentlyCompletedCount,
                scope: 'all' as RegisterScope,
                tone: 'text-emerald-600 dark:text-emerald-400',
              },
            ].map((kpi) => (
              <button
                key={kpi.label}
                type="button"
                onClick={() => {
                  setRegisterScope(kpi.scope);
                  setActiveTab('register');
                }}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-teal-300 dark:hover:border-teal-700 transition-colors cursor-pointer"
              >
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {kpi.label}
                </div>
                <div className={`mt-1 text-2xl font-bold font-mono tabular-nums ${kpi.tone}`}>
                  {kpi.value}
                </div>
              </button>
            ))}
          </div>

          {/* Shift Continuity & Departure Safety Snapshot */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Clock className="w-4 h-4 text-teal-600" />
                  Shift Readiness Snapshot ({shiftHandoverReadiness.date})
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('shiftChecklist')}
                  className="text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  Open Shift Checklist
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3">
                  <div className="text-slate-500 dark:text-slate-400">Shift Start Incoming</div>
                  <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {shiftHandoverReadiness.shiftStartIncomingCount}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3">
                  <div className="text-slate-500 dark:text-slate-400">Shift End Outgoing Open</div>
                  <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {shiftHandoverReadiness.shiftEndOutgoingCount}
                  </div>
                </div>
              </div>
              {shiftHandoverReadiness.departureWarnings.length > 0 ? (
                <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-1.5 text-xs text-amber-900 dark:text-amber-200">
                  <div className="font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                    Staff Checkout Warnings ({shiftHandoverReadiness.departureWarnings.length})
                  </div>
                  {shiftHandoverReadiness.departureWarnings.map((w) => (
                    <div key={w.staffUid} className="text-[11px]">
                      {w.message} ({w.unresolvedHandoverRefs.join(', ')})
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  No checked-out staff currently have unresolved outgoing handovers.
                </div>
              )}
            </div>

            {/* Branch Breakdown */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Branch Continuity Breakdown
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                      <th className="py-2 pr-3 font-medium">Branch</th>
                      <th className="py-2 px-2 font-medium text-right">Active</th>
                      <th className="py-2 px-2 font-medium text-right">Awaiting Ack</th>
                      <th className="py-2 px-2 font-medium text-right">Overdue</th>
                      <th className="py-2 pl-2 font-medium text-right">Completed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {clinicalHandoverDashboard.byBranch.map((b) => (
                      <tr key={b.branchId}>
                        <td className="py-2 pr-3 font-medium text-slate-800 dark:text-slate-200">
                          {b.branchName}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">
                          {b.incoming}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                          {b.awaitingAck}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400">
                          {b.overdue}
                        </td>
                        <td className="py-2 pl-2 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                          {b.completed}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Handover Type Summary */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Handover Coverage by Transfer Type
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {clinicalHandoverDashboard.byType.map((item) => (
                <div
                  key={item.handoverType}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/50 dark:bg-slate-800/30"
                >
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {item.handoverType}
                  </div>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                      {item.total}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-teal-600 dark:text-teal-400">
                      {item.active} active
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: HANDOVER REGISTER */}
      {activeTab === 'register' && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', label: 'All Accessible' },
                  { id: 'incoming', label: 'Incoming to Me' },
                  { id: 'outgoing', label: 'Outgoing by Me' },
                  { id: 'awaiting_ack', label: 'Awaiting Ack' },
                  { id: 'overdue', label: 'Overdue' },
                ] as { id: RegisterScope; label: string }[]
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setRegisterScope(s.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    registerScope === s.id
                      ? 'bg-teal-600 text-white border-teal-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <div className="relative lg:col-span-2">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ref, staff, dept, or patient code..."
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
              >
                <option value="all">All Accessible Branches</option>
                {accessibleBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>

              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
              >
                <option value="all">All Departments</option>
                {departmentOptions.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
              >
                <option value="all">All Statuses</option>
                {CLINICAL_HANDOVER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              <div className="flex gap-2">
                <select
                  value={priorityFilter}
                  onChange={(e) => setPriorityFilter(e.target.value)}
                  className="flex-1 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                >
                  <option value="all">Priority</option>
                  {CLINICAL_HANDOVER_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {filteredHandovers.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
                No handovers match your current role, branch, and filter criteria.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Ref</th>
                      <th className="py-2.5 px-3 font-medium">Type &amp; Scope</th>
                      <th className="py-2.5 px-3 font-medium">Route</th>
                      <th className="py-2.5 px-3 font-medium">From / To Staff</th>
                      <th className="py-2.5 px-3 font-medium">Date / Time</th>
                      <th className="py-2.5 px-3 font-medium">Priority</th>
                      <th className="py-2.5 px-3 font-medium">Status</th>
                      <th className="py-2.5 px-3 font-medium text-right">Tasks</th>
                      <th className="py-2.5 px-3 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredHandovers.map((h) => {
                      const overdue = isHandoverOverdue(h);
                      const avail = getHandoverReceiverAvailability(
                        h.receivingStaffUid,
                        h.handoverDate
                      );
                      return (
                        <tr
                          key={h.id}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                        >
                          <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                            <div>{h.handoverReference}</div>
                            <div className="text-[10px] font-normal text-slate-400">
                              v{h.versionNumber}
                              {h.isAmended ? ' · Amended' : ''}
                              {h.patientReferenceCode ? ` · ${h.patientReferenceCode}` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-medium text-slate-800 dark:text-slate-200">
                              {h.handoverType}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {h.operationalOnly ? 'Operational Only' : 'Clinical Handover'}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="text-slate-700 dark:text-slate-300 flex items-center gap-1">
                              <span>{h.sourceDepartment}</span>
                              <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                              <span>{h.destinationDepartment}</span>
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {branchNameById(h.sourceBranchId)}
                              {h.sourceBranchId !== h.destinationBranchId
                                ? ` -> ${branchNameById(h.destinationBranchId)}`
                                : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="text-slate-600 dark:text-slate-400">
                              From: <span className="font-medium text-slate-800 dark:text-slate-200">{h.sourceStaffName}</span>
                            </div>
                            <div className="text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                              <span>
                                To: <span className="font-medium text-slate-800 dark:text-slate-200">{h.receivingStaffName}</span>
                              </span>
                              {avail && !avail.available && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800">
                                  {avail.statusLabel}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-300">
                            <div>{h.handoverDate}</div>
                            <div className="text-[10px] text-slate-400">{h.handoverTime}</div>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`inline-block px-2 py-0.5 rounded border text-[11px] font-medium ${HANDOVER_PRIORITY_BADGE[h.priority]}`}
                            >
                              {h.priority}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="flex flex-col items-start gap-1">
                              <span
                                className={`inline-block px-2 py-0.5 rounded border text-[11px] font-medium ${HANDOVER_STATUS_BADGE[h.status]}`}
                              >
                                {h.status}
                              </span>
                              {overdue && (
                                <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                                  Overdue SLA
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {h.attachedTasks.length}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedHandoverId(h.id);
                                setIdentityConfirmInput('');
                                setAckNotesInput('');
                                setClarificationQuestionInput('');
                                setClarificationReplyInput('');
                                setReassignMode('none');
                                setReassignReasonInput('');
                                setShowCancelForm(false);
                                setShowAmendmentForm(false);
                              }}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              Open
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SHIFT READINESS & ALERTS */}
      {activeTab === 'shiftChecklist' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Departure Checkout Warnings ({shiftHandoverReadiness.departureWarnings.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Read-only verification against staff attendance records. Existing attendance check-out logs are never modified automatically.
              </p>
              {shiftHandoverReadiness.departureWarnings.length === 0 ? (
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/40 text-xs text-slate-500">
                  No staff checkout warnings detected for {shiftHandoverReadiness.date}.
                </div>
              ) : (
                <div className="space-y-2">
                  {shiftHandoverReadiness.departureWarnings.map((w) => (
                    <div
                      key={w.staffUid}
                      className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-xs space-y-1"
                    >
                      <div className="font-semibold text-amber-900 dark:text-amber-200">
                        {w.staffName} ({w.staffRole}) — Checked out at {w.checkOutTime}
                      </div>
                      <div className="text-amber-800 dark:text-amber-300">
                        Unresolved handovers: {w.unresolvedHandoverRefs.join(', ')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-rose-600" />
                Unavailable Receiving Staff Alerts ({shiftHandoverReadiness.unavailableReceiverAlerts.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Flags pending handovers assigned to staff on approved leave or already checked out so authorized staff can reassign safely.
              </p>
              {shiftHandoverReadiness.unavailableReceiverAlerts.length === 0 ? (
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/40 text-xs text-slate-500">
                  All assigned receivers are currently available or scheduled.
                </div>
              ) : (
                <div className="space-y-2">
                  {shiftHandoverReadiness.unavailableReceiverAlerts.map((alert) => (
                    <div
                      key={alert.handoverId}
                      className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 p-3 text-xs flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-rose-900 dark:text-rose-200 font-mono">
                          {alert.handoverReference} · {alert.receivingStaffName}
                        </div>
                        <div className="text-rose-700 dark:text-rose-300">{alert.reason}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedHandoverId(alert.handoverId);
                          setReassignMode('reassign');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                      >
                        Review &amp; Reassign
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT PRE-ACK MODAL */}
      {isComposerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {editingHandoverId
                    ? 'Edit Pre-Acknowledgement Handover'
                    : 'Create Structured Clinical Handover'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  SBAR format · Receiving clinician/staff must explicitly acknowledge responsibility
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsComposerOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {!editingHandoverId && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Handover Type
                      </label>
                      <select
                        value={formType}
                        onChange={(e) => setFormType(e.target.value as ClinicalHandoverType)}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      >
                        {(isReceptionist
                          ? RECEPTIONIST_OPERATIONAL_HANDOVER_TYPES
                          : CLINICAL_HANDOVER_TYPES
                        ).map((tp) => (
                          <option key={tp} value={tp}>
                            {tp}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Priority
                      </label>
                      <select
                        value={formPriority}
                        onChange={(e) =>
                          setFormPriority(e.target.value as ClinicalHandoverPriority)
                        }
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      >
                        {CLINICAL_HANDOVER_PRIORITIES.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-end">
                      <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 w-full cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={isReceptionist}
                          checked={formOperationalOnly}
                          onChange={(e) => setFormOperationalOnly(e.target.checked)}
                        />
                        <span className="text-slate-700 dark:text-slate-300">
                          Non-Clinical Operational Only
                        </span>
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Source Branch
                      </label>
                      <select
                        value={formSourceBranchId}
                        onChange={(e) => setFormSourceBranchId(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      >
                        {accessibleBranches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Destination Branch
                      </label>
                      <select
                        value={formDestBranchId}
                        onChange={(e) => setFormDestBranchId(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      >
                        {branches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Source Dept
                      </label>
                      <select
                        value={formSourceDept}
                        onChange={(e) => setFormSourceDept(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      >
                        {departmentOptions.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Destination Dept
                      </label>
                      <select
                        value={formDestDept}
                        onChange={(e) => setFormDestDept(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      >
                        {departmentOptions.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Handover Date
                      </label>
                      <input
                        type="date"
                        value={formDate}
                        onChange={(e) => setFormDate(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Handover Time
                      </label>
                      <input
                        type="time"
                        value={formTime}
                        onChange={(e) => setFormTime(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Shift Label
                      </label>
                      <input
                        type="text"
                        value={formShiftLabel}
                        onChange={(e) => setFormShiftLabel(e.target.value)}
                        placeholder="e.g. Morning -> Evening"
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Receiving Staff Member
                      </label>
                      <select
                        value={formReceiverUid}
                        onChange={(e) => setFormReceiverUid(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      >
                        <option value="">Select receiving staff...</option>
                        {activeReceiverCandidates.map((s) => (
                          <option key={s.id} value={s.uid || s.id}>
                            {s.name} ({s.role}
                            {s.department ? ` · ${s.department}` : ''})
                          </option>
                        ))}
                      </select>
                      {selectedReceiverAvailability && (
                        <div
                          className={`mt-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] ${
                            selectedReceiverAvailability.available
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300'
                              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-300'
                          }`}
                        >
                          Status: <strong>{selectedReceiverAvailability.statusLabel}</strong>
                          {selectedReceiverAvailability.activeShiftLabel
                            ? ` (${selectedReceiverAvailability.activeShiftLabel})`
                            : ''}
                          {selectedReceiverAvailability.warnings[0]
                            ? ` — ${selectedReceiverAvailability.warnings[0]}`
                            : ''}
                        </div>
                      )}
                    </div>

                    {!formOperationalOnly && !isReceptionist && (
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Optional Patient Reference
                        </label>
                        <select
                          value={formPatientId}
                          onChange={(e) => setFormPatientId(e.target.value)}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                        >
                          <option value="">No specific patient (unit/shift wide)</option>
                          {patients.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.patientId} — {p.name}
                            </option>
                          ))}
                        </select>
                        {formPatientId && (
                          <label className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={formCaptureSnapshot}
                              onChange={(e) => setFormCaptureSnapshot(e.target.checked)}
                            />
                            Capture read-only point-in-time clinical snapshot
                          </label>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* Read-Only Patient Snapshot Preview */}
              {patientSnapshotPreview && (
                <div className="rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/30 p-3 space-y-1.5 text-[11px]">
                  <div className="font-semibold text-sky-900 dark:text-sky-200">
                    Read-Only Point-in-Time Clinical Context Snapshot (does not mutate patient chart)
                  </div>
                  {patientSnapshotPreview.clinicalAlerts.length > 0 && (
                    <div className="text-rose-700 dark:text-rose-300 font-medium">
                      Alerts: {patientSnapshotPreview.clinicalAlerts.join(' | ')}
                    </div>
                  )}
                  <div>
                    <strong>Allergies/ADR:</strong>{' '}
                    {patientSnapshotPreview.allergiesSummary.join(', ') || 'None recorded'}
                  </div>
                  <div>
                    <strong>Latest Vitals:</strong>{' '}
                    {patientSnapshotPreview.latestVitalsSummary || 'No recent vitals'}
                  </div>
                  <div>
                    <strong>Pending Labs/Imaging:</strong>{' '}
                    {patientSnapshotPreview.pendingInvestigationsSummary.join('; ') || 'None'}
                  </div>
                  <div>
                    <strong>Active Care Plans:</strong>{' '}
                    {patientSnapshotPreview.activeCarePlansSummary.join('; ') || 'None'}
                  </div>
                </div>
              )}

              {/* SBAR Structured Editor */}
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    S — Situation (Required)
                  </label>
                  <textarea
                    rows={2}
                    value={formSbar.situation}
                    onChange={(e) => setFormSbar({ ...formSbar, situation: e.target.value })}
                    placeholder="Current clinical or operational reason for handover..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    B — Background
                  </label>
                  <textarea
                    rows={2}
                    value={formSbar.background}
                    onChange={(e) => setFormSbar({ ...formSbar, background: e.target.value })}
                    placeholder="Relevant context, pending visits, or workflow background..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                {!formOperationalOnly && !isReceptionist && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      A — Assessment (Clinician Observations)
                    </label>
                    <textarea
                      rows={2}
                      value={formSbar.assessment}
                      onChange={(e) => setFormSbar({ ...formSbar, assessment: e.target.value })}
                      placeholder="Clinician-entered status & observations..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    R — Recommendation / Pending Follow-Up Actions (Required)
                  </label>
                  <textarea
                    rows={2}
                    value={formSbar.recommendation}
                    onChange={(e) =>
                      setFormSbar({ ...formSbar, recommendation: e.target.value })
                    }
                    placeholder="Explicit pending checks, watch-outs, and action plan..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Transferable Existing Pending Tasks */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  Attach Existing Active Pending Tasks / Investigations ({formAttachedTasks.length} selected)
                </div>
                {formAttachedTasks.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {formAttachedTasks.map((att) => (
                      <span
                        key={`${att.sourceCollection}:${att.sourceRecordId}`}
                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 text-[11px]"
                      >
                        <span className="font-mono">{att.referenceCode}</span>
                        <span>{att.title}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setFormAttachedTasks((prev) =>
                              prev.filter(
                                (p) =>
                                  !(
                                    p.sourceCollection === att.sourceCollection &&
                                    p.sourceRecordId === att.sourceRecordId
                                  )
                              )
                            )
                          }
                          className="hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                {transferableCandidates.length === 0 ? (
                  <div className="text-[11px] text-slate-500">
                    No additional unattached active tasks or pending reviews found in this branch.
                  </div>
                ) : (
                  <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-100 dark:border-slate-800 rounded-lg">
                    {transferableCandidates.map((cand) => (
                      <div
                        key={`${cand.sourceCollection}:${cand.sourceRecordId}`}
                        className="px-2.5 py-2 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div>
                          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                            {cand.referenceCode}
                          </span>{' '}
                          <span className="text-slate-600 dark:text-slate-300">{cand.title}</span>
                          <span className="ml-1.5 text-slate-400">({cand.statusAtAttachment})</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setFormAttachedTasks((prev) => [...prev, cand])}
                          className="px-2 py-1 rounded border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 cursor-pointer shrink-0"
                        >
                          Attach
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsComposerOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleSaveComposer(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-white cursor-pointer disabled:opacity-50"
              >
                Save as Draft
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleSaveComposer(true)}
                className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Submit for Acknowledgement
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DETAIL MODAL / DRAWER */}
      {selectedHandover && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-bold font-mono text-slate-900 dark:text-white">
                    {selectedHandover.handoverReference}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded border text-[11px] font-medium ${HANDOVER_STATUS_BADGE[selectedHandover.status]}`}
                  >
                    {selectedHandover.status}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded border text-[11px] font-medium ${HANDOVER_PRIORITY_BADGE[selectedHandover.priority]}`}
                  >
                    {selectedHandover.priority}
                  </span>
                  <span className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                    v{selectedHandover.versionNumber}
                  </span>
                  {selectedHandover.lockedAfterAcknowledgement && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 text-[11px] font-medium">
                      <Lock className="w-3 h-3" />
                      Post-Ack Locked
                    </span>
                  )}
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {selectedHandover.handoverType} · {selectedHandover.sourceDepartment} (
                  {branchNameById(selectedHandover.sourceBranchId)}) -&gt;{' '}
                  {selectedHandover.destinationDepartment} (
                  {branchNameById(selectedHandover.destinationBranchId)})
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                  <span>
                    From <strong>{selectedHandover.sourceStaffName}</strong> ({selectedHandover.sourceStaffRole})
                  </span>
                  <span>-&gt;</span>
                  <span>
                    To <strong>{selectedHandover.receivingStaffName}</strong> ({selectedHandover.receivingStaffRole})
                  </span>
                  {selectedReceiverAvail && !selectedReceiverAvail.available && (
                    <span className="text-rose-600 dark:text-rose-400 font-semibold">
                      [{selectedReceiverAvail.statusLabel}: {selectedReceiverAvail.warnings[0]}]
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedHandoverId(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* Staleness Warning Banner */}
              {selectedStaleness?.isStale && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3 space-y-1 text-amber-900 dark:text-amber-200">
                  <div className="font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    Clinical Context May Be Stale / Outdated ({selectedStaleness.snapshotAgeHours}h old)
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                    {selectedStaleness.reasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                    {selectedStaleness.liveVsSnapshotDifferences.map((d, i) => (
                      <li key={`diff_${i}`}>{d}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Patient Identity Confirmation Gate */}
              {requiresPatientConfirm ? (
                <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Confirm Patient Identity Before Viewing Clinical Handover Context
                      </h3>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        Enter the linked patient code (e.g.{' '}
                        <span className="font-mono font-semibold">
                          {selectedHandover.patientReferenceCode || selectedHandover.patientReferenceId}
                        </span>
                        ) to unlock SBAR clinical notes and point-in-time patient context.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={identityConfirmInput}
                      onChange={(e) => setIdentityConfirmInput(e.target.value)}
                      placeholder="Enter patient code (e.g. SC-2026-1001)..."
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={async () => {
                        setBusyAction(true);
                        setFeedback(null);
                        try {
                          await confirmHandoverPatientIdentityAction({
                            handoverId: selectedHandover.id,
                            enteredIdentifier: identityConfirmInput,
                          });
                          setFeedback({
                            kind: 'success',
                            text: 'Patient identity confirmed for this handover.',
                          });
                        } catch (err) {
                          setFeedback({
                            kind: 'error',
                            text:
                              err instanceof Error
                                ? err.message
                                : 'Patient identity confirmation failed.',
                          });
                        } finally {
                          setBusyAction(false);
                        }
                      }}
                      className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Verify Identity
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {selectedHandover.patientIdentityConfirmation?.verified && (
                    <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-2 flex items-center gap-2 text-[11px] text-emerald-800 dark:text-emerald-300">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        Patient identity confirmed ({selectedHandover.patientIdentityConfirmation.matchedIdentifier}) by{' '}
                        {selectedHandover.patientIdentityConfirmation.confirmedByName}
                      </span>
                    </div>
                  )}

                  {!selectedHandover.operationalOnly && selectedHandover.patientReferenceId && (
                    <PatientSafetyAlertBanner
                      patientId={selectedHandover.patientReferenceId}
                      encounterReference={selectedHandover.handoverReference}
                      contextLabel="Clinical Handover"
                      compact
                    />
                  )}

                  {/* Structured SBAR */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                        <FileText className="w-4 h-4 text-teal-600" />
                        Structured SBAR Summary
                      </h3>
                      {selectedHandover.acknowledgedAt && (
                        <span className="text-[11px] text-teal-700 dark:text-teal-400 font-medium">
                          Acknowledged by {selectedHandover.acknowledgedByName} at{' '}
                          {selectedHandover.acknowledgedAt.slice(0, 16).replace('T', ' ')}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-3">
                        <div className="text-[11px] font-semibold text-slate-500 uppercase">
                          Situation
                        </div>
                        <p className="mt-1 text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                          {selectedHandover.sbar.situation}
                        </p>
                      </div>
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-3">
                        <div className="text-[11px] font-semibold text-slate-500 uppercase">
                          Background
                        </div>
                        <p className="mt-1 text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                          {selectedHandover.sbar.background || '—'}
                        </p>
                      </div>
                      {!selectedHandover.operationalOnly && (
                        <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-3">
                          <div className="text-[11px] font-semibold text-slate-500 uppercase">
                            Assessment
                          </div>
                          <p className="mt-1 text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                            {selectedHandover.sbar.assessment || '—'}
                          </p>
                        </div>
                      )}
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-3">
                        <div className="text-[11px] font-semibold text-slate-500 uppercase">
                          Recommendation
                        </div>
                        <p className="mt-1 text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                          {selectedHandover.sbar.recommendation}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Read-Only Clinical Context Snapshot */}
                  {selectedHandover.clinicalContextSnapshot && !selectedHandover.operationalOnly && (
                    <div className="rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/40 dark:bg-sky-950/20 p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold text-sky-900 dark:text-sky-200">
                          Point-in-Time Read-Only Clinical Snapshot
                        </h3>
                        <span className="text-[10px] font-mono text-sky-700 dark:text-sky-400">
                          Captured {selectedHandover.clinicalContextSnapshot.capturedAt.slice(0, 16).replace('T', ' ')}
                        </span>
                      </div>
                      {selectedHandover.clinicalContextSnapshot.clinicalAlerts.length > 0 && (
                        <div className="text-rose-700 dark:text-rose-300 font-semibold">
                          Alerts: {selectedHandover.clinicalContextSnapshot.clinicalAlerts.join(' | ')}
                        </div>
                      )}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                        <div>
                          <strong>Allergies / ADRs:</strong>{' '}
                          {selectedHandover.clinicalContextSnapshot.allergiesSummary.join(', ') || 'None'}
                        </div>
                        <div>
                          <strong>Latest Vitals:</strong>{' '}
                          {selectedHandover.clinicalContextSnapshot.latestVitalsSummary || 'None'}
                        </div>
                        <div>
                          <strong>Pending Investigations:</strong>{' '}
                          {selectedHandover.clinicalContextSnapshot.pendingInvestigationsSummary.join('; ') || 'None'}
                        </div>
                        <div>
                          <strong>Unverified Reports:</strong>{' '}
                          {selectedHandover.clinicalContextSnapshot.pendingReportsReviewSummary.join('; ') || 'None'}
                        </div>
                        <div>
                          <strong>Active Care Plans:</strong>{' '}
                          {selectedHandover.clinicalContextSnapshot.activeCarePlansSummary.join('; ') || 'None'}
                        </div>
                        <div>
                          <strong>Follow-Ups:</strong>{' '}
                          {selectedHandover.clinicalContextSnapshot.followUpRequirementsSummary.join('; ') || 'None'}
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* Attached Tasks Ownership Table */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ClipboardCheck className="w-4 h-4 text-teal-600" />
                  Attached Tasks &amp; Responsibility Transfer ({selectedHandover.attachedTasks.length})
                </h3>
                {selectedHandover.attachedTasks.length === 0 ? (
                  <div className="text-[11px] text-slate-500">No pending workflow tasks attached.</div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-100 dark:border-slate-800 rounded-lg">
                    {selectedHandover.attachedTasks.map((t) => (
                      <div
                        key={`${t.sourceCollection}:${t.sourceRecordId}`}
                        className="p-2.5 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div>
                          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                            {t.referenceCode}
                          </span>{' '}
                          <span className="text-slate-700 dark:text-slate-300">{t.title}</span>
                          <div className="text-[10px] text-slate-500">
                            Owner: {t.currentResponsibleName || 'Assigned'} · Initial Status:{' '}
                            {t.statusAtAttachment}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded border text-[10px] font-medium ${
                            t.transferredOwnership
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                              : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                          }`}
                        >
                          {t.transferredOwnership ? 'Ownership Transferred' : 'Pending Ack'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Explicit Acknowledgement & Lifecycle Controls */}
              {selectedHandover.status !== 'Completed' &&
                selectedHandover.status !== 'Cancelled' && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50/50 dark:bg-slate-800/30">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Handover Actions &amp; Explicit Responsibility Acceptance
                    </div>

                    {/* Receiver-only Explicit Acknowledgement */}
                    {(selectedHandover.status === 'Submitted' ||
                      selectedHandover.status === 'Awaiting Acknowledgement' ||
                      selectedHandover.status === 'Clarification Requested') && (
                      <div className="space-y-2">
                        {currentUid === selectedHandover.receivingStaffUid ? (
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={ackNotesInput}
                              onChange={(e) => setAckNotesInput(e.target.value)}
                              placeholder="Optional acknowledgement confirmation note..."
                              className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                            />
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={async () => {
                                setBusyAction(true);
                                setFeedback(null);
                                try {
                                  await acknowledgeHandoverAction({
                                    handoverId: selectedHandover.id,
                                    acknowledgementNotes: ackNotesInput,
                                  });
                                  setFeedback({
                                    kind: 'success',
                                    text: `Explicitly acknowledged ${selectedHandover.handoverReference} and transferred attached workflow tasks.`,
                                  });
                                } catch (err) {
                                  setFeedback({
                                    kind: 'error',
                                    text:
                                      err instanceof Error
                                        ? err.message
                                        : 'Acknowledgement failed.',
                                  });
                                } finally {
                                  setBusyAction(false);
                                }
                              }}
                              className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Explicitly Acknowledge Responsibility
                            </button>
                          </div>
                        ) : (
                          <div className="text-[11px] text-amber-700 dark:text-amber-300">
                            Only assigned receiving staff ({selectedHandover.receivingStaffName}) may explicitly acknowledge this handover.
                          </div>
                        )}
                      </div>
                    )}

                    {/* Action Toolbar */}
                    <div className="flex flex-wrap items-center gap-2">
                      {!selectedHandover.lockedAfterAcknowledgement &&
                        (currentUid === selectedHandover.sourceStaffUid ||
                          currentUid === selectedHandover.createdByUid ||
                          currentUser?.role === 'Admin') && (
                          <button
                            type="button"
                            onClick={() => openPreAckEditComposer(selectedHandover)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-medium cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Edit Pre-Ack / Submit Draft
                          </button>
                        )}

                      {selectedHandover.lockedAfterAcknowledgement && (
                        <button
                          type="button"
                          onClick={() => {
                            setAmendmentReason('');
                            setAmendmentPriority(selectedHandover.priority);
                            setAmendmentSbar({ ...selectedHandover.sbar });
                            setShowAmendmentForm((v) => !v);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-semibold cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          Record Versioned Amendment
                        </button>
                      )}

                      {(selectedHandover.status === 'Awaiting Acknowledgement' ||
                        selectedHandover.status === 'Submitted') &&
                        (currentUid === selectedHandover.receivingStaffUid ||
                          currentUser?.role === 'Admin') && (
                          <button
                            type="button"
                            onClick={() => {
                              setReassignMode('reject');
                              setReassignReasonInput('');
                            }}
                            className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-medium cursor-pointer"
                          >
                            Reject Back to Draft
                          </button>
                        )}

                      {(currentUser?.role === 'Admin' ||
                        currentUser?.role === 'Doctor' ||
                        currentUid === selectedHandover.sourceStaffUid ||
                        currentUid === selectedHandover.receivingStaffUid) && (
                        <button
                          type="button"
                          onClick={() => {
                            setReassignMode('reassign');
                            setReassignReasonInput('');
                            setReassignTargetUid('');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-medium cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Reassign Receiver
                        </button>
                      )}

                      {selectedHandover.status === 'Acknowledged' &&
                        (currentUid === selectedHandover.receivingStaffUid ||
                          currentUser?.role === 'Admin') && (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={async () => {
                              setBusyAction(true);
                              try {
                                await transitionHandoverStatusAction({
                                  handoverId: selectedHandover.id,
                                  nextStatus: 'In Progress',
                                });
                              } catch (err) {
                                setFeedback({
                                  kind: 'error',
                                  text:
                                    err instanceof Error
                                      ? err.message
                                      : 'Could not update status.',
                                });
                              } finally {
                                setBusyAction(false);
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
                          >
                            Mark In Progress
                          </button>
                        )}

                      {(selectedHandover.status === 'Acknowledged' ||
                        selectedHandover.status === 'In Progress') &&
                        (currentUid === selectedHandover.receivingStaffUid ||
                          currentUser?.role === 'Admin' ||
                          currentUser?.role === 'Doctor') && (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={completionNotesInput}
                              onChange={(e) => setCompletionNotesInput(e.target.value)}
                              placeholder="Completion summary..."
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                            />
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={async () => {
                                setBusyAction(true);
                                try {
                                  await transitionHandoverStatusAction({
                                    handoverId: selectedHandover.id,
                                    nextStatus: 'Completed',
                                    notes: completionNotesInput,
                                  });
                                } catch (err) {
                                  setFeedback({
                                    kind: 'error',
                                    text:
                                      err instanceof Error
                                        ? err.message
                                        : 'Could not complete handover.',
                                  });
                                } finally {
                                  setBusyAction(false);
                                }
                              }}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                            >
                              Complete Handover
                            </button>
                          </div>
                        )}

                      {(currentUid === selectedHandover.sourceStaffUid ||
                        currentUid === selectedHandover.createdByUid ||
                        currentUser?.role === 'Admin' ||
                        currentUser?.role === 'Doctor') && (
                        <button
                          type="button"
                          onClick={() => setShowCancelForm((v) => !v)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          Cancel Handover
                        </button>
                      )}
                    </div>

                    {/* Reject / Reassign Panel */}
                    {reassignMode !== 'none' && (
                      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 space-y-2">
                        <div className="font-semibold">
                          {reassignMode === 'reassign'
                            ? 'Reassign Handover Responsibility'
                            : 'Reject Handover Back to Draft'}
                        </div>
                        {reassignMode === 'reassign' && (
                          <select
                            value={reassignTargetUid}
                            onChange={(e) => setReassignTargetUid(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                          >
                            <option value="">Select replacement receiving staff...</option>
                            {staff
                              .filter(
                                (s) =>
                                  s.status === 'On Duty' &&
                                  s.role !== 'Accountant' &&
                                  (s.uid || s.id) !== selectedHandover.sourceStaffUid
                              )
                              .map((s) => (
                                <option key={s.id} value={s.uid || s.id}>
                                  {s.name} ({s.role})
                                </option>
                              ))}
                          </select>
                        )}
                        <input
                          type="text"
                          value={reassignReasonInput}
                          onChange={(e) => setReassignReasonInput(e.target.value)}
                          placeholder="Mandatory reason (at least 5 characters)..."
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setReassignMode('none')}
                            className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                          >
                            Close
                          </button>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={async () => {
                              setBusyAction(true);
                              try {
                                await reassignOrRejectHandoverAction({
                                  handoverId: selectedHandover.id,
                                  mode: reassignMode,
                                  reason: reassignReasonInput,
                                  newReceivingStaffUid: reassignTargetUid,
                                });
                                setReassignMode('none');
                              } catch (err) {
                                setFeedback({
                                  kind: 'error',
                                  text:
                                    err instanceof Error
                                      ? err.message
                                      : 'Operation failed.',
                                });
                              } finally {
                                setBusyAction(false);
                              }
                            }}
                            className="px-3 py-1 rounded bg-teal-600 text-white font-semibold cursor-pointer"
                          >
                            Confirm {reassignMode === 'reassign' ? 'Reassignment' : 'Rejection'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Cancel Panel */}
                    {showCancelForm && (
                      <div className="rounded-lg border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-950 p-3 flex items-center gap-2">
                        <input
                          type="text"
                          value={cancelReasonInput}
                          onChange={(e) => setCancelReasonInput(e.target.value)}
                          placeholder="Mandatory cancellation reason (min 5 chars)..."
                          className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={async () => {
                            setBusyAction(true);
                            try {
                              await transitionHandoverStatusAction({
                                handoverId: selectedHandover.id,
                                nextStatus: 'Cancelled',
                                notes: cancelReasonInput,
                              });
                              setShowCancelForm(false);
                            } catch (err) {
                              setFeedback({
                                kind: 'error',
                                text:
                                  err instanceof Error
                                    ? err.message
                                    : 'Cancellation failed.',
                              });
                            } finally {
                              setBusyAction(false);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
                        >
                          Confirm Cancel
                        </button>
                      </div>
                    )}

                    {/* Post-Acknowledgement Versioned Amendment Panel */}
                    {showAmendmentForm && (
                      <div className="rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-950 p-3 space-y-2.5">
                        <div className="font-semibold text-indigo-800 dark:text-indigo-300">
                          Post-Acknowledgement Versioned Amendment (preserves v{selectedHandover.versionNumber} &amp; original submitted snapshot)
                        </div>
                        <input
                          type="text"
                          value={amendmentReason}
                          onChange={(e) => setAmendmentReason(e.target.value)}
                          placeholder="Mandatory amendment reason (min 5 chars)..."
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          <textarea
                            rows={2}
                            value={amendmentSbar.situation}
                            onChange={(e) =>
                              setAmendmentSbar({ ...amendmentSbar, situation: e.target.value })
                            }
                            placeholder="Amended Situation..."
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                          <textarea
                            rows={2}
                            value={amendmentSbar.recommendation}
                            onChange={(e) =>
                              setAmendmentSbar({
                                ...amendmentSbar,
                                recommendation: e.target.value,
                              })
                            }
                            placeholder="Amended Recommendation..."
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowAmendmentForm(false)}
                            className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={async () => {
                              setBusyAction(true);
                              try {
                                await amendAcknowledgedHandoverAction({
                                  handoverId: selectedHandover.id,
                                  reason: amendmentReason,
                                  updatedSbar: amendmentSbar,
                                  updatedPriority: amendmentPriority,
                                });
                                setShowAmendmentForm(false);
                              } catch (err) {
                                setFeedback({
                                  kind: 'error',
                                  text:
                                    err instanceof Error
                                      ? err.message
                                      : 'Amendment failed.',
                                });
                              } finally {
                                setBusyAction(false);
                              }
                            }}
                            className="px-3 py-1 rounded bg-indigo-600 text-white font-semibold cursor-pointer"
                          >
                            Save Versioned Amendment
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

              {/* Clarifications Thread */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-violet-600" />
                  Clarifications ({selectedHandover.clarifications.length})
                </h3>
                {selectedHandover.clarifications.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-2.5 space-y-1 text-[11px]"
                  >
                    <div>
                      <strong>{c.requestedByName}:</strong> {c.question}
                    </div>
                    {c.responseText ? (
                      <div className="text-teal-700 dark:text-teal-300">
                        <strong>{c.respondedByName}:</strong> {c.responseText}
                      </div>
                    ) : (
                      <div className="text-amber-600 dark:text-amber-400">
                        Awaiting clarification response from source team
                      </div>
                    )}
                  </div>
                ))}

                {(selectedHandover.status === 'Awaiting Acknowledgement' ||
                  selectedHandover.status === 'Submitted') &&
                  (currentUid === selectedHandover.receivingStaffUid ||
                    currentUser?.role === 'Admin') && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={clarificationQuestionInput}
                        onChange={(e) => setClarificationQuestionInput(e.target.value)}
                        placeholder="Request clarification before accepting responsibility..."
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={async () => {
                          setBusyAction(true);
                          try {
                            await requestHandoverClarificationAction({
                              handoverId: selectedHandover.id,
                              question: clarificationQuestionInput,
                            });
                            setClarificationQuestionInput('');
                          } catch (err) {
                            setFeedback({
                              kind: 'error',
                              text:
                                err instanceof Error
                                  ? err.message
                                  : 'Clarification request failed.',
                            });
                          } finally {
                            setBusyAction(false);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-violet-600 text-white font-semibold cursor-pointer"
                      >
                        Request Clarification
                      </button>
                    </div>
                  )}

                {selectedHandover.status === 'Clarification Requested' &&
                  (currentUid === selectedHandover.sourceStaffUid ||
                    currentUid === selectedHandover.createdByUid ||
                    currentUser?.role === 'Doctor' ||
                    currentUser?.role === 'Admin') && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={clarificationReplyInput}
                        onChange={(e) => setClarificationReplyInput(e.target.value)}
                        placeholder="Respond to receiving clinician clarification..."
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={async () => {
                          setBusyAction(true);
                          try {
                            await respondHandoverClarificationAction({
                              handoverId: selectedHandover.id,
                              responseText: clarificationReplyInput,
                            });
                            setClarificationReplyInput('');
                          } catch (err) {
                            setFeedback({
                              kind: 'error',
                              text:
                                err instanceof Error
                                  ? err.message
                                  : 'Response failed.',
                            });
                          } finally {
                            setBusyAction(false);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
                      >
                        Send Clarification Reply
                      </button>
                    </div>
                  )}
              </div>

              {/* Immutable Submitted Snapshot & Version Amendments */}
              {(selectedHandover.submittedSnapshot || selectedHandover.amendments.length > 0) && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                    Submitted Snapshot &amp; Version History
                  </h3>
                  {selectedHandover.submittedSnapshot && (
                    <div className="rounded-lg bg-slate-50 dark:bg-slate-800/40 p-2.5 text-[11px] space-y-1">
                      <div className="font-semibold text-slate-700 dark:text-slate-300">
                        Immutable Initial Submission ({selectedHandover.submittedSnapshot.submittedAt.slice(0, 16).replace('T', ' ')})
                      </div>
                      <div className="text-slate-600 dark:text-slate-400">
                        Situation: {selectedHandover.submittedSnapshot.sbar.situation} | Recommendation:{' '}
                        {selectedHandover.submittedSnapshot.sbar.recommendation}
                      </div>
                    </div>
                  )}
                  {selectedHandover.amendments.map((am) => (
                    <div
                      key={am.versionNumber}
                      className="rounded-lg border border-indigo-100 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-2.5 text-[11px] space-y-0.5"
                    >
                      <div className="font-semibold text-indigo-800 dark:text-indigo-300">
                        v{am.versionNumber} Amended by {am.amendedByName} — Reason: {am.reason}
                      </div>
                      <div className="text-slate-600 dark:text-slate-400">
                        Updated Situation: {am.updatedSbar.situation} | Recommendation:{' '}
                        {am.updatedSbar.recommendation}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Audit Trail */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <History className="w-4 h-4 text-slate-500" />
                  Audit Trail ({selectedHandover.auditHistory.length})
                </h3>
                <div className="space-y-1.5 max-h-44 overflow-y-auto text-[11px]">
                  {selectedHandover.auditHistory
                    .slice()
                    .reverse()
                    .map((aud) => (
                      <div
                        key={aud.id}
                        className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-800/60 pb-1.5"
                      >
                        <div>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {aud.action}
                          </span>{' '}
                          — <span className="text-slate-600 dark:text-slate-400">{aud.details}</span>
                          <div className="text-[10px] text-slate-400">
                            {aud.actorName} ({aud.actorRole})
                          </div>
                        </div>
                        <span className="font-mono text-[10px] text-slate-400 whitespace-nowrap">
                          {aud.timestamp.slice(0, 16).replace('T', ' ')}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
