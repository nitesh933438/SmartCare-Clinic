import {
  AccountStatus,
  Appointment,
  ClinicBranch,
  ClinicalCarePlanRecord,
  ClinicalQaReviewCase,
  ClinicalSafetyObservationRecord,
  ClinicWorkflowTask,
  DepartmentSetting,
  FollowUpRecommendation,
  MedicineBatch,
  Patient,
  StaffLeaveRequest,
  StaffMember,
  StaffRole,
  WorkflowAutomationRuleConfig,
  WorkflowAutomationTriggerType,
  WorkflowTaskCategory,
  WorkflowTaskDashboardSummary,
  WorkflowTaskHistoryEntry,
  WorkflowTaskLifecycleStatus,
  WorkflowTaskPriority,
  WorkflowTaskSourceModule,
  WorkflowSlaPolicy,
  SlaStatusType,
  WorkflowTaskEscalationEntry,
} from '../types/clinic';
import { canStaffAccessBranch, resolveRecordBranchId } from './branchIsolation';
import { getTodayInTimezone } from './clinicFormatting';

export interface WorkflowTaskActor {
  uid: string;
  name: string;
  role?: StaffRole;
  status?: AccountStatus;
  branchId?: string;
  branchIds?: string[];
  department?: string;
  departmentIds?: string[];
}

export const WORKFLOW_TASK_CATEGORIES: WorkflowTaskCategory[] = [
  'Patient Follow-Up',
  'Appointment Preparation',
  'Clinical Documentation Review',
  'Lab & Radiology Follow-Up',
  'Pharmacy Operational Task',
  'Inventory & Expiry Review',
  'Administrative Task',
  'QA Correction Task',
  'Other Clinic-Defined Task',
];

export const WORKFLOW_TASK_STATUSES: WorkflowTaskLifecycleStatus[] = [
  'Open',
  'Assigned',
  'In Progress',
  'Waiting',
  'Completed',
  'Cancelled',
  'Reopened',
];

export const WORKFLOW_TASK_PRIORITIES: WorkflowTaskPriority[] = [
  'Low',
  'Medium',
  'High',
  'Urgent',
];

export const ACTIVE_TASK_STATUSES = new Set<WorkflowTaskLifecycleStatus>([
  'Open',
  'Assigned',
  'In Progress',
  'Waiting',
  'Reopened',
]);

export const CLINICAL_DOCTOR_BOUNDARY_CATEGORIES = new Set<WorkflowTaskCategory>([
  'Clinical Documentation Review',
  'QA Correction Task',
]);

export function isWorkflowTaskActive(status: WorkflowTaskLifecycleStatus): boolean {
  return ACTIVE_TASK_STATUSES.has(status);
}

export function isActiveTaskStaff(actor: WorkflowTaskActor | null | undefined): boolean {
  if (!actor || !actor.uid || !actor.role) return false;
  if (actor.status && actor.status !== 'active') return false;
  return (
    actor.role === 'Admin' ||
    actor.role === 'Doctor' ||
    actor.role === 'Receptionist' ||
    actor.role === 'Pharmacist' ||
    actor.role === 'Accountant'
  );
}

export function isTaskSupervisor(actor: WorkflowTaskActor | null | undefined): boolean {
  if (!isActiveTaskStaff(actor) || !actor) return false;
  return actor.role === 'Admin' || actor.role === 'Doctor';
}

export function canRoleConfigureAutomationRules(actor: WorkflowTaskActor | null | undefined): boolean {
  if (!isActiveTaskStaff(actor) || !actor) return false;
  return actor.role === 'Admin';
}

export function formatTaskReference(
  existingCount: number,
  year: string = new Date().getFullYear().toString()
): string {
  const seq = Math.max(1, existingCount + 1);
  return `TSK-${year}-${String(seq).padStart(4, '0')}`;
}

export function addCalendarDaysIso(baseIso: string, offsetDays: number): string {
  const match = baseIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return baseIso;
  const [, y, m, d] = match;
  const dt = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  dt.setUTCDate(dt.getUTCDate() + offsetDays);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function diffCalendarDaysIso(laterIso: string, earlierIso: string): number {
  const a = laterIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const b = earlierIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!a || !b) return 0;
  const msA = Date.UTC(Number(a[1]), Number(a[2]) - 1, Number(a[3]));
  const msB = Date.UTC(Number(b[1]), Number(b[2]) - 1, Number(b[3]));
  return Math.round((msA - msB) / 86400000);
}

export function resolveBranchTodayIso(
  branchId: string,
  branches: ClinicBranch[],
  referenceDate: Date = new Date()
): string {
  const branch = branches.find((b) => b.id === branchId);
  return getTodayInTimezone(branch?.timezone || 'Asia/Kolkata', referenceDate);
}

export function isWorkflowTaskOverdue(
  task: Pick<ClinicWorkflowTask, 'status' | 'dueDate' | 'branchId'>,
  branches: ClinicBranch[],
  referenceDate: Date = new Date()
): boolean {
  if (!isWorkflowTaskActive(task.status)) return false;
  if (!task.dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(task.dueDate)) return false;
  const branchToday = resolveBranchTodayIso(task.branchId, branches, referenceDate);
  return task.dueDate < branchToday;
}

export function computeTaskOverdueDays(
  task: Pick<ClinicWorkflowTask, 'status' | 'dueDate' | 'branchId'>,
  branches: ClinicBranch[],
  referenceDate: Date = new Date()
): number {
  if (!isWorkflowTaskOverdue(task, branches, referenceDate)) return 0;
  const branchToday = resolveBranchTodayIso(task.branchId, branches, referenceDate);
  return Math.max(0, diffCalendarDaysIso(branchToday, task.dueDate));
}

export function isTaskDueSoon(
  task: Pick<ClinicWorkflowTask, 'status' | 'dueDate' | 'branchId'>,
  branches: ClinicBranch[],
  windowDays: number = 1,
  referenceDate: Date = new Date()
): boolean {
  if (!isWorkflowTaskActive(task.status)) return false;
  if (!task.dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(task.dueDate)) return false;
  const branchToday = resolveBranchTodayIso(task.branchId, branches, referenceDate);
  const diff = diffCalendarDaysIso(task.dueDate, branchToday);
  return diff >= 0 && diff <= Math.max(0, windowDays);
}

// ---------------------------------------------------------------------------
// 1. DEFAULT CONFIGURABLE AUTOMATION RULES (EXPLICIT, FREE-TIER IN-APP TRIGGERS)
// ---------------------------------------------------------------------------

export const DEFAULT_WORKFLOW_AUTOMATION_RULES: WorkflowAutomationRuleConfig[] = [
  {
    id: 'auto-rule-apt-followup',
    triggerType: 'appointment_completed_followup',
    name: 'Completed Appointment → Follow-Up Coordination Task',
    description:
      'Creates an administrative follow-up outreach task when an appointment finishes without an already linked follow-up recommendation.',
    enabled: true,
    defaultPriority: 'Medium',
    dueDaysOffset: 2,
    leadDaysBeforeDue: 0,
    escalationIntervalHours: 48,
    targetDepartmentName: 'Front Desk & Patient Triage',
    targetAssigneeRole: 'Receptionist',
    supervisorRole: 'Doctor',
    updatedAt: '2026-03-01T09:00:00.000Z',
  },
  {
    id: 'auto-rule-qa-correction',
    triggerType: 'qa_correction_required',
    name: 'QA Correction Required → Clinician Correction Task',
    description:
      'Creates a versioned clinical documentation correction task for an active Doctor whenever a Clinical QA review enters Correction Required.',
    enabled: true,
    defaultPriority: 'High',
    dueDaysOffset: 2,
    leadDaysBeforeDue: 0,
    escalationIntervalHours: 24,
    targetDepartmentName: 'Pediatrics & Neonatology',
    targetAssigneeRole: 'Doctor',
    supervisorRole: 'Doctor',
    updatedAt: '2026-03-01T09:00:00.000Z',
  },
  {
    id: 'auto-rule-review-approaching',
    triggerType: 'review_date_approaching',
    name: 'Review Date Approaching → Clinical Review Preparation Task',
    description:
      'Flags active care plans or clinical safety reviews whose planned review date is approaching within the configured lead window.',
    enabled: true,
    defaultPriority: 'High',
    dueDaysOffset: 1,
    leadDaysBeforeDue: 3,
    escalationIntervalHours: 24,
    targetDepartmentName: 'Pediatrics & Neonatology',
    targetAssigneeRole: 'Doctor',
    supervisorRole: 'Doctor',
    updatedAt: '2026-03-01T09:00:00.000Z',
  },
  {
    id: 'auto-rule-inventory-expiry',
    triggerType: 'inventory_expiry_approaching',
    name: 'Inventory Expiry Approaching → Pharmacy Batch Review Task',
    description:
      'Creates an inventory audit task when non-quarantined medicine batches with remaining stock approach expiry within the lead window.',
    enabled: true,
    defaultPriority: 'High',
    dueDaysOffset: 3,
    leadDaysBeforeDue: 30,
    escalationIntervalHours: 48,
    targetDepartmentName: 'Outpatient Pharmacy Dispensary',
    targetAssigneeRole: 'Pharmacist',
    supervisorRole: 'Admin',
    updatedAt: '2026-03-01T09:00:00.000Z',
  },
  {
    id: 'auto-rule-admin-docs',
    triggerType: 'missing_admin_documentation',
    name: 'Missing Administrative Documentation → Front Desk Completion Task',
    description:
      'Detects active patient registration profiles missing required administrative contact/emergency fields without making clinical assessments.',
    enabled: true,
    defaultPriority: 'Medium',
    dueDaysOffset: 5,
    leadDaysBeforeDue: 0,
    escalationIntervalHours: 72,
    targetDepartmentName: 'Front Desk & Patient Triage',
    targetAssigneeRole: 'Receptionist',
    supervisorRole: 'Admin',
    updatedAt: '2026-03-01T09:00:00.000Z',
  },
];

