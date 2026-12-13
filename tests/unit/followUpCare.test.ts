import { describe, it, expect } from 'vitest';
import {
  assertCanTransitionFollowUpStatus,
  buildFollowUpId,
  buildFollowUpReminderNotification,
  buildRecallAttemptId,
  buildRecallQueue,
  canRoleAccessFollowUpModule,
  canRoleCreateOrApproveFollowUp,
  canRoleRecordRecallAttempt,
  canRoleScheduleFromFollowUp,
  canRoleViewClinicalFollowUpReason,
  classifyFollowUpBucket,
  computeFollowUpDashboardSummary,
  containsProhibitedComplianceLabel,
  filterFollowUps,
  getEffectiveFollowUpStatus,
  getPatientVisibleFollowUps,
  paginateFollowUps,
  sanitizeFollowUpReasonForRole,
  validateAndBuildRecallAttempt,
  validateAndPrepareFollowUp,
} from '../../src/lib/followUpCare';
import { canUserViewNotification } from '../../src/lib/notifications';
import {
  Consultation,
  FollowUpRecallAttempt,
  FollowUpRecommendation,
  Patient,
} from '../../src/types/clinic';

const INITIAL_PATIENTS: Patient[] = [
  {
    id: 'pat-1',
    patientId: 'SC-2026-1041',
    name: 'Aarav Mehta',
    phone: '9810000001',
    age: 42,
    gender: 'Male',
    bloodGroup: 'O+',
    registrationDate: '2026-01-10',
    lastVisit: '2026-03-15',
    allergies: ['Penicillin'],
    address: '12 Park Street',
    branchId: 'branch-main',
    status: 'Active',
    emergencyContact: { name: 'Pooja Mehta', relationship: 'Spouse', phone: '9810000099' },
  },
  {
    id: 'pat-2',
    patientId: 'SC-2026-1042',
    name: 'Sunita Patil',
    phone: '9810000002',
    age: 51,
    gender: 'Female',
    bloodGroup: 'A+',
    registrationDate: '2026-02-05',
    lastVisit: '2026-03-10',
    allergies: [],
    address: '45 Lake View Road',
    branchId: 'branch-main',
    status: 'Active',
    emergencyContact: { name: 'Rohan Patil', relationship: 'Son', phone: '9810000088' },
  },
];

const INITIAL_CONSULTATIONS: Consultation[] = [
  {
    id: 'con-1',
    patientId: 'pat-1',
    patientName: 'Aarav Mehta',
    doctorId: 'doc-1',
    doctorName: 'Dr. Rajesh Sharma',
    date: '2026-03-01',
    vitals: {
      bloodPressure: '138/88',
      pulse: 78,
      temperature: 98.4,
      weight: 74,
      spo2: 99,
    },
    chiefComplaints: 'Elevated morning BP reading',
    diagnosis: 'Essential Hypertension',
    clinicalNotes: 'Initiated Telmisartan 40mg OD.',
    followUpDays: 20,
    prescriptions: [
      {
        medicineName: 'Telmisartan 40mg',
        dosage: '1 tab',
        frequency: 'OD',
        duration: '30 days',
        instructions: 'Morning after breakfast',
      },
    ],
    branchId: 'branch-main',
  },
];

const INITIAL_FOLLOW_UPS: FollowUpRecommendation[] = [
  {
    id: 'fu-con-1-2026-03-21',
    patientId: 'pat-1',
    patientCode: 'SC-2026-1041',
    patientName: 'Aarav Mehta',
    consultationId: 'con-1',
    doctorId: 'doc-1',
    doctorName: 'Dr. Rajesh Sharma',
    department: 'General Internal Medicine',
    recommendedDate: '2026-03-21',
    reason: 'Review blood pressure chart after 4 weeks of Telmisartan.',
    status: 'Pending',
    doctorApproved: true,
    internalNotes: 'Clinic staff note: confirm home BP log.',
    createdByUid: 'user-01',
    createdByName: 'Dr. Rajesh Sharma',
    createdAt: '2026-03-01T10:00:00.000Z',
    updatedAt: '2026-03-01T10:00:00.000Z',
  },
  {
    id: 'fu-con-2-2026-03-26',
    patientId: 'pat-2',
    patientCode: 'SC-2026-1042',
    patientName: 'Sunita Patil',
    consultationId: 'con-2',
    doctorId: 'doc-1',
    doctorName: 'Dr. Rajesh Sharma',
    department: 'General Internal Medicine',
    recommendedDate: '2026-03-26',
    reason: 'Repeat fasting lipid profile check.',
    status: 'Pending',
    doctorApproved: true,
    createdByUid: 'user-01',
    createdByName: 'Dr. Rajesh Sharma',
    createdAt: '2026-03-05T10:00:00.000Z',
    updatedAt: '2026-03-05T10:00:00.000Z',
  },
  {
    id: 'fu-con-3-draft',
    patientId: 'pat-1',
    patientCode: 'SC-2026-1041',
    patientName: 'Aarav Mehta',
    consultationId: 'con-1',
    doctorId: 'doc-1',
    doctorName: 'Dr. Rajesh Sharma',
    department: 'General Internal Medicine',
    recommendedDate: '2026-04-10',
    reason: 'Pending clinician sign-off for ECG review.',
    status: 'Pending',
    doctorApproved: false,
    createdByUid: 'user-01',
    createdByName: 'Dr. Rajesh Sharma',
    createdAt: '2026-03-10T10:00:00.000Z',
    updatedAt: '2026-03-10T10:00:00.000Z',
  },
];

