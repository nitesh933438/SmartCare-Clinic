/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Appointment,
  BillingRefund,
  ClinicBranch,
  ClinicSettings,
  Consultation,
  DispensingRecord,
  DoctorSetting,
  FollowUpRecommendation,
  Invoice,
  Patient,
  PatientCommunicationPreferences,
  PatientConsentRecord,
  PatientFeedbackRecord,
  PatientInstructionCategory,
  PatientJourneyAnalytics,
  PatientJourneyStage,
  PatientJourneyTimeline,
  PatientPrivacyPreferences,
  PatientVisitInstruction,
  PaymentRecord,
  PortalRescheduleRequest,
  PrescriptionRecord,
  RolePermissionsMatrix,
  StaffRole,
  VisitClosureRecord,
  VisitCoordinationItem,
  VisitCoordinationSummary,
  WaitingRoomAnnouncement,
  WaitingRoomDisplayConfig,
  WaitingRoomDisplayMode,
} from '../types/clinic';
import { canStaffAccessBranch, DEFAULT_BRANCH_ID, resolveRecordBranchId } from './branchIsolation';
import { getInvoicePaidPaise, isCancelledInvoice, isDateInRange, toPaise } from './financeMath';
import {
  formatMinutesTo12h,
  isAppointmentTimeOverlapping,
  isRecordOwnedByPatient,
  parseTimeToMinutes,
} from './patientPortal';
import { DEFAULT_ROLE_PERMISSIONS, hasModulePermission } from './permissions';
import { getBranchLocalDateAndMinutes } from './receptionQueue';
import { SECRET_PATTERNS } from './securityOperations';

export interface JourneyActorContext {
  uid: string;
  name: string;
  role: StaffRole | 'Patient';
  status?: string;
  branchId?: string;
  branchIds?: string[];
  linkedPatientDocId?: string;
  linkedPatientCode?: string;
}

export const PHASE75_LIMITATION_DISCLOSURES = {
  notificationChannelNotice:
    'Notifications use SmartCare Clinic In-App Notifications only (Firebase Spark Free Tier). External SMS, WhatsApp, or paid email gateways are not configured.',
  waitingDisplaySecurityNotice:
    'Waiting Room Display enforces zero-PII token-only output by default and remains restricted in Firestore rules to authenticated staff or verified portal sessions. Public lobby kiosk TVs require a dedicated clinic display session rather than unauthenticated open database access.',
  noAutonomousClinicalInstructionsNotice:
    'Patient preparation and follow-up instructions are staff-authored operational/clinical guidance approved by Doctor or Clinic Admin. Autonomous AI diagnosis or prescribing is disabled.',
} as const;

const FORBIDDEN_INSTRUCTION_OR_ANNOUNCEMENT_PATTERNS: RegExp[] = [
  /\bai\s+(?:diagnosed|prescribed|diagnosis|prescription)\b/i,
  /\bautonomous\s+(?:diagnosis|prescription|treatment)\b/i,
  /\bguaranteed\s+cure\b/i,
  /\bsc-\d{4}-\d{3,}/i,
  /\baadhaar\b/i,
  /\bpan\s*card\b/i,
];

const ANNOUNCEMENT_CLINICAL_PATTERNS: RegExp[] = [
  ...FORBIDDEN_INSTRUCTION_OR_ANNOUNCEMENT_PATTERNS,
  /\bdiagnosis\b/i,
  /\bprescription\b/i,
  /\bhypertension\b/i,
  /\bdiabetes\b/i,
  /\bphone\s*:\s*\d{6,}/i,
];

function isValidTimestamp(raw?: string | null): raw is string {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed);
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

// ============================================================================
// 1. UNIFIED PATIENT JOURNEY TIMELINE
// ============================================================================

