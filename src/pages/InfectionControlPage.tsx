import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import {
  CleaningAreaType,
  CleaningCategory,
  CleaningFrequency,
  CleaningTaskRecord,
  EquipmentDisinfectionMethod,
  HandHygieneObservationCategory,
  HandHygieneObservationRecord,
  HandHygieneOutcome,
  HandHygieneShift,
  InfectionControlAuditRecord,
  InfectionControlIncidentRecord,
  InfectionControlPolicyRecord,
  IpcAuditChecklistCategory,
  IpcAuditChecklistItem,
  IpcAuditMode,
  IpcCorrectiveActionRecord,
  IpcCorrectiveActionSourceType,
  IpcIncidentCategory,
  IpcIncidentSeverity,
  IpcPolicyCategory,
  IpcTrainingCategory,
  StaffIpcTrainingRecord,
} from '../types/clinic';
import {
  CLEANING_AREA_TYPES,
  CLEANING_CATEGORIES,
  CLEANING_FREQUENCIES,
  DEFAULT_IPC_NON_CERTIFICATION_DISCLAIMER,
  DEFAULT_STERILITY_DISCLAIMER,
  EQUIPMENT_DISINFECTION_METHODS,
  HAND_HYGIENE_CATEGORIES,
  HAND_HYGIENE_SHIFTS,
  IPC_AUDIT_CHECKLIST_CATEGORIES,
  IPC_INCIDENT_CATEGORIES,
  IPC_INCIDENT_SEVERITIES,
  IPC_POLICY_CATEGORIES,
  IPC_TRAINING_CATEGORIES,
  canRoleAcknowledgeIpcTraining,
  canRoleCloseIpcIncident,
  canRoleConductIpcAudit,
  canRoleConfigureCleaningSchedules,
  canRoleConfigureIpcPolicies,
  canRoleLogEquipmentDisinfection,
  canRoleLogHandHygieneObservation,
  canRoleManageIpcAudits,
  canRoleManageIpcCorrectiveActions,
  canRoleManageStaffIpcTraining,
  canRolePublishIpcPolicies,
  canRoleReportIpcIncident,
  canRoleReviewIpcIncident,
  canRoleVerifyCleaningTask,
  canRoleVerifyEquipmentDisinfection,
  canRoleVerifyIpcAudit,
  canRoleVerifyIpcCorrectiveAction,
  canRoleViewIpcExpenses,
  canRoleViewRestrictedIncidentDetails,
  computeAuditChecklistScore,
  isCleaningTaskOverdue,
  isTrainingRefresherDueOrOverdue,
} from '../lib/infectionControl';
import { canStaffAccessBranch } from '../lib/branchIsolation';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  GraduationCap,
  Hand,
  History,
  IndianRupee,
  Info,
  Loader2,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldPlus,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';

type InfectionControlTab =
  | 'dashboard'
  | 'policies'
  | 'handHygiene'
  | 'cleaning'
  | 'equipment'
  | 'incidentsAudits'
  | 'actionsTraining';

