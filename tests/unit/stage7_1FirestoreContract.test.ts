import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// Mock Firebase client as uninitialized so error/fail-closed behavior can be verified cleanly
// without touching any live Firebase project.
vi.mock('../../src/lib/firebase', () => ({
  db: null,
  auth: { currentUser: null },
  googleProvider: null,
  testConnection: async () => false,
}));

import {
  CLINIC_ID,
  OperationType,
  PRIMARY_ADMIN_EMAIL,
  appendAuditLogInFirestore,
  fetchOccupationalHealthConfidentialFromFirestore,
  fetchOccupationalHealthRecordsFromFirestore,
  fetchStaffWellnessSupportRequestsFromFirestore,
  fetchWorkplaceExposureIncidentsFromFirestore,
  handleFirestoreError,
  listAuditLogsFromFirestore,
  saveClinicSettingsInFirestore,
  saveStaffMemberInFirestore,
  sanitizePublicRequestedRole,
  stripUndefinedFields,
} from '../../src/lib/firestore';
import {
  CloudflareR2DocumentStorageAdapter,
  buildSafeStorageObjectKey,
  getDocumentStorageRuntimeStatus,
  sanitizeDocumentFilename,
} from '../../src/lib/patientDocuments';

describe('Stage 7.1 — Real Firestore Persistence, Security & Storage Contract', () => {
  it('1. Verifies src/lib/firestore.ts contains zero generic stubs or Proxy fallbacks', () => {
    const firestorePath = path.resolve(process.cwd(), 'src/lib/firestore.ts');
    const source = fs.readFileSync(firestorePath, 'utf8');

    expect(source).not.toMatch(/genericStub/);
    expect(source).not.toMatch(/genericBoolStub/);
    expect(source).not.toMatch(/genericNullStub/);
    expect(source).not.toMatch(/new Proxy\s*\(/);
    expect(CLINIC_ID).toBe('smartcare_clinic_primary');
    expect(PRIMARY_ADMIN_EMAIL).toBe('nitesh933438@gmail.com');
  });

  it('2. Fails loudly with structured FirestoreErrorInfo JSON instead of returning fake success', async () => {
    expect(() =>
      handleFirestoreError(new Error('permission-denied'), OperationType.WRITE, 'patients/pat-1')
    ).toThrow(/"operationType":"write"/);

    await expect(
      saveStaffMemberInFirestore({
        id: 'staff-1',
        name: 'Dr. Fictional Staff',
        role: 'Doctor',
      } as never)
    ).rejects.toThrow(/"path":"staff\/staff-1"/);

    await expect(
      saveClinicSettingsInFirestore({ clinicName: 'SmartCare Fictional Clinic' })
    ).rejects.toThrow(/"operationType":"write"/);

    await expect(
      appendAuditLogInFirestore({
        id: 'aud-1',
        userId: 'user-admin',
        userName: 'Clinic Admin',
        userRole: 'Admin',
        action: 'Test Audit',
        module: 'settings',
        details: 'Contract verification',
        timestamp: '2026-12-12T00:00:00.000Z',
      })
    ).rejects.toThrow(/"path":"auditLogs\/aud-1"/);

    await expect(listAuditLogsFromFirestore(25)).rejects.toThrow(/"operationType":"list"/);
  });

  it('3. Fails closed for sensitive occupational health and wellness queries when unauthorized', async () => {
    await expect(
      fetchOccupationalHealthConfidentialFromFirestore(100, 'Receptionist', 'uid-rec', false)
    ).resolves.toEqual([]);

    await expect(
      fetchOccupationalHealthRecordsFromFirestore(100, 'Receptionist', undefined, false)
    ).resolves.toEqual([]);

    await expect(
      fetchWorkplaceExposureIncidentsFromFirestore(100, 'Pharmacist', undefined, false, false)
    ).resolves.toEqual([]);

    await expect(
      fetchStaffWellnessSupportRequestsFromFirestore(100, 'Doctor', undefined, false, false)
    ).resolves.toEqual([]);
  });

  it('4. Strips undefined fields recursively and blocks public staff role escalation', () => {
    const cleaned = stripUndefinedFields({
      id: 'pat-1',
      name: 'Fictional Patient',
      optionalNote: undefined,
      nested: { a: 1, b: undefined },
    });
    expect(cleaned).toEqual({ id: 'pat-1', name: 'Fictional Patient', nested: { a: 1 } });
    expect('optionalNote' in cleaned).toBe(false);

    expect(sanitizePublicRequestedRole('Admin')).toBe('Receptionist');
    expect(sanitizePublicRequestedRole('Accountant')).toBe('Receptionist');
    expect(sanitizePublicRequestedRole('Doctor')).toBe('Doctor');
  });

  it('5. Verifies firestore.rules maintains strict default-deny, non-public boundaries, and occupational health isolation', () => {
    const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
    const rules = fs.readFileSync(rulesPath, 'utf8');

    expect(rules).not.toMatch(/allow read, write: if true;/);
    expect(rules).not.toMatch(/allow read, write: if isSignedIn\(\);/);
    expect(rules).toMatch(/match \/occupationalHealthConfidential\/\{confId\}[\s\S]*?isOccupationalHealthPro\(\)/);
    expect(rules).toMatch(/match \/auditLogs\/\{logId\}[\s\S]*?allow update, delete: if false;/);
    expect(rules).toMatch(/match \/\{document=\*\*\}[\s\S]*?allow read, write: if false;/);
  });

  it('6. Enforces private storage key boundaries and honest unconfigured R2 runtime status', async () => {
    const cleanFilename = sanitizeDocumentFilename('CBC Fictional Report.pdf');
    const objectKey = buildSafeStorageObjectKey({
      clinicId: CLINIC_ID,
      patientId: 'pat-1',
      documentId: 'doc-1',
      sanitizedFilename: cleanFilename,
    });
    expect(objectKey).toBe('clinics/smartcare_clinic_primary/patients/pat-1/documents/doc-1_CBC_Fictional_Report.pdf');
    expect(objectKey).not.toMatch(/^https?:\/\//i);

    const liveUnconfigured = getDocumentStorageRuntimeStatus(false, '');
    expect(liveUnconfigured.mode).toBe('live_unconfigured');
    expect(liveUnconfigured.configured).toBe(false);
    expect(liveUnconfigured.endpointConfigured).toBe(false);

    const r2Adapter = new CloudflareR2DocumentStorageAdapter({
      endpointUrl: '',
      getBearerToken: async () => 'fictional-token',
    });
    await expect(
      r2Adapter.uploadObject({
        storageObjectKey: objectKey,
        bytes: new Uint8Array([1, 2, 3]),
        mimeType: 'application/pdf',
        sha256Checksum: 'abc',
        patientId: 'pat-1',
        documentId: 'doc-1',
      })
    ).rejects.toThrow(/not configured/i);
  });
});
