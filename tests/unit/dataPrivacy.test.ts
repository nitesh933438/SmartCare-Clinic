/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import {
  CONSENT_PURPOSE_CATALOG,
} from '../../src/lib/communicationConsent';
import {
  PrivacyActorContext,
  addPrivacyIncidentInvestigationNote,
  canActorAccessPrivacyBranch,
  canApproveDataDisclosures,
  canManageRetentionGovernance,
  canPatientAccessPrivacyRecord,
  canReviewDataRequests,
  canViewPrivacyModule,
  computeDataPrivacyDashboardSummary,
  createDataExportDisclosure,
  createDefaultPatientPrivacyPreferences,
  createPatientDataAccessRequest,
  decideDataExportDisclosure,
  isPrivacyAuthorizedStaff,
  placeRetentionHold,
  projectPrivacyIncidentForActor,
  recordPurposeBasedConsentDecision,
  recordRetentionReviewDecision,
  releaseRetentionHold,
  reportPrivacyIncident,
  sanitizePrivacyAuditPayload,
  saveVersionedRetentionPolicy,
  transitionPatientDataRequest,
  transitionPrivacyIncidentStatus,
  updatePatientPrivacyPreferences,
  validatePrivateDisclosureFileKey,
  verifyPatientDataRequestIdentity,
} from '../../src/lib/dataPrivacy';

const adminActor: PrivacyActorContext = {
  uid: 'usr-admin-1',
  name: 'Clinic Privacy Admin',
  actorType: 'Staff',
  role: 'Admin',
  status: 'active',
  branchId: 'branch-main',
  privacyAuthorized: true,
};

const privacyReviewerDoctor: PrivacyActorContext = {
  uid: 'usr-doc-priv',
  name: 'Dr. Privacy Reviewer',
  actorType: 'Staff',
  role: 'Doctor',
  status: 'active',
  branchId: 'branch-main',
  privacyAuthorized: true,
};

const doctorBranchMain: PrivacyActorContext = {
  uid: 'usr-doc-1',
  name: 'Dr. Main',
  actorType: 'Staff',
  role: 'Doctor',
  status: 'active',
  branchId: 'branch-main',
  privacyAuthorized: false,
};

const receptionistBranchMain: PrivacyActorContext = {
  uid: 'usr-rec-1',
  name: 'Reception Main',
  actorType: 'Staff',
  role: 'Receptionist',
  status: 'active',
  branchId: 'branch-main',
  privacyAuthorized: false,
};

const doctorBranchTwo: PrivacyActorContext = {
  uid: 'usr-doc-2',
  name: 'Dr. Branch Two',
  actorType: 'Staff',
  role: 'Doctor',
  status: 'active',
  branchId: 'branch-north',
  privacyAuthorized: false,
};

const pharmacistActor: PrivacyActorContext = {
  uid: 'usr-pharm-1',
  name: 'Pharmacist One',
  actorType: 'Staff',
  role: 'Pharmacist',
  status: 'active',
  branchId: 'branch-main',
};

const accountantActor: PrivacyActorContext = {
  uid: 'usr-acct-1',
  name: 'Accountant One',
  actorType: 'Staff',
  role: 'Accountant',
  status: 'active',
  branchId: 'branch-main',
};

const inactiveAdminActor: PrivacyActorContext = {
  uid: 'usr-admin-off',
  name: 'Suspended Admin',
  actorType: 'Staff',
  role: 'Admin',
  status: 'suspended',
  branchId: 'branch-main',
  privacyAuthorized: true,
};

const patientA: PrivacyActorContext = {
  uid: 'pt-uid-a',
  name: 'Fictional Patient A',
  actorType: 'Patient',
  status: 'active',
  patientDocId: 'pat-fict-a',
  patientCode: 'SC-FICT-001',
};

const patientB: PrivacyActorContext = {
  uid: 'pt-uid-b',
  name: 'Fictional Patient B',
  actorType: 'Patient',
  status: 'active',
  patientDocId: 'pat-fict-b',
  patientCode: 'SC-FICT-002',
};

