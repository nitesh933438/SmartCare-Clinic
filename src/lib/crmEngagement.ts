/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Appointment,
  ConsentPurpose,
  CrmCampaignChannel,
  CrmCampaignRecord,
  CrmCampaignStatus,
  CrmContactAttempt,
  CrmDashboardSummary,
  CrmEngagementTask,
  CrmEngagementTaskCategory,
  CrmFollowUpOutcome,
  CrmMessageTemplate,
  CrmPatientOverview,
  CrmSegmentConfig,
  CrmSegmentType,
  CrmTemplateCategory,
  LoyaltyLedgerEntry,
  LoyaltyLedgerEntryType,
  LoyaltyProgramConfig,
  Patient,
  PatientCommunicationPreferences,
  PatientConsentRecord,
  PatientFeedbackRecord,
  PatientLoyaltySummary,
  PatientRelationshipStatus,
  StaffRole,
} from '../types/clinic';
import { canStaffAccessBranch, DEFAULT_BRANCH_ID, resolveRecordBranchId } from './branchIsolation';
import { SECRET_PATTERNS } from './securityOperations';

export interface CrmActorContext {
  uid: string;
  name: string;
  role: StaffRole | 'Patient';
  status?: string;
  branchId?: string;
  branchIds?: string[];
}

export const CRM_DISCLOSURES = {
  noExternalGatewayNotice:
    'Communication Mode: Internal Clinic Tasks & In-App Alerts Only. SmartCare Clinic operates on Firebase Spark Free Tier without third-party SMS gateways, Twilio, or SendGrid; communication campaigns generate internal staff outreach actions without mock delivery claims.',
  antiClinicalMarketingNotice:
    'Anti-Clinical Segmentation Guard: Patient engagement segments and templates are strictly restricted to operational milestones (attendance, visit dates, onboarding). Segments based on diagnoses, diseases, prescriptions, or sensitive medical conditions are strictly prohibited.',
  consentRequiredNotice:
    'Consent & Preference Enforcement: Outreach is only permitted for patients with explicit, active communication consent. Patients who opted out or withdrew consent are automatically excluded from campaign targets.',
  nonClinicalLoyaltyNotice:
    'Non-Clinical Loyalty Safeguard: Loyalty rewards are strictly limited to general clinic attendance. Clinical diagnoses, prescription purchases, medicine volumes, or medical procedures are never rewarded with loyalty points.',
} as const;

export const DEFAULT_LOYALTY_CONFIG: LoyaltyProgramConfig = {
  enabled: true,
  programName: 'SmartCare Patient Appreciation Programme',
  pointsPerCompletedVisit: 50,
  pointsRedemptionRate: 1, // 1 point = ₹1
  minimumPointsToRedeem: 100,
  expiryDays: 365,
  termsAndConditions:
    'Points are earned exclusively on completed clinic consultation visits. Points cannot be transferred, exchanged for cash, or awarded for medicine purchases or medical procedures. Unused points expire 365 days from award.',
  updatedAt: new Date().toISOString(),
  updatedByUid: 'system',
  updatedByName: 'System Baseline',
};

const CRM_CLINICAL_SAFEGUARD_PATTERNS: RegExp[] = [
  /\bdiagnosis\b/i,
  /\bchief\s*complaint\b/i,
  /\bmrn\b/i,
  /\bprescription\b/i,
  /\bhypertension\b/i,
  /\bdiabetes\b/i,
  /\basthma\b/i,
  /\bcancer\b/i,
  /\bchemotherapy\b/i,
  /\bantibiotic\b/i,
  /\bdosage\b/i,
  /\baadhaar\b/i,
  /\bpan\s*card\b/i,
  /\bssn\b/i,
  /\bsc-\d{4}-\d{3,}/i,
];

const MEDICAL_MARKETING_PROHIBITED_PATTERNS: RegExp[] = [
  /\bguaranteed\s+(?:cure|treatment|recovery)\b/i,
  /\b100%\s+(?:cure|effective|safe)\b/i,
  /\bmiracle\s+(?:cure|medicine|doctor)\b/i,
  /\bdiscount\s+on\s+(?:medicine|surgery|procedure)\b/i,
  /\bbuy\s+\d+\s+get\s+\d+\s+free\b/i,
];

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function makeCode(prefix: string): string {
  const year = new Date().getUTCFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${year}-${rand}`;
}

// ============================================================================
// SAFEGUARDS & RBAC
// ============================================================================

export function assertNoClinicalDetailsInCrmText(
  text: string | undefined,
  fieldLabel = 'CRM content'
): string {
  const clean = String(text || '').replace(/[\r\n]+/g, ' ').trim();
  if (!clean) return '';

  if (CRM_CLINICAL_SAFEGUARD_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Privacy safeguard: "${fieldLabel}" must not contain patient clinical diagnoses, prescriptions, or sensitive medical identifiers.`
    );
  }
  if (SECRET_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Security safeguard: "${fieldLabel}" must not store raw credentials, passwords, or tokens.`
    );
  }
  if (MEDICAL_MARKETING_PROHIBITED_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Ethical clinical marketing safeguard: "${fieldLabel}" must not make misleading treatment guarantees, bulk medicine discounts, or commercial cures.`
    );
  }
  return clean;
}

export function assertCrmViewAccess(actor: CrmActorContext): void {
  if (!actor || !actor.uid) {
    throw new Error('Authentication required for Clinic CRM access.');
  }
  if (actor.role === 'Patient') {
    throw new Error('Access denied: Patient Portal accounts cannot view Clinic CRM administrative dashboards.');
  }
  if (actor.status && actor.status !== 'active') {
    throw new Error('Access denied: inactive or suspended staff accounts cannot access CRM records.');
  }
  if (actor.role === 'Pharmacist') {
    throw new Error('Access denied: Pharmacist role has no unrestricted CRM or patient outreach access.');
  }
}

export function assertCrmAdminGovernance(
  actor: CrmActorContext,
  actionLabel = 'perform CRM administrative governance'
): void {
  assertCrmViewAccess(actor);
  if (actor.role !== 'Admin') {
    throw new Error(`Access denied: Clinic Admin role required to ${actionLabel}.`);
  }
}

