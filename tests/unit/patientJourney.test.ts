import { describe, expect, it } from 'vitest';
import {
  Appointment,
  ClinicBranch,
  ClinicSettings,
  Consultation,
  DoctorSetting,
  FollowUpRecommendation,
  Invoice,
  Patient,
  PatientCommunicationPreferences,
  PatientConsentRecord,
  PatientFeedbackRecord,
  PatientPrivacyPreferences,
  PaymentRecord,
  VisitClosureRecord,
} from '../../src/types/clinic';
import {
  addOrUpdateWaitingRoomAnnouncement,
  approveAndPublishPatientInstruction,
  archivePatientInstruction,
  buildPatientJourneyTimeline,
  buildPortalRescheduleRequest,
  buildVisitCoordinationBoard,
  computePatientJourneyAnalytics,
  confirmPortalBookingByStaff,
  createDefaultWaitingRoomDisplayConfig,
  createPatientVisitInstructionDraft,
  evaluatePostVisitFeedbackEligibility,
  getVisibleInstructionsForAppointment,
  updateWaitingRoomDisplayConfig,
} from '../../src/lib/patientJourney';
import {
  buildCheckedInAppointmentPayload,
  buildPrivacySafeWaitingRoomDisplay,
  computeReceptionDashboardMetrics,
  maskPatientDisplayLabel,
  transitionQueueStatus,
} from '../../src/lib/receptionQueue';
import { buildPortalAppointmentRecord } from '../../src/lib/portalAppointments';
import { computeClinicalOpsBiAnalytics } from '../../src/lib/businessIntelligence';

