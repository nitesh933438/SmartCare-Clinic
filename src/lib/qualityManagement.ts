import {
  AccountStatus,
  Appointment,
  CleaningTaskRecord,
  ClinicBranch,
  ClinicalQaReviewCase,
  ClinicalSafetyObservationRecord,
  ComplaintTrendAggregate,
  Consultation,
  EmergencyIncidentRecord,
  InfectionControlIncidentRecord,
  InvestigationReviewerDecision,
  MaintenanceRequestRecord,
  PatientComplaintRecord,
  PatientFeedbackRecord,
  QipMilestone,
  QipReviewEntry,
  QualityAuditHistoryEntry,
  QualityCapaLinkedType,
  QualityCapaRecord,
  QualityDashboardMetrics,
  QualityImprovementProject,
  QualityImprovementProjectStatus,
  QualityIndicatorCategory,
  QualityIndicatorComputedMetricKey,
  QualityIndicatorConfig,
  QualityIndicatorMeasurementMethod,
  QualityIndicatorResultSnapshot,
  QualityManagementReviewRecord,
  QualityReportingPeriodType,
  QualityTargetDirection,
  RcaAnalysisVersion,
  RcaFishboneCategories,
  RcaFiveWhysEntry,
  SafetyInvestigationCase,
  SafetyInvestigationCategory,
  SafetyInvestigationSeverity,
  SafetyInvestigationSourceModule,
  SafetyInvestigationStatus,
  StaffMember,
  StaffRole,
  WasteComplianceExceptionRecord,
  WorkOrderRecord,
} from '../types/clinic';
import { canStaffAccessBranch } from './branchIsolation';

export interface QualityActorContext {
  uid: string;
  name: string;
  role?: StaffRole;
  status?: AccountStatus | StaffMember['status'];
  branchId?: string;
  branchIds?: string[];
}

export const QUALITY_NON_ACCREDITATION_DISCLAIMER =
  'Internal clinic quality indicators and improvement projects reflect clinic-configured operational targets only and do not represent external accreditation, regulatory compliance, or clinical benchmark standards.';

export const QUALITY_NO_AUTO_LIABILITY_NOTICE =
  'Root Cause Analysis (RCA) and investigation reviews are human-authored operational reviews intended solely for process improvement. The system never determines clinical fault, medical negligence, diagnosis, or legal liability.';

export const QUALITY_INDICATOR_CATEGORIES: QualityIndicatorCategory[] = [
  'Operational Flow',
  'Documentation Quality',
  'Hygiene & Environmental',
  'Facility & Equipment',
  'Patient Experience',
  'Safety Governance',
];

export const QUALITY_COMPUTED_METRICS: Array<{
  key: QualityIndicatorComputedMetricKey;
  label: string;
  defaultUnit: string;
  defaultDirection: QualityTargetDirection;
  category: QualityIndicatorCategory;
  sourceDescription: string;
}> = [
  {
    key: 'appointment_wait_minutes',
    label: 'Average Appointment Waiting Time',
    defaultUnit: 'min',
    defaultDirection: 'at_most',
    category: 'Operational Flow',
    sourceDescription: 'Computed from checkedInAt to calledAt timestamps across clinic appointments.',
  },
  {
    key: 'consultation_completion_pct',
    label: 'Consultation Documentation Completion Rate',
    defaultUnit: '%',
    defaultDirection: 'at_least',
    category: 'Documentation Quality',
    sourceDescription: 'Computed from consultations matching completed appointments with diagnosis & notes.',
  },
  {
    key: 'qa_documentation_completeness_pct',
    label: 'Clinical QA Documentation Resolution Rate',
    defaultUnit: '%',
    defaultDirection: 'at_least',
    category: 'Documentation Quality',
    sourceDescription: 'Computed from Phase 48 Clinical QA Review Cases marked Resolved or Closed.',
  },
  {
    key: 'cleaning_completion_pct',
    label: 'IPC Cleaning Task Completion Rate',
    defaultUnit: '%',
    defaultDirection: 'at_least',
    category: 'Hygiene & Environmental',
    sourceDescription: 'Computed from Phase 63 IPC cleaning task completion records.',
  },
  {
    key: 'maintenance_completion_pct',
    label: 'Equipment & Facility Work Order Completion Rate',
    defaultUnit: '%',
    defaultDirection: 'at_least',
    category: 'Facility & Equipment',
    sourceDescription: 'Computed from Phase 60 Work Orders marked Completed out of active/non-cancelled work orders.',
  },
  {
    key: 'complaint_resolution_hours',
    label: 'Average Patient Complaint Resolution Time',
    defaultUnit: 'hrs',
    defaultDirection: 'at_most',
    category: 'Patient Experience',
    sourceDescription: 'Computed from Phase 42 resolved/closed patient complaint timestamps without patient PII.',
  },
];

export const SAFETY_INVESTIGATION_CATEGORIES: SafetyInvestigationCategory[] = [
  'Medication & Dispensing Process',
  'Documentation & Handoff Process',
  'Infection Prevention & Cleaning Breach',
  'Equipment & Facility Safety',
  'Emergency & Fire Response',
  'Patient Access & Waiting Flow',
  'Other Safety Process Review',
];

export const SAFETY_INVESTIGATION_SEVERITIES: SafetyInvestigationSeverity[] = [
  'Low',
  'Medium',
  'High',
  'Critical',
];

// ---------------------------------------------------------------------------
// 1. ZERO-PII & PRIVATE EVIDENCE KEY GOVERNANCE
// ---------------------------------------------------------------------------

const QUALITY_PII_PATTERNS: RegExp[] = [
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i,
  /(?:\+91[\s-]?)?[6-9]\d{9}\b/,
  /\bpatient\s*name\b/i,
  /\bpatient\s*phone\b/i,
  /\bmobile\s*number\b/i,
  /\baadhaar\b/i,
  /\bmrn\b[:\s-]*/i,
  /\bdiagnosis\b[:\s-]*/i,
  /\bprescription\s*details?\b[:\s-]*/i,
];

export function assertZeroQualityPii(text: string, fieldLabel: string): string {
  const normalized = String(text || '').trim();
  for (const pattern of QUALITY_PII_PATTERNS) {
    if (pattern.test(normalized)) {
      throw new Error(
        `${fieldLabel} must not contain patient PII, contact details, or direct clinical diagnoses.`
      );
    }
  }
  return normalized;
}

export function sanitizeQualityText(text: string, maxLen: number = 1200): string {
  let clean = String(text || '').replace(/[\r\n]+/g, ' ').trim();
  clean = clean.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[redacted-email]');
  clean = clean.replace(/(?:\+91[\s-]?)?[6-9]\d{9}\b/g, '[redacted-phone]');
  if (clean.length > maxLen) {
    clean = clean.slice(0, maxLen).trim();
  }
  return clean;
}

export function validateQualityEvidenceKeys(keys?: string[]): string[] {
  if (!keys || keys.length === 0) return [];
  const cleaned: string[] = [];
  for (const raw of keys) {
    const key = String(raw || '').trim();
    if (!key) continue;
    if (/^https?:\/\//i.test(key) || /^data:/i.test(key)) {
      throw new Error(
        'Public URLs and inline binary payloads are not permitted; provide private document storage keys (e.g. private/quality/...).'
      );
    }
    if (!key.startsWith('private/') && !key.startsWith('quality-docs/')) {
      throw new Error(
        'Evidence attachments must reference the clinic private document storage namespace (private/...).'
      );
    }
    if (key.length > 256) {
      throw new Error('Document storage key must be 256 characters or fewer.');
    }
    cleaned.push(key);
  }
  return Array.from(new Set(cleaned)).slice(0, 10);
}

// ---------------------------------------------------------------------------
// 2. ROLE & BRANCH AUTHORIZATION HELPERS
// ---------------------------------------------------------------------------

function isActorActive(actor?: QualityActorContext | null): boolean {
  if (!actor || !actor.uid || !actor.role) return false;
  if (actor.status === 'suspended' || actor.status === 'rejected' || actor.status === 'Inactive') {
    return false;
  }
  return true;
}

function assertActorBranchAccess(actor: QualityActorContext, branchId: string): void {
  if (branchId === 'ALL') {
    if (actor.role !== 'Admin') {
      throw new Error('Only Admin users can manage clinic-wide (ALL branches) quality records.');
    }
    return;
  }
  if (
    !canStaffAccessBranch(
      {
        role: actor.role || 'Receptionist',
        branchId: actor.branchId,
        branchIds: actor.branchIds,
      },
      branchId
    )
  ) {
    throw new Error(`Access denied for branch ${branchId}.`);
  }
}

export function canRoleViewQualityModule(role?: StaffRole): boolean {
  return (
    role === 'Admin' ||
    role === 'Doctor' ||
    role === 'Receptionist' ||
    role === 'Pharmacist' ||
    role === 'Accountant'
  );
}

export function canRoleConfigureQualityIndicators(role?: StaffRole): boolean {
  return role === 'Admin';
}

export function canRoleRecordManualIndicatorResult(role?: StaffRole): boolean {
  return role === 'Admin' || role === 'Doctor' || role === 'Receptionist' || role === 'Pharmacist';
}

export function canRoleManageQips(role?: StaffRole): boolean {
  return role === 'Admin';
}

export function canRoleReviewQip(role?: StaffRole, isOwner: boolean = false): boolean {
  return role === 'Admin' || role === 'Doctor' || (isOwner && role !== 'Accountant');
}

export function canRoleCreateOrAssignInvestigation(role?: StaffRole): boolean {
  return role === 'Admin';
}

