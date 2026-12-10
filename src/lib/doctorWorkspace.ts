import {
  AdverseDrugReactionRecord,
  Appointment,
  ChronicConditionRecord,
  ClinicBranch,
  ClinicalCarePlanRecord,
  ClinicalDocumentationTemplate,
  ClinicalDocumentationTemplateField,
  ClinicalRevisionSnapshot,
  ClinicalTemplateCategory,
  Consultation,
  ConsultationDraftBackup,
  CriticalResultAlert,
  DiagnosticOrder,
  DiagnosticResultRecord,
  DoctorConsultationContext,
  DoctorPendingInvestigationItem,
  DoctorProductivityMetrics,
  DoctorSetting,
  DoctorWorkspaceSummary,
  FollowUpRecommendation,
  ImagingOrder,
  ImagingReportRecord,
  Medicine,
  MedicineBatch,
  Patient,
  PatientAllergyRecord,
  PharmacyAvailabilityHint,
  PrescriptionItem,
  StaffMember,
  StaffRole,
  VisitClosureRecord,
} from '../types/clinic';
import {
  canStaffAccessBranch,
  DEFAULT_BRANCH_ID,
  resolveRecordBranchId,
} from './branchIsolation';
import { daysBetweenIso } from './analyticsEngine';
import { matchMedicineForPrescriptionItem } from './pharmacyIntegrity';
import { isRecordOwnedByPatient } from './patientPortal';
import { assertDoctorCanApprovePrescription } from './medicalRecords';
import { evaluateVisitDocumentationCheck } from './visitClosure';

export interface DoctorWorkspaceActor {
  uid: string;
  name: string;
  role: StaffRole;
  status?: StaffMember['status'] | 'active' | 'pending' | 'suspended' | 'rejected';
  doctorId?: string;
  branchId?: string;
  branchIds?: string[];
  department?: string;
}

export const CLINICAL_TEMPLATE_CATEGORIES: ClinicalTemplateCategory[] = [
  'General consultation',
  'Follow-up consultation',
  'Preventive check-up',
  'Chronic care review',
  'Procedure-related documentation',
];

export const DOCTOR_WORKSPACE_CLINICAL_ROLES: StaffRole[] = ['Doctor', 'Admin'];

export const DEFAULT_CLINICAL_DOC_TEMPLATES: ClinicalDocumentationTemplate[] = [
  {
    id: 'tmpl_general_opd_v1',
    code: 'TMPL-OPD-GEN',
    name: 'General OPD Consultation Structure',
    category: 'General consultation',
    description:
      'Structured outpatient encounter prompts covering presenting symptoms, physical examination, clinical impression, and management plan.',
    fields: [
      {
        key: 'history_of_present_illness',
        label: 'History of Present Illness (Onset, Duration, Course)',
        placeholder: 'Enter patient-reported symptom timeline...',
        required: true,
        sectionType: 'examination',
      },
      {
        key: 'general_physical_exam',
        label: 'General & Systemic Examination Findings',
        placeholder: 'Record doctor-observed physical exam findings...',
        required: true,
        sectionType: 'examination',
      },
      {
        key: 'clinical_assessment_context',
        label: 'Differential / Working Assessment Notes',
        placeholder: 'Enter physician assessment rationale...',
        sectionType: 'diagnosis_context',
      },
      {
        key: 'patient_counseling_plan',
        label: 'Treatment Plan & Red-Flag Counseling',
        placeholder: 'Specify physician management plan and return precautions...',
        sectionType: 'treatment_plan',
      },
    ],
    optionalSections: ['Allergy Re-verification', 'Preventive Screening Reminder'],
    version: 1,
    versionHistory: [
      {
        version: 1,
        updatedAt: '2026-01-01T00:00:00.000Z',
        updatedByUid: 'system-admin',
        updatedByName: 'Clinic Medical Governance',
        changeNote: 'Initial structured outpatient template (blank prompts only).',
        fields: [
          {
            key: 'history_of_present_illness',
            label: 'History of Present Illness (Onset, Duration, Course)',
            placeholder: 'Enter patient-reported symptom timeline...',
            required: true,
            sectionType: 'examination',
          },
          {
            key: 'general_physical_exam',
            label: 'General & Systemic Examination Findings',
            placeholder: 'Record doctor-observed physical exam findings...',
            required: true,
            sectionType: 'examination',
          },
          {
            key: 'clinical_assessment_context',
            label: 'Differential / Working Assessment Notes',
            placeholder: 'Enter physician assessment rationale...',
            sectionType: 'diagnosis_context',
          },
          {
            key: 'patient_counseling_plan',
            label: 'Treatment Plan & Red-Flag Counseling',
            placeholder: 'Specify physician management plan and return precautions...',
            sectionType: 'treatment_plan',
          },
        ],
        optionalSections: ['Allergy Re-verification', 'Preventive Screening Reminder'],
      },
    ],
    active: true,
    nonFabricatedNotice: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    createdByUid: 'system-admin',
    createdByName: 'Clinic Medical Governance',
    updatedAt: '2026-01-01T00:00:00.000Z',
    updatedByUid: 'system-admin',
    updatedByName: 'Clinic Medical Governance',
  },
  {
    id: 'tmpl_followup_opd_v1',
    code: 'TMPL-OPD-FU',
    name: 'Follow-Up Visit Review Structure',
    category: 'Follow-up consultation',
    description:
      'Focused follow-up structure comparing interval response, adherence, investigation review, and plan continuation.',
    fields: [
      {
        key: 'interval_progress',
        label: 'Interval Symptom Course Since Prior Visit',
        placeholder: 'Document patient-reported improvement or change...',
        required: true,
        sectionType: 'examination',
      },
      {
        key: 'adherence_tolerability',
        label: 'Medication Adherence & Side-Effect Review',
        placeholder: 'Record tolerability or missed-dose context...',
        sectionType: 'examination',
      },
      {
        key: 'focused_reexam',
        label: 'Focused Follow-Up Physical Examination',
        placeholder: 'Enter doctor-observed re-examination findings...',
        sectionType: 'examination',
      },
      {
        key: 'updated_care_plan',
        label: 'Next-Step Plan & Investigation Review',
        placeholder: 'Document adjusted care plan or follow-up horizon...',
        sectionType: 'treatment_plan',
      },
    ],
    optionalSections: ['Diagnostic Report Reconciliation', 'Care Plan Objective Check'],
    version: 1,
    versionHistory: [],
    active: true,
    nonFabricatedNotice: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    createdByUid: 'system-admin',
    createdByName: 'Clinic Medical Governance',
    updatedAt: '2026-01-01T00:00:00.000Z',
    updatedByUid: 'system-admin',
    updatedByName: 'Clinic Medical Governance',
  },
  {
    id: 'tmpl_preventive_check_v1',
    code: 'TMPL-OPD-PREV',
    name: 'Preventive Health Check-Up Structure',
    category: 'Preventive check-up',
    description:
      'Structured annual preventive assessment prompts covering lifestyle baseline, screening status, and immunization check.',
    fields: [
      {
        key: 'lifestyle_baseline',
        label: 'Diet, Exercise, Sleep & Occupational Baseline',
        placeholder: 'Document patient-reported lifestyle history...',
        sectionType: 'examination',
      },
      {
        key: 'preventive_physical_exam',
        label: 'Comprehensive Physical & Anthropometric Exam',
        placeholder: 'Enter examination findings...',
        required: true,
        sectionType: 'examination',
      },
      {
        key: 'screening_immunization_review',
        label: 'Age-Appropriate Screening & Vaccination Review',
        placeholder: 'Note screenings discussed with patient...',
        sectionType: 'follow_up',
      },
    ],
    optionalSections: ['Family Risk History', 'Preventive Counseling Notes'],
    version: 1,
    versionHistory: [],
    active: true,
    nonFabricatedNotice: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    createdByUid: 'system-admin',
    createdByName: 'Clinic Medical Governance',
    updatedAt: '2026-01-01T00:00:00.000Z',
    updatedByUid: 'system-admin',
    updatedByName: 'Clinic Medical Governance',
  },
  {
    id: 'tmpl_chronic_review_v1',
    code: 'TMPL-OPD-CHR',
    name: 'Chronic Disease Monitoring Review',
    category: 'Chronic care review',
    description:
      'Structured chronic care review integrating home logs, organ-system check, and care-plan goal review.',
    fields: [
      {
        key: 'home_monitoring_summary',
        label: 'Home Monitoring Readings & Symptom Log Review',
        placeholder: 'Summarize patient-logged BP/glucose/peak flow trends...',
        required: true,
        sectionType: 'examination',
      },
      {
        key: 'system_targeted_exam',
        label: 'Target-Organ & Complication Screening Exam',
        placeholder: 'Enter physician examination findings...',
        required: true,
        sectionType: 'examination',
      },
      {
        key: 'chronic_plan_goals',
        label: 'Care Plan Goal Review & Next Review Schedule',
        placeholder: 'Document physician monitoring targets and counseling...',
        sectionType: 'treatment_plan',
      },
    ],
    optionalSections: ['Care Plan Milestone Update', 'Foot / Eye / Renal Screen Due'],
    version: 1,
    versionHistory: [],
    active: true,
    nonFabricatedNotice: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    createdByUid: 'system-admin',
    createdByName: 'Clinic Medical Governance',
    updatedAt: '2026-01-01T00:00:00.000Z',
    updatedByUid: 'system-admin',
    updatedByName: 'Clinic Medical Governance',
  },
  {
    id: 'tmpl_procedure_doc_v1',
    code: 'TMPL-OPD-PROC',
    name: 'Outpatient Minor Procedure Documentation',
    category: 'Procedure-related documentation',
    description:
      'Procedural note template capturing indication, pre-procedure verification, aseptic steps, and post-procedure care.',
    fields: [
      {
        key: 'procedure_indication_consent',
        label: 'Procedure Indication & Verified Consent Confirmation',
        placeholder: 'Confirm clinical indication and signed patient consent...',
        required: true,
        sectionType: 'procedure_notes',
      },
      {
        key: 'aseptic_technique_notes',
        label: 'Aseptic Prep, Local Anesthesia & Procedure Findings',
        placeholder: 'Document steps performed by attending clinician...',
        required: true,
        sectionType: 'procedure_notes',
      },
      {
        key: 'post_procedure_instructions',
        label: 'Post-Procedure Observation & Wound/Aftercare Plan',
        placeholder: 'Specify post-procedure observation and warning signs...',
        sectionType: 'treatment_plan',
      },
    ],
    optionalSections: ['Time-Out Safety Check', 'Specimen / Dressing Note'],
    version: 1,
    versionHistory: [],
    active: true,
    nonFabricatedNotice: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    createdByUid: 'system-admin',
    createdByName: 'Clinic Medical Governance',
    updatedAt: '2026-01-01T00:00:00.000Z',
    updatedByUid: 'system-admin',
    updatedByName: 'Clinic Medical Governance',
  },
];