// ---------------------------------------------------------------------------
// 2. ACCESS, BRANCH & DEPARTMENT ISOLATION, AND PII PROTECTION
// ---------------------------------------------------------------------------

export function canStaffAccessDepartment(
  staff:
    | Pick<WorkflowTaskActor, 'role' | 'department' | 'departmentIds'>
    | Pick<StaffMember, 'role' | 'department' | 'departmentIds'>
    | undefined
    | null,
  taskDepartmentName: string,
  taskDepartmentId?: string,
  departments: DepartmentSetting[] = []
): boolean {
  if (!staff) return false;
  if (staff.role === 'Admin') return true;
  const targetName = (taskDepartmentName || '').trim().toLowerCase();
  if (!targetName || targetName === 'general' || targetName === 'all departments') {
    return true;
  }
  if (taskDepartmentId && Array.isArray(staff.departmentIds) && staff.departmentIds.includes(taskDepartmentId)) {
    return true;
  }
  if (staff.department && staff.department.trim().toLowerCase() === targetName) {
    return true;
  }
  if (Array.isArray(staff.departmentIds) && staff.departmentIds.length > 0 && departments.length > 0) {
    const staffDeptNames = departments
      .filter((d) => staff.departmentIds!.includes(d.id))
      .map((d) => d.name.trim().toLowerCase());
    if (staffDeptNames.includes(targetName)) return true;
  }
  return false;
}

export function canAccessWorkflowTask(
  actor: WorkflowTaskActor | null | undefined,
  task: ClinicWorkflowTask,
  departments: DepartmentSetting[] = []
): boolean {
  if (!isActiveTaskStaff(actor) || !actor) return false;
  if (actor.role === 'Admin') return true;
  if (!canStaffAccessBranch(actor, task.branchId)) return false;

  // Assigned staff always retain access to their own branch-valid assigned task
  if (task.assignedToUid && task.assignedToUid === actor.uid) {
    return true;
  }

  // Accountants are strictly restricted to tasks assigned to them or Administrative Tasks in their own department
  if (actor.role === 'Accountant') {
    return (
      task.category === 'Administrative Task' &&
      canStaffAccessDepartment(actor, task.departmentName, task.departmentId, departments)
    );
  }

  // Branch & department isolation for Receptionist, Pharmacist, and Doctors
  return canStaffAccessDepartment(actor, task.departmentName, task.departmentId, departments);
}

export function canCreateWorkflowTask(
  actor: WorkflowTaskActor | null | undefined,
  branchId: string
): boolean {
  if (!isActiveTaskStaff(actor) || !actor) return false;
  if (actor.role === 'Accountant') return false;
  if (actor.role === 'Admin') return true;
  return canStaffAccessBranch(actor, branchId);
}

export function canManageWorkflowTaskAssignment(
  actor: WorkflowTaskActor | null | undefined,
  branchId: string
): boolean {
  if (!isTaskSupervisor(actor) || !actor) return false;
  if (actor.role === 'Admin') return true;
  return canStaffAccessBranch(actor, branchId);
}

export function maskPatientReferenceForViewer(
  actor: WorkflowTaskActor | null | undefined,
  task: ClinicWorkflowTask,
  canViewPatientsModule: boolean = true
): { patientCode?: string; sourceSummary?: string } {
  if (!actor || actor.role === 'Accountant' || !canViewPatientsModule) {
    return {
      patientCode: undefined,
      sourceSummary:
        task.sourceModule === 'patients' ||
        task.sourceModule === 'carePlans' ||
        task.sourceModule === 'clinicalSafety' ||
        task.sourceModule === 'clinicalQa'
          ? 'Restricted clinical reference'
          : task.sourceRecordReference,
    };
  }
  return {
    patientCode: task.relatedPatientCode,
    sourceSummary: task.sourceRecordReference,
  };
}

export function assertClinicalBoundaryForTaskCompletion(
  actor: WorkflowTaskActor,
  task: ClinicWorkflowTask,
  notes?: string
): void {
  if (actor.role === 'Doctor') return;

  if (CLINICAL_DOCTOR_BOUNDARY_CATEGORIES.has(task.category)) {
    throw new Error(
      `Clinical boundary violation: "${task.category}" completion requires an active licensed Doctor. Non-doctor staff (${actor.role}) may add progress notes or request clarification only.`
    );
  }

  const lowerNotes = (notes || '').toLowerCase();
  if (
    /\b(approv(?:e|ed)\s+(?:diagnosis|prescription|rx|care\s*plan|lab\s*report|radiology\s*report))\b/i.test(
      lowerNotes
    )
  ) {
    throw new Error(
      'Clinical boundary violation: Operational tasks cannot be used by non-doctor staff to approve diagnoses, prescriptions, diagnostic reports, or treatment plans.'
    );
  }
}

export function validateTaskAssigneeEligibility(params: {
  assignee: StaffMember;
  branchId: string;
  departmentName: string;
  departmentId?: string;
  departments?: DepartmentSetting[];
  leaves?: StaffLeaveRequest[];
  dueDate?: string;
}): { eligible: boolean; reason?: string } {
  const { assignee, branchId, departmentName, departmentId, departments = [], leaves = [], dueDate } = params;

  if (!assignee.uid) {
    return { eligible: false, reason: `Staff member ${assignee.name} does not have an active user UID linked.` };
  }
  if (assignee.employmentStatus !== 'Active' || assignee.status === 'Inactive') {
    return { eligible: false, reason: `Staff member ${assignee.name} is inactive and cannot receive tasks.` };
  }
  if (!canStaffAccessBranch(assignee, branchId)) {
    return {
      eligible: false,
      reason: `${assignee.name} is not authorized to work in branch ${branchId}.`,
    };
  }
  if (
    assignee.role !== 'Admin' &&
    !canStaffAccessDepartment(assignee, departmentName, departmentId, departments)
  ) {
    return {
      eligible: false,
      reason: `${assignee.name} (${assignee.department}) is not assigned to department "${departmentName}".`,
    };
  }

  if (dueDate && leaves.length > 0) {
    const conflictLeave = leaves.find(
      (lv) =>
        lv.status === 'Approved' &&
        (lv.staffId === assignee.id || lv.staffId === assignee.uid) &&
        dueDate >= lv.startDate &&
        dueDate <= lv.endDate
    );
    if (conflictLeave) {
      return {
        eligible: false,
        reason: `${assignee.name} has approved leave overlapping the task due date (${conflictLeave.startDate} to ${conflictLeave.endDate}).`,
      };
    }
  }

  return { eligible: true };
}

// ---------------------------------------------------------------------------
// 3. TASK CREATION, ASSIGNMENT, LIFECYCLE TRANSITIONS & ESCALATION
// ---------------------------------------------------------------------------

