/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AppNotification,
  ChronicConditionCategory,
  ChronicConditionHistoryEntry,
  ChronicConditionRecord,
  ChronicConditionStatus,
  ChronicReviewRecord,
  ChronicReviewStatus,
  ChronicTrendPoint,
  ChronicTrendSeries,
  Consultation,
  DiagnosticResultRecord,
  DoctorMonitoringPlanRecord,
  LongitudinalObservationPoint,
  MeasurementProvenance,
  MonitoringMeasurementType,
  NotificationType,
  Patient,
  PatientSelfMeasurementRecord,
  StaffRole,
} from '../types/clinic';
import {
  DEFAULT_BRANCH_ID,
  resolveRecordBranchId,
  canStaffAccessBranch,
} from './branchIsolation';
import { createSafeNotification } from './notifications';

export interface ChronicCareActor {
  uid: string;
  name: string;
  role: StaffRole;
  status: string;
  branchId?: string;
  branchIds?: string[];
}

export const CLINICAL_MONITORING_DISCLAIMER =
  'Trend charts summarize recorded clinic, laboratory, and patient-reported observations for physician review only. They do not automatically diagnose conditions, define clinical targets, or prescribe treatments.';

export const CHRONIC_CONDITION_CATEGORIES: ChronicConditionCategory[] = [
  'Diabetes',
  'Hypertension',
  'Asthma & Respiratory',
  'Thyroid Disorder',
  'Cardiovascular',
  'Other Chronic Condition',
];

export const CHRONIC_CONDITION_STATUSES: ChronicConditionStatus[] = [
  'Pending Doctor Confirmation',
  'Confirmed',
  'Active Monitoring',
  'Controlled',
  'Inactive / Closed',
];

export const MEASUREMENT_METADATA: Record<
  MonitoringMeasurementType,
  { label: string; unit: string; chartColor: string; secondaryColor?: string }
> = {
  blood_pressure_systolic: {
    label: 'Blood Pressure (Systolic / Diastolic)',
    unit: 'mmHg',
    chartColor: '#0D9488',
    secondaryColor: '#6366F1',
  },
  blood_pressure_diastolic: {
    label: 'Blood Pressure (Diastolic)',
    unit: 'mmHg',
    chartColor: '#6366F1',
  },
  blood_glucose: {
    label: 'Blood Glucose',
    unit: 'mg/dL',
    chartColor: '#D97706',
  },
  weight: {
    label: 'Body Weight',
    unit: 'kg',
    chartColor: '#2563EB',
  },
  bmi: {
    label: 'Body Mass Index (BMI)',
    unit: 'kg/m²',
    chartColor: '#7C3AED',
  },
  pulse: {
    label: 'Pulse Rate',
    unit: 'bpm',
    chartColor: '#E11D48',
  },
  temperature: {
    label: 'Temperature',
    unit: '°F',
    chartColor: '#EA580C',
  },
  spo2: {
    label: 'Oxygen Saturation (SpO₂)',
    unit: '%',
    chartColor: '#0284C7',
  },
  lab_hba1c: {
    label: 'HbA1c (Laboratory)',
    unit: '%',
    chartColor: '#B45309',
  },
  lab_tsh: {
    label: 'TSH (Laboratory)',
    unit: 'µIU/mL',
    chartColor: '#4F46E5',
  },
  lab_glucose: {
    label: 'Plasma Glucose (Laboratory)',
    unit: 'mg/dL',
    chartColor: '#059669',
  },
  peak_flow: {
    label: 'Peak Expiratory Flow',
    unit: 'L/min',
    chartColor: '#0891B2',
  },
  custom: {
    label: 'Clinical Measurement',
    unit: 'units',
    chartColor: '#475569',
  },
};

function isActiveStaff(actor: ChronicCareActor | null | undefined): actor is ChronicCareActor {
  return Boolean(actor && actor.uid && actor.status === 'active');
}

export function isChronicCareDoctor(actor: ChronicCareActor | null | undefined): boolean {
  return isActiveStaff(actor) && actor.role === 'Doctor';
}

export function canViewChronicCareClinical(actor: ChronicCareActor | null | undefined): boolean {
  if (!isActiveStaff(actor)) return false;
  return actor.role !== 'Accountant';
}

export function canStaffAccessChronicBranch(
  actor: ChronicCareActor | null | undefined,
  branchId?: string,
  crossBranchUnlocked: boolean = false
): boolean {
  if (!isActiveStaff(actor)) return false;
  if (actor.role === 'Admin') return true;
  if (crossBranchUnlocked) return true;
  return canStaffAccessBranch(
    {
      role: actor.role,
      branchId: actor.branchId,
      branchIds: actor.branchIds,
    },
    branchId || DEFAULT_BRANCH_ID
  );
}

export function formatChronicConditionReference(seq: number, year?: number): string {
  const yr = year || new Date().getFullYear();
  return `CHR-${yr}-${String(Math.max(1, seq)).padStart(4, '0')}`;
}

export function formatMonitoringPlanReference(seq: number, year?: number): string {
  const yr = year || new Date().getFullYear();
  return `MON-${yr}-${String(Math.max(1, seq)).padStart(4, '0')}`;
}

export function formatChronicReviewReference(seq: number, year?: number): string {
  const yr = year || new Date().getFullYear();
  return `REV-${yr}-${String(Math.max(1, seq)).padStart(4, '0')}`;
}

export function formatSelfMeasurementReference(seq: number, year?: number): string {
  const yr = year || new Date().getFullYear();
  return `MSR-${yr}-${String(Math.max(1, seq)).padStart(4, '0')}`;
}

function matchesPatientRef(
  recordPatientId: string | undefined,
  patientDocId: string,
  patientCode?: string
): boolean {
  if (!recordPatientId) return false;
  if (recordPatientId === patientDocId) return true;
  if (patientCode && recordPatientId === patientCode) return true;
  return false;
}

// ---------------------------------------------------------------------------
// 1. CHRONIC CONDITION REGISTRY WORKFLOW (DOCTOR-AUTHORITATIVE)
// ---------------------------------------------------------------------------