function isActorActive(actor: DoctorWorkspaceActor | null | undefined): actor is DoctorWorkspaceActor {
  if (!actor || !actor.uid) return false;
  if (actor.status && actor.status !== 'active') return false;
  return true;
}

export function normalizeDoctorName(name?: string | null): string {
  return (name || '')
    .trim()
    .toLowerCase()
    .replace(/^dr\.?\s+/i, '')
    .replace(/\s+/g, ' ');
}

export function doesRecordMatchDoctor(params: {
  recordDoctorId?: string;
  recordDoctorName?: string;
  actor: DoctorWorkspaceActor;
  doctors?: DoctorSetting[];
}): boolean {
  const { recordDoctorId, recordDoctorName, actor, doctors = [] } = params;
  if (actor.role === 'Admin') return true;
  if (actor.role !== 'Doctor') return false;

  const matchedDoc = doctors.find(
    (d) =>
      (actor.doctorId && d.id === actor.doctorId) ||
      normalizeDoctorName(d.name) === normalizeDoctorName(actor.name)
  );

  if (recordDoctorId && (actor.doctorId || matchedDoc?.id)) {
    if (recordDoctorId === (actor.doctorId || matchedDoc?.id)) {
      return true;
    }
  }
  if (recordDoctorName) {
    if (normalizeDoctorName(recordDoctorName) === normalizeDoctorName(actor.name)) {
      return true;
    }
    if (matchedDoc && normalizeDoctorName(recordDoctorName) === normalizeDoctorName(matchedDoc.name)) {
      return true;
    }
  }
  return false;
}

export function canAccessDoctorWorkspace(
  actor: DoctorWorkspaceActor | null | undefined
): boolean {
  return isActorActive(actor) && (actor.role === 'Doctor' || actor.role === 'Admin');
}

export function assertDoctorWorkspaceAccess(
  actor: DoctorWorkspaceActor | null | undefined,
  recordBranchId?: string | null
): string {
  if (!isActorActive(actor)) {
    throw new Error('Authentication required: active staff account needed.');
  }
  if (!DOCTOR_WORKSPACE_CLINICAL_ROLES.includes(actor.role)) {
    throw new Error(
      `Access denied: role "${actor.role}" is not authorized to access clinical consultation records.`
    );
  }
  const branchId = resolveRecordBranchId(recordBranchId);
  if (!canStaffAccessBranch(actor, branchId)) {
    throw new Error(
      `Branch isolation denied: ${actor.name} (${actor.role}) is not authorized for branch ${branchId}.`
    );
  }
  return branchId;
}

