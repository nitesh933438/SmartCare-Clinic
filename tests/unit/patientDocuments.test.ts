import { describe, it, expect } from 'vitest';
import {
  buildDemoSamplePdfBytes,
  buildDocumentAuditEvent,
  buildSafeStorageObjectKey,
  canPatientViewDocument,
  canRoleAccessDocument,
  canRoleApproveDocumentForPatient,
  canRoleArchiveOrRestoreDocument,
  canRoleDownloadDocument,
  canRoleOpenPatientDocuments,
  canRoleSoftDeleteDocument,
  CloudflareR2DocumentStorageAdapter,
  computeBinarySha256Hex,
  DemoMemoryDocumentStorageAdapter,
  filterDocumentsForPatientPortal,
  filterDocumentsForStaffRole,
  findDuplicatePatientDocument,
  getDocumentStorageRuntimeStatus,
  MAX_DOCUMENT_FILE_SIZE_BYTES,
  normalizeAccessClassificationForUpload,
  sanitizeDocumentFilename,
  validateDocumentUploadCandidate,
  verifyDownloadedBytesIntegrity,
} from '../../src/lib/patientDocuments';
import { Patient, PatientDocumentRecord } from '../../src/types/clinic';

const activePatient: Patient = {
  id: 'pat-1',
  patientId: 'SC-2026-1001',
  name: 'Rohan Mehta',
  age: 34,
  gender: 'Male',
  phone: '9876543210',
  bloodGroup: 'B+',
  address: 'Indiranagar, Bengaluru',
  allergies: ['Penicillin'],
  emergencyContact: {
    name: 'Meera Mehta',
    relationship: 'Spouse',
    phone: '9876543211',
  },
  registrationDate: '2026-01-10',
  lastVisit: '2026-03-18',
  status: 'Active',
};

const archivedPatient: Patient = {
  ...activePatient,
  id: 'pat-arch',
  patientId: 'SC-2026-1999',
  status: 'Archived',
};

function makeDoc(overrides: Partial<PatientDocumentRecord> = {}): PatientDocumentRecord {
  return {
    id: 'doc-100',
    patientId: 'pat-1',
    patientCode: 'SC-2026-1001',
    patientName: 'Rohan Mehta',
    category: 'Laboratory Report',
    originalFilename: 'CBC_Report.pdf',
    sanitizedFilename: 'CBC_Report.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: 2048,
    uploadedAt: '2026-03-20T10:00:00Z',
    uploadedByUid: 'doc-uid-1',
    uploadedByName: 'Dr. Rajesh Sharma',
    uploadedByRole: 'Doctor',
    storageProvider: 'demo_memory_only',
    storageObjectKey: 'clinics/smartcare/patients/pat-1/documents/doc-100_CBC_Report.pdf',
    sha256Checksum: 'a'.repeat(64),
    accessClassification: 'Clinical Staff Only',
    status: 'Active',
    patientApproved: false,
    updatedAt: '2026-03-20T10:00:00Z',
    ...overrides,
  };
}

