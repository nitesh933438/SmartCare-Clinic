import {
  ClinicBranch,
  IncidentInvestigationRevision,
  OriginalIncidentSubmissionSnapshot,
  Patient,
  PatientSafetyCapaRecord,
  PatientSafetyIncidentRecord,
  SafetyCapaPriority,
  SafetyCapaStatus,
  SafetyCapaType,
  SafetyContributingFactorCategory,
  SafetyIncidentAuditEntry,
  SafetyIncidentCategory,
  SafetyIncidentFiveWhyEntry,
  SafetyIncidentReportType,
  SafetyIncidentStatus,
  SafetyMonitoringDashboardSummary,
  SafetyRcaReviewDecision,
  StaffMember,
  StaffRole,
} from '../types/clinic';
import { canStaffAccessBranch, resolveRecordBranchId } from './branchIsolation';

export const SAFETY_INCIDENT_CATEGORIES: SafetyIncidentCategory[] = [
  'Medication and dispensing incidents',
  'Patient identification incidents',
  'Clinical documentation incidents',
  'Laboratory and diagnostic incidents',
  'Infection prevention incidents',
  'Equipment and infrastructure incidents',
  'Patient falls and physical safety incidents',
  'Privacy and information-handling incidents',
  'Other operational safety incidents',
];

export const OPERATIONAL_SAFETY_CATEGORIES: SafetyIncidentCategory[] = [
  'Patient falls and physical safety incidents',
  'Equipment and infrastructure incidents',
  'Other operational safety incidents',
];

export const SAFETY_INCIDENT_STATUSES: SafetyIncidentStatus[] = [
  'Submitted',
  'Acknowledged',
  'Under Investigation',
  'Root Cause Analysis',
  'Corrective Action Required',
  'Monitoring',
  'Resolved',
  'Closed',
];

export const SAFETY_CAPA_STATUSES: SafetyCapaStatus[] = [
  'Open',
  'In Progress',
  'Pending Verification',
  'Verified',
  'Rejected',
  'Overdue',
  'Closed',
];

export const SAFETY_CONTRIBUTING_FACTOR_CATEGORIES: SafetyContributingFactorCategory[] = [
  'Human Factors',
  'Process & Workflow',
  'Equipment & Environment',
  'Training & Communication',
  'Medication & Supply',
  'Information & Documentation',
];

export const SAFETY_INCIDENT_CULTURE_NOTICE =
  'Non-punitive learning culture: Incident and near-miss reporting supports systemic patient safety improvement. Reports are never used for automated staff blame, fault attribution, or punitive scoring.';

export const SAFETY_INVESTIGATION_BOUNDARY_NOTICE =
  'Human-led review only: Root Cause Analysis and Corrective/Preventive Actions are authored and approved by authorized clinic staff. SmartCare never issues automated clinical, legal, or liability determinations.';

export interface SafetyIncidentActor {
  uid: string;
  name: string;
  role: StaffRole;
  status?: 'active' | 'pending' | 'suspended' | 'rejected' | 'Active' | 'Inactive';
  branchId?: string;
  branchIds?: string[];
  isPatientSession?: boolean;
}

export interface SafetyReminderCandidate {
  type:
    | 'psi_investigation_due'
    | 'psi_capa_due_soon'
    | 'psi_capa_overdue';
  recordId: string;
  referenceCode: string;
  branchId: string;
  recipientUid?: string;
  recipientRoles: StaffRole[];
  details: string;
  dedupKey: string;
}

const SENSITIVE_PII_PATTERNS: RegExp[] = [
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
  /(?:\+91[\s-]?)?[6-9]\d{9}\b/g,
];

function sanitizeText(raw: string | undefined, maxLen = 4000): string {
  const clean = String(raw || '').trim();
  return clean.length > maxLen ? clean.slice(0, maxLen) : clean;
}

function sanitizeSingleLine(raw: string | undefined, maxLen = 200): string {
  return sanitizeText(String(raw || '').replace(/[\r\n]+/g, ' '), maxLen);
}

export function scrubSensitiveTextForSummary(raw: string | undefined, maxLen = 240): string {
  let clean = sanitizeSingleLine(raw, maxLen);
  for (const pat of SENSITIVE_PII_PATTERNS) {
    clean = clean.replace(pat, '[redacted]');
  }
  return clean;
}

export function isValidIsoDateYmd(value?: string): boolean {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value.trim()));
}

export function sanitizeDocumentReferences(refs?: string[]): string[] {
  if (!refs || refs.length === 0) return [];
  const clean: string[] = [];
  for (const item of refs) {
    const val = sanitizeSingleLine(item, 240);
    if (!val) continue;
    if (/^(javascript|data|vbscript):/i.test(val)) {
      throw new Error('Unsafe URI scheme in supporting document reference.');
    }
    clean.push(val);
    if (clean.length >= 25) break;
  }
  return Array.from(new Set(clean));
}

function isActorActive(actor?: SafetyIncidentActor | null): boolean {
  if (!actor || !actor.uid || actor.isPatientSession) return false;
  if (
    actor.status === 'suspended' ||
    actor.status === 'rejected' ||
    actor.status === 'pending' ||
    actor.status === 'Inactive'
  ) {
    return false;
  }
  return (
    actor.role === 'Admin' ||
    actor.role === 'Doctor' ||
    actor.role === 'Receptionist' ||
    actor.role === 'Pharmacist' ||
    actor.role === 'Accountant'
  );
}

export function canActorAccessSafetyIncidentModule(
  actor?: SafetyIncidentActor | null
): boolean {
  if (!isActorActive(actor)) return false;
  // Patients and Accountants strictly blocked from internal safety incident investigation records
  if (actor!.role === 'Accountant') return false;
  return (
    actor!.role === 'Admin' ||
    actor!.role === 'Doctor' ||
    actor!.role === 'Receptionist' ||
    actor!.role === 'Pharmacist'
  );
}

export function canActorReportSafetyIncident(
  actor?: SafetyIncidentActor | null,
  branchId?: string
): boolean {
  if (!canActorAccessSafetyIncidentModule(actor)) return false;
  if (branchId && !canStaffAccessBranch(actor!, resolveRecordBranchId(branchId))) {
    return false;
  }
  return true;
}

export function canActorManageSafetyInvestigation(
  actor?: SafetyIncidentActor | null,
  incident?: Pick<
    PatientSafetyIncidentRecord,
    'branchId' | 'category' | 'assignedInvestigatorUid' | 'status'
  >
): boolean {
  if (!canActorAccessSafetyIncidentModule(actor)) return false;
  if (incident && !canStaffAccessBranch(actor!, resolveRecordBranchId(incident.branchId))) {
    return false;
  }
  if (actor!.role === 'Admin' || actor!.role === 'Doctor') return true;
  if (actor!.role === 'Pharmacist' && incident) {
    return (
      incident.category === 'Medication and dispensing incidents' ||
      incident.assignedInvestigatorUid === actor!.uid
    );
  }
  return false;
}

