import {
  AccountStatus,
  AdverseDrugReactionRecord,
  ClinicBranch,
  ClinicalCarePlanRecord,
  ClinicalHandoverDashboardSummary,
  ClinicalHandoverPriority,
  ClinicalHandoverRecord,
  ClinicalHandoverStatus,
  ClinicalHandoverType,
  ClinicWorkflowTask,
  Consultation,
  DiagnosticOrder,
  DiagnosticResultRecord,
  DoctorSetting,
  FollowUpRecommendation,
  HandoverAmendmentRecord,
  HandoverAuditEntry,
  HandoverClarificationEntry,
  HandoverClinicalContextSnapshot,
  HandoverPendingItemRef,
  HandoverSbarContent,
  HandoverStalenessAssessment,
  ImagingOrder,
  ImagingReportRecord,
  Patient,
  PatientAllergyRecord,
  ReceiverAvailabilityResult,
  ShiftHandoverReadinessSummary,
  StaffAttendanceRecord,
  StaffDutySchedule,
  StaffLeaveRequest,
  StaffMember,
  StaffRole,
  WorkflowTaskHistoryEntry,
} from '../types/clinic';
import { canStaffAccessBranch } from './branchIsolation';
import { ACTIVE_TASK_STATUSES } from './workflowTasks';

export interface HandoverActorContext {
  uid: string;
  name: string;
  role?: StaffRole;
  status?: AccountStatus;
  branchId?: string;
  branchIds?: string[];
  department?: string;
  isPatientSession?: boolean;
}

export const CLINICAL_HANDOVER_TYPES: ClinicalHandoverType[] = [
  'Shift-to-Shift',
  'Doctor-to-Doctor',
  'Department-to-Department',
  'Branch Transfer',
  'Temporary Responsibility Transfer',
  'End-of-Day Pending Care',
];

export const RECEPTIONIST_OPERATIONAL_HANDOVER_TYPES: ClinicalHandoverType[] = [
  'Shift-to-Shift',
  'Department-to-Department',
  'End-of-Day Pending Care',
];

export const CLINICAL_HANDOVER_STATUSES: ClinicalHandoverStatus[] = [
  'Draft',
  'Submitted',
  'Awaiting Acknowledgement',
  'Clarification Requested',
  'Acknowledged',
  'In Progress',
  'Completed',
  'Cancelled',
];

export const CLINICAL_HANDOVER_PRIORITIES: ClinicalHandoverPriority[] = [
  'Low',
  'Moderate',
  'High',
  'Urgent',
];

export const CLINICAL_HANDOVER_SAFETY_NOTICE =
  'Handovers store a point-in-time snapshot without altering underlying patient records. Confirm patient identity before reviewing clinical context.';

export const NO_AUTO_DIAGNOSIS_OR_ACK_NOTICE =
  'SmartCare never auto-generates diagnoses, treatment prescriptions, or automatic handover acknowledgements. Receiving staff must explicitly acknowledge responsibility.';

export const STALE_HANDOVER_THRESHOLD_HOURS = 12;

export const ACK_SLA_MINUTES_BY_PRIORITY: Record<ClinicalHandoverPriority, number> = {
  Urgent: 15,
  High: 60,
  Moderate: 180,
  Low: 360,
};

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const trimmed = raw.trimStart();
  const safe = /^[=+\-@]/.test(trimmed) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function formatHandoverReference(
  existingCount: number,
  year: string = new Date().getFullYear().toString()
): string {
  const seq = Math.max(1, existingCount + 1);
  return `HND-${year}-${String(seq).padStart(4, '0')}`;
}

export function computeAcknowledgementDueAt(
  baseIso: string,
  priority: ClinicalHandoverPriority
): string {
  const baseMs = Date.parse(baseIso);
  const startMs = Number.isNaN(baseMs) ? Date.now() : baseMs;
  const minutes = ACK_SLA_MINUTES_BY_PRIORITY[priority] ?? 180;
  return new Date(startMs + minutes * 60_000).toISOString();
}

export function isActiveHandoverStaff(
  actor: HandoverActorContext | null | undefined
): boolean {
  if (!actor || !actor.uid || !actor.role) return false;
  if (actor.isPatientSession) return false;
  if (actor.status && actor.status !== 'active') return false;
  return (
    actor.role === 'Admin' ||
    actor.role === 'Doctor' ||
    actor.role === 'Receptionist' ||
    actor.role === 'Pharmacist' ||
    actor.role === 'Accountant'
  );
}

/**
 * RBAC: Accountant and Patient sessions are strictly blocked from clinical handovers.
 */
export function canActorAccessHandovers(
  actor: HandoverActorContext | null | undefined
): boolean {
  if (!isActiveHandoverStaff(actor) || !actor) return false;
  if (actor.role === 'Accountant') return false;
  return (
    actor.role === 'Admin' ||
    actor.role === 'Doctor' ||
    actor.role === 'Pharmacist' ||
    actor.role === 'Receptionist'
  );
}

export function canActorCreateHandoverType(
  actor: HandoverActorContext | null | undefined,
  handoverType: ClinicalHandoverType,
  operationalOnly: boolean,
  sourceBranchId: string,
  destinationBranchId: string
): { allowed: boolean; reason?: string } {
  if (!canActorAccessHandovers(actor) || !actor) {
    return { allowed: false, reason: 'Role is not authorized to access clinical handovers.' };
  }
  if (!canStaffAccessBranch(actor, sourceBranchId)) {
    return { allowed: false, reason: 'Source branch is outside your assigned branch scope.' };
  }
  if (
    handoverType === 'Branch Transfer' &&
    sourceBranchId !== destinationBranchId &&
    actor.role !== 'Admin' &&
    actor.role !== 'Doctor'
  ) {
    return {
      allowed: false,
      reason: 'Cross-branch clinical transfers may only be initiated by authorized Doctors or Admin.',
    };
  }
  if (actor.role === 'Receptionist') {
    if (!operationalOnly) {
      return {
        allowed: false,
        reason: 'Receptionist handovers are restricted to non-clinical operational handovers.',
      };
    }
    if (!RECEPTIONIST_OPERATIONAL_HANDOVER_TYPES.includes(handoverType)) {
      return {
        allowed: false,
        reason: `Receptionist cannot initiate "${handoverType}" clinical handovers.`,
      };
    }
  }
  if (actor.role === 'Pharmacist' && handoverType === 'Doctor-to-Doctor') {
    return {
      allowed: false,
      reason: 'Only Doctors or Admin may initiate Doctor-to-Doctor handovers.',
    };
  }
  return { allowed: true };
}

export function canActorViewHandover(
  handover: ClinicalHandoverRecord,
  actor: HandoverActorContext | null | undefined
): boolean {
  if (!canActorAccessHandovers(actor) || !actor) return false;

  const canAccessBranch =
    canStaffAccessBranch(actor, handover.sourceBranchId) ||
    canStaffAccessBranch(actor, handover.destinationBranchId);
  if (!canAccessBranch) return false;

  if (actor.role === 'Admin' || actor.role === 'Doctor') {
    return true;
  }

  if (actor.role === 'Receptionist') {
    // Receptionist may only access non-clinical operational handovers
    return handover.operationalOnly === true;
  }

  if (actor.role === 'Pharmacist') {
    return (
      handover.sourceStaffUid === actor.uid ||
      handover.receivingStaffUid === actor.uid ||
      handover.sourceDepartment === 'Pharmacy' ||
      handover.destinationDepartment === 'Pharmacy'
    );
  }

  return false;
}

/**
 * Strips any clinical details if projected to Receptionist (defense-in-depth).
 */
export function sanitizeHandoverForViewer(
  handover: ClinicalHandoverRecord,
  actor: HandoverActorContext | null | undefined
): ClinicalHandoverRecord {
  if (!actor || actor.role !== 'Receptionist') {
    return handover;
  }
  return {
    ...handover,
    confidentialClinicalMasked: true,
    clinicalContextSnapshot: undefined,
    patientReferenceId: undefined,
    patientReferenceCode: handover.patientReferenceCode ? '[Restricted]' : undefined,
    sbar: {
      situation: handover.operationalOnly
        ? handover.sbar.situation
        : '[Clinical details restricted to clinical staff]',
      background: handover.operationalOnly ? handover.sbar.background : '',
      assessment: '',
      recommendation: handover.operationalOnly
        ? handover.sbar.recommendation
        : '[Clinical recommendations restricted]',
    },
  };
}

export function filterHandoversForActor(
  handovers: ClinicalHandoverRecord[],
  actor: HandoverActorContext | null | undefined
): ClinicalHandoverRecord[] {
  return handovers
    .filter((h) => canActorViewHandover(h, actor))
    .map((h) => sanitizeHandoverForViewer(h, actor));
}

/**
 * Patient Identity Confirmation gate:
 * When a handover references a patient, require confirming patient code (e.g., PT-2026-001 / SC-...)
 * or permanent patient ID before exposing clinical context in the UI workspace.
 */