export function buildPatientJourneyTimeline(params: {
  appointment: Appointment;
  viewerRole: StaffRole | 'Patient';
  viewerPatientDocId?: string;
  viewerPatientCode?: string;
  consultations?: Consultation[];
  prescriptions?: PrescriptionRecord[];
  dispensings?: DispensingRecord[];
  invoices?: Invoice[];
  payments?: PaymentRecord[];
  refunds?: BillingRefund[];
  visitClosures?: VisitClosureRecord[];
  followUps?: FollowUpRecommendation[];
  feedbacks?: PatientFeedbackRecord[];
  branches?: ClinicBranch[];
}): PatientJourneyTimeline | null {
  const {
    appointment,
    viewerRole,
    viewerPatientDocId,
    viewerPatientCode,
    consultations = [],
    prescriptions = [],
    dispensings = [],
    invoices = [],
    payments = [],
    visitClosures = [],
    followUps = [],
    feedbacks = [],
    branches = [],
  } = params;

  // Enforce strict own-record isolation for Patient Portal viewers
  if (viewerRole === 'Patient') {
    if (
      !viewerPatientDocId ||
      !isRecordOwnedByPatient(appointment.patientId, viewerPatientDocId, viewerPatientCode)
    ) {
      return null;
    }
  }

  const branchId = resolveRecordBranchId(appointment.branchId);
  const branchObj = branches.find((b) => b.id === branchId);
  const branchName = branchObj?.name || branchId;

  // Locate authoritative linked Consultation without creating duplicate visit records
  const linkedConsultation =
    consultations.find((c) => c.appointmentId === appointment.id) ||
    consultations.find(
      (c) =>
        c.date === appointment.date &&
        c.doctorName === appointment.doctorName &&
        isRecordOwnedByPatient(c.patientId, appointment.patientId, viewerPatientCode)
    ) ||
    null;

  const linkedClosure =
    visitClosures.find(
      (vc) =>
        vc.appointmentId === appointment.id ||
        (linkedConsultation && vc.consultationId === linkedConsultation.id)
    ) || null;

  const linkedFollowUp =
    followUps.find(
      (f) =>
        f.scheduledAppointmentId === appointment.id ||
        (linkedConsultation && f.consultationId === linkedConsultation.id)
    ) || null;

  // Linked Invoices (avoid duplicating cancelled invoices)
  const linkedInvoices = invoices.filter((inv) => {
    if (isCancelledInvoice(inv)) return false;
    if (linkedConsultation && inv.consultationId === linkedConsultation.id) return true;
    if (
      inv.date === appointment.date &&
      inv.patientId === appointment.patientId &&
      (!inv.doctorName || inv.doctorName === appointment.doctorName)
    ) {
      return true;
    }
    return false;
  });

  const clinicalDetailsVisible = viewerRole === 'Admin' || viewerRole === 'Doctor';
  const financialDetailsVisible =
    viewerRole === 'Admin' ||
    viewerRole === 'Accountant' ||
    viewerRole === 'Receptionist' ||
    viewerRole === 'Patient';

  const isCancelled = appointment.status === 'Cancelled';
  const isNoShow = appointment.status === 'No Show';
  const isPaused = appointment.status === 'Paused';

  const effectiveConfirmationStatus =
    appointment.confirmationStatus ||
    (appointment.bookingSource === 'Patient Portal' &&
    appointment.status === 'Scheduled' &&
    !appointment.confirmedAt
      ? 'Pending Clinic Confirmation'
      : 'Confirmed');

  // Stage 1: Booked
  const bookedTs = isValidTimestamp(appointment.createdAt) ? appointment.createdAt : null;
  const stageBooked: PatientJourneyStage = {
    key: 'appointment_booked',
    label: 'Appointment Booked',
    order: 1,
    status: 'Completed',
    timestamp: bookedTs,
    timestampAvailable: Boolean(bookedTs),
    detail: `${appointment.bookingSource || 'Reception'} booking for ${appointment.date} ${appointment.time} (Token #${appointment.tokenNumber})`,
    sourceRecordId: appointment.id,
  };

  // Stage 2: Confirmed
  const confirmedTs = isValidTimestamp(appointment.confirmedAt) ? appointment.confirmedAt : null;
  let confirmedStatus: PatientJourneyStage['status'] = 'Pending';
  let confirmedDetail = 'Awaiting clinic confirmation.';
  if (isCancelled) {
    confirmedStatus = 'Cancelled';
    confirmedDetail = appointment.cancellationReason
      ? `Cancelled (${appointment.cancellationReason})`
      : 'Appointment cancelled.';
  } else if (effectiveConfirmationStatus === 'Declined') {
    confirmedStatus = 'Cancelled';
    confirmedDetail = 'Booking request declined by clinic.';
  } else if (effectiveConfirmationStatus === 'Confirmed') {
    confirmedStatus = 'Completed';
    confirmedDetail = appointment.rescheduleRequest?.status === 'Pending Clinic Approval'
      ? `Confirmed (Reschedule requested for ${appointment.rescheduleRequest.requestedDate} ${appointment.rescheduleRequest.requestedTime})`
      : 'Confirmed for clinic visit.';
  }
  const stageConfirmed: PatientJourneyStage = {
    key: 'appointment_confirmed',
    label: 'Appointment Confirmed',
    order: 2,
    status: confirmedStatus,
    timestamp: confirmedTs,
    timestampAvailable: Boolean(confirmedTs),
    actorLabel: appointment.confirmedByName,
    detail: confirmedDetail,
    sourceRecordId: appointment.id,
  };

  // Stage 3: Patient Checked In
  const checkedInTs = isValidTimestamp(appointment.checkedInAt) ? appointment.checkedInAt : null;
  const hasReachedOrPassedCheckIn = [
    'Checked In',
    'Waiting',
    'Paused',
    'Called',
    'In Consultation',
    'Completed',
  ].includes(appointment.status);
  let checkInStageStatus: PatientJourneyStage['status'] = 'Pending';
  let checkInDetail = 'Patient has not arrived at reception yet.';
  if (isCancelled) {
    checkInStageStatus = 'Cancelled';
    checkInDetail = 'Cancelled before check-in.';
  } else if (isNoShow && !checkedInTs) {
    checkInStageStatus = 'Unavailable';
    checkInDetail = 'Patient marked No Show without check-in.';
  } else if (hasReachedOrPassedCheckIn || checkedInTs) {
    checkInStageStatus = 'Completed';
    checkInDetail = appointment.arrivalStatus
      ? `Arrived ${appointment.arrivalStatus}${appointment.identityConfirmed ? ' · Identity confirmed' : ''}`
      : 'Checked in at reception.';
  }
  const stageCheckedIn: PatientJourneyStage = {
    key: 'patient_checked_in',
    label: 'Patient Checked In',
    order: 3,
    status: checkInStageStatus,
    timestamp: checkedInTs,
    timestampAvailable: Boolean(checkedInTs),
    actorLabel: appointment.checkedInByName,
    detail: checkInDetail,
    sourceRecordId: appointment.id,
  };

  // Stage 4: Waiting in Queue
  let waitingStatus: PatientJourneyStage['status'] = 'Pending';
  let waitingDetail = 'Not yet in waiting queue.';
  let waitingTs: string | null = checkedInTs;
  if (isCancelled) {
    waitingStatus = 'Cancelled';
    waitingDetail = 'Queue entry cancelled.';
  } else if (isNoShow) {
    waitingStatus = 'Unavailable';
    waitingDetail = 'Marked No Show during queue call.';
  } else if (isPaused) {
    waitingStatus = 'Paused';
    waitingTs = isValidTimestamp(appointment.pausedAt) ? appointment.pausedAt : checkedInTs;
    waitingDetail = appointment.pauseReason
      ? `Queue temporarily paused: ${appointment.pauseReason}`
      : 'Queue entry temporarily paused.';
  } else if (appointment.status === 'Waiting' || appointment.status === 'Checked In') {
    waitingStatus = 'In Progress';
    waitingDetail = `Token #${appointment.tokenNumber} waiting in ${appointment.department} queue.`;
  } else if (['Called', 'In Consultation', 'Completed'].includes(appointment.status)) {
    waitingStatus = 'Completed';
    waitingDetail = `Queue progressed for Token #${appointment.tokenNumber}.`;
  }
  const stageWaiting: PatientJourneyStage = {
    key: 'waiting_in_queue',
    label: 'Waiting in Queue',
    order: 4,
    status: waitingStatus,
    timestamp: waitingTs,
    timestampAvailable: Boolean(waitingTs),
    detail: waitingDetail,
    sourceRecordId: appointment.id,
  };

  // Stage 5: Room Assigned
  const calledTs = isValidTimestamp(appointment.calledAt) ? appointment.calledAt : null;
  let roomStatus: PatientJourneyStage['status'] = 'Pending';
  let roomDetail = 'Consultation room not yet assigned.';
  if (isCancelled || isNoShow) {
    roomStatus = isCancelled ? 'Cancelled' : 'Unavailable';
    roomDetail = 'Room assignment not active.';
  } else if (appointment.assignedRoomNumber) {
    roomStatus =
      appointment.status === 'Called' ? 'In Progress' : 'Completed';
    roomDetail = `Assigned to ${appointment.assignedRoomNumber}`;
  } else if (appointment.status === 'Called') {
    roomStatus = 'In Progress';
    roomDetail = 'Token called — proceed to assigned OPD desk.';
  } else if (appointment.status === 'In Consultation' || appointment.status === 'Completed') {
    roomStatus = 'Unavailable';
    roomDetail = 'Room assignment metadata not recorded.';
  }
  const stageRoom: PatientJourneyStage = {
    key: 'room_assigned',
    label: 'Room Assigned',
    order: 5,
    status: roomStatus,
    timestamp: calledTs,
    timestampAvailable: Boolean(calledTs),
    actorLabel: appointment.calledByName,
    detail: roomDetail,
    sourceRecordId: appointment.assignedRoomId || appointment.id,
  };

  // Stage 6: Consultation Started
  const consultStartTs = isValidTimestamp(appointment.consultationStartedAt)
    ? appointment.consultationStartedAt
    : isValidTimestamp(linkedConsultation?.createdAt)
    ? linkedConsultation!.createdAt!
    : null;
  let consultStartStatus: PatientJourneyStage['status'] = 'Pending';
  let consultStartDetail = 'Consultation has not started yet.';
  if (isCancelled || isNoShow) {
    consultStartStatus = isCancelled ? 'Cancelled' : 'Unavailable';
    consultStartDetail = 'Consultation did not occur.';
  } else if (appointment.status === 'In Consultation') {
    consultStartStatus = 'In Progress';
    consultStartDetail = `In consultation with ${appointment.doctorName}.`;
  } else if (appointment.status === 'Completed' || linkedConsultation) {
    consultStartStatus = 'Completed';
    consultStartDetail = `Consultation started with ${appointment.doctorName}.`;
  }
  const stageConsultStarted: PatientJourneyStage = {
    key: 'consultation_started',
    label: 'Consultation Started',
    order: 6,
    status: consultStartStatus,
    timestamp: consultStartTs,
    timestampAvailable: Boolean(consultStartTs),
    actorLabel: appointment.doctorName,
    detail: consultStartDetail,
    sourceRecordId: linkedConsultation?.id || appointment.id,
  };

  // Stage 7: Consultation Completed
  const consultEndTs = isValidTimestamp(appointment.completedAt)
    ? appointment.completedAt
    : isValidTimestamp(linkedConsultation?.approvedAt)
    ? linkedConsultation!.approvedAt!
    : isValidTimestamp(linkedConsultation?.updatedAt)
    ? linkedConsultation!.updatedAt!
    : null;
  let consultCompletedStatus: PatientJourneyStage['status'] = 'Pending';
  let consultCompletedDetail = 'Consultation completion pending.';
  if (isCancelled || isNoShow) {
    consultCompletedStatus = isCancelled ? 'Cancelled' : 'Unavailable';
    consultCompletedDetail = 'Consultation not completed.';
  } else if (appointment.status === 'Completed' || linkedConsultation) {
    consultCompletedStatus = 'Completed';
    if (clinicalDetailsVisible && linkedConsultation?.diagnosis) {
      consultCompletedDetail = `Completed · Diagnosis recorded (${linkedConsultation.prescriptionStatus || 'Draft'} Rx)`;
    } else if (viewerRole === 'Pharmacist') {
      const rxState =
        linkedConsultation?.prescriptionStatus ||
        prescriptions.find((p) => p.consultationId === linkedConsultation?.id)?.prescriptionStatus ||
        'No Rx';
      const dispState =
        linkedConsultation?.dispensingStatus ||
        (dispensings.some((d) => d.consultationId === linkedConsultation?.id && d.status !== 'Reversed')
          ? 'Dispensed'
          : 'Pending');
      consultCompletedDetail = `Consultation completed · Pharmacy Rx: ${rxState} (${dispState})`;
    } else {
      consultCompletedDetail = 'Consultation completed (clinical notes restricted by role).';
    }
  }
  const stageConsultCompleted: PatientJourneyStage = {
    key: 'consultation_completed',
    label: 'Consultation Completed',
    order: 7,
    status: consultCompletedStatus,
    timestamp: consultEndTs,
    timestampAvailable: Boolean(consultEndTs),
    actorLabel: appointment.doctorName,
    detail: consultCompletedDetail,
    sourceRecordId: linkedConsultation?.id || appointment.id,
  };

  // Stage 8: Billing Pending or Completed
  let billingStatusLabel = 'No Invoice Recorded';
  let billingStageStatus: PatientJourneyStage['status'] = 'Pending';
  let billingDetail = 'Billing record not yet generated.';
  let billingTs: string | null = null;
  let billingSourceId: string | undefined;

  if (isCancelled || isNoShow) {
    billingStageStatus = linkedInvoices.length > 0 ? 'Completed' : 'Cancelled';
    billingDetail =
      linkedInvoices.length > 0 ? 'Linked invoice exists for visit.' : 'No billing required.';
  } else if (linkedClosure?.billingSummary) {
    billingSourceId = linkedClosure.id;
    const bs = linkedClosure.billingSummary;
    if (bs.reconciliationStatus === 'Settled' || bs.reconciliationStatus === 'Discrepancy Resolved') {
      billingStageStatus = 'Completed';
      billingStatusLabel = 'Settled';
      billingDetail = financialDetailsVisible
        ? `Settled · Net collected ₹${(bs.netCollectedPaise / 100).toFixed(2)}`
        : 'Billing settled.';
    } else if (bs.reconciliationStatus === 'Balance Due' || bs.outstandingBalancePaise > 0) {
      billingStageStatus = 'In Progress';
      billingStatusLabel = 'Pending Payment';
      billingDetail = financialDetailsVisible
        ? `Balance due: ₹${(bs.outstandingBalancePaise / 100).toFixed(2)}`
        : 'Billing balance pending at counter.';
    } else if (bs.reconciliationStatus === 'No Charges Recorded') {
      billingStageStatus = 'Unavailable';
      billingStatusLabel = 'No Invoice Yet';
      billingDetail = 'No clinic charges recorded.';
    } else {
      billingStageStatus = 'In Progress';
      billingStatusLabel = bs.reconciliationStatus;
      billingDetail = `Billing status: ${bs.reconciliationStatus}`;
    }
  } else if (linkedInvoices.length > 0) {
    billingSourceId = linkedInvoices[0].id;
    let totalPaise = 0;
    let paidPaise = 0;
    for (const inv of linkedInvoices) {
      totalPaise += Math.max(0, toPaise(inv.grandTotal));
      paidPaise += getInvoicePaidPaise(inv, payments);
    }
    const duePaise = Math.max(0, totalPaise - paidPaise);
    const matchingPay = payments
      .filter((p) => linkedInvoices.some((inv) => inv.id === p.invoiceId))
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
    billingTs =
      matchingPay && isValidTimestamp(matchingPay.date)
        ? matchingPay.date
        : isValidTimestamp(linkedInvoices[0].date)
        ? linkedInvoices[0].date
        : null;

    if (duePaise === 0 && totalPaise > 0) {
      billingStageStatus = 'Completed';
      billingStatusLabel = 'Settled';
      billingDetail = financialDetailsVisible
        ? `Paid in full (₹${(paidPaise / 100).toFixed(2)})`
        : 'Billing settled.';
    } else {
      billingStageStatus = 'In Progress';
      billingStatusLabel = 'Pending Payment';
      billingDetail = financialDetailsVisible
        ? `Pending payment: ₹${(duePaise / 100).toFixed(2)} of ₹${(totalPaise / 100).toFixed(2)}`
        : 'Billing payment pending at reception/billing.';
    }
  }

  const stageBilling: PatientJourneyStage = {
    key: 'billing_status',
    label: 'Billing & Settlement',
    order: 8,
    status: billingStageStatus,
    timestamp: billingTs,
    timestampAvailable: Boolean(billingTs),
    detail: billingDetail,
    sourceRecordId: billingSourceId,
  };

  // Stage 9: Visit Closed
  const closedTs =
    linkedClosure && linkedClosure.status === 'Closed' && isValidTimestamp(linkedClosure.closedAtUtc)
      ? linkedClosure.closedAtUtc!
      : null;
  let closureStageStatus: PatientJourneyStage['status'] = 'Pending';
  let closureDetail = 'Visit closure not yet finalized by attending doctor.';
  if (isCancelled || isNoShow) {
    closureStageStatus = 'Cancelled';
    closureDetail = 'Closed as non-attended / cancelled appointment.';
  } else if (linkedClosure && linkedClosure.status === 'Closed') {
    closureStageStatus = 'Completed';
    closureDetail = `Visit closed (${linkedClosure.closureReference})`;
  } else if (linkedClosure) {
    closureStageStatus = 'In Progress';
    closureDetail = `Visit closure status: ${linkedClosure.status}`;
  } else if (appointment.status === 'Completed') {
    closureStageStatus = 'Pending';
    closureDetail = 'Consultation completed; awaiting formal visit closure record.';
  }
  const stageClosed: PatientJourneyStage = {
    key: 'visit_closed',
    label: 'Visit Closed',
    order: 9,
    status: closureStageStatus,
    timestamp: closedTs,
    timestampAvailable: Boolean(closedTs),
    actorLabel: linkedClosure?.closedByName,
    detail: closureDetail,
    sourceRecordId: linkedClosure?.id,
  };

  // Stage 10: Follow-up Scheduled
  let followUpStatus: PatientJourneyStage['status'] = 'Unavailable';
  let followUpDetail = 'No follow-up appointment recommended.';
  let followUpTs: string | null = null;
  if (linkedFollowUp) {
    const visibleToPatient = viewerRole !== 'Patient' || linkedFollowUp.doctorApproved === true;
    if (!visibleToPatient) {
      followUpStatus = 'Pending';
      followUpDetail = 'Follow-up recommendation awaiting doctor approval.';
    } else if (linkedFollowUp.status === 'Scheduled' || linkedFollowUp.status === 'Completed') {
      followUpStatus = 'Completed';
      followUpTs = isValidTimestamp(linkedFollowUp.updatedAt) ? linkedFollowUp.updatedAt! : null;
      followUpDetail = linkedFollowUp.scheduledDate
        ? `Follow-up ${linkedFollowUp.status.toLowerCase()} for ${linkedFollowUp.scheduledDate} ${linkedFollowUp.scheduledTime || ''}`.trim()
        : `Follow-up ${linkedFollowUp.status.toLowerCase()}.`;
    } else if (linkedFollowUp.status === 'Cancelled') {
      followUpStatus = 'Cancelled';
      followUpDetail = 'Follow-up recommendation cancelled.';
    } else {
      followUpStatus = 'Pending';
      followUpDetail = `Recommended follow-up date: ${linkedFollowUp.recommendedDate} (${linkedFollowUp.status})`;
    }
  }
  const stageFollowUp: PatientJourneyStage = {
    key: 'followup_scheduled',
    label: 'Follow-up Scheduled',
    order: 10,
    status: followUpStatus,
    timestamp: followUpTs,
    timestampAvailable: Boolean(followUpTs),
    detail: followUpDetail,
    sourceRecordId: linkedFollowUp?.id,
  };

  const stages: PatientJourneyStage[] = [
    stageBooked,
    stageConfirmed,
    stageCheckedIn,
    stageWaiting,
    stageRoom,
    stageConsultStarted,
    stageConsultCompleted,
    stageBilling,
    stageClosed,
    stageFollowUp,
  ];

  const completedStagesCount = stages.filter((s) => s.status === 'Completed').length;
  const applicableStagesCount = stages.filter((s) => s.status !== 'Unavailable').length || stages.length;
  const progressPercent = Math.min(
    100,
    Math.round((completedStagesCount / applicableStagesCount) * 100)
  );

  // Authentic duration calculations (null whenever reliable timestamps do not exist)
  let waitingMinutesActual: number | null = null;
  if (checkedInTs) {
    const endWaitTs = calledTs || consultStartTs;
    if (endWaitTs) {
      const diffMins = Math.round((Date.parse(endWaitTs) - Date.parse(checkedInTs)) / 60_000);
      if (diffMins >= 0 && diffMins <= 720) {
        waitingMinutesActual = diffMins;
      }
    }
  }

  let visitDurationMinutesActual: number | null = null;
  if (checkedInTs) {
    const endVisitTs = closedTs || consultEndTs;
    if (endVisitTs) {
      const diffMins = Math.round((Date.parse(endVisitTs) - Date.parse(checkedInTs)) / 60_000);
      if (diffMins >= 0 && diffMins <= 1440) {
        visitDurationMinutesActual = diffMins;
      }
    }
  }

  const feedbackSubmitted = feedbacks.some(
    (f) => f.status !== 'Archived' && f.appointmentId === appointment.id
  );
  const feedbackEligible =
    !feedbackSubmitted &&
    (appointment.status === 'Completed' || linkedClosure?.status === 'Closed');

  const pharmacyRxStatus =
    linkedConsultation?.prescriptionStatus ||
    prescriptions.find((rx) => rx.consultationId === linkedConsultation?.id)?.prescriptionStatus;

  return {
    appointmentId: appointment.id,
    visitId: linkedConsultation?.id,
    patientId: appointment.patientId,
    patientLabel:
      viewerRole === 'Patient' ? appointment.patientName : `${appointment.patientName} (Token #${appointment.tokenNumber})`,
    branchId,
    branchName,
    tokenNumber: appointment.tokenNumber,
    doctorName: appointment.doctorName,
    department: appointment.department,
    appointmentDate: appointment.date,
    appointmentTime: appointment.time,
    currentAppointmentStatus: appointment.status,
    bookingSource: appointment.bookingSource || 'Reception',
    confirmationStatus: effectiveConfirmationStatus,
    stages,
    completedStagesCount,
    totalStagesCount: stages.length,
    progressPercent,
    waitingMinutesActual,
    visitDurationMinutesActual,
    clinicalDetailsVisible,
    financialDetailsVisible,
    ...(pharmacyRxStatus ? { pharmacyStatusLabel: pharmacyRxStatus } : {}),
    billingStatusLabel,
    ...(clinicalDetailsVisible && linkedConsultation?.diagnosis
      ? { clinicalSummaryLabel: linkedConsultation.diagnosis }
      : {}),
    followUpStatusLabel: linkedFollowUp ? linkedFollowUp.status : 'None',
    feedbackSubmitted,
    feedbackEligible,
  };
}

