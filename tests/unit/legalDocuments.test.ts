import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  LEGAL_NON_COMPLIANCE_DISCLAIMER,
  LEGAL_NO_AUTO_GOV_SUBMISSION_NOTICE,
  LEGAL_STATE_DISTINCTION_NOTE,
  canRoleConfigureLegalCategories,
  canRoleManageRequirements,
  canRoleVerifyLegalDocuments,
  canRoleViewLegalExpenses,
  canRoleViewLegalAuditHistory,
  canStaffViewLegalDocument,
  canStaffUpdateRenewalTask,
  isPrivateLegalStorageKeyValid,
  buildSafeLegalDocumentStorageKey,
  validateLegalDocumentUploadFile,
  computeLegalDocumentSha256,
  verifyLegalDocumentDownloadedBytes,
  getLegalStorageSecurityStatement,
  computeEffectiveLegalDocumentStatus,
  isLegalRenewalOverdue,
  createOrUpdateLegalCategoryConfig,
  createLegalDocumentRecord,
  attachOrUpdateDocumentFile,
  verifyOrRejectLegalDocument,
  transitionLegalDocumentLifecycleStatus,
  appendLegalDocumentAccessAudit,
  createLegalRenewalTask,
  updateLegalRenewalTaskProgress,
  issueRenewedLegalDocumentVersion,
  createOrUpdateRegulatoryRequirement,
  scanLegalDocumentAlertCandidates,
  buildLegalDocumentDashboardMetrics,
} from '../../src/lib/legalDocuments';
import { DEFAULT_ROLE_PERMISSIONS, hasModulePermission } from '../../src/lib/permissions';
import {
  ALL_NOTIFICATION_TYPES,
  ROLE_ALLOWED_CATEGORIES,
  buildLegalDocumentNotification,
} from '../../src/lib/notifications';
import {
  ClinicBranch,
  LegalDocumentCategoryConfig,
  LegalDocumentRecord,
  LegalRenewalTaskRecord,
  RegulatoryRequirementChecklistRecord,
  StaffMember,
} from '../../src/types/clinic';

import { StaffRole } from '../../src/types/clinic';

type TestStaffActor = {
  id: string;
  uid: string;
  name: string;
  role: StaffRole;
  branchId: string;
  branchIds: string[];
};

// Strictly fictional actors & non-PII fixtures
const adminMain: TestStaffActor = {
  id: 'stf-admin-1',
  uid: 'uid-admin-test',
  name: 'Clinic Admin Test',
  role: 'Admin',
  branchId: 'branch-main',
  branchIds: ['branch-main', 'branch-west'],
};