export function buildWorkflowTask(params: {
  actor: WorkflowTaskActor;
  existingTasks: ClinicWorkflowTask[];
  title: string;
  description: string;
  category: WorkflowTaskCategory;
  customCategoryLabel?: string;
  branchId: string;
  departmentId?: string;
  departmentName: string;
  priority: WorkflowTaskPriority;
  dueDate: string;
  assignee?: StaffMember;
  departments?: DepartmentSetting[];
  leaves?: StaffLeaveRequest[];
  relatedPatientId?: string;
  relatedPatientCode?: string;
  sourceModule?: WorkflowTaskSourceModule;
  sourceRecordId?: string;
  sourceRecordReference?: string;
  automationTriggerType?: WorkflowAutomationTriggerType;
  automationRuleId?: string;
  idempotencyKey?: string;
  nowIso?: string;
}): ClinicWorkflowTask {
  const { actor, existingTasks } = params;
  if (!canCreateWorkflowTask(actor, params.branchId)) {
    throw new Error('Unauthorized: your role or branch scope cannot create operational workflow tasks here.');
  }

  const cleanTitle = params.title.trim();
  const cleanDesc = params.description.trim();
  if (cleanTitle.length < 4) {
    throw new Error('Task title must be at least 4 characters long.');
  }
  if (cleanDesc.length < 5) {
    throw new Error('Task description must be at least 5 characters long.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(params.dueDate)) {
    throw new Error('Task due date must use YYYY-MM-DD format.');
  }
  if (params.category === 'Other Clinic-Defined Task' && !params.customCategoryLabel?.trim()) {
    throw new Error('Please provide a custom category label for clinic-defined tasks.');
  }

  if (params.idempotencyKey) {
    const dup = existingTasks.find((t) => t.idempotencyKey === params.idempotencyKey);
    if (dup) {
      throw new Error(
        `Idempotency conflict: task ${dup.taskReference} already exists for trigger key ${params.idempotencyKey}.`
      );
    }
  }

  const deptName = params.departmentName.trim() || 'General Outpatient Dept';
  if (params.assignee) {
    if (!canManageWorkflowTaskAssignment(actor, params.branchId) && params.assignee.uid !== actor.uid) {
      throw new Error('Only clinic Administrators or Doctors can assign tasks to other staff members.');
    }
    const elig = validateTaskAssigneeEligibility({
      assignee: params.assignee,
      branchId: params.branchId,
      departmentName: deptName,
      departmentId: params.departmentId,
      departments: params.departments,
      leaves: params.leaves,
      dueDate: params.dueDate,
    });
    if (!elig.eligible) {
      throw new Error(elig.reason || 'Selected assignee is not eligible for this branch/department.');
    }
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const year = nowIso.slice(0, 4) || new Date().getFullYear().toString();
  const taskRef = formatTaskReference(existingTasks.length, year);
  const id = `tsk-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const initialStatus: WorkflowTaskLifecycleStatus = params.assignee ? 'Assigned' : 'Open';
  const isAutomated = Boolean(params.automationTriggerType);

  const historyEntry: WorkflowTaskHistoryEntry = {
    id: `tskh-${Date.now()}-1`,
    action: isAutomated ? 'Automated Task Created' : 'Task Created',
    newStatus: initialStatus,
    ...(params.assignee?.uid ? { newAssigneeUid: params.assignee.uid } : {}),
    performedByUid: actor.uid,
    performedByName: actor.name,
    performedByRole: actor.role!,
    performedAt: nowIso,
    notes: isAutomated
      ? `Triggered by rule ${params.automationTriggerType} from ${params.sourceRecordReference || params.sourceRecordId || 'clinic record'}.`
      : `Created task in ${deptName}.`,
  };

  return {
    id,
    taskReference: taskRef,
    title: cleanTitle,
    description: cleanDesc,
    category: params.category,
    ...(params.customCategoryLabel?.trim() ? { customCategoryLabel: params.customCategoryLabel.trim() } : {}),
    branchId: resolveRecordBranchId(params.branchId),
    ...(params.departmentId ? { departmentId: params.departmentId } : {}),
    departmentName: deptName,
    priority: params.priority,
    status: initialStatus,
    ...(params.assignee?.uid
      ? {
          assignedToUid: params.assignee.uid,
          assignedToName: params.assignee.name,
          assignedToRole: params.assignee.role,
          assignedByUid: actor.uid,
          assignedByName: actor.name,
          assignedAt: nowIso,
        }
      : {}),
    previousAssigneeUids: [],
    createdByUid: actor.uid,
    createdByName: actor.name,
    createdByRole: actor.role!,
    createdAt: nowIso,
    updatedAt: nowIso,
    updatedByUid: actor.uid,
    dueDate: params.dueDate,
    reopenCount: 0,
    escalated: false,
    escalationLevel: 0,
    escalations: [],
    progressNotes: [],
    history: [historyEntry],
    ...(params.relatedPatientId ? { relatedPatientId: params.relatedPatientId } : {}),
    ...(params.relatedPatientCode ? { relatedPatientCode: params.relatedPatientCode } : {}),
    sourceModule: params.sourceModule || 'manual',
    ...(params.sourceRecordId ? { sourceRecordId: params.sourceRecordId } : {}),
    ...(params.sourceRecordReference ? { sourceRecordReference: params.sourceRecordReference } : {}),
    ...(params.automationTriggerType ? { automationTriggerType: params.automationTriggerType } : {}),
    ...(params.automationRuleId ? { automationRuleId: params.automationRuleId } : {}),
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
    clinicalActionBoundaryNotice: true,
  };
}

export function assignOrReassignWorkflowTask(params: {
  actor: WorkflowTaskActor;
  task: ClinicWorkflowTask;
  assignee: StaffMember;
  reason?: string;
  departments?: DepartmentSetting[];
  leaves?: StaffLeaveRequest[];
  nowIso?: string;
}): ClinicWorkflowTask {
  const { actor, task, assignee } = params;
  if (!canManageWorkflowTaskAssignment(actor, task.branchId)) {
    throw new Error('Only clinic Administrators or Doctors within the branch may assign or reassign tasks.');
  }
  if (!isWorkflowTaskActive(task.status)) {
    throw new Error(`Cannot assign or reassign a task with terminal status "${task.status}". Reopen it first.`);
  }

  const isReassignment = Boolean(task.assignedToUid && task.assignedToUid !== assignee.uid);
  const cleanReason = (params.reason || '').trim();
  if (isReassignment && cleanReason.length < 5) {
    throw new Error('A documented reason (at least 5 characters) is required when reassigning a task.');
  }

  const elig = validateTaskAssigneeEligibility({
    assignee,
    branchId: task.branchId,
    departmentName: task.departmentName,
    departmentId: task.departmentId,
    departments: params.departments,
    leaves: params.leaves,
    dueDate: task.dueDate,
  });
  if (!elig.eligible) {
    throw new Error(elig.reason || 'Target staff member is not eligible for this branch/department.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nextStatus: WorkflowTaskLifecycleStatus =
    task.status === 'Open' || task.status === 'Reopened' ? 'Assigned' : task.status;
  const prevHistoryUids =
    isReassignment && task.assignedToUid && !task.previousAssigneeUids.includes(task.assignedToUid)
      ? [...task.previousAssigneeUids, task.assignedToUid]
      : task.previousAssigneeUids;

  const historyEntry: WorkflowTaskHistoryEntry = {
    id: `tskh-${Date.now()}-${task.history.length + 1}`,
    action: isReassignment ? 'Task Reassigned' : 'Task Assigned',
    previousStatus: task.status,
    newStatus: nextStatus,
    ...(task.assignedToUid ? { previousAssigneeUid: task.assignedToUid } : {}),
    newAssigneeUid: assignee.uid,
    performedByUid: actor.uid,
    performedByName: actor.name,
    performedByRole: actor.role!,
    performedAt: nowIso,
    ...(cleanReason ? { reason: cleanReason } : {}),
    notes: `${isReassignment ? 'Reassigned' : 'Assigned'} to ${assignee.name} (${assignee.role}).`,
  };

  return {
    ...task,
    status: nextStatus,
    assignedToUid: assignee.uid,
    assignedToName: assignee.name,
    assignedToRole: assignee.role,
    assignedByUid: actor.uid,
    assignedByName: actor.name,
    assignedAt: nowIso,
    previousAssigneeUids: prevHistoryUids,
    updatedAt: nowIso,
    updatedByUid: actor.uid,
    history: [...task.history, historyEntry],
  };
}

export function updateWorkflowTaskMeta(params: {
  actor: WorkflowTaskActor;
  task: ClinicWorkflowTask;
  priority?: WorkflowTaskPriority;
  dueDate?: string;
  reason: string;
  nowIso?: string;
}): ClinicWorkflowTask {
  const { actor, task } = params;
  if (!canManageWorkflowTaskAssignment(actor, task.branchId)) {
    throw new Error('Only clinic Administrators or Doctors within the branch may alter priority or due dates.');
  }
  if (!isWorkflowTaskActive(task.status)) {
    throw new Error(`Cannot modify priority or due date on "${task.status}" task.`);
  }
  const cleanReason = params.reason.trim();
  if (cleanReason.length < 5) {
    throw new Error('A documented reason (at least 5 characters) is required for priority or due-date changes.');
  }
  if (params.dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(params.dueDate)) {
    throw new Error('Due date must use YYYY-MM-DD format.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nextHistory = [...task.history];

  if (params.priority && params.priority !== task.priority) {
    nextHistory.push({
      id: `tskh-${Date.now()}-${nextHistory.length + 1}`,
      action: 'Priority Updated',
      previousStatus: task.status,
      newStatus: task.status,
      performedByUid: actor.uid,
      performedByName: actor.name,
      performedByRole: actor.role!,
      performedAt: nowIso,
      reason: cleanReason,
      notes: `Priority changed from ${task.priority} to ${params.priority}.`,
    });
  }

  if (params.dueDate && params.dueDate !== task.dueDate) {
    nextHistory.push({
      id: `tskh-${Date.now()}-${nextHistory.length + 2}`,
      action: 'Due Date Updated',
      previousStatus: task.status,
      newStatus: task.status,
      performedByUid: actor.uid,
      performedByName: actor.name,
      performedByRole: actor.role!,
      performedAt: nowIso,
      reason: cleanReason,
      notes: `Due date updated from ${task.dueDate} to ${params.dueDate}.`,
    });
  }

  return {
    ...task,
    priority: params.priority ?? task.priority,
    dueDate: params.dueDate ?? task.dueDate,
    updatedAt: nowIso,
    updatedByUid: actor.uid,
    history: nextHistory,
  };
}

const VALID_TASK_TRANSITIONS: Record<WorkflowTaskLifecycleStatus, WorkflowTaskLifecycleStatus[]> = {
  Open: ['Assigned', 'In Progress', 'Waiting', 'Completed', 'Cancelled'],
  Assigned: ['In Progress', 'Waiting', 'Completed', 'Cancelled'],
  'In Progress': ['Waiting', 'Completed', 'Cancelled'],
  Waiting: ['In Progress', 'Completed', 'Cancelled'],
  Completed: ['Reopened'],
  Cancelled: ['Reopened'],
  Reopened: ['Assigned', 'In Progress', 'Waiting', 'Completed', 'Cancelled'],
};

export function transitionWorkflowTaskStatus(params: {
  actor: WorkflowTaskActor;
  task: ClinicWorkflowTask;
  newStatus: WorkflowTaskLifecycleStatus;
  reason?: string;
  notes?: string;
  departments?: DepartmentSetting[];
  nowIso?: string;
}): ClinicWorkflowTask {
  const { actor, task, newStatus } = params;
  if (!canAccessWorkflowTask(actor, task, params.departments)) {
    throw new Error('Unauthorized: you cannot access or update tasks outside your branch/department scope.');
  }

  const allowedTargets = VALID_TASK_TRANSITIONS[task.status] || [];
  if (!allowedTargets.includes(newStatus)) {
    throw new Error(`Invalid status transition from "${task.status}" to "${newStatus}".`);
  }

  const isSupervisor = isTaskSupervisor(actor);
  const isAssignee = task.assignedToUid === actor.uid;

  if (newStatus === 'Cancelled' || newStatus === 'Reopened') {
    if (!isSupervisor) {
      throw new Error(`Only clinic Administrators or Doctors can transition tasks to "${newStatus}".`);
    }
  } else if (!isSupervisor && !isAssignee) {
    throw new Error('Operational staff can only update status on tasks explicitly assigned to them.');
  }

  const cleanReason = (params.reason || '').trim();
  const cleanNotes = (params.notes || '').trim();

  if ((newStatus === 'Cancelled' || newStatus === 'Reopened' || newStatus === 'Waiting') && cleanReason.length < 5) {
    throw new Error(`A documented reason (at least 5 characters) is required when moving a task to "${newStatus}".`);
  }

  if (newStatus === 'Completed') {
    assertClinicalBoundaryForTaskCompletion(actor, task, cleanNotes || cleanReason);
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const actionMap: Partial<Record<WorkflowTaskLifecycleStatus, WorkflowTaskHistoryEntry['action']>> = {
    Completed: 'Task Completed',
    Cancelled: 'Task Cancelled',
    Reopened: 'Task Reopened',
  };
  const action = actionMap[newStatus] || 'Status Updated';

  const historyEntry: WorkflowTaskHistoryEntry = {
    id: `tskh-${Date.now()}-${task.history.length + 1}`,
    action,
    previousStatus: task.status,
    newStatus,
    performedByUid: actor.uid,
    performedByName: actor.name,
    performedByRole: actor.role!,
    performedAt: nowIso,
    ...(cleanReason ? { reason: cleanReason } : {}),
    ...(cleanNotes ? { notes: cleanNotes } : {}),
  };

  return {
    ...task,
    status: newStatus,
    updatedAt: nowIso,
    updatedByUid: actor.uid,
    ...(newStatus === 'Completed'
      ? {
          completedAt: nowIso,
          completedByUid: actor.uid,
          completedByName: actor.name,
          ...(cleanNotes || cleanReason ? { completionNotes: cleanNotes || cleanReason } : {}),
        }
      : {}),
    ...(newStatus === 'Cancelled'
      ? {
          cancelledAt: nowIso,
          cancelledByUid: actor.uid,
          cancelledByName: actor.name,
          cancellationReason: cleanReason,
        }
      : {}),
    ...(newStatus === 'Reopened'
      ? {
          reopenCount: (task.reopenCount || 0) + 1,
          lastReopenReason: cleanReason,
          completedAt: undefined,
          cancelledAt: undefined,
        }
      : {}),
    history: [...task.history, historyEntry],
  };
}

export function addWorkflowTaskProgressNote(params: {
  actor: WorkflowTaskActor;
  task: ClinicWorkflowTask;
  note: string;
  requestClarification?: boolean;
  departments?: DepartmentSetting[];
  nowIso?: string;
}): ClinicWorkflowTask {
  const { actor, task } = params;
  if (!canAccessWorkflowTask(actor, task, params.departments)) {
    throw new Error('Unauthorized: cannot add progress notes outside your permitted branch/department scope.');
  }
  const isSupervisor = isTaskSupervisor(actor);
  const isAssignee = task.assignedToUid === actor.uid;
  if (!isSupervisor && !isAssignee) {
    throw new Error('Only the assigned staff member or an authorized supervisor may add task notes.');
  }
  if (!isWorkflowTaskActive(task.status)) {
    throw new Error('Cannot add notes to a Completed or Cancelled task.');
  }

  const cleanNote = params.note.trim();
  if (cleanNote.length < 3) {
    throw new Error('Progress note must be at least 3 characters long.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nextStatus: WorkflowTaskLifecycleStatus = params.requestClarification ? 'Waiting' : task.status;

  const entry = {
    id: `tskn-${Date.now()}-${task.progressNotes.length + 1}`,
    authorUid: actor.uid,
    authorName: actor.name,
    authorRole: actor.role!,
    note: cleanNote,
    ...(params.requestClarification ? { isClarificationRequest: true } : {}),
    createdAt: nowIso,
  };

  const historyEntry: WorkflowTaskHistoryEntry = {
    id: `tskh-${Date.now()}-${task.history.length + 1}`,
    action: params.requestClarification ? 'Clarification Requested' : 'Progress Note Added',
    previousStatus: task.status,
    newStatus: nextStatus,
    performedByUid: actor.uid,
    performedByName: actor.name,
    performedByRole: actor.role!,
    performedAt: nowIso,
    notes: cleanNote,
  };

  return {
    ...task,
    status: nextStatus,
    progressNotes: [...task.progressNotes, entry],
    history: [...task.history, historyEntry],
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };
}

export function escalateOverdueWorkflowTask(params: {
  actor: WorkflowTaskActor;
  task: ClinicWorkflowTask;
  branches: ClinicBranch[];
  supervisor?: StaffMember;
  reason: string;
  escalationIntervalHours?: number;
  nowIso?: string;
  referenceDate?: Date;
}): ClinicWorkflowTask {
  const { actor, task, branches, supervisor } = params;
  if (!isActiveTaskStaff(actor) || !actor.role) {
    throw new Error('Authenticated clinic staff is required to escalate tasks.');
  }
  if (!isTaskSupervisor(actor) && task.assignedToUid !== actor.uid) {
    throw new Error('Only authorized supervisors or the assigned staff member can escalate overdue tasks.');
  }

  const refDate = params.referenceDate || new Date();
  const overdueDays = computeTaskOverdueDays(task, branches, refDate);
  if (overdueDays <= 0) {
    throw new Error(`Task ${task.taskReference} is not overdue yet (due ${task.dueDate}).`);
  }

  const cleanReason = params.reason.trim();
  if (cleanReason.length < 5) {
    throw new Error('Escalation reason must be at least 5 characters.');
  }

  if (supervisor) {
    if (supervisor.role !== 'Admin' && supervisor.role !== 'Doctor') {
      throw new Error('Overdue escalations can only target an authorized Doctor or Clinic Administrator.');
    }
    if (supervisor.employmentStatus !== 'Active' || supervisor.status === 'Inactive') {
      throw new Error('Escalation supervisor must be an active staff member.');
    }
    if (!canStaffAccessBranch(supervisor, task.branchId)) {
      throw new Error(`Escalation target ${supervisor.name} does not cover branch ${task.branchId}.`);
    }
  }

  const nowIso = params.nowIso || refDate.toISOString();
  const minIntervalHours = params.escalationIntervalHours ?? 24;
  if (task.lastEscalatedAt) {
    const elapsedHours = (Date.parse(nowIso) - Date.parse(task.lastEscalatedAt)) / 3600000;
    if (Number.isFinite(elapsedHours) && elapsedHours < minIntervalHours) {
      throw new Error(
        `Escalation interval cooldown active (${Math.ceil(minIntervalHours - elapsedHours)}h remaining).`
      );
    }
  }

  const currentLevel = task.escalationLevel || 0;
  const newLevel = currentLevel + 1;
  const escalationEntry: WorkflowTaskEscalationEntry = {
    id: `tske-${Date.now()}-${task.escalations.length + 1}`,
    level: newLevel,
    timestamp: nowIso,
    previousLevel: currentLevel,
    newLevel,
    responsibleActorUid: actor.uid,
    responsibleActorName: actor.name,
    status: 'Open',
    escalatedAt: nowIso,
    escalatedByUid: actor.uid,
    escalatedByName: actor.name,
    escalatedByRole: actor.role,
    ...(supervisor?.uid
      ? {
          escalatedToUid: supervisor.uid,
          escalatedToName: supervisor.name,
        }
      : {}),
    ...(task.assignedToUid ? { previousAssigneeUid: task.assignedToUid } : {}),
    overdueDays,
    reason: cleanReason,
  };

  const historyEntry: WorkflowTaskHistoryEntry = {
    id: `tskh-${Date.now()}-${task.history.length + 1}`,
    action: 'Task Escalated',
    previousStatus: task.status,
    newStatus: task.status,
    performedByUid: actor.uid,
    performedByName: actor.name,
    performedByRole: actor.role,
    performedAt: nowIso,
    reason: cleanReason,
    notes: `Overdue by ${overdueDays} day(s).${supervisor ? ` Escalated to ${supervisor.name}.` : ''}`,
  };

  return {
    ...task,
    escalated: true,
    escalationLevel: (task.escalationLevel || 0) + 1,
    lastEscalatedAt: nowIso,
    escalations: [...task.escalations, escalationEntry],
    history: [...task.history, historyEntry],
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };
}

// ---------------------------------------------------------------------------
// 4. SAFE IN-APP RULE-BASED AUTOMATION ENGINE (IDEMPOTENT, ZERO PAID CRON)
// ---------------------------------------------------------------------------

function pickBestStaffAssigneeForRule(params: {
  rule: WorkflowAutomationRuleConfig;
  branchId: string;
  staff: StaffMember[];
  departments: DepartmentSetting[];
  leaves: StaffLeaveRequest[];
  dueDate: string;
  preferredDoctorIdOrName?: string;
}): StaffMember | undefined {
  const { rule, branchId, staff, departments, leaves, dueDate, preferredDoctorIdOrName } = params;

  const eligiblePool = staff.filter((s) => {
    if (!s.uid || s.employmentStatus !== 'Active' || s.status === 'Inactive') return false;
    if (!canStaffAccessBranch(s, branchId)) return false;
    const onLeave = leaves.some(
      (lv) =>
        lv.status === 'Approved' &&
        (lv.staffId === s.id || lv.staffId === s.uid) &&
        dueDate >= lv.startDate &&
        dueDate <= lv.endDate
    );
    return !onLeave;
  });

  if (preferredDoctorIdOrName) {
    const matchedDoc = eligiblePool.find(
      (s) =>
        s.role === 'Doctor' &&
        (s.uid === preferredDoctorIdOrName ||
          s.id === preferredDoctorIdOrName ||
          s.name.trim().toLowerCase() === preferredDoctorIdOrName.trim().toLowerCase())
    );
    if (matchedDoc) return matchedDoc;
  }

  const exactRoleDept = eligiblePool.find(
    (s) =>
      s.role === rule.targetAssigneeRole &&
      canStaffAccessDepartment(s, rule.targetDepartmentName, undefined, departments)
  );
  if (exactRoleDept) return exactRoleDept;

  return eligiblePool.find((s) => s.role === rule.targetAssigneeRole);
}

export interface AutomationEvaluationInput {
  actor: WorkflowTaskActor;
  rules: WorkflowAutomationRuleConfig[];
  existingTasks: ClinicWorkflowTask[];
  branches: ClinicBranch[];
  departments: DepartmentSetting[];
  staff: StaffMember[];
  leaves: StaffLeaveRequest[];
  appointments: Appointment[];
  followUps: FollowUpRecommendation[];
  qaCases: ClinicalQaReviewCase[];
  carePlans: ClinicalCarePlanRecord[];
  safetyObservations: ClinicalSafetyObservationRecord[];
  medicineBatches: MedicineBatch[];
  patients: Patient[];
  onlyTriggerTypes?: WorkflowAutomationTriggerType[];
  targetBranchId?: string;
  referenceDate?: Date;
}

export interface AutomationEvaluationResult {
  createdTasks: ClinicWorkflowTask[];
  skippedDuplicates: number;
  evaluatedRuleCount: number;
}

export function evaluateWorkflowAutomationTriggers(
  input: AutomationEvaluationInput
): AutomationEvaluationResult {
  const {
    actor,
    rules,
    existingTasks,
    branches,
    departments,
    staff,
    leaves,
    appointments,
    followUps,
    qaCases,
    carePlans,
    safetyObservations,
    medicineBatches,
    patients,
    onlyTriggerTypes,
    targetBranchId,
    referenceDate = new Date(),
  } = input;

  if (!isActiveTaskStaff(actor) || actor.role === 'Accountant') {
    throw new Error('Unauthorized role for evaluating workflow automation triggers.');
  }

  const workingTasks = [...existingTasks];
  const createdTasks: ClinicWorkflowTask[] = [];
  let skippedDuplicates = 0;
  let evaluatedRuleCount = 0;

  const isRuleAllowedInBranch = (rule: WorkflowAutomationRuleConfig, branchId: string): boolean => {
    if (targetBranchId && branchId !== targetBranchId) return false;
    if (!canStaffAccessBranch(actor, branchId)) return false;
    if (rule.branchScopeIds && rule.branchScopeIds.length > 0) {
      return rule.branchScopeIds.includes(branchId);
    }
    return true;
  };

  const tryQueueAutomatedTask = (candidate: {
    rule: WorkflowAutomationRuleConfig;
    title: string;
    description: string;
    category: WorkflowTaskCategory;
    branchId: string;
    sourceModule: WorkflowTaskSourceModule;
    sourceRecordId: string;
    sourceRecordReference: string;
    relatedPatientId?: string;
    relatedPatientCode?: string;
    preferredDoctorKey?: string;
  }) => {
    const idempotencyKey = `auto::${candidate.rule.triggerType}::${candidate.sourceRecordId}`;
    if (workingTasks.some((t) => t.idempotencyKey === idempotencyKey)) {
      skippedDuplicates += 1;
      return;
    }

    const branchToday = resolveBranchTodayIso(candidate.branchId, branches, referenceDate);
    const dueDate = addCalendarDaysIso(branchToday, Math.max(0, candidate.rule.dueDaysOffset));
    const deptMatch = departments.find(
      (d) =>
        d.name.trim().toLowerCase() === candidate.rule.targetDepartmentName.trim().toLowerCase() &&
        (!d.branchId || d.branchId === candidate.branchId || d.branchIds?.includes(candidate.branchId))
    );

    const assignee = pickBestStaffAssigneeForRule({
      rule: candidate.rule,
      branchId: candidate.branchId,
      staff,
      departments,
      leaves,
      dueDate,
      preferredDoctorIdOrName: candidate.preferredDoctorKey,
    });

    // Enforce valid department matching if assignee selected
    const effectiveDeptName = assignee?.department || candidate.rule.targetDepartmentName;

    const newTask = buildWorkflowTask({
      actor,
      existingTasks: workingTasks,
      title: candidate.title,
      description: candidate.description,
      category: candidate.category,
      branchId: candidate.branchId,
      departmentId: deptMatch?.id,
      departmentName: effectiveDeptName,
      priority: candidate.rule.defaultPriority,
      dueDate,
      assignee,
      departments,
      leaves,
      relatedPatientId: candidate.relatedPatientId,
      relatedPatientCode: candidate.relatedPatientCode,
      sourceModule: candidate.sourceModule,
      sourceRecordId: candidate.sourceRecordId,
      sourceRecordReference: candidate.sourceRecordReference,
      automationTriggerType: candidate.rule.triggerType,
      automationRuleId: candidate.rule.id,
      idempotencyKey,
      nowIso: referenceDate.toISOString(),
    });

    workingTasks.push(newTask);
    createdTasks.push(newTask);
  };

  for (const rule of rules) {
    if (!rule.enabled) continue;
    if (onlyTriggerTypes && !onlyTriggerTypes.includes(rule.triggerType)) continue;
    evaluatedRuleCount += 1;

    switch (rule.triggerType) {
      case 'appointment_completed_followup': {
        for (const apt of appointments) {
          if (apt.status !== 'Completed') continue;
          const bId = resolveRecordBranchId(apt.branchId);
          if (!isRuleAllowedInBranch(rule, bId)) continue;
          const hasFollowUp = followUps.some(
            (f) => f.scheduledAppointmentId === apt.id || f.patientId === apt.patientId && f.createdAt >= apt.date
          );
          if (hasFollowUp) continue;
          const pat = patients.find((p) => p.id === apt.patientId);
          tryQueueAutomatedTask({
            rule,
            title: `Follow-Up Coordination after Completed Visit (#${apt.tokenNumber})`,
            description: `Check whether physician follow-up scheduling or post-visit outreach is needed following completed appointment on ${apt.date}.`,
            category: 'Patient Follow-Up',
            branchId: bId,
            sourceModule: 'appointments',
            sourceRecordId: apt.id,
            sourceRecordReference: `APT-${apt.date}-${apt.tokenNumber}`,
            relatedPatientId: apt.patientId,
            relatedPatientCode: pat?.patientId,
          });
        }
        break;
      }

      case 'qa_correction_required': {
        for (const qa of qaCases) {
          if (qa.status !== 'Correction Required') continue;
          const bId = resolveRecordBranchId(qa.branchId);
          if (!isRuleAllowedInBranch(rule, bId)) continue;
          tryQueueAutomatedTask({
            rule,
            title: `Versioned Documentation Correction Needed (${qa.caseReference})`,
            description: `Authorized clinician must review QA findings and execute versioned amendment for ${qa.recordReference}.`,
            category: 'QA Correction Task',
            branchId: bId,
            sourceModule: 'clinicalQa',
            sourceRecordId: qa.id,
            sourceRecordReference: qa.caseReference,
            relatedPatientId: qa.patientId,
            relatedPatientCode: qa.patientCode,
            preferredDoctorKey: qa.assignedReviewerUid,
          });
        }
        break;
      }

      case 'review_date_approaching': {
        const leadDays = Math.max(0, rule.leadDaysBeforeDue);
        for (const plan of carePlans) {
          if (plan.status !== 'Active' || !plan.plannedReviewDate) continue;
          const bId = resolveRecordBranchId(plan.branchId);
          if (!isRuleAllowedInBranch(rule, bId)) continue;
          const branchToday = resolveBranchTodayIso(bId, branches, referenceDate);
          const daysUntil = diffCalendarDaysIso(plan.plannedReviewDate, branchToday);
          if (daysUntil < 0 || daysUntil > leadDays) continue;
          tryQueueAutomatedTask({
            rule,
            title: `Care Plan Review Approaching (${plan.carePlanNumber})`,
            description: `Planned clinical care plan review date (${plan.plannedReviewDate}) is within ${leadDays} day(s). Coordinate clinician review.`,
            category: 'Clinical Documentation Review',
            branchId: bId,
            sourceModule: 'carePlans',
            sourceRecordId: plan.id,
            sourceRecordReference: plan.carePlanNumber,
            relatedPatientId: plan.patientId,
            relatedPatientCode: plan.patientCode,
            preferredDoctorKey: plan.doctorId || plan.doctorName,
          });
        }

        for (const obs of safetyObservations) {
          if (obs.status === 'Resolved' || obs.status === 'Closed') continue;
          const reviewDate = obs.doctorAssessment?.nextReviewDate || obs.dueReviewAt;
          if (!reviewDate) continue;
          const bId = resolveRecordBranchId(obs.branchId);
          if (!isRuleAllowedInBranch(rule, bId)) continue;
          const branchToday = resolveBranchTodayIso(bId, branches, referenceDate);
          const daysUntil = diffCalendarDaysIso(reviewDate, branchToday);
          if (daysUntil < 0 || daysUntil > leadDays) continue;
          tryQueueAutomatedTask({
            rule,
            title: `Safety Observation Review Approaching (${obs.safetyReference})`,
            description: `Clinical safety monitoring review date (${reviewDate}) is approaching; clinician review is requested.`,
            category: 'Clinical Documentation Review',
            branchId: bId,
            sourceModule: 'clinicalSafety',
            sourceRecordId: obs.id,
            sourceRecordReference: obs.safetyReference,
            relatedPatientId: obs.patientId,
            relatedPatientCode: obs.patientCode,
            preferredDoctorKey: obs.assignedDoctorUid,
          });
        }
        break;
      }

      case 'inventory_expiry_approaching': {
        const leadDays = Math.max(1, rule.leadDaysBeforeDue);
        for (const batch of medicineBatches) {
          const avail = Number(batch.stock ?? 0);
          if (avail <= 0 || batch.recalled || batch.quarantined || !batch.expiryDate) continue;
          const bId = resolveRecordBranchId(batch.branchId);
          if (!isRuleAllowedInBranch(rule, bId)) continue;
          const branchToday = resolveBranchTodayIso(bId, branches, referenceDate);
          const daysUntil = diffCalendarDaysIso(batch.expiryDate, branchToday);
          if (daysUntil > leadDays) continue;
          tryQueueAutomatedTask({
            rule,
            title: `Batch Expiry Audit Required (${batch.medicineName} · ${batch.batchNumber})`,
            description: `Physical lot ${batch.batchNumber} (${avail} units) expires on ${batch.expiryDate}. Verify quarantine/return action per SOP.`,
            category: 'Inventory & Expiry Review',
            branchId: bId,
            sourceModule: 'medicineInventory',
            sourceRecordId: batch.id,
            sourceRecordReference: `${batch.batchNumber}`,
          });
        }
        break;
      }

      case 'missing_admin_documentation': {
        for (const pat of patients) {
          if (pat.status === 'Archived') continue;
          const missingEmergencyPhone = !pat.emergencyContact?.phone?.trim();
          const missingBranch = !pat.branchId?.trim();
          if (!missingEmergencyPhone && !missingBranch) continue;
          const bId = resolveRecordBranchId(pat.branchId);
          if (!isRuleAllowedInBranch(rule, bId)) continue;
          tryQueueAutomatedTask({
            rule,
            title: `Complete Registration Admin Details (${pat.patientId})`,
            description: `Missing administrative profile fields (${[
              missingEmergencyPhone ? 'Emergency Contact Phone' : '',
              missingBranch ? 'Home Branch Reference' : '',
            ]
              .filter(Boolean)
              .join(', ')}). Update demographic documentation at next desk contact.`,
            category: 'Administrative Task',
            branchId: bId,
            sourceModule: 'patients',
            sourceRecordId: pat.id,
            sourceRecordReference: pat.patientId,
            relatedPatientId: pat.id,
            relatedPatientCode: pat.patientId,
          });
        }
        break;
      }
    }
  }

  return {
    createdTasks,
    skippedDuplicates,
    evaluatedRuleCount,
  };
}