// ============================================================================
// 2. CONTROLLED PATIENT INSTRUCTIONS & VISIT PREPARATION
// ============================================================================

export const INITIAL_PATIENT_VISIT_INSTRUCTIONS: PatientVisitInstruction[] = [
  {
    id: 'instr-arrival-main',
    branchId: 'all',
    title: 'OPD Arrival & Front Desk Check-In Guide',
    category: 'Arrival & Registration',
    content:
      'Please arrive 15 minutes before your scheduled appointment slot and confirm your identity and token number at the clinic reception desk.',
    checklistItems: [
      'Arrive 15 minutes prior to your scheduled slot',
      'Keep your registered mobile number or Patient ID handy',
      'Confirm your queue token at the reception desk upon arrival',
    ],
    status: 'Published',
    createdByUid: 'staff-admin-1',
    createdByName: 'Clinic Administration',
    createdByRole: 'Admin',
    approvedByUid: 'staff-admin-1',
    approvedByName: 'Clinic Administration',
    approvedAt: '2026-03-01T09:00:00.000Z',
    publishedAt: '2026-03-01T09:00:00.000Z',
    publishedByUid: 'staff-admin-1',
    publishedByName: 'Clinic Administration',
    createdAt: '2026-03-01T09:00:00.000Z',
    updatedAt: '2026-03-01T09:00:00.000Z',
  },
  {
    id: 'instr-docs-all',
    branchId: 'all',
    title: 'Visit Document Checklist',
    category: 'Document Checklist',
    content:
      'Carry valid photo identification along with any recent outside diagnostic reports or current medication list so the consulting doctor has accurate context.',
    checklistItems: [
      'Government-issued photo ID (first visit or verification)',
      'Previous laboratory or imaging reports from the last 3 months',
      'List of current regular medications and known allergies',
    ],
    status: 'Published',
    createdByUid: 'staff-doc-1',
    createdByName: 'Dr. Rajesh Sharma',
    createdByRole: 'Doctor',
    approvedByUid: 'staff-doc-1',
    approvedByName: 'Dr. Rajesh Sharma',
    approvedAt: '2026-03-01T09:30:00.000Z',
    publishedAt: '2026-03-01T09:30:00.000Z',
    publishedByUid: 'staff-doc-1',
    publishedByName: 'Dr. Rajesh Sharma',
    createdAt: '2026-03-01T09:30:00.000Z',
    updatedAt: '2026-03-01T09:30:00.000Z',
  },
  {
    id: 'instr-completion-all',
    branchId: 'all',
    title: 'Post-Consultation & Exit Guidance',
    category: 'Visit Completion Guidance',
    content:
      'After consultation, collect your doctor-approved prescription from Pharmacy (if prescribed), complete billing settlement at reception, and verify your follow-up date.',
    checklistItems: [
      'Review approved prescription & dosage instructions in Patient Portal',
      'Complete counter billing or verify receipt in Billing tab',
      'Book recommended follow-up appointment if advised by your doctor',
    ],
    status: 'Published',
    createdByUid: 'staff-admin-1',
    createdByName: 'Clinic Administration',
    createdByRole: 'Admin',
    approvedByUid: 'staff-admin-1',
    approvedByName: 'Clinic Administration',
    approvedAt: '2026-03-01T10:00:00.000Z',
    publishedAt: '2026-03-01T10:00:00.000Z',
    publishedByUid: 'staff-admin-1',
    publishedByName: 'Clinic Administration',
    createdAt: '2026-03-01T10:00:00.000Z',
    updatedAt: '2026-03-01T10:00:00.000Z',
  },
];