export function createChronicConditionHelper(params: {
  actor: ChronicCareActor;
  conditionReference: string;
  patient: Patient;
  conditionName: string;
  category: ChronicConditionCategory;
  diagnosisReference?: string;
  consultationId?: string;
  dateRecorded: string;
  clinicalNotes?: string;
  reviewDate?: string;
  branchId?: string;
  confirmImmediately?: boolean;
  releaseToPatientPortal?: boolean;
  nowIso?: string;
}): ChronicConditionRecord {
  const {
    actor,
    conditionReference,
    patient,
    conditionName,
    category,
    diagnosisReference,
    consultationId,
    dateRecorded,
    clinicalNotes,
    reviewDate,
    branchId,
    confirmImmediately = false,
    releaseToPatientPortal = false,
    nowIso = new Date().toISOString(),
  } = params;

  if (!isActiveStaff(actor) || actor.role === 'Accountant') {
    throw new Error('Unauthorized: only active clinical staff can register chronic condition entries.');
  }
  if (!patient || patient.status === 'Archived') {
    throw new Error('Cannot register a chronic condition on an archived or missing patient record.');
  }
  const cleanName = conditionName.trim();
  if (!cleanName) {
    throw new Error('Condition name is required.');
  }
  if (!dateRecorded.trim()) {
    throw new Error('Recording date is required.');
  }

  const resolvedBranch = resolveRecordBranchId(branchId || patient.branchId || actor.branchId || DEFAULT_BRANCH_ID);
  if (!canStaffAccessChronicBranch(actor, resolvedBranch)) {
    throw new Error(`Branch isolation: access denied for branch ${resolvedBranch}.`);
  }

  const isDoctor = isChronicCareDoctor(actor);
  if (confirmImmediately && !isDoctor) {
    throw new Error('Only an authorized Doctor may confirm or verify a clinical chronic condition.');
  }

  const initialStatus: ChronicConditionStatus =
    isDoctor && confirmImmediately ? 'Confirmed' : 'Pending Doctor Confirmation';

  const historyEntry: ChronicConditionHistoryEntry = {
    id: `chrh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    action: isDoctor && confirmImmediately ? 'Confirmed' : 'Created',
    newStatus: initialStatus,
    performedByUid: actor.uid,
    performedByName: actor.name,
    performedByRole: actor.role,
    performedAt: nowIso,
    reason:
      isDoctor && confirmImmediately
        ? 'Doctor recorded and confirmed chronic condition.'
        : 'Recorded for physician review (pending doctor confirmation).',
    ...(clinicalNotes?.trim() ? { clinicalNotes: clinicalNotes.trim() } : {}),
  };

  return {
    id: `chr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    conditionReference,
    patientId: patient.id,
    patientCode: patient.patientId,
    patientName: patient.name,
    conditionName: cleanName,
    category,
    ...(diagnosisReference?.trim() ? { diagnosisReference: diagnosisReference.trim() } : {}),
    ...(consultationId ? { consultationId } : {}),
    dateRecorded,
    recordedByUid: actor.uid,
    recordedByName: actor.name,
    recordedByRole: actor.role,
    ...(isDoctor && confirmImmediately
      ? {
          verifiedByDoctorUid: actor.uid,
          verifiedByDoctorName: actor.name,
          verifiedAt: nowIso,
        }
      : {}),
    status: initialStatus,
    branchId: resolvedBranch,
    ...(clinicalNotes?.trim() ? { clinicalNotes: clinicalNotes.trim() } : {}),
    ...(reviewDate?.trim() ? { reviewDate: reviewDate.trim() } : {}),
    releaseToPatientPortal: isDoctor && confirmImmediately ? Boolean(releaseToPatientPortal) : false,
    history: [historyEntry],
    createdAt: nowIso,
    createdByUid: actor.uid,
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };
}

export function confirmChronicConditionHelper(params: {
  actor: ChronicCareActor;
  record: ChronicConditionRecord;
  diagnosisReference?: string;
  clinicalNotes?: string;
  reviewDate?: string;
  nextStatus?: 'Confirmed' | 'Active Monitoring';
  releaseToPatientPortal?: boolean;
  reason?: string;
  nowIso?: string;
}): ChronicConditionRecord {
  const {
    actor,
    record,
    diagnosisReference,
    clinicalNotes,
    reviewDate,
    nextStatus = 'Confirmed',
    releaseToPatientPortal,
    reason = 'Doctor clinically confirmed chronic condition.',
    nowIso = new Date().toISOString(),
  } = params;

  if (!isChronicCareDoctor(actor)) {
    throw new Error('Access denied: only an authorized Doctor can confirm a chronic condition.');
  }
  if (!canStaffAccessChronicBranch(actor, record.branchId)) {
    throw new Error('Branch isolation: cannot confirm a record outside your assigned branch.');
  }
  if (record.status === 'Inactive / Closed') {
    throw new Error('Cannot confirm a closed condition without reopening or creating a new record.');
  }

  const entry: ChronicConditionHistoryEntry = {
    id: `chrh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    action: 'Confirmed',
    previousStatus: record.status,
    newStatus: nextStatus,
    performedByUid: actor.uid,
    performedByName: actor.name,
    performedByRole: actor.role,
    performedAt: nowIso,
    reason: reason.trim() || 'Doctor clinically confirmed chronic condition.',
    ...(clinicalNotes?.trim() ? { clinicalNotes: clinicalNotes.trim() } : {}),
  };

  return {
    ...record,
    status: nextStatus,
    diagnosisReference: diagnosisReference?.trim() || record.diagnosisReference,
    clinicalNotes: clinicalNotes !== undefined ? clinicalNotes.trim() || undefined : record.clinicalNotes,
    reviewDate: reviewDate !== undefined ? reviewDate.trim() || undefined : record.reviewDate,
    verifiedByDoctorUid: actor.uid,
    verifiedByDoctorName: actor.name,
    verifiedAt: nowIso,
    releaseToPatientPortal:
      releaseToPatientPortal !== undefined ? releaseToPatientPortal : record.releaseToPatientPortal,
    history: [...(record.history || []), entry],
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };
}

export function updateChronicConditionHelper(params: {
  actor: ChronicCareActor;
  record: ChronicConditionRecord;
  status?: ChronicConditionStatus;
  diagnosisReference?: string;
  clinicalNotes?: string;
  reviewDate?: string;
  releaseToPatientPortal?: boolean;
  reason: string;
  nowIso?: string;
}): ChronicConditionRecord {
  const {
    actor,
    record,
    status,
    diagnosisReference,
    clinicalNotes,
    reviewDate,
    releaseToPatientPortal,
    reason,
    nowIso = new Date().toISOString(),
  } = params;

  if (!isChronicCareDoctor(actor)) {
    throw new Error('Access denied: only an authorized Doctor can modify a clinical chronic condition.');
  }
  if (!canStaffAccessChronicBranch(actor, record.branchId)) {
    throw new Error('Branch isolation: cannot modify a record outside your assigned branch.');
  }
  if (status === 'Inactive / Closed') {
    throw new Error('Use closeChronicConditionHelper with a closure reason to close a condition.');
  }
  if (!reason.trim()) {
    throw new Error('A clinical update reason is required.');
  }

  const nextStatus = status || record.status;
  if (
    record.status === 'Pending Doctor Confirmation' &&
    nextStatus !== 'Pending Doctor Confirmation'
  ) {
    return confirmChronicConditionHelper({
      actor,
      record,
      diagnosisReference,
      clinicalNotes,
      reviewDate,
      nextStatus: nextStatus === 'Controlled' ? 'Confirmed' : (nextStatus as 'Confirmed' | 'Active Monitoring'),
      releaseToPatientPortal,
      reason,
      nowIso,
    });
  }

  const entry: ChronicConditionHistoryEntry = {
    id: `chrh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    action: 'Updated',
    previousStatus: record.status,
    newStatus: nextStatus,
    performedByUid: actor.uid,
    performedByName: actor.name,
    performedByRole: actor.role,
    performedAt: nowIso,
    reason: reason.trim(),
    ...(clinicalNotes?.trim() ? { clinicalNotes: clinicalNotes.trim() } : {}),
  };

  return {
    ...record,
    status: nextStatus,
    diagnosisReference:
      diagnosisReference !== undefined
        ? diagnosisReference.trim() || undefined
        : record.diagnosisReference,
    clinicalNotes:
      clinicalNotes !== undefined ? clinicalNotes.trim() || undefined : record.clinicalNotes,
    reviewDate: reviewDate !== undefined ? reviewDate.trim() || undefined : record.reviewDate,
    releaseToPatientPortal:
      releaseToPatientPortal !== undefined ? releaseToPatientPortal : record.releaseToPatientPortal,
    history: [...(record.history || []), entry],
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };
}

