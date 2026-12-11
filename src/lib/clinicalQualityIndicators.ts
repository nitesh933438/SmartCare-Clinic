import {
  AdverseDrugReactionRecord,
  Appointment,
  AuditChecklistResponse,
  AuditFindingSeverity,
  CleaningTaskRecord,
  ClinicBranch,
  ClinicalHandoverRecord,
  ClinicalQualityAuditChecklistItem,
  ClinicalQualityAuditFinding,
  ClinicalQualityAuditRecord,
  ClinicalQualityAuditStatus,
  ClinicalQualityAuditTrailEntry,
  ClinicalQualityAuditType,
  ClinicalQualityDashboardSummary,
  ClinicalQualityImprovementPlan,
  ClinicalQualityIndicatorCategory,
  ClinicalQualityIndicatorComputedResult,
  ClinicalQualityIndicatorDefinition,
  ClinicalQualityIndicatorKey,
  Consultation,
  DiagnosticResultRecord,
  DoctorSetting,
  FollowUpRecommendation,
  ImagingReportRecord,
  ImprovementClosureDecision,
  ImprovementPlanStatus,
  InfectionControlAuditRecord,
  Patient,
  PatientAllergyRecord,
  PatientComplaintRecord,
  PatientFeedbackRecord,
  PatientSafetyCapaRecord,
  PdsaStage,
  PrescriptionRecord,
  QualityCapaRecord,
  StaffRole,
} from '../types/clinic';
import { canStaffAccessBranch } from './branchIsolation';

export interface ClinicalQualityActorContext {
  uid: string;
  name: string;
  role: StaffRole | 'Patient';
  status?: string;
  branchId?: string;
  branchIds?: string[];
  department?: string;
  isPatientSession?: boolean;
}

export const CQI_GOVERNANCE_NOTICE =
  'Clinic-defined internal operational targets only — no external clinical benchmarks are invented. Audits and PDSA evaluations are human-reviewed only.';

export const CQI_INDICATOR_CATEGORIES: ClinicalQualityIndicatorCategory[] = [
  'Patient Safety',
  'Clinical Documentation',
  'Medication & Pharmacy',
  'Care Continuity',
  'Diagnostics & Lab',
  'Infection Prevention',
  'Patient Experience',
  'Operational Quality',
];

export const QUALITY_AUDIT_TYPES: ClinicalQualityAuditType[] = [
  'Clinical documentation audits',
  'Pharmacy process audits',
  'Laboratory workflow audits',
  'Patient safety audits',
  'Infection prevention audits',
  'Operational quality audits',
];

export const PDSA_STAGES: PdsaStage[] = ['Plan', 'Do', 'Study', 'Act'];

export const DEFAULT_CHECKLIST_TEMPLATES_BY_TYPE: Record<
  ClinicalQualityAuditType,
  Array<{ section: string; criterion: string; guidance: string; required: boolean }>
> = {
  'Clinical documentation audits': [
    {
      section: 'Patient Identification',
      criterion: 'Two-identifier patient confirmation recorded prior to consultation documentation',
      guidance: 'Verify identityConfirmed flag or documented check against permanent patient ID.',
      required: true,
    },
    {
      section: 'Clinical Record Completeness',
      criterion: 'Chief complaints, vitals, assessment/diagnosis, and follow-up plan recorded before closure',
      guidance: 'Check completed consultation records in the audit period.',
      required: true,
    },
    {
      section: 'Allergy & Risk Screening',
      criterion: 'Known allergies / NKA status documented and verified where indicated',
      guidance: 'Cross-check patient allergy register and consultation allergy snapshot.',
      required: true,
    },
  ],
  'Pharmacy process audits': [
    {
      section: 'Prescription Verification',
      criterion: 'Only Doctor-approved prescriptions dispensed; draft/rejected items blocked',
      guidance: 'Sample dispensing records against prescriptionStatus === Approved.',
      required: true,
    },
    {
      section: 'Allergy & Safety Check',
      criterion: 'Prescription allergy checks and safety alert acknowledgements reviewed prior to issue',
      guidance: 'Inspect warning acknowledgements and pharmacist verification notes.',
      required: true,
    },
    {
      section: 'Inventory & FEFO Hygiene',
      criterion: 'Batch expiry labels and quarantine/recall checks current in pharmacy store',
      guidance: 'Review batch stock log without storing patient identifiers.',
      required: false,
    },
  ],
  'Laboratory workflow audits': [
    {
      section: 'Sample Chain of Custody',
      criterion: 'Diagnostic samples matched to order numbers and barcoded prior to processing',
      guidance: 'Review sample mismatch logs and lab processing timestamps.',
      required: true,
    },
    {
      section: 'Result Verification & Release',
      criterion: 'Authorized verification recorded prior to releasing laboratory reports',
      guidance: 'Inspect verifiedAt metadata and critical alert escalation logs.',
      required: true,
    },
    {
      section: 'Internal Quality Control',
      criterion: 'Daily QC runs documented and failed QC holds followed prior to test release',
      guidance: 'Inspect diagnosticQcRecords for the audit period.',
      required: true,
    },
  ],
  'Patient safety audits': [
    {
      section: 'Safety Alert Governance',
      criterion: 'Active critical/high safety alerts verified by authorized clinical staff and reviewed on schedule',
      guidance: 'Inspect patientSafetyAlerts review due dates and verification trails.',
      required: true,
    },
    {
      section: 'Handover Continuity',
      criterion: 'Shift/clinical handovers include SBAR context and explicit receiving acknowledgement',
      guidance: 'Verify handover acknowledgement compliance without copying clinical PHI.',
      required: true,
    },
    {
      section: 'CAPA Closure',
      criterion: 'Assigned safety CAPA actions have documented verification evidence prior to closure',
      guidance: 'Check linked patientSafetyCapas status and evidence references.',
      required: true,
    },
  ],
  'Infection prevention audits': [
    {
      section: 'Environmental Cleaning',
      criterion: 'Scheduled clinical area and equipment disinfection tasks completed and verified',
      guidance: 'Review cleaningTasks and equipmentDisinfections records.',
      required: true,
    },
    {
      section: 'Hand Hygiene & PPE',
      criterion: 'Observed hand hygiene and barrier compliance checklist logged per schedule',
      guidance: 'Inspect hand hygiene observations and IPC audit notes.',
      required: true,
    },
    {
      section: 'Biomedical Waste Segregation',
      criterion: 'Color-coded waste collection and authorized handover logs complete within retention window',
      guidance: 'Check waste collection & handover exception logs.',
      required: false,
    },
  ],
  'Operational quality audits': [
    {
      section: 'Front Desk & Queue Coordination',
      criterion: 'Check-in timestamps, room assignments, and queue adjustments logged with reasons',
      guidance: 'Review appointment queue adjustment trails without patient PII.',
      required: true,
    },
    {
      section: 'Follow-Up & Recall Tracking',
      criterion: 'Recommended follow-ups tracked to scheduled or completed disposition',
      guidance: 'Check followUpRecommendations and recall attempt closures.',
      required: true,
    },
    {
      section: 'Feedback & Complaint SLA',
      criterion: 'Patient service complaints acknowledged and resolved within clinic-defined SLAs',
      guidance: 'Review aggregate complaint resolution metrics and assignment logs.',
      required: true,
    },
  ],
};

// ---------------------------------------------------------------------------
// Permissions & Privacy Sanitization Helpers
// ---------------------------------------------------------------------------

export function canRoleAccessClinicalQualityModule(
  actor: ClinicalQualityActorContext | null | undefined
): boolean {
  if (!actor || actor.isPatientSession || actor.role === 'Patient') return false;
  if (actor.status && actor.status !== 'active') return false;
  return ['Admin', 'Doctor', 'Pharmacist', 'Receptionist', 'Accountant'].includes(
    actor.role
  );
}

export function canActorConfigureIndicators(
  actor: ClinicalQualityActorContext | null | undefined
): boolean {
  if (!canRoleAccessClinicalQualityModule(actor)) return false;
  return actor!.role === 'Admin';
}

export function canActorViewQualityAudits(
  actor: ClinicalQualityActorContext | null | undefined
): boolean {
  if (!canRoleAccessClinicalQualityModule(actor)) return false;
  // Accountant receives aggregate KPI & summary reports ONLY; strictly NO clinical audit access.
  return ['Admin', 'Doctor', 'Pharmacist', 'Receptionist'].includes(actor!.role);
}

export function canActorCreateAudit(
  actor: ClinicalQualityActorContext | null | undefined,
  auditType: ClinicalQualityAuditType
): boolean {
  if (!canActorViewQualityAudits(actor)) return false;
  if (actor!.role === 'Admin' || actor!.role === 'Doctor') return true;
  if (actor!.role === 'Pharmacist') {
    return auditType === 'Pharmacy process audits';
  }
  if (actor!.role === 'Receptionist') {
    return auditType === 'Operational quality audits';
  }
  return false;
}

export function canActorEditAuditRecord(
  actor: ClinicalQualityActorContext | null | undefined,
  audit: ClinicalQualityAuditRecord
): boolean {
  if (!canActorViewQualityAudits(actor)) return false;
  if (audit.status === 'Closed' || audit.immutableClosed) return false;
  if (actor!.role === 'Admin') return true;
  if (!canStaffAccessBranch(actor as never, audit.branchId)) return false;
  if (actor!.role === 'Doctor') {
    return audit.status !== 'Approved';
  }
  if (actor!.role === 'Pharmacist') {
    return (
      audit.auditType === 'Pharmacy process audits' &&
      ['Planned', 'Checklist Ready', 'In Progress', 'Returned for Revision'].includes(
        audit.status
      )
    );
  }
  if (actor!.role === 'Receptionist') {
    return (
      audit.auditType === 'Operational quality audits' &&
      ['Planned', 'Checklist Ready', 'In Progress', 'Returned for Revision'].includes(
        audit.status
      )
    );
  }
  return false;
}

export function canActorReviewAudit(
  actor: ClinicalQualityActorContext | null | undefined,
  audit: ClinicalQualityAuditRecord
): boolean {
  if (!canActorViewQualityAudits(actor)) return false;
  if (audit.status === 'Closed' || audit.immutableClosed) return false;
  if (!['Admin', 'Doctor'].includes(actor!.role)) return false;
  if (actor!.role !== 'Admin' && !canStaffAccessBranch(actor as never, audit.branchId)) {
    return false;
  }
  // Separation of duties: Auditor cannot independently review their own submitted audit
  return actor!.uid !== audit.auditorUid;
}

export function canActorApproveOrCloseAudit(
  actor: ClinicalQualityActorContext | null | undefined,
  audit: ClinicalQualityAuditRecord
): boolean {
  if (!canActorViewQualityAudits(actor)) return false;
  if (audit.status === 'Closed' || audit.immutableClosed) return false;
  if (!['Admin', 'Doctor'].includes(actor!.role)) return false;
  if (actor!.role !== 'Admin' && !canStaffAccessBranch(actor as never, audit.branchId)) {
    return false;
  }
  // Separation of duties: Auditor cannot self-approve or close their own audit
  return actor!.uid !== audit.auditorUid;
}