export function assertSafePatientInstructionContent(text: string, label = 'Instruction'): string {
  const clean = String(text || '').trim();
  if (clean.length < 5) {
    throw new Error(`${label} must contain at least 5 characters.`);
  }
  if (FORBIDDEN_INSTRUCTION_OR_ANNOUNCEMENT_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Safety safeguard: ${label} cannot contain autonomous AI diagnosis/prescription claims or patient PII.`
    );
  }
  if (SECRET_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(`Security safeguard: ${label} cannot contain credentials or secrets.`);
  }
  return clean.slice(0, 2000);
}

export function createPatientVisitInstructionDraft(params: {
  actor: JourneyActorContext;
  branchId: string;
  title: string;
  category: PatientInstructionCategory;
  content: string;
  checklistItems?: string[];
  department?: string;
  doctorName?: string;
  appointmentType?: Appointment['type'];
  nowIso?: string;
}): PatientVisitInstruction {
  const { actor, branchId } = params;
  if (!actor || actor.role === 'Patient') {
    throw new Error('Only authorized clinic staff may draft patient visit instructions.');
  }
  if (!['Admin', 'Doctor', 'Receptionist'].includes(actor.role)) {
    throw new Error(`Role '${actor.role}' is not permitted to create visit instructions.`);
  }
  if (branchId !== 'all' && !canStaffAccessBranch(actor as any, resolveRecordBranchId(branchId))) {
    throw new Error(`Branch authorization denied for ${branchId}.`);
  }

  const title = assertSafePatientInstructionContent(params.title, 'Instruction title').slice(0, 140);
  const content = assertSafePatientInstructionContent(params.content, 'Instruction content');
  const checklistItems = (params.checklistItems || [])
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => assertSafePatientInstructionContent(item, 'Checklist item').slice(0, 200));

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    id: makeId('instr'),
    branchId: branchId === 'all' ? 'all' : resolveRecordBranchId(branchId),
    title,
    category: params.category,
    ...(params.department ? { department: params.department.trim() } : {}),
    ...(params.doctorName ? { doctorName: params.doctorName.trim() } : {}),
    ...(params.appointmentType ? { appointmentType: params.appointmentType } : {}),
    content,
    checklistItems,
    status: 'Draft',
    createdByUid: actor.uid,
    createdByName: actor.name,
    createdByRole: actor.role as StaffRole,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function approveAndPublishPatientInstruction(params: {
  actor: JourneyActorContext;
  instruction: PatientVisitInstruction;
  publishImmediately?: boolean;
  nowIso?: string;
}): PatientVisitInstruction {
  const { actor, instruction, publishImmediately = true } = params;
  if (!actor || (actor.role !== 'Admin' && actor.role !== 'Doctor')) {
    throw new Error(
      'Authorization required: only Clinic Admin or Doctor may approve or publish patient instructions.'
    );
  }
  if (
    instruction.branchId !== 'all' &&
    !canStaffAccessBranch(actor as any, resolveRecordBranchId(instruction.branchId))
  ) {
    throw new Error(`Branch authorization denied for instruction branch ${instruction.branchId}.`);
  }

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...instruction,
    status: publishImmediately ? 'Published' : 'Approved',
    approvedByUid: instruction.approvedByUid || actor.uid,
    approvedByName: instruction.approvedByName || actor.name,
    approvedAt: instruction.approvedAt || nowIso,
    ...(publishImmediately
      ? {
          publishedAt: nowIso,
          publishedByUid: actor.uid,
          publishedByName: actor.name,
        }
      : {}),
    updatedAt: nowIso,
  };
}

export function archivePatientInstruction(params: {
  actor: JourneyActorContext;
  instruction: PatientVisitInstruction;
  nowIso?: string;
}): PatientVisitInstruction {
  const { actor, instruction } = params;
  if (!actor || (actor.role !== 'Admin' && actor.role !== 'Doctor')) {
    throw new Error('Only Clinic Admin or Doctor may archive patient instructions.');
  }
  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...instruction,
    status: 'Archived',
    updatedAt: nowIso,
  };
}

export function getVisibleInstructionsForAppointment(params: {
  instructions: PatientVisitInstruction[];
  branchId?: string;
  department?: string;
  doctorName?: string;
  appointmentType?: Appointment['type'];
  includeUnpublishedForStaff?: boolean;
}): PatientVisitInstruction[] {
  const targetBranch = params.branchId ? resolveRecordBranchId(params.branchId) : null;
  return params.instructions.filter((instr) => {
    if (!params.includeUnpublishedForStaff && instr.status !== 'Published') {
      return false;
    }
    if (instr.status === 'Archived') return false;
    if (targetBranch && instr.branchId !== 'all' && instr.branchId !== targetBranch) {
      return false;
    }
    if (params.department && instr.department && instr.department !== params.department) {
      return false;
    }
    if (params.doctorName && instr.doctorName && instr.doctorName !== params.doctorName) {
      return false;
    }
    if (params.appointmentType && instr.appointmentType && instr.appointmentType !== params.appointmentType) {
      return false;
    }
    return true;
  });
}

// ============================================================================
// 3. CONFIGURABLE PRIVACY-SAFE WAITING ROOM DISPLAY
// ============================================================================

export function createDefaultWaitingRoomDisplayConfig(
  branchId: string = DEFAULT_BRANCH_ID
): WaitingRoomDisplayConfig {
  return {
    branchId: resolveRecordBranchId(branchId),
    displayMode: 'token_only', // Strict zero-PII default
    showDepartment: true,
    showRoomNumber: true,
    announcements: [
      {
        id: `ann-welcome-${resolveRecordBranchId(branchId)}`,
        branchId: resolveRecordBranchId(branchId),
        title: 'Welcome to SmartCare OPD',
        message:
          'Please keep your queue token number ready. Reception staff will call your token and direct you to your consultation room.',
        active: true,
        updatedAt: '2026-03-01T09:00:00.000Z',
        updatedByUid: 'system',
        updatedByName: 'Clinic Administration',
      },
    ],
    updatedAt: '2026-03-01T09:00:00.000Z',
    updatedByUid: 'system',
    updatedByName: 'Clinic Administration',
  };
}

export function assertCanManageWaitingRoomDisplay(
  actor: JourneyActorContext | null | undefined
): void {
  if (!actor || actor.role !== 'Admin') {
    throw new Error(
      'Access denied: only Clinic Admin may configure waiting-room display privacy mode or public announcements.'
    );
  }
}

export function updateWaitingRoomDisplayConfig(params: {
  actor: JourneyActorContext;
  currentConfig: WaitingRoomDisplayConfig;
  displayMode?: WaitingRoomDisplayMode;
  showDepartment?: boolean;
  showRoomNumber?: boolean;
  nowIso?: string;
}): WaitingRoomDisplayConfig {
  assertCanManageWaitingRoomDisplay(params.actor);
  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...params.currentConfig,
    displayMode: params.displayMode || params.currentConfig.displayMode,
    showDepartment: params.showDepartment ?? params.currentConfig.showDepartment,
    showRoomNumber: params.showRoomNumber ?? params.currentConfig.showRoomNumber,
    updatedAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
  };
}

export function sanitizeWaitingRoomAnnouncementText(text: string, label = 'Announcement'): string {
  const clean = String(text || '').replace(/[\r\n]+/g, ' ').trim();
  if (clean.length < 4) {
    throw new Error(`${label} must be at least 4 characters.`);
  }
  if (ANNOUNCEMENT_CLINICAL_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Privacy safeguard: waiting-room ${label} cannot expose clinical diagnoses, prescriptions, or patient identifiers.`
    );
  }
  if (SECRET_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(`Security safeguard: ${label} cannot contain credentials.`);
  }
  return clean.slice(0, 300);
}

