/**
 * PHASE 90: CLINIC PATIENT FINANCIAL ASSISTANCE, SUBSIDY & PAYMENT SUPPORT MANAGEMENT
 *
 * Core domain logic for:
 * 1. Financial assistance programme policies and budget management.
 * 2. Patient assistance applications and duplicate-prevention.
 * 3. Human-controlled review and approval workflows with separation of duties (submitter !== approver)
 *    and mandatory dual-level authorization for high-value thresholds.
 * 4. Invoice subsidy adjustments with integer-paise precision and zero negative balances.
 * 5. Structured payment support plans (deferrals, extensions, installments).
 * 6. Append-only audit trails with sensitive document sanitization.
 * 7. Privacy-safe analytics and zero-PII CSV reporting.
 */

import {
  AssistanceCategory,
  AssistanceProgramStatus,
  AssistanceApplicationStatus,
  PaymentSupportType,
  PaymentSupportStatus,
  AssistanceDocumentRef,
  AssistanceChecklistItem,
  AssistancePolicyVersion,
  FinancialAssistanceProgramRecord,
  AssistanceDecisionSnapshot,
  AssistanceAuditAction,
  AssistanceAuditHistoryEntry,
  FinancialAssistanceApplicationRecord,
  PaymentSupportInstallment,
  PaymentSupportRecord,
  FinancialAssistanceAnalyticsSummary,
  Invoice,
  StaffRole,
} from '../types/clinic';

export interface AssistanceActorContext {
  uid: string;
  name: string;
  role: StaffRole | 'Patient';
  branchId?: string;
}

export const DEFAULT_SECOND_APPROVAL_THRESHOLD_PAISE = 1000000; // ₹10,000 in integer paise

/**
 * Format integer paise into displayable INR currency string.
 */
export function formatPaise(paise: number): string {
  const safePaise = Math.max(0, Math.round(paise || 0));
  const rupees = (safePaise / 100).toFixed(2);
  return `₹${rupees}`;
}

/**
 * Parse INR amount string or number into exact integer paise.
 */
export function toPaise(rupees: number | string): number {
  const num = typeof rupees === 'string' ? parseFloat(rupees) : rupees;
  if (isNaN(num) || num < 0) return 0;
  return Math.round(num * 100);
}

/**
 * Helper to generate random hex/timestamp reference code.
 */
export function generateReferenceCode(prefix: string, sequenceNumber: number): string {
  const year = new Date().getFullYear();
  const padded = String(sequenceNumber).padStart(4, '0');
  return `${prefix}-${year}-${padded}`;
}

/**
 * Append-only audit entry builder.
 */
