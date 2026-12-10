/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import {
  createSecurityEventRecord,
  detectSuspiciousActivity,
  createSecurityIncident,
  transitionSecurityIncidentStatus,
  addSecurityIncidentInvestigationNote,
  projectSecurityIncidentForActor,
  createStaffAccessReviewCycle,
  recordStaffAccessReviewDecision,
  computeSecurityDashboardSummary,
  SecurityActorContext,
} from '../../src/lib/securityOperations';
import { SecurityEventRecord, SecurityIncidentRecord } from '../../src/types/clinic';

const adminActor: SecurityActorContext = {
  uid: 'admin-1',
  name: 'Chief Security Officer',
  role: 'Admin',
  status: 'active',
  branchId: 'branch-main',
};

const doctorActor: SecurityActorContext = {
  uid: 'doc-1',
  name: 'Dr. Alice',
  role: 'Doctor',
  status: 'active',
  branchId: 'branch-main',
};

describe('Phase 70 - Security Operations & Incident Management', () => {
  it('sanitizes credentials and secrets from event metadata', () => {
    const event = createSecurityEventRecord({
      eventType: 'auth_login_failed',
      severity: 'medium',
      actorUid: 'usr-123',
      actorName: 'Admin User',
      actorRole: 'Admin',
      branchId: 'branch-main',
      outcome: 'Failed',
      sourceModule: 'auth',
      safeDescription: 'Failed login attempt recorded securely.',
      metadata: {
        rawPassword: 'password123',
        secretValue: 'abc123xyz',
        token: 'Bearer secret_token_xyz',
        publicLabel: 'normal-value',
      },
    });

    expect(event.safeDescription).toContain('Failed login attempt');
    expect(event.metadata?.rawPassword).toBe('[REDACTED_CREDENTIAL]');
    expect(event.metadata?.secretValue).toBe('[REDACTED_CREDENTIAL]');
    expect(event.metadata?.token).toBe('[REDACTED_CREDENTIAL]');
    expect(event.metadata?.publicLabel).toBe('normal-value');
  });

  it('detects suspicious activities such as brute force login attempts', () => {
    const events: SecurityEventRecord[] = [
      createSecurityEventRecord({
        eventType: 'auth_login_failed',
        severity: 'high',
        actorUid: 'usr-bad',
        actorName: 'Attacker',
        actorRole: 'Receptionist',
        branchId: 'branch-main',
        outcome: 'Failed',
        sourceModule: 'auth',
        safeDescription: 'Failed login 1',
        targetName: 'attacker@bad.com',
      }),
      createSecurityEventRecord({
        eventType: 'auth_login_failed',
        severity: 'high',
        actorUid: 'usr-bad',
        actorName: 'Attacker',
        actorRole: 'Receptionist',
        branchId: 'branch-main',
        outcome: 'Failed',
        sourceModule: 'auth',
        safeDescription: 'Failed login 2',
        targetName: 'attacker@bad.com',
      }),
      createSecurityEventRecord({
        eventType: 'auth_login_failed',
        severity: 'high',
        actorUid: 'usr-bad',
        actorName: 'Attacker',
        actorRole: 'Receptionist',
        branchId: 'branch-main',
        outcome: 'Failed',
        sourceModule: 'auth',
        safeDescription: 'Failed login 3',
        targetName: 'attacker@bad.com',
      }),
    ];

    const detections = detectSuspiciousActivity(events, [
      {
        id: 'rule_failed_logins',
        name: 'Repeated Failed Login Attempts',
        ruleType: 'failed_logins',
        threshold: 3,
        windowMinutes: 15,
        severity: 'high',
        enabled: true,
        description: 'Test rule',
      },
    ]);
    expect(detections.length).toBeGreaterThan(0);
    const bruteForceDetection = detections.find((d) => d.ruleId === 'rule_failed_logins');
    expect(bruteForceDetection).toBeDefined();
    expect(bruteForceDetection?.severity).toBe('high');
  });

  it('creates and manages security incidents with state transitions and confidential notes', () => {
    let incident = createSecurityIncident(
      {
        title: 'Unauthorized EHR Export Attempt',
        category: 'Unauthorized Access Attempt',
        severity: 'high',
        description: 'Suspicious mass download query on electronic health records.',
        branchId: 'branch-main',
      },
      adminActor
    );

    expect(incident.status).toBe('Open');
    expect(incident.statusHistory.length).toBe(1);

    // Transition status to Investigating
    incident = transitionSecurityIncidentStatus(incident, 'Investigating', adminActor, 'Initiating deep log analysis.');
    expect(incident.status).toBe('Investigating');
    expect(incident.statusHistory.length).toBe(2);

    // Add confidential investigation note (clean text without IP/secret)
    incident = addSecurityIncidentInvestigationNote(
      incident,
      adminActor,
      'External subnet anomaly detected and account temporarily locked.'
    );
    expect(incident.investigationNotes.length).toBe(1);

    // Actor projection for non-admin actor should filter out confidential notes
    const projectedForDoctor = projectSecurityIncidentForActor(incident, doctorActor);
    expect(projectedForDoctor.investigationNotes.length).toBe(0);

    // Actor projection for Admin should preserve notes
    const projectedForAdmin = projectSecurityIncidentForActor(incident, adminActor);
    expect(projectedForAdmin.investigationNotes.length).toBe(1);
  });

  it('handles periodic staff access review cycles and reviewer decisions', () => {
    const mockStaffList: any[] = [
      { id: 'stf-1', uid: 'usr-1', name: 'Dr. Alice', email: 'alice@clinic.com', role: 'Doctor' as const, branchId: 'branch-main', status: 'active' },
      { id: 'stf-2', uid: 'usr-2', name: 'Bob Smith', email: 'bob@clinic.com', role: 'Receptionist' as const, branchId: 'branch-main', status: 'active' },
    ];

    let cycle = createStaffAccessReviewCycle(
      mockStaffList,
      'branch-main',
      'Q4-2026',
      adminActor,
      'Q4 2026 Staff Privilege Review'
    );

    expect(cycle.status).toBe('In Progress');
    expect(cycle.items.length).toBe(2);

    cycle = recordStaffAccessReviewDecision(cycle, 'stf-1', 'Confirmed', adminActor, 'Privileges verified correct.');
    cycle = recordStaffAccessReviewDecision(cycle, 'stf-2', 'Change Required', adminActor, 'Role needs restriction to front desk only.');

    expect(cycle.items[0].reviewDecision).toBe('Confirmed');
    expect(cycle.items[1].reviewDecision).toBe('Change Required');
  });

  it('calculates security dashboard metrics correctly', () => {
    const events: SecurityEventRecord[] = [
      createSecurityEventRecord({
        eventType: 'auth_login_success',
        severity: 'info',
        actorUid: 'usr-1',
        actorName: 'Dr. Alice',
        actorRole: 'Doctor',
        branchId: 'branch-main',
        outcome: 'Success',
        sourceModule: 'auth',
        safeDescription: 'Successful login',
      }),
      createSecurityEventRecord({
        eventType: 'auth_login_failed',
        severity: 'high',
        actorUid: 'usr-2',
        actorName: 'Attacker',
        actorRole: 'Receptionist',
        branchId: 'branch-main',
        outcome: 'Failed',
        sourceModule: 'auth',
        safeDescription: 'Failed login',
      }),
    ];

    const incidents: SecurityIncidentRecord[] = [
      createSecurityIncident(
        {
          title: 'Test Incident',
          category: 'Data Privacy / PII Concern',
          severity: 'critical',
          description: 'Test description without sensitive health info',
          branchId: 'branch-main',
        },
        adminActor
      ),
    ];

    const metrics = computeSecurityDashboardSummary('branch-main', events, [], incidents, []);
    expect(metrics.totalEventsCount).toBe(2);
    expect(metrics.openIncidentsCount).toBe(1);
    expect(metrics.eventsBySeverity.high).toBe(1);
    expect(metrics.incidentsByStatus.Open).toBe(1);
  });
});