export function addOrUpdateWaitingRoomAnnouncement(params: {
  actor: JourneyActorContext;
  currentConfig: WaitingRoomDisplayConfig;
  title: string;
  message: string;
  active?: boolean;
  announcementId?: string;
  nowIso?: string;
}): WaitingRoomDisplayConfig {
  assertCanManageWaitingRoomDisplay(params.actor);
  const title = sanitizeWaitingRoomAnnouncementText(params.title, 'Announcement title').slice(0, 100);
  const message = sanitizeWaitingRoomAnnouncementText(params.message, 'Announcement message');
  const nowIso = params.nowIso || new Date().toISOString();
  const id = params.announcementId || makeId('ann');

  const nextAnn: WaitingRoomAnnouncement = {
    id,
    branchId: params.currentConfig.branchId,
    title,
    message,
    active: params.active ?? true,
    updatedAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
  };

  const exists = params.currentConfig.announcements.some((a) => a.id === id);
  const announcements = exists
    ? params.currentConfig.announcements.map((a) => (a.id === id ? nextAnn : a))
    : [nextAnn, ...params.currentConfig.announcements].slice(0, 20);

  return {
    ...params.currentConfig,
    announcements,
    updatedAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
  };
}

// ============================================================================
// 4. PORTAL CONFIRMATION & RESCHEDULE REQUEST WORKFLOWS
// ============================================================================