export function closeChronicConditionHelper(params: {
  actor: ChronicCareActor;
  record: ChronicConditionRecord;
  reason: string;
  clinicalNotes?: string;
  nowIso?: string;
}): ChronicConditionRecord {
  const { actor, record, reason, clinicalNotes, nowIso = new Date().toISOString() } = params;
  if (!isChronicCareDoctor(actor)) {
    throw new Error('Access denied: only an authorized Doctor can close a chronic condition.');
  }
  if (!canStaffAccessChronicBranch(actor, record.branchId)) {
    throw new Error('Branch isolation: cannot close a record outside your assigned branch.');
  }
  if (!reason.trim()) {
    throw new Error('Closure reason is required.');
  }
  if (record.status === 'Inactive / Closed') {
    throw new Error('Condition is already marked Inactive / Closed.');
  }

  const entry: ChronicConditionHistoryEntry = {
    id: `chrh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    action: 'Closed',
    previousStatus: record.status,
    newStatus: 'Inactive / Closed',
    performedByUid: actor.uid,
    performedByName: actor.name,
    performedByRole: actor.role,
    performedAt: nowIso,
    reason: reason.trim(),
    ...(clinicalNotes?.trim() ? { clinicalNotes: clinicalNotes.trim() } : {}),
  };

  return {
    ...record,
    status: 'Inactive / Closed',
    closedAt: nowIso,
    closedReason: reason.trim(),
    clinicalNotes: clinicalNotes?.trim()
      ? [record.clinicalNotes, clinicalNotes.trim()].filter(Boolean).join('\n')
      : record.clinicalNotes,
    history: [...(record.history || []), entry],
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };
}

// ---------------------------------------------------------------------------
// 2. DOCTOR-DEFINED MONITORING PLANS (ZERO HARDCODED PROTOCOLS/THRESHOLDS)
// ---------------------------------------------------------------------------

export function createMonitoringPlanHelper(params: {
  actor: ChronicCareActor;
  planReference: string;
  condition: ChronicConditionRecord;
  objectives: string;
  selectedMeasurements: MonitoringMeasurementType[];
  reviewFrequency: string;
  plannedFollowUpDate?: string;
  doctorInstructions: string;
  linkedCarePlanId?: string;
  linkedCarePlanNumber?: string;
  approveImmediately?: boolean;
  releaseToPatientPortal?: boolean;
  nowIso?: string;
}): DoctorMonitoringPlanRecord {
  const {
    actor,
    planReference,
    condition,
    objectives,
    selectedMeasurements,
    reviewFrequency,
    plannedFollowUpDate,
    doctorInstructions,
    linkedCarePlanId,
    linkedCarePlanNumber,
    approveImmediately = true,
    releaseToPatientPortal = false,
    nowIso = new Date().toISOString(),
  } = params;

  if (!isChronicCareDoctor(actor)) {
    throw new Error('Access denied: only an authorized Doctor can create or approve monitoring plans.');
  }
  if (!canStaffAccessChronicBranch(actor, condition.branchId)) {
    throw new Error('Branch isolation: cannot manage monitoring plans outside your assigned branch.');
  }
  if (condition.status === 'Pending Doctor Confirmation' || condition.status === 'Inactive / Closed') {
    throw new Error('Chronic condition must be clinically confirmed or active before creating a monitoring plan.');
  }
  if (!objectives.trim()) {
    throw new Error('Monitoring objectives are required.');
  }
  if (!selectedMeasurements.length) {
    throw new Error('Select at least one longitudinal measurement parameter to track.');
  }
  if (!reviewFrequency.trim()) {
    throw new Error('Review frequency is required.');
  }
  if (!doctorInstructions.trim()) {
    throw new Error('Doctor-authored patient instructions are required.');
  }

  const uniqueMeasurements = Array.from(new Set(selectedMeasurements));
  const status = approveImmediately ? 'Doctor Approved' : 'Draft';

  return {
    id: `mon-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    planReference,
    conditionId: condition.id,
    conditionName: condition.conditionName,
    patientId: condition.patientId,
    patientCode: condition.patientCode,
    patientName: condition.patientName,
    doctorUid: actor.uid,
    doctorName: actor.name,
    branchId: resolveRecordBranchId(condition.branchId || actor.branchId || DEFAULT_BRANCH_ID),
    objectives: objectives.trim(),
    selectedMeasurements: uniqueMeasurements,
    reviewFrequency: reviewFrequency.trim(),
    ...(plannedFollowUpDate?.trim() ? { plannedFollowUpDate: plannedFollowUpDate.trim() } : {}),
    doctorInstructions: doctorInstructions.trim(),
    ...(linkedCarePlanId ? { linkedCarePlanId } : {}),
    ...(linkedCarePlanNumber ? { linkedCarePlanNumber } : {}),
    status,
    releaseToPatientPortal: status === 'Doctor Approved' ? Boolean(releaseToPatientPortal) : false,
    ...(status === 'Doctor Approved'
      ? {
          approvedAt: nowIso,
          approvedByUid: actor.uid,
          approvedByName: actor.name,
        }
      : {}),
    versionNumber: 1,
    versionHistory: [],
    createdAt: nowIso,
    createdByUid: actor.uid,
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };
}