export function assertDoctorAssignedToClinicalRecord(params: {
  actor: DoctorWorkspaceActor | null | undefined;
  recordBranchId?: string | null;
  recordDoctorId?: string;
  recordDoctorName?: string;
  doctors?: DoctorSetting[];
}): void {
  const { actor, recordBranchId, recordDoctorId, recordDoctorName, doctors } = params;
  assertDoctorWorkspaceAccess(actor, recordBranchId);
  if (!actor) return;
  if (actor.role === 'Admin') return;
  if (
    (recordDoctorId || recordDoctorName) &&
    !doesRecordMatchDoctor({
      recordDoctorId,
      recordDoctorName,
      actor,
      doctors,
    })
  ) {
    throw new Error(
      `Assignment restriction: record is assigned to ${recordDoctorName || recordDoctorId}, not ${actor.name}.`
    );
  }
}

// ============================================================================
// 1. UNIFIED DOCTOR WORKSPACE AGGREGATION
// ============================================================================

export function buildDoctorWorkspaceSnapshot(params: {
  actor: DoctorWorkspaceActor | null | undefined;
  appointments: Appointment[];
  consultations: Consultation[];
  diagnosticOrders: DiagnosticOrder[];
  diagnosticResults: DiagnosticResultRecord[];
  criticalResultAlerts: CriticalResultAlert[];
  imagingOrders: ImagingOrder[];
  imagingReports: ImagingReportRecord[];
  followUps: FollowUpRecommendation[];
  visitClosures: VisitClosureRecord[];
  doctors?: DoctorSetting[];
  todayIso: string;
  selectedBranchId?: string;
  filterDoctorName?: string;
}): DoctorWorkspaceSummary {
  const {
    actor,
    appointments,
    consultations,
    diagnosticOrders,
    diagnosticResults,
    criticalResultAlerts,
    imagingOrders,
    imagingReports,
    followUps,
    visitClosures,
    doctors = [],
    todayIso,
    selectedBranchId,
    filterDoctorName,
  } = params;

  if (!canAccessDoctorWorkspace(actor)) {
    throw new Error('Unauthorized: Doctor Workspace requires an active Doctor or Clinic Admin session.');
  }

  const branchFilter =
    selectedBranchId && selectedBranchId !== 'all' ? selectedBranchId : undefined;
  const effectiveDoctorName =
    actor!.role === 'Doctor'
      ? actor!.name
      : filterDoctorName && filterDoctorName !== 'all'
        ? filterDoctorName
        : 'All Doctors';

  const canSeeBranch = (bId?: string) => {
    const resolved = resolveRecordBranchId(bId);
    if (branchFilter && resolved !== branchFilter) return false;
    return canStaffAccessBranch(actor, resolved);
  };

  const canSeeDoctorRecord = (docId?: string, docName?: string) => {
    if (actor!.role === 'Doctor') {
      return doesRecordMatchDoctor({
        recordDoctorId: docId,
        recordDoctorName: docName,
        actor: actor!,
        doctors,
      });
    }
    if (filterDoctorName && filterDoctorName !== 'all') {
      return normalizeDoctorName(docName) === normalizeDoctorName(filterDoctorName);
    }
    return true;
  };

  const scopedTodayAppointments = appointments
    .filter(
      (a) =>
        a.date === todayIso &&
        a.status !== 'Cancelled' &&
        canSeeBranch(a.branchId) &&
        canSeeDoctorRecord(a.doctorId, a.doctorName)
    )
    .sort((a, b) => (a.tokenNumber || 999) - (b.tokenNumber || 999));

  const awaitingConsultation = scopedTodayAppointments.filter((a) =>
    ['Checked In', 'Waiting', 'Called'].includes(a.status)
  );
  const inConsultation = scopedTodayAppointments.filter((a) => a.status === 'In Consultation');

  const scopedConsultations = consultations.filter(
    (c) => canSeeBranch(c.branchId) && canSeeDoctorRecord(c.doctorId, c.doctorName)
  );

  const pendingDocumentation: DoctorWorkspaceSummary['pendingDocumentation'] = [];
  for (const cons of scopedConsultations) {
    const docCheck = evaluateVisitDocumentationCheck(cons);
    if (!docCheck.complete || cons.documentationStatus === 'Draft') {
      pendingDocumentation.push({
        sourceType: 'consultation',
        id: cons.id,
        consultationId: cons.id,
        appointmentId: cons.appointmentId,
        patientId: cons.patientId,
        patientName: cons.patientName,
        branchId: resolveRecordBranchId(cons.branchId),
        reason:
          !docCheck.complete
            ? `Missing: ${docCheck.missingFields.join(', ')}`
            : 'Saved as draft note — pending completion',
        date: cons.date,
      });
    }
  }
  for (const apt of scopedTodayAppointments) {
    if (['In Consultation', 'Completed'].includes(apt.status)) {
      const hasCons = scopedConsultations.some((c) => c.appointmentId === apt.id);
      if (!hasCons) {
        pendingDocumentation.push({
          sourceType: 'appointment',
          id: apt.id,
          appointmentId: apt.id,
          patientId: apt.patientId,
          patientName: apt.patientName,
          branchId: resolveRecordBranchId(apt.branchId),
          reason:
            apt.status === 'In Consultation'
              ? 'Active visit without clinical note'
              : 'Completed visit missing consultation documentation',
          date: apt.date,
        });
      }
    }
  }

  const draftPrescriptionsAwaitingReview = scopedConsultations.filter(
    (c) => (c.prescriptionStatus || 'Draft') !== 'Approved' && (c.prescriptions?.length || 0) > 0
  );

  const pendingDiagnosticReviews: DoctorPendingInvestigationItem[] = [];
  for (const res of diagnosticResults) {
    const ord = diagnosticOrders.find((o) => o.id === res.orderId);
    const branchId = resolveRecordBranchId(res.orderingBranchId || res.performingBranchId);
    if (!canSeeBranch(branchId)) continue;
    if (!canSeeDoctorRecord(ord?.doctorId || res.doctorId, res.doctorName || ord?.doctorName)) {
      continue;
    }
    const criticalAlert = criticalResultAlerts.find((al) => al.resultId === res.id);
    const hasPendingCritical =
      Boolean(criticalAlert) && criticalAlert!.status !== 'Acknowledged';
    if (res.verificationStatus !== 'Verified' || hasPendingCritical) {
      pendingDiagnosticReviews.push({
        id: res.id,
        modality: 'Laboratory',
        orderId: res.orderId,
        orderNumber: res.orderNumber,
        consultationId: res.consultationId || ord?.consultationId,
        patientId: res.patientId,
        patientName: res.patientName,
        branchId,
        title: res.entries.map((e) => e.testName).filter(Boolean).slice(0, 3).join(', ') || res.reportNumber,
        verificationStatus: res.verificationStatus,
        isCritical: Boolean(res.isCritical || criticalAlert),
        criticalAcknowledged: !hasPendingCritical,
        criticalAlertId: criticalAlert?.id,
        revisionCount: res.revisionHistory?.length || 0,
        recordedAt: res.enteredAt || res.updatedAt,
      });
    }
  }

  for (const rpt of imagingReports) {
    const ord = imagingOrders.find((o) => o.id === rpt.orderId);
    const branchId = resolveRecordBranchId(rpt.orderingBranchId || rpt.performingBranchId);
    if (!canSeeBranch(branchId)) continue;
    if (!canSeeDoctorRecord(ord?.doctorId || rpt.doctorId, rpt.doctorName || ord?.doctorName)) {
      continue;
    }
    if (rpt.verificationStatus !== 'Verified') {
      pendingDiagnosticReviews.push({
        id: rpt.id,
        modality: 'Radiology',
        orderId: rpt.orderId,
        orderNumber: rpt.orderNumber,
        consultationId: rpt.consultationId || ord?.consultationId,
        patientId: rpt.patientId,
        patientName: rpt.patientName,
        branchId,
        title: ord?.studies.map((s) => s.testName).slice(0, 2).join(', ') || rpt.reportNumber,
        verificationStatus: rpt.verificationStatus,
        isCritical: false,
        criticalAcknowledged: true,
        revisionCount: rpt.revisionHistory?.length || 0,
        recordedAt: rpt.authoredAt || rpt.updatedAt,
      });
    }
  }

  const dueFollowUps = followUps.filter((fu) => {
    const linkedCons = consultations.find((c) => c.id === fu.consultationId);
    if (!canSeeBranch(linkedCons?.branchId)) return false;
    if (!canSeeDoctorRecord(fu.doctorId, fu.doctorName)) return false;
    if (fu.status === 'Completed' || fu.status === 'Cancelled') return false;
    return fu.recommendedDate <= todayIso || fu.status === 'Overdue';
  });

  const incompleteVisitClosures = scopedConsultations.filter((c) => {
    const closure = visitClosures.find((vc) => vc.consultationId === c.id);
    return !closure || closure.status !== 'Closed';
  });

  const criticalAlertsPendingCount = pendingDiagnosticReviews.filter(
    (item) => item.isCritical && !item.criticalAcknowledged
  ).length;

  return {
    doctorName: effectiveDoctorName,
    branchScope: branchFilter || 'all_authorized',
    date: todayIso,
    todaysAppointments: scopedTodayAppointments,
    awaitingConsultation,
    inConsultation,
    pendingDocumentation,
    draftPrescriptionsAwaitingReview,
    pendingDiagnosticReviews,
    dueFollowUps,
    incompleteVisitClosures,
    workloadSummary: {
      todaysAppointmentsCount: scopedTodayAppointments.length,
      awaitingConsultationCount: awaitingConsultation.length,
      inConsultationCount: inConsultation.length,
      pendingDocumentationCount: pendingDocumentation.length,
      draftRxReviewCount: draftPrescriptionsAwaitingReview.length,
      pendingResultReviewCount: pendingDiagnosticReviews.length,
      criticalAlertsPendingCount,
      dueFollowUpsCount: dueFollowUps.length,
      incompleteClosuresCount: incompleteVisitClosures.length,
    },
  };
}