export function buildPortalRescheduleRequest(params: {
  appointment: Appointment;
  linkedPatientDocId: string;
  linkedPatientCode?: string;
  requestedDate: string;
  requestedTime: string;
  reason: string;
  doctors: DoctorSetting[];
  appointments: Appointment[];
  clinicSettings: ClinicSettings;
  todayIso: string;
  nowIso?: string;
}): PortalRescheduleRequest {
  const {
    appointment,
    linkedPatientDocId,
    linkedPatientCode,
    requestedDate,
    requestedTime,
    reason,
    doctors,
    appointments,
    clinicSettings,
    todayIso,
  } = params;

  if (!isRecordOwnedByPatient(appointment.patientId, linkedPatientDocId, linkedPatientCode)) {
    throw new Error('Access denied: appointment does not belong to the authenticated patient.');
  }
  if (!['Scheduled'].includes(appointment.status)) {
    throw new Error(`Appointments in '${appointment.status}' status cannot be rescheduled.`);
  }
  if (!requestedDate || requestedDate < todayIso) {
    throw new Error('Requested reschedule date must be today or in the future.');
  }

  const parsedMins = parseTimeToMinutes(requestedTime);
  if (parsedMins === null) {
    throw new Error('Please choose a valid reschedule time slot.');
  }
  const normalizedTime = formatMinutesTo12h(parsedMins);

  // Enforce clinic slot availability rules — patients cannot force overlapping slots
  const doctor = doctors.find((d) => d.name === appointment.doctorName);
  if (!doctor || !doctor.active) {
    throw new Error(`Dr. ${appointment.doctorName} is currently inactive for rescheduling.`);
  }

  const duration = Math.max(
    5,
    appointment.durationMinutes || doctor.slotDurationMinutes || clinicSettings.defaultSlotDurationMinutes || 15
  );
  const conflict = appointments.find(
    (other) =>
      other.id !== appointment.id &&
      other.doctorName === appointment.doctorName &&
      other.date === requestedDate &&
      other.status !== 'Cancelled' &&
      other.status !== 'No Show' &&
      isAppointmentTimeOverlapping(
        normalizedTime,
        duration,
        other.time,
        other.durationMinutes || duration
      )
  );
  if (conflict) {
    throw new Error(
      `Requested slot ${normalizedTime} on ${requestedDate} is already reserved. Please choose another available slot.`
    );
  }

  const cleanReason = reason.trim();
  if (cleanReason.length < 3) {
    throw new Error('Please provide a brief reason (at least 3 characters) for your reschedule request.');
  }

  return {
    requestedDate,
    requestedTime: normalizedTime,
    reason: cleanReason.slice(0, 256),
    status: 'Pending Clinic Approval',
    requestedAt: params.nowIso || new Date().toISOString(),
  };
}

export function confirmPortalBookingByStaff(params: {
  actor: JourneyActorContext;
  appointment: Appointment;
  decision: 'Confirmed' | 'Declined';
  notes?: string;
  roleMatrix?: RolePermissionsMatrix;
  nowIso?: string;
}): Partial<Appointment> {
  const { actor, appointment, decision, notes, roleMatrix = DEFAULT_ROLE_PERMISSIONS } = params;
  if (!actor || actor.role === 'Patient') {
    throw new Error('Only authorized clinic staff can confirm or decline portal bookings.');
  }
  if (
    actor.role !== 'Admin' &&
    !hasModulePermission(roleMatrix, actor.role, 'appointments', 'edit')
  ) {
    throw new Error(`Role '${actor.role}' cannot confirm appointment bookings.`);
  }
  const branchId = resolveRecordBranchId(appointment.branchId);
  if (!canStaffAccessBranch(actor as any, branchId)) {
    throw new Error(`Unauthorized branch access for ${branchId}.`);
  }

  const nowIso = params.nowIso || new Date().toISOString();
  if (decision === 'Declined') {
    return {
      confirmationStatus: 'Declined',
      status: 'Cancelled',
      cancellationReason: notes?.trim() || 'Booking request declined by clinic reception',
      confirmedAt: nowIso,
      confirmedByUid: actor.uid,
      confirmedByName: actor.name,
    };
  }

  return {
    confirmationStatus: 'Confirmed',
    confirmedAt: nowIso,
    confirmedByUid: actor.uid,
    confirmedByName: actor.name,
  };
}

// ============================================================================
// 5. VISIT PROGRESS & RECEPTION COORDINATION BOARD
// ============================================================================

