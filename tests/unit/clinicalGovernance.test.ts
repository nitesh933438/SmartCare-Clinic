import { describe, expect, it } from 'vitest';
import {
  generatePolicyCode,
  generateCommitteeCode,
  generateComplianceReviewCode,
  generateGovernanceActionCode,
  isPolicyReviewDueOrOverdue,
  isActionOverdue,
} from '../../src/lib/clinicalGovernance';
import {
  hasModulePermission,
  DEFAULT_ROLE_PERMISSIONS,
} from '../../src/lib/permissions';
import { createClinicalGovernanceNotification } from '../../src/lib/notifications';
const mockClinicalGovernancePolicies = [
  {
    policyCode: 'POL-2026-0001',
    title: 'Outpatient Medication Safety & Verification Policy',
    version: 1,
    versionHistory: [{ version: 1, updatedAt: '2026-01-15', notes: 'Initial baseline policy' }],
    effectiveDate: '2026-02-01',
    reviewDate: '2027-02-01',
  },
];

const mockGovernanceCommittees = [
  {
    committeeCode: 'COM-2026-0001',
    name: 'Clinical Quality & Patient Safety Committee',
    branchId: 'branch-main',
  },
];

const mockInternalComplianceReviews = [
  {
    reviewCode: 'ICR-2026-0001',
    title: 'Quarterly OPD Prescription Audit',
    status: 'Completed',
  },
];

const mockGovernanceActions = [
  {
    actionCode: 'GAC-2026-0001',
    priority: 'High',
    status: 'Pending',
  },
];

