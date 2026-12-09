import { describe, expect, it } from 'vitest';
import {
  validatePortalAppointmentBooking,
  buildPortalAppointmentRecord,
  validateAppointmentRescheduleRequest,
  PortalBookingRequest,
} from '../../src/lib/portalAppointments';
import { evaluateAppointmentCancellation, isRecordOwnedByPatient } from '../../src/lib/patientPortal';
import { Appointment, ClinicSettings, DoctorSetting, Patient } from '../../src/types/clinic';

const PATIENT_1: Patient = {
  id: 'pat-1',
  patientId: 'SC-2026-1001',
  name: 'Rohan Mehta',
  phone: '9876543210',
  age: 34,
  gender: 'Male',
  bloodGroup: 'O+',
  registrationDate: '2026-01-10',
  lastVisit: '2026-12-15',
  allergies: [],
  address: '12 MG Road',
  emergencyContact: {
    name: 'Priya Mehta',
    relationship: 'Spouse',
    phone: '9876500001',
  },
  branchId: 'branch-main',
  status: 'Active',
  portalUid: 'patient-uid-1',
};

const PATIENT_2: Patient = {
  id: 'pat-2',
  patientId: 'SC-2026-1002',
  name: 'Meera Kapoor',
  phone: '9876501234',
  age: 29,
  gender: 'Female',
  bloodGroup: 'A+',
  registrationDate: '2026-02-10',
  lastVisit: '2026-12-15',
  allergies: [],
  address: '45 Park Street',
  emergencyContact: {
    name: 'Rahul Kapoor',
    relationship: 'Brother',
    phone: '9876500002',
  },
  branchId: 'branch-main',
  status: 'Active',
  portalUid: 'patient-uid-2',
};