export function buildVisitCoordinationBoard(params: {
  actor: JourneyActorContext;
  appointments: Appointment[];
  consultations: Consultation[];
  invoices: Invoice[];
  payments: PaymentRecord[];
  visitClosures: VisitClosureRecord[];
  branches: ClinicBranch[];
  date: string;
  branchScope?: string;
  nowIso?: string;
}): VisitCoordinationSummary {
  const {
    actor,
    appointments,
    consultations,
    invoices,
    payments,
    visitClosures,
    branches,
    date,
    branchScope = 'all',
    nowIso = new Date().toISOString(),
  } = params;

  if (!actor || actor.role === 'Patient') {
    throw new Error('Unauthorized: staff session required for reception visit coordination.');
  }

  const scopedApts = appointments.filter((a) => {
    const bId = resolveRecordBranchId(a.branchId);
    if (!canStaffAccessBranch(actor as any, bId)) return false;
    if (branchScope !== 'all' && bId !== branchScope) return false;
    return a.date === date;
  });

  let checkedInCount = 0;
  let waitingCount = 0;
  let pausedCount = 0;
  let calledCount = 0;
  let inConsultationCount = 0;
  let delayedCount = 0;
  let billingPendingCount = 0;
  let visitClosedCount = 0;
  let pendingPortalConfirmationsCount = 0;
  let pendingRescheduleRequestsCount = 0;
  let pendingCancellationRequestsCount = 0;

  const items: VisitCoordinationItem[] = [];

  for (const apt of scopedApts) {
    const bId = resolveRecordBranchId(apt.branchId);
    const branchObj = branches.find((b) => b.id === bId);
    const localNow = getBranchLocalDateAndMinutes(nowIso, branchObj?.timezone || 'Asia/Kolkata');
    const schedMins = parseTimeToMinutes(apt.time);

    if (
      apt.bookingSource === 'Patient Portal' &&
      apt.status === 'Scheduled' &&
      apt.confirmationStatus === 'Pending Clinic Confirmation'
    ) {
      pendingPortalConfirmationsCount += 1;
    }
    if (apt.rescheduleRequest?.status === 'Pending Clinic Approval') {
      pendingRescheduleRequestsCount += 1;
    }
    if (apt.cancellationRequested && apt.status !== 'Cancelled') {
      pendingCancellationRequestsCount += 1;
    }

    if (['Checked In', 'Waiting', 'Paused', 'Called', 'In Consultation', 'Completed'].includes(apt.status)) {
      checkedInCount += 1;
    }
    if (apt.status === 'Checked In' || apt.status === 'Waiting') waitingCount += 1;
    if (apt.status === 'Paused') pausedCount += 1;
    if (apt.status === 'Called') calledCount += 1;
    if (apt.status === 'In Consultation') inConsultationCount += 1;

    let delayMinutes: number | null = null;
    let isDelayed = false;
    if (
      apt.status === 'Scheduled' &&
      localNow &&
      localNow.date === apt.date &&
      schedMins !== null &&
      localNow.minutes > schedMins + 15
    ) {
      delayMinutes = localNow.minutes - schedMins;
      isDelayed = true;
      delayedCount += 1;
    } else if (
      ['Checked In', 'Waiting', 'Paused'].includes(apt.status) &&
      apt.checkedInAt &&
      Date.parse(nowIso) - Date.parse(apt.checkedInAt) > 30 * 60_000
    ) {
      delayMinutes = Math.round((Date.parse(nowIso) - Date.parse(apt.checkedInAt)) / 60_000);
      isDelayed = true;
      delayedCount += 1;
    }

    const timeline = buildPatientJourneyTimeline({
      appointment: apt,
      viewerRole: actor.role,
      consultations,
      invoices,
      payments,
      visitClosures,
    });

    const billingStage = timeline?.stages.find((s) => s.key === 'billing_status');
    const billingStatus: VisitCoordinationItem['billingStatus'] =
      actor.role === 'Pharmacist'
        ? 'Restricted'
        : billingStage?.status === 'Completed'
        ? 'Settled'
        : billingStage?.status === 'In Progress'
        ? 'Pending Payment'
        : 'No Invoice Yet';

    if (billingStatus === 'Pending Payment') {
      billingPendingCount += 1;
    }

    const closedStage = timeline?.stages.find((s) => s.key === 'visit_closed');
    const visitClosed = closedStage?.status === 'Completed';
    if (visitClosed) {
      visitClosedCount += 1;
    }

    const consultationStatus: VisitCoordinationItem['consultationStatus'] =
      apt.status === 'Completed' || timeline?.stages.find((s) => s.key === 'consultation_completed')?.status === 'Completed'
        ? 'Completed'
        : apt.status === 'In Consultation'
        ? 'In Progress'
        : 'Not Started';

    items.push({
      appointmentId: apt.id,
      tokenNumber: apt.tokenNumber,
      patientId: apt.patientId,
      patientName: apt.patientName,
      branchId: bId,
      branchCode: branchObj?.code || 'MAIN',
      doctorName: apt.doctorName,
      department: apt.department,
      scheduledTime: apt.time,
      status: apt.status,
      arrivalStatus: apt.arrivalStatus,
      identityConfirmed: Boolean(apt.identityConfirmed || apt.checkedInAt),
      isDelayed,
      delayMinutes,
      assignedRoomNumber: apt.assignedRoomNumber,
      checkedInAt: isValidTimestamp(apt.checkedInAt) ? apt.checkedInAt : null,
      calledAt: isValidTimestamp(apt.calledAt) ? apt.calledAt : null,
      consultationStatus,
      billingStatus,
      visitClosed,
      completedStagesCount: timeline?.completedStagesCount || 1,
      totalStagesCount: timeline?.totalStagesCount || 10,
      progressPercent: timeline?.progressPercent || 10,
    });
  }

  items.sort((a, b) => a.tokenNumber - b.tokenNumber);

  return {
    branchScope,
    date,
    checkedInCount,
    waitingCount,
    pausedCount,
    calledCount,
    inConsultationCount,
    delayedCount,
    billingPendingCount,
    visitClosedCount,
    pendingPortalConfirmationsCount,
    pendingRescheduleRequestsCount,
    pendingCancellationRequestsCount,
    items,
  };
}

// ============================================================================
// 6. POST-VISIT EXPERIENCE FEEDBACK & CONSENT COMPLIANCE
// ============================================================================

export function evaluatePostVisitFeedbackEligibility(params: {
  appointment: Appointment;
  visitClosures?: VisitClosureRecord[];
  feedbacks?: PatientFeedbackRecord[];
  consents?: PatientConsentRecord[];
  commPreferences?: PatientCommunicationPreferences | null;
  privacyPreferences?: PatientPrivacyPreferences | null;
}): {
  eligible: boolean;
  alreadySubmitted: boolean;
  consentAllowed: boolean;
  reason: string;
  existingFeedback?: PatientFeedbackRecord;
} {
  const {
    appointment,
    visitClosures = [],
    feedbacks = [],
    consents = [],
    commPreferences,
    privacyPreferences,
  } = params;

  const existingFeedback = feedbacks.find(
    (f) => f.appointmentId === appointment.id && f.status !== 'Archived'
  );
  if (existingFeedback) {
    return {
      eligible: false,
      alreadySubmitted: true,
      consentAllowed: true,
      reason: 'Feedback already submitted for this visit.',
      existingFeedback,
    };
  }

  const closed =
    appointment.status === 'Completed' ||
    visitClosures.some((vc) => vc.appointmentId === appointment.id && vc.status === 'Closed');
  if (!closed) {
    return {
      eligible: false,
      alreadySubmitted: false,
      consentAllowed: true,
      reason: 'Feedback invitation becomes available once consultation/visit is completed.',
    };
  }

  // Respect Phase 29 & Phase 71 patient privacy/consent preferences
  if (privacyPreferences?.portalFeatures?.patientFeedbackEnabled === false) {
    return {
      eligible: false,
      alreadySubmitted: false,
      consentAllowed: false,
      reason: 'Patient has disabled post-visit feedback invitations in Privacy Preferences.',
    };
  }
  if (
    commPreferences &&
    !commPreferences.generalAnnouncements &&
    !commPreferences.appointmentReminders &&
    !commPreferences.followUpReminders
  ) {
    return {
      eligible: false,
      alreadySubmitted: false,
      consentAllowed: false,
      reason: 'Patient has opted out of clinic outreach notifications.',
    };
  }
  const withdrawnFeedbackConsent = consents.some(
    (c) =>
      (c.purpose === 'general_clinic_announcements' || c.purpose === 'appointment_followup_reminders') &&
      c.status === 'Withdrawn'
  );
  if (withdrawnFeedbackConsent && privacyPreferences?.portalFeatures?.patientFeedbackEnabled === undefined) {
    return {
      eligible: false,
      alreadySubmitted: false,
      consentAllowed: false,
      reason: 'Outreach consent withdrawn by patient.',
    };
  }

  return {
    eligible: true,
    alreadySubmitted: false,
    consentAllowed: true,
    reason: 'Eligible for In-App post-visit experience feedback.',
  };
}

// ============================================================================
// 7. PATIENT JOURNEY ANALYTICS (ZERO PII, NO INVENTED TIMESTAMPS)
// ============================================================================

