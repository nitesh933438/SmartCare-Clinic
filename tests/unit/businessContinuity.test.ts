/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import {
  ContinuityActorContext,
  assertNoPiiOrSecretsInContinuityText,
  validatePrivateBackupFileReference,
  assertActiveStaffContinuityViewAccess,
  assertAdminContinuityGovernance,
  assertRecoveryStaffOrAdminAccess,
  createOrUpdateBackupPolicy,
  assertNoDuplicateOrConcurrentBackupJob,
  initiateControlledBackupJob,
  executeManualBackupJobWithBundle,
  failControlledBackupJob,
  cancelControlledBackupJob,
  verifyBackupJobIntegrity,
  evaluateBackupRetentionState,
  placeBackupLegalOrClinicalHold,
  releaseBackupLegalOrClinicalHold,
  approveBackupArchivalOrRetirement,
  createOrUpdateDisasterRecoveryPlan,
  approveDisasterRecoveryPlan,
  initiateIsolatedRecoveryDrill,
  approveRecoveryDrill,
  executeAndVerifyIsolatedRecoveryDrill,
  reportContinuityIncident,
  transitionContinuityIncident,
  projectBackupJobForActor,
  computeBusinessContinuityDashboard,
} from '../../src/lib/businessContinuity';
import {
  BackupExecutionJobRecord,
  BackupPolicyConfig,
  ClinicBranch,
  RecoveryDrillRecord,
} from '../../src/types/clinic';

const adminActor: ContinuityActorContext = {
  uid: 'admin-001',
  name: 'Chief Admin Officer',
  role: 'Admin',
  status: 'active',
  branchId: 'branch-main',
};

const doctorActor: ContinuityActorContext = {
  uid: 'doc-002',
  name: 'Dr. Jane Smith',
  role: 'Doctor',
  status: 'active',
  branchId: 'branch-main',
  recoveryAuthorized: false,
};

const recoveryStaffActor: ContinuityActorContext = {
  uid: 'tech-003',
  name: 'IT Recovery Lead',
  role: 'Receptionist',
  status: 'active',
  branchId: 'branch-main',
  recoveryAuthorized: true,
};

const patientActor: ContinuityActorContext = {
  uid: 'pat-004',
  name: 'John Patient',
  role: 'Patient',
  status: 'active',
};

const inactiveStaffActor: ContinuityActorContext = {
  uid: 'staff-005',
  name: 'Former Staff',
  role: 'Receptionist',
  status: 'inactive',
  branchId: 'branch-main',
};

function makeMockBackupJob(overrides: Partial<BackupExecutionJobRecord> = {}): BackupExecutionJobRecord {
  return {
    id: 'bkp_mock_1',
    jobCode: 'BKP-JOB-2026-0001',
    idempotencyKey: 'idem-mock-default',
    branchScope: 'branch-main',
    status: 'Completed',
    startedAt: '2026-06-01T10:00:00.000Z',
    completedAt: '2026-06-01T10:01:00.000Z',
    format: 'JSON',
    categories: ['patients'],
    totalRecords: 10,
    byteSize: 1024,
    encryptionImplemented: false,
    encryptionNotice: 'Unencrypted JSON export with SHA-256 tamper-detection checksum only.',
    initiatedByUid: adminActor.uid,
    initiatedByName: adminActor.name,
    integrityStatus: 'Verified',
    verificationHistory: [],
    retentionDays: 90,
    expiresAt: '2026-08-30T10:00:00.000Z',
    lifecycleStatus: 'Active',
    lifecycleHistory: [],
    createdAt: '2026-06-01T10:00:00.000Z',
    updatedAt: '2026-06-01T10:01:00.000Z',
    ...overrides,
  };
}