export function amendMonitoringPlanHelper(params: {
  actor: ChronicCareActor;
  plan: DoctorMonitoringPlanRecord;
  objectives?: string;
  selectedMeasurements?: MonitoringMeasurementType[];
  reviewFrequency?: string;
  plannedFollowUpDate?: string;
  doctorInstructions?: string;
  linkedCarePlanId?: string;
  linkedCarePlanNumber?: string;
  releaseToPatientPortal?: boolean;
  reason: string;
  nowIso?: string;
}): DoctorMonitoringPlanRecord {
  const {
    actor,
    plan,
    objectives,
    selectedMeasurements,
    reviewFrequency,
    plannedFollowUpDate,
    doctorInstructions,
    linkedCarePlanId,
    linkedCarePlanNumber,
    releaseToPatientPortal,
    reason,
    nowIso = new Date().toISOString(),
  } = params;

  if (!isChronicCareDoctor(actor)) {
    throw new Error('Access denied: only an authorized Doctor can modify a clinical monitoring plan.');
  }
  if (!canStaffAccessChronicBranch(actor, plan.branchId)) {
    throw new Error('Branch isolation: cannot modify a monitoring plan outside your assigned branch.');
  }
  if (plan.status === 'Closed') {
    throw new Error('Closed monitoring plans cannot be edited.');
  }
  if (!reason.trim()) {
    throw new Error('An amendment reason is required when updating a monitoring plan.');
  }

  const nextMeasurements =
    selectedMeasurements && selectedMeasurements.length > 0
      ? Array.from(new Set(selectedMeasurements))
      : plan.selectedMeasurements;

  const snapshot = {
    versionNumber: plan.versionNumber,
    editedAt: nowIso,
    editedByUid: actor.uid,
    editedByName: actor.name,
    editedByRole: actor.role,
    reason: reason.trim(),
    previousObjectives: plan.objectives,
    previousFrequency: plan.reviewFrequency,
    previousInstructions: plan.doctorInstructions,
    previousMeasurements: [...plan.selectedMeasurements],
  };

  return {
    ...plan,
    objectives: objectives?.trim() || plan.objectives,
    selectedMeasurements: nextMeasurements,
    reviewFrequency: reviewFrequency?.trim() || plan.reviewFrequency,
    plannedFollowUpDate:
      plannedFollowUpDate !== undefined
        ? plannedFollowUpDate.trim() || undefined
        : plan.plannedFollowUpDate,
    doctorInstructions: doctorInstructions?.trim() || plan.doctorInstructions,
    linkedCarePlanId: linkedCarePlanId !== undefined ? linkedCarePlanId || undefined : plan.linkedCarePlanId,
    linkedCarePlanNumber:
      linkedCarePlanNumber !== undefined
        ? linkedCarePlanNumber || undefined
        : plan.linkedCarePlanNumber,
    status: 'Amended',
    releaseToPatientPortal:
      releaseToPatientPortal !== undefined ? releaseToPatientPortal : plan.releaseToPatientPortal,
    approvedAt: nowIso,
    approvedByUid: actor.uid,
    approvedByName: actor.name,
    versionNumber: plan.versionNumber + 1,
    versionHistory: [...(plan.versionHistory || []), snapshot],
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };
}

// ---------------------------------------------------------------------------
// 3. FOLLOW-UP & REVIEW WORKFLOW (WITH DUPLICATE APPOINTMENT PREVENTION)
// ---------------------------------------------------------------------------

