/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import {
  buildClinicalProcedureRecord,
  validateProcedureCatalogueItem,
  filterProceduresForPatient,
  isProcedureDoctor,
  canManageProcedureCatalogue,
  canScheduleProcedure,
  canApproveOrDocumentProcedure,
  canCompleteProcedureChecklist,
  canViewProcedureClinicalDetails,
  canAccessProcedureBranch,
} from '../../src/lib/procedures';
import { Patient, ProcedureCatalogueItem, ClinicalProcedureRecord } from '../../src/types/clinic';

describe('Phase 40: Clinical Procedure & Minor Surgery Management', () => {
  const mockPatient: Patient = {
    id: 'pat-1',
    patientId: 'SC-2026-0001',
    name: 'Aarav Sharma',
    phone: '9876543210',
    age: 32,
    gender: 'Male',
    bloodGroup: 'B+',
    registrationDate: '2026-01-01',
    lastVisit: '2026-01-01',
    allergies: ['None'],
    address: 'Mumbai',
    emergencyContact: { name: 'Pooja', relationship: 'Spouse', phone: '9876543211' },
    status: 'Active',
  };

  const mockCatalogueItem: ProcedureCatalogueItem = {
    id: 'cat-proc-1',
    name: 'Wound Debridement & Primary Suture',
    description: 'Surgical cleansing of traumatic wound.',
    category: 'Minor Surgery',
    active: true,
    estimatedDurationMinutes: 30,
    preparationInstructions: 'Local anesthesia check and sterile setup.',
    consentTemplateId: 'consent-minor-surgery-01',
    billingAmountPaise: 150000, // ₹1,500.00
  };

  const mockDoctorActor = {
    uid: 'doc-1',
    name: 'Dr. Rajesh Sharma',
    role: 'Doctor' as const,
    status: 'active' as const,
    branchId: 'branch-main',
  };

  const mockReceptionistActor = {
    uid: 'rec-1',
    name: 'Suman Roy',
    role: 'Receptionist' as const,
    status: 'active' as const,
    branchId: 'branch-main',
  };

  const mockAccountantActor = {
    uid: 'acc-1',
    name: 'Finance Manager',
    role: 'Accountant' as const,
    status: 'active' as const,
    branchId: 'branch-main',
  };

  it('validates procedure catalogue input correctly', () => {
    const validated = validateProcedureCatalogueItem({
      name: '  Excision of Sebaceous Cyst  ',
      category: ' Minor Surgery ',
      estimatedDurationMinutes: 45,
      preparationInstructions: 'Antiseptic prep and local anesthesia.',
      billingAmountPaise: 250000,
    });

    expect(validated.name).toBe('Excision of Sebaceous Cyst');
    expect(validated.category).toBe('Minor Surgery');
    expect(validated.estimatedDurationMinutes).toBe(45);
    expect(validated.billingAmountPaise).toBe(250000);

    // Invalid duration
    expect(() =>
      validateProcedureCatalogueItem({
        name: 'Test Procedure',
        category: 'General',
        estimatedDurationMinutes: -10,
        preparationInstructions: 'Prep',
        billingAmountPaise: 1000,
      })
    ).toThrowError(/Estimated duration must be a positive integer/i);

    // Negative paise
    expect(() =>
      validateProcedureCatalogueItem({
        name: 'Test Procedure',
        category: 'General',
        estimatedDurationMinutes: 20,
        preparationInstructions: 'Prep',
        billingAmountPaise: -50,
      })
    ).toThrowError(/Billing amount in paise cannot be negative/i);
  });

  it('enforces role permissions and scheduling conflict prevention', () => {
    expect(isProcedureDoctor(mockDoctorActor)).toBe(true);
    expect(canScheduleProcedure(mockReceptionistActor)).toBe(true);
    expect(canManageProcedureCatalogue(mockReceptionistActor)).toBe(false);
    expect(canViewProcedureClinicalDetails(mockAccountantActor)).toBe(false);
    expect(canApproveOrDocumentProcedure(mockDoctorActor)).toBe(true);
    expect(canApproveOrDocumentProcedure(mockReceptionistActor)).toBe(false);

    // Schedule procedure successfully
    const { procedure } = buildClinicalProcedureRecord({
      actor: mockDoctorActor,
      procedureNumber: 'PROC-2026-0001',
      patient: mockPatient,
      catalogueItem: mockCatalogueItem,
      scheduledDateTime: '2026-12-10T10:00',
      department: 'General Surgery',
      existingProcedures: [],
    });

    expect(procedure.procedureNumber).toBe('PROC-2026-0001');
    expect(procedure.status).toBe('Scheduled');
    expect(procedure.billingAmountPaise).toBe(150000);
    expect(procedure.checklist.length).toBe(4);

    // Conflict prevention on same patient, date & time
    expect(() =>
      buildClinicalProcedureRecord({
        actor: mockReceptionistActor,
        procedureNumber: 'PROC-2026-0002',
        patient: mockPatient,
        catalogueItem: mockCatalogueItem,
        scheduledDateTime: '2026-12-10T10:00',
        department: 'General Surgery',
        existingProcedures: [procedure],
      })
    ).toThrowError(/Scheduling Conflict/i);
  });

  it('handles idempotency duplicate hit cleanly', () => {
    const { procedure, wasIdempotentHit: hit1 } = buildClinicalProcedureRecord({
      actor: mockDoctorActor,
      procedureNumber: 'PROC-2026-0001',
      patient: mockPatient,
      catalogueItem: mockCatalogueItem,
      scheduledDateTime: '2026-12-10T11:00',
      department: 'General Surgery',
      idempotencyKey: 'idem-proc-101',
      existingProcedures: [],
    });

    expect(hit1).toBe(false);

    const { wasIdempotentHit: hit2 } = buildClinicalProcedureRecord({
      actor: mockDoctorActor,
      procedureNumber: 'PROC-2026-0002',
      patient: mockPatient,
      catalogueItem: mockCatalogueItem,
      scheduledDateTime: '2026-12-10T11:00',
      department: 'General Surgery',
      idempotencyKey: 'idem-proc-101',
      existingProcedures: [procedure],
    });

    expect(hit2).toBe(true);
  });

  it('filters procedures correctly for Patient Portal', () => {
    const { procedure } = buildClinicalProcedureRecord({
      actor: mockDoctorActor,
      procedureNumber: 'PROC-2026-0001',
      patient: mockPatient,
      catalogueItem: mockCatalogueItem,
      scheduledDateTime: '2026-12-10T10:00',
      department: 'General Surgery',
      existingProcedures: [],
    });

    const portalList = filterProceduresForPatient([procedure], 'pat-1');
    expect(portalList.length).toBe(1);

    // Draft procedures should never be exposed to the patient
    const draftProc = { ...procedure, id: 'proc-draft-1', status: 'Draft' as const };
    const portalListWithDraft = filterProceduresForPatient([draftProc], 'pat-1');
    expect(portalListWithDraft.length).toBe(0);

    const emptyList = filterProceduresForPatient([procedure], 'pat-999');
    expect(emptyList.length).toBe(0);
  });

  it('rejects scheduling for inactive catalogue procedures or archived patients', () => {
    const inactiveCatalogueItem = { ...mockCatalogueItem, active: false };
    expect(() =>
      buildClinicalProcedureRecord({
        actor: mockDoctorActor,
        procedureNumber: 'PROC-2026-0003',
        patient: mockPatient,
        catalogueItem: inactiveCatalogueItem,
        scheduledDateTime: '2026-12-10T14:00',
        department: 'General Surgery',
        existingProcedures: [],
      })
    ).toThrowError(/inactive in the catalogue/i);

    const archivedPatient = { ...mockPatient, status: 'Archived' as const };
    expect(() =>
      buildClinicalProcedureRecord({
        actor: mockDoctorActor,
        procedureNumber: 'PROC-2026-0004',
        patient: archivedPatient,
        catalogueItem: mockCatalogueItem,
        scheduledDateTime: '2026-12-10T14:00',
        department: 'General Surgery',
        existingProcedures: [],
      })
    ).toThrowError(/archived patient/i);
  });

  it('enforces branch isolation check for procedure access', () => {
    const doctorWithBranch = {
      ...mockDoctorActor,
      branchId: 'branch-main',
    };

    expect(canAccessProcedureBranch(doctorWithBranch, 'branch-main')).toBe(true);
    expect(canAccessProcedureBranch(doctorWithBranch, 'branch-north')).toBe(false);

    const adminActor = {
      ...mockDoctorActor,
      role: 'Admin' as const,
      branchId: 'branch-main',
    };
    expect(canAccessProcedureBranch(adminActor, 'branch-north')).toBe(true);
  });
});