const doctorMain: TestStaffActor = {
  id: 'stf-doc-1',
  uid: 'uid-doc-main',
  name: 'Dr. Test Main',
  role: 'Doctor',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const doctorWest: TestStaffActor = {
  id: 'stf-doc-2',
  uid: 'uid-doc-west',
  name: 'Dr. Test West',
  role: 'Doctor',
  branchId: 'branch-west',
  branchIds: ['branch-west'],
};

const pharmacistMain: TestStaffActor = {
  id: 'stf-pharm-1',
  uid: 'uid-pharm-main',
  name: 'Test Pharmacist',
  role: 'Pharmacist',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const accountantMain: TestStaffActor = {
  id: 'stf-acc-1',
  uid: 'uid-acc-main',
  name: 'Test Accountant',
  role: 'Accountant',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const receptionistMain: TestStaffActor = {
  id: 'stf-rec-1',
  uid: 'uid-rec-main',
  name: 'Test Receptionist',
  role: 'Receptionist',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const sampleBranches: ClinicBranch[] = [
  {
    id: 'branch-main',
    code: 'MAIN',
    name: 'Central Synthetic Clinic',
    address: '10 Test Plaza',
    phone: '9000000000',
    email: 'main@smartcare.example',
    timezone: 'Asia/Kolkata',
    openingHours: '09:00',
    closingHours: '18:00',
    active: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'branch-west',
    code: 'WEST',
    name: 'West Annex Clinic',
    address: '20 West Blvd',
    phone: '9000000099',
    email: 'west@smartcare.example',
    timezone: 'Asia/Kolkata',
    openingHours: '09:00',
    closingHours: '18:00',
    active: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const SAMPLE_SHA256 = 'a'.repeat(64);
const SAMPLE_SHA256_B = 'b'.repeat(64);

function makeBaseCategories(): LegalDocumentCategoryConfig[] {
  const cat1 = createOrUpdateLegalCategoryConfig({
    actor: adminMain,
    existingCategories: [],
    name: 'Clinical Establishment License',
    description: 'Primary clinical facility registration and license permits.',
    defaultVisibilityScope: 'Admin & Clinical',
    requiresExpiryDefault: true,
    defaultReminderIntervalsDays: [90, 60, 30, 7],
    clinicApplicable: true,
    applicableBranches: 'ALL',
    active: true,
    nowIso: '2026-01-05T09:00:00.000Z',
  });
  const cat2 = createOrUpdateLegalCategoryConfig({
    actor: adminMain,
    existingCategories: [cat1],
    name: 'Clinic Indemnity Insurance',
    description: 'Facility liability and insurance policy records.',
    defaultVisibilityScope: 'Finance & Insurance',
    requiresExpiryDefault: true,
    defaultReminderIntervalsDays: [60, 30, 7],
    clinicApplicable: true,
    applicableBranches: 'ALL',
    active: true,
    nowIso: '2026-01-05T09:05:00.000Z',
  });
  return [cat1, cat2];
}

describe('Phase 65 — Clinic Legal Documents, Licenses, Permits & Regulatory Renewal Tracking', () => {
  it('1. Disclaimers & private storage security assertions are honest and explicit', () => {
    expect(LEGAL_NON_COMPLIANCE_DISCLAIMER).toMatch(/do not by themselves certify/i);
    expect(LEGAL_NO_AUTO_GOV_SUBMISSION_NOTICE).toMatch(/never auto-renews/i);
    expect(LEGAL_STATE_DISTINCTION_NOTE).toContain('Uploaded != Verified != Active != Compliant');

    const statement = getLegalStorageSecurityStatement();
    expect(['demo_memory_only', 'r2_presigned_private']).toContain(statement.storageMode);
    expect(statement.integrityCheck).toContain('SHA-256');
    expect(statement.encryptionClaim).not.toMatch(/browser-side aes/i);
  });

  it('2. Private storage validation rejects public URLs, executables, traversal, and MIME mismatches; computes & detects tampered SHA-256', async () => {
    expect(isPrivateLegalStorageKeyValid('https://cdn.example.com/public.pdf')).toBe(false);
    expect(isPrivateLegalStorageKeyValid('data:application/pdf;base64,AAAA')).toBe(false);
    expect(isPrivateLegalStorageKeyValid('clinics/smartcare/../secrets.pdf')).toBe(false);
    expect(isPrivateLegalStorageKeyValid('clinics/smartcare/legal-documents/branch-main/doc1/scan.pdf')).toBe(true);

    const safeKey = buildSafeLegalDocumentStorageKey({
      clinicId: 'smartcare',
      branchId: 'branch-main',
      documentId: 'ldoc_1',
      filename: '../../license scan (2026).pdf',
    });
    expect(safeKey.startsWith('clinics/smartcare/legal-documents/branch-main/ldoc_1/')).toBe(true);
    expect(safeKey).not.toContain('..');

    expect(
      validateLegalDocumentUploadFile({
        filename: 'installer.exe',
        mimeType: 'application/octet-stream',
        sizeBytes: 2048,
      }).ok
    ).toBe(false);

    expect(
      validateLegalDocumentUploadFile({
        filename: 'license.pdf',
        mimeType: 'image/png',
        sizeBytes: 1024,
      }).ok
    ).toBe(false);

    const validCheck = validateLegalDocumentUploadFile({
      filename: 'clinic-license.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 512,
    });
    expect(validCheck.ok).toBe(true);

    const bytes = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52]); // %PDF-1.4
    const sha = await computeLegalDocumentSha256(bytes);
    expect(sha).toMatch(/^[a-f0-9]{64}$/);
    const okCheck = await verifyLegalDocumentDownloadedBytes(bytes, sha);
    expect(okCheck.valid).toBe(true);

    const tampered = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 53]);
    const badCheck = await verifyLegalDocumentDownloadedBytes(tampered, sha);
    expect(badCheck.valid).toBe(false);
  });

  it('3. Legal document creation enforces validation, Zero-PII, unique IDs, duplicate guards, and Uploaded != Verified invariant', () => {
    const categories = makeBaseCategories();

    const doc = createLegalDocumentRecord({
      actor: receptionistMain,
      existingDocuments: [],
      categories,
      branchId: 'branch-main',
      department: 'Administration',
      categoryId: categories[0].id,
      title: 'Clinical Establishment Permit 2026',
      issuingAuthority: 'District Health Licensing Office',
      referenceNumber: 'CEL-SYN-2026-01',
      issueDate: '2026-01-01',
      hasExpiry: true,
      expiryDate: '2026-12-31',
      responsibleStaff: receptionistMain,
      fileAttachment: {
        storageObjectKey: 'clinics/smartcare/legal-documents/branch-main/doc1/cel.pdf',
        sanitizedFilename: 'cel.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 4096,
        sha256Checksum: SAMPLE_SHA256,
        storageModeUsed: 'demo_memory_only',
      },
      idempotencyKey: 'idem-doc-1',
      nowIso: '2026-01-10T10:00:00.000Z',
    });

    expect(doc.documentCode).toBe('LDOC-2026-0001');
    expect(doc.status).toBe('Pending Verification');
    expect(doc.uploadedFileAttached).toBe(true);
    expect(doc.verified).toBe(false);
    expect(doc.nonLegalComplianceNotice).toBe(true);
    expect(doc.noAutoGovernmentSubmission).toBe(true);

    // Duplicate idempotency key prevented
    expect(() =>
      createLegalDocumentRecord({
        actor: adminMain,
        existingDocuments: [doc],
        categories,
        branchId: 'branch-main',
        department: 'Admin',
        categoryId: categories[0].id,
        title: 'Duplicate Test',
        issuingAuthority: 'Authority',
        referenceNumber: 'CEL-SYN-2026-99',
        issueDate: '2026-01-01',
        hasExpiry: false,
        responsibleStaff: adminMain,
        saveAsDraft: true,
        idempotencyKey: 'idem-doc-1',
      })
    ).toThrow(/Duplicate submission/i);

    // Duplicate active reference in same branch & category prevented
    expect(() =>
      createLegalDocumentRecord({
        actor: adminMain,
        existingDocuments: [doc],
        categories,
        branchId: 'branch-main',
        department: 'Admin',
        categoryId: categories[0].id,
        title: 'Another Copy',
        issuingAuthority: 'Authority',
        referenceNumber: 'cel-syn-2026-01',
        issueDate: '2026-01-02',
        hasExpiry: false,
        responsibleStaff: adminMain,
        saveAsDraft: true,
      })
    ).toThrow(/Duplicate document registration blocked/i);

    // Zero-PII check
    expect(() =>
      createLegalDocumentRecord({
        actor: adminMain,
        existingDocuments: [doc],
        categories,
        branchId: 'branch-main',
        department: 'Admin',
        categoryId: categories[0].id,
        title: 'Record with patient name and diagnosis',
        issuingAuthority: 'Authority',
        referenceNumber: 'CEL-PII-01',
        issueDate: '2026-01-02',
        hasExpiry: false,
        responsibleStaff: adminMain,
        saveAsDraft: true,
      })
    ).toThrow(/Zero-PII/i);

    // Invalid expiry date before issue date rejected
    expect(() =>
      createLegalDocumentRecord({
        actor: adminMain,
        existingDocuments: [doc],
        categories,
        branchId: 'branch-main',
        department: 'Admin',
        categoryId: categories[0].id,
        title: 'Date Inverted Permit',
        issuingAuthority: 'Authority',
        referenceNumber: 'CEL-INV-01',
        issueDate: '2026-06-01',
        hasExpiry: true,
        expiryDate: '2026-05-01',
        responsibleStaff: adminMain,
        saveAsDraft: true,
      })
    ).toThrow(/Expiry date cannot precede issue date/i);
  });

  it('4. Admin verification workflow activates documents; non-Admin blocked; re-uploading resets verified to false', () => {
    const categories = makeBaseCategories();
    const pendingDoc = createLegalDocumentRecord({
      actor: receptionistMain,
      existingDocuments: [],
      categories,
      branchId: 'branch-main',
      department: 'Admin',
      categoryId: categories[0].id,
      title: 'Fire Safety Clearance 2026',
      issuingAuthority: 'Municipal Fire Service',
      referenceNumber: 'FSC-2026-88',
      issueDate: '2026-01-01',
      hasExpiry: true,
      expiryDate: '2026-11-30',
      responsibleStaff: receptionistMain,
      fileAttachment: {
        storageObjectKey: 'clinics/smartcare/legal-documents/branch-main/doc2/fsc.pdf',
        sanitizedFilename: 'fsc.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 2048,
        sha256Checksum: SAMPLE_SHA256,
        storageModeUsed: 'demo_memory_only',
      },
      nowIso: '2026-02-01T10:00:00.000Z',
    });

    // Non-Admin blocked from verifying
    expect(canRoleVerifyLegalDocuments('Doctor')).toBe(false);
    expect(() =>
      verifyOrRejectLegalDocument({
        actor: doctorMain,
        doc: pendingDoc,
        outcome: 'Verified',
        remarks: 'Doctor trying to approve',
      })
    ).toThrow(/Unauthorized: only clinic Admin/i);

    // Admin requests correction first
    const correctedDoc = verifyOrRejectLegalDocument({
      actor: adminMain,
      doc: pendingDoc,
      outcome: 'Needs Correction',
      remarks: 'Page 2 seal is blurred, upload clearer scan.',
      referenceDateYmd: '2026-02-05',
      nowIso: '2026-02-05T10:00:00.000Z',
    });
    expect(correctedDoc.verified).toBe(false);
    expect(correctedDoc.status).toBe('Draft');
    expect(correctedDoc.latestVerificationOutcome).toBe('Needs Correction');

    // Re-upload resets to Pending Verification
    const reuploaded = attachOrUpdateDocumentFile({
      actor: receptionistMain,
      doc: correctedDoc,
      fileAttachment: {
        storageObjectKey: 'clinics/smartcare/legal-documents/branch-main/doc2/fsc_v2.pdf',
        sanitizedFilename: 'fsc_v2.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 3000,
        sha256Checksum: SAMPLE_SHA256_B,
        storageModeUsed: 'demo_memory_only',
      },
      nowIso: '2026-02-06T09:00:00.000Z',
    });
    expect(reuploaded.versionNumber).toBe(2);
    expect(reuploaded.verified).toBe(false);
    expect(reuploaded.status).toBe('Pending Verification');

    // Admin verifies v2
    const verifiedDoc = verifyOrRejectLegalDocument({
      actor: adminMain,
      doc: reuploaded,
      outcome: 'Verified',
      remarks: 'Verified seal and signatory dates against physical copy.',
      referenceDateYmd: '2026-02-06',
      nowIso: '2026-02-06T12:00:00.000Z',
    });
    expect(verifiedDoc.verified).toBe(true);
    expect(verifiedDoc.status).toBe('Active');
    expect(verifiedDoc.verificationHistory.length).toBe(2);

    // Re-uploading an already-verified document MUST reset verified=false
    const reuploadedAfterVerified = attachOrUpdateDocumentFile({
      actor: adminMain,
      doc: verifiedDoc,
      fileAttachment: {
        storageObjectKey: 'clinics/smartcare/legal-documents/branch-main/doc2/fsc_v3.pdf',
        sanitizedFilename: 'fsc_v3.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 3200,
        sha256Checksum: SAMPLE_SHA256,
        storageModeUsed: 'demo_memory_only',
      },
    });
    expect(reuploadedAfterVerified.verified).toBe(false);
    expect(reuploadedAfterVerified.status).toBe('Pending Verification');
  });

  it('5. Expiry calculation, configurable reminder intervals (90/60/30/7 & custom), and alert candidate generation work accurately', () => {
    const categories = makeBaseCategories();
    const doc = verifyOrRejectLegalDocument({
      actor: adminMain,
      doc: createLegalDocumentRecord({
        actor: adminMain,
        existingDocuments: [],
        categories,
        branchId: 'branch-main',
        department: 'Pharmacy',
        categoryId: categories[0].id,
        title: 'Retail Pharmacy Operating License',
        issuingAuthority: 'State Pharmacy Authority',
        referenceNumber: 'RPL-2026-10',
        issueDate: '2025-07-01',
        hasExpiry: true,
        expiryDate: '2026-06-30',
        reminderIntervalsDays: [45, 15, 3],
        responsibleStaff: pharmacistMain,
        fileAttachment: {
          storageObjectKey: 'clinics/smartcare/legal-documents/branch-main/doc3/rpl.pdf',
          sanitizedFilename: 'rpl.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1500,
          sha256Checksum: SAMPLE_SHA256,
          storageModeUsed: 'demo_memory_only',
        },
        nowIso: '2026-01-01T10:00:00.000Z',
      }),
      outcome: 'Verified',
      remarks: 'Verified original certificate.',
      referenceDateYmd: '2026-01-10',
    });

    expect(computeEffectiveLegalDocumentStatus(doc, '2026-03-01')).toBe('Active');
    expect(computeEffectiveLegalDocumentStatus(doc, '2026-05-20')).toBe('Expiring Soon'); // 41 days <= max(45)
    expect(computeEffectiveLegalDocumentStatus(doc, '2026-07-05')).toBe('Expired');

    const alertsAt10Days = scanLegalDocumentAlertCandidates({
      documents: [doc],
      renewals: [],
      referenceDateYmd: '2026-06-20', // 10 days left -> matches 15-day window
    });
    expect(alertsAt10Days.some((a) => a.kind === 'expiring_soon' && a.intervalDaysMatched === 15)).toBe(true);

    const alertsAfterExpiry = scanLegalDocumentAlertCandidates({
      documents: [doc],
      renewals: [],
      referenceDateYmd: '2026-07-05',
    });
    expect(alertsAfterExpiry.some((a) => a.kind === 'expired')).toBe(true);
  });

  it('6. Renewal task creation, progress updates, and version-preserving renewal issuance keep expired record intact', () => {
    const categories = makeBaseCategories();
    const expiredDoc = verifyOrRejectLegalDocument({
      actor: adminMain,
      doc: createLegalDocumentRecord({
        actor: adminMain,
        existingDocuments: [],
        categories,
        branchId: 'branch-main',
        department: 'Biomedical',
        categoryId: categories[0].id,
        title: 'Calibration Certificate - Autoclave',
        issuingAuthority: 'Accredited Metrology Lab',
        referenceNumber: 'CAL-2025-10',
        issueDate: '2025-01-01',
        hasExpiry: true,
        expiryDate: '2026-01-15',
        responsibleStaff: doctorMain,
        fileAttachment: {
          storageObjectKey: 'clinics/smartcare/legal-documents/branch-main/cal1/cal2025.pdf',
          sanitizedFilename: 'cal2025.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 2500,
          sha256Checksum: SAMPLE_SHA256,
          storageModeUsed: 'demo_memory_only',
        },
        nowIso: '2025-01-02T09:00:00.000Z',
      }),
      outcome: 'Verified',
      remarks: 'Verified in 2025.',
      referenceDateYmd: '2026-01-20',
    });
    expect(expiredDoc.status).toBe('Expired');

    // Non-admin cannot create renewal task
    expect(() =>
      createLegalRenewalTask({
        actor: doctorMain,
        doc: expiredDoc,
        existingRenewals: [],
        assignedTo: doctorMain,
      })
    ).toThrow(/Unauthorized: only Admin/i);

    const task = createLegalRenewalTask({
      actor: adminMain,
      doc: expiredDoc,
      existingRenewals: [],
      assignedTo: doctorMain,
      dueDate: '2026-01-25',
      renewalExpensePaise: 450000,
      linkedExpenseId: 'exp_cal_1',
      nowIso: '2026-01-16T08:00:00.000Z',
    });
    expect(task.renewalCode).toBe('LREN-2026-0001');
    expect(task.noAutoGovSubmissionNotice).toBe(true);
    expect(isLegalRenewalOverdue(task, '2026-02-01')).toBe(true);

    // Unassigned staff cannot update renewal task
    expect(canStaffUpdateRenewalTask(pharmacistMain, task)).toBe(false);
    expect(() =>
      updateLegalRenewalTaskProgress({
        actor: pharmacistMain,
        task,
        nextStatus: 'In Progress',
        remarks: 'Attempting update without assignment',
      })
    ).toThrow(/Unauthorized/i);

    // Assigned doctor submits externally
    const submittedTask = updateLegalRenewalTaskProgress({
      actor: doctorMain,
      task,
      nextStatus: 'Submitted Externally',
      submissionDate: '2026-01-22',
      externalSubmissionRef: 'LAB-JOB-7721',
      remarks: 'Submitted calibration renewal application externally.',
      nowIso: '2026-01-22T14:00:00.000Z',
    });
    expect(submittedTask.status).toBe('Submitted Externally');

    // Issue renewed version: MUST preserve expired original completely intact & mark new doc Pending Verification
    const { preservedPreviousDocument, renewedNewDocument, completedRenewalTask } =
      issueRenewedLegalDocumentVersion({
        actor: doctorMain,
        previousDocument: expiredDoc,
        existingDocuments: [expiredDoc],
        categories,
        newReferenceNumber: 'CAL-2026-10',
        newIssueDate: '2026-01-28',
        newExpiryDate: '2027-01-27',
        hasExpiry: true,
        responsibleStaff: doctorMain,
        fileAttachment: {
          storageObjectKey: 'clinics/smartcare/legal-documents/branch-main/cal2/cal2026.pdf',
          sanitizedFilename: 'cal2026.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 2900,
          sha256Checksum: SAMPLE_SHA256_B,
          storageModeUsed: 'demo_memory_only',
        },
        linkedRenewalTask: submittedTask,
        renewalExpensePaise: 475000,
        nowIso: '2026-01-29T10:00:00.000Z',
      });

    expect(preservedPreviousDocument.id).toBe(expiredDoc.id);
    expect(preservedPreviousDocument.status).toBe('Expired');
    expect(preservedPreviousDocument.expiryDate).toBe('2026-01-15');
    expect(preservedPreviousDocument.sha256Checksum).toBe(SAMPLE_SHA256);
    expect(preservedPreviousDocument.renewedByDocumentId).toBe(renewedNewDocument.id);

    expect(renewedNewDocument.id).not.toBe(expiredDoc.id);
    expect(renewedNewDocument.versionNumber).toBe(2);
    expect(renewedNewDocument.previousDocumentId).toBe(expiredDoc.id);
    expect(renewedNewDocument.status).toBe('Pending Verification');
    expect(renewedNewDocument.verified).toBe(false);

    expect(completedRenewalTask?.status).toBe('Completed');
    expect(completedRenewalTask?.renewedDocumentId).toBe(renewedNewDocument.id);
  });

  it('7. Category & regulatory checklist configuration enforce Admin-only governance and not-applicable branch handling', () => {
    const categories = makeBaseCategories();

    expect(canRoleConfigureLegalCategories('Admin')).toBe(true);
    expect(canRoleConfigureLegalCategories('Accountant')).toBe(false);
    expect(canRoleManageRequirements('Pharmacist')).toBe(false);

    expect(() =>
      createOrUpdateLegalCategoryConfig({
        actor: pharmacistMain,
        existingCategories: categories,
        name: 'Unauthorized Cat',
        description: 'Should fail',
        defaultVisibilityScope: 'All Staff',
        requiresExpiryDefault: false,
        clinicApplicable: true,
        applicableBranches: 'ALL',
        active: true,
      })
    ).toThrow(/Unauthorized/i);

    // Admin marks a category as not applicable to clinic
    const disabledCat = createOrUpdateLegalCategoryConfig({
      actor: adminMain,
      existingCategories: categories,
      name: 'In-House Lab Permit',
      description: 'Required only for clinics with external reference testing.',
      defaultVisibilityScope: 'Admin Only',
      requiresExpiryDefault: true,
      clinicApplicable: false,
      applicableBranches: ['branch-west'],
      active: true,
    });
    expect(disabledCat.clinicApplicable).toBe(false);

    // Creating document under non-applicable category is blocked
    expect(() =>
      createLegalDocumentRecord({
        actor: adminMain,
        existingDocuments: [],
        categories: [...categories, disabledCat],
        branchId: 'branch-main',
        department: 'Lab',
        categoryId: disabledCat.id,
        title: 'Lab Test License',
        issuingAuthority: 'Health Dept',
        referenceNumber: 'LAB-01',
        issueDate: '2026-01-01',
        hasExpiry: false,
        responsibleStaff: adminMain,
        saveAsDraft: true,
      })
    ).toThrow(/inactive, or marked not applicable/i);

    // Requirement checklist tracks applicability cleanly
    const req: RegulatoryRequirementChecklistRecord = createOrUpdateRegulatoryRequirement({
      actor: adminMain,
      existingRequirements: [],
      categories,
      branchId: 'branch-west',
      categoryId: categories[0].id,
      requiredDocumentType: 'West Branch Narcotics Storage Log',
      applicable: false,
      reviewFrequency: 'Annual',
      owner: adminMain,
      internalStatus: 'Pending Document', // coerced to Not Applicable
      externalReviewReference: 'CONS-2026-WEST',
      externalReviewNotes: 'Reviewed with regional advisor: branch does not dispense narcotics.',
    });
    expect(req.internalStatus).toBe('Not Applicable');
    expect(req.nonComplianceClaimDisclaimer).toBe(true);
  });

  it('8. Strict RBAC, branch isolation, visibility scopes, audit history masking, and financial masking work properly', () => {
    const categories = makeBaseCategories();

    const financeDoc = createLegalDocumentRecord({
      actor: adminMain,
      existingDocuments: [],
      categories,
      branchId: 'branch-main',
      department: 'Finance',
      categoryId: categories[1].id, // Finance & Insurance
      title: 'Clinic Public Liability Insurance',
      issuingAuthority: 'National Indemnity Insurer',
      referenceNumber: 'INS-2026-01',
      issueDate: '2026-01-01',
      hasExpiry: true,
      expiryDate: '2026-12-31',
      responsibleStaff: accountantMain,
      visibilityScope: 'Finance & Insurance',
      saveAsDraft: true,
    });

    const clinicalDoc = createLegalDocumentRecord({
      actor: adminMain,
      existingDocuments: [financeDoc],
      categories,
      branchId: 'branch-main',
      department: 'OPD',
      categoryId: categories[0].id, // Admin & Clinical
      title: 'Clinic Registration Permit',
      issuingAuthority: 'District Health Board',
      referenceNumber: 'REG-2026-01',
      issueDate: '2026-01-01',
      hasExpiry: true,
      expiryDate: '2026-12-31',
      responsibleStaff: doctorMain,
      visibilityScope: 'Admin & Clinical',
      saveAsDraft: true,
    });

    // Visibility scope rules
    expect(canStaffViewLegalDocument(accountantMain, financeDoc)).toBe(true);
    expect(canStaffViewLegalDocument(doctorMain, financeDoc)).toBe(false);
    expect(canStaffViewLegalDocument(receptionistMain, financeDoc)).toBe(false);

    expect(canStaffViewLegalDocument(doctorMain, clinicalDoc)).toBe(true);
    expect(canStaffViewLegalDocument(accountantMain, clinicalDoc)).toBe(false);

    // Cross-branch isolation blocks doctorWest from seeing branch-main clinicalDoc
    expect(canStaffViewLegalDocument(doctorWest, clinicalDoc)).toBe(false);

    // Audit history permission
    expect(canRoleViewLegalAuditHistory('Admin')).toBe(true);
    expect(canRoleViewLegalAuditHistory('Doctor')).toBe(false);

    // Lifecycle transitions (Suspend/Revoke) require Admin
    expect(() =>
      transitionLegalDocumentLifecycleStatus({
        actor: doctorMain,
        doc: clinicalDoc,
        targetStatus: 'Revoked',
        reason: 'Doctor attempting revoke',
      })
    ).toThrow(/Unauthorized: only Admin/i);

    const auditedDoc = appendLegalDocumentAccessAudit({
      doc: clinicalDoc,
      action: 'FileDownloaded',
      actor: doctorMain,
      remarks: 'Verified download checksum.',
    });
    expect(auditedDoc.auditHistory.length).toBe(clinicalDoc.auditHistory.length + 1);

    // Financial masking in dashboard metrics
    expect(canRoleViewLegalExpenses('Admin')).toBe(true);
    expect(canRoleViewLegalExpenses('Accountant')).toBe(true);
    expect(canRoleViewLegalExpenses('Doctor')).toBe(false);

    const renewalWithFee = createLegalRenewalTask({
      actor: adminMain,
      doc: financeDoc,
      existingRenewals: [],
      assignedTo: accountantMain,
      renewalExpensePaise: 1200000,
    });

    const metricsAdmin = buildLegalDocumentDashboardMetrics({
      branchScope: 'branch-main',
      branches: sampleBranches,
      documents: [financeDoc, clinicalDoc],
      renewals: [renewalWithFee],
      requirements: [],
      viewerRole: 'Admin',
      referenceDateYmd: '2026-03-01',
    });
    expect(metricsAdmin.totalRenewalExpensePaise).toBe(1200000);

    const metricsDoctor = buildLegalDocumentDashboardMetrics({
      branchScope: 'branch-main',
      branches: sampleBranches,
      documents: [financeDoc, clinicalDoc],
      renewals: [renewalWithFee],
      requirements: [],
      viewerRole: 'Doctor',
      referenceDateYmd: '2026-03-01',
    });
    expect(metricsDoctor.totalRenewalExpensePaise).toBe(0);
  });

  it('9. Permissions matrix, notifications catalog, Firestore rules, and blueprint schema are aligned', () => {
    expect(Object.keys(DEFAULT_ROLE_PERMISSIONS.Admin)).toContain('legalDocuments');
    expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Admin', 'legalDocuments', 'manage')).toBe(true);
    expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Doctor', 'legalDocuments')).toBe(true);
    expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Accountant', 'legalDocuments')).toBe(true);
    expect(ROLE_ALLOWED_CATEGORIES.Admin).toContain('legal_documents');
    const notifTypes = ALL_NOTIFICATION_TYPES.map((item) => item.type);
    expect(notifTypes).toContain('legal_doc_expiring_soon');
    expect(notifTypes).toContain('legal_doc_verification_pending');

    const notif = buildLegalDocumentNotification({
      type: 'legal_doc_expiring_soon',
      recordId: 'ldoc_1',
      referenceCode: 'LDOC-2026-0001',
      branchId: 'branch-main',
      documentTitle: 'Clinical Establishment Permit 2026',
      intervalDays: 30,
      recipientUid: 'uid-admin-test',
      dedupKey: 'legal_doc_expiring_soon__ldoc_1__30d',
    });
    expect(notif.category).toBe('legal_documents');
    expect(notif.dedupKey).toBe('legal_doc_expiring_soon__ldoc_1__30d');

    const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
    const rulesText = fs.readFileSync(rulesPath, 'utf8');
    expect(rulesText).toContain('match /legalDocumentCategories/{categoryId}');
    expect(rulesText).toContain('match /legalDocuments/{docId}');
    expect(rulesText).toContain('match /legalRenewalTasks/{taskId}');
    expect(rulesText).toContain('match /regulatoryRequirements/{reqId}');
    expect(rulesText).toContain('incoming().verified == false');
    expect(rulesText).toContain('allow delete: if false;');

    const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
    const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));
    expect(blueprint.entities.LegalDocumentCategoryConfig).toBeDefined();
    expect(blueprint.entities.LegalDocumentRecord).toBeDefined();
    expect(blueprint.entities.LegalRenewalTaskRecord).toBeDefined();
    expect(blueprint.entities.RegulatoryRequirementChecklistRecord).toBeDefined();
    expect(blueprint.firestore['/legalDocuments/{docId}']).toBeDefined();
  });
});
