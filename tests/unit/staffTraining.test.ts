/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import {
  createOrUpdateStaffTraining,
  assignStaffTrainingCourse,
  assignStaffTrainingRecord,
  recordTrainingAttendanceAndCompletion,
  recordStaffCompetencyAssessment,
  issueInternalTrainingCertificate,
  acknowledgeStaffTrainingPolicy,
  computeStaffTrainingDashboardSummary,
  assertNoPiiOrSecretsInTrainingText,
  STAFF_TRAINING_DISCLOSURES,
} from '../../src/lib/staffTraining';
import { StaffTrainingRecord, StaffTrainingAssignmentRecord, StaffCompetencyRecord, InternalTrainingCertificateRecord } from '../../src/types/clinic';

describe('Phase 84: Staff Training, Competency & Professional Development Management', () => {
  const mockActor = {
    uid: 'user-admin',
    name: 'Clinic Admin',
    role: 'Admin' as const,
    status: 'active',
    branchId: 'branch-main',
    department: 'Management',
  };

  it('rejects PII and secrets in training text fields', () => {
    expect(() => assertNoPiiOrSecretsInTrainingText('Patient John Doe phone 9876543210')).toThrowError(/Privacy safeguard/);
    expect(() => assertNoPiiOrSecretsInTrainingText('API password secretkey123')).toThrowError(/Security safeguard/);
    expect(assertNoPiiOrSecretsInTrainingText('Safe sterile autoclave operating instructions')).toBe('Safe sterile autoclave operating instructions');
  });

  it('creates and updates staff training records', () => {
    const course = createOrUpdateStaffTraining({
      title: 'Infection Prevention & Sterilization',
      description: 'Handling surgical instruments and autoclave spore testing.',
      category: 'Infection Prevention',
      learningObjectives: ['Spore test monthly.', 'Autoclave 121C.'],
      department: 'Central Sterile',
      branchId: 'branch-main',
      trainerUid: 'user-admin',
      trainerName: 'Clinic Admin',
      scheduledDate: '2026-12-20',
      completionDeadline: '2026-12-30',
      actor: mockActor,
    });

    expect(course.id).toBeDefined();
    expect(course.trainingCode).toMatch(/^TRN-\d{4}-\d+$/);
    expect(course.status).toBe('Scheduled');

    const updated = createOrUpdateStaffTraining({
      existing: course,
      title: 'Updated Infection Prevention & Sterilization',
      description: course.description,
      category: course.category,
      learningObjectives: course.learningObjectives,
      department: course.department,
      branchId: course.branchId,
      trainerUid: course.trainerUid,
      trainerName: course.trainerName,
      scheduledDate: course.scheduledDate,
      completionDeadline: course.completionDeadline,
      status: 'In Progress',
      actor: mockActor,
    });
    expect(updated.title).toBe('Updated Infection Prevention & Sterilization');
    expect(updated.status).toBe('In Progress');
  });

  it('assigns training and handles policy acknowledgment', () => {
    const course = createOrUpdateStaffTraining({
      title: 'Patient Safety & Handover',
      description: 'SBAR handover protocol.',
      category: 'Patient Safety',
      learningObjectives: ['Master SBAR.'],
      department: 'Nursing',
      branchId: 'branch-main',
      trainerUid: 'user-01',
      trainerName: 'Dr. Rajesh',
      scheduledDate: '2026-12-15',
      completionDeadline: '2026-12-25',
      actor: mockActor,
    });

    const assignment = assignStaffTrainingCourse({
      course,
      staffUid: 'user-nurse-1',
      staffName: 'Nurse Mary',
      staffRole: 'Pharmacist',
      branchId: 'branch-main',
      department: 'Nursing',
      completionDeadline: '2026-12-25',
      policyAcknowledgementRequired: true,
      actor: mockActor,
    });

    expect(assignment.status).toBe('Assigned');

    const acked = acknowledgeStaffTrainingPolicy(assignment);
    expect(acked).toBeDefined();

    const completed = recordTrainingAttendanceAndCompletion({
      assignment: acked,
      attended: true,
      completed: true,
      trainerNotes: 'Demonstrated complete understanding of SBAR.',
      actor: mockActor,
    });
    expect(completed.status).toBe('Completed');
    expect(completed.completedAt).toBeDefined();
  });

  it('records human competency assessments with strict assessor guard', () => {
    const competency = recordStaffCompetencyAssessment({
      title: 'Aseptic Technique',
      relatedJobRole: 'Pharmacist',
      assessmentCriteria: ['Glove donning'],
      assessmentMethod: 'Observation',
      staffUid: 'user-nurse-1',
      staffName: 'Nurse Mary',
      department: 'Nursing',
      branchId: 'branch-main',
      result: 'Competent',
      feedback: 'Verified practical handover session.',
      actor: mockActor,
    });

    expect(competency.result).toBe('Competent');
    expect(competency.assessorUid).toBe('user-admin');
  });

  it('issues internal training certificates with disclaimer notice', () => {
    const course = createOrUpdateStaffTraining({
      title: 'Infection Control',
      description: 'Sterilization protocols.',
      category: 'Infection Prevention',
      learningObjectives: ['Hand hygiene'],
      department: 'Pharmacy',
      branchId: 'branch-main',
      trainerUid: 'user-admin',
      trainerName: 'Admin',
      scheduledDate: '2026-12-01',
      completionDeadline: '2026-12-10',
      actor: mockActor,
    });

    const cert = issueInternalTrainingCertificate({
      staffUid: 'user-nurse-1',
      staffName: 'Nurse Mary',
      staffRole: 'Pharmacist',
      department: 'Nursing',
      branchId: 'branch-main',
      training: course,
      validityMonths: 12,
      actor: mockActor,
    });

    expect(cert.certificateCode).toMatch(/^CRT-\d{4}-\d+$/);
    expect(cert.status).toBe('Active');
    expect(cert.certificateDisclaimer).toContain(STAFF_TRAINING_DISCLOSURES.internalCertificateNotice);
  });

  it('computes dashboard summary metrics accurately', () => {
    const course = createOrUpdateStaffTraining({
      title: 'Course 1',
      description: 'Desc 1',
      category: 'Patient Safety',
      learningObjectives: ['Obj 1'],
      department: 'Clinical',
      branchId: 'branch-main',
      trainerUid: 'user-admin',
      trainerName: 'Admin',
      scheduledDate: '2026-12-01',
      completionDeadline: '2026-12-10',
      actor: mockActor,
    });

    const assignment = assignStaffTrainingRecord({
      training: course,
      staffUid: 'user-nurse-1',
      staffName: 'Nurse Mary',
      staffRole: 'Pharmacist',
      department: 'Clinical',
      branchId: 'branch-main',
      actor: mockActor,
    });

    const completedAssignment = recordTrainingAttendanceAndCompletion({
      assignment,
      attended: true,
      completed: true,
      actor: mockActor,
    });

    const summary = computeStaffTrainingDashboardSummary({
      branchScope: 'branch-main',
      branches: [],
      trainings: [course],
      assignments: [completedAssignment],
      competencies: [],
      certificates: [],
    });

    expect(summary.totalTrainingsCount).toBe(1);
    expect(summary.totalAssignmentsCount).toBe(1);
    expect(summary.completedAssignmentsCount).toBe(1);
  });
});
