/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import {
  EngagementActorContext,
  MIN_ANALYTICS_GROUP_SIZE,
  DEFAULT_SURVEY_TEMPLATES,
  DEFAULT_GOVERNED_LOYALTY_RULES,
  DEFAULT_OUTREACH_PROGRAMMES,
  assertNoUnnecessaryPhiInSurveyText,
  assertNonClinicalNonCashLoyaltyText,
  createOrUpdateSurveyTemplate,
  transitionSurveyTemplateStatus,
  getAvailableSurveysForPatient,
  submitPatientSurveyResponse,
  redactSurveyResponseForStaff,
  filterSurveyResponsesForActor,
  filterSurveyResponsesForPatientPortal,
  createFeedbackFollowUp,
  updateFeedbackFollowUpWorkflow,
  acknowledgeFeedbackFollowUpByPatient,
  filterFeedbackFollowUpsForActor,
  normalizeGovernedLoyaltyConfig,
  updateGovernedLoyaltyPolicy,
  awardGovernedLoyaltyPoints,
  adjustGovernedLoyaltyPoints,
  filterLoyaltyLedgerForPatientPortal,
  evaluateOutreachConsentEligibility,
  createOrUpdateOutreachProgramme,
  transitionOutreachProgrammeStatus,
  registerPatientForOutreachProgramme,
  updateOutreachRegistrationStatus,
  submitOutreachPostEventFeedback,
  filterOutreachProgrammesForActor,
  filterOutreachRegistrationsForPatientPortal,
  computeSatisfactionOutreachAnalytics,
  exportSatisfactionOutreachZeroPiiCsv,
} from '../../src/lib/patientSatisfactionOutreach';
import {
  DEFAULT_LOYALTY_CONFIG,
} from '../../src/lib/crmEngagement';
import {
  evaluatePatientCommunicationEligibility,
  normalizePatientCommunicationPreferences,
} from '../../src/lib/communicationConsent';
import { en } from '../../src/locales/en';
import { hi } from '../../src/locales/hi';
import {
  LoyaltyLedgerEntry,
  OutreachRegistrationRecord,
  PatientCommunicationPreferences,
  PatientConsentRecord,
  SurveyResponseRecord,
} from '../../src/types/clinic';

const ADMIN_ACTOR: EngagementActorContext = {
  uid: 'uid-admin-93',
  name: 'Dr. Kavita Admin',
  role: 'Admin',
  branchId: 'branch-main',
  branchIds: ['branch-main', 'branch-west'],
  status: 'active',
};

const RECEPTIONIST_MAIN: EngagementActorContext = {
  uid: 'uid-recep-93',
  name: 'Riya Frontdesk',
  role: 'Receptionist',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  status: 'active',
};

const DOCTOR_MAIN: EngagementActorContext = {
  uid: 'uid-doc-93',
  name: 'Dr. Arjun Mehta',
  role: 'Doctor',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  status: 'active',
};

const ACCOUNTANT_MAIN: EngagementActorContext = {
  uid: 'uid-acct-93',
  name: 'Nikhil Accounts',
  role: 'Accountant',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  status: 'active',
};

const PHARMACIST_DEFAULT: EngagementActorContext = {
  uid: 'uid-pharma-93',
  name: 'Vikram Pharmacist',
  role: 'Pharmacist',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  status: 'active',
  crmAuthorized: false,
};

const PHARMACIST_CRM_AUTH: EngagementActorContext = {
  ...PHARMACIST_DEFAULT,
  uid: 'uid-pharma-crm-93',
  crmAuthorized: true,
};

const RECEPTIONIST_WEST: EngagementActorContext = {
  uid: 'uid-recep-west-93',
  name: 'Meena Westdesk',
  role: 'Receptionist',
  branchId: 'branch-west',
  branchIds: ['branch-west'],
  status: 'active',
};

const PATIENT_1: EngagementActorContext = {
  uid: 'uid-patient-93-1',
  name: 'Aarav Fictional',
  role: 'Patient',
  branchId: 'branch-main',
  status: 'active',
};

const PATIENT_2: EngagementActorContext = {
  uid: 'uid-patient-93-2',
  name: 'Diya Fictional',
  role: 'Patient',
  branchId: 'branch-main',
  status: 'active',
};

const NOW_ISO = '2026-12-12T10:00:00.000Z';