export function verifyHandoverPatientIdentity(params: {
  handover: ClinicalHandoverRecord;
  enteredIdentifier: string;
  patient?: Patient | null;
  actor: HandoverActorContext;
  nowIso?: string;
}): { updated?: ClinicalHandoverRecord; verified: boolean; error?: string } {
  const { handover, enteredIdentifier, patient, actor } = params;
  if (!canActorViewHandover(handover, actor)) {
    return { verified: false, error: 'Unauthorized to access this handover.' };
  }
  if (!handover.patientReferenceId && !handover.patientReferenceCode) {
    return { verified: true, updated: handover };
  }
  const normalizedInput = enteredIdentifier.trim().toUpperCase();
  if (!normalizedInput) {
    return { verified: false, error: 'Enter patient ID or patient code to confirm identity.' };
  }

  const validCandidates = [
    handover.patientReferenceCode,
    handover.patientReferenceId,
    patient?.patientId,
    patient?.id,
  ]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map((v) => v.trim().toUpperCase());

  if (!validCandidates.includes(normalizedInput)) {
    return {
      verified: false,
      error: 'Entered identifier does not match the patient attached to this handover.',
    };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const auditEntry: HandoverAuditEntry = {
    id: makeId('hndaud'),
    action: 'PatientIdentityConfirmed',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role!,
    timestamp: nowIso,
    details: `Confirmed patient identity (${normalizedInput}) prior to viewing clinical context.`,
  };

  return {
    verified: true,
    updated: {
      ...handover,
      patientIdentityConfirmation: {
        verified: true,
        confirmedByUid: actor.uid,
        confirmedByName: actor.name,
        confirmedAt: nowIso,
        matchedIdentifier: normalizedInput,
      },
      auditHistory: [...handover.auditHistory, auditEntry],
      updatedAt: nowIso,
      updatedByUid: actor.uid,
    },
  };
}

/**
 * Builds a read-only point-in-time clinical context snapshot from existing records.
 * Source records (visits, allergies, ADRs, lab/radiology, care plans, follow-ups) remain strictly read-only.
 */
export function buildReadOnlyPatientClinicalSnapshot(params: {
  patient: Patient;
  consultations: Consultation[];
  allergies: PatientAllergyRecord[];
  adrs: AdverseDrugReactionRecord[];
  diagnosticOrders: DiagnosticOrder[];
  diagnosticResults: DiagnosticResultRecord[];
  imagingOrders: ImagingOrder[];
  imagingReports: ImagingReportRecord[];
  carePlans: ClinicalCarePlanRecord[];
  followUps: FollowUpRecommendation[];
  workflowTasks: ClinicWorkflowTask[];
  nowIso?: string;
}): HandoverClinicalContextSnapshot {
  const nowIso = params.nowIso || new Date().toISOString();
  const pid = params.patient.id;

  const patientVisits = params.consultations
    .filter((c) => c.patientId === pid)
    .sort((a, b) => (b.updatedAt || b.createdAt || b.date).localeCompare(a.updatedAt || a.createdAt || a.date));
  const latestVisit = patientVisits[0];

  const activeAllergies = params.allergies.filter(
    (a) =>
      a.patientId === pid &&
      a.status !== 'Ruled Out' &&
      a.status !== 'Resolved or Inactive'
  );
  const activeAdrs = params.adrs.filter(
    (r) =>
      r.patientId === pid &&
      r.resolutionStatus !== 'Not Confirmed' &&
      r.resolutionStatus !== 'Closed'
  );

  const allergiesSummary: string[] = [
    ...activeAllergies.map((a) => `${a.substance} (${a.severity}, ${a.status})`),
    ...activeAdrs.map((r) => `ADR: ${r.suspectedMedicine} (${r.severity}, ${r.resolutionStatus})`),
  ];
  if (allergiesSummary.length === 0 && params.patient.allergies?.length > 0) {
    allergiesSummary.push(...params.patient.allergies.map((s) => `Chart Allergy: ${s}`));
  }

  const clinicalAlerts: string[] = [];
  if (activeAllergies.some((a) => a.severity === 'Severe')) {
    clinicalAlerts.push('Severe verified/reported allergy on record — review before medication actions.');
  }
  if (activeAdrs.some((r) => r.severity === 'Severe' || r.severity === 'Life-Threatening')) {
    clinicalAlerts.push('Severe/Life-threatening ADR alert on file.');
  }

  const latestVitalsSummary = latestVisit?.vitals
    ? `BP ${latestVisit.vitals.bloodPressure}, Pulse ${latestVisit.vitals.pulse} bpm, Temp ${latestVisit.vitals.temperature}F, SpO2 ${latestVisit.vitals.spo2}%, Wt ${latestVisit.vitals.weight}kg`
    : undefined;
  const latestVitalsRecordedAt = latestVisit?.updatedAt || latestVisit?.createdAt || latestVisit?.date;

  const pendingLabs = params.diagnosticOrders.filter(
    (o) =>
      o.patientId === pid &&
      o.status !== 'Cancelled' &&
      o.status !== 'Completed' &&
      o.status !== 'Verified'
  );
  const pendingLabReports = params.diagnosticResults.filter(
    (r) =>
      r.patientId === pid &&
      r.verificationStatus !== 'Verified'
  );
  if (
    params.diagnosticResults.some(
      (r) => r.patientId === pid && r.isCritical && r.criticalAckStatus !== 'Acknowledged'
    )
  ) {
    clinicalAlerts.push('Unacknowledged critical lab result present.');
  }

  const pendingImaging = params.imagingOrders.filter(
    (o) =>
      o.patientId === pid &&
      o.status !== 'Cancelled' &&
      o.status !== 'Report Verified' &&
      o.status !== 'Released to Patient'
  );
  const pendingImagingReports = params.imagingReports.filter(
    (r) => r.patientId === pid && r.verificationStatus !== 'Verified'
  );

  const pendingInvestigationsSummary = [
    ...pendingLabs.map((o) => `Lab ${o.orderNumber}: ${o.tests.map((i) => i.testName).join(', ')} (${o.status})`),
    ...pendingImaging.map((o) => `Radiology ${o.orderNumber}: ${o.studies.map((i) => i.testName).join(', ')} (${o.status})`),
  ];

  const pendingReportsReviewSummary = [
    ...pendingLabReports.map((r) => `Lab Result ${r.reportNumber} (${r.verificationStatus})`),
    ...pendingImagingReports.map((r) => `Imaging Report ${r.reportNumber}: ${r.studySummary} (${r.verificationStatus})`),
  ];

  const activeCarePlans = params.carePlans.filter(
    (cp) =>
      cp.patientId === pid &&
      cp.status === 'Active'
  );
  const activeCarePlansSummary = activeCarePlans.map(
    (cp) => `${cp.carePlanNumber}: ${cp.careInstructions} (${cp.status})`
  );

  const pendingFollowUps = params.followUps.filter(
    (f) => f.patientId === pid && (f.status === 'Pending' || f.status === 'Scheduled' || f.status === 'Overdue')
  );
  const followUpRequirementsSummary = pendingFollowUps.map(
    (f) => `${f.recommendedDate} (${f.department}): ${f.reason} [${f.status}]`
  );

  const openPatientTasks = params.workflowTasks.filter(
    (t) => t.relatedPatientId === pid && ACTIVE_TASK_STATUSES.has(t.status)
  );
  const outstandingClinicalTasksSummary = openPatientTasks.map(
    (t) => `${t.taskReference}: ${t.title} [${t.status}]`
  );

  const maxTimestamp = (items: Array<string | undefined>) =>
    items.filter((v): v is string => Boolean(v)).sort().reverse()[0];

  return {
    capturedAt: nowIso,
    clinicalAlerts,
    allergiesSummary,
    latestVitalsSummary,
    latestVitalsRecordedAt,
    pendingInvestigationsSummary,
    pendingReportsReviewSummary,
    activeCarePlansSummary,
    followUpRequirementsSummary,
    outstandingClinicalTasksSummary,
    sourceTimestamps: {
      consultationUpdatedAt: latestVisit?.updatedAt || latestVisit?.createdAt,
      vitalsRecordedAt: latestVitalsRecordedAt,
      allergyUpdatedAt: maxTimestamp([
        ...activeAllergies.map((a) => a.updatedAt),
        ...activeAdrs.map((r) => r.updatedAt),
      ]),
      labUpdatedAt: maxTimestamp(pendingLabReports.map((r) => r.updatedAt)),
      radiologyUpdatedAt: maxTimestamp(pendingImagingReports.map((r) => r.updatedAt)),
      carePlanUpdatedAt: maxTimestamp(activeCarePlans.map((c) => c.updatedAt)),
    },
    readOnlySourceNotice: true,
  };
}

/**
 * Compares the handover's point-in-time snapshot against current live clinical records
 * and checks elapsed snapshot age to highlight stale/outdated clinical context.
 */
export function evaluateHandoverStaleness(params: {
  handover: ClinicalHandoverRecord;
  consultations?: Consultation[];
  allergies?: PatientAllergyRecord[];
  adrs?: AdverseDrugReactionRecord[];
  diagnosticResults?: DiagnosticResultRecord[];
  imagingReports?: ImagingReportRecord[];
  carePlans?: ClinicalCarePlanRecord[];
  nowIso?: string;
  staleThresholdHours?: number;
}): HandoverStalenessAssessment {
  const { handover } = params;
  const snapshot = handover.clinicalContextSnapshot;
  const thresholdHours = params.staleThresholdHours ?? STALE_HANDOVER_THRESHOLD_HOURS;
  const nowMs = Date.parse(params.nowIso || new Date().toISOString()) || Date.now();

  if (!snapshot) {
    return {
      isStale: false,
      reasons: [],
      snapshotAgeHours: 0,
      liveVsSnapshotDifferences: [],
    };
  }

  const capturedMs = Date.parse(snapshot.capturedAt);
  const ageHours = Number.isNaN(capturedMs)
    ? 0
    : Math.max(0, Math.round(((nowMs - capturedMs) / 3_600_000) * 10) / 10);

  const reasons: string[] = [];
  const diffs: string[] = [];

  if (
    handover.status !== 'Completed' &&
    handover.status !== 'Cancelled' &&
    ageHours >= thresholdHours
  ) {
    reasons.push(`Snapshot is ${ageHours}h old (exceeds ${thresholdHours}h clinical freshness window).`);
  }

  const pid = handover.patientReferenceId;
  if (pid) {
    const latestVisit = (params.consultations || [])
      .filter((c) => c.patientId === pid)
      .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''))[0];
    const liveVisitTs = latestVisit?.updatedAt || latestVisit?.createdAt;
    if (liveVisitTs && liveVisitTs > snapshot.capturedAt) {
      reasons.push('A newer consultation or vitals recording was saved after this snapshot.');
      diffs.push(
        `Live vitals updated at ${liveVisitTs} (snapshot captured ${snapshot.capturedAt}).`
      );
    }

    const newerAllergies = (params.allergies || []).filter(
      (a) => a.patientId === pid && a.updatedAt > snapshot.capturedAt
    );
    const newerAdrs = (params.adrs || []).filter(
      (r) => r.patientId === pid && r.updatedAt > snapshot.capturedAt
    );
    if (newerAllergies.length > 0 || newerAdrs.length > 0) {
      reasons.push('Allergy or ADR records changed after handover snapshot creation.');
      diffs.push(
        `${newerAllergies.length + newerAdrs.length} allergy/ADR update(s) recorded since snapshot.`
      );
    }

    const newerLabResults = (params.diagnosticResults || []).filter(
      (r) => r.patientId === pid && r.updatedAt > snapshot.capturedAt
    );
    if (newerLabResults.length > 0) {
      reasons.push('Laboratory result status updated since handover snapshot creation.');
      diffs.push(`${newerLabResults.length} lab result update(s) since snapshot.`);
    }

    const newerRadiology = (params.imagingReports || []).filter(
      (r) => r.patientId === pid && r.updatedAt > snapshot.capturedAt
    );
    if (newerRadiology.length > 0) {
      reasons.push('Radiology report updated since handover snapshot creation.');
      diffs.push(`${newerRadiology.length} radiology report update(s) since snapshot.`);
    }

    const newerCarePlans = (params.carePlans || []).filter(
      (c) => c.patientId === pid && c.updatedAt > snapshot.capturedAt
    );
    if (newerCarePlans.length > 0) {
      reasons.push('Care plan modified since handover snapshot creation.');
      diffs.push(`${newerCarePlans.length} care plan update(s) since snapshot.`);
    }
  }

  return {
    isStale: reasons.length > 0,
    reasons,
    snapshotAgeHours: ageHours,
    liveVsSnapshotDifferences: diffs,
  };
}

