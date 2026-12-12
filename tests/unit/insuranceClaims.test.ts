/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  addOrRespondInsurerQuery,
  appealOrResubmitClaim,
  buildZeroPiiInsuranceClaimsCsv,
  canLinkInsuranceDocumentCategory,
  computeClaimFinancialBreakdown,
  computeInsuranceAnalyticsSummary,
  createInsuranceClaim,
  createInsuranceProviderDirectoryRecord,
  createPatientInsuranceProfile,
  createPreAuthRequest,
  INSURANCE_DIRECTORY_DISCLOSURE,
  INSURANCE_VERIFICATION_DISCLOSURE,
  isInsuranceProfileExpired,
  isInsuranceProfileExpiringSoon,
  isProviderAvailableForBranch,
  maskPolicyNumber,
  PREAUTH_ALL_STATUSES,
  recordAndReconcileClaimSettlement,
  recordClaimInsurerDecision,
  reviewInsuranceProfileVerification,
  sanitizeInsuranceAuditText,
  submitExistingInsuranceClaim,
  toPaise,
  transitionPreAuthStatus,
  updateInsuranceProviderDirectoryRecord,
} from '../../src/lib/insuranceClaims';
import {
  canPatientViewDocument,
  canRoleAccessDocument,
  canRoleDownloadDocument,
  INSURANCE_DOCUMENT_CATEGORIES,
  INSURANCE_PATIENT_UPLOADABLE_CATEGORIES,
  validateDocumentUploadCandidate,
} from '../../src/lib/patientDocuments';
import {
  createInsuranceNotification,
  ROLE_ALLOWED_CATEGORIES,
} from '../../src/lib/notifications';
import {
  DEFAULT_ROLE_PERMISSIONS,
  hasModulePermission,
} from '../../src/lib/permissions';
import { en } from '../../src/locales/en';
import { hi } from '../../src/locales/hi';
import { Invoice, Patient, PatientDocumentRecord } from '../../src/types/clinic';