// ============================================================================
// 2. CONSULTATION CONTEXT, IDENTITY CONFIRMATION & HISTORICAL SEPARATION
// ============================================================================

export function buildConsultationClinicalContext(params: {
  actor: DoctorWorkspaceActor | null | undefined;
  patient: Patient;
  currentAppointment?: Appointment | null;
  currentConsultation?: Consultation | null;
  consultations: Consultation[];
  patientAllergies: PatientAllergyRecord[];
  adverseDrugReactions: AdverseDrugReactionRecord[];
  chronicConditions: ChronicConditionRecord[];
  carePlans: ClinicalCarePlanRecord[];
  followUps: FollowUpRecommendation[];
  diagnosticOrders: DiagnosticOrder[];
  imagingOrders: ImagingOrder[];
  visitClosures: VisitClosureRecord[];
}): DoctorConsultationContext {
  const {
    actor,
    patient,
    currentAppointment = null,
    currentConsultation = null,
    consultations,
    patientAllergies,
    adverseDrugReactions,
    chronicConditions,
    carePlans,
    followUps,
    diagnosticOrders,
    imagingOrders,
    visitClosures,
  } = params;

  const effectiveBranch = resolveRecordBranchId(
    currentConsultation?.branchId || currentAppointment?.branchId || patient.branchId
  );
  assertDoctorWorkspaceAccess(actor, effectiveBranch);

  const matchesPatient = (pid?: string) =>
    Boolean(pid && (isRecordOwnedByPatient(pid, patient.id, patient.patientId) || pid === patient.id));

  const historicalConsultations = consultations
    .filter(
      (c) =>
        matchesPatient(c.patientId) &&
        (!currentConsultation || c.id !== currentConsultation.id)
    )
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const activeAllergies = patientAllergies.filter(
    (a) =>
      matchesPatient(a.patientId) &&
      a.status !== 'Ruled Out' &&
      a.status !== 'Resolved or Inactive'
  );

  const activeAdrs = adverseDrugReactions.filter(
    (r) => matchesPatient(r.patientId) && r.resolutionStatus !== 'Not Confirmed'
  );

  const activeChronic = chronicConditions.filter(
    (cc) => matchesPatient(cc.patientId) && cc.status !== 'Inactive / Closed'
  );

  const activeCarePlans = carePlans.filter(
    (cp) => matchesPatient(cp.patientId) && cp.status !== 'Cancelled'
  );

  const linkedFollowUps = followUps.filter(
    (fu) =>
      matchesPatient(fu.patientId) &&
      (!currentConsultation || fu.consultationId === currentConsultation.id || fu.status !== 'Completed')
  );

  const outstandingLabOrders = diagnosticOrders.filter(
    (ord) =>
      matchesPatient(ord.patientId) &&
      ord.status !== 'Completed' &&
      ord.status !== 'Cancelled'
  );

  const outstandingImagingOrders = imagingOrders.filter(
    (ord) =>
      matchesPatient(ord.patientId) &&
      ord.status !== 'Released to Patient' &&
      ord.status !== 'Cancelled'
  );

  const visitClosure = currentConsultation
    ? visitClosures.find((vc) => vc.consultationId === currentConsultation.id) || null
    : null;

  return {
    patient,
    currentAppointment,
    currentConsultation,
    historicalConsultations,
    activeAllergies,
    adverseDrugReactions: activeAdrs,
    chronicConditions: activeChronic,
    activeCarePlans,
    linkedFollowUps,
    outstandingLabOrders,
    outstandingImagingOrders,
    visitClosure,
    historicalSeparationNotice:
      'Historical visits, chronic diagnoses, and prior prescriptions are read-only reference context. Current visit diagnoses and treatment plans must always be independently documented by the attending physician.',
  };
}

