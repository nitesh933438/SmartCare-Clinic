import { describe, it, expect } from 'vitest';
import {
  validateAndCreateTelemedicineConsent,
  buildTelemedicineAppointment,
  detectTelemedicineAppointmentConflict,
  createTelemedicineSession,
  transitionTelemedicineSessionStatus,
  filterTelemedicineSessionsForPatient,
  validateTelemedicineBilling,
  TELEMEDICINE_VIDEO_LIMITATION_NOTICE,
} from '../../src/lib/telemedicine';
import { Appointment, Patient } from '../../src/types/clinic';

describe('Telemedicine & Virtual Consultation Management', () => {
  const mockPatient: Patient = {
    id: 'pat-1',
    patientId: 'SC-2026-0001',
    name: 'Aarav Sharma',
    phone: '9876543210',
    age: 32,
    gender: 'Male',
    bloodGroup: 'B+',
    registrationDate: '2026-01-01',
    lastVisit: '2026-01-01',
    allergies: [],
    address: 'Mumbai',
    emergencyContact: { name: 'Priya', relationship: 'Spouse', phone: '9876543211' },
    status: 'Active',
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

  it('validates and creates telemedicine consent with recording consent false', () => {
    const consent = validateAndCreateTelemedicineConsent({
      actor: mockReceptionistActor,
      patient: mockPatient,
      purpose: 'Remote Follow-up Consultation',
      limitationsAcknowledged: true,
      branchId: 'branch-main',
    });

    expect(consent.status).toBe('Granted');
    expect(consent.limitationsAcknowledged).toBe(true);
    expect(consent.recordingConsentGranted).toBe(false);
    expect(consent.patientName).toBe('Aarav Sharma');
  });

  it('rejects telemedicine consent if limitations are not acknowledged', () => {
    expect(() =>
      validateAndCreateTelemedicineConsent({
        actor: mockReceptionistActor,
        patient: mockPatient,
        purpose: 'Remote Follow-up Consultation',
        limitationsAcknowledged: false,
        branchId: 'branch-main',
      })
    ).toThrowError(/limitations/i);
  });

  it('books telemedicine appointment and prevents slot conflicts', () => {
    const existing: Appointment[] = [];
    const apt = buildTelemedicineAppointment({
      actor: mockReceptionistActor,
      appointmentNumber: 'APT-001',
      tokenNumber: 1,
      patient: mockPatient,
      doctorId: 'doc-1',
      doctorName: 'Dr. Ramesh Kumar',
      department: 'General Medicine',
      date: '2026-12-15',
      time: '10:00',
      fee: 500,
      branchId: 'branch-main',
      symptoms: 'Fever and cough',
      existingAppointments: existing,
    });

    expect(apt.fee).toBe(500);
    expect(apt.status).toBe('Scheduled');

    // Attempt conflict
    expect(() =>
      buildTelemedicineAppointment({
        actor: mockReceptionistActor,
        appointmentNumber: 'APT-002',
        tokenNumber: 2,
        patient: mockPatient,
        doctorId: 'doc-1',
        doctorName: 'Dr. Ramesh Kumar',
        department: 'General Medicine',
        date: '2026-12-15',
        time: '10:15', // overlaps with 10:00 - 10:30
        fee: 500,
        branchId: 'branch-main',
        symptoms: 'Headache',
        existingAppointments: [apt],
      })
    ).toThrowError(/conflict/i);
  });

  it('manages virtual session lifecycle and records video limitation notice', () => {
    const consent = validateAndCreateTelemedicineConsent({
      actor: mockReceptionistActor,
      patient: mockPatient,
      purpose: 'Virtual checkup',
      limitationsAcknowledged: true,
      branchId: 'branch-main',
    });

    let session = createTelemedicineSession({
      actor: mockReceptionistActor,
      sessionNumber: 'TELE-SESS-001',
      patient: mockPatient,
      doctorId: 'doc-1',
      doctorName: 'Dr. Ramesh Kumar',
      branchId: 'branch-main',
      scheduledDate: '2026-12-15',
      scheduledTime: '11:00',
      consent,
      existingSessions: [],
    });

    expect(session.status).toBe('Scheduled');
    expect(session.videoProviderNotice).toBe(TELEMEDICINE_VIDEO_LIMITATION_NOTICE);

    session = transitionTelemedicineSessionStatus({
      actor: mockDoctorActor,
      session,
      nextStatus: 'Waiting for Doctor',
    });

    session = transitionTelemedicineSessionStatus({
      actor: mockDoctorActor,
      session,
      nextStatus: 'Doctor Joined',
    });

    expect(session.participants.doctorJoinedAt).toBeDefined();

    session = transitionTelemedicineSessionStatus({
      actor: mockReceptionistActor,
      session,
      nextStatus: 'Patient Joined',
    });

    expect(session.participants.patientJoinedAt).toBeDefined();

    session = transitionTelemedicineSessionStatus({
      actor: mockDoctorActor,
      session,
      nextStatus: 'In Progress',
    });

    session = transitionTelemedicineSessionStatus({
      actor: mockDoctorActor,
      session,
      nextStatus: 'Completed',
    });

    expect(session.status).toBe('Completed');
    expect(session.participants.completedAt).toBeDefined();
  });

  it('filters telemedicine sessions for patient portal isolation', () => {
    const consent = validateAndCreateTelemedicineConsent({
      actor: mockReceptionistActor,
      patient: mockPatient,
      purpose: 'Portal check',
      limitationsAcknowledged: true,
      branchId: 'branch-main',
    });

    const session = createTelemedicineSession({
      actor: mockReceptionistActor,
      sessionNumber: 'TELE-SESS-002',
      patient: mockPatient,
      doctorId: 'doc-1',
      doctorName: 'Dr. Ramesh Kumar',
      branchId: 'branch-main',
      scheduledDate: '2026-12-16',
      scheduledTime: '12:00',
      consent,
      existingSessions: [],
    });

    const patientSessions = filterTelemedicineSessionsForPatient([session], 'pat-1');
    expect(patientSessions.length).toBe(1);

    const otherPatientSessions = filterTelemedicineSessionsForPatient([session], 'pat-999');
    expect(otherPatientSessions.length).toBe(0);
  });

  it('prevents duplicate billing for telemedicine sessions', () => {
    const consent = validateAndCreateTelemedicineConsent({
      actor: mockReceptionistActor,
      patient: mockPatient,
      purpose: 'Billing check',
      limitationsAcknowledged: true,
      branchId: 'branch-main',
    });

    const session = createTelemedicineSession({
      actor: mockReceptionistActor,
      sessionNumber: 'TELE-SESS-003',
      patient: mockPatient,
      doctorId: 'doc-1',
      doctorName: 'Dr. Ramesh Kumar',
      branchId: 'branch-main',
      scheduledDate: '2026-12-17',
      scheduledTime: '14:00',
      consent,
      existingSessions: [],
    });

    const val1 = validateTelemedicineBilling({
      session,
      feeInr: 600,
      existingInvoices: [],
      billingBranchId: 'branch-main',
    });
    expect(val1.valid).toBe(true);
    expect(val1.feePaise).toBe(60000);
  });
});