function formatRupeesFromPaise(paise: number): string {
  const rupees = (paise || 0) / 100;
  return `₹${rupees.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function getPolicyStatusBadge(policy: InfectionControlPolicyRecord): string {
  if (policy.status === 'Published' && policy.active) {
    return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300';
  }
  if (policy.status === 'Pending Approval') {
    return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300';
  }
  if (policy.status === 'Inactive') {
    return 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
  }
  return 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300';
}

function getHandHygieneBadge(outcome: HandHygieneOutcome): string {
  switch (outcome) {
    case 'Compliant':
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300';
    case 'Non-Compliant':
      return 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300';
    case 'Not Observed':
    default:
      return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
  }
}

function getCleaningTaskBadge(task: CleaningTaskRecord, todayStr: string): { label: string; cls: string } {
  if (task.verified) {
    return {
      label: `${task.status} & Verified`,
      cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
    };
  }
  if (task.status === 'Due' && isCleaningTaskOverdue(task, todayStr)) {
    return {
      label: 'Due (Overdue)',
      cls: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
    };
  }
  switch (task.status) {
    case 'Due':
      return {
        label: 'Due',
        cls: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
      };
    case 'Completed':
      return {
        label: 'Completed (Awaiting Verify)',
        cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
      };
    case 'Delayed':
      return {
        label: 'Delayed',
        cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
      };
    case 'Missed':
    case 'Incomplete':
    default:
      return {
        label: task.status || 'Due',
        cls: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
      };
  }
}

function getSeverityBadge(severity: IpcIncidentSeverity): string {
  switch (severity) {
    case 'Critical':
      return 'bg-rose-600 text-white';
    case 'High':
      return 'bg-amber-500 text-white';
    case 'Medium':
      return 'bg-sky-600 text-white';
    case 'Low':
    default:
      return 'bg-slate-500 text-white';
  }
}

function getIncidentStatusBadge(status: InfectionControlIncidentRecord['status']): string {
  switch (status) {
    case 'Reported':
      return 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300';
    case 'Under Review':
      return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300';
    case 'Action Required':
      return 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300';
    case 'Resolved':
      return 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300';
    case 'Closed':
    default:
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300';
  }
}

function getAuditBadge(status: InfectionControlAuditRecord['status']): string {
  switch (status) {
    case 'Scheduled':
      return 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300';
    case 'In Progress':
      return 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300';
    case 'Completed':
      return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300';
    case 'Verified':
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300';
    case 'Cancelled':
    default:
      return 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
  }
}

function getActionBadge(status: IpcCorrectiveActionRecord['status']): string {
  switch (status) {
    case 'Pending':
      return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
    case 'In Progress':
      return 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300';
    case 'Completed':
      return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300';
    case 'Verified':
    default:
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300';
  }
}

export const InfectionControlPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { language } = useLanguage();
  const {
    canPerform,
    isSyncing,
    branches,
    activeBranchId,
    staff,
    clinicAssets,
    ipcPolicies,
    ipcHandHygieneObservations,
    ipcCleaningSchedules,
    ipcCleaningTasks,
    ipcEquipmentDisinfections,
    ipcIncidents,
    ipcCorrectiveActions,
    ipcStaffTraining,
    ipcAudits,
    createIpcPolicy,
    reviseIpcPolicy,
    publishIpcPolicy,
    toggleIpcPolicyActive,
    recordHandHygieneObservation,
    addHandHygieneGuidance,
    createCleaningSchedule,
    generateCleaningTask,
    completeCleaningTask,
    flagCleaningTaskMissed,
    verifyCleaningTask,
    recordEquipmentDisinfection,
    verifyEquipmentDisinfection,
    reportIpcIncident,
    transitionIpcIncidentStatus,
    createIpcCorrectiveAction,
    updateIpcCorrectiveActionStatus,
    recordStaffIpcTraining,
    acknowledgeStaffIpcTraining,
    createIpcAudit,
    submitIpcAuditFindings,
    verifyIpcAuditSnapshot,
    cancelIpcAudit,
    getInfectionControlDashboardMetrics,
  } = useData();

  const todayStr = new Date().toISOString().slice(0, 10);
  const nowTimeStr = new Date().toISOString().slice(11, 16);

  const actorContext = useMemo(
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

  const accessibleBranches = useMemo(() => {
    if (!currentUser) return [];
    return branches.filter((b) =>
      canStaffAccessBranch(
        { role: currentUser.role, branchId: currentUser.branchId, branchIds: currentUser.branchIds },
        b.id
      )
    );
  }, [branches, currentUser]);

  const [selectedBranchId, setSelectedBranchId] = useState<string>(() => {
    if (activeBranchId && activeBranchId !== 'ALL') return activeBranchId;
    return 'ALL';
  });

  const effectiveWriteBranchId = useMemo(() => {
    if (selectedBranchId !== 'ALL') return selectedBranchId;
    return accessibleBranches[0]?.id || 'branch-main';
  }, [selectedBranchId, accessibleBranches]);

  const [activeTab, setActiveTab] = useState<InfectionControlTab>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  // Modals / sub-states
  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<InfectionControlPolicyRecord | null>(null);
  const [policyHistoryTarget, setPolicyHistoryTarget] =
    useState<InfectionControlPolicyRecord | null>(null);

  const [hhModalOpen, setHhModalOpen] = useState(false);
  const [hhGuidanceTarget, setHhGuidanceTarget] =
    useState<HandHygieneObservationRecord | null>(null);

  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [taskFlagTarget, setTaskFlagTarget] = useState<CleaningTaskRecord | null>(null);

  const [equipmentModalOpen, setEquipmentModalOpen] = useState(false);
  const [selectedAssetHistoryId, setSelectedAssetHistoryId] = useState<string>('ALL');

  const [incidentModalOpen, setIncidentModalOpen] = useState(false);
  const [incidentReviewTarget, setIncidentReviewTarget] =
    useState<InfectionControlIncidentRecord | null>(null);

  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [auditFindingsTarget, setAuditFindingsTarget] =
    useState<InfectionControlAuditRecord | null>(null);

  const [actionModalOpen, setActionModalOpen] = useState(false);
  const [actionPrefillSource, setActionPrefillSource] = useState<{
    sourceType: IpcCorrectiveActionSourceType;
    sourceId: string;
    sourceCode: string;
    department: string;
    branchId: string;
  } | null>(null);
  const [actionUpdateTarget, setActionUpdateTarget] =
    useState<IpcCorrectiveActionRecord | null>(null);

  const [trainingModalOpen, setTrainingModalOpen] = useState(false);

  // Filters
  const [hhShiftFilter, setHhShiftFilter] = useState<'ALL' | HandHygieneShift>('ALL');
  const [hhOutcomeFilter, setHhOutcomeFilter] = useState<'ALL' | HandHygieneOutcome>('ALL');
  const [taskStatusFilter, setTaskStatusFilter] = useState<'ALL' | 'Due' | 'Overdue' | 'Completed' | 'Verified'>('ALL');
  const [incidentsAuditsSubTab, setIncidentsAuditsSubTab] = useState<'incidents' | 'audits'>('incidents');

  // Form states — Policies
  const [policyForm, setPolicyForm] = useState({
    title: '',
    category: 'Hand Hygiene' as IpcPolicyCategory,
    instructions: '',
    effectiveDate: todayStr,
    reviewDate: new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10),
    changeSummary: '',
  });

  // Form states — Hand Hygiene
  const [hhForm, setHhForm] = useState({
    department: currentUser?.role === 'Pharmacist' ? 'Pharmacy' : 'General OPD',
    areaOrLocation: currentUser?.role === 'Pharmacist' ? 'Pharmacy Dispensing Counter' : 'Consultation Room 1',
    observationDate: todayStr,
    observationTime: nowTimeStr,
    shift: 'Morning' as HandHygieneShift,
    observationCategory: 'Before Patient Contact' as HandHygieneObservationCategory,
    outcome: 'Compliant' as HandHygieneOutcome,
    responsibleStaffUid: '',
    observationNotes: '',
    correctiveGuidance: '',
  });
  const [hhGuidanceInput, setHhGuidanceInput] = useState('');

  // Form states — Cleaning Schedule & Task Flag
  const [scheduleForm, setScheduleForm] = useState({
    department: currentUser?.role === 'Pharmacist' ? 'Pharmacy' : 'General OPD',
    areaType: (currentUser?.role === 'Pharmacist' ? 'Pharmacy Area' : 'Consultation Room') as CleaningAreaType,
    areaOrEquipmentName: '',
    cleaningCategory: 'Routine Surface Cleaning' as CleaningCategory,
    frequency: 'Daily' as CleaningFrequency,
    customIntervalDays: 3,
    assignedStaffUid: '',
    nextDueDate: todayStr,
    instructions: '',
  });
  const [taskFlagForm, setTaskFlagForm] = useState({
    status: 'Missed' as 'Missed' | 'Incomplete' | 'Delayed',
    reason: '',
  });

  // Form states — Equipment Disinfection
  const [eqForm, setEqForm] = useState({
    assetId: '',
    disinfectionMethod: 'Autoclave Cycle (Internal Log)' as EquipmentDisinfectionMethod,
    activityDate: todayStr,
    activityTime: nowTimeStr,
    conditionObserved: 'Normal' as 'Normal' | 'Defect / Contamination Concern',
    defectNotes: '',
    supplyCostRupees: '',
  });

  // Form states — Incident
  const [incForm, setIncForm] = useState({
    department: currentUser?.role === 'Pharmacist' ? 'Pharmacy' : 'General OPD',
    roomOrArea: '',
    category: 'Environmental Hygiene Breach' as IpcIncidentCategory,
    severity: 'Medium' as IpcIncidentSeverity,
    incidentDate: todayStr,
    incidentTime: nowTimeStr,
    title: '',
    description: '',
    immediateAction: '',
    restrictedSensitiveSummary: '',
    linkedEquipmentAssetId: '',
    expenseRupees: '',
  });
  const [incReviewForm, setIncReviewForm] = useState({
    nextStatus: 'Under Review' as InfectionControlIncidentRecord['status'],
    reviewerUid: '',
    followUpNotes: '',
    resolutionNotes: '',
    expenseRupees: '',
  });

  // Form states — Audit
  const [auditForm, setAuditForm] = useState({
    department: 'General OPD',
    title: '',
    auditMode: 'Scheduled' as IpcAuditMode,
    scheduledDate: todayStr,
    auditorUid: '',
    itemsText:
      'Hand Hygiene|Alcohol-based hand rub stocked at clinical rooms|true\nEnvironmental Cleaning|High-touch clinical surfaces logged per daily schedule|true\nEquipment Disinfection|Reusable equipment disinfection cycles verified prior to use|true\nWaste Segregation|Biomedical waste bins lined and closed cleanly|true\nPPE & Supply Readiness|Gloves, masks, and spill kit accessible in OPD & procedure room|true',
  });
  const [auditFindingsState, setAuditFindingsState] = useState<{
    checklistItems: IpcAuditChecklistItem[];
    observations: string;
    findingsSummary: string;
    evidenceKeysText: string;
    expenseRupees: string;
  }>({
    checklistItems: [],
    observations: '',
    findingsSummary: '',
    evidenceKeysText: '',
    expenseRupees: '',
  });

  // Form states — Corrective Action
  const [actionForm, setActionForm] = useState({
    department: 'General OPD',
    sourceType: 'Incident' as IpcCorrectiveActionSourceType,
    sourceId: '',
    sourceCode: '',
    title: '',
    description: '',
    priority: 'Medium' as IpcIncidentSeverity,
    assignedToUid: '',
    targetDate: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    expenseRupees: '',
  });
  const [actionUpdateForm, setActionUpdateForm] = useState({
    nextStatus: 'In Progress' as IpcCorrectiveActionRecord['status'],
    notes: '',
    evidenceKeysText: '',
    expenseRupees: '',
  });

  // Form states — Staff Training
  const [trainingForm, setTrainingForm] = useState({
    staffUid: '',
    topicTitle: '',
    trainingCategory: 'Hand Hygiene & Five Moments' as IpcTrainingCategory,
    sessionDate: todayStr,
    refresherCycleDays: 180,
    trainerName: currentUser?.name || '',
    deliveryMode: 'In-Person Session' as StaffIpcTrainingRecord['deliveryMode'],
    completed: true,
    notes: '',
    expenseRupees: '',
  });

  if (!canPerform('infectionControl', 'view')) {
    return (
      <div className="max-w-lg mx-auto mt-12 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-2xl p-8 text-center space-y-3">
        <ShieldAlert className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Infection Prevention &amp; Control Access Restricted
        </h2>
        <p className="text-xs text-slate-500">
          Your role ({currentUser?.role || 'Unknown'}) does not have permission to access this module.
        </p>
      </div>
    );
  }

  const showSuccess = (msg: string) => setFeedbackBanner({ type: 'success', message: msg });
  const showError = (err: unknown) =>
    setFeedbackBanner({
      type: 'error',
      message: (err as Error)?.message || 'Unable to complete the infection control action.',
    });

  const branchNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of branches) map.set(b.id, b.name);
    return map;
  }, [branches]);

  const filterBranchAndSearch = <T extends { branchId: string }>(
    list: T[],
    textFn: (item: T) => string
  ): T[] => {
    const q = searchQuery.trim().toLowerCase();
    return list.filter((item) => {
      if (selectedBranchId !== 'ALL' && item.branchId !== selectedBranchId) return false;
      if (
        currentUser &&
        !canStaffAccessBranch(
          {
            role: currentUser.role,
            branchId: currentUser.branchId,
            branchIds: currentUser.branchIds,
          },
          item.branchId
        )
      ) {
        return false;
      }
      if (!q) return true;
      return textFn(item).toLowerCase().includes(q);
    });
  };

  const metrics = useMemo(
    () =>
      getInfectionControlDashboardMetrics({
        branchScope: selectedBranchId,
        referenceDate: todayStr,
      }),
    [getInfectionControlDashboardMetrics, selectedBranchId, todayStr]
  );

  const branchStaffOptions = useMemo(() => {
    return staff.filter(
      (s) =>
        s.employmentStatus !== 'Inactive' &&
        s.status !== 'Inactive' &&
        s.role !== 'Accountant' &&
        canStaffAccessBranch(
          { role: s.role, branchId: s.branchId, branchIds: s.branchIds },
          effectiveWriteBranchId
        )
    );
  }, [staff, effectiveWriteBranchId]);

  const branchAssets = useMemo(() => {
    return clinicAssets.filter(
      (a) =>
        a.branchId === effectiveWriteBranchId &&
        a.operationalStatus !== 'Retired' &&
        a.operationalStatus !== 'Disposed'
    );
  }, [clinicAssets, effectiveWriteBranchId]);

  const filteredPolicies = useMemo(
    () =>
      filterBranchAndSearch(
        ipcPolicies,
        (p) => `${p.policyCode} ${p.title} ${p.category} ${p.instructions}`
      ),
    [ipcPolicies, selectedBranchId, searchQuery, currentUser]
  );

  const filteredHandHygiene = useMemo(
    () =>
      filterBranchAndSearch(
        ipcHandHygieneObservations,
        (o) =>
          `${o.observationCode} ${o.department} ${o.areaOrLocation} ${o.observationCategory} ${
            o.responsibleStaffName || ''
          } ${o.correctiveGuidance || ''}`
      ).filter(
        (o) =>
          (hhShiftFilter === 'ALL' || o.shift === hhShiftFilter) &&
          (hhOutcomeFilter === 'ALL' || o.outcome === hhOutcomeFilter)
      ),
    [
      ipcHandHygieneObservations,
      selectedBranchId,
      searchQuery,
      currentUser,
      hhShiftFilter,
      hhOutcomeFilter,
    ]
  );

  const filteredSchedules = useMemo(
    () =>
      filterBranchAndSearch(
        ipcCleaningSchedules,
        (s) => `${s.scheduleCode} ${s.department} ${s.areaOrEquipmentName} ${s.assignedStaffName}`
      ),
    [ipcCleaningSchedules, selectedBranchId, searchQuery, currentUser]
  );

  const filteredTasks = useMemo(
    () =>
      filterBranchAndSearch(
        ipcCleaningTasks as any[],
        (t: any) => `${t.taskCode || ''} ${t.department || ''} ${t.areaOrEquipmentName || ''} ${t.assignedStaffName || ''}`
      ).filter((t: any) => {
        if (taskStatusFilter === 'ALL') return true;
        if (taskStatusFilter === 'Overdue') return isCleaningTaskOverdue(t, todayStr);
        if (taskStatusFilter === 'Verified') return t.verified;
        return t.status === taskStatusFilter;
      }),
    [ipcCleaningTasks, selectedBranchId, searchQuery, currentUser, taskStatusFilter, todayStr]
  );

  const filteredEquipmentDisinfections = useMemo(
    () =>
      filterBranchAndSearch(
        ipcEquipmentDisinfections,
        (e) =>
          `${e.disinfectionCode} ${e.assetCode} ${e.assetName} ${e.department} ${
            e.disinfectionMethod
          } ${e.linkedMaintenanceRequestCode || ''}`
      ).filter((e) => selectedAssetHistoryId === 'ALL' || e.assetId === selectedAssetHistoryId),
    [
      ipcEquipmentDisinfections,
      selectedBranchId,
      searchQuery,
      currentUser,
      selectedAssetHistoryId,
    ]
  );

  const filteredIncidents = useMemo(
    () =>
      filterBranchAndSearch(
        ipcIncidents as any[],
        (i: any) =>
          `${i.incidentCode || ''} ${i.title || ''} ${i.category || ''} ${i.department || ''} ${i.roomOrArea || ''} ${i.description || ''}`
      ),
    [ipcIncidents, selectedBranchId, searchQuery, currentUser]
  );

  const filteredAudits = useMemo(
    () =>
      filterBranchAndSearch(
        ipcAudits,
        (a) => `${a.auditCode} ${a.title} ${a.department} ${a.auditorName}`
      ),
    [ipcAudits, selectedBranchId, searchQuery, currentUser]
  );

  const filteredCorrectiveActions = useMemo(
    () =>
      filterBranchAndSearch(
        ipcCorrectiveActions,
        (c) => `${c.actionCode} ${c.sourceCode} ${c.title} ${c.department} ${c.assignedToName}`
      ),
    [ipcCorrectiveActions, selectedBranchId, searchQuery, currentUser]
  );

  const filteredStaffTraining = useMemo(
    () =>
      filterBranchAndSearch(
        ipcStaffTraining,
        (t) => `${t.trainingCode} ${t.staffName} ${t.topicTitle} ${t.trainingCategory} ${t.trainerName}`
      ),
    [ipcStaffTraining, selectedBranchId, searchQuery, currentUser]
  );

  const canConfigurePolicies = canRoleConfigureIpcPolicies(currentUser?.role);
  const canPublishPolicies = canRolePublishIpcPolicies(currentUser?.role);
  const canVerifyCleaning = canRoleVerifyCleaningTask(currentUser?.role);
  const canVerifyEquipment = canRoleVerifyEquipmentDisinfection(currentUser?.role);
  const canReviewIncidents = canRoleReviewIpcIncident(currentUser?.role);
  const canCloseIncidents = canRoleCloseIpcIncident(currentUser?.role);
  const canViewRestrictedNotes = canRoleViewRestrictedIncidentDetails(currentUser?.role);
  const canManageAudits = canRoleManageIpcAudits(currentUser?.role);
  const canVerifyAudits = canRoleVerifyIpcAudit(currentUser?.role);
  const canManageActions = canRoleManageIpcCorrectiveActions(currentUser?.role);
  const canVerifyActions = canRoleVerifyIpcCorrectiveAction(currentUser?.role);
  const canManageTraining = canRoleManageStaffIpcTraining(currentUser?.role);
  const canViewExpenses = canRoleViewIpcExpenses(currentUser?.role);
  const isReadOnlyAccountant = currentUser?.role === 'Accountant';

  // Action Handlers
  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsBusy(true);
    try {
      if (editingPolicy) {
        const updated = await reviseIpcPolicy({
          policyId: editingPolicy.id,
          title: policyForm.title,
          category: policyForm.category,
          instructions: policyForm.instructions,
          effectiveDate: policyForm.effectiveDate,
          reviewDate: policyForm.reviewDate,
          changeSummary: policyForm.changeSummary,
        });
        showSuccess(`Revised policy ${updated.policyCode} to v${updated.versionNumber} (awaiting Admin publication).`);
      } else {
        const created = await createIpcPolicy({
          branchId: effectiveWriteBranchId,
          title: policyForm.title,
          category: policyForm.category,
          instructions: policyForm.instructions,
          effectiveDate: policyForm.effectiveDate,
          reviewDate: policyForm.reviewDate,
        });
        showSuccess(`Created infection prevention policy ${created.policyCode} awaiting Admin publication.`);
      }
      setPolicyModalOpen(false);
      setEditingPolicy(null);
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handlePublishPolicy = async (policy: InfectionControlPolicyRecord) => {
    setIsBusy(true);
    try {
      const published = await publishIpcPolicy({ policyId: policy.id });
      showSuccess(`Approved & published policy ${published.policyCode} (v${published.versionNumber}).`);
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleTogglePolicyActive = async (policy: InfectionControlPolicyRecord) => {
    setIsBusy(true);
    try {
      const updated = await toggleIpcPolicyActive({ policyId: policy.id, active: !policy.active });
      showSuccess(`Policy ${updated.policyCode} marked ${updated.active ? 'Active' : 'Inactive'}.`);
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleRecordHandHygiene = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsBusy(true);
    try {
      const created = await recordHandHygieneObservation({
        branchId: effectiveWriteBranchId,
        department: hhForm.department,
        areaOrLocation: hhForm.areaOrLocation,
        observationDate: hhForm.observationDate,
        observationTime: hhForm.observationTime,
        shift: hhForm.shift,
        observationCategory: hhForm.observationCategory,
        outcome: hhForm.outcome,
        responsibleStaffUid: hhForm.responsibleStaffUid || undefined,
        observationNotes: hhForm.observationNotes || undefined,
        correctiveGuidance: hhForm.correctiveGuidance || undefined,
      });
      showSuccess(`Recorded hand hygiene observation ${created.observationCode} (${created.outcome}).`);
      setHhModalOpen(false);
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveGuidance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hhGuidanceTarget) return;
    setIsBusy(true);
    try {
      const updated = await addHandHygieneGuidance({
        observationId: hhGuidanceTarget.id,
        correctiveGuidance: hhGuidanceInput,
      });
      showSuccess(`Saved corrective guidance for ${updated.observationCode}.`);
      setHhGuidanceTarget(null);
      setHhGuidanceInput('');
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsBusy(true);
    try {
      const created = await createCleaningSchedule({
        branchId: effectiveWriteBranchId,
        department: scheduleForm.department,
        areaType: scheduleForm.areaType,
        areaOrEquipmentName: scheduleForm.areaOrEquipmentName,
        cleaningCategory: scheduleForm.cleaningCategory,
        frequency: scheduleForm.frequency,
        customIntervalDays:
          scheduleForm.frequency === 'Custom' ? Number(scheduleForm.customIntervalDays) : undefined,
        assignedStaffUid: scheduleForm.assignedStaffUid || branchStaffOptions[0]?.uid || branchStaffOptions[0]?.id || '',
        nextDueDate: scheduleForm.nextDueDate,
        instructions: scheduleForm.instructions,
      });
      showSuccess(`Created cleaning schedule ${created.scheduleCode} (${created.frequency}).`);
      setScheduleModalOpen(false);
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleGenerateTask = async (scheduleId: string, dueDate: string) => {
    setIsBusy(true);
    try {
      const created = await generateCleaningTask({ scheduleId, dueDate });
      showSuccess(`Generated due cleaning task ${created.taskCode}.`);
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleCompleteTask = async (task: CleaningTaskRecord) => {
    setIsBusy(true);
    try {
      const updated = await completeCleaningTask({ taskId: task.id });
      showSuccess(`Cleaning task ${updated.taskCode} marked ${updated.status}.`);
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleFlagTaskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskFlagTarget) return;
    setIsBusy(true);
    try {
      const updated = await flagCleaningTaskMissed({
        taskId: taskFlagTarget.id,
        status: taskFlagForm.status,
        reason: taskFlagForm.reason,
      });
      showSuccess(`Cleaning task ${updated.taskCode} flagged as ${updated.status}.`);
      setTaskFlagTarget(null);
      setTaskFlagForm({ status: 'Missed', reason: '' });
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleVerifyCleaningTask = async (task: CleaningTaskRecord) => {
    setIsBusy(true);
    try {
      const updated = await verifyCleaningTask({ taskId: task.id });
      showSuccess(`Verified & locked cleaning task ${updated.taskCode}.`);
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleRecordEquipmentDisinfection = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsBusy(true);
    try {
      const costNum = parseFloat(eqForm.supplyCostRupees || '0');
      const costPaise = Number.isFinite(costNum) && costNum > 0 ? Math.round(costNum * 100) : 0;
      const res = await recordEquipmentDisinfection({
        assetId: eqForm.assetId,
        disinfectionMethod: eqForm.disinfectionMethod,
        activityDate: eqForm.activityDate,
        activityTime: eqForm.activityTime,
        conditionObserved: eqForm.conditionObserved,
        defectNotes:
          eqForm.conditionObserved === 'Defect / Contamination Concern'
            ? eqForm.defectNotes
            : undefined,
        disinfectionSupplyCostPaise: costPaise > 0 ? costPaise : undefined,
      });
      showSuccess(
        res.maintenanceRequest
          ? `Logged ${res.disinfectionRecord.disinfectionCode} & auto-created Maintenance Request ${res.maintenanceRequest.requestCode}.`
          : `Logged equipment disinfection ${res.disinfectionRecord.disinfectionCode} (pending authorized verification).`
      );
      setEquipmentModalOpen(false);
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleVerifyEquipment = async (rec: { id: string; disinfectionCode: string }) => {
    setIsBusy(true);
    try {
      const updated = await verifyEquipmentDisinfection({ disinfectionId: rec.id });
      showSuccess(`Verified disinfection log ${updated.disinfectionCode} (internal verification only).`);
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleReportIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsBusy(true);
    try {
      const expNum = parseFloat(incForm.expenseRupees || '0');
      const expPaise = Number.isFinite(expNum) && expNum > 0 ? Math.round(expNum * 100) : 0;
      const created = await reportIpcIncident({
        branchId: effectiveWriteBranchId,
        department: incForm.department,
        roomOrArea: incForm.roomOrArea,
        category: incForm.category,
        severity: incForm.severity,
        incidentDate: incForm.incidentDate,
        incidentTime: incForm.incidentTime,
        title: incForm.title,
        description: incForm.description,
        immediateAction: incForm.immediateAction,
        restrictedSensitiveSummary: incForm.restrictedSensitiveSummary || undefined,
        linkedEquipmentAssetId: incForm.linkedEquipmentAssetId || undefined,
        ipcExpensePaise: expPaise > 0 ? expPaise : undefined,
      });
      showSuccess(`Reported IPC incident ${created.incidentCode} (${created.severity}).`);
      setIncidentModalOpen(false);
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleTransitionIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incidentReviewTarget) return;
    setIsBusy(true);
    try {
      const expNum = parseFloat(incReviewForm.expenseRupees || '0');
      const expPaise = Number.isFinite(expNum) && expNum > 0 ? Math.round(expNum * 100) : undefined;
      const updated = await transitionIpcIncidentStatus({
        incidentId: incidentReviewTarget.id,
        nextStatus: incReviewForm.nextStatus,
        reviewerUid: incReviewForm.reviewerUid || undefined,
        followUpNotes: incReviewForm.followUpNotes || undefined,
        resolutionNotes: incReviewForm.resolutionNotes || undefined,
        ipcExpensePaise: expPaise,
      });
      showSuccess(`Updated incident ${updated.incidentCode} to "${updated.status}".`);
      setIncidentReviewTarget(null);
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreateAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsBusy(true);
    try {
      const parsedItems = auditForm.itemsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line, idx) => {
          const [catRaw, labelRaw, reqRaw] = line.split('|');
          const cat = IPC_AUDIT_CHECKLIST_CATEGORIES.includes(catRaw as IpcAuditChecklistCategory)
            ? (catRaw as IpcAuditChecklistCategory)
            : 'Hand Hygiene';
          return {
            id: `chk_${idx + 1}`,
            category: cat,
            label: (labelRaw || catRaw || 'Checklist item').trim(),
            required: reqRaw ? reqRaw.trim().toLowerCase() !== 'false' : true,
          };
        });
      const created = await createIpcAudit({
        branchId: effectiveWriteBranchId,
        department: auditForm.department,
        title: auditForm.title,
        auditMode: auditForm.auditMode,
        scheduledDate: auditForm.scheduledDate,
        auditorUid:
          auditForm.auditorUid ||
          branchStaffOptions.find((s) => s.role === 'Admin' || s.role === 'Doctor')?.uid ||
          branchStaffOptions.find((s) => s.role === 'Admin' || s.role === 'Doctor')?.id ||
          '',
        checklistItems: parsedItems,
      });
      showSuccess(`Created IPC audit ${created.auditCode} (${created.auditMode}).`);
      setAuditModalOpen(false);
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleSubmitAuditFindings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auditFindingsTarget) return;
    setIsBusy(true);
    try {
      const keys = auditFindingsState.evidenceKeysText
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);
      const expNum = parseFloat(auditFindingsState.expenseRupees || '0');
      const expPaise = Number.isFinite(expNum) && expNum > 0 ? Math.round(expNum * 100) : undefined;
      const updated = await submitIpcAuditFindings({
        auditId: auditFindingsTarget.id,
        checklistItems: auditFindingsState.checklistItems,
        observations: auditFindingsState.observations,
        findingsSummary: auditFindingsState.findingsSummary,
        evidenceStorageKeys: keys.length > 0 ? keys : undefined,
        auditExpensePaise: expPaise,
      });
      showSuccess(`Submitted findings for audit ${updated.auditCode} (awaiting Admin verification).`);
      setAuditFindingsTarget(null);
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleVerifyAudit = async (audit: InfectionControlAuditRecord) => {
    setIsBusy(true);
    try {
      const verified = await verifyIpcAuditSnapshot({ auditId: audit.id });
      showSuccess(`Verified & locked immutable IPC audit snapshot ${verified.auditCode}.`);
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleCancelAudit = async (audit: InfectionControlAuditRecord) => {
    setIsBusy(true);
    try {
      const cancelled = await cancelIpcAudit({
        auditId: audit.id,
        reason: 'Cancelled by clinic administrator before audit execution.',
      });
      showSuccess(`Audit ${cancelled.auditCode} cancelled.`);
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const openActionModalWithSource = (prefill?: {
    sourceType: IpcCorrectiveActionSourceType;
    sourceId: string;
    sourceCode: string;
    department: string;
    branchId: string;
  }) => {
    if (prefill) {
      setActionPrefillSource(prefill);
      setActionForm((prev) => ({
        ...prev,
        department: prefill.department,
        sourceType: prefill.sourceType,
        sourceId: prefill.sourceId,
        sourceCode: prefill.sourceCode,
        assignedToUid: prev.assignedToUid || branchStaffOptions[0]?.uid || branchStaffOptions[0]?.id || '',
      }));
    } else {
      setActionPrefillSource(null);
      setActionForm((prev) => ({
        ...prev,
        assignedToUid: prev.assignedToUid || branchStaffOptions[0]?.uid || branchStaffOptions[0]?.id || '',
      }));
    }
    setActionModalOpen(true);
  };

  const handleCreateCorrectiveAction = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsBusy(true);
    try {
      const expNum = parseFloat(actionForm.expenseRupees || '0');
      const expPaise = Number.isFinite(expNum) && expNum > 0 ? Math.round(expNum * 100) : 0;
      const created = await createIpcCorrectiveAction({
        branchId: actionPrefillSource?.branchId || effectiveWriteBranchId,
        department: actionForm.department,
        sourceType: actionForm.sourceType,
        sourceId: actionForm.sourceId || `manual_${Date.now()}`,
        sourceCode: actionForm.sourceCode || 'MANUAL-IPC',
        title: actionForm.title,
        description: actionForm.description,
        priority: actionForm.priority,
        assignedToUid: actionForm.assignedToUid,
        targetDate: actionForm.targetDate,
        actionExpensePaise: expPaise > 0 ? expPaise : undefined,
      });
      showSuccess(`Assigned corrective action ${created.actionCode} to ${created.assignedToName}.`);
      setActionModalOpen(false);
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleUpdateCorrectiveAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionUpdateTarget) return;
    setIsBusy(true);
    try {
      const keys = actionUpdateForm.evidenceKeysText
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);
      const expNum = parseFloat(actionUpdateForm.expenseRupees || '0');
      const expPaise = Number.isFinite(expNum) && expNum > 0 ? Math.round(expNum * 100) : undefined;
      const updated = await updateIpcCorrectiveActionStatus({
        actionId: actionUpdateTarget.id,
        nextStatus: actionUpdateForm.nextStatus,
        notes: actionUpdateForm.notes || undefined,
        evidenceStorageKeys: keys.length > 0 ? keys : undefined,
        actionExpensePaise: expPaise,
      });
      showSuccess(`Updated corrective action ${updated.actionCode} -> ${updated.status}.`);
      setActionUpdateTarget(null);
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleRecordTraining = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsBusy(true);
    try {
      const expNum = parseFloat(trainingForm.expenseRupees || '0');
      const expPaise = Number.isFinite(expNum) && expNum > 0 ? Math.round(expNum * 100) : 0;
      const created = await recordStaffIpcTraining({
        branchId: effectiveWriteBranchId,
        staffUid: trainingForm.staffUid || branchStaffOptions[0]?.uid || branchStaffOptions[0]?.id || '',
        topicTitle: trainingForm.topicTitle,
        trainingCategory: trainingForm.trainingCategory,
        sessionDate: trainingForm.sessionDate,
        refresherCycleDays: Number(trainingForm.refresherCycleDays),
        trainerName: trainingForm.trainerName,
        deliveryMode: trainingForm.deliveryMode,
        completed: trainingForm.completed,
        notes: trainingForm.notes || undefined,
        trainingExpensePaise: expPaise > 0 ? expPaise : undefined,
      });
      showSuccess(`Recorded staff IPC training ${created.trainingCode} for ${created.staffName}.`);
      setTrainingModalOpen(false);
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleAcknowledgeTraining = async (training: StaffIpcTrainingRecord) => {
    setIsBusy(true);
    try {
      const updated = await acknowledgeStaffIpcTraining({ trainingId: training.id });
      showSuccess(`Acknowledged IPC training ${updated.trainingCode}.`);
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const tabs: Array<{ id: InfectionControlTab; label: string; labelHi: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: 'Dashboard & Trends', labelHi: 'डैशबोर्ड', icon: <ShieldPlus className="w-4 h-4" /> },
    { id: 'policies', label: 'Policies', labelHi: 'नीतियाँ', icon: <FileText className="w-4 h-4" /> },
    { id: 'handHygiene', label: 'Hand Hygiene', labelHi: 'हैंड हाइजीन', icon: <Hand className="w-4 h-4" /> },
    { id: 'cleaning', label: 'Cleaning Schedules', labelHi: 'सफाई शेड्यूल', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'equipment', label: 'Equipment Disinfection', labelHi: 'उपकरण विसंक्रमण', icon: <Wrench className="w-4 h-4" /> },
    { id: 'incidentsAudits', label: 'Incidents & Audits', labelHi: 'घटनाएँ एवं ऑडिट', icon: <ClipboardCheck className="w-4 h-4" /> },
    { id: 'actionsTraining', label: 'Actions & Training', labelHi: 'सुधार एवं प्रशिक्षण', icon: <GraduationCap className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-600/10 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
              <ShieldPlus className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                  {language === 'hi'
                    ? 'संक्रमण रोकथाम एवं नियंत्रण प्रबंधन (IPC)'
                    : 'Infection Prevention & Control Management'}
                </h1>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  Zero Patient PII
                </span>
                {isReadOnlyAccountant && (
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300">
                    Accountant Read-Only Expense View
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {language === 'hi'
                  ? 'ब्रांच-वार IPC नीतियाँ, हैंड हाइजीन निगरानी, सफाई कार्य, उपकरण विसंक्रमण, घटना रिपोर्टिंग एवं आंतरिक ऑडिट।'
                  : 'Branch-isolated IPC policies, hand hygiene observations, cleaning schedules, equipment disinfection, incident workflow, and audits.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5">
              <Building2 className="w-3.5 h-3.5 text-slate-400" />
              <select
                aria-label="Branch scope"
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none"
              >
                {currentUser?.role === 'Admin' && <option value="ALL">All Clinic Branches</option>}
                {accessibleBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search codes, areas, staff..."
                className="pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/30 w-52"
              />
            </div>
          </div>
        </div>

        {/* Non-certification notice */}
        <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 text-[11px] text-slate-600 dark:text-slate-300">
          <Info className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
          <span>{DEFAULT_IPC_NON_CERTIFICATION_DISCLAIMER}</span>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 dark:bg-teal-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {tab.icon}
                <span>{language === 'hi' ? tab.labelHi : tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedbackBanner && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-medium ${
            feedbackBanner.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{feedbackBanner.message}</span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {isSyncing && (
        <div className="flex items-center gap-2 text-xs text-slate-500 px-1">
          <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
          <span>Syncing infection control logs...</span>
        </div>
      )}

      {/* TAB 1: DASHBOARD & TRENDS */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Hand Hygiene Compliance</span>
                <Hand className="w-4 h-4 text-teal-600" />
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {metrics.handHygieneComplianceRatePct}%
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums">
                {metrics.handHygieneCompliantCount} compliant · {metrics.handHygieneNonCompliantCount}{' '}
                non-compliant · {metrics.handHygieneNotObservedCount} N/O
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Cleaning Tasks Status</span>
                <Sparkles className="w-4 h-4 text-sky-600" />
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {metrics.cleaningDueCount} Due
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums">
                {metrics.cleaningCompletedCount} completed · {metrics.cleaningOverdueCount} overdue ·{' '}
                {metrics.cleaningVerifiedCount} verified
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Open IPC Incidents</span>
                <AlertTriangle className="w-4 h-4 text-rose-500" />
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {metrics.openIncidentsCount}
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums">
                {metrics.criticalOrHighOpenIncidentsCount} High/Critical · {metrics.totalIncidentsCount}{' '}
                total logged
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Corrective Actions &amp; Audits</span>
                <ClipboardCheck className="w-4 h-4 text-indigo-600" />
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {metrics.pendingCorrectiveActionsCount} Pending
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums">
                {metrics.overdueCorrectiveActionsCount} overdue CAP · {metrics.auditsScheduledCount}{' '}
                audits active · {metrics.auditsFailedItemsCount} failed checks
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-1">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Equipment Disinfection &amp; Defects
              </div>
              <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {metrics.equipmentDisinfectionTotalCount} Logs
              </div>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {metrics.equipmentDisinfectionVerifiedCount} supervisor-verified ·{' '}
                {metrics.equipmentDisinfectionDefectCount} defects linked to Maintenance
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-1">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Staff IPC Refresher Training
              </div>
              <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {metrics.acknowledgedTrainingCount}/{metrics.totalTrainingRecordsCount} Acknowledged
              </div>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {metrics.completedTrainingCount} completed · {metrics.overdueRefresherTrainingCount}{' '}
                refreshers due/overdue
              </p>
            </div>

            {canViewExpenses && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <span>IPC Operational Expenses</span>
                  <IndianRupee className="w-4 h-4 text-teal-600" />
                </div>
                <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatRupeesFromPaise(metrics.totalIpcExpensePaise)}
                </div>
                <p className="text-[11px] text-slate-500">
                  Disinfection consumables, incident remediation, training &amp; audits (paise-exact).
                </p>
              </div>
            )}
          </div>

          {/* Branch-wise Trends */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Branch-Wise Internal IPC Trends (Non-Certifying Operational Summary)
              </h2>
              <span className="text-[11px] text-slate-500">
                Aggregate indicators only — zero patient identities displayed
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2.5 pr-4 font-semibold">Branch</th>
                    <th className="py-2.5 pr-4 font-semibold">Hand Hygiene Rate</th>
                    <th className="py-2.5 pr-4 font-semibold">Cleaning Completion</th>
                    <th className="py-2.5 pr-4 font-semibold">Audit Pass Rate</th>
                    <th className="py-2.5 font-semibold">Open Incidents</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {metrics.branchTrends.map((bt) => (
                    <tr key={bt.branchId} className="text-slate-700 dark:text-slate-200">
                      <td className="py-2.5 pr-4 font-semibold">{bt.branchName}</td>
                      <td className="py-2.5 pr-4 tabular-nums">{bt.handHygieneRatePct}%</td>
                      <td className="py-2.5 pr-4 tabular-nums">{bt.cleaningCompletionRatePct}%</td>
                      <td className="py-2.5 pr-4 tabular-nums">{bt.auditPassRatePct}%</td>
                      <td className="py-2.5 tabular-nums">{bt.openIncidentsCount}</td>
                    </tr>
                  ))}
                  {metrics.branchTrends.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        No branch metrics available for current scope.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: INFECTION PREVENTION POLICIES */}
      {activeTab === 'policies' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Branch Infection Prevention Policies
              </h2>
              <p className="text-xs text-slate-500">
                Configurable clinic instructions with version history. Approval &amp; publication restricted to Admins.
              </p>
            </div>
            {canConfigurePolicies && !isReadOnlyAccountant && (
              <button
                type="button"
                onClick={() => {
                  setEditingPolicy(null);
                  setPolicyForm({
                    title: '',
                    category: 'Hand Hygiene',
                    instructions: '',
                    effectiveDate: todayStr,
                    reviewDate: new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10),
                    changeSummary: '',
                  });
                  setPolicyModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                New IPC Policy
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredPolicies.map((policy) => (
              <div
                key={policy.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-mono font-bold text-teal-700 dark:text-teal-400">
                        {policy.policyCode} · v{policy.versionNumber}
                      </span>
                      <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${getPolicyStatusBadge(policy)}`}>
                        {policy.status}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {policy.category}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                      {policy.title}
                    </h3>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {branchNameMap.get(policy.branchId) || policy.branchId}
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {policy.instructions}
                </p>

                <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 pt-1">
                  <span>Effective: {policy.effectiveDate}</span>
                  <span>Review Due: {policy.reviewDate}</span>
                  {policy.approvedByName && <span>Published by: {policy.approvedByName}</span>}
                </div>

                <div className="text-[11px] text-slate-400 italic">
                  {policy.internalComplianceDisclaimer}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setPolicyHistoryTarget(policy)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5" />
                    Version History ({policy.versionHistory.length})
                  </button>

                  {canConfigurePolicies && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPolicy(policy);
                        setPolicyForm({
                          title: policy.title,
                          category: policy.category,
                          instructions: policy.instructions,
                          effectiveDate: policy.effectiveDate,
                          reviewDate: policy.reviewDate,
                          changeSummary: '',
                        });
                        setPolicyModalOpen(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium cursor-pointer"
                    >
                      Revise Policy
                    </button>
                  )}

                  {canPublishPolicies && policy.status === 'Pending Approval' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handlePublishPolicy(policy)}
                      className="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Approve &amp; Publish
                    </button>
                  )}

                  {canPublishPolicies && policy.approvedAt && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleTogglePolicyActive(policy)}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {policy.active ? 'Deactivate' : 'Activate'}
                    </button>
                  )}
                </div>
              </div>
            ))}
            {filteredPolicies.length === 0 && (
              <div className="col-span-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-500">
                No infection prevention policies match the current branch/search filter.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: HAND HYGIENE MONITORING */}
      {activeTab === 'handHygiene' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={hhShiftFilter}
                onChange={(e) => setHhShiftFilter(e.target.value as 'ALL' | HandHygieneShift)}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
              >
                <option value="ALL">All Shifts</option>
                {HAND_HYGIENE_SHIFTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select
                value={hhOutcomeFilter}
                onChange={(e) => setHhOutcomeFilter(e.target.value as 'ALL' | HandHygieneOutcome)}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
              >
                <option value="ALL">All Outcomes</option>
                <option value="Compliant">Compliant</option>
                <option value="Non-Compliant">Non-Compliant</option>
                <option value="Not Observed">Not Observed</option>
              </select>
            </div>

            {canRoleLogHandHygieneObservation(actorContext, {
              department: currentUser?.role === 'Pharmacist' ? 'Pharmacy' : 'General OPD',
            }) &&
              !isReadOnlyAccountant && (
                <button
                  type="button"
                  onClick={() => setHhModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Log Hand Hygiene Observation
                </button>
              )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="p-3 font-semibold">Code</th>
                    <th className="p-3 font-semibold">Date / Shift</th>
                    <th className="p-3 font-semibold">Department &amp; Area</th>
                    <th className="p-3 font-semibold">Moment / Category</th>
                    <th className="p-3 font-semibold">Outcome</th>
                    <th className="p-3 font-semibold">Corrective Guidance</th>
                    <th className="p-3 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredHandHygiene.map((obs) => (
                    <tr key={obs.id} className="text-slate-700 dark:text-slate-200 align-top">
                      <td className="p-3 font-mono font-semibold text-teal-700 dark:text-teal-400">
                        {obs.observationCode}
                      </td>
                      <td className="p-3 tabular-nums">
                        <div>{obs.observationDate} {obs.observationTime}</div>
                        <div className="text-[11px] text-slate-500">{obs.shift} Shift</div>
                      </td>
                      <td className="p-3">
                        <div className="font-semibold">{obs.department}</div>
                        <div className="text-[11px] text-slate-500">
                          {obs.areaOrLocation} ({branchNameMap.get(obs.branchId) || obs.branchId})
                        </div>
                      </td>
                      <td className="p-3">
                        <div>{obs.observationCategory}</div>
                        {obs.responsibleStaffName && (
                          <div className="text-[11px] text-slate-500">Staff: {obs.responsibleStaffName}</div>
                        )}
                      </td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${getHandHygieneBadge(obs.outcome)}`}>
                          {obs.outcome}
                        </span>
                      </td>
                      <td className="p-3 max-w-xs">
                        {obs.correctiveGuidance ? (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                            {obs.correctiveGuidance}
                          </p>
                        ) : (
                          <span className="text-[11px] text-slate-400">None recorded</span>
                        )}
                      </td>
                      <td className="p-3 space-y-1">
                        {(currentUser?.role === 'Admin' || currentUser?.role === 'Doctor') && (
                          <button
                            type="button"
                            onClick={() => {
                              setHhGuidanceTarget(obs);
                              setHhGuidanceInput(obs.correctiveGuidance || '');
                            }}
                            className="block px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium cursor-pointer"
                          >
                            {obs.correctiveGuidance ? 'Edit Guidance' : 'Add Guidance'}
                          </button>
                        )}
                        {obs.outcome === 'Non-Compliant' && canManageActions && (
                          <button
                            type="button"
                            onClick={() =>
                              openActionModalWithSource({
                                sourceType: 'Hand Hygiene',
                                sourceId: obs.id,
                                sourceCode: obs.observationCode,
                                department: obs.department,
                                branchId: obs.branchId,
                              })
                            }
                            className="block px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-xs font-medium cursor-pointer"
                          >
                            Create Action
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredHandHygiene.length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-400">
                        No hand hygiene observations recorded for current filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: CLEANING & DISINFECTION SCHEDULES & TASKS */}
      {activeTab === 'cleaning' && (
        <div className="space-y-6">
          {/* Schedules */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Recurring Cleaning &amp; Disinfection Schedules
                </h2>
                <p className="text-xs text-slate-500">
                  Daily, weekly, monthly, or custom-day schedules per room, area, and shared zone.
                </p>
              </div>
              {canRoleConfigureCleaningSchedules(
                actorContext,
                currentUser?.role === 'Pharmacist' ? 'Pharmacy Area' : 'Consultation Room'
              ) &&
                !isReadOnlyAccountant && (
                  <button
                    type="button"
                    onClick={() => setScheduleModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    New Cleaning Schedule
                  </button>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredSchedules.map((sch) => (
                <div
                  key={sch.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-mono font-semibold text-teal-700 dark:text-teal-400">
                        {sch.scheduleCode} · {sch.frequency}
                        {sch.customIntervalDays ? ` (${sch.customIntervalDays}d)` : ''}
                      </span>
                      <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                        {sch.areaOrEquipmentName}
                      </h3>
                      <div className="text-[11px] text-slate-500">
                        {sch.department} · {sch.areaType} · {sch.cleaningCategory}
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                      Next Due: {sch.nextDueDate}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">{sch.instructions}</p>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-slate-500">
                      Assigned: {sch.assignedStaffName} ({sch.assignedStaffRole})
                    </span>
                    {(currentUser?.role === 'Admin' ||
                      currentUser?.role === 'Doctor' ||
                      (currentUser?.role === 'Pharmacist' && sch.areaType === 'Pharmacy Area')) && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleGenerateTask(sch.id, sch.nextDueDate)}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Generate Due Task
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {filteredSchedules.length === 0 && (
                <div className="col-span-full py-6 text-center text-xs text-slate-400">
                  No cleaning schedules configured for this filter.
                </div>
              )}
            </div>
          </div>

          {/* Tasks */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Cleaning Task Execution &amp; Supervisor Verification
              </h2>
              <select
                value={taskStatusFilter}
                onChange={(e) =>
                  setTaskStatusFilter(
                    e.target.value as 'ALL' | 'Due' | 'Overdue' | 'Completed' | 'Verified'
                  )
                }
                className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              >
                <option value="ALL">All Tasks</option>
                <option value="Due">Due</option>
                <option value="Overdue">Overdue / Missed</option>
                <option value="Completed">Completed</option>
                <option value="Verified">Verified</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2.5 pr-3 font-semibold">Task</th>
                    <th className="py-2.5 pr-3 font-semibold">Area &amp; Category</th>
                    <th className="py-2.5 pr-3 font-semibold">Due Date</th>
                    <th className="py-2.5 pr-3 font-semibold">Assigned Staff</th>
                    <th className="py-2.5 pr-3 font-semibold">Status</th>
                    <th className="py-2.5 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredTasks.map((task) => {
                    const badge = getCleaningTaskBadge(task, todayStr);
                    const canActOnTask =
                      !isReadOnlyAccountant &&
                      !task.verified &&
                      (currentUser?.role === 'Admin' ||
                        currentUser?.role === 'Doctor' ||
                        task.assignedStaffUid === currentUser?.id ||
                        (currentUser?.role === 'Pharmacist' && task.areaType === 'Pharmacy Area'));

                    return (
                      <tr key={task.id} className="text-slate-700 dark:text-slate-200">
                        <td className="py-3 pr-3 font-mono font-semibold text-teal-700 dark:text-teal-400">
                          {task.taskCode}
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-semibold">{task.areaOrEquipmentName}</div>
                          <div className="text-[11px] text-slate-500">
                            {task.department} · {task.cleaningCategory}
                          </div>
                          {task.delayOrMissReason && (
                            <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">
                              Reason: {task.delayOrMissReason}
                            </div>
                          )}
                        </td>
                        <td className="py-3 pr-3 tabular-nums">{task.dueDate}</td>
                        <td className="py-3 pr-3">{task.assignedStaffName}</td>
                        <td className="py-3 pr-3">
                          <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {canActOnTask && task.status !== 'Completed' && task.status !== 'Delayed' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleCompleteTask(task)}
                                className="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                              >
                                Complete
                              </button>
                            )}
                            {canActOnTask && task.status === 'Due' && (
                              <button
                                type="button"
                                onClick={() => setTaskFlagTarget(task)}
                                className="px-2.5 py-1 rounded-lg bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 text-[11px] font-semibold cursor-pointer"
                              >
                                Flag Missed/Delayed
                              </button>
                            )}
                            {canVerifyCleaning &&
                              !task.verified &&
                              (task.status === 'Completed' || task.status === 'Delayed') && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleVerifyCleaningTask(task)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  <Lock className="w-3 h-3" />
                                  Verify &amp; Lock
                                </button>
                              )}
                            {!task.verified &&
                              (task.status === 'Missed' || task.status === 'Incomplete') &&
                              canManageActions && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openActionModalWithSource({
                                      sourceType: 'Cleaning Task',
                                      sourceId: task.id,
                                      sourceCode: task.taskCode,
                                      department: task.department,
                                      branchId: task.branchId,
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-[11px] font-semibold cursor-pointer"
                                >
                                  Corrective Action
                                </button>
                              )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredTasks.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        No cleaning tasks match this filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: EQUIPMENT DISINFECTION TRACKING (PHASE 59 + 60 INTEGRATION) */}
      {activeTab === 'equipment' && (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{DEFAULT_STERILITY_DISCLAIMER}</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <select
                value={selectedAssetHistoryId}
                onChange={(e) => setSelectedAssetHistoryId(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
              >
                <option value="ALL">All Linked Clinic Assets (Phase 59)</option>
                {branchAssets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.assetCode} — {a.name}
                  </option>
                ))}
              </select>
            </div>

            {!isReadOnlyAccountant &&
              branchAssets.some((a) => canRoleLogEquipmentDisinfection(actorContext, a)) && (
                <button
                  type="button"
                  onClick={() => {
                    const firstAllowed = branchAssets.find((a) =>
                      canRoleLogEquipmentDisinfection(actorContext, a)
                    );
                    setEqForm((prev) => ({
                      ...prev,
                      assetId: firstAllowed?.id || branchAssets[0]?.id || '',
                    }));
                    setEquipmentModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Log Equipment Disinfection
                </button>
              )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="p-3 font-semibold">Code</th>
                    <th className="p-3 font-semibold">Asset (Phase 59)</th>
                    <th className="p-3 font-semibold">Method &amp; Staff</th>
                    <th className="p-3 font-semibold">Condition</th>
                    <th className="p-3 font-semibold">Verification &amp; Maintenance</th>
                    <th className="p-3 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredEquipmentDisinfections.map((rec) => (
                    <tr key={rec.id} className="text-slate-700 dark:text-slate-200 align-top">
                      <td className="p-3 font-mono font-semibold text-teal-700 dark:text-teal-400">
                        <div>{rec.disinfectionCode}</div>
                        <div className="text-[11px] font-sans text-slate-500 tabular-nums">
                          {rec.activityDate} {rec.activityTime}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-semibold">{rec.assetName}</div>
                        <div className="text-[11px] text-slate-500">
                          {rec.assetCode} · {rec.department}
                        </div>
                      </td>
                      <td className="p-3">
                        <div>{rec.disinfectionMethod}</div>
                        <div className="text-[11px] text-slate-500">By {rec.performedByName}</div>
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                            rec.conditionObserved === 'Normal'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300'
                          }`}
                        >
                          {rec.conditionObserved}
                        </span>
                        {rec.defectNotes && (
                          <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1 max-w-xs">
                            {rec.defectNotes}
                          </p>
                        )}
                      </td>
                      <td className="p-3 space-y-1">
                        <div>
                          {rec.verified ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 text-[11px] font-semibold">
                              <CheckCircle2 className="w-3 h-3" /> Verified by {rec.verifiedByName}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-[11px] font-semibold">
                              Pending Verification (Not Auto-Certified)
                            </span>
                          )}
                        </div>
                        {rec.linkedMaintenanceRequestCode && (
                          <div className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                            Phase 60 Request: {rec.linkedMaintenanceRequestCode}
                          </div>
                        )}
                      </td>
                      <td className="p-3 space-y-1">
                        {canVerifyEquipment &&
                          !rec.verified &&
                          rec.conditionObserved === 'Normal' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleVerifyEquipment(rec)}
                              className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Verify Log
                            </button>
                          )}
                        {rec.conditionObserved === 'Defect / Contamination Concern' && canManageActions && (
                          <button
                            type="button"
                            onClick={() =>
                              openActionModalWithSource({
                                sourceType: 'Equipment Disinfection',
                                sourceId: rec.id,
                                sourceCode: rec.disinfectionCode,
                                department: rec.department,
                                branchId: rec.branchId,
                              })
                            }
                            className="block px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-[11px] font-semibold cursor-pointer"
                          >
                            Assign Action
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredEquipmentDisinfections.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400">
                        No equipment disinfection logs found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: INCIDENTS & INFECTION CONTROL AUDITS */}
      {activeTab === 'incidentsAudits' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => setIncidentsAuditsSubTab('incidents')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  incidentsAuditsSubTab === 'incidents'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                IPC Incidents ({filteredIncidents.length})
              </button>
              <button
                type="button"
                onClick={() => setIncidentsAuditsSubTab('audits')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  incidentsAuditsSubTab === 'audits'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                Internal Audits ({filteredAudits.length})
              </button>
            </div>

            {incidentsAuditsSubTab === 'incidents' &&
              canRoleReportIpcIncident(
                actorContext,
                currentUser?.role === 'Receptionist' ? 'Environmental Hygiene Breach' : undefined,
                currentUser?.role === 'Pharmacist' ? 'Pharmacy' : 'General OPD'
              ) &&
              !isReadOnlyAccountant && (
                <button
                  type="button"
                  onClick={() => setIncidentModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Report IPC Incident
                </button>
              )}

            {incidentsAuditsSubTab === 'audits' && canManageAudits && !isReadOnlyAccountant && (
              <button
                type="button"
                onClick={() => setAuditModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Schedule / Start IPC Audit
              </button>
            )}
          </div>

          {incidentsAuditsSubTab === 'incidents' && (
            <div className="space-y-3">
              {filteredIncidents.map((inc) => (
                <div
                  key={inc.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-mono font-bold text-teal-700 dark:text-teal-400">
                          {inc.incidentCode}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${getSeverityBadge(inc.severity)}`}>
                          {inc.severity}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${getIncidentStatusBadge(inc.status)}`}>
                          {inc.status}
                        </span>
                        <span className="text-[11px] text-slate-500">{inc.category}</span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                        {inc.title}
                      </h3>
                      <div className="text-[11px] text-slate-500">
                        {branchNameMap.get(inc.branchId) || inc.branchId} · {inc.department} ({inc.roomOrArea}) ·{' '}
                        {inc.incidentDate} {inc.incidentTime} · Reported by {inc.reportedByName}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {inc.status !== 'Closed' && canReviewIncidents && (
                        <button
                          type="button"
                          onClick={() => {
                            setIncidentReviewTarget(inc);
                            setIncReviewForm({
                              nextStatus:
                                inc.status === 'Reported'
                                  ? 'Under Review'
                                  : inc.status === 'Resolved'
                                  ? canCloseIncidents
                                    ? 'Closed'
                                    : 'Action Required'
                                  : 'Resolved',
                              reviewerUid: inc.assignedReviewerUid || '',
                              followUpNotes: '',
                              resolutionNotes: inc.resolutionNotes || '',
                              expenseRupees: inc.ipcExpensePaise
                                ? String(inc.ipcExpensePaise / 100)
                                : '',
                            });
                          }}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          Review / Transition
                        </button>
                      )}
                      {inc.status !== 'Closed' && canManageActions && (
                        <button
                          type="button"
                          onClick={() =>
                            openActionModalWithSource({
                              sourceType: 'Incident',
                              sourceId: inc.id,
                              sourceCode: inc.incidentCode,
                              department: inc.department,
                              branchId: inc.branchId,
                            })
                          }
                          className="px-3 py-1.5 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-xs font-semibold cursor-pointer"
                        >
                          Assign Corrective Action
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-slate-700 dark:text-slate-300">{inc.description}</p>
                  <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3">
                    <span className="font-semibold">Immediate Containment: </span>
                    {inc.immediateAction}
                  </div>

                  {canViewRestrictedNotes && inc.restrictedSensitiveSummary && (
                    <div className="text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-xl p-3">
                      <span className="font-semibold">Restricted Admin/Doctor Summary: </span>
                      {inc.restrictedSensitiveSummary}
                    </div>
                  )}

                  {inc.resolutionNotes && (
                    <div className="text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/30 rounded-xl p-3">
                      <span className="font-semibold">Resolution Notes: </span>
                      {inc.resolutionNotes}
                    </div>
                  )}
                </div>
              ))}
              {filteredIncidents.length === 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-400">
                  No infection control incidents logged for current filter.
                </div>
              )}
            </div>
          )}

          {incidentsAuditsSubTab === 'audits' && (
            <div className="space-y-3">
              {filteredAudits.map((audit) => {
                const score = computeAuditChecklistScore(audit);
                return (
                  <div
                    key={audit.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-mono font-bold text-teal-700 dark:text-teal-400">
                            {audit.auditCode}
                          </span>
                          <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${getAuditBadge(audit.status)}`}>
                            {audit.status}
                          </span>
                          <span className="px-2 py-0.5 rounded-md text-[11px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {audit.auditMode}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                          {audit.title}
                        </h3>
                        <div className="text-[11px] text-slate-500">
                          {branchNameMap.get(audit.branchId) || audit.branchId} · {audit.department} · Scheduled:{' '}
                          {audit.scheduledDate} · Auditor: {audit.auditorName}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {!audit.immutableSnapshot &&
                          audit.status !== 'Verified' &&
                          audit.status !== 'Cancelled' &&
                          canRoleConductIpcAudit(actorContext, audit) && (
                            <button
                              type="button"
                              onClick={() => {
                                setAuditFindingsTarget(audit);
                                setAuditFindingsState({
                                  checklistItems: audit.checklistItems.map((i) => ({ ...i })),
                                  observations: audit.observations || '',
                                  findingsSummary: audit.findingsSummary || '',
                                  evidenceKeysText: (audit.evidenceStorageKeys || []).join(', '),
                                  expenseRupees: audit.auditExpensePaise
                                    ? String(audit.auditExpensePaise / 100)
                                    : '',
                                });
                              }}
                              className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                            >
                              Submit Findings
                            </button>
                          )}

                        {audit.status === 'Completed' && canVerifyAudits && !audit.verified && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleVerifyAudit(audit)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            Verify &amp; Lock Snapshot
                          </button>
                        )}

                        {canManageAudits &&
                          (audit.status === 'Scheduled' || audit.status === 'In Progress') && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleCancelAudit(audit)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer"
                            >
                              Cancel
                            </button>
                          )}

                        {score.failedCount > 0 && canManageActions && (
                          <button
                            type="button"
                            onClick={() =>
                              openActionModalWithSource({
                                sourceType: 'Audit',
                                sourceId: audit.id,
                                sourceCode: audit.auditCode,
                                department: audit.department,
                                branchId: audit.branchId,
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-xs font-semibold cursor-pointer"
                          >
                            Assign Action
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      <span>
                        Checklist Score: <strong>{score.passRatePct}%</strong> ({score.passedCount}/
                        {score.applicableCount} Passed, {score.failedCount} Failed)
                      </span>
                      {audit.evidenceStorageKeys && audit.evidenceStorageKeys.length > 0 && (
                        <span className="text-[11px] text-slate-500">
                          Private Evidence Keys: {audit.evidenceStorageKeys.join(', ')}
                        </span>
                      )}
                    </div>

                    {audit.findingsSummary && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3">
                        {audit.findingsSummary}
                      </p>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {audit.checklistItems.map((ci) => (
                        <div
                          key={ci.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/40 text-[11px]"
                        >
                          <div>
                            <span className="font-semibold text-slate-500">[{ci.category}] </span>
                            <span className="text-slate-700 dark:text-slate-200">{ci.label}</span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded font-semibold ${
                              ci.result === 'Pass'
                                ? 'bg-emerald-100 text-emerald-700'
                                : ci.result === 'Fail'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {ci.result}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
              {filteredAudits.length === 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-400">
                  No infection control audits scheduled or recorded.
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 7: CORRECTIVE ACTIONS & STAFF IPC TRAINING */}
      {activeTab === 'actionsTraining' && (
        <div className="space-y-6">
          {/* Corrective Actions */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  IPC Corrective Actions
                </h2>
                <p className="text-xs text-slate-500">
                  Linked to audit findings, hand hygiene non-compliance, cleaning misses, equipment defects, or incidents.
                </p>
              </div>
              {canManageActions && !isReadOnlyAccountant && (
                <button
                  type="button"
                  onClick={() => openActionModalWithSource()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  New Corrective Action
                </button>
              )}
            </div>

            <div className="space-y-3">
              {filteredCorrectiveActions.map((act) => {
                const canUpdateProgress =
                  !act.immutableClosed &&
                  act.status !== 'Verified' &&
                  !isReadOnlyAccountant &&
                  (currentUser?.role === 'Admin' ||
                    currentUser?.role === 'Doctor' ||
                    act.assignedToUid === currentUser?.id);

                return (
                  <div
                    key={act.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-mono font-bold text-teal-700 dark:text-teal-400">
                            {act.actionCode}
                          </span>
                          <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${getActionBadge(act.status)}`}>
                            {act.status}
                          </span>
                          <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${getSeverityBadge(act.priority)}`}>
                            {act.priority}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            Source: {act.sourceType} ({act.sourceCode})
                          </span>
                        </div>
                        <h3 className="text-xs font-bold text-slate-900 dark:text-white mt-1">
                          {act.title}
                        </h3>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                          {act.description}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {canUpdateProgress && (
                          <button
                            type="button"
                            onClick={() => {
                              setActionUpdateTarget(act);
                              setActionUpdateForm({
                                nextStatus:
                                  act.status === 'Pending'
                                    ? 'In Progress'
                                    : act.status === 'In Progress'
                                    ? 'Completed'
                                    : canVerifyActions
                                    ? 'Verified'
                                    : 'In Progress',
                                notes: '',
                                evidenceKeysText: '',
                                expenseRupees: act.actionExpensePaise
                                  ? String(act.actionExpensePaise / 100)
                                  : '',
                              });
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            Update / Verify
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 tabular-nums">
                      <span>Assigned: {act.assignedToName}</span>
                      <span>Target Date: {act.targetDate}</span>
                      {act.verifiedByName && <span>Verified by: {act.verifiedByName}</span>}
                    </div>
                  </div>
                );
              })}
              {filteredCorrectiveActions.length === 0 && (
                <div className="py-6 text-center text-xs text-slate-400">
                  No corrective actions logged for current filter.
                </div>
              )}
            </div>
          </div>

          {/* Staff IPC Training */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Staff Infection Prevention Training &amp; Refreshers
                </h2>
                <p className="text-xs text-slate-500">
                  Internal training completion, refresher cycles, and staff acknowledgements (non-certifying operational log).
                </p>
              </div>
              {canManageTraining && !isReadOnlyAccountant && (
                <button
                  type="button"
                  onClick={() => setTrainingModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Record IPC Training
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2.5 pr-3 font-semibold">Code</th>
                    <th className="py-2.5 pr-3 font-semibold">Staff Member</th>
                    <th className="py-2.5 pr-3 font-semibold">Topic &amp; Mode</th>
                    <th className="py-2.5 pr-3 font-semibold">Session / Refresher Due</th>
                    <th className="py-2.5 pr-3 font-semibold">Status</th>
                    <th className="py-2.5 font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredStaffTraining.map((trn) => {
                    const overdue = isTrainingRefresherDueOrOverdue(trn, todayStr);
                    const canAck =
                      trn.completed &&
                      !trn.acknowledgedByStaff &&
                      canRoleAcknowledgeIpcTraining(actorContext, trn);

                    return (
                      <tr key={trn.id} className="text-slate-700 dark:text-slate-200">
                        <td className="py-3 pr-3 font-mono font-semibold text-teal-700 dark:text-teal-400">
                          {trn.trainingCode}
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-semibold">{trn.staffName}</div>
                          <div className="text-[11px] text-slate-500">
                            {trn.staffRole} · {trn.department}
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-semibold">{trn.topicTitle}</div>
                          <div className="text-[11px] text-slate-500">
                            {trn.trainingCategory} · {trn.deliveryMode} (Trainer: {trn.trainerName})
                          </div>
                        </td>
                        <td className="py-3 pr-3 tabular-nums">
                          <div>Session: {trn.sessionDate}</div>
                          <div
                            className={`text-[11px] ${
                              overdue ? 'text-rose-600 font-semibold' : 'text-slate-500'
                            }`}
                          >
                            Refresher Due: {trn.nextRefresherDueDate}
                            {overdue ? ' (Due/Overdue)' : ''}
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          {trn.acknowledgedByStaff ? (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 text-[11px] font-semibold">
                              Acknowledged
                            </span>
                          ) : trn.completed ? (
                            <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 text-[11px] font-semibold">
                              Awaiting Staff Acknowledgement
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 text-[11px] font-semibold">
                              Scheduled / Incomplete
                            </span>
                          )}
                        </td>
                        <td className="py-3">
                          {canAck && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleAcknowledgeTraining(trn)}
                              className="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Acknowledge
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredStaffTraining.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        No staff IPC training records found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODALS ==================== */}

      {/* Policy Create / Revise Modal */}
      {policyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePolicy}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingPolicy ? `Revise Policy ${editingPolicy.policyCode}` : 'New Infection Prevention Policy'}
              </h3>
              <button type="button" onClick={() => setPolicyModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Policy Title</label>
                <input
                  required
                  value={policyForm.title}
                  onChange={(e) => setPolicyForm({ ...policyForm, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Category</label>
                <select
                  value={policyForm.category}
                  onChange={(e) =>
                    setPolicyForm({ ...policyForm, category: e.target.value as IpcPolicyCategory })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {IPC_POLICY_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Effective Date</label>
                  <input
                    type="date"
                    required
                    value={policyForm.effectiveDate}
                    onChange={(e) => setPolicyForm({ ...policyForm, effectiveDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Review Date</label>
                  <input
                    type="date"
                    required
                    value={policyForm.reviewDate}
                    onChange={(e) => setPolicyForm({ ...policyForm, reviewDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Instructions</label>
                <textarea
                  required
                  rows={4}
                  value={policyForm.instructions}
                  onChange={(e) => setPolicyForm({ ...policyForm, instructions: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              {editingPolicy && (
                <div>
                  <label className="block font-semibold mb-1">Version Change Summary</label>
                  <input
                    required
                    value={policyForm.changeSummary}
                    onChange={(e) => setPolicyForm({ ...policyForm, changeSummary: e.target.value })}
                    placeholder="Reason for revision..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPolicyModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {editingPolicy ? 'Save Revision' : 'Save Draft for Admin Approval'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Policy Version History Modal */}
      {policyHistoryTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Version History — {policyHistoryTarget.policyCode}
              </h3>
              <button type="button" onClick={() => setPolicyHistoryTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3">
              {policyHistoryTarget.versionHistory.map((ver) => (
                <div
                  key={ver.versionNumber}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between font-semibold">
                    <span>
                      v{ver.versionNumber} · {ver.status}
                    </span>
                    <span className="text-[11px] text-slate-500">{ver.updatedByName}</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Effective {ver.effectiveDate} · Review {ver.reviewDate}
                  </div>
                  <p className="text-[11px] text-slate-700 dark:text-slate-300">{ver.changeSummary}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Hand Hygiene Observation Modal */}
      {hhModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleRecordHandHygiene}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Log Hand Hygiene Observation (Zero Patient PII)
              </h3>
              <button type="button" onClick={() => setHhModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Department</label>
                  <input
                    required
                    value={hhForm.department}
                    onChange={(e) => setHhForm({ ...hhForm, department: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Area / Location</label>
                  <input
                    required
                    value={hhForm.areaOrLocation}
                    onChange={(e) => setHhForm({ ...hhForm, areaOrLocation: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={hhForm.observationDate}
                    onChange={(e) => setHhForm({ ...hhForm, observationDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Time</label>
                  <input
                    type="time"
                    required
                    value={hhForm.observationTime}
                    onChange={(e) => setHhForm({ ...hhForm, observationTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Shift</label>
                  <select
                    value={hhForm.shift}
                    onChange={(e) =>
                      setHhForm({ ...hhForm, shift: e.target.value as HandHygieneShift })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {HAND_HYGIENE_SHIFTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Observation Category</label>
                  <select
                    value={hhForm.observationCategory}
                    onChange={(e) =>
                      setHhForm({
                        ...hhForm,
                        observationCategory: e.target.value as HandHygieneObservationCategory,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {HAND_HYGIENE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Outcome</label>
                  <select
                    value={hhForm.outcome}
                    onChange={(e) =>
                      setHhForm({ ...hhForm, outcome: e.target.value as HandHygieneOutcome })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="Compliant">Compliant</option>
                    <option value="Non-Compliant">Non-Compliant</option>
                    <option value="Not Observed">Not Observed</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Responsible Staff (Optional)</label>
                <select
                  value={hhForm.responsibleStaffUid}
                  onChange={(e) => setHhForm({ ...hhForm, responsibleStaffUid: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="">General Area / Team Observation</option>
                  {branchStaffOptions.map((s) => (
                    <option key={s.id} value={s.uid || s.id}>
                      {s.name} ({s.role})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Corrective Guidance (Optional)</label>
                <textarea
                  rows={2}
                  value={hhForm.correctiveGuidance}
                  onChange={(e) => setHhForm({ ...hhForm, correctiveGuidance: e.target.value })}
                  placeholder="Do not enter patient names, IDs, or diagnoses..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setHhModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Save Observation
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Hand Hygiene Guidance Modal */}
      {hhGuidanceTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveGuidance}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Corrective Guidance — {hhGuidanceTarget.observationCode}
              </h3>
              <button type="button" onClick={() => setHhGuidanceTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <textarea
              required
              rows={3}
              value={hhGuidanceInput}
              onChange={(e) => setHhGuidanceInput(e.target.value)}
              placeholder="Supervisory coaching or protocol reminder (zero patient PII)..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setHhGuidanceTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Save Guidance
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Cleaning Schedule Modal */}
      {scheduleModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSchedule}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Create Cleaning &amp; Disinfection Schedule
              </h3>
              <button type="button" onClick={() => setScheduleModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Department</label>
                  <input
                    required
                    value={scheduleForm.department}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, department: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Area Type</label>
                  <select
                    value={scheduleForm.areaType}
                    onChange={(e) =>
                      setScheduleForm({ ...scheduleForm, areaType: e.target.value as CleaningAreaType })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {CLEANING_AREA_TYPES.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Area or Equipment Name</label>
                <input
                  required
                  value={scheduleForm.areaOrEquipmentName}
                  onChange={(e) =>
                    setScheduleForm({ ...scheduleForm, areaOrEquipmentName: e.target.value })
                  }
                  placeholder="e.g., Procedure Room 2 Examination Surfaces"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Cleaning Category</label>
                  <select
                    value={scheduleForm.cleaningCategory}
                    onChange={(e) =>
                      setScheduleForm({
                        ...scheduleForm,
                        cleaningCategory: e.target.value as CleaningCategory,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {CLEANING_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Frequency</label>
                  <select
                    value={scheduleForm.frequency}
                    onChange={(e) =>
                      setScheduleForm({
                        ...scheduleForm,
                        frequency: e.target.value as CleaningFrequency,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {CLEANING_FREQUENCIES.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {scheduleForm.frequency === 'Custom' && (
                <div>
                  <label className="block font-semibold mb-1">Custom Interval (Days)</label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    required
                    value={scheduleForm.customIntervalDays}
                    onChange={(e) =>
                      setScheduleForm({
                        ...scheduleForm,
                        customIntervalDays: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Assigned Staff</label>
                  <select
                    required
                    value={scheduleForm.assignedStaffUid}
                    onChange={(e) =>
                      setScheduleForm({ ...scheduleForm, assignedStaffUid: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="">Select staff...</option>
                    {branchStaffOptions.map((s) => (
                      <option key={s.id} value={s.uid || s.id}>
                        {s.name} ({s.role})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">First Due Date</label>
                  <input
                    type="date"
                    required
                    value={scheduleForm.nextDueDate}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, nextDueDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Cleaning Instructions</label>
                <textarea
                  required
                  rows={2}
                  value={scheduleForm.instructions}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, instructions: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setScheduleModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Create Schedule
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Task Missed / Incomplete / Delayed Modal */}
      {taskFlagTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleFlagTaskSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Flag Cleaning Task — {taskFlagTarget.taskCode}
              </h3>
              <button type="button" onClick={() => setTaskFlagTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <select
                value={taskFlagForm.status}
                onChange={(e) =>
                  setTaskFlagForm({
                    ...taskFlagForm,
                    status: e.target.value as 'Missed' | 'Incomplete' | 'Delayed',
                  })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="Missed">Missed</option>
                <option value="Incomplete">Incomplete</option>
                <option value="Delayed">Delayed</option>
              </select>
              <textarea
                required
                rows={3}
                value={taskFlagForm.reason}
                onChange={(e) => setTaskFlagForm({ ...taskFlagForm, reason: e.target.value })}
                placeholder="Reason (minimum 5 characters)..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTaskFlagTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer"
              >
                Save Flag
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Equipment Disinfection Modal */}
      {equipmentModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleRecordEquipmentDisinfection}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Log Equipment Disinfection Cycle (Phase 59 Asset)
              </h3>
              <button type="button" onClick={() => setEquipmentModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Clinic Asset</label>
                <select
                  required
                  value={eqForm.assetId}
                  onChange={(e) => setEqForm({ ...eqForm, assetId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {branchAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.assetCode} — {a.name} ({a.department})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Disinfection Method</label>
                <select
                  value={eqForm.disinfectionMethod}
                  onChange={(e) =>
                    setEqForm({
                      ...eqForm,
                      disinfectionMethod: e.target.value as EquipmentDisinfectionMethod,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {EQUIPMENT_DISINFECTION_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Activity Date</label>
                  <input
                    type="date"
                    required
                    value={eqForm.activityDate}
                    onChange={(e) => setEqForm({ ...eqForm, activityDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Activity Time</label>
                  <input
                    type="time"
                    required
                    value={eqForm.activityTime}
                    onChange={(e) => setEqForm({ ...eqForm, activityTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Condition Observed</label>
                  <select
                    value={eqForm.conditionObserved}
                    onChange={(e) =>
                      setEqForm({
                        ...eqForm,
                        conditionObserved: e.target.value as
                          | 'Normal'
                          | 'Defect / Contamination Concern',
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="Normal">Normal</option>
                    <option value="Defect / Contamination Concern">
                      Defect / Contamination Concern (Triggers Phase 60 Maintenance)
                    </option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Supply Cost (INR ₹, optional)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={eqForm.supplyCostRupees}
                    onChange={(e) => setEqForm({ ...eqForm, supplyCostRupees: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>
              {eqForm.conditionObserved === 'Defect / Contamination Concern' && (
                <div>
                  <label className="block font-semibold mb-1">Defect / Contamination Description</label>
                  <textarea
                    required
                    rows={2}
                    value={eqForm.defectNotes}
                    onChange={(e) => setEqForm({ ...eqForm, defectNotes: e.target.value })}
                    placeholder="Describe defect/seal/cycle concern..."
                    className="w-full px-3 py-2 rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50/40 dark:bg-rose-950/20"
                  />
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEquipmentModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Log Disinfection
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Report IPC Incident Modal */}
      {incidentModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleReportIncident}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Report Infection Control Incident (Zero Patient PII)
              </h3>
              <button type="button" onClick={() => setIncidentModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Department</label>
                  <input
                    required
                    value={incForm.department}
                    onChange={(e) => setIncForm({ ...incForm, department: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Room / Area</label>
                  <input
                    required
                    value={incForm.roomOrArea}
                    onChange={(e) => setIncForm({ ...incForm, roomOrArea: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Category</label>
                  <select
                    value={incForm.category}
                    onChange={(e) =>
                      setIncForm({ ...incForm, category: e.target.value as IpcIncidentCategory })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {IPC_INCIDENT_CATEGORIES.filter((cat) =>
                      currentUser?.role === 'Receptionist'
                        ? cat === 'Environmental Hygiene Breach' ||
                          cat === 'Spill / Biohazard Exposure' ||
                          cat === 'Other Infection Control Incident'
                        : true
                    ).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Severity</label>
                  <select
                    value={incForm.severity}
                    onChange={(e) =>
                      setIncForm({ ...incForm, severity: e.target.value as IpcIncidentSeverity })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {IPC_INCIDENT_SEVERITIES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={incForm.incidentDate}
                    onChange={(e) => setIncForm({ ...incForm, incidentDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Time</label>
                  <input
                    type="time"
                    required
                    value={incForm.incidentTime}
                    onChange={(e) => setIncForm({ ...incForm, incidentTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Incident Title</label>
                <input
                  required
                  value={incForm.title}
                  onChange={(e) => setIncForm({ ...incForm, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Incident Description</label>
                <textarea
                  required
                  rows={2}
                  value={incForm.description}
                  onChange={(e) => setIncForm({ ...incForm, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Immediate Action Taken</label>
                <textarea
                  required
                  rows={2}
                  value={incForm.immediateAction}
                  onChange={(e) => setIncForm({ ...incForm, immediateAction: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              {canViewRestrictedNotes && (
                <div>
                  <label className="block font-semibold mb-1">
                    Restricted Sensitive Follow-Up Summary (Admin / Doctor only)
                  </label>
                  <textarea
                    rows={2}
                    value={incForm.restrictedSensitiveSummary}
                    onChange={(e) =>
                      setIncForm({ ...incForm, restrictedSensitiveSummary: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/30 dark:bg-rose-950/20"
                  />
                </div>
              )}
              <div>
                <label className="block font-semibold mb-1">Remediation Expense (INR ₹, optional)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={incForm.expenseRupees}
                  onChange={(e) => setIncForm({ ...incForm, expenseRupees: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIncidentModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer"
              >
                Submit Incident Report
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Incident Transition Modal */}
      {incidentReviewTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleTransitionIncident}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Transition Incident — {incidentReviewTarget.incidentCode}
              </h3>
              <button type="button" onClick={() => setIncidentReviewTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Next Status</label>
                <select
                  value={incReviewForm.nextStatus}
                  onChange={(e) =>
                    setIncReviewForm({
                      ...incReviewForm,
                      nextStatus: e.target.value as InfectionControlIncidentRecord['status'],
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {incidentReviewTarget.status !== 'Resolved' && (
                    <>
                      <option value="Under Review">Under Review</option>
                      <option value="Action Required">Action Required</option>
                      <option value="Resolved">Resolved</option>
                    </>
                  )}
                  {incidentReviewTarget.status === 'Resolved' && (
                    <>
                      <option value="Action Required">Reopen (Action Required)</option>
                      {canCloseIncidents && <option value="Closed">Closed (Admin Final)</option>}
                    </>
                  )}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Follow-Up Notes</label>
                <textarea
                  rows={2}
                  value={incReviewForm.followUpNotes}
                  onChange={(e) =>
                    setIncReviewForm({ ...incReviewForm, followUpNotes: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              {incReviewForm.nextStatus === 'Resolved' && (
                <div>
                  <label className="block font-semibold mb-1">Resolution Notes (Required)</label>
                  <textarea
                    required
                    rows={2}
                    value={incReviewForm.resolutionNotes}
                    onChange={(e) =>
                      setIncReviewForm({ ...incReviewForm, resolutionNotes: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIncidentReviewTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Update Status
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Audit Modal */}
      {auditModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateAudit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Create Infection Control Audit
              </h3>
              <button type="button" onClick={() => setAuditModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Audit Title</label>
                <input
                  required
                  value={auditForm.title}
                  onChange={(e) => setAuditForm({ ...auditForm, title: e.target.value })}
                  placeholder="e.g., Monthly OPD & Procedure Infection Control Audit"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Department</label>
                  <input
                    required
                    value={auditForm.department}
                    onChange={(e) => setAuditForm({ ...auditForm, department: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Mode</label>
                  <select
                    value={auditForm.auditMode}
                    onChange={(e) =>
                      setAuditForm({ ...auditForm, auditMode: e.target.value as IpcAuditMode })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="Scheduled">Scheduled</option>
                    <option value="Ad-Hoc">Ad-Hoc</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Scheduled Date</label>
                  <input
                    type="date"
                    required
                    value={auditForm.scheduledDate}
                    onChange={(e) => setAuditForm({ ...auditForm, scheduledDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Assigned Auditor (Admin/Doctor)</label>
                <select
                  value={auditForm.auditorUid}
                  onChange={(e) => setAuditForm({ ...auditForm, auditorUid: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="">Select lead auditor...</option>
                  {branchStaffOptions
                    .filter((s) => s.role === 'Admin' || s.role === 'Doctor')
                    .map((s) => (
                      <option key={s.id} value={s.uid || s.id}>
                        {s.name} ({s.role})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  Checklist Items (Category|Label|Required per line)
                </label>
                <textarea
                  rows={4}
                  value={auditForm.itemsText}
                  onChange={(e) => setAuditForm({ ...auditForm, itemsText: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-[11px]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAuditModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Create Audit
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Submit Audit Findings Modal */}
      {auditFindingsTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitAuditFindings}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Submit Audit Findings — {auditFindingsTarget.auditCode}
              </h3>
              <button type="button" onClick={() => setAuditFindingsTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="space-y-2">
                {auditFindingsState.checklistItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60"
                  >
                    <div>
                      <span className="font-semibold text-slate-500">[{item.category}] </span>
                      <span>{item.label}</span>
                    </div>
                    <select
                      value={item.result}
                      onChange={(e) => {
                        const next = [...auditFindingsState.checklistItems];
                        next[idx] = {
                          ...next[idx],
                          result: e.target.value as IpcAuditChecklistItem['result'],
                        };
                        setAuditFindingsState({ ...auditFindingsState, checklistItems: next });
                      }}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      <option value="Pending">Pending</option>
                      <option value="Pass">Pass</option>
                      <option value="Fail">Fail</option>
                      <option value="N/A">N/A</option>
                    </select>
                  </div>
                ))}
              </div>
              <div>
                <label className="block font-semibold mb-1">Observations</label>
                <textarea
                  required
                  rows={2}
                  value={auditFindingsState.observations}
                  onChange={(e) =>
                    setAuditFindingsState({ ...auditFindingsState, observations: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Findings Summary</label>
                <textarea
                  required
                  rows={2}
                  value={auditFindingsState.findingsSummary}
                  onChange={(e) =>
                    setAuditFindingsState({ ...auditFindingsState, findingsSummary: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">
                    Private Storage Evidence Keys (comma-separated, e.g. ipc-docs/audit-1.pdf)
                  </label>
                  <input
                    value={auditFindingsState.evidenceKeysText}
                    onChange={(e) =>
                      setAuditFindingsState({
                        ...auditFindingsState,
                        evidenceKeysText: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Audit Expense (INR ₹, optional)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={auditFindingsState.expenseRupees}
                    onChange={(e) =>
                      setAuditFindingsState({
                        ...auditFindingsState,
                        expenseRupees: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAuditFindingsTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Submit Findings
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Corrective Action Modal */}
      {actionModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateCorrectiveAction}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Assign IPC Corrective Action
              </h3>
              <button type="button" onClick={() => setActionModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Source Type</label>
                  <select
                    value={actionForm.sourceType}
                    onChange={(e) =>
                      setActionForm({
                        ...actionForm,
                        sourceType: e.target.value as IpcCorrectiveActionSourceType,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="Audit">Audit Finding</option>
                    <option value="Hand Hygiene">Hand Hygiene Observation</option>
                    <option value="Cleaning Task">Cleaning Task</option>
                    <option value="Equipment Disinfection">Equipment Disinfection</option>
                    <option value="Incident">Infection Control Incident</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Source Code</label>
                  <input
                    required
                    value={actionForm.sourceCode}
                    onChange={(e) => setActionForm({ ...actionForm, sourceCode: e.target.value })}
                    placeholder="e.g., ICINC-2026-0001"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Action Title</label>
                <input
                  required
                  value={actionForm.title}
                  onChange={(e) => setActionForm({ ...actionForm, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Description</label>
                <textarea
                  required
                  rows={2}
                  value={actionForm.description}
                  onChange={(e) => setActionForm({ ...actionForm, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Priority</label>
                  <select
                    value={actionForm.priority}
                    onChange={(e) =>
                      setActionForm({
                        ...actionForm,
                        priority: e.target.value as IpcIncidentSeverity,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {IPC_INCIDENT_SEVERITIES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Assignee</label>
                  <select
                    required
                    value={actionForm.assignedToUid}
                    onChange={(e) =>
                      setActionForm({ ...actionForm, assignedToUid: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="">Select staff...</option>
                    {branchStaffOptions.map((s) => (
                      <option key={s.id} value={s.uid || s.id}>
                        {s.name} ({s.role})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Target Date</label>
                  <input
                    type="date"
                    required
                    value={actionForm.targetDate}
                    onChange={(e) => setActionForm({ ...actionForm, targetDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActionModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Assign Action
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Update Corrective Action Modal */}
      {actionUpdateTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleUpdateCorrectiveAction}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Update Action — {actionUpdateTarget.actionCode}
              </h3>
              <button type="button" onClick={() => setActionUpdateTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Next Status</label>
                <select
                  value={actionUpdateForm.nextStatus}
                  onChange={(e) =>
                    setActionUpdateForm({
                      ...actionUpdateForm,
                      nextStatus: e.target.value as IpcCorrectiveActionRecord['status'],
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {actionUpdateTarget.status === 'Pending' && (
                    <>
                      <option value="In Progress">In Progress</option>
                      <option value="Completed">Completed</option>
                    </>
                  )}
                  {actionUpdateTarget.status === 'In Progress' && (
                    <option value="Completed">Completed</option>
                  )}
                  {actionUpdateTarget.status === 'Completed' && (
                    <>
                      <option value="In Progress">Reopen (In Progress)</option>
                      {canVerifyActions && <option value="Verified">Verified &amp; Closed (Admin)</option>}
                    </>
                  )}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Progress / Verification Notes</label>
                <textarea
                  rows={2}
                  value={actionUpdateForm.notes}
                  onChange={(e) =>
                    setActionUpdateForm({ ...actionUpdateForm, notes: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  Private Storage Evidence Keys (optional, e.g. ipc-docs/fix-photo.jpg)
                </label>
                <input
                  value={actionUpdateForm.evidenceKeysText}
                  onChange={(e) =>
                    setActionUpdateForm({
                      ...actionUpdateForm,
                      evidenceKeysText: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActionUpdateTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Save Update
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Record Staff Training Modal */}
      {trainingModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleRecordTraining}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Record Staff Infection Prevention Training
              </h3>
              <button type="button" onClick={() => setTrainingModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Staff Member</label>
                  <select
                    required
                    value={trainingForm.staffUid}
                    onChange={(e) => setTrainingForm({ ...trainingForm, staffUid: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="">Select staff...</option>
                    {branchStaffOptions.map((s) => (
                      <option key={s.id} value={s.uid || s.id}>
                        {s.name} ({s.role})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Category</label>
                  <select
                    value={trainingForm.trainingCategory}
                    onChange={(e) =>
                      setTrainingForm({
                        ...trainingForm,
                        trainingCategory: e.target.value as IpcTrainingCategory,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {IPC_TRAINING_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Topic Title</label>
                <input
                  required
                  value={trainingForm.topicTitle}
                  onChange={(e) => setTrainingForm({ ...trainingForm, topicTitle: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Session Date</label>
                  <input
                    type="date"
                    required
                    value={trainingForm.sessionDate}
                    onChange={(e) =>
                      setTrainingForm({ ...trainingForm, sessionDate: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Refresher Cycle (Days)</label>
                  <input
                    type="number"
                    min={7}
                    max={1095}
                    required
                    value={trainingForm.refresherCycleDays}
                    onChange={(e) =>
                      setTrainingForm({
                        ...trainingForm,
                        refresherCycleDays: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Trainer Name</label>
                  <input
                    required
                    value={trainingForm.trainerName}
                    onChange={(e) =>
                      setTrainingForm({ ...trainingForm, trainerName: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Delivery Mode</label>
                  <select
                    value={trainingForm.deliveryMode}
                    onChange={(e) =>
                      setTrainingForm({
                        ...trainingForm,
                        deliveryMode: e.target.value as StaffIpcTrainingRecord['deliveryMode'],
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="In-Person Session">In-Person Session</option>
                    <option value="Practical Competency Check">Practical Competency Check</option>
                    <option value="Policy Walkthrough">Policy Walkthrough</option>
                  </select>
                </div>
                <div className="flex items-center gap-2 pt-5">
                  <input
                    id="training-completed"
                    type="checkbox"
                    checked={trainingForm.completed}
                    onChange={(e) =>
                      setTrainingForm({ ...trainingForm, completed: e.target.checked })
                    }
                  />
                  <label htmlFor="training-completed" className="font-semibold">
                    Session Completed
                  </label>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTrainingModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Save Training Record
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
