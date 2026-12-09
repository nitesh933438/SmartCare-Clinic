import { describe, expect, it } from 'vitest';
import {
  aggregateVisitInvestigationStatus,
  aggregateVisitPrescriptionStatus,
  amendDischargeSummary,
  approveDischargeSummary,
  buildBillingDiscrepancyNotification,
  buildDischargeSummaryNotification,
  buildPatientPortalVisitSummaries,
  buildVisitClosureNotification,
  buildVisitClosureRecord,
  computeVisitClosureDashboardMetrics,
  evaluateVisitClosureReadiness,
  reconcileVisitBillingPaise,
  resolveVisitBillingDiscrepancy,
  saveDischargeSummaryDraft,
  VisitClosureActor,
} from '../../src/lib/visitClosure';
import {
  BillingRefund,
  Consultation,
  DiagnosticOrder,
  DiagnosticResultRecord,
  DispensingRecord,
  FollowUpRecommendation,
  ImagingOrder,
  ImagingReportRecord,
  Invoice,
  Patient,
  PaymentRecord,
  PrescriptionRecord,
} from '../../src/types/clinic';

const DOCTOR_MAIN: VisitClosureActor = {
  uid: 'staff-doc-1',
  name: 'Dr. Rajesh Sharma',
  role: 'Doctor',
  doctorId: 'doc-1',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  status: 'active',
};

const DOCTOR_NORTH: VisitClosureActor = {
  uid: 'staff-doc-north',
  name: 'Dr. Priya Nair',
  role: 'Doctor',
  doctorId: 'doc-2',
  branchId: 'branch-north',
  branchIds: ['branch-north'],
  status: 'active',
};

const RECEPTIONIST_MAIN: VisitClosureActor = {
  uid: 'staff-rec-1',
  name: 'Anita Desk',
  role: 'Receptionist',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  status: 'active',
};

const ADMIN_MAIN: VisitClosureActor = {
  uid: 'staff-adm-1',
  name: 'Admin Main',
  role: 'Admin',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  status: 'active',
};

const ACCOUNTANT_MAIN: VisitClosureActor = {
  uid: 'staff-acc-1',
  name: 'Suresh Accounts',
  role: 'Accountant',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  status: 'active',
};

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
};

const COMPLETE_CONSULTATION: Consultation = {
  id: 'con-100',
  appointmentId: 'apt-100',
  patientId: 'pat-1',
  patientName: 'Rohan Mehta',
  doctorId: 'doc-1',
  doctorName: 'Dr. Rajesh Sharma',
  date: '2026-12-15',
  chiefComplaints: 'Persistent dry cough and low-grade fever for 3 days',
  vitals: {
    bloodPressure: '120/78',
    pulse: 80,
    temperature: 99.4,
    weight: 72,
    spo2: 98,
  },
  diagnosis: 'Acute viral upper respiratory tract infection',
  clinicalNotes: 'Hydration, temperature monitoring, red-flag return precautions advised.',
  followUpDays: 7,
  prescriptions: [
    {
      medicineName: 'Paracetamol 650mg',
      dosage: '1 tablet',
      frequency: 'SOS',
      duration: '3 days',
      instructions: 'After food',
      quantity: 6,
    },
  ],
  prescriptionStatus: 'Approved',
  dispensingStatus: 'Fully Dispensed',
  branchId: 'branch-main',
};

const APPROVED_RX: PrescriptionRecord = {
  id: 'rx-100',
  rxNumber: 'RX-2026-100',
  consultationId: 'con-100',
  visitId: 'con-100',
  patientId: 'pat-1',
  patientName: 'Rohan Mehta',
  doctorId: 'doc-1',
  doctorName: 'Dr. Rajesh Sharma',
  date: '2026-12-15',
  diagnosis: 'Acute viral upper respiratory tract infection',
  items: COMPLETE_CONSULTATION.prescriptions,
  prescriptionStatus: 'Approved',
  dispensingStatus: 'Fully Dispensed',
};

const FULL_DISPENSING: DispensingRecord = {
  id: 'disp-100',
  dispensingNumber: 'DISP-100',
  dispenseMode: 'prescription',
  billingStatus: 'Billed',
  prescriptionId: 'rx-100',
  consultationId: 'con-100',
  patientId: 'pat-1',
  patientName: 'Rohan Mehta',
  dispensedByUid: 'staff-pharm-1',
  dispensedByName: 'Vikram Pharma',
  dispensedAt: '2026-12-15T10:30:00Z',
  items: [
    {
      medicineId: 'med-1',
      batchId: 'bat-1',
      batchNumber: 'B-100',
      expiryDate: '2028-01-01',
      unitPrice: 5,
      prescriptionItemIndex: 0,
      medicineName: 'Paracetamol 650mg',
      prescribedQty: 6,
      dispensedQty: 6,
      quantity: 6,
    },
  ],
  status: 'Dispensed',
  branchId: 'branch-main',
};

