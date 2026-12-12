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
 * Strip sensitive personal doc numbers or phone numbers from audit strings.
 */
export function sanitizeAssistanceAuditNotes(notes?: string): string | undefined {
  if (!notes) return undefined;
  return notes
    .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[redacted-id]')
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, '[redacted-id]')
    .trim()
    .substring(0, 500);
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
    notes: sanitizeAssistanceAuditNotes(notes),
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

function assertProgramConfigAdmin(actor: AssistanceActorContext): void {
  if (actor.role !== 'Admin') {
    throw new Error('Only clinic Admin staff can create, modify, or change the status of assistance programmes.');
  }
}

function validateProgramDatesAndLimits(input: {
  name?: string;
  effectiveStartDate?: string;
  effectiveEndDate?: string;
  assistanceType?: 'Fixed' | 'Percentage' | 'Hybrid';
  maxPercentage?: number;
  maxAssistanceLimitPaise?: number;
  totalBudgetPaise?: number;
}): void {
  if (input.name !== undefined && input.name.trim().length === 0) {
    throw new Error('Programme name is required.');
  }
  if (
    input.effectiveStartDate &&
    input.effectiveEndDate &&
    input.effectiveEndDate < input.effectiveStartDate
  ) {
    throw new Error('Programme effective end date cannot be earlier than start date.');
  }
  if (
    (input.assistanceType === 'Percentage' || input.assistanceType === 'Hybrid') &&
    input.maxPercentage !== undefined &&
    (input.maxPercentage <= 0 || input.maxPercentage > 100)
  ) {
    throw new Error('Percentage assistance cap must be between 1% and 100%.');
  }
  if (input.maxAssistanceLimitPaise !== undefined && input.maxAssistanceLimitPaise < 0) {
    throw new Error('Maximum assistance limit cannot be negative.');
  }
  if (input.totalBudgetPaise !== undefined && input.totalBudgetPaise < 0) {
    throw new Error('Total budget cannot be negative.');
  }
}

export function isProgramApplicableForPatient(
  program: FinancialAssistanceProgramRecord,
  branchId: string,
  asOfDate: string = new Date().toISOString().split('T')[0]
): { applicable: boolean; reason?: string } {
  if (program.status !== 'Active') {
    return {
      applicable: false,
      reason: `Programme "${program.name}" is currently ${program.status} and not accepting applications.`,
    };
  }
  if (program.effectiveStartDate && asOfDate < program.effectiveStartDate) {
    return {
      applicable: false,
      reason: `Programme "${program.name}" is not yet effective until ${program.effectiveStartDate}.`,
    };
  }
  if (program.effectiveEndDate && asOfDate > program.effectiveEndDate) {
    return {
      applicable: false,
      reason: `Programme "${program.name}" expired on ${program.effectiveEndDate}.`,
    };
  }
  const branchMatches =
    program.applicableBranchIds.includes('all') ||
    program.applicableBranchIds.includes(branchId);
  if (!branchMatches) {
    return {
      applicable: false,
      reason: `Programme "${program.name}" is not available for branch "${branchId}".`,
    };
  }
  return { applicable: true };
}

