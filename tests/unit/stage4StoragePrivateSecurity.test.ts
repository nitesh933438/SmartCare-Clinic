import { describe, it, expect } from 'vitest';
import {
  buildDemoSamplePdfBytes,
  buildDocumentAuditEvent,
  buildSafeStorageObjectKey,
  canPatientViewDocument,
  canRoleAccessDocument,
  canRoleDownloadDocument,
  canStaffAccessDocumentBranch,
  canStaffAccessPatientDocument,
  canStaffDownloadPatientDocument,
  CloudflareR2DocumentStorageAdapter,
  computeBinarySha256Hex,
  DemoMemoryDocumentStorageAdapter,
  filterDocumentsForPatientPortal,
  findDuplicatePatientDocument,
  MAX_DOCUMENT_FILE_SIZE_BYTES,
  sanitizeDocumentFilename,
  validateDocumentUploadCandidate,
  verifyDownloadedBytesIntegrity,
} from '../../src/lib/patientDocuments';
import { Patient, PatientDocumentRecord } from '../../src/types/clinic';

describe('Stage 4 — Private Document Storage & Firebase Integration Suite', () => {
  const patientA: Patient = {
    id: 'pat-a-101',
    patientId: 'SC-2026-PA01',
    name: 'Aarav Mehta',
    age: 32,
    gender: 'Male',
    phone: '9876543210',
    bloodGroup: 'B+',
    registrationDate: '2026-01-01',
    status: 'Active',
    branchId: 'branch-pune-01',
  };

  const patientB: Patient = {
    id: 'pat-b-202',
    patientId: 'SC-2026-PB02',
    name: 'Priya Sharma',
    age: 28,
    gender: 'Female',
    phone: '9876543211',
    bloodGroup: 'O+',
    registrationDate: '2026-01-02',
    status: 'Active',
    branchId: 'branch-mumbai-02',
  };

  const archivedPatient: Patient = {
    ...patientA,
    id: 'pat-arch-999',
    status: 'Archived',
  };

  function createTestDoc(overrides: Partial<PatientDocumentRecord> = {}): PatientDocumentRecord {
    return {
      id: 'doc-t1',
      patientId: 'pat-a-101',
      patientCode: 'SC-2026-PA01',
      patientName: 'Aarav Mehta',
      category: 'Laboratory Report',
      originalFilename: 'lipid_profile.pdf',
      sanitizedFilename: 'lipid_profile.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 4096,
      uploadedAt: '2026-04-01T10:00:00Z',
      uploadedByUid: 'doc-dr-sharma',
      uploadedByName: 'Dr. Rajesh Sharma',
      uploadedByRole: 'Doctor',
      storageProvider: 'cloudflare_r2_presigned',
      storageObjectKey: 'clinics/smartcare-clinic-eabc0/patients/pat-a-101/documents/doc-t1_lipid_profile.pdf',
      sha256Checksum: '11'.repeat(32),
      accessClassification: 'Clinical Staff Only',
      status: 'Active',
      patientApproved: false,
      branchId: 'branch-pune-01',
      ...overrides,
    };
  }

  // 1. Authorized Upload
  it('allows authorized Doctor to upload clinical documents and Receptionist to upload administrative consent forms', () => {
    const doctorUpload = validateDocumentUploadCandidate({
      filename: 'blood_report.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 50000,
      category: 'Laboratory Report',
      accessClassification: 'Clinical Staff Only',
      actorRole: 'Doctor',
      patient: patientA,
    });
    expect(doctorUpload.valid).toBe(true);

    const receptionistUpload = validateDocumentUploadCandidate({
      filename: 'consent_form.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 25000,
      category: 'Consent Form',
      accessClassification: 'Reception Administrative',
      actorRole: 'Receptionist',
      patient: patientA,
    });
    expect(receptionistUpload.valid).toBe(true);
  });

  // 2. Unauthorized Upload
  it('strictly rejects unauthorized uploads: Pharmacist uploads, Receptionist uploading lab reports, and archived patients', () => {
    const pharmacistUpload = validateDocumentUploadCandidate({
      filename: 'prescription.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 5000,
      category: 'Previous Prescription',
      accessClassification: 'Clinical Staff Only',
      actorRole: 'Pharmacist',
      patient: patientA,
    });
    expect(pharmacistUpload.valid).toBe(false);
    expect(pharmacistUpload.error).toContain('Access denied');

    const recepClinicalUpload = validateDocumentUploadCandidate({
      filename: 'lab_test.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 5000,
      category: 'Laboratory Report',
      accessClassification: 'Reception Administrative',
      actorRole: 'Receptionist',
      patient: patientA,
    });
    expect(recepClinicalUpload.valid).toBe(false);
    expect(recepClinicalUpload.error).toContain('Access denied: Receptionists cannot upload "Laboratory Report"');

    const archivedUpload = validateDocumentUploadCandidate({
      filename: 'test.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 5000,
      category: 'Consent Form',
      accessClassification: 'Reception Administrative',
      actorRole: 'Receptionist',
      patient: archivedPatient,
    });
    expect(archivedUpload.valid).toBe(false);
    expect(archivedUpload.error).toContain('archived patient profile');
  });

  // 3. Authorized Download
  it('allows authorized Doctor to download active clinical documents', () => {
    const doc = createTestDoc();
    const canDoctorDownload = canRoleDownloadDocument('Doctor', doc);
    expect(canDoctorDownload).toBe(true);
  });

  // 4. Cross-Patient Access Denial
  it('denies patient access to another patient documents and unapproved records', () => {
    const patientADoc = createTestDoc({
      id: 'doc-pat-a',
      patientId: patientA.id,
      patientApproved: true,
      accessClassification: 'Patient Portal Approved',
    });

    const patientBDoc = createTestDoc({
      id: 'doc-pat-b',
      patientId: patientB.id,
      patientApproved: true,
      accessClassification: 'Patient Portal Approved',
    });

    const unapprovedDoc = createTestDoc({
      id: 'doc-unapproved',
      patientId: patientA.id,
      patientApproved: false,
      accessClassification: 'Clinical Staff Only',
    });

    // Patient A viewing Patient A's approved document
    expect(canPatientViewDocument({ patientDocId: patientA.id, doc: patientADoc })).toBe(true);

    // Patient A trying to view Patient B's document
    expect(canPatientViewDocument({ patientDocId: patientA.id, doc: patientBDoc })).toBe(false);

    // Patient A trying to view unapproved clinical internal document
    expect(canPatientViewDocument({ patientDocId: patientA.id, doc: unapprovedDoc })).toBe(false);
  });

  // 5. Cross-Branch Access Denial
  it('denies cross-branch access to staff members assigned to a different branch while allowing Admins', () => {
    const branchADoc = createTestDoc({
      id: 'doc-pune',
      branchId: 'branch-pune-01',
    });

    const puneDoctor = { role: 'Doctor' as const, branchId: 'branch-pune-01' };
    const mumbaiDoctor = { role: 'Doctor' as const, branchId: 'branch-mumbai-02' };
    const clinicAdmin = { role: 'Admin' as const, branchId: 'branch-mumbai-02' };

    expect(canStaffAccessDocumentBranch(puneDoctor, branchADoc)).toBe(true);
    expect(canStaffAccessDocumentBranch(mumbaiDoctor, branchADoc)).toBe(false);
    expect(canStaffAccessDocumentBranch(clinicAdmin, branchADoc)).toBe(true);

    expect(canStaffDownloadPatientDocument(puneDoctor, branchADoc)).toBe(true);
    expect(canStaffDownloadPatientDocument(mumbaiDoctor, branchADoc)).toBe(false);
    expect(canStaffDownloadPatientDocument(clinicAdmin, branchADoc)).toBe(true);
  });

  // 6. Invalid File Type Rejection
  it('rejects dangerous executables, scripts, and spoofed extensions', () => {
    const maliciousCases = [
      { filename: 'virus.exe', mimeType: 'application/octet-stream' },
      { filename: 'malware.sh', mimeType: 'text/x-sh' },
      { filename: 'script.js', mimeType: 'application/javascript' },
      { filename: 'xss.svg', mimeType: 'image/svg+xml' },
      { filename: 'shell.php', mimeType: 'application/x-php' },
      { filename: 'report.pdf.exe', mimeType: 'application/octet-stream' },
    ];

    for (const testCase of maliciousCases) {
      const res = validateDocumentUploadCandidate({
        filename: testCase.filename,
        mimeType: testCase.mimeType,
        sizeBytes: 2048,
        category: 'Consent Form',
        accessClassification: 'Clinical Staff Only',
        actorRole: 'Doctor',
        patient: patientA,
      });
      expect(res.valid).toBe(false);
      expect(res.error).toBeDefined();
    }
  });

  // 7. Oversized File Rejection & Empty File Rejection
  it('rejects files larger than 10MB limit and empty files (0 bytes)', () => {
    const oversized = validateDocumentUploadCandidate({
      filename: 'huge_scan.pdf',
      mimeType: 'application/pdf',
      sizeBytes: MAX_DOCUMENT_FILE_SIZE_BYTES + 1,
      category: 'Diagnostic Report',
      accessClassification: 'Clinical Staff Only',
      actorRole: 'Doctor',
      patient: patientA,
    });
    expect(oversized.valid).toBe(false);
    expect(oversized.error).toContain('exceeds maximum allowed limit');

    const emptyFile = validateDocumentUploadCandidate({
      filename: 'zero_byte.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 0,
      category: 'Consent Form',
      accessClassification: 'Clinical Staff Only',
      actorRole: 'Doctor',
      patient: patientA,
    });
    expect(emptyFile.valid).toBe(false);
    expect(emptyFile.error).toContain('0 bytes');
  });

  // 8. Expired Signed URL Behavior
  it('CloudflareR2DocumentStorageAdapter detects expired presigned download URLs (HTTP 401, 403, 410)', async () => {
    const expiredAdapter = new CloudflareR2DocumentStorageAdapter({
      endpointUrl: 'https://r2-signer.smartcare.example',
      getBearerToken: async () => 'valid-bearer-token',
      fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
        if (typeof url === 'string' && url.includes('/presign-download')) {
          return new Response(JSON.stringify({ downloadUrl: 'https://presigned.example.com/expired-file.pdf' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        // Presigned download link is expired
        return new Response('Access Denied: URL has expired', { status: 403 });
      }) as unknown as typeof fetch,
    });

    await expect(
      expiredAdapter.downloadObject({
        storageObjectKey: 'clinics/c1/patients/pat-1/documents/doc1.pdf',
        documentId: 'doc1',
        patientId: 'pat-1',
      })
    ).rejects.toThrow(/Presigned download URL has expired or is unauthorized \(403\)/);
  });

  // 9. Upload Failure & Retry
  it('aborts cleanly on upload failure without saving document, and deduplicates idempotent retries', async () => {
    const memoryAdapter = new DemoMemoryDocumentStorageAdapter();
    memoryAdapter.simulateUploadFailureOnce = true;

    const testBytes = buildDemoSamplePdfBytes('CBC Test Report');
    const sha256 = await computeBinarySha256Hex(testBytes);
    const key = buildSafeStorageObjectKey({
      patientId: patientA.id,
      documentId: 'doc-failed-attempt',
      sanitizedFilename: 'cbc.pdf',
    });

    let caughtError = false;
    try {
      await memoryAdapter.uploadObject({
        storageObjectKey: key,
        bytes: testBytes,
        mimeType: 'application/pdf',
        sha256Checksum: sha256,
        patientId: patientA.id,
        documentId: 'doc-failed-attempt',
      });
    } catch {
      caughtError = true;
    }
    expect(caughtError).toBe(true);
    expect(memoryAdapter.hasObject(key)).toBe(false);

    // Now test retry with idempotency key
    const existingList: PatientDocumentRecord[] = [
      createTestDoc({
        id: 'doc-persisted-1',
        idempotencyKey: 'idem-key-1234',
      }),
    ];

    const duplicateCheck = findDuplicatePatientDocument({
      existingDocuments: existingList,
      patientId: patientA.id,
      category: 'Laboratory Report',
      sha256Checksum: sha256,
      idempotencyKey: 'idem-key-1234',
    });
    expect(duplicateCheck.type).toBe('idempotent_retry');
    expect(duplicateCheck.existing?.id).toBe('doc-persisted-1');
  });

  // 10. Metadata and Audit Integrity
  it('verifies SHA-256 integrity hash, rejects corrupted downloads, and builds immutable audit records', async () => {
    const pdfBytes = buildDemoSamplePdfBytes('Patient Consultation Summary');
    const correctSha256 = await computeBinarySha256Hex(pdfBytes);
    expect(correctSha256).toMatch(/^[0-9a-f]{64}$/);

    const validCheck = await verifyDownloadedBytesIntegrity(pdfBytes, correctSha256);
    expect(validCheck.valid).toBe(true);

    const tamperedBytes = new Uint8Array(pdfBytes);
    tamperedBytes[0] = 0x00; // Corrupt first byte
    const corruptedCheck = await verifyDownloadedBytesIntegrity(tamperedBytes, correctSha256);
    expect(corruptedCheck.valid).toBe(false);

    const auditEvent = buildDocumentAuditEvent({
      id: 'docevt_test_1',
      documentId: 'doc-t1',
      patientId: patientA.id,
      action: 'download_authorized',
      actorUid: 'actor-doc-1',
      actorName: 'Dr. Sharma',
      actorRole: 'Doctor',
      timestamp: '2026-04-01T12:00:00Z',
      outcome: 'Success',
      sha256Verified: true,
      details: 'Patient document downloaded with verified SHA-256 integrity.',
    });
    expect(auditEvent.outcome).toBe('Success');
    expect(auditEvent.sha256Verified).toBe(true);
    expect(auditEvent.documentId).toBe('doc-t1');
  });

  // 11. Patient Portal Document Visibility
  it('filters documents in Patient Portal to strictly show own active and doctor-approved documents', () => {
    const docApproved = createTestDoc({
      id: 'doc-approved',
      patientId: patientA.id,
      patientApproved: true,
      accessClassification: 'Patient Portal Approved',
      status: 'Active',
    });

    const docInternal = createTestDoc({
      id: 'doc-internal',
      patientId: patientA.id,
      patientApproved: false,
      accessClassification: 'Clinical Staff Only',
      status: 'Active',
    });

    const docArchived = createTestDoc({
      id: 'doc-archived',
      patientId: patientA.id,
      patientApproved: true,
      accessClassification: 'Patient Portal Approved',
      status: 'Archived',
    });

    const docOtherPatient = createTestDoc({
      id: 'doc-other',
      patientId: patientB.id,
      patientCode: patientB.patientId,
      patientApproved: true,
      accessClassification: 'Patient Portal Approved',
      status: 'Active',
    });

    const portalResults = filterDocumentsForPatientPortal({
      docs: [docApproved, docInternal, docArchived, docOtherPatient],
      patientDocId: patientA.id,
      patientCode: patientA.patientId,
    });

    expect(portalResults).toHaveLength(1);
    expect(portalResults[0].id).toBe('doc-approved');
  });
});
