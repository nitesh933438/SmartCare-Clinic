import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  ClinicWorkflowTask,
  WorkflowAutomationRuleConfig,
  WorkflowTaskCategory,
  WorkflowTaskLifecycleStatus,
  WorkflowTaskPriority,
  WorkflowTaskSourceModule,
} from '../types/clinic';
import {
  CLINICAL_DOCTOR_BOUNDARY_CATEGORIES,
  WORKFLOW_TASK_CATEGORIES,
  WORKFLOW_TASK_PRIORITIES,
  WORKFLOW_TASK_STATUSES,
  WorkflowTaskActor,
  aggregateWorkflowTaskDashboardSummary,
  canAccessWorkflowTask,
  canCreateWorkflowTask,
  canManageWorkflowTaskAssignment,
  canRoleConfigureAutomationRules,
  canStaffAccessDepartment,
  computeTaskOverdueDays,
  isTaskDueSoon,
  isWorkflowTaskActive,
  isWorkflowTaskOverdue,
  maskPatientReferenceForViewer,
  validateTaskAssigneeEligibility,
} from '../lib/workflowTasks';
import { canStaffAccessBranch } from '../lib/branchIsolation';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  Clock,
  Filter,
  History,
  Info,
  ListTodo,
  Lock,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  UserPlus,
  X,
} from 'lucide-react';

type TasksViewTab =
  | 'my'
  | 'branch'
  | 'department'
  | 'overdue'
  | 'completed'
  | 'history'
  | 'automation';

const SOURCE_MODULE_OPTIONS: Array<{ value: WorkflowTaskSourceModule; label: string }> = [
  { value: 'manual', label: 'Manual Operational Task' },
  { value: 'appointments', label: 'Appointments & Queue' },
  { value: 'followUps', label: 'Patient Follow-Ups' },
  { value: 'carePlans', label: 'Clinical Care Plans' },
  { value: 'clinicalSafety', label: 'Clinical Safety Observations' },
  { value: 'clinicalQa', label: 'Clinical QA Cases' },
  { value: 'laboratory', label: 'Laboratory' },
  { value: 'radiology', label: 'Radiology' },
  { value: 'pharmacy', label: 'Pharmacy' },
  { value: 'medicineInventory', label: 'Medicine Inventory' },
  { value: 'patients', label: 'Patient Administration' },
  { value: 'staffPerformance', label: 'Staff Performance & Development' },
  { value: 'staffWellness', label: 'Staff Wellness & Workplace Safety' },
  { value: 'patientEducation', label: 'Patient Education & Preventive Care' },
];

