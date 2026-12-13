import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  CLINICAL_SAFETY_RESTRICTIONS,
  computePilotOverallReadiness,
  createInitialStage7PilotState,
} from '../../src/lib/pilotApproval';
import { sanitizePublicRequestedRole } from '../../src/lib/firestore';
import { DEFAULT_ROLE_PERMISSIONS, hasModulePermission } from '../../src/lib/permissions';

describe('Stage 7 Human Approval, Security & Supervised Pilot Readiness', () => {
  it('1. Initializes all 5 mandatory reviewer roles as NOT REVIEWED / PENDING and keeps pilot BLOCKED', () => {
    const state = createInitialStage7PilotState();
    const readiness = computePilotOverallReadiness(state);

    expect(state.approvals).toHaveLength(5);
    expect(state.approvals.map((a) => a.reviewerRole)).toEqual([
      'Doctor',
      'Pharmacist',
      'Receptionist',
      'Accountant',
      'Admin',
    ]);
    state.approvals.forEach((approval) => {
      expect(approval.status).toBe('NOT REVIEWED');
      expect(approval.explicitApproval).toBe('PENDING');
      expect(approval.reviewerName).toBe('');
      expect(approval.reviewDate).toBeNull();
    });

    expect(state.scenarios).toHaveLength(11);
    state.scenarios.forEach((s) => expect(s.status).toBe('NOT EXECUTED'));

    expect(readiness.doctorApproval).toBe('PENDING');
    expect(readiness.pharmacistApproval).toBe('PENDING');
    expect(readiness.receptionistApproval).toBe('PENDING');
    expect(readiness.accountantApproval).toBe('PENDING');
    expect(readiness.adminSecurityApproval).toBe('PENDING');
    expect(readiness.criticalUnresolvedIssues).toBeGreaterThan(0);
    expect(readiness.trainingCompletion).toBe('INCOMPLETE');
    expect(readiness.backupRecoveryStatus).toBe('NOT VERIFIED');
    expect(readiness.overallStatus).toBe('BLOCKED');
    expect(readiness.classification).toBe('NOT APPROVED — PILOT BLOCKED');
  });

  it('2. Keeps overall pilot approval BLOCKED if any role is unapproved, critical issue open, or stop-pilot active', () => {
    const state = createInitialStage7PilotState();

    // Approve all 5 roles & resolve issues & confirm flags
    state.approvals = state.approvals.map((a) => ({
      ...a,
      reviewerName: `Verified ${a.reviewerRole}`,
      reviewDate: '2026-12-12',
      status: 'PASS',
      explicitApproval: 'APPROVED',
    }));
    state.issues = state.issues.map((i) => ({ ...i, status: 'Resolved' }));
    state.controls.trainingCompletedConfirmed = true;
    state.controls.backupRestoreVerifiedConfirmed = true;
    state.controls.pilotActivated = true;

    // Fully satisfied -> READY
    expect(computePilotOverallReadiness(state).overallStatus).toBe('READY FOR SUPERVISED PILOT');

    // Re-open one blocking issue -> BLOCKED
    state.issues[0].status = 'Open';
    expect(computePilotOverallReadiness(state).overallStatus).toBe('BLOCKED');
    state.issues[0].status = 'Resolved';

    // Activate Stop-Pilot kill switch -> BLOCKED
    state.controls.stopPilotActive = true;
    expect(computePilotOverallReadiness(state).overallStatus).toBe('BLOCKED');
    state.controls.stopPilotActive = false;

    // Leave Accountant pending -> BLOCKED
    state.approvals = state.approvals.map((a) =>
      a.reviewerRole === 'Accountant' ? { ...a, explicitApproval: 'PENDING' } : a
    );
    expect(computePilotOverallReadiness(state).overallStatus).toBe('BLOCKED');
  });

  it('3. Blocks public staff self-registration from escalating to Admin or Accountant roles', () => {
    expect(sanitizePublicRequestedRole('Admin')).toBe('Receptionist');
    expect(sanitizePublicRequestedRole('Accountant')).toBe('Receptionist');
    expect(sanitizePublicRequestedRole('SuperAdmin' as never)).toBe('Receptionist');
    expect(sanitizePublicRequestedRole(undefined)).toBe('Receptionist');
    expect(sanitizePublicRequestedRole('Doctor')).toBe('Doctor');
    expect(sanitizePublicRequestedRole('Pharmacist')).toBe('Pharmacist');
    expect(sanitizePublicRequestedRole('Receptionist')).toBe('Receptionist');
  });

  it('4. Verifies hardened firestore.rules has no blanket authenticated catch-all and enforces role-bound pilot approvals', () => {
    const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
    const rulesText = fs.readFileSync(rulesPath, 'utf8');

    expect(rulesText).not.toMatch(/allow read, write: if isSignedIn\(\);/);
    expect(rulesText).not.toMatch(/match \/test\/connection[\s\S]*?allow read, write: if true;/);
    expect(rulesText).toMatch(/match \/auditLogs\/\{logId\}[\s\S]*?allow update, delete: if false;/);
    expect(rulesText).toMatch(
      /match \/pilotApprovals\/\{approvalId\}[\s\S]*?incoming\(\)\.reviewerRole == staffRole\(\)/
    );
    expect(rulesText).toMatch(/match \/\{document=\*\*\}[\s\S]*?allow read, write: if false;/);
  });

  it('5. Grants pilotApproval review access across all 5 required roles and preserves clinical safety gates', () => {
    (['Admin', 'Doctor', 'Pharmacist', 'Receptionist', 'Accountant'] as const).forEach((role) => {
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, role, 'pilotApproval', 'view')).toBe(true);
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, role, 'pilotApproval', 'approve')).toBe(true);
    });

    expect(CLINICAL_SAFETY_RESTRICTIONS.some((s) => s.includes('Doctor approval'))).toBe(true);
    expect(CLINICAL_SAFETY_RESTRICTIONS.some((s) => s.includes('fictional test data only'))).toBe(true);
  });

  it('6. Ensures SMARTCARE_STAFF_TRAINING_CHECKLIST.md contains no pre-filled approval dates', () => {
    const checklistPath = path.resolve(process.cwd(), 'SMARTCARE_STAFF_TRAINING_CHECKLIST.md');
    const content = fs.readFileSync(checklistPath, 'utf8');

    expect(content).not.toContain('2026-12-12');
    expect(content).toContain('PENDING HUMAN SIGN-OFF');
  });
});