/**
 * Aggregates existing transferable pending tasks/investigations/follow-ups without creating duplicates.
 * Blocks Completed or Cancelled workflow tasks.
 */
export function getAttachablePendingItems(params: {
  actor: HandoverActorContext | null | undefined;
  branchId: string;
  patientId?: string;
  workflowTasks: ClinicWorkflowTask[];
  diagnosticResults?: DiagnosticResultRecord[];
  imagingReports?: ImagingReportRecord[];
  followUps?: FollowUpRecommendation[];
  consultations?: Consultation[];
  existingAttached?: HandoverPendingItemRef[];
}): HandoverPendingItemRef[] {
  if (!canActorAccessHandovers(params.actor)) return [];
  const alreadyAttachedKeys = new Set(
    (params.existingAttached || []).map((a) => `${a.sourceCollection}:${a.sourceRecordId}`)
  );

  const candidates: HandoverPendingItemRef[] = [];

  for (const task of params.workflowTasks) {
    if (!ACTIVE_TASK_STATUSES.has(task.status)) continue;
    if (task.branchId !== params.branchId) continue;
    if (params.patientId && task.relatedPatientId && task.relatedPatientId !== params.patientId) continue;
    const key = `workflowTasks:${task.id}`;
    if (alreadyAttachedKeys.has(key)) continue;
    candidates.push({
      id: `att_task_${task.id}`,
      itemKind: 'workflow_task',
      sourceCollection: 'workflowTasks',
      sourceRecordId: task.id,
      referenceCode: task.taskReference,
      title: task.title,
      statusAtAttachment: task.status,
      currentResponsibleUid: task.assignedToUid,
      currentResponsibleName: task.assignedToName,
      currentResponsibleRole: task.assignedToRole,
      dueDate: task.dueDate,
      transferredOwnership: false,
    });
  }

  if (params.actor?.role !== 'Receptionist') {
    for (const res of params.diagnosticResults || []) {
      if (res.verificationStatus === 'Verified') continue;
      if (res.orderingBranchId && res.orderingBranchId !== params.branchId) continue;
      if (params.patientId && res.patientId !== params.patientId) continue;
      const key = `diagnosticResults:${res.id}`;
      if (alreadyAttachedKeys.has(key)) continue;
      candidates.push({
        id: `att_lab_${res.id}`,
        itemKind: 'lab_review',
        sourceCollection: 'diagnosticResults',
        sourceRecordId: res.id,
        referenceCode: res.reportNumber,
        title: `Pending Lab Review: Report ${res.reportNumber}`,
        statusAtAttachment: res.verificationStatus,
        currentResponsibleUid: res.enteredByUid,
        currentResponsibleName: res.enteredByName,
        transferredOwnership: false,
      });
    }

    for (const rep of params.imagingReports || []) {
      if (rep.verificationStatus === 'Verified') continue;
      if (rep.orderingBranchId && rep.orderingBranchId !== params.branchId) continue;
      if (params.patientId && rep.patientId !== params.patientId) continue;
      const key = `imagingReports:${rep.id}`;
      if (alreadyAttachedKeys.has(key)) continue;
      candidates.push({
        id: `att_rad_${rep.id}`,
        itemKind: 'radiology_review',
        sourceCollection: 'imagingReports',
        sourceRecordId: rep.id,
        referenceCode: rep.reportNumber,
        title: `Pending Radiology Review: ${rep.studySummary} (${rep.bodyRegion})`,
        statusAtAttachment: rep.verificationStatus,
        currentResponsibleUid: rep.authoredByUid,
        currentResponsibleName: rep.authoredByName,
        transferredOwnership: false,
      });
    }

    for (const fu of params.followUps || []) {
      if (fu.status === 'Completed' || fu.status === 'Cancelled') continue;
      if (params.patientId && fu.patientId !== params.patientId) continue;
      const key = `followUps:${fu.id}`;
      if (alreadyAttachedKeys.has(key)) continue;
      candidates.push({
        id: `att_fu_${fu.id}`,
        itemKind: 'follow_up',
        sourceCollection: 'followUps',
        sourceRecordId: fu.id,
        referenceCode: `FU-${fu.recommendedDate}`,
        title: `Follow-Up (${fu.department}): ${fu.reason}`,
        statusAtAttachment: fu.status,
        currentResponsibleUid: fu.doctorId,
        currentResponsibleName: fu.doctorName,
        dueDate: fu.recommendedDate,
        transferredOwnership: false,
      });
    }

    for (const visit of params.consultations || []) {
      if (visit.prescriptionStatus !== 'Draft') continue;
      if (visit.branchId && visit.branchId !== params.branchId) continue;
      if (params.patientId && visit.patientId !== params.patientId) continue;
      const key = `visits:${visit.id}`;
      if (alreadyAttachedKeys.has(key)) continue;
      candidates.push({
        id: `att_rx_${visit.id}`,
        itemKind: 'prescription_review',
        sourceCollection: 'visits',
        sourceRecordId: visit.id,
        referenceCode: `VST-${visit.date}`,
        title: `Draft Prescription / Consultation Review (${visit.diagnosis || 'Pending Diagnosis'})`,
        statusAtAttachment: visit.prescriptionStatus,
        currentResponsibleUid: visit.doctorId,
        currentResponsibleName: visit.doctorName,
        transferredOwnership: false,
      });
    }
  }

  return candidates;
}

/**
 * Validates and deduplicates pending task attachments.
 * Blocks attaching Completed/Cancelled workflowTasks and avoids duplicate attachments.
 */
export function validateAndDeduplicateAttachedTasks(params: {
  selectedItems: HandoverPendingItemRef[];
  workflowTasks: ClinicWorkflowTask[];
}): { valid: boolean; items: HandoverPendingItemRef[]; error?: string } {
  const seen = new Set<string>();
  const deduped: HandoverPendingItemRef[] = [];

  for (const item of params.selectedItems) {
    const key = `${item.sourceCollection}:${item.sourceRecordId}`;
    if (seen.has(key)) continue;
    seen.add(key);

    if (item.sourceCollection === 'workflowTasks') {
      const liveTask = params.workflowTasks.find((t) => t.id === item.sourceRecordId);
      if (liveTask && (liveTask.status === 'Completed' || liveTask.status === 'Cancelled')) {
        return {
          valid: false,
          items: [],
          error: `Cannot attach already ${liveTask.status} task ${liveTask.taskReference}.`,
        };
      }
      deduped.push({
        ...item,
        statusAtAttachment: liveTask ? liveTask.status : item.statusAtAttachment,
      });
    } else {
      deduped.push(item);
    }
  }

  return { valid: true, items: deduped };
}

/**
 * Transfers attached ClinicWorkflowTask ownership to the receiving staff member
 * without duplicating tasks, preserving original history & previousAssigneeUids.
 */
