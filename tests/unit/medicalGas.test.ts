import { describe, it, expect } from 'vitest';
import {
  registerMedicalGasCylinder,
  moveCylinderLocation,
  createMedicalGasInspection,
  reviewAndApproveInspection,
  createRefillRequest,
  approveOrProcessRefill,
  computeMedicalGasDashboardMetrics,
  exportMedicalGasCsv,
  INITIAL_MEDICAL_GAS_CYLINDERS,
  INITIAL_MEDICAL_GAS_REFILLS,
  INITIAL_MEDICAL_GAS_INSPECTIONS,
  MedicalGasActorContext,
} from '../../src/lib/medicalGas';

describe('Phase 97: Medical Gas, Oxygen Supply & Cylinder Safety Management', () => {
  const adminActor: MedicalGasActorContext = {
    uid: 'u_admin_1',
    name: 'Admin Director',
    role: 'Admin',
    branchId: 'branch-main',
  };

  const pharmacistActor: MedicalGasActorContext = {
    uid: 'u_pharm_1',
    name: 'Ramesh Pharmacist',
    role: 'Pharmacist',
    branchId: 'branch-main',
  };

  const outsiderActor: MedicalGasActorContext = {
    uid: 'u_out_1',
    name: 'Outside Staff',
    role: 'Pharmacist',
    branchId: 'branch-other',
  };

  it('registers a medical gas cylinder and prevents duplicate serial numbers', () => {
    const { cylinder, movement } = registerMedicalGasCylinder({
      actor: pharmacistActor,
      cylinderCode: 'CYL-O2-999',
      gasType: 'Oxygen (O2)',
      supplierId: 'sup_1',
      supplierName: 'Apex Gases',
      capacity: 'E-Size (Medium)',
      serialNumber: 'SN-TEST-123',
      ownership: 'Owned',
      branchId: 'branch-main',
      storageLocation: 'Emergency Bay 1',
      acquisitionDate: '2026-12-12',
      existingCylinders: INITIAL_MEDICAL_GAS_CYLINDERS,
    });

    expect(cylinder.cylinderCode).toBe('CYL-O2-999');
    expect(cylinder.status).toBe('Available');
    expect(movement.movementType).toBe('Receipt');

    // Duplicate check
    expect(() =>
      registerMedicalGasCylinder({
        actor: pharmacistActor,
        cylinderCode: 'CYL-O2-999',
        gasType: 'Oxygen (O2)',
        supplierId: 'sup_1',
        supplierName: 'Apex Gases',
        capacity: 'E-Size (Medium)',
        serialNumber: 'SN-TEST-123',
        ownership: 'Owned',
        branchId: 'branch-main',
        storageLocation: 'Emergency Bay 1',
        acquisitionDate: '2026-12-12',
        existingCylinders: [cylinder, ...INITIAL_MEDICAL_GAS_CYLINDERS],
      })
    ).toThrowError(/Duplicate Prevented/);
  });

  it('enforces branch isolation when managing cylinders', () => {
    const targetCylinder = INITIAL_MEDICAL_GAS_CYLINDERS[0];
    expect(() =>
      moveCylinderLocation({
        actor: outsiderActor,
        cylinder: targetCylinder,
        newLocation: 'Other Location',
        notes: 'Unauthorized move',
      })
    ).toThrowError(/Unauthorized/);
  });

  it('prevents invalid status transitions from Empty/Quarantined directly to Available without review', () => {
    const emptyCylinder = {
      ...INITIAL_MEDICAL_GAS_CYLINDERS[0],
      status: 'Empty',
    };

    expect(() =>
      moveCylinderLocation({
        actor: pharmacistActor,
        cylinder: emptyCylinder,
        newLocation: 'Main Storage',
        newStatus: 'Available',
        notes: 'Trying to make available without fill/inspection',
      })
    ).toThrowError(/Safety Restriction/);
  });

  it('records safety inspections and processes review approval / quarantine', () => {
    const targetCylinder = INITIAL_MEDICAL_GAS_CYLINDERS[0];
    const inspection = createMedicalGasInspection({
      actor: pharmacistActor,
      cylinder: targetCylinder,
      inspectionDate: '2026-12-12',
      outcome: 'Pass',
      checklist: [{ item: 'Valve Test', status: 'Pass', observations: 'Good' }],
      generalObservations: 'Passed all checks.',
      safetyEscalationRequired: false,
      existingInspections: INITIAL_MEDICAL_GAS_INSPECTIONS,
    });

    expect(inspection.status).toBe('Pending Review');

    const { inspection: approvedInsp, cylinder: updatedCyl } = reviewAndApproveInspection({
      actor: adminActor,
      inspection,
      cylinder: targetCylinder,
      approve: true,
      reviewNotes: 'Verified and approved.',
    });

    expect(approvedInsp.status).toBe('Approved');
  });

  it('creates refill requests and manages supplier chain workflow', () => {
    const refill = createRefillRequest({
      actor: pharmacistActor,
      branchId: 'branch-main',
      cylinderIds: ['cyl_103'],
      supplierId: 'sup_2',
      supplierName: 'Purity Respiratory',
      existingRefills: INITIAL_MEDICAL_GAS_REFILLS,
    });

    expect(refill.status).toBe('Pending Approval');

    const { refill: approvedRefill } = approveOrProcessRefill({
      actor: adminActor,
      refill,
      action: 'Approve',
      notes: 'Approved purchase order',
      cylinders: INITIAL_MEDICAL_GAS_CYLINDERS,
    });

    expect(approvedRefill.status).toBe('Approved');
  });

  it('computes dashboard metrics and zero-PII CSV export correctly', () => {
    const metrics = computeMedicalGasDashboardMetrics(INITIAL_MEDICAL_GAS_CYLINDERS, INITIAL_MEDICAL_GAS_REFILLS, INITIAL_MEDICAL_GAS_INSPECTIONS);
    expect(metrics.totalCylinders).toBe(INITIAL_MEDICAL_GAS_CYLINDERS.length);

    const csv = exportMedicalGasCsv(INITIAL_MEDICAL_GAS_CYLINDERS, INITIAL_MEDICAL_GAS_REFILLS);
    expect(csv).toContain('CylinderCode,GasType,Capacity');
    expect(csv).toContain('CYL-O2-001');
    // Ensure zero PII leak
    expect(csv).not.toContain('patient');
  });
});
