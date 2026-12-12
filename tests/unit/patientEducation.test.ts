/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  acknowledgeEducationShare,
  archiveOrWithdrawEducation,
  assertSafePatientEducationMessage,
  buildManualPreventiveNavigationTarget,
  buildPatientEducationCsvContent,
  canAccessPatientEducationModule,
  canAuthorEducationDraft,
  canDoctorApproveEducation,
  canExportEducationAnalytics,
  canShareEducationResource,
  computePatientEducationAnalytics,
  createConsentAwarePreventiveReminder,
  createEducationDraft,
  createPreventiveProgramme,
  doctorApproveEducation,
  editEducationDraft,
  filterPublishedEducationForPatient,
  filterEducationResourcesForStaff,
  getEducationReviewDueState,
  PatientEducationActor,
  publishEducation,
  requestEducationRevision,
  resolveLocalizedEducationFields,
  revokeEducationShare,
  setPatientProgrammeParticipation,
  shareEducationWithPatient,
  startEducationNewVersion,
  submitEducationForReview,
  submitPatientEducationFeedback,
  transitionPreventiveProgrammeStatus,
  upsertEducationBookmarkOrView,
} from '../../src/lib/patientEducation';
import { en } from '../../src/locales/en';
import { hi } from '../../src/locales/hi';
import {
  Patient,
  PatientCommunicationPreferences,
  PatientConsentRecord,
} from '../../src/types/clinic';

