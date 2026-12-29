import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const readWorkspaceFile = (relativePath: string): string =>
  fs.readFileSync(path.resolve(process.cwd(), relativePath), 'utf8');

function extractSeedCalls(source: string, collectionName: string): string[] {
  const pattern = new RegExp(
    `setDoc\\(\\s*doc\\(db,\\s*'${collectionName}',[^)]+\\),\\s*\\{[\\s\\S]*?\\}\\s*\\);`,
    'g'
  );
  return source.match(pattern) ?? [];
}

describe('Firestore Test Fixture Contracts (No-Java Regression Suite)', () => {
  it('seeds all 5 single-branch staff profiles plus multiBranchDoctor with clinicId, branchId, and branchIds matching canStaffAccessBranch()', () => {
    const helpers = readWorkspaceFile('tests/firestore/emulatorHelpers.ts');
    const staffCalls = extractSeedCalls(helpers, 'users');

    expect(staffCalls).toHaveLength(6);

    const expectedRoles = ['Admin', 'Doctor', 'Receptionist', 'Pharmacist', 'Accountant'];
    for (const role of expectedRoles) {
      const match = staffCalls.find((block) => block.includes(`role: '${role}'`));
      expect(match, `Missing seeded staff profile for role ${role}`).toBeDefined();
      expect(match).toContain(`clinicId: 'smartcare-main'`);
      expect(match).toContain(`branchId: 'branch-main'`);
      expect(match).toContain(`branchIds: ['branch-main']`);
      expect(match).toContain(`status: 'active'`);
    }

    const multiBranchMatch = staffCalls.find((block) =>
      block.includes('TEST_USERS.multiBranchDoctor.uid')
    );
    expect(multiBranchMatch).toBeDefined();
    expect(multiBranchMatch).toContain('branchIds: [...TEST_USERS.multiBranchDoctor.branchIds]');
    expect(multiBranchMatch).toContain(`status: 'active'`);
  });

  it('seeds linked patient records with branchId and portalUid matching patient accounts', () => {
    const helpers = readWorkspaceFile('tests/firestore/emulatorHelpers.ts');
    const patientCalls = extractSeedCalls(helpers, 'patients');

    expect(patientCalls).toHaveLength(2);
    for (const block of patientCalls) {
      expect(block).toContain(`branchId: 'branch-main'`);
      expect(block).toMatch(/portalUid:\s*TEST_USERS\.patient[12]\.uid/);
    }
  });

  it('keeps cross-branch denial fixtures distinct from the seeded branch-main tenant', () => {
    const secTests = readWorkspaceFile('tests/firestore/securityRules.test.ts');
    expect(secTests).toContain(`branchId: 'branch-south'`);
    expect(secTests).toContain(`branchId: 'branch-north'`);
  });

  it('includes required uid field in Phase 56 patientCorrectionRequests payload', () => {
    const secTests = readWorkspaceFile('tests/firestore/securityRules.test.ts');
    const blockMatch = secTests.match(/const validCorrection = \{[\s\S]*?\};/);

    expect(blockMatch).not.toBeNull();
    const validCorrectionBlock = blockMatch![0];
    expect(validCorrectionBlock).toContain('uid: TEST_USERS.patient1.uid');
    expect(validCorrectionBlock).toContain('requestedByUid: TEST_USERS.patient1.uid');
    expect(validCorrectionBlock).toContain(`branchId: 'branch-main'`);
    // Cross-patient denial assertion remains intact.
    expect(secTests).toContain(
      `await assertFails(getDoc(doc(patient2, 'patientCorrectionRequests', 'corr_pat-1_1')));`
    );
  });

  it('wraps Section L authenticated contexts with asModularFirestore and verified email claims', () => {
    const secTests = readWorkspaceFile('tests/firestore/securityRules.test.ts');
    const sectionLMatch = secTests.match(
      /it\('SECTION L: Clinical Referral & Specialist Coordination Security Rules'[\s\S]*?const specialistDoc =/
    );

    expect(sectionLMatch).not.toBeNull();
    const header = sectionLMatch![0];
    expect(header).not.toMatch(/\.firestore\(\)/);
    expect(header.match(/asModularFirestore\(/g) ?? []).toHaveLength(6);
    expect(header.match(/email_verified:\s*true/g) ?? []).toHaveLength(6);
  });

  it('confirms firestore.rules preserves branch scoping, uid ownership checks, and strict default-deny', () => {
    const rules = readWorkspaceFile('firestore.rules');

    expect(rules).toMatch(
      /function canStaffAccessBranch\(branchId\)[\s\S]*?staffProfile\(\)\.branchId == branchId[\s\S]*?branchId in staffProfile\(\)\.branchIds/
    );
    expect(rules).toMatch(
      /match \/patientLinkRequests\/\{requestId\}[\s\S]*?incoming\(\)\.uid == request\.auth\.uid/
    );
    expect(rules).toMatch(
      /match \/patientCorrectionRequests\/\{requestId\}[\s\S]*?resource\.data\.uid == request\.auth\.uid[\s\S]*?incoming\(\)\.uid == request\.auth\.uid/
    );
    expect(rules).toMatch(
      /match \/\{document=\*\*\}[\s\S]*?allow read, write: if false;/
    );
  });
});
