/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  CarePlanObjective,
  CarePlanObjectiveStatus,
  CarePlanProgressRecord,
  CarePlanStatus,
  CarePlanVersionRecord,
  ClinicalCarePlanRecord,
  Consultation,
  Patient,
  StaffRole,
} from '../types/clinic';
import { DEFAULT_BRANCH_ID, resolveRecordBranchId } from './branchIsolation';

export interface CarePlanActor {
  uid: string;
  name: string;
  role: StaffRole;
  status: string;
  branchId?: string;
  branchIds?: string[];
}

export const CARE_PLAN_STATUS_STAGES: CarePlanStatus[] = [
  'Draft',
  'Pending Approval',
  'Active',
  'On Hold',
  'Completed',
  'Cancelled',
];

function isActiveStaff(actor: CarePlanActor | null | undefined): actor is CarePlanActor {
  return Boolean(actor && actor.uid && actor.status === 'active');
}

export function isCarePlanDoctor(actor: CarePlanActor | null | undefined): boolean {
  return isActiveStaff(actor) && actor.role === 'Doctor';
}

export function canManageCarePlans(actor: CarePlanActor | null | undefined): boolean {
  return isActiveStaff(actor) && (actor.role === 'Doctor' || actor.role === 'Admin');
}

export function canRecordCarePlanProgress(actor: CarePlanActor | null | undefined): boolean {
  return (
    isActiveStaff(actor) &&
    (actor.role === 'Doctor' ||
      actor.role === 'Receptionist' ||
      actor.role === 'Pharmacist' ||
      actor.role === 'Admin')
  );
}

export function canViewCarePlanClinicalDetails(actor: CarePlanActor | null | undefined): boolean {
  if (!isActiveStaff(actor)) return false;
  // Accountants cannot access unnecessary clinical details
  if (actor.role === 'Accountant') return false;
  return true;
}

export function canAccessCarePlanBranch(
  actor: CarePlanActor | null | undefined,
  branchId: string
): boolean {
  if (!isActiveStaff(actor)) return false;
  if (actor.role === 'Admin') return true;
  const resolved = resolveRecordBranchId(branchId);
  if (actor.branchIds && actor.branchIds.length > 0) {
    return actor.branchIds.includes(resolved);
  }
  if (actor.branchId) {
    return resolveRecordBranchId(actor.branchId) === resolved;
  }
  return true;
}

// ---------------------------------------------------------------------------
// 1. CARE PLAN CREATION & VALIDATION
// ---------------------------------------------------------------------------