export function canActorViewImprovementPlans(
  actor: ClinicalQualityActorContext | null | undefined
): boolean {
  if (!canRoleAccessClinicalQualityModule(actor)) return false;
  return ['Admin', 'Doctor', 'Pharmacist', 'Receptionist'].includes(actor!.role);
}

export function canActorCreateImprovementPlan(
  actor: ClinicalQualityActorContext | null | undefined
): boolean {
  if (!canActorViewImprovementPlans(actor)) return false;
  return ['Admin', 'Doctor', 'Pharmacist'].includes(actor!.role);
}

export function canActorUpdateImprovementPlan(
  actor: ClinicalQualityActorContext | null | undefined,
  plan: ClinicalQualityImprovementPlan
): boolean {
  if (!canActorViewImprovementPlans(actor)) return false;
  if (plan.status === 'Closed') return false;
  if (actor!.role === 'Admin') return true;
  if (!canStaffAccessBranch(actor as never, plan.branchId)) return false;
  if (actor!.role === 'Doctor') return true;
  if (actor!.role === 'Pharmacist') {
    return (
      plan.responsibleUid === actor!.uid ||
      plan.department.toLowerCase().includes('pharm')
    );
  }
  if (actor!.role === 'Receptionist') {
    return (
      plan.responsibleUid === actor!.uid ||
      plan.department.toLowerCase().includes('front') ||
      plan.department.toLowerCase().includes('reception') ||
      plan.department.toLowerCase().includes('operation')
    );
  }
  return false;
}

export function canActorVerifyOrCloseImprovementPlan(
  actor: ClinicalQualityActorContext | null | undefined,
  plan: ClinicalQualityImprovementPlan
): boolean {
  if (!canActorViewImprovementPlans(actor)) return false;
  if (plan.status === 'Closed') return false;
  if (!['Admin', 'Doctor'].includes(actor!.role)) return false;
  if (actor!.role !== 'Admin' && !canStaffAccessBranch(actor as never, plan.branchId)) {
    return false;
  }
  return true;
}

export function canActorExportQualityReport(
  actor: ClinicalQualityActorContext | null | undefined,
  reportKind: 'indicators' | 'audits' | 'plans'
): boolean {
  if (!canRoleAccessClinicalQualityModule(actor)) return false;
  if (actor!.role === 'Admin' || actor!.role === 'Doctor') return true;
  if (actor!.role === 'Pharmacist') {
    return reportKind === 'indicators' || reportKind === 'plans' || reportKind === 'audits';
  }
  if (actor!.role === 'Accountant') {
    // Accountant can export non-clinical aggregate indicator summaries only
    return reportKind === 'indicators';
  }
  return false;
}

const SECRET_OR_PII_PATTERNS: RegExp[] = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/i,
  /\bBearer\s+[A-Za-z0-9._-]{12,}/i,
  /\bAIza[0-9A-Za-z_-]{20,}\b/,
  /\bsk-[0-9A-Za-z]{16,}\b/,
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i,
  /(?:\+91[\s-]?)?[6-9]\d{9}\b/,
];

export function sanitizeEvidenceStorageKeys(rawKeys: string[]): string[] {
  const cleaned: string[] = [];
  for (const raw of rawKeys) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;
    if (trimmed.length > 200) {
      throw new Error('Evidence storage reference exceeds maximum length (200 chars).');
    }
    for (const rx of SECRET_OR_PII_PATTERNS) {
      if (rx.test(trimmed)) {
        throw new Error(
          'Evidence references must be sanitized private storage keys only (no patient emails, phones, tokens, or private keys).'
        );
      }
    }
    if (!cleaned.includes(trimmed)) {
      cleaned.push(trimmed);
    }
  }
  return cleaned.slice(0, 25);
}

export function scrubTextForZeroPiiExport(text: string | undefined | null): string {
  let clean = String(text || '')
    .replace(/[\r\n]+/g, ' ')
    .trim();
  clean = clean.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[redacted-email]');
  clean = clean.replace(/(?:\+91[\s-]?)?[6-9]\d{9}\b/g, '[redacted-phone]');
  clean = clean.replace(/\bSC-\d{4}-\d{3,6}\b/gi, '[redacted-pat-code]');
  clean = clean.replace(/\bPAT-\d{2,6}\b/gi, '[redacted-pat-id]');
  return clean;
}

// ---------------------------------------------------------------------------
// Default 10 Clinical Quality Indicator Definitions (Clinic-Defined Targets)
// ---------------------------------------------------------------------------

export function buildDefaultClinicalQualityIndicators(
  createdAt = '2026-12-01T00:00:00.000Z'
): ClinicalQualityIndicatorDefinition[] {
  const baseMeta = {
    clinicDefinedTarget: true as const,
    targetRationale:
      'Clinic-defined internal operational target configured by administration (not an external clinical benchmark).',
    branchId: 'all',
    department: 'all',
    active: true,
    version: 1,
    definitionHistory: [],
    createdByUid: 'user-admin',
    createdByName: 'Clinic Administrator',
    createdAt,
    updatedByUid: 'user-admin',
    updatedByName: 'Clinic Administrator',
    updatedAt: createdAt,
  };

  return [
    {
      ...baseMeta,
      id: 'cqi_def_patient_id',
      indicatorCode: 'CQI-2026-0001',
      indicatorKey: 'patient_identification_compliance',
      name: 'Patient Identification Compliance',
      description:
        'Percentage of recorded consultations/encounters with explicit patient identity verification confirmed prior to documentation.',
      category: 'Patient Safety',
      measurementDefinition:
        '(Consultations with identityConfirmed = true / Total consultations in period, branch & department scope) × 100',
      numeratorDefinition: 'Consultations with explicit identityConfirmed === true',
      denominatorDefinition: 'Total consultations in selected period, branch & department scope',
      unit: '%',
      targetValue: 95,
      targetDirection: 'higher_is_better',
      dataSource: 'consultations, appointments',
    },
    {
      ...baseMeta,
      id: 'cqi_def_doc_completeness',
      indicatorCode: 'CQI-2026-0002',
      indicatorKey: 'clinical_documentation_completeness',
      name: 'Clinical Documentation Completeness',
      description:
        'Percentage of consultations with completed documentation status including chief complaints, diagnosis, vitals, and clinical notes.',
      category: 'Clinical Documentation',
      measurementDefinition:
        '(Consultations marked Completed or containing complaints, diagnosis, notes & vitals / Total consultations in scope) × 100',
      numeratorDefinition:
        'Consultations with documentationStatus = Completed or complete clinical fields (complaints, diagnosis, clinicalNotes, BP/pulse)',
      denominatorDefinition: 'Total consultations in selected period, branch & department scope',
      unit: '%',
      targetValue: 92,
      targetDirection: 'higher_is_better',
      dataSource: 'consultations',
    },
    {
      ...baseMeta,
      id: 'cqi_def_rx_review',
      indicatorCode: 'CQI-2026-0003',
      indicatorKey: 'prescription_review_compliance',
      name: 'Prescription Review Compliance',
      description:
        'Percentage of prescribed consultations that received formal doctor approval/review without remaining in unreviewed Draft/Pending status.',
      category: 'Medication & Pharmacy',
      measurementDefinition:
        '(Prescribed consultations with prescriptionStatus or rxReviewStatus = Approved / Total consultations containing prescriptions) × 100',
      numeratorDefinition:
        'Consultations with prescriptions where prescriptionStatus === Approved or rxReviewStatus === Approved',
      denominatorDefinition: 'Total consultations with at least one prescribed item in scope',
      unit: '%',
      targetValue: 95,
      targetDirection: 'higher_is_better',
      dataSource: 'consultations, prescriptions',
    },
    {
      ...baseMeta,
      id: 'cqi_def_allergy_doc',
      indicatorCode: 'CQI-2026-0004',
      indicatorKey: 'allergy_documentation_completeness',
      name: 'Allergy Documentation Completeness',
      description:
        'Percentage of patient encounters in scope where patient allergy profile or consultation allergy check snapshot is documented.',
      category: 'Medication & Pharmacy',
      measurementDefinition:
        '(Consultations whose patient has recorded allergy entries, verified allergy register records, or allergyCheckSnapshot / Total consultations in scope) × 100',
      numeratorDefinition:
        'Consultations with documented patient allergies, PatientAllergyRecord entry, or explicit allergyCheckSnapshot',
      denominatorDefinition: 'Total consultations in selected period, branch & department scope',
      unit: '%',
      targetValue: 90,
      targetDirection: 'higher_is_better',
      dataSource: 'consultations, patients, patientAllergies',
    },
    {
      ...baseMeta,
      id: 'cqi_def_followup_completion',
      indicatorCode: 'CQI-2026-0005',
      indicatorKey: 'follow_up_completion_rates',
      name: 'Follow-Up Completion Rate',
      description:
        'Percentage of non-cancelled doctor follow-up recommendations in period scope that reached Completed status.',
      category: 'Care Continuity',
      measurementDefinition:
        '(Follow-ups in Completed status / Total non-cancelled follow-up recommendations in scope) × 100',
      numeratorDefinition: 'Follow-up recommendations with status === Completed',
      denominatorDefinition: 'Non-cancelled follow-up recommendations due or created in scope',
      unit: '%',
      targetValue: 80,
      targetDirection: 'higher_is_better',
      dataSource: 'followUps',
    },
    {
      ...baseMeta,
      id: 'cqi_def_investigation_review',
      indicatorCode: 'CQI-2026-0006',
      indicatorKey: 'investigation_result_review_completion',
      name: 'Investigation Result Review Completion',
      description:
        'Percentage of diagnostic laboratory results and radiology imaging reports in scope verified by authorized clinicians.',
      category: 'Diagnostics & Lab',
      measurementDefinition:
        '((Verified lab results + Verified imaging reports) / (Total lab results + Total imaging reports in scope)) × 100',
      numeratorDefinition: 'Lab results with verificationStatus === Verified plus Verified imaging reports',
      denominatorDefinition: 'Total diagnostic lab results and imaging reports in scope',
      unit: '%',
      targetValue: 90,
      targetDirection: 'higher_is_better',
      dataSource: 'diagnosticResults, imagingReports',
    },
    {
      ...baseMeta,
      id: 'cqi_def_handover_ack',
      indicatorCode: 'CQI-2026-0007',
      indicatorKey: 'patient_handover_acknowledgement_rates',
      name: 'Patient Handover Acknowledgement Rate',
      description:
        'Percentage of submitted active clinical/shift handovers explicitly acknowledged by the receiving clinician.',
      category: 'Care Continuity',
      measurementDefinition:
        '(Submitted handovers acknowledged by receiving staff / Total submitted non-cancelled handovers in scope) × 100',
      numeratorDefinition:
        'Handovers with acknowledgedAt or status in [Acknowledged, In Progress, Completed]',
      denominatorDefinition: 'Non-Draft, non-Cancelled clinical handovers in scope',
      unit: '%',
      targetValue: 90,
      targetDirection: 'higher_is_better',
      dataSource: 'clinicalHandovers',
    },
    {
      ...baseMeta,
      id: 'cqi_def_ipc_checklist',
      indicatorCode: 'CQI-2026-0008',
      indicatorKey: 'infection_prevention_checklist_compliance',
      name: 'Infection Prevention Checklist Compliance',
      description:
        'Combined completion and verification compliance across IPC cleaning tasks and infection prevention audit checklists.',
      category: 'Infection Prevention',
      measurementDefinition:
        '((Completed/verified cleaning tasks + Compliant IPC audit checklist items) / (Total scheduled cleaning tasks + Total scored IPC checklist items)) × 100',
      numeratorDefinition:
        'Completed or verified IPC cleaning tasks plus Passed IPC audit checklist items',
      denominatorDefinition: 'Total scheduled IPC cleaning tasks plus scored IPC audit items in scope',
      unit: '%',
      targetValue: 90,
      targetDirection: 'higher_is_better',
      dataSource: 'cleaningTasks, infectionControlAudits',
    },
    {
      ...baseMeta,
      id: 'cqi_def_feedback_resolution',
      indicatorCode: 'CQI-2026-0009',
      indicatorKey: 'patient_feedback_resolution_rates',
      name: 'Patient Feedback & Complaint Resolution Rate',
      description:
        'Percentage of patient service complaints in scope that have been Resolved or Closed within the clinic quality workflow.',
      category: 'Patient Experience',
      measurementDefinition:
        '(Complaints in Resolved or Closed status / Total submitted patient complaints in scope) × 100',
      numeratorDefinition: 'Patient complaints with status === Resolved or Closed',
      denominatorDefinition: 'Total patient complaints submitted in scope',
      unit: '%',
      targetValue: 85,
      targetDirection: 'higher_is_better',
      dataSource: 'patientComplaints, patientFeedback',
    },
    {
      ...baseMeta,
      id: 'cqi_def_safety_capa_closure',
      indicatorCode: 'CQI-2026-0010',
      indicatorKey: 'patient_safety_action_closure_rates',
      name: 'Patient Safety CAPA Action Closure Rate',
      description:
        'Percentage of patient safety and quality CAPA actions in scope that reached Verified or Closed status.',
      category: 'Patient Safety',
      measurementDefinition:
        '(Verified or Closed safety & quality CAPAs / Total safety & quality CAPAs in scope) × 100',
      numeratorDefinition: 'Safety & quality CAPA records with status Verified or Closed',
      denominatorDefinition: 'Total patientSafetyCapas + qualityCapaPlans in scope',
      unit: '%',
      targetValue: 85,
      targetDirection: 'higher_is_better',
      dataSource: 'patientSafetyCapas, qualityCapaPlans',
    },
  ];
}