export function createFinancialAssistanceProgram(
  input: CreateProgramInput,
  actor: AssistanceActorContext,
  existingProgramsCount: number
): FinancialAssistanceProgramRecord {
  assertProgramConfigAdmin(actor);
  validateProgramDatesAndLimits(input);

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
    effectiveEndDate: input.effectiveEndDate || undefined,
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
  assertProgramConfigAdmin(actor);
  validateProgramDatesAndLimits({
    name: updates.name,
    effectiveStartDate: updates.effectiveStartDate ?? program.effectiveStartDate,
    effectiveEndDate: updates.effectiveEndDate ?? program.effectiveEndDate,
    assistanceType: updates.assistanceType ?? program.assistanceType,
    maxPercentage: updates.maxPercentage ?? program.maxPercentage,
    maxAssistanceLimitPaise: updates.maxAssistanceLimitPaise,
    totalBudgetPaise: updates.totalBudgetPaise,
  });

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
    name: updates.name !== undefined ? updates.name.trim() : program.name,
    description: updates.description !== undefined ? updates.description.trim() : program.description,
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
  assertProgramConfigAdmin(actor);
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
  patientUid?: string;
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
  // Validate programme availability for branch & effective dates
  const progCheck = isProgramApplicableForPatient(program, input.branchId);
  if (!progCheck.applicable) {
    throw new Error(progCheck.reason || 'Financial assistance programme is unavailable.');
  }

  // Validate duplicate prevention
  const eligibility = canPatientApplyForProgram(input.patientId, program.id, allApplicationsForPatient);
  if (!eligibility.allowed) {
    throw new Error(eligibility.reason || 'Duplicate application not permitted');
  }

  if (!input.requestedReason || input.requestedReason.trim().length < 5) {
    throw new Error('Please provide a clear reason for financial assistance (minimum 5 characters).');
  }

  const requestedAmountPaise = Math.max(0, Math.round(input.requestedAmountPaise));
  if (requestedAmountPaise <= 0) {
    throw new Error('Requested assistance amount must be greater than ₹0.00.');
  }

  const now = new Date().toISOString();
  const id = `faa-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const applicationNumber = generateReferenceCode('FAA', existingApplicationsCount + 1);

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
    patientUid: input.patientUid,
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

export function submitDraftApplication(
  application: FinancialAssistanceApplicationRecord,
  actor: AssistanceActorContext
): FinancialAssistanceApplicationRecord {
  if (application.status !== 'Draft') {
    throw new Error('Only Draft applications can be submitted for review.');
  }
  const now = new Date().toISOString();
  const audit = createAssistanceAuditEntry(
    'Application Submitted',
    actor,
    `Draft application ${application.applicationNumber} submitted for human review.`,
    application.status,
    'Submitted'
  );
  return {
    ...application,
    status: 'Submitted',
    submittedAt: now,
    history: [...application.history, audit],
    updatedAt: now,
  };
}

export function withdrawApplication(
  application: FinancialAssistanceApplicationRecord,
  reason: string,
  actor: AssistanceActorContext
): FinancialAssistanceApplicationRecord {
  const withdrawableStatuses: AssistanceApplicationStatus[] = [
    'Draft',
    'Submitted',
    'Under Review',
    'More Information Required',
  ];
  if (!withdrawableStatuses.includes(application.status)) {
    throw new Error(`Cannot withdraw application in "${application.status}" status.`);
  }
  if (application.utilizedAmountPaise > 0) {
    throw new Error('Cannot withdraw an application that already has utilized invoice subsidies.');
  }
  const cleanReason = reason.trim() || 'Withdrawn by requester';
  const now = new Date().toISOString();
  const audit = createAssistanceAuditEntry(
    'Application Withdrawn',
    actor,
    `Application withdrawn: ${cleanReason}`,
    application.status,
    'Withdrawn'
  );
  return {
    ...application,
    status: 'Withdrawn',
    withdrawalReason: cleanReason,
    history: [...application.history, audit],
    updatedAt: now,
  };
}

export function closeApplication(
  application: FinancialAssistanceApplicationRecord,
  reason: string,
  actor: AssistanceActorContext
): FinancialAssistanceApplicationRecord {
  if (actor.role !== 'Admin' && actor.role !== 'Accountant') {
    throw new Error('Only Admin or Accountant staff can close financial assistance applications.');
  }
  if (application.status === 'Closed') {
    throw new Error('Application is already Closed.');
  }
  const cleanReason = reason.trim();
  if (!cleanReason) {
    throw new Error('A closure reason is required.');
  }
  const now = new Date().toISOString();
  const audit = createAssistanceAuditEntry(
    'Application Closed',
    actor,
    `Application closed: ${cleanReason}`,
    application.status,
    'Closed'
  );
  return {
    ...application,
    status: 'Closed',
    closureReason: cleanReason,
    history: [...application.history, audit],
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
  if (actor.role !== 'Admin' && actor.role !== 'Accountant') {
    throw new Error('Only Admin or Accountant staff can assign application reviewers.');
  }
  if (reviewerUid === application.submittedByUid) {
    throw new Error('Separation of duties violation: Submitter cannot be assigned as the approver.');
  }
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
  if (actor.role !== 'Admin' && actor.role !== 'Accountant') {
    throw new Error('Only authorized reviewers (Admin or Accountant) can request additional information.');
  }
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
  if (
    application.status !== 'More Information Required' &&
    application.status !== 'Draft' &&
    application.status !== 'Under Review'
  ) {
    throw new Error(`Cannot submit additional information when status is "${application.status}".`);
  }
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

function assertAuthorizedApprover(actor: AssistanceActorContext): void {
  if (actor.role !== 'Admin' && actor.role !== 'Accountant') {
    throw new Error('Only authorized Admin or Accountant staff can approve or reject assistance applications.');
  }
}

/**
 * Validates separation of duties, dual-level authorization, programme caps, and decision constraints.
 */
export function recordApplicationDecision(
  application: FinancialAssistanceApplicationRecord,
  program: FinancialAssistanceProgramRecord,
  decisionInput: ApplicationDecisionInput,
  firstActor: AssistanceActorContext,
  secondActor?: AssistanceActorContext
): FinancialAssistanceApplicationRecord {
  assertAuthorizedApprover(firstActor);

  // Prevent approving Draft/Withdrawn/Closed/Already finalized applications without explicit revision workflow
  if (
    ['Draft', 'Withdrawn', 'Closed', 'Approved', 'Partially Approved', 'Rejected'].includes(
      application.status
    )
  ) {
    throw new Error(
      `Cannot record initial decision while application is in "${application.status}" status. Use controlled revision workflow for corrections.`
    );
  }

  // Sequential 2nd-level sign-off detection: first-level approval already recorded and awaiting 2nd approver
  if (
    application.requiresSecondApproval &&
    application.status === 'Under Review' &&
    application.decision?.firstApproverUid &&
    !application.decision.secondApproverUid &&
    decisionInput.decision !== 'Rejected' &&
    !secondActor
  ) {
    return recordSecondLevelApproval(
      application,
      program,
      firstActor,
      decisionInput.reviewerNotes
    );
  }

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

  let cappedPercentage = decisionInput.approvedPercentage;
  if (
    cappedPercentage !== undefined &&
    program.maxPercentage !== undefined &&
    cappedPercentage > program.maxPercentage
  ) {
    cappedPercentage = program.maxPercentage;
  }

  if (decisionInput.decision === 'Approved' || decisionInput.decision === 'Partially Approved') {
    const rawApproved = decisionInput.approvedAmountPaise ?? application.requestedAmountPaise;
    if (rawApproved <= 0) {
      throw new Error('Approved assistance amount must be greater than ₹0.00.');
    }
    const remainingProgramBudgetPaise =
      program.totalBudgetPaise > 0
        ? Math.max(0, program.totalBudgetPaise - program.totalUtilizedPaise)
        : Number.MAX_SAFE_INTEGER;

    approvedPaise = Math.min(
      Math.max(0, Math.round(rawApproved)),
      program.maxAssistanceLimitPaise,
      application.requestedAmountPaise,
      remainingProgramBudgetPaise
    );

    if (approvedPaise <= 0) {
      throw new Error('Insufficient remaining programme budget or invalid limit for approval.');
    }

    const requiresDual =
      application.requiresSecondApproval ||
      approvedPaise > program.secondLevelApprovalThresholdPaise;

    if (requiresDual) {
      if (!secondActor) {
        // Only first-level approval provided: status remains Under Review awaiting second authorization
        finalStatus = 'Under Review';
      } else {
        assertAuthorizedApprover(secondActor);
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
    approvedPercentage: cappedPercentage,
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
    rejectionReason: decisionInput.decision === 'Rejected' ? decisionInput.reason?.trim() : undefined,
    partialApprovalReason:
      decisionInput.decision === 'Partially Approved' ? decisionInput.reason?.trim() : undefined,
    decision: snapshot,
    decisionHistory: application.decision
      ? [...(application.decisionHistory || []), application.decision]
      : application.decisionHistory || [],
    revision: application.revision + 1,
    history: [...application.history, audit],
    updatedAt: now,
  };
}

/**
 * Completes the second-level authorization on a pending dual-approval application.
 */
export function recordSecondLevelApproval(
  application: FinancialAssistanceApplicationRecord,
  program: FinancialAssistanceProgramRecord,
  secondActor: AssistanceActorContext,
  notes?: string
): FinancialAssistanceApplicationRecord {
  assertAuthorizedApprover(secondActor);

  if (!application.decision?.firstApproverUid) {
    throw new Error('First-level approval must be recorded before second-level verification.');
  }
  if (secondActor.uid === application.submittedByUid) {
    throw new Error('Separation of duties violation: Second approver cannot be the application submitter.');
  }
  if (secondActor.uid === application.decision.firstApproverUid) {
    throw new Error('Dual-authorization required: Second approver must differ from first-level approver.');
  }

  const now = new Date().toISOString();
  const remainingProgramBudgetPaise =
    program.totalBudgetPaise > 0
      ? Math.max(0, program.totalBudgetPaise - program.totalUtilizedPaise)
      : Number.MAX_SAFE_INTEGER;
  const approvedPaise = Math.min(
    application.decision.approvedAmountPaise,
    program.maxAssistanceLimitPaise,
    remainingProgramBudgetPaise
  );

  if (approvedPaise <= 0) {
    throw new Error('Insufficient remaining programme budget to finalize second-level approval.');
  }

  const finalStatus: AssistanceApplicationStatus =
    application.decision.decision === 'Partially Approved' ? 'Partially Approved' : 'Approved';

  const completedSnapshot: AssistanceDecisionSnapshot = {
    ...application.decision,
    approvedAmountPaise: approvedPaise,
    secondApproverUid: secondActor.uid,
    secondApproverName: secondActor.name,
    secondApproverRole: secondActor.role as StaffRole,
    secondApprovedAt: now,
  };

  const audit = createAssistanceAuditEntry(
    finalStatus === 'Partially Approved' ? 'Partially Approved' : 'Fully Approved',
    secondActor,
    `Second-level dual authorization completed by ${secondActor.name} for ${formatPaise(approvedPaise)}.${
      notes ? ` Notes: ${notes.trim()}` : ''
    }`,
    application.status,
    finalStatus
  );

  return {
    ...application,
    status: finalStatus,
    approvedAmountPaise: approvedPaise,
    remainingApprovedAmountPaise: approvedPaise,
    utilizedAmountPaise: application.utilizedAmountPaise,
    reviewerNotes: notes ? `${application.reviewerNotes ? `${application.reviewerNotes} | ` : ''}${notes.trim()}` : application.reviewerNotes,
    decision: completedSnapshot,
    revision: application.revision + 1,
    history: [...application.history, audit],
    updatedAt: now,
  };
}

/**
 * Controlled revision workflow for human correction of previously decided applications.
 * Preserves immutable decision history and ensures approved amount never falls below already-utilized subsidies.
 */
export function reviseApplicationDecision(
  application: FinancialAssistanceApplicationRecord,
  program: FinancialAssistanceProgramRecord,
  revisionInput: ApplicationDecisionInput & { correctionReason: string },
  actor: AssistanceActorContext
): FinancialAssistanceApplicationRecord {
  assertAuthorizedApprover(actor);

  if (application.submittedByUid === actor.uid) {
    throw new Error('Separation of duties violation: Submitter cannot revise their own application decision.');
  }
  if (!revisionInput.correctionReason || revisionInput.correctionReason.trim().length < 5) {
    throw new Error('Mandatory correction reason (min 5 characters) is required for decision revisions.');
  }
  if (
    (revisionInput.decision === 'Rejected' || revisionInput.decision === 'Partially Approved') &&
    (!revisionInput.reason || revisionInput.reason.trim().length === 0)
  ) {
    throw new Error(`Mandatory reason required for decision "${revisionInput.decision}".`);
  }

  if (revisionInput.decision === 'Rejected' && application.utilizedAmountPaise > 0) {
    throw new Error('Cannot reject an application that already has utilized invoice subsidies.');
  }

  const now = new Date().toISOString();
  let newApprovedPaise = 0;
  if (revisionInput.decision === 'Approved' || revisionInput.decision === 'Partially Approved') {
    const requested = revisionInput.approvedAmountPaise ?? application.requestedAmountPaise;
    newApprovedPaise = Math.min(
      Math.max(application.utilizedAmountPaise, Math.round(requested)),
      program.maxAssistanceLimitPaise,
      application.requestedAmountPaise
    );
  }

  const previousSnapshots = application.decision
    ? [...(application.decisionHistory || []), application.decision]
    : application.decisionHistory || [];

  const newSnapshot: AssistanceDecisionSnapshot = {
    decision: revisionInput.decision,
    approvedAmountPaise: newApprovedPaise,
    approvedPercentage: revisionInput.approvedPercentage,
    decisionDate: now,
    firstApproverUid: actor.uid,
    firstApproverName: actor.name,
    firstApproverRole: actor.role as StaffRole,
    reason: revisionInput.reason?.trim() || revisionInput.correctionReason.trim(),
    specialConditions: revisionInput.specialConditions?.trim(),
    validUntil: revisionInput.validUntil,
  };

  const remainingPaise = Math.max(0, newApprovedPaise - application.utilizedAmountPaise);
  const audit = createAssistanceAuditEntry(
    'Decision Revised',
    actor,
    `Decision revised to ${revisionInput.decision} (${formatPaise(newApprovedPaise)}). Correction reason: ${revisionInput.correctionReason.trim()}`,
    application.status,
    revisionInput.decision
  );

  return {
    ...application,
    status: revisionInput.decision,
    approvedAmountPaise: newApprovedPaise,
    remainingApprovedAmountPaise: remainingPaise,
    rejectionReason: revisionInput.decision === 'Rejected' ? revisionInput.reason?.trim() : undefined,
    partialApprovalReason:
      revisionInput.decision === 'Partially Approved' ? revisionInput.reason?.trim() : undefined,
    decision: newSnapshot,
    decisionHistory: previousSnapshots,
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
  eligibleBasePaise: number;
  subsidyPaise: number;
  netPatientPayablePaise: number;
  outstandingAfterSubsidyPaise: number;
  remainingApprovedPaiseAfterAdjustment: number;
  valid: boolean;
  message?: string;
}

export interface InvoiceFinancialBreakdownPaise {
  grossTotalPaise: number;
  discountPaise: number;
  subsidyPaise: number;
  netPatientPayablePaise: number;
  paidPaise: number;
  refundedPaise: number;
  balanceDuePaise: number;
}

export function getInvoiceFinancialBreakdownPaise(invoice: Invoice): InvoiceFinancialBreakdownPaise {
  const subsidyPaise = Math.max(0, Math.round(invoice.subsidyAmountPaise || 0));
  const netPatientPayablePaise =
    invoice.netPatientPayablePaise !== undefined
      ? Math.max(0, Math.round(invoice.netPatientPayablePaise))
      : Math.max(0, Math.round(invoice.grandTotal * 100));
  const grossTotalPaise =
    invoice.originalGrandTotalPaise !== undefined
      ? Math.max(0, Math.round(invoice.originalGrandTotalPaise))
      : netPatientPayablePaise + subsidyPaise;
  const discountPaise = Math.max(0, Math.round((invoice.discountAmount || 0) * 100));
  const paidPaise =
    invoice.paidAmount !== undefined
      ? Math.max(0, Math.round(invoice.paidAmount * 100))
      : invoice.paymentStatus === 'Paid'
      ? netPatientPayablePaise
      : 0;
  const refundedPaise = Math.max(0, Math.round((invoice.refundedAmount || 0) * 100));
  const balanceDuePaise =
    invoice.status === 'Cancelled' || invoice.paymentStatus === 'Cancelled'
      ? 0
      : Math.max(0, netPatientPayablePaise - paidPaise);

  return {
    grossTotalPaise,
    discountPaise,
    subsidyPaise,
    netPatientPayablePaise,
    paidPaise,
    refundedPaise,
    balanceDuePaise,
  };
}

/**
 * Calculates subsidy application to an invoice with integer-paise precision.
 * Prevents duplicate subsidies, finalized-invoice tampering, branch/patient mismatch, and negative balances.
 */
export function calculateInvoiceSubsidyAdjustment(
  invoice: Invoice,
  application: FinancialAssistanceApplicationRecord,
  requestedSubsidyPaise?: number,
  eligibleLineItemIndices?: number[],
  todayIso: string = new Date().toISOString().split('T')[0]
): SubsidyAdjustmentCalculationResult {
  const emptyFail = (message: string): SubsidyAdjustmentCalculationResult => ({
    grossTotalPaise: 0,
    eligibleBasePaise: 0,
    subsidyPaise: 0,
    netPatientPayablePaise: 0,
    outstandingAfterSubsidyPaise: 0,
    remainingApprovedPaiseAfterAdjustment: application.remainingApprovedAmountPaise,
    valid: false,
    message,
  });

  if (invoice.status === 'Cancelled' || invoice.paymentStatus === 'Cancelled') {
    return emptyFail('Cannot apply assistance subsidy to a cancelled invoice.');
  }

  if (invoice.paymentStatus === 'Paid') {
    return emptyFail('Cannot apply assistance subsidy to a finalized/fully paid invoice.');
  }

  if (
    invoice.financialAssistanceApplicationId ||
    application.appliedInvoiceIds.includes(invoice.id)
  ) {
    return emptyFail('Duplicate assistance prevented: Financial assistance has already been applied to this invoice.');
  }

  if (invoice.patientId !== application.patientId) {
    return emptyFail('Patient mismatch: Invoice does not belong to the assisted patient.');
  }

  if (
    invoice.branchId &&
    application.branchId &&
    application.branchId !== 'all' &&
    invoice.branchId !== application.branchId
  ) {
    return emptyFail('Branch mismatch: Assistance approval belongs to a different clinic branch.');
  }

  if (application.status !== 'Approved' && application.status !== 'Partially Approved') {
    return emptyFail('Financial assistance application must be Approved or Partially Approved.');
  }

  if (application.decision?.validUntil && todayIso > application.decision.validUntil) {
    return emptyFail(`Assistance approval expired on ${application.decision.validUntil}.`);
  }

  if (application.remainingApprovedAmountPaise <= 0) {
    return emptyFail('No remaining assistance subsidy balance available on this approval.');
  }

  const grossTotalPaise =
    invoice.originalGrandTotalPaise !== undefined
      ? Math.max(0, Math.round(invoice.originalGrandTotalPaise))
      : Math.max(0, Math.round(invoice.grandTotal * 100));

  const paidPaise = Math.max(0, Math.round((invoice.paidAmount || 0) * 100));
  const unpaidBalancePaise = Math.max(0, grossTotalPaise - paidPaise);
  if (unpaidBalancePaise <= 0) {
    return emptyFail('Invoice has no remaining unpaid balance eligible for subsidy.');
  }

  // Optional line-item eligibility scoping
  let eligibleBasePaise = grossTotalPaise;
  if (eligibleLineItemIndices && eligibleLineItemIndices.length > 0 && invoice.items.length > 0) {
    eligibleBasePaise = eligibleLineItemIndices.reduce((acc, idx) => {
      const item = invoice.items[idx];
      return item ? acc + Math.max(0, Math.round(item.total * 100)) : acc;
    }, 0);
    eligibleBasePaise = Math.min(eligibleBasePaise, grossTotalPaise);
  }

  if (eligibleBasePaise <= 0) {
    return emptyFail('Selected invoice items have ₹0.00 eligible value.');
  }

  // Never reduce net payable below already-collected cash payments (preserve PaymentRecord & refund integrity)
  const maxAvailablePaise = Math.min(
    eligibleBasePaise,
    unpaidBalancePaise,
    application.remainingApprovedAmountPaise
  );

  // Respect approvedPercentage cap if present
  const percentageCapPaise =
    application.decision?.approvedPercentage !== undefined
      ? Math.round((eligibleBasePaise * application.decision.approvedPercentage) / 100)
      : maxAvailablePaise;

  const effectiveMaxPaise = Math.min(maxAvailablePaise, percentageCapPaise);

  const desiredPaise =
    requestedSubsidyPaise !== undefined
      ? Math.max(0, Math.round(requestedSubsidyPaise))
      : effectiveMaxPaise;

  const subsidyPaise = Math.min(desiredPaise, effectiveMaxPaise);
  if (subsidyPaise <= 0) {
    return emptyFail('Calculated subsidy amount is ₹0.00.');
  }

  const netPatientPayablePaise = Math.max(paidPaise, grossTotalPaise - subsidyPaise);
  const outstandingAfterSubsidyPaise = Math.max(0, netPatientPayablePaise - paidPaise);
  const remainingApprovedPaiseAfterAdjustment =
    application.remainingApprovedAmountPaise - subsidyPaise;

  return {
    grossTotalPaise,
    eligibleBasePaise,
    subsidyPaise,
    netPatientPayablePaise,
    outstandingAfterSubsidyPaise,
    remainingApprovedPaiseAfterAdjustment,
    valid: true,
  };
}

/**
 * Applies approved assistance subsidy to an invoice and records update without corrupting existing payments.
 */
export function applyAssistanceSubsidyToInvoice(
  invoice: Invoice,
  application: FinancialAssistanceApplicationRecord,
  subsidyPaise: number | undefined,
  actor: AssistanceActorContext,
  eligibleLineItemIndices?: number[],
  todayIso?: string
): {
  updatedInvoice: Invoice;
  updatedApplication: FinancialAssistanceApplicationRecord;
  appliedSubsidyPaise: number;
} {
  if (actor.role !== 'Admin' && actor.role !== 'Accountant') {
    throw new Error('Only Admin or Accountant staff can apply financial assistance subsidies to invoices.');
  }

  const calc = calculateInvoiceSubsidyAdjustment(
    invoice,
    application,
    subsidyPaise,
    eligibleLineItemIndices,
    todayIso
  );
  if (!calc.valid) {
    throw new Error(calc.message || 'Invalid subsidy adjustment calculation.');
  }

  const now = new Date().toISOString();
  const nextPaymentStatus: Invoice['paymentStatus'] =
    calc.outstandingAfterSubsidyPaise === 0
      ? 'Paid'
      : (invoice.paidAmount || 0) > 0
      ? 'Partial'
      : invoice.paymentStatus;

  const updatedInvoice: Invoice = {
    ...invoice,
    financialAssistanceApplicationId: application.id,
    financialAssistanceProgramId: application.programId,
    subsidyAmountPaise: calc.subsidyPaise,
    subsidyEligibleAmountPaise: calc.eligibleBasePaise,
    subsidyBreakdownNote:
      eligibleLineItemIndices && eligibleLineItemIndices.length > 0
        ? `Applied to ${eligibleLineItemIndices.length} eligible line item(s) under ${application.applicationNumber}`
        : `Applied under ${application.applicationNumber} (${application.programName})`,
    subsidyAppliedAt: now,
    subsidyAppliedByUid: actor.uid,
    originalGrandTotalPaise: calc.grossTotalPaise,
    netPatientPayablePaise: calc.netPatientPayablePaise,
    grandTotal: calc.netPatientPayablePaise / 100, // Sync grandTotal in INR
    paymentStatus: nextPaymentStatus,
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

  return { updatedInvoice, updatedApplication, appliedSubsidyPaise: calc.subsidyPaise };
}

// ============================================================================
// 5. PAYMENT SUPPORT WORKFLOWS
// ============================================================================

export interface CreatePaymentSupportInput {
  patientId: string;
  patientUid?: string;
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
  if (!input.reason || input.reason.trim().length < 5) {
    throw new Error('Please provide a clear reason for the payment support request (min 5 characters).');
  }
  const subsidizedPayablePaise = Math.max(0, Math.round(input.subsidizedPayablePaise));
  if (subsidizedPayablePaise <= 0) {
    throw new Error('Payment support plans require an outstanding payable balance greater than ₹0.00.');
  }

  if (
    (input.supportType === 'Payment Deferral' || input.supportType === 'Due Date Extension') &&
    !input.extendedDueDate
  ) {
    throw new Error(`Extended due date is required for ${input.supportType}.`);
  }
  if (
    input.originalDueDate &&
    input.extendedDueDate &&
    input.extendedDueDate <= input.originalDueDate
  ) {
    throw new Error('Extended due date must be later than the original due date.');
  }

  const now = new Date().toISOString();
  const id = `psr-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const supportCode = generateReferenceCode('PSR', existingSupportCount + 1);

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
    patientUid: input.patientUid,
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
  assertAuthorizedApprover(actor);

  // Separation of duties check
  if (record.requestedByUid === actor.uid) {
    throw new Error(
      'Separation of duties violation: The requester cannot approve their own payment support request.'
    );
  }
  if (record.status !== 'Requested' && record.status !== 'Under Review') {
    throw new Error(`Payment support plan cannot be approved from "${record.status}" status.`);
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

export function rejectPaymentSupportPlan(
  record: PaymentSupportRecord,
  reason: string,
  actor: AssistanceActorContext
): PaymentSupportRecord {
  assertAuthorizedApprover(actor);
  if (record.requestedByUid === actor.uid) {
    throw new Error(
      'Separation of duties violation: The requester cannot reject their own payment support request.'
    );
  }
  const cleanReason = reason.trim();
  if (!cleanReason) {
    throw new Error('A rejection reason is required for payment support requests.');
  }

  const now = new Date().toISOString();
  const audit = createAssistanceAuditEntry(
    'Payment Support Rejected',
    actor,
    `Payment support plan ${record.supportCode} rejected by ${actor.name}. Reason: ${cleanReason}`,
    record.status,
    'Rejected'
  );

  return {
    ...record,
    status: 'Rejected',
    rejectionReason: cleanReason,
    history: [...record.history, audit],
    updatedAt: now,
  };
}

export function recordInstallmentPayment(
  record: PaymentSupportRecord,
  installmentNumber: number,
  paidPaise: number,
  actor: AssistanceActorContext,
  receiptNumber?: string,
  paymentRecordId?: string
): PaymentSupportRecord {
  if (record.status !== 'Active') {
    throw new Error('Payments can only be recorded against an Active payment support plan.');
  }
  if (actor.role === 'Patient' || actor.role === 'Doctor') {
    throw new Error('Unauthorized role: Only authorized billing/finance staff can confirm installment receipts.');
  }
  if (paidPaise <= 0) {
    throw new Error('Installment payment amount must be greater than ₹0.00.');
  }

  const target = record.installments.find((i) => i.installmentNumber === installmentNumber);
  if (!target) {
    throw new Error(`Installment #${installmentNumber} not found on plan ${record.supportCode}.`);
  }
  if (target.status === 'Paid') {
    throw new Error(`Installment #${installmentNumber} is already marked Paid.`);
  }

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
        paymentRecordId,
        receiptNumber: receiptNumber || `RCP-${Date.now().toString().slice(-6)}`,
      };
    }
    return inst;
  });

  const allCompleted =
    updatedInstallments.length > 0
      ? updatedInstallments.every((inst) => inst.status === 'Paid') || remainingTotal === 0
      : remainingTotal === 0;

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