/**
 * Prepares a fresh blank consultation draft linked to a patient & optional appointment.
 * Strictly NEVER copies prior diagnoses, clinical notes, treatment plans, or medications
 * from historical visits.
 */
export function prepareNewConsultationFromAppointment(params: {
  patient: Patient;
  appointment?: Appointment | null;
  doctorName: string;
  doctorId?: string;
  branchId?: string;
  identityConfirmed?: boolean;
}): {
  patientId: string;
  appointmentId?: string;
  branchId: string;
  doctorId?: string;
  doctorName: string;
  vitals: Consultation['vitals'];
  chiefComplaints: string;
  examinationNotes: string;
  diagnosis: string;
  treatmentPlan: string;
  clinicalNotes: string;
  followUpDays: number;
  prescriptions: PrescriptionItem[];
  identityConfirmed: boolean;
} {
  const { patient, appointment, doctorName, doctorId, branchId, identityConfirmed = false } = params;
  if (patient.status === 'Archived') {
    throw new Error(`Archived patient ${patient.name} cannot start a new consultation.`);
  }
  return {
    patientId: patient.id,
    appointmentId: appointment?.id,
    branchId: resolveRecordBranchId(branchId || appointment?.branchId || patient.branchId),
    doctorId: doctorId || appointment?.doctorId,
    doctorName: appointment?.doctorName || doctorName,
    vitals: {
      bloodPressure: '120/80',
      pulse: 76,
      temperature: 98.6,
      weight: 70,
      spo2: 98,
    },
    // Never carry over old diagnoses, clinical notes, or prescriptions from past visits
    chiefComplaints: appointment?.symptoms ? appointment.symptoms : '',
    examinationNotes: '',
    diagnosis: '',
    treatmentPlan: '',
    clinicalNotes: '',
    followUpDays: 7,
    prescriptions: [],
    identityConfirmed: Boolean(identityConfirmed || appointment?.identityConfirmed),
  };
}

export function confirmConsultationPatientIdentity(params: {
  actor: DoctorWorkspaceActor | null | undefined;
  patient: Patient;
  confirmedPatientCodeOrId: string;
  nowIso?: string;
}): {
  identityConfirmed: true;
  identityConfirmedAt: string;
  identityConfirmedByName: string;
} {
  const { actor, patient, confirmedPatientCodeOrId, nowIso = new Date().toISOString() } = params;
  assertDoctorWorkspaceAccess(actor, patient.branchId);
  const entered = (confirmedPatientCodeOrId || '').trim().toLowerCase();
  if (
    entered !== patient.id.toLowerCase() &&
    entered !== patient.patientId.toLowerCase()
  ) {
    throw new Error(
      `Identity mismatch: confirmed identifier does not match ${patient.name} (${patient.patientId}).`
    );
  }
  return {
    identityConfirmed: true,
    identityConfirmedAt: nowIso,
    identityConfirmedByName: actor!.name,
  };
}

// ============================================================================
// 3. CLINICAL DOCUMENTATION TEMPLATES & VERSION HISTORY (NO FABRICATED FINDINGS)
// ============================================================================

const FORBIDDEN_TEMPLATE_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /\b(final diagnosis|confirmed diagnosis|diagnose as|prescribe|rx:|tab\.|cap\.|mg\s+od|mg\s+bd)\b/i,
    reason: 'Templates cannot pre-populate diagnoses or medication prescriptions.',
  },
  {
    pattern: /\b(normal heart sounds|lungs clear|no abnormality detected|afebrile|normotensive)\b/i,
    reason:
      'Templates must contain structured blank prompts only and must never pre-fill fabricated physical examination findings.',
  },
];

export function validateTemplateNoFabricatedFindings(params: {
  name: string;
  description: string;
  fields: ClinicalDocumentationTemplateField[];
}): void {
  const texts = [
    params.name,
    params.description,
    ...params.fields.map((f) => `${f.label} ${f.placeholder || ''}`),
  ];
  for (const text of texts) {
    for (const rule of FORBIDDEN_TEMPLATE_PATTERNS) {
      if (rule.pattern.test(text)) {
        throw new Error(`Clinical safety template rule: ${rule.reason}`);
      }
    }
  }
  if (params.fields.length === 0) {
    throw new Error('Clinical documentation template must include at least one structured field.');
  }
}