export function assertCrmOperationalAccess(
  actor: CrmActorContext,
  branchId: string,
  actionLabel = 'perform patient engagement outreach'
): void {
  assertCrmViewAccess(actor);
  if (actor.role === 'Admin') return;

  if (actor.role !== 'Receptionist' && actor.role !== 'Doctor') {
    throw new Error(`Access denied: Admin, Receptionist or Doctor role required to ${actionLabel}.`);
  }

  const resolvedBranch = resolveRecordBranchId(branchId);
  if (branchId !== 'all' && !canStaffAccessBranch(actor as any, resolvedBranch)) {
    throw new Error(`Branch isolation guard: staff member cannot ${actionLabel} for branch ${branchId}.`);
  }
}

// ============================================================================
// 1. PATIENT RELATIONSHIP OVERVIEW
// ============================================================================

export function computePatientRelationshipStatus(params: {
  registrationDate: string;
  lastVisitDate?: string | null;
  consentStatus: 'Granted' | 'Withdrawn' | 'Not Recorded';
  completedVisitsCount?: number;
  nowIso?: string;
}): PatientRelationshipStatus {
  if (params.consentStatus === 'Withdrawn') {
    return 'Consent Withdrawn / Opted Out';
  }

  const nowMs = Date.parse(params.nowIso || new Date().toISOString());
  const regMs = Date.parse(params.registrationDate);
  const daysSinceReg = Number.isFinite(regMs) ? (nowMs - regMs) / (24 * 60 * 60 * 1000) : 999;

  if (!params.lastVisitDate) {
    if (daysSinceReg <= 30) return 'New / Recent';
    return 'Dormant';
  }

  const visitMs = Date.parse(params.lastVisitDate);
  const daysSinceVisit = Number.isFinite(visitMs) ? (nowMs - visitMs) / (24 * 60 * 60 * 1000) : 999;

  if (daysSinceVisit > 180) {
    return 'Dormant';
  }

  if ((params.completedVisitsCount || 0) >= 5) {
    return 'Loyal / Regular';
  }

  return 'Active';
}

export function buildPatientCrmOverview(params: {
  patients: Patient[];
  appointments: Appointment[];
  followUps?: any[];
  consents?: PatientConsentRecord[];
  preferences?: PatientCommunicationPreferences[];
  feedbacks?: PatientFeedbackRecord[];
  loyaltyEntries?: LoyaltyLedgerEntry[];
  branchScope?: string;
  nowIso?: string;
}): CrmPatientOverview[] {
  const nowIso = params.nowIso || new Date().toISOString();
  const branchScope = params.branchScope || 'all';

  const matchesScope = (bId?: string) =>
    branchScope === 'all' || !bId || resolveRecordBranchId(bId) === branchScope;

  const relevantPatients = params.patients.filter(
    (p) => p.status !== 'Archived' && matchesScope(p.branchId)
  );

  return relevantPatients.map((p) => {
    // 1. Appointments & Upcoming
    const patientAppointments = params.appointments
      .filter((a) => (a.patientId === p.id || a.patientId === p.patientId) && a.status !== 'Cancelled')
      .sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));

    const upcomingAppt = patientAppointments
      .filter((a) => a.date >= nowIso.slice(0, 10) && a.status === 'Scheduled')
      .sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')))[0];

    const completedVisitsCount = patientAppointments.filter((a) => a.status === 'Completed').length;

    // 2. Follow-Up Status
    const patientFollowUps = (params.followUps || [])
      .filter((f) => (f.patientId === p.id || f.patientId === p.patientId) && f.status !== 'Cancelled' && f.status !== 'Completed')
      .sort((a, b) => (a.recommendedDate || a.dueDate || '').localeCompare(b.recommendedDate || b.dueDate || ''));
    const nextFollowUp = patientFollowUps[0];

    // 3. Consent & Preferences
    const patientConsent = (params.consents || []).find(
      (c) => c.patientDocId === p.id || c.patientUid === p.portalUid || c.patientCode === p.patientId
    );
    const consentStatus: 'Granted' | 'Withdrawn' | 'Not Recorded' = patientConsent
      ? (patientConsent.status as 'Granted' | 'Withdrawn' | 'Not Recorded')
      : 'Not Recorded';

    const patientPref = (params.preferences || []).find(
      (pref) => pref.patientDocId === p.id || pref.patientUid === p.portalUid || pref.patientCode === p.patientId
    );

    const communicationChannelsAllowed = {
      inApp: patientPref ? patientPref.generalAnnouncements && consentStatus !== 'Withdrawn' : consentStatus !== 'Withdrawn',
      phone: patientPref ? patientPref.appointmentReminders && consentStatus !== 'Withdrawn' : consentStatus === 'Granted',
      desk: true,
    };

    // 4. Feedback
    const hasUnresolvedFeedback = (params.feedbacks || []).some(
      (fb) =>
        (fb.patientId === p.id || fb.patientCode === p.patientId) &&
        (fb.overallRating <= 2 || fb.status === 'Submitted' || fb.status === 'Correction Enabled')
    );

    // 5. Loyalty Balance
    const patientLoyalty = (params.loyaltyEntries || []).filter(
      (l) => l.patientId === p.id || l.patientId === p.patientId
    );
    const balance = patientLoyalty.reduce((sum, item) => sum + (Number.isInteger(item.pointsDelta) ? item.pointsDelta : 0), 0);

    const relStatus = computePatientRelationshipStatus({
      registrationDate: p.registrationDate || nowIso.slice(0, 10),
      lastVisitDate: p.lastVisit || null,
      consentStatus,
      completedVisitsCount,
      nowIso,
    });

    return {
      patientId: p.id,
      patientDocId: p.id,
      patientCode: p.patientId,
      patientName: p.name,
      phone: p.phone,
      branchId: resolveRecordBranchId(p.branchId),
      registrationDate: p.registrationDate || nowIso.slice(0, 10),
      lastVisitDate: p.lastVisit || null,
      relationshipStatus: relStatus,
      upcomingAppointmentRef: upcomingAppt
        ? {
            id: upcomingAppt.id,
            date: upcomingAppt.date,
            time: upcomingAppt.time,
            type: upcomingAppt.type,
          }
        : null,
      followUpStatus: nextFollowUp
        ? {
            id: nextFollowUp.id,
            dueDate: nextFollowUp.recommendedDate || nextFollowUp.dueDate || '',
            status: nextFollowUp.status || 'Pending',
            overdue: (nextFollowUp.recommendedDate || nextFollowUp.dueDate || '') < nowIso.slice(0, 10),
          }
        : null,
      consentStatus,
      communicationChannelsAllowed,
      feedbackFollowUpPending: hasUnresolvedFeedback,
      loyaltyPointsBalance: Math.max(0, balance),
      lastEngagementDate: p.lastVisit || p.registrationDate || null,
    };
  });
}

