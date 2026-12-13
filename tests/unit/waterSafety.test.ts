import { describe, it, expect } from 'vitest';
import {
  registerWaterSource,
  createWaterQualityTest,
  verifyWaterQualityTest,
  computeWaterSafetyDashboardMetrics,
  exportWaterSafetyCsv,
  INITIAL_WATER_SOURCES,
  INITIAL_WATER_TESTS,
  INITIAL_WATER_INSPECTIONS,
  WaterSafetyActorContext,
} from '../../src/lib/waterSafety';

describe('Phase 99: Water Quality, Water Supply & Sanitation Safety', () => {
  const adminActor: WaterSafetyActorContext = {
    uid: 'u_admin_1',
    name: 'Admin Director',
    role: 'Admin',
    branchId: 'branch-main',
    isSanitationAuthorized: true,
  };

  const outsiderActor: WaterSafetyActorContext = {
    uid: 'u_out_1',
    name: 'Outside Staff',
    role: 'Engineer',
    branchId: 'branch-other',
    isSanitationAuthorized: true,
  };

  it('registers a water source and prevents duplicate source codes', () => {
    const newSource = registerWaterSource({
      actor: adminActor,
      sourceCode: 'WTR-SRC-999',
      sourceName: 'Secondary Storage Tank',
      category: 'Storage Tank',
      branchId: 'branch-main',
      location: 'Basement Wing C',
      department: 'Facilities',
      nextInspectionDate: '2027-06-30',
      existingSources: INITIAL_WATER_SOURCES,
    });

    expect(newSource.sourceCode).toBe('WTR-SRC-999');
    expect(newSource.operationalStatus).toBe('Operational');

    // Duplicate check
    expect(() =>
      registerWaterSource({
        actor: adminActor,
        sourceCode: 'WTR-SRC-999',
        sourceName: 'Duplicate Tank',
        category: 'Storage Tank',
        branchId: 'branch-main',
        location: 'Basement Wing C',
        department: 'Facilities',
        nextInspectionDate: '2027-06-30',
        existingSources: [newSource, ...INITIAL_WATER_SOURCES],
      })
    ).toThrowError(/Duplicate Prevented/);
  });

  it('enforces branch isolation when managing water sources or tests', () => {
    const targetSource = INITIAL_WATER_SOURCES[0];
    expect(() =>
      createWaterQualityTest({
        actor: outsiderActor,
        source: targetSource,
        collectionDate: '2026-12-12',
        sampleNumber: 'SMP-101',
        collectorName: 'Outsider',
        testingLaboratory: 'Lab',
        labReportRef: 'REF-1',
        parameters: [],
        existingTests: INITIAL_WATER_TESTS,
      })
    ).toThrowError(/Unauthorized/);
  });

  it('flags water source as Restricted / Boiling Advisory when quality test fails', () => {
    const targetSource = INITIAL_WATER_SOURCES[0];
    const testRecord = createWaterQualityTest({
      actor: adminActor,
      source: targetSource,
      collectionDate: '2026-12-12',
      sampleNumber: 'SMP-FAIL-1',
      collectorName: 'Tech',
      testingLaboratory: 'Apex Labs',
      labReportRef: 'LAB-FAIL-1',
      parameters: [{ parameter: 'Coliform Bacteria', unit: 'CFU/100ml', measuredValue: '15', standardLimit: '0', outcome: 'Fail' }],
      existingTests: INITIAL_WATER_TESTS,
    });

    expect(testRecord.status).toBe('Failed');

    const { source: updatedSource } = verifyWaterQualityTest({
      actor: adminActor,
      test: testRecord,
      source: targetSource,
      approve: false,
      verificationNotes: 'Failed bacteriological test.',
    });

    expect(updatedSource.operationalStatus).toBe('Restricted / Boiling Advisory');
  });

  it('computes dashboard metrics and zero-PII CSV export correctly', () => {
    const metrics = computeWaterSafetyDashboardMetrics(INITIAL_WATER_SOURCES, INITIAL_WATER_TESTS, INITIAL_WATER_INSPECTIONS);
    expect(metrics.totalSources).toBe(INITIAL_WATER_SOURCES.length);

    const csv = exportWaterSafetyCsv(INITIAL_WATER_SOURCES, INITIAL_WATER_TESTS);
    expect(csv).toContain('SourceCode,SourceName,Category');
    expect(csv).toContain('WTR-SRC-001');
    expect(csv).not.toContain('patient');
  });
});