describe('Phase 91: Patient Insurance, TPA & Cashless Claims Management', () => {
  const nowIso = '2026-04-12T10:15:00.000Z';

  const fictionalPatient: Patient = {
    id: 'pat-fictional-9101',
    patientId: 'SC-2026-9101',
    portalUid: 'portal-uid-fictional-9101',
    branchId: 'branch-main',
    name: 'Rohan Fictional',
    age: 41,
    gender: 'Male',
    phone: '9000091001',
    emergencyContact: {
      name: 'Meera Fictional',
      relationship: 'Spouse',
      phone: '9000091009',
    },
    address: '12 Example Avenue, Fictional City',
    bloodGroup: 'O+',
    allergies: [],
    chronicConditions: [],
    registrationDate: '2026-01-05',
    lastVisit: '2026-04-12',
    status: 'Active',
  };

  const buildInvoice = (overrides: Partial<Invoice> = {}): Invoice => ({
    id: 'inv-fictional-9101',
    invoiceNumber: 'INV-2026-9101',
    branchId: 'branch-main',
    patientId: fictionalPatient.id,
    patientName: fictionalPatient.name,
    patientPhone: fictionalPatient.phone,
    type: 'procedure_service',
    date: '2026-04-12',
    time: '09:45 AM',
    items: [],
    consultationFee: 1000,
    serviceFee: 24000,
    subtotal: 25000,
    discountAmount: 0,
    taxAmount: 0,
    grandTotal: 25000,
    paymentStatus: 'Pending',
    paymentMode: 'Pending',
    billedBy: 'Front Desk Test',
    status: 'Active',
    ...overrides,
  });

  const buildProvider = () =>
    createInsuranceProviderDirectoryRecord({
      id: 'prov-fictional-1',
      providerCode: 'INS-2026-0001',
      name: 'Fictional Care Health Insurance',
      providerType: 'Combined Insurer & TPA',
      tpaName: 'Example MedAssist TPA',
      contactPerson: 'Claims Desk',
      contactPhone: '1800-000-0001',
      contactEmail: 'desk@example-insurer.invalid',
      supportedClaimTypes: ['Cashless', 'Reimbursement'],
      applicableBranchIds: ['branch-main'],
      actorUid: 'adm-1',
      actorName: 'Clinic Admin',
      actorRole: 'Admin',
      nowIso,
    });

  const buildVerifiedProfile = () => {
    const provider = buildProvider();
    const { profile } = createPatientInsuranceProfile({
      id: 'prof-fictional-1',
      profileCode: 'PIP-2026-0001',
      patient: fictionalPatient,
      branchId: 'branch-main',
      provider,
      policyNumber: 'FICT-POL-99887766',
      policyType: 'Family Floater',
      policyStartDate: '2026-01-01',
      policyExpiryDate: '2026-12-31',
      recordedCoverageLimitPaise: toPaise(500000),
      policyholderName: 'Rohan Fictional',
      dependentRelationship: 'Self',
      documentRefs: [
        {
          id: 'insdoc-1',
          documentId: 'doc-ins-policy-1',
          category: 'Insurance Policy Document',
          sanitizedFilename: 'policy_schedule.pdf',
          storageObjectKey: 'private/patients/pat-fictional-9101/policy_schedule.pdf',
          sha256Checksum: 'sha256-sample',
          uploadedByUid: 'rec-1',
          uploadedByName: 'Reception Staff',
          uploadedByRole: 'Receptionist',
          uploadedAt: nowIso,
          verified: false,
        },
      ],
      submitForReview: true,
      existingProfiles: [],
      actorUid: 'rec-1',
      actorName: 'Reception Staff',
      actorRole: 'Receptionist',
      nowIso,
    });
    const { updatedProfile } = reviewInsuranceProfileVerification({
      profile,
      decision: 'Verified',
      reason: 'Policy schedule and member details checked against submitted documents.',
      actorUid: 'acc-1',
      actorName: 'Clinic Accountant',
      actorRole: 'Accountant',
      nowIso,
    });
    return { provider, profile: updatedProfile };
  };

  it('1. Admin-only Insurer/TPA directory management, versioning, branch availability & disclosure', () => {
    expect(() =>
      createInsuranceProviderDirectoryRecord({
        id: 'prov-fail',
        providerCode: 'INS-2026-9999',
        name: 'Unauthorized Provider',
        providerType: 'Insurer',
        supportedClaimTypes: ['Cashless'],
        applicableBranchIds: ['branch-main'],
        actorUid: 'rec-1',
        actorName: 'Receptionist',
        actorRole: 'Receptionist',
        nowIso,
      })
    ).toThrow(/Only Administrators/i);

    const created = buildProvider();
    expect(created.version).toBe(1);
    expect(created.configHistory).toHaveLength(1);
    expect(created.directoryDisclosure).toBe(INSURANCE_DIRECTORY_DISCLOSURE);
    expect(isProviderAvailableForBranch(created, 'branch-main')).toBe(true);
    expect(isProviderAvailableForBranch(created, 'branch-north')).toBe(false);

    const updated = updateInsuranceProviderDirectoryRecord({
      existing: created,
      updates: {
        applicableBranchIds: ['branch-main', 'branch-north'],
        status: 'Inactive',
      },
      summaryOfChanges: 'Added North branch and paused intake.',
      actorUid: 'adm-1',
      actorName: 'Clinic Admin',
      actorRole: 'Admin',
      nowIso: '2026-04-13T09:00:00.000Z',
    });
    expect(updated.version).toBe(2);
    expect(updated.configHistory).toHaveLength(2);
    expect(updated.status).toBe('Inactive');
    expect(isProviderAvailableForBranch(updated, 'branch-north')).toBe(true);
  });

  it('2. Policy number masking, expiry/expiring-soon alerts & Accountant/Admin document verification', () => {
    expect(maskPolicyNumber('FICT-POL-99887766')).toBe('****7766');
    const provider = buildProvider();
    const { profile } = createPatientInsuranceProfile({
      id: 'prof-expiring',
      profileCode: 'PIP-2026-0002',
      patient: fictionalPatient,
      branchId: 'branch-main',
      provider,
      policyNumber: 'POL12345678',
      policyType: 'Individual',
      policyStartDate: '2025-05-01',
      policyExpiryDate: '2026-04-25',
      recordedCoverageLimitPaise: toPaise(200000),
      policyholderName: 'Rohan Fictional',
      dependentRelationship: 'Self',
      documentRefs: [],
      existingProfiles: [],
      actorUid: 'pat-1',
      actorName: 'Rohan Fictional',
      actorRole: 'Patient',
      nowIso,
    });

    expect(profile.policyReferenceMasked).toBe('****5678');
    expect(profile.verificationDisclosure).toBe(INSURANCE_VERIFICATION_DISCLOSURE);
    expect(isInsuranceProfileExpiringSoon(profile, '2026-04-12', 30)).toBe(true);
    expect(isInsuranceProfileExpired(profile, '2026-04-26')).toBe(true);

    // Receptionist cannot verify profile
    expect(() =>
      reviewInsuranceProfileVerification({
        profile,
        decision: 'Verified',
        reason: 'Checked',
        actorUid: 'rec-1',
        actorName: 'Reception',
        actorRole: 'Receptionist',
        nowIso,
      })
    ).toThrow(/Only authorized Admin or Accountant/i);

    // Accountant cannot verify without at least 1 document attached
    expect(() =>
      reviewInsuranceProfileVerification({
        profile,
        decision: 'Verified',
        reason: 'Checked',
        actorUid: 'acc-1',
        actorName: 'Accountant',
        actorRole: 'Accountant',
        nowIso,
      })
    ).toThrow(/private policy or member card document/i);

    const { profile: verified } = buildVerifiedProfile();
    expect(verified.verificationStatus).toBe('Verified');
    expect(verified.documentRefs[0].verified).toBe(true);
  });

  it('3. Strict RBAC: Pharmacist zero access, Accountant insurance-only document scope, Patient self-upload limits', () => {
    expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Pharmacist', 'insuranceClaims', 'view')).toBe(false);
    expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Pharmacist', 'insuranceClaims', 'create')).toBe(false);
    expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Accountant', 'insuranceClaims', 'approve')).toBe(true);
    expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Receptionist', 'insuranceClaims', 'approve')).toBe(false);
    expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Doctor', 'insuranceClaims', 'edit')).toBe(true);
    expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Doctor', 'insuranceClaims', 'approve')).toBe(false);
    expect(ROLE_ALLOWED_CATEGORIES.Pharmacist).not.toContain('insurance_claims');

    const policyDoc: PatientDocumentRecord = {
      id: 'doc-1',
      patientId: fictionalPatient.id,
      patientCode: fictionalPatient.patientId,
      patientName: fictionalPatient.name,
      category: 'Insurance Policy Document',
      originalFilename: 'policy.pdf',
      sanitizedFilename: 'policy.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 12000,
      sha256Checksum: 'abc123',
      storageProvider: 'demo_memory_only',
      storageObjectKey: 'private/patients/pat-fictional-9101/policy.pdf',
      accessClassification: 'Patient Portal Approved',
      patientApproved: true,
      status: 'Active',
      uploadedByUid: fictionalPatient.portalUid!,
      uploadedByName: fictionalPatient.name,
      uploadedByRole: 'Patient',
      uploadedAt: nowIso,
      updatedAt: nowIso,
    };

    const labDoc: PatientDocumentRecord = {
      ...policyDoc,
      id: 'doc-2',
      category: 'Laboratory Report',
      storageObjectKey: 'private/patients/pat-fictional-9101/cbc.pdf',
    };

    expect(canRoleAccessDocument('Pharmacist', policyDoc)).toBe(false);
    expect(canRoleDownloadDocument('Pharmacist', policyDoc)).toBe(false);
    expect(canRoleAccessDocument('Accountant', policyDoc)).toBe(true);
    expect(canRoleAccessDocument('Accountant', labDoc)).toBe(false);
    expect(canPatientViewDocument({ patientDocId: fictionalPatient.id, doc: policyDoc })).toBe(true);
    expect(canPatientViewDocument({ patientDocId: 'pat-other', doc: policyDoc })).toBe(false);

    // Patient upload restrictions: allowed for Insurance Member Card, blocked for Settlement Confirmation
    expect(INSURANCE_PATIENT_UPLOADABLE_CATEGORIES).toContain('Insurance Policy Document');
    expect(INSURANCE_PATIENT_UPLOADABLE_CATEGORIES).toContain('Insurance Member Card');
    expect(INSURANCE_PATIENT_UPLOADABLE_CATEGORIES).toContain('Insurer Query Document');
    expect(INSURANCE_DOCUMENT_CATEGORIES).toHaveLength(7);

    const invalidPatientUpload = validateDocumentUploadCandidate({
      filename: 'settlement.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
      category: 'Insurance Settlement Confirmation',
      accessClassification: 'Patient Portal Approved',
      actorRole: 'Patient',
      patient: fictionalPatient,
    });
    expect(invalidPatientUpload.valid).toBe(false);

    const validPatientUpload = validateDocumentUploadCandidate({
      filename: 'member_card.png',
      mimeType: 'image/png',
      sizeBytes: 2048,
      category: 'Insurance Member Card',
      accessClassification: 'Patient Portal Approved',
      actorRole: 'Patient',
      patient: fictionalPatient,
    });
    expect(validPatientUpload.valid).toBe(true);
    expect(canLinkInsuranceDocumentCategory('Insurance Claim Form')).toBe(true);
  });

  it('4. Pre-authorization lifecycle (9 statuses), rejected/expired guard, Doctor justification & insurer query replies', () => {
    expect(PREAUTH_ALL_STATUSES).toHaveLength(9);
    const { profile } = buildVerifiedProfile();

    const { preAuth } = createPreAuthRequest({
      id: 'pa-fictional-1',
      preAuthNumber: 'PA-2026-0001',
      profile,
      encounterType: 'Procedure',
      requestedServiceSummary: 'Day-care orthopedic procedure',
      clinicalJustificationNote: 'Doctor clinical note: symptomatic meniscus tear requiring arthroscopy.',
      estimatedCostPaise: toPaise(25000),
      submitImmediately: true,
      actorUid: 'doc-1',
      actorName: 'Dr. Clinician',
      actorRole: 'Doctor',
      nowIso,
    });
    expect(preAuth.status).toBe('Submitted');
    expect(preAuth.clinicalJustificationNote).toContain('Doctor clinical note');

    // Raise insurer query
    const raised = addOrRespondInsurerQuery({
      record: preAuth,
      entityType: 'PreAuth',
      referenceCode: preAuth.preAuthNumber,
      mode: 'raise',
      queryReference: 'TPA-Q-901',
      message: 'Please attach imaging summary.',
      requestedDocs: ['Supporting Invoice / Clinical Report'],
      actorUid: 'rec-1',
      actorName: 'Reception Staff',
      actorRole: 'Receptionist',
      nowIso,
    });
    expect(raised.nextStatus).toBe('Query Raised');

    const withQuery = { ...preAuth, status: 'Query Raised' as const, queries: raised.updatedQueries };
    const responded = addOrRespondInsurerQuery({
      record: withQuery,
      entityType: 'PreAuth',
      referenceCode: preAuth.preAuthNumber,
      mode: 'respond',
      message: 'Attached imaging findings document.',
      responseDocumentIds: ['doc-img-1'],
      actorUid: fictionalPatient.portalUid!,
      actorName: fictionalPatient.name,
      actorRole: 'Patient',
      nowIso,
    });
    expect(responded.nextStatus).toBe('Under Review');

    // Receptionist cannot record financial approval decision
    expect(() =>
      transitionPreAuthStatus({
        preAuth: { ...withQuery, status: 'Under Review', queries: responded.updatedQueries },
        nextStatus: 'Approved',
        authorizedAmountPaise: toPaise(22000),
        authorizationReferenceNumber: 'AUTH-99',
        actorUid: 'rec-1',
        actorName: 'Reception',
        actorRole: 'Receptionist',
        nowIso,
      })
    ).toThrow(/Only Admin or Accountant/i);

    const { updatedPreAuth } = transitionPreAuthStatus({
      preAuth: { ...withQuery, status: 'Under Review', queries: responded.updatedQueries },
      nextStatus: 'Partially Approved',
      authorizedAmountPaise: toPaise(20000),
      authorizationReferenceNumber: 'TPA-AUTH-5501',
      reason: 'Consumables excluded per policy terms.',
      actorUid: 'acc-1',
      actorName: 'Clinic Accountant',
      actorRole: 'Accountant',
      nowIso,
    });
    expect(updatedPreAuth.status).toBe('Partially Approved');
    expect(updatedPreAuth.authorizedAmountPaise).toBe(toPaise(20000));

    // Rejected profile blocks pre-auth creation
    const rejectedProfile = { ...profile, verificationStatus: 'Rejected' as const };
    expect(() =>
      createPreAuthRequest({
        id: 'pa-fail',
        preAuthNumber: 'PA-2026-0002',
        profile: rejectedProfile,
        encounterType: 'Consultation',
        requestedServiceSummary: 'Follow-up consult',
        estimatedCostPaise: toPaise(1500),
        actorUid: 'rec-1',
        actorName: 'Reception',
        actorRole: 'Receptionist',
        nowIso,
      })
    ).toThrow(/rejected or expired/i);
  });

  it('5. Cashless/reimbursement claim lifecycle, invoice immutability & strict accounting separation', () => {
    const { provider, profile } = buildVerifiedProfile();
    const invoice = buildInvoice();
    const snapshotGrandTotal = invoice.grandTotal;
    const snapshotPaymentStatus = invoice.paymentStatus;

    const { preAuth } = createPreAuthRequest({
      id: 'pa-1',
      preAuthNumber: 'PA-2026-0010',
      profile,
      encounterType: 'Procedure',
      requestedServiceSummary: 'Outpatient procedure',
      estimatedCostPaise: toPaise(25000),
      submitImmediately: true,
      actorUid: 'doc-1',
      actorName: 'Dr. Clinician',
      actorRole: 'Doctor',
      nowIso,
    });
    const { updatedPreAuth: approvedPreAuth } = transitionPreAuthStatus({
      preAuth,
      nextStatus: 'Approved',
      authorizedAmountPaise: toPaise(25000),
      authorizationReferenceNumber: 'AUTH-1001',
      actorUid: 'acc-1',
      actorName: 'Accountant',
      actorRole: 'Accountant',
      nowIso,
    });

    const { claim: draftClaim } = createInsuranceClaim({
      id: 'clm-1',
      claimNumber: 'CLM-2026-0001',
      claimType: 'Cashless',
      profile,
      provider,
      invoice,
      preAuth: approvedPreAuth,
      requestedAmountPaise: toPaise(25000),
      submitImmediately: false,
      existingClaims: [],
      actorUid: 'rec-1',
      actorName: 'Reception Staff',
      actorRole: 'Receptionist',
      nowIso,
    });

    // Duplicate active claim on same invoice must fail
    expect(() =>
      createInsuranceClaim({
        id: 'clm-dup',
        claimNumber: 'CLM-2026-0002',
        claimType: 'Cashless',
        profile,
        provider,
        invoice,
        requestedAmountPaise: toPaise(25000),
        existingClaims: [draftClaim],
        actorUid: 'rec-1',
        actorName: 'Reception Staff',
        actorRole: 'Receptionist',
        nowIso,
      })
    ).toThrow(/already has an active insurance claim/i);

    const { updatedClaim: submittedClaim } = submitExistingInsuranceClaim({
      claim: draftClaim,
      profile,
      claimReferenceNumber: 'TPA-CLM-8812',
      actorUid: 'rec-1',
      actorName: 'Reception Staff',
      actorRole: 'Receptionist',
      nowIso,
    });

    // Claim approval MUST NOT mark settledAmountPaise or settlementReconciled!
    const { updatedClaim: approvedClaim } = recordClaimInsurerDecision({
      claim: submittedClaim,
      decision: 'Partially Approved',
      approvedAmountPaise: toPaise(21000),
      deductionReason: 'Non-payable registration & consumables deduction.',
      actorUid: 'acc-1',
      actorName: 'Clinic Accountant',
      actorRole: 'Accountant',
      nowIso,
    });

    expect(approvedClaim.status).toBe('Partially Approved');
    expect(approvedClaim.approvedAmountPaise).toBe(toPaise(21000));
    expect(approvedClaim.deductedAmountPaise).toBe(toPaise(4000));
    expect(approvedClaim.patientPayablePaise).toBe(toPaise(4000));
    expect(approvedClaim.settledAmountPaise).toBe(0);
    expect(approvedClaim.settlementReconciled).toBe(false);

    // Receptionist & Doctor cannot reconcile bank settlements
    expect(() =>
      recordAndReconcileClaimSettlement({
        settlementId: 'stl-fail',
        settlementCode: 'STL-2026-0001',
        claim: approvedClaim,
        existingSettlements: [],
        settlementReference: 'UTR-2026-001',
        settlementDate: '2026-04-20',
        settlementAmountPaise: toPaise(21000),
        settlementMode: 'NEFT / RTGS',
        actorUid: 'rec-1',
        actorName: 'Reception',
        actorRole: 'Receptionist',
        nowIso,
      })
    ).toThrow(/Only Accountant or Admin/i);

    // Over-settlement above approvedAmountPaise must fail
    expect(() =>
      recordAndReconcileClaimSettlement({
        settlementId: 'stl-over',
        settlementCode: 'STL-2026-0001',
        claim: approvedClaim,
        existingSettlements: [],
        settlementReference: 'UTR-2026-001',
        settlementDate: '2026-04-20',
        settlementAmountPaise: toPaise(22000),
        settlementMode: 'NEFT / RTGS',
        actorUid: 'acc-1',
        actorName: 'Clinic Accountant',
        actorRole: 'Accountant',
        nowIso,
      })
    ).toThrow(/Over-settlement blocked/i);

    // Valid partial settlement then final settlement
    const firstStl = recordAndReconcileClaimSettlement({
      settlementId: 'stl-1',
      settlementCode: 'STL-2026-0001',
      claim: approvedClaim,
      existingSettlements: [],
      settlementReference: 'UTR-2026-001',
      settlementDate: '2026-04-20',
      settlementAmountPaise: toPaise(15000),
      tdsOrAdjustmentPaise: toPaise(1500),
      settlementMode: 'NEFT / RTGS',
      actorUid: 'acc-1',
      actorName: 'Clinic Accountant',
      actorRole: 'Accountant',
      nowIso,
    });
    expect(firstStl.updatedClaim.status).toBe('Partially Settled');
    expect(firstStl.settlement.netReceivedPaise).toBe(toPaise(13500));

    // Duplicate UTR reference blocked
    expect(() =>
      recordAndReconcileClaimSettlement({
        settlementId: 'stl-dup',
        settlementCode: 'STL-2026-0002',
        claim: firstStl.updatedClaim,
        existingSettlements: [firstStl.settlement],
        settlementReference: 'UTR-2026-001',
        settlementDate: '2026-04-21',
        settlementAmountPaise: toPaise(6000),
        settlementMode: 'NEFT / RTGS',
        actorUid: 'acc-1',
        actorName: 'Clinic Accountant',
        actorRole: 'Accountant',
        nowIso,
      })
    ).toThrow(/Duplicate settlement blocked/i);

    const finalStl = recordAndReconcileClaimSettlement({
      settlementId: 'stl-2',
      settlementCode: 'STL-2026-0002',
      claim: firstStl.updatedClaim,
      existingSettlements: [firstStl.settlement],
      settlementReference: 'UTR-2026-002',
      settlementDate: '2026-04-22',
      settlementAmountPaise: toPaise(6000),
      settlementMode: 'TPA Remittance',
      actorUid: 'acc-1',
      actorName: 'Clinic Accountant',
      actorRole: 'Accountant',
      nowIso,
    });
    expect(finalStl.updatedClaim.status).toBe('Settled');
    expect(finalStl.updatedClaim.settledAmountPaise).toBe(toPaise(21000));
    expect(finalStl.updatedClaim.settlementReconciled).toBe(true);

    // Finalized invoice remains untouched
    expect(invoice.grandTotal).toBe(snapshotGrandTotal);
    expect(invoice.paymentStatus).toBe(snapshotPaymentStatus);

    const breakdown = computeClaimFinancialBreakdown(finalStl.updatedClaim, [
      firstStl.settlement,
      finalStl.settlement,
    ]);
    expect(breakdown.pendingSettlementPaise).toBe(0);
    expect(breakdown.patientPayableAfterSettledPaise).toBe(toPaise(4000));
  });

  it('6. Claim appeal / resubmission workflow on Rejected claims', () => {
    const { provider, profile } = buildVerifiedProfile();
    const invoice = buildInvoice({ id: 'inv-rej-1', invoiceNumber: 'INV-2026-9202', grandTotal: 12000, subtotal: 12000 });
    const { claim } = createInsuranceClaim({
      id: 'clm-rej-1',
      claimNumber: 'CLM-2026-0099',
      claimType: 'Reimbursement',
      profile,
      provider,
      invoice,
      requestedAmountPaise: toPaise(12000),
      submitImmediately: true,
      existingClaims: [],
      actorUid: 'rec-1',
      actorName: 'Reception',
      actorRole: 'Receptionist',
      nowIso,
    });
    const { updatedClaim: rejected } = recordClaimInsurerDecision({
      claim,
      decision: 'Rejected',
      rejectionReason: 'Missing itemized discharge summary.',
      actorUid: 'acc-1',
      actorName: 'Accountant',
      actorRole: 'Accountant',
      nowIso,
    });

    const { updatedClaim: appealed } = appealOrResubmitClaim({
      claim: rejected,
      reason: 'Uploaded itemized summary and physician attestation.',
      resubmittedAmountPaise: toPaise(12000),
      additionalDocumentIds: ['doc-sup-1'],
      actorUid: 'rec-1',
      actorName: 'Reception',
      actorRole: 'Receptionist',
      nowIso: '2026-04-15T11:00:00.000Z',
    });

    expect(appealed.status).toBe('Appealed');
    expect(appealed.appeals).toHaveLength(1);
    expect(appealed.appeals[0].appealNumber).toBe(1);
  });

  it('7. Analytics accuracy (no double counting), Zero-PII CSV export, privacy-safe notifications & i18n parity', () => {
    const { provider, profile } = buildVerifiedProfile();
    const invoice = buildInvoice();
    const { claim } = createInsuranceClaim({
      id: 'clm-ana-1',
      claimNumber: 'CLM-2026-0201',
      claimType: 'Cashless',
      profile,
      provider,
      invoice,
      requestedAmountPaise: toPaise(25000),
      submitImmediately: true,
      existingClaims: [],
      actorUid: 'rec-1',
      actorName: 'Reception',
      actorRole: 'Receptionist',
      nowIso,
    });
    const { updatedClaim: approved } = recordClaimInsurerDecision({
      claim,
      decision: 'Approved',
      approvedAmountPaise: toPaise(22000),
      actorUid: 'acc-1',
      actorName: 'Accountant',
      actorRole: 'Accountant',
      nowIso,
    });

    // Pass duplicate copy of claim to verify deduplication by ID
    const summary = computeInsuranceAnalyticsSummary({
      providers: [provider],
      profiles: [profile],
      preAuths: [],
      claims: [approved, approved],
      settlements: [],
      todayIso: '2026-04-12',
      branchId: 'branch-main',
    });

    expect(summary.totalClaims).toBe(1);
    expect(summary.totalApprovedPaise).toBe(toPaise(22000));
    expect(summary.totalPendingSettlementReceivablePaise).toBe(toPaise(22000));
    expect(summary.totalSettledPaise).toBe(0);

    const csv = buildZeroPiiInsuranceClaimsCsv([approved], []);
    expect(csv).toContain('CLM-2026-0201');
    expect(csv).not.toContain(fictionalPatient.name);
    expect(csv).not.toContain(fictionalPatient.phone);
    expect(csv).not.toContain('FICT-POL-99887766');

    const safeAudit = sanitizeInsuranceAuditText('Policy FICT-POL-99887766 diagnosis: hypertension');
    expect(safeAudit).not.toContain('99887766');
    expect(safeAudit).toContain('[redacted-clinical]');

    const notif = createInsuranceNotification({
      type: 'claim_approved',
      recordId: approved.id,
      referenceCode: approved.claimNumber,
      branchId: approved.branchId,
      detailText: 'Approved INR 22,000.00',
    });
    expect(notif.category).toBe('insurance_claims');
    expect(notif.recipientRoles).not.toContain('Pharmacist');
    expect(notif.message).not.toContain(fictionalPatient.name);

    // EN and HI translations both exist and share exact keys
    expect(Object.keys(en.insuranceClaims).sort()).toEqual(
      Object.keys(hi.insuranceClaims).sort()
    );
    expect(en.nav.insuranceClaims).toBeTruthy();
    expect(hi.nav.insuranceClaims).toBeTruthy();
  });
});
