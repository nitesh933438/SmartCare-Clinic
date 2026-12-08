/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  amendVerifiedImagingReport,
  attachDocumentToImagingReport,
  buildImagingAppointmentRecord,
  buildImagingOrderRecord,
  buildOrUpdateImagingReportDraft,
  cancelImagingOrder,
  computeConsultationPlusImagingTotalsPaise,
  computeImagingOrderTotalsPaise,
  detectImagingAppointmentConflict,
  filterImagingAppointmentsForPatient,
  filterReleasedImagingReportsForPatient,
  IMAGING_STORAGE_LIMITATIONS_NOTE,
  isImagingTestAvailableAtBranch,
  RadiologyActor,
  redactImagingOrderForRole,
  redactImagingReportForRole,
  rescheduleImagingAppointment,
  transitionImagingOrderWorkflow,
  updateImagingAppointmentStatus,
  validateImagingOrderForBilling,
  validateImagingTestInput,
  verifyImagingReportByDoctor,
} from '../../src/lib/radiology';
import { computeIncomeSummary } from '../../src/lib/financeMath';
import { validateDocumentUploadCandidate } from '../../src/lib/patientDocuments';
import {
  buildNotificationDedupKey,
  createSafeNotification,
} from '../../src/lib/notifications';
import { createAuditLogRecord } from '../../src/lib/auditLogger';
import {
  BillingRefund,
  Consultation,
  ImagingAppointment,
  ImagingOrder,
  ImagingReportAttachmentRef,
  ImagingReportRecord,
  ImagingTestCatalogItem,
  Invoice,
  Patient,
  PaymentRecord,
} from '../../src/types/clinic';

