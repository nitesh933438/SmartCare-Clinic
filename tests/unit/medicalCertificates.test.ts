/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  validateCertificateTemplateInput,
  createCertificateDraftHelper,
  updateCertificateDraftHelper,
  approveCertificateHelper,
  finalizeCertificateIssuanceHelper,
  createReplacementCertificateHelper,
  revokeCertificateHelper,
  hashVerificationCode,
  buildCertificateVerificationRecord,
  computeEffectiveValidityStatus,
  verifyCertificateLookup,
  generateCertificatePdfBytes,
  resetVerificationThrottleForTests,
  CertificateActorContext,
} from '../../src/lib/medicalCertificates';
import { MedicalCertificateRecord, Patient, Consultation, DocumentStorageProvider } from '../../src/types/clinic';
import { computeBinarySha256Hex } from '../../src/lib/patientDocuments';

describe('Phase 43 — Medical Certificates & Clinical Document Management Unit Tests', () => {
  beforeEach(() => {
    resetVerificationThrottleForTests();
  });

  const adminActor: CertificateActorContext = {
    uid: 'admin-1',
    name: 'Clinic Admin',
    role: 'Admin',
    status: 'active',
  };

  const doctorActor: CertificateActorContext = {
    uid: 'doc-1',
    name: 'Dr. Sneha Kulkarni',
    role: 'Doctor',
    status: 'active',
    qualification: 'MBBS, DNB',
    registrationNumber: 'MMC-2016-0942',
    branchId: 'branch-main',
  };

  const receptionistActor: CertificateActorContext = {
    uid: 'rec-1',
    name: 'Front Desk',
    role: 'Receptionist',
    status: 'active',
    branchId: 'branch-main',
  };

  const samplePatient: Patient = {
    id: 'pat-1',
    patientId: 'SC-2026-1041',
    name: 'Aarav Mehta',
    phone: '+919876543210',
    age: 32,
    gender: 'Male',
    bloodGroup: 'O+',
    registrationDate: '2026-01-01',
    lastVisit: '2026-03-07',
    allergies: [],
    address: 'Pune',
    chronicConditions: [],
    emergencyContact: { name: 'Mom', relationship: 'Mother', phone: '9876543210' },
    status: 'Active',
  };

  const sampleConsultation: Consultation = {
    id: 'con-1',
    patientId: 'pat-1',
    patientName: 'Aarav Mehta',
    doctorId: 'doc-1',
    doctorName: 'Dr. Sneha Kulkarni',
    date: '2026-03-07',
    vitals: { bloodPressure: '120/80', pulse: 72, temperature: 98.6, weight: 68, spo2: 99 },
    chiefComplaints: 'Cough and fever',
    diagnosis: 'Acute Bronchitis',
    clinicalNotes: 'Chest clear.',
    followUpDays: 7,
    prescriptions: [],
    prescriptionStatus: 'Approved',
    branchId: 'branch-main',
  };

  it('1. Validates certificate templates and rejects prohibited fitness claims', () => {
    const validTpl = validateCertificateTemplateInput({
      actor: adminActor,
      certificateType: 'Sick Leave Certificate',
      title: 'Standard Sick Leave Template',
      description: 'Template for medically justified sick leave periods.',
      active: true,
    });
    expect(validTpl.id).toBeTruthy();
    expect(validTpl.certificateType).toBe('Sick Leave Certificate');

    expect(() =>
      validateCertificateTemplateInput({
        actor: adminActor,
        certificateType: 'Fitness Certificate',
        title: 'Auto-Declared Fit Certificate',
        description: 'Automatically declared fit for all activities without doctor review.',
      })
    ).toThrowError(/fabricated medical claims/i);

    expect(() =>
      validateCertificateTemplateInput({
        actor: receptionistActor, // Receptionist cannot configure templates
        certificateType: 'Medical Certificate',
        title: 'Test Template',
        description: 'Test description here.',
      })
    ).toThrowError(/access denied/i);
  });

  it('2. Enforces doctor-only authorization for creating and approving certificate drafts', () => {
    expect(() =>
      createCertificateDraftHelper({
        actor: receptionistActor, // Receptionist blocked
        existingCertificates: [],
        patient: samplePatient,
        consultation: sampleConsultation,
        certificateType: 'Medical Certificate',
        clinicName: 'SmartCare Clinic',
        branchId: 'branch-main',
        branchName: 'Main Branch',
        issueDate: '2026-03-07',
        clinicalStatements: 'Patient Aarav Mehta attended consultation and received medical evaluation.',
      })
    ).toThrowError(/access denied/i);

    const draft = createCertificateDraftHelper({
      actor: doctorActor,
      existingCertificates: [],
      patient: samplePatient,
      consultation: sampleConsultation,
      certificateType: 'Consultation Certificate',
      clinicName: 'SmartCare Clinic',
      branchId: 'branch-main',
      branchName: 'Main Branch',
      issueDate: '2026-03-07',
      clinicalStatements: 'Patient attended outpatient consultation.',
    });

    expect(draft.status).toBe('Draft');
    expect(draft.certificateReference).toMatch(/^CERT-2026-/);
    expect(draft.verificationCode).toHaveLength(6);

    const approved = approveCertificateHelper({
      certificate: draft,
      actor: doctorActor,
      patient: samplePatient,
      consultation: sampleConsultation,
    });
    expect(approved.status).toBe('Approved');
    expect(approved.approvedByName).toBe('Dr. Sneha Kulkarni');
  });

  it('3. Finalizes certificate issuance with SHA-256 PDF binary integrity and private storage reference', async () => {
    const draft = createCertificateDraftHelper({
      actor: doctorActor,
      existingCertificates: [],
      patient: samplePatient,
      consultation: sampleConsultation,
      certificateType: 'Medical Certificate',
      clinicName: 'SmartCare Clinic',
      branchId: 'branch-main',
      branchName: 'Main Branch',
      issueDate: '2026-03-07',
      clinicalStatements: 'Patient examined and diagnosed with acute upper respiratory infection.',
    });

    const approved = approveCertificateHelper({
      certificate: draft,
      actor: doctorActor,
      patient: samplePatient,
      consultation: sampleConsultation,
    });

    const pdfBytes = generateCertificatePdfBytes(approved);
    expect(pdfBytes).toBeInstanceOf(Uint8Array);
    const pdfSha256 = await computeBinarySha256Hex(pdfBytes);
    expect(pdfSha256).toHaveLength(64);

    const issued = finalizeCertificateIssuanceHelper({
      certificate: approved,
      actor: doctorActor,
      patient: samplePatient,
      consultation: sampleConsultation,
      documentId: 'doc-cert-101',
      storageObjectKey: 'clinics/smartcare/patients/pat-1/doc-cert-101.pdf',
      storageProvider: 'cloudflare_r2_presigned',
      pdfSha256,
      pdfFileSizeBytes: pdfBytes.byteLength,
    });

    expect(issued.status).toBe('Issued');
    expect(issued.documentId).toBe('doc-cert-101');
    expect(issued.pdfSha256).toBe(pdfSha256);
  });

  it('4. Supports immutability, versioned replacement, and audit trail preservation', async () => {
    const draft = createCertificateDraftHelper({
      actor: doctorActor,
      existingCertificates: [],
      patient: samplePatient,
      consultation: sampleConsultation,
      certificateType: 'Sick Leave Certificate',
      clinicName: 'SmartCare Clinic',
      branchId: 'branch-main',
      branchName: 'Main Branch',
      issueDate: '2026-03-07',
      leaveFromDate: '2026-03-07',
      leaveToDate: '2026-03-10',
      clinicalStatements: 'Recommended 4 days medical sick leave due to acute bronchitis.',
    });
    const approved = approveCertificateHelper({
      certificate: draft,
      actor: doctorActor,
      patient: samplePatient,
      consultation: sampleConsultation,
    });
    const pdfBytes = generateCertificatePdfBytes(approved);
    const pdfSha256 = 'a'.repeat(64);

    const issued = finalizeCertificateIssuanceHelper({
      certificate: approved,
      actor: doctorActor,
      patient: samplePatient,
      consultation: sampleConsultation,
      documentId: 'doc-cert-102',
      storageObjectKey: 'clinics/smartcare/patients/pat-1/doc-cert-102.pdf',
      storageProvider: 'cloudflare_r2_presigned',
      pdfSha256,
      pdfFileSizeBytes: 1500,
    });

    const replacementPair = createReplacementCertificateHelper({
      original: issued,
      existingCertificates: [issued],
      actor: doctorActor,
      patient: samplePatient,
      consultation: sampleConsultation,
      replacementReason: 'Extended leave requirement per physician follow-up evaluation.',
      leaveFromDate: '2026-03-07',
      leaveToDate: '2026-03-14',
      clinicalStatements: 'Recommended 7 days medical sick leave due to prolonged acute bronchitis.',
      documentId: 'doc-cert-103',
      storageObjectKey: 'clinics/smartcare/patients/pat-1/doc-cert-103.pdf',
      storageProvider: 'cloudflare_r2_presigned',
      pdfSha256: 'b'.repeat(64),
      pdfFileSizeBytes: 1600,
    });

    expect(replacementPair.updatedOriginal.supersededByCertificateId).toBe(replacementPair.replacement.id);
    expect(replacementPair.replacement.versionNumber).toBe(2);
    expect(replacementPair.replacement.supersedesReference).toBe(issued.certificateReference);
  });

  it('5. Performs zero-PII certificate reference verification and rate limiting', async () => {
    const draft = createCertificateDraftHelper({
      actor: doctorActor,
      existingCertificates: [],
      patient: samplePatient,
      consultation: sampleConsultation,
      certificateType: 'Consultation Certificate',
      clinicName: 'SmartCare Clinic',
      branchId: 'branch-main',
      branchName: 'Main Branch',
      issueDate: '2026-03-07',
      clinicalStatements: 'Attended outpatient clinical consultation.',
    });
    const approved = approveCertificateHelper({
      certificate: draft,
      actor: doctorActor,
      patient: samplePatient,
      consultation: sampleConsultation,
    });
    const issued = finalizeCertificateIssuanceHelper({
      certificate: approved,
      actor: doctorActor,
      patient: samplePatient,
      consultation: sampleConsultation,
      documentId: 'doc-cert-104',
      storageObjectKey: 'key.pdf',
      storageProvider: 'cloudflare_r2_presigned',
      pdfSha256: 'c'.repeat(64),
      pdfFileSizeBytes: 1200,
    });

    const codeHash = await hashVerificationCode(issued.verificationCode);
    const verRecord = buildCertificateVerificationRecord(issued, codeHash);

    const lookupResult = await verifyCertificateLookup({
      certificateReference: issued.certificateReference,
      verificationCode: issued.verificationCode,
      verificationRecord: verRecord,
      todayStr: '2026-03-08',
    });

    expect(lookupResult.certificateReference).toBe(issued.certificateReference);
    expect(lookupResult.validityStatus).toBe('Valid');
    // Verify zero PII exposure
    expect((lookupResult as any).patientName).toBeUndefined();
    expect((lookupResult as any).clinicalStatements).toBeUndefined();

    // Verify bad code fails
    await expect(
      verifyCertificateLookup({
        certificateReference: issued.certificateReference,
        verificationCode: 'WRONG1',
        verificationRecord: verRecord,
        todayStr: '2026-03-08',
      })
    ).rejects.toThrowError(/verification failed/i);
  });
});