// ---------------------------------------------------------------------------
// 5. ZERO-PII AGGREGATE DASHBOARD SUMMARY (NO DOCTOR/STAFF RANKING)
// ---------------------------------------------------------------------------

export function aggregateWorkflowTaskDashboardSummary(params: {
  tasks: ClinicWorkflowTask[];
  branches: ClinicBranch[];
  actor: WorkflowTaskActor | null | undefined;
  departments?: DepartmentSetting[];
  referenceDate?: Date;
}): WorkflowTaskDashboardSummary {
  const { tasks, branches, actor, departments = [], referenceDate = new Date() } = params;
  const scoped = tasks.filter((t) => canAccessWorkflowTask(actor, t, departments));

  let myOpenTasks = 0;
  let openCount = 0;
  let assignedCount = 0;
  let inProgressCount = 0;
  let waitingCount = 0;
  let overdueCount = 0;
  let escalatedCount = 0;
  let completedCount = 0;
  let cancelledCount = 0;

  const branchMap = new Map<
    string,
    { branchId: string; branchName: string; openCount: number; overdueCount: number; completedCount: number }
  >();
  const catMap = new Map<
    WorkflowTaskCategory,
    { category: WorkflowTaskCategory; openCount: number; completedCount: number }
  >();

  for (const t of scoped) {
    const active = isWorkflowTaskActive(t.status);
    const overdue = isWorkflowTaskOverdue(t, branches, referenceDate);

    if (active && actor?.uid && t.assignedToUid === actor.uid) myOpenTasks += 1;
    if (t.status === 'Open' || t.status === 'Reopened') openCount += 1;
    if (t.status === 'Assigned') assignedCount += 1;
    if (t.status === 'In Progress') inProgressCount += 1;
    if (t.status === 'Waiting') waitingCount += 1;
    if (overdue) overdueCount += 1;
    if (active && t.escalated) escalatedCount += 1;
    if (t.status === 'Completed') completedCount += 1;
    if (t.status === 'Cancelled') cancelledCount += 1;

    const branchObj = branches.find((b) => b.id === t.branchId);
    const bEntry = branchMap.get(t.branchId) || {
      branchId: t.branchId,
      branchName: branchObj?.name || t.branchId,
      openCount: 0,
      overdueCount: 0,
      completedCount: 0,
    };
    if (active) bEntry.openCount += 1;
    if (overdue) bEntry.overdueCount += 1;
    if (t.status === 'Completed') bEntry.completedCount += 1;
    branchMap.set(t.branchId, bEntry);

    const cEntry = catMap.get(t.category) || {
      category: t.category,
      openCount: 0,
      completedCount: 0,
    };
    if (active) cEntry.openCount += 1;
    if (t.status === 'Completed') cEntry.completedCount += 1;
    catMap.set(t.category, cEntry);
  }

  let onTrackCount = 0;
  let dueSoonCount = 0;
  let breachedCount = 0;
  let openEscalationsCount = 0;
  let totalResponseMins = 0;
  let responseCount = 0;
  let totalCompletionMins = 0;
  let completionCount = 0;
  let completedWithinSlaCount = 0;
  let totalSlaApplicableCompleted = 0;

  for (const t of scoped) {
    const active = isWorkflowTaskActive(t.status);
    const overdue = isWorkflowTaskOverdue(t, branches, referenceDate);

    if (active && actor?.uid && t.assignedToUid === actor.uid) myOpenTasks += 1;
    if (t.status === 'Open' || t.status === 'Reopened') openCount += 1;
    if (t.status === 'Assigned') assignedCount += 1;
    if (t.status === 'In Progress') inProgressCount += 1;
    if (t.status === 'Waiting') waitingCount += 1;
    if (overdue) overdueCount += 1;
    if (active && t.escalated) escalatedCount += 1;
    if (t.status === 'Completed') completedCount += 1;
    if (t.status === 'Cancelled') cancelledCount += 1;

    if (t.slaStatus === 'On Track') onTrackCount += 1;
    if (t.slaStatus === 'Due Soon') dueSoonCount += 1;
    if (t.slaStatus === 'Breached') breachedCount += 1;

    if (t.escalations && t.escalations.some((e) => e.status === 'Open' || e.status === 'Acknowledged')) {
      openEscalationsCount += 1;
    }

    if (t.responseDurationMinutes !== undefined && t.responseDurationMinutes >= 0) {
      totalResponseMins += t.responseDurationMinutes;
      responseCount += 1;
    }
    if (t.resolutionDurationMinutes !== undefined && t.resolutionDurationMinutes >= 0) {
      totalCompletionMins += t.resolutionDurationMinutes;
      completionCount += 1;
    }
    if (t.slaStatus === 'Completed Within SLA') {
      completedWithinSlaCount += 1;
      totalSlaApplicableCompleted += 1;
    } else if (t.slaStatus === 'Completed Late') {
      totalSlaApplicableCompleted += 1;
    }

    const branchObj = branches.find((b) => b.id === t.branchId);
    const bEntry = branchMap.get(t.branchId) || {
      branchId: t.branchId,
      branchName: branchObj?.name || t.branchId,
      openCount: 0,
      overdueCount: 0,
      completedCount: 0,
    };
    if (active) bEntry.openCount += 1;
    if (overdue) bEntry.overdueCount += 1;
    if (t.status === 'Completed') bEntry.completedCount += 1;
    branchMap.set(t.branchId, bEntry);

    const cEntry = catMap.get(t.category) || {
      category: t.category,
      openCount: 0,
      completedCount: 0,
    };
    if (active) cEntry.openCount += 1;
    if (t.status === 'Completed') cEntry.completedCount += 1;
    catMap.set(t.category, cEntry);
  }

  const averageResponseTimeMinutes = responseCount > 0 ? Math.round(totalResponseMins / responseCount) : null;
  const averageCompletionTimeMinutes = completionCount > 0 ? Math.round(totalCompletionMins / completionCount) : null;
  const slaCompliancePercentage =
    totalSlaApplicableCompleted > 0
      ? Number(((completedWithinSlaCount / totalSlaApplicableCompleted) * 100).toFixed(1))
      : null;

  return {
    totalTasks: scoped.length,
    myOpenTasks,
    openCount,
    assignedCount,
    inProgressCount,
    waitingCount,
    overdueCount,
    escalatedCount,
    completedCount,
    cancelledCount,
    onTrackCount,
    dueSoonCount,
    breachedCount,
    openEscalationsCount,
    averageResponseTimeMinutes,
    averageCompletionTimeMinutes,
    slaCompliancePercentage,
    byBranch: Array.from(branchMap.values()),
    byCategory: Array.from(catMap.values()),
  };
}

