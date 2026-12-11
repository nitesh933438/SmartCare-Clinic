/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import {
  StaffCredentialActorContext,
  STAFF_CREDENTIAL_DISCLOSURES,
  DEFAULT_CREDENTIAL_REMINDER_INTERVALS_DAYS,
  assertNoPiiOrSecretsInCredentialText,
  assertStaffCredentialViewAccess,
  canStaffManageCredentials,
  canStaffVerifyCredentials,
  assertCanVerifyStaffCredential,
  canViewConfidentialAttachment,
  maskRegistrationNumber,
  calculateDaysUntilExpiry,
  computeCredentialExpiryStatus,
  validatePrivateCredentialAttachmentRef,
  getCredentialStorageSecurityStatement,
  createStaffCredential,
  updateStaffCredential,
  markCredentialUnderVerification,
  verifyStaffCredential,
  rejectStaffCredential,
  suspendStaffCredential,
  markCredentialExpired,
  archiveStaffCredential,
  assertCannotDeleteVerifiedCredential,
  initiateCredentialRenewal,
  submitCredentialRenewal,
  reviewCredentialRenewal,
  computeStaffCredentialDashboardSummary,
  summarizeStaffProfileCredentials,
  buildCredentialExpiryAlertNotifications,
} from '../../src/lib/staffCredentials';
import { DEFAULT_ROLE_PERMISSIONS } from '../../src/lib/permissions';
import { canStaffAccessBranch } from '../../src/lib/branchIsolation';
import { AppNotification } from '../../src/types/clinic';