export function canRoleViewInvestigationCase(role?: StaffRole): boolean {
  return (
    role === 'Admin' ||
    role === 'Doctor' ||
    role === 'Pharmacist' ||
    role === 'Receptionist'
  );
}

export function canRoleViewConfidentialInvestigation(role?: StaffRole): boolean {
  return role === 'Admin' || role === 'Doctor';
}

export function canRoleAuthorRca(
  actor: QualityActorContext,
  investigation?: Pick<SafetyInvestigationCase, 'ownerUid' | 'category'>
): boolean {
  if (!isActorActive(actor)) return false;
  if (actor.role === 'Admin' || actor.role === 'Doctor') return true;
  if (actor.role === 'Pharmacist') {
    return (
      investigation?.ownerUid === actor.uid ||
      investigation?.category === 'Medication & Dispensing Process'
    );
  }
  return false;
}

export function canRoleReviewRcaDecision(role?: StaffRole): boolean {
  return role === 'Admin' || role === 'Doctor';
}

export function canRoleCreateOrAssignCapa(role?: StaffRole): boolean {
  return role === 'Admin' || role === 'Doctor';
}

export function canRoleUpdateCapaProgress(
  actor: QualityActorContext,
  capa: Pick<QualityCapaRecord, 'assignedToUid'>
): boolean {
  if (!isActorActive(actor)) return false;
  if (actor.role === 'Accountant') return false;
  if (actor.role === 'Admin' || actor.role === 'Doctor') return true;
  return capa.assignedToUid === actor.uid;
}

export function canRoleVerifyCapa(
  actor: QualityActorContext,
  capa: Pick<QualityCapaRecord, 'assignedToUid' | 'completedByUid'>
): boolean {
  if (!isActorActive(actor)) return false;
  if (actor.role !== 'Admin' && actor.role !== 'Doctor') return false;
  // Independent verification requirement: verifier cannot be the assignee or the person who completed the action.
  if (capa.assignedToUid === actor.uid) return false;
  if (capa.completedByUid && capa.completedByUid === actor.uid) return false;
  return true;
}

export function canRoleManageReviews(role?: StaffRole): boolean {
  return role === 'Admin';
}

export function canRoleViewManagementReviews(role?: StaffRole): boolean {
  return role === 'Admin' || role === 'Doctor' || role === 'Accountant';
}

export function canRoleViewQualityFinancialSummary(role?: StaffRole): boolean {
  return role === 'Admin' || role === 'Accountant';
}

export function sanitizeInvestigationForViewer(
  record: SafetyInvestigationCase,
  viewerRole?: StaffRole
): SafetyInvestigationCase | null {
  if (!canRoleViewInvestigationCase(viewerRole)) {
    return null;
  }
  if (canRoleViewConfidentialInvestigation(viewerRole)) {
    return record;
  }
  const { restrictedClinicalInvestigationNotes: _redacted, ...safeCopy } = record;
  return {
    ...safeCopy,
    restrictedClinicalInvestigationNotes: undefined,
  };
}

// ---------------------------------------------------------------------------
// 3. REFERENCE CODE FORMATTERS & HELPERS
// ---------------------------------------------------------------------------

function makeCode(prefix: string, existingCount: number, dateIso?: string): string {
  const year = (dateIso || new Date().toISOString().split('T')[0]).slice(0, 4);
  const seq = Math.max(1, existingCount + 1);
  return `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
}

export function formatQualityIndicatorCode(existingCount: number, dateIso?: string): string {
  return makeCode('QIND', existingCount, dateIso);
}

export function formatSafetyInvestigationCode(existingCount: number, dateIso?: string): string {
  return makeCode('QINV', existingCount, dateIso);
}

export function formatQualityCapaCode(existingCount: number, dateIso?: string): string {
  return makeCode('QCAP', existingCount, dateIso);
}

export function formatQualityProjectCode(existingCount: number, dateIso?: string): string {
  return makeCode('QPRJ', existingCount, dateIso);
}

export function formatManagementReviewCode(existingCount: number, dateIso?: string): string {
  return makeCode('QMREV', existingCount, dateIso);
}

export function isTargetMet(
  measuredValue: number,
  targetValue: number,
  direction: QualityTargetDirection
): boolean {
  if (direction === 'at_most') {
    return measuredValue <= targetValue;
  }
  return measuredValue >= targetValue;
}

export function isInvestigationOverdue(
  investigation: Pick<SafetyInvestigationCase, 'status' | 'dueDate'>,
  referenceDateIso: string = new Date().toISOString().split('T')[0]
): boolean {
  if (investigation.status === 'Closed') return false;
  return Boolean(investigation.dueDate && investigation.dueDate < referenceDateIso);
}

export function isCapaOverdue(
  capa: Pick<QualityCapaRecord, 'status' | 'targetDate'>,
  referenceDateIso: string = new Date().toISOString().split('T')[0]
): boolean {
  if (capa.status === 'Verified' || capa.status === 'Rejected' || capa.status === 'Completed') {
    return false;
  }
  return Boolean(capa.targetDate && capa.targetDate < referenceDateIso);
}

function buildAuditEntry(
  action: string,
  actor: QualityActorContext,
  details: string
): QualityAuditHistoryEntry {
  return {
    id: `qhist-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    timestamp: new Date().toISOString(),
    action,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role || 'Admin',
    details: sanitizeQualityText(details, 300),
  };
}

// ---------------------------------------------------------------------------
// 4. QUALITY INDICATORS & REAL COMPUTED METRICS ENGINE
// ---------------------------------------------------------------------------