// ---------------------------------------------------------------------------
// 6. PHASE 50 SLA & ESCALATION MANAGEMENT FUNCTIONS
// ---------------------------------------------------------------------------

export const DEFAULT_WORKFLOW_SLA_POLICIES: WorkflowSlaPolicy[] = WORKFLOW_TASK_CATEGORIES.map((cat, idx) => ({
  id: `sla-policy-${idx + 1}`,
  category: cat,
  priority: 'Medium',
  targetResponseTimeMinutes: 120,
  targetCompletionTimeMinutes: 1440,
  enabled: true,
  escalationThresholdMinutes: 2880,
  updatedAt: '2026-03-01T00:00:00.000Z',
  updatedByName: 'System Admin',
}));

export function resolveApplicableSlaPolicy(
  task: Pick<ClinicWorkflowTask, 'category' | 'priority' | 'branchId' | 'slaPolicyId'>,
  policies: WorkflowSlaPolicy[]
): WorkflowSlaPolicy | null {
  if (task.slaPolicyId) {
    const found = policies.find((p) => p.id === task.slaPolicyId && p.enabled);
    if (found) return found;
  }
  const matches = policies.filter((p) => p.enabled && p.category === task.category);
  const exact = matches.find(
    (p) =>
      p.priority === task.priority &&
      (!p.branchScopeIds || p.branchScopeIds.length === 0 || p.branchScopeIds.includes(task.branchId))
  );
  if (exact) return exact;
  const anyPriority = matches.find(
    (p) => !p.branchScopeIds || p.branchScopeIds.length === 0 || p.branchScopeIds.includes(task.branchId)
  );
  if (anyPriority) return anyPriority;
  return matches[0] || null;
}