describe('Phase 73 - Clinic Business Continuity, Disaster Recovery & Backup Automation Management', () => {
  describe('Safeguards: Anti-PII, Secrets & Private Storage References', () => {
    it('blocks clinical PII from continuity descriptions and notes', () => {
      expect(() => {
        assertNoPiiOrSecretsInContinuityText(
          'Backup failed while exporting patient with Aadhaar 2345 6789 0123',
          'Audit Note'
        );
      }).toThrow(/Privacy safeguard/i);

      expect(() => {
        assertNoPiiOrSecretsInContinuityText(
          'Incident affected patient phone +91 9876543210 during triage',
          'Incident Summary'
        );
      }).toThrow(/Privacy safeguard/i);
    });

    it('blocks credentials, tokens, and raw secrets from continuity fields', () => {
      expect(() => {
        assertNoPiiOrSecretsInContinuityText('Server auth failed with Bearer secret_token_xyz', 'Log');
      }).toThrow(/Security safeguard/i);

      expect(() => {
        assertNoPiiOrSecretsInContinuityText('Internal IP 192.168.1.100 was disconnected', 'Notes');
      }).toThrow(/Security safeguard/i);
    });

    it('permits sanitized operational text without PII', () => {
      const clean = assertNoPiiOrSecretsInContinuityText(
        'Scheduled manual full-branch backup completed successfully.',
        'Policy Notes'
      );
      expect(clean).toBe('Scheduled manual full-branch backup completed successfully.');
    });

    it('enforces private storage keys and rejects public URLs', () => {
      expect(() => {
        validatePrivateBackupFileReference('https://storage.googleapis.com/clinic-vault/export.json');
      }).toThrow(/Security safeguard/i);

      expect(() => {
        validatePrivateBackupFileReference('http://public-files.clinic.org/backup.csv');
      }).toThrow(/Security safeguard/i);

      const validRef = validatePrivateBackupFileReference('private-vault/branch-main/bundle-2026.json');
      expect(validRef).toBe('private-vault/branch-main/bundle-2026.json');
    });
  });

  describe('Role-Based Access Control', () => {
    it('prohibits patient portal accounts from accessing continuity systems', () => {
      expect(() => assertActiveStaffContinuityViewAccess(patientActor)).toThrow(/Patient Portal/i);
    });

    it('prohibits inactive or suspended staff accounts', () => {
      expect(() => assertActiveStaffContinuityViewAccess(inactiveStaffActor)).toThrow(/inactive or suspended/i);
    });

    it('restricts admin governance tasks to Clinic Admin role', () => {
      expect(() => assertAdminContinuityGovernance(doctorActor)).toThrow(/Clinic Admin role required/i);
      expect(() => assertAdminContinuityGovernance(adminActor)).not.toThrow();
    });

    it('allows recovery-authorized staff for designated branch tasks', () => {
      expect(() =>
        assertRecoveryStaffOrAdminAccess(recoveryStaffActor, 'branch-main', 'initiate drill')
      ).not.toThrow();

      expect(() =>
        assertRecoveryStaffOrAdminAccess(doctorActor, 'branch-main', 'initiate drill')
      ).toThrow(/recovery staff authorization required/i);
    });
  });

  describe('Backup Policy Management', () => {
    it('creates a new backup policy with manual reminder notice and versioning', () => {
      const policy = createOrUpdateBackupPolicy({
        policyName: 'Main Branch Weekly Core Backup',
        branchScope: 'branch-main',
        frequency: 'Weekly',
        eligibleCategories: ['patients', 'appointments', 'invoices'],
        retentionDays: 180,
        enabled: true,
        notes: 'Clinical operational backup reminder policy.',
        changeReason: 'Initial baseline policy setup.',
        actor: adminActor,
        nowIso: '2026-06-01T10:00:00.000Z',
      });

      expect(policy.policyName).toBe('Main Branch Weekly Core Backup');
      expect(policy.frequency).toBe('Weekly');
      expect(policy.schedulingMode).toBe('Manual / Application-Triggered Only');
      expect(policy.autoSchedulerAvailable).toBe(false);
      expect(policy.currentVersion).toBe(1);
      expect(policy.retentionDays).toBe(180);
      expect(policy.versionHistory).toHaveLength(1);
      expect(policy.nextPlannedBackupDueAt).toBe('2026-06-08T10:00:00.000Z');
    });

    it('updates an existing backup policy and increments version history', () => {
      const initial = createOrUpdateBackupPolicy({
        policyName: 'Global Archive Policy',
        branchScope: 'all',
        frequency: 'Monthly',
        eligibleCategories: ['patients', 'prescriptions'],
        retentionDays: 90,
        enabled: true,
        changeReason: 'Version 1 setup.',
        actor: adminActor,
        nowIso: '2026-06-01T10:00:00.000Z',
      });

      const updated = createOrUpdateBackupPolicy({
        existing: initial,
        policyName: 'Global Archive Policy Extended',
        branchScope: 'all',
        frequency: 'Daily',
        eligibleCategories: ['patients', 'prescriptions', 'medicines'],
        retentionDays: 365,
        enabled: true,
        changeReason: 'Expanded data categories for regulatory compliance.',
        actor: adminActor,
        nowIso: '2026-06-15T12:00:00.000Z',
      });

      expect(updated.currentVersion).toBe(2);
      expect(updated.policyName).toBe('Global Archive Policy Extended');
      expect(updated.frequency).toBe('Daily');
      expect(updated.retentionDays).toBe(365);
      expect(updated.versionHistory).toHaveLength(2);
      expect(updated.versionHistory[1].changeReason).toContain('Expanded data categories');
    });

    it('rejects invalid policy configurations', () => {
      expect(() => {
        createOrUpdateBackupPolicy({
          policyName: 'AB', // too short
          branchScope: 'all',
          frequency: 'Daily',
          eligibleCategories: ['patients'],
          retentionDays: 30,
          enabled: true,
          changeReason: 'Test',
          actor: adminActor,
        });
      }).toThrow(/at least 3 characters/i);

      expect(() => {
        createOrUpdateBackupPolicy({
          policyName: 'Valid Policy Name',
          branchScope: 'all',
          frequency: 'Daily',
          eligibleCategories: [], // empty categories
          retentionDays: 30,
          enabled: true,
          changeReason: 'Test',
          actor: adminActor,
        });
      }).toThrow(/at least one valid clinic data category/i);

      expect(() => {
        createOrUpdateBackupPolicy({
          policyName: 'Valid Policy Name',
          branchScope: 'all',
          frequency: 'Daily',
          eligibleCategories: ['patients'],
          retentionDays: 0, // invalid retention
          enabled: true,
          changeReason: 'Test',
          actor: adminActor,
        });
      }).toThrow(/between 1 and 3650 days/i);
    });
  });

  describe('Controlled Backup Execution, Idempotency & Safeguards', () => {
    it('prevents concurrent running backup jobs in the same scope', () => {
      const activeJob = initiateControlledBackupJob({
        existingJobs: [],
        branchScope: 'branch-main',
        categories: ['patients', 'appointments'],
        format: 'JSON',
        retentionDays: 90,
        actor: adminActor,
        idempotencyKey: 'idem-first-001',
      });

      expect(activeJob.status).toBe('Running');
      expect(activeJob.encryptionImplemented).toBe(false);
      expect(activeJob.encryptionNotice).toContain('NOT encrypted');

      // Attempt concurrent initiation in the same scope
      expect(() => {
        initiateControlledBackupJob({
          existingJobs: [activeJob],
          branchScope: 'branch-main',
          categories: ['patients'],
          format: 'JSON',
          actor: adminActor,
          idempotencyKey: 'idem-second-002',
        });
      }).toThrow(/Concurrent backup job already running/i);
    });

    it('prevents duplicate executions with the same idempotency key', () => {
      const completedJob = makeMockBackupJob({
        id: 'bkp_1',
        jobCode: 'BKP-JOB-2026-1001',
        idempotencyKey: 'idem-repeat-test',
        branchScope: 'branch-main',
        status: 'Completed',
      });

      expect(() => {
        assertNoDuplicateOrConcurrentBackupJob({
          existingJobs: [completedJob],
          branchScope: 'branch-main',
          idempotencyKey: 'idem-repeat-test',
        });
      }).toThrow(/Duplicate backup execution prevented/i);
    });

    it('executes manual backup bundle creation, computes SHA-256 and records initial verification', async () => {
      const job = initiateControlledBackupJob({
        existingJobs: [],
        branchScope: 'branch-main',
        categories: ['patients'],
        format: 'JSON',
        retentionDays: 60,
        actor: adminActor,
        idempotencyKey: 'idem-bundle-run',
        nowIso: '2026-06-01T12:00:00.000Z',
      });

      const mockDatasets = {
        patients: [
          { id: 'pat_1', name: 'Fictional Person One', patientId: 'PID-1001', branchId: 'branch-main' },
          { id: 'pat_2', name: 'Fictional Person Two', patientId: 'PID-1002', branchId: 'branch-main' },
        ],
      };

      const result = await executeManualBackupJobWithBundle({
        job,
        clinicId: 'clinic-core',
        timezone: 'Asia/Kolkata',
        datasets: mockDatasets,
        actor: adminActor,
        nowIso: '2026-06-01T12:01:00.000Z',
      });

      expect(result.completedJob.status).toBe('Completed');
      expect(result.completedJob.totalRecords).toBe(2);
      expect(result.completedJob.checksumSha256).toMatch(/^[0-9a-f]{64}$/i);
      expect(result.completedJob.encryptionImplemented).toBe(false);
      expect(result.completedJob.integrityStatus).toBe('Verified');
      expect(result.completedJob.verificationHistory).toHaveLength(1);
      expect(result.completedJob.verificationHistory[0].checksumMatched).toBe(true);
      expect(result.completedJob.verificationHistory[0].encryptionImplemented).toBe(false);
    });

    it('supports marking backup jobs failed or cancelled with audit rationale', () => {
      const runningJob = initiateControlledBackupJob({
        existingJobs: [],
        branchScope: 'branch-main',
        categories: ['invoices'],
        format: 'JSON',
        actor: adminActor,
      });

      const cancelled = cancelControlledBackupJob({
        job: runningJob,
        reason: 'Operator cancelled prior to data packaging.',
        actor: adminActor,
      });
      expect(cancelled.status).toBe('Cancelled');
      expect(cancelled.failureReason).toContain('Operator cancelled');

      const failedJob = initiateControlledBackupJob({
        existingJobs: [],
        branchScope: 'branch-main',
        categories: ['invoices'],
        format: 'JSON',
        actor: adminActor,
      });

      const failed = failControlledBackupJob({
        job: failedJob,
        failureReason: 'Storage read timeout during export.',
        actor: adminActor,
      });
      expect(failed.status).toBe('Failed');
      expect(failed.failureReason).toContain('Storage read timeout');
    });
  });

  describe('Integrity Auditing & Tamper Detection', () => {
    it('successfully verifies untampered backup bundle against stored SHA-256', async () => {
      const job = initiateControlledBackupJob({
        existingJobs: [],
        branchScope: 'branch-main',
        categories: ['patients'],
        format: 'JSON',
        actor: adminActor,
      });

      const { completedJob, jsonString } = await executeManualBackupJobWithBundle({
        job,
        clinicId: 'clinic-core',
        timezone: 'Asia/Kolkata',
        datasets: {
          patients: [{ id: 'pat_test', name: 'Test Person', patientId: 'PID-9999', branchId: 'branch-main' }],
        },
        actor: adminActor,
      });

      const audit = await verifyBackupJobIntegrity({
        job: completedJob,
        payloadJsonString: jsonString,
        actor: adminActor,
      });

      expect(audit.verificationEntry.integrityStatus).toBe('Verified');
      expect(audit.verificationEntry.checksumMatched).toBe(true);
      expect(audit.verificationEntry.encryptionImplemented).toBe(false);
      expect(audit.verificationEntry.integrityNote).toContain('NOT encryption');
      expect(audit.updatedJob.integrityStatus).toBe('Verified');
    });

    it('detects tampering and flags corrupted checksum mismatch', async () => {
      const job = initiateControlledBackupJob({
        existingJobs: [],
        branchScope: 'branch-main',
        categories: ['patients'],
        format: 'JSON',
        actor: adminActor,
      });

      const { completedJob, jsonString } = await executeManualBackupJobWithBundle({
        job,
        clinicId: 'clinic-core',
        timezone: 'Asia/Kolkata',
        datasets: {
          patients: [{ id: 'pat_test', name: 'Original Person', patientId: 'PID-9999', branchId: 'branch-main' }],
        },
        actor: adminActor,
      });

      // Tamper with the raw payload string
      const tamperedJson = jsonString.replace('Original Person', 'Tampered Malicious Name');

      const audit = await verifyBackupJobIntegrity({
        job: completedJob,
        payloadJsonString: tamperedJson,
        actor: adminActor,
      });

      expect(audit.verificationEntry.integrityStatus).toBe('Tampered / Corrupted');
      expect(audit.verificationEntry.checksumMatched).toBe(false);
      expect(audit.verificationEntry.findings.length).toBeGreaterThan(0);
      expect(audit.updatedJob.integrityStatus).toBe('Tampered / Corrupted');
    });
  });

  describe('Retention, Lifecycle & Legal/Clinical Holds', () => {
    it('evaluates retention status accurately as Active, Nearing Expiry, and Expired', () => {
      const baseJob = makeMockBackupJob({
        id: 'job-ret-1',
        jobCode: 'BKP-JOB-2026-9001',
        branchScope: 'branch-main',
        status: 'Completed',
        expiresAt: '2026-04-01T00:00:00.000Z',
      });

      // Active state (60 days left)
      const activeEval = evaluateBackupRetentionState(baseJob, '2026-01-31T00:00:00.000Z');
      expect(activeEval.lifecycleStatus).toBe('Active');
      expect(activeEval.requiresAdminReview).toBe(false);

      // Nearing Expiry (10 days left, <= 14)
      const nearingEval = evaluateBackupRetentionState(baseJob, '2026-03-22T00:00:00.000Z');
      expect(nearingEval.lifecycleStatus).toBe('Nearing Expiry');
      expect(nearingEval.requiresAdminReview).toBe(true);

      // Expired (0 or negative days left)
      const expiredEval = evaluateBackupRetentionState(baseJob, '2026-04-02T00:00:00.000Z');
      expect(expiredEval.lifecycleStatus).toBe('Expired - Pending Review');
      expect(expiredEval.requiresAdminReview).toBe(true);
    });

    it('places and releases legal/clinical hold protecting against automated retirement', () => {
      const baseJob = makeMockBackupJob({
        id: 'job-hold-1',
        jobCode: 'BKP-JOB-2026-9002',
        branchScope: 'branch-main',
        status: 'Completed',
        expiresAt: '2026-01-31T00:00:00.000Z',
      });

      const heldJob = placeBackupLegalOrClinicalHold({
        job: baseJob,
        holdReason: 'Regulatory inquiry into 2026 clinical records.',
        actor: adminActor,
        nowIso: '2026-01-15T00:00:00.000Z',
      });

      expect(heldJob.lifecycleStatus).toBe('Legal / Clinical Hold');
      expect(heldJob.holdReason).toContain('Regulatory inquiry');

      // Attempting to archive while under hold must be blocked
      expect(() => {
        approveBackupArchivalOrRetirement({
          job: heldJob,
          allJobs: [heldJob],
          approvalNotes: 'Attempting early archival',
          actor: adminActor,
        });
      }).toThrow(/Hold protection active/i);

      // Release hold
      const releasedJob = releaseBackupLegalOrClinicalHold({
        job: heldJob,
        releaseNotes: 'Regulatory audit concluded successfully.',
        actor: adminActor,
        nowIso: '2026-02-15T00:00:00.000Z',
      });

      expect(releasedJob.lifecycleStatus).toBe('Expired - Pending Review');
      expect(releasedJob.holdReason).toBeUndefined();
    });

    it('enforces last valid backup protection against retirement/deletion', () => {
      const onlyValidJob = makeMockBackupJob({
        id: 'job-sole-valid',
        jobCode: 'BKP-JOB-2026-9003',
        branchScope: 'branch-main',
        status: 'Completed',
        integrityStatus: 'Verified',
      });

      // Fails when no other valid completed backup exists in this scope
      expect(() => {
        approveBackupArchivalOrRetirement({
          job: onlyValidJob,
          allJobs: [onlyValidJob],
          approvalNotes: 'Retire sole valid backup',
          actor: adminActor,
        });
      }).toThrow(/Last valid backup protection/i);

      // Succeeds when another verified completed backup exists
      const secondValidJob = makeMockBackupJob({
        id: 'job-second-valid',
        jobCode: 'BKP-JOB-2026-9004',
        branchScope: 'branch-main',
        status: 'Completed',
        integrityStatus: 'Verified',
      });

      const approved = approveBackupArchivalOrRetirement({
        job: onlyValidJob,
        allJobs: [onlyValidJob, secondValidJob],
        approvalNotes: 'Superseded by newer valid weekly backup.',
        actor: adminActor,
      });

      expect(approved.lifecycleStatus).toBe('Archival Approved');
      expect(approved.archivalApprovedByName).toBe(adminActor.name);
    });
  });

  describe('Disaster Recovery Plans & Target Estimations', () => {
    it('creates a disaster recovery plan with planning target disclosure and step procedures', () => {
      const plan = createOrUpdateDisasterRecoveryPlan({
        planName: 'Main OPD Outage Disaster Recovery Plan',
        branchId: 'branch-main',
        criticalSystems: [
          {
            systemName: 'OPD Desk Reception & Queue Engine',
            criticality: 'Critical (Tier 1)',
            dependencies: ['Local Network', 'Firebase Cloud Auth'],
            recoveryPriorityOrder: 1,
          },
        ],
        rpoMinutes: 60,
        rtoMinutes: 120,
        responsibleRoles: ['Admin', 'Doctor'],
        escalationContacts: [
          {
            roleTitle: 'Clinic Operations Lead',
            contactName: 'Operations Manager',
            internalRef: 'EXT-101',
          },
        ],
        procedureSteps: [
          {
            stepNumber: 1,
            title: 'Verify offline local queue continuity',
            responsibleRole: 'Receptionist',
            estimatedMinutes: 15,
            instructions: 'Switch reception desk to local offline emergency paper queue.',
          },
        ],
        nextReviewDueAt: '2026-12-31',
        changeSummary: 'Initial OPD disaster recovery plan baseline.',
        actor: adminActor,
      });

      expect(plan.planName).toBe('Main OPD Outage Disaster Recovery Plan');
      expect(plan.version).toBe(1);
      expect(plan.status).toBe('Pending Approval');
      expect(plan.targetsArePlanningEstimatesNotice).toBe(true);
      expect(plan.rpoMinutes).toBe(60);
      expect(plan.rtoMinutes).toBe(120);

      const approvedPlan = approveDisasterRecoveryPlan({
        plan,
        approvalNote: 'Approved following clinical management committee review.',
        actor: adminActor,
      });

      expect(approvedPlan.status).toBe('Approved');
      expect(approvedPlan.approvedByName).toBe(adminActor.name);
    });
  });

  describe('Non-Destructive Isolated Recovery Drills', () => {
    it('stages, approves, and executes isolated synthetic recovery drill without modifying production', async () => {
      const validCompletedJob = makeMockBackupJob({
        id: 'job-drill-valid',
        jobCode: 'BKP-JOB-2026-7001',
        branchScope: 'branch-main',
        status: 'Completed',
        categories: ['patients', 'appointments'],
        integrityStatus: 'Verified',
      });

      const stagedDrill = await initiateIsolatedRecoveryDrill({
        branchId: 'branch-main',
        backupJob: validCompletedJob,
        actor: recoveryStaffActor,
      });

      expect(stagedDrill.status).toBe('Pre-Check Verified');
      expect(stagedDrill.isolatedDrillOnly).toBe(true);
      expect(stagedDrill.noProductionOverwriteNotice).toBe(true);
      expect(stagedDrill.integrityVerifiedBeforeDrill).toBe(true);

      // Approving drill requires Clinic Admin
      const approvedDrill = approveRecoveryDrill({
        drill: stagedDrill,
        reviewerNotes: 'Admin sign-off granted for isolated drill window.',
        actor: adminActor,
      });
      expect(approvedDrill.status).toBe('Approved for Drill');

      // Execute drill with recorded recovery time and data loss window
      const executedDrill = await executeAndVerifyIsolatedRecoveryDrill({
        drill: approvedDrill,
        measuredRecoveryTimeMinutes: 18,
        measuredDataLossWindowMinutes: 25,
        outcomeSummary: 'Synthetic sandbox schema & referential validation passed.',
        actor: adminActor,
      });

      expect(executedDrill.status).toBe('Completed - Passed');
      expect(executedDrill.actualRecoveryTimeMinutes).toBe(18);
      expect(executedDrill.actualDataLossWindowMinutes).toBe(25);
      expect(executedDrill.isolatedDrillOnly).toBe(true);
      expect(executedDrill.noProductionOverwriteNotice).toBe(true);
      expect(executedDrill.outcomeSummary).toContain('Synthetic sandbox');
    });

    it('rejects drill staging on an unverified or corrupted backup job', async () => {
      const corruptedJob = makeMockBackupJob({
        id: 'job-drill-corrupt',
        jobCode: 'BKP-JOB-2026-7002',
        branchScope: 'branch-main',
        status: 'Completed',
        integrityStatus: 'Tampered / Corrupted',
      });

      await expect(
        initiateIsolatedRecoveryDrill({
          branchId: 'branch-main',
          backupJob: corruptedJob,
          actor: recoveryStaffActor,
        })
      ).rejects.toThrow(/Integrity safeguard/i);
    });
  });

  describe('Continuity Incidents & Lifecycle Transitions', () => {
    it('logs an operational continuity incident and steps through lifecycle to resolution and closure', () => {
      const incident = reportContinuityIncident({
        title: 'Local Internet Service Interruption at Main Branch',
        incidentType: 'Network or Infrastructure Disruption',
        severity: 'medium',
        branchId: 'branch-main',
        safeImpactSummary: 'Reception desk switched to offline fallback mode; clinical queue remained active.',
        responseActions: ['Engaged backup mobile hotspot', 'Notified reception staff'],
        actor: doctorActor,
      });

      expect(incident.title).toBe('Local Internet Service Interruption at Main Branch');
      expect(incident.status).toBe('Reported');
      expect(incident.responseActions).toHaveLength(2);

      // Transition to Triaged
      const triaged = transitionContinuityIncident({
        incident,
        newStatus: 'Triaged',
        note: 'Assigned to IT on-duty engineer.',
        actor: recoveryStaffActor,
      });
      expect(triaged.status).toBe('Triaged');

      // Transition to Resolved
      const resolved = transitionContinuityIncident({
        incident: triaged,
        newStatus: 'Resolved',
        note: 'Primary ISP fiber line restored and retested.',
        resolutionReviewNotes: 'Redundant fallback verified working under load.',
        actor: recoveryStaffActor,
      });
      expect(resolved.status).toBe('Resolved');
      expect(resolved.resolvedAt).toBeDefined();

      // Only Admin can close; authorized recovery staff cannot close without Admin review
      expect(() => {
        transitionContinuityIncident({
          incident: resolved,
          newStatus: 'Closed',
          note: 'Closing incident without Admin review.',
          actor: recoveryStaffActor,
        });
      }).toThrow(/Clinic Admin review is required/i);

      const closed = transitionContinuityIncident({
        incident: resolved,
        newStatus: 'Closed',
        note: 'Post-incident review complete. Closed.',
        actor: adminActor,
      });
      expect(closed.status).toBe('Closed');
      expect(closed.reviewedByName).toBe(adminActor.name);
    });
  });

  describe('Data Projection & Dashboard Metrics', () => {
    it('redacts private file references and checksums for non-admin staff', () => {
      const job = makeMockBackupJob({
        id: 'job-proj-1',
        jobCode: 'BKP-JOB-2026-6001',
        idempotencyKey: 'super-secret-key-1234',
        fileReference: 'private-vault/branch-main/secure.json',
        checksumSha256: 'a1b2c3d4e5f67890a1b2c3d4e5f67890a1b2c3d4e5f67890a1b2c3d4e5f67890',
      });

      const projected = projectBackupJobForActor(job, doctorActor);
      expect(projected.fileReference).toBe('[RESTRICTED TO ADMIN]');
      expect(projected.idempotencyKey).toBe('[RESTRICTED]');
      expect(projected.checksumSha256).toBeUndefined();

      // Admin sees complete details
      const adminView = projectBackupJobForActor(job, adminActor);
      expect(adminView.fileReference).toBe('private-vault/branch-main/secure.json');
      expect(adminView.checksumSha256).toBeDefined();
    });

    it('computes business continuity dashboard KPIs accurately', () => {
      const branches: ClinicBranch[] = [
        {
          id: 'branch-main',
          name: 'Main Clinic',
          code: 'MAIN',
          address: '123 Main St',
          phone: '+91 9999999999',
          email: 'main@clinic.test',
          timezone: 'Asia/Kolkata',
          openingHours: '09:00',
          closingHours: '18:00',
          active: true,
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ];

      const policies: BackupPolicyConfig[] = [
        {
          id: 'pol-1',
          policyCode: 'BKP-POL-2026-101',
          policyName: 'Weekly OPD Policy',
          branchScope: 'branch-main',
          frequency: 'Weekly',
          schedulingMode: 'Manual / Application-Triggered Only',
          autoSchedulerAvailable: false,
          eligibleCategories: ['patients'],
          retentionDays: 90,
          enabled: true,
          responsibleAdminUid: adminActor.uid,
          responsibleAdminName: adminActor.name,
          currentVersion: 1,
          versionHistory: [],
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ];

      const jobs: BackupExecutionJobRecord[] = [
        makeMockBackupJob({
          id: 'job-1',
          jobCode: 'BKP-JOB-2026-1001',
          branchScope: 'branch-main',
          status: 'Completed',
          categories: ['patients'],
          totalRecords: 100,
          byteSize: 1048576,
          integrityStatus: 'Verified',
        }),
      ];

      const drills: RecoveryDrillRecord[] = [
        {
          id: 'drill-1',
          drillCode: 'DRILL-2026-101',
          branchId: 'branch-main',
          backupId: 'BKP-1001',
          fileReference: 'private-vault/bundle.json',
          isolatedDrillOnly: true,
          noProductionOverwriteNotice: true,
          integrityVerifiedBeforeDrill: true,
          validationChecksumMatched: true,
          affectedCategoriesPreview: [],
          preRecoveryChecklist: [],
          postRecoveryChecklist: [],
          executedByUid: adminActor.uid,
          executedByName: adminActor.name,
          startedAt: '2026-06-01T10:00:00.000Z',
          completedAt: '2026-06-01T10:20:00.000Z',
          actualRecoveryTimeMinutes: 20,
          actualDataLossWindowMinutes: 30,
          status: 'Completed - Passed',
          auditHistory: [],
          createdAt: '2026-06-01T10:00:00.000Z',
          updatedAt: '2026-06-01T10:20:00.000Z',
        },
      ];

      const dashboard = computeBusinessContinuityDashboard({
        branchScope: 'branch-main',
        branches,
        policies,
        jobs,
        drPlans: [],
        drills,
        incidents: [],
        nowIso: '2026-06-02T00:00:00.000Z',
      });

      expect(dashboard.activePoliciesCount).toBe(1);
      expect(dashboard.verifiedBackupsCount).toBe(1);
      expect(dashboard.latestSuccessfulBackup).toBeDefined();
      expect(dashboard.latestSuccessfulBackup?.byteSize).toBe(1048576);
      expect(dashboard.recentDrillsCount).toBe(1);
      expect(dashboard.passedDrillsCount).toBe(1);
      expect(dashboard.openIncidentsCount).toBe(0);
      expect(dashboard.branchReadinessRows).toHaveLength(1);
      expect(dashboard.branchReadinessRows[0].lastDrillRtoMinutes).toBe(20);
      expect(dashboard.branchReadinessRows[0].lastDrillRpoMinutes).toBe(30);
    });
  });
});
