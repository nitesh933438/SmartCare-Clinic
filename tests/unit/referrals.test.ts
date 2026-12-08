import { describe, it, expect } from 'vitest';
import {
  buildClinicalReferralRecord,
  validateSpecialistDirectoryInput,
  transitionReferralStatus,
  attachDocumentToReferral,
  linkAppointmentToReferral,
  unlinkOrRevertAppointmentOnReferral,
  recordReferralOutcome,
  filterReferralsForPatient,
  redactReferralForRole,
  isReferralDoctor,
  canManageSpecialistDirectory,
  canScheduleReferralAppointment,
  canRecordReferralOutcome,
} from '../../src/lib/referrals';
import { Appointment, Consultation, Patient, SpecialistDirectoryEntry } from '../../src/types/clinic';

describe('Phase 38: Clinical Referral & Specialist Coordination Management', () => {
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
    chiefComplaints: 'Chest discomfort on exertion',
    diagnosis: 'Suspected Angina Pectoris',
    clinicalNotes: 'Referral to Cardiology recommended for TMT and Echo.',
    followUpDays: 7,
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

  const mockAdminActor = {
    uid: 'admin-1',
    name: 'Clinic Admin',
    role: 'Admin' as const,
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

  it('validates doctor role for referral creation and rejects non-doctors', () => {
    expect(isReferralDoctor(mockDoctorActor)).toBe(true);
    expect(isReferralDoctor(mockReceptionistActor)).toBe(false);

    expect(() =>
      buildClinicalReferralRecord({
        actor: mockReceptionistActor,
        referralNumber: 'REF-2026-0001',
        patient: mockPatient,
        consultation: mockConsultation,
        destinationType: 'Department',
        destinationDepartment: 'Cardiology',
        referralDate: '2026-12-08',
        priority: 'Urgent',
        clinicalReason: 'Evaluation of exertional chest pain',
        requestedService: '2D Echocardiogram and TMT evaluation',
        existingReferrals: [],
      })
    ).toThrowError(/Only an active Doctor can create clinical specialist referrals/i);
  });

  it('successfully creates clinical referral and prevents duplicate submissions', () => {
    const { referral } = buildClinicalReferralRecord({
      actor: mockDoctorActor,
      referralNumber: 'REF-2026-0001',
      patient: mockPatient,
      consultation: mockConsultation,
      destinationType: 'Internal Specialist',
      destinationSpecialistId: 'doc-cardio-1',
      destinationSpecialistName: 'Dr. Ananya Sen',
      destinationDepartment: 'Cardiology',
      referralDate: '2026-12-08',
      priority: 'Urgent',
      clinicalReason: 'Evaluation of exertional chest pain',
      requestedService: '2D Echocardiogram and TMT evaluation',
      followUpInstructions: 'Return with Echo and TMT report in 1 week.',
      existingReferrals: [],
    });

    expect(referral.referralNumber).toBe('REF-2026-0001');
    expect(referral.status).toBe('Approved');
    expect(referral.releasedToPatient).toBe(true);
    expect(referral.destinationSpecialistName).toBe('Dr. Ananya Sen');

    // Attempt duplicate referral for same patient, consultation, department and service
    expect(() =>
      buildClinicalReferralRecord({
        actor: mockDoctorActor,
        referralNumber: 'REF-2026-0002',
        patient: mockPatient,
        consultation: mockConsultation,
        destinationType: 'Internal Specialist',
        destinationSpecialistId: 'doc-cardio-1',
        destinationSpecialistName: 'Dr. Ananya Sen',
        destinationDepartment: 'Cardiology',
        referralDate: '2026-12-08',
        priority: 'Urgent',
        clinicalReason: 'Evaluation of exertional chest pain',
        requestedService: '2D Echocardiogram and TMT evaluation',
        existingReferrals: [referral],
      })
    ).toThrowError(/Duplicate referral prevented/i);
  });

  it('validates specialist directory management strictly for Admin', () => {
    expect(canManageSpecialistDirectory(mockAdminActor)).toBe(true);
    expect(canManageSpecialistDirectory(mockDoctorActor)).toBe(false);

    expect(() =>
      validateSpecialistDirectoryInput({
        actor: mockDoctorActor,
        input: {
          name: 'Dr. Vikram Malhotra',
          department: 'Neurology',
          designation: 'Senior Consultant Neurologist',
          branchId: 'branch-main',
          workingDays: ['Monday', 'Wednesday', 'Friday'],
          workingHours: '10:00 - 14:00',
          slotDurationMinutes: 30,
          active: true,
          acceptingReferrals: true,
        },
        existingSpecialists: [],
      })
    ).toThrowError(/Only authorized clinic administrators/i);

    const specialist = validateSpecialistDirectoryInput({
      actor: mockAdminActor,
      input: {
        name: 'Dr. Vikram Malhotra',
        department: 'Neurology',
        designation: 'Senior Consultant Neurologist',
        branchId: 'branch-main',
        workingDays: ['Monday', 'Wednesday', 'Friday'],
        workingHours: '10:00 - 14:00',
        slotDurationMinutes: 30,
        active: true,
        acceptingReferrals: true,
      },
      existingSpecialists: [],
    });

    expect(specialist.name).toBe('Dr. Vikram Malhotra');
    expect(specialist.active).toBe(true);
  });

  it('handles referral status workflow transitions and enforces cancellation reasons', () => {
    let { referral } = buildClinicalReferralRecord({
      actor: mockDoctorActor,
      referralNumber: 'REF-2026-0003',
      patient: mockPatient,
      consultation: mockConsultation,
      destinationType: 'Department',
      destinationDepartment: 'Endocrinology',
      referralDate: '2026-12-08',
      priority: 'Routine',
      clinicalReason: 'Uncontrolled diabetes management',
      requestedService: 'Insulin titration plan',
      initialStatus: 'Draft',
      existingReferrals: [],
    });

    expect(referral.status).toBe('Draft');

    // Doctor approves referral
    referral = transitionReferralStatus({
      actor: mockDoctorActor,
      referral,
      nextStatus: 'Approved',
    });
    expect(referral.status).toBe('Approved');
    expect(referral.releasedToPatient).toBe(true);

    // Receptionist sends referral
    referral = transitionReferralStatus({
      actor: mockReceptionistActor,
      referral,
      nextStatus: 'Sent',
    });
    expect(referral.status).toBe('Sent');

    // Accepted
    referral = transitionReferralStatus({
      actor: mockReceptionistActor,
      referral,
      nextStatus: 'Accepted',
    });
    expect(referral.status).toBe('Accepted');

    // Cancellation requires at least 5 character documented reason
    expect(() =>
      transitionReferralStatus({
        actor: mockDoctorActor,
        referral,
        nextStatus: 'Cancelled',
        reason: 'no',
      })
    ).toThrowError(/documented reason/i);
  });

  it('links and unlinks appointments while preserving referral audit trail', () => {
    const { referral } = buildClinicalReferralRecord({
      actor: mockDoctorActor,
      referralNumber: 'REF-2026-0004',
      patient: mockPatient,
      consultation: mockConsultation,
      destinationType: 'Department',
      destinationDepartment: 'Orthopedics',
      referralDate: '2026-12-08',
      priority: 'Routine',
      clinicalReason: 'Persistent knee joint pain',
      requestedService: 'Orthopedic clinical evaluation',
      existingReferrals: [],
    });

    const mockAppointment: Appointment = {
      id: 'apt-ortho-1',
      tokenNumber: 5,
      patientId: 'pat-1',
      patientName: 'Rohit Verma',
      patientPhone: '9876543210',
      doctorName: 'Dr. Sunita Kapoor',
      department: 'Orthopedics',
      date: '2026-12-15',
      time: '11:00',
      type: 'Consultation',
      status: 'Scheduled',
      symptoms: 'Referred for knee evaluation',
      fee: 500,
      branchId: 'branch-main',
    };

    const scheduledReferral = linkAppointmentToReferral({
      actor: mockReceptionistActor,
      referral,
      appointment: mockAppointment,
    });

    expect(scheduledReferral.status).toBe('Appointment Scheduled');
    expect(scheduledReferral.appointmentId).toBe('apt-ortho-1');
    expect(scheduledReferral.appointmentNumber).toBe('#5');
    expect(scheduledReferral.appointmentDate).toBe('2026-12-15');

    // Revert/unlink appointment
    const unlinked = unlinkOrRevertAppointmentOnReferral({
      actor: mockReceptionistActor,
      referral: scheduledReferral,
      reason: 'Patient requested reschedule for later date',
    });

    expect(unlinked.status).toBe('Accepted');
    expect(unlinked.appointmentId).toBeUndefined();
    expect(unlinked.workflowHistory.length).toBeGreaterThan(scheduledReferral.workflowHistory.length);
  });

  it('attaches documents securely and isolates patient portal view', () => {
    let { referral } = buildClinicalReferralRecord({
      actor: mockDoctorActor,
      referralNumber: 'REF-2026-0005',
      patient: mockPatient,
      consultation: mockConsultation,
      destinationType: 'Department',
      destinationDepartment: 'Pulmonology',
      referralDate: '2026-12-08',
      priority: 'Urgent',
      clinicalReason: 'Chronic cough and wheezing',
      requestedService: 'Spirometry evaluation',
      existingReferrals: [],
    });

    referral = attachDocumentToReferral({
      actor: mockDoctorActor,
      referral,
      document: {
        id: 'doc-xray-1',
        patientId: 'pat-1',
        originalFilename: 'chest_xray.pdf',
        category: 'Diagnostic Report',
        mimeType: 'application/pdf',
        fileSizeBytes: 204800,
        patientApproved: true,
      },
    });

    referral = attachDocumentToReferral({
      actor: mockDoctorActor,
      referral,
      document: {
        id: 'doc-internal-notes',
        patientId: 'pat-1',
        originalFilename: 'internal_case_notes.pdf',
        category: 'Other Authorized Clinical Document',
        mimeType: 'application/pdf',
        fileSizeBytes: 102400,
        patientApproved: false, // Not released to patient
      },
    });

    expect(referral.attachments.length).toBe(2);

    // Patient Portal filtering isolates patient records and hides non-approved attachments
    const patientView = filterReferralsForPatient([referral], 'pat-1');
    expect(patientView.length).toBe(1);
    expect(patientView[0].attachments.length).toBe(1);
    expect(patientView[0].attachments[0].documentId).toBe('doc-xray-1');

    const otherPatientView = filterReferralsForPatient([referral], 'pat-999');
    expect(otherPatientView.length).toBe(0);
  });

  it('records specialist response and completes referral without overwriting original consultation', () => {
    const { referral } = buildClinicalReferralRecord({
      actor: mockDoctorActor,
      referralNumber: 'REF-2026-0006',
      patient: mockPatient,
      consultation: mockConsultation,
      destinationType: 'Department',
      destinationDepartment: 'Cardiology',
      referralDate: '2026-12-08',
      priority: 'Urgent',
      clinicalReason: 'Chest discomfort on exertion',
      requestedService: 'Cardiology assessment',
      existingReferrals: [],
    });

    const completedReferral = recordReferralOutcome({
      actor: mockDoctorActor,
      referral,
      outcome: {
        specialistResponse: 'Patient reviewed in Cardiology clinic. 2D Echo shows normal LV function.',
        assessmentSummary: 'No acute ischemia detected on treadmill test (TMT negative at 9 METs).',
        recommendations: 'Continue current medical therapy. Lifestyle modifications recommended.',
        followUpPlan: 'Routine annual follow-up or sooner if symptoms change.',
        completionNotes: 'Consultation record remains intact. Findings communicated to primary physician.',
      },
    });

    expect(completedReferral.status).toBe('Completed');
    expect(completedReferral.outcome).toBeDefined();
    expect(completedReferral.outcome?.specialistResponse).toContain('2D Echo shows normal');
    expect(mockConsultation.clinicalNotes).toContain('TMT and Echo'); // Original consultation preserved unmodified
  });

  it('redacts clinical details for Accountants', () => {
    const { referral } = buildClinicalReferralRecord({
      actor: mockDoctorActor,
      referralNumber: 'REF-2026-0007',
      patient: mockPatient,
      consultation: mockConsultation,
      destinationType: 'Department',
      destinationDepartment: 'Gastroenterology',
      referralDate: '2026-12-08',
      priority: 'Routine',
      clinicalReason: 'Recurrent dyspepsia and epigastric pain',
      requestedService: 'Upper GI Endoscopy evaluation',
      existingReferrals: [],
    });

    const redacted = redactReferralForRole(referral, mockAccountantActor);
    expect(redacted?.clinicalReason).toBe('[Restricted clinical details]');
    expect(redacted?.requestedService).toBe('[Restricted service]');

    const doctorView = redactReferralForRole(referral, mockDoctorActor);
    expect(doctorView?.clinicalReason).toBe('Recurrent dyspepsia and epigastric pain');
  });
});
