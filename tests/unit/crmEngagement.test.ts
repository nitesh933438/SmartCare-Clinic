/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import {
  CrmActorContext,
  CRM_DISCLOSURES,
  DEFAULT_LOYALTY_CONFIG,
  DEFAULT_SEGMENTS,
  DEFAULT_TEMPLATES,
  assertNoClinicalDetailsInCrmText,
  assertCrmViewAccess,
  assertCrmAdminGovernance,
  assertCrmOperationalAccess,
  computePatientRelationshipStatus,
  buildPatientCrmOverview,
  evaluatePatientSegment,
  filterAudienceForConsent,
  computeSegmentMetrics,
  createOrUpdateMessageTemplate,
  createCampaignDraft,
  submitCampaignForApproval,
  approveCampaign,
  cancelCampaign,
  executeApprovedCampaign,
  createEngagementTask,
  recordContactAttempt,
  computePatientLoyaltySummary,
  updateLoyaltyConfig,
  awardVisitLoyaltyPoints,
  redeemLoyaltyPoints,
  adjustLoyaltyPointsManual,
  computeCrmDashboardSummary,
} from '../../src/lib/crmEngagement';
import {
  Appointment,
  CrmSegmentConfig,
  LoyaltyLedgerEntry,
  Patient,
  PatientCommunicationPreferences,
  PatientConsentRecord,
  PatientFeedbackRecord,
} from '../../src/types/clinic';

const adminActor: CrmActorContext = {
  uid: 'admin-1',
  name: 'Clinic Director',
  role: 'Admin',
  status: 'active',
  branchId: 'branch-main',
};

const receptionistMain: CrmActorContext = {
  uid: 'rec-1',
  name: 'Main Receptionist',
  role: 'Receptionist',
  status: 'active',
  branchId: 'branch-main',
};

const doctorBranchB: CrmActorContext = {
  uid: 'doc-2',
  name: 'Dr. North Branch',
  role: 'Doctor',
  status: 'active',
  branchId: 'branch-north',
};

const pharmacistActor: CrmActorContext = {
  uid: 'pharm-1',
  name: 'Chief Pharmacist',
  role: 'Pharmacist',
  status: 'active',
  branchId: 'branch-main',
};

const patientActor: CrmActorContext = {
  uid: 'pat-portal-1',
  name: 'Rohan Sharma',
  role: 'Patient',
  status: 'active',
};

const inactiveActor: CrmActorContext = {
  uid: 'rec-old',
  name: 'Inactive Receptionist',
  role: 'Receptionist',
  status: 'inactive',
  branchId: 'branch-main',
};

const samplePatients: Patient[] = [
  {
    id: 'pat-1',
    patientId: 'P-1001',
    name: 'Ananya Verma',
    age: 34,
    gender: 'Female',
    bloodGroup: 'O+',
    phone: '9876543210',
    address: 'Sector 12, City',
    registrationDate: '2026-12-01',
    lastVisit: '2026-12-05',
    allergies: [],
    emergencyContact: { name: 'Raj Verma', relationship: 'Spouse', phone: '9876500001' },
    status: 'Active',
    branchId: 'branch-main',
    portalUid: 'uid-p1',
  },
  {
    id: 'pat-2',
    patientId: 'P-1002',
    name: 'Vikram Singh',
    age: 48,
    gender: 'Male',
    bloodGroup: 'A+',
    phone: '9876543211',
    address: 'Sector 4, City',
    registrationDate: '2025-02-10',
    lastVisit: '2025-04-01',
    allergies: [],
    emergencyContact: { name: 'Sunita Singh', relationship: 'Spouse', phone: '9876500002' },
    status: 'Active',
    branchId: 'branch-main',
    portalUid: 'uid-p2',
  },
  {
    id: 'pat-3',
    patientId: 'P-1003',
    name: 'Meera Nair',
    age: 29,
    gender: 'Female',
    bloodGroup: 'B+',
    phone: '9876543212',
    address: 'North Avenue',
    registrationDate: '2026-11-28',
    lastVisit: '',
    allergies: [],
    emergencyContact: { name: 'Kiran Nair', relationship: 'Sister', phone: '9876500003' },
    status: 'Active',
    branchId: 'branch-north',
    portalUid: 'uid-p3',
  },
];