export const TasksPage: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    workflowTasks,
    workflowAutomationRules,
    staff,
    branches,
    departments,
    activeBranchId,
    leaveRequests,
    patients,
    canPerform,
    getClinicToday,
    formatDate,
    formatDateTime,
    saveWorkflowAutomationRule,
    createWorkflowTask,
    assignWorkflowTask,
    updateWorkflowTaskPriorityDue,
    transitionWorkflowTask,
    addWorkflowTaskNote,
    escalateWorkflowTask,
    runWorkflowAutomationSweep,
    checkWorkflowTaskDueAndEscalationNotifications,
    automationSettings,
  } = useData();

  const todayIso = getClinicToday();
  const didCheckAlertsRef = useRef(false);

  const actor: WorkflowTaskActor | null = useMemo(() => {
    if (!currentUser) return null;
    const matchedStaff = staff.find(
      (s) => s.uid === currentUser.id || s.id === currentUser.id
    );
    return {
      uid: currentUser.uid || currentUser.id,
      name: currentUser.name,
      role: currentUser.role,
      status: currentUser.status,
      branchId: currentUser.branchId || matchedStaff?.branchId,
      branchIds: currentUser.branchIds || matchedStaff?.branchIds,
      department: currentUser.department || matchedStaff?.department,
      departmentIds: matchedStaff?.departmentIds,
    };
  }, [currentUser, staff]);

  const canViewModule = canPerform('tasks', 'view');
  const canViewPatientsModule =
    canPerform('patients', 'view') && actor?.role !== 'Accountant';
  const canConfigureAutomation = canRoleConfigureAutomationRules(actor);
  const canRunAutomation = Boolean(actor && actor.role !== 'Accountant');

  const defaultBranchId =
    activeBranchId && activeBranchId !== 'all'
      ? activeBranchId
      : actor?.branchId || branches[0]?.id || 'branch-main';

  const canCreateInDefaultBranch = canCreateWorkflowTask(actor, defaultBranchId);

  const [activeTab, setActiveTab] = useState<TasksViewTab>('my');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  // Filters
  const [branchFilter, setBranchFilter] = useState<string>(
    activeBranchId && activeBranchId !== 'all' ? activeBranchId : 'all'
  );
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [dueFilter, setDueFilter] = useState<string>('all');
  const [exactDueDateFilter, setExactDueDateFilter] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  // Create Modal State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createTitle, setCreateTitle] = useState('');
  const [createDesc, setCreateDesc] = useState('');
  const [createCategory, setCreateCategory] =
    useState<WorkflowTaskCategory>('Administrative Task');
  const [createCustomCategory, setCreateCustomCategory] = useState('');
  const [createBranchId, setCreateBranchId] = useState<string>(defaultBranchId);
  const [createDepartmentName, setCreateDepartmentName] = useState<string>(
    departments[0]?.name || 'Front Desk & Patient Triage'
  );
  const [createPriority, setCreatePriority] = useState<WorkflowTaskPriority>('Medium');
  const [createDueDate, setCreateDueDate] = useState<string>(todayIso);
  const [createAssigneeId, setCreateAssigneeId] = useState<string>('');
  const [createPatientId, setCreatePatientId] = useState<string>('');
  const [createSourceModule, setCreateSourceModule] =
    useState<WorkflowTaskSourceModule>('manual');
  const [createSourceRef, setCreateSourceRef] = useState<string>('');

  // Task Drawer Action States
  const [assignStaffId, setAssignStaffId] = useState<string>('');
  const [assignReason, setAssignReason] = useState<string>('');
  const [metaPriority, setMetaPriority] = useState<WorkflowTaskPriority>('Medium');
  const [metaDueDate, setMetaDueDate] = useState<string>('');
  const [metaReason, setMetaReason] = useState<string>('');
  const [noteText, setNoteText] = useState<string>('');
  const [noteClarification, setNoteClarification] = useState<boolean>(false);
  const [transitionReason, setTransitionReason] = useState<string>('');
  const [escalateSupervisorId, setEscalateSupervisorId] = useState<string>('');
  const [escalateReason, setEscalateReason] = useState<string>('');

  // Automation Rule Editing
  const [editingRule, setEditingRule] = useState<WorkflowAutomationRuleConfig | null>(null);

  useEffect(() => {
    if (!didCheckAlertsRef.current && canViewModule && workflowTasks.length > 0) {
      didCheckAlertsRef.current = true;
      checkWorkflowTaskDueAndEscalationNotifications();
    }
  }, [canViewModule, workflowTasks.length, checkWorkflowTaskDueAndEscalationNotifications]);

  // Keep branch filter synced when active global branch changes
  useEffect(() => {
    if (activeBranchId && activeBranchId !== 'all') {
      setBranchFilter(activeBranchId);
      setCreateBranchId(activeBranchId);
    }
  }, [activeBranchId]);

  const accessibleTasks = useMemo(() => {
    if (!actor || !canViewModule) return [];
    return workflowTasks.filter((t) => canAccessWorkflowTask(actor, t, departments));
  }, [workflowTasks, actor, canViewModule, departments]);

  const summary = useMemo(
    () =>
      aggregateWorkflowTaskDashboardSummary({
        tasks: accessibleTasks,
        branches,
        actor,
        departments,
      }),
    [accessibleTasks, branches, actor, departments]
  );

  const selectedTask: ClinicWorkflowTask | null = useMemo(
    () => accessibleTasks.find((t) => t.id === selectedTaskId) || null,
    [accessibleTasks, selectedTaskId]
  );

  useEffect(() => {
    if (selectedTask) {
      setAssignStaffId(selectedTask.assignedToUid || '');
      setAssignReason('');
      setMetaPriority(selectedTask.priority);
      setMetaDueDate(selectedTask.dueDate);
      setMetaReason('');
      setNoteText('');
      setNoteClarification(false);
      setTransitionReason('');
      setEscalateReason('');
      setEscalateSupervisorId('');
    }
  }, [selectedTask?.id]);

  const filteredTasks = useMemo(() => {
    return accessibleTasks.filter((t) => {
      // Tab filter
      if (activeTab === 'my') {
        if (!actor?.uid || t.assignedToUid !== actor.uid || !isWorkflowTaskActive(t.status)) {
          return false;
        }
      } else if (activeTab === 'branch') {
        if (branchFilter !== 'all' && t.branchId !== branchFilter) return false;
      } else if (activeTab === 'department') {
        if (departmentFilter !== 'all') {
          if (t.departmentName !== departmentFilter) return false;
        } else if (actor && actor.role !== 'Admin') {
          if (!canStaffAccessDepartment(actor, t.departmentName, t.departmentId, departments)) {
            return false;
          }
        }
      } else if (activeTab === 'overdue') {
        if (!isWorkflowTaskOverdue(t, branches)) return false;
      } else if (activeTab === 'completed') {
        if (t.status !== 'Completed' && t.status !== 'Cancelled') return false;
      }

      if (branchFilter !== 'all' && activeTab !== 'branch' && t.branchId !== branchFilter) {
        return false;
      }
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (assigneeFilter !== 'all') {
        if (assigneeFilter === 'unassigned') {
          if (t.assignedToUid) return false;
        } else if (t.assignedToUid !== assigneeFilter) {
          return false;
        }
      }
      if (dueFilter === 'overdue' && !isWorkflowTaskOverdue(t, branches)) return false;
      if (dueFilter === 'due_today' && t.dueDate !== todayIso) return false;
      if (dueFilter === 'due_soon' && !isTaskDueSoon(t, branches, 2)) return false;
      if (exactDueDateFilter && t.dueDate !== exactDueDateFilter) return false;

      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const masked = maskPatientReferenceForViewer(actor, t, canViewPatientsModule);
        const hay = [
          t.taskReference,
          t.title,
          t.description,
          t.category,
          t.departmentName,
          t.assignedToName || '',
          masked.patientCode || '',
          masked.sourceSummary || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [
    accessibleTasks,
    activeTab,
    actor,
    branchFilter,
    departmentFilter,
    departments,
    branches,
    statusFilter,
    priorityFilter,
    categoryFilter,
    assigneeFilter,
    dueFilter,
    exactDueDateFilter,
    todayIso,
    searchTerm,
    canViewPatientsModule,
  ]);

  const flattenedHistoryEvents = useMemo(() => {
    const rows: Array<{
      eventId: string;
      taskId: string;
      taskReference: string;
      taskTitle: string;
      branchId: string;
      departmentName: string;
      action: string;
      performedByName: string;
      performedByRole: string;
      performedAt: string;
      reason?: string;
      notes?: string;
    }> = [];
    for (const t of accessibleTasks) {
      if (branchFilter !== 'all' && t.branchId !== branchFilter) continue;
      for (const h of t.history) {
        rows.push({
          eventId: h.id,
          taskId: t.id,
          taskReference: t.taskReference,
          taskTitle: t.title,
          branchId: t.branchId,
          departmentName: t.departmentName,
          action: h.action,
          performedByName: h.performedByName,
          performedByRole: h.performedByRole,
          performedAt: h.performedAt,
          reason: h.reason,
          notes: h.notes,
        });
      }
    }
    return rows.sort((a, b) => b.performedAt.localeCompare(a.performedAt));
  }, [accessibleTasks, branchFilter]);

  const departmentChoices = useMemo(() => {
    const names = new Set<string>();
    for (const d of departments) {
      if (d.active && d.name) names.add(d.name);
    }
    for (const s of staff) {
      if (s.employmentStatus === 'Active' && s.department) names.add(s.department);
    }
    return Array.from(names);
  }, [departments, staff]);

  const createEligibleStaff = useMemo(() => {
    return staff.filter((s) => {
      if (!s.uid || s.employmentStatus !== 'Active' || s.status === 'Inactive') return false;
      if (!canStaffAccessBranch(s, createBranchId)) return false;
      return true;
    });
  }, [staff, createBranchId]);

  const selectedTaskEligibleAssignees = useMemo(() => {
    if (!selectedTask) return [];
    return staff.filter((s) => {
      const res = validateTaskAssigneeEligibility({
        assignee: s,
        branchId: selectedTask.branchId,
        departmentName: selectedTask.departmentName,
        departmentId: selectedTask.departmentId,
        departments,
        leaves: leaveRequests,
        dueDate: selectedTask.dueDate,
      });
      return res.eligible;
    });
  }, [selectedTask, staff, departments, leaveRequests]);

  const selectedTaskEligibleSupervisors = useMemo(() => {
    if (!selectedTask) return [];
    return staff.filter(
      (s) =>
        Boolean(s.uid) &&
        s.employmentStatus === 'Active' &&
        s.status !== 'Inactive' &&
        (s.role === 'Admin' || s.role === 'Doctor') &&
        canStaffAccessBranch(s, selectedTask.branchId)
    );
  }, [selectedTask, staff]);

  if (!canViewModule) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center">
        <Lock className="w-8 h-8 text-slate-400 mx-auto mb-2" />
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Access Restricted
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Your role does not currently have permission to open Workflow &amp; Tasks.
        </p>
      </div>
    );
  }

  const runAction = async (fn: () => Promise<void>) => {
    setNotice(null);
    setIsBusy(true);
    try {
      await fn();
    } catch (err: any) {
      setNotice({
        type: 'err',
        text: err?.message || 'Unable to complete workflow action.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(async () => {
      const matchedDept = departments.find(
        (d) => d.name.trim().toLowerCase() === createDepartmentName.trim().toLowerCase()
      );
      const created = await createWorkflowTask({
        title: createTitle,
        description: createDesc,
        category: createCategory,
        customCategoryLabel:
          createCategory === 'Other Clinic-Defined Task' ? createCustomCategory : undefined,
        branchId: createBranchId,
        departmentId: matchedDept?.id,
        departmentName: createDepartmentName,
        priority: createPriority,
        dueDate: createDueDate,
        assigneeStaffId: createAssigneeId || undefined,
        relatedPatientId: canViewPatientsModule && createPatientId ? createPatientId : undefined,
        sourceModule: createSourceModule,
        sourceRecordReference: createSourceRef.trim() || undefined,
      });
      setIsCreateOpen(false);
      setCreateTitle('');
      setCreateDesc('');
      setCreateCustomCategory('');
      setCreateAssigneeId('');
      setCreatePatientId('');
      setCreateSourceRef('');
      setSelectedTaskId(created.id);
      setNotice({
        type: 'ok',
        text: `Created operational task ${created.taskReference}.`,
      });
    });
  };

  const handleAutomationSweep = async () => {
    await runAction(async () => {
      const res = await runWorkflowAutomationSweep({
        targetBranchId: branchFilter !== 'all' ? branchFilter : undefined,
      });
      setNotice({
        type: 'ok',
        text: `Evaluated ${res.evaluatedRuleCount} active rule(s): created ${res.createdTasks.length} new task(s), skipped ${res.skippedDuplicates} existing idempotent trigger(s).`,
      });
    });
  };

  const priorityBadgeClass = (priority: WorkflowTaskPriority) => {
    switch (priority) {
      case 'Urgent':
        return 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800';
      case 'High':
        return 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800';
      case 'Medium':
        return 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border-sky-200 dark:border-sky-800';
      default:
        return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700';
    }
  };

  const statusTagClass = (status: WorkflowTaskLifecycleStatus) => {
    switch (status) {
      case 'Completed':
        return 'text-emerald-700 dark:text-emerald-400';
      case 'Cancelled':
        return 'text-slate-500 dark:text-slate-400';
      case 'Waiting':
      case 'Reopened':
        return 'text-amber-700 dark:text-amber-400';
      case 'In Progress':
        return 'text-teal-700 dark:text-teal-400';
      default:
        return 'text-sky-700 dark:text-sky-400';
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ListTodo className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
            <h1 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
              Clinical Workflow Automation &amp; Task Management
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Operational coordination across branches and departments · Tasks never replace clinician authorization
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              checkWorkflowTaskDueAndEscalationNotifications();
              setNotice({
                type: 'ok',
                text: 'Checked branch due-soon and overdue task escalation reminders.',
              });
            }}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" />
            Check Due Alerts
          </button>

          {canRunAutomation && (
            <button
              type="button"
              disabled={isBusy}
              onClick={handleAutomationSweep}
              className="px-3 py-1.5 rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 text-xs font-semibold text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/50 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
              Run Automation Evaluation
            </button>
          )}

          {canCreateInDefaultBranch && (
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Task
            </button>
          )}
        </div>
      </div>

      {/* Clinical Boundary Banner */}
      <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
        <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <span>
          <strong className="font-semibold text-slate-800 dark:text-slate-100">
            Clinical Boundary:
          </strong>{' '}
          Tasks coordinate clinic operations only. Non-doctor staff cannot complete{' '}
          <span className="font-medium">Clinical Documentation Review</span> or{' '}
          <span className="font-medium">QA Correction Task</span> items or approve diagnoses, prescriptions, diagnostic reports, or care plans.
        </span>
      </div>

      {notice && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Zero-PII Operational KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            My Active Tasks
          </div>
          <div className="mt-1 font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white">
            {summary.myOpenTasks}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Scoped Active Queue
          </div>
          <div className="mt-1 font-mono tabular-nums text-xl font-bold text-sky-600 dark:text-sky-400">
            {summary.openCount + summary.assignedCount + summary.inProgressCount + summary.waitingCount}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Overdue / Escalated
          </div>
          <div className="mt-1 font-mono tabular-nums text-xl font-bold text-rose-600 dark:text-rose-400">
            {summary.overdueCount}
            <span className="text-xs font-normal text-slate-400 ml-1.5">
              ({summary.escalatedCount} escalated)
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Completed (Scoped)
          </div>
          <div className="mt-1 font-mono tabular-nums text-xl font-bold text-emerald-600 dark:text-emerald-400">
            {summary.completedCount}
          </div>
        </div>
      </div>

      {/* View Switcher Tabs */}
      <div className="flex items-center gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2 overflow-x-auto md:flex-wrap">
        {(
          [
            { id: 'my', label: 'My Tasks' },
            { id: 'branch', label: 'Branch Tasks' },
            { id: 'department', label: 'Department Tasks' },
            { id: 'overdue', label: `Overdue Tasks (${summary.overdueCount})` },
            { id: 'completed', label: 'Completed Tasks' },
            { id: 'history', label: 'Task History' },
            ...(actor?.role !== 'Accountant'
              ? [{ id: 'automation' as const, label: 'Automation & Triggers' }]
              : []),
          ] as Array<{ id: TasksViewTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-slate-900 text-white dark:bg-teal-600 dark:text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Task List & Filters Views */}
      {activeTab !== 'history' && activeTab !== 'automation' && (
        <div className="space-y-3">
          {/* Filter Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search reference, title, staff..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-hidden"
              />
            </div>

            {branches.length > 1 && (
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
              >
                <option value="all">All Permitted Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}

            {activeTab === 'department' && (
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
              >
                <option value="all">My / Permitted Departments</option>
                {departmentChoices.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            )}

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
            >
              <option value="all">All Statuses</option>
              {WORKFLOW_TASK_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
            >
              <option value="all">All Priorities</option>
              {WORKFLOW_TASK_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
            >
              <option value="all">All Categories</option>
              {WORKFLOW_TASK_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
            >
              <option value="all">All Staff</option>
              <option value="unassigned">Unassigned Only</option>
              {staff
                .filter((s) => Boolean(s.uid) && s.employmentStatus === 'Active')
                .map((s) => (
                  <option key={s.id} value={s.uid!}>
                    {s.name} ({s.role})
                  </option>
                ))}
            </select>

            <select
              value={dueFilter}
              onChange={(e) => setDueFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
            >
              <option value="all">Any Due Date</option>
              <option value="overdue">Overdue Now</option>
              <option value="due_today">Due Today</option>
              <option value="due_soon">Due Within 2 Days</option>
            </select>

            <input
              type="date"
              value={exactDueDateFilter}
              onChange={(e) => setExactDueDateFilter(e.target.value)}
              title="Filter by exact due date"
              className="px-2 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
            />
          </div>

          {/* Main Grid: Task List + Selected Task Detail Panel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className={selectedTask ? 'lg:col-span-7 space-y-2' : 'lg:col-span-12 space-y-2'}>
              {filteredTasks.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center">
                  <Filter className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    No tasks match your current filters and access scope.
                  </p>
                </div>
              ) : (
                filteredTasks.map((task) => {
                  const overdueDays = computeTaskOverdueDays(task, branches);
                  const branchName =
                    branches.find((b) => b.id === task.branchId)?.name || task.branchId;
                  const maskedRef = maskPatientReferenceForViewer(
                    actor,
                    task,
                    canViewPatientsModule
                  );
                  const isSelected = selectedTask?.id === task.id;
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => setSelectedTaskId(task.id)}
                      className={`w-full text-left bg-white dark:bg-slate-900 border rounded-xl p-3.5 transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-teal-500 ring-1 ring-teal-500/30'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                              {task.taskReference}
                            </span>
                            <span>·</span>
                            <span>{task.category}</span>
                            {task.automationTriggerType && (
                              <>
                                <span>·</span>
                                <span className="text-teal-700 dark:text-teal-400 font-medium">
                                  Auto-Triggered
                                </span>
                              </>
                            )}
                            {CLINICAL_DOCTOR_BOUNDARY_CATEGORIES.has(task.category) && (
                              <>
                                <span>·</span>
                                <span className="text-amber-700 dark:text-amber-400 font-medium">
                                  Doctor Sign-Off Required
                                </span>
                              </>
                            )}
                          </div>

                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {task.title}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                            <span>{branchName}</span>
                            <span>·</span>
                            <span>{task.departmentName}</span>
                            <span>·</span>
                            <span>
                              Assignee:{' '}
                              <strong className="font-medium text-slate-700 dark:text-slate-200">
                                {task.assignedToName || 'Unassigned'}
                              </strong>
                            </span>
                            {maskedRef.patientCode && (
                              <>
                                <span>·</span>
                                <span className="font-mono">Pt {maskedRef.patientCode}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${priorityBadgeClass(
                              task.priority
                            )}`}
                          >
                            {task.priority}
                          </span>
                          <span
                            className={`text-[11px] font-semibold ${statusTagClass(task.status)}`}
                          >
                            {task.status}
                          </span>
                          <span
                            className={`text-[11px] font-mono tabular-nums ${
                              overdueDays > 0
                                ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {overdueDays > 0
                              ? `${overdueDays}d overdue (${formatDate(task.dueDate)})`
                              : `Due ${formatDate(task.dueDate)}`}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Selected Task Detail Drawer */}
            {selectedTask && (
              <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
                <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div>
                    <div className="text-[11px] font-mono font-semibold text-teal-600 dark:text-teal-400">
                      {selectedTask.taskReference} · {selectedTask.category}
                    </div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                      {selectedTask.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedTaskId(null)}
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {selectedTask.description}
                </p>

                {/* Metadata Grid */}
                {(() => {
                  const masked = maskPatientReferenceForViewer(
                    actor,
                    selectedTask,
                    canViewPatientsModule
                  );
                  const overdueDays = computeTaskOverdueDays(selectedTask, branches);
                  const branchName =
                    branches.find((b) => b.id === selectedTask.branchId)?.name ||
                    selectedTask.branchId;
                  return (
                    <div className="grid grid-cols-2 gap-2.5 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg p-3">
                      <div>
                        <div className="text-[10px] uppercase text-slate-400">Status</div>
                        <div className={`font-semibold ${statusTagClass(selectedTask.status)}`}>
                          {selectedTask.status}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase text-slate-400">Priority &amp; Due</div>
                        <div className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {selectedTask.priority} · {formatDate(selectedTask.dueDate)}
                          {overdueDays > 0 && (
                            <span className="text-rose-600 dark:text-rose-400 ml-1">
                              ({overdueDays}d late)
                            </span>
                          )}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase text-slate-400">Branch &amp; Dept</div>
                        <div className="text-slate-800 dark:text-slate-200">
                          {branchName} · {selectedTask.departmentName}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase text-slate-400">Source Link</div>
                        <div className="font-mono text-slate-700 dark:text-slate-300 truncate">
                          {masked.sourceSummary || selectedTask.sourceModule}
                          {masked.patientCode ? ` (Pt ${masked.patientCode})` : ''}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Lifecycle Actions */}
                {(() => {
                  const isSupervisor = canManageWorkflowTaskAssignment(
                    actor,
                    selectedTask.branchId
                  );
                  const isAssignee =
                    Boolean(actor?.uid) && selectedTask.assignedToUid === actor?.uid;
                  const isActive = isWorkflowTaskActive(selectedTask.status);
                  const requiresDoctorToComplete =
                    CLINICAL_DOCTOR_BOUNDARY_CATEGORIES.has(selectedTask.category) &&
                    actor?.role !== 'Doctor';
                  const overdueDays = computeTaskOverdueDays(selectedTask, branches);

                  return (
                    <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
                      {isActive && (isSupervisor || isAssignee) && (
                        <div className="space-y-2">
                          <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                            Workflow Status Actions
                          </div>
                          <input
                            type="text"
                            value={transitionReason}
                            onChange={(e) => setTransitionReason(e.target.value)}
                            placeholder="Reason or completion notes (required for Waiting / Cancel)"
                            className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                          />
                          <div className="flex flex-wrap gap-1.5">
                            {selectedTask.status !== 'In Progress' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  runAction(async () => {
                                    await transitionWorkflowTask({
                                      taskId: selectedTask.id,
                                      newStatus: 'In Progress',
                                      notes: transitionReason || undefined,
                                    });
                                    setTransitionReason('');
                                  })
                                }
                                className="px-2.5 py-1 rounded-md bg-teal-600 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <Play className="w-3 h-3" />
                                Start Work
                              </button>
                            )}

                            {selectedTask.status !== 'Waiting' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  runAction(async () => {
                                    await transitionWorkflowTask({
                                      taskId: selectedTask.id,
                                      newStatus: 'Waiting',
                                      reason: transitionReason,
                                    });
                                    setTransitionReason('');
                                  })
                                }
                                className="px-2.5 py-1 rounded-md border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <Clock className="w-3 h-3" />
                                Mark Waiting
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={isBusy || requiresDoctorToComplete}
                              title={
                                requiresDoctorToComplete
                                  ? 'Requires active Doctor role for clinical review/correction tasks'
                                  : undefined
                              }
                              onClick={() =>
                                runAction(async () => {
                                  await transitionWorkflowTask({
                                    taskId: selectedTask.id,
                                    newStatus: 'Completed',
                                    notes: transitionReason || undefined,
                                  });
                                  setTransitionReason('');
                                  setNotice({
                                    type: 'ok',
                                    text: `Task ${selectedTask.taskReference} marked Completed.`,
                                  });
                                })
                              }
                              className="px-2.5 py-1 rounded-md bg-emerald-600 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Complete
                            </button>

                            {isSupervisor && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  runAction(async () => {
                                    await transitionWorkflowTask({
                                      taskId: selectedTask.id,
                                      newStatus: 'Cancelled',
                                      reason: transitionReason,
                                    });
                                    setTransitionReason('');
                                  })
                                }
                                className="px-2.5 py-1 rounded-md border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium cursor-pointer disabled:opacity-50"
                              >
                                Cancel Task
                              </button>
                            )}
                          </div>
                          {requiresDoctorToComplete && (
                            <p className="text-[11px] text-amber-700 dark:text-amber-400">
                              Only an authorized Doctor can mark this clinical review/QA task Completed. Use Progress Notes below for coordination.
                            </p>
                          )}
                        </div>
                      )}

                      {!isActive && isSupervisor && (
                        <div className="space-y-2">
                          <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                            Reopen Closed Task (Supervisor)
                          </div>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={transitionReason}
                              onChange={(e) => setTransitionReason(e.target.value)}
                              placeholder="Reason for reopening (min 5 chars)"
                              className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                runAction(async () => {
                                  await transitionWorkflowTask({
                                    taskId: selectedTask.id,
                                    newStatus: 'Reopened',
                                    reason: transitionReason,
                                  });
                                  setTransitionReason('');
                                })
                              }
                              className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Reopen
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Supervisor Assignment & Priority/Due Controls */}
                      {isActive && isSupervisor && (
                        <div className="space-y-2.5 border-t border-slate-200 dark:border-slate-800 pt-3">
                          <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                            <UserPlus className="w-3.5 h-3.5 text-teal-600" />
                            Assign / Reassign Staff
                          </div>
                          <div className="grid grid-cols-1 gap-1.5">
                            <select
                              value={assignStaffId}
                              onChange={(e) => setAssignStaffId(e.target.value)}
                              className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
                            >
                              <option value="">Select eligible branch/dept staff...</option>
                              {selectedTaskEligibleAssignees.map((s) => (
                                <option key={s.id} value={s.uid!}>
                                  {s.name} ({s.role} · {s.department})
                                </option>
                              ))}
                            </select>
                            {selectedTask.assignedToUid &&
                              assignStaffId &&
                              assignStaffId !== selectedTask.assignedToUid && (
                                <input
                                  type="text"
                                  value={assignReason}
                                  onChange={(e) => setAssignReason(e.target.value)}
                                  placeholder="Reassignment reason (required, min 5 chars)"
                                  className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                                />
                              )}
                            <button
                              type="button"
                              disabled={isBusy || !assignStaffId}
                              onClick={() =>
                                runAction(async () => {
                                  await assignWorkflowTask({
                                    taskId: selectedTask.id,
                                    assigneeStaffId: assignStaffId,
                                    reason: assignReason || undefined,
                                  });
                                  setAssignReason('');
                                  setNotice({
                                    type: 'ok',
                                    text: `Updated assignee on ${selectedTask.taskReference}.`,
                                  });
                                })
                              }
                              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-40"
                            >
                              {selectedTask.assignedToUid ? 'Apply Assignment' : 'Assign Staff'}
                            </button>
                          </div>

                          {/* Priority & Due Date */}
                          <div className="pt-2 space-y-1.5">
                            <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                              Update Priority / Due Date
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              <select
                                value={metaPriority}
                                onChange={(e) =>
                                  setMetaPriority(e.target.value as WorkflowTaskPriority)
                                }
                                className="px-2 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
                              >
                                {WORKFLOW_TASK_PRIORITIES.map((p) => (
                                  <option key={p} value={p}>
                                    {p}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="date"
                                value={metaDueDate}
                                onChange={(e) => setMetaDueDate(e.target.value)}
                                className="px-2 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
                              />
                            </div>
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                value={metaReason}
                                onChange={(e) => setMetaReason(e.target.value)}
                                placeholder="Reason for schedule/priority change"
                                className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                              />
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  runAction(async () => {
                                    await updateWorkflowTaskPriorityDue({
                                      taskId: selectedTask.id,
                                      priority: metaPriority,
                                      dueDate: metaDueDate,
                                      reason: metaReason,
                                    });
                                    setMetaReason('');
                                  })
                                }
                                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer disabled:opacity-50"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Overdue Escalation Box */}
                      {isActive && overdueDays > 0 && (isSupervisor || isAssignee) && (
                        <div className="bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-lg p-3 space-y-2">
                          <div className="text-[11px] font-semibold text-rose-800 dark:text-rose-200 flex items-center gap-1.5">
                            <ArrowUpRight className="w-3.5 h-3.5" />
                            Overdue Escalation ({overdueDays} day(s) overdue · Level{' '}
                            {selectedTask.escalationLevel})
                          </div>
                          <select
                            value={escalateSupervisorId}
                            onChange={(e) => setEscalateSupervisorId(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 rounded-lg text-slate-800 dark:text-slate-200"
                          >
                            <option value="">Notify branch Doctors &amp; Admins (default)</option>
                            {selectedTaskEligibleSupervisors.map((s) => (
                              <option key={s.id} value={s.uid!}>
                                {s.name} ({s.role})
                              </option>
                            ))}
                          </select>
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={escalateReason}
                              onChange={(e) => setEscalateReason(e.target.value)}
                              placeholder="Escalation justification (min 5 chars)"
                              className="flex-1 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 rounded-lg text-slate-900 dark:text-white"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                runAction(async () => {
                                  await escalateWorkflowTask({
                                    taskId: selectedTask.id,
                                    supervisorStaffId: escalateSupervisorId || undefined,
                                    reason: escalateReason,
                                  });
                                  setEscalateReason('');
                                  setNotice({
                                    type: 'ok',
                                    text: `Escalated ${selectedTask.taskReference} to supervisor.`,
                                  });
                                })
                              }
                              className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Escalate
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Progress Notes & Clarification */}
                      {isActive && (isSupervisor || isAssignee) && (
                        <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
                          <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                            <MessageSquare className="w-3.5 h-3.5 text-teal-600" />
                            Progress Note / Clarification Request
                          </div>
                          <textarea
                            rows={2}
                            value={noteText}
                            onChange={(e) => setNoteText(e.target.value)}
                            placeholder="Record operational update or clarification question..."
                            className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                          />
                          <div className="flex items-center justify-between gap-2">
                            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={noteClarification}
                                onChange={(e) => setNoteClarification(e.target.checked)}
                              />
                              Request supervisor clarification (moves to Waiting)
                            </label>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                runAction(async () => {
                                  await addWorkflowTaskNote({
                                    taskId: selectedTask.id,
                                    note: noteText,
                                    requestClarification: noteClarification,
                                  });
                                  setNoteText('');
                                  setNoteClarification(false);
                                })
                              }
                              className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Save Note
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Progress Notes & Immutable History */}
                <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
                  {selectedTask.progressNotes.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                        Progress Notes ({selectedTask.progressNotes.length})
                      </div>
                      <div className="space-y-1.5 max-h-36 overflow-y-auto">
                        {selectedTask.progressNotes.map((pn) => (
                          <div
                            key={pn.id}
                            className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs"
                          >
                            <div className="flex items-center justify-between text-[10px] text-slate-500">
                              <span className="font-semibold text-slate-700 dark:text-slate-200">
                                {pn.authorName} ({pn.authorRole})
                                {pn.isClarificationRequest ? ' · Clarification Request' : ''}
                              </span>
                              <span>{formatDateTime(pn.createdAt)}</span>
                            </div>
                            <p className="text-slate-700 dark:text-slate-300 mt-0.5">{pn.note}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-slate-400" />
                      Immutable Task Audit History ({selectedTask.history.length})
                    </div>
                    <div className="space-y-1 max-h-44 overflow-y-auto">
                      {selectedTask.history.map((h) => (
                        <div
                          key={h.id}
                          className="text-[11px] py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-b-0"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {h.action}
                            </span>
                            <span className="font-mono text-[10px] text-slate-400">
                              {formatDateTime(h.performedAt)}
                            </span>
                          </div>
                          <div className="text-slate-500 dark:text-slate-400">
                            {h.performedByName} ({h.performedByRole})
                            {h.reason ? ` · Reason: ${h.reason}` : ''}
                            {h.notes ? ` · ${h.notes}` : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Cross-Task History View */}
      {activeTab === 'history' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Chronological Task Lifecycle &amp; Escalation Audit Trail
            </div>
            <span className="text-[11px] font-mono tabular-nums text-slate-500">
              {flattenedHistoryEvents.length} events
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-[11px] text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Task Ref</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Performed By</th>
                  <th className="px-4 py-2.5">Details &amp; Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {flattenedHistoryEvents.slice(0, 120).map((ev) => (
                  <tr key={ev.eventId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {formatDateTime(ev.performedAt)}
                    </td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {ev.taskReference}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-800 dark:text-slate-200">
                      {ev.action}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                      {ev.performedByName} ({ev.performedByRole})
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                      {ev.reason ? `Reason: ${ev.reason}` : ''}
                      {ev.reason && ev.notes ? ' · ' : ''}
                      {ev.notes || ev.taskTitle}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Automation & Triggers View */}
      {activeTab === 'automation' && (
        <div className="space-y-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex items-start gap-2.5">
              <Info className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold text-slate-900 dark:text-white">
                  Automatic Session &amp; In-Action Triggers:
                </strong>{' '}
                Enabled rules run automatically on appointment/QA actions and every{' '}
                <span className="font-mono font-semibold">{automationSettings.backgroundCheckCooldownMinutes}m</span>{' '}
                cooldown cycle when{' '}
                <span className="font-medium">
                  {automationSettings.masterAutomationEnabled && automationSettings.workflowAutoSweepEnabled
                    ? 'Active (Controlled in Settings -> Automation & Controls)'
                    : 'Paused by Clinic Admin'}
                </span>.
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {workflowAutomationRules.map((rule) => (
              <div
                key={rule.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono text-slate-500">
                      {rule.triggerType}
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {rule.name}
                    </h3>
                  </div>
                  {canConfigureAutomation ? (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={rule.enabled}
                      aria-label={`Toggle ${rule.name}`}
                      onClick={async () => {
                        try {
                          await saveWorkflowAutomationRule({ ...rule, enabled: !rule.enabled });
                          setNotice({
                            type: 'ok',
                            text: `${rule.name} ${!rule.enabled ? 'enabled' : 'paused'}.`,
                          });
                        } catch (err: any) {
                          setNotice({
                            type: 'err',
                            text: err?.message || 'Unable to toggle rule.',
                          });
                        }
                      }}
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                        rule.enabled
                          ? 'bg-teal-600 border-teal-600'
                          : 'bg-slate-200 border-slate-300 dark:bg-slate-700 dark:border-slate-600'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                          rule.enabled ? 'translate-x-4' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  ) : (
                    <span
                      className={`text-[11px] font-semibold ${
                        rule.enabled
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {rule.enabled ? 'Enabled' : 'Disabled'}
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300">{rule.description}</p>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <span>Priority: {rule.defaultPriority}</span>
                  <span>·</span>
                  <span>Due Offset: +{rule.dueDaysOffset}d</span>
                  <span>·</span>
                  <span>Lead Window: {rule.leadDaysBeforeDue}d</span>
                  <span>·</span>
                  <span>Escalation Cooldown: {rule.escalationIntervalHours}h</span>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                  <span>
                    Target: {rule.targetAssigneeRole} ({rule.targetDepartmentName})
                  </span>
                  {canConfigureAutomation && (
                    <button
                      type="button"
                      onClick={() => setEditingRule({ ...rule })}
                      className="text-teal-700 dark:text-teal-400 font-semibold inline-flex items-center gap-1 cursor-pointer hover:underline"
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                      Configure
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create Task Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-lg p-5 space-y-3.5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Create Operational Workflow Task
              </h2>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Task Title
                </label>
                <input
                  type="text"
                  required
                  value={createTitle}
                  onChange={(e) => setCreateTitle(e.target.value)}
                  placeholder="e.g., Coordinate post-visit appointment confirmation"
                  className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  required
                  value={createDesc}
                  onChange={(e) => setCreateDesc(e.target.value)}
                  placeholder="Operational instructions and context..."
                  className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={createCategory}
                    onChange={(e) =>
                      setCreateCategory(e.target.value as WorkflowTaskCategory)
                    }
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
                  >
                    {WORKFLOW_TASK_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Priority
                  </label>
                  <select
                    value={createPriority}
                    onChange={(e) =>
                      setCreatePriority(e.target.value as WorkflowTaskPriority)
                    }
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
                  >
                    {WORKFLOW_TASK_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {createCategory === 'Other Clinic-Defined Task' && (
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Custom Category Label
                  </label>
                  <input
                    type="text"
                    required
                    value={createCustomCategory}
                    onChange={(e) => setCreateCustomCategory(e.target.value)}
                    placeholder="Specify clinic-defined task type"
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Branch
                  </label>
                  <select
                    value={createBranchId}
                    onChange={(e) => setCreateBranchId(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
                  >
                    {branches
                      .filter((b) => canCreateWorkflowTask(actor, b.id))
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Department
                  </label>
                  <select
                    value={createDepartmentName}
                    onChange={(e) => setCreateDepartmentName(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
                  >
                    {departmentChoices.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Due Date
                  </label>
                  <input
                    type="date"
                    required
                    value={createDueDate}
                    onChange={(e) => setCreateDueDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Assign Staff (Optional)
                  </label>
                  <select
                    value={createAssigneeId}
                    onChange={(e) => setCreateAssigneeId(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
                  >
                    <option value="">Leave Open / Unassigned</option>
                    {createEligibleStaff.map((s) => (
                      <option key={s.id} value={s.uid!}>
                        {s.name} ({s.role})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Source Module
                  </label>
                  <select
                    value={createSourceModule}
                    onChange={(e) =>
                      setCreateSourceModule(e.target.value as WorkflowTaskSourceModule)
                    }
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
                  >
                    {SOURCE_MODULE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Record Reference (Optional)
                  </label>
                  <input
                    type="text"
                    value={createSourceRef}
                    onChange={(e) => setCreateSourceRef(e.target.value)}
                    placeholder="e.g., LAB-2026-001"
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {canViewPatientsModule && (
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Linked Permanent Patient ID (Optional)
                  </label>
                  <select
                    value={createPatientId}
                    onChange={(e) => setCreatePatientId(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
                  >
                    <option value="">No patient linkage</option>
                    {patients
                      .filter((p) => p.status !== 'Archived')
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.patientId} · {p.name}
                        </option>
                      ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Create Task
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Automation Rule Config Modal (Admin Only) */}
      {editingRule && canConfigureAutomation && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await runAction(async () => {
                await saveWorkflowAutomationRule(editingRule);
                setEditingRule(null);
                setNotice({
                  type: 'ok',
                  text: `Saved automation configuration for ${editingRule.name}.`,
                });
              });
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Configure Workflow Trigger
              </h2>
              <button
                type="button"
                onClick={() => setEditingRule(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="font-semibold text-slate-800 dark:text-slate-100">
              {editingRule.name}
            </div>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={editingRule.enabled}
                onChange={(e) =>
                  setEditingRule({ ...editingRule, enabled: e.target.checked })
                }
              />
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Rule Enabled
              </span>
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Default Priority
                </label>
                <select
                  value={editingRule.defaultPriority}
                  onChange={(e) =>
                    setEditingRule({
                      ...editingRule,
                      defaultPriority: e.target.value as WorkflowTaskPriority,
                    })
                  }
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {WORKFLOW_TASK_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Target Dept
                </label>
                <select
                  value={editingRule.targetDepartmentName}
                  onChange={(e) =>
                    setEditingRule({
                      ...editingRule,
                      targetDepartmentName: e.target.value,
                    })
                  }
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {departmentChoices.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Due Offset (d)
                </label>
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={editingRule.dueDaysOffset}
                  onChange={(e) =>
                    setEditingRule({
                      ...editingRule,
                      dueDaysOffset: Number(e.target.value),
                    })
                  }
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Lead Window (d)
                </label>
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={editingRule.leadDaysBeforeDue}
                  onChange={(e) =>
                    setEditingRule({
                      ...editingRule,
                      leadDaysBeforeDue: Number(e.target.value),
                    })
                  }
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Escalation (h)
                </label>
                <input
                  type="number"
                  min={1}
                  max={336}
                  value={editingRule.escalationIntervalHours}
                  onChange={(e) =>
                    setEditingRule({
                      ...editingRule,
                      escalationIntervalHours: Number(e.target.value),
                    })
                  }
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setEditingRule(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="px-4 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                Save Rule
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
