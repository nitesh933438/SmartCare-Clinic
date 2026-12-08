/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import {
  buildClinicalCarePlanRecord,
  transitionCarePlanStatus,
  addCarePlanProgressUpdate,
  amendCarePlanRecord,
  filterCarePlansForPatient,
  redactCarePlanForRole,
  isCarePlanDoctor,
  canManageCarePlans,
  canRecordCarePlanProgress,
} from '../../src/lib/carePlans';
import { Consultation, Patient } from '../../src/types/clinic';

describe('Phase 39: Clinical Care Plans & Treatment Plan Management', () => {
  const mockPatient: Patient = {
    id: 'pat-1',
    patientId: 'SC-2026-0001',
    name: 'Rohit Verma',
    phone: '9876543210',
    age: 45,
    gender: 'Male',
    bloodGroup: 'O+',
    registrationDate: '2026-01-01',
    lastVisit: '2026-01-01',
    allergies: ['Penicillin'],
    address: 'Delhi',
    emergencyContact: { name: 'Sunita', relationship: 'Spouse', phone: '9876543211' },
    status: 'Active',
  };

  const mockConsultation: Consultation = {
    id: 'cons-1',
    patientId: 'pat-1',
    patientName: 'Rohit Verma',
    doctorName: 'Dr. Ramesh Kumar',
    doctorId: 'doc-1',
    date: '2026-12-08',
    vitals: { bloodPressure: '130/80', pulse: 74, temperature: 98.6, weight: 70, spo2: 98 },
    chiefComplaints: 'Type 2 Diabetes and Hypertension follow-up',
    diagnosis: 'Type 2 Diabetes Mellitus with controlled blood sugar',
    clinicalNotes: 'Initiate structured lifestyle and glycemic care plan.',
    followUpDays: 30,
    prescriptions: [],
    branchId: 'branch-main',
  };

  const mockDoctorActor = {
    uid: 'doc-1',
    name: 'Dr. Ramesh Kumar',
    role: 'Doctor' as const,
    status: 'active' as const,
    branchId: 'branch-main',
  };

  const mockReceptionistActor = {
    uid: 'rec-1',
    name: 'Suman Roy',
    role: 'Receptionist' as const,
    status: 'active' as const,
    branchId: 'branch-main',
  };

  const mockAccountantActor = {
    uid: 'acc-1',
    name: 'Finance Manager',
    role: 'Accountant' as const,
    status: 'active' as const,
    branchId: 'branch-main',
  };

  it('validates doctor role for care plan creation and rejects non-doctors', () => {
    expect(isCarePlanDoctor(mockDoctorActor)).toBe(true);
    expect(isCarePlanDoctor(mockReceptionistActor)).toBe(false);

    expect(() =>
      buildClinicalCarePlanRecord({
        actor: mockReceptionistActor,
        carePlanNumber: 'CP-2026-0001',
        patient: mockPatient,
        consultation: mockConsultation,
        creationDate: '2026-12-08',
        plannedReviewDate: '2026-12-30',
        objectives: [{ title: 'Glycemic Control', description: 'Maintain fasting blood glucose < 110 mg/dL', status: 'Pending' }],
        careInstructions: 'Check blood glucose every morning before breakfast and record in log.',
        lifestyleGuidance: 'Walk 30 minutes daily and reduce refined carbohydrates.',
        existingCarePlans: [],
      })
    ).toThrowError(/Only an active Doctor can create or prescribe clinical care plans/i);
  });

  it('successfully creates clinical care plan and prevents duplicate active plans', () => {
    const { carePlan } = buildClinicalCarePlanRecord({
      actor: mockDoctorActor,
      carePlanNumber: 'CP-2026-0001',
      patient: mockPatient,
      consultation: mockConsultation,
      creationDate: '2026-12-08',
      plannedReviewDate: '2026-12-30',
      objectives: [{ title: 'Glycemic Control', description: 'Maintain fasting blood glucose < 110 mg/dL', status: 'Pending' }],
      careInstructions: 'Check blood glucose every morning before breakfast and record in log.',
      lifestyleGuidance: 'Walk 30 minutes daily and reduce refined carbohydrates.',
      existingCarePlans: [],
    });

    expect(carePlan.carePlanNumber).toBe('CP-2026-0001');
    expect(carePlan.status).toBe('Active');
    expect(carePlan.objectives.length).toBe(1);
    expect(carePlan.versionHistory.length).toBe(1);

    // Attempt duplicate active care plan for same patient consultation
    expect(() =>
      buildClinicalCarePlanRecord({
        actor: mockDoctorActor,
        carePlanNumber: 'CP-2026-0002',
        patient: mockPatient,
        consultation: mockConsultation,
        creationDate: '2026-12-08',
        plannedReviewDate: '2026-12-30',
        objectives: [{ title: 'Duplicate Objective', description: 'Test duplicate block', status: 'Pending' }],
        careInstructions: 'Duplicate instructions checking.',
        lifestyleGuidance: 'Duplicate lifestyle guidance.',
        existingCarePlans: [carePlan],
      })
    ).toThrowError(/already exists for this patient consultation/i);
  });

  it('handles care plan status lifecycle transitions and enforces cancellation reasons', () => {
    let { carePlan } = buildClinicalCarePlanRecord({
      actor: mockDoctorActor,
      carePlanNumber: 'CP-2026-0003',
      patient: mockPatient,
      consultation: mockConsultation,
      creationDate: '2026-12-08',
      plannedReviewDate: '2026-12-30',
      objectives: [{ title: 'Hypertension Management', description: 'BP target < 130/80', status: 'Pending' }],
      careInstructions: 'Take prescribed antihypertensive medication daily at bedtime.',
      lifestyleGuidance: 'Low sodium diet.',
      initialStatus: 'Draft',
      existingCarePlans: [],
    });

    expect(carePlan.status).toBe('Draft');

    // Doctor activates care plan
    carePlan = transitionCarePlanStatus({
      actor: mockDoctorActor,
      carePlan,
      nextStatus: 'Active',
      notes: 'Plan approved and activated by doctor.',
    });
    expect(carePlan.status).toBe('Active');
    expect(carePlan.versionHistory.length).toBe(2);

    // Cancellation requires at least 5 character documented reason
    expect(() =>
      transitionCarePlanStatus({
        actor: mockDoctorActor,
        carePlan,
        nextStatus: 'Cancelled',
        reason: 'bad',
      })
    ).toThrowError(/documented reason/i);

    carePlan = transitionCarePlanStatus({
      actor: mockDoctorActor,
      carePlan,
      nextStatus: 'Cancelled',
      reason: 'Patient transferred to another hospital network',
    });
    expect(carePlan.status).toBe('Cancelled');
    expect(carePlan.cancellationReason).toContain('transferred');
  });

  it('records progress updates and verifies doctor approval flag', () => {
    const { carePlan } = buildClinicalCarePlanRecord({
      actor: mockDoctorActor,
      carePlanNumber: 'CP-2026-0004',
      patient: mockPatient,
      consultation: mockConsultation,
      creationDate: '2026-12-08',
      plannedReviewDate: '2026-12-30',
      objectives: [{ title: 'Weight Management', description: 'Lose 2kg in 4 weeks', status: 'In Progress' }],
      careInstructions: 'Adhere to caloric deficit diet and aerobic workouts.',
      lifestyleGuidance: 'Stay hydrated.',
      existingCarePlans: [],
    });

    const updated = addCarePlanProgressUpdate({
      actor: mockReceptionistActor,
      carePlan,
      goalProgressSummary: 'Patient attended review clinic; lost 0.8 kg.',
      completionStatus: 'Satisfactory',
      reviewNotes: 'Patient compliant with dietary goals.',
    });

    expect(updated.progressUpdates.length).toBe(1);
    expect(updated.progressUpdates[0].completionStatus).toBe('Satisfactory');
    expect(updated.progressUpdates[0].doctorApproved).toBe(false); // Receptionist entry unapproved by doctor yet

    const docApproved = addCarePlanProgressUpdate({
      actor: mockDoctorActor,
      carePlan: updated,
      goalProgressSummary: 'Doctor reviewed weight log and endorsed progress.',
      completionStatus: 'Goal Achieved',
      reviewNotes: 'Excellent response to dietary counseling.',
    });

    expect(docApproved.progressUpdates.length).toBe(2);
    expect(docApproved.progressUpdates[1].doctorApproved).toBe(true);
  });

  it('amends care plan instructions with version control history', () => {
    const { carePlan } = buildClinicalCarePlanRecord({
      actor: mockDoctorActor,
      carePlanNumber: 'CP-2026-0005',
      patient: mockPatient,
      consultation: mockConsultation,
      creationDate: '2026-12-08',
      plannedReviewDate: '2026-12-30',
      objectives: [{ title: 'Lipid Control', description: 'Reduce LDL cholesterol', status: 'Pending' }],
      careInstructions: 'Initial instructions.',
      lifestyleGuidance: 'Initial lifestyle.',
      existingCarePlans: [],
    });

    expect(carePlan.versionHistory.length).toBe(1);

    expect(() =>
      amendCarePlanRecord({
        actor: mockDoctorActor,
        carePlan,
        updates: { careInstructions: 'Updated instructions.' },
        changeReason: 'bad',
      })
    ).toThrowError(/documented reason/i);

    const amended = amendCarePlanRecord({
      actor: mockDoctorActor,
      carePlan,
      updates: { careInstructions: 'Updated instructions with statin guidance.' },
      changeReason: 'Revised dosage instructions per lipid panel review',
    });

    expect(amended.careInstructions).toContain('statin guidance');
    expect(amended.versionHistory.length).toBe(2);
    expect(amended.versionHistory[1].changeReason).toContain('lipid panel review');
  });

  it('filters care plans for patient portal and redacts for accountant', () => {
    const { carePlan } = buildClinicalCarePlanRecord({
      actor: mockDoctorActor,
      carePlanNumber: 'CP-2026-0006',
      patient: mockPatient,
      consultation: mockConsultation,
      creationDate: '2026-12-08',
      plannedReviewDate: '2026-12-30',
      objectives: [{ title: 'Asthma Control', description: 'No nocturnal awakenings', status: 'In Progress' }],
      careInstructions: 'Use MDI inhaler as directed.',
      lifestyleGuidance: 'Avoid dust and pollen triggers.',
      existingCarePlans: [],
    });

    const patientView = filterCarePlansForPatient([carePlan], 'pat-1');
    expect(patientView.length).toBe(1);

    const otherPatientView = filterCarePlansForPatient([carePlan], 'pat-999');
    expect(otherPatientView.length).toBe(0);

    const redacted = redactCarePlanForRole(carePlan, mockAccountantActor);
    expect(redacted?.careInstructions).toContain('Restricted');
    expect(redacted?.objectives.length).toBe(0);

    const doctorView = redactCarePlanForRole(carePlan, mockDoctorActor);
    expect(doctorView?.careInstructions).toContain('MDI inhaler');
  });
});
