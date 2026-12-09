import { describe, it, expect } from 'vitest';
import {
  DEFAULT_WORKFLOW_SLA_POLICIES,
  resolveApplicableSlaPolicy,
  computeTaskSlaStatus,
  evaluateTaskEscalation,
  acknowledgeTaskEscalation,
  resolveTaskEscalation,
  aggregateWorkflowTaskDashboardSummary,
} from '../../src/lib/workflowTasks';
import { ClinicWorkflowTask, WorkflowSlaPolicy, ClinicBranch } from '../../src/types/clinic';

describe('Phase 50 Clinical Workflow SLA & Escalation Management', () => {
  const mockBranches: ClinicBranch[] = [
    {
      id: 'branch-main',
      code: 'MAIN',
      name: 'Main City Clinic',
      address: '123 Health Ave',
      phone: '555-0100',
      email: 'main@clinic.com',
      openingHours: '09:00',
      closingHours: '17:00',
      timezone: 'Asia/Kolkata',
      active: true,
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'branch-east',
      code: 'EAST',
      name: 'Eastside Branch',
      address: '456 East Blvd',
      phone: '555-0200',
      email: 'east@clinic.com',
      openingHours: '09:00',
      closingHours: '17:00',
      timezone: 'Asia/Kolkata',
      active: false,
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const customPolicy: WorkflowSlaPolicy = {
    id: 'pol-custom-1',
    category: 'Patient Follow-Up',
    priority: 'Urgent',
    targetResponseTimeMinutes: 30,
    targetCompletionTimeMinutes: 120,
    branchScopeIds: ['branch-main'],
    enabled: true,
    escalationThresholdMinutes: 180,
    updatedAt: '2026-03-01T00:00:00.000Z',
    updatedByName: 'Admin',
  };

  const policies = [...DEFAULT_WORKFLOW_SLA_POLICIES, customPolicy];

  it('1. Validates SLA policy resolution (Priority, Branch Scope, Fallback)', () => {
    const taskUrgentMain: ClinicWorkflowTask = {
      id: 't-1',
      taskReference: 'TSK-2026-0001',
      title: 'Urgent Follow-up',
      description: 'Test',
      category: 'Patient Follow-Up',
      branchId: 'branch-main',
      departmentName: 'OPD',
      priority: 'Urgent',
      status: 'Open',
      createdByUid: 'user-01',
      createdByName: 'Admin',
      createdByRole: 'Admin',
      createdAt: '2026-03-05T10:00:00.000Z',
      updatedAt: '2026-03-05T10:00:00.000Z',
      dueDate: '2026-03-05',
      previousAssigneeUids: [],
      reopenCount: 0,
      escalated: false,
      escalationLevel: 0,
      escalations: [],
      progressNotes: [],
      history: [],
      clinicalActionBoundaryNotice: true,
    };

    const resolved = resolveApplicableSlaPolicy(taskUrgentMain, policies);
    expect(resolved).not.toBeNull();
    expect(resolved?.id).toBe('pol-custom-1');

    const taskOther: ClinicWorkflowTask = {
      ...taskUrgentMain,
      id: 't-2',
      category: 'Administrative Task',
      priority: 'Low',
      updatedAt: '2026-03-05T10:00:00.000Z',
    };
    const resolvedOther = resolveApplicableSlaPolicy(taskOther, policies);
    expect(resolvedOther).not.toBeNull();
    expect(resolvedOther?.category).toBe('Administrative Task');
  });

  it('2. Computes response-time and completion-time calculations correctly', () => {
    const policy: WorkflowSlaPolicy = {
      id: 'p-test',
      category: 'Patient Follow-Up',
      priority: 'Medium',
      targetResponseTimeMinutes: 60,
      targetCompletionTimeMinutes: 300,
      enabled: true,
      escalationThresholdMinutes: 600,
      updatedAt: '2026-03-01T00:00:00.000Z',
    };

    const task: ClinicWorkflowTask = {
      id: 't-3',
      taskReference: 'TSK-2026-0003',
      title: 'Task completion test',
      description: 'Test',
      category: 'Patient Follow-Up',
      branchId: 'branch-main',
      departmentName: 'OPD',
      priority: 'Medium',
      status: 'Completed',
      createdByUid: 'user-01',
      createdByName: 'Admin',
      createdByRole: 'Admin',
      createdAt: '2026-03-05T10:00:00.000Z',
      slaStartAt: '2026-03-05T10:00:00.000Z',
      firstResponseAt: '2026-03-05T10:30:00.000Z',
      completedAt: '2026-03-05T13:00:00.000Z', // 180 mins elapsed
      updatedAt: '2026-03-05T13:00:00.000Z',
      dueDate: '2026-03-05',
      previousAssigneeUids: [],
      reopenCount: 0,
      escalated: false,
      escalationLevel: 0,
      escalations: [],
      progressNotes: [],
      history: [],
      clinicalActionBoundaryNotice: true,
    };

    const result = computeTaskSlaStatus({
      task,
      policy,
      branches: mockBranches,
      referenceDate: new Date('2026-03-05T14:00:00.000Z'),
    });

    expect(result.responseDurationMinutes).toBe(30);
    expect(result.resolutionDurationMinutes).toBe(180);
    expect(result.slaStatus).toBe('Completed Within SLA');
  });

  it('3. Handles Due Soon and Breached status transitions and cancelled tasks', () => {
    const policy: WorkflowSlaPolicy = {
      id: 'p-test2',
      category: 'Patient Follow-Up',
      priority: 'Medium',
      targetResponseTimeMinutes: 60,
      targetCompletionTimeMinutes: 100,
      enabled: true,
      escalationThresholdMinutes: 200,
      updatedAt: '2026-03-01T00:00:00.000Z',
    };

    const taskActive: ClinicWorkflowTask = {
      id: 't-4',
      taskReference: 'TSK-2026-0004',
      title: 'Due Soon test',
      description: 'Test',
      category: 'Patient Follow-Up',
      branchId: 'branch-main',
      departmentName: 'OPD',
      priority: 'Medium',
      status: 'In Progress',
      createdByUid: 'user-01',
      createdByName: 'Admin',
      createdByRole: 'Admin',
      createdAt: '2026-03-05T10:00:00.000Z',
      slaStartAt: '2026-03-05T10:00:00.000Z',
      updatedAt: '2026-03-05T10:00:00.000Z',
      dueDate: '2026-03-05',
      previousAssigneeUids: [],
      reopenCount: 0,
      escalated: false,
      escalationLevel: 0,
      escalations: [],
      progressNotes: [],
      history: [],
      clinicalActionBoundaryNotice: true,
    };

    // 85 minutes elapsed -> Due Soon (85 >= 100 * 0.8 = 80)
    const resDueSoon = computeTaskSlaStatus({
      task: taskActive,
      policy,
      branches: mockBranches,
      referenceDate: new Date('2026-03-05T11:25:00.000Z'),
    });
    expect(resDueSoon.slaStatus).toBe('Due Soon');

    // 120 minutes elapsed -> Breached (120 > 100)
    const resBreached = computeTaskSlaStatus({
      task: taskActive,
      policy,
      branches: mockBranches,
      referenceDate: new Date('2026-03-05T12:00:00.000Z'),
    });
    expect(resBreached.slaStatus).toBe('Breached');
    expect(resBreached.overdueDurationMinutes).toBe(20);

    // Cancelled task -> Not Applicable
    const taskCancelled = { ...taskActive, status: 'Cancelled' as const };
    const resCancelled = computeTaskSlaStatus({
      task: taskCancelled,
      policy,
      branches: mockBranches,
      referenceDate: new Date('2026-03-05T12:00:00.000Z'),
    });
    expect(resCancelled.slaStatus).toBe('Not Applicable');
  });

  it('4. Prevents duplicate escalation events and supports acknowledgment & resolution', () => {
    const policy: WorkflowSlaPolicy = {
      id: 'p-test3',
      category: 'Patient Follow-Up',
      priority: 'Medium',
      targetResponseTimeMinutes: 60,
      targetCompletionTimeMinutes: 100,
      enabled: true,
      escalationThresholdMinutes: 120,
      updatedAt: '2026-03-01T00:00:00.000Z',
    };

    const task: ClinicWorkflowTask = {
      id: 't-5',
      taskReference: 'TSK-2026-0005',
      title: 'Escalation test',
      description: 'Test',
      category: 'Patient Follow-Up',
      branchId: 'branch-main',
      departmentName: 'OPD',
      priority: 'Medium',
      status: 'Open',
      createdByUid: 'user-01',
      createdByName: 'Admin',
      createdByRole: 'Admin',
      createdAt: '2026-03-05T10:00:00.000Z',
      slaStartAt: '2026-03-05T10:00:00.000Z',
      updatedAt: '2026-03-05T10:00:00.000Z',
      dueDate: '2026-03-05',
      previousAssigneeUids: [],
      reopenCount: 0,
      escalated: false,
      escalationLevel: 0,
      escalations: [],
      progressNotes: [],
      history: [],
      clinicalActionBoundaryNotice: true,
    };

    const eval1 = evaluateTaskEscalation({
      task,
      policy,
      referenceDate: new Date('2026-03-05T12:10:00.000Z'), // 130 mins elapsed >= 120 threshold
    });

    expect(eval1.shouldEscalate).toBe(true);
    expect(eval1.newEntry).toBeDefined();

    const escalatedTask: ClinicWorkflowTask = {
      ...task,
      escalated: true,
      escalationLevel: 1,
      escalations: [eval1.newEntry!],
    };

    // Prevent duplicate escalation for same level
    const eval2 = evaluateTaskEscalation({
      task: escalatedTask,
      policy,
      referenceDate: new Date('2026-03-05T12:20:00.000Z'),
    });
    expect(eval2.shouldEscalate).toBe(false);

    // Acknowledge escalation
    const actor = { uid: 'user-02', name: 'Dr. Supervisor', role: 'Doctor' as const };
    const acked = acknowledgeTaskEscalation(escalatedTask, eval1.newEntry!.id, actor);
    expect(acked.escalations[0].status).toBe('Acknowledged');
    expect(acked.escalations[0].acknowledgedByName).toBe('Dr. Supervisor');

    // Resolve escalation with mandatory reason
    const resolved = resolveTaskEscalation(acked, eval1.newEntry!.id, 'Issue reviewed and reassigned to clinician.', actor);
    expect(resolved.escalations[0].status).toBe('Resolved');
    expect(resolved.escalations[0].resolutionReason).toBe('Issue reviewed and reassigned to clinician.');
    expect(resolved.escalated).toBe(false);
  });

  it('5. Dashboard aggregation computes correct SLA metrics and zero-PII output', () => {
    const tasks: ClinicWorkflowTask[] = [
      {
        id: 't-d1',
        taskReference: 'TSK-2026-0101',
        title: 'Task 1',
        description: 'Test',
        category: 'Administrative Task',
        branchId: 'branch-main',
        departmentName: 'OPD',
        priority: 'Medium',
        status: 'Completed',
        createdByUid: 'user-01',
        createdByName: 'Admin',
        createdByRole: 'Admin',
        createdAt: '2026-03-05T10:00:00.000Z',
        updatedAt: '2026-03-05T10:00:00.000Z',
        dueDate: '2026-03-05',
        slaStatus: 'Completed Within SLA',
        responseDurationMinutes: 30,
        resolutionDurationMinutes: 120,
        previousAssigneeUids: [],
        reopenCount: 0,
        escalated: false,
        escalationLevel: 0,
        escalations: [],
        progressNotes: [],
        history: [],
        clinicalActionBoundaryNotice: true,
      },
      {
        id: 't-d2',
        taskReference: 'TSK-2026-0102',
        title: 'Task 2',
        description: 'Test',
        category: 'Appointment Preparation',
        branchId: 'branch-main',
        departmentName: 'OPD',
        priority: 'High',
        status: 'Open',
        createdByUid: 'user-01',
        createdByName: 'Admin',
        createdByRole: 'Admin',
        createdAt: '2026-03-05T10:00:00.000Z',
        updatedAt: '2026-03-05T10:00:00.000Z',
        dueDate: '2026-03-05',
        slaStatus: 'Breached',
        responseDurationMinutes: 90,
        previousAssigneeUids: [],
        reopenCount: 0,
        escalated: true,
        escalationLevel: 1,
        escalations: [
          {
            id: 'esc-d2',
            level: 1,
            reason: 'Breach',
            timestamp: '2026-03-05T11:00:00.000Z',
            previousLevel: 0,
            newLevel: 1,
            responsibleActorUid: 'user-01',
            responsibleActorName: 'Admin',
            status: 'Open',
          },
        ],
        progressNotes: [],
        history: [],
        clinicalActionBoundaryNotice: true,
      },
    ];

    const actor = { uid: 'user-01', name: 'Admin', role: 'Admin' as const, branchId: 'branch-main' };
    const summary = aggregateWorkflowTaskDashboardSummary({
      tasks,
      branches: mockBranches,
      actor,
      referenceDate: new Date('2026-03-05T12:00:00.000Z'),
    });

    expect(summary.totalTasks).toBe(2);
    expect(summary.breachedCount).toBe(1);
    expect(summary.openEscalationsCount).toBe(1);
    expect(summary.averageResponseTimeMinutes).toBe(60); // (30 + 90) / 2
    expect(summary.averageCompletionTimeMinutes).toBe(120);
    expect(summary.slaCompliancePercentage).toBe(100.0);
    expect(JSON.stringify(summary)).not.toContain('John Doe'); // No patient PII
  });
});