describe('Phase 71 - Clinic Data Privacy, Consent & Data Protection', () => {
  it('1. enforces centralized preference defaults, blocks staff silent external sharing, and keeps append-only history', () => {
    const defaults = createDefaultPatientPrivacyPreferences({
      patientUid: patientA.uid,
      patientDocId: patientA.patientDocId!,
      patientCode: patientA.patientCode,
      branchId: 'branch-main',
      actorName: patientA.name,
      nowIso: '2026-04-01T10:00:00.000Z',
    });

    expect(defaults.externalProviderSharing).toBe(false);
    expect(defaults.accountSecurityAlertsLocked).toBe(true);
    expect(defaults.communicationChannels.smsUpdates).toBe(false);
    expect(defaults.history).toHaveLength(1);

    // Staff cannot silently enable externalProviderSharing
    expect(() =>
      updatePatientPrivacyPreferences({
        existing: defaults,
        patientUid: patientA.uid,
        patientDocId: patientA.patientDocId!,
        branchId: 'branch-main',
        actor: receptionistBranchMain,
        source: 'Reception Desk',
        externalProviderSharing: true,
      })
    ).toThrow(/cannot silently enable external provider data sharing/i);

    // Patient self-service opt-in succeeds and appends immutable snapshot
    const v2 = updatePatientPrivacyPreferences({
      existing: defaults,
      patientUid: patientA.uid,
      patientDocId: patientA.patientDocId!,
      branchId: 'branch-main',
      actor: patientA,
      source: 'Patient Portal',
      reason: 'Patient opted in for specialist sharing',
      externalProviderSharing: true,
      communicationChannels: { smsUpdates: true },
      nowIso: '2026-04-02T11:00:00.000Z',
    });

    expect(v2.currentVersion).toBe(2);
    expect(v2.externalProviderSharing).toBe(true);
    expect(v2.history).toHaveLength(2);
    expect(v2.history[0].version).toBe(1);
    expect(v2.history[0].externalProviderSharing).toBe(false);
    expect(v2.history[1].version).toBe(2);
  });

  it('2. manages unbundled purpose-based consents, requires staff withdrawal reason, and preserves emergency care', () => {
    expect(CONSENT_PURPOSE_CATALOG.length).toBe(11);
    expect(CONSENT_PURPOSE_CATALOG.some((c) => c.purpose === 'telemedicine_participation')).toBe(true);
    expect(CONSENT_PURPOSE_CATALOG.some((c) => c.purpose === 'external_record_sharing')).toBe(true);
    expect(CONSENT_PURPOSE_CATALOG.some((c) => c.purpose === 'community_outreach_events')).toBe(true);

    // Staff withdrawal without reason is rejected
    expect(() =>
      recordPurposeBasedConsentDecision({
        patientUid: patientA.uid,
        patientDocId: patientA.patientDocId!,
        patientCode: patientA.patientCode,
        patientName: patientA.name,
        purpose: 'telemedicine_participation',
        channel: 'In-App Portal',
        action: 'Withdrawn',
        actor: receptionistBranchMain,
        source: 'Reception Desk',
        withdrawalReason: '',
      })
    ).toThrow(/must include a clear patient-requested reason/i);

    // Patient grant + withdrawal preserves care continuity
    const granted = recordPurposeBasedConsentDecision({
      patientUid: patientA.uid,
      patientDocId: patientA.patientDocId!,
      patientCode: patientA.patientCode,
      patientName: patientA.name,
      purpose: 'telemedicine_participation',
      channel: 'In-App Portal',
      action: 'Granted',
      actor: patientA,
      source: 'Patient Portal',
      nowIso: '2026-04-02T09:00:00.000Z',
    });
    expect(granted.record.version).toBe(1);
    expect(granted.record.doesNotBlockEmergencyCare).toBe(true);

    const withdrawn = recordPurposeBasedConsentDecision({
      patientUid: patientA.uid,
      patientDocId: patientA.patientDocId!,
      patientCode: patientA.patientCode,
      patientName: patientA.name,
      purpose: 'telemedicine_participation',
      channel: 'In-App Portal',
      action: 'Withdrawn',
      existingRecord: granted.record,
      actor: receptionistBranchMain,
      source: 'Reception Desk',
      withdrawalReason: 'Patient prefers in-person visits only',
      nowIso: '2026-04-03T09:00:00.000Z',
    });

    expect(withdrawn.record.version).toBe(2);
    expect(withdrawn.record.legalRetentionUnaffected).toBe(true);
    expect(withdrawn.careContinuityImpact.blocksEmergencyCare).toBe(false);
    expect(withdrawn.careContinuityImpact.preventsLegallyRequiredClinicalRetention).toBe(false);
  });

  it('3. enforces patient own-record scoping and cross-patient isolation', () => {
    expect(canPatientAccessPrivacyRecord(patientA, patientA.uid, patientA.patientDocId)).toBe(true);
    expect(canPatientAccessPrivacyRecord(patientA, patientB.uid, patientB.patientDocId)).toBe(false);

    expect(() =>
      createPatientDataAccessRequest({
        patientUid: patientB.uid,
        patientDocId: patientB.patientDocId!,
        patientLabel: 'Patient SC-FICT-002',
        branchId: 'branch-main',
        requestType: 'record_copy',
        requestedCategories: ['Consultations'],
        description: 'Attempt cross-patient record export request',
        actor: patientA,
      })
    ).toThrow(/only submit data requests for their own record/i);
  });

  it('4. enforces branch isolation for staff workflows while permitting Admin clinic-wide scope', () => {
    expect(canActorAccessPrivacyBranch(doctorBranchTwo, 'branch-main')).toBe(false);
    expect(canActorAccessPrivacyBranch(doctorBranchTwo, 'branch-north')).toBe(true);
    expect(canActorAccessPrivacyBranch(adminActor, 'branch-north')).toBe(true);

    expect(() =>
      createPatientDataAccessRequest({
        patientUid: patientA.uid,
        patientDocId: patientA.patientDocId!,
        patientLabel: 'Patient SC-FICT-001',
        branchId: 'branch-main',
        requestType: 'data_categories_review',
        requestedCategories: ['Demographics'],
        description: 'Cross-branch desk intake attempt should fail',
        actor: doctorBranchTwo,
      })
    ).toThrow(/cross-branch/i);
  });

  it('5. blocks duplicate active data access requests of the same type and sets SLA deadlines', () => {
    const first = createPatientDataAccessRequest({
      patientUid: patientA.uid,
      patientDocId: patientA.patientDocId!,
      patientCode: patientA.patientCode,
      patientLabel: 'Patient SC-FICT-001',
      branchId: 'branch-main',
      requestType: 'record_copy',
      requestedCategories: ['Consultations'],
      description: 'Requesting electronic copy of consultation summaries',
      actor: patientA,
      existingRequests: [],
      nowIso: '2026-04-01T10:00:00.000Z',
    });

    expect(first.targetDeadlineDate).toBe('2026-05-01');
    expect(first.identityVerificationStatus).toBe('Verified Portal Session');

    expect(() =>
      createPatientDataAccessRequest({
        patientUid: patientA.uid,
        patientDocId: patientA.patientDocId!,
        patientCode: patientA.patientCode,
        patientLabel: 'Patient SC-FICT-001',
        branchId: 'branch-main',
        requestType: 'record_copy',
        requestedCategories: ['Lab Reports'],
        description: 'Second duplicate active request should be blocked',
        actor: patientA,
        existingRequests: [first],
      })
    ).toThrow(/duplicate active request blocked/i);
  });

  it('6. enforces identity verification before approving or fulfilling a desk data request', () => {
    const deskReq = createPatientDataAccessRequest({
      patientUid: patientA.uid,
      patientDocId: patientA.patientDocId!,
      patientCode: patientA.patientCode,
      patientLabel: 'Patient SC-FICT-001',
      branchId: 'branch-main',
      requestType: 'record_copy',
      requestedCategories: ['Consultations'],
      description: 'Desk walk-in request for clinic record copy',
      actor: receptionistBranchMain,
    });
    expect(deskReq.identityVerificationStatus).toBe('Pending Verification');

    expect(() =>
      transitionPatientDataRequest({
        request: deskReq,
        newStatus: 'Approved',
        actor: adminActor,
      })
    ).toThrow(/identity verification is required/i);

    const verified = verifyPatientDataRequestIdentity({
      request: deskReq,
      verificationStatus: 'Verified In-Person',
      actor: receptionistBranchMain,
      note: 'Checked clinic registration card at desk',
    });

    const approved = transitionPatientDataRequest({
      request: verified,
      newStatus: 'Approved',
      actor: adminActor,
      reviewNotes: 'Approved after identity check',
    });
    expect(approved.status).toBe('Approved');
    expect(approved.decisionHistory.length).toBe(3);
  });

  it('7. requires Doctor role or addendum reference for clinical clarification requests', () => {
    const clinicalReq = createPatientDataAccessRequest({
      patientUid: patientA.uid,
      patientDocId: patientA.patientDocId!,
      patientCode: patientA.patientCode,
      patientLabel: 'Patient SC-FICT-001',
      branchId: 'branch-main',
      requestType: 'clinical_correction_clarification',
      requestedCategories: ['Consultations'],
      description: 'Clarify duration noted in consultation visit record',
      actor: patientA,
    });

    expect(() =>
      transitionPatientDataRequest({
        request: clinicalReq,
        newStatus: 'Approved',
        actor: adminActor,
        reviewNotes: 'Trying to approve clinical change without addendum ref',
      })
    ).toThrow(/doctor-authorized clinical addendum reference/i);

    const doctorApproved = transitionPatientDataRequest({
      request: clinicalReq,
      newStatus: 'Approved',
      actor: doctorBranchMain,
      doctorAmendmentRefId: 'ADD-CON-2026-009',
      reviewNotes: 'Doctor verified addendum appended without altering original record',
    });
    expect(doctorApproved.doctorAmendmentRefId).toBe('ADD-CON-2026-009');
  });

  it('8. enforces disclosure approval gates and rejects public URLs in private storage keys', () => {
    expect(() => validatePrivateDisclosureFileKey('https://public.example.com/file.pdf')).toThrow(
      /public HTTP\/URL links are forbidden/i
    );
    expect(() => validatePrivateDisclosureFileKey('private/../secret.pdf')).toThrow(
      /Invalid private storage key/i
    );

    const disclosure = createDataExportDisclosure({
      patientDocId: patientA.patientDocId!,
      patientCode: patientA.patientCode,
      patientUid: patientA.uid,
      branchId: 'branch-main',
      dataCategoriesShared: ['Consultation Summary'],
      disclosurePurpose: 'Patient Access Request',
      authorizedRequesterName: 'Fictional Patient A',
      recipientCategory: 'Patient',
      recipientLabel: 'Self Portal Pickup',
      consentOrLegalBasisRef: 'DAR-2026-9001',
      privateFileKey: 'private/exports/pat-fict-a/summary.pdf',
      actor: receptionistBranchMain,
    });
    expect(disclosure.approvalStatus).toBe('Pending Approval');

    // Receptionist cannot approve or disclose
    expect(() =>
      decideDataExportDisclosure({
        disclosure,
        nextStatus: 'Approved',
        actor: receptionistBranchMain,
      })
    ).toThrow(/Access denied/i);

    // Cannot jump straight to Disclosed before Approval
    expect(() =>
      decideDataExportDisclosure({
        disclosure,
        nextStatus: 'Disclosed',
        actor: privacyReviewerDoctor,
      })
    ).toThrow(/must be Approved before marking it Disclosed/i);

    const approved = decideDataExportDisclosure({
      disclosure,
      nextStatus: 'Approved',
      actor: privacyReviewerDoctor,
      note: 'Verified consent and private storage key',
    });
    const disclosed = decideDataExportDisclosure({
      disclosure: approved,
      nextStatus: 'Disclosed',
      actor: adminActor,
      note: 'Released via private portal download',
    });
    expect(disclosed.approvalStatus).toBe('Disclosed');
    expect(disclosed.history).toHaveLength(3);
  });

  it('9. enforces retention legal-review defaults, disables auto-deletion, and blocks archiving under active holds', () => {
    const policy = saveVersionedRetentionPolicy({
      policyName: 'Fictional Outpatient Consultation Retention',
      recordCategory: 'Consultations & Clinical Notes',
      branchId: 'all',
      retentionPeriodDays: 3650,
      changeReason: 'Initial clinic baseline schedule',
      actor: adminActor,
    });
    expect(policy.legalReviewStatus).toBe('Pending Qualified Legal Review');
    expect(policy.noAutoDeletionNotice).toBe(true);
    expect(policy.currentVersion).toBe(1);

    const v2Policy = saveVersionedRetentionPolicy({
      existing: policy,
      policyName: policy.policyName,
      recordCategory: policy.recordCategory,
      branchId: 'all',
      retentionPeriodDays: 3655,
      changeReason: 'Leap year schedule adjustment',
      actor: privacyReviewerDoctor,
    });
    expect(v2Policy.currentVersion).toBe(2);
    expect(v2Policy.versionHistory).toHaveLength(2);

    const hold = placeRetentionHold({
      branchId: 'branch-main',
      recordCategory: 'Consultations & Clinical Notes',
      targetRecordId: 'con-fict-101',
      patientDocId: patientA.patientDocId,
      holdType: 'Clinical Hold',
      reason: 'Ongoing specialist morbidity review requires preserving original record',
      actor: doctorBranchMain,
    });

    expect(() =>
      recordRetentionReviewDecision({
        policy: v2Policy,
        targetRecordId: 'con-fict-101',
        patientDocId: patientA.patientDocId,
        branchId: 'branch-main',
        outcome: 'Archive (Non-Destructive)',
        rationale: 'Attempt archive during active clinical hold',
        activeHolds: [hold],
        actor: adminActor,
      })
    ).toThrow(/Active Clinical Hold/i);

    const holdAppliedDecision = recordRetentionReviewDecision({
      policy: v2Policy,
      targetRecordId: 'con-fict-101',
      patientDocId: patientA.patientDocId,
      branchId: 'branch-main',
      outcome: 'Retain Active',
      rationale: 'Deferred disposition because clinical hold is active',
      activeHolds: [hold],
      actor: adminActor,
    });
    expect(holdAppliedDecision.outcome).toBe('Hold Applied');
    expect(holdAppliedDecision.blockedByHoldId).toBe(hold.id);

    const released = releaseRetentionHold({
      hold,
      releaseReason: 'Review closed by department lead',
      actor: adminActor,
    });
    expect(released.status).toBe('Released');
  });

  it('10. enforces privacy incident lifecycle, closure summary, no auto-regulatory notice, and confidential notes projection', () => {
    const incident = reportPrivacyIncident({
      title: 'Misdirected Printed Summary',
      category: 'Wrong Recipient or Branch',
      severity: 'medium',
      branchId: 'branch-main',
      safeSummary: 'Summary handout retrieved immediately before leaving reception.',
      affectedRecordRefs: ['SC-FICT-001'],
      discoveryTimestamp: '2026-04-04T09:15:00.000Z',
      actor: receptionistBranchMain,
    });
    expect(incident.noAutoRegulatoryNotificationNotice).toBe(true);
    expect(incident.status).toBe('Reported');

    // Non-authorized staff cannot investigate or close
    expect(() =>
      transitionPrivacyIncidentStatus({
        incident,
        newStatus: 'Closed',
        closureSummary: 'Attempt unauthorized closure',
        actor: receptionistBranchMain,
      })
    ).toThrow(/Access denied/i);

    // Closure without minimum summary fails
    expect(() =>
      transitionPrivacyIncidentStatus({
        incident,
        newStatus: 'Closed',
        closureSummary: 'short',
        actor: adminActor,
      })
    ).toThrow(/sanitized closure summary/i);

    const withNote = addPrivacyIncidentInvestigationNote({
      incident,
      actor: privacyReviewerDoctor,
      noteText: 'Confirmed paper document recovered intact inside locked folder.',
    });

    const hiddenForRegularDoctor = projectPrivacyIncidentForActor(withNote, doctorBranchMain);
    const visibleForAdmin = projectPrivacyIncidentForActor(withNote, adminActor);
    expect(hiddenForRegularDoctor.investigationNotes).toHaveLength(0);
    expect(visibleForAdmin.investigationNotes).toHaveLength(1);

    const closed = transitionPrivacyIncidentStatus({
      incident: withNote,
      newStatus: 'Closed',
      closureSummary: 'Document recovered intact; reception handoff checklist reinforced.',
      newContainmentAction: 'Retrieved misdirected print copy immediately',
      newCorrectiveAction: 'Added two-identifier check before folder handoff',
      actor: adminActor,
    });
    expect(closed.status).toBe('Closed');
    expect(closed.containmentActions).toHaveLength(1);
    expect(closed.correctiveActions).toHaveLength(1);
  });

  it('11. enforces least-privilege access matrix across staff roles and inactive accounts', () => {
    expect(isPrivacyAuthorizedStaff(adminActor)).toBe(true);
    expect(isPrivacyAuthorizedStaff(privacyReviewerDoctor)).toBe(true);
    expect(isPrivacyAuthorizedStaff(doctorBranchMain)).toBe(false);
    expect(isPrivacyAuthorizedStaff(inactiveAdminActor)).toBe(false);

    expect(canViewPrivacyModule(doctorBranchMain)).toBe(true);
    expect(canViewPrivacyModule(receptionistBranchMain)).toBe(true);
    expect(canViewPrivacyModule(pharmacistActor)).toBe(false);
    expect(canViewPrivacyModule(accountantActor)).toBe(false);
    expect(canViewPrivacyModule(inactiveAdminActor)).toBe(false);

    expect(canReviewDataRequests(doctorBranchMain)).toBe(true);
    expect(canReviewDataRequests(receptionistBranchMain)).toBe(false);
    expect(canApproveDataDisclosures(doctorBranchMain)).toBe(false);
    expect(canApproveDataDisclosures(privacyReviewerDoctor)).toBe(true);
    expect(canManageRetentionGovernance(doctorBranchMain)).toBe(false);
    expect(canManageRetentionGovernance(adminActor)).toBe(true);
  });

  it('12. redacts PII, credentials, and clinical fields from privacy audit payloads and incident text', () => {
    const cleanAudit = sanitizePrivacyAuditPayload({
      patientCode: 'SC-FICT-001',
      diagnosis: 'Acute condition should be redacted',
      clinicalNotes: 'Sensitive clinical paragraph',
      phone: '9999900000',
      email: 'fictional@example.com',
      apiKey: 'AIzaSyFakeKeyValue1234567890',
    });
    expect(cleanAudit.patientCode).toBe('SC-FICT-001');
    expect(cleanAudit.diagnosis).toBe('[REDACTED_PII]');
    expect(cleanAudit.clinicalNotes).toBe('[REDACTED_PII]');
    expect(cleanAudit.phone).toBe('[REDACTED_PII]');
    expect(cleanAudit.email).toBe('[REDACTED_PII]');
    expect(cleanAudit.apiKey).toBe('[REDACTED_CREDENTIAL]');

    expect(() =>
      reportPrivacyIncident({
        title: 'Bad Incident with Secret',
        category: 'Privacy Account Compromise',
        severity: 'high',
        branchId: 'branch-main',
        safeSummary: 'Leaked Authorization Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9 in log',
        affectedRecordRefs: ['USR-01'],
        discoveryTimestamp: '2026-04-04T10:00:00.000Z',
        actor: adminActor,
      })
    ).toThrow(/raw passwords, tokens, private keys/i);
  });

  it('13. computes zero-PII aggregate dashboard summary filtered by branch scope', () => {
    const openReq = createPatientDataAccessRequest({
      patientUid: patientA.uid,
      patientDocId: patientA.patientDocId!,
      patientLabel: 'Patient SC-FICT-001',
      branchId: 'branch-main',
      requestType: 'record_copy',
      requestedCategories: ['Consultations'],
      description: 'Need visit record copy',
      actor: patientA,
      nowIso: '2026-01-01T10:00:00.000Z',
    });
    const dsc = createDataExportDisclosure({
      patientDocId: patientA.patientDocId!,
      patientCode: patientA.patientCode,
      branchId: 'branch-north',
      dataCategoriesShared: ['Lab Report'],
      disclosurePurpose: 'Diagnostic / Lab Continuity',
      authorizedRequesterName: 'Fictional Patient A',
      recipientCategory: 'Diagnostic Laboratory',
      recipientLabel: 'North Branch Lab',
      consentOrLegalBasisRef: 'CONSENT-LAB-01',
      actor: doctorBranchTwo,
    });
    const summaryMain = computeDataPrivacyDashboardSummary({
      branchScope: 'branch-main',
      consents: [],
      dataRequests: [openReq],
      disclosures: [dsc],
      retentionPolicies: [],
      retentionHolds: [],
      privacyIncidents: [],
      todayDate: '2026-04-05',
    });

    expect(summaryMain.pendingDataRequestsCount).toBe(1);
    expect(summaryMain.overdueDataRequestsCount).toBe(1);
    expect(summaryMain.totalDisclosuresCount).toBe(0);
    expect(JSON.stringify(summaryMain)).not.toContain('Fictional Patient');
  });
});
