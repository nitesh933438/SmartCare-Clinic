import { describe, it, expect } from 'vitest';
import {
  validateExternalRecordFile,
  buildExternalRecordStorageKey,
  generateExternalRecordReference,
  validateExternalRecordIntake,
  detectDuplicateExternalRecord,
  claimRecordForReviewHelper,
  acceptExternalRecordHelper,
  rejectExternalRecordHelper,
  requestClarificationHelper,
} from '../../src/lib/externalRecords';
import { ExternalMedicalRecord } from '../../src/types/clinic';

describe('Phase 44 — Medical History Import, External Records & Patient Record Reconciliation Unit Tests', () => {
  const samplePatientId = 'pat-123';

  it('validates permitted file types and rejects prohibited executables', () => {
    const validPdf = validateExternalRecordFile({
      name: 'lab_report_2026.pdf',
      type: 'application/pdf',
      size: 2 * 1024 * 1024,
    });
    expect(validPdf.valid).toBe(true);

    const validJpg = validateExternalRecordFile({
      name: 'scan.jpg',
      type: 'image/jpeg',
      size: 1024 * 512,
    });
    expect(validJpg.valid).toBe(true);

    const malware = validateExternalRecordFile({
      name: 'prescription_update.exe',
      type: 'application/octet-stream',
      size: 1024 * 100,
    });
    expect(malware.valid).toBe(false);
    expect(malware.error).toMatch(/Executable and script files/i);

    const tooLarge = validateExternalRecordFile({
      name: 'massive_scan.pdf',
      type: 'application/pdf',
      size: 16 * 1024 * 1024,
    });
    expect(tooLarge.valid).toBe(false);
    expect(tooLarge.error).toMatch(/exceeds maximum permitted limit of 15 MB/i);

    const emptyFile = validateExternalRecordFile({
      name: 'empty.pdf',
      type: 'application/pdf',
      size: 0,
    });
    expect(emptyFile.valid).toBe(false);
    expect(emptyFile.error).toMatch(/empty/i);
  });

  it('generates secure storage keys and reference numbers', () => {
    const ref = generateExternalRecordReference(12);
    expect(ref).toBe('EXT-2026-0012');

    const storageKey = buildExternalRecordStorageKey('smartcare', samplePatientId, 'EXT-2026-0012', 'Lab Report.pdf');
    expect(storageKey).toBe('clinics/smartcare/patients/pat-123/external-records/EXT-2026-0012_Lab_Report.pdf');
  });

  it('validates external record intake metadata completeness', () => {
    const invalidRecord: Partial<ExternalMedicalRecord> = {
      patientId: '',
      patientName: '',
      branchId: '',
      sourceOrganization: '',
      documentDate: 'invalid-date',
      fileSha256: 'abc123short',
    };

    const validation = validateExternalRecordIntake(invalidRecord);
    expect(validation.valid).toBe(false);
    expect(validation.errors.length).toBeGreaterThan(0);
  });

  it('detects duplicate external records via SHA-256 hash collision or metadata collision', () => {
    const existing: ExternalMedicalRecord[] = [
      {
        id: 'ext-1',
        recordReference: 'EXT-2026-0001',
        patientId: samplePatientId,
        patientCode: 'PAT-001',
        patientName: 'Aarav Kumar',
        patientDob: '1990-05-12',
        patientGender: 'Male',
        branchId: 'branch-1',
        branchName: 'Main Clinic',
        category: 'External Lab Report',
        sourceOrganization: 'City Pathology Lab',
        facilityType: 'Diagnostic Centre / Lab',
        documentDate: '2026-05-10',
        uploadDate: '2026-05-12T10:00:00Z',
        uploadedByUid: 'staff-1',
        uploadedByName: 'Receptionist',
        uploadedByRole: 'Receptionist',
        intakeMethod: 'Staff Registration',
        consentMethod: 'In-Person Physical Form',
        fileName: 'cbc_report.pdf',
        fileMimeType: 'application/pdf',
        fileSizeBytes: 1024 * 500,
        storageObjectKey: 'clinics/smartcare/patients/pat-123/external-records/EXT-2026-0001_cbc_report.pdf',
        storageProvider: 'cloudflare_r2_presigned',
        fileSha256: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
        status: 'Received',
        history: [],
        createdAt: '2026-05-12T10:00:00Z',
        createdByUid: 'staff-1',
        updatedAt: '2026-05-12T10:00:00Z',
        updatedByUid: 'staff-1',
      },
    ];

    const hashDup = detectDuplicateExternalRecord(existing, {
      patientId: samplePatientId,
      fileSha256: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
    });
    expect(hashDup.isDuplicate).toBe(true);
    expect(hashDup.type).toBe('identical_hash');

    const metaDup = detectDuplicateExternalRecord(existing, {
      patientId: samplePatientId,
      fileSha256: 'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
      documentDate: '2026-05-10',
      sourceOrganization: 'City Pathology Lab',
      category: 'External Lab Report',
    });
    expect(metaDup.isDuplicate).toBe(true);
    expect(metaDup.type).toBe('metadata_collision');

    const noDup = detectDuplicateExternalRecord(existing, {
      patientId: samplePatientId,
      fileSha256: 'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
      documentDate: '2026-06-01',
      sourceOrganization: 'Apex Radiology',
      category: 'External Radiology/Imaging',
    });
    expect(noDup.isDuplicate).toBe(false);
  });

  it('supports doctor review claim, acceptance and reconciliation workflow', () => {
    const record: ExternalMedicalRecord = {
      id: 'ext-2',
      recordReference: 'EXT-2026-0002',
      patientId: samplePatientId,
      patientCode: 'PAT-001',
      patientName: 'Aarav Kumar',
      patientDob: '1990-05-12',
      patientGender: 'Male',
      branchId: 'branch-1',
      branchName: 'Main Clinic',
      category: 'External Lab Report',
      sourceOrganization: 'Apollo Diagnostics',
      facilityType: 'Diagnostic Centre / Lab',
      documentDate: '2026-05-15',
      uploadDate: '2026-05-16T10:00:00Z',
      uploadedByUid: 'staff-1',
      uploadedByName: 'Receptionist',
      uploadedByRole: 'Receptionist',
      intakeMethod: 'Staff Registration',
      consentMethod: 'In-Person Physical Form',
      fileName: 'lipid_profile.pdf',
      fileMimeType: 'application/pdf',
      fileSizeBytes: 1024 * 300,
      storageObjectKey: 'clinics/smartcare/patients/pat-123/external-records/EXT-2026-0002_lipid_profile.pdf',
      storageProvider: 'cloudflare_r2_presigned',
      fileSha256: 'b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3',
      status: 'Received',
      history: [],
      createdAt: '2026-05-16T10:00:00Z',
      createdByUid: 'staff-1',
      updatedAt: '2026-05-16T10:00:00Z',
      updatedByUid: 'staff-1',
    };

    const doctorActor = { uid: 'doc-1', name: 'Dr. Priya Mehta', role: 'Doctor' as const };

    const claimedRes = claimRecordForReviewHelper(record, doctorActor);
    expect(claimedRes.error).toBeUndefined();
    const claimedRecord = claimedRes.record;
    expect(claimedRecord.status).toBe('Under Doctor Review');
    expect(claimedRecord.assignedDoctorUid).toBe('doc-1');
    expect(claimedRecord.assignedDoctorName).toBe('Dr. Priya Mehta');

    const acceptRes = acceptExternalRecordHelper(claimedRecord, doctorActor, {
      summary: 'Lipid profile shows mild hyperlipidemia. Diet modifications recommended.',
      clinicalInterpretation: 'Patient has borderline LDL elevation.',
      reconciledDiagnoses: ['Mild Hyperlipidemia'],
      reconciledMedications: [
        { medicineName: 'Atorvastatin 10mg', dosage: '1 tablet nightly', frequency: 'Once daily', status: 'Continue', clinicalNotes: 'Take at bedtime' },
      ],
      findings: [{ category: 'Lab Finding', description: 'Total Cholesterol 220 mg/dL', significance: 'Relevant', addedToPatientSummary: true }],
      releaseToPatientPortal: true,
    });

    if (acceptRes.error) {
      console.error('Accept error:', acceptRes.error);
    }
    expect(acceptRes.error).toBeUndefined();
    const acceptedRecord = acceptRes.record;
    expect(acceptedRecord.status).toBe('Accepted');
    expect(acceptedRecord.reconciliation?.actionTaken).toBe('Accepted into Timeline');
    expect(acceptedRecord.timelineBadgeLabel).toContain('Verified by Dr. Priya Mehta');
    expect(acceptedRecord.reconciliation?.reconciledMedications.length).toBe(1);
  });

  it('supports doctor rejection and clarification request workflows', () => {
    const record: ExternalMedicalRecord = {
      id: 'ext-3',
      recordReference: 'EXT-2026-0003',
      patientId: samplePatientId,
      patientCode: 'PAT-001',
      patientName: 'Aarav Kumar',
      patientDob: '1990-05-12',
      patientGender: 'Male',
      branchId: 'branch-1',
      branchName: 'Main Clinic',
      category: 'Prescription / Medication History',
      sourceOrganization: 'Unknown Clinic',
      facilityType: 'Other',
      documentDate: '2026-05-18',
      uploadDate: '2026-05-19T10:00:00Z',
      uploadedByUid: 'staff-1',
      uploadedByName: 'Receptionist',
      uploadedByRole: 'Receptionist',
      intakeMethod: 'Staff Registration',
      consentMethod: 'In-Person Physical Form',
      fileName: 'blurry_prescription.jpg',
      fileMimeType: 'image/jpeg',
      fileSizeBytes: 1024 * 150,
      storageObjectKey: 'clinics/smartcare/patients/pat-123/external-records/EXT-2026-0003_blurry.jpg',
      storageProvider: 'cloudflare_r2_presigned',
      fileSha256: 'c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4',
      status: 'Received',
      history: [],
      createdAt: '2026-05-19T10:00:00Z',
      createdByUid: 'staff-1',
      updatedAt: '2026-05-19T10:00:00Z',
      updatedByUid: 'staff-1',
    };

    const doctorActor = { uid: 'doc-1', name: 'Dr. Priya Mehta', role: 'Doctor' as const };

    const clarRes = requestClarificationHelper(record, doctorActor, 'Document text is illegible. Please upload a clear scan.');
    expect(clarRes.error).toBeUndefined();
    expect(clarRes.record.status).toBe('Pending Review');
    expect(clarRes.record.clarificationRequest).toContain('illegible');

    const rejRes = rejectExternalRecordHelper(record, doctorActor, 'Document belongs to a different patient name.');
    expect(rejRes.error).toBeUndefined();
    expect(rejRes.record.status).toBe('Rejected');
    expect(rejRes.record.rejectionReason).toBe('Document belongs to a different patient name.');
  });
});