describe('Phase 30 — Patient Documents, Storage Safety & Access Control', () => {
  describe('1. Upload Validation & File Safety', () => {
    it('accepts valid clinical PDF, PNG, JPEG, and WEBP uploads for active patients', () => {
      const cases = [
        { filename: 'Blood_Test_2026.pdf', mimeType: 'application/pdf', ext: 'pdf' },
        { filename: 'Xray_Chest.png', mimeType: 'image/png', ext: 'png' },
        { filename: 'Scan_Page1.jpg', mimeType: 'image/jpeg', ext: 'jpg' },
        { filename: 'Referral.webp', mimeType: 'image/webp', ext: 'webp' },
      ];

      for (const c of cases) {
        const res = validateDocumentUploadCandidate({
          filename: c.filename,
          mimeType: c.mimeType,
          sizeBytes: 1024 * 25,
          category: 'Laboratory Report',
          accessClassification: 'Clinical Staff Only',
          actorRole: 'Doctor',
          patient: activePatient,
        });
        expect(res.valid).toBe(true);
        expect(res.extension).toBe(c.ext);
      }
    });

    it('rejects executables, scripts, SVG/HTML, and double extensions (.exe.pdf)', () => {
      const blocked = [
        { filename: 'payload.exe', mimeType: 'application/octet-stream' },
        { filename: 'install.sh', mimeType: 'text/x-sh' },
        { filename: 'runner.js', mimeType: 'application/javascript' },
        { filename: 'macro.bat', mimeType: 'application/pdf' },
        { filename: 'xss.svg', mimeType: 'image/svg+xml' },
        { filename: 'report.html', mimeType: 'text/html' },
        { filename: 'lab_report.exe.pdf', mimeType: 'application/pdf' },
        { filename: 'scan.php.png', mimeType: 'image/png' },
      ];

      for (const bad of blocked) {
        const res = validateDocumentUploadCandidate({
          filename: bad.filename,
          mimeType: bad.mimeType,
          sizeBytes: 1024,
          category: 'Laboratory Report',
          accessClassification: 'Clinical Staff Only',
          actorRole: 'Doctor',
          patient: activePatient,
        });
        expect(res.valid).toBe(false);
        expect(res.error).toBeTruthy();
      }
    });

    it('rejects empty files, oversized files (>10 MB), MIME-extension mismatches, and traversal names', () => {
      expect(
        validateDocumentUploadCandidate({
          filename: 'empty.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 0,
          category: 'Consent Form',
          accessClassification: 'Clinical Staff Only',
          actorRole: 'Doctor',
          patient: activePatient,
        }).valid
      ).toBe(false);

      expect(
        validateDocumentUploadCandidate({
          filename: 'huge_mri.pdf',
          mimeType: 'application/pdf',
          sizeBytes: MAX_DOCUMENT_FILE_SIZE_BYTES + 1,
          category: 'Diagnostic Report',
          accessClassification: 'Clinical Staff Only',
          actorRole: 'Doctor',
          patient: activePatient,
        }).valid
      ).toBe(false);

      expect(
        validateDocumentUploadCandidate({
          filename: 'spoofed.pdf',
          mimeType: 'image/png',
          sizeBytes: 2048,
          category: 'Consent Form',
          accessClassification: 'Clinical Staff Only',
          actorRole: 'Doctor',
          patient: activePatient,
        }).valid
      ).toBe(false);

      expect(
        validateDocumentUploadCandidate({
          filename: '../etc/passwd.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1024,
          category: 'Consent Form',
          accessClassification: 'Clinical Staff Only',
          actorRole: 'Doctor',
          patient: activePatient,
        }).valid
      ).toBe(false);
    });

    it('rejects uploads to archived patients and builds safe non-public storage object keys', () => {
      const archivedRes = validateDocumentUploadCandidate({
        filename: 'consent.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 2048,
        category: 'Consent Form',
        accessClassification: 'Reception Administrative',
        actorRole: 'Receptionist',
        patient: archivedPatient,
      });
      expect(archivedRes.valid).toBe(false);
      expect(archivedRes.error).toContain('archived');

      const sanitized = sanitizeDocumentFilename('Patient Report (Final)#1.pdf');
      expect(sanitized).toBe('Patient_Report_Final_1.pdf');

      const key = buildSafeStorageObjectKey({
        patientId: 'pat-1',
        documentId: 'doc-999',
        sanitizedFilename: sanitized,
      });
      expect(key).toBe(
        'clinics/smartcare-clinic-eabc0/patients/pat-1/documents/doc-999_Patient_Report_Final_1.pdf'
      );
      expect(key.startsWith('http')).toBe(false);
      expect(key.includes('..')).toBe(false);
    });
  });

  describe('2. Checksum Integrity, Storage Fail-Closed & Duplicate Prevention', () => {
    it('computes SHA-256 checksums and detects tampered bytes on download verification', async () => {
      const original = buildDemoSamplePdfBytes('CBC Hematology Lab Report');
      const expectedSha = await computeBinarySha256Hex(original);
      expect(expectedSha).toMatch(/^[a-f0-9]{64}$/);

      const okCheck = await verifyDownloadedBytesIntegrity(original, expectedSha);
      expect(okCheck.valid).toBe(true);
      expect(okCheck.actualSha256).toBe(expectedSha);

      const tampered = new Uint8Array(original);
      tampered[tampered.length - 2] = tampered[tampered.length - 2] ^ 0xff;
      const failCheck = await verifyDownloadedBytesIntegrity(tampered, expectedSha);
      expect(failCheck.valid).toBe(false);
      expect(failCheck.actualSha256).not.toBe(expectedSha);
    });

    it('aborts upload if private binary storage fails before Firestore metadata creation', async () => {
      const storage = new DemoMemoryDocumentStorageAdapter();
      storage.simulateUploadFailureOnce = true;

      const bytes = buildDemoSamplePdfBytes('Failed Upload Test');
      const sha256 = await computeBinarySha256Hex(bytes);
      const storageKey = buildSafeStorageObjectKey({
        patientId: 'pat-1',
        documentId: 'doc-fail-1',
        sanitizedFilename: 'lab.pdf',
      });

      const persistedDocs: PatientDocumentRecord[] = [];
      let failed = false;
      try {
        await storage.uploadObject({
          storageObjectKey: storageKey,
          bytes,
          mimeType: 'application/pdf',
          sha256Checksum: sha256,
          patientId: 'pat-1',
          documentId: 'doc-fail-1',
        });
        persistedDocs.push(makeDoc({ id: 'doc-fail-1', storageObjectKey: storageKey, sha256Checksum: sha256 }));
      } catch {
        failed = true;
      }

      expect(failed).toBe(true);
      expect(persistedDocs).toHaveLength(0);
      expect(storage.hasObject(storageKey)).toBe(false);
    });

    it('prevents duplicate uploads via idempotency key and active patient/category/checksum match', () => {
      const existing = [
        makeDoc({
          id: 'doc-1',
          patientId: 'pat-1',
          category: 'Laboratory Report',
          sha256Checksum: 'b'.repeat(64),
          idempotencyKey: 'idem-doc-1',
          status: 'Active',
        }),
      ];

      const retryHit = findDuplicatePatientDocument({
        existingDocuments: existing,
        patientId: 'pat-1',
        category: 'Laboratory Report',
        sha256Checksum: 'c'.repeat(64),
        idempotencyKey: 'idem-doc-1',
      });
      expect(retryHit.type).toBe('idempotent_retry');
      expect(retryHit.existing?.id).toBe('doc-1');

      const contentHit = findDuplicatePatientDocument({
        existingDocuments: existing,
        patientId: 'pat-1',
        category: 'Laboratory Report',
        sha256Checksum: 'b'.repeat(64),
        idempotencyKey: 'idem-new-2',
      });
      expect(contentHit.type).toBe('duplicate_content');

      // Archived documents with same hash do not block re-upload
      const archivedExisting = [{ ...existing[0], status: 'Archived' as const }];
      const afterArchive = findDuplicatePatientDocument({
        existingDocuments: archivedExisting,
        patientId: 'pat-1',
        category: 'Laboratory Report',
        sha256Checksum: 'b'.repeat(64),
      });
      expect(afterArchive.type).toBe('none');
    });

    it('CloudflareR2DocumentStorageAdapter fails closed without endpoint or on insecure/public responses', async () => {
      const unconfigured = new CloudflareR2DocumentStorageAdapter({
        endpointUrl: '',
        getBearerToken: async () => 'fake-token',
      });
      await expect(
        unconfigured.uploadObject({
          storageObjectKey: 'clinics/c1/patients/pat-1/documents/doc1.pdf',
          bytes: new Uint8Array([1, 2, 3]),
          mimeType: 'application/pdf',
          sha256Checksum: 'a'.repeat(64),
          patientId: 'pat-1',
          documentId: 'doc1',
        })
      ).rejects.toThrow(/not configured/i);

      const insecureUrl = new CloudflareR2DocumentStorageAdapter({
        endpointUrl: 'http://evil-signer.example.com',
        getBearerToken: async () => 'fake-token',
      });
      await expect(
        insecureUrl.downloadObject({
          storageObjectKey: 'clinics/c1/patients/pat-1/documents/doc1.pdf',
          patientId: 'pat-1',
          documentId: 'doc1',
        })
      ).rejects.toThrow(/HTTPS is required/i);

      const publicLeakSigner = new CloudflareR2DocumentStorageAdapter({
        endpointUrl: 'https://r2-signer.smartcare.example',
        getBearerToken: async () => 'valid-firebase-jwt',
        fetchImpl: (async () =>
          new Response(JSON.stringify({ uploadUrl: 'https://pub.r2.dev/file.pdf', public: true }), {
            status: 200,
          })) as unknown as typeof fetch,
      });
      await expect(
        publicLeakSigner.uploadObject({
          storageObjectKey: 'clinics/c1/patients/pat-1/documents/doc1.pdf',
          bytes: new Uint8Array([1, 2, 3]),
          mimeType: 'application/pdf',
          sha256Checksum: 'a'.repeat(64),
          patientId: 'pat-1',
          documentId: 'doc1',
        })
      ).rejects.toThrow(/non-private/i);

      const runtimeLiveUnconfigured = getDocumentStorageRuntimeStatus(false, '');
      expect(runtimeLiveUnconfigured.configured).toBe(false);
      expect(runtimeLiveUnconfigured.mode).toBe('live_unconfigured');
      expect(runtimeLiveUnconfigured.encryptionAtRestClaim).toContain('NOT configured');
    });
  });

  describe('3. Role-Based Access Control & Patient Portal Isolation', () => {
    const portalApprovedDoc = makeDoc({
      id: 'doc-portal',
      patientId: 'pat-1',
      patientCode: 'SC-2026-1001',
      category: 'Laboratory Report',
      accessClassification: 'Patient Portal Approved',
      patientApproved: true,
      status: 'Active',
    });

    const clinicalInternalDoc = makeDoc({
      id: 'doc-clinical',
      patientId: 'pat-1',
      category: 'Diagnostic Report',
      accessClassification: 'Clinical Staff Only',
      patientApproved: false,
      status: 'Active',
    });

    const receptionConsentDoc = makeDoc({
      id: 'doc-consent',
      patientId: 'pat-1',
      category: 'Consent Form',
      accessClassification: 'Reception Administrative',
      patientApproved: false,
      status: 'Active',
    });

    const archivedPortalDoc = makeDoc({
      id: 'doc-archived',
      patientId: 'pat-1',
      category: 'Laboratory Report',
      accessClassification: 'Clinical Staff Only',
      patientApproved: false,
      status: 'Archived',
    });

    const deletedDoc = makeDoc({
      id: 'doc-deleted',
      patientId: 'pat-1',
      category: 'Consent Form',
      accessClassification: 'Reception Administrative',
      patientApproved: false,
      status: 'Deleted',
    });

    const otherPatientPortalDoc = makeDoc({
      id: 'doc-other-patient',
      patientId: 'pat-2',
      patientCode: 'SC-2026-1002',
      patientName: 'Meera Kapoor',
      category: 'Laboratory Report',
      accessClassification: 'Patient Portal Approved',
      patientApproved: true,
      status: 'Active',
    });

    it('strictly denies Pharmacist and Accountant from accessing or uploading patient documents', () => {
      for (const deniedRole of ['Pharmacist', 'Accountant'] as const) {
        expect(canRoleOpenPatientDocuments(deniedRole)).toBe(false);
        expect(canRoleApproveDocumentForPatient(deniedRole)).toBe(false);
        expect(canRoleSoftDeleteDocument(deniedRole)).toBe(false);
        expect(canRoleAccessDocument(deniedRole, portalApprovedDoc)).toBe(false);
        expect(canRoleDownloadDocument(deniedRole, receptionConsentDoc)).toBe(false);
        expect(
          filterDocumentsForStaffRole(
            [portalApprovedDoc, clinicalInternalDoc, receptionConsentDoc],
            deniedRole
          )
        ).toHaveLength(0);
      }
    });

    it('scopes Receptionist strictly to active front-desk administrative documents', () => {
      expect(canRoleOpenPatientDocuments('Receptionist')).toBe(true);
      expect(canRoleApproveDocumentForPatient('Receptionist')).toBe(false);
      expect(canRoleSoftDeleteDocument('Receptionist')).toBe(false);
      expect(canRoleArchiveOrRestoreDocument('Receptionist', receptionConsentDoc)).toBe(false);

      const recepVisible = filterDocumentsForStaffRole(
        [
          portalApprovedDoc,
          clinicalInternalDoc,
          receptionConsentDoc,
          archivedPortalDoc,
          deletedDoc,
        ],
        'Receptionist'
      );
      expect(recepVisible.map((d) => d.id)).toEqual(['doc-consent']);

      const recepLabAttempt = validateDocumentUploadCandidate({
        filename: 'cbc.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 2048,
        category: 'Laboratory Report',
        accessClassification: 'Reception Administrative',
        actorRole: 'Receptionist',
        patient: activePatient,
      });
      expect(recepLabAttempt.valid).toBe(false);
    });

    it('enforces Doctor-only Patient Portal approval and Admin-only soft-delete', () => {
      expect(canRoleApproveDocumentForPatient('Doctor')).toBe(true);
      expect(canRoleApproveDocumentForPatient('Admin')).toBe(false);
      expect(canRoleSoftDeleteDocument('Admin')).toBe(true);
      expect(canRoleSoftDeleteDocument('Doctor')).toBe(false);

      // Admin cannot force patientApproved = true on upload
      const adminUploadNorm = normalizeAccessClassificationForUpload({
        role: 'Admin',
        requestedClassification: 'Patient Portal Approved',
        requestPatientApproved: true,
      });
      expect(adminUploadNorm.patientApproved).toBe(false);
      expect(adminUploadNorm.accessClassification).toBe('Clinical Staff Only');

      // Doctor sees Active & Archived but not Deleted
      const docVisible = filterDocumentsForStaffRole(
        [portalApprovedDoc, clinicalInternalDoc, archivedPortalDoc, deletedDoc],
        'Doctor'
      );
      expect(docVisible.map((d) => d.id).sort()).toEqual([
        'doc-archived',
        'doc-clinical',
        'doc-portal',
      ]);

      // Admin sees metadata governance including Deleted, but download is blocked for Deleted
      expect(canRoleAccessDocument('Admin', deletedDoc)).toBe(true);
      expect(canRoleDownloadDocument('Admin', deletedDoc)).toBe(false);
      expect(canRoleArchiveOrRestoreDocument('Admin', deletedDoc)).toBe(false);
    });

    it('exposes ONLY own Active + Doctor-approved documents to Patient Portal', () => {
      const visible = filterDocumentsForPatientPortal({
        docs: [
          portalApprovedDoc,
          clinicalInternalDoc,
          receptionConsentDoc,
          archivedPortalDoc,
          deletedDoc,
          otherPatientPortalDoc,
        ],
        patientDocId: 'pat-1',
        patientCode: 'SC-2026-1001',
      });

      expect(visible.map((d) => d.id)).toEqual(['doc-portal']);
      expect(
        canPatientViewDocument({
          patientDocId: 'pat-1',
          doc: { ...portalApprovedDoc, status: 'Archived' },
        })
      ).toBe(false);
      expect(
        canPatientViewDocument({
          patientDocId: 'pat-1',
          doc: { ...portalApprovedDoc, patientApproved: false },
        })
      ).toBe(false);
    });

    it('constructs valid immutable audit events cleanly', () => {
      const ev = buildDocumentAuditEvent({
        id: 'docev-1',
        documentId: 'doc-portal',
        patientId: 'pat-1',
        patientCode: 'SC-2026-1001',
        patientName: 'Rohan Mehta',
        action: 'download_authorized',
        actorUid: 'patient-uid-1',
        actorName: 'Rohan Mehta',
        actorRole: 'Patient',
        timestamp: '2026-03-20T12:00:00Z',
        outcome: 'Success',
        sha256Verified: true,
        details: 'Verified SHA-256 download in Patient Portal.',
      });
      expect(ev.sha256Verified).toBe(true);
      expect(ev.outcome).toBe('Success');
    });
  });
});
