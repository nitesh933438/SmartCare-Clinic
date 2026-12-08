/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ClinicalProcedureRecord,
  ProcedureCatalogueItem,
  ProcedureStatus,
  PreProcedureChecklistItem,
  ProcedureDocumentationRecord,
  Patient,
  StaffRole,
} from '../types/clinic';
import { DEFAULT_BRANCH_ID, resolveRecordBranchId } from './branchIsolation';

export interface ProcedureActor {
  uid: string;
  name: string;
  role: StaffRole;
  status: string;
  branchId?: string;
  branchIds?: string[];
}

function isActiveStaff(actor: ProcedureActor | null | undefined): actor is ProcedureActor {
  return Boolean(actor && actor.uid && actor.status === 'active');
}

export function isProcedureDoctor(actor: ProcedureActor | null | undefined): boolean {
  return isActiveStaff(actor) && actor.role === 'Doctor';
}

export function canManageProcedureCatalogue(actor: ProcedureActor | null | undefined): boolean {
  return isActiveStaff(actor) && (actor.role === 'Admin' || actor.role === 'Doctor');
}

export function canScheduleProcedure(actor: ProcedureActor | null | undefined): boolean {
  return (
    isActiveStaff(actor) &&
    (actor.role === 'Doctor' || actor.role === 'Receptionist' || actor.role === 'Admin')
  );
}

export function canApproveOrDocumentProcedure(actor: ProcedureActor | null | undefined): boolean {
  return isProcedureDoctor(actor) || (isActiveStaff(actor) && actor.role === 'Admin');
}

export function canCompleteProcedureChecklist(actor: ProcedureActor | null | undefined): boolean {
  return (
    isActiveStaff(actor) &&
    (actor.role === 'Doctor' || actor.role === 'Receptionist' || actor.role === 'Pharmacist' || actor.role === 'Admin')
  );
}

export function canViewProcedureClinicalDetails(actor: ProcedureActor | null | undefined): boolean {
  if (!isActiveStaff(actor)) return false;
  // Accountants cannot access unnecessary clinical details
  if (actor.role === 'Accountant') return false;
  return true;
}