const LAB_ORDER_1: DiagnosticOrder = {
  id: 'lab-100',
  orderNumber: 'LAB-2026-100',
  patientId: 'pat-1',
  patientName: 'Rohan Mehta',
  consultationId: 'con-100',
  doctorId: 'doc-1',
  doctorName: 'Dr. Rajesh Sharma',
  orderingBranchId: 'branch-main',
  performingBranchId: 'branch-main',
  priority: 'Routine',
  status: 'Sample Collected',
  billingStatus: 'Billed',
  clinicalReason: 'Baseline CBC',
  tests: [
    {
      testId: 'test-cbc',
      testCode: 'CBC01',
      testName: 'Complete Blood Count',
      category: 'Hematology',
      sampleType: 'Blood',
      unitPrice: 400,
      taxPercent: 0,
    },
  ],
  createdByUid: 'staff-doc-1',
  createdByName: 'Dr. Rajesh Sharma',
  createdAt: '2026-12-15T10:05:00Z',
  updatedAt: '2026-12-15T10:15:00Z',
};

const IMG_ORDER_1: ImagingOrder = {
  id: 'img-100',
  orderNumber: 'IMG-2026-100',
  patientId: 'pat-1',
  patientName: 'Rohan Mehta',
  consultationId: 'con-100',
  doctorId: 'doc-1',
  doctorName: 'Dr. Rajesh Sharma',
  orderingBranchId: 'branch-main',
  performingBranchId: 'branch-main',
  priority: 'Routine',
  status: 'Ordered',
  billingStatus: 'Billed',
  workflowHistory: [],
  clinicalIndication: 'Persistent cough 3 days',
  studies: [
    {
      testId: 'rad-cxr',
      testCode: 'XR-CHEST',
      testName: 'Chest X-Ray PA View',
      modality: 'X-Ray',
      bodyRegion: 'Chest',
      preparationInstructions: 'Remove metallic jewelry',
      turnaroundHours: 4,
      unitPrice: 700,
      taxPercent: 0,
    },
  ],
  createdByUid: 'staff-doc-1',
  createdByName: 'Dr. Rajesh Sharma',
  createdAt: '2026-12-15T10:06:00Z',
  updatedAt: '2026-12-15T10:06:00Z',
};

const CONSULT_INVOICE: Invoice = {
  id: 'inv-con-100',
  invoiceNumber: 'INV-2026-100',
  patientId: 'pat-1',
  patientName: 'Rohan Mehta',
  patientPhone: '9876543210',
  date: '2026-12-15',
  time: '10:00 AM',
  type: 'consultation_only',
  items: [],
  consultationFee: 500,
  serviceFee: 0,
  subtotal: 500,
  discountAmount: 0,
  taxAmount: 0,
  grandTotal: 500,
  paidAmount: 500,
  paymentMode: 'UPI',
  paymentStatus: 'Paid',
  billedBy: 'Anita Desk',
  consultationId: 'con-100',
  branchId: 'branch-main',
};

const PAYMENT_CONSULT: PaymentRecord = {
  id: 'pay-con-100',
  paymentId: 'PAY-100',
  invoiceId: 'inv-con-100',
  invoiceNumber: 'INV-2026-100',
  patientId: 'pat-1',
  patientName: 'Rohan Mehta',
  amount: 500,
  paymentMode: 'UPI',
  paymentStatus: 'Paid',
  status: 'Success',
  timestamp: '2026-12-15T10:05:00Z',
  date: '2026-12-15',
  collectedBy: 'Anita Desk',
  branchId: 'branch-main',
};

const SCHEDULED_FOLLOW_UP: FollowUpRecommendation = {
  id: 'fu-100',
  consultationId: 'con-100',
  patientId: 'pat-1',
  patientName: 'Rohan Mehta',
  doctorId: 'doc-1',
  doctorName: 'Dr. Rajesh Sharma',
  department: 'General Internal Medicine',
  recommendedDate: '2026-12-22',
  reason: 'Reassess cough resolution',
  status: 'Scheduled',
  doctorApproved: true,
  createdByUid: 'staff-doc-1',
  createdByName: 'Dr. Rajesh Sharma',
  createdAt: '2026-12-15T10:20:00Z',
  updatedAt: '2026-12-15T10:20:00Z',
};