export function createAssistanceAuditEntry(
  action: AssistanceAuditAction,
  actor: AssistanceActorContext,
  notes?: string,
  previousStatus?: string,
  newStatus?: string
): AssistanceAuditHistoryEntry {
  return {
    id: `fa-audit-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString(),
    action,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    notes: notes ? notes.trim().substring(0, 500) : undefined,
    previousStatus,
    newStatus,
  };
}

// ============================================================================
// 1. PROGRAMME MANAGEMENT
// ============================================================================

export interface CreateProgramInput {
  name: string;
  description: string;
  category: AssistanceCategory;
  effectiveStartDate: string;
  effectiveEndDate?: string;
  applicableBranchIds: string[];
  assistanceType: 'Fixed' | 'Percentage' | 'Hybrid';
  maxAssistanceLimitPaise: number;
  maxPercentage?: number;
  secondLevelApprovalThresholdPaise?: number;
  totalBudgetPaise: number;
  eligibilityCriteria: string[];
  requiredDocumentTypes: string[];
}

export function createFinancialAssistanceProgram(
  input: CreateProgramInput,
  actor: AssistanceActorContext,
  existingProgramsCount: number
): FinancialAssistanceProgramRecord {
  const now = new Date().toISOString();
  const id = `fap-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const code = generateReferenceCode('FAP', existingProgramsCount + 1);

  const initialVersion: AssistancePolicyVersion = {
    version: 1,
    effectiveFrom: input.effectiveStartDate || now.split('T')[0],
    updatedByUid: actor.uid,
    updatedByName: actor.name,
    summaryOfChanges: 'Initial programme policy configuration',
    maxAssistanceLimitPaise: Math.max(0, Math.round(input.maxAssistanceLimitPaise)),
    maxPercentage: input.maxPercentage,
    requiredDocumentTypes: [...input.requiredDocumentTypes],
  };

  return {
    id,
    code,
    name: input.name.trim(),
    description: input.description.trim(),
    category: input.category,
    status: 'Active',
    effectiveStartDate: input.effectiveStartDate,
    effectiveEndDate: input.effectiveEndDate,
    applicableBranchIds: input.applicableBranchIds.length > 0 ? input.applicableBranchIds : ['all'],
    assistanceType: input.assistanceType,
    maxAssistanceLimitPaise: Math.max(0, Math.round(input.maxAssistanceLimitPaise)),
    maxPercentage: input.maxPercentage,
    secondLevelApprovalThresholdPaise:
      input.secondLevelApprovalThresholdPaise !== undefined
        ? Math.max(0, Math.round(input.secondLevelApprovalThresholdPaise))
        : DEFAULT_SECOND_APPROVAL_THRESHOLD_PAISE,
    totalBudgetPaise: Math.max(0, Math.round(input.totalBudgetPaise)),
    totalUtilizedPaise: 0,
    eligibilityCriteria: [...input.eligibilityCriteria],
    requiredDocumentTypes: [...input.requiredDocumentTypes],
    version: 1,
    policyHistory: [initialVersion],
    createdByUid: actor.uid,
    createdByName: actor.name,
    createdAt: now,
    updatedAt: now,
  };
}

export function updateFinancialAssistanceProgram(
  program: FinancialAssistanceProgramRecord,
  updates: Partial<CreateProgramInput>,
  actor: AssistanceActorContext,
  changeSummary: string
): FinancialAssistanceProgramRecord {
  const now = new Date().toISOString();
  const newVersionNumber = program.version + 1;

  const newVersion: AssistancePolicyVersion = {
    version: newVersionNumber,
    effectiveFrom: now.split('T')[0],
    updatedByUid: actor.uid,
    updatedByName: actor.name,
    summaryOfChanges: changeSummary.trim() || `Policy revision v${newVersionNumber}`,
    maxAssistanceLimitPaise:
      updates.maxAssistanceLimitPaise !== undefined
        ? Math.max(0, Math.round(updates.maxAssistanceLimitPaise))
        : program.maxAssistanceLimitPaise,
    maxPercentage: updates.maxPercentage !== undefined ? updates.maxPercentage : program.maxPercentage,
    requiredDocumentTypes: updates.requiredDocumentTypes
      ? [...updates.requiredDocumentTypes]
      : [...program.requiredDocumentTypes],
  };

  return {
    ...program,
    ...updates,
    maxAssistanceLimitPaise:
      updates.maxAssistanceLimitPaise !== undefined
        ? Math.max(0, Math.round(updates.maxAssistanceLimitPaise))
        : program.maxAssistanceLimitPaise,
    totalBudgetPaise:
      updates.totalBudgetPaise !== undefined
        ? Math.max(0, Math.round(updates.totalBudgetPaise))
        : program.totalBudgetPaise,
    secondLevelApprovalThresholdPaise:
      updates.secondLevelApprovalThresholdPaise !== undefined
        ? Math.max(0, Math.round(updates.secondLevelApprovalThresholdPaise))
        : program.secondLevelApprovalThresholdPaise,
    version: newVersionNumber,
    policyHistory: [...program.policyHistory, newVersion],
    updatedAt: now,
  };
}

export function setFinancialAssistanceProgramStatus(
  program: FinancialAssistanceProgramRecord,
  newStatus: AssistanceProgramStatus,
  actor: AssistanceActorContext
): FinancialAssistanceProgramRecord {
  return {
    ...program,
    status: newStatus,
    updatedAt: new Date().toISOString(),
  };
}

// ============================================================================
// 2. PATIENT ASSISTANCE APPLICATIONS
// ============================================================================

export interface CreateApplicationInput {
  patientId: string;
  patientCode: string;
  patientName: string;
  patientPhone: string;
  branchId: string;
  programId: string;
  requestedAmountPaise: number;
  requestedPercentage?: number;
  requestedReason: string;
  documents?: AssistanceDocumentRef[];
  eligibilityChecklist?: AssistanceChecklistItem[];
  isDraft?: boolean;
}

/**
 * Checks if a patient can apply for a programme.
 * A patient cannot have multiple active applications in the same programme simultaneously.
 */
export function canPatientApplyForProgram(
  patientId: string,
  programId: string,
  existingApplications: FinancialAssistanceApplicationRecord[]
): { allowed: boolean; reason?: string } {
  const activeStatuses: AssistanceApplicationStatus[] = [
    'Draft',
    'Submitted',
    'Under Review',
    'More Information Required',
    'Approved',
    'Partially Approved',
  ];

  const existingActive = existingApplications.find(
    (app) =>
      app.patientId === patientId &&
      app.programId === programId &&
      activeStatuses.includes(app.status)
  );

  if (existingActive) {
    return {
      allowed: false,
      reason: `Patient already has an active application (${existingActive.applicationNumber}) with status "${existingActive.status}" for this programme.`,
    };
  }

  return { allowed: true };
}

export function createFinancialAssistanceApplication(
  input: CreateApplicationInput,
  program: FinancialAssistanceProgramRecord,
  actor: AssistanceActorContext,
  existingApplicationsCount: number,
  allApplicationsForPatient: FinancialAssistanceApplicationRecord[] = []
): FinancialAssistanceApplicationRecord {
  // Validate duplicate prevention
  const eligibility = canPatientApplyForProgram(input.patientId, program.id, allApplicationsForPatient);
  if (!eligibility.allowed) {
    throw new Error(eligibility.reason || 'Duplicate application not permitted');
  }

  const now = new Date().toISOString();
  const id = `faa-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const applicationNumber = generateReferenceCode('FAA', existingApplicationsCount + 1);

  const requestedAmountPaise = Math.max(0, Math.round(input.requestedAmountPaise));
  const requiresSecondApproval =
    requestedAmountPaise > program.secondLevelApprovalThresholdPaise;

  const initialStatus: AssistanceApplicationStatus = input.isDraft ? 'Draft' : 'Submitted';

  const initialAudit = createAssistanceAuditEntry(
    input.isDraft ? 'Application Draft Created' : 'Application Submitted',
    actor,
    `Application ${applicationNumber} created for ${program.name}. Requested: ${formatPaise(requestedAmountPaise)}`,
    undefined,
    initialStatus
  );

  // Initialize checklist from program criteria
  const checklist: AssistanceChecklistItem[] =
    input.eligibilityChecklist && input.eligibilityChecklist.length > 0
      ? input.eligibilityChecklist
      : program.eligibilityCriteria.map((criterion, idx) => ({
          id: `crit-${idx + 1}`,
          criterion,
          satisfied: false,
        }));

  return {
    id,
    applicationNumber,
    patientId: input.patientId,
    patientCode: input.patientCode,
    patientName: input.patientName,
    patientPhone: input.patientPhone,
    branchId: input.branchId,
    programId: program.id,
    programName: program.name,
    category: program.category,
    requestedAmountPaise,
    requestedPercentage: input.requestedPercentage,
    requestedReason: input.requestedReason.trim(),
    status: initialStatus,
    submittedByUid: actor.uid,
    submittedByName: actor.name,
    submittedByRole: actor.role,
    submittedAt: now,
    documents: input.documents ? [...input.documents] : [],
    eligibilityChecklist: checklist,
    approvedAmountPaise: 0,
    utilizedAmountPaise: 0,
    remainingApprovedAmountPaise: 0,
    appliedInvoiceIds: [],
    requiresSecondApproval,
    revision: 1,
    history: [initialAudit],
    createdAt: now,
    updatedAt: now,
  };
}

export function assignApplicationReviewer(
  application: FinancialAssistanceApplicationRecord,
  reviewerUid: string,
  reviewerName: string,
  reviewerRole: StaffRole,
  actor: AssistanceActorContext
): FinancialAssistanceApplicationRecord {
  const now = new Date().toISOString();
  const audit = createAssistanceAuditEntry(
    'Reviewer Assigned',
    actor,
    `Reviewer assigned: ${reviewerName} (${reviewerRole})`,
    application.status,
    'Under Review'
  );

  return {
    ...application,
    status: 'Under Review',
    assignedReviewerUid: reviewerUid,
    assignedReviewerName: reviewerName,
    assignedReviewerRole: reviewerRole,
    assignedAt: now,
    history: [...application.history, audit],
    updatedAt: now,
  };
}

export function requestMoreApplicationInfo(
  application: FinancialAssistanceApplicationRecord,
  notes: string,
  actor: AssistanceActorContext
): FinancialAssistanceApplicationRecord {
  if (!notes || notes.trim().length === 0) {
    throw new Error('Specific information request notes are required.');
  }

  const now = new Date().toISOString();
  const audit = createAssistanceAuditEntry(
    'More Information Requested',
    actor,
    `Additional documentation requested: ${notes.trim()}`,
    application.status,
    'More Information Required'
  );

  return {
    ...application,
    status: 'More Information Required',
    moreInfoRequestedNotes: notes.trim(),
    moreInfoRequestedAt: now,
    history: [...application.history, audit],
    updatedAt: now,
  };
}

export function submitAdditionalApplicationInfo(
  application: FinancialAssistanceApplicationRecord,
  additionalDocuments: AssistanceDocumentRef[],
  patientNotes: string,
  actor: AssistanceActorContext
): FinancialAssistanceApplicationRecord {
  const now = new Date().toISOString();
  const audit = createAssistanceAuditEntry(
    'More Information Provided',
    actor,
    `Additional documentation submitted. Notes: ${patientNotes || 'Documents uploaded.'}`,
    application.status,
    'Under Review'
  );

  return {
    ...application,
    status: 'Under Review',
    documents: [...application.documents, ...additionalDocuments],
    moreInfoSubmittedAt: now,
    history: [...application.history, audit],
    updatedAt: now,
  };
}

// ============================================================================
// 3. HUMAN-CONTROLLED REVIEW & APPROVAL WORKFLOW
// ============================================================================

export interface ApplicationDecisionInput {
  decision: 'Approved' | 'Partially Approved' | 'Rejected';
  approvedAmountPaise?: number;
  approvedPercentage?: number;
  reason?: string; // Mandatory if Rejected or Partially Approved
  specialConditions?: string;
  validUntil?: string;
  checklistUpdates?: AssistanceChecklistItem[];
  reviewerNotes?: string;
}

/**
 * Validates separation of duties and decision constraints.
 */
export function recordApplicationDecision(
  application: FinancialAssistanceApplicationRecord,
  program: FinancialAssistanceProgramRecord,
  decisionInput: ApplicationDecisionInput,
  firstActor: AssistanceActorContext,
  secondActor?: AssistanceActorContext
): FinancialAssistanceApplicationRecord {
  // RULE 1: Separation of duties — the submitter CANNOT approve their own application
  if (application.submittedByUid === firstActor.uid) {
    throw new Error(
      'Separation of duties violation: The submitter cannot approve or reject their own assistance application.'
    );
  }

  // Mandatory reason check for Rejection or Partial Approval
  if (
    (decisionInput.decision === 'Rejected' || decisionInput.decision === 'Partially Approved') &&
    (!decisionInput.reason || decisionInput.reason.trim().length === 0)
  ) {
    throw new Error(
      `Mandatory reason required for decision "${decisionInput.decision}". Please specify the rationale.`
    );
  }

  const now = new Date().toISOString();
  let finalStatus: AssistanceApplicationStatus = decisionInput.decision;
  let approvedPaise = 0;

  if (decisionInput.decision === 'Approved' || decisionInput.decision === 'Partially Approved') {
    const rawApproved = decisionInput.approvedAmountPaise ?? application.requestedAmountPaise;
    approvedPaise = Math.min(
      Math.max(0, Math.round(rawApproved)),
      program.maxAssistanceLimitPaise,
      application.requestedAmountPaise
    );

    // Check if second-level approval is required
    if (application.requiresSecondApproval) {
      if (!secondActor) {
        // Only first-level approval provided: status remains Under Review awaiting second authorization
        finalStatus = 'Under Review';
      } else {
        // Second approver must be distinct from both the submitter and the first approver
        if (secondActor.uid === application.submittedByUid) {
          throw new Error(
            'Separation of duties violation: Second approver cannot be the application submitter.'
          );
        }
        if (secondActor.uid === firstActor.uid) {
          throw new Error(
            'Dual-authorization required: Second approver must be a distinct authorized staff member.'
          );
        }
      }
    }
  }

  const isFullyApproved = finalStatus === 'Approved' || finalStatus === 'Partially Approved';

  const snapshot: AssistanceDecisionSnapshot = {
    decision: decisionInput.decision,
    approvedAmountPaise: approvedPaise,
    approvedPercentage: decisionInput.approvedPercentage,
    decisionDate: now,
    firstApproverUid: firstActor.uid,
    firstApproverName: firstActor.name,
    firstApproverRole: firstActor.role as StaffRole,
    secondApproverUid: secondActor?.uid,
    secondApproverName: secondActor?.name,
    secondApproverRole: secondActor?.role as StaffRole,
    secondApprovedAt: secondActor ? now : undefined,
    reason: decisionInput.reason?.trim(),
    specialConditions: decisionInput.specialConditions?.trim(),
    validUntil: decisionInput.validUntil,
  };

  const auditAction: AssistanceAuditAction =
    decisionInput.decision === 'Rejected'
      ? 'Application Rejected'
      : finalStatus === 'Under Review'
      ? 'First Level Approved'
      : decisionInput.decision === 'Partially Approved'
      ? 'Partially Approved'
      : 'Fully Approved';

  const auditNote =
    decisionInput.decision === 'Rejected'
      ? `Rejected by ${firstActor.name}. Reason: ${decisionInput.reason}`
      : finalStatus === 'Under Review'
      ? `First-level approved by ${firstActor.name} (${formatPaise(approvedPaise)}). Awaiting second-level authorization.`
      : `Approved ${formatPaise(approvedPaise)} by ${firstActor.name}${
          secondActor ? ` and verified by ${secondActor.name}` : ''
        }.`;

  const audit = createAssistanceAuditEntry(
    auditAction,
    firstActor,
    auditNote,
    application.status,
    finalStatus
  );

  return {
    ...application,
    status: finalStatus,
    approvedAmountPaise: isFullyApproved ? approvedPaise : 0,
    remainingApprovedAmountPaise: isFullyApproved ? approvedPaise : 0,
    utilizedAmountPaise: 0,
    eligibilityChecklist: decisionInput.checklistUpdates || application.eligibilityChecklist,
    reviewerNotes: decisionInput.reviewerNotes || application.reviewerNotes,
    rejectionReason: decisionInput.decision === 'Rejected' ? decisionInput.reason : undefined,
    partialApprovalReason:
      decisionInput.decision === 'Partially Approved' ? decisionInput.reason : undefined,
    decision: snapshot,
    revision: application.revision + 1,
    history: [...application.history, audit],
    updatedAt: now,
  };
}

// ============================================================================
// 4. BILLING & INVOICE INTEGRATION
// ============================================================================

export interface SubsidyAdjustmentCalculationResult {
  grossTotalPaise: number;
  subsidyPaise: number;
  netPatientPayablePaise: number;
  remainingApprovedPaiseAfterAdjustment: number;
  valid: boolean;
  message?: string;
}

/**
 * Calculates subsidy application to an invoice with integer-paise precision.
 * Guarantees zero negative balances.
 */
export function calculateInvoiceSubsidyAdjustment(
  invoice: Invoice,
  application: FinancialAssistanceApplicationRecord,
  requestedSubsidyPaise?: number
): SubsidyAdjustmentCalculationResult {
  if (invoice.status === 'Cancelled') {
    return {
      grossTotalPaise: 0,
      subsidyPaise: 0,
      netPatientPayablePaise: 0,
      remainingApprovedPaiseAfterAdjustment: application.remainingApprovedAmountPaise,
      valid: false,
      message: 'Cannot apply assistance subsidy to a cancelled invoice.',
    };
  }

  if (application.status !== 'Approved' && application.status !== 'Partially Approved') {
    return {
      grossTotalPaise: 0,
      subsidyPaise: 0,
      netPatientPayablePaise: 0,
      remainingApprovedPaiseAfterAdjustment: application.remainingApprovedAmountPaise,
      valid: false,
      message: 'Financial assistance application must be Approved or Partially Approved.',
    };
  }

  if (application.remainingApprovedAmountPaise <= 0) {
    return {
      grossTotalPaise: 0,
      subsidyPaise: 0,
      netPatientPayablePaise: 0,
      remainingApprovedPaiseAfterAdjustment: 0,
      valid: false,
      message: 'No remaining assistance subsidy balance available on this approval.',
    };
  }

  // Gross total in paise from invoice grandTotal or originalGrandTotalPaise
  const grossTotalPaise =
    invoice.originalGrandTotalPaise !== undefined
      ? invoice.originalGrandTotalPaise
      : Math.round(invoice.grandTotal * 100);

  // Maximum subsidy allowed cannot exceed gross invoice total or application remaining balance
  const maxAvailablePaise = Math.min(grossTotalPaise, application.remainingApprovedAmountPaise);

  const desiredPaise =
    requestedSubsidyPaise !== undefined
      ? Math.max(0, Math.round(requestedSubsidyPaise))
      : maxAvailablePaise;

  const subsidyPaise = Math.min(desiredPaise, maxAvailablePaise);
  const netPatientPayablePaise = Math.max(0, grossTotalPaise - subsidyPaise);
  const remainingApprovedPaiseAfterAdjustment = application.remainingApprovedAmountPaise - subsidyPaise;

  return {
    grossTotalPaise,
    subsidyPaise,
    netPatientPayablePaise,
    remainingApprovedPaiseAfterAdjustment,
    valid: true,
  };
}

/**
 * Applies approved assistance subsidy to an invoice and records update.
 */
export function applyAssistanceSubsidyToInvoice(
  invoice: Invoice,
  application: FinancialAssistanceApplicationRecord,
  subsidyPaise: number,
  actor: AssistanceActorContext
): {
  updatedInvoice: Invoice;
  updatedApplication: FinancialAssistanceApplicationRecord;
} {
  const calc = calculateInvoiceSubsidyAdjustment(invoice, application, subsidyPaise);
  if (!calc.valid) {
    throw new Error(calc.message || 'Invalid subsidy adjustment calculation.');
  }

  const now = new Date().toISOString();

  const updatedInvoice: Invoice = {
    ...invoice,
    financialAssistanceApplicationId: application.id,
    financialAssistanceProgramId: application.programId,
    subsidyAmountPaise: calc.subsidyPaise,
    subsidyAppliedAt: now,
    subsidyAppliedByUid: actor.uid,
    originalGrandTotalPaise: calc.grossTotalPaise,
    netPatientPayablePaise: calc.netPatientPayablePaise,
    grandTotal: calc.netPatientPayablePaise / 100, // Sync grandTotal in INR
    paymentStatus: calc.netPatientPayablePaise === 0 ? 'Paid' : invoice.paymentStatus,
  };

  const audit = createAssistanceAuditEntry(
    'Subsidy Applied To Invoice',
    actor,
    `Applied ${formatPaise(calc.subsidyPaise)} subsidy to invoice #${invoice.invoiceNumber}. Patient payable: ${formatPaise(calc.netPatientPayablePaise)}.`,
    application.status,
    application.status
  );

  const appliedInvoiceIds = application.appliedInvoiceIds.includes(invoice.id)
    ? application.appliedInvoiceIds
    : [...application.appliedInvoiceIds, invoice.id];

  const updatedApplication: FinancialAssistanceApplicationRecord = {
    ...application,
    utilizedAmountPaise: application.utilizedAmountPaise + calc.subsidyPaise,
    remainingApprovedAmountPaise: calc.remainingApprovedPaiseAfterAdjustment,
    appliedInvoiceIds,
    history: [...application.history, audit],
    updatedAt: now,
  };

  return { updatedInvoice, updatedApplication };
}