export function canAccessProcedureBranch(
  actor: ProcedureActor | null | undefined,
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
// 1. PROCEDURE CATALOGUE VALIDATION
// ---------------------------------------------------------------------------

export function validateProcedureCatalogueItem(input: {
  name: string;
  category: string;
  estimatedDurationMinutes: number;
  preparationInstructions: string;
  billingAmountPaise: number;
}): { name: string; category: string; estimatedDurationMinutes: number; preparationInstructions: string; billingAmountPaise: number } {
  const name = input.name.trim();
  if (name.length < 3) {
    throw new Error('Procedure name must be at least 3 characters.');
  }
  const category = input.category.trim() || 'General Surgery';
  const estimatedDurationMinutes = Number(input.estimatedDurationMinutes);
  if (isNaN(estimatedDurationMinutes) || estimatedDurationMinutes <= 0) {
    throw new Error('Estimated duration must be a positive integer in minutes.');
  }
  const preparationInstructions = input.preparationInstructions.trim() || 'Standard preoperative preparation protocol.';
  const billingAmountPaise = Number(input.billingAmountPaise);
  if (isNaN(billingAmountPaise) || billingAmountPaise < 0) {
    throw new Error('Billing amount in paise cannot be negative.');
  }

  return {
    name,
    category,
    estimatedDurationMinutes,
    preparationInstructions,
    billingAmountPaise,
  };
}

// ---------------------------------------------------------------------------
// 2. PROCEDURE SCHEDULING & CONFLICT PREVENTION
// ---------------------------------------------------------------------------

export function buildClinicalProcedureRecord(params: {
  actor: ProcedureActor;
  procedureNumber: string;
  patient: Patient;
  catalogueItem: ProcedureCatalogueItem;
  scheduledDateTime: string;
  department: string;
  consultationId?: string;
  branchId?: string;
  existingProcedures: ClinicalProcedureRecord[];
  idempotencyKey?: string;
  allowConflict?: boolean;
}): { procedure: ClinicalProcedureRecord; wasIdempotentHit: boolean } {
  const {
    actor,
    procedureNumber,
    patient,
    catalogueItem,
    scheduledDateTime,
    department,
    consultationId,
    branchId,
    existingProcedures,
    idempotencyKey,
    allowConflict = false,
  } = params;

  if (!canScheduleProcedure(actor)) {
    throw new Error('Unauthorized: Staff role lacks permission to schedule clinical procedures.');
  }
  if (patient.status === 'Archived') {
    throw new Error(`Cannot schedule a procedure for archived patient ${patient.name}.`);
  }
  if (!catalogueItem.active) {
    throw new Error(`Procedure "${catalogueItem.name}" is currently inactive in the catalogue.`);
  }

  if (idempotencyKey) {
    const existing = existingProcedures.find((p) => p.idempotencyKey === idempotencyKey);
    if (existing) {
      return { procedure: existing, wasIdempotentHit: true };
    }
  }

  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(scheduledDateTime) && !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(scheduledDateTime)) {
    throw new Error('Scheduled date and time must be in YYYY-MM-DDTHH:MM format.');
  }

  const procedureBranch = resolveRecordBranchId(branchId || actor.branchId || DEFAULT_BRANCH_ID);

  if (!allowConflict) {
    const conflict = existingProcedures.find((p) => {
      if (p.status === 'Cancelled' || p.status === 'Completed') return false;
      return p.patientId === patient.id && p.scheduledDateTime === scheduledDateTime && resolveRecordBranchId(p.branchId) === procedureBranch;
    });
    if (conflict) {
      throw new Error(`Scheduling Conflict: Patient already has procedure (${conflict.procedureNumber}) scheduled at ${scheduledDateTime}.`);
    }
  }

  const nowIso = new Date().toISOString();
  const procedureId = idempotencyKey
    ? `proc_${idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)}`
    : `proc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const defaultChecklist: PreProcedureChecklistItem[] = [
    { id: 'chk-1', title: 'Patient Identity & Consent Verification', completed: false, requiredDoctorReview: true },
    { id: 'chk-2', title: 'Preoperative Vital Signs Recorded', completed: false, requiredDoctorReview: false },
    { id: 'chk-3', title: 'Allergy & Fasting Status Confirmation', completed: false, requiredDoctorReview: true },
    { id: 'chk-4', title: 'Surgical Site Marking & Equipment Check', completed: false, requiredDoctorReview: true },
  ];

  const initialVersion = {
    versionNumber: 1,
    modifiedAt: nowIso,
    modifiedByUid: actor.uid,
    modifiedByName: actor.name,
    modifiedByRole: actor.role,
    changeReason: 'Initial procedure scheduling',
    snapshotSummary: `Scheduled procedure ${catalogueItem.name} for ${patient.name}.`,
  };

  const procedure: ClinicalProcedureRecord = {
    id: procedureId,
    procedureNumber,
    patientId: patient.id,
    patientCode: patient.patientId,
    patientName: patient.name,
    patientPhone: patient.phone,
    consultationId,
    doctorId: actor.uid,
    doctorName: actor.name,
    branchId: procedureBranch,
    department: department.trim() || 'General Surgery',
    catalogueItemId: catalogueItem.id,
    procedureName: catalogueItem.name,
    category: catalogueItem.category,
    scheduledDateTime,
    estimatedDurationMinutes: catalogueItem.estimatedDurationMinutes,
    status: 'Scheduled',
    consentRequired: Boolean(catalogueItem.consentTemplateId),
    consentObtained: false,
    checklist: defaultChecklist,
    billingAmountPaise: catalogueItem.billingAmountPaise,
    billingStatus: 'Unbilled',
    versionHistory: [initialVersion],
    idempotencyKey,
    createdAt: nowIso,
    createdByUid: actor.uid,
    createdByName: actor.name,
    updatedAt: nowIso,
  };

  return { procedure, wasIdempotentHit: false };
}

// ---------------------------------------------------------------------------
// 3. PATIENT PORTAL ISOLATION
// ---------------------------------------------------------------------------

export function filterProceduresForPatient(
  procedures: ClinicalProcedureRecord[],
  patientId?: string,
  linkedPatientDocId?: string
): ClinicalProcedureRecord[] {
  if (!patientId && !linkedPatientDocId) return [];
  return procedures.filter((p) => {
    const matchesId = patientId && p.patientId === patientId;
    const matchesDocId = linkedPatientDocId && p.patientId === linkedPatientDocId;
    if (!matchesId && !matchesDocId) return false;
    // Patient portal only shows approved, scheduled, completed, or active procedures (never Draft or Cancelled without permission)
    return p.status !== 'Draft';
  });
}