export function createClinicalDocTemplate(params: {
  actor: DoctorWorkspaceActor | null | undefined;
  name: string;
  category: ClinicalTemplateCategory;
  description: string;
  department?: string;
  branchId?: string;
  fields: ClinicalDocumentationTemplateField[];
  optionalSections?: string[];
  nowIso?: string;
}): ClinicalDocumentationTemplate {
  const {
    actor,
    name,
    category,
    description,
    department,
    branchId,
    fields,
    optionalSections = [],
    nowIso = new Date().toISOString(),
  } = params;

  if (!isActorActive(actor) || actor.role !== 'Admin') {
    throw new Error('Template governance: only an active Clinic Admin may create clinical documentation templates.');
  }
  const cleanName = name.trim();
  const cleanDesc = description.trim();
  if (cleanName.length < 3) {
    throw new Error('Template name must be at least 3 characters.');
  }
  validateTemplateNoFabricatedFindings({ name: cleanName, description: cleanDesc, fields });

  const id = `tmpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const code = `TMPL-${category.slice(0, 4).toUpperCase().replace(/[^A-Z]/g, '')}-${String(Date.now()).slice(-4)}`;
  const cleanFields = fields.map((f) => ({
    ...f,
    key: f.key.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_'),
    label: f.label.trim(),
    placeholder: (f.placeholder || '').trim(),
  }));

  return {
    id,
    code,
    name: cleanName,
    category,
    ...(department?.trim() ? { department: department.trim() } : {}),
    ...(branchId && branchId !== 'all' ? { branchId: resolveRecordBranchId(branchId) } : {}),
    description: cleanDesc,
    fields: cleanFields,
    optionalSections: optionalSections.map((s) => s.trim()).filter(Boolean),
    version: 1,
    versionHistory: [
      {
        version: 1,
        updatedAt: nowIso,
        updatedByUid: actor.uid,
        updatedByName: actor.name,
        changeNote: 'Initial template published by Admin.',
        fields: cleanFields,
        optionalSections: optionalSections.map((s) => s.trim()).filter(Boolean),
      },
    ],
    active: true,
    nonFabricatedNotice: true,
    createdAt: nowIso,
    createdByUid: actor.uid,
    createdByName: actor.name,
    updatedAt: nowIso,
    updatedByUid: actor.uid,
    updatedByName: actor.name,
  };
}

export function updateClinicalDocTemplate(params: {
  actor: DoctorWorkspaceActor | null | undefined;
  existing: ClinicalDocumentationTemplate;
  name?: string;
  description?: string;
  fields?: ClinicalDocumentationTemplateField[];
  optionalSections?: string[];
  active?: boolean;
  changeNote: string;
  nowIso?: string;
}): ClinicalDocumentationTemplate {
  const {
    actor,
    existing,
    name,
    description,
    fields,
    optionalSections,
    active,
    changeNote,
    nowIso = new Date().toISOString(),
  } = params;

  if (!isActorActive(actor) || actor.role !== 'Admin') {
    throw new Error('Template governance: only an active Clinic Admin may update or version documentation templates.');
  }
  const cleanChange = changeNote.trim();
  if (cleanChange.length < 3) {
    throw new Error('Please provide a brief version change note (at least 3 characters).');
  }

  const nextName = name !== undefined ? name.trim() : existing.name;
  const nextDesc = description !== undefined ? description.trim() : existing.description;
  const nextFields = (fields || existing.fields).map((f) => ({
    ...f,
    key: f.key.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_'),
    label: f.label.trim(),
    placeholder: (f.placeholder || '').trim(),
  }));
  const nextOptional =
    optionalSections !== undefined
      ? optionalSections.map((s) => s.trim()).filter(Boolean)
      : existing.optionalSections;

  validateTemplateNoFabricatedFindings({
    name: nextName,
    description: nextDesc,
    fields: nextFields,
  });

  const nextVersion = (existing.version || 1) + 1;
  const prevSnapshot =
    existing.versionHistory.length > 0
      ? existing.versionHistory
      : [
          {
            version: existing.version || 1,
            updatedAt: existing.updatedAt,
            updatedByUid: existing.updatedByUid,
            updatedByName: existing.updatedByName,
            changeNote: 'Baseline version',
            fields: existing.fields,
            optionalSections: existing.optionalSections,
          },
        ];

  return {
    ...existing,
    name: nextName,
    description: nextDesc,
    fields: nextFields,
    optionalSections: nextOptional,
    active: active !== undefined ? active : existing.active,
    version: nextVersion,
    versionHistory: [
      ...prevSnapshot,
      {
        version: nextVersion,
        updatedAt: nowIso,
        updatedByUid: actor.uid,
        updatedByName: actor.name,
        changeNote: cleanChange,
        fields: nextFields,
        optionalSections: nextOptional,
      },
    ],
    updatedAt: nowIso,
    updatedByUid: actor.uid,
    updatedByName: actor.name,
  };
}

/**
 * Prepares blank section keys and prompt metadata when a doctor selects a template.
 * Never inserts synthetic clinical findings, diagnoses, or medications.
 */
export function buildTemplateDraftPreview(params: {
  template: ClinicalDocumentationTemplate;
  existingStructuredSections?: Record<string, string>;
}): {
  templateId: string;
  templateName: string;
  templateVersion: number;
  structuredSections: Record<string, string>;
  sectionLabels: Array<{ key: string; label: string; placeholder?: string; sectionType: string }>;
} {
  const { template, existingStructuredSections = {} } = params;
  const structuredSections: Record<string, string> = { ...existingStructuredSections };
  for (const field of template.fields) {
    if (structuredSections[field.key] === undefined) {
      structuredSections[field.key] = '';
    }
  }
  return {
    templateId: template.id,
    templateName: template.name,
    templateVersion: template.version,
    structuredSections,
    sectionLabels: template.fields.map((f) => ({
      key: f.key,
      label: f.label,
      placeholder: f.placeholder,
      sectionType: f.sectionType,
    })),
  };
}

// ============================================================================
// 4. DRAFT AUTOSAVE, RECOVERY, CONCURRENCY CONFLICT & RX REJECTION
// ============================================================================

export function buildConsultationDraftStorageKey(params: {
  doctorUid: string;
  patientId: string;
  appointmentId?: string;
  consultationId?: string;
}): string {
  const cleanDoc = (params.doctorUid || 'anon').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanPat = (params.patientId || 'none').replace(/[^a-zA-Z0-9_-]/g, '_');
  const suffix = params.consultationId
    ? `edit_${params.consultationId}`
    : params.appointmentId
      ? `apt_${params.appointmentId}`
      : 'new';
  return `smartcare_con_draft_${cleanDoc}_${cleanPat}_${suffix}`;
}

export function saveLocalConsultationDraft(
  draft: ConsultationDraftBackup,
  storage?: Pick<Storage, 'setItem'> | null
): ConsultationDraftBackup {
  const targetStorage =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  const stamped: ConsultationDraftBackup = {
    ...draft,
    updatedAt: draft.updatedAt || new Date().toISOString(),
  };
  if (targetStorage) {
    targetStorage.setItem(stamped.draftKey, JSON.stringify(stamped));
  }
  return stamped;
}

export function loadLocalConsultationDraft(
  draftKey: string,
  storage?: Pick<Storage, 'getItem'> | null
): ConsultationDraftBackup | null {
  const targetStorage =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!targetStorage) return null;
  try {
    const raw = targetStorage.getItem(draftKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ConsultationDraftBackup;
    if (!parsed || parsed.draftKey !== draftKey || !parsed.patientId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearLocalConsultationDraft(
  draftKey: string,
  storage?: Pick<Storage, 'removeItem'> | null
): void {
  const targetStorage =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (targetStorage) {
    targetStorage.removeItem(draftKey);
  }
}

export function detectConsultationRevisionConflict(params: {
  latestSaved: Pick<Consultation, 'id' | 'revisionNumber' | 'updatedAt' | 'updatedByName'>;
  expectedRevisionNumber?: number;
  expectedUpdatedAt?: string;
}): {
  hasConflict: boolean;
  message?: string;
} {
  const { latestSaved, expectedRevisionNumber, expectedUpdatedAt } = params;
  const currentRev = latestSaved.revisionNumber ?? 1;
  if (expectedRevisionNumber !== undefined && currentRev > expectedRevisionNumber) {
    return {
      hasConflict: true,
      message: `Concurrent edit conflict: Consultation ${latestSaved.id} is now at Revision #${currentRev} (updated by ${latestSaved.updatedByName || 'another clinician'}). Please reload latest note before saving.`,
    };
  }
  if (
    expectedUpdatedAt &&
    latestSaved.updatedAt &&
    latestSaved.updatedAt > expectedUpdatedAt
  ) {
    return {
      hasConflict: true,
      message: `Concurrent edit conflict: A newer version of consultation ${latestSaved.id} was saved at ${latestSaved.updatedAt}. Reload before submitting.`,
    };
  }
  return { hasConflict: false };
}

