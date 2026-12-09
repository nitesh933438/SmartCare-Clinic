import { describe, expect, it } from 'vitest';
import {
  createClinicAsset,
  recordAssetCalibration,
  transitionAssetStatus,
  AssetActorContext,
} from '../../src/lib/assetManagement';
import { ClinicAssetRecord } from '../../src/types/clinic';

const ADMIN_MAIN: AssetActorContext = {
  uid: 'staff-admin-1',
  name: 'Dr. Admin',
  role: 'Admin',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  status: 'active',
};

const DOCTOR_MAIN: AssetActorContext = {
  uid: 'staff-doc-1',
  name: 'Dr. Rajesh Sharma',
  role: 'Doctor',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  status: 'active',
};

const RECEPTION_MAIN: AssetActorContext = {
  uid: 'staff-rec-1',
  name: 'Anita Desk',
  role: 'Receptionist',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  status: 'active',
};

describe('Phase 59 — Clinic Asset & Equipment Lifecycle Management', () => {
  it('creates clinic assets with integer paise cost calculation and duplicate prevention', () => {
    const asset = createClinicAsset({
      actor: ADMIN_MAIN,
      assetCode: 'AST-ECG-01',
      name: '12-Lead ECG Machine',
      category: 'Diagnostic Equipment',
      manufacturer: 'CardioTech',
      model: 'CT-100',
      branchId: 'branch-main',
      department: 'Cardiology',
      purchaseDate: '2026-01-15',
      purchaseCost: 150000.5, // 15005050 paise
      warrantyStartDate: '2026-01-15',
      warrantyEndDate: '2029-01-15',
      requiresCalibration: true,
      nowIso: '2026-12-15T08:00:00Z',
    });

    expect(asset.assetCode).toBe('AST-ECG-01');
    expect(asset.purchaseCostPaise).toBe(15000050);
    expect(asset.operationalStatus).toBe('Active');
    expect(asset.calibrationResult).toBe('Pending');

    // Duplicate asset code check throws error
    expect(() =>
      createClinicAsset({
        actor: ADMIN_MAIN,
        assetCode: 'AST-ECG-01',
        name: 'Duplicate ECG',
        category: 'Diagnostic Equipment',
        manufacturer: 'CardioTech',
        model: 'CT-100',
        branchId: 'branch-main',
        department: 'Cardiology',
        purchaseDate: '2026-02-01',
        purchaseCost: 1000,
        warrantyStartDate: '2026-02-01',
        warrantyEndDate: '2027-02-01',
        requiresCalibration: false,
        existingAssets: [asset],
      })
    ).toThrow(/already exists/i);
  });

  it('restricts asset creation and calibration verification to authorized supervisory staff', () => {
    const asset = createClinicAsset({
      actor: DOCTOR_MAIN,
      assetCode: 'AST-USG-02',
      name: 'Ultrasound Scanner',
      category: 'Imaging Device',
      manufacturer: 'SonoMed',
      model: 'SM-500',
      branchId: 'branch-main',
      department: 'Radiology',
      purchaseDate: '2026-03-01',
      purchaseCost: 500000,
      warrantyStartDate: '2026-03-01',
      warrantyEndDate: '2028-03-01',
      requiresCalibration: true,
    });

    // Receptionist cannot create assets
    expect(() =>
      createClinicAsset({
        actor: RECEPTION_MAIN,
        assetCode: 'AST-BAD-01',
        name: 'Unauthorized Asset',
        category: 'General Facility',
        manufacturer: 'Generic',
        model: 'X1',
        branchId: 'branch-main',
        department: 'General',
        purchaseDate: '2026-03-01',
        purchaseCost: 100,
        warrantyStartDate: '2026-03-01',
        warrantyEndDate: '2027-03-01',
        requiresCalibration: false,
      })
    ).toThrow(/only Admin or authorized supervisory staff/i);

    // Doctor can record calibration verification
    const calibrated = recordAssetCalibration({
      actor: DOCTOR_MAIN,
      asset,
      calibrationDate: '2026-12-15',
      nextDueDate: '2027-12-15',
      result: 'Passed',
      verifierName: 'Dr. Rajesh Sharma',
      nowIso: '2026-12-15T09:00:00Z',
    });

    expect(calibrated.calibrationResult).toBe('Passed');
    expect(calibrated.operationalStatus).toBe('Active');
  });

  it('enforces Admin-only approval for retirement or disposal with mandatory reason', () => {
    const asset: ClinicAssetRecord = {
      id: 'ast_xray_1',
      assetCode: 'AST-XRAY-01',
      name: 'Digital X-Ray System',
      category: 'Imaging Device',
      manufacturer: 'RayCorp',
      model: 'XR-90',
      branchId: 'branch-main',
      department: 'Radiology',
      purchaseDate: '2024-01-01',
      purchaseCostPaise: 80000000,
      warrantyStartDate: '2024-01-01',
      warrantyEndDate: '2026-01-01',
      operationalStatus: 'Active',
      requiresCalibration: true,
      createdAt: '2024-01-01T00:00:00Z',
      updatedAt: '2024-01-01T00:00:00Z',
    };

    // Doctor cannot retire asset
    expect(() =>
      transitionAssetStatus({
        actor: DOCTOR_MAIN,
        asset,
        newStatus: 'Retired',
        reason: 'Outdated model',
      })
    ).toThrow(/only Admin staff can approve retirement/i);

    // Admin retiring asset without reason throws error
    expect(() =>
      transitionAssetStatus({
        actor: ADMIN_MAIN,
        asset,
        newStatus: 'Retired',
        reason: 'Bad',
      })
    ).toThrow(/requires a detailed confirmation reason/i);

    // Admin retiring asset with valid reason succeeds
    const retired = transitionAssetStatus({
      actor: ADMIN_MAIN,
      asset,
      newStatus: 'Retired',
      reason: 'Replaced with new digital flat-panel detector system.',
      nowIso: '2026-12-15T10:00:00Z',
    });

    expect(retired.operationalStatus).toBe('Retired');
  });
});