describe('Phase 55 — Patient Discharge, Visit Closure & Billing Reconciliation', () => {
  it('enforces Doctor-only authorization and branch isolation for clinical visit closure', () => {
    expect(() =>
      buildVisitClosureRecord({
        actor: RECEPTIONIST_MAIN,
        consultation: COMPLETE_CONSULTATION,
        patient: PATIENT_1,
        prescriptions: [APPROVED_RX],
        dispensings: [FULL_DISPENSING],
        diagnosticOrders: [],
        diagnosticResults: [],
        imagingOrders: [],
        imagingReports: [],
        invoices: [CONSULT_INVOICE],
        payments: [PAYMENT_CONSULT],
        refunds: [],
        followUps: [SCHEDULED_FOLLOW_UP],
      })
    ).toThrow(/only an authorized Doctor/i);

    expect(() =>
      buildVisitClosureRecord({
        actor: ADMIN_MAIN,
        consultation: COMPLETE_CONSULTATION,
        patient: PATIENT_1,
        prescriptions: [APPROVED_RX],
        dispensings: [FULL_DISPENSING],
        diagnosticOrders: [],
        diagnosticResults: [],
        imagingOrders: [],
        imagingReports: [],
        invoices: [CONSULT_INVOICE],
        payments: [PAYMENT_CONSULT],
        refunds: [],
        followUps: [SCHEDULED_FOLLOW_UP],
      })
    ).toThrow(/only an authorized Doctor/i);

    expect(() =>
      buildVisitClosureRecord({
        actor: DOCTOR_NORTH,
        consultation: COMPLETE_CONSULTATION,
        patient: PATIENT_1,
        prescriptions: [APPROVED_RX],
        dispensings: [FULL_DISPENSING],
        diagnosticOrders: [],
        diagnosticResults: [],
        imagingOrders: [],
        imagingReports: [],
        invoices: [CONSULT_INVOICE],
        payments: [PAYMENT_CONSULT],
        refunds: [],
        followUps: [SCHEDULED_FOLLOW_UP],
      })
    ).toThrow(/Branch isolation denied/i);
  });

  it('hard-blocks visit closure when mandatory clinical documentation is missing', () => {
    const incompleteConsultation: Consultation = {
      ...COMPLETE_CONSULTATION,
      chiefComplaints: ' ',
      diagnosis: '',
    };

    const readiness = evaluateVisitClosureReadiness({
      actor: DOCTOR_MAIN,
      consultation: incompleteConsultation,
      patient: PATIENT_1,
      prescriptions: [APPROVED_RX],
      dispensings: [FULL_DISPENSING],
      diagnosticOrders: [],
      diagnosticResults: [],
      imagingOrders: [],
      imagingReports: [],
      invoices: [CONSULT_INVOICE],
      payments: [PAYMENT_CONSULT],
      refunds: [],
      followUps: [SCHEDULED_FOLLOW_UP],
    });

    expect(readiness.documentationCheck.complete).toBe(false);
    expect(readiness.documentationCheck.missingFields).toEqual([
      'Chief complaints',
      'Clinical diagnosis',
    ]);
    expect(readiness.blockingReasons.length).toBeGreaterThan(0);

    expect(() =>
      buildVisitClosureRecord({
        actor: DOCTOR_MAIN,
        consultation: incompleteConsultation,
        patient: PATIENT_1,
        prescriptions: [APPROVED_RX],
        dispensings: [FULL_DISPENSING],
        diagnosticOrders: [],
        diagnosticResults: [],
        imagingOrders: [],
        imagingReports: [],
        invoices: [CONSULT_INVOICE],
        payments: [PAYMENT_CONSULT],
        refunds: [],
        followUps: [SCHEDULED_FOLLOW_UP],
        pendingNonCriticalJustification: 'Doctor reviewed patient completely.',
      })
    ).toThrow(/Mandatory clinical documentation incomplete/i);
  });

  it('requires Doctor justification when open non-critical items exist and preserves idempotency', () => {
    const unverifiedLabDraft: DiagnosticResultRecord = {
      id: 'dres-draft-1',
      reportNumber: 'RPT-100',
      orderId: 'lab-100',
      orderNumber: 'LAB-2026-100',
      sampleId: 'smp-100',
      patientId: 'pat-1',
      patientName: 'Rohan Mehta',
      consultationId: 'con-100',
      doctorName: 'Dr. Rajesh Sharma',
      orderingBranchId: 'branch-main',
      performingBranchId: 'branch-main',
      processingStatus: 'Processing',
      processingHistory: [],
      verificationStatus: 'Unverified',
      releasedToPatient: false,
      reportSummaryNotes: 'UNVERIFIED DRAFT NOTE MUST STAY HIDDEN',
      entries: [
        {
          testId: 'test-cbc',
          testCode: 'CBC01',
          testName: 'Complete Blood Count',
          parameterId: 'hb',
          parameterName: 'Hemoglobin',
          value: '11.2',
          numericValue: 11.2,
          unit: 'g/dL',
          referenceRangeConfigured: true,
          configuredRefMin: 13,
          configuredRefMax: 17,
          abnormalFlag: 'Low',
        },
      ],
      revisionNumber: 1,
      revisionHistory: [],
      createdAt: '2026-12-15T10:30:00Z',
      updatedAt: '2026-12-15T10:30:00Z',
    };

    expect(() =>
      buildVisitClosureRecord({
        actor: DOCTOR_MAIN,
        consultation: COMPLETE_CONSULTATION,
        patient: PATIENT_1,
        prescriptions: [APPROVED_RX],
        dispensings: [FULL_DISPENSING],
        diagnosticOrders: [LAB_ORDER_1],
        diagnosticResults: [unverifiedLabDraft],
        imagingOrders: [IMG_ORDER_1],
        imagingReports: [],
        invoices: [CONSULT_INVOICE],
        payments: [PAYMENT_CONSULT],
        refunds: [],
        followUps: [SCHEDULED_FOLLOW_UP],
        pendingNonCriticalJustification: 'ok',
      })
    ).toThrow(/Doctor justification/i);

    const closed = buildVisitClosureRecord({
      actor: DOCTOR_MAIN,
      consultation: COMPLETE_CONSULTATION,
      patient: PATIENT_1,
      prescriptions: [APPROVED_RX],
      dispensings: [FULL_DISPENSING],
      diagnosticOrders: [LAB_ORDER_1],
      diagnosticResults: [unverifiedLabDraft],
      imagingOrders: [IMG_ORDER_1],
      imagingReports: [],
      invoices: [CONSULT_INVOICE],
      payments: [PAYMENT_CONSULT],
      refunds: [],
      followUps: [SCHEDULED_FOLLOW_UP],
      pendingNonCriticalJustification:
        'Patient clinically stable; awaiting outpatient lab & X-ray reporting.',
      idempotencyKey: 'idem-con-100',
      nowIso: '2026-12-15T11:00:00Z',
    });

    expect(closed.id).toBe('vc_con-100');
    expect(closed.status).toBe('Closed');
    expect(closed.closedAtUtc).toBe('2026-12-15T11:00:00Z');
    expect(closed.investigationSummary.pendingLabCount).toBe(1);
    expect(closed.investigationSummary.pendingRadiologyCount).toBe(1);
    expect(closed.investigationSummary.items[0].verificationStatus).toBe(
      'Pending Verification — Not Final'
    );
    expect(JSON.stringify(closed.investigationSummary)).not.toContain('UNVERIFIED DRAFT NOTE');
    expect(JSON.stringify(closed.investigationSummary)).not.toContain('11.2');

    // Duplicate retry with same idempotencyKey returns existing record cleanly
    const replay = buildVisitClosureRecord({
      actor: DOCTOR_MAIN,
      consultation: COMPLETE_CONSULTATION,
      patient: PATIENT_1,
      prescriptions: [APPROVED_RX],
      dispensings: [FULL_DISPENSING],
      diagnosticOrders: [LAB_ORDER_1],
      diagnosticResults: [unverifiedLabDraft],
      imagingOrders: [IMG_ORDER_1],
      imagingReports: [],
      invoices: [CONSULT_INVOICE],
      payments: [PAYMENT_CONSULT],
      refunds: [],
      followUps: [SCHEDULED_FOLLOW_UP],
      existingClosure: closed,
      pendingNonCriticalJustification: 'Different text',
      idempotencyKey: 'idem-con-100',
      nowIso: '2026-12-15T11:05:00Z',
    });
    expect(replay).toBe(closed);

    // Non-idempotent duplicate closure attempt fails
    expect(() =>
      buildVisitClosureRecord({
        actor: DOCTOR_MAIN,
        consultation: COMPLETE_CONSULTATION,
        patient: PATIENT_1,
        prescriptions: [APPROVED_RX],
        dispensings: [FULL_DISPENSING],
        diagnosticOrders: [LAB_ORDER_1],
        diagnosticResults: [unverifiedLabDraft],
        imagingOrders: [IMG_ORDER_1],
        imagingReports: [],
        invoices: [CONSULT_INVOICE],
        payments: [PAYMENT_CONSULT],
        refunds: [],
        followUps: [SCHEDULED_FOLLOW_UP],
        existingClosure: closed,
        pendingNonCriticalJustification: 'Second attempt',
        idempotencyKey: 'other-key',
      })
    ).toThrow(/already closed/i);
  });

  it('keeps Draft Rx out of approved snapshots and separates verified vs unverified investigations', () => {
    const draftConsultation: Consultation = {
      ...COMPLETE_CONSULTATION,
      prescriptionStatus: 'Draft',
      dispensingStatus: 'Pending',
    };

    const unverifiedRadiologyReport: ImagingReportRecord = {
      id: 'irpt-100',
      reportNumber: 'IMG-RPT-100',
      orderId: 'img-100',
      orderNumber: 'IMG-2026-100',
      patientId: 'pat-1',
      patientName: 'Rohan Mehta',
      consultationId: 'con-100',
      doctorName: 'Dr. Rajesh Sharma',
      modality: 'X-Ray',
      studySummary: 'Chest X-Ray PA View',
      bodyRegion: 'Chest',
      orderingBranchId: 'branch-main',
      performingBranchId: 'branch-main',
      verificationStatus: 'Draft',
      authoredByUid: 'staff-rad-1',
      authoredByName: 'Tech Radiology',
      authoredByRole: 'Doctor',
      authoredAt: '2026-12-15T10:35:00Z',
      releasedToPatient: false,
      revisionNumber: 1,
      revisionHistory: [],
      findings: 'PRELIMINARY RADIOLOGY FINDING DO NOT EXPOSE',
      impression: 'PRELIMINARY IMPRESSION DO NOT EXPOSE',
      createdAt: '2026-12-15T10:35:00Z',
      updatedAt: '2026-12-15T10:35:00Z',
    };

    const verifiedLabReport: DiagnosticResultRecord = {
      id: 'dres-ver-1',
      reportNumber: 'RPT-VER-1',
      orderId: 'lab-100',
      orderNumber: 'LAB-2026-100',
      sampleId: 'smp-100',
      patientId: 'pat-1',
      patientName: 'Rohan Mehta',
      consultationId: 'con-100',
      doctorName: 'Dr. Rajesh Sharma',
      orderingBranchId: 'branch-main',
      performingBranchId: 'branch-main',
      processingStatus: 'Completed',
      processingHistory: [],
      verificationStatus: 'Verified',
      releasedToPatient: true,
      verifiedByUid: 'staff-doc-1',
      verifiedByName: 'Dr. Rajesh Sharma',
      verifiedAt: '2026-12-15T10:40:00Z',
      reportSummaryNotes: 'CBC within normal limits',
      entries: [
        {
          testId: 'test-cbc',
          testCode: 'CBC01',
          testName: 'Complete Blood Count',
          parameterId: 'hb',
          parameterName: 'Hemoglobin',
          value: '14.5',
          numericValue: 14.5,
          unit: 'g/dL',
          referenceRangeConfigured: true,
          configuredRefMin: 13,
          configuredRefMax: 17,
          abnormalFlag: 'Normal',
        },
      ],
      revisionNumber: 1,
      revisionHistory: [],
      createdAt: '2026-12-15T10:30:00Z',
      updatedAt: '2026-12-15T10:40:00Z',
    };

    const rxSummary = aggregateVisitPrescriptionStatus({
      consultation: draftConsultation,
      prescriptions: [{ ...APPROVED_RX, prescriptionStatus: 'Draft', dispensingStatus: 'Pending' }],
      dispensings: [],
    });
    expect(rxSummary.prescriptionStatus).toBe('Draft');
    expect(rxSummary.dispensingStatus).toBe('Pending');

    const invStatus = aggregateVisitInvestigationStatus({
      consultationId: 'con-100',
      diagnosticOrders: [LAB_ORDER_1],
      diagnosticResults: [verifiedLabReport],
      imagingOrders: [IMG_ORDER_1],
      imagingReports: [unverifiedRadiologyReport],
    });
    expect(invStatus.verifiedLabCount).toBe(1);
    expect(invStatus.pendingRadiologyCount).toBe(1);

    const draftSummary = saveDischargeSummaryDraft({
      actor: DOCTOR_MAIN,
      consultation: draftConsultation,
      patient: PATIENT_1,
      prescriptions: [{ ...APPROVED_RX, prescriptionStatus: 'Draft' }],
      diagnosticOrders: [LAB_ORDER_1],
      diagnosticResults: [verifiedLabReport],
      imagingOrders: [IMG_ORDER_1],
      imagingReports: [unverifiedRadiologyReport],
      followUps: [SCHEDULED_FOLLOW_UP],
      approvedDiagnosis: 'Acute viral upper respiratory tract infection',
      treatmentSummary: 'Symptomatic care and hydration.',
      followUpInstructions: 'Return in 7 days if fever persists.',
      patientFacingNotes: 'Rest well and stay hydrated.',
      nowIso: '2026-12-15T10:45:00Z',
    });

    // Draft Rx excluded from approved snapshot
    expect(draftSummary.approvedPrescriptions).toEqual([]);
    // Verified lab included, unverified radiology marked Pending Verification and findings scrubbed
    expect(draftSummary.investigationSummaries).toHaveLength(2);
    expect(draftSummary.investigationSummaries[0].verificationLabel).toBe('Verified Result');
    expect(draftSummary.investigationSummaries[0].verifiedSummary).toContain('14.5 g/dL');
    expect(draftSummary.investigationSummaries[1].verificationLabel).toBe(
      'Pending Verification — Not Final'
    );
    expect(draftSummary.investigationSummaries[1].verifiedSummary).toBeUndefined();
    expect(JSON.stringify(draftSummary)).not.toContain('PRELIMINARY RADIOLOGY FINDING');
  });

  it('enforces Doctor-signed immutability and versioned amendments with audit snapshots', () => {
    const draft = saveDischargeSummaryDraft({
      actor: DOCTOR_MAIN,
      consultation: COMPLETE_CONSULTATION,
      patient: PATIENT_1,
      prescriptions: [APPROVED_RX],
      diagnosticOrders: [],
      diagnosticResults: [],
      imagingOrders: [],
      imagingReports: [],
      followUps: [SCHEDULED_FOLLOW_UP],
      approvedDiagnosis: 'Acute viral URI',
      treatmentSummary: 'Paracetamol 650mg SOS + hydration',
      followUpInstructions: 'Review after 7 days',
      patientFacingNotes: 'Complete rest advised.',
      nowIso: '2026-12-15T10:50:00Z',
    });

    // Non-doctor cannot approve
    expect(() =>
      approveDischargeSummary({ actor: RECEPTIONIST_MAIN, summary: draft })
    ).toThrow(/only an authorized Doctor/i);

    const approved = approveDischargeSummary({
      actor: DOCTOR_MAIN,
      summary: draft,
      nowIso: '2026-12-15T10:55:00Z',
    });

    expect(approved.status).toBe('Approved');
    expect(approved.approvedByDoctorUid).toBe('staff-doc-1');
    expect(approved.versionNumber).toBe(1);
    expect(approved.approvedPrescriptions).toHaveLength(1);

    // Direct draft overwrite of an approved summary is forbidden
    expect(() =>
      saveDischargeSummaryDraft({
        actor: DOCTOR_MAIN,
        consultation: COMPLETE_CONSULTATION,
        patient: PATIENT_1,
        prescriptions: [APPROVED_RX],
        diagnosticOrders: [],
        diagnosticResults: [],
        imagingOrders: [],
        imagingReports: [],
        followUps: [SCHEDULED_FOLLOW_UP],
        existingSummary: approved,
        approvedDiagnosis: 'Edited directly',
        treatmentSummary: 'Bypass attempt',
        followUpInstructions: 'Bypass',
        patientFacingNotes: 'Bypass',
      })
    ).toThrow(/immutable/i);

    // Non-doctor cannot amend
    expect(() =>
      amendDischargeSummary({
        actor: ADMIN_MAIN,
        existingSummary: approved,
        amendmentReason: 'Admin tried clinical change',
        approvedDiagnosis: 'Changed',
        treatmentSummary: 'Changed',
        followUpInstructions: 'Changed',
        patientFacingNotes: 'Changed',
      })
    ).toThrow(/only an authorized Doctor/i);

    // Amendment preserves v1 snapshot and increments versionNumber
    const amended = amendDischargeSummary({
      actor: DOCTOR_MAIN,
      existingSummary: approved,
      amendmentReason: 'Clarified red-flag breathing return instructions for patient.',
      approvedDiagnosis: 'Acute viral URI (resolving)',
      treatmentSummary: 'Paracetamol 650mg SOS + steam inhalation',
      followUpInstructions: 'Review after 5 days or sooner if shortness of breath develops.',
      patientFacingNotes: 'Seek urgent evaluation if high fever or breathlessness occurs.',
      nowIso: '2026-12-15T12:00:00Z',
    });

    expect(amended.versionNumber).toBe(2);
    expect(amended.isAmended).toBe(true);
    expect(amended.revisionHistory).toHaveLength(1);
    expect(amended.revisionHistory[0].previousApprovedDiagnosis).toBe('Acute viral URI');
    expect(amended.revisionHistory[0].amendmentReason).toContain('Clarified red-flag');
  });

  it('reconciles per-visit billing using integer paise, flags discrepancies, and restricts resolution to Accountant/Admin', () => {
    const labInv1: Invoice = {
      id: 'inv-lab-1',
      invoiceNumber: 'INV-LAB-1',
      patientId: 'pat-1',
      patientName: 'Rohan Mehta',
      patientPhone: '9876543210',
      date: '2026-12-15',
      time: '10:15 AM',
      type: 'diagnostic_only',
      items: [],
      consultationFee: 0,
      serviceFee: 400,
      subtotal: 400,
      discountAmount: 0,
      taxAmount: 20,
      grandTotal: 420.5,
      paidAmount: 200,
      paymentMode: 'Cash',
      paymentStatus: 'Partial',
      billedBy: 'Anita Desk',
      consultationId: 'con-100',
      diagnosticOrderId: 'lab-100',
      branchId: 'branch-main',
    };

    // Duplicate invoice referencing the same diagnosticOrderId
    const labInvDup: Invoice = {
      ...labInv1,
      id: 'inv-lab-2',
      invoiceNumber: 'INV-LAB-2',
      paidAmount: 420.5,
      paymentStatus: 'Paid',
    };

    const payLab1: PaymentRecord = {
      id: 'pay-lab-1',
      paymentId: 'PAY-LAB-1',
      invoiceId: 'inv-lab-1',
      invoiceNumber: 'INV-LAB-1',
      patientId: 'pat-1',
      patientName: 'Rohan Mehta',
      amount: 200,
      paymentMode: 'Cash',
      paymentStatus: 'Partial',
      timestamp: '2026-12-15T10:20:00Z',
      date: '2026-12-15',
      status: 'Success',
      collectedBy: 'Anita Desk',
      branchId: 'branch-main',
    };

    const payLab2: PaymentRecord = {
      id: 'pay-lab-2',
      paymentId: 'PAY-LAB-2',
      invoiceId: 'inv-lab-2',
      invoiceNumber: 'INV-LAB-2',
      patientId: 'pat-1',
      patientName: 'Rohan Mehta',
      amount: 420.5,
      paymentMode: 'UPI',
      paymentStatus: 'Paid',
      timestamp: '2026-12-15T10:25:00Z',
      date: '2026-12-15',
      status: 'Success',
      collectedBy: 'Anita Desk',
      branchId: 'branch-main',
    };

    const approvedRefund: BillingRefund = {
      id: 'ref-100',
      refundNumber: 'CRN-100',
      invoiceId: 'inv-lab-2',
      invoiceNumber: 'INV-LAB-2',
      patientId: 'pat-1',
      patientName: 'Rohan Mehta',
      amount: 100.25,
      refundMode: 'UPI',
      reason: 'Duplicate billing partial credit',
      status: 'Approved',
      date: '2026-12-15',
      createdBy: 'Suresh Accounts',
    };

    const summary = reconcileVisitBillingPaise({
      consultation: COMPLETE_CONSULTATION,
      invoices: [CONSULT_INVOICE, labInv1, labInvDup],
      payments: [PAYMENT_CONSULT, payLab1, payLab2],
      refunds: [approvedRefund],
      diagnosticOrders: [LAB_ORDER_1],
      imagingOrders: [],
      prescriptions: [APPROVED_RX],
      dispensings: [FULL_DISPENSING],
    });

    // 500.00 + 420.50 + 420.50 = 1341.00 = 134100 paise
    expect(summary.grossBilledPaise).toBe(134100);
    expect(summary.consultationPaise).toBe(50000);
    expect(summary.laboratoryPaise).toBe(84100);
    // 500 + 200 + 420.50 = 1120.50 = 112050 paise
    expect(summary.paymentsReceivedPaise).toBe(112050);
    expect(summary.approvedRefundsPaise).toBe(10025);
    expect(summary.netCollectedPaise).toBe(102025);
    expect(summary.outstandingBalancePaise).toBe(22050);
    expect(summary.hasDiscrepancy).toBe(true);
    expect(summary.reconciliationStatus).toBe('Discrepancy Flagged');
    expect(summary.duplicateInvoiceWarnings[0]).toContain('INV-LAB-1, INV-LAB-2');

    // Visit closure still permitted cleanly with Doctor justification while flagging finance discrepancy
    const closure = buildVisitClosureRecord({
      actor: DOCTOR_MAIN,
      consultation: COMPLETE_CONSULTATION,
      patient: PATIENT_1,
      prescriptions: [APPROVED_RX],
      dispensings: [FULL_DISPENSING],
      diagnosticOrders: [],
      diagnosticResults: [],
      imagingOrders: [],
      imagingReports: [],
      invoices: [CONSULT_INVOICE, labInv1, labInvDup],
      payments: [PAYMENT_CONSULT, payLab1, payLab2],
      refunds: [approvedRefund],
      followUps: [SCHEDULED_FOLLOW_UP],
      pendingNonCriticalJustification: 'Billing office reviewing duplicate diagnostic invoice.',
      nowIso: '2026-12-15T11:45:00Z',
    });

    // Doctor cannot resolve financial discrepancy
    expect(() =>
      resolveVisitBillingDiscrepancy({
        actor: DOCTOR_MAIN,
        closure,
        resolutionNotes: 'Trying to resolve finance flag',
      })
    ).toThrow(/only an Accountant or Clinic Admin/i);

    // Accountant can resolve billing discrepancy in their branch
    const resolved = resolveVisitBillingDiscrepancy({
      actor: ACCOUNTANT_MAIN,
      closure,
      resolutionNotes: 'Credit note issued and duplicate receipt reconciled.',
      nowIso: '2026-12-15T12:30:00Z',
    });

    expect(resolved.billingSummary.hasDiscrepancy).toBe(false);
    expect(resolved.billingSummary.resolvedByUid).toBe('staff-acc-1');
    expect(resolved.auditTrail.some((a) => a.action === 'Billing Discrepancy Resolved')).toBe(true);
  });

  it('builds Patient Portal view strictly scoped to patient ownership, Approved summaries, and zero unverified leaks', () => {
    const draftSummaryForPat1 = saveDischargeSummaryDraft({
      actor: DOCTOR_MAIN,
      consultation: COMPLETE_CONSULTATION,
      patient: PATIENT_1,
      prescriptions: [APPROVED_RX],
      diagnosticOrders: [LAB_ORDER_1],
      diagnosticResults: [],
      imagingOrders: [IMG_ORDER_1],
      imagingReports: [],
      followUps: [SCHEDULED_FOLLOW_UP],
      approvedDiagnosis: 'Draft diagnosis not released yet',
      treatmentSummary: 'Draft treatment',
      followUpInstructions: 'Draft instructions',
      patientFacingNotes: 'INTERNAL DRAFT NOTE',
    });

    const otherPatientConsultation: Consultation = {
      ...COMPLETE_CONSULTATION,
      id: 'con-other-pat',
      patientId: 'pat-2',
      patientName: 'Meera Kapoor',
      diagnosis: 'OTHER PATIENT SECRET DIAGNOSIS',
    };

    const unverifiedLab: DiagnosticResultRecord = {
      id: 'dres-unver-portal',
      reportNumber: 'RPT-UNVER',
      orderId: 'lab-100',
      orderNumber: 'LAB-2026-100',
      sampleId: 'smp-100',
      patientId: 'pat-1',
      patientName: 'Rohan Mehta',
      consultationId: 'con-100',
      doctorName: 'Dr. Rajesh Sharma',
      orderingBranchId: 'branch-main',
      performingBranchId: 'branch-main',
      processingStatus: 'Processing',
      processingHistory: [],
      verificationStatus: 'Unverified',
      releasedToPatient: false,
      reportSummaryNotes: 'SECRET UNVERIFIED LAB FINDING',
      entries: [],
      revisionNumber: 1,
      revisionHistory: [],
      createdAt: '2026-12-15T10:30:00Z',
      updatedAt: '2026-12-15T10:30:00Z',
    };

    const closurePat1 = buildVisitClosureRecord({
      actor: DOCTOR_MAIN,
      consultation: COMPLETE_CONSULTATION,
      patient: PATIENT_1,
      prescriptions: [APPROVED_RX],
      dispensings: [FULL_DISPENSING],
      diagnosticOrders: [LAB_ORDER_1],
      diagnosticResults: [unverifiedLab],
      imagingOrders: [IMG_ORDER_1],
      imagingReports: [],
      invoices: [CONSULT_INVOICE],
      payments: [PAYMENT_CONSULT],
      refunds: [],
      followUps: [SCHEDULED_FOLLOW_UP],
      pendingNonCriticalJustification: 'INTERNAL STAFF DISCREPANCY NOTE',
    });

    const views = buildPatientPortalVisitSummaries({
      linkedPatientDocId: 'pat-1',
      linkedPatientCode: 'SC-2026-1001',
      consultations: [COMPLETE_CONSULTATION, otherPatientConsultation],
      visitClosures: [closurePat1],
      dischargeSummaries: [draftSummaryForPat1],
      prescriptions: [APPROVED_RX],
      dispensings: [FULL_DISPENSING],
      diagnosticOrders: [LAB_ORDER_1],
      diagnosticResults: [unverifiedLab],
      imagingOrders: [IMG_ORDER_1],
      imagingReports: [],
      followUps: [SCHEDULED_FOLLOW_UP],
      invoices: [CONSULT_INVOICE],
      payments: [PAYMENT_CONSULT],
      refunds: [],
    });

    expect(views).toHaveLength(1);
    const viewStr = JSON.stringify(views[0]);
    expect(views[0].dischargeSummary).toBeUndefined();
    expect(views[0].verifiedLabReports).toHaveLength(0);
    expect(views[0].pendingInvestigationsNotice).toEqual([
      'Lab (LAB-2026-100): Pending Verification — Not Final',
      'Imaging (IMG-2026-100): Pending Verification — Not Final',
    ]);
    expect(viewStr).not.toContain('OTHER PATIENT SECRET DIAGNOSIS');
    expect(viewStr).not.toContain('INTERNAL DRAFT NOTE');
    expect(viewStr).not.toContain('SECRET UNVERIFIED LAB FINDING');
    expect(viewStr).not.toContain('INTERNAL STAFF DISCREPANCY NOTE');
  });

  it('computes Zero-PII dashboard metrics and reports null with unavailableSources when inputs are missing', () => {
    const metricsMissing = computeVisitClosureDashboardMetrics({
      consultations: [COMPLETE_CONSULTATION],
      visitClosures: null,
      dischargeSummaries: null,
      followUps: [SCHEDULED_FOLLOW_UP],
      diagnosticOrders: [LAB_ORDER_1],
      diagnosticResults: [],
      imagingOrders: [IMG_ORDER_1],
      imagingReports: [],
      invoices: null,
      payments: null,
      todayIso: '2026-12-15',
      branchId: 'branch-main',
    });

    expect(metricsMissing.visitsAwaitingClosure).toBeNull();
    expect(metricsMissing.visitsClosedToday).toBeNull();
    expect(metricsMissing.outstandingBillingItemsCount).toBeNull();
    expect(metricsMissing.dischargeSummariesAwaitingApprovalCount).toBeNull();
    expect(metricsMissing.unavailableSources).toEqual(
      expect.arrayContaining(['visitClosures', 'dischargeSummaries', 'billing'])
    );
    expect(JSON.stringify(metricsMissing)).not.toContain('Rohan Mehta');
  });

  it('generates Zero-PHI privacy-safe notification messages', () => {
    const closure = buildVisitClosureRecord({
      actor: DOCTOR_MAIN,
      consultation: COMPLETE_CONSULTATION,
      patient: PATIENT_1,
      prescriptions: [APPROVED_RX],
      dispensings: [FULL_DISPENSING],
      diagnosticOrders: [],
      diagnosticResults: [],
      imagingOrders: [],
      imagingReports: [],
      invoices: [CONSULT_INVOICE],
      payments: [PAYMENT_CONSULT],
      refunds: [],
      followUps: [SCHEDULED_FOLLOW_UP],
      pendingNonCriticalJustification: 'Summary drafted separately.',
      nowIso: '2026-12-15T11:00:00Z',
    });

    const draft = saveDischargeSummaryDraft({
      actor: DOCTOR_MAIN,
      consultation: COMPLETE_CONSULTATION,
      patient: PATIENT_1,
      prescriptions: [APPROVED_RX],
      diagnosticOrders: [],
      diagnosticResults: [],
      imagingOrders: [],
      imagingReports: [],
      followUps: [SCHEDULED_FOLLOW_UP],
      approvedDiagnosis: 'Sensitive Clinical Diagnosis XYZ',
      treatmentSummary: 'Sensitive Medication Regimen ABC',
      followUpInstructions: 'Return in 7 days',
      patientFacingNotes: 'Take rest',
    });
    const approved = approveDischargeSummary({ actor: DOCTOR_MAIN, summary: draft });

    const n1 = buildVisitClosureNotification({ recipientUid: 'patient-uid-1', closure });
    const n2 = buildDischargeSummaryNotification({ recipientUid: 'patient-uid-1', summary: approved });
    const n3 = buildBillingDiscrepancyNotification({ closure });

    for (const notif of [n1, n2, n3]) {
      const text = `${notif.title} ${notif.message}`;
      expect(text).not.toContain('Sensitive Clinical Diagnosis');
      expect(text).not.toContain('Sensitive Medication Regimen');
      expect(text).not.toContain('Rohan Mehta');
      expect(text).not.toContain('Acute viral');
    }
  });
});