export function prepareTaskOwnershipTransfers(params: {
  handover: ClinicalHandoverRecord;
  workflowTasks: ClinicWorkflowTask[];
  actor: HandoverActorContext;
  nowIso?: string;
}): {
  updatedHandover: ClinicalHandoverRecord;
  updatedTasks: ClinicWorkflowTask[];
  auditNote: string;
} {
  const nowIso = params.nowIso || new Date().toISOString();
  const updatedTasks: ClinicWorkflowTask[] = [];
  const nextAttached: HandoverPendingItemRef[] = [];
  let transferredCount = 0;

  for (const item of params.handover.attachedTasks) {
    if (item.sourceCollection === 'workflowTasks') {
      const liveTask = params.workflowTasks.find((t) => t.id === item.sourceRecordId);
      if (liveTask && ACTIVE_TASK_STATUSES.has(liveTask.status)) {
        const previousAssignees = Array.from(
          new Set([
            ...(liveTask.previousAssigneeUids || []),
            ...(liveTask.assignedToUid && liveTask.assignedToUid !== params.handover.receivingStaffUid
              ? [liveTask.assignedToUid]
              : []),
          ])
        );

        const historyEntry: WorkflowTaskHistoryEntry = {
          id: makeId('tsk_hnd'),
          action: 'Task Reassigned',
          previousStatus: liveTask.status,
          newStatus: liveTask.status === 'Open' ? 'Assigned' : liveTask.status,
          previousAssigneeUid: liveTask.assignedToUid,
          newAssigneeUid: params.handover.receivingStaffUid,
          performedByUid: params.actor.uid,
          performedByName: params.actor.name,
          performedByRole: params.actor.role!,
          performedAt: nowIso,
          reason: `Clinical Handover ${params.handover.handoverReference} acknowledged`,
          notes: `Responsibility transferred from ${params.handover.sourceStaffName} to ${params.handover.receivingStaffName}.`,
        };

        updatedTasks.push({
          ...liveTask,
          status: liveTask.status === 'Open' ? 'Assigned' : liveTask.status,
          assignedToUid: params.handover.receivingStaffUid,
          assignedToName: params.handover.receivingStaffName,
          assignedToRole: params.handover.receivingStaffRole,
          assignedByUid: params.actor.uid,
          assignedByName: params.actor.name,
          assignedAt: nowIso,
          previousAssigneeUids: previousAssignees,
          updatedAt: nowIso,
          updatedByUid: params.actor.uid,
          history: [...(liveTask.history || []), historyEntry],
        });

        transferredCount += 1;
        nextAttached.push({
          ...item,
          currentResponsibleUid: params.handover.receivingStaffUid,
          currentResponsibleName: params.handover.receivingStaffName,
          currentResponsibleRole: params.handover.receivingStaffRole,
          transferredOwnership: true,
          transferredAt: nowIso,
        });
        continue;
      }
    }

    nextAttached.push({
      ...item,
      currentResponsibleUid: params.handover.receivingStaffUid,
      currentResponsibleName: params.handover.receivingStaffName,
      currentResponsibleRole: params.handover.receivingStaffRole,
      transferredOwnership: true,
      transferredAt: nowIso,
    });
  }

  const auditNote =
    transferredCount > 0
      ? `Transferred ownership of ${transferredCount} active workflow task(s) to ${params.handover.receivingStaffName}.`
      : `Transferred continuity responsibility for ${nextAttached.length} attached item(s) to ${params.handover.receivingStaffName}.`;

  return {
    updatedTasks,
    auditNote,
    updatedHandover: {
      ...params.handover,
      attachedTasks: nextAttached,
      auditHistory:
        nextAttached.length > 0
          ? [
              ...params.handover.auditHistory,
              {
                id: makeId('hndaud'),
                action: 'TaskOwnershipTransferred',
                actorUid: params.actor.uid,
                actorName: params.actor.name,
                actorRole: actorRoleSafe(params.actor),
                timestamp: nowIso,
                details: auditNote,
              },
            ]
          : params.handover.auditHistory,
    },
  };
}

function actorRoleSafe(actor: HandoverActorContext): StaffRole {
  return actor.role || 'Doctor';
}