export function createQualityIndicatorConfig(params: {
  actor: QualityActorContext;
  branchId: string;
  name: string;
  description: string;
  category: QualityIndicatorCategory;
  measurementMethod: QualityIndicatorMeasurementMethod;
  computedMetricKey?: QualityIndicatorComputedMetricKey;
  unit: string;
  targetValue: number;
  targetDirection: QualityTargetDirection;
  reportingPeriodType: QualityReportingPeriodType;
  existingIndicators: QualityIndicatorConfig[];
}): QualityIndicatorConfig {
  if (!isActorActive(params.actor) || !canRoleConfigureQualityIndicators(params.actor.role)) {
    throw new Error('Only authorized Admin users can configure clinic quality indicators.');
  }
  assertActorBranchAccess(params.actor, params.branchId);
  const name = assertZeroQualityPii(params.name, 'Indicator name');
  const description = assertZeroQualityPii(params.description, 'Indicator description');
  if (name.length < 3 || name.length > 140) {
    throw new Error('Indicator name must be between 3 and 140 characters.');
  }
  if (description.length < 5 || description.length > 600) {
    throw new Error('Indicator description must be between 5 and 600 characters.');
  }
  if (params.measurementMethod === 'Computed' && !params.computedMetricKey) {
    throw new Error('Computed indicators require selecting an operational clinic metric source.');
  }
  if (!Number.isFinite(params.targetValue) || params.targetValue < 0) {
    throw new Error('Target value must be a valid non-negative number.');
  }

  const nowIso = new Date().toISOString();
  const code = formatQualityIndicatorCode(params.existingIndicators.length, nowIso.split('T')[0]);
  return {
    id: `qind-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    indicatorCode: code,
    branchId: params.branchId,
    name,
    description,
    category: params.category,
    measurementMethod: params.measurementMethod,
    ...(params.computedMetricKey ? { computedMetricKey: params.computedMetricKey } : {}),
    unit: params.unit.trim() || '%',
    targetValue: Number(params.targetValue),
    targetDirection: params.targetDirection,
    reportingPeriodType: params.reportingPeriodType,
    active: true,
    nonAccreditationDisclaimer: true,
    configuredByUid: params.actor.uid,
    configuredByName: params.actor.name,
    configuredByRole: params.actor.role!,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function updateQualityIndicatorConfig(params: {
  actor: QualityActorContext;
  indicator: QualityIndicatorConfig;
  updates: Partial<
    Pick<
      QualityIndicatorConfig,
      'name' | 'description' | 'targetValue' | 'targetDirection' | 'reportingPeriodType' | 'active'
    >
  >;
}): QualityIndicatorConfig {
  if (!isActorActive(params.actor) || !canRoleConfigureQualityIndicators(params.actor.role)) {
    throw new Error('Only authorized Admin users can update quality indicator configuration.');
  }
  assertActorBranchAccess(params.actor, params.indicator.branchId);
  const nextName =
    params.updates.name !== undefined
      ? assertZeroQualityPii(params.updates.name, 'Indicator name')
      : params.indicator.name;
  const nextDesc =
    params.updates.description !== undefined
      ? assertZeroQualityPii(params.updates.description, 'Indicator description')
      : params.indicator.description;
  const nextTarget =
    params.updates.targetValue !== undefined
      ? Number(params.updates.targetValue)
      : params.indicator.targetValue;
  if (!Number.isFinite(nextTarget) || nextTarget < 0) {
    throw new Error('Target value must be a non-negative number.');
  }
  return {
    ...params.indicator,
    name: nextName,
    description: nextDesc,
    targetValue: nextTarget,
    targetDirection: params.updates.targetDirection ?? params.indicator.targetDirection,
    reportingPeriodType: params.updates.reportingPeriodType ?? params.indicator.reportingPeriodType,
    active: params.updates.active ?? params.indicator.active,
    updatedAt: new Date().toISOString(),
  };
}

export function computeQualityIndicatorMetricValue(params: {
  metricKey: QualityIndicatorComputedMetricKey;
  branchId: string; // 'ALL' or specific branchId
  appointments: Appointment[];
  consultations: Consultation[];
  clinicalQaCases: ClinicalQaReviewCase[];
  cleaningTasks: CleaningTaskRecord[];
  workOrders: WorkOrderRecord[];
  maintenanceRequests: MaintenanceRequestRecord[];
  patientComplaints: PatientComplaintRecord[];
}): { measuredValue: number; sampleSize: number; computationNote: string } {
  const matchesBranch = (itemBranchId?: string): boolean => {
    if (params.branchId === 'ALL') return true;
    return !itemBranchId || itemBranchId === params.branchId;
  };

  switch (params.metricKey) {
    case 'appointment_wait_minutes': {
      const waits: number[] = [];
      for (const appt of params.appointments) {
        if (!matchesBranch(appt.branchId)) continue;
        if (!appt.checkedInAt || !appt.calledAt) continue;
        const checkedMs = Date.parse(appt.checkedInAt);
        const calledMs = Date.parse(appt.calledAt);
        if (!Number.isFinite(checkedMs) || !Number.isFinite(calledMs) || calledMs < checkedMs) {
          continue;
        }
        const diffMin = Math.round(((calledMs - checkedMs) / 60000) * 10) / 10;
        if (diffMin <= 240) waits.push(diffMin);
      }
      if (waits.length === 0) {
        return {
          measuredValue: 0,
          sampleSize: 0,
          computationNote: 'No checked-in-to-called timestamps recorded in selected scope.',
        };
      }
      const avg = Math.round((waits.reduce((sum, v) => sum + v, 0) / waits.length) * 10) / 10;
      return {
        measuredValue: avg,
        sampleSize: waits.length,
        computationNote: `Average wait across ${waits.length} checked-in appointments.`,
      };
    }

    case 'consultation_completion_pct': {
      const completedAppts = params.appointments.filter(
        (a) => matchesBranch(a.branchId) && a.status === 'Completed'
      );
      if (completedAppts.length === 0) {
        const scopedConsults = params.consultations.filter((c) => matchesBranch(c.branchId));
        const complete = scopedConsults.filter(
          (c) => Boolean(c.diagnosis?.trim()) && Boolean(c.clinicalNotes?.trim())
        );
        const pct =
          scopedConsults.length > 0
            ? Math.round((complete.length / scopedConsults.length) * 1000) / 10
            : 0;
        return {
          measuredValue: pct,
          sampleSize: scopedConsults.length,
          computationNote: `Evaluated across ${scopedConsults.length} consultation records.`,
        };
      }
      const consultByPatientDate = new Set(
        params.consultations
          .filter((c) => matchesBranch(c.branchId) && Boolean(c.diagnosis?.trim()))
          .map((c) => `${c.patientId}::${c.date}`)
      );
      const matched = completedAppts.filter((a) =>
        consultByPatientDate.has(`${a.patientId}::${a.date}`)
      ).length;
      const pct = Math.round((matched / completedAppts.length) * 1000) / 10;
      return {
        measuredValue: pct,
        sampleSize: completedAppts.length,
        computationNote: `${matched} of ${completedAppts.length} completed visits have documented consultations.`,
      };
    }

    case 'qa_documentation_completeness_pct': {
      const scopedQa = params.clinicalQaCases.filter((c) => matchesBranch(c.branchId));
      if (scopedQa.length === 0) {
        return {
          measuredValue: 100,
          sampleSize: 0,
          computationNote: 'No open or closed QA documentation cases recorded in selected scope.',
        };
      }
      const closedOrResolved = scopedQa.filter(
        (c) => c.status === 'Resolved' || c.status === 'Closed'
      ).length;
      const pct = Math.round((closedOrResolved / scopedQa.length) * 1000) / 10;
      return {
        measuredValue: pct,
        sampleSize: scopedQa.length,
        computationNote: `${closedOrResolved} of ${scopedQa.length} QA review cases resolved/closed.`,
      };
    }

    case 'cleaning_completion_pct': {
      const scopedTasks = params.cleaningTasks.filter((t) => matchesBranch(t.branchId));
      if (scopedTasks.length === 0) {
        return {
          measuredValue: 0,
          sampleSize: 0,
          computationNote: 'No IPC cleaning tasks recorded in selected scope.',
        };
      }
      const done = scopedTasks.filter((t) => t.status === 'Completed').length;
      const pct = Math.round((done / scopedTasks.length) * 1000) / 10;
      return {
        measuredValue: pct,
        sampleSize: scopedTasks.length,
        computationNote: `${done} of ${scopedTasks.length} scheduled cleaning tasks completed.`,
      };
    }

    case 'maintenance_completion_pct': {
      const activeOrders = params.workOrders.filter(
        (w) => matchesBranch(w.branchId) && w.status !== 'Cancelled'
      );
      if (activeOrders.length > 0) {
        const completed = activeOrders.filter((w) => w.status === 'Completed').length;
        const pct = Math.round((completed / activeOrders.length) * 1000) / 10;
        return {
          measuredValue: pct,
          sampleSize: activeOrders.length,
          computationNote: `${completed} of ${activeOrders.length} active maintenance work orders completed.`,
        };
      }
      const activeReqs = params.maintenanceRequests.filter(
        (r) => matchesBranch(r.branchId) && r.status !== 'Cancelled' && r.status !== 'Rejected'
      );
      if (activeReqs.length === 0) {
        return {
          measuredValue: 0,
          sampleSize: 0,
          computationNote: 'No maintenance work orders recorded in selected scope.',
        };
      }
      const completedReqs = activeReqs.filter((r) => r.status === 'Completed').length;
      return {
        measuredValue: Math.round((completedReqs / activeReqs.length) * 1000) / 10,
        sampleSize: activeReqs.length,
        computationNote: `${completedReqs} of ${activeReqs.length} maintenance requests completed.`,
      };
    }

    case 'complaint_resolution_hours': {
      const resolved = params.patientComplaints.filter(
        (c) => matchesBranch(c.branchId) && c.resolvedAt && c.createdAt
      );
      const durations: number[] = [];
      for (const comp of resolved) {
        const start = Date.parse(comp.createdAt);
        const end = Date.parse(comp.resolvedAt!);
        if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
          durations.push(Math.round(((end - start) / 3600000) * 10) / 10);
        }
      }
      if (durations.length === 0) {
        return {
          measuredValue: 0,
          sampleSize: 0,
          computationNote: 'No resolved patient complaints with resolution timestamps in selected scope.',
        };
      }
      const avgHrs =
        Math.round((durations.reduce((s, d) => s + d, 0) / durations.length) * 10) / 10;
      return {
        measuredValue: avgHrs,
        sampleSize: durations.length,
        computationNote: `Computed across ${durations.length} resolved patient complaints (zero PII).`,
      };
    }
    default:
      return {
        measuredValue: 0,
        sampleSize: 0,
        computationNote: 'Metric computation not defined or applicable in current scope.',
      };
  }
}

export function createQualityIndicatorResultSnapshot(params: {
  actor: QualityActorContext;
  indicator: QualityIndicatorConfig;
  branchId: string;
  reportingPeriod: string; // e.g. '2026-12' or '2026-Q4'
  measuredValue: number;
  valueSource: 'Measured' | 'Manual';
  sampleSize?: number;
  notes?: string;
}): QualityIndicatorResultSnapshot {
  if (!isActorActive(params.actor) || !canRoleRecordManualIndicatorResult(params.actor.role)) {
    throw new Error('You do not have permission to record quality indicator results.');
  }
  if (params.valueSource === 'Manual' && !canRoleRecordManualIndicatorResult(params.actor.role)) {
    throw new Error('Unauthorized manual quality indicator entry.');
  }
  assertActorBranchAccess(params.actor, params.branchId);

  if (params.indicator.measurementMethod === 'Manual' && params.valueSource === 'Measured') {
    throw new Error('Manual indicators must record results tagged with valueSource = Manual.');
  }
  if (!Number.isFinite(params.measuredValue) || params.measuredValue < 0) {
    throw new Error('Measured value must be a valid non-negative number.');
  }
  const period = params.reportingPeriod.trim();
  if (!/^\d{4}-(\d{2}|Q[1-4])$/.test(period)) {
    throw new Error('Reporting period must follow YYYY-MM or YYYY-Q1..Q4 format.');
  }

  const safeNotes = params.notes ? assertZeroQualityPii(params.notes, 'Snapshot notes') : undefined;
  const met = isTargetMet(
    params.measuredValue,
    params.indicator.targetValue,
    params.indicator.targetDirection
  );

  return {
    id: `qres-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    indicatorId: params.indicator.id,
    indicatorCode: params.indicator.indicatorCode,
    indicatorName: params.indicator.name,
    branchId: params.branchId,
    reportingPeriod: period,
    valueSource: params.valueSource,
    measuredValue: Math.round(params.measuredValue * 10) / 10,
    unit: params.indicator.unit,
    targetValue: params.indicator.targetValue,
    targetDirection: params.indicator.targetDirection,
    targetMet: met,
    sampleSize: Math.max(0, Math.round(params.sampleSize ?? (params.valueSource === 'Manual' ? 1 : 0))),
    ...(safeNotes ? { notes: safeNotes } : {}),
    recordedByUid: params.actor.uid,
    recordedByName: params.actor.name,
    recordedByRole: params.actor.role!,
    immutableSnapshot: true,
    createdAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// 5. PATIENT SAFETY INCIDENT INVESTIGATION & DUPLICATE-LINK PROTECTION
// ---------------------------------------------------------------------------

export interface LinkableSourceIncidentSummary {
  sourceModule: Exclude<SafetyInvestigationSourceModule, 'standalone'>;
  sourceRecordId: string;
  sourceReferenceCode: string;
  branchId: string;
  categorySuggestion: SafetyInvestigationCategory;
  severitySuggestion: SafetyInvestigationSeverity;
  incidentDate: string;
  safeOperationalTitle: string;
  safeOperationalSummary: string;
  alreadyLinkedInvestigationCode?: string;
}

export function listLinkableIncidentsForQualityInvestigation(params: {
  actor: QualityActorContext;
  branchId?: string;
  clinicalSafetyObservations: ClinicalSafetyObservationRecord[];
  emergencyIncidents: EmergencyIncidentRecord[];
  ipcIncidents: InfectionControlIncidentRecord[];
  wasteExceptions: WasteComplianceExceptionRecord[];
  existingInvestigations: SafetyInvestigationCase[];
}): LinkableSourceIncidentSummary[] {
  const linkedByKey = new Map<string, string>();
  for (const inv of params.existingInvestigations) {
    if (inv.sourceModule !== 'standalone' && inv.sourceRecordId) {
      linkedByKey.set(`${inv.sourceModule}::${inv.sourceRecordId}`, inv.investigationCode);
    }
  }

  const branchAllowed = (bid: string): boolean => {
    if (params.branchId && params.branchId !== 'ALL' && bid !== params.branchId) return false;
    return canStaffAccessBranch(
      {
        role: params.actor.role || 'Receptionist',
        branchId: params.actor.branchId,
        branchIds: params.actor.branchIds,
      },
      bid
    );
  };

  const results: LinkableSourceIncidentSummary[] = [];

  for (const obs of params.clinicalSafetyObservations) {
    if (!branchAllowed(obs.branchId)) continue;
    const riskCat = obs.doctorAssessment?.riskCategory;
    const sev: SafetyInvestigationSeverity =
      riskCat === 'Urgent Review'
        ? 'Critical'
        : riskCat === 'High'
        ? 'High'
        : riskCat === 'Moderate'
        ? 'Medium'
        : 'Low';
    results.push({
      sourceModule: 'clinicalSafety',
      sourceRecordId: obs.id,
      sourceReferenceCode: obs.safetyReference,
      branchId: obs.branchId,
      categorySuggestion:
        obs.category === 'Medication Safety Concern'
          ? 'Medication & Dispensing Process'
          : obs.category === 'Clinical Documentation Concern'
          ? 'Documentation & Handoff Process'
          : 'Other Safety Process Review',
      severitySuggestion: sev,
      incidentDate: obs.reportedAt.split('T')[0],
      // Strip patientName/patientCode/clinical notes strictly to non-PII summary
      safeOperationalTitle: `Process review for Clinical Safety Ref ${obs.safetyReference} (${obs.category})`,
      safeOperationalSummary: `Linked operational process review for Phase 47 Safety Ref ${obs.safetyReference} in branch ${obs.branchId}. Source observation details remain protected in Clinical Safety.`,
      alreadyLinkedInvestigationCode: linkedByKey.get(`clinicalSafety::${obs.id}`),
    });
  }

  for (const emg of params.emergencyIncidents) {
    if (!branchAllowed(emg.branchId)) continue;
    results.push({
      sourceModule: 'emergencySafety',
      sourceRecordId: emg.id,
      sourceReferenceCode: emg.incidentCode,
      branchId: emg.branchId,
      categorySuggestion: 'Emergency & Fire Response',
      severitySuggestion: emg.severity,
      incidentDate: emg.incidentDate,
      safeOperationalTitle: `Investigation for Emergency Incident ${emg.incidentCode}`,
      safeOperationalSummary: sanitizeQualityText(emg.title, 220),
      alreadyLinkedInvestigationCode: linkedByKey.get(`emergencySafety::${emg.id}`),
    });
  }

  for (const ipc of params.ipcIncidents) {
    if (!branchAllowed(ipc.branchId)) continue;
    results.push({
      sourceModule: 'infectionControl',
      sourceRecordId: ipc.id,
      sourceReferenceCode: ipc.incidentCode,
      branchId: ipc.branchId,
      categorySuggestion: 'Infection Prevention & Cleaning Breach',
      severitySuggestion: ipc.severity,
      incidentDate: ipc.incidentDate,
      safeOperationalTitle: `Investigation for IPC Incident ${ipc.incidentCode}`,
      safeOperationalSummary: sanitizeQualityText(ipc.title, 220),
      alreadyLinkedInvestigationCode: linkedByKey.get(`infectionControl::${ipc.id}`),
    });
  }

  for (const wst of params.wasteExceptions) {
    if (!branchAllowed(wst.branchId)) continue;
    results.push({
      sourceModule: 'biomedicalWaste',
      sourceRecordId: wst.id,
      sourceReferenceCode: wst.exceptionCode,
      branchId: wst.branchId,
      categorySuggestion: 'Infection Prevention & Cleaning Breach',
      severitySuggestion: wst.severity,
      incidentDate: wst.reportedAt.split('T')[0],
      safeOperationalTitle: `Investigation for Waste Exception ${wst.exceptionCode}`,
      safeOperationalSummary: sanitizeQualityText(wst.description, 220),
      alreadyLinkedInvestigationCode: linkedByKey.get(`biomedicalWaste::${wst.id}`),
    });
  }

  return results;
}

export function createSafetyInvestigationCase(params: {
  actor: QualityActorContext;
  branchId: string;
  sourceModule: SafetyInvestigationSourceModule;
  sourceRecordId?: string;
  sourceReferenceCode?: string;
  category: SafetyInvestigationCategory;
  severity: SafetyInvestigationSeverity;
  title: string;
  summary: string;
  restrictedClinicalInvestigationNotes?: string;
  ownerStaff: Pick<StaffMember, 'id' | 'uid' | 'name' | 'role'>;
  incidentDate: string;
  dueDate: string;
  qualityExpensePaise?: number;
  existingInvestigations: SafetyInvestigationCase[];
  idempotencyKey?: string;
}): SafetyInvestigationCase {
  if (!isActorActive(params.actor) || !canRoleCreateOrAssignInvestigation(params.actor.role)) {
    throw new Error('Only authorized Admin users can open or assign safety investigation cases.');
  }
  assertActorBranchAccess(params.actor, params.branchId);

  if (params.idempotencyKey) {
    const existingDup = params.existingInvestigations.find(
      (i) => i.idempotencyKey === params.idempotencyKey
    );
    if (existingDup) return existingDup;
  }

  if (params.sourceModule !== 'standalone') {
    if (!params.sourceRecordId || !params.sourceReferenceCode) {
      throw new Error('Linked investigations require selecting a valid source incident record.');
    }
    const alreadyLinked = params.existingInvestigations.find(
      (i) =>
        i.sourceModule === params.sourceModule &&
        i.sourceRecordId === params.sourceRecordId
    );
    if (alreadyLinked) {
      throw new Error(
        `Source incident ${params.sourceReferenceCode} is already linked to investigation ${alreadyLinked.investigationCode}.`
      );
    }
  }

  const safeTitle = assertZeroQualityPii(params.title, 'Investigation title');
  const safeSummary = assertZeroQualityPii(params.summary, 'Investigation summary');
  if (safeTitle.length < 4 || safeTitle.length > 160) {
    throw new Error('Investigation title must be between 4 and 160 characters.');
  }
  if (safeSummary.length < 5 || safeSummary.length > 1500) {
    throw new Error('Investigation summary must be between 5 and 1500 characters.');
  }

  const ownerUid = params.ownerStaff.uid || params.ownerStaff.id;
  if (!ownerUid) {
    throw new Error('A valid investigation owner is required.');
  }
  if (params.ownerStaff.role === 'Accountant') {
    throw new Error('Accountant accounts cannot lead incident investigations.');
  }
  if (params.dueDate < params.incidentDate) {
    throw new Error('Investigation due date cannot precede the incident date.');
  }
  if (
    params.qualityExpensePaise !== undefined &&
    (!Number.isInteger(params.qualityExpensePaise) || params.qualityExpensePaise < 0)
  ) {
    throw new Error('Quality investigation expense must be a non-negative integer in paise.');
  }

  const nowIso = new Date().toISOString();
  const code = formatSafetyInvestigationCode(
    params.existingInvestigations.length,
    nowIso.split('T')[0]
  );

  return {
    id: `qinv-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    investigationCode: code,
    branchId: params.branchId,
    sourceModule: params.sourceModule,
    ...(params.sourceRecordId ? { sourceRecordId: params.sourceRecordId } : {}),
    ...(params.sourceReferenceCode ? { sourceReferenceCode: params.sourceReferenceCode } : {}),
    category: params.category,
    severity: params.severity,
    title: safeTitle,
    summary: safeSummary,
    ...(params.restrictedClinicalInvestigationNotes?.trim()
      ? {
          restrictedClinicalInvestigationNotes: params.restrictedClinicalInvestigationNotes
            .trim()
            .slice(0, 3000),
        }
      : {}),
    ownerUid,
    ownerName: params.ownerStaff.name,
    ownerRole: params.ownerStaff.role,
    status: 'Under Investigation',
    incidentDate: params.incidentDate,
    dueDate: params.dueDate,
    rcaVersions: [],
    currentRcaVersionNumber: 0,
    reviewerDecisions: [],
    linkedCapaIds: [],
    ...(params.qualityExpensePaise !== undefined
      ? { qualityExpensePaise: params.qualityExpensePaise }
      : {}),
    noAutoLiabilityNotice: true,
    zeroPatientPiiInSummaryNotice: true,
    history: [
      buildAuditEntry(
        'Investigation Opened',
        params.actor,
        `Opened ${code}${params.sourceReferenceCode ? ` linked to ${params.sourceReferenceCode}` : ''} assigned to ${params.ownerStaff.name}.`
      ),
    ],
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function addRcaVersionToInvestigation(params: {
  actor: QualityActorContext;
  investigation: SafetyInvestigationCase;
  methodology: 'Five Whys' | 'Fishbone' | 'Combined';
  fiveWhys: RcaFiveWhysEntry[];
  fishbone: RcaFishboneCategories;
  contributingFactors: string[];
  findingsSummary: string;
  conclusions: string;
  evidenceStorageKeys?: string[];
}): SafetyInvestigationCase {
  if (!canRoleAuthorRca(params.actor, params.investigation)) {
    throw new Error('You are not authorized to author Root Cause Analysis for this investigation.');
  }
  assertActorBranchAccess(params.actor, params.investigation.branchId);
  if (params.investigation.status === 'Closed') {
    throw new Error('Closed investigations cannot be modified.');
  }

  const findingsSummary = assertZeroQualityPii(params.findingsSummary, 'RCA findings');
  const conclusions = assertZeroQualityPii(params.conclusions, 'RCA conclusions');
  if (findingsSummary.length < 10) {
    throw new Error('RCA findings summary must be at least 10 characters.');
  }
  if (conclusions.length < 5) {
    throw new Error('RCA conclusions must be at least 5 characters.');
  }

  const validKeys = validateQualityEvidenceKeys(params.evidenceStorageKeys);
  const nextVersionNum = params.investigation.rcaVersions.length + 1;
  const nowIso = new Date().toISOString();

  const cleanFiveWhys = params.fiveWhys
    .filter((w) => w.question.trim() && w.answer.trim())
    .slice(0, 5)
    .map((w, idx) => ({
      level: ((idx + 1) as 1 | 2 | 3 | 4 | 5),
      question: assertZeroQualityPii(w.question, `Why #${idx + 1} question`),
      answer: assertZeroQualityPii(w.answer, `Why #${idx + 1} answer`),
    }));

  const cleanFishbone: RcaFishboneCategories = {
    people: params.fishbone.people.map((s) => assertZeroQualityPii(s, 'Fishbone People')).filter(Boolean),
    process: params.fishbone.process.map((s) => assertZeroQualityPii(s, 'Fishbone Process')).filter(Boolean),
    equipment: params.fishbone.equipment.map((s) => assertZeroQualityPii(s, 'Fishbone Equipment')).filter(Boolean),
    environment: params.fishbone.environment.map((s) => assertZeroQualityPii(s, 'Fishbone Environment')).filter(Boolean),
    materials: params.fishbone.materials.map((s) => assertZeroQualityPii(s, 'Fishbone Materials')).filter(Boolean),
    management: params.fishbone.management.map((s) => assertZeroQualityPii(s, 'Fishbone Management')).filter(Boolean),
  };

  const cleanFactors = params.contributingFactors
    .map((f) => assertZeroQualityPii(f, 'Contributing factor'))
    .filter(Boolean);

  if (cleanFiveWhys.length === 0 && cleanFactors.length === 0) {
    throw new Error('Provide at least one Five Whys entry or contributing factor in the RCA.');
  }

  const version: RcaAnalysisVersion = {
    versionNumber: nextVersionNum,
    methodology: params.methodology,
    fiveWhys: cleanFiveWhys,
    fishbone: cleanFishbone,
    contributingFactors: cleanFactors,
    findingsSummary,
    conclusions,
    ...(validKeys.length > 0 ? { evidenceStorageKeys: validKeys } : {}),
    authoredByUid: params.actor.uid,
    authoredByName: params.actor.name,
    authoredByRole: params.actor.role!,
    authoredAt: nowIso,
    noAutoLiabilityDetermination: true,
  };

  const nextStatus: SafetyInvestigationStatus =
    params.investigation.linkedCapaIds.length > 0 ? 'CAPA In Progress' : 'RCA Completed';

  return {
    ...params.investigation,
    rcaVersions: [...params.investigation.rcaVersions, version],
    currentRcaVersionNumber: nextVersionNum,
    status: nextStatus,
    history: [
      ...params.investigation.history,
      buildAuditEntry(
        `RCA v${nextVersionNum} Submitted`,
        params.actor,
        `Human-authored ${params.methodology} RCA v${nextVersionNum} recorded.`
      ),
    ],
    updatedAt: nowIso,
  };
}