describe('Phase 89: Patient Education, Health Awareness & Preventive Care Management', () => {
  const doctorActor: PatientEducationActor = {
    uid: 'doc-1',
    name: 'Dr. Kavita Sharma',
    role: 'Doctor',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
  };

  const adminActor: PatientEducationActor = {
    uid: 'adm-1',
    name: 'Clinic Admin',
    role: 'Admin',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main', 'branch-west'],
  };

  const pharmacistActor: PatientEducationActor = {
    uid: 'pharm-1',
    name: 'Vikram Pharma',
    role: 'Pharmacist',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
  };

  const receptionistActor: PatientEducationActor = {
    uid: 'rec-1',
    name: 'Anita Desk',
    role: 'Receptionist',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
  };

  const accountantActor: PatientEducationActor = {
    uid: 'acct-1',
    name: 'Suresh Accounts',
    role: 'Accountant',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
  };

  const patientSample: Pick<Patient, 'id' | 'patientId' | 'name' | 'portalUid' | 'branchId'> = {
    id: 'pat-1',
    patientId: 'SC-2026-0001',
    name: 'Aarav Mehta',
    portalUid: 'uid-pat-1',
    branchId: 'branch-main',
  };

  it('creates bilingual EN/HI drafts, supports editing, tracks version history, and resolves localized text with fallback', () => {
    const draft = createEducationDraft({
      actor: doctorActor,
      existingResources: [],
      contentType: 'Preventive Guide',
      category: 'Hygiene & Infection Prevention',
      topics: ['Hand Hygiene', 'Seasonal Care', 'hand hygiene'],
      titleEn: 'Hand Hygiene & Clean Care Habits',
      titleHi: 'हाथ की स्वच्छता और देखभाल',
      summaryEn: 'Everyday handwashing habits to lower common infection risk.',
      summaryHi: 'सामान्य संक्रमण का जोखिम कम करने के लिए रोजमर्रा की हाथ धोने की आदतें।',
      contentEn: 'Wash hands with soap and clean water for at least 20 seconds before meals and after clinic visits.',
      contentHi: 'भोजन से पहले और क्लिनिक जाने के बाद कम से कम 20 सेकंड तक साबुन और साफ पानी से हाथ धोएं।',
      ageGroupGuidance: 'All Ages',
      branchId: 'all',
      effectiveDate: '2026-12-01',
      reviewDueDate: '2027-06-01',
      nowIso: '2026-12-01T10:00:00Z',
    });

    expect(draft.resourceCode).toBe('EDU-2026-0001');
    expect(draft.status).toBe('Draft');
    expect(draft.doctorApproved).toBe(false);
    expect(draft.versionNumber).toBe(1);
    expect(draft.versions).toHaveLength(1);
    expect(draft.topics).toEqual(['Hand Hygiene', 'Seasonal Care']);

    const edited = editEducationDraft({
      actor: doctorActor,
      existing: draft,
      titleEn: draft.titleEn,
      titleHi: draft.titleHi,
      summaryEn: draft.summaryEn,
      summaryHi: draft.summaryHi,
      contentEn: `${draft.contentEn} Dry with a clean towel.`,
      contentHi: `${draft.contentHi} साफ तौलिये से सुखाएं।`,
      category: draft.category,
      contentType: draft.contentType,
      topics: draft.topics,
      effectiveDate: draft.effectiveDate,
      reviewDueDate: draft.reviewDueDate,
      changeNote: 'Added towel drying guidance.',
      nowIso: '2026-12-01T10:30:00Z',
    });

    expect(edited.versions[0].contentEn).toContain('clean towel');
    expect(edited.auditHistory.map((a) => a.action)).toContain('Edited Draft');

    const resolvedHi = resolveLocalizedEducationFields(edited, 'hi');
    expect(resolvedHi.usedLanguage).toBe('hi');
    expect(resolvedHi.title).toBe('हाथ की स्वच्छता और देखभाल');

    const fallbackResolved = resolveLocalizedEducationFields(
      { ...edited, titleHi: '', contentHi: '' },
      'hi'
    );
    expect(fallbackResolved.usedLanguage).toBe('en');
    expect(fallbackResolved.title).toBe(edited.titleEn);

    const v2 = startEducationNewVersion({
      actor: doctorActor,
      existing: edited,
      changeNote: 'Updating seasonal checklist for v2.',
      nowIso: '2026-12-02T09:00:00Z',
    });
    expect(v2.versionNumber).toBe(2);
    expect(v2.status).toBe('Draft');
    expect(v2.doctorApproved).toBe(false);
    expect(v2.versions).toHaveLength(2);
  });

  it('enforces Doctor-only clinical approval before Portal publication and supports withdrawal/archival', () => {
    const draft = createEducationDraft({
      actor: adminActor,
      existingResources: [],
      contentType: 'Article',
      category: 'Preventive Health',
      topics: ['Annual Checkup'],
      titleEn: 'Routine Wellness Checkups',
      titleHi: 'नियमित स्वास्थ्य जांच',
      summaryEn: 'Why regular preventive visits help track wellness over time.',
      summaryHi: 'नियमित निवारक जांच समय के साथ स्वास्थ्य की निगरानी में कैसे मदद करती है।',
      contentEn: 'Schedule general preventive reviews with your clinician.',
      contentHi: 'अपने चिकित्सक के साथ सामान्य निवारक समीक्षा तय करें।',
      branchId: 'branch-main',
      effectiveDate: '2026-12-01',
      reviewDueDate: '2027-06-01',
    });

    const submitted = submitEducationForReview({
      actor: adminActor,
      existing: draft,
      reviewerUid: doctorActor.uid,
      reviewerName: doctorActor.name,
    });
    expect(submitted.status).toBe('Under Review');

    // Non-doctor cannot approve or publish unapproved content
    expect(canDoctorApproveEducation(adminActor)).toBe(false);
    expect(() =>
      doctorApproveEducation({
        actor: adminActor,
        existing: submitted,
      })
    ).toThrow(/Doctor/i);
    expect(() =>
      publishEducation({
        actor: adminActor,
        existing: submitted,
      })
    ).toThrow(/Doctor-Approved/i);

    // Doctor can request revision -> returns to Draft
    const returned = requestEducationRevision({
      actor: doctorActor,
      existing: submitted,
      reviewNotes: 'Clarify general screening phrasing before publication.',
    });
    expect(returned.status).toBe('Draft');
    expect(returned.doctorApproved).toBe(false);

    // Still hidden from Patient Portal while Draft or Approved-unpublished
    expect(filterPublishedEducationForPatient([returned], 'branch-main')).toHaveLength(0);

    const resubmitted = submitEducationForReview({ actor: adminActor, existing: returned });
    const approved = doctorApproveEducation({
      actor: doctorActor,
      existing: resubmitted,
      reviewNotes: 'Clinically reviewed and appropriate for patient awareness.',
      publishImmediately: false,
    });
    expect(approved.status).toBe('Approved');
    expect(approved.doctorApproved).toBe(true);
    expect(filterPublishedEducationForPatient([approved], 'branch-main')).toHaveLength(0);

    const published = publishEducation({
      actor: adminActor,
      existing: approved,
    });
    expect(published.status).toBe('Published');
    const portalVisible = filterPublishedEducationForPatient([published], 'branch-main');
    expect(portalVisible).toHaveLength(1);
    expect(portalVisible[0].approvedByDoctorName).toBe(doctorActor.name);

    // Archival / Withdrawal removes from Patient Portal cleanly
    const withdrawn = archiveOrWithdrawEducation({
      actor: doctorActor,
      existing: published,
      reason: 'Superseded by updated clinic policy.',
      isWithdrawal: true,
    });
    expect(withdrawn.status).toBe('Archived');
    expect(filterPublishedEducationForPatient([withdrawn], 'branch-main')).toHaveLength(0);
  });

  it('enforces role/category permissions for Pharmacist, Receptionist, and Accountant', () => {
    expect(canAccessPatientEducationModule(accountantActor)).toBe(false);
    expect(canExportEducationAnalytics(accountantActor)).toBe(false);
    expect(canExportEducationAnalytics(receptionistActor)).toBe(false);
    expect(canExportEducationAnalytics(doctorActor)).toBe(true);
    expect(canExportEducationAnalytics(adminActor)).toBe(true);

    // Pharmacist can author ONLY Medicine Safety Education
    expect(canAuthorEducationDraft(pharmacistActor, 'Medicine Safety Education')).toBe(true);
    expect(canAuthorEducationDraft(pharmacistActor, 'Preventive Health')).toBe(false);

    const medDraft = createEducationDraft({
      actor: pharmacistActor,
      existingResources: [],
      contentType: 'Patient-Friendly Instruction',
      category: 'Medicine Safety Education',
      topics: ['Storage'],
      titleEn: 'Safe Home Medicine Storage',
      titleHi: 'घर पर दवाओं का सुरक्षित भंडारण',
      summaryEn: 'Keep medicines dry, cool, and away from children.',
      summaryHi: 'दवाओं को ठंडी, सूखी जगह और बच्चों से दूर रखें।',
      contentEn: 'Store medicines in original labeled packs out of direct sunlight.',
      contentHi: 'दवाओं को सीधी धूप से दूर उनके मूल लेबल वाले पैकेट में रखें।',
      branchId: 'branch-main',
      effectiveDate: '2026-12-01',
      reviewDueDate: '2027-06-01',
    });

    const medPublished = doctorApproveEducation({
      actor: doctorActor,
      existing: submitEducationForReview({ actor: pharmacistActor, existing: medDraft }),
      publishImmediately: true,
    });

    // Receptionist cannot share Medicine Safety Education, only general categories
    expect(canShareEducationResource(pharmacistActor, medPublished)).toBe(true);
    expect(canShareEducationResource(receptionistActor, medPublished)).toBe(false);

    const generalPublished = doctorApproveEducation({
      actor: doctorActor,
      existing: createEducationDraft({
        actor: doctorActor,
        existingResources: [medPublished],
        contentType: 'FAQ',
        category: 'Appointment & Procedure Preparation',
        topics: ['Visit Checklist'],
        titleEn: 'Preparing for Your Clinic Visit',
        titleHi: 'क्लिनिक विज़िट की तैयारी',
        summaryEn: 'What to bring for a smooth appointment.',
        summaryHi: 'सुगम अपॉइंटमेंट के लिए क्या साथ लाएं।',
        contentEn: 'Bring your photo ID and prior clinic visit summaries.',
        contentHi: 'अपना फोटो पहचान पत्र और पिछली विज़िट का सारांश साथ लाएं।',
        branchId: 'branch-main',
        effectiveDate: '2026-12-01',
        reviewDueDate: '2027-06-01',
      }),
      publishImmediately: true,
    });

    expect(canShareEducationResource(receptionistActor, generalPublished)).toBe(true);
    expect(canShareEducationResource(pharmacistActor, generalPublished)).toBe(false);
    expect(filterEducationResourcesForStaff([medDraft, generalPublished], accountantActor)).toHaveLength(0);
  });

  it('validates patient-safe sharing, duplicate share protection, acknowledgement, and audit-reason revocation', () => {
    const guide = doctorApproveEducation({
      actor: doctorActor,
      existing: createEducationDraft({
        actor: doctorActor,
        existingResources: [],
        contentType: 'Wellness Information',
        category: 'Nutrition & Lifestyle',
        topics: ['Hydration'],
        titleEn: 'Daily Hydration Guide',
        titleHi: 'दैनिक जलयोजन मार्गदर्शिका',
        summaryEn: 'Simple hydration tips for daily comfort.',
        summaryHi: 'दैनिक आराम के लिए सरल जलयोजन सुझाव।',
        contentEn: 'Drink safe water regularly throughout the day.',
        contentHi: 'दिन भर नियमित रूप से स्वच्छ पानी पिएं।',
        branchId: 'branch-main',
        effectiveDate: '2026-12-01',
        reviewDueDate: '2027-06-01',
      }),
      publishImmediately: true,
    });

    // PHI/dosage/diagnosis notes are strictly rejected
    expect(() =>
      assertSafePatientEducationMessage('Diagnosis confirmed, start Metformin 500 mg twice daily')
    ).toThrow(/must not disclose/i);

    const grantedConsent: PatientConsentRecord = {
      id: 'c1',
      patientUid: 'uid-pat-1',
      patientDocId: 'pat-1',
      patientName: patientSample.name,
      purpose: 'general_clinic_announcements',
      channel: 'In-App Portal',
      status: 'Granted',
      updatedAt: '2026-12-01T08:00:00Z',
      responsibleUid: 'uid-pat-1',
      responsibleName: patientSample.name,
      responsibleActorType: 'Patient',
    };

    const prefs: PatientCommunicationPreferences = {
      patientUid: 'uid-pat-1',
      appointmentReminders: true,
      followUpReminders: true,
      prescriptionReady: true,
      billingAndPayment: true,
      generalAnnouncements: true,
      accountSecurity: true,
      updatedAt: '2026-12-01T08:00:00Z',
      updatedByUid: 'uid-pat-1',
      updatedByRole: 'Patient',
    };

    const firstShare = shareEducationWithPatient({
      actor: receptionistActor,
      resource: guide,
      patient: patientSample,
      context: 'PatientProfile',
      patientSafeNote: 'General wellness reading shared for your convenience.',
      existingShares: [],
      consents: [grantedConsent],
      preferences: prefs,
      nowIso: '2026-12-02T10:00:00Z',
    });

    expect(firstShare.share.status).toBe('Active');
    expect(firstShare.share.shareCode).toBe('EDS-2026-0001');
    expect(firstShare.notification?.category).toBe('patient_education');

    // Duplicate active share in same context blocked
    expect(() =>
      shareEducationWithPatient({
        actor: receptionistActor,
        resource: guide,
        patient: patientSample,
        context: 'PatientProfile',
        existingShares: [firstShare.share],
      })
    ).toThrow(/already actively shared/i);

    const acknowledged = acknowledgeEducationShare({
      share: firstShare.share,
      patientUid: 'uid-pat-1',
      patientDocId: 'pat-1',
      actorName: patientSample.name,
      nowIso: '2026-12-02T11:00:00Z',
    });
    expect(acknowledged.status).toBe('Acknowledged');

    // Revocation requires audit reason
    expect(() =>
      revokeEducationShare({
        actor: doctorActor,
        share: acknowledged,
        reason: '   ',
      })
    ).toThrow(/reason is required/i);

    const revoked = revokeEducationShare({
      actor: doctorActor,
      share: acknowledged,
      reason: 'Shared in error; replaced with updated seasonal wellness guide.',
      nowIso: '2026-12-02T12:00:00Z',
    });
    expect(revoked.status).toBe('Revoked');
    expect(revoked.revokeReason).toContain('Shared in error');
  });

  it('tracks bookmarks, views, and strictly non-clinical feedback without any scoring or grading fields', () => {
    const bookmark = upsertEducationBookmarkOrView({
      patientUid: 'uid-pat-1',
      patientId: 'pat-1',
      patientCode: 'SC-2026-0001',
      resource: { id: 'edu_1', resourceCode: 'EDU-2026-0001' },
      toggleBookmark: true,
      incrementView: true,
      nowIso: '2026-12-03T09:00:00Z',
    });
    expect(bookmark.bookmarked).toBe(true);
    expect(bookmark.viewCount).toBe(1);

    const feedback = submitPatientEducationFeedback({
      patientUid: 'uid-pat-1',
      patientId: 'pat-1',
      resource: { id: 'edu_1', resourceCode: 'EDU-2026-0001', branchId: 'branch-main' },
      helpful: true,
      languageUnderstandable: true,
      accessible: true,
      acknowledged: true,
      suggestions: 'Clear Hindi translation helped my parents understand.',
      preferredLanguage: 'hi',
    });

    expect(feedback.helpful).toBe(true);
    expect(feedback.accessible).toBe(true);
    expect('score' in feedback).toBe(false);
    expect('grade' in feedback).toBe(false);
    expect('rating' in feedback).toBe(false);
  });

  it('manages voluntary preventive programmes, opt-in/withdraw anytime, and manual-only booking links', () => {
    const draftProg = createPreventiveProgramme({
      actor: adminActor,
      existingProgrammes: [],
      titleEn: 'Winter Wellness & Immunization Awareness',
      titleHi: 'शीतकालीन स्वास्थ्य एवं टीकाकरण जागरूकता',
      category: 'Vaccination Awareness',
      descriptionEn: 'General seasonal awareness campaign encouraging routine preventive discussion.',
      descriptionHi: 'नियमित निवारक चर्चा को प्रोत्साहित करने वाला सामान्य मौसमी जागरूकता अभियान।',
      eligibilitySummary: 'Open voluntarily to all clinic visitors interested in seasonal awareness.',
      startDate: '2026-12-01',
      endDate: '2027-02-28',
      branchId: 'branch-main',
      linkedResourceIds: ['edu_1'],
    });

    expect(draftProg.status).toBe('Draft');
    // Admin cannot activate before Doctor approval
    expect(() =>
      transitionPreventiveProgrammeStatus({
        actor: adminActor,
        existing: draftProg,
        nextStatus: 'Active',
      })
    ).toThrow(/Doctor clinical approval/i);

    const approvedProg = transitionPreventiveProgrammeStatus({
      actor: doctorActor,
      existing: draftProg,
      nextStatus: 'Approved',
    });
    const activeProg = transitionPreventiveProgrammeStatus({
      actor: adminActor,
      existing: approvedProg,
      nextStatus: 'Active',
    });
    expect(activeProg.status).toBe('Active');

    const optedIn = setPatientProgrammeParticipation({
      programme: activeProg,
      patientUid: 'uid-pat-1',
      patientId: 'pat-1',
      action: 'Participating',
    });
    expect(optedIn.status).toBe('Participating');

    const withdrawn = setPatientProgrammeParticipation({
      programme: activeProg,
      patientUid: 'uid-pat-1',
      patientId: 'pat-1',
      action: 'Withdrawn',
      withdrawReason: 'No longer needed this season.',
      existing: optedIn,
    });
    expect(withdrawn.status).toBe('Withdrawn');

    const navTarget = buildManualPreventiveNavigationTarget(activeProg);
    expect(navTarget.module).toBe('vaccinations');
    expect(buildManualPreventiveNavigationTarget({ category: 'Health Screening Awareness' }).module).toBe(
      'appointments'
    );
  });

  it('enforces consent-aware & preference-aware preventive reminders and deduplication', () => {
    const basePrefs: PatientCommunicationPreferences = {
      patientUid: 'uid-pat-1',
      appointmentReminders: true,
      followUpReminders: true,
      prescriptionReady: true,
      billingAndPayment: true,
      generalAnnouncements: true,
      accountSecurity: true,
      updatedAt: '2026-12-01T08:00:00Z',
      updatedByUid: 'uid-pat-1',
      updatedByRole: 'Patient',
    };

    const withdrawnConsent: PatientConsentRecord = {
      id: 'c_fup_withdrawn',
      patientUid: 'uid-pat-1',
      patientDocId: 'pat-1',
      patientName: patientSample.name,
      purpose: 'appointment_followup_reminders',
      channel: 'In-App Portal',
      status: 'Withdrawn',
      updatedAt: '2026-12-01T08:00:00Z',
      responsibleUid: 'uid-pat-1',
      responsibleName: patientSample.name,
      responsibleActorType: 'Patient',
    };

    const grantedConsent: PatientConsentRecord = {
      ...withdrawnConsent,
      id: 'c_fup_granted',
      status: 'Granted',
    };

    // 1. Withdrawn consent -> Suppressed (No Consent)
    const noConsentResult = createConsentAwarePreventiveReminder({
      actor: doctorActor,
      patient: patientSample,
      approvedByDoctorUid: doctorActor.uid,
      approvedByDoctorName: doctorActor.name,
      title: 'Annual Wellness Guide Available',
      message: 'Read our general seasonal wellness checklist in your portal.',
      scheduledDate: '2026-12-12',
      existingReminders: [],
      consents: [withdrawnConsent],
      preferences: basePrefs,
    });
    expect(noConsentResult.reminder.deliveryStatus).toBe('Suppressed (No Consent)');
    expect(noConsentResult.notification).toBeUndefined();

    // 2. Consent Granted + followUpReminders disabled -> Suppressed (Preference Disabled)
    const prefDisabledResult = createConsentAwarePreventiveReminder({
      actor: doctorActor,
      patient: patientSample,
      approvedByDoctorUid: doctorActor.uid,
      approvedByDoctorName: doctorActor.name,
      title: 'Annual Wellness Guide Available',
      message: 'Read our general seasonal wellness checklist in your portal.',
      scheduledDate: '2026-12-13',
      existingReminders: [noConsentResult.reminder],
      consents: [grantedConsent],
      preferences: { ...basePrefs, followUpReminders: false },
    });
    expect(prefDisabledResult.reminder.deliveryStatus).toBe('Suppressed (Preference Disabled)');
    expect(prefDisabledResult.notification).toBeUndefined();

    // 3. Consent Granted + preference enabled -> In-App Created + Notification
    const allowedResult = createConsentAwarePreventiveReminder({
      actor: doctorActor,
      patient: patientSample,
      approvedByDoctorUid: doctorActor.uid,
      approvedByDoctorName: doctorActor.name,
      title: 'Seasonal Hydration Reminder',
      message: 'View our general seasonal wellness checklist in your Patient Portal.',
      scheduledDate: '2026-12-14',
      existingReminders: [noConsentResult.reminder, prefDisabledResult.reminder],
      consents: [grantedConsent],
      preferences: basePrefs,
    });
    expect(allowedResult.reminder.deliveryStatus).toBe('In-App Created');
    expect(allowedResult.notification?.type).toBe('preventive_care_reminder');

    // 4. Deduplication blocks duplicate reminder for same patient/target/date
    expect(() =>
      createConsentAwarePreventiveReminder({
        actor: doctorActor,
        patient: patientSample,
        approvedByDoctorUid: doctorActor.uid,
        approvedByDoctorName: doctorActor.name,
        title: 'Seasonal Hydration Reminder',
        message: 'Duplicate attempt.',
        scheduledDate: '2026-12-14',
        existingReminders: [allowedResult.reminder],
        consents: [grantedConsent],
        preferences: basePrefs,
      })
    ).toThrow(/already been logged/i);
  });

  it('computes overdue review alerts, zero-PII aggregate analytics & CSV, and exposes EN/HI locale keys', () => {
    const dueOverdue = getEducationReviewDueState('2026-11-01', '2026-12-12');
    expect(dueOverdue.state).toBe('Overdue');
    expect(dueOverdue.daysRemaining).toBeLessThan(0);

    const guide = doctorApproveEducation({
      actor: doctorActor,
      existing: createEducationDraft({
        actor: doctorActor,
        existingResources: [],
        contentType: 'Article',
        category: 'Preventive Health',
        topics: ['General'],
        titleEn: 'Routine Wellness Checkups',
        titleHi: 'नियमित स्वास्थ्य जांच',
        summaryEn: 'Routine wellness summary.',
        summaryHi: 'नियमित जांच सारांश।',
        contentEn: 'Routine wellness content.',
        contentHi: 'नियमित जांच सामग्री।',
        branchId: 'branch-main',
        effectiveDate: '2025-01-01',
        reviewDueDate: '2026-01-01',
      }),
      publishImmediately: true,
    });

    const analytics = computePatientEducationAnalytics({
      resources: [guide],
      bookmarks: [
        {
          id: 'b1',
          patientUid: 'uid-pat-1',
          patientId: 'pat-1',
          resourceId: guide.id,
          resourceCode: guide.resourceCode,
          bookmarked: true,
          viewCount: 3,
          lastViewedAt: '2026-12-10T10:00:00Z',
          updatedAt: '2026-12-10T10:00:00Z',
        },
      ],
      shares: [],
      feedback: [
        {
          id: 'f1',
          patientUid: 'uid-pat-1',
          patientId: 'pat-1',
          resourceId: guide.id,
          resourceCode: guide.resourceCode,
          branchId: 'branch-main',
          helpful: true,
          languageUnderstandable: true,
          accessible: false,
          acknowledged: true,
          preferredLanguage: 'en',
          submittedAt: '2026-12-10T10:00:00Z',
          updatedAt: '2026-12-10T10:00:00Z',
        },
      ],
      programmes: [],
      participations: [],
      reminders: [],
      branchFilter: 'branch-main',
      referenceDate: '2026-12-12',
    });

    expect(analytics.publishedResources).toBe(1);
    expect(analytics.overdueReviewCount).toBe(1);
    expect(analytics.totalViewsCount).toBe(3);
    expect(analytics.totalBookmarksCount).toBe(1);
    expect(analytics.helpfulRatePercent).toBe(100);
    expect(analytics.accessibleRatePercent).toBe(0);

    const csv = buildPatientEducationCsvContent({
      clinicName: 'SmartCare Clinic',
      generatedBy: 'Dr. Kavita Sharma',
      branchLabel: 'Main Branch',
      analytics,
      nowIso: '2026-12-12T10:00:00Z',
    });
    expect(csv).toContain('Patient Education & Preventive Care Aggregate Summary');
    expect(csv).toContain('Published Guides');
    expect(csv).not.toContain('Aarav Mehta');
    expect(csv).not.toContain('uid-pat-1');

    expect(en.nav.patientEducation).toBeTruthy();
    expect(hi.nav.patientEducation).toBeTruthy();
    expect(en.patientEducation.title).toBeTruthy();
    expect(hi.patientEducation.title).toBeTruthy();
  });
});