export function computeTaskSlaStatus(params: {
  task: ClinicWorkflowTask;
  policy: WorkflowSlaPolicy | null;
  branches: ClinicBranch[];
  referenceDate?: Date;
}): {
  slaStatus: SlaStatusType;
  responseDurationMinutes?: number;
  resolutionDurationMinutes?: number;
  overdueDurationMinutes: number;
} {
  const { task, policy, referenceDate = new Date() } = params;
  if (!policy || !policy.enabled) {
    return { slaStatus: 'Not Applicable', overdueDurationMinutes: 0 };
  }
  if (task.status === 'Cancelled') {
    return { slaStatus: 'Not Applicable', overdueDurationMinutes: 0 };
  }

  const startMs = task.slaStartAt ? new Date(task.slaStartAt).getTime() : new Date(task.createdAt).getTime();
  const nowMs = referenceDate.getTime();
  const elapsedMinutes = Math.max(0, Math.round((nowMs - startMs) / 60000));

  let respDuration: number | undefined = task.responseDurationMinutes;
  if (task.firstResponseAt) {
    respDuration = Math.max(0, Math.round((new Date(task.firstResponseAt).getTime() - startMs) / 60000));
  } else if (task.status === 'In Progress' || task.status === 'Completed' || task.status === 'Waiting') {
    respDuration = elapsedMinutes;
  }

  let resDuration: number | undefined = task.resolutionDurationMinutes;
  if (task.completedAt) {
    resDuration = Math.max(0, Math.round((new Date(task.completedAt).getTime() - startMs) / 60000));
  }

  if (task.status === 'Completed') {
    const finalRes = resDuration ?? elapsedMinutes;
    const completedWithin = finalRes <= policy.targetCompletionTimeMinutes;
    return {
      slaStatus: completedWithin ? 'Completed Within SLA' : 'Completed Late',
      responseDurationMinutes: respDuration,
      resolutionDurationMinutes: resDuration,
      overdueDurationMinutes: Math.max(0, finalRes - policy.targetCompletionTimeMinutes),
    };
  }

  const targetComp = policy.targetCompletionTimeMinutes;
  const dueSoonThreshold = targetComp * 0.8;

  let status: SlaStatusType = 'On Track';
  let overdueMin = 0;

  if (elapsedMinutes > targetComp) {
    status = 'Breached';
    overdueMin = elapsedMinutes - targetComp;
  } else if (elapsedMinutes >= dueSoonThreshold) {
    status = 'Due Soon';
  } else {
    status = 'On Track';
  }

  return {
    slaStatus: status,
    responseDurationMinutes: respDuration,
    resolutionDurationMinutes: resDuration,
    overdueDurationMinutes: overdueMin,
  };
}