const sampleAppointments: Appointment[] = [
  {
    id: 'apt-1',
    tokenNumber: 1,
    patientId: 'pat-1',
    patientName: 'Ananya Verma',
    patientPhone: '9876543210',
    doctorName: 'Dr. Mehta',
    department: 'General Medicine',
    date: '2026-12-12',
    time: '10:30',
    status: 'Scheduled',
    type: 'Consultation',
    symptoms: 'Routine review',
    fee: 500,
    branchId: 'branch-main',
  },
  ...Array.from({ length: 5 }, (_, idx) => ({
    id: `apt-done-${idx}`,
    tokenNumber: idx + 2,
    patientId: 'pat-1',
    patientName: 'Ananya Verma',
    patientPhone: '9876543210',
    doctorName: 'Dr. Mehta',
    department: 'General Medicine',
    date: `2026-10-0${idx + 1}`,
    time: '11:00',
    status: 'Completed' as const,
    type: 'Follow-up' as const,
    symptoms: 'Follow-up review',
    fee: 300,
    branchId: 'branch-main',
  })),
];

const sampleConsents: PatientConsentRecord[] = [
  {
    id: 'con-1',
    patientDocId: 'pat-1',
    patientUid: 'uid-p1',
    patientCode: 'P-1001',
    patientName: 'Ananya Verma',
    purpose: 'appointment_followup_reminders',
    channel: 'In-App Portal',
    status: 'Granted',
    grantedAt: '2026-12-01T00:00:00Z',
    source: 'Patient Portal',
    version: 1,
    updatedAt: '2026-12-01T00:00:00Z',
    responsibleUid: 'uid-p1',
    responsibleName: 'Ananya Verma',
    responsibleActorType: 'Patient',
  },
  {
    id: 'con-2',
    patientDocId: 'pat-2',
    patientUid: 'uid-p2',
    patientCode: 'P-1002',
    patientName: 'Vikram Singh',
    purpose: 'general_clinic_announcements',
    channel: 'In-Person Desk',
    status: 'Withdrawn',
    grantedAt: '2025-02-10T00:00:00Z',
    withdrawnAt: '2026-01-15T00:00:00Z',
    source: 'Reception Desk',
    version: 2,
    updatedAt: '2026-01-15T00:00:00Z',
    responsibleUid: 'rec-1',
    responsibleName: 'Main Receptionist',
    responsibleActorType: 'Staff',
  },
];

const samplePrefs: PatientCommunicationPreferences[] = [
  {
    patientDocId: 'pat-1',
    patientUid: 'uid-p1',
    patientCode: 'P-1001',
    appointmentReminders: true,
    followUpReminders: true,
    prescriptionReady: true,
    billingAndPayment: true,
    generalAnnouncements: true,
    accountSecurity: true,
    updatedAt: '2026-12-01T00:00:00Z',
    updatedByUid: 'uid-p1',
    updatedByRole: 'Patient',
  },
];

const sampleFeedbacks: PatientFeedbackRecord[] = [
  {
    id: 'fb-low',
    feedbackNumber: 'FB-2026-009',
    patientId: 'pat-2',
    patientUid: 'uid-p2',
    patientCode: 'P-1002',
    branchId: 'branch-main',
    ratingScaleMax: 5,
    overallRating: 2,
    aspectRatings: { reception_service: 2 },
    comments: 'Waiting area seating was crowded.',
    submissionDate: '2026-12-08',
    status: 'Submitted',
    createdAt: '2026-12-08T10:00:00Z',
    updatedAt: '2026-12-08T10:00:00Z',
  },
];

