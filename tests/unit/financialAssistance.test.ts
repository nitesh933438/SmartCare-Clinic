/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  applyAssistanceSubsidyToInvoice,
  approvePaymentSupportPlan,
  assignApplicationReviewer,
  AssistanceActorContext,
  calculateInvoiceSubsidyAdjustment,
  canPatientApplyForProgram,
  closeApplication,
  computeFinancialAssistanceAnalytics,
  createFinancialAssistanceApplication,
  createFinancialAssistanceProgram,
  createPaymentSupportPlan,
  exportFinancialAssistanceSanitizedCsv,
  exportPaymentSupportSanitizedCsv,
  formatPaise,
  getInvoiceFinancialBreakdownPaise,
  isProgramApplicableForPatient,
  recordApplicationDecision,
  recordInstallmentPayment,
  recordPaymentSupportReminderSent,
  recordSecondLevelApproval,
  rejectPaymentSupportPlan,
  requestMoreApplicationInfo,
  reviseApplicationDecision,
  sanitizeAssistanceAuditNotes,
  setFinancialAssistanceProgramStatus,
  submitAdditionalApplicationInfo,
  submitDraftApplication,
  toPaise,
  updateFinancialAssistanceProgram,
  withdrawApplication,
} from '../../src/lib/financialAssistance';
import { en } from '../../src/locales/en';
import { hi } from '../../src/locales/hi';
import { Invoice } from '../../src/types/clinic';