export function evaluateTaskEscalation(params: {
  task: ClinicWorkflowTask;
  policy: WorkflowSlaPolicy | null;
  actor?: WorkflowTaskActor;
  referenceDate?: Date;
}): { shouldEscalate: boolean; newEntry?: WorkflowTaskEscalationEntry } {
  const { task, policy, actor, referenceDate = new Date() } = params;
  if (!policy || !policy.enabled || task.status === 'Completed' || task.status === 'Cancelled') {
    return { shouldEscalate: false };
  }

  const startMs = task.slaStartAt ? new Date(task.slaStartAt).getTime() : new Date(task.createdAt).getTime();
  const elapsedMinutes = Math.max(0, Math.round((referenceDate.getTime() - startMs) / 60000));
  const escalationThreshold = policy.escalationThresholdMinutes || policy.targetCompletionTimeMinutes * 1.25;

  const activeEscalations = task.escalations || [];
  const alreadyEscalatedForLevel = activeEscalations.some(
    (e) => e.level === 1 && (e.status === 'Open' || e.status === 'Acknowledged')
  );

  if (elapsedMinutes >= escalationThreshold && !alreadyEscalatedForLevel) {
    const currentLevel = task.escalationLevel || 0;
    const newLevel = currentLevel + 1;
    const entryId = `esc-${task.id}-${Date.now()}`;
    const entry: WorkflowTaskEscalationEntry = {
      id: entryId,
      level: newLevel,
      reason: `Automated SLA escalation: Elapsed time (${elapsedMinutes} mins) exceeded threshold (${escalationThreshold} mins).`,
      timestamp: referenceDate.toISOString(),
      previousLevel: currentLevel,
      newLevel,
      responsibleActorUid: actor?.uid || task.assignedToUid || 'system',
      responsibleActorName: actor?.name || task.assignedToName || 'System Automated Watchdog',
      status: 'Open',
      escalatedAt: referenceDate.toISOString(),
      escalatedByUid: actor?.uid || 'system',
      escalatedByName: actor?.name || 'System Automated Watchdog',
      escalatedByRole: actor?.role || 'Admin',
    };
    return { shouldEscalate: true, newEntry: entry };
  }

  return { shouldEscalate: false };
}

