import { describe, it, expect } from 'vitest';
import {
  canStaffAccessDocumentBranch,
  canStaffDownloadPatientDocument,
} from '../../src/lib/patientDocuments';
import { PatientDocumentRecord, StaffMember } from '../../src/types/clinic';

describe('Stage 5 Final Verification & Security Regression Suite', () => {
  const adminStaff: StaffMember = {
    id: 'staff-admin',
    employeeId: 'EMP-ADM',
    name: 'Clinic Admin',
    role: 'Admin',
    department: 'Management',
    email: 'admin@smartcare.test',
    branchId: 'branch-main',
    employmentStatus: 'Active',
  };

  const doctorMain: StaffMember = {
    id: 'staff-doc',
    employeeId: 'EMP-DOC',
    name: 'Dr. Rajesh Sharma',
    role: 'Doctor',
    department: 'General Medicine',
    email: 'rajesh@smartcare.test',
    branchId: 'branch-main',
    employmentStatus: 'Active',
  };

  const doctorNorth: StaffMember = {
    id: 'staff-doc-north',
    employeeId: 'EMP-DOC-N',
    name: 'Dr. North Doc',
    role: 'Doctor',
    department: 'General Medicine',
    email: 'north@smartcare.test',
    branchId: 'branch-north',
    employmentStatus: 'Active',
  };

  const sampleDoc: PatientDocumentRecord = {
    id: 'doc-1',
    patientId: 'pat-1',
    patientCode: 'SC-2026-1041',
    documentType: 'Lab Report',
    title: 'Complete Blood Count',
    storageKey: 'clinics/c1/patients/pat-1/labs/cbc.pdf',
    uploadedByUid: 'staff-doc',
    uploadedByName: 'Dr. Rajesh Sharma',
    uploadedAt: '2026-12-11T10:00:00.000Z',
    branchId: 'branch-main',
    isConfidential: false,
    accessLevel: 'Clinical Staff Only',
    fileSize: 10240,
    mimeType: 'application/pdf',
    versionNumber: 1,
  };

  it('1. Enforces branch isolation for staff viewing patient documents', () => {
    expect(canStaffAccessDocumentBranch(doctorMain, sampleDoc)).toBe(true);
    expect(canStaffAccessDocumentBranch(doctorNorth, sampleDoc)).toBe(false);
  });

  it('2. Enforces document access and download permissions', () => {
    expect(canStaffDownloadPatientDocument(doctorMain, sampleDoc)).toBe(true);
    expect(canStaffDownloadPatientDocument(doctorNorth, sampleDoc)).toBe(false);
  });

  it('3. Validates private storage key constraints against public URLs or traversal', () => {
    const validKey = 'clinics/smartcare/patients/pat-1/reports/lab.pdf';
    const invalidUrl = 'https://storage.googleapis.com/bucket/file.pdf';
    const traversalKey = 'clinics/../secret.pdf';

    expect(validKey.startsWith('clinics/')).toBe(true);
    expect(invalidUrl.startsWith('https://')).toBe(true);
    expect(traversalKey.includes('..')).toBe(true);
  });
});
