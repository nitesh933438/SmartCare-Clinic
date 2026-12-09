import { describe, it, expect } from 'vitest';
import {
  computeStaffWorkloadSummary,
  computeDoctorWorkloadSummary,
  getEligibleStaffForCategory,
} from '../../src/lib/workflowTasks';
import { ClinicWorkflowTask, StaffMember, ClinicBranch, Appointment } from '../../src/types/clinic';

describe('Phase 51 Clinical Operations & Daily Workload Management', () => {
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
  ];

  const mockStaff: StaffMember[] = [
    {
      id: 'staff-1',
      employeeId: 'EMP-01',
      uid: 'user-01',
      name: 'Dr. Rajesh Sharma',
      role: 'Doctor',
      designation: 'Senior Consultant',
      department: 'General Outpatient Dept (OPD)',
      email: 'dr.sharma@clinic.com',
      phone: '555-1111',
      shift: 'Morning (8 AM - 2 PM)',
      status: 'On Duty',
      employmentStatus: 'Active',
      joiningDate: '2025-01-01',
      branchId: 'branch-main',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'staff-2',
      employeeId: 'EMP-02',
      uid: 'user-02',
      name: 'Amit Verma',
      role: 'Receptionist',
      designation: 'Front Desk Lead',
      department: 'Front Desk & Patient Triage',
      email: 'amit@clinic.com',
      phone: '555-2222',
      shift: 'Morning (8 AM - 2 PM)',
      status: 'On Duty',
      employmentStatus: 'Active',
      joiningDate: '2025-01-01',
      branchId: 'branch-main',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const mockTasks: ClinicWorkflowTask[] = [
    {
      id: 't-w1',
      taskReference: 'TSK-2026-0201',
      title: 'Follow-up call',
      description: 'Test',
      category: 'Patient Follow-Up',
      branchId: 'branch-main',
      departmentName: 'Front Desk & Patient Triage',
      priority: 'High',
      status: 'Assigned',
      assignedToUid: 'user-02',
      assignedToName: 'Amit Verma',
      assignedToRole: 'Receptionist',
      createdByUid: 'user-01',
      createdByName: 'Dr. Rajesh Sharma',
      createdByRole: 'Doctor',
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
    },
    {
      id: 't-w2',
      taskReference: 'TSK-2026-0202',
      title: 'Clinical Care Review',
      description: 'Test',
      category: 'Clinical Documentation Review',
      branchId: 'branch-main',
      departmentName: 'General Outpatient Dept (OPD)',
      priority: 'Urgent',
      status: 'In Progress',
      assignedToUid: 'user-01',
      assignedToName: 'Dr. Rajesh Sharma',
      assignedToRole: 'Doctor',
      createdByUid: 'user-01',
      createdByName: 'Dr. Rajesh Sharma',
      createdByRole: 'Doctor',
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
    },
  ];

  const mockAppointments: Appointment[] = [
    {
      id: 'apt-1',
      tokenNumber: 1,
      patientId: 'pat-1',
      patientName: 'Test Patient',
      patientPhone: '555-1234',
      doctorId: 'user-01',
      doctorName: 'Dr. Rajesh Sharma',
      department: 'General Outpatient Dept (OPD)',
      date: '2026-03-05',
      time: '10:00 AM',
      type: 'Consultation',
      status: 'Scheduled',
      symptoms: 'Fever',
      fee: 500,
      branchId: 'branch-main',
    },
  ];

  it('1. Computes staff workload summary accurately and detects excessive workload warnings', () => {
    const overloadedTasks: ClinicWorkflowTask[] = [
      ...mockTasks,
      ...Array.from({ length: 5 }).map((_, i) => ({
        id: `t-extra-${i}`,
        taskReference: `TSK-2026-02${i + 10}`,
        title: `Extra task ${i}`,
        description: 'Test',
        category: 'Patient Follow-Up' as const,
        branchId: 'branch-main',
        departmentName: 'Front Desk & Patient Triage',
        priority: 'Medium' as const,
        status: 'Open' as const,
        assignedToUid: 'user-02',
        assignedToName: 'Amit Verma',
        assignedToRole: 'Receptionist' as const,
        createdByUid: 'user-01',
        createdByName: 'Dr. Rajesh Sharma',
        createdByRole: 'Doctor' as const,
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
        clinicalActionBoundaryNotice: true as const,
      })),
    ];

    const workload = computeStaffWorkloadSummary({
      tasks: overloadedTasks,
      staff: mockStaff,
      branches: mockBranches,
      referenceDate: new Date('2026-03-05T12:00:00.000Z'),
      threshold: 5,
    });

    const amitWorkload = workload.find((w) => w.staffUid === 'user-02');
    expect(amitWorkload).toBeDefined();
    expect(amitWorkload?.pendingCount).toBe(6);
    expect(amitWorkload?.excessiveWorkloadWarning).toBe(true);

    const docWorkload = workload.find((w) => w.staffUid === 'user-01');
    expect(docWorkload?.inProgressCount).toBe(1);
    expect(docWorkload?.excessiveWorkloadWarning).toBe(false);
  });

  it('2. Computes doctor workload summary with appointments and task categories', () => {
    const docSummary = computeDoctorWorkloadSummary({
      tasks: mockTasks,
      appointments: mockAppointments,
      doctors: mockStaff,
      branches: mockBranches,
      referenceDate: new Date('2026-03-05T12:00:00.000Z'),
    });

    const docSharma = docSummary.find((d) => d.doctorId === 'user-01');
    expect(docSharma).toBeDefined();
    expect(docSharma?.todayAppointmentsCount).toBe(1);
    expect(docSharma?.documentationTasksCount).toBe(1);
  });

  it('3. Filters eligible staff for category considering clinical boundaries and branch scope', () => {
    const eligibleClinical = getEligibleStaffForCategory({
      category: 'Clinical Documentation Review',
      branchId: 'branch-main',
      staff: mockStaff,
    });
    expect(eligibleClinical.some((s) => s.role === 'Doctor')).toBe(true);
    expect(eligibleClinical.some((s) => s.role === 'Receptionist')).toBe(false);

    const eligibleAdmin = getEligibleStaffForCategory({
      category: 'Patient Follow-Up',
      branchId: 'branch-main',
      staff: mockStaff,
    });
    expect(eligibleAdmin.length).toBe(2);
  });
});
