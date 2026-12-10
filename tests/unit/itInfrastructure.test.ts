import { describe, it, expect } from 'vitest';
import {
  maskLicenseKey,
  computeLicenseKeyFingerprintSha256,
  projectSoftwareLicenseForActor,
  assertNoClinicalPiiInItText,
  evaluateWarrantyStatus,
  evaluateLicenseExpiry,
  computeItInfrastructureDashboardSummary,
} from '../../src/lib/itInfrastructure';
import {
  SoftwareLicenseRecord,
  ClinicAssetRecord,
  ItSupportTicketRecord,
  ItDeviceAssignmentRecord,
  ItGovernancePolicyConfig,
  UserProfile,
} from '../../src/types/clinic';

describe('Phase 69 IT Infrastructure Domain Engine', () => {
  it('masks license keys correctly', () => {
    const key = 'WIN11-PRO-ABCD-1234-WXYZ';
    const masked = maskLicenseKey(key);
    expect(masked).toBe('*****-****-****-****-WXYZ');
    expect(maskLicenseKey('1234')).toBe('****-1234');
  });

  it('computes consistent SHA-256 fingerprint simulation', async () => {
    const fp1 = await computeLicenseKeyFingerprintSha256('MY-SECRET-KEY');
    const fp2 = await computeLicenseKeyFingerprintSha256('MY-SECRET-KEY');
    const fp3 = await computeLicenseKeyFingerprintSha256('DIFFERENT-KEY');
    expect(fp1).toHaveLength(64);
    expect(fp1).toBe(fp2);
    expect(fp1).not.toBe(fp3);
  });

  it('projects software license for actors based on privileges', () => {
    const license: SoftwareLicenseRecord = {
      id: 'lic-1',
      licenseCode: 'LIC-2026-0001',
      branchId: 'branch-1',
      softwareName: 'ClinicPro EHR Suite',
      vendorName: 'MedTech Corp',
      licenseType: 'Perpetual',
      permittedSeats: 10,
      usedSeats: 4,
      startDate: '2025-01-01',
      expiryDate: '2030-01-01',
      renewalCostPaise: 5000000,
      maskedLicenseKey: 'CLIN-1---9999',
      keyFingerprintSha256: 'abc123sha256',
      vaultStorageReference: 'vault://secrets/clin-1',
      renewalStatus: 'Active',
      verificationStatus: 'Verified',
      assignedAssetIds: [],
      assignedAssetCodes: [],
      assignedDepartments: [],
      renewalHistory: [],
      acknowledgementHistory: [],
      createdByUid: 'u-admin',
      createdByName: 'Admin',
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedByUid: 'u-admin',
      updatedByName: 'Admin',
      updatedAt: '2025-01-01T00:00:00.000Z',
    };

    const adminUser: UserProfile = {
      uid: 'u-admin',
      name: 'Admin User',
      email: 'admin@clinic.com',
      role: 'Admin',
      status: 'active',
      department: 'IT',
      clinicId: 'clinic-1',
      branchId: 'branch-1',
      itAuthorized: true,
      createdAt: '2025-01-01T00:00:00.000Z',
    };

    const itStaffUser: UserProfile = {
      uid: 'u-it',
      name: 'IT Support',
      email: 'it@clinic.com',
      role: 'Doctor',
      status: 'active',
      department: 'IT',
      clinicId: 'clinic-1',
      branchId: 'branch-1',
      itAuthorized: true,
      createdAt: '2025-01-01T00:00:00.000Z',
    };

    const normalUser: UserProfile = {
      uid: 'u-doc',
      name: 'Dr. Smith',
      email: 'doc@clinic.com',
      role: 'Doctor',
      status: 'active',
      department: 'Clinical',
      clinicId: 'clinic-1',
      branchId: 'branch-1',
      itAuthorized: false,
      createdAt: '2025-01-01T00:00:00.000Z',
    };

    const adminProj = projectSoftwareLicenseForActor(license, adminUser);
    expect(adminProj.maskedLicenseKey).toBe('CLIN-1---9999');
    expect(adminProj.vaultStorageReference).toBe('vault://secrets/clin-1');

    const itProj = projectSoftwareLicenseForActor(license, itStaffUser);
    expect(itProj.maskedLicenseKey).toBe('CLIN-1---9999');
    expect(itProj.vaultStorageReference).toBeUndefined();

    const normalProj = projectSoftwareLicenseForActor(license, normalUser);
    expect(normalProj.maskedLicenseKey).toBe('[RESTRICTED]');
    expect(normalProj.vaultStorageReference).toBeUndefined();
  });

  it('rejects clinical PII in IT text', () => {
    expect(() => assertNoClinicalPiiInItText('Patient John Doe has hypertension')).toThrow(/patient identifiers or clinical health details/i);
    expect(() => assertNoClinicalPiiInItText('Diagnosis: Type 2 Diabetes')).toThrow(/patient identifiers or clinical health details/i);
    expect(() => assertNoClinicalPiiInItText('Prescription: Paracetamol 500mg')).toThrow(/patient identifiers or clinical health details/i);
    expect(() => assertNoClinicalPiiInItText('Replacing Dell OptiPlex power supply')).not.toThrow();
  });

  it('evaluates warranty and license expiry status', () => {
    const assetWithFutureWarranty: ClinicAssetRecord = {
      id: 'ast-1',
      branchId: 'branch-1',
      assetCode: 'AST-001',
      name: 'Dell OptiPlex 7090',
      category: 'IT & Computing',
      manufacturer: 'Dell',
      model: '7090',
      serialNumber: 'SN99999',
      department: 'IT',
      purchaseDate: '2025-01-01',
      purchaseCostPaise: 6500000,
      warrantyStartDate: '2025-01-01',
      warrantyEndDate: '2030-12-31',
      operationalStatus: 'Active',
      requiresCalibration: false,
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-01T00:00:00.000Z',
    };
    expect(evaluateWarrantyStatus(assetWithFutureWarranty)).toBe('Valid');

    const licenseExpiringSoon: SoftwareLicenseRecord = {
      id: 'lic-exp',
      licenseCode: 'LIC-EXP-01',
      branchId: 'branch-1',
      softwareName: 'Antivirus Pro',
      vendorName: 'Security Inc',
      licenseType: 'Subscription',
      permittedSeats: 20,
      usedSeats: 15,
      startDate: '2025-01-01',
      expiryDate: new Date(Date.now() + 10 * 86400000).toISOString().split('T')[0],
      renewalCostPaise: 200000,
      maskedLicenseKey: 'ANTI-1---1234',
      keyFingerprintSha256: 'xyz',
      renewalStatus: 'Active',
      verificationStatus: 'Verified',
      assignedAssetIds: [],
      assignedAssetCodes: [],
      assignedDepartments: [],
      renewalHistory: [],
      acknowledgementHistory: [],
      createdByUid: 'u-admin',
      createdByName: 'Admin',
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedByUid: 'u-admin',
      updatedByName: 'Admin',
      updatedAt: '2025-01-01T00:00:00.000Z',
    };
    expect(evaluateLicenseExpiry(licenseExpiringSoon, 30)).toBe('Expiring Soon');
  });

  it('computes IT infrastructure dashboard summary correctly', () => {
    const assets: ClinicAssetRecord[] = [
      {
        id: 'ast-1',
        branchId: 'branch-1',
        assetCode: 'AST-001',
        name: 'Server 1',
        category: 'IT & Computing',
        manufacturer: 'HP',
        model: 'ProLiant',
        serialNumber: 'S1',
        department: 'IT',
        purchaseDate: '2025-01-01',
        purchaseCostPaise: 10000000,
        warrantyStartDate: '2025-01-01',
        warrantyEndDate: '2030-01-01',
        operationalStatus: 'Active',
        requiresCalibration: false,
        createdAt: '2025-01-01T00:00:00.000Z',
        updatedAt: '2025-01-01T00:00:00.000Z',
      },
    ];

    const licenses: SoftwareLicenseRecord[] = [
      {
        id: 'lic-1',
        licenseCode: 'LIC-01',
        branchId: 'branch-1',
        softwareName: 'OS',
        vendorName: 'MS',
        licenseType: 'Perpetual',
        permittedSeats: 5,
        usedSeats: 3,
        startDate: '2025-01-01',
        expiryDate: '2030-01-01',
        renewalCostPaise: 1000000,
        maskedLicenseKey: 'OS-1---1111',
        keyFingerprintSha256: 'abc',
        renewalStatus: 'Active',
        verificationStatus: 'Verified',
        assignedAssetIds: [],
        assignedAssetCodes: [],
        assignedDepartments: [],
        renewalHistory: [],
        acknowledgementHistory: [],
        createdByUid: 'u-admin',
        createdByName: 'Admin',
        createdAt: '2025-01-01T00:00:00.000Z',
        updatedByUid: 'u-admin',
        updatedByName: 'Admin',
        updatedAt: '2025-01-01T00:00:00.000Z',
      },
    ];

    const tickets: ItSupportTicketRecord[] = [
      {
        id: 'tic-1',
        ticketCode: 'ITS-2025-001',
        category: 'Hardware & Workstation',
        subject: 'Printer jam',
        description: 'Front desk printer jammed',
        priority: 'Medium',
        status: 'Open',
        branchId: 'branch-1',
        department: 'Reception',
        requesterUid: 'u-doc',
        requesterName: 'Dr. Smith',
        requesterRole: 'Doctor',
        slaDueAt: new Date(Date.now() + 86400000).toISOString(),
        statusHistory: [],
        internalWorkNotes: [],
        createdAt: '2025-01-01T00:00:00.000Z',
        updatedAt: '2025-01-01T00:00:00.000Z',
      },
    ];

    const assignments: ItDeviceAssignmentRecord[] = [];
    const policies: ItGovernancePolicyConfig[] = [
      {
        id: 'pol-1',
        branchId: 'branch-1',
        reminderIntervalsDays: [60, 30, 14, 7],
        defaultTicketSlaHours: 24,
        updatedByUid: 'u-admin',
        updatedByName: 'Admin',
        updatedAt: '2025-01-01T00:00:00.000Z',
      },
    ];

    const summary = computeItInfrastructureDashboardSummary('branch-1', assets, licenses, tickets, assignments, policies);
    expect(summary.totalItAssets).toBe(1);
    expect(summary.openTicketsCount).toBe(1);
    expect(summary.assignedDevicesCount).toBe(0);
  });
});