const DOCTOR_SHARMA: DoctorSetting = {
  id: 'doc-1',
  name: 'Dr. Rajesh Sharma',
  qualification: 'MBBS, MD (Medicine)',
  registrationNumber: 'MCI-2016-44120',
  specialization: 'Internal Medicine',
  department: 'General Internal Medicine',
  workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  workingHours: '09:00 AM - 02:00 PM',
  slotDurationMinutes: 15,
  consultationFee: 500,
  maxDailyCapacity: 20,
  active: true,
  branchIds: ['branch-main'],
  roomNumber: 'Consultation Room 101',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const SETTINGS: ClinicSettings = {
  id: 'settings',
  clinicName: 'SmartCare Clinic',
  tagline: 'Integrated OPD Clinic',
  phone: '+91 22 4000 1000',
  email: 'info@smartcareclinic.example.com',
  address: '101 Healthcare Plaza, Mumbai',
  gstin: '27AABCS1429B1Z5',
  drugLicense: 'MH-MZ2-104212',
  openingHours: '08:00',
  closingHours: '20:00',
  weeklyHolidays: ['Sunday'],
  timezone: 'Asia/Kolkata',
  currency: 'INR',
  invoicePrefix: 'SC-INV',
  prescriptionHeader: 'SmartCare Clinic OPD',
  prescriptionFooter: 'Valid with doctor signature',
  defaultConsultationFee: 500,
  defaultSlotDurationMinutes: 15,
};

describe('Phase 57 — Patient Portal Self-Service & Appointment Management', () => {
  it('enforces strict patient record ownership isolation', () => {
    expect(isRecordOwnedByPatient('pat-1', 'pat-1', 'SC-2026-1001')).toBe(true);
    expect(isRecordOwnedByPatient('SC-2026-1001', 'pat-1', 'SC-2026-1001')).toBe(true);
    expect(isRecordOwnedByPatient('pat-2', 'pat-1', 'SC-2026-1001')).toBe(false);
    expect(isRecordOwnedByPatient(undefined, 'pat-1', 'SC-2026-1001')).toBe(false);
  });

  it('validates and books appointment slots transaction-safely through patient portal', () => {
    const request: PortalBookingRequest = {
      patient: PATIENT_1,
      branchId: 'branch-main',
      department: 'General Internal Medicine',
      doctorName: 'Dr. Rajesh Sharma',
      date: '2026-12-20',
      time: '10:00 AM',
      reason: 'Persistent dry cough',
      bookingSource: 'Patient Portal',
    };

    const validation = validatePortalAppointmentBooking({
      request,
      doctors: [DOCTOR_SHARMA],
      clinicSettings: SETTINGS,
      appointments: [],
      slotLocks: [],
      todayIso: '2026-12-15',
    });

    expect(validation.valid).toBe(true);
    if (validation.valid) {
      expect(validation.fee).toBe(500);
      expect(validation.durationMinutes).toBe(15);
      expect(validation.slotId).toContain('dr_rajesh_sharma');
    }

    const appt = buildPortalAppointmentRecord({
      request,
      doctorId: 'doc-1',
      tokenNumber: 1,
      durationMinutes: 15,
      fee: 500,
      nowIso: '2026-12-15T08:00:00Z',
    });

    expect(appt.patientId).toBe('pat-1');
    expect(appt.status).toBe('Scheduled');
    expect(appt.bookingSource).toBe('Patient Portal');
  });

  it('prevents booking duplicate or overlapping time slots for the same doctor', () => {
    const existingAppt: Appointment = {
      id: 'apt-1',
      tokenNumber: 1,
      patientId: 'pat-2',
      patientName: 'Meera Kapoor',
      patientPhone: '9876501234',
      doctorId: 'doc-1',
      doctorName: 'Dr. Rajesh Sharma',
      department: 'General Internal Medicine',
      date: '2026-12-20',
      time: '10:00 AM',
      type: 'Consultation',
      status: 'Scheduled',
      symptoms: 'Fever',
      fee: 500,
      branchId: 'branch-main',
      durationMinutes: 15,
    };

    const request: PortalBookingRequest = {
      patient: PATIENT_1,
      branchId: 'branch-main',
      department: 'General Internal Medicine',
      doctorName: 'Dr. Rajesh Sharma',
      date: '2026-12-20',
      time: '10:10 AM', // overlaps with 10:00 AM (duration 15m)
      reason: 'Cough',
    };

    const validation = validatePortalAppointmentBooking({
      request,
      doctors: [DOCTOR_SHARMA],
      clinicSettings: SETTINGS,
      appointments: [existingAppt],
      slotLocks: [],
      todayIso: '2026-12-15',
    });

    expect(validation.valid).toBe(false);
    if (!validation.valid) {
      expect(validation.error).toContain('conflicts with an existing appointment');
    }
  });

  it('validates rescheduling and cancellation eligibility for authenticated patient appointments', () => {
    const appt: Appointment = {
      id: 'apt-2',
      tokenNumber: 2,
      patientId: 'pat-1',
      patientName: 'Rohan Mehta',
      patientPhone: '9876543210',
      doctorId: 'doc-1',
      doctorName: 'Dr. Rajesh Sharma',
      department: 'General Internal Medicine',
      date: '2026-12-25',
      time: '11:00 AM',
      type: 'Consultation',
      status: 'Scheduled',
      symptoms: 'Checkup',
      fee: 500,
      branchId: 'branch-main',
    };

    const cancelCheck = evaluateAppointmentCancellation(appt, '2026-12-15');
    expect(cancelCheck.allowed).toBe(true);

    const rescheduleVal = validateAppointmentRescheduleRequest({
      appointment: appt,
      linkedPatientDocId: 'pat-1',
      linkedPatientCode: 'SC-2026-1001',
      newDate: '2026-12-26',
      newTime: '02:00 PM',
      todayIso: '2026-12-15',
    });

    expect(rescheduleVal.valid).toBe(true);
    if (rescheduleVal.valid) {
      expect(rescheduleVal.normalizedTime).toBe('02:00 PM');
    }

    // Unauthorized patient spoofing reschedule attempt
    const spoofVal = validateAppointmentRescheduleRequest({
      appointment: appt,
      linkedPatientDocId: 'pat-2',
      linkedPatientCode: 'SC-2026-1002',
      newDate: '2026-12-26',
      newTime: '02:00 PM',
      todayIso: '2026-12-15',
    });

    expect(spoofVal.valid).toBe(false);
    if (!spoofVal.valid) {
      expect(spoofVal.error).toContain('Access denied');
    }
  });
});