export function rejectDraftPrescriptionByDoctor(params: {
  actor: DoctorWorkspaceActor | null | undefined;
  consultation: Consultation;
  rejectionReason: string;
  nowIso?: string;
}): Consultation {
  const { actor, consultation, rejectionReason, nowIso = new Date().toISOString() } = params;
  assertDoctorCanApprovePrescription(actor);
  assertDoctorWorkspaceAccess(actor, consultation.branchId);

  const cleanReason = (rejectionReason || '').trim();
  if (cleanReason.length < 4) {
    throw new Error('A documented rejection reason (at least 4 characters) is required.');
  }

  const prevRev = consultation.revisionNumber ?? 1;
  const snapshot: ClinicalRevisionSnapshot = {
    revisionNumber: prevRev,
    editedAt: nowIso,
    editedByUid: actor!.uid,
    editedByName: actor!.name,
    editedByRole: actor!.role,
    editReason: `Draft prescription rejected: ${cleanReason}`,
    previousDiagnosis: consultation.diagnosis,
    previousChiefComplaints: consultation.chiefComplaints,
    previousClinicalNotes: consultation.clinicalNotes,
    previousVitals: { ...consultation.vitals },
    previousPrescriptions: consultation.prescriptions.map((p) => ({ ...p })),
    previousPrescriptionStatus: consultation.prescriptionStatus || 'Draft',
    previousApprovedByName: consultation.approvedByName,
    previousApprovedAt: consultation.approvedAt,
    previousExaminationNotes: consultation.examinationNotes,
    previousTreatmentPlan: consultation.treatmentPlan,
    previousRxReviewStatus: consultation.rxReviewStatus,
    previousRxRejectionReason: consultation.rxRejection?.reason,
  };

  return {
    ...consultation,
    prescriptionStatus: 'Draft',
    rxReviewStatus: 'Rejected',
    rxRejection: {
      rejected: true,
      reason: cleanReason,
      rejectedAt: nowIso,
      rejectedByUid: actor!.uid,
      rejectedByName: actor!.name,
      revisionNumber: prevRev + 1,
    },
    revisionNumber: prevRev + 1,
    revisionHistory: [...(consultation.revisionHistory || []), snapshot],
    updatedAt: nowIso,
    updatedByUid: actor!.uid,
    updatedByName: actor!.name,
  };
}

// ============================================================================
// 5. PHARMACY MEDICINE AVAILABILITY CONTEXT (READ-ONLY)
// ============================================================================

export function getPrescriptionMedicineAvailability(params: {
  items: Array<Pick<PrescriptionItem, 'medicineId' | 'medicineName'>>;
  medicines: Medicine[];
  medicineBatches: MedicineBatch[];
  branchId?: string;
  todayIso: string;
}): PharmacyAvailabilityHint[] {
  const { items, medicines, medicineBatches, branchId, todayIso } = params;
  const targetBranch = branchId ? resolveRecordBranchId(branchId) : undefined;

  return items.map((item) => {
    const matched = matchMedicineForPrescriptionItem(item, medicines);
    if (!matched) {
      return {
        medicineName: item.medicineName,
        availableStock: 0,
        status: 'Not in Formulary',
      };
    }

    const activeBatches = medicineBatches.filter((b) => {
      if (b.medicineId !== matched.id) return false;
      if (targetBranch && b.branchId && resolveRecordBranchId(b.branchId) !== targetBranch) {
        return false;
      }
      if (b.recalled || b.quarantined) return false;
      if (b.expiryDate && daysBetweenIso(todayIso, b.expiryDate) < 0) return false;
      return b.stock > 0;
    });

    const batchStock = activeBatches.reduce((sum, b) => sum + Math.max(0, b.stock), 0);
    const availableStock = activeBatches.length > 0 ? batchStock : Math.max(0, matched.stock);
    const status: PharmacyAvailabilityHint['status'] =
      availableStock <= 0
        ? 'Out of Stock'
        : availableStock <= (matched.reorderLevel || 10)
          ? 'Low Stock'
          : 'In Stock';

    return {
      medicineName: item.medicineName,
      matchedMedicineId: matched.id,
      matchedMedicineName: matched.name,
      availableStock,
      status,
      unit: matched.unit,
    };
  });
}

// ============================================================================
// 6. CLINICAL FOLLOW-UP DUPLICATE GUARD
// ============================================================================

export function hasDuplicateConsultationFollowUp(params: {
  existingFollowUps: FollowUpRecommendation[];
  consultationId: string;
  recommendedDate: string;
  department: string;
}): boolean {
  const { existingFollowUps, consultationId, recommendedDate, department } = params;
  return existingFollowUps.some(
    (fu) =>
      fu.consultationId === consultationId &&
      fu.recommendedDate === recommendedDate &&
      fu.department.trim().toLowerCase() === department.trim().toLowerCase() &&
      fu.status !== 'Cancelled'
  );
}

// ============================================================================
// 7. DOCTOR PRODUCTIVITY OPERATIONAL ANALYTICS (NON-PUNITIVE / NO QUALITY RANKING)
// ============================================================================