export function canActorAssignInvestigatorOrVerifyCapa(
  actor?: SafetyIncidentActor | null,
  branchId?: string
): boolean {
  if (!canActorAccessSafetyIncidentModule(actor)) return false;
  if (actor!.role !== 'Admin' && actor!.role !== 'Doctor') return false;
  if (branchId && !canStaffAccessBranch(actor!, resolveRecordBranchId(branchId))) {
    return false;
  }
  return true;
}

export function canActorCreateCapa(
  actor?: SafetyIncidentActor | null,
  incident?: Pick<PatientSafetyIncidentRecord, 'branchId' | 'category' | 'assignedInvestigatorUid'>
): boolean {
  if (!canActorAccessSafetyIncidentModule(actor)) return false;
  if (incident && !canStaffAccessBranch(actor!, resolveRecordBranchId(incident.branchId))) {
    return false;
  }
  if (actor!.role === 'Admin' || actor!.role === 'Doctor') return true;
  if (actor!.role === 'Pharmacist' && incident) {
    return (
      incident.category === 'Medication and dispensing incidents' ||
      incident.assignedInvestigatorUid === actor!.uid
    );
  }
  return false;
}

export function canActorViewConfidentialReporter(
  incident: Pick<
    PatientSafetyIncidentRecord,
    'confidentialReport' | 'reportedByUid' | 'assignedInvestigatorUid' | 'branchId'
  >,
  actor?: SafetyIncidentActor | null
): boolean {
  if (!canActorAccessSafetyIncidentModule(actor)) return false;
  if (!canStaffAccessBranch(actor!, resolveRecordBranchId(incident.branchId))) {
    return false;
  }
  if (!incident.confidentialReport) return true;
  if (actor!.role === 'Admin' || actor!.role === 'Doctor') return true;
  if (incident.reportedByUid && incident.reportedByUid === actor!.uid) return true;
  return false;
}

export function canActorViewSafetyIncident(
  incident: PatientSafetyIncidentRecord,
  actor?: SafetyIncidentActor | null
): boolean {
  if (!canActorAccessSafetyIncidentModule(actor)) return false;
  const branchId = resolveRecordBranchId(incident.branchId);
  if (!canStaffAccessBranch(actor!, branchId)) return false;

  if (actor!.role === 'Admin' || actor!.role === 'Doctor') {
    return true;
  }

  const isOwnReport = Boolean(incident.reportedByUid && incident.reportedByUid === actor!.uid);
  const isAssignedInvestigator = Boolean(
    incident.assignedInvestigatorUid && incident.assignedInvestigatorUid === actor!.uid
  );

  if (incident.confidentialReport) {
    return isOwnReport || isAssignedInvestigator;
  }

  if (actor!.role === 'Pharmacist') {
    return (
      incident.category === 'Medication and dispensing incidents' ||
      isOwnReport ||
      isAssignedInvestigator
    );
  }

  if (actor!.role === 'Receptionist') {
    return (
      OPERATIONAL_SAFETY_CATEGORIES.includes(incident.category) ||
      isOwnReport
    );
  }

  return false;
}

export function sanitizeSafetyIncidentForViewer(
  incident: PatientSafetyIncidentRecord,
  actor?: SafetyIncidentActor | null
): PatientSafetyIncidentRecord | null {
  if (!canActorViewSafetyIncident(incident, actor)) return null;

  const canSeeReporter = canActorViewConfidentialReporter(incident, actor);
  const canSeeClinicalDetails =
    actor?.role === 'Admin' ||
    actor?.role === 'Doctor' ||
    (actor?.role === 'Pharmacist' &&
      (incident.category === 'Medication and dispensing incidents' ||
        incident.assignedInvestigatorUid === actor.uid));

  const nextOriginal: OriginalIncidentSubmissionSnapshot = canSeeClinicalDetails
    ? { ...incident.originalSubmission }
    : {
        ...incident.originalSubmission,
        patientReferenceId: undefined,
        patientReferenceCode: undefined,
      };

  return {
    ...incident,
    ...(canSeeReporter
      ? {}
      : {
          reportedByUid: undefined,
          reporterName: 'Confidential Reporter',
          reporterRole: undefined,
          confidentialMasked: true,
        }),
    ...(canSeeClinicalDetails
      ? {}
      : {
          patientReferenceId: undefined,
          patientReferenceCode: undefined,
          investigationNotes:
            actor?.role === 'Receptionist'
              ? undefined
              : incident.investigationNotes,
          investigationRevisions:
            actor?.role === 'Receptionist' ? [] : incident.investigationRevisions,
        }),
    originalSubmission: nextOriginal,
  };
}

export function filterSafetyIncidentsForActor(
  incidents: PatientSafetyIncidentRecord[],
  actor?: SafetyIncidentActor | null
): PatientSafetyIncidentRecord[] {
  if (!canActorAccessSafetyIncidentModule(actor)) return [];
  const out: PatientSafetyIncidentRecord[] = [];
  for (const item of incidents) {
    const projected = sanitizeSafetyIncidentForViewer(item, actor);
    if (projected) out.push(projected);
  }
  return out;
}

export function filterSafetyCapasForActor(
  capas: PatientSafetyCapaRecord[],
  incidents: PatientSafetyIncidentRecord[],
  actor?: SafetyIncidentActor | null
): PatientSafetyCapaRecord[] {
  if (!canActorAccessSafetyIncidentModule(actor)) return [];
  const visibleIncidentIds = new Set(
    filterSafetyIncidentsForActor(incidents, actor).map((i) => i.id)
  );
  return capas.filter((capa) => {
    const branchId = resolveRecordBranchId(capa.branchId);
    if (!canStaffAccessBranch(actor!, branchId)) return false;
    if (actor!.role === 'Admin' || actor!.role === 'Doctor') return true;
    if (capa.responsiblePersonUid === actor!.uid) return true;
    if (
      actor!.role === 'Pharmacist' &&
      (capa.incidentCategory === 'Medication and dispensing incidents' ||
        visibleIncidentIds.has(capa.incidentId))
    ) {
      return true;
    }
    if (
      actor!.role === 'Receptionist' &&
      OPERATIONAL_SAFETY_CATEGORIES.includes(capa.incidentCategory) &&
      visibleIncidentIds.has(capa.incidentId)
    ) {
      return true;
    }
    return false;
  });
}

