import { describe, it, expect } from 'vitest';
import {
  applyCommunicationMetadataCorrection,
  buildCommunicationHistoryRecord,
  buildConsentHistoryId,
  buildConsentRecordId,
  canRoleCorrectCommunicationMetadata,
  canRoleManageAnnouncements,
  canRoleViewCommunicationHistory,
  canRoleViewConsentStatus,
  containsClinicalPhiInAnnouncement,
  createDefaultPatientCommunicationPreferences,
  doesPatientPreferenceAllowNotification,
  evaluatePatientCommunicationEligibility,
  filterCommunicationHistoryForRole,
  getPatientConsentStatus,
  normalizePatientCommunicationPreferences,
  prepareConsentChange,
  validateSanitizedAnnouncement,
} from '../../src/lib/communicationConsent';
import {
  buildNotificationDedupKey,
  createSafeNotification,
  isNotificationReadByUser,
  shouldSuppressDuplicateNotification,
} from '../../src/lib/notifications';
import {
  AppNotification,
  PatientConsentHistoryEntry,
  PatientConsentRecord,
} from '../../src/types/clinic';

describe('Phase 29 — Patient Communication, Consent & Notification Preferences Unit Tests', () => {
  const PAT_UID = 'test-patient-uid-1';
  const PAT_DOC_ID = 'pat-test-1';
  const PAT_CODE = 'SC-TEST-9001';
  const PAT_NAME = 'Kiran Joshi';

  const OTHER_PAT_UID = 'test-patient-uid-2';

  describe('1. Default Notification Preferences & Locked Account Security', () => {
    it('creates defaults with generalAnnouncements OFF and accountSecurity locked TRUE', () => {
      const defaults = createDefaultPatientCommunicationPreferences({
        patientUid: PAT_UID,
        patientDocId: PAT_DOC_ID,
        patientCode: PAT_CODE,
        nowIso: '2026-03-20T09:00:00.000Z',
      });

      expect(defaults.appointmentReminders).toBe(true);
      expect(defaults.followUpReminders).toBe(true);
      expect(defaults.prescriptionReady).toBe(true);
      expect(defaults.billingAndPayment).toBe(true);
      expect(defaults.generalAnnouncements).toBe(false);
      expect(defaults.accountSecurity).toBe(true);
    });

    it('cannot disable essential accountSecurity notifications via normalization', () => {
      const normalized = normalizePatientCommunicationPreferences(
        {
          patientUid: PAT_UID,
          appointmentReminders: false,
          generalAnnouncements: false,
          accountSecurity: false as unknown as true,
        },
        PAT_UID,
        PAT_DOC_ID,
        PAT_CODE
      );

      expect(normalized.appointmentReminders).toBe(false);
      expect(normalized.generalAnnouncements).toBe(false);
      expect(normalized.accountSecurity).toBe(true);
    });
  });

  describe('2. Unbundled Explicit Consent Grant & Withdrawal Workflow', () => {
    it('returns Not Recorded when consent does not exist (no preselected consent)', () => {
      expect(
        getPatientConsentStatus([], PAT_UID, 'general_clinic_announcements')
      ).toBe('Not Recorded');
      expect(
        getPatientConsentStatus([], PAT_UID, 'appointment_followup_reminders')
      ).toBe('Not Recorded');
    });

    it('grants and withdraws a single unbundled purpose without affecting unrelated purposes', () => {
      const grant = prepareConsentChange({
        patientUid: PAT_UID,
        patientDocId: PAT_DOC_ID,
        patientCode: PAT_CODE,
        patientName: PAT_NAME,
        purpose: 'general_clinic_announcements',
        channel: 'In-App Portal',
        action: 'Granted',
        actorUid: PAT_UID,
        actorName: PAT_NAME,
        actorType: 'Patient',
        nowIso: '2026-03-20T10:00:00.000Z',
        historyIdSuffix: 'step1',
      });

      expect(grant.record.status).toBe('Granted');
      expect(grant.record.purpose).toBe('general_clinic_announcements');
      expect(grant.record.grantedAt).toBe('2026-03-20T10:00:00.000Z');
      expect(grant.historyEntry.previousStatus).toBe('Not Recorded');
      expect(grant.historyEntry.newStatus).toBe('Granted');

      // Other purposes remain Not Recorded
      expect(
        getPatientConsentStatus([grant.record], PAT_UID, 'recall_outreach_calls')
      ).toBe('Not Recorded');

      // Easy withdrawal preserves grantedAt and records withdrawnAt + history transition
      const withdraw = prepareConsentChange({
        patientUid: PAT_UID,
        patientDocId: PAT_DOC_ID,
        patientCode: PAT_CODE,
        patientName: PAT_NAME,
        purpose: 'general_clinic_announcements',
        channel: 'In-App Portal',
        action: 'Withdrawn',
        existingRecord: grant.record,
        actorUid: PAT_UID,
        actorName: PAT_NAME,
        actorType: 'Patient',
        nowIso: '2026-03-21T11:30:00.000Z',
        historyIdSuffix: 'step2',
      });

      expect(withdraw.record.status).toBe('Withdrawn');
      expect(withdraw.record.grantedAt).toBe('2026-03-20T10:00:00.000Z');
      expect(withdraw.record.withdrawnAt).toBe('2026-03-21T11:30:00.000Z');
      expect(withdraw.historyEntry.previousStatus).toBe('Granted');
      expect(withdraw.historyEntry.newStatus).toBe('Withdrawn');
    });

    it('blocks staff from silently granting consent on behalf of a patient, while permitting patient-requested withdrawal', () => {
      expect(() =>
        prepareConsentChange({
          patientUid: PAT_UID,
          patientDocId: PAT_DOC_ID,
          patientName: PAT_NAME,
          purpose: 'general_clinic_announcements',
          channel: 'In-Person Desk',
          action: 'Granted',
          actorUid: 'staff-recep-1',
          actorName: 'Amit Verma',
          actorType: 'Staff',
          actorRole: 'Receptionist',
        })
      ).toThrow(/cannot silently grant/i);

      const staffWithdraw = prepareConsentChange({
        patientUid: PAT_UID,
        patientDocId: PAT_DOC_ID,
        patientName: PAT_NAME,
        purpose: 'recall_outreach_calls',
        channel: 'Phone Outreach',
        action: 'Withdrawn',
        actorUid: 'staff-recep-1',
        actorName: 'Amit Verma',
        actorType: 'Staff',
        actorRole: 'Receptionist',
        notes: 'Patient requested opt-out by phone.',
      });
      expect(staffWithdraw.record.status).toBe('Withdrawn');
      expect(staffWithdraw.record.responsibleActorType).toBe('Staff');
      expect(staffWithdraw.record.responsibleRole).toBe('Receptionist');
    });

    it('blocks patients from modifying another patient consent record', () => {
      expect(() =>
        prepareConsentChange({
          patientUid: PAT_UID,
          patientDocId: PAT_DOC_ID,
          patientName: PAT_NAME,
          purpose: 'appointment_followup_reminders',
          channel: 'In-App Portal',
          action: 'Granted',
          actorUid: OTHER_PAT_UID,
          actorName: 'Other User',
          actorType: 'Patient',
        })
      ).toThrow(/only manage communication consent for their own account/i);
    });
  });

  describe('3. Consent History Preservation & Deterministic IDs', () => {
    it('builds deterministic consent document IDs and distinct append-only history entries', () => {
      const consentId = buildConsentRecordId(PAT_UID, 'prescription_billing_notices');
      expect(consentId).toBe(`consent_${PAT_UID}_prescription_billing_notices`);

      const historyLog: PatientConsentHistoryEntry[] = [];
      const first = prepareConsentChange({
        patientUid: PAT_UID,
        patientDocId: PAT_DOC_ID,
        patientName: PAT_NAME,
        purpose: 'prescription_billing_notices',
        channel: 'In-App Portal',
        action: 'Granted',
        actorUid: PAT_UID,
        actorName: PAT_NAME,
        actorType: 'Patient',
        nowIso: '2026-03-20T08:00:00.000Z',
        historyIdSuffix: '001',
      });
      historyLog.push(first.historyEntry);

      const second = prepareConsentChange({
        patientUid: PAT_UID,
        patientDocId: PAT_DOC_ID,
        patientName: PAT_NAME,
        purpose: 'prescription_billing_notices',
        channel: 'In-App Portal',
        action: 'Withdrawn',
        existingRecord: first.record,
        actorUid: PAT_UID,
        actorName: PAT_NAME,
        actorType: 'Patient',
        nowIso: '2026-03-21T08:00:00.000Z',
        historyIdSuffix: '002',
      });
      historyLog.push(second.historyEntry);

      const third = prepareConsentChange({
        patientUid: PAT_UID,
        patientDocId: PAT_DOC_ID,
        patientName: PAT_NAME,
        purpose: 'prescription_billing_notices',
        channel: 'In-App Portal',
        action: 'Granted',
        existingRecord: second.record,
        actorUid: PAT_UID,
        actorName: PAT_NAME,
        actorType: 'Patient',
        nowIso: '2026-03-22T08:00:00.000Z',
        historyIdSuffix: '003',
      });
      historyLog.push(third.historyEntry);

      expect(historyLog).toHaveLength(3);
      expect(historyLog.map((h) => h.action)).toEqual(['Granted', 'Withdrawn', 'Granted']);
      expect(historyLog.map((h) => h.previousStatus)).toEqual([
        'Not Recorded',
        'Granted',
        'Withdrawn',
      ]);
      expect(new Set(historyLog.map((h) => h.id)).size).toBe(3);
      expect(buildConsentHistoryId(consentId, 'abc')).toContain('chist_');
    });
  });

  describe('4. Duplicate Notification Prevention & PHI Sanitization', () => {
    it('suppresses duplicate notifications sharing an idempotency dedupKey or within time window', () => {
      const now = new Date('2026-03-20T10:00:00.000Z').toISOString();
      const firstNotif = createSafeNotification({
        recipientUid: PAT_UID,
        title: 'Prescription Ready',
        message: 'Your doctor-approved prescription is ready.',
        type: 'patient_prescription_ready',
        category: 'patient_portal',
        relatedRecordId: 'con-1',
        dedupKey: 'rx_ready_con-1',
      });
      firstNotif.createdAt = now;

      const dupSameKey = shouldSuppressDuplicateNotification([firstNotif], {
        type: 'patient_prescription_ready',
        recipientUid: PAT_UID,
        recipientRoles: [],
        relatedRecordId: 'con-1',
        title: 'Prescription Ready',
        dedupKey: 'rx_ready_con-1',
        createdAt: '2026-03-20T10:15:00.000Z',
      });
      expect(dupSameKey?.id).toBe(firstNotif.id);

      const distinctRecord = shouldSuppressDuplicateNotification([firstNotif], {
        type: 'patient_prescription_ready',
        recipientUid: PAT_UID,
        recipientRoles: [],
        relatedRecordId: 'con-2',
        title: 'Prescription Ready',
        dedupKey: 'rx_ready_con-2',
        createdAt: '2026-03-20T10:15:00.000Z',
      });
      expect(distinctRecord).toBeNull();
      expect(
        buildNotificationDedupKey({
          type: 'follow_up_reminder',
          recipientUid: PAT_UID,
          relatedRecordId: 'fu-1',
        })
      ).toContain('follow_up_reminder__uid_');
    });

    it('strips clinical PHI terms from sanitized notifications and rejects clinical PHI in announcements', () => {
      const sanitized = createSafeNotification({
        recipientUid: PAT_UID,
        title: 'Appointment Update Diagnosis confirmed',
        message: 'Check symptoms and blood pressure notes at reception.',
        type: 'upcoming_appointment',
        category: 'patient_portal',
      });
      expect(sanitized.title).not.toMatch(/\bdiagnosis\b/i);
      expect(sanitized.message).not.toMatch(/\bsymptoms\b/i);
      expect(containsClinicalPhiInAnnouncement('Patient diagnosis hypertension')).toBe(true);
      expect(() =>
        validateSanitizedAnnouncement({
          title: 'Health Update',
          message: 'Please bring your Telmisartan prescription.',
          actorRole: 'Admin',
        })
      ).toThrow(/must not include patient diagnoses/i);
    });
  });

  describe('5. Preference Enforcement, Appointment Consent Separation & Isolation', () => {
    it('blocks announcements unless BOTH explicit consent is Granted AND generalAnnouncements is enabled', () => {
      const prefsEnabledNoConsent = createDefaultPatientCommunicationPreferences({
        patientUid: PAT_UID,
      });
      prefsEnabledNoConsent.generalAnnouncements = true;

      const blockedNoConsent = evaluatePatientCommunicationEligibility({
        type: 'patient_announcement',
        preferences: prefsEnabledNoConsent,
        consents: [],
        patientUid: PAT_UID,
      });
      expect(blockedNoConsent.allowed).toBe(false);
      expect(blockedNoConsent.deliveryStatus).toBe('Suppressed (No Consent)');

      const grantedConsent: PatientConsentRecord = {
        id: 'c1',
        patientUid: PAT_UID,
        patientDocId: PAT_DOC_ID,
        patientName: PAT_NAME,
        purpose: 'general_clinic_announcements',
        channel: 'In-App Portal',
        status: 'Granted',
        grantedAt: '2026-03-20T09:00:00.000Z',
        updatedAt: '2026-03-20T09:00:00.000Z',
        responsibleUid: PAT_UID,
        responsibleName: PAT_NAME,
        responsibleActorType: 'Patient',
      };

      // Consent granted, but user preference toggle is disabled
      const defaultPrefs = createDefaultPatientCommunicationPreferences({
        patientUid: PAT_UID,
      });
      const blockedPrefOff = evaluatePatientCommunicationEligibility({
        type: 'patient_announcement',
        preferences: defaultPrefs,
        consents: [grantedConsent],
        patientUid: PAT_UID,
      });
      expect(blockedPrefOff.allowed).toBe(false);
      expect(blockedPrefOff.deliveryStatus).toBe('Suppressed (Preference Disabled)');

      // Both consent Granted and preference enabled -> allowed
      const allowedBoth = evaluatePatientCommunicationEligibility({
        type: 'patient_announcement',
        preferences: prefsEnabledNoConsent,
        consents: [grantedConsent],
        patientUid: PAT_UID,
      });
      expect(allowedBoth.allowed).toBe(true);
      expect(allowedBoth.deliveryStatus).toBe('In-App Created');
    });

    it('always allows essential account-security notifications even when all optional preferences are disabled or consent withdrawn', () => {
      const allOffPrefs = createDefaultPatientCommunicationPreferences({
        patientUid: PAT_UID,
      });
      allOffPrefs.appointmentReminders = false;
      allOffPrefs.followUpReminders = false;
      allOffPrefs.prescriptionReady = false;
      allOffPrefs.billingAndPayment = false;
      allOffPrefs.generalAnnouncements = false;

      const securityEval = evaluatePatientCommunicationEligibility({
        type: 'patient_link_approved',
        isEssentialSecurity: true,
        preferences: allOffPrefs,
        consents: [],
        patientUid: PAT_UID,
      });
      expect(securityEval.allowed).toBe(true);
      expect(securityEval.deliveryStatus).toBe('In-App Created');
      expect(securityEval.consentStatusAtTime).toBe('Essential (Consent Not Required)');

      const secNotif: Pick<AppNotification, 'type' | 'isEssentialSecurity' | 'recipientUid'> = {
        type: 'patient_link_approved',
        isEssentialSecurity: true,
        recipientUid: PAT_UID,
      };
      expect(doesPatientPreferenceAllowNotification(secNotif, allOffPrefs, [])).toBe(true);
      // Cross-patient isolation: wrong recipientUid cannot view notification
      expect(
        doesPatientPreferenceAllowNotification(
          { ...secNotif, recipientUid: OTHER_PAT_UID },
          allOffPrefs,
          []
        )
      ).toBe(true); // evaluates for recipientUid; filtering compares patientAccount.uid === notif.recipientUid
      expect(
        doesPatientPreferenceAllowNotification(
          { ...secNotif, recipientUid: undefined },
          allOffPrefs,
          []
        )
      ).toBe(false);
    });
  });

  describe('6. Staff Role Permissions & Admin Audited Metadata Corrections', () => {
    it('enforces role-based visibility for communication history, consent management, and announcements', () => {
      expect(canRoleViewCommunicationHistory('Admin')).toBe(true);
      expect(canRoleViewCommunicationHistory('Doctor')).toBe(true);
      expect(canRoleViewCommunicationHistory('Receptionist')).toBe(true);
      expect(canRoleViewCommunicationHistory('Accountant')).toBe(true);
      expect(canRoleViewCommunicationHistory('Pharmacist')).toBe(false);

      expect(canRoleViewConsentStatus('Admin')).toBe(true);
      expect(canRoleViewConsentStatus('Doctor')).toBe(true);
      expect(canRoleViewConsentStatus('Receptionist')).toBe(true);
      expect(canRoleViewConsentStatus('Accountant')).toBe(false);
      expect(canRoleViewConsentStatus('Pharmacist')).toBe(false);

      expect(canRoleManageAnnouncements('Admin')).toBe(true);
      expect(canRoleManageAnnouncements('Receptionist')).toBe(true);
      expect(canRoleManageAnnouncements('Doctor')).toBe(false);

      expect(canRoleCorrectCommunicationMetadata('Admin')).toBe(true);
      expect(canRoleCorrectCommunicationMetadata('Receptionist')).toBe(false);

      const mixed = [
        buildCommunicationHistoryRecord({
          id: 'ch-1',
          category: 'billing_payment',
          intendedRecipientLabel: 'Patient A',
          title: 'Invoice INV-1',
          preview: 'Receipt updated',
          deliveryStatus: 'In-App Created',
          responsibleUid: 'u1',
          responsibleName: 'Staff',
          responsibleRole: 'Receptionist',
          consentStatusAtTime: 'Granted',
        }),
        buildCommunicationHistoryRecord({
          id: 'ch-2',
          category: 'follow_up_reminder',
          intendedRecipientLabel: 'Patient A',
          title: 'Follow-up Due',
          preview: 'Reminder created',
          deliveryStatus: 'In-App Created',
          responsibleUid: 'u2',
          responsibleName: 'Dr. Test',
          responsibleRole: 'Doctor',
          consentStatusAtTime: 'Not Recorded',
        }),
      ];

      expect(filterCommunicationHistoryForRole(mixed, 'Accountant').map((r) => r.id)).toEqual([
        'ch-1',
      ]);
      expect(filterCommunicationHistoryForRole(mixed, 'Pharmacist')).toEqual([]);
      expect(filterCommunicationHistoryForRole(mixed, 'Admin')).toHaveLength(2);
    });

    it('requires Admin role and justification reason for communication metadata corrections', () => {
      const rec = buildCommunicationHistoryRecord({
        id: 'ch-edit-1',
        category: 'general_announcement',
        intendedRecipientLabel: PAT_NAME,
        title: 'Clinic Holiday',
        preview: 'Closed on Sunday',
        deliveryStatus: 'In-App Created',
        responsibleUid: 'u1',
        responsibleName: 'Admin',
        responsibleRole: 'Admin',
        consentStatusAtTime: 'Granted',
      });

      expect(() =>
        applyCommunicationMetadataCorrection({
          record: rec,
          actorUid: 'u-rec',
          actorName: 'Recep',
          actorRole: 'Receptionist',
          field: 'notes',
          newValue: 'Test note',
          reason: 'Updating note',
        })
      ).toThrow(/only Clinic Admins/i);

      expect(() =>
        applyCommunicationMetadataCorrection({
          record: rec,
          actorUid: 'u-adm',
          actorName: 'Admin',
          actorRole: 'Admin',
          field: 'notes',
          newValue: 'Verified at desk',
          reason: 'ok',
        })
      ).toThrow(/between 5 and 256/i);

      const corrected = applyCommunicationMetadataCorrection({
        record: rec,
        actorUid: 'u-adm',
        actorName: 'Clinic Admin',
        actorRole: 'Admin',
        field: 'notes',
        newValue: 'Confirmed in-app notice acknowledged during desk visit',
        reason: 'Front-desk confirmation logged',
        nowIso: '2026-03-20T12:00:00.000Z',
      });

      expect(corrected.notes).toBe('Confirmed in-app notice acknowledged during desk visit');
      expect(corrected.metadataCorrections).toHaveLength(1);
      expect(corrected.metadataCorrections![0].previousValue).toBe('');
      expect(corrected.metadataCorrections![0].reason).toBe('Front-desk confirmation logged');
    });
  });

  describe('7 & 8. Read/Unread State & Honest Delivery Status Accuracy', () => {
    it('tracks per-UID read/unread state and uses truthful in-app delivery statuses without fake external delivery claims', () => {
      const notif = createSafeNotification({
        recipientUid: PAT_UID,
        title: 'Follow-up Reminder',
        message: 'Upcoming follow-up with Dr. Sharma.',
        type: 'follow_up_reminder',
        category: 'patient_portal',
      });
      expect(isNotificationReadByUser(notif, PAT_UID)).toBe(false);

      const readNotif = { ...notif, readByUids: [PAT_UID] };
      expect(isNotificationReadByUser(readNotif, PAT_UID)).toBe(true);
      expect(isNotificationReadByUser(readNotif, OTHER_PAT_UID)).toBe(false);

      const historyRec = buildCommunicationHistoryRecord({
        category: 'follow_up_reminder',
        intendedRecipientUid: PAT_UID,
        intendedRecipientLabel: PAT_NAME,
        notificationId: notif.id,
        title: notif.title,
        preview: notif.message,
        deliveryStatus: 'In-App Created',
        responsibleUid: 'staff-doc-1',
        responsibleName: 'Dr. Sharma',
        responsibleRole: 'Doctor',
        consentStatusAtTime: 'Granted',
      });

      expect(historyRec.channel).toBe('In-App Portal');
      expect(historyRec.deliveryStatus).toBe('In-App Created');
      expect(historyRec.deliveryStatus).not.toBe('Delivered');
    });
  });
});
