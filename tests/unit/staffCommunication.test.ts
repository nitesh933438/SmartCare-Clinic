import { describe, expect, it } from 'vitest';
import {
  createStaffMessage,
  createStaffAnnouncement,
  createTaskDiscussionComment,
  createStaffHandover,
  acknowledgeStaffHandover,
  StaffCommActorContext,
} from '../../src/lib/staffCommunication';

const DOCTOR_MAIN: StaffCommActorContext = {
  uid: 'staff-doc-1',
  name: 'Dr. Rajesh Sharma',
  role: 'Doctor',
  department: 'General Internal Medicine',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  status: 'active',
};

const RECEPTION_NORTH: StaffCommActorContext = {
  uid: 'staff-rec-north',
  name: 'Anita North',
  role: 'Receptionist',
  department: 'Front Desk',
  branchId: 'branch-north',
  branchIds: ['branch-north'],
  status: 'active',
};

const ADMIN_MAIN: StaffCommActorContext = {
  uid: 'staff-admin-1',
  name: 'Dr. Admin',
  role: 'Admin',
  department: 'Administration',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  status: 'active',
};

describe('Phase 58 — Clinic Staff Communication & Internal Coordination', () => {
  it('enforces active staff status and branch isolation on direct and branch messages', () => {
    const msg = createStaffMessage({
      actor: DOCTOR_MAIN,
      scope: 'Branch',
      messageText: 'Pharmacy stock check completed for morning shift.',
      branchId: 'branch-main',
      nowIso: '2026-12-15T08:00:00Z',
    });

    expect(msg.scope).toBe('Branch');
    expect(msg.branchId).toBe('branch-main');
    expect(msg.senderName).toBe('Dr. Rajesh Sharma');

    // Cross-branch posting attempt throws branch isolation error
    expect(() =>
      createStaffMessage({
        actor: RECEPTION_NORTH,
        scope: 'Branch',
        messageText: 'Unauthorized cross-branch message',
        branchId: 'branch-main',
      })
    ).toThrow(/branch isolation denied/i);

    // General PII/PHI leakage blocked in staff chat
    expect(() =>
      createStaffMessage({
        actor: DOCTOR_MAIN,
        scope: 'Direct',
        recipientUid: 'staff-rec-north',
        messageText: 'Patient diagnosis is acute viral pharyngitis with fever.',
      })
    ).toThrow(/patient-identifiable medical records must not be transmitted/i);
  });

  it('restricts announcement creation to Admin or Doctor and respects branch scope', () => {
    const ann = createStaffAnnouncement({
      actor: ADMIN_MAIN,
      title: 'Emergency Drill Notice',
      content: 'Scheduled fire safety drill on Friday at 2 PM.',
      targetType: 'Branch',
      targetValue: 'branch-main',
      priority: 'High',
      effectiveDate: '2026-12-15',
      expiryDate: '2026-12-20',
      branchId: 'branch-main',
      nowIso: '2026-12-15T08:30:00Z',
    });

    expect(ann.title).toBe('Emergency Drill Notice');
    expect(ann.priority).toBe('High');
    expect(ann.createdByRole).toBe('Admin');

    // Receptionist cannot create announcements
    expect(() =>
      createStaffAnnouncement({
        actor: RECEPTION_NORTH,
        title: 'Unauthorized Announcement',
        content: 'Testing permission block.',
        targetType: 'All Clinic',
        priority: 'Normal',
        effectiveDate: '2026-12-15',
        expiryDate: '2026-12-20',
      })
    ).toThrow(/only Admin or Doctor staff can create clinic announcements/i);
  });

  it('creates task discussion comments and staff handovers with mutual acknowledgement', () => {
    const comment = createTaskDiscussionComment({
      actor: DOCTOR_MAIN,
      taskId: 'task-101',
      commentText: 'Please verify laboratory QC results before dispensing.',
      nowIso: '2026-12-15T09:00:00Z',
    });

    expect(comment.taskId).toBe('task-101');
    expect(comment.commentText).toContain('laboratory QC');

    const handover = createStaffHandover({
      actor: DOCTOR_MAIN,
      incomingTeamLabel: 'Evening Shift Doctors',
      department: 'General Internal Medicine',
      pendingOperationalItems: ['2 pending ECG reviews in Room 2', '1 urgent lab review'],
      linkedTaskIds: ['task-101'],
      nowIso: '2026-12-15T14:00:00Z',
    });

    expect(handover.acknowledged).toBe(false);
    expect(handover.pendingOperationalItems).toHaveLength(2);

    // Outgoing staff cannot acknowledge their own handover
    expect(() =>
      acknowledgeStaffHandover({
        actor: DOCTOR_MAIN,
        handover,
      })
    ).toThrow(/Outgoing staff member cannot acknowledge their own handover/i);

    // Another authorized staff member in same branch acknowledges handover
    const acknowledged = acknowledgeStaffHandover({
      actor: ADMIN_MAIN,
      handover,
      nowIso: '2026-12-15T14:10:00Z',
    });

    expect(acknowledged.acknowledged).toBe(true);
    expect(acknowledged.acknowledgedByName).toBe('Dr. Admin');
  });
});