export function scheduleChronicReviewHelper(params: {
  actor: ChronicCareActor;
  reviewReference: string;
  condition: ChronicConditionRecord;
  monitoringPlanId?: string;
  doctorUid?: string;
  doctorName: string;
  scheduledDate: string;
  scheduledTime?: string;
  appointmentId?: string;
  followUpId?: string;
  releaseToPatientPortal?: boolean;
  existingReviews: ChronicReviewRecord[];
  notes?: string;
  nowIso?: string;
}): ChronicReviewRecord {
  const {
    actor,
    reviewReference,
    condition,
    monitoringPlanId,
    doctorUid,
    doctorName,
    scheduledDate,
    scheduledTime,
    appointmentId,
    followUpId,
    releaseToPatientPortal = true,
    existingReviews,
    notes,
    nowIso = new Date().toISOString(),
  } = params;

  if (!isActiveStaff(actor) || !['Doctor', 'Receptionist', 'Admin'].includes(actor.role)) {
    throw new Error('Access denied: only Doctors, Receptionists, or Clinic Admins can schedule chronic reviews.');
  }
  if (!canStaffAccessChronicBranch(actor, condition.branchId)) {
    throw new Error('Branch isolation: cannot schedule a review outside your assigned branch.');
  }
  if (condition.status === 'Pending Doctor Confirmation' || condition.status === 'Inactive / Closed') {
    throw new Error('Condition must be confirmed/active before scheduling periodic clinical reviews.');
  }
  if (!scheduledDate.trim()) {
    throw new Error('Scheduled review date is required.');
  }

  const duplicate = existingReviews.find(
    (r) =>
      r.conditionId === condition.id &&
      r.scheduledDate === scheduledDate.trim() &&
      (r.status === 'Scheduled' || r.status === 'Rescheduled')
  );
  if (duplicate) {
    throw new Error(
      `Duplicate review prevented: ${duplicate.reviewReference} is already scheduled on ${scheduledDate} for ${condition.conditionName}.`
    );
  }

  return {
    id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    reviewReference,
    conditionId: condition.id,
    conditionName: condition.conditionName,
    ...(monitoringPlanId ? { monitoringPlanId } : {}),
    patientId: condition.patientId,
    patientCode: condition.patientCode,
    patientName: condition.patientName,
    branchId: resolveRecordBranchId(condition.branchId || actor.branchId || DEFAULT_BRANCH_ID),
    ...(doctorUid ? { doctorUid } : {}),
    doctorName: doctorName.trim() || 'Clinic Doctor',
    scheduledDate: scheduledDate.trim(),
    ...(scheduledTime?.trim() ? { scheduledTime: scheduledTime.trim() } : {}),
    ...(appointmentId ? { appointmentId } : {}),
    ...(followUpId ? { followUpId } : {}),
    status: 'Scheduled',
    releaseToPatientPortal: Boolean(releaseToPatientPortal),
    history: [
      {
        id: `revh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        action: 'Scheduled',
        newStatus: 'Scheduled',
        performedByUid: actor.uid,
        performedByName: actor.name,
        performedByRole: actor.role,
        performedAt: nowIso,
        ...(notes?.trim() ? { notes: notes.trim() } : {}),
      },
    ],
    createdAt: nowIso,
    createdByUid: actor.uid,
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };
}

export function transitionChronicReviewHelper(params: {
  actor: ChronicCareActor;
  review: ChronicReviewRecord;
  nextStatus: ChronicReviewStatus;
  reviewFindings?: string;
  objectiveProgressSummary?: string;
  planChangesSummary?: string;
  nextReviewDate?: string;
  rescheduledDate?: string;
  rescheduledTime?: string;
  notes?: string;
  existingReviews?: ChronicReviewRecord[];
  nowIso?: string;
}): ChronicReviewRecord {
  const {
    actor,
    review,
    nextStatus,
    reviewFindings,
    objectiveProgressSummary,
    planChangesSummary,
    nextReviewDate,
    rescheduledDate,
    rescheduledTime,
    notes,
    existingReviews = [],
    nowIso = new Date().toISOString(),
  } = params;

  if (!isActiveStaff(actor) || !['Doctor', 'Receptionist', 'Admin'].includes(actor.role)) {
    throw new Error('Access denied: unauthorized role for chronic review transition.');
  }
  if (!canStaffAccessChronicBranch(actor, review.branchId)) {
    throw new Error('Branch isolation: cannot modify a review outside your assigned branch.');
  }
  if (review.status === 'Completed' || review.status === 'Cancelled') {
    throw new Error(`Review ${review.reviewReference} is already ${review.status} and cannot be overwritten.`);
  }
  if (nextStatus === 'Completed' && !isChronicCareDoctor(actor)) {
    throw new Error('Access denied: only an authorized Doctor can finalize clinical review findings.');
  }
  if (nextStatus === 'Completed' && !reviewFindings?.trim()) {
    throw new Error('Clinical review findings are required when completing a chronic care review.');
  }

  let effectiveDate = review.scheduledDate;
  if (nextStatus === 'Rescheduled') {
    if (!rescheduledDate?.trim()) {
      throw new Error('A new date is required to reschedule this review.');
    }
    const dup = existingReviews.find(
      (r) =>
        r.id !== review.id &&
        r.conditionId === review.conditionId &&
        r.scheduledDate === rescheduledDate.trim() &&
        (r.status === 'Scheduled' || r.status === 'Rescheduled')
    );
    if (dup) {
      throw new Error(`Duplicate review prevented: ${dup.reviewReference} already exists on ${rescheduledDate}.`);
    }
    effectiveDate = rescheduledDate.trim();
  }

  const historyAction: ChronicReviewRecord['history'][number]['action'] =
    nextStatus === 'Completed'
      ? 'Completed'
      : nextStatus === 'Missed'
      ? 'Missed'
      : nextStatus === 'Rescheduled'
      ? 'Rescheduled'
      : nextStatus === 'Cancelled'
      ? 'Cancelled'
      : 'Scheduled';

  const entry = {
    id: `revh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    action: historyAction,
    previousStatus: review.status,
    newStatus: nextStatus,
    performedByUid: actor.uid,
    performedByName: actor.name,
    performedByRole: actor.role,
    performedAt: nowIso,
    ...(notes?.trim() ? { notes: notes.trim() } : {}),
  };

  return {
    ...review,
    status: nextStatus,
    scheduledDate: effectiveDate,
    scheduledTime:
      nextStatus === 'Rescheduled' && rescheduledTime !== undefined
        ? rescheduledTime.trim() || undefined
        : review.scheduledTime,
    reviewFindings:
      reviewFindings !== undefined ? reviewFindings.trim() || undefined : review.reviewFindings,
    objectiveProgressSummary:
      objectiveProgressSummary !== undefined
        ? objectiveProgressSummary.trim() || undefined
        : review.objectiveProgressSummary,
    planChangesSummary:
      planChangesSummary !== undefined
        ? planChangesSummary.trim() || undefined
        : review.planChangesSummary,
    nextReviewDate:
      nextReviewDate !== undefined ? nextReviewDate.trim() || undefined : review.nextReviewDate,
    ...(nextStatus === 'Completed'
      ? {
          completedAt: nowIso,
          completedByUid: actor.uid,
          completedByName: actor.name,
        }
      : {}),
    history: [...(review.history || []), entry],
    updatedAt: nowIso,
    updatedByUid: actor.uid,
  };
}

// ---------------------------------------------------------------------------
// 4. PATIENT SELF-REPORTED MEASUREMENTS (NEVER AUTO-VERIFIED)
// ---------------------------------------------------------------------------

export function createPatientSelfMeasurementHelper(params: {
  actorUid: string;
  measurementReference: string;
  patient: Patient;
  conditionId?: string;
  measurementType: MonitoringMeasurementType;
  value: number;
  secondaryValue?: number;
  unit?: string;
  recordedAt: string;
  patientNotes?: string;
  nowIso?: string;
}): PatientSelfMeasurementRecord {
  const {
    actorUid,
    measurementReference,
    patient,
    conditionId,
    measurementType,
    value,
    secondaryValue,
    unit,
    recordedAt,
    patientNotes,
    nowIso = new Date().toISOString(),
  } = params;

  if (!actorUid || !patient) {
    throw new Error('Authenticated patient linkage is required to submit a home measurement.');
  }
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error('Measurement value must be a positive finite number.');
  }
  if (
    measurementType === 'blood_pressure_systolic' &&
    secondaryValue !== undefined &&
    (!Number.isFinite(secondaryValue) || secondaryValue <= 0)
  ) {
    throw new Error('Diastolic blood pressure value must be a positive finite number.');
  }

  const meta = MEASUREMENT_METADATA[measurementType] || MEASUREMENT_METADATA.custom;
  const isoRecorded = recordedAt.trim() || nowIso;
  const recordedDate = isoRecorded.slice(0, 10);

  return {
    id: `msr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    measurementReference,
    patientId: patient.id,
    patientCode: patient.patientId,
    patientName: patient.name,
    ...(conditionId ? { conditionId } : {}),
    measurementType,
    label: meta.label,
    value: Number(value),
    ...(secondaryValue !== undefined && Number.isFinite(secondaryValue)
      ? { secondaryValue: Number(secondaryValue) }
      : {}),
    unit: (unit || meta.unit || 'units').trim(),
    recordedAt: isoRecorded,
    recordedDate,
    provenance: 'Patient Reported',
    reviewStatus: 'Unverified Patient Report',
    ...(patientNotes?.trim() ? { patientNotes: patientNotes.trim() } : {}),
    branchId: resolveRecordBranchId(patient.branchId || DEFAULT_BRANCH_ID),
    createdAt: nowIso,
    createdByUid: actorUid,
    updatedAt: nowIso,
  };
}

export function addDoctorNoteToSelfMeasurementHelper(params: {
  actor: ChronicCareActor;
  record: PatientSelfMeasurementRecord;
  doctorNote: string;
  nowIso?: string;
}): PatientSelfMeasurementRecord {
  const { actor, record, doctorNote, nowIso = new Date().toISOString() } = params;
  if (!isChronicCareDoctor(actor)) {
    throw new Error('Access denied: only an authorized Doctor can mark a patient report as reviewed.');
  }
  if (!canStaffAccessChronicBranch(actor, record.branchId)) {
    throw new Error('Branch isolation: access denied for patient record branch.');
  }
  if (!doctorNote.trim()) {
    throw new Error('A doctor review note is required.');
  }

  // Provenance MUST stay 'Patient Reported' — doctor acknowledgment never converts a home report into clinically measured data.
  return {
    ...record,
    provenance: 'Patient Reported',
    reviewStatus: 'Reviewed by Doctor (Patient Reported)',
    doctorNote: doctorNote.trim(),
    reviewedByDoctorUid: actor.uid,
    reviewedByDoctorName: actor.name,
    reviewedAt: nowIso,
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// 5. ZERO-DUPLICATE LONGITUDINAL OBSERVATION AGGREGATOR & BMI CALCULATOR
// ---------------------------------------------------------------------------

export function parseBloodPressureReading(
  bp: string | undefined | null
): { systolic: number; diastolic: number } | null {
  if (!bp || typeof bp !== 'string') return null;
  const match = bp.trim().match(/^(\d{2,3})\s*\/\s*(\d{2,3})$/);
  if (!match) return null;
  const sys = Number(match[1]);
  const dia = Number(match[2]);
  if (!Number.isFinite(sys) || !Number.isFinite(dia) || sys <= 0 || dia <= 0) {
    return null;
  }
  return { systolic: sys, diastolic: dia };
}

export function computeBmiFromPositiveMeasurements(
  weightKg?: number | null,
  heightCm?: number | null
): number | null {
  if (
    typeof weightKg !== 'number' ||
    typeof heightCm !== 'number' ||
    !Number.isFinite(weightKg) ||
    !Number.isFinite(heightCm) ||
    weightKg <= 0 ||
    heightCm <= 0
  ) {
    return null;
  }
  const heightMeters = heightCm / 100;
  if (heightMeters <= 0) return null;
  const bmi = weightKg / (heightMeters * heightMeters);
  if (!Number.isFinite(bmi) || bmi <= 0) return null;
  return Number(bmi.toFixed(1));
}

function mapLabParameterToMeasurementType(
  testName: string,
  parameterName: string
): MonitoringMeasurementType | null {
  const combined = `${testName} ${parameterName}`.toLowerCase();
  if (combined.includes('hba1c')) return 'lab_hba1c';
  if (combined.includes('tsh') || combined.includes('thyroid stimulating')) return 'lab_tsh';
  if (combined.includes('glucose') || combined.includes('blood sugar') || combined.includes('fbs') || combined.includes('ppbs')) {
    return 'lab_glucose';
  }
  return null;
}

export function aggregateLongitudinalPatientObservations(params: {
  patientId: string;
  patientCode?: string;
  consultations: Consultation[];
  diagnosticResults: DiagnosticResultRecord[];
  selfMeasurements: PatientSelfMeasurementRecord[];
  actor?: ChronicCareActor | null;
  activeBranchId?: string;
  crossBranchUnlocked?: boolean;
  portalMode?: boolean;
}): LongitudinalObservationPoint[] {
  const {
    patientId,
    patientCode,
    consultations,
    diagnosticResults,
    selfMeasurements,
    actor,
    crossBranchUnlocked = false,
    portalMode = false,
  } = params;

  const byId = new Map<string, LongitudinalObservationPoint>();

  // 1) Existing Consultations & Vitals (no duplicate vitals collection)
  for (const con of consultations) {
    if (!matchesPatientRef(con.patientId, patientId, patientCode)) continue;
    const branchId = resolveRecordBranchId(con.branchId);
    if (!portalMode && actor && !canStaffAccessChronicBranch(actor, branchId, crossBranchUnlocked)) {
      continue;
    }
    if (portalMode && con.prescriptionStatus !== 'Approved') {
      continue;
    }

    const isDoctorApproved = con.prescriptionStatus === 'Approved';
    const provenance: MeasurementProvenance = isDoctorApproved ? 'Doctor Verified' : 'Staff Recorded';
    const recordedDate = (con.date || '').slice(0, 10);
    if (!recordedDate) continue;
    const recordedAt = con.approvedAt || con.createdAt || `${recordedDate}T09:00:00.000Z`;
    const sourceSummary = `${con.doctorName} · Clinic Visit (${con.date})`;

    const bp = parseBloodPressureReading(con.vitals?.bloodPressure);
    if (bp) {
      const sysId = `obs-con-${con.id}-bp-sys`;
      byId.set(sysId, {
        id: sysId,
        sourceCollection: 'consultations',
        sourceRecordId: con.id,
        patientId,
        measurementType: 'blood_pressure_systolic',
        label: 'Blood Pressure (Systolic / Diastolic)',
        value: bp.systolic,
        secondaryValue: bp.diastolic,
        unit: 'mmHg',
        recordedDate,
        recordedAt,
        provenance,
        isClinicallyVerified: isDoctorApproved,
        branchId,
        sourceSummary,
      });

      const diaId = `obs-con-${con.id}-bp-dia`;
      byId.set(diaId, {
        id: diaId,
        sourceCollection: 'consultations',
        sourceRecordId: con.id,
        patientId,
        measurementType: 'blood_pressure_diastolic',
        label: 'Blood Pressure (Diastolic)',
        value: bp.diastolic,
        unit: 'mmHg',
        recordedDate,
        recordedAt,
        provenance,
        isClinicallyVerified: isDoctorApproved,
        branchId,
        sourceSummary,
      });
    }

    if (typeof con.vitals?.weight === 'number' && Number.isFinite(con.vitals.weight) && con.vitals.weight > 0) {
      const wtId = `obs-con-${con.id}-weight`;
      byId.set(wtId, {
        id: wtId,
        sourceCollection: 'consultations',
        sourceRecordId: con.id,
        patientId,
        measurementType: 'weight',
        label: 'Body Weight',
        value: Number(con.vitals.weight),
        unit: 'kg',
        recordedDate,
        recordedAt,
        provenance,
        isClinicallyVerified: isDoctorApproved,
        branchId,
        sourceSummary,
      });

      const bmi = computeBmiFromPositiveMeasurements(con.vitals.weight, con.vitals.heightCm);
      if (bmi !== null) {
        const bmiId = `obs-con-${con.id}-bmi`;
        byId.set(bmiId, {
          id: bmiId,
          sourceCollection: 'consultations',
          sourceRecordId: con.id,
          patientId,
          measurementType: 'bmi',
          label: 'Body Mass Index (BMI)',
          value: bmi,
          unit: 'kg/m²',
          recordedDate,
          recordedAt,
          provenance,
          isClinicallyVerified: isDoctorApproved,
          branchId,
          sourceSummary,
        });
      }
    }

    if (typeof con.vitals?.pulse === 'number' && Number.isFinite(con.vitals.pulse) && con.vitals.pulse > 0) {
      const pulseId = `obs-con-${con.id}-pulse`;
      byId.set(pulseId, {
        id: pulseId,
        sourceCollection: 'consultations',
        sourceRecordId: con.id,
        patientId,
        measurementType: 'pulse',
        label: 'Pulse Rate',
        value: Number(con.vitals.pulse),
        unit: 'bpm',
        recordedDate,
        recordedAt,
        provenance,
        isClinicallyVerified: isDoctorApproved,
        branchId,
        sourceSummary,
      });
    }

    if (typeof con.vitals?.temperature === 'number' && Number.isFinite(con.vitals.temperature) && con.vitals.temperature > 0) {
      const tempId = `obs-con-${con.id}-temp`;
      byId.set(tempId, {
        id: tempId,
        sourceCollection: 'consultations',
        sourceRecordId: con.id,
        patientId,
        measurementType: 'temperature',
        label: 'Temperature',
        value: Number(con.vitals.temperature),
        unit: '°F',
        recordedDate,
        recordedAt,
        provenance,
        isClinicallyVerified: isDoctorApproved,
        branchId,
        sourceSummary,
      });
    }

    if (typeof con.vitals?.spo2 === 'number' && Number.isFinite(con.vitals.spo2) && con.vitals.spo2 > 0) {
      const spo2Id = `obs-con-${con.id}-spo2`;
      byId.set(spo2Id, {
        id: spo2Id,
        sourceCollection: 'consultations',
        sourceRecordId: con.id,
        patientId,
        measurementType: 'spo2',
        label: 'Oxygen Saturation (SpO₂)',
        value: Number(con.vitals.spo2),
        unit: '%',
        recordedDate,
        recordedAt,
        provenance,
        isClinicallyVerified: isDoctorApproved,
        branchId,
        sourceSummary,
      });
    }
  }

  // 2) Existing Verified Laboratory Reports
  for (const res of diagnosticResults) {
    if (!matchesPatientRef(res.patientId, patientId, patientCode)) continue;
    const isVerifiedLab = res.verificationStatus === 'Verified' || res.verificationStatus === 'Amended';
    if (!isVerifiedLab) continue;
    if (portalMode && (!res.releasedToPatient || res.verificationStatus !== 'Verified')) {
      continue;
    }

    const branchId = resolveRecordBranchId(res.orderingBranchId || res.performingBranchId);
    if (!portalMode && actor && !canStaffAccessChronicBranch(actor, branchId, crossBranchUnlocked)) {
      continue;
    }

    const recordedAt = res.verifiedAt || res.enteredAt || res.createdAt;
    const recordedDate = (recordedAt || '').slice(0, 10);
    if (!recordedDate) continue;

    for (const entry of res.entries || []) {
      const mappedType = mapLabParameterToMeasurementType(entry.testName, entry.parameterName);
      if (!mappedType) continue;
      const numeric =
        typeof entry.numericValue === 'number' && Number.isFinite(entry.numericValue)
          ? entry.numericValue
          : Number.parseFloat(entry.value);
      if (!Number.isFinite(numeric) || numeric <= 0) continue;

      const obsId = `obs-lab-${res.id}-${entry.parameterId || entry.testCode}-${mappedType}`;
      byId.set(obsId, {
        id: obsId,
        sourceCollection: 'diagnosticResults',
        sourceRecordId: res.id,
        patientId,
        measurementType: mappedType,
        label: `${entry.parameterName} (${entry.testName})`,
        value: numeric,
        unit: entry.unit || MEASUREMENT_METADATA[mappedType].unit,
        recordedDate,
        recordedAt,
        provenance: 'Laboratory Generated',
        isClinicallyVerified: true,
        branchId,
        sourceSummary: `${res.reportNumber} · Verified by ${res.verifiedByName || res.doctorName}`,
      });
    }
  }

  // 3) Patient Self-Reported Measurements (explicitly unverified)
  for (const msr of selfMeasurements) {
    if (!matchesPatientRef(msr.patientId, patientId, patientCode)) continue;
    const branchId = resolveRecordBranchId(msr.branchId);
    if (!portalMode && actor && !canStaffAccessChronicBranch(actor, branchId, crossBranchUnlocked)) {
      continue;
    }
    if (!Number.isFinite(msr.value) || msr.value <= 0) continue;

    const obsId = `obs-msr-${msr.id}`;
    byId.set(obsId, {
      id: obsId,
      sourceCollection: 'patientSelfMeasurements',
      sourceRecordId: msr.id,
      patientId,
      ...(msr.conditionId ? { conditionId: msr.conditionId } : {}),
      measurementType: msr.measurementType,
      label: msr.label,
      value: msr.value,
      ...(msr.secondaryValue !== undefined ? { secondaryValue: msr.secondaryValue } : {}),
      unit: msr.unit,
      recordedDate: msr.recordedDate,
      recordedAt: msr.recordedAt,
      provenance: 'Patient Reported',
      isClinicallyVerified: false,
      branchId,
      sourceSummary:
        msr.reviewStatus === 'Reviewed by Doctor (Patient Reported)'
          ? `${msr.measurementReference} · Patient Reported (Doctor Reviewed)`
          : `${msr.measurementReference} · Patient Reported (Unverified)`,
      notes: msr.patientNotes,
    });
  }

  return Array.from(byId.values()).sort((a, b) => {
    const dCmp = a.recordedDate.localeCompare(b.recordedDate);
    if (dCmp !== 0) return dCmp;
    return a.recordedAt.localeCompare(b.recordedAt);
  });
}

// ---------------------------------------------------------------------------
// 6. CLINICAL TREND CHART SERIES BUILDER (NO ZERO-FILL, NO FAKE INTERPOLATION)
// ---------------------------------------------------------------------------

export function buildChronicTrendSeries(params: {
  observations: LongitudinalObservationPoint[];
  measurementType: MonitoringMeasurementType;
  dateAxis?: string[];
  includePatientReported?: boolean;
}): ChronicTrendSeries {
  const {
    observations,
    measurementType,
    dateAxis,
    includePatientReported = true,
  } = params;

  const meta = MEASUREMENT_METADATA[measurementType] || MEASUREMENT_METADATA.custom;
  const filtered = observations
    .filter((o) => {
      if (o.measurementType !== measurementType) return false;
      if (!includePatientReported && o.provenance === 'Patient Reported') return false;
      return true;
    })
    .sort((a, b) => a.recordedDate.localeCompare(b.recordedDate));

  const unit = filtered[0]?.unit || meta.unit;

  const dates: string[] =
    dateAxis && dateAxis.length > 0
      ? Array.from(new Set([...dateAxis, ...filtered.map((o) => o.recordedDate)])).sort()
      : Array.from(new Set(filtered.map((o) => o.recordedDate))).sort();

  const points: ChronicTrendPoint[] = dates.map((d) => {
    const matchesForDate = filtered.filter((o) => o.recordedDate === d);
    const chosen = matchesForDate[matchesForDate.length - 1];
    const shortLabel = d.length === 10 ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : d;
    if (!chosen) {
      return {
        date: d,
        label: shortLabel,
        value: null,
        secondaryValue: measurementType === 'blood_pressure_systolic' ? null : undefined,
        unit,
      };
    }
    return {
      date: d,
      label: shortLabel,
      value: chosen.value,
      ...(chosen.secondaryValue !== undefined ? { secondaryValue: chosen.secondaryValue } : {}),
      unit: chosen.unit,
      provenance: chosen.provenance,
      isClinicallyVerified: chosen.isClinicallyVerified,
      sourceSummary: chosen.sourceSummary,
    };
  });

  const validPoints = points.filter((p): p is ChronicTrendPoint & { value: number } => p.value !== null);
  const allNumeric = validPoints.flatMap((p) =>
    p.secondaryValue !== undefined && p.secondaryValue !== null ? [p.value, p.secondaryValue] : [p.value]
  );

  const latest = validPoints.length > 0 ? validPoints[validPoints.length - 1] : null;

  return {
    measurementType,
    title: meta.label,
    unit,
    ...(measurementType === 'blood_pressure_systolic' ? { secondaryLabel: 'Diastolic' } : {}),
    points,
    validPointCount: validPoints.length,
    hasInsufficientData: validPoints.length < 2,
    latestValue: latest ? latest.value : null,
    ...(latest && latest.secondaryValue !== undefined
      ? { latestSecondaryValue: latest.secondaryValue }
      : {}),
    ...(latest ? { latestDate: latest.date } : {}),
    minValue: allNumeric.length > 0 ? Math.min(...allNumeric) : null,
    maxValue: allNumeric.length > 0 ? Math.max(...allNumeric) : null,
    disclaimer: CLINICAL_MONITORING_DISCLAIMER,
  };
}

// ---------------------------------------------------------------------------
// 7. PATIENT PORTAL SANITIZERS & PRIVACY-SAFE NOTIFICATIONS
// ---------------------------------------------------------------------------

export interface PortalChronicConditionView {
  id: string;
  conditionReference: string;
  patientId: string;
  patientCode: string;
  patientName: string;
  conditionName: string;
  category: ChronicConditionCategory;
  dateRecorded: string;
  verifiedByDoctorName?: string;
  verifiedAt?: string;
  status: ChronicConditionStatus;
  reviewDate?: string;
}

export function sanitizeChronicConditionForPortal(
  record: ChronicConditionRecord,
  linkedPatientDocId: string,
  linkedPatientCode?: string
): PortalChronicConditionView | null {
  if (!matchesPatientRef(record.patientId, linkedPatientDocId, linkedPatientCode)) {
    return null;
  }
  if (!record.releaseToPatientPortal || record.status === 'Pending Doctor Confirmation') {
    return null;
  }
  return {
    id: record.id,
    conditionReference: record.conditionReference,
    patientId: record.patientId,
    patientCode: record.patientCode,
    patientName: record.patientName,
    conditionName: record.conditionName,
    category: record.category,
    dateRecorded: record.dateRecorded,
    verifiedByDoctorName: record.verifiedByDoctorName,
    verifiedAt: record.verifiedAt,
    status: record.status,
    reviewDate: record.reviewDate,
  };
}

export interface PortalMonitoringPlanView {
  id: string;
  planReference: string;
  conditionId: string;
  conditionName: string;
  patientId: string;
  patientCode: string;
  doctorName: string;
  objectives: string;
  selectedMeasurements: MonitoringMeasurementType[];
  reviewFrequency: string;
  plannedFollowUpDate?: string;
  doctorInstructions: string;
  linkedCarePlanId?: string;
  linkedCarePlanNumber?: string;
  status: DoctorMonitoringPlanRecord['status'];
  versionNumber: number;
  approvedAt?: string;
}

export function sanitizeMonitoringPlanForPortal(
  plan: DoctorMonitoringPlanRecord,
  linkedPatientDocId: string,
  linkedPatientCode?: string
): PortalMonitoringPlanView | null {
  if (!matchesPatientRef(plan.patientId, linkedPatientDocId, linkedPatientCode)) {
    return null;
  }
  if (!plan.releaseToPatientPortal || plan.status === 'Draft') {
    return null;
  }
  return {
    id: plan.id,
    planReference: plan.planReference,
    conditionId: plan.conditionId,
    conditionName: plan.conditionName,
    patientId: plan.patientId,
    patientCode: plan.patientCode,
    doctorName: plan.doctorName,
    objectives: plan.objectives,
    selectedMeasurements: [...plan.selectedMeasurements],
    reviewFrequency: plan.reviewFrequency,
    plannedFollowUpDate: plan.plannedFollowUpDate,
    doctorInstructions: plan.doctorInstructions,
    linkedCarePlanId: plan.linkedCarePlanId,
    linkedCarePlanNumber: plan.linkedCarePlanNumber,
    status: plan.status,
    versionNumber: plan.versionNumber,
    approvedAt: plan.approvedAt,
  };
}

export interface PortalChronicReviewView {
  id: string;
  reviewReference: string;
  conditionId: string;
  conditionName: string;
  monitoringPlanId?: string;
  patientId: string;
  patientCode: string;
  doctorName: string;
  scheduledDate: string;
  scheduledTime?: string;
  appointmentId?: string;
  status: ChronicReviewStatus;
  objectiveProgressSummary?: string;
  nextReviewDate?: string;
}

export function sanitizeChronicReviewForPortal(
  review: ChronicReviewRecord,
  linkedPatientDocId: string,
  linkedPatientCode?: string
): PortalChronicReviewView | null {
  if (!matchesPatientRef(review.patientId, linkedPatientDocId, linkedPatientCode)) {
    return null;
  }
  if (!review.releaseToPatientPortal) {
    return null;
  }
  return {
    id: review.id,
    reviewReference: review.reviewReference,
    conditionId: review.conditionId,
    conditionName: review.conditionName,
    monitoringPlanId: review.monitoringPlanId,
    patientId: review.patientId,
    patientCode: review.patientCode,
    doctorName: review.doctorName,
    scheduledDate: review.scheduledDate,
    scheduledTime: review.scheduledTime,
    appointmentId: review.appointmentId,
    status: review.status,
    objectiveProgressSummary: review.objectiveProgressSummary,
    nextReviewDate: review.nextReviewDate,
  };
}

export function filterSelfMeasurementsForPatientPortal(
  items: PatientSelfMeasurementRecord[],
  linkedPatientDocId: string,
  linkedPatientCode?: string
): PatientSelfMeasurementRecord[] {
  return items
    .filter((m) => matchesPatientRef(m.patientId, linkedPatientDocId, linkedPatientCode))
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
}

export function buildChronicCareNotification(params: {
  type: Extract<
    NotificationType,
    | 'chronic_review_scheduled'
    | 'chronic_review_upcoming'
    | 'chronic_review_missed'
    | 'chronic_plan_updated'
  >;
  recipientUid?: string;
  recipientPatientId?: string;
  recipientRoles?: StaffRole[];
  relatedRecordId: string;
  referenceLabel: string;
  scheduledDate?: string;
  createdByUid?: string;
}): AppNotification {
  const {
    type,
    recipientUid,
    recipientPatientId,
    recipientRoles,
    relatedRecordId,
    referenceLabel,
    scheduledDate,
    createdByUid,
  } = params;

  const titleByType: Record<typeof type, string> = {
    chronic_review_scheduled: 'Monitoring Review Scheduled',
    chronic_review_upcoming: 'Upcoming Monitoring Review Reminder',
    chronic_review_missed: 'Missed Monitoring Review Follow-Up',
    chronic_plan_updated: 'Doctor Monitoring Plan Approved',
  };

  const dateSuffix = scheduledDate ? ` for ${scheduledDate}` : '';
  const messageByType: Record<typeof type, string> = {
    chronic_review_scheduled: `Review ${referenceLabel} has been scheduled${dateSuffix}.`,
    chronic_review_upcoming: `Upcoming scheduled care review ${referenceLabel}${dateSuffix}.`,
    chronic_review_missed: `Scheduled review ${referenceLabel}${dateSuffix} was marked missed. Please reschedule.`,
    chronic_plan_updated: `Your doctor approved an updated longitudinal monitoring plan (${referenceLabel}).`,
  };

  return createSafeNotification({
    recipientUid,
    recipientPatientId,
    recipientRoles: recipientUid ? undefined : recipientRoles || ['Doctor', 'Receptionist', 'Admin'],
    title: titleByType[type],
    message: messageByType[type],
    type,
    category: 'chronic_care',
    relatedRecordId,
    actionModule: 'chronicDisease',
    createdByUid,
    priority: type === 'chronic_review_missed' ? 'high' : 'normal',
    dedupKey: `${type}__${relatedRecordId}__${scheduledDate || 'na'}__${recipientUid || 'staff'}`,
  });
}
