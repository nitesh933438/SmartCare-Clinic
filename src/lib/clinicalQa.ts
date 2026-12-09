import {
  AccountStatus,
  ClinicBranch,
  ClinicalCarePlanRecord,
  ClinicalProcedureRecord,
  ClinicalQaChecklistFieldCheck,
  ClinicalQaChecklistTemplate,
  ClinicalQaDashboardSummary,
  ClinicalQaFindingCategory,
  ClinicalQaFindingEntry,
  ClinicalQaHistoryEntry,
  ClinicalQaLifecycleStatus,
  ClinicalQaRecordType,
  ClinicalQaResolutionStatus,
  ClinicalQaReviewCase,
  ClinicalQaReviewCategory,
  Consultation,
  DiagnosticResultRecord,
  DispensingRecord,
  ImagingReportRecord,
  MedicalCertificateRecord,
  Patient,
  PrescriptionAuditCheckResult,
  PrescriptionRecord,
  StaffMember,
  StaffRole,
  VaccinationRecord,
} from '../types/clinic';
import { canStaffAccessBranch, resolveRecordBranchId } from './branchIsolation';

export interface ClinicalQaActor {
  uid: string;
  name: string;
  role?: StaffRole;
  status?: AccountStatus;
  branchId?: string;
  branchIds?: string[];
  clinicalAuditorAuthorized?: boolean;
  auditScopeBranchIds?: string[];
}

export const QA_RECORD_TYPE_LABELS: Record<ClinicalQaRecordType, string> = {
  consultation: 'Consultation Documentation',
  diagnosis: 'Diagnosis Documentation',
  prescription: 'Prescription & Medication Order',
  procedure: 'Clinical Procedure Record',
  lab_report: 'Laboratory Report',
  radiology_report: 'Radiology / Imaging Report',
  care_plan: 'Clinical Care Plan',
  vaccination: 'Vaccination Record',
  medical_certificate: 'Medical Certificate',
};

export const QA_REVIEW_CATEGORIES: ClinicalQaReviewCategory[] = [
  'Documentation Completeness',
  'Prescription & Medication Audit',
  'Approval & Verification Traceability',
  'Cross-Record Reference Consistency',
  'Consent & Procedure Documentation',
  'Custom Audit Check',
];

export const QA_FINDING_CATEGORIES: ClinicalQaFindingCategory[] = [
  'Missing Documentation',
  'Incomplete Required Fields',
  'Missing Approval / Authorization',
  'Inconsistent Record References',
  'Clinic-Defined Documentation Finding',
];

export const ACTIVE_QA_STATUSES = new Set<ClinicalQaLifecycleStatus>([
  'Pending',
  'Assigned',
  'In Review',
  'Clarification Required',
  'Correction Required',
]);

export function isQaCaseActive(status: ClinicalQaLifecycleStatus): boolean {
  return ACTIVE_QA_STATUSES.has(status);
}

export function isQaCaseOverdue(
  reviewCase: Pick<ClinicalQaReviewCase, 'status' | 'dueDate'>,
  referenceDateIso: string = new Date().toISOString().split('T')[0]
): boolean {
  if (!isQaCaseActive(reviewCase.status)) return false;
  if (!reviewCase.dueDate) return false;
  return reviewCase.dueDate < referenceDateIso;
}

export function formatQaCaseReference(
  existingCount: number,
  year: string = new Date().getFullYear().toString()
): string {
  const seq = Math.max(1, existingCount + 1);
  return `QA-${year}-${String(seq).padStart(4, '0')}`;
}

export function normalizeQaIssueKey(params: {
  recordType: ClinicalQaRecordType;
  recordId: string;
  reviewCategory: ClinicalQaReviewCategory;
  customIssueKey?: string;
}): string {
  const base = (params.customIssueKey || params.reviewCategory || 'general')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_');
  return `${params.recordType}::${params.recordId.trim()}::${base}`.slice(0, 128);
}

// ---------------------------------------------------------------------------
// 1. DEFAULT CONFIGURABLE CLINICAL QA CHECKLISTS
// ---------------------------------------------------------------------------

