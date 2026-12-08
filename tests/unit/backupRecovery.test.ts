import { describe, expect, it } from 'vitest';
import {
  ALL_BACKUP_CATEGORIES,
  ALL_BACKUP_CATEGORY_IDS,
  assertBackupExportAuthorized,
  BACKUP_SCHEMA_VERSION,
  buildSanitizedBackupBundle,
  computeSha256Hex,
  convertDatasetsToCsv,
  RestoreExistingIndex,
  runRecoveryVerificationSuite,
  sanitizeBackupValue,
  validateRestoreBackupJson,
} from '../../src/lib/backupManager';
import { BackupCategory } from '../../src/types/clinic';

describe('Phase 31 — Clinic Data Export, Backup Integrity & Recovery Verification', () => {
  it('restricts backup export, validation, and recovery strictly to Clinic Admins', () => {
    expect(() => assertBackupExportAuthorized('Admin')).not.toThrow();
    expect(() => assertBackupExportAuthorized('Doctor')).toThrow(/Admin/i);
    expect(() => assertBackupExportAuthorized('Receptionist')).toThrow(/Admin/i);
    expect(() => assertBackupExportAuthorized('Pharmacist')).toThrow(/Admin/i);
    expect(() => assertBackupExportAuthorized('Accountant')).toThrow(/Admin/i);
    expect(() => assertBackupExportAuthorized('Patient')).toThrow(/Admin/i);
    expect(() => assertBackupExportAuthorized(undefined)).toThrow(/Admin/i);
  });

  it('covers all 37 clinic domains and strips sensitive credentials recursively', async () => {
    expect(ALL_BACKUP_CATEGORIES.length).toBe(37);

    const datasets: Partial<Record<BackupCategory, unknown[]>> = {};
    ALL_BACKUP_CATEGORY_IDS.forEach((cat) => {
      datasets[cat] = [];
    });

    datasets.patients = [
      {
        id: 'pat-100',
        patientId: 'SC-2026-9901',
        name: 'Rohan Desai',
        password: 'plain-password-leak',
        nestedAuth: {
          accessToken: 'jwt-secret-value',
          r2Secret: 'r2-key-value',
          safeField: 'retained-value',
        },
      },
    ];
    datasets.patientDocuments = [
      {
        id: 'doc-100',
        patientId: 'pat-100',
        category: 'Laboratory Report',
        storageObjectKey: 'clinics/smartcare/patients/pat-100/documents/doc-100_lab.pdf',
        sha256Checksum: 'f'.repeat(64),
        status: 'Active',
      },
    ];

    const built = await buildSanitizedBackupBundle({
      backupId: 'BKP-20260322-7777',
      clinicId: 'smartcare-clinic-eabc0',
      timezone: 'Asia/Kolkata',
      actorName: 'Dr. Admin',
      actorUid: 'admin-uid',
      actorRole: 'Admin',
      categories: ALL_BACKUP_CATEGORY_IDS,
      datasets,
      pagination: {
        mode: 'firestore_cursor_paginated',
        pageSize: 200,
        maxPagesPerCollection: 20,
        truncatedCollections: ['stockMovements'],
      },
    });

    expect(built.manifest.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(built.manifest.encryptionImplemented).toBe(false);
    expect(built.manifest.encryptionNote).toContain('NOT ENCRYPTED');
    expect(built.manifest.backupStatus).toBe('Completed With Warnings');
    expect(built.manifest.collectionsIncluded).toContain('patients/{patientId}/visits');
    expect(built.manifest.collectionsIncluded).toContain('patientDocuments');
    expect(built.manifest.warnings.some((w) => w.includes('stockMovements'))).toBe(true);
    expect(built.manifest.warnings.some((w) => w.includes('R2 binary files'))).toBe(true);

    expect(built.jsonString).not.toContain('plain-password-leak');
    expect(built.jsonString).not.toContain('jwt-secret-value');
    expect(built.jsonString).not.toContain('r2-key-value');
    expect(built.jsonString).toContain('retained-value');
  });

  it('rejects tampered backup payloads, altered manifest counts, and embedded binary payloads', async () => {
    const built = await buildSanitizedBackupBundle({
      backupId: 'BKP-TAMPER-1',
      clinicId: 'smartcare-clinic-eabc0',
      timezone: 'Asia/Kolkata',
      actorName: 'Admin',
      actorUid: 'admin-1',
      actorRole: 'Admin',
      categories: ['patients', 'patientDocuments'],
      datasets: {
        patients: [{ id: 'p-1', patientId: 'SC-1', name: 'Meera Nair' }],
        patientDocuments: [
          {
            id: 'd-1',
            patientId: 'p-1',
            storageObjectKey: 'clinics/smartcare/patients/p-1/documents/d-1.pdf',
            sha256Checksum: 'a'.repeat(64),
          },
        ],
      },
    });

    // Tamper patient name without updating SHA-256
    const tampered = built.jsonString.replace('Meera Nair', 'Altered Name');
    const tamperReport = await validateRestoreBackupJson(tampered, {});
    expect(tamperReport.valid).toBe(false);
    expect(tamperReport.checksumMatched).toBe(false);
    expect(tamperReport.errors.some((e) => e.includes('checksum mismatch'))).toBe(true);

    // Embedded raw base64/binary payload inside patientDocuments even with matching hash
    const embeddedBuilt = await buildSanitizedBackupBundle({
      clinicId: 'smartcare-clinic-eabc0',
      timezone: 'Asia/Kolkata',
      actorName: 'Admin',
      actorUid: 'admin-1',
      actorRole: 'Admin',
      categories: ['patients', 'patientDocuments'],
      datasets: {
        patients: [{ id: 'p-1', patientId: 'SC-1', name: 'Meera Nair' }],
        patientDocuments: [
          {
            id: 'd-bin',
            patientId: 'p-1',
            storageObjectKey: 'clinics/smartcare/patients/p-1/documents/d-bin.pdf',
            sha256Checksum: 'b'.repeat(64),
            base64Data: 'JVBERi0xLjQK',
          },
        ],
      },
    });
    const binReport = await validateRestoreBackupJson(embeddedBuilt.jsonString, {});
    expect(binReport.valid).toBe(false);
    expect(binReport.errors.some((e) => e.includes('raw binary payload'))).toBe(true);
  });

  it('catches cross-domain referential errors and duplicate patientId conflicts', async () => {
    const built = await buildSanitizedBackupBundle({
      clinicId: 'smartcare-clinic-eabc0',
      timezone: 'Asia/Kolkata',
      actorName: 'Admin',
      actorUid: 'admin-1',
      actorRole: 'Admin',
      categories: ['patients', 'invoices', 'payments', 'medicineBatches'],
      datasets: {
        patients: [{ id: 'pat-new', patientId: 'SC-2026-1041', name: 'Duplicate Code Person' }],
        invoices: [
          {
            id: 'inv-orphan',
            invoiceNumber: 'INV-99',
            patientId: 'missing-pat',
            grandTotal: 450,
          },
        ],
        payments: [
          {
            id: 'pay-orphan',
            invoiceId: 'missing-inv',
            amount: 450,
          },
        ],
        medicineBatches: [
          {
            id: 'bat-orphan',
            medicineId: 'missing-med',
            batchNumber: 'B-99',
          },
        ],
      },
    });

    const index: RestoreExistingIndex = {
      existingIdsByCategory: {
        patients: new Set(['pat-existing']),
        medicines: new Set(['med-1']),
        invoices: new Set(['inv-1']),
      },
      existingPatients: [{ id: 'pat-existing', patientId: 'SC-2026-1041' }],
    };

    const report = await validateRestoreBackupJson(built.jsonString, index);
    expect(report.valid).toBe(false);
    expect(report.errors.some((e) => e.includes('Duplicate patientId'))).toBe(true);
    expect(report.errors.some((e) => e.includes("in 'invoices' record 'inv-orphan'"))).toBe(true);
    expect(report.errors.some((e) => e.includes("in 'payments' record 'pay-orphan'"))).toBe(true);
    expect(report.errors.some((e) => e.includes("'medicineBatches' record 'bat-orphan'"))).toBe(
      true
    );
  });

  it('computes accurate create/update/skip counts preserving immutable & clinical records while merging newer settings', async () => {
    const built = await buildSanitizedBackupBundle({
      clinicId: 'smartcare-clinic-eabc0',
      timezone: 'Asia/Kolkata',
      actorName: 'Admin',
      actorUid: 'admin-1',
      actorRole: 'Admin',
      categories: ['patients', 'consultations', 'auditLogs', 'settings', 'patientConsents'],
      datasets: {
        patients: [
          { id: 'pat-1', patientId: 'SC-101', name: 'Existing Patient (Modified Attempt)' },
          { id: 'pat-2', patientId: 'SC-102', name: 'Recovered Missing Patient' },
        ],
        consultations: [
          { id: 'con-1', patientId: 'pat-1', doctorName: 'Dr. Sharma', date: '2026-03-01' },
          { id: 'con-2', patientId: 'pat-2', doctorName: 'Dr. Sharma', date: '2026-03-02' },
        ],
        auditLogs: [
          { id: 'aud-1', action: 'LOGIN', timestamp: '2026-03-01T00:00:00Z' },
        ],
        settings: [
          {
            id: 'clinicSettings-general',
            name: 'Updated Clinic Name',
            updatedAt: '2026-03-20T12:00:00Z',
          },
          {
            id: 'clinicSettings-preferences',
            defaultLanguage: 'hi',
            updatedAt: '2026-03-01T00:00:00Z', // Older than DB -> must skip
          },
        ],
        patientConsents: [
          {
            id: 'cons-1',
            patientUid: 'p-uid-1',
            patientDocId: 'pat-1',
            purpose: 'appointment_reminder',
            status: 'Granted',
          },
        ],
      },
    });

    const index: RestoreExistingIndex = {
      existingIdsByCategory: {
        patients: new Set(['pat-1']),
        consultations: new Set(['con-1']),
        auditLogs: new Set(['aud-1']),
        settings: new Set(['clinicSettings-general', 'clinicSettings-preferences']),
      },
      existingTimestampsByCategory: {
        settings: {
          'clinicSettings-general': '2026-03-10T00:00:00Z',
          'clinicSettings-preferences': '2026-03-15T00:00:00Z',
        },
      },
      existingPatients: [{ id: 'pat-1', patientId: 'SC-101' }],
    };

    const report = await validateRestoreBackupJson(built.jsonString, index);
    expect(report.valid).toBe(true);
    expect(report.checksumMatched).toBe(true);
    // Creates: pat-2, con-2 = 2
    expect(report.createCount).toBe(2);
    // Updates: clinicSettings-general = 1 (clinicSettings-preferences skipped because older)
    expect(report.updateCount).toBe(1);
    // Skips: pat-1, con-1, aud-1, clinicSettings-preferences, cons-1 = 5
    expect(report.skipCount).toBe(5);
    expect(report.plan?.creationsByCategory.patients?.map((p) => p.id)).toEqual(['pat-2']);
    expect(report.plan?.safeUpdatesByCategory.settings?.map((s) => s.id)).toEqual([
      'clinicSettings-general',
    ]);
  });

  it('supports legacy smartcare-backup-v1 bundles cleanly', async () => {
    const v1Body = {
      schemaVersion: 'smartcare-backup-v1',
      clinicId: 'smartcare-clinic-eabc0',
      categories: ['patients'] as BackupCategory[],
      records: {
        patients: [{ id: 'pat-v1', patientId: 'SC-V1-001', name: 'Legacy Patient' }],
      },
    };
    const checksumSha256 = await computeSha256Hex(JSON.stringify(v1Body));
    const v1Payload = JSON.stringify({ ...v1Body, checksumSha256 });

    const report = await validateRestoreBackupJson(v1Payload, {});
    expect(report.valid).toBe(true);
    expect(report.schemaVersion).toBe('smartcare-backup-v1');
    expect(report.createCount).toBe(1);
  });

  it('generates valid sanitized CSV with metadata header and executes safe synthetic recovery verification suite', async () => {
    const csv = convertDatasetsToCsv(
      ['patients'],
      {
        patients: [
          {
            id: 'pat-csv',
            patientId: 'SC-CSV',
            name: 'Ananya, "A."',
            apiKey: 'secret-removed',
          },
        ],
      },
      {
        backupId: 'BKP-CSV-1',
        exportedAt: '2026-03-22T10:00:00Z',
        schemaVersion: BACKUP_SCHEMA_VERSION,
      }
    );

    expect(csv.totalRecords).toBe(1);
    expect(csv.csvString).toContain('ENCRYPTION=NONE');
    expect(csv.csvString).not.toContain('secret-removed');
    expect(csv.csvString).toContain('"Ananya, ""A."""');

    expect(sanitizeBackupValue({ myBearerToken: 'abc', safe: 'ok' })).toEqual({ safe: 'ok' });

    const verification = await runRecoveryVerificationSuite();
    expect(verification.overallPassed).toBe(true);
    expect(verification.checks).toHaveLength(5);
    expect(verification.checks.every((c) => c.passed)).toBe(true);
  });
});