export function createClinicalHandoverRecord(params: {
  actor: HandoverActorContext;
  handoverType: ClinicalHandoverType;
  operationalOnly: boolean;
  sourceBranchId: string;
  destinationBranchId: string;
  sourceDepartment: string;
  destinationDepartment: string;
  shiftLabel?: string;
  handoverDate: string;
  handoverTime: string;
  priority: ClinicalHandoverPriority;
  receivingStaffUid: string;
  receivingStaffName: string;
  receivingStaffRole: StaffRole;
  patientReferenceId?: string;
  patientReferenceCode?: string;
  sbar: HandoverSbarContent;
  clinicalContextSnapshot?: HandoverClinicalContextSnapshot;
  attachedTasks: HandoverPendingItemRef[];
  workflowTasks: ClinicWorkflowTask[];
  submitImmediately: boolean;
  existingHandoversCount: number;
  nowIso?: string;
}): { record?: ClinicalHandoverRecord; error?: string } {
  const { actor } = params;
  const authCheck = canActorCreateHandoverType(
    actor,
    params.handoverType,
    params.operationalOnly,
    params.sourceBranchId,
    params.destinationBranchId
  );
  if (!authCheck.allowed) {
    return { error: authCheck.reason };
  }
  if (!params.receivingStaffUid || params.receivingStaffUid === actor.uid) {
    return { error: 'Please select a different receiving staff member for handover.' };
  }
  if (!params.sbar.situation.trim() || params.sbar.situation.trim().length < 3) {
    return { error: 'Situation summary is required (at least 3 characters).' };
  }
  if (!params.sbar.recommendation.trim() || params.sbar.recommendation.trim().length < 3) {
    return { error: 'Recommendation / pending follow-up actions are required.' };
  }

  const taskCheck = validateAndDeduplicateAttachedTasks({
    selectedItems: params.attachedTasks,
    workflowTasks: params.workflowTasks,
  });
  if (!taskCheck.valid) {
    return { error: taskCheck.error };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const year = (params.handoverDate || nowIso.slice(0, 10)).slice(0, 4);
  const handoverReference = formatHandoverReference(params.existingHandoversCount, year);
  const initialStatus: ClinicalHandoverStatus = params.submitImmediately
    ? 'Awaiting Acknowledgement'
    : 'Draft';

  const cleanSnapshot =
    actor.role === 'Receptionist' || params.operationalOnly
      ? undefined
      : params.clinicalContextSnapshot;

  const auditHistory: HandoverAuditEntry[] = [
    {
      id: makeId('hndaud'),
      action: 'Created',
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actorRoleSafe(actor),
      timestamp: nowIso,
      details: `Created ${params.handoverType} handover ${handoverReference} to ${params.receivingStaffName} (${params.receivingStaffRole}).`,
    },
  ];

  if (params.submitImmediately) {
    auditHistory.push({
      id: makeId('hndaud'),
      action: 'Submitted',
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actorRoleSafe(actor),
      timestamp: nowIso,
      details: `Submitted ${handoverReference} for explicit receiving-staff acknowledgement.`,
    });
  }

  const cleanSbar: HandoverSbarContent = {
    situation: params.sbar.situation.trim(),
    background: params.sbar.background.trim(),
    assessment: actor.role === 'Receptionist' || params.operationalOnly ? '' : params.sbar.assessment.trim(),
    recommendation: params.sbar.recommendation.trim(),
  };

  const record: ClinicalHandoverRecord = {
    id: makeId('hnd'),
    handoverReference,
    handoverType: params.handoverType,
    operationalOnly: actor.role === 'Receptionist' ? true : Boolean(params.operationalOnly),
    branchId: params.sourceBranchId,
    sourceBranchId: params.sourceBranchId,
    destinationBranchId: params.destinationBranchId,
    sourceDepartment: params.sourceDepartment.trim(),
    destinationDepartment: params.destinationDepartment.trim(),
    shiftLabel: params.shiftLabel?.trim() || undefined,
    handoverDate: params.handoverDate,
    handoverTime: params.handoverTime,
    acknowledgementDueAt: computeAcknowledgementDueAt(nowIso, params.priority),
    priority: params.priority,
    status: initialStatus,
    sourceStaffUid: actor.uid,
    sourceStaffName: actor.name,
    sourceStaffRole: actorRoleSafe(actor),
    receivingStaffUid: params.receivingStaffUid,
    receivingStaffName: params.receivingStaffName,
    receivingStaffRole: params.receivingStaffRole,
    patientReferenceId:
      actor.role === 'Receptionist' || params.operationalOnly ? undefined : params.patientReferenceId,
    patientReferenceCode:
      actor.role === 'Receptionist' || params.operationalOnly ? undefined : params.patientReferenceCode,
    patientIdentityConfirmation:
      params.patientReferenceId && !(actor.role === 'Receptionist' || params.operationalOnly)
        ? { verified: false }
        : undefined,
    sbar: cleanSbar,
    clinicalContextSnapshot: cleanSnapshot,
    attachedTasks: taskCheck.items,
    clarifications: [],
    amendments: [],
    versionNumber: 1,
    isAmended: false,
    lockedAfterAcknowledgement: false,
    submittedSnapshot: params.submitImmediately
      ? {
          handoverType: params.handoverType,
          priority: params.priority,
          sourceBranchId: params.sourceBranchId,
          destinationBranchId: params.destinationBranchId,
          sourceDepartment: params.sourceDepartment.trim(),
          destinationDepartment: params.destinationDepartment.trim(),
          receivingStaffUid: params.receivingStaffUid,
          receivingStaffName: params.receivingStaffName,
          receivingStaffRole: params.receivingStaffRole,
          patientReferenceId: params.patientReferenceId,
          patientReferenceCode: params.patientReferenceCode,
          sbar: cleanSbar,
          clinicalContext: cleanSnapshot,
          submittedAt: nowIso,
          submittedByUid: actor.uid,
          submittedByName: actor.name,
          submittedByRole: actorRoleSafe(actor),
        }
      : undefined,
    escalated: false,
    safetyBoundaryNotice: true,
    noAutoDiagnosisOrAckNotice: true,
    createdByUid: actor.uid,
    createdByName: actor.name,
    createdByRole: actorRoleSafe(actor),
    updatedByUid: actor.uid,
    createdAt: nowIso,
    updatedAt: nowIso,
    auditHistory,
  };

  return { record };
}

export function editClinicalHandoverBeforeAck(params: {
  handover: ClinicalHandoverRecord;
  actor: HandoverActorContext;
  sbar: HandoverSbarContent;
  priority?: ClinicalHandoverPriority;
  attachedTasks?: HandoverPendingItemRef[];
  workflowTasks: ClinicWorkflowTask[];
  submitNow?: boolean;
  nowIso?: string;
}): { updated?: ClinicalHandoverRecord; error?: string } {
  const { handover, actor } = params;
  if (!canActorViewHandover(handover, actor)) {
    return { error: 'Unauthorized to edit this handover.' };
  }
  if (handover.lockedAfterAcknowledgement || handover.status === 'Acknowledged' || handover.status === 'In Progress' || handover.status === 'Completed' || handover.status === 'Cancelled') {
    return { error: 'Handover is locked after acknowledgement. Use a versioned amendment with reason.' };
  }
  if (actor.uid !== handover.sourceStaffUid && actor.uid !== handover.createdByUid && actor.role !== 'Admin') {
    return { error: 'Only the handover creator/source clinician or Admin may edit pre-acknowledgement details.' };
  }

  const nextTasksInput = params.attachedTasks ?? handover.attachedTasks;
  const taskCheck = validateAndDeduplicateAttachedTasks({
    selectedItems: nextTasksInput,
    workflowTasks: params.workflowTasks,
  });
  if (!taskCheck.valid) {
    return { error: taskCheck.error };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nextPriority = params.priority || handover.priority;
  const nextSbar: HandoverSbarContent = {
    situation: params.sbar.situation.trim(),
    background: params.sbar.background.trim(),
    assessment: handover.operationalOnly ? '' : params.sbar.assessment.trim(),
    recommendation: params.sbar.recommendation.trim(),
  };

  if (!nextSbar.situation || !nextSbar.recommendation) {
    return { error: 'Situation and Recommendation are required.' };
  }

  const shouldSubmit = Boolean(params.submitNow) && handover.status === 'Draft';
  const nextStatus: ClinicalHandoverStatus = shouldSubmit ? 'Awaiting Acknowledgement' : handover.status;

  const auditEntry: HandoverAuditEntry = {
    id: makeId('hndaud'),
    action: shouldSubmit ? 'Submitted' : 'DraftUpdated',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actorRoleSafe(actor),
    timestamp: nowIso,
    details: shouldSubmit
      ? `Submitted ${handover.handoverReference} for receiving-staff acknowledgement.`
      : `Updated pre-acknowledgement handover content.`,
  };

  const submittedSnapshot =
    handover.submittedSnapshot ||
    (shouldSubmit
      ? {
          handoverType: handover.handoverType,
          priority: nextPriority,
          sourceBranchId: handover.sourceBranchId,
          destinationBranchId: handover.destinationBranchId,
          sourceDepartment: handover.sourceDepartment,
          destinationDepartment: handover.destinationDepartment,
          receivingStaffUid: handover.receivingStaffUid,
          receivingStaffName: handover.receivingStaffName,
          receivingStaffRole: handover.receivingStaffRole,
          patientReferenceId: handover.patientReferenceId,
          patientReferenceCode: handover.patientReferenceCode,
          sbar: nextSbar,
          clinicalContext: handover.clinicalContextSnapshot,
          submittedAt: nowIso,
          submittedByUid: actor.uid,
          submittedByName: actor.name,
          submittedByRole: actorRoleSafe(actor),
        }
      : undefined);

  return {
    updated: {
      ...handover,
      priority: nextPriority,
      sbar: nextSbar,
      attachedTasks: taskCheck.items,
      status: nextStatus,
      submittedSnapshot,
      acknowledgementDueAt: shouldSubmit
        ? computeAcknowledgementDueAt(nowIso, nextPriority)
        : handover.acknowledgementDueAt,
      updatedByUid: actor.uid,
      updatedAt: nowIso,
      auditHistory: [...handover.auditHistory, auditEntry],
    },
  };
}

/**
 * Explicit handover acknowledgement: ONLY the assigned receiving staff member can acknowledge.
 * Never auto-acknowledged by sender, third party, or automation.
 */
export function acknowledgeClinicalHandover(params: {
  handover: ClinicalHandoverRecord;
  actor: HandoverActorContext;
  acknowledgementNotes?: string;
  workflowTasks: ClinicWorkflowTask[];
  nowIso?: string;
}): {
  updatedHandover?: ClinicalHandoverRecord;
  updatedTasks: ClinicWorkflowTask[];
  error?: string;
} {
  const { handover, actor } = params;
  if (!canActorViewHandover(handover, actor)) {
    return { updatedTasks: [], error: 'Unauthorized to access this handover.' };
  }
  if (actor.uid !== handover.receivingStaffUid) {
    return {
      updatedTasks: [],
      error: 'Only the assigned receiving staff member may explicitly acknowledge this handover.',
    };
  }
  if (
    handover.status !== 'Submitted' &&
    handover.status !== 'Awaiting Acknowledgement' &&
    handover.status !== 'Clarification Requested'
  ) {
    return {
      updatedTasks: [],
      error: `Handover cannot be acknowledged from status "${handover.status}".`,
    };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const notes = params.acknowledgementNotes?.trim() || 'Responsibility explicitly acknowledged.';

  const ackAudit: HandoverAuditEntry = {
    id: makeId('hndaud'),
    action: 'Acknowledged',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actorRoleSafe(actor),
    timestamp: nowIso,
    details: `Explicitly acknowledged by receiving staff ${actor.name} (${actor.role}): ${notes}`,
  };

  const baseAcknowledged: ClinicalHandoverRecord = {
    ...handover,
    status: 'Acknowledged',
    lockedAfterAcknowledgement: true,
    acknowledgedByUid: actor.uid,
    acknowledgedByName: actor.name,
    acknowledgedByRole: actorRoleSafe(actor),
    acknowledgedAt: nowIso,
    acknowledgementNotes: notes,
    updatedByUid: actor.uid,
    updatedAt: nowIso,
    auditHistory: [...handover.auditHistory, ackAudit],
  };

  const transferred = prepareTaskOwnershipTransfers({
    handover: baseAcknowledged,
    workflowTasks: params.workflowTasks,
    actor,
    nowIso,
  });

  return {
    updatedHandover: transferred.updatedHandover,
    updatedTasks: transferred.updatedTasks,
  };
}

export function requestHandoverClarification(params: {
  handover: ClinicalHandoverRecord;
  actor: HandoverActorContext;
  question: string;
  nowIso?: string;
}): { updated?: ClinicalHandoverRecord; error?: string } {
  const { handover, actor } = params;
  if (!canActorViewHandover(handover, actor)) {
    return { error: 'Unauthorized to request clarification.' };
  }
  if (actor.uid !== handover.receivingStaffUid && actor.role !== 'Admin') {
    return { error: 'Only the receiving staff member (or Admin) may request handover clarification.' };
  }
  if (handover.status !== 'Submitted' && handover.status !== 'Awaiting Acknowledgement') {
    return { error: `Clarification can only be requested when awaiting acknowledgement (current: ${handover.status}).` };
  }
  const cleanQuestion = params.question.trim();
  if (cleanQuestion.length < 3) {
    return { error: 'Enter a clear clarification question (at least 3 characters).' };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const entry: HandoverClarificationEntry = {
    id: makeId('hndclr'),
    requestedByUid: actor.uid,
    requestedByName: actor.name,
    requestedByRole: actorRoleSafe(actor),
    requestedAt: nowIso,
    question: cleanQuestion,
  };

  return {
    updated: {
      ...handover,
      status: 'Clarification Requested',
      clarifications: [...handover.clarifications, entry],
      updatedByUid: actor.uid,
      updatedAt: nowIso,
      auditHistory: [
        ...handover.auditHistory,
        {
          id: makeId('hndaud'),
          action: 'ClarificationRequested',
          actorUid: actor.uid,
          actorName: actor.name,
          actorRole: actorRoleSafe(actor),
          timestamp: nowIso,
          details: `Clarification requested: ${cleanQuestion}`,
        },
      ],
    },
  };
}

export function respondToHandoverClarification(params: {
  handover: ClinicalHandoverRecord;
  actor: HandoverActorContext;
  responseText: string;
  nowIso?: string;
}): { updated?: ClinicalHandoverRecord; error?: string } {
  const { handover, actor } = params;
  if (!canActorViewHandover(handover, actor)) {
    return { error: 'Unauthorized to respond to clarification.' };
  }
  if (
    actor.uid !== handover.sourceStaffUid &&
    actor.uid !== handover.createdByUid &&
    actor.role !== 'Doctor' &&
    actor.role !== 'Admin'
  ) {
    return { error: 'Only the initiating staff member, Doctor, or Admin can respond to clarification.' };
  }
  const cleanResponse = params.responseText.trim();
  if (cleanResponse.length < 3) {
    return { error: 'Enter a response (at least 3 characters).' };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nextClarifications = [...handover.clarifications];
  for (let i = nextClarifications.length - 1; i >= 0; i--) {
    if (!nextClarifications[i].responseText) {
      nextClarifications[i] = {
        ...nextClarifications[i],
        responseText: cleanResponse,
        respondedByUid: actor.uid,
        respondedByName: actor.name,
        respondedAt: nowIso,
      };
      break;
    }
  }

  return {
    updated: {
      ...handover,
      status:
        handover.status === 'Clarification Requested'
          ? 'Awaiting Acknowledgement'
          : handover.status,
      clarifications: nextClarifications,
      updatedByUid: actor.uid,
      updatedAt: nowIso,
      auditHistory: [
        ...handover.auditHistory,
        {
          id: makeId('hndaud'),
          action: 'ClarificationResponded',
          actorUid: actor.uid,
          actorName: actor.name,
          actorRole: actorRoleSafe(actor),
          timestamp: nowIso,
          details: `Clarification response recorded: ${cleanResponse}`,
        },
      ],
    },
  };
}

/**
 * Handles controlled rejection by receiver or authorized reassignment to another available staff member.
 */
export function reassignOrRejectClinicalHandover(params: {
  handover: ClinicalHandoverRecord;
  actor: HandoverActorContext;
  mode: 'reject' | 'reassign';
  reason: string;
  newReceivingStaffUid?: string;
  newReceivingStaffName?: string;
  newReceivingStaffRole?: StaffRole;
  nowIso?: string;
}): { updated?: ClinicalHandoverRecord; error?: string } {
  const { handover, actor, mode } = params;
  if (!canActorViewHandover(handover, actor)) {
    return { error: 'Unauthorized to modify handover assignment.' };
  }
  if (handover.status === 'Completed' || handover.status === 'Cancelled') {
    return { error: `Cannot ${mode} a ${handover.status} handover.` };
  }
  const cleanReason = params.reason.trim();
  if (cleanReason.length < 5) {
    return { error: 'A detailed reason (at least 5 characters) is required.' };
  }

  const nowIso = params.nowIso || new Date().toISOString();

  if (mode === 'reject') {
    if (actor.uid !== handover.receivingStaffUid && actor.role !== 'Admin') {
      return { error: 'Only the assigned receiver or Admin can reject a handover back to Draft.' };
    }
    if (handover.lockedAfterAcknowledgement) {
      return { error: 'Cannot reject an already acknowledged handover; use reassignment instead.' };
    }
    return {
      updated: {
        ...handover,
        status: 'Draft',
        rejectionOrReassignmentReason: cleanReason,
        updatedByUid: actor.uid,
        updatedAt: nowIso,
        auditHistory: [
          ...handover.auditHistory,
          {
            id: makeId('hndaud'),
            action: 'Rejected',
            actorUid: actor.uid,
            actorName: actor.name,
            actorRole: actorRoleSafe(actor),
            timestamp: nowIso,
            details: `Handover returned to Draft by ${actor.name}: ${cleanReason}`,
          },
        ],
      },
    };
  }

  // Reassign mode
  if (
    actor.role !== 'Admin' &&
    actor.role !== 'Doctor' &&
    actor.uid !== handover.sourceStaffUid &&
    actor.uid !== handover.receivingStaffUid
  ) {
    return { error: 'Only Admin, Doctor, source staff, or receiving staff can reassign a handover.' };
  }
  if (!params.newReceivingStaffUid || !params.newReceivingStaffName || !params.newReceivingStaffRole) {
    return { error: 'Select the replacement receiving staff member.' };
  }
  if (params.newReceivingStaffUid === handover.sourceStaffUid) {
    return { error: 'Cannot reassign handover back to its source staff member.' };
  }

  return {
    updated: {
      ...handover,
      receivingStaffUid: params.newReceivingStaffUid,
      receivingStaffName: params.newReceivingStaffName,
      receivingStaffRole: params.newReceivingStaffRole,
      status: 'Awaiting Acknowledgement',
      lockedAfterAcknowledgement: false,
      acknowledgedAt: undefined,
      acknowledgedByUid: undefined,
      acknowledgedByName: undefined,
      acknowledgedByRole: undefined,
      acknowledgementNotes: undefined,
      acknowledgementDueAt: computeAcknowledgementDueAt(nowIso, handover.priority),
      rejectionOrReassignmentReason: cleanReason,
      escalated: false,
      updatedByUid: actor.uid,
      updatedAt: nowIso,
      auditHistory: [
        ...handover.auditHistory,
        {
          id: makeId('hndaud'),
          action: 'Reassigned',
          actorUid: actor.uid,
          actorName: actor.name,
          actorRole: actorRoleSafe(actor),
          timestamp: nowIso,
          details: `Reassigned receiving responsibility to ${params.newReceivingStaffName} (${params.newReceivingStaffRole}). Reason: ${cleanReason}`,
        },
      ],
    },
  };
}

export function transitionHandoverWorkflowStatus(params: {
  handover: ClinicalHandoverRecord;
  actor: HandoverActorContext;
  nextStatus: 'In Progress' | 'Completed' | 'Cancelled';
  notes?: string;
  nowIso?: string;
}): { updated?: ClinicalHandoverRecord; error?: string } {
  const { handover, actor, nextStatus } = params;
  if (!canActorViewHandover(handover, actor)) {
    return { error: 'Unauthorized to update handover status.' };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const cleanNotes = params.notes?.trim() || '';

  if (nextStatus === 'Cancelled') {
    if (handover.status === 'Completed' || handover.status === 'Cancelled') {
      return { error: `Cannot cancel a ${handover.status} handover.` };
    }
    if (actor.uid !== handover.sourceStaffUid && actor.uid !== handover.createdByUid && actor.role !== 'Admin' && actor.role !== 'Doctor') {
      return { error: 'Only Admin, Doctor, or handover creator may cancel a handover.' };
    }
    if (cleanNotes.length < 5) {
      return { error: 'Provide a cancellation reason (at least 5 characters).' };
    }
    return {
      updated: {
        ...handover,
        status: 'Cancelled',
        cancelledAt: nowIso,
        cancelledByUid: actor.uid,
        cancelledByName: actor.name,
        cancellationReason: cleanNotes,
        updatedByUid: actor.uid,
        updatedAt: nowIso,
        auditHistory: [
          ...handover.auditHistory,
          {
            id: makeId('hndaud'),
            action: 'Cancelled',
            actorUid: actor.uid,
            actorName: actor.name,
            actorRole: actorRoleSafe(actor),
            timestamp: nowIso,
            details: `Handover cancelled: ${cleanNotes}`,
          },
        ],
      },
    };
  }

  if (nextStatus === 'In Progress') {
    if (handover.status !== 'Acknowledged') {
      return { error: 'Handover must be explicitly Acknowledged before moving to In Progress.' };
    }
    if (actor.uid !== handover.receivingStaffUid && actor.role !== 'Admin') {
      return { error: 'Only receiving staff or Admin may mark an acknowledged handover In Progress.' };
    }
    return {
      updated: {
        ...handover,
        status: 'In Progress',
        updatedByUid: actor.uid,
        updatedAt: nowIso,
        auditHistory: [
          ...handover.auditHistory,
          {
            id: makeId('hndaud'),
            action: 'InProgress',
            actorUid: actor.uid,
            actorName: actor.name,
            actorRole: actorRoleSafe(actor),
            timestamp: nowIso,
            details: cleanNotes || 'Receiving clinician started handover follow-through.',
          },
        ],
      },
    };
  }

  // Completed
  if (handover.status !== 'Acknowledged' && handover.status !== 'In Progress') {
    return { error: 'Handover must be Acknowledged or In Progress before completion.' };
  }
  if (actor.uid !== handover.receivingStaffUid && actor.role !== 'Admin' && actor.role !== 'Doctor') {
    return { error: 'Only receiving staff, Doctor, or Admin may complete this handover.' };
  }
  return {
    updated: {
      ...handover,
      status: 'Completed',
      completedAt: nowIso,
      completedByUid: actor.uid,
      completedByName: actor.name,
      completionNotes: cleanNotes || 'All handed-over continuity items completed.',
      updatedByUid: actor.uid,
      updatedAt: nowIso,
      auditHistory: [
        ...handover.auditHistory,
        {
          id: makeId('hndaud'),
          action: 'Completed',
          actorUid: actor.uid,
          actorName: actor.name,
          actorRole: actorRoleSafe(actor),
          timestamp: nowIso,
          details: cleanNotes || 'Handover responsibility transfer completed.',
        },
      ],
    },
  };
}

/**
 * Locks direct editing after acknowledgement and forces versioned amendments with mandatory reason,
 * preserving full previous SBAR versions and the original submitted snapshot.
 */
export function amendAcknowledgedClinicalHandover(params: {
  handover: ClinicalHandoverRecord;
  actor: HandoverActorContext;
  reason: string;
  updatedSbar: HandoverSbarContent;
  updatedPriority?: ClinicalHandoverPriority;
  nowIso?: string;
}): { updated?: ClinicalHandoverRecord; error?: string } {
  const { handover, actor } = params;
  if (!canActorViewHandover(handover, actor)) {
    return { error: 'Unauthorized to amend this handover.' };
  }
  if (!handover.lockedAfterAcknowledgement) {
    return { error: 'Handover is not locked yet; use regular pre-acknowledgement edit.' };
  }
  if (handover.status === 'Cancelled') {
    return { error: 'Cancelled handovers cannot be amended.' };
  }
  if (
    actor.role !== 'Admin' &&
    actor.role !== 'Doctor' &&
    actor.uid !== handover.sourceStaffUid &&
    actor.uid !== handover.receivingStaffUid
  ) {
    return { error: 'Only authorized clinical participants or Admin may file a post-acknowledgement amendment.' };
  }
  const cleanReason = params.reason.trim();
  if (cleanReason.length < 5) {
    return { error: 'Amendment reason is mandatory (at least 5 characters).' };
  }

  const nextSbar: HandoverSbarContent = {
    situation: params.updatedSbar.situation.trim(),
    background: params.updatedSbar.background.trim(),
    assessment: handover.operationalOnly ? '' : params.updatedSbar.assessment.trim(),
    recommendation: params.updatedSbar.recommendation.trim(),
  };
  if (!nextSbar.situation || !nextSbar.recommendation) {
    return { error: 'Situation and Recommendation are required in amended SBAR.' };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nextVersion = handover.versionNumber + 1;
  const nextPriority = params.updatedPriority || handover.priority;

  const amendment: HandoverAmendmentRecord = {
    versionNumber: nextVersion,
    amendedAt: nowIso,
    amendedByUid: actor.uid,
    amendedByName: actor.name,
    amendedByRole: actorRoleSafe(actor),
    reason: cleanReason,
    previousSbar: handover.sbar,
    updatedSbar: nextSbar,
    previousPriority: handover.priority,
    updatedPriority: nextPriority,
  };

  return {
    updated: {
      ...handover,
      sbar: nextSbar,
      priority: nextPriority,
      versionNumber: nextVersion,
      isAmended: true,
      amendments: [...handover.amendments, amendment],
      updatedByUid: actor.uid,
      updatedAt: nowIso,
      auditHistory: [
        ...handover.auditHistory,
        {
          id: makeId('hndaud'),
          action: 'Amended',
          actorUid: actor.uid,
          actorName: actor.name,
          actorRole: actorRoleSafe(actor),
          timestamp: nowIso,
          details: `Recorded version v${nextVersion} amendment. Reason: ${cleanReason}`,
        },
      ],
    },
  };
}

/**
 * Checks receiving staff availability against existing attendance, leave requests, and duty schedules.
 * Strictly read-only — never mutates attendance or duty schedules.
 */
export function checkReceiverAvailability(params: {
  staffMember: Pick<StaffMember, 'id' | 'name' | 'role'>;
  handoverDate: string; // YYYY-MM-DD
  dutySchedules: StaffDutySchedule[];
  attendanceRecords: StaffAttendanceRecord[];
  leaveRequests: StaffLeaveRequest[];
  doctorSettings?: DoctorSetting[];
}): ReceiverAvailabilityResult {
  const { staffMember, handoverDate } = params;
  const warnings: string[] = [];

  const matchStaffId = (sid: string | undefined) => {
    if (!sid) return false;
    const sId = staffMember.id;
    const sUid = (staffMember as any).uid;
    const sStaffId = (staffMember as any).staffId;
    return sid === sId || (sUid && sid === sUid) || (sStaffId && sid === sStaffId);
  };

  const approvedLeave = params.leaveRequests.find(
    (l) =>
      matchStaffId(l.staffId) &&
      l.status === 'Approved' &&
      handoverDate >= l.startDate &&
      handoverDate <= l.endDate
  );

  const attendance = params.attendanceRecords.find(
    (a) => matchStaffId(a.staffId) && a.date === handoverDate
  );

  const schedule = params.dutySchedules.find(
    (d) =>
      matchStaffId(d.staffId) &&
      d.date === handoverDate &&
      d.status !== 'Cancelled'
  );

  if (approvedLeave) {
    warnings.push(
      `Receiver has approved ${approvedLeave.leaveType} leave (${approvedLeave.startDate} to ${approvedLeave.endDate}).`
    );
    return {
      staffUid: staffMember.id,
      staffName: staffMember.name,
      staffRole: staffMember.role,
      available: false,
      statusLabel: 'On Approved Leave',
      warnings,
    };
  }

  if (attendance?.status === 'Absent' || attendance?.status === 'On Leave') {
    warnings.push(`Attendance marked "${attendance.status}" on ${handoverDate}.`);
    return {
      staffUid: staffMember.id,
      staffName: staffMember.name,
      staffRole: staffMember.role,
      available: false,
      statusLabel: 'On Approved Leave',
      warnings,
    };
  }

  if (attendance?.checkOutTime) {
    warnings.push(`Staff already checked out at ${attendance.checkOutTime} on ${handoverDate}.`);
    return {
      staffUid: staffMember.id,
      staffName: staffMember.name,
      staffRole: staffMember.role,
      available: false,
      statusLabel: 'Checked Out',
      warnings,
      activeShiftLabel: schedule?.shift || schedule?.shiftType,
    };
  }

  if (attendance?.checkInTime) {
    return {
      staffUid: staffMember.id,
      staffName: staffMember.name,
      staffRole: staffMember.role,
      available: true,
      statusLabel: 'Checked In',
      warnings,
      activeShiftLabel:
        schedule?.shift || schedule?.shiftType || (schedule ? `${schedule.startTime}-${schedule.endTime}` : undefined),
    };
  }

  if (schedule) {
    return {
      staffUid: staffMember.id,
      staffName: staffMember.name,
      staffRole: staffMember.role,
      available: true,
      statusLabel: 'Available / Scheduled',
      warnings,
      activeShiftLabel:
        schedule.shift || schedule.shiftType || `${schedule.startTime}-${schedule.endTime}`,
    };
  }

  const docProfile = (params.doctorSettings || []).find(
    (d) => d.staffId === staffMember.id || d.name === staffMember.name
  );
  if (docProfile?.active) {
    return {
      staffUid: staffMember.id,
      staffName: staffMember.name,
      staffRole: staffMember.role,
      available: true,
      statusLabel: 'Available / Scheduled',
      warnings,
      activeShiftLabel: docProfile.workingHours,
    };
  }

  warnings.push(`No duty schedule entry found for ${handoverDate}; verify verbal coverage.`);
  return {
    staffUid: staffMember.id,
    staffName: staffMember.name,
    staffRole: staffMember.role,
    available: true,
    statusLabel: 'No Duty Schedule',
    warnings,
  };
}

/**
 * Evaluates Shift Start/End checklists, departure warnings when outgoing staff check out
 * with unresolved handovers, and alerts when an incoming receiver is unavailable.
 */
export function evaluateShiftHandoverChecklist(params: {
  handovers: ClinicalHandoverRecord[];
  actor: HandoverActorContext | null | undefined;
  date: string; // YYYY-MM-DD
  branchScope?: string;
  staff: StaffMember[];
  dutySchedules: StaffDutySchedule[];
  attendanceRecords: StaffAttendanceRecord[];
  leaveRequests: StaffLeaveRequest[];
  doctorSettings?: DoctorSetting[];
}): ShiftHandoverReadinessSummary {
  const visible = filterHandoversForActor(params.handovers, params.actor).filter((h) => {
    if (params.branchScope && params.branchScope !== 'all') {
      return h.sourceBranchId === params.branchScope || h.destinationBranchId === params.branchScope;
    }
    return true;
  });
  console.log('EVAL CHECKLIST:', { visibleCount: visible.length, staffCount: params.staff.length, actor: params.actor?.role, handovers: params.handovers.map(h => ({ id: h.id, src: h.sourceStaffUid, status: h.status })) });

  const activeUnresolvedStatuses = new Set<ClinicalHandoverStatus>([
    'Draft',
    'Submitted',
    'Awaiting Acknowledgement',
    'Clarification Requested',
  ]);

  const shiftStartIncomingCount = visible.filter(
    (h) =>
      h.handoverDate === params.date &&
      (h.status === 'Awaiting Acknowledgement' ||
        h.status === 'Submitted' ||
        h.status === 'Clarification Requested') &&
      (!params.actor || h.receivingStaffUid === params.actor.uid || params.actor.role === 'Admin')
  ).length;

  const shiftEndOutgoingCount = visible.filter(
    (h) =>
      h.handoverDate === params.date &&
      h.status !== 'Completed' &&
      h.status !== 'Cancelled' &&
      (!params.actor || h.sourceStaffUid === params.actor.uid || params.actor.role === 'Admin')
  ).length;

  const departureWarnings: ShiftHandoverReadinessSummary['departureWarnings'] = [];
  const unavailableReceiverAlerts: ShiftHandoverReadinessSummary['unavailableReceiverAlerts'] = [];

  for (const s of params.staff) {
    const sId = s.id;
    const sUid = s.uid;
    const sStaffId = (s as any).staffId;
    const matchId = (id: string | undefined) => id && (id === sId || (sUid && id === sUid) || (sStaffId && id === sStaffId));

    const att = params.attendanceRecords.find(
      (a) => matchId(a.staffId) && a.date === params.date
    );
    const unresolvedOutgoing = visible.filter(
      (h) => matchId(h.sourceStaffUid) && activeUnresolvedStatuses.has(h.status)
    );
    if (att?.checkOutTime && unresolvedOutgoing.length > 0) {
      departureWarnings.push({
        staffUid: s.uid || s.id,
        staffName: s.name,
        staffRole: s.role,
        checkOutTime: att.checkOutTime,
        unresolvedHandoverIds: unresolvedOutgoing.map((h) => h.id),
        unresolvedHandoverRefs: unresolvedOutgoing.map((h) => h.handoverReference),
        message: `${s.name} checked out at ${att.checkOutTime} with ${unresolvedOutgoing.length} unacknowledged/unresolved handover(s).`,
      });
    }
  }

  for (const h of visible) {
    if (
      h.status !== 'Submitted' &&
      h.status !== 'Awaiting Acknowledgement' &&
      h.status !== 'Clarification Requested'
    ) {
      continue;
    }
    const receiverStaff = params.staff.find(
      (s) => {
        const sId = s.id;
        const sUid = s.uid;
        const sStaffId = (s as any).staffId;
        const rUid = h.receivingStaffUid;
        return rUid === sId || (sUid && rUid === sUid) || (sStaffId && rUid === sStaffId);
      }
    );
    if (!receiverStaff) continue;
    const avail = checkReceiverAvailability({
      staffMember: receiverStaff,
      handoverDate: h.handoverDate,
      dutySchedules: params.dutySchedules,
      attendanceRecords: params.attendanceRecords,
      leaveRequests: params.leaveRequests,
      doctorSettings: params.doctorSettings,
    });
    if (!avail.available) {
      unavailableReceiverAlerts.push({
        handoverId: h.id,
        handoverReference: h.handoverReference,
        receivingStaffUid: h.receivingStaffUid,
        receivingStaffName: h.receivingStaffName,
        reason: avail.warnings[0] || avail.statusLabel,
      });
    }
  }

  return {
    date: params.date,
    branchScope: params.branchScope || 'all',
    shiftStartIncomingCount,
    shiftEndOutgoingCount,
    departureWarnings,
    unavailableReceiverAlerts,
  };
}

export function isHandoverOverdue(
  handover: ClinicalHandoverRecord,
  nowIso: string = new Date().toISOString()
): boolean {
  if (
    handover.status !== 'Submitted' &&
    handover.status !== 'Awaiting Acknowledgement' &&
    handover.status !== 'Clarification Requested'
  ) {
    return false;
  }
  const dueMs = Date.parse(handover.acknowledgementDueAt);
  const nowMs = Date.parse(nowIso);
  if (Number.isNaN(dueMs) || Number.isNaN(nowMs)) return false;
  return nowMs > dueMs;
}

export function evaluateOverdueHandoverEscalations(params: {
  handovers: ClinicalHandoverRecord[];
  staff: StaffMember[];
  nowIso?: string;
}): Array<{ handover: ClinicalHandoverRecord; escalationTarget?: StaffMember }> {
  const nowIso = params.nowIso || new Date().toISOString();
  const results: Array<{ handover: ClinicalHandoverRecord; escalationTarget?: StaffMember }> = [];

  for (const h of params.handovers) {
    if (!isHandoverOverdue(h, nowIso)) continue;
    if (h.escalated) continue;

    const branchSupervisor =
      params.staff.find(
        (s) =>
          s.status === 'On Duty' &&
          s.id !== h.sourceStaffUid &&
          s.id !== h.receivingStaffUid &&
          (s.role === 'Doctor' || s.role === 'Admin') &&
          (!s.branchId || s.branchId === h.sourceBranchId || s.branchIds?.includes(h.sourceBranchId))
      ) || params.staff.find((s) => s.status === 'On Duty' && s.role === 'Admin');

    const updated: ClinicalHandoverRecord = {
      ...h,
      escalated: true,
      escalatedAt: nowIso,
      escalatedToUid: branchSupervisor?.id,
      escalatedToName: branchSupervisor?.name || 'Clinic Supervisor',
      updatedAt: nowIso,
      auditHistory: [
        ...h.auditHistory,
        {
          id: makeId('hndaud'),
          action: 'OverdueEscalated',
          actorUid: 'system',
          actorName: 'Continuity Escalation Monitor',
          actorRole: 'Admin',
          timestamp: nowIso,
          details: `Handover ${h.handoverReference} exceeded acknowledgement deadline (${h.acknowledgementDueAt}); escalated to ${branchSupervisor?.name || 'Clinic Supervisor'}.`,
        },
      ],
    };

    results.push({ handover: updated, escalationTarget: branchSupervisor });
  }

  return results;
}

export function buildClinicalHandoverDashboard(params: {
  handovers: ClinicalHandoverRecord[];
  branches: ClinicBranch[];
  actor: HandoverActorContext | null | undefined;
  branchScope?: string;
  nowIso?: string;
}): ClinicalHandoverDashboardSummary {
  const authorized = canActorAccessHandovers(params.actor);
  if (!authorized || !params.actor) {
    return {
      authorized: false,
      totalAccessible: 0,
      incomingCount: 0,
      outgoingCount: 0,
      awaitingAcknowledgementCount: 0,
      clarificationRequestedCount: 0,
      highPriorityCount: 0,
      pendingClinicalTasksCount: 0,
      overdueCount: 0,
      recentlyCompletedCount: 0,
      byBranch: [],
      byType: [],
    };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const accessible = filterHandoversForActor(params.handovers, params.actor).filter((h) => {
    if (params.branchScope && params.branchScope !== 'all') {
      return h.sourceBranchId === params.branchScope || h.destinationBranchId === params.branchScope;
    }
    return true;
  });

  const actorUid = params.actor.uid;
  const incomingCount = accessible.filter(
    (h) =>
      h.receivingStaffUid === actorUid &&
      h.status !== 'Completed' &&
      h.status !== 'Cancelled'
  ).length;
  const outgoingCount = accessible.filter(
    (h) =>
      h.sourceStaffUid === actorUid &&
      h.status !== 'Completed' &&
      h.status !== 'Cancelled'
  ).length;
  const awaitingAcknowledgementCount = accessible.filter(
    (h) => h.status === 'Awaiting Acknowledgement' || h.status === 'Submitted'
  ).length;
  const clarificationRequestedCount = accessible.filter(
    (h) => h.status === 'Clarification Requested'
  ).length;
  const highPriorityCount = accessible.filter(
    (h) =>
      (h.priority === 'High' || h.priority === 'Urgent') &&
      h.status !== 'Completed' &&
      h.status !== 'Cancelled'
  ).length;
  const pendingClinicalTasksCount = accessible
    .filter((h) => h.status !== 'Completed' && h.status !== 'Cancelled')
    .reduce((acc, h) => acc + h.attachedTasks.length, 0);
  const overdueCount = accessible.filter((h) => isHandoverOverdue(h, nowIso)).length;
  const recentlyCompletedCount = accessible.filter((h) => h.status === 'Completed').length;

  const byBranch = params.branches
    .filter((b) => canStaffAccessBranch(params.actor!, b.id))
    .map((b) => {
      const items = accessible.filter(
        (h) => h.sourceBranchId === b.id || h.destinationBranchId === b.id
      );
      return {
        branchId: b.id,
        branchName: b.name,
        incoming: items.filter((h) => h.status !== 'Completed' && h.status !== 'Cancelled').length,
        awaitingAck: items.filter(
          (h) => h.status === 'Awaiting Acknowledgement' || h.status === 'Submitted'
        ).length,
        overdue: items.filter((h) => isHandoverOverdue(h, nowIso)).length,
        completed: items.filter((h) => h.status === 'Completed').length,
      };
    });

  const byType = CLINICAL_HANDOVER_TYPES.map((handoverType) => {
    const items = accessible.filter((h) => h.handoverType === handoverType);
    return {
      handoverType,
      total: items.length,
      active: items.filter((h) => h.status !== 'Completed' && h.status !== 'Cancelled').length,
    };
  });

  return {
    authorized: true,
    totalAccessible: accessible.length,
    incomingCount,
    outgoingCount,
    awaitingAcknowledgementCount,
    clarificationRequestedCount,
    highPriorityCount,
    pendingClinicalTasksCount,
    overdueCount,
    recentlyCompletedCount,
    byBranch,
    byType,
  };
}

/**
 * Exports scrubbed continuity governance CSV with ZERO patient identifiers and ZERO clinical SBAR prose.
 */
export function exportScrubbedHandoverSummaryCsv(params: {
  handovers: ClinicalHandoverRecord[];
  actor: HandoverActorContext | null | undefined;
}): { csv: string; rowCount: number } {
  const visible = filterHandoversForActor(params.handovers, params.actor);
  const headers = [
    'Handover Reference',
    'Type',
    'Operational Only',
    'Source Branch',
    'Destination Branch',
    'Source Department',
    'Destination Department',
    'Date',
    'Time',
    'Priority',
    'Status',
    'Source Role',
    'Receiving Role',
    'Attached Tasks Count',
    'Amendments Count',
    'Overdue Escalated',
    'Acknowledged At',
    'Completed At',
  ];

  const rows = visible.map((h) => [
    h.handoverReference,
    h.handoverType,
    h.operationalOnly ? 'Yes' : 'No',
    h.sourceBranchId,
    h.destinationBranchId,
    h.sourceDepartment,
    h.destinationDepartment,
    h.handoverDate,
    h.handoverTime,
    h.priority,
    h.status,
    h.sourceStaffRole,
    h.receivingStaffRole,
    h.attachedTasks.length,
    h.amendments.length,
    h.escalated ? 'Yes' : 'No',
    h.acknowledgedAt || '',
    h.completedAt || '',
  ]);

  const csv = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\n');

  return { csv, rowCount: rows.length };
}