export function buildClinicalCarePlanRecord(params: {
  actor: CarePlanActor;
  carePlanNumber: string;
  patient: Patient;
  consultation: Consultation;
  creationDate: string;
  plannedReviewDate: string;
  objectives: Array<{ title: string; description: string; targetDate?: string; status?: CarePlanObjectiveStatus }>;
  careInstructions: string;
  lifestyleGuidance: string;
  plannedProcedures?: string[];
  reviewMilestones?: string[];
  linkedPrescriptionIds?: string[];
  linkedAppointmentIds?: string[];
  initialStatus?: CarePlanStatus;
  existingCarePlans: ClinicalCarePlanRecord[];
  idempotencyKey?: string;
  allowDuplicatePlan?: boolean;
}): { carePlan: ClinicalCarePlanRecord; wasIdempotentHit: boolean } {
  const {
    actor,
    carePlanNumber,
    patient,
    consultation,
    creationDate,
    plannedReviewDate,
    objectives,
    careInstructions,
    lifestyleGuidance,
    plannedProcedures,
    reviewMilestones,
    linkedPrescriptionIds,
    linkedAppointmentIds,
    initialStatus = 'Active',
    existingCarePlans,
    idempotencyKey,
    allowDuplicatePlan = false,
  } = params;

  if (!isCarePlanDoctor(actor)) {
    throw new Error('Only an active Doctor can create or prescribe clinical care plans.');
  }
  if (patient.status === 'Archived') {
    throw new Error(`Cannot create a care plan for archived patient ${patient.name}.`);
  }
  if (consultation.patientId !== patient.id) {
    throw new Error('Consultation record does not match the selected patient.');
  }

  if (idempotencyKey) {
    const existing = existingCarePlans.find((cp) => cp.idempotencyKey === idempotencyKey);
    if (existing) {
      return { carePlan: existing, wasIdempotentHit: true };
    }
  }

  const cleanInstructions = careInstructions.trim();
  if (cleanInstructions.length < 10) {
    throw new Error('Doctor-approved care instructions must be at least 10 characters.');
  }

  const cleanLifestyle = lifestyleGuidance.trim();
  if (cleanLifestyle.length < 5) {
    throw new Error('Lifestyle and self-care guidance is required (at least 5 characters).');
  }

  if (!Array.isArray(objectives) || objectives.length === 0) {
    throw new Error('At least one treatment objective must be defined.');
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(creationDate)) {
    throw new Error('Creation date must be in YYYY-MM-DD format.');
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(plannedReviewDate)) {
    throw new Error('Planned review date must be in YYYY-MM-DD format.');
  }

  if (plannedReviewDate < creationDate) {
    throw new Error('Planned review date cannot be earlier than the care plan creation date.');
  }

  if (!allowDuplicatePlan) {
    const duplicate = existingCarePlans.find((cp) => {
      if (cp.status === 'Cancelled' || cp.status === 'Completed') return false;
      return cp.patientId === patient.id && cp.consultationId === consultation.id && cp.status === 'Active';
    });
    if (duplicate) {
      throw new Error(`An active care plan (${duplicate.carePlanNumber}) already exists for this patient consultation.`);
    }
  }

  const planBranch = resolveRecordBranchId(consultation.branchId || actor.branchId || DEFAULT_BRANCH_ID);
  const nowIso = new Date().toISOString();
  const carePlanId = idempotencyKey
    ? `cp_${idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)}`
    : `cp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const mappedObjectives: CarePlanObjective[] = objectives.map((obj, idx) => ({
    id: `obj-${Date.now()}-${idx + 1}`,
    title: obj.title.trim(),
    description: obj.description.trim(),
    targetDate: obj.targetDate?.trim() || undefined,
    status: obj.status || 'Pending',
  }));

  const initialVersion: CarePlanVersionRecord = {
    versionNumber: 1,
    modifiedAt: nowIso,
    modifiedByUid: actor.uid,
    modifiedByName: actor.name,
    modifiedByRole: actor.role,
    changeReason: 'Initial care plan creation',
    snapshotSummary: `Created care plan with ${mappedObjectives.length} objectives.`,
  };

  const carePlan: ClinicalCarePlanRecord = {
    id: carePlanId,
    carePlanNumber,
    patientId: patient.id,
    patientCode: patient.patientId,
    patientName: patient.name,
    patientPhone: patient.phone,
    consultationId: consultation.id,
    doctorId: actor.uid,
    doctorName: actor.name,
    branchId: planBranch,
    department: (consultation as unknown as { department?: string }).department || 'General OPD',
    creationDate,
    plannedReviewDate,
    status: initialStatus,
    objectives: mappedObjectives,
    careInstructions: cleanInstructions,
    lifestyleGuidance: cleanLifestyle,
    plannedProcedures: plannedProcedures?.map((p) => p.trim()).filter(Boolean),
    reviewMilestones: reviewMilestones?.map((m) => m.trim()).filter(Boolean),
    linkedPrescriptionIds: linkedPrescriptionIds || [],
    linkedAppointmentIds: linkedAppointmentIds || [],
    progressUpdates: [],
    versionHistory: [initialVersion],
    idempotencyKey,
    createdAt: nowIso,
    createdByUid: actor.uid,
    createdByName: actor.name,
    updatedAt: nowIso,
  };

  return { carePlan, wasIdempotentHit: false };
}

// ---------------------------------------------------------------------------
// 2. CARE PLAN STATUS LIFECYCLE & TRANSITIONS
// ---------------------------------------------------------------------------

const ALLOWED_CARE_PLAN_TRANSITIONS: Record<CarePlanStatus, CarePlanStatus[]> = {
  Draft: ['Pending Approval', 'Active', 'Cancelled'],
  'Pending Approval': ['Active', 'Draft', 'Cancelled'],
  Active: ['On Hold', 'Completed', 'Cancelled'],
  'On Hold': ['Active', 'Cancelled'],
  Completed: [],
  Cancelled: [],
};

export function transitionCarePlanStatus(params: {
  actor: CarePlanActor;
  carePlan: ClinicalCarePlanRecord;
  nextStatus: CarePlanStatus;
  reason?: string;
  notes?: string;
}): ClinicalCarePlanRecord {
  const { actor, carePlan, nextStatus, reason, notes } = params;

  if (!isActiveStaff(actor)) {
    throw new Error('Active clinic staff authorization required.');
  }

  // Doctor authorization required for approval, activation, or completion
  if (
    (nextStatus === 'Active' || nextStatus === 'Completed' || nextStatus === 'Pending Approval') &&
    !canManageCarePlans(actor)
  ) {
    throw new Error(`Only authorized doctors or administrators can transition a care plan to "${nextStatus}".`);
  }

  const allowed = ALLOWED_CARE_PLAN_TRANSITIONS[carePlan.status] || [];
  if (!allowed.includes(nextStatus)) {
    throw new Error(`Invalid care plan status transition from "${carePlan.status}" to "${nextStatus}".`);
  }

  if (nextStatus === 'Cancelled' || nextStatus === 'On Hold') {
    const cleanReason = (reason || notes || '').trim();
    if (cleanReason.length < 5) {
      throw new Error(`A documented reason (at least 5 characters) is required when marking a care plan as ${nextStatus}.`);
    }
  }

  const nowIso = new Date().toISOString();
  const versionNum = (carePlan.versionHistory?.length || 0) + 1;
  const versionRecord: CarePlanVersionRecord = {
    versionNumber: versionNum,
    modifiedAt: nowIso,
    modifiedByUid: actor.uid,
    modifiedByName: actor.name,
    modifiedByRole: actor.role,
    changeReason: reason?.trim() || notes?.trim() || `Status transitioned from ${carePlan.status} to ${nextStatus}`,
    snapshotSummary: `Status changed to ${nextStatus}.`,
  };

  return {
    ...carePlan,
    status: nextStatus,
    cancellationReason: nextStatus === 'Cancelled' ? reason?.trim() || carePlan.cancellationReason : carePlan.cancellationReason,
    versionHistory: [...(carePlan.versionHistory || []), versionRecord],
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// 3. PROGRESS TRACKING & UPDATES
// ---------------------------------------------------------------------------

export function addCarePlanProgressUpdate(params: {
  actor: CarePlanActor;
  carePlan: ClinicalCarePlanRecord;
  goalProgressSummary: string;
  completionStatus: CarePlanProgressRecord['completionStatus'];
  reviewNotes: string;
}): ClinicalCarePlanRecord {
  const { actor, carePlan, goalProgressSummary, completionStatus, reviewNotes } = params;

  if (!canRecordCarePlanProgress(actor)) {
    throw new Error('Authorized staff authorization required to record care plan progress.');
  }

  if (carePlan.status === 'Cancelled' || carePlan.status === 'Completed') {
    throw new Error(`Cannot record progress updates for a ${carePlan.status.toLowerCase()} care plan.`);
  }

  const cleanSummary = goalProgressSummary.trim();
  if (cleanSummary.length < 3) {
    throw new Error('Goal progress summary must be provided.');
  }

  const cleanNotes = reviewNotes.trim();
  if (cleanNotes.length < 3) {
    throw new Error('Review notes must be provided.');
  }

  const nowIso = new Date().toISOString();
  const isDoc = isCarePlanDoctor(actor);

  const progressRecord: CarePlanProgressRecord = {
    id: `prog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    carePlanId: carePlan.id,
    goalProgressSummary: cleanSummary,
    completionStatus,
    reviewNotes: cleanNotes,
    recordedAt: nowIso,
    recordedByUid: actor.uid,
    recordedByName: actor.name,
    recordedByRole: actor.role,
    doctorApproved: isDoc,
    doctorApprovedAt: isDoc ? nowIso : undefined,
    doctorApprovedByUid: isDoc ? actor.uid : undefined,
    doctorApprovedByName: isDoc ? actor.name : undefined,
  };

  return {
    ...carePlan,
    progressUpdates: [...(carePlan.progressUpdates || []), progressRecord],
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// 4. AMENDING CARE PLANS (VERSION CONTROL)
// ---------------------------------------------------------------------------

export function amendCarePlanRecord(params: {
  actor: CarePlanActor;
  carePlan: ClinicalCarePlanRecord;
  updates: Partial<Pick<ClinicalCarePlanRecord, 'careInstructions' | 'lifestyleGuidance' | 'objectives' | 'plannedProcedures' | 'reviewMilestones' | 'plannedReviewDate'>>;
  changeReason: string;
}): ClinicalCarePlanRecord {
  const { actor, carePlan, updates, changeReason } = params;

  if (!isCarePlanDoctor(actor)) {
    throw new Error('Only an active Doctor can amend clinical care plan instructions and objectives.');
  }

  if (carePlan.status === 'Cancelled' || carePlan.status === 'Completed') {
    throw new Error(`Cannot amend a ${carePlan.status.toLowerCase()} care plan.`);
  }

  const cleanReason = changeReason.trim();
  if (cleanReason.length < 5) {
    throw new Error('A documented reason (at least 5 characters) is required when amending a care plan.');
  }

  const nowIso = new Date().toISOString();
  const versionNum = (carePlan.versionHistory?.length || 0) + 1;
  const versionRecord: CarePlanVersionRecord = {
    versionNumber: versionNum,
    modifiedAt: nowIso,
    modifiedByUid: actor.uid,
    modifiedByName: actor.name,
    modifiedByRole: actor.role,
    changeReason: cleanReason,
    snapshotSummary: `Care plan amended. Updated fields: ${Object.keys(updates).join(', ')}`,
  };

  return {
    ...carePlan,
    ...updates,
    versionHistory: [...(carePlan.versionHistory || []), versionRecord],
    updatedAt: nowIso,
  };
}

// ---------------------------------------------------------------------------
// 5. PATIENT PORTAL ISOLATION & REDACTION
// ---------------------------------------------------------------------------

export function filterCarePlansForPatient(
  carePlans: ClinicalCarePlanRecord[],
  patientId: string | undefined
): ClinicalCarePlanRecord[] {
  if (!patientId) return [];
  return carePlans.filter(
    (cp) =>
      cp.patientId === patientId &&
      (cp.status === 'Active' || cp.status === 'Completed' || cp.status === 'On Hold')
  );
}

export function redactCarePlanForRole(
  carePlan: ClinicalCarePlanRecord,
  actor: CarePlanActor | null | undefined
): ClinicalCarePlanRecord | null {
  if (!isActiveStaff(actor)) return null;
  if (!canViewCarePlanClinicalDetails(actor)) {
    // Accountant sees administrative summary only, no clinical care instructions
    return {
      ...carePlan,
      careInstructions: '[Restricted clinical care instructions]',
      lifestyleGuidance: '[Restricted lifestyle guidance]',
      objectives: [],
      plannedProcedures: [],
    };
  }
  return carePlan;
}