export const DEFAULT_QA_CHECKLIST_TEMPLATES: ClinicalQaChecklistTemplate[] = [
  {
    id: 'qa-tpl-consultation',
    recordType: 'consultation',
    title: 'OPD Consultation Documentation Checklist',
    description:
      'Verifies structural documentation completeness of outpatient consultation notes. Missing fields are flagged strictly as documentation issues.',
    active: true,
    requireDoctorSignOffOnCorrection: true,
    updatedAt: '2026-03-01T09:00:00.000Z',
    items: [
      {
        id: 'chk-con-complaints',
        label: 'Chief Complaints Recorded',
        description: 'Patient presenting complaints are documented in the encounter note.',
        fieldKey: 'chief_complaints',
        required: true,
        active: true,
      },
      {
        id: 'chk-con-vitals',
        label: 'Baseline Vitals Recorded',
        description: 'At least one clinical vital sign measurement is present.',
        fieldKey: 'vitals_recorded',
        required: true,
        active: true,
      },
      {
        id: 'chk-con-diagnosis',
        label: 'Diagnosis Documentation Present',
        description: 'Working or confirmed clinical diagnosis field is populated.',
        fieldKey: 'diagnosis_documented',
        required: true,
        active: true,
      },
      {
        id: 'chk-con-notes',
        label: 'Clinical Notes / Plan Recorded',
        description: 'Clinical assessment notes and follow-up instructions are documented.',
        fieldKey: 'clinical_notes',
        required: false,
        active: true,
      },
    ],
  },
  {
    id: 'qa-tpl-diagnosis',
    recordType: 'diagnosis',
    title: 'Diagnosis Record Documentation Checklist',
    description:
      'Checks structured diagnosis recording, patient linkage, and responsible clinician attribution.',
    active: true,
    requireDoctorSignOffOnCorrection: true,
    updatedAt: '2026-03-01T09:00:00.000Z',
    items: [
      {
        id: 'chk-diag-text',
        label: 'Diagnosis Text Documented',
        description: 'Explicit diagnosis description is recorded on the encounter.',
        fieldKey: 'diagnosis_documented',
        required: true,
        active: true,
      },
      {
        id: 'chk-diag-patient',
        label: 'Permanent Patient ID Linked',
        description: 'Diagnosis references an active permanent clinic patient record.',
        fieldKey: 'patient_linkage',
        required: true,
        active: true,
      },
      {
        id: 'chk-diag-verified',
        label: 'Doctor Sign-Off Attribution',
        description: 'Encounter identifies the responsible attending Doctor.',
        fieldKey: 'doctor_verified',
        required: true,
        active: true,
      },
    ],
  },
  {
    id: 'qa-tpl-prescription',
    recordType: 'prescription',
    title: 'Prescription & Medication Documentation Checklist',
    description:
      'Audits prescription authorization, patient linkage, allergy-warning acknowledgement, and dispensing linkage without judging clinical appropriateness.',
    active: true,
    requireDoctorSignOffOnCorrection: true,
    updatedAt: '2026-03-01T09:00:00.000Z',
    items: [
      {
        id: 'chk-rx-approved',
        label: 'Doctor Authorization Status Approved',
        description: 'Prescription carries Doctor-signed Approved status.',
        fieldKey: 'prescription_approved',
        required: true,
        active: true,
      },
      {
        id: 'chk-rx-items',
        label: 'Structured Medication Items Documented',
        description: 'Drug name, dosage, frequency, and duration are recorded.',
        fieldKey: 'prescription_items',
        required: true,
        active: true,
      },
      {
        id: 'chk-rx-allergy',
        label: 'Allergy Warning Acknowledgement Checked',
        description: 'Allergy screening snapshot and clinician acknowledgement (when flagged) are recorded.',
        fieldKey: 'allergy_warning_acknowledged',
        required: true,
        active: true,
      },
      {
        id: 'chk-rx-dispense',
        label: 'Dispensing Record Traceability',
        description: 'Dispensing state or pharmacy dispensing link is consistent with prescription status.',
        fieldKey: 'dispensing_linked',
        required: false,
        active: true,
      },
    ],
  },
  {
    id: 'qa-tpl-procedure',
    recordType: 'procedure',
    title: 'Clinical Procedure Documentation Checklist',
    description: 'Verifies pre-procedure checklist, informed consent, and outcome documentation.',
    active: true,
    requireDoctorSignOffOnCorrection: true,
    updatedAt: '2026-03-01T09:00:00.000Z',
    items: [
      {
        id: 'chk-proc-consent',
        label: 'Informed Consent Documented',
        description: 'Patient or guardian consent acknowledgment is recorded prior to procedure.',
        fieldKey: 'consent_recorded',
        required: true,
        active: true,
      },
      {
        id: 'chk-proc-prechk',
        label: 'Pre-Procedure Safety Checklist Completed',
        description: 'Required pre-procedure safety items are signed off.',
        fieldKey: 'pre_procedure_checklist',
        required: true,
        active: true,
      },
      {
        id: 'chk-proc-outcome',
        label: 'Procedure Outcome & Notes Recorded',
        description: 'Completed procedure records outcome notes and responsible clinician.',
        fieldKey: 'outcome_documented',
        required: true,
        active: true,
      },
    ],
  },
  {
    id: 'qa-tpl-lab-report',
    recordType: 'lab_report',
    title: 'Laboratory Report Verification Checklist',
    description: 'Audits Doctor verification status, branch linkage, and patient reference on lab reports.',
    active: true,
    requireDoctorSignOffOnCorrection: true,
    updatedAt: '2026-03-01T09:00:00.000Z',
    items: [
      {
        id: 'chk-lab-verified',
        label: 'Doctor Verification Completed',
        description: 'Finalized lab result has explicit Doctor verification metadata.',
        fieldKey: 'doctor_verified',
        required: true,
        active: true,
      },
      {
        id: 'chk-lab-branch',
        label: 'Ordering & Performing Branch Linked',
        description: 'Valid branch identifiers are present for cross-branch traceability.',
        fieldKey: 'ordered_branch_linked',
        required: true,
        active: true,
      },
    ],
  },
  {
    id: 'qa-tpl-radiology-report',
    recordType: 'radiology_report',
    title: 'Radiology Report Verification Checklist',
    description: 'Verifies imaging findings, impression, and Doctor verification metadata.',
    active: true,
    requireDoctorSignOffOnCorrection: true,
    updatedAt: '2026-03-01T09:00:00.000Z',
    items: [
      {
        id: 'chk-rad-findings',
        label: 'Findings Documented',
        description: 'Structured imaging findings section is populated.',
        fieldKey: 'findings_documented',
        required: true,
        active: true,
      },
      {
        id: 'chk-rad-impression',
        label: 'Impression Documented',
        description: 'Radiology impression summary is populated.',
        fieldKey: 'impression_documented',
        required: true,
        active: true,
      },
      {
        id: 'chk-rad-verified',
        label: 'Doctor / Radiologist Verification Present',
        description: 'Report shows explicit verification stamp before patient release.',
        fieldKey: 'doctor_verified',
        required: true,
        active: true,
      },
    ],
  },
  {
    id: 'qa-tpl-care-plan',
    recordType: 'care_plan',
    title: 'Care Plan Documentation Checklist',
    description: 'Reviews longitudinal care plan objectives and scheduled review date documentation.',
    active: true,
    requireDoctorSignOffOnCorrection: true,
    updatedAt: '2026-03-01T09:00:00.000Z',
    items: [
      {
        id: 'chk-cp-obj',
        label: 'Care Objectives Documented',
        description: 'At least one structured treatment objective is documented.',
        fieldKey: 'care_objectives',
        required: true,
        active: true,
      },
      {
        id: 'chk-cp-review',
        label: 'Planned Review Date Set',
        description: 'Follow-up review milestone date is configured.',
        fieldKey: 'planned_review_date',
        required: true,
        active: true,
      },
    ],
  },
  {
    id: 'qa-tpl-vaccination',
    recordType: 'vaccination',
    title: 'Vaccination Administration Documentation Checklist',
    description: 'Verifies consent, batch number, administration route, and anatomical site recording.',
    active: true,
    requireDoctorSignOffOnCorrection: false,
    updatedAt: '2026-03-01T09:00:00.000Z',
    items: [
      {
        id: 'chk-vax-consent',
        label: 'Consent Obtained & Recorded',
        description: 'Informed consent is confirmed and not withdrawn.',
        fieldKey: 'consent_recorded',
        required: true,
        active: true,
      },
      {
        id: 'chk-vax-batch',
        label: 'Vaccine Lot / Batch Recorded',
        description: 'Administered dose documents physical batch number and expiry traceability.',
        fieldKey: 'batch_recorded',
        required: true,
        active: true,
      },
      {
        id: 'chk-vax-route',
        label: 'Route & Administration Site Recorded',
        description: 'Both route of administration and site are documented.',
        fieldKey: 'route_site_recorded',
        required: true,
        active: true,
      },
    ],
  },
  {
    id: 'qa-tpl-medical-certificate',
    recordType: 'medical_certificate',
    title: 'Medical Certificate Issuance Checklist',
    description: 'Verifies doctor approval, verification traceability, and clinical statement completeness.',
    active: true,
    requireDoctorSignOffOnCorrection: true,
    updatedAt: '2026-03-01T09:00:00.000Z',
    items: [
      {
        id: 'chk-cert-approved',
        label: 'Doctor Approval / Issuance Status',
        description: 'Certificate is approved and issued by an authorized Doctor.',
        fieldKey: 'certificate_approved',
        required: true,
        active: true,
      },
      {
        id: 'chk-cert-stmt',
        label: 'Clinical Statements Recorded',
        description: 'Clinical statement body is present and linked to consultation/patient.',
        fieldKey: 'clinical_statement',
        required: true,
        active: true,
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// 2. LEAST-PRIVILEGE ROLE & AUDITOR AUTHORIZATION GUARDS
// ---------------------------------------------------------------------------

export function assertNotModifyingOwnAuditorPermissions(
  actorUid?: string,
  targetUid?: string,
  targetEmail?: string,
  actorEmail?: string
): void {
  const sameUid = Boolean(actorUid && targetUid && actorUid === targetUid);
  const sameEmail = Boolean(
    actorEmail && targetEmail && actorEmail.trim().toLowerCase() === targetEmail.trim().toLowerCase()
  );
  if (sameUid || sameEmail) {
    throw new Error(
      'Privilege safety violation: Administrators cannot modify their own role or clinical auditor authorization flags.'
    );
  }
}

export function isActiveQaStaff(actor?: ClinicalQaActor | null): boolean {
  if (!actor || !actor.role) return false;
  if (actor.status && actor.status !== 'active') return false;
  return actor.role !== 'Accountant';
}

export function canViewClinicalQaModule(actor?: ClinicalQaActor | null): boolean {
  return isActiveQaStaff(actor);
}

export function canConfigureQaChecklists(actor?: ClinicalQaActor | null): boolean {
  if (!isActiveQaStaff(actor) || !actor) return false;
  return actor.role === 'Admin' || actor.role === 'Doctor';
}

export function isClinicalAuditorStaff(actor?: ClinicalQaActor | null): boolean {
  if (!isActiveQaStaff(actor) || !actor) return false;
  if (actor.role === 'Admin' || actor.role === 'Doctor') return true;
  return Boolean(actor.clinicalAuditorAuthorized);
}

export function canAuditorAccessBranch(
  actor: ClinicalQaActor | null | undefined,
  branchId?: string
): boolean {
  if (!isActiveQaStaff(actor) || !actor) return false;
  if (actor.role === 'Admin') return true;
  const resolved = resolveRecordBranchId(branchId);
  if (actor.auditScopeBranchIds && actor.auditScopeBranchIds.length > 0) {
    return actor.auditScopeBranchIds.includes(resolved);
  }
  return canStaffAccessBranch(actor, resolved);
}

export function canCreateQaReviewCase(
  actor: ClinicalQaActor | null | undefined,
  branchId: string
): boolean {
  if (!isClinicalAuditorStaff(actor)) return false;
  return canAuditorAccessBranch(actor, branchId);
}

/**
 * Least-privilege boundary:
 * - Admin and active Doctors can access branch-permitted QA cases.
 * - Non-Doctor authorized auditors (Receptionist/Pharmacist with clinicalAuditorAuthorized)
 *   can inspect ONLY cases assigned to them OR within their explicitly permitted audit branches.
 * - Non-auditor Receptionists/Pharmacists ONLY see cases explicitly assigned to them or awaiting
 *   their clarification response—never unrestricted clinical records across the clinic.
 * - Accountants are strictly denied (`false`).
 */
export function canAccessQaCase(
  actor: ClinicalQaActor | null | undefined,
  reviewCase: ClinicalQaReviewCase
): boolean {
  if (!isActiveQaStaff(actor) || !actor) return false;
  if (actor.role === 'Admin') return true;
  if (!canAuditorAccessBranch(actor, reviewCase.branchId)) return false;
  if (actor.role === 'Doctor') return true;
  if (actor.clinicalAuditorAuthorized) {
    return true;
  }
  return (
    reviewCase.assignedReviewerUid === actor.uid ||
    reviewCase.status === 'Clarification Required'
  );
}

export function canManageQaWorkflow(
  actor: ClinicalQaActor | null | undefined,
  reviewCase: ClinicalQaReviewCase
): boolean {
  if (!isClinicalAuditorStaff(actor) || !actor) return false;
  if (!canAuditorAccessBranch(actor, reviewCase.branchId)) return false;
  if (actor.role === 'Admin' || actor.role === 'Doctor') return true;
  return reviewCase.assignedReviewerUid === actor.uid || !reviewCase.assignedReviewerUid;
}

export function canSubmitQaClarification(
  actor: ClinicalQaActor | null | undefined,
  reviewCase: ClinicalQaReviewCase
): boolean {
  if (!isActiveQaStaff(actor) || !actor) return false;
  return canAuditorAccessBranch(actor, reviewCase.branchId);
}

export function canExecuteClinicalCorrectionForRecordType(
  actor: ClinicalQaActor | null | undefined,
  recordType: ClinicalQaRecordType
): { allowed: boolean; reason?: string } {
  if (!isActiveQaStaff(actor) || !actor) {
    return { allowed: false, reason: 'Accountant, inactive accounts, and patients cannot amend clinical records.' };
  }
  if (recordType === 'vaccination') {
    if (actor.role === 'Doctor' || actor.role === 'Pharmacist') {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: 'Only an active Doctor or authorized clinical vaccinator can record vaccination amendments.',
    };
  }
  if (actor.role === 'Doctor') {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason: `Clinical auditors and non-Doctor staff (${actor.role}) cannot overwrite or modify finalized ${QA_RECORD_TYPE_LABELS[recordType]} records. Only an authorized Doctor may execute versioned clinical amendments.`,
  };
}

// ---------------------------------------------------------------------------
// 3. DOCUMENTATION CHECKLIST EVALUATION (STRICTLY STRUCTURAL — NO CLINICAL AI)
// ---------------------------------------------------------------------------

export interface ChecklistEvaluationResult {
  recordType: ClinicalQaRecordType;
  recordId: string;
  recordReference: string;
  templateId: string;
  checkedCount: number;
  missingDocumentationIssues: Array<{
    checklistItemId: string;
    fieldKey: ClinicalQaChecklistFieldCheck;
    fieldLabel: string;
    category: ClinicalQaFindingCategory;
    issueType: 'Documentation Issue';
    description: string;
  }>;
  passesChecklist: boolean;
}

export function evaluateRecordDocumentationChecklist(params: {
  recordType: ClinicalQaRecordType;
  recordId: string;
  recordReference: string;
  template: ClinicalQaChecklistTemplate;
  recordData: Record<string, unknown>;
  dispensingRecords?: DispensingRecord[];
  patient?: Patient | null;
}): ChecklistEvaluationResult {
  const { recordType, recordId, recordReference, template, recordData, dispensingRecords = [], patient } = params;
  const activeItems = (template.items || []).filter((item) => item.active);
  const issues: ChecklistEvaluationResult['missingDocumentationIssues'] = [];

  const nonEmptyString = (val: unknown): boolean =>
    typeof val === 'string' && val.trim().length > 0;

  for (const item of activeItems) {
    let passed = true;
    let category: ClinicalQaFindingCategory = 'Missing Documentation';
    let detail = `${item.label} is missing or incomplete.`;

    switch (item.fieldKey) {
      case 'chief_complaints':
        passed = nonEmptyString(recordData.chiefComplaints);
        detail = 'Chief complaints field is empty on consultation record.';
        break;
      case 'vitals_recorded': {
        const vitals = (recordData.vitals as Record<string, unknown> | undefined) || {};
        passed = Object.values(vitals).some(
          (v) => v !== undefined && v !== null && v !== 0 && String(v).trim().length > 0
        );
        detail = 'No baseline vital sign values recorded for this encounter.';
        break;
      }
      case 'diagnosis_documented':
        passed = nonEmptyString(recordData.diagnosis);
        detail = 'Diagnosis field is blank or undocumented.';
        break;
      case 'clinical_notes':
        passed = nonEmptyString(recordData.clinicalNotes);
        detail = 'Clinical notes section is blank.';
        break;
      case 'prescription_approved':
        passed = recordData.prescriptionStatus === 'Approved' && Boolean(recordData.approvedByUid || recordData.doctorId || recordData.doctorName);
        category = 'Missing Approval / Authorization';
        detail = 'Prescription lacks active Doctor Approved authorization status.';
        break;
      case 'prescription_items': {
        const itemsArr = Array.isArray(recordData.items)
          ? recordData.items
          : Array.isArray(recordData.prescriptions)
            ? recordData.prescriptions
            : [];
        passed =
          itemsArr.length > 0 &&
          itemsArr.every(
            (rxItem: Record<string, unknown>) =>
              nonEmptyString(rxItem.medicineName) &&
              nonEmptyString(rxItem.dosage) &&
              nonEmptyString(rxItem.frequency)
          );
        category = itemsArr.length === 0 ? 'Missing Documentation' : 'Incomplete Required Fields';
        detail = 'Medication item details (name, dosage, or frequency) are incomplete.';
        break;
      }
      case 'allergy_warning_acknowledged': {
        const snap = recordData.allergyCheckSnapshot as Record<string, unknown> | undefined;
        const ack = recordData.allergyWarningAcknowledgement as Record<string, unknown> | undefined;
        if (!snap) {
          passed = true; // Allergy screening not triggered / optional snapshot on historical Rx
        } else if (snap.hasWarnings) {
          passed = Boolean(ack && nonEmptyString(ack.acknowledgedAt));
          category = 'Missing Approval / Authorization';
          detail = 'Allergy conflict warning detected in snapshot without recorded clinician acknowledgement.';
        }
        break;
      }
      case 'dispensing_linked': {
        const rxStatus = recordData.dispensingStatus as string | undefined;
        if (rxStatus === 'Fully Dispensed' || rxStatus === 'Partially Dispensed') {
          const matched = dispensingRecords.some(
            (d) =>
              d.prescriptionId === recordId ||
              d.consultationId === recordId ||
              d.consultationId === recordData.consultationId
          );
          passed = matched || dispensingRecords.length === 0;
          if (!passed) {
            category = 'Inconsistent Record References';
            detail = 'Prescription dispensingStatus indicates dispensed items without a linked pharmacy dispensing record.';
          }
        }
        break;
      }
      case 'consent_recorded':
        passed = Boolean(recordData.consentObtained && !recordData.consentWithdrawn);
        category = 'Missing Approval / Authorization';
        detail = 'Signed informed consent confirmation is missing or withdrawn.';
        break;
      case 'pre_procedure_checklist': {
        const chk = Array.isArray(recordData.checklist) ? recordData.checklist : [];
        passed =
          chk.length > 0 &&
          chk.every((c: Record<string, unknown>) => Boolean(c.completed || !c.required));
        category = 'Incomplete Required Fields';
        detail = 'Required pre-procedure safety checklist items are incomplete.';
        break;
      }
      case 'outcome_documented': {
        const docObj = recordData.documentation as Record<string, unknown> | undefined;
        const status = recordData.status as string | undefined;
        if (status === 'Completed') {
          passed = Boolean(docObj && nonEmptyString(docObj.outcomeSummary || docObj.notes));
          detail = 'Completed procedure lacks documented outcome summary notes.';
        }
        break;
      }
      case 'doctor_verified':
        if (recordType === 'lab_report' || recordType === 'radiology_report') {
          passed =
            (recordData.verificationStatus === 'Verified' ||
              recordData.verificationStatus === 'Amended') &&
            nonEmptyString(recordData.verifiedByName || recordData.verifiedByUid);
          category = 'Missing Approval / Authorization';
          detail = 'Diagnostic report lacks explicit Doctor verification sign-off.';
        } else {
          passed = nonEmptyString(recordData.doctorName || recordData.doctorId);
          category = 'Missing Approval / Authorization';
          detail = 'Responsible attending Doctor attribution is missing.';
        }
        break;
      case 'ordered_branch_linked':
        passed = nonEmptyString(recordData.orderingBranchId) && nonEmptyString(recordData.performingBranchId);
        category = 'Inconsistent Record References';
        detail = 'Ordering or performing branch reference is missing.';
        break;
      case 'findings_documented':
        passed = nonEmptyString(recordData.findings);
        detail = 'Radiology findings text is blank.';
        break;
      case 'impression_documented':
        passed = nonEmptyString(recordData.impression);
        detail = 'Radiology impression text is blank.';
        break;
      case 'care_objectives': {
        const objectives = Array.isArray(recordData.objectives) ? recordData.objectives : [];
        passed = objectives.length > 0;
        detail = 'Care plan contains no documented treatment objectives.';
        break;
      }
      case 'planned_review_date':
        passed = nonEmptyString(recordData.plannedReviewDate);
        category = 'Incomplete Required Fields';
        detail = 'Care plan planned review milestone date is missing.';
        break;
      case 'batch_recorded':
        if (recordData.status === 'Administered') {
          passed = nonEmptyString(recordData.batchNumber);
          category = 'Incomplete Required Fields';
          detail = 'Administered vaccination record is missing physical batch/lot traceability.';
        }
        break;
      case 'route_site_recorded':
        passed = nonEmptyString(recordData.route) && nonEmptyString(recordData.administrationSite);
        category = 'Incomplete Required Fields';
        detail = 'Vaccination route or anatomical administration site is missing.';
        break;
      case 'certificate_approved':
        passed =
          (recordData.status === 'Approved' || recordData.status === 'Issued') &&
          nonEmptyString(recordData.doctorName || recordData.doctorUid);
        category = 'Missing Approval / Authorization';
        detail = 'Medical certificate does not have Doctor approval/issuance authorization.';
        break;
      case 'clinical_statement':
        passed = nonEmptyString(recordData.clinicalStatements);
        detail = 'Medical certificate clinical statement text is missing.';
        break;
      case 'patient_linkage':
        passed =
          nonEmptyString(recordData.patientId) &&
          (!patient || patient.id === recordData.patientId);
        category = 'Inconsistent Record References';
        detail = 'Record lacks consistent permanent patient profile linkage.';
        break;
      case 'custom_manual':
        passed = true;
        break;
    }

    if (!passed && item.required) {
      issues.push({
        checklistItemId: item.id,
        fieldKey: item.fieldKey,
        fieldLabel: item.label,
        category,
        issueType: 'Documentation Issue',
        description: detail,
      });
    }
  }

  return {
    recordType,
    recordId,
    recordReference,
    templateId: template.id,
    checkedCount: activeItems.length,
    missingDocumentationIssues: issues,
    passesChecklist: issues.length === 0,
  };
}

// ---------------------------------------------------------------------------
// 4. PRESCRIPTION & MEDICATION DOCUMENTATION AUDIT (NO CLINICAL APPROPRIATENESS)
// ---------------------------------------------------------------------------

export function auditPrescriptionDocumentation(params: {
  prescription: PrescriptionRecord;
  dispensingRecords: DispensingRecord[];
  patients: Patient[];
  defaultBranchId?: string;
}): PrescriptionAuditCheckResult {
  const { prescription, dispensingRecords, patients, defaultBranchId = 'branch-main' } = params;
  const issues: PrescriptionAuditCheckResult['documentationIssues'] = [];

  const matchedPatient = patients.find((p) => p.id === prescription.patientId);
  const doctorAuthorized =
    prescription.prescriptionStatus === 'Approved' &&
    Boolean(prescription.approvedByUid || prescription.approvedByName || prescription.doctorId);

  if (!doctorAuthorized) {
    issues.push({
      fieldKey: 'prescription_approved',
      label: 'Doctor Authorization Missing / Draft',
      category: 'Missing Approval / Authorization',
      detail: `Prescription ${prescription.rxNumber} status is "${prescription.prescriptionStatus || 'Draft'}" without verified Doctor sign-off.`,
    });
  }

  const patientLinked = Boolean(prescription.patientId && matchedPatient);
  if (!patientLinked) {
    issues.push({
      fieldKey: 'patient_linkage',
      label: 'Patient Profile Linkage Missing',
      category: 'Inconsistent Record References',
      detail: `Prescription ${prescription.rxNumber} does not link cleanly to a registered permanent patient ID.`,
    });
  }

  const hasMedicationDocumentation =
    Array.isArray(prescription.items) &&
    prescription.items.length > 0 &&
    prescription.items.every(
      (i) =>
        i.medicineName?.trim() &&
        i.dosage?.trim() &&
        i.frequency?.trim() &&
        i.duration?.trim()
    );

  if (!hasMedicationDocumentation) {
    issues.push({
      fieldKey: 'prescription_items',
      label: 'Incomplete Medication Fields',
      category: 'Incomplete Required Fields',
      detail: 'One or more prescribed items are missing dosage, frequency, or duration documentation.',
    });
  }

  const allergyCheckDocumented = Boolean(prescription.allergyCheckSnapshot);
  const hasConflicts = Boolean(prescription.allergyCheckSnapshot?.hasWarnings);
  const allergyAcknowledgementRecorded = hasConflicts
    ? Boolean(prescription.allergyWarningAcknowledgement?.acknowledgedAt)
    : true;

  if (hasConflicts && !allergyAcknowledgementRecorded) {
    issues.push({
      fieldKey: 'allergy_warning_acknowledged',
      label: 'Allergy Warning Acknowledgement Missing',
      category: 'Missing Approval / Authorization',
      detail: 'Allergy warning flag was triggered during prescription entry without documented clinician acknowledgement.',
    });
  }

  const matchedDispensing = dispensingRecords.filter(
    (d) =>
      d.prescriptionId === prescription.id ||
      d.consultationId === prescription.consultationId ||
      d.consultationId === prescription.visitId
  );
  const dispensingLinked =
    prescription.dispensingStatus === 'Pending' ||
    !prescription.dispensingStatus ||
    matchedDispensing.length > 0;

  if (!dispensingLinked) {
    issues.push({
      fieldKey: 'dispensing_linked',
      label: 'Dispensing Linkage Inconsistency',
      category: 'Inconsistent Record References',
      detail: `Dispensing status "${prescription.dispensingStatus}" has no corresponding dispensing transaction record.`,
    });
  }

  const branchId = resolveRecordBranchId(
    matchedDispensing[0]?.branchId || matchedPatient?.branchId || defaultBranchId
  );

  return {
    prescriptionId: prescription.id,
    rxNumber: prescription.rxNumber,
    patientId: prescription.patientId,
    branchId,
    doctorAuthorized,
    patientLinked,
    hasMedicationDocumentation,
    allergyCheckDocumented,
    allergyAcknowledgementRecorded,
    dispensingLinked,
    dispensingStatus: prescription.dispensingStatus,
    documentationIssues: issues,
    passesDocumentationAudit: issues.length === 0,
  };
}

// ---------------------------------------------------------------------------
// 5. REVIEW CASE LIFECYCLE, DUPLICATE GUARD & VERSIONED CORRECTION LINKAGE
// ---------------------------------------------------------------------------

export function buildClinicalQaReviewCase(params: {
  actor: ClinicalQaActor;
  existingCases: ClinicalQaReviewCase[];
  patient: Patient;
  branchId: string;
  recordType: ClinicalQaRecordType;
  recordId: string;
  recordReference: string;
  reviewCategory: ClinicalQaReviewCategory;
  checklistTemplateId?: string;
  customIssueKey?: string;
  dueDate?: string;
  assignedReviewer?: Pick<StaffMember, 'uid' | 'id' | 'name' | 'role'> | null;
  initialFindings?: Array<{
    category: ClinicalQaFindingCategory;
    customCategoryLabel?: string;
    checklistItemId?: string;
    fieldLabel?: string;
    description: string;
  }>;
}): ClinicalQaReviewCase {
  const {
    actor,
    existingCases,
    patient,
    branchId,
    recordType,
    recordId,
    recordReference,
    reviewCategory,
    checklistTemplateId,
    customIssueKey,
    dueDate,
    assignedReviewer,
    initialFindings = [],
  } = params;

  const resolvedBranch = resolveRecordBranchId(branchId || patient.branchId);
  if (!canCreateQaReviewCase(actor, resolvedBranch)) {
    throw new Error(
      'Unauthorized: Only Admin, active Doctors, or branch-authorized Clinical Quality Auditors may initiate quality review cases.'
    );
  }
  if (!patient || !patient.id) {
    throw new Error('Quality review case must reference an existing permanent patient record.');
  }
  if (!recordId.trim() || !recordReference.trim()) {
    throw new Error('Target clinical record ID and reference are required.');
  }

  const issueKey = normalizeQaIssueKey({
    recordType,
    recordId,
    reviewCategory,
    customIssueKey,
  });

  const duplicate = existingCases.find(
    (c) =>
      isQaCaseActive(c.status) &&
      c.recordType === recordType &&
      c.recordId === recordId.trim() &&
      (c.issueKey === issueKey || c.reviewCategory === reviewCategory)
  );
  if (duplicate) {
    throw new Error(
      `Duplicate active review prevented: Review case ${duplicate.caseReference} (${duplicate.status}) already covers ${recordReference} under "${duplicate.reviewCategory}".`
    );
  }

  const nowIso = new Date().toISOString();
  const id = `qa-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const caseReference = formatQaCaseReference(existingCases.length);
  const initialStatus: ClinicalQaLifecycleStatus = assignedReviewer?.uid ? 'Assigned' : 'Pending';

  const findings: ClinicalQaFindingEntry[] = initialFindings
    .filter((f) => f.description.trim().length >= 3)
    .map((f, idx) => ({
      id: `qaf-${Date.now()}-${idx}`,
      category: f.category,
      ...(f.customCategoryLabel?.trim() ? { customCategoryLabel: f.customCategoryLabel.trim() } : {}),
      issueType: 'Documentation Issue' as const,
      ...(f.checklistItemId ? { checklistItemId: f.checklistItemId } : {}),
      ...(f.fieldLabel ? { fieldLabel: f.fieldLabel } : {}),
      description: f.description.trim(),
      recordedAt: nowIso,
      recordedByUid: actor.uid,
      recordedByName: actor.name,
      recordedByRole: actor.role || 'Admin',
      status: 'Open' as const,
    }));

  const history: ClinicalQaHistoryEntry[] = [
    {
      id: `qah-${Date.now()}-1`,
      action: 'Review Case Created',
      newStatus: initialStatus,
      performedByUid: actor.uid,
      performedByName: actor.name,
      performedByRole: actor.role || 'Admin',
      performedAt: nowIso,
      notes: `Initiated documentation quality review (${reviewCategory}) for ${recordReference}.`,
    },
  ];

  if (assignedReviewer?.uid) {
    history.push({
      id: `qah-${Date.now()}-2`,
      action: 'Reviewer Assigned',
      previousStatus: 'Pending',
      newStatus: 'Assigned',
      performedByUid: actor.uid,
      performedByName: actor.name,
      performedByRole: actor.role || 'Admin',
      performedAt: nowIso,
      notes: `Assigned to ${assignedReviewer.name} (${assignedReviewer.role}).`,
    });
  }

  return {
    id,
    caseReference,
    recordType,
    recordId: recordId.trim(),
    recordReference: recordReference.trim(),
    issueKey,
    patientId: patient.id,
    patientCode: patient.patientId,
    patientName: patient.name,
    branchId: resolvedBranch,
    reviewCategory,
    ...(checklistTemplateId ? { checklistTemplateId } : {}),
    status: initialStatus,
    findingsOnly: true,
    ...(assignedReviewer?.uid
      ? {
          assignedReviewerUid: assignedReviewer.uid,
          assignedReviewerName: assignedReviewer.name,
          assignedReviewerRole: assignedReviewer.role,
          assignedAt: nowIso,
        }
      : {}),
    ...(dueDate ? { dueDate } : {}),
    createdAt: nowIso,
    createdByUid: actor.uid,
    createdByName: actor.name,
    createdByRole: actor.role || 'Admin',
    updatedAt: nowIso,
    updatedByUid: actor.uid,
    findings,
    clarifications: [],
    correctionReferences: [],
    history,
  };
}

export function assignClinicalQaReviewer(params: {
  actor: ClinicalQaActor;
  reviewCase: ClinicalQaReviewCase;
  reviewer: Pick<StaffMember, 'uid' | 'id' | 'name' | 'role' | 'clinicalAuditorAuthorized'>;
  dueDate?: string;
}): ClinicalQaReviewCase {
  const { actor, reviewCase, reviewer, dueDate } = params;
  if (!canManageQaWorkflow(actor, reviewCase)) {
    throw new Error('Unauthorized to assign reviewer on this quality review case.');
  }
  if (!isQaCaseActive(reviewCase.status)) {
    throw new Error(`Cannot assign reviewer on a ${reviewCase.status.toLowerCase()} review case.`);
  }
  if (reviewer.role === 'Accountant') {
    throw new Error('Accountant role cannot be assigned clinical documentation review cases.');
  }
  if (
    reviewer.role !== 'Admin' &&
    reviewer.role !== 'Doctor' &&
    !reviewer.clinicalAuditorAuthorized
  ) {
    throw new Error(
      `Staff member ${reviewer.name} must be an Admin, Doctor, or Authorized Clinical Auditor to review clinical QA cases.`
    );
  }
  const targetUid = reviewer.uid || reviewer.id;
  if (!targetUid) {
    throw new Error('Selected reviewer must have a valid staff account ID.');
  }

  const nowIso = new Date().toISOString();
  const nextStatus: ClinicalQaLifecycleStatus =
    reviewCase.status === 'Pending' ? 'Assigned' : reviewCase.status;

  return {
    ...reviewCase,
    status: nextStatus,
    assignedReviewerUid: targetUid,
    assignedReviewerName: reviewer.name,
    assignedReviewerRole: reviewer.role,
    assignedAt: nowIso,
    dueDate: dueDate || reviewCase.dueDate,
    updatedAt: nowIso,
    updatedByUid: actor.uid,
    history: [
      ...reviewCase.history,
      {
        id: `qah-${Date.now()}`,
        action: 'Reviewer Assigned',
        previousStatus: reviewCase.status,
        newStatus: nextStatus,
        performedByUid: actor.uid,
        performedByName: actor.name,
        performedByRole: actor.role || 'Admin',
        performedAt: nowIso,
        notes: `Assigned reviewer ${reviewer.name} (${reviewer.role}).`,
      },
    ],
  };
}

export function addClinicalQaFinding(params: {
  actor: ClinicalQaActor;
  reviewCase: ClinicalQaReviewCase;
  category: ClinicalQaFindingCategory;
  customCategoryLabel?: string;
  fieldLabel?: string;
  checklistItemId?: string;
  description: string;
}): ClinicalQaReviewCase {
  const { actor, reviewCase, category, customCategoryLabel, fieldLabel, checklistItemId, description } = params;
  if (!canManageQaWorkflow(actor, reviewCase)) {
    throw new Error('Unauthorized to record quality findings on this review case.');
  }
  if (!isQaCaseActive(reviewCase.status)) {
    throw new Error(`Cannot add findings to a ${reviewCase.status.toLowerCase()} case.`);
  }
  const cleanDesc = description.trim();
  if (cleanDesc.length < 5) {
    throw new Error('Documentation finding description must be at least 5 characters.');
  }

  const nowIso = new Date().toISOString();
  const newFinding: ClinicalQaFindingEntry = {
    id: `qaf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    category,
    ...(customCategoryLabel?.trim() ? { customCategoryLabel: customCategoryLabel.trim() } : {}),
    issueType: 'Documentation Issue',
    ...(checklistItemId ? { checklistItemId } : {}),
    ...(fieldLabel ? { fieldLabel } : {}),
    description: cleanDesc,
    recordedAt: nowIso,
    recordedByUid: actor.uid,
    recordedByName: actor.name,
    recordedByRole: actor.role || 'Admin',
    status: 'Open',
  };

  const nextStatus: ClinicalQaLifecycleStatus =
    reviewCase.status === 'Pending' || reviewCase.status === 'Assigned'
      ? 'In Review'
      : reviewCase.status;

  return {
    ...reviewCase,
    status: nextStatus,
    findings: [...reviewCase.findings, newFinding],
    updatedAt: nowIso,
    updatedByUid: actor.uid,
    history: [
      ...reviewCase.history,
      {
        id: `qah-${Date.now()}`,
        action: 'Finding Recorded',
        previousStatus: reviewCase.status,
        newStatus: nextStatus,
        performedByUid: actor.uid,
        performedByName: actor.name,
        performedByRole: actor.role || 'Admin',
        performedAt: nowIso,
        notes: `${category} (Documentation Issue): ${cleanDesc.slice(0, 120)}`,
      },
    ],
  };
}

export function requestClinicalQaClarification(params: {
  actor: ClinicalQaActor;
  reviewCase: ClinicalQaReviewCase;
  reason: string;
}): ClinicalQaReviewCase {
  const { actor, reviewCase, reason } = params;
  if (!canManageQaWorkflow(actor, reviewCase)) {
    throw new Error('Unauthorized to request clarification on this review case.');
  }
  if (!isQaCaseActive(reviewCase.status)) {
    throw new Error('Only active review cases can transition to Clarification Required.');
  }
  const cleanReason = reason.trim();
  if (cleanReason.length < 5) {
    throw new Error('Clarification request reason must be at least 5 characters.');
  }

  const nowIso = new Date().toISOString();
  return {
    ...reviewCase,
    status: 'Clarification Required',
    updatedAt: nowIso,
    updatedByUid: actor.uid,
    history: [
      ...reviewCase.history,
      {
        id: `qah-${Date.now()}`,
        action: 'Clarification Requested',
        previousStatus: reviewCase.status,
        newStatus: 'Clarification Required',
        performedByUid: actor.uid,
        performedByName: actor.name,
        performedByRole: actor.role || 'Admin',
        performedAt: nowIso,
        reason: cleanReason,
      },
    ],
  };
}

export function submitClinicalQaClarification(params: {
  actor: ClinicalQaActor;
  reviewCase: ClinicalQaReviewCase;
  responseText: string;
}): ClinicalQaReviewCase {
  const { actor, reviewCase, responseText } = params;
  if (!canSubmitQaClarification(actor, reviewCase)) {
    throw new Error('Unauthorized to submit clarification response for this branch review case.');
  }
  if (!isQaCaseActive(reviewCase.status)) {
    throw new Error('Clarifications can only be submitted on active QA cases.');
  }
  const cleanText = responseText.trim();
  if (cleanText.length < 5) {
    throw new Error('Clarification response must be at least 5 characters.');
  }

  const nowIso = new Date().toISOString();
  return {
    ...reviewCase,
    status: 'In Review',
    findings: reviewCase.findings.map((f) =>
      f.status === 'Open' ? { ...f, status: 'Clarified' } : f
    ),
    clarifications: [
      ...reviewCase.clarifications,
      {
        id: `qaclar-${Date.now()}`,
        respondedByUid: actor.uid,
        respondedByName: actor.name,
        respondedByRole: actor.role || 'Doctor',
        respondedAt: nowIso,
        responseText: cleanText,
      },
    ],
    updatedAt: nowIso,
    updatedByUid: actor.uid,
    history: [
      ...reviewCase.history,
      {
        id: `qah-${Date.now()}`,
        action: 'Clarification Submitted',
        previousStatus: reviewCase.status,
        newStatus: 'In Review',
        performedByUid: actor.uid,
        performedByName: actor.name,
        performedByRole: actor.role || 'Doctor',
        performedAt: nowIso,
        notes: cleanText.slice(0, 140),
      },
    ],
  };
}

export function requestClinicalQaCorrection(params: {
  actor: ClinicalQaActor;
  reviewCase: ClinicalQaReviewCase;
  reason: string;
}): ClinicalQaReviewCase {
  const { actor, reviewCase, reason } = params;
  if (!canManageQaWorkflow(actor, reviewCase)) {
    throw new Error('Unauthorized to request record correction on this review case.');
  }
  if (!isQaCaseActive(reviewCase.status)) {
    throw new Error('Only active review cases can transition to Correction Required.');
  }
  const cleanReason = reason.trim();
  if (cleanReason.length < 5) {
    throw new Error('Correction request reason must be at least 5 characters.');
  }

  const nowIso = new Date().toISOString();
  return {
    ...reviewCase,
    status: 'Correction Required',
    updatedAt: nowIso,
    updatedByUid: actor.uid,
    history: [
      ...reviewCase.history,
      {
        id: `qah-${Date.now()}`,
        action: 'Correction Requested',
        previousStatus: reviewCase.status,
        newStatus: 'Correction Required',
        performedByUid: actor.uid,
        performedByName: actor.name,
        performedByRole: actor.role || 'Admin',
        performedAt: nowIso,
        reason: cleanReason,
      },
    ],
  };
}

/**
 * Links an immutable versioned amendment executed through existing clinical workflows
 * (Consultations, Lab Results, Imaging Reports, Care Plans, Vaccinations, Certificates)
 * back to the QA review case without ever letting auditors overwrite medical records.
 */
export function recordVersionedClinicalCorrection(params: {
  actor: ClinicalQaActor;
  reviewCase: ClinicalQaReviewCase;
  correctionReason: string;
  amendmentSummary: string;
  previousSnapshotSummary: string;
  revisionNumber?: number;
  template?: ClinicalQaChecklistTemplate | null;
}): ClinicalQaReviewCase {
  const {
    actor,
    reviewCase,
    correctionReason,
    amendmentSummary,
    previousSnapshotSummary,
    revisionNumber,
    template,
  } = params;

  const authCheck = canExecuteClinicalCorrectionForRecordType(actor, reviewCase.recordType);
  if (!authCheck.allowed) {
    throw new Error(authCheck.reason || 'Unauthorized to record clinical amendment.');
  }
  if (!canAuditorAccessBranch(actor, reviewCase.branchId)) {
    throw new Error(`Staff member ${actor.name} lacks branch access (${reviewCase.branchId}) for correction.`);
  }
  if (!isQaCaseActive(reviewCase.status)) {
    throw new Error('Cannot attach versioned correction to a closed or already resolved case.');
  }

  const cleanReason = correctionReason.trim();
  const cleanSummary = amendmentSummary.trim();
  const cleanPrev = previousSnapshotSummary.trim();
  if (cleanReason.length < 5 || cleanSummary.length < 5 || cleanPrev.length < 3) {
    throw new Error(
      'Correction reason (min 5 chars), amendment summary (min 5 chars), and preserved original snapshot summary are required.'
    );
  }

  const nowIso = new Date().toISOString();
  const doctorApprovalRequired =
    template?.requireDoctorSignOffOnCorrection ?? reviewCase.recordType !== 'vaccination';
  const isDoctor = actor.role === 'Doctor';

  const corrRef = {
    id: `qacorr-${Date.now()}`,
    recordType: reviewCase.recordType,
    recordId: reviewCase.recordId,
    recordReference: reviewCase.recordReference,
    correctionReason: cleanReason,
    amendmentSummary: cleanSummary,
    ...(revisionNumber !== undefined ? { revisionNumber } : {}),
    previousSnapshotSummary: cleanPrev,
    correctedByUid: actor.uid,
    correctedByName: actor.name,
    correctedByRole: actor.role || 'Doctor',
    correctedAt: nowIso,
    doctorApprovalRequired,
    ...(isDoctor
      ? {
          approvedByDoctorUid: actor.uid,
          approvedByDoctorName: actor.name,
          approvedAt: nowIso,
        }
      : {}),
  };

  return {
    ...reviewCase,
    status: 'In Review',
    findings: reviewCase.findings.map((f) =>
      f.status === 'Open' || f.status === 'Clarified' ? { ...f, status: 'Corrected' } : f
    ),
    correctionReferences: [...reviewCase.correctionReferences, corrRef],
    updatedAt: nowIso,
    updatedByUid: actor.uid,
    history: [
      ...reviewCase.history,
      {
        id: `qah-${Date.now()}`,
        action: 'Versioned Correction Recorded',
        previousStatus: reviewCase.status,
        newStatus: 'In Review',
        performedByUid: actor.uid,
        performedByName: actor.name,
        performedByRole: actor.role || 'Doctor',
        performedAt: nowIso,
        reason: cleanReason,
        notes: `Linked immutable revision${revisionNumber ? ` #${revisionNumber}` : ''}: ${cleanSummary}`,
      },
    ],
  };
}

export function approveQaCorrectionByDoctor(params: {
  actor: ClinicalQaActor;
  reviewCase: ClinicalQaReviewCase;
  correctionId: string;
  approvalNotes?: string;
}): ClinicalQaReviewCase {
  const { actor, reviewCase, correctionId, approvalNotes } = params;
  if (!isActiveQaStaff(actor) || actor.role !== 'Doctor') {
    throw new Error('Only an active Doctor can sign off clinical record corrections.');
  }
  if (!canAuditorAccessBranch(actor, reviewCase.branchId)) {
    throw new Error('Doctor does not have access to this branch QA review case.');
  }

  const target = reviewCase.correctionReferences.find((c) => c.id === correctionId);
  if (!target) {
    throw new Error('Referenced clinical correction entry not found.');
  }

  const nowIso = new Date().toISOString();
  return {
    ...reviewCase,
    correctionReferences: reviewCase.correctionReferences.map((c) =>
      c.id === correctionId
        ? {
            ...c,
            approvedByDoctorUid: actor.uid,
            approvedByDoctorName: actor.name,
            approvedAt: nowIso,
          }
        : c
    ),
    updatedAt: nowIso,
    updatedByUid: actor.uid,
    history: [
      ...reviewCase.history,
      {
        id: `qah-${Date.now()}`,
        action: 'Doctor Approval Recorded',
        previousStatus: reviewCase.status,
        newStatus: reviewCase.status,
        performedByUid: actor.uid,
        performedByName: actor.name,
        performedByRole: 'Doctor',
        performedAt: nowIso,
        notes: approvalNotes?.trim() || `Doctor approved versioned correction on ${target.recordReference}.`,
      },
    ],
  };
}

export function resolveClinicalQaCase(params: {
  actor: ClinicalQaActor;
  reviewCase: ClinicalQaReviewCase;
  resolutionStatus: ClinicalQaResolutionStatus;
  resolutionNotes: string;
}): ClinicalQaReviewCase {
  const { actor, reviewCase, resolutionStatus, resolutionNotes } = params;
  if (!canManageQaWorkflow(actor, reviewCase)) {
    throw new Error('Unauthorized to resolve this clinical QA case.');
  }
  if (!isQaCaseActive(reviewCase.status)) {
    throw new Error(`Case ${reviewCase.caseReference} is already ${reviewCase.status}.`);
  }
  const cleanNotes = resolutionNotes.trim();
  if (cleanNotes.length < 5) {
    throw new Error('Resolution notes (at least 5 characters) are required.');
  }

  const hasUnapprovedCorrection = reviewCase.correctionReferences.some(
    (c) => c.doctorApprovalRequired && !c.approvedByDoctorUid
  );
  if (hasUnapprovedCorrection) {
    throw new Error(
      'Cannot resolve QA case while a linked clinical correction still requires Doctor approval sign-off.'
    );
  }

  const nowIso = new Date().toISOString();
  return {
    ...reviewCase,
    status: 'Resolved',
    findings: reviewCase.findings.map((f) => ({ ...f, status: 'Verified Closed' })),
    resolutionStatus,
    resolutionNotes: cleanNotes,
    resolvedAt: nowIso,
    resolvedByUid: actor.uid,
    resolvedByName: actor.name,
    updatedAt: nowIso,
    updatedByUid: actor.uid,
    history: [
      ...reviewCase.history,
      {
        id: `qah-${Date.now()}`,
        action: 'Case Resolved',
        previousStatus: reviewCase.status,
        newStatus: 'Resolved',
        performedByUid: actor.uid,
        performedByName: actor.name,
        performedByRole: actor.role || 'Admin',
        performedAt: nowIso,
        notes: `${resolutionStatus}: ${cleanNotes}`,
      },
    ],
  };
}

export function closeClinicalQaCase(params: {
  actor: ClinicalQaActor;
  reviewCase: ClinicalQaReviewCase;
  closingNotes?: string;
}): ClinicalQaReviewCase {
  const { actor, reviewCase, closingNotes } = params;
  if (!canManageQaWorkflow(actor, reviewCase)) {
    throw new Error('Unauthorized to close this QA case.');
  }
  if (reviewCase.status !== 'Resolved') {
    throw new Error('Only Resolved quality review cases can be formally Closed.');
  }

  const nowIso = new Date().toISOString();
  return {
    ...reviewCase,
    status: 'Closed',
    closedAt: nowIso,
    closedByUid: actor.uid,
    closedByName: actor.name,
    updatedAt: nowIso,
    updatedByUid: actor.uid,
    history: [
      ...reviewCase.history,
      {
        id: `qah-${Date.now()}`,
        action: 'Case Closed',
        previousStatus: 'Resolved',
        newStatus: 'Closed',
        performedByUid: actor.uid,
        performedByName: actor.name,
        performedByRole: actor.role || 'Admin',
        performedAt: nowIso,
        notes: closingNotes?.trim() || 'Quality review case formally archived as Closed.',
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// 6. RECORD EXTRACTION & BRANCH-WISE ZERO-PII AGGREGATE DASHBOARD SUMMARY
// ---------------------------------------------------------------------------

export function mapRecordSnapshotForChecklist(params: {
  recordType: ClinicalQaRecordType;
  recordId: string;
  consultations: Consultation[];
  prescriptions: PrescriptionRecord[];
  procedures: ClinicalProcedureRecord[];
  diagnosticResults: DiagnosticResultRecord[];
  imagingReports: ImagingReportRecord[];
  carePlans: ClinicalCarePlanRecord[];
  vaccinationRecords: VaccinationRecord[];
  medicalCertificates: MedicalCertificateRecord[];
}): {
  recordReference: string;
  patientId: string;
  branchId: string;
  data: Record<string, unknown>;
} | null {
  const {
    recordType,
    recordId,
    consultations,
    prescriptions,
    procedures,
    diagnosticResults,
    imagingReports,
    carePlans,
    vaccinationRecords,
    medicalCertificates,
  } = params;

  switch (recordType) {
    case 'consultation':
    case 'diagnosis': {
      const con = consultations.find((c) => c.id === recordId);
      if (!con) return null;
      return {
        recordReference: `CON-${con.id.toUpperCase()}`,
        patientId: con.patientId,
        branchId: resolveRecordBranchId(con.branchId),
        data: con as unknown as Record<string, unknown>,
      };
    }
    case 'prescription': {
      const rx = prescriptions.find((p) => p.id === recordId);
      if (!rx) return null;
      const con = consultations.find((c) => c.id === (rx.consultationId || rx.visitId || rx.id));
      return {
        recordReference: rx.rxNumber,
        patientId: rx.patientId,
        branchId: resolveRecordBranchId(con?.branchId),
        data: rx as unknown as Record<string, unknown>,
      };
    }
    case 'procedure': {
      const proc = procedures.find((p) => p.id === recordId);
      if (!proc) return null;
      return {
        recordReference: proc.procedureNumber,
        patientId: proc.patientId,
        branchId: resolveRecordBranchId(proc.branchId),
        data: proc as unknown as Record<string, unknown>,
      };
    }
    case 'lab_report': {
      const res = diagnosticResults.find((r) => r.id === recordId);
      if (!res) return null;
      return {
        recordReference: res.reportNumber,
        patientId: res.patientId,
        branchId: resolveRecordBranchId(res.performingBranchId || res.orderingBranchId),
        data: res as unknown as Record<string, unknown>,
      };
    }
    case 'radiology_report': {
      const rep = imagingReports.find((r) => r.id === recordId);
      if (!rep) return null;
      return {
        recordReference: rep.reportNumber,
        patientId: rep.patientId,
        branchId: resolveRecordBranchId(rep.performingBranchId || rep.orderingBranchId),
        data: rep as unknown as Record<string, unknown>,
      };
    }
    case 'care_plan': {
      const cp = carePlans.find((c) => c.id === recordId);
      if (!cp) return null;
      return {
        recordReference: cp.carePlanNumber,
        patientId: cp.patientId,
        branchId: resolveRecordBranchId(cp.branchId),
        data: cp as unknown as Record<string, unknown>,
      };
    }
    case 'vaccination': {
      const vax = vaccinationRecords.find((v) => v.id === recordId);
      if (!vax) return null;
      return {
        recordReference: vax.vaccinationNumber,
        patientId: vax.patientId,
        branchId: resolveRecordBranchId(vax.branchId),
        data: vax as unknown as Record<string, unknown>,
      };
    }
    case 'medical_certificate': {
      const cert = medicalCertificates.find((c) => c.id === recordId);
      if (!cert) return null;
      return {
        recordReference: cert.certificateReference,
        patientId: cert.patientId,
        branchId: resolveRecordBranchId(cert.branchId),
        data: cert as unknown as Record<string, unknown>,
      };
    }
  }
}

/**
 * Produces strictly de-identified branch-wise & record-type quality metrics.
 * Contains ZERO patient names, patient IDs, or doctor/staff public rankings.
 */
export function aggregateClinicalQaDashboardSummary(params: {
  cases: ClinicalQaReviewCase[];
  branches: ClinicBranch[];
  actor?: ClinicalQaActor | null;
  referenceDateIso?: string;
}): ClinicalQaDashboardSummary {
  const { cases, branches, actor, referenceDateIso = new Date().toISOString().split('T')[0] } = params;
  const scoped = actor
    ? cases.filter((c) => canAuditorAccessBranch(actor, c.branchId))
    : cases;

  let pendingCount = 0;
  let assignedOrInReviewCount = 0;
  let clarificationOrCorrectionCount = 0;
  let overdueCount = 0;
  let resolvedCount = 0;
  let closedCount = 0;

  const typeMap = new Map<ClinicalQaRecordType, { open: number; done: number }>();
  const branchMap = new Map<string, { open: number; overdue: number; done: number }>();

  for (const c of scoped) {
    const overdue = isQaCaseOverdue(c, referenceDateIso);
    if (overdue) overdueCount += 1;

    if (c.status === 'Pending') pendingCount += 1;
    else if (c.status === 'Assigned' || c.status === 'In Review') assignedOrInReviewCount += 1;
    else if (c.status === 'Clarification Required' || c.status === 'Correction Required') {
      clarificationOrCorrectionCount += 1;
    } else if (c.status === 'Resolved') resolvedCount += 1;
    else if (c.status === 'Closed') closedCount += 1;

    const isOpen = isQaCaseActive(c.status);
    const tStats = typeMap.get(c.recordType) || { open: 0, done: 0 };
    if (isOpen) tStats.open += 1;
    else tStats.done += 1;
    typeMap.set(c.recordType, tStats);

    const bId = resolveRecordBranchId(c.branchId);
    const bStats = branchMap.get(bId) || { open: 0, overdue: 0, done: 0 };
    if (isOpen) bStats.open += 1;
    else bStats.done += 1;
    if (overdue) bStats.overdue += 1;
    branchMap.set(bId, bStats);
  }

  const byRecordType = (Object.keys(QA_RECORD_TYPE_LABELS) as ClinicalQaRecordType[])
    .map((recordType) => {
      const stats = typeMap.get(recordType) || { open: 0, done: 0 };
      return {
        recordType,
        label: QA_RECORD_TYPE_LABELS[recordType],
        openCount: stats.open,
        resolvedOrClosedCount: stats.done,
      };
    })
    .filter((row) => row.openCount > 0 || row.resolvedOrClosedCount > 0);

  const branchNameLookup = new Map(branches.map((b) => [b.id, b.name]));
  const byBranch = Array.from(branchMap.entries()).map(([branchId, stats]) => ({
    branchId,
    branchName: branchNameLookup.get(branchId) || branchId,
    openCount: stats.open,
    overdueCount: stats.overdue,
    resolvedOrClosedCount: stats.done,
  }));

  return {
    totalCases: scoped.length,
    pendingCount,
    assignedOrInReviewCount,
    clarificationOrCorrectionCount,
    overdueCount,
    resolvedCount,
    closedCount,
    byRecordType,
    byBranch,
  };
}