describe('Phase 93: Patient Satisfaction, Governed Loyalty & Community Outreach', () => {
  describe('1. Survey Template Management, Versioning & PHI Guard', () => {
    it('creates a bilingual EN/HI versioned survey template and increments version on edit', () => {
      const created = createOrUpdateSurveyTemplate({
        category: 'consultation_experience',
        titleEn: 'Outpatient Consultation Check-In',
        titleHi: 'ओपीडी परामर्श अनुभव सर्वेक्षण',
        descriptionEn: 'Optional feedback about your recent clinic visit.',
        descriptionHi: 'आपकी हाल की क्लिनिक भेंट के बारे में वैकल्पिक प्रतिक्रिया।',
        consentExplanationEn: 'Participation is voluntary and never affects clinical care.',
        consentExplanationHi: 'भाग लेना स्वैच्छिक है और उपचार को प्रभावित नहीं करता।',
        branchScope: 'branch-main',
        department: 'General Medicine',
        allowAnonymous: true,
        requireExplicitConsent: true,
        publishDate: '2026-12-01',
        expiryDate: '2026-12-31',
        status: 'Draft',
        questions: [
          {
            id: 'q1',
            promptEn: 'How clear were the clinic reception directions?',
            promptHi: 'क्लिनिक रिसेप्शन निर्देश कितने स्पष्ट थे?',
            type: 'rating_1_5',
            required: true,
          },
        ],
        changeNotes: 'Initial v1 draft for OPD check-in',
        existingCount: 2,
        actor: RECEPTIONIST_MAIN,
        nowIso: NOW_ISO,
      });

      expect(created.error).toBeUndefined();
      expect(created.record?.templateCode).toMatch(/^SRV-\d{4}-0003$/);
      expect(created.record?.version).toBe(1);
      expect(created.record?.versionHistory).toHaveLength(1);
      expect(created.audit?.action).toBe('Survey Template Created');

      const revised = createOrUpdateSurveyTemplate({
        existing: created.record,
        category: 'consultation_experience',
        titleEn: 'Outpatient Consultation Check-In (Updated)',
        titleHi: 'ओपीडी परामर्श अनुभव सर्वेक्षण (अपडेटेड)',
        descriptionEn: 'Updated voluntary survey copy.',
        descriptionHi: 'अपडेटेड स्वैच्छिक सर्वेक्षण विवरण।',
        consentExplanationEn: 'Participation is voluntary and never affects clinical care.',
        consentExplanationHi: 'भाग लेना स्वैच्छिक है और उपचार को प्रभावित नहीं करता।',
        branchScope: 'branch-main',
        allowAnonymous: true,
        requireExplicitConsent: true,
        publishDate: '2026-12-01',
        expiryDate: '2026-12-31',
        status: 'Published',
        questions: created.record!.questions,
        changeNotes: 'Published bilingual v2 template',
        existingCount: 3,
        actor: ADMIN_ACTOR,
        nowIso: '2026-12-12T10:15:00.000Z',
      });

      expect(revised.error).toBeUndefined();
      expect(revised.record?.version).toBe(2);
      expect(revised.record?.versionHistory).toHaveLength(2);
      expect(revised.record?.status).toBe('Published');
    });

    it('blocks Accountant, cross-branch edits, invalid date windows, and unnecessary PHI', () => {
      const acctRes = createOrUpdateSurveyTemplate({
        category: 'overall_clinic',
        titleEn: 'Clinic Experience',
        titleHi: 'क्लिनिक अनुभव',
        descriptionEn: 'General experience.',
        descriptionHi: 'सामान्य अनुभव।',
        consentExplanationEn: 'Voluntary survey.',
        consentExplanationHi: 'स्वैच्छिक सर्वेक्षण।',
        branchScope: 'branch-main',
        allowAnonymous: true,
        requireExplicitConsent: true,
        publishDate: '2026-12-01',
        expiryDate: '2026-12-31',
        questions: [{ id: 'q1', promptEn: 'Overall cleanliness?', promptHi: 'स्वच्छता कैसी थी?', type: 'rating_1_5', required: true }],
        changeNotes: 'Accountant attempt',
        existingCount: 0,
        actor: ACCOUNTANT_MAIN,
      });
      expect(acctRes.error).toContain('Unauthorized');

      const crossBranchRes = createOrUpdateSurveyTemplate({
        category: 'overall_clinic',
        titleEn: 'Clinic Experience',
        titleHi: 'क्लिनिक अनुभव',
        descriptionEn: 'General experience.',
        descriptionHi: 'सामान्य अनुभव।',
        consentExplanationEn: 'Voluntary survey.',
        consentExplanationHi: 'स्वैच्छिक सर्वेक्षण।',
        branchScope: 'branch-main',
        allowAnonymous: true,
        requireExplicitConsent: true,
        publishDate: '2026-12-01',
        expiryDate: '2026-12-31',
        questions: [{ id: 'q1', promptEn: 'Overall cleanliness?', promptHi: 'स्वच्छता कैसी थी?', type: 'rating_1_5', required: true }],
        changeNotes: 'Cross branch attempt',
        existingCount: 0,
        actor: RECEPTIONIST_WEST,
      });
      expect(crossBranchRes.error).toContain('Branch isolation');

      const badDates = createOrUpdateSurveyTemplate({
        category: 'overall_clinic',
        titleEn: 'Clinic Experience',
        titleHi: 'क्लिनिक अनुभव',
        descriptionEn: 'General experience.',
        descriptionHi: 'सामान्य अनुभव।',
        consentExplanationEn: 'Voluntary survey.',
        consentExplanationHi: 'स्वैच्छिक सर्वेक्षण।',
        branchScope: 'branch-main',
        allowAnonymous: true,
        requireExplicitConsent: true,
        publishDate: '2026-12-20',
        expiryDate: '2026-12-10',
        questions: [{ id: 'q1', promptEn: 'Overall cleanliness?', promptHi: 'स्वच्छता कैसी थी?', type: 'rating_1_5', required: true }],
        changeNotes: 'Bad date range',
        existingCount: 0,
        actor: ADMIN_ACTOR,
      });
      expect(badDates.error).toContain('expiry date');

      expect(() =>
        assertNoUnnecessaryPhiInSurveyText('Call 9876543210 or email patient@example.com', 'Comment')
      ).toThrow(/Data minimization safeguard/i);
      expect(() =>
        assertNoUnnecessaryPhiInSurveyText('Aadhaar 1234 5678 9012', 'Comment')
      ).toThrow(/Data minimization safeguard/i);
    });

    it('filters active published surveys by patient branch and expiry date', () => {
      const archived = transitionSurveyTemplateStatus({
        template: DEFAULT_SURVEY_TEMPLATES[0],
        nextStatus: 'Archived',
        actor: ADMIN_ACTOR,
        nowIso: NOW_ISO,
      });
      expect(archived.updated?.status).toBe('Archived');

      const available = getAvailableSurveysForPatient(
        [archived.updated!, DEFAULT_SURVEY_TEMPLATES[1]],
        'branch-main',
        '2026-12-12'
      );
      expect(available.map((t) => t.id)).toEqual([DEFAULT_SURVEY_TEMPLATES[1].id]);
    });
  });

  describe('2. Survey Response Submission, Duplicate Prevention, Anonymity & RBAC', () => {
    const publishedTemplate = {
      ...DEFAULT_SURVEY_TEMPLATES[0],
      publishDate: '2026-01-01',
      expiryDate: '2026-12-31',
      status: 'Published' as const,
    };

    const pharmacyTemplate = {
      ...DEFAULT_SURVEY_TEMPLATES.find((t) => t.category === 'pharmacy_service')!,
      publishDate: '2026-01-01',
      expiryDate: '2026-12-31',
      status: 'Published' as const,
    };

    it('enforces patient ownership, explicit consent, immutability, and blocks duplicate submissions', () => {
      const missingConsent = submitPatientSurveyResponse({
        template: publishedTemplate,
        patientId: 'pat-93-1',
        patientUid: PATIENT_1.uid,
        branchId: 'branch-main',
        anonymous: false,
        consentConfirmed: false,
        languageUsed: 'en',
        overallRating: 5,
        answers: publishedTemplate.questions
          .filter((q) => q.required)
          .map((q) =>
            q.type === 'rating_1_5'
              ? { questionId: q.id, ratingValue: 5 }
              : q.type === 'yes_no'
              ? { questionId: q.id, booleanValue: true }
              : { questionId: q.id, textValue: 'Good service' }
          ),
        existingResponses: [],
        actor: PATIENT_1,
        nowIso: NOW_ISO,
      });
      expect(missingConsent.error).toContain('Explicit participation consent');

      const spoofedOwner = submitPatientSurveyResponse({
        template: publishedTemplate,
        patientId: 'pat-93-1',
        patientUid: PATIENT_1.uid,
        branchId: 'branch-main',
        anonymous: false,
        consentConfirmed: true,
        languageUsed: 'en',
        overallRating: 5,
        answers: [],
        existingResponses: [],
        actor: PATIENT_2,
        nowIso: NOW_ISO,
      });
      expect(spoofedOwner.error).toContain('Ownership violation');

      const first = submitPatientSurveyResponse({
        template: publishedTemplate,
        patientId: 'pat-93-1',
        patientUid: PATIENT_1.uid,
        patientCode: 'PAT-9301',
        branchId: 'branch-main',
        anonymous: true,
        consentConfirmed: true,
        languageUsed: 'hi',
        overallRating: 4,
        answers: publishedTemplate.questions
          .filter((q) => q.required)
          .map((q) =>
            q.type === 'rating_1_5'
              ? { questionId: q.id, ratingValue: 4 }
              : q.type === 'yes_no'
              ? { questionId: q.id, booleanValue: true }
              : { questionId: q.id, textValue: 'अच्छी सेवा' }
          ),
        optionalComment: 'Polite clinic desk and clean waiting hall.',
        linkedAppointmentId: 'apt-93-1',
        existingResponses: [],
        actor: PATIENT_1,
        nowIso: NOW_ISO,
      });
      expect(first.error).toBeUndefined();
      expect(first.record?.immutableLocked).toBe(true);
      expect(first.record?.anonymous).toBe(true);

      // Duplicate submission for same template version + patient + appointment must be blocked
      const duplicate = submitPatientSurveyResponse({
        template: publishedTemplate,
        patientId: 'pat-93-1',
        patientUid: PATIENT_1.uid,
        branchId: 'branch-main',
        anonymous: true,
        consentConfirmed: true,
        languageUsed: 'hi',
        overallRating: 4,
        answers: publishedTemplate.questions
          .filter((q) => q.required)
          .map((q) =>
            q.type === 'rating_1_5'
              ? { questionId: q.id, ratingValue: 4 }
              : q.type === 'yes_no'
              ? { questionId: q.id, booleanValue: true }
              : { questionId: q.id, textValue: 'अच्छी सेवा' }
          ),
        linkedAppointmentId: 'apt-93-1',
        existingResponses: [first.record!],
        actor: PATIENT_1,
        nowIso: NOW_ISO,
      });
      expect(duplicate.error).toContain('Duplicate survey submission blocked');

      // Anonymous staff redaction protects patient identity while Patient Portal keeps own records
      const redacted = redactSurveyResponseForStaff(first.record!);
      expect(redacted.patientId).toBe('ANONYMOUS');
      expect(redacted.patientUid).toBe('anonymous');
      expect(redacted.patientCode).toBe('Anonymous');

      const ownPortal = filterSurveyResponsesForPatientPortal([first.record!], PATIENT_1.uid, 'pat-93-1');
      expect(ownPortal).toHaveLength(1);
      const otherPortal = filterSurveyResponsesForPatientPortal([first.record!], PATIENT_2.uid, 'pat-93-2');
      expect(otherPortal).toHaveLength(0);
    });

    it('enforces Accountant denial, Pharmacist pharmacy_service-only scope, CRM-authorized pharmacist, and branch isolation', () => {
      const consultResp = submitPatientSurveyResponse({
        template: publishedTemplate,
        patientId: 'pat-93-1',
        patientUid: PATIENT_1.uid,
        branchId: 'branch-main',
        anonymous: true,
        consentConfirmed: true,
        languageUsed: 'en',
        overallRating: 5,
        answers: publishedTemplate.questions
          .filter((q) => q.required)
          .map((q) =>
            q.type === 'rating_1_5'
              ? { questionId: q.id, ratingValue: 5 }
              : { questionId: q.id, booleanValue: true }
          ),
        linkedAppointmentId: 'apt-scope-1',
        existingResponses: [],
        actor: PATIENT_1,
        nowIso: NOW_ISO,
      }).record!;

      const pharmResp = submitPatientSurveyResponse({
        template: pharmacyTemplate,
        patientId: 'pat-93-2',
        patientUid: PATIENT_2.uid,
        branchId: 'branch-main',
        anonymous: false,
        consentConfirmed: true,
        languageUsed: 'en',
        overallRating: 3,
        answers: pharmacyTemplate.questions
          .filter((q) => q.required)
          .map((q) =>
            q.type === 'rating_1_5'
              ? { questionId: q.id, ratingValue: 3 }
              : { questionId: q.id, booleanValue: true }
          ),
        linkedAppointmentId: 'apt-scope-2',
        existingResponses: [consultResp],
        actor: PATIENT_2,
        nowIso: NOW_ISO,
      }).record!;

      const all = [consultResp, pharmResp];
      expect(filterSurveyResponsesForActor(all, ACCOUNTANT_MAIN)).toHaveLength(0);
      expect(filterSurveyResponsesForActor(all, RECEPTIONIST_WEST)).toHaveLength(0);

      const defaultPharmaVisible = filterSurveyResponsesForActor(all, PHARMACIST_DEFAULT);
      expect(defaultPharmaVisible).toHaveLength(1);
      expect(defaultPharmaVisible[0].category).toBe('pharmacy_service');

      const crmPharmaVisible = filterSurveyResponsesForActor(all, PHARMACIST_CRM_AUTH);
      expect(crmPharmaVisible).toHaveLength(2);

      const adminVisible = filterSurveyResponsesForActor(all, ADMIN_ACTOR);
      expect(adminVisible).toHaveLength(2);
      expect(adminVisible.find((r) => r.id === consultResp.id)?.patientId).toBe('ANONYMOUS');
    });
  });

  describe('3. Patient Experience Follow-Up, Escalation & Patient Acknowledgement', () => {
    it('tracks append-only follow-up history without mutating original feedback and supports escalation & acknowledgement', () => {
      const consents: PatientConsentRecord[] = [
        {
          id: 'c-recall-1',
          patientDocId: 'pat-93-1',
          patientUid: PATIENT_1.uid,
          patientName: PATIENT_1.name,
          purpose: 'recall_outreach_calls',
          status: 'Granted',
          channel: 'In-App Portal',
          grantedAt: NOW_ISO,
          responsibleUid: PATIENT_1.uid,
          responsibleName: PATIENT_1.name,
          responsibleActorType: 'Patient',
          source: 'Patient Portal',
          updatedAt: NOW_ISO,
        },
      ];

      const acctBlocked = createFeedbackFollowUp({
        sourceType: 'patient_feedback',
        sourceRecordId: 'fb-93-1',
        sourceReferenceCode: 'FB-2026-0093',
        branchId: 'branch-main',
        category: 'consultation_experience',
        patientId: 'pat-93-1',
        patientUid: PATIENT_1.uid,
        anonymous: false,
        overallRating: 2,
        initialNotes: 'Accountant should not open follow-up.',
        existingFollowUps: [],
        actor: ACCOUNTANT_MAIN,
      });
      expect(acctBlocked.error).toContain('Unauthorized');

      const created = createFeedbackFollowUp({
        sourceType: 'patient_feedback',
        sourceRecordId: 'fb-93-1',
        sourceReferenceCode: 'FB-2026-0093',
        branchId: 'branch-main',
        category: 'consultation_experience',
        patientId: 'pat-93-1',
        patientUid: PATIENT_1.uid,
        patientCode: 'PAT-9301',
        anonymous: false,
        overallRating: 2,
        initialNotes: 'Waiting queue delay reported; opening service recovery follow-up.',
        patientConsents: consents,
        existingFollowUps: [],
        actor: RECEPTIONIST_MAIN,
        nowIso: NOW_ISO,
      });
      expect(created.error).toBeUndefined();
      expect(created.record?.followUpCode).toMatch(/^FUP-\d{4}-0001$/);
      expect(created.record?.communicationPreferenceChecked).toBe(true);
      expect(created.record?.patientContactAllowed).toBe(true);
      expect(created.record?.history).toHaveLength(1);

      const assigned = updateFeedbackFollowUpWorkflow({
        followUp: created.record!,
        nextStatus: 'Follow-up Assigned',
        assignedToUid: DOCTOR_MAIN.uid,
        assignedToName: DOCTOR_MAIN.name,
        assignedToRole: 'Doctor',
        notes: 'Assigned to OPD coordinator for waiting-room queue review.',
        actor: ADMIN_ACTOR,
        nowIso: '2026-12-12T10:20:00.000Z',
      });
      expect(assigned.updated?.history).toHaveLength(2);

      const escalated = updateFeedbackFollowUpWorkflow({
        followUp: assigned.updated!,
        nextStatus: 'Escalated to Complaint',
        escalatedComplaintId: 'cmp-93-1',
        escalatedComplaintNumber: 'CMP-2026-0093',
        notes: 'Escalated into Complaint Management workflow.',
        actor: ADMIN_ACTOR,
        nowIso: '2026-12-12T10:30:00.000Z',
      });
      expect(escalated.updated?.escalatedComplaintId).toBe('cmp-93-1');
      expect(escalated.updated?.history).toHaveLength(3);

      // Wrong patient cannot acknowledge
      const wrongPatientAck = acknowledgeFeedbackFollowUpByPatient({
        followUp: escalated.updated!,
        acknowledgementNote: 'Not my record',
        actor: PATIENT_2,
      });
      expect(wrongPatientAck.error).toContain('Ownership violation');

      const patientAck = acknowledgeFeedbackFollowUpByPatient({
        followUp: escalated.updated!,
        acknowledgementNote: 'Thank you for updating me on the queue improvements.',
        actor: PATIENT_1,
        nowIso: '2026-12-12T11:00:00.000Z',
      });
      expect(patientAck.error).toBeUndefined();
      expect(patientAck.updated?.status).toBe('Patient Acknowledged');
      expect(patientAck.updated?.history).toHaveLength(4);

      expect(filterFeedbackFollowUpsForActor([patientAck.updated!], ACCOUNTANT_MAIN)).toHaveLength(0);
      expect(filterFeedbackFollowUpsForActor([patientAck.updated!], PHARMACIST_DEFAULT)).toHaveLength(0);
    });
  });

  describe('4. Governed Non-Cash, Non-Clinical Loyalty Programme & Append-Only Ledger', () => {
    const baseConfig = normalizeGovernedLoyaltyConfig(DEFAULT_LOYALTY_CONFIG);

    it('blocks cash/transferable settings and clinical/prescription/referral incentives', () => {
      expect(() =>
        assertNonClinicalNonCashLoyaltyText('Bonus points for prescription purchase', 'Rule')
      ).toThrow(/Loyalty governance violation/i);
      expect(() =>
        assertNonClinicalNonCashLoyaltyText('Redeem points for cash refund cashback', 'Rule')
      ).toThrow(/Loyalty governance violation/i);
      expect(() =>
        assertNonClinicalNonCashLoyaltyText('Patient referral commission reward', 'Rule')
      ).toThrow(/Loyalty governance violation/i);

      const nonCashAttempt = updateGovernedLoyaltyPolicy({
        currentConfig: baseConfig,
        programName: 'SmartCare Appreciation',
        lifecycleStatus: 'Active',
        expiryDays: 365,
        eligibleActivities: DEFAULT_GOVERNED_LOYALTY_RULES,
        termsAndConditions: 'Non-cash appreciation points for clinic participation.',
        nonCashOnly: false,
        nonTransferable: true,
        actor: ADMIN_ACTOR,
      });
      expect(nonCashAttempt.error).toContain('strictly non-cash and non-transferable');

      const nonAdminPolicy = updateGovernedLoyaltyPolicy({
        currentConfig: baseConfig,
        programName: 'SmartCare Appreciation',
        lifecycleStatus: 'Active',
        expiryDays: 365,
        eligibleActivities: DEFAULT_GOVERNED_LOYALTY_RULES,
        termsAndConditions: 'Non-cash appreciation points for clinic participation.',
        nonCashOnly: true,
        nonTransferable: true,
        actor: RECEPTIONIST_MAIN,
      });
      expect(nonAdminPolicy.error).toContain('Only a Clinic Admin');
    });

    it('awards points idempotently, enforces monthly cap, pause/closure, negative balance protection & Patient Portal scoping', () => {
      const award1 = awardGovernedLoyaltyPoints({
        patientId: 'pat-93-1',
        patientUid: PATIENT_1.uid,
        patientName: PATIENT_1.name,
        branchId: 'branch-main',
        activityCategory: 'health_education_attendance',
        referenceId: 'edu-loy-1',
        explanation: 'Attended community wellness education workshop.',
        config: baseConfig,
        existingEntries: [],
        actor: RECEPTIONIST_MAIN,
        nowIso: NOW_ISO,
      });
      expect(award1.error).toBeUndefined();
      expect(award1.entry?.nonCashConfirmed).toBe(true);
      expect(award1.entry?.balanceAfter).toBe(25);

      // Duplicate transaction blocked via deterministic idempotency key
      const dupAward = awardGovernedLoyaltyPoints({
        patientId: 'pat-93-1',
        patientUid: PATIENT_1.uid,
        patientName: PATIENT_1.name,
        branchId: 'branch-main',
        activityCategory: 'health_education_attendance',
        referenceId: 'edu-loy-1',
        explanation: 'Duplicate click for same workshop.',
        config: baseConfig,
        existingEntries: [award1.entry!],
        actor: RECEPTIONIST_MAIN,
        nowIso: NOW_ISO,
      });
      expect(dupAward.error).toContain('Duplicate loyalty transaction prevented');

      // Monthly cap (2/month) enforced cleanly
      const award2 = awardGovernedLoyaltyPoints({
        patientId: 'pat-93-1',
        patientUid: PATIENT_1.uid,
        patientName: PATIENT_1.name,
        branchId: 'branch-main',
        activityCategory: 'health_education_attendance',
        referenceId: 'edu-loy-2',
        explanation: 'Attended second wellness workshop this month.',
        config: baseConfig,
        existingEntries: [award1.entry!],
        actor: RECEPTIONIST_MAIN,
        nowIso: NOW_ISO,
      });
      expect(award2.error).toBeUndefined();
      expect(award2.entry?.balanceAfter).toBe(50);

      const capBlocked = awardGovernedLoyaltyPoints({
        patientId: 'pat-93-1',
        patientUid: PATIENT_1.uid,
        patientName: PATIENT_1.name,
        branchId: 'branch-main',
        activityCategory: 'health_education_attendance',
        referenceId: 'edu-loy-3',
        explanation: 'Third workshop in same month should hit cap.',
        config: baseConfig,
        existingEntries: [award1.entry!, award2.entry!],
        actor: RECEPTIONIST_MAIN,
        nowIso: NOW_ISO,
      });
      expect(capBlocked.error).toContain('Monthly cap reached');

      // Negative balance protection on Admin manual correction
      const negAdj = adjustGovernedLoyaltyPoints({
        patientId: 'pat-93-1',
        patientUid: PATIENT_1.uid,
        patientName: PATIENT_1.name,
        branchId: 'branch-main',
        pointsDelta: -999,
        reason: 'Over-deduction test correction',
        config: baseConfig,
        existingEntries: [award1.entry!],
        actor: ADMIN_ACTOR,
        nowIso: NOW_ISO,
      });
      expect(negAdj.error).toContain('Negative balance protection');

      // Programme Pause blocks new awards cleanly
      const paused = updateGovernedLoyaltyPolicy({
        currentConfig: baseConfig,
        programName: baseConfig.programName,
        lifecycleStatus: 'Paused',
        expiryDays: 365,
        eligibleActivities: DEFAULT_GOVERNED_LOYALTY_RULES,
        termsAndConditions: 'Non-cash clinic appreciation points paused for annual review.',
        nonCashOnly: true,
        nonTransferable: true,
        pausedOrClosedReason: 'Annual clinic governance review',
        actor: ADMIN_ACTOR,
        nowIso: NOW_ISO,
      });
      expect(paused.updated?.lifecycleStatus).toBe('Paused');

      const blockedWhenPaused = awardGovernedLoyaltyPoints({
        patientId: 'pat-93-1',
        patientUid: PATIENT_1.uid,
        patientName: PATIENT_1.name,
        branchId: 'branch-main',
        activityCategory: 'health_education_attendance',
        referenceId: 'edu-loy-4',
        explanation: 'Should fail while paused.',
        config: paused.updated!,
        existingEntries: [award1.entry!],
        actor: ADMIN_ACTOR,
        nowIso: NOW_ISO,
      });
      expect(blockedWhenPaused.error).toContain('Paused');

      // Patient Portal scoping returns only own entries
      const otherEntry: LoyaltyLedgerEntry = {
        ...award1.entry!,
        id: 'loy-other-patient',
        patientId: 'pat-93-2',
        patientUid: PATIENT_2.uid,
        patientName: PATIENT_2.name,
      };
      const pat1Portal = filterLoyaltyLedgerForPatientPortal(
        [award1.entry!, otherEntry],
        'pat-93-1',
        PATIENT_1.uid
      );
      expect(pat1Portal.entries).toHaveLength(1);
      expect(pat1Portal.summary.currentBalance).toBe(award1.entry!.pointsDelta);
    });
  });

  describe('5. Unbundled Outreach Consent & Immediate Suppression Without Affecting Clinical Reminders', () => {
    it('requires both Granted consent and enabled preference for outreach/surveys while preserving clinical appointment reminders on withdrawal', () => {
      const prefs: PatientCommunicationPreferences = normalizePatientCommunicationPreferences(
        {
          appointmentReminders: true,
          prescriptionReady: true,
          followUpReminders: true,
          communityOutreachUpdates: true,
          promotionalOutreach: true,
          surveyInvitations: true,
          outreachPreferredChannel: 'In-App Portal',
        },
        PATIENT_1.uid,
        'pat-93-1'
      );

      const grantedConsents: PatientConsentRecord[] = [
        {
          id: 'c-out-1',
          patientDocId: 'pat-93-1',
          patientUid: PATIENT_1.uid,
          patientName: PATIENT_1.name,
          purpose: 'community_outreach_events',
          status: 'Granted',
          channel: 'In-App Portal',
          grantedAt: NOW_ISO,
          responsibleUid: PATIENT_1.uid,
          responsibleName: PATIENT_1.name,
          responsibleActorType: 'Patient',
          source: 'Patient Portal',
          updatedAt: NOW_ISO,
        },
        {
          id: 'c-srv-1',
          patientDocId: 'pat-93-1',
          patientUid: PATIENT_1.uid,
          patientName: PATIENT_1.name,
          purpose: 'satisfaction_survey_invitations',
          status: 'Granted',
          channel: 'In-App Portal',
          grantedAt: NOW_ISO,
          responsibleUid: PATIENT_1.uid,
          responsibleName: PATIENT_1.name,
          responsibleActorType: 'Patient',
          source: 'Patient Portal',
          updatedAt: NOW_ISO,
        },
      ];

      expect(
        evaluateOutreachConsentEligibility({
          patientUid: PATIENT_1.uid,
          purpose: 'community_outreach_events',
          consents: grantedConsents,
          preferences: prefs,
        }).allowed
      ).toBe(true);

      // Promotional outreach was NOT granted -> suppressed even if toggle is true
      expect(
        evaluateOutreachConsentEligibility({
          patientUid: PATIENT_1.uid,
          purpose: 'promotional_outreach',
          consents: grantedConsents,
          preferences: prefs,
        }).allowed
      ).toBe(false);

      // Withdraw community_outreach_events -> immediately suppresses outreach notifications
      const withdrawnConsents: PatientConsentRecord[] = [
        { ...grantedConsents[0], status: 'Withdrawn' },
        grantedConsents[1],
      ];

      const outreachNotifCheck = evaluatePatientCommunicationEligibility({
        patientUid: PATIENT_1.uid,
        type: 'outreach_event_published',
        consents: withdrawnConsents,
        preferences: prefs,
      });
      expect(outreachNotifCheck.allowed).toBe(false);

      // Essential clinical appointment reminder remains ALLOWED despite outreach withdrawal
      const clinicalReminderCheck = evaluatePatientCommunicationEligibility({
        patientUid: PATIENT_1.uid,
        type: 'upcoming_appointment',
        consents: withdrawnConsents,
        preferences: prefs,
      });
      expect(clinicalReminderCheck.allowed).toBe(true);
    });
  });

  describe('6. Community Outreach Programmes, Explicit Consent Registration & Post-Event Feedback', () => {
    it('enforces explicit consent (never auto-registers), prevents duplicates, tracks attendance & post-event feedback', () => {
      const createdProg = createOrUpdateOutreachProgramme({
        titleEn: 'Seasonal Nutrition & Hydration Workshop',
        titleHi: 'मौसमी पोषण एवं जलयोजन कार्यशाला',
        descriptionEn: 'General preventive community wellness awareness session.',
        descriptionHi: 'सामान्य निवारक सामुदायिक स्वास्थ्य जागरूकता सत्र।',
        programmeType: 'Health Education Workshop',
        branchId: 'branch-main',
        department: 'Preventive Care',
        eventDate: '2026-12-20',
        startTime: '10:00',
        endTime: '11:30',
        venue: 'SmartCare Main Auditorium',
        capacity: 2,
        assignedStaff: [
          {
            staffUid: DOCTOR_MAIN.uid,
            staffName: DOCTOR_MAIN.name,
            role: 'Doctor',
            assignmentRole: 'Lead Educator',
          },
        ],
        status: 'Published',
        existingCount: DEFAULT_OUTREACH_PROGRAMMES.length,
        actor: ADMIN_ACTOR,
        nowIso: NOW_ISO,
      });
      expect(createdProg.error).toBeUndefined();
      expect(createdProg.record?.requiresOutreachConsent).toBe(true);

      // Accountant and default Pharmacist cannot view or create outreach programmes
      expect(filterOutreachProgrammesForActor([createdProg.record!], ACCOUNTANT_MAIN)).toHaveLength(0);
      expect(filterOutreachProgrammesForActor([createdProg.record!], PHARMACIST_DEFAULT)).toHaveLength(0);
      expect(filterOutreachProgrammesForActor([createdProg.record!], PHARMACIST_CRM_AUTH)).toHaveLength(1);

      // Auto-registration without explicit patient consent MUST be rejected
      const noConsentReg = registerPatientForOutreachProgramme({
        programme: createdProg.record!,
        patientId: 'pat-93-1',
        patientUid: PATIENT_1.uid,
        patientName: PATIENT_1.name,
        consentConfirmedByPatient: false,
        consentSource: 'Reception Desk',
        existingRegistrations: [],
        actor: RECEPTIONIST_MAIN,
        nowIso: NOW_ISO,
      });
      expect(noConsentReg.error).toContain('Consent required');

      // Explicit patient consent registration succeeds
      const reg1 = registerPatientForOutreachProgramme({
        programme: createdProg.record!,
        patientId: 'pat-93-1',
        patientUid: PATIENT_1.uid,
        patientCode: 'PAT-9301',
        patientName: PATIENT_1.name,
        consentConfirmedByPatient: true,
        consentSource: 'Patient Portal',
        existingRegistrations: [],
        actor: PATIENT_1,
        nowIso: NOW_ISO,
      });
      expect(reg1.error).toBeUndefined();
      expect(reg1.registration?.status).toBe('Registered');

      // Duplicate registration prevented
      const dupReg = registerPatientForOutreachProgramme({
        programme: createdProg.record!,
        patientId: 'pat-93-1',
        patientUid: PATIENT_1.uid,
        patientName: PATIENT_1.name,
        consentConfirmedByPatient: true,
        consentSource: 'Patient Portal',
        existingRegistrations: [reg1.registration!],
        actor: PATIENT_1,
        nowIso: NOW_ISO,
      });
      expect(dupReg.error).toContain('Duplicate registration prevented');

      // Staff marks attendance & completes programme
      const attended = updateOutreachRegistrationStatus({
        registration: reg1.registration!,
        nextStatus: 'Attended',
        actor: RECEPTIONIST_MAIN,
        nowIso: '2026-12-20T10:05:00.000Z',
      });
      expect(attended.updated?.status).toBe('Attended');

      const fb = submitOutreachPostEventFeedback({
        registration: attended.updated!,
        rating: 5,
        comment: 'Clear and practical preventive wellness workshop.',
        actor: PATIENT_1,
        nowIso: '2026-12-20T12:00:00.000Z',
      });
      expect(fb.error).toBeUndefined();
      expect(fb.updated?.postEventFeedback?.rating).toBe(5);

      const completed = transitionOutreachProgrammeStatus({
        programme: createdProg.record!,
        nextStatus: 'Completed',
        registrations: [fb.updated!],
        completionReviewNotes: 'Workshop completed smoothly with positive attendance.',
        actor: ADMIN_ACTOR,
        nowIso: '2026-12-20T12:30:00.000Z',
      });
      expect(completed.updated?.status).toBe('Completed');
      expect(completed.updated?.attendanceSummary?.attendedCount).toBe(1);

      // Patient Portal scoping returns only own registrations
      const pat1Regs = filterOutreachRegistrationsForPatientPortal([fb.updated!], PATIENT_1.uid, 'pat-93-1');
      const pat2Regs = filterOutreachRegistrationsForPatientPortal([fb.updated!], PATIENT_2.uid, 'pat-93-2');
      expect(pat1Regs).toHaveLength(1);
      expect(pat2Regs).toHaveLength(0);
    });
  });

  describe('7. Privacy-Safe Analytics Threshold (>= 5), Zero-PII CSV Export & EN/HI Parity', () => {
    it('suppresses averages below MIN_ANALYTICS_GROUP_SIZE (5), reveals at >= 5, excludes staff ranking, and exports Zero-PII CSV', () => {
      expect(MIN_ANALYTICS_GROUP_SIZE).toBe(5);

      const makeResp = (idx: number, rating: number): SurveyResponseRecord => ({
        id: `srsp-test-${idx}`,
        responseCode: `RSP-2026-000${idx}`,
        templateId: DEFAULT_SURVEY_TEMPLATES[0].id,
        templateCode: DEFAULT_SURVEY_TEMPLATES[0].templateCode,
        templateVersion: 1,
        category: 'consultation_experience',
        branchId: 'branch-main',
        patientId: `pat-p93-${idx}`,
        patientUid: `uid-p93-${idx}`,
        patientCode: `PAT-930${idx}`,
        anonymous: idx % 2 === 0,
        consentConfirmed: true,
        consentRecordedAt: NOW_ISO,
        languageUsed: 'en',
        overallRating: rating,
        answers: [],
        idempotencyKey: `srsp-test-${idx}`,
        submittedAt: NOW_ISO,
        immutableLocked: true,
      });

      // 3 responses (< 5) -> suppressed for privacy
      const smallResponses = [makeResp(1, 5), makeResp(2, 4), makeResp(3, 5)];
      const smallSummary = computeSatisfactionOutreachAnalytics({
        templates: DEFAULT_SURVEY_TEMPLATES,
        responses: smallResponses,
        followUps: [],
        loyaltyConfig: DEFAULT_LOYALTY_CONFIG,
        loyaltyLedger: [],
        programmes: DEFAULT_OUTREACH_PROGRAMMES,
        registrations: [],
        consents: [],
        actor: ADMIN_ACTOR,
      });
      expect(smallSummary?.overallSuppressedForPrivacy).toBe(true);
      expect(smallSummary?.overallAverageRating).toBeNull();

      // 5 responses (>= 5) -> average published
      const fiveResponses = [...smallResponses, makeResp(4, 4), makeResp(5, 2)];
      const fiveSummary = computeSatisfactionOutreachAnalytics({
        templates: DEFAULT_SURVEY_TEMPLATES,
        responses: fiveResponses,
        followUps: [],
        loyaltyConfig: DEFAULT_LOYALTY_CONFIG,
        loyaltyLedger: [],
        programmes: DEFAULT_OUTREACH_PROGRAMMES,
        registrations: [] as OutreachRegistrationRecord[],
        consents: [],
        actor: ADMIN_ACTOR,
      });
      expect(fiveSummary?.overallSuppressedForPrivacy).toBe(false);
      expect(fiveSummary?.overallAverageRating).toBe(4);

      // Accountant receives null analytics
      const acctSummary = computeSatisfactionOutreachAnalytics({
        templates: DEFAULT_SURVEY_TEMPLATES,
        responses: fiveResponses,
        followUps: [],
        loyaltyConfig: DEFAULT_LOYALTY_CONFIG,
        loyaltyLedger: [],
        programmes: DEFAULT_OUTREACH_PROGRAMMES,
        registrations: [],
        consents: [],
        actor: ACCOUNTANT_MAIN,
      });
      expect(acctSummary).toBeNull();

      // Zero-PII CSV export contains no patient identifiers or staff rankings
      const csv = exportSatisfactionOutreachZeroPiiCsv(fiveSummary!);
      expect(csv).toContain('Aggregate Only — Zero PII');
      expect(csv).toContain('Disabled by Policy');
      expect(csv).not.toContain('pat-p93-1');
      expect(csv).not.toContain('PAT-9301');
      expect(csv).not.toContain('Aarav Fictional');
    });

    it('maintains 100% EN/HI locale key parity for patientSatisfactionOutreach', () => {
      const enKeys = Object.keys(en.patientSatisfactionOutreach).sort();
      const hiKeys = Object.keys(hi.patientSatisfactionOutreach).sort();
      expect(enKeys.length).toBeGreaterThan(20);
      expect(hiKeys).toEqual(enKeys);
    });
  });
});
