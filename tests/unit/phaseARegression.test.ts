import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

vi.mock('../../src/lib/firebase', () => ({
  db: null,
  auth: { currentUser: null },
  googleProvider: null,
  testConnection: async () => false,
}));

import {
  CLINIC_MODULES,
  DEFAULT_ROLE_PERMISSIONS,
  STAFF_ROLES,
} from '../../src/lib/permissions';
import {
  PRIMARY_ADMIN_EMAIL,
  isVerifiedPrimaryAdminUser,
} from '../../src/lib/firestore';

function extractSidebarModuleIds(): string[] {
  const sidebarPath = path.resolve(process.cwd(), 'src/components/layout/Sidebar.tsx');
  const source = fs.readFileSync(sidebarPath, 'utf8');
  const typeMatch = source.match(/export type NavModule =([\s\S]*?);/);
  if (!typeMatch) {
    throw new Error('Could not find export type NavModule in Sidebar.tsx');
  }
  const matches = [...typeMatch[1].matchAll(/'([a-zA-Z0-9_]+)'/g)];
  return matches.map((m) => m[1]);
}

function extractAppRouteCases(): Set<string> {
  const appPath = path.resolve(process.cwd(), 'src/App.tsx');
  const source = fs.readFileSync(appPath, 'utf8');
  const switchMatch = source.match(/switch\s*\(currentModule\)\s*\{([\s\S]*?)default:/);
  if (!switchMatch) {
    throw new Error('Could not locate switch (currentModule) in src/App.tsx');
  }
  const cases = new Set<string>();
  for (const m of switchMatch[1].matchAll(/case\s+'([a-zA-Z0-9_]+)':/g)) {
    cases.add(m[1]);
  }
  return cases;
}

describe('Phase A — Routing, Permissions, Verified Admin & Sandbox Gate Regression', () => {
  it('1. Every Sidebar NavModule is registered in CLINIC_MODULES, all 5 role matrices, and App.tsx routes', () => {
    const navModuleIds = extractSidebarModuleIds();
    const clinicModuleIds = new Set(CLINIC_MODULES.map((m) => m.id));
    const appRoutes = extractAppRouteCases();

    expect(navModuleIds.length).toBe(67);

    for (const moduleId of navModuleIds) {
      expect(clinicModuleIds.has(moduleId as never)).toBe(true);
      expect(appRoutes.has(moduleId)).toBe(true);
      for (const role of STAFF_ROLES) {
        expect(DEFAULT_ROLE_PERMISSIONS[role][moduleId as never]).toBeDefined();
      }
    }
  });

  it('2. Enforces least-privilege role permissions for newly integrated modules', () => {
    // patientPortal: Receptionist + Admin manage portal links; Doctor view-only; Pharmacist/Accountant blocked
    expect(DEFAULT_ROLE_PERMISSIONS.Admin.patientPortal.manage).toBe(true);
    expect(DEFAULT_ROLE_PERMISSIONS.Receptionist.patientPortal.approve).toBe(true);
    expect(DEFAULT_ROLE_PERMISSIONS.Doctor.patientPortal.view).toBe(true);
    expect(DEFAULT_ROLE_PERMISSIONS.Doctor.patientPortal.approve).toBe(false);
    expect(DEFAULT_ROLE_PERMISSIONS.Pharmacist.patientPortal.view).toBe(false);
    expect(DEFAULT_ROLE_PERMISSIONS.Accountant.patientPortal.view).toBe(false);

    // medicalGas: Clinical & pharmacy visibility; Receptionist blocked
    expect(DEFAULT_ROLE_PERMISSIONS.Admin.medicalGas.manage).toBe(true);
    expect(DEFAULT_ROLE_PERMISSIONS.Pharmacist.medicalGas.edit).toBe(true);
    expect(DEFAULT_ROLE_PERMISSIONS.Doctor.medicalGas.view).toBe(true);
    expect(DEFAULT_ROLE_PERMISSIONS.Receptionist.medicalGas.view).toBe(false);

    // medicalElectricalSafety & waterSafety: Receptionist/Accountant blocked
    expect(DEFAULT_ROLE_PERMISSIONS.Receptionist.medicalElectricalSafety.view).toBe(false);
    expect(DEFAULT_ROLE_PERMISSIONS.Accountant.medicalElectricalSafety.view).toBe(false);
    expect(DEFAULT_ROLE_PERMISSIONS.Doctor.waterSafety.approve).toBe(true);
    expect(DEFAULT_ROLE_PERMISSIONS.Receptionist.waterSafety.view).toBe(false);
    expect(DEFAULT_ROLE_PERMISSIONS.Accountant.waterSafety.view).toBe(false);
  });

  it('3. Requires emailVerified === true for Primary Admin recognition in both TS and Firestore Rules', () => {
    expect(isVerifiedPrimaryAdminUser(null)).toBe(false);
    expect(isVerifiedPrimaryAdminUser({ email: PRIMARY_ADMIN_EMAIL, emailVerified: false })).toBe(false);
    expect(isVerifiedPrimaryAdminUser({ email: 'other@smartcare.test', emailVerified: true })).toBe(false);
    expect(
      isVerifiedPrimaryAdminUser({
        email: `  ${PRIMARY_ADMIN_EMAIL.toUpperCase()}  `,
        emailVerified: true,
      })
    ).toBe(true);

    const rulesSource = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    expect(rulesSource).toMatch(
      /function isPrimaryAdminToken\(\)[\s\S]*?request\.auth\.token\.email == 'nitesh933438@gmail\.com'[\s\S]*?request\.auth\.token\.email_verified == true/
    );
    expect(rulesSource.trim().endsWith('}')).toBe(true);
    expect(rulesSource).toMatch(/match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
  });

  it('4. Gates Demo Sandbox UI & login paths behind VITE_DISABLE_DEMO_SANDBOX', () => {
    const authCtx = fs.readFileSync(path.resolve(process.cwd(), 'src/context/AuthContext.tsx'), 'utf8');
    const authScreen = fs.readFileSync(path.resolve(process.cwd(), 'src/components/auth/AuthScreen.tsx'), 'utf8');
    const pendingScreen = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/auth/AccessPendingScreen.tsx'),
      'utf8'
    );

    expect(authCtx).toContain('export function isDemoSandboxEnabled()');
    expect(authCtx).toContain("VITE_DISABLE_DEMO_SANDBOX !== 'true'");
    expect(authScreen).toContain('isDemoSandboxEnabled()');
    expect(pendingScreen).toContain('isDemoSandboxEnabled()');
  });

  it('5. Aligns App.tsx desktop workspace padding with Sidebar widths to eliminate layout overlap', () => {
    const appSource = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    const sidebarSource = fs.readFileSync(path.resolve(process.cwd(), 'src/components/layout/Sidebar.tsx'), 'utf8');

    expect(sidebarSource).toContain("collapsed ? 'w-20' : 'w-72'");
    expect(appSource).toContain("sidebarCollapsed ? 'lg:pl-20' : 'lg:pl-72'");
  });
});