describe('Phase 83 — Clinical Governance, Medical Policy & Compliance Unit Tests', () => {
  describe('Reference Code Generation', () => {
    it('generates sequential policy codes with leading zeros', () => {
      expect(generatePolicyCode(0)).toBe('POL-2026-0001');
      expect(generatePolicyCode(9)).toBe('POL-2026-0010');
      expect(generatePolicyCode(99)).toBe('POL-2026-0100');
    });

    it('generates sequential committee codes', () => {
      expect(generateCommitteeCode(0)).toBe('COM-2026-0001');
      expect(generateCommitteeCode(4)).toBe('COM-2026-0005');
    });

    it('generates sequential internal compliance review codes', () => {
      expect(generateComplianceReviewCode(0)).toBe('ICR-2026-0001');
      expect(generateComplianceReviewCode(12)).toBe('ICR-2026-0013');
    });

    it('generates sequential governance action codes', () => {
      expect(generateGovernanceActionCode(0)).toBe('GAC-2026-0001');
      expect(generateGovernanceActionCode(105)).toBe('GAC-2026-0106');
    });
  });

  describe('Policy Review Due & Overdue Evaluation', () => {
    it('correctly marks past review dates as overdue', () => {
      expect(isPolicyReviewDueOrOverdue('2020-01-01')).toBe('overdue');
    });

    it('correctly marks future review dates far ahead as current', () => {
      expect(isPolicyReviewDueOrOverdue('2099-12-31')).toBe('current');
    });

    it('handles empty review date gracefully', () => {
      expect(isPolicyReviewDueOrOverdue('')).toBe('current');
    });
  });

  describe('Governance Action Overdue Calculation', () => {
    it('identifies overdue action when due date is in the past and status is not closed', () => {
      expect(isActionOverdue('2020-01-01', 'Pending')).toBe(true);
      expect(isActionOverdue('2020-01-01', 'In Progress')).toBe(true);
      expect(isActionOverdue('2020-01-01', 'Evidence Submitted')).toBe(true);
    });

    it('does not mark verified and closed actions as overdue even if past due date', () => {
      expect(isActionOverdue('2020-01-01', 'Verified & Closed')).toBe(false);
    });

    it('does not mark future due dates as overdue', () => {
      expect(isActionOverdue('2099-12-31', 'Pending')).toBe(false);
    });
  });

  describe('Clinical Governance Notifications', () => {
    it('creates structured, sanitized policy published notification', () => {
      const notif = createClinicalGovernanceNotification({
        type: 'policy_published',
        recordId: 'pol-01',
        referenceCode: 'POL-2026-0001',
        branchId: 'branch-main',
        department: 'Quality & Patient Safety',
        recipientRoles: ['Admin', 'Doctor'],
        details: 'Patient identification verified.',
      });

      expect(notif.category).toBe('clinical_governance');
      expect(notif.actionModule).toBe('clinicalGovernance');
      expect(notif.title).toContain('POL-2026-0001');
      expect(notif.message).toContain('branch-main');
    });

    it('creates urgent priority notification for overdue governance actions', () => {
      const notif = createClinicalGovernanceNotification({
        type: 'governance_action_overdue',
        recordId: 'gac-01',
        referenceCode: 'GAC-2026-0001',
        branchId: 'branch-main',
        details: 'Action exceeded due date',
      });

      expect(notif.priority).toBe('high');
      expect(notif.title).toContain('Overdue');
    });
  });

  describe('Role-Based Access Control & Permissions', () => {
    it('grants Admin full permissions for clinicalGovernance', () => {
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Admin', 'clinicalGovernance', 'view')).toBe(true);
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Admin', 'clinicalGovernance', 'create')).toBe(true);
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Admin', 'clinicalGovernance', 'approve')).toBe(true);
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Admin', 'clinicalGovernance', 'export')).toBe(true);
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Admin', 'clinicalGovernance', 'manage')).toBe(true);
    });

    it('grants Doctor appropriate authoring, review and approval permissions', () => {
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Doctor', 'clinicalGovernance', 'view')).toBe(true);
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Doctor', 'clinicalGovernance', 'create')).toBe(true);
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Doctor', 'clinicalGovernance', 'edit')).toBe(true);
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Doctor', 'clinicalGovernance', 'approve')).toBe(true);
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Doctor', 'clinicalGovernance', 'export')).toBe(true);
    });

    it('allows Pharmacist view, create and approve within pharmacy governance scope', () => {
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Pharmacist', 'clinicalGovernance', 'view')).toBe(true);
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Pharmacist', 'clinicalGovernance', 'create')).toBe(true);
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Pharmacist', 'clinicalGovernance', 'approve')).toBe(true);
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Pharmacist', 'clinicalGovernance', 'manage')).toBe(false);
    });

    it('allows Receptionist to view and acknowledge policies', () => {
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Receptionist', 'clinicalGovernance', 'view')).toBe(true);
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Receptionist', 'clinicalGovernance', 'create')).toBe(true);
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Receptionist', 'clinicalGovernance', 'approve')).toBe(false);
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Receptionist', 'clinicalGovernance', 'manage')).toBe(false);
    });

    it('allows Accountant view and export of governance records without authoring rights', () => {
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Accountant', 'clinicalGovernance', 'view')).toBe(true);
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Accountant', 'clinicalGovernance', 'export')).toBe(true);
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Accountant', 'clinicalGovernance', 'create')).toBe(false);
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Accountant', 'clinicalGovernance', 'approve')).toBe(false);
    });
  });

  describe('Mock Data Verification', () => {
    it('verifies mock medical policies have valid structure and version history', () => {
      expect(mockClinicalGovernancePolicies.length).toBeGreaterThan(0);
      for (const policy of mockClinicalGovernancePolicies) {
        expect(policy.policyCode).toMatch(/^POL-\d{4}-\d{4}$/);
        expect(policy.title).toBeTruthy();
        expect(policy.version).toBeGreaterThanOrEqual(1);
        expect(policy.versionHistory.length).toBeGreaterThanOrEqual(1);
        expect(policy.effectiveDate).toBeTruthy();
        expect(policy.reviewDate).toBeTruthy();
      }
    });

    it('verifies mock committees and actions have valid structure', () => {
      expect(mockGovernanceCommittees.length).toBeGreaterThan(0);
      expect(mockInternalComplianceReviews.length).toBeGreaterThan(0);
      expect(mockGovernanceActions.length).toBeGreaterThan(0);

      const action = mockGovernanceActions[0];
      expect(action.actionCode).toMatch(/^GAC-\d{4}-\d{4}$/);
      expect(action.priority).toBeDefined();
      expect(action.status).toBeDefined();
    });
  });
});
