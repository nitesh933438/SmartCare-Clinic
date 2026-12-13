import { describe, it, expect } from 'vitest';
import {
  registerElectricalSafetyAsset,
  createElectricalInspection,
  reviewAndApproveElectricalInspection,
  computeElectricalSafetyDashboardMetrics,
  exportElectricalSafetyCsv,
  INITIAL_ELECTRICAL_SAFETY_ASSETS,
  INITIAL_ELECTRICAL_INSPECTIONS,
  ElectricalSafetyActorContext,
} from '../../src/lib/medicalElectricalSafety';

describe('Phase 98: Medical Electrical Safety, Device Testing & Compliance', () => {
  const engineerActor: ElectricalSafetyActorContext = {
    uid: 'u_eng_1',
    name: 'Vikram Engineer',
    role: 'Engineer',
    branchId: 'branch-main',
    isElectricalInspector: true,
  };

  const outsiderActor: ElectricalSafetyActorContext = {
    uid: 'u_out_1',
    name: 'Outside Staff',
    role: 'Engineer',
    branchId: 'branch-other',
    isElectricalInspector: true,
  };

  it('registers an electrical safety asset and prevents duplicate serial numbers', () => {
    const newAsset = registerElectricalSafetyAsset({
      actor: engineerActor,
      assetCode: 'EQ-ELEC-999',
      equipmentName: 'Infusion Pump Advanced',
      category: 'Infusion',
      manufacturer: 'MedTech',
      model: 'IP-900',
      serialNumber: 'SN-ELEC-999',
      branchId: 'branch-main',
      department: 'ICU',
      safetyClassification: 'Class I (Protective Earthing)',
      nextInspectionDate: '2027-12-31',
      existingAssets: INITIAL_ELECTRICAL_SAFETY_ASSETS,
    });

    expect(newAsset.assetCode).toBe('EQ-ELEC-999');
    expect(newAsset.operationalStatus).toBe('Operational');

    // Duplicate check
    expect(() =>
      registerElectricalSafetyAsset({
        actor: engineerActor,
        assetCode: 'EQ-ELEC-999',
        equipmentName: 'Duplicate',
        category: 'Infusion',
        manufacturer: 'MedTech',
        model: 'IP-900',
        serialNumber: 'SN-ELEC-999',
        branchId: 'branch-main',
        department: 'ICU',
        safetyClassification: 'Class I (Protective Earthing)',
        nextInspectionDate: '2027-12-31',
        existingAssets: [newAsset, ...INITIAL_ELECTRICAL_SAFETY_ASSETS],
      })
    ).toThrowError(/Duplicate Prevented/);
  });

  it('enforces branch isolation when registering or inspecting assets', () => {
    const targetAsset = INITIAL_ELECTRICAL_SAFETY_ASSETS[0];
    expect(() =>
      createElectricalInspection({
        actor: outsiderActor,
        asset: targetAsset,
        testInstrumentId: 'inst_1',
        testInstrumentCode: 'CAL-01',
        testInstrumentCalibrationValid: true,
        inspectionDate: '2026-12-12',
        outcome: 'Pass',
        checklist: [],
        generalObservations: 'Test',
        existingInspections: INITIAL_ELECTRICAL_INSPECTIONS,
      })
    ).toThrowError(/Unauthorized/);
  });

  it('enforces calibration validity gate before allowing test verification', () => {
    const targetAsset = INITIAL_ELECTRICAL_SAFETY_ASSETS[0];
    expect(() =>
      createElectricalInspection({
        actor: engineerActor,
        asset: targetAsset,
        testInstrumentId: 'inst_1',
        testInstrumentCode: 'CAL-01',
        testInstrumentCalibrationValid: false, // Invalid calibration
        inspectionDate: '2026-12-12',
        outcome: 'Pass',
        checklist: [],
        generalObservations: 'Test',
        existingInspections: INITIAL_ELECTRICAL_INSPECTIONS,
      })
    ).toThrowError(/Calibration Gate Violation/);
  });

  it('flags asset operational status as Safety Review Required on inspection failure', () => {
    const targetAsset = INITIAL_ELECTRICAL_SAFETY_ASSETS[0];
    const inspection = createElectricalInspection({
      actor: engineerActor,
      asset: targetAsset,
      testInstrumentId: 'inst_1',
      testInstrumentCode: 'CAL-01',
      testInstrumentCalibrationValid: true,
      inspectionDate: '2026-12-12',
      outcome: 'Fail',
      checklist: [{ item: 'Earth Continuity', status: 'Fail', measurementValue: '1.2 ohms' }],
      earthContinuityOhms: 1.2,
      generalObservations: 'High earth resistance detected.',
      existingInspections: INITIAL_ELECTRICAL_INSPECTIONS,
    });

    expect(inspection.outcome).toBe('Fail');

    const { asset: updatedAsset } = reviewAndApproveElectricalInspection({
      actor: engineerActor,
      inspection,
      asset: targetAsset,
      approve: false,
      reviewNotes: 'Failed safety review.',
    });

    expect(updatedAsset.operationalStatus).toBe('Safety Review Required');
  });

  it('computes metrics and zero-PII CSV export correctly', () => {
    const metrics = computeElectricalSafetyDashboardMetrics(INITIAL_ELECTRICAL_SAFETY_ASSETS, INITIAL_ELECTRICAL_INSPECTIONS);
    expect(metrics.totalAssets).toBe(INITIAL_ELECTRICAL_SAFETY_ASSETS.length);

    const csv = exportElectricalSafetyCsv(INITIAL_ELECTRICAL_SAFETY_ASSETS, INITIAL_ELECTRICAL_INSPECTIONS);
    expect(csv).toContain('AssetCode,EquipmentName,Category');
    expect(csv).toContain('EQ-ELEC-001');
    expect(csv).not.toContain('patient');
  });
});