export function acknowledgeTaskEscalation(
  task: ClinicWorkflowTask,
  escalationId: string,
  actor: WorkflowTaskActor
): ClinicWorkflowTask {
  const now = new Date().toISOString();
  const updatedEscalations = (task.escalations || []).map((esc) => {
    if (esc.id === escalationId && esc.status === 'Open') {
      return {
        ...esc,
        status: 'Acknowledged' as const,
        acknowledgedAt: now,
        acknowledgedByUid: actor.uid,
        acknowledgedByName: actor.name,
      };
    }
    return esc;
  });

  const historyEntry: WorkflowTaskHistoryEntry = {
    id: `hist-${Date.now()}`,
    action: 'Escalation Acknowledged',
    previousStatus: task.status,
    newStatus: task.status,
    performedByUid: actor.uid,
    performedByName: actor.name,
    performedByRole: actor.role || 'Admin',
    performedAt: now,
    reason: `Acknowledged escalation #${escalationId}`,
  };

  return {
    ...task,
    escalations: updatedEscalations,
    history: [historyEntry, ...(task.history || [])],
    updatedAt: now,
    updatedByUid: actor.uid,
  };
}

export function resolveTaskEscalation(
  task: ClinicWorkflowTask,
  escalationId: string,
  resolutionReason: string,
  actor: WorkflowTaskActor
): ClinicWorkflowTask {
  const now = new Date().toISOString();
  const updatedEscalations = (task.escalations || []).map((esc) => {
    if (esc.id === escalationId && (esc.status === 'Open' || esc.status === 'Acknowledged')) {
      return {
        ...esc,
        status: 'Resolved' as const,
        resolvedAt: now,
        resolvedByUid: actor.uid,
        resolvedByName: actor.name,
        resolutionReason,
      };
    }
    return esc;
  });

  const openEscalationsLeft = updatedEscalations.filter((e) => e.status === 'Open' || e.status === 'Acknowledged');
  const isStillEscalated = openEscalationsLeft.length > 0;

  const historyEntry: WorkflowTaskHistoryEntry = {
    id: `hist-${Date.now()}`,
    action: 'Escalation Resolved',
    previousStatus: task.status,
    newStatus: task.status,
    performedByUid: actor.uid,
    performedByName: actor.name,
    performedByRole: actor.role || 'Admin',
    performedAt: now,
    reason: resolutionReason,
  };

  return {
    ...task,
    escalated: isStillEscalated,
    escalationLevel: isStillEscalated ? task.escalationLevel : 0,
    escalations: updatedEscalations,
    history: [historyEntry, ...(task.history || [])],
    updatedAt: now,
    updatedByUid: actor.uid,
  };
}

// ---------------------------------------------------------------------------
// 7. PHASE 51 CLINICAL OPERATIONS & WORKLOAD MANAGEMENT FUNCTIONS
// ---------------------------------------------------------------------------

export interface StaffWorkloadSummaryItem {
  staffUid: string;
  staffName: string;
  role: StaffRole;
  branchId?: string;
  department?: string;
  totalAssigned: number;
  pendingCount: number;
  inProgressCount: number;
  completedCount: number;
  overdueCount: number;
  breachedCount: number;
  excessiveWorkloadWarning: boolean;
}

export interface DoctorWorkloadSummaryItem {
  doctorId: string;
  doctorName: string;
  branchId?: string;
  todayAppointmentsCount: number;
  pendingConsultationTasksCount: number;
  documentationTasksCount: number;
  followUpTasksCount: number;
  outstandingReviewTasksCount: number;
}

export function computeStaffWorkloadSummary(params: {
  tasks: ClinicWorkflowTask[];
  staff: StaffMember[];
  branches: ClinicBranch[];
  referenceDate?: Date;
  threshold?: number;
}): StaffWorkloadSummaryItem[] {
  const { tasks, staff, branches, referenceDate = new Date(), threshold = 5 } = params;
  const map = new Map<string, StaffWorkloadSummaryItem>();

  for (const s of staff) {
    if (s.employmentStatus !== 'Active') continue;
    map.set(s.uid || s.id, {
      staffUid: s.uid || s.id,
      staffName: s.name,
      role: s.role,
      branchId: s.branchId,
      department: s.department,
      totalAssigned: 0,
      pendingCount: 0,
      inProgressCount: 0,
      completedCount: 0,
      overdueCount: 0,
      breachedCount: 0,
      excessiveWorkloadWarning: false,
    });
  }

  for (const t of tasks) {
    if (!t.assignedToUid) continue;
    let entry = map.get(t.assignedToUid);
    if (!entry) {
      entry = {
        staffUid: t.assignedToUid,
        staffName: t.assignedToName || 'Unknown Staff',
        role: t.assignedToRole || 'Receptionist',
        branchId: t.branchId,
        department: t.departmentName,
        totalAssigned: 0,
        pendingCount: 0,
        inProgressCount: 0,
        completedCount: 0,
        overdueCount: 0,
        breachedCount: 0,
        excessiveWorkloadWarning: false,
      };
      map.set(t.assignedToUid, entry);
    }

    entry.totalAssigned += 1;
    const active = isWorkflowTaskActive(t.status);
    const overdue = isWorkflowTaskOverdue(t, branches, referenceDate);

    if (active && (t.status === 'Open' || t.status === 'Assigned' || t.status === 'Reopened')) {
      entry.pendingCount += 1;
    }
    if (active && t.status === 'In Progress') {
      entry.inProgressCount += 1;
    }
    if (t.status === 'Completed') {
      entry.completedCount += 1;
    }
    if (overdue) {
      entry.overdueCount += 1;
    }
    if (t.slaStatus === 'Breached') {
      entry.breachedCount += 1;
    }
  }

  const results = Array.from(map.values());
  for (const item of results) {
    const activePending = item.pendingCount + item.inProgressCount;
    item.excessiveWorkloadWarning = activePending >= threshold;
  }

  return results;
}

export function computeDoctorWorkloadSummary(params: {
  tasks: ClinicWorkflowTask[];
  appointments: Appointment[];
  doctors: StaffMember[];
  branches: ClinicBranch[];
  referenceDate?: Date;
}): DoctorWorkloadSummaryItem[] {
  const { tasks, appointments, doctors, branches, referenceDate = new Date() } = params;
  const docMap = new Map<string, DoctorWorkloadSummaryItem>();

  const activeDoctors = doctors.filter((d) => d.role === 'Doctor' && d.employmentStatus === 'Active');
  for (const doc of activeDoctors) {
    const docKey = doc.uid || doc.id;
    docMap.set(docKey, {
      doctorId: docKey,
      doctorName: doc.name,
      branchId: doc.branchId,
      todayAppointmentsCount: 0,
      pendingConsultationTasksCount: 0,
      documentationTasksCount: 0,
      followUpTasksCount: 0,
      outstandingReviewTasksCount: 0,
    });
  }

  const defaultBranch = branches[0]?.id || 'branch-main';
  const todayIso = resolveBranchTodayIso(defaultBranch, branches, referenceDate);

  for (const apt of appointments) {
    if (apt.date !== todayIso || apt.status === 'Cancelled') continue;
    const docId = apt.doctorId || apt.doctorName;
    let entry = Array.from(docMap.values()).find(
      (d) => d.doctorId === docId || d.doctorName.toLowerCase() === apt.doctorName.toLowerCase()
    );
    if (!entry) {
      entry = {
        doctorId: docId,
        doctorName: apt.doctorName,
        branchId: apt.branchId,
        todayAppointmentsCount: 0,
        pendingConsultationTasksCount: 0,
        documentationTasksCount: 0,
        followUpTasksCount: 0,
        outstandingReviewTasksCount: 0,
      };
      docMap.set(docId, entry);
    }
    entry.todayAppointmentsCount += 1;
  }

  for (const t of tasks) {
    if (!isWorkflowTaskActive(t.status)) continue;
    const docKey = t.assignedToUid;
    if (!docKey) continue;
    let entry = docMap.get(docKey);
    if (!entry) {
      entry = {
        doctorId: docKey,
        doctorName: t.assignedToName || 'Doctor',
        branchId: t.branchId,
        todayAppointmentsCount: 0,
        pendingConsultationTasksCount: 0,
        documentationTasksCount: 0,
        followUpTasksCount: 0,
        outstandingReviewTasksCount: 0,
      };
      docMap.set(docKey, entry);
    }

    if (t.category === 'Clinical Documentation Review') entry.documentationTasksCount += 1;
    else if (t.category === 'Patient Follow-Up') entry.followUpTasksCount += 1;
    else if (t.category === 'QA Correction Task') entry.outstandingReviewTasksCount += 1;
    else entry.pendingConsultationTasksCount += 1;
  }

  return Array.from(docMap.values());
}

export function getEligibleStaffForCategory(params: {
  category: WorkflowTaskCategory;
  branchId: string;
  staff: StaffMember[];
  departments?: DepartmentSetting[];
  leaves?: StaffLeaveRequest[];
  date?: string;
}): StaffMember[] {
  const { category, branchId, staff, departments = [], leaves = [], date } = params;
  const isClinical = CLINICAL_DOCTOR_BOUNDARY_CATEGORIES.has(category);

  return staff.filter((s) => {
    if (s.employmentStatus !== 'Active') return false;
    if (isClinical && s.role !== 'Doctor' && s.role !== 'Admin') return false;
    if (!canStaffAccessBranch(s, branchId)) return false;
    const elig = validateTaskAssigneeEligibility({
      assignee: s,
      branchId,
      departmentName: s.department || '',
      departments,
      leaves,
      dueDate: date,
    });
    return elig.eligible;
  });
}