const INITIAL_FOLLOW_UP_RECALLS: FollowUpRecallAttempt[] = [
  {
    id: 'recall-seed-1',
    followUpId: 'fu-con-2-2026-03-26',
    patientId: 'pat-2',
    patientName: 'Sunita Patil',
    attemptDate: '2026-03-26',
    method: 'Phone',
    outcome: 'Callback Requested',
    staffUid: 'user-04',
    staffName: 'Amit Verma',
    staffRole: 'Receptionist',
    internalNotes: 'Requested call tomorrow afternoon.',
    createdAt: '2026-03-26T15:00:00.000Z',
  },
];

describe('Phase 28 — Patient Follow-up, Recall & Continuity of Care Unit Tests', () => {
  const doctorActor = {
    uid: 'user-01',
    name: 'Dr. Rajesh Sharma',
    role: 'Doctor' as const,
    doctorId: 'doc-1',
  };
  const adminActor = {
    uid: 'user-admin',
    name: 'Clinic Admin',
    role: 'Admin' as const,
  };
  const receptionistActor = {
    uid: 'user-04',
    name: 'Amit Verma',
    role: 'Receptionist' as const,
  };
  const accountantActor = {
    uid: 'user-acc',
    name: 'Neha Finance',
    role: 'Accountant' as const,
  };
  const pharmacistActor = {
    uid: 'user-pharm',
    name: 'Priya Nair',
    role: 'Pharmacist' as const,
  };

  const activePatient: Patient = INITIAL_PATIENTS[0]; // pat-1 (Aarav Mehta)
  const otherPatient: Patient = INITIAL_PATIENTS[1]; // pat-2 (Sunita Patil)
  const consultationForPat1: Consultation = INITIAL_CONSULTATIONS[0]; // con-1 (Dr. Rajesh Sharma, pat-1)

  describe('1. Follow-up Recommendation Creation & Clinical Integrity', () => {
    it('creates a valid doctor-entered follow-up linked to patient and consultation', () => {
      const fu = validateAndPrepareFollowUp({
        actor: doctorActor,
        patient: activePatient,
        consultation: consultationForPat1,
        department: 'General Internal Medicine',
        recommendedDate: '2026-04-15',
        reason: 'Review blood pressure chart after 4 weeks of Telmisartan.',
        doctorApproved: true,
        nowIso: '2026-03-10T10:00:00.000Z',
      });

      expect(fu.patientId).toBe(activePatient.id);
      expect(fu.patientCode).toBe(activePatient.patientId);
      expect(fu.consultationId).toBe(consultationForPat1.id);
      expect(fu.doctorName).toBe(consultationForPat1.doctorName);
      expect(fu.recommendedDate).toBe('2026-04-15');
      expect(fu.status).toBe('Pending');
      expect(fu.doctorApproved).toBe(true);
    });

    it('rejects missing or archived patients and patient/consultation mismatches', () => {
      expect(() =>
        validateAndPrepareFollowUp({
          actor: doctorActor,
          patient: null,
          consultation: consultationForPat1,
          department: 'General Internal Medicine',
          recommendedDate: '2026-04-15',
          reason: 'BP review',
        })
      ).toThrowError(/patient record does not exist/i);

      const archivedPatient: Patient = { ...activePatient, status: 'Archived' };
      expect(() =>
        validateAndPrepareFollowUp({
          actor: doctorActor,
          patient: archivedPatient,
          consultation: consultationForPat1,
          department: 'General Internal Medicine',
          recommendedDate: '2026-04-15',
          reason: 'BP review',
        })
      ).toThrowError(/archived/i);

      expect(() =>
        validateAndPrepareFollowUp({
          actor: doctorActor,
          patient: otherPatient,
          consultation: consultationForPat1,
          department: 'General Internal Medicine',
          recommendedDate: '2026-04-15',
          reason: 'BP review',
        })
      ).toThrowError(/does not belong to the selected patient/i);
    });

    it('rejects recommended dates earlier than consultation date, empty reasons, or unauthorized creators', () => {
      expect(() =>
        validateAndPrepareFollowUp({
          actor: doctorActor,
          patient: activePatient,
          consultation: consultationForPat1,
          department: 'General Internal Medicine',
          recommendedDate: '2025-01-01',
          reason: 'Review labs',
        })
      ).toThrowError(/cannot precede the consultation date/i);

      expect(() =>
        validateAndPrepareFollowUp({
          actor: doctorActor,
          patient: activePatient,
          consultation: consultationForPat1,
          department: 'General Internal Medicine',
          recommendedDate: '2026-04-15',
          reason: '  ',
        })
      ).toThrowError(/between 3 and 280 characters/i);

      expect(() =>
        validateAndPrepareFollowUp({
          actor: receptionistActor,
          patient: activePatient,
          consultation: consultationForPat1,
          department: 'General Internal Medicine',
          recommendedDate: '2026-04-15',
          reason: 'Routine checkup',
        })
      ).toThrowError(/only Doctors or Clinic Admins/i);

      expect(() =>
        validateAndPrepareFollowUp({
          actor: {
            uid: 'user-other-doc',
            name: 'Dr. Kavita Rao',
            role: 'Doctor',
            doctorId: 'doc-99',
          },
          patient: activePatient,
          consultation: consultationForPat1,
          department: 'General Internal Medicine',
          recommendedDate: '2026-04-15',
          reason: 'Attempted cross-doctor note',
        })
      ).toThrowError(/only create follow-ups for their own consultations/i);
    });
  });

  describe('2. Overdue Identification & Dashboard Summary Buckets', () => {
    it('dynamically computes Overdue status for Pending follow-ups past recommendedDate without mutating source', () => {
      const pendingPast: FollowUpRecommendation = {
        ...INITIAL_FOLLOW_UPS[0],
        status: 'Pending',
        recommendedDate: '2026-03-21',
      };
      const pendingToday: FollowUpRecommendation = {
        ...INITIAL_FOLLOW_UPS[0],
        id: 'fu-today',
        status: 'Pending',
        recommendedDate: '2026-03-26',
      };
      const pendingUpcoming: FollowUpRecommendation = {
        ...INITIAL_FOLLOW_UPS[0],
        id: 'fu-upcoming',
        status: 'Pending',
        recommendedDate: '2026-04-01',
      };
      const scheduledPast: FollowUpRecommendation = {
        ...INITIAL_FOLLOW_UPS[0],
        id: 'fu-sched',
        status: 'Scheduled',
        recommendedDate: '2026-03-20',
        scheduledAppointmentId: 'apt-100',
      };
      const completedRec: FollowUpRecommendation = {
        ...INITIAL_FOLLOW_UPS[0],
        id: 'fu-comp',
        status: 'Completed',
        recommendedDate: '2026-03-10',
      };
      const cancelledRec: FollowUpRecommendation = {
        ...INITIAL_FOLLOW_UPS[0],
        id: 'fu-canc',
        status: 'Cancelled',
        recommendedDate: '2026-03-11',
      };

      const today = '2026-03-26';
      expect(getEffectiveFollowUpStatus(pendingPast, today)).toBe('Overdue');
      expect(pendingPast.status).toBe('Pending'); // untouched
      expect(getEffectiveFollowUpStatus(pendingToday, today)).toBe('Pending');
      expect(getEffectiveFollowUpStatus(scheduledPast, today)).toBe('Scheduled');

      expect(classifyFollowUpBucket(pendingPast, today)).toBe('overdue');
      expect(classifyFollowUpBucket(pendingToday, today)).toBe('due_today');
      expect(classifyFollowUpBucket(pendingUpcoming, today)).toBe('upcoming');
      expect(classifyFollowUpBucket(scheduledPast, today)).toBe('scheduled');
      expect(classifyFollowUpBucket(completedRec, today)).toBe('completed');
      expect(classifyFollowUpBucket(cancelledRec, today)).toBe('cancelled');

      const summary = computeFollowUpDashboardSummary(
        [pendingPast, pendingToday, pendingUpcoming, scheduledPast, completedRec, cancelledRec],
        today
      );
      expect(summary).toEqual({
        overdue: 1,
        dueToday: 1,
        upcoming: 1,
        scheduled: 1,
        completed: 1,
        cancelled: 1,
        total: 6,
      });
    });
  });

  describe('3. Duplicate Follow-up Prevention & Idempotency', () => {
    it('generates deterministic document IDs for repeated submissions', () => {
      const id1 = buildFollowUpId({
        consultationId: 'con-1',
        recommendedDate: '2026-04-15',
      });
      const id2 = buildFollowUpId({
        consultationId: 'con-1',
        recommendedDate: '2026-04-15',
      });
      expect(id1).toBe(id2);
      expect(id1).toMatch(/^fu-/);

      const explicitId1 = buildFollowUpId({
        consultationId: 'con-1',
        recommendedDate: '2026-04-15',
        idempotencyKey: 'req_abc_123',
      });
      const explicitId2 = buildFollowUpId({
        consultationId: 'con-1',
        recommendedDate: '2026-04-15',
        idempotencyKey: 'req_abc_123',
      });
      expect(explicitId1).toBe(explicitId2);
      expect(explicitId1).toBe('fu-req_abc_123');
    });

    it('generates deterministic recall attempt IDs when idempotencyKey is provided', () => {
      const r1 = buildRecallAttemptId({
        followUpId: 'fu-1',
        attemptDate: '2026-03-27',
        idempotencyKey: 'rec_attempt_99',
      });
      const r2 = buildRecallAttemptId({
        followUpId: 'fu-1',
        attemptDate: '2026-03-27',
        idempotencyKey: 'rec_attempt_99',
      });
      expect(r1).toBe(r2);
      expect(r1).toBe('recall-rec_attempt_99');
    });
  });

  describe('4. Follow-up Appointment Linkage & Status Transition Immutability', () => {
    it('enforces valid scheduling linkage, completed immutability, and role rules', () => {
      const pendingFu = INITIAL_FOLLOW_UPS[0];
      const completedFu: FollowUpRecommendation = { ...pendingFu, status: 'Completed' };
      const cancelledFu: FollowUpRecommendation = { ...pendingFu, status: 'Cancelled' };

      // Scheduling requires appointment ID
      expect(() =>
        assertCanTransitionFollowUpStatus({
          followUp: pendingFu,
          nextStatus: 'Scheduled',
          actorRole: 'Receptionist',
        })
      ).toThrowError(/requires a linked appointment ID/i);

      // Valid scheduling by Receptionist succeeds
      expect(() =>
        assertCanTransitionFollowUpStatus({
          followUp: pendingFu,
          nextStatus: 'Scheduled',
          actorRole: 'Receptionist',
          scheduledAppointmentId: 'apt-501',
        })
      ).not.toThrow();

      // Receptionist cannot mark Completed clinically
      expect(() =>
        assertCanTransitionFollowUpStatus({
          followUp: pendingFu,
          nextStatus: 'Completed',
          actorRole: 'Receptionist',
        })
      ).toThrowError(/Only a Doctor or Clinic Admin can mark a follow-up clinically completed/i);

      // Doctor can mark Completed
      expect(() =>
        assertCanTransitionFollowUpStatus({
          followUp: pendingFu,
          nextStatus: 'Completed',
          actorRole: 'Doctor',
        })
      ).not.toThrow();

      // Completed follow-ups are strictly immutable even for Admin
      expect(() =>
        assertCanTransitionFollowUpStatus({
          followUp: completedFu,
          nextStatus: 'Cancelled',
          actorRole: 'Admin',
        })
      ).toThrowError(/immutable/i);

      // Cancelled follow-ups cannot be reopened
      expect(() =>
        assertCanTransitionFollowUpStatus({
          followUp: cancelledFu,
          nextStatus: 'Pending',
          actorRole: 'Admin',
        })
      ).toThrowError(/cannot be reopened/i);
    });
  });

  describe('5. Recall Queue & Neutral Outreach Recording', () => {
    it('prioritizes overdue unbooked follow-ups and excludes completed/scheduled/cancelled records', () => {
      const list: FollowUpRecommendation[] = [
        { ...INITIAL_FOLLOW_UPS[0], id: 'fu-a', recommendedDate: '2026-03-20', status: 'Pending' }, // 7 days overdue
        { ...INITIAL_FOLLOW_UPS[1], id: 'fu-b', recommendedDate: '2026-03-25', status: 'Pending' }, // 2 days overdue
        { ...INITIAL_FOLLOW_UPS[0], id: 'fu-c', recommendedDate: '2026-03-29', status: 'Pending' }, // upcoming
        { ...INITIAL_FOLLOW_UPS[0], id: 'fu-d', recommendedDate: '2026-03-18', status: 'Scheduled', scheduledAppointmentId: 'apt-9' },
        { ...INITIAL_FOLLOW_UPS[0], id: 'fu-e', recommendedDate: '2026-03-19', status: 'Completed' },
      ];
      const recalls: FollowUpRecallAttempt[] = [
        { ...INITIAL_FOLLOW_UP_RECALLS[0], followUpId: 'fu-b' },
      ];

      const queue = buildRecallQueue(list, recalls, '2026-03-27');
      expect(queue.map((e) => e.followUp.id)).toEqual(['fu-a', 'fu-b', 'fu-c']);
      expect(queue[0].daysOverdue).toBe(7);
      expect(queue[0].effectiveStatus).toBe('Overdue');
      expect(queue[1].recallCount).toBe(1);
      expect(queue[2].daysOverdue).toBe(0);
    });

    it('records neutral recall attempts and blocks pejorative non-compliance labels', () => {
      expect(containsProhibitedComplianceLabel('Patient is non-compliant with meds')).toBe(true);
      expect(containsProhibitedComplianceLabel('Defaulter patient')).toBe(true);
      expect(
        containsProhibitedComplianceLabel('Patient requested callback tomorrow afternoon')
      ).toBe(false);

      expect(() =>
        validateAndBuildRecallAttempt({
          actor: receptionistActor,
          followUp: INITIAL_FOLLOW_UPS[0],
          attemptDate: '2026-03-27',
          method: 'Phone',
          outcome: 'No Answer',
          internalNotes: 'Patient is non-compliant and uncooperative',
        })
      ).toThrowError(/must not label patients as medically non-compliant/i);

      expect(() =>
        validateAndBuildRecallAttempt({
          actor: accountantActor,
          followUp: INITIAL_FOLLOW_UPS[0],
          attemptDate: '2026-03-27',
          method: 'Phone',
          outcome: 'No Answer',
        })
      ).toThrowError(/Access denied/i);

      const validAttempt = validateAndBuildRecallAttempt({
        actor: receptionistActor,
        followUp: INITIAL_FOLLOW_UPS[0],
        attemptDate: '2026-03-27',
        method: 'Phone',
        outcome: 'Callback Requested',
        internalNotes: 'Reached family member; asked to call back after 5 PM.',
        idempotencyKey: 'recall_ok_1',
      });
      expect(validAttempt.outcome).toBe('Callback Requested');
      expect(validAttempt.staffRole).toBe('Receptionist');
    });
  });

  describe('6. Privacy-Safe Notifications', () => {
    it('creates sanitized follow_up_reminder notifications and hides them from Accountant & Pharmacist', () => {
      const notif = buildFollowUpReminderNotification({
        followUp: {
          ...INITIAL_FOLLOW_UPS[0],
          doctorName: 'Dr. Rajesh Sharma',
          department: 'General Internal Medicine',
          recommendedDate: '2026-03-21',
        },
        eventKind: 'due_or_overdue',
        createdByUid: adminActor.uid,
      });

      expect(notif.type).toBe('follow_up_reminder');
      expect(notif.category).toBe('appointments');
      expect(notif.message).not.toContain('Telmisartan');
      expect(notif.message).not.toContain('blood pressure');
      expect(canUserViewNotification(notif, 'user-01', 'Doctor')).toBe(true);
      expect(canUserViewNotification(notif, 'user-04', 'Receptionist')).toBe(true);
      expect(canUserViewNotification(notif, 'user-admin', 'Admin')).toBe(true);
      expect(canUserViewNotification(notif, 'user-acc', 'Accountant')).toBe(false);
      expect(canUserViewNotification(notif, 'user-pharm', 'Pharmacist')).toBe(false);
    });
  });

  describe('7. Patient Portal Access Boundary & Isolation', () => {
    it('exposes only doctor-approved follow-ups belonging to the linked verified patient', () => {
      const visiblePat1 = getPatientVisibleFollowUps(
        INITIAL_FOLLOW_UPS,
        'pat-1',
        'SC-2026-1041',
        '2026-03-27'
      );

      // INITIAL_FOLLOW_UPS has 2 records for pat-1: fu-con-1 (approved: true) and fu-con-3-draft (approved: false),
      // plus 1 record for pat-2 (fu-con-2). Only fu-con-1 should be visible to pat-1.
      expect(visiblePat1).toHaveLength(1);
      expect(visiblePat1[0].id).toBe('fu-con-1-2026-03-21');
      expect(visiblePat1[0].status).toBe('Overdue');
      expect(visiblePat1[0].doctorApproved).toBe(true);
      expect((visiblePat1[0] as unknown as Record<string, unknown>).internalNotes).toBeUndefined();

      // Unlinked patient sees nothing
      expect(getPatientVisibleFollowUps(INITIAL_FOLLOW_UPS, undefined, undefined, '2026-03-27')).toEqual([]);
    });
  });

  describe('8. Role-Based Access Controls & Clinical Reason Masking', () => {
    it('restricts clinical reasons and module access strictly by role', () => {
      expect(canRoleAccessFollowUpModule('Admin')).toBe(true);
      expect(canRoleAccessFollowUpModule('Doctor')).toBe(true);
      expect(canRoleAccessFollowUpModule('Receptionist')).toBe(true);
      expect(canRoleAccessFollowUpModule('Accountant')).toBe(false);
      expect(canRoleAccessFollowUpModule('Pharmacist')).toBe(false);

      expect(canRoleCreateOrApproveFollowUp('Doctor')).toBe(true);
      expect(canRoleCreateOrApproveFollowUp('Admin')).toBe(true);
      expect(canRoleCreateOrApproveFollowUp('Receptionist')).toBe(false);

      expect(canRoleViewClinicalFollowUpReason('Doctor')).toBe(true);
      expect(canRoleViewClinicalFollowUpReason('Admin')).toBe(true);
      expect(canRoleViewClinicalFollowUpReason('Receptionist')).toBe(false);

      expect(canRoleRecordRecallAttempt('Receptionist')).toBe(true);
      expect(canRoleScheduleFromFollowUp('Receptionist')).toBe(true);
      expect(canRoleRecordRecallAttempt('Pharmacist')).toBe(false);

      const rawReason = 'Titrate Telmisartan 40mg and inspect HbA1c';
      expect(sanitizeFollowUpReasonForRole(rawReason, 'Doctor')).toBe(rawReason);
      expect(sanitizeFollowUpReasonForRole(rawReason, 'Receptionist')).not.toContain('Telmisartan');
    });
  });

  describe('9. Filtering & Pagination', () => {
    it('filters by status, date, doctor, department, search (respecting clinical reason masking) and paginates', () => {
      const today = '2026-03-27';
      // Search by clinical term 'Telmisartan' works for Doctor but NOT Receptionist
      const doctorSearch = filterFollowUps(
        INITIAL_FOLLOW_UPS,
        { search: 'Telmisartan' },
        today,
        'Doctor'
      );
      expect(doctorSearch).toHaveLength(1);
      expect(doctorSearch[0].id).toBe('fu-con-1-2026-03-21');

      const receptionistSearch = filterFollowUps(
        INITIAL_FOLLOW_UPS,
        { search: 'Telmisartan' },
        today,
        'Receptionist'
      );
      expect(receptionistSearch).toHaveLength(0);

      const overdueOnly = filterFollowUps(
        INITIAL_FOLLOW_UPS,
        { status: 'Overdue' },
        today,
        'Admin'
      );
      expect(overdueOnly.map((f) => f.id)).toEqual([
        'fu-con-1-2026-03-21',
        'fu-con-2-2026-03-26',
      ]);

      const page1 = paginateFollowUps(INITIAL_FOLLOW_UPS, 1, 2);
      const page2 = paginateFollowUps(INITIAL_FOLLOW_UPS, 2, 2);
      expect(page1.items).toHaveLength(2);
      expect(page1.totalPages).toBe(2);
      expect(page2.items).toHaveLength(1);
      expect(page2.currentPage).toBe(2);
    });
  });
});