// ============================================================================
// 5. PAYMENT SUPPORT WORKFLOWS
// ============================================================================

export interface CreatePaymentSupportInput {
  patientId: string;
  patientCode: string;
  patientName: string;
  branchId: string;
  invoiceId: string;
  invoiceNumber: string;
  supportType: PaymentSupportType;
  reason: string;
  originalInvoiceAmountPaise: number;
  subsidizedPayablePaise: number;
  downPaymentPaise?: number;
  originalDueDate?: string;
  extendedDueDate?: string;
  numberOfInstallments?: number;
  frequency?: 'Weekly' | 'Bi-weekly' | 'Monthly';
}

export function createPaymentSupportPlan(
  input: CreatePaymentSupportInput,
  actor: AssistanceActorContext,
  existingSupportCount: number
): PaymentSupportRecord {
  const now = new Date().toISOString();
  const id = `psr-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const supportCode = generateReferenceCode('PSR', existingSupportCount + 1);

  const subsidizedPayablePaise = Math.max(0, Math.round(input.subsidizedPayablePaise));
  const downPaymentPaise = Math.min(
    Math.max(0, Math.round(input.downPaymentPaise || 0)),
    subsidizedPayablePaise
  );
  const remainingBalancePaise = Math.max(0, subsidizedPayablePaise - downPaymentPaise);

  const installments: PaymentSupportInstallment[] = [];

  if (input.supportType === 'Partial Payment Plan' && remainingBalancePaise > 0) {
    const count = Math.max(2, Math.min(12, input.numberOfInstallments || 3));
    const baseAmount = Math.floor(remainingBalancePaise / count);
    const remainder = remainingBalancePaise % count;

    const startDate = new Date();
    for (let i = 1; i <= count; i++) {
      const dueDate = new Date(startDate);
      if (input.frequency === 'Weekly') {
        dueDate.setDate(dueDate.getDate() + i * 7);
      } else if (input.frequency === 'Bi-weekly') {
        dueDate.setDate(dueDate.getDate() + i * 14);
      } else {
        dueDate.setMonth(dueDate.getMonth() + i);
      }

      // Add remainder paise to final installment to ensure sum === remainingBalancePaise
      const installmentAmount = i === count ? baseAmount + remainder : baseAmount;

      installments.push({
        installmentNumber: i,
        dueDate: dueDate.toISOString().split('T')[0],
        amountPaise: installmentAmount,
        status: 'Pending',
      });
    }
  }

  const audit = createAssistanceAuditEntry(
    'Payment Support Requested',
    actor,
    `Payment support plan (${input.supportType}) requested for invoice #${input.invoiceNumber}. Remaining balance: ${formatPaise(remainingBalancePaise)}.`,
    undefined,
    'Requested'
  );

  return {
    id,
    supportCode,
    patientId: input.patientId,
    patientCode: input.patientCode,
    patientName: input.patientName,
    branchId: input.branchId,
    invoiceId: input.invoiceId,
    invoiceNumber: input.invoiceNumber,
    supportType: input.supportType,
    status: 'Requested',
    requestedByUid: actor.uid,
    requestedByName: actor.name,
    requestedAt: now,
    reason: input.reason.trim(),
    originalInvoiceAmountPaise: Math.max(0, Math.round(input.originalInvoiceAmountPaise)),
    subsidizedPayablePaise,
    downPaymentPaise,
    remainingBalancePaise,
    originalDueDate: input.originalDueDate,
    extendedDueDate: input.extendedDueDate,
    numberOfInstallments: input.numberOfInstallments,
    frequency: input.frequency,
    installments,
    history: [audit],
    reminderSentCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export function approvePaymentSupportPlan(
  record: PaymentSupportRecord,
  actor: AssistanceActorContext
): PaymentSupportRecord {
  // Separation of duties check
  if (record.requestedByUid === actor.uid) {
    throw new Error(
      'Separation of duties violation: The requester cannot approve their own payment support request.'
    );
  }

  const now = new Date().toISOString();
  const audit = createAssistanceAuditEntry(
    'Payment Support Approved',
    actor,
    `Payment support plan ${record.supportCode} approved by ${actor.name}.`,
    record.status,
    'Active'
  );

  return {
    ...record,
    status: 'Active',
    approvedByUid: actor.uid,
    approvedByName: actor.name,
    approvedAt: now,
    history: [...record.history, audit],
    updatedAt: now,
  };
}

export function recordInstallmentPayment(
  record: PaymentSupportRecord,
  installmentNumber: number,
  paidPaise: number,
  actor: AssistanceActorContext,
  receiptNumber?: string
): PaymentSupportRecord {
  const now = new Date().toISOString();
  let remainingTotal = record.remainingBalancePaise;

  const updatedInstallments = record.installments.map((inst) => {
    if (inst.installmentNumber === installmentNumber && inst.status !== 'Paid') {
      const amountPaid = Math.min(inst.amountPaise, Math.max(0, Math.round(paidPaise)));
      remainingTotal = Math.max(0, remainingTotal - amountPaid);
      return {
        ...inst,
        status: 'Paid' as const,
        paidAmountPaise: amountPaid,
        paidAt: now,
        receiptNumber: receiptNumber || `RCP-${Date.now().toString().slice(-6)}`,
      };
    }
    return inst;
  });

  const allCompleted = updatedInstallments.every((inst) => inst.status === 'Paid');

  const audit = createAssistanceAuditEntry(
    allCompleted ? 'Payment Support Completed' : 'Installment Recorded',
    actor,
    `Installment #${installmentNumber} of ${formatPaise(paidPaise)} recorded. Remaining plan balance: ${formatPaise(remainingTotal)}.`,
    record.status,
    allCompleted ? 'Completed' : record.status
  );

  return {
    ...record,
    status: allCompleted ? 'Completed' : record.status,
    remainingBalancePaise: remainingTotal,
    installments: updatedInstallments,
    history: [...record.history, audit],
    updatedAt: now,
  };
}

// ============================================================================
// 6. REPORTS & ANALYTICS (ZERO PII)
// ============================================================================

export function computeFinancialAssistanceAnalytics(
  programs: FinancialAssistanceProgramRecord[],
  applications: FinancialAssistanceApplicationRecord[],
  paymentSupportList: PaymentSupportRecord[]
): FinancialAssistanceAnalyticsSummary {
  const totalProgramsCount = programs.length;
  const activeProgramsCount = programs.filter((p) => p.status === 'Active').length;
  const totalApplicationsCount = applications.length;
  const pendingReviewCount = applications.filter((a) =>
    ['Submitted', 'Under Review', 'More Information Required'].includes(a.status)
  ).length;
  const approvedApplicationsCount = applications.filter((a) =>
    ['Approved', 'Partially Approved'].includes(a.status)
  ).length;
  const rejectedApplicationsCount = applications.filter((a) => a.status === 'Rejected').length;

  const totalAllocatedBudgetPaise = programs.reduce((acc, p) => acc + p.totalBudgetPaise, 0);
  const totalApprovedAssistancePaise = applications.reduce((acc, a) => acc + a.approvedAmountPaise, 0);
  const totalUtilizedSubsidyPaise = applications.reduce((acc, a) => acc + a.utilizedAmountPaise, 0);

  const activePlans = paymentSupportList.filter((p) => p.status === 'Active');
  const totalActivePaymentPlansCount = activePlans.length;
  const totalPaymentPlanOutstandingPaise = activePlans.reduce(
    (acc, p) => acc + p.remainingBalancePaise,
    0
  );

  const now = new Date().toISOString().split('T')[0];
  let overdueInstallmentsCount = 0;
  for (const plan of activePlans) {
    for (const inst of plan.installments) {
      if (inst.status === 'Pending' && inst.dueDate < now) {
        overdueInstallmentsCount++;
      }
    }
  }

  // Branch breakdowns
  const branchMap: Record<
    string,
    { applicationsCount: number; approvedAmountPaise: number; utilizedAmountPaise: number; activePaymentPlansCount: number }
  > = {};

  for (const app of applications) {
    const bId = app.branchId || 'default-branch';
    if (!branchMap[bId]) {
      branchMap[bId] = {
        applicationsCount: 0,
        approvedAmountPaise: 0,
        utilizedAmountPaise: 0,
        activePaymentPlansCount: 0,
      };
    }
    branchMap[bId].applicationsCount++;
    branchMap[bId].approvedAmountPaise += app.approvedAmountPaise;
    branchMap[bId].utilizedAmountPaise += app.utilizedAmountPaise;
  }

  for (const plan of activePlans) {
    const bId = plan.branchId || 'default-branch';
    if (!branchMap[bId]) {
      branchMap[bId] = {
        applicationsCount: 0,
        approvedAmountPaise: 0,
        utilizedAmountPaise: 0,
        activePaymentPlansCount: 0,
      };
    }
    branchMap[bId].activePaymentPlansCount++;
  }

  const branchBreakdown = Object.entries(branchMap).map(([branchId, stats]) => ({
    branchId,
    ...stats,
  }));

  // Category breakdowns
  const categoryMap: Record<string, { applicationsCount: number; approvedAmountPaise: number }> = {};
  for (const app of applications) {
    const cat = app.category;
    if (!categoryMap[cat]) {
      categoryMap[cat] = { applicationsCount: 0, approvedAmountPaise: 0 };
    }
    categoryMap[cat].applicationsCount++;
    categoryMap[cat].approvedAmountPaise += app.approvedAmountPaise;
  }

  const categoryBreakdown = Object.entries(categoryMap).map(([category, stats]) => ({
    category: category as AssistanceCategory,
    ...stats,
  }));

  return {
    totalProgramsCount,
    activeProgramsCount,
    totalApplicationsCount,
    pendingReviewCount,
    approvedApplicationsCount,
    rejectedApplicationsCount,
    totalAllocatedBudgetPaise,
    totalApprovedAssistancePaise,
    totalUtilizedSubsidyPaise,
    totalActivePaymentPlansCount,
    totalPaymentPlanOutstandingPaise,
    overdueInstallmentsCount,
    branchBreakdown,
    categoryBreakdown,
  };
}

/**
 * Generates privacy-compliant CSV report with ZERO PII (no names, no phones, no personal docs).
 */
export function exportFinancialAssistanceSanitizedCsv(
  applications: FinancialAssistanceApplicationRecord[]
): string {
  const headers = [
    'Application Number',
    'Branch ID',
    'Category',
    'Status',
    'Requested Amount (INR)',
    'Approved Amount (INR)',
    'Utilized Amount (INR)',
    'Remaining Approved (INR)',
    'Requires Dual Approval',
    'Decision Date',
    'Reviewer Role',
  ];

  const rows = applications.map((app) => [
    app.applicationNumber,
    app.branchId,
    `"${app.category}"`,
    app.status,
    (app.requestedAmountPaise / 100).toFixed(2),
    (app.approvedAmountPaise / 100).toFixed(2),
    (app.utilizedAmountPaise / 100).toFixed(2),
    (app.remainingApprovedAmountPaise / 100).toFixed(2),
    app.requiresSecondApproval ? 'Yes' : 'No',
    app.decision?.decisionDate ? app.decision.decisionDate.split('T')[0] : 'N/A',
    app.decision?.firstApproverRole || 'N/A',
  ]);

  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}