export function recordInvestigationRcaDecision(params: {
  actor: QualityActorContext;
  investigation: SafetyInvestigationCase;
  decision: 'Approved' | 'Revision Requested';
  comments: string;
}): SafetyInvestigationCase {
  if (!isActorActive(params.actor) || !canRoleReviewRcaDecision(params.actor.role)) {
    throw new Error('Only Admin or authorized Doctor reviewers can record RCA review decisions.');
  }
  assertActorBranchAccess(params.actor, params.investigation.branchId);
  if (params.investigation.status === 'Closed') {
    throw new Error('Closed investigations cannot be modified.');
  }
  if (params.investigation.currentRcaVersionNumber < 1) {
    throw new Error('An RCA version must be documented before recording a review decision.');
  }

  const safeComments = assertZeroQualityPii(params.comments, 'Review comments');
  if (safeComments.length < 4) {
    throw new Error('Reviewer comments are required.');
  }

  const nowIso = new Date().toISOString();
  const entry: InvestigationReviewerDecision = {
    id: `qrev-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    rcaVersionNumber: params.investigation.currentRcaVersionNumber,
    decision: params.decision,
    comments: safeComments,
    reviewedByUid: params.actor.uid,
    reviewedByName: params.actor.name,
    reviewedByRole: params.actor.role!,
    reviewedAt: nowIso,
  };

  const nextStatus: SafetyInvestigationStatus =
    params.decision === 'Approved'
      ? params.investigation.linkedCapaIds.length > 0
        ? 'CAPA In Progress'
        : 'Under Management Review'
      : 'Under Investigation';

  return {
    ...params.investigation,
    reviewerDecisions: [...params.investigation.reviewerDecisions, entry],
    status: nextStatus,
    history: [
      ...params.investigation.history,
      buildAuditEntry(
        `RCA Review: ${params.decision}`,
        params.actor,
        `RCA v${params.investigation.currentRcaVersionNumber} ${params.decision.toLowerCase()}: ${safeComments}`
      ),
    ],
    updatedAt: nowIso,
  };
}

export function closeSafetyInvestigationCase(params: {
  actor: QualityActorContext;
  investigation: SafetyInvestigationCase;
  closureSummary: string;
  linkedCapas: QualityCapaRecord[];
}): SafetyInvestigationCase {
  if (!isActorActive(params.actor) || params.actor.role !== 'Admin') {
    throw new Error('Only authorized Admin users can close safety investigation cases.');
  }
  assertActorBranchAccess(params.actor, params.investigation.branchId);
  if (params.investigation.status === 'Closed') {
    throw new Error('Investigation is already closed.');
  }
  if (params.investigation.currentRcaVersionNumber < 1) {
    throw new Error('Investigation requires a documented RCA before closure.');
  }

  const unverifiedCapas = params.linkedCapas.filter(
    (c) =>
      c.linkedType === 'Investigation' &&
      c.linkedId === params.investigation.id &&
      c.status !== 'Verified' &&
      c.status !== 'Rejected'
  );
  if (unverifiedCapas.length > 0) {
    throw new Error(
      `All linked CAPA actions must be independently Verified or Rejected before closing (${unverifiedCapas.length} remaining).`
    );
  }

  const safeSummary = assertZeroQualityPii(params.closureSummary, 'Closure summary');
  if (safeSummary.length < 5) {
    throw new Error('Closure summary is required.');
  }
  const nowIso = new Date().toISOString();

  return {
    ...params.investigation,
    status: 'Closed',
    closedAt: nowIso,
    closedByUid: params.actor.uid,
    closedByName: params.actor.name,
    closureSummary: safeSummary,
    history: [
      ...params.investigation.history,
      buildAuditEntry('Investigation Closed', params.actor, safeSummary),
    ],
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// 6. CORRECTIVE & PREVENTIVE ACTION (CAPA) PLANS + INDEPENDENT VERIFICATION
// ---------------------------------------------------------------------------

export function createQualityCapaPlan(params: {
  actor: QualityActorContext;
  branchId: string;
  linkedType: QualityCapaLinkedType;
  linkedId: string;
  linkedCode: string;
  department: string;
  title: string;
  description: string;
  completionCriteria: string;
  priority: SafetyInvestigationSeverity;
  assignedStaff: Pick<StaffMember, 'id' | 'uid' | 'name' | 'role'>;
  targetDate: string;
  capaExpensePaise?: number;
  existingCapas: QualityCapaRecord[];
  idempotencyKey?: string;
}): QualityCapaRecord {
  if (!isActorActive(params.actor) || !canRoleCreateOrAssignCapa(params.actor.role)) {
    throw new Error('Only Admin or authorized Doctor reviewers can create CAPA plans.');
  }
  assertActorBranchAccess(params.actor, params.branchId);

  if (params.idempotencyKey) {
    const existing = params.existingCapas.find((c) => c.idempotencyKey === params.idempotencyKey);
    if (existing) return existing;
  }

  const assigneeUid = params.assignedStaff.uid || params.assignedStaff.id;
  if (!assigneeUid) {
    throw new Error('A valid staff assignee is required for the CAPA plan.');
  }
  if (params.assignedStaff.role === 'Accountant') {
    throw new Error('Accountant accounts cannot be assigned operational clinical/safety CAPAs.');
  }

  const safeTitle = assertZeroQualityPii(params.title, 'CAPA title');
  const safeDesc = assertZeroQualityPii(params.description, 'CAPA description');
  const safeCriteria = assertZeroQualityPii(params.completionCriteria, 'Completion criteria');
  const safeDept = assertZeroQualityPii(params.department || 'General Operations', 'Department');

  if (safeTitle.length < 4 || safeDesc.length < 5 || safeCriteria.length < 4) {
    throw new Error('CAPA title, description, and measurable completion criteria are required.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(params.targetDate)) {
    throw new Error('Target completion date must be YYYY-MM-DD.');
  }
  if (
    params.capaExpensePaise !== undefined &&
    (!Number.isInteger(params.capaExpensePaise) || params.capaExpensePaise < 0)
  ) {
    throw new Error('CAPA expense must be a non-negative integer in paise.');
  }

  const nowIso = new Date().toISOString();
  const capaCode = formatQualityCapaCode(params.existingCapas.length, nowIso.split('T')[0]);

  return {
    id: `qcap-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    capaCode,
    branchId: params.branchId,
    linkedType: params.linkedType,
    linkedId: params.linkedId,
    linkedCode: params.linkedCode,
    department: safeDept,
    title: safeTitle,
    description: safeDesc,
    completionCriteria: safeCriteria,
    priority: params.priority,
    assignedToUid: assigneeUid,
    assignedToName: params.assignedStaff.name,
    assignedToRole: params.assignedStaff.role,
    targetDate: params.targetDate,
    status: 'Pending',
    escalated: false,
    ...(params.capaExpensePaise !== undefined ? { capaExpensePaise: params.capaExpensePaise } : {}),
    immutableClosed: false,
    history: [
      buildAuditEntry(
        'CAPA Created',
        params.actor,
        `Created ${capaCode} for ${params.linkedCode} assigned to ${params.assignedStaff.name} (due ${params.targetDate}).`
      ),
    ],
    ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function updateQualityCapaProgress(params: {
  actor: QualityActorContext;
  capa: QualityCapaRecord;
  nextStatus: 'In Progress' | 'Completed';
  notes: string;
  evidenceStorageKeys?: string[];
}): QualityCapaRecord {
  if (!canRoleUpdateCapaProgress(params.actor, params.capa)) {
    throw new Error('You are not authorized to update progress on this CAPA plan.');
  }
  assertActorBranchAccess(params.actor, params.capa.branchId);
  if (params.capa.immutableClosed || params.capa.status === 'Verified' || params.capa.status === 'Rejected') {
    throw new Error('Closed CAPA records are immutable and cannot be modified.');
  }

  const cleanNotes = assertZeroQualityPii(params.notes, 'CAPA progress notes');
  if (cleanNotes.length < 4) {
    throw new Error('Provide progress or completion summary notes.');
  }
  const validKeys = validateQualityEvidenceKeys(params.evidenceStorageKeys);
  const nowIso = new Date().toISOString();

  return {
    ...params.capa,
    status: params.nextStatus,
    ...(params.nextStatus === 'In Progress'
      ? { progressNotes: cleanNotes }
      : {
          completionSummary: cleanNotes,
          completedByUid: params.actor.uid,
          completedByName: params.actor.name,
          completedAt: nowIso,
        }),
    ...(validKeys.length > 0
      ? {
          evidenceStorageKeys: Array.from(
            new Set([...(params.capa.evidenceStorageKeys || []), ...validKeys])
          ),
        }
      : {}),
    history: [
      ...params.capa.history,
      buildAuditEntry(`CAPA Marked ${params.nextStatus}`, params.actor, cleanNotes),
    ],
    updatedAt: nowIso,
  };
}

export function verifyOrRejectQualityCapa(params: {
  actor: QualityActorContext;
  capa: QualityCapaRecord;
  decision: 'Verified' | 'Rejected';
  verificationNotes: string;
}): QualityCapaRecord {
  if (!canRoleVerifyCapa(params.actor, params.capa)) {
    throw new Error(
      'Independent verification failed: CAPA verification requires an authorized Admin or Doctor who is NOT the CAPA assignee or executor.'
    );
  }
  assertActorBranchAccess(params.actor, params.capa.branchId);
  if (params.capa.immutableClosed || params.capa.status === 'Verified') {
    throw new Error('This CAPA is already verified and immutable.');
  }
  if (params.decision === 'Verified' && params.capa.status !== 'Completed') {
    throw new Error('Only Completed CAPA plans can be independently verified.');
  }

  const cleanNotes = assertZeroQualityPii(params.verificationNotes, 'Verification notes');
  if (cleanNotes.length < 4) {
    throw new Error('Verification decision notes are required.');
  }

  const nowIso = new Date().toISOString();
  return {
    ...params.capa,
    status: params.decision,
    verifiedByUid: params.actor.uid,
    verifiedByName: params.actor.name,
    verifiedByRole: params.actor.role,
    verifiedAt: nowIso,
    ...(params.decision === 'Verified'
      ? { verificationNotes: cleanNotes }
      : { rejectionReason: cleanNotes }),
    immutableClosed: true,
    history: [
      ...params.capa.history,
      buildAuditEntry(`CAPA ${params.decision}`, params.actor, cleanNotes),
    ],
    updatedAt: nowIso,
  };
}

export function escalateOverdueQualityCapa(params: {
  actor: QualityActorContext;
  capa: QualityCapaRecord;
  reason: string;
  referenceDateIso?: string;
}): QualityCapaRecord {
  if (!isActorActive(params.actor) || (params.actor.role !== 'Admin' && params.actor.role !== 'Doctor')) {
    throw new Error('Only Admin or authorized Doctor reviewers can escalate overdue CAPAs.');
  }
  assertActorBranchAccess(params.actor, params.capa.branchId);
  if (params.capa.immutableClosed) {
    throw new Error('Closed CAPA records cannot be escalated.');
  }
  if (!isCapaOverdue(params.capa, params.referenceDateIso)) {
    throw new Error('Only overdue pending or in-progress CAPA actions can be escalated.');
  }
  const cleanReason = assertZeroQualityPii(params.reason, 'Escalation reason');
  if (cleanReason.length < 4) {
    throw new Error('Provide a clear escalation reason.');
  }
  const nowIso = new Date().toISOString();

  return {
    ...params.capa,
    escalated: true,
    escalatedAt: nowIso,
    escalatedReason: cleanReason,
    history: [
      ...params.capa.history,
      buildAuditEntry('Overdue CAPA Escalated', params.actor, cleanReason),
    ],
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// 7. QUALITY IMPROVEMENT PROJECTS & PHASE 42 COMPLAINT/FEEDBACK AGGREGATION
// ---------------------------------------------------------------------------

export function createQualityImprovementProject(params: {
  actor: QualityActorContext;
  branchId: string;
  title: string;
  objective: string;
  linkedIndicatorId?: string;
  linkedIndicatorCode?: string;
  linkedComplaintIds?: string[];
  linkedFeedbackCount?: number;
  baselineValue: number;
  targetValue: number;
  unit: string;
  ownerStaff: Pick<StaffMember, 'id' | 'uid' | 'name' | 'role'>;
  startDate: string;
  targetDate: string;
  nextReviewDate: string;
  milestones: Array<{ title: string; dueDate: string }>;
  evidenceStorageKeys?: string[];
  projectExpensePaise?: number;
  existingProjects: QualityImprovementProject[];
}): QualityImprovementProject {
  if (!isActorActive(params.actor) || !canRoleManageQips(params.actor.role)) {
    throw new Error('Only authorized Admin users can create Quality Improvement Projects.');
  }
  assertActorBranchAccess(params.actor, params.branchId);
  const title = assertZeroQualityPii(params.title, 'Project title');
  const objective = assertZeroQualityPii(params.objective, 'Project objective');
  if (title.length < 4 || objective.length < 8) {
    throw new Error('Project title and objective are required.');
  }
  const ownerUid = params.ownerStaff.uid || params.ownerStaff.id;
  if (!ownerUid) {
    throw new Error('Project owner is required.');
  }
  if (params.targetDate < params.startDate) {
    throw new Error('Project target date must be on or after start date.');
  }

  const validKeys = validateQualityEvidenceKeys(params.evidenceStorageKeys);
  const nowIso = new Date().toISOString();
  const projectCode = formatQualityProjectCode(params.existingProjects.length, nowIso.split('T')[0]);

  const milestones: QipMilestone[] = params.milestones
    .filter((m) => m.title.trim() && m.dueDate)
    .map((m, idx) => ({
      id: `qms-${Date.now()}-${idx}`,
      title: assertZeroQualityPii(m.title, 'Milestone title'),
      dueDate: m.dueDate,
      status: 'Pending',
    }));

  const initialVersion = {
    versionNumber: 1,
    title,
    objective,
    baselineValue: Number(params.baselineValue),
    targetValue: Number(params.targetValue),
    targetDate: params.targetDate,
    status: 'Active' as QualityImprovementProjectStatus,
    savedAt: nowIso,
    savedByUid: params.actor.uid,
    savedByName: params.actor.name,
    changeNote: 'Initial quality improvement project baseline & target configuration.',
  };

  return {
    id: `qprj-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    projectCode,
    branchId: params.branchId,
    title,
    objective,
    ...(params.linkedIndicatorId ? { linkedIndicatorId: params.linkedIndicatorId } : {}),
    ...(params.linkedIndicatorCode ? { linkedIndicatorCode: params.linkedIndicatorCode } : {}),
    ...(params.linkedComplaintIds && params.linkedComplaintIds.length > 0
      ? { linkedComplaintIds: Array.from(new Set(params.linkedComplaintIds)) }
      : {}),
    ...(params.linkedFeedbackCount !== undefined
      ? { linkedFeedbackCount: params.linkedFeedbackCount }
      : {}),
    baselineValue: Number(params.baselineValue),
    currentValue: Number(params.baselineValue),
    targetValue: Number(params.targetValue),
    unit: params.unit.trim() || '%',
    ownerUid,
    ownerName: params.ownerStaff.name,
    ownerRole: params.ownerStaff.role,
    startDate: params.startDate,
    targetDate: params.targetDate,
    nextReviewDate: params.nextReviewDate,
    status: 'Active',
    milestones,
    ...(validKeys.length > 0 ? { evidenceStorageKeys: validKeys } : {}),
    ...(params.projectExpensePaise !== undefined
      ? { projectExpensePaise: params.projectExpensePaise }
      : {}),
    reviewHistory: [],
    projectVersions: [initialVersion],
    versionNumber: 1,
    nonAccreditationNotice: true,
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function addQipReviewAndVersion(params: {
  actor: QualityActorContext;
  project: QualityImprovementProject;
  reviewDate: string;
  progressPct: number;
  measuredOutcomeValue?: number;
  outcomeSummary: string;
  nextStatus?: QualityImprovementProjectStatus;
  milestoneIdToComplete?: string;
  nextReviewDate?: string;
  evidenceStorageKeys?: string[];
}): QualityImprovementProject {
  const isOwner = params.project.ownerUid === params.actor.uid;
  if (!isActorActive(params.actor) || !canRoleReviewQip(params.actor.role, isOwner)) {
    throw new Error('You do not have permission to record a review for this improvement project.');
  }
  assertActorBranchAccess(params.actor, params.project.branchId);
  if (params.project.status === 'Closed') {
    throw new Error('Closed quality improvement projects cannot be edited.');
  }

  const outcomeSummary = assertZeroQualityPii(params.outcomeSummary, 'Review outcome summary');
  if (outcomeSummary.length < 5) {
    throw new Error('Outcome summary is required.');
  }
  const clampedPct = Math.max(0, Math.min(100, Math.round(params.progressPct)));
  const validKeys = validateQualityEvidenceKeys(params.evidenceStorageKeys);
  const nowIso = new Date().toISOString();

  const reviewEntry: QipReviewEntry = {
    id: `qipr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    reviewDate: params.reviewDate,
    progressPct: clampedPct,
    ...(params.measuredOutcomeValue !== undefined
      ? { measuredOutcomeValue: Number(params.measuredOutcomeValue) }
      : {}),
    outcomeSummary,
    ...(validKeys.length > 0 ? { evidenceStorageKeys: validKeys } : {}),
    reviewedByUid: params.actor.uid,
    reviewedByName: params.actor.name,
    reviewedByRole: params.actor.role!,
    recordedAt: nowIso,
  };

  const nextMilestones = params.project.milestones.map((m) =>
    params.milestoneIdToComplete && m.id === params.milestoneIdToComplete
      ? { ...m, status: 'Completed' as const, completedAt: nowIso }
      : m
  );

  const nextStatus = params.nextStatus || params.project.status;
  const nextVersion = params.project.versionNumber + 1;
  const versionSnapshot = {
    versionNumber: nextVersion,
    title: params.project.title,
    objective: params.project.objective,
    baselineValue: params.project.baselineValue,
    targetValue: params.project.targetValue,
    targetDate: params.project.targetDate,
    status: nextStatus,
    savedAt: nowIso,
    savedByUid: params.actor.uid,
    savedByName: params.actor.name,
    changeNote: `Periodic review recorded (${clampedPct}% progress): ${outcomeSummary}`,
  };

  return {
    ...params.project,
    status: nextStatus,
    currentValue:
      params.measuredOutcomeValue !== undefined
        ? Number(params.measuredOutcomeValue)
        : params.project.currentValue,
    nextReviewDate: params.nextReviewDate || params.project.nextReviewDate,
    milestones: nextMilestones,
    ...(validKeys.length > 0
      ? {
          evidenceStorageKeys: Array.from(
            new Set([...(params.project.evidenceStorageKeys || []), ...validKeys])
          ),
        }
      : {}),
    reviewHistory: [...params.project.reviewHistory, reviewEntry],
    projectVersions: [...params.project.projectVersions, versionSnapshot],
    versionNumber: nextVersion,
    updatedAt: nowIso,
  };
}

export function summarizeComplaintsForQualityDashboard(params: {
  branchId: string; // 'ALL' or branchId
  complaints: PatientComplaintRecord[];
  feedback: PatientFeedbackRecord[];
}): ComplaintTrendAggregate {
  const matchesBranch = (bid: string): boolean =>
    params.branchId === 'ALL' || bid === params.branchId;

  const scopedComplaints = params.complaints.filter((c) => matchesBranch(c.branchId));
  const scopedFeedback = params.feedback.filter((f) => matchesBranch(f.branchId));

  let openCount = 0;
  let resolvedCount = 0;
  let slaBreachedCount = 0;
  const durationsHrs: number[] = [];
  const catMap = new Map<string, { totalCount: number; openCount: number; resolvedCount: number }>();
  const nowIso = new Date().toISOString();

  for (const c of scopedComplaints) {
    const isResolved = c.status === 'Resolved' || c.status === 'Closed';
    if (isResolved) resolvedCount++;
    else openCount++;

    if (!isResolved && c.slaDueAt && c.slaDueAt < nowIso) {
      slaBreachedCount++;
    }
    if (c.resolvedAt && c.createdAt) {
      const start = Date.parse(c.createdAt);
      const end = Date.parse(c.resolvedAt);
      if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
        durationsHrs.push((end - start) / 3600000);
      }
    }

    const catName = c.categoryName || 'General Service';
    const cur = catMap.get(catName) || { totalCount: 0, openCount: 0, resolvedCount: 0 };
    cur.totalCount += 1;
    if (isResolved) cur.resolvedCount += 1;
    else cur.openCount += 1;
    catMap.set(catName, cur);
  }

  const avgResHours =
    durationsHrs.length > 0
      ? Math.round((durationsHrs.reduce((s, v) => s + v, 0) / durationsHrs.length) * 10) / 10
      : 0;

  const avgRating =
    scopedFeedback.length > 0
      ? Math.round(
          (scopedFeedback.reduce((s, f) => s + (f.overallRating || 0), 0) / scopedFeedback.length) *
            100
        ) / 100
      : 0;

  return {
    branchScope: params.branchId,
    totalComplaintsCount: scopedComplaints.length,
    openComplaintsCount: openCount,
    resolvedComplaintsCount: resolvedCount,
    slaBreachedCount,
    avgResolutionHours: avgResHours,
    totalFeedbackCount: scopedFeedback.length,
    averageFeedbackRating: avgRating,
    categoryBreakdown: Array.from(catMap.entries()).map(([categoryName, counts]) => ({
      categoryName,
      ...counts,
    })),
    zeroPatientPiiNotice: true,
  };
}

// ---------------------------------------------------------------------------
// 8. PERIODIC QUALITY MANAGEMENT REVIEWS (VERSIONED)
// ---------------------------------------------------------------------------

export function createQualityManagementReview(params: {
  actor: QualityActorContext;
  branchId: string;
  reviewDate: string;
  title: string;
  participants: Array<Pick<StaffMember, 'id' | 'uid' | 'name'>>;
  indicatorsReviewedCodes: string[];
  linkedInvestigationCodes: string[];
  majorFindings: string;
  decisions: string;
  assignedCapaIds?: string[];
  existingReviews: QualityManagementReviewRecord[];
}): QualityManagementReviewRecord {
  if (!isActorActive(params.actor) || !canRoleManageReviews(params.actor.role)) {
    throw new Error('Only authorized Admin users can conduct Quality Management Reviews.');
  }
  assertActorBranchAccess(params.actor, params.branchId);

  const safeTitle = assertZeroQualityPii(params.title, 'Management review title');
  const safeFindings = assertZeroQualityPii(params.majorFindings, 'Major findings');
  const safeDecisions = assertZeroQualityPii(params.decisions, 'Management decisions');

  if (safeTitle.length < 4 || safeFindings.length < 8 || safeDecisions.length < 8) {
    throw new Error('Review title, major findings, and documented decisions are required.');
  }
  if (params.participants.length === 0) {
    throw new Error('Select at least one clinic staff participant.');
  }

  const nowIso = new Date().toISOString();
  const reviewCode = formatManagementReviewCode(params.existingReviews.length, nowIso.split('T')[0]);
  const participantUids = params.participants.map((p) => p.uid || p.id);
  const participantNames = params.participants.map((p) => p.name);

  const v1 = {
    versionNumber: 1,
    reviewDate: params.reviewDate,
    majorFindings: safeFindings,
    decisions: safeDecisions,
    indicatorsReviewedCodes: Array.from(new Set(params.indicatorsReviewedCodes)),
    linkedInvestigationCodes: Array.from(new Set(params.linkedInvestigationCodes)),
    assignedCapaIds: Array.from(new Set(params.assignedCapaIds || [])),
    savedAt: nowIso,
    savedByUid: params.actor.uid,
    savedByName: params.actor.name,
    changeNote: 'Initial Management Review draft recorded.',
  };

  return {
    id: `qmrev-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    reviewCode,
    branchId: params.branchId,
    reviewDate: params.reviewDate,
    title: safeTitle,
    participantStaffUids: participantUids,
    participantNames,
    indicatorsReviewedCodes: v1.indicatorsReviewedCodes,
    linkedInvestigationCodes: v1.linkedInvestigationCodes,
    majorFindings: safeFindings,
    decisions: safeDecisions,
    assignedCapaIds: v1.assignedCapaIds,
    status: 'Draft',
    versionNumber: 1,
    versions: [v1],
    confidentialDetailsOmittedNotice: true,
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function updateOrFinalizeManagementReview(params: {
  actor: QualityActorContext;
  review: QualityManagementReviewRecord;
  majorFindings?: string;
  decisions?: string;
  indicatorsReviewedCodes?: string[];
  linkedInvestigationCodes?: string[];
  assignedCapaIds?: string[];
  changeNote: string;
  finalize?: boolean;
}): QualityManagementReviewRecord {
  if (!isActorActive(params.actor) || !canRoleManageReviews(params.actor.role)) {
    throw new Error('Only authorized Admin users can update or finalize Quality Management Reviews.');
  }
  assertActorBranchAccess(params.actor, params.review.branchId);
  if (params.review.status === 'Finalized') {
    throw new Error('Finalized Management Review records are locked and cannot be altered.');
  }

  const nextFindings =
    params.majorFindings !== undefined
      ? assertZeroQualityPii(params.majorFindings, 'Major findings')
      : params.review.majorFindings;
  const nextDecisions =
    params.decisions !== undefined
      ? assertZeroQualityPii(params.decisions, 'Management decisions')
      : params.review.decisions;
  const safeChangeNote = assertZeroQualityPii(params.changeNote || 'Review update', 'Change note');

  const nowIso = new Date().toISOString();
  const nextVersion = params.review.versionNumber + 1;
  const indicators = params.indicatorsReviewedCodes ?? params.review.indicatorsReviewedCodes;
  const investigations = params.linkedInvestigationCodes ?? params.review.linkedInvestigationCodes;
  const capas = params.assignedCapaIds ?? params.review.assignedCapaIds;

  const nextSnapshot = {
    versionNumber: nextVersion,
    reviewDate: params.review.reviewDate,
    majorFindings: nextFindings,
    decisions: nextDecisions,
    indicatorsReviewedCodes: indicators,
    linkedInvestigationCodes: investigations,
    assignedCapaIds: capas,
    savedAt: nowIso,
    savedByUid: params.actor.uid,
    savedByName: params.actor.name,
    changeNote: params.finalize ? `Finalized: ${safeChangeNote}` : safeChangeNote,
  };

  return {
    ...params.review,
    majorFindings: nextFindings,
    decisions: nextDecisions,
    indicatorsReviewedCodes: indicators,
    linkedInvestigationCodes: investigations,
    assignedCapaIds: capas,
    versionNumber: nextVersion,
    versions: [...params.review.versions, nextSnapshot],
    status: params.finalize ? 'Finalized' : 'Draft',
    ...(params.finalize
      ? {
          finalizedByUid: params.actor.uid,
          finalizedByName: params.actor.name,
          finalizedAt: nowIso,
        }
      : {}),
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// 9. DASHBOARD METRICS & BRANCH-SCOPED TRENDS (ZERO-PII AGGREGATES)
// ---------------------------------------------------------------------------

export function computeQualityDashboardMetrics(params: {
  branchId: string; // 'ALL' or specific branchId
  branches: ClinicBranch[];
  indicators: QualityIndicatorConfig[];
  indicatorResults: QualityIndicatorResultSnapshot[];
  investigations: SafetyInvestigationCase[];
  capas: QualityCapaRecord[];
  projects: QualityImprovementProject[];
  reviews: QualityManagementReviewRecord[];
  patientComplaints: PatientComplaintRecord[];
  patientFeedback: PatientFeedbackRecord[];
  viewerRole?: StaffRole;
  referenceDateIso?: string;
}): QualityDashboardMetrics {
  const refDate = params.referenceDateIso || new Date().toISOString().split('T')[0];
  const matchesBranch = (itemBranchId: string): boolean => {
    if (params.branchId === 'ALL') return true;
    return itemBranchId === 'ALL' || itemBranchId === params.branchId;
  };

  const activeIndicators = params.indicators.filter(
    (i) => i.active && matchesBranch(i.branchId)
  );
  const scopedResults = params.indicatorResults.filter((r) => matchesBranch(r.branchId));
  const latestByIndicator = new Map<string, QualityIndicatorResultSnapshot>();
  for (const res of scopedResults) {
    const prev = latestByIndicator.get(res.indicatorId);
    if (!prev || res.createdAt > prev.createdAt) {
      latestByIndicator.set(res.indicatorId, res);
    }
  }
  let meetingCount = 0;
  let missingCount = 0;
  for (const ind of activeIndicators) {
    const latest = latestByIndicator.get(ind.id);
    if (!latest) continue;
    if (latest.targetMet) meetingCount++;
    else missingCount++;
  }

  const scopedInvestigations = params.viewerRole === 'Accountant'
    ? []
    : params.investigations.filter((inv) => matchesBranch(inv.branchId));

  const openInvestigations = scopedInvestigations.filter((inv) => inv.status !== 'Closed');
  const overdueInvestigations = openInvestigations.filter((inv) =>
    isInvestigationOverdue(inv, refDate)
  );
  const critOrHighOpen = openInvestigations.filter(
    (inv) => inv.severity === 'Critical' || inv.severity === 'High'
  );

  const scopedCapas = params.capas.filter((c) => matchesBranch(c.branchId));
  const pendingCapas = scopedCapas.filter((c) => c.status === 'Pending');
  const inProgressCapas = scopedCapas.filter((c) => c.status === 'In Progress');
  const overdueCapas = scopedCapas.filter((c) => isCapaOverdue(c, refDate));
  const awaitingVerification = scopedCapas.filter((c) => c.status === 'Completed');
  const verifiedCapas = scopedCapas.filter((c) => c.status === 'Verified');

  const scopedProjects = params.projects.filter((p) => matchesBranch(p.branchId));
  const activeProjects = scopedProjects.filter(
    (p) => p.status === 'Active' || p.status === 'Planned'
  );
  const completedProjects = scopedProjects.filter(
    (p) => p.status === 'Completed' || p.status === 'Closed'
  );

  const scopedReviews = params.reviews.filter((r) => matchesBranch(r.branchId));
  const finalizedReviews = scopedReviews.filter((r) => r.status === 'Finalized');

  const complaintTrends = summarizeComplaintsForQualityDashboard({
    branchId: params.branchId,
    complaints: params.patientComplaints,
    feedback: params.patientFeedback,
  });

  const canSeeExpenses = canRoleViewQualityFinancialSummary(params.viewerRole);
  const totalQualityExpensePaise = canSeeExpenses
    ? params.investigations
        .filter((i) => matchesBranch(i.branchId))
        .reduce((s, i) => s + (i.qualityExpensePaise || 0), 0) +
      scopedCapas.reduce((s, c) => s + (c.capaExpensePaise || 0), 0) +
      scopedProjects.reduce((s, p) => s + (p.projectExpensePaise || 0), 0)
    : 0;

  const targetBranches =
    params.branchId === 'ALL'
      ? params.branches.filter((b) => b.active)
      : params.branches.filter((b) => b.id === params.branchId);

  const branchTrends = targetBranches.map((br) => {
    const brResults = params.indicatorResults.filter((r) => r.branchId === br.id);
    const brLatest = new Map<string, QualityIndicatorResultSnapshot>();
    for (const r of brResults) {
      const prev = brLatest.get(r.indicatorId);
      if (!prev || r.createdAt > prev.createdAt) brLatest.set(r.indicatorId, r);
    }
    const latestArr = Array.from(brLatest.values());
    const metPct =
      latestArr.length > 0
        ? Math.round((latestArr.filter((r) => r.targetMet).length / latestArr.length) * 100)
        : 0;
    const brOpenInv = params.investigations.filter(
      (i) => i.branchId === br.id && i.status !== 'Closed'
    ).length;
    const brOverdueCapas = params.capas.filter(
      (c) => c.branchId === br.id && isCapaOverdue(c, refDate)
    ).length;
    const brVerifiedCapas = params.capas.filter(
      (c) => c.branchId === br.id && c.status === 'Verified'
    ).length;
    const brActiveQips = params.projects.filter(
      (p) => p.branchId === br.id && (p.status === 'Active' || p.status === 'Planned')
    ).length;
    const brOpenComplaints = params.patientComplaints.filter(
      (c) => c.branchId === br.id && c.status !== 'Resolved' && c.status !== 'Closed'
    ).length;

    return {
      branchId: br.id,
      branchName: br.name,
      indicatorsMeetingTargetPct: metPct,
      openInvestigationsCount: params.viewerRole === 'Accountant' ? 0 : brOpenInv,
      overdueCapasCount: brOverdueCapas,
      verifiedCapasCount: brVerifiedCapas,
      activeQipsCount: brActiveQips,
      openComplaintsCount: brOpenComplaints,
    };
  });

  return {
    branchScope: params.branchId,
    totalActiveIndicatorsCount: activeIndicators.length,
    latestIndicatorsMeetingTargetCount: meetingCount,
    latestIndicatorsMissingTargetCount: missingCount,
    openInvestigationsCount: openInvestigations.length,
    overdueInvestigationsCount: overdueInvestigations.length,
    criticalOrHighOpenInvestigationsCount: critOrHighOpen.length,
    pendingCapasCount: pendingCapas.length,
    inProgressCapasCount: inProgressCapas.length,
    overdueCapasCount: overdueCapas.length,
    completedAwaitingVerificationCapasCount: awaitingVerification.length,
    verifiedCapasCount: verifiedCapas.length,
    activeProjectsCount: activeProjects.length,
    completedProjectsCount: completedProjects.length,
    finalizedManagementReviewsCount: finalizedReviews.length,
    complaintTrends,
    totalQualityExpensePaise,
    branchTrends,
  };
}