// ---------------------------------------------------------------------------
// Indicator Definition Management (Admin Only)
// ---------------------------------------------------------------------------

export function createIndicatorDefinition(params: {
  actor: ClinicalQualityActorContext;
  name: string;
  description: string;
  category: ClinicalQualityIndicatorCategory;
  measurementDefinition: string;
  numeratorDefinition: string;
  denominatorDefinition: string;
  unit?: '%' | 'count';
  targetValue: number;
  targetDirection?: 'higher_is_better' | 'lower_is_better';
  targetRationale: string;
  branchId?: string;
  department?: string;
  dataSource: string;
  existingCount?: number;
  nowIso?: string;
}): ClinicalQualityIndicatorDefinition {
  if (!canActorConfigureIndicators(params.actor)) {
    throw new Error('Only Clinic Administrators can define clinical quality indicators.');
  }
  const cleanName = params.name.trim();
  if (!cleanName || !params.measurementDefinition.trim()) {
    throw new Error('Indicator name and measurement definition are required.');
  }
  const unit = params.unit || '%';
  if (!Number.isFinite(params.targetValue) || params.targetValue < 0) {
    throw new Error('Clinic-defined target value must be a non-negative number.');
  }
  if (unit === '%' && params.targetValue > 100) {
    throw new Error('Percentage target value cannot exceed 100%.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const seq = String((params.existingCount || 0) + 1).padStart(4, '0');
  const year = nowIso.slice(0, 4) || '2026';

  return {
    id: `cqi_def_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    indicatorCode: `CQI-${year}-${seq}`,
    indicatorKey: 'custom_clinical_indicator',
    name: cleanName,
    description: params.description.trim() || cleanName,
    category: params.category,
    measurementDefinition: params.measurementDefinition.trim(),
    numeratorDefinition: params.numeratorDefinition.trim() || 'Clinic-defined numerator count',
    denominatorDefinition: params.denominatorDefinition.trim() || 'Clinic-defined denominator count',
    unit,
    targetValue: params.targetValue,
    targetDirection: params.targetDirection || 'higher_is_better',
    clinicDefinedTarget: true,
    targetRationale:
      params.targetRationale.trim() ||
      'Clinic-defined operational target configured by clinic administration.',
    branchId: params.branchId?.trim() || 'all',
    department: params.department?.trim() || 'all',
    dataSource: params.dataSource.trim() || 'Manual / Clinic Operations',
    active: true,
    version: 1,
    definitionHistory: [],
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
    updatedAt: nowIso,
  };
}

export function updateIndicatorDefinition(params: {
  actor: ClinicalQualityActorContext;
  existing: ClinicalQualityIndicatorDefinition;
  targetValue: number;
  targetRationale: string;
  measurementDefinition?: string;
  numeratorDefinition?: string;
  denominatorDefinition?: string;
  branchId?: string;
  department?: string;
  active?: boolean;
  reason: string;
  nowIso?: string;
}): ClinicalQualityIndicatorDefinition {
  if (!canActorConfigureIndicators(params.actor)) {
    throw new Error('Only Clinic Administrators can modify indicator definitions or targets.');
  }
  if (!params.reason.trim()) {
    throw new Error('A governance reason is required when changing an indicator definition or target.');
  }
  if (!Number.isFinite(params.targetValue) || params.targetValue < 0) {
    throw new Error('Target value must be zero or greater.');
  }
  if (params.existing.unit === '%' && params.targetValue > 100) {
    throw new Error('Percentage target value cannot exceed 100%.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const nextMeasure =
    params.measurementDefinition?.trim() || params.existing.measurementDefinition;

  const historyEntry = {
    id: `cqidefchg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    changedAt: nowIso,
    changedByUid: params.actor.uid,
    changedByName: params.actor.name,
    changedByRole: params.actor.role as StaffRole,
    reason: params.reason.trim(),
    previousTargetValue: params.existing.targetValue,
    newTargetValue: params.targetValue,
    previousMeasurementDefinition: params.existing.measurementDefinition,
    newMeasurementDefinition: nextMeasure,
  };

  return {
    ...params.existing,
    targetValue: params.targetValue,
    targetRationale: params.targetRationale.trim() || params.existing.targetRationale,
    measurementDefinition: nextMeasure,
    numeratorDefinition:
      params.numeratorDefinition?.trim() || params.existing.numeratorDefinition,
    denominatorDefinition:
      params.denominatorDefinition?.trim() || params.existing.denominatorDefinition,
    branchId: params.branchId?.trim() || params.existing.branchId,
    department: params.department?.trim() || params.existing.department,
    active: params.active ?? params.existing.active,
    version: params.existing.version + 1,
    definitionHistory: [...params.existing.definitionHistory, historyEntry],
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// Live Indicator Calculation Engine
// ---------------------------------------------------------------------------

function normalizeYmd(value?: string): string {
  if (!value) return '';
  return String(value).slice(0, 10);
}

function inDateRange(dateStr: string | undefined, start: string, end: string): boolean {
  const ymd = normalizeYmd(dateStr);
  if (!ymd) return false;
  if (start && ymd < start) return false;
  if (end && ymd > end) return false;
  return true;
}

function matchesBranch(recordBranch: string | undefined, filterBranch: string): boolean {
  if (!filterBranch || filterBranch === 'all') return true;
  return (recordBranch || 'branch-main') === filterBranch;
}

function matchesDepartment(recordDept: string | undefined, filterDept: string): boolean {
  if (!filterDept || filterDept === 'all') return true;
  return (recordDept || '').trim().toLowerCase() === filterDept.trim().toLowerCase();
}

export interface CalculateIndicatorsInput {
  definitions: ClinicalQualityIndicatorDefinition[];
  periodStart: string; // YYYY-MM-DD
  periodEnd: string; // YYYY-MM-DD
  branchId?: string; // 'all' or branchId
  department?: string; // 'all' or department name
  nowIso?: string;
  consultations: Consultation[];
  appointments: Appointment[];
  prescriptions: PrescriptionRecord[];
  patients: Patient[];
  patientAllergies: PatientAllergyRecord[];
  adverseDrugReactions?: AdverseDrugReactionRecord[];
  followUps: FollowUpRecommendation[];
  diagnosticResults: DiagnosticResultRecord[];
  imagingReports: ImagingReportRecord[];
  clinicalHandovers: ClinicalHandoverRecord[];
  cleaningTasks: CleaningTaskRecord[];
  infectionControlAudits: InfectionControlAuditRecord[];
  patientComplaints: PatientComplaintRecord[];
  patientFeedback: PatientFeedbackRecord[];
  patientSafetyCapas: PatientSafetyCapaRecord[];
  qualityCapas: QualityCapaRecord[];
  doctors: DoctorSetting[];
  qualityAudits?: ClinicalQualityAuditRecord[];
}

export function calculateQualityIndicators(
  input: CalculateIndicatorsInput
): ClinicalQualityIndicatorComputedResult[] {
  const nowIso = input.nowIso || new Date().toISOString();
  const filterBranch = input.branchId || 'all';
  const filterDept = input.department || 'all';

  const appointmentById = new Map<string, Appointment>();
  for (const appt of input.appointments) {
    appointmentById.set(appt.id, appt);
  }
  const doctorDeptById = new Map<string, string>();
  const doctorDeptByName = new Map<string, string>();
  for (const doc of input.doctors) {
    if (doc.id && doc.department) doctorDeptById.set(doc.id, doc.department);
    if (doc.name && doc.department) doctorDeptByName.set(doc.name.toLowerCase(), doc.department);
  }
  const patientById = new Map<string, Patient>();
  for (const p of input.patients) {
    patientById.set(p.id, p);
  }
  const allergyByPatient = new Set<string>();
  for (const al of input.patientAllergies) {
    if (al.patientId) allergyByPatient.add(al.patientId);
  }
  for (const adr of input.adverseDrugReactions || []) {
    if (adr.patientId) allergyByPatient.add(adr.patientId);
  }

  const resolveConsultationDept = (c: Consultation): string => {
    if (c.appointmentId && appointmentById.has(c.appointmentId)) {
      return appointmentById.get(c.appointmentId)!.department || 'General Medicine';
    }
    if (c.doctorId && doctorDeptById.has(c.doctorId)) {
      return doctorDeptById.get(c.doctorId)!;
    }
    if (c.doctorName && doctorDeptByName.has(c.doctorName.toLowerCase())) {
      return doctorDeptByName.get(c.doctorName.toLowerCase())!;
    }
    return 'General Medicine';
  };

  const resolveEffectiveFilter = (def: ClinicalQualityIndicatorDefinition) => {
    const effectiveBranch =
      filterBranch !== 'all' ? filterBranch : def.branchId || 'all';
    const effectiveDept =
      filterDept !== 'all' ? filterDept : def.department || 'all';
    return { effectiveBranch, effectiveDept };
  };

  return input.definitions.map((def) => {
    const { effectiveBranch, effectiveDept } = resolveEffectiveFilter(def);

    const scopedConsultations = input.consultations.filter(
      (c) =>
        inDateRange(c.date || c.createdAt, input.periodStart, input.periodEnd) &&
        matchesBranch(c.branchId, effectiveBranch) &&
        matchesDepartment(resolveConsultationDept(c), effectiveDept)
    );

    let numeratorCount = 0;
    let denominatorCount = 0;

    switch (def.indicatorKey) {
      case 'patient_identification_compliance': {
        denominatorCount = scopedConsultations.length;
        numeratorCount = scopedConsultations.filter((c) => {
          if (c.identityConfirmed === true) return true;
          const appt = c.appointmentId ? appointmentById.get(c.appointmentId) : undefined;
          return appt?.identityConfirmed === true;
        }).length;
        break;
      }

      case 'clinical_documentation_completeness': {
        denominatorCount = scopedConsultations.length;
        numeratorCount = scopedConsultations.filter((c) => {
          if (c.documentationStatus === 'Completed') return true;
          return Boolean(
            c.chiefComplaints?.trim() &&
              c.diagnosis?.trim() &&
              c.clinicalNotes?.trim() &&
              c.vitals?.bloodPressure?.trim() &&
              Number(c.vitals?.pulse) > 0
          );
        }).length;
        break;
      }

      case 'prescription_review_compliance': {
        const prescribed = scopedConsultations.filter(
          (c) => Array.isArray(c.prescriptions) && c.prescriptions.length > 0
        );
        if (prescribed.length > 0) {
          denominatorCount = prescribed.length;
          numeratorCount = prescribed.filter(
            (c) =>
              c.rxReviewStatus === 'Approved' || c.prescriptionStatus === 'Approved'
          ).length;
        } else {
          const scopedRx = input.prescriptions.filter((rx) => {
            const dept =
              (rx.doctorId && doctorDeptById.get(rx.doctorId)) ||
              (rx.doctorName && doctorDeptByName.get(rx.doctorName.toLowerCase())) ||
              'General Medicine';
            return (
              inDateRange(rx.date, input.periodStart, input.periodEnd) &&
              matchesDepartment(dept, effectiveDept) &&
              (effectiveBranch === 'all' || true)
            );
          });
          denominatorCount = scopedRx.length;
          numeratorCount = scopedRx.filter(
            (rx) => rx.prescriptionStatus === 'Approved'
          ).length;
        }
        break;
      }

      case 'allergy_documentation_completeness': {
        denominatorCount = scopedConsultations.length;
        numeratorCount = scopedConsultations.filter((c) => {
          if (c.allergyCheckSnapshot || c.allergyWarningAcknowledgement) return true;
          if (allergyByPatient.has(c.patientId)) return true;
          const pat = patientById.get(c.patientId);
          return Boolean(pat && Array.isArray(pat.allergies) && pat.allergies.length > 0);
        }).length;
        break;
      }

      case 'follow_up_completion_rates': {
        const scopedFollowUps = input.followUps.filter((f) => {
          if (f.status === 'Cancelled') return false;
          const linkedAppt = f.appointmentId ? appointmentById.get(f.appointmentId) : undefined;
          const branch = linkedAppt?.branchId || 'branch-main';
          return (
            inDateRange(f.recommendedDate || f.createdAt, input.periodStart, input.periodEnd) &&
            matchesBranch(branch, effectiveBranch) &&
            matchesDepartment(f.department, effectiveDept)
          );
        });
        denominatorCount = scopedFollowUps.length;
        numeratorCount = scopedFollowUps.filter((f) => f.status === 'Completed').length;
        break;
      }

      case 'investigation_result_review_completion': {
        const scopedLabs = input.diagnosticResults.filter((r) => {
          const dept =
            (r.doctorId && doctorDeptById.get(r.doctorId)) ||
            (r.doctorName && doctorDeptByName.get(r.doctorName.toLowerCase())) ||
            'Diagnostics / Laboratory';
          return (
            inDateRange(r.createdAt, input.periodStart, input.periodEnd) &&
            (matchesBranch(r.orderingBranchId, effectiveBranch) ||
              matchesBranch(r.performingBranchId, effectiveBranch)) &&
            (effectiveDept === 'all' ||
              matchesDepartment(dept, effectiveDept) ||
              effectiveDept.toLowerCase().includes('lab'))
          );
        });
        const scopedImaging = input.imagingReports.filter((im) => {
          const dept =
            (im.doctorId && doctorDeptById.get(im.doctorId)) ||
            (im.doctorName && doctorDeptByName.get(im.doctorName.toLowerCase())) ||
            'Radiology & Imaging';
          return (
            inDateRange(im.authoredAt || im.createdAt, input.periodStart, input.periodEnd) &&
            (matchesBranch(im.orderingBranchId, effectiveBranch) ||
              matchesBranch(im.performingBranchId, effectiveBranch)) &&
            (effectiveDept === 'all' ||
              matchesDepartment(dept, effectiveDept) ||
              effectiveDept.toLowerCase().includes('rad'))
          );
        });
        denominatorCount = scopedLabs.length + scopedImaging.length;
        numeratorCount =
          scopedLabs.filter((r) => r.verificationStatus === 'Verified').length +
          scopedImaging.filter((im) => im.verificationStatus === 'Verified').length;
        break;
      }

      case 'patient_handover_acknowledgement_rates': {
        const scopedHandovers = input.clinicalHandovers.filter(
          (h) =>
            h.status !== 'Draft' &&
            h.status !== 'Cancelled' &&
            inDateRange(h.handoverDate || h.createdAt, input.periodStart, input.periodEnd) &&
            (matchesBranch(h.sourceBranchId, effectiveBranch) ||
              matchesBranch(h.destinationBranchId, effectiveBranch)) &&
            (effectiveDept === 'all' ||
              matchesDepartment(h.sourceDepartment, effectiveDept) ||
              matchesDepartment(h.destinationDepartment, effectiveDept))
        );
        denominatorCount = scopedHandovers.length;
        numeratorCount = scopedHandovers.filter(
          (h) =>
            Boolean(h.acknowledgedAt) ||
            ['Acknowledged', 'In Progress', 'Completed'].includes(h.status)
        ).length;
        break;
      }

      case 'infection_prevention_checklist_compliance': {
        const scopedTasks = input.cleaningTasks.filter(
          (t) =>
            inDateRange(t.dueDate || t.createdAt, input.periodStart, input.periodEnd) &&
            matchesBranch(t.branchId, effectiveBranch) &&
            matchesDepartment(t.department, effectiveDept)
        );
        const scopedIpcAudits = input.infectionControlAudits.filter(
          (a) =>
            a.status !== 'Cancelled' &&
            inDateRange(a.scheduledDate || a.createdAt, input.periodStart, input.periodEnd) &&
            matchesBranch(a.branchId, effectiveBranch) &&
            matchesDepartment(a.department, effectiveDept)
        );
        const scoredAuditItems = scopedIpcAudits.flatMap((a) =>
          (a.checklistItems || []).filter((i) => i.result !== 'Pending' && i.result !== 'N/A')
        );
        denominatorCount = scopedTasks.length + scoredAuditItems.length;
        numeratorCount =
          scopedTasks.filter((t) => t.status === 'Completed' || t.verified).length +
          scoredAuditItems.filter((i) => i.result === 'Pass').length;
        break;
      }

      case 'patient_feedback_resolution_rates': {
        const scopedComplaints = input.patientComplaints.filter((c) => {
          const deptMatch =
            effectiveDept === 'all' ||
            (c.relatedServiceType || '').toLowerCase() === effectiveDept.toLowerCase();
          return (
            inDateRange(c.submissionDate || c.createdAt, input.periodStart, input.periodEnd) &&
            matchesBranch(c.branchId, effectiveBranch) &&
            deptMatch
          );
        });
        denominatorCount = scopedComplaints.length;
        numeratorCount = scopedComplaints.filter(
          (c) => c.status === 'Resolved' || c.status === 'Closed'
        ).length;
        break;
      }

      case 'patient_safety_action_closure_rates': {
        const scopedSafetyCapas = input.patientSafetyCapas.filter(
          (c) =>
            inDateRange(c.createdAt, input.periodStart, input.periodEnd) &&
            matchesBranch(c.branchId, effectiveBranch) &&
            matchesDepartment(c.department, effectiveDept)
        );
        const scopedQualityCapas = input.qualityCapas.filter(
          (c) =>
            inDateRange(c.createdAt, input.periodStart, input.periodEnd) &&
            matchesBranch(c.branchId, effectiveBranch) &&
            matchesDepartment(c.department, effectiveDept)
        );
        denominatorCount = scopedSafetyCapas.length + scopedQualityCapas.length;
        numeratorCount =
          scopedSafetyCapas.filter((c) => c.status === 'Verified' || c.status === 'Closed')
            .length +
          scopedQualityCapas.filter((c) => c.status === 'Verified').length;
        break;
      }

      case 'custom_clinical_indicator':
      default: {
        // Derives live from completed quality audit checklists in the same branch/department/period if available
        const scopedAudits = (input.qualityAudits || []).filter(
          (a) =>
            a.status !== 'Planned' &&
            inDateRange(a.scheduledDate || a.createdAt, input.periodStart, input.periodEnd) &&
            matchesBranch(a.branchId, effectiveBranch) &&
            matchesDepartment(a.department, effectiveDept)
        );
        const scoredItems = scopedAudits.flatMap((a) =>
          (a.checklistItems || []).filter(
            (item) => item.response !== 'Pending' && item.response !== 'N/A'
          )
        );
        denominatorCount = scoredItems.length;
        numeratorCount = scoredItems.filter((i) => i.response === 'Compliant').length;
        break;
      }
    }

    const zeroDenominator = denominatorCount === 0;
    let actualValue: number | null = null;
    if (!zeroDenominator) {
      if (def.unit === '%') {
        actualValue = Math.round(((numeratorCount / denominatorCount) * 100) * 10) / 10;
      } else {
        actualValue = numeratorCount;
      }
    }

    let targetMet: boolean | null = null;
    let varianceFromTarget: number | null = null;
    if (actualValue !== null) {
      targetMet =
        def.targetDirection === 'higher_is_better'
          ? actualValue >= def.targetValue
          : actualValue <= def.targetValue;
      varianceFromTarget = Math.round((actualValue - def.targetValue) * 10) / 10;
    }

    return {
      indicatorId: def.id,
      indicatorCode: def.indicatorCode,
      indicatorKey: def.indicatorKey,
      name: def.name,
      description: def.description,
      category: def.category,
      measurementDefinition: def.measurementDefinition,
      numeratorDefinition: def.numeratorDefinition,
      denominatorDefinition: def.denominatorDefinition,
      numeratorCount,
      denominatorCount,
      zeroDenominator,
      actualValue,
      unit: def.unit,
      targetValue: def.targetValue,
      targetDirection: def.targetDirection,
      targetMet,
      varianceFromTarget,
      clinicDefinedTarget: true,
      targetRationale: def.targetRationale,
      reportingPeriodStart: input.periodStart,
      reportingPeriodEnd: input.periodEnd,
      branchId: effectiveBranch,
      department: effectiveDept,
      dataSource: def.dataSource,
      lastCalculatedAt: nowIso,
      active: def.active,
    };
  });
}

// ---------------------------------------------------------------------------
// Quality Audit Workflow Engine
// ---------------------------------------------------------------------------

export function computeChecklistCompliancePct(
  items: ClinicalQualityAuditChecklistItem[]
): number | null {
  const scored = items.filter(
    (item) => item.response !== 'Pending' && item.response !== 'N/A'
  );
  if (scored.length === 0) return null;
  let points = 0;
  for (const item of scored) {
    if (item.response === 'Compliant') points += 1;
    else if (item.response === 'Partial') points += 0.5;
  }
  return Math.round(((points / scored.length) * 100) * 10) / 10;
}

function makeTrailEntry(params: {
  action: string;
  actor: ClinicalQualityActorContext | { uid: string; name: string; role: StaffRole | 'System' };
  details: string;
  previousStatus?: string;
  newStatus?: string;
  timestamp: string;
}): ClinicalQualityAuditTrailEntry {
  return {
    id: `cqat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: params.timestamp,
    action: params.action,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: (params.actor.role === 'Patient' ? 'System' : params.actor.role) as
      | StaffRole
      | 'System',
    details: params.details,
    previousStatus: params.previousStatus,
    newStatus: params.newStatus,
  };
}

export function createQualityAuditPlan(params: {
  actor: ClinicalQualityActorContext;
  title: string;
  auditType: ClinicalQualityAuditType;
  branchId: string;
  department: string;
  scheduledDate: string;
  periodStart: string;
  periodEnd: string;
  scopeSummary: string;
  auditorUid?: string;
  auditorName?: string;
  auditorRole?: StaffRole;
  reviewerUid?: string;
  reviewerName?: string;
  reviewerRole?: StaffRole;
  checklistItems?: Array<{
    section: string;
    criterion: string;
    guidance?: string;
    required?: boolean;
  }>;
  evidenceStorageKeys?: string[];
  existingCount?: number;
  nowIso?: string;
}): ClinicalQualityAuditRecord {
  if (!canActorCreateAudit(params.actor, params.auditType)) {
    throw new Error(`Role ${params.actor.role} is not authorized to create '${params.auditType}'.`);
  }
  if (!params.title.trim() || !params.scopeSummary.trim()) {
    throw new Error('Audit title and scope summary are required.');
  }
  if (params.actor.role !== 'Admin' && !canStaffAccessBranch(params.actor as never, params.branchId)) {
    throw new Error('You cannot plan an audit for a branch outside your assigned scope.');
  }
  if (params.periodStart && params.periodEnd && params.periodEnd < params.periodStart) {
    throw new Error('Audit period end date cannot precede start date.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const seq = String((params.existingCount || 0) + 1).padStart(4, '0');
  const year = (params.scheduledDate || nowIso).slice(0, 4) || '2026';

  const templateItems =
    params.checklistItems && params.checklistItems.length > 0
      ? params.checklistItems
      : DEFAULT_CHECKLIST_TEMPLATES_BY_TYPE[params.auditType];

  const checklist: ClinicalQualityAuditChecklistItem[] = templateItems.map((t, idx) => ({
    id: `chk_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
    section: t.section.trim() || 'General',
    criterion: t.criterion.trim(),
    guidance: t.guidance?.trim(),
    required: t.required ?? true,
    response: 'Pending',
  }));

  const safeKeys = sanitizeEvidenceStorageKeys(params.evidenceStorageKeys || []);
  const auditorUid = params.auditorUid || params.actor.uid;
  const auditorName = params.auditorName || params.actor.name;
  const auditorRole = (params.auditorRole || params.actor.role) as StaffRole;

  if (params.reviewerUid && params.reviewerUid === auditorUid) {
    throw new Error('Assigned reviewer must be different from the assigned auditor for separation of duties.');
  }

  const initialStatus: ClinicalQualityAuditStatus =
    checklist.length > 0 ? 'Checklist Ready' : 'Planned';

  const isClinicalRestricted =
    params.auditType === 'Clinical documentation audits' ||
    params.auditType === 'Patient safety audits' ||
    params.auditType === 'Laboratory workflow audits';

  return {
    id: `cqa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    auditCode: `CQA-${year}-${seq}`,
    title: params.title.trim(),
    auditType: params.auditType,
    branchId: params.branchId,
    department: params.department.trim() || 'General',
    scheduledDate: params.scheduledDate || nowIso.slice(0, 10),
    periodStart: params.periodStart || nowIso.slice(0, 10),
    periodEnd: params.periodEnd || nowIso.slice(0, 10),
    scopeSummary: params.scopeSummary.trim(),
    status: initialStatus,
    checklistItems: checklist,
    checklistCompliancePct: null,
    evidenceStorageKeys: safeKeys,
    findings: [],
    auditorUid,
    auditorName,
    auditorRole,
    reviewerUid: params.reviewerUid,
    reviewerName: params.reviewerName,
    reviewerRole: params.reviewerRole,
    immutableClosed: false,
    linkedCapaIds: [],
    linkedImprovementPlanIds: [],
    confidentialClinicalRestricted: isClinicalRestricted,
    noAutoJudgmentNotice: true,
    zeroPatientPiiNotice: true,
    auditHistory: [
      makeTrailEntry({
        action: 'Created',
        actor: params.actor,
        details: `Planned ${params.auditType} (${checklist.length} checklist items) assigned to ${auditorName}.`,
        newStatus: initialStatus,
        timestamp: nowIso,
      }),
    ],
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
    updatedAt: nowIso,
  };
}

export function updateAuditChecklistAndFindings(params: {
  actor: ClinicalQualityActorContext;
  audit: ClinicalQualityAuditRecord;
  checklistItems?: ClinicalQualityAuditChecklistItem[];
  findings?: Array<{
    id?: string;
    findingCode?: string;
    severity: AuditFindingSeverity;
    summary: string;
    affectedProcess: string;
    requiresCorrectiveAction: boolean;
    linkedCapaId?: string;
    linkedImprovementPlanId?: string;
  }>;
  evidenceStorageKeys?: string[];
  existingSafetyCapas?: PatientSafetyCapaRecord[];
  existingQualityCapas?: QualityCapaRecord[];
  notes?: string;
  nowIso?: string;
}): ClinicalQualityAuditRecord {
  if (params.audit.status === 'Closed' || params.audit.immutableClosed) {
    throw new Error('Closed quality audits are immutable and cannot be modified.');
  }
  if (!canActorEditAuditRecord(params.actor, params.audit)) {
    throw new Error('You do not have permission to edit this quality audit.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nextChecklist = params.checklistItems ?? params.audit.checklistItems;
  const nextCompliance = computeChecklistCompliancePct(nextChecklist);
  const safeKeys = params.evidenceStorageKeys
    ? sanitizeEvidenceStorageKeys(params.evidenceStorageKeys)
    : params.audit.evidenceStorageKeys;

  const safetyCapaMap = new Map((params.existingSafetyCapas || []).map((c) => [c.id, c]));
  const qualityCapaMap = new Map((params.existingQualityCapas || []).map((c) => [c.id, c]));

  let nextFindings: ClinicalQualityAuditFinding[] = params.audit.findings;
  if (params.findings) {
    nextFindings = params.findings.map((f, idx) => {
      let linkedCapaCode: string | undefined;
      let linkedCapaSource: 'patientSafetyCapas' | 'qualityCapaPlans' | undefined;
      if (f.linkedCapaId) {
        if (safetyCapaMap.has(f.linkedCapaId)) {
          const cap = safetyCapaMap.get(f.linkedCapaId)!;
          linkedCapaCode = cap.capaReference;
          linkedCapaSource = 'patientSafetyCapas';
        } else if (qualityCapaMap.has(f.linkedCapaId)) {
          const qcap = qualityCapaMap.get(f.linkedCapaId)!;
          linkedCapaCode = qcap.capaCode;
          linkedCapaSource = 'qualityCapaPlans';
        } else if (
          (params.existingSafetyCapas && params.existingSafetyCapas.length > 0) ||
          (params.existingQualityCapas && params.existingQualityCapas.length > 0)
        ) {
          throw new Error(`Referenced CAPA ID '${f.linkedCapaId}' does not exist.`);
        }
      }
      return {
        id: f.id || `fnd_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
        findingCode: f.findingCode || `FND-${String(idx + 1).padStart(2, '0')}`,
        severity: f.severity,
        summary: scrubTextForZeroPiiExport(f.summary),
        affectedProcess: f.affectedProcess.trim() || params.audit.department,
        requiresCorrectiveAction: f.requiresCorrectiveAction,
        linkedCapaId: f.linkedCapaId,
        linkedCapaCode,
        linkedCapaSource,
        linkedImprovementPlanId: f.linkedImprovementPlanId,
      };
    });
  }

  const linkedCapaIds = Array.from(
    new Set(nextFindings.map((f) => f.linkedCapaId).filter((id): id is string => Boolean(id)))
  );
  const nextStatus: ClinicalQualityAuditStatus =
    params.audit.status === 'Planned' || params.audit.status === 'Checklist Ready'
      ? 'In Progress'
      : params.audit.status;

  return {
    ...params.audit,
    status: nextStatus,
    checklistItems: nextChecklist,
    checklistCompliancePct: nextCompliance,
    evidenceStorageKeys: safeKeys,
    findings: nextFindings,
    linkedCapaIds,
    auditHistory: [
      ...params.audit.auditHistory,
      makeTrailEntry({
        action: 'UpdatedExecution',
        actor: params.actor,
        details:
          params.notes?.trim() ||
          `Updated checklist/findings (${nextFindings.length} findings, ${safeKeys.length} evidence refs).`,
        previousStatus: params.audit.status,
        newStatus: nextStatus,
        timestamp: nowIso,
      }),
    ],
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
    updatedAt: nowIso,
  };
}

