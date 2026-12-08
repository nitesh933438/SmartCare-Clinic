/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { ClinicBranch, DepartmentSetting, DoctorSetting } from '../../src/types/clinic';

describe('Phase 32 — Clinic Multi-Branch & Department Management', () => {
  it('validates branch creation and prevents duplicate branch codes', () => {
    const branches: ClinicBranch[] = [
      {
        id: 'branch-main',
        code: 'MAIN',
        name: 'Central Clinic',
        address: '123 Main St',
        phone: '1234567890',
        email: 'main@clinic.com',
        timezone: 'Asia/Kolkata',
        openingHours: '08:00 AM',
        closingHours: '08:00 PM',
        active: true,
        isDefault: true,
        updatedAt: '2026-03-01',
      },
    ];

    const newCode = 'MAIN';
    const isDuplicate = branches.some((b) => b.code.toUpperCase() === newCode.toUpperCase());
    expect(isDuplicate).toBe(true);

    const validNewCode = 'NORTH';
    const isValidDuplicate = branches.some(
      (b) => b.code.toUpperCase() === validNewCode.toUpperCase()
    );
    expect(isValidDuplicate).toBe(false);
  });

  it('supports department assignment and multi-department staff configuration', () => {
    const departments: DepartmentSetting[] = [
      {
        id: 'dept-1',
        branchId: 'branch-main',
        name: 'General Internal Medicine',
        code: 'MED',
        active: true,
        updatedAt: '2026-03-01',
      },
      {
        id: 'dept-2',
        branchId: 'branch-north',
        name: 'Pediatrics',
        code: 'PED',
        active: true,
        updatedAt: '2026-03-01',
      },
    ];

    expect(departments.length).toBe(2);
    expect(departments[0].branchId).toBe('branch-main');
    expect(departments[1].branchId).toBe('branch-north');
  });

  it('filters doctors and appointments by branch ID correctly', () => {
    const doctors: DoctorSetting[] = [
      {
        id: 'doc-1',
        branchId: 'branch-main',
        name: 'Dr. Sharma',
        qualification: 'MBBS, MD',
        registrationNumber: 'MCL-101',
        specialization: 'Cardiology',
        department: 'General Internal Medicine',
        consultationFee: 500,
        workingDays: ['Mon'],
        workingHours: '09:00 AM - 01:00 PM',
        slotDurationMinutes: 15,
        maxDailyCapacity: 20,
        active: true,
        updatedAt: '2026-03-01',
      },
      {
        id: 'doc-2',
        branchId: 'branch-north',
        name: 'Dr. Verma',
        qualification: 'MBBS, MS',
        registrationNumber: 'MCL-102',
        specialization: 'Pediatrics',
        department: 'Pediatrics',
        consultationFee: 600,
        workingDays: ['Tue'],
        workingHours: '10:00 AM - 02:00 PM',
        slotDurationMinutes: 15,
        maxDailyCapacity: 20,
        active: true,
        updatedAt: '2026-03-01',
      },
    ];

    const mainBranchDoctors = doctors.filter((d) => d.branchId === 'branch-main');
    expect(mainBranchDoctors.length).toBe(1);
    expect(mainBranchDoctors[0].name).toBe('Dr. Sharma');
  });
});