const BRANCHES: ClinicBranch[] = [
  {
    id: 'branch-main',
    code: 'MAIN',
    name: 'SmartCare Main Branch',
    address: '100 Clinic Road',
    phone: '+91-9811100001',
    email: 'main@smartcare.test',
    timezone: 'Asia/Kolkata',
    openingHours: '09:00',
    closingHours: '18:00',
    active: true,
    isDefault: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'branch-east',
    code: 'EAST',
    name: 'SmartCare East Annex',
    address: '200 East Avenue',
    phone: '+91-9811100002',
    email: 'east@smartcare.test',
    timezone: 'Asia/Kolkata',
    openingHours: '09:00',
    closingHours: '18:00',
    active: true,
    isDefault: false,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const CLINIC_SETTINGS: ClinicSettings = {
  clinicName: 'SmartCare Clinic',
  tagline: 'Outpatient Clinical Care',
  phone: '+91-9811100000',
  email: 'desk@smartcare.test',
  address: '100 Clinic Road',
  gstin: '27AAAAA0000A1Z5',
  drugLicense: 'DL-2026-001',
  openingHours: '09:00',
  closingHours: '18:00',
  weeklyHolidays: ['Sunday'],
  timezone: 'Asia/Kolkata',
  currency: 'INR',
  invoicePrefix: 'INV',
  prescriptionHeader: 'SmartCare Clinic OPD',
  prescriptionFooter: 'Get well soon',
  defaultConsultationFee: 500,
  defaultSlotDurationMinutes: 15,
};

const DOCTORS: DoctorSetting[] = [
  {
    id: 'doc-1',
    name: 'Dr. Rajesh Sharma',
    department: 'General Internal Medicine',
    qualification: 'MD',
    registrationNumber: 'REG-1001',
    specialization: 'Internal Medicine',
    consultationFee: 500,
    workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    workingHours: '09:00 - 17:00',
    slotDurationMinutes: 15,
    maxDailyCapacity: 30,
    active: true,
    branchIds: ['branch-main'],
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const PATIENTS: Patient[] = [
  {
    id: 'pat-1',
    patientId: 'PAT-2026-0001',
    name: 'Rohan Mehta',
    age: 34,
    gender: 'Male',
    phone: '+91-9800011122',
    bloodGroup: 'O+',
    registrationDate: '2026-01-10',
    lastVisit: '2026-03-10',
    allergies: ['Penicillin'],
    address: '12 Park Street',
    emergencyContact: {
      name: 'Neha Mehta',
      relationship: 'Spouse',
      phone: '+91-9800099988',
    },
    branchId: 'branch-main',
    status: 'Active',
    portalUid: 'uid-pat-1',
  },
  {
    id: 'pat-2',
    patientId: 'PAT-2026-0002',
    name: 'Ananya Verma',
    age: 29,
    gender: 'Female',
    phone: '+91-9800033344',
    bloodGroup: 'A+',
    registrationDate: '2026-01-15',
    lastVisit: '2026-03-12',
    allergies: [],
    address: '45 East Road',
    emergencyContact: {
      name: 'Vikram Verma',
      relationship: 'Father',
      phone: '+91-9800077766',
    },
    branchId: 'branch-east',
    status: 'Active',
    portalUid: 'uid-pat-2',
  },
];

const RECEPTION_ACTOR = {
  uid: 'staff-rec-1',
  name: 'Priya Desk',
  role: 'Receptionist' as const,
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const DOCTOR_ACTOR = {
  uid: 'staff-doc-1',
  name: 'Dr. Rajesh Sharma',
  role: 'Doctor' as const,
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const ADMIN_ACTOR = {
  uid: 'staff-admin-1',
  name: 'Dr. Kavita Admin',
  role: 'Admin' as const,
  branchId: 'branch-main',
  branchIds: ['branch-main', 'branch-east'],
};

describe('Phase 75: Patient Journey, Digital Front Desk & Portal Experience', () => {
  it('builds a 10-stage Unified Patient Journey Timeline using real source IDs and never invents missing timestamps', () => {
    const appointment: Appointment = {
      id: 'apt-1',
      patientId: 'pat-1',
      patientUid: 'uid-pat-1',
      patientName: 'Rohan Mehta',
      patientPhone: '+91-9800011122',
      doctorId: 'doc-1',
      doctorName: 'Dr. Rajesh Sharma',
      department: 'General Internal Medicine',
      branchId: 'branch-main',
      date: '2026-03-20',
      time: '10:00 AM',
      type: 'Consultation',
      symptoms: 'Seasonal fever',
      status: 'Checked In',
      tokenNumber: 4,
      fee: 500,
      bookingSource: 'Patient Portal',
      confirmationStatus: 'Confirmed',
      confirmedAt: '2026-03-20T04:00:00.000Z',
      checkedInAt: '2026-03-20T04:20:00.000Z',
      checkedInByName: 'Priya Desk',
      identityConfirmed: true,
      // createdAt deliberately omitted to verify missing timestamp stays null/unavailable
    };

    const timeline = buildPatientJourneyTimeline({
      appointment,
      viewerRole: 'Doctor',
      branches: BRANCHES,
    });

    expect(timeline).not.toBeNull();
    expect(timeline?.appointmentId).toBe('apt-1');
    expect(timeline?.stages).toHaveLength(10);

    const bookedStage = timeline!.stages.find((s) => s.key === 'appointment_booked')!;
    expect(bookedStage.status).toBe('Completed');
    expect(bookedStage.timestamp).toBeNull();
    expect(bookedStage.timestampAvailable).toBe(false);

    const checkedInStage = timeline!.stages.find((s) => s.key === 'patient_checked_in')!;
    expect(checkedInStage.status).toBe('Completed');
    expect(checkedInStage.timestamp).toBe('2026-03-20T04:20:00.000Z');
    expect(checkedInStage.timestampAvailable).toBe(true);

    const consultStage = timeline!.stages.find((s) => s.key === 'consultation_started')!;
    expect(consultStage.status).toBe('Pending');
    expect(consultStage.timestamp).toBeNull();
  });

  it('enforces role-based clinical/financial redaction and strict patient own-record isolation on Journey Timeline', () => {
    const appointment: Appointment = {
      id: 'apt-2',
      patientId: 'pat-1',
      patientName: 'Rohan Mehta',
      patientPhone: '+91-9800011122',
      doctorName: 'Dr. Rajesh Sharma',
      department: 'General Internal Medicine',
      branchId: 'branch-main',
      date: '2026-03-20',
      time: '10:15 AM',
      type: 'Consultation',
      symptoms: 'Chest tightness',
      status: 'Completed',
      tokenNumber: 5,
      fee: 500,
      createdAt: '2026-03-19T10:00:00.000Z',
      checkedInAt: '2026-03-20T04:30:00.000Z',
      calledAt: '2026-03-20T04:40:00.000Z',
    };

    const consultation: Consultation = {
      id: 'con-2',
      appointmentId: 'apt-2',
      patientId: 'pat-1',
      patientName: 'Rohan Mehta',
      doctorName: 'Dr. Rajesh Sharma',
      branchId: 'branch-main',
      date: '2026-03-20',
      vitals: {
        bloodPressure: '120/80',
        pulse: 74,
        temperature: 98.4,
        weight: 70,
        spo2: 99,
      },
      chiefComplaints: 'Chest tightness',
      diagnosis: 'Acute Gastritis',
      clinicalNotes: 'Confidential clinical notes',
      followUpDays: 7,
      prescriptions: [
        {
          medicineId: 'med-1',
          medicineName: 'Pantoprazole 40mg',
          dosage: '1 tab',
          frequency: 'OD',
          duration: '7 days',
          quantity: 7,
          instructions: 'Before breakfast',
        },
      ],
      prescriptionStatus: 'Approved',
      approvedAt: '2026-03-20T05:00:00.000Z',
      createdAt: '2026-03-20T04:50:00.000Z',
    };

    const invoice: Invoice = {
      id: 'inv-2',
      invoiceNumber: 'INV-2026-02',
      patientId: 'pat-1',
      patientName: 'Rohan Mehta',
      patientPhone: '+91-9800011122',
      doctorName: 'Dr. Rajesh Sharma',
      branchId: 'branch-main',
      date: '2026-03-20',
      time: '10:35 AM',
      type: 'consultation_only',
      consultationFee: 500,
      items: [],
      subtotal: 500,
      discountAmount: 0,
      taxAmount: 0,
      grandTotal: 500,
      paidAmount: 500,
      paymentMode: 'UPI',
      paymentStatus: 'Paid',
      status: 'Active',
      billedBy: 'Priya Desk',
    };

    // Receptionist sees billing status, NOT clinical diagnosis
    const recView = buildPatientJourneyTimeline({
      appointment,
      viewerRole: 'Receptionist',
      consultations: [consultation],
      invoices: [invoice],
      branches: BRANCHES,
    });
    expect(recView?.clinicalDetailsVisible).toBe(false);
    expect(recView?.financialDetailsVisible).toBe(true);
    expect(JSON.stringify(recView)).not.toContain('Acute Gastritis');
    expect(JSON.stringify(recView)).not.toContain('Confidential clinical notes');

    // Cross-patient access must return null
    const crossPatientView = buildPatientJourneyTimeline({
      appointment,
      viewerRole: 'Patient',
      viewerPatientDocId: 'pat-2',
      viewerPatientCode: 'PAT-2026-0002',
      consultations: [consultation],
      invoices: [invoice],
      branches: BRANCHES,
    });
    expect(crossPatientView).toBeNull();
  });

  it('sets portal bookings to Pending Clinic Confirmation and enforces slot validation + ownership on reschedule requests', () => {
    const portalApt = buildPortalAppointmentRecord({
      request: {
        patient: PATIENTS[0],
        doctorName: DOCTORS[0].name,
        department: DOCTORS[0].department,
        date: '2026-03-25',
        time: '10:00 AM',
        reason: 'Follow-up review',
        branchId: 'branch-main',
      },
      doctorId: 'doc-1',
      tokenNumber: 1,
      durationMinutes: 15,
      fee: 500,
      nowIso: '2026-03-20T08:00:00.000Z',
    });

    expect(portalApt.bookingSource).toBe('Patient Portal');
    expect(portalApt.confirmationStatus).toBe('Pending Clinic Confirmation');
    expect(portalApt.createdAt).toBe('2026-03-20T08:00:00.000Z');

    // Reception confirms portal booking
    const confirmedPatch = confirmPortalBookingByStaff({
      actor: RECEPTION_ACTOR,
      appointment: portalApt,
      decision: 'Confirmed',
      nowIso: '2026-03-20T08:15:00.000Z',
    });
    expect(confirmedPatch.confirmationStatus).toBe('Confirmed');

    // Cross-patient reschedule blocked
    expect(() =>
      buildPortalRescheduleRequest({
        appointment: portalApt,
        linkedPatientDocId: 'pat-2',
        requestedDate: '2026-03-26',
        requestedTime: '11:00 AM',
        reason: 'Schedule conflict',
        doctors: DOCTORS,
        appointments: [portalApt],
        clinicSettings: CLINIC_SETTINGS,
        todayIso: '2026-03-20',
      })
    ).toThrow(/Access denied/);

    // Slot conflict blocked
    const conflictingApt: Appointment = {
      ...portalApt,
      id: 'apt-other',
      date: '2026-03-26',
      time: '11:00 AM',
    };
    expect(() =>
      buildPortalRescheduleRequest({
        appointment: portalApt,
        linkedPatientDocId: 'pat-1',
        requestedDate: '2026-03-26',
        requestedTime: '11:00 AM',
        reason: 'Work shift changed',
        doctors: DOCTORS,
        appointments: [portalApt, conflictingApt],
        clinicSettings: CLINIC_SETTINGS,
        todayIso: '2026-03-20',
      })
    ).toThrow(/already reserved/);

    // Valid open slot creates Pending Clinic Approval reschedule request
    const validReq = buildPortalRescheduleRequest({
      appointment: portalApt,
      linkedPatientDocId: 'pat-1',
      requestedDate: '2026-03-26',
      requestedTime: '11:30 AM',
      reason: 'Work shift changed',
      doctors: DOCTORS,
      appointments: [portalApt, conflictingApt],
      clinicSettings: CLINIC_SETTINGS,
      todayIso: '2026-03-20',
    });
    expect(validReq.status).toBe('Pending Clinic Approval');
    expect(validReq.requestedTime).toBe('11:30 AM');
  });

  it('keeps Waiting Room Display strictly zero-PII by default and restricts masked-name mode + announcements to Admin', () => {
    const defaultConfig = createDefaultWaitingRoomDisplayConfig('branch-main');
    expect(defaultConfig.displayMode).toBe('token_only');

    // Non-admin blocked from altering waiting-room privacy config
    expect(() =>
      updateWaitingRoomDisplayConfig({
        actor: RECEPTION_ACTOR,
        currentConfig: defaultConfig,
        displayMode: 'token_and_masked_name',
      })
    ).toThrow(/only Clinic Admin/);

    const aptWaiting: Appointment = {
      id: 'apt-w1',
      patientId: 'pat-1',
      patientName: 'Rohan Mehta',
      patientPhone: '+91-9800011122',
      doctorName: 'Dr. Rajesh Sharma',
      department: 'General Internal Medicine',
      branchId: 'branch-main',
      date: '2026-03-20',
      time: '10:00 AM',
      type: 'Consultation',
      symptoms: 'Severe migraine',
      status: 'Paused',
      tokenNumber: 7,
      fee: 500,
    };

    const strictProjection = buildPrivacySafeWaitingRoomDisplay({
      branchId: 'branch-main',
      branchName: 'SmartCare Main Branch',
      date: '2026-03-20',
      appointments: [aptWaiting],
      config: defaultConfig,
    });

    const strictJson = JSON.stringify(strictProjection);
    expect(strictJson).not.toContain('Rohan');
    expect(strictJson).not.toContain('Mehta');
    expect(strictJson).not.toContain('9800011122');
    expect(strictJson).not.toContain('migraine');
    expect(strictProjection.pausedTokens).toHaveLength(1);
    expect(strictProjection.tokens[0].maskedLabel).toBeUndefined();

    // Admin switches to masked name mode
    const maskedConfig = updateWaitingRoomDisplayConfig({
      actor: ADMIN_ACTOR,
      currentConfig: defaultConfig,
      displayMode: 'token_and_masked_name',
    });
    expect(maskPatientDisplayLabel('Rohan Mehta')).toBe('R*** M***');

    const maskedProjection = buildPrivacySafeWaitingRoomDisplay({
      branchId: 'branch-main',
      branchName: 'SmartCare Main Branch',
      date: '2026-03-20',
      appointments: [aptWaiting],
      config: maskedConfig,
    });
    expect(maskedProjection.tokens[0].maskedLabel).toBe('R*** M***');
    expect(JSON.stringify(maskedProjection)).not.toContain('Rohan Mehta');

    // Announcement sanitizer blocks clinical terms
    expect(() =>
      addOrUpdateWaitingRoomAnnouncement({
        actor: ADMIN_ACTOR,
        currentConfig: maskedConfig,
        title: 'Prescription Notice',
        message: 'Patients with fever diagnosis please wait.',
      })
    ).toThrow(/Privacy safeguard/);
  });

  it('supports queue Pause/Resume, identity verification check-in, and manual correction audit trail', () => {
    const scheduled: Appointment = {
      id: 'apt-q1',
      patientId: 'pat-1',
      patientName: 'Rohan Mehta',
      patientPhone: '+91-9800011122',
      doctorName: 'Dr. Rajesh Sharma',
      department: 'General Internal Medicine',
      branchId: 'branch-main',
      date: '2026-03-20',
      time: '10:00 AM',
      type: 'Consultation',
      symptoms: 'Routine review',
      status: 'Scheduled',
      tokenNumber: 3,
      fee: 500,
    };

    const checkedInResult = buildCheckedInAppointmentPayload({
      appointment: scheduled,
      actor: RECEPTION_ACTOR,
      branchTimezone: 'Asia/Kolkata',
      arrivalIso: '2026-03-20T04:25:00.000Z',
    });
    expect(checkedInResult.updatedAppointment.status).toBe('Waiting');
    expect(checkedInResult.updatedAppointment.identityConfirmed).toBe(true);

    const waitingApt = checkedInResult.updatedAppointment;

    // Pause requires reason
    expect(() =>
      transitionQueueStatus({
        appointment: waitingApt,
        nextStatus: 'Paused',
        actor: RECEPTION_ACTOR,
        reason: '',
      })
    ).toThrow(/documented reason/i);

    const pausedResult = transitionQueueStatus({
      appointment: waitingApt,
      nextStatus: 'Paused',
      actor: RECEPTION_ACTOR,
      reason: 'Patient went to billing counter',
      nowIso: '2026-03-20T04:30:00.000Z',
    });
    expect(pausedResult.updatedAppointment.status).toBe('Paused');
    expect(pausedResult.updatedAppointment.pausedAt).toBe('2026-03-20T04:30:00.000Z');
    expect(pausedResult.updatedAppointment.queueAuditTrail?.length).toBeGreaterThanOrEqual(1);

    const pausedApt = pausedResult.updatedAppointment;
    const resumedResult = transitionQueueStatus({
      appointment: pausedApt,
      nextStatus: 'Waiting',
      actor: RECEPTION_ACTOR,
      reason: 'Returned to OPD waiting area',
      isManualAdjustment: true,
      nowIso: '2026-03-20T04:35:00.000Z',
    });
    expect(resumedResult.updatedAppointment.status).toBe('Waiting');
    expect(resumedResult.actionKind).toBe('resumed');
    expect(resumedResult.updatedAppointment.queueAdjustedAt).toBe('2026-03-20T04:35:00.000Z');
    expect(resumedResult.updatedAppointment.queueAuditTrail?.length).toBeGreaterThanOrEqual(2);

    const pausedMetrics = computeReceptionDashboardMetrics({
      appointments: [pausedApt],
      branchId: 'branch-main',
      date: '2026-03-20',
    });
    expect(pausedMetrics.pausedCount).toBe(1);
    expect(pausedMetrics.waitingCount).toBe(0);

    const resumedMetrics = computeReceptionDashboardMetrics({
      appointments: [resumedResult.updatedAppointment],
      branchId: 'branch-main',
      date: '2026-03-20',
    });
    expect(resumedMetrics.pausedCount).toBe(0);
    expect(resumedMetrics.waitingCount).toBe(1);
  });

  it('enforces controlled Patient Visit Instructions approval workflow and excludes unpublished/archived drafts from Portal', () => {
    const draft = createPatientVisitInstructionDraft({
      actor: RECEPTION_ACTOR,
      branchId: 'branch-main',
      title: 'Morning OPD Check-In Guidelines',
      category: 'Arrival & Registration',
      department: 'General Internal Medicine',
      content: 'Please arrive 15 minutes early and carry prior printed reports.',
      checklistItems: ['Bring photo ID', 'Carry recent lab reports'],
    });
    expect(draft.status).toBe('Draft');

    // Receptionist cannot self-publish
    expect(() =>
      approveAndPublishPatientInstruction({
        actor: RECEPTION_ACTOR,
        instruction: draft,
      })
    ).toThrow(/only Clinic Admin or Doctor/);

    // Cannot create autonomous diagnosis / PII instruction
    expect(() =>
      createPatientVisitInstructionDraft({
        actor: DOCTOR_ACTOR,
        branchId: 'branch-main',
        title: 'AI Triage',
        category: 'Appointment Preparation',
        content: 'AI diagnosis suggests prescription dosage adjustment automatically.',
      })
    ).toThrow(/Safety safeguard/);

    // Hidden from patient portal while Draft
    expect(
      getVisibleInstructionsForAppointment({
        instructions: [draft],
        branchId: 'branch-main',
        department: 'General Internal Medicine',
      })
    ).toHaveLength(0);

    // Doctor approves & publishes
    const published = approveAndPublishPatientInstruction({
      actor: DOCTOR_ACTOR,
      instruction: draft,
    });
    expect(published.status).toBe('Published');
    expect(
      getVisibleInstructionsForAppointment({
        instructions: [published],
        branchId: 'branch-main',
        department: 'General Internal Medicine',
      })
    ).toHaveLength(1);

    // Archiving removes from Portal
    const archived = archivePatientInstruction({
      actor: ADMIN_ACTOR,
      instruction: published,
    });
    expect(
      getVisibleInstructionsForAppointment({
        instructions: [archived],
        branchId: 'branch-main',
      })
    ).toHaveLength(0);
  });

  it('respects Phase 29/71 patient consent & privacy preferences for post-visit feedback invitations', () => {
    const completedApt: Appointment = {
      id: 'apt-done-1',
      patientId: 'pat-1',
      patientName: 'Rohan Mehta',
      patientPhone: '+91-9800011122',
      doctorName: 'Dr. Rajesh Sharma',
      department: 'General Internal Medicine',
      branchId: 'branch-main',
      date: '2026-03-20',
      time: '10:00 AM',
      type: 'Consultation',
      symptoms: 'Checkup',
      status: 'Completed',
      tokenNumber: 1,
      fee: 500,
    };

    const optedOutPrivacy: PatientPrivacyPreferences = {
      id: 'priv-1',
      patientUid: 'uid-pat-1',
      patientDocId: 'pat-1',
      branchId: 'branch-main',
      effectiveDate: '2026-03-19',
      source: 'Patient Portal',
      accountSecurityAlertsLocked: true,
      communicationChannels: {
        inAppPortal: true,
        smsUpdates: false,
        emailUpdates: false,
        phoneOutreach: false,
      },
      portalFeatures: {
        digitalLabReports: true,
        telemedicineEnabled: false,
        patientFeedbackEnabled: false,
        appointmentHistoryExport: true,
      },
      externalProviderSharing: false,
      currentVersion: 1,
      history: [],
      updatedAt: '2026-03-19T10:00:00.000Z',
      updatedByUid: 'uid-pat-1',
      updatedByName: 'Rohan Mehta',
      updatedByRole: 'Patient',
    };

    const blockedByPrivacy = evaluatePostVisitFeedbackEligibility({
      appointment: completedApt,
      privacyPreferences: optedOutPrivacy,
    });
    expect(blockedByPrivacy.eligible).toBe(false);
    expect(blockedByPrivacy.consentAllowed).toBe(false);

    const optedOutComm: PatientCommunicationPreferences = {
      patientUid: 'uid-pat-1',
      patientDocId: 'pat-1',
      appointmentReminders: false,
      followUpReminders: false,
      prescriptionReady: true,
      billingAndPayment: true,
      generalAnnouncements: false,
      accountSecurity: true,
      updatedAt: '2026-03-19T10:00:00.000Z',
      updatedByUid: 'uid-pat-1',
      updatedByRole: 'Patient',
    };
    const blockedByComm = evaluatePostVisitFeedbackEligibility({
      appointment: completedApt,
      commPreferences: optedOutComm,
    });
    expect(blockedByComm.eligible).toBe(false);
    expect(blockedByComm.consentAllowed).toBe(false);

    const withdrawnConsent: PatientConsentRecord[] = [
      {
        id: 'c-1',
        patientUid: 'uid-pat-1',
        patientDocId: 'pat-1',
        patientName: 'Rohan Mehta',
        purpose: 'general_clinic_announcements',
        status: 'Withdrawn',
        channel: 'In-App Portal',
        grantedAt: '2026-01-01T00:00:00.000Z',
        withdrawnAt: '2026-03-18T00:00:00.000Z',
        updatedAt: '2026-03-18T00:00:00.000Z',
        responsibleUid: 'uid-pat-1',
        responsibleName: 'Rohan Mehta',
        responsibleActorType: 'Patient',
      },
    ];
    const blockedByConsent = evaluatePostVisitFeedbackEligibility({
      appointment: completedApt,
      consents: withdrawnConsent,
    });
    expect(blockedByConsent.eligible).toBe(false);
    expect(blockedByConsent.consentAllowed).toBe(false);

    const allowed = evaluatePostVisitFeedbackEligibility({
      appointment: completedApt,
    });
    expect(allowed.eligible).toBe(true);
    expect(allowed.consentAllowed).toBe(true);
  });

  it('computes branch-isolated Visit Coordination Board & zero-PII Journey Analytics integrated with Phase 72 BI', () => {
    const mainApt: Appointment = {
      id: 'apt-m1',
      patientId: 'pat-1',
      patientName: 'Rohan Mehta',
      patientPhone: '+91-9800011122',
      doctorName: 'Dr. Rajesh Sharma',
      department: 'General Internal Medicine',
      branchId: 'branch-main',
      date: '2026-03-20',
      time: '09:00 AM',
      type: 'Consultation',
      symptoms: 'Cough',
      status: 'Completed',
      tokenNumber: 1,
      fee: 500,
      bookingSource: 'Patient Portal',
      checkedInAt: '2026-03-20T03:25:00.000Z',
      calledAt: '2026-03-20T03:40:00.000Z',
    };

    const eastApt: Appointment = {
      id: 'apt-e1',
      patientId: 'pat-2',
      patientName: 'Ananya Verma',
      patientPhone: '+91-9800033344',
      doctorName: 'Dr. Rajesh Sharma',
      department: 'General Internal Medicine',
      branchId: 'branch-east',
      date: '2026-03-20',
      time: '10:00 AM',
      type: 'Consultation',
      symptoms: 'Checkup',
      status: 'Scheduled',
      tokenNumber: 1,
      fee: 500,
    };

    const closure: VisitClosureRecord = {
      id: 'vc-1',
      closureReference: 'VC-001',
      consultationId: 'con-m1',
      appointmentId: 'apt-m1',
      patientId: 'pat-1',
      patientName: 'Rohan Mehta',
      doctorId: 'doc-1',
      doctorName: 'Dr. Rajesh Sharma',
      branchId: 'branch-main',
      visitDate: '2026-03-20',
      status: 'Closed',
      documentationCheck: {
        complete: true,
        hasChiefComplaints: true,
        hasDiagnosis: true,
        hasClinicalNotes: true,
        hasDoctorIdentity: true,
        missingFields: [],
      },
      prescriptionSummary: {
        prescriptionStatus: 'No Rx',
        prescriptionCount: 0,
        dispensingStatus: 'Not Required',
        pendingMedicineItems: [],
        dispensedMedicineItems: [],
      },
      investigationSummary: {
        labOrdersCount: 0,
        verifiedLabCount: 0,
        pendingLabCount: 0,
        radiologyOrdersCount: 0,
        verifiedRadiologyCount: 0,
        pendingRadiologyCount: 0,
        allCompletedAndVerified: true,
        items: [],
      },
      billingSummary: {
        consultationPaise: 50000,
        medicinePaise: 0,
        laboratoryPaise: 0,
        radiologyPaise: 0,
        procedurePaise: 0,
        grossBilledPaise: 50000,
        paymentsReceivedPaise: 50000,
        approvedRefundsPaise: 0,
        pendingRefundsPaise: 0,
        netCollectedPaise: 50000,
        outstandingBalancePaise: 0,
        linkedInvoiceIds: [],
        linkedInvoiceNumbers: [],
        duplicateInvoiceWarnings: [],
        reconciliationStatus: 'Settled',
        hasDiscrepancy: false,
      },
      followUpSummary: {
        hasFollowUpRecommendation: true,
        followUpIds: ['fu-1'],
        recommendedDate: '2026-03-27',
        department: 'General Internal Medicine',
        statusSummary: 'Pending Scheduling',
        doctorApproved: true,
      },
      pendingNonCriticalItems: [],
      closedByUid: 'staff-doc-1',
      closedByName: 'Dr. Rajesh Sharma',
      closedAtUtc: '2026-03-20T04:05:00.000Z',
      auditTrail: [],
      createdAt: '2026-03-20T04:05:00.000Z',
      updatedAt: '2026-03-20T04:05:00.000Z',
    };

    const consultation: Consultation = {
      id: 'con-m1',
      appointmentId: 'apt-m1',
      patientId: 'pat-1',
      patientName: 'Rohan Mehta',
      doctorName: 'Dr. Rajesh Sharma',
      branchId: 'branch-main',
      date: '2026-03-20',
      vitals: {
        bloodPressure: '118/78',
        pulse: 72,
        temperature: 98.2,
        weight: 70,
        spo2: 99,
      },
      chiefComplaints: 'Cough',
      diagnosis: 'Viral URI',
      clinicalNotes: 'Hydration & rest',
      followUpDays: 7,
      prescriptions: [],
      createdAt: '2026-03-20T04:00:00.000Z',
    };

    const followUp: FollowUpRecommendation = {
      id: 'fu-1',
      patientId: 'pat-1',
      patientName: 'Rohan Mehta',
      consultationId: 'con-m1',
      appointmentId: 'apt-m1',
      doctorName: 'Dr. Rajesh Sharma',
      department: 'General Internal Medicine',
      recommendedDate: '2026-03-27',
      reason: 'Re-evaluation',
      status: 'Pending',
      doctorApproved: true,
      createdAt: '2026-03-20T04:04:00.000Z',
      createdByUid: 'staff-doc-1',
      createdByName: 'Dr. Rajesh Sharma',
      updatedAt: '2026-03-20T04:04:00.000Z',
    };

    const feedback: PatientFeedbackRecord = {
      id: 'fb-1',
      feedbackNumber: 'FB-001',
      patientId: 'pat-1',
      patientUid: 'uid-pat-1',
      branchId: 'branch-main',
      appointmentId: 'apt-m1',
      ratingScaleMax: 5,
      overallRating: 5,
      aspectRatings: { overall_experience: 5 },
      submissionDate: '2026-03-20',
      status: 'Submitted',
      createdAt: '2026-03-20T05:00:00.000Z',
      updatedAt: '2026-03-20T05:00:00.000Z',
    };

    // Receptionist bound to branch-main cannot see branch-east visits
    const board = buildVisitCoordinationBoard({
      actor: RECEPTION_ACTOR,
      appointments: [mainApt, eastApt],
      consultations: [consultation],
      invoices: [],
      payments: [] as PaymentRecord[],
      visitClosures: [closure],
      branches: BRANCHES,
      date: '2026-03-20',
    });
    expect(board.items).toHaveLength(1);
    expect(board.items[0].appointmentId).toBe('apt-m1');
    expect(board.visitClosedCount).toBe(1);

    const analytics = computePatientJourneyAnalytics({
      appointments: [mainApt, eastApt],
      consultations: [consultation],
      visitClosures: [closure],
      followUps: [followUp],
      feedbacks: [feedback],
      branches: BRANCHES,
      branchIds: ['branch-main'],
      startDate: '2026-03-01',
      endDate: '2026-03-31',
    });
    expect(analytics.totalAppointmentsCount).toBe(1);
    expect(analytics.appointmentToCheckInConversionPct).toBe(100);
    expect(analytics.averageWaitingMinutes).toBe(15);
    expect(analytics.averageVisitCompletionMinutes).toBe(40);
    expect(analytics.followUpCompletionPct).toBe(0);
    expect(analytics.feedbackResponseRatePct).toBe(100);
    expect(JSON.stringify(analytics)).not.toContain('Rohan');

    // Integrated inside Phase 72 BI
    const opsBi = computeClinicalOpsBiAnalytics({
      actor: ADMIN_ACTOR,
      dataset: {
        branches: BRANCHES,
        patients: PATIENTS,
        appointments: [mainApt, eastApt],
        consultations: [consultation],
        invoices: [],
        payments: [],
        refunds: [],
        expenses: [],
        suppliers: [],
        purchaseOrders: [],
        purchaseReceipts: [],
        purchaseInvoices: [],
        supplierPayments: [],
        medicines: [],
        medicineBatches: [],
        dispensingRecords: [],
        cashRegisterSessions: [],
        financialAdjustments: [],
        staff: [],
        attendanceRecords: [],
        leaveRequests: [],
        dutySchedules: [],
        payrollRuns: [],
        salaryPayments: [],
        workflowTasks: [],
        followUps: [followUp],
        diagnosticOrders: [],
        diagnosticResults: [],
        diagnosticQcRecords: [],
        imagingOrders: [],
        imagingReports: [],
        patientFeedback: [feedback],
        patientComplaints: [],
        qualityIndicators: [],
        qualityIndicatorResults: [],
        clinicalSafetyObservations: [],
        safetyInvestigations: [],
        emergencyIncidents: [],
        ipcIncidents: [],
        ipcHandHygieneObservations: [],
        ipcAudits: [],
        maintenanceRequests: [],
        workOrders: [],
        wasteCollections: [],
        wasteExceptions: [],
        clinicResources: [],
        resourceBookings: [],
        visitClosures: [closure],
      },
      scope: {
        startDate: '2026-03-01',
        endDate: '2026-03-31',
        interval: 'daily',
        branchScope: 'branch-main',
        todayStr: '2026-03-20',
      },
    });
    expect(opsBi.journeyAnalytics?.averageWaitingMinutes).toBe(15);
    expect(opsBi.journeyAnalytics?.averageVisitCompletionMinutes).toBe(40);
  });
});