// ============================================================================
// 2. PATIENT ENGAGEMENT SEGMENTS
// ============================================================================

export const DEFAULT_SEGMENTS: Omit<CrmSegmentConfig, 'computedAudienceCount' | 'computedEligibleWithConsentCount' | 'lastComputedAt'>[] = [
  {
    id: 'seg_recent_reg',
    segmentCode: 'SEG-RECENT-REG',
    name: 'Recently Registered Patients',
    description: 'Patients who registered at the clinic in the last 30 days.',
    type: 'recently_registered',
    daysThreshold: 30,
    branchScope: 'all',
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'seg_upcoming_appt',
    segmentCode: 'SEG-UPCOMING-APPT',
    name: 'Upcoming Appointments (Next 7 Days)',
    description: 'Patients with a scheduled consultation in the next 7 days.',
    type: 'upcoming_appointments',
    daysThreshold: 7,
    branchScope: 'all',
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'seg_followup_due',
    segmentCode: 'SEG-FOLLOWUP-DUE',
    name: 'Scheduled Follow-Up Due',
    description: 'Patients with clinical follow-ups scheduled or overdue.',
    type: 'scheduled_followup_due',
    daysThreshold: 14,
    branchScope: 'all',
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'seg_unresolved_fb',
    segmentCode: 'SEG-FEEDBACK-RECOVERY',
    name: 'Unresolved Feedback & Low Ratings',
    description: 'Patients with low satisfaction ratings (<=2) requiring service recovery outreach.',
    type: 'unresolved_feedback',
    branchScope: 'all',
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'seg_dormant',
    segmentCode: 'SEG-DORMANT-VISIT',
    name: 'Dormant Patients (>180 Days)',
    description: 'Patients who have not visited the clinic in over 180 days.',
    type: 'dormant_no_visit',
    daysThreshold: 180,
    branchScope: 'all',
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'seg_incomplete_portal',
    segmentCode: 'SEG-PORTAL-ONBOARD',
    name: 'Incomplete Patient Portal Onboarding',
    description: 'Registered patients without an active linked patient portal account.',
    type: 'incomplete_portal_onboarding',
    branchScope: 'all',
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

export function evaluatePatientSegment(
  segmentType: CrmSegmentType,
  patient: CrmPatientOverview,
  options: { daysThreshold?: number; nowIso?: string } = {}
): boolean {
  const nowIso = options.nowIso || new Date().toISOString();
  const nowMs = Date.parse(nowIso);
  const todayStr = nowIso.slice(0, 10);
  const thresholdDays = options.daysThreshold || 30;

  switch (segmentType) {
    case 'recently_registered': {
      const regMs = Date.parse(patient.registrationDate);
      if (!Number.isFinite(regMs)) return false;
      const days = (nowMs - regMs) / (24 * 60 * 60 * 1000);
      return days >= 0 && days <= thresholdDays;
    }
    case 'upcoming_appointments': {
      if (!patient.upcomingAppointmentRef) return false;
      const apptDate = patient.upcomingAppointmentRef.date;
      const daysUntil = (Date.parse(apptDate) - Date.parse(todayStr)) / (24 * 60 * 60 * 1000);
      return daysUntil >= 0 && daysUntil <= (options.daysThreshold || 7);
    }
    case 'scheduled_followup_due': {
      if (!patient.followUpStatus) return false;
      const due = patient.followUpStatus.dueDate;
      if (!due) return false;
      // Due within next 14 days or already overdue
      const daysUntil = (Date.parse(due) - Date.parse(todayStr)) / (24 * 60 * 60 * 1000);
      return daysUntil <= (options.daysThreshold || 14);
    }
    case 'unresolved_feedback': {
      return patient.feedbackFollowUpPending;
    }
    case 'dormant_no_visit': {
      if (!patient.lastVisitDate) {
        const regMs = Date.parse(patient.registrationDate);
        return Number.isFinite(regMs) && (nowMs - regMs) / (24 * 60 * 60 * 1000) > 60;
      }
      const lastVisitMs = Date.parse(patient.lastVisitDate);
      if (!Number.isFinite(lastVisitMs)) return false;
      return (nowMs - lastVisitMs) / (24 * 60 * 60 * 1000) > (options.daysThreshold || 180);
    }
    case 'incomplete_portal_onboarding': {
      // Checked via relationship status or lack of in-app channel authorization
      return !patient.communicationChannelsAllowed.inApp && patient.consentStatus !== 'Withdrawn';
    }
    default:
      return false;
  }
}

export function filterAudienceForConsent(
  patients: CrmPatientOverview[]
): CrmPatientOverview[] {
  return patients.filter((p) => {
    if (p.consentStatus === 'Withdrawn') return false;
    if (p.relationshipStatus === 'Consent Withdrawn / Opted Out') return false;
    return true;
  });
}

export function computeSegmentMetrics(
  segment: CrmSegmentConfig,
  allPatients: CrmPatientOverview[],
  nowIso = new Date().toISOString()
): CrmSegmentConfig {
  const branchScoped = allPatients.filter(
    (p) => segment.branchScope === 'all' || p.branchId === segment.branchScope
  );

  const matched = branchScoped.filter((p) =>
    evaluatePatientSegment(segment.type, p, {
      daysThreshold: segment.daysThreshold,
      nowIso,
    })
  );

  const eligibleWithConsent = filterAudienceForConsent(matched);

  return {
    ...segment,
    computedAudienceCount: matched.length,
    computedEligibleWithConsentCount: eligibleWithConsent.length,
    lastComputedAt: nowIso,
  };
}

// ============================================================================
// 3. COMMUNICATION TEMPLATES
// ============================================================================

export const DEFAULT_TEMPLATES: CrmMessageTemplate[] = [
  {
    id: 'tmpl_appt_rem_en',
    templateCode: 'TMPL-APPT-EN',
    title: 'Appointment Reminder (English)',
    category: 'appointment_reminder',
    language: 'en',
    subjectTemplate: 'Appointment Reminder - SmartCare Clinic',
    bodyTemplate:
      'Dear {{patientName}}, this is a reminder for your upcoming appointment on {{appointmentDate}} at {{appointmentTime}} with {{doctorName}} at SmartCare Clinic ({{branchName}}). Please arrive 10 minutes prior.',
    version: 1,
    approvedByUid: 'admin-system',
    approvedByName: 'Medical Director',
    approvedAt: '2026-01-01T00:00:00.000Z',
    isActive: true,
    versionHistory: [
      {
        version: 1,
        updatedAt: '2026-01-01T00:00:00.000Z',
        updatedByUid: 'admin-system',
        updatedByName: 'Medical Director',
        bodyTemplate:
          'Dear {{patientName}}, this is a reminder for your upcoming appointment on {{appointmentDate}} at {{appointmentTime}} with {{doctorName}} at SmartCare Clinic ({{branchName}}). Please arrive 10 minutes prior.',
        changeNotes: 'Initial approved clinical reminder template.',
      },
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'tmpl_appt_rem_hi',
    templateCode: 'TMPL-APPT-HI',
    title: 'अपॉइंटमेंट रिमाइंडर (हिंदी)',
    category: 'appointment_reminder',
    language: 'hi',
    subjectTemplate: 'अपॉइंटमेंट सूचना - स्मार्टकेयर क्लिनिक',
    bodyTemplate:
      'नमस्ते {{patientName}}, स्मार्टकेयर क्लिनिक ({{branchName}}) में आपका आगामी अपॉइंटमेंट दिनांक {{appointmentDate}} को समय {{appointmentTime}} पर निर्धारित है। कृपया 10 मिनट पहले उपस्थित हों।',
    version: 1,
    approvedByUid: 'admin-system',
    approvedByName: 'Medical Director',
    approvedAt: '2026-01-01T00:00:00.000Z',
    isActive: true,
    versionHistory: [
      {
        version: 1,
        updatedAt: '2026-01-01T00:00:00.000Z',
        updatedByUid: 'admin-system',
        updatedByName: 'Medical Director',
        bodyTemplate:
          'नमस्ते {{patientName}}, स्मार्टकेयर क्लिनिक ({{branchName}}) में आपका आगामी अपॉइंटमेंट दिनांक {{appointmentDate}} को समय {{appointmentTime}} पर निर्धारित है। कृपया 10 मिनट पहले उपस्थित हों।',
        changeNotes: 'हिंदी प्रारूप अनुमोदित किया गया।',
      },
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'tmpl_followup_en',
    templateCode: 'TMPL-FLW-EN',
    title: 'Routine Follow-Up Reminder (English)',
    category: 'follow_up_reminder',
    language: 'en',
    subjectTemplate: 'Routine Health Follow-Up Due - SmartCare Clinic',
    bodyTemplate:
      'Dear {{patientName}}, your scheduled routine follow-up check at SmartCare Clinic is due on {{dueDate}}. Contact reception or book via patient portal at your convenience.',
    version: 1,
    approvedByUid: 'admin-system',
    approvedByName: 'Medical Director',
    approvedAt: '2026-01-01T00:00:00.000Z',
    isActive: true,
    versionHistory: [
      {
        version: 1,
        updatedAt: '2026-01-01T00:00:00.000Z',
        updatedByUid: 'admin-system',
        updatedByName: 'Medical Director',
        bodyTemplate:
          'Dear {{patientName}}, your scheduled routine follow-up check at SmartCare Clinic is due on {{dueDate}}. Contact reception or book via patient portal at your convenience.',
        changeNotes: 'Routine follow-up notice baseline.',
      },
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'tmpl_fb_req_en',
    templateCode: 'TMPL-FB-EN',
    title: 'Patient Feedback Request (English)',
    category: 'feedback_request',
    language: 'en',
    subjectTemplate: 'Your Experience at SmartCare Clinic',
    bodyTemplate:
      'Dear {{patientName}}, thank you for visiting SmartCare Clinic. We value your thoughts—please take a moment to share your feedback on our reception and clinic services.',
    version: 1,
    approvedByUid: 'admin-system',
    approvedByName: 'Operations Manager',
    approvedAt: '2026-01-01T00:00:00.000Z',
    isActive: true,
    versionHistory: [
      {
        version: 1,
        updatedAt: '2026-01-01T00:00:00.000Z',
        updatedByUid: 'admin-system',
        updatedByName: 'Operations Manager',
        bodyTemplate:
          'Dear {{patientName}}, thank you for visiting SmartCare Clinic. We value your thoughts—please take a moment to share your feedback on our reception and clinic services.',
        changeNotes: 'Feedback request standard template.',
      },
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'tmpl_announce_en',
    templateCode: 'TMPL-ANN-EN',
    title: 'Clinic Timings & Operational Update',
    category: 'clinic_announcement',
    language: 'en',
    subjectTemplate: 'Clinic Operational Notice - SmartCare Clinic',
    bodyTemplate:
      'Dear Patient, please note that SmartCare Clinic ({{branchName}}) regular hours are Monday to Saturday 9:00 AM - 6:00 PM. Emergency triage remains available during operating hours.',
    version: 1,
    approvedByUid: 'admin-system',
    approvedByName: 'Clinic Administrator',
    approvedAt: '2026-01-01T00:00:00.000Z',
    isActive: true,
    versionHistory: [
      {
        version: 1,
        updatedAt: '2026-01-01T00:00:00.000Z',
        updatedByUid: 'admin-system',
        updatedByName: 'Clinic Administrator',
        bodyTemplate:
          'Dear Patient, please note that SmartCare Clinic ({{branchName}}) regular hours are Monday to Saturday 9:00 AM - 6:00 PM. Emergency triage remains available during operating hours.',
        changeNotes: 'Operational announcement template.',
      },
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

export function createOrUpdateMessageTemplate(params: {
  existing?: CrmMessageTemplate | null;
  title: string;
  category: CrmTemplateCategory;
  language: 'en' | 'hi';
  subjectTemplate?: string;
  bodyTemplate: string;
  changeNotes: string;
  actor: CrmActorContext;
  nowIso?: string;
}): CrmMessageTemplate {
  assertCrmAdminGovernance(params.actor, 'manage communication templates');

  const title = assertNoClinicalDetailsInCrmText(params.title, 'Template Title');
  if (title.length < 3) {
    throw new Error('Template title must be at least 3 characters.');
  }

  const bodyTemplate = assertNoClinicalDetailsInCrmText(params.bodyTemplate, 'Template Body');
  if (bodyTemplate.length < 10) {
    throw new Error('Template body must be at least 10 characters.');
  }

  const changeNotes = assertNoClinicalDetailsInCrmText(params.changeNotes, 'Change Notes');
  if (changeNotes.length < 3) {
    throw new Error('Template change notes are required.');
  }

  const subjectTemplate = params.subjectTemplate
    ? assertNoClinicalDetailsInCrmText(params.subjectTemplate, 'Subject Template')
    : undefined;

  const nowIso = params.nowIso || new Date().toISOString();

  if (params.existing) {
    const nextVer = params.existing.version + 1;
    return {
      ...params.existing,
      title,
      category: params.category,
      language: params.language,
      subjectTemplate,
      bodyTemplate,
      version: nextVer,
      approvedByUid: params.actor.uid,
      approvedByName: params.actor.name,
      approvedAt: nowIso,
      versionHistory: [
        ...params.existing.versionHistory,
        {
          version: nextVer,
          updatedAt: nowIso,
          updatedByUid: params.actor.uid,
          updatedByName: params.actor.name,
          bodyTemplate,
          changeNotes,
        },
      ],
      updatedAt: nowIso,
    };
  }

  return {
    id: makeId('tmpl'),
    templateCode: makeCode('TMPL'),
    title,
    category: params.category,
    language: params.language,
    subjectTemplate,
    bodyTemplate,
    version: 1,
    approvedByUid: params.actor.uid,
    approvedByName: params.actor.name,
    approvedAt: nowIso,
    isActive: true,
    versionHistory: [
      {
        version: 1,
        updatedAt: nowIso,
        updatedByUid: params.actor.uid,
        updatedByName: params.actor.name,
        bodyTemplate,
        changeNotes,
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

// ============================================================================
// 4. COMMUNICATION CAMPAIGN MANAGEMENT
// ============================================================================

export function createCampaignDraft(params: {
  name: string;
  purpose: string;
  segment: CrmSegmentConfig;
  template: CrmMessageTemplate;
  channel: CrmCampaignChannel;
  branchScope: string;
  allPatients: CrmPatientOverview[];
  actor: CrmActorContext;
  nowIso?: string;
}): CrmCampaignRecord {
  assertCrmAdminGovernance(params.actor, 'create communication campaign draft');

  const name = assertNoClinicalDetailsInCrmText(params.name, 'Campaign Name');
  if (name.length < 4) {
    throw new Error('Campaign name must be at least 4 characters.');
  }
  const purpose = assertNoClinicalDetailsInCrmText(params.purpose, 'Campaign Purpose');
  if (purpose.length < 5) {
    throw new Error('Campaign purpose is required.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const computedSegment = computeSegmentMetrics(params.segment, params.allPatients, nowIso);

  return {
    id: makeId('cmp'),
    campaignCode: makeCode('CMP'),
    name,
    purpose,
    segmentId: params.segment.id,
    segmentName: params.segment.name,
    templateId: params.template.id,
    templateTitle: params.template.title,
    channel: params.channel,
    status: 'Draft',
    branchScope: params.branchScope || 'all',
    targetAudienceCount: computedSegment.computedAudienceCount,
    eligibleConsentingAudienceCount: computedSegment.computedEligibleWithConsentCount,
    draftedByUid: params.actor.uid,
    draftedByName: params.actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function submitCampaignForApproval(params: {
  campaign: CrmCampaignRecord;
  actor: CrmActorContext;
  nowIso?: string;
}): CrmCampaignRecord {
  assertCrmAdminGovernance(params.actor, 'submit campaign for review');
  if (params.campaign.status !== 'Draft') {
    throw new Error(`Campaign ${params.campaign.campaignCode} cannot be submitted from status '${params.campaign.status}'.`);
  }
  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...params.campaign,
    status: 'Pending Approval',
    updatedAt: nowIso,
  };
}

export function approveCampaign(params: {
  campaign: CrmCampaignRecord;
  approvalNotes: string;
  actor: CrmActorContext;
  nowIso?: string;
}): CrmCampaignRecord {
  assertCrmAdminGovernance(params.actor, 'approve communication campaign');
  if (params.campaign.status !== 'Pending Approval' && params.campaign.status !== 'Draft') {
    throw new Error(`Cannot approve campaign from status '${params.campaign.status}'.`);
  }

  const notes = assertNoClinicalDetailsInCrmText(params.approvalNotes, 'Approval Notes') ||
    'Approved for internal clinic operational engagement.';
  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...params.campaign,
    status: 'Approved',
    approvedByUid: params.actor.uid,
    approvedByName: params.actor.name,
    approvedAt: nowIso,
    approvalNotes: notes,
    updatedAt: nowIso,
  };
}

export function cancelCampaign(params: {
  campaign: CrmCampaignRecord;
  reason: string;
  actor: CrmActorContext;
  nowIso?: string;
}): CrmCampaignRecord {
  assertCrmAdminGovernance(params.actor, 'cancel communication campaign');
  if (params.campaign.status === 'Completed') {
    throw new Error('Completed campaigns cannot be cancelled.');
  }

  const cleanReason = assertNoClinicalDetailsInCrmText(params.reason, 'Cancellation Reason') ||
    'Cancelled by Clinic Admin.';
  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...params.campaign,
    status: 'Cancelled',
    approvalNotes: cleanReason,
    updatedAt: nowIso,
  };
}

export function executeApprovedCampaign(params: {
  campaign: CrmCampaignRecord;
  allPatients: CrmPatientOverview[];
  existingTasks: CrmEngagementTask[];
  actor: CrmActorContext;
  nowIso?: string;
}): {
  completedCampaign: CrmCampaignRecord;
  generatedTasks: CrmEngagementTask[];
  skippedDueToConsentCount: number;
} {
  assertCrmAdminGovernance(params.actor, 'execute communication campaign');
  if (params.campaign.status !== 'Approved') {
    throw new Error(
      `Approval gate safeguard: Campaign ${params.campaign.campaignCode} must be in 'Approved' status before execution (current: ${params.campaign.status}).`
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const dueDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  // Filter scoped patients
  const scopedPatients = params.allPatients.filter(
    (p) => params.campaign.branchScope === 'all' || p.branchId === params.campaign.branchScope
  );

  const consentingPatients = filterAudienceForConsent(scopedPatients);
  const skippedCount = scopedPatients.length - consentingPatients.length;

  const generatedTasks: CrmEngagementTask[] = [];

  for (const patient of consentingPatients) {
    const idemKey = `cmp_task_${params.campaign.id}_${patient.patientId}`;
    const alreadyExists = params.existingTasks.some((t) => t.idempotencyKey === idemKey);
    if (alreadyExists) continue;

    generatedTasks.push({
      id: makeId('crm_tsk'),
      taskCode: makeCode('ENG-TSK'),
      patientId: patient.patientId,
      patientName: patient.patientName,
      patientCode: patient.patientCode,
      branchId: patient.branchId,
      category: 'General Outreach',
      priority: 'Medium',
      dueDate,
      assignedStaffUid: params.actor.uid,
      assignedStaffName: params.actor.name,
      assignedStaffRole: 'Admin',
      status: 'Pending',
      outcome: 'Pending Contact',
      contactAttempts: [],
      linkedCampaignId: params.campaign.id,
      idempotencyKey: idemKey,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  const completedCampaign: CrmCampaignRecord = {
    ...params.campaign,
    status: 'Completed',
    executionSummary: {
      executedAt: nowIso,
      executedByUid: params.actor.uid,
      executedByName: params.actor.name,
      tasksCreatedCount: generatedTasks.length,
      notificationsQueuedCount: params.campaign.channel === 'In-App Notification' ? generatedTasks.length : 0,
      skippedDueToConsentCount: skippedCount,
      notes: `Campaign executed. ${generatedTasks.length} internal outreach tasks created. Zero external gateway delivery (Spark Free Tier).`,
    },
    updatedAt: nowIso,
  };

  return {
    completedCampaign,
    generatedTasks,
    skippedDueToConsentCount: skippedCount,
  };
}

// ============================================================================
// 5. FOLLOW-UP & PATIENT ENGAGEMENT TASKS
// ============================================================================

export function createEngagementTask(params: {
  patientId: string;
  patientName: string;
  patientCode: string;
  branchId: string;
  category: CrmEngagementTaskCategory;
  priority?: 'Low' | 'Medium' | 'High' | 'Urgent';
  dueDate: string;
  assignedStaffUid: string;
  assignedStaffName: string;
  assignedStaffRole: StaffRole;
  linkedAppointmentId?: string;
  linkedFollowUpId?: string;
  linkedFeedbackId?: string;
  idempotencyKey?: string;
  existingTasks: CrmEngagementTask[];
  actor: CrmActorContext;
  nowIso?: string;
}): CrmEngagementTask {
  assertCrmOperationalAccess(
    params.actor,
    params.branchId,
    'create patient engagement follow-up task'
  );

  const patientName = assertNoClinicalDetailsInCrmText(params.patientName, 'Patient Name');
  if (!patientName) throw new Error('Patient name is required.');

  const nowIso = params.nowIso || new Date().toISOString();
  const branchId = resolveRecordBranchId(params.branchId);

  // Duplicate guard
  if (params.idempotencyKey) {
    const duplicate = params.existingTasks.find(
      (t) => t.idempotencyKey === params.idempotencyKey && t.status !== 'Cancelled'
    );
    if (duplicate) {
      throw new Error(
        `Duplicate engagement task prevented: task ${duplicate.taskCode} already exists for this reference.`
      );
    }
  }

  return {
    id: makeId('eng_tsk'),
    taskCode: makeCode('ENG-TSK'),
    patientId: params.patientId,
    patientName,
    patientCode: params.patientCode,
    branchId,
    category: params.category,
    priority: params.priority || 'Medium',
    dueDate: params.dueDate || nowIso.slice(0, 10),
    assignedStaffUid: params.assignedStaffUid,
    assignedStaffName: params.assignedStaffName,
    assignedStaffRole: params.assignedStaffRole,
    status: 'Pending',
    outcome: 'Pending Contact',
    contactAttempts: [],
    linkedAppointmentId: params.linkedAppointmentId,
    linkedFollowUpId: params.linkedFollowUpId,
    linkedFeedbackId: params.linkedFeedbackId,
    idempotencyKey: params.idempotencyKey,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function recordContactAttempt(params: {
  task: CrmEngagementTask;
  channel: 'Phone Call' | 'In-Person Desk' | 'In-App Portal Note';
  outcome: CrmFollowUpOutcome;
  notes: string;
  actor: CrmActorContext;
  nowIso?: string;
}): CrmEngagementTask {
  assertCrmOperationalAccess(
    params.actor,
    params.task.branchId,
    'record patient contact attempt'
  );

  if (params.task.status === 'Completed' || params.task.status === 'Cancelled') {
    throw new Error(`Cannot record contact attempt on ${params.task.status.toLowerCase()} task ${params.task.taskCode}.`);
  }

  const cleanNotes = assertNoClinicalDetailsInCrmText(params.notes, 'Contact Attempt Notes');
  if (cleanNotes.length < 3) {
    throw new Error('Contact attempt notes are required.');
  }

  const nowIso = params.nowIso || new Date().toISOString();

  const newAttempt: CrmContactAttempt = {
    id: makeId('crm_att'),
    attemptedAt: nowIso,
    staffUid: params.actor.uid,
    staffName: params.actor.name,
    staffRole: (params.actor.role === 'Patient' ? 'Receptionist' : params.actor.role) as StaffRole,
    channel: params.channel,
    outcome: params.outcome,
    notes: cleanNotes,
  };

  const isTerminalOutcome =
    params.outcome === 'Contacted - Confirmed' ||
    params.outcome === 'Contacted - Rescheduled' ||
    params.outcome === 'Patient Declined Outreach';

  const newStatus = isTerminalOutcome ? 'Completed' : 'In Progress';

  return {
    ...params.task,
    status: newStatus,
    outcome: params.outcome,
    contactAttempts: [...params.task.contactAttempts, newAttempt],
    updatedAt: nowIso,
  };
}

// ============================================================================
// 6. LOYALTY & PATIENT APPRECIATION PROGRAMME
// ============================================================================

export function computePatientLoyaltySummary(
  patientId: string,
  ledgerEntries: LoyaltyLedgerEntry[]
): PatientLoyaltySummary {
  const patientEntries = ledgerEntries.filter(
    (e) => e.patientId === patientId
  );

  let currentBalance = 0;
  let totalEarned = 0;
  let totalRedeemed = 0;
  let totalExpired = 0;
  let lastActivityAt: string | null = null;

  patientEntries.forEach((entry) => {
    const delta = Number.isInteger(entry.pointsDelta) ? entry.pointsDelta : 0;
    currentBalance += delta;
    if (entry.type === 'Earned') totalEarned += delta;
    else if (entry.type === 'Redeemed') totalRedeemed += Math.abs(delta);
    else if (entry.type === 'Expired') totalExpired += Math.abs(delta);

    if (!lastActivityAt || entry.createdAt > lastActivityAt) {
      lastActivityAt = entry.createdAt;
    }
  });

  return {
    patientId,
    currentBalance: Math.max(0, currentBalance),
    totalEarned,
    totalRedeemed,
    totalExpired,
    lastActivityAt,
  };
}

export function updateLoyaltyConfig(params: {
  config: LoyaltyProgramConfig;
  actor: CrmActorContext;
  nowIso?: string;
}): LoyaltyProgramConfig {
  assertCrmAdminGovernance(params.actor, 'configure clinic loyalty programme');

  const programName = assertNoClinicalDetailsInCrmText(params.config.programName, 'Program Name');
  if (programName.length < 3) throw new Error('Program name must be at least 3 characters.');

  if (!Number.isInteger(params.config.pointsPerCompletedVisit) || params.config.pointsPerCompletedVisit < 0) {
    throw new Error('Points per completed visit must be a non-negative integer.');
  }
  if (!Number.isInteger(params.config.minimumPointsToRedeem) || params.config.minimumPointsToRedeem < 0) {
    throw new Error('Minimum points to redeem must be a non-negative integer.');
  }
  if (!Number.isFinite(params.config.pointsRedemptionRate) || params.config.pointsRedemptionRate <= 0) {
    throw new Error('Points redemption rate must be a positive number.');
  }
  if (!Number.isInteger(params.config.expiryDays) || params.config.expiryDays < 1) {
    throw new Error('Point expiry period must be at least 1 day.');
  }

  const terms = assertNoClinicalDetailsInCrmText(
    params.config.termsAndConditions,
    'Terms and Conditions'
  );

  const nowIso = params.nowIso || new Date().toISOString();

  return {
    ...params.config,
    programName,
    termsAndConditions: terms,
    updatedAt: nowIso,
    updatedByUid: params.actor.uid,
    updatedByName: params.actor.name,
  };
}

export function awardVisitLoyaltyPoints(params: {
  patientId: string;
  patientName: string;
  branchId: string;
  visitId: string;
  config: LoyaltyProgramConfig;
  existingEntries: LoyaltyLedgerEntry[];
  actor: CrmActorContext;
  nowIso?: string;
}): LoyaltyLedgerEntry {
  assertCrmOperationalAccess(
    params.actor,
    params.branchId,
    'award attendance loyalty points'
  );

  if (!params.config.enabled) {
    throw new Error('Loyalty programme is currently disabled by Clinic Administration.');
  }

  if (params.config.pointsPerCompletedVisit <= 0) {
    throw new Error('Loyalty programme points per completed visit is configured as zero.');
  }

  // Duplicate award guard for same visit
  const duplicate = params.existingEntries.find(
    (e) => e.linkedVisitId === params.visitId && e.type === 'Earned'
  );
  if (duplicate) {
    throw new Error(
      `Duplicate loyalty award prevented: visit ${params.visitId} has already been awarded points (${duplicate.entryCode}).`
    );
  }

  const summary = computePatientLoyaltySummary(params.patientId, params.existingEntries);
  const pointsDelta = Math.round(params.config.pointsPerCompletedVisit);
  const balanceAfter = summary.currentBalance + pointsDelta;
  const nowIso = params.nowIso || new Date().toISOString();

  return {
    id: makeId('loy'),
    entryCode: makeCode('LOY-PTS'),
    patientId: params.patientId,
    patientName: params.patientName,
    branchId: resolveRecordBranchId(params.branchId),
    type: 'Earned',
    pointsDelta,
    balanceAfter,
    reason: `Points earned for completed consultation attendance (Visit: ${params.visitId}).`,
    linkedVisitId: params.visitId,
    authorizedByUid: params.actor.uid,
    authorizedByName: params.actor.name,
    authorizedByRole: (params.actor.role === 'Patient' ? 'Receptionist' : params.actor.role) as StaffRole,
    createdAt: nowIso,
  };
}

export function redeemLoyaltyPoints(params: {
  patientId: string;
  patientName: string;
  branchId: string;
  pointsToRedeem: number;
  invoiceId?: string;
  config: LoyaltyProgramConfig;
  existingEntries: LoyaltyLedgerEntry[];
  actor: CrmActorContext;
  nowIso?: string;
}): LoyaltyLedgerEntry {
  assertCrmOperationalAccess(
    params.actor,
    params.branchId,
    'redeem patient loyalty points'
  );

  if (!params.config.enabled) {
    throw new Error('Loyalty programme is currently disabled.');
  }

  if (!Number.isInteger(params.pointsToRedeem) || params.pointsToRedeem <= 0) {
    throw new Error('Points to redeem must be a positive integer.');
  }

  if (params.pointsToRedeem < params.config.minimumPointsToRedeem) {
    throw new Error(
      `Minimum redemption threshold is ${params.config.minimumPointsToRedeem} points (requested: ${params.pointsToRedeem}).`
    );
  }

  const summary = computePatientLoyaltySummary(params.patientId, params.existingEntries);

  // Negative balance safeguard
  if (summary.currentBalance < params.pointsToRedeem) {
    throw new Error(
      `Negative balance protection: current balance is ${summary.currentBalance} points, cannot redeem ${params.pointsToRedeem} points.`
    );
  }

  const balanceAfter = summary.currentBalance - params.pointsToRedeem;
  const nowIso = params.nowIso || new Date().toISOString();

  return {
    id: makeId('loy'),
    entryCode: makeCode('LOY-RED'),
    patientId: params.patientId,
    patientName: params.patientName,
    branchId: resolveRecordBranchId(params.branchId),
    type: 'Redeemed',
    pointsDelta: -params.pointsToRedeem,
    balanceAfter,
    reason: params.invoiceId
      ? `Points redeemed against Invoice ${params.invoiceId}.`
      : 'Points redeemed for authorized clinic service deduction.',
    linkedInvoiceId: params.invoiceId,
    authorizedByUid: params.actor.uid,
    authorizedByName: params.actor.name,
    authorizedByRole: (params.actor.role === 'Patient' ? 'Receptionist' : params.actor.role) as StaffRole,
    createdAt: nowIso,
  };
}

export function adjustLoyaltyPointsManual(params: {
  patientId: string;
  patientName: string;
  branchId: string;
  pointsDelta: number;
  reason: string;
  existingEntries: LoyaltyLedgerEntry[];
  actor: CrmActorContext;
  nowIso?: string;
}): LoyaltyLedgerEntry {
  assertCrmAdminGovernance(params.actor, 'manually adjust patient loyalty points');

  if (!Number.isInteger(params.pointsDelta) || params.pointsDelta === 0) {
    throw new Error('Adjustment points delta must be a non-zero integer.');
  }

  const reason = assertNoClinicalDetailsInCrmText(params.reason, 'Adjustment Reason');
  if (reason.length < 5) {
    throw new Error('Adjustment justification reason is required (at least 5 characters).');
  }

  const summary = computePatientLoyaltySummary(params.patientId, params.existingEntries);
  const newBalance = summary.currentBalance + params.pointsDelta;

  // Negative balance protection
  if (newBalance < 0) {
    throw new Error(
      `Negative balance protection: adjustment of ${params.pointsDelta} points would drop balance to ${newBalance}. Negative point balances are prohibited.`
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();

  return {
    id: makeId('loy'),
    entryCode: makeCode('LOY-ADJ'),
    patientId: params.patientId,
    patientName: params.patientName,
    branchId: resolveRecordBranchId(params.branchId),
    type: 'Adjusted',
    pointsDelta: params.pointsDelta,
    balanceAfter: newBalance,
    reason: `Manual Admin Adjustment: ${reason}`,
    authorizedByUid: params.actor.uid,
    authorizedByName: params.actor.name,
    authorizedByRole: 'Admin',
    createdAt: nowIso,
  };
}

// ============================================================================
// 7. CRM DASHBOARD & ANALYTICS
// ============================================================================

export function computeCrmDashboardSummary(params: {
  branchScope: string;
  patients: CrmPatientOverview[];
  campaigns: CrmCampaignRecord[];
  tasks: CrmEngagementTask[];
  loyaltyConfig: LoyaltyProgramConfig;
  loyaltyEntries: LoyaltyLedgerEntry[];
  nowIso?: string;
}): CrmDashboardSummary {
  const branchScope = params.branchScope || 'all';

  const matchesScope = (bId: string) =>
    branchScope === 'all' || bId === 'all' || resolveRecordBranchId(bId) === branchScope;

  const scopedPatients = params.patients.filter((p) => matchesScope(p.branchId));
  const scopedCampaigns = params.campaigns.filter((c) => matchesScope(c.branchScope));
  const scopedTasks = params.tasks.filter((t) => matchesScope(t.branchId));
  const scopedLoyalty = params.loyaltyEntries.filter((l) => matchesScope(l.branchId));

  const totalPatientsCount = scopedPatients.length;
  const activePatientsCount = scopedPatients.filter(
    (p) => p.relationshipStatus === 'Active' || p.relationshipStatus === 'Loyal / Regular'
  ).length;
  const dormantPatientsCount = scopedPatients.filter(
    (p) => p.relationshipStatus === 'Dormant'
  ).length;

  const upcomingAppointmentsCount = scopedPatients.filter(
    (p) => p.upcomingAppointmentRef !== null
  ).length;

  const pendingFollowUpsCount = scopedPatients.filter(
    (p) => p.followUpStatus !== null
  ).length;

  const consentingPatients = scopedPatients.filter(
    (p) => p.consentStatus === 'Granted'
  ).length;

  const consentCoveragePercentage = totalPatientsCount > 0
    ? Math.round((consentingPatients / totalPatientsCount) * 100)
    : 0;

  const campaignsCount = {
    draft: scopedCampaigns.filter((c) => c.status === 'Draft').length,
    pending: scopedCampaigns.filter((c) => c.status === 'Pending Approval').length,
    approved: scopedCampaigns.filter((c) => c.status === 'Approved').length,
    completed: scopedCampaigns.filter((c) => c.status === 'Completed').length,
    cancelled: scopedCampaigns.filter((c) => c.status === 'Cancelled').length,
  };

  const openEngagementTasksCount = scopedTasks.filter(
    (t) => t.status === 'Pending' || t.status === 'In Progress'
  ).length;

  const feedbackFollowUpPendingCount = scopedPatients.filter(
    (p) => p.feedbackFollowUpPending
  ).length;

  // Loyalty calculations
  const uniqueMembers = new Set(scopedLoyalty.map((l) => l.patientId)).size;
  let totalPointsLiability = 0;
  let totalPointsEarned = 0;
  let totalPointsRedeemed = 0;

  scopedLoyalty.forEach((entry) => {
    const delta = Number.isInteger(entry.pointsDelta) ? entry.pointsDelta : 0;
    totalPointsLiability += delta;
    if (entry.type === 'Earned') totalPointsEarned += delta;
    else if (entry.type === 'Redeemed') totalPointsRedeemed += Math.abs(delta);
  });

  return {
    branchScope,
    totalPatientsCount,
    activePatientsCount,
    dormantPatientsCount,
    upcomingAppointmentsCount,
    pendingFollowUpsCount,
    consentCoveragePercentage,
    campaignsCount,
    openEngagementTasksCount,
    feedbackFollowUpPendingCount,
    loyaltyOverview: {
      programEnabled: params.loyaltyConfig.enabled,
      totalActiveMembers: uniqueMembers,
      totalPointsLiability: Math.max(0, totalPointsLiability),
      totalPointsEarned,
      totalPointsRedeemed,
    },
    disclosures: {
      noExternalGatewayNotice: CRM_DISCLOSURES.noExternalGatewayNotice,
      antiClinicalMarketingNotice: CRM_DISCLOSURES.antiClinicalMarketingNotice,
      consentRequiredNotice: CRM_DISCLOSURES.consentRequiredNotice,
      nonClinicalLoyaltyNotice: CRM_DISCLOSURES.nonClinicalLoyaltyNotice,
    },
  };
}