describe('Phase 90: Financial Assistance, Subsidy & Payment Support Management', () => {
  const adminActor: AssistanceActorContext = {
    uid: 'adm-fictional-1',
    name: 'Clinic Admin Test',
    role: 'Admin',
    branchId: 'branch-main',
  };

  const accountantActor: AssistanceActorContext = {
    uid: 'acc-fictional-1',
    name: 'Finance Accountant Test',
    role: 'Accountant',
    branchId: 'branch-main',
  };

  const secondAccountantActor: AssistanceActorContext = {
    uid: 'acc-fictional-2',
    name: 'Senior Finance Verifier Test',
    role: 'Accountant',
    branchId: 'branch-main',
  };

  const receptionistActor: AssistanceActorContext = {
    uid: 'rec-fictional-1',
    name: 'Front Desk Staff Test',
    role: 'Receptionist',
    branchId: 'branch-main',
  };

  const doctorActor: AssistanceActorContext = {
    uid: 'doc-fictional-1',
    name: 'Dr. Fictional Clinician',
    role: 'Doctor',
    branchId: 'branch-main',
  };

  const patientActor: AssistanceActorContext = {
    uid: 'pat-uid-fictional-1',
    name: 'Aarav Fictional',
    role: 'Patient',
    branchId: 'branch-main',
  };

  const buildSampleProgram = () =>
    createFinancialAssistanceProgram(
      {
        name: 'Clinic Community Care Relief',
        description: 'Clinic-defined support for out-of-pocket outpatient bills.',
        category: 'Low Income Subsidy',
        effectiveStartDate: '2026-01-01',
        effectiveEndDate: '2026-12-31',
        applicableBranchIds: ['branch-main'],
        assistanceType: 'Hybrid',
        maxAssistanceLimitPaise: toPaise(15000), // ₹15,000
        maxPercentage: 50,
        secondLevelApprovalThresholdPaise: toPaise(10000), // ₹10,000
        totalBudgetPaise: toPaise(250000),
        eligibilityCriteria: ['Clinic intake declaration signed', 'Outpatient follow-up estimate attached'],
        requiredDocumentTypes: ['Clinic Hardship Declaration'],
      },
      adminActor,
      0
    );

  const buildSampleInvoice = (overrides: Partial<Invoice> = {}): Invoice => ({
    id: 'inv-fictional-101',
    invoiceNumber: 'INV-2026-0101',
    branchId: 'branch-main',
    patientId: 'pat-doc-fictional-1',
    patientName: 'Aarav Fictional',
    patientPhone: '9000000001',
    type: 'both',
    date: '2026-04-10',
    time: '10:30 AM',
    items: [
      {
        medicineId: 'med-1',
        medicineName: 'Prescription Therapy Pack A',
        batch: 'B101',
        expiryDate: '2027-06-30',
        quantity: 1,
        unitPrice: 6000,
        taxPercent: 0,
        total: 6000,
      },
      {
        medicineId: 'med-2',
        medicineName: 'Diagnostic Consumables Kit',
        batch: 'B102',
        expiryDate: '2027-08-31',
        quantity: 1,
        unitPrice: 4000,
        taxPercent: 0,
        total: 4000,
      },
    ],
    consultationFee: 0,
    subtotal: 10000,
    discountAmount: 0,
    taxAmount: 0,
    grandTotal: 10000,
    paidAmount: 0,
    paymentMode: 'Pending',
    paymentStatus: 'Pending',
    billedBy: 'Front Desk Staff Test',
    ...overrides,
  });

  it('1. Admin-only programme configuration, versioning, validation, and branch/date checks', () => {
    expect(() =>
      createFinancialAssistanceProgram(
        {
          name: 'Unauthorized Program',
          description: 'Test',
          category: 'Custom Clinic Relief',
          effectiveStartDate: '2026-01-01',
          applicableBranchIds: ['all'],
          assistanceType: 'Fixed',
          maxAssistanceLimitPaise: toPaise(1000),
          totalBudgetPaise: toPaise(10000),
          eligibilityCriteria: [],
          requiredDocumentTypes: [],
        },
        accountantActor,
        0
      )
    ).toThrow(/Admin/);

    expect(() =>
      createFinancialAssistanceProgram(
        {
          name: 'Bad Dates Program',
          description: 'Test',
          category: 'Custom Clinic Relief',
          effectiveStartDate: '2026-05-01',
          effectiveEndDate: '2026-04-01',
          applicableBranchIds: ['all'],
          assistanceType: 'Fixed',
          maxAssistanceLimitPaise: toPaise(1000),
          totalBudgetPaise: toPaise(10000),
          eligibilityCriteria: [],
          requiredDocumentTypes: [],
        },
        adminActor,
        0
      )
    ).toThrow(/earlier than start date/);

    const prog = buildSampleProgram();
    expect(formatPaise(toPaise(1500))).toBe('₹1500.00');
    expect(prog.code).toMatch(/^FAP-/);
    expect(prog.version).toBe(1);
    expect(prog.policyHistory).toHaveLength(1);

    const updated = updateFinancialAssistanceProgram(
      prog,
      { maxAssistanceLimitPaise: toPaise(18000), maxPercentage: 60 },
      adminActor,
      'Expanded clinic assistance limit'
    );
    expect(updated.version).toBe(2);
    expect(updated.policyHistory).toHaveLength(2);
    expect(updated.policyHistory[1].summaryOfChanges).toBe('Expanded clinic assistance limit');

    expect(isProgramApplicableForPatient(updated, 'branch-main', '2026-04-10').applicable).toBe(true);
    expect(isProgramApplicableForPatient(updated, 'branch-west', '2026-04-10').applicable).toBe(false);
    expect(isProgramApplicableForPatient(updated, 'branch-main', '2027-01-01').applicable).toBe(false);

    const suspended = setFinancialAssistanceProgramStatus(updated, 'Suspended', adminActor);
    expect(isProgramApplicableForPatient(suspended, 'branch-main', '2026-04-10').applicable).toBe(false);
  });

  it('2. Application draft/submission, duplicate prevention, info requests, and withdrawal guards', () => {
    const prog = buildSampleProgram();

    const draft = createFinancialAssistanceApplication(
      {
        patientId: 'pat-doc-fictional-1',
        patientUid: patientActor.uid,
        patientCode: 'PAT-9001',
        patientName: 'Aarav Fictional',
        patientPhone: '9000000001',
        branchId: 'branch-main',
        programId: prog.id,
        requestedAmountPaise: toPaise(4000),
        requestedReason: 'Temporary medical expense support needed for outpatient care.',
        isDraft: true,
      },
      prog,
      patientActor,
      0,
      []
    );
    expect(draft.status).toBe('Draft');

    // Duplicate active application blocked
    const dupCheck = canPatientApplyForProgram('pat-doc-fictional-1', prog.id, [draft]);
    expect(dupCheck.allowed).toBe(false);

    const submitted = submitDraftApplication(draft, patientActor);
    expect(submitted.status).toBe('Submitted');

    // Submitter cannot assign self as reviewer
    expect(() =>
      assignApplicationReviewer(
        submitted,
        patientActor.uid,
        patientActor.name,
        'Accountant',
        accountantActor
      )
    ).toThrow(/Separation of duties/);

    const underReview = assignApplicationReviewer(
      submitted,
      accountantActor.uid,
      accountantActor.name,
      'Accountant',
      adminActor
    );
    expect(underReview.status).toBe('Under Review');

    const moreInfo = requestMoreApplicationInfo(
      underReview,
      'Please attach updated outpatient estimate sheet.',
      accountantActor
    );
    expect(moreInfo.status).toBe('More Information Required');

    const infoAdded = submitAdditionalApplicationInfo(
      moreInfo,
      [
        {
          id: 'doc-add-1',
          docType: 'Outpatient Estimate',
          title: 'OPD Estimate 2026-04',
          verified: false,
        },
      ],
      'Attached clinic estimate reference.',
      patientActor
    );
    expect(infoAdded.status).toBe('Under Review');
    expect(infoAdded.documents).toHaveLength(1);

    const withdrawn = withdrawApplication(infoAdded, 'No longer needed', patientActor);
    expect(withdrawn.status).toBe('Withdrawn');
    expect(canPatientApplyForProgram('pat-doc-fictional-1', prog.id, [withdrawn]).allowed).toBe(true);

    // Withdrawal blocked if utilized > 0
    const utilizedApp = { ...underReview, status: 'Approved' as const, utilizedAmountPaise: 50000 };
    expect(() => withdrawApplication(utilizedApp, 'Test', patientActor)).toThrow();

    const closed = closeApplication(withdrawn, 'Administrative archival completed', adminActor);
    expect(closed.status).toBe('Closed');
  });

  it('3. Separation of duties, mandatory reasons, > ₹10,000 dual approval, and controlled revisions', () => {
    const prog = buildSampleProgram();

    // Staff-submitted high-value application (₹12,000 > ₹10,000 threshold)
    const highValueApp = createFinancialAssistanceApplication(
      {
        patientId: 'pat-doc-fictional-1',
        patientUid: patientActor.uid,
        patientCode: 'PAT-9001',
        patientName: 'Aarav Fictional',
        patientPhone: '9000000001',
        branchId: 'branch-main',
        programId: prog.id,
        requestedAmountPaise: toPaise(12000),
        requestedReason: 'Extended follow-up therapy assistance request.',
      },
      prog,
      receptionistActor,
      1,
      []
    );
    expect(highValueApp.requiresSecondApproval).toBe(true);

    // Submitter cannot approve own submission even if Admin/Accountant
    const selfSubmitApp = createFinancialAssistanceApplication(
      {
        patientId: 'pat-doc-fictional-2',
        patientCode: 'PAT-9002',
        patientName: 'Meera Fictional',
        patientPhone: '9000000002',
        branchId: 'branch-main',
        programId: prog.id,
        requestedAmountPaise: toPaise(3000),
        requestedReason: 'Short-term diagnostic assistance.',
      },
      prog,
      accountantActor,
      2,
      []
    );
    expect(() =>
      recordApplicationDecision(
        selfSubmitApp,
        prog,
        { decision: 'Approved', approvedAmountPaise: toPaise(3000) },
        accountantActor
      )
    ).toThrow(/Separation of duties/);

    // Doctor/Receptionist cannot approve
    expect(() =>
      recordApplicationDecision(
        highValueApp,
        prog,
        { decision: 'Approved', approvedAmountPaise: toPaise(12000) },
        doctorActor
      )
    ).toThrow(/Admin or Accountant/);

    // Mandatory reason for Rejection and Partial Approval
    expect(() =>
      recordApplicationDecision(
        highValueApp,
        prog,
        { decision: 'Rejected', reason: '' },
        accountantActor
      )
    ).toThrow(/Mandatory reason/);

    expect(() =>
      recordApplicationDecision(
        highValueApp,
        prog,
        { decision: 'Partially Approved', approvedAmountPaise: toPaise(5000), reason: '  ' },
        accountantActor
      )
    ).toThrow(/Mandatory reason/);

    // First-level approval leaves status Under Review awaiting second sign-off
    const firstApproved = recordApplicationDecision(
      highValueApp,
      prog,
      {
        decision: 'Approved',
        approvedAmountPaise: toPaise(12000),
        approvedPercentage: 50,
        validUntil: '2026-12-31',
      },
      accountantActor
    );
    expect(firstApproved.status).toBe('Under Review');
    expect(firstApproved.approvedAmountPaise).toBe(0);

    // Same first approver cannot act as second approver
    expect(() => recordSecondLevelApproval(firstApproved, prog, accountantActor)).toThrow(
      /must differ from first-level approver/
    );

    // Distinct second approver finalizes approval
    const dualApproved = recordSecondLevelApproval(firstApproved, prog, adminActor, 'Verified dual sign-off');
    expect(dualApproved.status).toBe('Approved');
    expect(dualApproved.approvedAmountPaise).toBe(toPaise(12000));
    expect(dualApproved.remainingApprovedAmountPaise).toBe(toPaise(12000));
    expect(dualApproved.decision?.secondApproverUid).toBe(adminActor.uid);

    // Controlled decision revision preserves immutable decisionHistory
    const revised = reviseApplicationDecision(
      dualApproved,
      prog,
      {
        decision: 'Partially Approved',
        approvedAmountPaise: toPaise(8000),
        reason: 'Adjusted to partial support per revised invoice scope.',
        correctionReason: 'Updated outpatient itemized estimate submitted by clinic desk.',
      },
      adminActor
    );
    expect(revised.status).toBe('Partially Approved');
    expect(revised.approvedAmountPaise).toBe(toPaise(8000));
    expect(revised.decisionHistory).toHaveLength(1);
    expect(revised.revision).toBe(dualApproved.revision + 1);
  });

  it('4. Integer-paise invoice subsidy calculation, line-item scoping, and billing integrity guards', () => {
    const prog = buildSampleProgram();
    const submitted = createFinancialAssistanceApplication(
      {
        patientId: 'pat-doc-fictional-1',
        patientCode: 'PAT-9001',
        patientName: 'Aarav Fictional',
        patientPhone: '9000000001',
        branchId: 'branch-main',
        programId: prog.id,
        requestedAmountPaise: toPaise(6000),
        requestedReason: 'Assistance for pharmacy and diagnostic items.',
      },
      prog,
      receptionistActor,
      3,
      []
    );
    const approved = recordApplicationDecision(
      submitted,
      prog,
      {
        decision: 'Approved',
        approvedAmountPaise: toPaise(6000),
        approvedPercentage: 50,
        validUntil: '2026-12-31',
      },
      accountantActor
    );
    expect(approved.status).toBe('Approved');

    // Invoice with ₹2,000 already paid in cash -> unpaid balance = ₹8,000
    // Applying to line item 0 (₹6,000) with 50% cap -> max eligible subsidy = ₹3,000
    const invoice = buildSampleInvoice({ paidAmount: 2000, paymentStatus: 'Partial' });
    const preview = calculateInvoiceSubsidyAdjustment(
      invoice,
      approved,
      undefined,
      [0],
      '2026-04-10'
    );
    expect(preview.valid).toBe(true);
    expect(preview.eligibleBasePaise).toBe(toPaise(6000));
    expect(preview.subsidyPaise).toBe(toPaise(3000));
    expect(preview.netPatientPayablePaise).toBe(toPaise(7000));
    expect(preview.outstandingAfterSubsidyPaise).toBe(toPaise(5000));

    const { updatedInvoice, updatedApplication, appliedSubsidyPaise } =
      applyAssistanceSubsidyToInvoice(invoice, approved, undefined, accountantActor, [0], '2026-04-10');

    expect(appliedSubsidyPaise).toBe(toPaise(3000));
    expect(updatedInvoice.originalGrandTotalPaise).toBe(toPaise(10000));
    expect(updatedInvoice.netPatientPayablePaise).toBe(toPaise(7000));
    expect(updatedInvoice.grandTotal).toBe(7000);
    expect(updatedInvoice.paidAmount).toBe(2000); // Historical payment untouched
    expect(updatedInvoice.paymentStatus).toBe('Partial');
    expect(updatedApplication.utilizedAmountPaise).toBe(toPaise(3000));
    expect(updatedApplication.remainingApprovedAmountPaise).toBe(toPaise(3000));

    const breakdown = getInvoiceFinancialBreakdownPaise(updatedInvoice);
    expect(breakdown.grossTotalPaise).toBe(toPaise(10000));
    expect(breakdown.subsidyPaise).toBe(toPaise(3000));
    expect(breakdown.netPatientPayablePaise).toBe(toPaise(7000));
    expect(breakdown.paidPaise).toBe(toPaise(2000));
    expect(breakdown.balanceDuePaise).toBe(toPaise(5000));

    // Duplicate subsidy on same invoice blocked
    expect(() =>
      applyAssistanceSubsidyToInvoice(updatedInvoice, updatedApplication, undefined, accountantActor)
    ).toThrow(/Duplicate assistance prevented/);

    // Paid or Cancelled invoice blocked
    const paidInv = buildSampleInvoice({ id: 'inv-paid', paymentStatus: 'Paid', paidAmount: 10000 });
    expect(
      calculateInvoiceSubsidyAdjustment(paidInv, updatedApplication).valid
    ).toBe(false);

    const cancelledInv = buildSampleInvoice({ id: 'inv-can', status: 'Cancelled', paymentStatus: 'Cancelled' });
    expect(
      calculateInvoiceSubsidyAdjustment(cancelledInv, updatedApplication).valid
    ).toBe(false);

    // Branch / patient mismatch blocked
    const wrongBranchInv = buildSampleInvoice({ id: 'inv-branch', branchId: 'branch-west' });
    expect(
      calculateInvoiceSubsidyAdjustment(wrongBranchInv, updatedApplication).valid
    ).toBe(false);
  });

  it('5. Payment support plan creation (exact-paise installment sum), separation of duties, and completion', () => {
    // Remaining ₹1,000.00 minus ₹100.00 down = ₹900.01 (90001 paise) split across 3 installments
    const plan = createPaymentSupportPlan(
      {
        patientId: 'pat-doc-fictional-1',
        patientUid: patientActor.uid,
        patientCode: 'PAT-9001',
        patientName: 'Aarav Fictional',
        branchId: 'branch-main',
        invoiceId: 'inv-fictional-101',
        invoiceNumber: 'INV-2026-0101',
        supportType: 'Partial Payment Plan',
        reason: 'Prefer splitting remaining balance across 3 monthly installments.',
        originalInvoiceAmountPaise: toPaise(10000),
        subsidizedPayablePaise: 90001 + toPaise(100), // 100001 paise
        downPaymentPaise: toPaise(100), // 10000 paise -> 90001 paise remaining
        numberOfInstallments: 3,
        frequency: 'Monthly',
      },
      patientActor,
      0
    );

    expect(plan.status).toBe('Requested');
    expect(plan.installments).toHaveLength(3);
    const installmentSum = plan.installments.reduce((acc, i) => acc + i.amountPaise, 0);
    expect(installmentSum).toBe(90001);

    // Due Date Extension validation
    expect(() =>
      createPaymentSupportPlan(
        {
          patientId: 'pat-doc-fictional-1',
          patientCode: 'PAT-9001',
          patientName: 'Aarav Fictional',
          branchId: 'branch-main',
          invoiceId: 'inv-fictional-102',
          invoiceNumber: 'INV-2026-0102',
          supportType: 'Due Date Extension',
          reason: 'Extension needed until salary credit.',
          originalInvoiceAmountPaise: toPaise(5000),
          subsidizedPayablePaise: toPaise(5000),
          originalDueDate: '2026-04-15',
          extendedDueDate: '2026-04-10',
        },
        receptionistActor,
        1
      )
    ).toThrow(/later than the original due date/);

    // Separation of duties on approval/rejection
    const staffReq = createPaymentSupportPlan(
      {
        patientId: 'pat-doc-fictional-1',
        patientCode: 'PAT-9001',
        patientName: 'Aarav Fictional',
        branchId: 'branch-main',
        invoiceId: 'inv-fictional-103',
        invoiceNumber: 'INV-2026-0103',
        supportType: 'Payment Deferral',
        reason: 'Billing desk deferred due date request.',
        originalInvoiceAmountPaise: toPaise(2000),
        subsidizedPayablePaise: toPaise(2000),
        originalDueDate: '2026-04-10',
        extendedDueDate: '2026-05-10',
      },
      accountantActor,
      2
    );
    expect(() => approvePaymentSupportPlan(staffReq, accountantActor)).toThrow(/Separation of duties/);
    expect(() => rejectPaymentSupportPlan(staffReq, 'Denied', accountantActor)).toThrow(
      /Separation of duties/
    );

    const activePlan = approvePaymentSupportPlan(plan, accountantActor);
    expect(activePlan.status).toBe('Active');

    const reminded = recordPaymentSupportReminderSent(activePlan, receptionistActor);
    expect(reminded.reminderSentCount).toBe(1);

    // Doctor cannot confirm installment receipts
    expect(() =>
      recordInstallmentPayment(reminded, 1, reminded.installments[0].amountPaise, doctorActor)
    ).toThrow(/Unauthorized role/);

    let current = reminded;
    for (const inst of current.installments) {
      current = recordInstallmentPayment(
        current,
        inst.installmentNumber,
        inst.amountPaise,
        receptionistActor,
        `PAY-${inst.installmentNumber}`,
        `pay-rec-${inst.installmentNumber}`
      );
    }
    expect(current.status).toBe('Completed');
    expect(current.remainingBalancePaise).toBe(0);
    expect(current.installments.every((i) => i.status === 'Paid' && i.paymentRecordId)).toBe(true);
  });

  it('6. Zero-PII audit sanitization, analytics breakdowns, zero-PII CSV exports, and EN/HI locales', () => {
    const prog = buildSampleProgram();
    const app = createFinancialAssistanceApplication(
      {
        patientId: 'pat-doc-fictional-1',
        patientCode: 'PAT-9001',
        patientName: 'Aarav Fictional',
        patientPhone: '9000000001',
        branchId: 'branch-main',
        programId: prog.id,
        requestedAmountPaise: toPaise(5000),
        requestedReason: 'Sensitive ID 1234 5678 9012 and ABCDE1234F should never appear in audits.',
      },
      prog,
      receptionistActor,
      0,
      []
    );

    const sanitized = sanitizeAssistanceAuditNotes(
      'Uploaded declaration 1234-5678-9012 and ABCDE1234F for verification'
    );
    expect(sanitized).not.toContain('1234-5678-9012');
    expect(sanitized).not.toContain('ABCDE1234F');
    expect(sanitized).toContain('[redacted-id]');

    const analytics = computeFinancialAssistanceAnalytics([prog], [app], [], '2026-12-15');
    expect(analytics.activeProgramsCount).toBe(1);
    expect(analytics.expiringProgramsCount).toBe(1);
    expect(analytics.pendingReviewCount).toBe(1);
    expect(analytics.branchBreakdown[0].branchId).toBe('branch-main');
    expect(analytics.monthlyTrends).toHaveLength(1);

    const appCsv = exportFinancialAssistanceSanitizedCsv([app]);
    expect(appCsv).toContain(app.applicationNumber);
    expect(appCsv).not.toContain('Aarav Fictional');
    expect(appCsv).not.toContain('9000000001');

    const plan = createPaymentSupportPlan(
      {
        patientId: 'pat-doc-fictional-1',
        patientCode: 'PAT-9001',
        patientName: 'Aarav Fictional',
        branchId: 'branch-main',
        invoiceId: 'inv-1',
        invoiceNumber: 'INV-2026-0001',
        supportType: 'Due Date Extension',
        reason: 'Salary cycle alignment.',
        originalInvoiceAmountPaise: toPaise(3000),
        subsidizedPayablePaise: toPaise(3000),
        extendedDueDate: '2026-05-01',
      },
      patientActor,
      0
    );
    const planCsv = exportPaymentSupportSanitizedCsv([plan]);
    expect(planCsv).toContain(plan.supportCode);
    expect(planCsv).not.toContain('Aarav Fictional');

    // Bilingual dictionary checks
    expect(en.nav.financialAssistance).toBeTruthy();
    expect(hi.nav.financialAssistance).toBeTruthy();
    expect(Object.keys(en.financialAssistance).length).toBe(Object.keys(hi.financialAssistance).length);
  });
});