export function recordPaymentSupportReminderSent(
  record: PaymentSupportRecord,
  actor: AssistanceActorContext
): PaymentSupportRecord {
  const now = new Date().toISOString();
  const audit = createAssistanceAuditEntry(
    'Payment Support Reminder Sent',
    actor,
    `Payment reminder dispatched for ${record.supportCode} (Invoice #${record.invoiceNumber}).`,
    record.status,
    record.status
  );

  return {
    ...record,
    reminderSentCount: (record.reminderSentCount || 0) + 1,
    lastReminderSentAt: now,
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
  paymentSupportList: PaymentSupportRecord[],
  todayIso: string = new Date().toISOString().split('T')[0]
): FinancialAssistanceAnalyticsSummary {
  const totalProgramsCount = programs.length;
  const activeProgramsCount = programs.filter((p) => p.status === 'Active').length;

  const in30DaysDate = new Date(`${todayIso}T00:00:00.000Z`);
  in30DaysDate.setUTCDate(in30DaysDate.getUTCDate() + 30);
  const in30DaysIso = in30DaysDate.toISOString().split('T')[0];
  const expiringProgramsCount = programs.filter(
    (p) =>
      p.status === 'Active' &&
      Boolean(p.effectiveEndDate) &&
      (p.effectiveEndDate as string) >= todayIso &&
      (p.effectiveEndDate as string) <= in30DaysIso
  ).length;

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

  let overdueInstallmentsCount = 0;
  for (const plan of activePlans) {
    if (
      (plan.supportType === 'Payment Deferral' || plan.supportType === 'Due Date Extension') &&
      plan.extendedDueDate &&
      plan.extendedDueDate < todayIso &&
      plan.remainingBalancePaise > 0
    ) {
      overdueInstallmentsCount++;
    }
    for (const inst of plan.installments) {
      if (inst.status !== 'Paid' && inst.dueDate < todayIso) {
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

  // Monthly trends (YYYY-MM)
  const monthMap: Record<
    string,
    { applicationsCount: number; approvedAmountPaise: number; utilizedAmountPaise: number }
  > = {};
  for (const app of applications) {
    const month = (app.submittedAt || app.createdAt || todayIso).slice(0, 7);
    if (!monthMap[month]) {
      monthMap[month] = { applicationsCount: 0, approvedAmountPaise: 0, utilizedAmountPaise: 0 };
    }
    monthMap[month].applicationsCount++;
    monthMap[month].approvedAmountPaise += app.approvedAmountPaise;
    monthMap[month].utilizedAmountPaise += app.utilizedAmountPaise;
  }
  const monthlyTrends = Object.entries(monthMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, stats]) => ({ month, ...stats }));

  return {
    totalProgramsCount,
    activeProgramsCount,
    expiringProgramsCount,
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
    monthlyTrends,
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

/**
 * Generates privacy-compliant Payment Support CSV report with ZERO PII.
 */
export function exportPaymentSupportSanitizedCsv(
  records: PaymentSupportRecord[]
): string {
  const headers = [
    'Support Code',
    'Branch ID',
    'Invoice Number',
    'Support Type',
    'Status',
    'Subsidized Payable (INR)',
    'Down Payment (INR)',
    'Remaining Balance (INR)',
    'Installments Count',
    'Reminders Sent',
  ];

  const rows = records.map((rec) => [
    rec.supportCode,
    rec.branchId,
    rec.invoiceNumber,
    `"${rec.supportType}"`,
    rec.status,
    (rec.subsidizedPayablePaise / 100).toFixed(2),
    (rec.downPaymentPaise / 100).toFixed(2),
    (rec.remainingBalancePaise / 100).toFixed(2),
    String(rec.installments.length),
    String(rec.reminderSentCount || 0),
  ]);

  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}