describe('Phase 85: Staff Credential, License & Professional Registration Management', () => {
  const adminActor: StaffCredentialActorContext = {
    uid: 'user-admin-1',
    name: 'Clinic Admin',
    role: 'Admin',
    status: 'active',
    branchId: 'branch-main',
    department: 'Administration',
  };

  const doctorA: StaffCredentialActorContext = {
    uid: 'user-doc-1',
    name: 'Dr. Priya Sharma',
    role: 'Doctor',
    status: 'active',
    branchId: 'branch-main',
    department: 'General Medicine',
  };

  const doctorB: StaffCredentialActorContext = {
    uid: 'user-doc-2',
    name: 'Dr. Arjun Verma',
    role: 'Doctor',
    status: 'active',
    branchId: 'branch-north',
    department: 'Pediatrics',
  };

  const pharmacistActor: StaffCredentialActorContext = {
    uid: 'user-pharm-1',
    name: 'Rohan Mehta',
    role: 'Pharmacist',
    status: 'active',
    branchId: 'branch-main',
    department: 'Pharmacy',
  };

  const receptionistActor: StaffCredentialActorContext = {
    uid: 'user-rec-1',
    name: 'Neha Singh',
    role: 'Receptionist',
    status: 'active',
    branchId: 'branch-main',
    department: 'Front Desk',
  };

  const accountantActor: StaffCredentialActorContext = {
    uid: 'user-acc-1',
    name: 'Vikram Rao',
    role: 'Accountant',
    status: 'active',
    branchId: 'branch-main',
    department: 'Finance',
  };

  const patientActor: StaffCredentialActorContext = {
    uid: 'user-pat-1',
    name: 'Patient Portal User',
    role: 'Patient',
    status: 'active',
  };

  it('1. validates PII and secret safeguards and prevents automatic verification on creation', () => {
    expect(() =>
      assertNoPiiOrSecretsInCredentialText('Patient John Doe phone 9876543210', 'Notes')
    ).toThrowError(/Privacy safeguard/);
    expect(() =>
      assertNoPiiOrSecretsInCredentialText('Bearer secret_token_123456', 'Notes')
    ).toThrowError(/Security safeguard/);
    expect(assertNoPiiOrSecretsInCredentialText('MBBS Degree Certificate', 'Title')).toBe(
      'MBBS Degree Certificate'
    );

    const cred = createStaffCredential({
      staffUid: doctorA.uid,
      staffName: doctorA.name,
      staffRole: 'Doctor',
      department: 'General Medicine',
      branchId: 'branch-main',
      credentialType: 'Practice License',
      title: 'State Medical Practice License',
      issuingAuthority: 'State Medical Council',
      registrationOrCertificateNumber: 'SMC-2026-88412',
      stateOrJurisdiction: 'Maharashtra',
      issueDate: '2026-01-01',
      expiryDate: '2027-01-01',
      supportingDocumentRef: 'private/credentials/doc-1/license.pdf',
      supportingDocumentFileName: 'license.pdf',
      actor: doctorA,
      nowIso: '2026-02-01T10:00:00.000Z',
    });

    expect(cred.credentialCode).toMatch(/^CRD-\d{4}-\d{4}$/);
    expect(cred.verificationStatus).toBe('Submitted');
    expect(cred.verifiedAt).toBeUndefined();
    expect(cred.history).toHaveLength(1);
    expect(cred.history[0].newStatus).toBe('Submitted');

    const draft = createStaffCredential({
      staffUid: doctorA.uid,
      staffName: doctorA.name,
      staffRole: 'Doctor',
      department: 'General Medicine',
      credentialType: 'Professional Degree',
      title: 'MBBS Degree',
      issuingAuthority: 'National Health University',
      registrationOrCertificateNumber: 'UNIV-MBBS-4421',
      issueDate: '2018-06-15',
      isPermanent: true,
      initialStatus: 'Draft',
      actor: doctorA,
    });
    expect(draft.verificationStatus).toBe('Draft');
    expect(draft.isPermanent).toBe(true);
    expect(draft.expiryDate).toBeUndefined();
  });

  it('2. manages professional registrations across Doctor and Pharmacist disciplines without external verification claims', () => {
    expect(STAFF_CREDENTIAL_DISCLOSURES.authorityVerificationNotice).toMatch(
      /does NOT assert independent external verification/i
    );

    const pharmaReg = createStaffCredential({
      staffUid: pharmacistActor.uid,
      staffName: pharmacistActor.name,
      staffRole: 'Pharmacist',
      department: 'Pharmacy',
      branchId: 'branch-main',
      credentialType: 'Professional Registration',
      title: 'Registered Pharmacist Council License',
      issuingAuthority: 'State Pharmacy Council',
      registrationOrCertificateNumber: 'PCI-MH-77821',
      stateOrJurisdiction: 'Maharashtra',
      issueDate: '2024-04-01',
      expiryDate: '2028-03-31',
      actor: pharmacistActor,
    });

    expect(pharmaReg.staffRole).toBe('Pharmacist');
    expect(pharmaReg.credentialType).toBe('Professional Registration');
    expect(pharmaReg.stateOrJurisdiction).toBe('Maharashtra');
    expect(pharmaReg.verificationStatus).toBe('Submitted');
  });

  it('3. enforces verification permissions and strict separation of duties (blocks self-verification)', () => {
    const docCred = createStaffCredential({
      staffUid: doctorA.uid,
      staffName: doctorA.name,
      staffRole: 'Doctor',
      department: 'General Medicine',
      credentialType: 'Professional Registration',
      title: 'Medical Council Registration',
      issuingAuthority: 'National Medical Commission',
      registrationOrCertificateNumber: 'NMC-99123',
      issueDate: '2025-01-10',
      expiryDate: '2027-01-10',
      actor: doctorA,
    });

    // Self-verification must be strictly blocked
    expect(canStaffVerifyCredentials(doctorA, docCred)).toBe(false);
    expect(() =>
      verifyStaffCredential({
        credential: docCred,
        verificationMethod: 'State Council Registry Check',
        actor: doctorA,
      })
    ).toThrowError(/Separation of duties/);

    // Receptionist, Accountant, Pharmacist cannot verify Doctor credentials
    expect(canStaffVerifyCredentials(receptionistActor, docCred)).toBe(false);
    expect(canStaffVerifyCredentials(accountantActor, docCred)).toBe(false);
    expect(canStaffVerifyCredentials(pharmacistActor, docCred)).toBe(false);
    expect(() => assertCanVerifyStaffCredential(pharmacistActor, docCred)).toThrowError(
      /Access denied/
    );

    // Another clinical peer (Doctor B) or Admin can verify
    expect(canStaffVerifyCredentials(doctorB, docCred)).toBe(true);
    expect(canStaffVerifyCredentials(adminActor, docCred)).toBe(true);

    const underReview = markCredentialUnderVerification({
      credential: docCred,
      notes: 'Checking council portal registration code.',
      actor: adminActor,
      nowIso: '2026-02-02T09:00:00.000Z',
    });
    expect(underReview.verificationStatus).toBe('Under Verification');

    const verified = verifyStaffCredential({
      credential: underReview,
      verificationMethod: 'State Council Registry Check',
      notes: 'Confirmed active registration status in registry.',
      actor: adminActor,
      nowIso: '2026-02-02T10:00:00.000Z',
    });
    expect(verified.verificationStatus).toBe('Verified');
    expect(verified.verifiedByUid).toBe(adminActor.uid);
    expect(verified.verificationMethod).toBe('State Council Registry Check');
    expect(verified.history).toHaveLength(3);
  });

  it('4. enforces mandatory rejection reason and allows versioned correction & resubmission', () => {
    const docCred = createStaffCredential({
      staffUid: doctorA.uid,
      staffName: doctorA.name,
      staffRole: 'Doctor',
      department: 'General Medicine',
      credentialType: 'Practice License',
      title: 'Practice Permit',
      issuingAuthority: 'State Medical Council',
      registrationOrCertificateNumber: 'SMC-1102',
      issueDate: '2025-01-01',
      expiryDate: '2027-01-01',
      actor: doctorA,
    });

    expect(() =>
      rejectStaffCredential({
        credential: docCred,
        rejectionReason: 'Bad',
        actor: adminActor,
      })
    ).toThrowError(/at least 5 characters/);

    const rejected = rejectStaffCredential({
      credential: docCred,
      rejectionReason: 'Registration seal unclear on scanned copy.',
      actor: adminActor,
    });
    expect(rejected.verificationStatus).toBe('Rejected');
    expect(rejected.rejectionReason).toBe('Registration seal unclear on scanned copy.');

    const resubmitted = updateStaffCredential({
      existing: rejected,
      supportingDocumentRef: 'private/credentials/doc-1/license-clear-v2.pdf',
      supportingDocumentFileName: 'license-clear-v2.pdf',
      notes: 'Uploaded clear scan with seal visible.',
      actor: doctorA,
    });
    expect(resubmitted.verificationStatus).toBe('Submitted');
    expect(resubmitted.history).toHaveLength(3);
  });

  it('5. calculates expiry windows, handles renewals, and refuses automatic license extension', () => {
    const days = calculateDaysUntilExpiry('2026-03-15', '2026-03-01');
    expect(days).toBe(14);

    const cred = verifyStaffCredential({
      credential: createStaffCredential({
        staffUid: doctorA.uid,
        staffName: doctorA.name,
        staffRole: 'Doctor',
        department: 'General Medicine',
        credentialType: 'Practice License',
        title: 'Clinic Practice License',
        issuingAuthority: 'State Council',
        registrationOrCertificateNumber: 'LIC-5501',
        issueDate: '2024-03-15',
        expiryDate: '2026-03-15',
        actor: doctorA,
      }),
      verificationMethod: 'Authority Portal Lookup',
      actor: adminActor,
    });

    expect(computeCredentialExpiryStatus(cred, '2026-03-01')).toBe('Critical Renewal');
    expect(computeCredentialExpiryStatus(cred, '2026-02-01')).toBe('Upcoming Renewal');
    expect(computeCredentialExpiryStatus(cred, '2025-12-25')).toBe('Refresher Window');
    expect(computeCredentialExpiryStatus(cred, '2026-04-01')).toBe('Expired');

    const renewal = initiateCredentialRenewal({
      credential: cred,
      actor: doctorA,
    });
    expect(renewal.status).toBe('Pending Submission');

    const submittedRenewal = submitCredentialRenewal({
      renewal,
      renewalApplicationRef: 'RNW-APP-9901',
      submissionDate: '2026-03-01',
      requestedExpiryDate: '2028-03-15',
      notes: 'Submitted state council renewal fee receipt.',
      actor: doctorA,
    });
    expect(submittedRenewal.status).toBe('Submitted for Review');

    // Refuses automatic renewal without explicit newExpiryDate
    expect(() =>
      reviewCredentialRenewal({
        renewal: submittedRenewal,
        credential: cred,
        approved: true,
        actor: adminActor,
      })
    ).toThrowError(/Software cannot automatically renew licenses/);

    const { updatedRenewal, updatedCredential } = reviewCredentialRenewal({
      renewal: submittedRenewal,
      credential: cred,
      approved: true,
      newExpiryDate: '2028-03-15',
      notes: 'Verified renewed council registration certificate.',
      actor: adminActor,
    });

    expect(updatedRenewal.status).toBe('Approved');
    expect(updatedCredential.expiryDate).toBe('2028-03-15');
    expect(updatedCredential.verificationStatus).toBe('Verified');
  });

  it('6. enforces Admin-only transitions for Suspended, Expired, and Archived statuses', () => {
    const verified = verifyStaffCredential({
      credential: createStaffCredential({
        staffUid: pharmacistActor.uid,
        staffName: pharmacistActor.name,
        staffRole: 'Pharmacist',
        department: 'Pharmacy',
        credentialType: 'Practice License',
        title: 'Pharmacy Dispensing Permit',
        issuingAuthority: 'State Pharmacy Board',
        registrationOrCertificateNumber: 'PHM-3021',
        issueDate: '2025-01-01',
        expiryDate: '2026-06-01',
        actor: pharmacistActor,
      }),
      verificationMethod: 'Direct Primary Source Verification',
      actor: adminActor,
    });

    expect(() =>
      suspendStaffCredential({
        credential: verified,
        suspensionReason: 'Temporary audit hold.',
        actor: doctorA,
      })
    ).toThrowError(/Only clinic Administrators/);

    const suspended = suspendStaffCredential({
      credential: verified,
      suspensionReason: 'Pending council compliance audit.',
      actor: adminActor,
    });
    expect(suspended.verificationStatus).toBe('Suspended');

    const expired = markCredentialExpired({
      credential: verified,
      actor: adminActor,
    });
    expect(expired.verificationStatus).toBe('Expired');

    const archived = archiveStaffCredential({
      credential: expired,
      notes: 'Superseded by 2026-2028 renewal record.',
      actor: adminActor,
    });
    expect(archived.verificationStatus).toBe('Archived');
  });

  it('7. enforces least-privilege role permissions and masks sensitive registration numbers', () => {
    expect(DEFAULT_ROLE_PERMISSIONS.Admin.staffCredentials.manage).toBe(true);
    expect(DEFAULT_ROLE_PERMISSIONS.Doctor.staffCredentials.view).toBe(true);
    expect(DEFAULT_ROLE_PERMISSIONS.Pharmacist.staffCredentials.view).toBe(true);
    expect(DEFAULT_ROLE_PERMISSIONS.Receptionist.staffCredentials.view).toBe(false);
    expect(DEFAULT_ROLE_PERMISSIONS.Accountant.staffCredentials.view).toBe(false);

    expect(() => assertStaffCredentialViewAccess(patientActor)).toThrowError(/zero access/);
    expect(canStaffManageCredentials(receptionistActor, doctorA.uid)).toBe(false);
    expect(canStaffManageCredentials(doctorA, doctorB.uid)).toBe(false);
    expect(canStaffManageCredentials(doctorA, doctorA.uid)).toBe(true);

    const cred = createStaffCredential({
      staffUid: doctorA.uid,
      staffName: doctorA.name,
      staffRole: 'Doctor',
      department: 'General Medicine',
      credentialType: 'Practice License',
      title: 'Medical License',
      issuingAuthority: 'State Medical Council',
      registrationOrCertificateNumber: 'MH-2026-987654',
      issueDate: '2026-01-01',
      actor: doctorA,
    });

    expect(maskRegistrationNumber(cred.registrationOrCertificateNumber, adminActor, cred)).toBe(
      'MH-2026-987654'
    );
    expect(maskRegistrationNumber(cred.registrationOrCertificateNumber, doctorA, cred)).toBe(
      'MH-2026-987654'
    );
    expect(
      maskRegistrationNumber(cred.registrationOrCertificateNumber, receptionistActor, cred)
    ).toBe('***7654');
    expect(
      maskRegistrationNumber(cred.registrationOrCertificateNumber, accountantActor, cred)
    ).toBe('***7654');
  });

  it('8. enforces branch isolation in dashboard aggregation and staff branch checks', () => {
    const mainCred = verifyStaffCredential({
      credential: createStaffCredential({
        staffUid: doctorA.uid,
        staffName: doctorA.name,
        staffRole: 'Doctor',
        department: 'General Medicine',
        branchId: 'branch-main',
        credentialType: 'Practice License',
        title: 'Main Branch Practice License',
        issuingAuthority: 'State Council',
        registrationOrCertificateNumber: 'MAIN-101',
        issueDate: '2025-01-01',
        expiryDate: '2027-12-31',
        actor: doctorA,
      }),
      verificationMethod: 'State Council Registry Check',
      actor: adminActor,
    });

    const northCred = createStaffCredential({
      staffUid: doctorB.uid,
      staffName: doctorB.name,
      staffRole: 'Doctor',
      department: 'Pediatrics',
      branchId: 'branch-north',
      credentialType: 'Practice License',
      title: 'North Branch License',
      issuingAuthority: 'State Council',
      registrationOrCertificateNumber: 'NORTH-202',
      issueDate: '2026-01-01',
      expiryDate: '2028-01-01',
      actor: doctorB,
    });

    expect(
      canStaffAccessBranch(
        { role: 'Doctor', branchId: 'branch-main', branchIds: ['branch-main'] },
        'branch-north'
      )
    ).toBe(false);
    expect(
      canStaffAccessBranch(
        { role: 'Admin', branchId: 'branch-main' },
        'branch-north'
      )
    ).toBe(true);

    const northSummary = computeStaffCredentialDashboardSummary(
      [mainCred, northCred],
      [],
      'branch-north',
      '2026-06-01'
    );
    expect(northSummary.totalCredentials).toBe(1);
    expect(northSummary.pendingVerificationCount).toBe(1);
    expect(northSummary.verifiedCount).toBe(0);
    expect(northSummary.branchBreakdown['branch-north'].total).toBe(1);
  });

  it('9. rejects public/unsafe document URLs and restricts confidential attachment access', () => {
    expect(() =>
      validatePrivateCredentialAttachmentRef('https://public-bucket.example.com/license.pdf')
    ).toThrowError(/Public or inline attachment URLs are strictly prohibited/);
    expect(() => validatePrivateCredentialAttachmentRef('data:application/pdf;base64,abc')).toThrowError(
      /Public or inline attachment URLs/
    );
    expect(() => validatePrivateCredentialAttachmentRef('private/../secret')).toThrowError(
      /path traversal/
    );
    expect(() => validatePrivateCredentialAttachmentRef('uploads/public.pdf')).toThrowError(
      /private storage namespace/
    );
    expect(validatePrivateCredentialAttachmentRef('private/credentials/staff-1/cert.pdf')).toBe(
      'private/credentials/staff-1/cert.pdf'
    );
    expect(validatePrivateCredentialAttachmentRef('doc_cred_12345')).toBe('doc_cred_12345');

    const storageStatus = getCredentialStorageSecurityStatement(true);
    expect(storageStatus.isLiveR2Configured).toBe(false);
    expect(storageStatus.limitationNote).toMatch(/VITE_R2_PRESIGN_ENDPOINT/);

    const cred = createStaffCredential({
      staffUid: doctorA.uid,
      staffName: doctorA.name,
      staffRole: 'Doctor',
      department: 'General Medicine',
      credentialType: 'Practice License',
      title: 'Private Doc Test',
      issuingAuthority: 'State Council',
      registrationOrCertificateNumber: 'PRIV-01',
      issueDate: '2026-01-01',
      supportingDocumentRef: 'private/credentials/doc-1/id.pdf',
      actor: doctorA,
    });

    expect(canViewConfidentialAttachment(adminActor, cred)).toBe(true);
    expect(canViewConfidentialAttachment(doctorA, cred)).toBe(true);
    expect(canViewConfidentialAttachment(doctorB, cred)).toBe(true);
    expect(canViewConfidentialAttachment(receptionistActor, cred)).toBe(false);
    expect(canViewConfidentialAttachment(accountantActor, cred)).toBe(false);
    expect(canViewConfidentialAttachment(patientActor, cred)).toBe(false);
  });

  it('10. enforces append-only audit integrity and blocks deletion of verified credentials', () => {
    const draft = createStaffCredential({
      staffUid: doctorA.uid,
      staffName: doctorA.name,
      staffRole: 'Doctor',
      department: 'General Medicine',
      credentialType: 'Professional Certification',
      title: 'ACLS Certification',
      issuingAuthority: 'AHA',
      registrationOrCertificateNumber: 'ACLS-998',
      issueDate: '2026-01-01',
      expiryDate: '2028-01-01',
      actor: doctorA,
    });
    expect(() => assertCannotDeleteVerifiedCredential(draft)).not.toThrow();

    const verified = verifyStaffCredential({
      credential: draft,
      verificationMethod: 'Authority Portal Lookup',
      actor: adminActor,
    });
    expect(() => assertCannotDeleteVerifiedCredential(verified)).toThrowError(
      /Verified historical credentials cannot be deleted/
    );

    const suspendedAfterVerify = suspendStaffCredential({
      credential: verified,
      suspensionReason: 'Temporary audit review hold.',
      actor: adminActor,
    });
    // Even if suspended later, historical verified record cannot be deleted
    expect(() => assertCannotDeleteVerifiedCredential(suspendedAfterVerify)).toThrowError(
      /Verified historical credentials cannot be deleted/
    );
  });

  it('11. deduplicates expiry and expired notifications across configurable reminder intervals', () => {
    expect([...DEFAULT_CREDENTIAL_REMINDER_INTERVALS_DAYS]).toEqual([90, 60, 30, 15, 0]);

    const expiringIn20Days = verifyStaffCredential({
      credential: createStaffCredential({
        staffUid: doctorA.uid,
        staffName: doctorA.name,
        staffRole: 'Doctor',
        department: 'General Medicine',
        credentialType: 'Practice License',
        title: 'Expiring Medical License',
        issuingAuthority: 'State Council',
        registrationOrCertificateNumber: 'EXP-20',
        issueDate: '2024-03-21',
        expiryDate: '2026-03-21',
        actor: doctorA,
      }),
      verificationMethod: 'State Council Registry Check',
      actor: adminActor,
    });

    const alreadyExpired = verifyStaffCredential({
      credential: createStaffCredential({
        staffUid: pharmacistActor.uid,
        staffName: pharmacistActor.name,
        staffRole: 'Pharmacist',
        department: 'Pharmacy',
        credentialType: 'Practice License',
        title: 'Expired Pharmacy License',
        issuingAuthority: 'Pharmacy Council',
        registrationOrCertificateNumber: 'EXP-PAST',
        issueDate: '2024-01-01',
        expiryDate: '2026-02-15',
        actor: pharmacistActor,
      }),
      verificationMethod: 'State Council Registry Check',
      actor: adminActor,
    });

    const batch1 = buildCredentialExpiryAlertNotifications({
      credentials: [expiringIn20Days, alreadyExpired],
      existingNotifications: [],
      asOfDateStr: '2026-03-01',
      actorUid: adminActor.uid,
    });
    expect(batch1).toHaveLength(2);
    expect(batch1.some((n) => n.type === 'credential_expiring_soon')).toBe(true);
    expect(batch1.some((n) => n.type === 'credential_expired')).toBe(true);

    // Repeating same dispatch on same day/interval suppresses duplicates
    const batch2 = buildCredentialExpiryAlertNotifications({
      credentials: [expiringIn20Days, alreadyExpired],
      existingNotifications: batch1 as AppNotification[],
      asOfDateStr: '2026-03-01',
      actorUid: adminActor.uid,
    });
    expect(batch2).toHaveLength(0);
  });

  it('12. preserves audit history across edits, triggers re-verification on core changes, and summarizes staff profiles', () => {
    const initial = verifyStaffCredential({
      credential: createStaffCredential({
        staffUid: doctorA.uid,
        staffName: doctorA.name,
        staffRole: 'Doctor',
        department: 'General Medicine',
        credentialType: 'Professional Registration',
        title: 'Medical Council Registration',
        issuingAuthority: 'State Medical Council',
        registrationOrCertificateNumber: 'SMC-10001',
        issueDate: '2025-01-01',
        expiryDate: '2026-04-15',
        actor: doctorA,
      }),
      verificationMethod: 'State Council Registry Check',
      actor: adminActor,
    });

    // Editing registration number resets status to Submitted and preserves previous verified history entry
    const corrected = updateStaffCredential({
      existing: initial,
      registrationOrCertificateNumber: 'SMC-10002-CORRECTED',
      notes: 'Corrected typo in registration suffix.',
      actor: doctorA,
    });

    expect(corrected.verificationStatus).toBe('Submitted');
    expect(corrected.verifiedByUid).toBeUndefined();
    expect(corrected.history).toHaveLength(3);
    expect(corrected.history.some((h) => h.action === 'Verified Credential')).toBe(true);

    const profileSummary = summarizeStaffProfileCredentials(
      doctorA.uid,
      [initial, corrected],
      '2026-03-01'
    );
    expect(profileSummary.total).toBe(2);
    expect(profileSummary.verifiedCount).toBe(1);
    expect(profileSummary.upcomingRenewalCount).toBe(1);
    expect(profileSummary.pendingCount).toBe(1);
  });
});