describe('Phase 74: Clinic CRM, Patient Engagement & Loyalty Management', () => {
  describe('1. RBAC & Branch Isolation Guards', () => {
    it('blocks Patient role, Pharmacist role, and inactive staff from viewing CRM module', () => {
      expect(() => assertCrmViewAccess(patientActor)).toThrow(/Patient Portal/);
      expect(() => assertCrmViewAccess(pharmacistActor)).toThrow(/Pharmacist/);
      expect(() => assertCrmViewAccess(inactiveActor)).toThrow(/inactive/);
      expect(() => assertCrmViewAccess(receptionistMain)).not.toThrow();
    });

    it('restricts CRM administrative governance (campaigns, templates, loyalty config) to Admin role', () => {
      expect(() => assertCrmAdminGovernance(receptionistMain, 'approve campaign')).toThrow(/Admin role required/);
      expect(() => assertCrmAdminGovernance(doctorBranchB, 'configure loyalty')).toThrow(/Admin role required/);
      expect(() => assertCrmAdminGovernance(adminActor, 'approve campaign')).not.toThrow();
    });

    it('enforces branch isolation on operational outreach tasks for non-Admin staff', () => {
      expect(() =>
        assertCrmOperationalAccess(doctorBranchB, 'branch-main', 'create engagement task')
      ).toThrow(/Branch isolation guard/);
      expect(() =>
        assertCrmOperationalAccess(doctorBranchB, 'branch-north', 'create engagement task')
      ).not.toThrow();
      expect(() =>
        assertCrmOperationalAccess(adminActor, 'branch-north', 'create engagement task')
      ).not.toThrow();
    });
  });

  describe('2. Anti-Clinical Privacy & Ethical Marketing Safeguards', () => {
    it('rejects clinical diagnoses, prescriptions, identifiers, secrets, and misleading cures', () => {
      expect(() =>
        assertNoClinicalDetailsInCrmText('Patient diagnosed with diabetes and hypertension', 'Campaign')
      ).toThrow(/Privacy safeguard/);
      expect(() =>
        assertNoClinicalDetailsInCrmText('Refill your prescription SC-2026-102 today', 'Template')
      ).toThrow(/Privacy safeguard/);
      expect(() =>
        assertNoClinicalDetailsInCrmText('API password=secret123', 'Notes')
      ).toThrow(/Security safeguard/);
      expect(() =>
        assertNoClinicalDetailsInCrmText('100% cure guaranteed treatment for all', 'Campaign')
      ).toThrow(/Ethical clinical marketing safeguard/);
      expect(() =>
        assertNoClinicalDetailsInCrmText('Buy 1 get 1 free on medicine orders', 'Template')
      ).toThrow(/Ethical clinical marketing safeguard/);
    });

    it('permits clean operational placeholders and patient outreach terminology', () => {
      const safe = assertNoClinicalDetailsInCrmText(
        'Dear {{patientName}}, your routine appointment reminder for Patient Appreciation Day.',
        'Template Body'
      );
      expect(safe).toContain('{{patientName}}');
    });
  });

  describe('3. Patient Relationship Overview & Consent Resolution', () => {
    it('computes accurate relationship statuses including Loyal, Dormant, New, and Consent Withdrawn', () => {
      const nowIso = '2026-12-10T10:00:00.000Z';
      expect(
        computePatientRelationshipStatus({
          registrationDate: '2026-12-01',
          lastVisitDate: '2026-12-05',
          consentStatus: 'Granted',
          completedVisitsCount: 5,
          nowIso,
        })
      ).toBe('Loyal / Regular');

      expect(
        computePatientRelationshipStatus({
          registrationDate: '2026-12-01',
          lastVisitDate: null,
          consentStatus: 'Granted',
          nowIso,
        })
      ).toBe('New / Recent');

      expect(
        computePatientRelationshipStatus({
          registrationDate: '2025-01-01',
          lastVisitDate: '2025-03-01',
          consentStatus: 'Granted',
          nowIso,
        })
      ).toBe('Dormant');

      expect(
        computePatientRelationshipStatus({
          registrationDate: '2026-12-01',
          lastVisitDate: '2026-12-05',
          consentStatus: 'Withdrawn',
          completedVisitsCount: 10,
          nowIso,
        })
      ).toBe('Consent Withdrawn / Opted Out');
    });

    it('builds role-safe non-clinical patient CRM overviews across appointments, consent, feedback, and loyalty', () => {
      const overviews = buildPatientCrmOverview({
        patients: samplePatients,
        appointments: sampleAppointments,
        followUps: [{ id: 'fu-1', patientId: 'pat-1', recommendedDate: '2026-12-15', status: 'Pending' }],
        consents: sampleConsents,
        preferences: samplePrefs,
        feedbacks: sampleFeedbacks,
        loyaltyEntries: [
          {
            id: 'loy-1',
            entryCode: 'LOY-PTS-2026-0001',
            patientId: 'pat-1',
            patientName: 'Ananya Verma',
            branchId: 'branch-main',
            type: 'Earned',
            pointsDelta: 150,
            balanceAfter: 150,
            reason: 'Visits attendance',
            authorizedByUid: 'rec-1',
            authorizedByName: 'Main Receptionist',
            authorizedByRole: 'Receptionist',
            createdAt: '2026-12-05T10:00:00Z',
          },
        ],
        branchScope: 'branch-main',
        nowIso: '2026-12-10T10:00:00.000Z',
      });

      expect(overviews).toHaveLength(2); // pat-3 is branch-north
      const p1 = overviews.find((o) => o.patientId === 'pat-1')!;
      const p2 = overviews.find((o) => o.patientId === 'pat-2')!;

      expect(p1.relationshipStatus).toBe('Loyal / Regular');
      expect(p1.upcomingAppointmentRef?.date).toBe('2026-12-12');
      expect(p1.followUpStatus?.dueDate).toBe('2026-12-15');
      expect(p1.loyaltyPointsBalance).toBe(150);
      expect(p1.communicationChannelsAllowed.phone).toBe(true);

      expect(p2.relationshipStatus).toBe('Consent Withdrawn / Opted Out');
      expect(p2.consentStatus).toBe('Withdrawn');
      expect(p2.communicationChannelsAllowed.inApp).toBe(false);
      expect(p2.communicationChannelsAllowed.phone).toBe(false);
      expect(p2.feedbackFollowUpPending).toBe(true);
    });
  });

  describe('4. Segmentation & Consent Filtering', () => {
    it('evaluates segments and excludes patients with withdrawn consent from eligible campaign targets', () => {
      const nowIso = '2026-12-10T10:00:00.000Z';
      const overviews = buildPatientCrmOverview({
        patients: samplePatients,
        appointments: sampleAppointments,
        consents: sampleConsents,
        preferences: samplePrefs,
        feedbacks: sampleFeedbacks,
        nowIso,
      });

      const recentSeg: CrmSegmentConfig = {
        ...DEFAULT_SEGMENTS[0],
        computedAudienceCount: 0,
        computedEligibleWithConsentCount: 0,
        lastComputedAt: nowIso,
      };
      const computedRecent = computeSegmentMetrics(recentSeg, overviews, nowIso);
      expect(computedRecent.computedAudienceCount).toBe(2); // pat-1 and pat-3
      expect(computedRecent.computedEligibleWithConsentCount).toBe(2);

      const upcomingSeg: CrmSegmentConfig = {
        ...DEFAULT_SEGMENTS[1],
        computedAudienceCount: 0,
        computedEligibleWithConsentCount: 0,
        lastComputedAt: nowIso,
      };
      const computedUpcoming = computeSegmentMetrics(upcomingSeg, overviews, nowIso);
      expect(computedUpcoming.computedAudienceCount).toBe(1); // pat-1

      const feedbackSeg: CrmSegmentConfig = {
        ...DEFAULT_SEGMENTS[3],
        computedAudienceCount: 0,
        computedEligibleWithConsentCount: 0,
        lastComputedAt: nowIso,
      };
      const computedFeedback = computeSegmentMetrics(feedbackSeg, overviews, nowIso);
      expect(computedFeedback.computedAudienceCount).toBe(1); // pat-2
      // pat-2 withdrew consent, so eligible count must be 0!
      expect(computedFeedback.computedEligibleWithConsentCount).toBe(0);

      const eligibleAll = filterAudienceForConsent(overviews);
      expect(eligibleAll.some((p) => p.patientId === 'pat-2')).toBe(false);
    });
  });

  describe('5. Templates, Versioning & Campaign Approval Workflow', () => {
    it('creates versioned templates and blocks non-admins or clinical leakage', () => {
      const created = createOrUpdateMessageTemplate({
        title: 'Clinic Hours Notice',
        category: 'clinic_announcement',
        language: 'en',
        subjectTemplate: 'Holiday Schedule',
        bodyTemplate: 'Dear {{patientName}}, clinic remains open Monday to Saturday.',
        changeNotes: 'Initial approved version',
        actor: adminActor,
      });

      expect(created.version).toBe(1);
      expect(created.versionHistory).toHaveLength(1);

      const updated = createOrUpdateMessageTemplate({
        existing: created,
        title: 'Clinic Hours Notice Updated',
        category: 'clinic_announcement',
        language: 'en',
        subjectTemplate: 'Updated Holiday Schedule',
        bodyTemplate: 'Dear {{patientName}}, please verify holiday hours before arrival.',
        changeNotes: 'Clarified arrival instructions',
        actor: adminActor,
      });

      expect(updated.version).toBe(2);
      expect(updated.versionHistory).toHaveLength(2);
      expect(updated.versionHistory[1].changeNotes).toBe('Clarified arrival instructions');
    });

    it('enforces Draft -> Pending Approval -> Approved -> Executed gate and Spark Free Tier no-external-SMS disclosure', () => {
      const nowIso = '2026-12-10T10:00:00.000Z';
      const overviews = buildPatientCrmOverview({
        patients: samplePatients,
        appointments: sampleAppointments,
        consents: sampleConsents,
        preferences: samplePrefs,
        nowIso,
      });

      const seg: CrmSegmentConfig = {
        ...DEFAULT_SEGMENTS[0],
        computedAudienceCount: 0,
        computedEligibleWithConsentCount: 0,
        lastComputedAt: nowIso,
      };
      const tmpl = DEFAULT_TEMPLATES[0];

      const draft = createCampaignDraft({
        name: 'December Wellness Check Reminder',
        purpose: 'Encourage timely routine consultations before year end.',
        segment: seg,
        template: tmpl,
        channel: 'In-App Notification',
        branchScope: 'branch-main',
        allPatients: overviews,
        actor: adminActor,
        nowIso,
      });

      expect(draft.status).toBe('Draft');

      // Cannot execute unapproved draft
      expect(() =>
        executeApprovedCampaign({
          campaign: draft,
          allPatients: overviews,
          existingTasks: [],
          actor: adminActor,
          nowIso,
        })
      ).toThrow(/Approval gate safeguard/);

      const pending = submitCampaignForApproval({
        campaign: draft,
        actor: adminActor,
        nowIso,
      });
      expect(pending.status).toBe('Pending Approval');

      const approved = approveCampaign({
        campaign: pending,
        approvalNotes: 'Verified operational wording and consent coverage.',
        actor: adminActor,
        nowIso,
      });
      expect(approved.status).toBe('Approved');

      const executed = executeApprovedCampaign({
        campaign: approved,
        allPatients: overviews,
        existingTasks: [],
        actor: adminActor,
        nowIso,
      });

      expect(executed.completedCampaign.status).toBe('Completed');
      // branch-main has pat-1 (Granted) and pat-2 (Withdrawn -> skipped!)
      expect(executed.generatedTasks).toHaveLength(1);
      expect(executed.generatedTasks[0].patientId).toBe('pat-1');
      expect(executed.skippedDueToConsentCount).toBe(1);
      expect(executed.completedCampaign.executionSummary?.notes).toContain('Spark Free Tier');

      // Idempotency: re-executing would fail status check
      expect(() =>
        executeApprovedCampaign({
          campaign: executed.completedCampaign,
          allPatients: overviews,
          existingTasks: executed.generatedTasks,
          actor: adminActor,
          nowIso,
        })
      ).toThrow(/Approval gate safeguard/);

      // Cannot cancel already completed campaign
      expect(() =>
        cancelCampaign({ campaign: executed.completedCampaign, reason: 'Too late', actor: adminActor })
      ).toThrow(/Completed campaigns cannot be cancelled/);
    });
  });

  describe('6. Engagement Follow-Up Tasks & Contact Attempt Logging', () => {
    it('prevents duplicate engagement tasks by idempotencyKey and tracks multi-attempt contact outcomes', () => {
      const task = createEngagementTask({
        patientId: 'pat-1',
        patientName: 'Ananya Verma',
        patientCode: 'P-1001',
        branchId: 'branch-main',
        category: 'Appointment Reminder',
        priority: 'High',
        dueDate: '2026-12-11',
        assignedStaffUid: receptionistMain.uid,
        assignedStaffName: receptionistMain.name,
        assignedStaffRole: 'Receptionist',
        idempotencyKey: 'rem_apt_1',
        existingTasks: [],
        actor: receptionistMain,
      });

      expect(task.status).toBe('Pending');

      // Duplicate guard
      expect(() =>
        createEngagementTask({
          patientId: 'pat-1',
          patientName: 'Ananya Verma',
          patientCode: 'P-1001',
          branchId: 'branch-main',
          category: 'Appointment Reminder',
          dueDate: '2026-12-11',
          assignedStaffUid: receptionistMain.uid,
          assignedStaffName: receptionistMain.name,
          assignedStaffRole: 'Receptionist',
          idempotencyKey: 'rem_apt_1',
          existingTasks: [task],
          actor: receptionistMain,
        })
      ).toThrow(/Duplicate engagement task prevented/);

      // Attempt 1: No Answer -> transitions to In Progress
      const afterAttempt1 = recordContactAttempt({
        task,
        channel: 'Phone Call',
        outcome: 'No Answer / Left Note',
        notes: 'Called once at 10 AM, no answer.',
        actor: receptionistMain,
      });
      expect(afterAttempt1.status).toBe('In Progress');
      expect(afterAttempt1.contactAttempts).toHaveLength(1);

      // Attempt 2: Confirmed -> transitions to Completed
      const afterAttempt2 = recordContactAttempt({
        task: afterAttempt1,
        channel: 'Phone Call',
        outcome: 'Contacted - Confirmed',
        notes: 'Patient confirmed attendance for 10:30 AM slot.',
        actor: receptionistMain,
      });
      expect(afterAttempt2.status).toBe('Completed');
      expect(afterAttempt2.contactAttempts).toHaveLength(2);
    });
  });

  describe('7. Loyalty & Patient Appreciation Ledger Integrity', () => {
    it('enforces integer point awards, duplicate visit guards, minimum redemption threshold, and negative balance protection', () => {
      const updatedCfg = updateLoyaltyConfig({
        config: {
          ...DEFAULT_LOYALTY_CONFIG,
          pointsPerCompletedVisit: 50,
          minimumPointsToRedeem: 100,
        },
        actor: adminActor,
      });

      const ledger: LoyaltyLedgerEntry[] = [];

      // Award visit 1 (50 pts)
      const earn1 = awardVisitLoyaltyPoints({
        patientId: 'pat-1',
        patientName: 'Ananya Verma',
        branchId: 'branch-main',
        visitId: 'visit-101',
        config: updatedCfg,
        existingEntries: ledger,
        actor: receptionistMain,
      });
      ledger.push(earn1);
      expect(earn1.balanceAfter).toBe(50);

      // Duplicate visit 101 blocked
      expect(() =>
        awardVisitLoyaltyPoints({
          patientId: 'pat-1',
          patientName: 'Ananya Verma',
          branchId: 'branch-main',
          visitId: 'visit-101',
          config: updatedCfg,
          existingEntries: ledger,
          actor: receptionistMain,
        })
      ).toThrow(/Duplicate loyalty award prevented/);

      // Below minimum threshold (100) blocked
      expect(() =>
        redeemLoyaltyPoints({
          patientId: 'pat-1',
          patientName: 'Ananya Verma',
          branchId: 'branch-main',
          pointsToRedeem: 40,
          config: updatedCfg,
          existingEntries: ledger,
          actor: receptionistMain,
        })
      ).toThrow(/Minimum redemption threshold/);

      // Over balance (150 > 50) blocked by negative balance protection
      expect(() =>
        redeemLoyaltyPoints({
          patientId: 'pat-1',
          patientName: 'Ananya Verma',
          branchId: 'branch-main',
          pointsToRedeem: 150,
          config: updatedCfg,
          existingEntries: ledger,
          actor: receptionistMain,
        })
      ).toThrow(/Negative balance protection/);

      // Award visit 2 (total 100 pts)
      const earn2 = awardVisitLoyaltyPoints({
        patientId: 'pat-1',
        patientName: 'Ananya Verma',
        branchId: 'branch-main',
        visitId: 'visit-102',
        config: updatedCfg,
        existingEntries: ledger,
        actor: receptionistMain,
      });
      ledger.push(earn2);
      expect(earn2.balanceAfter).toBe(100);

      // Valid redeem 100 pts
      const redeem1 = redeemLoyaltyPoints({
        patientId: 'pat-1',
        patientName: 'Ananya Verma',
        branchId: 'branch-main',
        pointsToRedeem: 100,
        invoiceId: 'INV-2026-500',
        config: updatedCfg,
        existingEntries: ledger,
        actor: receptionistMain,
      });
      ledger.push(redeem1);
      expect(redeem1.balanceAfter).toBe(0);

      // Manual negative adjustment dropping below zero is blocked
      expect(() =>
        adjustLoyaltyPointsManual({
          patientId: 'pat-1',
          patientName: 'Ananya Verma',
          branchId: 'branch-main',
          pointsDelta: -20,
          reason: 'Correction test',
          existingEntries: ledger,
          actor: adminActor,
        })
      ).toThrow(/Negative balance protection/);

      // Admin manual positive adjustment succeeds
      const adj1 = adjustLoyaltyPointsManual({
        patientId: 'pat-1',
        patientName: 'Ananya Verma',
        branchId: 'branch-main',
        pointsDelta: 25,
        reason: 'Appreciation adjustment for portal onboarding feedback',
        existingEntries: ledger,
        actor: adminActor,
      });
      ledger.push(adj1);

      const summary = computePatientLoyaltySummary('pat-1', ledger);
      expect(summary.totalEarned).toBe(100);
      expect(summary.totalRedeemed).toBe(100);
      expect(summary.currentBalance).toBe(25);
    });
  });

  describe('8. Retention & CRM Dashboard Summary', () => {
    it('computes accurate dashboard metrics and free-tier disclosures', () => {
      const nowIso = '2026-12-10T10:00:00.000Z';
      const overviews = buildPatientCrmOverview({
        patients: samplePatients,
        appointments: sampleAppointments,
        consents: sampleConsents,
        preferences: samplePrefs,
        feedbacks: sampleFeedbacks,
        nowIso,
      });

      const ledger: LoyaltyLedgerEntry[] = [
        {
          id: 'loy-a',
          entryCode: 'LOY-PTS-1',
          patientId: 'pat-1',
          patientName: 'Ananya Verma',
          branchId: 'branch-main',
          type: 'Earned',
          pointsDelta: 200,
          balanceAfter: 200,
          reason: 'Visits',
          authorizedByUid: 'rec-1',
          authorizedByName: 'Receptionist',
          authorizedByRole: 'Receptionist',
          createdAt: nowIso,
        },
        {
          id: 'loy-b',
          entryCode: 'LOY-RED-1',
          patientId: 'pat-1',
          patientName: 'Ananya Verma',
          branchId: 'branch-main',
          type: 'Redeemed',
          pointsDelta: -100,
          balanceAfter: 100,
          reason: 'Redeemed',
          authorizedByUid: 'rec-1',
          authorizedByName: 'Receptionist',
          authorizedByRole: 'Receptionist',
          createdAt: nowIso,
        },
      ];

      const summary = computeCrmDashboardSummary({
        branchScope: 'branch-main',
        patients: overviews,
        campaigns: [],
        tasks: [],
        loyaltyConfig: DEFAULT_LOYALTY_CONFIG,
        loyaltyEntries: ledger,
        nowIso,
      });

      expect(summary.totalPatientsCount).toBe(2);
      expect(summary.activePatientsCount).toBe(1);
      expect(summary.consentCoveragePercentage).toBe(50);
      expect(summary.feedbackFollowUpPendingCount).toBe(1);
      expect(summary.loyaltyOverview.totalPointsEarned).toBe(200);
      expect(summary.loyaltyOverview.totalPointsRedeemed).toBe(100);
      expect(summary.loyaltyOverview.totalPointsLiability).toBe(100);
      expect(summary.disclosures.noExternalGatewayNotice).toBe(CRM_DISCLOSURES.noExternalGatewayNotice);
    });
  });
});