export function computePatientJourneyAnalytics(params: {
  appointments: Appointment[];
  consultations: Consultation[];
  visitClosures?: VisitClosureRecord[];
  followUps?: FollowUpRecommendation[];
  feedbacks?: PatientFeedbackRecord[];
  branches: ClinicBranch[];
  branchIds: string[];
  startDate: string;
  endDate: string;
}): PatientJourneyAnalytics {
  const {
    appointments,
    consultations,
    visitClosures = [],
    followUps = [],
    feedbacks = [],
    branchIds,
    startDate,
    endDate,
  } = params;

  const branchSet = new Set(branchIds.length > 0 ? branchIds : [DEFAULT_BRANCH_ID]);
  const missingDataSignals: string[] = [];

  const scopedApts = appointments.filter(
    (a) =>
      branchSet.has(resolveRecordBranchId(a.branchId)) &&
      isDateInRange(a.date, startDate, endDate)
  );
  const scopedCons = consultations.filter(
    (c) =>
      branchSet.has(resolveRecordBranchId(c.branchId)) &&
      isDateInRange(c.date, startDate, endDate)
  );
  const scopedClosures = visitClosures.filter(
    (vc) =>
      branchSet.has(resolveRecordBranchId(vc.branchId)) &&
      isDateInRange(vc.visitDate, startDate, endDate)
  );

  const totalAppointmentsCount = scopedApts.length;
  const checkedInCount = scopedApts.filter(
    (a) =>
      Boolean(a.checkedInAt) ||
      ['Checked In', 'Waiting', 'Paused', 'Called', 'In Consultation', 'Completed'].includes(a.status)
  ).length;
  const cancelledCount = scopedApts.filter((a) => a.status === 'Cancelled').length;
  const noShowCount = scopedApts.filter((a) => a.status === 'No Show').length;
  const portalBookingCount = scopedApts.filter((a) => a.bookingSource === 'Patient Portal').length;

  const completedAptCount = scopedApts.filter((a) => a.status === 'Completed').length;
  const consultationThroughputCount = Math.max(completedAptCount, scopedCons.length);

  // Wait-time ONLY from reliable timestamps (checkedInAt AND (calledAt || consultationStartedAt))
  const waitSamples: number[] = [];
  let waitingTimeUnavailableCount = 0;
  for (const apt of scopedApts) {
    const startTs = isValidTimestamp(apt.checkedInAt) ? apt.checkedInAt : null;
    const endTs = isValidTimestamp(apt.calledAt)
      ? apt.calledAt
      : isValidTimestamp(apt.consultationStartedAt)
      ? apt.consultationStartedAt
      : null;

    if (startTs && endTs) {
      const mins = Math.round((Date.parse(endTs) - Date.parse(startTs)) / 60_000);
      if (mins >= 0 && mins <= 720) {
        waitSamples.push(mins);
      } else {
        waitingTimeUnavailableCount += 1;
      }
    } else if (['Called', 'In Consultation', 'Completed'].includes(apt.status)) {
      waitingTimeUnavailableCount += 1;
    }
  }

  const averageWaitingMinutes =
    waitSamples.length > 0
      ? Math.round((waitSamples.reduce((s, v) => s + v, 0) / waitSamples.length) * 10) / 10
      : null;
  const waitingTimeNote =
    waitSamples.length > 0
      ? `Computed from ${waitSamples.length} visits with verified check-in and call/start timestamps.`
      : 'Unavailable: no visits in selected scope contain both check-in and call timestamps.';
  if (waitSamples.length === 0 && totalAppointmentsCount > 0) {
    missingDataSignals.push(waitingTimeNote);
  } else if (waitingTimeUnavailableCount > 0) {
    missingDataSignals.push(
      `${waitingTimeUnavailableCount} progressed visit(s) omitted from waiting-time average due to missing check-in or call timestamp.`
    );
  }

  // Visit completion time ONLY where check-in and closure/completion timestamps exist
  const completionSamples: number[] = [];
  let visitCompletionUnavailableCount = 0;
  for (const apt of scopedApts) {
    const startTs = isValidTimestamp(apt.checkedInAt) ? apt.checkedInAt : null;
    const closureMatch = scopedClosures.find((vc) => vc.appointmentId === apt.id && vc.status === 'Closed');
    const endTs = isValidTimestamp(closureMatch?.closedAtUtc)
      ? closureMatch!.closedAtUtc!
      : isValidTimestamp(apt.completedAt)
      ? apt.completedAt!
      : null;

    if (startTs && endTs) {
      const mins = Math.round((Date.parse(endTs) - Date.parse(startTs)) / 60_000);
      if (mins >= 0 && mins <= 1440) {
        completionSamples.push(mins);
      } else {
        visitCompletionUnavailableCount += 1;
      }
    } else if (apt.status === 'Completed' || closureMatch?.status === 'Closed') {
      visitCompletionUnavailableCount += 1;
    }
  }

  const averageVisitCompletionMinutes =
    completionSamples.length > 0
      ? Math.round((completionSamples.reduce((s, v) => s + v, 0) / completionSamples.length) * 10) / 10
      : null;
  const visitCompletionNote =
    completionSamples.length > 0
      ? `Computed from ${completionSamples.length} closed/completed visits with check-in and completion timestamps.`
      : 'Unavailable: no completed visits in selected scope contain both check-in and completion/closure timestamps.';
  if (completionSamples.length === 0 && consultationThroughputCount > 0) {
    missingDataSignals.push(visitCompletionNote);
  }

  // Follow-ups scoped via branch or consultation
  const consBranchLookup = new Map<string, string>();
  consultations.forEach((c) => consBranchLookup.set(c.id, resolveRecordBranchId(c.branchId)));
  const scopedFollowUps = followUps.filter((f) => {
    const bId = consBranchLookup.get(f.consultationId) || DEFAULT_BRANCH_ID;
    return (
      branchSet.has(bId) &&
      f.status !== 'Cancelled' &&
      isDateInRange(f.recommendedDate, startDate, endDate)
    );
  });
  const followUpRecommendedCount = scopedFollowUps.length;
  const followUpScheduledOrCompletedCount = scopedFollowUps.filter(
    (f) => f.status === 'Scheduled' || f.status === 'Completed'
  ).length;

  // Feedback response rate among eligible completed visits
  const feedbackEligibleCount = scopedApts.filter((a) => a.status === 'Completed').length;
  const completedIds = new Set(scopedApts.filter((a) => a.status === 'Completed').map((a) => a.id));
  const scopedFeedbacks = feedbacks.filter(
    (fb) =>
      fb.status !== 'Archived' &&
      branchSet.has(resolveRecordBranchId(fb.branchId)) &&
      ((fb.appointmentId && completedIds.has(fb.appointmentId)) ||
        isDateInRange((fb.submissionDate || fb.createdAt || '').slice(0, 10), startDate, endDate))
  );
  const feedbackResponsesCount = scopedFeedbacks.length;

  const pct = (part: number, total: number) =>
    total > 0 ? Math.min(100, Math.round((part / total) * 100)) : 0;

  return {
    scope: {
      startDate,
      endDate,
      selectedBranchIds: Array.from(branchSet),
    },
    zeroPatientPiiNotice: true,
    totalAppointmentsCount,
    checkedInCount,
    appointmentToCheckInConversionPct: pct(checkedInCount, totalAppointmentsCount),
    averageWaitingMinutes,
    waitingTimeSampleCount: waitSamples.length,
    waitingTimeUnavailableCount,
    waitingTimeNote,
    consultationThroughputCount,
    averageVisitCompletionMinutes,
    visitCompletionSampleCount: completionSamples.length,
    visitCompletionUnavailableCount,
    visitCompletionNote,
    cancelledCount,
    cancellationRatePct: pct(cancelledCount, totalAppointmentsCount),
    noShowCount,
    missedTokenNoShowRatePct: pct(noShowCount, totalAppointmentsCount),
    portalBookingCount,
    portalBookingUsagePct: pct(portalBookingCount, totalAppointmentsCount),
    followUpRecommendedCount,
    followUpScheduledOrCompletedCount,
    followUpCompletionPct: pct(followUpScheduledOrCompletedCount, followUpRecommendedCount),
    feedbackEligibleCount,
    feedbackResponsesCount,
    feedbackResponseRatePct: pct(feedbackResponsesCount, Math.max(feedbackEligibleCount, feedbackResponsesCount)),
    missingDataSignals,
  };
}