export function formatSafetyIncidentReference(
  reportType: SafetyIncidentReportType,
  existingCount: number,
  dateYmd: string
): string {
  const year = (dateYmd || new Date().toISOString().slice(0, 10)).slice(0, 4);
  const seq = String(Math.max(1, existingCount + 1)).padStart(4, '0');
  return `${reportType === 'Near Miss' ? 'PNM' : 'PSI'}-${year}-${seq}`;
}

export function formatSafetyCapaReference(existingCount: number, dateYmd: string): string {
  const year = (dateYmd || new Date().toISOString().slice(0, 10)).slice(0, 4);
  const seq = String(Math.max(1, existingCount + 1)).padStart(4, '0');
  return `CAPA-${year}-${seq}`;
}

function makeAuditEntry(
  action: SafetyIncidentAuditEntry['action'],
  actor: SafetyIncidentActor,
  details: string,
  timestamp: string
): SafetyIncidentAuditEntry {
  return {
    id: `psiaud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    action,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    timestamp,
    details: scrubSensitiveTextForSummary(details, 300),
  };
}

export function createPatientSafetyIncident(params: {
  actor: SafetyIncidentActor;
  existingIncidents: PatientSafetyIncidentRecord[];
  reportType: SafetyIncidentReportType;
  category: SafetyIncidentCategory;
  title: string;
  description: string;
  occurredAt: string;
  branchId: string;
  department: string;
  immediateSafetyActions: string;
  patient?: Patient;
  patientReferenceId?: string;
  patientReferenceCode?: string;
  patientHarmOccurred?: boolean;
  supportingDocumentRefs?: string[];
  confidentialReport?: boolean;
  linkedClinicalSafetyId?: string;
  investigationDueDate?: string;
  nowIso?: string;
}): PatientSafetyIncidentRecord {
  const { actor } = params;
  const branchId = resolveRecordBranchId(params.branchId);
  if (!canActorReportSafetyIncident(actor, branchId)) {
    throw new Error(
      `Role "${actor?.role || 'Unknown'}" is not authorized to submit safety incidents for branch "${branchId}".`
    );
  }
  if (!SAFETY_INCIDENT_CATEGORIES.includes(params.category)) {
    throw new Error(`Unsupported incident category: ${params.category}`);
  }
  const title = sanitizeSingleLine(params.title, 200);
  const description = sanitizeText(params.description, 4000);
  const department = sanitizeSingleLine(params.department, 100);
  const occurredAt = sanitizeSingleLine(params.occurredAt, 64);
  const immediateSafetyActions = sanitizeText(params.immediateSafetyActions, 2000);

  if (title.length < 3) {
    throw new Error('Incident title must be at least 3 characters.');
  }
  if (description.length < 10) {
    throw new Error('Incident description must be at least 10 characters.');
  }
  if (department.length < 2) {
    throw new Error('Department is required.');
  }
  if (!occurredAt || occurredAt.length < 10) {
    throw new Error('Occurrence date and time is required.');
  }
  if (params.investigationDueDate && !isValidIsoDateYmd(params.investigationDueDate)) {
    throw new Error('Investigation due date must follow YYYY-MM-DD format.');
  }

  const canAttachPatientRef =
    actor.role === 'Admin' || actor.role === 'Doctor' || actor.role === 'Pharmacist';
  const rawPatientId = canAttachPatientRef
    ? params.patient?.id || sanitizeSingleLine(params.patientReferenceId, 128) || undefined
    : undefined;
  const rawPatientCode = canAttachPatientRef
    ? params.patient?.patientId || sanitizeSingleLine(params.patientReferenceCode, 64) || undefined
    : undefined;

  const confidentialReport = Boolean(params.confidentialReport);
  const patientHarmOccurred =
    params.reportType === 'Near Miss' ? false : Boolean(params.patientHarmOccurred);
  const supportingDocumentRefs = sanitizeDocumentReferences(params.supportingDocumentRefs);
  const nowIso = params.nowIso || new Date().toISOString();
  const dateYmd = nowIso.slice(0, 10);
  const id = `psi_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const incidentReference = formatSafetyIncidentReference(
    params.reportType,
    params.existingIncidents.length,
    dateYmd
  );

  const originalSubmission: OriginalIncidentSubmissionSnapshot = {
    reportType: params.reportType,
    category: params.category,
    title,
    description,
    occurredAt,
    branchId,
    department,
    immediateSafetyActions,
    ...(rawPatientId ? { patientReferenceId: rawPatientId } : {}),
    ...(rawPatientCode ? { patientReferenceCode: rawPatientCode } : {}),
    supportingDocumentRefs: [...supportingDocumentRefs],
    confidentialReport,
    submittedAt: nowIso,
    submittedByRole: actor.role,
  };

  return {
    id,
    incidentReference,
    reportType: params.reportType,
    category: params.category,
    title,
    description,
    occurredAt,
    branchId,
    department,
    reportedByUid: actor.uid,
    reporterName: actor.name,
    reporterRole: actor.role,
    confidentialReport,
    ...(params.investigationDueDate ? { investigationDueDate: params.investigationDueDate } : {}),
    ...(rawPatientId ? { patientReferenceId: rawPatientId } : {}),
    ...(rawPatientCode ? { patientReferenceCode: rawPatientCode } : {}),
    patientHarmOccurred,
    immediateSafetyActions,
    supportingDocumentRefs,
    ...(params.linkedClinicalSafetyId
      ? { linkedClinicalSafetyId: sanitizeSingleLine(params.linkedClinicalSafetyId, 128) }
      : {}),
    status: 'Submitted',
    contributingFactors: [],
    currentRcaRevisionNumber: 0,
    investigationRevisions: [],
    rcaReviewStatus: 'Pending Review',
    linkedCapaIds: [],
    originalSubmission,
    auditHistory: [
      makeAuditEntry(
        'Submitted',
        actor,
        `${params.reportType} ${incidentReference} submitted under ${params.category}${confidentialReport ? ' (confidential report)' : ''}.`,
        nowIso
      ),
    ],
    nonPunitiveCultureNotice: true,
    noAutomatedStaffScoringNotice: true,
    createdAt: nowIso,
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };
}

export function assignSafetyIncidentInvestigator(params: {
  actor: SafetyIncidentActor;
  incident: PatientSafetyIncidentRecord;
  investigator: Pick<StaffMember, 'id' | 'uid' | 'name' | 'role' | 'branchId' | 'branchIds' | 'employmentStatus' | 'status'>;
  dueDate?: string;
  notes?: string;
  nowIso?: string;
}): PatientSafetyIncidentRecord {
  const { actor, incident, investigator } = params;
  if (!canActorAssignInvestigatorOrVerifyCapa(actor, incident.branchId)) {
    throw new Error('Only authorized Admin or Doctor staff can assign incident investigators.');
  }
  if (incident.status === 'Closed') {
    throw new Error('Closed incident records are locked and cannot be modified.');
  }
  if (investigator.employmentStatus === 'Inactive' || investigator.status === 'Inactive') {
    throw new Error('Investigator must be an active clinic staff member.');
  }
  if (investigator.role === 'Accountant' || investigator.role === 'Receptionist') {
    throw new Error(
      `Staff with role "${investigator.role}" cannot lead safety investigations.`
    );
  }
  if (!canStaffAccessBranch(investigator, resolveRecordBranchId(incident.branchId))) {
    throw new Error(
      `Investigator "${investigator.name}" does not have branch access for "${incident.branchId}".`
    );
  }
  if (params.dueDate && !isValidIsoDateYmd(params.dueDate)) {
    throw new Error('Investigation due date must follow YYYY-MM-DD format.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const invUid = investigator.uid || investigator.id;
  const nextStatus: SafetyIncidentStatus =
    incident.status === 'Submitted' || incident.status === 'Acknowledged'
      ? 'Under Investigation'
      : incident.status;

  return {
    ...incident,
    assignedInvestigatorUid: invUid,
    assignedInvestigatorName: investigator.name,
    assignedInvestigatorRole: investigator.role,
    assignedAt: nowIso,
    ...(params.dueDate ? { investigationDueDate: params.dueDate } : {}),
    status: nextStatus,
    ...(incident.status === 'Submitted'
      ? {
          acknowledgedAt: incident.acknowledgedAt || nowIso,
          acknowledgedByUid: incident.acknowledgedByUid || actor.uid,
          acknowledgedByName: incident.acknowledgedByName || actor.name,
        }
      : {}),
    // Never touch originalSubmission
    originalSubmission: incident.originalSubmission,
    auditHistory: [
      ...incident.auditHistory,
      makeAuditEntry(
        'InvestigatorAssigned',
        actor,
        `Assigned investigator ${investigator.name} (${investigator.role})${params.dueDate ? `, due ${params.dueDate}` : ''}${params.notes ? `. ${params.notes}` : ''}.`,
        nowIso
      ),
    ],
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };
}

export function getIncompleteMandatoryCapas(
  incidentId: string,
  capas: PatientSafetyCapaRecord[]
): PatientSafetyCapaRecord[] {
  return capas.filter(
    (c) =>
      c.incidentId === incidentId &&
      c.mandatoryForResolution &&
      c.status !== 'Verified' &&
      c.status !== 'Closed'
  );
}

export function canResolveOrCloseIncident(
  incident: PatientSafetyIncidentRecord,
  capas: PatientSafetyCapaRecord[]
): { allowed: boolean; blockingCapas: PatientSafetyCapaRecord[]; reason?: string } {
  if (incident.status === 'Closed') {
    return {
      allowed: false,
      blockingCapas: [],
      reason: 'Incident record is already Closed and locked.',
    };
  }
  const incomplete = getIncompleteMandatoryCapas(incident.id, capas);
  if (incomplete.length > 0) {
    return {
      allowed: false,
      blockingCapas: incomplete,
      reason: `Cannot mark incident Resolved or Closed while ${incomplete.length} mandatory CAPA action(s) remain unverified (${incomplete.map((c) => c.capaReference).join(', ')}).`,
    };
  }
  return { allowed: true, blockingCapas: [] };
}

export function transitionSafetyIncidentStatus(params: {
  actor: SafetyIncidentActor;
  incident: PatientSafetyIncidentRecord;
  nextStatus: SafetyIncidentStatus;
  linkedCapas: PatientSafetyCapaRecord[];
  notes?: string;
  resolutionSummary?: string;
  nowIso?: string;
}): PatientSafetyIncidentRecord {
  const { actor, incident, nextStatus, linkedCapas } = params;
  if (incident.status === 'Closed') {
    throw new Error('Closed incident records are locked and cannot be modified.');
  }
  if (!canActorManageSafetyInvestigation(actor, incident)) {
    throw new Error(
      `Role "${actor.role}" is not authorized to change investigation status for ${incident.incidentReference}.`
    );
  }
  if (
    actor.role === 'Pharmacist' &&
    (nextStatus === 'Resolved' || nextStatus === 'Closed')
  ) {
    throw new Error('Only authorized Admin or Doctor reviewers may resolve or close an incident.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const resolutionSummary = sanitizeText(params.resolutionSummary, 2000);
  const notes = sanitizeText(params.notes, 2000);

  if (nextStatus === 'Resolved' || nextStatus === 'Closed') {
    const gate = canResolveOrCloseIncident(incident, linkedCapas);
    if (!gate.allowed) {
      throw new Error(gate.reason || 'Mandatory CAPA actions must be Verified first.');
    }
    const finalSummary = resolutionSummary || incident.resolutionSummary || '';
    if (finalSummary.trim().length < 5) {
      throw new Error('Resolution summary (at least 5 characters) is required before resolving or closing.');
    }
  }

  const nextAuditAction: SafetyIncidentAuditEntry['action'] =
    nextStatus === 'Acknowledged'
      ? 'Acknowledged'
      : nextStatus === 'Resolved'
        ? 'Resolved'
        : nextStatus === 'Closed'
          ? 'Closed'
          : 'StatusChanged';

  return {
    ...incident,
    status: nextStatus,
    ...(nextStatus === 'Acknowledged'
      ? {
          acknowledgedAt: incident.acknowledgedAt || nowIso,
          acknowledgedByUid: incident.acknowledgedByUid || actor.uid,
          acknowledgedByName: incident.acknowledgedByName || actor.name,
        }
      : {}),
    ...(notes
      ? {
          investigationNotes: incident.investigationNotes
            ? `${incident.investigationNotes}\n[${nowIso.slice(0, 10)}] ${notes}`
            : notes,
        }
      : {}),
    ...(nextStatus === 'Resolved'
      ? {
          resolutionSummary: resolutionSummary || incident.resolutionSummary,
          resolvedAt: nowIso,
          resolvedByUid: actor.uid,
          resolvedByName: actor.name,
        }
      : {}),
    ...(nextStatus === 'Closed'
      ? {
          resolutionSummary: resolutionSummary || incident.resolutionSummary,
          resolvedAt: incident.resolvedAt || nowIso,
          resolvedByUid: incident.resolvedByUid || actor.uid,
          resolvedByName: incident.resolvedByName || actor.name,
          closedAt: nowIso,
          closedByUid: actor.uid,
          closedByName: actor.name,
        }
      : {}),
    originalSubmission: incident.originalSubmission,
    auditHistory: [
      ...incident.auditHistory,
      makeAuditEntry(
        nextAuditAction,
        actor,
        `Status changed from "${incident.status}" to "${nextStatus}"${notes ? `: ${notes}` : ''}.`,
        nowIso
      ),
    ],
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };
}

export function addInvestigationRcaRevision(params: {
  actor: SafetyIncidentActor;
  incident: PatientSafetyIncidentRecord;
  investigationNotes: string;
  contributingFactors: SafetyContributingFactorCategory[];
  contributingFactorDetails: string;
  fiveWhys: SafetyIncidentFiveWhyEntry[];
  processWorkflowAnalysis: string;
  equipmentEnvironmentFactors: string;
  trainingCommunicationFactors: string;
  humanFactorConsiderations: string;
  rootCauseFindings: string;
  evidenceReferences?: string[];
  nowIso?: string;
}): PatientSafetyIncidentRecord {
  const { actor, incident } = params;
  if (incident.status === 'Closed') {
    throw new Error('Closed incident records cannot accept new investigation revisions.');
  }
  if (!canActorManageSafetyInvestigation(actor, incident)) {
    throw new Error(
      `Role "${actor.role}" is not authorized to author RCA revisions for ${incident.incidentReference}.`
    );
  }

  const contributingFactors = Array.from(
    new Set(
      params.contributingFactors.filter((c) =>
        SAFETY_CONTRIBUTING_FACTOR_CATEGORIES.includes(c)
      )
    )
  );
  const rootCauseFindings = sanitizeText(params.rootCauseFindings, 2000);
  const investigationNotes = sanitizeText(params.investigationNotes, 4000);
  const contributingFactorDetails = sanitizeText(params.contributingFactorDetails, 2000);
  const processWorkflowAnalysis = sanitizeText(params.processWorkflowAnalysis, 1500);
  const equipmentEnvironmentFactors = sanitizeText(params.equipmentEnvironmentFactors, 1500);
  const trainingCommunicationFactors = sanitizeText(params.trainingCommunicationFactors, 1500);
  const humanFactorConsiderations = sanitizeText(params.humanFactorConsiderations, 1500);

  const cleanFiveWhys = params.fiveWhys
    .filter((w) => sanitizeSingleLine(w.finding, 400).length > 0)
    .slice(0, 5)
    .map((w, idx) => ({
      level: (idx + 1) as 1 | 2 | 3 | 4 | 5,
      prompt: sanitizeSingleLine(w.prompt || `Why #${idx + 1}`, 200),
      finding: sanitizeSingleLine(w.finding, 400),
    }));

  if (rootCauseFindings.length < 10) {
    throw new Error('Root cause findings summary must be at least 10 characters.');
  }
  if (contributingFactors.length === 0 && cleanFiveWhys.length === 0) {
    throw new Error('Provide at least one contributing factor category or Five Whys entry.');
  }

  const evidenceReferences = sanitizeDocumentReferences(params.evidenceReferences);
  const nowIso = params.nowIso || new Date().toISOString();
  const nextRevisionNum = incident.investigationRevisions.length + 1;

  const newRevision: IncidentInvestigationRevision = {
    revisionNumber: nextRevisionNum,
    investigationNotes,
    contributingFactors,
    contributingFactorDetails,
    fiveWhys: cleanFiveWhys,
    processWorkflowAnalysis,
    equipmentEnvironmentFactors,
    trainingCommunicationFactors,
    humanFactorConsiderations,
    rootCauseFindings,
    evidenceReferences,
    reviewDecision: 'Pending Review',
    authoredByUid: actor.uid,
    authoredByName: actor.name,
    authoredByRole: actor.role,
    authoredAt: nowIso,
    nonPunitiveNotice: true,
    noAutomatedLiabilityNotice: true,
  };

  const nextStatus: SafetyIncidentStatus =
    incident.linkedCapaIds.length > 0 && incident.status === 'Corrective Action Required'
      ? 'Corrective Action Required'
      : 'Root Cause Analysis';

  return {
    ...incident,
    status: nextStatus,
    investigationNotes: investigationNotes || incident.investigationNotes,
    contributingFactors,
    currentRcaRevisionNumber: nextRevisionNum,
    investigationRevisions: [...incident.investigationRevisions, newRevision],
    rcaReviewStatus: 'Pending Review',
    originalSubmission: incident.originalSubmission,
    auditHistory: [
      ...incident.auditHistory,
      makeAuditEntry(
        'InvestigationUpdated',
        actor,
        `Recorded human-led RCA Revision v${nextRevisionNum} (${contributingFactors.join(', ') || 'Five Whys'}).`,
        nowIso
      ),
    ],
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };
}

export function reviewSafetyIncidentRca(params: {
  actor: SafetyIncidentActor;
  incident: PatientSafetyIncidentRecord;
  revisionNumber?: number;
  decision: Exclude<SafetyRcaReviewDecision, 'Pending Review'>;
  reviewNotes: string;
  nowIso?: string;
}): PatientSafetyIncidentRecord {
  const { actor, incident } = params;
  if (incident.status === 'Closed') {
    throw new Error('Closed incident records cannot be modified.');
  }
  if (!canActorAssignInvestigatorOrVerifyCapa(actor, incident.branchId)) {
    throw new Error('Only authorized Admin or Doctor reviewers can review Root Cause Analysis revisions.');
  }
  if (incident.investigationRevisions.length === 0) {
    throw new Error('No RCA revision exists to review.');
  }
  const targetRevNum = params.revisionNumber || incident.currentRcaRevisionNumber;
  const reviewNotes = sanitizeText(params.reviewNotes, 1000);
  if (reviewNotes.length < 4) {
    throw new Error('Review decision notes must be at least 4 characters.');
  }
  const nowIso = params.nowIso || new Date().toISOString();

  let found = false;
  const updatedRevisions = incident.investigationRevisions.map((rev) => {
    if (rev.revisionNumber !== targetRevNum) return rev;
    found = true;
    return {
      ...rev,
      reviewDecision: params.decision,
      reviewDecisionNotes: reviewNotes,
      reviewedByUid: actor.uid,
      reviewedByName: actor.name,
      reviewedByRole: actor.role,
      reviewedAt: nowIso,
    };
  });
  if (!found) {
    throw new Error(`RCA revision v${targetRevNum} was not found.`);
  }

  const nextStatus: SafetyIncidentStatus =
    params.decision === 'Accepted'
      ? incident.linkedCapaIds.length > 0
        ? 'Corrective Action Required'
        : 'Monitoring'
      : 'Under Investigation';

  return {
    ...incident,
    investigationRevisions: updatedRevisions,
    rcaReviewStatus: params.decision,
    status: nextStatus,
    originalSubmission: incident.originalSubmission,
    auditHistory: [
      ...incident.auditHistory,
      makeAuditEntry(
        'RcaReviewed',
        actor,
        `RCA v${targetRevNum} marked "${params.decision}": ${reviewNotes}`,
        nowIso
      ),
    ],
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };
}

export function isSafetyCapaOverdue(
  capa: Pick<PatientSafetyCapaRecord, 'status' | 'dueDate'>,
  referenceDateYmd: string
): boolean {
  if (
    capa.status === 'Verified' ||
    capa.status === 'Closed' ||
    capa.status === 'Rejected'
  ) {
    return false;
  }
  if (!isValidIsoDateYmd(capa.dueDate)) return false;
  return capa.dueDate < referenceDateYmd;
}

export function getEffectiveSafetyCapaStatus(
  capa: PatientSafetyCapaRecord,
  referenceDateYmd: string
): SafetyCapaStatus {
  if (isSafetyCapaOverdue(capa, referenceDateYmd)) {
    return 'Overdue';
  }
  return capa.status;
}

export function createSafetyCapaAction(params: {
  actor: SafetyIncidentActor;
  incident: PatientSafetyIncidentRecord;
  existingCapas: PatientSafetyCapaRecord[];
  actionType: SafetyCapaType;
  title: string;
  description: string;
  responsibleStaff: Pick<StaffMember, 'id' | 'uid' | 'name' | 'role' | 'branchId' | 'branchIds' | 'employmentStatus' | 'status'>;
  dueDate: string;
  priority: SafetyCapaPriority;
  verificationMethod: string;
  mandatoryForResolution?: boolean;
  nowIso?: string;
}): { capa: PatientSafetyCapaRecord; updatedIncident: PatientSafetyIncidentRecord } {
  const { actor, incident, responsibleStaff } = params;
  if (incident.status === 'Closed') {
    throw new Error('Cannot attach new CAPA actions to a Closed incident.');
  }
  if (!canActorCreateCapa(actor, incident)) {
    throw new Error('You do not have permission to create CAPA actions for this incident.');
  }
  if (responsibleStaff.employmentStatus === 'Inactive' || responsibleStaff.status === 'Inactive') {
    throw new Error('Responsible person must be an active staff member.');
  }
  if (responsibleStaff.role === 'Accountant') {
    throw new Error('Accountant accounts cannot be assigned safety CAPA actions.');
  }
  if (!canStaffAccessBranch(responsibleStaff, resolveRecordBranchId(incident.branchId))) {
    throw new Error(
      `${responsibleStaff.name} does not belong to branch "${incident.branchId}".`
    );
  }

  const title = sanitizeSingleLine(params.title, 200);
  const description = sanitizeText(params.description, 2000);
  const verificationMethod = sanitizeSingleLine(params.verificationMethod, 500);

  if (title.length < 3) {
    throw new Error('CAPA action title must be at least 3 characters.');
  }
  if (description.length < 5) {
    throw new Error('CAPA action description must be at least 5 characters.');
  }
  if (verificationMethod.length < 3) {
    throw new Error('Verification method is required.');
  }
  if (!isValidIsoDateYmd(params.dueDate)) {
    throw new Error('CAPA due date must follow YYYY-MM-DD format.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const dateYmd = nowIso.slice(0, 10);
  const capaId = `psicapa_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const capaReference = formatSafetyCapaReference(params.existingCapas.length, dateYmd);
  const responsibleUid = responsibleStaff.uid || responsibleStaff.id;
  const mandatory = params.mandatoryForResolution ?? true;

  const capa: PatientSafetyCapaRecord = {
    id: capaId,
    capaReference,
    incidentId: incident.id,
    incidentReference: incident.incidentReference,
    incidentCategory: incident.category,
    branchId: incident.branchId,
    department: incident.department,
    actionType: params.actionType,
    title,
    description,
    responsiblePersonUid: responsibleUid,
    responsiblePersonName: responsibleStaff.name,
    responsiblePersonRole: responsibleStaff.role,
    dueDate: params.dueDate,
    priority: params.priority,
    mandatoryForResolution: mandatory,
    status: 'Open',
    verificationMethod,
    completionEvidenceRefs: [],
    approvalStatus: 'Pending',
    auditHistory: [
      makeAuditEntry(
        'CapaLinked',
        actor,
        `Created ${params.actionType} action ${capaReference} for ${incident.incidentReference}, assigned to ${responsibleStaff.name} (due ${params.dueDate}).`,
        nowIso
      ),
    ],
    createdByUid: actor.uid,
    createdByName: actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const nextIncidentStatus: SafetyIncidentStatus =
    incident.status === 'Resolved' ? 'Corrective Action Required' : incident.status === 'Submitted' || incident.status === 'Acknowledged' || incident.status === 'Under Investigation' || incident.status === 'Root Cause Analysis'
      ? 'Corrective Action Required'
      : incident.status;

  const updatedIncident: PatientSafetyIncidentRecord = {
    ...incident,
    linkedCapaIds: Array.from(new Set([...incident.linkedCapaIds, capaId])),
    status: nextIncidentStatus,
    originalSubmission: incident.originalSubmission,
    auditHistory: [
      ...incident.auditHistory,
      makeAuditEntry(
        'CapaLinked',
        actor,
        `Linked ${params.actionType} CAPA ${capaReference} ("${title}") assigned to ${responsibleStaff.name}.`,
        nowIso
      ),
    ],
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };

  return { capa, updatedIncident };
}

export function updateSafetyCapaProgress(params: {
  actor: SafetyIncidentActor;
  capa: PatientSafetyCapaRecord;
  status: 'In Progress' | 'Pending Verification';
  progressNotes: string;
  completionEvidenceRefs?: string[];
  completionSummary?: string;
  nowIso?: string;
}): PatientSafetyCapaRecord {
  const { actor, capa } = params;
  if (capa.status === 'Closed' || capa.status === 'Verified') {
    throw new Error('Verified or closed CAPA actions cannot be moved back to in-progress.');
  }
  if (!canActorAccessSafetyIncidentModule(actor)) {
    throw new Error('Unauthorized role for CAPA updates.');
  }
  if (!canStaffAccessBranch(actor, resolveRecordBranchId(capa.branchId))) {
    throw new Error(`Branch access denied for CAPA ${capa.capaReference}.`);
  }

  const isAssignee = capa.responsiblePersonUid === actor.uid;
  const isSupervisor = actor.role === 'Admin' || actor.role === 'Doctor';
  if (!isAssignee && !isSupervisor) {
    throw new Error('Only the assigned owner or an Admin/Doctor may update CAPA progress.');
  }

  const progressNotes = sanitizeText(params.progressNotes, 2000);
  if (progressNotes.length < 4) {
    throw new Error('Progress notes (at least 4 characters) are required.');
  }
  const evidenceRefs = sanitizeDocumentReferences([
    ...capa.completionEvidenceRefs,
    ...(params.completionEvidenceRefs || []),
  ]);
  const completionSummary = sanitizeText(params.completionSummary, 2000);

  if (params.status === 'Pending Verification' && completionSummary.length < 5) {
    throw new Error('Provide a completion summary (at least 5 characters) when submitting CAPA for verification.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...capa,
    status: params.status,
    progressNotes,
    completionEvidenceRefs: evidenceRefs,
    ...(params.status === 'Pending Verification'
      ? {
          completionSummary,
          completedAt: nowIso,
          completedByUid: actor.uid,
          completedByName: actor.name,
          approvalStatus: 'Pending',
        }
      : {}),
    auditHistory: [
      ...capa.auditHistory,
      makeAuditEntry(
        'CapaUpdated',
        actor,
        `CAPA ${capa.capaReference} updated to "${params.status}": ${progressNotes}`,
        nowIso
      ),
    ],
    updatedAt: nowIso,
  };
}

export function verifyOrRejectSafetyCapa(params: {
  actor: SafetyIncidentActor;
  capa: PatientSafetyCapaRecord;
  decision: 'Verified' | 'Rejected';
  notes: string;
  nowIso?: string;
}): PatientSafetyCapaRecord {
  const { actor, capa, decision } = params;
  if (capa.status === 'Closed') {
    throw new Error('Closed CAPA records are locked.');
  }
  if (!canActorAssignInvestigatorOrVerifyCapa(actor, capa.branchId)) {
    throw new Error('Only authorized Admin or Doctor reviewers may verify or reject CAPA actions.');
  }

  const notes = sanitizeText(params.notes, 1000);
  if (notes.length < 4) {
    throw new Error('Verification or rejection notes must be at least 4 characters.');
  }
  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...capa,
    status: decision,
    reviewerUid: actor.uid,
    reviewerName: actor.name,
    reviewerRole: actor.role,
    approvalStatus: decision === 'Verified' ? 'Approved' : 'Rejected',
    ...(decision === 'Verified'
      ? {
          verificationNotes: notes,
          verifiedAt: nowIso,
        }
      : {
          rejectionReason: notes,
        }),
    auditHistory: [
      ...capa.auditHistory,
      makeAuditEntry(
        decision === 'Verified' ? 'CapaVerified' : 'CapaRejected',
        actor,
        `${capa.capaReference} ${decision}: ${notes}`,
        nowIso
      ),
    ],
    updatedAt: nowIso,
  };
}

export function closeSafetyCapaAction(params: {
  actor: SafetyIncidentActor;
  capa: PatientSafetyCapaRecord;
  closureNotes?: string;
  nowIso?: string;
}): PatientSafetyCapaRecord {
  const { actor, capa } = params;
  if (capa.status === 'Closed') {
    throw new Error('CAPA is already closed.');
  }
  if (!canActorAssignInvestigatorOrVerifyCapa(actor, capa.branchId)) {
    throw new Error('Only authorized Admin or Doctor staff can close a CAPA action.');
  }
  if (capa.status !== 'Verified') {
    throw new Error('CAPA must be Verified before it can be Closed.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...capa,
    status: 'Closed',
    closedAt: nowIso,
    closedByUid: actor.uid,
    auditHistory: [
      ...capa.auditHistory,
      makeAuditEntry(
        'CapaClosed',
        actor,
        `Closed verified CAPA ${capa.capaReference}${params.closureNotes ? `: ${params.closureNotes}` : '.'}`,
        nowIso
      ),
    ],
    updatedAt: nowIso,
  };
}

export function buildSafetyMonitoringDashboard(params: {
  incidents: PatientSafetyIncidentRecord[];
  capas: PatientSafetyCapaRecord[];
  branches: ClinicBranch[];
  actor?: SafetyIncidentActor | null;
  referenceDateYmd: string;
  selectedBranchId?: string;
}): SafetyMonitoringDashboardSummary {
  const { incidents, capas, branches, actor, referenceDateYmd, selectedBranchId } = params;
  if (!canActorAccessSafetyIncidentModule(actor)) {
    return {
      authorized: false,
      totalAccessible: 0,
      openIncidentsCount: 0,
      nearMissCount: 0,
      awaitingInvestigationCount: 0,
      pendingRootCauseReviewCount: 0,
      openCapaCount: 0,
      overdueCapaCount: 0,
      recentlyResolvedCount: 0,
      branchTrends: [],
      categoryTrends: [],
      nonPunitiveNotice: true,
    };
  }

  const visibleIncidents = filterSafetyIncidentsForActor(incidents, actor).filter(
    (inc) => !selectedBranchId || selectedBranchId === 'all' || inc.branchId === selectedBranchId
  );
  const visibleCapas = filterSafetyCapasForActor(capas, incidents, actor).filter(
    (c) => !selectedBranchId || selectedBranchId === 'all' || c.branchId === selectedBranchId
  );

  let openIncidentsCount = 0;
  let nearMissCount = 0;
  let awaitingInvestigationCount = 0;
  let pendingRootCauseReviewCount = 0;
  let recentlyResolvedCount = 0;

  const branchMap = new Map<
    string,
    {
      openIncidents: number;
      nearMisses: number;
      openCapas: number;
      overdueCapas: number;
      resolvedOrClosed: number;
    }
  >();

  const categoryMap = new Map<
    SafetyIncidentCategory,
    { totalCount: number; openCount: number; nearMissCount: number }
  >();

  const ensureBranch = (bid: string) => {
    const cur = branchMap.get(bid) || {
      openIncidents: 0,
      nearMisses: 0,
      openCapas: 0,
      overdueCapas: 0,
      resolvedOrClosed: 0,
    };
    branchMap.set(bid, cur);
    return cur;
  };

  for (const inc of visibleIncidents) {
    const bEntry = ensureBranch(inc.branchId);
    const cEntry = categoryMap.get(inc.category) || {
      totalCount: 0,
      openCount: 0,
      nearMissCount: 0,
    };
    cEntry.totalCount += 1;

    const isDone = inc.status === 'Resolved' || inc.status === 'Closed';
    if (inc.reportType === 'Near Miss') {
      nearMissCount += 1;
      bEntry.nearMisses += 1;
      cEntry.nearMissCount += 1;
    }
    if (!isDone) {
      if (inc.reportType === 'Incident') {
        openIncidentsCount += 1;
        bEntry.openIncidents += 1;
      }
      cEntry.openCount += 1;
    } else {
      recentlyResolvedCount += 1;
      bEntry.resolvedOrClosed += 1;
    }

    if (inc.status === 'Submitted' || inc.status === 'Acknowledged') {
      awaitingInvestigationCount += 1;
    }
    if (
      !isDone &&
      (inc.status === 'Root Cause Analysis' ||
        (inc.currentRcaRevisionNumber > 0 && inc.rcaReviewStatus !== 'Accepted'))
    ) {
      pendingRootCauseReviewCount += 1;
    }

    categoryMap.set(inc.category, cEntry);
  }

  let openCapaCount = 0;
  let overdueCapaCount = 0;

  for (const capa of visibleCapas) {
    const bEntry = ensureBranch(capa.branchId);
    const effStatus = getEffectiveSafetyCapaStatus(capa, referenceDateYmd);
    if (effStatus !== 'Verified' && effStatus !== 'Closed' && effStatus !== 'Rejected') {
      openCapaCount += 1;
      bEntry.openCapas += 1;
    }
    if (effStatus === 'Overdue') {
      overdueCapaCount += 1;
      bEntry.overdueCapas += 1;
    }
  }

  const branchTrends = Array.from(branchMap.entries()).map(([branchId, counts]) => {
    const br = (branches || []).find((b) => b.id === branchId);
    return {
      branchId,
      branchName: br ? br.name : branchId,
      ...counts,
    };
  });

  const categoryTrends = Array.from(categoryMap.entries()).map(([category, counts]) => ({
    category,
    ...counts,
  }));

  return {
    authorized: true,
    totalAccessible: visibleIncidents.length,
    openIncidentsCount,
    nearMissCount,
    awaitingInvestigationCount,
    pendingRootCauseReviewCount,
    openCapaCount,
    overdueCapaCount,
    recentlyResolvedCount,
    branchTrends,
    categoryTrends,
    nonPunitiveNotice: true,
  };
}

/**
 * Generates privacy-scrubbed dashboard-triggered reminder payloads (without claiming cron automation)
 * and without leaking patient PII or confidential reporter names.
 */
export function evaluateSafetyIncidentReminders(params: {
  incidents: PatientSafetyIncidentRecord[];
  capas: PatientSafetyCapaRecord[];
  referenceDateYmd: string;
}): SafetyReminderCandidate[] {
  const { incidents, capas, referenceDateYmd } = params;
  const reminders: SafetyReminderCandidate[] = [];

  for (const inc of incidents) {
    if (inc.status === 'Resolved' || inc.status === 'Closed') continue;
    if (inc.investigationDueDate && isValidIsoDateYmd(inc.investigationDueDate)) {
      if (inc.investigationDueDate <= referenceDateYmd) {
        reminders.push({
          type: 'psi_investigation_due',
          recordId: inc.id,
          referenceCode: inc.incidentReference,
          branchId: inc.branchId,
          recipientUid: inc.assignedInvestigatorUid,
          recipientRoles: inc.assignedInvestigatorUid ? [] : ['Admin', 'Doctor'],
          details: `${inc.category} (${inc.status}) due ${inc.investigationDueDate}`,
          dedupKey: `psi_investigation_due__${inc.id}__${referenceDateYmd}`,
        });
      }
    }
  }

  const refDateMs = Date.parse(`${referenceDateYmd}T00:00:00Z`);
  for (const capa of capas) {
    const effStatus = getEffectiveSafetyCapaStatus(capa, referenceDateYmd);
    if (effStatus === 'Verified' || effStatus === 'Closed' || effStatus === 'Rejected') continue;
    if (effStatus === 'Overdue') {
      reminders.push({
        type: 'psi_capa_overdue',
        recordId: capa.id,
        referenceCode: capa.capaReference,
        branchId: capa.branchId,
        recipientUid: capa.responsiblePersonUid,
        recipientRoles: ['Admin', 'Doctor'],
        details: `${capa.actionType} CAPA for ${capa.incidentReference} overdue (due ${capa.dueDate})`,
        dedupKey: `psi_capa_overdue__${capa.id}__${referenceDateYmd}`,
      });
    } else if (isValidIsoDateYmd(capa.dueDate) && Number.isFinite(refDateMs)) {
      const dueMs = Date.parse(`${capa.dueDate}T00:00:00Z`);
      const daysUntil = Math.round((dueMs - refDateMs) / 86400000);
      if (daysUntil >= 0 && daysUntil <= 3) {
        reminders.push({
          type: 'psi_capa_due_soon',
          recordId: capa.id,
          referenceCode: capa.capaReference,
          branchId: capa.branchId,
          recipientUid: capa.responsiblePersonUid,
          recipientRoles: [],
          details: `${capa.actionType} CAPA for ${capa.incidentReference} due ${capa.dueDate}`,
          dedupKey: `psi_capa_due_soon__${capa.id}__${referenceDateYmd}`,
        });
      }
    }
  }

  return reminders;
}

/**
 * Produces a strictly non-PII, sanitized summary CSV string for governance reviews.
 */
export function exportSanitizedSafetySummaryCsv(
  incidents: PatientSafetyIncidentRecord[],
  capas: PatientSafetyCapaRecord[],
  actor: SafetyIncidentActor,
  referenceDateYmd: string
): string {
  const visible = filterSafetyIncidentsForActor(incidents, actor);
  const headers = [
    'Reference',
    'Type',
    'Category',
    'Branch',
    'Department',
    'OccurredAt',
    'Status',
    'Reporter',
    'Investigator',
    'RCA Revisions',
    'Open/Overdue CAPAs',
  ];

  const escapeCsv = (val: string | number) => {
    const s = String(val ?? '');
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };

  const rows = visible.map((inc) => {
    const linked = capas.filter((c) => c.incidentId === inc.id);
    const activeCapaCount = linked.filter((c) => {
      const eff = getEffectiveSafetyCapaStatus(c, referenceDateYmd);
      return eff !== 'Verified' && eff !== 'Closed' && eff !== 'Rejected';
    }).length;
    return [
      inc.incidentReference,
      inc.reportType,
      inc.category,
      inc.branchId,
      scrubSensitiveTextForSummary(inc.department, 60),
      inc.occurredAt,
      inc.status,
      inc.confidentialReport ? 'Confidential Reporter' : scrubSensitiveTextForSummary(inc.reporterName, 60),
      inc.assignedInvestigatorName ? scrubSensitiveTextForSummary(inc.assignedInvestigatorName, 60) : 'Unassigned',
      inc.currentRcaRevisionNumber,
      activeCapaCount,
    ]
      .map(escapeCsv)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}