export function submitAuditForReview(params: {
  actor: ClinicalQualityActorContext;
  audit: ClinicalQualityAuditRecord;
  reviewerUid?: string;
  reviewerName?: string;
  reviewerRole?: StaffRole;
  notes?: string;
  nowIso?: string;
}): ClinicalQualityAuditRecord {
  if (params.audit.status === 'Closed' || params.audit.immutableClosed) {
    throw new Error('Closed quality audits cannot be resubmitted.');
  }
  if (!canActorEditAuditRecord(params.actor, params.audit)) {
    throw new Error('You do not have permission to submit this quality audit.');
  }
  if (params.audit.checklistItems.length === 0) {
    throw new Error('Audit must include at least one checklist item before submission.');
  }
  const hasPendingRequired = params.audit.checklistItems.some(
    (item) => item.required && item.response === 'Pending'
  );
  if (hasPendingRequired) {
    throw new Error('All required audit checklist criteria must be evaluated prior to submission.');
  }

  const reviewerUid = params.reviewerUid || params.audit.reviewerUid;
  if (reviewerUid && reviewerUid === params.audit.auditorUid) {
    throw new Error('Reviewer must be different from the auditor.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...params.audit,
    status: 'Submitted for Review',
    reviewerUid,
    reviewerName: params.reviewerName || params.audit.reviewerName,
    reviewerRole: params.reviewerRole || params.audit.reviewerRole,
    auditHistory: [
      ...params.audit.auditHistory,
      makeTrailEntry({
        action: 'SubmittedForReview',
        actor: params.actor,
        details:
          params.notes?.trim() ||
          `Submitted quality audit for independent clinical/governance review.`,
        previousStatus: params.audit.status,
        newStatus: 'Submitted for Review',
        timestamp: nowIso,
      }),
    ],
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
    updatedAt: nowIso,
  };
}

export function reviewQualityAudit(params: {
  actor: ClinicalQualityActorContext;
  audit: ClinicalQualityAuditRecord;
  decision: 'Reviewed' | 'Returned for Revision';
  reviewerComments: string;
  nowIso?: string;
}): ClinicalQualityAuditRecord {
  if (params.audit.status === 'Closed' || params.audit.immutableClosed) {
    throw new Error('Closed quality audits cannot be reviewed or altered.');
  }
  if (params.audit.status !== 'Submitted for Review') {
    throw new Error('Audit must be in Submitted for Review status before recording review.');
  }
  if (!canActorReviewAudit(params.actor, params.audit)) {
    throw new Error(
      'Independent Admin or Doctor (different from the auditor) is required to review this audit.'
    );
  }
  if (!params.reviewerComments.trim()) {
    throw new Error('Reviewer comments are required.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...params.audit,
    status: params.decision,
    reviewerUid: params.actor.uid,
    reviewerName: params.actor.name,
    reviewerRole: params.actor.role as StaffRole,
    reviewerComments: params.reviewerComments.trim(),
    reviewedAt: nowIso,
    auditHistory: [
      ...params.audit.auditHistory,
      makeTrailEntry({
        action: params.decision === 'Reviewed' ? 'Reviewed' : 'ReturnedForRevision',
        actor: params.actor,
        details: params.reviewerComments.trim(),
        previousStatus: params.audit.status,
        newStatus: params.decision,
        timestamp: nowIso,
      }),
    ],
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
    updatedAt: nowIso,
  };
}

export function approveQualityAudit(params: {
  actor: ClinicalQualityActorContext;
  audit: ClinicalQualityAuditRecord;
  approvalNotes: string;
  nowIso?: string;
}): ClinicalQualityAuditRecord {
  if (params.audit.status === 'Closed' || params.audit.immutableClosed) {
    throw new Error('Closed quality audits cannot be approved again.');
  }
  if (params.audit.status !== 'Reviewed') {
    throw new Error('Quality audit must complete independent review prior to approval.');
  }
  if (!canActorApproveOrCloseAudit(params.actor, params.audit)) {
    throw new Error(
      'Independent Admin or Doctor (different from the auditor) is required to approve this audit.'
    );
  }
  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...params.audit,
    status: 'Approved',
    approverUid: params.actor.uid,
    approverName: params.actor.name,
    approverRole: params.actor.role as StaffRole,
    approvalNotes: params.approvalNotes.trim() || 'Approved for quality governance closure.',
    approvedAt: nowIso,
    auditHistory: [
      ...params.audit.auditHistory,
      makeTrailEntry({
        action: 'Approved',
        actor: params.actor,
        details: params.approvalNotes.trim() || 'Quality audit approved.',
        previousStatus: params.audit.status,
        newStatus: 'Approved',
        timestamp: nowIso,
      }),
    ],
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
    updatedAt: nowIso,
  };
}

export function closeQualityAudit(params: {
  actor: ClinicalQualityActorContext;
  audit: ClinicalQualityAuditRecord;
  closureNotes: string;
  nowIso?: string;
}): ClinicalQualityAuditRecord {
  if (params.audit.status === 'Closed' || params.audit.immutableClosed) {
    throw new Error('Quality audit is already Closed and immutable.');
  }
  if (params.audit.status !== 'Approved') {
    throw new Error('Quality audit must be Approved before final closure.');
  }
  if (!canActorApproveOrCloseAudit(params.actor, params.audit)) {
    throw new Error('Only an authorized independent Admin or Doctor can close this audit.');
  }
  const unresolvedRequiredFindings = params.audit.findings.filter(
    (f) => f.requiresCorrectiveAction && !f.linkedCapaId && !f.linkedImprovementPlanId
  );
  if (unresolvedRequiredFindings.length > 0) {
    throw new Error(
      `Cannot close audit while ${unresolvedRequiredFindings.length} finding(s) requiring corrective action have no linked CAPA or PDSA improvement plan.`
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...params.audit,
    status: 'Closed',
    closureNotes: params.closureNotes.trim() || 'Audit completed and permanently archived.',
    closedAt: nowIso,
    closedByUid: params.actor.uid,
    closedByName: params.actor.name,
    immutableClosed: true,
    auditHistory: [
      ...params.audit.auditHistory,
      makeTrailEntry({
        action: 'Closed',
        actor: params.actor,
        details:
          params.closureNotes.trim() ||
          'Quality audit closed and locked as an immutable governance record.',
        previousStatus: params.audit.status,
        newStatus: 'Closed',
        timestamp: nowIso,
      }),
    ],
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
    updatedAt: nowIso,
  };
}

export function filterQualityAuditsForActor(
  audits: ClinicalQualityAuditRecord[],
  actor: ClinicalQualityActorContext | null | undefined
): ClinicalQualityAuditRecord[] {
  if (!canActorViewQualityAudits(actor)) return [];
  return audits.filter((audit) => {
    if (actor!.role !== 'Admin' && !canStaffAccessBranch(actor as never, audit.branchId)) {
      return false;
    }
    if (actor!.role === 'Pharmacist') {
      return (
        audit.auditType === 'Pharmacy process audits' ||
        audit.auditorUid === actor!.uid
      );
    }
    if (actor!.role === 'Receptionist') {
      return (
        audit.auditType === 'Operational quality audits' ||
        audit.auditorUid === actor!.uid
      );
    }
    return true;
  });
}

// ---------------------------------------------------------------------------
// Continuous Improvement Plans & PDSA Cycle Engine
// ---------------------------------------------------------------------------

export function isImprovementPlanOverdue(
  plan: ClinicalQualityImprovementPlan,
  todayIso: string
): boolean {
  if (plan.status === 'Closed' || plan.status === 'On Hold') return false;
  const todayYmd = todayIso.slice(0, 10);
  return Boolean(plan.dueDate && plan.dueDate < todayYmd);
}

export function isImprovementPlanDueSoon(
  plan: ClinicalQualityImprovementPlan,
  todayIso: string,
  windowDays = 7
): boolean {
  if (plan.status === 'Closed' || plan.status === 'On Hold') return false;
  if (isImprovementPlanOverdue(plan, todayIso)) return false;
  const todayMs = Date.parse(todayIso.slice(0, 10));
  const dueMs = Date.parse(plan.dueDate);
  if (!Number.isFinite(todayMs) || !Number.isFinite(dueMs)) return false;
  const diffDays = (dueMs - todayMs) / (1000 * 60 * 60 * 24);
  return diffDays >= 0 && diffDays <= windowDays;
}

export function createImprovementPlan(params: {
  actor: ClinicalQualityActorContext;
  title: string;
  sourceType: 'Quality Audit Finding' | 'Quality Indicator' | 'Combined';
  linkedAuditId?: string;
  linkedAuditCode?: string;
  linkedFindingId?: string;
  linkedIndicatorId?: string;
  linkedIndicatorCode?: string;
  linkedIndicatorName?: string;
  branchId: string;
  department: string;
  identifiedOpportunity: string;
  objective: string;
  plannedAction: string;
  responsibleUid: string;
  responsibleName: string;
  responsibleRole: StaffRole;
  dueDate: string;
  successMeasurement: string;
  planStageNotes?: string;
  existingCount?: number;
  nowIso?: string;
}): ClinicalQualityImprovementPlan {
  if (!canActorCreateImprovementPlan(params.actor)) {
    throw new Error(`Role ${params.actor.role} cannot create improvement plans.`);
  }
  if (!params.title.trim() || !params.identifiedOpportunity.trim() || !params.objective.trim()) {
    throw new Error('Title, identified opportunity, and objective are required.');
  }
  if (!params.plannedAction.trim() || !params.successMeasurement.trim() || !params.dueDate) {
    throw new Error('Planned action, due date, and success measurement are required.');
  }
  if (!params.linkedAuditId && !params.linkedIndicatorId) {
    throw new Error('Improvement plan must link to a Quality Audit finding or a Quality Indicator.');
  }
  if (params.actor.role !== 'Admin' && !canStaffAccessBranch(params.actor as never, params.branchId)) {
    throw new Error('Cannot create an improvement plan outside your branch scope.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const seq = String((params.existingCount || 0) + 1).padStart(4, '0');
  const year = nowIso.slice(0, 4) || '2026';
  const planNotes =
    params.planStageNotes?.trim() ||
    `${params.objective.trim()} — Action: ${params.plannedAction.trim()}`;

  return {
    id: `cip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    planCode: `CIP-${year}-${seq}`,
    title: params.title.trim(),
    sourceType: params.sourceType,
    linkedAuditId: params.linkedAuditId,
    linkedAuditCode: params.linkedAuditCode,
    linkedFindingId: params.linkedFindingId,
    linkedIndicatorId: params.linkedIndicatorId,
    linkedIndicatorCode: params.linkedIndicatorCode,
    linkedIndicatorName: params.linkedIndicatorName,
    branchId: params.branchId,
    department: params.department.trim() || 'General',
    identifiedOpportunity: scrubTextForZeroPiiExport(params.identifiedOpportunity),
    objective: scrubTextForZeroPiiExport(params.objective),
    plannedAction: scrubTextForZeroPiiExport(params.plannedAction),
    responsibleUid: params.responsibleUid,
    responsibleName: params.responsibleName,
    responsibleRole: params.responsibleRole,
    dueDate: params.dueDate,
    successMeasurement: params.successMeasurement.trim(),
    pdsaStage: 'Plan',
    pdsaNotes: {
      plan: planNotes,
      do: '',
      study: '',
      act: '',
    },
    pdsaStageHistory: [
      {
        id: `pdsa_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        fromStage: 'None',
        toStage: 'Plan',
        transitionedAt: nowIso,
        assessedByUid: params.actor.uid,
        assessedByName: params.actor.name,
        assessedByRole: params.actor.role as StaffRole,
        stageNotes: planNotes,
        humanAssessedOnly: true,
      },
    ],
    status: 'Active',
    progressUpdates: [],
    verificationEvidenceRefs: [],
    versionNumber: 1,
    versionHistory: [],
    noAutoEffectivenessNotice: true,
    zeroPatientPiiNotice: true,
    auditHistory: [
      makeTrailEntry({
        action: 'Created',
        actor: params.actor,
        details: `Created PDSA Improvement Plan v1 assigned to ${params.responsibleName} (Due ${params.dueDate}).`,
        newStatus: 'Active',
        timestamp: nowIso,
      }),
    ],
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
    updatedAt: nowIso,
  };
}

export function advancePdsaStage(params: {
  actor: ClinicalQualityActorContext;
  plan: ClinicalQualityImprovementPlan;
  nextStage: PdsaStage;
  stageNotes: string;
  nowIso?: string;
}): ClinicalQualityImprovementPlan {
  if (!canActorUpdateImprovementPlan(params.actor, params.plan)) {
    throw new Error('You do not have permission to advance this PDSA improvement plan.');
  }
  if (!params.stageNotes.trim()) {
    throw new Error('Human assessment notes are required when updating PDSA stage.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const stageKey = params.nextStage.toLowerCase() as 'plan' | 'do' | 'study' | 'act';
  const nextStatus: ImprovementPlanStatus =
    params.nextStage === 'Act' ? 'Verification Pending' : 'Active';

  return {
    ...params.plan,
    pdsaStage: params.nextStage,
    status: nextStatus,
    pdsaNotes: {
      ...params.plan.pdsaNotes,
      [stageKey]: params.stageNotes.trim(),
    },
    pdsaStageHistory: [
      ...params.plan.pdsaStageHistory,
      {
        id: `pdsa_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        fromStage: params.plan.pdsaStage,
        toStage: params.nextStage,
        transitionedAt: nowIso,
        assessedByUid: params.actor.uid,
        assessedByName: params.actor.name,
        assessedByRole: params.actor.role as StaffRole,
        stageNotes: params.stageNotes.trim(),
        humanAssessedOnly: true,
      },
    ],
    auditHistory: [
      ...params.plan.auditHistory,
      makeTrailEntry({
        action: 'PdsaStageAdvanced',
        actor: params.actor,
        details: `Human-assessed PDSA transition ${params.plan.pdsaStage} -> ${params.nextStage}: ${params.stageNotes.trim()}`,
        previousStatus: params.plan.status,
        newStatus: nextStatus,
        timestamp: nowIso,
      }),
    ],
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
    updatedAt: nowIso,
  };
}

export function addImprovementProgressUpdate(params: {
  actor: ClinicalQualityActorContext;
  plan: ClinicalQualityImprovementPlan;
  progressPct: number;
  summary: string;
  evidenceStorageKeys?: string[];
  nowIso?: string;
}): ClinicalQualityImprovementPlan {
  if (!canActorUpdateImprovementPlan(params.actor, params.plan)) {
    throw new Error('You do not have permission to log progress on this improvement plan.');
  }
  if (!params.summary.trim()) {
    throw new Error('Progress summary is required.');
  }
  const clampedPct = Math.max(0, Math.min(100, Math.round(params.progressPct)));
  const safeKeys = sanitizeEvidenceStorageKeys(params.evidenceStorageKeys || []);
  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...params.plan,
    progressUpdates: [
      ...params.plan.progressUpdates,
      {
        id: `prog_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        recordedAt: nowIso,
        recordedByUid: params.actor.uid,
        recordedByName: params.actor.name,
        recordedByRole: params.actor.role as StaffRole,
        pdsaStage: params.plan.pdsaStage,
        progressPct: clampedPct,
        summary: scrubTextForZeroPiiExport(params.summary),
        evidenceStorageKeys: safeKeys,
      },
    ],
    verificationEvidenceRefs: Array.from(
      new Set([...params.plan.verificationEvidenceRefs, ...safeKeys])
    ),
    auditHistory: [
      ...params.plan.auditHistory,
      makeTrailEntry({
        action: 'ProgressLogged',
        actor: params.actor,
        details: `Logged ${clampedPct}% progress in ${params.plan.pdsaStage} stage.`,
        timestamp: nowIso,
      }),
    ],
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
    updatedAt: nowIso,
  };
}

export function amendImprovementPlanVersion(params: {
  actor: ClinicalQualityActorContext;
  plan: ClinicalQualityImprovementPlan;
  amendmentReason: string;
  title?: string;
  identifiedOpportunity?: string;
  objective?: string;
  plannedAction?: string;
  dueDate?: string;
  successMeasurement?: string;
  responsibleUid?: string;
  responsibleName?: string;
  responsibleRole?: StaffRole;
  nowIso?: string;
}): ClinicalQualityImprovementPlan {
  if (params.plan.status === 'Closed') {
    throw new Error('Closed improvement plans cannot be amended.');
  }
  if (!canActorCreateImprovementPlan(params.actor)) {
    throw new Error('Only Admin, Doctor, or Pharmacist roles can issue a new plan revision.');
  }
  if (!params.amendmentReason.trim()) {
    throw new Error('Amendment reason is required to record plan version history.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const prevSnapshot = {
    versionNumber: params.plan.versionNumber,
    amendedAt: nowIso,
    amendedByUid: params.actor.uid,
    amendedByName: params.actor.name,
    amendedByRole: params.actor.role as StaffRole,
    amendmentReason: params.amendmentReason.trim(),
    snapshot: {
      title: params.plan.title,
      identifiedOpportunity: params.plan.identifiedOpportunity,
      objective: params.plan.objective,
      plannedAction: params.plan.plannedAction,
      dueDate: params.plan.dueDate,
      successMeasurement: params.plan.successMeasurement,
      responsibleUid: params.plan.responsibleUid,
      responsibleName: params.plan.responsibleName,
      pdsaStage: params.plan.pdsaStage,
      status: params.plan.status,
    },
  };

  const nextVersion = params.plan.versionNumber + 1;
  return {
    ...params.plan,
    title: params.title?.trim() || params.plan.title,
    identifiedOpportunity: params.identifiedOpportunity
      ? scrubTextForZeroPiiExport(params.identifiedOpportunity)
      : params.plan.identifiedOpportunity,
    objective: params.objective
      ? scrubTextForZeroPiiExport(params.objective)
      : params.plan.objective,
    plannedAction: params.plannedAction
      ? scrubTextForZeroPiiExport(params.plannedAction)
      : params.plan.plannedAction,
    dueDate: params.dueDate || params.plan.dueDate,
    successMeasurement:
      params.successMeasurement?.trim() || params.plan.successMeasurement,
    responsibleUid: params.responsibleUid || params.plan.responsibleUid,
    responsibleName: params.responsibleName || params.plan.responsibleName,
    responsibleRole: params.responsibleRole || params.plan.responsibleRole,
    versionNumber: nextVersion,
    versionHistory: [...params.plan.versionHistory, prevSnapshot],
    auditHistory: [
      ...params.plan.auditHistory,
      makeTrailEntry({
        action: 'VersionAmended',
        actor: params.actor,
        details: `Issued plan v${nextVersion}: ${params.amendmentReason.trim()}`,
        timestamp: nowIso,
      }),
    ],
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
    updatedAt: nowIso,
  };
}

export function verifyAndCloseImprovementPlan(params: {
  actor: ClinicalQualityActorContext;
  plan: ClinicalQualityImprovementPlan;
  closureDecision: ImprovementClosureDecision;
  verificationNotes: string;
  verificationEvidenceRefs?: string[];
  closureNotes?: string;
  nowIso?: string;
}): ClinicalQualityImprovementPlan {
  if (!canActorVerifyOrCloseImprovementPlan(params.actor, params.plan)) {
    throw new Error('Only authorized Admin or Doctor roles can verify and close improvement plans.');
  }
  if (!params.verificationNotes.trim()) {
    throw new Error('Verification notes are required before closing an improvement plan.');
  }
  const safeEvidence = params.verificationEvidenceRefs
    ? sanitizeEvidenceStorageKeys(params.verificationEvidenceRefs)
    : params.plan.verificationEvidenceRefs;
  const mergedEvidence = Array.from(
    new Set([...params.plan.verificationEvidenceRefs, ...safeEvidence])
  );
  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...params.plan,
    status: 'Closed',
    verificationEvidenceRefs: mergedEvidence,
    verificationNotes: params.verificationNotes.trim(),
    verifiedByUid: params.actor.uid,
    verifiedByName: params.actor.name,
    verifiedAt: nowIso,
    closureDecision: params.closureDecision,
    closureNotes: params.closureNotes?.trim() || params.verificationNotes.trim(),
    closedAt: nowIso,
    closedByUid: params.actor.uid,
    closedByName: params.actor.name,
    auditHistory: [
      ...params.plan.auditHistory,
      makeTrailEntry({
        action: 'VerifiedAndClosed',
        actor: params.actor,
        details: `Verified and closed (${params.closureDecision}): ${params.verificationNotes.trim()}`,
        previousStatus: params.plan.status,
        newStatus: 'Closed',
        timestamp: nowIso,
      }),
    ],
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
    updatedAt: nowIso,
  };
}

export function filterImprovementPlansForActor(
  plans: ClinicalQualityImprovementPlan[],
  actor: ClinicalQualityActorContext | null | undefined
): ClinicalQualityImprovementPlan[] {
  if (!canActorViewImprovementPlans(actor)) return [];
  return plans.filter((plan) => {
    if (actor!.role !== 'Admin' && !canStaffAccessBranch(actor as never, plan.branchId)) {
      return false;
    }
    if (actor!.role === 'Pharmacist') {
      return (
        plan.responsibleUid === actor!.uid ||
        plan.department.toLowerCase().includes('pharm')
      );
    }
    if (actor!.role === 'Receptionist') {
      return (
        plan.responsibleUid === actor!.uid ||
        plan.department.toLowerCase().includes('front') ||
        plan.department.toLowerCase().includes('reception') ||
        plan.department.toLowerCase().includes('operation')
      );
    }
    return true;
  });
}

// ---------------------------------------------------------------------------
// Dashboard Summary & Zero-PII Reporting / CSV Export
// ---------------------------------------------------------------------------

export function buildClinicalQualityDashboardSummary(params: {
  actor: ClinicalQualityActorContext | null | undefined;
  indicatorResults: ClinicalQualityIndicatorComputedResult[];
  definitions: ClinicalQualityIndicatorDefinition[];
  audits: ClinicalQualityAuditRecord[];
  improvementPlans: ClinicalQualityImprovementPlan[];
  branches: ClinicBranch[];
  calculateForBranchInput?: Omit<
    CalculateIndicatorsInput,
    'definitions' | 'branchId'
  >;
  todayIso?: string;
}): ClinicalQualityDashboardSummary {
  if (!canRoleAccessClinicalQualityModule(params.actor)) {
    return {
      authorized: false,
      accountantAggregateOnly: false,
      totalActiveIndicators: 0,
      indicatorsMeetingTarget: 0,
      indicatorsBelowTarget: 0,
      indicatorsZeroDenominator: 0,
      openAuditsCount: 0,
      pendingAuditReviewsCount: 0,
      completedAuditsCount: 0,
      openImprovementPlansCount: 0,
      overdueImprovementPlansCount: 0,
      closedImprovementPlansCount: 0,
      byBranch: [],
      byCategory: [],
      completedAuditSummaries: [],
    };
  }

  const todayIso = params.todayIso || new Date().toISOString().slice(0, 10);
  const isAccountant = params.actor!.role === 'Accountant';
  const activeResults = params.indicatorResults.filter((r) => r.active);
  const accessibleAudits = isAccountant
    ? []
    : filterQualityAuditsForActor(params.audits, params.actor);
  const accessiblePlans = isAccountant
    ? []
    : filterImprovementPlansForActor(params.improvementPlans, params.actor);

  const branchScopedAudits =
    isAccountant
      ? []
      : params.audits.filter(
          (a) =>
            params.actor!.role === 'Admin' ||
            canStaffAccessBranch(params.actor as never, a.branchId)
        );
  const branchScopedPlans =
    isAccountant
      ? []
      : params.improvementPlans.filter(
          (p) =>
            params.actor!.role === 'Admin' ||
            canStaffAccessBranch(params.actor as never, p.branchId)
        );

  const indicatorsMeetingTarget = activeResults.filter((r) => r.targetMet === true).length;
  const indicatorsBelowTarget = activeResults.filter((r) => r.targetMet === false).length;
  const indicatorsZeroDenominator = activeResults.filter((r) => r.zeroDenominator).length;

  const openAuditsCount = accessibleAudits.filter(
    (a) => a.status !== 'Closed' && a.status !== 'Approved'
  ).length;
  const pendingAuditReviewsCount = accessibleAudits.filter(
    (a) => a.status === 'Submitted for Review'
  ).length;
  const completedAudits = accessibleAudits.filter(
    (a) => a.status === 'Closed' || a.status === 'Approved'
  );

  const openImprovementPlansCount = accessiblePlans.filter(
    (p) => p.status !== 'Closed'
  ).length;
  const overdueImprovementPlansCount = accessiblePlans.filter((p) =>
    isImprovementPlanOverdue(p, todayIso)
  ).length;
  const closedImprovementPlansCount = accessiblePlans.filter(
    (p) => p.status === 'Closed'
  ).length;

  const byCategoryMap = new Map<
    ClinicalQualityIndicatorCategory,
    {
      category: ClinicalQualityIndicatorCategory;
      indicatorCount: number;
      meetingTarget: number;
      belowTarget: number;
      zeroDenominator: number;
    }
  >();

  for (const r of activeResults) {
    const entry = byCategoryMap.get(r.category) || {
      category: r.category,
      indicatorCount: 0,
      meetingTarget: 0,
      belowTarget: 0,
      zeroDenominator: 0,
    };
    entry.indicatorCount += 1;
    if (r.zeroDenominator) entry.zeroDenominator += 1;
    else if (r.targetMet === true) entry.meetingTarget += 1;
    else if (r.targetMet === false) entry.belowTarget += 1;
    byCategoryMap.set(r.category, entry);
  }

  const byBranch = params.branches.map((br) => {
    let brMeeting = indicatorsMeetingTarget;
    let brBelow = indicatorsBelowTarget;
    if (params.calculateForBranchInput) {
      const brResults = calculateQualityIndicators({
        ...params.calculateForBranchInput,
        definitions: params.definitions.filter((d) => d.active),
        branchId: br.id,
      });
      brMeeting = brResults.filter((r) => r.targetMet === true).length;
      brBelow = brResults.filter((r) => r.targetMet === false).length;
    }
    const brAudits = branchScopedAudits.filter((a) => a.branchId === br.id);
    const brPlans = branchScopedPlans.filter((p) => p.branchId === br.id);
    return {
      branchId: br.id,
      branchName: br.name,
      indicatorsMeetingTarget: brMeeting,
      indicatorsBelowTarget: brBelow,
      openAudits: isAccountant
        ? 0
        : brAudits.filter((a) => a.status !== 'Closed' && a.status !== 'Approved').length,
      completedAudits: isAccountant
        ? 0
        : brAudits.filter((a) => a.status === 'Closed' || a.status === 'Approved').length,
      openPlans: isAccountant
        ? 0
        : brPlans.filter((p) => p.status !== 'Closed').length,
      overduePlans: isAccountant
        ? 0
        : brPlans.filter((p) => isImprovementPlanOverdue(p, todayIso)).length,
    };
  });

  const completedAuditSummaries = isAccountant
    ? []
    : completedAudits.slice(0, 12).map((a) => ({
        auditId: a.id,
        auditCode: a.auditCode,
        title: scrubTextForZeroPiiExport(a.title),
        auditType: a.auditType,
        branchId: a.branchId,
        department: a.department,
        status: a.status,
        checklistCompliancePct: a.checklistCompliancePct,
        findingsCount: a.findings.length,
        closedAt: a.closedAt,
      }));

  return {
    authorized: true,
    accountantAggregateOnly: isAccountant,
    totalActiveIndicators: activeResults.length,
    indicatorsMeetingTarget,
    indicatorsBelowTarget,
    indicatorsZeroDenominator,
    openAuditsCount: isAccountant ? 0 : openAuditsCount,
    pendingAuditReviewsCount: isAccountant ? 0 : pendingAuditReviewsCount,
    completedAuditsCount: isAccountant ? 0 : completedAudits.length,
    openImprovementPlansCount: isAccountant ? 0 : openImprovementPlansCount,
    overdueImprovementPlansCount: isAccountant ? 0 : overdueImprovementPlansCount,
    closedImprovementPlansCount: isAccountant ? 0 : closedImprovementPlansCount,
    byBranch,
    byCategory: Array.from(byCategoryMap.values()),
    completedAuditSummaries,
  };
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '').replace(/[\r\n]+/g, ' ');
  if (s.includes(',') || s.includes('"') || s.includes("'")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportQualityIndicatorsCsv(params: {
  actor: ClinicalQualityActorContext | null | undefined;
  results: ClinicalQualityIndicatorComputedResult[];
}): string {
  if (!canActorExportQualityReport(params.actor, 'indicators')) {
    throw new Error('Unauthorized to export clinical quality indicator report.');
  }
  const headers = [
    'Indicator Code',
    'Indicator Name',
    'Category',
    'Branch Scope',
    'Department Scope',
    'Period Start',
    'Period End',
    'Numerator',
    'Denominator',
    'Actual Value',
    'Clinic-Defined Target',
    'Target Status',
    'Data Source',
    'Last Calculated At',
  ];
  const rows = params.results.map((r) => [
    r.indicatorCode,
    scrubTextForZeroPiiExport(r.name),
    r.category,
    r.branchId,
    r.department,
    r.reportingPeriodStart,
    r.reportingPeriodEnd,
    r.numeratorCount,
    r.denominatorCount,
    r.zeroDenominator ? 'N/A (0 denominator)' : `${r.actualValue}${r.unit === '%' ? '%' : ''}`,
    `${r.targetValue}${r.unit === '%' ? '%' : ''}`,
    r.zeroDenominator ? 'N/A' : r.targetMet ? 'Met' : 'Below Target',
    scrubTextForZeroPiiExport(r.dataSource),
    r.lastCalculatedAt,
  ]);
  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

export function exportQualityAuditSummariesCsv(params: {
  actor: ClinicalQualityActorContext | null | undefined;
  audits: ClinicalQualityAuditRecord[];
}): string {
  if (!canActorExportQualityReport(params.actor, 'audits')) {
    throw new Error('Unauthorized to export quality audit summaries.');
  }
  const scoped = filterQualityAuditsForActor(params.audits, params.actor);
  const headers = [
    'Audit Code',
    'Audit Title',
    'Audit Type',
    'Branch',
    'Department',
    'Scheduled Date',
    'Status',
    'Checklist Compliance %',
    'Findings Count',
    'CAPA Required Count',
    'Auditor',
    'Reviewer',
    'Approver',
    'Closed At',
  ];
  const rows = scoped.map((a) => [
    a.auditCode,
    scrubTextForZeroPiiExport(a.title),
    a.auditType,
    a.branchId,
    a.department,
    a.scheduledDate,
    a.status,
    a.checklistCompliancePct === null ? 'N/A (0 scored)' : `${a.checklistCompliancePct}%`,
    a.findings.length,
    a.findings.filter((f) => f.requiresCorrectiveAction).length,
    a.auditorName,
    a.reviewerName || '',
    a.approverName || '',
    a.closedAt || '',
  ]);
  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

export function exportImprovementPlansCsv(params: {
  actor: ClinicalQualityActorContext | null | undefined;
  plans: ClinicalQualityImprovementPlan[];
  todayIso?: string;
}): string {
  if (!canActorExportQualityReport(params.actor, 'plans')) {
    throw new Error('Unauthorized to export improvement plan reports.');
  }
  const todayIso = params.todayIso || new Date().toISOString().slice(0, 10);
  const scoped = filterImprovementPlansForActor(params.plans, params.actor);
  const headers = [
    'Plan Code',
    'Version',
    'Title',
    'Source Type',
    'Linked Reference',
    'Branch',
    'Department',
    'PDSA Stage',
    'Status',
    'Due Date',
    'Overdue',
    'Responsible Person',
    'Success Measurement',
    'Closure Decision',
    'Closed At',
  ];
  const rows = scoped.map((p) => [
    p.planCode,
    `v${p.versionNumber}`,
    scrubTextForZeroPiiExport(p.title),
    p.sourceType,
    p.linkedAuditCode || p.linkedIndicatorCode || '',
    p.branchId,
    p.department,
    p.pdsaStage,
    p.status,
    p.dueDate,
    isImprovementPlanOverdue(p, todayIso) ? 'Yes' : 'No',
    p.responsibleName,
    scrubTextForZeroPiiExport(p.successMeasurement),
    p.closureDecision || '',
    p.closedAt || '',
  ]);
  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}