export function computeDoctorProductivityMetrics(params: {
  actor: DoctorWorkspaceActor | null | undefined;
  doctorName?: string;
  doctorId?: string;
  appointments: Appointment[];
  consultations: Consultation[];
  diagnosticOrders: DiagnosticOrder[];
  diagnosticResults: DiagnosticResultRecord[];
  imagingOrders: ImagingOrder[];
  imagingReports: ImagingReportRecord[];
  followUps: FollowUpRecommendation[];
  doctors?: DoctorSetting[];
  branches: ClinicBranch[];
  selectedBranchId?: string;
  startDate: string;
  endDate: string;
}): DoctorProductivityMetrics {
  const {
    actor,
    doctorName,
    doctorId,
    appointments,
    consultations,
    diagnosticOrders,
    diagnosticResults,
    imagingOrders,
    imagingReports,
    followUps,
    doctors = [],
    selectedBranchId,
    startDate,
    endDate,
  } = params;

  if (!canAccessDoctorWorkspace(actor)) {
    throw new Error('Access denied: only active Doctors or Clinic Admins can view doctor operational metrics.');
  }

  const targetDoctorName =
    actor!.role === 'Doctor' ? actor!.name : doctorName || actor!.name;
  const targetDoctorId = actor!.role === 'Doctor' ? actor!.doctorId : doctorId;

  const branchFilter =
    selectedBranchId && selectedBranchId !== 'all' ? selectedBranchId : undefined;
  const canSeeBranch = (bId?: string) => {
    const resolved = resolveRecordBranchId(bId);
    if (branchFilter && resolved !== branchFilter) return false;
    return canStaffAccessBranch(actor, resolved);
  };

  const matchTargetDoctor = (recDocId?: string, recDocName?: string) => {
    if (actor!.role === 'Doctor') {
      return doesRecordMatchDoctor({
        recordDoctorId: recDocId,
        recordDoctorName: recDocName,
        actor: actor!,
        doctors,
      });
    }
    if (!doctorName || doctorName === 'all') return true;
    return (
      (targetDoctorId && recDocId === targetDoctorId) ||
      normalizeDoctorName(recDocName) === normalizeDoctorName(targetDoctorName)
    );
  };

  const inRange = (d?: string) => Boolean(d && d >= startDate && d <= endDate);

  const scopedConsultations = consultations.filter(
    (c) =>
      inRange(c.date) &&
      canSeeBranch(c.branchId) &&
      matchTargetDoctor(c.doctorId, c.doctorName)
  );
  const scopedAppointments = appointments.filter(
    (a) =>
      inRange(a.date) &&
      a.status !== 'Cancelled' &&
      canSeeBranch(a.branchId) &&
      matchTargetDoctor(a.doctorId, a.doctorName)
  );

  const consultationsCompleted = scopedConsultations.filter(
    (c) => c.documentationStatus !== 'Draft' && evaluateVisitDocumentationCheck(c).complete
  ).length;
  const documentationPending = scopedConsultations.filter(
    (c) => c.documentationStatus === 'Draft' || !evaluateVisitDocumentationCheck(c).complete
  ).length;

  let durationSum = 0;
  let durationSampleCount = 0;
  let durationUnavailableCount = 0;

  for (const cons of scopedConsultations) {
    const linkedApt = scopedAppointments.find((a) => a.id === cons.appointmentId);
    const startIso = cons.startedAt || linkedApt?.consultationStartedAt;
    const endIso = cons.completedAt || linkedApt?.completedAt || cons.approvedAt;
    if (startIso && endIso) {
      const sMs = Date.parse(startIso);
      const eMs = Date.parse(endIso);
      if (!Number.isNaN(sMs) && !Number.isNaN(eMs) && eMs >= sMs) {
        const mins = (eMs - sMs) / 60_000;
        if (mins <= 240) {
          durationSum += mins;
          durationSampleCount += 1;
          continue;
        }
      }
    }
    durationUnavailableCount += 1;
  }

  const scopedFollowUps = followUps.filter((fu) => {
    const linkedCons = consultations.find((c) => c.id === fu.consultationId);
    if (!canSeeBranch(linkedCons?.branchId)) return false;
    if (!matchTargetDoctor(fu.doctorId, fu.doctorName)) return false;
    return inRange(fu.recommendedDate) || inRange(fu.createdAt?.slice(0, 10));
  });
  const followUpTotalCount = scopedFollowUps.length;
  const followUpCompletedOrScheduledCount = scopedFollowUps.filter((fu) =>
    ['Scheduled', 'Completed'].includes(fu.status)
  ).length;
  const followUpCompletionRatePct =
    followUpTotalCount > 0
      ? Math.round((followUpCompletedOrScheduledCount / followUpTotalCount) * 100)
      : 0;

  const pendingLabReviews = diagnosticResults.filter((r) => {
    const ord = diagnosticOrders.find((o) => o.id === r.orderId);
    if (!canSeeBranch(r.orderingBranchId || r.performingBranchId)) return false;
    if (!matchTargetDoctor(ord?.doctorId || r.doctorId, r.doctorName || ord?.doctorName)) {
      return false;
    }
    return r.verificationStatus !== 'Verified';
  }).length;

  const pendingImgReviews = imagingReports.filter((r) => {
    const ord = imagingOrders.find((o) => o.id === r.orderId);
    if (!canSeeBranch(r.orderingBranchId || r.performingBranchId)) return false;
    if (!matchTargetDoctor(ord?.doctorId || r.doctorId, r.doctorName || ord?.doctorName)) {
      return false;
    }
    return r.verificationStatus !== 'Verified';
  }).length;

  const dayMap = new Map<string, { consultationsCount: number; completedAppointmentsCount: number }>();
  for (const cons of scopedConsultations) {
    const cur = dayMap.get(cons.date) || { consultationsCount: 0, completedAppointmentsCount: 0 };
    cur.consultationsCount += 1;
    dayMap.set(cons.date, cur);
  }
  for (const apt of scopedAppointments) {
    if (apt.status === 'Completed') {
      const cur = dayMap.get(apt.date) || { consultationsCount: 0, completedAppointmentsCount: 0 };
      cur.completedAppointmentsCount += 1;
      dayMap.set(apt.date, cur);
    }
  }
  const workloadTrend = Array.from(dayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, counts]) => ({
      date,
      consultationsCount: counts.consultationsCount,
      completedAppointmentsCount: counts.completedAppointmentsCount,
    }));

  return {
    doctorName: actor!.role === 'Doctor' ? actor!.name : targetDoctorName || 'All Doctors',
    branchScope: branchFilter || 'all_authorized',
    startDate,
    endDate,
    consultationsCompleted,
    documentationPending,
    averageConsultationMinutes:
      durationSampleCount > 0 ? Math.round((durationSum / durationSampleCount) * 10) / 10 : null,
    durationSampleCount,
    durationUnavailableCount,
    followUpTotalCount,
    followUpCompletedOrScheduledCount,
    followUpCompletionRatePct,
    pendingResultReviewsCount: pendingLabReviews + pendingImgReviews,
    workloadTrend,
    methodologyDisclaimer:
      'Operational workload metrics summarize consultation throughput and documentation counts only. They are not measures of clinical quality and must never be used to score or rank doctors.',
  };
}