describe('Phase 36 — Radiology & Imaging Management', () => {
  const doctorActor: RadiologyActor = {
    uid: 'doc-uid-1',
    name: 'Dr. Rajesh Sharma',
    role: 'Doctor',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main', 'branch-north'],
  };

  const adminActor: RadiologyActor = {
    uid: 'adm-uid-1',
    name: 'Dr. Admin',
    role: 'Admin',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main', 'branch-north'],
  };

  const receptionistActor: RadiologyActor = {
    uid: 'rec-uid-1',
    name: 'Anita Desk',
    role: 'Receptionist',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    labAuthorized: false,
  };

  const imagingTechActor: RadiologyActor = {
    uid: 'tech-uid-1',
    name: 'Kiran Imaging Tech',
    role: 'Pharmacist',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    labAuthorized: true,
  };

  const accountantActor: RadiologyActor = {
    uid: 'acct-uid-1',
    name: 'Suresh Accounts',
    role: 'Accountant',
    status: 'active',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
  };

  const activePatient: Patient = {
    id: 'pat-1',
    patientId: 'SC-2026-1001',
    name: 'Rohan Mehta',
    phone: '9876543210',
    age: 34,
    gender: 'Male',
    status: 'Active',
    bloodGroup: 'O+',
    address: '123 Main Rd, Bengaluru',
    registrationDate: '2026-01-01',
    lastVisit: '2026-06-01',
    allergies: [],
    chronicConditions: [],
    emergencyContact: { name: 'Meera Mehta', phone: '9876543219', relationship: 'Spouse' },
  };

  const archivedPatient: Patient = {
    ...activePatient,
    id: 'pat-arch',
    patientId: 'SC-2026-9999',
    name: 'Archived Patient',
    status: 'Archived',
  };

  const consultation: Consultation = {
    id: 'cons-1',
    patientId: 'pat-1',
    patientName: 'Rohan Mehta',
    doctorId: 'doc-1',
    doctorName: 'Dr. Rajesh Sharma',
    date: '2026-06-25',
    vitals: {
      bloodPressure: '120/80',
      pulse: 74,
      temperature: 98.4,
      weight: 72,
      spo2: 99,
    },
    chiefComplaints: 'Persistent cough and mild chest tightness',
    diagnosis: 'Lower respiratory tract evaluation',
    prescriptions: [],
    clinicalNotes: 'Chest radiograph ordered.',
    followUpDays: 5,
    prescriptionStatus: 'Approved',
    branchId: 'branch-main',
  };

  const xrayTestMainOnly: ImagingTestCatalogItem = {
    id: 'img-xray-chest',
    testCode: 'XR-CHEST',
    name: 'X-Ray Chest PA View',
    modality: 'X-Ray',
    bodyRegion: 'Chest / Thorax',
    preparationInstructions: 'Remove metallic jewelry before scan.',
    turnaroundHours: 4,
    price: 650,
    taxPercent: 5,
    branchIds: ['branch-main'],
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };

  const ctTestNorthOnly: ImagingTestCatalogItem = {
    id: 'img-ct-brain',
    testCode: 'CT-BRAIN',
    name: 'CT Brain Plain',
    modality: 'CT',
    bodyRegion: 'Head / Brain',
    preparationInstructions: '4 hours fasting if contrast requested later.',
    turnaroundHours: 12,
    price: 3200,
    taxPercent: 5,
    branchIds: ['branch-north'],
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };

  const inactiveUsgTest: ImagingTestCatalogItem = {
    id: 'img-usg-abd',
    testCode: 'USG-ABD',
    name: 'Ultrasound Whole Abdomen',
    modality: 'Ultrasound',
    bodyRegion: 'Abdomen',
    preparationInstructions: 'Full bladder + 6 hours fasting.',
    turnaroundHours: 6,
    price: 1400,
    taxPercent: 0,
    branchIds: ['branch-main'],
    active: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };

  const catalog = [xrayTestMainOnly, ctTestNorthOnly, inactiveUsgTest];

  it('validates imaging catalogue entries, enforces unique codes, custom Other category, and strict branch configuration', () => {
    const validated = validateImagingTestInput({
      input: {
        testCode: ' bmd-spine ',
        name: 'DEXA Bone Mineral Density',
        modality: 'Other',
        customCategory: 'Bone Densitometry (DEXA)',
        bodyRegion: 'Lumbar Spine & Hip',
        preparationInstructions: 'Avoid calcium supplements 24 hours prior.',
        turnaroundHours: 24,
        price: 1850.5,
        taxPercent: 5,
        branchIds: ['branch-main'],
        active: true,
      },
      existingTests: catalog,
    });

    expect(validated.testCode).toBe('BMD-SPINE');
    expect(validated.customCategory).toBe('Bone Densitometry (DEXA)');
    expect(validated.price).toBe(1850.5);

    // Duplicate code rejected
    expect(() =>
      validateImagingTestInput({
        input: {
          testCode: 'xr-chest',
          name: 'Duplicate X-Ray',
          modality: 'X-Ray',
          bodyRegion: 'Chest',
          preparationInstructions: 'None',
          turnaroundHours: 2,
          price: 500,
          taxPercent: 0,
          branchIds: ['branch-main'],
          active: true,
        },
        existingTests: catalog,
      })
    ).toThrow(/already exists/i);

    // Custom category required for Other
    expect(() =>
      validateImagingTestInput({
        input: {
          testCode: 'PET-WB',
          name: 'Whole Body PET',
          modality: 'Other',
          bodyRegion: 'Whole Body',
          preparationInstructions: '6h fasting',
          turnaroundHours: 48,
          price: 12000,
          taxPercent: 5,
          branchIds: ['branch-main'],
          active: true,
        },
        existingTests: catalog,
      })
    ).toThrow(/category/i);

    // Strict branch availability — never assume a modality is available at an unconfigured branch
    expect(isImagingTestAvailableAtBranch(xrayTestMainOnly, 'branch-main')).toBe(true);
    expect(isImagingTestAvailableAtBranch(xrayTestMainOnly, 'branch-north')).toBe(false);
    expect(isImagingTestAvailableAtBranch(ctTestNorthOnly, 'branch-main')).toBe(false);
    expect(isImagingTestAvailableAtBranch(inactiveUsgTest, 'branch-main')).toBe(false);
  });

  it('restricts imaging order creation to active Doctors, blocks unconfigured branches/archived patients, and prevents duplicates', () => {
    // Non-doctors denied
    for (const nonDoc of [adminActor, receptionistActor, imagingTechActor, accountantActor]) {
      expect(() =>
        buildImagingOrderRecord({
          actor: nonDoc,
          orderNumber: 'IMG-2026-0001',
          patient: activePatient,
          consultation,
          catalog,
          selectedTestIds: [xrayTestMainOnly.id],
          clinicalIndication: 'Cough > 2 weeks',
          priority: 'Routine',
          orderingBranchId: 'branch-main',
          performingBranchId: 'branch-main',
          existingOrders: [],
        })
      ).toThrow(/Only an active Doctor/i);
    }

    // Archived patient blocked
    expect(() =>
      buildImagingOrderRecord({
        actor: doctorActor,
        orderNumber: 'IMG-2026-0002',
        patient: archivedPatient,
        consultation: { ...consultation, patientId: archivedPatient.id },
        catalog,
        selectedTestIds: [xrayTestMainOnly.id],
        clinicalIndication: 'Rule out pneumonia',
        priority: 'Urgent',
        orderingBranchId: 'branch-main',
        performingBranchId: 'branch-main',
        existingOrders: [],
      })
    ).toThrow(/archived patient/i);

    // Unconfigured modality at branch-main blocked
    expect(() =>
      buildImagingOrderRecord({
        actor: doctorActor,
        orderNumber: 'IMG-2026-0003',
        patient: activePatient,
        consultation,
        catalog,
        selectedTestIds: [ctTestNorthOnly.id],
        clinicalIndication: 'Headache evaluation',
        priority: 'Routine',
        orderingBranchId: 'branch-main',
        performingBranchId: 'branch-main',
        existingOrders: [],
      })
    ).toThrow(/not configured as available at branch/i);

    // Valid order with idempotency key
    const first = buildImagingOrderRecord({
      actor: doctorActor,
      orderNumber: 'IMG-2026-0004',
      patient: activePatient,
      consultation,
      catalog,
      selectedTestIds: [xrayTestMainOnly.id],
      clinicalIndication: 'Rule out lower lobe consolidation',
      priority: 'Urgent',
      orderingBranchId: 'branch-main',
      performingBranchId: 'branch-main',
      assignedFacility: 'Main Clinic Digital X-Ray Suite',
      existingOrders: [],
      idempotencyKey: 'idem-cons-1-xr-chest',
    });
    expect(first.wasIdempotentHit).toBe(false);
    expect(first.order.status).toBe('Ordered');
    expect(first.order.billingStatus).toBe('Unbilled');

    // Repeated submission with same idempotencyKey returns existing order (no duplicate created)
    const idempotentRetry = buildImagingOrderRecord({
      actor: doctorActor,
      orderNumber: 'IMG-2026-0005',
      patient: activePatient,
      consultation,
      catalog,
      selectedTestIds: [xrayTestMainOnly.id],
      clinicalIndication: 'Rule out lower lobe consolidation',
      priority: 'Urgent',
      orderingBranchId: 'branch-main',
      performingBranchId: 'branch-main',
      existingOrders: [first.order],
      idempotencyKey: 'idem-cons-1-xr-chest',
    });
    expect(idempotentRetry.wasIdempotentHit).toBe(true);
    expect(idempotentRetry.order.id).toBe(first.order.id);

    // Distinct idempotencyKey ordering exact same procedure in same consultation is blocked unless explicit override
    expect(() =>
      buildImagingOrderRecord({
        actor: doctorActor,
        orderNumber: 'IMG-2026-0006',
        patient: activePatient,
        consultation,
        catalog,
        selectedTestIds: [xrayTestMainOnly.id],
        clinicalIndication: 'Duplicate double click',
        priority: 'Routine',
        orderingBranchId: 'branch-main',
        performingBranchId: 'branch-main',
        existingOrders: [first.order],
      })
    ).toThrow(/Duplicate imaging order prevented/i);

    // Cancel requires Doctor/Admin + documented reason (>= 5 chars)
    expect(() =>
      cancelImagingOrder({ actor: receptionistActor, order: first.order, reason: 'Patient left' })
    ).toThrow(/Only an active Doctor or Clinic Admin/i);

    const cancelled = cancelImagingOrder({
      actor: doctorActor,
      order: first.order,
      reason: 'Clinical indication resolved prior to scan',
    });
    expect(cancelled.status).toBe('Cancelled');
    expect(cancelled.billingStatus).toBe('Cancelled');
  });

  it('prevents modality/branch scheduling conflicts, never auto-moves existing appointments, and handles rescheduling & cancellation', () => {
    const { order } = buildImagingOrderRecord({
      actor: doctorActor,
      orderNumber: 'IMG-2026-0010',
      patient: activePatient,
      consultation,
      catalog,
      selectedTestIds: [xrayTestMainOnly.id],
      clinicalIndication: 'Chest cough evaluation',
      priority: 'Routine',
      orderingBranchId: 'branch-main',
      performingBranchId: 'branch-main',
      existingOrders: [],
    });

    const firstSchedule = buildImagingAppointmentRecord({
      actor: receptionistActor,
      appointmentNumber: 'IMG-APT-001',
      order,
      catalog,
      existingAppointments: [],
      scheduledDate: '2026-06-26',
      scheduledTime: '10:00 AM',
      durationMinutes: 30,
      roomOrUnit: 'X-Ray Bay 1',
      confirmImmediately: true,
    });
    expect(firstSchedule.appointment.status).toBe('Confirmed');
    expect(firstSchedule.updatedOrder.status).toBe('Scheduled');
    expect(firstSchedule.appointment.preparationInstructions).toContain('Remove metallic jewelry');

    const secondOrderRes = buildImagingOrderRecord({
      actor: doctorActor,
      orderNumber: 'IMG-2026-0011',
      patient: { ...activePatient, id: 'pat-2', patientId: 'SC-2026-1002', name: 'Meera Kapoor' },
      consultation: { ...consultation, id: 'cons-2', patientId: 'pat-2', patientName: 'Meera Kapoor' },
      catalog,
      selectedTestIds: [xrayTestMainOnly.id],
      clinicalIndication: 'Pre-op chest clearance',
      priority: 'Routine',
      orderingBranchId: 'branch-main',
      performingBranchId: 'branch-main',
      existingOrders: [firstSchedule.updatedOrder],
    });

    // Overlapping time on same branch/modality/room must fail — never move existing appointment
    expect(() =>
      buildImagingAppointmentRecord({
        actor: receptionistActor,
        appointmentNumber: 'IMG-APT-002',
        order: secondOrderRes.order,
        catalog,
        existingAppointments: [firstSchedule.appointment],
        scheduledDate: '2026-06-26',
        scheduledTime: '10:15 AM',
        durationMinutes: 30,
        roomOrUnit: 'X-Ray Bay 1',
      })
    ).toThrow(/Existing appointments are never moved automatically/i);
    expect(firstSchedule.appointment.scheduledTime).toBe('10:00 AM');

    // Different explicit room/unit allows concurrent X-Ray slot
    const conflictCheckDistinctRoom = detectImagingAppointmentConflict({
      existingAppointments: [firstSchedule.appointment],
      branchId: 'branch-main',
      modality: 'X-Ray',
      scheduledDate: '2026-06-26',
      scheduledTime: '10:15 AM',
      durationMinutes: 30,
      roomOrUnit: 'X-Ray Bay 2',
    });
    expect(conflictCheckDistinctRoom).toBeNull();

    // Book second appointment cleanly at 11:00 AM, then confirm & reschedule with conflict check
    const secondSchedule = buildImagingAppointmentRecord({
      actor: receptionistActor,
      appointmentNumber: 'IMG-APT-002',
      order: secondOrderRes.order,
      catalog,
      existingAppointments: [firstSchedule.appointment],
      scheduledDate: '2026-06-26',
      scheduledTime: '11:00 AM',
      durationMinutes: 30,
      roomOrUnit: 'X-Ray Bay 1',
      confirmImmediately: false,
    });
    expect(secondSchedule.appointment.status).toBe('Scheduled');

    const confirmedSecond = updateImagingAppointmentStatus({
      actor: receptionistActor,
      appointment: secondSchedule.appointment,
      nextStatus: 'Confirmed',
    });
    expect(confirmedSecond.status).toBe('Confirmed');

    // Rescheduling second appointment into first's 10:00 AM slot fails
    expect(() =>
      rescheduleImagingAppointment({
        actor: receptionistActor,
        appointment: confirmedSecond,
        existingAppointments: [firstSchedule.appointment, confirmedSecond],
        newDate: '2026-06-26',
        newTime: '10:00 AM',
        reason: 'Patient requested earlier slot',
      })
    ).toThrow(/Reschedule conflict/i);

    // Rescheduling to open 12:00 PM slot succeeds and preserves previous slot metadata
    const rescheduled = rescheduleImagingAppointment({
      actor: receptionistActor,
      appointment: confirmedSecond,
      existingAppointments: [firstSchedule.appointment, confirmedSecond],
      newDate: '2026-06-26',
      newTime: '12:00 PM',
      reason: 'Patient requested noon slot',
    });
    expect(rescheduled.status).toBe('Rescheduled');
    expect(rescheduled.rescheduledFromTime).toBe('11:00 AM');
    expect(rescheduled.scheduledTime).toBe('12:00 PM');

    const cancelledApt = updateImagingAppointmentStatus({
      actor: receptionistActor,
      appointment: rescheduled,
      nextStatus: 'Cancelled',
      reason: 'Patient postponed visit',
    });
    expect(cancelledApt.status).toBe('Cancelled');
  });

  it('executes full 10-stage workflow transitions, honest acquisition note, report verification, amendment history, and Patient Portal isolation', () => {
    const ordered = buildImagingOrderRecord({
      actor: doctorActor,
      orderNumber: 'IMG-2026-0020',
      patient: activePatient,
      consultation,
      catalog,
      selectedTestIds: [xrayTestMainOnly.id],
      clinicalIndication: 'Productive cough evaluation',
      priority: 'STAT',
      orderingBranchId: 'branch-main',
      performingBranchId: 'branch-main',
      existingOrders: [],
    }).order;

    const scheduled = buildImagingAppointmentRecord({
      actor: receptionistActor,
      appointmentNumber: 'IMG-APT-020',
      order: ordered,
      catalog,
      existingAppointments: [],
      scheduledDate: '2026-06-27',
      scheduledTime: '09:30 AM',
      durationMinutes: 20,
    });

    // Stage 3: Check-in by receptionist
    const checkedIn = transitionImagingOrderWorkflow({
      actor: receptionistActor,
      order: scheduled.updatedOrder,
      nextStatus: 'Patient Checked In',
      appointment: scheduled.appointment,
    });
    expect(checkedIn.updatedOrder.status).toBe('Patient Checked In');
    expect(checkedIn.updatedAppointment?.status).toBe('Checked In');

    // Receptionist CANNOT operate imaging procedure execution
    expect(() =>
      transitionImagingOrderWorkflow({
        actor: receptionistActor,
        order: checkedIn.updatedOrder,
        nextStatus: 'Procedure In Progress',
      })
    ).toThrow(/Authorized imaging\/clinical staff required/i);

    // Invalid status jump blocked
    expect(() =>
      transitionImagingOrderWorkflow({
        actor: doctorActor,
        order: checkedIn.updatedOrder,
        nextStatus: 'Report Verified',
      })
    ).toThrow(/Invalid imaging workflow transition/i);

    // Stage 4: Procedure In Progress
    const inProgress = transitionImagingOrderWorkflow({
      actor: imagingTechActor,
      order: checkedIn.updatedOrder,
      nextStatus: 'Procedure In Progress',
      appointment: checkedIn.updatedAppointment,
    });
    expect(inProgress.updatedOrder.status).toBe('Procedure In Progress');

    // Stage 5: Images Acquired — must carry explicit manual-confirmation honesty note (no fake PACS/hardware claim)
    const acquired = transitionImagingOrderWorkflow({
      actor: imagingTechActor,
      order: inProgress.updatedOrder,
      nextStatus: 'Images Acquired',
      appointment: checkedIn.updatedAppointment,
    });
    expect(acquired.updatedOrder.status).toBe('Images Acquired');
    expect(acquired.updatedOrder.workflowHistory.at(-1)?.notes).toContain(
      'no live PACS/scanner hardware link'
    );
    expect(acquired.updatedAppointment?.status).toBe('Completed');

    // Stage 6: Reporting Pending
    const reportingPending = transitionImagingOrderWorkflow({
      actor: imagingTechActor,
      order: acquired.updatedOrder,
      nextStatus: 'Reporting Pending',
    });
    expect(reportingPending.updatedOrder.status).toBe('Reporting Pending');

    // Empty findings rejected (no auto-generated diagnoses)
    expect(() =>
      buildOrUpdateImagingReportDraft({
        actor: imagingTechActor,
        order: reportingPending.updatedOrder,
        reportNumber: 'IMG-RPT-020',
        findings: ' ',
        impression: ' ',
      })
    ).toThrow(/entered manually/i);

    // Stage 7: Draft Report by authorized imaging staff
    const drafted = buildOrUpdateImagingReportDraft({
      actor: imagingTechActor,
      order: reportingPending.updatedOrder,
      reportNumber: 'IMG-RPT-020',
      findings: 'Both lung fields clear. Costophrenic angles sharp. Cardiothoracic ratio within limits.',
      impression: 'Unremarkable chest radiograph PA view.',
      internalTechnologistNotes: 'Exposed at 110 kVp, 2.5 mAs; minimal patient motion.',
    });
    expect(drafted.report.verificationStatus).toBe('Draft');
    expect(drafted.report.releasedToPatient).toBe(false);
    expect(drafted.updatedOrder.status).toBe('Report Drafted');

    // Draft report MUST NOT appear in Patient Portal
    expect(filterReleasedImagingReportsForPatient([drafted.report], activePatient.id)).toHaveLength(0);

    // Non-Doctor (Admin / Tech / Receptionist) CANNOT verify or release report
    for (const nonVerifier of [adminActor, imagingTechActor, receptionistActor]) {
      expect(() =>
        verifyImagingReportByDoctor({
          actor: nonVerifier,
          report: drafted.report,
          order: drafted.updatedOrder,
          releaseToPatient: true,
        })
      ).toThrow(/Only an active Doctor/i);
    }

    // Attach files: one patient-approved PDF, one internal staff-only JPG
    const approvedAttachment: ImagingReportAttachmentRef = {
      documentId: 'doc-img-1',
      originalFilename: 'chest_xray_report.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 245000,
      sha256Checksum: 'abc123sha256',
      uploadedAt: '2026-06-27T10:15:00Z',
      uploadedByName: imagingTechActor.name,
      patientApproved: true,
      storageProvider: 'cloudflare_r2_presigned',
    };
    const internalAttachment: ImagingReportAttachmentRef = {
      documentId: 'doc-img-2',
      originalFilename: 'raw_positioning_sheet.jpg',
      mimeType: 'image/jpeg',
      fileSizeBytes: 125000,
      sha256Checksum: 'def456sha256',
      uploadedAt: '2026-06-27T10:16:00Z',
      uploadedByName: imagingTechActor.name,
      patientApproved: false,
      storageProvider: 'cloudflare_r2_presigned',
    };
    const withPdf = attachDocumentToImagingReport({
      actor: imagingTechActor,
      report: drafted.report,
      attachment: approvedAttachment,
    });
    const withBoth = attachDocumentToImagingReport({
      actor: imagingTechActor,
      report: withPdf,
      attachment: internalAttachment,
    });

    // Stage 8 & 9: Doctor verifies and releases to patient
    const verified = verifyImagingReportByDoctor({
      actor: doctorActor,
      report: withBoth,
      order: drafted.updatedOrder,
      releaseToPatient: true,
    });
    expect(verified.report.verificationStatus).toBe('Verified');
    expect(verified.report.releasedToPatient).toBe(true);
    expect(verified.updatedOrder.status).toBe('Released to Patient');

    // Patient Portal sees ONLY own verified/released report, stripped of internalTechnologistNotes & unapproved attachments
    const pat1Reports = filterReleasedImagingReportsForPatient([verified.report], activePatient.id);
    expect(pat1Reports).toHaveLength(1);
    expect(pat1Reports[0].internalTechnologistNotes).toBeUndefined();
    expect((pat1Reports[0].attachments || []).map((a) => a.documentId)).toEqual(['doc-img-1']);
    expect(filterReleasedImagingReportsForPatient([verified.report], 'pat-2')).toHaveLength(0);

    // Patient Portal appointment isolation excludes cancelled appointments and other patients
    const otherPatApt: ImagingAppointment = {
      ...scheduled.appointment,
      id: 'apt-other',
      patientId: 'pat-2',
      status: 'Confirmed',
    };
    const pat1Apts = filterImagingAppointmentsForPatient(
      [scheduled.appointment, otherPatApt],
      activePatient.id
    );
    expect(pat1Apts.map((a) => a.id)).toEqual([scheduled.appointment.id]);

    // Staff role redaction checks
    expect(redactImagingReportForRole(verified.report, receptionistActor)).toBeNull();
    expect(redactImagingReportForRole(verified.report, accountantActor)).toBeNull();
    expect(redactImagingOrderForRole(verified.updatedOrder, accountantActor)).toBeNull();
    expect(redactImagingOrderForRole(verified.updatedOrder, receptionistActor)?.clinicalIndication).toBe(
      '[Restricted clinical indication]'
    );

    // Non-doctor CANNOT overwrite verified report as Draft
    expect(() =>
      buildOrUpdateImagingReportDraft({
        actor: imagingTechActor,
        order: verified.updatedOrder,
        existingReport: verified.report,
        reportNumber: verified.report.reportNumber,
        findings: 'Tampered draft',
        impression: 'Tampered',
      })
    ).toThrow(/Doctor Amendment/i);

    // Doctor Amendment requires reason >= 5 chars and preserves full revision snapshot
    expect(() =>
      amendVerifiedImagingReport({
        actor: doctorActor,
        report: verified.report,
        order: verified.updatedOrder,
        findings: 'Updated findings',
        impression: 'Updated impression',
        amendmentReason: 'fix',
      })
    ).toThrow(/Amendment reason/i);

    const amended = amendVerifiedImagingReport({
      actor: doctorActor,
      report: verified.report,
      order: verified.updatedOrder,
      findings: 'Mild perihilar prominence noted on closer comparison; lung parenchyma otherwise clear.',
      impression: 'Mild perihilar prominence; correlate clinically with viral bronchitis.',
      amendmentReason: 'Comparison with prior external film revealed mild perihilar prominence',
      reverifyAndKeepRelease: true,
    });
    expect(amended.report.isAmended).toBe(true);
    expect(amended.report.revisionNumber).toBe(2);
    expect(amended.report.revisionHistory).toHaveLength(1);
    expect(amended.report.revisionHistory[0].previousImpression).toBe(
      'Unremarkable chest radiograph PA view.'
    );
    expect(amended.report.originalVerifiedByName).toBe(doctorActor.name);
  });

  it('computes integer-paise imaging billing totals, prevents duplicate/cancelled charges, and preserves branch/refund accuracy in financeMath', () => {
    const order = buildImagingOrderRecord({
      actor: doctorActor,
      orderNumber: 'IMG-2026-0030',
      patient: activePatient,
      consultation,
      catalog: [
        { ...xrayTestMainOnly, price: 333.33, taxPercent: 5 },
        {
          ...xrayTestMainOnly,
          id: 'img-usg-2',
          testCode: 'USG-THY',
          name: 'Ultrasound Thyroid',
          modality: 'Ultrasound',
          price: 999.99,
          taxPercent: 5,
        },
      ],
      selectedTestIds: [xrayTestMainOnly.id, 'img-usg-2'],
      clinicalIndication: 'Thyroid & chest screen',
      priority: 'Routine',
      orderingBranchId: 'branch-main',
      performingBranchId: 'branch-main',
      existingOrders: [],
    }).order;

    const totals = computeImagingOrderTotalsPaise(order);
    expect(totals.subtotalPaise).toBe(133332);
    expect(totals.taxPaise).toBe(6667);
    expect(totals.grandTotalPaise).toBe(139999);
    expect(totals.grandTotal).toBe(1399.99);

    const combined = computeConsultationPlusImagingTotalsPaise({
      consultationFeeInr: 500,
      order,
      discountInr: 100,
    });
    expect(combined.consultationPaise).toBe(50000);
    expect(combined.subtotalPaise).toBe(183332);
    expect(combined.discountPaise).toBe(10000);
    expect(combined.grandTotalPaise).toBe(179999);

    // Branch mismatch rejected without override
    expect(
      validateImagingOrderForBilling({
        order,
        existingInvoices: [],
        billingBranchId: 'branch-north',
      }).valid
    ).toBe(false);

    // Valid billing allowed on matching branch
    expect(
      validateImagingOrderForBilling({
        order,
        existingInvoices: [],
        billingBranchId: 'branch-main',
      }).valid
    ).toBe(true);

    const existingInvoice: Invoice = {
      id: 'inv-img-1',
      invoiceNumber: 'INV-2026-501',
      date: '2026-06-27',
      time: '10:55 AM',
      type: 'consultation_plus_imaging',
      patientId: activePatient.id,
      patientName: activePatient.name,
      patientPhone: activePatient.phone,
      doctorName: doctorActor.name,
      consultationFee: 500,
      serviceFee: 1333.32,
      serviceCategory: 'Diagnostic/Service Charges',
      imagingOrderId: order.id,
      items: [],
      subtotal: 1833.32,
      discountAmount: 100,
      taxAmount: 66.67,
      grandTotal: 1799.99,
      paidAmount: 1799.99,
      paymentMode: 'UPI',
      paymentStatus: 'Paid',
      status: 'Active',
      billedBy: 'Anita Desk',
      branchId: 'branch-main',
    };

    // Duplicate charge strictly blocked even if order.billingStatus is stale
    const dupCheck = validateImagingOrderForBilling({
      order,
      existingInvoices: [existingInvoice],
      billingBranchId: 'branch-main',
    });
    expect(dupCheck.valid).toBe(false);
    expect(dupCheck.reason).toContain('Duplicate charge prevented');

    // financeMath allocates consultation vs imaging diagnostics accurately with approved refund subtracted
    const payment: PaymentRecord = {
      id: 'pay-img-1',
      paymentId: 'PAY-IMG-1',
      invoiceId: existingInvoice.id,
      invoiceNumber: existingInvoice.invoiceNumber,
      patientId: activePatient.id,
      patientName: activePatient.name,
      amount: 1799.99,
      date: '2026-06-27',
      timestamp: '2026-06-27T11:00:00Z',
      paymentMode: 'UPI',
      paymentStatus: 'Paid',
      status: 'Success',
      collectedBy: 'Anita Desk',
      branchId: 'branch-main',
    };
    const refund: BillingRefund = {
      id: 'ref-img-1',
      refundNumber: 'REF-IMG-1',
      invoiceId: existingInvoice.id,
      invoiceNumber: existingInvoice.invoiceNumber,
      patientId: activePatient.id,
      patientName: activePatient.name,
      amount: 200,
      refundMode: 'UPI',
      reason: 'Overcharge correction',
      date: '2026-06-27',
      status: 'Approved',
      createdBy: 'Dr. Admin',
      approvedBy: 'Dr. Admin',
      branchId: 'branch-main',
    };
    const incomeSummary = computeIncomeSummary(
      [existingInvoice],
      [payment],
      [refund],
      '2026-06-01',
      '2026-06-30'
    );
    expect(incomeSummary.breakdown.grossCollectedPaise).toBe(179999);
    expect(incomeSummary.breakdown.approvedRefundsPaise).toBe(20000);
    expect(incomeSummary.breakdown.netCollectedPaise).toBe(159999);
    expect(incomeSummary.breakdown.consultationPaise).toBeGreaterThan(0);
    expect(incomeSummary.breakdown.diagnosticsPaise).toBeGreaterThan(0);
    expect(
      incomeSummary.breakdown.consultationPaise + incomeSummary.breakdown.diagnosticsPaise
    ).toBe(incomeSummary.breakdown.netCollectedPaise);
  });

  it('validates imaging attachment uploads via existing secure document storage checks and documents non-DICOM scope honestly', () => {
    const validPdf = validateDocumentUploadCandidate({
      filename: 'Chest_Report_Signed.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 420 * 1024,
      category: 'Diagnostic Report',
      accessClassification: 'Patient Portal Approved',
      actorRole: 'Doctor',
      patient: activePatient,
    });
    expect(validPdf.valid).toBe(true);

    // Unsupported DICOM (.dcm) or oversized files rejected cleanly rather than faked
    const rejectedDicom = validateDocumentUploadCandidate({
      filename: 'CT_SLICE_001.dcm',
      mimeType: 'application/dicom',
      sizeBytes: 120 * 1024,
      category: 'Diagnostic Report',
      accessClassification: 'Clinical Staff Only',
      actorRole: 'Doctor',
      patient: activePatient,
    });
    expect(rejectedDicom.valid).toBe(false);
    expect(rejectedDicom.error).toContain('Unsupported file format');

    expect(IMAGING_STORAGE_LIMITATIONS_NOTE).toContain('Live PACS/DICOM modality connectivity');

    // Notifications & audit helper integration for radiology events
    const dedupKey = buildNotificationDedupKey({
      type: 'imaging_report_verified',
      recipientRoles: ['Doctor', 'Admin'],
      relatedRecordId: 'img-rpt-1',
      title: 'Imaging Report Verified',
    });
    const notif = createSafeNotification({
      type: 'imaging_report_verified',
      category: 'radiology',
      title: 'Imaging Report Verified',
      message: 'Chest X-Ray report verified by Dr. Rajesh Sharma.',
      recipientRoles: ['Doctor', 'Admin'],
      relatedRecordId: 'img-rpt-1',
      actionModule: 'radiology',
      dedupKey,
    });
    expect(notif.category).toBe('radiology');
    expect(notif.type).toBe('imaging_report_verified');

    const audit = createAuditLogRecord({
      actorUid: doctorActor.uid,
      userName: doctorActor.name,
      userRole: doctorActor.role,
      action: 'IMAGING_REPORT_VERIFIED',
      module: 'Radiology',
      targetId: 'img-rpt-1',
      details: 'Verified Chest X-Ray report IMG-RPT-020',
      metadata: { branchId: 'branch-main' },
    });
    expect(audit.action).toBe('IMAGING_REPORT_VERIFIED');
    expect(audit.module).toBe('Radiology');
  });
});
